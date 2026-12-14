// 06_game.js — game state container, fixed-step update, phases, events.
'use strict';
(function (G) {
  var NR = G.NR = G.NR || {};
  var TICK = NR.TICK, C = NR.CONFIG;
  var PHASES = ['playing', 'upgrade', 'paused', 'gameover', 'win'];

  function init(s, seed, opts) {
    opts = opts || {};
    s.seed = seed >>> 0;
    s.rng = NR.makeRng(s.seed);
    s.eid = 1;
    s.tick = 0;
    s.time = 0;
    s.phase = 'playing';
    s.prevPhase = null;
    s.wave = opts.wave > 1 ? NR.clamp(Math.floor(opts.wave), 1, C.wave.win) : 1;
    s.enemies = []; s.bullets = []; s.orbs = []; s.telegraphs = [];
    s.credits = 0; s.score = 0; s.kills = 0;
    s.pity = 0; s.rerollsThisOffer = 0; s.offers = [];
    s.up = { fireRate: 0, damage: 0, speed: 0, pierce: 0, maxHp: 0, dashCd: 0, magnet: 0, greed: 0 };
    s.player = {
      x: NR.WIDTH / 2, y: NR.HEIGHT / 2, r: C.player.r,
      hp: C.player.hp, maxHp: C.player.hp, speed: C.player.speed,
      aimX: 1, aimY: 0, fireCd: 0, dashCd: 0, dashT: 0, dx: 0, dy: 0, inv: 0,
      vx: 0, vy: 0
    };
    s.timeSinceDamage = 0;
    s.events = [];
    s.hints = { fire: false, dash: false, orb: false, upgrade: false };
    s.budget = NR.Waves.budgetFor(s, s.wave);
    s.spawnT = 0.5;
    return s;
  }

  function createGame(seed, opts) {
    var s = {};
    init(s, seed, opts);

    function update(input) {
      input = input || {};
      s.tick++;
      s.time = s.tick * TICK;
      if (s.phase === 'paused') {
        if (input.pause) { s.phase = s.prevPhase || 'playing'; s.prevPhase = null; }
        return;
      }
      if (input.pause && (s.phase === 'playing' || s.phase === 'upgrade')) {
        s.prevPhase = s.phase;
        s.phase = 'paused';
        return;
      }
      if (s.phase === 'upgrade') {
        if (input.reroll) NR.Economy.reroll(s);
        var pi = input.pickUpgrade;
        if (typeof pi === 'number' && pi >= 0) NR.Economy.choose(s, pi);
        return;
      }
      if (s.phase !== 'playing') return; // gameover / win: frozen, dead entities never act
      s.timeSinceDamage += TICK;
      NR.Entities.updatePlayer(s, input);
      NR.Waves.updateSpawns(s);
      NR.Waves.updateTelegraphs(s);
      NR.Entities.updateEnemies(s);
      NR.Entities.updateBullets(s);
      NR.Entities.updateOrbs(s);
      if (NR.Waves.waveCleared(s)) NR.Waves.clear(s);
    }

    function pause() {
      if (s.phase === 'playing' || s.phase === 'upgrade') {
        s.prevPhase = s.phase;
        s.phase = 'paused';
        return true;
      }
      return false;
    }

    function resume() {
      if (s.phase === 'paused') {
        s.phase = s.prevPhase || 'playing';
        s.prevPhase = null;
        return true;
      }
      return false;
    }

    function restart(seed, opts) { return init(s, seed, opts); }

    function drainEvents() { return s.events.splice(0, s.events.length); }

    return { state: s, update: update, pause: pause, resume: resume, restart: restart, drainEvents: drainEvents };
  }

  NR.PHASES = PHASES;
  NR.createGame = createGame;
})(typeof globalThis !== 'undefined' ? globalThis : window);
