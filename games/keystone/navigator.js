// navigator.js — BFS keys-collector (single source of truth: test.js + functional-probe.js)
'use strict';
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


module.exports = { makeBot };
