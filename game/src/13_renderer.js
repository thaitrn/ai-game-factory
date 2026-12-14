// 13_renderer.js — professional neon pipeline: pre-rendered glow sprites, parallax
// starfield + nebula, layered vector entities, shockwaves, vignette. Cosmetic only —
// never touches game state. Same API: NR.Renderer.make(canvas) -> {draw, fx, onEvent}.
'use strict';
(function (G) {
  var NR = G.NR = G.NR || {};
  var W = NR.WIDTH, H = NR.HEIGHT;

  var COLORS = {
    chaser: '#ff5252', shooter: '#ffb74d', splitter: '#69f0ae', mini: '#b9f6ca',
    player: '#40c4ff', bullet: '#b3e5fc', foeBullet: '#ff4081', orb: '#18ffff',
    elite: '#e040fb', telegraph: '#80cbc4'
  };

  function offscreen(w, h) {
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }
  function makeGlow(color, radius) {
    var c = offscreen(radius * 2, radius * 2);
    var g = c.getContext('2d');
    var r = parseInt(color[1] + color[2], 16), gg = parseInt(color[3] + color[4], 16), b = parseInt(color[5] + color[6], 16);
    var grad = g.createRadialGradient(radius, radius, 0, radius, radius, radius);
    grad.addColorStop(0, 'rgba(' + r + ',' + gg + ',' + b + ',0.85)');
    grad.addColorStop(0.35, 'rgba(' + r + ',' + gg + ',' + b + ',0.35)');
    grad.addColorStop(1, 'rgba(' + r + ',' + gg + ',' + b + ',0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, radius * 2, radius * 2);
    return c;
  }

  NR.Renderer = {
    make: function (canvas) {
      var ctx = canvas.getContext('2d');
      var glowCache = {};
      function glow(color, size) {
        var key = color + size;
        if (!glowCache[key]) glowCache[key] = makeGlow(color, size);
        return glowCache[key];
      }
      var fx = { parts: [], rings: [], ghosts: [], shake: 0, hurtFlash: 0, hitStop: 0 };
      var MAX_PARTS = 900;
      var time = 0;

      // ---------- pre-rendered background layers ----------
      function makeStarLayer(n, maxR, alpha) {
        var c = offscreen(W, H);
        var g = c.getContext('2d');
        for (var i = 0; i < n; i++) {
          var r = Math.random() * maxR + 0.4;
          g.globalAlpha = alpha * (0.35 + Math.random() * 0.65);
          g.fillStyle = Math.random() < 0.12 ? '#a7c5ff' : (Math.random() < 0.12 ? '#ffd9c4' : '#ffffff');
          g.beginPath();
          g.arc(Math.random() * W, Math.random() * H, r, 0, Math.PI * 2);
          g.fill();
        }
        return c;
      }
      function makeNebula(color, cx, cy, r) {
        var c = offscreen(W, H);
        var g = c.getContext('2d');
        var grad = g.createRadialGradient(cx, cy, 0, cx, cy, r);
        grad.addColorStop(0, color);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = grad;
        g.fillRect(0, 0, W, H);
        return c;
      }
      function makeVignette() {
        var c = offscreen(W, H);
        var g = c.getContext('2d');
        var grad = g.createRadialGradient(W / 2, H / 2, H * 0.30, W / 2, H / 2, H * 0.85);
        grad.addColorStop(0, 'rgba(0,0,0,0)');
        grad.addColorStop(1, 'rgba(1,1,5,0.9)');
        g.fillStyle = grad;
        g.fillRect(0, 0, W, H);
        return c;
      }
      var starFar = makeStarLayer(200, 1.5, 0.8);
      var starNear = makeStarLayer(150, 2.3, 1.0);
      var nebA = makeNebula('rgba(92,34,140,0.65)', W * 0.22, H * 0.30, 420);
      var nebB = makeNebula('rgba(16,130,140,0.52)', W * 0.80, H * 0.72, 460);
      var nebC = makeNebula('rgba(150,26,90,0.5)', W * 0.55, H * 0.15, 320);
      var vignette = makeVignette();

      function burst(x, y, color, n, speed) {
        var room = MAX_PARTS - fx.parts.length;
        n = Math.min(n, room);
        for (var i = 0; i < n; i++) {
          var a = Math.random() * Math.PI * 2;
          var sp = 30 + Math.random() * (speed || 160);
          fx.parts.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
            life: 0.4 + Math.random() * 0.4, max: 0.8, color: color, size: 1.5 + Math.random() * 2.5,
            glow: true });
        }
      }
      function ring(x, y, color, maxR, life) {
        fx.rings.push({ x: x, y: y, r: 4, maxR: maxR, life: life || 0.45, max: life || 0.45, color: color });
        if (fx.rings.length > 24) fx.rings.shift();
      }

      function updateFx(dt) {
        time += dt;
        var i, p;
        for (i = fx.parts.length - 1; i >= 0; i--) {
          p = fx.parts[i];
          p.life -= dt;
          if (p.life <= 0) { fx.parts.splice(i, 1); continue; }
          p.x += p.vx * dt; p.y += p.vy * dt;
          p.vx *= 0.94; p.vy *= 0.94;
        }
        for (i = fx.rings.length - 1; i >= 0; i--) {
          var rg = fx.rings[i];
          rg.life -= dt;
          rg.r = 4 + (1 - rg.life / rg.max) * rg.maxR;
          if (rg.life <= 0) fx.rings.splice(i, 1);
        }
        for (i = fx.ghosts.length - 1; i >= 0; i--) {
          fx.ghosts[i].life -= dt;
          if (fx.ghosts[i].life <= 0) fx.ghosts.splice(i, 1);
        }
        fx.shake = Math.max(0, fx.shake - dt * 14);
        fx.hurtFlash = Math.max(0, fx.hurtFlash - dt * 3);
        if (fx.hitStop > 0) fx.hitStop -= dt;
      }

      // ---------- background ----------
      function drawBackground() {
        var grad = ctx.createLinearGradient(0, 0, 0, H);
        grad.addColorStop(0, '#05060d');
        grad.addColorStop(0.55, '#0a0c18');
        grad.addColorStop(1, '#04050a');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, W, H);
        ctx.globalCompositeOperation = 'lighter';
        var driftA = (time * 6) % H, driftB = (time * 14) % H;
        ctx.globalAlpha = 0.75;
        ctx.drawImage(nebA, 0, 0);
        ctx.drawImage(nebB, 0, 0);
        ctx.drawImage(nebC, 0, 0);
        ctx.globalAlpha = 1;
        ctx.drawImage(starFar, 0, driftA - H);
        ctx.drawImage(starFar, 0, driftA);
        ctx.globalAlpha = 0.9;
        ctx.drawImage(starNear, 0, driftB - H);
        ctx.drawImage(starNear, 0, driftB);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
      }

      function drawGrid() {
        ctx.strokeStyle = 'rgba(104,130,220,0.28)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        var off = (time * 10) % 40;
        for (var x = -40 + off; x < W + 40; x += 40) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
        for (var y2 = -40 + off; y2 < H + 40; y2 += 40) { ctx.moveTo(0, y2); ctx.lineTo(W, y2); }
        ctx.stroke();
        // arena frame with neon corners
        ctx.strokeStyle = 'rgba(64,196,255,0.16)';
        ctx.lineWidth = 2;
        ctx.strokeRect(1, 1, W - 2, H - 2);
        ctx.strokeStyle = 'rgba(64,196,255,0.55)';
        ctx.lineWidth = 3;
        var L = 34;
        var corners = [[1, 1, 1, 1], [W - 1, 1, -1, 1], [1, H - 1, 1, -1], [W - 1, H - 1, -1, -1]];
        for (var c = 0; c < 4; c++) {
          var cn = corners[c];
          ctx.beginPath();
          ctx.moveTo(cn[0] + cn[2] * L, cn[1]);
          ctx.lineTo(cn[0], cn[1]);
          ctx.lineTo(cn[0], cn[1] + cn[3] * L);
          ctx.stroke();
        }
      }

      // ---------- entities ----------
      function drawTelegraphs(s) {
        for (var i = 0; i < s.telegraphs.length; i++) {
          var t = s.telegraphs[i];
          var k = 1 - t.t / t.max;
          ctx.globalCompositeOperation = 'lighter';
          ctx.drawImage(glow(COLORS[t.type], 30), t.x - 30, t.y - 30);
          ctx.globalCompositeOperation = 'source-over';
          ctx.strokeStyle = COLORS[t.type];
          ctx.globalAlpha = 0.3 + 0.45 * k;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(t.x, t.y, 6 + 16 * (1 - k), 0, Math.PI * 2);
          ctx.stroke();
          // rotating arc
          ctx.globalAlpha = 0.5 + 0.4 * k;
          ctx.beginPath();
          ctx.arc(t.x, t.y, 8 + 12 * k, time * 3, time * 3 + Math.PI * 1.2);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
      }

      function drawEnemies(s) {
        var i, e;
        for (i = 0; i < s.enemies.length; i++) {
          e = s.enemies[i];
          var c = COLORS[e.type];
          var scalePop = e.flash > 0 ? 1 + Math.min(1, e.flash / 0.1) * 0.18 : 1;
          ctx.globalCompositeOperation = 'lighter';
          ctx.drawImage(glow(c, 34), e.x - 34, e.y - 34);
          ctx.globalCompositeOperation = 'source-over';
          ctx.save();
          ctx.translate(e.x, e.y);
          if (e.type === 'shooter') ctx.rotate(Math.PI / 4 + time * 0.8);
          else if (e.type === 'chaser') ctx.rotate(Math.atan2(s.player.y - e.y, s.player.x - e.x));
          else if (e.type === 'splitter') ctx.rotate(time * 1.4);
          ctx.scale(scalePop, scalePop);
          // crisp white outline + gradient hull
          var hull = ctx.createLinearGradient(-e.r, -e.r, e.r, e.r);
          hull.addColorStop(0, '#151a2c');
          hull.addColorStop(0.5, '' + c + '66');
          hull.addColorStop(1, '' + c);
          ctx.fillStyle = hull;
          ctx.strokeStyle = c;
          ctx.lineWidth = 2.2;
          if (e.type === 'chaser') {
            ctx.beginPath();
            ctx.moveTo(e.r * 1.25, 0);
            ctx.lineTo(-e.r * 0.7, -e.r * 0.85);
            ctx.lineTo(-e.r * 0.25, 0);
            ctx.lineTo(-e.r * 0.7, e.r * 0.85);
            ctx.closePath();
            ctx.fill(); ctx.stroke();
          } else if (e.type === 'shooter') {
            ctx.beginPath();
            ctx.moveTo(0, -e.r * 1.1);
            ctx.lineTo(e.r * 1.1, 0);
            ctx.lineTo(0, e.r * 1.1);
            ctx.lineTo(-e.r * 1.1, 0);
            ctx.closePath();
            ctx.fill(); ctx.stroke();
            ctx.fillStyle = c;
            ctx.beginPath(); ctx.arc(0, 0, e.r * 0.32, 0, Math.PI * 2); ctx.fill();
          } else if (e.type === 'splitter') {
            ctx.beginPath();
            ctx.moveTo(0, -e.r);
            ctx.lineTo(e.r, 0);
            ctx.lineTo(0, e.r);
            ctx.lineTo(-e.r, 0);
            ctx.closePath();
            ctx.fill(); ctx.stroke();
            ctx.strokeStyle = 'rgba(255,255,255,0.5)';
            ctx.beginPath();
            ctx.moveTo(-e.r, 0); ctx.lineTo(e.r, 0);
            ctx.stroke();
          } else { // mini
            ctx.beginPath();
            ctx.arc(0, 0, e.r * 0.8, 0, Math.PI * 2);
            ctx.fill(); ctx.stroke();
          }
          ctx.restore();
          if (e.elite) {
            ctx.strokeStyle = COLORS.elite;
            ctx.globalAlpha = 0.85;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(e.x, e.y, e.r + 4 + Math.sin(time * 5) * 1.5, 0, Math.PI * 2);
            ctx.stroke();
            ctx.globalAlpha = 1;
            ctx.globalCompositeOperation = 'lighter';
            ctx.drawImage(glow(COLORS.elite, 26), e.x - 26, e.y - 26);
            ctx.globalCompositeOperation = 'source-over';
          }
          if (e.type === 'shooter' && e.fireT < 0.35) { // charge telegraph: beam + pulse
            ctx.globalCompositeOperation = 'lighter';
            ctx.strokeStyle = 'rgba(255,183,77,' + (0.25 + 0.4 * (0.35 - e.fireT)) + ')';
            ctx.lineWidth = 1.5 + (0.35 - e.fireT) * 6;
            ctx.beginPath();
            ctx.moveTo(e.x, e.y);
            ctx.lineTo(s.player.x, s.player.y);
            ctx.stroke();
            ctx.globalCompositeOperation = 'source-over';
          }
          if (e.flash > 0) {
            ctx.globalAlpha = Math.min(1, e.flash / 0.1) * 0.9;
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(e.x, e.y, e.r + 1.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = 1;
          }
        }
      }

      function drawBullets(s) {
        var i, b;
        ctx.globalCompositeOperation = 'lighter';
        for (i = 0; i < s.bullets.length; i++) {
          b = s.bullets[i];
          if (b.foe) {
            ctx.drawImage(glow(COLORS.foeBullet, 16), b.x - 16, b.y - 16);
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(b.x, b.y, b.r * 0.55, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = COLORS.foeBullet;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
            ctx.stroke();
          } else {
            var vd = Math.hypot(b.vx, b.vy) || 1;
            var ux = b.vx / vd, uy = b.vy / vd;
            var tail = 34;
            var grad = ctx.createLinearGradient(b.x - ux * tail, b.y - uy * tail, b.x, b.y);
            grad.addColorStop(0, 'rgba(179,229,252,0)');
            grad.addColorStop(1, '#e3f6fd');
            ctx.strokeStyle = grad;
            ctx.lineWidth = 5;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(b.x - ux * tail, b.y - uy * tail);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
            ctx.drawImage(glow(COLORS.bullet, 16), b.x - 16, b.y - 16);
          }
        }
        ctx.globalCompositeOperation = 'source-over';
      }

      function drawOrbs(s) {
        var i, o, pulse;
        ctx.globalCompositeOperation = 'lighter';
        for (i = 0; i < s.orbs.length; i++) {
          o = s.orbs[i];
          pulse = 1 + Math.sin(time * 6 + i * 1.7) * 0.2;
          ctx.drawImage(glow(COLORS.orb, 22), o.x - 22 * pulse, o.y - 22 * pulse, 44 * pulse, 44 * pulse);
          ctx.fillStyle = '#eaffff';
          ctx.beginPath();
          ctx.arc(o.x, o.y, o.r * 0.8 * pulse, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = COLORS.orb;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(o.x, o.y, o.r * pulse + 2, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.globalCompositeOperation = 'source-over';
      }

      function drawPlayer(s) {
        var p = s.player;
        if (s.phase === 'gameover') return;
        var i, g;
        if (p.inv > 0 && p.dashT <= 0 && Math.floor(s.time * 20) % 2 === 0) return;
        ctx.globalCompositeOperation = 'lighter';
        ctx.drawImage(glow(COLORS.player, 56), p.x - 56, p.y - 56);
        // dash afterimages
        if (p.dashT > 0) {
          fx.ghosts.push({ x: p.x, y: p.y, aimX: p.aimX, aimY: p.aimY, life: 0.3, max: 0.3 });
        }
        for (i = 0; i < fx.ghosts.length; i++) {
          g = fx.ghosts[i];
          ctx.globalAlpha = (g.life / g.max) * 0.35;
          ctx.save();
          ctx.translate(g.x, g.y);
          ctx.rotate(Math.atan2(g.aimY, g.aimX));
          ctx.fillStyle = COLORS.player;
          ctx.beginPath();
          ctx.moveTo(13, 0); ctx.lineTo(-8, -8); ctx.lineTo(-4, 0); ctx.lineTo(-8, 8);
          ctx.closePath(); ctx.fill();
          ctx.restore();
          ctx.globalAlpha = 1;
        }
        ctx.globalCompositeOperation = 'source-over';
        // engine flame
        ctx.globalCompositeOperation = 'lighter';
        var flameLen = (p.dashT > 0 ? 30 : 18) * (0.9 + Math.random() * 0.25);
        var flame = ctx.createLinearGradient(p.x - Math.cos(Math.atan2(p.aimY, p.aimX)) * 10, p.y - Math.sin(Math.atan2(p.aimY, p.aimX)) * 10, p.x - Math.cos(Math.atan2(p.aimY, p.aimX)) * (10 + flameLen), p.y - Math.sin(Math.atan2(p.aimY, p.aimX)) * (10 + flameLen));
        flame.addColorStop(0, 'rgba(235,252,255,1)');
        flame.addColorStop(0.4, 'rgba(64,196,255,0.9)');
        flame.addColorStop(1, 'rgba(64,196,255,0)');
        ctx.fillStyle = flame;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(Math.atan2(p.aimY, p.aimX));
        ctx.beginPath();
        ctx.moveTo(-9, -3.5);
        ctx.lineTo(-9 - flameLen, 0);
        ctx.lineTo(-9, 3.5);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
        ctx.globalCompositeOperation = 'source-over';
        // hull: dark body + neon rim + cockpit
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(Math.atan2(p.aimY, p.aimX));
        ctx.scale(1.3, 1.3);
        var hull = ctx.createLinearGradient(-10, -10, 12, 10);
        hull.addColorStop(0, '#123a5c');
        hull.addColorStop(0.5, '#2a9dd4');
        hull.addColorStop(1, '#b9f7ff');
        ctx.fillStyle = hull;
        ctx.strokeStyle = '#dcfaff';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(15, 0);
        ctx.lineTo(-6, -10);
        ctx.lineTo(-10, -4);
        ctx.lineTo(-10, 4);
        ctx.lineTo(-6, 10);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(4, 0, 3.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.9)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(4, 0, 4.6, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,0.65)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-6, -7); ctx.lineTo(6, -2);
        ctx.moveTo(-6, 7); ctx.lineTo(6, 2);
        ctx.stroke();
        ctx.restore();
      }

      function drawParts() {
        var i, p;
        ctx.globalCompositeOperation = 'lighter';
        for (i = 0; i < fx.parts.length; i++) {
          p = fx.parts[i];
          var a = Math.max(0, p.life / p.max);
          ctx.globalAlpha = a;
          if (p.glow) ctx.drawImage(glow(p.color, 8), p.x - 8, p.y - 8);
          ctx.fillStyle = p.color;
          ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
        }
        for (i = 0; i < fx.rings.length; i++) {
          var rg = fx.rings[i];
          ctx.globalAlpha = Math.max(0, rg.life / rg.max) * 0.8;
          ctx.strokeStyle = rg.color;
          ctx.lineWidth = 2 + (1 - rg.life / rg.max) * 2;
          ctx.beginPath();
          ctx.arc(rg.x, rg.y, rg.r, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
      }

      function draw(s, dt, settings) {
        updateFx(dt);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        drawBackground();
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
        drawPlayer(s);
        drawParts();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        if (fx.hurtFlash > 0) {
          // hurt: red flash + chromatic split approximation
          ctx.fillStyle = 'rgba(255,60,60,' + (fx.hurtFlash * 0.22) + ')';
          ctx.fillRect(0, 0, W, H);
          ctx.globalCompositeOperation = 'lighter';
          ctx.fillStyle = 'rgba(255,0,80,' + (fx.hurtFlash * 0.06) + ')';
          ctx.fillRect(-3, 0, W, H);
          ctx.fillStyle = 'rgba(0,229,255,' + (fx.hurtFlash * 0.06) + ')';
          ctx.fillRect(3, 0, W, H);
          ctx.globalCompositeOperation = 'source-over';
        }
        // vignette + subtle scanline sheen
        ctx.drawImage(vignette, 0, 0);
        ctx.fillStyle = 'rgba(120,180,255,0.015)';
        for (var y = 0; y < H; y += 4) ctx.fillRect(0, y, W, 1);
      }

      return {
        draw: draw,
        fx: fx,
        onEvent: function (ev, settings) {
          switch (ev.t) {
            case 'kill':
              burst(ev.x, ev.y, COLORS[ev.type] || '#fff', ev.elite ? 46 : 28, ev.elite ? 300 : 220);
              ring(ev.x, ev.y, COLORS[ev.type] || '#fff', ev.elite ? 90 : 60, 0.55);
              fx.shake = Math.min(6, fx.shake + (ev.elite ? 4 : 2));
              fx.hitStop = 0.02;
              break;
            case 'hurt':
              fx.shake = Math.min(9, fx.shake + 6); fx.hurtFlash = 1;
              ring(ev.x, ev.y, '#ff5252', 60);
              burst(ev.x, ev.y, '#ff5252', 12, 200);
              break;
            case 'orb':
              burst(ev.x, ev.y, COLORS.orb, 6, 90);
              ring(ev.x, ev.y, COLORS.orb, 26, 0.3);
              break;
            case 'dash':
              break; // trail handled in drawPlayer
            case 'hit':
              burst(ev.x, ev.y, '#ffffff', 3, 80);
              break;
            case 'wave':
              ring(W / 2, H / 2, 'rgba(64,196,255,0.8)', 320, 0.8);
              break;
          }
        }
      };
    }
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
