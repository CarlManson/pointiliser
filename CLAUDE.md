# Pointiliser - Development Context

## What This Is
A browser-based tool that converts raster images into pointillist-style vector art. Pixels are mapped to circles on a hex grid, with dot density varying by brightness zone. Produces a downloadable SVG file.

Spin-off of [Vector Halftoner](https://github.com/CarlManson/vector-halftoner).

## Architecture
- **Vanilla ES6 modules** — no framework
- **SCSS** compiled via `npm run sass` (or `npm run sass:watch`). Output: `css/styles.css`
- **Bootstrap 5.3** dark mode for UI — loaded via CDN
- **Must be served** (not `file://`) due to ES module imports. Use `python3 -m http.server 8080` then open `http://localhost:8080/app.html`

## File Map
```
app.html                — Main tool interface: accordion layout, settings, generation
index.html              — Landing page (placeholder)
privacy.html            — Privacy policy
css/styles.css          — Compiled from SCSS (do not edit directly)
scss/                   — SCSS source: _variables, _base, _app, _landing, _privacy
js/app.js               — Main entry: event handlers, state orchestration, image processing, rendering
js/state-manager.js     — localStorage read/write with quota handling (key: "pointiliser")
js/consent.js           — Cookie consent & GA loader
```

Note: `shape-definitions.js` and `svg-normalizer.js` remain in the repo but are no longer imported by `app.js` — shapes are hardcoded circles.

## Key Concepts

### Hex Grid
Always hexagonal — no other grid modes:
- `dy = 8.66` (vertical spacing between rows)
- Odd rows offset by 5 units in X (half-cell)
- Output width: 10–500 shapes wide (>300 warns of performance impact)

### Circles Only
All dots are `<circle cx cy r fill>` elements rendered directly into the SVG. No shape system, no shape palette, no custom SVG upload.

### Density-Based Rendering (Ordered Dithering)
Brightness is divided into N lightness levels. Each level maps to a dot density using a **geometric series** — the darkest zone is always fully packed, the lightest visible zone always has exactly 1 dot per 4×4 Bayer tile, and each step multiplies density by a constant ratio that adapts to the chosen level count:

```js
density = Math.pow(16, (levelIndex - (levels - 1)) / Math.max(1, levels - 2))
```

Dot placement uses a **4×4 Bayer ordered dither matrix** (not random probability) for even, structured distribution. The lightest zone (levelIndex 0) is always skipped entirely.

### Per-Cell PRNG (Jitter)
Mulberry32 seeded from a hash of `(col, row)` — deterministic per cell, no master seed. Used for:
- **Position jitter** — random XY offset from cell centre (default 5, range 0–5)
- **Size jitter** — random variation around the base dot size (range 0–2)

### Colour Modes
**Mono:** single colour, single density pass.

**CMYK:** four separate rendering passes (C, M, Y, K), each with:
- A configurable ink colour (defaults: `#00ffff`, `#ff00ff`, `#ffff00`, `#000000`)
- A weight slider (0–200%) — C/M/Y default 100%, K defaults 30%
- A per-channel Bayer phase offset `(bx, by)` to separate dot positions between channels
- `mix-blend-mode: multiply` on each channel `<g>`, inside an `isolation: isolate` wrapper over a forced white background
- CMYK conversion uses proper K-removal: `K = 1 - max(R,G,B)/255`, then C/M/Y derived

### Brightness Mapping
- `luminance = 0.2126*R + 0.7152*G + 0.0722*B`
- Dark pixels → high levelIndex → high density → many dots
- Bright pixels → low levelIndex → low density → few/no dots
- In CMYK, each channel uses its own density function (e.g. C = `1 - R/255` after K removal)

## Distribution Controls (Section 3)
- **Dot Size** (0.1–5, default 1.0) — base circle radius = `4 * scale` in the 10-unit cell space
- **Position Jitter** (0–5, default 5) — max XY displacement per dot
- **Size Jitter** (0–2, default 0) — max scale variation around Dot Size

## Image Adjustments
Applied at processing time (non-destructive to the stored image data URL):
- **Brightness** (-100 to +100), **Contrast** (-100 to +100), **Gamma** (0.2–3.0), **Blur** (0–10px)
- Blur uses canvas `filter`; brightness/contrast/gamma are per-pixel in JS

## State Persistence
localStorage key `pointiliser`. Auto-saves on every input change.
- Saves: output width, level count, colour mode, channel colours, channel weights, distribution params, image data URL, source filename, adjustments
- Does **not** save the generated SVG (too large — regenerated from image on load)
- Quota handling: drops image data URL if still over limit after other reductions

## UX Flow
- Accordion: **1. Add your image** → **2. Grid Settings** → **3. Distribution**
- Grid Settings includes: output width (with >300 warning), lightness levels, colour mode selector, per-channel colour + weight controls, background toggle (Mono only)
- Preview auto-generates on any change; "Start Over" clears all state and reloads
- Download produces a timestamped `.svg` file; first download shows a Ko-fi support modal
