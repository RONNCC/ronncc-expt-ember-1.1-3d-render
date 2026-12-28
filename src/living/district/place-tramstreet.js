// tramstreet: the tram street, its stop and the day row (z 52..80, x -40..80), and the south half of the plaza.
// Night market and shop fronts: place-tramstreet-market.js. Stop, kerb line, frontage: -stop.js. Plaza: -plaza.js.
// No Light objects: every lamp is an emissive bulb, a halo, a streak on the wet paving and light baked into the
// vertices around it (place-tramstreet-kit.js), so the player's own lamps and the four shots keep their lighting.
import { createKit, rngFor, SW } from './place-tramstreet-kit.js';
import { buildMarket, buildDayRow, tanks } from './place-tramstreet-market.js';
import { buildStop, buildFrontage } from './place-tramstreet-stop.js';
import { WALKING } from './walking.js';
import { buildBanyan } from './place-tramstreet-banyan.js';
import { buildWalls } from './place-tramstreet-walls.js';
import { buildPlaza, createPigeons } from './place-tramstreet-plaza.js';

// Lane between the stalls and the day row fronts. crossing.js is walkable up to z 76; the shop glazing is at z 79.9.
const LANE = [-40, 80, 76, 79.7];

function createFish(THREE, rnd, boxes) { // goldfish going round their tanks
  const n = boxes.length * 3, g = new THREE.SphereGeometry(1, 7, 5).scale(0.045, 0.02, 0.011), tail = new THREE.ConeGeometry(0.02, 0.04, 4).rotateZ(-Math.PI / 2).scale(1, 1, 0.3).translate(-0.055, 0, 0);
  const geo = new THREE.BufferGeometry(), a = g.attributes.position.count;
  geo.setAttribute('position', new THREE.Float32BufferAttribute([...g.attributes.position.array, ...tail.attributes.position.array], 3)); geo.setIndex([...g.index.array, ...[...tail.index.array].map((k) => k + a)]);
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ name: 'tramstreet.fish' }), n); mesh.name = 'tramstreet.fish'; mesh.frustumCulled = false;
  const c = new THREE.Color(), o = new THREE.Object3D(), fish = [];
  boxes.forEach((b, i) => { for (let k = 0; k < 3; k++) { fish.push({ b, w: 0.35 + rnd() * 0.4, ph: rnd() * 6.28, y: (rnd() - 0.5) * 2, s: 0.8 + rnd() * 0.7 }); mesh.setColorAt(i * 3 + k, c.set([0xf08a30, 0xf4d8a0, 0xd85a28, 0x3a4a4a][Math.floor(rnd() * 4)])); } });
  const update = (t) => { fish.forEach((f, i) => { const p = t * f.w + f.ph; o.position.set(f.b[0] + Math.sin(p) * f.b[3], f.b[1] + f.y * f.b[4] + Math.sin(p * 1.7) * 0.02, f.b[2] - 0.06 + Math.cos(p) * 0.02); o.rotation.set(0, Math.cos(p) > 0 ? Math.sin(t * 9 + f.ph) * 0.25 : Math.PI + Math.sin(t * 9 + f.ph) * 0.25, 0); o.scale.setScalar(f.s); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); }); mesh.instanceMatrix.needsUpdate = true; };
  update(0); return { mesh, update };
}

export function buildDistrict(THREE, { seed = 1723 } = {}) {
  const group = new THREE.Group(); group.name = 'place.tramstreet';
  const K = createKit(THREE, { seed, name: 'tramstreet' });
  buildMarket(K); buildDayRow(K); buildStop(K); buildFrontage(K); buildPlaza(K);
  if (WALKING) { group.add(buildBanyan(K)); buildWalls(K); } // crossing.js draws a plain tree and bare walls here for the shots
  const kit = K.finish(group, { grounds: [[-40, 80, 66, 80], [26, 44, 46, 52], [-40, 80, 52, 56]], cell: 0.1, within: [[-40, 0.05, 74.6], [80, 3.5, 80]], solids: [[[-40, SW, 74.6, -40, SW, 80, 80, SW, 80, 80, SW, 74.6], [0, 1, 2, 0, 2, 3]]] });
  const birds = createPigeons(THREE, rngFor(seed, 'pigeons')), fish = createFish(THREE, rngFor(seed, 'fish'), tanks);
  for (const m of [...birds.meshes, fish.mesh]) m.userData.passThrough = true;
  group.add(...birds.meshes, fish.mesh);
  const [x0, x1, z0, z1] = LANE;
  return {
    group,
    walkable: { positions: new Float32Array([x0, SW, z0, x0, SW, z1, x1, SW, z1, x1, SW, z0]), indices: new Uint32Array([0, 1, 2, 0, 2, 3]) },
    lanes: [], tramTrack: null, crosswalks: [], signals: [], spawns: { pedestrians: [], vehicles: [] },
    colliders: K.colliders, anchors: { 'tramstreet.stop': [17, SW, 67.2], 'tramstreet.market': [36, SW, 74], 'tramstreet.chess': [40.15, SW, 49.4] },
    locals: K.locals,
    stats: { triangles: kit.tris, lamps: kit.lamps },
    update: (t) => { kit.update(t); birds.update(t); fish.update(t); },
  };
}
