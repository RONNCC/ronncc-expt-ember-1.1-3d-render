import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildDistrict, PIERS, FERRY } from '../district/harbour.js';
import { createSystem, createView, ferryAt, ferryState, sisterX, SISTER_Z, PERIOD } from '../actors/ferry.js';

test('buildDistrict shape matches the district contract', () => {
  const d = buildDistrict(THREE, { seed: 1723 });
  assert.ok(d.group.isObject3D);
  for (const k of ['lanes', 'crosswalks', 'signals', 'colliders']) assert.ok(Array.isArray(d[k]), k);
  const { positions, indices } = d.walkable;
  assert.ok(positions instanceof Float32Array && indices instanceof Uint32Array && indices.length % 3 === 0);
  assert.ok(Math.max(...indices) < positions.length / 3);
  // Promenade reaches the crossing's north edge (z=-20) so the two walkables can join.
  let zmax = -Infinity; for (let i = 2; i < positions.length; i += 3) zmax = Math.max(zmax, positions[i]);
  assert.equal(zmax, -20);
  for (const c of d.colliders) assert.ok(c.type === 'box' && c.center.length === 3 && c.half.length === 3);
  for (const v of Object.values(d.anchors)) assert.ok(v.length === 3 && v.every(Number.isFinite));
  assert.ok(Array.isArray(d.spawns.pedestrians) && d.spawns.pedestrians.length > 0);
  assert.deepEqual(buildDistrict(THREE, { seed: 1723 }).walkable.positions, positions);
});

test('ferry snapshots deterministic and seekable', () => {
  const run = () => { const sys = createSystem(), sim = { t: 0 }, out = []; sys.init(sim); for (let f = 0; f < 3600; f++) { sim.t = f / 60; sys.step(sim, 1 / 60); out.push(JSON.stringify(sys.snapshot(sim))); } return out; };
  const a = run(); assert.deepEqual(a, run());
  assert.equal(JSON.stringify([ferryState(37.5)]), a[2250]);
  for (const s of a.map((x) => JSON.parse(x)[0])) {
    assert.equal(s.kind, 'ferry'); assert.ok(s.a[0] >= 0 && s.a[0] <= 1 + 1e-9 && s.a[3] === 0);
    assert.ok(Math.abs(Math.hypot(...s.quat) - 1) < 1e-9);
  }
});

// 2D SAT: ferry OBB vs axis-aligned pier rect.
function overlaps(f, [x0, x1, z0, z1]) {
  const [hx, hz] = f.heading, hl = FERRY.len / 2, hb = FERRY.beam / 2;
  const corners = [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([a, b]) => [f.pos[0] + hx * hl * a - hz * hb * b, f.pos[1] + hz * hl * a + hx * hb * b]);
  const rect = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
  for (const ax of [[1, 0], [0, 1], [hx, hz], [-hz, hx]]) {
    const pr = (ps) => ps.map(([x, z]) => x * ax[0] + z * ax[1]);
    const a = pr(corners), b = pr(rect);
    if (Math.max(...a) < Math.min(...b) || Math.max(...b) < Math.min(...a)) return false;
  }
  return true;
}

test('ferry never intersects piers, stays in water, and dwells at both berths', () => {
  let docked = 0, berths = new Set(), moving = 0;
  for (let f = 0; f <= PERIOD * 30; f++) {
    const s = ferryAt(f / 30);
    for (const [name, r] of Object.entries(PIERS)) assert.ok(!overlaps(s, r), `t=${f / 30} hits ${name} pier`);
    assert.ok(s.pos[1] < -34 - FERRY.beam / 2 && s.pos[1] > -438 + FERRY.beam / 2, `t=${f / 30} out of water`);
    assert.ok(Math.hypot(s.pos[0] - sisterX(f / 30), s.pos[1] - SISTER_Z) > 45, `t=${f / 30} too near the sister boat`);
    if (s.docked) { docked++; berths.add(s.pos.join()); assert.equal(s.speed, 0); } else moving++;
  }
  assert.ok(docked > 30 * 10 && moving > docked);
  assert.equal(berths.size, 2);
});

test('ferry view applies tape state', () => {
  const v = createView(THREE, null, { seed: 1723 });
  const s = ferryState(10);
  v.apply(new Map([[s.id, s]]), 10);
  assert.deepEqual(v.group.children[0].position.toArray(), s.pos);
});
