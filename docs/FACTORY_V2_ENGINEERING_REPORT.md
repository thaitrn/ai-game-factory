# FACTORY V2 ENGINEERING REPORT — FINAL

Date: 2026-12-14 · Branch `factory-v2` · Verdict: **SHIPPED (factory v2.0)** — release gates
G1–G9 PASS for both games, independent review ACCEPTED, negative acceptance proven.

## 1. What was delivered (14/14 deliverables)

| # | Deliverable | Where |
|---|---|---|
| 1 | Reusable factory v2.0 | `factory/` (8 libs, 8 CLIs) + adapter contract |
| 2 | Neon Rift benchmark (1.0.0 preserved) | `game/` untouched; evidence `docs/fv2/neon-rift/`; hash `ef684f55…` |
| 3 | Second game (Keystone, platformer) | `games/keystone/` + `release/factory-v2/keystone-1.0.0.zip` |
| 4 | Gameplay testing framework | `factory/lib/bots.js`, 10 archetypes, metrics |
| 5 | Balance analysis framework | `factory/lib/balance.js` + experiments runner |
| 6 | Visual regression framework | `factory/lib/png.js` (zero-dep) + visualqa CLI |
| 7 | Performance testing framework | `factory/lib/perf.js` + perf CLI |
| 8 | Security & exploit testing framework | `factory/lib/security.js` + security CLI |
| 9 | Self-healing development workflow | `factory/bin/defect.js` + retry limits + evidence records |
| 10 | Quality gates G1–G9 | `factory/bin/gates.js` (blocking, evidence-based) |
| 11 | Full documentation | 12 factory docs + game docs (`docs/`) |
| 12 | Reproducible evidence | `docs/fv2/{neon-rift,keystone}/*.json` + transcripts |
| 13 | Release packages | `release/factory-v2/keystone-1.0.0.zip`; Neon Rift 1.0.0 preserved |
| 14 | Final engineering report | this document |

## 2. Final acceptance checklist (master prompt §15) — all proven

| Acceptance item | Proof |
|---|---|
| Neon Rift baseline intact | dist hash unchanged; release zip untouched |
| Neon Rift tests still pass | ALL SUITES PASSED (Commander + reviewer) |
| Factory v2 components execute | 8 CLIs run green on both games |
| Gameplay testing works on an actual game | 200-run Neon Rift + Keystone navigator batches |
| Performance measurements reproducible | re-executed by reviewer; JSON evidence |
| Visual QA captures real evidence | real browser PNGs decoded + diffed |
| Independent QA can reject a defective change | negative acceptance: defect → FAIL → blocked → reverted; G8 veto semantics in gates.js |
| A second game can be built through the factory | Keystone: scaffold → core → tests → sims → perf/security → visual → gates → release |
| Release gates block a deliberately failing test | G3 FAIL on tampered evidence → RELEASE BLOCKED |
| Final release package reproducible | Keystone bundle sha1 identical across rebuilds |

## 3. Classification summary (honest)

- **TESTED & PASSED**: factory tooling (all CLIs), gates blocking semantics, gameplay/
  balance/perf/security/visual frameworks on both games, Neon Rift preservation, Keystone
  core quality (determinism, reachable-by-construction 100/100, navigator 3/3 keys, lives
  invariants, fuzz), releases + reproducibility, negative acceptance.
- **PARTIALLY IMPLEMENTED**: automated layout/text-clipping visual checks (captures +
  tolerance diff shipped; DOM-metric probes per game not built); upgrade-effectiveness
  causal analysis (correlational heuristic shipped; experiments cover on demand).
- **NOT TESTED (disclosed)**: full WIN-by-automated-navigator (both games); full human
  completion of Keystone; rendering frame-time distributions/GPU; hardware diversity.
- **TESTED & FAILED → FIXED**: Vault's dishonest reachability abstraction (masked ~90%
  unwinnable seeds — replaced by reachable-by-construction); 4 gates evidence-shape
  mismatches; navigator abstraction drift (dy0 gaps, dy≤2 physics) — all consolidated into
  the single honest graph defined in each game core.

## 4. Rebalance note (Neon Rift, untouched by design)

The balance engine quantified the known kiter dominance (bot-only). Recommendation and
experiment tooling are in place; tuning the shipped 1.0.0 remains a deliberate non-action
on this branch (rule: recommendations first, no silent tuning of shipped games).

## 5. The factory's next game

Per the Definition of Done, the pipeline is proven reusable: a third game needs only
(a) `games/<id>/core.js` with the deterministic pattern, (b) a thin `factory.adapter.js`,
(c) `factory.gates.json`, (d) evidence generation via the existing CLIs, (e) gates + review
+ release. No factory rewrites required.
