// 04_waves.js — spawn budgets, composition, telegraphed spawning, AI director.
'use strict';
(function (G) {
  var NR = G.NR = G.NR || {};
  var C = NR.CONFIG.wave;
  var D = NR.CONFIG.director;
  var E = NR.CONFIG.elite;

  // Lite rubber-banding: steamrolling players get more pressure, struggling players less.
  function directorMult(game) {
    var s = game;
    var hpRatio = s.player.maxHp > 0 ? s.player.hp / s.player.maxHp : 1;
    if (s.timeSinceDamage > D.steamrollTime && hpRatio > D.steamrollHp) return D.steamrollMult;
    if (hpRatio < D.hurtHp) return D.hurtMult;
    return 1;
  }

  function budgetFor(game, wave) {
    return Math.round((C.baseBudget + C.budgetPerWave * wave) * directorMult(game));
  }

  function spawnInterval(game) {
    var i = C.spawnInterval - C.intervalPerWave * game.wave;
    return Math.max(C.minInterval, i);
  }

  // Monotone composition unlocks (fixes the wave-2 shooter overweight — QA C-12/R-2):
  // shooters ramp 15% → 25% → 30%, splitters ramp 0 → 10% → 20%.
  function pickType(game) {
    var n = game.wave, r = game.rng.next();
    var sp = n < 3 ? 0 : (n === 3 ? 0.10 : 0.20);
    var sh = n < 2 ? 0 : (n === 2 ? 0.15 : (n === 3 ? 0.25 : 0.30));
    if (r < sp) return 'splitter';
    if (r < sp + sh) return 'shooter';
    return 'chaser';
  }

  // Edge position far enough from the player (spawn-abuse guard).
  function edgePos(game) {
    var s = game;
    for (var tries = 0; tries < 8; tries++) {
      var e = s.rng.next(), x, y;
      if (e < 0.5) { x = 30 + s.rng.next() * (NR.WIDTH - 60); y = e < 0.25 ? 26 : NR.HEIGHT - 26; }
      else { x = e < 0.75 ? 26 : NR.WIDTH - 26; y = 30 + s.rng.next() * (NR.HEIGHT - 60); }
      var dx = x - s.player.x, dy = y - s.player.y;
      if (dx * dx + dy * dy >= C.spawnProtect * C.spawnProtect || tries === 7) return { x: x, y: y };
    }
    return { x: 26, y: 26 };
  }

  // Budget is spent when the telegraph is placed; the enemy materializes C.telegraph seconds later.
  function queueSpawn(game) {
    var s = game;
    var type = pickType(s);
    var elite = s.wave >= E.fromWave && s.rng.next() < E.chance;
    var t = NR.CONFIG.enemies[type];
    s.budget -= t.cost;
    var p = edgePos(s);
    s.telegraphs.push({ x: p.x, y: p.y, type: type, elite: elite, t: C.telegraph, max: C.telegraph });
  }

  function updateSpawns(game) {
    var s = game;
    if (s.budget <= 0) return;
    var alive = s.enemies.length + s.telegraphs.length;
    if (alive >= C.maxAlive) return;
    s.spawnT -= NR.TICK;
    if (s.spawnT < -1) s.spawnT = -1; // bounded: blocked spawns cannot accumulate an instant burst
    var guard = 0;
    while (s.spawnT <= 0 && s.budget > 0 && s.enemies.length + s.telegraphs.length < C.maxAlive && guard < 8) {
      queueSpawn(s);
      if (s.rng.next() < C.burstChance) queueSpawn(s);
      s.spawnT += Math.max(C.minInterval, spawnInterval(s) + s.rng.range(-0.15, 0.15));
      guard++;
    }
  }

  // Update telegraph timers and materialize ready spawns.
  function updateTelegraphs(game) {
    var s = game;
    for (var i = s.telegraphs.length - 1; i >= 0; i--) {
      var tg = s.telegraphs[i];
      tg.t -= NR.TICK;
      if (tg.t <= 0) {
        NR.Entities.spawnEnemy(s, tg.type, tg.x, tg.y, tg.elite);
        s.telegraphs.splice(i, 1);
      }
    }
  }

  function advance(game) {
    var s = game;
    s.wave++;
    s.rerollsThisOffer = 0;
    s.budget = budgetFor(s, s.wave);
    s.spawnT = 0.6;
    if ((s.wave - 1) % C.healEveryWaves === 0) {
      s.player.hp = Math.min(s.player.maxHp, s.player.hp + C.healAmount);
    }
    s.phase = 'playing';
    s.events.push({ t: 'wave', n: s.wave });
  }

  function clear(game) {
    var s = game;
    s.score += C.clearScore + C.clearScorePerWave * s.wave;
    s.credits += C.clearCredits + C.clearCreditsPerWave * s.wave;
    if (s.wave >= C.win) {
      s.phase = 'win';
      s.events.push({ t: 'win' });
      return;
    }
    s.events.push({ t: 'waveClear', n: s.wave });
    s.offers = NR.Economy.makeOffers(s);
    if (s.offers.length === 0) advance(s);
    else s.phase = 'upgrade';
  }

  function waveCleared(game) {
    var s = game;
    return s.phase === 'playing' && s.budget <= 0 && s.telegraphs.length === 0 && s.enemies.length === 0;
  }

  NR.Waves = {
    budgetFor: budgetFor, updateSpawns: updateSpawns, updateTelegraphs: updateTelegraphs,
    advance: advance, clear: clear, waveCleared: waveCleared, directorMult: directorMult
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
