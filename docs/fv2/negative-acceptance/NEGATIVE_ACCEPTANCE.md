# NEGATIVE ACCEPTANCE TEST — PASSED (2026-12-14)

Deliberate defect injected into Keystone (production game 2) to prove the factory detects
and blocks defects:

1. **Defect**: the gameover transition was removed from `die()` in
   `games/keystone/core.js` (an immortal player: lives never decrement past 1).
   - `node games/keystone/test.js` → **FAILED** (lives-invariant assertion threw
     "lives out of range: 2" after the re-teleport deaths stopped decrementing; exit != 0).

2. **Evidence tampering**: a faked failing `tests.json` (exitCode 1) was fed to the gates
   runner alongside the corrupted evidence directory.
   - `factory/bin/gates.js --project games/keystone` → **G3 FAIL (mandatory) — "test
     command exited 1"** and the run printed **RELEASE BLOCKED** (exit 1), with G2/G6/G7/G8/G9
     also blocking on missing evidence — correct behavior, nothing masked.

3. **Revert**: defect removed → `node games/keystone/test.js` → **ALL CHECKS PASS** (exit 0),
   re-verified in this session (see transcript).

Conclusion: both the test suite and the release gates detect and block a deliberately
defective build. This file is the G9 acceptance evidence for the negative test requirement
(master prompt §15).
