// Main road pavements: budget, keep-outs, and a way at least 1.8 m wide past everything.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import * as crossing from '../district/crossing.js';
import * as laneMod from '../district/place-lanes.js';
import * as place from '../district/place-mainroad.js';
import { mergeDistricts } from '../district/merge.js';
import { groundAt } from '../camera/walk.js';

const opt = { seed: 1723 }, d = place.buildDistrict(THREE, opt), base = crossing.buildDistrict(THREE, opt), lanes = laneMod.buildDistrict(THREE, opt);
const world = mergeDistricts(THREE, base, lanes, d);
const verts = (fn) => d.group.traverse((o) => { if (!o.isMesh || /pool|streaks|halos|steam|drips/.test(o.name)) return; const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i++) fn(p.getX(i), p.getY(i), p.getZ(i), o.name); });

test('budget, no lights, same twice', () => {
  let tris = 0, calls = 0; d.group.traverse((o) => { assert.ok(!o.isLight); if (o.isMesh) { calls++; tris += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3; } });
  console.log(`${tris} triangles, ${calls} draws, ${d.locals.length} people`);
  assert.ok(tris <= 62000, `${tris} triangles`); assert.ok(calls <= 20, `${calls} draws`); assert.ok(d.locals.length <= 25, `${d.locals.length} people`);
  assert.deepEqual(place.buildDistrict(THREE, opt).locals, d.locals);
});
test('off the carriageway, the zebras and out of the shots', () => {
  verts((x, y, z, n) => {
    const at = `${n} at ${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)}`;
    assert.ok(Number.isFinite(x + y + z), n); assert.ok(z < 26 || z > 38, `on the road: ${at}`);
    assert.ok(x < 2 || x > 28, `crossing shot: ${at}`); assert.ok(z < 42.2 && z > 21.8, at);
    assert.ok(!(z > 24.5 && z < 39.5 && ((x > 10.5 && x < 17.5) || (x > 34.5 && x < 41.5))), `at a zebra: ${at}`); assert.ok(Math.hypot(x - 39, z - 43.8) > 2.5, at);
  });
  for (const l of d.locals) assert.notEqual(groundAt(world.walkable, l.pos[0], l.pos[2]), null, `${l.act} at ${l.pos}`);
});
test('at least 1.8 m clear beside every thing, 1.2 m beside every person', () => {
  const people = d.locals.filter((l) => !l.path).map((l) => ({ center: [l.pos[0], 1, l.pos[2]], half: [0.25, 0.8, 0.25] }));
  for (const [set, need] of [[world.colliders, 1.8], [[...world.colliders, ...people], 1.2]]) for (const [z0, z1] of [[22, 26], [38, 42]]) for (let x = -35; x < 76; x += 0.1) {
    if (z0 === 22 && x > 58 && x < 70) continue;
    let best = 0, run = 0; for (let z = z0; z < z1; z += 0.02) { if (set.some((c) => c.center[1] - c.half[1] < 1.7 && c.center[1] + c.half[1] > 0.3 && Math.abs(x - c.center[0]) < c.half[0] && Math.abs(z - c.center[2]) < c.half[2])) run = 0; else best = Math.max(best, run += 0.02); }
    assert.ok(best >= need - 0.03, `${best.toFixed(2)} m of ${need} at x ${x.toFixed(1)}, z ${z0}..${z1}`);
  }
});
