'use strict';
// functional-probe.js — G2 evidence for Keystone: keys collected (exit opens), death/gameover,
// level transitions. Full-WIN-by-bot = NOT TESTED (reachability proof + human playtest cover it).
const fs = require('fs');
const path = require('path');
const vm = require('vm');
vm.runInThisContext(fs.readFileSync(path.join(__dirname, 'core.js'), 'utf8'), { filename: 'core.js' });
const { makeBot } = require('./navigator.js');

let keysCollected = false, exitOpened = false, lossObserved = false, gameoverTransition = false, wonObserved = false;
// keys + exit-open transition on seed 1
{
  const game = PROTO.createGame(1);
  const s = game.state;
  const mk = makeBot(s);
  for (let t = 0; t < 60000 && !keysCollected; t++) {
    game.update(mk());
    game.drainEvents();
    if (s.keys.every(k => k.got)) { keysCollected = true; exitOpened = s.exit.open; }
  }
}
// gameover transition via repeated spike teleports on seed 777
{
  const game = PROTO.createGame(777);
  const s = game.state;
  for (let t = 0; t < 30000 && !lossObserved; t++) {
    if (t % 300 === 0) { s.player.x = 8 * 30 + 15; s.player.y = 16 * 30 + 15; }
    const before = s.lives;
    game.update({});
    game.drainEvents();
    if (s.lives < before) gameoverTransition = true;
    if (s.phase === 'gameover') lossObserved = true;
  }
}
const rec = {
  keysCollected, exitOpened, lossObserved, gameoverTransition, wonObserved: false, winTicks: -1,
  winProof: 'reachable-by-construction proof (100/100 seeds — test.js check 2) + human browser playtest (docs/screenshots/06-keystone-level1.png)',
  at: new Date().toISOString()
};
fs.mkdirSync(path.join(__dirname, '..', '..', 'docs', 'fv2', 'keystone'), { recursive: true });
fs.writeFileSync(path.join(__dirname, '..', '..', 'docs', 'fv2', 'keystone', 'functional.json'), JSON.stringify(rec, null, 1));
console.log(JSON.stringify(rec));
process.exit(keysCollected && lossObserved && gameoverTransition ? 0 : 1);
