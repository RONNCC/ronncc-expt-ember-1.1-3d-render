// The owner's walk, on foot: crossing, alley, harbour, pier and back, plaza, tram street, fruit stall.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groundAt, walkStep, bodyOverlap } from '../camera/walk.js';
import { ROUTE, walkRoute, touching } from '../qa/walk-route.mjs';
import { solidsFor } from '../camera/solids.js';
import { buildWorld } from '../qa/world.mjs';

const { district } = await buildWorld();
const bare = (await buildWorld({ names: true, places: false })).district; // facades without the places' furniture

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

test('leaning along the real facades at up to 60 degrees never catches or shivers, at any frame rate', () => {
  for (const len of [0.125, 0.0417, 0.0174]) for (const deg of [15, 30, 45, 60]) { // 20, 60 and 144 frames a second
    const c = Math.cos(deg * Math.PI / 180), s = Math.sin(deg * Math.PI / 180), x1 = len < 0.03 ? 0 : 35;
    for (const [name, x, z, dx, dz, done] of [
      ['north side of the main road', -38, 23, c, -s, (p) => p[0] > x1], ['the same, westward', 35, 23, -c, -s, (p) => p[0] < 35 - x1 - 5],
      ['south side', -38, 41, c, s, (p) => p[0] > Math.min(25, x1)], ['tram street', 46, 53, c, -s, (p) => p[0] > (len < 0.03 ? 58 : 72)],
      ['alley west wall', 37, 21, -s, -c, (p) => p[2] < -18], ['alley east wall', 39, 21, s, -c, (p) => p[2] < -18], ['plaza', 27, 43, -s, c, (p) => p[2] > 51]]) {
      let p = [x, groundAt(bare.walkable, x, z), z], last = null, still = 0;
      for (let i = 0; i < 40 / len * 2 / c / c && !done(p); i++) {
        const q = walkStep(bare, p, dx * len, dz * len), v = [q[0] - p[0], q[2] - p[2]], at = `${name}, ${deg} degrees, ${len} m strides, at (${q[0].toFixed(2)}, ${q[2].toFixed(2)}): ${touching(bare, q[0], q[2])}`;
        still = Math.hypot(...v) < 1e-3 ? still + 1 : 0;
        assert.ok(still < 3, `caught ${at}`);
        assert.ok(!last || v[0] * last[0] + v[1] * last[1] >= -1e-6, `shivers ${at}`);
        last = v; p = q;
      }
      assert.ok(done(p), `never got along ${name} at ${deg} degrees: ${p}`);
    }
  }
});

test('a closed alley is reported with the place and the thing', async () => {
  const { THREE, district: d } = await buildWorld();
  const wall = new THREE.Mesh(new THREE.BoxGeometry(6, 1, 0.2), new THREE.MeshStandardMaterial({ name: 'cloth' })); wall.name = 'awning.rail'; wall.position.set(38, 0.7, 13);
  d.group.add(wall); d.solids = solidsFor(d, { names: true });
  assert.match(walkRoute(d, ROUTE).failure, /on the way to alley .*\(3\d\.\d+, 1[34]\..*awning\.rail/);
});
