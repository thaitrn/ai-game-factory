# AGENTS.md — ai-game-factory

Autonomous game factory run (T3 Code, GLM). Master brief: `docs/MASTER_PROMPT.md`.
Live status: `docs/EXECUTION_STATE.md` — must be updated at every phase boundary.

## Commands

- `node game/tests/run.js` — full test suite (invariants, determinism, bots, regressions)
- `node game/tools/simulate.js --players 100` — headless bot matches (CLI flags in `--help`)
- `node game/tools/bench.js` — performance benchmark
- Prototypes: `cd prototypes/<name> && node test.js`

## Hard rules

1. **Zero-dependency.** Vanilla JS + Canvas only. No npm install, no external libs, no network, no build tooling. Release = single bundled `dist/index.html`.
2. **Deterministic.** All gameplay randomness from a seeded PRNG; fixed 60 Hz timestep; same seed + same inputs ⇒ identical outcome. Every test/simulation logs its seed.
3. **Evidence before PASS.** Never report a test, benchmark, or release gate as passing without the actual command output. Failed simulations are reported, never hidden.
4. **Agent isolation.** Child agents never run git commands and never touch files outside their assigned directory. The Commander commits checkpoints.
5. **Regression discipline.** Every bug found during testing becomes a permanent regression test in `game/tests/` and an entry in `docs/BUG_REGRESSION_CATALOG.md`.
6. **Cite files by absolute path** in all reports.
