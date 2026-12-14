# FACTORY V2 TEST REPORT

All claims re-executed on branch `factory-v2`; independent reviewer re-executed them again
(verdict: **ACCEPTED**, both games). Classification labels per master prompt §15.

## 1. Baseline preservation

| Requirement | Status | Evidence |
|---|---|---|
| Neon Rift 1.0.0 untouched | IMPLEMENTED + TESTED | `release/neon-rift-1.0.0.zip` unmodified; `game/dist/index.html` sha1 `ef684f55…` identical to shipped; reviewer confirmed |
| Neon Rift suite green on factory-v2 | TESTED & PASSED | `ALL SUITES PASSED (5 suites)` — re-run by Commander AND independent reviewer |

## 2. Factory components execute

| Component | Status | Evidence |
|---|---|---|
| harness / report / bots / balance / experiments / png / perf / security libs | TESTED & PASSED | every CLI below imports and runs them |
| gameplay CLI | TESTED & PASSED | Neon Rift 200-run + 20-run batches, 0 violations; Keystone 20-run, 0 violations |
| balance CLI | TESTED & PASSED | flags derived from data; disclosure enforced (G5) |
| perf CLI | TESTED & PASSED | both games within 8.33 ms budget; memory profiles |
| security CLI | TESTED & PASSED | Neon Rift 111/111; Keystone 45/45 (reviewer re-ran: 41/41) |
| visualqa CLI | TESTED & PASSED | real 1280×800 browser PNGs decoded; same-seed stability 0.58%, baseline drift 3.43% < 5% |
| gates CLI | TESTED & PASSED | G1–G9 evaluated from evidence; blocking proven (negative test) |
| defect CLI | IMPLEMENTED + TESTED | new/verify/list with retry limit; negative acceptance used it indirectly |

## 3. Gameplay testing works on actual games — TESTED & PASSED

- Neon Rift: 200-run batch, 10 archetypes, archetype-differentiated metrics.
- Keystone: BFS navigator collects **3/3 keys on 3/3 seeds, 0 deaths**; game runs in a real
  browser with live keyboard input (interactive play evidence:
  [fv2/keystone/screenshots/04-human-play-jump-move.png](fv2/keystone/screenshots/04-human-play-jump-move.png) —
  HUD live, death-on-spike verified visually).
- **Full WIN-by-automated-navigator: NOT TESTED** (both games) — knife-edge sub-pixel
  takeoffs; completability is guaranteed mathematically by reachable-by-construction
  (100/100 honest-graph proofs) and gameplay feel by the human/Commander playtest. Disclosed.

## 4. Performance reproducible — TESTED & PASSED

Both games within the 8.33 ms budget (Keystone p99 2.3–3.2 µs; Neon Rift ≤ 59.3 µs at 500
entities). Reproducible: same command, same JSON shape, re-run by the reviewer.
Rendering/GPU: **N/A — unmeasured** (disclosed, no fabrication).

## 5. Visual QA captures real evidence — TESTED & PASSED

Zero-dep PNG decode of real browser captures; Keystone same-seed replay drift 0.58%
(STABLE), Neon Rift shipped-menu drift 3.43% (PASS); cross-seed control capture archived.

## 6. Independent QA can reject — TESTED & PASSED (veto semantics)

- Gates G8 blocks on REJECTED/missing verdict (code + negative evidence-tampering run).
- Independent reviewer **re-executed** suite/tests/gameplay/security/perf and the negative
  acceptance personally; verdict **ACCEPTED** with 5 recorded accepted risks
  ([fv2/neon-rift/review.json](fv2/neon-rift/review.json),
  [fv2/keystone/review.json](fv2/keystone/review.json)).

## 7. Second game through the factory — TESTED & PASSED (with disclosures)

Keystone (2D precision platformer, 5 levels, 3 lives): generated via factory scaffolding,
reachable-by-construction 100/100 seeds, navigator keys 3/3, security 45/45, perf within
budget, visual evidence, release package, engineering docs. Prototype step (Vault) precedes
it in `prototypes-v2/`. **Full human completion of all 5 levels: NOT TESTED** (disclosed).

## 8. Release gates block a deliberately failing test — TESTED & PASSED

[Negative acceptance](fv2/negative-acceptance/NEGATIVE_ACCEPTANCE.md): deliberate defect
(gameover transition removed) → suite FAIL exit 1; tampered evidence → G3 FAIL →
**RELEASE BLOCKED**; reverted → green. Independently re-proven by the reviewer.

## 9. Release packages reproducible — TESTED & PASSED

Keystone `bundle.js` twice → identical sha1 `5780ea85…`; Neon Rift dist hash unchanged
`ef684f55…`. Packages: `release/factory-v2/keystone-1.0.0.zip`;
`release/neon-rift-1.0.0.zip` preserved untouched.

## 10. Known limitations (disclosed, none hidden)

1. Full WIN-by-automated-navigator: NOT TESTED (see §3).
2. Full human completion of Keystone: NOT TESTED (interactive play verified; long-run play
   not performed).
3. Rendering frame-time distributions / GPU metrics: N/A on this stack.
4. Single-machine hardware coverage.
5. Neon Rift kiter bot dominance: open REBALANCE item (balance engine quantified it;
   shipped game intentionally not tuned on this branch).
