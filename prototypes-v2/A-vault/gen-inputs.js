'use strict';
// gen-inputs.js — plans a winning input sequence for Vault seed 1 using the BFS tile-graph
// abstraction and EDGE-COMMITTED macro execution (one edge at a time, no mid-arc replanning).
// Writes win-inputs-seed1.json: one input object per tick; test.js replays it to verify WIN.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
vm.runInThisContext(fs.readFileSync(path.join(__filename, '..', 'core.js'), 'utf8'), { filename: 'core.js' });
const PROTO = globalThis.PROTO;

const TS = PROTO.TS, COLS = PROTO.COLS, ROWS = PROTO.ROWS;
const game = PROTO.createGame(1);
const s = game.state;

const solid = (x, y) => s.get(x, y) === 1;
const spike = (x, y) => s.get(x, y) === 2;
const stand = (x, y) => x >= 1 && y >= 1 && x < COLS - 1 && y < ROWS - 1 && !solid(x, y) && !spike(x, y) && solid(x, y + 1);

function bfsPath(from, to) {
  const seen = new Set([from.x + ',' + from.y]);
  const q = [[from.x, from.y, []]];
  while (q.length) {
    const [x, y, path] = q.shift();
    if (x === to.x && y === to.y) return path;
    const push = (nx, ny) => {
      if (seen.has(nx + ',' + ny) || !stand(nx, ny)) return;
      seen.add(nx + ',' + ny);
      q.push([nx, ny, path.concat([{ x: nx, y: ny }])]);
    };
    push(x - 1, y); push(x + 1, y);
    for (let dx = -3; dx <= 3; dx++) for (let dy = 0; dy <= 2; dy++) {
      if (dx === 0 && dy === 0) continue;
      const nx = x + dx, ny = y - dy;
      if (!stand(nx, ny)) continue;
      if (dx === 0 && (solid(x, y - 1) || solid(x, y - 2))) continue; // vertical hops need straight headroom
      if (solid(nx, ny - 1)) continue; // landing headroom
      let clear = true;
      if (dy === 0) {
        // same-row hop: intermediate cols must be clear at body + head height
        for (let ix = Math.min(x, nx) + 1; ix <= Math.max(x, nx) - 1 && clear; ix++) {
          if (solid(ix, y) || solid(ix, y - 1)) clear = false;
        }
      } else if (dx === 0) {
        for (let ry = y - 1; ry >= ny && clear; ry--) if (solid(x, ry)) clear = false;
      } else {
        // jump arcs rise first: intermediate columns must not rise inside the arc band
        // (scan the band the arc actually passes through — NOT from row 0, or the top
        // border would veto every upward jump)
        for (let ix = Math.min(x, nx) + 1; ix <= Math.max(x, nx) - 1 && clear; ix++) {
          for (let ry = Math.max(0, y - 4); ry <= Math.min(y, ny) && clear; ry++) if (solid(ix, ry)) clear = false;
        }
      }
      if (clear) push(nx, ny);
    }
    for (let dx = -6; dx <= 6; dx++) {
      if (dx === 0 || cxBlocked(x, dx, y)) continue;
      const land = fallLanding(x, dx, y);
      if (land !== null && land.y > y) push(land.x, land.y);
    }
  }
  return null;
}
function cxBlocked(x, dx, y) { const cx = x + dx; return cx < 1 || cx >= COLS - 1 || solid(cx, y) || solid(cx, y - 1); }
function fallLanding(x, dx, y) {
  const cx = x + dx;
  for (let ly = y; ly < ROWS - 1; ly++) {
    if (spike(cx, ly)) return null;
    if (solid(cx, ly)) return { x: cx, y: ly - 1 };
  }
  return null;
}

function goalsInOrder() {
  const g = [];
  for (const k of s.keys) if (!k.got) g.push({ x: Math.floor(k.x / TS), y: Math.floor((k.y + 20) / TS) - 1 });
  if (s.keys.every(k => k.got)) g.push({ x: Math.floor(s.exit.x / TS), y: Math.floor((s.exit.y + 24) / TS) - 1 });
  return g;
}

const HOLD = 26;
  let edges = 0;   // ticks of held jump+direction per hop
const inputs = [];
function push(tick) { inputs.push(tick); }
const NEUTRAL = { left: false, right: false, jump: false, jumpHeld: false };

let guard = 0;
while (s.phase !== 'won' && s.tick < 30000 && edges < 200) {
  // never plan mid-air: wait for grounding (a hop that ends mid-fall resolves here)
  if (!s.player.onGround) { const n = { left: false, right: false, jump: false, jumpHeld: false }; push(n); game.update(n); game.drainEvents(); s.time = s.tick / 60; continue; }
  const px = Math.floor(s.player.x / TS), py = Math.floor(s.player.y / TS);
  const goals = goalsInOrder();
  let path = null;
  for (const g of goals) { path = bfsPath({ x: px, y: py }, g); if (path) break; }
  if (!path || !path.length) { console.error('no plan from', px + ',' + py, 'goals', JSON.stringify(goals)); process.exit(1); }
  // execute the FIRST edge with commitment
  const step = path[0];
  const dir = step.x > px ? 1 : (step.x < px ? -1 : 0);
  const rising = step.y < py;
  const jump = rising || (step.y === py && Math.abs(step.x - px) >= 2); // dy0 gap hop
  // align phase: walk toward the step column (grounded, no jump); never step onto/under a
  // deadly column — hop from the current cell instead (edges are tolerant to ±1 takeoff)
  let aligned = false;
  for (let i = 0; i < 120 && !aligned; i++) {
    const cx = Math.floor(s.player.x / TS);
    const cy = Math.floor(s.player.y / TS);
    if (!s.player.onGround) break; // mid-air: nothing to align, execute the hop as-is
    const d = step.x - cx;
    if (Math.abs(s.player.x - (step.x * TS + TS / 2)) < TS * 0.75 && Math.abs(d) <= 1) { aligned = true; break; }
    const ahead = cx + Math.sign(d || 1);
    if (!stand(ahead, cy)) break; // wall or no floor at this level: stop, let the hop execute
    push({ left: d < 0, right: d > 0, jump: false, jumpHeld: false });
    game.update({ left: d < 0, right: d > 0, jump: false, jumpHeld: false });
    game.drainEvents(); s.time = s.tick / 60;
    if (s.phase === 'won') break;
  }
  if (s.phase === 'won') break;
  // align may stop at an edge or imprecisely — the hop below executes from wherever the
  // player stands; BFS verified the edge is traversable from this cell
  // hop phase (jump edges): hold jump+locked direction for the whole flight (mid-flight
  // steering flips landed the player back on the takeoff platform); walk edges: hold dir only
  const px0 = px;
  for (let i = 0; i < HOLD + 34; i++) {
    const cxNow = Math.floor(s.player.x / TS);
    if (!jump && cxNow === step.x && s.player.onGround) break; // walk edge: target cell already reached
    const dcol = step.x - Math.floor(s.player.x / TS);
    const d = jump ? (Math.abs(step.x - px0) <= 1 ? (dcol === 0 ? 0 : Math.sign(dcol)) : dir) : dir;
    const inp = jump ? { left: d < 0, right: d > 0, jump: i === 0, jumpHeld: i < 14 } : { left: d < 0, right: d > 0, jump: false, jumpHeld: false };
    push(inp);
    game.update(inp);
    game.drainEvents();
    s.time = s.tick / 60;
    const cx = Math.floor(s.player.x / TS), cy = Math.floor(s.player.y / TS);
    if (cx === step.x && cy === step.y && s.player.onGround) break;
    if (s.phase === 'won') break;
  }
}

if (s.phase !== 'won') { console.error('planner did not reach WIN; tick', s.tick); process.exit(1); }
console.log('WIN reached at tick', s.tick, 'deaths', s.deaths, 'inputs recorded:', inputs.length);
fs.writeFileSync(path.join(__filename, '..', 'win-inputs-seed1.json'), JSON.stringify({ seed: 1, ticks: inputs.length, inputs }, null, 0));
console.log('wrote win-inputs-seed1.json');
