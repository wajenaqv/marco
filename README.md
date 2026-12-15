<div align="center">

<img src="brand/banner.jpg" alt="Marco: an arched window looking out over the coast at golden hour" width="100%">

# Marco

***Turn any old screen into a window.***

Marco turns an old tablet, laptop or phone into a calm desk display: a live
wallpaper with a clock, the weather, what's playing, the birthdays coming up,
a photo slideshow, a timer and a Wi-Fi code for guests. You change all of it
from a remote page on your phone or computer.

It's a web page, so any device with a browser can show it. It was built for a
first-generation iPad Air stuck on iOS 12, and it runs there every day.

[Set it up with AI](#set-it-up-with-ai-one-prompt) ·
[Set it up yourself](#set-it-up-yourself) ·
[Try the demo](#try-it-first) ·
[Docs](docs/README.md)

</div>

---

## What it does

| | |
| --- | --- |
| **Live wallpapers** | Ten moving ASCII-art wallpapers: shimmer, pond, satin, marble, planet, ink, cloud sea, silk, currents and magnet |
| **Clock** | Five styles, or one big clock in the middle. It drifts slowly so it never leaves a ghost on the screen |
| **Weather** | Temperature and humidity, with a note when the air is dusty or hazy. Free, no weather account needed |
| **Up next** | Coming birthdays, anniversaries and plans, counted down |
| **Photos** | A slow slideshow of up to 100 photos you upload from the remote, with a crop editor. iPhone HEIC photos work too |
| **Music** | What's playing on Spotify, with album art, play, pause and skip (optional) |
| **Timer** | Swipe up and pick a time. A chime rings at the end |
| **Wi-Fi for guests** | Swipe down for a QR code guests scan to join your Wi-Fi, plus a code to join a Spotify Jam |
| **Night screen** | Goes dark at night and lights up for a minute when touched |
| **Remote** | A second page, on your phone or computer, that changes everything: wallpaper, clock, screens, dates, photos, Wi-Fi, music, timer and the weather's city. Light and dark |
| **Fit to frame** | Keeps the clock and photos inside a picture frame's mat |

![The remote's Now tab](docs/images/remote-now.png)

*The remote, on a computer. On a phone the panes stack and the tabs move to
the bottom. [All about the remote](docs/remote.md)*

Your dates, photos and Wi-Fi details live in your own database, and only
someone with one of your two secret links can see or change them.
[How privacy works](docs/privacy.md)

## Try it first

No account needed. Run the demo with sample data:

```sh
git clone https://github.com/wajenaqv/marco && cd marco
bun install
bun run dev
```

Then open http://localhost:5173/desk/?demo, and the remote at
http://localhost:5173/desk/remote?demo. Swipe, or use the arrow keys, to move
between screens. Press and hold for settings.

## Set it up with AI (one prompt)

Open this folder in Claude Code, Cursor, Codex or any coding agent, and paste
this:

```text
Set up Marco for me. Follow AGENTS.md: install what's missing, run the setup
script, and stop to ask me only when you need me (signing in to Cloudflare in
the browser, and which city the display is in). At the end, give me the
display link and the remote link, and tell me how to put it on my device.
```

The agent installs the packages, creates your free Cloudflare database,
deploys the site and makes your two private links. You sign in to Cloudflare
once in the browser. Everything the agent needs is in [AGENTS.md](AGENTS.md).

## Set it up yourself

You need [Bun](https://bun.sh) and a free
[Cloudflare](https://dash.cloudflare.com/sign-up) account. Everything fits in
Cloudflare's free plan.

```sh
git clone https://github.com/wajenaqv/marco && cd marco
bun install
bun run setup
```

`bun run setup` signs you in to Cloudflare, creates the database, asks which
city you're in (for the weather), deploys, and prints two links:

- **The display link**: open it on the old device.
- **The remote link**: open it on your phone or computer.

Then set up the device: [iPad](docs/devices.md#ipad) ·
[Android tablet or phone](docs/devices.md#android-tablets-and-phones) ·
[laptop or computer](docs/devices.md#laptops-and-desktop-computers)

For Spotify, run `bun run spotify` ([guide](docs/spotify.md)). New to Cloudflare, or want to
do each step by hand? The [step-by-step guide](docs/setup.md) starts from
making the account and covers your own domain, free plan limits, updating
and common errors.

## Docs

- [Setup, step by step](docs/setup.md): from a new Cloudflare account to your own domain, free plan limits and common errors
- [Devices](docs/devices.md): iPads, Android tablets and phones, laptops, and the frame build
- [The original build](docs/devices.md#the-original-build): the exact IKEA frame, parts and settings the first Marco uses
- [The remote](docs/remote.md): every tab, card and button on the remote
- [Features](docs/features.md): every screen, gesture and setting
- [Spotify](docs/spotify.md): song, album art and controls
- [Wallpapers](docs/wallpapers.md): the ten included, and adding your own
- [Privacy](docs/privacy.md): what's stored where, what's public, and keys
- [Troubleshooting](docs/troubleshooting.md): screen sleeps, offline, no sound, no music
- [How it works](docs/architecture.md): the pages, the Worker, the API and the database

## Credits

The wallpapers and clock styles come from
[AfterGlow](https://github.com/wajenaqv/afterglow), live ASCII wallpapers for
Windows and macOS. Weather from [Open-Meteo](https://open-meteo.com). The
keep-awake trick uses the video from
[NoSleep.js](https://github.com/richtr/NoSleep.js).

## License

[MIT](LICENSE). Use it, change it and share it. The fonts are under the SIL
Open Font License.
