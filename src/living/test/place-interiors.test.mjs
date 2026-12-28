// Tea house: contract, budget, and on foot through the open door, round the room and out again, with the solids the walk uses.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import * as place from '../district/place-interiors.js';
import { walkStep, groundAt, bodyOverlap } from '../camera/walk.js';
import { buildWorld } from '../qa/world.mjs';
import { touching } from '../qa/walk-route.mjs';

const d = place.buildDistrict(THREE, { seed: 1723 }), { district: world } = await buildWorld({ names: true });
const { x0, z0, w, d: deep, floor } = place.ROOM, at = (x, z) => [x0 + x, z0 + z];

test('contract, budget, no Light objects, same people every time', () => {
  let calls = 0; d.group.traverse((o) => { assert.ok(!o.isLight); if (o.isMesh || o.isPoints) calls++; if (o.isMesh) for (const v of o.geometry.attributes.position.array) assert.ok(Number.isFinite(v), o.name); });
  assert.ok(calls <= 20, `${calls} draw calls`); assert.ok(d.stats.triangles < 60000, `${d.stats.triangles} triangles`); assert.ok(d.locals.length <= 25);
  for (const l of d.locals) assert.ok(l.act && l.look && l.pos.every(Number.isFinite) && Number.isFinite(l.yaw));
  d.update(3.7); assert.deepEqual(place.buildDistrict(THREE, { seed: 1723 }).locals, d.locals);
});

// local metres: west of the door, over the step, along the booths, down the mirror side, past the hatch, along the counter, round the tables, out
const LOOP = [[-2.5, 2.25], [0.6, 2.25], [1.2, 1.95], [6.1, 1.95], [6.3, 3.2], [6.2, 5.2], [5.6, 5.7], [4.7, 4.7], [0.8, 4.65], [0.8, 2.6], [0.6, 2.25], [-2.5, 2.25]];
test('one can walk in, round the room and out, at a walk and with small strides', () => {
  for (const len of [0.1, 0.03]) {
    const [sx, sz] = at(...LOOP[0]); let p = [sx, groundAt(world.walkable, sx, sz), sz], inside = 0;
    for (const leg of LOOP.slice(1)) {
      const to = at(...leg);
      for (let i = 0; i < 12 / len && Math.hypot(to[0] - p[0], to[1] - p[2]) > 0.25; i++) {
        const dx = to[0] - p[0], dz = to[1] - p[2], l = Math.hypot(dx, dz); p = walkStep(world, p, dx / l * len, dz / l * len);
        if (p[0] > x0 + 0.5) { inside++; assert.ok(Math.abs(p[1] - 0.15 - floor) < 1e-4, 'on the tiles'); }
        assert.ok(bodyOverlap(world, p) < 0.02);
      }
      assert.ok(Math.hypot(to[0] - p[0], to[1] - p[2]) <= 0.25, `stopped before ${leg} at ${(p[0] - x0).toFixed(2)}, ${(p[2] - z0).toFixed(2)}: ${touching(world, p[0], p[2])}`);
    }
    assert.ok(inside > 50 && p[0] < x0);
  }
});

test('the door is at least 1.2 m wide, the glass and the walls are solid', () => {
  const free = []; for (let z = z0 + 1; z < z0 + 3.6; z += 0.05) if (world.solids.sample(x0 + 0.06, z) > 0.05) free.push(z);
  assert.ok(free.length * 0.05 >= 1.2, `${(free.length * 0.05).toFixed(2)} m`); assert.ok(free.at(-1) - free[0] < free.length * 0.05 + 0.01, 'one opening');
  for (const [from, dir] of [[at(4, -1.5), [0, 1]], [at(-1.4, 5.9), [1, 0]], [at(6.2, 1.95), [0, -1]], [at(6.2, 5.2), [0, 1]]]) {
    let p = [from[0], groundAt(world.walkable, ...from), from[1]]; const was = p[0] > x0 && p[2] > z0;
    for (let i = 0; i < 60; i++) p = walkStep(world, p, dir[0] * 0.1, dir[1] * 0.1);
    assert.equal(p[0] > x0 && p[0] < x0 + w && p[2] > z0 && p[2] < z0 + deep, was, `through a wall from ${from} to ${p}`);
    assert.ok(p[2] < z0 + place.ROOM.back);
  }
});

test('nobody sits in anybody, and the waiter has room', () => {
  const L = d.locals.filter((l) => !l.path); for (const a of L) for (const b of L) if (a !== b) assert.ok(Math.hypot(a.pos[0] - b.pos[0], a.pos[2] - b.pos[2]) > 0.42, `${a.act} and ${b.act}`);
  const { path } = d.locals.find((l) => l.path);
  for (let i = 0; i + 1 < path.length; i++) for (let k = 0; k <= 20; k++) { const x = path[i][0] + (path[i + 1][0] - path[i][0]) * k / 20, z = path[i][1] + (path[i + 1][1] - path[i][1]) * k / 20; assert.ok(world.solids.sample(x, z) > 0.25, `${(x - x0).toFixed(1)}, ${(z - z0).toFixed(1)}: ${touching(world, x, z)}`); }
});
