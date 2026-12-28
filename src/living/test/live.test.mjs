// The live walk's crowd and traffic, as someone standing in it meets them (sim/live.js, live-plan.js, live-roads.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildWorld } from '../qa/world.mjs';
import { audit } from '../qa/live-audit.mjs';
import { createLive } from '../sim/live.js';
import { loadSystems } from '../systems.js';
import { createLocals } from '../district/locals.js';

const world = await buildWorld({ names: false }), { THREE, district } = world;
const story = JSON.parse(fs.readFileSync(new URL('../story/opening20.json', import.meta.url)));
const live = await createLive(district, { story, loadSystems: (s) => loadSystems(undefined, s) });
const { sim } = live, traffic = sim.systems.find((s) => s.name === 'traffic'), AWAY = [30, 0.15, 40.6];
let frame = 0;
const run = (seconds, each) => { for (let i = 0; i < Math.round(seconds * 30); i++) { const s = live.at(++frame / 30); if (each?.(s, frame / 30)) return true; } return false; };

test('a minute and a half with a visitor who stands, walks and crosses anywhere', async () => {
  const R = await audit({ seconds: 90, world });
  assert.deepEqual(R.carPops, [], 'a car appears or vanishes in view');
  assert.ok(R.pedJumps.length <= 1, `people jump: ${JSON.stringify(R.pedJumps.slice(0, 5))}`);
  assert.deepEqual([R.carHits, R.tramHits], [[], []], 'something drives into the visitor');
  assert.ok(R.inSolid + R.inLocal + R.inVisitor <= 3, `through furniture ${R.inSolid}, seated people ${R.inLocal}, the visitor ${R.inVisitor}`);
  assert.ok(R.inVehicle <= 12, `${R.inVehicle} times someone in a car`);
  assert.ok(R.stuck.length <= 5, `standing 40 s and longer: ${JSON.stringify(R.standing)}`);
  for (const [zone, least] of Object.entries({ harbour: 9, pier: 1.5, side: 5, alley: 1, road: 10, plaza: 3, tram: 6, market: 2.5 })) assert.ok((R.zones[zone] ?? 0) >= least, `${zone}: ${R.zones[zone]} people`);
  assert.ok(R.doorMost <= 7 && R.crowdMost <= 13, `bunches: ${R.doorMost} at the shop door, ${R.crowdMost} within 2 m`);
  assert.ok(R.boarded >= 1 && R.alighted >= 3, `tram: ${R.boarded} on, ${R.alighted} off`);
  assert.ok(R.msPerSecond < 400, `${R.msPerSecond} ms per second`); // about 60 on a quiet machine; the limit only catches a runaway
});

test('a car stops for someone standing in its lane, and goes on when they leave', () => {
  let n = 0;
  sim.visitor = AWAY; run(5);
  for (const [x, z] of [[-15, 30.5], [55, 33.5], [61, 6]]) {
    const near = (c) => { const p = c.pose.pos, [fx, fz] = c.pose.dir, dx = x - p[0], dz = z - p[2]; return { a: dx * fx + dz * fz - c.len / 2, b: Math.abs(-dx * fz + dz * fx) }; };
    const coming = () => traffic.cars.find((c) => { const { a, b } = near(c); return b < 0.6 && a > 14 && a < 24 && c.v > 4; });
    const clear = () => !traffic.cars.some((c) => { const { a, b } = near(c); return b < 1.6 && a > -c.len - 1 && a < 13; });
    sim.visitor = AWAY; let car = null; run(60, () => (car = clear() && coming()));
    if (!car) continue;
    n++; sim.visitor = [x, 0.02, z];
    let least = Infinity; run(12, () => { least = Math.min(least, near(car).a); });
    assert.ok(car.v < 0.05 && least > 0.5 && least < 6, `at ${x},${z}: ${car.id} at ${car.v.toFixed(1)} m/s, ${least.toFixed(2)} m away`);
    const s = car.s, lane = car.lane; sim.visitor = AWAY;
    assert.ok(run(40, () => car.s > s + 3 || car.lane !== lane), `${car.id} does not go on`);
  }
  assert.ok(n >= 2, 'no car came');
});

test('someone who steps out late: the car stops as short as tyres allow', () => {
  sim.visitor = AWAY; let car = null;
  run(60, () => (car = traffic.cars.find((c) => c.v > 7.5 && Math.abs(c.pose.pos[0]) < 60 && (c.pose.pos[2] === 30.5 || c.pose.pos[2] === 33.5))));
  assert.ok(car);
  const v = car.v, s = car.s, [px, , z] = car.pose.pos; sim.visitor = [px + car.pose.dir[0] * (car.len / 2 + 3), 0.02, z];
  run(3, () => car.v < 0.02);
  assert.ok(car.s - s < (v * v) / (2 * 9) + 0.6, `${(car.s - s).toFixed(1)} m from ${v.toFixed(1)} m/s`);
  sim.visitor = AWAY;
});

test('the tram stops for someone on the track, and goes on', () => {
  const tram = traffic.tram, front = () => tram.pose.pos[0] + 5.5, up = () => tram.pose.pos[1] > -0.5;
  sim.visitor = AWAY; assert.ok(run(70, () => up() && front() > 38 && front() < 44 && tram.v > 3), 'no tram');
  sim.visitor = [58, 0.02, 60.6];
  run(9); assert.ok(tram.v < 0.05 && front() < 57.6 && front() > 48, `front at ${front().toFixed(1)}, ${tram.v.toFixed(1)} m/s`);
  sim.visitor = AWAY; run(6); assert.ok(front() > 59 || !up());
});

test('people get on and off only at the open door', () => {
  let last = live.at(frame / 30), on = 0, offs = 0;
  run(70, (s) => {
    const t = traffic.tram, door = t.pose.pos[0] + 3.6;
    for (const [id, e] of s) if (id.startsWith('ped')) {
      const a = last.get(id), was = a.pos[1] > -20, is = e.pos[1] > -20;
      if (was === is) continue;
      const p = was ? a.pos : e.pos; was ? on++ : offs++;
      assert.ok(t.mode === 'dwell' && t.doors > 0.5 && Math.abs(p[0] - door) < 0.7 && p[2] > 59 && p[2] < 60.4, `${id} at ${p.map((v) => v.toFixed(1))}, doors ${t.doors}`);
    }
    last = s;
  });
  assert.ok(on >= 1 && offs >= 1, `${on} on, ${offs} off`);
});

test('the walking locals are where district/locals.js draws them', () => {
  const L = createLocals(THREE, district.locals), { movers, moverAt } = sim.live;
  assert.ok(movers.length >= 5);
  for (const m of movers) for (const t of [3, 41.7, 95, 230]) {
    const p = L.inspect(m.i, t).pelvis, q = moverAt(m, t);
    assert.ok(Math.hypot(p[0] - q.x, p[2] - q.z) < 0.35, `${district.locals[m.i].act} at ${t}: ${p.map((v) => v.toFixed(2))} not ${q.x.toFixed(2)}, ${q.z.toFixed(2)}`);
  }
});
