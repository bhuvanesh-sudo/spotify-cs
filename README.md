# spotify-cs

A custom dark theme for the Spotify desktop app on Windows. It patches Spotify's UI bundle with a colour scheme, some CSS, and a few small JS extensions. No extra tools are needed beyond Python.

![Screenshot](docs/screenshot1.png)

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
│   └── oneko.gif
├── docs/
│   └── screenshot.png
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

The script saves a backup of Spotify's original UI file (`xpui.spa.bak`) in `%APPDATA%\Spotify\Apps`, and refreshes it whenever Spotify has updated.

## Restore the original look

```
python patch.py restore
```

This puts back the original UI file and deletes the backup. Running `python patch.py` afterwards starts fresh.

## Customising

- **Colours:** edit `color.ini`, then run `python patch.py` again.
- **Styling:** edit `user.css`, then run `python patch.py` again.
- **Add or remove features:** every `.js` file in `extensions/` is loaded automatically, so add or delete files there. Anything left in that folder still runs.
- **Backdrop strength:** change the `.8` in the `.bd::after` rule of `user.css` (lower shows more of the cover).

## Notes

- Spotify updates will overwrite the patch. Just run `python patch.py` again; it takes a fresh backup of the new version automatically.
- Several rules rely on Spotify's current internal layout (`#main-view`, `data-testid` attributes), so an update may break some of them.

## Disclaimer

This project is not affiliated with, endorsed by, or supported by Spotify. It modifies Spotify's local application files, which Spotify's Terms of Service may prohibit, so use it at your own risk. It only changes the interface on your own machine and doesn't touch your account or Spotify's servers, but Spotify has not approved this and could act against modified clients. Keep a way to get the stock app back: `python patch.py restore`, or reinstall Spotify.