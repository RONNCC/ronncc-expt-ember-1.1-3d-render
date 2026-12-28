import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildDistrict } from '../district/crossing.js';
import { buildCover, coverAt, groundAt } from '../actors/rain-cover.js';
import { RAIN, canopyShape, createSplashes, hashCell, impact, lightAt, onCanopy } from '../actors/rain-splash.js';

const d = buildDistrict(THREE, { seed: 1723 }), cover = buildCover(THREE, d);
const scene = new THREE.Scene(), sp = createSplashes(THREE, d, cover);
scene.add(sp.group, new THREE.HemisphereLight(0x6f93a3, 0x232c31, 0.9));
const eye = (x, y, z, tx, ty, tz) => { const c = new THREE.PerspectiveCamera(55, 2, 0.05, 900); c.position.set(x, y, z); c.lookAt(tx, ty, tz); return c; };
const walk = eye(24, 1.65, 23, 13, 1.2, 34);
const shot = (cam, t, rain = 0.8, state = null) => { sp.apply(state, t, cam, rain, 1); const B = sp.buffers; return { n: B.n, rings: B.rings, pos: B.pos.slice(0, B.n * 3), col: B.col.slice(0, B.n * 4), ring: B.ring.slice(0, B.rings * 8) }; };

test('an impact is a pure function of cell, slot and time, and lighter rain keeps a subset', () => {
  // the same words as hash_cell() in sandbox/living/rain_splash.py
  assert.deepEqual([hashCell(3, -7, 0, 12), hashCell(-41, 128, 1, 900), hashCell(0, 0, 0, 0x7fff)], [1810069742, 316036815, 3068879594]);
  const all = 1600 * RAIN.slots;
  let some = 0, many = 0;
  for (let i = -20; i < 20; i++) for (let j = -20; j < 20; j++) for (let k = 0; k < RAIN.slots; k++) {
    const a = impact(i, j, k, 9.7, 0.3, []), b = impact(i, j, k, 9.7, 0.9, []);
    if (a) { some++; assert.deepEqual(a.slice(0, 5), b.slice(0, 5)); assert.ok(a[5] >= b[5] && a[5] < 1); }
    if (b) { many++; assert.ok(b[0] >= i * RAIN.cell && b[0] < (i + 1) * RAIN.cell && b[2] >= 0 && b[2] < RAIN.period); }
  }
  assert.ok(some / all > 0.26 && some / all < 0.34 && many / all > 0.86 && many / all < 0.94);
});

test('seek-safe, denser in heavier rain, nothing without rain', () => {
  const a = shot(walk, 12);
  shot(eye(50, 4, 30, 60, 0, 40), 3);
  const b = shot(walk, 12);
  assert.deepEqual(a, b);
  assert.ok(a.rings > 20 && a.n > 100 && a.n < 4000, `${a.rings} rings ${a.n} quads`);
  assert.ok(shot(walk, 12, 0.2).rings < a.rings / 2);
  assert.equal(shot(walk, 12, 0).rings, 0);
});

test('nothing lands under a roof, an umbrella or a car, or on the water', () => {
  const state = new Map([['c', { kind: 'car', pos: [16, 0, 30], quat: [0, 0, 0, 1], a: [0, 0, 0, 0] }], ['p', { kind: 'ped', pos: [18, 0, 28], quat: [0, 0, 0, 1], a: [0, 0, 1, 0] }]]);
  const { ring, rings } = shot(eye(17, 7, 29, 17, 0, 29.1), 12, 1, state);
  assert.ok(rings > 40);
  for (let i = 0; i < rings; i++) {
    const [x, y, z] = ring.subarray(i * 8, i * 8 + 3);
    assert.equal(coverAt(cover, x, z), 0);
    assert.ok(Math.abs(y - groundAt(cover, x, z)) < 0.02);
    assert.ok(!(Math.abs(x - 16) < 2.3 && Math.abs(z - 30) < 0.9) && Math.hypot(x - 18, z - 28) > 0.5);
  }
});

test('brighter under a street lamp than in the dark', () => {
  const lamp = lightAt(sp.light, 6, 26.8, []), dark = lightAt(sp.light, 40, 32, []);
  assert.ok(lamp[0] > 3 * dark[0] && lamp[0] > lamp[2], `${lamp} vs ${dark}`);
});

test('beads sit on the umbrella cloth and drips fall from its rim', () => {
  const shape = canopyShape(new THREE.ConeGeometry(0.55, 0.28, 8, 1, true)), p = [];
  for (let a = 0; a < 1; a += 0.03) for (let f = 0; f <= 1; f += 0.1) {
    onCanopy(shape, a, f, p);
    const r = Math.hypot(p[0], p[2]);
    assert.ok(r < 0.56 && p[1] <= 0.141 && p[1] >= 0.14 - 0.28 * (r / 0.5) - 0.01, `${p}`);
  }
  const peds = new THREE.InstancedMesh(new THREE.ConeGeometry(0.55, 0.28, 8, 1, true), new THREE.MeshBasicMaterial(), 1);
  peds.name = 'ped_umbrella'; peds.setMatrixAt(0, new THREE.Matrix4().makeTranslation(14, 2.1, 32)); scene.add(peds);
  const own = createSplashes(THREE, d, cover), cam = eye(14, 6, 32, 14, 0, 32.01); scene.add(own.group);
  own.apply(null, 12, cam, 0, 1); // no rain: only what is on the cloth
  const n = own.buffers.n;
  assert.ok(n > 30 && n < 120, `${n}`);
  let on = 0; for (let i = 0; i < n; i++) on += Math.hypot(own.buffers.pos[i * 3] - 14, own.buffers.pos[i * 3 + 2] - 32) < 0.56;
  assert.equal(on, n);
});

test('few splashes can be picked out, and their rings are of many sizes', () => {
  const a = shot(eye(17, 1.65, 29, 17, 0, 31), 12, 1), full = Object.assign({}, RAIN);
  const r = []; for (let i = 0; i < a.rings; i++) r.push(a.ring[i * 8 + 3]);
  assert.ok(r.length > 20 && Math.max(...r) > 0.07 && Math.max(...a.ring.filter((_, i) => i % 8 === 4)) <= RAIN.ring + 1e-6, `${r.length} ${Math.max(...r)}`);
  RAIN.show = 1;
  try { assert.ok(a.n < 0.2 * shot(eye(17, 1.65, 29, 17, 0, 31), 12, 1).n); } finally { RAIN.show = full.show; }
});
