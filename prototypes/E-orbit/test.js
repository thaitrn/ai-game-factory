'use strict';
/* Orbit prototype test harness. Node >= 18, zero deps. Exit 0 only if all checks pass. */
const fs = require('fs');
const path = require('path');

eval(fs.readFileSync(path.join(__dirname, 'core.js'), 'utf8'));
const PROTO = globalThis.PROTO;

let failures = 0;
function report(name, ok, detail) {
  console.log((ok ? 'PASS' : 'FAIL') + '  ' + name + '  —  ' + detail);
  if (!ok) failures++;
}

// 1. Numerical stability: 2 x 60,000 ticks (pure orbit + release/recapture churn).
(function () {
  let sampled = 0, nan = 0, out = 0, min = Infinity, max = -Infinity;
  function scan(g) {
    if (![g.ship.x, g.ship.y, g.ship.vx, g.ship.vy].every(Number.isFinite)) nan++;
    if (g.orbit) {
      const n = g.nodes[g.orbit.node];
      const d = Math.hypot(g.ship.x - n.x, g.ship.y - n.y);
      if (!Number.isFinite(d)) { nan++; return; }
      sampled++;
      if (d < min) min = d;
      if (d > max) max = d;
      if (d < 20 || d > 80) out++;
    }
  }
  const a = PROTO.createGame(7);
  for (let t = 0; t < 60000; t++) { a.step({ action: false }); scan(a); }
  const pureOrbit = sampled;
  const b = PROTO.createGame(7);
  for (let t = 0; t < 60000; t++) { b.step({ action: t % 240 === 0 }); scan(b); }
  report(
    'stability: 2x60k ticks, captured dist within [20,80], no NaN',
    nan === 0 && out === 0 && sampled > 0,
    'sampled=' + sampled + ' (' + pureOrbit + ' pure orbit + ' + (sampled - pureOrbit) +
    ' post-release) nanTicks=' + nan + ' distMin=' + min.toFixed(2) +
    ' distMax=' + max.toFixed(2) + ' violations=' + out
  );
})();

// 2. Determinism: same seed + scripted release timings => identical checkpoints.
(function () {
  const presses = new Set();
  for (let t = 300; t <= 6000; t += 400) { presses.add(t); presses.add(t + 1); }
  function run() {
    const g = PROTO.createGame(42);
    const marks = [];
    for (let t = 1; t <= 6000; t++) {
      g.step({ action: presses.has(t) });
      if (t % 600 === 0) {
        marks.push('t' + t + ':(' + Math.round(g.ship.x) + ',' + Math.round(g.ship.y) + ')' +
          ' n' + g.nodesCaptured + ' s' + g.sparks + ' h' + g.hearts);
      }
    }
    return marks.join('  ');
  }
  const a = run();
  const b = run();
  report(
    'determinism: same seed + script, identical every 600 ticks',
    a === b,
    a === b ? '10/10 checkpoints identical; last: ' + a.split('  ').pop() : 'A=' + a + ' | B=' + b
  );
})();

// 3. Alignment bot: release when velocity aims at a nearby uncaptured node.
//    If no node has been captured for 1500 ticks, rotate the target choice to
//    break deterministic ping-pong cycles between already-captured rings.
function alignmentBot(seed, maxTicks) {
  const g = PROTO.createGame(seed);
  const THRESH = 0.07; // rad (~4 deg); angular step is ~0.055 rad/tick
  let lastNodes = 1, stall = 0, rotate = 0;
  for (let t = 1; t <= maxTicks; t++) {
    let action = false;
    if (g.phase === 'playing' && g.orbit) {
      if (g.nodesCaptured !== lastNodes) { lastNodes = g.nodesCaptured; stall = 0; rotate = 0; }
      else if (++stall > 1500) { rotate++; stall = 0; }
      const ranked = [];
      for (let i = 0; i < g.nodes.length; i++) {
        if (g.captured[i]) continue;
        const d = Math.hypot(g.nodes[i].x - g.ship.x, g.nodes[i].y - g.ship.y);
        ranked.push([d, i]);
      }
      ranked.sort(function (x, y) { return x[0] - y[0]; });
      const pick = ranked.length ? ranked[rotate % Math.min(3, ranked.length)][1] : -1;
      if (pick >= 0) {
        const aim = Math.atan2(g.nodes[pick].y - g.ship.y, g.nodes[pick].x - g.ship.x);
        const vel = Math.atan2(g.ship.vy, g.ship.vx);
        const err = Math.atan2(Math.sin(aim - vel), Math.cos(aim - vel));
        if (Math.abs(err) < THRESH) action = true;
      }
    }
    g.step({ action });
    if (g.phase !== 'playing') {
      return { outcome: g.phase, ticks: t, nodes: g.nodesCaptured, sparks: g.sparks, hearts: g.hearts };
    }
  }
  return { outcome: 'timeout', ticks: maxTicks, nodes: g.nodesCaptured, sparks: g.sparks, hearts: g.hearts };
}

(function () {
  const seeds = [11, 23, 37, 54, 68];
  const runs = seeds.map(function (s) {
    const r = alignmentBot(s, 180000);
    return 'seed ' + s + ': ' + r.outcome + ' nodes=' + r.nodes + '/20 sparks=' + r.sparks +
      ' hearts=' + r.hearts + ' ticks=' + r.ticks;
  });
  const wins = runs.filter(function (r) { return r.indexOf(': win ') !== -1; }).length;
  report('alignment bot: WIN on >= 3 of 5 seeds', wins >= 3, wins + '/5 — ' + runs.join(' | '));
})();

console.log(failures === 0 ? 'ALL CHECKS PASS' : failures + ' CHECK(S) FAILED');
process.exit(failures === 0 ? 0 : 1);
