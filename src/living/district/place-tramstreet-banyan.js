// The plaza's banyan, for walkers only (crossing.js keeps its plain tree for the shots): a bundle of strands grown together,
// roots over the planter, aerial roots down from the limbs, and a crown of single leaves lit from below by the bulbs hung in it.
import { plant } from './place-tramstreet-market.js';

const TAU = Math.PI * 2;

// One tapering, slightly knotted strand along a smooth curve. r(t) is its radius.
function strand(THREE, pts, r, seg = 6, steps = 10, knot = 0.12, ph = 0) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), fr = curve.computeFrenetFrames(steps), pos = [], nor = [], idx = [];
  for (let j = 0; j <= steps; j++) {
    const t = j / steps, c = curve.getPoint(t), n = fr.normals[j], b = fr.binormals[j];
    for (let i = 0; i < seg; i++) {
      const a = i / seg * TAU, k = r(t) * (1 + (seg > 6 ? (i % 2 ? 0.1 : -0.1) : 0) + knot * Math.sin(a * 3 + ph + t * 5) + knot * 0.6 * Math.sin(t * 17 + ph));
      const nx = n.x * Math.cos(a) + b.x * Math.sin(a), ny = n.y * Math.cos(a) + b.y * Math.sin(a), nz = n.z * Math.cos(a) + b.z * Math.sin(a);
      pos.push(c.x + nx * k, c.y + ny * k, c.z + nz * k); nor.push(nx, ny, nz);
    }
  }
  for (let j = 0; j < steps; j++) for (let i = 0; i < seg; i++) { const a = j * seg + i, d = j * seg + (i + 1) % seg; idx.push(a, d, a + seg, d, d + seg, a + seg); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
  return g;
}

export function buildBanyan(K) {
  const { THREE, rnd } = K, X = 41.7, Z = 44.1, Y = 0.64, EAST = 42.95; // the house front stands at x 44, its balconies reach 1 m out
  K.region('banyan');
  const bark = (moss, seg = 0) => (i, x, y, z) => { const v = (seg ? (i % seg % 2 ? 1.12 : 0.62) + 0.3 * Math.sin((i % seg) * 5.1 + y * 1.7) : 1) * (0.85 + 0.3 * Math.sin(x * 23 + z * 19 + y * 3) * Math.sin(y * 11 + x * 9)), m = moss * Math.max(0, 1 - (y - Y) / 1.6); return tint.setRGB((0.125 * (1 - m) + 0.04 * m) * v, (0.105 * (1 - m) + 0.07 * m) * v, (0.082 * (1 - m) + 0.04 * m) * v); };
  const tint = new THREE.Color(), B = { vary: 0.12, glow: 0.035 };
  const top = [X - 0.35, 3.1, Z + 0.15];
  // trunk: strands wound round each other, each running out into a root on the soil
  for (let k = 0; k < 11; k++) {
    const a = k / 11 * TAU + 0.3 * rnd(), out = 1.05 + rnd() * 0.5, tw = a + 0.9;
    const at = (q, r, y) => [Math.min(43.6, X + Math.cos(q) * r + (y - Y) * -0.12), y, Z + Math.sin(q) * r + (y - Y) * 0.05];
    K.mesh(strand(THREE, [at(a - 0.25, out, Y - 0.04), at(a - 0.1, out * 0.6, Y + 0.12), at(a, 0.4, Y + 0.6), at(a + 0.35, 0.27, 1.9), at(tw, 0.25, 2.7), [top[0] + Math.cos(tw) * 0.3, top[1] + 0.25, top[2] + Math.sin(tw) * 0.3]], (t) => 0.07 + 0.14 * Math.min(1, t * 3) * (1 - 0.5 * Math.max(0, t * 4 - 3)), 10, 14, 0.16, k), bark(0.8, 10), B);
  }
  K.cyl(0x4a3d30, X - 0.12, 1.9, Z + 0.05, 0.2, 0.36, 2.6, { seg: 8, ...B });
  K.box((i, x, y, z) => (Math.sin(x * 31 + z * 17) > 0 ? 0x3c2c1c : 0x2c2618), X + 0.3, Y + 0.012, 44, 3.56, 0.02, 3.56); // soil, ferns along the rim
  for (const [x, z, h] of [[40.6, 45.55, 0.42], [41.9, 45.65, 0.5], [43.1, 45.5, 0.45], [43.4, 42.8, 0.4], [40.7, 42.4, 0.36]]) K.at(x + 0.25, Y - 0.2, z, x, () => plant(K, 0, 0, h));
  // limbs, forking once; the crown hangs on their ends
  const limbs = [[-4.6, 6.1, 1.2], [-3.4, 6.8, -2.0], [-1.6, 6.3, 4.3], [-0.6, 7.6, 1.2], [0.6, 6.7, 2.9], [0.4, 7.2, -1.9], [-2.4, 7.9, 0.1], [-3.7, 6.0, 3.2]], tips = [];
  limbs.forEach(([dx, y, dz], k) => {
    const e = [Math.min(EAST - 0.5, X + dx), y, Z + dz], m = [(top[0] + e[0]) / 2 + 0.2 * (rnd() - 0.5), 3.1 + (y - 3.1) * 0.62, (top[2] + e[2]) / 2 + 0.4 * (rnd() - 0.5)], s = [top[0] + (e[0] - top[0]) * 0.02 + 0.1, 1.7, top[2] + (e[2] - top[2]) * 0.02];
    K.mesh(strand(THREE, [s, [s[0] + (m[0] - s[0]) * 0.16, 2.9, s[2] + (m[2] - s[2]) * 0.16], [s[0] + (m[0] - s[0]) * 0.45, 3.85, s[2] + (m[2] - s[2]) * 0.45], m, e], (t) => (0.19 * (1 - t) + 0.045) * Math.min(1, 0.3 + t * 4), 8, 14, 0.12, k), bark(0, 8), B); tips.push([e, 1]);
    for (const q of [-1, 1]) { const f = [Math.min(EAST - 0.4, m[0] + dx * 0.3 - q * dz * 0.28), y + 0.5 * rnd() - 0.5, m[2] + dz * 0.3 + q * dx * 0.28]; K.mesh(strand(THREE, [m, [(m[0] + f[0]) / 2, (m[1] + f[1]) / 2 + 0.2, (m[2] + f[2]) / 2], f], (t) => 0.085 * (1 - t) + 0.02, 5, 6, 0.1, k), bark(0), B); tips.push([f, 0.8]); }
    // aerial roots: beards of thin ones from every limb, never lower than head height outside the planter
    for (let j = 0; j < 9; j++) {
      const t = 0.3 + rnd() * 0.6, x = m[0] + (e[0] - m[0]) * (t - 0.3) * 1.3 + (rnd() - 0.5) * 0.3, z = m[2] + (e[2] - m[2]) * (t - 0.3) * 1.3 + (rnd() - 0.5) * 0.3, y1 = m[1] + (e[1] - m[1]) * (t - 0.3) * 1.3, y0 = Math.max(2.75 + rnd() * 0.9, y1 - 1.2 - rnd() * 2);
      K.mesh(strand(THREE, [[x, y1, z], [x + 0.04, (y0 + y1) / 2, z + 0.03], [x + 0.06 * (rnd() - 0.5), y0, z]], () => 0.008 + 0.01 * rnd(), 3, 3, 0, j), 0x43382b, B);
    }
  });
  for (const [x, z, r] of [[40.5, 45.1, 0.07], [40.75, 43.0, 0.055], [42.3, 45.45, 0.06], [40.35, 44.55, 0.035], [41.2, 45.6, 0.04], [42.6, 42.9, 0.045]]) // some have reached the soil and become posts
    K.mesh(strand(THREE, [[x - 0.1, 4.7, z], [x + 0.03, 3, z + 0.05], [x, 1.5, z], [x + 0.02, Y - 0.05, z + 0.02]], (t) => r * (1 + 1.1 * Math.max(0, t - 0.8) * 5), 6, 8, 0.2, x), bark(0.5), B);

  // crown: leaves in sprays round every tip, over a dark core that keeps the sky out
  const pos = [], nor = [], col = [], idx = [], v = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), greens = [0x3f6a34, 0x55803c, 0x2f5430, 0x6a8f45, 0x48723a].map((h) => new THREE.Color(h));
  for (const [[x, y, z], s] of tips) {
    const R = [1.45 * s, 0.85 * s, 1.45 * s], n = Math.round(330 * s);
    K.ball(0x0c1610, Math.min(EAST - 0.75 * R[0], x), y + 0.15, z, R[0] * 0.72, R[1] * 0.62, R[2] * 0.72, { seg: 8 });
    for (let k = 0; k < n; k++) {
      v.set(rnd() - 0.5, (rnd() - 0.56), rnd() - 0.5).normalize(); const d = 0.72 + 0.36 * rnd(), px = x + v.x * R[0] * d, py = y + 0.15 + v.y * R[1] * d, pz = z + v.z * R[2] * d;
      if (px > EAST) continue;
      a.set(rnd() - 0.5, -0.35 - 0.5 * rnd(), rnd() - 0.5).addScaledVector(v, 0.7).normalize(); b.crossVectors(a, up).normalize().addScaledVector(v, (rnd() - 0.5) * 0.8).normalize();
      const l = 0.12 + 0.09 * rnd(), w = l * 0.42, g = greens[Math.floor(rnd() * 5)], sh = 0.75 + 0.5 * rnd(), o = pos.length / 3, nn = new THREE.Vector3().crossVectors(a, b).normalize(); if (nn.dot(v) < 0) nn.negate();
      for (const side of [1, -1]) {
        for (const [p, q] of [[-l, 0], [-l * 0.1, w], [l, 0], [-l * 0.1, -w]]) { pos.push(px + a.x * p + b.x * q, py + a.y * p + b.y * q, pz + a.z * p + b.z * q); nor.push(nn.x * side * 0.5 + v.x * 0.5, nn.y * side * 0.5 + v.y * 0.5 - 0.1, nn.z * side * 0.5 + v.z * 0.5); const e = q ? 0.8 : 1.1; col.push(g.r * sh * e, g.g * sh * e, g.b * sh * e); }
      }
      const cw = new THREE.Vector3().crossVectors(a, b).dot(nn) > 0; for (const [f, base] of [[!cw, o], [cw, o + 4]]) idx.push(...(f ? [base, base + 3, base + 2, base, base + 2, base + 1].reverse() : [base, base + 3, base + 2, base, base + 2, base + 1]));
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  K.mesh(g, null, { glow: 0.03, m: 'gloss' });

  // bulbs strung under the limbs, and a lamp in the planter that throws light up into the crown
  for (const [x, y, z] of [[39.3, 3.75, 46.2], [37.7, 3.9, 44.6], [41.2, 3.7, 47.3]]) K.bulb(x, y, z, { i: 1.5, r: 6, cord: 1.6, halo: 0.8 });
  for (const [x, z] of [[40.35, 42.5], [40.4, 45.55]]) { K.cyl(0x2a3230, x, Y + 0.1, z, 0.09, 0.11, 0.22, { seg: 10, base: true }); K.cyl(0xffe0a8, x, Y + 0.215, z, 0.075, 0.075, 0.012, { m: 'glow', glow: 1.6, seg: 10 }); K.light(x + 0.1, Y + 0.6, z, { color: 0xffd498, i: 1.5, r: 8.5 }); K.halo(x, Y + 0.25, z, 0.35, 0xffd498, 0.3, 0); }
  // offerings at the foot: a small red shrine with an oil lamp and three sticks of incense
  K.at(40.28, Y, 44.05, -Math.PI / 2, () => {
    K.box(0x7a2018, 0, 0.2, 0, 0.4, 0.4, 0.26); K.box(0x120a08, 0, 0.19, 0.125, 0.28, 0.28, 0.02); K.box(0x8a2a1c, 0, 0.43, 0.02, 0.52, 0.05, 0.36); K.box(0xb88a3a, 0, 0.46, 0.02, 0.3, 0.03, 0.3);
    K.ball(0xffb050, 0, 0.12, 0.15, 0.025, 0.035, 0.025, { m: 'glow', glow: 2.5 }); K.light(0, 0.16, 0.35, { color: 0xff9040, i: 0.12, r: 1.4 }); K.cyl(0xa07a3a, 0, 0.03, 0.27, 0.06, 0.045, 0.07);
    for (const k of [-1, 0, 1]) { K.rod(0x8a4a2a, [k * 0.02, 0.05, 0.27], [k * 0.04, 0.24, 0.27], 0.003, { seg: 3 }); K.ball(0xff5a28, k * 0.04, 0.245, 0.27, 0.006, 0.006, 0.006, { m: 'glow', glow: 3, seg: 4 }); }
    K.steam(0, 0.25, 0.27, 3, 0.12, 0.7, 0.04);
  });
}
