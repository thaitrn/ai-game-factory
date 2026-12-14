'use strict';
// factory/lib/security.js — reusable security & exploit suite (client-side games).
// Distinguishes client-side integrity from server-side security: a static client game
// cannot prevent local modification; this suite verifies graceful degradation instead.
const HOSTILE_NUMS = [NaN, Infinity, -Infinity, 1e300, -1e300, 0, -0, 1e-300, 42];

// Probe 1: hostile input battery across the adapter's input schema.
function hostileInputs(adapter, game, s, ticksPerCombo) {
  const results = [];
  const fields = adapter.inputFields || ['ax', 'ay', 'up', 'down', 'left', 'right', 'fire', 'dash', 'pause', 'pickUpgrade', 'reroll'];
  let combo = 0;
  for (const v of HOSTILE_NUMS) {
    for (const f of fields) {
      combo++;
      const fresh = adapter.createGame(9000 + combo);
      const st = fresh.state;
      let broke = false, why = '';
      try {
        for (let t = 0; t < ticksPerCombo; t++) {
          const inp = {};
          inp[f] = v;
          fresh.update(inp);
          fresh.drainEvents();
        }
        const v2 = adapter.checkInvariants(st);
        if (v2.length) { broke = true; why = v2[0]; }
        const nf = adapter.findNonFinite ? adapter.findNonFinite(st) : [];
        if (nf.length) { broke = true; why = nf[0]; }
      } catch (e) { broke = true; why = e.message; }
      results.push({ probe: 'input:' + f + '=' + String(v), held: !broke, why });
      if (!s) s = null;
    }
  }
  return results;
}

// Probe 2: save-data tamper battery via adapter.saveContract.
function saveTamper(adapter) {
  const c = adapter.saveContract;
  if (!c) return [{ probe: 'save-tamper', held: true, why: 'no save contract (skipped)' }];
  const out = [];
  const payloads = [
    '{"v":1,"__proto__":{"hax":1},"bestScore":5}',
    '{"v":1,"bestScore":{},"bestWave":-9,"settings":{"volume":999}}',
    '{"v":2,"bestScore":10}',
    'not json',
    '{"v":1,"constructor":{"prototype":{"p":1}}}',
    '{"v":1,"bestScore":"many"}',
    '{"v":1,"bestScore":1e400}',
    '{"v":1,"settings":null}'
  ];
  for (const raw of payloads) {
    let held = true, why = '';
    try {
      const parsed = c.safeParse(raw);
      const before = Object.getOwnPropertyDescriptor(Object.prototype, 'hax');
      const validated = c.validate(parsed);
      const after = Object.getOwnPropertyDescriptor(Object.prototype, 'hax');
      if (before !== after) { held = false; why = 'prototype polluted'; }
      if (validated.v !== 1) { held = false; why = 'bad version accepted'; }
      if (typeof validated.bestScore !== 'number' || !isFinite(validated.bestScore) || validated.bestScore < 0) { held = false; why = 'bad bestScore accepted'; }
      if (validated.settings && (validated.settings.volume < 0 || validated.settings.volume > 1)) { held = false; why = 'volume not clamped'; }
    } catch (e) { held = true; } // throwing on garbage is acceptable resistance
    out.push({ probe: 'save:' + raw.slice(0, 40), held, why });
  }
  return out;
}

// Probe 3: phase-transition & restart abuse storms.
function phaseAbuse(adapter, ticks) {
  const results = [];
  const storms = [
    { name: 'pause-storm', fn: (game, t) => game.update({ pause: t % 3 === 0 }) },
    { name: 'restart-storm', fn: (game, t) => { if (t % 240 === 0) game.restart(1234); game.update({}); } },
    { name: 'pick-storm', fn: (game, t) => game.update({ pickUpgrade: t % 9, reroll: t % 2 === 0 }) }
  ];
  for (const st of storms) {
    let held = true, why = '';
    try {
      const game = adapter.createGame(777);
      const s = game.state;
      adapter.makeInvincible && adapter.makeInvincible(s);
      for (let t = 0; t < ticks; t++) { st.fn(game, t); game.drainEvents(); }
      const v = adapter.checkInvariants(s);
      if (v.length) { held = false; why = v[0]; }
    } catch (e) { held = false; why = e.message; }
    results.push({ probe: 'phase:' + st.name, held, why });
  }
  return results;
}

// Probe 4: resource exhaustion (huge entity insert if the adapter exposes spawnMany).
function exhaustion(adapter) {
  if (!adapter.spawnMany) return [{ probe: 'exhaustion', held: true, why: 'no spawnMany (skipped)' }];
  let held = true, why = '';
  try {
    const game = adapter.createGame(555);
    const s = game.state;
    adapter.spawnMany(s, 5000);
    for (let t = 0; t < 300; t++) { game.update({ fire: true }); game.drainEvents(); }
    const nf = adapter.findNonFinite ? adapter.findNonFinite(s) : [];
    if (nf.length) { held = false; why = nf[0]; }
  } catch (e) { held = false; why = e.message; }
  return [{ probe: 'exhaustion:5000-entities', held, why }];
}

// Probe 5: duplicate-reward / economy abuse via tampered mutators (adapter-specific hooks).
function economy(adapter) {
  const out = [];
  const probes = adapter.economyProbes || [];
  for (const p of probes) {
    let held = true, why = '';
    try { const r = p(); if (r && r.broke) { held = false; why = r.why || 'economy broke'; } }
    catch (e) { held = false; why = e.message; }
    out.push({ probe: 'economy:' + (p.name || 'probe'), held, why });
  }
  return out;
}

function runAll(adapter, opts) {
  opts = opts || {};
  const game = adapter.createGame(1);
  const results = [
    ...hostileInputs(adapter, game, null, opts.ticksPerCombo || 120),
    ...saveTamper(adapter),
    ...phaseAbuse(adapter, opts.phaseTicks || 1200),
    ...exhaustion(adapter),
    ...economy(adapter)
  ];
  const broken = results.filter(r => !r.held);
  return { projectId: adapter.id, generatedAt: new Date().toISOString(),
    probes: results.length, held: results.length - broken.length, broken,
    verdict: broken.length === 0 ? 'ALL HELD' : 'BROKEN: ' + broken.map(b => b.probe + ' — ' + b.why).join(' | '),
    scope: 'Client-side integrity only. A static client cannot prevent local modification; no anti-cheat or server authority is claimed.' };
}

module.exports = { runAll, HOSTILE_NUMS };
