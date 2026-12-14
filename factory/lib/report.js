'use strict';
// factory/lib/report.js — aggregation primitives shared by gameplay/balance/perf reports.
function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx), hi = Math.ceil(idx);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}
function stats(values) {
  if (!values.length) return { n: 0 };
  const sorted = [...values].sort((a, b) => a - b);
  const mean = values.reduce((a, v) => a + v, 0) / values.length;
  const sd = Math.sqrt(values.reduce((a, v) => a + (v - mean) * (v - mean), 0) / values.length);
  return { n: values.length, mean, sd, p25: percentile(sorted, .25), p50: percentile(sorted, .5),
    p75: percentile(sorted, .75), p90: percentile(sorted, .9), p95: percentile(sorted, .95), p99: percentile(sorted, .99),
    min: sorted[0], max: sorted[sorted.length - 1] };
}
// Wilson 95% score interval — honest uncertainty for small win counts.
function wilson(k, n) {
  if (n === 0) return { point: 0, lo: 0, hi: 1 };
  const z = 1.959963984540054, p = k / n;
  const d = 1 + z * z / n;
  const c = p + z * z / (2 * n), m = z * Math.sqrt((p * (1 - p) + z * z / (4 * n)) / n);
  return { point: p, lo: Math.max(0, (c - m) / d), hi: Math.min(1, (c + m) / d) };
}
function groupBy(rows, key) {
  const out = {};
  for (const r of rows) (out[r[key]] = out[r[key]] || []).push(r);
  return out;
}
function histogram(values, keyFn) {
  const out = {};
  for (const v of values) { const k = keyFn(v); out[k] = (out[k] || 0) + 1; }
  return out;
}
module.exports = { percentile, stats, wilson, groupBy, histogram };
