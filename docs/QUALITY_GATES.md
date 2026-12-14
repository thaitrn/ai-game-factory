# QUALITY GATES (Factory v2)

`factory/bin/gates.js` + per-game `factory.gates.json` (mandatory list, thresholds,
evidence paths). Classification: **TESTED & PASSED** including the blocking semantics.

## Gate matrix

| Gate | Checks (from evidence files, re-parsed at gate time) | Mandatory |
|---|---|---|
| G1 Build | build command exit 0 + success marker in output tail | yes |
| G2 Functional | win observed AND loss observed AND transitions not-failed | yes |
| G3 Reliability | suite command exit 0 + pass marker | yes |
| G4 Simulation | players ≥ threshold AND violations = 0 | yes |
| G5 Gameplay | balance report exists + bot/human disclosure present + flags array | yes |
| G6 Performance | non-stress scenarios within budget + memory profile present | yes |
| G7 Visual QA | ≥ N checkpoints captured (threshold per game) | yes |
| G8 Independent QA | review.json verdict ACCEPTED (REJECTED → blocked with reasons) | yes |
| G9 Release | zip exists + changelog + reproducible build hash | yes |

## Proven behaviors

1. **Correct pass**: Neon Rift — G1–G7 + G9 PASS on real evidence (G8 pending review at
   snapshot time; final verdict in the test report).
2. **Correct block on missing evidence**: same run — G7/G8/G9 FAIL with named reasons,
   exit 1, "RELEASE BLOCKED".
3. **Correct block on tampered evidence (negative test)**: faked failing tests.json →
   G3 FAIL "test command exited 1" → RELEASE BLOCKED —
   [NEGATIVE_ACCEPTANCE.md](fv2/negative-acceptance/NEGATIVE_ACCEPTANCE.md).
4. **Correct block on a deliberate code defect**: gameover transition removed from
   Keystone → suite FAIL → (had release been attempted) G3 would block; recorded in the
   same document.

## Current verdicts (regenerate with `node factory/bin/gates.js --project <id>`)

- Neon Rift: G1–G7 PASS, G9 PASS, G8 = review delegate verdict (pending → recorded).
- Keystone: G1–G7 PASS, G9 PASS, G8 = review delegate verdict (pending → recorded).
