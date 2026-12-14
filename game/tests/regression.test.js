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

// REG-010: browser aim path — absolute mouse coords through Input.snapshot(origin) must
// produce a delta that steers bullets TOWARD the cursor. Repro of QA BLOCKER C-1/F-1.
CATALOG.push({
  id: 'REG-010', title: 'absolute mouse aim converts to player-relative direction',
  run(NR) {
    // Load the real browser input module with DOM stubs (never touched by the suite before).
    const fs = require('fs');
    const path = require('path');
    const vm = require('vm');
    const handlers = {};
    const fakeWindow = { addEventListener: (t, fn) => { handlers[t] = fn; } };
    const fakeCanvas = {
      getBoundingClientRect: () => ({ left: 0, top: 0, width: NR.WIDTH, height: NR.HEIGHT }),
      addEventListener: (t, fn) => { handlers['canvas:' + t] = fn; }
    };
    const savedWindow = globalThis.window;
    globalThis.window = fakeWindow;
    let input;
    try {
      vm.runInThisContext(fs.readFileSync(path.join(__dirname, '..', 'src', '10_input.js'), 'utf8'),
        { filename: '10_input.js' });
      input = NR.Input.attach(fakeCanvas); // attach while the stub window is installed
    } finally { globalThis.window = savedWindow; }
    // cursor up-left of a player sitting bottom-right (the exact probe QA used)
    handlers.mousemove({ clientX: 100, clientY: 100 });
    const snap = input.snapshot(900, 560);
    approx(snap.ax, -800, 0.001, 'aim delta x');
    approx(snap.ay, -460, 0.001, 'aim delta y');
    // through the core: bullet must fly up-left (negative x and y velocity)
    const game = NR.createGame(110);
    const s = game.state;
    s.enemies.length = 0; s.telegraphs.length = 0; s.budget = -1;
    game.update({ fire: true, ax: snap.ax, ay: snap.ay });
    game.drainEvents();
    const b = s.bullets[0];
    ok(b, 'no bullet fired');
    ok(b.vx < 0 && b.vy < 0, 'bullet flew away from cursor: vx=' + b.vx + ' vy=' + b.vy);
    const vd = Math.hypot(b.vx, b.vy);
    const dot = (b.vx / vd) * (snap.ax / Math.hypot(snap.ax, snap.ay)) +
                (b.vy / vd) * (snap.ay / Math.hypot(snap.ax, snap.ay));
    ok(dot > 0.999, 'bullet direction not aligned with cursor: dot=' + dot);
  }
});

// REG-011: hostile negative-dmg bullets can neither heal enemies nor the player (QA C-2 #10).
CATALOG.push({
  id: 'REG-011', title: 'negative bullet dmg cannot heal enemy or player',
  run(NR) {
    const game = NR.createGame(111);
    const s = game.state;
    s.enemies.length = 0; s.telegraphs.length = 0; s.orbs.length = 0; s.budget = 0;
    NR.Entities.spawnEnemy(s, 'chaser', 480, 300, false);
    const e = s.enemies[0];
    e.hp = 10;
    s.bullets.push({ x: e.x, y: e.y, vx: 0, vy: 0, r: 40, life: 1, foe: false,
      dmg: -100, pierce: 0, hit: [] });
    const viol = NR.checkInvariants(s);
    ok(viol.some(v => v.indexOf('bullet dmg') >= 0), 'checker did not flag negative dmg');
    game.update({});
    game.drainEvents();
    approx(e.hp, 10, 0.001, 'enemy healed by negative dmg');
    ok(e.hp <= e.maxHp, 'enemy hp exceeded maxHp');
    // player side: hostile foe bullet with negative dmg must not heal
    s.player.hp = 50;
    s.bullets.push({ x: s.player.x, y: s.player.y, vx: 0, vy: 0, r: 40, life: 1, foe: true, dmg: -50, pierce: 0, hit: [] });
    s.player.inv = 0; s.player.dashT = 0;
    game.update({});
    game.drainEvents();
    approx(s.player.hp, 50, 0.001, 'player healed by negative dmg');
    // and deserialize rejects the tampered payload outright
    const snap = NR.serializeGame(s);
    snap.bullets.push({ x: 10, y: 10, vx: 0, vy: 0, r: 4, life: 1, foe: false, dmg: -3, pierce: 0, hit: [] });
    let threw = false;
    try { NR.deserializeGame(snap); } catch (err) { threw = err.message.indexOf('dmg') >= 0; }
    ok(threw, 'deserialize accepted negative bullet dmg');
  }
});

// REG-012: duplicate enemy ids are flagged by the checker and rejected by deserialize (QA C-2 #9).
CATALOG.push({
  id: 'REG-012', title: 'duplicate enemy ids detected',
  run(NR) {
    const game = NR.createGame(112);
    const s = game.state;
    NR.Entities.spawnEnemy(s, 'chaser', 100, 100, false);
    NR.Entities.spawnEnemy(s, 'chaser', 200, 200, false);
    s.enemies[1].id = s.enemies[0].id;
    const viol = NR.checkInvariants(s);
    ok(viol.some(v => v.indexOf('duplicate enemy id') >= 0), 'checker missed duplicate id');
    const snap = NR.serializeGame(s);
    let threw = false;
    try { NR.deserializeGame(snap); } catch (err) { threw = err.message.indexOf('duplicate') >= 0; }
    ok(threw, 'deserialize accepted duplicate ids');
  }
});

// REG-013: wave boot param clamped to [1, win] (QA C-3/F-3).
CATALOG.push({
  id: 'REG-013', title: 'wave boot param clamped',
  run(NR) {
    eq(NR.createGame(113, { wave: 999 }).state.wave, NR.CONFIG.wave.win, 'wave 999 not clamped');
    eq(NR.createGame(113, { wave: 16 }).state.wave, NR.CONFIG.wave.win, 'wave 16 not clamped');
    eq(NR.createGame(113, { wave: 1e9 }).state.wave, NR.CONFIG.wave.win, 'wave 1e9 not clamped');
    eq(NR.createGame(113, { wave: -5 }).state.wave, 1, 'negative wave');
    eq(NR.createGame(113, { wave: 7 }).state.wave, 7, 'legit wave 7 broken');
    ok(NR.checkInvariants(NR.createGame(113, { wave: 999 }).state).length === 0, 'clamped boot state violates invariants');
  }
});

// REG-014: non-unit aim and out-of-range spawnT rejected by deserialize (QA C-2 #11/#12).
CATALOG.push({
  id: 'REG-014', title: 'tampered aim/spawnT rejected',
  run(NR) {
    const snap = NR.serializeGame(NR.createGame(114).state);
    snap.player.aimX = 7; snap.player.aimY = 0;
    let a = false;
    try { NR.deserializeGame(snap); } catch (err) { a = err.message.indexOf('aim') >= 0; }
    ok(a, 'deserialize accepted non-unit aim');
    const snap2 = NR.serializeGame(NR.createGame(114).state);
    snap2.spawnT = 1e9;
    let b = false;
    try { NR.deserializeGame(snap2); } catch (err) { b = err.message.indexOf('spawnT') >= 0; }
    ok(b, 'deserialize accepted spawnT=1e9');
  }
});

// REG-015: while the alive-cap blocks spawning, spawnT is untouched (no drift toward an
// instant-burst state), and the checker's spawnT bound holds (QA C-2 soft-lock probe).
CATALOG.push({
  id: 'REG-015', title: 'spawnT stable under alive-cap block and bounded overall',
  run(NR) {
    const game = NR.createGame(115);
    const s = game.state;
    s.player.maxHp = 1e6; s.player.hp = 1e6;
    for (let i = 0; i < 100; i++) NR.Entities.spawnEnemy(s, 'chaser', 100 + i, 100, false);
    s.enemies.forEach(e => { e.hp = 1e9; e.maxHp = 1e9; }); // never die → cap stays saturated
    ok(s.enemies.length + s.telegraphs.length >= NR.CONFIG.wave.maxAlive, 'test setup below cap');
    for (let t = 0; t < 2000; t++) {
      game.update({ fire: false });
      game.drainEvents();
      ok(s.spawnT === 0.5, 'spawnT drifted while cap-blocked: ' + s.spawnT + ' at tick ' + t);
      ok(s.spawnT >= -1 && s.spawnT <= 60, 'spawnT outside bounds: ' + s.spawnT);
    }
    ok(NR.checkInvariants(s).length === 0, 'invariants flagged blocked state');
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
