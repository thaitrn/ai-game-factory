# PROTOTYPE EVALUATION — 2026-12-14

All five prototypes were independently verified by the Commander: every `node test.js` was re-run
personally (outputs archived in `docs/proto-results/`, all exit 0) and every JS file passes
`node --check`. Agent claims were NOT trusted without this re-run.

| Proto | Direction | Own checks (re-run) | LOC (js) | Complexity |
|---|---|---|---|---|
| A Chrono Arena | Innovative (time rewind) | 4/4 PASS (determinism, rewind-exact, bot) | 631 | 3 |
| B Ricochet | Physics/interaction | 12/12 PASS (10,000 sweep shots 0 violations, BFS chain exact) | 717 | 3 |
| C The Depths | Exploration/world | 8/8 PASS (100/100 seed connectivity, bot 5/5 wins) | 737 | 3 |
| D Neon Rift | Competitive/progression | 3/3 PASS (hash determinism 7200 ticks, fuzz invariants, bot 5/5 ≥ wave 5) | 627 | 4 |
| E Orbit | Experimental | 3/3 PASS (120k-tick stability, bot 5/5 wins) | 665 | 2 |

## Rubric scores (0–10 per criterion × weight)

| Proto | Gameplay 25% | Fun/Replay 20% | Stability 15% | Perf 15% | Innovation 15% | Maintain 10% | **Weighted** |
|---|---|---|---|---|---|---|---|
| A | 7.5 | 7.0 | 8.0 | 6.5 | 9.0 | 8.0 | 76.0 |
| B | 8.0 | 6.5 | 9.5 | 9.0 | 7.0 | 9.0 | 80.3 |
| C | 7.5 | 8.0 | 9.5 | 9.0 | 6.5 | 9.0 | 81.3 |
| **D** | **9.0** | **9.0** | 8.5 | 8.0 | 7.0 | 7.5 | **83.3** |
| E | 6.0 | 6.5 | 9.0 | 9.5 | 8.5 | 9.0 | 77.5 |

Scoring rationale (evidence-based, not visual):
- **D wins** on the two heaviest criteria: multi-system gameplay (3 enemy AI types + economy + 6
  stacking upgrades + reroll sink + i-frame dash) gives it the most gameplay quality and replay
  variety, and its invariants/determinism scaffolding carries directly into production. Its agent
  also demonstrated honest process: first bot gate failed 2/5, fixed by tuning gameplay (not the test).
- **C is the runner-up** (81.3) — strongest technical invariants (100/100 connectivity) but a
  single-note loop compared to D's progression systems.
- **A loses points on performance**: per-tick JSON deep-copies for rewind are structurally expensive.
- **B's** swept-DDA and BFS chain code is excellent but puzzle replay drops after solutions are known.
- **E** is elegant but mechanically thin (complexity 2, flat difficulty).

## WINNER: D — Neon Rift → production target

Reusable work preserved:
- From **C**: farthest-point placement + BFS reachability guarantee pattern (useful for any future
  level generation); fog-of-war staging.
- From **B**: swept-DDA bullet-vs-tile technique and DOM-stub smoke-test trick for renderers
  (adopted for production render tests).
- From **A**: ring-buffer state history (candidate for a future "rewind" upgrade or death-replay).
- From **E**: closed-form orbital math (not needed here; noted for reuse).

Not selected ≠ deleted: all prototypes remain playable in `prototypes/` with their own tests.
