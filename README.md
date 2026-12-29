# spotify-cs

A custom dark theme for the Spotify desktop app on Windows. It patches Spotify's UI bundle with a colour scheme, some CSS, and a few small JS extensions. No extra tools are needed beyond Python.

![Screenshot](docs/preview.png)

## Features

- **Dark theme** with flat, bordered panels and rounded cards
- **Dynamic accent colour** pulled from the current track's cover art, with a smooth transition between songs
- **Figtree** as the font throughout; Spotify's own is a switch away in the settings panel
- **Blurred cover backdrop** behind the main view and the gaps between panels (toggle with `Alt+B`); page header tints are removed so the backdrop shows through
- **Loading page**: while Spotify starts, the cat runs along the progress bar over the last backdrop while a pair of pixel eyes watches it, and the app fades in once everything is there; any click or key skips it
- **Settings panel** (`Alt+S`): switch parts of the look on or off, and bring back anything the theme hides, without patching again
- **Now-playing mode**: after a minute without input (off by default, switch it on with `Alt+S`), Spotify fades away and leaves the cover, the title and the cat asleep on top; `Alt+N` starts it right away, any input ends it
- **Playlist folder covers**: put a picture in `folders/` named after the playlist folder
- **Picture headers** on artists, On Repeat and mixes melt into the backdrop and fade as you scroll
- **Fullscreen look**: blurred cover, large artwork and title with the lyrics beside them, and controls that fade away when idle and stay away until you move the mouse
- **Pinned cover**: click the small cover in the player bar to pin a large one above it; click the large cover to unpin
- **Page transitions** when switching pages, and a soft fade as things scroll into view
- **Hidden top bar**: slides down when you hover the top edge where its buttons are; bell, friend activity and Browse are hidden
- **oneko** cat that scratches, dashes along the player bar and wanders all over the window, around the pinned cover or the large one in fullscreen; click it to send it to sleep on the bar, click again to wake it. In fullscreen it sleeps on its own cat tree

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
| `Alt+F` | Fullscreen, and back |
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
├── assets/         # the cat, and the Figtree font with its licence
├── folders/        # covers for playlist folders, e.g. Chill.jpg for "Chill"
├── tests/          # for patch.py, and browser/ for the theme's features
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
    ├── starting.js    # loading page
    ├── shortcuts.js   # keys for home, search, fullscreen, profile and settings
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

## After Spotify updates

An update puts Spotify's original look back. Either run `python patch.py` again, or let Windows do it:

```
python patch.py auto on
```

Windows then checks shortly after you sign in, and once an hour. At sign-in it restarts Spotify with the theme if needed. The hourly check never closes Spotify: it waits until you have closed it yourself, so if you never do, the theme comes back at the next sign-in. Nothing keeps running in between.

`python patch.py auto` says whether it's on and what the last check did. `python patch.py auto off` removes it. After moving this folder, run `auto on` again.

If an update changed something the theme needs, the settings panel (`Alt+S`) lists what may not work.

## Restore the original look

```
python patch.py restore
```

This puts back the original UI file and deletes the backup, closing and reopening Spotify if needed. It also turns `auto` off. Running `python patch.py` afterwards starts fresh.

## Customising

- **Colours:** edit `color.ini`, then run `python patch.py` again.
- **Styling:** edit `user.css`, then run `python patch.py` again.
- **Folder covers:** put pictures in `folders/`, named after your playlist folders (`Chill.jpg` for "Chill"; capitals don't matter), then run `python patch.py` again. Leave out characters Windows doesn't allow in file names, so "Rock / Metal" is `Rock Metal.jpg`.
- **Add or remove features:** every `.js` file in `extensions/` is loaded automatically, so add or delete files there. Anything left in that folder still runs.

## Tests

```
python -m unittest discover tests
```

checks `patch.py`. The theme's features have their own tests, which need [Node](https://nodejs.org) and download a test browser once:

```
cd tests/browser
npm install
npm test
```

They run on stand-in pages styled with the CSS of the Spotify on your computer, so they catch mistakes in the theme, not everything a Spotify update can change.

## Notes

- Several rules rely on Spotify's current internal layout (`#main-view`, `data-testid` attributes), so an update may break some of them.

## Licence

The code is under the [MIT licence](LICENSE). `assets/oneko.gif` is not mine and isn't covered by it. The font, [Figtree](https://github.com/erikdkennedy/figtree), is under the SIL Open Font License (`assets/figtree-LICENSE.txt`).

## Disclaimer

This project is not affiliated with, endorsed by, or supported by Spotify. It modifies Spotify's local application files, which Spotify's Terms of Service may prohibit, so use it at your own risk. It only changes the interface on your own machine and doesn't touch your account or Spotify's servers, but Spotify has not approved this and could act against modified clients. Keep a way to get the stock app back: `python patch.py restore`, or reinstall Spotify.