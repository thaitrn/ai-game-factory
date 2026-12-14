// 12_save.js — meta save/load (best score, settings). Storage injected so Node tests can stub it.
'use strict';
(function (G) {
  var NR = G.NR = G.NR || {};

  var KEY = 'neon-rift-save-v1';

  function defaults() {
    return {
      v: 1, bestScore: 0, bestWave: 0,
      settings: { volume: 0.8, shake: true }
    };
  }

  function validate(obj) {
    var d = defaults();
    if (!obj || typeof obj !== 'object' || obj.v !== 1) return d;
    var out = d;
    if (typeof obj.bestScore === 'number' && isFinite(obj.bestScore) && obj.bestScore >= 0) {
      out.bestScore = Math.floor(obj.bestScore);
    }
    if (typeof obj.bestWave === 'number' && isFinite(obj.bestWave) && obj.bestWave >= 0) {
      out.bestWave = Math.floor(obj.bestWave);
    }
    var s = obj.settings;
    if (s && typeof s === 'object') {
      if (typeof s.volume === 'number' && isFinite(s.volume)) {
        out.settings.volume = NR.clamp(s.volume, 0, 1);
      }
      if (typeof s.shake === 'boolean') out.settings.shake = s.shake;
    }
    return out;
  }

  function make(storage) {
    function load() {
      try {
        var raw = storage.getItem(KEY);
        if (!raw) return defaults();
        return validate(NR.safeJsonParse(raw));
      } catch (e) {
        return defaults();
      }
    }
    function save(data) {
      try {
        storage.setItem(KEY, JSON.stringify(validate(data)));
        return true;
      } catch (e) {
        return false;
      }
    }
    return { load: load, save: save };
  }

  NR.Save = { make: make, KEY: KEY, defaults: defaults, validate: validate };
})(typeof globalThis !== 'undefined' ? globalThis : window);
