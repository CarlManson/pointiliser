# Changelog

## 2026-04-15 — Phases 1-6: Full App Build

### Added
- Project scaffolding: package.json, .gitignore, CLAUDE.md, CHANGELOG.md
- SCSS system: _variables ($pt- prefix), _base, _app (shape tiles, allocation strip, overrides), _landing, _privacy, styles.scss
- js/svg-normalizer.js — copied from vector-halftoner (scales SVG to 0-10 space)
- js/state-manager.js — localStorage persistence (key: "pointiliser")
- js/consent.js — cookie consent banner (GA ID placeholder)
- js/shape-definitions.js — 10 built-in shapes (circle, square, diamond, triangle, hexagon, 5-star, 6-star, cross, line, ring)
- app.html — full UI with accordion (Image upload, Grid settings, Shape Configuration with palette + allocation + distribution)
- js/app.js — complete orchestrator:
  - Image upload/drag-drop with adjustments (brightness, contrast, gamma, blur)
  - Shape palette with multi-select (built-in + custom SVG upload)
  - Level allocation: auto-distribute with maxShapes slider + manual mode toggle
  - Allocation strip visualisation (colour-coded, click-to-cycle in manual mode)
  - Distribution controls: scale min/max, spread, rotation min/max, position jitter — all with randomisation sliders
  - Per-shape override panels (collapsed by default)
  - Mulberry32 PRNG with seed control for reproducible randomisation
  - Hex grid rendering with per-cell parameter computation
  - SVG download with timestamped filename
  - Full state persistence/restore via localStorage
  - Toast notifications, download modal with Ko-fi, Start Over
- index.html — placeholder landing page
- privacy.html — privacy policy page
