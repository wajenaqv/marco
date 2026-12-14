# Wallpapers

Ten moving wallpapers, picked on the remote:

| Wallpaper | Looks like |
| --- | --- |
| **shimmer** | Sunlight glittering on open water (the default) |
| **pond** | Rain on still water under an overcast sky |
| **satin** | Big soft folds of cloth, swaying slowly |
| **marble** | Fine lines of light combed through liquid |
| **planet** | A glowing ringed planet made of specks of light |
| **ink** | Colour folding into itself, like ink in water |
| **cloud sea** | The glow after sunset, above a rolling sea of cloud |
| **silk** | A sheet of sheer silk, glowing where it folds |
| **currents** | Fine strands combed by a slow current |
| **magnet** | Lines of force between drifting invisible poles |

They come from [AfterGlow](https://github.com/wajenaqv/afterglow), copied into
`src/desk/afterglow/` with small changes so they run on Safari 12.

## Picking one

- **LCD screens** (old iPads, most tablets and laptops): bright wallpapers look
  best. Mostly-dark ones look grey, because an LCD can't show true black.
  Shimmer, pond, satin and marble are the safest.
- **OLED screens** (many phones): the darker wallpapers look great, and use
  less power.
- **Old devices**: on hardware without WebGL2 (like iOS 12) the wallpapers
  draw on the CPU at up to 30 frames a second. If one stutters, try another,
  or dim the background on the remote.

The wallpaper pauses on the photos screen, so photos get the whole device.

## Adding your own

A wallpaper is just a web page that fills the screen and animates. To add one
called `aurora`:

1. **The page**: copy `desk/shimmer.html` to `desk/aurora.html`, and point its
   script tag at `/src/desk/afterglow/aurora.js`.
2. **The code**: write `src/desk/afterglow/aurora.js`. It draws on a
   full-screen canvas. Look at `pond.js` or `marble.js` for the pattern, and
   `common.js` for shared helpers (reading the page's query, pacing frames,
   pausing when asked).
3. **The build**: add it to the inputs in `vite.config.js`
   (`deskAurora: resolve(__dirname, "desk/aurora.html")`).
4. **The list**: add `{ id: "aurora", name: "aurora" }` to `WALLS` in
   `src/desk/shared.js` (the remote and display menu).
5. **The server**: add `"aurora"` to `DESK_WALLS` in `worker/index.js`, or the
   server will refuse it as a setting.
6. `bun run deploy`.

Keep it Safari 12 friendly if you use an old iPad: no WebGL2-only code without
a fallback, and no newer JavaScript the build can't turn into ES2017 (see
[AGENTS.md](../AGENTS.md#rules-for-changing-the-code)).

Test it alone at `http://localhost:5173/desk/aurora.html` with `bun run dev`.
