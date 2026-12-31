// The tram as a walker sees it, from the kerb and right beside it: two real saloons under opal lamps with people in them
// (figures of people.js, posed and baked into one mesh), a driver, straps and poles, low side panels, trucks that stand on
// the rails, lifeguard, advertisement boards and roller blinds. traffic.js builds the plain tram and calls this on the walk
// page only: the shots keep theirs. Everything static is merged, so the tram costs fewer draw calls than before.
import { createKit, text } from '../district/place-tramstreet-kit.js';
import { loadPeople, createPerson } from './people.js';

const L = 11, W = 3, FLOOR = 0.74, DECK = 2.66, CREAM = 0xe2d6b8, GREEN = 0x2c6a4c, IRON = 0x20292a, TEAK = 0x6e4426, SLAT = 0x8a5a32, BRASS = 0xb89a58, LAMP = 0xffd6a0;

// ---------- people ----------
const COATS = [0x5a6a78, 0x7a4a3e, 0x4a5a48, 0xb8b09a, 0x3c4660, 0x8a7a5c, 0x6a5060, 0x94a0a4, 0x4e4038, 0xa87e5a], LEGS = [0x24272e, 0x33302c, 0x2c3444, 0x3e3a34];
const LOOKS = ['office', 'cardigan', 'auntie', 'elder', 'office', 'trench', 'pupil', 'office', 'cardigan', 'hero'];

function bake(THREE, p) { // the posed far figure as plain geometry, feet frame
  p.lod(99); p.flush(); p.group.updateMatrixWorld(true);
  const src = p.mesh.geometry, P = src.attributes.position, N = src.attributes.normal, S = src.attributes.skinIndex, Q = src.attributes.skinWeight, n = P.count, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
  const bones = p.mesh.skeleton.bones, at = bones.map((b) => new THREE.Vector3().setFromMatrixPosition(b.matrixWorld)), rest = Object.values(p.rest), v = new THREE.Vector3(), w = new THREE.Vector3(), o = new THREE.Vector3(), q = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    o.set(0, 0, 0); q.set(0, 0, 0);
    for (let k = 0; k < 4; k++) {
      const wt = Q.getComponent(i, k); if (!wt) continue; const b = S.getComponent(i, k);
      o.addScaledVector(v.fromBufferAttribute(P, i).sub(rest[b]).applyQuaternion(p.R[b]).add(at[b]), wt); q.addScaledVector(w.fromBufferAttribute(N, i).applyQuaternion(p.R[b]), wt);
    }
    q.normalize(); pos.set([o.x, o.y, o.z], i * 3); nor.set([q.x, q.y, q.z], i * 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', src.attributes.color); g.setIndex(src.index);
  return g;
}

// seat: hip height over the floor under the feet; reach: how far the feet are in front. Facing +z.
function sit(THREE, p, { hip = 0.52, reach = 0.46, turn = 0, nod = 0.06, lean = 0.02, hands = 'lap', tilt = 0 }) {
  const V = (x, y, z) => new THREE.Vector3(x, y, z), k = p.k, y0 = hip - p.rest.hips.y; p.reset(); p.hips.set(0, y0, 0);
  for (const [s, sd] of [[1, 'L'], [-1, 'R']]) { p.reach(`thigh${sd}`, `shin${sd}`, `foot${sd}`, V(s * 0.1 * k, p.rest.footL.y, (reach + 0.05 * s * (turn + 0.3)) * k), V(s * 0.12, 1, 0.3)); p.world(`foot${sd}`, 0); p.follow(`toe${sd}`); }
  p.world('skirtF', -1.4); p.world('skirtB', -1.05); p.world('spine', lean); p.world('chest', lean + 0.05, turn * 0.15, tilt * 0.3); p.world('neck', nod * 0.5 + 0.06, turn * 0.5, tilt * 0.6); p.world('head', nod, turn, tilt);
  const c = p.joint('chest', V());
  for (const [s, sd] of [[1, 'L'], [-1, 'R']]) {
    p.follow(`clav${sd}`);
    const up = hands === 'paper' ? V(s * 0.17, c.y - 0.02, 0.36 * k) : hands === 'chin' && s > 0 ? V(0.07, c.y + 0.29 * k, 0.13) : hands === 'bag' ? V(s * 0.1, hip + 0.2, 0.26 * k) : V(s * 0.09, hip + 0.13, 0.3 * k);
    p.reach(`uarm${sd}`, `farm${sd}`, `hand${sd}`, up, V(s * 0.7, -1, -0.3)); p.follow(`hand${sd}`);
  }
}
function stand(THREE, p, { turn = 0, up = 1.44, side = 1 }) { // a hand in the strap in front
  const V = (x, y, z) => new THREE.Vector3(x, y, z); p.reset(); p.hips.set(0, -0.012, 0);
  for (const [s, sd] of [[1, 'L'], [-1, 'R']]) {
    p.reach(`thigh${sd}`, `shin${sd}`, `foot${sd}`, V(s * 0.12, p.rest.footL.y, 0.05 * s), V(s * 0.2, 0, 1)); p.world(`foot${sd}`, 0, s * 0.15); p.follow(`toe${sd}`); p.follow(`clav${sd}`);
    if (s === side) p.reach(`uarm${sd}`, `farm${sd}`, `hand${sd}`, V(s * 0.24, up, 0.28), V(s * 0.5, -1, 0.3)); else { p.aim(`uarm${sd}`, `farm${sd}`, V(s * 0.12, -1, 0.05)); p.aim(`farm${sd}`, `hand${sd}`, V(s * 0.03, -1, 0.3)); }
    p.follow(`hand${sd}`);
  }
  p.world('neck', 0.08, turn * 0.5); p.world('head', 0.05, turn);
}

function riders(K, pack) {
  const { THREE } = K, r = K.rnd; let n = 0;
  const put = (pose, o, x, y, z, yaw, look = LOOKS[n % LOOKS.length], scale = 1) => {
    const p = createPerson(pack, { look, seed: r(), coat: COATS[(n * 7 + 2) % COATS.length], legs: LEGS[n % LEGS.length] }); n++;
    pose(THREE, p, o);
    K.mesh(bake(THREE, p), null, { glow: 0.05 }, new THREE.Matrix4().makeRotationY(yaw).scale(new THREE.Vector3(scale, scale, scale)).setPosition(x, y, z));
    if (o.hands === 'paper') K.at(x, y, z, yaw, () => { const y1 = 0.52 + 0.52 * scale; for (const s of [-1, 1]) K.box(0xcfc8b4, s * 0.15, y1, 0.42, 0.3, 0.4, 0.004, { ry: -s * 0.22, rx: -0.25, fine: 0 }); for (let k = 0; k < 7; k++) K.box(0x4a4844, (k % 2 ? 1 : -1) * 0.15, y1 + 0.13 - k * 0.045, 0.428 - (0.13 - k * 0.045) * -0.25, 0.24, 0.012, 0.004, { ry: (k % 2 ? -1 : 1) * 0.22, rx: -0.25, fine: 0 }); });
    if (o.hands === 'bag') K.at(x, y, z, yaw, () => { K.box(K.pick([0x5a3a24, 0x2c3a44, 0x7a2f2a]), 0, 0.72, 0.27, 0.34, 0.26, 0.14); });
  };
  // below: benches along both sides, people looking across the car or out of the end
  for (const [x, z, o, look] of [[-4.2, 1, { turn: 0.5 }], [-3.55, 1, { hands: 'paper', nod: 0.25 }, 'office'], [-2.2, 1, { turn: -0.6, hands: 'bag' }, 'auntie'], [-1.65, 1, { turn: 0.55, tilt: 0.06 }, 'cardigan'], [0.3, 1, { nod: 0.42, tilt: 0.2, lean: 0.06 }, 'elder'], [1.9, 1, { turn: 0.2, hands: 'bag' }],
    [-3.9, -1, { turn: -0.4 }, 'trench'], [-2.7, -1, { nod: 0.3, tilt: -0.15 }], [-0.9, -1, { hands: 'paper', nod: 0.22 }, 'hero'], [0.1, -1, { turn: 0.6 }, 'pupil'], [0.62, -1, { turn: -0.5, hands: 'bag' }, 'auntie'], [2.1, -1, { turn: 0.3, hands: 'chin' }, 'office']])
    put(sit, o, x, FLOOR, z * 1.08, z > 0 ? Math.PI : 0, look, look === 'pupil' ? 0.85 : 1);
  for (const [x, z, a, side, look] of [[-0.54, 0.25, 0, 1, 'office'], [0.86, -0.25, Math.PI, -1, 'auntie'], [2.26, 0.25, 0, 1, 'cardigan']]) put(stand, { side, turn: K.jit(0.5) }, x, FLOOR, z, a, look, 0.97);
  // above: pairs of seats facing forward, and the grey-haired rider of the tram shot on her seat facing back
  const up = { hip: 0.29, reach: 0.68 }, F = Math.PI / 2;
  for (const [x, z, o, look] of [[-4.4, 1.12, { turn: 0.5 }], [-3.45, 1.12, { turn: -0.6, hands: 'chin' }, 'cardigan'], [-3.45, 0.62, { turn: 0.7 }, 'office'], [-1.55, 1.12, { hands: 'paper', nod: 0.25 }, 'office'], [0.35, 1.12, { turn: 0.9, tilt: 0.1 }, 'pupil'], [0.35, 0.64, { turn: 0.5, hands: 'bag' }, 'auntie'], [2.25, 1.12, { nod: 0.4, tilt: 0.18 }, 'elder'], [4.15, 1.12, { turn: 0.3 }, 'trench'],
    [-4.4, -1.12, { turn: -0.8 }, 'hero'], [-3.45, -1.12, { turn: 0.2, hands: 'bag' }, 'auntie'], [3.2, -1.12, { turn: -0.9 }, 'cardigan'], [3.2, -0.64, { turn: -0.5 }, 'office'], [4.15, -1.12, { hands: 'paper', nod: 0.2 }, 'office']])
    put(sit, { ...up, ...o }, x, DECK, z, F, look, look === 'pupil' ? 0.85 : 0.94);
  put(sit, { hip: 0.29, reach: 0.66, turn: 0.75 }, -0.5, DECK, -1.08, -F, 'elder', 0.94);
  put(stand, { side: 1, up: 1.12, turn: 0.1 }, L / 2 - 0.62, FLOOR, 0.05, F, 'office', 0.98); // the driver, a hand on the controller
}

// ---------- bodywork ----------
function body(K) {
  const cream = { glow: 0.05, vary: 0.02 }, g = { glow: 0.07, vary: 0.03, m: 'gloss' };
  for (const z of [-0.9, 0.9]) { const X = -L / 2 - 0.118, face = { ry: Math.PI / 2, seg: 32, fine: 0 }; // the tail lamps were flat red coins: bright bezels and rings moulded in the lenses
    K.ring(0x6c726e, X, 1.42, z, 0.14, 0.022, { ...face, glow: 0.03, m: 'gloss' }); for (const [r, t] of [[0.088, 0.0022], [0.048, 0.002]]) K.ring(0xc81c10, X - 0.002, 1.42, z, r, t, { ...face, glow: 0.75 });
    K.ball(0xff6a50, X - 0.004, 1.42, z, 0.016, 0.016, 0.006, { fine: 0, glow: 0.8 }); K.ring(0x6c726e, X - 0.01, 1.25, z, 0.084, 0.012, { ...face, glow: 0.03, m: 'gloss' }); K.ring(0x6c726e, X + 0.012, 1.12, z, 0.042, 0.007, { ...face, glow: 0.03, m: 'gloss' }); }
  for (const z of [-0.75, 0.75]) { const X = L / 2 + 0.092, face = { ry: Math.PI / 2, seg: 32, fine: 0 }; // a headlamp was a flat lit disc: a deep bright bezel on a green cup, rings pressed in the lens, a peak over it
    K.ring(GREEN, X, 1.3, z, 0.182, 0.026, { ...face, glow: 0.07, m: 'gloss' }); K.ring(0xc8ccc8, X + 0.02, 1.3, z, 0.147, 0.017, { ...face, glow: 0.18, m: 'gloss' });
    for (const [r, t] of [[0.098, 0.004], [0.052, 0.0035]]) K.ring(0x9a8c6c, X + 0.004, 1.3, z, r, t, { ...face, glow: 0.3 });
    for (let k = -5; k <= 5; k++) { const a = Math.PI / 2 + k * 0.2, b = a + 0.2; if (k < 5) K.rod(GREEN, [X + 0.05, 1.3 + Math.sin(a) * 0.19, z + Math.cos(a) * 0.19], [X + 0.05, 1.3 + Math.sin(b) * 0.19, z + Math.cos(b) * 0.19], 0.018, { seg: 5, glow: 0.07, m: 'gloss' }); } }
  for (const s of [-1, 1]) {
    const z = s * (W / 2 - 0.02), door = s < 0;
    // low side panels between and beside the trucks' arches, a cream line along the foot
    for (const [a, b, y] of [[-5.44, -4.75, 0.44], [-4.75, -2.45, 0.74], [-2.45, 2.45, 0.38], [2.45, 4.75, 0.74], [4.75, 5.44, 0.44]]) { K.box(GREEN, (a + b) / 2, (y + 0.97) / 2, z, b - a, 0.97 - y, 0.08, g); K.box(CREAM, (a + b) / 2, y + 0.02, z + s * 0.045, b - a, 0.035, 0.025, cream); }
    for (const x of [-4.75, -2.45, 2.45, 4.75]) K.box(GREEN, x, 0.6, z, 0.05, 0.36, 0.09, g);
    for (const y of [1.02, 1.56]) K.box(BRASS, 0, y, s * (W / 2 + 0.063), L - 0.5, 0.012, 0.006, { glow: 0.12, vary: 0 }); // gold lining of the waist panel
    for (let k = 0; k < 6; k++) { const x = -1.9 + k * 0.76; for (let q = 0; q < 4; q++) K.box(0x16352a, x, 0.55 + q * 0.07, z + s * 0.043, 0.5, 0.022, 0.012, { vary: 0, fine: 0 }); } // louvres
    // advertisement boards between the decks, the company and the car number on the waist
    const flip = s > 0 ? 0 : Math.PI, at = s * (W / 2 + 0.084);
    for (const [k, x] of [[0, -2.75], [1, 2.75]]) { K.box(0x1a1d1c, x, 2.69, s * (W / 2 + 0.068), 4.66, 0.44, 0.02, { vary: 0 }); K.picture(K.cell(`ad${(k + (s > 0 ? 0 : 1)) % 2}`, 1010, 92, ADS[(k + (s > 0 ? 0 : 1)) % 2]), x, 2.69, at, 4.6, 0.4, { ry: flip, glow: 0.34 }); }
    K.picture(K.cell('name', 700, 70, (c, w, h) => { c.fillStyle = '#2c6a4c'; c.fillRect(0, 0, w, h); c.fillStyle = '#d8b866'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '700 40px Georgia,serif'; c.fillText('HARBOUR  STREET  TRAMWAYS', w / 2, h * 0.55); }), door ? -1 : 0, 1.29, s * (W / 2 + 0.064), 3.6, 0.36, { ry: flip, glow: 0.16 });
    for (const x of door ? [-4.6, 2.2] : [-4.6, 4.6]) K.picture(K.cell('no', 100, 70, (c, w, h) => { c.fillStyle = '#2c6a4c'; c.fillRect(0, 0, w, h); c.fillStyle = '#e8c878'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '700 60px Georgia,serif'; c.fillText('47', w / 2, h * 0.55); }), x, 1.29, s * (W / 2 + 0.064), 0.5, 0.35, { ry: flip, glow: 0.16 });
    if (door) { K.box(0x4a4036, 3.6, 0.6, -W / 2 - 0.12, 1.2, 0.05, 0.28); K.box(0x3a332c, 3.6, 0.36, -W / 2 - 0.16, 1.2, 0.04, 0.24); for (const x of [2.93, 4.27]) K.rod(BRASS, [x, 1.05, -W / 2 - 0.13], [x, 1.62, -W / 2 - 0.13], 0.016, { seg: 6 }); } // steps
    // inner lining and sills
    K.box(TEAK, 0, 1.19, s * (W / 2 - 0.09), L - 0.2, 0.9, 0.03, { m: 'gloss' }); K.box(TEAK, 0, 2.8, s * (W / 2 - 0.09), L - 0.2, 0.28, 0.03, { m: 'gloss' });
    for (const y of [2.5, 3.86]) K.box(CREAM, 0, y, s * (W / 2 - 0.09), L - 0.2, 0.12, 0.03);
  }
  // ends: open windows in a rounded frame, so one looks through the car
  for (const e of [-1, 1]) {
    const x = e * (L / 2), rim = W - 0.22;
    K.box(GREEN, x, 1.04, 0, 0.14, 1.2, rim, g); K.box(GREEN, x, 2.7, 0, 0.14, 0.5, rim, g); K.box(CREAM, x, 3.92, 0, 0.14, 0.36, rim, cream);
    for (const y of [1.64, 2.44, 2.96, 3.74]) K.box(CREAM, x + e * 0.05, y, 0, 0.1, 0.05, rim, cream);
    for (const y of [2.04, 3.35]) { for (const z of [-1.36, -0.46, 0.46, 1.36]) K.box(CREAM, x, y, z, 0.12, 0.84, Math.abs(z) > 1 ? 0.12 : 0.07, cream); K.box(CREAM, x, y + 0.2, 0, 0.05, 0.03, rim, cream); K.box(0xa8c8d0, x + e * 0.01, y, 0, 0.012, 0.8, rim - 0.1, { m: 'glass' }); }
    // roller blind behind a black frame
    K.box(0x0c0e0e, e * (L / 2 + 0.15), 2.71, 0, 0.12, 0.42, 1.86, { vary: 0 }); K.picture(K.cell(`blind${e}`, 480, 96, (c, w, h) => BLIND(c, w, h)), e * (L / 2 + 0.213), 2.71, 0, 1.76, 0.34, { ry: e * Math.PI / 2, glow: 1.5 });
    K.picture(K.cell('no', 100, 70), e * (L / 2 + 0.094), 1.32, 0, 0.42, 0.3, { ry: e * Math.PI / 2, glow: 0.2 });
    // bumper beam, lifeguard: a tray of slats close over the rails
    K.box(IRON, e * (L / 2 + 0.1), 0.52, 0, 0.16, 0.16, 2.5); K.box(0x6a2a20, e * (L / 2 + 0.185), 0.52, 0, 0.02, 0.05, 2.3, { glow: 0.05 });
    for (let k = 0; k < 6; k++) K.box(0x6a5a44, e * (L / 2 + 0.06 + k * 0.07), 0.34 - k * 0.036, 0, 0.045, 0.02, 2.1);
    for (const z of [-0.95, 0, 0.95]) K.rod(IRON, [e * (L / 2 - 0.05), 0.4, z], [e * (L / 2 + 0.43), 0.14, z], 0.02);
  }
  // roof: a low arch of canvas on boards, seams across it, drip rails stay from the plain car
  { const { THREE } = K, n = 12, m = 24, H = (u) => 0.27 * (1 - Math.abs(u * 2 - 1) ** 2.4), end = (v) => Math.min(1, Math.min(v, 1 - v) * 12) ** 0.5; const pos = [], idx = [];
    for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) pos.push(-L / 2 - 0.08 + (L + 0.16) * j / m, 4.17 + H(i / n) * end(j / m), -W / 2 - 0.1 + (W + 0.2) * i / n);
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; idx.push(a, a + 1, a + n + 1, a + 1, a + n + 2, a + n + 1); }
    const r = new THREE.BufferGeometry(); r.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); r.setIndex(idx); r.computeVertexNormals(); K.mesh(r, 0x565850); }
  // trucks: frame on two axles, axle boxes, leaf springs, brake beams; motors and cases between them
  for (const bx of [-3.6, 3.6]) {
    for (const s of [-1, 1]) {
      K.box(IRON, bx, 0.52, s * 0.98, 2.2, 0.12, 0.09); K.box(IRON, bx, 0.3, s * 0.98, 0.9, 0.06, 0.07);
      for (const q of [-0.8, 0.8]) { K.box(0x343c3c, bx + q, 0.375, s * 0.98, 0.24, 0.26, 0.13); K.cyl(0x4a5050, bx + q, 0.375, s * 1.055, 0.075, 0.075, 0.04, { rx: Math.PI / 2, seg: 10 }); for (const t of [-0.12, 0.12]) K.rod(IRON, [bx + q + t, 0.5, s * 0.98], [bx + q + t * 1.6, 0.3, s * 0.98], 0.018); }
      for (let k = 0; k < 4; k++) K.box(0x2c3434, bx, 0.36 + k * 0.03, s * 1.0, 0.86 - k * 0.18, 0.022, 0.08);
      for (const q of [-0.36, 0.36]) K.box(0x5a4030, bx + q, 0.33, s * 0.72, 0.06, 0.2, 0.09);
    }
    K.box(IRON, bx, 0.6, 0, 0.5, 0.14, 2.0); K.box(0x161b1b, bx, 0.38, 0, 0.8, 0.32, 1.1);
  }
  for (const [x, w, c] of [[-1.5, 1.1, 0x272e2e], [0.1, 1.4, 0x1f2626], [1.6, 0.9, 0x2b3232]]) K.box(c, x, 0.5, 0, w, 0.36, 2.3);
  K.cyl(0x30383a, 0.1, 0.42, 1.2, 0.13, 0.13, 1.2, { rz: Math.PI / 2, seg: 10 });

  // ---- saloons
  K.box(0x4a3a2a, 0, FLOOR - 0.03, 0, L - 0.1, 0.06, W - 0.16); for (let k = -3; k <= 3; k++) K.box(0x6a5338, 0, FLOOR + 0.008, k * 0.13, L - 0.4, 0.016, 0.05);
  K.box(0xe8dcc0, 0, 2.53, 0, L - 0.2, 0.02, W - 0.2, { glow: 0.1 }); K.box(0x5a4632, 0, DECK + 0.004, 0, L - 0.3, 0.01, W - 0.22);
  K.box(0xd8ccb0, 0, 3.963, 0, L - 0.3, 0.008, W - 0.24, { glow: 0.06 });
  for (const s of [-1, 1]) { // benches below, brass grab rails and straps
    for (let k = 0; k < 4; k++) K.box(SLAT, -1, FLOOR + 0.44, s * (1.34 - k * 0.12), 7.8, 0.035, 0.1, { m: 'gloss' }); for (let k = 0; k < 3; k++) K.box(SLAT, -1, FLOOR + 0.58 + k * 0.12, s * 1.38, 7.8, 0.08, 0.03, { m: 'gloss' }); K.box(TEAK, -1, FLOOR + 0.21, s * 1.3, 7.7, 0.42, 0.05);
    K.rod(BRASS, [-4.8, 2.4, s * 0.55], [4.4, 2.4, s * 0.55], 0.016, { seg: 6 });
    for (let k = 0; k < 13; k++) { const x = -4.5 + k * 0.7; K.box(0x4a3020, x, 2.31, s * 0.55, 0.03, 0.18, 0.012, { fine: 0 }); K.ring(0xd8ccb0, x, 2.18, s * 0.55, 0.055, 0.009, { seg: 10 }); }
    for (const x of [-3.0, 0.9, 3.0]) K.cyl(BRASS, x, (FLOOR + 2.53) / 2, s * 0.62, 0.018, 0.018, 2.53 - FLOOR, { seg: 7, m: 'gloss' });
    for (const x of [-4.75, -3.8, -2.85, -1.9, 0, 1.9, 2.85, 3.8].filter((v) => s > 0 || Math.abs(v) > 2.2)) { // upper seats face forward
      K.box(SLAT, x + 0.35, DECK + 0.17, s * 0.9, 0.42, 0.05, 0.98, { m: 'gloss' }); K.box(TEAK, x + 0.1, DECK + 0.4, s * 0.9, 0.045, 0.42, 0.98, { m: 'gloss' }); K.box(BRASS, x + 0.09, DECK + 0.63, s * 0.9, 0.03, 0.03, 0.98); K.box(IRON, x + 0.35, DECK + 0.07, s * 0.9, 0.05, 0.14, 0.7);
    }
    for (const x of [-2.4, 2.4]) K.cyl(BRASS, x, 3.31, s * 0.38, 0.016, 0.016, 1.3, { seg: 7, m: 'gloss' });
    K.rod(BRASS, [-4.8, 3.86, s * 0.4], [4.8, 3.86, s * 0.4], 0.014, { seg: 6 });
  }
  // stair to the upper deck at the back, and the driver's controller, brake wheel and rail at the front
  K.at(-4.95, FLOOR, 0, 0, () => { for (let k = 0; k < 8; k++) K.box(0x5a4632, 0.05, 0.2 + k * 0.21, -1.0 + k * 0.22, 0.6, 0.04, 0.24); for (const x of [-0.27, 0.37]) K.rod(BRASS, [x, 0.95, -1.05], [x, 2.6, 0.62], 0.016, { seg: 6 }); });
  K.cyl(0x2c3432, L / 2 - 0.3, FLOOR + 0.5, 0.25, 0.13, 0.15, 1.0, { seg: 12 }); K.box(BRASS, L / 2 - 0.3, FLOOR + 1.03, 0.25, 0.3, 0.03, 0.05, { ry: 0.6 }); K.cyl(BRASS, L / 2 - 0.3, FLOOR + 0.55, -0.4, 0.02, 0.02, 1.1, { seg: 7 }); K.ring(BRASS, L / 2 - 0.3, FLOOR + 1.1, -0.4, 0.17, 0.014, { rx: Math.PI / 2 });
  K.rod(BRASS, [L / 2 - 1.05, FLOOR + 0.95, -1.3], [L / 2 - 1.05, FLOOR + 0.95, 0.5], 0.018, { seg: 6 });
  // lamps: opal bowls along both ceilings
  for (const [y, r, i] of [[2.47, 2.7, 0.62], [3.9, 2.6, 0.95]]) for (let k = 0; k < 6; k++) { const x = -4.5 + k * 1.8; K.cyl(BRASS, x, y + 0.04, 0, 0.1, 0.1, 0.03, { seg: 12, base: true }); K.ball(0xffe6bc, x, y, 0, 0.1, 0.075, 0.1, { m: 'glow', glow: 1.9, seg: 10 }); K.light(x, y - 0.12, 0, { color: LAMP, i, r }); K.halo(x, y - 0.03, 0, 0.42, LAMP, 0.22, 0); }
}
const ADS = [
  (c, w, h) => { c.fillStyle = '#e6d9b4'; c.fillRect(0, 0, w, h); c.fillStyle = '#9c2a1c'; c.fillRect(0, 0, 150, h); c.fillRect(0, h - 8, w, 8); c.fillStyle = '#f2e6c4'; c.beginPath(); c.arc(75, 42, 30, 0, 7); c.fill(); c.fillStyle = '#2a5a44'; c.beginPath(); c.moveTo(75, 18); c.quadraticCurveTo(104, 44, 75, 68); c.quadraticCurveTo(46, 44, 75, 18); c.fill(); text('南華茶莊', '#1c3a2c', 'rgba(0,0,0,0)', { border: false })(shift(c, 170), 340, h - 8); back(c); c.fillStyle = '#9c2a1c'; c.font = '700 44px Georgia,serif'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText('NAM WAH TEA', 540, h * 0.36); c.font = 'italic 24px Georgia,serif'; c.fillStyle = '#3a3226'; c.fillText('a warm cup on a wet night', 542, h * 0.74); },
  (c, w, h) => { c.fillStyle = '#1c3658'; c.fillRect(0, 0, w, h); c.fillStyle = '#e8b64a'; c.fillRect(0, 0, w, 6); c.fillRect(0, h - 6, w, 6); text('海景旅館', '#f2dfa8', 'rgba(0,0,0,0)', { border: false })(shift(c, 610), 380, h); back(c); c.fillStyle = '#f4ead0'; c.font = '700 42px Georgia,serif'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText('SEAVIEW HOTEL', 150, h * 0.38); c.font = '22px Georgia,serif'; c.fillStyle = '#c8d4da'; c.fillText('ROOMS WITH BATH  ·  BY THE PIER', 152, h * 0.74); c.fillStyle = '#e8b64a'; c.beginPath(); c.arc(80, 56, 26, Math.PI, 0); c.fill(); c.strokeStyle = '#9ac0cc'; c.lineWidth = 4; for (let k = 0; k < 2; k++) { c.beginPath(); for (let x = 30; x <= 130; x += 5) c.lineTo(x, 64 + k * 10 + Math.sin(x * 0.2) * 3); c.stroke(); } },
];
const shift = (c, x) => { c.save(); c.translate(x, 0); return { set fillStyle(v) { c.fillStyle = v; }, set textAlign(v) { c.textAlign = v; }, set textBaseline(v) { c.textBaseline = v; }, set font(v) { c.font = v; }, fillRect() {}, fillText: (...a) => c.fillText(...a) }; }, back = (c) => c.restore();
const BLIND = (c, w, h) => { c.fillStyle = '#0d0d0b'; c.fillRect(0, 0, w, h); c.fillStyle = '#ffeec4'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '700 74px Georgia,serif'; c.fillText('6', 56, h * 0.54); c.font = '700 60px Georgia,serif'; c.fillText('CENTRAL', 282, h * 0.54); c.fillStyle = '#8a7a58'; c.fillRect(104, 14, 3, h - 28); };

// ---------- the plain tram's own parts: what stays is merged by material, what this file replaces goes ----------
function strip(THREE, it, K) {
  const { g, wheels, plain } = it, gone = new Set([plain.busts, ...plain.panes]), paint = new Set(plain.livery), out = [], m = new THREE.Matrix4();
  g.updateMatrixWorld(true); const inv = g.matrixWorld.clone().invert(), moving = new Set([...it.doors, ...wheels]);
  const boxOf = (o) => (o.geometry.type === 'BoxGeometry' ? o.geometry.parameters : null);
  const walk = (o) => {
    for (const c of [...o.children]) {
      if (moving.has(c)) continue;
      if (c.name === 'tram.windowRider') { out.push(c); continue; } // modelled for a close-up: 200k triangles
      if (c.isMesh) {
        const b = boxOf(c), p = c.position;
        const end = b && Math.abs(p.x) > L / 2 - 0.2 && !(p.y > 3.95), low = b && p.y < 0.98 && b.height < 0.6; // both end walls and all that hangs on them; floor, trucks, bumper
        if (c.geometry.type === 'CylinderGeometry' && c.geometry.parameters.thetaLength < 4 && paint.has(c.material)) { out.push(c); continue; } // the crown of the roof: body() makes a low arched one
        const dash = b && p.x > 5 && p.x < 5.3;
        if (gone.has(c.material) || ((end || low || dash) && paint.has(c.material))) { out.push(c); continue; }
        if (paint.has(c.material) && c.visible) { m.multiplyMatrices(inv, c.matrixWorld); const col = c.material === plain.livery[0] ? CREAM : c.material === plain.livery[1] ? GREEN : c.material.color.getHex(); K.mesh(c.geometry.index ? c.geometry : c.geometry.clone(), col, { glow: 0.05, m: c.material === plain.livery[1] ? 'gloss' : 'matte' }, m.clone()); out.push(c); continue; }
      }
      if (c.children.length) walk(c);
    }
  };
  walk(g); for (const c of out) c.removeFromParent();
  // steel wheels on the gauge of the track (0.7175 m either side), two to an axle
  const steel = new THREE.MeshStandardMaterial({ name: 'tram.wheel', color: 0x59605f, roughness: 0.38, metalness: 0.4 }), R = 0.33, axle = [];
  const geo = []; for (const s of [-1, 1]) geo.push(new THREE.CylinderGeometry(R, R, 0.1, 22).rotateX(Math.PI / 2).translate(0, 0, s * 0.72), new THREE.CylinderGeometry(R + 0.025, R + 0.025, 0.02, 22).rotateX(Math.PI / 2).translate(0, 0, s * 0.665), new THREE.BoxGeometry(R * 1.5, 0.07, 0.03).translate(0, 0, s * 0.775), new THREE.BoxGeometry(0.07, R * 1.5, 0.03).translate(0, 0, s * 0.775));
  geo.push(new THREE.CylinderGeometry(0.05, 0.05, 1.6, 8).rotateX(Math.PI / 2)); const one = merge(THREE, geo);
  for (const w of wheels) w.removeFromParent();
  for (const x of [-4.4, -2.8, 2.8, 4.4]) { const w = new THREE.Mesh(one, steel); w.name = 'tram.axle'; w.position.set(x, R + 0.045, 0); g.add(w); axle.push(w); }
  it.wheels = axle;
}
function merge(THREE, list) {
  const pos = [], nor = [], idx = []; for (const g of list) { const b = pos.length / 3; pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); idx.push(...[...g.index.array].map((i) => i + b)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}

// three's clone() leaves out what an object does before it is drawn: the wet panes (rain-glass.js) would show an old picture for ever
const twin = (o) => { const c = o.clone(), from = [], to = []; o.traverse((x) => from.push(x)); c.traverse((x) => to.push(x)); from.forEach((x, i) => { if (Object.hasOwn(x, 'onBeforeRender')) to[i].onBeforeRender = x.onBeforeRender; }); return c; };

export async function dressTram(THREE, it, pack = null) {
  pack ??= await loadPeople();
  const K = createKit(THREE, { name: 'tram', atlasSize: 1024 }), add = new THREE.Group(); add.name = 'tram.saloon';
  // The film rides beside its own passenger, in the plain tram: kept aside, and put on for its camera (g.userData.filmTram(true)).
  const plain = new THREE.Group(); plain.name = 'tram.film'; plain.visible = false; plain.add(...it.g.children.filter((o) => !o.isLight).map(twin));
  body(K); strip(THREE, it, K); K.region('people'); riders(K, pack);
  const { tris } = K.finish(add, { exposure: 1.3 });
  add.getObjectByName('tram.wet')?.removeFromParent(); // lamp streaks are drawn for lamps that stand still
  it.g.add(add, plain); it.stats = { tris };
  let ours = []; // what is put away meanwhile; lights stay, since switching one off has every shader built again
  it.g.userData.filmTram = (on) => {
    if (on === plain.visible) return;
    if (on) ours = it.g.children.filter((o) => !o.isLight && o !== plain && o.visible);
    plain.visible = on; for (const o of ours) o.visible = !on;
  };
}
