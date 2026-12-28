// Walking only: the harbour office's signal mast at the quay rail. A stepped steel tube, painted, on a bolted base plate, with a
// yard for signal shapes, halyards, a ladder with a small landing, wire stays to the coping, a lamp, and its switch box.
// (The film's mast is the old timber one in harbour.js.) Drawn into the place's own batches: no draw call of its own.
export function buildMast({ B, M, box, lamp, halo, block, pane, post }, x, z, SW) {
  const PAINT = 0xaeb4ac, BAND = 0x7a2c20, DARK = 0x2a3230, ZINC = 0x7c8684, m = M.metal;
  const tube = (y0, y1, r0, r1, col) => { const n = Math.max(1, Math.ceil((y1 - y0) / 1.6)); for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n, r = r0 + (r1 - r0) * (a + b) / 2; B.add('cylF', m, col, x, y0 + (y1 - y0) * (a + b) / 2, z, r * 2, (y1 - y0) / n + 0.002, r * 2); } };
  // footing: concrete pad, plate, gussets, bolts with nuts
  box(M.wall, 0x8b8d86, x, SW + 0.07, z, 0.95, 0.14, 0.62); box(m, DARK, x, SW + 0.155, z, 0.66, 0.03, 0.54);
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; box(m, DARK, x + Math.sin(a) * 0.2, SW + 0.31, z + Math.cos(a) * 0.2, 0.02, 0.3, 0.16, a); }
  for (const [a, b] of [[-0.27, -0.21], [0, -0.21], [0.27, -0.21], [-0.27, 0.21], [0, 0.21], [0.27, 0.21]]) { B.add('cylS', m, ZINC, x + a, SW + 0.185, z + b, 0.055, 0.035, 0.055); B.add('cylS', m, ZINC, x + a, SW + 0.215, z + b, 0.024, 0.05, 0.024); }
  // the mast: three tubes with flanged joints, dark foot, red band, white above
  tube(SW + 0.17, 1.5, 0.145, 0.142, 0x2c4a42); tube(1.5, 5.6, 0.142, 0.132, PAINT); tube(5.6, 5.95, 0.133, 0.132, BAND); tube(5.95, 6.6, 0.132, 0.13, PAINT); tube(6.6, 10.6, 0.1, 0.09, PAINT); tube(10.6, 14.2, 0.066, 0.045, PAINT);
  for (const [y, r] of [[1.5, 0.165], [6.6, 0.19], [6.66, 0.16], [10.6, 0.13]]) B.add('cylF', m, DARK, x, y, z, r * 2, 0.045, r * 2);
  B.add('ball', m, 0xa88a4a, x, 14.28, z, 0.18, 0.2, 0.18); B.bar(m, DARK, [x, 14.3, z], [x, 15.1, z], 0.012); box(m, DARK, x + 0.16, 14.95, z, 0.5, 0.03, 0.015); B.add('cone', m, DARK, x + 0.45, 14.95, z, 0.12, 0.16, 0.03, 0, 0, -Math.PI / 2);
  // ladder up the east side to a grating landing
  const lx = x + 0.3, top = 6.9; for (const s of [-0.16, 0.16]) B.bar(m, ZINC, [lx, 2.3, z + s], [lx, top + 0.95, z + s], 0.016); for (let y = 2.5; y < top; y += 0.32) B.bar(m, ZINC, [lx, y, z - 0.16], [lx, y, z + 0.16], 0.011);
  for (let y = 2.8; y < top; y += 1.6) for (const s of [-0.16, 0.16]) B.bar(m, ZINC, [lx, y, z + s], [x + 0.1, y, z + s * 0.4], 0.012);
  box(m, DARK, x, top, z, 1.1, 0.04, 0.9); for (const [a, b] of [[-0.55, -0.45], [0.55, -0.45], [-0.55, 0.45], [0.55, 0.45]]) B.bar(m, ZINC, [x + a, top, z + b], [x + a, top + 0.95, z + b], 0.014);
  for (const h of [0.5, 0.95]) { for (const s of [-0.45, 0.45]) B.bar(m, ZINC, [x - 0.55, top + h, z + s], [x + 0.55, top + h, z + s], 0.012); B.bar(m, ZINC, [x - 0.55, top + h, z - 0.45], [x - 0.55, top + h, z + 0.45], 0.012); }
  for (const s of [-1, 1]) B.bar(m, DARK, [x + s * 0.1, top - 0.5, z], [x + s * 0.5, top - 0.02, z], 0.018);
  // yard and signal: halyards with a ball, a drum and two cones, as harbour offices hoisted them
  const Y = 10.7; B.bar(m, PAINT, [x - 2.7, Y, z + 0.12], [x + 2.7, Y, z + 0.12], 0.045); for (const s of [-1, 1]) { B.add('ball', m, 0xa88a4a, x + s * 2.7, Y, z + 0.12, 0.12, 0.12, 0.12); B.bar(m, DARK, [x + s * 2.6, Y, z + 0.12], [x, 13.4, z], 0.008); }
  for (const k of [-2.4, -1.4, 1.5, 2.5]) for (const d of [-0.05, 0.05]) B.bar(M.matte, 0x8d8468, [x + k + d, Y, z + 0.12], [x + (k + d) * 0.16, 1.62, z + 0.17], 0.006);
  B.add('ball', M.matte, 0x101314, x - 2.12, 9.25, z + 0.13, 0.52, 0.52, 0.52); B.add('cone', M.matte, 0x101314, x + 2.18, 9.15, z + 0.13, 0.5, 0.5, 0.5); B.add('cone', M.matte, 0x101314, x + 2.0, 8.35, z + 0.13, 0.5, 0.5, 0.5, 0, Math.PI);
  box(m, DARK, x, 1.62, z + 0.17, 0.5, 0.05, 0.05); for (const k of [-0.2, 0.2]) B.add('cylS', m, ZINC, x + k, 1.62, z + 0.215, 0.05, 0.1, 0.05); // cleat bar for the halyards
  // stays to eye bolts on the coping, a turnbuckle near each foot, over the water one to the quay face
  for (const [dx, dz, y] of [[-5.2, 0.05, 10.4], [5.4, 0.05, 10.4], [-0.6, -0.5, 6.5]]) { const a = [x, y, z], b = [x + dx, SW + 0.06, z + dz], at = (u) => a.map((v, i) => v + (b[i] - v) * u); B.bar(m, 0x3c4442, a, b, 0.011); B.bar(m, ZINC, at(0.86), at(0.9), 0.026); B.add('ringS', m, ZINC, b[0], b[1] + 0.02, b[2], 0.1, 0.1, 0.12); }
  // hooded lamp on a bracket, and the red masthead light
  B.bar(m, DARK, [x, 4.75, z + 0.1], [x, 5.15, z + 0.95], 0.022); B.bar(m, DARK, [x, 4.35, z + 0.1], [x, 5.0, z + 0.6], 0.014); B.add('cone', m, 0x2c4a42, x, 5.05, z + 1.0, 0.52, 0.22, 0.52); lamp(x, 4.93, z + 1.0, 0.11, 0xffd694, 2.6, 6, 9.5); halo(x, 4.92, z + 1.0, 1.5);
  B.add('cylS', M.glow, 0xff3a20, x + 0.12, 10.95, z + 0.1, 0.1, 0.16, 0.1, 0, 0, 0, 1.4); halo(x + 0.12, 10.95, z + 0.1, 0.8, 0xff4a2a, 0.35);
  // switch box with its conduit, a notice, a coil on a hook
  box(m, 0x4a6258, x, 1.12, z + 0.24, 0.36, 0.5, 0.18); box(m, 0x3a4e46, x, 1.12, z + 0.335, 0.31, 0.44, 0.012); box(m, 0xa88a4a, x + 0.11, 1.12, z + 0.345, 0.03, 0.06, 0.012); B.bar(m, DARK, [x - 0.08, SW + 0.17, z + 0.2], [x - 0.08, 0.88, z + 0.2], 0.018); B.bar(m, DARK, [x + 0.05, 1.36, z + 0.17], [x + 0.05, 4.4, z + 0.145], 0.012);
  box(M.matte, 0x2f4a42, x, 2.12, z + 0.155, 0.44, 0.58, 0.025); pane('fares', x, 2.12, z + 0.17, 0.38, 0.52, 0, 0.5);
  B.add('ring', M.matte, 0xa08a5c, x - 0.19, 1.2, z + 0.12, 0.34, 0.42, 0.6, 0.6);
  block(x, z, 0.36, 0.32, 3);
}
