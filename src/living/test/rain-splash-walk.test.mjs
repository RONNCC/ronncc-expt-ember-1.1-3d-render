import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildDistrict } from '../district/crossing.js';
import { buildCover, groundAt } from '../actors/rain-cover.js';
import { BEAM, RAIN, beamAt, buildSplashes, canopyShape, createSplashes, lightAt, splashBuffers } from '../actors/rain-splash.js';
import { createFastSplashes } from '../actors/rain-splash-walk.js';

const d = buildDistrict(THREE, { seed: 1723 }), cover = buildCover(THREE, d), light = createSplashes(THREE, d, cover).light;
const A = splashBuffers(), B = splashBuffers(), fast = createFastSplashes({ RAIN, BEAM, light, lightAt, cover, groundAt, B, MAX_QUADS: 16000, MAX_RINGS: 1500, RING_FAR: 14 });
const amb = [0.4, 0.5, 0.6], cars = [{ x: 16, z: 30, dx: 0.8, dz: 0.6, len: 4.7, wid: 1.8 }, { x: 4, z: 28, dx: 1, dz: 0, len: 4.7, wid: 1.8 }], brollies = [[18, 28], [20, 31]];
const lit = (x, z, out) => { lightAt(light, (Math.floor(x * 4) + 0.5) / 4, (Math.floor(z * 4) + 0.5) / 4, out); for (const c of cars) beamAt(c, x, z, out); for (let i = 0; i < 3; i++) out[i] = (out[i] + amb[i]) * 0.13; return out; };
const open = (x, z) => brollies.every(([a, b]) => (x - a) ** 2 + (z - b) ** 2 >= 0.28) && cars.every((c) => { const X = x - c.x, Z = z - c.z; return !(Math.abs(X * c.dx + Z * c.dz) < c.len / 2 && Math.abs(X * c.dz - Z * c.dx) < c.wid / 2); });
const matrices = new Float32Array(32); new THREE.Matrix4().makeTranslation(18, 1.5, 28).toArray(matrices, 0); new THREE.Matrix4().makeTranslation(20, 2.1, 31).toArray(matrices, 16);
const cloth = { shape: canopyShape(new THREE.ConeGeometry(0.55, 0.28, 8, 1, true)), matrices, count: 2 };
const view = (x, y, z, tx, ty, tz) => { const c = new THREE.PerspectiveCamera(62, 1.8); c.position.set(x, y, z); c.lookAt(tx, ty, tz); c.updateMatrixWorld(); const e = c.matrixWorld.elements, h = Math.tan(31 * Math.PI / 180); return { r: [e[0], e[1], e[2]], u: [e[4], e[5], e[6]], f: [-e[8], -e[9], -e[10]], p: [x, y, z], tx: h * 1.8, ty: h, px: 2 * h / 640 }; };
const build = (c, t, rain, hidden) => { buildSplashes(A, c, t, rain, cover, lit, open, cloth); fast.clear(); for (const [x, z] of brollies) fast.brolly(x, z); for (const q of cars) fast.car(q.x, q.z, q.dx, q.dz, q.len, q.wid); fast.build(c, t, rain, amb, cloth, hidden); };
const quads = (B, c, r) => { const out = []; for (let i = 0; i < B.n; i++) { const q = i * 3, dx = B.pos[q] - c.p[0], dy = B.pos[q + 1] - c.p[1], dz = B.pos[q + 2] - c.p[2]; if (Math.hypot(dx, dy, dz) < r) out.push([B.pos[q], B.pos[q + 1], B.pos[q + 2], B.u[q], B.v[q + 1], ...B.col.subarray(i * 4, i * 4 + 4)]); } return out.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[5] - b[5]); };

test('the quick way draws the same splashes near the visitor, and as much light farther off', () => {
  for (const [c, t] of [[view(24, 1.65, 23, 13, 1.2, 34), 12], [view(14, 1.65, 26, 20, 1.2, 31), 77.3], [view(10, 1.65, 34, 30, 0.2, 30), 903.21]]) {
    build(c, t, 0.8, null);
    const a = quads(A, c, 11), b = quads(B, c, 11);
    assert.ok(a.length > 250 && Math.abs(a.length - b.length) <= 6, `${a.length} and ${b.length} quads`); // few drops show; an edge case of rounding here and there
    let far = 0; const near = new Map(b.map((q) => [q.slice(0, 3).map((v) => Math.round(v * 200)).join(), q]));
    for (const q of a) { const o = near.get(q.slice(0, 3).map((v) => Math.round(v * 200)).join()); if (!o || Math.abs(o[5] - q[5]) > 0.02 * Math.abs(q[5]) + 1e-4) far++; }
    assert.ok(far < 0.06 * a.length, `${far} of ${a.length} differ`);
    assert.ok(Math.abs(A.rings - B.rings) < 0.08 * A.rings + 6, `${A.rings} and ${B.rings} rings`);
    const sum = (B) => { let s = 0; for (let i = 0; i < B.n; i++) s += B.col[i * 4] * Math.hypot(B.u[i * 3], B.u[i * 3 + 1], B.u[i * 3 + 2]) * Math.hypot(B.v[i * 3], B.v[i * 3 + 1], B.v[i * 3 + 2]); return s; };
    assert.ok(Math.abs(sum(A) / sum(B) - 1) < 0.08, `light ${sum(A)} and ${sum(B)}`);
    assert.ok(B.n < A.n);
  }
});

test('ground behind houses is left out, and nothing without rain', () => {
  const c = view(24, 1.65, 23, 13, 1.2, 34); build(c, 12, 0.8, null); const all = B.n;
  build({ ...c, p: [24.5, 1.65, 23] }, 12, 0.8, (x0) => x0 < 14); assert.ok(B.n < all * 0.9 && B.n > 100);
  for (let i = 0; i < B.n; i++) assert.ok(B.pos[i * 3] > 13);
  build(c, 12, 0, null); assert.equal(B.rings, 0);
});
