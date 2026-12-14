# How it works

A short tour for anyone changing the code. For the rules that keep it working
on old devices, see [AGENTS.md](../AGENTS.md#rules-for-changing-the-code).

```
 display (/desk/)            remote (/desk/remote)
   │  read key                  │  control key
   └──────────┬─────────────────┘
              ▼
   Cloudflare Worker (worker/index.js)  ──►  Spotify, Open-Meteo
              │
              ▼
        D1 database "desk"
```

## The pieces

- **Static pages**, built by Vite into `dist/` and served by Cloudflare
  straight from the edge:
  - `desk/index.html`: the display
  - `desk/remote.html`: the remote
  - `desk/<wallpaper>.html`: one page per wallpaper, shown in a frame
    behind the display
- **The Worker** (`worker/index.js`) runs only for `/api/*` and talks to D1,
  Spotify and Open-Meteo.
- **D1**, Cloudflare's free SQLite database, holds settings, dates, photos,
  Wi-Fi, keys and the Jam link. The schema is `worker/desk.sql`.

## The display page

`src/desk/boot.js` decides what the page is:

- **On a touch screen**, the top-level page is only a **host**
  (`host.js`). It plays the silent keep-awake video (`awake.js`, from
  NoSleep.js), owns the timer chime (`chime.js`), and loads the display
  itself in a full-screen frame. Updates reload only that frame, so the
  video keeps playing and the screen stays on with no new tap. `HOST` in
  `host.js` is the host's version: bump it when the host must reload too.
- **Inside that frame, or on a computer**, it loads `desk.js`, the display.
- `?solo` skips the host.

`desk.js` then:

- reads its key from `#key=` once and keeps it in `localStorage`
- asks `/api/desk/state` for settings every 5 seconds
- loads dates, photos, Wi-Fi and the song as needed, and keeps the last copy
  for when it's offline
- shows the wallpaper in an `<iframe>` pointing at `desk/<name>.html`
- checks `desk/version.json` every few minutes and reloads when a new build
  is out and nothing is happening on screen

`shared.js` holds what the display and remote share: the settings, their
defaults and `clean()` (which checks every field), the settings panel, and
the lists of wallpapers, clocks and screens.

## The remote

The remote is for modern browsers only (the display keeps the Safari 12 limits),
so it has its own look in `remote.css` and is split by tab: `remote-core.js`
(the key, settings and saving them as small patches), `remote.js` (header, tabs
and the Now tab), `remote-look.js` (every setting, with live clock-style previews
and wallpaper thumbnails drawn by each wallpaper page's `?still` mode),
`remote-photos.js` (uploads, converting HEIC and resizing in the browser first,
and the crop editor), `remote-lists.js` (dates, Wi-Fi and the Jam link, with
QR previews) and `remote-place.js` (the weather location: a city search on
Open-Meteo, or the phone's own location). It has a light and a dark theme,
following the system until you pick one with the button in its header. It holds no copy of the key after the page closes.

## The API

Every route except two needs a key, in the `x-desk-key` header or `?key=`.

| Route | Methods | Key |
| --- | --- | --- |
| `/api/desk` | GET dates | read or control |
| `/api/desk/state` | GET settings, POST a patch | read or control |
| `/api/desk/items` | GET the list; POST adds or edits one; DELETE | control |
| `/api/desk/photos` | GET the list; POST uploads one | GET: read or control; upload: control |
| `/api/desk/photo` | GET one; POST sets its crop; DELETE | GET: read or control; changes: control |
| `/api/desk/wifi` | GET; POST; DELETE | GET: read or control; changes: control |
| `/api/desk/jam` | GET; POST; DELETE | GET: read or control; changes: control |
| `/api/desk/place` | GET; POST `{name, lat, lon, tz}`; DELETE | GET: read or control; changes: control |
| `/api/desk/player` | POST play, pause, next, previous | read or control |
| `/api/now-playing` (+`/art`) | GET | none |
| `/api/weather` | GET | none |

Keys are stored as SHA-256 hashes in `desk_keys`, each with a role, `read`
or `control`. `bun run keys` makes one.

Settings changes are patches laid over what's saved, with a revision number,
so a second screen or an old tab can't overwrite newer settings. The server
checks every field the same way `shared.js` does: a new setting has to be
added in both.

## Files

```
desk/                 the HTML pages (display, remote, wallpapers)
public/               copied as is: redirects, headers, demo data
src/desk/             the display and remote code
src/desk/afterglow/   the wallpapers
worker/index.js       the API
worker/desk.sql       the database tables
scripts/              setup, keys, Spotify sign-in
wrangler.jsonc        the Cloudflare settings
vite.config.js        the build (targets Safari 12)
```
