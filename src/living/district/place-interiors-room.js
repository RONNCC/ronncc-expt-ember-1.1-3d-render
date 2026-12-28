// The tea house inside: tiled floor and walls, booths under the windows and along the mirror wall, round tables, the tea
// counter with its kettles, the hatch with the cook behind it, menus, globe lamps, ceiling fans, customers and a waiter.
import { SW, text } from './place-tramstreet-kit.js';

const WOOD = 0x6b4526, DARK = 0x2c2018, VINYL = 0x2f6f5e, FORMICA = 0xd8cba8, STEEL = 0xa7aeae, BRASS = 0xc39a48, CHINA = 0xe6dfca, CREAM = 0xd9c9a0, GREEN = 0x33685a, IRON = 0x24292c;
const FONT = '"WingKeeSign","Noto Sans CJK HK","Noto Sans CJK TC","PingFang TC",sans-serif';
const TEA = 0xa8683a, COFFEE = 0x4a2a18;
export const GLOBES = [[1.95, 1.0], [3.85, 1.0], [5.75, 1.0], [2.2, 3.55], [4.75, 3.55], [7.35, 2.7], [7.35, 4.6]], GLOBE_Y = 2.24;
const FANS = [[3.45, 2.35], [6.1, 3.0], [3.45, 4.6]];
import { WALKING } from './walking.js';
export const MIRROR = { z0: 1.8, z1: 5.55, y0: 1.38, y1: 2.42 };

// ---------- things on tables ----------
const glass = (K, x, y, z, drink = TEA) => { K.cyl(drink, x, y + 0.05, z, 0.031, 0.027, 0.1, { m: 'gloss', seg: 8 }); K.cyl(0xd8c0a0, x, y + 0.102, z, 0.03, 0.03, 0.004, { seg: 8 }); K.cyl(0xdfeae6, x, y + 0.065, z, 0.035, 0.03, 0.13, { m: 'glass', seg: 8, open: true }); };
const cup = (K, x, y, z, drink = TEA) => { K.cyl(CHINA, x, y + 0.008, z, 0.075, 0.05, 0.014, { m: 'gloss', seg: 12 }); K.cyl(CHINA, x, y + 0.045, z, 0.042, 0.028, 0.06, { m: 'gloss', seg: 10, open: true }); K.cyl(drink, x, y + 0.068, z, 0.038, 0.038, 0.004, { seg: 10 }); K.ring(CHINA, x + 0.05, y + 0.045, z, 0.018, 0.005, { seg: 8 }); };
const plate = (K, x, y, z, food) => {
  K.cyl(CHINA, x, y + 0.01, z, 0.1, 0.06, 0.018, { m: 'gloss', seg: 14 });
  if (food === 'bun') { K.ball(0xc8843a, x, y + 0.035, z, 0.055, 0.04, 0.055, { seg: 9 }); K.ball(0xe0ac50, x, y + 0.052, z, 0.044, 0.027, 0.044, { seg: 9 }); }
  else if (food === 'toast') for (const e of [0, 1]) K.box(e ? 0xd8a050 : 0xb87434, x + e * 0.01, y + 0.03 + e * 0.022, z, 0.1, 0.02, 0.1, { ry: 0.4 + e * 0.2, fine: 0 });
  else if (food === 'tart') for (const e of [-1, 1]) { K.cyl(0xc8904a, x + e * 0.04, y + 0.03, z, 0.036, 0.026, 0.028, { seg: 9 }); K.cyl(0xf0c040, x + e * 0.04, y + 0.045, z, 0.029, 0.029, 0.004, { seg: 9, m: 'gloss' }); }
  else { K.ball(0xe6c890, x, y + 0.03, z, 0.07, 0.028, 0.06, { seg: 8 }); K.ball(0x9a4a2a, x + 0.02, y + 0.05, z, 0.03, 0.012, 0.022); }
};
const caddy = (K, x, y, z) => { K.cyl(0xe8e4d4, x, y + 0.05, z, 0.03, 0.035, 0.1, { m: 'gloss', seg: 9 }); K.cyl(STEEL, x, y + 0.108, z, 0.022, 0.032, 0.02, { m: 'gloss', seg: 9 }); K.cyl(0x7a3a20, x + 0.075, y + 0.055, z, 0.018, 0.024, 0.11, { m: 'gloss', seg: 8 }); K.cyl(0x8a6a3a, x - 0.08, y + 0.055, z, 0.03, 0.03, 0.11, { seg: 8 }); for (let k = 0; k < 6; k++) K.rod(0xc8a060, [x - 0.08 + K.jit(0.012), y + 0.05, z + K.jit(0.012)], [x - 0.08 + K.jit(0.035), y + 0.22, z + K.jit(0.035)], 0.0035, { seg: 3 }); };
const stool = (K, x, z) => { K.cyl(0x8a4a30, x, 0.44, z, 0.17, 0.17, 0.05, { seg: 14, m: 'gloss', coat: 9 }); K.cyl(STEEL, x, 0.415, z, 0.172, 0.172, 0.014, { seg: 14, m: 'gloss' }); for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.785; K.rod(IRON, [x + Math.cos(a) * 0.1, 0.42, z + Math.sin(a) * 0.1], [x + Math.cos(a) * 0.17, 0.03, z + Math.sin(a) * 0.17], 0.012); } K.ring(IRON, x, 0.2, z, 0.142, 0.008, { rx: Math.PI / 2, seg: 14 }); };
function kettle(K, x, y, z, s, col, ry = 0) { // long-spouted
  K.at(x, y, z, ry, () => {
    K.lathe(col, 0, 0, 0, [[0, 0], [0.13, 0], [0.145, 0.05], [0.13, 0.15], [0.075, 0.2], [0.07, 0.215], [0.045, 0.235], [0.012, 0.245], [0.018, 0.265], [0, 0.275]], { s, m: 'gloss', seg: 16 });
    K.rod(col, [0.11 * s, 0.07 * s, 0], [0.2 * s, 0.13 * s, 0], 0.02 * s, { seg: 7, m: 'gloss' }); K.rod(col, [0.2 * s, 0.13 * s, 0], [0.25 * s, 0.24 * s, 0], 0.013 * s, { seg: 7, m: 'gloss' });
    for (let k = 0; k < 6; k++) { const p = (q) => [Math.cos(q) * 0.1 * s, (0.19 + Math.sin(q) * 0.13) * s, 0]; K.rod(DARK, p(0.35 + k * 0.4), p(0.35 + (k + 1) * 0.4), 0.009 * s); }
  });
}

// ---------- seating ----------
const L = (coat, pants, more = {}) => ({ coat, pants, ...more });
// Two high-backed benches facing each other over a table. Frame: +x along the wall, +z into the room; people [bench, z, act, look, extra].
function booth(K, S, len, people, fill) {
  const deep = 1.12, F = 0.03;
  for (const [x, e] of [[0, 1], [len, -1]]) {
    K.box(WOOD, x + e * 0.03, 0.62 + F, deep / 2, 0.055, 1.22, deep, { m: 'gloss', coat: 1 }); K.box(0x54351c, x + e * 0.035, 1.25 + F, deep / 2, 0.08, 0.05, deep + 0.03, { m: 'gloss' }); K.box(VINYL, x + e * 0.085, 0.83 + F, deep / 2, 0.06, 0.62, deep - 0.08, { m: 'gloss', coat: 9 });
    for (let k = 1; k < 4; k++) K.box(0x204f43, x + e * 0.117, 0.83 + F, k * deep / 4, 0.006, 0.6, 0.012, { fine: 0 });
    K.box(WOOD, x + e * 0.29, 0.2 + F, deep / 2, 0.42, 0.36, deep - 0.02); K.box(VINYL, x + e * 0.3, 0.42 + F, deep / 2, 0.47, 0.09, deep, { m: 'gloss', coat: 9 }); // seat top at 0.465
  }
  const m = len / 2, y = 0.76; K.box(FORMICA, m, y - 0.02, deep / 2 - 0.02, 0.52, 0.035, deep - 0.08, { m: 'gloss' }); K.box(STEEL, m, y - 0.02, deep - 0.05, 0.53, 0.042, 0.012, { m: 'gloss' }); for (const e of [-1, 1]) K.box(STEEL, m + e * 0.262, y - 0.02, deep / 2 - 0.02, 0.012, 0.042, deep - 0.08, { m: 'gloss' });
  K.cyl(IRON, m, 0.38, deep * 0.45, 0.035, 0.035, 0.7); K.cyl(IRON, m, 0.045, deep * 0.45, 0.16, 0.2, 0.03, { seg: 12 });
  const p = K.world(m, 0, deep / 2); S.ao.push([p.x, p.z, S.turn ? deep / 2 : len / 2, S.turn ? len / 2 : deep / 2, 0.8]);
  caddy(K, m, y, 0.13); fill(m, y);
  for (const [side, z, act, look, extra = {}] of people) K.who(act, side < 0 ? 0.33 : len - 0.33, z, side < 0 ? Math.PI / 2 : -Math.PI / 2, look, { seat: 0.465, ...extra });
}
function round(K, S, x, z, people, fill) {
  K.cyl(0xb8a888, x, 0.745, z, 0.43, 0.43, 0.03, { seg: 22, m: 'gloss' }); K.cyl(STEEL, x, 0.742, z, 0.436, 0.436, 0.026, { seg: 22, m: 'gloss' }); K.cyl(0xe0d6bc, x, 0.7615, z, 0.4, 0.4, 0.004, { seg: 22, m: 'gloss' });
  K.cyl(IRON, x, 0.39, z, 0.04, 0.05, 0.7, { seg: 9 }); K.cyl(IRON, x, 0.05, z, 0.2, 0.26, 0.04, { seg: 14 }); const p = K.world(x, 0, z); S.ao.push([p.x, p.z, 0.3, 0.3, 0.75]);
  caddy(K, x, 0.763, z); fill(x, z, 0.763);
  for (const [a, act, look, extra = {}] of people) { const px = x + Math.sin(a) * 0.76, pz = z + Math.cos(a) * 0.76, q = K.world(px, 0, pz); stool(K, px, pz); S.ao.push([q.x, q.z, 0.1, 0.1, 0.5]); if (act) K.who(act, px, pz, a + Math.PI, look, { seat: 0.465, ...extra }); }
}

export function buildRoom(K, S, R) {
  const { w: W, d: D, h: H, back: B, floor: F } = R;
  // ---- light first: globes on rods, tube lamps over the counter and in the kitchen, soft bounce from floor and walls
  for (const [x, z] of GLOBES) {
    K.rod(BRASS, [x, GLOBE_Y + 0.13, z], [x, H - 0.02, z], 0.009); K.cyl(BRASS, x, GLOBE_Y + 0.14, z, 0.045, 0.06, 0.05, { seg: 10, m: 'gloss' }); K.cyl(BRASS, x, H - 0.03, z, 0.03, 0.06, 0.04, { seg: 10 });
    K.ball(0xffe3b0, x, GLOBE_Y, z, 0.13, 0.125, 0.13, { m: 'glow', glow: 1.55, seg: 14, vary: 0 }); K.light(x, GLOBE_Y - 0.05, z, { color: 0xffc27a, i: 0.62, r: 5 }); K.halo(x, GLOBE_Y, z, 0.55, 0xffb868, 0.2, 0);
  }
  for (const [x, z, l, i] of [[1.1, 5.35, 1.2, 0.5], [3.1, 5.35, 1.2, 0.5], [5.9, 7.0, 1.3, 0.75]]) { K.box(0xd8dcd8, x, H - 0.1, z, l + 0.1, 0.06, 0.14); K.cyl(0xf4fff0, x, H - 0.15, z, 0.018, 0.018, l, { m: 'glow', glow: 1.9, rz: Math.PI / 2, vary: 0 }); K.light(x, H - 0.35, z, { color: 0xffe8c4, i, r: 4.2 }); }
  for (const [x, z] of [[2, 2.2], [5.2, 2.4], [2.4, 4.4], [6.6, 4.8]]) K.light(x, 0.9, z, { color: 0xffb070, i: WALKING ? 0.05 : 0.2, r: 5 });
  // ---- floor: cream and green tiles laid square, a border row round the edge; walls and ceiling
  const nx = 28, nz = 21, v = () => K.rnd() * 0.06;
  const tint = (hex, k) => { const f = (s) => Math.min(255, Math.round(((hex >> s) & 255) * k)); return (f(16) << 16) | (f(8) << 8) | f(0); };
  S.add([0, F, 0], [W, 0, 0], [0, 0, B], [0, 1, 0], nx, nz, (i, j) => { const edge = i === 0 || j === 0 || i === nx - 1 || j === nz - 1; return tint(edge ? 0x3c6e5e : (i + j) % 2 ? 0xc9b88e : 0x4d8270, 0.92 + v() * 2); }, { rough: 0.26, bounce: 0.05, floor: true });
  S.add([0, F, B], [W, 0, 0], [0, 0, D - B], [0, 1, 0], 14, 4, () => 0x7a6a58, { rough: 0.4, floor: true });
  S.add([0.13, H, 0.13], [W - 0.26, 0, 0], [0, 0, D - 0.26], [0, -1, 0], 22, 20, () => 0xc4b48e, { bounce: 0.09 });
  for (const x of [2.8, 5.6]) K.box(0xb3a27c, x, H - 0.07, B / 2, 0.16, 0.14, B - 0.1); // beams
  const tiles = [0xb9c4a8, 0xaebd9f, 0xc3ccb0, 0xb4bfa2], T = 0.16;
  const wall = (o, u, n, len, y0 = 0, y1 = H) => { // glazed tiles to shoulder height with a green course, then distemper
    const a = Math.max(y0, F), row = (lo, hi, fn, q) => { if (hi > lo + 0.01) S.add([o[0], lo, o[2]], u, [0, hi - lo, 0], n, Math.max(1, Math.round(len / T)), Math.max(1, Math.round((hi - lo) / T)), fn, q); };
    row(a, Math.min(y1, 1.24), (i, j) => tint(tiles[(i * 5 + j * 3 + i * j) % 4], 0.95 + v()), { rough: 0.24 });
    if (y0 < 1.24 && y1 > 1.3) S.add([o[0], 1.24, o[2]], u, [0, 0.07, 0], n, Math.round(len / T), 1, () => GREEN, { rough: 0.24 });
    if (y1 > 1.31) S.add([o[0], Math.max(1.31, y0), o[2]], u, [0, y1 - Math.max(1.31, y0), 0], n, Math.max(1, Math.round(len / 0.45)), Math.max(1, Math.round((y1 - Math.max(1.31, y0)) / 0.4)), () => CREAM);
  };
  wall([W - 0.125, 0, 0.1], [0, 0, B - 0.1], [-1, 0, 0], B - 0.1); // east, the mirror wall
  wall([0.115, 0, 3.0], [0, 0, B - 3.0], [1, 0, 0], B - 3.0, 0, 0.78); wall([0.115, 0, 0.1], [0, 0, 1.4], [1, 0, 0], 1.4, 0, 0.78);
  // kitchen wall with the hatch (x 5..6.9, y 1.02..2.05)
  const HX = [5.0, 6.9], HY = [1.02, 2.06];
  wall([0.12, 0, B - 0.07], [HX[0] - 0.12, 0, 0], [0, 0, -1], HX[0] - 0.12); wall([HX[1], 0, B - 0.07], [W - 0.12 - HX[1], 0, 0], [0, 0, -1], W - 0.12 - HX[1]);
  wall([HX[0], 0, B - 0.07], [HX[1] - HX[0], 0, 0], [0, 0, -1], HX[1] - HX[0], 0, HY[0]); wall([HX[0], 0, B - 0.07], [HX[1] - HX[0], 0, 0], [0, 0, -1], HX[1] - HX[0], HY[1], H);
  for (const [x0, x1, y0, y1] of [[0.12, HX[0], 0, H], [HX[1], W - 0.12, 0, H], [HX[0], HX[1], 0, HY[0]], [HX[0], HX[1], HY[1], H]]) K.box(0xb4b8a4, (x0 + x1) / 2, (y0 + y1) / 2, B + 0.01, x1 - x0, y1 - y0, 0.14);
  S.add([0.12, F, D - 0.105], [W - 0.24, 0, 0], [0, H, 0], [0, 0, -1], 52, 19, () => tint(0xc4c8bc, 0.93 + v() * 2), { rough: 0.25, bounce: 0.07 }); // kitchen back wall
  // ---- booths under the north windows and along the mirror wall
  const LEN = 1.9;
  S.turn = false;
  K.at(1.0, 0, 0.14, 0, () => booth(K, S, LEN, [[-1, 0.62, 'sit_talk', L(0x4d6f78, 0x2f3338, { sex: 'f' })], [1, 0.62, 'sit_talk', L(0x8d8468, 0x2a3036, { sex: 'm' })]], (x, y) => { cup(K, x - 0.12, y, 0.6); cup(K, x + 0.13, y, 0.52); plate(K, x, y, 0.82, 'tart'); }));
  K.at(2.94, 0, 0.14, 0, () => booth(K, S, LEN, [[1, 0.6, 'sit_read', L(0x6b6e6c, 0x2d3139, { sex: 'm', hair: 0x8f8c86 })]], (x, y) => { glass(K, x + 0.12, y, 0.45); plate(K, x + 0.02, y, 0.75, 'toast'); }));
  K.at(4.88, 0, 0.14, 0, () => booth(K, S, LEN, [[-1, 0.36, 'eat', L(0x6e5a48, 0x2a3036, { sex: 'm', wear: 'jacket' })], [1, 0.34, 'sit_talk', L(0x74414a, 0x2f3338, { sex: 'f' })], [1, 0.84, 'eat', L(0xb99a4a, 0x3a4450, { h: 0.74 }), { seat: 0.465 }]], (x, y) => { glass(K, x + 0.14, y, 0.5, 0x8a2a24); glass(K, x + 0.15, y, 0.92); plate(K, x + 0.02, y, 0.72, 'bun'); plate(K, x - 0.1, y, 0.95, 'rice'); cup(K, x - 0.14, y, 0.62); }));
  S.turn = true;
  K.at(W - 0.15, 0, 1.72, -Math.PI / 2, () => booth(K, S, LEN, [[-1, 0.58, 'eat', L(0x54636b, 0x23272e, { sex: 'm', wear: 'shirt' })], [1, 0.55, 'sit_talk', L(0xa9a89c, 0x2a3338, { sex: 'm', hair: 0x54514e })]], (x, y) => { plate(K, x - 0.08, y, 0.8, 'rice'); cup(K, x + 0.14, y, 0.5, COFFEE); glass(K, x - 0.14, y, 0.42); }));
  K.at(W - 0.15, 0, 3.66, -Math.PI / 2, () => booth(K, S, LEN, [[-1, 0.6, 'sit', L(0x5a4d68, 0x2f3338, { sex: 'f' })]], (x, y) => { cup(K, x - 0.13, y, 0.6); plate(K, x + 0.06, y, 0.66, 'bun'); }));
  // ---- round tables in the middle
  round(K, S, 2.2, 3.55, [[Math.PI / 2, 'sit_read', L(0x6d7680, 0x23272e, { sex: 'm', hat: 0x4a463c, wear: 'jacket' })], [-Math.PI / 2 + 0.25, 'eat', L(0x7690a0, 0x3b362f, { sex: 'm' })], [2.6, null]], (x, z, y) => { glass(K, x + 0.27, y, z + 0.13); plate(K, x - 0.24, y, z - 0.14, 'toast'); cup(K, x - 0.2, y, z + 0.18); });
  round(K, S, 4.75, 3.55, [[Math.PI / 2 - 0.2, 'sit_talk', L(0x50523c, 0x2a3036, { sex: 'm', hair: 0x6b6965 })], [-Math.PI / 2, 'sit_talk', L(0x3f5d6e, 0x33302c, { sex: 'm' })], [Math.PI + 0.1, null]], (x, z, y) => { cup(K, x + 0.24, y, z + 0.12, COFFEE); cup(K, x - 0.24, y, z - 0.1); plate(K, x + 0.02, y, z + 0.25, 'tart'); });
  counter(K, S, R, wallMenus(K, B - 0.085));
  kitchen(K, S, R, HX, HY);
  // ---- mirror frame, clock, picture, calendar, cold cabinet and plant in the corner
  const M = MIRROR; for (const y of [M.y0 - 0.03, M.y1 + 0.03]) K.box(WOOD, W - 0.13, y, (M.z0 + M.z1) / 2, 0.05, 0.06, M.z1 - M.z0 + 0.12, { m: 'gloss' }); for (const z of [M.z0 - 0.03, M.z1 + 0.03]) K.box(WOOD, W - 0.13, (M.y0 + M.y1) / 2, z, 0.05, M.y1 - M.y0 + 0.12, 0.06, { m: 'gloss' });
  K.picture(K.cell('ir-clock', 128, 128, (c, w) => { c.fillStyle = '#5a3a20'; c.fillRect(0, 0, w, w); c.fillStyle = '#f0e8d0'; c.beginPath(); c.arc(64, 64, 55, 0, 7); c.fill(); c.fillStyle = c.strokeStyle = '#1c1a16'; for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6; c.beginPath(); c.arc(64 + Math.cos(a) * 45, 64 + Math.sin(a) * 45, k % 3 ? 2.5 : 5, 0, 7); c.fill(); } c.lineCap = 'round'; c.lineWidth = 6; c.beginPath(); c.moveTo(64, 64); c.lineTo(45, 45); c.stroke(); c.lineWidth = 4; c.beginPath(); c.moveTo(64, 64); c.lineTo(64, 24); c.stroke(); }), W - 0.148, 2.68, 3.68, 0.36, 0.36, { ry: -Math.PI / 2, glow: 0.12 });
  K.box(0x4a2e18, W - 0.13, 2.68, 3.68, 0.03, 0.42, 0.42);
  K.box(0x4a2e18, W - 0.14, 2.3, 1.0, 0.03, 0.62, 0.9); K.picture(K.cell('ir-hills', 220, 144, (c, w, h) => { // harbour hills at dusk, framed
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#4f7f8a'); g.addColorStop(0.6, '#e6c48c'); g.addColorStop(1, '#c89a68'); c.fillStyle = g; c.fillRect(0, 0, w, h); for (const [col, b, a, f] of [['#5a7a78', 78, 16, 0.03], ['#35564f', 96, 14, 0.05]]) { c.fillStyle = col; c.beginPath(); c.moveTo(0, h); for (let x = 0; x <= w; x += 4) c.lineTo(x, b - Math.sin(x * f + b) * a - Math.sin(x * f * 2.3) * a * 0.4); c.lineTo(w, h); c.fill(); } c.fillStyle = '#6d8f8c'; c.fillRect(0, 112, w, 32); c.fillStyle = '#7a3a22'; c.beginPath(); c.moveTo(150, 118); c.lineTo(156, 74); c.lineTo(180, 116); c.fill(); c.fillRect(140, 118, 46, 6); }), W - 0.158, 2.3, 1.0, 0.82, 0.54, { ry: -Math.PI / 2, glow: 0.08 });
  K.at(7.95, F, 0.64, -Math.PI / 2, () => { // glass-doored cold cabinet with bottles
    K.box(0x4d8270, 0, 0.18, 0, 0.9, 0.36, 0.6, { m: 'gloss' }); K.box(0x4d8270, 0, 1.75, 0, 0.9, 0.14, 0.6, { m: 'gloss' }); K.box(0xb8d8d4, 0, 1.02, -0.27, 0.86, 1.34, 0.03, { glow: 0.5 }); for (const e of [-1, 1]) K.box(0x4d8270, e * 0.43, 1.02, 0, 0.05, 1.36, 0.6, { m: 'gloss' }); K.box(0x4d8270, 0, 1.02, 0.29, 0.03, 1.36, 0.03, { m: 'gloss' });
    for (let r = 0; r < 4; r++) { K.box(STEEL, 0, 0.4 + r * 0.33, 0, 0.82, 0.015, 0.5); for (let k = 0; k < 8; k++) { const x = -0.36 + k * 0.103, y = 0.41 + r * 0.33, c = [0xc8702c, 0x3f7a4a, 0xe0c060, 0x7a2f24][(r + (k >> 2)) % 4]; K.cyl(c, x, y + 0.08, 0.14, 0.03, 0.032, 0.16, { m: 'gloss', seg: 8, glow: 0.18 }); K.cyl(c, x, y + 0.2, 0.14, 0.012, 0.026, 0.08, { m: 'gloss', seg: 8, glow: 0.18 }); } }
    K.box(0xcfe0dc, 0, 1.02, 0.3, 0.84, 1.34, 0.008, { m: 'glass', fine: 0 }); K.light(0, 1.1, 0.5, { color: 0xcfeee6, i: 0.22, r: 2.4 }); const p = K.world(0, 0, 0); S.ao.push([p.x, p.z, 0.3, 0.45, 0.8]);
  });
  // ---- the waiter's round: hatch, along the booths, to the door end and back
  K.who('carry', 6.0, 5.2, 0, L(0xe0dccc, 0x23272e, { sex: 'm', hair: 0x15120f, apron: 0xd8d4c4, headwear: 'none' }), { load: 'box', path: [[5.75, 5.35], [6.2, 4.6], [6.2, 2.5], [5.6, 1.95], [1.5, 1.95]] });
}

function wallMenus(K, z) { // dishes on coloured strips over the shelves, and two painted boards
  const items = [['絲襪奶茶', '三毫'], ['香滑咖啡', '三毫'], ['鴛鴦', '四毫'], ['檸檬茶', '三毫'], ['紅豆冰', '五毫'], ['菠蘿油', '三毫'], ['蛋撻', '二毫'], ['西多士', '五毫'], ['沙爹牛麵', '八毫'], ['火腿通粉', '七毫'], ['滑蛋飯', '一元'], ['好立克', '四毫']];
  const pal = [['#8a2618', '#ecdfb8'], ['#1f4a40', '#e2d096'], ['#f3e6c0', '#2f6a5a'], ['#5a2a14', '#e8c878']];
  items.forEach(([s, p], i) => { const [fg, bg] = pal[i % 4], uv = K.cell(`ir-m${i}`, 84, 270, (c, w, h) => { c.fillStyle = bg; c.fillRect(0, 0, w, h); c.strokeStyle = fg; c.lineWidth = 3; c.strokeRect(5, 5, w - 10, h - 10); c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle'; const st = Math.min(50, 190 / s.length); c.font = `700 ${Math.min(46, st)}px ${FONT}`; [...s].forEach((ch, k) => c.fillText(ch, w / 2, 34 + k * st)); c.font = `700 25px ${FONT}`; c.fillText(p, w / 2, h - 28); });
    K.picture(uv, 0.42 + i * 0.375, 2.44, z, 0.27, 0.87, { ry: Math.PI, glow: 0.12 }); });
}

function counter(K, S, R) { // tea counter, x 0.35..4.2, front z 5.15; the tea man stands at z 6.0
  const { back: B, floor: F } = R, X0 = 0.3, X1 = 4.25, Z = 5.15, TOP = 1.0;
  S.add([X0, F, Z - 0.004], [X1 - X0, 0, 0], [0, 0.86, 0], [0, 0, -1], 30, 7, (i, j) => (j === 6 || j === 0 ? 0x2c5f52 : (i + j) % 5 === 0 ? 0x4d8a78 : 0x74a28c), { rough: 0.22, bounce: 0.05 }); S.add([X1 + 0.004, F, Z], [0, 0, 0.5], [0, 0.86, 0], [1, 0, 0], 4, 7, () => 0x74a28c, { rough: 0.22 });
  K.box(WOOD, (X0 + X1) / 2, 0.47, Z + 0.25, X1 - X0, 0.88, 0.49); K.box(0xcfd2c6, (X0 + X1) / 2, 0.955, Z + 0.24, X1 - X0 + 0.08, 0.05, 0.6, { m: 'gloss' }); K.box(STEEL, (X0 + X1) / 2, 0.955, Z - 0.066, X1 - X0 + 0.09, 0.054, 0.012, { m: 'gloss' });
  const p = K.world((X0 + X1) / 2, 0, Z + 0.25); S.ao.push([p.x, p.z, (X1 - X0) / 2, 0.25, 0.8]);
  // cake case by the door end
  K.at(0.85, TOP - 0.02, Z + 0.2, 0, () => { for (const y of [0.02, 0.24, 0.46]) K.box(STEEL, 0, y, 0, 0.9, 0.015, 0.4, { m: 'gloss' }); for (const e of [-1, 1]) for (const f of [-1, 1]) K.rod(STEEL, [e * 0.45, 0, f * 0.2], [e * 0.45, 0.47, f * 0.2], 0.01); K.box(0xcfe0dc, 0, 0.24, -0.2, 0.9, 0.44, 0.008, { m: 'glass', fine: 0 });
    for (let r = 0; r < 2; r++) for (let q = 0; q < 2; q++) for (let k = 0; k < 7; k++) { const x = -0.38 + k * 0.127, y = 0.03 + r * 0.22, z = -0.1 + q * 0.17; if (k < 4 - r) { K.ball(0xc07a34, x, y + 0.03, z, 0.053, 0.04, 0.053, { seg: 8 }); K.ball(0xe4b050, x, y + 0.047, z, 0.042, 0.026, 0.042, { seg: 8 }); } else { K.cyl(0xc08a44, x, y + 0.018, z, 0.045, 0.033, 0.034, { seg: 10 }); K.cyl(0xf2c23c, x, y + 0.036, z, 0.037, 0.037, 0.004, { seg: 10, m: 'gloss' }); } }
    K.light(0, 0.42, -0.35, { i: 0.16, r: 1.8 }); });
  // burners, kettles, the cloth tea strainer, urn, glasses, till
  K.box(IRON, 2.05, TOP + 0.03, Z + 0.28, 0.95, 0.07, 0.4); for (const x of [1.82, 2.28]) { K.cyl(0x3a78d0, x, TOP + 0.075, Z + 0.28, 0.06, 0.08, 0.02, { m: 'glow', glow: 1.1, seg: 12 }); K.ring(IRON, x, TOP + 0.1, Z + 0.28, 0.1, 0.01, { rx: Math.PI / 2 }); }
  kettle(K, 1.82, TOP + 0.105, Z + 0.28, 1.15, 0xb9bfbd, 2.6); kettle(K, 2.28, TOP + 0.105, Z + 0.28, 1.0, 0xb8803a, 0.5); K.steam(1.62, TOP + 0.4, Z + 0.4, 5, 0.22, 0.7, 0.07); K.steam(2.4, TOP + 0.36, Z + 0.3, 5, 0.2, 0.7, 0.07);
  K.lathe(0xb07a34, 2.85, TOP - 0.02, Z + 0.26, [[0, 0], [0.15, 0], [0.17, 0.05], [0.17, 0.4], [0.15, 0.46], [0.09, 0.5], [0.03, 0.53], [0.04, 0.56], [0, 0.58]], { m: 'gloss', seg: 18, glow: 0.03 }); K.rod(BRASS, [2.85, TOP + 0.08, Z + 0.1], [2.85, TOP + 0.08, Z + 0.02], 0.016); K.steam(2.85, TOP + 0.58, Z + 0.26, 5, 0.22, 0.8, 0.07);
  for (let r = 0; r < 2; r++) for (let k = 0; k < 4; k++) { const x = 3.2 + k * 0.095, z = Z + 0.12 + r * 0.12; for (let j = 0; j < 2 + (k % 2); j++) K.cyl(CHINA, x, TOP + 0.012 + j * 0.04, z, 0.042, 0.03, 0.05, { m: 'gloss', seg: 9 }); }
  K.at(3.92, TOP - 0.02, Z + 0.28, 0.0, () => { K.box(0x7a5a34, 0, 0.1, 0, 0.4, 0.2, 0.36, { m: 'gloss' }); K.box(0x7a5a34, 0, 0.26, 0.07, 0.38, 0.18, 0.2, { m: 'gloss', rx: 0.25 }); K.box(BRASS, 0, 0.4, 0.09, 0.42, 0.12, 0.08, { m: 'gloss' }); for (let k = 0; k < 10; k++) K.cyl(CHINA, 0.13 - (k % 5) * 0.065, 0.31 - (k > 4 ? 0.06 : 0), 0.02 - (k > 4 ? 0.06 : 0) * 0.4 + 0.12, 0.015, 0.015, 0.05, { rx: 1.2, seg: 7 }); });
  // back shelves: tins, tea jars, bottles, stacked cups, a wireless
  for (const y of [1.36, 1.68, 1.98]) K.box(WOOD, 2.2, y - 0.02, B - 0.2, 3.9, 0.03, 0.24, { m: 'gloss' }); for (const x of [0.28, 1.6, 2.9, 4.13]) K.box(0x54351c, x, 1.65, B - 0.18, 0.03, 0.7, 0.24);
  const cols = [0x8a3a22, 0xc39a48, 0x33685a, 0x3a5f7a, 0xd8cba8, 0x6b4526];
  for (let r = 0; r < 2; r++) for (let k = 0; k < 28; k++) { const x = 0.4 + k * 0.133, y = 1.36 + r * 0.32, c = cols[(k * 7 + r * 5 + (k >> 2)) % 6]; if ([1.6, 2.9].some((q) => Math.abs(q - x) < 0.07) || (r === 0 && x > 2.95 && x < 3.55)) continue; if ((k >> 2) % 3 === 0) { K.cyl(c, x, y + 0.075, B - 0.2, 0.052, 0.052, 0.14, { m: 'gloss', seg: 10 }); K.cyl(BRASS, x, y + 0.15, B - 0.2, 0.05, 0.05, 0.014, { seg: 10 }); } else if ((k >> 2) % 3 === 1) { K.cyl(c, x, y + 0.08, B - 0.2, 0.034, 0.034, 0.16, { m: 'gloss', seg: 8 }); K.cyl(c, x, y + 0.2, B - 0.2, 0.012, 0.028, 0.08, { m: 'gloss', seg: 8 }); } else for (let j = 0; j < 4; j++) K.cyl(CHINA, x, y + 0.02 + j * 0.042, B - 0.2, 0.046, 0.032, 0.05, { m: 'gloss', seg: 9, open: j < 3 }); }
  K.box(0x7a4a28, 3.25, 1.36 + 0.13, B - 0.2, 0.46, 0.25, 0.18, { m: 'gloss' }); K.box(0xc4b48c, 3.17, 1.49, B - 0.294, 0.24, 0.17, 0.006, { fine: 0 }); K.box(0xffc870, 3.38, 1.53, B - 0.295, 0.12, 0.06, 0.006, { m: 'glow', glow: 1.1, fine: 0 });
  for (let k = 0; k < 9; k++) { const x = 0.5 + k * 0.42; K.cyl([0xc0b890, 0x3f7a6a, 0xb0603a][k % 3], x, 1.98 + 0.03, B - 0.2, 0.09, 0.1, 0.04, { seg: 12, m: 'gloss' }); }
  K.who('serve', 2.0, 6.0 - 0.02, Math.PI, L(0xe2decf, 0x2a3036, { sex: 'm', hair: 0x54514e, apron: 0xcfcab8, headwear: 'none' }));
}

function kitchen(K, S, R, HX, HY) {
  const { w: W, d: D, back: B } = R, cx = (HX[0] + HX[1]) / 2, w = HX[1] - HX[0];
  K.box(STEEL, cx, HY[0] - 0.01, B, w + 0.06, 0.04, 0.42, { m: 'gloss' }); for (const x of HX) K.box(0x33685a, x, (HY[0] + HY[1]) / 2, B, 0.06, HY[1] - HY[0], 0.2); K.box(0x33685a, cx, HY[1], B, w + 0.06, 0.06, 0.2);
  for (const [x, f] of [[HX[0] + 0.25, 'rice'], [HX[0] + 0.52, 'toast'], [HX[1] - 0.3, 'rice']]) plate(K, x, HY[0] + 0.01, B - 0.08, f); for (let k = 0; k < 6; k++) K.cyl(CHINA, HX[1] - 0.62, HY[0] + 0.02 + k * 0.014, B - 0.05, 0.1, 0.07, 0.016, { m: 'gloss', seg: 12 });
  for (let k = 0; k < 7; k++) K.box([0xe8e0c4, 0xe4c8b0, 0xd8e0c8][k % 3], HX[0] + 0.3 + k * 0.2 + K.jit(0.03), HY[1] - 0.1, B - 0.105, 0.08, 0.14, 0.004, { fine: 0, rx: 0.06 * (k % 3) }); // order slips
  K.picture(K.cell('ir-hatch', 300, 60, text('廚房出餐', '#f4e2a8', '#24443c')), cx, 2.3, B - 0.085, 1.5, 0.3, { ry: Math.PI, glow: 0.2 });
  // stove, woks, pans on the back wall, roast goose on hooks, extractor hood
  K.box(0x7d8482, cx, 0.42, B + 0.32, w + 0.3, 0.8, 0.44, { m: 'gloss' }); K.who('cook', cx + 0.15, B + 0.82, Math.PI, L(0xe4e0d2, 0x2a3036, { sex: 'm', hat: 0xe4e0d0, headwear: 'cap', apron: 0xd6d2c2 }));
  K.cyl(0xffa040, cx + 0.15, 0.86, B + 0.32, 0.12, 0.15, 0.04, { m: 'glow', glow: 1.4 }); K.light(cx + 0.15, 1.05, B + 0.35, { color: 0xff9040, i: 0.18, r: 2 }); K.steam(cx + 0.15, 1.1, B + 0.3, 8, 0.45, 1.2, 0.09);
  K.cyl(STEEL, cx - 0.6, 1.0, B + 0.34, 0.17, 0.17, 0.32, { m: 'gloss', seg: 14 }); K.steam(cx - 0.6, 1.2, B + 0.34, 5, 0.3, 0.8, 0.07);
  K.rod(STEEL, [HX[0] - 0.4, 2.0, D - 0.2], [HX[1] + 0.5, 2.0, D - 0.2], 0.012); for (let k = 0; k < 9; k++) { const x = HX[0] - 0.2 + k * 0.28; K.rod(STEEL, [x, 2.0, D - 0.2], [x, 1.85, D - 0.2], 0.006); if (k % 3 === 2) { K.ball(0x8a3f18, x, 1.66, D - 0.2, 0.08, 0.16, 0.07, { m: 'gloss' }); K.rod(0x8a3f18, [x, 1.78, D - 0.2], [x, 1.9, D - 0.2], 0.02); } else K.cyl(k % 3 ? 0x2a2e30 : STEEL, x, 1.7, D - 0.17, 0.12, 0.09, 0.05, { rx: Math.PI / 2, m: 'gloss', seg: 14 }); }
  // door to the kitchen: swing leaf with a round pane
  K.box(0x33685a, 7.62, 1.03, B - 0.09, 0.84, 2.06, 0.03); K.box(0x4d8270, 7.62, 1.03, B - 0.108, 0.7, 1.92, 0.02); K.cyl(0xffdca8, 7.62, 1.55, B - 0.12, 0.13, 0.13, 0.012, { rx: Math.PI / 2, seg: 18, glow: 0.7 }); K.ring(BRASS, 7.62, 1.55, B - 0.125, 0.14, 0.014, { seg: 18 }); K.box(BRASS, 7.32, 1.0, B - 0.122, 0.07, 0.26, 0.008, { fine: 0, m: 'gloss' });
}

// ---------- ceiling fans: one instanced mesh, turning ----------
export function createFans(THREE, material, R) {
  const pos = [], nor = [], col = [], idx = [], add = (g, hex) => { const b = pos.length / 3, c = new THREE.Color(hex); pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); for (let k = 0; k < g.attributes.position.count; k++) col.push(c.r, c.g, c.b); idx.push(...[...g.index.array].map((k) => k + b)); };
  add(new THREE.CylinderGeometry(0.1, 0.13, 0.13, 14), 0x3a5a50); add(new THREE.CylinderGeometry(0.014, 0.014, 0.42, 6).translate(0, 0.24, 0), 0xb08a44); add(new THREE.SphereGeometry(0.05, 10, 6).translate(0, -0.07, 0), 0xb08a44);
  for (let k = 0; k < 4; k++) { add(new THREE.BoxGeometry(0.5, 0.012, 0.13).rotateX(0.2).translate(0.42, -0.01, 0).rotateY(k * Math.PI / 2), 0x6b4526); add(new THREE.BoxGeometry(0.16, 0.012, 0.03).translate(0.16, 0, 0).rotateY(k * Math.PI / 2), 0xb08a44); }
  const g = new THREE.BufferGeometry(), n = pos.length / 3;
  for (const [k, a, s] of [['position', pos, 3], ['normal', nor, 3], ['color', col, 3], ['rough', new Array(n).fill(0.5), 1], ['bake', nor.map((_, i) => [0.62, 0.48, 0.32][i % 3] * (nor[i - (i % 3) + 1] < -0.5 ? 1.25 : 0.8)), 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, s));
  g.setIndex(idx);
  const mesh = new THREE.InstancedMesh(g, material, FANS.length), o = new THREE.Object3D(); mesh.name = 'interiors.fans'; mesh.userData.moving = true; mesh.frustumCulled = false;
  const update = (t) => { FANS.forEach(([x, z], i) => { o.position.set(R.x0 + x, SW + R.h - 0.45, R.z0 + z); o.rotation.y = t * (3.6 + i * 0.5) + i; o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); }); mesh.instanceMatrix.needsUpdate = true; };
  update(0); return { mesh, update, tris: idx.length / 3 * FANS.length };
}

// ---------- mirror tiles: no second rendering of the scene; the shader looks up the mirrored ray in a simple model of this room ----------
export function createMirror(THREE, R) {
  const M = MIRROR, nz = 13, ny = 4, pos = [], nor = [], uv = [], idx = [], x = R.x0 + R.w - 0.145, sz = (M.z1 - M.z0) / nz, sy = (M.y1 - M.y0) / ny;
  const h = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s) - 0.5; };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nz; i++) { const b = pos.length / 3, n = new THREE.Vector3(-1, h(i, j) * 0.035, h(j + 9, i) * 0.035).normalize(); for (const [a, c] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { pos.push(x, SW + M.y0 + (j + c) * sy, R.z0 + M.z0 + (i + a) * sz); nor.push(n.x, n.y, n.z); uv.push(a, c); } idx.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  const m = new THREE.ShaderMaterial({
    name: 'interiors.mirror', side: THREE.DoubleSide,
    uniforms: { lo: { value: new THREE.Vector3(R.x0, SW, R.z0) }, hi: { value: new THREE.Vector3(R.x0 + R.w, SW + R.h, R.z0 + R.back) }, globes: { value: GLOBES.map(([a, c]) => new THREE.Vector3(R.x0 + a, SW + GLOBE_Y, R.z0 + c)) } },
    vertexShader: 'varying vec3 vP; varying vec3 vN; varying vec2 vU; void main() { vP = position; vN = normal; vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 lo, hi; uniform vec3 globes[${GLOBES.length}]; varying vec3 vP; varying vec3 vN; varying vec2 vU;
      float h1(float a) { return fract(sin(a * 91.7) * 43758.5); }
      void main() {
        vec3 v = normalize(vP - cameraPosition), r = reflect(v, normalize(vN)); vec3 inv = 1.0 / (r + vec3(1e-5));
        vec3 a = (lo - vP) * inv, b = (hi - vP) * inv, f = max(a, b); float t = min(f.x, min(f.y, f.z)); vec3 q = vP + r * t, p = q - lo; vec3 c;
        if (t == f.y) { if (r.y > 0.0) c = vec3(0.50, 0.40, 0.25); else { vec2 k = floor(p.xz / 0.3); c = mix(vec3(0.05, 0.10, 0.07), vec3(0.27, 0.20, 0.11), mod(k.x + k.y, 2.0)); } }
        else {
          float s = t == f.x ? p.z : p.x; bool south = t == f.z && r.z > 0.0;
          vec3 wall = p.y > 1.25 ? vec3(0.48, 0.37, 0.21) : vec3(0.24, 0.24, 0.15);
          float win = south ? 0.0 : step(0.8, p.y) * step(p.y, 2.55) * step(0.06, abs(fract(s / 0.93) - 0.5) * -1.0 + 0.5);
          if (!south && p.y > 0.8 && p.y < 2.6) wall = vec3(0.04, 0.11, 0.08);
          vec3 night = vec3(0.012, 0.019, 0.022) + vec3(0.30, 0.17, 0.06) * smoothstep(0.75, 1.0, h1(floor(s * 2.3))) * smoothstep(1.9, 1.2, p.y);
          c = mix(wall, night, win);
          if (south) { float n = h1(floor(s / 0.375)); if (p.y > 2.0 && p.y < 2.9 && s < 4.8) c = mix(vec3(0.40, 0.29, 0.14), vec3(0.06, 0.13, 0.09), step(0.6, n)) * step(0.14, fract(s / 0.375)); else if (p.y > 1.3 && p.y < 2.0 && s < 4.3) c = vec3(0.24, 0.13, 0.06) * (0.6 + h1(floor(s / 0.13) + floor(p.y / 0.32) * 7.0)); }
        }
        // people and bench backs between here and there, as soft dark shapes
        for (int i = 0; i < 9; i++) { float e = float(i); vec3 o = lo + vec3(1.3 + mod(e * 2.37, 5.2), 1.12, e < 5.0 ? 0.75 : 3.5); float d = dot(o - vP, r); if (d < 0.5) continue; vec3 w = vP + r * d - o; float head = smoothstep(0.13, 0.10, length(w - vec3(0.0, 0.13, 0.0))), body = smoothstep(0.03, 0.0, length(vec2(w.x + w.z, max(0.0, w.y + 0.0)) ) - 0.2) * step(w.y, 0.0); vec3 coat = mix(vec3(0.05, 0.08, 0.09), vec3(0.16, 0.12, 0.08), h1(e)); c = mix(c, coat, max(body, 0.0)); c = mix(c, w.y > 0.17 ? vec3(0.02) : vec3(0.32, 0.18, 0.1), head); }
        for (int i = 0; i < ${GLOBES.length}; i++) { vec3 o = globes[i] - vP; float d = dot(o, r); if (d > 0.0) { float e = length(o - r * d); c += vec3(1.9, 1.35, 0.72) * smoothstep(0.135, 0.12, e) + vec3(0.5, 0.3, 0.12) * exp(-e * e * 22.0) * 0.5; } }
        vec2 u = min(vU, 1.0 - vU) * vec2(${sz.toFixed(3)}, ${sy.toFixed(3)}); float ed = min(u.x, u.y);
        c = c * vec3(0.76, 0.72, 0.60) + vec3(0.07, 0.07, 0.055) * smoothstep(0.016, 0.012, ed) * smoothstep(0.003, 0.006, ed); c *= smoothstep(0.0015, 0.004, ed);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.name = 'interiors.mirror'; return mesh;
}
