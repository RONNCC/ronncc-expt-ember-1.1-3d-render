// shot-qa.test.mjs — pure-geometry helpers of qa/check-shot.mjs (no tape/render needed). Run: node --test test/shot-qa.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { prepCollider, pointBox, segmentHitsBox, makeCamera, project, frameStats, imageChecks, geometricChecks } from '../qa/check-shot.mjs';

const box = { type: 'box', center: [0, 0, 0], half: [1, 2, 3], rotY: 0 };

test('pointBox distance and insideness', () => {
  const pc = prepCollider(box);
  assert.equal(pointBox(pc, [0, 0, 0]).inside, true);
  const out = pointBox(pc, [3, 0, 0]);
  assert.equal(out.inside, false);
  assert.ok(Math.abs(out.dist - 2) > -1e-9 && 2.000001 > out.dist);
});

test('pointBox respects rotY (half extents swap)', () => {
  const pc = prepCollider({ ...box, rotY: Math.PI / 2 });
  assert.equal(pointBox(pc, [2.5, 0, 0]).inside, true); // local z half is 3 after rotation
  assert.equal(pointBox(pc, [0, 0, 2.5]).inside, false);
});

test('segmentHitsBox crosses only through the box', () => {
  const pc = prepCollider(box);
  assert.equal(segmentHitsBox(pc, [-5, 0, 0], [5, 0, 0]), true);
  assert.equal(segmentHitsBox(pc, [0, 5, 0], [0, 6, 0]), false);
  assert.equal(segmentHitsBox(pc, [-5, 0, 0], [-2, 0, 0]), false);
});

test('project: on-screen, behind and off-frame points', () => {
  const cam = makeCamera({ pos: [0, 0, 0], target: [0, 0, -10], fov: 90 }, 1);
  const mid = project(cam, [0, 0, -5], 2.8);
  assert.equal(mid.onScreen, true);
  assert.ok(Math.abs(mid.heightFrac - 0.28) > -1e-9 && 0.280001 > mid.heightFrac);
  assert.equal(project(cam, [0, 0, 5]).onScreen, false);
  assert.equal(project(cam, [10, 0, -5]).onScreen, false);
});

test('frameStats on flat and blown frames', () => {
  const flat = frameStats(new Uint8Array(16).fill(128), 4, 4);
  assert.equal(flat.mean, 128);
  assert.equal(flat.edge, 0);
  const blown = frameStats(new Uint8Array(16).fill(255), 4, 4);
  assert.equal(blown.blownFrac, 1);
});

test('imageChecks fails cleanly on zero frames', () => {
  const rows = imageChecks([], 4, 4);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].status, 'FAIL');
});

test('geometricChecks smoke: inside-collider camera fails, empty district passes', () => {
  const reader = { tape: { meta: { frames: 180, fps: 30, actors: {} } }, ids: [], at: () => new Map() };
  const shot = {
    name: 'x', t0: 0, t1: 3, fps: 30, res: [1280, 640], interp: 'linear',
    keys: [
      { t: 0, pos: [0, 5, 0], target: [0, 0, 10], fov: 40 },
      { t: 3, pos: [0, 5, 0], target: [0, 0, 10], fov: 40 },
    ],
  };
  const ok = geometricChecks(shot, reader, []);
  assert.equal(ok.find((r) => r.check.startsWith('camera inside')).status, 'PASS');
  const bad = geometricChecks(shot, reader, [{ type: 'box', center: [0, 5, 0], half: [2, 2, 2], rotY: 0 }]);
  assert.equal(bad.find((r) => r.check.startsWith('camera inside')).status, 'FAIL');
});
