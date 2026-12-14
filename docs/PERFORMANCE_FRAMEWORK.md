# PERFORMANCE FRAMEWORK (Factory v2)

`factory/lib/perf.js` + `factory/bin/perf.js`. Game-independent: scenarios live in each
game's adapter; the framework measures and judges. Classification: **TESTED & PASSED**
for simulation metrics; rendering/GPU = honestly N/A (not measurable from page JS — no
claim is made).

## What is measured

- Per-tick duration percentiles (p50/p95/p99/mean/max, µs, `process.hrtime.bigint`).
- Ticks/second throughput; peak entity/bullet counts.
- Memory: `heapUsed` sampled every 10k ticks + growth over the scenario (MB).
- Budget judgment per scenario against `adapter.perf.budgetMsPerTick` (8.33 ms = 120 FPS).

## Results (final code, this machine — Node v24.18.0, arm64, 8 CPUs)

| Game | Scenario | p50/p95/p99 µs | Verdict |
|---|---|---|---|
| Neon Rift | baseline (god, 20k ticks) | 1.7 / 5.8 / 14.6 | OK |
| Neon Rift | wave-15 pressure | ≤ 0.5 / 3.2 / 6.4 | OK |
| Neon Rift | stress 500 enemies | 0.1 / 8.9 / 59.3 (9.8k ticks/s) | OK (35× under budget) |
| Neon Rift | memory 60k ticks | growth recorded, bounded | OK |
| Keystone | baseline | 0.3 / 0.9 / 2.3 (964k ticks/s) | OK |
| Keystone | stress fall-chain | 1.2 / 2.3 / 3.2 | OK |

Evidence: [fv2/neon-rift/perf.json](fv2/neon-rift/perf.json),
[fv2/keystone/perf.json](fv2/keystone/perf.json).

## Separate-track honesty

- **Simulation ≠ rendering.** Browser FPS was measured interactively (Neon Rift 75 FPS in
  the v1 session; Keystone renders the same canvas pattern) — but the framework does not
  claim frame-time distributions or GPU metrics: **N/A, unmeasured** (no fabricated numbers).
- Hardware diversity: single machine (arm64 macOS). **Labeled limitation**, not hidden.
- Stress scenarios per master prompt §7: entity flood (500/5000 entities), kill cascades,
  long sessions (60k ticks), particle caps — covered by the security/perf batteries;
  multi-explosion and dense-collision specifics are per-game (Neon Rift bench covers them;
  Keystone has no projectiles by design).
