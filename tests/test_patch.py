"""Run with: python -m unittest discover tests"""
import contextlib, io, json, os, pathlib, sys, tempfile, unittest, zipfile
from unittest import mock

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
os.environ.setdefault("APPDATA", tempfile.gettempdir())
import patch

PARTS = " ".join(p for p, _ in patch.PARTS)


class FakeSpotify:
    """Stands in for tasklist, taskkill and starting the app. Time only moves when patch.py sleeps."""

    def __init__(self, running=True, closes=True, killable=True):
        self.on, self.closes, self.killable = running, closes, killable
        self.log, self.now = [], 0.0

    def run(self, cmd, **kw):
        if cmd[0] == "tasklist":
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
                                TMP=apps / "xpui.spa.tmp", FOLDERS=self.dir / "folders", EXE=self.dir / "Spotify.exe").items():
            p = mock.patch.object(patch, name, value)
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
        out, err = io.StringIO(), None
        with mock.patch.object(patch.subprocess, "run", spotify.run), \
             mock.patch.object(patch.time, "sleep", spotify.sleep), \
             mock.patch.object(patch.time, "monotonic", lambda: spotify.now), \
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


if __name__ == "__main__":
    unittest.main()
