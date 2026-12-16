// farm.test.mjs — chunk planning + resume logic for farm.mjs. Pure logic only, no renderer. Run: node --test test/farm.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { planChunks, chunkDone } from '../farm.mjs';

const seg = (i, t0, t1) => ({ shot: `shot${i}`, angle: `a${i}`, t0, t1, frames: Math.round((t1 - t0) * 30) });
const plan = { fps: 30, segments: [seg(0, 14, 17), seg(1, 17, 19.5), seg(2, 19.5, 22)] };

test('exact partition: chunks are frame-aligned, contiguous, never overlapping', () => {
  const chunks = planChunks(plan, { chunkFrames: 30 });
  const segFrames = plan.segments.map((s) => s.frames);
  assert.deepEqual(segFrames, [90, 75, 75]);
  for (const [si, frames] of segFrames.entries()) {
    const cs = chunks.filter((c) => c.seg === si);
    let next = 0;
    for (const c of cs) {
      assert.equal(c.startFrame, next);
      assert.equal(c.t0, plan.segments[si].t0 + c.startFrame / 30);
      assert.equal(c.t1, plan.segments[si].t0 + (c.startFrame + c.frames) / 30);
      next += c.frames;
    }
    assert.equal(next, frames);
  }
  assert.deepEqual(chunks.filter((c) => c.seg === 0).map((c) => c.frames), [30, 30, 30]);
  assert.deepEqual(chunks.filter((c) => c.seg === 1).map((c) => c.frames), [30, 30, 15]);
});

test('odd frame counts: a segment with a prime frame count splits without gaps', () => {
  const odd = { fps: 30, segments: [{ shot: 'x', angle: 'x', t0: 0, t1: 1, frames: 37 }] };
  const chunks = planChunks(odd, { chunkFrames: 10 });
  assert.deepEqual(chunks.map((c) => c.frames), [10, 10, 10, 7]);
  assert.equal(chunks.reduce((a, c) => a + c.frames, 0), 37);
  assert.equal(chunks.at(-1).t1, 37 / 30);
  assert.throws(() => planChunks(odd, { chunkFrames: 0 }), /positive integer/);
});

test('--only filter keeps just the listed segments, in order, with original indices', () => {
  const chunks = planChunks(plan, { chunkFrames: 45, only: [2, 0] });
  assert.deepEqual([...new Set(chunks.map((c) => c.seg))], [2, 0]);
  assert.equal(chunks.reduce((a, c) => a + c.frames, 0), 75 + 90);
  assert.throws(() => planChunks(plan, { only: [3] }), /--only 3/);
  assert.throws(() => planChunks(plan, { only: [0.5] }), /--only 0.5/);
});

test('resume skip: a fake manifest is kept only where the output exists and frame count matches', () => {
  const manifest = {
    chunks: [
      { id: 's00c00', frames: 30, bytes: 1234, framesProbed: 30 },
      { id: 's00c01', frames: 30, bytes: 0, framesProbed: null },
      { id: 's00c02', frames: 30, bytes: 1234, framesProbed: 29 },
      { id: 's01c00', frames: 15, bytes: 99, framesProbed: 15 },
    ],
  };
  const kept = manifest.chunks.filter((m) => chunkDone(m, { bytes: m.bytes, frames: m.framesProbed })).map((m) => m.id);
  assert.deepEqual(kept, ['s00c00', 's01c00']);
  assert.equal(chunkDone({ frames: 3 }, { bytes: 10, frames: 3 }), true);
  assert.equal(chunkDone({ frames: 3 }, { bytes: 0, frames: 3 }), false);
  assert.equal(chunkDone({ frames: 3 }, { bytes: 10, frames: null }), false);
});
