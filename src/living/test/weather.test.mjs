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

test('rain culled at the lens, tapered with distance', () => {
  const meta = { seed: 1723 };
  const st = new Map([['weather', { a: [1, 0.5, 0, 0] }]]);
  const v = createView(THREE, null, meta);
  // Camera inside the drop volume: every drop within 1.5 m must be hidden (zero scale).
  const cam = new THREE.PerspectiveCamera(); cam.position.set(20, 12, 45); cam.updateMatrixWorld();
  v.apply(st, 10, cam);
  const m = new THREE.Matrix4(), p = new THREE.Vector3(), sc = new THREE.Vector3();
  let near = 0, far = 0;
  for (let i = 0; i < v.drops.count; i++) {
    v.drops.getMatrixAt(i, m); m.decompose(p, new THREE.Quaternion(), sc);
    if (sc.x === 0 && p.lengthSq() === 0) continue;
    const d = cam.position.distanceTo(p);
    assert.ok(d >= 1.5, `drop ${i} at ${d.toFixed(2)} m is closer than the cull`);
    // Near ramp: width scales with smoothstep(1.5, 4, d), never above full.
    const u = Math.min(1, Math.max(0, (d - 1.5) / 2.5));
    assert.ok(Math.abs(sc.x - u * u * (3 - 2 * u)) < 1e-6, `drop ${i} at ${d.toFixed(2)} m width ${sc.x}`);
    if (d < 4) { assert.equal(sc.y, 1); near++; } else if (d > 70) { assert.ok(Math.abs(sc.y - 0.3) < 1e-6); far++; }
  }
  assert.ok(near > 0 && far > 0, `near ${near} far ${far}`);
});
