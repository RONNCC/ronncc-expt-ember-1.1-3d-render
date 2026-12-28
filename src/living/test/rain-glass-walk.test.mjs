import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
globalThis.__walkPage = true;
const { SHADED } = await import('../district/walking.js'), { NEAR, createWetGlass, glassClock } = await import('../actors/rain-glass.js');

test('on foot the water on a pane is drawn only close by, and fades before it goes', { skip: !SHADED }, () => {
  glassClock.wet.value = 1; const g = createWetGlass(THREE, { w: 6, h: 0.8, front: true }), film = g.getObjectByName('wetGlass.film'), beads = g.getObjectByName('wetGlass.beads');
  g.position.set(10, 2, 0); g.updateMatrixWorld(true); const see = (x, z) => { g.userData.seenFrom(new THREE.Vector3(x, 1.65, z)); return film.material.uniforms.uWet.value; };
  assert.equal(see(10, 3), 1); assert.ok(g.visible && beads.visible);
  assert.equal(see(4, 3), see(16, 3), 'measured from the pane, not from its middle');
  let was = 1; for (let z = NEAR[0]; z <= NEAR[1]; z += 0.25) { const k = see(10, z); assert.ok(k <= was && was - k < 0.1, 'no jump'); was = k; } assert.equal(was, 0); assert.ok(!g.visible);
  see(10, 8); assert.ok(g.visible && !beads.visible); see(10, -3); assert.ok(!g.visible, 'nobody sees it from behind');
});
