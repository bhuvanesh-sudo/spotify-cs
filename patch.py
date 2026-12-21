import os, re, sys, shutil, zipfile, pathlib, configparser

APPS = pathlib.Path(os.environ["APPDATA"]) / "Spotify" / "Apps"
SPA, BAK = APPS / "xpui.spa", APPS / "xpui.spa.bak"
TMP = APPS / "xpui.spa.tmp"
HERE = pathlib.Path(__file__).parent
EXTS = sorted((HERE / "extensions").glob("*.js"))


def is_patched(p):
    try:
        with zipfile.ZipFile(p) as z:
            return "theme.css" in z.namelist()
    except zipfile.BadZipFile:
        return False


print("spa:", SPA, SPA.exists())
if not SPA.exists():
    sys.exit("xpui.spa not found - Spotify not at %APPDATA%\\Spotify (Store version?)")

if "restore" in sys.argv:
    if not BAK.exists():
        sys.exit("nothing to restore" if not is_patched(SPA) else "no backup found - reinstall Spotify")
    shutil.copy2(BAK, SPA)
    BAK.unlink()
    print("restored")
    sys.exit()

# Unpatched xpui.spa = fresh install or a Spotify update: always take a new backup,
# otherwise a stale .bak from an older version would overwrite the new UI.
if not is_patched(SPA):
    shutil.copy2(SPA, BAK)
elif not BAK.exists():
    sys.exit("already patched but backup is missing - reinstall Spotify, then run again")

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
greens = [(re.compile(rb"#1ed760", re.I), b"var(--accent-active)"), (re.compile(rb"#3be477", re.I), b"var(--accent-active)"),
          (re.compile(rb"#1db954", re.I), b"var(--accent)"), (re.compile(rb"#169c46", re.I), b"var(--accent)")]

try:
    with zipfile.ZipFile(BAK) as zin:
        names = zin.namelist()
        css_files = [n for n in names if n.endswith(".css") and "/" not in n]
        print("files:", len(names), "| css targets:", css_files)
        with zipfile.ZipFile(TMP, "w", zipfile.ZIP_DEFLATED) as zout:
            for item in zin.infolist():
                data = zin.read(item.filename)
                if item.filename in css_files:
                    for rx, b in greens:
                        data = rx.sub(b, data)
                elif item.filename == "index.html":
                    ok = b"</head>" in data and b"</body>" in data
                    print("head/body found:", ok)
                    if not ok:
                        sys.exit("unexpected index.html - this Spotify version isn't supported")
                    data = data.replace(b"</head>", b'<link rel="stylesheet" href="theme.css"></head>')
                    data = data.replace(b"</body>", tags + b"</body>")
                zout.writestr(item, data)
            zout.writestr("theme.css", css)
            for f in (HERE / "assets").glob("*"):
                zout.writestr("assets/" + f.name, f.read_bytes())
            for e in EXTS:
                zout.writestr(f"extensions/{e.name}", e.read_bytes())
    os.replace(TMP, SPA)  # atomic: Spotify never sees a half-written file
finally:
    TMP.unlink(missing_ok=True)
print("done - restart Spotify fully (taskkill /f /im spotify.exe)")