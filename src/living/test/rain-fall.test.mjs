import test from 'node:test';
import assert from 'node:assert/strict';
import { glowRods, gustAt, windDrift } from '../actors/rain-fall.js';

const red = [9, 1, 1], teal = [2, 8, 6];
test('the clumps of one upright sign become one rod with all their light', () => {
  const rods = glowRods([3, 5, 7, 9].map((y) => ({ p: [4, y, 20.1], e: red })).concat([{ p: [4, 7, 26], e: red }, { p: [4.2, 5, 20], e: teal }]));
  assert.equal(rods.length, 3);
  const long = rods.find((r) => r[4] - r[1] > 5);
  assert.deepEqual(long.slice(6), [36, 4, 4]);
  assert.deepEqual([long[1], long[4]], [2.5, 9.5]);
  assert.equal(long[0], 4);
});
test('a sign along the street becomes a level rod, and no rod runs on for a whole block', () => {
  const rods = glowRods(Array.from({ length: 12 }, (_, i) => ({ p: [i * 2, 4, 20], e: teal })));
  assert.ok(rods.length > 1 && rods.every((r) => r[3] - r[0] <= 11.01));
  assert.ok(Math.abs(rods.reduce((s, r) => s + r[7], 0) - 96) < 1e-9);
});
test('rain comes in thick and thin places that move slowly', () => {
  let lo = 1, hi = 0, jump = 0;
  for (let x = -40; x < 40; x += 3) for (let z = 0; z < 60; z += 3) for (let t = 0; t < 20; t += 4) {
    const g = gustAt(x, z, t); lo = Math.min(lo, g); hi = Math.max(hi, g); jump = Math.max(jump, Math.abs(gustAt(x, z, t + 1 / 30) - g));
  }
  assert.ok(lo >= 0 && lo < 0.05 && hi <= 1 && hi > 0.95 && jump < 0.02, `${lo} ${hi} ${jump}`);
  assert.deepEqual(windDrift([], 10), [12, 4]);
});
