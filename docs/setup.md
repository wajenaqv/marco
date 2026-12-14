# Setup by hand

`bun run setup` does all of this for you. These are the same steps, one at a
time, if you'd rather see each one.

You need [Bun](https://bun.sh) and a free
[Cloudflare](https://dash.cloudflare.com/sign-up) account.

## 1. Install

```sh
git clone https://github.com/wajenaqv/marco && cd marco
bun install
bunx wrangler login
```

`wrangler login` opens a browser to sign in to Cloudflare.

## 2. Create the database

```sh
bunx wrangler d1 create desk
```

It prints a `database_id`. Paste it into `wrangler.jsonc` in place of
`YOUR_D1_DATABASE_ID`. Then create the tables:

```sh
bunx wrangler d1 execute desk --remote --file worker/desk.sql
```

## 3. Set the weather location

In `wrangler.jsonc`, under `vars`, set:

- `WEATHER_LAT` and `WEATHER_LON`: your city's latitude and longitude
- `WEATHER_TZ`: its time zone name, like `Europe/Lisbon`, or `auto`

Weather comes from [Open-Meteo](https://open-meteo.com), which is free and
needs no key.

## 4. Deploy

```sh
bun run deploy
```

Wrangler prints your site's address, like
`https://marco.<your-account>.workers.dev`. To use your own domain, add it to
the Worker in the Cloudflare dashboard (Workers & Pages → your Worker →
Settings → Domains & Routes).

The site's root (`/`) sends visitors to `/desk/`.

## 5. Make the keys

Marco uses two keys:

- **read**, for the display. It reads the desk and saves the display's own settings.
- **control**, for the remote. It also adds dates, photos and Wi-Fi.

```sh
bun run keys read display
bun run keys control remote
```

Each command prints a key once, and a `wrangler d1 execute` line that stores
only the key's hash. Run that line. Then open:

- on the display: `https://<your site>/desk/#key=<read key>`
- on your phone or computer: `https://<your site>/desk/remote#key=<control key>`

The key goes after `#`, so it isn't sent to the server in the address. The
display keeps its key in the browser's storage, so on that device the plain
`/desk/` works afterwards. The remote doesn't keep its key, so bookmark the
whole remote link.

## 6. Add your things

On the remote:

- **dates**: birthdays and anniversaries (every year) or one-off plans
- **photos**: up to 100, resized on your device before upload
- **wifi**: your Wi-Fi name and password, for the guest QR code

## 7. Optional: Spotify

See [Spotify](spotify.md).

## Updating

After changing code, or pulling a new version:

```sh
bun run deploy
```

Displays check for a new version every few minutes and reload themselves
when nothing is going on (no timer running, no settings open).
If the database schema changed, run step 2's `d1 execute` line again: every
table is `CREATE TABLE IF NOT EXISTS`, so it's safe.

## Local development

```sh
bun run dev
```

Open http://localhost:5173/desk/?demo. In `?demo` mode the pages use
`public/desk/demo.json` instead of the API, and the remote's changes reach
the display through the browser's local storage, so try them in two tabs of
the same browser.

To run the Worker locally too, copy `.dev.vars.example` to `.dev.vars`, then
`bun run build && bunx wrangler dev`. Local D1 starts empty: create the tables
with `bunx wrangler d1 execute desk --local --file worker/desk.sql`.
