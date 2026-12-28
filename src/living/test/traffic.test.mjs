import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createSim, initPhysics } from '../sim/core.js';
import { record, tapeHash } from '../sim/tape.js';
import * as signals from '../actors/signals.js';
import * as traffic from '../actors/traffic.js';
import { pointInPoly, VARIANTS, TRAM_ID } from '../actors/traffic.js';

// Stub district per contract: E-W road (two one-way lanes) with two signalled zebras,
// an unsignalled N-S lane crossing road and tram track (exercises rapier conflict yields),
// straight tram track with loop:true (wraps) and a stop anchor.
const rect = (x0, x1, z0, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
const CYCLE = [{ state: 'carGo', dur: 18 }, { state: 'carStop', dur: 3 }, { state: 'walk', dur: 10 }, { state: 'dont', dur: 4 }];
const district = {
  lanes: [
    { id: 'eb', points: [[-60, 0, 30.5], [100, 0, 30.5]], width: 3, speedLimit: 11, oneWay: true },
    { id: 'wb', points: [[100, 0, 33.5], [-60, 0, 33.5]], width: 3, speedLimit: 11, oneWay: true },
    { id: 'sb', points: [[55, 0, -20], [55, 0, 110]], width: 3, speedLimit: 9, oneWay: true },
  ],
  crosswalks: [
    { id: 'cwA', polygon: rect(12, 16, 29, 35), signalId: 'sigA', crossesLanes: ['eb', 'wb'] },
    { id: 'cwB', polygon: rect(30, 34, 29, 35), signalId: 'sigB', crossesLanes: ['eb', 'wb'] },
  ],
  signals: [
    { id: 'sigA', pos: [11, 0, 28], cycle: CYCLE },
    { id: 'sigB', pos: [29, 0, 28], cycle: CYCLE, offset: 12 },
  ],
  tramTrack: { points: [[-60, 0, 60.6], [100, 0, 60.6]], loop: true },
  spawns: { vehicles: ['eb', 'wb', 'sb'], pedestrians: [] },
  anchors: { tramStop: [18.4, 0, 60.6] },
};

// Stub pedestrians: wait at the kerb, start crossing only early in 'walk'; plus one jaywalker
// who steps onto cwA on green as an eastbound car approaches, so it must hold for her.
function stubPeds() {
  const peds = [];
  return {
    name: 'pedestrians', kinds: ['ped'],
    init(sim, d) {
      const r = sim.rng('stubPeds');
      d.crosswalks.forEach((cw, k) => {
        for (let i = 0; i < 4; i++) {
          const north = i % 2 === 0;
          peds.push({ id: `p${k}_${i}`, cw, sig: cw.signalId, x: cw.polygon[0][0] + 0.8 + r() * 2.4, z: north ? 28.2 : 35.8, dir: north ? 1 : -1, moving: false, rogue: false });
        }
      });
      peds.push({ id: 'rogue', cw: d.crosswalks[0], sig: 'sigA', x: 14, z: 28.2, dir: 1, moving: false, rogue: true, done: false });
    },
    step(sim, dt) {
      const ebApproach = sim.byKind('car').some((c) => Math.abs(c.pos[2] - 30.5) < 0.1 && c.pos[0] > -12 && c.pos[0] < -4);
      for (const p of peds) {
        const s = sim.signals[p.sig];
        if (!p.moving && (p.rogue ? !p.done && sim.t > 3 && s.state === 'carGo' && s.tIn < 12 && ebApproach : s.state === 'walk' && s.tIn < 2)) p.moving = p.done = true;
        if (!p.moving) continue;
        p.z += p.dir * (p.rogue ? 0.6 : 1.3) * dt;
        if (p.z > 35.8 || p.z < 28.2) { p.z = Math.max(28.2, Math.min(35.8, p.z)); p.dir = -p.dir; p.moving = false; }
      }
    },
    snapshot: () => peds.map((p) => ({ id: p.id, kind: 'ped', pos: [p.x, 0, p.z], quat: [0, 0, 0, 1], a: [0, 1.3, 0, 0] })),
  };
}

async function makeSim(seed = 1723) {
  await initPhysics();
  const sim = createSim({ seed, district: structuredClone(district) });
  const tr = traffic.createSystem(), peds = stubPeds();
  sim.register(signals.createSystem()).register(tr).register(peds);
  return { sim, tr, peds };
}

// 2D oriented-box overlap (separating axis) on the x/z footprint.
function footprint(pos, quat, len, wid) {
  const c = 1 - 2 * quat[1] * quat[1], s = -2 * quat[1] * quat[3]; // yaw cos/sin (+x forward, dir=(c,s) in x/z)
  return { x: pos[0], z: pos[2], ax: [[c, s], [-s, c]], h: [len / 2, wid / 2] };
}
function overlap(A, B) {
  for (const ax of [...A.ax, ...B.ax]) {
    const proj = (O) => Math.abs(O.ax[0][0] * ax[0] + O.ax[0][1] * ax[1]) * O.h[0] + Math.abs(O.ax[1][0] * ax[0] + O.ax[1][1] * ax[1]) * O.h[1];
    if (Math.abs((B.x - A.x) * ax[0] + (B.z - A.z) * ax[1]) > proj(A) + proj(B)) return false;
  }
  return true;
}

test('60 s run: no overlaps, crosswalk respect, tram loops + dwells', async () => {
  const { sim, tr } = await makeSim();
  const lanes = tr.lanes();
  let overlaps = 0, crossViolations = 0, holds = 0, dwells = 0, wasDwell = false, maxDoors = 0, respawns = 0, dwellLen = 0, dwellLens = [];
  for (let f = 0; f < 60 * 60; f++) {
    const before = new Map(tr.cars.map((c) => [c.id, { lane: c.lane, front: c.s + c.len / 2 }]));
    sim.step();
    const peds = sim.byKind('ped');
    for (const c of tr.cars) {
      const b = before.get(c.id);
      if (b.lane !== c.lane || c.s < b.front - c.len) { respawns++; continue; }
      const front = c.s + c.len / 2;
      for (const x of lanes[c.lane].crossings) {
        const occ = peds.some((p) => pointInPoly(p.pos[0], p.pos[2], x.cw.polygon));
        if (occ && b.front < x.sEntry && front >= x.sEntry) crossViolations++;
        if (occ && c.v < 0.1 && front < x.sEntry && front > x.sEntry - 6 && sim.signals[x.cw.signalId].state === 'carGo') holds++;
      }
    }
    const boxes = tr.cars.map((c) => footprint(c.pose.pos, c.pose.quat, c.len, c.wid));
    boxes.push(footprint(tr.tram.pose.pos, tr.tram.pose.quat, 11, 3));
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) if (overlap(boxes[i], boxes[j])) overlaps++;
    const t = tr.tram, dw = t.mode === 'dwell';
    if (dw && !wasDwell) { dwells++; assert.ok(Math.abs(t.pose.pos[0] - 18.4) < 0.5, `tram stops at stop, x=${t.pose.pos[0]}`); }
    if (dw) dwellLen += sim.dt; else if (wasDwell) { dwellLens.push(dwellLen); dwellLen = 0; }
    wasDwell = dw; maxDoors = Math.max(maxDoors, t.doors);
  }
  assert.equal(overlaps, 0, 'vehicle footprints overlapped');
  assert.equal(crossViolations, 0, 'car entered occupied crosswalk');
  assert.ok(holds > 0, 'some car held for the jaywalker on green');
  assert.ok(tr.tram.laps >= 1, `tram laps ${tr.tram.laps}`);
  assert.ok(dwells >= 2, `tram dwells ${dwells}`);
  for (const d of dwellLens) assert.ok(Math.abs(d - 8) < 0.05, `dwell ${d}`);
  assert.equal(maxDoors, 1);
  assert.ok(respawns > 0, 'cars respawned at lane end');
  const moved = tr.cars.reduce((a, c) => a + c.dist, 0);
  assert.ok(moved > 12 * 150, `traffic flows, total ${moved.toFixed(0)} m`);
  assert.ok(tr.cars.some((c) => VARIANTS[c.variant].name === 'minibus') && tr.cars.some((c) => VARIANTS[c.variant].name === 'taxiRed'));
});

test('deterministic tape hash', async () => {
  const h = async (seed) => { const { sim } = await makeSim(seed); return tapeHash(await record(sim, { fps: 30, seconds: 20 })); };
  const a = await h(1723);
  assert.equal(a, await h(1723));
  assert.notEqual(a, await h(7));
});

test('views render from tape state only', async () => {
  const { sim, tr } = await makeSim();
  for (let i = 0; i < 120; i++) sim.step();
  const snap = sim.snapshot();
  const meta = { actors: Object.fromEntries(snap.map((e) => [e.id, { kind: e.kind }])) };
  const v = traffic.createView(THREE, district, meta), sv = signals.createView(THREE, district, meta);
  const st = new Map(snap.map((e) => [e.id, { ...e }]));
  v.apply(st, 2); sv.apply(st, 2);
  const tramG = v.group.getObjectByName(`traffic.${TRAM_ID}`);
  assert.ok(tramG && Math.abs(tramG.position.x - tr.tram.pose.pos[0]) < 1e-6);
  assert.equal(v.group.children.length, tr.cars.length + 1);
  for (const c of tr.cars) { // model +x (bonnet) points along the lane
    const fwd = new THREE.Vector3(1, 0, 0).applyQuaternion(v.group.getObjectByName(`traffic.${c.id}`).quaternion);
    assert.ok(fwd.x * c.pose.dir[0] + fwd.z * c.pose.dir[1] > 0.999, `${c.id} faces its lane`);
  }
  st.get(TRAM_ID).a = [1, 1, 0, 1];
  v.apply(st, 2);
  assert.ok(tramG.children.some((m) => m.material && m.material.emissiveIntensity === 4), 'brake lights on');
  assert.ok(sv.group.children.length === 2);
});

test('vehicle files: parts, sizes and orientation the view relies on', () => {
  let bytes = 0;
  for (const [file, variant] of [['taxi', 'taxiRed'], ['saloon', 'sedanGrey'], ['estate', 'sedanSilver'], ['minibus', 'minibus']]) {
    const b = readFileSync(new URL(`../assets/veh-${file}.glb`, import.meta.url));
    bytes += b.length;
    const d = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)));
    assert.deepEqual(d.nodes.map((n) => n.name), ['near', 'far', 'wheel', 'plate_0', 'plate_1', 'plate_2', 'plate_3']);
    const { axles, head } = d.nodes[0].extras, V = VARIANTS.find((v) => v.name === variant);
    assert.ok(axles[0] > 0 && axles[1] < 0 && head[0] > V.len * 0.45, `${file} faces +x`);
    const paint = d.meshes[0].primitives.filter((p) => d.materials[p.material].name === 'veh.paint').map((p) => d.accessors[p.attributes.POSITION]);
    const size = [0, 1, 2].map((k) => (Math.max(...paint.map((a) => a.max[k])) - Math.min(...paint.map((a) => a.min[k]))) * d.nodes[0].scale[k]);
    assert.ok(Math.abs(size[0] - V.len) < 0.12 && size[2] > V.wid - 0.1 && size[2] < V.wid + 0.45, `${file} fills its footprint (mirrors stand out): ${size}`);
    const tris = d.meshes[0].primitives.reduce((s, p) => s + d.accessors[p.indices].count / 3, 0);
    assert.ok(tris < 16000, `${file} near body ${tris} triangles`);
  }
  assert.ok(bytes < 1.5e6, `vehicle files ${bytes} bytes`);
});
