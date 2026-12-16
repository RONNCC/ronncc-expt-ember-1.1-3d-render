// District lane (L2): contract shape, lane/collider clearance, crosswalk/walkable overlap, navmesh paths.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildDistrict } from '../district/crossing.js';
import { buildNavMesh } from '../district/navmesh.js';

const d = buildDistrict(THREE, { seed: 1723 });
const inBox = (c, x, z, pad) => Math.abs(x - c.center[0]) < c.half[0] + pad && Math.abs(z - c.center[2]) < c.half[2] + pad;

test('returns every contract field', () => {
  for (const k of ['group', 'walkable', 'lanes', 'tramTrack', 'crosswalks', 'signals', 'spawns', 'colliders', 'anchors']) assert.ok(d[k], k);
  assert.ok(d.walkable.positions instanceof Float32Array && d.walkable.indices instanceof Uint32Array);
  assert.ok(d.lanes.length >= 4);
  for (const l of d.lanes) assert.ok(l.id && l.points.length >= 2 && l.width > 0 && l.speedLimit > 0 && l.oneWay === true, l.id);
  assert.equal(d.tramTrack.loop, true);
  assert.ok(d.tramTrack.points.every(p => p.length === 3));
  const surf = d.tramTrack.points.filter(p => p[1] === 0);
  assert.ok(surf.every(p => p[2] === 60.6), 'surface track on z=60.6');
  assert.ok(Math.min(...surf.map(p => p[0])) <= -36 && Math.max(...surf.map(p => p[0])) >= 76, 'track reaches portals at district edges');
  const sigIds = new Set(d.signals.map(s => s.id));
  for (const s of d.signals) {
    assert.equal(s.pos.length, 3);
    assert.ok(s.cycle.every(c => ['walk', 'dont', 'carGo', 'carStop'].includes(c.state) && c.dur > 0));
    assert.equal(s.cycle.reduce((a, c) => a + c.dur, 0), 30, `${s.id} 30 s cycle`);
  }
  for (const cw of d.crosswalks) assert.ok(sigIds.has(cw.signalId) && cw.polygon.length >= 3 && cw.crossesLanes.length, cw.id);
  assert.ok(d.spawns.pedestrians.length && d.spawns.vehicles.every(id => d.lanes.some(l => l.id === id)));
  assert.ok(d.colliders.every(c => c.type === 'box' && c.center.length === 3 && c.half.length === 3));
  assert.deepEqual(d.anchors.shopDoor, [18.4, 0, 53.4]);
  assert.deepEqual(d.anchors['crossing.zebra'], [14, 0.02, 32]);
  assert.deepEqual(d.anchors.alley, [38, 0, 32]);
});

test('ped and car signals never both permit the same crossing', () => {
  const state = (s, t) => { let u = t % 30; for (const c of s.cycle) { if (u < c.dur) return c.state; u -= c.dur; } };
  const sig = Object.fromEntries(d.signals.map(s => [s.id, s]));
  for (const [ped, car] of [['sig.main.ped', 'sig.main.car'], ['sig.side.ped', 'sig.side.car'], ['sig.tram.ped', 'sig.tram.car']])
    for (let t = 0; t < 30; t += 0.25) assert.ok(!(state(sig[ped], t) === 'walk' && state(sig[car], t) === 'carGo'), `${ped} vs ${car} at ${t}`);
});

test('lanes do not intersect buildings or any collider', () => {
  for (const l of d.lanes) for (let i = 1; i < l.points.length; i++) {
    const [a, b] = [l.points[i - 1], l.points[i]], n = Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) / 0.5);
    for (let k = 0; k <= n; k++) {
      const x = a[0] + (b[0] - a[0]) * k / n, z = a[2] + (b[2] - a[2]) * k / n;
      const hit = d.colliders.find(c => inBox(c, x, z, l.width / 2));
      assert.ok(!hit, `${l.id} at (${x.toFixed(1)},${z.toFixed(1)}) hits collider at ${hit && hit.center}`);
    }
  }
  for (let x = -34; x <= 74; x += 0.5) assert.ok(!d.colliders.some(c => inBox(c, x, 60.6, 1.3)), `tram clear at x=${x}`);
});

test('crosswalk polygons overlap the walkable mesh', () => {
  const { positions: P, indices: I } = d.walkable;
  const inTri = (x, z, t) => {
    const v = [0, 1, 2].map(k => [P[I[t * 3 + k] * 3], P[I[t * 3 + k] * 3 + 2]]);
    const s = (p, q, r) => (p[0] - r[0]) * (q[1] - r[1]) - (q[0] - r[0]) * (p[1] - r[1]);
    const d1 = s([x, z], v[0], v[1]), d2 = s([x, z], v[1], v[2]), d3 = s([x, z], v[2], v[0]);
    return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
  };
  for (const cw of d.crosswalks) {
    const cx = cw.polygon.reduce((a, p) => a + p[0], 0) / cw.polygon.length, cz = cw.polygon.reduce((a, p) => a + p[1], 0) / cw.polygon.length;
    let found = false;
    for (let t = 0; t < I.length / 3 && !found; t++) found = inTri(cx, cz, t);
    assert.ok(found, cw.id);
    const xs = cw.polygon.map(p => p[0]), zs = cw.polygon.map(p => p[1]);
    const lx = Math.max(...xs) - Math.min(...xs), lz = Math.max(...zs) - Math.min(...zs);
    assert.ok(Math.max(lx, lz) > Math.min(lx, lz), `${cw.id} longer across the road`);
  }
});

test('triangle budget < 300k', () => {
  let tris = 0;
  d.group.traverse(o => { if (o.isMesh) tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; });
  assert.ok(tris > 1000 && tris < 300000, `tris=${tris}`);
});

test('navmesh: paths across every crosswalk; deterministic random points', async () => {
  const nav = await buildNavMesh(d.walkable);
  const via = (path, x0, x1, z0, z1) => path.slice(1).some((q, i) => {
    const p = path[i];
    for (let k = 0; k <= 20; k++) {
      const x = p[0] + (q[0] - p[0]) * k / 20, z = p[2] + (q[2] - p[2]) * k / 20;
      if (x >= x0 && x <= x1 && z >= z0 && z <= z1) return true;
    }
    return false;
  });
  const len = (p) => p.slice(1).reduce((a, q, i) => a + Math.hypot(q[0] - p[i][0], q[2] - p[i][2]), 0);
  // north sidewalk -> south sidewalk over the hero zebra
  const p1 = nav.findPath([14, 0.15, 23.5], [14, 0.15, 40]);
  assert.ok(p1.length >= 2 && len(p1) > 10 && via(p1, 11, 17, 27, 37), JSON.stringify(p1));
  assert.ok(Math.hypot(p1.at(-1)[0] - 14, p1.at(-1)[2] - 40) < 0.6, 'reaches target');
  // side street: west sidewalk -> east sidewalk via cw.side
  const p2 = nav.findPath([56, 0.15, 5], [72, 0.15, 5]);
  assert.ok(via(p2, 58, 70, 15.5, 20.5) && Math.hypot(p2.at(-1)[0] - 72, p2.at(-1)[2] - 5) < 0.6, JSON.stringify(p2));
  // north alley -> day row: cw.east, plaza, cw.tram
  const p3 = nav.findPath([38, 0.15, 5], [20, 0.15, 72]);
  assert.ok(via(p3, 33, 37, 57, 65) && Math.hypot(p3.at(-1)[0] - 20, p3.at(-1)[2] - 72) < 0.6, JSON.stringify(p3));
  const cp = nav.closestPoint([14, 5, 32]);
  assert.ok(Math.abs(cp[0] - 14) < 0.01 && Math.abs(cp[1] - 0.02) < 0.15 && Math.abs(cp[2] - 32) < 0.01, `closest ${cp}`);
  const mk = (s) => () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
  const [r1, r2] = [mk(7), mk(7)];
  for (let i = 0; i < 50; i++) {
    const a = nav.randomPoint(r1), b = nav.randomPoint(r2);
    assert.deepEqual(a, b);
    assert.ok(a[0] >= -40 && a[0] <= 80 && a[2] >= -20 && a[2] <= 90 && a[1] < 0.3, `${a}`);
  }
});
