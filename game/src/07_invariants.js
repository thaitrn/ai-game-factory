// 07_invariants.js — runtime invariant checker + validated serialize/deserialize.
'use strict';
(function (G) {
  var NR = G.NR = G.NR || {};
  var PHASES = NR.PHASES, UPGRADES = NR.UPGRADES, ETYPES = Object.keys(NR.CONFIG.enemies);

  function isNum(v) { return typeof v === 'number' && isFinite(v); }

  // Returns a list of violation strings; empty means the state is valid.
  function checkInvariants(s) {
    var v = [];
    function bad(msg) { v.push(msg); }

    if (PHASES.indexOf(s.phase) < 0) bad('phase=' + s.phase);
    if (!isNum(s.player.hp) || s.player.hp < 0 || s.player.hp > s.player.maxHp) bad('hp=' + s.player.hp);
    if (!Number.isInteger(s.credits) || s.credits < 0) bad('credits=' + s.credits);
    if (!Number.isInteger(s.wave) || s.wave < 1 || s.wave > NR.CONFIG.wave.win) bad('wave=' + s.wave);
    if (!isNum(s.score) || s.score < 0) bad('score=' + s.score);
    if (!Number.isInteger(s.kills) || s.kills < 0) bad('kills=' + s.kills);
    if (!Number.isInteger(s.pity) || s.pity < 0 || s.pity > NR.CONFIG.economy.pityOffers) bad('pity=' + s.pity);

    var p = s.player;
    if (!isNum(p.x) || !isNum(p.y) || p.x < p.r - 0.01 || p.x > NR.WIDTH - p.r + 0.01 ||
        p.y < p.r - 0.01 || p.y > NR.HEIGHT - p.r + 0.01) bad('player bounds ' + p.x + ',' + p.y);
    if (p.dashCd < 0 || p.inv < 0 || p.dashT < 0) bad('player timers negative');
    var aimLen = Math.sqrt(p.aimX * p.aimX + p.aimY * p.aimY);
    if (aimLen < 0.99 || aimLen > 1.01) bad('aim not unit length: ' + aimLen);
    if (!isNum(p.vx) || !isNum(p.vy)) bad('player velocity nonfinite');

    for (var u = 0; u < UPGRADES.length; u++) {
      var id = UPGRADES[u].id;
      if (!Number.isInteger(s.up[id]) || s.up[id] < 0 || s.up[id] > UPGRADES[u].max) bad('up.' + id + '=' + s.up[id]);
    }

    var maxId = s.eid;
    var seenIds = {};
    for (var i = 0; i < s.enemies.length; i++) {
      var e = s.enemies[i];
      if (e.hp <= 0) bad('dead enemy in list id=' + e.id);
      if (e.hp > e.maxHp) bad('enemy healed past maxHp id=' + e.id + ' hp=' + e.hp + '/' + e.maxHp);
      if (seenIds[e.id]) bad('duplicate enemy id ' + e.id);
      seenIds[e.id] = true;
      if (!isNum(e.x) || !isNum(e.y) || e.x < e.r - 0.01 || e.x > NR.WIDTH - e.r + 0.01 ||
          e.y < e.r - 0.01 || e.y > NR.HEIGHT - e.r + 0.01) bad('enemy bounds id=' + e.id);
      if (ETYPES.indexOf(e.type) < 0) bad('enemy type=' + e.type);
      if (!isNum(e.hp) || !isNum(e.speed) || !isNum(e.dmg)) bad('enemy nonfinite id=' + e.id);
      if (e.id >= maxId) bad('enemy id beyond eid counter');
    }
    for (var b = 0; b < s.bullets.length; b++) {
      var bl = s.bullets[b];
      if (!isNum(bl.x) || !isNum(bl.y) || !isNum(bl.vx) || !isNum(bl.vy)) bad('bullet nonfinite idx=' + b);
      if (typeof bl.foe !== 'boolean') bad('bullet foe flag');
      if (!isNum(bl.dmg) || bl.dmg <= 0) bad('bullet dmg=' + bl.dmg);
    }
    for (var o = 0; o < s.orbs.length; o++) {
      var ob = s.orbs[o];
      if (!isNum(ob.x) || !isNum(ob.y)) bad('orb nonfinite idx=' + o);
      if (!Number.isInteger(ob.value) || ob.value <= 0) bad('orb value=' + ob.value);
    }
    for (var t = 0; t < s.telegraphs.length; t++) {
      var tg = s.telegraphs[t];
      if (ETYPES.indexOf(tg.type) < 0) bad('telegraph type=' + tg.type);
      if (!isNum(tg.t) || tg.t < -0.001 || tg.t > tg.max + 0.001) bad('telegraph t=' + tg.t);
    }
    if (!isNum(s.spawnT) || s.spawnT < -1.001 || s.spawnT > 60) bad('spawnT=' + s.spawnT);
    if (s.phase === 'upgrade') {
      if (!s.offers.length) bad('upgrade phase with no offers');
      for (var f = 0; f < s.offers.length; f++) {
        var of = s.offers[f];
        var def = null;
        for (var q = 0; q < UPGRADES.length; q++) if (UPGRADES[q].id === of.id) def = UPGRADES[q];
        if (!def) bad('offer bad id=' + of.id);
        else if (s.up[of.id] >= def.max) bad('offer for maxed upgrade ' + of.id);
        if (NR.RARITY[of.rarity] === undefined) bad('offer rarity=' + of.rarity);
        if (!Number.isInteger(of.levels) || of.levels < 1) bad('offer levels=' + of.levels);
      }
      for (var f2 = 0; f2 < s.offers.length; f2++)
        for (var f3 = f2 + 1; f3 < s.offers.length; f3++)
          if (s.offers[f2].id === s.offers[f3].id) bad('duplicate offer ' + s.offers[f2].id);
    }
    return v;
  }

  // ---- serialize / deserialize (explicit field whitelist; never trusts input shape) ----
  function num(val, name) {
    if (typeof val !== 'number' || !isFinite(val)) throw new Error('deserialize: ' + name + ' not finite number');
    return val;
  }
  function int(val, name, lo, hi) {
    var n = num(val, name);
    if (!Number.isInteger(val)) throw new Error('deserialize: ' + name + ' not integer');
    if (n < lo || n > hi) throw new Error('deserialize: ' + name + ' out of range');
    return n;
  }
  function bool(val, name) {
    if (typeof val !== 'boolean') throw new Error('deserialize: ' + name + ' not boolean');
    return val;
  }

  function serializeGame(s) {
    return {
      v: 1, seed: s.seed, rngA: s.rng.a >>> 0, eid: s.eid,
      tick: s.tick, time: s.time, phase: s.phase, prevPhase: s.prevPhase,
      wave: s.wave, budget: s.budget, spawnT: s.spawnT,
      credits: s.credits, score: s.score, kills: s.kills,
      pity: s.pity, rerollsThisOffer: s.rerollsThisOffer, timeSinceDamage: s.timeSinceDamage,
      up: JSON.parse(JSON.stringify(s.up)),
      offers: JSON.parse(JSON.stringify(s.offers)),
      hints: JSON.parse(JSON.stringify(s.hints)),
      player: {
        x: s.player.x, y: s.player.y, r: s.player.r, hp: s.player.hp, maxHp: s.player.maxHp,
        speed: s.player.speed, aimX: s.player.aimX, aimY: s.player.aimY,
        fireCd: s.player.fireCd, dashCd: s.player.dashCd, dashT: s.player.dashT,
        dx: s.player.dx, dy: s.player.dy, inv: s.player.inv,
        vx: s.player.vx, vy: s.player.vy
      },
      enemies: s.enemies.map(function (e) {
        return { id: e.id, type: e.type, x: e.x, y: e.y, r: e.r, hp: e.hp, maxHp: e.maxHp,
          speed: e.speed, dmg: e.dmg, elite: e.elite, fireT: e.fireT, touchT: e.touchT, flash: e.flash,
          pursuitT: e.pursuitT };
      }),
      bullets: s.bullets.map(function (b) {
        return { x: b.x, y: b.y, vx: b.vx, vy: b.vy, r: b.r, life: b.life, foe: b.foe,
          dmg: b.dmg, pierce: b.pierce, hit: b.hit.slice() };
      }),
      orbs: s.orbs.map(function (o) { return { x: o.x, y: o.y, vx: o.vx, vy: o.vy, value: o.value, r: o.r }; }),
      telegraphs: s.telegraphs.map(function (t) {
        return { x: t.x, y: t.y, type: t.type, elite: t.elite, t: t.t, max: t.max };
      })
    };
  }

  function deserializeGame(obj) {
    if (!obj || obj.v !== 1) throw new Error('deserialize: bad version');
    var api = NR.createGame(obj.seed >>> 0);
    var s = api.state;
    s.eid = int(obj.eid, 'eid', 1, 1e9);
    s.tick = int(obj.tick, 'tick', 0, 1e9);
    s.time = num(obj.time, 'time');
    if (PHASES.indexOf(obj.phase) < 0) throw new Error('deserialize: phase ' + obj.phase);
    s.phase = obj.phase;
    if (obj.prevPhase !== null && obj.prevPhase !== undefined) {
      if (PHASES.indexOf(obj.prevPhase) < 0) throw new Error('deserialize: prevPhase');
      s.prevPhase = obj.prevPhase;
    }
    s.wave = int(obj.wave, 'wave', 1, NR.CONFIG.wave.win);
    s.budget = int(obj.budget, 'budget', -10, 1e6); // queue cost can legitimately overshoot by a few points
    s.spawnT = num(obj.spawnT, 'spawnT');
    if (s.spawnT < -1 || s.spawnT > 60) throw new Error('deserialize: spawnT out of range');
    s.credits = int(obj.credits, 'credits', 0, 1e9);
    s.score = num(obj.score, 'score');
    s.kills = int(obj.kills, 'kills', 0, 1e9);
    s.pity = int(obj.pity, 'pity', 0, NR.CONFIG.economy.pityOffers);
    s.rerollsThisOffer = int(obj.rerollsThisOffer, 'rerollsThisOffer', 0, 1e6);
    s.timeSinceDamage = num(obj.timeSinceDamage, 'timeSinceDamage');

    for (var u = 0; u < UPGRADES.length; u++) {
      var id = UPGRADES[u].id;
      if (!obj.up || !Number.isInteger(obj.up[id])) throw new Error('deserialize: up.' + id);
      if (obj.up[id] < 0 || obj.up[id] > UPGRADES[u].max) throw new Error('deserialize: up.' + id + ' range');
      s.up[id] = obj.up[id];
    }

    var p = obj.player, sp = s.player;
    ['x', 'y', 'r', 'hp', 'maxHp', 'speed', 'aimX', 'aimY', 'fireCd', 'dashCd', 'dashT', 'dx', 'dy', 'inv', 'vx', 'vy']
      .forEach(function (k) { sp[k] = num(p ? p[k] : undefined, 'player.' + k); });
    if (sp.hp < 0 || sp.hp > sp.maxHp) throw new Error('deserialize: player.hp bounds');
    var aimLen = Math.sqrt(sp.aimX * sp.aimX + sp.aimY * sp.aimY);
    if (aimLen < 0.99 || aimLen > 1.01) throw new Error('deserialize: aim not unit length');

    if (!Array.isArray(obj.enemies) || !Array.isArray(obj.bullets) ||
        !Array.isArray(obj.orbs) || !Array.isArray(obj.telegraphs)) throw new Error('deserialize: arrays missing');
    var seenIds = {};
    s.enemies = obj.enemies.map(function (e, i) {
      if (ETYPES.indexOf(e.type) < 0) throw new Error('deserialize: enemy type');
      var out = {
        id: int(e.id, 'enemy.id', 1, 1e9), type: e.type,
        x: num(e.x, 'enemy.x'), y: num(e.y, 'enemy.y'),
        r: num(e.r, 'enemy.r'), hp: num(e.hp, 'enemy.hp'), maxHp: num(e.maxHp, 'enemy.maxHp'),
        speed: num(e.speed, 'enemy.speed'),
        dmg: num(e.dmg, 'enemy.dmg'), elite: bool(e.elite, 'enemy.elite'),
        fireT: num(e.fireT, 'enemy.fireT'), touchT: num(e.touchT, 'enemy.touchT'),
        flash: num(e.flash, 'enemy.flash'),
        pursuitT: num(e.pursuitT, 'enemy.pursuitT')
      };
      if (out.hp <= 0) throw new Error('deserialize: dead enemy');
      if (out.hp > out.maxHp) throw new Error('deserialize: enemy healed past maxHp');
      if (seenIds[out.id]) throw new Error('deserialize: duplicate enemy id ' + out.id);
      seenIds[out.id] = true;
      if (out.x < out.r - 0.01 || out.x > NR.WIDTH - out.r + 0.01 ||
          out.y < out.r - 0.01 || out.y > NR.HEIGHT - out.r + 0.01) throw new Error('deserialize: enemy bounds');
      return out;
    });
    s.bullets = obj.bullets.map(function (b) {
      if (!Array.isArray(b.hit)) throw new Error('deserialize: bullet.hit');
      var dmg = num(b.dmg, 'bullet.dmg');
      if (dmg <= 0) throw new Error('deserialize: bullet dmg must be positive');
      return {
        x: num(b.x, 'bullet.x'), y: num(b.y, 'bullet.y'),
        vx: num(b.vx, 'bullet.vx'), vy: num(b.vy, 'bullet.vy'),
        r: num(b.r, 'bullet.r'), life: num(b.life, 'bullet.life'),
        foe: bool(b.foe, 'bullet.foe'), dmg: dmg,
        pierce: int(b.pierce, 'bullet.pierce', 0, 10),
        hit: b.hit.map(function (h) { return int(h, 'bullet.hitItem', 1, 1e9); })
      };
    });
    s.orbs = obj.orbs.map(function (o) {
      return { x: num(o.x, 'orb.x'), y: num(o.y, 'orb.y'), vx: num(o.vx, 'orb.vx'),
        vy: num(o.vy, 'orb.vy'), value: int(o.value, 'orb.value', 1, 1e6), r: num(o.r, 'orb.r') };
    });
    s.telegraphs = obj.telegraphs.map(function (t) {
      if (ETYPES.indexOf(t.type) < 0) throw new Error('deserialize: telegraph type');
      return { x: num(t.x, 'tg.x'), y: num(t.y, 'tg.y'), type: t.type,
        elite: bool(t.elite, 'tg.elite'), t: num(t.t, 'tg.t'), max: num(t.max, 'tg.max') };
    });

    if (obj.offers !== undefined && obj.offers !== null) {
      if (!Array.isArray(obj.offers)) throw new Error('deserialize: offers');
      s.offers = obj.offers.map(function (of) {
        var def = null;
        for (var q = 0; q < UPGRADES.length; q++) if (UPGRADES[q].id === of.id) def = UPGRADES[q];
        if (!def) throw new Error('deserialize: offer id');
        if (NR.RARITY[of.rarity] === undefined) throw new Error('deserialize: offer rarity');
        return { id: of.id, name: String(of.name), desc: String(of.desc),
          rarity: of.rarity, levels: int(of.levels, 'offer.levels', 1, 3) };
      });
      if (s.phase === 'upgrade' && s.offers.length === 0) throw new Error('deserialize: upgrade phase needs offers');
    }

    if (obj.hints) {
      ['fire', 'dash', 'orb', 'upgrade'].forEach(function (k) {
        if (typeof obj.hints[k] !== 'boolean') throw new Error('deserialize: hints.' + k);
        s.hints[k] = obj.hints[k];
      });
    }
    s.rng.a = int(obj.rngA, 'rngA', 0, 4294967295) >>> 0;

    var viol = checkInvariants(s);
    if (viol.length) throw new Error('deserialize: invariant violations: ' + viol.join('; '));
    return api;
  }

  NR.checkInvariants = checkInvariants;
  NR.serializeGame = serializeGame;
  NR.deserializeGame = deserializeGame;
})(typeof globalThis !== 'undefined' ? globalThis : window);
