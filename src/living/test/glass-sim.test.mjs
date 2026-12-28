import test from 'node:test';
import assert from 'node:assert/strict';
import { HANG, SEG, SIM, dropsAt, simulateGlass } from '../actors/glass-sim.js';

const sim = simulateGlass(29, 10.76, 0.8, -0.2, 170);

test('no water is lost: what lands is film, dried, run off or still standing, through every merge and break', () => {
  const b = sim.book;
  assert.ok(b.merges > 20 && b.runs > 10);
  assert.ok(Math.abs(b.landed - b.film - b.dried - b.left - b.held) < 1e-9 * b.landed);
});

test('same seed, same pane; another seed, another', () => {
  assert.deepEqual(simulateGlass(29, 10.76, 0.8, -0.2, 170).seg, sim.seg);
  assert.notDeepEqual(simulateGlass(30, 10.76, 0.8, -0.2, 170).seg, sim.seg);
});

test('any time can be asked for on its own, and the story closes on itself', () => {
  const at = dropsAt(sim, 19.7);
  dropsAt(sim, 3); dropsAt(sim, 31);
  assert.deepEqual(dropsAt(sim, 19.7), at);
  const near = (t0, t1, step) => { // the drops that are in both pictures have hardly moved, and no others are of any size but the new and the eaten
    const p = new Map(dropsAt(sim, t0).map((d) => [d.id, d])), q = dropsAt(sim, t1).filter((d) => d.r > 1e-4); let met = 0;
    for (const d of q) if (p.has(d.id)) { met++; assert.ok(Math.hypot(d.x - p.get(d.id).x, d.y - p.get(d.id).y) < step + 0.003, `drop ${d.id} jumps`); }
    assert.ok(met > 0.97 * q.length);
  };
  for (let t = 2; t < 30; t += 1.3) near(t, t + 1 / 30, SIM.top / 30);
  near(SIM.loop - 0.01, SIM.loop + 0.01, SIM.top / 50);
});

test('sizes: mostly tiny, none wider than what the dirtiest glass can hold; runs go down and back', () => {
  for (const t of [0, 9, 20]) {
    const r = dropsAt(sim, t).map((d) => d.r).sort((a, b) => a - b), n = r.length / sim.tile / 0.8;
    assert.ok(r[r.length >> 1] < 0.0015 && r.at(-1) < 1.7 * HANG && r.at(-1) > 0.8 * HANG);
    assert.ok(n > 100 && n < 350, `${n} on a square metre`);
  }
  let down = 0, back = 0;
  for (let i = 0; i < sim.seg.length; i += SEG) if (sim.seg[i + 10] > 0) { assert.ok(sim.seg[i + 6] <= 0 || sim.seg[i + 2] < 10); down += sim.seg[i + 6]; back += sim.seg[i + 5]; }
  assert.ok(down < 0 && back < 0 && back / down > 0.03 && back / down < 0.3);
});

test('small enough to send with the world, quick enough to make while it loads', () => {
  assert.ok(JSON.stringify(sim.seg).length < 95e3);
  const t = performance.now(); simulateGlass(3, 10.76, 0.8, 0.2, 170);
  assert.ok(performance.now() - t < 400); // about 25 ms on a desk computer
});
