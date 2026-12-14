'use strict';
// Test harness: loads the deterministic core (01-07) into this Node process via vm.
// Browser-only files (input/audio/renderer/hud/main) are NOT loaded here.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const CORE = ['01_util.js', '02_config.js', '03_economy.js', '04_waves.js', '05_entities.js', '06_game.js', '07_invariants.js'];
const SRC_DIR = path.join(__dirname, '..', 'src');

function loadCore() {
  for (const f of CORE) {
    const code = fs.readFileSync(path.join(SRC_DIR, f), 'utf8');
    vm.runInThisContext(code, { filename: 'game/src/' + f });
  }
  return globalThis.NR;
}

function loadFile(name) {
  const code = fs.readFileSync(path.join(SRC_DIR, name), 'utf8');
  vm.runInThisContext(code, { filename: 'game/src/' + name });
  return globalThis.NR;
}

module.exports = { loadCore, loadFile, CORE, SRC_DIR };
