#!/usr/bin/env node
'use strict';
// factory/bin/security.js — reusable security & exploit suite runner.
//   security.js --project games/<id> [--out docs/fv2/<id>/security.json]
const fs = require('fs');
const path = require('path');
function arg(name, dflt) { const i = process.argv.indexOf('--' + name); return i >= 0 ? process.argv[i + 1] : dflt; }
const PROJECT = path.resolve(arg('project', 'games/neon-rift'));
const adapter = require(path.join(PROJECT, 'factory.adapter.js'));
const security = require(path.join(__dirname, '..', 'lib', 'security'));
const report = security.runAll(adapter, { ticksPerCombo: parseInt(arg('ticks-per-combo', '120'), 10) });
console.log('SECURITY — ' + adapter.id + ': ' + report.held + '/' + report.probes + ' probes held');
if (report.broken.length) console.log(report.verdict);
console.log('scope: ' + report.scope);
const out = arg('out', path.join('docs', 'fv2', adapter.id, 'security.json'));
fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
fs.writeFileSync(out, JSON.stringify(report, null, 1));
console.log('wrote ' + out);
process.exit(report.broken.length === 0 ? 0 : 1);
