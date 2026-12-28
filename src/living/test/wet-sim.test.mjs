import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SIM, ground, flood, moments, waves, half } from '../actors/wet-sim.js';

const n = SIM.px, rms = (a, k = 1, o = 0) => { let s = 0; for (let i = o; i < a.length; i += k) s += a[i] * a[i]; return Math.sqrt(s / (a.length / k)); };
const h = ground(0), e = flood(h), m = moments(e, h), depth = e.map((v, i) => v - h[i]);

test('water lies on the stones: never below them, some stand out, most of the rain is still there', () => {
  let out = 0, sum = 0;
  for (const d of depth) { assert.ok(d > 0); out += d < 1.5 * SIM.skin; sum += d; }
  assert.ok(out / depth.length > 0.1 && out / depth.length < 0.6, `out ${out / depth.length}`);
  assert.ok(sum / depth.length > 0.8 * SIM.rain && sum / depth.length < 2 * SIM.rain, `mean ${sum / depth.length}`);
});
test('water levels out what the stones do, and the tile has no seam', () => {
  assert.ok(rms(m, 4) < 0.7 * rms(moments(h, h), 4));
  let seam = 0, inside = 0;
  for (let y = 0; y < n; y++) { seam += Math.abs(e[y * n] - e[y * n + n - 1]); inside += Math.abs(e[y * n + 100] - e[y * n + 99]); }
  assert.ok(seam < 2 * inside);
});
test('paint is smoother than the stones; smaller copies keep the variance', () => {
  const p = ground(1);
  assert.ok(rms(moments(flood(p), p), 4) < 0.7 * rms(m, 4));
  const mean = (a) => { let s = 0; for (let i = 2; i < a.length; i += 4) s += a[i]; return s / (a.length / 4); };
  assert.ok(Math.abs(mean(m) - mean(half(half(m, n), n / 2))) < 1e-6);
});
test('the loop of waves is small, stays in its bytes and closes', () => {
  const w = waves(depth), step = (a, b) => rms(a.map((v, i) => v - b[i]));
  assert.equal(w.length, SIM.loop * SIM.fps);
  assert.ok(w.every((s) => s.every((v) => Math.abs(v) < 0.25)));
  assert.ok(step(w[0], w[w.length - 1]) < 2 * step(w[1], w[0]));
});
test('the Python copy has the same constants', () => {
  const py = readFileSync(new URL('../../../sandbox/living/wet_sim.py', import.meta.url), 'utf8').match(/SIM = (\{[^]*?\})\n/)[1].replace(/#.*/g, '');
  assert.deepEqual(Object.fromEntries(Object.entries(SIM)), JSON.parse(py.replaceAll('(', '[').replaceAll(')', ']')));
});
