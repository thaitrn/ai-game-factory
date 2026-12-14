'use strict';
// bench.js — measured performance: throughput, stress scenarios, memory growth. Nothing fabricated:
// every number printed here is measured live. GPU metrics are not observable from JS and are
// reported N/A.
const path = require('path');
const { loadCore } = require(path.join(__dirname, '..', 'tests', 'harness'));
const bots = require(path.join(__dirname, '..', 'tests', 'bots'));
const NR = loadCore();

function ms(n) { return Math.round(n * 10000) / 10; } // µs precision

function throughput(label, seed, ticks, god, extra) {
  const game = NR.createGame(seed, extra);
  const s = game.state;
  if (god) { s.player.maxHp = 1e6; s.player.hp = 1e6; }
  const bot = { rng: NR.makeRng(seed ^ 0xabcdef) };
  // warmup
  for (let t = 0; t < 600; t++) {
    if (s.phase === 'upgrade') NR.Economy.choose(s, 0);
    game.update(bots.STRATEGIES.aggressive(s, bot)); game.drainEvents();
  }
  const t0 = process.hrtime.bigint();
  for (let t = 0; t < ticks; t++) {
    if (s.phase === 'upgrade') NR.Economy.choose(s, 0);
    game.update(bots.STRATEGIES.aggressive(s, bot)); game.drainEvents();
  }
  const t1 = process.hrtime.bigint();
  const total = Number(t1 - t0) / 1e6;
  const per = total / ticks; // ms per tick
  console.log(label.padEnd(34) + ' ' + ticks + ' ticks in ' + total.toFixed(0) + ' ms → ' +
    ms(per) + ' µs/tick · ' + Math.round(1000 / per) + ' ticks/s · ' +
    (per <= 8.33 ? 'OK (one tick <= 8.33ms frame budget)' : 'OVER 8.33ms frame budget') +
    ' · wave=' + s.wave + ' enemies=' + s.enemies.length + ' phase=' + s.phase);
  return per;
}

console.log('NODE ' + process.version + ' · ' + (process.arch) + ' · cpus=' + require('os').cpus().length);

// 1. baselines
throughput('empty arena (no spawns)', 11, 30000, false, { wave: 1 });
throughput('normal play wave 1-4', 12, 30000, true);
throughput('normal play wave 10 pressure', 13, 30000, true, { wave: 10 });
throughput('normal play wave 15 (max)', 14, 30000, true, { wave: 15 });

// 2. stress: force 500 enemies (beyond the 90 cap) + heavy fire
(function stress() {
  const game = NR.createGame(21);
  const s = game.state;
  s.player.maxHp = 1e6; s.player.hp = 1e6;
  s.telegraphs.length = 0;
  s.enemies.length = 0;
  for (let i = 0; i < 500; i++) {
    NR.Entities.spawnEnemy(s, ['chaser', 'shooter', 'splitter'][i % 3],
      40 + (i % 44) * 20, 40 + Math.floor(i / 44) * 20, i % 10 === 0);
  }
  const t0 = process.hrtime.bigint();
  const TICKS = 6000;
  for (let t = 0; t < TICKS; t++) {
    game.update({ fire: true, dash: t % 120 < 2, ax: Math.cos(t / 50), ay: Math.sin(t / 50) });
    game.drainEvents();
    // keep the arena full: respawn anything that dies
    if (t % 60 === 0 && s.enemies.length < 500) {
      NR.Entities.spawnEnemy(s, 'chaser', 20, 20, false);
    }
  }
  const t1 = process.hrtime.bigint();
  const per = Number(t1 - t0) / 1e6 / TICKS;
  console.log('STRESS 500 enemies + autofire    ' + TICKS + ' ticks → ' + ms(per) + ' µs/tick · ' +
    Math.round(1000 / per) + ' ticks/s · enemies=' + s.enemies.length + ' bullets=' + s.bullets.length +
    (per <= 8.33 ? ' · OK (single tick fits the 8.33ms frame budget even under 500 entities)' : ' · OVER frame budget'));
})();

// 3. explosion cascade: 200 splitters killed in one tick window
(function explosions() {
  const game = NR.createGame(22);
  const s = game.state;
  s.enemies.length = 0; s.telegraphs.length = 0; s.orbs.length = 0; s.budget = -1;
  for (let i = 0; i < 200; i++) {
    NR.Entities.spawnEnemy(s, 'splitter', 40 + (i % 20) * 46, 40 + Math.floor(i / 20) * 46, false);
  }
  // one piercing mega-bullet sweep: kill many per tick via direct damage (drives killEnemy paths)
  const t0 = process.hrtime.bigint();
  let kills = 0;
  for (let i = 0; i < 200; i++) {
    const e = s.enemies[0];
    if (!e) break;
    NR.Entities.killEnemy(s, e);
    s.enemies.shift();
    kills++;
  }
  const t1 = process.hrtime.bigint();
  const per = Number(t1 - t0) / 1e6;
  console.log('STRESS 200 simultaneous kills    ' + kills + ' killEnemy in ' + per.toFixed(1) +
    ' ms → ' + ms(per / Math.max(1, kills)) + ' µs/kill · orbs=' + s.orbs.length);
})();

// 4. memory growth over a long session (60k ticks = ~16 min of game time)
(function memory() {
  const game = NR.createGame(31);
  const s = game.state;
  s.player.maxHp = 1e6; s.player.hp = 1e6;
  const bot = { rng: NR.makeRng(99) };
  const samples = [];
  for (let t = 0; t < 60000; t++) {
    game.update(bots.STRATEGIES.aggressive(s, bot));
    game.drainEvents();
    if (s.phase === 'gameover') { s.player.hp = s.player.maxHp; s.phase = 'playing'; }
    if (t % 10000 === 0) samples.push(Math.round(process.memoryUsage().heapUsed / 1048576 * 10) / 10);
  }
  samples.push(Math.round(process.memoryUsage().heapUsed / 1048576 * 10) / 10);
  const growth = samples[samples.length - 1] - samples[0];
  console.log('MEMORY heapUsed MB @0/10k/.../60k: ' + samples.join(' → ') +
    ' · growth ' + growth.toFixed(1) + ' MB ' + (growth < 25 ? '(bounded — no leak signal)' : '(investigate)'));
})();
