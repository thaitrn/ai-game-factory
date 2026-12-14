'use strict';
// games/neon-rift/factory.adapter.js — the ONLY game-specific glue between the reusable
// factory and the frozen Neon Rift 1.0.0 codebase. Lives outside game/ so the shipped game
// is never modified by factory work.
'use strict';
const path = require('path');
const { loadModules } = require('../../factory/lib/harness');

const SRC = path.join(__dirname, '..', '..', 'game', 'src');
const CORE = ['01_util.js', '02_config.js', '03_economy.js', '04_waves.js', '05_entities.js', '06_game.js', '07_invariants.js', '12_save.js'];

const NR = loadModules(SRC, CORE, 'NR');

function observe(s) {
  const threats = s.enemies.map(e => ({ x: e.x, y: e.y, type: e.type, distance: Math.hypot(e.x - s.player.x, e.y - s.player.y) }))
    .sort((a, b) => a.distance - b.distance);
  const pickups = s.orbs.map(o => ({ x: o.x, y: o.y, value: o.value }));
  return {
    phase: s.phase,
    outcome: s.phase === 'win' ? 'win' : (s.phase === 'gameover' ? 'lose' : null),
    player: { x: s.player.x, y: s.player.y, hp: s.player.hp, maxHp: s.player.maxHp },
    threats, pickups,
    objective: null,
    progressLabel: 'wave ' + s.wave
  };
}

// intent -> concrete twin-stick input. Combat synthesis lives here so archetypes stay
// genre-agnostic. Firing: always aim at the nearest threat while it exists.
function navigate(s, intent, rng) {
  const p = s.player;
  const inp = { fire: true, pickUpgrade: -1, reroll: false };
  if (s.phase === 'upgrade') inp.pickUpgrade = Math.floor(rng.next() * Math.max(1, s.offers.length));
  if (s.phase === 'upgrade' && rng.next() < 0.12) inp.reroll = true;
  let tx = null, ty = null;
  const o = observe(s);
  const t = o.threats[0];
  if (intent.mode === 'seek' && intent.target) { tx = intent.target.x; ty = intent.target.y; }
  else if (intent.mode === 'flee' && intent.target) {
    tx = 2 * p.x - intent.target.x; ty = 2 * p.y - intent.target.y;
    if (intent.keepDist && t && t.distance > intent.keepDist) { tx = null; ty = null; }
  } else if ((intent.mode === 'goto' || intent.mode === 'collect') && intent.target) {
    tx = intent.target.x; ty = intent.target.y;
  }
  if (tx !== null) {
    const dx = tx - p.x, dy = ty - p.y;
    inp.right = dx > 12; inp.left = dx < -12;
    inp.down = dy > 12; inp.up = dy < -12;
  }
  if (t) { inp.ax = t.x - p.x; inp.ay = t.y - p.y; }
  if ((intent.mode === 'seek' || intent.fast) && t && t.distance < 120 && p.dashCd <= 0) inp.dash = true;
  return inp;
}

function eventMap(ev) {
  switch (ev.t) {
    case 'hit': return { kind: 'damageDealt' };
    case 'hurt': return { kind: 'damageTaken' };
    case 'orb': return { kind: 'resource', amount: 1 };
    case 'kill': return { kind: 'kill' };
    case 'upgrade': return { kind: 'upgrade', id: ev.id };
    default: return null;
  }
}

module.exports = {
  id: 'neon-rift',
  loadCore: () => NR,
  createGame: (seed, opts) => NR.createGame(seed, opts),
  makeRng: NR.makeRng,
  observe,
  navigate,
  eventMap,
  deathCause: (s) => (s.phase === 'gameover' ? 'hp0' : null),
  checkInvariants: (s) => NR.checkInvariants(s),
  findNonFinite: (s) => NR.findNonFinite(s),
  makeInvincible: (s) => { s.player.maxHp = 1e6; s.player.hp = 1e6; },
  spawnMany: (s, n) => {
    for (let i = 0; i < n; i++) {
      const types = ['chaser', 'shooter', 'splitter'];
      NR.Entities.spawnEnemy(s, types[i % 3], 40 + (i * 53) % (NR.WIDTH - 80), 40 + (i * 89) % (NR.HEIGHT - 80), i % 10 === 0);
    }
  },
  applyConfigPatch(patch) {
    const saved = JSON.parse(JSON.stringify(NR.CONFIG));
    deepMerge(NR.CONFIG, patch);
    return () => deepMerge(NR.CONFIG, saved);
  },
  saveContract: {
    key: NR.Save.KEY,
    makeDefaults: NR.Save.defaults,
    validate: NR.Save.validate,
    safeParse: NR.safeJsonParse
  },
  perf: {
    budgetMsPerTick: 8.33,
    scenarios: [
      { name: 'baseline', seed: 11, ticks: 20000, god: true },
      { name: 'wave15-pressure', seed: 14, ticks: 20000, god: true, opts: { wave: 15 } },
      { name: 'stress-500-enemies', seed: 21, ticks: 3000, stress: { enemies: 500 } },
      { name: 'memory-60k', seed: 31, ticks: 60000, god: true, memory: true }
    ]
  },
  viewports: [[1280, 800], [900, 700]]
};

function deepMerge(dst, src) {
  for (const k of Object.keys(src)) {
    if (src[k] && typeof src[k] === 'object' && !Array.isArray(src[k])) {
      if (!dst[k] || typeof dst[k] !== 'object') dst[k] = {};
      deepMerge(dst[k], src[k]);
    } else dst[k] = src[k];
  }
  return dst;
}
