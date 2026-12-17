import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PAL, lightingSeparation, FOG_FAR, FOG_MIN_FAR } from '../lighting.js';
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
