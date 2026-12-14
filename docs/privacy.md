# Privacy and what's public

Marco runs on **your own** Cloudflare account. There's no Marco server, no
account with anyone else, and nothing is sent to the people who made it.

## What's stored, and where

Everything lives in your Cloudflare D1 database (`desk`):

| Table | Holds |
| --- | --- |
| `desk_state` | The settings (wallpaper, clock, layout, timer and so on) |
| `desk_items` | Your dates (titles and days) |
| `desk_photos` | Your photos, resized, at most 100 |
| `desk_wifi` | The Wi-Fi name and password for the guest QR code |
| `desk_jam` | A Spotify Jam link, cleared after 6 hours |
| `desk_place` | The weather location set on the remote: a town name and coordinates rounded to about 1 km |
| `desk_keys` | **Hashes** of your keys, never the keys themselves |
| `desk_seen` | When each kind of browser last checked in (its browser description, the key's role and a time), to tell whether a screen is still reaching the server |

Spotify's client ID, secret and sign-in token are Worker **secrets**, not in
the database and not in the repo.

## The keys

Setup makes two keys:

- **The display key** (read): shows the display, and can change settings from
  the display's own settings screen. It can read your photos, dates and Wi-Fi
  password (the display needs the password to draw the QR code).
- **The remote key** (control): everything, including adding and deleting
  photos and dates and setting the Wi-Fi.

Anyone with a link can do what its key does, so treat the links like
passwords. Only the hashes are stored; if you lose a link, make a new key
(`bun run keys`) and delete the old row from `desk_keys`:

```sh
bunx wrangler d1 execute desk --remote --command "SELECT label, role FROM desk_keys"
bunx wrangler d1 execute desk --remote --command "DELETE FROM desk_keys WHERE label = 'old display'"
```

## What anyone can see

Without a key, someone who knows your Worker's address can:

- open the pages themselves, which show nothing of yours without a key
- read **`/api/now-playing`**: the song you're playing or last played, and a
  link to your Spotify profile, if Spotify is connected
- read **`/api/weather`**: the weather for the city you set

If you'd rather keep the song private, don't connect Spotify, or add a key
check to `/api/now-playing` in `worker/index.js` (the display would then need
to send its key there too).

The pages ask search engines not to list them.

## Other services the pages use

- **Open-Meteo** (weather and air quality), called by your Worker with your city's
  coordinates. No key, no account.
- **Spotify**, called by your Worker, only if you connect it.
- **Google Fonts**: the pages load the JetBrains Mono font from Google, so
  Google sees the display's and remote's requests for it. To avoid that,
  host the font yourself and change the `<link>` tags in `desk/*.html`.

## Keeping your fork private

The repo holds no personal data until you add it. If you fork it, keep these
out of git (the `.gitignore` already does):

- `.dev.vars` (Spotify secrets for local runs)
- `marco-links.txt` (the links with your keys, written by setup)
- `.wrangler/`

Your D1 database ID in `wrangler.jsonc` isn't a secret on its own, but you
can keep it out of a public fork if you like.
