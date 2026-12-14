#!/usr/bin/env node
'use strict';
// factory/bin/visualqa.js — visual regression: decode PNGs (zero-dep) and diff with tolerance.
//   visualqa.js diff --a a.png --b b.png [--tolerance 12] [--out report.json]
//   visualqa.js pairtest --baseline dir1 --candidate dir2 [--max-ratio 0.05]
const fs = require('fs');
const path = require('path');
const png = require(path.join(__dirname, '..', 'lib', 'png'));
function arg(name, dflt) { const i = process.argv.indexOf('--' + name); return i >= 0 ? process.argv[i + 1] : dflt; }
const cmd = process.argv[2];

if (cmd === 'diff') {
  const r = png.diffFiles(arg('a'), arg('b'), { tolerance: parseInt(arg('tolerance', '12'), 10) });
  console.log(JSON.stringify(r, null, 1));
  const out = arg('out');
  if (out) fs.writeFileSync(out, JSON.stringify(r, null, 1));
  process.exit(0);
}

if (cmd === 'pairtest') {
  const base = arg('baseline'), cand = arg('candidate');
  const maxRatio = parseFloat(arg('max-ratio', '0.05'));
  const results = [];
  for (const f of fs.readdirSync(base)) {
    if (!f.endsWith('.png') || !fs.existsSync(path.join(cand, f))) continue;
    let r;
    try { r = { checkpoint: f, ...png.diffFiles(path.join(base, f), path.join(cand, f), { tolerance: 12 }) }; }
    catch (e) { r = { checkpoint: f, error: e.message }; }
    results.push(r);
    console.log('  ' + f.padEnd(28) + (r.error ? 'ERROR ' + r.error : 'changed ' + (100 * r.changedRatio).toFixed(2) + '%' +
      (r.regions.length ? ' · regions: ' + r.regions.slice(0, 3).map(x => x.x + ',' + x.y + ' ' + x.w + 'x' + x.h).join(' | ') : '')));
  }
  const failing = results.filter(r => (r.changedRatio || 0) > maxRatio || r.error || r.sizeMismatch);
  const report = { generatedAt: new Date().toISOString(), maxRatio, checkpoints: results.length,
    failing: failing.length, results, verdict: failing.length === 0 ? 'PASS' : 'FAIL',
    note: 'Tolerance-based diff detects gross regressions (missing UI, layout breaks), not legitimate animation deltas.' };
  const out = arg('out', path.join('docs', 'fv2', 'visual-pairtest.json'));
  fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
  fs.writeFileSync(out, JSON.stringify(report, null, 1));
  console.log(report.verdict + ' (' + results.length + ' checkpoints, ' + failing.length + ' failing) → ' + out);
  process.exit(failing.length ? 1 : 0);
}
console.error('usage: visualqa.js diff|pairtest ...');
process.exit(2);
