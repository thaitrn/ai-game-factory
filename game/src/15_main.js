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

    // QA hooks: ?seed=N pins the rng, ?wave=N jumps ahead, ?debug=1 shows fps, ?mute=1.
    var q = new URLSearchParams(location.search);
    var seed = q.get('seed') ? (parseInt(q.get('seed'), 10) >>> 0) : (Math.random() * 4294967295) >>> 0;
    var startWave = q.get('wave') ? parseInt(q.get('wave'), 10) : 1;
    var debug = q.get('debug') === '1';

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
    }

    var last = performance.now();
    var acc = 0;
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
          game.update(input.snapshot());
          dispatchEvents();
          acc -= NR.TICK;
          steps++;
        }
        if (steps === 5) acc = 0; // spiral of death guard
        input.endTick();
      }
      if (game) renderer.draw(game.state, dt, meta.settings);
      hud.sync(game ? game.state : { phase: 'menu', player: { hp: 0, maxHp: 1 }, wave: 1, credits: 0, score: 0, offers: [], time: 0, kills: 0, hints: {} }, started);
      if (debug && dbg) {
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
