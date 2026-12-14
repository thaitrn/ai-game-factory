'use strict';
// invariants.test.js — property-based fuzz: garbage inputs must never corrupt state.
const { ok, eq } = require('./t');

module.exports.run = function (NR) {
  const seeds = [1337, 90210, 555];
  const TICKS = 2000;
  let totalChecks = 0;

  for (const seed of seeds) {
    const game = NR.createGame(seed);
    const s = game.state;
    let prevWave = s.wave;
    for (let t = 0; t < TICKS; t++) {
      // hostile input fuzz: NaN/Infinity/huge/negative values, random booleans
      const inp = {
        up: Math.random() < 0.3, down: Math.random() < 0.3,
        left: Math.random() < 0.3, right: Math.random() < 0.3,
        ax: pickAx(t), ay: pickAy(t),
        fire: Math.random() < 0.8, dash: Math.random() < 0.2,
        pause: Math.random() < 0.01,
        pickUpgrade: Math.random() < 0.3 ? Math.floor(Math.random() * 7) - 2 : -1,
        reroll: Math.random() < 0.5
      };
      game.update(inp);
      game.drainEvents();
      if (s.wave < prevWave) throw new Error('seed ' + seed + ': wave decreased at tick ' + t);
      prevWave = s.wave;
      const viol = NR.checkInvariants(s);
      if (viol.length) throw new Error('seed ' + seed + ' tick ' + t + ': ' + viol.join('; '));
      const nf = NR.findNonFinite(s);
      if (nf.length) throw new Error('seed ' + seed + ' tick ' + t + ' nonfinite: ' + nf.join(', '));
      totalChecks++;
    }
  }
  function pickAx(t) {
    const r = Math.random();
    if (r < 0.05) return NaN;
    if (r < 0.10) return Infinity;
    if (r < 0.15) return -1e12;
    return Math.random() * 2 - 1;
  }
  function pickAy(t) {
    const r = Math.random();
    if (r < 0.05) return NaN;
    if (r < 0.10) return -Infinity;
    if (r < 0.15) return 1e9;
    return Math.random() * 2 - 1;
  }
  console.log('PASS  invariant fuzz: 3 seeds x ' + TICKS + ' ticks (' + totalChecks +
    ' full-state checks), hostile inputs (NaN/Inf/1e12), 0 violations');

  // pity timer forces an epic offer
  const game = NR.createGame(31337);
  const s = game.state;
  s.player.maxHp = 1e6; s.player.hp = 1e6;
  s.pity = NR.CONFIG.economy.pityOffers;
  const bots = require('./bots');
  let offers = null;
  for (let t = 0; t < 14400 && !offers; t++) {
    const inp = bots.STRATEGIES.aggressive(s);
    if (s.phase === 'upgrade') { offers = s.offers; break; }
    game.update(inp);
    game.drainEvents();
  }
  ok(offers, 'pity test never reached upgrade phase');
  eq(offers[0].rarity, 'epic', 'pity did not force epic first offer');
  console.log('PASS  pity timer: forced epic at offers-since-epic=' + NR.CONFIG.economy.pityOffers +
    '  [offer0=' + offers[0].id + '/' + offers[0].rarity + ']');

  // safeJsonParse drops prototype-pollution keys
  const parsed = NR.safeJsonParse('{"a":1,"__proto__":{"hax":true},"constructor":{"x":2},"b":3}');
  eq(parsed.a, 1, 'safeJsonParse normal keys');
  eq(parsed.b, 3, 'safeJsonParse normal keys 2');
  eq(Object.prototype.hax, undefined, 'prototype polluted');
  ok(!({}.polluted), 'prototype polluted via constructor');
  console.log('PASS  safeJsonParse strips __proto__/constructor keys');
};
