# Autonomous AI Game Factory v2.0 — factory/

A reusable, game-agnostic development & QA pipeline. The Commander (an LLM session or human)
drives it; everything below is **executable, deterministic tooling** — never a plan on paper.

## Directory

```
factory/
  lib/    harness.js (module loader) · bots.js (10 archetypes + metrics) · report.js (stats/CI)
          balance.js (analysis + flags) · experiments.js (1-group-at-a-time patches)
          png.js (zero-dep PNG decode + tolerance diff) · perf.js · security.js
  bin/    gameplay.js · balance.js · perf.js · security.js · visualqa.js · gates.js · defect.js
template/ game scaffold conventions (index.html + src/NN_*.js ordering, tests wiring)
```

## The adapter contract (the only game-specific glue)

Each game project lives in `games/<id>/` and provides `factory.adapter.js`:

```js
module.exports = {
  id, loadCore() -> NR namespace,                 // via factory/lib/harness, ordered modules
  createGame(seed, opts) -> { state, update(input), drainEvents() },
  makeRng, makeInvincible(state),                 // sim/QA conveniences (may be no-ops)
  observe(state) -> { phase, outcome:'win'|'lose'|null, player{x,y,hp,maxHp},
                      threats[{x,y,type,distance}], pickups[{x,y,value}],
                      objective{x,y}|null, progressLabel },
  navigate(state, intent, rng) -> input,          // intent {mode:'seek'|'flee'|'hold'|'goto'|'collect', target, keepDist}
  eventMap(ev) -> {kind, amount, id}|null,        // damageDealt|damageTaken|resource|kill|upgrade
  deathCause(state), checkInvariants(state), findNonFinite(state),
  applyConfigPatch(patch) -> restore(),           // experiment isolation (deep merge + undo)
  saveContract?, spawnMany?, economyProbes?,      // security-suite hooks (optional)
  perf: { budgetMsPerTick, scenarios },           // perf framework config (optional)
  inputFields?, viewports?                        // hint data for fuzz/visual QA
}
```

Design invariant: **archetypes emit intents, adapters synthesize controls** — so the same ten
archetypes work for twin-stick, platformer, or puzzle games, and the framework never reaches
into game internals. Evidence files land in `docs/fv2/<id>/`.

## Agent roles (runtime: T3 delegate_task, GLM — see docs/AGENT_ROLES.md)

Roles are encoded as **delegation briefs with file-ownership boundaries**. The deterministic
heavy lifting (sims, fuzzing, diffs, gates) never uses LLM agents; agents do design, review,
and diagnosis. The Independent Reviewer brief explicitly grants veto power over a phase and
must re-execute evidence itself.

## Self-healing loop

`factory/bin/defect.js` records a defect with a deterministic repro, tracks fix attempts
(max 3 → status FUTILE, escalate), and only marks VERIFIED-FIXED when the repro passes **and**
the project's full suite passes. Rollback point = git commit before the fix.

## Quality gates

`factory/bin/gates.js` evaluates G1–G9 from evidence files declared in
`games/<id>/factory.gates.json`. Mandatory gates block release (exit 1). See
docs/QUALITY_GATES.md for the gate matrix and the negative test proving blocking works.
