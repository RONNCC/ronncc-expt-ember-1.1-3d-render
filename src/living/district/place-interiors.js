// interiors: rooms the walker can go into. One so far, the Silver Star tea house (銀星冰室), a glass-fronted room built
// against the backs of the north row on the waterfront road, just east of the alley mouth: x 43.3..51.7, z -18.1..-10.4,
// glass to the harbour and to the alley, the door open on the west side at z -16.6..-15.1.
// Same method as the tram street: place-tramstreet-kit.js merges the solids and bakes the lamps into the vertices, so
// there is no Light object. The large lit surfaces (floor tiles, walls, ceiling) are grids of their own, with contact
// shade under the furniture. What a walker bumps into is read from the visible geometry (camera/solids.js); the one
// hand-written collider is the whole footprint, which keeps the simulated passers-by out of the room.
import { createKit, SW } from './place-tramstreet-kit.js';
import { WALKING } from './walking.js';
import { lampTone, cornerShade, patchy } from './room-light.js';
import { COAT } from './place-coats.js';
import { buildFront } from './place-interiors-front.js';
import { buildRoom, createFans, createMirror } from './place-interiors-room.js';
import { liveIn, foggyMirror } from './place-interiors-lived.js';

export const ROOM = { x0: 43.3, z0: -18.1, w: 8.4, d: 7.7, h: 3.0, floor: 0.03, road: -0.13, door: [1.5, 3.0], back: 6.4 }; // local x east, z south; y 0 is the pavement height, the road outside is at `road`; back: the kitchen wall

const rect = (x0, x1, z0, z1, y) => [x0, y, z0, x0, y, z1, x1, y, z1, x1, y, z0];

// Tiled and plastered surfaces: nu x nv cells of their own colour from corner o along u and v, facing n.
function createSurfaces(THREE, K) {
  const list = [], ao = [], c = new THREE.Color();
  return {
    ao,
    add(o, u, v, n, nu, nv, color, { rough = 0.88, bounce = 0.05, floor = false } = {}) { list.push({ o: K.world(...o), u, v, n, nu, nv, color, rough, bounce, floor }); },
    quads() { const pos = [], idx = []; list.forEach(({ o, u, v }, k) => { for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) pos.push(o.x + u[0] * a + v[0] * b, o.y + u[1] * a + v[1] * b, o.z + u[2] * a + v[2] * b); idx.push(k * 4, k * 4 + 1, k * 4 + 2, k * 4, k * 4 + 2, k * 4 + 3); }); return [pos, idx]; }, // for the shade of the room
    // walking: finer cells, each vertex with the shade and the lamps it really sees, and a coat (glazed tiles or distemper)
    buildLit(material, name, kit) {
      const P = [], N = [], C = [], R = [], B = [], D = [], F = [], Q = [], idx = [];
      list.forEach((s, id) => {
        const len = (a) => Math.hypot(...a), lu = len(s.u), lv = len(s.v), tile = s.rough < 0.5, cw = lu / s.nu, ch = lv / s.nv, fine = s.floor ? 0.16 : tile ? 0.2 : 0.17, su = Math.max(1, Math.round(cw / fine)), sv = Math.max(1, Math.round(ch / fine)), W = s.nu * su, H = s.nv * sv, light = [];
        for (let j = 0; j <= H; j++) for (let i = 0; i <= W; i++) { const p = [0, 1, 2].map((k) => s.o.getComponent(k) + s.u[k] * i / W + s.v[k] * j / H), e = Array.from(kit.lampsAt(...p.map((q, k) => q + s.n[k] * 0.01), ...s.n)), open = kit.grid.open(...p, ...s.n), up = s.n[1]; lampTone(e, open, up < -0.5 ? { full: 0.7, fall: 1.1, low: 0.3, gain: 0.42, lid: 0.3 } : { full: 0.42, fall: 1, low: 0.32, gain: up > 0.5 ? 0.85 : 0.72, lid: up > 0.5 ? 0.4 : 0.32 }); light.push([p, e, cornerShade(open) * patchy(p[0] + p[1] * 0.7, p[2] + p[1])]); } // each its own light: lampsAt hands out one and the same array
       
        const [ux, uy, uz] = s.u, [vx, vy, vz] = s.v, up = (uy * vz - uz * vy) * s.n[0] + (uz * vx - ux * vz) * s.n[1] + (ux * vy - uy * vx) * s.n[2] > 0;
        for (let j = 0; j < s.nv; j++) for (let i = 0; i < s.nu; i++) {
          c.set(s.color(i, j)); const base = P.length / 3;
          for (let b = 0; b <= sv; b++) for (let a = 0; a <= su; a++) { const [p, e, k] = light[(j * sv + b) * (W + 1) + i * su + a];
            P.push(...p); N.push(...s.n); C.push(c.r * k, c.g * k, c.b * k); R.push(s.rough); B.push(e[0] * 1.35 + s.bounce * 0.7, e[1] * 1.35 + s.bounce * 0.62, e[2] * 1.35 + s.bounce * 0.52); D.push(e[3], e[4], e[5]);
            F.push((i + a / su) * cw + (tile ? 0 : 50), (j + b / sv) * ch + (tile ? 0 : 50), tile ? cw : 200, tile ? ch : 200); Q.push((tile ? COAT.tile : COAT.plaster) + 0.05 + 0.9 * ((id * 0.618) % 1)); }
          for (let b = 0; b < sv; b++) for (let a = 0; a < su; a++) { const q = base + b * (su + 1) + a; idx.push(...(up ? [0, 1, su + 2, 0, su + 2, su + 1] : [0, su + 2, 1, 0, su + 1, su + 2]).map((k) => q + k)); }
        }
      });
      const g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', P, 3], ['normal', N, 3], ['color', C, 3], ['rough', R, 1], ['bake', B, 3], ['lampDir', D, 3], ['face', F, 4], ['coat', Q, 1]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
      g.setIndex(idx); const m = new THREE.Mesh(g, material); m.name = name; m.matrixAutoUpdate = false; return m;
    },
    build(material, name) {
      const pos = [], nor = [], col = [], rou = [], bake = [], idx = [];
      const shade = (x, z) => { let k = 1; for (const [cx, cz, hx, hz, s] of ao) { const d = Math.max(Math.abs(x - cx) - hx, Math.abs(z - cz) - hz); if (d < 0.18) k *= 1 - s * Math.min(1, (0.18 - d) / 0.36); } return k; };
      for (const s of list) for (let j = 0; j < s.nv; j++) for (let i = 0; i < s.nu; i++) {
        const base = pos.length / 3; c.set(s.color(i, j));
        for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
          const p = [0, 1, 2].map((k) => s.o.getComponent(k) + s.u[k] * (i + a) / s.nu + s.v[k] * (j + b) / s.nv), e = K.irradiance(...p, ...s.n), q = s.floor ? shade(p[0], p[2]) : 1;
          pos.push(...p); nor.push(...s.n); col.push(c.r, c.g, c.b); rou.push(s.rough);
          bake.push((e[0] * 1.7 + s.bounce) * q, (e[1] * 1.7 + s.bounce * 0.82) * q, (e[2] * 1.7 + s.bounce * 0.62) * q);
        }
        const [ux, uy, uz] = s.u, [vx, vy, vz] = s.v, up = (uy * vz - uz * vy) * s.n[0] + (uz * vx - ux * vz) * s.n[1] + (ux * vy - uy * vx) * s.n[2] > 0;
        idx.push(...(up ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]).map((k) => base + k));
      }
      const g = new THREE.BufferGeometry();
      for (const [k, a, n] of [['position', pos, 3], ['normal', nor, 3], ['color', col, 3], ['rough', rou, 1], ['bake', bake, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
      g.setIndex(idx); const m = new THREE.Mesh(g, material); m.name = name; m.matrixAutoUpdate = false; return m;
    },
  };
}

export function buildDistrict(THREE, { seed = 1723 } = {}) {
  const group = new THREE.Group(); group.name = 'place.interiors';
  const K = createKit(THREE, { seed, name: 'interiors' }), S = createSurfaces(THREE, K), R = ROOM;
  K.region('room');
  K.at(R.x0, SW, R.z0, 0, () => { buildRoom(K, S, R); buildFront(K, S, R); if (WALKING) liveIn(K, S, R); });
  K.colliders.push({ type: 'box', center: [R.x0 + R.w / 2, 1.9, R.z0 + R.d / 2], half: [R.w / 2, 1.9, R.d / 2], rotY: 0 });
  for (const l of K.locals) l.pos[1] = SW + (l.pos[0] > R.x0 && l.pos[2] > R.z0 ? R.floor : R.road);
  const kit = K.finish(group, { grounds: [[37, R.x0, -20, -12.5, 0.034], [R.x0, 53, -20, R.z0, 0.034], [37, 54, -23, -20, SW + 0.022]], solids: WALKING ? [S.quads()] : [], cell: 0.07, exposure: WALKING ? 1.35 : 1.7, mood: (e, open, x, y, z) => x > R.x0 && z > R.z0 && !!lampTone(e, open, { full: 0.42, fall: 0.8, low: 0.38, gain: 0.9, lid: 0.5 }) });
  const solid = group.children.find((m) => m.name === 'interiors.room.solid').material;
  group.children.find((m) => m.name === 'interiors.all.glass').userData.solid = true;
  const surfaces = WALKING ? S.buildLit(solid, 'interiors.surfaces', kit) : S.build(solid, 'interiors.surfaces'), fans = createFans(THREE, solid, R), mirror = (WALKING ? foggyMirror : createMirror)(THREE, R);
  group.add(surfaces, fans.mesh, mirror);
  const w = rect(R.x0, R.x0 + R.w, R.z0, R.z0 + R.d, SW + R.floor);
  return {
    group,
    walkable: { positions: new Float32Array(w), indices: new Uint32Array([0, 1, 2, 0, 2, 3]) },
    lanes: [], tramTrack: null, crosswalks: [], signals: [], spawns: { pedestrians: [], vehicles: [] },
    colliders: K.colliders, anchors: { 'interiors.teahouse': [R.x0 + 1.2, SW + R.floor, R.z0 + 2.25] },
    locals: K.locals,
    stats: { triangles: kit.tris + surfaces.geometry.index.count / 3 + fans.tris + mirror.geometry.index.count / 3, lamps: kit.lamps },
    update: (t) => { kit.update(t); fans.update(t); },
  };
}
