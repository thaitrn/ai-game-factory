'use strict';
// determinism.test.js — same seed + same inputs ⇒ identical state; save/load preserves it.
const { ok, eq } = require('./t');

function scriptedInput(t) {
  return {
    up: t % 120 < 60, down: t % 90 < 45, left: t % 210 < 70, right: t % 150 < 75,
    ax: Math.cos(t / 37), ay: Math.sin(t / 41),
    fire: t % 17 < 9, dash: t % 240 < 2,
    pause: false, pickUpgrade: -1, reroll: false
  };
}

function runTo(NR, seed, ticks) {
  const game = NR.createGame(seed);
  const hashes = {};
  for (let t = 0; t < ticks; t++) {
    const inp = scriptedInput(t);
    if (game.state.phase === 'upgrade') inp.pickUpgrade = t % Math.max(1, game.state.offers.length);
    game.update(inp);
    game.drainEvents();
    if (t === 1800 || t === 3600 || t === 5400 || t === ticks - 1) hashes[t] = NR.hashGame(game.state);
  }
  return { game, hashes };
}

module.exports.run = function (NR) {
  // 1. identical seed + identical inputs ⇒ identical hash timeline
  const a = runTo(NR, 20260420, 7200);
  const b = runTo(NR, 20260420, 7200);
  for (const k of [1800, 3600, 5400, 7199]) {
    eq(a.hashes[k], b.hashes[k], 'determinism mismatch at tick ' + k);
  }
  console.log('PASS  determinism 7200 ticks, checkpoints 1800/3600/5400/7200 identical  [' + a.hashes[7199] + ']');

  // 2. different seed ⇒ different trajectory (through scripted identical inputs)
  const c = runTo(NR, 20260421, 7200);
  ok(a.hashes[7199] !== c.hashes[7199], 'different seeds produced identical hashes');
  console.log('PASS  different seed diverges  [' + c.hashes[7199] + ']');

  // 3. serialize → deserialize mid-run continues identically (save/load validity)
  const game = NR.createGame(777);
  for (let t = 0; t < 3000; t++) {
    const inp = scriptedInput(t);
    if (game.state.phase === 'upgrade') inp.pickUpgrade = t % Math.max(1, game.state.offers.length);
    game.update(inp);
    game.drainEvents();
  }
  const snap = NR.serializeGame(game.state);
  const json = JSON.stringify(snap);
  const restored = NR.deserializeGame(NR.safeJsonParse(json));
  const origHash = NR.hashGame(game.state);
  const restHash = NR.hashGame(restored.state);
  eq(origHash, restHash, 'deserialize did not reproduce state');
  // continue both 1200 ticks
  for (let t = 0; t < 1200; t++) {
    const inp = scriptedInput(t + 3000);
    if (game.state.phase === 'upgrade') inp.pickUpgrade = t % Math.max(1, game.state.offers.length);
    if (restored.state.phase === 'upgrade') inp.pickUpgrade = t % Math.max(1, restored.state.offers.length);
    game.update(inp); game.drainEvents();
    restored.update(inp); restored.drainEvents();
  }
  eq(NR.hashGame(game.state), NR.hashGame(restored.state), 'save/load diverged during continued play');
  console.log('PASS  serialize/deserialize roundtrip + 1200 continued ticks identical  [phase=' +
    game.state.phase + ', wave=' + game.state.wave + ']');

  // 4. upgrade-phase state roundtrips too
  const g2 = NR.createGame(4242);
  const bot = require('./bots');
  let reached = false;
  for (let t = 0; t < 7200 && !reached; t++) {
    const inp = bot.STRATEGIES.aggressive(g2.state);
    inp.pickUpgrade = -1;
    if (g2.state.phase === 'upgrade') reached = true;
    else g2.update(inp);
    g2.drainEvents();
  }
  ok(reached, 'aggressive bot never reached an upgrade offer in 7200 ticks');
  const snap2 = NR.serializeGame(g2.state);
  const rest2 = NR.deserializeGame(JSON.parse(JSON.stringify(snap2)));
  eq(g2.state.phase, 'upgrade', 'snapshot phase');
  eq(NR.hashGame(g2.state), NR.hashGame(rest2.state), 'upgrade-phase roundtrip');
  console.log('PASS  upgrade-phase serialize/deserialize identical  [offers=' + g2.state.offers.length + ']');
};
