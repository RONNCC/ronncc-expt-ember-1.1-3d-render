import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { BAND, BEAD, beadAt, beadSpec, bandSpec, createWetGlass, filmAt } from '../actors/rain-glass.js';

test('beads: same seed same pane, most of them still, positions a pure function of t', () => {
  const b = beadSpec(5, 10, 0.8), n = b.length / BEAD;
  assert.deepEqual(b, beadSpec(5, 10, 0.8));
  assert.notDeepEqual(b, beadSpec(6, 10, 0.8));
  let still = 0;
  for (let i = 0; i < n; i++) {
    const p = beadAt(b, i, 3), q = beadAt(b, i, 4);
    assert.deepEqual(p, beadAt(b, i, 3));
    still += p.y === q.y;
    assert.ok(q.r <= 0.0036 && Math.abs(q.x) <= 5.1);
    assert.ok(Math.abs(q.y - p.y) < 0.12 || p.r < 0.0003 || q.r < 0.0003, 'water crawls, it does not jump');
  }
  assert.ok(still / n > 0.85);
});

test('a sliding bead goes down, leans back with the airflow, and leaves unseen', () => {
  const b = [0, 0.2, 0.003, 0, 0.2, 10, 0, 0];
  const at = [0, 3, 6, 8, 9.99].map((t) => beadAt(b, 0, t, -0.2));
  for (let i = 1; i < at.length; i++) assert.ok(at[i].y <= at[i - 1].y && at[i].x <= at[i - 1].x);
  assert.ok(at[1].r === 0.003 && at[0].r === 0 && at[4].r < 1e-5);
});

test('film: patchy, between wiped clear and full', () => {
  const s = bandSpec(3, 10, 0.8), v = [];
  assert.equal(s.length % BAND, 0);
  for (let x = -4.9; x < 5; x += 0.05) v.push(filmAt(s, -0.2, x, 0.1));
  assert.ok(Math.max(...v) > 0.5 && Math.min(...v) < 0.1 && Math.max(...v) <= 1);
});

test('the pane exports its water as data and keeps its own meshes to the live view', () => {
  const g = createWetGlass(THREE, { w: 2, h: 0.7 });
  assert.ok(g.userData.wetGlass.beads.length && g.children.every((m) => m.userData.liveOnly));
  const py = readFileSync(new URL('../../../sandbox/living/rain_glass.py', import.meta.url), 'utf8');
  assert.ok(py.includes(`BEAD, BAND = ${BEAD}, ${BAND}`));
});
