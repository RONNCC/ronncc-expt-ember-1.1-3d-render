// South half of the plaza (z 46.5..52, x 26..44): chess under a canvas umbrella, an old man with his birdcages by the
// planter, a sweets and balloon cart, an erhu player under Wing Kee's east awning, benches, pigeons.
// The way through runs (34, 44) -> (30, 54) and stays open at least 2 m.
import { SW } from './place-tramstreet-kit.js';
import { WALKING } from './walking.js';
import { pigeon, HIP, NECK } from './plants-walk.js';
import { stool, plant } from './place-tramstreet-market.js';

const IRON = 0x24292c, WOOD = 0x6a4a2e;

function bench(K, x, z, a, w = 1.7) {
  K.at(x, SW, z, a, () => {
    for (let k = 0; k < 4; k++) K.box(WOOD, 0, 0.45, 0.16 - k * 0.11, w, 0.035, 0.09); for (let k = 0; k < 3; k++) K.box(WOOD, 0, 0.62 + k * 0.13, -0.27 - k * 0.025, w, 0.09, 0.03);
    for (const e of [-1, 1]) { const q = e * (w / 2 - 0.12); K.rod(IRON, [q, 0, 0.18], [q, 0.44, 0.16], 0.022); K.rod(IRON, [q, 0, -0.24], [q, 0.92, -0.33], 0.022); K.rod(IRON, [q, 0.44, 0.18], [q, 0.44, -0.26], 0.02); K.rod(IRON, [q, 0.62, 0.16], [q, 0.62, -0.29], 0.018); K.rod(IRON, [q, 0.44, 0.17], [q, 0.62, 0.16], 0.018); }
    K.collide(0, 0.3, -0.05, w / 2, 0.3, 0.26);
  });
}
function cage(K, x, y, z, s, bird) { // domed bamboo cage with its bird, seed cup and cover knob
  const r = 0.14 * s, h = 0.2 * s, n = 14;
  K.cyl(0x5a3a20, x, y, z, r, r, 0.025, { seg: 14 }); K.ring(0x9a7440, x, y + h * 0.5, z, r, 0.005, { rx: Math.PI / 2, seg: 14 }); K.ring(0x9a7440, x, y + h, z, r, 0.006, { rx: Math.PI / 2, seg: 14 });
  for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2, c = Math.cos(a), q = Math.sin(a), rad = 0.0028 * s; K.rod(0xc0985a, [x + c * r, y, z + q * r], [x + c * r, y + h, z + q * r], rad, { seg: 3 }); K.rod(0xc0985a, [x + c * r, y + h, z + q * r], [x + c * r * 0.6, y + h * 1.42, z + q * r * 0.6], rad, { seg: 3 }); K.rod(0xc0985a, [x + c * r * 0.6, y + h * 1.42, z + q * r * 0.6], [x, y + h * 1.55, z], rad, { seg: 3 }); }
  K.ball(0x6a4424, x, y + h * 1.58, z, 0.022 * s); K.ring(0x8a8a80, x, y + h * 1.72, z, 0.03 * s, 0.004, { seg: 8 }); K.rod(0x7a5a34, [x - r, y + h * 0.42, z], [x + r, y + h * 0.42, z], 0.006, { seg: 3 });
  K.ball(bird, x + 0.02, y + h * 0.62, z, 0.034 * s, 0.028 * s, 0.024 * s); K.ball(bird, x + 0.05 * s, y + h * 0.78, z, 0.017 * s); K.rod(bird, [x, y + h * 0.6, z], [x - 0.07 * s, y + h * 0.48, z], 0.008);
}

export function buildPlaza(K) {
  K.region('plaza');
  const L = (coat, pants, more = {}) => ({ coat, pants, ...more });
  // ---- chess: stone table, board, parasol with a lamp, two players, two watching
  K.at(40.15, SW, 49.4, 0.2, () => {
    K.cyl(0x8a8678, 0, 0.35, 0, 0.16, 0.24, 0.7, { seg: 12 }); K.cyl(0x9c9786, 0, 0.72, 0, 0.5, 0.5, 0.08, { seg: 18 }); K.collide(0, 0.38, 0, 0.44, 0.38, 0.44);
    K.picture(K.cell('chess', 200, 220, (c, w, h) => { c.fillStyle = '#c9a368'; c.fillRect(0, 0, w, h); c.strokeStyle = '#3a2414'; c.lineWidth = 2; for (let j = 0; j < 10; j++) { c.beginPath(); c.moveTo(16, 16 + j * 20.8); c.lineTo(w - 16, 16 + j * 20.8); c.stroke(); } for (let i = 0; i < 9; i++) { const x = 16 + i * 21; c.beginPath(); c.moveTo(x, 16); c.lineTo(x, i % 8 ? 99 : h - 16); c.moveTo(x, 120); c.lineTo(x, h - 16); c.stroke(); } }), 0, 0.764, 0, 0.5, 0.55, { rx: -Math.PI / 2 });
    for (let k = 0; k < 17; k++) { const x = (Math.floor(K.rnd() * 9) - 4) * 0.0525, z = (Math.floor(K.rnd() * 10) - 4.5) * 0.052; K.cyl(0xe0c890, x, 0.775, z, 0.021, 0.021, 0.018, { seg: 9 }); K.cyl(k % 2 ? 0x8a2a1c : 0x1e2a26, x, 0.786, z, 0.013, 0.013, 0.002, { seg: 7 }); }
    for (const e of [-1, 1]) { if (WALKING) { K.cyl(0x66645a, 0, 0.21, e * 0.76, 0.165, 0.165, 0.42, { seg: 18 }); K.cyl(0x747266, 0, 0.405, e * 0.76, 0.18, 0.19, 0.035, { seg: 18 }); for (const y of [0.09, 0.33]) K.ring(0x4e4c44, 0, y, e * 0.76, 0.166, 0.012, { rx: Math.PI / 2, seg: 24 }); } else K.cyl(0x8a8678, 0, 0.21, e * 0.76, 0.19, 0.16, 0.42, { seg: 12 }); K.collide(0, 0.2, e * 0.76, 0.12, 0.2, 0.12); } // drum stools
    K.who('play_board', 0, -0.76, 0, L(0x4e5e66, 0x2c3034, { hair: 0xc0bcb0 }), { seat: 0.42, table: 0.77 }); K.who('play_board', 0, 0.76, Math.PI, L(0x857a5c, 0x33342f, { hat: 0x3c3a34 }), { seat: 0.42, table: 0.77 });
    K.who('stand', 0.95, -0.35, -1.15, L(0x6a4f48, 0x2e3236)); K.who('smoke', 1.0, 0.45, -1.95, L(0x5f7a72, 0x30343a)); K.who('stand', -0.95, 0.3, 1.9, L(0x9a8a6a, 0x3a3e44, { h: 0.74 }));
    K.rod(WOOD, [-0.75, 0, -0.75], [-0.75, 2.75, -0.75], 0.028); K.cyl(WALKING ? 0x30322c : 0x6a6a62, -0.75, 0.06, -0.75, 0.24, 0.28, 0.12, { seg: WALKING ? 24 : 12 }); if (WALKING) { K.cyl(0x3c3e36, -0.75, 0.13, -0.75, 0.16, 0.22, 0.03, { seg: 24 }); K.cyl(0x1c1e1a, -0.75, 0.18, -0.75, 0.045, 0.055, 0.09, { seg: 12 }); } // an iron foot with a socket for the pole (pale, it read as a cheese) K.collide(-0.75, 1, -0.75, 0.12, 1, 0.12);
    for (let k = 0; k < 8; k++) { const a0 = k * Math.PI / 4, col = k % 2 ? 0xcfc3a4 : 0x44706a, px = -0.45, pz = -0.45; K.cloth(col, (u, v) => { const a = a0 + u * Math.PI / 4, r = v * 1.55 * (1 - 0.06 * Math.sin(u * Math.PI)); return [px + Math.cos(a) * r, 2.78 - v * v * 0.42, pz + Math.sin(a) * r]; }, 2, 3, { glow: 0.03 }); } // parasol
    K.rod(WOOD, [-0.75, 2.45, -0.75], [-0.45, 2.75, -0.45], 0.02); K.bulb(-0.1, 2.0, -0.1, { cord: 0.6, i: 1.3 });
  });
  // ---- birds: bench against the planter's south kerb, cages on a stand and on the ground
  bench(K, 42.0, 46.42, 0, 1.8);
  K.who('sit', 41.6, 46.42, 0.25, L(0x5b6468, 0x34363a, { hair: 0xd0ccc0 })); K.who('sit_talk', 42.5, 46.42, -0.4, L(0x7a6a52, 0x2e3236, { hat: 0x5a5448 }));
  K.at(43.35, SW, 47.25, 0, () => { K.rod(WOOD, [0, 0, 0], [0, 1.95, 0], 0.025); K.cyl(0x4a4a44, 0, 0.05, 0, 0.2, 0.24, 0.1, { seg: 10 }); K.rod(WOOD, [-0.42, 1.9, -0.18], [0.42, 1.9, 0.18], 0.018); K.collide(0, 1, 0, 0.12, 1, 0.12); cage(K, -0.36, 1.42, -0.16, 1.25, 0xc98a34); cage(K, 0.36, 1.45, 0.16, 1.15, 0x5a7a4a); K.rod(0x9a9a90, [-0.36, 1.85, -0.16], [-0.36, 1.9, -0.16], 0.005, { seg: 3 }); K.rod(0x9a9a90, [0.36, 1.84, 0.16], [0.36, 1.9, 0.16], 0.005, { seg: 3 }); });
  K.at(40.8, SW, 46.5, 0, () => cage(K, 0, 0.02, 0, 1.4, 0x3a3430));
  K.at(43.72, SW, 46.2, 0, () => { K.cyl(IRON, 0, 1.55, 0, 0.035, 0.05, 3.1, { seg: 8 }); K.cyl(IRON, 0, 0.15, 0, 0.08, 0.12, 0.3, { seg: 8 }); K.collide(0, 1.5, 0, 0.08, 1.5, 0.08); K.cyl(0xffdca0, 0, 3.22, 0, 0.15, 0.1, 0.28, { m: 'glow', glow: 1.5, seg: 6 }); K.cyl(IRON, 0, 3.42, 0, 0.02, 0.2, 0.12, { seg: 6 }); K.light(-0.25, 3.15, 0.25, { color: 0xffc98a, i: 2.6, r: 7 }); K.halo(0, 3.22, 0, 1.1, 0xffc98a, 0.32); });
  // ---- sweets and balloons beside the way through
  K.at(36.95, SW, 50.8, -0.45, () => {
    for (const e of [-1, 1]) { K.ring(0x17191a, 0.3, 0.27, e * 0.37, 0.26, 0.022, { seg: 16 }); for (let k = 0; k < 6; k++) { const t = k * Math.PI / 3; K.rod(0xb08a44, [0.3, 0.27, e * 0.37], [0.3 + Math.cos(t) * 0.26, 0.27 + Math.sin(t) * 0.26, e * 0.37], 0.009, { seg: 3 }); } }
    K.box(0x3f7a74, 0, 0.58, 0, 1.15, 0.5, 0.66); K.box(0xd6c69a, 0, 0.58, -0.335, 1.0, 0.36, 0.01); K.box(0x2e5a56, 0, 0.85, 0, 1.22, 0.04, 0.72); K.rod(IRON, [-0.45, 0, 0.25], [-0.45, 0.34, 0.25], 0.02); K.rod(IRON, [-0.45, 0, -0.25], [-0.45, 0.34, -0.25], 0.02); K.collide(0, 0.55, 0, 0.6, 0.55, 0.36);
    for (let r = 0; r < 2; r++) for (let k = 0; k < 6; k++) { K.cyl(K.pick([0xd8923a, 0xc4583c, 0x6ab08a, 0xe4d6a0, 0xb87aa0]), -0.47 + k * 0.17, 0.96, -0.18 + r * 0.22, 0.065, 0.065, 0.15, { m: 'gloss', glow: 0.06 }); K.cyl(0x9a7a44, -0.47 + k * 0.17, 1.045, -0.18 + r * 0.22, 0.06, 0.06, 0.025); }
    for (const [x, z] of [[-0.55, -0.3], [0.55, -0.3], [-0.55, 0.3], [0.55, 0.3]]) K.rod(0xc9a35a, [x, 0.86, z], [x, 2.05, z], 0.014);
    K.cloth(0xc88a3c, (u, v) => [(u - 0.5) * 1.4, 2.06 + 0.26 * Math.sin(v * Math.PI), (v - 0.5) * 1.0], 8, 4, { stripe: 0xe0d6b8, glow: 0.05 }); K.bulb(0, 1.78, 0, { cord: 0.4, i: 0.95, r: 4.5 });
    for (let k = 0; k < 5; k++) { K.rod(0xd8d0b4, [0.62, 0.88, -0.2 + k * 0.1], [0.66, 1.18, -0.22 + k * 0.11], 0.005, { seg: 3 }); K.ball(K.pick([0xc4583c, 0xd8a23a]), 0.665, 1.2, -0.22 + k * 0.11, 0.035, 0.035, 0.035, { m: 'gloss' }); } // toffee haws
    const hues = [0xd8a03a, 0x4f9a9a, 0xc8674a, 0x86a860, 0xd9cba6, 0x9a7298, 0x5a86ae];
    for (let k = 0; k < 9; k++) { const a = k * 2.4, r = 0.13 + 0.03 * k, x = -0.75 + Math.cos(a) * r, y = 2.35 + (k % 4) * 0.17 + (k > 5 ? 0.12 : 0), z = 0.1 + Math.sin(a) * r; K.rod(0xcfc8b4, [-0.7, 1.0, 0.1], [x, y - 0.15, z], 0.003, { seg: 3 }); K.ball(hues[k % 7], x, y, z, 0.125, 0.15, 0.125, { m: 'gloss', glow: 0.12, seg: 10 }); K.cyl(hues[k % 7], x, y - 0.16, z, 0.01, 0.022, 0.03, { seg: 5 }); }
    K.who('serve', -0.15, 0.72, Math.PI, L(0xb9ae94, 0x3a3e40, { hat: 0xc9bb94 })); K.who('wave', 0.3, -1.0, 0.1, L(0xc09448, 0x44505a, { h: 0.66 })); K.who('stand', 0.8, -1.05, -0.35, L(0x70607a, 0x34363c));
  });
  // ---- erhu player on a stool against Wing Kee's east wall, hat on the ground, a few people listening
  K.at(27.35, SW, 48.2, Math.PI / 2, () => {
    stool(K, 0, 0, 0x5a4030); K.who('mend', 0, 0, 0, L(0x4a545a, 0x2c2e30, { hair: 0xbab6aa, prop: 'erhu' }));
    K.cyl(0x5a2a1a, 0.17, 0.56, 0.22, 0.05, 0.05, 0.11, { rx: Math.PI / 2, seg: 6, m: 'gloss' }); K.rod(0x4a2418, [0.17, 0.52, 0.24], [0.2, 1.32, 0.2], 0.011); K.rod(0xc9b98a, [-0.2, 0.66, 0.3], [0.42, 0.62, 0.3], 0.006, { seg: 3 }); for (const y of [1.2, 1.27]) K.rod(0x2a1410, [0.2, y, 0.2], [0.2, y + 0.01, 0.1], 0.009, { seg: 4 }); // erhu and bow
    K.lathe(0x3c3428, -0.25, 0.0, 0.95, [[0.19, 0.0], [0.11, 0.02], [0.1, 0.09], [0, 0.03]], { seg: 14 }); for (let k = 0; k < 6; k++) K.cyl(0xc0a050, -0.25 + K.jit(0.06), 0.05, 0.95 + K.jit(0.06), 0.014, 0.014, 0.006, { seg: 7, m: 'gloss' });
    K.box(0x2a2420, 0.75, 0.06, 0.25, 0.85, 0.11, 0.2); K.bulb(0.1, 2.05, 0.45, { cord: 0.8, i: 2.6, r: 6 });
    K.who('stand', -1.35, 1.55, Math.PI - 0.75, L(0x7c8a6c, 0x33373b)); K.who('stand', -0.95, 2.05, Math.PI - 0.45, L(0x8f5f58, 0x3a3438)); K.who('crouch', 1.0, 1.5, Math.PI + 0.55, L(0x5f8fa0, 0x3f434a, { h: 0.7 }));
  });
  bench(K, 43.35, 50.2, -Math.PI / 2, 1.8); K.who('sit_read', 43.35, 49.8, -Math.PI / 2, L(0x6e6654, 0x2f3338, { hat: 0x4a463c })); K.who('sit', 43.35, 50.7, -Math.PI / 2 - 0.2, L(0x84707c, 0x34383e));
  K.at(43.5, SW, 48.3, 0, () => { plant(K, 0, 0, 1.0); K.collide(0, 0.4, 0, 0.18, 0.4, 0.18); });
}

// Pigeons: they stand, peck and take a few steps, all as closed forms of t. One instanced mesh for bodies, one for heads.
export function createPigeons(THREE, rnd) {
  if (WALKING) return flockOnFoot(THREE, rnd);
  const flock = []; // two loose groups on the paving, off the way through
  for (const [cx, cz, r, n] of [[37.3, 47.6, 0.9, 7], [41.4, 48.0, 0.55, 4], [35.9, 46.9, 0.5, 3]]) for (let k = 0; k < n; k++) { const a = rnd() * 6.28, q = r * Math.sqrt(rnd()); flock.push({ x: cx + Math.cos(a) * q, z: cz + Math.sin(a) * q * 0.7, yaw: rnd() * 6.28, ph: rnd() * 20, tone: 0.75 + rnd() * 0.5 }); }
  const merge = (parts) => { const out = { p: [], n: [], c: [], i: [] }; for (const [g, col] of parts) { const b = out.p.length / 3, c = new THREE.Color(col); out.p.push(...g.attributes.position.array); out.n.push(...g.attributes.normal.array); for (let k = 0; k < g.attributes.position.count; k++) out.c.push(c.r, c.g, c.b); out.i.push(...[...g.index.array].map((q) => q + b)); } const g = new THREE.BufferGeometry(); for (const [k, a] of [['position', out.p], ['normal', out.n], ['color', out.c]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, 3)); g.setIndex(out.i); return g; };
  const ball = (x, y, z, a, b, c, s = 8) => new THREE.SphereGeometry(1, s, 6).scale(a, b, c).translate(x, y, z), leg = (x) => new THREE.CylinderGeometry(0.004, 0.004, 0.07, 3).translate(x, 0.035, 0);
  const body = merge([[ball(0, 0.125, 0, 0.058, 0.055, 0.105), 0x8b939c], [new THREE.BoxGeometry(0.075, 0.018, 0.12).rotateX(-0.25).translate(0, 0.115, -0.13), 0x4a525a], [ball(0.045, 0.13, -0.01, 0.025, 0.042, 0.085, 6), 0x747d88], [ball(-0.045, 0.13, -0.01, 0.025, 0.042, 0.085, 6), 0x747d88], [leg(0.022), 0xa8604a], [leg(-0.022), 0xa8604a]]);
  const head = merge([[ball(0, 0.03, 0.03, 0.03, 0.06, 0.03, 7), 0x4e7a6e], [ball(0, 0.085, 0.045, 0.027, 0.027, 0.03, 7), 0x6e7680], [new THREE.ConeGeometry(0.009, 0.035, 4).rotateX(Math.PI / 2).translate(0, 0.08, 0.088), 0x2c2a28]]); // pivot: the neck
  const mat = new THREE.MeshStandardMaterial({ name: 'tramstreet.pigeon', vertexColors: true, roughness: 0.7 });
  const B = new THREE.InstancedMesh(body, mat, flock.length), H = new THREE.InstancedMesh(head, mat, flock.length); B.name = 'tramstreet.pigeonBodies'; H.name = 'tramstreet.pigeonHeads'; B.frustumCulled = H.frustumCulled = false;
  const o = new THREE.Object3D(), h = new THREE.Object3D(), m = new THREE.Matrix4(), c = new THREE.Color(), smooth = (e) => e * e * (3 - 2 * e);
  flock.forEach((f, i) => { c.setScalar(f.tone); B.setColorAt(i, c); H.setColorAt(i, c); });
  const update = (t) => {
    flock.forEach((f, i) => {
      const s = (t + f.ph) / 5.5, k = Math.floor(s), u = s - k, step = (n) => { const a = Math.sin(n * 12.9898 + f.ph * 78.233) * 43758.5453; return a - Math.floor(a) - 0.5; };
      const w = smooth(Math.min(1, u / 0.25)), x = f.x + (step(k) + (step(k + 1) - step(k)) * w) * 0.5, z = f.z + (step(k + 71) + (step(k + 72) - step(k + 71)) * w) * 0.4;
      const yaw = f.yaw + (step(k + 33) + (step(k + 34) - step(k + 33)) * smooth(Math.min(1, u / 0.12))) * 2.4, walking = u < 0.25, peck = !walking && step(k + 5) > -0.25 ? Math.max(0, Math.sin((u - 0.25) * 25)) ** 2 : 0;
      o.position.set(x, SW, z); o.rotation.set(peck * 0.35, yaw, 0, 'YXZ'); o.updateMatrix(); B.setMatrixAt(i, o.matrix);
      h.position.set(0, 0.155 - peck * 0.05, 0.08 + (walking ? Math.sin(t * 16 + f.ph) * 0.012 : 0)); h.rotation.set(peck * 1.7, (1 - peck) * step(Math.floor((t + f.ph) * 1.3)) * 1.2, 0); h.updateMatrix(); H.setMatrixAt(i, m.multiplyMatrices(o.matrix, h.matrix));
    });
    B.instanceMatrix.needsUpdate = H.instanceMatrix.needsUpdate = true;
  };
  update(0); return { meshes: [B, H], update };
}

// On foot: the same flock at the same places, birds with a neck and folded wings (plants-walk.js). What each is at changes every few seconds:
// [pitch of the body, height of the hip, neck: forward, aside, turn of the head, length, legs shown]
const DOES = [[-0.28, 1, 0.1, 0, 0, 1, 1], [-0.05, 1, 0.45, 0, 0, 0.9, 1], [0.42, 0.9, 1.75, 0, 0, 1.12, 1], [-0.5, 1.03, 0.05, 0, 0.4, 1.12, 1], [-0.1, 0.96, -0.55, 0.5, 2.5, 0.92, 1], [0, 0.55, -0.1, 0, 0.2, 0.62, 0]]; // stands, walks, pecks, looks up, preens, squats
function flockOnFoot(THREE, rnd) {
  const flock = [], c = new THREE.Color(), COATS = [[1, 1, 1], [0.6, 0.6, 0.64], [1.25, 1.22, 1.18], [1.15, 0.78, 0.6], [0.85, 0.88, 0.95], [2.0, 1.95, 1.85]];
  for (const [cx, cz, r, n] of [[37.3, 47.6, 0.9, 7], [41.4, 48.0, 0.55, 4], [35.9, 46.9, 0.5, 3]]) for (let k = 0; k < n; k++) { const a = rnd() * 6.28, q = r * Math.sqrt(rnd()); flock.push({ x: cx + Math.cos(a) * q, z: cz + Math.sin(a) * q * 0.7, yaw: rnd() * 6.28, ph: rnd() * 20, size: 0.9 + rnd() * 0.18 }); }
  const shapes = pigeon(THREE), mat = new THREE.MeshStandardMaterial({ name: 'tramstreet.pigeon', vertexColors: true, roughness: 0.55 });
  const meshes = ['body', 'head', 'legs'].map((k) => { const m = new THREE.InstancedMesh(shapes[k], mat, flock.length); m.name = `tramstreet.pigeon.${k}`; m.frustumCulled = false; return m; }), [B, H, L] = meshes;
  flock.forEach((f, i) => { c.setRGB(...COATS[[0, 4, 1, 0, 3, 4, 0, 2, 0, 1, 5, 4, 0, 2][i % 14]]); for (const m of meshes) m.setColorAt(i, m === L ? c.setRGB(1, 1, 1) : c); });
  const o = new THREE.Object3D(), b = new THREE.Object3D(), h = new THREE.Object3D(), m = new THREE.Matrix4(), smooth = (e) => e * e * (3 - 2 * e), P = new Float64Array(7);
  o.rotation.order = 'YXZ'; h.rotation.order = 'YXZ';
  const update = (t) => {
    flock.forEach((f, i) => {
      const s = (t + f.ph) / 5.5, k = Math.floor(s), u = s - k, step = (n) => { const a = Math.sin(n * 12.9898 + f.ph * 78.233) * 43758.5453; return a - Math.floor(a) - 0.5; };
      const does = (n) => [0, 2, 2, 3, 4, 5, 0, 2][Math.floor((step(n + 5) + 0.5) * 8)], w = smooth(Math.min(1, u / 0.25)), x = f.x + (step(k) + (step(k + 1) - step(k)) * w) * 0.5, z = f.z + (step(k + 71) + (step(k + 72) - step(k + 71)) * w) * 0.4;
      const yaw = f.yaw + (step(k + 33) + (step(k + 34) - step(k + 33)) * smooth(Math.min(1, u / 0.12))) * 2.4, next = does(k), peck = next === 2 && u > 0.36 && u < 0.9 ? 0.55 + 0.45 * Math.sin(t * 9 + f.ph) : 1;
      const go = smooth(Math.min(1, u / 0.06)), rest = smooth(Math.min(1, Math.max(0, (u - 0.24) / 0.1))); for (let q = 0; q < 7; q++) { const from = DOES[does(k - 1)][q], v = from + (DOES[1][q] - from) * go; P[q] = v + (DOES[next][q] - v) * rest; }
      const glance = next === 0 || next === 3 ? step(Math.floor((t + f.ph) * 1.3)) * 1.4 * rest : 0, bob = Math.sin(t * 16 + f.ph) * 0.012 * go * (1 - rest);
      o.position.set(x, SW, z); o.rotation.set(0, yaw, 0); o.scale.setScalar(f.size); o.updateMatrix();
      b.position.set(HIP[0], HIP[1] * P[1], HIP[2]); b.rotation.set(P[0], 0, 0); b.updateMatrix(); B.setMatrixAt(i, m.multiplyMatrices(o.matrix, b.matrix));
      h.position.set(NECK[0], NECK[1], NECK[2] + bob); h.rotation.set(P[2] * peck - P[0] * 0.6, P[4] + glance, P[3]); h.scale.set(1, P[5], 1); h.updateMatrix(); H.setMatrixAt(i, m.multiply(h.matrix));
      h.position.set(0, 0, 0); h.rotation.set(0, 0, 0); h.scale.set(1, Math.max(0.01, P[6]), 1); h.updateMatrix(); L.setMatrixAt(i, m.multiplyMatrices(o.matrix, h.matrix));
    });
    for (const q of meshes) q.instanceMatrix.needsUpdate = true;
  };
  update(0); return { meshes, update };
}
