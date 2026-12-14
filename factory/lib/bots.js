'use strict';
// factory/lib/bots.js — reusable gameplay-testing framework.
//
// CONTRACT (game adapter, one file per game):
//   observe(state) -> {phase, outcome:null|'win'|'lose', player{x,y,hp,maxHp},
//                      threats[{x,y,type,distance}], objective{x,y}|null,
//                      pickups[{x,y,value}], progressLabel}
//   navigate(state, intent, rng) -> concrete input    // intent -> real controls (aim/fire/jump)
//   checkInvariants(state) -> [violations]
//   eventMap(ev) -> {kind:'damageDealt'|'damageTaken'|'resource'|'kill'|'upgrade', amount, id}|null
//   deathCause(state) -> string|null
//
// Archetypes emit INTENTS ({mode:'seek'|'flee'|'hold'|'goto'|'collect', target, keepDist});
// navigation and combat synthesis live in the adapter — so the same ten archetypes work for
// any genre. Bot metrics are NOT treated as human balance data (see GAMEPLAY_TESTING.md).
const { wilson } = require('./report');

function nearest(list) { return list && list.length ? list[0] : null; }

const ARCHETYPES = {
  aggressive(o) {
    const t = nearest(o.threats);
    return t ? { mode: 'seek', target: { x: t.x, y: t.y } }
             : (o.objective ? { mode: 'goto', target: o.objective } : { mode: 'hold' });
  },
  defensive(o) {
    const t = nearest(o.threats);
    return t && t.distance < 260 ? { mode: 'flee', target: { x: t.x, y: t.y } } : { mode: 'hold' };
  },
  kiter(o) {
    const t = nearest(o.threats);
    return t ? { mode: 'flee', target: { x: t.x, y: t.y }, keepDist: 220 } : { mode: 'hold' };
  },
  passive(o) {
    const t = nearest(o.threats);
    return t && t.distance < 150 ? { mode: 'flee', target: { x: t.x, y: t.y } } : { mode: 'hold' };
  },
  speedrunner(o) {
    return o.objective ? { mode: 'goto', target: o.objective, fast: true } : { mode: 'hold' };
  },
  'objective-focused'(o) {
    const p = bestPickup(o);
    if (p) return { mode: 'collect', target: p };
    return o.objective ? { mode: 'goto', target: o.objective }
                       : { mode: 'seek', target: nearest(o.threats) };
  },
  explorer(o, m) {
    const cell = nearestUnvisited(o, m.visited);
    return cell ? { mode: 'goto', target: cell, explore: true } : ARCHETYPES.aggressive(o, m);
  },
  'resource-optimizer'(o, m) {
    const p = bestPickup(o);
    return p ? { mode: 'collect', target: p } : ARCHETYPES.aggressive(o, m);
  },
  random(o, m) {
    const r = m.rng.next();
    const t = nearest(o.threats);
    if (r < 0.3 && t) return { mode: 'flee', target: { x: t.x, y: t.y } };
    if (r < 0.6 && t) return { mode: 'seek', target: { x: t.x, y: t.y } };
    if (r < 0.8 && o.objective) return { mode: 'goto', target: o.objective };
    const p = bestPickup(o);
    return p ? { mode: 'collect', target: p } : { mode: 'hold' };
  },
  adaptive(o) {
    // switches posture from live state: hurt -> flee; safe pickup -> collect; close threat
    // -> flee; objective near -> push; otherwise hunt.
    const hpRatio = o.player.maxHp > 0 ? o.player.hp / o.player.maxHp : 1;
    const t = nearest(o.threats);
    if (hpRatio < 0.3 && t) return { mode: 'flee', target: { x: t.x, y: t.y }, keepDist: 320 };
    if (t && t.distance < 140) return { mode: 'flee', target: { x: t.x, y: t.y }, keepDist: 240 };
    const p = bestPickup(o);
    if (p && (!t || t.distance > 200)) return { mode: 'collect', target: p };
    if (o.objective && (!t || t.distance > 260)) return { mode: 'goto', target: o.objective };
    return t ? { mode: 'seek', target: { x: t.x, y: t.y } } : { mode: 'hold' };
  }
};

function bestPickup(o) {
  if (!o.pickups || !o.pickups.length) return null;
  let best = null, score = -Infinity;
  for (const p of o.pickups) {
    const d = Math.hypot(p.x - o.player.x, p.y - o.player.y) || 1;
    const s = (p.value || 1) / d;
    if (s > score) { score = s; best = { x: p.x, y: p.y, value: p.value }; }
  }
  return best;
}

function nearestUnvisited(o, visited) {
  const CELL = 64, cx = Math.floor(o.player.x / CELL), cy = Math.floor(o.player.y / CELL);
  for (let r = 1; r < 24; r++) {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      const x = cx + dx, y = cy + dy, k = x + ',' + y;
      if (x < 0 || y < 0 || x > 40 || y > 40 || visited.has(k)) continue;
      return { x: x * CELL + CELL / 2, y: y * CELL + CELL / 2, cell: k };
    }
  }
  return null;
}

// One gameplay run. Deterministic per (adapter, archetype, seed).
function runGameplay(adapter, opts) {
  opts = opts || {};
  const archetype = opts.archetype || 'aggressive';
  const capTicks = opts.capTicks || 14400;
  const sampleEvery = opts.sampleEvery || 10;
  const fn = ARCHETYPES[archetype];
  if (!fn) throw new Error('unknown archetype: ' + archetype);
  const mem = { visited: new Set(), rng: adapter.makeRng((seed32(opts.seed || 1) ^ 0x5f3759df) >>> 0) };
  const game = adapter.createGame(opts.seed || 1, opts.opts);
  const s = game.state;
  const metrics = {
    damageDealt: 0, damageTaken: 0, kills: 0, resourcesGained: 0, upgradesPicked: [],
    deaths: 0, distanceMoved: 0, coverageCells: 0
  };
  const violations = [];
  let prev = adapter.observe(s), prevPos = { x: prev.player.x, y: prev.player.y };
  if (opts.god) adapter.makeInvincible && adapter.makeInvincible(s);
  for (let t = 0; t < capTicks; t++) {
    const o = adapter.observe(s);
    if (o.outcome) break;
    const intent = fn(o, mem);
    if (intent.target && intent.target.cell) mem.visited.add(intent.target.cell);
    game.update(adapter.navigate(s, intent, mem.rng));
    const evs = game.drainEvents();
    for (const ev of evs) {
      const m = adapter.eventMap(ev);
      if (!m) continue;
      if (m.kind === 'damageDealt') metrics.damageDealt += m.amount || 1;
      else if (m.kind === 'damageTaken') { metrics.damageTaken += m.amount || 1; metrics.deaths++; }
      else if (m.kind === 'resource') metrics.resourcesGained += m.amount || 0;
      else if (m.kind === 'kill') metrics.kills++;
      else if (m.kind === 'upgrade') metrics.upgradesPicked.push(m.id);
    }
    if (t % sampleEvery === 0) {
      const v = adapter.checkInvariants(s);
      for (const x of v) violations.push('tick ' + t + ': ' + x);
      const nf = adapter.findNonFinite ? adapter.findNonFinite(s) : [];
      for (const x of nf) violations.push('tick ' + t + ' nonfinite: ' + x);
      metrics.distanceMoved += Math.hypot(o.player.x - prevPos.x, o.player.y - prevPos.y);
      prevPos = { x: o.player.x, y: o.player.y };
    }
    if (mem.visited.size > metrics.coverageCells) metrics.coverageCells = mem.visited.size;
  }
  const o = adapter.observe(s);
  return {
    archetype, seed: opts.seed || 1, phase: o.phase, outcome: o.outcome || 'timeout',
    deathCause: adapter.deathCause(s), survivalTicks: s.tick,
    progressLabel: o.progressLabel, hp: Math.round(o.player.hp), maxHp: o.player.maxHp,
    ...metrics, invariantViolations: violations
  };
}

function seed32(n) { return (n >>> 0) || 1; }

// Aggregate a batch of runs into the gameplay-testing report body.
function aggregate(runs) {
  const out = { archetypes: {}, overall: {} };
  const by = {};
  for (const r of runs) (by[r.archetype] = by[r.archetype] || []).push(r);
  for (const [name, rows] of Object.entries(by)) {
    const wins = rows.filter(r => r.outcome === 'win').length;
    const surv = rows.map(r => r.survivalTicks).sort((a, b) => a - b);
    out.archetypes[name] = {
      n: rows.length,
      wins,
      winRate: wilson(wins, rows.length),
      survivalTicks: { p25: surv[Math.floor(surv.length * .25)], p50: surv[Math.floor(surv.length * .5)],
        p90: surv[Math.floor(surv.length * .9)], mean: Math.round(surv.reduce((a, v) => a + v, 0) / rows.length) },
      damageDealt: Math.round(rows.reduce((a, r) => a + r.damageDealt, 0) / rows.length),
      damageTaken: Math.round(rows.reduce((a, r) => a + r.damageTaken, 0) / rows.length),
      kills: +(rows.reduce((a, r) => a + r.kills, 0) / rows.length).toFixed(1),
      resourcesGained: Math.round(rows.reduce((a, r) => a + r.resourcesGained, 0) / rows.length),
      distanceMoved: Math.round(rows.reduce((a, r) => a + r.distanceMoved, 0) / rows.length),
      coverageCells: Math.round(rows.reduce((a, r) => a + r.coverageCells, 0) / rows.length),
      topUpgrade: topPick(rows),
      deathCauses: rows.reduce((a, r) => { a[r.deathCause || r.outcome] = (a[r.deathCause || r.outcome] || 0) + 1; return a; }, {}),
      invariantViolations: rows.reduce((a, r) => a + r.invariantViolations.length, 0)
    };
  }
  out.overall = { runs: runs.length, wins: runs.filter(r => r.outcome === 'win').length };
  return out;
}

function topPick(rows) {
  const c = {};
  for (const r of rows) for (const u of r.upgradesPicked) c[u] = (c[u] || 0) + 1;
  const k = Object.keys(c).sort((a, b) => c[b] - c[a])[0];
  return k ? k + '×' + c[k] : null;
}

module.exports = { ARCHETYPES, runGameplay, aggregate, bestPickup, nearest };
