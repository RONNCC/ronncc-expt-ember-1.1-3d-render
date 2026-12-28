// Walking only: the ferry pier's waiting room as a real room behind its windows (the film never sees this side), instead of
// pictures of one. Wing x -21.9..-14, z -44..-34.2: three windows on the promenade, two on the water side.
// Solids go into the place's own batches; the glass is one mesh more. People inside are ordinary locals.
export function buildWaitingRoom({ THREE, B, M, group, box, lamp, halo, shine, pane, post, person, C }, { wall, trim }, SW) {
  const X0 = -21.9, X1 = -14.0, Z0 = -44.0, Z1 = -34.2, Y0 = 0.96, Y1 = 3.12, T = 0.22, H = 4.45, cx = (X0 + X1) / 2, cz = (Z0 + Z1) / 2;
  const FRONT = [-20.2, -17.95, -15.7], EAST = [-41.5, -37], W = 1.9;
  // ---- shell: solid back walls, the two window walls in pieces
  box(M.wall, wall, X0 + T / 2, H / 2 + SW / 2, cz, T, H - SW, Z1 - Z0); box(M.wall, wall, cx, H / 2 + SW / 2, Z0 + T / 2, X1 - X0, H - SW, T); box(M.wall, 0x9a957e, cx, H - 0.05, cz, X1 - X0, 0.14, Z1 - Z0);
  const run = (a, b, holes, put) => { let p = a; for (const h of holes) { put(p, h - W / 2, SW, H); put(h - W / 2, h + W / 2, SW, Y0); put(h - W / 2, h + W / 2, Y1, H); p = h + W / 2; } put(p, b, SW, H); };
  run(X0, X1, FRONT, (a, b, c, d) => box(M.wall, wall, (a + b) / 2, (c + d) / 2, Z1 - T / 2, b - a, d - c, T)); run(Z0, Z1 - T, EAST, (a, b, c, d) => box(M.wall, wall, X1 - T / 2, (c + d) / 2, (a + b) / 2, T, d - c, b - a));
  box(M.wall, trim, cx, 0.53, Z1 + 0.02, X1 - X0 + 0.06, 0.8, 0.05); box(M.wall, trim, X1 + 0.02, 0.53, cz, 0.05, 0.8, Z1 - Z0 + 0.06); box(M.wall, trim, X0 - 0.02, 0.72, cz, 0.05, 1.14, Z1 - Z0); box(M.wall, trim, cx, 0.72, Z0 - 0.02, X1 - X0, 1.14, 0.05);
  // ---- sashes: a deep reveal, sill, two mullions, a transom with small lights over it, one casement ajar
  const sash = (x, z, ry, ajar) => B.at(x, 0, z, ry, () => { const h = Y1 - Y0, m = (Y0 + Y1) / 2, F = 0x3f6a5c;
    box(M.matte, 0x9d9780, 0, Y0 - 0.03, 0.05, W + 0.24, 0.08, 0.26); for (const s of [-1, 1]) box(M.matte, F, s * (W / 2 - 0.035), m, -0.08, 0.07, h, 0.09); for (const y of [Y0 + 0.035, Y1 - 0.035, 2.52]) box(M.matte, F, 0, y, -0.08, W, 0.07, 0.09);
    for (const u of [-W / 6, W / 6]) box(M.matte, F, u, m, -0.08, 0.05, h, 0.07); for (const u of [-W / 3, 0, W / 3]) box(M.matte, F, u, 2.82, -0.08, 0.025, 0.55, 0.04); box(M.matte, F, 0, 1.74, -0.08, W, 0.028, 0.045);
    if (ajar) { B.at(W / 2 - 0.07, 0, -0.04, -0.75, () => { for (const u of [-0.03, -0.56]) box(M.matte, F, u, 1.74, 0, 0.045, 1.5, 0.035); for (const y of [1.0, 2.47]) box(M.matte, F, -0.3, y, 0, 0.56, 0.045, 0.035); }); } });
  FRONT.forEach((x, i) => sash(x, Z1, 0, i === 1)); EAST.forEach((z) => sash(X1, z, Math.PI / 2, false));
  // ---- inside: boards, green dado and cream plaster (own faces, so the weather outside does not run down them)
  const ix0 = X0 + T + 0.01, ix1 = X1 - T - 0.01, iz0 = Z0 + T + 0.01, iz1 = Z1 - T - 0.01, face = (col, x, y, z, w, h, ry, rx = 0) => B.add('plane', M.matte, col, x, y, z, w, h, 1, ry, rx);
  B.add('plane', M.plank, 0x8a6a48, cx, SW + 0.012, cz, ix1 - ix0, iz1 - iz0, 1, 0, -Math.PI / 2); face(0xc8bd9c, cx, H - 0.14, cz, ix1 - ix0, iz1 - iz0, 0, Math.PI / 2);
  for (const [y0, y1, col] of [[SW, 1.35, 0x3d6a5a], [1.35, 1.41, 0x2a3f38], [1.41, H - 0.14, 0xcfc29c]]) { face(col, cx, (y0 + y1) / 2, iz0, ix1 - ix0, y1 - y0, 0); face(col, ix0, (y0 + y1) / 2, cz, iz1 - iz0, y1 - y0, Math.PI / 2); }
  for (const z of [-42.6, -39.8]) box(M.matte, 0xb5a988, cx, H - 0.24, z, ix1 - ix0, 0.2, 0.18);
  // notice wall at the back: sailing times, bills, a clock, a door with a glazed top; a map of the harbour on the west wall
  const zb = iz0 + 0.02; box(M.matte, 0x4a3422, -18.5, 2.32, zb, 2.5, 1.3, 0.05); pane('fares', -19.2, 2.32, zb + 0.035, 0.85, 1.08, 0, 0.55); pane('poster0', -18.32, 2.36, zb + 0.035, 0.62, 0.87, 0, 0.5); pane('poster1', -17.62, 2.36, zb + 0.035, 0.62, 0.87, 0, 0.5); pane('clock', -18.5, 3.4, zb + 0.04, 0.56, 0.56, 0, 0.8);
  box(M.matte, 0x5a3f28, -15.6, 1.28, zb, 1.0, 2.24, 0.08); box(M.matte, 0x3c2a1c, -15.6, 1.28, zb + 0.03, 0.86, 2.1, 0.06); pane('win', -15.6, 1.86, zb + 0.07, 0.6, 0.72, 0, 0.45);
  box(M.matte, 0x4a3422, ix0 + 0.03, 2.3, -38.6, 0.05, 1.1, 1.6); pane('poster0', ix0 + 0.065, 2.3, -38.95, 0.66, 0.92, Math.PI / 2, 0.45); pane('fares', ix0 + 0.065, 2.3, -38.2, 0.7, 0.92, Math.PI / 2, 0.45);
  // slatted benches in two double rows and one along the west wall
  const bench = (x, z, ry, L) => B.at(x, SW, z, ry, () => { for (const d of [0.1, 0.24, 0.38]) box(M.matte, 0x8a5c34, 0, 0.45, d, L, 0.035, 0.12); for (const y of [0.62, 0.78, 0.92]) box(M.matte, 0x7c5230, 0, y, 0.0 - (y - 0.45) * 0.14, L, 0.1, 0.03); for (const s of [-1, 0, 1]) { box(M.matte, 0x2a2f2c, s * (L / 2 - 0.12), 0.22, 0.24, 0.05, 0.44, 0.36); box(M.matte, 0x2a2f2c, s * (L / 2 - 0.12), 0.68, -0.03, 0.045, 0.52, 0.04); } });
  bench(-18.6, -36.9, 0, 3.2); bench(-18.6, -37.0, Math.PI, 3.2); bench(-18.2, -40.6, 0, 3.6); bench(ix0 + 0.06, -41.6, Math.PI / 2, 2.4);
  // stove-pipe ash stand, tea urn on a table, luggage, a cage
  box(M.matte, C.wood, -14.85, SW + 0.72, -39.4, 0.7, 0.05, 1.3); for (const a of [-0.55, 0.55]) box(M.matte, C.woodDark, -14.85, SW + 0.35, -39.4 + a, 0.6, 0.7, 0.05); B.add('cylF', M.metal, 0xb08a3c, -14.85, SW + 0.98, -39.6, 0.32, 0.46, 0.32); B.add('cone', M.metal, 0xb08a3c, -14.85, SW + 1.27, -39.6, 0.3, 0.14, 0.3); for (let i = 0; i < 4; i++) B.add('tub', M.matte, 0xd8d4c4, -14.95 + (i % 2) * 0.16, SW + 0.79, -39.15 + ((i / 2) | 0) * 0.14, 0.09, 0.09, 0.09);
  box(M.matte, 0x5a3522, -16.6, SW + 0.21, -36.4, 0.6, 0.42, 0.22, 0.3); box(M.matte, 0x3c4a44, -20.9, SW + 0.2, -38.9, 0.24, 0.4, 0.62, 0.1); B.add('ball', M.matte, 0x7a4a5a, -16.7, SW + 0.24, -40.1, 0.5, 0.46, 0.46);
  // enamel lamps on rods: they also throw the light that falls out of the windows on the paving
  for (const [x, z] of [[-19.9, -37.4], [-16.2, -37.4], [-19.9, -41.6], [-16.2, -41.6]]) { B.bar(M.matte, 0x0c0e0f, [x, 3.32, z], [x, H - 0.14, z], 0.01); B.add('cone', M.metal, 0x34574c, x, 3.3, z, 0.52, 0.16, 0.52); lamp(x, 3.2, z, 0.1, 0xffd694, 2.4, 2.6, 7.5); halo(x, 3.18, z, 0.7, 0xffc27a, 0.3); }
  for (const x of FRONT) shine(x, 2.0, Z1 + 0.25, 1.5, 7, 0xffc88a, 0.45, 0.9);
  const y = SW;
  person(-19.5, -36.72, 0, 'sit_read', { y, look: { coat: 0x5c6a70, pants: 0x23262a } }); person(-17.8, -36.72, 0.15, 'sit_talk', { y, look: { coat: 0x7a4438, pants: 0x2a2c30 } });
  person(-19.0, -40.42, 0.1, 'sit', { y, look: { coat: 0x46525c, pants: 0x1f2428 } }); person(-16.5, -38.7, 2.6, 'stand', { y, look: { coat: 0x8a7a5a, pants: 0x25282c, hat: 0x5a4a34 } }); person(-15.2, -35.6, 0.35, 'smoke', { y, look: { coat: 0x33424a, pants: 0x1c2024 } });
  // glass
  const g = [], quad = (x, z, ry) => g.push(new THREE.PlaneGeometry(W - 0.08, Y1 - Y0 - 0.08).rotateY(ry).translate(x, (Y0 + Y1) / 2, z).toNonIndexed());
  FRONT.forEach((x) => quad(x, Z1 - 0.09, 0)); EAST.forEach((z) => quad(X1 - 0.09, z, Math.PI / 2));
  const geo = new THREE.BufferGeometry(); for (const [k, n] of [['position', 3], ['normal', 3], ['uv', 2]]) geo.setAttribute(k, new THREE.Float32BufferAttribute(g.flatMap((q) => [...q.attributes[k].array]), n));
  const glass = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ name: 'harbourfront.glass', color: 0x1c2624, roughness: 0.06, metalness: 0.3, transparent: true, opacity: 0.16, depthWrite: false })); glass.name = 'harbourfront.glass'; glass.matrixAutoUpdate = false; group.add(glass);
}
