# BALANCE ENGINE (Factory v2)

`factory/lib/balance.js` (analysis) + `factory/lib/experiments.js` (controlled patches) +
`factory/bin/balance.js` (CLI). Classification: **TESTED & PASSED** on both games.

## What it derives (from gameplay run records)

1. Strategy win-rate distribution with **Wilson 95% CIs**.
2. Survival-time percentiles.
3. Difficulty progression: death share per progression step; **spike flag** when adjacent
   ratio > 3× (min 20 deaths).
4. Upgrade pick rates + effectiveness (avg progression with/without each pick — labeled
   correlational heuristic).
5. Economy inflation/starvation across progression thirds (>4× flag).
6. Degenerate-loop heuristic (survival-time CV < 0.05).
7. Mandatory disclosure: bot metrics ≠ human balance data (G5 gate enforces its presence).

## Run results

- Neon Rift (200 runs): 2 flags derived from data — `difficulty-spike` (progression 2→3,
  21×) and `resource-inflation` (late/early 8.2×) — [balance.md](fv2/neon-rift/balance.md).
- Keystone (from its gameplay batch): flags + disclosure — [balance.md](fv2/keystone/balance.md).

## Controlled experiments

`factory/bin/balance.js --project <id> --experiment --patch '{"wave":{"budgetPerWave":3.0}}'`
runs baseline vs patched over **identical seeds & archetypes** via
`adapter.applyConfigPatch` (deep-merge + restore), detects regressions, writes
`docs/fv2/<id>/experiments/<label>.json`. **TESTED & PASSED** on Neon Rift: experiment
`slower-ramp` (budgetPerWave 3.25 → 3.0) — win rate and avg-wave deltas recorded with
per-archetype breakdown; recommendation-only (shipped game untouched — rule §5).

## Honest status

- Dominant-strategy and dead-strategy flags: statistical (CI-based) — PASSED.
- Upgrade effectiveness: correlational heuristic — PARTIALLY IMPLEMENTED (no causal
  isolation; experiments cover that gap when run).
- Human-facing balance: NOT TESTED (no human study; disclosed in every report).
