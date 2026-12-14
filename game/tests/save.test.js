'use strict';
// save.test.js — meta save validation, corruption resistance (loads 12_save.js in Node).
const { ok, eq } = require('./t');
const { loadFile } = require('./harness');

function makeStorage() {
  const store = {};
  return {
    getItem: k => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: k => { delete store[k]; }
  };
}

module.exports.run = function (NR) {
  loadFile('12_save.js');

  // 1. empty storage → defaults
  const st = makeStorage();
  const save = NR.Save.make(st);
  const d = save.load();
  eq(d.v, 1, 'defaults version');
  eq(d.bestScore, 0, 'defaults bestScore');
  eq(d.settings.volume, 0.8, 'defaults volume');
  eq(d.settings.shake, true, 'defaults shake');
  console.log('PASS  empty storage returns validated defaults');

  // 2. roundtrip
  d.bestScore = 4321; d.bestWave = 12; d.settings.volume = 0.5; d.settings.shake = false;
  ok(save.save(d), 'save returned false');
  const d2 = save.load();
  eq(d2.bestScore, 4321, 'roundtrip bestScore');
  eq(d2.bestWave, 12, 'roundtrip bestWave');
  eq(d2.settings.volume, 0.5, 'roundtrip volume');
  console.log('PASS  save/load roundtrip');

  // 3. corrupted JSON → defaults, no crash
  st.setItem(NR.Save.KEY, '{not json at all');
  const d3 = save.load();
  eq(d3.bestScore, 0, 'corrupt json → default bestScore');
  console.log('PASS  corrupted JSON falls back to defaults');

  // 4. wrong version / wrong types → defaults or clamped
  st.setItem(NR.Save.KEY, JSON.stringify({ v: 99, bestScore: 'lots', bestWave: -5, settings: { volume: 7 } }));
  const d4 = save.load();
  eq(d4.v, 1, 'wrong version reset');
  eq(d4.bestScore, 0, 'non-numeric bestScore reset');
  eq(d4.bestWave, 0, 'negative bestWave reset');
  ok(d4.settings.volume >= 0 && d4.settings.volume <= 1, 'volume not clamped');
  console.log('PASS  wrong version/types rejected, volume clamped to [0,1]');

  // 5. prototype pollution attempt via stored JSON
  st.setItem(NR.Save.KEY, '{"v":1,"__proto__":{"hax":true},"bestScore":7}');
  const d5 = save.load();
  eq(d5.bestScore, 7, 'valid field survives sanitization');
  eq(Object.prototype.hax, undefined, 'prototype polluted through save');
  console.log('PASS  __proto__ in stored payload stripped');

  // 6. quota exceeded → save() returns false, no crash
  const failing = makeStorage();
  failing.setItem = () => { throw new Error('QuotaExceededError'); };
  const save2 = NR.Save.make(failing);
  ok(!save2.save({ v: 1, bestScore: 9, bestWave: 1, settings: { volume: 0.8, shake: true } }), 'quota error should return false');
  console.log('PASS  storage failure handled gracefully');
};
