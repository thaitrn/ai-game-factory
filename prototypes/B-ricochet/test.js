'use strict';
// Ricochet prototype test harness. Node 24, zero deps: node test.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');

vm.runInThisContext(fs.readFileSync(path.join(__dirname, 'core.js'), 'utf8'), { filename: 'core.js' });
const P = globalThis.PROTO;
const C = P.C;

let pass = 0, fail = 0;
function check(name, ok, detail) {
  console.log((ok ? 'PASS' : 'FAIL') + '  ' + name + (detail ? '  [' + detail + ']' : ''));
  if (ok) pass++; else fail++;
}

// (1) determinism: same seed => identical serialized level layout
for (const s of [1, 42, 1337, 777, 2026]) {
  const d = P.createGame(s).serialize();
  const a = JSON.stringify({ grid: d.grid, crystals: d.crystals, shots: d.shotsTotal });
  const b = JSON.stringify({ grid: P.createGame(s).serialize().grid,
    crystals: P.createGame(s).serialize().crystals, shots: P.createGame(s).serialize().shotsTotal });
  check('layout determinism seed=' + s, a === b,
    'walls=' + d.grid.filter(v => v === 1).length +
    ' crystals=' + d.crystals.length +
    ' targets=' + d.crystals.filter(c => c.target).length +
    ' shots=' + d.shotsTotal);
}

// (1b) determinism: same scripted shot sequence => identical serialized outcome
function scripted(seed) {
  const g = P.createGame(seed);
  const marks = new Set([40, 110, 200, 300, 420]);
  for (let t = 0; t < 1500; t++) {
    const ax = C.W / 2 + 380 * Math.sin(t / 47);
    const ay = 40 + 500 * (0.5 + 0.5 * Math.cos(t / 31));
    g.step({ ax: ax, ay: ay, fire: marks.has(t) });
  }
  return JSON.stringify(g.serialize());
}
for (const s of [7, 99, 314159]) {
  const a = scripted(s), b = scripted(s);
  const d = JSON.parse(a);
  check('outcome determinism seed=' + s, a === b,
    'phase=' + d.phase + ' level=' + d.level + ' tick=' + d.tick +
    ' shotsLeft=' + d.shotsLeft + ' destroyed=' + d.destroyed);
}

// (2) no tunneling: max-speed bullets from 200 angles across 50 seeds never
// end outside the arena or inside a wall tile
let shots = 0, bad = 0, stillFlying = 0;
for (let s = 1; s <= 50; s++) {
  const g = P.createGame(s);
  for (let i = 0; i < 200; i++) {
    const ang = (i / 200) * Math.PI * 2;
    const ax = C.CANNON_X + Math.cos(ang) * 120, ay = C.CANNON_Y + Math.sin(ang) * 120;
    const before = g.dead.length;
    let fired = false;
    for (let t = 0; t < 600; t++) {
      g.phase = 'play'; g.shotsLeft = 1; // harness keeps firing legal
      g.step({ ax: ax, ay: ay, fire: !fired });
      fired = true;
      if (g.dead.length > before) break;
    }
    shots++;
    if (g.dead.length === before) { stillFlying++; bad++; continue; }
    const d = g.dead[g.dead.length - 1];
    const tx = Math.floor(d.x / C.TILE), ty = Math.floor(d.y / C.TILE);
    const inside = d.x >= 0 && d.x <= C.W && d.y >= 0 && d.y <= C.H;
    const notWall = tx >= 0 && ty >= 0 && tx < C.COLS && ty < C.ROWS && g.grid[ty * C.COLS + tx] !== 1;
    if (!inside || !notWall) bad++;
  }
}
check('no tunneling 200 angles x 50 seeds', bad === 0,
  shots + ' shots, ' + bad + ' violations, ' + stillFlying + ' never settled');

// (3) chain correctness: crafted board, one detonation chain-destroys an exact set
{
  const g = P.createGame(2026);
  g.grid.fill(0);
  const mk = function (id, tx, ty, target) {
    return { id: id, tx: tx, ty: ty, x: tx * C.TILE + C.TILE / 2, y: ty * C.TILE + C.TILE / 2,
      target: target, alive: true, hop: 0 };
  };
  // A(180,300) -> B(220,340) d=56.6 -> C(260,340) d=40 -> D(340,340) d=80 (inclusive)
  // -> E(420,340) d=80 -> F(460,300) d=56.6 ; G(60,60) far away survives.
  // C is 89.4 from A: reachable ONLY via BFS chaining, not the first blast.
  g.crystals = [mk(1, 4, 7, true), mk(2, 5, 8, false), mk(3, 6, 8, false),
    mk(4, 8, 8, false), mk(5, 10, 8, false), mk(6, 11, 7, false), mk(7, 1, 1, true)];
  g.phase = 'play';
  const n = g.detonate(1);
  const dead = g.crystals.filter(c => !c.alive).map(c => c.id).sort((a, b) => a - b);
  check('chain BFS exact destroyed set {1..6}, 7 survives',
    JSON.stringify(dead) === '[1,2,3,4,5,6]' && g.crystals[6].alive === true && n === 6,
    'dead=' + JSON.stringify(dead) + ' detonations=' + n + ' survivor7=' + g.crystals[6].alive);
  g.detonate(7);
  check('level clears when last target dies', g.phase === 'levelClear',
    'phase=' + g.phase + ' targetsAlive=' + g.crystals.filter(c => c.alive && c.target).length);
}

// (4) bot: random legal shots across 20 seeds terminate without exceptions
let botOK = 0;
const botNotes = [];
for (let s = 1000; s < 1020; s++) {
  const g = P.createGame(s);
  let a = (s * 2654435761) >>> 0;
  const rnd = function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  let t = 0, legal = true;
  try {
    while (g.phase !== 'gameWon' && g.phase !== 'lost' && t < 200000) {
      const fire = g.phase === 'play' && g.shotsLeft > 0 && t % 40 === 0 && rnd() < 0.85;
      g.step({ ax: rnd() * C.W, ay: rnd() * C.H, fire: fire });
      if (g.shotsLeft < 0) legal = false;
      t++;
    }
  } catch (e) { legal = false; }
  const done = g.phase === 'gameWon' || g.phase === 'lost';
  if (legal && done) botOK++;
  botNotes.push(s + ':' + g.phase + '@L' + g.level);
}
check('bot random legal shots terminate, 20 seeds', botOK === 20,
  botOK + '/20 e.g. ' + botNotes.slice(0, 3).join(' '));

console.log('SUMMARY: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
