import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
globalThis.__walkPage = true; // the sea is the walk's
const { WAVES, SEA_MAX, SEA_GLSL, SEA_SLOPE, seaMove, seaAt, seaCell, seaGeometry } = await import('../district/sea.js');
const { MOORED } = await import('../district/harbour-water-walk.js');
const { buildDistrict, PIERS, waveHeight } = await import('../district/harbour.js');
const { createView, ferryState } = await import('../actors/ferry.js');

// The shader's text is written in plain numbers, so it runs here as it stands.
const run = (glsl, name) => new Function('const { min, max, sqrt, sin, cos } = Math, clamp = (v, a, b) => min(b, max(a, v)), vec3 = (...a) => a;\n'
  + glsl.replace(/(?:float|vec3) (\w+)\(([^)]*)\) \{/g, (_, n, a) => `function ${n}(${a.replace(/float /g, '')}) {`).replace(/\bfloat /g, 'let ') + `\nreturn ${name};`)();
const move = run(SEA_GLSL, 'seaMove'), slope = run(SEA_GLSL + SEA_SLOPE, 'seaSlope');
const places = []; for (let i = 0; i < 400; i++) places.push([-60 + (i * 37.7) % 170, -34 - (i * 13.31) % 400, (i * 7.93) % 900]);

test('what floats and what is drawn use the same waves', () => {
  for (const [x, z, t] of places) { const a = seaMove(x, z, t), b = move(x, z, t); a.forEach((v, k) => assert.ok(Math.abs(v - b[k]) < 2e-3, `${x} ${z} ${t}: ${v} ${b[k]}`)); }
});

test('the slope of the shading is the slope of the waves', () => {
  for (const [x, z, t] of places.filter(([x, z]) => seaCell(x, z) < 0.33 * WAVES.at(-1).len + 0.01).concat([[20, -34, 3], [40, -34.1, 9]])) {
    const e = 1e-3, p = (a, b) => { const m = seaMove(a, b, t); return [a + m[0], m[1], b + m[2]]; }, u = p(x + e, z).map((v, i) => v - p(x - e, z)[i]), v = p(x, z + e).map((w, i) => w - p(x, z - e)[i]);
    const n = [v[1] * u[2] - v[2] * u[1], v[2] * u[0] - v[0] * u[2], v[0] * u[1] - v[1] * u[0]], [sx, sz] = slope(x, z, t, 0);
    assert.ok(Math.hypot(-n[0] / n[1] - sx, -n[2] / n[1] - sz) < 0.02, `${x} ${z}: ${-n[0] / n[1]} ${sx}, ${-n[2] / n[1]} ${sz}`);
  }
});

test('waves of the right size: lively outside, never over the quay or the pier decks', () => {
  assert.ok(WAVES.length >= 6 && WAVES.length <= 10 && WAVES.every((w) => w.len >= 1.5 && w.len <= 25 && w.dx > 0 && w.dz < 0)); // north-east, before a south-west wind
  let high = 0, wall = 0, deck = 0; const [x0, x1, z0, z1] = PIERS.near;
  for (let t = 0; t < 300; t += 0.9) { const u = (t * 7.7) % 1; high = Math.max(high, seaAt(-10 + 60 * u, -150 - 100 * u, t)); wall = Math.max(wall, seaAt(-40 + 120 * u, -34, t)); deck = Math.max(deck, seaAt(x0 + (x1 - x0) * u, z0 + (z1 - z0) * ((t * 3.1) % 1), t)); }
  assert.ok(high > 0.1 && high <= SEA_MAX && SEA_MAX < 0.35, `outside ${high}`); assert.ok(wall < 0.13 && deck < 0.13, `wall ${wall}, pier ${deck}`);
});

test('the sheet of water has no holes and fits its budget', () => {
  const g = seaGeometry(THREE, -760, 760, -442), P = g.attributes.position, I = g.index.array, edges = new Map(); let area = 0;
  for (let i = 0; i < I.length; i += 3) for (let k = 0; k < 3; k++) { const a = I[i + k], b = I[i + (k + 1) % 3]; edges.set(`${a},${b}`, 1); }
  for (const e of edges.keys()) { const [a, b] = e.split(',').map(Number); if (edges.has(`${b},${a}`)) continue; assert.ok([a, b].every((v) => Math.abs(P.getX(v)) === 760) || [a, b].every((v) => P.getZ(v) === -34) || [a, b].every((v) => P.getZ(v) === -442), `open edge at ${P.getX(a)}, ${P.getZ(a)}`); }
  for (let i = 0; i < I.length; i += 3) { const [a, b, c] = [I[i], I[i + 1], I[i + 2]], n = (P.getZ(b) - P.getZ(a)) * (P.getX(c) - P.getX(a)) - (P.getX(b) - P.getX(a)) * (P.getZ(c) - P.getZ(a)); assert.ok(n > 0); area += n / 2; }
  assert.ok(Math.abs(area - 1520 * 408) < 1); assert.ok(I.length / 3 < 45000);
});

test('boats ride the water that is drawn', async () => {
  const d = buildDistrict(THREE, { seed: 1723 }), names = []; d.group.traverse((o) => names.push(o.name));
  for (const n of ['harbour.water', 'harbour.water.wall', 'city.lamps.walk', 'city.neon.walk', 'city.mist.walk']) assert.equal(names.filter((m) => m === n).length, 1, n);
  const front = (await import('../district/place-harbourfront.js')).buildDistrict(THREE, { seed: 1723 }), hulls = front.group.getObjectByName('harbourfront.sampans.hull'), junk = front.group.getObjectByName('harbourfront.junk');
  const ferry = createView(THREE, null, { seed: 1723 }), boat = ferry.group.children[0].children[0], m = new THREE.Matrix4(), v = new THREE.Vector3(); let moved = 0;
  for (let t = 0; t < 60; t += 1.3) {
    front.update(t);
    MOORED.forEach(([x, z], i) => { hulls.getMatrixAt(i, m); v.setFromMatrixPosition(m); assert.ok(Math.abs(v.y - waveHeight(x, z, t)) < 0.09, `sampan ${i} at ${t}: ${v.y} on ${waveHeight(x, z, t)}`); moved = Math.max(moved, Math.abs(v.y)); });
    assert.ok(Math.abs(junk.position.y) < 0.12);
    const s = ferryState(t); ferry.apply(new Map([[s.id, s]]), t); assert.ok(Math.abs(boat.position.y - waveHeight(s.pos[0], s.pos[2], t)) < 0.35 && Math.abs(boat.position.y) < 0.3);
  }
  assert.ok(moved > 0.02);
});
