// place-lanes-alley: the alley x 36..40, z -20..22, the short way from the main road to the harbour.
// Everything that takes floor space stands on the east side (x > 38.2), so the way through runs along x 36.5..38.1;
// the west wall only has things that stick out less than 0.55 m.
import { PICS, SW } from './place-lanes-kit.js';
import { WALKING } from './walking.js';

const PI = Math.PI;
export function buildAlley(K, P) {
  const { M, rnd, C } = K;
  // Skins over the two building sides (their own doors and windows are flat); 0.2 m proud, up to the string course. Each side is
  // four or five house fronts, each limewashed its own colour over a painted dado, with real doorways let into the skin.
  const W = 36.2, E = 39.8;
  const FRONTS = [[22, 0xa9a08a, 0x5c6a5e], [17.55, 0xb3ab98, 0x6a5a48], [10.2, 0x95a094, 0x4e5f5c], [1.0, 0xaa9478, 0x6b5a4c], [-5.6, 0xa3a290, 0x55605a], [-10, 0, 0]];
  const FRONTE = [[22, 0x8d9a90, 0x4c5c58], [17.4, 0xa8a48c, 0x5f6a5c], [12.2, 0x9c9282, 0x5a4c42], [8.0, 0x8b9890, 0x475855], [-2.1, 0xa39a80, 0x64584a], [-10, 0, 0]];
  const HOLEW = [[13.6, 0.95], [4.42, 0.86], [-3.6, 1.0]], HOLEE = [[18.1, 0.9], [12.75, 0.84], [8.78, 0.86], [4.7, 0.85]]; // z of the doorway, its width
  for (const [x, ry, fronts, holes] of [[W, PI / 2, FRONTS, HOLEW], [E, -PI / 2, FRONTE, HOLEE]]) {
    const s = Math.sign(Math.sin(ry)), H = 3.36, DADO = 1.18, DOOR = 2.27;
    const skin = (c, z0, z1, y0, y1) => { if (z0 - z1 > 0.02) K.sheet(M.plaster, c, x, SW + (y0 + y1) / 2, (z0 + z1) / 2, z0 - z1, y1 - y0, ry, 0, 0.4); };
    for (let i = 0; i + 1 < fronts.length; i++) {
      const [z0, lime, dado] = fronts[i], wall = WALKING ? C(lime).multiplyScalar(0.78) : lime, z1 = fronts[i + 1][0], cut = holes.filter(([z]) => z < z0 && z > z1).sort((a, b) => b[0] - a[0]);
      let z = z0; for (const [hz, hw] of [...cut, [null, 0]]) { const e = hz === null ? z1 : hz + hw / 2; skin(dado, z, e, 0, DADO); if (z - e > 0.02) K.sheet(M.plaster, 0x2c332e, x + s * 0.004, SW + DADO, (z + e) / 2, z - e, 0.035, ry, 0, 0.4); skin(wall, z, e, DADO, hz === null && !cut.length ? H : DOOR); if (hz !== null) z = hz - hw / 2; }
      if (cut.length) skin(wall, z0, z1, DOOR, H);
      if (i) for (let k = 0; k < 8; k++) K.box(M.stone, C(0x7a786c).multiplyScalar(0.9 + 0.2 * rnd()), x + s * 0.03, SW + 0.21 + k * 0.42, z0, 0.1, 0.42, k % 2 ? 0.2 : 0.23);           // party wall
    }
    K.frame(x, 6, ry, () => {
      K.course(0x8a887c, -16, 16, 3.42, -0.09, 0.14, 0.32); K.course(0x75736a, -16, 16, 3.33, 0.0, 0.05, 0.1); K.course(0x5f5e54, -16, 16, 0.07, 0.02, 0.14, 0.06); // string course closing the skin, kerb
      for (let u = -15.6; u < 16; u += 0.9 + rnd() * 1.7) K.stain(u, 3.36, 0, 0.45 + rnd() * 0.5, 0.8 + rnd() * rnd() * 3.4, 0.45 + rnd() * 0.55); // it drips
    });
    for (const z of [22, -10]) for (let k = 0; k < 9; k++) { const w = k % 2 ? 0.3 : 0.34; K.box(M.stone, C(0x9a988a).multiplyScalar(0.88 + 0.24 * rnd()), x - s * (0.25 - w / 2), 0.195 + k * 0.39, z + (z > 0 ? -0.12 : 0.12), w, 0.38, w - 0.04); } // quoins at the mouths
    K.colliders.push({ type: 'box', center: [x - s * 0.1, 1.7, 6], half: [0.1, 1.7, 16], rotY: 0 });
  }
  K.sheet(M.setts, 0x7c8488, 38, SW + 0.008, 1, 3.98, 42, 0, -PI / 2, 0.5);           // wet setts, end to end
  for (let k = 0; k < 14; k++) K.box(M.metal, 0x23292b, 38.0, SW + 0.011, -18.4 + k * 2.98, 0.07, 0.026, 2.97);                   // gutter down the middle

  const west = (z, fn) => K.frame(W, z, PI / 2, fn), east = (z, fn) => K.frame(E, z, -PI / 2, fn);

  // ---- mouth on the main road: board across the top, lamps ----
  K.frame(38, 21.6, 0, () => {
    K.sign('永興茶樓', { x: 0, y: 3.55, z: 0.1, w: 2.6, h: 0.72, kind: 'neon', fg: '#5fe0b4', both: true, light: 0.8 });
    for (const e of [-1, 1]) K.rod(M.metal, 0x22282a, [e * 1.0, 3.9, 0.1], [e * 1.7, 4.7, 0], 0.02);
    K.rod(M.metal, 0x22282a, [-1.85, 3.55, 0.05], [1.85, 3.55, 0.05], 0.03);
  });

  // ---- west wall, south to north ----
  west(19.4, () => { P.shutter(0, 0, 1.9, 2.2, 0x55706a); P.posters(1.35, 1.6, 0, 2); K.sign('押店', { x: -1.5, y: 2.75, z: 0.55, w: 0.6, h: 1.1, ry: PI / 2, kind: 'neon', fg: '#ff6a4a', both: true }); K.rod(M.metal, 0x22282a, [-1.5, 3.35, 0], [-1.5, 3.35, 0.9], 0.02); });
  west(16.4, () => { P.meters(0.9, 1.75, 0); P.pipe(1.75, 0, 3.3); P.pot(-0.2, 0, 0.2); P.pot(-0.55, 0, 0.2, 0.1, 0x5a7a40); P.pot(0.15, 0, 0.18, 0.1); P.bucket(-1.0, 0, 0.22); });
  west(13.6, () => { P.litDoor(0, 0, { id: 0, bead: true, deep: 0.17 }); K.solid(0, 0.22, 0.62, 0.22, 0.13); });
  west(11.2, () => { // household shrine: a small red glow at the foot of the wall
    K.box(M.matte, 0x7a2018, 0, 0.3, 0.12, 0.42, 0.56, 0.24); K.box(M.glow, C(0xff7a40).multiplyScalar(0.8), 0, 0.3, 0.235, 0.3, 0.36, 0.012); K.sign('平安', { x: 0, y: 0.72, z: 0.1, w: 0.44, h: 0.2, fg: '#f0c860', bg: '#7e1d18', d: 0.03 });
    for (const e of [-0.06, 0, 0.06]) K.rod(M.matte, 0xb87848, [e, 0.12, 0.27], [e, 0.32, 0.27], 0.004); K.steam(0, 0.32, 0.27, 3, 0.12, 0.9, 0x9a968c, 0.16);
    K.lamp(0, 0.3, 0.45, 0xff5a30, 0.6, 2.4); K.pool(0, 0.03, 0.5, 1.3, 1.1, 0xff5a30, 0.3); P.pipe(1.0, 0, 3.3, 0.08, 0.04, 0x5c4c40); P.hpipe(-1.4, 1.0, 2.6);
  });
  west(8.3, () => { P.window(0, 1.75, 0, 1.1, 1.1, { id: 1, lit: 0.75 }); P.crate(0.15, 0, 0.26, 0.6, 0.34, 0.4); P.crate(0.1, 0.34, 0.25, 0.56, 0.32, 0.38, 0.1); K.solid(0.12, 0.25, 0.34, 0.24, 0.7); });
  west(5.6, () => { P.posters(-0.7, 1.55, 0, 3); P.hpipe(-2, 2, 2.75, 0.09, 0.045, 0x4a5450); P.hpipe(-2, 2, 2.62, 0.09, 0.03, 0x6a5040); P.pipe(1.82, 0, 3.3, 0.09, 0.07, 0x2e3634); });
  west(4.42, () => { P.recess(0, 0.86, 2.15, 0x4a3a2c); K.sign('五', { x: 0.62, y: 1.75, z: 0.03, w: 0.18, h: 0.2, fg: '#e8dcc0', bg: '#2c4a40', d: 0.02 }); });
  west(2.6, () => { P.shutter(0, 0, 1.7, 2.2, 0x6c6a58, 0.0); K.sign('廣生米酒', { x: 0, y: 2.72, z: 0.14, w: 1.8, h: 0.44, fg: '#e8dcc0', bg: '#2c4a40' }); K.bulb(0, 3.05, 0.4, { i: 0.7 }); K.rod(M.metal, 0x22282a, [0, 3.15, 0], [0, 3.15, 0.4], 0.012); });
  west(-0.6, () => { for (let i = 0; i < 3; i++) P.basket(-0.5 + i * 0.5, 0, 0.27, 0.22, 0.26); P.basket(-0.25, 0.27, 0.27, 0.2, 0.24); K.rod(M.matte, 0x8a7448, [0.95, 0, 0.3], [1.0, 1.5, 0.03], 0.014); K.cyl(M.matte, 0x9a8450, 0.94, 0.14, 0.3, 0.11, 0.3, 0.1, 0, 'cone'); P.window(0, 2.0, 0, 0.9, 0.8, { id: 2, lit: 0.45 }); K.solid(0, 0.26, 0.75, 0.24, 0.5); });
  west(-3.6, () => { P.litDoor(0, 0, { id: 1, w: 1.0, c: 0xffa850, deep: 0.17, bead: true }); K.solid(0, 0.22, 0.65, 0.22, 0.13); P.cat(0.62, 0.0, 0.5, 0.5, 0x2a2622); K.person(-0.22, 0.42, 0, 'sit', { coat: 0x7a8a78, pants: 0x2c2c30, hair: 0x8a8a88, h: 0.93 }, { seat: 0.16 }); K.solid(-0.22, 0.45, 0.25, 0.28, 0.9); P.pot(1.0, 0, 0.25, 0.14); });
  west(-6.4, () => { P.meters(-0.4, 1.6, 0); P.pipe(0.6, 0, 3.3, 0.09, 0.06); P.pipe(0.78, 0, 3.3, 0.07, 0.035, 0x6a4a38); P.sack(-0.5, 0, 0.28); P.sack(-0.95, 0, 0.27, 0x8c8468); P.sack(-0.7, 0.34, 0.26, 0x9a8e70, 0.2); K.solid(-0.72, 0.27, 0.45, 0.25, 0.7); });
  west(-8.8, () => { K.sign('海記', { x: 0, y: 2.5, z: 0.5, w: 0.55, h: 1.0, ry: PI / 2, kind: 'neon', fg: '#58c8dc', both: true }); K.rod(M.metal, 0x22282a, [0, 3.05, 0], [0, 3.05, 0.85], 0.02); P.window(-0.2, 1.65, 0, 0.8, 0.9, { id: 3, lit: 0.6 }); });

  // ---- east side: the barber ----
  east(15, () => {
    P.tinRoof(0, 2.75, 0, 3.0, 1.35, 0x5e7068);
    for (let i = 0; i < 9; i++) for (let j = 0; j < 5; j++) K.box(M.metal, (i + j) % 2 ? 0xa8b8b0 : 0x6c8c84, -1.2 + i * 0.3, 0.16 + j * 0.2, 0.012, 0.29, 0.19, 0.012); // tiled dado
    K.box(M.matte, 0x5a3c24, 0, 1.62, 0.03, 1.3, 0.94, 0.05); if (WALKING) K.pic('mirror', PICS.mirror, 320, 220, 0, 1.62, 0.06, 1.18, 0.82, 0, { tint: 0xc8d4d0, dim: 0.8, flat: 0x6c7c74 }); else K.pic('room4', PICS.room(9), 220, 220, 0, 1.62, 0.06, 1.18, 0.82, 0, { tint: 0x9ab0b0, dim: 0.85, flat: 0x7c9494 }); // mirror
    P.shelf(0, 1.06, 0.13, 1.4, 0.22, 9); K.rod(M.metal, WALKING ? 0x8c7644 : 0x9aa0a0, [WALKING ? 0.76 : 0.8, 1.35, 0.1], [WALKING ? 1.34 : 1.3, 1.35, 0.1], WALKING ? 0.012 : 0.01); if (WALKING) for (const u of [0.79, 1.31]) { K.rod(M.metal, 0x8c7644, [u, 1.35, 0], [u, 1.35, 0.1], 0.01); K.cyl(M.metal, 0x7a6638, u, 1.35, 0.012, 0.035, 0.012, PI / 2); K.ball(M.metal, 0x8c7644, u + (u < 1 ? -0.035 : 0.035), 1.35, 0.1, 0.034, 0.034, 0.034); }
    if (WALKING) for (const [u, c, l] of [[0.93, 0x9a9484, 0.5], [1.16, 0x6f8686, 0.42]]) for (const f of [0, 1]) K.skin(M.cloth, c, 12, 8, (p, v) => { const t = f ? 1 - p : p; return [u + (t - 0.5) * (0.19 - 0.03 * v), 1.365 - v * (f ? l * 0.7 : l), (f ? 0.07 : 0.115) + 0.013 * Math.sin(t * 15 + u * 9) * (0.3 + v)]; }); // towels over the rail, in folds
    else for (const [u, c] of [[0.92, 0xd8d4c4], [1.14, 0xa8c0c0]]) K.quad(M.cloth, c, [u - 0.1, 0.92, 0.12], [u + 0.1, 0.92, 0.12], [u + 0.1, 1.36, 0.11], [u - 0.1, 1.36, 0.11]);
    K.frame(0, 0.86, PI, () => { // chair facing the mirror
      K.cyl(M.metal, 0x9aa0a0, 0, 0.04, 0, 0.27, 0.08); K.cyl(M.metal, 0xb0b4b0, 0, 0.24, 0, 0.06, 0.34); K.box(M.matte, 0x7a2a20, 0, 0.47, 0, 0.52, 0.12, 0.5); if (WALKING) { // a padded back with a rounded top and a rolled headrest on two pins
        for (const f of [0, 1]) K.skin(M.matte, 0x7a2a20, 16, 10, (p, v) => { const a = (f ? 1 - p : p) * 2 - 1, pad = 0.008 + 0.045 * Math.sqrt(Math.max(0, 1 - a * a)) * Math.sin(Math.PI * (0.08 + 0.84 * v)); return [a * 0.24 * (1 - 0.12 * v * v), 0.53 + v * 0.66 - 0.08 * v * a ** 4, -0.27 - 0.09 * v + (f ? pad : -pad)]; });
        for (const e of [-0.07, 0.07]) K.rod(M.metal, 0xc0c4bc, [e, 1.17, -0.355], [e, 1.27, -0.365], 0.008); K.ball(M.matte, 0x7a2a20, 0, 1.29, -0.365, 0.14, 0.06, 0.05);
      } else { K.box(M.matte, 0x7a2a20, 0, 0.86, -0.27, 0.48, 0.66, 0.1, 0, -0.14); K.box(M.matte, 0x7a2a20, 0, 1.26, -0.34, 0.26, 0.14, 0.09); }
      for (const e of [-1, 1]) { K.box(M.metal, 0xc0c4bc, e * 0.29, 0.68, 0, 0.06, 0.05, 0.46); K.rod(M.metal, 0xc0c4bc, [e * 0.29, 0.45, 0.18], [e * 0.29, 0.68, 0.18], 0.018); } K.box(M.metal, 0x9aa0a0, 0, 0.16, 0.42, 0.4, 0.03, 0.2);
    }, 0);
    K.person(0, 0.9, PI, 'sit', { coat: 0xd8d4c8, pants: 0x2c3036, hair: 0x1a1614 }, { seat: 0.53 });
    K.person(0.42, 1.3, PI + 0.35, 'serve', { coat: 0xc8ccc4, pants: 0x33363c, hair: 0x4a4844 });
    K.solid(0.12, 0.8, 0.6, 0.72, 1.3);
    K.box(M.matte, 0x4a5a50, -1.35, 0.42, 0.3, 0.34, 0.05, 0.9); P.stool(-1.35, 0.35, 0.42); K.person(-1.36, 0.36, 0.35, 'sit_read', { coat: 0x4a5a6a, pants: 0x2a2a2e, hair: 0x1c1a18 }, { seat: 0.44 }); K.solid(-1.36, 0.45, 0.28, 0.42, 1.2);
    if (WALKING) { // on foot the pole is round: old white glass, three painted bands winding up it, brass caps with a knob, brackets to the wall
      const x = 1.62, z = 0.2, R = 0.072, turn = 2.6, y0 = 1.32, y1 = 2.08, at = (a, y, r) => [x + Math.sin(a) * r, y, z + Math.cos(a) * r], wear = (y) => 1 - 0.03 * Math.abs(Math.sin(y * 37));
      K.skin(M.metal, 0x8d8878, 32, 2, (u, v) => at(u * 2 * PI, y0 + v * (y1 - y0), R));
      [[0x7a2018, 0], [0x23405a, 1 / 3], [0x7a2018, 2 / 3]].forEach(([c, q]) => K.skin(M.metal, c, 3, 90, (u, v) => { const w = 0.135, y = y0 + v * (y1 - y0); return at((q + v * turn + u * w) * 2 * PI, y, R * 1.022 + 0.0006 * wear(y)); }));
      for (const e of [-1, 1]) { const y = e < 0 ? y0 : y1; K.cyl(M.metal, 0x7a6638, x, y, z, 0.092, 0.05); K.cyl(M.metal, 0x8c7644, x, y + e * 0.035, z, 0.078, 0.03); K.ball(M.metal, 0x8c7644, x, y + e * 0.075, z, 0.075, 0.075, 0.075); K.box(M.metal, 0x3a3e3c, x, y, 0.08, 0.05, 0.03, 0.18); K.box(M.metal, 0x3a3e3c, x, y, 0.02, 0.12, 0.14, 0.02); }
    } else {
      for (const e of [-1, 1]) { const x = 1.62; K.cyl(M.metal, 0xb0b4b0, x, 1.7 + e * 0.42, 0.2, 0.1, 0.08); } K.frame(1.62, 0.2, 0, () => { for (let a = 0; a < 4; a++) K.pic('stripes', PICS.stripes, 60, 240, Math.sin(a * PI / 2) * 0.07, 1.7, Math.cos(a * PI / 2) * 0.07, 0.14, 0.78, a * PI / 2, { dim: 0.8, flat: 0xb08a88 }); }, 0);
    } K.lamp(1.62, 1.7, 0.5, 0xffe0d0, 0.4, 2.5);
    K.sign('新華理髮', { x: 0, y: 3.12, z: 0.2, w: 2.1, h: 0.5, kind: 'box', fg: '#5a1a14', bg: '#e8d8ac', light: 0.5 });
    K.wire([0, 3.0, 0], [0, 2.42, 0.95], 0, 0.008); K.bulb(0, 2.32, 0.95, { shade: 0x3c5a50, i: WALKING ? 0.5 : 1.3 }); K.pool(0, 0.03, 0.9, 3.4, 2.8, 0xffc070, 0.32); K.pool(0, 1.6, 0.03, 3.6, 2.6, 0xffc890, WALKING ? 0.05 : 0.14, 0, 0);
  });

  // ---- the shoe mender under his board ----
  east(10.9, () => {
    K.box(M.matte, 0x55422c, 0, 1.55, 0.05, 1.5, 1.0, 0.06);
    for (let j = 0; j < 3; j++) for (let i = 0; i < 6; i++) { const x = -0.62 + i * 0.25, y = 1.9 - j * 0.33; if (WALKING) continue; K.box(M.matte, [0x2a1a12, 0x5a3420, 0x14120f, 0x7a5a3a][(i * 2 + j) % 4], x, y, 0.14, 0.085, 0.24, 0.07); K.box(M.matte, 0x14100c, x, y - 0.1, 0.17, 0.09, 0.05, 0.12); }
    if (WALKING) { // on foot: real pigeonholes, and in each a polished shoe seen from the side (as blocks they read as nothing)
      for (let j = 0; j < 3; j++) K.box(M.matte, 0x6e5434, 0, 1.815 - j * 0.33, 0.14, 1.5, 0.02, 0.14);
      for (let i = 0; i < 7; i++) K.box(M.matte, 0x4a3820, Math.min(0.745, -0.725 + i * 0.25), 1.55, 0.13, 0.014, 1.0, 0.12);
      for (let j = 0; j < 3; j++) for (let i = 0; i < 6; i++) { const x = -0.652 + i * 0.25, y = 1.825 - j * 0.33, c = [0x3a1e10, 0x7a3e1c, 0x24201e, 0x8a6034][(i * 2 + j) % 4];
        for (const [dx, z] of (i + j * 2) % 3 === 0 ? [[0.012, 0.112], [-0.004, 0.172]] : [[0, 0.155]]) { const u = x + dx;
          K.box(M.matte, 0x9a7a4c, u - 0.008, y + 0.007, z, 0.118, 0.012, 0.05); K.box(M.matte, 0x2a1c10, u + 0.036, y + 0.004, z, 0.036, 0.018, 0.052);
          K.ball(M.metal, c, u - 0.036, y + 0.027, z, 0.034, 0.02, 0.027); K.ball(M.metal, c, u - 0.008, y + 0.034, z, 0.036, 0.027, 0.028); K.ball(M.metal, c, u + 0.031, y + 0.043, z, 0.03, 0.036, 0.029);
          K.ball(M.matte, 0x0c0806, u + 0.03, y + 0.074, z, 0.022, 0.007, 0.021); for (const e of [-0.012, 0.002]) K.rod(M.matte, 0xc8b890, [u + e - 0.006, y + 0.055, z + 0.018], [u + e + 0.006, y + 0.066, z + 0.012], 0.003);
        }
      }
    }
    if (WALKING) for (let j = 0; j < 3; j++) for (let i = 0; i < 6; i++) { // on foot: each hole holds somebody's job beside the first thing in it, with its paper ticket
      const x = -0.535 + i * 0.25, y = 1.9 - j * 0.33 - 0.075, kind = (i * 5 + j * 3) % 4, z = 0.14;
      if (kind === 0) { K.cyl(M.metal, 0x8c7644, x, y + 0.055, z, 0.055, 0.04, PI / 2); K.cyl(M.matte, 0xd8d0b8, x, y + 0.055, z + 0.021, 0.043, 0.004, PI / 2); K.box(M.matte, 0x1c1a16, x, y + 0.07, z + 0.025, 0.005, 0.032, 0.002); K.box(M.matte, 0x1c1a16, x + 0.011, y + 0.055, z + 0.025, 0.024, 0.005, 0.002); } // a clock
      else if (kind === 1) { K.box(M.matte, 0x6c3a22, x, y + 0.05, z, 0.11, 0.1, 0.07); K.box(M.matte, 0xb8a878, x - 0.018, y + 0.055, z + 0.037, 0.055, 0.065, 0.004); for (const q of [0.03, 0.07]) K.cyl(M.metal, 0x22201c, x + 0.033, y + q, z + 0.038, 0.011, 0.008, PI / 2); } // a radio
      else if (kind === 2) { K.cyl(M.metal, 0x8a9090, x, y + 0.045, z, 0.042, 0.09); K.ball(M.metal, 0x9aa09c, x, y + 0.095, z, 0.03, 0.018, 0.03); K.rod(M.metal, 0x8a9090, [x + 0.035, y + 0.04, z], [x + 0.07, y + 0.085, z], 0.008); } // a kettle
      else { K.box(M.matte, 0x9a7c50, x, y + 0.055, z, 0.09, 0.11, 0.06, 0.25); K.box(M.matte, 0x8a6c44, x, y + 0.115, z, 0.07, 0.014, 0.05, 0.25); } // a parcel
      K.box(M.matte, 0xd8ccaa, x - 0.035 + 0.02 * ((i + j) % 3), y - 0.045, z + 0.085, 0.03, 0.045, 0.002);
    }
    K.sign('修理', { x: -0.98, y: 1.7, z: 0.1, w: 0.36, h: 0.8, fg: '#f2d492', bg: '#7e1d18', d: 0.04 });
    P.crate(0.72, 0, 0.42, 0.5, 0.4, 0.4); K.cyl(M.metal, 0x5a5c5c, 0.68, 0.5, 0.42, 0.03, 0.2); K.box(M.metal, 0x6a6c6a, 0.68, 0.61, 0.42, 0.09, 0.03, 0.24); P.bottle(0.86, 0.4, 0.3, 0x7a4a20, 0.16); P.basket(-0.62, 0, 0.3, 0.2, 0.2);
    for (let i = 0; i < 4; i++) K.box(M.matte, [0x2a1a12, 0x5a3420, 0x14120f, 0x3c2c20][i], 0.3 + i * 0.16, 0.05, 1.02 + (i % 2) * 0.06, 0.09, 0.08, 0.26, 0.3);
    P.stool(0.12, 0.5, 0.34, 0x5a4630); K.person(0.12, 0.5, 0.15, 'mend', { coat: 0x5a5548, pants: 0x2c2a28, hair: 0x9a9890, h: 0.95 }, { seat: 0.36 });
    P.stool(-0.55, 1.0, 0.4); K.person(-0.55, 1.0, 1.9, 'sit_talk', { coat: 0x6a4a50, pants: 0x3a3438, hair: 0x18141a, h: 0.94 }, { seat: 0.42 });
    K.solid(0.08, 0.6, 0.85, 0.58, 1.1);
    K.rod(M.metal, 0x22282a, [0.1, 2.35, 0], [0.1, 2.35, 0.55], 0.014); K.bulb(0.1, 2.2, 0.55, { shade: 0x2f4a42, i: WALKING ? 0.55 : 1.0 }); K.pool(0.1, 0.03, 0.7, 2.4, 2.0, 0xffb860, 0.3); K.pool(0.1, 1.5, 0.09, 2.6, 2.0, 0xffc080, WALKING ? 0.045 : 0.12, 0, 0);
  });

  east(12.75, () => { P.recess(0, 0.84, 2.15, 0x5a2e24); K.sign('陳', { x: -0.6, y: 1.75, z: 0.03, w: 0.18, h: 0.22, fg: '#f0d890', bg: '#7e1d18', d: 0.02 }); });
  east(8.78, () => { P.recess(0, 0.86, 2.15, 0x33505a); P.pipe(-0.66, 0, 3.3, 0.07, 0.045, 0x54483c); });

  // ---- mahjong under a lamp ----
  east(6.4, () => {
    P.tinRoof(0, 2.95, 0, 3.0, 1.5, 0x6a5a4c); P.litDoor(-1.7, 0, { id: 2, w: 0.85, lamp: false, bead: true, deep: 0.17 });
    const x = 0.25, z = 0.93; P.table(x, z, 0.78, 0.78, 0.7, 0x5a3c24, 0x2f6a4c);
    for (let k = 0; k < 4; k++) K.frame(x, z, k * PI / 2, () => { for (let i = 0; i < 8; i++) if (rnd() < 0.9) K.box(M.metal, 0xe8e2cc, -0.2 + i * 0.05, 0.725, 0.3, 0.04, 0.05, 0.028); for (let i = 0; i < 7; i++) K.box(M.metal, i % 3 ? 0xe8e2cc : 0x3c7a5c, -0.18 + rnd() * 0.36, 0.71, 0.02 + rnd() * 0.17, 0.045, 0.02, 0.034, rnd() * 3); }, 0);
    P.bowl(x + 0.3, 0.7, z - 0.3); P.bowl(x - 0.31, 0.7, z + 0.3);
    const who = [[0, 0.62, PI, 0x5a6a72, 0x1c1a18, 1], [0.64, 0, -PI / 2, 0x8a7a62, 0x8a8884, 0.95], [0, -0.62, 0, 0x4a5c50, 0x2a2624, 0.97], [-0.64, 0, PI / 2, 0x7a5058, 0x1a1618, 0.93]];
    who.forEach(([a, b, yaw, coat, hair, h], i) => { P.stool(x + a, z + b, 0.44, 0x6a3a28); K.person(x + a, z + b, yaw, 'play_board', { coat, pants: 0x2a2c30, hair, h }, { phase: i * 1.7 }); });
    K.person(x - 0.75, z - 0.52, 0.9, 'smoke', { coat: 0x3a4248, pants: 0x24262a, hair: 0x2a2826 });
    K.solid(x - 0.03, z - 0.05, 0.88, 0.86, 1.2);
    K.wire([x, 3.0, 0], [x, 1.98, z], 0, 0.008); K.bulb(x, 1.88, z, { shade: 0x2c5a48, i: WALKING ? 0.8 : 1.5, range: 4 }); K.pool(x, 0.03, z, 3.2, 3.0, 0xffc070, 0.34); K.pool(0, 1.4, 0.03, 3.4, 2.4, 0xffc890, WALKING ? 0.05 : 0.12, 0, 0);
    K.sign('蓮香茶館', { x: 0.6, y: 2.55, z: 0.06, w: 1.7, h: 0.42, fg: '#f0d890', bg: '#3a2418' });
  });

  // ---- soup cart, the cook and two bowls going down ----
  east(1.0, () => {
    const x = 0, z = 0.62;
    K.box(M.matte, 0x6a4830, x, 0.5, z, 1.5, 0.62, 0.62); for (let i = 0; i < 6; i++) K.box(M.matte, 0x8a6240, x - 0.63 + i * 0.25, 0.5, z + 0.315, 0.22, 0.54, 0.012); K.box(M.metal, 0x9aa09a, x, 0.83, z, 1.62, 0.04, 0.72);
    for (const e of [-1, 1]) { K.ring(M.metal, 0x2a2420, x + e * 0.5, 0.28, z + 0.36, 0.28); for (let i = 0; i < 3; i++) K.rod(M.matte, 0x4a3420, [x + e * 0.5 + Math.cos(i * PI / 3) * 0.27, 0.28 + Math.sin(i * PI / 3) * 0.27, z + 0.36], [x + e * 0.5 - Math.cos(i * PI / 3) * 0.27, 0.28 - Math.sin(i * PI / 3) * 0.27, z + 0.36], 0.014); }
    P.stockpot(x - 0.42, 0.85, z, 0.2, 0x9aa09c, 7); P.stockpot(x + 0.05, 0.85, z - 0.04, 0.17, 0x8a7458, 5);
    for (let i = 0; i < 4; i++) if (WALKING) K.turned(M.metal, 0x8f8b7e, x + 0.55 + 0.004 * Math.sin(i * 9), 0.86 + i * 0.026, z - 0.1, [[0.035, 0], [0.04, 0.004], [0.066, 0.026], [0.08, 0.055], [0.077, 0.056], [0.06, 0.026], [0.001, 0.012]], { seg: 22 }); else K.cyl(M.metal, 0xd8d4c4, x + 0.55, 0.88 + i * 0.045, z - 0.1, 0.08, 0.04, 0, 0, 'taper'); P.bowl(x + 0.35, 0.85, z + 0.2); P.bottle(x + 0.72, 0.85, z + 0.2, 0x5a2a14, 0.2);
    for (const a of [-1, 1]) for (const b of [-1, 1]) K.rod(M.matte, 0x6a4830, [x + a * 0.76, 0.8, z + b * 0.3], [x + a * 0.76, 2.05, z + b * 0.3], 0.018);
    K.frame(x, z, 0, () => { P.canvasRoof(0, 2.3, -0.02, 1.9, 0.6, 0xa8402c, 0xd8ccb0, 0.22); K.frame(0, 0, PI, () => P.canvasRoof(0, 2.3, -0.02, 1.9, 0.42, 0xa8402c, 0xd8ccb0, 0.2), 0); }, 0);
    K.sign('麵', { x: x - 0.55, y: 1.78, z: z + 0.36, w: 0.36, h: 0.36, kind: 'box', fg: '#7e1d18', bg: '#f0dca8', d: 0.05, light: 0.4 });
    K.bulb(x + 0.1, 1.86, z + 0.05, { i: WALKING ? 0.5 : 1.4 }); K.pool(x, 0.03, z + 0.5, 3.4, 2.8, 0xffb860, 0.34); K.pool(x, 1.5, 0.03, 3.2, 2.6, 0xffc080, WALKING ? 0.04 : 0.14, 0, 0);
    K.person(x + 1.06, z - 0.1, -PI / 2, 'cook', { coat: 0xd0ccbc, pants: 0x34363a, hair: 0x1c1a1a });
    K.person(x - 0.42, 1.3, PI + 0.1, 'stand', { coat: 0x546a66, pants: 0x2a2c30, hair: 0x1a1816 });
    K.solid(x + 0.18, 0.52, 1.12, 0.52, 1.3); K.solid(x - 0.42, 1.28, 0.2, 0.18, 1.5);
    P.table(x - 1.75, 0.5, 0.6, 0.56, 0.6, 0x5a4028); P.bowl(x - 1.86, 0.6, 0.5); P.bowl(x - 1.62, 0.6, 0.42);
    for (const [a, yaw, c, h] of [[-2.32, PI / 2, 0x66705a, 0.98], [-1.18, -PI / 2, 0x8a6a4a, 0.92]]) { P.stool(x + a, 0.5, 0.38, 0x2f5a58); K.person(x + a, 0.5, yaw, 'eat', { coat: c, pants: 0x2c2e34, hair: 0x201c1a, h }, { seat: 0.4 }); }
    K.solid(x - 1.75, 0.5, 0.82, 0.42, 1.1);
  });

  // ---- stores: crates, a bicycle, tarpaulin ----
  east(-3.7, () => {
    for (const [x, y, z, r] of [[-0.6, 0, 0.35, 0], [0.05, 0, 0.36, 0.08], [0.7, 0, 0.34, -0.05], [-0.4, 0.36, 0.34, 0.1], [0.3, 0.36, 0.36, -0.12], [-0.1, 0.72, 0.34, 0.2]]) P.crate(x, y, z, 0.62, 0.36, 0.5, r);
    P.goods(-0.75, 0.36, 0.95, 0xd08030, 0.5, 0.4, 12); P.crate(-0.75, 0, 0.95, 0.56, 0.36, 0.44); P.basket(0.1, 0, 0.92, 0.25, 0.3); P.basket(0.65, 0, 0.9, 0.22, 0.26); K.solid(-0.02, 0.6, 1.05, 0.58, 1.0);
    P.window(0, 2.15, 0, 1.2, 0.8, { id: 0, lit: 0.55, cage: false });
  });
  east(-6.6, () => { P.shutter(0.1, 0, 1.9, 2.25, 0x4c5c66, 0.55); K.pic('shelves1', PICS.shelves(41), 200, 200, 0.1, 0.62, 0.03, 1.8, 1.0, 0, { dim: 0.8, flat: 0xc08a50 }); K.lamp(0.1, 0.7, 0.6, 0xffb060, 0.8, 3.6); K.pool(0.1, 0.03, 0.8, 2.8, 2.2, 0xffb060, 0.3); K.streak(0.1, 0.8, 0.1, 0xffb060, 1.2, 0.3); P.bicycle(-0.5, 0.42, 0.08, 0x243c38); K.solid(-0.5, 0.42, 0.85, 0.24, 1); K.sign('永泰行', { x: 0.1, y: 2.86, z: 0.14, w: 1.7, h: 0.42, fg: '#efe3c8', bg: '#2a3a4a' }); K.person(1.25, 0.5, 0.6, 'crouch', { coat: 0x5a6058, pants: 0x2a2826, hair: 0x181614 }); K.solid(1.25, 0.5, 0.26, 0.26, 1); P.sack(1.65, 0, 0.32, 0xa89a78, 0.26); });
  east(18.3, () => { P.litDoor(-0.2, 0, { id: 3, w: 0.9, c: 0xffc080, deep: 0.17, bead: true }); P.pipe(1.0, 0, 3.3, 0.09, 0.07); P.pot(0.75, 0, 0.3); K.person(-0.9, 0.42, 0.5, 'smoke', { coat: 0x46524e, pants: 0x26282c, hair: 0x1a1816 }); K.solid(-0.9, 0.42, 0.22, 0.22, 1.6); K.sign('茶樓', { x: 1.3, y: 2.55, z: 0.55, w: 0.55, h: 1.05, ry: PI / 2, kind: 'neon', fg: '#ffc850', both: true }); K.rod(M.metal, 0x22282a, [1.3, 3.12, 0], [1.3, 3.12, 0.9], 0.02); });
  east(20.8, () => P.posters(-0.8, 1.6, 0, 3));

  // plaster coming off: where water gets behind it, low down and under the ledge
  for (const [z, y, rx, ry, k] of [[9.75, 0.75, 1.0, 0.8, 1], [-7.75, 1.1, 0.7, 0.9, 1], [15.1, 2.5, 0.9, 0.7, 0.8], [0.9, 2.6, 0.6, 0.6, 0.9], [6.7, 0.5, 1.0, 0.6, 0.9], [20.9, 2.6, 0.7, 0.9, 0.9], [12.2, 2.7, 0.8, 0.8, 0.8]]) west(z, () => K.bare(0, y, rx, ry, k));
  for (const [z, y, rx, ry, k] of [[-1.75, 2.3, 1.0, 0.8, 1], [9.75, 0.6, 0.7, 0.7, 0.9], [-8.7, 1.3, 1.1, 0.9, 1], [3.1, 1.0, 0.9, 0.8, 1], [11.9, 2.7, 0.8, 0.6, 0.8], [19.9, 0.7, 0.9, 0.7, 1], [21.3, 2.5, 0.6, 0.8, 0.9], [7.4, 2.5, 0.8, 0.6, 0.8]]) east(z, () => K.bare(0, y, rx, ry, k));
  west(15.0, () => P.conduit(-1.2, 0.6, 2.95, 1.15)); west(9.9, () => P.conduit(-1.5, 0.4, 2.9, 1.3)); west(7.0, () => { P.vent(0, 2.35, 0); K.bill(6, -0.25, 1.55, 0.006, 0.3, 0.44, 0.03, 0.05); }); west(1.1, () => P.conduit(-0.8, 0.25, 2.85, 1.4)); west(-7.4, () => P.vent(0, 2.4, 0, 4));
  east(3.5, () => { P.vent(0.3, 2.45, 0, 6); P.pipe(-0.35, 0, 3.3, 0.08, 0.05, 0x4a3d34); K.bill(9, 0.25, 1.62, 0.004, 0.6, 0.55, 0.05); K.bill(4, 0.2, 1.6, 0.009, 0.4, 0.6, -0.03, 0.08); }); east(-1.7, () => { P.conduit(-0.9, 0.5, 2.9, 1.2); P.posters(-0.25, 1.55, 0, 2); }); east(-8.6, () => P.posters(-0.6, 1.6, 0, 3)); east(17.0, () => P.conduit(-0.4, 0.2, 2.35, 0.9));

  // ---- overhead: air conditioners, pipes, cables, washing, bulbs strung across ----
  for (const [z, y, side] of [[17.2, 4.35, 0], [12.4, 5.2, 1], [9.6, 4.3, 0], [4.4, 4.4, 0], [3.2, 5.3, 1], [-1.8, 4.3, 0], [-2.4, 4.4, 1], [-5.4, 5.2, 0], [-7.6, 4.35, 1], [8.6, 7.4, 1], [14.6, 7.6, 0], [0.4, 7.5, 0]]) (side ? east : west)(z, () => P.ac(0, y, -0.2));
  for (const [z, side] of [[20.2, 0], [15.2, 0], [7.0, 0], [-4.8, 0], [19.8, 1], [8.6, 1], [-1.2, 1], [-9, 1]]) (side ? east : west)(z, () => P.pipe(0, 3.4, 13, -0.1, 0.06, [0x3a4240, 0x4c4038][side]));
  for (const [z, y, x0] of [[18.6, 3.55, 36], [10.4, 3.5, 36], [2.2, 3.6, 36], [-5.2, 3.5, 36]]) K.rod(M.metal, 0x3a4240, [36.05, y + SW, z], [39.95, y + SW + 0.05, z], 0.05);
  for (let i = 0; i < 16; i++) { const z = 20 - i * 1.9 + rnd(), y = 3.7 + rnd() * 1.6; K.wire([36.05, y, z], [39.95, y + rnd() * 0.8 - 0.4, z + (rnd() - 0.5) * 5], 0.25 + rnd() * 0.3, 0.009); }
  for (const x of [36.12, 39.88]) for (let k = 0; k < 2; k++) K.wire([x, 3.85 + k * 0.12, 21.5], [x, 3.8 + k * 0.1, -9.8], 0.12, 0.014, 0x0c0e0e, 10);
  const COL = [0xd8d4c8, 0x8aa0a8, 0xc8b890, 0x7a5a5c, 0x4a6a70, 0xb0b8b0, 0x9a7a4a, 0x5a6a4c];
  for (const [z, y] of [[16.4, 5.4], [12.9, 6.6], [9.2, 5.0], [7.4, 7.6], [4.0, 6.0], [0.0, 5.2], [-2.9, 6.8], [-5.8, 5.1], [-8.2, 6.3], [14.4, 9.4], [6.0, 10.2], [-1.4, 9.6]]) { // bamboo poles right across, washing on them
    K.rod(M.matte, 0x9a8450, [35.95, y, z], [40.05, y + 0.12, z + 0.2], 0.028);
    let x = 36.6; while (x < 39.5) { const k = rnd(), kind = k < 0.5 ? 'shirt' : k < 0.8 ? 'trousers' : 'sheet', w = kind === 'sheet' ? 1.3 : kind === 'shirt' ? 1.0 : 0.5; if (x + w / 2 > 39.8) break; if (rnd() < 0.85) P.wash(x + w / 2 - 0.2, y + 0.04, z + 0.1, kind, COL[Math.floor(rnd() * COL.length)]); x += w + 0.12; }
  }
  for (const [z, y] of [[19.9, 3.15], [16.9, 3.2], [12.7, 3.1], [8.7, 3.2], [3.9, 3.15], [-1.6, 3.2], [-5.2, 3.1], [-8.4, 3.2]]) { // bulbs on wires across
    K.wire([36.1, y + 0.55, z], [39.9, y + 0.5, z + 0.3], 0.3, 0.01); const x = 37.6 + rnd() * 0.8; K.wire([x, y + 0.27, z + 0.12], [x, y + 0.1, z + 0.12], 0, 0.008, 0x0c0e0e, 1); K.bulb(x, y, z + 0.12, { i: 0.85, range: 5 }); K.pool(x, SW + 0.02, z + 0.12, 3.0, 3.0, 0xffb868, 0.16);
  }

  // ---- north end: the way out to the water; low things only, the harbour cameras pass near x 43 ----
  K.frame(38, -9.9, PI, () => { K.sign('海景旅館', { x: 0, y: 3.45, z: 0.06, w: 2.4, h: 0.62, fg: '#efe3c8', bg: '#24424c', both: true }); K.rod(M.metal, 0x22282a, [-1.9, 3.45, 0], [1.9, 3.45, 0], 0.03); K.bulb(0, 2.95, 0.12, { i: 0.9 }); K.pool(0, 0.02, 0.4, 3.4, 3.4, 0xffb868, 0.2); });
  K.frame(36.35, -12.6, PI / 2, () => { for (let i = 0; i < 4; i++) P.basket(-0.8 + i * 0.52, 0, 0, 0.24, 0.3); P.basket(-0.55, 0.31, 0, 0.23, 0.28); K.ball(M.matte, 0x3c5450, 1.35, 0.14, 0.02, 0.4, 0.16, 0.3); for (let i = 0; i < 6; i++) K.ball(M.matte, 0xb08048, 1.1 + i * 0.1, 0.26, 0.02 + (i % 2) * 0.12, 0.04); K.solid(0.1, 0, 1.5, 0.28, 0.6); });
  K.frame(39.6, -15.5, -PI / 2, () => { P.bench(0, 0, 1.4, 0.44); K.person(-0.35, 0, 0, 'sit_talk', { coat: 0x4a5a5e, pants: 0x2a2c30, hair: 0x1c1a18 }, { seat: 0.46 }); K.person(0.35, 0, 0.2, 'sit', { coat: 0x7a6a50, pants: 0x34302c, hair: 0x9a9690, h: 0.95 }, { seat: 0.46 }); K.solid(0, 0, 0.75, 0.25, 1.1); });
  K.person(37.6, -11.2, 0, 'carry', { coat: 0x5c5a4c, pants: 0x2c2a28, hair: 0x1a1816, hat: 0xb09a60 }, { path: [[37.35, -17.5], [37.35, 3.2]] });

  // two real lights so that people and wet stone catch something
  for (const [x, y, z, I] of [[38.7, 2.6, 13.4, 9], [38.6, 2.5, 3.9, 9]]) { const l = new K.THREE.PointLight(0xffb870, I, 8, 2); l.position.set(x, y, z); l.name = 'lanes.alley.light'; K.lights.push(l); }
}
