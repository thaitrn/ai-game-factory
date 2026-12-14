# Neon Rift — SECURITY REPORT

Scope: client-side browser game, no server, no network calls, no user data beyond local
settings/scores. Threat model: hostile game inputs, tampered localStorage, malicious query
params, DOM injection via state strings.

## Verified protections (all executed, not just reviewed)

1. **Prototype pollution**: `NR.safeJsonParse` reviver strips `__proto__`/`constructor`/
   `prototype` keys at every depth; `Save.validate` copies only whitelisted fields onto a
   fresh defaults object. Independent QA battery of 8 hostile payloads (incl. nested
   `constructor.prototype`): **0 pollution events**, `Object.prototype` verified clean after.
2. **localStorage**: wrapped in try/catch; corrupted JSON / wrong version / wrong types fall
   back to validated defaults; volume clamped to [0,1]; storage failure (quota) returns false
   without crashing. Storage instance injected → no direct global coupling.
3. **DOM injection**: offer cards, HUD, banners built with `createElement` + `textContent`
   (QA C-4 fixed). No `innerHTML` on any state-derived string remains. Enemy/offer names are
   constants; deserialized strings are coerced via `String()`.
4. **Query params**: `?seed` coerced `>>> 0`; `?wave` clamped to `[1, 15]` (QA C-3 fixed,
   REG-013); unknown params ignored. `?debug=1` gates the only global handle (`NR_DEBUG`) —
   not present in normal play.
5. **Input hardening**: non-finite and |v| > 1e9 aim vectors treated as absent; dash/fire
   spam, pause storms, hostile picks (NaN/±Inf/out-of-range/string/null), reroll with NaN/
   ±Inf/−100 credits: no crash, no state escape, credits never negative (REG-001/004/007 +
   QA 121-combo battery, 20k-tick spam).
6. **Deserialization contract**: explicit per-field whitelists with finite/range/enum/
   unit-vector checks + a final full `checkInvariants` pass; duplicate ids, hp>maxHp, dmg≤0,
   spawnT out of range all rejected (REG-011/012/014). Tampered-payload acceptance dropped
   from 7/41 to 0/41 in the QA re-run after hardening.
7. **No network**: grep-verified — no `require`/`import`/`fetch`/`XMLHttpRequest`/`WebSocket`
   anywhere in `src/`. Zero external code, zero telemetry, zero dependencies.

## Residual risks / accepted limitations

- The bundled `dist/index.html` is a single file; anyone can modify their local copy. That is
  inherent to client-side games (equivalent to a cheat engine); server-authoritative play is
  out of scope by design.
- `NR_DEBUG` exposes game state when `?debug=1` is set — a QA feature, not present in normal
  play; harmless (local single-player).
- No CSP headers (static file; deployment host would supply them).
