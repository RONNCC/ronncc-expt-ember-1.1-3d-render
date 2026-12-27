// Pedestrians lane test against a stub district/navmesh/signals/traffic built to the shared contract.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import * as THREE from 'three';
import { createSystem, createView, HERO_ID, HERO_VARIANT } from '../actors/pedestrians.js';

// --- stub world: road along x (z 20..34), sidewalks both sides, two signalled crosswalks, buildings + a kiosk
const NORTH = { x0: -40, x1: 80, z0: 10, z1: 20, y: 0.15 };
const SOUTH = { x0: -40, x1: 80, z0: 34, z1: 50, y: 0.15 };
const CW = [{ x0: 12, x1: 16, z0: 20, z1: 34, y: 0.02, id: 'cw0', sig: 'sig0' }, { x0: 50, x1: 54, z0: 20, z1: 34, y: 0.02, id: 'cw1', sig: 'sig1' }];
const RECTS = [NORTH, SOUTH, ...CW];
const box = (cx, cz, hx, hz, h = 5) => ({ type: 'box', center: [cx, h, cz], half: [hx, h, hz], rotY: 0 });
const COLLIDERS = [box(20, 5, 60, 5), box(20, 55, 60, 5), { type: 'box', center: [30, 1.5, 42], half: [2, 1.5, 2], rotY: 0.4 }];
const GRACE = 8; // 14 m crosswalk at 2 m/s hurry speed = 7 s
const CYCLE = (walkFirst) => (walkFirst
  ? [{ state: 'walk', dur: 12 }, { state: 'dont', dur: 14 }]
  : [{ state: 'dont', dur: 14 }, { state: 'walk', dur: 12 }]);

function stubDistrict() {
  const inRect = (r, x, z) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1;
  const navmesh = {
    closestPoint([x, , z]) {
      let best = null, bd = Infinity;
      for (const r of RECTS) {
        const cx = Math.min(r.x1, Math.max(r.x0, x)), cz = Math.min(r.z1, Math.max(r.z0, z)), d = (cx - x) ** 2 + (cz - z) ** 2;
        if (d < bd) { bd = d; best = [cx, r.y, cz]; }
      }
      return best;
    },
    randomPoint(rng) {
      const r = rng() < 0.4 ? NORTH : SOUTH;
      return [r.x0 + rng() * (r.x1 - r.x0), r.y, r.z0 + rng() * (r.z1 - r.z0)];
    },
    findPath(a, b) {
      const side = (p) => (p[2] < 20 ? 'n' : p[2] > 34 ? 's' : 'c');
      if (side(a) === side(b) || side(a) === 'c' || side(b) === 'c') return [a, b];
      const c = CW.reduce((m, r) => (Math.abs((r.x0 + r.x1) / 2 - a[0]) + Math.abs((r.x0 + r.x1) / 2 - b[0]) < Math.abs((m.x0 + m.x1) / 2 - a[0]) + Math.abs((m.x0 + m.x1) / 2 - b[0]) ? r : m));
      const cx = (c.x0 + c.x1) / 2, [zA, zB] = side(a) === 'n' ? [19.5, 34.5] : [34.5, 19.5];
      return [a, [cx, 0.15, zA], [cx, 0.15, zB], b];
    },
  };
  return {
    navmesh,
    lanes: [{ id: 'eb', points: [[-40, 0, 24], [80, 0, 24]], width: 3.5, speedLimit: 10, oneWay: true }],
    crosswalks: CW.map((r) => ({ id: r.id, polygon: [[r.x0, r.z0], [r.x1, r.z0], [r.x1, r.z1], [r.x0, r.z1]], signalId: r.sig, crossesLanes: ['eb'] })),
    signals: [{ id: 'sig0', pos: [12, 0, 20], cycle: CYCLE(true) }, { id: 'sig1', pos: [50, 0, 20], cycle: CYCLE(false) }],
    spawns: { pedestrians: [[[-38, 11], [-30, 11], [-30, 19], [-38, 19]], [[70, 36], [78, 36], [78, 48], [70, 48]]], vehicles: ['eb'] },
    colliders: COLLIDERS,
    anchors: { shopDoor: [18.4, 0, 49.5], alley: [38, 0, 45], zebra: [14, 0.02, 27] },
  };
}

// mulberry32 seeded by string hash, as core.js rng(streamName) per contract
function makeRng(seed, name) {
  let h = 2166136261 ^ seed;
  for (const ch of name) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const stateAt = (sig, t) => {
  const total = sig.cycle.reduce((s, c) => s + c.dur, 0);
  let u = t % total;
  for (const c of sig.cycle) { if (u < c.dur) return { state: c.state, since: u }; u -= c.dur; }
};

function makeSim(seed, district) {
  const sim = { seed, t: 0, frame: 0, dt: 1 / 60, district, navmesh: district.navmesh, signals: {}, systems: [] };
  sim.rng = (name) => makeRng(seed, name);
  const signals = {
    name: 'signals', kinds: ['signal'],
    init() { this.step(); },
    step() { for (const s of district.signals) sim.signals[s.id] = stateAt(s, sim.t); },
    snapshot: () => [],
  };
  // two cars on the eastbound lane that stop before a crosswalk on 'walk'
  const cars = [{ x: -30 }, { x: 30 }];
  const traffic = {
    name: 'traffic', kinds: ['car'],
    init() {},
    step(_s, dt) {
      for (const c of cars) {
        // cars hold during walk and the clearance interval after it (real signal plans have one)
        const stop = CW.some((r) => (sim.signals[r.sig].state === 'walk' || sim.signals[r.sig].since < GRACE) && c.x < r.x0 - 1 && c.x > r.x0 - 4);
        if (!stop) c.x += 8 * dt;
        if (c.x > 80) c.x = -40;
      }
    },
    snapshot: () => cars.map((c, i) => ({ id: `car_${i}`, kind: 'car', pos: [c.x, 0, 24], quat: [0, Math.SQRT1_2, 0, Math.SQRT1_2], a: [0, 0, 0, 0] })),
  };
  const peds = createSystem();
  sim.systems.push(signals, traffic, peds);
  for (const s of sim.systems) s.init(sim, district);
  sim.step = () => { sim.t += sim.dt; sim.frame++; for (const s of sim.systems) s.step(sim, sim.dt); };
  return { sim, peds };
}

function run(seed, seconds, onSample) {
  const district = stubDistrict();
  const { sim, peds } = makeSim(seed, district);
  const h = createHash('sha256');
  const frames = Math.round(seconds / sim.dt);
  for (let f = 1; f <= frames; f++) {
    sim.step();
    if (f % 2 === 0) { // 30 fps sampling, like tape.record
      const snap = peds.snapshot(sim);
      h.update(new Float32Array(snap.flatMap((s) => [...s.pos, ...s.quat, ...s.a])));
      onSample?.(snap, sim);
    }
  }
  return h.digest('hex');
}

test('deterministic across runs, seed-sensitive', () => {
  assert.equal(run(1723, 10), run(1723, 10));
  assert.notEqual(run(1723, 10), run(7, 10));
});

test('60 s run: colliders, crosswalk signals, speeds, umbrellas, hero, CPU budget', () => {
  const district = stubDistrict();
  const solid = district.colliders.map((b) => ({ ...b, c: Math.cos(b.rotY), s: Math.sin(b.rotY) }));
  let speedSum = 0, speedN = 0, insideBuilding = 0, onRed = 0, heroCrossings = 0, lastHeroSide = null, umbrellas = 0, n = 0;
  const ids = new Set();
  const cpu0 = process.cpuUsage();
  run(1723, 60, (snap, sim) => {
    n = snap.length;
    umbrellas = snap.filter((s) => s.a[2] === 1).length;
    for (const s of snap) {
      ids.add(s.id);
      const [x, , z] = s.pos;
      assert.ok(Number.isFinite(x) && Number.isFinite(z), `${s.id} finite`);
      for (const b of solid) {
        const dx = x - b.center[0], dz = z - b.center[2];
        if (Math.abs(b.c * dx - b.s * dz) < b.half[0] && Math.abs(b.s * dx + b.c * dz) < b.half[2]) insideBuilding++;
      }
      for (const r of CW) {
        const sig = sim.signals[r.sig];
        if (sig.state === 'dont' && sig.since > GRACE && x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1) onRed++;
      }
      if (s.a[1] > 0.3) { speedSum += s.a[1]; speedN++; }
      if (s.id === HERO_ID) {
        assert.equal(s.a[2], 1);
        assert.equal(s.a[3], HERO_VARIANT);
        const side = z < 20 ? 'n' : z > 34 ? 's' : null;
        if (side && lastHeroSide && side !== lastHeroSide) heroCrossings++;
        if (side) lastHeroSide = side;
      }
    }
  });
  const cpu = process.cpuUsage(cpu0);
  const cpuS = (cpu.user + cpu.system) / 1e6;
  const mean = speedSum / speedN;
  console.log(`peds=${n} umbrellas=${umbrellas} meanSpeed=${mean.toFixed(3)} heroCrossings=${heroCrossings} cpu=${cpuS.toFixed(2)}s`);
  assert.equal(n, 80);
  assert.ok(ids.has(HERO_ID));
  assert.equal(insideBuilding, 0, 'nobody inside building colliders');
  assert.equal(onRed, 0, 'nobody on a crosswalk during dont after grace');
  assert.ok(mean >= 1.1 && mean <= 1.6, `mean walking speed ${mean}`);
  assert.ok(umbrellas >= 12 && umbrellas <= 40, `umbrellas ${umbrellas}`);
  assert.ok(heroCrossings >= 2, `hero crossed ${heroCrossings}x`);
  assert.ok(cpuS < 30, `cpu ${cpuS}s`);
});

test('view poses instances from tape state only', () => {
  const meta = { actors: { [HERO_ID]: { kind: 'ped' }, ped_001: { kind: 'ped' }, car_0: { kind: 'car' } } };
  const view = createView(THREE, null, meta);
  assert.deepEqual(view.ids, ['ped_001', HERO_ID]);
  const st = (phase) => new Map([
    [HERO_ID, { pos: [14, 0.02, 27], quat: [0, 0, 0, 1], a: [phase, 1.3, 1, HERO_VARIANT] }],
    ['ped_001', { pos: [0, 0.15, 12], quat: [0, 0, 0, 1], a: [phase, 1.3, 0, 2] }],
  ]);
  const m = new THREE.Matrix4(), v = new THREE.Vector3();
  view.apply(st(0.5), 0);
  const legA = view.meshes.leg.instanceMatrix.array.slice();
  view.meshes.canopy.getMatrixAt(1, m); // hero (sorted index 1) has an open umbrella above head height
  assert.ok(v.setFromMatrixPosition(m).y > 2 && m.determinant() !== 0);
  view.meshes.canopy.getMatrixAt(0, m); // ped_001 has none
  assert.equal(m.determinant(), 0);
  view.apply(st(2.0), 0);
  assert.notDeepEqual(view.meshes.leg.instanceMatrix.array, legA, 'legs swing with a0');
  view.apply(st(0.5), 0);
  assert.deepEqual(view.meshes.leg.instanceMatrix.array, legA, 'pose is a pure function of state');
});

test('knee never snaps straight: the shin keeps a flex floor through the cycle', () => {
  const meta = { actors: { ped_001: { kind: 'ped' } } };
  const view = createView(THREE, null, meta);
  const thigh = new THREE.Vector3(), shin = new THREE.Vector3(), m = new THREE.Matrix4();
  let minFlex = Infinity;
  for (let ph = 0; ph < Math.PI * 2; ph += 0.1) {
    view.apply(new Map([['ped_001', { pos: [0, 0, 0], quat: [0, 0, 0, 1], a: [ph, 2, 0, 0] }]]), 0);
    view.meshes.leg.getMatrixAt(0, m); thigh.set(0, -1, 0).transformDirection(m);
    view.meshes.shin.getMatrixAt(0, m); shin.set(0, -1, 0).transformDirection(m);
    minFlex = Math.min(minFlex, Math.acos(Math.min(1, thigh.dot(shin))));
  }
  // 0.06 of the 0.75 rad flex amplitude at full speed = 0.045 rad floor
  assert.ok(minFlex > 0.03, `min knee flex ${minFlex.toFixed(3)} rad`);
});

test('view spreads bodies the tape stacked at the Wing Kee door', () => {
  const ids = ['ped_001', 'ped_002', 'ped_003'];
  const view = createView(THREE, null, { actors: Object.fromEntries(ids.map((id) => [id, { kind: 'ped' }])) });
  view.apply(new Map(ids.map((id) => [id, { pos: [18.4, 0, 53.4], quat: [0, 0, 0, 1], a: [0, 0, 0, 0] }])), 0);
  const at = ids.map((_, i) => { const m = new THREE.Matrix4(); view.blobs.getMatrixAt(i, m); return new THREE.Vector3().setFromMatrixPosition(m); });
  for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) assert.ok(at[i].distanceTo(at[j]) > 0.65, `${i}/${j} ${at[i].distanceTo(at[j])}`);
  assert.ok(at.every((v) => v.z >= 53.7 - 1e-6), 'nobody back inside the doorway');
});

test('view varies phase and limb swing across ids sharing a tape phase', () => {
  const ids = ['ped_001', 'ped_002', 'ped_003', 'ped_004'];
  const view = createView(THREE, null, { actors: Object.fromEntries(ids.map((id) => [id, { kind: 'ped' }])) });
  view.apply(new Map(ids.map((id, i) => [id, { pos: [i * 2, 0, 10], quat: [0, 0, 0, 1], a: [1.0, 1.3, 0, 3] }])), 0);
  const legDir = (i) => {
    const m = new THREE.Matrix4();
    view.meshes.leg.getMatrixAt(2 * i, m);
    return new THREE.Vector3(0, -1, 0).transformDirection(m);
  };
  const armDir = (i) => {
    const m = new THREE.Matrix4();
    view.meshes.arm.getMatrixAt(2 * i, m);
    return new THREE.Vector3(0, -1, 0).transformDirection(m);
  };
  const legs = ids.map((_, i) => legDir(i));
  const arms = ids.map((_, i) => armDir(i));
  const maxLegDiff = Math.max(...legs.flatMap((a, i) => legs.slice(i + 1).map((b) => a.distanceTo(b))));
  const maxArmDiff = Math.max(...arms.flatMap((a, i) => arms.slice(i + 1).map((b) => a.distanceTo(b))));
  assert.ok(maxLegDiff > 0.15, `expected varied leg pose, got max diff ${maxLegDiff.toFixed(3)}`);
  assert.ok(maxArmDiff > 0.05, `expected varied arm swing, got max diff ${maxArmDiff.toFixed(3)}`);
});
