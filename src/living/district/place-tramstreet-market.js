// Night market along the day row: a line of stalls z 75.4..77.6 (tables, canopies, bulbs, goods in piles, a seller
// each), a lane behind them (z 77.6..79.6) to the shopfronts, and the dressing of those fronts.
import { SW, text } from './place-tramstreet-kit.js';
import { WALKING } from './walking.js';
import { plantShape } from './plants-walk.js';

const WOOD = 0x5a4430, DARK = 0x2a2018, IRON = 0x24292c, PAPER = 0xd8c9a4, CREAM = 0xd9ccb0, STEEL = 0x9aa2a4;
const CLOTHS = [0x3f7f78, 0xb8863c, 0x355a86, 0x8c4638, 0xcdbb94, 0x5d7f4e, 0x77506e, 0xc9a35a, 0x4c8b9a, 0xa7a38f];
const SHIRTS = [0xd6d2c4, 0x5a7d92, 0x9aa88a, 0xb99a62, 0x39505c, 0x7b5a4a];
const POST = WALKING ? 0.034 : 0.03;
const look = (coat, pants, more = {}) => ({ coat, pants, ...more });

// Stall frame. Local frame: origin on the pavement at the customer edge, +z away from the customer, x along the row.
function frame(K, w, { canopy = [0x4a7466, 0xcfc3a4], sign, lit = false, depth = 2.2, table = 1.0, h = 2.3, back = null, apron = 0x3a4a44, bulbs = 2, color, power = 1 } = {}) {
  const hw = w / 2, sag = K.jit(0.04);
  for (const x of [-hw + 0.06, hw - 0.06]) { K.rod(WOOD, [x, 0, 0.02], [x, h + 0.02, 0.02], POST); K.rod(WOOD, [x, 0, depth - 0.1], [x, h + 0.42, depth - 0.1], POST); K.rod(WOOD, [x, h, 0], [x, h + 0.42, depth], 0.022); }
  K.rod(WOOD, [-hw, h - 0.02, 0.02], [hw, h - 0.02, 0.02], 0.022); K.rod(WOOD, [-hw, h + 0.4, depth - 0.1], [hw, h + 0.4, depth - 0.1], 0.022);
  if (WALKING) K.apart(() => { for (const x of [-hw + 0.06, hw - 0.06]) { // lashings and stone feet
    for (const [y, z] of [[h - 0.02, 0.02], [h + 0.38, depth - 0.1]]) { K.cyl(0xa08c60, x, y - 0.01, z, 0.043, 0.043, 0.07, { seg: 8, coat: 4 }); K.ring(0xa08c60, x, y - 0.012, z, 0.044, 0.01, { rx: Math.PI / 2 + 0.3, seg: 7 }); } K.rod(0xa08c60, [x, h - 0.06, 0.05], [x + 0.03, h - 0.3, 0.07], 0.006, { seg: 3 });
    for (const z of [0.02, depth - 0.1]) K.box(0x7a7a72, x, 0.05, z, 0.17, 0.1, 0.17, { coat: 5 });
  } });
  const n = Math.max(4, Math.round(w / 0.32));
  const roof = (u, v) => [(u - 0.5) * (w + 0.36), h + 0.03 + 0.42 * v - Math.sin(v * Math.PI) * (0.07 + sag) - Math.abs(Math.sin(u * Math.PI * 2)) * 0.03 * Math.sin(v * Math.PI), -0.62 + v * (depth + 0.72)];
  K.cloth(canopy[0], roof, n, 3, { stripe: canopy[1], glow: 0.03 });
  K.cloth(canopy[0], (u, v) => [(u - 0.5) * (w + 0.36), h + 0.03 - v * (0.2 + 0.05 * Math.sin(u * n * Math.PI) ** 2), -0.62 - 0.02 * v], n, 1, { stripe: canopy[1], glow: 0.03 }); // valance
  if (back !== null && WALKING) { // hung from the pole, in folds to the ground, each part as light as the way it turns, or it was one flat brown sheet; a wet dark hem and a turned top
    const base = new K.THREE.Color(back).multiplyScalar(2.1), tone = new K.THREE.Color(), turn = (u) => u * w * 7 + 1.3 * Math.sin(u * w * 2.1);
    const shade = (u, v) => tone.copy(base).multiplyScalar((1 + 0.5 * Math.cos(turn(u))) * (v < 0.01 ? 0.5 : v > 0.99 ? 1.45 : 1)).getHex();
    K.cloth(base.getHex(), (u, v) => { const f = 1 - v, q = Math.sin(turn(u)) * (0.025 + 0.075 * f) + 0.04 * Math.sin(u * w * 1.7 + 2) * f; return [(u - 0.5) * (w - 0.1) * (1 + 0.012 * Math.sin(v * 9)), 0.08 + 0.05 * Math.sin(u * w * 5) ** 2 + v * (h + 0.25 - 0.03 * Math.abs(Math.sin(u * w * 3.1))), depth - 0.06 + 0.07 * f + q + 0.05 * f]; }, Math.round(w * 16), 14, { shade });
  }
  else if (back !== null) K.cloth(back, (u, v) => [(u - 0.5) * (w - 0.1) , 0.1 + v * (h + 0.25), depth - 0.12 + Math.sin(u * 17) * 0.03], 8, 3);
  if (table) {
    K.box(WOOD, 0, 0.78, table / 2, w - 0.16, 0.05, table);
    K.cloth(apron, (u, v) => [(u - 0.5) * (w - 0.16), 0.78 - v * 0.62, -0.01 + Math.sin(u * 40) * 0.018 * v], Math.round(w * 6), 2);
    for (const x of [-hw + 0.16, hw - 0.16]) K.cloth(apron, (u, v) => [x, 0.78 - v * 0.62, u * table], 2, 2);
    K.collide(0, 0.7, table / 2, hw, 0.7, table / 2);
  }
  for (const x of [-hw + 0.06, hw - 0.06]) K.collide(x, 1.2, depth - 0.1, 0.05, 1.2, 0.05);
  for (let i = 0; i < bulbs; i++) K.bulb((i + 0.5) / bulbs * w - hw, h - 0.42, 0.42, { cord: 0.42, color, i: power, shade: K.pick([0x3d5a4c, 0x5d3a2c, 0x2f3f48]) });
  if (sign) {
    const sw = Math.min(w * 0.62, 1.7), sh = 0.42;
    K.box(DARK, 0, h + 0.3, -0.66, sw + 0.08, sh + 0.08, 0.05);
    K.picture(K.cell(`stall${sign.join()}`, 320, 80, text(sign[0], sign[1], sign[2])), 0, h + 0.3, -0.69, sw, sh, { ry: Math.PI, glow: lit ? 0.75 : 0.16 });
  }
}
// On foot: thick and thin bolts, plain, striped and checked, some half sold, wound on boards or rolls, with folded lengths between them
function boltTable(K, x0, x1) {
  const roll = (x, y, r) => { const col = K.pick(CLOTHS), L = 0.56 + 0.2 * K.rnd(), z = 0.44 + K.jit(0.05), kind = K.rnd(), q = { rx: Math.PI / 2, seg: 13 }, ry = K.jit(0.035), two = K.pick(CLOTHS);
    K.at(x, y, z, ry, () => { K.cyl(col, 0, 0, 0, r, r, L, { ...q, coat: 4, base: true }); for (const [k, c] of [[0.8, 0.72], [0.55, 1.12], [0.34, 0.8]]) K.cyl(new K.THREE.Color(col).multiplyScalar(c).getHex(), 0, 0, 0, r * k, r * k, L + 0.004 + (1 - k) * 0.01, { ...q, coat: 4, base: true }); K.cyl(PAPER, 0, 0, 0, 0.017, 0.017, L + 0.07, { rx: Math.PI / 2, seg: 7, base: true });
      if (kind < 0.4) for (let k = 0; k < 5; k++) K.cyl(two, 0, 0, -L * 0.38 + k * L * 0.19, r * 1.008, r * 1.008, 0.014 + 0.02 * (k % 2), { ...q, open: true, coat: 4 }); else if (kind < 0.62) K.cyl(0xe2d6b4, 0, 0, -L * 0.3, r * 1.012, r * 1.012, 0.05, { ...q, open: true }); }); };
  let x = x0, prev = null;
  while (x < x1 - 0.1) {
    if (K.rnd() < 0.24 && x < x1 - 0.42) { let y = 0.808; const n = 4 + Math.floor(K.rnd() * 5), a = 0.3 + K.rnd() * 0.06; for (let k = 0; k < n; k++) { const h = 0.026 + 0.022 * K.rnd(), c = K.pick(CLOTHS), e = K.jit(0.012); K.box(c, x + a / 2 + e, y + h / 2, 0.4, a, h * 0.92, 0.46, { ry: K.jit(0.03), coat: 4, fine: 0 }); K.cyl(c, x + a / 2 + e, y + h / 2, 0.17, h * 0.46, h * 0.46, a, { rz: Math.PI / 2, seg: 8, coat: 4 }); y += h; } x += a + 0.03; prev = null; continue; } // folded lengths, the fold to the front
    const r = 0.052 + 0.044 * K.rnd(); roll(x + r, 0.806 + r, r); if (prev && K.rnd() < 0.72) { const [px, pr] = prev, q = 0.05 + 0.03 * K.rnd(), a = pr + q, b = r + q, dx = x + r - px, dy = r - pr, l = Math.hypot(dx, dy), t = (a * a - b * b + l * l) / (2 * l), m = Math.sqrt(Math.max(0, a * a - t * t)); roll(px + (dx * t - dy * m) / l, 0.806 + pr + (dy * t + dx * m) / l, q); } // in the hollow between two
    prev = [x + r, r]; x += r * 2 + 0.004;
  }
}
const seller = (K, x, z, act, coat, more = {}) => K.who(act, x, z - 0.08, Math.PI, look(coat, 0x2a3238, more));
const cards = (K, list, x, y, z, ry = Math.PI) => { const [t, bg] = K.pick(list); K.picture(K.cell(`tag${t}`, 96, 64, text(t, '#2a1a12', bg, { border: false })), x, y, z, 0.2, 0.13, { ry, rx: -0.2, glow: 0.05 }); };
const TAGS = [['平賣', '#e0cf9c'], ['大平', '#d9b86c'], ['新', '#cfd6c0']];

const STALLS = {
  cloth(K, w, i) {
    frame(K, w, { canopy: [0x426d78, 0xcfc3a4], sign: ['永興綢緞', '#efe0b8', '#2b4038'], back: 0x4a4038, apron: 0x574233 });
    if (WALKING) K.apart(() => boltTable(K, -w / 2 + 0.2, w / 2 - 0.72));
    else for (let k = 0; k < Math.floor((w - 0.4) / 0.19); k++) for (let r = 0; r < 3 - (k % 3 === 2 ? 1 : 0); r++) { // bolts lying end-on to the customer
      const x = -w / 2 + 0.3 + k * 0.19 + (r % 2) * 0.09; if (x > w / 2 - 0.25) continue;
      const col = K.pick(CLOTHS); K.cyl(col, x, 0.89 + r * 0.155, 0.42, 0.085, 0.085, 0.72 + K.jit(0.06), { rx: Math.PI / 2, seg: WALKING ? 11 : 7, coat: 4 }); K.cyl(PAPER, x, 0.89 + r * 0.155, 0.42, 0.025, 0.025, 0.84, { rx: Math.PI / 2, seg: 4 });
    }
    for (let k = 0; k < Math.floor(w / 0.5); k++) { // lengths hanging from the back rail
      const x = -w / 2 + 0.35 + k * 0.5, col = CLOTHS[(k * 3 + i) % CLOTHS.length], drop = 1.35 + K.jit(0.2);
      if (!WALKING) K.cloth(col, (u, v) => [x + (u - 0.5) * 0.42, 2.5 - v * drop, 1.95 + Math.sin(u * 14 + k) * 0.045 * (0.3 + v)], 8, 3);
      else { // on foot: each length gathered where it hangs, falling in deep folds that open towards a hem that is not level, some striped, stirred a little
        const q = k * 2.3 + i * 1.7, wide = 0.4 + 0.07 * Math.sin(q), sway = 0.035 * Math.sin(q * 1.9);
        K.cloth(col, (u, v) => { const open = 0.62 + 0.38 * Math.min(1, v * 1.8); return [x + (u - 0.5) * wide * open + sway * v * v + 0.012 * Math.sin(v * 9 + q) * v, 2.5 - v * drop * (1 - 0.07 * Math.sin(u * 4.3 + q) ** 2), 1.95 + (Math.sin(u * 17 + q + v * 1.6) * 0.055 + Math.sin(u * 7 - q) * 0.025) * (0.35 + 0.65 * v)]; }, 22, 9, k % 3 === 1 ? { stripe: CLOTHS[(k * 5 + i + 4) % CLOTHS.length] } : undefined);
        K.box(0x5a3c24, x, 2.51, 1.95, wide * 0.66, 0.035, 0.07);
      }
    }
    for (let k = 0; k < 3; k++) shirt(K, -w / 2 + 0.5 + k * (w - 1) / 2, 2.16, 0.0, K.pick(SHIRTS), 0.1);
    cards(K, TAGS, -w / 2 + 0.5, 1.0, -0.02);
    K.box(0xd9d2bd, w / 2 - 0.4, 0.83, 0.16, 0.44, 0.03, 0.3); K.rod(STEEL, [w / 2 - 0.6, 0.86, 0.1], [w / 2 - 0.25, 0.86, 0.2], 0.008); // cutting board, rule
    seller(K, 0.5, 1.5, 'serve', 0x5a6d74);
  },
  toys(K, w) {
    frame(K, w, { canopy: [0xb58a3e, 0xd8ccb0], sign: ['大平賣', '#fbe7b0', '#7e2a1d'], lit: true, back: 0x33474c, apron: 0x7a5a2c });
    const col = [0xd0a02c, 0x3f8fa0, 0xc05a38, 0x6b9a58, 0xe0d2a8, 0x8a6aa0];
    for (let r = 0; r < 3; r++) for (let k = 0; k < Math.floor((w - 0.3) / 0.21); k++) {
      const x = -w / 2 + 0.24 + k * 0.21 + K.jit(0.03), z = 0.14 + r * 0.28, y = 0.805 + r * 0.07, c = K.pick(col), kind = Math.floor(K.rnd() * 5);
      if (r) K.box(DARK, x, y - 0.03, z, 0.21, 0.07, 0.26, { fine: 0, vary: 0 });
      if (WALKING) { K.apart(() => toy(K, kind, x, y, z, c)); for (let n = [6, 6, 1, 3, 2][kind]; n > 0; n--) K.rnd(); } // close by the plain shapes read as blocks; as many chances are drawn, so nothing else moves
      else if (kind === 0) { K.box(c, x, y + 0.08, z, 0.09, 0.1, 0.07); K.box(STEEL, x, y + 0.17, z, 0.07, 0.07, 0.06); for (const e of [-1, 1]) { K.box(STEEL, x + e * 0.065, y + 0.08, z, 0.025, 0.1, 0.03); K.box(0x3a3f44, x + e * 0.025, y + 0.015, z, 0.035, 0.04, 0.06); } } // tin robot
      else if (kind === 1) { K.box(c, x, y + 0.055, z, 0.1, 0.05, 0.17, { m: 'gloss' }); K.box(CREAM, x, y + 0.1, z + 0.01, 0.085, 0.05, 0.08); for (const e of [-1, 1]) for (const f of [-1, 1]) K.cyl(0x16191b, x + e * 0.05, y + 0.025, z + f * 0.05, 0.024, 0.024, 0.02, { rz: Math.PI / 2, seg: 5 }); } // tin car
      else if (kind === 2) K.ball(c, x, y + 0.075, z, 0.075, 0.075, 0.075, { m: 'gloss' });
      else if (kind === 3) { K.cyl(c, x, y + 0.07, z, 0.03, 0.07, 0.14); K.ball(0xe0b894, x, y + 0.17, z, 0.04); K.ball(0x1c1612, x, y + 0.185, z + 0.008, 0.043, 0.036, 0.043); } // doll
      else { K.cyl(c, x, y + 0.05, z, 0.07, 0.07, 0.1, { m: 'gloss' }); K.cyl(CREAM, x, y + 0.05, z, 0.072, 0.072, 0.03); } // drum
    }
    for (let k = 0; k < 6; k++) pinwheel(K, -w / 2 + 0.4 + k * (w - 0.8) / 5, 1.5 + (k % 2) * 0.16, 0.86, col[k % col.length], 0.13);
    for (let k = 0; k < 3; k++) kite(K, -w / 2 + 0.6 + k * (w - 1.2) / 2, 1.85, 1.95, col[(k * 2 + 1) % 6], col[(k * 2 + 4) % 6]);
    seller(K, -0.6, 1.5, 'stand', 0x7a5c44, { hair: 0x8f8f88 });
  },
  tea(K, w) {
    frame(K, w, { canopy: [0x3f6b52, 0x3f6b52], sign: ['涼茶', '#1f3a2a', '#e6d9ae'], lit: true, back: 0x2a3a30, apron: 0x3c2c20 });
    const urn = [[0.0, 0], [0.24, 0.0], [0.3, 0.1], [0.31, 0.32], [0.24, 0.46], [0.13, 0.52], [0.12, 0.56], [0.17, 0.58], [0.08, 0.68], [0.03, 0.72], [0.045, 0.77], [0, 0.8]];
    for (const [x, s] of [[-w / 2 + 0.55, 1.15], [w / 2 - 0.55, 1.0]]) { K.lathe(WALKING ? 0x9a5a20 : 0xb87d3a, x, 0.81, 0.55, urn, { s, m: 'gloss', seg: WALKING ? 32 : 16, glow: 0.04 }); if (WALKING) K.apart(() => urnDress(K, x, s)); K.rod(0xc99a4c, [x, 0.92, 0.24], [x, 0.92, 0.14], 0.02); K.steam(x, 0.81 + 0.8 * s, 0.55, 5, 0.3, 0.9, 0.09); }
    for (let r = 0; r < 2; r++) for (let k = 0; k < 7; k++) { const x = -0.6 + k * 0.2, z = 0.16 + r * 0.24; if (Math.abs(x) > w / 2 - 0.85) continue; K.cyl(0xe4dcc4, x, 0.845, z, 0.07, 0.045, 0.075, { m: 'gloss' }); K.cyl(0x3a2414, x, 0.884, z, 0.062, 0.062, 0.004); if (r) K.box(0x9fb3a6, x, 0.893, z, 0.13, 0.008, 0.13, { fine: 0 }); }
    for (let r = 0; r < 2; r++) for (let k = 0; k < Math.floor((w - 0.5) / 0.24); k++) { // jars of roots and flowers on the back shelf
      const x = -w / 2 + 0.36 + k * 0.24, y = 1.1 + r * 0.42; K.cyl(K.pick([0x8a5a2c, 0xc79a48, 0x5e6e3c, 0x6e3a22, 0xb8a878]), x, y + 0.12, 1.85, 0.085, 0.085, 0.22, { m: 'gloss' }); K.cyl(0x3a2a1c, x, y + 0.25, 1.85, 0.06, 0.06, 0.04);
    }
    for (const y of [1.08, 1.5]) K.box(WOOD, 0, y, 1.87, w - 0.3, 0.035, 0.26);
    seller(K, 0, 1.45, 'serve', 0xb9b5a4, { hair: 0x9a9a92 });
  },
  fish(K, w) {
    frame(K, w, { canopy: [0x33566a, 0x33566a], sign: ['海記', '#d8f0ea', '#12333a'], lit: true, table: 0, bulbs: 1, color: 0xcfe6e0, power: 0.6 });
    const n = Math.floor((w - 0.2) / 0.78);
    for (let r = 0; r < 2; r++) for (let k = 0; k < n; k++) tank(K, -((n - 1) * 0.78) / 2 + k * 0.78, 0.5 + r * 0.56, 0.36 + r * 0.16, 0.72, 0.42, 0.44);
    for (const y of [0.46, 1.0]) K.box(IRON, 0, y, y > 0.8 ? 0.52 : 0.4, w - 0.16, 0.04, 0.6);
    for (const x of [-w / 2 + 0.1, w / 2 - 0.1]) for (const z of [0.12, 0.8]) K.rod(IRON, [x, 0, z], [x, 1.55, z], 0.02);
    K.collide(0, 0.8, 0.45, w / 2, 0.8, 0.45);
    K.rod(WOOD, [-w / 2, 2.12, -0.12], [w / 2, 2.12, -0.12], 0.015);
    for (let k = 0; k < Math.floor(w / 0.26); k++) { // goldfish in tied bags on a pole
      const x = -w / 2 + 0.2 + k * 0.26, y = 1.93 - (k % 2) * 0.09; K.rod(0xc9c2ac, [x, y + 0.06, -0.12], [x, 2.12, -0.12], 0.006, { seg: 3 });
      if (WALKING) { // seen from close by: a bag round at the bottom, drawn to a neck with red string, the water level in it
        K.lathe(0x7fc4c0, x, y - 0.035, -0.12, [[0, -0.092], [0.046, -0.086], [0.07, -0.06], [0.072, -0.026], [0.056, 0.02], [0.034, 0.058], [0.016, 0.084], [0.01, 0.1]], { m: 'glass', seg: 16 });
        K.lathe(0xd6ece8, x, y - 0.035, -0.12, [[0.009, 0.092], [0.016, 0.108], [0.034, 0.13]], { m: 'gloss', seg: 9 }); // the frill over the tie
        K.lathe(0x1e4246, x, y - 0.035, -0.12, [[0, -0.084], [0.042, -0.079], [0.063, -0.055], [0.065, -0.026], [0.056, -0.004], [0, -0.004]], { seg: 16 });
        K.ring(0xd8f0ea, x, y - 0.039, -0.12, 0.056, 0.0022, { glow: 0.45, seg: 16, rx: Math.PI / 2 }); // the water line catches the lamps
        for (const s of [-1, 1]) K.rod(0xf4fffc, [x + s * 0.046, y - 0.072, -0.176], [x + s * 0.038, y - 0.022, -0.168], 0.0022 + (s < 0 ? 0.0012 : 0), { seg: 3, glow: 0.7 }); // gleams down the film
        K.ball(0xb8321e, x, y + 0.058, -0.12, 0.017, 0.008, 0.017);
        for (const [dx, dz, dy] of [[-0.066, 0, -0.05], [0.066, 0, -0.05], [-0.028, -0.062, -0.042], [0.032, -0.062, -0.047]]) K.rod(0xbfe0dc, [x + dx * 0.12, y + 0.062, -0.12 + dz * 0.12], [x + dx, y + dy, -0.12 + dz], 0.0022, { seg: 3 }); // creases drawn up into the tie
      } else { K.ball(0x7fc4c0, x, y - 0.03, -0.12, 0.078, 0.098, 0.078, { m: 'glass' }); K.ball(0x3f8f92, x, y - 0.05, -0.12, 0.066, 0.06, 0.066, { glow: 0.35 }); }
      const fy = WALKING ? y - 0.068 : y - 0.05; // well under the water line
      if (!WALKING) K.ball(0xe07a2c, x + 0.02, fy, -0.185, 0.026, 0.013, 0.012, { glow: 0.7 });
      else for (const [dx, dy, q, way, col] of [[0.014, 0.006, 1, 1, 0xd8661e], [-0.022, -0.016, 0.66, k % 2 ? 1 : -1, k % 3 ? 0xe89038 : 0xc8381c]]) { // two small fish, each with head, back, eye and a forked tail
        const X = x + dx, Y = fy + dy;
        K.ball(col, X + way * 0.004 * q, Y, -0.186, 0.018 * q, 0.01 * q, 0.008, { glow: 0.45 }); K.ball(col, X - way * 0.012 * q, Y, -0.186, 0.012 * q, 0.006 * q, 0.005, { glow: 0.4 });
        for (const e of [-1, 1]) K.rod(col, [X - way * 0.018 * q, Y, -0.189], [X - way * 0.035 * q, Y + e * 0.012 * q, -0.189], 0.0028 * q, { seg: 3, glow: 0.45 });
        K.ball(0x181008, X + way * 0.016 * q, Y + 0.002 * q, -0.195, 0.0028 * q, 0.0028 * q, 0.002);
      }
    }
    for (const x of [-w / 2 - 0.25, w / 2 + 0.22]) { if (WALKING) K.apart(() => bucket(K, x, 0.3)); else { K.cyl(0x4a7a86, x, 0.2, 0.3, 0.2, 0.16, 0.36, { m: 'gloss' }); K.cyl(0x16292c, x, 0.37, 0.3, 0.18, 0.18, 0.01, { m: 'gloss' }); } K.collide(x, 0.2, 0.3, 0.18, 0.2, 0.18); }
    if (WALKING) { K.apart(() => { K.who('stand', w / 2 + 0.34, 0.95, Math.PI - 0.5, look(0x3c5560, 0x2a3238)); K.light(w / 2 + 0.1, 1.95, 0.3, { color: 0xffc890, i: 0.8, r: 3 }); }); } else seller(K, w / 2 - 0.7, 1.45, 'stand', 0x3c5560);
  },
  radios(K, w) {
    frame(K, w, { canopy: [0x7d6a4e, 0xcfc3a4], sign: ['興記電器', '#ffe2a0', '#23323a'], lit: true, back: 0x2f2a26, apron: 0x2f4048 });
    for (let k = 0; k < Math.floor((w - 0.4) / 0.5); k++) radio(K, -w / 2 + 0.45 + k * 0.5, 0.805, 0.62 + K.jit(0.05), K.pick([0x6a3f22, 0x8a5a30, 0xb9ab88, 0x3e6a66]), k);
    for (let k = 0; k < Math.floor((w - 0.5) / 0.62); k++) radio(K, -w / 2 + 0.55 + k * 0.62, 1.28, 1.72, K.pick([0x5a3018, 0x7a4a28, 0xc4b48c]), k + 7);
    K.box(WOOD, 0, 1.25, 1.75, w - 0.2, 0.04, 0.4);
    for (let k = 0; k < 2; k++) { // boxes of records, sleeves on edge
      const x = -w / 2 + 0.42 + k * 0.55; K.box(WOOD, x, 0.87, 0.2, 0.42, 0.14, 0.34); for (let r = 0; r < 9; r++) K.box(K.pick([...CLOTHS, PAPER, CREAM]), x, 1.0 + K.jit(0.012), 0.07 + r * 0.033, 0.36, 0.3, 0.012, { rx: -0.16, fine: 0 });
    }
    K.at(w / 2 - 0.5, 0.805, 0.32, 0.5, () => { // gramophone
      K.box(0x5a3018, 0, 0.09, 0, 0.36, 0.18, 0.36, { m: 'gloss' }); K.cyl(0x121416, 0, 0.19, 0, 0.15, 0.15, 0.015, { seg: 16, m: 'gloss' }); K.cyl(0xc99a4c, 0, 0.2, 0, 0.05, 0.05, 0.004);
      if (WALKING) { K.rnd(); K.rnd(); K.rnd(); K.apart(() => { // a brass horn: a bent neck, eight petals with their seams, a rolled lip, dark inside
        const A = -1.15, at = (r, h, t) => { const x = r * Math.sin(t), z = r * Math.cos(t); return [x, 0.5 + h * Math.cos(A) - z * Math.sin(A), 0.2 + h * Math.sin(A) + z * Math.cos(A)]; }, P = [[0.028, 0], [0.038, 0.09], [0.062, 0.18], [0.11, 0.27], [0.18, 0.33], [0.255, 0.365]];
        for (const [a, b, r] of [[[0.09, 0.2, 0.09], [0.07, 0.34, 0.2], 0.016], [[0.07, 0.34, 0.2], [0.03, 0.45, 0.23], 0.021], [[0.03, 0.45, 0.23], [0, 0.5, 0.2], 0.027]]) K.rod(0x8a6a2c, a, b, r, { m: 'gloss', seg: 10 });
        K.lathe(0x8e6a2e, 0, 0.5, 0.2, P, { rx: A, m: 'gloss', seg: 32 }); K.lathe(0x4a3412, 0, 0.5, 0.2, [[0.25, 0.364], [0.176, 0.322], [0.105, 0.262], [0.056, 0.172], [0.03, 0.08], [0.012, 0.01]], { rx: A, seg: 32 });
        for (let i = 0; i < 8; i++) for (let j = 1; j < P.length; j++) K.rod(0x5a421a, at(P[j - 1][0] + 0.001, P[j - 1][1], (i * Math.PI) / 4), at(P[j][0] + 0.001, P[j][1], (i * Math.PI) / 4), 0.0032, { seg: 4 });
        for (let i = 0; i < 32; i++) K.rod(0xc8a050, at(0.257, 0.367, (i * Math.PI) / 16), at(0.257, 0.367, ((i + 1) * Math.PI) / 16), 0.0075, { m: 'gloss', seg: 6 });
        K.rod(0xc99a4c, [-0.15, 0.2, -0.1], [-0.02, 0.215, 0.02], 0.007, { seg: 6 }); K.cyl(0x8a2a1c, 0, 0.202, 0, 0.05, 0.05, 0.004, { seg: 20 }); K.rod(0xc99a4c, [0.18, 0.09, 0], [0.24, 0.09, 0], 0.008); K.rod(0xc99a4c, [0.24, 0.09, 0], [0.24, 0.16, 0], 0.008); K.ball(0x2a1a10, 0.24, 0.175, 0, 0.018, 0.024, 0.018); }); }
      else {
      K.rod(0xc99a4c, [0.0, 0.2, 0.15], [0, 0.5, 0.2], 0.015); K.lathe(0xc08a3e, 0, 0.5, 0.2, [[0.03, 0], [0.05, 0.14], [0.11, 0.27], [0.24, 0.36], [0.27, 0.37]], { rx: -1.15, m: 'gloss', seg: 14 }); K.lathe(0x7a5420, 0, 0.5, 0.2, [[0.265, 0.369], [0.235, 0.355], [0.1, 0.265], [0.04, 0.14], [0.02, 0]], { rx: -1.15, seg: 14 });
      }
    });
    seller(K, 0.2, 1.4, 'phone', 0x6a5a48);
  },
  lanterns(K, w) {
    frame(K, w, { canopy: [0x5e4a3a, 0x5e4a3a], sign: ['永泰紙鋪', '#ffe7b4', '#3a2a20'], lit: true, bulbs: 1, power: 0.7, apron: 0x54352a, h: 2.45 });
    const cols = [0xf0a040, 0xf4c878, 0xe07838, 0xe8d8a8, 0x7fc0a8, 0xf0b860];
    for (let r = 0; r < 3; r++) for (let k = 0; k < Math.floor(w / 0.46); k++) {
      const x = -w / 2 + 0.26 + k * 0.46 + (r % 2) * 0.2, z = -0.28 + r * 0.62, y = 2.02 - (k % 3) * 0.13 + r * 0.12, s = 0.13 + ((k + r) % 3) * 0.025; if (x > w / 2) continue;
      lantern(K, x, y, z, s, cols[(k * 2 + r) % cols.length], 2.4 + r * 0.12 - y);
    }
    K.light(-w / 4, 1.95, 0.1, { color: 0xffa850, i: 1.1 }); K.light(w / 4, 1.95, 0.1, { color: 0xffa850, i: 1.1 }); K.light(0, 1.8, -0.5, { color: 0xffa850, i: 0.7, r: 6 });
    if (!WALKING) for (let k = 0; k < 12; k++) K.cyl(cols[k % 6], -w / 2 + 0.3 + (k % 6) * (w - 0.6) / 5, 0.83 + (k > 5 ? 0.05 : 0), k > 5 ? 0.7 : 0.25, 0.12, 0.12, 0.05, { seg: 12 }); // folded flat
    else for (let k = 0; k < 12; k++) { // on foot: lanterns folded flat show their pleats, the black hoop top and bottom and the loop to hang them by, some piled two high
      const x = -w / 2 + 0.3 + (k % 6) * (w - 0.6) / 5 + 0.03 * Math.sin(k * 7.3), z = (k > 5 ? 0.66 : 0.27) + 0.03 * Math.sin(k * 4.1);
      for (let n = 0, y = 0.815; n < 1 + ((k * 5) % 3 === 0); n++) {
        const col = cols[(k + n * 2) % 6];
        K.cyl(0x2a1a12, x, y + 0.008, z, 0.07, 0.07, 0.016, { seg: 16 });
        for (let j = 0; j < 7; j++) { const rr = j % 2 ? 0.105 : 0.128; K.cyl(col, x, y + 0.021 + j * 0.0095, z, rr, rr, 0.0095, { seg: 20 }); }
        K.cyl(0x2a1a12, x, y + 0.09, z, 0.07, 0.07, 0.016, { seg: 16 }); K.rod(0x8a2a1c, [x - 0.05, y + 0.1, z], [x, y + 0.116, z], 0.004, { seg: 3 }); K.rod(0x8a2a1c, [x, y + 0.116, z], [x + 0.05, y + 0.1, z], 0.004, { seg: 3 });
        y += 0.1;
      }
    }
    seller(K, 0.55, 1.45, 'mend', 0x4a5a50);
  },
  crockery(K, w) {
    frame(K, w, { canopy: [0x5c6d74, 0xcfc3a4], sign: ['廣生', '#efe0b8', '#38424a'], apron: 0x6a5a40, bulbs: 2 });
    for (let k = 0; k < Math.floor((w - 0.3) / 0.27); k++) for (let r = 0; r < 3; r++) {
      const x = -w / 2 + 0.28 + k * 0.27, z = 0.17 + r * 0.3, n = 2 + Math.floor(K.rnd() * 5), col = K.pick([0xe4e0d0, 0xdfe6e4, 0x9fc0c4, 0xd8d0b4]);
      if (WALKING) for (let j = 0; j < n; j++) K.rnd(); // as many chances as the plain bowls take, so nothing after them moves
      if (WALKING) K.apart(() => { const band = [0x2f5a86, 0x8a2a20, 0x3f7a5a][(k + r) % 3]; for (let j = 0; j < n; j++) K.lathe(col, x, 0.822 + j * 0.03, z, [[0.036, 0], [0.04, 0.008], [0.074, 0.022], [0.094, 0.044], [0.1, 0.056], [0.093, 0.055], [0.07, 0.03], [0.04, 0.018], [0.001, 0.016]], { m: 'gloss', seg: 20 }); K.ring(band, x, 0.873 + (n - 1) * 0.03, z, 0.099, 0.0035, { rx: Math.PI / 2, seg: 22 }); }); // on foot: round bowls, nested, a painted rim on the top one
      else
        for (let j = 0; j < n; j++) K.cyl(col, x, 0.84 + j * 0.035, z, 0.1, 0.055, 0.05, { m: 'gloss', seg: 7, open: j < n - 1 });
    }
    K.rod(WOOD, [-w / 2, 2.05, 0], [w / 2, 2.05, 0], 0.015);
    for (let k = 0; k < Math.floor(w / 0.42); k++) { const x = -w / 2 + 0.3 + k * 0.42; if (k % 3) { const col = K.pick([0x8fa4a8, 0xb9b28c, 0x6f8f8a]); if (WALKING) K.rnd(); if (WALKING) K.apart(() => { K.lathe(col, x, 1.82, 0.03, [[0.001, 0.004], [0.095, 0], [0.108, 0.012], [0.155, 0.062], [0.176, 0.07], [0.176, 0.082], [0.152, 0.076], [0.1, 0.024], [0.001, 0.022]], { rx: -Math.PI / 2, m: 'gloss', seg: 28 }); K.lathe(0x24445e, x, 1.82, 0.03, [[0.172, 0.079], [0.181, 0.078], [0.172, 0.086]], { rx: -Math.PI / 2, m: 'gloss', seg: 28 }); for (let q = 0; q < 6; q++) K.ball(0x9a3424, x + Math.cos(q * 1.047) * 0.028, 1.82 + Math.sin(q * 1.047) * 0.028, 0.006, 0.017, 0.017, 0.004); K.ball(0xc89a3a, x, 1.82, 0.004, 0.012, 0.012, 0.005); K.rod(0x8a8470, [x, 1.99, 0.02], [x, 2.05, 0], 0.004); K.ring(0x56646a, x, 1.82, 0.035, 0.092, 0.007, { seg: 28 }); K.ring(0x24445e, x, 1.82, -0.022, 0.146, 0.006, { seg: 32 }); K.ring(0x24445e, x, 1.82, -0.049, 0.174, 0.006, { seg: 32 }); K.ball(0x8a2a20, x, 1.82, 0.03, 0.022, 0.016, 0.004); }); // enamel basins hung mouth outwards, a flower painted in each; from the seller's side a foot ring, painted bands and the maker's mark
      else K.cyl(col, x, 1.82, -0.02, 0.17, 0.12, 0.09, { rx: Math.PI / 2, m: 'gloss', seg: 12 }); } else if (WALKING) { K.rnd(); K.rnd(); K.apart(() => { // an aluminium kettle: flat bottom, shoulder, lid and knob, a spout, the bail over the rail
        K.lathe(0x9aa2a6, x, 1.69, 0, [[0.001, 0], [0.098, 0], [0.114, 0.018], [0.116, 0.085], [0.098, 0.135], [0.062, 0.158], [0.058, 0.168], [0.03, 0.182], [0.001, 0.186]], { m: 'gloss', seg: 28 });
        K.ring(0x747c80, x, 1.777, 0, 0.117, 0.004, { rx: Math.PI / 2, seg: 28 }); K.ball(0x1c1a18, x, 1.89, 0, 0.022, 0.018, 0.022);
        K.rod(0x9aa2a6, [x + 0.1, 1.74, 0], [x + 0.17, 1.81, 0], 0.018, { m: 'gloss', seg: 8 }); K.rod(0x9aa2a6, [x + 0.17, 1.81, 0], [x + 0.19, 1.86, 0], 0.012, { m: 'gloss', seg: 8 });
        for (let q = 0; q < 8; q++) { const a = (q * Math.PI) / 8, b = a + Math.PI / 8; K.rod(0x3a3430, [x - Math.cos(a) * 0.085, 1.84 + Math.sin(a) * 0.215, 0], [x - Math.cos(b) * 0.085, 1.84 + Math.sin(b) * 0.215, 0], 0.006, { seg: 5 }); } }); }
      else { K.ball(0xa8aeb0, x, 1.8, 0, 0.12, 0.1, 0.12, { m: 'gloss' }); K.ring(0x2a2a2a, x, 1.92, 0, 0.09, 0.012, { seg: 8 }); } } // basins, kettles
    seller(K, -0.4, 1.5, 'stand', 0x55606a);
  },
  papers(K, w, i) {
    frame(K, w, { canopy: [0x46685e, 0xcfc3a4], sign: ['南華新記', '#f2ead0', '#27404a'], apron: 0x3a3a36, back: 0x2c3032, power: 1.1 });
    for (let r = 0; r < 3; r++) for (let k = 0; k < Math.floor((w - 0.2) / 0.27); k++) cover(K, -w / 2 + 0.24 + k * 0.27, 0.83 + r * 0.03, 0.17 + r * 0.31, 0.24, 0.29, (k * 5 + r * 3 + i) % 12, { rx: -Math.PI / 2 + 0.12, ry: Math.PI });
    for (let r = 0; r < 2; r++) for (let k = 0; k < Math.floor((w - 0.2) / 0.3); k++) cover(K, -w / 2 + 0.26 + k * 0.3, 1.95 - r * 0.38, -0.02, 0.24, 0.31, (k * 7 + r * 5 + i + 2) % 12, { ry: Math.PI + K.jit(0.12) });
    for (const y of [2.12, 1.74]) K.rod(0x8a8470, [-w / 2, y, 0], [w / 2, y, 0], 0.006, { seg: 3 });
    for (let k = 0; k < 4; k++) { const x = -w / 2 + 0.4 + k * 0.42, h = 0.24 - (k % 2) * 0.08; K.box(WALKING ? 0xa89f88 : PAPER, x, WALKING ? h / 2 : 0.12, -0.28, 0.34, h, 0.26); // tied bundles in front
      if (WALKING) K.apart(() => { // on foot: the top copy's front shows, the folded edges, and the string that ties each bundle
        cover(K, x, h + 0.003, -0.28, 0.31, 0.23, (k * 5 + i + 1) % 12, { rx: -Math.PI / 2, ry: Math.PI });
        for (let y = 0.016; y < h - 0.006; y += 0.017) K.box(0x5a5344, x, y, -0.4115, 0.33, 0.0035, 0.002, { fine: 0 });
        for (const e of [-0.08, 0.08]) { K.box(0x6a4a26, x + e, h + 0.006, -0.28, 0.008, 0.004, 0.268, { fine: 0 }); K.box(0x6a4a26, x + e, h / 2, -0.414, 0.008, h, 0.004, { fine: 0 }); }
        K.box(0x6a4a26, x, h + 0.007, -0.28, 0.348, 0.004, 0.008, { fine: 0 }); K.ball(0x6a4a26, x - 0.08, h + 0.012, -0.28, 0.011, 0.007, 0.011);
      }); }
    seller(K, 0.5, 1.45, 'phone', 0x4c5458, { hair: 0xa0a09a });
  },
};

function shirt(K, x, y, z, col, ry = 0) {
  K.at(x, y, z, ry, () => {
    K.rod(0x7a6a50, [-0.2, -0.03, 0], [0, 0.04, 0], 0.008, { seg: 3 }); K.rod(0x7a6a50, [0.2, -0.03, 0], [0, 0.04, 0], 0.008, { seg: 3 });
    if (!WALKING) K.cloth(col, (u, v) => [(u - 0.5) * (v < 0.4 ? 0.78 - v * 0.7 : 0.46), -0.02 - v * 0.62 - Math.abs(u - 0.5) * (v < 0.4 ? 0.22 : 0), Math.sin(u * 9) * 0.02], 6, 4);
    else K.apart(() => { // on foot it hangs as a shirt does: body with folds, two sleeves hanging free, collar, button band and pocket
      const q = x * 7.3 + z * 3.1, shade = (k) => new K.THREE.Color(col).multiplyScalar(k).getHex();
      const face = (u, v, f) => { const a = (u - 0.5) * 2, half = 0.205 - 0.02 * Math.sin(Math.PI * Math.max(0, v - 0.3) / 0.7); // u across, v down
        return [a * half, -0.015 - v * 0.64 - Math.abs(a) ** 2 * 0.07 * Math.max(0, 1 - v * 4) + 0.014 * Math.sin(u * 8 + q) * v * v, f * (0.01 + 0.024 * Math.sqrt(Math.max(0, 1 - a * a))) + (0.03 * Math.sin(u * 14 + q + v * 2.4) + 0.012 * Math.sin(u * 31 - v * 5)) * v]; };
      for (const f of [1, -1]) {
        K.cloth(col, (u, v) => face(f > 0 ? u : 1 - u, v, f), 26, 14);
        const on = (u, v, lift = 0.004) => { const p = face(u, v, f); return [p[0], p[1], p[2] + f * lift]; };
        K.cloth(shade(0.82), (u, v) => on(0.465 + 0.07 * (f > 0 ? u : 1 - u), 0.06 + v * 0.9), 2, 12); // button band
        for (let k = 0; k < 5; k++) K.ball(0xe8e4d4, ...on(0.5, 0.13 + k * 0.17, 0.008), 0.008, 0.008, 0.004, { fine: 0 });
        for (const e of [-1, 1]) K.cloth(shade(1.18), (u, v) => { const t = (f * e > 0 ? u : 1 - u); return [e * (0.008 + 0.085 * t), 0.002 - 0.02 * t - v * (0.085 - 0.06 * t), f * (0.042 - 0.012 * t) + f * 0.008 * v]; }, 3, 2); // collar points
        if (f > 0) K.cloth(shade(0.9), (u, v) => on(0.62 + 0.2 * u, 0.2 + v * (0.14 + 0.03 * Math.sin(u * Math.PI)), 0.006), 4, 2);
      }
      for (const e of [-1, 1]) for (const f of [1, -1]) K.cloth(shade(0.94), (u, v) => { const t = f * e > 0 ? u : 1 - u, w = 0.11 - 0.045 * v, cx = e * (0.175 + 0.075 * Math.min(1, v * 2.2) + 0.02 * v); // a sleeve: off the shoulder, then straight down, narrowing to the cuff
        return [cx + e * (t - 0.5) * w, -0.035 - v * 0.46 - (t - 0.5) * 0.04, f * (0.006 + 0.022 * Math.sin(Math.PI * t)) + 0.014 * Math.sin(v * 11 + q + e) * v]; }, 6, 10);
    });
    if (WALKING) { K.rnd(); K.rnd(); } // as many of the street's own chances as before, so nothing further along changes
  });
}
function toy(K, kind, x, y, z, c) { // one toy on the stall, facing the buyer (-z)
  const face = (hy, fz, gap = 0.014) => { for (const e of [-1, 1]) K.ball(0x14100c, x + e * gap, hy, fz, 0.0065); };
  if (kind === 0) { // tin robot
    K.box(c, x, y + 0.092, z, 0.082, 0.082, 0.055, { m: 'gloss' }); K.box(CREAM, x, y + 0.1, z - 0.029, 0.05, 0.036, 0.004); K.ball(0xb02a20, x - 0.012, y + 0.1, z - 0.033, 0.007); K.ball(0x14100c, x + 0.012, y + 0.1, z - 0.033, 0.007);
    K.cyl(STEEL, x, y + 0.141, z, 0.012, 0.012, 0.016); K.box(STEEL, x, y + 0.176, z, 0.062, 0.054, 0.052, { m: 'gloss' }); for (const e of [-1, 1]) { K.ball(0xffd070, x + e * 0.015, y + 0.183, z - 0.027, 0.0085, 0.0085, 0.005); K.cyl(0xb02a20, x + e * 0.034, y + 0.176, z, 0.01, 0.01, 0.008, { rz: Math.PI / 2 }); }
    K.box(0x2a2e32, x, y + 0.161, z - 0.027, 0.03, 0.006, 0.003); K.rod(STEEL, [x, y + 0.2, z], [x, y + 0.232, z], 0.003); K.ball(0xb02a20, x, y + 0.234, z, 0.009);
    for (const e of [-1, 1]) { K.rod(STEEL, [x + e * 0.045, y + 0.122, z], [x + e * 0.068, y + 0.064, z - 0.014], 0.01); K.ball(0x3a3f44, x + e * 0.068, y + 0.06, z - 0.016, 0.014);
      K.cyl(STEEL, x + e * 0.022, y + 0.033, z, 0.013, 0.013, 0.038); K.box(0x3a3f44, x + e * 0.022, y + 0.008, z - 0.008, 0.032, 0.016, 0.05); }
  } else if (kind === 1) { // tin saloon car
    K.box(c, x, y + 0.052, z, 0.088, 0.038, 0.128, { m: 'gloss' }); for (const e of [-1, 1]) K.cyl(c, x, y + 0.052, z + e * 0.064, 0.019, 0.019, 0.088, { rz: Math.PI / 2, m: 'gloss' });
    K.box(CREAM, x, y + 0.092, z + 0.012, 0.074, 0.042, 0.07, { m: 'gloss' }); K.box(c, x, y + 0.116, z + 0.012, 0.078, 0.008, 0.076, { m: 'gloss' }); K.box(0x1a2630, x, y + 0.093, z - 0.0245, 0.062, 0.028, 0.004, { m: 'gloss' });
    for (const e of [-1, 1]) { for (const f of [-0.017, 0.018]) K.box(0x1a2630, x + e * 0.0378, y + 0.093, z + 0.012 + f, 0.003, 0.028, 0.028, { m: 'gloss' }); K.ball(0xf4e8c0, x + e * 0.028, y + 0.055, z - 0.081, 0.009);
      for (const f of [-1, 1]) { K.cyl(0x16191b, x + e * 0.047, y + 0.027, z + f * 0.05, 0.027, 0.027, 0.018, { rz: Math.PI / 2, seg: 12 }); K.cyl(STEEL, x + e * 0.057, y + 0.027, z + f * 0.05, 0.011, 0.011, 0.004, { rz: Math.PI / 2 }); } }
  } else if (kind === 2) { // painted rubber ball
    K.ball(c, x, y + 0.074, z, 0.073, 0.073, 0.073, { m: 'gloss', seg: 16 }); K.ring(CREAM, x, y + 0.074, z, 0.072, 0.006, { rx: Math.PI / 2 + 0.3, seg: 22 }); for (const e of [-1, 1]) K.cyl(0xb02a20, x, y + 0.074 + e * 0.052, z, 0.053, 0.053, 0.009, { seg: 16, open: true });
  } else if (kind === 3) { // cloth doll
    K.lathe(c, x, y, z, [[0.052, 0], [0.046, 0.022], [0.024, 0.08], [0.02, 0.115], [0.026, 0.13], [0.004, 0.14]], { seg: 14 });
    for (const e of [-1, 1]) { K.rod(c, [x + e * 0.02, y + 0.118, z], [x + e * 0.052, y + 0.074, z - 0.008], 0.008); K.ball(0xe0b894, x + e * 0.055, y + 0.07, z - 0.009, 0.01); }
    K.ball(0xe0b894, x, y + 0.168, z, 0.036, 0.036, 0.036, { seg: 12 }); K.ball(0x1c1612, x, y + 0.181, z + 0.009, 0.041, 0.035, 0.04, { seg: 12 }); for (const e of [-1, 1]) K.ball(0x1c1612, x + e * 0.033, y + 0.165, z + 0.008, 0.015);
    face(y + 0.168, z - 0.034); K.box(0xb02a20, x, y + 0.152, z - 0.033, 0.012, 0.005, 0.004); K.ball(0xb02a20, x + 0.022, y + 0.208, z, 0.014, 0.01, 0.01);
  } else { // toy drum with cords and sticks
    K.cyl(c, x, y + 0.055, z, 0.064, 0.064, 0.09, { m: 'gloss', seg: 18 }); K.cyl(0xece2c4, x, y + 0.102, z, 0.063, 0.063, 0.004, { seg: 18 }); for (const e of [0.014, 0.098]) K.ring(0xb02a20, x, y + e, z, 0.066, 0.007, { rx: Math.PI / 2, seg: 22 });
    for (let a = 0; a < 10; a++) { const p = (q, h) => [x + Math.cos(q) * 0.067, y + h, z + Math.sin(q) * 0.067]; K.rod(CREAM, p(a * 0.628, a % 2 ? 0.018 : 0.094), p((a + 1) * 0.628, a % 2 ? 0.094 : 0.018), 0.0028); }
    for (const e of [-1, 1]) { K.rod(0xc9a46a, [x - 0.06 * e, y + 0.11, z - 0.03], [x + 0.045 * e, y + 0.114, z + 0.035], 0.005); K.ball(0xc9a46a, x + 0.045 * e, y + 0.114, z + 0.035, 0.01); }
  }
}
function pinwheel(K, x, y, z, col, r) {
  K.rod(0xb9a57c, [x, 0.8, z], [x, y, z], 0.008, { seg: 3 });
  for (let a = 0; a < 6; a++) { const t = a / 6 * Math.PI * 2 + x; K.cloth(a % 2 ? CREAM : col, (u, v) => [x + Math.cos(t + u * 0.9) * r * v, y + Math.sin(t + u * 0.9) * r * v, z - 0.02 - 0.04 * u * v], 1, 1); }
}
function kite(K, x, y, z, a, b) {
  K.cloth(a, (u, v) => [x + (u - 0.5) * 0.8 * Math.sin(Math.PI * Math.min(1, v + 0.12)), y + 0.35 - v * 0.75, z - 0.03 * Math.sin(u * 6)], 6, 3, { stripe: b });
}
function lantern(K, x, y, z, s, col, cord = 0.3) { K.dangle(y + cord, () => {
  K.rod(0x1c1814, [x, y + s, z], [x, y + cord, z], 0.006, { seg: 3 });
  K.ball(col, x, y, z, s, s * 1.12, s, { seg: WALKING ? 18 : 10, glow: WALKING ? 0.6 : 0.85, vary: 0.15 });
  if (WALKING) { const rib = new K.THREE.Color(col).multiplyScalar(0.5).getHex(); for (const q of [-0.66, -0.33, 0, 0.33, 0.66]) { const rr = s * Math.sqrt(1 - q * q) * 1.012; K.cyl(rib, x, y + q * s * 1.12, z, rr, rr, 0.006, { seg: 18, glow: 0.35, open: true }); } } // the bamboo hoops show through the paper
  for (const e of [-1, 1]) K.cyl(0x2a1a12, x, y + e * s * 1.1, z, s * 0.4, s * 0.4, s * 0.22, { seg: 8 });
  K.rod(col, [x, y - s * 1.2, z], [x, y - s * 2.1, z], 0.012, { seg: 4 }); }); K.halo(x, y, z, s * 3, col, 0.22, 0.7);
}
function radio(K, x, y, z, col, k) {
  const w = 0.4 + (k % 3) * 0.03, h = 0.25 + (k % 2) * 0.04;
  K.box(col, x, y + h / 2, z, w, h, 0.2, { m: 'gloss' }); K.box(0xcbb98c, x - w * 0.16, y + h * 0.5, z - 0.102, w * 0.52, h * 0.66, 0.008, { fine: 0 });
  for (let j = 0; j < 5; j++) K.box(0x5a4a30, x - w * 0.16, y + h * (0.26 + j * 0.12), z - 0.108, w * 0.48, 0.008, 0.004, { fine: 0 });
  K.box(0xffc870, x + w * 0.29, y + h * 0.66, z - 0.104, w * 0.26, h * 0.26, 0.006, { m: 'glow', glow: 1.0, fine: 0 }); K.rod(0xb03020, [x + w * 0.3, y + h * 0.55, z - 0.109], [x + w * 0.3, y + h * 0.77, z - 0.109], 0.004, { seg: 3 });
  for (const e of [0.22, 0.36]) K.cyl(0x2a2018, x + w * e, y + h * 0.24, z - 0.11, 0.022, 0.022, 0.03, { rx: Math.PI / 2, seg: 8 });
  if (WALKING) K.apart(() => { // the back, seen by someone on the seller's side: a fibre board with vent slots, screws and the mains lead
    K.box(0x8a7048, x, y + h * 0.5, z + 0.102, w * 0.86, h * 0.8, 0.006, { fine: 0 });
    for (let j = 0; j < 4; j++) for (const e of [-1, 1]) K.box(0x1e160e, x + e * w * 0.19, y + h * (0.46 + j * 0.1), z + 0.106, w * 0.28, 0.009, 0.004, { fine: 0 });
    for (const e of [-1, 1]) for (const f of [0.18, 0.82]) K.ball(0x6a6c68, x + e * w * 0.39, y + h * f, z + 0.107, 0.007, 0.007, 0.004);
    K.box(0x2a2018, x + w * 0.2, y + h * 0.24, z + 0.107, w * 0.16, h * 0.12, 0.006, { fine: 0 });
    K.rod(0x141210, [x + w * 0.2, y + h * 0.24, z + 0.11], [x + w * 0.24, y + 0.008, z + 0.15], 0.006); K.rod(0x141210, [x + w * 0.24, y + 0.008, z + 0.15], [x - w * 0.1, y + 0.008, z + 0.17], 0.006);
  });
}
function urnDress(K, x, s) { // a herbal tea urn close by: brass bands round it, its name on red paper and a brass tap
  for (const [h, r] of [[0.085, 0.297], [0.43, 0.262], [0.56, 0.125]]) K.ring(0xc8a050, x, 0.81 + h * s, 0.55, r * s, 0.009, { rx: Math.PI / 2, m: 'gloss', seg: 32 });
  K.picture(K.cell('urnName', 64, 112, text('涼茶', '#f2dc9c', '#8e2618', { vertical: true })), x, 0.81 + 0.245 * s, 0.55 - 0.313 * s - 0.004, 0.12 * s, 0.2 * s, { ry: Math.PI, glow: 0.12 });
  K.cyl(0xc8a050, x, 0.92, 0.2, 0.026, 0.026, 0.03, { rx: Math.PI / 2, m: 'gloss' }); K.box(0x2a1a10, x, 0.955, 0.19, 0.06, 0.016, 0.016); K.rod(0xc8a050, [x, 0.92, 0.15], [x, 0.89, 0.145], 0.01);
}
// What one sees through the glass on foot, whichever side one stands: lit water, darker below, gravel and stones, weed, bubbles, dim fish
function waterPicture(c, W, H, n) {
  const f = (i) => { const v = Math.sin(i * 127.1 + n * 311.7) * 43758.5453; return v - Math.floor(v); }, g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#86ccba'); g.addColorStop(0.1, '#3f887f'); g.addColorStop(0.42, '#1a4c4e'); g.addColorStop(1, '#061a1e'); c.fillStyle = g; c.fillRect(0, 0, W, H);
  for (let i = 0; i < 5; i++) { const x = W * f(i + 2), r = c.createLinearGradient(0, 0, 0, H * 0.7); r.addColorStop(0, 'rgba(190,240,220,0.22)'); r.addColorStop(1, 'rgba(190,240,220,0)'); c.fillStyle = r; c.beginPath(); c.moveTo(x, 0); c.lineTo(x + W * 0.05, 0); c.lineTo(x + W * 0.02, H * 0.7); c.lineTo(x - W * 0.1, H * 0.7); c.fill(); } // light from the tube
  const weed = (x, tall, hue, wide) => { c.strokeStyle = hue; c.lineCap = 'round'; for (let k = 0; k < 6; k++) { const lean = (f(x + k * 3.7) - 0.5) * W * 0.2, top = H * (1 - tall * (0.6 + 0.4 * f(x + k * 9.1))); c.lineWidth = wide * (0.6 + 0.8 * f(k + x)); c.beginPath(); c.moveTo(x + k * wide * 0.8, H); c.bezierCurveTo(x + k * wide, H * 0.8, x + lean + 6, H * 0.6, x + lean, top); c.stroke(); } };
  weed(W * 0.12, 0.72, '#17443a', 3); weed(W * 0.7, 0.6, '#1a4c3c', 3);
  const fish = (x, y, l, way, hue) => { c.fillStyle = hue; c.beginPath(); c.ellipse(x, y, l, l * 0.42, 0, 0, 7); c.fill(); c.beginPath(); c.moveTo(x - way * l * 0.8, y); c.quadraticCurveTo(x - way * l * 1.5, y - l * 0.75, x - way * l * 1.9, y - l * 0.5); c.lineTo(x - way * l * 1.45, y); c.lineTo(x - way * l * 1.9, y + l * 0.55); c.fill(); c.beginPath(); c.moveTo(x - l * 0.4, y - l * 0.3); c.lineTo(x, y - l * 0.78); c.lineTo(x + l * 0.4, y - l * 0.28); c.fill(); c.fillStyle = 'rgba(255,236,190,0.35)'; c.beginPath(); c.ellipse(x, y + l * 0.16, l * 0.75, l * 0.16, 0, 0, 7); c.fill(); c.fillStyle = '#0c1414'; c.beginPath(); c.arc(x + way * l * 0.68, y - l * 0.08, l * 0.09, 0, 7); c.fill(); };
  const HUE = ['#c8581c', '#b9431a', '#cfa36a', '#8c3a20', '#d9c9a4']; for (let k = 0; k < 4; k++) fish(W * (0.14 + 0.72 * f(k * 5 + 1)), H * (0.24 + 0.46 * f(k * 5 + 2)), H * (0.06 + 0.045 * f(k * 5 + 3)), f(k * 5 + 4) < 0.5 ? 1 : -1, HUE[(k + n) % 5]);
  weed(W * 0.36, 0.42, '#2f7a4a', 2.4); weed(W * 0.88, 0.5, '#3a8650', 2.6);
  for (let i = 0; i < 260; i++) { const x = W * f(i * 2.3), y = H * (0.9 + 0.1 * f(i * 3.1)), l = 60 + 90 * f(i * 1.7); c.fillStyle = `rgb(${l * 0.95 | 0},${l * 0.8 | 0},${l * 0.55 | 0})`; c.beginPath(); c.arc(x, y, 1 + 1.6 * f(i * 5.3), 0, 7); c.fill(); }
  c.fillStyle = '#3a3f3a'; c.beginPath(); c.ellipse(W * 0.54, H * 0.93, W * 0.1, H * 0.12, 0, Math.PI, 0); c.fill();
  c.fillStyle = 'rgba(210,250,240,0.6)'; for (let i = 0; i < 14; i++) { c.beginPath(); c.arc(W * (0.6 + 0.02 * Math.sin(i)), H * (0.08 + i * 0.055), 0.9 + 0.8 * f(i), 0, 7); c.fill(); }
  c.fillStyle = 'rgba(214,255,240,0.75)'; c.fillRect(0, 0, W, 2);
}
function bucket(K, x, z) { // enamel, chipped, with a rolled rim, a wire handle down on one side and water a hand below the edge
  const R = (v) => 0.155 + 0.045 * v; K.lathe(0x6c8288, x, 0.02, z, [[0.12, 0], [0.155, 0.004], [0.16, 0.03], [0.178, 0.17], [0.2, 0.35], [0.207, 0.357], [0.203, 0.366], [0.194, 0.36], [0.186, 0.3], [0.182, 0.268]], { seg: 20 });
  K.cyl(0x10201f, x, 0.29, z, 0.184, 0.184, 0.006, { seg: 20 }); K.ring(0x24363c, x, 0.382, z, 0.203, 0.008, { rx: Math.PI / 2, seg: 20 });
  for (const e of [-1, 1]) K.box(0x3a4648, x + e * 0.2, 0.345, z, 0.02, 0.05, 0.05, { fine: 0 }); for (let k = 0; k < 9; k++) { const p = (q) => [x + 0.215 * Math.cos(q), 0.35 - 0.08 * Math.sin(q), z - 0.215 * Math.sin(q)]; K.rod(0x8a9294, p(k / 9 * Math.PI), p((k + 1) / 9 * Math.PI), 0.005, { seg: 4 }); }
  for (let k = 0; k < 9; k++) { const a = K.rnd() * 6.3, v = K.rnd() ** 2, y = 0.03 + 0.3 * v, r = R(v) + 0.004, s = 0.012 + 0.022 * K.rnd(); K.sheet(K.pick([0x2a211a, 0x3a2a1c, 0x4a3a2a]), (p, q) => [x + Math.cos(a + (p - 0.5) * s * 9 * (1 - q * 0.6)) * r, y + q * s * 2, z + Math.sin(a + (p - 0.5) * s * 9 * (1 - q * 0.6)) * r], 3, 2); }
}
export const tanks = []; // world-space tank boxes, filled while building, read by the fish swimmers
function tank(K, x, y, z, w, h, d) {
  const front = z - d / 2, deep = (i, px, py) => (py > 0 ? 0x7fd8cc : 0x1f6a70);
  K.box(deep, x, y + h / 2, z + 0.06, w - 0.05, h - 0.06, d - 0.16, { m: 'glow', glow: 0.32, vary: 0.2 });
  if (WALKING) K.apart(() => { const n = Math.abs(Math.round(x * 7 + y * 13)) % 2, at = K.cell(`water${n}`, 132, 78, (c, W, H) => waterPicture(c, W, H, n)), q = { glow: 0.62 };
    K.picture(at, x, y + h / 2, z + 0.06 + (d - 0.16) / 2 + 0.004, w - 0.05, h - 0.05, q); K.picture(at, x, y + h / 2, z + 0.06 - (d - 0.16) / 2 - 0.004, w - 0.05, h - 0.05, { ...q, ry: Math.PI });
    for (const e of [-1, 1]) K.picture(at, x + e * ((w - 0.05) / 2 + 0.003), y + h / 2, z + 0.06, d - 0.16, h - 0.05, { ...q, ry: e * Math.PI / 2 }); });
  K.box(0x9fd8d4, x, y + h / 2, z, w - 0.02, h, d, { m: 'glass', fine: 0 });
  for (const e of [-1, 1]) for (const f of [-1, 1]) K.rod(IRON, [x + e * w / 2, y, z + f * d / 2], [x + e * w / 2, y + h, z + f * d / 2], 0.012, { seg: 4 });
  for (const j of [0, h]) K.box(IRON, x, y + j, front, w, 0.025, 0.02, { fine: 0 });
  K.box(0xe8fff8, x, y + h + 0.02, z, w * 0.8, 0.02, 0.05, { m: 'glow', glow: 1.3, fine: 0 }); // tube lamp over the water
  K.box(0x6a5c42, x, y + 0.04, front + 0.045, w - 0.08, 0.05, 0.03, { glow: 0.3, fine: 0 });
  for (let k = 0; k < 4; k++) K.cloth(0x3f8a4c, (u, v) => [x - w * 0.36 + k * w * 0.24 + (u - 0.5) * 0.03 + Math.sin(v * 5 + k) * 0.02, y + 0.05 + v * (0.16 + (k % 2) * 0.1), front + 0.055], 1, 3, { glow: 0.4 });
  K.light(x, y + h * 0.5, front - 0.12, { color: 0x7fe0d8, i: 0.34, r: 3.2 }); K.halo(x, y + h * 0.5, front - 0.1, 0.5, 0x5fc8c0, 0.12, 1.2);
  const p = K.world(x, y + h * 0.5, front + 0.05); tanks.push([p.x, p.y, p.z, w * 0.36, h * 0.3]);
}
const COVER = [['#c9603a', '#f0dfb0'], ['#2f6a78', '#f2e6c4'], ['#d8b04a', '#3a2418'], ['#7a4a6a', '#f0d8b0'], ['#3f7a55', '#f4ecd0'], ['#d9cfae', '#8c3a28'], ['#28405c', '#e8b860'], ['#b98a5a', '#26343a'], ['#e0d6bc', '#2a4a5a'], ['#8c4030', '#f4d890'], ['#5c8a94', '#faf0d4'], ['#c8b890', '#3a5a3c']];
// on foot they are read at arm's length: a film star, a newspaper, a painted harbour, a bold title page, not icons
export function walkCover(c, W, H, k, bg = COVER[k][0], fg = COVER[k][1]) {
  const kind = k % 4, rnd = (n) => { const v = Math.sin(k * 91.7 + n * 37.3) * 43758.5453; return v - Math.floor(v); }, name = ['新晚', '銀燈', '海風', '影畫', '南華', '良友', '晨光', '星島', '樂園', '香江', '天虹', '萬象'][k % 12];
  const oval = (x, y, rx, ry, col) => { c.fillStyle = col; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, 7); c.fill(); }, grad = (a1, b1) => { const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, a1); g.addColorStop(1, b1); return g; };
  const columns = (x0, y0, x1, y1) => { c.fillStyle = '#4a443a'; for (let x = x1 - 4; x > x0; x -= 7) for (let y = y0, n = 0; y < y1; y += 5, n++) if (rnd(x * 3 + n) < 0.88) c.fillRect(x, y, 4 + rnd(n + x) * 1.5, 2.5 + rnd(n) * 1.5); };
  c.textAlign = 'center'; c.textBaseline = 'middle';
  if (kind === 1) { c.fillStyle = '#d9d2bc'; c.fillRect(0, 0, W, H); c.fillStyle = '#1c1812'; c.font = '700 25px "WingKeeSign",serif'; c.fillText(name + '報', W / 2, 17); c.fillRect(5, 32, W - 10, 2); c.font = '700 13px "WingKeeSign",serif'; c.fillText(['港口新貌', '電車加價', '颱風消息', '米價回落'][(k >> 2) % 4], W / 2, 43);
    const px = k % 8 < 4 ? 6 : W - 50; c.fillStyle = grad('#8a857a', '#4c483f'); c.fillRect(px, 52, 44, 34); oval(px + 22, 70, 9, 11, '#b7b0a0'); oval(px + 22, 87, 15, 8, '#2e2a24'); columns(px < 30 ? 52 : 4, 52, px < 30 ? W - 4 : W - 54, 88); columns(4, 93, W - 4, H - 5); }
  else if (kind === 0) { c.fillStyle = grad(bg, '#e6cfae'); c.fillRect(0, 0, W, H); const coat = [fg, '#7a1f2a', '#1f4a52'][(k >> 2) % 3];
    oval(48, 60, 27, 31, '#17110e'); oval(48, 128, 40, 36, coat); c.fillStyle = '#d9a783'; c.fillRect(41, 76, 14, 20); oval(48, 65, 18, 23, '#e3b592'); oval(40, 46, 22, 11, '#17110e'); for (const e of [-1, 1]) { oval(48 + e * 7, 63, 3.2, 1.6, '#2a1a14'); c.fillStyle = '#2a1a14'; c.fillRect(48 + e * 7 - 4, 58, 8, 1.3); } oval(48, 77, 5, 2.3, '#a8322c'); oval(48, 71, 1.6, 3, 'rgba(150,90,60,0.5)'); c.fillStyle = coat; c.fillRect(39, 92, 18, 6);
    c.fillStyle = '#fbf0d8'; c.strokeStyle = '#8a1c14'; c.lineWidth = 4; c.font = '700 30px "WingKeeSign",serif'; c.strokeText(name, W / 2, 19); c.fillText(name, W / 2, 19); c.font = '700 11px "WingKeeSign",serif'; [...'本期彩頁'].forEach((ch, i) => c.fillText(ch, 87, 48 + i * 13)); }
  else if (kind === 2) { c.fillStyle = grad('#e9c79a', '#8fb0b4'); c.fillRect(0, 0, W, H); oval(70, 45, 9, 9, '#d8562c');
    for (const [y, col, amp] of [[66, '#6e8688', 16], [76, '#47605c', 11]]) { c.fillStyle = col; c.beginPath(); c.moveTo(0, H); for (let x = 0; x <= W; x += 8) c.lineTo(x, y - amp * Math.abs(Math.sin(x * 0.05 + k + y))); c.lineTo(W, H); c.fill(); }
    c.fillStyle = '#2f5a68'; c.fillRect(0, 82, W, H - 82); c.fillStyle = 'rgba(235,220,190,0.45)'; for (let i = 0; i < 26; i++) c.fillRect(rnd(i) * W, 85 + rnd(i + 40) * 34, 5 + rnd(i + 80) * 10, 1.3);
    c.fillStyle = '#2a1a12'; c.beginPath(); c.moveTo(22, 96); c.lineTo(70, 96); c.lineTo(62, 106); c.lineTo(30, 106); c.fill(); c.fillStyle = '#9a2a1c'; c.beginPath(); c.moveTo(44, 56); c.quadraticCurveTo(70, 70, 64, 92); c.lineTo(44, 92); c.fill(); c.beginPath(); c.moveTo(40, 68); c.quadraticCurveTo(22, 80, 26, 92); c.lineTo(40, 92); c.fill();
    c.fillStyle = fg; c.fillRect(0, 0, W, 30); c.fillStyle = bg; c.font = '700 22px "WingKeeSign",serif'; c.fillText(name + '畫報', W / 2, 16); }
  else { c.fillStyle = bg; c.fillRect(0, 0, W, H); c.strokeStyle = fg; c.lineWidth = 3; c.strokeRect(5, 5, W - 10, H - 10); c.fillStyle = fg; c.font = '700 34px "WingKeeSign",serif'; [...name].forEach((ch, i) => c.fillText(ch, 62, 30 + i * 38)); c.fillRect(12, 12, 24, 86); c.fillStyle = bg; c.font = '700 15px "WingKeeSign",serif'; [...'武俠小說'].forEach((ch, i) => c.fillText(ch, 24, 24 + i * 20)); c.fillStyle = fg; c.font = '700 13px Georgia,serif'; c.fillText(`$${1 + (k % 3)}.00`, W / 2, H - 14); }
  for (let i = 0; i < 40; i++) { c.fillStyle = `rgba(60,40,20,${rnd(i + 200) * 0.12})`; c.fillRect(rnd(i + 300) * W, rnd(i + 400) * H, 2 + rnd(i + 500) * 16, 1 + rnd(i + 600) * 4); }
}
function cover(K, x, y, z, w, h, k, q) { // invented magazine covers: a masthead bar, a figure or a scene, a price dot
  const [bg, fg] = COVER[k], cell = K.cell(`cover${k}`, 96, 124, (c, W, H) => {
    if (WALKING) { walkCover(c, W, H, k, bg, fg); return; }
    c.fillStyle = bg; c.fillRect(0, 0, W, H); c.fillStyle = fg; c.fillRect(6, 6, W - 12, 20); c.fillStyle = bg; c.font = '700 17px "WingKeeSign",serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(['新香', '明樓', '萬金', '海蓮', '南華', '電樓', '金髮', '旅館', '大明', '興茶', '鐘樓', '香華'][k], W / 2, 17);
    c.fillStyle = fg;
    if (k % 3 === 0) { c.beginPath(); c.arc(W / 2, 64, 17, 0, 7); c.fill(); c.beginPath(); c.moveTo(18, H); c.quadraticCurveTo(W / 2, 62, W - 18, H); c.fill(); c.fillStyle = '#2a1c18'; c.beginPath(); c.arc(W / 2, 58, 18, Math.PI, 0); c.fill(); }
    else if (k % 3 === 1) { for (let j = 0; j < 5; j++) c.fillRect(10 + j * 16, 100 - ((j * 37 + k * 13) % 45), 12, 60); c.beginPath(); c.arc(70, 44, 9, 0, 7); c.fill(); }
    else { c.beginPath(); c.moveTo(10, 100); c.lineTo(48, 40); c.lineTo(86, 100); c.fill(); c.fillStyle = bg; c.fillRect(30, 80, 36, 8); }
    c.fillStyle = 'rgba(0,0,0,0.35)'; for (let j = 0; j < 3; j++) c.fillRect(8, 108 + j * 5, 40 - j * 8, 2);
  });
  K.picture(cell, x, y, z, w, h, { ...q, glow: 0.03 });
}

export function stool(K, x, z, col = 0x6a4a30, h = 0.45) { K.cyl(col, x, h - 0.02, z, 0.15, 0.15, 0.035, { seg: 10 }); for (let a = 0; a < 3; a++) K.rod(col, [x + Math.cos(a * 2.1) * 0.1, h - 0.03, z + Math.sin(a * 2.1) * 0.1], [x + Math.cos(a * 2.1) * 0.15, 0, z + Math.sin(a * 2.1) * 0.15], 0.014, { seg: 4 }); }
export function bowl(K, x, y, z, col = 0xe4dcc4, soup = 0xb07a3a) { if (WALKING) K.lathe(col, x, y, z, [[0.044, 0], [0.045, 0.008], [0.068, 0.028], [0.080, 0.050], [0.085, 0.070], [0.080, 0.069], [0.073, 0.050]], { m: 'gloss', seg: 20 }); else K.cyl(col, x, y + 0.035, z, 0.085, 0.045, 0.07, { m: 'gloss' }); K.cyl(soup, x, y + (WALKING ? 0.056 : 0.07), z, 0.075, 0.075, 0.004, WALKING ? { coat: 6, seg: 20 } : { coat: 6 }); if (WALKING) K.apart(() => { for (let k = 0; k < 4; k++) K.ball([0x5a7a34, 0xd8b878, 0x7a3a20, 0xe0c890][k], x + 0.035 * Math.cos(k * 1.7 + x * 9), y + 0.060, z + 0.035 * Math.sin(k * 1.7 + x * 9), 0.02, 0.008, 0.014, { seg: 5 }); }); }
export function crate(K, x, y, z, w = 0.5, h = 0.3, d = 0.36, ry = 0, col = 0x6e5638) {
  K.at(x, y, z, ry, () => { for (const e of [-1, 1]) for (let r = 0; r < 3; r++) { K.box(col, 0, h * (0.17 + r * 0.33), e * d / 2, w, h * 0.24, 0.018, { fine: 0 }); K.box(col, e * w / 2, h * (0.17 + r * 0.33), 0, 0.018, h * 0.24, d, { fine: 0 }); } K.box(col, 0, 0.012, 0, w, 0.024, d, { fine: 0 }); });
}
function table(K, x, z, diners) { // folding table with a shared meal; diners: [angle, look]
  K.cyl(0x7a5a3a, x, 0.7, z, 0.42, 0.42, 0.035, { seg: WALKING ? 24 : 14, coat: 12 }); if (WALKING) K.apart(() => K.ring(0x9a9488, x, 0.7, z, 0.422, 0.014, { rx: Math.PI / 2, seg: 24 })); for (const e of [-1, 1]) { K.rod(IRON, [x - 0.28 * e, 0, z - 0.2], [x + 0.28 * e, 0.69, z - 0.2], 0.014); K.rod(IRON, [x - 0.28 * e, 0, z + 0.2], [x + 0.28 * e, 0.69, z + 0.2], 0.014); }
  K.cyl(0xd0c4a0, x, 0.76, z, 0.03, 0.045, 0.1, { m: 'gloss' }); for (let k = 0; k < 5; k++) K.rod(0xb98a4c, [x + 0.01 * k - 0.02, 0.76, z], [x + 0.02 * k - 0.04, 0.95, z + 0.02], 0.004, { seg: 3 }); K.cyl(0x6a2a18, x + 0.1, 0.77, z + 0.05, 0.02, 0.028, 0.12, { m: 'gloss' });
  K.collide(x, 0.36, z, 0.36, 0.36, 0.36);
  for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.6, d = diners.find(([q]) => q === k); stool(K, x + Math.cos(a) * 0.82, z + Math.sin(a) * 0.82, K.pick([0x7a4a30, 0x4a6a6a, 0x8a7040]), 0.42); bowl(K, x + Math.cos(a) * 0.27, 0.718, z + Math.sin(a) * 0.27); if (d) K.who(d[2] ?? 'eat', x + Math.cos(a) * 0.82, z + Math.sin(a) * 0.82, Math.atan2(-Math.cos(a), -Math.sin(a)), d[1], { seat: 0.42 }); }
}

// Cooked-food stall (6 m): a kitchen cart under canvas with wok, stockpots, steamers and a glass case of roast goose, tables beside it.
function dapaidong(K, side, name) {
  K.at(side * 1.45, 0, 0, 0, () => {
    frame(K, 2.9, { canopy: [0x4d7a5c, 0xcfc3a4], sign: [name, '#fff0c0', '#5a2418'], lit: true, bulbs: 2, power: 1.25, table: 0, h: 2.4 });
    K.box(0x5a6a62, 0, 0.42, 0.45, 2.7, 0.84, 0.85); K.box(STEEL, 0, 0.86, 0.45, 2.76, 0.04, 0.92, { m: 'gloss' }); K.box(0xb0a070, 0, 0.42, 0.015, 2.5, 0.6, 0.02); K.collide(0, 0.7, 0.45, 1.4, 0.7, 0.46);
    for (const [x, r, h] of [[-1.05, 0.21, 0.36], [-0.55, 0.24, 0.42]]) { K.cyl(0xa8aeb0, x, 0.88 + h / 2, 0.5, r, r, h, { m: 'gloss', seg: 14 }); K.cyl(WALKING ? 0x9a7440 : 0x7a5a30, x, 0.88 + h - (WALKING ? 0.0 : 0), 0.5, r - 0.02, r - 0.02, 0.01, { seg: 14, m: WALKING ? 'gloss' : 'matte' }); K.steam(x, 0.9 + h, 0.5, 8, 0.42, 1.3, 0.17); }
    for (let j = 0; j < 4; j++) { K.cyl(0xb98e52, 0.02, 0.94 + j * 0.12, 0.55, 0.23, 0.23, 0.105, { seg: 14 }); K.cyl(0x8a6432, 0.02, 0.995 + j * 0.12, 0.55, 0.238, 0.238, 0.015, { seg: 14 }); } K.steam(0.02, 1.42, 0.55, 7, 0.36, 1.1, 0.15);
    K.lathe(0x1c2022, 0.72, 0.89, 0.55, [[0.02, 0], [0.2, 0.05], [0.31, 0.16], [0.33, 0.17], [0.3, 0.155], [0.19, 0.06], [0, 0.02]], { m: 'gloss', seg: 14 }); K.cyl(0xffa040, 0.72, 0.9, 0.55, 0.13, 0.15, 0.05, { m: 'glow', glow: 1.4 }); K.light(0.72, 0.95, 0.12, { color: 0xff8030, i: 0.25, r: 2.5 }); K.steam(0.72, 1.05, 0.55, 8, 0.45, 1.4, 0.18);
    if (WALKING) K.apart(() => { // a cart that has worked for years: brass nails, price board, ladles, a towel, chopping block, greens, sauce crocks, coal
      for (const y of [0.16, 0.68]) for (let k = 0; k < 14; k++) K.ball(0xc0a050, -1.2 + k * 0.185, y, 0.002, 0.012, 0.012, 0.008, { m: 'gloss', seg: 5 }); K.box(0x4a3a26, 0, 0.74, 0.0, 2.72, 0.07, 0.05); K.box(0x4a3a26, 0, 0.09, 0.0, 2.72, 0.09, 0.05);
      K.picture(K.cell('suppermenu', 420, 96, (c, W, H) => { c.fillStyle = '#7a2418'; c.fillRect(0, 0, W, H); c.strokeStyle = '#e4c890'; c.lineWidth = 4; c.strokeRect(6, 6, W - 12, H - 12); c.fillStyle = '#f2e0b0'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '700 40px "WingKeeSign","Noto Sans CJK HK",sans-serif'; ['牛 麵', '雲吞麵', '滑蛋飯'].forEach((q, i) => c.fillText(q, 76 + i * 134, 38)); c.font = '700 22px "WingKeeSign","Noto Sans CJK HK",sans-serif'; ['五毫', '四毫', '二毫'].forEach((q, i) => c.fillText(q, 76 + i * 134, 74)); c.fillStyle = 'rgba(30,14,8,0.35)'; for (let k = 0; k < 40; k++) c.fillRect((k * 97) % W, (k * 53) % H, 2 + (k % 5) * 3, 2 + (k % 3)); }), -0.45, 0.43, 0.0, 1.5, 0.36, { ry: Math.PI, glow: 0.05 });
      K.rod(IRON, [-1.35, 1.72, 0.12], [1.3, 1.72, 0.12], 0.012); for (let k = 0; k < 5; k++) { const x = -0.32 + k * 0.11, l = 0.24 + (k % 3) * 0.04; K.rod(STEEL, [x, 1.71, 0.12], [x, 1.71 - l, 0.12], 0.006); if (k % 2) K.ball(0xb0b4b0, x, 1.71 - l - 0.02, 0.12, 0.045, 0.025, 0.045, { m: 'gloss' }); else K.cyl(0xb98e52, x, 1.71 - l - 0.03, 0.12, 0.05, 0.03, 0.07, { open: true }); }
      const towel = (from, to, dz) => (u, v0) => { const v = from + (to - from) * v0; return [-1.22 + u * (0.16 - 0.03 * Math.sin(v * 3)) + 0.01 * Math.sin(v * 7), 1.73 - v * (0.3 + 0.03 * Math.sin(u * 5)), 0.1 + dz + 0.028 * Math.sin(u * 13) * (0.3 + v)]; };
      K.cloth(0x8c8778, towel(0, 1, 0), 10, 8, { shade: (u, v) => { const k = 0.72 + 0.14 * (1 + Math.sin(u * 13 + 1.2)) + (v < 0.12 ? 0.1 : 0); return (Math.min(255, Math.round(0x8c * k)) << 16) | (Math.min(255, Math.round(0x87 * k)) << 8) | Math.min(255, Math.round(0x78 * k)); } }); for (const dz of [-0.004, 0.004]) for (const f of [0.74, 0.84]) K.cloth(0x7a3228, towel(f, f + 0.045, dz), 10, 1) /* two red stripes: a towel, not a torn sheet */; K.cyl(0x8a6236, 0.42, 0.92, 0.34, 0.13, 0.13, 0.08, { seg: 16 }); K.box(0x9aa0a0, 0.44, 0.97, 0.32, 0.17, 0.008, 0.08, { ry: 0.5, m: 'gloss' }); K.rod(0x3a2414, [0.53, 0.972, 0.27], [0.62, 0.972, 0.21], 0.012);
      for (let k = 0; k < 9; k++) K.ball([0x4f7a34, 0x6a8f48, 0xc8d0a0][k % 3], 0.36 + (k % 3) * 0.04 + K.jit(0.02), 0.985 + K.jit(0.008), 0.36 + ((k / 3) | 0) * 0.03, 0.026, 0.012, 0.018, { seg: 6 }); for (const [x, c] of [[-0.24, 0x3a2016], [-0.12, 0x7a2a18]]) { K.cyl(0x8a5a34, x, 0.93, 0.14, 0.05, 0.04, 0.1, { m: 'gloss' }); K.cyl(c, x, 0.982, 0.14, 0.044, 0.044, 0.004); }
      for (const [x, r, h] of [[-1.05, 0.21, 0.36], [-0.55, 0.24, 0.42]]) { for (const y of [0.05, h - 0.03]) K.ring(0xb8bcb8, x, 0.88 + y, 0.5, r + 0.004, 0.009, { rx: Math.PI / 2, seg: 18 }); for (const e of [-1, 1]) K.ring(IRON, x + e * (r + 0.02), 0.88 + h * 0.72, 0.5, 0.035, 0.007, { seg: 8 }); }
    });
    for (let k = 0; k < 5; k++) bowl(K, -1.15 + k * 0.2, 0.88, WALKING ? 0.12 : 0.13, 0xdfe0d4, 0xc89a4c);
    for (let k = 0; k < 3; k++) for (let j = 0; j < 6; j++) K.cyl(0xe0dcc8, 0.15 + k * 0.2, 0.9 + j * 0.03, 0.13, 0.08, 0.05, 0.045, { m: 'gloss', open: j < 5 });
    K.at(1.12, 0.88, 0.36, 0, () => { // roast case
      K.box(0xffe0a8, 0, 0.36, 0.22, 0.5, 0.72, 0.02, { m: 'glow', glow: 0.55 }); for (const e of [-1, 1]) for (const f of [-1, 1]) K.rod(STEEL, [e * 0.26, 0, f * 0.22], [e * 0.26, 0.76, f * 0.22], 0.014); K.box(STEEL, 0, 0.77, 0, 0.56, 0.03, 0.48, { m: 'gloss' }); K.rod(STEEL, [-0.25, 0.7, 0], [0.25, 0.7, 0], 0.01);
      if (WALKING) for (let k = 0; k < 3; k++) { // roast geese hung by the neck: a glazed pear of a body, wings folded to it, the legs short
        const x = -0.16 + k * 0.16, y = 0.22 + (k % 2) * 0.025, skin = [0x74280a, 0x822e0c, 0x6a2208][k];
        K.lathe(skin, x, y, 0, [[0, 0], [0.036, 0.012], [0.064, 0.055], [0.071, 0.115], [0.06, 0.185], [0.038, 0.245], [0.019, 0.29], [0.014, 0.32]], { m: 'gloss', seg: 14 });
        for (const e of [-1, 1]) { K.ball(0x571a06, x + e * 0.058, y + 0.14, -0.012, 0.018, 0.078, 0.036, { m: 'gloss', rz: e * 0.14 }); K.rod(0x6a2208, [x + e * 0.028, y + 0.05, -0.044], [x + e * 0.05, y - 0.012, -0.05], 0.013); K.ball(0x3e1204, x + e * 0.053, y - 0.022, -0.05, 0.011, 0.015, 0.011); }
        K.ball(0xa4521a, x - 0.01, y + 0.11, -0.052, 0.028, 0.06, 0.022, { m: 'gloss' }); // where the skin blistered gold
        K.rod(0x7a2a0a, [x, y + 0.31, 0], [x + 0.016, y + 0.37, 0], 0.014); K.rod(0x7a2a0a, [x + 0.016, y + 0.37, 0], [x, 0.69, 0], 0.012);
        K.ball(0x6a2208, x + 0.022, y + 0.34, -0.028, 0.018, 0.022, 0.018, { m: 'gloss' }); K.rod(0x8a5a18, [x + 0.026, y + 0.332, -0.04], [x + 0.038, y + 0.3, -0.052], 0.007);
      } else
      for (let k = 0; k < 3; k++) { const x = -0.16 + k * 0.16; K.ball(0x9a4a1c, x, 0.4, 0, 0.075, 0.15, 0.07, { m: 'gloss', coat: 10, seg: WALKING ? 12 : 8 }); K.rod(0x8a4018, [x, 0.52, 0], [x, 0.68, 0], 0.02); K.ball(0x8a4018, x, 0.28, 0.02, 0.05, 0.07, 0.05, { m: 'gloss' }); }
      K.box(0xcfe0dc, 0, 0.38, -0.22, 0.52, 0.72, 0.01, { m: 'glass', fine: 0 }); K.light(0, 0.4, -0.4, { color: 0xffc070, i: 0.3, r: 2.5 });
    });
    K.who('cook', 0.74, 1.07, Math.PI, look(0xc9c4b0, 0x2a3036, { hat: 0xd8d2c0, prop: 'none', apron: 0xb8b4a4 }), { table: 1.05 }); K.who('serve', -0.8, 1.2, Math.PI, look(0x5d7a80, 0x2a3036));
    crate(K, -1.0, 0, 1.75); crate(K, -0.95, 0.31, 1.77, 0.5, 0.3, 0.36, 0.2); K.cyl(0x55666a, 1.0, 0.3, 1.7, 0.16, 0.16, 0.6, { m: 'gloss' });
  });
}

// On foot: fruit in slatted boxes, tipped to the customer in three steps, bananas and strings of garlic on the rail, melons on straw below.
const FRUIT = { // colours, half width, half height, how many across
  orange: [[0xd9741c, 0xe08428, 0xc8661a], 0.044, 0.041, 6], apple: [[0x9c1f1c, 0xb02a20, 0x8a2a1c], 0.042, 0.038, 6], green: [[0x7d9a34, 0x8aa63c, 0x6c8a2c], 0.042, 0.038, 6], pear: [[0xb8a24a, 0xc4b058, 0xa89040], 0.04, 0.052, 6],
  plum: [[0x3c1a34, 0x4a2040, 0x2e1428], 0.03, 0.03, 8], lychee: [[0x9a3a34, 0xa8483c, 0x8a302c], 0.024, 0.024, 10], mango: [[0xd8962c, 0xc88a34, 0xb0902c], 0.05, 0.036, 5], pomelo: [[0xb4ac44, 0xc0b84e, 0xa49c3a], 0.075, 0.072, 4], tomato: [[0xb8321c, 0xc43c20, 0xa82c1a], 0.04, 0.034, 6] };
function fruitBox(K, x, y, z, w, d, kind) { // tipped forward; the fruit in rows, a few on top of the others
  const [cols, r, h, n] = FRUIT[kind], tip = 0.3, wood = K.pick([0x7a6040, 0x6a5236, 0x86704c]), up = (v) => y + v * Math.sin(tip), back = (v) => z + v * Math.cos(tip);
  for (const e of [-1, 1]) K.box(wood, x + e * w / 2, up(d / 2) + 0.035, back(d / 2), 0.014, 0.1, d, { rx: -tip, fine: 0 });
  for (const v of [0, d]) for (const k of [0, 1]) K.box(wood, x, up(v) + 0.012 + k * 0.05, back(v), w, 0.036, 0.012, { rx: -tip, fine: 0 });
  K.box(0x5a4834, x, up(d / 2) - 0.005, back(d / 2), w, 0.012, d, { rx: -tip, fine: 0 }); for (let k = 0; k < 3; k++) K.box(kind === 'orange' || kind === 'pear' ? 0x6f5a8a : 0x4f7a58, x + K.jit(w * 0.3), up(d / 2) + 0.03, back(d / 2) + K.jit(d * 0.3), 0.16, 0.004, 0.14, { rx: -tip + K.jit(0.3), ry: K.jit(0.6), fine: 0 }); // thin coloured paper
  const step = (w - 0.03) / n, rows = Math.max(2, Math.floor((d - 0.02) / (step * 0.9)));
  for (const top of [0, 1]) for (let j = 0; j < rows - top; j++) for (let i = 0; i < n - top; i++) { if (top && K.rnd() < 0.35) continue;
    const u = x - w / 2 + 0.015 + step * (i + 0.5 + top * 0.5) + K.jit(0.004), v = (j + 0.5 + top * 0.5) * (d / rows), s = 0.92 + 0.16 * K.rnd();
    K.ball(K.pick(cols), u, up(v) + 0.018 + h + top * h * 1.35, back(v), Math.min(r, step * 0.52) * s, h * s, Math.min(r, step * 0.52) * s, { seg: r > 0.06 ? 10 : 7, m: kind === 'orange' || kind === 'lychee' || kind === 'pomelo' ? undefined : 'gloss' }); }
}
function bananas(K, x, y, z) {
  K.rod(0x9a8a68, [x, y + 0.2, z], [x, y, z], 0.006, { seg: 3 }); K.cyl(0x5a4a24, x, y - 0.01, z, 0.02, 0.028, 0.07, { seg: 6 });
  for (let t = 0; t < 3; t++) for (let k = 0; k < 8 - t; k++) { const a = k / (8 - t) * Math.PI * 2 + t * 0.5 + K.jit(0.12), c = K.pick([0xb8922c, 0xc49c34, 0x9c9a3a, 0xac8428]), L = 0.13 + 0.03 * K.rnd(), R = 0.0155, y0 = y - 0.02 - t * 0.06, ca = Math.cos(a), sa = Math.sin(a);
    const T0 = -0.75, T1 = 1.25, k1 = (T1 - T0) / L, arc = (v) => { const th = T0 + (T1 - T0) * v; return [th, 0.012 + (Math.sin(th) - Math.sin(T0)) / k1, (Math.cos(T0) - Math.cos(th)) / k1]; }; // each finger leaves the stalk downward and curls up
    K.sheet(c, (u, v) => { const [th, out, dy] = arc(v), f = u * Math.PI * 2, r = R * Math.min(1, 0.4 + v * 4.5, 0.2 + (1 - v) * 3.4) * (1 + 0.09 * Math.cos(f * 5)) * (v > 0.995 ? 0.3 : 1), o = out - Math.sin(th) * Math.cos(f) * r, side = Math.sin(f) * r; return [x + ca * o - sa * side, y0 + dy + Math.cos(th) * Math.cos(f) * r, z + sa * o + ca * side]; }, 8, 9);
    const [, o, dy] = arc(1); K.ball(0x2c2010, x + ca * o, y0 + dy, z + sa * o, 0.006, 0.007, 0.006, { seg: 5 }); }
}
function slip(K, x, y, z, k) { // a price on a torn piece of card: damp at the edges, leaning as it was stuck in
  const at = K.cell(`slip${k}`, 72, 52, (c, W, H) => { const f = (i) => { const v = Math.sin(i * 91.7 + k * 47.3) * 43758.5; return v - Math.floor(v); };
    c.fillStyle = ['#b8a678', '#a89468', '#c0b084', '#a89a7c'][k]; c.fillRect(0, 0, W, H); for (let i = 0; i < 26; i++) { c.fillStyle = `rgba(${60 + 40 * f(i)},${44 + 24 * f(i + 9)},24,${0.05 + 0.13 * f(i + 3)})`; const e = f(i + 5) < 0.6; c.beginPath(); c.arc(e ? (f(i + 1) < 0.5 ? 0 : W) : W * f(i + 2), e ? H * f(i + 7) : (f(i + 4) < 0.5 ? 0 : H), 5 + 12 * f(i + 6), 0, 7); c.fill(); }
    c.fillStyle = k % 2 ? '#7a2018' : '#2a2018'; c.font = '700 29px "WingKeeSign",serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.save(); c.translate(W / 2, H / 2 + 1); c.rotate((f(40) - 0.5) * 0.16); c.fillText(['平賣', '大平', '新', '生記'][k], 0, 0); c.restore(); });
  K.picture(at, x, y, z, 0.135 + K.jit(0.015), 0.1, { ry: Math.PI + K.jit(0.4), rx: -0.25 + K.jit(0.15), rz: K.jit(0.16), glow: 0.02 });
}
function fruitStall(K, w, i) {
  const [canopy, name, apron] = [[[0x7e3a2c, 0xcfc3a4], '南華生記', 0x4a5a44], [[0x3f6a58, 0xd2c8a8], '永興生記', 0x6a4a34], [[0x8a6a34, 0xcfc3a4], '新香記', 0x3e4e56], [[0x3c5a78, 0xcdc4aa], '大明記', 0x5a4438]][i];
  frame(K, w, { canopy, sign: [name, '#f2e4bc', ['#5a2018', '#1f4236', '#3a2a1a', '#22384c'][i]], apron, bulbs: 3, depth: 2.2, table: 1.15, power: 1.15 });
  const kinds = [['orange', 'apple', 'pear', 'plum', 'tomato', 'green'], ['mango', 'pomelo', 'lychee', 'orange', 'apple', 'plum'], ['green', 'orange', 'tomato', 'pear', 'pomelo', 'lychee'], ['apple', 'mango', 'plum', 'green', 'orange', 'pear']][i], n = Math.floor((w - 0.2) / 0.6), bw = (w - 0.2) / n;
  for (let r = 0; r < 3; r++) { const z = 0.05 + r * 0.36, y = 0.83 + r * 0.13; if (r) K.box(WOOD, 0, (0.8 + y) / 2, z + 0.2, w - 0.24, y - 0.82, 0.32, { fine: 0 }); for (let k = 0; k < n; k++) { fruitBox(K, -w / 2 + 0.1 + bw * (k + 0.5), y, z, bw - 0.05, 0.33, kinds[(k + r * 2) % 6]); if ((k + r + i) % 2 === 0) { const x = -w / 2 + 0.1 + bw * (k + 0.5) + K.jit(0.1); K.rod(0xb9a57c, [x, y + 0.08, z + 0.24], [x, y + 0.27, z + 0.22], 0.005, { seg: 3 }); slip(K, x, y + 0.29, z + 0.21, (k * 3 + r + i) % 4); } } }
  K.rod(WOOD, [-w / 2, 2.06, 0.1], [w / 2, 2.06, 0.1], 0.016); for (let k = 0; k < 5; k++) if ((k + i) % 5 !== 2) bananas(K, -w / 2 + 0.35 + k * (w - 0.7) / 4 + K.jit(0.08), 1.86, 0.1);
  let mx = (i % 2 ? 1 : -1) * (w / 2 - 0.34); for (let k = 0; k < 2 + (i * 2) % 3; k++) { // water melons on straw on the ground, no two alike, none turned the same way
    const r = 0.105 + 0.055 * K.rnd(), l = r * (1.05 + 0.4 * K.rnd()), a = K.rnd() * 3, dark = K.pick([0x24401f, 0x2f5226, 0x1e3620]), pale = K.pick([0x6f8c48, 0x86a058, 0x587a3a]); K.at(mx, 0.02, -0.3 + K.jit(0.09), a, () => {
      K.ball(dark, 0, r, 0, l, r, r, { seg: 16, m: 'gloss' }); K.ball(0xb0a060, 0, r * 0.985, 0, l * 0.7, r, r * 0.72, { seg: 10 }); K.rod(0x7a6a3c, [l * 0.98, r, 0], [l * 1.12, r + 0.03, 0.02], 0.007, { seg: 4 });
      for (let q = 0; q < 9; q++) { const t = q / 9 * Math.PI * 2 + K.jit(0.12), W = 0.05 + 0.05 * K.rnd(); K.sheet(pale, (u, v) => { const b = (v - 0.5) * 2.7, g = t + (u - 0.5) * 2 * W * (0.7 + 0.5 * Math.sin(v * 31 + q * 5) * Math.sin(v * 13 + q)) + 0.05 * Math.sin(v * 17 + q * 3), c = Math.cos(b); return [Math.sin(b) * l * 1.006, r + Math.sin(g) * c * r * 1.006, Math.cos(g) * c * r * 1.006]; }, 1, 12, { m: 'gloss' }); } });
    for (let q = 0; q < 14; q++) { const b = K.rnd() * 6.3, d = 0.1 + 0.13 * K.rnd(), X = mx + Math.cos(b) * d, Z = -0.3 + Math.sin(b) * d; K.rod(0xa8925a, [X, 0.012, Z], [X + K.jit(0.12), 0.016 + 0.02 * K.rnd(), Z + K.jit(0.1)], 0.003, { seg: 3 }); }
    mx += (i % 2 ? -1 : 1) * (l + 0.16 + 0.12 * K.rnd()); }
  crate(K, w / 2 - 0.5, 0, 1.75); crate(K, w / 2 - 0.46, 0.31, 1.77, 0.5, 0.3, 0.36, 0.15); crate(K, -w / 2 + 0.6, 0, 1.8, 0.5, 0.3, 0.36, -0.1);
  if (i !== 2) seller(K, [0.4, -0.7, 0, 0.8][i], 1.6, ['stand', 'mend', 'stand', 'phone'][i], [0x6a7458, 0x4c5c6a, 0, 0x7a6248][i]);
}

const SITES = [ // [x, width, kind, customers]
  [-34.0, 3.0, 'shut'], [-29.4, 3.2, 'crockery'], [-24.4, 3.4, 'cloth'], [-19.4, 3.2, 'papers', [[-0.6, 'phone', 0x6d6a5c]]], [-14.4, 3.2, 'toys', [[0.3, 'crouch', 0xb08a48, 0.68], [0.95, 'stand', 0x54707c]]], [-9.4, 3.0, 'fish', [[-0.4, 'crouch', 0x7a9aa0, 0.7], [0.35, 'talk', 0x7d5a50]]], [4.2, 3.2, 'tea', [[-0.5, 'smoke', 0x4d5a52]]],
  [31.2, 3.4, 'radios', [[0.5, 'talk', 0x5a6a80]]], [36.0, 3.4, 'lanterns', [[-0.7, 'stand', 0x8a7a90], [-0.1, 'wave', 0xc99a50, 0.7]]], [40.6, 3.2, 'cloth', [[0.6, 'talk', 0x7f8f78], [-0.2, 'stand', 0x8c6a58]]], [54.0, 3.2, 'toys', [[-0.3, 'crouch', 0x5f8a8c, 0.72]]], [58.6, 3.0, 'fish', [[0.2, 'stand', 0x6a5a6a]]], [63.0, 3.2, 'papers', [[0.7, 'phone', 0x46525a]]], [67.6, 3.2, 'crockery', [[0, 'talk', 0x7a7050]]], [72.0, 3.0, 'shut'],
];
export function buildMarket(K) {
  tanks.length = 0;
  const FRONT = 75.4;
  SITES.forEach(([x, w, kind, people = []], i) => {
    K.region(x < 0 ? 'west' : x < 45 ? 'mid' : 'east');
    K.at(x, SW, FRONT, 0, () => {
      if (kind === 'shut' && WALKING) { // seen from close by: patched canvas sagging between the poles, laced with rope, weighted with bricks
        K.apart(() => {
        const sag = (u, v) => 1.42 - 0.13 * Math.sin(u * Math.PI * 3) ** 2 - 0.05 * v + 0.02 * Math.sin(u * 31 + v * 9), fold = (u, h) => 0.035 * Math.sin(u * 23 + h * 2) * (1.2 - h) + 0.02 * Math.sin(u * 61);
        for (const [z, e] of [[0, -1], [1.1, 1]]) K.cloth(0x6f7158, (u, v) => [(u - 0.5) * w, 0.05 + v * (sag(u, z / 1.1) - 0.05), z + e * (0.04 + fold(u, v))], 30, 6);
        K.cloth(0x6f7158, (u, v) => [(u - 0.5) * w, sag(u, v), -0.04 + v * 1.18], 30, 6); for (const e of [-1, 1]) K.cloth(0x64664f, (u, v) => [e * (w / 2 + 0.01 + fold(u, v)), 0.05 + v * (sag(0, u) - 0.05), u * 1.1], 10, 6);
        K.cloth(0x4d6a62, (u, v) => [-0.75 + u * 0.6, 0.62 + v * 0.5, -0.1 + 0.01 * Math.sin(u * 9)], 4, 3); K.cloth(0x8a7a56, (u, v) => [0.5 + u * 0.42, 0.95 + v * 0.36, -0.1], 3, 2);
        for (let k = 0; k < 5; k++) { const x = -w / 2 + 0.3 + k * (w - 0.6) / 4; K.rod(0xb8a884, [x, sag(x / w + 0.5, 0) + 0.02, -0.06], [x + 0.22, 0.16, -0.12], 0.011); K.rod(0xb8a884, [x + 0.22, sag(x / w + 0.5, 0), -0.07], [x, 0.16, -0.12], 0.011); K.rod(0xb8a884, [x, sag(x / w + 0.5, 0) + 0.03, -0.06], [x, sag(x / w + 0.5, 1) + 0.03, 1.16], 0.011); K.box(0x7a4a38, x + 0.1, 0.05, -0.2, 0.22, 0.09, 0.1, { ry: 0.3 * k }); }
        K.rod(0xb8a884, [-w / 2, 0.62, -0.1], [w / 2, 0.58, -0.1], 0.013); for (const e of [-1, 1]) for (const z of [0.02, 1.08]) K.rod(WOOD, [e * (w / 2 - 0.05), 0, z], [e * (w / 2 - 0.05), 1.62, z], 0.035);
        }); for (let k = 0; k < 9; k++) K.rnd(); // the plain one's share of the chances
        K.collide(0, 0.7, 0.55, w / 2, 0.7, 0.55); crate(K, w / 2 + 0.4, 0, 0.5); K.light(0.4, 2.6, -1.4, { i: 0.35, r: 4.5 }); return;
      }
      if (kind === 'shut') { // packed up: the frame under a roped tarpaulin
        K.cloth(0x3f5560, (u, v) => { const a = Math.abs(u - 0.5) * 2; return [(u - 0.5) * w, v < 0.34 ? (v / 0.34) * 1.35 : v > 0.66 ? (1 - v) / 0.34 * 1.35 : 1.35 + 0.12 * Math.sin((v - 0.34) * 10) - 0.1 * a ** 3 + 0.05 * Math.sin(u * 19), v < 0.34 ? 0 : v > 0.66 ? 1.1 : (v - 0.34) / 0.32 * 1.1]; }, 12, 12);
        for (const e of [-1, 1]) K.cloth(0x36495a, (u, v) => [e * (w / 2 - 0.02), v * (1.27 + 0.1 * Math.sin(u * Math.PI)), u * 1.1], 3, 3);
        for (const e of [-0.9, 0, 0.9]) K.rod(0xb8a884, [e, 1.0, -0.02], [e + 0.1, 0.1, -0.05], 0.01, { seg: 3 });
        K.collide(0, 0.7, 0.55, w / 2, 0.7, 0.55); crate(K, w / 2 + 0.4, 0, 0.5); return;
      }
      STALLS[kind](K, w, i);
      people.forEach(([dx, act, coat, h]) => K.who(act, dx, -0.62 + K.jit(0.08), K.jit(0.25), look(coat, K.pick([0x2a3036, 0x3a3a34, 0x4a4438]), h ? { h } : {})));
    });
  });
  if (WALKING) K.apart(() => { K.region('mid'); [10.4, 15.4, 20.4, 25.4].forEach((x, i) => K.at(x, SW, FRONT + 0.25, 0, () => { fruitStall(K, 4.2, i); if (i === 1) K.who('stand', 1.3, -0.4, 0.15, look(0x7a8a78, 0x2a3036)); if (i === 3) K.who('talk', 0.4, -0.62, -0.1, look(0x8a5a4a, 0x3a3a34)); })); }); // where the film has one long bench
  K.region('west'); K.at(-2.9, SW, FRONT, 0, () => { dapaidong(K, -1, '香記麵家'); table(K, 1.0, 0.55, [[1, look(0x5a6a74, 0x2a3036)], [3, look(0x8a6a4a, 0x33363a), 'sit_talk']]); table(K, 2.75, 0.75, [[2, look(0x46584e, 0x2a2e30)]]); tarp(K, 1.9, 3.4, [1]); });
  K.region('east'); K.at(47.2, SW, FRONT, 0, () => { dapaidong(K, 1, '大明燒臘'); table(K, -0.95, 0.5, [[0, look(0x74808a, 0x2a3036)], [2, look(0x9a7a5a, 0x3a3430)], [3, look(0x4c6a66, 0x2a2e30), 'sit_talk']]); table(K, -2.7, 0.8, [[1, look(0x6a5a70, 0x2c3034)], [3, look(0xb0a07c, 0x2c3034), 'sit_talk']]); tarp(K, -1.85, 3.5, [-1]); });
  // bulbs strung along the front of the whole line, from poles at the stalls' corners
  for (const nodes of [[-31.2, -26.3, -21.2, -16.2, -11.6, -6.0, 0.9, 6.0], [29.3, 34.1, 38.8, 43.3, 50.3, 52.2, 56.7, 61.2, 65.8, 69.4]]) nodes.forEach((x, i) => {
    K.region(x < 0 ? 'west' : x < 45 ? 'mid' : 'east'); K.rod(WOOD, [x, SW, 74.86], [x, 3.25, 74.86], 0.028); K.collide(x, 1.7, 74.86, 0.04, 1.6, 0.04);
    if (i + 1 === nodes.length) return;
    const w = nodes[i + 1] - x, n = Math.max(3, Math.round(w / 0.85)), p = (u) => [x + u * w, 3.22 - Math.sin(u * Math.PI) * 0.07 * w, 74.86];
    for (let j = 0; j < n; j++) { K.rod(0x15181a, p(j / n), p((j + 1) / n), 0.007, { seg: 3 }); if (!j) continue; const q = p(j / n); K.ball(0xffe2a8, q[0], q[1] - 0.05, q[2], 0.035, 0.045, 0.035, { m: 'glow', glow: 1.8, seg: 5, vary: 0 }); K.halo(q[0], q[1] - 0.05, q[2], 0.34, 0xffb868, 0.22, 0.5); }
    K.light(x + w / 2, 2.8, 74.7, { i: 0.5, r: 5 });
  });
}
function tarp(K, x, w, posts) { // canvas over the eating tables, tied to the cart's frame on one side, with a bulb over each
  const hw = w / 2; for (const e of posts) for (const z of [-0.5, 2.0]) K.rod(WOOD, [x + e * hw, 0, z], [x + e * hw, z > 0 ? 2.75 : 2.4, z], 0.026);
  K.cloth(0x6c7f70, (u, v) => [x + (u - 0.5) * (w + 0.2), 2.42 + v * 0.35 - Math.sin(u * Math.PI) * 0.12 - Math.sin(v * Math.PI) * 0.06, -0.65 + v * 2.75], 8, 4, { glow: 0.02 });
  K.bulb(x - 0.85, 2.0, 0.6, { cord: 0.45 }); K.bulb(x + 0.9, 2.0, 0.7, { cord: 0.45 });
}

// Day row fronts (z 80): the crossing gives them glazing, awnings and name boards; this adds what stands and hangs in front.
export function buildDayRow(K) {
  const names = ['酒家', '茶莊', '新華理髮', '海景旅館', '藥房', '金行', '押店', '麵家'], hues = [['#ffe9b0', '#6a2a1c'], ['#dff5ea', '#14463e'], ['#ffd890', '#2a2c44'], ['#f4f0dc', '#7a4a1e']];
  [-31, -21.5, -12, -3.5, 6.5, 33.5, 43, 52.5, 61, 70.5].forEach((x, i) => { // light boxes square to the wall, over the lane behind the stalls
    K.region(x < 0 ? 'west' : x < 45 ? 'mid' : 'east');
    const s = names[i % 8], [fg, bg] = hues[i % 4], h = s.length * 0.52 + 0.2, uv = K.cell(`box${s}${i % 4}`, 128, s.length * 112 + 24, text(s, fg, bg, { vertical: true }));
    K.at(x, 3.95 + h / 2, 79.35, 0, () => { K.box(0x1a1e20, 0, 0, 0, 0.16, h + 0.08, 0.72); K.picture(uv, 0.085, 0, 0, 0.66, h, { ry: Math.PI / 2, glow: 0.95 }); K.picture(uv, -0.085, 0, 0, 0.66, h, { ry: -Math.PI / 2, glow: 0.95 }); K.rod(0x2a2e30, [0, h / 2 - 0.1, 0.3], [0, h / 2 - 0.1, 0.66], 0.03); K.light(0.7, 0, -0.1, { color: new K.THREE.Color(bg).lerp(new K.THREE.Color(fg), 0.45).getHex(), i: 0.7, r: 4.5 }); K.light(-0.7, 0, -0.1, { color: new K.THREE.Color(bg).lerp(new K.THREE.Color(fg), 0.45).getHex(), i: 0.7, r: 4.5 }); });
  });
  for (let x = -36; x < 76; x += 3.9) { // goods and pots against the fronts
    if (x > 6 && x < 29) continue;
    K.region(x < 0 ? 'west' : x < 45 ? 'mid' : 'east');
    const kind = Math.floor(K.rnd() * 5), px = x + K.jit(0.5);
    K.at(px, SW, 79.62, 0, () => {
      if (kind === 0) { crate(K, 0, 0, 0); crate(K, 0.05, 0.31, 0.02, 0.5, 0.3, 0.36, 0.12); crate(K, 0.62, 0, 0.02, 0.5, 0.3, 0.36, -0.1); K.collide(0.3, 0.3, 0, 0.6, 0.3, 0.2); }
      else if (kind === 1) for (let k = 0; k < 3; k++) plant(K, -0.4 + k * 0.42, 0.02, 0.5 + K.rnd() * 0.5);
      else if (kind === 2) { for (let k = 0; k < 3; k++) K.cyl(0xa88450, -0.3 + k * 0.05, 0.11 + k * 0.2, 0, 0.3, 0.22, 0.22, { seg: 12 }); K.cyl(0x8a6a3c, 0.35, 0.3, 0.02, 0.2, 0.2, 0.6, { seg: 10 }); K.collide(0, 0.35, 0, 0.55, 0.35, 0.25); }
      else if (kind === 3) { stool(K, 0, -0.05); K.box(0x6a4a2c, 0.55, 0.45, 0.05, 0.5, 0.9, 0.3); K.box(0xc9b27c, 0.55, 0.45, -0.105, 0.42, 0.8, 0.01); K.collide(0.55, 0.45, 0.05, 0.26, 0.45, 0.16); }
      else for (let k = 0; k < 7; k++) K.rod(0x9a8a52, [-0.3 + k * 0.07, 0, -0.12 + (k % 2) * 0.05], [-0.25 + k * 0.075, 2.5 + (k % 3) * 0.12, 0.16], 0.022);
    });
  }
}
export function plant(K, x, z, h = 0.7) {
  K.cyl(0x8a5638, x, 0.13, z, 0.14, 0.1, 0.26); K.cyl(0x1c1612, x, 0.255, z, 0.125, 0.125, 0.01);
  if (WALKING) { const p = K.world(x, 0, z); for (let k = 0; k < 28; k++) K.rnd(); // the film's leaves draw as many: what is placed after them stays where it was
    return K.apart(() => K.mesh(plantShape(K.THREE, p.x + p.z * 3, h * 0.95, true), null, { coat: 0 }, new K.THREE.Matrix4().makeTranslation(x, 0.255, z))); }
  for (let k = 0; k < 7; k++) { const a = k * 2.4 + x, l = h * (0.5 + 0.5 * K.rnd()); K.cloth(K.pick([0x3f6a45, 0x4f7a4a, 0x35583c]), (u, v) => [x + Math.cos(a) * l * 0.55 * v * v + (u - 0.5) * 0.09 * Math.sin(v * 2.6 + 0.3) * Math.sin(a), 0.25 + l * (v - 0.35 * v * v * v), z + Math.sin(a) * l * 0.55 * v * v * (z > 0 ? 0.6 : 1) + (u - 0.5) * 0.09 * Math.sin(v * 2.6 + 0.3) * Math.cos(a)], 1, 3); }
}
