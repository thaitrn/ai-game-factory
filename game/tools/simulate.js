'use strict';
// simulate.js — headless chaos/match simulator. Strategies x seeds, invariant-checked.
// Usage: node tools/simulate.js [--players N] [--seed-base N] [--strategies mix|name,name,...]
//        [--cap-ticks N] [--out file.json] [--quiet]
const path = require('path');
const { loadCore } = require(path.join(__dirname, '..', 'tests', 'harness'));
const bots = require(path.join(__dirname, '..', 'tests', 'bots'));

const NR = loadCore();

function arg(name, dflt) {
  const i = process.argv.indexOf('--' + name);
  return i >= 0 ? process.argv[i + 1] : dflt;
}
const has = (name) => process.argv.indexOf('--' + name) >= 0;

const PLAYERS = parseInt(arg('players', '100'), 10);
const SEED_BASE = parseInt(arg('seed-base', '1'), 10);
const CAP = parseInt(arg('cap-ticks', '14400'), 10);
const OUT = arg('out', null);
const QUIET = has('quiet');
const NAMES = Object.keys(bots.STRATEGIES);
const stratArg = arg('strategies', 'mix');
const STRATS = stratArg === 'mix'
  ? NAMES
  : stratArg.split(',').map(s => s.trim()).filter(s => NAMES.indexOf(s) >= 0);
if (STRATS.length === 0) { console.error('no valid strategies'); process.exit(2); }

const t0 = Date.now();
const runs = [];
let violations = 0;
let worst = null;

for (let i = 0; i < PLAYERS; i++) {
  const seed = (SEED_BASE + i * 7919) >>> 0;
  const strat = STRATS[i % STRATS.length];
  const r = bots.runStrategy(NR, strat, seed, { capTicks: CAP, sampleEvery: 30 });
  if (r.violations.length) {
    violations += r.violations.length;
    if (!worst || r.violations.length > worst.violations.length) worst = r;
    if (!QUIET) console.error('VIOLATION seed ' + seed + ' strat ' + strat + ': ' + r.violations.slice(0, 3).join(' | '));
  }
  runs.push(r);
}

const wins = runs.filter(r => r.phase === 'win').length;
const deaths = runs.filter(r => r.phase === 'gameover').length;
const waveHist = {};
for (const r of runs) waveHist[r.wave] = (waveHist[r.wave] || 0) + 1;
const avg = (f) => Math.round(runs.reduce((a, r) => a + f(r), 0) / runs.length * 10) / 10;
const byStrat = {};
for (const r of runs) {
  const b = byStrat[r.strategy] = byStrat[r.strategy] || { n: 0, wins: 0, avgWave: 0, avgScore: 0, avgDeath: 0 };
  b.n++; b.wins += r.phase === 'win' ? 1 : 0;
  b.avgWave += r.wave; b.avgScore += r.score;
  if (r.phase === 'gameover') b.avgDeath += r.wave;
}

console.log('='.repeat(72));
console.log('SIMULATION: ' + PLAYERS + ' players · strategies [' + STRATS.join(',') + '] · cap ' +
  CAP + ' ticks · seed-base ' + SEED_BASE);
console.log('wall time ' + ((Date.now() - t0) / 1000).toFixed(1) + 's · ' +
  Math.round(PLAYERS * avg(r => r.ticks) / ((Date.now() - t0)) * 1000) + ' ticks/sec');
console.log('wins: ' + wins + ' · deaths: ' + deaths + ' · invariant violations: ' + violations);
console.log('avg wave ' + avg(r => r.wave) + ' · avg score ' + avg(r => r.score) +
  ' · avg kills ' + avg(r => r.kills) + ' · avg credits ' + avg(r => r.credits));
const histKeys = Object.keys(waveHist).sort((a, b) => a - b);
console.log('wave histogram: ' + histKeys.map(k => k + ':' + waveHist[k]).join('  '));
console.log('-'.repeat(72));
for (const name of Object.keys(byStrat)) {
  const b = byStrat[name];
  console.log('  ' + name.padEnd(12) + ' n=' + String(b.n).padEnd(4) +
    ' wins=' + String(b.wins).padEnd(3) +
    ' avgWave=' + (b.avgWave / b.n).toFixed(1) +
    ' avgScore=' + Math.round(b.avgScore / b.n));
}
if (worst) console.log('WORST VIOLATIONS: ' + worst.violations.slice(0, 5).join(' | '));

if (OUT) {
  fs0();
  function fs0() {
    const fs = require('fs');
    fs.writeFileSync(OUT, JSON.stringify({
      players: PLAYERS, seedBase: SEED_BASE, capTicks: CAP, strategies: STRATS,
      wins, deaths, violations, waveHist,
      runs: runs.map(r => ({ strategy: r.strategy, seed: r.seed, phase: r.phase, wave: r.wave, score: r.score, kills: r.kills, credits: r.credits, ticks: r.ticks }))
    }, null, 1));
    console.log('wrote ' + OUT);
  }
}
process.exit(violations > 0 ? 1 : 0);
