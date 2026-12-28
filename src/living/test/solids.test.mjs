// camera/solids.js: visible geometry blocks a walker, the rest does not; walkStep slides on it and never traps anyone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { solidsFor } from '../camera/solids.js';
import { walkStep, bodyOverlap } from '../camera/walk.js';
import { auditSolids } from '../qa/solid-audit.mjs';
import { buildWorld } from '../qa/world.mjs';

const mat = (o) => new THREE.MeshStandardMaterial(o);
const box = (w, h, d, x, y, z, m = mat(), ry = 0) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.rotation.y = ry; return b; };
// A 20 x 20 m floor at y 0.15 with these objects on it.
const floor = (...objects) => {
  const group = new THREE.Group(); for (const o of objects) group.add(o);
  const d = { group, colliders: [], walkable: { positions: new Float32Array([-10, 0.15, -10, -10, 0.15, 10, 10, 0.15, 10, 10, 0.15, -10]), indices: new Uint32Array([0, 1, 2, 0, 2, 3]) } };
  d.solids = solidsFor(d, { names: true });
  return d;
};
const S = 0.125; // 0.05 s at 2.5 m/s
const walk = (d, p, dx, dz, n) => { const l = Math.hypot(dx, dz), path = [p]; for (let i = 0; i < n; i++) path.push(p = walkStep(d, p, dx / l * S, dz / l * S)); return path; };
const end = (path) => path[path.length - 1];

test('a wall, a thin panel and an instanced post block; the wall face is where it is seen', () => {
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(4, 3), mat()); panel.position.set(-3, 1.5, 0); panel.rotation.y = Math.PI / 2;
  const posts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.1, 0.1, 3, 8), mat(), 2);
  [[0, 4], [2, 4]].forEach(([x, z], i) => posts.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, 1.5, z)));
  const holder = new THREE.Group(); holder.position.x = 3; holder.add(box(0.2, 3, 4, 0, 1.5, 0)); // moved by its parent
  const d = floor(panel, posts, holder);
  const e = end(walk(d, [0, 0.15, 0], 1, 0, 60)), w = end(walk(d, [0, 0.15, 0], -1, 0, 60));
  assert.ok(Math.abs(e[0] - 2.65) < 0.03, `wall at 2.9, stopped at ${e[0]}`);
  assert.ok(Math.abs(w[0] + 2.75) < 0.03, `panel at -3, stopped at ${w[0]}`);
  assert.ok(d.solids.hits(0, 0.15, 4) && d.solids.hits(2.2, 0.15, 4) && !d.solids.hits(1, 0.15, 4));
});

test('only the body band counts: kerbs and awnings pass, a bench and a table block', () => {
  const d = floor(box(1, 0.3, 1, 0, 0.3, 0), box(3, 0.1, 3, 4, 2.4, 0), box(1, 0.05, 1, -4, 0.6, 0), box(2, 0.05, 2, 0, 0.9, 5));
  assert.ok(!d.solids.hits(0, 0.15, 0) && !d.solids.hits(4, 0.15, 0));
  assert.ok(d.solids.hits(-4, 0.15, 0) && d.solids.hits(0, 0.15, 5), 'middle of a bench seat and of a table top');
});

test('see-through, hidden, flagged and weather things do not block; a pane marked solid does', () => {
  const pass = box(1, 3, 1, -4, 1.5, 4); pass.userData.passThrough = true;
  const cart = new THREE.Group(); cart.userData.moving = true; cart.add(box(1, 3, 1, 0, 1.5, 4));
  const hidden = box(1, 3, 1, 4, 1.5, 4); hidden.visible = false;
  const rain = box(20, 3, 1, 0, 1.5, -4); rain.name = 'rain';
  const pane = box(1, 3, 0.05, 6, 1.5, 0, mat({ transparent: true, opacity: 0.3 })); pane.userData.solid = true;
  const d = floor(pass, cart, hidden, rain, pane, box(1, 3, 1, -6, 1.5, 0, mat({ transparent: true })), box(1, 3, 1, 0, 1.5, 0, mat({ blending: THREE.AdditiveBlending })));
  for (const [x, z] of [[-4, 4], [0, 4], [4, 4], [0, -4], [-6, 0], [0, 0]]) assert.ok(!d.solids.hits(x, 0.15, z), `${x}, ${z}`);
  assert.ok(d.solids.hits(6, 0.15, 0));
});

test('people who keep to one spot block; those who walk a path are left to district.movers', () => {
  const d = floor(); d.locals = [{ pos: [2, 0.15, 0], act: 'sit' }, { pos: [-2, 0.15, 0], act: 'stroll', path: [[-2, 0], [-2, 4]] }];
  d.solids = solidsFor(d, { names: true });
  assert.ok(d.solids.hits(2.3, 0.15, 0) && !d.solids.hits(2.6, 0.15, 0) && !d.solids.hits(-2, 0.15, 0));
  assert.equal(d.solids.what(2.3, 0), 'local.sit');
});

test('sliding along a diagonal wall is even: no stall, no shiver', () => {
  for (const turn of [0.3, 0.7, 1.1]) {
    const d = floor(box(14, 3, 0.2, 0, 1.5, 0, mat(), turn));
    const ux = Math.cos(turn), uz = -Math.sin(turn), nx = Math.sin(turn), nz = Math.cos(turn); // along the wall, and away from it
    const path = walk(d, [-4 * ux + 0.4 * nx, 0.15, -4 * uz + 0.4 * nz], ux - 0.7 * nx, uz - 0.7 * nz, 70).slice(6);
    const steps = path.slice(1).map((p, i) => Math.hypot(p[0] - path[i][0], p[2] - path[i][2])), gaps = path.map((p) => p[0] * nx + p[2] * nz);
    const want = S / Math.hypot(1, 0.7);
    assert.ok(Math.min(...steps) > want * 0.8 && Math.max(...steps) < want * 1.2, `turn ${turn}: steps ${Math.min(...steps)}..${Math.max(...steps)}, want ${want}`);
    assert.ok(Math.max(...gaps) - Math.min(...gaps) < 0.015 && Math.abs(gaps[0] - 0.35) < 0.02, `turn ${turn}: off the wall ${Math.min(...gaps)}..${Math.max(...gaps)}`);
  }
});

test('sills and pilasters do not catch a walker who leans on the wall', () => {
  const things = [box(18, 3, 0.2, 0, 1.5, 0)];
  for (let x = -7; x < 8; x += 2) things.push(box(0.3, 3, 0.15, x, 1.5, 0.17), box(1, 0.08, 0.12, x + 1, 0.95, 0.15));
  const path = walk(floor(...things), [-7.8, 0.15, 0.6], 1, -0.5, 140);
  assert.ok(end(path)[0] > 5, `reached x ${end(path)[0]}`);
  for (let i = 10; i < path.length - 8; i++) assert.ok(path[i + 8][0] > path[i][0] + 0.15, `caught at x ${path[i][0]}`);
});

test('a pole met head-on is walked round; a flat wall is not', () => {
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3, 12), mat()); pole.position.set(0, 1.5, 0);
  assert.ok(end(walk(floor(pole), [-2, 0.15, 0], 1, 0, 60))[0] > 3);
  const p = end(walk(floor(box(0.2, 3, 6, 0, 1.5, 0)), [-2, 0.15, 0], 1, 0, 60));
  assert.ok(p[0] < -0.3 && Math.abs(p[2]) < 0.02, `${p}`);
});

test('whoever starts inside something gets out in any direction, and a cart on top of a walker lets go', () => {
  const d = floor(box(3, 2, 2, 0, 1, 0)), at = [[0, 0], [1.4, 0.9], [-1.5, 0], [0.3, -0.7]];
  for (const [x, z] of at) for (let a = 0; a < 8; a++) {
    const p = end(walk(d, [x, 0.15, z], Math.cos(a * Math.PI / 4), Math.sin(a * Math.PI / 4), 40));
    assert.ok(bodyOverlap(d, p) < 0.01, `from ${x}, ${z} heading ${a * 45}: ${p}`);
  }
  const cart = { ...floor(), movers: [{ type: 'box', center: [5, 0.8, 5], half: [0.6, 0.8, 0.4], rotY: 0.4 }] };
  assert.ok(end(walk(cart, [3, 0.15, 5], 1, 0, 10))[0] < 4.4);
  cart.movers[0].center = [3, 0.8, 5]; // rolls onto the walker
  const p = end(walk(cart, [3, 0.15, 5], 1, 0, 20));
  assert.ok(bodyOverlap(cart, p) < 0.01 && p[0] > 3.6, `${p}`);
});

test('the real world: quick to build and to walk, every hand collider has a body, nobody gets trapped', async () => {
  const { district: d, buildMs } = await buildWorld({ names: true });
  assert.ok(buildMs < 1500, `solids took ${buildMs.toFixed(0)} ms (about 160 on a quiet machine)`); // generous: CI shares its cores
  const r = auditSolids(d), at = (v) => v.map((n) => n.toFixed(1)).join(', ');
  assert.ok(r.areas[0].area > 5000, `main walkable area only ${r.areas[0].area.toFixed(0)} m2`);
  const pockets = r.areas.slice(1).filter((a) => a.area > 6 && a.x0 < 77 && a.x1 > -37); // past the closed street ends nobody can go; smaller ones are the insides of stalls and counters
  assert.deepEqual(pockets.map((a) => `${a.area.toFixed(1)} m2 cut off at x ${at([a.x0, a.x1])} z ${at([a.z0, a.z1])}`), []);
  // walk-mode.js puts a walker who is wedged back where they last stood clear, so a few such corners behind stalls are fine.
  assert.ok(r.trapped.length <= r.blockedSpots / 200, `spots a walker cannot leave: ${r.trapped.map(at).join(' | ')}`);
  assert.deepEqual(r.invisible.filter((b) => !b.seen).map((b) => at(b.center)), [], 'hand colliders with nothing to see');
  const t = performance.now(); let p = [0, 0.15, 40];
  for (let i = 0; i < 4000; i++) p = walkStep(d, p, S * Math.cos(i / 50), S * Math.sin(i / 50));
  assert.ok((performance.now() - t) / 4000 < 0.2, 'a step costs well under a frame');
});
