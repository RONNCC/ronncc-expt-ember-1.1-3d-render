// The plaza's banyan, for walkers only (crossing.js keeps its plain tree for the shots): a bundle of strands grown together,
// roots over the planter, aerial roots down from the limbs, and a crown of single leaves lit from below by the bulbs hung in it.
import { plant } from './place-tramstreet-market.js';
import { COAT } from './place-coats.js';

const TAU = Math.PI * 2;

// One tapering, slightly knotted strand along a smooth curve. r(t) is its radius.
function strand(THREE, pts, r, seg = 6, steps = 10, knot = 0.12, ph = 0) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), fr = curve.computeFrenetFrames(steps), pos = [], nor = [], uv = [], idx = [], L = curve.getLength(), G = Math.max(0.05, r(0.5));
  for (let j = 0; j <= steps; j++) {
    const t = j / steps, c = curve.getPoint(t), n = fr.normals[j], b = fr.binormals[j];
    for (let i = 0; i <= seg; i++) {
      const a = i / seg * TAU, k = r(t) * (1 + (seg > 6 ? (i % 2 ? 0.13 : -0.13) : 0) + knot * Math.sin(a * 3 + ph + t * 5) + knot * 0.6 * Math.sin(t * 17 + ph));
      const nx = n.x * Math.cos(a) + b.x * Math.sin(a), ny = n.y * Math.cos(a) + b.y * Math.sin(a), nz = n.z * Math.cos(a) + b.z * Math.sin(a);
      pos.push(c.x + nx * k, c.y + ny * k, c.z + nz * k); nor.push(nx, ny, nz); uv.push(i / seg * G + ph * 0.13, t * L);
    }
  }
  for (let j = 0; j < steps; j++) for (let i = 0; i < seg; i++) { const w = seg + 1, a = j * w + i, d = a + 1; idx.push(a, d, a + w, d, d + w, a + w); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return g;
}

// The bed the tree stands in, x 40..44, z 42..46: weathered brick in bond on a stone foot, a rounded coping worn by those who sit on it,
// moss where the water stands, and a plank on iron brackets along the side towards the plaza.
function bed(K) {
  const { THREE, rnd } = K, SW = 0.15, H = 0.5, n = 13, rows = 5, y0 = SW + 0.1, th = (H - 0.17) / rows, t = new THREE.Color();
  const BR = [0x6e4638, 0x7a5040, 0x5e3f36, 0x745848, 0x664a3e];
  for (const [x, z, ry, len] of [[40, 44, -Math.PI / 2, 4], [42, 46, 0, 4], [42, 42, Math.PI, 4], [44, 44, Math.PI / 2, 4]]) K.at(x, 0, z, ry, () => { // +z looks out
    const far = ry > 0 && ry < 3; K.box(0x3a3832, 0, SW + 0.2, -0.13, len - 0.02, 0.42, 0.2, { vary: 0, coat: COAT.plaster }); if (far) return; // against the house
    K.box((i, a, b) => t.setHex(0x6a6a60).multiplyScalar(b > 0 ? 1 : 0.55), 0, SW + 0.045, -0.06, len + 0.06, 0.09, 0.2, { coat: COAT.plaster });
    for (let j = 0; j < rows; j++) for (let i = 0; i < n + (j % 2); i++) { const w = len / n, a = Math.max(-len / 2, -len / 2 + (i - (j % 2) / 2) * w), b = Math.min(len / 2, -len / 2 + (i + 1 - (j % 2) / 2) * w), damp = 0.55 + 0.45 * j / rows, moss = Math.max(0, 0.5 + 0.5 * Math.sin((a + x) * 2.7 + z) - j * 0.16) * 0.55; t.setHex(K.pick(BR)).multiplyScalar(damp * (0.8 + 0.4 * rnd())).lerp(new THREE.Color(0x3c4c28), moss);
      const c = t.getHex(); K.box(c, (a + b) / 2, y0 + (j + 0.5) * th, -0.022 + rnd() * 0.008, b - a - 0.012, th - 0.011, 0.04, { fine: 0, vary: 0, coat: COAT.plaster }); }
    const m = 5; for (let i = 0; i < m; i++) { const w = (len + 0.12) / m, c = -(len + 0.12) / 2 + (i + 0.5) * w, k = 0.9 + 0.2 * rnd(), prof = [[0.05, 0], [0.065, 0.03], [0.06, 0.065], [0.035, 0.09], [-0.01, 0.1], [-0.2, 0.1], [-0.25, 0.085], [-0.27, 0.05], [-0.27, 0]]; // coping stones, round at the lip
      const g = new THREE.BufferGeometry(), pos = [], idx = [], col = [], S = 6; for (let q = 0; q <= S; q++) prof.forEach(([d, h]) => { const u = c - w / 2 + 0.006 + (w - 0.012) * q / S, wet = 0.5 + 0.5 * Math.sin((u + x * 1.7 + z) * 3.1), gr = Math.max(0, Math.sin((u + z) * 1.9 + x) - 0.25) * (h > 0.08 && d > -0.15 ? 0.3 : 0.75); pos.push(u, SW + H - 0.09 + h, d); t.setHex(0x7d7b70).multiplyScalar(k * (h < 0.03 ? 0.5 : 0.75 + 0.3 * wet)).lerp(new THREE.Color(0x46582c), gr); col.push(t.r, t.g, t.b); });
      const P = prof.length; for (let q = 0; q < S; q++) for (let p = 0; p < P - 1; p++) { const a = q * P + p, b = a + 1; idx.push(a, a + P, b, b, a + P, b + P); }
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); K.mesh(g, null, { m: 'gloss', coat: COAT.plaster }); }
    for (let k = 0; k < 16; k++) { const u = (rnd() - 0.5) * (len - 0.2); K.ball(k % 3 ? 0x40542a : 0x55682e, u, k % 2 ? SW + 0.092 : SW + H - 0.075, k % 2 ? 0.03 : 0.045, 0.05 + 0.07 * rnd(), 0.012 + 0.012 * rnd(), 0.025, { coat: 0, seg: 6 }); } // cushions of moss on the foot and under the lip
  });
  K.at(39.76, SW, 45.15, -Math.PI / 2, () => { // plank, two boards with a gap, smooth from sitting
    for (const d of [-0.09, 0.09]) K.box(0x6e5234, 0, 0.44, d, 1.5, 0.045, 0.165, { coat: COAT.planks }); for (const e of [-0.55, 0.55]) { K.box(0x2a3230, e, 0.405, 0, 0.05, 0.03, 0.4, { fine: 0 }); K.rod(0x2a3230, [e, 0.4, 0.16], [e, 0.12, -0.2], 0.014); } K.collide(0, 0.23, 0, 0.75, 0.23, 0.18);
  });
}

export function buildBanyan(K) {
  const { THREE, rnd } = K, X = 41.7, Z = 44.1, Y = 0.64, EAST = 42.95; // the house front stands at x 44, its balconies reach 1 m out
  K.region('banyan'); K.apart(() => bed(K));
  const bark = (moss, seg = 0) => (i, x, y, z) => { const v = (seg ? (i % (seg + 1) % 2 ? 1.12 : 0.55) + 0.3 * Math.sin((i % (seg + 1) % seg) * 5.1 + y * 1.7) : 1) * (0.85 + 0.3 * Math.sin(x * 23 + z * 19 + y * 3) * Math.sin(y * 11 + x * 9)), m = moss * Math.max(0, 1 - (y - Y) / 1.6); return tint.setRGB((0.108 * (1 - m) + 0.04 * m) * v, (0.098 * (1 - m) + 0.06 * m) * v, (0.086 * (1 - m) + 0.035 * m) * v); };
  const tint = new THREE.Color(), B = { vary: 0.12, glow: 0.02, coat: COAT.bark, shape: 'strand' };
  const top = [X - 0.35, 3.1, Z + 0.15];
  // trunk: strands wound round each other, each running out into a root on the soil
  for (let k = 0; k < 11; k++) {
    const a = k / 11 * TAU + 0.3 * rnd(), out = 1.05 + rnd() * 0.5, tw = a + 0.9;
    const at = (q, r, y) => [Math.min(43.6, X + Math.cos(q) * r + (y - Y) * -0.12), y, Z + Math.sin(q) * r + (y - Y) * 0.05];
    K.mesh(strand(THREE, [at(a - 0.25, out, Y - 0.04), at(a - 0.1, out * 0.6, Y + 0.12), at(a, 0.4, Y + 0.6), at(a + 0.35, 0.27, 1.9), at(tw, 0.25, 2.7), [top[0] + Math.cos(tw) * 0.3, top[1] + 0.25, top[2] + Math.sin(tw) * 0.3]], (t) => 0.07 + 0.14 * Math.min(1, t * 3) * (1 - 0.5 * Math.max(0, t * 4 - 3)), 10, 14, 0.16, k), bark(0.8, 10), B);
  }
  K.cyl(0x1c1814, X - 0.12, 1.9, Z + 0.05, 0.2, 0.36, 2.6, { seg: 8 });
  K.box((i, x, y, z) => (Math.sin(x * 31 + z * 17) > 0 ? 0x3c2c1c : 0x2c2618), X + 0.3, Y + 0.012, 44, 3.56, 0.02, 3.56); // soil, ferns along the rim
  for (const [x, z, h] of [[40.6, 45.55, 0.42], [41.9, 45.65, 0.5], [43.1, 45.5, 0.45], [43.4, 42.8, 0.4], [40.7, 42.4, 0.36]]) K.at(x + 0.25, Y - 0.2, z, x, () => plant(K, 0, 0, h));
  // limbs, forking once; the crown hangs on their ends
  const limbs = [[-4.6, 6.1, 1.2], [-3.4, 6.8, -2.0], [-1.6, 6.3, 4.3], [-0.6, 7.6, 1.2], [0.6, 6.7, 2.9], [0.4, 7.2, -1.9], [-2.4, 7.9, 0.1], [-3.7, 6.0, 3.2]], tips = [];
  limbs.forEach(([dx, y, dz], k) => {
    const e = [Math.min(EAST - 0.5, X + dx), y, Z + dz], m = [(top[0] + e[0]) / 2 + 0.2 * (rnd() - 0.5), 3.1 + (y - 3.1) * 0.62, (top[2] + e[2]) / 2 + 0.4 * (rnd() - 0.5)], s = [top[0] + (e[0] - top[0]) * 0.02 + 0.1, 1.7, top[2] + (e[2] - top[2]) * 0.02];
    K.mesh(strand(THREE, [s, [s[0] + (m[0] - s[0]) * 0.16, 2.9, s[2] + (m[2] - s[2]) * 0.16], [s[0] + (m[0] - s[0]) * 0.45, 3.85, s[2] + (m[2] - s[2]) * 0.45], m, e], (t) => (0.19 * (1 - t) + 0.045) * Math.min(1, 0.3 + t * 4), 8, 14, 0.12, k), bark(0, 8), B); tips.push([e, 1]);
    for (const q of [-1, 1]) { const f = [Math.min(EAST - 0.4, m[0] + dx * 0.3 - q * dz * 0.28), y + 0.5 * rnd() - 0.5, m[2] + dz * 0.3 + q * dx * 0.28]; K.mesh(strand(THREE, [m, [(m[0] + f[0]) / 2, (m[1] + f[1]) / 2 + 0.2, (m[2] + f[2]) / 2], f], (t) => 0.085 * (1 - t) + 0.02, 5, 6, 0.1, k), bark(0), B); tips.push([f, 0.8]); }
    // aerial roots: beards of thin ones from every limb, never lower than head height outside the planter
    for (let j = 0; j < 14; j++) {
      const t = 0.3 + rnd() * 0.6, x = m[0] + (e[0] - m[0]) * (t - 0.3) * 1.3 + (rnd() - 0.5) * 0.3, z = m[2] + (e[2] - m[2]) * (t - 0.3) * 1.3 + (rnd() - 0.5) * 0.3, y1 = m[1] + (e[1] - m[1]) * (t - 0.3) * 1.3, y0 = Math.max(2.6 + rnd() * 1.2, y1 - 0.9 - rnd() * 2.4), thin = 0.0035 + 0.007 * rnd() * rnd(), wv = (rnd() - 0.5) * 0.16;
      K.mesh(strand(THREE, [[x, y1, z], [x + wv, y1 * 0.6 + y0 * 0.4, z + 0.03], [x - wv * 0.4, y1 * 0.3 + y0 * 0.7, z - wv * 0.3], [x + 0.08 * (rnd() - 0.5), y0, z]], (t) => thin * (1.2 - 0.8 * t), 3, 4, 0, j), 0x2e2820, { vary: 0.3, coat: 0 });
    }
  });
  for (const [x, z, r] of [[40.5, 45.1, 0.07], [40.75, 43.0, 0.055], [42.3, 45.45, 0.06], [40.35, 44.55, 0.035], [41.2, 45.6, 0.04], [42.6, 42.9, 0.045]]) // some have reached the soil and become posts
    K.mesh(strand(THREE, [[x + (X - x) * 0.45, 5.7, z + (Z - z) * 0.45], [x + (X - x) * 0.1, 4.2, z + (Z - z) * 0.1], [x + 0.03, 2.9, z + 0.05], [x, 1.5, z], [x + 0.02, Y - 0.05, z + 0.02]], (t) => r * 0.8 * (1 + 1.1 * Math.max(0, t - 0.8) * 5), 7, 12, 0.24, x), bark(0.5), B); // each of several grown together
  for (let k = 0; k < 26; k++) { const [x, z] = [[40.5, 45.1], [40.75, 43.0], [42.3, 45.45], [40.35, 44.55], [41.2, 45.6], [42.6, 42.9]][k % 6], a = rnd() * TAU, q = 0.05 + rnd() * 0.09, h = 3 + rnd() * 1.6; K.mesh(strand(THREE, [[x + Math.cos(a) * q * 2, h, z + Math.sin(a) * q * 2], [x + Math.cos(a + 1) * q, h * 0.6, z + Math.sin(a + 1) * q], [x + Math.cos(a + 2) * q * 0.8, 0.3 * h, z + Math.sin(a + 2) * q * 0.8], [x + Math.cos(a) * q * 1.6, k % 3 ? Y : 1.3 + rnd(), z + Math.sin(a) * q * 1.6]], (t) => 0.005 + 0.006 * (1 - t), 3, 6, 0.2, k), 0x2e2820, { vary: 0.3, coat: 0 }); }

  // bulbs strung under the limbs, and a lamp in the planter that throws light up into the crown
  for (const [x, y, z] of [[39.3, 3.75, 46.2], [37.7, 3.9, 44.6], [41.2, 3.7, 47.3]]) K.bulb(x, y, z, { i: 1.5, r: 6, cord: 1.6, halo: 0.8 });
  for (const [x, z] of [[40.35, 42.5], [40.4, 45.55]]) { K.cyl(0x2a3230, x, Y + 0.1, z, 0.09, 0.11, 0.22, { seg: 10, base: true }); K.cyl(0xffe0a8, x, Y + 0.215, z, 0.075, 0.075, 0.012, { m: 'glow', glow: 1.6, seg: 10 }); K.light(x + 0.1, Y + 0.6, z, { color: 0xffdcae, i: 0.95, r: 8.5 }); K.halo(x, Y + 0.25, z, 0.35, 0xffd498, 0.3, 0); }
  // offerings at the foot: a small red shrine with an oil lamp and three sticks of incense
  K.at(40.28, Y, 44.05, -Math.PI / 2, () => {
    K.box(0x7a2018, 0, 0.2, 0, 0.4, 0.4, 0.26); K.box(0x120a08, 0, 0.19, 0.125, 0.28, 0.28, 0.02); K.box(0x8a2a1c, 0, 0.43, 0.02, 0.52, 0.05, 0.36); K.box(0xb88a3a, 0, 0.46, 0.02, 0.3, 0.03, 0.3);
    K.ball(0xffb050, 0, 0.12, 0.15, 0.025, 0.035, 0.025, { m: 'glow', glow: 2.5 }); K.light(0, 0.16, 0.35, { color: 0xff9040, i: 0.12, r: 1.4 }); K.cyl(0xa07a3a, 0, 0.03, 0.27, 0.06, 0.045, 0.07);
    for (const k of [-1, 0, 1]) { K.rod(0x8a4a2a, [k * 0.02, 0.05, 0.27], [k * 0.04, 0.24, 0.27], 0.003, { seg: 3 }); K.ball(0xff5a28, k * 0.04, 0.245, 0.27, 0.006, 0.006, 0.006, { m: 'glow', glow: 3, seg: 4 }); }
    K.steam(0, 0.25, 0.27, 3, 0.12, 0.7, 0.04);
  });
  return leaves(K, tips, EAST);
}

// The crown: cards of leaf clusters (cut out of one picture made here) in layers round every tip, dark inside, lit from below
// by the bulbs and the planter's lamps, and let through where a lamp is behind them.
function cluster(THREE) {
  if (typeof document === 'undefined') return null;
  const S = 256, cv = document.createElement('canvas'); cv.width = cv.height = S; const c = cv.getContext('2d'); let q = 77; const r = () => (q = (q * 16807) % 2147483647) / 2147483647;
  c.fillStyle = 'rgba(70,92,50,0.004)'; c.fillRect(0, 0, S, S);
  const leaf = (x, y, a, l, k) => { c.save(); c.translate(x, y); c.rotate(a); const w = l * 0.27, g = c.createLinearGradient(0, -w, 0, w), v = (e) => `rgb(${Math.round(118 * k * e)},${Math.round(142 * k * e)},${Math.round(74 * k * e)})`; g.addColorStop(0, v(1.12)); g.addColorStop(0.49, v(0.92)); g.addColorStop(0.51, v(0.66)); g.addColorStop(1, v(0.8)); c.fillStyle = g;
    c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(l * 0.22, -w * 1.25, l * 0.66, -w * 1.1, l, 0); c.bezierCurveTo(l * 0.66, w * 1.1, l * 0.22, w * 1.25, 0, 0); c.fill(); c.strokeStyle = `rgba(190,205,130,${0.35 * k})`; c.lineWidth = 0.9; c.beginPath(); c.moveTo(0, 0); c.lineTo(l * 0.95, 0); c.stroke(); c.restore(); };
  for (let layer = 0; layer < 3; layer++) for (let t = 0; t < 7; t++) { // twigs out from the middle, leaves in two rows along each, the last layer brightest
    const a = (t + 0.4 * layer + 0.5 * r()) / 7 * TAU, L = 92 + 26 * r() - layer * 14, bend = (r() - 0.5) * 0.7, k = 0.42 + 0.27 * layer; c.strokeStyle = `rgb(${50 * k},${44 * k},${30 * k})`; c.lineWidth = 2; c.beginPath(); c.moveTo(S / 2, S / 2); let x = S / 2, y = S / 2, d = a; const P = [];
    for (let j = 1; j <= 8; j++) { d += bend / 8; x += Math.cos(d) * L / 8; y += Math.sin(d) * L / 8; c.lineTo(x, y); P.push([x, y, d]); } c.stroke();
    P.forEach(([u, v, e], j) => { for (const s of [-1, 1]) if (j > 0 || layer) leaf(u, v, e + s * (0.75 + 0.35 * r()), 19 + 8 * r(), k * (0.8 + 0.35 * r())); if (j === 7) leaf(u, v, e, 24, k * 1.1); });
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function leaves(K, tips, EAST) {
  const { THREE, rnd } = K, pos = [], nor = [], uv = [], col = [], bake = [], idx = [], v = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), n = new THREE.Vector3(), g = new THREE.Color();
  let turn = 0; const card = (x, y, z, size, depth) => { // turn: how old and how dry the leaves of this bough are // depth 0 inside .. 1 at the skin
    a.set(rnd() - 0.5, (rnd() - 0.5) * 0.7, rnd() - 0.5).normalize(); n.copy(v).addScaledVector(a, 0.75).normalize(); b.crossVectors(n, a).normalize(); a.crossVectors(b, n).normalize();
    const o = pos.length / 3, e = 0.42 + 0.95 * rnd() ** 1.4, k = 0.12 + 0.88 * depth ** 3; g.setHSL(0.20 + 0.09 * turn + 0.07 * rnd(), 0.30 + 0.16 * turn, 0.5).multiplyScalar(e * k * 1.5);
    for (const [p, q] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const X = x + (a.x * p + b.x * q) * size, U = y + (a.y * p + b.y * q) * size - 0.06 * Math.abs(p), W = z + (a.z * p + b.z * q) * size; pos.push(Math.min(X, EAST), U, W);
      nor.push(v.x * 0.8 + n.x * 0.3, v.y * 0.8 + n.y * 0.3, v.z * 0.8 + n.z * 0.3); uv.push((p + 1) / 2, (q + 1) / 2); col.push(g.r, g.g, g.b);
      const A = K.irradiance(X, U, W, v.x, v.y - 0.25, v.z, 0.5), D = K.irradiance(X, U, W, null, 0, 0); bake.push(...A.map((c, i) => (c * 1.0 + D[i] * 0.35) * 1.2 + 0.012)); // lit side, and light through the leaf
    }
    idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  };
  for (const [[x, y, z], s] of tips) {
    turn = rnd();
    const R = [1.5 * s, 0.95 * s, 1.5 * s], lump = Array.from({ length: 7 }, () => [rnd() * 6.3, rnd() - 0.4]);
    for (const [count, r0, r1, size] of [[46, 0.3, 0.62, 0.3], [120, 0.72, 1.08, 0.23]]) for (let k = 0; k < count * s; k++) {
      v.set(rnd() - 0.5, rnd() - 0.55, rnd() - 0.5).normalize(); const c = lump[k % 7], w = 0.3; v.set(v.x * (1 - w) + Math.cos(c[0]) * w, v.y * (1 - w) + c[1] * w, v.z * (1 - w) + Math.sin(c[0]) * w).normalize(); // gathered in lumps, sky between them
      const d = r0 + (r1 - r0) * rnd(), px = x + v.x * R[0] * d, py = y + 0.15 + v.y * R[1] * d, pz = z + v.z * R[2] * d; if (px > EAST - 0.1) continue; card(px, py, pz, size * (0.8 + 0.5 * rnd()), Math.min(1, d));
    }
  }
  const geo = new THREE.BufferGeometry(); for (const [k, q, m] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3], ['bake', bake, 3]]) geo.setAttribute(k, new THREE.Float32BufferAttribute(q, m)); geo.setIndex(idx);
  const map = cluster(THREE), mat = new THREE.MeshStandardMaterial({ name: 'tramstreet.leaves', vertexColors: true, roughness: 0.55, metalness: 0, map, alphaTest: map ? 0.45 : 0, side: THREE.DoubleSide });
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 bake;\nvarying vec3 vBake;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBake = bake;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vBake;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vBake;');
  };
  mat.customProgramCacheKey = () => 'banyan-leaves'; const mesh = new THREE.Mesh(geo, mat); mesh.name = 'tramstreet.leaves'; mesh.matrixAutoUpdate = false; mesh.userData.passThrough = true; return mesh;
}
