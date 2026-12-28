// quality.js: the preset table and the guess at a visitor's computer.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS, ORDER, Q, LIVE, LIVE_U, below, guess, setLive, texSize } from '../quality.js';
import { QUALITY } from '../lighting.js';

test('presets: the same switches in each, and never more in a lower one', () => {
  const keys = Object.keys(PRESETS.high), live = Object.keys(PRESETS.high.live);
  for (let i = 0; i < ORDER.length; i++) {
    const p = PRESETS[ORDER[i]], q = PRESETS[ORDER[i + 1]];
    assert.deepEqual(Object.keys(p), keys); assert.deepEqual(Object.keys(p.live), live); assert.ok(QUALITY[p.lights], p.lights);
    assert.deepEqual([...p.size].sort((a, b) => b - a), p.size, 'finest first');
    if (!q) continue;
    for (const k of ['px', 'tex', 'aniso', 'people', 'rain', 'splash']) assert.ok(p[k] < q[k], k);
    for (const k of live) assert.ok(k === 'lod' ? p.live[k] > q.live[k] : p.live[k] <= q.live[k], k);
    assert.ok(QUALITY[p.lights].lamps <= QUALITY[q.lights].lamps && QUALITY[p.lights].shadow <= QUALITY[q.lights].shadow);
  }
  assert.equal(below('high'), 'medium'); assert.equal(below('low'), 'low');
});

test('the film and the tools get everything', () => {
  assert.equal(Q.name, 'high'); assert.equal(texSize(1024), 1024); assert.equal(LIVE.discs, 16);
});

test('stepping changes the shared uniforms in place', () => {
  const u = LIVE_U.discs; setLive('low');
  assert.equal(LIVE.discs, PRESETS.low.live.discs); assert.ok(LIVE_U.discs === u && u.value === LIVE.discs);
  setLive('nonsense'); assert.equal(LIVE.name, 'low'); setLive('high'); assert.equal(u.value, 16);
});

test('the guess: names, speed, and the rest of the computer', () => {
  const angle = (s) => `ANGLE (${s}, D3D11)`;
  for (const [name, gflops, want] of [
    [angle('Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0'), 260, 'low'], [angle('Intel, Intel(R) UHD Graphics 620 Direct3D11'), 900, 'low'],
    [angle('Intel, Intel(R) Iris(R) Xe Graphics Direct3D11'), 1100, 'medium'], [angle('AMD, AMD Radeon(TM) Graphics Direct3D11'), 1000, 'medium'],
    ['ANGLE (Apple, ANGLE Metal Renderer: Apple M1, Unspecified Version)', 1900, 'medium'], ['ANGLE (Apple, ANGLE Metal Renderer: Apple M3 Max, Unspecified Version)', 9000, 'high'],
    [angle('NVIDIA, NVIDIA GeForce RTX 3060 Laptop GPU'), 7000, 'high'], [angle('NVIDIA, NVIDIA GeForce RTX 3060 Laptop GPU'), 300, 'medium'], // asleep on battery
    ['ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)', null, 'low'], ['Mali-G78', 700, 'low'],
    ['WebKit WebGL', 300, 'low'], ['WebKit WebGL', 1500, 'medium'], ['WebKit WebGL', 6000, 'high'], ['', null, 'medium'],
  ]) assert.equal(guess({ name, gflops }), want, `${name} ${gflops}`);
  const rtx = { name: 'NVIDIA GeForce RTX 4070', gflops: 9000 };
  assert.equal(guess({ ...rtx, cores: 4 }), 'medium'); assert.equal(guess({ ...rtx, memory: 2 }), 'low'); assert.equal(guess({ ...rtx, maxTexture: 4096 }), 'low'); assert.equal(guess({ ...rtx, touch: true }), 'medium');
});
