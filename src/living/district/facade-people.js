// People in the lit shops of facades.js: someone at the counter, a customer at the shelves, diners, a barber and his client.
// Figures of actors/people.js, posed once and baked into one still mesh per kit, coloured by the shop's own lamps (the same light
// function as the goods round them), drawn with the room material. So they cost one draw call for a whole street and no skinning.
//   const crew = shopCrew(THREE, material, white);  crew.add(frame, trade, room);  crew.fill(parent, name)   // when the pack is read
// Places come from their own hash, never from the kit's random stream, so shops and the tape stay as they are.
import { loadPeople, createPerson, poseWalk } from '../actors/people.js';
import { WALKING } from './walking.js';

// Full figures (12k triangles each) only where a film export runs (node's stand-in renderer, or a driven browser); 1.6k in every live view.
const FULL = !WALKING && (!!globalThis.__FakeRenderer || globalThis.navigator?.webdriver === true);
const MAX = WALKING ? 25 : 20, BUSY = [13, 38], // so many people, in the shops nearest to this point by the crossing [x, z]
  H = (a, b, c) => { const x = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453; return x - Math.floor(x); };
const COATS = [0x6f86a6, 0xb8ab90, 0x5b4b60, 0x3f5d58, 0x7a4a3e, 0xc3cbd4, 0x55614c], LEGS = [0x2a2b2f, 0x33302c, 0x2c3444], KEEP = ['auntie', 'elder', 'cardigan', 'office'], SHOP = ['office', 'cardigan', 'trench', 'auntie', 'office'];

export function shopCrew(THREE, mat, white) {
  const list = [], V = (x, y, z) => new THREE.Vector3(x, y, z);
  // room: { u, w, F (floor), d1 (back wall), counter: [u, d, width], side (wall with the longer shelves), table: [u, d], rail: [u0, u1], sh }
  function add(f, trade, room) {
    if (-room.d1 < 2.2) return;
    const h = (k) => H(f.x + room.u * f.nz, f.z - room.u * f.nx, k), put = (act, u, d, yaw, look, o = {}) => list.push({ f: { ...f }, far: Math.hypot(f.x + u * f.nz - BUSY[0], f.z - u * f.nx - BUSY[1]), act, u, d, yaw, look, F: room.F, sh: room.sh, s: h(Math.round(u * 50) + 9), ...o });
    if (trade === 'food') {
      put('hands', (room.rail[0] + room.rail[1]) / 2 + (h(1) - 0.5) * 0.5, -1.02, (h(2) - 0.5) * 0.3, 'cook', { top: 0.94, coat: 0x9d9b8e });
      put('sit', room.table[0] - 0.42, room.table[1], Math.PI / 2, 'office', { hip: 0.53 }); if (h(3) < 0.6) put('sit', room.table[0] + 0.42, room.table[1], -Math.PI / 2, 'cardigan', { hip: 0.53 });
    } else if (trade === 'barber') {
      const x = room.u + (h(4) < 0.5 ? -1 : 1) * room.w * 0.23; put('sit', x, room.d1 + 0.92, Math.PI, 'elder', { hip: 0.55, lean: -0.12 }); put('hands', x + 0.1, room.d1 + 1.72, Math.PI, 'office', { top: 1.28, out: 0.34, wide: 0.11, coat: 0xc3cbd4 });
    } else {
      const [cu, cd, cw] = room.counter;
      if (h(5) < 0.8) put('hands', cu - cw * 0.12 + (h(6) - 0.5) * 0.3, cd - 0.58, (h(7) - 0.5) * 0.7, KEEP[Math.floor(h(8) * 4)], { top: 0.955 });
      if (h(10) < 0.55) put('shelf', room.u + room.side * (room.w / 2 - 0.82), -0.75 - h(11) * 0.5, room.side * (Math.PI / 2 - 0.35 * h(12)), SHOP[Math.floor(h(13) * 5)]);
    }
  }
  // one person in a place of their own (facade-nooks.js), always there
  const one = (f, act, u, d, yaw, look, o) => list.push({ f: { ...f }, far: 0, act, u, d, yaw, look, s: H(f.x + u * f.nz, f.z - u * f.nx, 21), ...o });
  const legs = (p, x, z, turn = 0) => { for (const [s, sd] of [[1, 'L'], [-1, 'R']]) { p.reach(`thigh${sd}`, `shin${sd}`, `foot${sd}`, V(s * x, p.rest.footL.y, z + 0.03 * s), V(s * 0.2, 0, 1)); p.world(`foot${sd}`, 0, s * 0.12 + turn); p.follow(`toe${sd}`); } };
  const arms = (p, L, R) => { for (const [s, sd, at] of [[1, 'L', L], [-1, 'R', R]]) { p.follow(`clav${sd}`); p.reach(`uarm${sd}`, `farm${sd}`, `hand${sd}`, at, V(s * 0.8, -1, -0.4)); p.aim(`hand${sd}`, `curlA${sd}`, V(-s * 0.25, -0.25, 1)); p.follow(`curlA${sd}`, `curlB${sd}`, `thumb${sd}`); } };
  function pose(p, q) {
    const k = p.k, s = q.s;
    if (q.act === 'hands') { p.reset(); p.hips.set(0.02, -0.015, 0); legs(p, 0.11, 0); p.world('spine', 0.08); p.world('chest', 0.16, (s - 0.5) * 0.2); p.world('neck', 0.2, (s - 0.5) * 0.5); p.world('head', 0.12 + 0.25 * s, (s - 0.5) * 0.9); const w = q.wide ?? 0.2, o = q.out ?? 0.36; arms(p, V(w, q.top, o * k), V(-w, q.top + 0.03, (o - 0.05) * k)); } else if (q.act === 'sit') {
      p.reset(); p.hips.set(0, q.hip - p.rest.hips.y, 0); legs(p, 0.1, 0.42 * k); p.world('skirtF', -1.4); p.world('skirtB', -1.05); const l = q.lean ?? 0.14; p.world('spine', l); p.world('chest', l * 1.4); p.world('neck', 0.2 + l); p.world('head', 0.15 + 0.2 * s, (s - 0.5) * 0.6); arms(p, V(0.15, q.hip + 0.24, 0.3 * k), V(-0.12, q.hip + 0.3, 0.3 * k)); } else {
      poseWalk(p, { speed: 0, t: s * 40 }); p.world('neck', 0.12, 0.1); p.world('head', 0.16, 0.12); p.follow('clavR'); p.reach('uarmR', 'farmR', 'handR', V(-0.16, 1.22, 0.42 * k), V(-0.8, -1, -0.2)); p.aim('handR', 'curlAR', V(0.1, 0.2, 1)); p.follow('curlAR', 'curlBR', 'thumbR'); }
    p.flush();
  }
  function fill(parent, name) { // now if there is a pack to read; the shops stand empty without one (tests, or a file that did not load)
    const crew = list.splice(0).sort((a, b) => a.far - b.far).slice(0, MAX); if (!crew.length || typeof document === 'undefined') return;
    const work = (pack) => {
      const P = [], N = [], T = [], K = [], I = [], v = V(), w = V(), o = V(), m = V();
      for (const q of crew) {
        const p = createPerson(pack, { look: q.look, seed: q.s, coat: q.coat ?? COATS[Math.floor(q.s * 97) % COATS.length], legs: LEGS[Math.floor(q.s * 31) % 3], hair: Math.floor(q.s * 13), face: Math.floor(q.s * 29), dry: true });
        pose(p, q); p.lod(FULL ? 0 : 99); p.group.updateMatrixWorld(true);
        const at = p.mesh.skeleton.bones.map((b) => V().setFromMatrixPosition(b.matrixWorld)), rest = Object.values(p.rest), cy = Math.cos(q.yaw), sy = Math.sin(q.yaw), { x, z, nx, nz } = q.f;
        const bake = (g, keep) => { // the corners that the kept triangles use, each once
          const A = g.attributes, ix = g.index.array, to = new Map(), put = (i) => {
            if (to.has(i)) return to.get(i); const n = P.length / 3; to.set(i, n);
            o.set(0, 0, 0); m.set(0, 0, 0);
            for (let k = 0; k < 4; k++) { const wt = A.skinWeight.getComponent(i, k); if (!wt) continue; const b = A.skinIndex.getComponent(i, k); o.addScaledVector(v.fromBufferAttribute(A.position, i).sub(rest[b]).applyQuaternion(p.R[b]).add(at[b]), wt); m.addScaledVector(w.fromBufferAttribute(A.normal, i).applyQuaternion(p.R[b]), wt); }
            m.normalize(); const u = q.u + o.x * cy + o.z * sy, d = q.d - o.x * sy + o.z * cy, y = q.F + o.y, a = m.x * cy + m.z * sy, e = -m.x * sy + m.z * cy, l = q.sh(u, y, d, a, m.y, e), k = 0.55 + 0.45 * Math.min(1, o.y / 0.9) * (0.75 + 0.25 * m.y);
            P.push(x + u * nz + d * nx, y, z - u * nx + d * nz); N.push(a * nz + e * nx, m.y, -a * nx + e * nz); T.push(white[0], white[1]); for (let c = 0; c < 3; c++) K.push(A.color.array[3 * i + c] * l[c] * k * 1.15);
            return n;
          };
          for (let i = 0; i < ix.length; i += 3) if (!keep || keep(A, ix[i], ix[i + 1], ix[i + 2])) I.push(put(ix[i]), put(ix[i + 1]), put(ix[i + 2]));
        };
        if (!WALKING) bake(p.mesh.geometry); else { // on foot one stands at the counter: the light figure, with the full one's head (hair, ears, nose, eyes)
          const hb = Object.keys(p.rest).indexOf('head'), on = (A, i) => { let w = 0; for (let k = 0; k < 4; k++) if (A.skinIndex.getComponent(i, k) === hb) w += A.skinWeight.getComponent(i, k); return w > 0.5; }, isHead = (A, a, b, c) => on(A, a) && on(A, b) && on(A, c);
          bake(p.mesh.geometry, (...t) => !isHead(...t)); p.lod(0); bake(p.mesh.geometry, (A, a, b, c) => on(A, a) || on(A, b) || on(A, c));
        }
      }
      const g = new THREE.BufferGeometry(); for (const [n, a, s] of [['position', P, 3], ['normal', N, 3], ['uv', T, 2], ['color', K, 3]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, s));
      g.setIndex(P.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(I, 1) : new THREE.Uint16BufferAttribute(I, 1)); g.computeBoundingSphere(); g.computeBoundingBox();
      const mesh = new THREE.Mesh(g, mat); mesh.name = `${name}.people`; mesh.userData = { passThrough: true, people: crew.length, who: crew.map((q) => `${q.act} ${q.look} ${(q.f.x + q.u * q.f.nz + q.d * q.f.nx).toFixed(1)} ${(q.f.z - q.u * q.f.nx + q.d * q.f.nz).toFixed(1)}`).join('; '), tris: I.length / 3 }; parent.add(mesh);
    };
    loadPeople().then(work).catch((e) => console.warn('shops stay empty:', e.message));
  }
  return { add, one, fill };
}
