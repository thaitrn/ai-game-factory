# Neon Rift — TEST REPORT

Final full-suite run on the shipped code (all commands re-runnable; nothing below is from a
prior state).

## 1. Unit/integration suite — `node game/tests/run.js`

```
ALL SUITES PASSED (5 suites, 781 ms total)
```

| Suite | Coverage | Result |
|---|---|---|
| determinism | 7200-tick identical checkpoints (4), seed divergence, serialize/deserialize roundtrip + 1200 continued ticks, upgrade-phase roundtrip | 4/4 PASS |
| invariants | property fuzz 3 seeds × 2000 ticks with NaN/±Inf/1e12 inputs, 6000 full-state checks; pity force-epic; prototype-pollution probe | 3/3 PASS |
| bots | 6 strategies × 5 seeds battery (0 invariant violations); kiter balance gate (wave ≥ 5 on ≥ 3/5 — measured 5/5: waves 7,8,15,8,10); **win reachable end-to-end** (god-aggressive, wave 15, 389 kills, tick 15016); loss occurs naturally (29/30) | 4/4 PASS |
| save | defaults, roundtrip, corrupt JSON, wrong version/types, `__proto__` payload, storage failure | 6/6 PASS |
| regression | 15 catalog scenarios (BUG_REGRESSION_CATALOG) | 15/15 PASS |

Total: **32 checks green**. Syntax: `node --check` clean on every JS file.

## 2. Chaos campaign (headless, deterministic seeds)

Progression during development: 100 → 1,000 → 10,000 runs, all invariant-checked
(samples every 30 ticks, plus `findNonFinite` walks).

**Final campaign on shipped code** — `node game/tools/simulate.js --players 10000 --seed-base 500000`:

```
wall time 75.3s · 433,932 ticks/sec · ~1.9 million entity-ticks/sec
wins: 198 · deaths: 9801 · invariant violations: 0
avg wave 4.9 · avg score 1514.7 · avg kills 69.4 · avg credits 282.7
wave histogram: 1:1808 2:456 3:1426 4:1756 5:1205 6:817 7:822 8:530 9:321 10:231
                11:43 12:134 13:103 14:85 15:263
```

Additional verified batches: 100 (0 violations), 1,000 × 2 (0), 2,000 × 3 (0) — archived in
`docs/sim-*.json`. Independent QA agent re-ran its own 2,000 + 400 batch: 0 violations.

Exploit probes (QA agent, independent): 41 fuzz probes — 34 held outright, 7 exposed
weaknesses that were **all fixed** in the QA round (see BUG_REGRESSION_CATALOG GAME-005/007/008)
and re-verified. Tamper battery: 30/41 malformed payloads rejected at first pass, all 41
handled correctly after hardening.

## 3. Adversarial match analysis (10,000-run data)

| strategy | wins | win rate | avg wave |
|---|---|---|---|
| kiter | ~196 | ~11.8% | 10.3 |
| aggressive | 2 | 0.12% | 6.4 |
| speedrunner / defensive / passive / random | 0 | 0 | 4.6 / 4.3 / 2.7 / 1.0 |

Classifications:
- **KEEP** — wave-1 lethality punishes total passivity (deaths are strategy-driven across 58+
  distinct seeds, not seed clustering); the kiter archetype itself (discoverable mastery);
  the abuse-proof deterministic core (0 violations across every campaign).
- **FIX** — everything in the BUG_REGRESSION_CATALOG (all fixed + regression-locked).
- **REBALANCE** — applied: monotone enemy composition unlocks (removed the wave-2 shooter
  overweight and cut the wave-3 death cliff 22.4% → 14.3%), shooter **lead shots** at moving
  players, chaser **pursuit speed ramp** (+6%/s while chasing, cap +75%), reroll-as-sink kept.
  **Open, documented**: the kiter bot posture still wins the large majority of *bot* matches.
  Bot win share ≠ human balance (bots don't model human aim error; the human aim pipeline was
  broken until GAME-006 was fixed and can't be inferred from bot data). Next lever if wanted:
  wave-based enemy speed scaling — deferred to avoid a full difficulty retune without a
  human playtest sample.

## 4. Interactive browser QA (real launches)

Executed by the Commander in the shared preview browser (localhost:8123 static server):

| Checklist item | Result |
|---|---|
| Build & launch (menu renders, no console errors) | PASS |
| New game → movement, aiming, firing (autoplay demo + synthetic input) | PASS — player moved/aimed, HUD updated |
| Core combat (enemies spawn, bullets fly, kills drop orbs, credits accrue) | PASS |
| Loss condition (real gameover ×2) + best-score persistence via localStorage | PASS ("Best: 215 pts · wave 2") |
| Pause (P) / resume (P) | PASS (phase verified `paused` → `playing`, world frozen) |
| Restart (PLAY AGAIN) — fresh seed, wave 1 | PASS |
| Upgrade panel — offer cards render, reroll label with live cost, real mouse click picks upgrade, wave banner | PASS (`up.magnet=1` verified) |
| Error overlay | PASS — caught and displayed a real startup error (debug-counter null deref), which was then fixed |
| Win condition in-browser | NOT PLAYED THROUGH interactively (≈15 min run); verified end-to-end headless (bots.test win-path) and via `?wave=` jump states |
| Screenshots / recording | `docs/screenshots/01–05*.png` + `gameplay-session.mp4` |

## 5. Independent QA verdict (docs/QA_FINDINGS.md)

First pass: gates build/launch/invariants/regressions/performance/release-build PASS,
core-loop FAIL (the aim BLOCKER), evidence-docs FAIL (docs missing). Both FAILs were
addressed: the aim fix is regression-locked (REG-010) and this documentation set now exists.
Findings 1 BLOCKER / 2 MAJOR / 3 MINOR / 6 NIT — all BLOCKER/MAJOR/MINOR fixed (C-4→textContent,
C-5→docs, C-6→time-window voice cap); NITs C-7..C-12 fixed or documented (C-9 documented,
C-11 fixed, C-10 fixed, C-12 fixed via composition rework).
