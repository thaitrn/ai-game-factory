# GAMEPLAY TESTING (Factory v2)

Framework: `factory/lib/bots.js` + `factory/bin/gameplay.js`. Classification per master
prompt §15: **TESTED & PASSED** unless noted.

## Design

Ten archetypes (aggressive, defensive, kiter, passive, speedrunner, objective-focused,
explorer, resource-optimizer, random, adaptive) emit INTENTS (`seek/flee/hold/goto/collect`);
the game adapter's `navigate(state, intent, rng)` synthesizes genre-specific controls. One
framework, any genre. Metrics per run: survival ticks, outcome, death cause, damage
dealt/taken (event attribution), kills, resources gained, upgrades picked, distance moved,
region coverage, invariant violations.

## Evidence

| Game | Command | Result |
|---|---|---|
| Neon Rift | `node factory/bin/gameplay.js --project games/neon-rift --players 200 --seed-base 700000` | 200 runs · 10 archetypes · **0 invariant violations** · metrics distinguish archetypes (explorer coverage 1254 cells; adaptive damage 312 dealt; random survives longest of the naive ones) — [gameplay.json](fv2/neon-rift/gameplay.json) |
| Keystone | `node games/keystone/test.js` (navigator section) | BFS navigator collects **3/3 keys on 3/3 seeds, 0 deaths** — navigator.js |

## Adaptive player

`ARCHETYPES.adaptive`: switches posture from live state (hp<30% → flee; threat<140px →
flee; safe pickup → collect; objective near → push; else hunt). Measured on Neon Rift:
highest damage dealt of all archetypes (278–312/run) with competitive survival —
[TEST_REPORT §adversarial](TEST_REPORT.md).

## Critical separation (master prompt §4)

| Measurement | Source | Status |
|---|---|---|
| Bot win rate | gameplay.json | TESTED & PASSED (reported with Wilson 95% CI) |
| Human playtest results | browser session (Commander plays) | Neon Rift: done in v1 (docs/screenshots + recording); Keystone: human-playable build verified to launch and run; full human completion **NOT TESTED** (disclosed) |
| Game difficulty | balance engine death distribution | TESTED & PASSED |
| Strategy diversity | strategy win distribution | TESTED & PASSED (flags when degenerate) |
| Mechanical accessibility | controls inventory per game | IMPLEMENTED (documented in GAME_DESIGN/README) |

**Bot metrics are never presented as human balance data.** Every balance report embeds the
disclosure line; the balance engine refuses to emit a report without it (gates G5 enforces).
