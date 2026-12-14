// Neon Rift - browser shell: input, 60 Hz accumulator loop, neon canvas rendering.
(function () {
  if (typeof PROTO === 'undefined') {
    document.body.innerHTML = '<p style="color:#f66;font-family:monospace">core.js failed to load</p>';
    return;
  }
  const canvas = document.getElementById('c');
  const ctx = canvas.getContext('2d');
  const W = PROTO.WIDTH, H = PROTO.HEIGHT, STEP = 1 / 60;
  const keys = {};
  const mouse = { x: W / 2, y: H / 2, down: false };
  let game = PROTO.createGame((Math.random() * 0xffffffff) >>> 0);
  let cards = [], rerollRect = null;
  function restart() { game = PROTO.createGame((Math.random() * 0xffffffff) >>> 0); }
  addEventListener('keydown', e => {
    const k = e.key.toLowerCase();
    if (k === ' ') e.preventDefault();
    if (keys[k]) return;
    keys[k] = true;
    if (k === 'r') { restart(); return; }
    const s = game.getState();
    if (s.phase !== 'upgrade') return;
    if (k === '1' || k === '2' || k === '3') game.update({ pickUpgrade: +k - 1 });
    else if (k === 'e') game.update({ reroll: true });
  });
  addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });
  canvas.addEventListener('mousemove', e => {
    const r = canvas.getBoundingClientRect();
    mouse.x = (e.clientX - r.left) * (W / r.width);
    mouse.y = (e.clientY - r.top) * (H / r.height);
  });
  canvas.addEventListener('mousedown', e => {
    if (e.button !== 0) return;
    mouse.down = true;
    if (game.getState().phase !== 'upgrade') return;
    for (let i = 0; i < cards.length; i++) {
      const c = cards[i];
      if (mouse.x >= c.x && mouse.x <= c.x + c.w && mouse.y >= c.y && mouse.y <= c.y + c.h) {
        game.update({ pickUpgrade: i }); return;
      }
    }
    const r = rerollRect;
    if (r && mouse.x >= r.x && mouse.x <= r.x + r.w && mouse.y >= r.y && mouse.y <= r.y + r.h) {
      game.update({ reroll: true });
    }
  });
  addEventListener('mouseup', () => { mouse.down = false; });
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  function buildInput() {
    const s = game.getState(), p = s.player;
    return {
      up: !!keys['w'], down: !!keys['s'], left: !!keys['a'], right: !!keys['d'],
      ax: mouse.x - p.x, ay: mouse.y - p.y,
      fire: mouse.down && s.phase === 'playing',
      dash: !!keys[' '], pickUpgrade: -1, reroll: false,
    };
  }
  let last = performance.now(), acc = 0;
  function frame(now) {
    acc += Math.min(0.25, (now - last) / 1000);
    last = now;
    let n = 0;
    while (acc >= STEP && n < 6) { game.update(buildInput()); acc -= STEP; n++; }
    if (n === 6) acc = 0;
    draw();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  function glow(color, blur) { ctx.shadowColor = color; ctx.shadowBlur = blur; }
  function noGlow() { ctx.shadowBlur = 0; }
  function diamond(x, y, r) {
    ctx.beginPath();
    ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y);
    ctx.closePath();
  }
  function hex(x, y, r) {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = Math.PI / 3 * i + Math.PI / 6;
      const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
      if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
    }
    ctx.closePath();
  }
  function draw() {
    const s = game.getState();
    ctx.fillStyle = '#05060f';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(60,80,140,0.18)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 40; x < W; x += 40) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
    for (let y = 40; y < H; y += 40) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
    ctx.stroke();
    for (const o of s.orbs) {
      glow('#ffd60a', 12);
      ctx.fillStyle = '#ffd60a';
      ctx.beginPath(); ctx.arc(o.x, o.y, 4, 0, 7); ctx.fill();
    }
    for (const b of s.bullets) {
      const c = b.foe ? '#ff4d6d' : '#7df9ff';
      glow(c, 10);
      ctx.fillStyle = c;
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r - 1, 0, 7); ctx.fill();
    }
    const ecol = { chaser: '#ff4d6d', shooter: '#c77dff', splitter: '#ff9e40', mini: '#ff8fa3' };
    for (const e of s.enemies) {
      const col = ecol[e.type], fl = e.flash > 0;
      glow(fl ? '#ffffff' : col, 14);
      ctx.fillStyle = fl ? '#ffffff' : col;
      ctx.strokeStyle = col;
      if (e.type === 'splitter') { hex(e.x, e.y, e.r); ctx.fill(); }
      else if (e.type === 'shooter') {
        ctx.fillRect(e.x - e.r + 2, e.y - e.r + 2, (e.r - 2) * 2, (e.r - 2) * 2);
        ctx.beginPath(); ctx.arc(e.x, e.y, e.r + 5, 0, 7); ctx.stroke();
      } else { diamond(e.x, e.y, e.r); ctx.fill(); }
      if (e.hp < e.maxHp) {
        noGlow();
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.fillRect(e.x - 12, e.y - e.r - 9, 24, 3);
        ctx.fillStyle = col;
        ctx.fillRect(e.x - 12, e.y - e.r - 9, 24 * Math.max(0, e.hp / e.maxHp), 3);
      }
    }
    const p = s.player;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(Math.atan2(p.aimY, p.aimX));
    glow('#7df9ff', 18);
    ctx.globalAlpha = p.inv > 0 && Math.floor(s.tick / 4) % 2 === 0 ? 0.35 : 1;
    ctx.fillStyle = p.dashT > 0 ? '#ffffff' : '#7df9ff';
    ctx.beginPath();
    ctx.moveTo(14, 0); ctx.lineTo(-10, 9); ctx.lineTo(-6, 0); ctx.lineTo(-10, -9);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.globalAlpha = 1;
    noGlow();
    drawHud(s);
    if (s.phase === 'upgrade') drawUpgrade(s);
    if (s.phase === 'gameover' || s.phase === 'win') drawEnd(s);
  }
  function drawHud(s) {
    const p = s.player;
    noGlow();
    ctx.textAlign = 'left';
    ctx.font = '13px monospace';
    ctx.fillStyle = '#8b93b8';
    ctx.fillText('NEON RIFT', 16, 24);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(16, 32, 200, 14);
    const hpr = Math.max(0, p.hp / p.maxHp);
    ctx.fillStyle = hpr > 0.35 ? '#3ddc84' : '#ff4d6d';
    glow(ctx.fillStyle, 8);
    ctx.fillRect(16, 32, 200 * hpr, 14);
    noGlow();
    ctx.fillStyle = '#eaf0ff';
    ctx.fillText('HP ' + Math.ceil(p.hp) + '/' + p.maxHp, 22, 43);
    const denom = 1.2 * Math.pow(0.85, s.up.dashCd);
    const dr = p.dashCd > 0 ? 1 - p.dashCd / denom : 1;
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(16, 52, 120, 6);
    ctx.fillStyle = dr >= 1 ? '#7df9ff' : '#3450a0';
    ctx.fillRect(16, 52, 120 * Math.min(1, Math.max(0, dr)), 6);
    ctx.fillStyle = '#8b93b8';
    ctx.fillText(dr >= 1 ? 'DASH READY' : 'DASH', 142, 60);
    ctx.textAlign = 'right';
    ctx.font = '14px monospace';
    ctx.fillStyle = '#eaf0ff';
    ctx.fillText('WAVE ' + s.wave + '/15', W - 16, 26);
    ctx.fillStyle = '#ffd60a';
    ctx.fillText(s.credits + ' CR', W - 16, 46);
    ctx.fillStyle = '#7df9ff';
    ctx.fillText('SCORE ' + s.score, W - 16, 66);
    if (s.phase === 'playing' && s.budget > 0) {
      ctx.fillStyle = '#8b93b8';
      ctx.font = '11px monospace';
      ctx.fillText('hostiles inbound: ' + s.budget, W - 16, 86);
    }
    ctx.textAlign = 'left';
  }
  function drawUpgrade(s) {
    ctx.fillStyle = 'rgba(3,5,15,0.78)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.font = '22px monospace';
    ctx.fillStyle = '#7df9ff';
    glow('#7df9ff', 16);
    ctx.fillText('WAVE ' + s.wave + ' CLEARED', W / 2, 120);
    noGlow();
    ctx.font = '13px monospace';
    ctx.fillStyle = '#8b93b8';
    ctx.fillText('choose an upgrade - [1] [2] [3] or click', W / 2, 148);
    cards = [];
    const cw = 240, ch = 190, gap = 30;
    const x0 = (W - (cw * 3 + gap * 2)) / 2;
    s.offers.forEach((u, i) => {
      const x = x0 + i * (cw + gap);
      cards.push({ x, y: 190, w: cw, h: ch });
      const hover = mouse.x >= x && mouse.x <= x + cw && mouse.y >= 190 && mouse.y <= 190 + ch;
      ctx.fillStyle = 'rgba(20,30,60,0.35)';
      ctx.fillRect(x, 190, cw, ch);
      ctx.strokeStyle = hover ? '#7df9ff' : '#2b3a6b';
      ctx.lineWidth = hover ? 2 : 1;
      glow(hover ? '#7df9ff' : 'transparent', hover ? 12 : 0);
      ctx.strokeRect(x, 190, cw, ch);
      noGlow();
      ctx.fillStyle = '#eaf0ff';
      ctx.font = '16px monospace';
      ctx.fillText('[' + (i + 1) + '] ' + u.name, x + cw / 2, 236);
      ctx.font = '12px monospace';
      ctx.fillStyle = '#8b93b8';
      ctx.fillText(u.desc, x + cw / 2, 268);
      for (let k = 0; k < u.max; k++) {
        ctx.fillStyle = k < s.up[u.id] ? '#7df9ff' : 'rgba(255,255,255,0.12)';
        ctx.fillRect(x + cw / 2 - u.max * 9 + k * 18 + 4, 300, 12, 8);
      }
    });
    rerollRect = { x: W / 2 - 150, y: 420, w: 300, h: 42 };
    const can = s.credits >= s.rerollCost;
    ctx.strokeStyle = can ? '#ffd60a' : '#444a66';
    ctx.lineWidth = 1;
    ctx.strokeRect(rerollRect.x, rerollRect.y, rerollRect.w, rerollRect.h);
    ctx.fillStyle = can ? '#ffd60a' : '#5a6080';
    ctx.font = '14px monospace';
    ctx.fillText('[E] REROLL  -' + s.rerollCost + ' CR', W / 2, 447);
    ctx.fillStyle = '#8b93b8';
    ctx.font = '11px monospace';
    ctx.fillText('[R] restart run', W / 2, 520);
    ctx.textAlign = 'left';
  }
  function drawEnd(s) {
    const win = s.phase === 'win';
    ctx.fillStyle = 'rgba(3,5,15,0.7)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    glow(win ? '#3ddc84' : '#ff4d6d', 24);
    ctx.font = '40px monospace';
    ctx.fillStyle = win ? '#3ddc84' : '#ff4d6d';
    ctx.fillText(win ? 'RIFT CLEARED' : 'YOU DIED', W / 2, 250);
    noGlow();
    ctx.font = '16px monospace';
    ctx.fillStyle = '#eaf0ff';
    ctx.fillText('score ' + s.score + '   wave ' + s.wave + '   ' + s.credits + ' CR', W / 2, 300);
    ctx.fillStyle = '#8b93b8';
    ctx.font = '13px monospace';
    ctx.fillText('press [R] to restart', W / 2, 340);
    ctx.textAlign = 'left';
  }
})();