'use strict';
// games/neon-rift/functional-probe.js — G2 evidence: win observed, loss observed, transitions OK.
// Deterministic headless probes; writes functional.json next to this file's directory.
const fs = require('fs');
const path = require('path');
const adapter = require('./factory.adapter.js');
const NR = adapter.loadCore();

// WIN: invincible aggressive bot reaches phase 'win'
let winObserved = false, winDetail = null;
{
  const game = adapter.createGame(20260420);
  const s = game.state;
  adapter.makeInvincible(s);
  const rng = adapter.makeRng(42);
  for (let t = 0; t < 60000 && !winObserved; t++) {
    const inp = adapter.navigate(s, { mode: 'seek', target: null }, rng);
    inp.pickUpgrade = s.phase === 'upgrade' ? t % Math.max(1, s.offers.length) : -1;
    game.update(inp);
    game.drainEvents();
    if (s.phase === 'win') { winObserved = true; winDetail = 'tick ' + s.tick + ', wave ' + s.wave + ', ' + s.kills + ' kills'; }
  }
}
// LOSS: 1 hp player dies to first contact
let lossObserved = false;
{
  const game = adapter.createGame(777);
  const s = game.state;
  s.player.hp = 1; s.player.maxHp = 1;
  for (let t = 0; t < 14400 && !lossObserved; t++) {
    game.update({ fire: true, ax: Math.cos(t / 20), ay: Math.sin(t / 20) });
    game.drainEvents();
    if (s.phase === 'gameover') lossObserved = true;
  }
}
// TRANSITIONS: playing → paused → playing → upgrade → playing → gameover
let transitionsOk = false;
{
  const game = adapter.createGame(555);
  const s = game.state;
  s.player.maxHp = 1e6; s.player.hp = 1e6;
  const rng = adapter.makeRng(9);
  let paused = false, resumed = false, upgraded = false, died = false;
  for (let t = 0; t < 30000 && !(died && upgraded && resumed); t++) {
    const inp = t < 60 ? { pause: t === 30 || t === 45 } : adapter.navigate(s, { mode: 'seek', target: null }, rng);
    game.update(inp);
    game.drainEvents();
    if (s.phase === 'paused') paused = true;
    if (paused && s.phase === 'playing') resumed = true;
    if (s.phase === 'upgrade') { NR.Economy.choose(s, 0); upgraded = true; }
    if (t === 12000) { s.player.maxHp = 1; s.player.hp = 1; } // drop invincibility so gameover can occur
    if (s.phase === 'gameover') died = true;
    if (t < 12000 && s.player.hp < s.player.maxHp * 0.5) s.player.hp = s.player.maxHp;
  }
  transitionsOk = paused && resumed && upgraded && died;
}
const rec = { winObserved, winDetail, lossObserved, transitionsOk, at: new Date().toISOString() };
fs.writeFileSync(path.join(__dirname, '..', '..', 'docs', 'fv2', 'neon-rift', 'functional.json'), JSON.stringify(rec, null, 1));
console.log('win=' + winObserved + ' (' + winDetail + ') loss=' + lossObserved + ' transitions=' + transitionsOk);
process.exit(winObserved && lossObserved && transitionsOk ? 0 : 1);
