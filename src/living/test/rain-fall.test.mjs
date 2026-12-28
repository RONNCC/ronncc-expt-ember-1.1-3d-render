import test from 'node:test';
import assert from 'node:assert/strict';
import { glowRods, gustAt, windDrift } from '../actors/rain-fall.js';

const red = [9, 1, 1], teal = [2, 8, 6], warm = [10, 7, 3];
const box = (lo, hi, e) => ({ p: lo.map((v, i) => (v + hi[i]) / 2), n: [0, 0, -1], e, lo, hi });
test('the clumps of one upright sign become one rod with all their light', () => {
  const rods = glowRods([3, 5, 7].map((y) => box([4, y, 20], [5, y + 2, 20], red)).concat([box([4, 5, 26], [5, 7, 26], red), box([4.2, 5, 20], [5, 7, 20], teal)]));
  assert.equal(rods.length, 3);
  const long = rods.find((r) => r[4] - r[1] > 3);
  assert.deepEqual(long.slice(0, 6), [4.5, 3.5, 20, 4.5, 8.5, 20]);
  assert.ok(long[6] > 3 * red[0] && Math.abs(long[6] / long[7] - 9) < 0.05, 'neon shines more than its mean colour says, in the same colour');
});
test('lit windows do not run together and glow less than a street lamp', () => {
  const rods = glowRods([...[0, 2, 4].map((x) => box([x, 4, 20], [x + 2, 6, 20], warm)), { p: [0, 5, 27], n: [0, -1, 0], e: warm }]);
  assert.equal(rods.length, 4);
  assert.ok(rods[3][6] > 0.6 * rods[0][6]);
});
test('rain comes in thick and thin places that move slowly', () => {
  let lo = 1, hi = 0, jump = 0;
  for (let x = -40; x < 40; x += 3) for (let z = 0; z < 60; z += 3) for (let t = 0; t < 20; t += 4) {
    const g = gustAt(x, z, t); lo = Math.min(lo, g); hi = Math.max(hi, g); jump = Math.max(jump, Math.abs(gustAt(x, z, t + 1 / 30) - g));
  }
  assert.ok(lo >= 0 && lo < 0.05 && hi <= 1 && hi > 0.95 && jump < 0.02, `${lo} ${hi} ${jump}`);
  assert.deepEqual(windDrift([], 10), [12, 4]);
});
