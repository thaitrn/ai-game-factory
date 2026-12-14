// Neon Rift — production core. Classic scripts, one namespace (NR), no ES modules:
// the same files load in the browser (script tags) and in Node (tests/tools via vm).
// 01_util.js — namespace, seeded RNG with saveable state, math, hashing.
'use strict';
(function (G) {
  var NR = G.NR = G.NR || {};

  NR.TICK = 1 / 60;
  NR.WIDTH = 960;
  NR.HEIGHT = 600;

  NR.clamp = function (v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); };

  // Deterministic PRNG (mulberry32) with externally readable/saveable state.
  NR.makeRng = function (seed) {
    var r = { a: seed >>> 0 };
    r.next = function () {
      var a = r.a;
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      r.a = ((t ^ (t >>> 14)) >>> 0);
      return r.a / 4294967296;
    };
    r.range = function (lo, hi) { return lo + r.next() * (hi - lo); };
    r.int = function (lo, hi) { return lo + Math.floor(r.next() * (hi - lo + 1)); };
    r.shuffle = function (arr) {
      for (var i = arr.length - 1; i > 0; i--) {
        var j = Math.floor(r.next() * (i + 1));
        var tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
      }
      return arr;
    };
    return r;
  };

  function hashStr(s) {
    var h = 5381;
    for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return (h >>> 0).toString(16) + '-' + s.length.toString(16);
  }
  NR.hashStr = hashStr;

  function numTag(v) {
    if (isFinite(v)) return Math.round(v * 1000) / 1000;
    return 'NONFINITE:' + String(v);
  }
  NR.numTag = numTag;

  // Stable state hash: rounds all numbers to 1e-3, flags non-finite values.
  NR.hashGame = function (game) {
    var s = game;
    var view = {
      tick: s.tick, phase: s.phase, prevPhase: s.prevPhase, wave: s.wave,
      budget: s.budget, spawnT: numTag(s.spawnT), credits: s.credits, score: s.score,
      kills: s.kills, pity: s.pity, rerollsThisOffer: s.rerollsThisOffer,
      timeSinceDamage: numTag(s.timeSinceDamage), eid: s.eid, rngA: s.rng.a,
      up: s.up, offers: s.offers, hints: s.hints,
      player: s.player, enemies: s.enemies, bullets: s.bullets,
      orbs: s.orbs, telegraphs: s.telegraphs
    };
    return hashStr(JSON.stringify(view, function (k, v) {
      return typeof v === 'number' ? numTag(v) : v;
    }));
  };

  // JSON.parse hardened against __proto__ / constructor / prototype keys.
  NR.safeJsonParse = function (text) {
    return JSON.parse(text, function (k, v) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') return undefined;
      return v;
    });
  };

  // Deep walk collecting any non-finite number, for fuzz tests.
  NR.findNonFinite = function (obj, path, out) {
    path = path || 'root'; out = out || [];
    if (typeof obj === 'number') {
      if (!isFinite(obj)) out.push(path + '=' + obj);
      return out;
    }
    if (obj && typeof obj === 'object') {
      for (var k in obj) {
        if (Object.prototype.hasOwnProperty.call(obj, k)) NR.findNonFinite(obj[k], path + '.' + k, out);
      }
    }
    return out;
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
