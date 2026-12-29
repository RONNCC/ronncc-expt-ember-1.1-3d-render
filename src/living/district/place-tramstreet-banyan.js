// The plaza's banyan, for walkers only (crossing.js keeps its plain tree for the shots): a bundle of strands grown together,
// roots over the planter, aerial roots down from the limbs, and a crown of single leaves lit from below by the bulbs hung in it.
import { COAT } from './place-coats.js';
import { plantShape, sprays, SPRAY, CUT, BARK_UV } from './plants-walk.js';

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
const LIP = [[0.05, 0], [0.065, 0.03], [0.06, 0.065], [0.035, 0.09], [-0.01, 0.1], [-0.2, 0.1], [-0.25, 0.085], [-0.27, 0.05], [-0.27, 0]]; // out, up
function bed(K) {
  const { THREE, rnd } = K, SW = 0.15, H = 0.5, n = 13, rows = 5, y0 = SW + 0.1, th = (H - 0.17) / rows, t = new THREE.Color();
  const BR = [0x6e4638, 0x7a5040, 0x5e3f36, 0x745848, 0x664a3e];
  for (const [x, z, ry, len] of [[40, 44, -Math.PI / 2, 4], [42, 46, 0, 4], [42, 42, Math.PI, 4], [44, 44, Math.PI / 2, 4]]) K.at(x, 0, z, ry, () => { // +z looks out
    const far = ry > 0 && ry < 3; K.box(0x3a3832, 0, SW + 0.2, -0.13, len - 0.02, 0.42, 0.2, { vary: 0, coat: COAT.plaster }); if (far) return; // against the house
    K.box((i, a, b) => t.setHex(0x54544c).multiplyScalar(b > 0 ? 1 : 0.6), 0, SW + 0.045, -0.06, len + 0.06, 0.09, 0.2, { coat: COAT.stone });
    for (let j = 0; j < rows; j++) for (let i = 0; i < n + (j % 2); i++) { const w = len / n, a = Math.max(-len / 2, -len / 2 + (i - (j % 2) / 2) * w), b = Math.min(len / 2, -len / 2 + (i + 1 - (j % 2) / 2) * w), damp = 0.55 + 0.45 * j / rows, moss = Math.max(0, 0.5 + 0.5 * Math.sin((a + x) * 2.7 + z) - j * 0.16) * 0.55; t.setHex(K.pick(BR)).multiplyScalar(damp * (0.8 + 0.4 * rnd())).lerp(new THREE.Color(0x3c4c28), moss);
      const c = t.getHex(); K.box(c, (a + b) / 2, y0 + (j + 0.5) * th, -0.022 + rnd() * 0.008, b - a - 0.012, th - 0.011, 0.04, { fine: 0, vary: 0, coat: COAT.plaster }); }
    // coping stones, round at the lip; the long run goes through at the corner and the others stop against it
    const lo = -len / 2 - 0.06 + (ry === 0 ? 0.335 : 0), hi = len / 2 + 0.06 - (ry > 3 ? 0.335 : 0), m = 5, w = (hi - lo) / m, G = [0]; for (let p = 1; p < LIP.length; p++) G.push(G[p - 1] + Math.hypot(LIP[p][0] - LIP[p - 1][0], LIP[p][1] - LIP[p - 1][1]));
    for (let i = 0; i < m; i++) { const c = lo + (i + 0.5) * w, k = 0.9 + 0.2 * rnd(), tip = 0.004 * (rnd() - 0.5), pos = [], idx = [], col = [], uv = [], S = 8, P = LIP.length;
      const put = (u, d, h, g) => { const hollow = 0.006 * Math.sin((u + x) * 2.3 + z) * (h > 0.08 ? 1 : 0), damp = 0.5 + 0.5 * Math.sin((u + x * 1.7 + z) * 3.1), gr = Math.max(0, Math.sin((u + z) * 1.9 + x) - 0.25) * (h > 0.08 && d > -0.15 ? 0.25 : 0.7); pos.push(u, SW + H - 0.09 + h + tip + hollow, d); uv.push(g / TAU, u + 5 + i * 0.37); t.setHex(0x6a675c).multiplyScalar(k * (h < 0.03 ? 0.4 : 0.6 + 0.4 * damp)).lerp(new THREE.Color(0x46582c), gr); col.push(t.r, t.g, t.b); };
      for (let q = 0; q <= S; q++) { const e = q === 0 || q === S ? 0.006 : 0; LIP.forEach(([d, h], p) => put(c - w / 2 + 0.003 + (w - 0.006) * q / S, d - (d > 0 ? e : -e * (d < -0.2)), h - (h > 0.05 ? e : 0), G[p])); }
      for (let q = 0; q < S; q++) for (let p = 0; p < P - 1; p++) { const a = q * P + p, b = a + 1; idx.push(a, a + P, b, b, a + P, b + P); }
      for (const e of [0, 1]) { const o = pos.length / 3; LIP.forEach(([d, h]) => put(c + (e - 0.5) * (w - 0.006), d, h - (h > 0.05 ? 0.006 : 0), d + 0.3)); for (let p = 1; p < P - 1; p++) idx.push(...(e ? [o, o + p + 1, o + p] : [o, o + p, o + p + 1])); } // the ends, seen in the joints and at the corner
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); K.mesh(g, null, { coat: COAT.stone, shape: 'strand' }); }
    for (let k = 0; k < 16; k++) { const u = (rnd() - 0.5) * (len - 0.2); K.ball(k % 3 ? 0x40542a : 0x55682e, u, k % 2 ? SW + 0.092 : SW + H - 0.075, k % 2 ? 0.03 : 0.045, 0.05 + 0.07 * rnd(), 0.012 + 0.012 * rnd(), 0.025, { coat: 0, seg: 6 }); } // cushions of moss on the foot and under the lip
  });
  K.at(39.76, SW, 45.15, -Math.PI / 2, () => { // plank, two boards with a gap, smooth from sitting
    for (const d of [-0.09, 0.09]) K.box(0x6e5234, 0, 0.44, d, 1.5, 0.045, 0.165, { coat: COAT.planks }); for (const e of [-0.55, 0.55]) { K.box(0x2a3230, e, 0.405, 0, 0.05, 0.03, 0.4, { fine: 0 }); K.rod(0x2a3230, [e, 0.4, 0.16], [e, 0.12, -0.2], 0.014); } K.collide(0, 0.23, 0, 0.75, 0.23, 0.18);
  });
}

// Leaves the tree has dropped: on the soil, a few on the rim and on the paving round it. Each folded along its rib, yellow, brown or still green.
function fallen(K, cx, Y, soil) {
  const { THREE, rnd } = K, pos = [], col = [], idx = [], c = new THREE.Color(), HUE = [0x6a5a20, 0x7a6a28, 0x4a3418, 0x38280f, 0x4c5a22, 0x5a3a18];
  for (let k = 0; k < 230; k++) {
    let x, y, z; if (k < 130) { x = (rnd() - 0.5) * 3.4; z = (rnd() - 0.5) * 3.4; y = Y + 0.002 + 0.07 * soil(x, z) + 0.004; x += cx; z += 44; }
    else if (k < 150) { x = 39.95 + 0.2 * rnd(); z = 42.1 + 3.8 * rnd(); y = 0.668; } else { const a = Math.PI * (0.45 + 1.0 * rnd()), r = 2.9 + 2.6 * rnd() * rnd(); x = 42 + Math.cos(a) * r; z = 44 + Math.sin(a) * r; y = 0.156; if (x > 39.8 && x < 44.2 && z > 41.8 && z < 46.2) continue; }
    const a = rnd() * TAU, L = 0.032 + 0.03 * rnd(), w = L * (0.42 + 0.12 * rnd()), lift = 0.004 + 0.012 * rnd() * rnd(), dx = Math.cos(a), dz = Math.sin(a), o = pos.length / 3, s = 0.7 + 0.6 * rnd(); c.setHex(K.pick(HUE)).multiplyScalar(s);
    for (const [u, v, h] of [[-1, 0, 0], [-0.25, 1, lift], [-0.25, -1, lift * 0.7], [1, 0, 0.003], [-0.15, 0, 0.001]]) { pos.push(x + dx * u * L - dz * v * w, y + h, z + dz * u * L + dx * v * w); const d = v ? 1 : 0.7; col.push(c.r * d, c.g * d, c.b * d); }
    idx.push(o, o + 1, o + 4, o + 1, o + 3, o + 4, o, o + 4, o + 2, o + 4, o + 3, o + 2);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); K.mesh(g, null, { m: 'gloss', coat: 0 });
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
  { // soil: trodden and heaped, dark where the rain stands; ferns along the rim
    const g = new THREE.PlaneGeometry(3.56, 3.56, 16, 16).rotateX(-Math.PI / 2), p = g.attributes.position, col = [], c = new THREE.Color(), n = (x, z) => 0.5 + 0.2 * Math.sin(x * 3.1 + 1.3 * Math.sin(z * 2.3)) + 0.18 * Math.sin(z * 5.3 + x * 2.1) + 0.12 * Math.sin(x * 9.7 - z * 7.9);
    for (let i = 0; i < p.count; i++) { const h = n(p.getX(i), p.getZ(i)); p.setY(i, 0.07 * h - 0.02); c.setHex(0x1a1510).lerp(new THREE.Color(0x3d3020), h * h).multiplyScalar(0.85 + 0.3 * rnd()); col.push(c.r, c.g, c.b); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); const uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getZ(i) / TAU, p.getX(i) + 3); K.mesh(g, null, { coat: COAT.soil, shape: 'strand' }, new THREE.Matrix4().makeTranslation(X + 0.3, Y + 0.01, 44));
    K.apart(() => fallen(K, X + 0.3, Y, n));
  }
  [[40.85, 45.5, 0.42, 0], [41.9, 45.65, 0.5, 3], [43.3, 45.5, 0.5, 2], [43.45, 42.8, 0.55, 3], [40.95, 42.45, 0.38, 0], [41.9, 42.5, 0.46, 3], [42.7, 42.35, 0.34, 0], [43.5, 44.3, 0.4, 0]].forEach(([x, z, h, kind], i) => K.mesh(plantShape(THREE, i + 40, h, true, kind), null, { coat: 0 }, new THREE.Matrix4().makeTranslation(x, Y + 0.01, z))); // sown in the soil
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

// The crown: twigs out of every bough's end, and along each of them sprays of small leaves cut out of one picture (plants-walk.js) that hang
// by their own weight; sky between the twigs, dark towards the wood. Lit by the bulbs and by what the planter's lamps and the wet paving
// throw up, and coloured at the rim by the two signs across the plaza.
const lampAt = (x, y, z, c, r) => ({ p: { x, y, z }, c, r });
const BELOW = [[39.4, 3.2, 45.6], [40.6, 3.0, 42.6], [42.3, 3.2, 46.2]].map((p) => lampAt(...p, [1.6, 1.14, 0.62], 8)), SIGNS = [lampAt(43.2, 3.7, 46.9, [0.2, 3.4, 1.9], 6.5), lampAt(43.1, 5.6, 48.0, [5.5, 0.5, 0.4], 6.5)];
function leaves(K, tips, EAST) {
  const { THREE, rnd } = K, pos = [], nor = [], uv = [], col = [], bake = [], idx = [], V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), side = V(), n = V(), p = V(), UP = V(0, 1, 0);
  const vert = (q, N, u, v, c, k) => { // c: tint, k: how open to the light it hangs
    pos.push(Math.min(q.x, EAST), q.y, q.z); nor.push(N.x, N.y, N.z); uv.push(u, v); col.push(c[0] * k, c[1] * k, c[2] * k);
    const A = K.irradiance(q.x, q.y, q.z, N.x, N.y - 0.25, N.z, 0.5), D = K.irradiance(q.x, q.y, q.z, null, 0, 0), E = K.irradiance(q.x, q.y, q.z, N.x, N.y - 0.5, N.z, 0.2, BELOW), S = K.irradiance(q.x, q.y, q.z, N.x, N.y, N.z, 0.1, SIGNS);
    bake.push(...A.map((a, i) => a * 1.1 + D[i] * 0.35 + E[i] + S[i] + 0.012)); // lit side, light through the leaf, from below, from the signs
  };
  const faces = (o, rows) => { for (let j = 0; j < rows; j++) { const a = o + j * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } };
  const spray = (root, d, len, sag, away, c, k0, k1) => { // away: outwards from the bough
    const o = pos.length / 3, [u, v] = SPRAY[Math.floor(rnd() * 4)], roll = (rnd() - 0.5) * 1.5; side.crossVectors(d, UP).normalize().applyAxisAngle(d, roll); n.crossVectors(side, d).multiplyScalar(0.5).addScaledVector(away, 0.8).normalize();
    for (let j = 0; j <= 2; j++) for (const e of [-1, 1]) { const t = j / 2; p.copy(root).addScaledVector(d, len * t).addScaledVector(side, e * len * 0.5); p.y -= sag * len * t * t; vert(p, n, u + 0.25 + e * 0.25, v + t * 0.5, c, k0 + (k1 - k0) * t); }
    faces(o, 2);
  };
  const hue = (turn) => { const y = rnd() ** 3, e = 0.75 + 0.6 * rnd(); return [e * (0.85 + 0.2 * turn + 0.4 * y), e * (1 + 0.12 * y), e * (0.95 - 0.25 * turn)]; }, at = V(), d = V(), away = V(), dir = V();
  for (const [[x, y, z], s] of tips) {
    const turn = rnd(), N = Math.round(15 * s); // turn: how old and how dry the leaves of this bough are
    for (let b = 0; b < N; b++) {
      const a = (b + 0.7 * rnd()) / N * TAU * 3, el = -0.3 + 1.25 * rnd() ** 1.3, L = (0.85 + 0.75 * rnd()) * s * (1.15 - 0.3 * Math.max(0, el)), sag = 0.18 + 0.25 * rnd(); dir.set(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el));
      const on = (t) => at.set(x, y, z).addScaledVector(dir, L * t).setY(y + dir.y * L * t - sag * L * t * t), o = pos.length / 3;
      if (x + dir.x * L > EAST) continue;
      for (const t of [0, 0.5, 1]) for (const e of [-1, 1]) { on(t); at.y += e * 0.011 * (1.1 - t); vert(at, dir, BARK_UV[0], BARK_UV[1], [1, 1, 1], 0.7); } faces(o, 2);
      for (let j = 0; j < 10; j++) { const t = 0.22 + 0.078 * (j + rnd() * 0.6), q = a + (j === 9 ? 0 : (j % 2 ? 1 : -1) * (0.5 + 0.7 * rnd())); on(t); d.set(Math.cos(q), 0.35 * dir.y - 0.35 * rnd(), Math.sin(q)).normalize(); away.set(at.x - x, (at.y - y) * 1.4, at.z - z).normalize(); const k = 0.1 + 0.9 * t * t; if (at.y > 3.7) spray(at, d, 0.36 + 0.2 * rnd(), 0.25 + 0.5 * rnd(), away, hue(turn), k * 0.7, Math.min(1.1, k * 1.25)); }
    }
  }
  // what has seeded itself along the bed's rim and hangs over the stones, away from where people sit
  for (const [x0, x1, z0, z1, ox, oz] of [[40.12, 40.2, 42.25, 43.55, -1, 0], [43.0, 43.8, 45.8, 45.88, 0, 1], [40.15, 40.95, 45.8, 45.88, 0, 1]]) for (let i = 0; i < 54; i++) { // three tufts to a side
    const m = (Math.floor(i / 18) + 0.2 + 0.6 * rnd()) / 3; at.set(x0 + (x1 - x0) * m, 0.67, z0 + (z1 - z0) * m); const q = (rnd() - 0.5) * 2.2, l = 0.24 + 0.24 * rnd(); d.set(ox + oz * q, 0.5 + 0.7 * rnd(), oz + ox * q).normalize(); away.set(ox, 0.9, oz).normalize(); spray(at, d, l, 0.5 + 1.1 * rnd(), away, hue(0.3), 0.35, 0.7 + 0.3 * rnd());
  }
  const geo = new THREE.BufferGeometry(); for (const [k, q, m] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3], ['bake', bake, 3]]) geo.setAttribute(k, new THREE.Float32BufferAttribute(q, m)); geo.setIndex(idx);
  const map = sprays(THREE), mat = new THREE.MeshStandardMaterial({ name: 'tramstreet.leaves', vertexColors: true, roughness: 0.65, metalness: 0, map, alphaTest: map ? CUT : 0, side: THREE.DoubleSide });
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 bake;\nvarying vec3 vBake;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBake = bake;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vBake;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vBake;');
  };
  mat.customProgramCacheKey = () => 'banyan-leaves'; const mesh = new THREE.Mesh(geo, mat); mesh.name = 'tramstreet.leaves'; mesh.matrixAutoUpdate = false; mesh.userData.passThrough = true; return mesh;
}
