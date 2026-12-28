import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import * as THREE from 'three';
import { createSystem, createView, weatherAt } from '../actors/weather.js';
import { FALL, dropAt, dropSeed, windDrift } from '../actors/rain-fall.js';

function runSim(seed) {
  const sim = { seed, t: 0, dt: 1 / 60 };
  const sys = createSystem(); sys.init(sim);
  const out = [];
  for (let f = 0; f < 600; f++) { sim.t += sim.dt; sys.step(sim, sim.dt); out.push(...sys.snapshot(sim)[0].a); }
  return createHash('sha256').update(new Float32Array(out)).digest('hex');
}
const hashView = (v) => createHash('sha256').update(JSON.stringify([v.fall.uniforms.uT, v.fall.uniforms.uDrift, v.fall.uniforms.uWind])).update(v.fall.drops.geometry.attributes.aHome.array).update(v.splash.buffers.pos.subarray(0, v.splash.buffers.n * 3)).digest('hex');

test('snapshots deterministic and bounded', () => {
  assert.equal(runSim(1723), runSim(1723));
  assert.notEqual(runSim(1723), runSim(7));
  for (let t = 0; t <= 60; t += 0.5) {
    const [r, w] = weatherAt(1723, t);
    assert.ok(r >= 0 && r <= 1 && w >= 0 && w <= 1);
  }
});

test('view seek-independent', () => {
  const meta = { seed: 1723 };
  const a = createView(THREE, null, meta), b = createView(THREE, null, meta);
  const st = (t) => new Map([['weather', { a: weatherAt(1723, t) }]]);
  a.apply(st(30), 30);
  for (const t of [55, 3, 41.7, 12]) b.apply(st(t), t);
  b.apply(st(30), 30);
  assert.equal(hashView(a), hashView(b));
  b.apply(st(31), 31);
  assert.notEqual(hashView(a), hashView(b));
  assert.ok(a.wetness > 0 && a.wetRoad.roughnessMul < 1);
});

test('wind drift is the integral of the wind', () => {
  const seed = 1723, gusts = createView(THREE, null, { seed }).group.userData.film.fall.gusts, [t0, t1, n] = [3, 41, 4000];
  let x = 0, z = 0;
  for (let i = 0; i < n; i++) { const [, , wx, wz] = weatherAt(seed, t0 + ((i + 0.5) / n) * (t1 - t0)); x += (wx * (t1 - t0)) / n; z += (wz * (t1 - t0)) / n; }
  const a = windDrift(gusts, t0), b = windDrift(gusts, t1);
  assert.ok(Math.abs(b[0] - a[0] - x) < 1e-3 && Math.abs(b[1] - a[1] - z) < 1e-3);
});

test('drops fall, stay put in the world when the camera moves, and stay in its box', () => {
  for (let i = 0; i < 200; i++) {
    const u = dropSeed(1723, i), a = dropAt(u, 5, [0, 0], [10, 2, 30]), b = dropAt(u, 5.01, [0, 0], [10, 2, 30]), c = dropAt(u, 5, [0, 0], [11, 2, 30]);
    a.forEach((v, k) => assert.ok(Math.abs(v - [10, 2, 30][k]) <= FALL.box[k] / 2));
    if (b[1] < a[1]) assert.ok(a[1] - b[1] > 0.04 && a[1] - b[1] < 0.1, `fell ${a[1] - b[1]} m in 10 ms`);
    assert.ok(Math.abs(c[0] - a[0]) < 1e-6 || Math.abs(Math.abs(c[0] - a[0]) - FALL.box[0]) < 1e-6);
  }
});

// pinned to sandbox/living/rain_fall.py drop_seeds(1723, 3)
test('the Blender render has the same drops', () => {
  const py = [[0.748219, 0.8192775, 0.5888852, 0.4811624], [0.7400174, 0.6326422, 0.6604897, 0.1484756], [0.7140667, 0.8032238, 0.4178814, 0.9897226]];
  py.forEach((row, i) => dropSeed(1723, i).forEach((v, k) => assert.ok(Math.abs(v - row[k]) < 1e-6)));
});
