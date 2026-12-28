import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { POOL, PUDDLE_GLSL } from '../district/wet-streaks.js';
import { rippleSlopes } from '../actors/wet-ground-walk.js';
import { WET, WET_GLSL, LAYER2, lowPlaces, waveFrame, mirrorDiscs, pickDiscs } from '../actors/wet-ground.js';

test('water stands in part of the road, and the map tiles', () => {
  const n = 512, h = lowPlaces(n);
  const share = h.reduce((s, v) => s + (v > WET.level), 0) / h.length;
  assert.ok(share > 0.25 && share < 0.6, `share ${share}`);
  let seam = 0, inside = 0;
  for (let y = 0; y < n; y++) { seam += Math.abs(h[y * n] - h[y * n + n - 1]); inside += Math.abs(h[y * n + 100] - h[y * n + 99]); }
  assert.ok(seam < 2 * inside);
});
test('puddles on foot: the shader text is whole, and the lanes\' wheel tracks are where the cars run', () => {
  assert.ok(!/undefined|NaN/.test(PUDDLE_GLSL)); assert.ok(POOL.level > 0.08 && POOL.level < 0.16);
  for (const lane of [27.5, 30.5, 33.5, 36.5]) for (const s of [-0.75, 0.75]) assert.ok(Math.abs(((lane + s - 26.75) / 1.5) % 1) < 1e-9);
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
test('open shops on the visible side of the street are mirrored in their own colour, as bars along the wall', () => {
  const shop = (x, z, nz, e) => ({ p: [x, 1.5, z], n: [0, 0, nz], r: 0.9, t: [0.6, 0], e });
  const root = { traverse: (f) => f({ userData: { panels: [shop(9, 22, 1, [3, 5, 4]), shop(13, 22, -1, [4, 1, 0])] } }) };
  const list = mirrorDiscs([], root), top = pickDiscs(list, [12, 1.7, 34], [0, 0, -1]);
  assert.ok(list.every((d) => d.t.length === 2));
  assert.ok(top.some((d) => d.p[0] === 9 && d.t[0] > 0)); assert.ok(!top.some((d) => d.p[0] === 13), 'faces away');
});
test('the Python copy has the same constants', () => {
  const py = readFileSync(new URL('../../../sandbox/living/wet_ground.py', import.meta.url), 'utf8');
  const nums = (k) => py.match(new RegExp(`"${k}": \\(?([-0-9., ]+)`))[1].split(',').filter((v) => v.trim()).map(Number);
  for (const k of ['tile', 'level', 'edge', 'paint', 'patch', 'drain', 'bare', 'still', 'fine', 'discs']) assert.deepEqual(nums(k), [WET[k]].flat(), k);
  assert.ok(py.includes(`LAYER2 = ${LAYER2.join(', ')}`));
});
test('the wave picture depends on the time alone', () => {
  assert.equal(waveFrame(0), 0); assert.equal(waveFrame(2), 0); assert.equal(waveFrame(290 / 30), 50); assert.equal(waveFrame(-1 / 30), 59);
});
