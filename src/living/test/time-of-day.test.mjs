import { test } from 'node:test';
import assert from 'node:assert/strict';
import { record } from '../sim/tape.js';
import { TOD_STOPS, parseTodStart, hourOfDayAt, lightingAt, todMeta } from '../sim/time-of-day.js';

const fakeSim = (dt = 1 / 30) => ({
  seed: 7, dt,
  snapshot: () => [{ id: 'a', kind: 'ped', pos: [0, 0, 0], quat: [0, 0, 0, 1], a: [0, 0, 0, 0] }],
  step() {},
});

test('off by default: parse -> null, lighting -> null', () => {
  for (const v of [undefined, null, false, '', 'off', ' OFF ', {}]) assert.equal(parseTodStart(v), null);
  assert.equal(lightingAt(12.3, null), null);
  assert.equal(todMeta(null), null);
});

test('parse: stop keys, hours, HH:MM, wrap, invalid', () => {
  assert.equal(parseTodStart('dawn'), 6);
  assert.equal(parseTodStart('DAY'), 12);
  assert.equal(parseTodStart('night'), 0);
  assert.equal(parseTodStart(13.5), 13.5);
  assert.equal(parseTodStart('13.5'), 13.5);
  assert.equal(parseTodStart('05:30'), 5.5);
  assert.equal(parseTodStart('25'), 1); // wraps
  assert.equal(parseTodStart('24'), 0);
  assert.equal(parseTodStart({ startHour: 'dusk' }), 18);
  assert.equal(parseTodStart({}), null);
  for (const bad of ['noon', '12:60', NaN, 'x']) assert.throws(() => parseTodStart(bad), RangeError);
});

test('clock advances one tape hour per 3600 s from the start hour', () => {
  assert.equal(hourOfDayAt(0, 6), 6);
  assert.equal(hourOfDayAt(3600, 6), 7);
  assert.ok(Math.abs(hourOfDayAt(23 * 3600, 2) - 1) < 1e-9); // wraps past midnight
});

test('lights exactly the stops at their hours', () => {
  for (const [k, s] of Object.entries(TOD_STOPS)) {
    const L = lightingAt(0, s.hour);
    assert.equal(L.from, k, k);
    for (const f of ['sunColor', 'bgColor', 'fogColor', 'hemiSkyColor', 'hemiGroundColor']) assert.equal(L[f], s[f], `${k}.${f}`);
    assert.equal(L.sunIntensity, s.sunIntensity);
    assert.equal(L.fogNear, s.fogNear);
  }
});

test('lerps between stops, wraps midnight night->dawn', () => {
  const mid = lightingAt(3 * 3600, 0); // 03:00, halfway night->dawn
  assert.equal(mid.from, 'night'); assert.equal(mid.to, 'dawn');
  assert.ok(Math.abs(mid.u - 0.5) < 1e-9);
  assert.ok(Math.abs(mid.sunElevationDeg - (-18 + 4) / 2) < 1e-9);
  const late = lightingAt(23 * 3600, 0); // 23:00, inside dusk->night wrap
  assert.equal(late.from, 'dusk'); assert.equal(late.to, 'night');
  assert.ok(late.sunAzimuthDeg > 270 && late.sunAzimuthDeg <= 360);
});

test('pure + deterministic, fresh object, sunDir unit-ish', () => {
  const a = lightingAt(1234.5, 9), b = lightingAt(1234.5, 9);
  assert.deepEqual(a, b);
  assert.notEqual(a, b);
  assert.equal(a.hour, hourOfDayAt(1234.5, 9));
  const n = Math.hypot(...a.sunDir);
  assert.ok(Math.abs(n - 1) < 1e-9);
  for (const k of ['sunColor', 'bgColor', 'fogColor']) assert.ok(Number.isInteger(a[k]) && a[k] >= 0 && a[k] <= 0xffffff);
});

test('tape: meta byte-identical when off, tod recorded when on', async () => {
  const off = await record(fakeSim(), { seconds: 1 });
  assert.equal('tod' in off.meta, false);
  assert.equal(JSON.stringify(off.meta), JSON.stringify({ version: 1, seed: 7, dt: 1 / 30, fps: 30, frames: 30, seconds: 1,
    ids: ['a'], actors: { a: { kind: 'ped' } } }));
  const on = await record(fakeSim(), { seconds: 1, tod: 6 });
  const offAgain = await record(fakeSim(), { seconds: 1, tod: null });
  assert.deepEqual(offAgain.meta, off.meta);
  assert.deepEqual(on.meta.tod, todMeta(6));
  assert.equal(on.meta.tod.startHour, 6);
  assert.deepEqual(on.data, off.data); // tod never touches the samples
});
