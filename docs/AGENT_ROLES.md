# AGENT ROLES — Factory v2

Runtime: T3 Code `delegate_task` (GLM). Every role is a **delegation brief** with strict
file-ownership boundaries; deterministic work is always done by scripts, never agents.

## Delegation protocol (Commander duties)

1. One brief per task: goal, exact directory, constraints (zero-dep, deterministic,
   no-git), verification command, structured report block (FILES/SUMMARY/TEST_OUTPUT/
   COMPLEXITY/CONTROLS/LIMITATIONS).
2. Output-economy instructions in every brief (write files via tools, never echo code).
3. Never trust reports: the Commander re-runs each agent's verification commands personally
   and archives outputs before accepting.
4. Agent failures: infrastructure (429 rate limit, output-token limit) → relaunch with
   staggered concurrency / output-economy briefs. Task failures → the Commander completes or
   replaces; never silent.
5. Concurrent agents never share files; commits are Commander-only.

## Roles

| Role | Uses | Owns | Veto/duty |
|---|---|---|---|
| Game Architect | design briefs, feasibility notes | design docs in game dir | defines module/contract boundaries before implementation |
| Game Designer | prototype briefs (2–5 candidates) | `prototypes*/` | proposes rubric scoring; Commander executes evaluation |
| Gameplay Engineer | production implementation | `games/<id>/src/` | must keep suite green; no unrelated refactors |
| World & Content Engineer | level/content generation code | content modules | reachability guarantees are mandatory (BFS/flood-fill tests) |
| UX & Audio Engineer | renderer/HUD/audio layers | browser files | HUD must expose every mechanic implemented |
| Simulation & Balance Engineer | `factory/lib/bots.js`, `factory/bin/balance.js` | `docs/fv2/<id>/` evidence | runs experiments; recommendations only — never tunes a shipped game without a decision record |
| QA & Chaos Engineer | `factory/lib/security.js`, gameplay/sim CLIs | `docs/fv2/<id>/security.json` | opens defects via `factory/bin/defect.js`; does not fix |
| Performance Engineer | `factory/lib/perf.js` | `docs/fv2/<id>/perf.json` | labels unmeasurable metrics (GPU) as N/A — never invented |
| Independent Reviewer | fresh `delegate_task` review brief | `docs/fv2/<id>/review.json` | **explicit veto**: verdict REJECTED blocks the release gate (G8); must re-execute evidence itself, never trust claims |

## Veto flow (Independent Reviewer)

1. Commander asks for review **after** all G1–G7 evidence exists.
2. Reviewer re-runs: suite, gameplay sampler, security, perf; inspects code read-only.
3. Verdict ACCEPTED (with accepted-risk list) or REJECTED (with reasons file `review.json`).
4. REJECTED → G8 fails → gates block → Commander remediates → new review delegate.
