// 14_hud.js — DOM overlays: menu, HUD bar, upgrade panel, pause/gameover/win screens, hint toasts.
'use strict';
(function (G) {
  var NR = G.NR = G.NR || {};

  function el(id) { return document.getElementById(id); }
  function show(node, on) { node.classList.toggle('hidden', !on); }

  NR.Hud = {
    make: function (root, cb) {
      root.innerHTML =
        '<div id="topbar">' +
          '<div id="hpwrap"><div id="hpbar"></div><span id="hptext"></span></div>' +
          '<div id="wavebox">WAVE 1</div>' +
          '<div id="statbox"><span id="credits"></span> · <span id="score"></span> · <span id="best"></span></div>' +
        '</div>' +
        '<div id="wavebanner" class="hidden"></div>' +
        '<div id="toast" class="hidden"></div>' +
        '<div id="menu" class="panelwrap"><div class="panel">' +
          '<h1>NEON RIFT</h1>' +
          '<p class="sub">Survive 15 waves. Spend credits. Stack upgrades. Do not stop moving.</p>' +
          '<button id="btnPlay" class="primary">PLAY</button>' +
          '<div class="controls">' +
            '<span>WASD — move</span><span>Mouse — aim</span><span>Hold LMB — fire</span>' +
            '<span>Space — dash (i-frames)</span><span>P / Esc — pause</span><span>1/2/3 — pick upgrade, E — reroll</span>' +
          '</div>' +
          '<p id="menuBest" class="sub"></p>' +
        '</div></div>' +
        '<div id="upgradePanel" class="panelwrap hidden"><div class="panel">' +
          '<h2>WAVE CLEARED — CHOOSE ONE</h2><p class="sub" id="pityline"></p>' +
          '<div id="offers"></div>' +
          '<button id="btnReroll"></button>' +
        '</div></div>' +
        '<div id="pausePanel" class="panelwrap hidden"><div class="panel">' +
          '<h2>PAUSED</h2>' +
          '<button id="btnResume" class="primary">RESUME</button>' +
          '<button id="btnRestart">RESTART</button>' +
          '<button id="btnSound">SOUND: ON</button>' +
        '</div></div>' +
        '<div id="endPanel" class="panelwrap hidden"><div class="panel">' +
          '<h2 id="endTitle"></h2>' +
          '<p id="endStats" class="sub"></p>' +
          '<button id="btnAgain" class="primary">PLAY AGAIN</button>' +
        '</div></div>' +
        '<div id="errOverlay" class="panelwrap hidden"><div class="panel">' +
          '<h2>ERROR</h2><p id="errMsg" class="sub"></p></div></div>';

      var nodes = {
        topbar: el('topbar'), hpbar: el('hpbar'), hptext: el('hptext'), wavebox: el('wavebox'),
        credits: el('credits'), score: el('score'), best: el('best'),
        menu: el('menu'), menuBest: el('menuBest'), btnPlay: el('btnPlay'),
        upgradePanel: el('upgradePanel'), offers: el('offers'), pityline: el('pityline'),
        btnReroll: el('btnReroll'), pausePanel: el('pausePanel'), btnResume: el('btnResume'),
        btnRestart: el('btnRestart'), btnSound: el('btnSound'), endPanel: el('endPanel'),
        endTitle: el('endTitle'), endStats: el('endStats'), btnAgain: el('btnAgain'),
        banner: el('wavebanner'), toast: el('toast'), err: el('errOverlay'), errMsg: el('errMsg')
      };

      var bannerUntil = 0;
      var lastOffersKey = '';

      nodes.btnPlay.addEventListener('click', cb.onStart);
      nodes.btnAgain.addEventListener('click', cb.onRestart);
      nodes.btnRestart.addEventListener('click', cb.onRestart);
      nodes.btnResume.addEventListener('click', cb.onResume);
      nodes.btnSound.addEventListener('click', cb.onToggleSound);
      nodes.btnReroll.addEventListener('click', cb.onReroll);

      // ---- touch controls (iOS standard): on-screen DASH + PAUSE; aim/move sticks are
      // handled by the input layer. Visible on coarse pointers only.
      if (('ontouchstart' in window) || (window.matchMedia && window.matchMedia('(pointer: coarse)').matches)) {
        var dashBtn = document.createElement('button');
        dashBtn.id = 'mctlDash';
        dashBtn.textContent = 'DASH';
        var css = dashBtn.style;
        css.position = 'fixed'; css.right = '18px'; css.bottom = '26px';
        css.width = '76px'; css.height = '76px'; css.borderRadius = '50%';
        css.border = '2px solid rgba(64,196,255,0.65)';
        css.background = 'rgba(64,196,255,0.14)';
        css.color = '#bfeaff'; css.fontSize = '13px'; css.letterSpacing = '2px';
        css.fontFamily = 'inherit'; css.touchAction = 'none'; css.zIndex = 30;
        css.webkitTapHighlightColor = 'transparent';
        dashBtn.addEventListener('pointerdown', function (ev) { ev.preventDefault(); NR.Input.pressDash(); });
        var pauseBtn = document.createElement('button');
        pauseBtn.id = 'mctlPause';
        pauseBtn.textContent = '⏸';
        var pcs = pauseBtn.style;
        pcs.position = 'fixed'; pcs.top = '10px'; pcs.right = '12px';
        pcs.width = '42px'; pcs.height = '42px'; pcs.borderRadius = '10px';
        pcs.border = '1px solid rgba(160,190,255,0.4)';
        pcs.background = 'rgba(20,26,40,0.6)';
        pcs.color = '#cfe3f5'; pcs.fontSize = '16px'; pcs.fontFamily = 'inherit';
        pcs.touchAction = 'none'; pcs.zIndex = 30; pcs.webkitTapHighlightColor = 'transparent';
        pauseBtn.addEventListener('pointerdown', function (ev) { ev.preventDefault(); NR.Input.pressPause(); });
        document.body.appendChild(dashBtn);
        document.body.appendChild(pauseBtn);
      }

      function offerButton(of, i) {
        var b = document.createElement('button');
        b.className = 'offer';
        b.style.borderColor = NR.RARITY[of.rarity].color;
        // built from DOM nodes (no innerHTML) so state strings can never become markup (QA C-4)
        var key = document.createElement('span');
        key.className = 'key'; key.textContent = String(i + 1);
        var name = document.createElement('b');
        name.textContent = of.name + ' +' + of.levels;
        var rar = document.createElement('em');
        rar.style.color = NR.RARITY[of.rarity].color;
        rar.textContent = NR.RARITY[of.rarity].label;
        var desc = document.createElement('small');
        desc.textContent = of.desc;
        b.appendChild(key); b.appendChild(name); b.appendChild(rar); b.appendChild(desc);
        b.addEventListener('click', function () { cb.onPick(i); });
        return b;
      }

      function syncUpgrade(s) {
        var key = JSON.stringify(s.offers) + ':' + s.credits;
        if (key !== lastOffersKey) {
          lastOffersKey = key;
          nodes.offers.innerHTML = '';
          for (var i = 0; i < s.offers.length; i++) nodes.offers.appendChild(offerButton(s.offers[i], i));
          var cost = NR.Economy.rerollCost(s);
          nodes.btnReroll.textContent = 'REROLL (' + cost + ' CR) — E';
          nodes.btnReroll.disabled = s.credits < cost;
          nodes.pityline.textContent = s.pity >= NR.CONFIG.economy.pityOffers
            ? 'Pity timer charged: next set guarantees an EPIC.' : '';
        }
      }

      // Invisible tutorial: contextual one-liners, cleared by play itself.
      function toastFor(s) {
        if (!s.hints.fire) return 'Hold LEFT MOUSE to fire';
        if (!s.hints.dash) return 'SPACE to dash — brief invulnerability';
        if (!s.hints.orb) return 'Collect cyan orbs for credits';
        return null;
      }

      return {
        showError: function (msg) { nodes.errMsg.textContent = msg; show(nodes.err, true); },
        setBest: function (bestScore, bestWave) {
          nodes.menuBest.textContent = bestScore > 0
            ? 'Best: ' + bestScore + ' pts · wave ' + bestWave : '';
          nodes.best.textContent = bestScore > 0 ? 'best ' + bestScore : '';
        },
        setSoundLabel: function (on) { nodes.btnSound.textContent = 'SOUND: ' + (on ? 'ON' : 'OFF'); },
        banner: function (text) {
          nodes.banner.textContent = text;
          show(nodes.banner, true);
          bannerUntil = performance.now() + 1400;
        },
        sync: function (s, started) {
          show(nodes.menu, !started);
          show(nodes.topbar, started);
          show(nodes.pausePanel, s.phase === 'paused');
          show(nodes.upgradePanel, s.phase === 'upgrade');
          show(nodes.endPanel, s.phase === 'gameover' || s.phase === 'win');
          if (s.phase === 'upgrade') syncUpgrade(s);
          if (performance.now() > bannerUntil) show(nodes.banner, false);

          nodes.hpbar.style.width = (100 * s.player.hp / s.player.maxHp) + '%';
          nodes.hpbar.style.background = s.player.hp / s.player.maxHp < 0.3 ? '#ff5252' : '#4fc3f7';
          nodes.hptext.textContent = Math.ceil(s.player.hp) + '/' + s.player.maxHp;
          nodes.wavebox.textContent = 'WAVE ' + s.wave + '/' + NR.CONFIG.wave.win;
          nodes.credits.textContent = s.credits + ' CR';
          nodes.score.textContent = s.score + ' pts';

          if (s.phase === 'gameover' || s.phase === 'win') {
            nodes.endTitle.textContent = s.phase === 'win' ? 'RIFT CLEARED' : 'YOU DIED';
            nodes.endStats.textContent = 'Wave ' + s.wave + ' · ' + s.kills + ' kills · score ' +
              s.score + ' · ' + Math.round(s.time) + 's';
          }

          if (started && (s.phase === 'playing' || s.phase === 'paused')) {
            var tip = toastFor(s);
            if (tip) { nodes.toast.textContent = tip; show(nodes.toast, true); }
            else show(nodes.toast, false);
          } else {
            show(nodes.toast, false);
          }
        }
      };
    }
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
