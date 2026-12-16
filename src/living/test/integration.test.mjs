// M1 integration: every system on the real merged district (crossing + harbour) with the recast navmesh.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSim, initPhysics } from '../sim/core.js';
import { record, tapeHash } from '../sim/tape.js';
import { loadSystems } from '../systems.js';
import { buildDistrictSafe } from '../record.mjs';
import { pointInPoly } from '../actors/traffic.js';
import { PIERS, FERRY } from '../district/harbour.js';

const SEED = 1723, SECONDS = 10, GRACE = 8;

async function makeSim() {
  await initPhysics();
  const sim = createSim({ seed: SEED, district: await buildDistrictSafe(SEED) });
  for (const s of await loadSystems()) sim.register(s);
  return sim;
}

// 2D separating-axis test between oriented rects {x,z,ax:[[c,s],[-s,c]],h:[hl,hw]}.
const rect = (pos, yaw, len, wid) => ({ x: pos[0], z: pos[2], ax: [[Math.cos(yaw), -Math.sin(yaw)], [Math.sin(yaw), Math.cos(yaw)]], h: [len / 2, wid / 2] });
const yawOf = (q) => 2 * Math.atan2(q[1], q[3]);
function overlap(A, B) {
  for (const ax of [...A.ax, ...B.ax]) {
    const proj = (O) => Math.abs(O.ax[0][0] * ax[0] + O.ax[0][1] * ax[1]) * O.h[0] + Math.abs(O.ax[1][0] * ax[0] + O.ax[1][1] * ax[1]) * O.h[1];
    if (Math.abs((B.x - A.x) * ax[0] + (B.z - A.z) * ax[1]) > proj(A) + proj(B)) return false;
  }
  return true;
}
const insideBox = (b, x, z) => { const c = Math.cos(b.rotY ?? 0), s = Math.sin(b.rotY ?? 0), dx = x - b.center[0], dz = z - b.center[2];
  return Math.abs(c * dx - s * dz) < b.half[0] && Math.abs(s * dx + c * dz) < b.half[2]; };
const propsInColliders = (sim) => sim.snapshot().filter(e => e.kind === 'prop' && sim.district.colliders.some(b => insideBox(b, e.pos[0], e.pos[2]))).map(e => e.id);

test('props never inside district colliders at t=0 and t=60', async () => {
  const sim = await makeSim();
  assert.deepEqual(propsInColliders(sim), [], 't=0');
  for (let f = 0; f < 60 * 60; f++) sim.step();
  assert.deepEqual(propsInColliders(sim), [], 't=60');
});

const aabb = ([x0, x1, z0, z1]) => ({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, ax: [[1, 0], [0, 1]], h: [(x1 - x0) / 2, (z1 - z0) / 2] });

test('merged district: all systems registered, tape deterministic', async () => {
  const a = await makeSim(), b = await makeSim();
  assert.ok(a.navmesh && a.district.update, 'merged district has navmesh + update hook');
  assert.ok(a.district.walkable.positions.some((v, i) => i % 3 === 2 && v < -30), 'harbour walkable merged');
  assert.equal(a.systems.length, 6, 'signals traffic ferry props pedestrians weather');
  const ha = await tapeHash(await record(a, { fps: 30, seconds: SECONDS }));
  const hb = await tapeHash(await record(b, { fps: 30, seconds: SECONDS }));
  assert.equal(ha, hb);
});

test('merged district: cross-lane invariants over 10 s', async () => {
  const sim = await makeSim();
  const d = sim.district, tr = sim.systems.find(s => 'cars' in s);
  let pedSteps = 0;
  const solid = d.colliders.map(c => ({ ...c, c: Math.cos(c.rotY ?? 0), s: Math.sin(c.rotY ?? 0) }));
  const err = { inside: 0, onRed: 0, carCar: 0, carCw: 0, propBelow: 0, ferryPier: 0 };
  const kinds = new Set();
  for (let f = 0; f < SECONDS * 60; f++) {
    const front = new Map(tr.cars.map(c => [c.id, rect(c.pose.pos, yawOf(c.pose.quat), c.len, c.wid)]));
    sim.step();
    const snap = sim.snapshot();
    for (const e of snap) kinds.add(e.kind);
    const peds = snap.filter(e => e.kind === 'ped');
    pedSteps += peds.length;
    for (const p of peds) {
      const [x, , z] = p.pos;
      for (const b of solid) {
        const dx = x - b.center[0], dz = z - b.center[2];
        if (Math.abs(b.c * dx - b.s * dz) < b.half[0] && Math.abs(b.s * dx + b.c * dz) < b.half[2]) err.inside++;
      }
      for (const cw of d.crosswalks) {
        const sig = sim.signals[cw.signalId];
        if (sig.state === 'dont' && sig.since > GRACE && pointInPoly(x, z, cw.polygon)) err.onRed++;
      }
    }
    const boxes = tr.cars.map(c => rect(c.pose.pos, yawOf(c.pose.quat), c.len, c.wid));
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) if (overlap(boxes[i], boxes[j])) err.carCar++;
    // A car newly entering an occupied crosswalk (it was clear of the polygon last step).
    for (const [i, c] of tr.cars.entries()) for (const cw of d.crosswalks) {
      const xs = cw.polygon.map(p => p[0]), zs = cw.polygon.map(p => p[2]);
      const cwBox = aabb([Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)]);
      const prev = front.get(c.id);
      if (!prev || overlap(prev, cwBox) || !overlap(boxes[i], cwBox)) continue;
      if (peds.some(p => pointInPoly(p.pos[0], p.pos[2], cw.polygon))) err.carCw++;
    }
    for (const p of snap.filter(e => e.kind === 'prop')) if (p.pos[1] < -0.05) err.propBelow++;
    for (const fy of snap.filter(e => e.kind === 'ferry')) {
      const box = rect(fy.pos, yawOf(fy.quat), FERRY.len, FERRY.beam);
      for (const r of Object.values(PIERS)) if (overlap(box, aabb(r))) err.ferryPier++;
    }
  }
  assert.ok(pedSteps > 50 * SECONDS * 60, `peds simulated ${pedSteps}`);
  for (const k of ['signal', 'car', 'tram', 'ferry', 'prop', 'ped', 'weather']) assert.ok(kinds.has(k), `kind ${k} present`);
  assert.deepEqual(err, { inside: 0, onRed: 0, carCar: 0, carCw: 0, propBelow: 0, ferryPier: 0 });
});
