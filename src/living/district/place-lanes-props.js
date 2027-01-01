// place-lanes-props: things that stand, hang or lie in the lanes, built with the kit (place-lanes-kit.js).
// Local frames: +z away from the wall, +x along it, y 0 on the ground.
import { WALKING, saddleShape } from './walking.js';
import { sittingCat } from './animals-walk.js';
import { PICS } from './place-lanes-kit.js';
import { garment } from './washing-walk.js';

const PI = Math.PI;
export function makeProps(K) {
  const { M, rnd, C } = K;
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const WOOD = [0x6e5638, 0x5a4630, 0x7c6242, 0x4c3c2a], BAMBOO = 0x9a8450, IRON = 0x24282a, TIN = 0x6c7672;

  // On foot what stands on a shelf is a tin or a packet: a lid with a rim, a paper band with a darker device on it, turned a little. No chances of its own.
  function tin(x, y, z, c, w, h, d) {
    const f = (k) => { const v = Math.sin(x * 91.3 + y * 57.1 + z * 33.7 + k * 12.9) * 43758.5453; return v - Math.floor(v); }, paper = [0xb8a678, 0xa8542c, 0x8f9a86, 0xc0ac84, 0x6c2a22][Math.floor(f(1) * 5)], ink = [0x3a1a12, 0x1e3a38, 0x2a2a40][Math.floor(f(2) * 3)], r = w * 0.46;
    if (f(3) < 0.55) { K.turned(M.metal, c, x, y, z, [[r, 0], [r, h * 0.24]], { seg: 22 }); K.turned(M.matte, paper, x, y, z, [[r * 1.012, h * 0.23], [r * 1.012, h * 0.76]], { seg: 22, paint: (t, H, q) => { const g = Math.abs(((t * 2 + 0.5) % 1) - 0.5) < 0.13 && Math.abs(H / h - 0.5) < 0.16, line = Math.abs(H / h - 0.5) > 0.21, i = C(ink); return g || line ? [i.r, i.g, i.b] : [q.r, q.g, q.b]; } }); K.turned(M.metal, c, x, y, z, [[r, h * 0.75], [r, h * 0.93]], { seg: 22 }); K.turned(M.metal, 0x8a7c58, x, y, z, [[r * 1.04, h * 0.92], [r * 1.045, h * 0.99], [r * 0.97, h], [r * 0.9, h * 0.985], [0.001, h * 0.99]], { seg: 22 }); return; }
    const a = (f(4) - 0.5) * 0.3; K.frame(x, z, a, () => { K.box(M.matte, c, 0, h / 2, 0, w, h, d); K.box(M.matte, paper, 0, h * 0.5, 0, w * 1.02, h * 0.42, d * 1.02); K.box(M.matte, ink, 0, h * 0.5, 0, w * 0.5, h * 0.24, d * 1.035); K.box(M.matte, 0x2a2018, 0, h * 0.86, 0, w * 1.015, 0.004, d * 1.015); }, y);
  }
  const P = {
    crate(x, y, z, w = 0.6, h = 0.34, d = 0.42, ry = 0) {
      const c = pick(WOOD), s = Math.sin(ry), k = Math.cos(ry);
      K.box(M.matte, 0x1c150e, x, y + h / 2, z, w - 0.03, h - 0.03, d - 0.03, ry);
      for (let i = 0; i < 3; i++) K.box(M.matte, C(c).multiplyScalar(0.85 + rnd() * 0.3), x, y + h * (0.17 + i * 0.33), z, w, h * 0.24, d, ry);
      for (const e of [-1, 1]) K.box(M.matte, c, x + e * (w / 2 - 0.04) * k + (d / 2 + 0.005) * s, y + h / 2, z - e * (w / 2 - 0.04) * s + (d / 2 + 0.005) * k, 0.05, h, 0.02, ry);
      if (WALKING) for (let i = 0; i < 4; i++) { const v = ((i + 0.5) / 4 - 0.5) * (d - 0.01), t = Math.abs(Math.sin(x * 37 + z * 91 + i * 7)); K.box(M.matte, C(c).multiplyScalar(0.8 + 0.4 * t), x + v * s, y + h - 0.006, z + v * k, w - 0.01, 0.018, d / 4 - 0.014, ry); } // a lid of four boards: from above it was a black hole
    },
    // crate of something: small balls heaped on top
    goods(x, y, z, c, w = 0.6, d = 0.42, n = 14, r = 0.055, ry = 0) {
      P.crate(x, y, z, w, 0.26, d, ry);
      if (WALKING && c === 0xc8b050) { // on foot: pomelos, pear-shaped with mottled peel, a stem and a leaf (they read as yellow balls). Draws the same chances
        for (let i = 0; i < n; i++) { const u = (rnd() - 0.5) * (w - 0.14), v = (rnd() - 0.5) * (d - 0.14), col = C(0xb0a840).multiplyScalar(0.7 + rnd() * 0.4), X = x + u * Math.cos(ry) + v * Math.sin(ry), Y = y + 0.27 + rnd() * 0.05, Z = z - u * Math.sin(ry) + v * Math.cos(ry), k = i * 2.4, R = r * 1.12;
          K.turned(M.matte, col, X, Y, Z, [[0, -0.86], [0.45, -0.84], [0.83, -0.58], [1, -0.12], [0.93, 0.3], [0.68, 0.7], [0.42, 0.98], [0.2, 1.1], [0, 1.06]].map(([a, b]) => [a * R, b * R]), { seg: 14, soft: true, paint: (t, h, q) => {
            const a = t * PI * 2, m = 0.9 + 0.13 * Math.sin(a * 3 + h * 90 + k) + 0.11 * Math.sin(a * 5 - h * 150 + k * 3), g = Math.min(1, Math.max(0, h / R * 0.55 + 0.25 * Math.sin(a + k))); return [q.r * m * (1 - 0.5 * g), q.g * m * (1 - 0.12 * g), q.b * m * (1 - 0.3 * g)]; } });
          const top = Y + R * 1.06; K.rod(M.matte, 0x4a3a1e, [X, top - 0.004, Z], [X + 0.005 * Math.sin(k), top + 0.016, Z + 0.005 * Math.cos(k)], 0.007);
          if (i % 3 < 2) K.ball(M.matte, i % 2 ? 0x2f5a24 : 0x3c6a2a, X + 0.03 * Math.sin(k), top + 0.006, Z + 0.03 * Math.cos(k), 0.015, 0.003, 0.034, k); }
        return; }
      for (let i = 0; i < n; i++) { const u = (rnd() - 0.5) * (w - 0.14), v = (rnd() - 0.5) * (d - 0.14); K.ball(M.matte, C(c).multiplyScalar(0.8 + rnd() * 0.4), x + u * Math.cos(ry) + v * Math.sin(ry), y + 0.27 + rnd() * 0.05, z - u * Math.sin(ry) + v * Math.cos(ry), r); }
    },
    // a full sack lying down: slumped, its mouth tied at one end. Draws no chances
    lying(x, y, z, L, R, c, ry = 0) {
      const k = x * 7.1 + z * 3.3 + y * 5, cs = Math.cos(ry), sn = Math.sin(ry);
      K.skin(M.cloth, c, 18, 14, (u, v) => { const a = -u * PI * 2, t = -Math.cos(Math.min(1, Math.max(0, v)) * PI), e = Math.min(0.9995, Math.abs(t)), q = R * (1 - e ** 5) ** 0.5 * (e > 0.86 && t > 0 ? 0.6 : 1) + (t > 0 ? 0.05 : 0.012) * R, w = 1 + 0.05 * Math.sin(a * 3 + t * 5 + k) + 0.09 * Math.sin(a * 9 + k + t * 3) * e ** 3 + 0.02 * Math.sin(t * 19 + a * 4);
        const X = t * L / 2 + 0.03 * Math.sin(a * 2 + k), Y = Math.max(-0.62, Math.sin(a) * w) * q * 0.82 + R * 0.5 - 0.05 * R * Math.cos(t * 3), Z = Math.cos(a) * w * q * 1.12; return [x + X * cs + Z * sn, y + Y, z - X * sn + Z * cs]; }, (u, v) => (0.62 + 0.12 * Math.sin(u * 57 + k) * Math.abs(v * 2 - 1) + 0.07 * Math.sin(v * 41 + u * 9)) * (0.86 + 0.28 * ((Math.floor(u * 90) + Math.floor(v * 60)) % 2)));
      const nx = x + L * 0.5 * cs, nz = z - L * 0.5 * sn, ny = y + R * 0.47; K.ball(M.cloth, C(c).multiplyScalar(0.6), nx + 0.03 * cs, ny, nz - 0.03 * sn, 0.055, 0.05, 0.055); for (let i = 0; i < 8; i++) { const g = (q) => [nx - 0.012 * cs + 0.045 * Math.cos(q) * sn, ny + 0.045 * Math.sin(q), nz + 0.012 * sn + 0.045 * Math.cos(q) * cs]; K.rod(M.matte, 0xa08a5c, g(i * PI / 4), g((i + 1) * PI / 4), 0.009); } // the neck, tied
    },
    // a stall shut for the night: a box of boards, the goods left on it under a tarpaulin that hangs in folds, a rope about it. Draws no chances
    covered(x, z, w, d, c, nu = 56) {
      const h = 0.95, k = x * 5.3 + z * 2.9, se = (q) => Math.sign(q) * Math.abs(q) ** 0.3, rim = (a, g) => [x + (w / 2 + g) * se(Math.cos(a)), z + (d / 2 + g) * se(Math.sin(a))], fold = (a) => Math.sin(a * 13 + k + 2 * Math.sin(a * 3 + k));
      K.box(M.matte, 0x4a3826, x, 0.45, z, w - 0.04, 0.9, d - 0.04);
      K.skin(M.cloth, c, nu, 11, (u, v) => { const a = u * PI * 2, t = Math.min(1, 0.015 + v / 0.57), s = Math.max(0, (v - 0.56) / 0.44), g = s * (0.05 + 0.035 * fold(a)) + 0.02, [X, Z] = rim(a, g), px = x + (X - x) * t, pz = z + (Z - z) * t; // over the top, then down
        return [px, s > 0 ? h - s * (0.52 + 0.05 * Math.sin(a * 5 + k)) : h + (1 - t ** 5) * (0.2 + 0.13 * Math.sin(px * 5.1 + k) * Math.sin(pz * 4.3 + k * 1.7) + 0.05 * Math.sin(px * 11 + pz * 7 + k)), pz]; },
      (u, v) => (v < 0.56 ? 0.9 + 0.14 * Math.sin(u * 40 + v * 9) * v : 0.82 + 0.24 * fold(u * PI * 2) - 0.25 * (v - 0.56)));
      let p = null; for (let i = 0; i <= 36; i++) { const a = i / 36 * PI * 2, [X, Z] = rim(a, 0.052 + 0.01 * fold(a)), q = [X, h - 0.27 + 0.02 * Math.sin(a * 2 + k), Z]; if (p) K.rod(M.matte, 0xa08a5c, p, q, 0.012); p = q; }
    },
    sack(x, y, z, c = 0xa89a78, r = 0.24) { if (WALKING) { rnd(); rnd(); const base = C(c).multiplyScalar(0.62); // on foot: a filled sack slumped on its bottom, creased up to a neck tied with twine (the ball and stub read as a cream jar); as many chances are drawn as before
        K.turned(M.cloth, c, x, y, z, [[0, 0], [r * 0.82, r * 0.04], [r * 1.04, r * 0.34], [r * 1.0, r * 0.82], [r * 0.8, r * 1.3], [r * 0.44, r * 1.6], [r * 0.17, r * 1.72], [r * 0.2, r * 1.84], [r * 0.36, r * 2.06], [r * 0.12, r * 2.02], [0, r * 1.96]], { seg: 42, soft: true, paint: (t, h) => { const q = h / r, k = 1 - 0.45 * Math.max(0, Math.sin(t * 44 + q * 2.2 + x * 9)) * Math.min(1, q * q * 0.4) - 0.26 * Math.max(0, Math.sin(t * 19 - q * 7 + z * 5)) - (q < 0.25 ? 0.18 : 0); return [base.r * k, base.g * k, base.b * k]; } });
        K.ring(M.matte, 0x4a3420, x, y + r * 1.73, z, r * 0.2, 0, Math.PI / 2); K.rod(M.matte, 0x4a3420, [x + r * 0.2, y + r * 1.72, z], [x + r * 0.42, y + r * 1.4, z + r * 0.1], 0.006); return; }
      K.ball(M.matte, c, x, y + r * 0.85, z, r, r * 0.95, r * 0.8, rnd() * 3); K.cyl(M.matte, c, x, y + r * 1.75, z, 0.07, 0.12, rnd() * 0.3, 0, 'taper'); },
    basket(x, y, z, r = 0.24, h = 0.28, c = 0xa08856) { K.cyl(M.matte, c, x, y + h / 2, z, r, h, 0, 0, 'taper'); K.cyl(M.matte, 0x2c2214, x, y + h - 0.005, z, r * 0.9, 0.02); if (WALKING) for (let i = 0; i < 13; i++) { const q = i * 2.4, R = r * 0.74 * Math.sqrt(i / 13), t = Math.abs(Math.sin(x * 53 + z * 29 + i * 5)); K.ball(M.matte, C(0x6f8a3e).multiplyScalar(0.65 + 0.6 * t), x + Math.cos(q) * R, y + h + 0.015 + (r - R) * 0.16, z + Math.sin(q) * R, r * 0.24); } K.ring(M.matte, 0xb89c66, x, y + h, z, r, 0, PI / 2); },
    bucket(x, y, z, c = 0x5c7a80) { K.cyl(M.metal, c, x, y + 0.14, z, 0.15, 0.28, 0, 0, 'taper'); K.cyl(M.metal, 0x0e1618, x, y + 0.272, z, 0.13, 0.01); },
    pot(x, y, z, r = 0.13, leaf = 0x3e6a44) { K.cyl(M.matte, 0x8a4a30, x, y + r, z, r, r * 2, 0, 0, 'taper'); K.cyl(M.matte, 0x1c140c, x, y + r * 1.9, z, r * 0.85, 0.02);
      for (let i = 0; i < 11; i++) { // blades that rise and bend over
        const a = i * 2.4 + rnd(), l = r * (2.2 + rnd() * 1.8), b = r * (0.16 + rnd() * 0.1), lean = 0.25 + rnd() * 0.5, col = C(leaf).multiplyScalar(0.55 + rnd() * 0.7), sx = -Math.sin(a) * b, sz = Math.cos(a) * b;
        const at = (u) => [x + Math.cos(a) * l * lean * u * u, y + r * 1.85 + l * (u - 0.32 * u * u * lean * 1.6), z + Math.sin(a) * l * lean * u * u], p0 = at(0), p1 = at(0.55), p2 = at(1), e = (p, k) => [p[0] + sx * k, p[1], p[2] + sz * k];
        if (!WALKING) { K.quad(M.cloth, col, e(p0, 0.5), e(p0, -0.5), e(p1, -1), e(p1, 1)); K.quad(M.cloth, col, e(p1, 1), e(p1, -1), e(p2, -0.08), e(p2, 0.08)); continue; }
        for (const [turn, long, wide, fall, tone] of [[0, 1, 0.62, 1, 0.8], [0.9, 0.7, 0.5, 2.2, 0.62], [-1.1, 0.82, 0.45, 1.5, 0.95]]) { // on foot: a thick clump of thinner blades, each folded along its rib
          const d = a + turn, L = l * long, B0 = b * wide, Sx = -Math.sin(d) * B0, Sz = Math.cos(d) * B0, k = Math.min(0.95, lean * fall);
          const q = (u, s, lift = 0) => [x + Math.cos(d) * L * k * u * u + Sx * s, y + r * 1.85 + L * (u - 0.45 * u * u * k * 1.5) + lift, z + Math.sin(d) * L * k * u * u + Sz * s];
          const us = [0, 0.3, 0.55, 0.8, 1], ws = [0.45, 0.9, 1, 0.65, 0.04];
          for (let j = 0; j < 4; j++) for (const side of [1, -1]) { const u = us[j], v = us[j + 1], m = col.clone().multiplyScalar(tone * (side > 0 ? 1.12 : 0.78) * (0.7 + 0.3 * v)); K.quad(M.cloth, m, q(u, 0, -B0 * 0.3), q(u, side * ws[j]), q(v, side * ws[j + 1]), q(v, 0, -B0 * 0.3)); }
        }
      }
      if (WALKING) { K.ring(M.matte, 0x9a5638, x, y + r * 1.96, z, r, 0, Math.PI / 2); K.cyl(M.matte, 0x6e3c28, x, y + 0.012, z, r * 1.05, 0.024); } // a lip and a saucer
    },
    stool(x, z, h = 0.44, c = 0x7a3a28, r = 0.15) { K.cyl(M.matte, c, x, h - 0.02, z, r, 0.04); for (let i = 0; i < 3; i++) { const a = i * 2.09 + x; K.rod(M.matte, c, [x + Math.cos(a) * r * 0.6, h - 0.04, z + Math.sin(a) * r * 0.6], [x + Math.cos(a) * r, 0, z + Math.sin(a) * r], 0.016); } },
    bench(x, z, w = 0.9, h = 0.42, ry = 0, c = 0x5a4630) { K.box(M.matte, c, x, h, z, w, 0.05, 0.24, ry); for (const e of [-1, 1]) K.box(M.matte, c, x + e * (w / 2 - 0.1) * Math.cos(ry), h / 2, z - e * (w / 2 - 0.1) * Math.sin(ry), 0.05, h, 0.2, ry); },
    table(x, z, w = 0.8, d = 0.8, h = 0.74, c = 0x6a4a2c, top = c) { K.box(M.matte, top, x, h - 0.02, z, w, 0.04, d); for (const a of [-1, 1]) for (const b of [-1, 1]) K.box(M.matte, c, x + a * (w / 2 - 0.05), h / 2, z + b * (d / 2 - 0.05), 0.05, h, 0.05); },
    bowl(x, y, z, c = 0xd8d4c4, r = 0.075) { K.cyl(M.metal, c, x, y + 0.03, z, r, 0.06, 0, 0, 'bowl'); K.cyl(M.matte, 0xb08040, x, y + 0.053, z, r * 0.955, 0.004, 0, 0, 'disc'); },
    bottle(x, y, z, c = 0x2c5a3a, h = 0.24) { if (WALKING) { K.turned(M.metal, c, x, y, z, [[0.03, 0], [0.035, 0.006], [0.035, h * 0.56], [0.03, h * 0.65], [0.0145, h * 0.78], [0.013, h * 0.94]], { seg: 12 }); K.turned(M.metal, 0x8c7644, x, y, z, [[0.0165, h * 0.93], [0.0165, h], [0.001, h + 0.002]], { seg: 10 }); K.turned(M.matte, Math.sin(x * 77 + z * 41) > 0 ? 0xb8a678 : 0x8c3a28, x, y, z, [[0.0356, h * 0.16], [0.0356, h * 0.46]], { seg: 12 }); return; } K.cyl(M.metal, c, x, y + h * 0.33, z, 0.035, h * 0.66, 0, 0, 'tube'); K.cyl(M.metal, c, x, y + h * 0.8, z, 0.014, h * 0.4, 0, 0, 'tube'); },
    // tins and bottles in a row on a shelf
    shelf(x, y, z, w, d = 0.2, n = 8, board = 0x4a3826) { K.box(M.matte, board, x, y, z, w, 0.03, d); for (let i = 0; i < n; i++) { const u = x - w / 2 + w * (i + 0.5) / n, k = rnd(); if (k < 0.35) P.bottle(u, y + 0.015, z, pick([0x2c5a3a, 0x7a4a20, 0x8a9a90]), 0.18 + rnd() * 0.1); else { const c = pick([0x8c2f22, 0x2f5a48, 0xc8a860, 0x3a4a6a, 0xd8c8a0]), W = Math.min(0.12, w / n * 0.8), h = 0.12 + rnd() * 0.05; if (WALKING) tin(u, y + 0.015, z, c, W, h, d * 0.6); else K.box(M.matte, c, u, y + 0.075, z, W, h, d * 0.6); } } },
    ac(x, y, z, drip = true) { // condenser on brackets, its fan and its drip
      K.box(M.metal, 0x8a918a, x, y, z + 0.2, 0.78, 0.52, 0.32); K.cyl(M.matte, 0x121616, x - 0.12, y, z + 0.365, 0.2, 0.012, PI / 2); K.ring(M.metal, 0x5c645e, x - 0.12, y, z + 0.372, 0.2); K.ring(M.metal, 0x5c645e, x - 0.12, y, z + 0.372, 0.1);
      for (let i = 0; i < 5; i++) K.box(M.matte, 0x2a302e, x + 0.28, y - 0.18 + i * 0.09, z + 0.362, 0.14, 0.02, 0.01);
      for (const e of [-1, 1]) K.rod(M.matte, IRON, [x + e * 0.3, y - 0.27, z + 0.34], [x + e * 0.3, y - 0.55, z], 0.015);
      K.rod(M.matte, 0x3a3c38, [x + 0.36, y - 0.2, z + 0.1], [x + 0.36, y - 1.1, z + 0.04], 0.018);
      if (drip) K.drip(x + 0.2, y - 0.28, z + 0.3); K.stain(x + 0.36, Math.min(y - 0.9, 3.4), z + 0.2, 0.6, 2.6, 1, 0.5);
    },
    pipe(x, y0, y1, z = 0.08, r = 0.055, c = 0x3a4240) { K.cyl(M.metal, c, x, (y0 + y1) / 2, z, r, y1 - y0, 0, 0, 'tube'); for (let y = y0 + 0.5; y < y1; y += 1.5) { K.cyl(M.metal, c, x, y, z, r * 1.35, 0.09); K.box(M.matte, IRON, x, y - 0.2, z / 2, r * 3, 0.04, z); if (y < 4 && z > 0) K.stain(x, y - 0.1, 0, 0.45, 1.4, 0.7, 0.55); } if (y0 === 0 && z > 0) { K.stain(x, 0.6, 0, 0.6, 0.6, 1, 0.2); P.gully(x, z + 0.12); } },
    hpipe(x0, x1, y, z = 0.09, r = 0.035, c = 0x54504a) { K.rod(M.metal, c, [x0, y, z], [x1, y, z], r); for (let x = x0 + 0.3; x < x1; x += 1.7) K.box(M.matte, IRON, x, y, z / 2, 0.04, r * 3, z); },
    meters(x, y, z) { K.box(M.matte, 0x4a4438, x, y, z + 0.03, 0.9, 0.6, 0.05); K.stain(x, y - 0.3, z, 0.7, 1.3, 0.7, 0.3); for (let i = 0; i < 3; i++) { K.box(M.metal, 0x2c3230, x - 0.28 + i * 0.28, y + 0.08, z + 0.1, 0.2, 0.26, 0.12); K.cyl(M.matte, 0x9a9680, x - 0.28 + i * 0.28, y + 0.12, z + 0.168, 0.064, 0.012, PI / 2, 0, 'taper'); K.box(M.matte, 0x2a2420, x - 0.28 + i * 0.28, y + 0.105, z + 0.175, 0.075, 0.022, 0.006); K.rod(M.matte, 0x18181a, [x - 0.28 + i * 0.28, y - 0.05, z + 0.08], [x - 0.2 + i * 0.2, y - 0.9, z + 0.04], 0.012); } },
    window(x, y, z, w = 1, h = 1.1, { lit = 0.8, id = 0, cage = true } = {}) { // stone surround, a timber casement set back in it, small panes
      const f = 0.1, t = 0.09, wood = 0x3d4a42, iron = 0x2c302e;
      if (lit) { K.pic(`shelves${id}`, PICS.shelves(40 + id), 180, 180, x, y, z + 0.012, w, h, 0, { dim: lit * 0.7, flat: 0xd09a58 }); K.lamp(x, y, z + 0.5, 0xffb870, 0.4 * lit, 3); K.streak(x, y, z + 0.1, 0xffb060, 0.5, 0.22 * lit); }
      else K.plane(M.metal, 0x141c20, x, y, z + 0.012, w, h);
      for (const e of [-1, 1]) for (const k of [-1, 1]) K.box(M.stone, 0x8d897c, x + e * (w / 2 + f / 2), y + k * h / 4, z + t / 2 + 0.01, f, h / 2, t + 0.02);
      for (const e of [-1, 1]) K.box(M.stone, 0x99958a, x + e * (w / 4 + 0.05), y + h / 2 + 0.07, z + 0.065, w / 2 + 0.1, 0.14, 0.13); // lintel
      for (const e of [-1, 1]) { K.box(M.stone, 0x99958a, x + e * (w / 4 + 0.06), y - h / 2 - 0.045, z + 0.09, w / 2 + 0.12, 0.09, 0.18); K.box(M.matte, wood, x + e * (w / 2 - 0.022), y, z + 0.035, 0.044, h, 0.045); K.box(M.matte, wood, x, y + e * (h / 2 - 0.022), z + 0.035, w, 0.044, 0.045); }
      K.box(M.matte, wood, x, y, z + 0.037, 0.055, h, 0.05); K.box(M.matte, wood, x, y + h * 0.2, z + 0.033, w, 0.035, 0.035); for (const e of [-1, 1]) { K.box(M.matte, wood, x + e * w * 0.25, y - h * 0.15, z + 0.028, 0.02, h * 0.7, 0.022); K.box(M.matte, wood, x, y - h * 0.15 , z + 0.028, w, 0.02, 0.022); }
      K.stain(x - w / 2, y - h / 2 - 0.05, z, 0.5, 1.5, 0.75); K.stain(x + w / 2, y - h / 2 - 0.05, z, 0.5, 1.5, 0.75, cage ? 0.35 : 0);
      if (cage) { const d = 0.26, W2 = w / 2 + 0.06, y0 = y - h / 2 + 0.01, y1 = y + h / 2 + 0.02;
        for (let i = 0; i <= 8; i++) K.rod(M.metal, iron, [x - W2 + i * W2 / 4, y0, z + d], [x - W2 + i * W2 / 4, y1, z + d], 0.007);
        for (const v of [y0, y0 + (y1 - y0) * 0.36, y1]) { K.box(M.metal, iron, x, v, z + d, W2 * 2, 0.022, 0.008); for (const e of [-1, 1]) K.box(M.metal, iron, x + e * W2, v, z + d / 2 + 0.04, 0.008, 0.022, d - 0.08); }
        if (rnd() < 0.8) P.pot(x - w * 0.25, y - h / 2, z + 0.17, 0.065); P.pot(x + w * 0.2, y - h / 2, z + 0.17, 0.06, 0x5a7a40); }
    },
    // open doorway with a lit room behind it, a step and a lamp; the light falls out on the ground
    litDoor(x, z, { w = 0.95, h = 2.1, id = 0, c = 0xffb060, bead = false, lamp = true, deep = 0, real = false } = {}) {
      if (WALKING && real) { if (bead) for (let i = 0; i < 9; i++) rnd(); K.pool(x, 0.03, z + 1.1, w * 2.4, 2.8, c, 0.3); K.lamp(x, h * 0.62, z + 0.6, c, 1.0, 4.6); K.streak(x, h * 0.55, z + 0.1, c, w * 0.8, 0.5); return; } // on foot the room itself is there (facade-nooks.js): only its light on the pavement
      if (deep) P.recess(x, w, h, null);
      if (WALKING) K.shell(x, z + 0.36, w / 2 + 0.06, 0.36); // the room is a picture: one stops at the threshold, not with one's nose in it
      K.pic(`room${id}`, (WALKING ? PICS.home : PICS.room)(id + 3), 180, 360, x, h / 2 + 0.12, z + 0.03 - deep, w, h, 0, { dim: WALKING ? 0.5 : 0.9, flat: 0xd89850 });
      if (!deep) { for (const e of [-1, 1]) K.box(M.matte, 0x4a5a50, x + e * (w / 2 + 0.06), h / 2 + 0.12, z + 0.09, 0.12, h + 0.12, 0.18); K.box(M.matte, 0x4a5a50, x, h + 0.2, z + 0.09, w + 0.24, 0.14, 0.18); }
      K.box(M.stone, 0xa8a496, x, 0.06, z + 0.22, w + 0.3, 0.12, 0.44);
      if (bead && WALKING) { K.box(M.matte, 0x3c2c1c, x, h + 0.11, z + 0.12, w, 0.035, 0.03); // strings of small beads off a rail, not nine bars
        for (let i = 0; i < 9; i++) { const col = pick([0x8c4a30, 0x2f5a48, 0xc8a860]); for (const half of [0, 1]) { const u = x - w / 2 + (i + 0.27 + 0.46 * half) * w / 9, end = h * (0.42 + 0.1 * Math.sin((i + half / 2) * 1.7)), n = Math.floor((h + 0.08 - end) / 0.052);
          K.box(M.matte, 0x2a2218, u, (h + 0.09 + end) / 2, z + 0.12, 0.003, h + 0.09 - end, 0.003);
          for (let k = 0; k < n; k++) K.box(M.matte, C((k + i * 2 + half * 3) % 7 < 2 ? 0xa89c7c : col).multiplyScalar(0.55), u, end + k * 0.052, z + 0.12, 0.011, 0.024, 0.011, 0.78); } } }
      else if (bead) for (let i = 0; i < 9; i++) K.rod(M.matte, pick([0x8c4a30, 0x2f5a48, 0xc8a860]), [x - w / 2 + (i + 0.5) * w / 9, h + 0.1, z + 0.12], [x - w / 2 + (i + 0.5) * w / 9, h * (0.42 + 0.1 * Math.sin(i * 1.7)), z + 0.12], 0.012);
      else { K.box(M.matte, 0x3c4c44, x + w + 0.12, h / 2 + 0.12, z + 0.2, w, h, 0.05, -0.14); for (const k of [0.28, 0.72]) K.box(M.matte, 0x2e3a34, x + w + 0.12, h * k + 0.12, z + 0.23, w * 0.66, h * 0.32, 0.02, -0.14); K.ball(M.metal, 0xb89858, x + w * 1.45 + 0.1, h * 0.5, z + 0.3, 0.03); // leaf folded back on the wall
        if (WALKING) K.frame(x + w + 0.12, z + 0.2, -0.14, () => { for (const e of [-1, 1]) K.box(M.matte, 0x4a5c52, e * (w / 2 - 0.05), h / 2 + 0.12, 0.03, 0.1, h, 0.02); for (const [y, t] of [[0.09, 0.18], [0.5, 0.14], [0.96, 0.1]]) K.box(M.matte, 0x4a5c52, 0, h * y + 0.12, 0.03, w - 0.18, t, 0.018); for (const k of [0.28, 0.72]) K.box(M.matte, 0x40524a, 0, h * k + 0.12, 0.044, w * 0.48, h * 0.24, 0.012); K.box(M.metal, 0xb09050, w * 0.4, h * 0.5, 0.043, 0.05, 0.19, 0.006); K.box(M.metal, 0xb09050, 0, h * 0.5 + 0.12, 0.043, 0.22, 0.05, 0.006); K.stain(0, 0.62, 0.05, w * 0.8, 0.5, 0.7, 0.4); }, 0); }
      K.pool(x, 0.03, z + 1.1, w * 2.4, 2.8, c, 0.34); K.pool(x, h * 0.6, z + 0.03, w * 3.2, h * 1.7, c, WALKING ? 0.05 : 0.1, 0, 0);
      K.lamp(x, h * 0.62, z + 0.6, c, 1.0, 4.6); K.streak(x, h * 0.55, z + 0.1, c, w * 0.8, 0.5);
      if (lamp) { K.rod(M.matte, IRON, [x, h + 0.55, z], [x, h + 0.55, z + 0.3], 0.014); K.cyl(M.metal, 0x2c4038, x, h + 0.52, z + 0.3, 0.17, 0.12, 0, 0, 'cone'); K.bulb(x, h + 0.42, z + 0.3, { i: 0.7, range: 4 }); }
    },
    shutter(x, z, w, h = 2.3, c = 0x5e6c68, open = 0) { const h2 = h * (1 - open); K.box(M.metal, C(c).multiplyScalar(0.6), x, h - h2 / 2, z + 0.03, w, h2, 0.04); for (let y = h - h2 + 0.06; y < h; y += 0.115) K.box(M.metal, C(c).multiplyScalar(0.85 + rnd() * 0.25), x, y, z + 0.055, w, 0.075, 0.03); K.box(M.metal, IRON, x, h + 0.12, z + 0.1, w + 0.16, 0.26, 0.22); for (const e of [-1, 1]) K.box(M.metal, IRON, x + e * (w / 2 + 0.04), h / 2, z + 0.06, 0.08, h, 0.1); },
    // years of bills: torn remains, older sheets half covered, n newer ones hung anyhow, corners loose
    posters(x, y, z, n = 3) {
      const m = Math.floor(rnd() * 8), W2 = n * 0.42;
      for (let i = 0; i <= n; i++) K.bill(8 + (i + m) % 4, x - 0.35 + i * W2 / n * 1.15 + rnd() * 0.12, y - 0.18 + (rnd() - 0.5) * 0.7, z + 0.004 + i * 0.0006, 0.5 + rnd() * 0.3, 0.46 + rnd() * 0.3, (rnd() - 0.5) * 0.16);
      for (let i = 0; i < n; i++) K.bill((m + i * 3 + 4) % 8, x - 0.2 + i * 0.42 + (rnd() - 0.5) * 0.2, y - 0.34 + (rnd() - 0.5) * 0.3, z + 0.009 + i * 0.0012, 0.34 + rnd() * 0.05, 0.51 + rnd() * 0.07, (rnd() - 0.5) * 0.12);
      for (let i = 0; i < n; i++) if (rnd() < 0.85) K.bill((m + i * 3) % 8, x + i * 0.44 + (rnd() - 0.5) * 0.12, y + 0.08 + (rnd() - 0.5) * 0.22, z + 0.015 + i * 0.0015, 0.38 + rnd() * 0.08, 0.57 + rnd() * 0.12, (rnd() - 0.5) * 0.07, rnd() < 0.6 ? 0.05 + rnd() * 0.06 : 0);
    },
    patch(x, y, z, w, h) { K.bare(x, y, w * 1.1, h * 1.1, 0.9); },
    // louvred kitchen vent breathing steam, grease below it
    vent(x, y, z, steam = 5) { K.box(M.metal, 0x5a5e58, x, y, z + 0.03, 0.42, 0.32, 0.06); for (let i = 0; i < 5; i++) K.box(M.metal, 0x767a72, x, y - 0.11 + i * 0.055, z + 0.075, 0.36, 0.012, 0.05, 0, 0.6); K.stain(x, y - 0.1, z, 0.55, 1.7, 1, 0.3); K.steam(x, y, z + 0.18, steam, 0.6, 1.3, 0xa8a296, 0.14); },
    // iron gully at the foot of the wall under a spout
    gully(x, z = 0.2) { K.box(M.metal, 0x23282a, x, 0.012, z, 0.36, 0.024, 0.3); for (let i = 0; i < 6; i++) K.box(M.matte, 0x050606, x - 0.125 + i * 0.05, 0.026, z, 0.022, 0.004, 0.22); },
    // conduit pinned along the wall with a junction box and a drop
    conduit(x0, x1, y, drop = 1.2) { K.rod(M.matte, 0x2f3230, [x0, y, 0.025], [x1, y, 0.025], 0.0145); K.rod(M.matte, 0x26292a, [x0, y - 0.05, 0.02], [x1, y - 0.045, 0.02], 0.009); for (let x = x0 + 0.2; x < x1; x += 0.7) K.box(M.metal, 0x6a6c66, x, y - 0.02, 0.022, 0.025, 0.1, 0.04); K.box(M.metal, 0x5c605a, x1, y - 0.03, 0.045, 0.15, 0.19, 0.09); K.rod(M.matte, 0x2f3230, [x1, y - 0.1, 0.025], [x1, y - drop, 0.025], 0.0125); K.box(M.metal, 0x3a3d3a, x1, y - drop, 0.03, 0.09, 0.12, 0.06); K.stain(x1, y - 0.1, 0, 0.45, 1.3, 0.5, 0.4); },
    // doorway let into a wall skin 0.2 m thick: reveals, a dark lintel, a panelled door at the back, a worn step
    recess(x, w = 0.95, h = 2.15, c = 0x3a4a44, wall = 0x8a867a) {
      const d = 0.2, y0 = 0.12;
      for (const e of [-1, 1]) { K.box(M.stone, wall, x + e * (w / 2 + 0.07), (h + y0) / 2, -d / 2 + 0.05, 0.14, h + y0, d + 0.1); }
      K.box(M.stone, wall, x, h + y0 + 0.08, -d / 2 + 0.07, w + 0.34, 0.18, d + 0.16); K.box(M.stone, 0x8f8b80, x, y0 / 2, 0.0, w + 0.1, y0, 0.44); K.box(M.matte, 0x0c0d0c, x, h + y0 - 0.01, -d / 2, w, 0.02, d);
      if (c === null) return;
      K.box(M.matte, c, x, y0 + h * 0.41, -d + 0.05, w, h * 0.82, 0.05); K.box(M.matte, C(c).multiplyScalar(0.6), x, y0 + h * 0.84, -d + 0.06, w, 0.06, 0.09);
      for (const e of [-1, 1]) for (const [v, k] of [[0.2, 0.28], [0.59, 0.36]]) { K.box(M.matte, C(c).multiplyScalar(0.62), x + e * w * 0.235, y0 + h * v, -d + 0.078, w * 0.36, h * k, 0.008); K.box(M.matte, C(c).multiplyScalar(1.15), x + e * w * 0.235, y0 + h * v, -d + 0.082, w * 0.29, h * k * 0.86, 0.008); }
      K.plane(M.glow, C(0xd89850).multiplyScalar(0.28), x, y0 + h * 0.925, -d + 0.05, w, h * 0.13); for (const e of [-1, 0, 1]) K.box(M.matte, 0x22241f, x + e * w * 0.25, y0 + h * 0.925, -d + 0.06, 0.025, h * 0.13, 0.03);
      K.ball(M.metal, 0xb89858, x + w * 0.08, y0 + h * 0.44, -d + 0.1, 0.028); K.box(M.metal, 0x8a7a50, x - w * 0.23, y0 + h * 0.5, -d + 0.09, 0.2, 0.05, 0.01);
    },
    tinRoof(x, y, z, w, d = 1.1, c = TIN, slope = 0.22) { // corrugated sheet on two brackets
      for (const e of [-1, 1]) K.stain(x + e * w / 2, y, z, 0.6, 2.2, 0.9, 0.7);
      const n = Math.round(w / 0.16);
      for (let i = 0; i < n; i++) K.box(M.metal, C(c).multiplyScalar((i % 2 ? 0.8 : 1.05) * (0.9 + rnd() * 0.2)), x - w / 2 + (i + 0.5) * w / n, y - d * slope / 2 + (i % 2) * 0.018, z + d / 2, w / n + 0.01, 0.015, d, 0, Math.atan(slope));
      for (const e of [-1, 1]) { K.rod(M.matte, IRON, [x + e * (w / 2 - 0.15), y, z], [x + e * (w / 2 - 0.15), y - d * slope - 0.03, z + d], 0.02); K.rod(M.matte, IRON, [x + e * (w / 2 - 0.15), y - 0.7, z], [x + e * (w / 2 - 0.15), y - d * slope * 0.8, z + d * 0.8], 0.016); }
      for (let i = 0; i < 3; i++) K.drip(x + (rnd() - 0.5) * w * 0.9, y - d * slope - 0.03, z + d);
    },
    canvasRoof(x, y, z, w, d, c1, c2, drop = 0.35) { const n = Math.max(3, Math.round(w / 0.36)); if (WALKING) { // canvas hangs a little between the poles and between its seams, has been out in years of rain, and ends in a scalloped edge
      const N = Math.max(3, Math.round(w / 0.24)), h = (X, V) => { const q = Math.sin(X * 12.7 + z * 7.3) * Math.sin(V * 9.1 + X * 3.9 + y) + 0.5 * Math.sin(X * 31 + V * 17); return 0.76 + 0.14 * q; };
      for (let i = 0; i < N; i++) { const a = x - w / 2 + i * w / N, b = a + w / N, c = i % 2 ? c1 : c2, sag = (X) => 0.05 * Math.sin(Math.PI * (X - x + w / 2) / w);
        K.skin(M.cloth, c, 2, 6, (u, v) => { const X = a + (b - a) * u; return [X, y - drop * (1 - v) - (0.035 + sag(X)) * Math.sin(Math.PI * v) - 0.008 * Math.sin(Math.PI * u), z + d * (1 - v)]; }, (u, v) => h(a + (b - a) * u, v) * (0.72 + 0.28 * Math.min(1, 0.3 + v * 1.6)));
        K.skin(M.cloth, c, 4, 2, (u, v) => { const X = a + (b - a) * u, t = 1 - v; return [X, y - drop - t * (0.13 + 0.055 * Math.sin(Math.PI * u)), z + d + 0.012 + t * 0.018 * Math.sin(X * 23)]; }, (u, v) => h(a + (b - a) * u, 2) * (0.62 + 0.3 * v)); } return; } for (let i = 0; i < n; i++) { const a = x - w / 2 + i * w / n, b = a + w / n, c = i % 2 ? c1 : c2; K.quad(M.cloth, c, [a, y - drop, z + d], [b, y - drop, z + d], [b, y, z], [a, y, z]); K.quad(M.cloth, c, [a, y - drop - 0.2, z + d + 0.01], [b, y - drop - 0.2, z + d + 0.01], [b, y - drop, z + d], [a, y - drop, z + d]); } },
    bicycle(x, z, ry = 0, c = 0x1e3230) { K.frame(x, z, ry, () => {
      for (const e of [-0.52, 0.52]) { K.ring(M.metal, 0x14181a, e, 0.33, 0, 0.32); for (let i = 0; i < 4; i++) { const a = i * PI / 4; K.rod(M.metal, 0x8a9090, [e + Math.cos(a) * 0.31, 0.33 + Math.sin(a) * 0.31, 0], [e - Math.cos(a) * 0.31, 0.33 - Math.sin(a) * 0.31, 0], 0.004); } }
      const F = [[-0.52, 0.33, 0], [-0.1, 0.3, 0], [-0.2, 0.82, 0], [0.4, 0.8, 0], [0.52, 0.33, 0]];
      for (const [a, b] of [[0, 1], [1, 2], [2, 0], [2, 3], [1, 3], [3, 4]]) K.rod(M.metal, c, F[a], F[b], 0.017);
      if (WALKING) K.skin(M.matte, 0x3a2214, 16, 14, saddleShape(-0.35, 0.872)); else K.box(M.matte, 0x2a1c14, -0.22, 0.88, 0, 0.26, 0.06, 0.14); K.rod(M.metal, 0x9aa0a0, [0.4, 0.8, 0], [0.38, 1.0, 0], 0.013); K.rod(M.metal, 0x9aa0a0, [0.36, 1.0, -0.27], [0.36, 1.0, 0.27], 0.013); K.box(M.metal, 0x2a2c2c, -0.6, 0.7, 0, 0.4, 0.025, 0.16); K.ball(M.metal, 0xb0b0a8, 0.46, 0.84, 0, 0.05);
      K.rod(M.metal, 0x5a6060, [-0.1, 0.3, 0.03], [-0.25, 0, 0.2], 0.012);
    }, 0); },
    // a man's shirt / trousers / sheet hanging from a pole at height y
    wash(x, y, z, kind, c, along = 0) {
      const t = (u, v, w = 0) => along ? [x + w, y + v, z + u] : [x + u, y + v, z + w], q = (a, b, cc, d) => K.quad(M.cloth, c, a, b, cc, d);
      const j = () => (rnd() - 0.5) * 0.09;
      K.hung(y, () => {
      if (WALKING) { // on foot: sewn and folded (washing-walk.js), pegged or with the pole through the sleeves
        for (let i = { shirt: 6, trousers: 8 }[kind] ?? 0; i > 0; i--) j();
        const g = garment(kind, x * 3.7 + y * 1.3 + z * 0.9, 1); for (const p of g.parts) K.skin(M.cloth, c, p.nu, p.nv, (u, v) => { const [a, d, e] = p.at(u, v); return t(a, -d, e); }, p.shade);
        for (const a of g.pegs) { const [px, py, pz] = t(a, -0.015); K.box(M.cloth, 0x9a8052, px, py, pz, along ? 0.034 : 0.015, 0.07, along ? 0.015 : 0.034); }
      } else if (kind === 'shirt') { const a = t(-0.27, -0.75, j()), b = t(0.27, -0.75, j()), m = t(-0.24, -0.4, j()), n = t(0.24, -0.4, j()), e = t(-0.24, -0.04), f = t(0.24, -0.04); q(a, b, n, m); q(m, n, f, e); q(t(-0.52, -0.5, j()), t(-0.38, -0.56, j()), t(-0.24, -0.24), e); q(t(0.38, -0.56, j()), t(0.52, -0.5, j()), f, t(0.24, -0.24)); K.rod(M.matte, 0x2a2420, t(-0.5, 0), t(0.5, 0), 0.01); }
      else if (kind === 'trousers') { for (const e of [-1, 1]) q(t(e * 0.05 - 0.09, -0.95 + j(), j()), t(e * 0.12 + 0.07, -0.95 + j(), j()), t(e > 0 ? 0.2 : 0.0, -0.05), t(e > 0 ? 0 : -0.2, -0.05)); }
      else { const n = 5, w = 1.2; for (let i = 0; i < n; i++) q(t(-w / 2 + i * w / n, -1.15, 0.06 * Math.sin(i * 2)), t(-w / 2 + (i + 1) * w / n, -1.15, 0.06 * Math.sin(i * 2 + 2)), t(-w / 2 + (i + 1) * w / n, 0.02), t(-w / 2 + i * w / n, 0.02)); }
      });
      if (rnd() < 0.5) K.drip(x, y - 0.8, z);
    },
    cat(x, y, z, ry = 0, c = 0x1e1a18) { if (WALKING) { K.frame(x, z, ry, () => K.mesh(M.matte, sittingCat(K.THREE, ['ginger', 'grey', 'tuxedo'][c === 0x8a6a48 ? 0 : Math.abs(Math.round(x * 7)) % 3]).rotateY(-Math.PI / 2)), y); return; } K.frame(x, z, ry, () => {
      K.ball(M.matte, c, 0, 0.12, 0, 0.085, 0.13, 0.12); K.ball(M.matte, c, 0, 0.21, 0.05, 0.065, 0.1, 0.06); K.ball(M.matte, c, 0, 0.33, 0.08, 0.06, 0.055, 0.06);
      for (const e of [-1, 1]) { K.cyl(M.matte, c, e * 0.035, 0.39, 0.07, 0.022, 0.05, 0, 0, 'cone'); K.rod(M.matte, c, [e * 0.035, 0.2, 0.09], [e * 0.035, 0, 0.12], 0.02); K.ball(M.glow, 0x9ac850, e * 0.022, 0.335, 0.136, 0.008); }
      K.rod(M.matte, c, [0.05, 0.03, -0.1], [0.2, 0.03, 0.02], 0.02); K.rod(M.matte, c, [0.2, 0.03, 0.02], [0.17, 0.03, 0.13], 0.016);
    }, y); },
    lantern(x, y, z, c = 0xe08a3a, r = 0.17, on = 1) { K.dangle(y + r + 0.3, () => { K.ball(M.glow, C(c).multiplyScalar(0.9 * on), x, y, z, r, r * 0.85); K.cyl(M.matte, 0x2a1810, x, y + r * 0.85, z, r * 0.45, 0.04); K.cyl(M.matte, 0x2a1810, x, y - r * 0.85, z, r * 0.45, 0.04); K.rod(M.matte, 0xb08030, [x, y - r, z], [x, y - r - 0.16, z], 0.012); }); if (on > 0.4) { K.lamp(x, y, z, c, 0.45 * on, 3.6); K.halo(x, y, z, r * 6, c, 0.22 * on); K.streak(x, y, z, c, r * 1.6, 0.35 * on); } },
    // cooking pot on a brazier, steaming
    stockpot(x, y, z, r = 0.24, c = 0x8a9090, steam = 5) { if (WALKING) { // an open pot, sooty at the foot, with boiled-over streaks; soup in it with oil, spring onion and a ladle
      const H = r * 1.6, f = (k) => { const v = Math.sin(k * 127.1 + x * 31.7 + z * 11.3) * 43758.5453; return v - Math.floor(v); };
      K.turned(M.metal, c, x, y, z, [[r * 0.9, 0], [r * 0.99, r * 0.06], [r, r * 0.2], [r, H], [r * 1.05, H + 0.004], [r * 1.05, H + 0.014], [r * 0.97, H + 0.014], [r * 0.95, H - r * 0.2]], { seg: 26, paint: (t, h, q) => { const soot = Math.min(1, h / (r * 0.7)), run = Math.max(0, Math.sin(t * 44 + 2 * Math.sin(t * 13)) - 0.55) * Math.min(1, h / H), k = (0.3 + 0.42 * soot) * (1 - 0.7 * run); return [q.r * k * 1.02, q.g * k, q.b * k * (0.95 - 0.25 * run)]; } });
      K.cyl(M.metal, 0x5e3a18, x, y + H - r * 0.16, z, r * 0.955, 0.004, 0, 0, 'disc');
      for (let k = 0; k < 26; k++) { const a = f(k) * 6.283, d = Math.sqrt(f(k + 40)) * r * 0.84, X = x + Math.cos(a) * d, Z = z + Math.sin(a) * d, Y = y + H - r * 0.16 + 0.003; if (k < 12) K.cyl(M.metal, 0x8e5e22, X, Y, Z, 0.008 + 0.016 * f(k + 80), 0.002, 0, 0, 'disc'); else K.box(M.matte, k % 3 ? 0x5a7a34 : 0x8fa05a, X, Y + 0.002, Z, 0.014, 0.004, 0.007, f(k + 9) * 3); }
      for (const e of [-1, 1]) for (let k = 0; k < 5; k++) { const p = (q) => [x + e * (r + 0.045 * Math.sin(q)), y + H * 0.82, z + 0.05 * Math.cos(q)]; K.rod(M.metal, 0x5c605c, p(k / 5 * PI), p((k + 1) / 5 * PI), 0.007); }
      { const a = f(3) * 2 - 1, q = [x + Math.sin(a) * r * 0.5, y + H - r * 0.14, z + Math.cos(a) * r * 0.5]; K.rod(M.metal, 0x8a8c84, q, [x - Math.sin(a) * r * 1.1, y + H + r * 0.95, z - Math.cos(a) * r * 0.9], 0.007); K.ball(M.metal, 0x7a7c74, q[0], q[1], q[2], 0.05, 0.03, 0.05); }
      if (steam) K.steam(x, y + r * 1.7, z, steam, 0.55, 1.5); return; } K.cyl(M.metal, c, x, y + r * 0.8, z, r, r * 1.6); K.ring(M.metal, 0xb0b4b0, x, y + r * 1.6, z, r, 0, PI / 2); K.cyl(M.matte, 0x4a2c14, x, y + r * 1.6, z, r * 0.93, 0.012); if (steam) K.steam(x, y + r * 1.7, z, steam, 0.55, 1.5); },
    barrier(x, z, w, ry = 0) { K.frame(x, z, ry, () => { K.pic('chevron', PICS.chevron, 360, 60, 0, 0.92, 0.03, w, 0.22, 0, { lit: false, flat: 0xb08a70 }); K.pic('chevron', PICS.chevron, 360, 60, 0, 0.92, -0.03, w, 0.22, PI, { lit: false, flat: 0xb08a70 }); K.box(M.matte, 0x4a3a28, 0, 0.92, 0, w, 0.24, 0.05); K.box(M.matte, 0x6a5a40, 0, 0.5, 0, w, 0.1, 0.04); for (const e of [-1, 1]) for (const s of [-1, 1]) K.rod(M.matte, 0x6a5a40, [e * (w / 2 - 0.12), 1.0, 0], [e * (w / 2 - 0.12), 0, s * 0.28], 0.03); }, 0); },
    // oil hurricane lamp, red for the road, clear for work
    stormLamp(x, y, z, c = 0xff5028) { K.cyl(M.metal, 0x2a2c2a, x, y + 0.05, z, 0.075, 0.1); K.ball(M.glow, C(c).multiplyScalar(1.7), x, y + 0.17, z, 0.05, 0.075); K.cyl(M.metal, 0x2a2c2a, x, y + 0.28, z, 0.06, 0.07, 0, 0, 'taper'); K.ring(M.metal, 0x2a2c2a, x, y + 0.3, z, 0.1); K.lamp(x, y + 0.17, z + 0.02, c, 0.55, 3.2); K.halo(x, y + 0.17, z, 0.9, c, 0.4); K.streak(x, y + 0.17, z, c, 0.16, 0.6); },
    // bamboo scaffold over a wall w wide: standards, ledgers, a few braces, lashings; local z 0 = the wall
    scaffold(x, w, y0, y1, z = 0.55, dx = 1.25, dy = 1.55) {
      const n = Math.max(2, Math.round(w / dx)), v = () => (rnd() - 0.5) * 0.07;
      for (let i = 0; i <= n; i++) { const u = x - w / 2 + i * w / n; K.rod(M.matte, C(BAMBOO).multiplyScalar(0.75 + rnd() * 0.5), [u + v(), y0, z + v()], [u + v(), y1 + rnd() * 0.7, z + v()], 0.042); }
      for (let y = y0 + dy; y < y1; y += dy) { K.rod(M.matte, C(BAMBOO).multiplyScalar(0.75 + rnd() * 0.5), [x - w / 2 - 0.35, y + v(), z + 0.06], [x + w / 2 + 0.35, y + v(), z + 0.06], 0.036); for (let i = 0; i <= n; i++) { const u = x - w / 2 + i * w / n; if (i % 2 === 0) K.rod(M.matte, BAMBOO, [u, y - 0.05, 0], [u, y - 0.05, z + 0.18], 0.03); K.box(M.matte, 0x1c1a16, u, y, z + 0.03, 0.11, 0.09, 0.13); } }
      for (let i = 0; i + 2 <= n; i += 2) K.rod(M.matte, C(BAMBOO).multiplyScalar(0.8), [x - w / 2 + i * w / n, y0 + 0.2, z + 0.1], [x - w / 2 + (i + 2) * w / n, Math.min(y1, y0 + dy * 2.4), z + 0.1], 0.034);
      K.box(M.matte, 0x5c4c34, x, y0 + dy + 0.05, z * 0.5, w, 0.04, z * 0.8);
    },
    netting(x, y0, y1, w, z, c = 0x2f6a54) { const n = Math.ceil(w / 1.2), m = Math.ceil((y1 - y0) / 1.5); for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = x - w / 2 + i * w / n, b = a + w / n, lo = y0 + j * (y1 - y0) / m, hi = lo + (y1 - y0) / m, d = (u, k) => z + 0.09 * Math.sin(u * 2.3 + k * 1.1); K.quad(M.net, C(c).multiplyScalar(0.85 + rnd() * 0.3), [a, lo, d(a, lo)], [b, lo, d(b, lo)], [b, hi, d(b, hi)], [a, hi, d(a, hi)]); } },
    // concertina gate: a lattice you can see through
    lattice(x, z, w, h, c = 0x3c4442) { const n = Math.round(w / 0.17); for (let i = 0; i <= n; i++) K.rod(M.metal, c, [x - w / 2 + i * w / n, 0.03, z], [x - w / 2 + i * w / n, h, z], 0.011); for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) { const a = x - w / 2 + i * w / n, y = h * (j + 0.1) / 4; K.rod(M.metal, c, [a, y, z + 0.012], [a + w / n, y + h / 5, z + 0.012], 0.007); } for (const y of [0.04, h]) K.box(M.metal, c, x, y, z, w, 0.06, 0.07); K.box(M.metal, 0x9a8040, x, 1.05, z + 0.04, 0.1, 0.13, 0.05); },
  };
  return P;
}
export { PI };
