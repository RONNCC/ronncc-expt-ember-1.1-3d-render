import { COAT } from './place-coats.js';
import { WALKING, saddleShape } from './walking.js';
// Walking only: what fills and wears the promenade. Everything goes into the place's own batches (no draw call of its own);
// solids get colliders, and the way from the alley to the pier (test/place-harbourfront.test.mjs) keeps its 2 m.

// limewash gone in patches over grey render, darker at the broken edge, rust and soot under the ledges (after WEATHER_WALL)
export const PEELED = `
  { vec2 q = vec2(vWp.x + vWp.z, vWp.y); float a = vn(q * vec2(0.8, 0.65) + 40.0) * 0.55 + vn(q * 3.1 + 7.0) * 0.3 + vn(q * 11.0) * 0.15;
    float side = 1.0 - smoothstep(0.3, 0.7, abs(normalize(cross(dFdx(vWp), dFdy(vWp))).y)), low = 1.0 - smoothstep(0.6, 3.2, vWp.y), t = 0.672 - 0.072 * low;
    float off = smoothstep(t, t + 0.012, a) * side, rim = smoothstep(t - 0.03, t, a) * (1.0 - off) * side;
    diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 - 0.35 * rim), vec3(0.46, 0.44, 0.40) * (0.62 + 0.5 * vn(q * 17.0) + 0.25 * vn(q * 2.3)), off); // the grey render under the paint, and where that has come off too, bricks
    { float deep = smoothstep(t + 0.055, t + 0.064, a) * side; vec2 b = vec2(q.x / 0.225 + 0.5 * mod(floor(q.y / 0.075), 2.0), q.y / 0.075), f = abs(fract(b) - 0.5), w = fwidth(b); float joint = max(smoothstep(0.455 - w.x, 0.47, f.x), smoothstep(0.38 - w.y, 0.44, f.y));
      diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.44, 0.23, 0.16) * (0.55 + 0.8 * vn(floor(b) * 1.7 + 3.0)), vec3(0.33, 0.31, 0.27), joint), deep) * (1.0 - 0.45 * smoothstep(t + 0.035, t + 0.055, a) * (1.0 - deep) * side); }
    float drop = min(abs(vWp.y - 7.5), abs(vWp.y - 4.35)), led = (1.0 - smoothstep(0.0, 1.5, min(max(7.55 - vWp.y, 0.0) + step(7.6, vWp.y) * 9.0, max(4.35 - vWp.y, 0.0) + step(4.4, vWp.y) * 9.0))) * smoothstep(0.35, 0.75, vn(vec2(q.x * 3.7, 2.0)) * 0.7 + vn(vec2(q.x * 11.0, 5.0)) * 0.3) * side;
    diffuseColor.rgb *= mix(vec3(1.0), vec3(0.42, 0.36, 0.28), led * 0.8); }`;

export function dressQuay({ sacks, lampPost, B, M, rnd, C, SW, box, post, pane, lamp, shine, halo, pool, bulb, block, sag, bollard, coil, basket, crate, crates, sack, bench, wheel, suitcase, bundle, slab, stool }) {
  const bar = B.bar, G = SW + 0.018, flat = (mat, col, x, z, w, d, y = G + 0.01, ry = 0) => B.add('plane', mat, col, x, y, z, w, d, 1, ry, -Math.PI / 2);

  // ---------- the ground: bands of setts divide the slab into bays, a slotted drain, ironwork, leaves ----------
  for (const x of [-10, 6, 22, 38, 54, 70]) slab(M.setts, 0x767d7e, x - 0.24, x + 0.24, -33.2, -20.4, G);
  slab(M.setts, 0x767d7e, -40, 80, -22.95, -22.6, G - 0.001);
  const iron = (fn) => (...a) => B.coated(COAT.plaster, () => fn(...a)); // rough: a smooth dark plate mirrored one neon sign and nothing else
  iron(() => { const z = -31.0, G = SW + 0.028; for (let x = -20; x < 80; x += 4) { flat(M.matte, 0x3a4143, x + 2, z, 3.96, 0.2, G + 0.001); for (let k = 0; k < 16; k++) flat(M.matte, 0x1b2022, x + 0.25 + k * 0.242, z, 0.06, 0.14, G + 0.004); } })();
  const cover = iron((x, z, r = 0.36) => { const G = SW + 0.03; B.add('disc', M.matte, 0x101415, x, G + 0.001, z, r * 2.16, r * 2.16, 1, 0, -Math.PI / 2); B.add('disc', M.matte, 0x353b3c, x, G + 0.004, z, r * 2, r * 2, 1, 0, -Math.PI / 2);
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) if (i * i + j * j < 7) flat(M.matte, 0x2b3132, x + i * r * 0.36, z + j * r * 0.36, r * 0.2, r * 0.2, G + 0.007, (i + j) % 2 ? 0.78 : 0); for (const s of [-1, 1]) flat(M.matte, 0x030404, x + s * r * 0.8, z, 0.05, 0.03, G + 0.008); });
  for (const [x, z] of [[33.4, -27.6], [16.2, -27.1], [-4.8, -27.6], [-19.6, -26.8], [44.4, -25.2], [60.2, -24.6], [73.6, -26.0]]) cover(x, z);
  const lid = iron((x, z) => { const G = SW + 0.03; flat(M.matte, 0x0c1011, x, z, 0.64, 0.46, G + 0.001); flat(M.matte, 0x3c4344, x, z, 0.58, 0.4, G + 0.004); for (const s of [-1, 1]) flat(M.matte, 0x060808, x + s * 0.2, z, 0.06, 0.03, G + 0.007); });
  for (const [x, z] of [[30.4, -28.9], [9.2, -28.4], [-16.4, -27.2], [51.0, -25.0], [66.0, -28.4]]) lid(x, z);
  const LEAF = [0x5a4a22, 0x6e5626, 0x3f4a24, 0x4a3218, 0x7a6430];
  for (const [x, z, R, n] of [[-7, -23.4, 2.6, 26], [-14.2, -24.4, 2.6, 26], [-22.4, -23.2, 2.4, 20], [-34, -23.6, 2.4, 18], [31.8, -23.4, 1.7, 16], [41.8, -26.4, 1.5, 9], [49.5, -26.4, 1.5, 9], [57.2, -26.4, 1.5, 9], [14, -32.9, 7, 14], [2, -31, 5, 12]])
    for (let i = 0; i < n; i++) { const a = rnd() * 6.3, q = R * (0.35 + 0.65 * Math.sqrt(rnd())); const lx = x + Math.cos(a) * q * (R > 3 ? 1.4 : 1), lz = Math.min(-20.6, Math.max(-33.4, z + Math.sin(a) * q * (R > 3 ? 0.3 : 1))); flat(M.matte, LEAF[(rnd() * 5) | 0], lx, lz, 0.05 + rnd() * 0.05, 0.03 + rnd() * 0.03, G + 0.014 + rnd() * 0.004, rnd() * 6.3); }
  for (const [x, z] of [[12.0, -22.9], [21.0, -22.7], [6.8, -25.2], [25.4, -26.3], [-12.6, -28.8]]) for (let i = 0; i < 4; i++) flat(M.matte, [0xb9b49c, 0x9a3a2a, 0xa89a70][i % 3], x + (rnd() - 0.5) * 1.4, z + (rnd() - 0.5) * 0.9, 0.07 + rnd() * 0.07, 0.05, G + 0.016, rnd() * 6.3); // wrappers, a ticket

  // ---------- tea cart by the way out of the alley ----------
  B.at(26.4, SW, -24.6, Math.PI, () => {
    box(M.plank, 0x7a3a26, 0, 0.62, 0, 1.7, 0.56, 0.78); for (const y of [0.36, 0.88]) box(M.matte, 0xa88a54, 0, y, 0.395, 1.72, 0.035, 0.02); box(M.matte, C.woodPale, 0, 0.93, 0.04, 1.86, 0.05, 1.0);
    for (const s of [-1, 1]) wheel(s * 0.55, 0.36, -0.44, 0.36, 0, 10); for (const s of [-1, 1]) { bar(M.matte, C.wood, [-0.85, 0.7, s * 0.3], [-1.6, 0.86, s * 0.3], 0.028); post(M.matte, C.wood, s * 0.7, 0, 0.36, 0.3, 0.03); } bar(M.matte, C.wood, [-1.6, 0.86, -0.3], [-1.6, 0.86, 0.3], 0.025);
    // two copper urns over a charcoal box, cups on a tray, jars, buns under glass
    for (const [x, r] of [[0.52, 0.2], [0.08, 0.17]]) { B.add('cylF', M.metal, 0x7a4526, x, 1.17, -0.12, r * 2, 0.42, r * 2); B.add('cylF', M.metal, 0x946034, x, 1.39, -0.12, r * 2.06, 0.03, r * 2.06); B.add('ball', M.metal, 0x7a4526, x, 1.41, -0.12, r * 1.9, 0.16, r * 1.9); B.add('ball', M.matte, 0x1c120c, x, 1.51, -0.12, 0.05, 0.05, 0.05); bar(M.metal, 0xd0a050, [x, 1.05, -0.12 + r], [x, 1.03, -0.02 + r], 0.014); box(M.metal, 0xd0a050, x, 1.075, -0.03 + r, 0.05, 0.012, 0.012); }
    box(M.metal, 0x8a9294, 0.36, 0.965, 0.34, 0.62, 0.015, 0.26); for (let i = 0; i < 8; i++) { B.add('tub', M.matte, 0xd8d4c4, 0.12 + (i % 4) * 0.16, 1.005, 0.28 + ((i / 4) | 0) * 0.12, 0.09, 0.065, 0.09); B.add('disc', M.matte, 0x7a3a16, 0.12 + (i % 4) * 0.16, 1.025, 0.28 + ((i / 4) | 0) * 0.12, 0.07, 0.07, 1, 0, -Math.PI / 2); }
    for (let i = 0; i < 4; i++) { B.add('cylF', M.metal, [0x7a4a22, 0x4a5a30, 0x8a7a4a, 0x6a2a1c][i], -0.72 + i * 0.17, 1.05, -0.22, 0.14, 0.2, 0.14); B.add('cyl', M.matte, 0xa03a26, -0.72 + i * 0.17, 1.165, -0.22, 0.13, 0.035, 0.13); }
    for (let i = 0; i < 7; i++) B.add('ball', M.matte, 0xc89a58, -0.68 + (i % 4) * 0.15, 1.0, 0.14 + ((i / 4) | 0) * 0.15, 0.14, 0.09, 0.13); for (const [a, b] of [[-0.8, 0.04], [-0.12, 0.04], [-0.8, 0.42], [-0.12, 0.42]]) bar(M.metal, 0x9aa2a0, [a, 0.95, b], [a, 1.2, b], 0.008); for (const z of [0.04, 0.42]) bar(M.metal, 0x9aa2a0, [-0.8, 1.2, z], [-0.12, 1.2, z], 0.008); for (const x of [-0.8, -0.12]) bar(M.metal, 0x9aa2a0, [x, 1.2, 0.04], [x, 1.2, 0.42], 0.008);
    pane('menu3', 0.72, 0.62, 0.402, 0.16, 0.5, 0, 0.55); pane('menu3', -0.72, 0.62, 0.402, 0.16, 0.5, 0, 0.55);
    // striped canvas roof on four poles
    for (const x of [-0.86, 0.86]) for (const z of [-0.36, 0.46]) post(M.matte, C.woodPale, x, 0.4, z > 0 ? 2.08 : 2.3, z, 0.022);
    for (let k = 0; k < 8; k++) { const c = k % 2 ? 0xb9ab86 : 0x35604a, x = -0.98 + k * 0.28; box(M.matte, c, x, 2.2, 0.08, 0.28, 0.022, 1.36, 0, 0.21); box(M.matte, c, x, 1.98, 0.745, 0.28, 0.16, 0.015); }
    bulb(-0.35, 1.72, 0.2, 0.4, 0.9); block(0, 0, 0.95, 0.52, 2.2);
  });
  pool(26.4, -25.8, 2.4, 1.9, 0.26); stool(24.9, -25.5); stool(27.9, -25.4);

  // ---------- bicycles in a row at the kerb, each on its stand ----------
  const cushion = (cx, cy, sx, sy, sz, rz, col = 0xb4a986) => { const sp = (v, e) => Math.sign(v) * Math.abs(v) ** e, C1 = Math.cos(rz), S1 = Math.sin(rz); // a stuffed thing in canvas: a seat cover, a parcel
    B.skin(M.matte, col, 24, 10, (u, w) => { const th = u * 2 * Math.PI, ph = (Math.min(1, Math.max(0, w)) - 0.5) * Math.PI, k = sp(Math.cos(ph), 0.35), x = sx / 2 * k * sp(Math.cos(th), 0.3), y = sy / 2 * sp(Math.sin(ph), 0.55); return [cx + x * C1 - y * S1, cy + x * S1 + y * C1, sz / 2 * k * sp(Math.sin(th), 0.3)]; }, { coat: COAT.cloth, su: 1.6, sv: 0.5, flip: true }); };
  const bicycle = (x, z, ry, col, load) => B.at(x, SW, z, ry, () => { // front wheel toward +x
    const F = 0.51, R = -0.53, r = 0.33, t = 0.015; for (const u of [F, R]) wheel(u, r, 0, r, 0, 12);
    const bb = [-0.08, 0.29, 0], seat = [-0.24, 0.8, 0], headT = [0.36, 0.86, 0], headB = [0.39, 0.7, 0]; for (const [a, b] of [[bb, seat], [seat, headT], [bb, headB], [headT, headB]]) bar(M.metal, col, a, b, t);
    for (const s of [-0.05, 0.05]) { bar(M.metal, col, [R, r, s], [bb[0], bb[1], s * 0.6], 0.009); bar(M.metal, col, [R, r, s], [seat[0], seat[1] - 0.06, s * 0.4], 0.008); bar(M.metal, col, [F, r, s], [headB[0], headB[1], s * 0.4], 0.01); }
    bar(M.metal, 0x9aa2a4, headT, [0.34, 0.98, 0], 0.012); for (const s of [-1, 1]) { bar(M.metal, 0x9aa2a4, [0.34, 0.98, 0], [0.22, 1.0, s * 0.27], 0.011); box(M.matte, 0x14100d, 0.17, 0.995, s * 0.28, 0.11, 0.03, 0.03, s * -0.3); bar(M.metal, 0x6a7072, bb, [bb[0] + s * 0.12, bb[1] - s * 0.11, s * 0.07], 0.009); box(M.matte, 0x14100d, bb[0] + s * 0.12, bb[1] - s * 0.11, s * 0.12, 0.08, 0.02, 0.07); }
    B.add('cylF', M.metal, 0x6a7072, bb[0], bb[1], 0.05, 0.19, 0.008, 0.19, 0, Math.PI / 2); box(M.metal, 0x23282a, (bb[0] + R) / 2, 0.33, 0.055, 0.42, 0.09, 0.012, 0, 0, -0.08); bar(M.metal, 0x9aa2a4, seat, [-0.26, 0.9, 0], 0.012); if (!WALKING) B.add('ball', M.matte, 0x2a1a10, -0.27, 0.93, 0, 0.27, 0.08, 0.17); else { B.skin(M.matte, 0x3a2214, 16, 14, saddleShape(-0.37, 0.932)); for (const s of [-0.045, 0.045]) bar(M.metal, 0x8a9294, [-0.33, 0.885, s], [-0.33, 0.925, s], 0.013); } // on two springs
    for (const s of [-0.06, 0.06]) bar(M.metal, 0x4a5052, [-0.3, 0.7, s], [-0.78, 0.7, s], 0.008); for (const u of [-0.42, -0.58, -0.74]) bar(M.metal, 0x4a5052, [u, 0.7, -0.07], [u, 0.7, 0.07], 0.007); if (WALKING) { B.add('cylF', M.metal, 0x3a4042, 0.445, 0.88, 0, 0.09, 0.08, 0.09, 0, 0, Math.PI / 2); B.add('cylF', M.matte, 0xc8c2a0, 0.488, 0.88, 0, 0.07, 0.008, 0.07, 0, 0, Math.PI / 2); } else B.add('ball', M.metal, 0xb8b498, 0.45, 0.88, 0, 0.09, 0.1, 0.1); bar(M.metal, 0x4a5052, [-0.4, 0.3, 0.04], [-0.36, 0.0, 0.18], 0.01);
    if (load === 1) crate(-0.56, 0.72, 0, 0.42, 0.26, 0.34, 0.05); if (load === 2) { basket(-0.56, 0.72, 0, 0.2, 0.26, 0x5f7a3c); } if (load === 3 && WALKING) { cushion(-0.56, 0.8, 0.42, 0.18, 0.3, 0.04, 0x6e7052); for (const u of [-0.66, -0.47]) { for (const s of [-0.146, 0.146]) bar(M.matte, 0x2e2618, [u, 0.715, s], [u, 0.885, s], 0.006); bar(M.matte, 0x2e2618, [u, 0.887, -0.146], [u, 0.887, 0.146], 0.006); } } // a tied parcel in oilcloth
    else if (load === 3) box(M.matte, 0x5a5f4a, -0.55, 0.8, 0, 0.4, 0.16, 0.3, 0.1);
  });
  const PAINT = [0x1c2a24, 0x20262c, 0x2a1c18, 0x1a2230, 0x24281c];
  for (let i = 0; i < 5; i++) bicycle(27.3 + i * 0.62, -21.55 + (i % 2) * 0.12, Math.PI / 2 + 0.08 * ((i * 3) % 4 - 1.5), PAINT[i], [1, 0, 2, 0, 3][i]); block(28.55, -21.55, 1.55, 0.95, 1.05);
  bicycle(-37.6, -29.2, Math.PI / 2 - 0.1, PAINT[1], 2); block(-37.6, -29.2, 0.3, 0.9, 1.05);
  for (let i = 0; i < 2; i++) bicycle(74.3 + i * 0.7, -21.6, Math.PI / 2 + 0.1 * i, PAINT[3 - i], i * 3); block(74.65, -21.6, 0.7, 0.9, 1.0);

  // ---------- cargo waiting for the morning boat, under an oiled tarpaulin roped down ----------
  const tarped = (x, z, ry, L = 2.7, W = 1.5, H = 1.35, col = 0x34463f) => B.at(x, SW, z, ry, () => {
    // cloth: it rides over what lies under it, its edge falls in folds, and a line goes round and over it
    const k = x * 1.7 + z, se = (q) => Math.sign(q) * Math.abs(q) ** 0.34, fold = (a) => Math.sin(a * 17 + k + 2.2 * Math.sin(a * 3 + k)), rim = (a, g) => [(L / 2 + g) * se(Math.cos(a)), (W / 2 + g) * se(Math.sin(a))];
    const roof = (X, Z) => H * (1 - 0.3 / (1 + Math.exp(-(X - 0.12 * L) * 14))) - 0.05 + 0.05 * Math.sin(X * 4.3 + k) * Math.sin(Z * 5.1 + 1) + 0.022 * Math.sin(X * 11 + Z * 8), over = (a, t, g = 0) => { const [X, Z] = rim(a, -0.06); return [X * t, roof(X * t, Z * t) - 0.07 * t ** 8 + g, Z * t]; };
    B.skin(M.metal, col, 96, 16, (u, v) => { const a = u * Math.PI * 2, t = Math.min(1, 0.01 + v / 0.5); if (v < 0.5) return over(a, t); const s = (v - 0.5) / 0.5, [X, Z] = rim(a, -0.06 + 0.09 * s ** 0.6 + s * (0.05 + 0.055 * fold(a))), top = over(a, 1)[1]; return [X, top + (0.13 + 0.05 * Math.sin(a * 5 + k) - top) * s, Z]; }, { coat: COAT.cloth, su: 2 * (L + W), sv: H * 2 });
    const line = (pts) => { for (let i = 1; i < pts.length; i++) bar(M.matte, C.rope, pts[i - 1], pts[i], 0.012); }, n = 40;
    line(Array.from({ length: n + 1 }, (_, i) => { const a = i / n * Math.PI * 2, [X, Z] = rim(a, 0.035 + 0.02 * fold(a)); return [X, H * 0.36 + 0.03 * Math.sin(a * 2), Z]; }));
    for (const X of [-0.3 * L, -0.02 * L, 0.32 * L]) line([[X, H * 0.36, -W / 2 - 0.05], [X, roof(X, -W / 2) - 0.12, -W / 2 - 0.01], ...[-0.42, -0.2, 0, 0.2, 0.42].map((q) => [X, roof(X, q * W) + 0.014, q * W]), [X, roof(X, W / 2) - 0.12, W / 2 + 0.01], [X, H * 0.36, W / 2 + 0.05]]);
    block(0, 0, L / 2 + 0.12, W / 2 + 0.12, H);
  });
  tarped(5.0, -27.5, 0.06); basket(6.9, SW, -27.1, 0.3, 0.36, 0x5f7a3c); basket(7.0, SW, -27.8, 0.27, 0.32, 0xb0852e); basket(6.95, SW + 0.36, -27.12, 0.24, 0.2, 0x6a8a44); block(6.95, -27.45, 0.32, 0.65, 0.6);
  tarped(46.4, -29.2, -0.05, 2.4, 1.3, 1.1, 0x3f4438); basket(48.0, SW, -29.4, 0.27, 0.32, 0x9fb0b4); block(48.0, -29.4, 0.27, 0.27, 0.4);
  bench(2.2, -32.35, Math.PI); bench(62.4, -31.5, Math.PI); bench(-3.4, -32.65, Math.PI, SW, 1.6);

  // ---------- bollards with mooring rope along the edge ----------
  for (const x of [3.9, 16.6, 39.4, 64.4]) bollard(x, -33.1);
  const hitch = (x) => B.skin(M.matte, C.rope, 14, 2, (u, w) => { const a = -u * 2 * Math.PI, r = 0.136 - 0.012 * Math.abs(w - 0.5); return [x + Math.cos(a) * r, SW + 0.27 + 0.18 * w + 0.018 * Math.sin(a + x), -33.1 + Math.sin(a) * r]; }, { coat: 16, su: 0.85, sv: 0.18 }); // five turns of the line
  for (const x of [-0.6, 3.9, 9.4, 16.6, 24.8, 39.4, 43, 51, 60, 64.4, 74]) hitch(x);
  for (const [a, b] of [[3.9, 2.9], [16.6, 17.8], [39.4, 38.2], [64.4, 65.6]]) { sag(M.matte, C.rope, [a, SW + 0.36, -33.0], [b, SW + 0.02, -32.9], 0.08, 0.016, 5); coil(b, SW, -32.75, 0.3, 4); }

  // ---------- the long pier where the ferry berths: boards underfoot, painted rails, a lamp every sixteen metres, things waiting ----------
  { const X0 = -39, X1 = -31, Z0 = -129; for (const [a, b] of [[-46, -34], [-64, -46], [-86, -64], [-108, -86], [Z0, -108]]) slab(M.plank, 0x7d6d58, X0 + 0.16, X1 - 0.16, a, b, SW + 0.014);
    B.coated(20, () => { for (const x of [X0 + 0.1, X1 - 0.1]) { box(M.matte, 0x5a4a38, x, SW + 0.05, (Z0 - 34) / 2, 0.2, 0.12, -34 - Z0); box(M.metal, 0x7f9086, x, SW + 1.05, (Z0 - 47) / 2, 0.1, 0.1, -47 - Z0); box(M.metal, 0x7f9086, x, SW + 0.58, (Z0 - 47) / 2, 0.05, 0.05, -47 - Z0); for (let z = Z0 + 0.1; z < -47; z += 2.6) bar(M.metal, 0x7f9086, [x, SW, z], [x, SW + 1.02, z], 0.035); } });
    for (let z = -54; z > -128; z -= 16) { lampPost(z % 32 ? -38.5 : -31.5, z, 3.2); shine(-35, 3.1, z, 3.0, 11, 0xffc78c, 0); pool(-35, z, 3.4, 4, 0.3); }
    bench(-31.6, -62.5, -Math.PI / 2, SW, 2.2); bench(-31.6, -94.5, -Math.PI / 2, SW, 2.2); bench(-38.4, -78.5, Math.PI / 2, SW, 2.2); for (const z of [-74, -102, -122]) { bollard(-38.4, z); coil(-37.9, SW, z - 0.7, 0.34, 3); }
    sacks(-38.2, -90, Math.PI / 2); crates(-31.9, -78.4, Math.PI / 2, SW, [2, 1]);
    lampPost(-22.7, -82.6, 2.9); shine(-26, 3, -86, 1.5, 8, 0xffc78c, 0); } // and one for the open head of the landing stage

  // ---------- rickshaw rank in the forecourt ----------
  const rickshaw = (x, z, ry, hood) => B.at(x, SW, z, ry, () => { // shafts toward +x, resting on the ground
    for (const s of [-1, 1]) { wheel(0, 0.5, s * 0.46, 0.5, 0, 12); bar(M.matte, 0x6a1f16, [-0.35, 0.62, s * 0.34], [0.55, 0.5, s * 0.34], 0.025); bar(M.matte, 0x6a1f16, [0.55, 0.5, s * 0.34], [1.75, 0.07, s * 0.27], 0.022); } bar(M.matte, 0x6a1f16, [1.68, 0.09, -0.29], [1.68, 0.09, 0.29], 0.02);
    box(M.metal, 0x7a2418, -0.05, 0.62, 0, 0.62, 0.3, 0.66, 0, 0, -0.1); box(M.metal, 0x7a2418, 0.42, 0.44, 0, 0.42, 0.04, 0.6, 0, 0, -0.12); if (WALKING) { cushion(-0.02, 0.81, 0.5, 0.11, 0.6, -0.1); cushion(-0.315, 1.06, 0.11, 0.48, 0.6, 0.22); for (const y of [0.98, 1.14]) for (const z of [-0.16, 0, 0.16]) B.add('ball', M.matte, 0x6a1f16, -0.258 - (y - 1.06) * 0.22, y, z, 0.026, 0.026, 0.026); } else { box(M.matte, 0xc0b896, -0.02, 0.81, 0, 0.5, 0.09, 0.6, 0, 0, -0.1); box(M.matte, 0xc0b896, -0.32, 1.06, 0, 0.08, 0.48, 0.6, 0, 0, 0.22); } for (const s of [-1, 1]) box(M.metal, 0x7a2418, -0.06, 0.92, s * 0.34, 0.5, 0.06, 0.05, 0, 0, -0.1);
    const ribs = hood ? 5 : 3, P = (i, z0) => { const a = hood ? 2.9 - i * 0.52 : 3.05 - i * 0.14; return [-0.22 + Math.cos(a) * 0.72, 0.98 + Math.sin(a) * 0.78, z0]; };
    for (let i = 0; i < ribs; i++) { bar(M.matte, 0x2a1a12, P(i, -0.35), P(i, 0.35), 0.013); for (const s of [-0.35, 0.35]) bar(M.matte, 0x2a1a12, [-0.22, 0.98, s], P(i, s), 0.01);
      if (i && !WALKING) { const a = P(i - 1, -0.36), b = P(i - 1, 0.36), c = P(i, 0.36), d = P(i, -0.36); B.tris(M.matte, 0x23423a, [a, b, c, a, c, d, a, c, b, a, d, c]); for (const s of [-0.36, 0.36]) B.tris(M.matte, 0x1d3830, [[-0.22, 0.98, s], P(i - 1, s), P(i, s), [-0.22, 0.98, s], P(i, s), P(i - 1, s)]); } }
    if (WALKING) { // on foot: one canvas hood that bellies between its ribs, not flat angular panels
      const a0 = hood ? 2.9 : 3.05, a1 = a0 - (ribs - 1) * (hood ? 0.52 : 0.14), at = (w, k, z) => { const w1 = Math.min(1, Math.max(0, w)), a = a0 + (a1 - a0) * w1, r = k * (1 - 0.09 * Math.abs(Math.sin(Math.PI * w1 * (ribs - 1)))); return [-0.22 + Math.cos(a) * 0.72 * r, 0.98 + Math.sin(a) * 0.78 * r, z]; };
      for (const flip of [false, true]) { B.skin(M.matte, 0x23423a, 6, (ribs - 1) * 6, (u, w) => at(w, 1 + 0.035 * (1 - (2 * u - 1) ** 2), (u - 0.5) * 0.73), { coat: COAT.cloth, su: 0.73, sv: 1.2, flip });
        for (const s of [-0.365, 0.365]) B.skin(M.matte, 0x1d3830, 2, (ribs - 1) * 6, (u, w) => at(w, 0.05 + 0.95 * u, s), { coat: COAT.cloth, su: 0.7, sv: 1.2, flip }); }
      for (let i = 0; i < ribs; i++) { const w = i / (ribs - 1), row = [-1, -0.5, 0, 0.5, 1].map((v) => at(w, 1.012 + 0.035 * (1 - v * v), v * 0.368)); for (let j = 1; j < 5; j++) bar(M.matte, 0x4a6a58, row[j - 1], row[j], 0.009); } } // a sewn welt over every rib, so it reads as a folding hood
    B.add('cyl', M.metal, 0xb08a4a, 0.3, 0.72, 0.4, 0.09, 0.14, 0.09); block(0.5, 0, 1.3, 0.5, 1.3);
  });
  rickshaw(-12.5, -21.3, 1.5, true); rickshaw(-11.1, -21.3, 1.58, false); rickshaw(-9.7, -21.3, 1.55, true);
  post(M.metal, 0x2f4a42, -8.75, SW, SW + 2.3, -21.0, 0.03); box(M.matte, 0x2f4a42, -8.75, 2.2, -21.0, 0.5, 0.56, 0.03); pane('fares', -8.75, 2.2, -21.02, 0.44, 0.5, Math.PI, 0.5); block(-8.75, -21.0, 0.06, 0.06, 2);

  // ---------- at the pier door: luggage on a barrow, coolies' poles and baskets, bundles ----------
  B.at(-21.2, SW, -30.6, 0.35, () => { // two-wheeled luggage barrow
    box(M.plank, C.wood, 0, 0.36, 0, 1.5, 0.06, 0.8); for (const s of [-1, 1]) { wheel(-0.25, 0.27, s * 0.46, 0.27, 0, 8); bar(M.matte, C.wood, [0.7, 0.36, s * 0.32], [1.35, 0.72, s * 0.32], 0.026); } post(M.matte, C.wood, 0.6, 0, 0.34, 0, 0.03); bar(M.matte, C.wood, [1.35, 0.72, -0.32], [1.35, 0.72, 0.32], 0.022);
    suitcase(-0.38, 0.39, 0.14, 0.05, 0x5a3522, 1.15); suitcase(-0.38, 0.39, -0.2, -0.04, 0x37473f, 1.05); box(M.matte, 0x3c2c1c, 0.36, 0.6, 0, 0.62, 0.42, 0.6); for (const x of [0.14, 0.58]) box(M.metal, 0xa88a4a, x, 0.6, 0, 0.035, 0.43, 0.62); suitcase(0.36, 0.81, 0, 1.5, 0x7a5a34, 0.85); bundle(-0.35, 0.87, 0, 0x5a6a74);
    block(0.1, 0, 0.95, 0.52, 1.2);
  });
  B.at(-22.9, SW, -28.2, 0, () => { // shoulder poles across their loads
    for (const [z, c] of [[0, 0x9fb0b4], [0.62, 0x5f7a3c]]) { for (const s of [-1, 1]) { basket(s * 0.72, 0, z, 0.27, 0.34, c); for (const k of [-1, 1]) { bar(M.matte, C.rope, [s * 0.72 + k * 0.26, 0.34, z], [s * 0.72 + k * 0.1, 0.4, z + 0.06], 0.009); bar(M.matte, C.rope, [s * 0.72 + k * 0.1, 0.4, z + 0.06], [s * 0.72, 0.38, z - 0.1], 0.009); } } bar(M.matte, 0xb08a4a, [-1.15, 0.385, z + 0.05], [1.15, 0.385, z - 0.04], 0.026); } // laid down across their baskets
    block(0, 0.31, 1.05, 0.62, 0.9);
  });
  bundle(-31.0, SW, -28.7, 0x6a3a34); bundle(-31.5, SW, -28.5, 0x4a5a62); suitcase(-31.3, SW, -29.1, 0.2, 0x4a3a2a); block(-31.25, -28.75, 0.5, 0.45, 0.6);

  // ---------- ferry pier: gutters, downpipes, lamps over the name, a clock tower with some depth ----------
  const ZN = 0x4a5a54, cream = 0xa9a288, F = -34.9;
  for (const z of [-34.72, -45.28]) { box(M.metal, ZN, -26, 7.52, z, 23.3, 0.13, 0.15); box(M.matte, 0x0c0f10, -26, 7.588, z, 23.2, 0.004, 0.1); } for (const x of [-37.35, -14.65]) box(M.metal, ZN, x, 7.52, -40, 0.15, 0.13, 10.6);
  const pipe = (x, z, y0, y1) => { post(M.metal, ZN, x, y0, y1, z, 0.055); box(M.metal, ZN, x, y1 + 0.02, z, 0.24, 0.22, 0.2); for (let y = y0 + 0.5; y < y1; y += 1.4) box(M.metal, 0x38443f, x, y, z, 0.18, 0.05, 0.16); };
  pipe(-36.9, -35.08, 4.62, 7.2); pipe(-15.1, -35.08, 4.62, 7.2); pipe(-21.72, -34.1, SW, 4.2); pipe(-30.35, -31.5, SW, 4.2); pipe(-37.85, -31.5, SW, 4.2);
  for (const x of [-32.2, -19.8]) { box(M.matte, 0x232b29, x, 5.2, F - 0.27, 0.5, 0.36, 0.05); for (let k = 0; k < 4; k++) box(M.matte, 0x4a5652, x, 5.07 + k * 0.09, F - 0.23, 0.46, 0.02, 0.05, 0, 0.6); } // vents
  for (let i = 0; i < 9; i++) { const x = -35.6 + i * 2.4; if (Math.abs(x + 26) < 1.4) continue; box(M.wall, cream, x, 5.06, -35.06, 1.6, 0.1, 0.3); box(M.wall, cream, x, 7.06, -35.1, 1.6, 0.14, 0.22); } // sills and heads
  for (const x of [-38.02, -30.08]) box(M.wall, cream, x + (x < -35 ? 0.2 : -0.2), 2.4, -31.55, 0.42, 4.4, 0.16); box(M.wall, cream, -34.05, 4.5, -31.62, 8.2, 0.2, 0.5); box(M.metal, ZN, -34.05, 4.42, -31.3, 8.1, 0.12, 0.13); // the ticket wing's piers, cornice and gutter
  for (const x of [-29.1, -27, -25, -22.9]) { bar(M.metal, 0x1d2624, [x, 4.95, -32.25], [x, 5.35, -31.95], 0.018); bar(M.metal, 0x1d2624, [x, 5.35, -31.95], [x, 5.3, -31.5], 0.018); B.add('cone', M.metal, 0x2c4a42, x, 5.24, -31.46, 0.34, 0.18, 0.34, 0, 0.35); lamp(x, 5.15, -31.48, 0.065, 0xffe0a8, 2.8, 1.3, 5); halo(x, 5.14, -31.48, 0.75, 0xffc27a, 0.4); } // swan necks over the name
  { const cx = -26, cz = -38; // tower: plinth, string courses, a recessed dial in a moulded ring on each face, louvres of the bell stage
    box(M.wall, cream, cx, 8.25, cz, 4.5, 0.5, 4.5); box(M.wall, cream, cx, 13.62, cz, 4.42, 0.16, 4.42);
    for (const ry of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) B.at(cx, 0, cz, ry, () => {
      B.add('wheel', M.metal, 0x2c4a42, 0, 12.1, 2.1, 2.5, 2.5, 3.4); B.add('ring', M.wall, cream, 0, 12.1, 2.05, 2.5, 2.5, 1.1); box(M.wall, cream, 0, 10.62, 2.12, 1.7, 0.14, 0.34); for (const s of [-1, 1]) box(M.wall, cream, s * 0.62, 10.45, 2.08, 0.16, 0.3, 0.22);
      box(M.matte, 0x0c1112, 0, 9.35, 1.985, 1.3, 1.3, 0.06); for (let k = 0; k < 7; k++) box(M.matte, 0x3f5850, 0, 8.82 + k * 0.18, 2.05, 1.22, 0.02, 0.16, 0, 0.65); for (const s of [-1, 1]) box(M.wall, cream, s * 0.72, 9.35, 2.05, 0.14, 1.5, 0.16); box(M.wall, cream, 0, 10.12, 2.06, 1.7, 0.12, 0.24);
      shine(0, 12.1, 2.7, 0.7, 4, 0xffe2a8, 0); for (const s of [-1, 1]) box(M.wall, cream, s * 1.92, 14.05, 1.92, 0.24, 0.3, 0.24);
    }); }
}
