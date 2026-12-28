import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { SEG } from '../actors/glass-sim.js';
import { BAND, RAYS, STRAND, TILT, bandSpec, capTilt, createWetGlass, fanAt, filmAt, glassDrops, glassLamps, lampsFor, onPane, psiAt, strandMap, strandSpec, veilAt } from '../actors/rain-glass.js';

const pane = (seed = 5, lean = -0.2) => glassDrops(seed, 10.76, 0.8, lean, 170);

test('drops: a pane shows its strip of glass over and over, each pane from another place, turned round with the air', () => {
  const d = pane(), e = pane(6), m = pane(5, 0.2);
  assert.equal(d.seg, e.seg); // one simulation for all of a size
  assert.ok(d.off !== e.off && m.mirror === -d.mirror && Math.abs(d.tile * d.copies - 10.76) < 1e-9);
  for (const x of [0, 1.7, d.tile - 1e-6]) {
    const at = [0, 1, 2].map((k) => onPane(d, x, k));
    assert.ok(at.every((v) => Math.abs(v) <= 5.38) && Math.abs(at[1] - at[0] - d.tile) < 1e-9);
  }
  assert.ok(Math.abs(onPane(d, 1.001, 0) - onPane(d, 1, 0) - 0.001) < 1e-9 && Math.abs(onPane(m, 1.001, 0) - onPane(m, 1, 0) + 0.001) < 1e-9);
});

test('water surface: round when it rests, steep below and flat above when it hangs, never beyond upright', () => {
  assert.ok(Math.abs(Math.hypot(...capTilt(0.6, 0.8, 0)) - Math.sin(50 * Math.PI / 180)) < 1e-3);
  assert.ok(Math.abs(capTilt(0, -1, 1)[1] + Math.sin(60 * Math.PI / 180)) < 0.03 && capTilt(0, 1, 1)[1] < 0.69);
});

test('film: patchy, between wiped clear and full', () => {
  const s = bandSpec(3, 10, 0.8), v = [];
  assert.equal(s.length % BAND, 0);
  for (let x = -4.9; x < 5; x += 0.05) v.push(filmAt(s, -0.2, x, 0.1));
  assert.ok(Math.max(...v) > 0.3 && Math.min(...v) < 0.1 && Math.max(...v) <= 1);
});

test('the smear runs along the lines of equal psi', () => {
  for (const [x, y] of [[0, 0], [2.3, -0.3], [-4.1, 0.2]]) {
    const a = fanAt(-0.2, x, y), e = 1e-4;
    assert.ok(Math.abs(psiAt(-0.2, x + e * Math.cos(a), y + e * Math.sin(a)) - psiAt(-0.2, x, y)) < 1e-7);
  }
});

test('threads: soft ridges a few mm wide, and most of the pane is clear of them', () => {
  const s = strandSpec(3, bandSpec(3, 10, 0.8), -0.2), m = strandMap(s, 10, 0.8);
  assert.equal(s.length % STRAND, 0);
  for (let i = 0; i < s.length; i += STRAND) assert.ok(s[i + 3] >= 0.002 && s[i + 3] <= 0.007);
  assert.ok(m.period > 0.8 && m.data.every((v) => v >= 0 && v <= 1));
  assert.ok(m.data.filter((v) => v > 0.1).length < 0.4 * m.data.length && Math.max(...m.data.subarray(0, 1e5)) > 0.2);
});

test('condensation lies low on the pane', () => {
  assert.equal(veilAt(0.8, 1, 0.4), 0);
  assert.ok(veilAt(0.8, 1, -0.39) > 0.6);
});

test('lamps: small strong lights count, big or dim ones do not; the nearest come first', () => {
  const root = new THREE.Group(), ball = (r, k, x) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r), new THREE.MeshStandardMaterial({ emissive: 0xffa030, emissiveIntensity: k })); m.position.x = x; root.add(m); };
  ball(0.1, 5, 3); ball(1, 5, 1); ball(0.1, 0.5, 2);
  const l = glassLamps(THREE, root, [[9, 5, 0]]);
  assert.deepEqual(l.map((q) => q.p[0]), [9, 3]);
  assert.equal(lampsFor(l, { x: 0, y: 0, z: 0 })[0][1].p[0], 3);
});

test('the pane exports its water as data and keeps its own meshes to the live view', () => {
  const g = createWetGlass(THREE, { w: 2, h: 0.7 });
  assert.ok(g.userData.wetGlass.drops.seg.length && g.children.every((m) => m.userData.liveOnly));
  const py = readFileSync(new URL('../../../sandbox/living/rain_glass.py', import.meta.url), 'utf8');
  const js = readFileSync(new URL('../actors/rain-glass.js', import.meta.url), 'utf8');
  const cap = (s, re) => +s.match(re)[1];
  assert.equal(cap(js, /lit = ([\d.]+) \* max/), cap(py, /HEADROOM = ([\d.]+)/) - 1); 
  assert.ok(py.includes(`TILT = (${TILT.join(', ')})`));
  assert.ok(py.includes(`SEG, BAND = ${SEG}, ${BAND}`) && py.includes(`STRAND = ${STRAND}\n`) && RAYS.every(([, k]) => py.includes(`, ${k}]`)));
});
