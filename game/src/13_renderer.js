// 13_renderer.js — canvas rendering + cosmetic particle/shake fx. Never touches game state.
'use strict';
(function (G) {
  var NR = G.NR = G.NR || {};
  var W = NR.WIDTH, H = NR.HEIGHT;

  var COLORS = {
    chaser: '#ff5252', shooter: '#ffb74d', splitter: '#66bb6a', mini: '#a5d6a7',
    player: '#4fc3f7', bullet: '#b3e5fc', foeBullet: '#f48fb1', orb: '#4dd0e1',
    elite: '#ce93d8', telegraph: '#80cbc4'
  };

  function makeGlow(color, radius) {
    var c = document.createElement('canvas');
    var d = radius * 2;
    c.width = d; c.height = d;
    var g = c.getContext('2d');
    var grad = g.createRadialGradient(radius, radius, 0, radius, radius, radius);
    grad.addColorStop(0, color);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, d, d);
    return c;
  }

  NR.Renderer = {
    make: function (canvas) {
      var ctx = canvas.getContext('2d');
      var glowCache = {};
      function glow(color) {
        if (!glowCache[color]) glowCache[color] = makeGlow(color, 18);
        return glowCache[color];
      }
      var fx = { parts: [], shake: 0, hurtFlash: 0 };
      var MAX_PARTS = 700;

      function burst(x, y, color, n, speed) {
        var room = MAX_PARTS - fx.parts.length;
        n = Math.min(n, room);
        for (var i = 0; i < n; i++) {
          var a = Math.random() * Math.PI * 2;
          var sp = (30 + Math.random() * (speed || 160));
          fx.parts.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
            life: 0.4 + Math.random() * 0.35, max: 0.75, color: color, size: 1.5 + Math.random() * 2.5 });
        }
      }

      function updateFx(dt) {
        for (var i = fx.parts.length - 1; i >= 0; i--) {
          var p = fx.parts[i];
          p.life -= dt;
          if (p.life <= 0) { fx.parts.splice(i, 1); continue; }
          p.x += p.vx * dt; p.y += p.vy * dt;
          p.vx *= 0.94; p.vy *= 0.94;
        }
        fx.shake = Math.max(0, fx.shake - dt * 14);
        fx.hurtFlash = Math.max(0, fx.hurtFlash - dt * 3);
      }

      function drawGrid() {
        ctx.strokeStyle = 'rgba(90,110,160,0.10)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (var x = 40; x < W; x += 40) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
        for (var y = 40; y < H; y += 40) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
        ctx.stroke();
        ctx.strokeStyle = 'rgba(120,140,200,0.35)';
        ctx.strokeRect(0.5, 0.5, W - 1, H - 1);
      }

      function drawTelegraphs(s) {
        for (var i = 0; i < s.telegraphs.length; i++) {
          var t = s.telegraphs[i];
          var k = 1 - t.t / t.max;
          ctx.strokeStyle = COLORS[t.type];
          ctx.globalAlpha = 0.35 + 0.4 * k;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(t.x, t.y, 6 + 14 * (1 - k), 0, Math.PI * 2);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(t.x, t.y, 4 + 10 * k, 0, Math.PI * 2);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
      }

      function drawEnemies(s) {
        for (var i = 0; i < s.enemies.length; i++) {
          var e = s.enemies[i];
          var c = COLORS[e.type];
          ctx.drawImage(glow(c), e.x - 18, e.y - 18);
          ctx.fillStyle = c;
          if (e.type === 'shooter') {
            ctx.save();
            ctx.translate(e.x, e.y);
            ctx.rotate(Math.PI / 4);
            ctx.fillRect(-e.r * 0.75, -e.r * 0.75, e.r * 1.5, e.r * 1.5);
            ctx.restore();
            if (e.fireT < 0.35) { // charge telegraph
              ctx.strokeStyle = 'rgba(255,183,77,0.6)';
              ctx.lineWidth = 1;
              ctx.beginPath();
              ctx.moveTo(e.x, e.y);
              ctx.lineTo(s.player.x, s.player.y);
              ctx.stroke();
            }
          } else if (e.type === 'splitter') {
            ctx.beginPath();
            ctx.arc(e.x - e.r * 0.3, e.y, e.r * 0.7, 0, Math.PI * 2);
            ctx.arc(e.x + e.r * 0.3, e.y, e.r * 0.7, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.beginPath();
            ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = 'rgba(0,0,0,0.35)';
            ctx.beginPath();
            ctx.arc(e.x, e.y, e.r * 0.45, 0, Math.PI * 2);
            ctx.fill();
          }
          if (e.elite) {
            ctx.strokeStyle = COLORS.elite;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(e.x, e.y, e.r + 3, 0, Math.PI * 2);
            ctx.stroke();
          }
          if (e.flash > 0) { // hit confirmation flash
            ctx.globalAlpha = Math.min(1, e.flash / 0.1) * 0.9;
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(e.x, e.y, e.r + 1, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = 1;
          }
        }
      }

      function drawBullets(s) {
        for (var i = 0; i < s.bullets.length; i++) {
          var b = s.bullets[i];
          if (b.foe) {
            ctx.fillStyle = COLORS.foeBullet;
            ctx.beginPath();
            ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
            ctx.fill();
          } else {
            var vd = Math.hypot(b.vx, b.vy) || 1;
            ctx.strokeStyle = COLORS.bullet;
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(b.x - (b.vx / vd) * 10, b.y - (b.vy / vd) * 10);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }
      }

      function drawOrbs(s) {
        for (var i = 0; i < s.orbs.length; i++) {
          var o = s.orbs[i];
          ctx.drawImage(glow(COLORS.orb), o.x - 18, o.y - 18);
          ctx.fillStyle = COLORS.orb;
          ctx.beginPath();
          ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      function drawPlayer(s) {
        var p = s.player;
        if (p.inv > 0 && p.dashT <= 0 && Math.floor(s.time * 20) % 2 === 0) return; // i-frame blink
        ctx.drawImage(glow(COLORS.player), p.x - 18, p.y - 18);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(Math.atan2(p.aimY, p.aimX));
        ctx.fillStyle = COLORS.player;
        ctx.beginPath();
        ctx.moveTo(14, 0);
        ctx.lineTo(-9, -9);
        ctx.lineTo(-5, 0);
        ctx.lineTo(-9, 9);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
        if (p.dashT > 0) burst(p.x, p.y, COLORS.player, 2, 60);
      }

      function drawParts() {
        for (var i = 0; i < fx.parts.length; i++) {
          var p = fx.parts[i];
          ctx.globalAlpha = Math.max(0, p.life / p.max);
          ctx.fillStyle = p.color;
          ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
        }
        ctx.globalAlpha = 1;
      }

      function draw(s, dt, settings) {
        updateFx(dt);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.fillStyle = '#0b0e14';
        ctx.fillRect(0, 0, W, H);
        if (settings && settings.shake && fx.shake > 0) {
          ctx.setTransform(1, 0, 0, 1,
            (Math.random() * 2 - 1) * fx.shake,
            (Math.random() * 2 - 1) * fx.shake);
        }
        drawGrid();
        drawOrbs(s);
        drawTelegraphs(s);
        drawBullets(s);
        drawEnemies(s);
        if (s.phase !== 'gameover') drawPlayer(s);
        drawParts();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        if (fx.hurtFlash > 0) {
          ctx.fillStyle = 'rgba(255,60,60,' + (fx.hurtFlash * 0.25) + ')';
          ctx.fillRect(0, 0, W, H);
        }
      }

      return {
        draw: draw,
        fx: fx,
        onEvent: function (ev, settings) {
          switch (ev.t) {
            case 'kill': burst(ev.x, ev.y, COLORS[ev.type] || '#fff', ev.elite ? 26 : 16);
              fx.shake = Math.min(6, fx.shake + (ev.elite ? 4 : 2)); break;
            case 'hurt': fx.shake = Math.min(8, fx.shake + 5); fx.hurtFlash = 1; break;
            case 'orb': burst(ev.x, ev.y, COLORS.orb, 5, 90); break;
            case 'dash': break; // trail handled in drawPlayer
            case 'hit': burst(ev.x, ev.y, '#ffffff', 3, 70); break;
          }
        }
      };
    }
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
