'use strict';
// run.js — full test suite entry point. Exit 1 on any failure.
const { loadCore } = require('./harness');

const SUITES = ['determinism.test.js', 'invariants.test.js', 'bots.test.js', 'save.test.js', 'regression.test.js'];

const NR = loadCore();
console.log('Neon Rift test suite — core modules loaded, NR v' +
  (NR.VERSION || 'dev') + ' @ ' + new Date().toISOString().slice(0, 19));
console.log('='.repeat(72));

let failed = 0;
const t0 = Date.now();
for (const name of SUITES) {
  const t1 = Date.now();
  console.log('\n[' + name + ']');
  try {
    require('./' + name).run(NR);
    console.log('  -> suite OK (' + (Date.now() - t1) + ' ms)');
  } catch (e) {
    failed++;
    console.log('  -> SUITE FAILED: ' + e.message);
    if (e.stack) console.log(e.stack.split('\n').slice(1, 4).join('\n'));
  }
}

console.log('\n' + '='.repeat(72));
console.log(failed === 0
  ? 'ALL SUITES PASSED (' + SUITES.length + ' suites, ' + (Date.now() - t0) + ' ms total)'
  : failed + ' SUITE(S) FAILED');
process.exit(failed === 0 ? 0 : 1);
