// Keystone — canvas renderer (reads PROTO game state, never mutates it).
'use strict';
(function () {
  window.renderGame = function (ctx, game, W, H) {
    const s = game.state, TS = game.TS;
    ctx.fillStyle = '#0b0e14';
    ctx.fillRect(0, 0, W, H);
    for (let y = 0; y < s.tiles.length / (W / TS); y++) {
      for (let x = 0; x < W / TS; x++) {
        const t = s.get(x, y);
        if (t === 1) { ctx.fillStyle = '#39445e'; ctx.fillRect(x * TS, y * TS, TS, TS); ctx.fillStyle = '#2a3350'; ctx.fillRect(x * TS, y * TS, TS, 4); }
        else if (t === 2) {
          ctx.fillStyle = '#ff5252';
          ctx.beginPath();
          ctx.moveTo(x * TS, y * TS + TS); ctx.lineTo(x * TS + TS / 2, y * TS + 6); ctx.lineTo(x * TS + TS, y * TS + TS);
          ctx.closePath(); ctx.fill();
        }
      }
    }
    ctx.fillStyle = '#ffd54f';
    for (const k of s.keys) if (!k.got) ctx.fillRect(k.x - 6, k.y - 6, 12, 12);
    ctx.fillStyle = s.exit.open ? '#66ff8f' : '#44506b';
    ctx.fillRect(s.exit.x - 12, s.exit.y - 20, 24, 40);
    const p = s.player;
    ctx.fillStyle = p.sliding ? '#ffb74d' : '#4fc3f7';
    ctx.fillRect(p.x - p.w / 2, p.y - p.h / 2, p.w, p.h);
    ctx.fillStyle = '#0b0e14';
    ctx.fillRect(p.x + p.facing * 3 - 2, p.y - p.h / 2 + 5, 4, 4);
    ctx.fillStyle = '#cfe3f5';
    ctx.font = '13px monospace';
    ctx.fillText('LEVEL ' + (s.level + 1) + '/5  keys ' + s.keys.filter(k => k.got).length + '/3  ' + '♥'.repeat(s.lives) + '  deaths ' + s.deaths + '  t ' + s.time.toFixed(1), 12, 20);
    if (s.phase === 'gameover') { ctx.fillStyle = '#ff5252'; ctx.font = '26px monospace'; ctx.fillText('GAME OVER — R to retry', 360, 250); }
    if (s.phase === 'won') { ctx.fillStyle = '#66ff8f'; ctx.font = '28px monospace'; ctx.fillText('KEYSTONE CLEARED', 380, 260); }
  };
})();
