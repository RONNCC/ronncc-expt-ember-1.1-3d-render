import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import * as crossing from '../district/crossing.js';
import * as harbour from '../district/harbour.js';
import { mergeDistricts } from '../district/merge.js';
import { buildDistrict } from '../district/place-harbourfront.js';
import { evalShot } from '../camera/shot.js';
import { groundAt, walkStep } from '../camera/walk.js';
import { solidsFor } from '../camera/solids.js';

const place = buildDistrict(THREE, { seed: 1723 });
place.group.updateMatrixWorld(true);
const world = mergeDistricts(THREE, crossing.buildDistrict(THREE, { seed: 1723 }), harbour.buildDistrict(THREE, { seed: 1723 }), buildDistrict(THREE, { seed: 1723 }));
world.solids = solidsFor(world); // as the walk has it

// every triangle of the place in world space (instances expanded), one flat array per mesh
function* meshes() {
  const m = new THREE.Matrix4(), v = new THREE.Vector3();
  // the wet-ground streaks are placed by their shader, flat on the paving, and are gone above eye height
  const list = []; place.group.traverse((o) => { if (o.isMesh && !o.name.endsWith('.streaks')) list.push(o); });
  for (const o of list) for (let i = 0; i < (o.isInstancedMesh ? o.count : 1); i++) {
    if (o.isInstancedMesh) { o.getMatrixAt(i, m); m.premultiply(o.matrixWorld); } else m.copy(o.matrixWorld);
    const p = o.geometry.attributes.position, out = new Float32Array(p.count * 3);
    for (let k = 0; k < p.count; k++) v.fromBufferAttribute(p, k).applyMatrix4(m).toArray(out, k * 3);
    yield [o.name, out];
  }
}

test('budget: draw calls, triangles, lights', () => {
  let calls = 0, tris = 0, lights = 0;
  place.group.traverse((o) => { if (o.isMesh || o.isPoints) calls++; if (o.isMesh) tris += o.geometry.attributes.position.count / 3 * (o.isInstancedMesh ? o.count : 1); if (o.isLight) lights++; });
  console.log({ calls, tris, lights, colliders: place.colliders.length, locals: place.locals.length });
  assert.ok(calls <= 25 && tris <= 72000 && lights <= 3);
});

test('low in front of the opening harbour shot, nothing tall by its camera path', () => {
  const bad = new Map();
  const note = (rule, name, x, y, z) => { const k = `${rule} ${name} x${Math.round(x)} z${Math.round(z)}`; if (!bad.has(k) || bad.get(k) < y) bad.set(k, +y.toFixed(2)); };
  const check = (name, x, y, z) => {
    if (x > 20 && x < 85 && z < -22 && y > 2.8) note('low', name, x, y, z);
    if (Math.hypot(z + 21.2, ((x + 34) % 16 + 24) % 16 - 8) < 0.25) return; // the enamel on harbour.js' own lamp posts (x -34 + 16 k), which stand there anyway
    if (x > 39.1 && x < 64.9 && z > -24.9 && z < -14.4 && y > 1) note('path', name, x, y, z); // 4 m round x 43.1..60.9, z -18.4..-20.9
  };
  for (const [name, p] of meshes()) for (let i = 0; i < p.length; i += 3) check(name, p[i], p[i + 1], p[i + 2]);
  for (const l of place.locals) for (const [x, z] of l.path ?? [[l.pos[0], l.pos[2]]]) check(`local ${l.act}`, x, 1.85, z);
  assert.deepEqual([...bad], []);
});

test('outside the frame of the opening harbour shot', () => {
  const shot = JSON.parse(readFileSync(new URL('../shots/opening_harbour.json', import.meta.url)));
  const cam = new THREE.PerspectiveCamera(39, 2, 0.05, 900), vp = new THREE.Matrix4(), seen = new Map();
  const people = place.locals.flatMap((l) => (l.path ?? [[l.pos[0], l.pos[2]]]).map(([x, z]) => new Float32Array([x - 0.4, 0, z, x + 0.4, 0, z, x, 1.9, z])));
  const all = [...meshes(), ...people.map((p) => ['local', p])];
  for (let t = 0; t <= shot.t1 + 1e-6; t += shot.t1 / 12) {
    place.update(t);
    const s = evalShot(shot, t, null); cam.position.set(...s.pos); cam.fov = s.fov * 1.02; cam.updateProjectionMatrix(); cam.lookAt(...s.target); cam.updateMatrixWorld();
    const e = vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).elements, c = new Float64Array(12);
    for (const [name, p] of all) for (let i = 0; i < p.length; i += 9) {
      for (let k = 0; k < 3; k++) { const x = p[i + k * 3], y = p[i + k * 3 + 1] + (name.includes('sampan') ? 0.35 : 0), z = p[i + k * 3 + 2]; for (let r = 0; r < 4; r++) c[k * 4 + r] = e[r] * x + e[4 + r] * y + e[8 + r] * z + e[12 + r]; }
      const out = (f) => f(0) && f(4) && f(8);
      if (out((k) => c[k] < -c[k + 3]) || out((k) => c[k] > c[k + 3]) || out((k) => c[k + 1] < -c[k + 3]) || out((k) => c[k + 1] > c[k + 3]) || out((k) => c[k + 3] < 0)) continue;
      // the head of the pier, 100 m off at the left edge for the first moments: unlit things under 1 m on its deck
      if (p[i] < -21 && p[i + 2] < -84 && Math.max(p[i + 1], p[i + 4], p[i + 7]) < 1.05 && !/glow|sign|pool/.test(name)) continue;
      const k = `${name} x${Math.round(p[i])} z${Math.round(p[i + 2])}`; seen.set(k, Math.max(seen.get(k) ?? -9, p[i + 1]));
    }
  }
  assert.deepEqual([...seen].slice(0, 20), []);
});

const ROUTE = [[38, -20], [38, -26], [-26, -34], [-26, -88]]; // the third leg grazes harbour.js' quay rail for its last 3 m
test('the way from the alley to the pier end is open, 2 m wide', () => {
  const boxes = [...world.colliders.filter((c) => c.center[1] + c.half[1] > 0.3)];
  const mine = new Set(place.colliders.map((c) => c.center.join()));
  for (let s = 0; s + 1 < ROUTE.length; s++) for (let u = 0; u <= 1; u += 0.004) {
    const x = ROUTE[s][0] + (ROUTE[s + 1][0] - ROUTE[s][0]) * u, z = ROUTE[s][1] + (ROUTE[s + 1][1] - ROUTE[s][1]) * u;
    assert.notEqual(groundAt(world.walkable, x, z), null, `no ground at ${x},${z}`);
    for (const c of boxes) {
      if (!mine.has(c.center.join())) continue; // harbour.js' own quay rail runs along the last metres
      const co = Math.cos(c.rotY ?? 0), si = Math.sin(c.rotY ?? 0), dx = x - c.center[0], dz = z - c.center[2];
      const d = Math.hypot(Math.max(Math.abs(co * dx - si * dz) - c.half[0], 0), Math.max(Math.abs(si * dx + co * dz) - c.half[2], 0));
      assert.ok(d >= 1, `collider ${c.center.map((n) => n.toFixed(1))} is ${d.toFixed(2)} m from the way at ${x.toFixed(1)},${z.toFixed(1)}`);
    }
    for (const l of place.locals) if (!l.path) assert.ok(Math.hypot(l.pos[0] - x, l.pos[2] - z) > 0.9, `${l.act} stands in the way at ${x.toFixed(1)},${z.toFixed(1)}`);
  }
  let p = [38, 0.15, -12];
  for (const [x, z] of ROUTE) for (let i = 0; i < 2000 && Math.hypot(x - p[0], z - p[2]) > 0.15; i++) { const d = Math.hypot(x - p[0], z - p[2]), n = walkStep(world, p, (x - p[0]) / d * 0.1, (z - p[2]) / d * 0.1); assert.notEqual(n, p, `stuck at ${p}`); p = n; }
  assert.ok(p[2] < -87.5);
});

test('road strip and back pavement are walkable and joined to the promenade', () => {
  for (const [from, to] of [[[0, 0.15, -11.5], [0, -27.5]], [[56, 0.15, -11], [30, -16]], [[30, 0.15, -11.6], [-38, -11.8]], [[72, 0.15, -11], [78, -21]]]) {
    let p = from; for (let i = 0; i < 1500 && Math.hypot(to[0] - p[0], to[1] - p[2]) > 0.2; i++) { const d = Math.hypot(to[0] - p[0], to[1] - p[2]), n = walkStep(world, p, (to[0] - p[0]) / d * 0.1, (to[1] - p[2]) / d * 0.1); if (n === p) break; p = n; }
    assert.ok(Math.hypot(to[0] - p[0], to[1] - p[2]) < 0.6, `from ${from} to ${to}: stopped at ${p.map((v) => v.toFixed(2))}`);
  }
});

test('people stand on ground, clear of boxes; layout is deterministic', () => {
  for (const l of place.locals) {
    const g = groundAt(world.walkable, l.pos[0], l.pos[2]); assert.ok(g !== null && Math.abs(g - l.pos[1]) < 0.05, `${l.act} at ${l.pos}: ground ${g}`);
    if (l.path) for (const [x, z] of l.path) assert.notEqual(groundAt(world.walkable, x, z), null);
  }
  const again = buildDistrict(THREE, { seed: 1723 });
  assert.deepEqual(again.colliders, place.colliders); assert.deepEqual(again.locals, place.locals);
});
