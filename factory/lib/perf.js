'use strict';
// factory/lib/perf.js — game-independent performance framework (simulation side).
// Rendering/GPU metrics are measured separately in a real browser and are NOT claimed here.
const { stats } = require('./report');

function runScenario(adapter, sc) {
  const NR = adapter.loadCore();
  const game = adapter.createGame(sc.seed || 11, sc.opts);
  const s = game.state;
  if (sc.god && adapter.makeInvincible) adapter.makeInvincible(s);
  const bot = { rng: adapter.makeRng((sc.seed || 11) ^ 0xabcdef) };
  const budgets = [];
  let peakEntities = 0, peakBullets = 0;
  const measure = typeof process !== 'undefined' && process.hrtime.bigint;
  const t0 = measure ? process.hrtime.bigint() : 0;
  const memSamples = sc.memory ? [Math.round(process.memoryUsage().heapUsed / 1048576 * 10) / 10] : null;
  for (let t = 0; t < sc.ticks; t++) {
    const inp = sc.input || adapter.navigate(s, { mode: 'seek', target: null }, bot.rng);
    const a = measure ? process.hrtime.bigint() : 0;
    game.update(inp);
    game.drainEvents();
    if (measure) budgets.push(Number(process.hrtime.bigint() - a) / 1000); // µs
    if (sc.god && s.player.hp < 1e5) adapter.makeInvincible(s);
    const o = adapter.observe(s);
    if (o.threats.length > peakEntities) peakEntities = o.threats.length;
    if (s.bullets && s.bullets.length > peakBullets) peakBullets = s.bullets.length;
    if (sc.stress && sc.stress.enemies && t % 60 === 0 && o.threats.length < sc.stress.enemies) {
      adapter.spawnMany && adapter.spawnMany(s, Math.min(20, sc.stress.enemies - o.threats.length));
    }
    if (memSamples && t % 10000 === 0) memSamples.push(Math.round(process.memoryUsage().heapUsed / 1048576 * 10) / 10);
  }
  const dur = stats(budgets);
  if (memSamples) memSamples.push(Math.round(process.memoryUsage().heapUsed / 1048576 * 10) / 10);
  const memGrowth = memSamples ? memSamples[memSamples.length - 1] - memSamples[0] : null;
  return {
    name: sc.name, ticks: sc.ticks,
    tickUs: { p50: +dur.p50.toFixed(1), p95: +dur.p95.toFixed(1), p99: +dur.p99.toFixed(1),
      mean: +dur.mean.toFixed(1), max: +dur.max.toFixed(1) },
    budgetMsPerTick: adapter.perf ? adapter.perf.budgetMsPerTick : 8.33,
    withinBudget: (dur.p99 / 1000) <= (adapter.perf ? adapter.perf.budgetMsPerTick : 8.33),
    ticksPerSec: Math.round(sc.ticks / (Number(process.hrtime.bigint() - t0) / 1e9)),
    peakEntities, peakBullets,
    memory: memSamples ? { samplesMB: memSamples, growthMB: +memGrowth.toFixed(1) } : null
  };
}

function runAll(adapter, filter) {
  const results = (adapter.perf ? adapter.perf.scenarios : [{ name: 'baseline', seed: 11, ticks: 20000 }])
    .filter(sc => !filter || sc.name.indexOf(filter) >= 0)
    .map(sc => runScenario(adapter, sc));
  return { projectId: adapter.id, generatedAt: new Date().toISOString(),
    node: process.version, arch: process.arch, note: 'Simulation metrics only. Rendering FPS/GPU measured separately in a real browser; not claimed here.',
    scenarios: results };
}

module.exports = { runAll, runScenario };
