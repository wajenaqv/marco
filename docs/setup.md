# Setup, step by step

This guide assumes you've never used Cloudflare. `bun run setup` does steps
4 to 9 for you, so you can stop after step 3 and run it, or follow every
step by hand to see what each one does.

It takes about 15 minutes. Everything fits in Cloudflare's free plan, and
you don't need a credit card.

**What you'll end up with:** a small website on Cloudflare at an address like
`https://marco.your-name.workers.dev`, a tiny database for your settings,
dates and photos, and two private links: one for the display, one for the
remote.

- [1. Make a Cloudflare account](#1-make-a-cloudflare-account)
- [2. Install Git and Bun](#2-install-git-and-bun)
- [3. Get the code](#3-get-the-code)
- [4. Sign in to Cloudflare from the terminal](#4-sign-in-to-cloudflare-from-the-terminal)
- [5. Create the database](#5-create-the-database)
- [6. Set the weather location](#6-set-the-weather-location)
- [7. Deploy](#7-deploy)
- [8. Make the keys](#8-make-the-keys)
- [9. Open it on your devices](#9-open-it-on-your-devices)
- [10. Optional: Spotify](#10-optional-spotify)
- [11. Optional: your own domain](#11-optional-your-own-domain)
- [Free plan limits](#free-plan-limits)
- [Updating later](#updating-later)
- [Removing everything](#removing-everything)
- [If something goes wrong](#if-something-goes-wrong)
- [Local development](#local-development)

## 1. Make a Cloudflare account

1. Go to [dash.cloudflare.com/sign-up](https://dash.cloudflare.com/sign-up)
   and sign up with an email and password.
2. Open the email Cloudflare sends you and verify your address.
3. In the dashboard, open **Workers & Pages** from the menu on the left.
   If it asks you to choose a **workers.dev subdomain**, pick any name, like
   your first name. It becomes part of your address:
   `https://marco.<that name>.workers.dev`. You can change it later on the
   same page.

You don't need to add a website or a domain to Cloudflare. If the dashboard
asks you to, you can skip it.

## 2. Install Git and Bun

You'll type a few commands in a terminal: **Terminal** on a Mac, **PowerShell**
on Windows.

- **Git**, to download the code. Macs ask to install it the first time you
  type `git`. On Windows, get it from [git-scm.com](https://git-scm.com/downloads).
- **[Bun](https://bun.sh)**, which runs the scripts:

  ```sh
  # Mac or Linux
  curl -fsSL https://bun.sh/install | bash

  # Windows (PowerShell)
  powershell -c "irm bun.sh/install.ps1 | iex"
  ```

  Close the terminal and open a new one afterwards, then check it worked
  with `bun --version`.

You don't need to install Wrangler (Cloudflare's command-line tool)
separately. It comes with the project in the next step, and you run it as
`bunx wrangler`.

## 3. Get the code

```sh
git clone https://github.com/wajenaqv/marco
cd marco
bun install
```

From here on, run every command inside the `marco` folder.

**The quick way:** run `bun run setup` now. It asks which city you're in,
does steps 4 to 9, and prints your two links. If it stops, it tells you why
and you can run it again: it skips what's already done.

## 4. Sign in to Cloudflare from the terminal

```sh
bunx wrangler login
```

A browser window opens. Sign in, then press **Allow** to let Wrangler manage
Workers and D1 on your account. Check it worked:

```sh
bunx wrangler whoami
```

It shows your email and account. If it lists more than one account, see
[If something goes wrong](#if-something-goes-wrong).

**On a computer with no browser** (a server or a remote shell), make an API
token instead: dashboard → your profile → **API Tokens** → **Create Token** →
the **Edit Cloudflare Workers** template, and add **D1: Edit** under
permissions. Then:

```sh
export CLOUDFLARE_API_TOKEN=<the token>
export CLOUDFLARE_ACCOUNT_ID=<your account ID, shown by bunx wrangler whoami>
```

## 5. Create the database

Marco keeps its settings, dates, photos and keys in **D1**, Cloudflare's free
database.

```sh
bunx wrangler d1 create desk
```

It prints a few lines including `"database_id": "…"`. Open `wrangler.jsonc`
in any text editor and replace `YOUR_D1_DATABASE_ID` with that ID (keep the
quotes). Then create the tables:

```sh
bunx wrangler d1 execute desk --remote --file worker/desk.sql
```

Don't leave out `--remote`: without it, Wrangler only changes a copy on your
own computer.

You can see the database in the dashboard under **Storage & Databases → D1**.

## 6. Set the weather location

In `wrangler.jsonc`, under `vars`, set:

- `WEATHER_LAT` and `WEATHER_LON`: your city's latitude and longitude. Search
  your city on [open-meteo.com](https://open-meteo.com/en/docs) or right-click
  it in Google Maps to copy them.
- `WEATHER_TZ`: its time zone name, like `Europe/Lisbon`, or leave it as
  `auto`.

You can change the place later on the remote (Look, Weather location) without
deploying again; these values are used until you do.

Weather comes from [Open-Meteo](https://open-meteo.com): free, no account,
no key.

## 7. Deploy

```sh
bun run deploy
```

This builds the pages and uploads them, with the Worker that answers
`/api/*`. At the end Wrangler prints your address, like
`https://marco.<your-subdomain>.workers.dev`.

The first time, the address can show an error for a minute or two while
Cloudflare sets it up. Wait and reload.

**Finding the address later:** dashboard → **Workers & Pages** → **marco** →
**Settings → Domains & Routes**.

The site's root (`/`) sends visitors to `/desk/`.

## 8. Make the keys

Marco has no accounts or passwords. Instead it uses two secret keys:

- **read**, for the display. It shows the desk and saves the display's own
  settings.
- **control**, for the remote. It can also add dates, photos and Wi-Fi.

```sh
bun run keys read display
bun run keys control remote
```

Each command prints a key once, and a `bunx wrangler d1 execute … --remote`
line that stores only the key's hash. **Run that line.** Save the key
somewhere safe: Cloudflare never sees it, so it can't be shown again. If you
lose one, make a new one.

## 9. Open it on your devices

- **The display**, on the old tablet, laptop or phone:
  `https://<your address>/desk/#key=<read key>`
- **The remote**, on your phone or computer:
  `https://<your address>/desk/remote#key=<control key>`

The key goes after `#`, so it's never sent to the server in the address. The
display remembers its key, so afterwards plain `/desk/` works on that device.
The remote doesn't, so bookmark the whole remote link.

Then add your dates, photos and Wi-Fi on the remote, and set up the device
with [Devices](devices.md).

## 10. Optional: Spotify

Marco needs three **secrets** on your Worker for Spotify:
`SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET` and `SPOTIFY_REFRESH_TOKEN`.
`bun run spotify` sets all three. See [Spotify](spotify.md).

To set or change one by hand:

```sh
bunx wrangler secret put SPOTIFY_CLIENT_ID
```

It asks for the value. Secrets take effect right away, with no redeploy, and
you can see their names (never their values) in the dashboard under your
Worker → **Settings → Variables and Secrets**.

These are the only secrets Marco uses. Everything else is in
`wrangler.jsonc`.

## 11. Optional: your own domain

The `workers.dev` address works fine for a home display. To use your own,
like `desk.example.com`, the domain has to be on Cloudflare first: in the
dashboard, **Add a domain**, then change your domain's nameservers at the
company you bought it from to the two Cloudflare gives you. That can take a
few hours to go through.

Then either:

- **In the dashboard:** Workers & Pages → **marco** → **Settings → Domains &
  Routes → Add → Custom domain**, and enter `desk.example.com`. Cloudflare
  makes the DNS record and the certificate for you.
- **Or in `wrangler.jsonc`**, so it's set on every deploy:

  ```jsonc
  "routes": [{ "pattern": "desk.example.com", "custom_domain": true }]
  ```

  then `bun run deploy`.

Your keys keep working on the new address. To turn the `workers.dev` address
off, add `"workers_dev": false` to `wrangler.jsonc`.

## Free plan limits

Marco is built to stay inside Cloudflare's free plan with room to spare.

| Limit (free plan) | What Marco uses |
| --- | --- |
| Pages and pictures (static files): unlimited | All of the display and remote pages |
| Worker requests: 100,000 a day | About 23,000 a day for each display left on all day (settings every 5 seconds, the song every 15) |
| D1 storage: 500 MB a database | Photos are capped at 100 x 1 MB, so at most about 100 MB |
| D1 rows read: 5 million a day | A few tens of thousands a day |
| D1 rows written: 100,000 a day | At most a few thousand a day |

So one display, or up to about three running all day, fits easily. If you
go over a daily limit, the display shows its last copy and catches up after
midnight UTC, when the limits reset. Nothing is deleted.

The limits are from Cloudflare's [Workers](https://developers.cloudflare.com/workers/platform/limits/)
and [D1](https://developers.cloudflare.com/d1/platform/pricing/) pages, and
can change.

## Updating later

After you change the code, or pull a new version with `git pull`:

```sh
bun install
bun run deploy
```

Displays check for a new version every few minutes and reload themselves
when nothing is going on (no timer running, no settings open).

If a new version adds tables (the weather location added `desk_place`), run
step 5's `d1 execute` line again, before or after deploying. Every
table is `CREATE TABLE IF NOT EXISTS`, so it's safe to run any time.

To roll back a bad deploy: dashboard → your Worker → **Deployments**, and
roll back to the one before. Or `bunx wrangler rollback`.

## Removing everything

```sh
bunx wrangler delete            # the Worker and its address
bunx wrangler d1 delete desk    # the database, with your photos and dates
```

Both ask before deleting. The database can't be brought back after that.

## If something goes wrong

| What you see | What to do |
| --- | --- |
| `bun: command not found` | Close the terminal and open a new one after installing Bun. |
| Wrangler says you're not signed in, or an authentication error | `bunx wrangler login` again. With a token, check it has Workers and D1 edit permission. |
| Wrangler says your login can see more than one account | Copy the account ID you want from `bunx wrangler whoami`, then `export CLOUDFLARE_ACCOUNT_ID=<id>` (PowerShell: `$env:CLOUDFLARE_ACCOUNT_ID="<id>"`) and run the command again. |
| Deploy asks for, or fails over, a workers.dev subdomain | Open **Workers & Pages** in the dashboard, choose a subdomain, then deploy again. |
| `d1 create` says a database called desk already exists | You made it before. `bunx wrangler d1 list` shows its ID; put that in `wrangler.jsonc`. |
| Deploy complains about the database ID | `YOUR_D1_DATABASE_ID` is still in `wrangler.jsonc`. Do step 5. |
| The pages load but say "this key doesn't work any more" | The key's line wasn't run, or was run without `--remote`. Run it again with `--remote`. |
| An error like "no such table" | The tables weren't made on Cloudflare. Run step 5's `d1 execute … --remote` line. |
| The address shows an error right after the first deploy | Wait a minute or two and reload. |
| No weather | Set the place on the remote (Look, Weather location), or do step 6 and deploy again. |
| The remote's Weather location card says to run the setup again | Your database is missing the `desk_place` table, added in a later version. Run step 5's `d1 execute … --remote` line (or `bun run setup` from the folder you first set up from). |

For problems with the display itself, see [Troubleshooting](troubleshooting.md).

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
