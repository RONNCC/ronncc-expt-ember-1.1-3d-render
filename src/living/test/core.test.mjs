import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createSim, initPhysics } from '../sim/core.js';
import { record, tapeHash, TapeReader, loadTape } from '../sim/tape.js';
import { run } from '../record.mjs';

// Stub system: rng-driven walker + a rapier dynamic body so physics is in the hash.
function stub() {
  let body, x = 0, rng;
  return {
    name: 'stub', kinds: ['ped'],
    init(sim) {
      rng = sim.rng('stub');
      body = sim.physics.createRigidBody(globalThis.__R.RigidBodyDesc.dynamic().setTranslation(0, 5, 0));
      sim.physics.createCollider(globalThis.__R.ColliderDesc.ball(0.3), body); // massless bodies ignore gravity
    },
    step(sim, dt) { x += rng() * dt; },
    snapshot() { const p = body.translation(); return [{ id: 'p0', kind: 'ped', pos: [x, p.y, 0], quat: [0, 0, 0, 1], a: [x, 1, 0, 0] }]; },
  };
}

async function tape(seed) {
  globalThis.__R = await initPhysics();
  const sim = createSim({ seed });
  sim.register(stub());
  return record(sim, { fps: 10, seconds: 2 });
}

test('same seed → identical hash; different seed differs', async () => {
  const [a, b, c] = [await tape(1723), await tape(1723), await tape(99)];
  assert.equal(await tapeHash(a), await tapeHash(b));
  assert.notEqual(await tapeHash(a), await tapeHash(c));
  assert.equal(a.meta.frames, 20);
  assert.ok(a.data[(19) * 11 + 1] < 5, 'body fell under gravity');
});

test('TapeReader lerps pos/a and slerps quat', () => {
  const s = Math.SQRT1_2;
  const data = new Float32Array([0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 10, 0, 0, 0, s, 0, s, 4, 0, 0, 0]);
  const r = new TapeReader(loadTape({ version: 1, fps: 1, frames: 2, ids: ['x'], actors: { x: { kind: 'car' } } }, data.buffer));
  const m = r.at(0.5).get('x');
  assert.deepEqual(m.pos.map((v) => +v.toFixed(5)), [5, 0, 0]);
  assert.equal(+m.a[0].toFixed(5), 2);
  const q45 = Math.sin(Math.PI / 8);
  assert.ok(Math.abs(m.quat[1] - q45) < 1e-5 && Math.abs(m.quat[3] - Math.cos(Math.PI / 8)) < 1e-5);
  assert.deepEqual(r.at(99).get('x').pos, [10, 0, 0]); // clamps
});

test('record.mjs with zero actor modules → empty tape', async () => {
  const d = await mkdtemp(join(tmpdir(), 'rec-'));
  const r = await run({ seconds: 1, fps: 5, out: join(d, 'e'), actors: pathToFileURL(join(d, 'none') + '/') });
  assert.equal(r.tape.meta.ids.length, 0);
  assert.equal(r.tape.data.length, 0);
  await rm(d, { recursive: true });
});

test('record.mjs loads stub systems from actors dir', async () => {
  const d = await mkdtemp(join(tmpdir(), 'rec-'));
  await mkdir(join(d, 'a'));
  await writeFile(join(d, 'a', 'traffic.js'), `export const createSystem = () => ({ name:'traffic', kinds:['car'], x:0,
    init(sim){ this.r = sim.rng('traffic'); }, step(sim,dt){ this.x += this.r()*dt; },
    snapshot(){ return [{ id:'car0', kind:'car', pos:[this.x,0,60], quat:[0,0,0,1], a:[0,0,1,0] }]; } });`);
  const o = { seconds: 1, fps: 5, actors: pathToFileURL(join(d, 'a') + '/') };
  const r1 = await run({ ...o, out: join(d, 'x') }), r2 = await run({ ...o, out: join(d, 'y') });
  assert.deepEqual(r1.tape.meta.ids, ['car0']);
  assert.equal(r1.hash, r2.hash);
  await rm(d, { recursive: true });
});
