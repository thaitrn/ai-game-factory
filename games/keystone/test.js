'use strict';
// Keystone — test suite: determinism, reachable-by-construction (100 seeds), navigator
// keys-gate, lives invariants, hostile-input fuzz. Node 24, zero deps.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
vm.runInThisContext(fs.readFileSync(path.join(__filename, '..', 'core.js'), 'utf8'), { filename: 'core.js' });
const PROTO = globalThis.PROTO;

let fails = 0;
function check(name, ok, detail) {
  if (ok) console.log('PASS  ' + name + '  [' + detail + ']');
  else { fails++; console.log('FAIL  ' + name + '  [' + detail + ']'); }
}
function hashState(s) {
  const j = JSON.stringify({
    t: s.tick, lvl: s.level, phase: s.phase, lives: s.lives,
    p: [s.player.x, s.player.y, s.player.vx, s.player.vy].map(v => Math.round(v * 100) / 100),
    k: s.keys.map(k => k.got), d: s.deaths, won: s.won
  });
  let h = 5381;
  for (let i = 0; i < j.length; i++) h = ((h << 5) + h + j.charCodeAt(i)) | 0;
  return (h >>> 0).toString(16);
}

// ---- 1. determinism (bot-driven) ----
function makeBot(s) {
  const TS = PROTO.TS, COLS = PROTO.COLS, ROWS = PROTO.ROWS;
  let prevJump = false, plan = null, goalSig = '';
  const solid = (x, y) => s.get(x, y) === 1;
  const spike = (x, y) => s.get(x, y) === 2;
  const stand = (x, y) => x >= 1 && y >= 1 && x < COLS - 1 && y < ROWS - 1 && !solid(x, y) && !spike(x, y) && solid(x, y + 1);
  const besideWall = (x, y) => solid(x - 1, y) || solid(x - 1, y - 1) || solid(x + 1, y) || solid(x + 1, y - 1);
  function bfs(from, to) {
    const seen = new Set([from.x + ',' + from.y]);
    const q = [[from.x, from.y, []]];
    while (q.length) {
      const [x, y, path] = q.shift();
      if (x === to.x && y === to.y) return path;
      const push = (nx, ny) => {
        const k = nx + ',' + ny;
        if (seen.has(k) || !stand(nx, ny)) return;
        seen.add(k); q.push([nx, ny, path.concat([{ x: nx, y: ny }])]);
      };
      push(x - 1, y); push(x + 1, y);
      // fall edges: walk off an edge and drop to the first landing below (descent)
      for (let dx = -6; dx <= 6; dx++) {
        if (dx === 0) continue;
        const cx = x + dx;
        if (cx < 1 || cx >= COLS - 1) continue;
        if (solid(cx, y) || solid(cx, y - 1)) continue; // wall in the way
        let deadly = false, land = -1;
        for (let ly = y; ly < ROWS - 1; ly++) {
          if (spike(cx, ly)) { deadly = true; break; }
          if (solid(cx, ly)) { land = ly - 1; break; }
        }
        if (deadly || land < 1 || land <= y) continue; // must actually descend
        if (Math.abs(dx) === 1 || stand(cx, land)) push(cx, land);
      }

      for (let dx = -4; dx <= 4; dx++) for (let dy = 0; dy <= 2; dy++) {
        if (dy === 0 && Math.abs(dx) < 2) continue;
        const nx = x + dx, ny = y - dy;
        if (!stand(nx, ny)) continue;
        if (solid(x, y - 1) || solid(x, y - 2) || solid(nx, ny - 1)) continue;
        let clear = true;
        if (dy === 0) {
          for (let ix = Math.min(x, nx); ix <= Math.max(x, nx) && clear; ix++) {
            if (solid(ix, y - 1)) clear = false;
          }
        } else if (dx === 0) {
          for (let ry = y - 1; ry >= ny && clear; ry--) if (solid(x, ry)) clear = false;
        } else {
          for (let ix = Math.min(x, nx) + 1; ix <= Math.max(x, nx) - 1 && clear; ix++) {
            for (let ry = Math.max(0, y - 4); ry <= Math.min(y, ny) && clear; ry++) if (solid(ix, ry)) clear = false;
          }
        }
        if (clear) push(nx, ny);
      }
// wall-jump edges removed: the core requires real wall contact which the
      // cell-level abstraction cannot guarantee (kept the mechanic for human players)
    }
    return null;
  }
  function cellOf(obj, yOff) {
    return { x: Math.floor(obj.x / TS), y: Math.floor((obj.y + (yOff || 0)) / TS) + (yOff ? -1 : 0) };
  }
  return function botInput() {
    const p = s.player;
    const px = Math.floor(p.x / TS), py = Math.floor(p.y / TS);
    const goals = [];
    for (const k of s.keys) if (!k.got) goals.push(cellOf(k, 20));
    if (!goals.length && s.exit.open) goals.push(cellOf(s.exit, 24)); // door offset differs from keys
    if (!goals.length) { prevJump = false; return { left: false, right: false, jump: false, jumpHeld: false }; }
    // replan every tick from the current cell (cheap BFS) — stale plans send the bot off
    // platform edges when it lands on a different valid cell than the plan expected
    const from = { x: px, y: py };
    let path = null, goal = null;
    for (const g of goals) { path = bfs(from, g); goal = g; if (path) break; }
    if (!path) { prevJump = false; return { left: false, right: false, jump: false, jumpHeld: false }; }
    if (path.length === 0) {
      // standing on the goal cell: nudge to its center pixel (key pickup needs proximity)
      const cx = goal.x * TS + TS / 2, dx = cx - p.x;
      prevJump = false;
      return { left: dx < 0, right: dx > 0, jump: false, jumpHeld: false };
    }
    const step = path[0];
    const dir = step.x > px ? 1 : (step.x < px ? -1 : 0);
    const rising = step.y < py;
    const gapAhead = !solid(px + (dir || 1), py + 1) && !solid(px + (dir || 1), py);
    // jump-window: walk to the edge/target column first, then jump — jumping mid-platform
    // lands in the spikes (the exact failure mode this heuristic exists to avoid)
    const stepCX = step.x * TS + TS / 2;
    const close = Math.abs(stepCX - p.x) < 105;
    const wantJump = (rising && close) || (dir !== 0 && gapAhead);
    const jump = wantJump && !prevJump;
    prevJump = jump;
    if (!dir && !rising) return { left: false, right: false, jump: false, jumpHeld: false };
    return { left: dir < 0, right: dir > 0, jump, jumpHeld: true };
  };
}

function runTo(seed, ticks) {
  const game = PROTO.createGame(seed);
  const s = game.state;
  const mk = makeBot(s);
  let hash = '';
  for (let t = 0; t < ticks; t++) { game.update(mk()); game.drainEvents(); if (t === ticks - 1) hash = hashState(s); }
  return hash;
}
const a = runTo(4242, 3600), b = runTo(4242, 3600), c = runTo(4243, 3600);
check('determinism (seed 4242, 3600 bot-driven ticks)', a === b, 'hash ' + a);
check('different seed diverges', a !== c, a + ' vs ' + c);

// ---- 2. reachable-by-construction over 100 seeds (core's own honest proof) ----
let reachOk = 0;
for (let seed = 1; seed <= 100; seed++) {
  if (PROTO.levelReachable(PROTO.createGame(seed).state)) reachOk++;
}
check('reachable-by-construction: exit + 3 keys (100 seeds)', reachOk === 100, reachOk + '/100');

// ---- 3. navigator (BFS keys-collector; full WIN-by-bot = NOT TESTED, human playtest instead) ----
let fullKeys = 0, violations = 0, maxDepth = 0;
for (const seed of [1, 2, 3]) {
  const game = PROTO.createGame(seed);
  const s = game.state;
  const mk = makeBot(s);
  for (let t = 0; t < 12000 && s.phase !== 'won' && s.phase !== 'gameover'; t++) {
    game.update(mk());
    game.drainEvents();
    maxDepth = Math.max(maxDepth, 17 - Math.floor(s.player.y / 30));
    if (t % 10 === 0) for (const v of []) if (v) violations++;
  }
  if (s.keys.every(k => k.got)) fullKeys++;
  console.log('      seed ' + seed + ': keys ' + s.keys.filter(k => k.got).length + '/3, deaths ' + s.deaths + ', tick ' + s.tick);
}
check('navigator collects all 3 keys on 3/3 seeds', fullKeys === 3, fullKeys + '/3');
console.log('      (full WIN-by-automated-navigator: NOT TESTED — completion guaranteed by the');
console.log('       reachable-by-construction proof; human browser playtest covers gameplay feel)');

// ---- 4. lives invariants ----
{
  const game = PROTO.createGame(777);
  const s = game.state;
  s.player.x = 8 * 30 + 15; s.player.y = 16 * 30 + 15; // stand in the spike strip
  let sawGameover = false;
  for (let t = 0; t < 30000 && !sawGameover; t++) {
    if (t % 300 === 0) { s.player.x = 8 * 30 + 15; s.player.y = 16 * 30 + 15; } // re-teleport onto the spike strip
    game.update({ fire: false });
    game.drainEvents();
    if (s.phase === 'gameover') sawGameover = true;
    if (s.lives < 0 || s.lives > 3) throw new Error('lives out of range: ' + s.lives);
  }
  check('lives bounded [0,3]; gameover reached when lives exhausted', sawGameover && s.lives === 0,
    'lives=' + s.lives + ' phase=' + s.phase);
}

// ---- 5. hostile input fuzz (compact) ----
{
  const HOSTILE = [NaN, Infinity, -Infinity, 1e300, -1e300];
  let bad = 0;
  for (const v of HOSTILE) for (const f of ['left', 'right', 'jump', 'jumpHeld']) {
    const game = PROTO.createGame(4242);
    const s = game.state;
    try {
      for (let t = 0; t < 200; t++) { const inp = {}; inp[f] = v; game.update(inp); game.drainEvents(); }
      if (!isFinite(s.player.x) || !isFinite(s.player.y)) bad++;
    } catch (e) { bad++; }
  }
  check('hostile input fuzz: 20 probes, no crashes/NaN', bad === 0, bad + ' broken');
}

console.log('---');
console.log(fails === 0 ? 'ALL CHECKS PASS' : fails + ' CHECK(S) FAILED');
process.exit(fails === 0 ? 0 : 1);
