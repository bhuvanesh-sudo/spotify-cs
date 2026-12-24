"""Run with: python -m unittest discover tests"""
import contextlib, io, json, os, pathlib, sys, tempfile, time, unittest, zipfile
import xml.etree.ElementTree as ET
from unittest import mock

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
os.environ.setdefault("APPDATA", tempfile.gettempdir())
import patch

PARTS = " ".join(p for p, _ in patch.PARTS)


class FakeWindows:
    """Stands in for the startup list (winreg) and Task Scheduler (schtasks), so tests never touch the real ones."""
    HKEY_CURRENT_USER, KEY_SET_VALUE, REG_SZ = "HKCU", 2, 1

    def __init__(self):
        self.startup, self.tasks, self.refuses, self.keeps = {}, {}, False, False

    @contextlib.contextmanager
    def CreateKey(self, root, path):
        assert (root, path) == ("HKCU", r"Software\Microsoft\Windows\CurrentVersion\Run")
        yield self.startup

    def SetValueEx(self, key, name, _, kind, value):
        key[name] = value

    def QueryValueEx(self, key, name):
        if name not in key:
            raise FileNotFoundError(name)
        return key[name], 1

    def DeleteValue(self, key, name):
        if name not in key:
            raise FileNotFoundError(name)
        del key[name]

    def schtasks(self, cmd):
        name = cmd[cmd.index("/tn") + 1]
        if "/create" in cmd:
            if self.refuses:
                return mock.Mock(returncode=1, stdout="", stderr="ERROR: Access is denied.")
            self.tasks[name] = pathlib.Path(cmd[cmd.index("/xml") + 1]).read_bytes()
        elif name not in self.tasks:
            return mock.Mock(returncode=1, stdout="", stderr="ERROR: The system cannot find the file specified.")
        elif "/delete" in cmd:
            if self.keeps:
                return mock.Mock(returncode=1, stdout="", stderr="ERROR: Access is denied.")
            del self.tasks[name]
        return mock.Mock(returncode=0, stdout="", stderr="")


class FakeSpotify:
    """Stands in for tasklist, taskkill and starting the app. Time only moves when patch.py sleeps."""

    def __init__(self, running=True, closes=True, killable=True, opens_at=None):
        self.on, self.closes, self.killable = running, closes, killable
        self.log, self.now, self.asked, self.opens_at = [], 0.0, 0, opens_at

    def run(self, cmd, **kw):
        if cmd[0] == "schtasks":
            return patch.winreg.schtasks(cmd)
        if cmd[0] == "tasklist":
            self.asked += 1
            if self.asked == self.opens_at:  # someone opens Spotify between two looks
                self.on = True
            return mock.Mock(stdout="Spotify.exe  1234 Console" if self.on else "INFO: No tasks are running")
        force = "/f" in cmd
        self.log.append("force" if force else "close")
        if (force and self.killable) or (not force and self.closes):
            self.on = False
        return mock.Mock(stdout="")

    def start(self, path):
        self.log.append("open")

    def sleep(self, s):
        self.now += s


class PatchTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.dir = pathlib.Path(tmp.name)
        apps = self.dir / "Apps"
        apps.mkdir()
        (self.dir / "Spotify.exe").write_bytes(b"")
        for name, value in dict(APPS=apps, SPA=apps / "xpui.spa", BAK=apps / "xpui.spa.bak",
                                TMP=apps / "xpui.spa.tmp", SNAPSHOT=self.dir / "v8_context_snapshot.bin",
                                LOCK=apps / "theme.lock", LOG=self.dir / "auto.log", FOLDERS=self.dir / "folders", EXE=self.dir / "Spotify.exe").items():
            p = mock.patch.object(patch, name, value)
            p.start()
            self.addCleanup(p.stop)
        patch.SNAPSHOT.write_bytes(b"")
        self.windows = FakeWindows()
        python = self.dir / "Python"
        python.mkdir()
        (python / "pythonw.exe").write_bytes(b"")
        for target, name, value in ((patch, "winreg", self.windows), (sys, "executable", str(python / "python.exe"))):
            p = mock.patch.object(target, name, value)
            p.start()
            self.addCleanup(p.stop)
        self.spa()

    def spa(self, js=PARTS, html="<html><head></head><body></body></html>"):
        with zipfile.ZipFile(patch.SPA, "w") as z:
            z.writestr("index.html", html)
            z.writestr("main.js", js)
            z.writestr("main.css", "a{color:#1db954}")

    def go(self, spotify, *args):
        """Returns (printed text, exit message or None)."""
        out, err, clock = io.StringIO(), None, time.time
        with mock.patch.object(patch.subprocess, "run", spotify.run), \
             mock.patch.object(patch.time, "sleep", spotify.sleep), \
             mock.patch.object(patch.time, "monotonic", lambda: spotify.now), \
             mock.patch.object(patch.time, "time", lambda: clock() + spotify.now), \
             mock.patch.object(patch.os, "startfile", spotify.start, create=True), \
             contextlib.redirect_stdout(out):
            try:
                patch.main(list(args))
            except SystemExit as e:
                err = str(e.code)
        return out.getvalue(), err

    def test_normal_run_closes_patches_and_reopens(self):
        s = FakeSpotify()
        out, err = self.go(s)
        self.assertIsNone(err)
        self.assertEqual(s.log, ["close", "open"])
        self.assertTrue(patch.is_patched(patch.SPA))
        self.assertNotIn("warning", out)
        with zipfile.ZipFile(patch.SPA) as z:
            html = z.read("index.html").decode()
            for e in patch.EXTS:
                self.assertIn(e.name, html)
            self.assertEqual(z.read("main.css"), b"a{color:var(--accent)}")

    def test_stuck_in_tray_is_forced_after_ten_seconds(self):
        s = FakeSpotify(closes=False)
        out, err = self.go(s)
        self.assertIsNone(err)
        self.assertEqual(s.log, ["close", "force", "open"])
        self.assertGreaterEqual(s.now, 10)
        self.assertIn("window size", out)

    def test_not_running_is_left_closed(self):
        s = FakeSpotify(running=False)
        self.go(s)
        self.assertEqual(s.log, [])
        self.assertTrue(patch.is_patched(patch.SPA))

    def test_failed_patch_reopens_and_changes_nothing(self):
        self.spa(html="<html>unexpected</html>")
        before = patch.SPA.read_bytes()
        s = FakeSpotify()
        _, err = self.go(s)
        self.assertIn("index.html", err)
        self.assertEqual(s.log, ["close", "open"])
        self.assertEqual(patch.SPA.read_bytes(), before)
        self.assertFalse(patch.TMP.exists())

    def test_missing_part_warns_but_patches(self):
        part, feature = patch.PARTS[0]
        self.spa(js=PARTS.replace(part, ""))
        out, err = self.go(FakeSpotify())
        self.assertIsNone(err)
        self.assertIn("1 warning", out)
        self.assertIn(feature, out)
        self.assertTrue(patch.is_patched(patch.SPA))

    def status(self):
        with zipfile.ZipFile(patch.SPA) as z:
            return z.read("theme-status.js").decode()

    def test_part_only_in_snapshot_counts(self):
        part, _ = patch.PARTS[0]
        for encoding in ("utf-8", "utf-16-le"):
            with self.subTest(encoding):
                self.spa(js=PARTS.replace(part, ""))
                patch.SNAPSHOT.write_bytes(b"\x01" + part.encode(encoding) + b"\x02")
                out, _ = self.go(FakeSpotify())
                self.assertIn("all parts found", out)

    def test_unreadable_snapshot_is_unsure(self):
        part, feature = patch.PARTS[0]
        self.spa(js=PARTS.replace(part, ""))
        patch.SNAPSHOT.unlink()
        out, err = self.go(FakeSpotify())
        self.assertIsNone(err)
        self.assertIn("couldn't check", out)
        self.assertIn(feature, out)
        self.assertNotIn("may not work", out)
        self.assertIn("__THEME_MISSING = []", self.status())

    def test_missing_feature_reaches_the_theme(self):
        part, feature = patch.PARTS[0]
        self.spa(js=PARTS.replace(part, ""))
        self.go(FakeSpotify())
        self.assertIn(json.dumps([feature]), self.status())
        with zipfile.ZipFile(patch.SPA) as z:
            html = z.read("index.html").decode()
        self.assertLess(html.index("theme-status.js"), html.index("extensions/accent.js"))

    def test_restore_round_trip(self):
        before = patch.SPA.read_bytes()
        self.go(FakeSpotify())
        s = FakeSpotify()
        self.go(s, "restore")
        self.assertEqual(s.log, ["close", "open"])
        self.assertEqual(patch.SPA.read_bytes(), before)
        self.assertFalse(patch.BAK.exists())

    def test_nothing_to_do_fails_before_closing(self):
        s = FakeSpotify()
        _, err = self.go(s, "restore")
        self.assertIn("nothing to restore", err)
        patch.SPA.unlink()
        _, err = self.go(s)
        self.assertIn("not found", err)
        self.assertEqual(s.log, [])

    def test_restore_after_spotify_updated_keeps_the_new_version(self):
        self.go(FakeSpotify())
        self.spa(js="new version")
        new, s = patch.SPA.read_bytes(), FakeSpotify()
        _, err = self.go(s, "restore")
        self.assertIn("nothing to restore", err)
        self.assertEqual((patch.SPA.read_bytes(), s.log), (new, []))

    def test_unclosable_spotify_changes_nothing(self):
        before = patch.SPA.read_bytes()
        s = FakeSpotify(closes=False, killable=False)
        _, err = self.go(s)
        self.assertIn("couldn't close", err)
        self.assertNotIn("open", s.log)
        self.assertEqual(patch.SPA.read_bytes(), before)

    def test_retries_while_file_is_locked(self):
        real, fails = os.replace, [PermissionError(), PermissionError()]
        def flaky(a, b):
            if fails:
                raise fails.pop()
            real(a, b)
        with mock.patch.object(patch.os, "replace", flaky):
            _, err = self.go(FakeSpotify())
        self.assertIsNone(err)
        self.assertTrue(patch.is_patched(patch.SPA))

    def test_repatching_keeps_the_original_backup(self):
        before = patch.SPA.read_bytes()
        self.go(FakeSpotify())
        self.go(FakeSpotify())
        self.assertEqual(patch.BAK.read_bytes(), before)

    def test_folder_covers(self):
        patch.FOLDERS.mkdir()
        for name in ("Chill.jpg", "\u0d2e\u0d4b\u0d28\u0d47.PNG", "Chill.png", "notes.txt"):
            (patch.FOLDERS / name).write_bytes(name.encode())
        out, err = self.go(FakeSpotify())
        self.assertIsNone(err)
        self.assertIn("notes.txt skipped", out)
        self.assertIn("Chill.png skipped", out)
        with zipfile.ZipFile(patch.SPA) as z:
            js = z.read("folder-covers.js").decode("ascii")
            covers = json.loads(js[js.index("{"):js.rindex("}") + 1])
            self.assertEqual({n: z.read(u[1:]).decode() for n, u in covers.items()},
                             {"Chill": "Chill.jpg", "\u0d2e\u0d4b\u0d28\u0d47": "\u0d2e\u0d4b\u0d28\u0d47.PNG"})
            html = z.read("index.html").decode()
        self.assertLess(html.index("folder-covers.js"), html.index("extensions/"))

    def test_no_folders_directory_is_fine(self):
        out, err = self.go(FakeSpotify())
        self.assertIsNone(err)
        self.assertNotIn("folder covers", out)

    def test_missing_exe_does_not_crash(self):
        patch.EXE.unlink()
        out, err = self.go(FakeSpotify())
        self.assertIsNone(err)
        self.assertIn("open it yourself", out)

    # automatic runs: patch.py check signin / hourly

    def age(self, path, seconds):
        t = time.time() - seconds
        os.utime(path, (t, t))

    def log(self):
        return patch.LOG.read_text("utf-8").splitlines() if patch.LOG.exists() else []

    def check(self, when, spotify, age=3600):
        self.windows.startup.setdefault("spotify-cs", "set up")
        if patch.SPA.exists():
            self.age(patch.SPA, age)
        out, err = self.go(spotify, "check", when)
        self.assertEqual((out, err), ("", None))
        return self.log()[-1]

    def test_check_puts_the_theme_back(self):
        s = FakeSpotify(running=False)
        self.assertIn("hourly  theme put back", self.check("hourly", s))
        self.assertTrue(patch.is_patched(patch.SPA))
        self.assertEqual(s.log, [])

    def test_check_at_signin_restarts_spotify(self):
        s = FakeSpotify()
        self.assertIn("signin  theme put back", self.check("signin", s))
        self.assertEqual(s.log, ["close", "open"])
        self.assertGreaterEqual(s.now, 60)
        self.assertTrue(patch.is_patched(patch.SPA))

    def test_check_counts_missing_parts(self):
        self.spa(js=PARTS.replace(patch.PARTS[0][0], ""))
        self.assertIn("theme put back, 1 may not work", self.check("hourly", FakeSpotify(running=False)))

    def test_hourly_never_closes_spotify(self):
        before, s = patch.SPA.read_bytes(), FakeSpotify()
        self.assertIn("waiting for Spotify to be closed", self.check("hourly", s))
        self.assertEqual(s.log, [])
        self.assertEqual(patch.SPA.read_bytes(), before)

    def test_spotify_opened_while_waiting(self):
        for look in (2,):  # after the first look, before anything is written
            before, s = patch.SPA.read_bytes(), FakeSpotify(running=False, opens_at=look)
            self.assertIn("waiting for Spotify to be closed", self.check("hourly", s))
            self.assertEqual(s.log, [])
            self.assertEqual(patch.SPA.read_bytes(), before)

    def test_check_leaves_the_theme_alone(self):
        self.go(FakeSpotify())
        before, s = patch.SPA.read_bytes(), FakeSpotify()
        self.assertIn("theme in place", self.check("signin", s))
        self.assertEqual(s.log, [])
        self.assertEqual(patch.SPA.read_bytes(), before)

    def test_check_waits_for_an_update_to_finish(self):
        before = patch.SPA.read_bytes()
        self.assertIn("may still be updating", self.check("hourly", FakeSpotify(running=False), age=30))
        self.assertEqual(patch.SPA.read_bytes(), before)
        self.assertFalse(patch.BAK.exists())

    def test_signin_check_waits_for_an_update_spotify_starts_with(self):
        s = FakeSpotify()
        self.assertIn("theme put back", self.check("signin", s, age=0))
        self.assertEqual(s.log, ["close", "open"])
        self.assertLess(s.now, 600)
        self.assertTrue(patch.is_patched(patch.SPA))

    def test_restore_while_the_signin_check_is_waiting(self):
        s = FakeSpotify()
        sleep = s.sleep
        def turned_off_meanwhile(seconds):
            sleep(seconds)
            self.windows.startup.clear()
        s.sleep = turned_off_meanwhile
        self.age(patch.SPA, 3600)
        self.windows.startup["spotify-cs"] = "set up"
        self.go(s, "check", "signin")
        self.assertEqual(s.log, [])
        self.assertFalse(patch.is_patched(patch.SPA))

    def test_file_in_use_counts_as_updating(self):
        real, tries = patch.is_patched, []
        def busy_once(p):
            tries.append(p)
            if len(tries) == 1:
                raise PermissionError("in use")
            return real(p)
        with mock.patch.object(patch, "is_patched", busy_once):
            self.assertIn("theme put back", self.check("signin", FakeSpotify()))

    def test_update_during_a_run_is_not_overwritten(self):
        real = patch.missing_parts
        def update_lands(*a):
            self.spa(html="<html><head></head><body>new version</body></html>")
            return real(*a)
        with mock.patch.object(patch, "missing_parts", update_lands):
            self.assertIn("may still be updating", self.check("hourly", FakeSpotify(running=False)))
            self.assertFalse(patch.is_patched(patch.SPA))
            _, err = self.go(FakeSpotify())
        self.assertIn("updated itself", err)
        with zipfile.ZipFile(patch.SPA) as z:
            self.assertIn(b"new version", z.read("index.html"))

    def test_manual_run_on_a_half_written_file(self):
        patch.BAK.write_bytes(b"good backup")
        patch.SPA.write_bytes(patch.SPA.read_bytes()[:-30])
        s = FakeSpotify()
        _, err = self.go(s)
        self.assertIn("incomplete", err)
        self.assertEqual((s.log, patch.BAK.read_bytes()), ([], b"good backup"))

    def test_half_written_file_takes_no_backup(self):
        patch.BAK.write_bytes(b"good backup")
        patch.SPA.write_bytes(patch.SPA.read_bytes()[:-30])
        self.assertIn("may still be updating", self.check("signin", FakeSpotify()))
        self.assertEqual(patch.BAK.read_bytes(), b"good backup")

    def test_check_without_spotify(self):
        patch.SPA.unlink()
        self.assertIn("Spotify not found", self.check("hourly", FakeSpotify(running=False)))

    def test_check_failure_is_logged_and_changes_nothing(self):
        self.spa(html="<html>unexpected</html>")
        before, s = patch.SPA.read_bytes(), FakeSpotify()
        self.assertIn("failed: unexpected index.html", self.check("signin", s))
        self.assertEqual(s.log, ["close", "open"])
        self.assertEqual(patch.SPA.read_bytes(), before)
        with mock.patch.object(patch, "is_patched", side_effect=OSError("disk trouble")):
            self.assertIn("failed: disk trouble", self.check("hourly", FakeSpotify()))

    def test_works_without_stdout(self):
        self.age(patch.SPA, 3600)
        s = FakeSpotify(running=False)
        self.windows.startup["spotify-cs"] = "set up"
        with mock.patch.object(sys, "stdout", None), mock.patch.object(patch.subprocess, "run", s.run):
            patch.main(["check", "hourly"])
        self.assertIn("theme put back", self.log()[-1])
        self.assertTrue(patch.is_patched(patch.SPA))

    def test_log_stays_short(self):
        self.go(FakeSpotify())
        self.check("hourly", FakeSpotify())
        self.check("hourly", FakeSpotify())
        self.assertEqual(len(self.log()), 1)
        patch.LOG.write_text("".join(f"old {i}\n" for i in range(80)), "utf-8")
        self.check("hourly", FakeSpotify())
        self.assertEqual(len(self.log()), 50)

    def test_fresh_lock_stops_a_run(self):
        patch.LOCK.write_text("")
        self.age(patch.LOCK, 60)
        s = FakeSpotify()
        _, err = self.go(s)
        self.assertIn("another run", err)
        self.assertEqual(s.log, [])
        self.assertFalse(patch.is_patched(patch.SPA))
        self.assertTrue(patch.LOCK.exists())

    def test_old_lock_is_taken_over(self):
        patch.LOCK.write_text("")
        self.age(patch.LOCK, 660)
        self.go(FakeSpotify())
        self.assertTrue(patch.is_patched(patch.SPA))
        self.assertFalse(patch.LOCK.exists())

    # turning automatic runs on and off

    def test_auto_on_and_off(self):
        for _ in range(2):
            out, err = self.go(FakeSpotify(), "auto", "on")
            self.assertIsNone(err)
        self.assertEqual((list(self.windows.startup), list(self.windows.tasks)), (["spotify-cs"], ["spotify-cs"]))
        self.assertTrue(self.windows.startup["spotify-cs"].endswith("check signin"))
        self.assertFalse(patch.is_patched(patch.SPA))  # it only sets things up
        self.assertIn("off now", self.go(FakeSpotify(), "auto", "off")[0])
        self.assertEqual((self.windows.startup, self.windows.tasks), ({}, {}))
        self.assertIn("wasn't on", self.go(FakeSpotify(), "auto", "off")[0])

    def test_auto_on_survives_odd_folder_names(self):
        here = self.dir / "a & b" / "é <x>"
        with mock.patch.object(patch, "HERE", here):
            self.go(FakeSpotify(), "auto", "on")
        script, pythonw = str(here.resolve() / "patch.py"), str(pathlib.Path(sys.executable).with_name("pythonw.exe"))
        self.assertEqual(self.windows.startup["spotify-cs"], f'"{pythonw}" "{script}" check signin')
        ns = "{http://schemas.microsoft.com/windows/2004/02/mit/task}"
        task = ET.fromstring(self.windows.tasks["spotify-cs"].decode("utf-16"))
        value = lambda tag: task.find(f".//{ns}{tag}").text
        self.assertEqual((value("Command"), value("Arguments")), (pythonw, f'"{script}" check hourly'))
        self.assertEqual((value("Interval"), value("StartWhenAvailable")), ("PT1H", "true"))
        self.assertEqual((value("DisallowStartIfOnBatteries"), value("StopIfGoingOnBatteries")), ("false", "false"))

    def test_auto_on_is_all_or_nothing(self):
        self.windows.refuses = True
        _, err = self.go(FakeSpotify(), "auto", "on")
        self.assertIn("Access is denied", err)
        self.assertEqual(self.windows.startup, {})
        self.windows.refuses = False
        pathlib.Path(sys.executable).with_name("pythonw.exe").unlink()
        _, err = self.go(FakeSpotify(), "auto", "on")
        self.assertIn("pythonw.exe", err)
        self.assertEqual((self.windows.startup, self.windows.tasks), ({}, {}))

    def test_auto_status(self):
        status = lambda: self.go(FakeSpotify(), "auto")[0]
        self.assertIn("is off", status())
        self.go(FakeSpotify(), "auto", "on")
        self.assertIn("is on", status())
        self.check("hourly", FakeSpotify(running=False))
        self.assertIn("theme put back", status())
        with mock.patch.object(patch, "HERE", self.dir / "moved"):
            self.assertIn("run python patch.py auto on again", status())
        self.windows.tasks.clear()
        self.assertIn("half set up", status())

    def test_restore_turns_it_off(self):
        self.go(FakeSpotify())
        self.go(FakeSpotify(), "auto", "on")
        out, err = self.go(FakeSpotify(), "restore")
        self.assertIsNone(err)
        self.assertIn("automatic reapply is off now", out)
        self.assertEqual((self.windows.startup, self.windows.tasks), ({}, {}))

    def test_restore_turns_it_off_even_with_nothing_to_restore(self):
        self.go(FakeSpotify(), "auto", "on")
        out, err = self.go(FakeSpotify(), "restore")
        self.assertIn("nothing to restore", err)
        self.assertEqual((self.windows.startup, self.windows.tasks), ({}, {}))

    def test_task_that_cannot_be_removed_is_not_called_off(self):
        self.go(FakeSpotify())
        self.go(FakeSpotify(), "auto", "on")
        self.windows.keeps = True
        for words in (["auto", "off"], ["restore"]):
            out, err = self.go(FakeSpotify(), *words)
            self.assertIn("Access is denied", err or "")
            self.assertNotIn("off now", out)
        self.assertTrue(patch.is_patched(patch.SPA))  # restoring would not have lasted

    def test_unknown_words_do_nothing(self):
        before = patch.SPA.read_bytes()
        for words in (["restroe"], ["auto", "of"], ["check"], ["restore", "now"]):
            s = FakeSpotify()
            _, err = self.go(s, *words)
            self.assertIn("python patch.py restore", err)
            self.assertEqual((s.log, patch.SPA.read_bytes()), ([], before))

    def test_hint_only_while_off(self):
        self.assertIn("auto on", self.go(FakeSpotify())[0])
        self.go(FakeSpotify(), "auto", "on")
        self.assertNotIn("auto on", self.go(FakeSpotify())[0])


if __name__ == "__main__":
    unittest.main()
