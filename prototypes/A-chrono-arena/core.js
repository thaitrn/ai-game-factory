// Chrono Arena — pure game logic, no DOM. Runs in Node and browser.
// globalThis.PROTO = { createGame(seed) }; game.update(input) advances one 60 Hz tick.
(function () {
  'use strict';

  var DT = 1 / 60;
  var ARENA_W = 960, ARENA_H = 600;
  var PLAYER_R = 12, ENEMY_R = 13, BULLET_R = 4;
  var PLAYER_SPEED = 240;
  var FIRE_COOLDOWN = 0.15;
  var BULLET_SPEED = 520, BULLET_LIFE = 1.2;
  var CONTACT_DAMAGE = 15, IFRAMES = 0.75;
  var MAX_HP = 100, MAX_ENERGY = 100;
  var REWIND_DRAIN = 40, REWIND_REGEN = 10, KILL_ENERGY = 15;
  var REWIND_TICKS = 3 * 60; // ring buffer keeps 3 s of past states
  var GAME_SECONDS = 90;

  // mulberry32 whose state lives inside the game state, so snapshots restore it exactly.
  function rand(s) {
    s.rngState = (s.rngState + 0x6D2B79F5) | 0;
    var t = Math.imul(s.rngState ^ (s.rngState >>> 15), 1 | s.rngState);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function createGame(seed) {
    var s = {
      tick: 0, survived: 0, score: 0, wave: 1,
      hp: MAX_HP, energy: MAX_ENERGY,
      outcome: null, rewinding: false,
      player: { x: ARENA_W / 2, y: ARENA_H / 2, r: PLAYER_R, fireCd: 0, invuln: 0 },
      aimX: 1, aimY: 0,
      bullets: [], enemies: [],
      spawnTimer: 0.8,
      rngState: seed >>> 0,
    };
    var history = [];

    function spawnEnemy() {
      var side = Math.floor(rand(s) * 4);
      var x, y;
      if (side === 0) { x = rand(s) * ARENA_W; y = 20; }
      else if (side === 1) { x = ARENA_W - 20; y = rand(s) * ARENA_H; }
      else if (side === 2) { x = rand(s) * ARENA_W; y = ARENA_H - 20; }
      else { x = 20; y = rand(s) * ARENA_H; }
      var speed = Math.min(210, 65 + rand(s) * 35 + s.survived * 1.1);
      s.enemies.push({ x: x, y: y, r: ENEMY_R, hp: 1, speed: speed });
    }

    function snapshot() { return JSON.parse(JSON.stringify(s)); }

    function restore(snap) {
      for (var k in s) delete s[k];
      for (var k2 in snap) s[k2] = snap[k2];
    }

    function update(input) {
      input = input || {};
      s.tick++;
      if (s.outcome) { s.rewinding = false; return; }

      // --- rewind: pop one recorded state per tick ---
      if (input.rewind && s.energy > 0 && history.length > 0) {
        var meta = {
          tick: s.tick, survived: s.survived, score: s.score,
          energy: s.energy, outcome: s.outcome,
        };
        restore(history.pop());
        s.tick = meta.tick; s.survived = meta.survived; s.score = meta.score;
        s.outcome = meta.outcome;
        s.energy = Math.max(0, s.energy - REWIND_DRAIN * DT);
        s.rewinding = s.energy > 0 && history.length > 0;
        return;
      }
      s.rewinding = false;

      // Record the pre-tick state (not post-tick), so each rewind tick steps
      // back exactly one tick; the newest entry always trails the current state.
      history.push(snapshot());
      if (history.length > REWIND_TICKS) history.shift();

      s.survived += DT;
      s.energy = Math.min(MAX_ENERGY, s.energy + REWIND_REGEN * DT);

      // player movement (normalized)
      var dx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      var dy = (input.down ? 1 : 0) - (input.up ? 1 : 0);
      var len = Math.sqrt(dx * dx + dy * dy);
      if (len > 0) {
        s.player.x += (dx / len) * PLAYER_SPEED * DT;
        s.player.y += (dy / len) * PLAYER_SPEED * DT;
        s.player.x = Math.max(PLAYER_R, Math.min(ARENA_W - PLAYER_R, s.player.x));
        s.player.y = Math.max(PLAYER_R, Math.min(ARENA_H - PLAYER_R, s.player.y));
      }

      // aim toward cursor (world coords)
      var ax = typeof input.ax === 'number' ? input.ax : s.player.x + s.aimX;
      var ay = typeof input.ay === 'number' ? input.ay : s.player.y + s.aimY;
      var adx = ax - s.player.x, ady = ay - s.player.y;
      var al = Math.sqrt(adx * adx + ady * ady);
      if (al > 0.0001) { s.aimX = adx / al; s.aimY = ady / al; }

      // auto-fire
      s.player.fireCd -= DT;
      if (input.fire && s.player.fireCd <= 0) {
        s.player.fireCd = FIRE_COOLDOWN;
        s.bullets.push({
          x: s.player.x + s.aimX * (PLAYER_R + 6),
          y: s.player.y + s.aimY * (PLAYER_R + 6),
          vx: s.aimX * BULLET_SPEED, vy: s.aimY * BULLET_SPEED,
          r: BULLET_R, life: BULLET_LIFE,
        });
      }

      // bullets
      for (var i = s.bullets.length - 1; i >= 0; i--) {
        var b = s.bullets[i];
        b.x += b.vx * DT; b.y += b.vy * DT; b.life -= DT;
        if (b.life <= 0 || b.x < 0 || b.x > ARENA_W || b.y < 0 || b.y > ARENA_H) {
          s.bullets.splice(i, 1);
        }
      }

      // escalating spawns
      s.spawnTimer -= DT;
      if (s.spawnTimer <= 0) {
        spawnEnemy();
        s.wave = 1 + Math.floor(s.survived / 15);
        s.spawnTimer = Math.max(0.3, 1.1 - s.survived * 0.009);
      }

      // chasers home in on the player
      for (var e = 0; e < s.enemies.length; e++) {
        var en = s.enemies[e];
        var ex = s.player.x - en.x, ey = s.player.y - en.y;
        var el = Math.sqrt(ex * ex + ey * ey) || 1;
        en.x += (ex / el) * en.speed * DT;
        en.y += (ey / el) * en.speed * DT;
        en.x = Math.max(ENEMY_R, Math.min(ARENA_W - ENEMY_R, en.x));
        en.y = Math.max(ENEMY_R, Math.min(ARENA_H - ENEMY_R, en.y));
      }

      // bullet vs enemy
      for (var bi = s.bullets.length - 1; bi >= 0; bi--) {
        var bu = s.bullets[bi];
        for (var ei = s.enemies.length - 1; ei >= 0; ei--) {
          var ee = s.enemies[ei];
          var bx = bu.x - ee.x, by = bu.y - ee.y;
          var rr = bu.r + ee.r;
          if (bx * bx + by * by < rr * rr) {
            s.bullets.splice(bi, 1);
            ee.hp -= 1;
            if (ee.hp <= 0) {
              s.enemies.splice(ei, 1);
              s.score += 10 + 2 * s.wave;
              s.energy = Math.min(MAX_ENERGY, s.energy + KILL_ENERGY);
            }
            break;
          }
        }
      }

      // contact damage with i-frames
      s.player.invuln -= DT;
      if (s.player.invuln <= 0) {
        for (var ci = 0; ci < s.enemies.length; ci++) {
          var ce = s.enemies[ci];
          var px = s.player.x - ce.x, py = s.player.y - ce.y;
          var cr = PLAYER_R + ce.r;
          if (px * px + py * py < cr * cr) {
            s.hp -= CONTACT_DAMAGE;
            s.player.invuln = IFRAMES;
            if (s.hp <= 0) { s.hp = 0; s.outcome = 'lose'; }
            break;
          }
        }
      }

      if (!s.outcome && s.survived >= GAME_SECONDS) s.outcome = 'win';
    }

    return { state: s, history: history, update: update };
  }

  globalThis.PROTO = { createGame: createGame };
})();
