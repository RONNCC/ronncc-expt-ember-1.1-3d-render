import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { TONE, FOCUS, blurAt, installTone, createLens, PASSES } from '../walk-lens.js';

test('focus is gentle: sharp where one looks, soft close to the nose and a little far away', () => {
  assert.equal(blurAt(4, 4), 0);
  const p = 720; // points of a picture 720 high
  assert.ok(blurAt(0.45, 4) * p > 4, 'something held up to the face is soft');
  assert.ok(blurAt(300, 4) * p > 1 && blurAt(300, 4) * p < 3.5, 'the far end of the street only a little');
  assert.ok(blurAt(300, 60) * p < 1, 'looking down the street it is as good as sharp');
  assert.equal(blurAt(1.5, 10), 0, 'somebody one passes is sharp');
  assert.ok(blurAt(0.05, 1) <= FOCUS.most);
});

test('the tone curve goes into every material once, and leaves an unknown three alone', () => {
  const chunk = { tonemapping_pars_fragment: THREE.ShaderChunk.tonemapping_pars_fragment }, three = { ShaderChunk: chunk };
  assert.equal(installTone(three), true);
  assert.match(chunk.tonemapping_pars_fragment, /ACESFilmicToneMapping\( color \);\s+float peak/);
  assert.equal(installTone(three), false);
  assert.ok(TONE.top ** (1 / 2.2) * 255 < 250, 'nothing burns out');
});

test('no WebGL2, no lens: the page draws as before', () => {
  assert.equal(createLens(THREE, { renderer: { getContext: () => ({}) }, scene: null, camera: null }), null);
  for (const [k, f] of Object.entries(PASSES)) assert.match(f, /void main\(\)/, k);
});
