import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { slim } from '../walk-merge.js';

test('colours and normals in fewer bytes read the same', () => {
  const col = [0, 0.0004, 0.004, 0.0312, 0.5, 1, 1.7, 2.4, 14], nor = [0, 1, 0, 0.6, 0, -0.8, -1, 0, 0], g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(9, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  const bytes = () => ['color', 'normal'].reduce((s, k) => s + (g.attributes[k].array ?? g.attributes[k].data.array).byteLength, 0), was = bytes(); slim(THREE, g);
  assert.equal(bytes(), was / 2);
  const { color: c, normal: n } = g.attributes; assert.ok(c.data.isFloat16BufferAttribute && n.normalized && c.itemSize === 3);
  for (let i = 0; i < 9; i++) {
    const a = THREE.DataUtils.fromHalfFloat(c.data.array[Math.floor(i / 3) * 4 + (i % 3)]); assert.ok(Math.abs(a - col[i]) <= col[i] * 0.001 + 1e-6, `${a} for ${col[i]}`);
    assert.ok(Math.abs(n.getComponent(Math.floor(i / 3), i % 3) - nor[i]) < 0.005);
  }
  slim(THREE, g); assert.equal(bytes(), was / 2, 'only once');
});
