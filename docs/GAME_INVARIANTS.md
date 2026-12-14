# Neon Rift — GAME INVARIANTS

Enforced by `game/src/07_invariants.js` (`NR.checkInvariants`), exercised on sampled ticks in
every test suite and every simulation run (sample every 13–30 ticks across millions of ticks
in the chaos campaigns). Deserialization independently re-validates a stricter whitelist.

## Critical invariants (each has an automated check)

| # | Invariant | Enforcement |
|---|---|---|
| I-1 | `0 ≤ player.hp ≤ player.maxHp` | checker + deserialize |
| I-2 | `credits` is an integer ≥ 0; rerolls can never push it negative | checker + ECONOMY guard (REG-001) |
| I-3 | `wave ∈ [1, 15]`, wave counter never decreases | checker + fuzz + REG-007/013 |
| I-4 | Player is always clamped inside the arena `[r, W−r]×[r, H−r]`; no input/dash/knockback can escape | hard clamp in updatePlayer + REG-004 |
| I-5 | No dead enemy lingers: entities with `hp ≤ 0` are removed in the same tick; enemies can't act after death; `hp ≤ maxHp` | checker + same-tick kill guard + REG-005/006/011 |
| I-6 | Enemy ids are unique per tick and never reused (fresh ids strictly increase) — bullet hit-dedup depends on it | checker + deserialize + REG-006/012 |
| I-7 | All stored numbers are finite (no NaN/±Inf anywhere in state), aim is unit-length, `vx/vy` finite | checker `findNonFinite` + fuzz + deserialize |
| I-8 | Upgrade levels within `[0, max]`; offers contain only non-maxed upgrades, distinct ids, valid rarity, levels 1–3 | checker + REG-008 |
| I-9 | Pity timer bounded `[0, 12]` (resets when the guaranteed epic is presented) | checker + REG-009 |
| I-10 | Rewards claimed once (orbs removed on pickup; kill rewards fire once per enemy) | orb `got` flag + same-tick double-kill guard (GAME-003) |
| I-11 | State transitions valid: only `playing ⇄ paused`, `playing → upgrade → playing`, `playing → gameover/win`; terminal phases frozen | phase machine + REG-003 + fuzz |
| I-12 | Save/load preserves valid state: serialize→deserialize reproduces the exact hash; every tampered field class is rejected | determinism suite + deserialize whitelist + REG-011/012/014 |
| I-13 | Collision boundaries consistent: entities clamp inside walls; bullets die out-of-bounds; sweep never tunnels (prototype-B technique noted) | clamps + bounds checker |
| I-14 | `spawnT ∈ [−1, 60]`; spawns telegraphed ≥180 px from player; ≤ 90 alive | clamp + checker + REG-015 |
| I-15 | Dash/i-frame timers ≥ 0 (no negative drift) | `Math.max` clamps + checker (GAME-001) |
| I-16 | Bullet damage positive (hostile ≤0 damage cannot heal anyone) | code guard + checker + deserialize + REG-011 |

## Property-based testing

The invariant fuzz feeds NaN/±Infinity/1e12/garbage aim and random booleans/picks/rerolls
every tick across seeds and asserts `checkInvariants` + `findNonFinite` are clean **every
tick** (6,000 full-state checks per suite run; millions across campaigns). Bots add sampled
checks every 13–30 ticks. Every violation class ever found has a permanent regression entry
(see BUG_REGRESSION_CATALOG).
