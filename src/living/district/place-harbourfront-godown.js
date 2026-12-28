// Walking only: inside the open bay of the godown (4.8 m wide, 2.5 m deep, its back the brick of the house): racks to the
// ceiling with crates, sacks and drums, a rail with a chain hoist, a clerk at his desk and a man with a loaded sack barrow.
import { COAT } from './place-coats.js';

export function fillGodown({ B, M, C, box, post, crate, sack, drum, bulb, person, SW, rnd }, F) {
  const Z0 = -30.2, Z1 = -25.4, zc = (Z0 + Z1) / 2, back = -42.95, WOOD = 0x5a4029, DARK = 0x33261a;
  // ceiling boards between joists, a bressummer, brick piers against the back wall, a limewashed foot
  B.coated(COAT.planks, () => box(M.matte, 0x4a3a28, F - 1.3, 4.4, zc, 2.5, 0.05, Z1 - Z0)); for (let k = 0; k < 6; k++) box(M.matte, DARK, F - 1.3, 4.3, Z0 + 0.4 + k * 0.8, 2.5, 0.16, 0.09);
  for (const z of [Z0 + 0.2, zc, Z1 - 0.2]) box(M.brick, 0x7a6152, back + 0.07, 2.2, z, 0.14, 4.4, 0.4); B.coated(COAT.plaster, () => box(M.matte, 0x6f6a58, back + 0.02, SW + 0.6, zc, 0.03, 1.2, Z1 - Z0));
  // racks along the back: uprights, three boards, each bay filled its own way
  const X = back + 0.52; for (const z of [Z0 + 0.12, -28.6, -27.05, Z1 - 0.12]) for (const e of [-0.36, 0.36]) box(M.matte, WOOD, X + e, SW + 1.75, z, 0.08, 3.5, 0.08);
  for (const y of [1.0, 1.95, 2.9]) { B.coated(COAT.wood, () => box(M.matte, WOOD, X, SW + y, zc, 0.8, 0.05, Z1 - Z0 - 0.1)); box(M.matte, DARK, X + 0.38, SW + y - 0.06, zc, 0.05, 0.1, Z1 - Z0 - 0.1); }
  const FILL = [['c', 's', 'c'], ['d', 'c', 'b'], ['s', 'b', 'c'], ['c', 's', 'b']], HUE = [C.woodPale, C.wood, 0x7a6a4a, 0x6a4a30], JUTE = [0x9a8a66, 0x8a7a58, 0xa89470];
  FILL.forEach((row, j) => row.forEach((what, i) => { const z = [-29.35, -27.83, -26.3][i], y = SW + [0.02, 1.03, 1.98, 2.93][j];
    if (what === 'c') for (let k = 0; k < 2; k++) { crate(X, y, z + (k - 0.5) * 0.68, 0.6, 0.42, 0.6, Math.PI / 2 + (rnd() - 0.5) * 0.12, HUE[(rnd() * 4) | 0]); if (j < 3 && rnd() < 0.8) crate(X - 0.02, y + 0.42, z + (k - 0.5) * 0.66, 0.56, 0.36, 0.56, Math.PI / 2 + (rnd() - 0.5) * 0.2, HUE[(rnd() * 4) | 0]); }
    else if (what === 's') for (let k = 0; k < 6; k++) sack(X, y + 0.2 * (k >> 1), z + ((k & 1) - 0.5) * 0.62, (rnd() - 0.5) * 0.3, JUTE[k % 3]);
    else if (what === 'd') { drum(X, z - 0.33, y); drum(X, z + 0.33, y, 0x3a4f5a); }
    else for (let k = 0; k < 3; k++) { const v = z + (k - 1) * 0.42; B.add('tub', M.matte, 0x5e4824, X, y + 0.2, v, 0.38, 0.4, 0.38); B.add('ringS', M.matte, 0x7a6034, X, y + 0.4, v, 0.37, 0.37, 0.45, 0, Math.PI / 2); B.add('ball', M.matte, [0x6a4a2a, 0x8a6a3a, 0x5a3a28][k], X, y + 0.38, v, 0.34, 0.16, 0.34); }
  }));
  // sacks heaped on the floor in front, crates by the door jamb
  for (let k = 0; k < 9; k++) { const row = k < 4 ? 0 : k < 7 ? 1 : 2, i = k - [0, 4, 7][row]; sack(F - 1.25 + (rnd() - 0.5) * 0.08, SW + row * 0.22, -29.55 + i * 0.52 + row * 0.26, Math.PI / 2 + (rnd() - 0.5) * 0.25, JUTE[k % 3]); }
  crate(F - 0.6, SW, -25.85, 0.7, 0.5, 0.6, 0.1); crate(F - 0.62, SW + 0.5, -25.84, 0.62, 0.42, 0.55, -0.12, C.wood); for (let k = 0; k < 3; k++) B.add('ringS', M.matte, 0x7a6a48, F - 0.62, SW + 0.945 + k * 0.035, -25.84, 0.36 - k * 0.02, 0.36 - k * 0.02, 0.5, 0, Math.PI / 2);
  // hoist: a rail out of the gable, trolley, chain, block and hook
  box(M.metal, 0x2c3234, F - 1.0, 4.12, -27.6, 2.6, 0.16, 0.09); box(M.metal, 0x2c3a38, F - 0.75, 3.98, -27.6, 0.3, 0.2, 0.2); for (const e of [-0.03, 0.05]) for (let k = 0; k < 14; k++) box(M.metal, 0x596062, F - 0.75 + e, 3.86 - k * 0.09, -27.6, 0.022, 0.075, 0.012, (k % 2) * 1.57);
  B.add('ball', M.metal, 0x4a2a20, F - 0.74, 2.6, -27.6, 0.17, 0.24, 0.12); for (let k = 0; k < 7; k++) { const a = -0.6 + k * 0.62, b = a + 0.62, P = (t) => [F - 0.74, 2.36 + Math.cos(t) * 0.09 - 0.05, -27.6 + Math.sin(t) * 0.09]; B.bar(M.metal, 0x7a8284, P(a), P(b), 0.016); } B.bar(M.matte, C.rope, [F - 0.66, 3.9, -27.52], [F - 0.6, 1.2, -27.45], 0.012);
  // hooks with rope and a tarpaulin on the pier, a slate with the day's lighters, a desk with the ledger
  for (const [y, z] of [[2.5, -25.44], [2.45, -25.44]]) B.bar(M.metal, C.iron, [F - 0.9 - (y - 2.45) * 8, y, z], [F - 0.9 - (y - 2.45) * 8, y + 0.02, z - 0.12], 0.012); B.add('ringS', M.matte, C.rope, F - 0.9, 2.24, -25.47, 0.34, 0.44, 0.5); B.add('ringS', M.matte, 0x7a6a48, F - 1.3, 2.28, -25.47, 0.32, 0.42, 0.5);
  box(M.matte, WOOD, F - 1.75, SW + 0.55, -26.35, 0.5, 1.1, 0.6); B.coated(COAT.top, () => box(M.matte, 0x7a5636, F - 1.75, SW + 1.12, -26.35, 0.56, 0.04, 0.68)); box(M.matte, 0xc8bc98, F - 1.72, SW + 1.15, -26.4, 0.3, 0.025, 0.42, 0.1); box(M.matte, 0x4a1e18, F - 1.78, SW + 1.17, -26.12, 0.2, 0.05, 0.14);
  bulb(F - 1.35, 2.75, -28.7, 1.5, 0.8);
  person(F - 1.25, -26.38, -Math.PI / 2, 'phone', { y: SW, look: { sex: 'm', hair: 0x1a1614, coat: 0x8f9a98, pants: 0x2a2e32, wear: 'shirt' } });
  // the barrow: ash shafts, iron toe, two wheels, three sacks strapped on; the man has just set it down
  B.at(F - 0.3, SW, -27.9, Math.PI / 2 - 0.35, () => {
    for (const s of [-1, 1]) { B.bar(M.matte, 0x8a6a42, [s * 0.2, 0.1, 0.14], [s * 0.21, 1.1, -0.34], 0.022); B.add('cylF', M.matte, 0x1a1816, s * 0.27, 0.13, 0.08, 0.26, 0.05, 0.26, 0, 0, Math.PI / 2); } for (const [y, z] of [[0.32, 0.03], [0.6, -0.1], [0.88, -0.23]]) box(M.matte, 0x7a5a38, 0, y, z, 0.42, 0.05, 0.025);
    box(M.metal, C.iron, 0, 0.05, 0.28, 0.4, 0.02, 0.28); for (let k = 0; k < 3; k++) B.add('ball', M.matte, JUTE[k], (k % 2) * 0.03, 0.2 + k * 0.25, 0.27 - k * 0.115, 0.66, 0.3, 0.46, 0.08 * (k - 1), 0.44); B.bar(M.matte, 0x3a2a1a, [-0.22, 0.72, -0.12], [0.22, 0.72, -0.12], 0.012);
    person(0, -0.78, 0, 'lean', { look: { sex: 'm', hair: 0x15110f, coat: 0x6a6450, pants: 0x2b2d2e, wear: 'singlet', headwear: 'cap', hat: 0x3a3a34 } });
  });
  post(M.metal, C.iron, F - 0.08, SW, 0.5, Z1 + 0.12, 0.05);
}
