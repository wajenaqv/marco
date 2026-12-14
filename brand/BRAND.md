# Marco brand guide

Marco means "frame". The idea: any old screen becomes **a window set in the Amalfi coast**. Warm sea light, lemons, sand, painted doors, film grain. Calm, sunny, a little handmade. Never dark and techy, never flat corporate.

![Marco banner](banner.jpg)

This guide is for anyone building Marco's screens: the display, the remote, the site. The assets and tokens in this folder are the source of truth.

The full Amalfi look (grain, glass, pastel tints, the glowing page background) is for the README, the illustration and the site. **The remote is the calm version of the brand:** it keeps the colours' names, the type and the rules about orange and readable text, and drops the texture. See [The remote](#the-remote).

## Logo

| File | Use |
| --- | --- |
| `logo.svg` | Mark and wordmark, indigo text. On light backgrounds. |
| `logo-light.svg` | Same, cream text. On dark backgrounds. |
| `mark.svg` | The arched window alone. Favicons, app icons, small spaces. |
| `wordmark.svg` | "Marco" alone, as outlines (no font needed). |
| `apple-touch-icon.png`, `favicon-32.png` | Ready-made icons. |

Give the logo room: at least the width of one shutter on every side. Don't recolour the shutters or stretch the arch. The logo's orange shutters are the one place orange shows up in full.

## Colours

| Name | Hex | Role |
| --- | --- | --- |
| Cielo | `#CFE6F5` | Sky. Page backgrounds, the top of the page gradient. |
| Sabbia | `#F0E1C4` | Sand. Warm surfaces, the bottom of the page gradient. |
| Crema | `#FFF7EE` | Paper. Cards, sheets, text on dark. |
| Indaco | `#1F2358` | Indigo. Main text on light surfaces. |
| Muted | `#4B5480` | Secondary text, hints, captions on light surfaces. |
| Blu | `#3F7FC4` | **The UI accent.** Chosen edges, glows, focus rings, progress bars, toggles. |
| Blu ink | `#2A5A9A` | Blue for small text and links on light surfaces. |
| Mare fondo | `#2F5F96` | Deep sea. Main buttons, card titles. |
| Mare | `#7FB0DC` | Sea. Quiet accents, light in the background. |
| Limone | `#F6E6A0` | Lemon. Card tints, background light. |
| Salvia | `#CFE0C2` | Lemon leaf. Card tints. |
| Aperol | `#F46A2D` | **Background only.** The logo's shutters, a faint glow in the page background. |
| Pesca | `#FFD2A6` | Peach. **Background only**, as a soft glow. |
| Terracotta | `#D98A64` | Roof tiles. **Background only**, as a soft glow. |

Tokens: `tokens.css` (CSS variables) and `tokens.json`.

### Colour rules (firm)

Rules 1 and 2 hold everywhere. Rules 3 and 4 are for the site and illustrated pages; the remote's own versions are under [The remote](#the-remote).

1. **No orange on controls.** Buttons, chips, toggles, tabs, sliders and focus states are blue and glass. Aperol, Pesca and Terracotta live only in the background gradient (and the logo). Solid orange buttons were tried and rejected.
2. **Dark, readable text on light surfaces.** Indaco for main text, Muted for secondary. Never pale or white text on a light card; check every label, hint, note and placeholder.
3. **Main buttons** (the one primary action of a form) are deep sea: a Mare fondo gradient with Crema text. Everything else is frosted glass with Indaco text.
4. **Pastel tints for cards**, so a page reads like a row of painted doors: one soft tint per card (sky, lemon, leaf, sand) over Crema paper. Keep tints pale enough that Indaco text stays strong.

### The page background

A sunny Amalfi sky: soft radial glows of lemon, sea, terracotta and peach over a Cielo to Sabbia to Crema gradient, fixed while the page scrolls. This is where the warm colours go.

```css
background-color: #f0e1c4;
background-image:
  radial-gradient(circle at 8% 4%, rgba(246, 230, 160, 0.95), rgba(246, 230, 160, 0) 34%),
  radial-gradient(circle at 92% 14%, rgba(127, 176, 220, 0.85), rgba(127, 176, 220, 0) 40%),
  radial-gradient(circle at 78% 82%, rgba(217, 138, 100, 0.38), rgba(217, 138, 100, 0) 42%),
  radial-gradient(circle at 14% 72%, rgba(255, 210, 166, 0.75), rgba(255, 210, 166, 0) 40%),
  linear-gradient(180deg, #cfe6f5, #f0e1c4 70%, #fff7ee);
background-attachment: fixed;
```

## Type

- **Playfair Display** 700 for the wordmark, headings and the big clock only.
- **JetBrains Mono** for everything else: body, labels, buttons, settings, captions, numbers, taglines.

Both are free (SIL Open Font License) on Google Fonts. Don't use another serif for body text: it reads as if the fonts failed to load. Use tabular numbers for times and counters.

## Texture: grain over glass

Marco prefers a **grainy, painted Amalfi feel over plain glass**. Glass is still the material for controls, but it always carries a little grain so it sits in the same picture as the illustration.

- **Film grain over the page:** `grain.svg` (dark specks) and `grain-light.svg` (light specks), tiled at 180px and 140px, in a fixed layer over everything at about 30% opacity with `mix-blend-mode: multiply`, and `pointer-events: none`. Keep it under modals and editors.
- **Grain on surfaces:** tabs, cards and buttons layer `grain-light.svg` (140px tiles) over their own fill.
- **Frosted glass controls:** a see-through white sheet (white at about 72% to 36% top to bottom), a bright top edge, a soft indigo shadow, and `backdrop-filter: blur()`. A chosen control is brighter glass with a thin Blu edge and a soft Blu glow.
- **Hatching:** a light diagonal hatch in a card's corner, in its tint's darker shade, echoes the illustration's pen work. Optional, keep it faint.

Both grain files are also in `tokens.css` as `--marco-grain` and `--marco-grain-light`.

## Layout

- **Use the screen width.** On tablets and computers, lay cards out in columns (2 across, 3 on wide screens) with a wide content area (around 1360px max). A thin centred column with empty sides was rejected.
- Big, easy touch targets (44px and up); round corners (about 22px on cards).
- **Styled scrollbars** that match the site: thin, transparent track, a rounded Blu thumb that darkens on hover. Never the browser's default grey bar.

```css
scrollbar-color: rgba(63, 127, 196, 0.55) transparent;
scrollbar-width: thin;
::-webkit-scrollbar { width: 12px; height: 12px; }
::-webkit-scrollbar-thumb { background: rgba(63, 127, 196, 0.45); border-radius: 6px; border: 3px solid transparent; background-clip: padding-box; }
::-webkit-scrollbar-thumb:hover { background-color: rgba(63, 127, 196, 0.7); }
```

## Which screen gets what

- **The display** (an old tablet on the wall, possibly as old as iOS 12 Safari): text over the wallpaper or a photo stays Crema with a soft shadow. Its panels (up next, music, timer, Wi-Fi) and settings are plainer than the remote: always dark (the remote's dark colours), the same one blue, no orange, and JetBrains Mono everywhere, the clock and titles included. No painted view or other Amalfi touches. Its styles are in `src/desk/marco.css`. Keep its CSS plain: no flex `gap`, no `:is()`, no `color-mix()`, no `backdrop-filter` reliance.
- **The remote** (usually a modern phone, tablet or computer): modern CSS is fine, but it follows [the calm version](#the-remote) below, not the full texture.

## The remote

The remote is a tool you use every day, so its controls are quiet: flat surfaces and one blue. The personality lives in one place, the painted view at the top of Now, plus the type and the window shape. A heavier grain-and-glass version was tried and felt gaudy in use. Its styles are all in `src/desk/remote.css`.

- **The view** (`src/desk/remote-view.js`): the Amalfi coast in one SVG, with the sea, a lilac headland, a cliff village of pastel houses with a majolica dome, and a boat with an Aperol stripe. It follows the time of day (dawn, midday, the Aperol hour, blue hour with lit windows, night with the moon) and the weather (clouds, rain). The Italian greeting sits in its sky. This is where Aperol and orange may appear on the remote.
- **Grain only on the view.** Grain over the whole page, and in dark mode especially, was tried and looked dirty. No glass or blur either.
- **One blue.** `#2F66A8` light, `#5287C8` dark, for chosen pills, links, switches and the main button (solid blue with white text). A chosen pill is a pale blue fill with a thin blue edge, not a solid block.
- **Type:** Playfair Display for page and card titles and the big temperature; JetBrains Mono for labels, buttons and numbers; the system sans only for sentences (hints, notes, empty states), where mono gets tiring to read.
- **The Now tab is a window:** four panes in a painted frame, with the frame showing between them as the cross bar. Square-ish panes (5px corners) inside a rounder frame (16px), sun-warmed plaster in light mode and deep indigo in dark. No arch on top and no ledge.
- **Light and dark.** Dark is near-black (`#0C0D10` page, `#15161B` surfaces), not navy, with the deeper blue. The page follows the system until the header button picks one. QR previews stay dark on white in both.

| | Light | Dark |
| --- | --- | --- |
| Page | `#F7F3EA` | `#0C0D10` |
| Surface | `#FFFFFF` | `#15161B` |
| Window frame | `#E9D5BF` | `#23253A` |
| Text | Indaco `#1F2358` | `#ECECF1` |
| Secondary text | Muted `#4B5480` | `#9B9EAB` |
| Accent | `#2F66A8` | `#5287C8` |
| Warning text | `#9A3B1B` | `#E89B78` |

## Illustration

`window.svg` (and `window.jpg`, `banner.jpg`, `social.jpg`) is an original drawing made for Marco: an arched window over the coast at golden hour, flat colour with grain and hatching. Use it for the README, the social preview, empty states and the site.

## GitHub social preview

Upload `social.jpg` in the repository's Settings, under Social preview.
