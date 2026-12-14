'use strict';
// bots.test.js — strategy battery + full win-path verification.
const { ok } = require('./t');
const bots = require('./bots');

const SEEDS = [1, 7, 1337, 42424, 99991];
const STRATEGIES = ['aggressive', 'defensive', 'passive', 'kiter', 'speedrunner', 'random'];

module.exports.run = function (NR) {
  const table = [];
  let violations = 0;
  for (const strat of STRATEGIES) {
    for (const seed of SEEDS) {
      const r = bots.runStrategy(NR, strat, seed, { capTicks: 14400, sampleEvery: 13 });
      violations += r.violations.length;
      if (r.violations.length) {
        throw new Error(strat + '/seed ' + seed + ' violations: ' + r.violations.slice(0, 5).join(' | '));
      }
      table.push(r);
    }
  }
  // print the full table (this is the adversarial analysis input, never hidden)
  console.log('      strategy     seed   phase      wave  score  kills  credits  ticks');
  for (const r of table) {
    console.log('      ' + r.strategy.padEnd(12) + String(r.seed).padEnd(7) +
      r.phase.padEnd(10) + String(r.wave).padEnd(6) + String(r.score).padEnd(7) +
      String(r.kills).padEnd(7) + String(r.credits).padEnd(9) + r.ticks);
  }
  console.log('PASS  strategy battery: ' + table.length + ' runs, 0 invariant violations');

  // balance gate carried over from prototype D: kiter reaches wave >= 5 on >= 3/5 seeds
  const kiterWaves = table.filter(r => r.strategy === 'kiter').map(r => r.wave);
  const kiterGate = kiterWaves.filter(w => w >= 5).length;
  ok(kiterGate >= 3, 'kiter gate failed: waves ' + JSON.stringify(kiterWaves));
  console.log('PASS  kiter gate: wave>=5 on ' + kiterGate + '/5 seeds  [' +
    kiterWaves.join(',') + ']');

  // end-to-end win path: invulnerable aggressive bot must clear wave 15 and win
  const win = bots.runStrategy(NR, 'aggressive', 20260420, { capTicks: 60000, sampleEvery: 30, god: true });
  ok(win.phase === 'win', 'god aggressive bot did not win (phase=' + win.phase + ', wave=' + win.wave + ', ticks=' + win.ticks + ')');
  console.log('PASS  win condition reachable end-to-end  [seed 20260420, wave=' +
    win.wave + ', kills=' + win.kills + ', score=' + win.score + ', ticks=' + win.ticks + ', violations=' + win.violations.length + ']');

  // loss path: passive bot on a tough seed must be able to die (game has teeth)
  let lost = 0;
  for (const r of table) if (r.phase === 'gameover') lost++;
  ok(lost >= 8, 'too few deaths across battery (' + lost + ') — difficulty may be trivial');
  console.log('PASS  loss condition occurs naturally  [' + lost + '/' + table.length + ' runs ended in gameover]');
};
