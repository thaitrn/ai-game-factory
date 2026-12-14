// Chrono Arena — headless test suite (Node >= 18, zero deps).
// Loads core.js in a vm context and checks determinism, rewind, and a bot run.
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const code = fs.readFileSync(path.join(__dirname, 'core.js'), 'utf8');
const sandbox = {};
vm.createContext(sandbox);
vm.runInContext(code, sandbox, { filename: 'core.js' });
const PROTO = sandbox.PROTO;

let total = 0, fails = 0;
function check(name, ok, detail) {
  total++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`);
  console.log(`      ${detail}`);
  if (!ok) fails++;
}

function roundState(v) {
  if (typeof v === 'number') return Math.round(v * 100) / 100;
  if (Array.isArray(v)) return v.map(roundState);
  if (v && typeof v === 'object') {
    const out = {};
    for (const k of Object.keys(v)) out[k] = roundState(v[k]);
    return out;
  }
  return v;
}

const META_KEYS = ['tick', 'survived', 'score', 'energy', 'outcome', 'rewinding'];
function worldJson(state) {
  const copy = JSON.parse(JSON.stringify(state));
  for (const k of META_KEYS) delete copy[k];
  return JSON.stringify(roundState(copy));
}

// Shared scripted input: pseudo-random weaving + constant fire toward a moving point.
function scriptInput(t) {
  return {
    up: t % 17 < 6, down: t % 23 < 5, left: t % 29 < 7, right: t % 31 < 8,
    ax: 480 + 300 * Math.cos(t * 0.013), ay: 300 + 220 * Math.sin(t * 0.017),
    fire: t % 5 !== 0, rewind: false,
  };
}

// --- 1. determinism: same seed + 3600 identical ticks => identical state JSON ---
{
  const SEED = 1234;
  const a = PROTO.createGame(SEED);
  const b = PROTO.createGame(SEED);
  for (let t = 0; t < 3600; t++) {
    const inp = scriptInput(t);
    a.update(inp);
    b.update(inp);
  }
  const ja = worldJson(a.state);
  const jb = worldJson(b.state);
  check(
    `determinism (seed ${SEED}, 3600 identical ticks)`,
    ja === jb,
    `state JSON ${ja.length} chars matched=${ja === jb}, score=${a.state.score}, ` +
      `hp=${a.state.hp}, enemies=${a.state.enemies.length}, outcome=${a.state.outcome}`
  );

  const c = PROTO.createGame(4321);
  for (let t = 0; t < 3600; t++) c.update(scriptInput(t));
  const jc = worldJson(c.state);
  check(
    'different seed diverges (seed 4321 vs 1234)',
    jc !== ja,
    `seed 1234 score=${a.state.score} hp=${a.state.hp} | seed 4321 score=${c.state.score} ` +
      `hp=${c.state.hp}, states differ=${jc !== ja}`
  );
}

// --- 2. rewind correctness: 5 s forward, 2 s rewind => equals snapshot from ~2 s earlier ---
{
  const SEED = 42;
  const g = PROTO.createGame(SEED);
  for (let t = 0; t < 300; t++) g.update(scriptInput(t)); // 5 s
  const snap = worldJson(g.state);
  const mid = { hp: g.state.hp, enemies: g.state.enemies.length, score: g.state.score };
  for (let t = 300; t < 420; t++) g.update(scriptInput(t)); // 2 s forward
  const fwd = { hp: g.state.hp, enemies: g.state.enemies.length, score: g.state.score };
  for (let t = 0; t < 120; t++) {
    g.update({
      up: false, down: false, left: false, right: false,
      ax: g.state.player.x, ay: g.state.player.y, fire: false, rewind: true,
    });
  }
  const back = worldJson(g.state);
  check(
    `rewind 2s restores world snapshot (seed ${SEED})`,
    back === snap,
    `hp ${mid.hp}->${fwd.hp}->${g.state.hp}, enemies ${mid.enemies}->${fwd.enemies}->${g.state.enemies.length}, ` +
      `score kept ${g.state.score}, energy left ${g.state.energy.toFixed(1)}, ` +
      `survived kept ${g.state.survived.toFixed(2)}s, world matched=${back === snap}`
  );
}

// --- 3. headless bot: 3600 ticks, no exceptions, hp in [0,100], entities within bounds +-20 ---
{
  const SEED = 7;
  const g = PROTO.createGame(SEED);
  let bs = 0x9e3779b9;
  function br() {
    bs = (Math.imul(bs, 1664525) + 1013904223) >>> 0;
    return bs / 4294967296;
  }

  let ok = true, badTick = -1, minHp = 100, maxEnemies = 0, endTick = -1, rewTicks = 0;
  let dx = 0, dy = 0, dirT = 0;
  for (let t = 0; t < 3600; t++) {
    if (dirT <= 0) {
      const ang = br() * Math.PI * 2;
      dx = Math.cos(ang); dy = Math.sin(ang);
      dirT = 20 + Math.floor(br() * 30);
    }
    dirT--;
    const rew = g.state.hp < 45 && g.state.energy > 30;
    if (rew) rewTicks++;
    g.update({
      up: dy < -0.3, down: dy > 0.3, left: dx < -0.3, right: dx > 0.3,
      ax: br() * 960, ay: br() * 600, fire: br() < 0.6, rewind: rew,
    });
    const st = g.state;
    minHp = Math.min(minHp, st.hp);
    maxEnemies = Math.max(maxEnemies, st.enemies.length);
    if (st.hp < 0 || st.hp > 100) { ok = false; badTick = t; }
    const ents = [st.player].concat(st.enemies, st.bullets);
    for (const ent of ents) {
      if (!(ent.x >= -20 && ent.x <= 980 && ent.y >= -20 && ent.y <= 620)) { ok = false; badTick = t; }
    }
    if (st.outcome && endTick < 0) endTick = t;
  }
  check(
    `headless bot (seed ${SEED}, 3600 ticks, random-walk + fire + panic rewind)`,
    ok,
    `ticks=3600, minHp=${minHp}, maxEnemies=${maxEnemies}, score=${g.state.score}, ` +
      `outcome=${g.state.outcome || 'none'}@tick${endTick}, rewindTicks=${rewTicks}, ` +
      `firstViolationTick=${badTick}`
  );
}

console.log('---');
console.log(`${total} checks, ${fails} failed`);
process.exit(fails === 0 ? 0 : 1);
