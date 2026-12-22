"""Applies the theme to Spotify (python patch.py) or puts the original back (python patch.py restore).

Closes Spotify first if it is running, and opens it again afterwards."""
import os, re, sys, json, time, shutil, zipfile, pathlib, subprocess, configparser

APPS = pathlib.Path(os.environ["APPDATA"]) / "Spotify" / "Apps"
SPA, BAK = APPS / "xpui.spa", APPS / "xpui.spa.bak"
TMP = APPS / "xpui.spa.tmp"
EXE = APPS.parent / "Spotify.exe"
HERE = pathlib.Path(__file__).parent
EXTS = sorted((HERE / "extensions").glob("*.js"))
FOLDERS = HERE / "folders"  # covers for playlist folders, named after them
IMAGES = {".jpg", ".jpeg", ".png", ".webp", ".gif", ".avif"}

# Parts of Spotify the theme hooks into, and what stops working without each one. Some of Spotify's
# interface (#main-view, the sidebars) isn't stored in xpui.spa, so it can't be checked here.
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
]


def is_patched(p):
    try:
        with zipfile.ZipFile(p) as z:
            return "theme.css" in z.namelist()
    except zipfile.BadZipFile:
        return False


def preflight(restoring):
    """Everything that can be ruled out before Spotify is closed."""
    if not SPA.exists():
        sys.exit("xpui.spa not found - Spotify not at %APPDATA%\\Spotify (Store version?)")
    patched = is_patched(SPA)
    if restoring and not patched:  # original, or updated by Spotify since: a leftover backup would be older
        sys.exit("nothing to restore - Spotify isn't patched")
    if BAK.exists() or not patched:
        return
    if restoring:
        sys.exit("no backup found - reinstall Spotify")
    else:
        sys.exit("already patched but backup is missing - reinstall Spotify, then run again")


def quiet(*cmd):
    return subprocess.run(cmd, capture_output=True, text=True).stdout or ""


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


def missing_parts(spa):
    with zipfile.ZipFile(spa) as z:
        code = [z.read(n) for n in z.namelist() if n.endswith((".js", ".css")) and "/" not in n]
    return [(part, feature) for part, feature in PARTS if not any(part.encode() in c for c in code)]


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


def build():
    print("patching...")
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
    tags = b'<script src="folder-covers.js"></script>' + tags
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
                for name, f in cover_files.items():
                    zout.writestr(name, f.read_bytes())
                for f in (HERE / "assets").glob("*"):
                    zout.writestr("assets/" + f.name, f.read_bytes())
                for e in EXTS:
                    zout.writestr(f"extensions/{e.name}", e.read_bytes())
        swap_in()
    finally:
        TMP.unlink(missing_ok=True)

    missing = missing_parts(BAK)
    print("checking theme...", f"{len(missing)} warning{'s' * (len(missing) != 1)}" if missing else "all parts found")
    if (HERE / "extensions" / "settings.js").exists():
        print("Alt+S in Spotify opens the theme settings")
    for part, feature in missing:
        print(f"  - may not work in this Spotify version: {feature} ({part} not found)")


def main(argv):
    restoring = "restore" in argv
    preflight(restoring)
    was_running = close()
    try:
        restore() if restoring else build()
    finally:
        if was_running:
            reopen()
    print("done")


if __name__ == "__main__":
    sys.stdout.reconfigure(errors="replace")  # folder names the terminal can't show print as ?
    main(sys.argv[1:])
