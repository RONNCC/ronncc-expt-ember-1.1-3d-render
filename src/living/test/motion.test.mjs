// How the walk moves, at 60 pictures a second (qa/motion-audit.mjs): soles that are down stay put, umbrellas swing a few degrees,
// cars brake like cars, nobody at a table goes round like a clock.
import test from 'node:test';
import assert from 'node:assert/strict';
import { motion } from '../qa/motion-audit.mjs';
import { buildWalk } from '../qa/walk-cost.mjs';

const world = await buildWalk();
test('feet hold, umbrellas swing a little, cars brake gently', async () => {
  const R = await motion({ seconds: 4, only: 's', world }), { crowd, locals } = R; // the four spots with an s in the name
  assert.ok(crowd.seconds > 30, `only ${crowd.seconds} s of people seen`);
  assert.ok(crowd.slide.p95 < 0.05 && crowd.slide.over5cm < 0.03, `feet slide: ${JSON.stringify(crowd.slide)}; ${R.worst.join(', ')}`);
  assert.ok(locals.slide.p99 < 0.05, `people on errands slide: ${JSON.stringify(locals.slide)}; ${R.localWorst.join(', ')}`);
  assert.ok(crowd.underMm < 15 && locals.underMm < 15 && crowd.floatMm < 60, `soles ${crowd.underMm} and ${locals.underMm} mm in the ground, ${crowd.floatMm} mm above`);
  assert.ok(crowd.yawDegS.p99 < 200, `turning at ${crowd.yawDegS.p99} degrees a second`);
  assert.ok(crowd.turnsWithoutStep + crowd.startsWithoutStep <= 1);
  assert.ok(R.umbrella.people > 5 && R.umbrella.walkDeg.median < 6 && R.umbrella.walkDeg.p95 < 12 && R.umbrella.walkDeg.most > 1, JSON.stringify(R.umbrella));
  assert.ok(R.cars.accel.p99 < 4 && R.cars.jerk.p95 < 6, JSON.stringify(R.cars));
});
test('people at their work are not clocks', () => {
  const { district, locals } = world, wrist = (i, t) => locals.inspect(i, t).wrists[1][1];
  for (const act of ['serve', 'cook', 'smoke']) {
    const i = district.locals.findIndex((l) => l.act === act), P = { serve: 7.2, cook: 6.5, smoke: 11 }[act]; let same = 0, n = 0; // no period repeats exactly
    for (let t = 50; t < 90; t += 0.25) { n++; if (Math.abs(wrist(i, t) - wrist(i, t + P)) < 0.002) same++; }
    assert.ok(same < 0.8 * n, `${act} comes round every ${P} s`);
  }
});
test('on foot nobody stands in the pavement', async () => {
  const { groundAt } = await import('../camera/walk.js'), { district } = world;
  for (const l of district.locals) { const [x, z] = l.path?.[0] ?? [l.pos[0], l.pos[2]], g = groundAt(district.walkable, x, z); if (g !== null && g - l.pos[1] < 0.3) assert.ok(g - l.pos[1] < 0.02, `${l.act} at ${x}, ${z}: ${g - l.pos[1]} m deep`); }
});
