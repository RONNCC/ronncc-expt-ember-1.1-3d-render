// The walker's tram: old busts and fake panes gone, wheels on the rails, everybody inside the car, fewer meshes than before.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { loadPeople } from '../actors/people.js';

globalThis.self ??= globalThis; globalThis.ProgressEvent ??= class {};
const realFetch = globalThis.fetch;
globalThis.fetch = async (u) => { u = String(u.url || u); return /^(data|blob):/.test(u) ? realFetch(u) : new Response(fs.readFileSync(u)); };
globalThis.Request = class { constructor(u) { this.url = String(u); } };
const pack = await loadPeople(new URL('../assets/people.glb', import.meta.url).pathname);
const { createView } = await import('../actors/traffic.js');
const { dressTram } = await import('../actors/tram-walk.js');

const count = (g) => { let n = 0, t = 0; g.traverseVisible((o) => { if (o.isMesh || o.isPoints) { n++; if (o.geometry.index) t += o.geometry.index.count / 3; } }); return [n, Math.round(t)]; };

test('the dressed tram', async () => {
  const view = createView(THREE, null, { actors: { tram0: { kind: 'tram' } } }), g = view.group.getObjectByName('traffic.tram0'), before = count(g);
  const plain = createView(THREE, null, { actors: { tram0: { kind: 'tram' } } }).group.getObjectByName('traffic.tram0'); // untouched without the walk page
  assert.deepEqual(count(plain), before); assert.ok(!plain.getObjectByName('tram.saloon'));
  // createView keeps its items to itself: dress a stand-in item with the same parts
  const mats = {}; g.traverse((o) => { if (o.isMesh) (mats[o.material.uuid] ??= []).push(o); });
  const by = (f) => [...new Set(Object.values(mats).flat().filter(f).map((o) => o.material))];
  const color = (h) => by((o) => o.material.color?.getHex() === h && o.material.type === 'MeshStandardMaterial' && !o.material.transparent)[0];
  const it = { g, wheels: [], doors: [], brakeMat: {}, plain: { busts: by((o) => o.material.type === 'MeshBasicMaterial' && o.material.vertexColors)[0], panes: by((o) => o.material.type === 'MeshBasicMaterial' && !!(o.material.map || o.material.alphaMap)), livery: [0xd8cdb2, 0x2e5a44, 0x22332c, 0x4a4a42].map(color) } };
  await dressTram(THREE, it, pack);
  const after = count(g); console.log('meshes, triangles', before, after);
  assert.ok(after[0] < before[0]); assert.ok(after[1] < 110000);
  const wakes = (o) => { let n = 0; o.traverse((x) => { n += Object.hasOwn(x, 'onBeforeRender'); }); return n; }; // the wet panes copy what is behind them just before they are drawn
  assert.ok(wakes(plain) > 0); assert.equal(wakes(g.getObjectByName('tram.film')), wakes(plain));
  g.userData.filmTram(true); assert.deepEqual(count(g), before); assert.ok(g.getObjectByName('tram.windowRider')); // the film's camera inside gets the film's tram
  g.userData.filmTram(false); assert.deepEqual(count(g), after);
  const people = g.getObjectByName('tram.people.solid'), box = people.geometry.computeBoundingBox() ?? people.geometry.boundingBox;
  for (const v of people.geometry.attributes.position.array) assert.ok(Number.isFinite(v));
  console.log(box);
  assert.ok(box.min.y > 0.7 && box.max.y < 3.95 && box.min.x > -5.5 && box.max.x < 5.5 && box.min.z > -1.5 && box.max.z < 1.5);
  const wheel = new THREE.Box3().setFromObject(g.getObjectByName('tram.axle')); assert.ok(Math.abs(wheel.min.y - 0.045) < 0.04);
});
