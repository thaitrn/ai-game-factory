# FACTORY V2 EXECUTION STATE

Branch: `factory-v2` (main = shipped Neon Rift 1.0.0, untouched).
Updated: 2026-12-14 — Phases 0–3 done, factory frameworks live; Phase 8 (second game) prototypes in flight.

| Phase | Status | Evidence |
|---|---|---|
| 0 Baseline audit | DONE | `docs/FACTORY_V2_BASELINE.md`, suite ALL PASSED @724ms, bench recorded |
| 1 Factory architecture | DONE — adapter contract + harness + report stats + README | `factory/README.md`, commit `891a56e` |
| 2 Gameplay testing | DONE — 10 archetypes + metrics, validated on Neon Rift (200 runs, 0 violations) | `docs/fv2/neon-rift/gameplay.json` |
| 3 Balance engine | DONE — analyze + flags + experiments runner; first flags derived from real data | `docs/fv2/neon-rift/balance.json/.md` |
| 4 Visual QA | PARTIAL — PNG decoder + tolerance diff implemented; checkpoint captures pending browser session | `factory/lib/png.js`, `factory/bin/visualqa.js` |
| 5 Perf framework | DONE — percentile tick metrics + memory + budgets; Neon Rift evidence written | `docs/fv2/neon-rift/perf.json` |
| 6 Security suite | DONE — 111/111 probes held on Neon Rift | `docs/fv2/neon-rift/security.json` |
| 7 Self-healing loop | DONE — defect CLI (new/verify/list, retry limit 3, suite gate); negative test pending | `factory/bin/defect.js` |
| 8 Second game | RUNNING — 2 prototype delegates in flight (A wall-jump / B dash-sprint); evaluation + production next | `prototypes-v2/` |
| 9 Quality gates | DONE (runner) — G1–G6 PASS with real evidence; G7/G8/G9 pending evidence; negative gate test pending | `factory/bin/gates.js`, `games/neon-rift/factory.gates.json` |
| 10 Documentation | PARTIAL — BASELINE done; 10 docs pending | `docs/FACTORY_V2_*.md` |
| 11 Execution mgmt | DONE (ongoing) | this file |

## Commands executed this phase (all green)

- `node factory/bin/gameplay.js --project games/neon-rift --players 200 …` → 200 runs, 0 violations
- `node factory/bin/balance.js --project games/neon-rift` → 2 REBALANCE flags derived from data
- `node factory/bin/perf.js --project games/neon-rift` → 4 scenarios within budget
- `node factory/bin/security.js --project games/neon-rift` → 111/111 probes held
- `node games/neon-rift/functional-probe.js` → win/loss/transitions observed
- `node factory/bin/gates.js --project games/neon-rift` → G1–G6 PASS, G7–G9 correctly BLOCK (evidence pending)

## Known blockers

- none currently; browser session needed later for G7 captures (preview available).

## Next action

1. On prototype completion: run each `node test.js`, evaluate with rubric, pick winner.
2. Productionize winner as `games/<id>` via factory scaffolding; wire adapter + gates.
3. Full pipeline on it; negative defect test; visual captures; independent review delegate;
   G7–G9 evidence; 10 docs; final acceptance + engineering report.
