# QA FINDINGS — Neon Rift (independent QA & chaos engineering pass)

Date: 2026-12-14 · Environment: Node v24.18.0, arm64, macOS · Verifier: independent QA sub-agent.
Every claim below was re-verified by running commands; nothing is taken from prior reports.
Nothing in `game/` was modified. Throwaway fuzz harness: `/tmp/qa-fuzz.js` (not in repo).

---

## 1. EVIDENCE

### 1.1 Test suite

```
$ cd game && time node tests/run.js
ALL SUITES PASSED (5 suites, 485 ms total)          real 0m0.576s
  determinism   OK (21 ms)  — 7200-tick checkpoints identical; roundtrip+continue identical
  invariants    OK (138 ms) — 6000 full-state checks, hostile NaN/Inf/1e12 inputs, 0 violations
  bots          OK (301 ms) — 30-run battery 0 violations; kiter gate wave>=5 on 5/5;
                            win reachable [seed 20260420, wave=15, kills=389]; 30/30 gameovers
  save          OK (2 ms)   — 6/6 incl. __proto__ stripping, storage failure fallback
  regression    OK (23 ms)  — REG-001..009 all green
```

### 1.2 Chaos campaign

```
$ node tools/simulate.js --players 2000 --seed-base 990001 --out /tmp/qa-sim.json
wall time 10.1s · 542623 ticks/sec
wins: 8 · deaths: 1992 · invariant violations: 0
avg wave 4.4 · avg score 1192.5 · avg kills 53.8 · avg credits 208.1
wave histogram: 1:382 2:62 3:447 4:299 5:239 6:153 7:170 8:105 9:47 10:30 11:9 12:23 13:12 14:6 15:16
  aggressive  n=334 wins=1 avgWave=6.3 avgScore=1848
  defensive   n=334 wins=0 avgWave=3.7 avgScore=690
  passive     n=333 wins=0 avgWave=2.6 avgScore=393
  kiter       n=333 wins=7 avgWave=8.1 avgScore=3131
  speedrunner n=333 wins=0 avgWave=4.6 avgScore=1039
  random      n=333 wins=0 avgWave=1.0 avgScore=53

$ node tools/simulate.js --players 400 --seed-base 555555 --out /tmp/qa-sim-small.json
wins: 2 (both kiter) · violations: 0 · avg wave 4.4 — distribution matches the 2000-run campaign
```

Deep analysis of the campaign data (percentiles, clustering):

| strategy | wave P25/P50/P90 | wave-1 death share | wins |
|---|---|---|---|
| aggressive  | 5 / 6 / 8   | 0.0%  | 1 |
| defensive   | 3 / 3 / 5   | 0.0%  | 0 |
| passive     | 2 / 3 / 3   | 17.4% | 0 |
| kiter       | 6 / 8 / 12  | 0.0%  | 7 |
| speedrunner | 4 / 4 / 6   | 0.0%  | 0 |
| random      | 1 / 1 / 1   | 97.3% | 0 |

- Wave-1 deaths (passive 58/333) spread over **58 distinct seeds** — strategy-driven, not seed clustering. Death ticks 512–1068 (~9–18 s), i.e. death *inside* wave 1. (A 60-seed repro of the passive bot alone: 12/60 wave-1 deaths, ticks 544–921.)
- Wave-3 spike driven by defensive (162) + passive (207) + speedrunner (70) deaths; only 3 aggressive and 5 kiter deaths at wave 3.
- Overall win rate **0.40%** (8/2000); 87.5% of wins are kiter.

### 1.3 Adversarial fuzz (throwaway harness, `/tmp/qa-fuzz.js`)

```
TOTAL: 41 probes · HELD 34 · BROKEN 7
```

Held (highlights): 121 hostile aim/move combos × 300 ticks (NaN/±Inf/±1e300/1e-300/-0/'999'/null) — 0 crashes, 0 non-finite state, 0 invariant violations; 20k ticks of fire+dash spam with `ax=1e12` — 0 violations, wall clamp never breached; pause-toggle storm 3000 ticks clean; restart-during-upgrade produces clean state (`phase=playing wave=1 tick=0`); pause-during-gameover/win frozen; hostile picks (−1, 0.5, NaN, ±Inf, 99, '1', null) all ignored; reroll can never drive credits negative even when seeded with NaN/±Infinity/−100 (deserializer also rejects non-integer/credits<0, so none of these are reachable from a validated save).

Broken — details in §3/§4.

### 1.4 Save pollution / prototype pollution (task 5, tested independently)

```
8 hostile payloads incl. {"v":1,"__proto__":{"polluted":"p1"},...},
{"v":1,"constructor":{"prototype":{"polluted":"p3"}},...}, nested settings.__proto__,
constructor-inside-volume, v:2, garbage JSON
HELD  safeJsonParse + Save.validate resist __proto__/constructor  [0 pollution events]
HELD  Object.prototype clean after battery
HELD  volume clamped to [0,1], bad types defaulted  [{"volume":1,"shake":true}]
```

`NR.safeJsonParse` (src/01_util.js:75) strips `__proto__`/`constructor`/`prototype` keys at every depth via the JSON reviver, and `Save.validate` (src/12_save.js) only copies whitelisted fields onto a fresh defaults object. Pollution resistance confirmed by execution, not by reading.

### 1.5 Performance benchmark

```
$ node tools/bench.js
empty arena      0.5 µs/tick · 1988842 ticks/s · OK    normal w1-4 0.6 µs/tick · OK
normal w10       1.3 µs/tick · 774835 ticks/s · OK     normal w15  2.0 µs/tick · OK
STRESS 500 enemies + autofire  235.8 µs/tick (4242 ticks/s) — under the 8.33 ms frame budget
STRESS 200 simultaneous kills  1.6 µs/kill
MEMORY 60k ticks: 7.2 → … → 7.5 MB · growth 0.3 MB (bounded)
```

### 1.6 Release-build + static verification

```
dist/index.html: 13 <script> blocks inline, 0 <script src=…> remaining;
rebuilding with bundle.js logic into /tmp reproduces dist/index.html BYTE-IDENTICAL (fresh, not stale).
index.html loads 13 modules in dependency order: 01→07 (core) then 10_input, 11_audio, 12_save, 13_renderer, 14_hud, 15_main.
grep across src/: no require/import/module.exports/fetch/XMLHttpRequest/WebSocket — zero-dependency rule holds.
localStorage touched only via injected storage (src/15_main.js:30, try/catch with no-op stub fallback).
docs/screenshots/: 4 valid PNGs (1280×800, verified by `file`) + gameplay-session.mp4 (valid ISO MP4).
```

---

## 2. ADVERSARIAL CLASSIFICATION

### KEEP (interesting emergent behavior — do not smooth away)

- **K-1 · Wave-1 lethality punishes passivity.** 19.1% of all campaign deaths occur on wave 1 vs only 3.1% on wave 2 (a deliberate-looking U-shape). It is entirely bot-posture-driven: passive 17.4%, random 97.3% — all within ticks 512–1068, across 58 distinct seeds. This matches the menu's own promise ("Do not stop moving"). A player who never dodges *should* die in the first 18 seconds. KEEP.
- **K-2 · Kiter is a discoverable mastery archetype.** Only the threat-blended mover reaches P90 wave 12 and wins at all (7/8). Depth is good; the problem is degree, not existence (see R-1). KEEP the archetype, rebalance the margin.
- **K-3 · The deterministic core is abuse-proof.** 2400 simulated runs, 121 hostile input combos, 20k-tick input spam, pause storms, restart-during-upgrade: zero crashes, zero invariant violations, zero non-finite state. This is the strongest part of the product. KEEP.

### FIX (bug or exploit)

- **F-1 · Human aim input is broken (BLOCKER).** Details in C-1/§4.6. The test suite cannot see it because sim bots emit unit-delta aim while the browser sends absolute mouse coordinates — a sim/browser parity gap that hid a core-loop defect.
- **F-2 · Invariant checker + deserializer accept corrupt states (MAJOR).** Duplicate enemy ids, enemy hp > maxHp, negative bullet dmg, unbounded `spawnT`, non-normalized aim all pass `deserializeGame` **and** `checkInvariants` (evidence §4). Not reachable in the shipped runtime today (serialize is test-only), but it breaks the module's own documented contract and will bite the moment mid-run saves land. Fix checker + deserializer together, add regression tests.
- **F-3 · Unvalidated `?wave=` boot param (MAJOR).** `game/src/15_main.js:18` — `?wave=16`/`?wave=999` boot states the project's own checker flags as violations; `?wave=1e9` boots budget 3,250,000,005 (endless spawn stream). Clamp to `[1, NR.CONFIG.wave.win]`.

### REBALANCE (valid mechanics hurting diversity)

- **R-1 · Kiter dominance.** 7/8 wins (2.1% win rate vs 0.3% for the next best; every other strategy 0). P50 wave 8 vs 6, P90 12 vs 8. Root cause in config: player speed 230 vs fastest enemy 140 (+2%/wave) means a pure out-ranger is never forced into a bad trade; shooters (the only ranged threat) cap fire range at 520 and hold a 200–260 px band the kiter naturally respects. Suggested levers: a chaser that gains speed after 3 s of continuous pursuit, or shooter band widening with wave, or a drift-down on player speed per wave. Target: kiter win share ≤ ~40% of wins, P50 gap vs #2 ≤ 1.5 waves.
- **R-2 · Wave-3 composition spike.** Deaths jump 3.1% → 22.4% from wave 2 → 3 (7.2×), the single largest cliff in the histogram. Also non-monotone composition: wave 2 is 50% shooters (04_waves.js pickType: `n>=2 && r<0.5`) while wave 3+ is only 30% shooters + 20% splitters — the "easy" wave 2 is actually the most shooter-heavy wave in the game. Smoothen: monotone unlock percentages (e.g. shooters 15%→25%→30%, splitters 0/10%/20% across waves 2–4).
- **R-3 · Global win rate 0.40%.** Note only: re-measure after F-1 (human aim) before touching global difficulty — the campaign measures bots, and bots don't use the mouse pipeline.

---

## 3. EXPLOIT ATTEMPTS (what I tried, what held / broke)

| # | Attempt | Result |
|---|---|---|
| 1 | 121 combos of NaN/±Inf/±1e300/1e-300/-0 aim while firing+dashing, 300 ticks each | HELD — no crash, no non-finite state |
| 2 | Finite-but-huge aim `1e300` (magnitude overflow) | HELD with wart — aim silently becomes (0,0), spawns a stationary bullet (n-2) |
| 3 | 20k ticks fire+dash every tick, `ax=1e12` | HELD — 0 violations, wall clamp intact |
| 4 | Reroll spam seeded with credits = NaN / ±Infinity / −100 / 0.5 | HELD — guard refuses unaffordable rerolls; credits never driven negative (tampered values persist but can't be exploited) |
| 5 | Hostile upgrade picks (−1, 0.5, NaN, ±Inf, 99, string, null), picks while playing/gameover | HELD — all ignored, no phase jump |
| 6 | Pause during gameover / win; pause-toggle storm | HELD — terminal phases frozen; state machine consistent |
| 7 | Restart during upgrade phase | HELD — clean reset (tick 0, wave 1, empty arrays) |
| 8 | Tampered deserialize: wrong types (phase/wave/hp/hints/rngA/credits/pity/budget), bad enums, orb value ≤ 0, pierce > 10, enemy id ≥ eid, id −7, hp −5 | HELD — 30/41 payloads rejected with precise errors |
| 9 | Tampered deserialize: **duplicate enemy ids** | **BROKE** — accepted (ids 1,1), checker SILENT; breaks bullet hit-dedup `b.hit.indexOf(e.id)` (src/05_entities.js:200) → one bullet can silently stop damaging a second enemy sharing the id |
| 10 | Tampered deserialize: **bullet `dmg: −100` placed on an enemy** | **BROKE** — accepted, enemy healed 18 → 118 (maxHp 18), checker SILENT (no `hp ≤ maxHp` rule, `dmg` only checked finite, src/07_invariants.js:186) |
| 11 | Tampered deserialize: **non-normalized `aimX: 7`** | **BROKE** — accepted; dash covers **340 px** in one dash window (legit max ≈ 126 px), 2.7× over the dash speed spec |
| 12 | Tampered deserialize: **`spawnT: 1e9`, empty arena** | **BROKE** — accepted; 60 s of play with budget 6 and zero spawns = accepted unwinnable soft-lock |
| 13 | Tampered deserialize: 50k enemies / 20k bullets (all-valid fields) | HELD — accepted correctly, no blow-up (capacity is a balance question, not a crash) |
| 14 | `__proto__`/`constructor` payloads through `safeJsonParse` + `Save.validate` | HELD — zero prototype pollution, Object.prototype clean after battery |
| 15 | Save volume 42 / shake "yes" / v:2 / garbage JSON | HELD — clamped/defaulted/fell back |
| 16 | Browser aim parity probe: player (900,560), mouse (100,100), fire | **BROKE** — bullet velocity **(+368,+368)**, i.e. away from the cursor (C-1) |
| 17 | `?wave=` abuse: 16, 999, 1e9, −5, 'abc' | **BROKE** for 16/999/1e9 — boot into checker-flagged states; −5/'abc' safely fall back to 1 |

---

## 4. CODE FINDINGS (read-only review; file:line relative to `game/`)

- **C-1 · BLOCKER — aim uses absolute mouse position instead of player→cursor direction.** `src/10_input.js:65` sends `ax: st.mouseX, ay: st.mouseY`; `src/05_entities.js:68` normalizes that as a direction. Result: shots travel along `normalize(mousePos)` (a vector from the canvas top-left), which points away from the cursor everywhere outside the bottom-right-ish region — measured velocity (+368,+368) with the cursor up-left of the player. "Mouse — aim" (HUD, src/14_hud.js) is therefore wrong on roughly half the arena; the dash-without-movement direction inherits the same vector. Sim bots are immune (`tests/bots.js` `aimAt` emits unit deltas), which is exactly why the whole suite is green while the human control scheme is broken. Fix: compute `ax = mouseX − player.x, ay = mouseY − player.y` at snapshot time (or subtract player pos before normalizing), then re-run the aim parity probe.
- **C-2 · MAJOR — invariant checker blind spots.** `src/07_invariants.js:33-42`: enemy loop checks `hp <= 0` but not `hp <= maxHp`; no duplicate-id check; no bound on `state.spawnT`; player `aimX/aimY` not required to be unit-length; bullet `dmg` sign unchecked (via deserialize `src/07_invariants.js:186`). Consequences demonstrated in §3 rows 9–12. Fix the checker and the corresponding deserialize validations together; each fix should become a REG entry (per AGENTS.md rule 5).
- **C-3 · MAJOR — unvalidated `?wave=` query param.** `src/15_main.js:18`: `parseInt` result passed straight into `createGame` opts; boot at wave 16/999/1e9 violates `checkInvariants` (wave ∈ [1,15]) and can pin the arena at `maxAlive` forever. `?seed=` is fine (`>>> 0`), `?wave=-5/'abc'` falls back to 1. Clamp to `[1, NR.CONFIG.wave.win]`.
- **C-4 · MINOR — HUD builds offer buttons with `innerHTML` from state strings.** `src/14_hud.js:73`. Name/desc are constants in legit flow and `String()`-coerced on deserialize, and no run-state persistence exists yet, so this is not exploitable today — but it is one refactor away from a stored-XSS sink. Prefer `textContent` nodes.
- **C-5 · MINOR — docs/evidence debt.** `docs/EXECUTION_STATE.md` still shows phases 5–12 as RUNNING/PENDING even though suite/sims/bench are all green now; `docs/BUG_REGRESSION_CATALOG.md` (required by AGENTS.md rule 5 and MASTER_PROMPT §14) does not exist, and GAME_DESIGN/ARCHITECTURE/GAME_INVARIANTS/TEST_REPORT/SECURITY_REPORT/PERFORMANCE_REPORT/AGENT_EXECUTION_REPORT are all missing.
- **C-6 · MINOR — audio voice leak on throttled timers.** `src/11_audio.js:68,90`: `voices--` via `setTimeout`; in background tabs timers are throttled, so `voices` can stay pinned at `MAX_VOICES` and quiet SFX get dropped after returning to the tab. Cosmetic; a time-based window instead of a counter would be robust.
- **C-7 · NIT — dead/vestigial code.** `src/07_invariants.js:200` `restoreArray(s,'enemies', s.enemies.length, null)` compares a length to itself (no-op); `src/03_economy.js:35` `if (levels <= 0)` is unreachable (pool only contains non-maxed upgrades); `src/04_waves.js:92` `if (s.wave > C.win) return` is unreachable (advance() is only reached with wave ≤ win).
- **C-8 · NIT — finite huge aim zeroes the aim vector** (`src/05_entities.js:68` overflow → aim (0,0) → stationary bullet). Clamp `al` from above (e.g. treat `al > 1e9` as absent like the non-finite branch does).
- **C-9 · NIT — kiter logic duplicated with drift.** `src/15_main.js:88-105` vs `tests/bots.js` kiter: the browser autoplay bot dashes under 120 px, the sim kiter never dashes → `?autoplay=1` demos will not reproduce sim statistics. Extract or document.
- **C-10 · NIT — no window `blur` handler in `src/10_input.js`.** Focus lost mid-keypress leaves movement stuck after resume (auto-pause on `visibilitychange` in `src/15_main.js` mitigates the common case).
- **C-11 · NIT — orb pickup uses pre-move distance** (`src/05_entities.js:235`: `d` computed before the orb moves, then compared). One-frame-late pickup, purely cosmetic.
- **C-12 · NIT — wave-2 composition non-monotone** (50% shooters at wave 2 vs 30% at wave 3+, `src/04_waves.js` pickType) — feeds R-2.

Architecture checks (all PASS): renderer reads state and writes only its own fx (`src/13_renderer.js` — no writes to `s`); HUD writes DOM only; core modules (01–07) have zero DOM/browser references; randomness is seeded everywhere gameplay-relevant (renderer particles use `Math.random` but are cosmetic-only); single-namespace classic scripts keep browser + Node parity by design.

Balance red flags in `src/02_config.js`: player speed 230 vs fastest enemy 140 (+2%/wave) → R-1; heal cadence (waves 1/6/11, +25) is negligible next to wave-3 spike (R-2); `rerollBase 25 / step 10` is a functional but shallow sink (kiter ends runs with 300–1100 unspent credits in the battery) — optional tuning, not gating.

---

## 5. RELEASE GATE VERDICT

| Gate | Verdict | Evidence (one line) |
|---|---|---|
| build | **PASS** | bundle.js rebuild of `index.html` + `src/*.js` reproduces `game/dist/index.html` byte-identical; 13/13 modules inlined, 0 external script tags. |
| launch | **PASS** | `index.html` loads all 13 modules in dependency order (01→07 core, 10→15 UI); boot/window-error handlers present (`src/15_main.js`) — static verification (no browser in this environment). |
| core-loop | **FAIL** | Win is reachable for bots (seed 20260420, wave 15), but human aim fires **away from the cursor** (velocity (+368,+368) with cursor up-left; C-1) — the primary control scheme is broken on ~half the arena. |
| invariants | **PASS** | 0 violations across 2400 campaign runs (2000 + 400) + 121-combo hostile fuzz + 20k-tick spam; the checker blind spots (C-2) are only reachable via tampered deserialization, which the shipped runtime does not perform. |
| regressions | **PASS** | REG-001…009 green; determinism suite identical checkpoints; save suite 6/6 — `ALL SUITES PASSED (5 suites, 485 ms)`. |
| performance | **PASS** | 0.5–2.0 µs/tick normal play (budget 8.33 ms), 235.8 µs/tick at 500 enemies, +0.3 MB over 60k ticks (`node tools/bench.js`, Node v24.18.0/arm64). |
| release-build | **PASS** | `game/dist/index.html` 74,563 B, fresh, single file, zero dependencies confirmed by grep (no require/import/fetch in `src/`). |
| evidence & docs (extra gate per MASTER_PROMPT §12/§14) | **FAIL** | Required docs missing: BUG_REGRESSION_CATALOG.md, GAME_DESIGN.md, ARCHITECTURE.md, GAME_INVARIANTS.md, TEST_REPORT.md, SECURITY_REPORT.md, PERFORMANCE_REPORT.md, AGENT_EXECUTION_REPORT.md; EXECUTION_STATE.md stale at phase 5 (C-5). |

---

## 6. SUMMARY — what I would fix before shipping

Findings: **1 BLOCKER · 2 MAJOR · 3 MINOR · 6 NIT**. Gates: 5 PASS, 2 FAIL (core-loop, evidence-docs). The engine core is genuinely solid — determinism, invariants, economy guardrails and performance all held under everything I threw at them. What blocks ship:

1. **C-1 (BLOCKER): fix the aim vector.** One-line-class fix (subtract player position before normalizing, in input snapshot or `updatePlayer`), then add a regression test that drives the browser input path (absolute coords) through `updatePlayer` — the existing suite passes only because bots feed pre-normalized deltas.
2. **C-2 (MAJOR): harden the invariant checker + deserializer together** — duplicate enemy ids, `enemy.hp <= maxHp`, bullet `dmg >= 0`, bound `spawnT`, unit-length aim — each with a REG test; the negative-dmg heal (18 → 118) and duplicate-id hit-dedup break are demonstrated state corruptions waiting for the first mid-run save feature.
3. **C-3 (MAJOR): clamp `?wave=` to [1,15]** so the QA param can't boot checker-violating states.
4. **C-5 (MINOR): close the evidence debt** — refresh `docs/EXECUTION_STATE.md`, create `BUG_REGRESSION_CATALOG.md` and the remaining §14 documents; today the paper trail understates a green build.
5. **Rebalance after re-measuring with fixed aim (R-1, R-2):** cap kiter dominance (7/8 wins) and smooth the 3.1%→22.4% wave-3 death cliff (plus the non-monotone shooter composition at wave 2).
