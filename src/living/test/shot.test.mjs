// shot.test.mjs — camera/shot.js against a stub tape reader (no dependency on other lanes). Run: node --test test/shot.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { evalShot, smoothedActorPos, frameCount, frameTime } from '../camera/shot.js';

// Stub tape: ped_hero walks +z at 1.2 m/s with a 0.1 m sideways sway (period 1 s); absent before t=1.
const SPEED = 1.2;
const stubReader = {
  at(t) {
    const m = new Map();
    if (t >= 1) m.set('ped_hero', { pos: [14 + 0.1 * Math.sin(2 * Math.PI * t), 0, 20 + SPEED * t], quat: [0, 0, 0, 1], a: [0, SPEED, 1, 6] });
    return m;
  },
};
const close = (a, b, eps = 1e-9) => a.every((v, i) => Math.abs(v - b[i]) < eps);

const base = {
  name: 'x', t0: 0, t1: 6, fps: 30, interp: 'catmull',
  keys: [
    { t: 0, pos: [0, 6, 0], target: [0, 0, 10], fov: 40 },
    { t: 2, pos: [2, 5, 1], target: [1, 0, 10], fov: 36 },
    { t: 5, pos: [3, 1.6, 4], target: [2, 1, 12], fov: 30 },
  ],
};

test('catmull passes through every key and clamps outside', () => {
  for (const k of base.keys) {
    const c = evalShot(base, k.t);
    assert.ok(close(c.pos, k.pos) && close(c.target, k.target) && Math.abs(c.fov - k.fov) < 1e-9);
  }
  assert.deepEqual(evalShot(base, 9).pos, [3, 1.6, 4]);
  assert.deepEqual(evalShot(base, -1).pos, [0, 6, 0]);
});

test('catmull is C1: no velocity jump across a key', () => {
  const e = 1e-4, v = (t) => evalShot(base, t).pos[1];
  const left = (v(2) - v(2 - e)) / e, right = (v(2 + e) - v(2)) / e;
  assert.ok(Math.abs(left - right) < 1e-2, `${left} vs ${right}`);
});

test('follow smoothing cancels sway, has no lag, and is seekable', () => {
  // Window 1 s = one sway period -> sway averages out; centred window -> no lag on the linear part.
  const p = smoothedActorPos(stubReader, 'ped_hero', 3, 1);
  assert.ok(close(p, [14, 0, 20 + SPEED * 3], 1e-9), String(p));
  const shot = { ...base, follow: { actorId: 'ped_hero', lookOffset: [0, 1.3, 0], window: 1 } };
  const fwd = [2, 2.5, 3, 3.5, 4].map((t) => evalShot(shot, t, stubReader));
  const rev = [4, 3.5, 3, 2.5, 2].map((t) => evalShot(shot, t, stubReader)).reverse();
  assert.deepEqual(fwd, rev);
  assert.ok(close(fwd[2].target, [14, 1.3, 20 + SPEED * 3 + 0]));
});

test('followWeight blends key target and actor target', () => {
  const shot = { ...base, follow: { actorId: 'ped_hero', window: 1 }, keys: base.keys.map((k) => ({ ...k, followWeight: 0.5 })) };
  const a = smoothedActorPos(stubReader, 'ped_hero', 3, 1), k = evalShot(base, 3).target;
  assert.ok(close(evalShot(shot, 3, stubReader).target, k.map((v, i) => (v + a[i]) / 2)));
});

test('follow falls back to key target when the actor is absent', () => {
  const shot = { ...base, follow: { actorId: 'ped_hero', window: 0.4 } };
  assert.deepEqual(evalShot(shot, 0, stubReader).target, evalShot(base, 0).target);
});

test('follow offset makes keys relative; track follows a fraction of the drift', () => {
  const rel = { ...base, follow: { actorId: 'ped_hero', offset: [0, 0, -5], window: 1 } };
  const a = smoothedActorPos(stubReader, 'ped_hero', 4, 1), k = evalShot(base, 4).pos;
  assert.ok(close(evalShot(rel, 4, stubReader).pos, [a[0] + k[0], a[1] + k[1], a[2] - 5 + k[2]]));
  const tr = { ...base, t0: 2, follow: { actorId: 'ped_hero', track: 0.5, window: 1 } };
  const dz = evalShot(tr, 4, stubReader).pos[2] - evalShot(base, 4).pos[2];
  assert.ok(Math.abs(dz - 0.5 * SPEED * 2) < 1e-9, String(dz));
});

test('dof focus follows camera-target distance unless fixed', () => {
  const c = evalShot({ ...base, dof: { fstop: 2 } }, 1);
  assert.ok(Math.abs(c.dof.focusDist - Math.hypot(...c.target.map((v, i) => v - c.pos[i]))) < 1e-9);
  assert.equal(evalShot({ ...base, dof: { focusDist: 7, fstop: 4 } }, 1).dof.focusDist, 7);
  assert.equal(evalShot(base, 1).dof, null);
  const rack = { ...base, dof: { focusDist: 9, fstop: 2 }, keys: base.keys.map((k, i) => (i === 1 ? k : { ...k, focus: 3 + i })) };
  assert.equal(evalShot(rack, 0).dof.focusDist, 3);
  assert.equal(evalShot(rack, 5).dof.focusDist, 5);
  assert.ok(Math.abs(evalShot(rack, 2.5).dof.focusDist - 4) < 1e-9); // linear-in-time between the two rack keys (t 0 and 5)
});

test('umbrella_crane: ~12 s crane from tram-wire height to eye level, following ped_hero', () => {
  const s = JSON.parse(fs.readFileSync(new URL('../shots/umbrella_crane.json', import.meta.url)));
  assert.ok(Math.abs(s.t1 - s.t0 - 12) < 1, `${s.t1 - s.t0}`);
  assert.equal(s.follow.actorId, 'ped_hero');
  assert.equal(frameCount(s), Math.round((s.t1 - s.t0) * 30));
  assert.equal(frameTime(s, 0), s.t0);
  for (let i = 1; i < s.keys.length; i++) assert.ok(s.keys[i].t > s.keys[i - 1].t, 'keys sorted');
  assert.ok(s.keys[0].pos[1] >= 5.5, 'starts near tram-wire height');
  assert.ok(Math.abs(s.keys.at(-1).pos[1] - 1.6) < 0.25, 'ends at eye level');
  // crane only descends (sampled at frame rate)
  let prev = Infinity;
  for (let f = 0; f < frameCount(s); f++) {
    const y = evalShot(s, frameTime(s, f)).pos[1];
    assert.ok(y <= prev + 1e-9, `rises at f${f}`);
    prev = y;
  }
});
