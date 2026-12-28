import test from 'node:test';
import assert from 'node:assert/strict';
import { WET, WET_GLSL, lowPlaces, rippleSlopes, mirrorDiscs, pickDiscs } from '../actors/wet-ground.js';

test('water stands in part of the road, and the map tiles', () => {
  const n = 512, h = lowPlaces(n);
  const share = h.reduce((s, v) => s + (v > WET.level), 0) / h.length;
  assert.ok(share > 0.25 && share < 0.6, `share ${share}`);
  let seam = 0, inside = 0;
  for (let y = 0; y < n; y++) { seam += Math.abs(h[y * n] - h[y * n + n - 1]); inside += Math.abs(h[y * n + 100] - h[y * n + 99]); }
  assert.ok(seam < 2 * inside);
});
test('ripple slopes have unit length on average and no drift', () => {
  const s = rippleSlopes(64), mean = s.reduce((a, v) => a + v, 0) / s.length, rms = Math.sqrt(s.reduce((a, v) => a + v * v, 0) / (s.length / 2));
  assert.ok(Math.abs(mean) < 0.01); assert.ok(rms > 0.8 && rms < 1.25, `rms ${rms}`);
});
test('over the zebra the road mirrors the warm sign and the cool tubes, and sources fade in', () => {
  const list = mirrorDiscs([]), top = pickDiscs(list, [14.7, 7.5, 31.2], [0.08, -1, 0]);
  assert.ok(top.length <= WET.discs);
  assert.ok(top.some((d) => d.p[1] === 8 && d.e[0] > d.e[2])); assert.ok(top.some((d) => d.p[1] > 12 && d.e[2] > d.e[0]));
  assert.ok(top.every((d) => d.k > 0 && d.k <= 1));
  assert.ok(!/undefined|NaN/.test(WET_GLSL));
});
