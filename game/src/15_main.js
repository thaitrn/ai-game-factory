// 15_main.js — boot, fixed-timestep loop, event dispatch (audio + fx), save integration.
'use strict';
(function (G) {
  var NR = G.NR = G.NR || {};

  function boot() {
    var canvas = document.getElementById('game');
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = NR.WIDTH * dpr;
    canvas.height = NR.HEIGHT * dpr;
    var ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);

    // QA hooks: ?seed=N pins the rng, ?wave=N jumps ahead, ?debug=1 shows fps,
    // ?autoplay=1 lets a demo kiter drive movement/fire/picks (pause & reroll stay manual).
    var q = new URLSearchParams(location.search);
    var seed = q.get('seed') ? (parseInt(q.get('seed'), 10) >>> 0) : (Math.random() * 4294967295) >>> 0;
    var startWave = q.get('wave') ? NR.clamp(parseInt(q.get('wave'), 10) || 1, 1, NR.CONFIG.wave.win) : 1;
    var debug = q.get('debug') === '1';
    var autoplay = q.get('autoplay') === '1';

    var storage;
    try { storage = window.localStorage; } catch (e) { storage = null; }
    var save = NR.Save.make(storage || {
      getItem: function () { return null; },
      setItem: function () {}, removeItem: function () {}
    });
    var meta = save.load();

    var audio = NR.Audio.make();
    audio.setVolume(meta.settings.volume);
    if (q.get('mute') === '1') audio.setEnabled(false);

    var renderer = NR.Renderer.make(canvas);
    var input = NR.Input.attach(canvas);

    var game = null;
    var started = false;
    var hud = NR.Hud.make(document.getElementById('overlay'), {
      onStart: function () { startRun(seed, startWave); },
      onRestart: function () { startRun((Math.random() * 4294967295) >>> 0, 1); },
      onResume: function () { if (game) game.resume(); },
      onToggleSound: function () {
        audio.setEnabled(!audio.isEnabled());
        hud.setSoundLabel(audio.isEnabled());
        meta.settings.volume = audio.isEnabled() ? meta.settings.volume : 0;
      },
      onPick: function (i) {
        if (game && game.state.phase === 'upgrade') NR.Economy.choose(game.state, i);
      },
      onReroll: function () {
        if (game && game.state.phase === 'upgrade') NR.Economy.reroll(game.state);
      }
    });
    hud.setBest(meta.bestScore, meta.bestWave);
    hud.setSoundLabel(audio.isEnabled());

    function startRun(sd, wave) {
      audio.resume();
      if (game) { game.restart(sd, { wave: wave }); }
      else { game = NR.createGame(sd, { wave: wave }); }
      seed = sd;
      started = true;
      renderer.fx.parts.length = 0;
      hud.setBest(meta.bestScore, meta.bestWave);
    }

    function dispatchEvents() {
      var evs = game.drainEvents();
      for (var i = 0; i < evs.length; i++) {
        var ev = evs[i];
        audio.play(ev, { x: game.state.player.x, y: game.state.player.y });
        renderer.onEvent(ev, meta.settings);
        switch (ev.t) {
          case 'shoot': game.state.hints.fire = true; break;
          case 'dash': game.state.hints.dash = true; break;
          case 'wave': hud.banner('WAVE ' + ev.n); break;
          case 'waveClear': hud.banner('WAVE ' + ev.n + ' CLEARED'); break;
          case 'win': case 'lose':
            if (game.state.score > meta.bestScore) meta.bestScore = Math.round(game.state.score);
            if (game.state.wave > meta.bestWave) meta.bestWave = game.state.wave;
            save.save(meta);
            hud.setBest(meta.bestScore, meta.bestWave);
            break;
        }
      }
    }

    document.addEventListener('visibilitychange', function () {
      if (document.hidden && game) game.pause();
    });

    window.addEventListener('error', function (ev) {
      hud.showError((ev.message || 'unknown error') + ' @ ' + (ev.filename || '') + ':' + (ev.lineno || ''));
    });
    window.addEventListener('unhandledrejection', function (ev) {
      hud.showError('unhandled rejection: ' + (ev.reason && ev.reason.message || ev.reason));
    });

    // unlock audio on first interaction
    window.addEventListener('pointerdown', function () { audio.resume(); }, { once: true });
    window.addEventListener('keydown', function () { audio.resume(); }, { once: true });

    var fpsFrames = 0, fpsTime = 0, fpsShown = 0;
    var dbg = null;
    if (debug) {
      dbg = document.createElement('div');
      dbg.id = 'debug';
      document.body.appendChild(dbg);
      // QA-only handle (never present in normal play; ?debug=1 required)
      window.NR_DEBUG = {
        get game() { return game; },
        get started() { return started; },
        start: function () { startRun(seed, startWave); }
      };
    }

    var last = performance.now();
    var acc = 0;

    function nearest(s) {
      var best = null, bd = Infinity;
      for (var i = 0; i < s.enemies.length; i++) {
        var e = s.enemies[i];
        var d = (e.x - s.player.x) * (e.x - s.player.x) + (e.y - s.player.y) * (e.y - s.player.y);
        if (d < bd) { bd = d; best = e; }
      }
      return best;
    }
    function kiterInput(s) {
      // Same shape as the test-suite kiter: flee the nearest threat, blended toward arena
      // center, always firing at the nearest enemy.
      var inp = { fire: true };
      var e = nearest(s);
      var mx = 480 - s.player.x, my = 300 - s.player.y;
      if (!e) { inp.right = mx > 20; inp.left = mx < -20; inp.down = my > 20; inp.up = my < -20; return inp; }
      var dx = s.player.x - e.x, dy = s.player.y - e.y;
      var d = Math.hypot(dx, dy) || 1;
      var fx = (dx / d) * 0.7 + (mx / 480) * 0.3;
      var fy = (dy / d) * 0.7 + (my / 300) * 0.3;
      inp.right = fx > 0.15; inp.left = fx < -0.15;
      inp.down = fy > 0.15; inp.up = fy < -0.15;
      inp.ax = e.x - s.player.x; inp.ay = e.y - s.player.y; // aim contract: delta from player
      if (d < 120 && s.player.dashCd <= 0) inp.dash = true;
      return inp;
    }

    function frame(now) {
      var dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (debug) {
        fpsFrames++; fpsTime += dt;
        if (fpsTime >= 0.5) {
          fpsShown = Math.round(fpsFrames / fpsTime);
          fpsFrames = 0; fpsTime = 0;
        }
      }
      if (game && started && !document.hidden) {
        acc += dt;
        var steps = 0;
        while (acc >= NR.TICK && steps < 5) {
          input.beginTick();
          // touch auto-aim: nearest enemy feeds the input layer
          var _ne = null, _nd = Infinity;
          for (var ei = 0; ei < game.state.enemies.length; ei++) {
            var en = game.state.enemies[ei];
            var ed = (en.x - game.state.player.x) * (en.x - game.state.player.x) + (en.y - game.state.player.y) * (en.y - game.state.player.y);
            if (ed < _nd) { _nd = ed; _ne = en; }
          }
          NR.Input.setNearest(_ne ? { x: _ne.x, y: _ne.y } : null);
          var snap = input.snapshot(game.state.player.x, game.state.player.y); // aim = cursor − player
          if (autoplay) {
            // Demo bot: same kiter shape as tests/bots.js but dashes under 120 px, so
            // ?autoplay statistics intentionally differ slightly from sim statistics (QA C-9).
            var botInp = kiterInput(game.state);
            snap.up = botInp.up; snap.down = botInp.down;
            snap.left = botInp.left; snap.right = botInp.right;
            snap.ax = botInp.ax; snap.ay = botInp.ay;
            snap.fire = botInp.fire; snap.dash = botInp.dash;
            if (snap.pickUpgrade < 0 && game.state.phase === 'upgrade') snap.pickUpgrade = 0;
          }
          game.update(snap);
          dispatchEvents();
          acc -= NR.TICK;
          steps++;
        }
        if (steps === 5) acc = 0; // spiral of death guard
        input.endTick();
      }
      if (game) renderer.draw(game.state, dt, meta.settings);
      hud.sync(game ? game.state : { phase: 'menu', player: { hp: 0, maxHp: 1 }, wave: 1, credits: 0, score: 0, offers: [], time: 0, kills: 0, hints: {} }, started);
      if (debug && dbg && game) {
        dbg.textContent = 'fps ' + fpsShown + ' · enemies ' + game.state.enemies.length +
          ' · bullets ' + game.state.bullets.length + ' · particles ' + renderer.fx.parts.length +
          ' · seed ' + game.state.seed;
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(typeof globalThis !== 'undefined' ? globalThis : window);
