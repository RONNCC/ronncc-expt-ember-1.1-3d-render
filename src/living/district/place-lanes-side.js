// place-lanes-side: the pavements of the side street, x 54..58 and 70..74, z -20..22. The road x 58..70 stays empty.
// The building faces already have painted shop bays, awnings (to 1.2 m out, 3 m up) and blades at their ends;
// here four of the shops come out onto the pavement under those awnings. Nothing south of z 14 (the zebra, its lights
// and the corner where people wait), nothing taller than a crate north of z -12 (a harbour camera passes at z -18).
import { PICS, SW } from './place-lanes-kit.js';
import { WALKING } from './walking.js';

const PI = Math.PI;
const frontPage = (k) => (c, w, h) => { // a folded paper as it lies on the table: masthead, a heading, a picture, columns
  c.fillStyle = '#ddd5c0'; c.fillRect(0, 0, w, h); c.fillStyle = '#1c1812'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '700 22px "WingKeeSign",serif'; c.fillText(['香江報', '新晚報', '星島報'][k], w / 2, 14); c.fillRect(6, 27, w - 12, 2);
  c.fillRect(8, 33, w - 16 - k * 30, 9); const px = [w - 72, 10, w / 2 - 30][k]; c.fillStyle = '#6a655a'; c.fillRect(px, 48, 62, 40); c.fillStyle = '#a49e8e'; c.fillRect(px + 8, 66, 20, 22); c.fillRect(px + 34, 56, 18, 32);
  c.fillStyle = '#4a443a'; for (let x = 10; x < w - 14; x += 24) for (let y = 48, n = 0; y < h - 8; y += 6, n++) if (!(x + 18 > px && x < px + 62 && y < 90)) c.fillRect(x, y, 14 + ((n * 7 + x) % 5), 2.4);
  c.fillStyle = 'rgba(70,48,24,0.14)'; c.fillRect(0, h / 2 - 1, w, 2);
};
export function buildSide(K, P) {
  const { M, rnd, C } = K;
  const west = (z, fn) => K.frame(54.16, z, PI / 2, fn), east = (z, fn) => K.frame(73.84, z, -PI / 2, fn);
  // shop box under the awning: two cheeks, a ceiling board with a tube, a warm floor
  const booth = (w, d, wood, light = 0xffc890, i = 1.2) => {
    for (const e of [-1, 1]) { // cheeks: panel to the waist, posts and a glazed half above, a bill stuck on the outside
      K.box(M.matte, wood, e * w / 2, 0.55, d / 2, 0.07, 1.1, d); for (const q of [0.04, d - 0.04]) K.box(M.matte, wood, e * w / 2, 1.9, q, 0.07, 1.6, 0.08); K.box(M.matte, wood, e * w / 2, 2.6, d / 2, 0.07, 0.2, d); K.box(M.matte, wood, e * w / 2, 1.86, d / 2, 0.04, 0.05, d);
      K.pic('poster' + (e > 0 ? 0 : 2), PICS.poster(e > 0 ? 0 : 2), 180, 252, e * (w / 2 + 0.045), 0.62, d * 0.5, 0.5, 0.7, e * PI / 2, { lit: false, flat: 0xb09468 });
    }
    K.box(M.matte, C(wood).multiplyScalar(0.6), 0, 2.72, d / 2, w, 0.06, d);
    K.box(M.glow, C(light).multiplyScalar(1.6), 0, 2.62, d * 0.62, w * 0.55, 0.04, 0.05);
    for (const u of [-w * 0.3, 0, w * 0.3]) K.lamp(u, 2.45, d * 0.75, light, i, 4.6);
    K.streak(0, 2.3, d, light, 0.6, 0.42); K.halo(0, 2.5, d * 0.7, 2.4, light, 0.22);
    K.pool(0, 0.02, d + 0.5, w * 1.5, 3.4, light, 0.2);
  };
  const blade = (text, z, side, y, h, fg, reach = 0.95) => K.frame(side ? 73.95 : 54.05, z, side ? -PI / 2 : PI / 2, () => { // hanging sign, square to the wall
    K.sign(text, { x: 0, y: y + h / 2, z: reach, w: 0.78, h, ry: PI / 2, kind: 'neon', fg, both: true, light: 0.8 });
    for (const q of [y + 0.12, y + h - 0.12]) K.rod(M.metal, 0x22282a, [0, q, 0], [0, q, reach - 0.38], 0.025);
  });

  // ---- herbal tea: two brass urns, bowls under glass lids ----
  west(9.6, () => {
    booth(4.2, 1.15, 0x2c4a40);
    K.pic('drawers', PICS.drawers, 420, 240, 0, 1.75, 0.1, 4.0, 1.7, 0, { lit: false, flat: 0x80552e }); P.shelf(0, 0.86, 0.18, 3.9, 0.2, 18);
    for (let i = 0; i < 14; i++) for (let j = 0; j < 3; j++) K.box(M.metal, (i + j) % 2 ? 0x3c7a62 : 0x2f6450, -1.86 + i * 0.286, 0.18 + j * 0.27, 1.1, 0.275, 0.26, 0.04);
    K.box(M.matte, 0x1c2a24, 0, 0.45, 0.95, 4.0, 0.88, 0.26); K.box(M.metal, 0xb8b4a4, 0, 0.93, 0.92, 4.1, 0.05, 0.5);
    for (const u of [-1.45, 1.35]) { K.cyl(M.metal, 0xc89a48, u, 1.2, 0.9, 0.22, 0.48); K.ball(M.metal, 0xd8ac58, u, 1.45, 0.9, 0.22, 0.17); K.cyl(M.metal, 0xb0843c, u, 1.66, 0.9, 0.035, 0.1); K.rod(M.metal, 0xb0843c, [u, 1.08, 1.1], [u, 1.05, 1.27], 0.02); K.ring(M.metal, 0xe0b868, u, 1.02, 0.9, 0.225, 0, PI / 2); K.steam(u, 1.75, 0.9, 4, 0.35, 1.1); }
    for (let i = 0; i < 8; i++) { P.bowl(-0.85 + i * 0.24, 0.955, 0.86 + (i % 2) * 0.16, i % 3 ? 0xd8d4c4 : 0x8aa8a0, 0.08); K.box(M.metal, 0x9ab0ac, -0.85 + i * 0.24, 1.022, 0.86 + (i % 2) * 0.16, 0.13, 0.008, 0.13); }
    K.pic('price', PICS.price, 200, 260, -0.2, 2.15, 1.02, 0.5, 0.62, 0, { lit: false, flat: 0xd8ccb0 });
    K.sign('涼茶', { x: 1.72, y: 2.05, z: 1.12, w: 0.42, h: 0.9, kind: 'box', fg: '#7e1d18', bg: '#f0e0b0', d: 0.05, light: 0.3 });
    K.person(0.3, 0.52, 0, 'serve', { coat: 0xc8ccc0, pants: 0x2c3036, hair: 0x3a3634 });
    K.person(0.1, 1.55, PI - 0.2, 'stand', { coat: 0x6a5a4a, pants: 0x2a2c30, hair: 0x1a1816 }); K.person(-0.75, 1.6, PI - 0.7, 'talk', { coat: 0x5a7078, pants: 0x2c2e34, hair: 0x2a2220, h: 0.94 });
    K.solid(0, 0.6, 2.14, 0.58, 2); K.solid(-0.35, 1.58, 0.65, 0.2, 1.6);
  });
  blade('涼茶', 11.6, 0, 3.75, 2.3, '#5fe0b4', 1.35);

  // ---- noodle shop: the kitchen in the window, two tables beside it ----
  west(1.6, () => {
    booth(3.6, 1.15, 0x5a3a28, 0xffc078, 1.4);
    K.pic('shelves2', PICS.shelves(42), 200, 200, -0.85, 1.75, 0.1, 1.7, 1.6, 0, { lit: false, flat: 0xa07848 }); K.pic('shelves3', PICS.shelves(43), 200, 200, 0.85, 1.75, 0.1, 1.7, 1.6, 0, { lit: false, flat: 0xa07848 });
    K.box(M.metal, 0xb8bab0, 0, 0.46, 0.92, 3.5, 0.88, 0.4); K.box(M.metal, 0xd0d2c8, 0, 0.92, 0.9, 3.56, 0.05, 0.5);
    P.stockpot(-1.2, 0.94, 0.88, 0.22, 0xa0a49c, 8); P.stockpot(-0.65, 0.94, 0.88, 0.18, 0x8a7458, 6);
    K.box(M.matte, 0x5a3a24, 1.05, 1.02, 0.9, 1.1, 0.12, 0.4); for (const e of [0.5, 1.6]) K.box(M.metal, 0x8a7850, e, 1.45, 0.9, 0.03, 0.8, 0.4); K.box(M.metal, 0x8a7850, 1.05, 1.86, 0.9, 1.14, 0.05, 0.42);
    K.rod(M.metal, 0xb0b4b0, [0.5, 1.76, 0.92], [1.6, 1.76, 0.92], 0.012);
    if (WALKING) for (let i = 0; i < 4; i++) { // roast ducks hung by the neck: a glazed pear of a body, wings folded to it, legs short, the head hooked over
      const u = 0.66 + i * 0.26, y = 1.35 + (i % 2) * 0.025, skin = [0x74280a, 0x862f0c, 0x6a2208, 0x7e2c0a][i];
      K.turned(M.metal, skin, u, y, 0.92, [[0, 0], [0.044, 0.014], [0.078, 0.066], [0.087, 0.136], [0.072, 0.218], [0.044, 0.29], [0.023, 0.34], [0.017, 0.376]], { seg: 16, soft: true });
      for (const e of [-1, 1]) { K.ball(M.metal, 0x571a06, u + e * 0.072, y + 0.165, 0.932, 0.022, 0.092, 0.044); K.rod(M.metal, 0x6a2208, [u + e * 0.032, y + 0.058, 0.975], [u + e * 0.058, y - 0.016, 0.982], 0.015); K.ball(M.metal, 0x3e1204, u + e * 0.062, y - 0.028, 0.982, 0.013, 0.018, 0.013); }
      K.ball(M.metal, 0xa4521a, u - 0.012, y + 0.13, 0.983, 0.034, 0.07, 0.026); // where the skin blistered gold
      K.rod(M.metal, 0x7a2a0a, [u, y + 0.364, 0.92], [u + 0.022, y + 0.43, 0.92], 0.016); K.rod(M.metal, 0x7a2a0a, [u + 0.022, y + 0.43, 0.92], [u, 1.76, 0.92], 0.012);
      K.ball(M.metal, 0x6a2208, u + 0.03, y + 0.4, 0.95, 0.021, 0.026, 0.021); K.rod(M.metal, 0x9a6a1c, [u + 0.036, y + 0.392, 0.965], [u + 0.05, y + 0.352, 0.98], 0.008);
    } else for (let i = 0; i < 4; i++) { const u = 0.66 + i * 0.26; K.ball(M.metal, 0x9a4a1c, u, 1.5, 0.92, 0.085, 0.14, 0.09); K.rod(M.metal, 0xa85a24, [u, 1.62, 0.92], [u, 1.76, 0.92], 0.022); } // roast ducks
    K.lamp(1.05, 1.75, 1.05, 0xffa850, 0.9, 1.8); K.box(M.glow, C(0xffd090).multiplyScalar(1.5), 1.05, 1.82, 0.98, 0.9, 0.02, 0.03);
    for (let i = 0; i < 5; i++) K.cyl(M.metal, 0xd8d4c4, 0.15, 0.97 + i * 0.045, 0.95, 0.085, 0.04, 0, 0, 'taper');
    for (let i = 0; i < 6; i++) K.quad(M.cloth, 0xe0cc90, [-0.2 + i * 0.07, 1.55, 0.86], [-0.15 + i * 0.07, 1.55, 0.86], [-0.15 + i * 0.07, 1.95, 0.86], [-0.2 + i * 0.07, 1.95, 0.86]);
    K.rod(M.matte, 0x5a3a24, [-0.35, 1.95, 0.86], [0.35, 1.95, 0.86], 0.014);
    K.person(-0.85, 0.5, 0.1, 'cook', { coat: 0xd0d0c4, pants: 0x34363a, hair: 0x1a1816, hat: 0xd8d8d0 }); K.person(0.35, 0.5, -0.2, 'serve', { coat: 0xa8b0a4, pants: 0x34363a, hair: 0x2c2826, h: 0.95 });
    K.person(0.5, 1.6, PI, 'stand', { coat: 0x7a4a48, pants: 0x2e2a30, hair: 0x1a1618, h: 0.94 });
    K.solid(0, 0.6, 1.84, 0.58, 2); K.solid(0.5, 1.6, 0.22, 0.22, 1.6);
  });
  west(-3.0, () => {
    for (const u of [-1.15, 0.95]) {
      P.table(u, 0.62, 0.72, 0.72, 0.72, 0x5a4630, 0x8a7458); P.bowl(u - 0.16, 0.72, 0.66); P.bowl(u + 0.18, 0.72, 0.56); K.cyl(M.metal, 0x9a8a50, u, 0.78, 0.4, 0.035, 0.12); for (let i = 0; i < 5; i++) K.rod(M.matte, 0xb89a60, [u, 0.8, 0.4], [u + (i - 2) * 0.012, 1.0, 0.4 + (i % 2) * 0.02], 0.004);
      for (const e of [-1, 1]) P.stool(u + e * 0.56, 0.62, 0.44, 0x2f5a58);
      K.solid(u, 0.62, 0.8, 0.4, 1.1); K.bulb(u, 2.3, 0.75, { i: 1.1, shade: 0x5a2a1c }); K.wire([u, 3.05, 0.4], [u, 2.4, 0.75], 0, 0.008); K.pool(u, 0.02, 0.8, 2.6, 2.4, 0xffb860, 0.28);
    }
    K.person(-1.71, 0.62, PI / 2, 'eat', { coat: 0x4a5a6a, pants: 0x2a2c30, hair: 0x1c1a18 }); K.person(-0.59, 0.62, -PI / 2, 'eat', { coat: 0x8a7a5a, pants: 0x3a3430, hair: 0x6a6864, h: 0.95 }); K.person(0.39, 0.62, PI / 2, 'sit_talk', { coat: 0x5c6a58, pants: 0x2c2e32, hair: 0x1a1816 }); K.person(1.51, 0.62, -PI / 2, 'eat', { coat: 0x7a5058, pants: 0x342e34, hair: 0x18141a, h: 0.93 });
    K.sign('麵家', { x: 2.3, y: 1.0, z: 0.7, w: 0.5, h: 0.9, ry: PI / 2, fg: '#f2d492', bg: '#7e1d18', both: true }); K.box(M.matte, 0x3a2a1c, 2.3, 0.25, 0.7, 0.06, 0.5, 0.5); K.solid(2.3, 0.7, 0.08, 0.27, 1.4);
  });
  blade('麵家', 3.9, 0, 3.7, 2.4, '#ffb648', 1.45); blade('海景旅館', -3.4, 0, 4.1, 3.4, '#ff6a4a', 1.2);

  // ---- tailor: cloth, a dressed form, the machine by the street ----
  east(9.4, () => {
    booth(4.0, 1.15, 0x4a3a30, 0xffe0b8, WALKING ? 0.7 : 1.15);
    if (!WALKING) K.pic('cloth', PICS.cloth, 400, 220, 0, 1.55, 0.1, 3.8, 2.2, 0, { lit: false, flat: 0x6a4a4a });
    else { // on foot the bolts lie on real shelves
      K.box(M.matte, 0x24180f, 0, 1.5, 0.05, 3.9, 2.4, 0.04); for (const e of [-1, 0, 1]) K.box(M.matte, 0x4a3220, e * 1.93, 1.5, 0.2, 0.05, 2.4, 0.32);
      const dye = [0x7e2f3a, 0x2f4f6a, 0x3c6a58, 0xb8985a, 0x7a5a80, 0xb8ae98, 0x4a4a58, 0x98603a], h = (n) => { const q = Math.sin(n * 127.1) * 43758.5453; return q - Math.floor(q); };
      for (let j = 0; j < 5; j++) { const y = 0.36 + j * 0.56; K.box(M.matte, 0x5a3e28, 0, y - 0.02, 0.2, 3.88, 0.035, 0.34); if (j > 3) break;
        for (let q = 0; q < 4; q++) { const x = -1.42 + q * 0.945 + (q > 1 ? 0.03 : 0), N = 3 + Math.floor(3 * h(j * 31 + q * 7)); let Y = y; for (let i = 0; i < N; i++) { // folded flat and piled, the fold to the front; here and there an end hangs down over the shelf
          const n = j * 97 + q * 23 + i * 7 + 3, t = 0.066 + 0.03 * h(n), w = 0.74 + 0.12 * h(n + 1), c = C(dye[Math.floor(h(n + 3) * 8)]).multiplyScalar(0.36 + 0.22 * h(n + 4)), X = x + 0.05 * (h(n + 2) - 0.5), z = 0.31 + 0.04 * h(n + 5);
          K.box(M.cloth, c, X, Y + t / 2, z - 0.13, w, t, 0.26); K.cyl(M.cloth, c, X, Y + t / 2, z, t / 2, w, 0, PI / 2); K.box(M.matte, 0xb8a888, X + w * 0.5 - 0.09, Y + t / 2, z + t / 2, 0.05, t * 0.55, 0.004);
          if (h(n + 6) > 0.8) { const a = 0.2 + 0.2 * h(n + 7), u = X - w * 0.18, L = 0.12 + Math.min(0.2, i * 0.08); K.skin(M.cloth, c, 9, 5, (m, v) => [u + (m - 0.5) * a * (1 - 0.12 * v), Y + t * 0.5 - v * L, z + t / 2 + 0.006 + 0.012 * Math.sin(m * 14 + n) * v + 0.02 * v], (m, v) => 0.85 + 0.2 * Math.sin(m * 14 + n)); }
          Y += t + 0.003; } } }
    }
    for (const [u, c] of [[-1.5, 0x3a4a5a], [-0.95, 0x7a2f3a]]) {
      K.cyl(M.matte, 0x5a4630, u, 0.42, 0.72, 0.02, 0.84); K.cyl(M.matte, 0x3a2a1c, u, 0.02, 0.72, 0.17, 0.04);
      if (!WALKING) { K.ball(M.cloth, c, u, 1.38, 0.72, 0.21, 0.24, 0.14); K.ball(M.cloth, c, u, 1.08, 0.72, 0.15, 0.22, 0.12); K.cyl(M.cloth, c, u, 0.8, 0.72, 0.24, 0.55, 0, 0, 'cone'); K.cyl(M.matte, 0xb89c70, u, 1.66, 0.72, 0.045, 0.12); K.ball(M.matte, 0x5a4630, u, 1.74, 0.72, 0.03); continue; }
      // on foot: a high-collared dress on a tailor's form, flat front to back, piped in gold (two balls and a cone read as a skittle)
      const SEC = [[0.56, 0.19, 0.14], [0.75, 0.165, 0.12], [0.94, 0.195, 0.14], [1.08, 0.13, 0.095], [1.2, 0.16, 0.115], [1.3, 0.185, 0.14], [1.42, 0.2, 0.11], [1.49, 0.165, 0.085], [1.535, 0.062, 0.056], [1.6, 0.05, 0.048]];
      const at = (a, y, o = 0) => { let k = 0; while (k < SEC.length - 2 && y > SEC[k + 1][0]) k++; const [y0, a0, b0] = SEC[k], [y1, a1, b1] = SEC[k + 1], f = Math.min(1, Math.max(0, (y - y0) / (y1 - y0))); return [u + Math.cos(a) * (a0 + (a1 - a0) * f + o), y, 0.72 + Math.sin(a) * (b0 + (b1 - b0) * f + o)]; };
      K.skin(M.cloth, c, 40, 40, (t, v) => at(-t * 2 * PI, 0.56 + Math.min(1, Math.max(0, v)) * 1.04), (t, v) => 1 - 0.16 * Math.max(0, Math.sin(t * 2 * PI * 7)) * Math.max(0, 1 - v * 2.4));
      const piping = (pts) => { for (let k = 0; k + 1 < pts.length; k++) K.rod(M.matte, 0xd8b45a, pts[k], pts[k + 1], 0.006); };
      for (const y of [0.572, 1.535, 1.598]) piping(Array.from({ length: 25 }, (_, k) => at((k / 24) * 2 * PI, y, 0.003)));
      const flap = Array.from({ length: 9 }, (_, k) => at(PI / 2 + (k / 8) * 1.2, 1.53 - 0.2 * Math.sin((k / 8) * PI / 2), 0.004)); piping(flap);
      for (const k of [1, 4, 7]) K.ball(M.matte, 0xe8c870, flap[k][0], flap[k][1] - 0.006, flap[k][2], 0.012, 0.009, 0.008);
      K.cyl(M.matte, 0x8a6a40, u, 1.615, 0.72, 0.05, 0.03); K.ball(M.matte, 0x5a4630, u, 1.65, 0.72, 0.022); }
    P.table(0.55, 0.85, 1.0, 0.5, 0.74, 0x5a3c24); K.box(M.metal, 0x14181a, 0.55, 0.78, 0.85, 0.42, 0.05, 0.17); K.box(M.metal, 0x14181a, 0.42, 1.0, 0.85, 0.38, 0.07, 0.07); K.box(M.metal, 0x14181a, 0.7, 0.9, 0.85, 0.08, 0.26, 0.08); K.ring(M.metal, 0xa8904c, 0.77, 0.94, 0.85, 0.08, PI / 2); K.box(M.metal, 0x14181a, 0.25, 0.9, 0.85, 0.025, 0.2, 0.025); K.ring(M.metal, 0x1c2022, 0.55, 0.34, 0.85, 0.17); K.quad(M.cloth, 0x3a5a6a, [0.05, 0.42, 1.12], [0.5, 0.4, 1.12], [0.55, 0.77, 0.95], [0.08, 0.77, 0.9]);
    P.stool(0.5, 0.38, 0.46, 0x4a3420); K.person(0.5, 0.38, 0, 'mend', { coat: 0xc8c4b4, pants: 0x34363c, hair: 0x5a5654 }, { seat: 0.48 });
    for (let i = 0; i < 6; i++) K.cyl(M.cloth, [0x7e2f3a, 0x2f4f6a, 0xc8a860, 0x3c6a58, 0x8a6a90, 0xd8ccb4][i], 1.55 + (i % 2) * 0.13, 0.5 + 0.02 * i, 0.4 + i * 0.12, 0.055, 1.0, 0.06, 0);
    K.person(-0.3, 1.5, PI + 0.6, 'stand', { coat: 0x5a6a7a, pants: 0x2a2a30, hair: 0x1c1614, h: 0.94 }); K.person(-1.0, 1.62, PI - 0.5, 'talk', { coat: 0x46544e, pants: 0x26282c, hair: 0x1a1816 });
    K.solid(0, 0.6, 2.04, 0.58, 2); K.solid(-0.65, 1.56, 0.6, 0.22, 1.6);
    K.sign('新華綢緞', { x: 0, y: 2.5, z: 1.18, w: 2.2, h: 0.36, fg: '#f0d890', bg: '#26343c', d: 0.05 });
  });
  blade('綢緞', 7.2, 1, 3.8, 2.3, '#ffd268', 1.4);

  // ---- stationer: paper lanterns, racks of papers and exercise books ----
  east(1.2, () => {
    booth(4.0, 1.15, 0x3a4c58, 0xffd8a0, 1.2);
    K.pic('shelves0', PICS.shelves(40), 200, 200, -1.0, 1.6, 0.1, 1.9, 2.0, 0, { lit: false, flat: 0xa08858 }); K.pic('shelves3', PICS.shelves(43), 200, 200, 1.0, 1.6, 0.1, 1.9, 2.0, 0, { lit: false, flat: 0xa08858 });
    K.box(M.matte, 0x4a3826, 0.5, 0.42, 0.92, 2.4, 0.84, 0.36); K.box(M.matte, 0x7a6240, 0.5, 0.86, 0.9, 2.5, 0.04, 0.46);
    for (let i = 0; i < 11; i++) for (let j = 0; j < 2; j++) { const n = 1 + (rnd() * 4 | 0), x = -0.6 + i * 0.22, z = 0.8 + j * 0.2, ry = rnd() * 0.2 - 0.1, q = (i * 3 + j) % 5;
      if (!WALKING) { K.box(M.matte, [0xd8d0b8, 0x8c3a30, 0x3a5a7a, 0x3c6a58, 0xc8a860][q], x, 0.88 + n * 0.018, z, 0.17, n * 0.036, 0.15, ry); continue; }
      const name = ['香茶', '米餅', '大藥', '金記', '涼茶'][(q + j * 2) % 5], uv = K.atlas.cell(`packet${name}`, 116, 52, (c, w, h) => { c.fillStyle = '#ded4ba'; c.fillRect(0, 0, w, h); c.strokeStyle = '#8c2a1c'; c.lineWidth = 3; c.strokeRect(4, 4, w - 8, h - 8); c.fillStyle = '#8c2a1c'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '700 32px "WingKeeSign",serif'; c.fillText(name, w / 2, h / 2 + 1); });
      for (let k = 0; k < n; k++) { const a = ry + (k % 2 ? 0.07 : -0.05) * (k > 0), y = 0.88 + k * 0.036 + 0.017; // on foot: packets one on another, each in its paper with the maker's label (as one block they read as toy bricks)
        K.box(M.matte, [0xc8bea4, 0x8a4034, 0x4c6476, 0x48624e, 0xb29450][q], x, y, z, 0.17, 0.032, 0.15, a);
        K.plane(M.paint, 0xc8c0ac, x + Math.sin(a) * 0.0765, y, z + Math.cos(a) * 0.0765, 0.085, 0.026, a, 0, uv);
        if (k === n - 1) K.plane(M.paint, 0xc8c0ac, x, y + 0.017, z, 0.13, 0.085, a, -PI / 2, uv); } }
    for (let i = 0; i < 6; i++) P.lantern(-1.7 + i * 0.66, 2.36 - (i % 2) * 0.12, 1.1, [0xe8a048, 0xd86a40, 0xc8c070, 0xe89050, 0x7ab8a0, 0xe0a860][i], 0.14, i % 2 ? 0.7 : 1);
    K.frame(-1.35, 0.95, 0, () => { for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) K.pic(`poster${(i + j) % 4}`, PICS.poster((i + j) % 4), 180, 252, -0.42 + i * 0.28, 0.4 + j * 0.36, 0.06 - j * 0.05, 0.25, 0.32, 0, { lit: false, flat: 0xb8a888 }); K.box(M.matte, 0x5a4630, 0, 0.95, -0.12, 1.2, 1.6, 0.04, 0, -0.1); }, 0);
    K.person(0.7, 0.5, 0, 'serve', { coat: 0x6a7a88, pants: 0x34343a, hair: 0x1c181a, h: 0.94 });
    K.person(0.35, 1.5, PI + 0.2, 'stand', { coat: 0x8a4a3a, pants: 0x3a4a5a, hair: 0x18141a, h: 0.7 }); K.person(0.95, 1.55, PI - 0.2, 'stand', { coat: 0x4a5a58, pants: 0x2a2c30, hair: 0x201c1a, h: 0.95 });
    K.person(-1.5, 1.5, PI, 'phone', { coat: 0x5a5a52, pants: 0x2a2a2c, hair: 0x7a7876 });
    K.solid(0, 0.6, 2.04, 0.58, 2); K.solid(0.65, 1.52, 0.52, 0.2, 1.4); K.solid(-1.5, 1.5, 0.22, 0.2, 1.6);
    K.sign('南華紙鋪', { x: 0.6, y: 2.72, z: 1.2, w: 2.0, h: 0.34, fg: '#efe3c8', bg: '#24424c', d: 0.05 });
  });
  blade('紙鋪', -1.2, 1, 3.8, 2.3, '#6ad0e8', 1.35); blade('藥房', -5.6, 1, 3.7, 2.2, '#5fe0b4', 1.3);

  // ---- north ends: small trades on the ground ----
  west(-7.6, () => { P.goods(-0.9, 0, 0.4, 0xd88430, 0.7, 0.5, 18); P.goods(-0.1, 0, 0.42, 0x8aa040, 0.7, 0.5, 18, 0.06); P.goods(0.7, 0, 0.4, 0xb03a2c, 0.7, 0.5, 18, 0.05); P.goods(-0.5, 0.26, 0.2, 0xc8b050, 0.6, 0.4, 12); P.stormLamp(0.3, 0.27, 0.24, 0xffc070); P.stool(1.45, 0.5, 0.36); K.person(1.45, 0.5, 0.2, 'sit', { coat: 0x5a6a5c, pants: 0x2a2a2c, hair: 0x5a5856, hat: 0xb09a60, h: 0.93 }, { seat: 0.38 }); K.solid(0.2, 0.42, 1.55, 0.36, 1); K.pool(0, 0.02, 0.8, 3, 2.4, 0xffb868, 0.25); });
  east(-5.6, () => { P.litDoor(-1.6, 0, { id: 0, bead: true, w: 0.9 }); K.box(M.matte, 0x5a4630, 0.4, 0.5, 0.45, 1.3, 0.06, 0.6); for (const e of [-1, 1]) K.box(M.matte, 0x4a3826, 0.4 + e * 0.58, 0.25, 0.45, 0.05, 0.5, 0.5); for (let i = 0; i < 12; i++) K.box(M.matte, [0xc8c4b0, 0xb0ac98, 0xd8d0b8][i % 3], -0.1 + (i % 4) * 0.33, 0.55 + (i % 3) * 0.012, 0.28 + (i % 3) * 0.17, 0.28, 0.03, 0.15); if (WALKING) for (let i = 0; i < 12; i++) { const uv = K.atlas.cell(`fold${i % 3}`, 196, 104, frontPage(i % 3)); K.plane(M.paint, uv ? 0xd8d0bc : 0xc8c0a8, -0.1 + (i % 4) * 0.33, 0.5665 + (i % 3) * 0.012, 0.28 + (i % 3) * 0.17, 0.27, 0.143, 0, -PI / 2, uv); } /* each bundle shows its front page */ K.bulb(0.4, 1.9, 0.5, { i: 1.1, shade: 0x2c4a58 }); K.rod(M.matte, 0x4a3826, [1.0, 0, 0.2], [1.0, 1.95, 0.2], 0.02); K.rod(M.matte, 0x4a3826, [1.0, 1.95, 0.2], [0.4, 2.0, 0.5], 0.014); P.stool(0.4, 0.05, 0.4); K.person(0.5, 0.1, 0, 'sit_read', { coat: 0x4a4e58, pants: 0x2a2a2c, hair: 0x8a8886 }, { seat: 0.42 }); K.solid(0.4, 0.4, 0.7, 0.42, 1); K.solid(-1.6, 0.22, 0.6, 0.22, 0.13); K.pool(0.4, 0.02, 0.8, 2.6, 2.4, 0xffc070, 0.26); });

  // ---- along the kerbs: bicycles, a handcart, a hydrant; at least 1.8 m left beside them ----
  for (const [x, z, ry, c] of [[57.45, 6.1, PI / 2 + 0.1, 0x1e3230], [57.4, 4.3, PI / 2 - 0.08, 0x3a2420], [57.42, -5.6, PI / 2, 0x26302a], [70.62, 5.2, PI / 2 + 0.06, 0x2a3440], [70.6, 3.6, PI / 2 - 0.1, 0x3a2c1c], [70.6, -7.6, PI / 2, 0x1e2a30]]) { P.bicycle(x, z, ry, c); K.solid(0, 0, 0, 0); K.colliders.pop(); K.colliders.push({ type: 'box', center: [x, SW + 0.5, z], half: [0.26, 0.5, 0.85], rotY: 0 }); }
  K.frame(57.3, -1.4, PI / 2, () => { // handcart with sacks, shafts resting on the ground
    K.box(M.matte, 0x5a4630, 0, 0.62, 0, 1.5, 0.06, 0.66); for (const e of [-1, 1]) { K.box(M.matte, 0x6a5438, 0, 0.76, e * 0.33, 1.5, 0.2, 0.04); K.ring(M.metal, 0x2a2420, 0.1, 0.36, e * 0.4, 0.36); for (let i = 0; i < 4; i++) { const a = i * PI / 4; K.rod(M.matte, 0x4a3420, [0.1 + Math.cos(a) * 0.35, 0.36 + Math.sin(a) * 0.35, e * 0.4], [0.1 - Math.cos(a) * 0.35, 0.36 - Math.sin(a) * 0.35, e * 0.4], 0.016); } K.rod(M.matte, 0x6a5438, [0.7, 0.62, e * 0.28], [1.6, 0.1, e * 0.24], 0.024); }
    P.sack(-0.45, 0.66, 0, 0xa89a78, 0.24); P.sack(0.05, 0.66, 0.05, 0x9a8e70, 0.23); P.sack(-0.2, 1.0, 0, 0xb0a484, 0.22); K.solid(0.15, 0, 1.4, 0.42, 1.2);
  });
  K.frame(57.55, 12.9, PI / 2, () => { K.cyl(M.metal, 0x8a2a20, 0, 0.3, 0, 0.1, 0.6); K.ball(M.metal, 0x8a2a20, 0, 0.62, 0, 0.11); K.rod(M.metal, 0x8a2a20, [-0.17, 0.42, 0], [0.17, 0.42, 0], 0.045); K.solid(0, 0, 0.12, 0.12, 0.7); });
  K.person(71.2, -9.5, 0, 'push_cart', { coat: 0x6a6450, pants: 0x2c2a28, hair: 0x1a1816, hat: 0xb09a60 }, { path: [[71.55, -13.5], [71.55, 13.0]] });
  K.person(56.4, 14.6, 0, 'umbrella', { coat: 0x3c4a50, pants: 0x24262a, hair: 0x1a1816, umbrella: 0x2c4a48 });

  const l = new K.THREE.PointLight(0xffbe80, 10, 9, 2); l.position.set(56.0, 2.5, 5.4); l.name = 'lanes.side.light'; K.lights.push(l);
}
