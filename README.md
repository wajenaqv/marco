# Marco

Turn an old iPad into a desk display: a live ASCII wallpaper with a clock, the
weather, what's playing on Spotify, the next birthdays and plans, a photo
slideshow, a timer, and a QR code that lets guests join your Wi-Fi. A second
page, the remote, changes all of it from your computer or phone.

It was built for a first-generation iPad Air, stuck on iOS 12 and Safari 12,
that was otherwise "pretty much useless". Everything here is written to run
there: the build lowers modern syntax for Safari 12, the wallpapers fall back
to a CPU renderer when WebGL2 isn't there, and a silent looping video keeps
the screen awake without touching iOS settings. Newer devices run the same
page.

The wallpapers (shimmer, pond, satin, marble, planet, ink, cloud sea, silk,
currents, magnet) and clock styles come from
[AfterGlow](https://github.com/wajenaqv/afterglow).

## What's in it

| Path | What it is |
| --- | --- |
| `desk/index.html`, `src/desk/desk.js` | The desk page the iPad shows, at `/desk/` |
| `desk/remote.html`, `src/desk/remote.js` | The remote, at `/desk/remote` |
| `src/desk/host.js`, `awake.js`, `chime.js` | The host page that keeps the screen awake and owns the timer chime; the desk loads inside it, so updates don't need a new tap |
| `src/desk/afterglow/`, `desk/*.html` | The wallpapers |
| `worker/index.js` | A Cloudflare Worker for `/api/*`: dates, settings, photos, Wi-Fi, weather, Spotify |
| `worker/desk.sql` | The D1 database schema |
| `scripts/make-key.js` | Makes the iPad's and the remote's keys |
| `scripts/spotify-token.js` | One-time helper for Spotify (optional) |

## How it stays private

Nothing personal lives in the pages or this repo. Dates, photos, settings and
your Wi-Fi details are kept in your own D1 database, and the Worker only hands
them out to a request with a valid key. There are two kinds of key:

- **read**: the iPad's. It reads the desk and can save its own settings.
- **control**: the remote's. It changes settings and adds dates, photos and Wi-Fi.

Only each key's SHA-256 is stored. Keys go in the link after a `#`, so they
aren't sent in the address, and the page keeps them in localStorage.

One exception: `/api/now-playing` (the current Spotify song) needs no key, so
anyone who knows your site's address can see what you're listening to.
Leave Spotify unset if you don't want that.

## Set it up

You need a free Cloudflare account and [Bun](https://bun.sh). Everything here
fits in Cloudflare's free plan (photos are capped at 100 of up to 1 MB each).

1. **Install**

   ```sh
   bun install
   bunx wrangler login
   ```

2. **Make the database** and paste the id it prints into `wrangler.jsonc`
   (`database_id`):

   ```sh
   bunx wrangler d1 create desk
   bunx wrangler d1 execute desk --remote --file worker/desk.sql
   ```

3. **Set your weather location** in `wrangler.jsonc` under `vars`:
   `WEATHER_LAT`, `WEATHER_LON` and `WEATHER_TZ` (a name like
   `Europe/London`, or `auto`). Weather comes from Open-Meteo, which needs no
   key.

4. **Deploy**

   ```sh
   bun run deploy
   ```

   Wrangler prints your site's address, like
   `https://<worker name>.<you>.workers.dev`. You can add your own domain in the
   Cloudflare dashboard.

5. **Make the keys**, one for the iPad and one for the remote. Each command
   prints the key once and a `wrangler d1 execute` line that stores its hash;
   run that line.

   ```sh
   bun scripts/make-key.js read ipad
   bun scripts/make-key.js control remote
   ```

6. **Open it**

   - On the iPad, in Safari: `https://<your site>/desk/#key=<read key>`.
     Share → Add to Home Screen opens it full screen. Tap once after it loads
     so the screen stays on.
   - On your computer or phone: `https://<your site>/desk/remote#key=<control key>`.

   On the remote, add your dates (birthdays and anniversaries repeat every
   year), photos, and the Wi-Fi details for the guest QR code.

### Spotify (optional)

For the song, album art and play, pause and skip (skip needs Premium):

1. Create an app at the Spotify developer dashboard with the redirect URI
   `http://127.0.0.1:8888/callback`.
2. Run the helper and sign in from the link it prints:

   ```sh
   SPOTIFY_CLIENT_ID=... SPOTIFY_CLIENT_SECRET=... bun scripts/spotify-token.js
   ```

3. Store the three values as secrets:

   ```sh
   bunx wrangler secret put SPOTIFY_CLIENT_ID
   bunx wrangler secret put SPOTIFY_CLIENT_SECRET
   bunx wrangler secret put SPOTIFY_REFRESH_TOKEN
   ```

Without them the desk simply shows no music.

## Develop

```sh
bun run dev        # the pages, at http://localhost:5173/desk/?demo
bun run build      # dist/
```

`?demo` uses sample data from `desk/demo.json` if you add one; the API needs a
deployed Worker (or `wrangler dev`, with a copy of `.dev.vars.example` as
`.dev.vars`).

## Mounting it

The display it was built for sits in a cheap 21x30 cm photo frame with no
glass: a mat in front, the iPad taped behind the mat's window, a foam-board
pocket behind, and a 90° Lightning cable so it can stay plugged in. Dark
wallpapers look washed out on an LCD, so brighter ones like shimmer suit it
best.
