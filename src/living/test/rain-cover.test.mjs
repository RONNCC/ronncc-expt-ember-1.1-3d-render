import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildDistrict } from '../district/crossing.js';
import { buildCover, coverAt, coverForExport, groundAt } from '../actors/rain-cover.js';

const d = buildDistrict(THREE, { seed: 1723 });
const c = buildCover(THREE, d);

test('open over the roads, covered under roofs and awnings', () => {
  for (const [x, z] of [[14, 32], [38, 32], [64, 0], [14, 24], [30, 48], [14, 60.6], [0, 62], [6, 26.8], [38, 0], [500, 0]]) assert.equal(coverAt(c, x, z), 0, `open at ${x},${z}`);
  assert.ok(coverAt(c, 0, 5) > 7, 'building');
  assert.ok(coverAt(c, 15, 47) > 4, 'Wing Kee roof');
  // the shop fronts are drawn by a seed, so ask for awnings somewhere along the pavement; cornices cover the wall itself
  const strip = Array.from({ length: 180 }, (_, i) => coverAt(c, -36 + i * 0.5, 22.7));
  assert.ok(strip.filter((y) => y > 2 && y < 4).length > 20, `awnings over the pavement ${strip.slice(0, 40)}`);
  assert.ok(coverAt(c, 14, 77) > 2, 'market stall canopy');
});

test('ground height: roads, pavements, and none under a roof or off the map', () => {
  for (const [x, z, y] of [[14, 32, 0], [14, 28, 0], [30, 64, 0], [20, 58, 0], [14, 24, 0.15], [30, 48, 0.15], [0, 5, -1], [500, 0, -1]]) assert.ok(Math.abs(groundAt(c, x, z) - y) < 0.011 && (y < 0 || groundAt(c, x, z) >= 0), `${x},${z}`);
});

test('instances and moved meshes count, thin and see-through things do not', () => {
  const group = new THREE.Group(), mat = new THREE.MeshBasicMaterial();
  const im = new THREE.InstancedMesh(new THREE.BoxGeometry(4, 0.1, 4), mat, 2);
  im.setMatrixAt(0, new THREE.Matrix4().makeTranslation(0, 3, 0)); im.setMatrixAt(1, new THREE.Matrix4().makeTranslation(10, 5, 0));
  im.position.set(1, 1, 0);
  const wire = new THREE.Mesh(new THREE.BoxGeometry(50, 0.03, 0.03), mat); wire.position.set(0, 6, 20.25);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 5), mat); pole.position.set(20.25, 2.5, 5.25);
  const glow = new THREE.Mesh(new THREE.BoxGeometry(4, 1, 4), new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending })); glow.position.set(30, 4, 0);
  group.add(im, wire, pole, glow);
  const k = buildCover(THREE, { group });
  assert.ok(Math.abs(coverAt(k, 1, 0) - 4.05) < 1e-4 && Math.abs(coverAt(k, 11, 0) - 6.05) < 1e-4);
  for (const [x, z] of [[5, 20.25], [20.25, 5.25], [30, 0], [6, 0]]) assert.equal(coverAt(k, x, z), 0);
});

test('export survives JSON', () => {
  const e = JSON.parse(JSON.stringify(coverForExport(c))), h = Buffer.from(e.b64, 'base64');
  assert.equal(h.length, c.nx * c.nz);
  for (let i = 0; i < h.length; i += 7) assert.ok(Math.abs(h[i] * e.step - c.h[i]) <= e.step / 2 + 1e-4);
});
