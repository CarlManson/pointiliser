# Pointiliser

A browser-based tool that converts raster images into pointillist-style vector art. Upload any image and get a clean, downloadable SVG made entirely of circles.

**[Try it →](https://carlmanson.github.io/pointiliser/app.html)**

![Pointiliser screenshot](screenshot.png)

---

## How it works

Each pixel's brightness is mapped to a dot density on a hexagonal grid. Dark areas get dense clusters of circles; light areas get sparse or no dots. Dot placement uses a **Bayer ordered dither matrix** for even, structured distribution — not random noise.

The output is a proper SVG file you can scale, edit, or print at any size.

## Features

- **Mono mode** — single ink colour, configurable weight
- **CMYK mode** — four separate passes (C, M, Y, K), each with a custom ink colour and weight slider; channels blend via `mix-blend-mode: multiply` on a white background
- **Position jitter** — organic, hand-printed feel without losing structure
- **Size jitter** — subtle variation in dot radius
- **Geometric density** — each brightness level is proportionally denser than the last (not linear)
- **Image adjustments** — brightness, contrast, gamma, blur applied before rendering
- **State persistence** — image and settings survive page refresh via localStorage
- Output width up to 500 shapes wide

## Usage

Requires a local server (ES modules won't load over `file://`):

```bash
python3 -m http.server 8080
```

Then open [http://localhost:8080/app.html](http://localhost:8080/app.html).

To recompile SCSS after editing styles:

```bash
npm install
npm run sass
```

## Tech

Vanilla JS (ES6 modules), Bootstrap 5.3, SCSS. No build step for JS. No framework.

---

Spin-off of [Vector Halftoner](https://github.com/CarlManson/vector-halftoner).
