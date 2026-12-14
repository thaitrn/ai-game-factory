'use strict';
// factory/lib/harness.js — game-agnostic core loader.
// Loads an ordered list of classic-script modules into this Node process and returns the
// shared namespace. Same pattern as Neon Rift's tests/harness.js, parameterized.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

function loadModules(srcDir, modules, namespaceName) {
  const name = namespaceName || 'NR';
  for (const f of modules) {
    const code = fs.readFileSync(path.join(srcDir, f), 'utf8');
    vm.runInThisContext(code, { filename: path.join(srcDir, f) });
  }
  return globalThis[name];
}

function loadFile(filePath) {
  const code = fs.readFileSync(filePath, 'utf8');
  vm.runInThisContext(code, { filename: filePath });
  return globalThis;
}

function syntaxCheck(files) {
  const bad = [];
  for (const f of files) {
    try { new vm.Script(fs.readFileSync(f, 'utf8'), { filename: f }); }
    catch (e) { bad.push(f + ': ' + e.message); }
  }
  return bad;
}

module.exports = { loadModules, loadFile, syntaxCheck };
