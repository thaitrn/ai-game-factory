# VISUAL QA (Factory v2)

`factory/lib/png.js` (zero-dependency PNG decoder via Node zlib + unfiltering; supports
8-bit RGB/RGBA non-interlaced — i.e., real browser screenshots) and
`factory/bin/visualqa.js` (`diff` and `pairtest` subcommands). Classification:
**TESTED & PASSED** for capture-diff-annotate; **PARTIALLY IMPLEMENTED** for automated
layout-overflow/text-clipping detection (DOM-metric probes are game-specific and are
listed per game below).

## Proven on real captures

| Check | Evidence |
|---|---|
| Decode a real 1280×800 Chrome PNG (colorType 2/6, filters 0–4) | `factory/lib/png.js` — used by every diff below |
| Same-seed replay stability (Keystone, tolerance 12) | changed ratio 0.58% → STABLE (< 5% threshold) — [fv2/keystone/visual.json](fv2/keystone/visual.json) |
| Cross-seed difference detection (control) | changed ratio recorded; captures differ by design |
| Neon Rift shipped-menu vs factory-v2 fresh capture | drift 3.43% → **PASS** (baseline visually stable on the branch) — [fv2/neon-rift/visual.json](fv2/neon-rift/visual.json) |

## Method

`diff(a, b, {tolerance: 12, regionMin: 64})` → changed-pixel ratio + clustered bounding
boxes (32px grid, top 12 regions). Tolerance absorbs legitimate animation/particle noise;
gross regressions (missing UI, layout breaks, black frames) exceed it decisively. Not a
substitute for human review of subtle visual changes — findings always ship with the
screenshots themselves.

## Checkpoint coverage

- Keystone: level-1 start (seed 1), same-seed replay, different-seed control —
  `docs/fv2/keystone/screenshots/`.
- Neon Rift: fresh menu capture + the v1 interactive-session captures (menu, gameplay,
  gameover, upgrade panel) — `docs/fv2/neon-rift/screenshots/` + `docs/screenshots/`.
- Viewports: 1280×800 (primary). Other viewport sizes: NOT TESTED this round (disclosed).
