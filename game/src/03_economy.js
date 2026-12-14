// 03_economy.js — upgrade offers, rarity rolls, pity timer, reroll sink.
'use strict';
(function (G) {
  var NR = G.NR = G.NR || {};
  var C = NR.CONFIG.economy;

  // Rarity roll: 5% epic, 25% rare, 70% common (variable-ratio reward).
  function rollRarity(rng) {
    var r = rng.next();
    if (r < 0.05) return 'epic';
    if (r < 0.30) return 'rare';
    return 'common';
  }

  function makeOffers(game) {
    var s = game;
    var pool = [];
    for (var i = 0; i < NR.UPGRADES.length; i++) {
      var u = NR.UPGRADES[i];
      if (s.up[u.id] < u.max) pool.push(u);
    }
    if (pool.length === 0) return [];
    s.rng.shuffle(pool);
    var offers = [];
    var n = Math.min(3, pool.length);
    for (var k = 0; k < n; k++) {
      var up = pool[k];
      // Pity timer: after C.pityOffers offers taken without an epic, slot 0 is a guaranteed
      // epic and the pity cycle resets the moment that epic is PRESENTED (declining it or
      // rerolling starts a fresh cycle). This keeps pity bounded to [0, C.pityOffers].
      var rarity;
      if (k === 0 && s.pity >= C.pityOffers) { rarity = 'epic'; s.pity = 0; }
      else rarity = rollRarity(s.rng);
      var levels = Math.min(NR.RARITY[rarity].levels, up.max - s.up[up.id]);
      if (levels <= 0) { levels = 1; }
      offers.push({ id: up.id, name: up.name, desc: up.desc, rarity: rarity, levels: levels });
    }
    return offers;
  }

  function applyOffer(s, offer) {
    var upDef = null;
    for (var i = 0; i < NR.UPGRADES.length; i++) if (NR.UPGRADES[i].id === offer.id) upDef = NR.UPGRADES[i];
    if (!upDef) return false;
    var applied = 0;
    for (var l = 0; l < offer.levels; l++) {
      if (s.up[offer.id] < upDef.max) {
        s.up[offer.id]++;
        applied++;
        if (offer.id === 'maxHp') {
          s.player.maxHp += 20;
          s.player.hp = Math.min(s.player.maxHp, s.player.hp + 20);
        }
      }
    }
    if (offer.rarity === 'epic') s.pity = 0; else s.pity++;
    return applied > 0;
  }

  function choose(game, index) {
    var s = game;
    if (s.phase !== 'upgrade') return false;
    var offer = s.offers[index];
    if (!offer) return false; // out-of-range picks are ignored, never crash
    applyOffer(s, offer);
    s.hints.upgrade = true;
    s.offers = [];
    s.rerollsThisOffer = 0;
    s.events.push({ t: 'upgrade', id: offer.id, rarity: offer.rarity });
    NR.Waves.advance(s);
    return true;
  }

  function reroll(game) {
    var s = game;
    if (s.phase !== 'upgrade') return false;
    var cost = C.rerollBase + C.rerollStep * s.rerollsThisOffer;
    if (s.credits < cost) return false; // economy sink cannot push credits negative
    s.credits -= cost;
    s.rerollsThisOffer++;
    s.offers = makeOffers(s);
    s.events.push({ t: 'reroll', cost: cost });
    return true;
  }

  NR.Economy = { makeOffers: makeOffers, choose: choose, reroll: reroll, rollRarity: rollRarity, rerollCost: function (game) { return C.rerollBase + C.rerollStep * game.rerollsThisOffer; } };
})(typeof globalThis !== 'undefined' ? globalThis : window);
