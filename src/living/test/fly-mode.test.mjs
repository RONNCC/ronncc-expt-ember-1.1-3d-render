// The free camera: turning keeps the point under the mouse in place, the wheel gets closer and then goes through, shots run and let go.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { createFly } from '../camera/fly-mode.js';

const setup = (at = () => new Map()) => {
  const wall = new THREE.Mesh(new THREE.BoxGeometry(40, 40, 1), new THREE.MeshStandardMaterial()), root = new THREE.Group();
  wall.position.set(0, 10, -20); root.add(wall); root.updateMatrixWorld(true);
  const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.05, 5000); camera.position.set(0, 10, 20);
  const fly = createFly({ THREE, camera, roots: () => [root], stage: { at } }); fly.begin();
  return { fly, camera };
};
const run = (fly, s) => { for (let i = 0; i < s * 60; i++) fly.tick(1 / 60); };

test('turning goes round the point under the mouse', () => {
  const { fly, camera } = setup(), p = fly.pick(0.3, 0.2), d = camera.position.distanceTo(p);
  assert.ok(Math.abs(p.z + 19.5) < 1e-3);
  fly.aimAt(0.3, 0.2); for (let i = 0; i < 10; i++) fly.turnRound(12, -3);
  const s = p.clone().project(camera);
  assert.ok(Math.abs(s.x - 0.3) < 1e-3 && Math.abs(s.y - 0.2) < 1e-3, `${s.x} ${s.y}`);
  assert.ok(Math.abs(camera.position.distanceTo(p) - d) < 1e-3);
  assert.ok(Math.abs(camera.position.x) > 5);
});
test('the wheel closes in, then passes through', () => {
  const { fly, camera } = setup();
  fly.wheel(0.4); run(fly, 1); assert.ok(camera.position.z < 10 && camera.position.z > 0, `z ${camera.position.z}`);
  for (let i = 0; i < 40; i++) { fly.wheel(0.4); run(fly, 0.3); }
  assert.ok(camera.position.z < -20.5, `z ${camera.position.z}`);
  const { fly: f, camera: c } = setup(); f.wheel(-0.4); run(f, 1); assert.ok(c.position.z > 25);
});
test('keys fly, and never under the ground', () => {
  const { fly, camera } = setup();
  fly.held.add('KeyD'); run(fly, 1); assert.ok(camera.position.x > 4); fly.held.clear();
  fly.held.add('KeyQ'); run(fly, 9); assert.ok(camera.position.y >= 0.3 && camera.position.y < 0.5);
});
test('a jump ends at its place, looking at its target', () => {
  const { fly, camera } = setup(); fly.goto([5, 3, 5], [5, 3, -5]); run(fly, 2);
  assert.ok(camera.position.distanceTo(new THREE.Vector3(5, 3, 5)) < 1e-3); assert.ok(Math.abs(fly.yaw) < 1e-3 && !fly.moving);
});
test('a film camera rides with its actor and lets go when touched', () => {
  let x = 0; const shot = JSON.parse(fs.readFileSync(new URL('../shots/opening_tram.json', import.meta.url)));
  const { fly, camera } = setup(() => new Map([['tram0', { pos: [x, 0, 60] }]]));
  let told = []; fly.onFilm = (n) => told.push(n);
  fly.play(shot); run(fly, 1); const at = camera.position.x; x = 8; fly.tick(1 / 60);
  assert.ok(Math.abs(camera.position.x - at - 8) < 1e-6);
  fly.look(10, 0); x = 20; fly.tick(1 / 60); assert.ok(Math.abs(camera.position.x - at - 8) < 1e-6);
  assert.deepEqual(told, ['opening_tram', null]);
});
