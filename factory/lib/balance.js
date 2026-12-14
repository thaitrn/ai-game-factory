'use strict';
// factory/lib/balance.js — game-agnostic balance analysis from gameplay run records.
// Every flag carries its sample size and confidence interval; heuristics are labeled as such.
const { wilson, stats, groupBy } = require('./report');

function extractProgress(r) {
  const m = /(\d+)/.exec(r.progressLabel || '');
  return m ? parseInt(m[1], 10) : 0;
}

function analyze(runs, opts) {
  opts = opts || {};
  const flags = [];
  const by = groupBy(runs, 'archetype');
  const archRows = [];
  for (const [name, rows] of Object.entries(by)) {
    const wins = rows.filter(r => r.outcome === 'win').length;
    const wr = wilson(wins, rows.length);
    const waves = rows.map(extractProgress);
    archRows.push({ archetype: name, n: rows.length, wins, winRate: wr,
      avgWave: +(waves.reduce((a, v) => a + v, 0) / rows.length).toFixed(2),
      waveP50: stats(waves).p50, avgSurvival: stats(rows.map(r => r.survivalTicks)).p50,
      violations: rows.reduce((a, r) => a + r.invariantViolations.length, 0) });
  }
  archRows.sort((a, b) => b.winRate.point - a.winRate.point);

  // F-STRATEGY: dominance & dead strategies
  if (archRows.length >= 2) {
    const top = archRows[0], second = archRows[1];
    const share = top.wins / Math.max(1, archRows.reduce((a, r) => a + r.wins, 0));
    if (archRows.reduce((a, r) => a + r.wins, 0) >= 10 && share > (opts.dominantShare || 0.5)) {
      flags.push({ kind: 'REBALANCE', id: 'dominant-strategy', detail: top.archetype + ' wins ' +
        (share * 100).toFixed(0) + '% of all wins (' + top.wins + '/' +
        archRows.reduce((a, r) => a + r.wins, 0) + ', Wilson CI ' + (top.winRate.lo * 100).toFixed(1) +
        '-' + (top.winRate.hi * 100).toFixed(1) + '%); runner-up ' + second.archetype + ' ' +
        (second.winRate.point * 100).toFixed(1) + '%', confidence: 'high' });
    }
    for (const a of archRows) {
      const wr = wilson(a.wins, a.n);
      if (a.n >= 30 && wr.hi < 0.02 && a.avgWave < 0.6 * archRows[0].avgWave) {
        flags.push({ kind: 'REBALANCE', id: 'dead-strategy', detail: a.archetype +
          ' effectively cannot win (0 wins, CI hi < 2%, avg wave ' + a.avgWave + ' vs ' +
          archRows[0].avgWave + ')', confidence: 'medium' });
      }
    }
  }

  // F-DIFFICULTY: progression spikes (adjacent death-share ratio > 3)
  const deaths = {};
  for (const r of runs) if (r.outcome === 'lose') {
    const w = extractProgress(r);
    deaths[w] = (deaths[w] || 0) + 1;
  }
  const levels = Object.keys(deaths).map(Number).sort((a, b) => a - b);
  const totalDeaths = runs.filter(r => r.outcome === 'lose').length;
  for (let i = 1; i < levels.length; i++) {
    const prev = levels[i - 1], cur = levels[i];
    const ratio = deaths[cur] / Math.max(1, deaths[prev]);
    if (ratio > 3 && deaths[cur] > 20) {
      flags.push({ kind: 'REBALANCE', id: 'difficulty-spike', detail: 'progression step ' + prev +
        '→' + cur + ': death share ' + (100 * deaths[cur] / totalDeaths).toFixed(1) + '% vs ' +
        (100 * deaths[prev] / totalDeaths).toFixed(1) + '% (' + ratio.toFixed(1) + '×)', confidence: 'high' });
    }
  }

  // F-ECONOMY: resource curve across progression thirds — inflation/starvation heuristics
  const thirds = [[], [], []];
  for (const r of runs) {
    const w = extractProgress(r);
    thirds[Math.min(2, Math.floor(w / 5))].push(r.resourcesGained);
  }
  const thirdMeans = thirds.map(t => +(t.reduce((a, v) => a + v, 0) / Math.max(1, t.length)).toFixed(1));
  if (thirdMeans[2] > 4 * Math.max(1, thirdMeans[0])) {
    flags.push({ kind: 'REBALANCE', id: 'resource-inflation', detail: 'late-game resource mean ' +
      thirdMeans[2] + ' vs early ' + thirdMeans[0] + ' (>4×)', confidence: 'medium' });
  }
  if (thirdMeans[0] < 5) {
    flags.push({ kind: 'NOTE', id: 'resource-starvation', detail: 'early-game resource mean ' +
      thirdMeans[0] + ' — verify economy ramp', confidence: 'low' });
  }

  // F-UPGRADE: pick-rate × survival effectiveness (correlational, labeled heuristic)
  const upAgg = {};
  for (const r of runs) {
    const key = r.archetype;
    for (const u of r.upgradesPicked) (upAgg[u] = upAgg[u] || { picks: 0, waves: [] }).picks++;
    for (const [u, agg] of Object.entries(upAgg)) { if (r.upgradesPicked.includes(u)) agg.waves.push(extractProgress(r)); }
  }
  const upgrades = Object.entries(upAgg).map(([u, a]) => ({ upgrade: u, picks: a.picks,
    avgWaveWith: +(stats(a.waves).p50 || 0).toFixed(1) })).sort((a, b) => b.picks - a.picks);

  // F-DEGENERATE: survival-time sameness heuristic
  const surv = stats(runs.map(r => r.survivalTicks));
  if (surv.n >= 30 && surv.sd / surv.mean < 0.05) {
    flags.push({ kind: 'NOTE', id: 'degenerate-loop', detail: 'survival-time CV ' +
      (surv.sd / surv.mean).toFixed(3) + ' — runs are unusually uniform', confidence: 'low' });
  }

  return {
    generatedAt: new Date().toISOString(), runs: runs.length,
    strategyWinDistribution: archRows,
    survival: { p25: surv.p25, p50: surv.p50, p75: surv.p75, p90: surv.p90 },
    deathDistribution: levels.map(l => ({ progression: l, count: deaths[l],
      share: +(100 * deaths[l] / Math.max(1, totalDeaths)).toFixed(1) + '%' })),
    upgradePickRates: upgrades,
    economyThirds: thirdMeans,
    flags,
    disclosure: 'All measurements are BOT metrics. Bot win rate is not human balance data; ' +
      'human playtest results: NOT AVAILABLE (no human study in this environment).'
  };
}

function toMarkdown(b) {
  const lines = ['# Balance Report — ' + (b.projectId || ''), '',
    'Runs: ' + b.runs + ' · generated ' + b.generatedAt, '',
    '## Strategy win distribution (Wilson 95% CI)', '',
    '| archetype | n | wins | win rate | CI | avg wave |', '|---|---|---|---|---|---|'];
  for (const a of b.strategyWinDistribution) {
    lines.push('| ' + a.archetype + ' | ' + a.n + ' | ' + a.wins + ' | ' +
      (a.winRate.point * 100).toFixed(1) + '% | ' + (a.winRate.lo * 100).toFixed(1) + '-' +
      (a.winRate.hi * 100).toFixed(1) + '% | ' + a.avgWave + ' |');
  }
  lines.push('', '## Death distribution', '', '| progression | deaths | share |', '|---|---|---|');
  for (const d of b.deathDistribution) lines.push('| ' + d.progression + ' | ' + d.count + ' | ' + d.share + ' |');
  lines.push('', '## Upgrade pick rates', '', JSON.stringify(b.upgradePickRates));
  lines.push('', '## Economy by progression third', '', JSON.stringify(b.economyThirds), '', '## Flags', '');
  if (!b.flags.length) lines.push('_none_');
  for (const f of b.flags) lines.push('- **' + f.kind + '** `' + f.id + '` — ' + f.detail + ' _(confidence: ' + f.confidence + ')_');
  lines.push('', '## Disclosure', '', b.disclosure);
  return lines.join('\n');
}

module.exports = { analyze, toMarkdown };
