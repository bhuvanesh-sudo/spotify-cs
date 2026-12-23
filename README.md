# spotify-cs

A custom dark theme for the Spotify desktop app on Windows. It patches Spotify's UI bundle with a colour scheme, some CSS, and a few small JS extensions. No extra tools are needed beyond Python.

![Screenshot](docs/preview.png)

## Features

- **Dark theme** with flat, bordered panels and rounded cards
- **Dynamic accent colour** pulled from the current track's cover art, with a smooth transition between songs
- **Blurred cover backdrop** behind the main view and the gaps between panels (toggle with `Alt+B`); page header tints are removed so the backdrop shows through
- **Settings panel** (`Alt+S`): switch parts of the look on or off, and bring back anything the theme hides, without patching again
- **Now-playing mode**: after a minute without input (off by default, switch it on with `Alt+S`), Spotify fades away and leaves the cover, title and cat; `Alt+N` starts it right away, any input ends it
- **Playlist folder covers**: put a picture in `folders/` named after the playlist folder
- **Picture headers** on artists, On Repeat and mixes melt into the backdrop and fade as you scroll
- **Fullscreen look**: blurred cover, large artwork and title with the lyrics beside them, and controls that fade away when idle
- **Pinned cover**: click the small cover in the player bar to pin a large one above it; click the large cover to unpin
- **Page transitions** when switching pages, and a soft fade as things scroll into view
- **Hidden top bar**: slides down when you hover the top edge where its buttons are; bell, friend activity and Browse are hidden
- **oneko** cat that scratches, dashes along the player bar and runs laps around the window; click it to send it to sleep on the bar, click again to wake it. In fullscreen it sleeps on its own cat tree

### Fullscreen

![Fullscreen with lyrics beside the cover](docs/fullscreen-view.png)

### Theme settings

Press `Alt+S` in Spotify to switch parts of the look on or off and bring back anything the theme hides. Changes apply at once and are remembered.

![Theme settings panel](docs/settings.png)

### Shortcuts

| Keys | |
|---|---|
| `Alt+H` | Home |
| `Alt+K` | Search |
| `Alt+P` | Your profile |
| `Alt+,` | Spotify's settings |
| `Alt+S` | Theme settings |
| `Alt+B` | Backdrop on or off |
| `Alt+N` | Now-playing mode |

## Project structure

```
spotify-cs/
├── patch.py        # applies / restores the theme
├── color.ini       # base colour palette
├── user.css        # styling
├── assets/
│   └── oneko.gif
├── folders/        # covers for playlist folders, e.g. Chill.jpg for "Chill"
├── docs/
│   ├── fullscreen-view.png
│   ├── preview.png
│   └── settings.png
└── extensions/
    ├── accent.js      # cover-art accent colour, backdrop, pinned cover
    ├── cat.js         # the cat
    ├── cattree.js     # its tree in fullscreen
    ├── folders.js     # playlist folder covers
    ├── fullscreen.js  # fullscreen look
    ├── header.js      # clears page header tints, plays page transitions
    ├── nowplaying.js  # now-playing mode
    ├── panels.js      # clean switch between queue and now playing
    ├── reveal.js      # fades things in as they scroll into view
    ├── settings.js    # settings panel
    ├── shortcuts.js   # keys for home, search, profile and settings
    └── topbar.js      # hidden top bar and window buttons
```

## Install

Requires Windows, Python 3, and the regular (non-Store) Spotify desktop app.

From the project folder, run:

```
python patch.py
```

If Spotify is open, the script closes it, applies the theme and opens it again. It then lists any part of the theme that may not work in your Spotify version.

The script saves a backup of Spotify's original UI file (`xpui.spa.bak`) in `%APPDATA%\Spotify\Apps`, and refreshes it whenever Spotify has updated.

## Restore the original look

```
python patch.py restore
```

This puts back the original UI file and deletes the backup, closing and reopening Spotify if needed. Running `python patch.py` afterwards starts fresh.

## Customising

- **Colours:** edit `color.ini`, then run `python patch.py` again.
- **Styling:** edit `user.css`, then run `python patch.py` again.
- **Folder covers:** put pictures in `folders/`, named after your playlist folders (`Chill.jpg` for "Chill"; capitals don't matter), then run `python patch.py` again. Leave out characters Windows doesn't allow in file names, so "Rock / Metal" is `Rock Metal.jpg`.
- **Add or remove features:** every `.js` file in `extensions/` is loaded automatically, so add or delete files there. Anything left in that folder still runs.

## Notes

- Spotify updates will overwrite the patch. Just run `python patch.py` again; it takes a fresh backup of the new version automatically.
- Several rules rely on Spotify's current internal layout (`#main-view`, `data-testid` attributes), so an update may break some of them.

## Disclaimer

This project is not affiliated with, endorsed by, or supported by Spotify. It modifies Spotify's local application files, which Spotify's Terms of Service may prohibit, so use it at your own risk. It only changes the interface on your own machine and doesn't touch your account or Spotify's servers, but Spotify has not approved this and could act against modified clients. Keep a way to get the stock app back: `python patch.py restore`, or reinstall Spotify.