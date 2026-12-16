// rigs.test.mjs — camera/rigs.js against a synthetic tape read through the real TapeReader. Run: node --test test/rigs.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { TapeReader, STRIDE } from '../sim/tape.js';
import { compile, format, follow, pov, orbit, crane, dolly, rackFocus, pickActor } from '../camera/rigs.js';
import { evalShot } from '../camera/shot.js';

// Synthetic 60 s tape at 30 fps. car0 sedan (a2=2) eastbound; car1 red taxi (a2=0) westbound with a sideways sway whose
// period is exactly 31 tape frames (so a 31-frame window cancels it); car2 taxi far west; tram0 heading +z.
const FPS = 30, FRAMES = 1801, SWAY = 31 / FPS;
const YAW_W = [0, 1, 0, 0], YAW_S = [0, -Math.SQRT1_2, 0, Math.SQRT1_2], ID = [0, 0, 0, 1];
const ACTORS = {
  car0: { kind: 'car', at: (t) => [[-40 + 8 * t, 0, 27.5], ID, [0, 0, 2, 0]] },
  car1: { kind: 'car', at: (t) => [[80 - 9 * t, 0, 33.5 + 0.2 * Math.sin((2 * Math.PI * t) / SWAY)], YAW_W, [0, 0, 0, 0]] },
  car2: { kind: 'car', at: (t) => [[-100 + 5 * t, 0, 30.5], ID, [0, 0, 0, 0]] },
  tram0: { kind: 'tram', at: (t) => [[20, 0, 50 + 3 * t], YAW_S, [0, 0, 0, 0]] },
};
const ids = Object.keys(ACTORS);
const data = new Float32Array(FRAMES * ids.length * STRIDE);
for (let f = 0; f < FRAMES; f++) ids.forEach((id, k) => {
  const [pos, quat, a] = ACTORS[id].at(f / FPS), o = (f * ids.length + k) * STRIDE;
  data.set(pos, o); data.set(quat, o + 3); data.set(a, o + 7);
});
const tape = { meta: { version: 1, seed: 1723, dt: 1 / 60, fps: FPS, frames: FRAMES, seconds: 60, ids, actors: Object.fromEntries(ids.map((id) => [id, { kind: ACTORS[id].kind }])) }, data };
const close = (a, b, eps = 1e-3) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) < eps);

const taxiIntent = {
  name: 'taxi', t0: 2, t1: 12, fps: 30, res: [1280, 640], dof: { focusDist: 'follow', fstop: 4 },
  rig: { type: 'follow', actor: 'car0', pick: { kind: 'car', variant: 0, near: [14, 0, 32] }, offsetLocal: [-8, 2.4, 1], lookAhead: 0.6, lookHeight: 0.9, smoothingFrames: 31, heading: [1, 0], speed: 9 },
};

test('compile is deterministic (same intent + tape -> identical JSON)', () => {
  const a = format(compile(taxiIntent, new TapeReader(tape))), b = format(compile(taxiIntent, new TapeReader(tape)));
  assert.equal(a, b);
  const d = { name: 'd', t0: 0, t1: 10, rig: { type: 'dolly', from: { pos: [0, 2, 0], target: [0, 0, 10], fov: 40 }, to: { pos: [10, 2, 0], target: [10, 0, 10] } }, rack: { from: 1, to: 6 } };
  assert.equal(format(compile(d)), format(compile(structuredClone(d))));
});

test('follow is seekable, smooths sway, sits in the actor frame and looks ahead', () => {
  const rig = follow('car1', [-8, 2.4, 1], 0.6, 31, { lookHeight: 0.9 });
  const c = { t0: 2, t1: 12, reader: new TapeReader(tape) };
  const direct = rig(6, { ...c, reader: new TapeReader(tape) });
  for (const t of [9, 3, 11.4, 2]) rig(t, c);
  assert.deepEqual(rig(6, c), direct);
  // westbound: behind = +x, local right (+z) = world -z; sway (one period per window) averages out
  assert.ok(close(direct.pos, [80 - 54 + 8, 2.4, 33.5 - 1]), String(direct.pos));
  assert.ok(close(direct.target, [80 - 9 * 6.6, 0.9, 33.5]), String(direct.target));
});

test('pov rides the actor: eye and look rotate with its heading', () => {
  const s = pov('tram0', [2, 2.6, -1], { look: [0, 0, -10] })(4, { t0: 0, t1: 10, reader: new TapeReader(tape) });
  // heading +z: forward 2 -> +z, left 1 (local -z) -> world +x; looking left -> world +x
  assert.ok(close(s.pos, [21, 2.6, 64]), String(s.pos));
  assert.ok(close(s.target, [31, 2.6, 64]), String(s.target));
});

test('baked follow picks the taxi through the crossing and keys match the rig', () => {
  const reader = new TapeReader(tape), shot = compile(taxiIntent, reader);
  assert.equal(shot.rig.actor, 'car1'); // car0 is not a taxi, car2 never gets near the zebra
  assert.equal(shot.follow, undefined);
  assert.equal(shot.keys.length, 41);
  const rig = follow('car1', [-8, 2.4, 1], 0.6, 31, { lookHeight: 0.9 }), k = shot.keys[17];
  const s = rig(k.t, { t0: 2, t1: 12, reader });
  assert.ok(close(k.pos, s.pos) && close(k.target, s.target));
  // unbaked: native shot.js follow from the heading/speed hints
  const u = compile(taxiIntent);
  assert.deepEqual(u.follow, { actorId: 'car0', offset: [-8, 2.4, 1], lookOffset: [5.4, 0.9, 0], window: 1 });
  assert.equal(u.keys.length, 2);
  // pick.t: closest at that instant, not over the whole window
  const at = (t) => pickActor(reader, { pick: { kind: 'car', near: [-24, 0, 30], t } }, 0, 12);
  assert.deepEqual([at(2), at(11.6)], ['car0', 'car1']);
});

test('dolly / crane / orbit / rackFocus geometry', () => {
  const c = { t0: 0, t1: 10 }, from = { pos: [0, 2, 0], target: [0, 0, 10], fov: 40 }, to = { pos: [10, 2, 0], target: [10, 0, 10], fov: 30 };
  assert.deepEqual(dolly(from, to)(5, c), { pos: [5, 2, 0], target: [5, 0, 10], fov: 35 });
  assert.deepEqual(dolly(from, to)(0, c).pos, [0, 2, 0]);
  assert.ok(close(crane(from, to, 3)(5, c).pos, [5, 5, 0]));
  const o = orbit([14, 0, 32], 10, 180, { height: 4, ease: false });
  assert.ok(close(o(5, c).pos, [14, 4, 42]) && close(o(10, c).pos, [4, 4, 32]));
  const rf = rackFocus(1, 5, { t0: 2, t1: 4 });
  assert.deepEqual([rf(0, c), rf(3, c), rf(9, c)], [1, 3, 5]);
});

// Contract schema: {name, t0, t1, fps, res, keys:[{t,pos,target,fov}], interp, follow?, dof?}
function validate(s, file) {
  const vec = (v) => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite);
  assert.equal(s.name, file);
  assert.ok(s.t0 >= 0 && s.t1 <= 60 && s.t1 - s.t0 >= 8 && s.t1 - s.t0 <= 12, `${file} window ${s.t0}..${s.t1}`);
  assert.ok(Number.isInteger(s.fps) && s.fps > 0);
  assert.ok(s.res.length === 2 && s.res.every((v) => Number.isInteger(v) && v > 0));
  assert.ok(['catmull', 'linear'].includes(s.interp));
  assert.ok(s.keys.length >= 2 && s.keys[0].t === s.t0 && s.keys.at(-1).t === s.t1);
  s.keys.forEach((k, i) => {
    assert.ok(vec(k.pos) && vec(k.target) && k.fov > 0 && k.fov < 180, `${file} key ${i}`);
    if (i) assert.ok(k.t > s.keys[i - 1].t, `${file} keys sorted`);
  });
  if (s.follow) {
    assert.equal(typeof s.follow.actorId, 'string');
    for (const f of ['offset', 'lookOffset']) assert.ok(s.follow[f] === undefined || vec(s.follow[f]));
    assert.ok(s.follow.window > 0);
  }
  if (s.dof) assert.ok(s.dof.fstop > 0 && (s.dof.focusDist === 'follow' || s.dof.focusDist > 0));
}

test('shot library: 4 shots validate, are reproducible from their intent, and evaluate on a tape', () => {
  const reader = new TapeReader(tape);
  for (const file of ['tram_pov', 'drone_overhead', 'taxi_follow', 'shopfront_dolly']) {
    const text = fs.readFileSync(new URL(`../shots/${file}.json`, import.meta.url), 'utf8'), s = JSON.parse(text);
    validate(s, file);
    assert.equal(format(compile(s)), text, `${file} is not the compile() output of its own intent`);
    validate(compile(s, reader), file); // re-baked against a tape
    for (let t = s.t0; t <= s.t1; t += 0.5) {
      const e = evalShot(s, t, reader);
      assert.ok([...e.pos, ...e.target, e.fov].every(Number.isFinite), `${file} t=${t}`);
    }
  }
});
