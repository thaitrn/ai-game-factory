# FACTORY V2 BASELINE — 2026-12-14 (Phase 0)

Branch: `factory-v2` (created from `main` @ `2afa494`). Neon Rift 1.0.0 release artifacts
(`release/neon-rift-1.0.0.zip`, `game/dist/index.html`) are frozen on this branch — the
factory lives in new top-level directories (`factory/`, `games/`) and never modifies `game/`.

## Baseline test results (executed on factory-v2 before any changes)

```
$ node game/tests/run.js
ALL SUITES PASSED (5 suites, 724 ms total)
  determinism (4) · invariants (3) · bots (4) · save (6) · regression (15) = 32 checks
```

## Baseline build & bundle

- `node game/tools/bundle.js` → `game/dist/index.html` (76 KB), byte-reproducible
  (sha1 `ef684f55…` identical across two consecutive builds — recorded in the v1 final run).
- No build step required for dev (classic scripts, zero dependencies).

## Baseline performance (Node v24.18.0, arm64, 8 CPUs)

```
$ node game/tools/bench.js
empty arena            0.4 µs/tick · 2.81M ticks/s
normal play w1–4/w10/w15: 0.5–1.0 µs/tick (492k–1.9M ticks/s)
STRESS 500 enemies     234.2 µs/tick (4270 ticks/s) — 35× under the 8.33 ms frame budget
STRESS 200 kills       2.3 µs/kill
MEMORY 60k ticks       +0.4 MB (bounded)
```

## Existing capabilities (what the v1 factory already had)

| Capability | Status at baseline |
|---|---|
| Deterministic core pattern (seeded PRNG, fixed timestep, hash) | present, proven |
| Test harness (Node vm loader) | present but Neon Rift-coupled (hard-coded module list) |
| Bot strategies + metrics | 6 archetypes, minimal metrics (win/wave/score/credits) |
| Chaos simulation CLI | present (`tools/simulate.js`), Neon Rift-coupled |
| Benchmarks | present (`tools/bench.js`), Neon Rift-coupled |
| Balance analysis | none (raw histograms only) |
| Visual QA (screenshot diff) | none (manual screenshots only) |
| Security fuzz suite as a reusable runner | partially (probes embedded in tests/QA agent scripts) |
| Release gates | none (checklist prose only) |
| Self-healing defect loop | process-only, no tooling |
| Second-game support | none |

## Missing capabilities → v2 work plan

1. Game-agnostic adapter contract + harness (decouple from Neon Rift).
2. 10 player archetypes + metrics extraction (damage dealt/received, movement coverage,
   resource efficiency, upgrade picks, death causes) + adaptive bot.
3. Balance analysis engine (dominant strategies, spikes, OP/UP upgrades, economy curves,
   statistical confidence) + one-variable-at-a-time experiment runner.
4. Visual QA: PNG decode (zero-dep, zlib) + tolerance diff with changed-region report.
5. Performance framework: percentile tick durations, memory, stress scenarios, per-game budgets.
6. Security/exploit suite as a reusable runner (input battery, save tamper, phase abuse,
   economy probes, resource exhaustion).
7. Self-healing defect CLI (repro → fix → verify, retry limits, evidence records).
8. Configurable release gates G1–G9 with blocking semantics + negative tests.
9. Second game built through the pipeline (2D platformer — materially different genre).

## Technical debt / risks carried from v1

- `game/tests/bots.js` metrics are thin (no damage/movement/economy attribution).
- Browser-side rendering perf is not measurable from Node (labeled N/A, unchanged).
- Kiter bot dominance in Neon Rift remains open (documented REBALANCE item — the v2 balance
  engine will re-derive it from data, but v2 does **not** tune shipped Neon Rift on this branch).
- Agent orchestration is human/LLM-commander-driven; role briefs will be codified in
  `docs/AGENT_ROLES.md` with file-ownership boundaries.
