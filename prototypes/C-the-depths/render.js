// The Depths — canvas renderer, input, HUD. Requires core.js (globalThis.PROTO).
(function () {
  'use strict';
  const cv = document.getElementById('game');
  const ctx = cv.getContext('2d');
  const STEP = 1 / 60;

  let seed = (Math.random() * 2 ** 31) | 0;
  let game = PROTO.createGame(seed);
  const keys = Object.create(null);

  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (k.startsWith('arrow')) e.preventDefault();
    if (k === 'r' && !e.repeat) {
      if (e.shiftKey) seed = (Math.random() * 2 ** 31) | 0;
      game = PROTO.createGame(seed);
      return;
    }
    keys[k] = true;
  });
  window.addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });

  function readInput() {
    return {
      up: !!(keys.w || keys.arrowup), down: !!(keys.s || keys.arrowdown),
      left: !!(keys.a || keys.arrowleft), right: !!(keys.d || keys.arrowright),
    };
  }

  let last = performance.now();
  let acc = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    acc += Math.min(0.25, (now - last) / 1000);
    last = now;
    while (acc >= STEP) {
      game.tick(readInput());
      acc -= STEP;
    }
    draw(now);
  }
  requestAnimationFrame(frame);

  function draw(now) {
    const g = game, T = g.tileSize;
    ctx.fillStyle = '#04070c';
    ctx.fillRect(0, 0, cv.width, cv.height);
    const px = g.player.x, py = g.player.y;
    const pulse = 0.5 + 0.5 * Math.sin(now / 280);

    for (let ty = 0; ty < g.h; ty++)
      for (let tx = 0; tx < g.w; tx++) {
        const i = ty * g.w + tx;
        if (!g.explored[i]) continue;
        const x = tx * T, y = ty * T, t = g.tiles[i];
        if (t === 1) {
          ctx.fillStyle = '#3d516c';
          ctx.fillRect(x, y, T, T);
          ctx.fillStyle = '#2a3a50';
          ctx.fillRect(x, y + T - 4, T, 4);
        } else {
          ctx.fillStyle = '#111a26';
          ctx.fillRect(x, y, T, T);
          if (t === 2) drawSpikes(x, y, T);
        }
      }

    // fog: dim explored tiles outside the current light radius
    const r2 = g.viewR * g.viewR;
    ctx.fillStyle = 'rgba(2,5,9,0.72)';
    for (let ty = 0; ty < g.h; ty++)
      for (let tx = 0; tx < g.w; tx++) {
        const i = ty * g.w + tx;
        if (!g.explored[i]) continue;
        const dx = (tx + 0.5) * T - px, dy = (ty + 0.5) * T - py;
        if (dx * dx + dy * dy > r2) ctx.fillRect(tx * T, ty * T, T, T);
      }

    // energy cells: glow bleeds through fog at close range
    for (const c of g.cells) {
      if (c.taken) continue;
      const cx = (c.x + 0.5) * T, cy = (c.y + 0.5) * T;
      const d = Math.hypot(cx - px, cy - py);
      if (!g.explored[c.y * g.w + c.x] && d > T * 5) continue;
      const a = Math.max(0.18, 1 - d / (T * 7));
      radial(cx, cy, 15 + 7 * pulse, '112,240,255', (0.6 * a).toFixed(3));
      ctx.fillRect(cx - 34, cy - 34, 68, 68);
      ctx.fillStyle = '#e6fdff';
      ctx.beginPath(); ctx.arc(cx, cy, 3.5, 0, 7); ctx.fill();
    }

    // exit hatch: pulses green when ready, grey while locked
    {
      const ex = (g.exit.x + 0.5) * T, ey = (g.exit.y + 0.5) * T;
      if (g.explored[g.exit.y * g.w + g.exit.x] || Math.hypot(ex - px, ey - py) < T * 6) {
        const col = g.cellsCollected >= g.totalCells ? '96,255,160' : '150,160,178';
        ctx.fillStyle = 'rgba(' + col + ',0.85)';
        ctx.fillRect(ex - 7, ey - 7, 14, 14);
        ctx.strokeStyle = 'rgba(' + col + ',' + (0.3 + 0.6 * pulse).toFixed(3) + ')';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(ex, ey, 7 + 6 * pulse, 0, 7); ctx.stroke();
      }
    }

    // the diver
    radial(px, py, 62, '170,230,255', '0.45');
    ctx.fillRect(px - 62, py - 62, 124, 124);
    ctx.strokeStyle = 'rgba(130,225,255,0.95)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(px, py, 9, 0, 7); ctx.stroke();
    ctx.fillStyle = g.hurtFlash > 0 ? '#ffc9b8' : '#eef9ff';
    ctx.beginPath(); ctx.arc(px, py, 6.5, 0, 7); ctx.fill();

    if (g.hurtFlash > 0) {
      ctx.fillStyle = 'rgba(255,64,44,' + (g.hurtFlash / 30).toFixed(3) + ')';
      ctx.fillRect(0, 0, cv.width, cv.height);
    }

    drawHUD(g);
    if (g.phase !== 'playing') drawOverlay(g);
  }

  // set fillStyle to a filled radial glow centered at (x, y)
  function radial(x, y, r, rgb, a) {
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, 'rgba(' + rgb + ',' + a + ')');
    g.addColorStop(1, 'rgba(' + rgb + ',0)');
    ctx.fillStyle = g;
  }

  function drawSpikes(x, y, T) {
    ctx.fillStyle = '#ff7a45';
    for (let k = 0; k < 3; k++) {
      const bx = x + 3 + k * 7;
      ctx.beginPath();
      ctx.moveTo(bx, y + T - 2); ctx.lineTo(bx + 3.5, y + 4); ctx.lineTo(bx + 7, y + T - 2);
      ctx.closePath(); ctx.fill();
    }
  }

  function drawHUD(g) {
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = 'bold 13px monospace';
    bar(12, 10, 130, 13, g.oxygen / 100, g.oxygen < 25 ? '#ff5546' : '#58d5ff');
    bar(200, 10, 130, 13, g.player.hp / 100, '#ff8d5c');
    ctx.fillStyle = '#e2effc';
    ctx.fillText('O2 ' + Math.ceil(g.oxygen), 148, 11);
    ctx.fillText('HP ' + Math.ceil(g.player.hp), 336, 11);
    let dots = '';
    for (const c of g.cells) dots += c.taken ? '\u25c6 ' : '\u25c7 ';
    ctx.fillStyle = '#8fe8ff';
    ctx.fillText(dots, 396, 11);
    ctx.fillStyle = '#e2effc';
    ctx.fillText('CELLS ' + g.cellsCollected + '/' + g.totalCells, 552, 11);
    ctx.font = '11px monospace';
    ctx.fillStyle = 'rgba(165,185,205,0.8)';
    ctx.fillText('seed ' + g.seed, 12, cv.height - 18);
    const hint = 'WASD / arrows move \u00b7 R restart \u00b7 Shift+R new cave';
    ctx.fillText(hint, cv.width - 12 - ctx.measureText(hint).width, cv.height - 18);
  }

  function bar(x, y, w, h, frac, color) {
    ctx.fillStyle = 'rgba(8,14,22,0.85)';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = color;
    ctx.fillRect(x + 1, y + 1, Math.round((w - 2) * Math.max(0, Math.min(1, frac))), h - 2);
    ctx.strokeStyle = 'rgba(95,115,145,0.9)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  }

  function drawOverlay(g) {
    ctx.fillStyle = 'rgba(2,4,8,0.68)';
    ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 34px monospace';
    ctx.fillStyle = g.phase === 'won' ? '#6dff9d' : '#ff6b57';
    ctx.fillText(g.phase === 'won' ? 'CAVE CLEARED' : g.reason, cv.width / 2, cv.height / 2 - 14);
    ctx.font = '14px monospace';
    ctx.fillStyle = '#c9d9e8';
    ctx.fillText('R \u2014 dive the same cave \u00b7 Shift+R \u2014 new cave', cv.width / 2, cv.height / 2 + 22);
    ctx.textAlign = 'left';
  }
})();
