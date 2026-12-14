#!/usr/bin/env node
'use strict';
// factory/bin/defect.js — self-healing defect loop, executable core.
//   defect.js new  --project games/<id> --id DEF-xxx --repro "node ... --seed 123" --severity major
//   defect.js verify --project games/<id> --id DEF-xxx [--repro "node ..."]
// verify: runs the repro command; if it passes, runs the project suite; records evidence with
// attempt numbering and a hard retry limit (default 3) — repeated failure surfaces FUTILE.
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

function arg(name, dflt) {
  const i = process.argv.indexOf('--' + name);
  return i >= 0 ? process.argv[i + 1] : dflt;
}
const cmd = process.argv[2];
const PROJECT = path.resolve(arg('project', 'games/neon-rift'));
const dir = path.join(PROJECT, 'defects');
fs.mkdirSync(dir, { recursive: true });

const MAX_ATTEMPTS = parseInt(arg('max-attempts', '3'), 10);

if (cmd === 'new') {
  const id = arg('id', 'DEF-' + Date.now());
  const rec = {
    id, project: path.basename(PROJECT),
    severity: arg('severity', 'major'),
    repro: arg('repro', ''),
    createdAt: new Date().toISOString(),
    status: 'OPEN', attempts: []
  };
  fs.writeFileSync(path.join(dir, id + '.json'), JSON.stringify(rec, null, 1));
  console.log('defect ' + id + ' opened — repro: ' + rec.repro);
  process.exit(0);
}

if (cmd === 'verify') {
  const id = arg('id');
  const file = path.join(dir, id + '.json');
  const rec = JSON.parse(fs.readFileSync(file, 'utf8'));
  const repro = arg('repro', rec.repro);
  if (!repro) { console.error('no repro command'); process.exit(2); }
  if (rec.attempts.length >= MAX_ATTEMPTS) {
    rec.status = 'FUTILE';
    fs.writeFileSync(file, JSON.stringify(rec, null, 1));
    console.log('STOP: ' + id + ' hit the retry limit (' + MAX_ATTEMPTS + '). Escalate to a human; stop futile retries.');
    process.exit(3);
  }
  const attempt = { n: rec.attempts.length + 1, at: new Date().toISOString(), repro };
  let reproPassed = false;
  try { execSync(repro, { stdio: 'pipe' }); reproPassed = true; }
  catch (e) { attempt.reproOutput = String(e.stdout || '') + String(e.stderr || '').slice(0, 1500); }
  attempt.reproPassed = reproPassed;
  if (reproPassed) {
    // full suite gate before a fix can be marked verified
    const suite = arg('suite', 'node tests/run.js');
    let suitePassed = false;
    try { execSync(suite, { cwd: PROJECT, stdio: 'pipe' }); suitePassed = true; }
    catch (e) { attempt.suiteOutput = String(e.stdout || '').slice(-1500); }
    attempt.suitePassed = suitePassed;
    if (suitePassed) { rec.status = 'VERIFIED-FIXED'; attempt.verdict = 'PASS'; }
    else { rec.status = 'OPEN'; attempt.verdict = 'SUITE-FAIL'; }
  } else {
    rec.status = 'OPEN'; // defect still reproduces → fix not effective
    attempt.verdict = 'REPRO-FAIL (good: defect still caught)';
  }
  rec.attempts.push(attempt);
  fs.writeFileSync(file, JSON.stringify(rec, null, 1));
  console.log(id + ' attempt ' + attempt.n + ': ' + attempt.verdict + ' → status ' + rec.status);
  process.exit(attempt.verdict === 'PASS' ? 0 : 1);
}

if (cmd === 'list') {
  for (const f of fs.readdirSync(dir)) {
    const r = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    console.log(r.id.padEnd(12) + r.status.padEnd(16) + r.severity.padEnd(8) + r.repro);
  }
  process.exit(0);
}
console.error('usage: defect.js new|verify|list --project <dir> ...');
process.exit(2);
