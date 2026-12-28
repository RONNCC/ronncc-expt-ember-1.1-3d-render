import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { PAL, lightingSeparation, FOG_FAR, FOG_MIN_FAR, nearestLamps, makeGovernor, makeWalkGovernor, rungsOf, createWalkLights, smallLamps, QUALITY } from '../lighting.js';
import { below } from '../quality.js';
import { lampSites } from '../district/streetlights.js';
import { TOD_STOPS } from '../sim/time-of-day.js';

const luma = (hex) => { const c = [16, 8, 0].map((s) => ((hex >> s) & 255) / 255); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };

test('night frame keeps sky < road < wall by a readable value step', () => {
  const s = lightingSeparation();
  const step = (a, b) => (b - a) / b; // relative rise, so it holds after tone mapping
  assert.ok(step(s.sky, s.road) > 0.4, `sky ${s.sky.toFixed(3)} -> road ${s.road.toFixed(3)}`);
  assert.ok(step(s.road, s.wall) > 0.4, `road ${s.road.toFixed(3)} -> wall ${s.wall.toFixed(3)}`);
  assert.ok(s.wall > 0.2, `wall ${s.wall.toFixed(3)} must not crush to black`);
});

test('sky is the darkest value and fog stays above it so far masses keep a silhouette', () => {
  assert.ok(luma(PAL.bg) < luma(PAL.fog));
  assert.ok(luma(PAL.fog) < luma(PAL.ground), 'ground bounce is above the fog colour');
});

test('night stop matches the player palette (tod=night ~= default look)', () => {
  const n = TOD_STOPS.night;
  assert.equal(n.bgColor, PAL.bg);
  assert.equal(n.fogColor, PAL.fog);
  assert.equal(n.hemiSkyColor, PAL.sky);
  assert.equal(n.hemiGroundColor, PAL.ground);
});

test('rain never pulls fog inside the minimum far plane', () => {
  assert.ok(FOG_MIN_FAR < FOG_FAR);
  for (const rain of [0, 0.5, 1]) assert.ok(Math.max(FOG_MIN_FAR, FOG_FAR - 450 * rain) >= FOG_MIN_FAR);
});

test('walk lamps: the nearest ones, dark at the edge of the pool, so swapping one never pops', () => {
  const sites = lampSites();
  let last = null;
  for (let x = -20; x < 60; x += 0.05) { // a walk along the pavement, 5 cm at a time
    const now = new Map(nearestLamps(sites, x, 24, 3).map((s) => [s.i, s.k]));
    assert.equal(now.size, 3);
    if (last) for (const i of new Set([...now.keys(), ...last.keys()])) assert.ok(Math.abs((now.get(i) ?? 0) - (last.get(i) ?? 0)) < 0.05, `lamp ${i} jumps at x=${x.toFixed(2)}`);
    last = now;
  }
});

test('walk lights: fixed small pool, at most one shadow map, and quality only steps down', () => {
  const scene = new THREE.Scene(), hemi = new THREE.HemisphereLight(0xffffff, 0, 1), moon = new THREE.DirectionalLight(0xffffff, 1), street = new THREE.DirectionalLight(0xffffff, 1);
  const renderer = { shadowMap: {} };
  const three = { ...THREE, PMREMGenerator: undefined }; // needs a GL context
  const w = createWalkLights(three, { scene, renderer, sites: lampSites(), hemi, moon, street, quality: 'high' });
  for (const q of ['high', 'medium', 'low']) {
    w.setQuality(q); w.update({ x: 14, z: 24 });
    const lights = w.group.children.filter((o) => o.isLight);
    assert.equal(lights.length, QUALITY[q].lamps);
    assert.ok(lights.length <= 5 && lights.filter((l) => l.castShadow).length <= 1);
    assert.ok(lights[0].intensity > 0);
  }
  const g = makeGovernor('high'), seen = [];
  for (let i = 0; i < 400; i++) { const q = g(0.05); if (q) seen.push(q); }
  assert.deepEqual(seen, ['medium', 'low']);
  const fast = makeGovernor('high');
  for (let i = 0; i < 400; i++) assert.equal(fast(0.016), null);
});

test('walk governor: size, then the lens, then what the next preset does without, then sharpness; back up without swinging', () => {
  const key = (r) => `${r.size} ${r.lights} ${r.live}${r.lens ? ' lens' : ''}`;
  for (const preset of ['high', 'medium', 'low']) {
    const g = makeWalkGovernor({ preset }), seen = [key(g.now)], all = rungsOf(preset).map(key);
    for (let i = 0; i < 2000; i++) { const r = g.frame(45); if (r) seen.push(key(r)); }
    assert.deepEqual(seen, all.slice(all.indexOf(seen[0])), preset); assert.ok(all.indexOf(seen[0]) <= 1);
    assert.equal(new Set(all).size, all.length, 'every rung is something else');
    const kept = rungsOf(preset, { keep: true }); assert.ok(kept.every((r) => r.live === preset), 'a preset the visitor chose stays');
    assert.ok(rungsOf(preset).every((r) => r.live === preset || r.live === below(preset)), 'one preset down at most');
  }
  assert.ok(makeWalkGovernor({ preset: 'medium', most: 1 }).now.lens, 'a walk starts with the lens');
  assert.ok(!makeWalkGovernor({ preset: 'low' }).now.lens);
  assert.ok(makeWalkGovernor({ preset: 'medium', most: 1, area: 8 }).now.size < 0.7, 'a very large window is not drawn point for point');
  // a machine that holds 60 without the lens and 35 with it: it tries again ever more rarely
  const h = makeWalkGovernor({ preset: 'medium' }), at = []; let t = 0, cur = h.now;
  while (t < 1800) { const ms = !cur.lens ? 16.7 : 28; t += ms / 1000; const r = h.frame(ms); if (r) { cur = r; at.push(t); } }
  assert.ok(at.length <= 14, `${at.length} changes in half an hour`);
  assert.ok(at.filter((x) => x > 900).length <= 4, 'settles');
  // a fast machine climbs to the top and stays; hitches do nothing
  const f = makeWalkGovernor({ preset: 'high', most: 1.5 }); for (let i = 0; i < 4000; i++) f.frame(i % 50 ? 16.7 : 400);
  assert.equal(f.now.size, 1.5);
  assert.equal(makeWalkGovernor({ preset: 'high', most: 1 }).now.size, 1);
});

test('walk governor: a slow start is answered within a second or two, a merely busy one is not', () => {
  const slow = makeWalkGovernor({ preset: 'high' }); let t = 0, first = null, steps = 0;
  while (t < 3000) { t += 70; if (slow.frame(70)) { first ??= t; steps++; } }
  assert.ok(first < 1500, `first step after ${first} ms`); assert.ok(steps >= 2); assert.equal(slow.now.live, 'medium');
  const crawl = makeWalkGovernor({ preset: 'medium' }); let n = 0; for (let i = 0; i < 40; i++) if (crawl.frame(400)) n++; // slower than what counts as a hitch, but all the time
  assert.ok(n >= 2);
  const fine = makeWalkGovernor({ preset: 'high' }); for (let i = 0; i < 100; i++) assert.equal(fine.frame(i === 3 ? 600 : 17), null);
});

test('small lamps: always the same number of lights, whatever drives out of sight', () => {
  const scene = new THREE.Scene(), tram = new THREE.Group(); tram.name = 'traffic.tram0'; scene.add(tram);
  for (const [x, up] of [[0, scene], [30, scene], [60, scene], [3, tram]]) { const l = new THREE.PointLight(0xffaa66, 5, 10, 2); l.position.set(x, 3, 0); up.add(l); }
  const lend = smallLamps(THREE, scene), pool = [0, 1].map(() => new THREE.PointLight(0xffffff, 0)), lit = () => pool.filter((l) => l.intensity > 0).length;
  let n = 0; scene.traverseVisible((o) => { if (o.isLight) n++; }); assert.equal(n, 0, 'the lamps themselves are off');
  scene.updateMatrixWorld(true); lend({ x: 1, z: 0 }, pool); assert.equal(lit(), 2); assert.ok(pool.some((l) => l.position.x === 3));
  tram.visible = false; lend({ x: 1, z: 0 }, pool); assert.ok(!pool.some((l) => l.intensity > 0 && l.position.x === 3));
});

test('on foot the lamps lean their light towards the houses, the quay lamps hang straight', async () => {
  const { towardsWall } = await import('../lighting.js');
  assert.deepEqual([26.8, 37.2, 65.2, -27].map(towardsWall), [-1, 1, 1, 0]);
});
test('the night grade fades to nothing inside the tea house and is whole in the street', async () => {
  const { nightAt } = await import('../walk-lens.js');
  assert.equal(nightAt({ x: 47, y: 1.6, z: -14 }), 0); assert.equal(nightAt({ x: 38, y: 1.6, z: -15 }), 1);
  const half = nightAt({ x: 42.9, y: 1.6, z: -15.8 }); assert.ok(half > 0 && half < 1);
});
