import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import * as THREE from 'three';
import { createSystem, createView, weatherAt } from '../actors/weather.js';

function runSim(seed) {
  const sim = { seed, t: 0, dt: 1 / 60 };
  const sys = createSystem(); sys.init(sim);
  const out = [];
  for (let f = 0; f < 600; f++) { sim.t += sim.dt; sys.step(sim, sim.dt); out.push(...sys.snapshot(sim)[0].a); }
  return createHash('sha256').update(new Float32Array(out)).digest('hex');
}
const hashView = (v) => createHash('sha256').update(v.drops.instanceMatrix.array).update(v.rings.instanceMatrix.array).digest('hex');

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
