'use strict';
// regression.test.js — BUG_REGRESSION_CATALOG as executable tests.
// Each entry replays a deterministic scenario; if one starts failing, a real regression exists.
const { ok, eq, approx } = require('./t');
const bots = require('./bots');

const CATALOG = [];

// REG-001: rerolling without enough credits must never push credits negative.
CATALOG.push({
  id: 'REG-001', title: 'reroll cannot make credits negative',
  run(NR) {
    const game = NR.createGame(101);
    const s = game.state;
    s.player.maxHp = 1e6; s.player.hp = 1e6;
    let reached = false;
    for (let t = 0; t < 14400 && !reached; t++) {
      if (s.phase === 'upgrade') reached = true;
      else { game.update(bots.STRATEGIES.aggressive(s)); game.drainEvents(); }
    }
    ok(reached, 'never reached upgrade phase');
    s.credits = 5;
    let rerolled = 0;
    for (let i = 0; i < 5; i++) {
      if (NR.Economy.reroll(s)) rerolled++;
      ok(s.credits >= 0, 'credits went negative via reroll');
    }
    eq(rerolled, 0, 'reroll succeeded despite insufficient credits');
    eq(s.credits, 5, 'credits changed on failed reroll');
  }
});

// REG-002: out-of-range upgrade picks are ignored without side effects.
CATALOG.push({
  id: 'REG-002', title: 'invalid upgrade pick index ignored',
  run(NR) {
    const game = NR.createGame(102);
    const s = game.state;
    s.player.maxHp = 1e6; s.player.hp = 1e6;
    let reached = false;
    for (let t = 0; t < 14400 && !reached; t++) {
      if (s.phase === 'upgrade') reached = true;
      else { game.update(bots.STRATEGIES.aggressive(s)); game.drainEvents(); }
    }
    ok(reached, 'never reached upgrade phase');
    const before = NR.hashGame(s);
    NR.Economy.choose(s, -1);
    NR.Economy.choose(s, 3);
    NR.Economy.choose(s, 99);
    eq(NR.hashGame(s), before, 'invalid picks mutated state');
    ok(NR.Economy.choose(s, 0), 'valid pick rejected after invalid ones');
  }
});

// REG-003: after gameover the world freezes — dead entities never act.
CATALOG.push({
  id: 'REG-003', title: 'gameover freezes gameplay state',
  run(NR) {
    const game = NR.createGame(103);
    const s = game.state;
    // force a quick, deterministic death: minimal hp, enemies chew through iframes
    s.player.hp = 1; s.player.maxHp = 1;
    let died = false;
    for (let t = 0; t < 14400 && !died; t++) {
      game.update({ fire: true, ax: Math.cos(t / 20), ay: Math.sin(t / 20) });
      game.drainEvents();
      if (s.phase === 'gameover') died = true;
    }
    ok(died, 'player did not die with 1 hp in 14400 ticks');
    const frozen = {
      enemies: s.enemies.length, bullets: s.bullets.length, orbs: s.orbs.length,
      px: s.player.x, py: s.player.y, wave: s.wave, credits: s.credits
    };
    for (let t = 0; t < 600; t++) {
      game.update({ fire: true, dash: true, ax: 1, ay: 0, pickUpgrade: 0, reroll: true });
      game.drainEvents();
    }
    eq(s.enemies.length, frozen.enemies, 'enemies moved after gameover');
    eq(s.bullets.length, frozen.bullets, 'bullets moved after gameover');
    eq(s.orbs.length, frozen.orbs, 'orbs moved after gameover');
    approx(s.player.x, frozen.px, 0.0001, 'player moved after gameover');
    approx(s.player.y, frozen.py, 0.0001, 'player moved after gameover');
    eq(s.wave, frozen.wave, 'wave changed after gameover');
    eq(s.credits, frozen.credits, 'credits changed after gameover');
  }
});

// REG-004: player can never leave the arena, even spamming dash into a wall.
CATALOG.push({
  id: 'REG-004', title: 'wall clamp holds under dash spam',
  run(NR) {
    const game = NR.createGame(104);
    const s = game.state;
    for (let t = 0; t < 3600; t++) {
      game.update({ right: true, down: true, dash: true, fire: false });
      game.drainEvents();
      const p = s.player;
      if (p.x < p.r - 0.001 || p.x > NR.WIDTH - p.r + 0.001 ||
          p.y < p.r - 0.001 || p.y > NR.HEIGHT - p.r + 0.001) {
        throw new Error('player escaped arena at tick ' + t + ': ' + p.x + ',' + p.y);
      }
      if (!isFinite(p.x) || !isFinite(p.y)) throw new Error('player NaN at tick ' + t);
    }
    approx(s.player.x, NR.WIDTH - s.player.r, 0.01, 'player should rest at right wall');
    approx(s.player.y, NR.HEIGHT - s.player.r, 0.01, 'player should rest at bottom wall');
  }
});

// REG-005: splitter death spawns exactly 2 minis, clamped inside the arena, no dead enemies linger.
CATALOG.push({
  id: 'REG-005', title: 'splitter minis clamped in bounds; no dead enemy lingers',
  run(NR) {
    const game = NR.createGame(105);
    const s = game.state;
    s.enemies.length = 0; s.bullets.length = 0; s.telegraphs.length = 0; s.orbs.length = 0;
    s.budget = -1; // suppress spawns
    NR.Entities.spawnEnemy(s, 'splitter', 3, 3, false);
    const sp = s.enemies[0];
    sp.hp = 1;
    s.bullets.push({ x: sp.x, y: sp.y, vx: 0, vy: 0, r: 40, life: 1, foe: false,
      dmg: 100, pierce: 0, hit: [] });
    game.update({});
    game.drainEvents();
    const minis = s.enemies.filter(e => e.type === 'mini');
    eq(minis.length, 2, 'splitter did not spawn exactly 2 minis');
    for (const m of minis) {
      ok(m.x >= m.r - 0.001 && m.x <= NR.WIDTH - m.r + 0.001, 'mini x out of bounds');
      ok(m.y >= m.r - 0.001 && m.y <= NR.HEIGHT - m.r + 0.001, 'mini y out of bounds');
      ok(m.hp > 0, 'mini spawned dead');
    }
    for (const e of s.enemies) ok(e.hp > 0, 'dead enemy lingered in list');
  }
});

// REG-006: entity ids stay unique (same-tick duplicates) and never get reused (strictly
// increasing fresh ids) — an id collision would corrupt bullet hit memory.
CATALOG.push({
  id: 'REG-006', title: 'enemy ids unique per tick and never reused across ticks',
  run(NR) {
    const r = bots.runStrategy(NR, 'aggressive', 106, { capTicks: 5000, sampleEvery: 100, god: true });
    const game = NR.createGame(106);
    const s = game.state;
    s.player.maxHp = 1e6; s.player.hp = 1e6;
    const everSeen = new Set();
    let maxId = 0;
    for (let t = 0; t < 5000; t++) {
      game.update(bots.STRATEGIES.aggressive(s));
      game.drainEvents();
      const perTick = new Set();
      for (const e of s.enemies) {
        if (perTick.has(e.id)) throw new Error('same-tick duplicate enemy id ' + e.id + ' at tick ' + t);
        perTick.add(e.id);
        if (!everSeen.has(e.id)) {
          if (e.id <= maxId) throw new Error('enemy id reused: ' + e.id + ' (max seen ' + maxId + ') at tick ' + t);
          maxId = e.id;
          everSeen.add(e.id);
        }
      }
    }
    ok(r.violations.length === 0, 'invariant violations: ' + r.violations[0]);
  }
});

// REG-007: wave counter never decreases under hostile fuzz.
CATALOG.push({
  id: 'REG-007', title: 'wave monotone under fuzz',
  run(NR) {
    const game = NR.createGame(107);
    const s = game.state;
    let prev = s.wave;
    for (let t = 0; t < 3000; t++) {
      game.update({
        up: Math.random() < 0.3, down: Math.random() < 0.3,
        left: Math.random() < 0.3, right: Math.random() < 0.3,
        ax: Math.random() < 0.05 ? NaN : Math.random() * 2 - 1,
        ay: Math.random() < 0.05 ? NaN : Math.random() * 2 - 1,
        fire: true, dash: Math.random() < 0.3,
        pickUpgrade: Math.random() < 0.2 ? 0 : -1, reroll: Math.random() < 0.3
      });
      game.drainEvents();
      if (s.wave < prev) throw new Error('wave decreased ' + prev + ' -> ' + s.wave + ' at tick ' + t);
      prev = s.wave;
    }
  }
});

// REG-008: offers never include a maxed-out upgrade.
CATALOG.push({
  id: 'REG-008', title: 'offers exclude maxed upgrades',
  run(NR) {
    const game = NR.createGame(108);
    const s = game.state;
    s.player.maxHp = 1e6; s.player.hp = 1e6;
    let cycles = 0;
    for (let t = 0; t < 30000 && cycles < 4; t++) {
      if (s.phase === 'upgrade') {
        for (const of of s.offers) {
          const def = NR.UPGRADES.find(u => u.id === of.id);
          ok(def, 'offer with unknown id ' + of.id);
          ok(s.up[of.id] < def.max, 'offer for maxed upgrade ' + of.id);
          ok(of.levels >= 1 && of.levels <= 3, 'offer levels out of range');
        }
        NR.Economy.choose(s, 0);
        cycles++;
      } else {
        game.update(bots.STRATEGIES.aggressive(s));
        game.drainEvents();
      }
    }
    ok(cycles >= 2, 'only ' + cycles + ' upgrade cycles in 30000 ticks');
  }
});

// REG-009: pity counter stays bounded even when the player declines guaranteed epics.
// Found by the 10k-run chaos sim (pity=13 with kiter strategy); fixed by resetting pity
// when the guaranteed epic is presented.
CATALOG.push({
  id: 'REG-009', title: 'pity bounded to [0, pityOffers] while declining epics',
  run(NR) {
    const game = NR.createGame(109);
    const s = game.state;
    s.player.maxHp = 1e6; s.player.hp = 1e6;
    let cycles = 0;
    for (let t = 0; t < 30000 && cycles < 10; t++) {
      if (s.phase === 'upgrade') {
        ok(s.pity >= 0 && s.pity <= NR.CONFIG.economy.pityOffers,
          'pity out of bounds: ' + s.pity + ' at cycle ' + cycles);
        // deliberately decline slot 0 (the possible guaranteed epic) when a later slot exists
        NR.Economy.choose(s, s.offers.length > 1 ? 1 : 0);
        cycles++;
      } else {
        game.update(bots.STRATEGIES.aggressive(s));
        game.drainEvents();
      }
      ok(s.pity <= NR.CONFIG.economy.pityOffers, 'pity exceeded cap: ' + s.pity + ' at tick ' + t);
    }
    ok(cycles >= 5, 'only ' + cycles + ' upgrade cycles exercised');
  }
});

module.exports.run = function (NR) {
  for (const entry of CATALOG) {
    entry.run(NR);
    console.log('PASS  ' + entry.id + '  ' + entry.title);
  }
  console.log('--- ' + CATALOG.length + ' regression scenarios, all green');
};
module.exports.CATALOG = CATALOG;
