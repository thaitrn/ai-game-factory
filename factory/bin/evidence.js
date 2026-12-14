#!/usr/bin/env node
'use strict';
// factory/bin/evidence.js — run a command, capture exit code + output tail, write evidence JSON.
//   evidence.js --out docs/fv2/<id>/tests.json --cmd "node tests/run.js" [--cwd dir] [--tail 30]
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
function arg(name, dflt) { const i = process.argv.indexOf('--' + name); return i >= 0 ? process.argv[i + 1] : dflt; }
const out = arg('out');
const cmd = arg('cmd');
const cwd = path.resolve(arg('cwd', '.'));
const tailLines = parseInt(arg('tail', '30'), 10);
let exitCode = 0, output = '';
try { output = execSync(cmd, { cwd, stdio: ['ignore', 'pipe', 'pipe'] }).toString(); }
catch (e) { exitCode = e.status === undefined ? 1 : e.status; output = String(e.stdout || '') + String(e.stderr || ''); }
const lines = output.trimEnd().split('\n');
const rec = { cmd, cwd: path.relative(process.cwd(), cwd), exitCode,
  tail: lines.slice(-tailLines).join('\n'), at: new Date().toISOString() };
if (out) { fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true }); fs.writeFileSync(out, JSON.stringify(rec, null, 1)); }
console.log('exit=' + exitCode + ' → ' + (out || '(no file)'));
process.exit(exitCode === 0 ? 0 : 1);
