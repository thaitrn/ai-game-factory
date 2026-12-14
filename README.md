# Neon Rift — autonomous AI game factory run

A complete, playable, deterministic browser arena roguelite built by an autonomous multi-agent
pipeline (T3 Code, GLM). Winner of a 5-prototype competition, productionized, chaos-tested at
10,000-simulation scale, independently QA'd, and release-bundled.

## Play it

- **No install, no build**: open `game/dist/index.html` in any browser (single file, runs from
  file://), or serve the source: `cd game && python3 -m http.server 8123` → http://localhost:8123
- **Controls**: WASD move · mouse aim · hold LMB fire · Space dash (i-frames) · P/Esc pause ·
  1/2/3 pick upgrade · E reroll · R restart
- **QA hooks**: `?seed=N` · `?wave=N` · `?debug=1` · `?autoplay=1` · `?mute=1`

## Verify it

```
cd game
node tests/run.js                          # 5 suites, 32 checks — expected: ALL PASSED
node tools/simulate.js --players 100       # headless chaos campaign — expected: 0 violations
node tools/bench.js                        # performance — expected: ≤2 µs/tick normal play
node tools/bundle.js                       # rebuild dist/index.html from src
```

Requires Node ≥ 18. Zero npm dependencies; the game itself needs only a browser.

## Play live (GitHub Pages)

- **Landing:** https://thaitrn.github.io/ai-game-factory/
- **Neon Rift:** https://thaitrn.github.io/ai-game-factory/game/dist/index.html
- **Keystone:** https://thaitrn.github.io/ai-game-factory/games/keystone/dist/index.html
- **LUMO (3D):** https://thaitrn.github.io/ai-game-factory/games/lumo/index.html

Every push to `factory-v2` redeploys automatically (~1 min).

## Deploy to Vercel (static, zero build)

The repo root is deploy-ready: `index.html` landing links both games; `vercel.json` sets clean URLs + security headers. No build step, no env vars.

- **Dashboard**: push this repo to GitHub → vercel.com → Add New Project → import → Framework Preset "Other" → Deploy. Games live at `/game/dist/index.html` (Neon Rift) and `/games/keystone/dist/index.html` (Keystone); `/` is the landing page.
- **CLI**: `npx vercel` from the repo root (production: `npx vercel --prod`).
- Saves use localStorage per browser (no backend needed). HTTPS is provided by Vercel.

## Layout

- `game/src/` — 13 modules: deterministic core (01–07, Node-loadable) + browser layer (10–15)
- `game/tests/` — harness, bots, 5 suites (determinism/invariants/bots/save/regression ×15)
- `game/tools/` — simulate (chaos campaigns), bench, bundle (release builder)
- `game/dist/index.html` — single-file release build
- `prototypes/` — the 5 competition entries, each playable with its own test suite
- `docs/` — full deliverable set: GAME_DESIGN, ARCHITECTURE, GAME_INVARIANTS, TEST_REPORT,
  SECURITY_REPORT, PERFORMANCE_REPORT, BUG_REGRESSION_CATALOG, AGENT_EXECUTION_REPORT,
  PROTOTYPE_EVALUATION, QA_FINDINGS, EXECUTION_STATE, MASTER_PROMPT, INITIAL_AUDIT,
  sim JSONs, screenshots + gameplay recording
- `release/` — versioned zip of the dist build

## Rules for agents working here

See `AGENTS.md` (zero-dependency, determinism, evidence-before-PASS, regression discipline).
