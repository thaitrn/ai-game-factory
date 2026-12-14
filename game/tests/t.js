'use strict';
// Tiny assertion helpers shared by all test files.
function ok(cond, msg) {
  if (!cond) throw new Error('ASSERT FAIL: ' + msg);
}
function eq(a, b, msg) {
  if (a !== b) throw new Error('ASSERT FAIL: ' + msg + ' (got ' + JSON.stringify(a) + ', want ' + JSON.stringify(b) + ')');
}
function approx(a, b, eps, msg) {
  if (Math.abs(a - b) > eps) throw new Error('ASSERT FAIL: ' + msg + ' (got ' + a + ', want ~' + b + ')');
}
module.exports = { ok, eq, approx };
