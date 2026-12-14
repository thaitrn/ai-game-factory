# SECURITY TESTING (Factory v2)

`factory/lib/security.js` + `factory/bin/security.js`. Classification: **TESTED & PASSED**
on both games.

## Batteries (run per game, all executed)

| Battery | Probes | What it proves |
|---|---|---|
| Hostile inputs | 9 hostile values × every input field × 200 ticks, fresh game each | no crash, no NaN/Inf propagation, invariants hold |
| Save tamper | `__proto__`/`constructor.prototype` pollution, wrong version, type garbage, `1e400`, null settings | prototype clean, whitelist enforced, volume clamped |
| Phase abuse | pause storms, restart storms, pick/reroll storms (1200 ticks) | state machine survives; terminal phases frozen |
| Resource exhaustion | 5000 entities + 300 ticks | no blow-up, state stays finite |
| Economy probes | adapter-specific mutators | credits/rewards cannot be driven negative/duplicated |

## Results

- Neon Rift: **111/111 probes held** — [fv2/neon-rift/security.json](fv2/neon-rift/security.json)
  (99 hostile-input combos + 8 save payloads + 3 phase storms + exhaustion).
- Keystone: **45/45 probes held** — [fv2/keystone/security.json](fv2/keystone/security.json).

## Scope statement (in every report, and in the gate)

Client-side integrity only. A static browser game cannot prevent local modification; no
anti-cheat, no server authority, no secure-multiplayer claims. Corruption resistance and
graceful degradation are the guarantees — and they hold.
