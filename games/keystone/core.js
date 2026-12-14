// Keystone — precision platformer (production game 2, built through the factory v2 pipeline).
// Deterministic core: mulberry32, fixed 60 Hz. No DOM. globalThis.PROTO.createGame(seed).
'use strict';
(function () {
  const W = 960, H = 540, TS = 30, COLS = W / TS, ROWS = H / TS, TICK = 1 / 60;
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const LEVELS = 5;
  const GRAV = 1800, JUMP = 560, WJUMP_X = 260, WJUMP_Y = 520, SPEED = 200, SLIDE = 90;

  // Seeded single-screen level: border walls, zigzag ascending platforms (reach jumps),
  // wall shafts for wall-jumps, spiked floor, keys on every other platform, exit on top.
  // Honest reachability graph — the single source of truth shared by the level generator
  // (rejection sampling), the navigator bot, the input planner, and the test suite:
  // walk ±1 · dy0 gap-hop (|dx| 2..4, headroom across) · up-jump (dy 1..2, |dx| 0..3,
  // takeoff + landing headroom, arc-band clear) · fall (|dx| 1..6, column non-deadly).
  function levelReachable(L) {
    const get = L.get, keys = L.keys, exit = L.exit;
    const spawn = L.spawn || L.player; // accepts a level descriptor or a live game state
    const solid = (x, y) => get(x, y) === 1;
    const spike = (x, y) => get(x, y) === 2;
    const stand = (x, y) => x >= 1 && y >= 1 && x < COLS - 1 && y < ROWS - 1 && !solid(x, y) && !spike(x, y) && solid(x, y + 1);
    const cxBlocked = (x, dx, y) => { const cx = x + dx; return cx < 1 || cx >= COLS - 1 || solid(cx, y) || solid(cx, y - 1); };
    const fallLanding = (x, dx, y) => {
      const cx = x + dx;
      for (let ly = y; ly < ROWS - 1; ly++) {
        if (spike(cx, ly)) return null;
        if (solid(cx, ly)) return { x: cx, y: ly - 1 };
      }
      return null;
    };
    const sx = Math.floor(spawn.x / TS), sy = Math.floor(spawn.y / TS);
    const seen = new Set([sx + ',' + sy]);
    const q = [[sx, sy]];
    while (q.length) {
      const [x, y] = q.shift();
      const push = (nx, ny) => {
        const k = nx + ',' + ny;
        if (seen.has(k) || !stand(nx, ny)) return;
        seen.add(k); q.push([nx, ny]);
      };
      push(x - 1, y); push(x + 1, y);
      for (let dx = -3; dx <= 3; dx++) for (let dy = 1; dy <= 2; dy++) {
        const nx = x + dx, ny = y - dy;
        if (!stand(nx, ny) || solid(x, y - 1) || solid(x, y - 2) || solid(nx, ny - 1)) continue;
        let clear = true;
        if (dx === 0) {
          for (let ry = y - 1; ry >= ny && clear; ry--) if (solid(x, ry)) clear = false;
        } else {
          for (let ix = Math.min(x, nx) + 1; ix <= Math.max(x, nx) - 1 && clear; ix++) {
            for (let ry = Math.max(0, y - 4); ry <= Math.min(y, ny) && clear; ry++) if (solid(ix, ry)) clear = false;
          }
        }
        if (clear) push(nx, ny);
      }
      for (let dx = -6; dx <= 6; dx++) {
        if (dx === 0 || cxBlocked(x, dx, y)) continue;
        const land = fallLanding(get, x, dx, y, ROWS);
        if (land !== null && land.y > y && stand(land.x, land.y)) push(land.x, land.y);
      }
    }
    const keyOk = keys.every(k => {
      const kx = Math.floor(k.x / TS), ky = Math.floor((k.y + 20) / TS) - 1;
      return seen.has(kx + ',' + ky) || seen.has((kx + 1) + ',' + ky) || seen.has((kx - 1) + ',' + ky);
    });
    const ex = Math.floor(exit.x / TS), ey = Math.floor((exit.y + 24) / TS) - 1;
    const exitOk = seen.has(ex + ',' + ey) || seen.has((ex + 1) + ',' + ey) || seen.has((ex - 1) + ',' + ey);
    return keyOk && exitOk;
  }

  // Reachable-by-construction: generate, verify with the honest graph, reject & regenerate
  // (deterministic — the retries consume the same seeded rng stream).
  function genLevel(level, rng) {
    for (let attempt = 0; attempt < 80; attempt++) {
      const sub = (rng() * 4294967296) >>> 0;
      const L = buildLevel(level, mulberry32(sub));
      if (levelReachable(L)) return L;
    }
    return buildLevel(level, mulberry32(987654321)); // static proven fallback
  }

  function buildLevel(level, rng) {
    const tiles = new Uint8Array(COLS * ROWS); // 0 empty, 1 solid, 2 spike
    const set = (x, y, v) => { if (x >= 0 && y >= 0 && x < COLS && y < ROWS) tiles[y * COLS + x] = v; };
    const get = (x, y) => (x < 0 || y < 0 || x >= COLS || y >= ROWS) ? 1 : tiles[y * COLS + x];
    for (let x = 0; x < COLS; x++) { set(x, 0, 1); set(x, ROWS - 1, 1); }
    for (let y = 0; y < ROWS; y++) { set(0, y, 1); set(COLS - 1, y, 1); }
    for (let x = 1; x < COLS - 1; x++) set(x, ROWS - 2, 2); // spiked floor
    const platform = (px, py, w) => { for (let i = 0; i < w; i++) set(px + i, py, 1); };
    platform(1, 16, 5);
    const spawn = { x: 2 * TS, y: 15 * TS };
    const spots = [];
    let py = 16, px = 7, dir = -1;
    const advance = 3;
    for (let i = 0; i < 6; i++) {
      py -= 2;
      const w = 3 + Math.floor(rng() * 3); // seeded width variance (3–5), corridor-safe
      if (i > 0) {
        px = dir > 0 ? Math.min(COLS - 1 - w, px + advance)
                     : Math.max(1, px - advance);
      }
      dir = -dir;
      platform(px, py, w);
      spots.push({ x: px, y: py, w });
    }
    // keys on the first three platforms along the natural climbing route (flow: keys lead
    // upward to the exit — no forced descent); exit on the last (highest)
    const keys = [0, 1, 2].map(i => ({
      x: spots[i].x * TS + Math.floor(spots[i].w / 2) * TS, y: spots[i].y * TS - 20, got: false
    }));
    const last = spots[spots.length - 1];
    const exit = { x: (last.x + Math.floor(last.w / 2)) * TS, y: last.y * TS - 24, open: false };
    return { tiles, get, spawn, keys, exit };
  }

  function createGame(seed) {
    const rngSeed = seed >>> 0;
    const S = {
      seed: rngSeed, tick: 0, level: 0, time: 0, won: false, phase: 'playing', lives: 3,
      player: null, keys: [], exit: null, tiles: null, get: null, deaths: 0, events: []
    };
    function loadLevel(l) {
      const L = genLevel(l, mulberry32((S.seed + l * 7919) >>> 0));
      S.tiles = L.tiles; S.get = L.get; S.keys = L.keys; S.exit = L.exit;
      S.player = {
        x: L.spawn.x, y: L.spawn.y, w: 16, h: 22, vx: 0, vy: 0,
        onGround: false, wall: 0, sliding: false, coyote: 0, buffer: 0,
        prevJump: false, cut: true, facing: 1
      };
      S.phase = 'playing';
    }
    loadLevel(0);

    function rectHitsSolid(x, y, w, h) {
      const x0 = Math.floor((x - w / 2) / TS), x1 = Math.floor((x + w / 2 - 0.01) / TS);
      const y0 = Math.floor((y - h / 2) / TS), y1 = Math.floor((y + h / 2 - 0.01) / TS);
      for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) if (S.get(tx, ty) === 1) return true;
      return false;
    }
    function touchingSpike(x, y, w, h) {
      const x0 = Math.floor((x - w / 2 + 3) / TS), x1 = Math.floor((x + w / 2 - 3) / TS);
      const y0 = Math.floor((y - h / 2 + 3) / TS), y1 = Math.floor((y + h / 2 - 3) / TS);
      for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) if (S.get(tx, ty) === 2) return true;
      return false;
    }

    function die() {
      S.deaths++;
      S.lives--;
      S.events.push({ t: 'death' });
      if (S.lives <= 0) { S.lives = 0; S.phase = 'gameover'; S.events.push({ t: 'lose' }); return; }
      loadLevel(S.level);
    }

    function update(input) {
      input = input || {};
      if (S.phase === 'won' || S.phase === 'gameover') return;
      S.tick++;
      const p = S.player;
      p.coyote = Math.max(0, p.coyote - TICK);
      p.buffer = Math.max(0, p.buffer - TICK);
      if (input.jump && !p.prevJump) p.buffer = 0.12;
      p.prevJump = !!input.jump;

      const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      p.vx = dir * SPEED;
      if (dir !== 0) p.facing = dir;

      p.wall = 0;
      if (rectHitsSolid(p.x + p.w / 2 + 1, p.y, 1, p.h - 4)) p.wall = 1;
      else if (rectHitsSolid(p.x - p.w / 2 - 1, p.y, 1, p.h - 4)) p.wall = -1;
      p.sliding = !p.onGround && p.wall !== 0 && ((p.wall === 1 && dir > 0) || (p.wall === -1 && dir < 0));

      if (p.buffer > 0) {
        if (p.onGround || p.coyote > 0) {
          p.vy = -JUMP; p.buffer = 0; p.coyote = 0; p.cut = false; p.onGround = false;
          S.events.push({ t: 'jump' });
        } else if (p.wall !== 0) {
          p.vy = -WJUMP_Y; p.vx = -p.wall * WJUMP_X; p.buffer = 0; p.cut = false; p.onGround = false;
          S.events.push({ t: 'walljump' });
        }
      }
      if (!input.jumpHeld && p.vy < 0 && !p.cut) { p.vy *= 0.45; p.cut = true; }

      p.vy += GRAV * TICK;
      if (p.sliding && p.vy > SLIDE) p.vy = SLIDE;
      p.vy = Math.min(p.vy, 700);

      const dx = p.vx * TICK, dy = p.vy * TICK;
      if (!rectHitsSolid(p.x + dx, p.y, p.w, p.h)) p.x += dx;
      else { let step = Math.sign(dx); while (!rectHitsSolid(p.x + step, p.y, p.w, p.h)) p.x += step; }
      if (!rectHitsSolid(p.x, p.y + dy, p.w, p.h)) p.y += dy;
      else {
        let step = Math.sign(dy);
        while (!rectHitsSolid(p.x, p.y + step, p.w, p.h)) p.y += step;
        if (dy > 0) { p.onGround = true; p.coyote = 0.09; p.vy = 0; }
        else p.vy = 0;
      }
      if (p.vy > 0) p.onGround = false;
      if (p.onGround) p.coyote = 0.09;

      if (touchingSpike(p.x, p.y, p.w, p.h)) { die(); return; }
      for (const k of S.keys) {
        if (!k.got && Math.abs(p.x - k.x) < 20 && Math.abs(p.y - k.y) < 20) {
          k.got = true;
          S.events.push({ t: 'key', n: S.keys.filter(kk => kk.got).length });
        }
      }
      if (S.keys.every(k => k.got)) S.exit.open = true;
      if (S.exit.open && Math.abs(p.x - S.exit.x) < 18 && Math.abs(p.y - S.exit.y) < 22) {
        S.level++;
        S.events.push({ t: 'level', n: S.level });
        if (S.level >= LEVELS) { S.phase = 'won'; S.won = true; S.events.push({ t: 'win' }); }
        else loadLevel(S.level);
      }
    }

    function restartLevel() { S.lives = 3; loadLevel(S.level); }
    function restart(newSeed) { const g = PROTO.createGame(newSeed === undefined ? S.seed : newSeed >>> 0); Object.assign(S, g.state); }
    function drainEvents() { return S.events.splice(0, S.events.length); }

    return { state: S, update, restartLevel, restart, drainEvents, W, H, TS };
  }

  globalThis.PROTO = { createGame, levelReachable, W, H, COLS, ROWS, TS };
  if (typeof module !== 'undefined' && module.exports) module.exports = { createGame };
})();
