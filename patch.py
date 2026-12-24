"""Applies the theme to Spotify (python patch.py) or puts the original back (python patch.py restore).

Closes Spotify first if it is running, and opens it again afterwards.

python patch.py auto on lets Windows run "patch.py check" at sign-in and every hour, which puts the theme
back after Spotify has updated."""
import io, os, re, sys, json, time, shutil, zipfile, pathlib, tempfile, contextlib, subprocess, configparser
from xml.sax.saxutils import escape
try:
    import winreg
except ImportError:  # not Windows: only the tests get here
    winreg = None

USAGE = """  python patch.py            apply the theme
  python patch.py restore    put Spotify's original look back
  python patch.py auto on    put the theme back by itself after Spotify updates
  python patch.py auto off   stop doing that
  python patch.py auto       is it on, and what did the last check do"""

APPS = pathlib.Path(os.environ["APPDATA"]) / "Spotify" / "Apps"
SPA, BAK = APPS / "xpui.spa", APPS / "xpui.spa.bak"
TMP = APPS / "xpui.spa.tmp"
LOCK = APPS / "theme.lock"  # there while a run is busy
EXE = APPS.parent / "Spotify.exe"
SNAPSHOT = APPS.parent / "v8_context_snapshot.bin"  # Spotify's main code; only read, to look for PARTS
HERE = pathlib.Path(__file__).parent
EXTS = sorted((HERE / "extensions").glob("*.js"))
LOG = HERE / "auto.log"  # what the automatic runs did
AUTO = "spotify-cs"  # name of the startup entry and of the hourly task
STARTUP = r"Software\Microsoft\Windows\CurrentVersion\Run"
FOLDERS = HERE / "folders"  # covers for playlist folders, named after them
IMAGES = {".jpg", ".jpeg", ".png", ".webp", ".gif", ".avif"}

# Parts of Spotify the theme hooks into, and what stops working without each one. They're looked up in
# xpui.spa and in SNAPSHOT.
PARTS = [
    ('data-testid":"topbar"', "solid bar over playlists"),
    ("topbar-content", "bar appearing together with its title"),
    ("grid-area:global-nav", "hidden top bar"),
    ("body-drag-top", "dragging the window by the hidden top bar"),
    ("cover-art-image", "accent colour, backdrop and pinned cover"),
    ("playback-progressbar", "accent-coloured progress bar and the cat"),
    ('data-testid":"context-item-link"', "now-playing mode"),
    ('data-testid":"playback-position"', "now-playing mode starting by itself"),
    ("listrow-title-", "folder covers"),
    ("encore-bright-accent-set", "accent-coloured play buttons"),
    ("tracklist-row", "song row highlight"),
    ("aria-colcount", "lighter column header in playlists"),
    ('data-testid":"home-page"', "page transition on Home"),
    ('data-testid":"playlist-page"', "page transition on playlists"),
    ('data-testid":"background-image"', "picture headers melting into the backdrop"),
    ("watch-feed-entity-button", "hiding the track previews button"),
    ("os-theme-spotify", "invisible scrollbars"),
    ("lyrics-npv-section", "lyrics preview card"),
    ("npv-artist-bio-button", "artist card in now playing"),
    ("section-background-base", "see-through cards in now playing"),
    ("panel-overlay", "clean switch between queue and now playing"),
    ("entity-image", "queue without cover shadows"),
    ("over-cinema-scroll", "fullscreen look"),
    ("cinema-npv", "clean opening and closing of fullscreen"),
    ("lyrics-color-background", "lyrics colours"),
    ("user-widget-link", "shortcuts for profile and settings"),
    ("user-widget-menu", "shortcuts for profile and settings"),
    ("home-button", "shortcut for home"),
    ("setWindowButtonsVisibility", "hiding the window buttons"),
]


def is_patched(p):
    try:
        with zipfile.ZipFile(p) as z:
            return "theme.css" in z.namelist()
    except zipfile.BadZipFile:
        return False


def whole(p):
    try:
        with zipfile.ZipFile(p) as z:
            return "index.html" in z.namelist() and z.testzip() is None
    except zipfile.BadZipFile:
        return False


def preflight(restoring):
    """Everything that can be ruled out before Spotify is closed."""
    if not SPA.exists():
        sys.exit("xpui.spa not found - Spotify not at %APPDATA%\\Spotify (Store version?)")
    if not whole(SPA):  # before anything else: a backup of a broken file would be worthless
        sys.exit("xpui.spa is incomplete - if Spotify is updating, wait a moment and run again; otherwise reinstall Spotify")
    patched = is_patched(SPA)
    if restoring and not patched:  # original, or updated by Spotify since: a leftover backup would be older
        sys.exit("nothing to restore - Spotify isn't patched")
    if BAK.exists() or not patched:
        return
    if restoring:
        sys.exit("no backup found - reinstall Spotify")
    else:
        sys.exit("already patched but backup is missing - reinstall Spotify, then run again")


def command(*cmd):
    # without the flag a black window would flash up during automatic runs
    return subprocess.run(cmd, capture_output=True, text=True, errors="replace",
                          creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))


def quiet(*cmd):
    return command(*cmd).stdout or ""


def running():
    return "spotify.exe" in quiet("tasklist", "/fi", "imagename eq spotify.exe", "/nh").lower()


def closed_within(seconds):
    end = time.monotonic() + seconds
    while running():
        if time.monotonic() >= end:
            return False
        time.sleep(.25)
    return True


def close():
    """Closes Spotify and returns whether it was running."""
    if not running():
        return False
    print("closing Spotify...")
    quiet("taskkill", "/im", "spotify.exe")  # no /f: a normal close lets Spotify save its window size
    if not closed_within(10):
        print("  it didn't close by itself (maybe it stays in the tray), so it was force-closed;")
        print("  it may forget its window size this time")
        quiet("taskkill", "/f", "/im", "spotify.exe")
        if not closed_within(5):
            sys.exit("couldn't close Spotify - close it yourself, then run again")
    return True


def reopen():
    if not EXE.exists():
        print(f"{EXE} not found - open it yourself")
        return
    print("opening Spotify")
    os.startfile(EXE)


def swap_in():
    """Replaces xpui.spa in one go, so Spotify never sees a half-written file."""
    for left in range(20, -1, -1):
        try:
            return os.replace(TMP, SPA)
        except PermissionError:  # Windows can hold the file for a moment after Spotify exits
            if not left:
                raise
            time.sleep(.25)


def missing_parts(spa, snapshot):
    """(missing, unsure): the PARTS this Spotify doesn't have, and those that couldn't be looked up."""
    with zipfile.ZipFile(spa) as z:
        code = [z.read(n) for n in z.namelist() if n.endswith((".js", ".css")) and "/" not in n]
    absent = [(part, feature) for part, feature in PARTS if not any(part.encode() in c for c in code)]
    if not absent:
        return [], []
    try:
        main = snapshot.read_bytes()
    except OSError:
        return [], absent
    # text in there is stored with either one or two bytes per letter
    return [(p, f) for p, f in absent if p.encode() not in main and p.encode("utf-16-le") not in main], []


def folder_covers():
    """{playlist folder name: image file}, from the folders directory."""
    covers = {}
    for f in sorted(FOLDERS.glob("*")) if FOLDERS.is_dir() else []:
        if f.suffix.lower() not in IMAGES:
            print(f"  - folders/{f.name} skipped: not a picture Spotify can show ({', '.join(sorted(IMAGES))})")
        elif f.stem in covers:
            print(f"  - folders/{f.name} skipped: {covers[f.stem].name} is already the cover for that folder")
        else:
            covers[f.stem] = f
            if f.stat().st_size > 3_000_000:
                print(f"  - folders/{f.name} is large; a smaller picture uses less memory")
    if covers:
        print("folder covers:", ", ".join(covers))
    return covers


def restore():
    try:
        shutil.copy2(BAK, TMP)
        swap_in()
    finally:
        TMP.unlink(missing_ok=True)
    BAK.unlink()
    print("restored")


class UpdatedMeanwhile(SystemExit):
    pass


def build(only_while_closed=False):
    """Returns the parts that may not work, or None if Spotify was opened meanwhile and only_while_closed is set."""
    print("patching...")
    version = lambda: (SPA.stat().st_size, SPA.stat().st_mtime_ns)
    before = version()
    # Unpatched xpui.spa = fresh install or a Spotify update: always take a new backup,
    # otherwise a stale .bak from an older version would overwrite the new UI.
    if not is_patched(SPA):
        shutil.copy2(SPA, BAK)

    cp = configparser.ConfigParser()
    cp.read(HERE / "color.ini")
    c = {k: v.strip().lstrip("#") for k, v in cp["dark"].items()}
    rgb = lambda h: ",".join(str(int(h[i:i + 2], 16)) for i in (0, 2, 4))

    spice = "".join(f"--spice-{k}:#{h};--spice-rgb-{k}:{rgb(h)};" for k, h in c.items())
    spice += f"--accent:#{c['button']};--accent-active:#{c['button-active']};--spice-button:var(--accent);--spice-button-active:var(--accent-active);"
    native = (
        f"--background-base:#{c['main']};--background-highlight:#{c['card']};"
        f"--background-press:#{c['background']};--background-elevated-base:#{c['card']};"
        f"--background-elevated-highlight:#{c['player']};--background-tinted-base:#{c['card']};"
        f"--text-base:#{c['text']};--text-subdued:#{c['subtext']};"
        f"--text-bright-accent:#{c['button-active']};--essential-bright-accent:#{c['button']};"
        f"--essential-base:#{c['text']};--essential-subdued:#{c['subtext']};"
    )
    css = f":root,.encore-dark-theme{{{spice}{native}}}\n".encode() + (HERE / "user.css").read_bytes()
    tags = "".join(f'<script src="extensions/{e.name}"></script>' for e in EXTS).encode()
    covers = folder_covers()
    # numbered, so any folder name works; json.dumps escapes everything that isn't plain ASCII
    cover_files = {f"assets/folders/{i}{f.suffix.lower()}": f for i, f in enumerate(covers.values())}
    cover_js = "window.__FOLDER_COVERS = " + json.dumps(dict(zip(covers, ("/" + n for n in cover_files)))) + ";\n"
    missing, unsure = missing_parts(BAK, SNAPSHOT)
    features = list(dict.fromkeys(f for _, f in missing))  # two parts can belong to the same feature
    status_js = "window.__THEME_MISSING = " + json.dumps(features) + ";\n"  # listed in the settings panel
    tags = b'<script src="folder-covers.js"></script><script src="theme-status.js"></script>' + tags
    greens = [(re.compile(rb"#1ed760", re.I), b"var(--accent-active)"), (re.compile(rb"#3be477", re.I), b"var(--accent-active)"),
              (re.compile(rb"#1db954", re.I), b"var(--accent)"), (re.compile(rb"#169c46", re.I), b"var(--accent)")]

    try:
        with zipfile.ZipFile(BAK) as zin:
            names = zin.namelist()
            css_files = [n for n in names if n.endswith(".css") and "/" not in n]
            with zipfile.ZipFile(TMP, "w", zipfile.ZIP_DEFLATED) as zout:
                for item in zin.infolist():
                    data = zin.read(item.filename)
                    if item.filename in css_files:
                        for rx, b in greens:
                            data = rx.sub(b, data)
                    elif item.filename == "index.html":
                        ok = b"</head>" in data and b"</body>" in data
                        if not ok:
                            sys.exit("unexpected index.html - this Spotify version isn't supported")
                        data = data.replace(b"</head>", b'<link rel="stylesheet" href="theme.css"></head>')
                        data = data.replace(b"</body>", tags + b"</body>")
                    zout.writestr(item, data)
                zout.writestr("theme.css", css)
                zout.writestr("folder-covers.js", cover_js)
                zout.writestr("theme-status.js", status_js)
                for name, f in cover_files.items():
                    zout.writestr(name, f.read_bytes())
                for f in (HERE / "assets").glob("*"):
                    zout.writestr("assets/" + f.name, f.read_bytes())
                for e in EXTS:
                    zout.writestr(f"extensions/{e.name}", e.read_bytes())
        if only_while_closed and running():
            return None
        if version() != before:  # don't put the old interface over a new one
            raise UpdatedMeanwhile("Spotify updated itself just now - run again")
        swap_in()
    finally:
        TMP.unlink(missing_ok=True)

    print("checking theme...", f"{len(missing)} warning{'s' * (len(missing) != 1)}" if missing
          else f"couldn't check {len(unsure)}" if unsure else "all parts found")
    if (HERE / "extensions" / "settings.js").exists():
        print("Alt+S in Spotify opens the theme settings")
    for part, feature in missing:
        print(f"  - may not work in this Spotify version: {feature} ({part} not found)")
    for part, feature in unsure:
        print(f"  - couldn't check: {feature} ({part}; {SNAPSHOT.name} can't be read)")
    return missing


@contextlib.contextmanager
def locked():
    """Keeps a manual and an automatic run from working on the same files."""
    try:
        if time.time() - LOCK.stat().st_mtime > 600:  # left behind by a run that was cut off
            LOCK.unlink()
    except FileNotFoundError:
        pass
    try:
        os.close(os.open(LOCK, os.O_CREAT | os.O_EXCL))
    except FileExistsError:
        sys.exit("another run of patch.py is busy - try again in a moment")
    try:
        yield
    finally:
        LOCK.unlink(missing_ok=True)


def complete(p):
    """False while Spotify may still be writing this file."""
    return time.time() - p.stat().st_mtime > 120 and whole(p)


UPDATING = "Spotify may still be updating"


def look_after(when):
    """One automatic run. Returns what it did."""
    if not SPA.exists():
        return "Spotify not found"
    with locked():
        if not startup_entry():
            return "turned off meanwhile"
        if is_patched(SPA):
            return "theme in place"
        if not complete(SPA):
            return UPDATING
        waiting = "theme gone, waiting for Spotify to be closed"
        if when == "hourly":  # may be in the middle of a song
            missing = None if running() else build(only_while_closed=True)
            if missing is None:
                return waiting
        else:
            was_running = close()
            try:
                missing = build()
            finally:
                if was_running:
                    reopen()
        return "theme put back" + (f", {len(missing)} may not work" if missing else "")


def look_again(when):
    try:
        return look_after(when)
    except (PermissionError, UpdatedMeanwhile):  # the file is in use, or was replaced under our hands
        return UPDATING


def note(when, text):
    """Adds a line to the log. The same thing happening again only updates the last line."""
    lines = LOG.read_text("utf-8").splitlines() if LOG.exists() else []
    if lines and lines[-1].endswith(f"  {text}"):
        lines.pop()
    lines.append(f"{time.strftime('%Y-%m-%d %H:%M')}  {when}  {text}")
    LOG.write_text("\n".join(lines[-50:]) + "\n", "utf-8")


def check(when):
    try:
        with contextlib.redirect_stdout(io.StringIO()):  # there's no window to print to
            if when == "signin":
                time.sleep(60)  # let Windows and Spotify finish starting
            text = look_again(when)
            for _ in range(2 if when == "signin" else 0):
                if text != UPDATING:
                    break
                time.sleep(130)  # Spotify often installs an update as it starts; the hourly checks can't step in while it's open
                text = look_again(when)
    except SystemExit as e:
        text = f"failed: {e.code}"
    except Exception as e:
        text = f"failed: {e}"
    note(when, " ".join(text.split()))


def startup_entry():
    try:
        with winreg.CreateKey(winreg.HKEY_CURRENT_USER, STARTUP) as key:
            return winreg.QueryValueEx(key, AUTO)[0]
    except FileNotFoundError:
        return None


def auto_command(when):
    """(program, arguments) of an automatic run. pythonw is Python without a window."""
    return pathlib.Path(sys.executable).with_name("pythonw.exe"), f'"{HERE.resolve() / "patch.py"}" check {when}'


def auto_on():
    program, arguments = auto_command("signin")
    if not program.exists():
        sys.exit(f"{program} not found - automatic runs need the regular Python from python.org")
    entry = f'"{program}" {arguments}'
    if len(entry) > 260:  # Windows ignores longer ones
        sys.exit("the path to this folder is too long for Windows' startup list - move it somewhere shorter")
    user = "\\".join(filter(None, (os.environ.get("USERDOMAIN"), os.environ.get("USERNAME"))))
    task = f"""<?xml version="1.0" encoding="UTF-16"?>
<Task version="1.2" xmlns="http://schemas.microsoft.com/windows/2004/02/mit/task">
  <RegistrationInfo><Description>Puts the spotify-cs theme back after Spotify updates</Description></RegistrationInfo>
  <Triggers><TimeTrigger>
    <Repetition><Interval>PT1H</Interval></Repetition>
    <StartBoundary>{time.strftime("%Y-%m-%dT%H:%M:%S")}</StartBoundary>
  </TimeTrigger></Triggers>
  <Principals><Principal id="Author">
    <UserId>{escape(user)}</UserId><LogonType>InteractiveToken</LogonType><RunLevel>LeastPrivilege</RunLevel>
  </Principal></Principals>
  <Settings>
    <MultipleInstancesPolicy>IgnoreNew</MultipleInstancesPolicy>
    <DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries>
    <StopIfGoingOnBatteries>false</StopIfGoingOnBatteries>
    <StartWhenAvailable>true</StartWhenAvailable>
    <ExecutionTimeLimit>PT5M</ExecutionTimeLimit>
  </Settings>
  <Actions Context="Author"><Exec>
    <Command>{escape(str(program))}</Command><Arguments>{escape(auto_command("hourly")[1])}</Arguments>
  </Exec></Actions>
</Task>
"""
    with tempfile.TemporaryDirectory() as tmp:
        xml = pathlib.Path(tmp) / "task.xml"
        xml.write_text(task, "utf-16")
        done = command("schtasks", "/create", "/tn", AUTO, "/xml", str(xml), "/f")
    if done.returncode:
        sys.exit(f"couldn't set up the hourly check: {(done.stderr or done.stdout or '').strip()}")
    with winreg.CreateKey(winreg.HKEY_CURRENT_USER, STARTUP) as key:
        winreg.SetValueEx(key, AUTO, 0, winreg.REG_SZ, entry)
    print("automatic reapply is on: Windows checks a minute after you sign in and once an hour")
    print("hourly checks never close Spotify; python patch.py auto off stops this")


def task_exists():
    return not command("schtasks", "/query", "/tn", AUTO).returncode


def auto_off():
    """Returns whether there was anything to remove."""
    removed = task_exists()
    if removed:
        done = command("schtasks", "/delete", "/tn", AUTO, "/f")
        if done.returncode:  # set up by an administrator, for example
            sys.exit(f"couldn't turn automatic reapply off: {(done.stderr or done.stdout or '').strip()}\n"
                     f"delete the task {AUTO} in Task Scheduler, then run this again")
    try:
        with winreg.CreateKey(winreg.HKEY_CURRENT_USER, STARTUP) as key:
            winreg.DeleteValue(key, AUTO)
        removed = True
    except FileNotFoundError:
        pass
    return removed


def auto_status():
    entry, task = startup_entry(), task_exists()
    if not entry and not task:
        return "automatic reapply is off - python patch.py auto on starts it"
    if not entry or not task:
        return "automatic reapply is only half set up - run python patch.py auto on again"
    if auto_command("signin")[1] not in entry:
        return "automatic reapply is set up for another folder - run python patch.py auto on again"
    last = LOG.read_text("utf-8").splitlines()[-1:] if LOG.exists() else []
    return "automatic reapply is on\nlast check: " + (last[0] if last else "none yet")


def main(argv):
    if argv in (["check", "signin"], ["check", "hourly"]):
        return check(argv[1])
    if argv == ["auto"]:
        return print(auto_status())
    if argv == ["auto", "on"]:
        return auto_on()
    if argv == ["auto", "off"]:
        return print("automatic reapply is off now" if auto_off() else "automatic reapply wasn't on")
    if argv not in ([], ["restore"]):
        sys.exit(f"unknown command: {' '.join(argv)}\n{USAGE}")

    restoring = argv == ["restore"]
    if restoring and auto_off():  # first, or the theme would come back within the hour
        print("automatic reapply is off now")
    preflight(restoring)
    with locked():
        was_running = close()
        try:
            restore() if restoring else build()
        finally:
            if was_running:
                reopen()
    if not restoring and not startup_entry():
        print("python patch.py auto on puts the theme back by itself after Spotify updates")
    print("done")


if __name__ == "__main__":
    if sys.stdout:  # pythonw has none
        sys.stdout.reconfigure(errors="replace")  # folder names the terminal can't show print as ?
    main(sys.argv[1:])
