// The skinned crowd: pack loads, poses are finite and pure, planted feet stay put, hands hold their umbrellas.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { loadPeople, createPerson, poseWalk, umbrellaGeometry } from '../actors/people.js';

globalThis.self ??= globalThis; globalThis.ProgressEvent ??= class {};
const realFetch = globalThis.fetch;
globalThis.fetch = async (u) => { u = String(u.url || u); return /^(data|blob):/.test(u) ? realFetch(u) : new Response(fs.readFileSync(u)); };
globalThis.Request = class { constructor(u) { this.url = String(u); } };
const file = new URL('../assets/people.glb', import.meta.url).pathname;
const pack = await loadPeople(file);
const point = (p, bone, off = [0, 0, 0]) => { p.group.updateMatrixWorld(true); return new THREE.Vector3(...off).applyMatrix4(p.bones[bone].matrixWorld); };

test('the pack is small and holds at least eight dressed people in two levels of detail', () => {
  assert.ok(fs.statSync(file).size < 2.5e6);
  const names = Object.keys(pack.looks);
  assert.ok(names.length >= 8, names.join());
  for (const n of names) {
    const L = pack.looks[n], far = pack.geo[`${n}_far`].index.count / 3;
    const near = pack.geo[`${n}_near`].index.count / 3 + Math.max(0, ...Array.from({ length: L.hairs }, (_, i) => pack.geo[`${n}_h${i}`].index.count / 3));
    assert.ok(near > 6000 && near < 14000 && far < 2000, `${n} ${near} ${far}`);
    assert.ok(pack.looks[n].height > 1.1 && pack.looks[n].height < 1.95);
  }
});

test('one outfit has several faces and haircuts: the head changes, the clothes and the neck joint do not', () => {
  let people = 0;
  for (const n of Object.keys(pack.looks)) {
    const L = pack.looks[n], a = createPerson(pack, { look: n }), base = pack.geo[`${n}_near`].attributes.position;
    people += L.faces * Math.max(1, L.hairs);
    for (let f = 1; f < L.faces; f++) {
      const b = createPerson(pack, { look: n, face: f }), A = a.mesh.geometry.attributes.position, B = b.mesh.geometry.attributes.position;
      assert.equal(A.count, B.count);
      let most = 0;
      for (let i = 0; i < base.count; i++) {
        const d = Math.hypot(A.getX(i) - B.getX(i), A.getY(i) - B.getY(i), A.getZ(i) - B.getZ(i));
        most = Math.max(most, d);
        if (A.getY(i) < a.rest.neck.y - 0.12) assert.ok(d < 1e-4, `${n}: a face moved the clothes`);
      }
      assert.ok(most > 0.003 && most < 0.06, `${n} face ${f} moves ${most}`);
    }
  }
  assert.ok(people >= 30, `${people} different heads`);
});

test('a planted foot does not slide: stride 1.4 m per 2 pi of tape phase', () => {
  for (const look of Object.keys(pack.looks)) {
    const p = createPerson(pack, { look, seed: 0.21 }), ground = -p.rest.footL.y, ball = p.rest.toeL.z - p.rest.footL.z;
    let run = null, worst = 0, runs = 0;
    for (let i = 0; i <= 400; i++) {
      const s = (i / 400) * 2.8;
      p.group.position.z = s;
      poseWalk(p, { phase: (s / 1.4) * Math.PI * 2, speed: 1.3, t: s / 1.3 });
      const toe = point(p, 'footL', [0, ground, ball]);
      assert.ok(Number.isFinite(toe.x + toe.y + toe.z));
      assert.ok(toe.y > -0.03, `${look}: toe ${toe.y.toFixed(3)} under the ground`);
      if (toe.y < 0.004) { if (!run) { run = toe.z; runs++; } worst = Math.max(worst, Math.abs(toe.z - run)); } else run = null;
    }
    assert.ok(runs >= 1 && worst < 0.03, `${look}: ball of the foot moved ${worst.toFixed(3)} m while down`);
  }
});

test('poses are a pure function of their arguments', () => {
  const a = createPerson(pack, { look: 'trench', seed: 0.6 }), read = () => Object.values(a.bones).flatMap((b) => b.quaternion.toArray());
  const st = { phase: 2.1, speed: 1.2, t: 4, hold: 1 };
  poseWalk(a, st); const first = read();
  poseWalk(a, { phase: 0.4, speed: 0, t: 9 }); poseWalk(a, st);
  assert.deepEqual(read(), first);
});

test('an umbrella passes through the closed fist and covers the head', () => {
  for (const look of ['hero', 'office', 'pupil']) for (const hold of [1, -1]) {
    const p = createPerson(pack, { look, seed: 0.4 });
    poseWalk(p, { phase: 1, speed: 1.2, t: 2, hold });
    const wrist = point(p, `hand${hold > 0 ? 'L' : 'R'}`), u = p.umbrella;
    assert.ok(wrist.distanceTo(u.pos) < 0.13, `${look} ${wrist.distanceTo(u.pos)}`);
    const apex = new THREE.Vector3(0, 0.8 * u.scale, 0).applyQuaternion(u.quat).add(u.pos), head = point(p, 'head');
    assert.ok(Math.hypot(apex.x - head.x, apex.z - head.z) < 0.25 && apex.y > p.height + 0.1, `${look} ${apex.toArray()}`);
  }
  assert.equal(umbrellaGeometry().cloth.index.count / 3, 8 * 6 * 15);
});

test('over a kerb the film’s figure steps down in the course of a stride: no drop in one frame, and no foot left in the air', () => {
  const p = createPerson(pack, { look: 'trench', seed: 0.4 }), KERB = 0.15, v = new THREE.Vector3(), step = 1.4 / 30; // m a frame: a walking pace
  for (const down of [true, false]) {
    let last = null, most = 0, float = 0;
    for (let f = 0; f < 90; f++) {
      const at = -45 * step + f * step, g = (z) => (z < 0) === down ? KERB : 0; // the edge is at 0
      const rise = (s, z) => Math.max(g(at + z - 0.05), g(at + z + 0.13)); rise.under = () => { let y = 0; for (let j = 0; j < 24; j++) y += g(at - 0.30 + 0.85 * (j + 0.5) / 24); return y / 24; };
      poseWalk(p, { phase: ((f * step) / 1.4) * 2 * Math.PI, speed: 1, t: f / 30, rise }); p.group.updateMatrixWorld(true);
      const y = p.bones.head.getWorldPosition(v).y; if (last != null) most = Math.max(most, Math.abs(y - last)); last = y;
      const low = Math.min(...['L', 'R'].map((s) => { const q = p.bones[`foot${s}`].getWorldPosition(v); return q.y - p.rest.footL.y - rise(0, q.z); })); float = Math.max(float, low);
    }
    if (process.env.SHOW) console.log(down ? 'down' : 'up', 'most', most.toFixed(3), 'float', float.toFixed(3), p.cadence);
    assert.ok(most < 0.05, `the head moves ${most.toFixed(3)} m in one frame`); assert.ok(float < 0.06, `the lower foot is ${float.toFixed(3)} m off the ground`);
  }
});
