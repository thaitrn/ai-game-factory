// 02_config.js — every balance number lives here.
'use strict';
(function (G) {
  var NR = G.NR = G.NR || {};

  NR.CONFIG = {
    player: { r: 12, hp: 100, speed: 230 },
    fire: { cd: 0.22, cdPerLvl: 0.87, speed: 520, dmg: 12, dmgPerLvl: 0.25,
      magnetBase: 2.2, magnetPerLvl: 1.6, magnetRange: 280, magnetDot: 0.57 },
    dash: { dur: 0.18, speed: 700, cd: 1.2, cdPerLvl: 0.85 },
    damage: { iframes: 0.8, knockback: 18 },
    bullet: { r: 4, life: 1.0, foeR: 5, foeSpeed: 240, foeLife: 3.0 },
    wave: {
      win: 15, baseBudget: 5, budgetPerWave: 3.25,
      spawnInterval: 0.9, intervalPerWave: 0.03, minInterval: 0.45,
      burstChance: 0.4, maxAlive: 90,
      clearScore: 50, clearScorePerWave: 25, clearCredits: 10, clearCreditsPerWave: 2,
      healEveryWaves: 5, healAmount: 25, spawnProtect: 180, telegraph: 0.6
    },
    director: { steamrollTime: 18, steamrollHp: 0.7, steamrollMult: 1.25,
      hurtHp: 0.3, hurtMult: 0.8 },
    elite: { fromWave: 6, chance: 0.15, hpMult: 2.2, speedMult: 1.1, scoreMult: 3, creditMult: 3, rMult: 1.25 },
    enemies: {
      chaser:   { r: 11, hp: 18, speed: 120, dmg: 12, cost: 1, score: 10, credits: 3 },
      shooter:  { r: 12, hp: 26, speed: 88,  dmg: 10, cost: 2, score: 20, credits: 5 },
      splitter: { r: 16, hp: 42, speed: 70,  dmg: 16, cost: 3, score: 25, credits: 6 },
      mini:     { r: 8,  hp: 9,  speed: 140, dmg: 6,  cost: 0, score: 5,  credits: 1 }
    },
    orbs: { r: 5, magnetRange: 150, damp: 0.92 },
    economy: { rerollBase: 25, rerollStep: 10, pityOffers: 12 },
    enemyHpPerWave: 0.08,
    enemySpeedPerWave: 0.02
  };

  // Upgrade pool. levels gained depend on offer rarity (common 1 / rare 2 / epic 3).
  NR.UPGRADES = [
    { id: 'fireRate', name: 'FIRE RATE',  desc: '+12% fire rate',           max: 6 },
    { id: 'damage',   name: 'DAMAGE',     desc: '+25% bullet damage',       max: 6 },
    { id: 'speed',    name: 'MOVE SPEED', desc: '+10% move speed',          max: 5 },
    { id: 'maxHp',    name: 'MAX HP',     desc: '+20 max HP, heal 20',      max: 6 },
    { id: 'pierce',   name: 'PIERCE',     desc: 'bullets pierce +1 enemy',  max: 3 },
    { id: 'dashCd',   name: 'DASH CD',    desc: '-15% dash cooldown',       max: 4 },
    { id: 'magnet',   name: 'MAGNETISM',  desc: 'bullets curve to enemies', max: 3 },
    { id: 'greed',    name: 'GREED',      desc: '+25% credits from orbs',   max: 4 }
  ];

  NR.RARITY = {
    common: { label: 'COMMON', levels: 1, color: '#9fb4c8' },
    rare:   { label: 'RARE',   levels: 2, color: '#4fc3f7' },
    epic:   { label: 'EPIC',   levels: 3, color: '#ce93d8' }
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
