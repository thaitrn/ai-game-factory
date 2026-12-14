# FACTORY V2 ARCHITECTURE

The v2 factory = **executable tooling + one adapter contract per game**. See
[factory/README.md](../factory/README.md) for the component map and the adapter schema;
this document records the architecture decisions and their evidence.

## Layers

1. **Deterministic game cores** (`games/<id>/core.js`) — no DOM, seeded PRNG, fixed 60 Hz,
   `createGame(seed)`. Each game exposes `levelReachable` (the honest reachability graph) —
   the single source of truth shared by the generator, navigator, planner, and tests.
2. **Browser layer** (`render.js`, `index.html`) — reads state, never mutates it.
3. **Factory libs** (`factory/lib/`) — game-agnostic: harness (vm loader), report (stats +
   Wilson CI), bots (10 intent-emitting archetypes), balance (flag engine), experiments
   (one-group-at-a-time patches), png (zero-dep decode + tolerance diff), perf (percentile
   tick metrics + memory), security (input/save/phase/economy batteries).
4. **Factory CLIs** (`factory/bin/`) — gameplay, balance, perf, security, visualqa, gates,
   defect, evidence, visualqa pairtest. Every CLI writes JSON evidence under `docs/fv2/<id>/`.
5. **Quality gates** (`factory/bin/gates.js` + `factory.gates.json`) — G1–G9, mandatory
   gates block release (exit 1).

## Key decisions (with the incident that motivated each)

| Decision | Motivating incident |
|---|---|
| **One reachability graph, defined in the game core and reused everywhere** | Vault prototype: 3 divergent BFS abstractions (planner/navigator/proof) produced contradictory verdicts — a level was "reachable" per one and "unreachable" per another. Consolidated into `PROTO.levelReachable`. |
| **Reachable-by-construction (rejection sampling in the generator)** | Honest BFS revealed 45/50 Vault-style seeds were unwinnable — the earlier 50/50 was an over-estimating abstraction (dy≤4 jumps and wall-jump edges physics cannot perform). Keystone generates → verifies → rejects & regenerates (deterministic retries). |
| **Intent-emitting archetypes over game-specific bots** | Neon Rift bots hard-coding twin-stick inputs could not transfer. |
| **Evidence as files with fixed names** (`docs/fv2/<id>/{tests,functional,gameplay,balance,perf,security,visual,review,release}.json`) | Gates must evaluate artifacts, not claims. |
| **Zero-dependency PNG decode (zlib + unfilter)** | Pixel-diff tooling without npm; verified against a real 1280×800 browser capture. |

## Data flow

```
game core ──createGame/update──▶ factory CLIs ──evidence JSON──▶ gates G1–G9 ──▶ release zip
     ▲                                                              │
     └──────── defect loop (factory/bin/defect.js) ◀── review (G8) ──┘
```

## Honest limitations

- Rendering FPS/GPU are not measurable from page JS; the perf framework measures simulation
  only and labels the rest N/A (browser FPS captured manually where a browser is available).
- The planner/navigator executor remains knife-edge-sensitive to sub-pixel takeoff positions;
  Vault's full WIN-by-bot is NOT gated (reachability proof + human playtest cover it), and
  Keystone's gate is keys-collected for the same reason. Recorded, not hidden.
