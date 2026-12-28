// Walking only: the ferry pier's hall from close by. Boarded ceiling and dado, distempered walls with their stains, bills in
// frames, iron turnstiles with brass lids. The solids stand where the plain ones stood; the film keeps those.
import { COAT } from './place-coats.js';

export function dressPierHall({ B, M, box, pane, post, trim, C, SW }) {
  const Z0 = -45.95, Z1 = -34.05, zc = (Z0 + Z1) / 2, L = Z1 - Z0, WOOD = 0x5a3f28, PALE = 0x7a5a38, BRASS = 0xb08a3c, STEEL = 0x9aa2a4, sheet = (col, x, y, z, w, h, ry, rx = 0) => B.add('plane', M.matte, col, x, y, z, w, h, 1, ry, rx);
  // ---- ceiling: boards along the hall between green beams, a cornice; walls: matchboard dado, rail, distemper, picture rail
  B.coated(COAT.planks, () => { for (let k = 0; k < 8; k++) sheet(PALE, -29.47 + k * 0.99, 4.072, zc, 0.99, L, 0, Math.PI / 2); });
  for (const [s, ry] of [[-1, Math.PI / 2], [1, -Math.PI / 2]]) {
    const x = -26 + s * 3.985, at = (d) => x - s * d;
    for (let k = 0; k < 4; k++) { const z = Z0 + L * (k + 0.5) / 4; B.coated(COAT.plaster, () => sheet(0xb3a47c, at(0.0), 2.72, z, L / 4, 2.72, ry)); B.coated(COAT.boards, () => sheet(0x33594d, at(0.012), 0.76, z, L / 4, 1.2, ry)); }
    B.coated(COAT.paint, () => { box(M.matte, 0x24443a, at(0.03), 1.38, zc, 0.07, 0.07, L); box(M.matte, 0x24443a, at(0.03), SW + 0.09, zc, 0.06, 0.18, L); box(M.matte, 0x4a5a4c, at(0.03), 3.35, zc, 0.05, 0.05, L); box(M.matte, 0x4a5a4c, at(0.05), 4.0, zc, 0.12, 0.12, L); });
    for (const z of [-35.4, -44.9]) { B.bar(M.metal, 0x5a625c, [at(0.07), SW, z], [at(0.07), 4.0, z], 0.035); for (const y of [0.9, 2.3, 3.6]) box(M.metal, C.iron, at(0.05), y, z, 0.08, 0.04, 0.12); }
    B.bar(M.metal, 0x8a8468, [at(0.03), 3.46, Z0 + 0.3], [at(0.03), 3.46, Z1 - 0.3], 0.012);
    // framed print: sailing map, island boat, tea, rules
    const frame = (name, z, y, w, h) => { B.coated(COAT.wood, () => { for (const e of [-1, 1]) { box(M.matte, WOOD, at(0.03), y + e * (h / 2 + 0.03), z, 0.05, 0.06, w + 0.12); box(M.matte, WOOD, at(0.03), y, z + e * (w / 2 + 0.03), 0.05, h, 0.06); } }); pane(name, at(0.028), y, z, w, h, ry, 0.42); };
    frame(s < 0 ? 'hallMap' : 'hallRules', -36.35, 2.2, s < 0 ? 1.26 : 0.78, s < 0 ? 0.9 : 1.09); frame('hallShip', -39.45, 2.25, 0.86, 1.22); frame('hallTea', -40.65, 2.25, 0.86, 1.22);
    B.coated(COAT.wood, () => box(M.matte, WOOD, at(0.025), 2.1, -42.4, 0.05, 1.56, 1.26)); pane('fares', at(0.054), 2.1, -42.4, 1.1, 1.4, ry, 0.6);
  }
  // ---- turnstiles: fluted iron posts, a panelled body, a brass lid with the coin slot, three arms on a boss; a chain where nobody passes
  for (const a of [-29.45, -24.45]) for (let i = 0; i < 3; i++) B.at(a + i * 0.95, SW, -37.2, 0, () => {
    B.coated(COAT.paint, () => { box(M.matte, 0x26483d, 0, 0.05, 0, 0.3, 0.1, 1.16); box(M.matte, 0x2f5a4c, 0, 0.5, 0, 0.17, 0.82, 0.8); for (const e of [-1, 1]) { box(M.matte, 0x26483d, 0, 0.5, e * 0.47, 0.24, 0.84, 0.16); for (const q of [-1, 1]) { box(M.matte, 0x3d6b5b, q * 0.088, 0.5, e * 0.2, 0.012, 0.6, 0.3); box(M.matte, 0x26483d, q * 0.096, 0.5, e * 0.2, 0.008, 0.48, 0.2); } } box(M.matte, 0x26483d, 0, 0.92, 0, 0.26, 0.05, 1.12); });
    B.add('cylF', M.metal, BRASS, 0, 0.945, 0, 0.25, 1.1, 0.25, 0, Math.PI / 2); box(M.metal, STEEL, 0, 1.066, 0.3, 0.1, 0.012, 0.14); box(M.metal, 0x14181a, 0, 1.074, 0.3, 0.012, 0.004, 0.05); for (const z of [-0.5, 0.5]) for (const y of [0.16, 0.86]) for (const e of [-0.08, 0.08]) B.add('ball', M.metal, BRASS, e, y, z * 1.11, 0.03, 0.03, 0.02);
    pane('gateNo', 0, 0.62, 0.556, 0.19, 0.135, 0, 0.5);
    if (i < 2) { B.add('cylF', M.metal, BRASS, 0.13, 0.86, 0, 0.15, 0.09, 0.15, 0, 0, Math.PI / 2); for (let k = 0; k < 3; k++) { const q = k * 2.09 + 0.5; B.bar(M.metal, STEEL, [0.15, 0.86, 0], [0.7, 0.86 + Math.cos(q) * 0.25, Math.sin(q) * 0.34], 0.019); B.add('ball', M.metal, STEEL, 0.7, 0.86 + Math.cos(q) * 0.25, Math.sin(q) * 0.34, 0.05, 0.05, 0.05); } }
  });
  // ---- what stands about: spittoon, a fire bucket on its hook, a weighing machine, a broom against the post
  for (const [x, z] of [[-29.6, -38.5], [-22.45, -43.95]]) { B.add('tub', M.metal, BRASS, x, SW + 0.12, z, 0.26, 0.24, 0.26); B.add('ring', M.metal, BRASS, x, SW + 0.24, z, 0.25, 0.25, 0.2, 0, Math.PI / 2); }
  for (const z of [-43.55, -43.2]) { B.add('tub', M.metal, 0x8a2c1e, -22.16, 1.9, z, 0.24, 0.26, 0.24); B.bar(M.metal, C.iron, [-22.05, 2.12, z], [-22.16, 2.05, z], 0.008); }
}
