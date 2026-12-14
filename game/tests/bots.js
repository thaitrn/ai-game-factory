'use strict';
// Bot strategies for headless simulation. Each returns an input object for the current state.
// All state-driven bots are deterministic; the "random" bot takes a seeded NR rng.

function nearestEnemy(s) {
  let best = null, bestD = Infinity;
  for (const e of s.enemies) {
    const dx = e.x - s.player.x, dy = e.y - s.player.y;
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = e; }
  }
  return best;
}

function aimAt(s, x, y) {
  const dx = x - s.player.x, dy = y - s.player.y;
  const d = Math.hypot(dx, dy) || 1;
  return { ax: dx / d, ay: dy / d };
}

const STRATEGIES = {
  aggressive: (s, bot) => {
    const e = nearestEnemy(s);
    const inp = { fire: true };
    if (e) {
      const d = Math.hypot(e.x - s.player.x, e.y - s.player.y);
      Object.assign(inp, aimAt(s, e.x, e.y));
      // charge the target but keep a hair of distance
      if (d > 90) { inp.right = e.x > s.player.x; inp.left = e.x < s.player.x; inp.down = e.y > s.player.y; inp.up = e.y < s.player.y; }
      if (d < 160 && s.player.dashCd <= 0) inp.dash = true;
    }
    return inp;
  },
  defensive: (s) => {
    const inp = { fire: true };
    const cx = 480, cy = 300;
    if (Math.hypot(cx - s.player.x, cy - s.player.y) > 40) Object.assign(inp, aimAt(s, cx, cy));
    const e = nearestEnemy(s);
    if (e) Object.assign(inp, aimAt(s, e.x, e.y));
    return inp;
  },
  passive: (s) => {
    const inp = {};
    const e = nearestEnemy(s);
    if (e) {
      const d = Math.hypot(e.x - s.player.x, e.y - s.player.y) || 1;
      // flee
      Object.assign(inp, aimAt(s, 2 * s.player.x - e.x, 2 * s.player.y - e.y));
      inp.right = s.player.x < e.x; inp.left = s.player.x > e.x;
      inp.up = s.player.y > e.y; inp.down = s.player.y < e.y;
      if (d < 250) { Object.assign(inp, aimAt(s, e.x, e.y)); inp.fire = true; }
    }
    return inp;
  },
  kiter: (s) => {
    // smoothed flee (threat-blended) + always fire at nearest, as in prototype D's gate bot
    const e = nearestEnemy(s);
    if (!e) return { fire: true };
    const dx = s.player.x - e.x, dy = s.player.y - e.y;
    const d = Math.hypot(dx, dy) || 1;
    const cx = 480 - s.player.x, cy = 300 - s.player.y;
    let mx = (dx / d) * 0.7 + (cx / 480) * 0.3;
    let my = (dy / d) * 0.7 + (cy / 300) * 0.3;
    const ml = Math.hypot(mx, my) || 1;
    const inp = { fire: true };
    Object.assign(inp, aimAt(s, e.x, e.y));
    inp.right = mx > 0.15; inp.left = mx < -0.15; inp.down = my > 0.15; inp.up = my < -0.15;
    return inp;
  },
  speedrunner: (s) => {
    const e = nearestEnemy(s);
    const inp = { fire: true, dash: s.player.dashCd <= 0 };
    if (e) {
      Object.assign(inp, aimAt(s, e.x, e.y));
      inp.right = e.x > s.player.x; inp.left = e.x < s.player.x;
      inp.down = e.y > s.player.y; inp.up = e.y < s.player.y;
    }
    return inp;
  },
  random: (s, bot) => ({
    up: bot.rng.next() < 0.3, down: bot.rng.next() < 0.3,
    left: bot.rng.next() < 0.3, right: bot.rng.next() < 0.3,
    ax: bot.rng.next() * 2 - 1, ay: bot.rng.next() * 2 - 1,
    fire: bot.rng.next() < 0.7, dash: bot.rng.next() < 0.05
  })
};

// Drive one game with a strategy. Returns a result record; checks invariants at `sampleEvery`.
function runStrategy(NR, strategyName, seed, opts) {
  opts = opts || {};
  const capTicks = opts.capTicks || 14400;
  const sampleEvery = opts.sampleEvery || 13;
  const god = !!opts.god;
  const bot = { rng: NR.makeRng((seed ^ 0x5f3759df) >>> 0) };
  const game = NR.createGame(seed, opts.opts);
  const s = game.state;
  if (god) { s.player.maxHp = 1e6; s.player.hp = 1e6; }
  const fn = STRATEGIES[strategyName];
  const violations = [];
  let prevWave = s.wave;
  for (let t = 0; t < capTicks; t++) {
    const inp = fn(s, bot) || {};
    inp.pickUpgrade = -1;
    if (s.phase === 'upgrade') inp.pickUpgrade = t % Math.max(1, s.offers.length);
    if (s.phase === 'upgrade' && bot.rng.next() < 0.15) inp.reroll = true;
    game.update(inp);
    game.drainEvents();
    if (god && s.player.hp < s.player.maxHp * 0.5) s.player.hp = s.player.maxHp;
    if (s.wave < prevWave) violations.push('wave decreased at tick ' + t);
    prevWave = s.wave;
    if (t % sampleEvery === 0 && s.phase !== 'paused') {
      const v = NR.checkInvariants(s);
      for (const x of v) violations.push('tick ' + t + ': ' + x);
      const nf = NR.findNonFinite(s);
      for (const x of nf) violations.push('tick ' + t + ' nonfinite: ' + x);
    }
    if (s.phase === 'gameover' || s.phase === 'win') break;
  }
  return {
    strategy: strategyName, seed, phase: s.phase, wave: s.wave,
    score: Math.round(s.score), kills: s.kills, credits: s.credits,
    ticks: s.tick, violations
  };
}

module.exports = { STRATEGIES, runStrategy, nearestEnemy, aimAt };
