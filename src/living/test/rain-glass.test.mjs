import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { SEG, dropsAt, SIM } from '../actors/glass-sim.js';
import { BAND, RAYS, STRAND, TILT, bandSpec, capTilt, createWetGlass, dressed, FILM_PANE, fanAt, filmAt, glassDrops, glassLamps, lampsFor, onPane, psiAt, strandMap, strandSpec, veilAt } from '../actors/rain-glass.js';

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
  assert.ok(Math.abs(Math.hypot(...capTilt(0.6, 0.8, 0)) - Math.sin(SIM.contact * Math.PI / 180)) < 1e-3);
  assert.ok(Math.abs(capTilt(0, -1, 1)[1] + Math.sin(SIM.advancing * Math.PI / 180)) < 0.03 && Math.abs(capTilt(0, 1, 1)[1] - Math.sin(SIM.receding * Math.PI / 180)) < 0.03);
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

test('wiped bands: soft, some fine as a hair, some 3 cm wide, and most of the pane is clear of them', () => {
  const s = strandSpec(3, bandSpec(3, 10, 0.8), -0.2), m = strandMap(s, 10, 0.8);
  assert.equal(s.length % STRAND, 0);
  for (let i = 0; i < s.length; i += STRAND) assert.ok(s[i + 3] >= 0.0012 && s[i + 3] <= 0.02);
  assert.ok(m.period > 0.8 && m.data.every((v) => v >= 0 && v <= 1));
  assert.ok(m.data.filter((v) => v > 0.1).length < 0.4 * m.data.length && Math.max(...m.data.subarray(0, 1e5)) > 0.2);
});

test('condensation lies low on the pane', () => {
  assert.ok(veilAt(0.8, 1, 0.4) > 0.3); // some mist all over the pane
  assert.ok(veilAt(0.8, 1, -0.39) > 1.3 * veilAt(0.8, 1, 0.4)); // thickest near the sill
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
  assert.ok(py.includes(`TILT = (${TILT.join(', ')})`));
  assert.ok(py.includes(`SEG, BAND = ${SEG}, ${BAND}`) && py.includes(`STRAND = ${STRAND}\n`) && RAYS.every(([, k]) => py.includes(`, ${k}]`)));
});

test('the film\'s window: its drops are where they were put in frame 592, most creep down from there, few others among them, the rest of the pane as simulated', () => {
  const d = glassDrops(19, 10.76, 0.92, 0.14, 400), f = dressed(FILM_PANE, d), near = (l) => l.filter((x) => Math.abs(x - FILM_PANE.x) < FILM_PANE.half).length;
  const all = (q, t) => Array.from({ length: q.copies }, (_, k) => dropsAt(q, t).map((a) => onPane(q, a.x, k))).flat();
  const find = (t, x, y, dx, dy) => dropsAt(f, t).filter((a) => Math.abs(onPane(f, a.x, 0) - x) < dx && Math.abs(a.y - y) < dy);
  for (const [x, y] of FILM_PANE.drops) assert.ok(find(592 / 30, x, y, 2e-3, 5e-3).length, `${x} ${y} at frame 592`);
  for (const frame of [585, 599]) for (const [x, y] of FILM_PANE.drops) assert.ok(find(frame / 30, x, y, 0.01, 0.035).length, `${x} ${y} jumps away by frame ${frame}`);
  for (const t of [0.5, 31.9]) for (const [x, y, r] of FILM_PANE.drops) if (r > 0.0032) assert.ok(find(t, x, y, 2e-3, 5e-3).length, `the big drop at ${x} ${y} clings, at ${t}`);
  const own = new Set(FILM_PANE.drops.map((p) => p[4])), at = (frame) => dropsAt({ ...dressed({ ...FILM_PANE, runners: null }, { ...d, seg: [] }) }, frame / 30).filter((a) => own.has(a.id));
  const later = at(599), moved = at(585).filter((a) => later.some((b) => b.id === a.id && Math.abs(b.x - a.x) < 0.01 && a.y - b.y > 0.015 && a.y - b.y < 0.06)).length;
  assert.ok(moved > 0.55 * FILM_PANE.drops.filter((p) => p[2] <= 0.0032).length, `only ${moved} creep`);
  for (const t of [0.5, 19.7, 31.9]) {
    const a = all(d, t), b = all(f, t); assert.ok(near(b) < (t < d.fade ? 2 : 1) * FILM_PANE.drops.length + 2 * FILM_PANE.runners.count + 0.45 * near(a), `${near(b)} at ${t}`); // a sliding drop is in two pieces while the loop closes
  }
});
