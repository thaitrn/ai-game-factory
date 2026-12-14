// Neon Rift - pure game logic. No DOM/Canvas. Node-loadable: globalThis.PROTO.createGame(seed).
// update(input) advances one 60 Hz tick. input = {up,down,left,right,ax,ay,fire,dash,pickUpgrade,reroll}.
'use strict';
(function () {
  const W = 960, H = 600, TICK = 1 / 60;
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const UPGRADES = [
    { id: 'fireRate', name: 'FIRE RATE', desc: '+15% fire speed', max: 6 },
    { id: 'damage', name: 'DAMAGE', desc: '+25% bullet damage', max: 6 },
    { id: 'speed', name: 'MOVE SPEED', desc: '+12% move speed', max: 5 },
    { id: 'pierce', name: 'PIERCE', desc: 'bullets pierce +1 enemy', max: 3 },
    { id: 'maxHp', name: 'MAX HP', desc: '+25 max HP, heal 25', max: 5 },
    { id: 'dashCd', name: 'DASH CD', desc: '-15% dash cooldown', max: 4 },
  ];
  const ETYPES = {
    chaser:   { r: 11, hp: 18, speed: 120, dmg: 12, cost: 1, score: 10, credits: 3 },
    shooter:  { r: 12, hp: 26, speed: 88,  dmg: 10, cost: 2, score: 20, credits: 5 },
    splitter: { r: 16, hp: 42, speed: 70,  dmg: 16, cost: 3, score: 25, credits: 6 },
    mini:     { r: 8,  hp: 9,  speed: 140, dmg: 6,  cost: 0, score: 5,  credits: 1 },
  };
  function createGame(seed) {
    const rng = mulberry32(seed);
    let eid = 1;
    const G = {
      tick: 0, phase: 'playing', wave: 1, budget: 4 + 3, spawnT: 0.5,
      credits: 0, score: 0, rerollCost: 25,
      player: { x: W / 2, y: H / 2, r: 12, hp: 100, maxHp: 100, speed: 220,
        aimX: 1, aimY: 0, fireCd: 0, dashCd: 0, dashT: 0, dx: 0, dy: 0, inv: 0 },
      enemies: [], bullets: [], orbs: [],
      up: { fireRate: 0, damage: 0, speed: 0, pierce: 0, maxHp: 0, dashCd: 0 },
      offers: [],
    };
    function spawnEnemy(type, x, y) {
      const t = ETYPES[type];
      const hp = Math.round(t.hp * (1 + 0.08 * (G.wave - 1)));
      G.enemies.push({ id: eid++, type, x, y, r: t.r, hp, maxHp: hp,
        speed: t.speed * (1 + 0.02 * (G.wave - 1)), dmg: t.dmg,
        fireT: 0.7 + rng() * 0.9, touchT: 0, flash: 0 });
    }
    function spawnAtEdge(type) {
      const e = rng();
      let x, y;
      if (e < 0.5) { x = 30 + rng() * (W - 60); y = e < 0.25 ? 26 : H - 26; }
      else { x = e < 0.75 ? 26 : W - 26; y = 30 + rng() * (H - 60); }
      spawnEnemy(type, x, y);
    }
    function pickType() {
      const n = G.wave, r = rng();
      if (n >= 3 && r < 0.2) return 'splitter';
      if (n >= 2 && r < 0.5) return 'shooter';
      return 'chaser';
    }
    function rollOffers() {
      const pool = UPGRADES.filter(u => G.up[u.id] < u.max);
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        const tmp = pool[i]; pool[i] = pool[j]; pool[j] = tmp;
      }
      G.offers = pool.slice(0, 3);
    }
    function rollOrb(x, y, value) {
      const a = rng() * Math.PI * 2, s = 60 + rng() * 90;
      G.orbs.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, value, r: 5 });
    }
    function damagePlayer(dmg) {
      const p = G.player;
      if (p.inv > 0 || p.dashT > 0) return false;
      p.hp -= dmg; p.inv = 0.5;
      if (p.hp <= 0) { p.hp = 0; G.phase = 'gameover'; }
      return true;
    }
    function killEnemy(e) {
      const t = ETYPES[e.type];
      G.score += t.score;
      rollOrb(e.x, e.y, t.credits);
      if (e.type === 'splitter') for (let i = 0; i < 2; i++) {
        const a = rng() * Math.PI * 2;
        spawnEnemy('mini', e.x + Math.cos(a) * 14, e.y + Math.sin(a) * 14);
      }
    }
    function nextWave() {
      G.wave++; G.budget = 4 + 3 * G.wave; G.spawnT = 0.6; G.phase = 'playing';
    }
    function clearWave() {
      G.score += 50 + 25 * G.wave;
      G.credits += 10 + 2 * G.wave;
      if (G.wave >= 15) { G.phase = 'win'; return; }
      rollOffers();
      if (G.offers.length === 0) nextWave();
      else G.phase = 'upgrade';
    }
    function applyUpgrade(i) {
      const u = G.offers[i];
      if (!u) return;
      G.up[u.id]++;
      if (u.id === 'maxHp') {
        G.player.maxHp += 25;
        G.player.hp = Math.min(G.player.maxHp, G.player.hp + 25);
      }
      G.offers = [];
      nextWave();
    }
    function reroll() {
      if (G.credits < G.rerollCost) return;
      G.credits -= G.rerollCost;
      rollOffers();
    }
    function update(input) {
      input = input || {};
      G.tick++;
      if (G.phase === 'upgrade') {
        if (input.reroll) reroll();
        const pi = input.pickUpgrade;
        if (typeof pi === 'number' && pi >= 0 && pi < G.offers.length) applyUpgrade(pi);
        return;
      }
      if (G.phase !== 'playing') return;
      const p = G.player;
      const al = Math.hypot(input.ax || 0, input.ay || 0);
      if (al > 0.001) { p.aimX = (input.ax || 0) / al; p.aimY = (input.ay || 0) / al; }
      let mx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      let my = (input.down ? 1 : 0) - (input.up ? 1 : 0);
      const ml = Math.hypot(mx, my);
      if (ml > 0) { mx /= ml; my /= ml; }
      p.dashCd = Math.max(0, p.dashCd - TICK);
      p.inv = Math.max(0, p.inv - TICK);
      if (input.dash && p.dashCd <= 0 && p.dashT <= 0) {
        p.dashT = 0.18; p.dashCd = 1.2 * Math.pow(0.85, G.up.dashCd);
        if (ml > 0) { p.dx = mx; p.dy = my; } else { p.dx = p.aimX; p.dy = p.aimY; }
      }
      if (p.dashT > 0) {
        p.dashT -= TICK;
        p.x += p.dx * 700 * TICK; p.y += p.dy * 700 * TICK;
      } else {
        const spd = p.speed * (1 + 0.12 * G.up.speed);
        p.x += mx * spd * TICK; p.y += my * spd * TICK;
      }
      p.x = Math.max(p.r, Math.min(W - p.r, p.x)); p.y = Math.max(p.r, Math.min(H - p.r, p.y));
      p.fireCd = Math.max(0, p.fireCd - TICK);
      if (input.fire && p.fireCd <= 0) {
        p.fireCd = 0.22 * Math.pow(0.87, G.up.fireRate);
        G.bullets.push({ x: p.x + p.aimX * 14, y: p.y + p.aimY * 14,
          vx: p.aimX * 520, vy: p.aimY * 520, r: 4, life: 1, foe: false,
          dmg: 12 * (1 + 0.25 * G.up.damage), pierce: G.up.pierce, hit: [] });
      }
      if (G.budget > 0) {
        G.spawnT -= TICK;
        while (G.spawnT <= 0 && G.budget > 0) {
          let n = 1 + (rng() < 0.4 ? 1 : 0);
          while (n-- > 0 && G.budget > 0) {
            const type = pickType();
            G.budget -= ETYPES[type].cost;
            spawnAtEdge(type);
          }
          G.spawnT += 0.65 + rng() * 0.55;
        }
      }
      for (const e of G.enemies) {
        const dx = p.x - e.x, dy = p.y - e.y;
        const d = Math.hypot(dx, dy) || 1;
        e.flash = Math.max(0, e.flash - TICK);
        e.touchT = Math.max(0, e.touchT - TICK);
        if (e.type === 'shooter') {
          const band = d > 260 ? 1 : (d < 200 ? -1 : 0);
          const strafe = Math.sin((G.tick + e.id * 37) / 42);
          e.x += (dx / d) * band * e.speed * TICK - (dy / d) * strafe * e.speed * 0.6 * TICK;
          e.y += (dy / d) * band * e.speed * TICK + (dx / d) * strafe * e.speed * 0.6 * TICK;
          e.fireT -= TICK;
          if (e.fireT <= 0 && d < 520) {
            e.fireT = 1.4;
            G.bullets.push({ x: e.x, y: e.y, vx: (dx / d) * 240, vy: (dy / d) * 240,
              r: 5, life: 3, foe: true, dmg: e.dmg, pierce: 0, hit: [] });
          }
        } else {
          e.x += (dx / d) * e.speed * TICK;
          e.y += (dy / d) * e.speed * TICK;
        }
        if (d < e.r + p.r && e.touchT <= 0 && damagePlayer(e.dmg)) e.touchT = 0.6;
      }
      const dead = [];
      for (const b of G.bullets) {
        b.x += b.vx * TICK; b.y += b.vy * TICK;
        b.life -= TICK;
        if (b.life <= 0 || b.x < -20 || b.x > W + 20 || b.y < -20 || b.y > H + 20) { dead.push(b); continue; }
        if (b.foe) {
          if (Math.hypot(b.x - p.x, b.y - p.y) < b.r + p.r && damagePlayer(b.dmg)) dead.push(b);
        } else {
          for (const e of G.enemies) {
            if (b.hit.indexOf(e.id) >= 0) continue;
            if (Math.hypot(b.x - e.x, b.y - e.y) >= b.r + e.r) continue;
            e.hp -= b.dmg; e.flash = 0.1;
            b.hit.push(e.id);
            if (e.hp <= 0) killEnemy(e);
            if (b.hit.length > b.pierce) { dead.push(b); break; }
          }
        }
      }
      G.bullets = G.bullets.filter(b => dead.indexOf(b) < 0);
      G.enemies = G.enemies.filter(e => e.hp > 0);
      for (const o of G.orbs) {
        const dx = p.x - o.x, dy = p.y - o.y;
        const d = Math.hypot(dx, dy) || 1;
        o.vx *= 0.92; o.vy *= 0.92;
        if (d < 150) { const sp = 120 + (150 - d) * 2.5; o.vx = (dx / d) * sp; o.vy = (dy / d) * sp; }
        o.x += o.vx * TICK; o.y += o.vy * TICK;
        if (d < p.r + o.r) { G.credits += o.value; o.got = true; }
      }
      G.orbs = G.orbs.filter(o => !o.got);
      if (G.budget <= 0 && G.enemies.length === 0) clearWave();
    }
    function getState() {
      return {
        tick: G.tick, phase: G.phase, wave: G.wave, budget: G.budget,
        credits: G.credits, score: G.score, rerollCost: G.rerollCost,
        up: G.up, offers: G.offers, player: G.player, enemies: G.enemies,
        bullets: G.bullets, orbs: G.orbs,
      };
    }
    return { update, getState, reroll, pickUpgrade: applyUpgrade };
  }
  globalThis.PROTO = { createGame, WIDTH: W, HEIGHT: H, UPGRADES };
  if (typeof module !== 'undefined' && module.exports) module.exports = { createGame };
})();