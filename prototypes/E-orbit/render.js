/* Orbit — canvas renderer + input. Requires core.js (window.PROTO). */
(function () {
  'use strict';
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const P = window.PROTO;
  const C = P.CONST;
  const VW = canvas.width;
  const VH = canvas.height;
  const SEED = 20261214;

  let game = P.createGame(SEED);
  const input = { action: false };

  function press(e) {
    if (e && e.preventDefault) e.preventDefault();
    input.action = true;
  }
  function unpress() { input.action = false; }
  window.addEventListener('keydown', function (e) {
    if (e.code === 'Space') {
      e.preventDefault();
      if (!e.repeat) input.action = true;
    } else if (e.code === 'KeyR') {
      game.reset();
    }
  });
  window.addEventListener('keyup', function (e) { if (e.code === 'Space') unpress(); });
  canvas.addEventListener('mousedown', press);
  window.addEventListener('mouseup', unpress);
  canvas.addEventListener('touchstart', press, { passive: false });
  window.addEventListener('touchend', unpress);

  // Cosmetic starfield, fixed seed so even visuals are reproducible.
  const starRng = P.mulberry32(99);
  const stars = [];
  for (let i = 0; i < 150; i++) {
    stars.push({
      x: starRng() * C.WORLD_W, y: starRng() * C.WORLD_H,
      r: 0.4 + starRng() * 1.3, a: 0.15 + starRng() * 0.5,
    });
  }

  let acc = 0;
  let last = performance.now();
  function frame(now) {
    acc += Math.min(0.25, (now - last) / 1000);
    last = now;
    let steps = 0;
    while (acc >= C.DT && steps < 6) { game.step(input); acc -= C.DT; steps++; }
    if (steps === 6) acc = 0;
    draw();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  function draw() {
    const s = game;
    const camX = clamp(s.ship.x - VW / 2, 0, C.WORLD_W - VW);
    const camY = clamp(s.ship.y - VH / 2, 0, C.WORLD_H - VH);
    ctx.fillStyle = '#0b0e14';
    ctx.fillRect(0, 0, VW, VH);

    ctx.fillStyle = '#dfe9f5';
    for (const st of stars) {
      ctx.globalAlpha = st.a;
      ctx.fillRect(st.x - camX, st.y - camY, st.r, st.r);
    }
    ctx.globalAlpha = 1;

    for (const sp of s.sparkList) {
      if (sp.taken) continue;
      const x = sp.x - camX;
      const y = sp.y - camY;
      ctx.fillStyle = '#ffd166';
      ctx.beginPath();
      ctx.arc(x, y, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.25 + 0.15 * Math.sin(s.tick * 0.08 + sp.x);
      ctx.beginPath();
      ctx.arc(x, y, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    for (let i = 0; i < s.nodes.length; i++) {
      const n = s.nodes[i];
      const x = n.x - camX;
      const y = n.y - camY;
      const cur = s.orbit && s.orbit.node === i;
      ctx.setLineDash([6, 8]);
      ctx.strokeStyle = cur
        ? 'rgba(70,224,176,0.6)'
        : s.captured[i] ? 'rgba(70,224,176,0.28)' : 'rgba(94,129,172,0.35)';
      ctx.beginPath();
      ctx.arc(x, y, C.CAPTURE_R, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      if (cur) {
        ctx.strokeStyle = 'rgba(255,255,255,0.22)';
        ctx.beginPath();
        ctx.arc(x, y, s.orbit.radius, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = s.captured[i] ? '#46e0b0' : '#101826';
      ctx.strokeStyle = s.captured[i] ? '#46e0b0' : '#5e81ac';
      ctx.beginPath();
      ctx.arc(x, y, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    for (let i = 0; i < s.drones.length; i++) {
      const p = P.dronePos(s, s.drones[i], s.tick);
      const x = p.x - camX;
      const y = p.y - camY;
      ctx.fillStyle = '#3a1414';
      ctx.strokeStyle = '#ff5d5d';
      ctx.beginPath();
      ctx.arc(x, y, C.DRONE_R, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,93,93,0.35)';
      ctx.beginPath();
      ctx.arc(x, y, C.DRONE_R + 4 + Math.sin(s.tick * 0.06 + i * 2) * 2, 0, Math.PI * 2);
      ctx.stroke();
    }

    const blink = s.iframes > 0 && Math.floor(s.tick / 4) % 2 === 0;
    if (!blink) {
      ctx.save();
      ctx.translate(s.ship.x - camX, s.ship.y - camY);
      ctx.rotate(s.ship.heading);
      ctx.fillStyle = '#f2f6fa';
      ctx.beginPath();
      ctx.moveTo(12, 0);
      ctx.lineTo(-8, 7);
      ctx.lineTo(-4, 0);
      ctx.lineTo(-8, -7);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    if (s.flash > 0) {
      ctx.fillStyle = 'rgba(255,80,80,' + (0.25 * s.flash / 14).toFixed(3) + ')';
      ctx.fillRect(0, 0, VW, VH);
    }

    ctx.font = '16px ui-monospace, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#8fa3b8';
    ctx.fillText('NODES ' + s.nodesCaptured + '/' + C.WIN_NODES, 16, 14);
    ctx.fillStyle = '#ffd166';
    ctx.fillText('SPARKS ' + s.sparks, 170, 14);
    for (let h = 0; h < C.START_HEARTS; h++) {
      ctx.fillStyle = h < s.hearts ? '#ff5d5d' : 'rgba(255,93,93,0.18)';
      ctx.fillRect(VW - 130 + h * 26, 14, 16, 16);
    }

    if (s.phase !== 'playing') {
      ctx.fillStyle = 'rgba(5,8,12,0.72)';
      ctx.fillRect(0, 0, VW, VH);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = s.phase === 'win' ? '#46e0b0' : '#ff5d5d';
      ctx.font = '42px ui-monospace, monospace';
      ctx.fillText(s.phase === 'win' ? 'ORBIT COMPLETE' : 'SHIP LOST', VW / 2, VH / 2 - 16);
      ctx.fillStyle = '#8fa3b8';
      ctx.font = '16px ui-monospace, monospace';
      ctx.fillText('nodes ' + s.nodesCaptured + ' / sparks ' + s.sparks + ' — press R to restart', VW / 2, VH / 2 + 28);
    }
  }
})();
