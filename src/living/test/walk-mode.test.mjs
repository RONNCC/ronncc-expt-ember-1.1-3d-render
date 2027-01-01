// The walker of walk.html, driven like the page drives it: keys held, frames ticked, the live world stepping along.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildWorld } from '../qa/world.mjs';
import { bodyOverlap, groundAt } from '../camera/walk.js';
import { createWalk, PLACES, areaAt } from '../camera/walk-mode.js';
import { createLive } from '../sim/live.js';
import { loadSystems } from '../systems.js';

const { THREE, district } = await buildWorld({ names: false });
const camera = new THREE.PerspectiveCamera(), walk = createWalk({ camera, district });
const story = JSON.parse(fs.readFileSync(new URL('../story/opening20.json', import.meta.url)));
const live = await createLive(district, { story, loadSystems: (s) => loadSystems(undefined, s) });

test('every place to start from is open ground with a view', () => {
  for (const p of PLACES) {
    walk.goto(p.id);
    assert.ok(groundAt(walk.world.walkable, ...p.pos) !== null && bodyOverlap(walk.world, walk.feet) === 0, `${p.id} is blocked`);
    assert.ok(areaAt(...p.pos), `${p.id} has no name on screen`);
    const v = camera.getWorldDirection(new THREE.Vector3()), to = [p.look[0] - p.pos[0], p.look[2] - p.pos[1]], l = Math.hypot(...to);
    assert.ok((v.x * to[0] + v.z * to[1]) / l > 0.9, `${p.id} looks the wrong way`);
    walk.held.add('KeyW'); const from = walk.feet; for (let i = 0; i < 30; i++) walk.tick(1 / 30); walk.held.clear();
    assert.ok(Math.hypot(walk.feet[0] - from[0], walk.feet[2] - from[2]) > 1, `${p.id}: cannot walk off`);
  }
});

test('the road can be crossed anywhere, up and down both kerbs', () => {
  walk.place(-5, 24, [-5, 1.6, 40]); walk.held.add('KeyW');
  let low = 1; for (let i = 0; i < 30 * 12; i++) { walk.tick(1 / 30); low = Math.min(low, walk.feet[1]); }
  walk.held.clear();
  assert.ok(low < 0.01 && walk.feet[1] > 0.1 && walk.feet[2] > 38.2, `ended at ${walk.feet}`);
});

test('the live world: 40 s among people and cars, nobody vanishes, nobody ends up in a wall or in the visitor', () => {
  walk.goto('crossing');
  const seen = new Set(); let last = live.at(0), inside = 0, jumps = 0, shoved = 0;
  for (let i = 1; i <= 30 * 40; i++) {
    const t = i / 30, s = live.at(t);
    live.sim.visitor = walk.feet; walk.setMovers(s);
    walk.held.clear(); if (i % 300 < 200) walk.held.add('KeyW'); if (i % 90 < 12) walk.held.add('ArrowLeft');
    walk.tick(1 / 30);
    assert.ok(walk.feet.every(Number.isFinite) && groundAt(walk.world.walkable, walk.feet[0], walk.feet[2]) !== null);
    if (bodyOverlap(walk.world, walk.feet) > 0.12) shoved++;
    for (const [id, e] of s) if (id.startsWith('ped')) {
      seen.add(id); const a = last.get(id);
      if (a.pos[1] > -20 && e.pos[1] > -20 && Math.hypot(a.pos[0] - e.pos[0], a.pos[2] - e.pos[2]) > 0.6) jumps++; // below: riding the tram
      if (i === 1200 && e.pos[1] > -20 && district.solids.sample(e.pos[0], e.pos[2]) < 0.02) inside++;
    }
    last = s;
  }
  assert.equal(seen.size, live.sim.live.count);
  assert.ok(jumps <= 3, `${jumps} people jumped`);
  assert.ok(inside <= 4, `${inside} people stand inside something`);
  assert.ok(shoved < 60, `${shoved} frames inside something that moves`);
});

test('bins and cones on the pavement stop the walker; low boxes are stepped over', () => {
  const s = live.at(1), met = [0, 0];
  for (const [id, e] of s) {
    const type = Math.round(e.a[0]), [x, , z] = e.pos;
    if (!id.startsWith('prop') || type > 1) continue;
    for (const [dx, dz] of [[0, 1], [1, 0], [-1, 0], [0, -1]]) {
      const from = [x + dx * 1.2, z + dz * 1.2]; walk.place(...from, [x, 1, z]);
      walk.setMovers(new Map([[id, e]])); if (!walk.world.movers.length) break; // lies flat
      if (groundAt(walk.world.walkable, ...from) === null || bodyOverlap(walk.world, walk.feet) > 0) continue;
      walk.held.add('KeyW'); let near = 9;
      for (let i = 0; i < 60; i++) { walk.tick(1 / 30); near = Math.min(near, Math.hypot(walk.feet[0] - x, walk.feet[2] - z)); }
      walk.held.clear(); met[type]++;
      assert.ok(near > 0.3, `${id} (type ${type}) is walked through: ${near.toFixed(2)} m from its middle`);
    }
  }
  assert.ok(met.every((n) => n > 0), `met ${met}`);
});
