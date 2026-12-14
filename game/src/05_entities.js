// 05_entities.js — player, enemies, bullets, orbs: movement, AI, collision. Pure logic.
'use strict';
(function (G) {
  var NR = G.NR = G.NR || {};
  var C = NR.CONFIG;
  var W = NR.WIDTH, H = NR.HEIGHT, TICK = NR.TICK;

  function spawnEnemy(s, type, x, y, elite) {
    var t = C.enemies[type];
    var hpScale = 1 + C.enemyHpPerWave * (s.wave - 1);
    var spScale = 1 + C.enemySpeedPerWave * (s.wave - 1);
    var hp = Math.round(t.hp * hpScale * (elite ? C.elite.hpMult : 1));
    s.enemies.push({
      id: s.eid++, type: type, x: x, y: y,
      r: t.r * (elite ? C.elite.rMult : 1),
      hp: hp, maxHp: hp,
      speed: t.speed * spScale * (elite ? C.elite.speedMult : 1),
      dmg: t.dmg, elite: !!elite,
      fireT: 0.7 + s.rng.next() * 0.9, touchT: 0, flash: 0, pursuitT: 0
    });
  }

  function damagePlayer(s, dmg, srcX, srcY) {
    var p = s.player;
    if (!(dmg > 0)) return false; // hostile non-positive damage cannot heal the player
    if (p.inv > 0 || p.dashT > 0) return false;
    p.hp -= dmg;
    p.inv = C.damage.iframes; // oneshot protection
    s.timeSinceDamage = 0;
    if (typeof srcX === 'number') {
      var dx = p.x - srcX, dy = p.y - srcY;
      var d = Math.sqrt(dx * dx + dy * dy) || 1;
      p.x = NR.clamp(p.x + (dx / d) * C.damage.knockback, p.r, W - p.r);
      p.y = NR.clamp(p.y + (dy / d) * C.damage.knockback, p.r, H - p.r);
    }
    s.events.push({ t: 'hurt', x: p.x, y: p.y });
    if (p.hp <= 0) {
      p.hp = 0;
      s.phase = 'gameover';
      s.events.push({ t: 'lose' });
    }
    return true;
  }

  function killEnemy(s, e) {
    var t = C.enemies[e.type];
    var sm = e.elite ? C.elite.scoreMult : 1;
    var cm = e.elite ? C.elite.creditMult : 1;
    s.score += t.score * sm;
    s.kills++;
    var value = Math.round(t.credits * cm);
    var a = s.rng.next() * Math.PI * 2, sp = 60 + s.rng.next() * 90;
    s.orbs.push({ x: e.x, y: e.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, value: value, r: C.orbs.r });
    if (e.type === 'splitter') {
      for (var i = 0; i < 2; i++) {
        var an = s.rng.next() * Math.PI * 2;
        spawnEnemy(s, 'mini',
          NR.clamp(e.x + Math.cos(an) * 14, 8, W - 8),
          NR.clamp(e.y + Math.sin(an) * 14, 8, H - 8), false);
      }
    }
    s.events.push({ t: 'kill', x: e.x, y: e.y, type: e.type, elite: e.elite });
  }

  function updatePlayer(s, input) {
    var p = s.player;
    var ax = isFinite(input.ax) ? input.ax : 0; // hostile/non-finite aim input is treated as absent
    var ay = isFinite(input.ay) ? input.ay : 0;
    var al = Math.sqrt(ax * ax + ay * ay);
    if (al > 0.001 && al < 1e9) { p.aimX = ax / al; p.aimY = ay / al; } // overflow guard: huge finite deltas are ignored too

    var mx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    var my = (input.down ? 1 : 0) - (input.up ? 1 : 0);
    var ml = Math.sqrt(mx * mx + my * my);
    if (ml > 0) { mx /= ml; my /= ml; }

    p.dashCd = Math.max(0, p.dashCd - TICK);
    p.inv = Math.max(0, p.inv - TICK);

    if (input.dash && p.dashCd <= 0 && p.dashT <= 0) {
      p.dashT = C.dash.dur;
      p.dashCd = C.dash.cd * Math.pow(C.dash.cdPerLvl, s.up.dashCd);
      if (ml > 0) { p.dx = mx; p.dy = my; } else { p.dx = p.aimX; p.dy = p.aimY; }
      s.events.push({ t: 'dash', x: p.x, y: p.y });
    }

    if (p.dashT > 0) {
      p.x += p.dx * C.dash.speed * TICK;
      p.y += p.dy * C.dash.speed * TICK;
      p.dashT = Math.max(0, p.dashT - TICK);
      p.vx = p.dx * C.dash.speed; p.vy = p.dy * C.dash.speed;
    } else {
      var spd = p.speed * (1 + 0.10 * s.up.speed);
      p.x += mx * spd * TICK;
      p.y += my * spd * TICK;
      p.vx = ml > 0 ? mx * spd : 0;
      p.vy = ml > 0 ? my * spd : 0;
    }
    // Hard clamp: no input, dash or knockback can push the player out of the arena.
    p.x = NR.clamp(p.x, p.r, W - p.r);
    p.y = NR.clamp(p.y, p.r, H - p.r);

    p.fireCd = Math.max(0, p.fireCd - TICK);
    if (input.fire && p.fireCd <= 0) {
      p.fireCd = C.fire.cd * Math.pow(C.fire.cdPerLvl, s.up.fireRate);
      s.bullets.push({
        x: p.x + p.aimX * 14, y: p.y + p.aimY * 14,
        vx: p.aimX * C.fire.speed, vy: p.aimY * C.fire.speed,
        r: C.bullet.r, life: C.bullet.life, foe: false,
        dmg: C.fire.dmg * (1 + C.fire.dmgPerLvl * s.up.damage),
        pierce: s.up.pierce, hit: []
      });
      s.events.push({ t: 'shoot', x: p.x, y: p.y, dx: p.aimX, dy: p.aimY });
    }
  }

  function updateEnemies(s) {
    var p = s.player, es = s.enemies, i, e;
    for (i = 0; i < es.length; i++) {
      e = es[i];
      var dx = p.x - e.x, dy = p.y - e.y;
      var d = Math.sqrt(dx * dx + dy * dy) || 1;
      e.flash = Math.max(0, e.flash - TICK);
      e.touchT = Math.max(0, e.touchT - TICK);
      // Pursuit ramp (balance R-1): chasers gain speed the longer they actively pursue,
      // so pure out-ranging stops being safe. +6%/s, capped +75%.
      var speedNow = e.speed;
      if (e.type === 'chaser' || e.type === 'mini') {
        if (d < 400) e.pursuitT += TICK;
        speedNow = e.speed * (1 + Math.min(0.75, 0.06 * e.pursuitT));
      }
      if (e.type === 'shooter') {
        var band = d > 260 ? 1 : (d < 200 ? -1 : 0);
        var strafe = Math.sin((s.tick + e.id * 37) / 42);
        e.x += (dx / d) * band * e.speed * TICK - (dy / d) * strafe * e.speed * 0.6 * TICK;
        e.y += (dy / d) * band * e.speed * TICK + (dx / d) * strafe * e.speed * 0.6 * TICK;
        e.fireT -= TICK;
        if (e.fireT <= 0 && d < 520) {
          e.fireT = 1.4;
          // lead the shot at a moving player: punishes linear kiting (balance R-1)
          var moving = Math.abs(p.vx) + Math.abs(p.vy) > 80;
          var tx = moving ? p.x + p.vx * 0.25 : p.x;
          var ty = moving ? p.y + p.vy * 0.25 : p.y;
          var bdx = tx - e.x, bdy = ty - e.y;
          var bd = Math.sqrt(bdx * bdx + bdy * bdy) || 1;
          s.bullets.push({
            x: e.x, y: e.y, vx: (bdx / bd) * C.bullet.foeSpeed, vy: (bdy / bd) * C.bullet.foeSpeed,
            r: C.bullet.foeR, life: C.bullet.foeLife, foe: true, dmg: e.dmg, pierce: 0, hit: []
          });
        }
      } else {
        e.x += (dx / d) * speedNow * TICK;
        e.y += (dy / d) * speedNow * TICK;
      }
      if (d < e.r + p.r && e.touchT <= 0 && damagePlayer(s, e.dmg, e.x, e.y)) e.touchT = 0.6;
    }
    // Light pairwise separation so enemies do not stack into one pixel.
    for (i = 0; i < es.length; i++) {
      for (var j = i + 1; j < es.length; j++) {
        var o = es[j];
        var ddx = o.x - es[i].x, ddy = o.y - es[i].y;
        var dd = Math.sqrt(ddx * ddx + ddy * ddy);
        var minD = es[i].r + o.r;
        if (dd > 0.001 && dd < minD) {
          var push = (minD - dd) * 0.3 / dd;
          es[i].x -= ddx * push; es[i].y -= ddy * push;
          o.x += ddx * push; o.y += ddy * push;
        }
      }
    }
    for (i = 0; i < es.length; i++) {
      e = es[i];
      e.x = NR.clamp(e.x, e.r, W - e.r);
      e.y = NR.clamp(e.y, e.r, H - e.r);
    }
  }

  // Bullet magnetism (favor the shooter): player bullets curve gently toward nearby targets.
  function magnetize(s, b) {
    if (s.up.magnet <= 0) return;
    var es = s.enemies, best = null, bestD = C.fire.magnetRange;
    for (var i = 0; i < es.length; i++) {
      var dx = es[i].x - b.x, dy = es[i].y - b.y;
      var d = Math.sqrt(dx * dx + dy * dy);
      if (d < bestD) { bestD = d; best = es[i]; }
    }
    if (!best || bestD < 1) return;
    var vd = Math.sqrt(b.vx * b.vx + b.vy * b.vy) || 1;
    var vx = b.vx / vd, vy = b.vy / vd;
    var tx = (best.x - b.x) / bestD, ty = (best.y - b.y) / bestD;
    var dot = vx * tx + vy * ty;
    if (dot < C.fire.magnetDot) return; // only curve toward targets roughly ahead
    var cross = vx * ty - vy * tx;
    var turn = (C.fire.magnetBase + C.fire.magnetPerLvl * s.up.magnet) * TICK * (cross > 0 ? 1 : -1);
    var cos = Math.cos(turn), sin = Math.sin(turn);
    var nvx = vx * cos - vy * sin, nvy = vx * sin + vy * cos;
    b.vx = nvx * vd; b.vy = nvy * vd;
  }

  function updateBullets(s) {
    var p = s.player, dead = [], b, i, j;
    for (i = 0; i < s.bullets.length; i++) {
      b = s.bullets[i];
      b.x += b.vx * TICK; b.y += b.vy * TICK;
      b.life -= TICK;
      if (b.life <= 0 || b.x < -20 || b.x > W + 20 || b.y < -20 || b.y > H + 20) { dead.push(b); continue; }
      if (b.foe) {
        if (p.inv <= 0 && p.dashT <= 0 && Math.sqrt((b.x - p.x) * (b.x - p.x) + (b.y - p.y) * (b.y - p.y)) < b.r + p.r) {
          if (damagePlayer(s, b.dmg, b.x, b.y)) dead.push(b);
        }
      } else {
        magnetize(s, b);
        var removed = false;
        for (j = 0; j < s.enemies.length; j++) {
          var e = s.enemies[j];
          if (e.hp <= 0) continue; // already killed this tick by another bullet
          if (b.hit.indexOf(e.id) >= 0) continue;
          if (Math.sqrt((b.x - e.x) * (b.x - e.x) + (b.y - e.y) * (b.y - e.y)) >= b.r + e.r) continue;
          if (b.dmg <= 0) { dead.push(b); removed = true; break; } // hostile/negative dmg cannot heal
          e.hp = Math.max(0, e.hp - b.dmg);
          e.flash = 0.1;
          b.hit.push(e.id);
          s.events.push({ t: 'hit', x: b.x, y: b.y });
          if (e.hp <= 0) killEnemy(s, e);
          if (b.hit.length > b.pierce) { dead.push(b); removed = true; break; }
        }
        if (removed) continue;
      }
    }
    var alive = [];
    for (i = 0; i < s.bullets.length; i++) if (dead.indexOf(s.bullets[i]) < 0) alive.push(s.bullets[i]);
    s.bullets = alive;
    var aliveE = [];
    for (i = 0; i < s.enemies.length; i++) if (s.enemies[i].hp > 0) aliveE.push(s.enemies[i]);
    s.enemies = aliveE;
  }

  function updateOrbs(s) {
    var p = s.player, o, i;
    var mult = 1 + 0.25 * s.up.greed;
    for (i = 0; i < s.orbs.length; i++) {
      o = s.orbs[i];
      var dx = p.x - o.x, dy = p.y - o.y;
      var d = Math.sqrt(dx * dx + dy * dy) || 1;
      o.vx *= C.orbs.damp; o.vy *= C.orbs.damp;
      if (d < C.orbs.magnetRange) {
        var sp = 120 + (C.orbs.magnetRange - d) * 2.5;
        o.vx = (dx / d) * sp; o.vy = (dy / d) * sp;
      }
      o.x += o.vx * TICK; o.y += o.vy * TICK;
      o.x = NR.clamp(o.x, o.r, W - o.r);
      o.y = NR.clamp(o.y, o.r, H - o.r);
      var d2 = Math.sqrt((p.x - o.x) * (p.x - o.x) + (p.y - o.y) * (p.y - o.y));
      if (d2 < p.r + o.r) { // pickup measured after the orb moved (C-11)
        s.credits += Math.round(o.value * mult);
        o.got = true;
        s.hints.orb = true;
        s.events.push({ t: 'orb', x: o.x, y: o.y });
      }
    }
    var alive = [];
    for (i = 0; i < s.orbs.length; i++) if (!s.orbs[i].got) alive.push(s.orbs[i]);
    s.orbs = alive;
  }

  NR.Entities = {
    spawnEnemy: spawnEnemy, damagePlayer: damagePlayer, killEnemy: killEnemy,
    updatePlayer: updatePlayer, updateEnemies: updateEnemies,
    updateBullets: updateBullets, updateOrbs: updateOrbs
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
