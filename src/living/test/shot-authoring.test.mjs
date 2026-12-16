// shot-authoring.test.mjs — camera/shot-authoring.js: shot JSON built from a camera snapshot. Run: node --test test/shot-authoring.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeShotName, shotKeyFromCamera, addShotKey, shotFromCamera } from '../camera/shot-authoring.js';

test('shotKeyFromCamera rounds like Copy shot key and takes {x,y,z} vectors', () => {
  assert.deepEqual(
    shotKeyFromCamera({ t: 21.23456, pos: { x: 9.501, y: 5.604, z: 23.199 }, target: [10.004, 0.301, 29.499], fov: 40.04 }),
    { t: 21.235, pos: [9.5, 5.6, 23.2], target: [10, 0.3, 29.5], fov: 40 },
  );
});

test('shotKeyFromCamera omits fov when the camera model has none', () => {
  const k = shotKeyFromCamera({ t: 1, pos: [0, 0, 0], target: [1, 2, 3] });
  assert.deepEqual(k, { t: 1, pos: [0, 0, 0], target: [1, 2, 3] });
  assert.equal('fov' in k, false);
});

test('shotKeyFromCamera rejects non-finite t/pos/target/fov', () => {
  assert.throws(() => shotKeyFromCamera({ t: NaN, pos: [0, 0, 0], target: [0, 0, 0] }), TypeError);
  assert.throws(() => shotKeyFromCamera({ t: 0, pos: [0, Infinity, 0], target: [0, 0, 0] }), TypeError);
  assert.throws(() => shotKeyFromCamera({ t: 0, pos: [0, 0], target: [0, 0, 0] }), TypeError);
  assert.throws(() => shotKeyFromCamera({ t: 0, pos: [0, 0, 0], target: [0, 0, 0], fov: '40' }), TypeError);
});

test('addShotKey sorts by t and replaces a key at the same t', () => {
  const a = { t: 2, pos: [2, 0, 0], target: [0, 0, 0], fov: 40 };
  const keys = addShotKey([{ t: 3, pos: [3, 0, 0], target: [0, 0, 0], fov: 40 }, { t: 1, pos: [1, 0, 0], target: [0, 0, 0], fov: 40 }], a);
  assert.deepEqual(keys.map((k) => k.t), [1, 2, 3]);
  const replaced = addShotKey(keys, { ...a, pos: [9, 9, 9] });
  assert.deepEqual(replaced.map((k) => k.t), [1, 2, 3]);
  assert.deepEqual(replaced[1].pos, [9, 9, 9]);
});

test('sanitizeShotName: file/shot-safe, never empty', () => {
  assert.equal(sanitizeShotName('My Shot!'), 'My_Shot');
  assert.equal(sanitizeShotName('  '), 'untitled_shot');
  assert.equal(sanitizeShotName(), 'untitled_shot');
  assert.equal(sanitizeShotName('umbrella_crane'), 'umbrella_crane');
});

test('shotFromCamera single key: full schema, t0 === t1, same key order/units as umbrella_crane', () => {
  const shot = shotFromCamera({ name: 'My Shot!', t: 21.23456, pos: [9.501, 5.604, 23.199], target: [10.004, 0.301, 29.499], fov: 40.04 });
  assert.deepEqual(Object.keys(shot), ['name', 't0', 't1', 'fps', 'res', 'interp', 'keys']);
  assert.deepEqual(shot, {
    name: 'My_Shot', t0: 21.235, t1: 21.235, fps: 30, res: [1280, 640], interp: 'catmull',
    keys: [{ t: 21.235, pos: [9.5, 5.6, 23.2], target: [10, 0.3, 29.5], fov: 40 }],
  });
});

test('shotFromCamera collects keys: t0/t1 span them, current snapshot replaces at same t', () => {
  const shot = shotFromCamera({
    name: 'crane2', t: 21.5, pos: [9.5, 5.6, 23.2], target: [10, 0.3, 29.5], fov: 40,
    keys: [{ t: 17.5, pos: [4, 7.6, 22.6], target: [10, 0.5, 28.5], fov: 40 }],
  });
  assert.equal(shot.t0, 17.5);
  assert.equal(shot.t1, 21.5);
  assert.equal(shot.keys.length, 2);
  const again = shotFromCamera({ name: 'crane2', t: 21.5, pos: [19.5, 1.7, 25], target: [30, 2.4, 52], fov: 40, keys: shot.keys });
  assert.equal(again.keys.length, 2);
  assert.deepEqual(again.keys[1].pos, [19.5, 1.7, 25]);
});

test('shotFromCamera defaults fps/res/interp and rejects bad fps/res/empty keys', () => {
  assert.throws(() => shotFromCamera({ name: 'x', fps: 0, keys: [{ t: 1, pos: [0, 0, 0], target: [0, 0, 0] }] }), TypeError);
  assert.throws(() => shotFromCamera({ name: 'x', res: [1280], keys: [{ t: 1, pos: [0, 0, 0], target: [0, 0, 0] }] }), TypeError);
  assert.throws(() => shotFromCamera({ name: 'x' }), TypeError);
});
