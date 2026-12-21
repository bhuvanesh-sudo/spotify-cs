# spotify-cs

A custom dark theme for the Spotify desktop app on Windows. It patches Spotify's UI bundle with a colour scheme, some CSS, and a few small JS extensions. No extra tools are needed beyond Python.

![Screenshot](assets/screenshot.png)

## Features

- **Dark theme** with flat, bordered panels and rounded cards
- **Dynamic accent colour** pulled from the current track's cover art, with a smooth transition between songs
- **Blurred cover backdrop** behind the main view and the gaps between panels (toggle with `Alt+B`); page header tints are removed so the backdrop shows through
- **Pinned cover**: click the small cover in the player bar to pin a large one above it; click the large cover to unpin
- **Page transitions** when switching pages
- **Simplified top bar**: bell, friend activity and Browse buttons hidden, narrower search box
- **oneko** cat that runs along the player bar

## Project structure

```
spotify-cs/
├── patch.py        # applies / restores the theme
├── color.ini       # base colour palette
├── user.css        # styling
├── assets/
│   ├── oneko.gif
│   └── screenshot1.png
└── extensions/
    ├── accent.js      # cover-art accent colour, backdrop, pinned cover
    ├── header.js      # clears page header tints
```

## Install

Requires Windows, Python 3, and the regular (non-Store) Spotify desktop app.

1. Close Spotify completely:
   ```
   taskkill /f /im spotify.exe
   ```
2. From the project folder, run:
   ```
   python patch.py
   ```
3. Open Spotify again once the script prints `done`.

The first run saves a backup of Spotify's original UI file (`xpui.spa.bak`) in `%APPDATA%\Spotify\Apps`.

## Restore the original look

```
python patch.py restore
```

## Customising

- **Colours:** edit `color.ini`, then run `python patch.py` again.
- **Styling:** edit `user.css`, then run `python patch.py` again.
- **Add or remove features:** every `.js` file in `extensions/` is loaded automatically, so add or delete files there. Anything left in that folder still runs.
- **Backdrop strength:** change the `.8` in the `.bd::after` rule of `user.css` (lower shows more of the cover).

## Notes

- Spotify updates will overwrite the patch. Just run `python patch.py` again.
- Several rules rely on Spotify's current internal layout (`#main-view`, `data-testid` attributes), so an update may break some of them.
- This modifies Spotify's local files and isn't affiliated with Spotify.