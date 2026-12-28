// Shops of the neon frontage (walkers only): contract, budget, the pavement in front stays open, people stand clear of the goods.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
globalThis.__walkPage = true;
const { PLACES } = await import('../district/places.js'), place = await import('../district/place-shops.js'), crossing = await import('../district/crossing.js'), neon = await import('../district/neon-street.js');
const { mergeDistricts } = await import('../district/merge.js'), { walkStep, groundAt } = await import('../camera/walk.js'), { solidsFor } = await import('../camera/solids.js');
const d = place.buildDistrict(THREE, { seed: 1723 });

test('walkers get the place; budget, no Light objects, deterministic', () => {
  assert.ok(PLACES.some((p) => p.buildDistrict === place.buildDistrict));
  let calls = 0; d.group.traverse((o) => { assert.ok(!o.isLight); if (o.isMesh || o.isPoints) calls++; });
  console.log(`${d.stats.triangles} triangles, ${calls} draws, ${d.locals.length} people`);
  assert.ok(calls <= 12, `${calls} draws`); assert.ok(d.stats.triangles < 60000, `${d.stats.triangles} triangles`); assert.ok(d.locals.length <= 8);
  assert.deepEqual(place.buildDistrict(THREE, { seed: 1723 }).locals, d.locals);
});

test('nothing below head height stands past the shop line', () => {
  d.group.traverse((o) => { if (!o.isMesh || /contact|halo|wet|pavementLight/.test(o.name)) return; // the wine shop's shelves on the main road stay within its booth
    const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); assert.ok(Number.isFinite(x + y + z), o.name); if (z < 30) { assert.ok(x > -11.5 && x < -7.9 && z > 22.2 && z < 22.5, `${o.name} at ${x}, ${z}`); continue; } assert.ok(x > -25.6 && x < -8.2, `${o.name} at x ${x}`); assert.ok(z < 53.6, `${o.name} at z ${z}`); if (y > 0.3 && y < 1.9 && z > 53.45) assert.fail(`${o.name} in the way at ${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)}`); } });
});

test('one can walk along the fronts and step up to them', () => {
  const world = mergeDistricts(THREE, crossing.buildDistrict(THREE, { seed: 1723 }), neon.buildDistrict(THREE, { seed: 1723 }), d); world.solids = solidsFor(world);
  const go = (from, to, tol = 0.4) => { let p = [from[0], groundAt(world.walkable, from[0], from[1]), from[1]]; for (let i = 0; i < 3000 && Math.hypot(to[0] - p[0], to[1] - p[2]) > tol; i++) { const dx = to[0] - p[0], dz = to[1] - p[2], l = Math.hypot(dx, dz), q = walkStep(world, p, dx / l * 0.1, dz / l * 0.1); if (q === p) break; p = q; } assert.ok(Math.hypot(to[0] - p[0], to[1] - p[2]) <= tol, `${from} -> ${to} stops at ${p.map((v) => v.toFixed(1))}`); };
  go([-7, 54.6], [-26, 54.6]); go([-15.2, 54.6], [-14.7, 53.3]); go([-20, 54.4], [-19.3, 53.6]);
});
