#!/usr/bin/env node
'use strict';
// factory/bin/perf.js — game-independent performance framework runner.
//   perf.js --project games/<id> [--filter stress] [--out docs/fv2/<id>/perf.json]
const fs = require('fs');
const path = require('path');
function arg(name, dflt) { const i = process.argv.indexOf('--' + name); return i >= 0 ? process.argv[i + 1] : dflt; }
const PROJECT = path.resolve(arg('project', 'games/neon-rift'));
const adapter = require(path.join(PROJECT, 'factory.adapter.js'));
const perf = require(path.join(__dirname, '..', 'lib', 'perf'));
const report = perf.runAll(adapter, arg('filter', null));
for (const sc of report.scenarios) {
  console.log('  ' + sc.name.padEnd(24) + ' p50=' + sc.tickUs.p50 + 'µs p95=' + sc.tickUs.p95 +
    'µs p99=' + sc.tickUs.p99 + 'µs · ' + sc.ticksPerSec + ' ticks/s · peakE=' + sc.peakEntities +
    (sc.memory ? ' · mem ' + sc.memory.growthMB + 'MB' : '') +
    ' · ' + (sc.withinBudget ? 'OK' : 'OVER ' + sc.budgetMsPerTick + 'ms budget'));
}
const out = arg('out', path.join('docs', 'fv2', adapter.id, 'perf.json'));
fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
fs.writeFileSync(out, JSON.stringify(report, null, 1));
console.log('wrote ' + out);
process.exit(report.scenarios.every(s => s.withinBudget) ? 0 : 1);
