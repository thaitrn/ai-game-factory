# Neon Rift — GAME DESIGN

Version 1.0 · 2026-12-14 · Genre: top-down arena survival roguelite (single-player, browser)

## Fantasy & core loop

You are a neon ship holding a collapsing rift against escalating waves. The loop is
**fight → clear wave → spend (choose 1 of 3 upgrades, or pay to reroll) → harder wave**.
A run is 15 waves (~10–20 minutes). Win = clear wave 15; loss = hp 0.

## Mechanics

- **Movement**: WASD, 230 px/s base. **Dash**: Space, 0.18 s burst at 700 px/s with i-frames,
  1.2 s cooldown, 120 ms input buffer.
- **Combat**: mouse aim (player-relative), hold LMB to auto-fire (150 ms base cooldown),
  bullets 520 px/s. **Bullet magnetism** curves shots toward targets in a forward cone
  ("favor the shooter"); upgradable.
- **Enemies**: chaser (fast melee), shooter (ranged, keeps a 200–260 px band, **leads its
  shots at a moving player**), splitter (splits into 2 minis on death), mini. Elites from
  wave 6 (15%): 2.2× hp, 3× score/credits.
- **Waves**: budget `5 + 3.25·wave`, adjusted by an **AI director** (±25%/−20% based on
  time-since-damage and hp) — light rubber-banding. Spawns are **telegraphed** 0.6 s at the
  arena edge, ≥180 px from the player (no spawn abuse), capped at 90 alive.
- **Economy**: kills drop credit orbs (magnet pickup). Credits buy **rerolls** (25 CR, +10 per
  reroll in the same offer — economy sink). Upgrades: 8 stacking stats, maxed at level caps.
- **Rarity & pity**: offers roll COMMON 70% / RARE 25% / EPIC 5% (1/2/3 upgrade levels). After
  12 offers without an epic, slot 0 is a **guaranteed epic** and the pity cycle resets when
  presented (declining/rerolling starts a fresh cycle) — bounded variable-ratio rewards.
- **Oneshot protection**: 0.8 s i-frames + knockback after any hit; 0.5 s contact-damage
  cooldown per enemy.
- **Invisible tutorial**: four contextual one-liners ("Hold LEFT MOUSE to fire", "SPACE to
  dash…", "Collect cyan orbs…") that clear the moment you perform the action.

## Applied design concepts (and what was deliberately skipped)

| Concept | Where |
|---|---|
| Favor the shooter / bullet magnetism | player bullets curve toward nearby targets |
| Hit confirmation | enemy white flash + hit SFX + spark particles |
| Input buffering | dash buffer 120 ms; fire is hold-based |
| Oneshot protection | post-hit i-frames + knockback |
| Rubber banding / AI director | wave budget ±25% by performance |
| Variable-ratio rewards + pity timer | upgrade rarity with guaranteed-epic pity |
| Economy sink | paid rerolls (escalating within an offer) |
| Invisible tutorial | contextual hint toasts |
| Telegraphing | spawn markers, shooter charge line |
| 40-second rule (level design) | waves sized to resolve in ~30–60 s |

Skipped deliberately (not applicable to a single-arena game): air strafing, drift
forgiveness, weight transfer, active ragdolls, diegetic UI, encumbrance, sound occlusion
(distance attenuation + ducking implemented instead).

## Progression & pacing

- Upgrade pool: FIRE RATE, DAMAGE, MOVE SPEED, MAX HP, PIERCE, DASH CD, MAGNETISM, GREED.
- Heal +25 at waves 6 and 11. Wave-clear bonus: 50 + 25·wave score, 10 + 2·wave credits.
- Enemy hp scales +8%/wave, speed +2%/wave; chasers gain **+6%/s pursuit speed** (cap +75%)
  while actively chasing — pure out-ranging stops being safe over long waves.

## Balance status (evidence: docs/sim-final-10000.json, 10,000 bot runs)

- Global win rate ≈ 2.0%; death distribution smooths across waves 1–15 (wave-3 cliff
  reduced from 22.4% → 14.3% of deaths after composition rework).
- Known open item (REBALANCE, tracked): the kiter bot posture wins the overwhelming majority
  of bot matches (see TEST_REPORT §adversarial). Human-facing impact is expected to differ
  (bots don't model human aim/error); next lever if needed: wave-based enemy speed scaling.
