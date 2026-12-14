'use strict';
// games/keystone/factory.adapter.js — factory glue for Keystone (platformer, production game 2).
'use strict';
const path = require('path');
const { loadModules } = require('../../factory/lib/harness');

const SRC = path.join(__dirname);
const CORE = ['core.js']; // Keystone ships a single-file deterministic core
const NR = loadModules(SRC, CORE, 'PROTO');
// loadModules attaches to globalThis.PROTO — wrap for consistency with the v1 namespace style
const P = NR;

function observe(s) {
  const threats = [];
  // Keystone has no enemies in v1 scope: spikes/sentries are static hazards
  return {
    phase: s.phase,
    outcome: s.phase === 'won' ? 'win' : (s.phase === 'gameover' ? 'lose' : null),
    player: { x: s.player.x, y: s.player.y, hp: s.lives, maxHp: 3 },
    threats,
    pickups: s.keys.filter(k => !k.got).map(k => ({ x: k.x, y: k.y, value: 1 })),
    objective: s.exit.open ? { x: s.exit.x, y: s.exit.y } : null,
    progressLabel: 'level ' + (s.level + 1)
  };
}

// intent -> platformer input. The bot expresses targets; this synthesizes run/jump.
function navigate(s, intent, rng) {
  const p = s.player;
  const inp = { left: false, right: false, jump: false, jumpHeld: false };
  let tx = null;
  if (intent.mode === 'seek' && intent.target) tx = intent.target.x;
  else if ((intent.mode === 'goto' || intent.mode === 'collect') && intent.target) tx = intent.target.x;
  else if (intent.mode === 'flee' && intent.target) tx = 2 * p.x - intent.target.x;
  if (tx !== null) {
    const d = tx - p.x;
    inp.right = d > 8; inp.left = d < -8;
  }
  return inp;
}

module.exports = {
  id: 'keystone',
  loadCore: () => P,
  createGame: (seed, opts) => P.createGame(seed, opts),
  makeRng: (seed) => { let a = seed >>> 0; return { next: () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; } }; },
  observe,
  navigate,
  eventMap: (ev) => (ev.t === 'key' ? { kind: 'resource', amount: 1 } : (ev.t === 'death' ? { kind: 'damageTaken', amount: 1 } : null)),
  deathCause: (s) => (s.phase === 'gameover' ? 'lives0' : null),
  checkInvariants: (s) => {
    const v = [];
    if (s.lives < 0 || s.lives > 3) v.push('lives=' + s.lives);
    if (!isFinite(s.player.x) || !isFinite(s.player.y)) v.push('player nonfinite');
    if (s.player.x < 0 || s.player.x > 960 || s.player.y > 540 + 60) v.push('player out of world');
    if (s.wave !== undefined) v.push('foreign state');
    return v;
  },
  findNonFinite: (s) => { const out = []; const walk = (o, p) => { for (const k in o) { if (typeof o[k] === 'number' && !isFinite(o[k])) out.push(p + '.' + k + '=' + o[k]); else if (o[k] && typeof o[k] === 'object') walk(o[k], p + '.' + k); } }; walk(s, 'root'); return out; },
  makeInvincible: (s) => { /* keystone death is positional; god-mode = teleport to safety each tick is not needed for perf */ },
  applyConfigPatch(patch) {
    const saved = JSON.stringify({ LEVELS: 5 });
    return () => { void saved; };
  },
  saveContract: null,
  economyProbes: [],
  inputFields: ['left', 'right', 'jump', 'jumpHeld'],
  perf: {
    budgetMsPerTick: 8.33,
    scenarios: [
      { name: 'baseline', seed: 11, ticks: 20000, god: true, memory: true },
      { name: 'stress-fall-chain', seed: 21, ticks: 6000, god: true }
    ]
  },
  viewports: [[1280, 800]]
};
