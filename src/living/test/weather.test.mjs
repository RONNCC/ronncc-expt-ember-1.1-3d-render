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
const hashView = (v) => createHash('sha256').update(v.drops.instanceMatrix.array).update(v.splash.buffers.pos.subarray(0, v.splash.buffers.n * 3)).digest('hex');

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

test('rain culled at the lens, about a pixel wide with distance', () => {
  const meta = { seed: 1723 };
  const st = new Map([['weather', { a: [1, 0.5, 0, 0] }]]);
  const v = createView(THREE, null, meta);
  // Camera inside the drop volume: every drop within 3 m must be hidden (zero scale).
  const cam = new THREE.PerspectiveCamera(48); cam.position.set(20, 12, 45); cam.updateMatrixWorld();
  v.apply(st, 10, cam);
  const m = new THREE.Matrix4(), p = new THREE.Vector3(), sc = new THREE.Vector3(), c = new THREE.Color();
  const lens = 2 * Math.tan(THREE.MathUtils.degToRad(48) / 2);
  let near = 0, far = 0;
  for (let i = 0; i < v.drops.count; i++) {
    v.drops.getMatrixAt(i, m);
    if (m.determinant() === 0) continue; // culled
    m.decompose(p, new THREE.Quaternion(), sc);
    const d = cam.position.distanceTo(p);
    assert.ok(d >= 3, `drop ${i} at ${d.toFixed(2)} m is closer than the cull`);
    // Near ramp: width scales with smoothstep(3, 9, d); beyond it, never thinner than the angular floor.
    const u = Math.min(1, Math.max(0, (d - 3) / 6));
    const w = Math.max(1, (d * lens * 0.0013) / 0.004) * u * u * (3 - 2 * u);
    assert.ok(Math.abs(sc.x - w) < 1e-4, `drop ${i} at ${d.toFixed(2)} m width ${sc.x}`);
    v.drops.getColorAt(i, c);
    assert.ok(c.r >= 0 && c.b >= 0);
    if (d < 9) near++; else if (d > 40) far++;
  }
  assert.ok(near > 0 && far > 0, `near ${near} far ${far}`);
});
