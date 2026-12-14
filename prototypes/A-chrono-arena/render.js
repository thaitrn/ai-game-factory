// Chrono Arena — canvas renderer + input. Requires core.js (globalThis.PROTO).
(function () {
  'use strict';

  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d');
  var W = canvas.width, H = canvas.height;
  var TICK = 1 / 60;

  var keys = {};
  var mouse = { x: W / 2, y: H / 3, down: false };
  var game = PROTO.createGame((Math.random() * 0x7fffffff) | 0);

  function restart() {
    game = PROTO.createGame((Math.random() * 0x7fffffff) | 0);
  }

  addEventListener('keydown', function (e) {
    if (e.code === 'KeyR') restart();
    keys[e.code] = true;
    if (e.code.indexOf('Key') === 0 || e.code.indexOf('Shift') === 0 || e.code === 'Space') {
      e.preventDefault();
    }
  });
  addEventListener('keyup', function (e) { keys[e.code] = false; });
  canvas.addEventListener('mousemove', function (e) {
    var r = canvas.getBoundingClientRect();
    mouse.x = (e.clientX - r.left) * (W / r.width);
    mouse.y = (e.clientY - r.top) * (H / r.height);
  });
  canvas.addEventListener('mousedown', function (e) {
    if (e.button === 0) mouse.down = true;
  });
  addEventListener('mouseup', function () { mouse.down = false; });
  canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  addEventListener('blur', function () { keys = {}; mouse.down = false; });

  function currentInput() {
    return {
      up: !!keys.KeyW, down: !!keys.KeyS,
      left: !!keys.KeyA, right: !!keys.KeyD,
      ax: mouse.x, ay: mouse.y,
      fire: mouse.down,
      rewind: !!(keys.ShiftLeft || keys.ShiftRight),
    };
  }

  var last = performance.now(), acc = 0;
  function frame(now) {
    acc += Math.min(0.25, (now - last) / 1000);
    last = now;
    var steps = 0;
    while (acc >= TICK && steps < 6) {
      game.update(currentInput());
      acc -= TICK;
      steps++;
    }
    draw();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  function draw() {
    var s = game.state;

    ctx.fillStyle = '#0b0e14';
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = 'rgba(72,92,120,0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (var gx = 40; gx < W; gx += 40) { ctx.moveTo(gx, 0); ctx.lineTo(gx, H); }
    for (var gy = 40; gy < H; gy += 40) { ctx.moveTo(0, gy); ctx.lineTo(W, gy); }
    ctx.stroke();
    ctx.strokeStyle = '#223047';
    ctx.strokeRect(1.5, 1.5, W - 3, H - 3);

    if (s.rewinding) {
      ctx.fillStyle = 'rgba(103,232,249,0.07)';
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(103,232,249,0.12)';
      ctx.beginPath();
      for (var sy = 0; sy < H; sy += 6) { ctx.moveTo(0, sy); ctx.lineTo(W, sy); }
      ctx.stroke();
    }

    // bullets
    ctx.fillStyle = '#fbbf24';
    for (var i = 0; i < s.bullets.length; i++) {
      var b = s.bullets[i];
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // enemies
    for (var e = 0; e < s.enemies.length; e++) {
      var en = s.enemies[e];
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(en.x, en.y, en.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#7f1d1d';
      ctx.beginPath();
      ctx.arc(en.x, en.y, en.r * 0.45, 0, Math.PI * 2);
      ctx.fill();
    }

    // aim line
    var p = s.player;
    ctx.strokeStyle = 'rgba(103,232,249,0.45)';
    ctx.setLineDash([4, 6]);
    ctx.beginPath();
    ctx.moveTo(p.x + s.aimX * (p.r + 4), p.y + s.aimY * (p.r + 4));
    ctx.lineTo(p.x + s.aimX * 70, p.y + s.aimY * 70);
    ctx.stroke();
    ctx.setLineDash([]);

    // player (blink during i-frames)
    var blink = p.invuln > 0 && Math.floor(s.tick / 4) % 2 === 0;
    ctx.globalAlpha = blink ? 0.35 : 1;
    ctx.fillStyle = s.rewinding ? '#a5f3fc' : '#e2e8f0';
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#67e8f9';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r + 4, Math.atan2(s.aimY, s.aimX) - 0.5, Math.atan2(s.aimY, s.aimX) + 0.5);
    ctx.stroke();
    ctx.globalAlpha = 1;

    drawHud(s);
    if (s.outcome) drawOverlay(s);
  }

  function bar(x, y, w, h, frac, fill, back) {
    ctx.fillStyle = back;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, Math.max(0, Math.min(1, frac)) * w, h);
    ctx.strokeStyle = 'rgba(143,163,186,0.5)';
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  }

  function drawHud(s) {
    ctx.font = '13px ui-monospace, Menlo, monospace';
    ctx.textBaseline = 'top';

    ctx.fillStyle = '#8fa3ba';
    ctx.fillText('HP', 16, 14);
    bar(40, 16, 190, 12, s.hp / 100, s.hp > 35 ? '#22c55e' : '#ef4444', '#1a2230');
    ctx.fillText('ENERGY', 16, 36);
    bar(76, 38, 154, 12, s.energy / 100, '#22d3ee', '#1a2230');

    ctx.fillStyle = '#e2e8f0';
    ctx.textAlign = 'right';
    ctx.fillText('SCORE ' + s.score, W - 16, 14);
    ctx.fillText('WAVE ' + s.wave, W - 16, 34);
    var left = Math.max(0, 90 - s.survived);
    ctx.fillStyle = left < 10 ? '#fbbf24' : '#8fa3ba';
    ctx.fillText('TIME LEFT ' + left.toFixed(1) + 's', W - 16, 54);
    var buf = (game.history.length / 60).toFixed(1);
    ctx.fillStyle = s.rewinding ? '#67e8f9' : '#5b6b80';
    ctx.fillText((s.rewinding ? '◄◄ REWINDING ' : 'BUFFER ') + buf + 's', W - 16, 74);
    ctx.textAlign = 'left';
  }

  function drawOverlay(s) {
    ctx.fillStyle = 'rgba(7,9,13,0.72)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 52px ui-monospace, Menlo, monospace';
    ctx.fillStyle = s.outcome === 'win' ? '#22c55e' : '#ef4444';
    ctx.fillText(s.outcome === 'win' ? 'YOU SURVIVED' : 'YOU DIED', W / 2, H / 2 - 30);
    ctx.font = '16px ui-monospace, Menlo, monospace';
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText('score ' + s.score + ' · wave ' + s.wave + ' · ' + s.survived.toFixed(1) + 's', W / 2, H / 2 + 24);
    ctx.fillStyle = '#67e8f9';
    ctx.fillText('press R to restart (new seed)', W / 2, H / 2 + 56);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
  }
})();
