// Coats of the small things on foot (place-coats.js): the maps are made and tile, guesses are sane, shade is shade, the film sees none of it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { COAT, coatOf, makeCoats, shadeGrid } from '../district/place-coats.js';
import { buildDistrict } from '../district/place-tramstreet.js';

test('three 512 maps with some contrast that join at their edges', () => {
  for (const [name, d] of Object.entries(makeCoats())) {
    assert.equal(d.length, 512 * 512 * 4); let lo = 255, hi = 0, seam = 0, step = 0;
    for (let y = 0; y < 512; y++) { const a = d[(y * 512 + 511) * 4], b = d[y * 512 * 4]; seam += Math.abs(a - b); step += Math.abs(d[(y * 512 + 200) * 4] - d[(y * 512 + 201) * 4]); lo = Math.min(lo, b); hi = Math.max(hi, b); }
    assert.ok(hi - lo > 60, name); assert.ok(seam < step * 3 + 512, `${name}: seam ${seam}, step ${step}`);
  }
});
test('wood is wood, steel is steel, cloth is cloth', () => {
  assert.equal(coatOf(THREE, 0x5a4430, false, 'rod'), COAT.wood); assert.equal(coatOf(THREE, 0x9aa2a4, true, 'box', [2, 0.9, 0.04]), COAT.metal); assert.equal(coatOf(THREE, 0x3f7f78, false, 'cloth'), COAT.cloth);
});
test('a floor under a table is darker than the open floor, and the table hides its lamp', () => {
  const quad = (x0, x1, z0, z1, y) => [[x0, y, z0, x0, y, z1, x1, y, z1, x1, y, z0], [0, 1, 2, 0, 2, 3]], g = shadeGrid([quad(-3, 3, -3, 3, 0), quad(-0.5, 0.5, -0.5, 0.5, 0.75)], 0.08);
  assert.ok(g.open(0, 0, 0, 0, 1, 0) < 0.95 * g.open(2, 0, 2, 0, 1, 0)); assert.ok(g.lit(0, 0, 0, 0, 1, 0, 0, 2, 0) < 0.5); assert.equal(g.lit(2, 0, 2, 0, 1, 0, 0, 2, 0), 1);
});
test('without the walking flag no coat is worn', () => { buildDistrict(THREE, { seed: 1723 }).group.traverse((o) => assert.ok(!o.geometry?.attributes.coat, o.name)); });
