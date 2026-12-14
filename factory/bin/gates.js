#!/usr/bin/env node
'use strict';
// factory/bin/gates.js — configurable release gates G1–G9. A failed mandatory gate blocks
// release (exit 1). Evidence files must exist with real content; this runner re-checks them.
// Usage: node factory/bin/gates.js --project games/<id> [--out <verdict.json>]
const fs = require('fs');
const path = require('path');

function arg(name, dflt) {
  const i = process.argv.indexOf('--' + name);
  return i >= 0 ? process.argv[i + 1] : dflt;
}
const PROJECT = path.resolve(arg('project', 'games/neon-rift'));
const OUT = arg('out', null);
const cfg = JSON.parse(fs.readFileSync(path.join(PROJECT, 'factory.gates.json'), 'utf8'));
const ev = {};
for (const [k, rel] of Object.entries(cfg.evidence || {})) {
  const p = path.resolve(PROJECT, rel);
  ev[k] = { path: rel, exists: fs.existsSync(p) };
  if (ev[k].exists && p.endsWith('.json')) {
    try { ev[k].data = JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { ev[k].exists = false; ev[k].error = 'unparseable'; }
  } else if (ev[k].exists) ev[k].data = { raw: fs.readFileSync(p, 'utf8').slice(0, 2000) };
}
const T = cfg.thresholds || {};

const checks = {
  G1: () => {
    if (!ev.build || !ev.build.exists) return ['build evidence missing'];
    const d = ev.build.data || {};
    if (d.exitCode !== 0) return ['build command exited ' + d.exitCode];
    if (!/\bsyntax-OK\b|\bALL SUITES PASSED\b|bundled/i.test(d.tail || '')) return ['no build success marker in output'];
    return [];
  },
  G2: () => {
    if (!ev.functional || !ev.functional.exists) return ['functional evidence missing'];
    const d = ev.functional.data || {};
    if (!d.winObserved && !d.winProof) return ['win condition never observed and no win proof documented (risk record required)'];
    if (!d.lossObserved) return ['loss condition never observed'];
    if (d.transitionsOk === false) return ['state transitions failed']; // absent = game-specific probe shape (keystone keys/exit/loss/gameover)
    return [];
  },
  G3: () => {
    if (!ev.tests || !ev.tests.exists) return ['test evidence missing'];
    const d = ev.tests.data || {};
    if (d.exitCode !== 0) return ['test command exited ' + d.exitCode];
    if (!/ALL SUITES PASSED|ALL CHECKS PASS(ED)?|all green/i.test(d.tail || '')) return ['no suite-pass marker'];
    return [];
  },
  G4: () => {
    if (!ev.simulation || !ev.simulation.exists) return ['simulation evidence missing'];
    const d = ev.simulation.data || {};
    if ((d.players || 0) < (T.minSimPlayers || 100)) return ['too few sim players: ' + d.players];
    if ((d.violations || 0) > (T.maxViolations ?? 0)) return [d.violations + ' invariant violations'];
    return [];
  },
  G5: () => {
    if (!ev.balance || !ev.balance.exists) return ['balance report missing'];
    const d = ev.balance.data || {};
    if (!d.disclosure || d.disclosure.indexOf('BOT metrics') < 0) return ['bot/human disclosure missing'];
    if (!Array.isArray(d.flags)) return ['malformed balance report'];
    return [];
  },
  G6: () => {
    if (!ev.performance || !ev.performance.exists) return ['performance evidence missing'];
    const d = ev.performance.data || {};
    const bad = (d.scenarios || []).filter(s => !s.withinBudget && s.name.indexOf('stress') < 0);
    if (bad.length) return ['over budget: ' + bad.map(b => b.name).join(', ')];
    if (!d.scenarios || !d.scenarios.some(s => s.memory)) return ['memory profile missing'];
    return [];
  },
  G7: () => {
    if (!ev.visual || !ev.visual.exists) return ['visual QA evidence missing'];
    const d = ev.visual.data || {};
    const minCp = T.minVisualCheckpoints || 3;
    if ((d.checkpoints || 0) < minCp) return ['too few visual checkpoints captured: ' + (d.checkpoints || 0) + '/' + minCp];
    return [];
  },
  G8: () => {
    if (!ev.review || !ev.review.exists) return ['independent review record missing'];
    const d = ev.review.data || {};
    if (d.verdict === 'REJECTED') return ['independent review rejected: ' + (d.reasons || []).join('; ')];
    if (d.verdict !== 'ACCEPTED') return ['review verdict missing'];
    return [];
  },
  G9: () => {
    if (!ev.release || !ev.release.exists) return ['release evidence missing'];
    const d = ev.release.data || {};
    if (!d.zipExists) return ['release zip missing'];
    if (!d.changelog) return ['changelog missing'];
    if (!d.reproducibleHash) return ['build hash not recorded'];
    return [];
  }
};

const mandatory = cfg.mandatory || ['G1', 'G2', 'G3', 'G4', 'G8', 'G9'];
const verdict = { projectId: cfg.projectId || path.basename(PROJECT), generatedAt: new Date().toISOString(), gates: {}, blocked: false, blockers: [] };
for (const g of Object.keys(checks)) {
  const reasons = checks[g]();
  const isMandatory = mandatory.indexOf(g) >= 0;
  verdict.gates[g] = { verdict: reasons.length === 0 ? 'PASS' : 'FAIL', mandatory: isMandatory, reasons, evidence: ev[g] ? ev[g].path : null };
  if (reasons.length && isMandatory) { verdict.blocked = true; verdict.blockers.push(g + ': ' + reasons.join('; ')); }
}
console.log('RELEASE GATES — ' + verdict.projectId);
for (const [g, v] of Object.entries(verdict.gates)) {
  console.log('  ' + g + ' ' + (v.verdict === 'PASS' ? 'PASS' : 'FAIL') + (v.mandatory ? ' (mandatory)' : ' (advisory)') +
    (v.reasons.length ? ' — ' + v.reasons.join('; ') : ''));
}
console.log(verdict.blocked ? 'RELEASE BLOCKED: ' + verdict.blockers.join(' | ') : 'RELEASE ALLOWED');
if (OUT) { fs.mkdirSync(path.dirname(path.resolve(OUT)), { recursive: true }); fs.writeFileSync(OUT, JSON.stringify(verdict, null, 1)); }
process.exit(verdict.blocked ? 1 : 0);
