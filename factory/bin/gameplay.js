#!/usr/bin/env node
'use strict';
// factory/bin/gameplay.js — run player archetypes against any game with an adapter.
// Usage: node factory/bin/gameplay.js --project games/neon-rift [--archetypes all|a,b,c]
//        [--players N] [--seed-base N] [--out docs/fv2/<id>/gameplay.json]
const fs = require('fs');
const path = require('path');

function arg(name, dflt) {
  const i = process.argv.indexOf('--' + name);
  return i >= 0 ? process.argv[i + 1] : dflt;
}
const has = (n) => process.argv.indexOf('--' + n) >= 0;

const PROJECT = arg('project', 'games/neon-rift');
const adapterPath = path.resolve(PROJECT, 'factory.adapter.js');
const adapter = require(adapterPath);
const bots = require(path.join(__dirname, '..', 'lib', 'bots'));

const ALL = Object.keys(bots.ARCHETYPES);
const NAMES = arg('archetypes', 'all') === 'all' ? ALL : arg('archetypes', 'aggressive').split(',').map(s => s.trim());
const PLAYERS = parseInt(arg('players', '10'), 10);
const SEED_BASE = parseInt(arg('seed-base', '700000'), 10);
const CAP = parseInt(arg('cap-ticks', '14400'), 10);
const OUT = arg('out', null);
const t0 = Date.now();

const runs = [];
let violations = 0;
for (let i = 0; i < PLAYERS; i++) {
  const name = NAMES[i % NAMES.length];
  const r = bots.runGameplay(adapter, { archetype: name, seed: (SEED_BASE + i * 104729) >>> 0, capTicks: CAP });
  violations += r.invariantViolations.length;
  if (r.invariantViolations.length && !has('quiet')) {
    console.error('VIOLATION ' + name + ' seed ' + r.seed + ': ' + r.invariantViolations[0]);
  }
  runs.push(r);
}

const report = { projectId: adapter.id, generatedAt: new Date().toISOString(), capTicks: CAP,
  players: PLAYERS, seedBase: SEED_BASE, archetypes: NAMES, wallMs: Date.now() - t0,
  invariantViolations: violations, ...bots.aggregate(runs), runs };

const summary = Object.entries(report.archetypes).map(([k, v]) =>
  '  ' + k.padEnd(20) + ' n=' + String(v.n).padEnd(5) +
  ' wins=' + String(v.wins).padEnd(4) +
  ' winRate=' + (v.winRate.point * 100).toFixed(1) + '% [' + (v.winRate.lo * 100).toFixed(1) + ',' + (v.winRate.hi * 100).toFixed(1) + ']' +
  ' survP50=' + v.survivalTicks.p50 + ' dmg±=' + v.damageDealt + '/' + v.damageTaken +
  ' res=' + v.resourcesGained + ' cov=' + v.coverageCells);

console.log('GAMEPLAY TESTING — ' + adapter.id + ' · ' + PLAYERS + ' runs · ' + NAMES.length + ' archetypes · ' + ((Date.now() - t0) / 1000).toFixed(1) + 's');
console.log(summary.join('\n'));
console.log('invariant violations: ' + violations);
if (OUT) {
  fs.mkdirSync(path.dirname(path.resolve(OUT)), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(report, null, 1));
  console.log('wrote ' + OUT);
}
process.exit(violations > 0 ? 1 : 0);
