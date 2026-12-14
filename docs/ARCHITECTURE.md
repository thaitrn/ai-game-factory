# Neon Rift — ARCHITECTURE

## Shape

Zero-dependency vanilla JS (ES2022) + HTML5 Canvas + WebAudio + localStorage. No build step
required to run; a bundler produces a single-file release. Classic scripts attach to one
global namespace `NR` (no ES modules) so the **same core files load unchanged in the browser
and in Node** (vm harness) — this is what makes headless simulation and the browser use
byte-identical logic.

## Modules (game/src/, load order matters)

| File | Role | Runs in |
|---|---|---|
| 01_util.js | namespace, seeded PRNG (mulberry32, saveable state), hashing, safe JSON parse, non-finite walker | core |
| 02_config.js | every balance number + upgrade/rarity tables | core |
| 03_economy.js | upgrade offers, rarity rolls, pity, reroll sink | core |
| 04_waves.js | budgets, composition unlocks, telegraphed spawns, AI director | core |
| 05_entities.js | player/enemies/bullets/orbs: movement, AI, collision, damage | core |
| 06_game.js | state container, fixed 60 Hz update, phase machine, event queue | core |
| 07_invariants.js | runtime invariant checker, validated serialize/deserialize | core |
| 10_input.js | keyboard/mouse → input snapshot (aim deltas, dash buffer, one-shot edges) | browser |
| 11_audio.js | procedural WebAudio SFX: voice window, distance attenuation, ducking | browser |
| 12_save.js | meta save (best score/wave, settings) with injected storage | both |
| 13_renderer.js | canvas draw + cosmetic particles/shake (reads state, never writes it) | browser |
| 14_hud.js | DOM overlays: menu, HUD bar, upgrade panel, pause/end screens, hints | browser |
| 15_main.js | boot, rAF loop with fixed-timestep accumulator, event dispatch, QA hooks | browser |

## Core principles

1. **Deterministic core**: all gameplay randomness flows from one seeded PRNG whose state is
   part of the save snapshot; fixed 60 Hz timestep; `same seed + same inputs ⇒ identical
   state hash`. Events are a plain queue (`{t:'shoot'|'kill'|…}`) consumed by the browser
   for audio/fx — the core never touches DOM/audio.
2. **Simulation/browser parity**: bots feed the exact same `update(input)` contract the
   browser does. The one historical parity bug (absolute-vs-relative aim, QA BLOCKER C-1)
   is now covered by REG-010, which loads the real `10_input.js` under DOM stubs.
3. **State machine**: `playing → upgrade → playing → … → win | gameover`, with `paused`
   (stores prevPhase). Terminal phases freeze the world; `checkInvariants` runs in tests on
   every phase.
4. **Trust boundaries**: hostile inputs (aim NaN/±Inf/huge), query params (`?seed=`, `?wave=`
   clamped to [1,15]), and any deserialize payload are validated at the boundary
   (explicit field whitelists, finite/range/unit-vector checks, prototype-pollution-safe
   JSON reviver). Internal invariants are trusted (no defensive re-validation in hot loops).

## Rendering & performance design

- Fixed-step accumulator loop (max 5 ticks/frame, spiral guard); render interpolates nothing
  (60 Hz simulation, drawn every rAF).
- Glow sprites pre-rendered to offscreen canvases and blitted; particles live in the
  renderer (capped 700, pooled arrays), fed by events — gameplay state stays clean.
- Screenshake/hit-flash are renderer-side cosmetic state.

## Testing & tooling (game/tests/, game/tools/)

- `tests/run.js` — 5 suites: determinism, invariants (fuzz), bots (6 strategies × 5 seeds +
  win-path), save, regression catalog (15 scenarios). Zero deps, ~0.8 s total.
- `tools/simulate.js` — headless campaign runner (N players × strategies, invariant-checked,
  JSON out).
- `tools/bench.js` — throughput, 500-enemy stress, 200-kill cascade, 60k-tick heap profile.
- `tools/bundle.js` — inline all 13 modules into `dist/index.html` (runs from file://).

## Debug/QA hooks (documented, off by default)

`?seed=N` (pin rng), `?wave=N` (jump, clamped), `?debug=1` (fps/entity HUD + `window.NR_DEBUG`
state handle), `?autoplay=1` (demo kiter drives movement/fire/picks; pause & reroll stay
manual), `?mute=1`.

## Deliberate non-features

No mid-run save/load (roguelite design choice; serialize/deserialize exists and is fully
tested for tooling + future use), no ES modules, no external assets.
