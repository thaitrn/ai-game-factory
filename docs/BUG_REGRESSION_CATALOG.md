# Neon Rift — BUG REGRESSION CATALOG

Rule (AGENTS.md #5): every bug found during development/testing becomes a permanent
regression test in `game/tests/regression.test.js`. All 15 scenarios green as of the final
run (`node tests/run.js`).

## Game bugs found and fixed (each = 1 regression entry)

| ID | Bug | Root cause | Fix | Regression |
|----|-----|-----------|-----|------------|
| GAME-001 | `player.dashT` drifted permanently negative when a dash ended mid-tick → invariant breach | dash timer decremented without clamp | move-then-clamp `Math.max(0, dashT − TICK)` | invariants checker (timers ≥ 0) |
| GAME-002 | `±Infinity` aim input turned `aimX/aimY` into NaN → whole state poisoned | `Inf/Inf = NaN` in normalization | non-finite aim treated as absent at the input boundary | invariant fuzz (NaN probe) |
| GAME-003 | Two bullets hitting one enemy in the same tick double-killed it: double score, double orbs, 4 minis | collision loop didn't skip already-dead enemies | `hp ≤ 0` skip guard + clamp at 0 | REG-005, REG-006 |
| GAME-004 | serialize→deserialize produced a different state hash despite identical values | key insertion order differed in restored enemy objects | key order matched to `spawnEnemy` literal | determinism suite (roundtrip) |
| GAME-005 | pity counter unbounded (`pity=13`): forced-epic offer could be declined and the counter kept growing | pity only reset when an epic was *chosen* | reset when the guaranteed epic is *presented* | REG-009 — found by the 10k-run chaos sim |
| GAME-006 (QA C-1, BLOCKER) | **Human aim broken in browser**: absolute mouse position normalized as a direction → shots fired away from the cursor on ~half the arena; the whole suite stayed green because bots feed pre-normalized deltas | sim/browser parity gap in the input contract | aim contract = delta from player; `Input.snapshot(originX, originY)` subtracts the origin; autoplay/demo bot fixed to comply | REG-010 (loads real `10_input.js` under DOM stubs, drives bullets through the core) |
| GAME-007 (QA C-2) | Checker/deserializer accepted corrupt states: duplicate enemy ids, `hp > maxHp` via negative-dmg "heal", non-unit aim (340 px dash), `spawnT = 1e9` soft-lock, negative bullet dmg | missing validations | checker + deserializer hardened together; negative damage cannot heal enemies or player | REG-011, REG-012, REG-014, REG-015 |
| GAME-008 (QA C-3) | `?wave=16/999/1e9` booted checker-violating states with endless spawn budget | unvalidated query param | clamped to `[1, 15]` in `main.js` and in `createGame` | REG-013 |

## Test-side bugs (documented for honesty; fixed)

| ID | Issue | Lesson |
|----|-------|--------|
| TEST-001 | REG-006 originally flagged a *persistent, still-alive* enemy as a "duplicate id" (a cross-tick `seen` set) | duplicate-id checks must be per-tick; id reuse is the cross-tick property (strictly increasing fresh ids) |
| TEST-002 | REG-011's state setup used `budget = −1`, which the (correct) deserializer rejects before reaching the bullet check — false failure | regression setups must produce contract-valid states |
| TEST-003 | bench.js compared µs against 8.33 ms → every scenario labeled "OK" regardless of measurement | label logic must compare in one unit; caught during bench review |

## Security posture notes (details in SECURITY_REPORT)

- `NR.safeJsonParse` strips `__proto__`/`constructor`/`prototype` at every depth; the meta
  save only copies whitelisted fields onto fresh defaults. Independently verified by the QA
  agent's 8-payload pollution battery (0 pollution events).
- Offer cards are built from DOM nodes with `textContent` (no innerHTML sinks on state strings).
- `localStorage` access wrapped in try/catch with an injected no-op storage fallback.
