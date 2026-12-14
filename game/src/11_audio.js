// 11_audio.js — procedural WebAudio SFX: voice cap, distance attenuation, ducking. No assets.
'use strict';
(function (G) {
  var NR = G.NR = G.NR || {};

  NR.Audio = {
    make: function () {
      var ctx = null, master = null, duck = null, noiseBuf = null;
      var voiceStamps = [], MAX_VOICES = 24, duckUntil = 0;
      var volume = 0.8, enabled = true;

      // Rolling 1 s window instead of a decrement counter — immune to background-tab timer
      // throttling (QA C-6).
      function voices() {
        var nowMs = Date.now();
        while (voiceStamps.length && nowMs - voiceStamps[0] > 1000) voiceStamps.shift();
        return voiceStamps.length;
      }
      function stampVoice() { voiceStamps.push(Date.now()); }

      function ensure() {
        if (ctx) return true;
        try {
          var AC = G.AudioContext || G.webkitAudioContext;
          if (!AC) return false;
          ctx = new AC();
          duck = ctx.createGain();
          master = ctx.createGain();
          master.gain.value = volume;
          duck.connect(master);
          master.connect(ctx.destination);
          var len = ctx.sampleRate * 1;
          noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
          var data = noiseBuf.getChannelData(0);
          for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
          return true;
        } catch (e) {
          ctx = null;
          return false;
        }
      }

      function resume() {
        if (ensure() && ctx.state === 'suspended') { try { ctx.resume(); } catch (e) {} }
      }

      function now() { return ctx ? ctx.currentTime : 0; }

      // Attenuate by distance to the listener (lite occlusion) + duck if an explosion is active.
      function outGain(base, dist) {
        var g = ctx.createGain();
        var att = 1;
        if (typeof dist === 'number') att = NR.clamp(1 - dist / 700, 0.15, 1);
        var v = base * att;
        if (now() < duckUntil) v *= 0.4;
        g.gain.value = v;
        g.connect(duck);
        return g;
      }

      function osc(type, f0, f1, dur, base, dist, delay) {
        if (!ensure() || !enabled) return;
        if (voices() >= MAX_VOICES && base < 0.2) return; // prioritization: drop quiet sounds first
        try {
          var t = now() + (delay || 0);
          var o = ctx.createOscillator();
          var g = outGain(base, dist);
          o.type = type;
          o.frequency.setValueAtTime(f0, t);
          if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
          g.gain.setValueAtTime(g.gain.value, t);
          g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
          o.connect(g);
          o.start(t);
          o.stop(t + dur + 0.02);
          stampVoice();
        } catch (e) {}
      }

      function noise(dur, base, dist, filterFreq, sweepTo) {
        if (!ensure() || !enabled) return;
        if (voices() >= MAX_VOICES && base < 0.2) return;
        try {
          var t = now();
          var src = ctx.createBufferSource();
          src.buffer = noiseBuf;
          var g = outGain(base, dist);
          g.gain.setValueAtTime(g.gain.value, t);
          g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
          var f = ctx.createBiquadFilter();
          f.type = 'lowpass';
          f.frequency.setValueAtTime(filterFreq, t);
          if (sweepTo) f.frequency.exponentialRampToValueAtTime(Math.max(40, sweepTo), t + dur);
          src.connect(f); f.connect(g);
          src.start(t);
          src.stop(t + dur + 0.02);
          stampVoice();
        } catch (e) {}
      }

      function play(ev, listener) {
        var dist;
        if (listener && typeof ev.x === 'number') {
          dist = Math.hypot(ev.x - listener.x, ev.y - listener.y);
        }
        switch (ev.t) {
          case 'shoot': osc('square', 620, 180, 0.06, 0.10, dist); break;
          case 'hit': noise(0.04, 0.12, dist, 1600); break;
          case 'kill': noise(0.25, 0.30, dist, 3000, 200); osc('sine', 180, 50, 0.30, 0.22, dist);
            duckUntil = now() + 0.25; break; // duck other sfx through the explosion
          case 'orb': osc('sine', 520, 780, 0.09, 0.14, dist); break;
          case 'hurt': osc('sawtooth', 170, 90, 0.18, 0.28, dist); duckUntil = now() + 0.15; break;
          case 'dash': noise(0.14, 0.10, dist, 2400); break;
          case 'upgrade': osc('sine', 440, 440, 0.30, 0.16); osc('sine', 554, 554, 0.30, 0.16, null, 0.06);
            osc('sine', 659, 659, 0.34, 0.16, null, 0.12); break;
          case 'reroll': noise(0.05, 0.12, null, 3200); break;
          case 'wave': osc('sine', 392, 392, 0.14, 0.15); osc('sine', 523, 523, 0.20, 0.15, null, 0.12); break;
          case 'win': [523, 659, 784, 1046].forEach(function (f, i) { osc('sine', f, f, 0.32, 0.18, null, i * 0.13); }); break;
          case 'lose': [330, 262, 196].forEach(function (f, i) { osc('sawtooth', f, f * 0.97, 0.30, 0.16, null, i * 0.18); }); break;
        }
      }

      return {
        play: play,
        resume: resume,
        setVolume: function (v) { volume = NR.clamp(v, 0, 1); if (master) { try { master.gain.value = volume; } catch (e) {} } },
        setEnabled: function (on) { enabled = on; },
        isEnabled: function () { return enabled; },
        stats: function () { return { voices: voices(), ctx: !!ctx }; }
      };
    }
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
