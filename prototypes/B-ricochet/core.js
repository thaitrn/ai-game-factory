'use strict';
// Ricochet prototype - pure simulation, no DOM. Node 24: globalThis.PROTO.createGame(seed)
(function () {
  function mulberry32(a) {
    const f = function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    Object.defineProperty(f, 'a', { get: function () { return a; } });
    return f;
  }
  function hashSeed(seed, salt) {
    let h = (seed ^ 0x9E3779B9) | 0;
    h = (Math.imul(h ^ salt, 0x85EBCA6B) ^ Math.imul(salt, 0xC2B2AE35)) | 0;
    h = Math.imul(h ^ (h >>> 13), 0x27D4EB2F) | 0;
    return (h ^ (h >>> 16)) >>> 0;
  }

  const TILE = 40, COLS = 24, ROWS = 15, W = COLS * TILE, H = ROWS * TILE;
  const TICK = 1 / 60;
  const BULLET_SPEED = 480;               // px/s, constant for every bullet
  const MAX_BOUNCES = 3;                  // survives 3 ricochets, dies on 4th wall contact
  const BULLET_R = 4, CRYSTAL_R = 13;
  const BLAST_R = 80;                     // px, inclusive chain radius (BFS)
  const LEVELS = 8, CLEAR_DELAY = 120;    // ticks before a cleared level auto-advances
  const EPS = 0.01;
  const CANNON_TX = 12, CANNON_TY = 13;
  const CANNON_X = CANNON_TX * TILE + TILE / 2, CANNON_Y = CANNON_TY * TILE + TILE / 2;

  function wallAt(g, tx, ty) {
    return tx < 0 || ty < 0 || tx >= COLS || ty >= ROWS || g.grid[ty * COLS + tx] === 1;
  }

  function genLevel(g) {
    const L = g.level;
    const rng = mulberry32(hashSeed(g.seed, L));
    g.genRng = rng;
    g.fxRng = mulberry32(hashSeed(g.seed ^ 0x5F3759DF, L * 131 + 7));
    g.grid = new Uint8Array(COLS * ROWS);
    g.crystals = []; g.bullets = []; g.effects = []; g.dead = [];
    g.nextId = 1; g.phase = 'play'; g.clearTimer = 0;
    const inCannonZone = function (tx, ty) {
      return Math.abs(tx - CANNON_TX) <= 1 && Math.abs(ty - CANNON_TY) <= 1;
    };
    let walls = 14 + L * 3, guard = 0;
    while (walls > 0 && guard++ < 900) {
      const tx = (rng() * COLS) | 0, ty = (rng() * ROWS) | 0;
      if (g.grid[ty * COLS + tx] || inCannonZone(tx, ty)) continue;
      g.grid[ty * COLS + tx] = 1; walls--;
    }
    const total = 4 + L, targets = Math.min(2 + Math.ceil(L / 2), total);
    let placed = 0; guard = 0;
    while (placed < total && guard++ < 900) {
      const tx = (rng() * COLS) | 0, ty = (rng() * ROWS) | 0;
      if (g.grid[ty * COLS + tx] || inCannonZone(tx, ty)) continue;
      let dup = false;
      for (const c of g.crystals) if (c.tx === tx && c.ty === ty) { dup = true; break; }
      if (dup) continue;
      g.crystals.push({
        id: g.nextId++, tx: tx, ty: ty, x: tx * TILE + TILE / 2, y: ty * TILE + TILE / 2,
        target: placed < targets, alive: true, hop: 0
      });
      placed++;
    }
    g.shotsTotal = targets + 2;
    g.shotsLeft = g.shotsTotal;
  }

  function aliveTargets(g) {
    let n = 0;
    for (const c of g.crystals) if (c.alive && c.target) n++;
    return n;
  }

  function addExplosion(g, x, y, hop, big) {
    const parts = [];
    const n = big ? 9 : 4;
    for (let i = 0; i < n; i++) {
      parts.push({ a: g.fxRng() * Math.PI * 2, s: (big ? 50 : 30) + g.fxRng() * (big ? 110 : 50) });
    }
    g.effects.push({ x: x, y: y, t0: g.tick + hop * 7, life: 34, big: !!big, parts: parts });
    if (g.effects.length > 96) g.effects.splice(0, g.effects.length - 96);
  }

  // Detonate one crystal; every crystal within BLAST_R detonates in turn (BFS chain).
  function detonate(g, id) {
    let start = null;
    for (const c of g.crystals) if (c.id === id) { start = c; break; }
    if (!start || !start.alive) return 0;
    const q = [start];
    start.alive = false;
    let count = 0;
    while (q.length) {
      const c = q.shift(); count++;
      addExplosion(g, c.x, c.y, c.hop, true);
      for (const o of g.crystals) {
        if (!o.alive) continue;
        const dx = o.x - c.x, dy = o.y - c.y;
        if (dx * dx + dy * dy <= BLAST_R * BLAST_R) { o.alive = false; o.hop = c.hop + 1; q.push(o); }
      }
    }
    if (g.phase === 'play' && aliveTargets(g) === 0) { g.phase = 'levelClear'; g.clearTimer = 0; }
    return count;
  }

  // Swept raycast against the tile grid (Amanatides-Woo DDA). t is in px.
  // corner=true when both boundary crossings coincide and both neighbor tiles
  // are walls, so the bounce must flip both velocity components.
  function raycastWall(g, x, y, dx, dy, maxDist) {
    const len = Math.hypot(dx, dy);
    if (len === 0) return null;
    const ux = dx / len, uy = dy / len;
    let tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
    const sx = ux > 0 ? 1 : -1, sy = uy > 0 ? 1 : -1;
    const dtx = ux !== 0 ? TILE / Math.abs(ux) : Infinity;
    const dty = uy !== 0 ? TILE / Math.abs(uy) : Infinity;
    let tmx = ux !== 0 ? ((sx > 0 ? (tx + 1) * TILE : tx * TILE) - x) / ux : Infinity;
    let tmy = uy !== 0 ? ((sy > 0 ? (ty + 1) * TILE : ty * TILE) - y) / uy : Infinity;
    for (let i = 0; i < 96; i++) {
      if (tmx <= tmy) {
        const t = tmx;
        if (t > maxDist) return null;
        const corner = Math.abs(tmx - tmy) <= 1e-9 && wallAt(g, tx + sx, ty + sy);
        tx += sx; tmx += dtx;
        if (wallAt(g, tx, ty)) {
          return { t: t, x: x + ux * t, y: y + uy * t, nx: -sx, ny: 0, cx: 0, cy: corner ? -sy : 0 };
        }
      } else {
        const t = tmy;
        if (t > maxDist) return null;
        const corner = Math.abs(tmx - tmy) <= 1e-9 && wallAt(g, tx + sx, ty + sy);
        ty += sy; tmy += dty;
        if (wallAt(g, tx, ty)) {
          return { t: t, x: x + ux * t, y: y + uy * t, nx: 0, ny: -sy, cx: corner ? -sx : 0, cy: corner ? 0 : 0 };
        }
      }
    }
    return null;
  }

  // Segment vs circle: nearest alive crystal hit along [origin, origin + dir*maxT].
  function crystalHit(g, x, y, ux, uy, maxT) {
    let best = null;
    const r = CRYSTAL_R + BULLET_R, r2 = r * r;
    for (const c of g.crystals) {
      if (!c.alive) continue;
      const mx = c.x - x, my = c.y - y;
      const proj = mx * ux + my * uy;
      if (proj < 0) continue;
      const d2 = mx * mx + my * my - proj * proj;
      if (d2 > r2) continue;
      const sq = Math.sqrt(r2 - d2);
      let t = proj - sq;
      if (t < 0) t = 0;
      if (t <= maxT && (!best || t < best.t)) best = { t: t, c: c };
    }
    return best;
  }

  // Move one bullet one 60 Hz tick with continuous wall sweep. Returns false if it died.
  function sweepBullet(g, b) {
    let remain = BULLET_SPEED * TICK;
    let x = b.x, y = b.y, vx = b.vx, vy = b.vy;
    for (let guard = 0; guard < 64; guard++) {
      const len = Math.hypot(vx, vy);
      const ux = vx / len, uy = vy / len;
      const hc = crystalHit(g, x, y, ux, uy, remain);
      const hw = raycastWall(g, x, y, ux, uy, remain);
      if (hc && (!hw || hc.t <= hw.t)) {
        b.x = x + ux * hc.t; b.y = y + uy * hc.t;
        g.dead.push({ x: b.x, y: b.y });
        detonate(g, hc.c.id);
        return false;
      }
      if (hw) {
        b.b++;
        if (hw.cx !== 0 || hw.cy !== 0) b.b++; // corner: two surfaces hit
        if (b.b > MAX_BOUNCES) {
          b.x = hw.x + (hw.nx + hw.cx) * EPS;
          b.y = hw.y + (hw.ny + hw.cy) * EPS;
          g.dead.push({ x: b.x, y: b.y });
          addExplosion(g, b.x, b.y, 0, false);
          return false;
        }
        const d1 = vx * hw.nx + vy * hw.ny;
        vx -= 2 * d1 * hw.nx; vy -= 2 * d1 * hw.ny;
        if (hw.cx !== 0 || hw.cy !== 0) {
          const d2 = vx * hw.cx + vy * hw.cy;
          vx -= 2 * d2 * hw.cx; vy -= 2 * d2 * hw.cy;
        }
        remain -= hw.t;
        if (remain < 0) remain = 0;
        x = hw.x + (hw.nx + hw.cx) * EPS;
        y = hw.y + (hw.ny + hw.cy) * EPS;
        continue;
      }
      b.x = x + ux * remain; b.y = y + uy * remain;
      return true;
    }
    return true;
  }

  function stepTick(g, input) {
    g.tick++;
    const fire = !!(input && input.fire);
    if (input) { g.aim.x = input.ax; g.aim.y = input.ay; }
    if (g.phase === 'play') {
      if (fire && !g.prevFire && g.shotsLeft > 0) {
        let dx = g.aim.x - CANNON_X, dy = g.aim.y - CANNON_Y;
        let len = Math.hypot(dx, dy);
        if (len < 1) { dx = 0; dy = -1; len = 1; }
        g.shotsLeft--;
        g.bullets.push({ x: CANNON_X, y: CANNON_Y, vx: dx / len * BULLET_SPEED, vy: dy / len * BULLET_SPEED, b: 0 });
        addExplosion(g, CANNON_X, CANNON_Y, 0, false);
      }
    } else if (g.phase === 'levelClear') {
      g.clearTimer++;
      if ((fire && !g.prevFire) || g.clearTimer >= CLEAR_DELAY) {
        if (g.level >= LEVELS) g.phase = 'gameWon';
        else { g.level++; genLevel(g); }
      }
    }
    g.prevFire = fire;
    for (let i = g.bullets.length - 1; i >= 0; i--) {
      if (!sweepBullet(g, g.bullets[i])) g.bullets.splice(i, 1);
    }
    g.effects = g.effects.filter(function (e) { return g.tick < e.t0 + e.life; });
    if (g.phase === 'play' && g.shotsLeft === 0 && g.bullets.length === 0 && aliveTargets(g) > 0) {
      g.phase = 'lost';
    }
  }

  function serialize(g) {
    return {
      seed: g.seed, level: g.level, tick: g.tick, phase: g.phase,
      shotsLeft: g.shotsLeft, shotsTotal: g.shotsTotal,
      grid: Array.from(g.grid),
      crystals: g.crystals.map(function (c) {
        return { id: c.id, tx: c.tx, ty: c.ty, target: c.target, alive: c.alive, hop: c.hop };
      }),
      bullets: g.bullets.map(function (b) { return { x: b.x, y: b.y, vx: b.vx, vy: b.vy, b: b.b }; }),
      destroyed: g.crystals.filter(function (c) { return !c.alive; }).length,
      genA: g.genRng.a, fxA: g.fxRng.a
    };
  }

  function createGame(seed) {
    const g = {
      seed: seed >>> 0, level: 1, tick: 0,
      aim: { x: W * 0.5, y: H * 0.5 }, prevFire: false,
      step: function (input) { stepTick(g, input); },
      restart: function () { genLevel(g); },
      detonate: function (id) { return detonate(g, id); },
      serialize: function () { return serialize(g); }
    };
    genLevel(g);
    return g;
  }

  globalThis.PROTO = {
    createGame: createGame,
    C: {
      TILE: TILE, COLS: COLS, ROWS: ROWS, W: W, H: H,
      BULLET_SPEED: BULLET_SPEED, MAX_BOUNCES: MAX_BOUNCES, BLAST_R: BLAST_R,
      LEVELS: LEVELS, CANNON_X: CANNON_X, CANNON_Y: CANNON_Y, CRYSTAL_R: CRYSTAL_R
    }
  };
})();
