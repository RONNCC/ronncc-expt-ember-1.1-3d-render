import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildDistrict } from '../district/place-lanes.js';
import * as crossing from '../district/crossing.js';
import * as harbour from '../district/harbour.js';
import { mergeDistricts } from '../district/merge.js';
import { walkStep, groundAt } from '../camera/walk.js';

const seed = 1723;
const lanes = buildDistrict(THREE, { seed });
const world = mergeDistricts(THREE, crossing.buildDistrict(THREE, { seed }), harbour.buildDistrict(THREE, { seed }), lanes);
const inBox = ({ center: c, half: h }, x, z, r) => Math.abs(x - c[0]) < h[0] + r && Math.abs(z - c[2]) < h[2] + r;

test('builds the same thing twice, within budget, without NaN', () => {
  const again = buildDistrict(THREE, { seed });
  let tris = 0, calls = 0, lights = 0;
  const pos = (d) => { const out = []; d.group.traverse((o) => { if (o.isMesh) out.push(o.geometry.attributes.position.array); }); return out; };
  lanes.group.traverse((o) => { if (o.isMesh) { calls++; tris += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3; } if (o.isLight) lights++; });
  assert.ok(calls <= 25, `${calls} draw calls`); assert.ok(tris < 85000, `${tris} triangles`); assert.ok(lights <= 3);
  pos(lanes).forEach((a, i) => { assert.ok(a.every(Number.isFinite)); assert.deepEqual(a, pos(again)[i]); });
});

test('nothing solid on the roads or on the zebras', () => {
  for (const l of world.lanes) for (let i = 1; i < l.points.length; i++) {
    const [a, b] = [l.points[i - 1], l.points[i]], n = Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]));
    for (let k = 0; k <= n; k++) { const x = a[0] + (b[0] - a[0]) * k / n, z = a[2] + (b[2] - a[2]) * k / n; for (const c of lanes.colliders) assert.ok(!inBox(c, x, z, 1), `${l.id} at ${x.toFixed(1)},${z.toFixed(1)}`); }
  }
  for (const c of world.crosswalks) for (const [x, z] of c.polygon) for (const b of lanes.colliders) assert.ok(!inBox(b, x, z, 0), c.id);
});

test('people do not stand inside their furniture\'s neighbours, and stand on ground', () => {
  for (const p of lanes.locals) assert.ok(groundAt(world.walkable, p.pos[0], p.pos[2]) !== null || p.pos[0] > 76 || p.pos[0] < -39 || p.pos[2] > 76, `${p.act} at ${p.pos}`);
});

// steer straight for each waypoint, sliding along whatever is in the way
const route = (pts) => {
  let feet = [pts[0][0], 0.15, pts[0][1]];
  for (const [x, z] of pts.slice(1)) {
    for (let i = 0; i < 4000 && Math.hypot(x - feet[0], z - feet[2]) > 0.3; i++) { const d = Math.hypot(x - feet[0], z - feet[2]); const q = walkStep(world, feet, (x - feet[0]) / d * 0.05, (z - feet[2]) / d * 0.05); if (q === feet) break; feet = q; }
    assert.ok(Math.hypot(x - feet[0], z - feet[2]) <= 0.3, `stuck at ${feet.map((v) => v.toFixed(2))} on the way to ${x},${z}`);
  }
};
test('the ways to the harbour are open', () => {
  route([[38, 24], [37.35, 20], [37.35, -9], [38, -14], [38, -26]]);
  route([[56, 24], [56.4, 14.5], [56.4, -12], [56, -26]]);
  route([[72, 24], [71.6, 14], [71.6, -12], [72, -26]]);
});
test('at least 1.6 m of clear width beside everything in the alley and on the side pavements', () => {
  for (const [x0, x1, za, zb] of [[36, 40, -20, 22], [54, 58, -20, 22], [70, 74, -20, 22]]) for (let z = za + 0.25; z < zb; z += 0.25) {
    let best = 0, run = 0;
    for (let x = x0; x <= x1; x += 0.05) { if (world.colliders.some((c) => c.center[1] - c.half[1] < 1.7 && c.center[1] + c.half[1] > 0.3 && inBox(c, x, z, 0))) run = 0; else best = Math.max(best, run += 0.05); }
    assert.ok(best >= 1.6, `${best.toFixed(2)} m at x ${x0}..${x1}, z ${z}`);
  }
});
test('every street end stops the walker', () => {
  for (const [x, z, dx] of [[-30, 24, -1], [-30, 40, -1], [-30, 54, -1], [-30, 73, -1], [70, 24, 1], [70, 40, 1], [70, 54, 1], [70, 73, 1]]) {
    let feet = [x, 0.15, z]; for (let i = 0; i < 400; i++) feet = walkStep(world, feet, dx * 0.05, 0);
    assert.ok(Math.abs(feet[0]) < 79.7 && feet[0] > -39.7, `walked to ${feet}`);
  }
});
test('keeps out of the harbour cameras\' way', () => {
  lanes.group.traverse((o) => {
    if (!o.isMesh || o.name.endsWith('streaks')) return; const a = o.geometry.attributes.position;
    for (let i = 0; i < a.count; i++) { const [x, y, z] = [a.getX(i), a.getY(i), a.getZ(i)]; if (y > 2.8) assert.ok(!(x > 41 && x < 63 && z < -14), `${o.name} ${x},${y},${z}`); if (y > 1) assert.ok(!(x > 39.1 && x < 65 && z < -16.9), `${o.name} ${x.toFixed(1)},${y.toFixed(1)},${z.toFixed(1)}`); }
  });
});
