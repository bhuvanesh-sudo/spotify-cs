# spotify-cs

A custom dark theme for the Spotify desktop app on Windows. It patches Spotify's UI bundle with a colour scheme, some CSS, and a few small JS extensions. No extra tools are needed beyond Python.

![Screenshot](assets/screenshot1.png)

## Features

- **Dark glass theme** with flat, bordered panels and rounded cards
- **Dynamic accent colour** pulled from the current track's cover art, with a smooth transition between songs
- **Blurred cover backdrop** behind the main view (toggle with `Alt+B`)
- **Fullscreen lyrics** button (`Alt+Enter`, `Esc` to exit)
- **Slim top bar** that appears when you move the mouse to the top of the window
- **oneko** cat that runs along the player bar

## Project structure

```
spotify-cs/
├── patch.py        # applies / restores the theme
├── color.ini       # base colour palette
├── user.css        # styling
├── assets/
│   ├── oneko.gif
│   └── screenshot.png
└── extensions/
    ├── accent.js          # cover-art accent colour + blurred backdrop
    ├── fullscreen.js      # fullscreen lyrics toggle
    ├── topbar_dropped.js  # auto-hiding top bar
    └── folders.js         # custom cover images for library folders
```

## Install

Requires Windows, Python 3, and the regular (non-Store) Spotify desktop app.

1. Close Spotify completely.
2. From the project folder, run:
   ```
   python patch.py
   ```
3. Restart Spotify fully:
   ```
   taskkill /f /im spotify.exe
   ```
   then open it again.

The first run saves a backup of Spotify's original UI file (`xpui.spa.bak`) in `%APPDATA%\Spotify\Apps`.

## Restore the original look

```
python patch.py restore
```

## Customising

- **Colours:** edit `color.ini`, then run `python patch.py` again.
- **Styling:** edit `user.css`, then run `python patch.py` again.
- **Add or remove features:** every `.js` file in `extensions/` is loaded automatically, so add or delete files there.

## Notes

- Spotify updates will overwrite the patch. Just run `python patch.py` again.
- This modifies Spotify's local files and isn't affiliated with Spotify.
