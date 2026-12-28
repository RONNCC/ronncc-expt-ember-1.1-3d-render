// Tram street place: contract, keep-outs of the opening shots and the tram, open routes on foot.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import * as crossing from '../district/crossing.js';
import * as place from '../district/place-tramstreet.js';
import { mergeDistricts } from '../district/merge.js';
import { walkStep, groundAt } from '../camera/walk.js';

const d = place.buildDistrict(THREE, { seed: 1723 }), base = crossing.buildDistrict(THREE, { seed: 1723 });
const world = mergeDistricts(THREE, base, d);
const SKIP = /contact|halo|wet|steam|pavementLight|pigeon|fish/;
const verts = (fn) => d.group.traverse((o) => { if (!o.isMesh || SKIP.test(o.name)) return; const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i++) fn(p.getX(i), p.getY(i), p.getZ(i), o.name); });

test('contract, budget, no Light objects', () => {
  let calls = 0; d.group.traverse((o) => { assert.ok(!o.isLight, 'the player adds its own neon only while no district has lights'); if (o.isMesh || o.isPoints) calls++; });
  assert.ok(calls <= 25, `${calls} draw calls`);
  assert.ok(d.stats.triangles < 100000, `${d.stats.triangles} triangles`);
  for (const l of d.locals) assert.ok(l.act && l.look && l.pos.every(Number.isFinite) && Number.isFinite(l.yaw));
  d.update(3.7);
  const again = place.buildDistrict(THREE, { seed: 1723 }); assert.deepEqual(again.locals, d.locals);
});

test('tram lane, tram shot and map stay clear', () => {
  verts((x, y, z, n) => {
    assert.ok(Number.isFinite(x + y + z), n);
    assert.ok(z < 58.4 || z > 62.8 || y > 6.5, `${n} in the tram's way at ${x.toFixed(1)}, ${z.toFixed(1)}`);
    assert.ok(!(x > -5 && x < 30 && z > 50 && z < 60 && y > 1), `${n} in the tram shot at ${x.toFixed(1)}, ${y.toFixed(1)}, ${z.toFixed(1)}`);
    assert.ok(!(x > 2 && x < 28 && z > 18 && z < 42), `${n} in the crossing shot`);
    assert.ok(Math.hypot(x - 39, z - 43.8) > 2.5, `${n} by the map at ${x.toFixed(1)}, ${z.toFixed(1)}`);
  });
  for (const l of d.locals) assert.ok((l.pos[2] <= 55.5 || l.pos[2] >= 66.4) && Math.hypot(l.pos[0] - 39, l.pos[2] - 43.8) > 2.5, `${l.act} at ${l.pos}`);
});

test('solids do not stand inside the buildings', () => {
  const walls = base.colliders.filter((c) => c.half[0] * c.half[2] > 6);
  for (const c of d.colliders) for (const w of walls) {
    const e = Math.min(c.half[0], c.half[2]); // the thin side is enough, whatever the turn
    assert.ok(Math.abs(c.center[0] - w.center[0]) > w.half[0] + e - 0.15 || Math.abs(c.center[2] - w.center[2]) > w.half[2] + e - 0.15, `${c.center} in ${w.center}`);
  }
});

// Three walkers abreast (2 m) follow the legs; each may slide round a corner but must arrive.
const ROUTE = [[34, 44], [30, 54], [35, 56.5], [35, 66], [35, 71], [27, 71], [18, 74]];
test('the way from the plaza to the fruit stall is open 2 m wide', () => {
  for (const c of d.colliders) for (let i = 0; i + 1 < ROUTE.length; i++) {
    const [[ax, az], [bx, bz]] = [ROUTE[i], ROUTE[i + 1]], n = 60;
    for (let k = 0; k <= n; k++) {
      const x = ax + (bx - ax) * k / n - c.center[0], z = az + (bz - az) * k / n - c.center[2], q = Math.cos(c.rotY), s = Math.sin(c.rotY);
      const gap = Math.hypot(Math.max(0, Math.abs(q * x - s * z) - c.half[0]), Math.max(0, Math.abs(s * x + q * z) - c.half[2]));
      assert.ok(gap > 1, `collider at ${c.center} is ${gap.toFixed(2)} m from the way`);
    }
  }
});

test('one can walk the market, the lane behind it, the stop and the frontage', () => {
  const go = (from, to, tol = 1.2) => {
    let p = [from[0], groundAt(world.walkable, from[0], from[1]), from[1]];
    for (let i = 0; i < 4000 && Math.hypot(to[0] - p[0], to[1] - p[2]) > tol; i++) { const dx = to[0] - p[0], dz = to[1] - p[2], l = Math.hypot(dx, dz); const q = walkStep(world, p, dx / l * 0.1, dz / l * 0.1); if (q === p) break; p = q; }
    assert.ok(Math.hypot(to[0] - p[0], to[1] - p[2]) <= tol, `${from} -> ${to} stops at ${p.map((v) => v.toFixed(1))}`);
  };
  for (let i = 0; i + 1 < ROUTE.length; i++) go(ROUTE[i], ROUTE[i + 1], 0.3);
  go([-38, 71], [78, 71]); go([78, 73.5], [-38, 73.5]);
  go([38.5, 74.5], [38.4, 78.4]); go([38.4, 78.4], [31, 78.4]); go([-26.8, 74.5], [-26.8, 78.4]); // between stalls to the shop doors
  go([44.5, 54.0], [76, 54.0]); go([-7, 54.2], [-38, 54.2]);
  go([32, 47], [38.2, 47.4]); go([22.5, 70], [22.2, 67.6]);
});
