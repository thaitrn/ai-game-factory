/* Orbit — one-button orbital slingshot. Pure simulation core: no DOM, no canvas.
   Node-safe: attaches globalThis.PROTO = { createGame, CONST, mulberry32, dronePos }. */
(function () {
  'use strict';

  const CONST = {
    TICK_HZ: 60,
    DT: 1 / 60,
    WORLD_W: 2200,
    WORLD_H: 1400,
    NODE_COUNT: 24,
    WIN_NODES: 20,
    START_HEARTS: 3,
    CAPTURE_R: 64,
    ORBIT_MIN: 26,
    ORBIT_MAX: 56,
    START_ORBIT_R: 40,
    ANGULAR_SPEED: 3.3,
    SHIP_R: 8,
    DRONE_R: 12,
    SPARK_R: 20,
    SPARK_COUNT: 46,
    DRONE_COUNT: 5,
    IFRAMES_TICKS: 90,
    NODE_GAP: 250,
    MARGIN: 90,
  };

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function initState(seed) {
    const rng = mulberry32(seed);
    const C = CONST;
    const g = {
      seed: seed >>> 0,
      tick: 0,
      phase: 'playing', // playing | win | lose
      hearts: C.START_HEARTS,
      nodesCaptured: 0,
      sparks: 0,
      nodes: [],
      sparkList: [],
      drones: [],
      captured: [],
      ship: { x: 0, y: 0, vx: 0, vy: 0, heading: 0 },
      orbit: null, // { node, radius, angle, dir } — null while in free flight
      immuneNode: -1, // node just departed; ignored until the ship exits its ring
      iframes: 0,
      flash: 0,
      prevAction: false,
    };

    // Nodes: deterministic rejection sampling with a minimum gap.
    let minGap = C.NODE_GAP;
    let guard = 0;
    while (g.nodes.length < C.NODE_COUNT) {
      guard++;
      if (guard > 6000) minGap = 200;
      if (guard > 12000) minGap = 160;
      const x = C.MARGIN + rng() * (C.WORLD_W - 2 * C.MARGIN);
      const y = C.MARGIN + rng() * (C.WORLD_H - 2 * C.MARGIN);
      if (g.nodes.every((n) => Math.hypot(n.x - x, n.y - y) >= minGap)) g.nodes.push({ x, y });
    }

    // Sparks: scattered between nodes, never inside a node core.
    let guard2 = 0;
    while (g.sparkList.length < C.SPARK_COUNT) {
      guard2++;
      const x = 40 + rng() * (C.WORLD_W - 80);
      const y = 40 + rng() * (C.WORLD_H - 80);
      const clear = g.nodes.every((n) => Math.hypot(n.x - x, n.y - y) >= 34);
      if (clear || guard2 > 4000) g.sparkList.push({ x, y, taken: false });
    }

    // Hazard drones: slow sinusoidal drift around a fixed base (pure f(t)).
    let guard3 = 0;
    while (g.drones.length < C.DRONE_COUNT) {
      guard3++;
      const bx = 130 + rng() * (C.WORLD_W - 260);
      const by = 130 + rng() * (C.WORLD_H - 260);
      const farFromSpawn = Math.hypot(bx - g.nodes[0].x, by - g.nodes[0].y) >= 220;
      const spaced = g.drones.every((d) => Math.hypot(d.bx - bx, d.by - by) >= 260);
      if (farFromSpawn && (spaced || guard3 > 4000)) {
        g.drones.push({
          bx, by,
          ax: 34 + rng() * 58, ay: 34 + rng() * 58,
          w1: 0.12 + rng() * 0.24, w2: 0.12 + rng() * 0.24,
          p1: rng() * Math.PI * 2, p2: rng() * Math.PI * 2,
        });
      }
    }

    for (let i = 0; i < C.NODE_COUNT; i++) g.captured.push(false);
    g.captured[0] = true;
    g.nodesCaptured = 1;
    g.orbit = { node: 0, radius: C.START_ORBIT_R, angle: rng() * Math.PI * 2, dir: 1 };
    syncOrbit(g);
    return g;
  }

  function syncOrbit(g) {
    const o = g.orbit;
    const n = g.nodes[o.node];
    const v = CONST.ANGULAR_SPEED * o.radius;
    g.ship.x = n.x + Math.cos(o.angle) * o.radius;
    g.ship.y = n.y + Math.sin(o.angle) * o.radius;
    g.ship.vx = -Math.sin(o.angle) * o.dir * v;
    g.ship.vy = Math.cos(o.angle) * o.dir * v;
    g.ship.heading = Math.atan2(g.ship.vy, g.ship.vx);
  }

  function stepState(g, input) {
    const action = !!(input && input.action);
    const press = action && !g.prevAction;
    g.prevAction = action;
    if (g.phase !== 'playing') return;
    const C = CONST;
    g.tick++;
    if (g.flash > 0) g.flash--;
    if (g.iframes > 0) g.iframes--;

    if (g.orbit) {
      if (press) {
        g.immuneNode = g.orbit.node;
        syncOrbit(g); // velocity is exactly tangential at release
        g.orbit = null;
      } else {
        g.orbit.angle += g.orbit.dir * C.ANGULAR_SPEED * C.DT;
        syncOrbit(g);
        if (g.immuneNode >= 0 && outsideRing(g, g.immuneNode)) g.immuneNode = -1;
      }
    } else {
      flight(g);
    }

    collect(g);
    droneHits(g);
    if (g.nodesCaptured >= C.WIN_NODES) g.phase = 'win';
    else if (g.hearts <= 0) g.phase = 'lose';
  }

  function outsideRing(g, i) {
    const n = g.nodes[i];
    return Math.hypot(g.ship.x - n.x, g.ship.y - n.y) > CONST.CAPTURE_R + 2;
  }

  function flight(g) {
    const C = CONST;
    g.ship.x += g.ship.vx * C.DT;
    g.ship.y += g.ship.vy * C.DT;
    g.ship.heading = Math.atan2(g.ship.vy, g.ship.vx);
    if (g.ship.x < C.SHIP_R) { g.ship.x = C.SHIP_R; g.ship.vx = Math.abs(g.ship.vx); }
    if (g.ship.x > C.WORLD_W - C.SHIP_R) { g.ship.x = C.WORLD_W - C.SHIP_R; g.ship.vx = -Math.abs(g.ship.vx); }
    if (g.ship.y < C.SHIP_R) { g.ship.y = C.SHIP_R; g.ship.vy = Math.abs(g.ship.vy); }
    if (g.ship.y > C.WORLD_H - C.SHIP_R) { g.ship.y = C.WORLD_H - C.SHIP_R; g.ship.vy = -Math.abs(g.ship.vy); }
    if (g.immuneNode >= 0 && outsideRing(g, g.immuneNode)) g.immuneNode = -1;

    let best = -1;
    let bestD = Infinity;
    for (let i = 0; i < g.nodes.length; i++) {
      if (i === g.immuneNode) continue;
      const d = Math.hypot(g.nodes[i].x - g.ship.x, g.nodes[i].y - g.ship.y);
      if (d <= C.CAPTURE_R && d < bestD) { bestD = d; best = i; }
    }
    if (best >= 0) capture(g, best);
  }

  function capture(g, i) {
    const n = g.nodes[i];
    const dx = g.ship.x - n.x;
    const dy = g.ship.y - n.y;
    const d = Math.hypot(dx, dy) || 1;
    const cross = dx * g.ship.vy - dy * g.ship.vx;
    g.orbit = {
      node: i,
      radius: Math.min(CONST.ORBIT_MAX, Math.max(CONST.ORBIT_MIN, d)),
      angle: Math.atan2(dy, dx),
      dir: cross >= 0 ? 1 : -1, // keep the fly-by's rotation sense
    };
    g.immuneNode = -1;
    if (!g.captured[i]) { g.captured[i] = true; g.nodesCaptured++; }
  }

  function collect(g) {
    const C = CONST;
    for (const s of g.sparkList) {
      if (!s.taken && Math.hypot(s.x - g.ship.x, s.y - g.ship.y) < C.SPARK_R + C.SHIP_R) {
        s.taken = true;
        g.sparks++;
      }
    }
  }

  function dronePos(g, d, tick) {
    const tt = tick * CONST.DT;
    return {
      x: d.bx + d.ax * Math.sin(tt * d.w1 + d.p1),
      y: d.by + d.ay * Math.sin(tt * d.w2 + d.p2),
    };
  }

  function droneHits(g) {
    if (g.iframes > 0) return;
    const C = CONST;
    for (const d of g.drones) {
      const p = dronePos(g, d, g.tick);
      if (Math.hypot(p.x - g.ship.x, p.y - g.ship.y) < C.DRONE_R + C.SHIP_R) {
        g.hearts--;
        g.iframes = C.IFRAMES_TICKS;
        g.flash = 14;
        break;
      }
    }
  }

  function createGame(seed) {
    const s = initState(seed);
    s.step = function (input) { stepState(s, input); };
    s.reset = function () {
      const fresh = initState(s.seed);
      for (const k of Object.keys(fresh)) s[k] = fresh[k];
    };
    return s;
  }

  globalThis.PROTO = { createGame, CONST, mulberry32, dronePos };
})();
