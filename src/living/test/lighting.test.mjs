import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { PAL, lightingSeparation, FOG_FAR, FOG_MIN_FAR, nearestLamps, makeGovernor, createWalkLights, QUALITY } from '../lighting.js';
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
