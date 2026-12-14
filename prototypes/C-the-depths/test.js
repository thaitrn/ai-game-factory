'use strict';
// The Depths — headless verification. Node >= 18, no deps.
// Exit 0 unless an exception or an invariant (connectivity/determinism) fails.

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const sandbox = vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(__dirname, 'core.js'), 'utf8'), sandbox, { filename: 'core.js' });
const PROTO = sandbox.PROTO;
if (!PROTO || typeof PROTO.createGame !== 'function') {
  console.error('FAIL core.js exposure \u2014 globalThis.PROTO.createGame missing');
  process.exit(1);
}

let invariantFailures = 0;
function report(ok, name, detail) {
  console.log((ok ? 'PASS ' : 'FAIL ') + name + ' \u2014 ' + detail);
  if (!ok) invariantFailures++;
}

function ns4(c, W, H) {
  const cx = c % W, cy = (c / W) | 0;
  return [cx > 0 ? c - 1 : -1, cx < W - 1 ? c + 1 : -1, cy > 0 ? c - W : -1, cy < H - 1 ? c + W : -1];
}

// 1) connectivity: exit reachable from spawn, 8 distinct cells on reachable floor
{
  let okSeeds = 0;
  const bad = [];
  for (let seed = 1; seed <= 100; seed++) {
    const g = PROTO.createGame(seed);
    const W = g.w, H = g.h, tiles = g.tiles;
    const start = ((g.player.y / g.tileSize) | 0) * W + ((g.player.x / g.tileSize) | 0);
    const seen = new Uint8Array(W * H);
    const stack = [start];
    seen[start] = 1;
    while (stack.length) {
      const c = stack.pop();
      for (const n of ns4(c, W, H))
        if (n >= 0 && !seen[n] && tiles[n] !== 1) { seen[n] = 1; stack.push(n); }
    }
    let ok = tiles[start] === 0 && seen[g.exit.y * W + g.exit.x] === 1 && g.cells.length === 8;
    const uniq = new Set();
    for (const c of g.cells) {
      const i = c.y * W + c.x;
      uniq.add(i);
      if (tiles[i] !== 0 || !seen[i]) ok = false;
    }
    let spikes = 0;
    for (let i = 0; i < W * H; i++) spikes += tiles[i] === 2;
    if (uniq.size !== 8 || spikes === 0) ok = false;
    if (ok) okSeeds++; else bad.push(seed);
  }
  report(okSeeds === 100, 'connectivity over 100 seeds',
    okSeeds + '/100 OK (spawn\u2192exit reachable, 8/8 distinct cells on reachable floor, spikes present)' +
      (bad.length ? ' bad seeds: ' + bad.join(',') : ''));
}

// 2) determinism: same seed + scripted 3000 ticks twice => identical state
{
  function scripted() {
    const g = PROTO.createGame(7);
    for (let i = 0; i < 3000; i++) {
      const ph = i % 240;
      g.tick({
        up: ph >= 20 && ph < 80, down: ph >= 140 && ph < 200,
        left: ph >= 80 && ph < 140, right: ph >= 200 || ph < 20,
      });
    }
    return g.serialize();
  }
  const a = scripted(), b = scripted();
  report(a === b, 'determinism seed 7, 3000 scripted ticks x2', 'serialized state ' + a.length + ' chars, identical=' + (a === b));
}

// 3) greedy bot: BFS to nearest uncollected cell, then exit; spikes treated solid
function flood(g, start) {
  const W = g.w, H = g.h, tiles = g.tiles, dist = new Int32Array(W * H).fill(-1), q = [start];
  if (tiles[start] !== 1 && tiles[start] !== 2) {
    dist[start] = 0;
    for (let h = 0; h < q.length; h++) {
      const c = q[h], d = dist[c] + 1;
      for (const n of ns4(c, W, H))
        if (n >= 0 && dist[n] === -1 && tiles[n] !== 1 && tiles[n] !== 2) { dist[n] = d; q.push(n); }
    }
  }
  return dist;
}

function tracePath(dist, goal, W, H) {
  const path = [];
  if (dist[goal] < 0) return path;
  let c = goal;
  while (dist[c] > 0) {
    path.push(c);
    const d = dist[c];
    let moved = false;
    for (const n of ns4(c, W, H))
      if (n >= 0 && dist[n] === d - 1) { c = n; moved = true; break; }
    if (!moved) return [];
  }
  return path.reverse();
}

function botRun(seed, maxTicks) {
  const g = PROTO.createGame(seed), W = g.w, T = g.tileSize;
  let path = [], wp = -1, stall = 0;
  while (g.phase === 'playing' && g.ticks < maxTicks) {
    if (!path.length) {
      const dist = flood(g, ((g.player.y / T) | 0) * W + ((g.player.x / T) | 0));
      let goal = -1, best = Infinity;
      for (const c of g.cells)
        if (!c.taken && dist[c.y * W + c.x] >= 0 && dist[c.y * W + c.x] < best) {
          best = dist[c.y * W + c.x]; goal = c.y * W + c.x;
        }
      if (goal === -1) goal = g.exit.y * W + g.exit.x;
      path = tracePath(dist, goal, W, g.h);
      wp = -1;
      if (!path.length) break; // goal unreachable from here: honest loss
    }
    if (path[0] !== wp) { wp = path[0]; stall = 0; }
    else if (++stall > 240) { path = []; continue; } // recompute if wedged
    const t = path[0], wx = ((t % W) + 0.5) * T, wy = (((t / W) | 0) + 0.5) * T;
    const dx = wx - g.player.x, dy = wy - g.player.y;
    g.tick({ up: dy < -1.5, down: dy > 1.5, left: dx < -1.5, right: dx > 1.5 });
    if (Math.abs(wx - g.player.x) <= 2 && Math.abs(wy - g.player.y) <= 2) { path.shift(); wp = -1; }
  }
  return {
    win: g.phase === 'won', phase: g.phase, reason: g.reason, ticks: g.ticks,
    cells: g.cellsCollected, o2: Math.ceil(g.oxygen), hp: Math.ceil(g.player.hp),
  };
}

{
  const seeds = [1, 2, 3, 4, 5];
  let wins = 0;
  for (const s of seeds) {
    const r = botRun(s, 6000);
    if (r.win) wins++;
    console.log((r.win ? 'PASS ' : 'FAIL ') + 'bot seed ' + s + ' \u2014 ' + (r.win ? 'won' : r.phase + ': ' + r.reason) +
      ', ticks=' + r.ticks + '/6000, cells=' + r.cells + '/8, o2=' + r.o2 + ', hp=' + r.hp);
  }
  const ok = wins >= 3;
  console.log((ok ? 'PASS ' : 'FAIL ') + 'greedy bot win rate ' + wins + '/' + seeds.length + ' (threshold >=3/5)' +
    (ok ? '' : ' \u2014 reported honestly; losing seeds are not invariant failures'));
}

console.log('---');
console.log('invariant failures: ' + invariantFailures);
process.exit(invariantFailures > 0 ? 1 : 0);
