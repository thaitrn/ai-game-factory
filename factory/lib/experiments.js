'use strict';
// factory/lib/experiments.js — one-parameter-group-at-a-time balance experiments.
// Same seeds, same archetypes, baseline vs patched; regression detection; JSON record each.
const bots = require('./bots');

function deepMerge(dst, src) {
  for (const k of Object.keys(src)) {
    if (src[k] && typeof src[k] === 'object' && !Array.isArray(src[k])) {
      if (!dst[k] || typeof dst[k] !== 'object') dst[k] = {};
      deepMerge(dst[k], src[k]);
    } else dst[k] = src[k];
  }
  return dst;
}

// patch via adapter.applyConfigPatch; runs baseline+patched with identical seed lists.
function runExperiment(adapter, opts) {
  const { label, patch, seeds, archetypes, capTicks } = opts;
  const runBatch = (note) => {
    const rows = [];
    for (const seed of seeds) for (const a of archetypes) {
      rows.push(bots.runGameplay(adapter, { archetype: a, seed, capTicks, opts: note }));
    }
    return rows;
  };
  const baseline = runBatch(null);
  const restore = adapter.applyConfigPatch(patch);
  let patched;
  try { patched = runBatch(null); }
  finally { restore(); }
  const sum = (rows, f) => rows.reduce((a, r) => a + f(r), 0);
  const wr = (rows) => rows.filter(r => r.outcome === 'win').length / rows.length;
  const wave = (rows) => sum(rows, r => {
    const m = /(\d+)/.exec(r.progressLabel || ''); return m ? +m[1] : 0;
  }) / rows.length;
  const delta = {
    winRateBaseline: +wr(baseline).toFixed(4), winRatePatched: +wr(patched).toFixed(4),
    avgWaveBaseline: +wave(baseline).toFixed(2), avgWavePatched: +wave(patched).toFixed(2)
  };
  const byArch = {};
  for (const a of archetypes) {
    const b = baseline.filter(r => r.archetype === a), p = patched.filter(r => r.archetype === a);
    byArch[a] = { winBaseline: b.filter(r => r.outcome === 'win').length, winPatched: p.filter(r => r.outcome === 'win').length,
      waveBaseline: +(sum(b, r => { const m = /(\d+)/.exec(r.progressLabel || ''); return m ? +m[1] : 0; }) / b.length).toFixed(2),
      wavePatched: +(sum(p, r => { const m = /(\d+)/.exec(r.progressLabel || ''); return m ? +m[1] : 0; }) / p.length).toFixed(2) };
  }
  const regressions = [];
  for (const [a, v] of Object.entries(byArch)) {
    if (v.wavePatched < v.waveBaseline - 1.5) regressions.push(a + ': avg wave dropped ' + v.waveBaseline + '→' + v.wavePatched);
  }
  return { label, patch, seeds, archetypes, capTicks, delta, byArchetype: byArch,
    regressions, generatedAt: new Date().toISOString(),
    note: 'One parameter group changed at a time; identical seeds; recommendation only — shipped game untouched.' };
}

module.exports = { runExperiment, deepMerge };
