// cut.test.mjs — EDL validation for cut.mjs against the real m2 shots. Run: node --test test/cut.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { validateEDL } from '../cut.mjs';

const edl = JSON.parse(fs.readFileSync(new URL('../edits/m2.json', import.meta.url), 'utf8'));
const clone = () => JSON.parse(JSON.stringify(edl));

test('m2 EDL validates: 7 angles partition the timeline, frame counts sum', () => {
  const plan = validateEDL(edl);
  assert.equal(plan.segments.length, 7);
  assert.equal(plan.fps, 30);
  assert.equal(plan.res, '1280x640');
  assert.deepEqual(plan.segments.map((s) => s.frames), [90, 75, 75, 90, 60, 105, 105]);
  assert.equal(plan.totalFrames, 600);
  assert.equal(plan.totalDuration, 20);
  assert.equal(plan.segments[0].timelineT0, 0);
  assert.equal(plan.segments.at(-1).timelineT1, 20);
});

test('opening20 EDL cuts at requested frames and ends at frame 600', () => {
  const opening = JSON.parse(fs.readFileSync(new URL('../edits/opening20.json', import.meta.url), 'utf8'));
  const plan = validateEDL(opening);
  assert.deepEqual(plan.segments.map((segment) => segment.timelineT0 * plan.fps), [0, 188, 405, 585]);
  assert.deepEqual(plan.segments.map((segment) => segment.timelineT1 * plan.fps), [188, 405, 585, 600]);
  assert.equal(plan.totalFrames, 600);
});

test('rejects inverted and out-of-shot ranges', () => {
  const bad1 = clone(); bad1.segments[0].t1 = bad1.segments[0].t0;
  assert.throws(() => validateEDL(bad1), /bad range/);
  const bad2 = clone(); bad2.segments[0].t0 = 13;
  assert.throws(() => validateEDL(bad2), /outside shot/);
  const bad3 = clone(); bad3.segments[1].t1 = 99;
  assert.throws(() => validateEDL(bad3), /outside shot/);
});

test('rejects overlap, unknown shot, missing angle, empty EDL', () => {
  const bad1 = clone(); bad1.segments[1].t0 = 16;
  assert.throws(() => validateEDL(bad1), /overlaps/);
  const bad2 = clone(); bad2.segments[0].shot = 'no_such_shot';
  assert.throws(() => validateEDL(bad2), /unknown shot/);
  const bad3 = clone(); delete bad3.segments[0].angle;
  assert.throws(() => validateEDL(bad3), /missing angle/);
  assert.throws(() => validateEDL({ name: 'x', segments: [] }), /non-empty/);
});
