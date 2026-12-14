'use strict';
// Ricochet prototype - canvas renderer + input. Reads window.PROTO from core.js.
(function () {
  const P = globalThis.PROTO, C = P.C;
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');

  let seed = 0;
  try { seed = parseInt(new URLSearchParams(location.search).get('seed'), 10) || 0; } catch (e) {}
  if (!seed) seed = (Math.random() * 0x7fffffff) | 0;
  const g = P.createGame(seed);

  const aim = { x: C.W / 2, y: C.H / 2 };
  let fireQueued = false;
  canvas.addEventListener('mousemove', function (e) {
    const r = canvas.getBoundingClientRect();
    aim.x = (e.clientX - r.left) * (canvas.width / r.width);
    aim.y = (e.clientY - r.top) * (canvas.height / r.height);
  });
  canvas.addEventListener('mousedown', function () { fireQueued = true; });
  window.addEventListener('keydown', function (e) {
    if (e.key === 'r' || e.key === 'R') g.restart();
  });

  let last = performance.now(), acc = 0;
  function frame(now) {
    acc += now - last;
    last = now;
    if (acc > 200) acc = 200;
    const dt = 1000 / 60;
    while (acc >= dt) {
      g.step({ ax: aim.x, ay: aim.y, fire: fireQueued });
      fireQueued = false;
      acc -= dt;
    }
    draw(now);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  function diamond(x, y, r) {
    ctx.beginPath();
    ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y);
    ctx.closePath();
  }

  function draw(now) {
    ctx.fillStyle = '#0d1219';
    ctx.fillRect(0, 0, C.W, C.H);
    ctx.strokeStyle = 'rgba(148,163,184,0.07)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 1; i < C.COLS; i++) { ctx.moveTo(i * C.TILE, 0); ctx.lineTo(i * C.TILE, C.H); }
    for (let j = 1; j < C.ROWS; j++) { ctx.moveTo(0, j * C.TILE); ctx.lineTo(C.W, j * C.TILE); }
    ctx.stroke();

    for (let ty = 0; ty < C.ROWS; ty++) {
      for (let tx = 0; tx < C.COLS; tx++) {
        if (g.grid[ty * C.COLS + tx] !== 1) continue;
        ctx.fillStyle = '#2b3a4e';
        ctx.fillRect(tx * C.TILE + 1, ty * C.TILE + 1, C.TILE - 2, C.TILE - 2);
        ctx.fillStyle = 'rgba(255,255,255,0.08)';
        ctx.fillRect(tx * C.TILE + 1, ty * C.TILE + 1, C.TILE - 2, 4);
      }
    }

    const pulse = 0.5 + 0.5 * Math.sin(now / 300);
    for (const c of g.crystals) {
      if (!c.alive) continue;
      const col = c.target ? '#ffc857' : '#4cc9f0';
      const r = (c.target ? 14 : 11) + (c.target ? pulse * 2 : 0);
      ctx.globalAlpha = 0.22;
      ctx.fillStyle = col;
      diamond(c.x, c.y, r + 6); ctx.fill();
      ctx.globalAlpha = 1;
      diamond(c.x, c.y, r); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      diamond(c.x, c.y, r); ctx.stroke();
      if (c.target) {
        ctx.fillStyle = 'rgba(255,240,200,0.9)';
        diamond(c.x, c.y, r * 0.4); ctx.fill();
      }
    }

    const ang = Math.atan2(aim.y - C.CANNON_Y, aim.x - C.CANNON_X);
    ctx.strokeStyle = '#9fb3c8'; ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(C.CANNON_X, C.CANNON_Y);
    ctx.lineTo(C.CANNON_X + Math.cos(ang) * 20, C.CANNON_Y + Math.sin(ang) * 20);
    ctx.stroke();
    ctx.fillStyle = '#1f2937'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(C.CANNON_X, C.CANNON_Y, 11, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    for (const b of g.bullets) {
      ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(b.x - b.vx * 0.03, b.y - b.vy * 0.03);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.fillStyle = '#fff7d6';
      ctx.beginPath(); ctx.arc(b.x, b.y, 3.5, 0, Math.PI * 2); ctx.fill();
    }

    for (const e of g.effects) {
      const age = g.tick - e.t0;
      if (age < 0 || age > e.life) continue;
      const k = age / e.life;
      if (e.big) {
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(255,200,87,' + (0.8 * (1 - k)).toFixed(3) + ')';
        ctx.beginPath(); ctx.arc(e.x, e.y, 8 + k * C.BLAST_R, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,120,60,' + (0.5 * (1 - k)).toFixed(3) + ')';
        ctx.beginPath(); ctx.arc(e.x, e.y, 4 + k * C.BLAST_R * 0.8, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255,214,140,' + (0.9 * (1 - k)).toFixed(3) + ')';
      for (const p of e.parts) {
        const d = p.s * age / 60;
        ctx.fillRect(e.x + Math.cos(p.a) * d - 1.5, e.y + Math.sin(p.a) * d - 1.5, 3, 3);
      }
    }

    ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(aim.x, aim.y, 8, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(aim.x - 12, aim.y); ctx.lineTo(aim.x - 4, aim.y);
    ctx.moveTo(aim.x + 4, aim.y); ctx.lineTo(aim.x + 12, aim.y);
    ctx.moveTo(aim.x, aim.y - 12); ctx.lineTo(aim.x, aim.y - 4);
    ctx.moveTo(aim.x, aim.y + 4); ctx.lineTo(aim.x, aim.y + 12);
    ctx.stroke();

    let targets = 0;
    for (const c of g.crystals) if (c.alive && c.target) targets++;
    ctx.fillStyle = 'rgba(6,10,16,0.75)';
    ctx.fillRect(8, 8, 470, 28);
    ctx.font = '16px ui-monospace, Menlo, monospace';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText('Level ' + g.level + '/' + C.LEVELS + '   Shots: ' + g.shotsLeft +
      '   Targets: ' + targets + '   Seed: ' + g.seed, 16, 14);
    ctx.fillStyle = 'rgba(226,232,240,0.55)';
    ctx.font = '12px ui-monospace, Menlo, monospace';
    ctx.fillText('aim: mouse · fire: click · R: restart level · add ?seed=N to URL for a fixed seed', 16, C.H - 22);

    ctx.font = 'bold 40px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'center';
    if (g.phase === 'levelClear') {
      ctx.fillStyle = 'rgba(80,220,140,0.9)';
      ctx.fillText('LEVEL ' + g.level + ' CLEAR', C.W / 2, C.H / 2 - 40);
    } else if (g.phase === 'lost') {
      ctx.fillStyle = 'rgba(255,110,110,0.95)';
      ctx.fillText('OUT OF SHOTS - PRESS R', C.W / 2, C.H / 2 - 40);
    } else if (g.phase === 'gameWon') {
      ctx.fillStyle = 'rgba(255,200,87,0.95)';
      ctx.fillText('ALL 8 LEVELS CLEARED - YOU WIN', C.W / 2, C.H / 2 - 40);
      ctx.font = '16px ui-monospace, Menlo, monospace';
      ctx.fillText('press R to replay level 8', C.W / 2, C.H / 2 + 8);
    }
    ctx.textAlign = 'left';
  }
})();
