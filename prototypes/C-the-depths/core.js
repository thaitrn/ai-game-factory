// The Depths — pure game logic. No DOM, no canvas. Node-safe:
// loads via vm/eval and exposes globalThis.PROTO.createGame(seed).
// Fixed 60 Hz timestep. input = { up, down, left, right }.
(function () {
  'use strict';

  const TILE = 24, W = 40, H = 25, TOTAL_CELLS = 8;
  const FLOOR = 0, WALL = 1, SPIKE = 2;
  const O2_MAX = 100, O2_DRAIN = 1, O2_PER_CELL = 20;
  const HP_MAX = 100, SPIKE_DMG = 15, SPIKE_CD = 45;
  const SPEED = 120, HALF = 9, VIEW_R = 84, DT = 1 / 60;

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // BFS distance map over floor tiles; -1 unreachable.
  // blockSpikes: treat SPIKE as solid (guarantees spike-free routes exist).
  function bfs(tiles, start, blockSpikes) {
    const dist = new Int32Array(W * H).fill(-1), q = new Int32Array(W * H);
    let qh = 0, qt = 0;
    if (tiles[start] === WALL) return dist;
    dist[start] = 0; q[qt++] = start;
    while (qh < qt) {
      const c = q[qh++], d = dist[c] + 1, cx = c % W, cy = (c / W) | 0, ns = [];
      if (cx > 0) ns.push(c - 1);
      if (cx < W - 1) ns.push(c + 1);
      if (cy > 0) ns.push(c - W);
      if (cy < H - 1) ns.push(c + W);
      for (const n of ns) {
        const t = tiles[n];
        if (dist[n] !== -1 || t === WALL || (blockSpikes && t === SPIKE)) continue;
        dist[n] = d; q[qt++] = n;
      }
    }
    return dist;
  }

  function carveCave(rnd) {
    const tiles = new Uint8Array(W * H);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++)
        tiles[y * W + x] = x === 0 || y === 0 || x === W - 1 || y === H - 1 || rnd() < 0.44 ? WALL : FLOOR;
    for (let s = 0; s < 5; s++) {
      const next = new Uint8Array(tiles);
      for (let y = 1; y < H - 1; y++)
        for (let x = 1; x < W - 1; x++) {
          let n = 0;
          for (let dy = -1; dy <= 1; dy++)
            for (let dx = -1; dx <= 1; dx++)
              if ((dx || dy) && tiles[(y + dy) * W + x + dx] === WALL) n++;
          next[y * W + x] = n >= 5 ? WALL : FLOOR;
        }
      tiles.set(next);
    }
    // keep only the largest connected floor region
    const region = new Int32Array(W * H).fill(-1);
    let bestId = -1, bestSize = 0, id = 0;
    const stack = [];
    for (let i = 0; i < W * H; i++) {
      if (tiles[i] !== FLOOR || region[i] !== -1) continue;
      let size = 0;
      stack.length = 0; stack.push(i); region[i] = id;
      while (stack.length) {
        const c = stack.pop(), cx = c % W, cy = (c / W) | 0;
        size++;
        if (cx > 0 && region[c - 1] === -1 && tiles[c - 1] === FLOOR) { region[c - 1] = id; stack.push(c - 1); }
        if (cx < W - 1 && region[c + 1] === -1 && tiles[c + 1] === FLOOR) { region[c + 1] = id; stack.push(c + 1); }
        if (cy > 0 && region[c - W] === -1 && tiles[c - W] === FLOOR) { region[c - W] = id; stack.push(c - W); }
        if (cy < H - 1 && region[c + W] === -1 && tiles[c + W] === FLOOR) { region[c + W] = id; stack.push(c + W); }
      }
      if (size > bestSize) { bestSize = size; bestId = id; }
      id++;
    }
    for (let i = 0; i < W * H; i++)
      if (tiles[i] === FLOOR && region[i] !== bestId) tiles[i] = WALL;
    return bestSize >= 80 ? tiles : null;
  }

  function buildMap(rnd) {
    const tiles = carveCave(rnd);
    if (!tiles) return null;

    // spawn = floor tile nearest the cave centroid
    let sx = 0, sy = 0, n = 0;
    for (let i = 0; i < W * H; i++) if (tiles[i] === FLOOR) { sx += i % W; sy += (i / W) | 0; n++; }
    const fx = sx / n, fy = sy / n;
    let spawn = -1, bd = Infinity;
    for (let i = 0; i < W * H; i++) {
      if (tiles[i] !== FLOOR) continue;
      const dx = (i % W) - fx, dy = ((i / W) | 0) - fy, d2 = dx * dx + dy * dy;
      if (d2 < bd) { bd = d2; spawn = i; }
    }

    // exit = farthest floor tile from spawn
    const dSpawn = bfs(tiles, spawn, false);
    let exit = spawn;
    for (let i = 0; i < W * H; i++)
      if (tiles[i] === FLOOR && dSpawn[i] > dSpawn[exit]) exit = i;

    // cells = farthest-point sampling over BFS distance (max spread)
    const dExit = bfs(tiles, exit, false);
    const minD = new Float64Array(W * H);
    for (let i = 0; i < W * H; i++)
      minD[i] = Math.min(dSpawn[i] < 0 ? 1e9 : dSpawn[i], dExit[i] < 0 ? 1e9 : dExit[i]);
    const chosen = [spawn, exit];
    for (let k = 0; k < TOTAL_CELLS; k++) {
      let pick = -1, best = -1;
      for (let i = 0; i < W * H; i++)
        if (tiles[i] === FLOOR && minD[i] <= 1e8 && minD[i] > best) { best = minD[i]; pick = i; }
      if (pick < 0) return null;
      chosen.push(pick);
      const dm = bfs(tiles, pick, false);
      for (let i = 0; i < W * H; i++)
        if (dm[i] >= 0 && dm[i] < minD[i]) minD[i] = dm[i];
    }
    const cells = chosen.slice(2).map((i) => ({ x: i % W, y: (i / W) | 0 }));

    // spikes: seeded shuffle of floors; every cell + exit must stay reachable
    // even with spikes treated as solid
    const floors = [];
    for (let i = 0; i < W * H; i++) if (tiles[i] === FLOOR) floors.push(i);
    for (let i = floors.length - 1; i > 0; i--) {
      const j = (rnd() * (i + 1)) | 0, t = floors[i];
      floors[i] = floors[j]; floors[j] = t;
    }
    const keep = new Set(chosen), spX = spawn % W, spY = (spawn / W) | 0;
    let placed = 0;
    for (const f of floors) {
      if (placed >= 16 || keep.has(f)) continue;
      if (Math.abs((f % W) - spX) + Math.abs(((f / W) | 0) - spY) < 4) continue;
      tiles[f] = SPIKE;
      const d = bfs(tiles, spawn, true);
      let ok = d[exit] >= 0;
      for (const c of cells) if (ok) ok = d[c.y * W + c.x] >= 0;
      if (ok) placed++; else tiles[f] = FLOOR;
    }
    return { tiles, spawn, exit, cells };
  }

  function generateMap(rnd) {
    for (let i = 0; i < 12; i++) { const m = buildMap(rnd); if (m) return m; }
    throw new Error('cave generation failed');
  }

  function revealAround(st) {
    const cx = st.player.x, cy = st.player.y, r2 = VIEW_R * VIEW_R;
    const x0 = Math.max(0, ((cx - VIEW_R) / TILE) | 0), x1 = Math.min(W - 1, ((cx + VIEW_R) / TILE) | 0);
    const y0 = Math.max(0, ((cy - VIEW_R) / TILE) | 0), y1 = Math.min(H - 1, ((cy + VIEW_R) / TILE) | 0);
    for (let ty = y0; ty <= y1; ty++)
      for (let tx = x0; tx <= x1; tx++) {
        const dx = (tx + 0.5) * TILE - cx, dy = (ty + 0.5) * TILE - cy;
        if (dx * dx + dy * dy <= r2) st.explored[ty * W + tx] = 1;
      }
  }

  // axis-separated AABB slide against wall tiles
  function slide(st, dx, dy) {
    const p = st.player;
    p.x += dx; p.y += dy;
    const x0 = Math.max(0, ((p.x - HALF) / TILE) | 0), x1 = Math.min(W - 1, ((p.x + HALF) / TILE) | 0);
    const y0 = Math.max(0, ((p.y - HALF) / TILE) | 0), y1 = Math.min(H - 1, ((p.y + HALF) / TILE) | 0);
    for (let ty = y0; ty <= y1; ty++)
      for (let tx = x0; tx <= x1; tx++) {
        if (st.tiles[ty * W + tx] !== WALL) continue;
        const ox = Math.min(p.x + HALF, (tx + 1) * TILE) - Math.max(p.x - HALF, tx * TILE);
        const oy = Math.min(p.y + HALF, (ty + 1) * TILE) - Math.max(p.y - HALF, ty * TILE);
        if (ox <= 0 || oy <= 0) continue;
        if (dx > 0) p.x = tx * TILE - HALF; else if (dx < 0) p.x = (tx + 1) * TILE + HALF;
        else if (dy > 0) p.y = ty * TILE - HALF; else if (dy < 0) p.y = (ty + 1) * TILE + HALF;
      }
  }

  function tick(st, input) {
    st.ticks++;
    if (st.phase !== 'playing') return;
    const p = st.player;
    const vx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const vy = (input.down ? 1 : 0) - (input.up ? 1 : 0);
    if (vx || vy) {
      const k = (SPEED * DT) / Math.hypot(vx, vy);
      slide(st, vx * k, 0);
      slide(st, 0, vy * k);
    }
    revealAround(st);
    st.oxygen = Math.max(0, st.oxygen - O2_DRAIN * DT);
    if (st.spikeCd > 0) st.spikeCd--;
    if (st.hurtFlash > 0) st.hurtFlash--;

    const tx = (p.x / TILE) | 0, ty = (p.y / TILE) | 0, ti = ty * W + tx;
    for (const c of st.cells)
      if (!c.taken && c.x === tx && c.y === ty) {
        c.taken = true; st.cellsCollected++;
        st.oxygen = Math.min(O2_MAX, st.oxygen + O2_PER_CELL);
      }
    if (st.tiles[ti] === SPIKE && st.spikeCd === 0) {
      st.spikeCd = SPIKE_CD; st.hurtFlash = 14;
      p.hp -= SPIKE_DMG;
    }
    if (tx === st.exit.x && ty === st.exit.y && st.cellsCollected >= TOTAL_CELLS) {
      st.phase = 'won'; st.reason = 'All 8 cells recovered — you surface.';
    } else if (st.oxygen <= 0) {
      st.phase = 'lost'; st.reason = 'Out of oxygen.';
    } else if (p.hp <= 0) {
      p.hp = 0; st.phase = 'lost'; st.reason = 'Suit torn open by spikes.';
    }
  }

  function serialize(st) {
    const r = (v) => Math.round(v * 1e6) / 1e6;
    return JSON.stringify({
      seed: st.seed, ticks: st.ticks, phase: st.phase, reason: st.reason,
      x: r(st.player.x), y: r(st.player.y), hp: r(st.player.hp),
      o2: r(st.oxygen), cells: st.cellsCollected, spikeCd: st.spikeCd,
      taken: st.cells.map((c) => (c.taken ? 1 : 0)).join(''),
      explored: Array.from(st.explored).join(''),
    });
  }

  function createGame(seed) {
    const map = generateMap(mulberry32(seed));
    const st = {
      seed, w: W, h: H, tileSize: TILE, viewR: VIEW_R,
      tiles: map.tiles, explored: new Uint8Array(W * H),
      player: { x: ((map.spawn % W) + 0.5) * TILE, y: (((map.spawn / W) | 0) + 0.5) * TILE, hp: HP_MAX },
      oxygen: O2_MAX, cellsCollected: 0, totalCells: TOTAL_CELLS, hurtFlash: 0, spikeCd: 0,
      cells: map.cells.map((c) => ({ x: c.x, y: c.y, taken: false })),
      exit: { x: map.exit % W, y: (map.exit / W) | 0 },
      spawn: { x: map.spawn % W, y: (map.spawn / W) | 0 },
      phase: 'playing', reason: '', ticks: 0,
    };
    revealAround(st);
    st.tick = (input) => tick(st, input);
    st.serialize = () => serialize(st);
    return st;
  }

  globalThis.PROTO = { createGame };
})();
