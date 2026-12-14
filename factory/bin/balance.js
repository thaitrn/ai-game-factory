#!/usr/bin/env node
'use strict';
// factory/bin/balance.js — analyze gameplay run records and/or run a controlled experiment.
//   balance.js --project games/<id> --gameplay docs/fv2/<id>/gameplay.json --out docs/fv2/<id>/balance.json
//   balance.js --project games/<id> --experiment --patch '{"wave":{"budgetPerWave":3.0}}' --label slower-ramp --players 60
const fs = require('fs');
const path = require('path');
function arg(name, dflt) { const i = process.argv.indexOf('--' + name); return i >= 0 ? process.argv[i + 1] : dflt; }
const has = (n) => process.argv.indexOf('--' + n) >= 0;
const PROJECT = path.resolve(arg('project', 'games/neon-rift'));
const adapter = require(path.join(PROJECT, 'factory.adapter.js'));
const balance = require(path.join(__dirname, '..', 'lib', 'balance'));
const experiments = require(path.join(__dirname, '..', 'lib', 'experiments'));

if (has('experiment')) {
  const seeds = [];
  const n = parseInt(arg('players', '60'), 10);
  const base = parseInt(arg('seed-base', '800000'), 10);
  for (let i = 0; i < n; i++) seeds.push((base + i * 104729) >>> 0);
  const archetypes = (arg('archetypes', 'aggressive,kiter,passive,adaptive')).split(',');
  const rec = experiments.runExperiment(adapter, {
    label: arg('label', 'experiment'),
    patch: JSON.parse(arg('patch', '{}')),
    seeds, archetypes,
    capTicks: parseInt(arg('cap-ticks', '14400'), 10)
  });
  console.log('EXPERIMENT ' + rec.label);
  console.log('  win rate  baseline=' + rec.delta.winRateBaseline + ' patched=' + rec.delta.winRatePatched);
  console.log('  avg wave  baseline=' + rec.delta.avgWaveBaseline + ' patched=' + rec.delta.avgWavePatched);
  console.log('  per archetype: ' + JSON.stringify(rec.byArchetype));
  console.log('  regressions: ' + (rec.regressions.join('; ') || 'none'));
  const out = arg('out', path.join('docs', 'fv2', adapter.id, 'experiments', rec.label + '.json'));
  fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
  fs.writeFileSync(out, JSON.stringify(rec, null, 1));
  console.log('wrote ' + out);
  process.exit(0);
}

const gp = arg('gameplay', path.join('docs', 'fv2', adapter.id, 'gameplay.json'));
const runs = JSON.parse(fs.readFileSync(path.resolve(gp), 'utf8')).runs;
const b = balance.analyze(runs, {});
b.projectId = adapter.id;
const md = balance.toMarkdown(b);
const outJson = arg('out', path.join('docs', 'fv2', adapter.id, 'balance.json'));
const outMd = outJson.replace(/\.json$/, '.md');
fs.mkdirSync(path.dirname(path.resolve(outJson)), { recursive: true });
fs.writeFileSync(outJson, JSON.stringify(b, null, 1));
fs.writeFileSync(outMd, md);
console.log(md.split('\n').filter(l => l.startsWith('- **') || l.startsWith('Runs:')).join('\n') || 'no flags');
console.log('wrote ' + outJson + ' + ' + outMd);
