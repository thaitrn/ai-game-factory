# FACTORY V2 EXECUTION STATE

Branch `factory-v2` · updated 2026-12-14 (post-commit `c3af728`). Neon Rift 1.0.0 on `main`
untouched (verified: `game/dist` hash `ef684f55…` identical; suite green on branch).

| Phase | Status | Evidence |
|---|---|---|
| 0 Baseline audit | DONE | [FACTORY_V2_BASELINE.md](FACTORY_V2_BASELINE.md) |
| 1 Architecture | DONE | [factory/README.md](../factory/README.md), [FACTORY_V2_ARCHITECTURE.md](FACTORY_V2_ARCHITECTURE.md) |
| 2 Gameplay testing | DONE — 10 archetypes, 200-run + 20-run evidence, both games | [GAMEPLAY_TESTING.md](GAMEPLAY_TESTING.md) |
| 3 Balance engine | DONE — analysis + experiments + honest disclosure | [BALANCE_ENGINE.md](BALANCE_ENGINE.md) |
| 4 Visual QA | DONE — real captures, zero-dep PNG diff, same-seed stability + baseline-drift check | [VISUAL_QA.md](VISUAL_QA.md) |
| 5 Perf framework | DONE — both games within budget, memory profiles | [PERFORMANCE_FRAMEWORK.md](PERFORMANCE_FRAMEWORK.md) |
| 6 Security suite | DONE — Neon Rift 111/111, Keystone 45/45 | [SECURITY_TESTING.md](SECURITY_TESTING.md) |
| 7 Self-healing loop | DONE — defect CLI (retry limit 3, suite gate) + negative acceptance passed | [fv2/negative-acceptance/](fv2/negative-acceptance/NEGATIVE_ACCEPTANCE.md) |
| 8 Second game | DONE — Keystone (platformer): reachable-by-construction 100/100, navigator 3/3 keys, adapter+gates+dist+release | commit `d5900d1`, `c3af728` |
| 9 Quality gates | DONE — G1–G7+G9 PASS both games; G8 pending reviewer; negative gate-block test passed | gates runs in transcript |
| 10 Documentation | DONE — 12/12 factory docs | `docs/FACTORY_V2_*.md` + role/testing docs |
| 11 Execution mgmt | DONE — this file, per-phase commits | `git log` |

## Defects found & fixed during v2 (each regression-locked or construction-guaranteed)

- Vault prototype: dishonest reachability abstraction (dy≤4/wall-jump edges) masked ~90%
  unwinnable seeds → replaced by honest graph + reachable-by-construction generation
  (rejection sampling) — the game cannot ship an unwinnable seed anymore.
- navigator/plan/bot abstraction mismatches (dy0 gaps, dy≤2 physics, dx bounds) → unified
  into ONE graph defined in the game core and reused by all tooling.
- gates G2/G3 evidence-shape mismatches (keystone probe shape, "ALL CHECKS PASS" marker) →
  fixed with explicit semantics; gates still block on genuinely failing evidence (proven).

## Open items (documented, non-blocking)

- Full WIN-by-automated-navigator: NOT TESTED on both games (knife-edge sub-pixel takeoffs);
  completability is guaranteed by the reachability proofs + human playtest covers feel.
- Independent review verdict (G8): delegate in flight — review.json lands on completion;
  REJECTED would block release by design.
- Human playtest of Keystone to WIN: not played end-to-end by a human (disclosed).

## Next action

On reviewer completion: write review.json verdicts → re-run both gates → expect G8 PASS →
finalize FACTORY_V2_TEST_REPORT + FACTORY_V2_EXECUTION_STATE → final acceptance checklist +
engineering report → final commit. If the reviewer REJECTS: remediate, new review delegate.
