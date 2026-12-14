# AGENTS.md

Instructions for AI coding agents (Claude Code, Cursor, Codex and the like)
working in this repo. Humans: the same facts are in [README.md](README.md) and
[docs/](docs/README.md).

## What this is

Marco is a desk display that runs in a browser on an old device (built for a
first-generation iPad Air on iOS 12 / Safari 12). It's a static site built by
Vite plus one Cloudflare Worker for `/api/*`, with a Cloudflare D1 database
for private data. Two pages:

- `/desk/` (`desk/index.html`, `src/desk/desk.js`): the display itself.
- `/desk/remote` (`desk/remote.html`, `src/desk/remote.js`): the remote that changes it.

Each needs a secret key in its link (`#key=...`). Keys are made by
`scripts/setup.js` or `scripts/make-key.js`; only their SHA-256 hashes are stored.

## Setting it up for a user

When the user asks you to set Marco up, do this. Stop and ask only where it
says so.

1. **Check the tools.** Run `bun --version`. If Bun is missing, tell the user
   and give them the install command from https://bun.sh (macOS/Linux:
   `curl -fsSL https://bun.sh/install | bash`; Windows PowerShell:
   `powershell -c "irm bun.sh/install.ps1 | iex"`). Ask before installing it
   yourself.
2. **Install packages:** `bun install`.
3. **Ask the user one question:** which city the display is in (for the
   weather). Don't guess it.
4. **Run the setup:** `bun run setup --city "<their city>"`.
   - If Wrangler isn't signed in, the script runs `wrangler login`, which opens
     a browser. Tell the user to finish the sign-in there (a free Cloudflare
     account is enough; they can create one on that page). If your
     environment can't open a browser, ask the user to run `bunx wrangler
     login` in their own terminal, then run the setup again.
   - The script is safe to run again: it skips what's already done. Each run
     makes a new pair of keys (old keys keep working).
   - If it stops, it prints Wrangler's error and, for common ones, what to do.
     The fixes are in `docs/setup.md#if-something-goes-wrong`. Two need the
     user: choosing a workers.dev subdomain in the Cloudflare dashboard
     (Workers & Pages), and, when their login sees more than one account,
     which account to use (then set `CLOUDFLARE_ACCOUNT_ID`). Ask, don't guess.
5. **Report back** with the two links the script printed (also saved in
   `marco-links.txt`, which git ignores):
   - the display link, to open on the old device
   - the remote link, to open on their phone or computer
   Tell them these links are private (anyone with one can see or change the
   desk), and point them to the right section of `docs/devices.md` for their
   device.
6. **Offer Spotify** (optional). It needs the user to create a Spotify app
   and sign in, so it's theirs to start: `bun run spotify` (see
   `docs/spotify.md`). Don't create Spotify apps or accounts for them.

Never commit `marco-links.txt`, `.dev.vars`, keys, Spotify secrets or a real
database id belonging to someone else. Don't print the user's keys into files
other than `marco-links.txt`.

## Commands

| Command | What it does |
| --- | --- |
| `bun run dev` | Vite dev server. Open `/desk/?demo` and `/desk/remote?demo` for sample data with no backend |
| `bun run build` | Builds to `dist/` |
| `bun run setup` | Full setup (sign-in, D1, tables, weather, deploy, keys). Flags: `--city`, `--skip-deploy`, `--skip-keys`, `--yes` |
| `bun run deploy` | Build and deploy after code changes |
| `bun run keys read <label>` / `bun run keys control <label>` | Make one more key and print the SQL to store it |
| `bun run spotify` | Connect Spotify and store its three secrets on the Worker |

There's no test suite. After a change, run `bun run build`, then look at the
page in the demo (`/desk/?demo`) for obvious breakage.

## Rules for changing the code

- **Safari 12 must keep working.** Vite lowers syntax (`build.target` in
  `vite.config.js`), but browser APIs aren't polyfilled. In `src/desk/` don't
  use flexbox `gap`, `ResizeObserver`, `Array.prototype.at`, `replaceAll`,
  or `structuredClone`, and keep WebGL2 behind the existing CPU fallback.
- **Settings are checked twice.** The list of allowed values lives in
  `src/desk/shared.js` (`WALLS`, `CLOCKS`, `defaults()`, `clean()`) and again
  in `worker/index.js` (`DESK_WALLS`, `DESK_CLOCKS`, `cleanSettings()`). Change
  both, or the Worker drops the new value.
- **Adding a wallpaper** takes four places: see `docs/wallpapers.md`.
- **Database changes** go in `worker/desk.sql` as `CREATE TABLE IF NOT EXISTS`
  so setup can run it again. For a new column on an existing table, add the
  `ALTER TABLE` as a commented line and say so in the change.
- **Privacy:** anything personal (dates, photos, Wi-Fi) must stay behind a key
  in the Worker. Never put personal data in the pages, `public/` or the repo.
  `public/desk/demo.json` holds made-up sample data only.
- **The keep-awake host page** (`src/desk/host.js`) never reloads on a touch
  device; the desk reloads inside its iframe. If you change `host.js` in a way
  devices need, bump `HOST` there (devices then reload once and need one tap).
- Keep the code style: plain ES modules, no framework, short comments that say why.

## Where things are

| Path | What |
| --- | --- |
| `desk/index.html` | Display page markup (all screens) |
| `desk/remote.html` | Remote page markup |
| `desk/<wallpaper>.html` | One page per wallpaper, loaded in an iframe behind the display |
| `src/desk/boot.js` | Entry: host page on touch devices, desk directly elsewhere (`?solo` skips the host) |
| `src/desk/host.js`, `awake.js`, `chime.js` | Keep-awake video and timer chime, in the host page |
| `src/desk/desk.js` | The display: screens, swipes, clock, dates, photos, music, timer, Wi-Fi, night screen |
| `src/desk/remote.js` | The remote: header, tabs and the Now tab (the four-pane window) |
| `src/desk/remote-core.js` | The remote's key, settings, saving as patches, icons |
| `src/desk/remote-look.js`, `remote-photos.js`, `remote-lists.js`, `remote-place.js` | The Look, Photos, Dates and Share tabs, and the weather location card |
| `src/desk/remote.css` | The remote's look, light and dark (modern CSS is fine here) |
| `src/desk/shared.js` | Settings, their defaults and checks, and the settings UI both pages draw |
| `src/desk/clock.js`, `wifi.js` | Clock drawing, Wi-Fi QR codes |
| `src/desk/afterglow/` | Wallpapers and clock styles from AfterGlow |
| `worker/index.js` | The Worker: every `/api/*` route |
| `worker/desk.sql` | D1 schema |
| `scripts/` | `setup.js`, `make-key.js`, `spotify-token.js` |
| `public/` | Copied as-is: `_headers`, `_redirects`, favicon, `desk/demo.json` and demo images |
| `wrangler.jsonc` | Worker name, D1 binding, weather location vars |

The API, tables and page structure are described in `docs/architecture.md`.
What each part of the remote does, for users, is in `docs/remote.md`: update
it when you change the remote.
