// The owner's walk, on foot: crossing, alley, harbour, pier and back, plaza, tram street, fruit stall.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groundAt, walkStep, bodyOverlap } from '../camera/walk.js';
import { ROUTE, walkRoute, touching } from '../qa/walk-route.mjs';
import { buildWorld } from '../qa/world.mjs';

const { district } = await buildWorld();

test('the whole walk can be done on foot', (t) => {
  const { legs, failure } = walkRoute(district, ROUTE);
  t.diagnostic(legs.map((l) => `${l.to} ${l.seconds.toFixed(0)} s${l.straight ? '' : ' (round something)'}`).join(', '));
  assert.equal(failure, null, failure ?? '');
  assert.equal(legs.length, ROUTE.length - 1);
});

test('a careless walker holding W never ends up inside anything or off the ground, and can always turn away', () => {
  let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (const [x, z, name] of ROUTE) for (let w = 0; w < 6; w++) {
    let p = [x, groundAt(district.walkable, x, z), z], yaw = rnd() * 2 * Math.PI;
    for (let i = 0; i < 300; i++) {
      const q = walkStep(district, p, 0.125 * Math.cos(yaw), 0.125 * Math.sin(yaw));
      const at = `${name} walker ${w} at (${q[0].toFixed(2)}, ${q[2].toFixed(2)}): ${touching(district, q[0], q[2])}`;
      assert.ok(groundAt(district.walkable, q[0], q[2]) !== null && bodyOverlap(district, q) < 0.02, `bad footing, ${at}`);
      assert.ok(Math.hypot(q[0] - p[0], q[2] - p[2]) < 0.2, `jumped, ${at}`);
      if (Math.hypot(q[0] - p[0], q[2] - p[2]) < 0.01) { // stopped: some other heading must work
        assert.ok([1, 2, 3, 4, 5, 6, 7].some((a) => { const o = walkStep(district, q, 0.125 * Math.cos(yaw + a * Math.PI / 4), 0.125 * Math.sin(yaw + a * Math.PI / 4)); return Math.hypot(o[0] - q[0], o[2] - q[2]) > 0.05; }), `trapped, ${at}`);
        yaw = rnd() * 2 * Math.PI;
      }
      p = q;
    }
  }
});
