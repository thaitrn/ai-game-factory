// Neon Rift - Node test suite. No deps: loads core.js via fs + vm.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const src = fs.readFileSync(path.join(__dirname, 'core.js'), 'utf8');
const sandbox = {};
vm.createContext(sandbox);
vm.runInContext(src, sandbox, { filename: 'core.js' });
const PROTO = sandbox.PROTO;
if (!PROTO) { console.log('FAIL  core.js did not attach globalThis.PROTO'); process.exit(1); }
let pass = 0, fail = 0;
function check(name, ok, detail) {
  console.log((ok ? 'PASS' : 'FAIL') + '  ' + name + (detail ? '  [' + detail + ']' : ''));
  if (ok) pass++; else fail++;
}
function hashState(s) {
  const str = JSON.stringify(s);
  let h = 5381;
  for (let i = 0; i < str.length; i++) h = ((h * 33) + str.charCodeAt(i)) | 0;
  return (h >>> 0).toString(16) + '/' + str.length;
}
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hasBadNums(v) {
  if (typeof v === 'number') return !isFinite(v);
  if (Array.isArray(v)) return v.some(hasBadNums);
  if (v && typeof v === 'object') return Object.values(v).some(hasBadNums);
  return false;
}
// 1. Determinism: same seed + identical scripted inputs => identical state hashes.
{
  const scriptInput = t => ({
    up: t % 97 < 30, down: t % 89 < 25, left: t % 83 < 20, right: t % 79 < 28,
    ax: Math.cos(t / 31), ay: Math.sin(t / 17),
    fire: t % 13 < 9, dash: t % 210 < 3,
    pickUpgrade: t % 240 === 239 ? 0 : -1, reroll: false,
  });
  const a = PROTO.createGame(20260420), b = PROTO.createGame(20260420);
  let ok = true, bad = '', last = '';
  for (let t = 0; t < 7200; t++) {
    const inp = scriptInput(t);
    a.update(inp); b.update(inp);
    if ((t + 1) % 1800 === 0) {
      const ha = hashState(a.getState()), hb = hashState(b.getState());
      last = ha;
      if (ha !== hb) { ok = false; bad = 'divergence at tick ' + (t + 1) + ': ' + ha + ' vs ' + hb; break; }
    }
  }
  check('determinism: seed 20260420, 7200 scripted ticks, identical hashes @1800/3600/5400/7200',
    ok, bad || 'final hash ' + last);
}
// 2. Economy/state invariants under 1000-tick fuzz with random inputs.
{
  const g = PROTO.createGame(777), fr = mulberry32(424242);
  let ok = true, bad = '', prevWave = g.getState().wave;
  let minCredits = Infinity, maxHpSeen = 0;
  for (let t = 0; t < 1000; t++) {
    g.update({
      up: fr() < 0.4, down: fr() < 0.4, left: fr() < 0.4, right: fr() < 0.4,
      ax: fr() * 2 - 1, ay: fr() * 2 - 1,
      fire: fr() < 0.7, dash: fr() < 0.08,
      pickUpgrade: fr() < 0.3 ? Math.floor(fr() * 3) : -1, reroll: fr() < 0.15,
    });
    const s = g.getState();
    minCredits = Math.min(minCredits, s.credits);
    maxHpSeen = Math.max(maxHpSeen, s.player.hp);
    if (s.credits < 0) { ok = false; bad = 'tick ' + t + ': credits=' + s.credits; break; }
    if (!(s.player.hp >= 0 && s.player.hp <= s.player.maxHp)) {
      ok = false; bad = 'tick ' + t + ': hp=' + s.player.hp + ' maxHp=' + s.player.maxHp; break;
    }
    if (s.wave < prevWave) { ok = false; bad = 'tick ' + t + ': wave ' + prevWave + '->' + s.wave; break; }
    prevWave = s.wave;
    if (hasBadNums(s)) { ok = false; bad = 'tick ' + t + ': NaN/Infinity in state'; break; }
  }
  const fin = g.getState();
  check('invariants: 1000-tick fuzz, credits>=0, 0<=hp<=maxHp, wave monotone, all numbers finite',
    ok, bad || ('minCredits=' + minCredits + ' maxHpSeen=' + maxHpSeen + ' final wave=' + fin.wave +
      ' credits=' + fin.credits + ' phase=' + fin.phase));
}
// 3. Kiting bot: flee nearest enemy (threat-blended, smoothed), fire at nearest; wave>=5 on >=3/5 seeds.
function botTick(g, st) {
  const s = g.getState();
  const p = s.player;
  let fx = 0, fy = 0, ne = null, nd = 1e9;
  for (const e of s.enemies) {
    const dx = p.x - e.x, dy = p.y - e.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d < nd) { nd = d; ne = e; }
    const w = d < 240 ? 1.2 : 0.25;
    fx += (dx / d) * w; fy += (dy / d) * w;
  }
  if (p.x < 150) fx += 1.2; if (p.x > PROTO.WIDTH - 150) fx -= 1.2;
  if (p.y < 130) fy += 1.2; if (p.y > PROTO.HEIGHT - 130) fy -= 1.2;
  if (!ne || nd > 320) { fx += (PROTO.WIDTH / 2 - p.x) / 300; fy += (PROTO.HEIGHT / 2 - p.y) / 300; }
  st.fx = st.fx * 0.8 + fx * 0.2;
  st.fy = st.fy * 0.8 + fy * 0.2;
  const l = Math.hypot(st.fx, st.fy) || 1;
  const nx = st.fx / l, ny = st.fy / l;
  let ax = 0, ay = 0;
  if (ne) {
    ax = ne.x - p.x; ay = ne.y - p.y;
    const al = Math.hypot(ax, ay) || 1;
    ax /= al; ay /= al;
  }
  let pick = -1;
  if (s.phase === 'upgrade') {
    pick = 0;
    for (const want of ['damage', 'fireRate', 'maxHp']) {
      const i = s.offers.findIndex(u => u.id === want);
      if (i >= 0) { pick = i; break; }
    }
  }
  return {
    up: ny < -0.3, down: ny > 0.3, left: nx < -0.3, right: nx > 0.3,
    ax, ay, fire: !!ne, dash: !!ne && nd < 85 && p.dashCd <= 0,
    pickUpgrade: pick, reroll: false,
  };
}
{
  const seeds = [1, 7, 1337, 42424, 99991];
  const results = [];
  let winners = 0;
  for (const seed of seeds) {
    const g = PROTO.createGame(seed);
    const botState = { fx: 0, fy: 0 };
    let best = 1, outcome = 'timeout@15min';
    for (let t = 0; t < 54000; t++) {
      g.update(botTick(g, botState));
      const s = g.getState();
      if (s.wave > best) best = s.wave;
      if (s.phase === 'gameover') { outcome = 'dead@wave' + s.wave; break; }
      if (s.phase === 'win') { outcome = 'WIN@wave15'; break; }
    }
    if (outcome === 'timeout@15min' && best >= 5) outcome = 'alive';
    if (best >= 5) winners++;
    results.push('seed ' + seed + '=' + outcome + ',bestW' + best);
  }
  check('kiting bot survives to wave>=5 on >=3/5 seeds', winners >= 3,
    winners + '/5: ' + results.join(' | '));
}
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);