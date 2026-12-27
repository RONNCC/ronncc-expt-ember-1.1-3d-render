import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groundAt, walkStep } from '../camera/walk.js';

// rects [x0, x1, z0, z1, y], same 2-triangle layout as the districts.
const district = (rects, colliders = []) => ({
  walkable: {
    positions: new Float32Array(rects.flatMap(([x0, x1, z0, z1, y]) => [x0, y, z0, x0, y, z1, x1, y, z1, x1, y, z0])),
    indices: new Uint32Array(rects.flatMap((_, i) => [0, 1, 2, 0, 2, 3].map((k) => i * 4 + k))),
  },
  colliders,
});
const box = (center, half, rotY = 0) => ({ type: 'box', center, half, rotY });
const near = (a, b, tol = 1e-5) => assert.ok(Math.abs(a - b) <= tol, `${a} != ${b}`);

test('groundAt picks the top reachable surface and interpolates slopes', () => {
  const d = district([[0, 4, 0, 4, 0], [0, 4, 0, 4, 3]]);
  near(groundAt(d.walkable, 1, 1), 3);
  near(groundAt(d.walkable, 1, 1, 0), 0);
  assert.equal(groundAt(d.walkable, 9, 1), null);
  const ramp = { positions: new Float32Array([0, 0, 0, 0, 0, 4, 4, 1, 0]), indices: new Uint32Array([0, 1, 2]) };
  near(groundAt(ramp, 2, 1), 0.5);
  assert.equal(groundAt(ramp, 3, 3), null);
});

test('crossing kerb rises and falls; the harbour seam is continuous', () => {
  const d = district([[0, 4, -33, -20, 0.15], [0, 4, -20, 0, 0.15], [0, 4, 0, 4, 0.02]]);
  let p = walkStep(d, [2, 0.02, 2], 0, -3);
  near(p[1], 0.15); near(p[2], -1);
  p = walkStep(d, p, 0, -22);
  near(p[2], -23); near(p[1], 0.15);
  near(walkStep(d, [2, 0.15, -1], 0, 3)[1], 0.02);
});

test('holes, water and tall steps stop the walker', () => {
  const d = district([[0, 2, 0, 2, 0.15], [3, 5, 0, 2, 0.15], [0, 2, 2, 4, 0.6], [0, 2, -2, 0, -0.3]]);
  const east = walkStep(d, [1, 0.15, 1], 3, 0); // gap x 2..3 is not jumped
  assert.ok(east[0] > 1.8 && east[0] <= 2 + 1e-5);
  for (const dz of [0.5, -0.5]) {
    const edge = [1, 0.15, dz > 0 ? 2 : 0];
    assert.equal(walkStep(d, edge, 0, dz), edge);
  }
});

test('boxes block without tunnelling, allow sliding, and ignore what ends underfoot', () => {
  const floor = [[-5, 5, -5, 5, 0.15]];
  const wall = district(floor, [box([1, 0.7, 0], [0.1, 0.55, 2])]);
  const stop = walkStep(wall, [0, 0.15, 0], 3, 0);
  assert.ok(stop[0] > 0.5 && stop[0] <= 0.65 + 1e-9, `${stop}`);
  const slid = walkStep(wall, [0, 0.15, 0], 2, 1);
  assert.ok(slid[0] <= 0.65 + 1e-9); near(slid[2], 1);
  const turned = district(floor, [box([1, 0.7, 0], [2, 0.55, 0.1], Math.PI / 2)]);
  assert.ok(walkStep(turned, [0, 0.15, 0], 3, 0)[0] < 0.66);
  const passable = district(floor, [box([1, -2, 0], [1, 2.15, 1]), box([1, 3, 0], [1, 0.5, 1])]); // deck top, overhead
  near(walkStep(passable, [0, 0.15, 0], 2, 0)[0], 2);
});
