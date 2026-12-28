// The nearest locals as real figures (district/locals-people.js): every act is posed on the skinned skeleton and measured on its bones.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { loadPeople } from '../actors/people.js';
import { ACTS, createLocals } from '../district/locals.js';
import { createLocalPeople } from '../district/locals-people.js';

globalThis.self ??= globalThis; globalThis.ProgressEvent ??= class {};
const realFetch = globalThis.fetch;
globalThis.fetch = async (u) => { u = String(u.url || u); return /^(data|blob):/.test(u) ? realFetch(u) : new Response(fs.readFileSync(u)); };
globalThis.Request = class { constructor(u) { this.url = String(u); } };
const pack = await loadPeople(new URL('../assets/people.glb', import.meta.url).pathname);

const WALK = ['carry', 'push_cart', 'stroll'], LOOKS = [{ sex: 'm', wear: 'jacket' }, { sex: 'm', wear: 'shirt' }, { wear: 'dress' }, { sex: 'f', wear: 'shirt' }, { h: 0.72 }];
const list = ACTS.flatMap((act, i) => LOOKS.map((look, k) => ({
  pos: [i * 3, 0.15, k * 9], yaw: (i * 0.7 + k) % 6, act, look, seat: k === 4 ? 0.34 : 0.45, stool: true, load: k % 2 ? 'pole' : 'box',
  ...(WALK.includes(act) ? { path: [[i * 3, k * 9], [i * 3 + 2, k * 9 + 4], [i * 3 - 2, k * 9 + 7]] } : {}),
})));
const L = createLocals(THREE, list), F = createLocalPeople(pack, { max: 16 });
L.useFigures(F);
const at = new THREE.Vector3(), joint = (f, b) => f.p.bones[b].getWorldPosition(at).toArray();
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const times = Array.from({ length: 40 }, (_, k) => k * 0.61);

test('hands and feet of the figures are where the pose wants them, in every act', () => {
  const worst = {};
  list.forEach((d, i) => {
    const f = L.figure(i);
    for (const t of times) {
      const q = L.inspect(i, t); f.p.group.updateMatrixWorld(true);
      for (const b of Object.values(f.p.bones)) for (const v of b.matrixWorld.elements) assert.ok(Number.isFinite(v), `${d.act} ${f.look}`);
      for (const [s, sd] of [[0, 'L'], [1, 'R']]) {
        const w = dist(joint(f, `hand${sd}`), q.asked[s]), a = dist(joint(f, `foot${sd}`), q.ankles[s]), k = `${d.act}/${f.look}`;
        const o = worst[k] ??= { w: 0, a: 0, lean: 0, hip: 0, elbow: 0 }; o.w = Math.max(o.w, w); o.a = Math.max(o.a, a); o.lean = Math.max(o.lean, f.lean);
        o.elbow = Math.max(o.elbow, dist(joint(f, `farm${sd}`), q.elbows[s]));
      }
      const hip = joint(f, 'thighL')[1] / 2 + joint(f, 'thighR')[1] / 2 - q.pelvis[1]; worst[`${d.act}/${f.look}`].hip = Math.max(worst[`${d.act}/${f.look}`].hip, Math.abs(hip));
    }
  });
  if (process.env.SHOW) for (const [k, o] of Object.entries(worst)) console.log(k.padEnd(22), Object.entries(o).map(([n, v]) => `${n} ${n === 'lean' ? v.toFixed(2) : (v * 1000).toFixed(0)}`).join('  '));
  for (const [k, o] of Object.entries(worst)) { assert.ok(o.w < (k.startsWith('eat') ? 0.025 : 0.02), `${k}: hand ${o.w.toFixed(3)} m off`); assert.ok(o.a < 0.02, `${k}: foot ${o.a.toFixed(3)} m off`); assert.ok(o.hip < 0.035, `${k}: hips ${o.hip.toFixed(3)} m off`); }
});

test('the nearest people in view have a figure, never more than the pool, and nobody nearby changes bodies while one walks past', () => {
  const crowd = Array.from({ length: 60 }, (_, i) => ({ pos: [(i % 12) * 2.5 - 14, 0.15, -Math.floor(i / 12) * 5], yaw: i, act: 'stand' }));
  const l = createLocals(THREE, crowd), f = createLocalPeople(pack, { max: 12 }); l.useFigures(f);
  const cam = new THREE.PerspectiveCamera(60, 16 / 9, 0.05, 500); let before = null, flips = 0;
  for (let i = 0; i < 240; i++) {
    cam.position.set(-10 + i * 0.05, 1.65, 6); cam.lookAt(-10 + i * 0.05, 1.4, -10); l.update(i / 30, cam);
    const on = new Set(f.group.children.filter((g) => g.visible).map((g) => g.name));
    assert.ok(on.size > 0 && on.size <= 12, `${on.size}`);
    if (before) for (const g of f.group.children) if (before.has(g.name) && !on.has(g.name)) { // lost its figure: far away, or out of the picture
      const v = g.position.clone(); v.y = 1; const d = v.distanceTo(cam.position); v.project(cam); if (d < 9 && Math.abs(v.x) < 0.95) flips++;
    }
    before = on;
  }
  assert.equal(flips, 0);
});
