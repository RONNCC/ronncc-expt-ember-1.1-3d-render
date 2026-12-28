// People with a job or pastime (district/locals.js): anatomy and motion checked on the posed joints, in world metres.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { ACTS, createLocals, RAIL } from '../district/locals.js';
import { buildDistrict as row } from '../qa/locals-row.js';

const WALK = ['carry', 'push_cart', 'stroll'];
const LOOKS = [{ sex: 'm', wear: 'jacket' }, { wear: 'dress' }, { h: 0.7 }];
const people = ACTS.flatMap((act, i) => LOOKS.map((look, k) => ({
  pos: [i * 3, 0.15, k * 9], yaw: (i * 0.7 + k) % 6, act, look, seat: k === 2 ? 0.34 : 0.45, stool: k === 0, load: k ? 'pole' : 'box',
  ...(WALK.includes(act) ? { path: [[i * 3, k * 9], [i * 3 + 2, k * 9 + 4], [i * 3 - 2, k * 9 + 7]] } : {}),
})));
const L = createLocals(THREE, people);
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const times = Array.from({ length: 90 }, (_, k) => k * 0.47);

test('every act poses finite matrices, under 30 draw calls', () => {
  assert.ok(L.group.children.length < 30, `${L.group.children.length} meshes`);
  for (const t of [0, 3.3, 47.1, 1e4]) {
    L.update(t);
    for (const m of L.group.children) for (const v of m.instanceMatrix.array) assert.ok(Number.isFinite(v), `${m.name} at ${t}`);
  }
});

test('hands and feet reach what they are asked to reach, and no foot is below the ground', () => {
  people.forEach((p, i) => {
    for (const t of times) {
      const q = L.inspect(i, t), at = `${p.act} ${JSON.stringify(p.look)} t=${t.toFixed(2)}`;
      assert.ok(q.reach < 0.004, `${at}: ${(q.reach * 1000).toFixed(0)} mm short`);
      for (let s = 0; s < 2; s++) {
        assert.ok(dist(q.wrists[s], q.asked[s]) < 0.004, at);
        const sole = q.ankles[s][1] - 0.15 - q.h * (0.075 * Math.cos(q.heel[s]) + (q.heel[s] > 0 ? 0.12 : 0.05) * Math.abs(Math.sin(q.heel[s])));
        assert.ok(sole > -0.002 && sole < 0.07 * q.h, `${at}: sole at ${sole.toFixed(3)}`);
      }
    }
  });
});

test('knees bend forward, elbows never in front of the hand and shoulder line by much', () => {
  people.forEach((p, i) => {
    for (const t of times) {
      const q = L.inspect(i, t), at = `${p.act} ${JSON.stringify(p.look)} t=${t.toFixed(2)}`;
      if (WALK.includes(p.act)) continue; // heading changes; covered by the solver's pole being fixed ahead
      const f = [Math.sin(p.yaw), 0, Math.cos(p.yaw)];
      for (let s = 0; s < 2; s++) {
        const mid = [0, 1, 2].map((k) => (q.ankles[s][k] + q.pelvis[k]) / 2), K = q.knees[s];
        const ahead = (K[0] - mid[0]) * f[0] + (K[2] - mid[2]) * f[2], up = K[1] - mid[1];
        assert.ok(ahead > -0.03 || up > 0.1, `${at}: knee ${ahead.toFixed(2)} ahead`);
        const m = [0, 1, 2].map((k) => (q.shoulders[s][k] + q.wrists[s][k]) / 2), E = q.elbows[s];
        const e = (E[0] - m[0]) * f[0] + (E[2] - m[2]) * f[2], d = E[1] - m[1];
        assert.ok(!(e > 0.09 && d > 0.05), `${at}: elbow pokes ${e.toFixed(2)} forward and ${d.toFixed(2)} up`);
      }
    }
  });
});

test('walkers: a foot on the ground stays where it is, and the turn is smooth', () => {
  people.forEach((p, i) => {
    if (!WALK.includes(p.act)) return;
    let prev = null, stood = 0;
    for (let k = 0; k < 3000; k++) {
      const t = k / 60, q = L.inspect(i, t);
      if (prev) {
        assert.ok(dist(q.pelvis, prev.pelvis) < 0.035, `${p.act} jumps ${dist(q.pelvis, prev.pelvis).toFixed(3)} at ${t}`);
        for (let s = 0; s < 2; s++) if (q.lift[s] === 0 && prev.lift[s] === 0 && q.heel[s] === 0 && prev.heel[s] === 0) { stood++; assert.ok(dist(q.ankles[s], prev.ankles[s]) < 0.002, `${p.act} foot slides ${dist(q.ankles[s], prev.ankles[s]).toFixed(4)} at ${t}`); }
      }
      prev = q;
    }
    assert.ok(stood > 1000, `${p.act}: feet planted in ${stood} frames`);
  });
});

test('hands land on the work: rail, mouth', () => {
  const l = people.findIndex((p) => p.act === 'lean'), q = L.inspect(l, 5);
  for (let s = 0; s < 2; s++) { const y = (q.elbows[s][1] - 0.15) / q.h; assert.ok(Math.abs(y - RAIL[0]) < 0.1, `elbow at ${y.toFixed(2)}`); }
  for (const act of ['smoke', 'eat']) {
    const i = people.findIndex((p) => p.act === act); let near = 9;
    for (let t = 0; t < 12; t += 0.1) { const r = L.inspect(i, t); near = Math.min(near, dist(r.wrists[1], r.mouth)); }
    assert.ok(near < 0.27, `${act}: hand comes within ${near.toFixed(2)} of the mouth`);
  }
});

test('deterministic and seek-safe', () => {
  const snap = (o) => o.group.children.map((m) => Array.from(m.instanceMatrix.array));
  const M = createLocals(THREE, people);
  M.update(12.5); const a = snap(M); M.update(90); M.update(1.2); M.update(12.5);
  assert.deepEqual(snap(M), a);
  const N = createLocals(THREE, people); N.update(12.5); assert.deepEqual(snap(N), a);
});

test('a visitor in front gets a look, one behind does not; far people are not drawn', () => {
  const one = createLocals(THREE, [{ pos: [0, 0, 0], yaw: 0, act: 'stand', phase: 1, look: { sex: 'm' } }]), cam = new THREE.PerspectiveCamera();
  const head = one.group.children.find((m) => m.name === 'local_head').instanceMatrix.array, facing = () => Math.atan2(head[8], head[10]);
  const see = (x, z) => { cam.position.set(x, 1.65, z); cam.lookAt(0, 1.5, 0); one.update(4, cam); return facing(); };
  one.update(4); const free = facing(), l = see(1.2, 1.2), r = see(-1.2, 1.2);
  assert.ok(l > 0.4 && l < 0.9 && r < -0.4 && r > -0.9, `${l} ${r}`);
  assert.equal(see(0.4, -2), free); assert.equal(see(3, 3), free);
  let last = null; for (let d = 5; d > 0.6; d -= 0.02) { const a = see(d * 0.6, d * 0.8); if (last != null) assert.ok(Math.abs(a - last) < 0.03, `snap at ${d}`); last = a; }
  const mesh = one.group.children.find((m) => m.name === 'local_head');
  see(0, 90); assert.equal(mesh.count, 0);
  see(0, 3); assert.equal(mesh.count, 1);
  cam.lookAt(0, 1.5, 9); one.update(4, cam); assert.equal(mesh.count, 0);
});

test('80 people cost little', () => {
  const list = Array.from({ length: 80 }, (_, i) => ({ pos: [(i % 10) * 2, 0, Math.floor(i / 10) * 3], yaw: i, act: ACTS[i % ACTS.length], path: [[i, 0], [i, 6]] }));
  const B = createLocals(THREE, list); for (let k = 0; k < 300; k++) B.update(k / 60);
  const t0 = performance.now(); for (let k = 0; k < 300; k++) B.update(k / 60); const ms = (performance.now() - t0) / 300;
  assert.ok(ms < 3, `${ms.toFixed(2)} ms`); // about 0.25 ms alone; loose for a busy machine
});

test('the test row builds and poses', () => { const d = row(THREE); const R = createLocals(THREE, d.locals); assert.equal(R.people, d.locals.length); for (const a of ACTS) assert.ok(d.locals.some((l) => l.act === a), a); });

test('people in view keep their own colours when others drop out', () => {
  const two = createLocals(THREE, [{ pos: [0, 0, 0], act: 'stand', look: { sex: 'm', skin: 0x112233 } }, { pos: [30, 0, 0], act: 'stand', look: { sex: 'm', skin: 0x445566 }, warm: [1, 0.5, 0.2] }]);
  const m = two.group.children.find((o) => o.name === 'local_head'), cam = new THREE.PerspectiveCamera(), c = new THREE.Color();
  cam.position.set(30, 1.6, 6); cam.lookAt(30, 1.5, 0); two.update(1, cam);
  m.getColorAt(0, c); assert.equal(m.count, 1); assert.equal(c.getHex(), 0x445566); assert.equal(m.geometry.getAttribute('localWarm').getX(0), 1);
  two.update(1); m.getColorAt(0, c); assert.equal(m.count, 2); assert.equal(c.getHex(), 0x112233);
});
