import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { initPhysics } from '../sim/core.js';
import { TapeReader } from '../sim/tape.js';
import { run } from '../record.mjs';

await initPhysics();
const story = new URL('../story/m2_rush.json', import.meta.url).pathname;
const go = (s) => run({ seconds: 50, out: `/tmp/director-test-${process.pid}`, story: s });

test('story is deterministic, beats fire and change the tape vs default', async () => {
  const a = await go(story), b = await go(story), base = await run({ seconds: 50, out: `/tmp/director-test-${process.pid}` });
  assert.equal(a.hash, b.hash);
  assert.notEqual(a.hash, base.hash);
  assert.equal(base.tape.meta.story, undefined);
  assert.deepEqual(a.tape.meta.story.fired.map((f) => f.kind), ['alight', 'goal', 'gust', 'goal', 'knock']);
  const alight = a.tape.meta.story.fired[0];
  assert.ok(alight.t >= 14 && alight.t < 20, `alight at ${alight.t} (tram doors open)`);
  assert.equal(a.tape.meta.story.sha256.length, 64);
  assert.equal(JSON.parse(readFileSync(story)).name, a.tape.meta.story.name);
});

test('opening20 records the hero crossing and moving tram', async () => {
  const out = await mkdtemp(join(tmpdir(), 'opening20-test-'));
  try {
    const storyUrl = new URL('../story/opening20.json', import.meta.url);
    const tape = (await run({ seconds: 20, out: join(out, 'opening20'), story: storyUrl.pathname })).tape;
    const reader = new TapeReader(tape), hero = 'ped_hero', tram = 'tram0';
    const { from, to } = JSON.parse(readFileSync(storyUrl)).beats.find((beat) => beat.actor === hero);
    const at = (id, frame) => reader.at(frame / tape.meta.fps).get(id);
    const start = at(hero, 0), crossingStart = at(hero, 188), crossingEnd = at(hero, 404);
    const tramStart = at(tram, 585), tramEnd = at(tram, 599);
    const dist = (a, b) => Math.hypot(a.pos[0] - b.pos[0], a.pos[2] - b.pos[2]);
    assert.ok(start && start.a[2] === 1, 'hero umbrella exists in frame 0');
    assert.ok(dist(start, { pos: from }) < dist(start, { pos: to }), 'hero starts on intended side');
    const progress = (crossingEnd.pos[0] - crossingStart.pos[0]) * (to[0] - from[0]) + (crossingEnd.pos[2] - crossingStart.pos[2]) * (to[2] - from[2]);
    assert.ok(progress > 0.5, 'hero advances toward crossing destination during frames 188..404');
    assert.ok(dist(tramStart, tramEnd) > 0.1, 'tram moves during frames 585..599');
  } finally {
    await rm(out, { recursive: true, force: true });
  }
});
