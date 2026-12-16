import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initPhysics } from '../sim/core.js';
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
