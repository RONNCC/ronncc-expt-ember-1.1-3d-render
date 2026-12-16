import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { createSim, initPhysics } from '../sim/core.js';
import { createSystem, createView, TYPES } from '../actors/props.js';

await initPhysics();

const weatherStub = (wx) => ({ name: 'weather', kinds: ['weather'], snapshot: () => [{ id: 'weather', kind: 'weather', pos: [0, 0, 0], quat: [0, 0, 0, 1], a: [0, 0, wx, 0] }] });

// Stub kinematic car: drives +x through the first cone at 8 m/s for 1.5 s, then parks.
function carStub(target) {
  let body;
  const x0 = () => target.pos[0] - 6;
  return {
    name: 'traffic', kinds: ['car'],
    init(sim) {
      body = sim.physics.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(-100, 0.75, 0));
      sim.physics.createCollider(RAPIER.ColliderDesc.cuboid(2.2, 0.75, 0.9), body);
    },
    step(sim) {
      if (!target.pos) return;
      const t = Math.min(sim.t, 1.5);
      body.setNextKinematicTranslation({ x: x0() + 8 * t, y: 0.75, z: target.pos[2] });
    },
    snapshot: () => [],
  };
}

function run({ wx = 1.2, frames = 600, car = false } = {}) {
  const sim = createSim({ seed: 1723 });
  const target = {};
  if (car) sim.register(carStub(target));
  const props = createSystem();
  sim.register(props);
  sim.register(weatherStub(wx));
  const h = createHash('sha256');
  const cone0 = props.snapshot(sim).find((e) => TYPES[e.a[0]] === 'cone');
  target.pos = cone0.pos;
  let minY = Infinity, signAmp = 0, cone, sleptAt = null;
  for (let f = 0; f < frames; f++) {
    sim.step();
    const snap = props.snapshot(sim);
    for (const e of snap) {
      h.update(new Float32Array([...e.pos, ...e.quat, ...e.a]));
      minY = Math.min(minY, e.pos[1]);
      if (TYPES[e.a[0]] === 'sign' && sim.t > 1) signAmp = Math.max(signAmp, Math.abs(2 * Math.asin(e.quat[2])));
    }
    cone = snap.find((e) => e.id === cone0.id);
    if (sim.t > 1.5 && cone.a[1] && sleptAt === null) sleptAt = sim.t;
  }
  return { hash: h.digest('hex'), minY, signAmp, cone, cone0, sleptAt, snap: props.snapshot(sim), count: props.snapshot(sim).length };
}

test('deterministic, ~40 props, never below ground', () => {
  const a = run(), b = run();
  assert.equal(a.hash, b.hash);
  assert.equal(a.count, 40);
  assert.ok(a.minY > -0.01, `minY ${a.minY}`);
});

test('car knocks cone, cone sleeps within 5 s', () => {
  const r = run({ car: true, frames: 60 * 7 });
  const d = Math.hypot(r.cone.pos[0] - r.cone0.pos[0], r.cone.pos[2] - r.cone0.pos[2]);
  assert.ok(d > 0.5, `moved ${d}`);
  assert.ok(r.sleptAt !== null && r.sleptAt < 6.5, `slept at ${r.sleptAt}`);
  assert.ok(r.minY > -0.01, `minY ${r.minY}`);
});

test('sign swing grows with wind', () => {
  const calm = run({ wx: 1 }), windy = run({ wx: 5 });
  assert.ok(windy.signAmp > calm.signAmp * 2 && windy.signAmp > 0.05, `${calm.signAmp} vs ${windy.signAmp}`);
});

test('view builds meshes from snapshot', () => {
  const r = run({ frames: 10 });
  const v = createView(THREE);
  v.apply(new Map(r.snap.map((e) => [e.id, e])), 0);
  assert.equal(v.group.children.length, 40);
});
