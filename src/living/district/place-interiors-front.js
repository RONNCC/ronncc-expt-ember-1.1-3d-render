// The tea house seen from the street: tiled plinth, green steel windows, open double door, sign boards, neon, roof.
import { text } from './place-tramstreet-kit.js';

const FRAME = 0x2f6256, PLINTH = [0x2d5a4e, 0x336556, 0x2a5248, 0x3a6c5d], CREAM = 0xc9bc9c, STEEL = 0x8f989a, DARK = 0x1c2422;
const FONT = '"WingKeeSign","Noto Sans CJK HK","Noto Sans CJK TC","PingFang TC",sans-serif';
const SILL = 0.78, HEAD = 2.6;

const neon = (chars, col, core, vertical) => (c, w, h) => { // glass tubes on a dark board
  c.fillStyle = '#0d1716'; c.fillRect(0, 0, w, h); c.lineJoin = 'round'; c.textAlign = 'center'; c.textBaseline = 'middle';
  const n = chars.length, px = vertical ? Math.min(w * 0.74, (h - 24) / n * 0.86) : Math.min(h * 0.7, w / n * 0.8); c.font = `700 ${px}px ${FONT}`;
  for (const [lw, style, a] of [[px * 0.2, col, 0.16], [px * 0.12, col, 0.3], [px * 0.055, col, 1], [px * 0.02, core, 1]]) {
    c.globalAlpha = a; c.lineWidth = lw; c.strokeStyle = style; c.strokeRect(9, 9, w - 18, h - 18);
    [...chars].forEach((ch, i) => { const x = vertical ? w / 2 : w * (i + 0.5) / n, y = vertical ? 14 + (h - 28) * (i + 0.53) / n : h * 0.53; if (ch === '*') { c.beginPath(); for (let k = 0; k < 11; k++) { const r = k % 2 ? 0.17 : 0.4, t = -Math.PI / 2 + k * Math.PI / 5; c.lineTo(x + Math.cos(t) * r * px, y + Math.sin(t) * r * px); } c.stroke(); } else c.strokeText(ch, x, y); });
  }
  c.globalAlpha = 1;
};

export function buildFront(K, S, R) {
  const { w: W, d: D, h: H, door: [D0, D1], back: B } = R;
  // ---- walls: north, west (glass from the door to the kitchen wall), solid east and south
  const plinth = (o, u, n, len) => S.add(o, u, [0, SILL, 0], n, Math.round(len / 0.13), 6, (i, j) => (j === 5 ? 0x1f3f37 : PLINTH[(i * 7 + j * 3 + i * j) % 4]), { rough: 0.32, bounce: 0.03 });
  K.box(CREAM, W / 2, SILL / 2, 0.06, W, SILL, 0.1); plinth([-0.015, 0, -0.015], [W + 0.03, 0, 0], [0, 0, -1], W);
  K.box(CREAM, 0.06, SILL / 2, D0 / 2, 0.1, SILL, D0); plinth([-0.015, 0, -0.015], [0, 0, D0], [-1, 0, 0], D0);
  K.box(CREAM, 0.06, SILL / 2, (D1 + B) / 2, 0.1, SILL, B - D1); plinth([-0.015, 0, D1], [0, 0, B - D1], [-1, 0, 0], B - D1);
  K.box(CREAM, 0.06, H / 2, (B + D) / 2, 0.12, H, D - B); K.box(CREAM, W - 0.06, H / 2, D / 2, 0.12, H, D); K.box(0x8f866e, W / 2, H / 2, D - 0.05, W, H, 0.1);
  K.box(CREAM, 0.06, (H + 2.8) / 2, B, 0.12, H, 0.02);
  for (const x of [0.05, W - 0.05]) K.box(0x5c5546, x, 1.42, D + 0.2, 0.1, 2.8, 0.4); // closes the gap to the row behind
  K.box(0x4c4f4a, W / 2, R.road / 2, (B - 0.2) / 2, W + 0.06, -R.road + 0.02, B - 0.2 + 0.06, { fine: 0 }); // base, down to the road
  plinth([W + 0.015, 0, -0.015], [0, 0, D], [1, 0, 0], D); K.box(FRAME, W + 0.02, SILL + 0.03, D / 2, 0.06, 0.05, D); K.rod(0x55605c, [W + 0.09, R.road, D - 0.5], [W + 0.09, H + 0.05, D - 0.5], 0.045, { seg: 8 });
  K.picture(K.cell('ih-wall', 400, 230, (c, w, h) => { c.fillStyle = '#c4b590'; c.fillRect(0, 0, w, h); c.strokeStyle = '#2d6354'; c.lineWidth = 7; c.strokeRect(10, 10, w - 20, h - 20); c.fillStyle = '#2d6354'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `700 92px ${FONT}`; [...'香滑奶茶'].forEach((ch, i) => c.fillText(ch, 62 + i * 92, 92)); c.fillStyle = '#8a3a24'; c.font = '700 40px Georgia,serif'; c.fillText('HOT MILK TEA', w / 2, 180); }), W + 0.008, 1.85, 2.6, 3.0, 1.72, { ry: Math.PI / 2 });
  for (const z of [1.6, 3.6]) { K.rod(DARK, [W, 2.85, z], [W + 0.5, 2.95, z], 0.012); K.cyl(0x2f5c50, W + 0.52, 2.9, z, 0.03, 0.1, 0.09, { base: true }); K.light(W + 0.6, 2.7, z, { i: 0.5, r: 4 }); }
  const run = (at, len, panes, skip) => { // windows: sill, posts, transom, head
    for (const [y, h, t] of [[SILL + 0.03, 0.06, 0.2], [2.08, 0.05, 0.07], [HEAD, 0.08, 0.12]]) K.at(...at, () => { if (skip) for (const [a, b] of skip) K.box(FRAME, (a + b) / 2, y, 0, b - a, h, t); else K.box(FRAME, len / 2, y, 0, len, h, t); });
    K.at(...at, () => { for (const x of panes) K.box(FRAME, x, (SILL + HEAD) / 2, 0, 0.055, HEAD - SILL, 0.08, { fine: 0 }); });
  };
  const nx = Array.from({ length: 10 }, (_, i) => i * W / 9); run([0, 0, 0.07, 0], W, nx);
  const wz = [0.03, 0.75, D0 - 0.04, D1 + 0.04, D1 + 0.04 + (B - D1) / 4, D1 + 0.04 + (B - D1) / 2, D1 + 0.04 + (B - D1) * 0.75, B - 0.02];
  run([0.07, 0, 0, -Math.PI / 2], B, wz, [[0, D0], [D1, B]]);
  const glass = 0x9ac2b8;
  K.box(glass, W / 2, (SILL + HEAD) / 2, 0.07, W, HEAD - SILL, 0.012, { m: 'glass', fine: 0 });
  K.box(glass, 0.07, (SILL + HEAD) / 2, D0 / 2, 0.012, HEAD - SILL, D0, { m: 'glass', fine: 0 }); K.box(glass, 0.07, (SILL + HEAD) / 2, (D1 + B) / 2, 0.012, HEAD - SILL, B - D1, { m: 'glass', fine: 0 });
  // ---- lintel, roof slab, fascia boards
  K.box(CREAM, W / 2, (HEAD + H) / 2 + 0.03, 0.07, W, H - HEAD, 0.14); K.box(CREAM, 0.07, (HEAD + H) / 2 + 0.03, D / 2, 0.14, H - HEAD, D);
  K.box(0x4a4f4c, W / 2, H + 0.115, D / 2 - 0.1, W + 0.5, 0.18, D + 0.18); // roof
  K.box(0x24443c, W / 2 - 0.1, H + 0.62, -0.1, W + 0.3, 0.9, 0.1); K.box(0x24443c, -0.2, H + 0.62, B / 2 + 0.15, 0.1, 0.9, B + 0.4);
  for (const y of [H + 0.2, H + 1.06]) { K.box(0xb79a5a, W / 2 - 0.1, y, -0.13, W + 0.36, 0.045, 0.14); K.box(0xb79a5a, -0.23, y, B / 2 + 0.15, 0.14, 0.045, B + 0.46); }
  const board = K.cell('ih-board', 900, 150, (c, w, h) => { c.fillStyle = '#1d4a3f'; c.fillRect(0, 0, w, h); c.fillStyle = '#f0ddaa'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `700 112px ${FONT}`; [...'銀星冰室'].forEach((ch, i) => c.fillText(ch, 78 + i * 122, h * 0.53)); c.textAlign = 'left'; c.font = '700 45px Georgia,serif'; c.fillText('SILVER STAR', 545, h * 0.34); c.font = '700 33px Georgia,"WingKeeSign","Noto Sans CJK HK",serif'; c.fillText('CAFE · 茶 · 咖啡', 547, h * 0.72); });
  K.picture(board, -0.258, H + 0.63, 3.1, 4.6, 0.767, { ry: -Math.PI / 2, glow: 0.62 }); K.picture(board, 3.6, H + 0.63, -0.158, 4.6, 0.767, { ry: Math.PI, glow: 0.62 });
  for (const e of [-1.5, 0, 1.5]) { // goose-neck lamps over the boards
    K.rod(DARK, [-0.2, H + 1.05, 3.1 + e], [-0.62, H + 1.3, 3.1 + e], 0.012); K.cyl(0x2f5c50, -0.64, H + 1.27, 3.1 + e, 0.03, 0.1, 0.09, { base: true }); K.light(-0.75, H + 1.1, 3.1 + e, { i: 0.35, r: 3 });
    K.rod(DARK, [3.6 + e, H + 1.05, -0.1], [3.6 + e, H + 1.3, -0.52], 0.012); K.cyl(0x2f5c50, 3.6 + e, H + 1.27, -0.54, 0.03, 0.1, 0.09, { base: true }); K.light(3.6 + e, H + 1.1, -0.65, { i: 0.35, r: 3 });
  }
  // ---- neon blade on the corner, facing up and down the street
  const blade = K.cell('ih-neon', 128, 384, neon('*冰室', '#38e0c0', '#eafff8', true)); K.box(DARK, 0.35, 4.35, -0.62, 0.14, 2.5, 0.86);
  for (const e of [-1, 1]) { K.picture(blade, 0.35 + e * 0.075, 4.35, -0.62, 0.8, 2.4, { ry: e * Math.PI / 2, glow: 1.9 }); K.light(0.35 + e * 0.9, 4.0, -0.7, { color: 0x58e8cc, i: 0.75, r: 5 }); K.halo(0.35 + e * 0.2, 4.35, -0.62, 1.5, 0x38d8b8, 0.13, 1.6); }
  for (const y of [3.35, 5.3]) K.rod(DARK, [0.35, y, -0.2], [0.35, y, 0.2], 0.03);
  // ---- striped canvas over the west windows, with room for the door's height
  K.cloth(0x3f7a68, (u, v) => [-0.03 - v * 0.95, 2.86 - v * 0.36 - Math.sin(v * Math.PI) * 0.03, 0.1 + u * (B - 0.1)], 22, 3, { stripe: 0xd2c7a6, glow: 0.05 });
  K.cloth(0x3f7a68, (u, v) => [-0.98, 2.5 - v * (0.13 + 0.04 * Math.sin(u * 22 * Math.PI) ** 2), 0.1 + u * (B - 0.1)], 22, 1, { stripe: 0xd2c7a6, glow: 0.05 });
  for (const z of [0.12, D0 - 0.05, D1 + 0.05, B - 0.05]) K.rod(STEEL, [-0.02, 2.3, z], [-0.95, 2.5, z], 0.012);
  // ---- open double door: glazed leaves folded back into the room, brass bars, step
  K.box(0x6f7470, -0.16, R.road + 0.04, (D0 + D1) / 2, 0.36, 0.08, D1 - D0 + 0.3); K.box(0xb79a5a, 0.03, 0.032, (D0 + D1) / 2, 0.12, 0.008, D1 - D0, { fine: 0, m: 'gloss' });
  for (const [z, e] of [[D0 - 0.03, 1], [D1 + 0.03, -1]]) K.at(0.12, 0.03, z, e * 0.06, () => {
    K.box(FRAME, 0.36, 0.2, 0, 0.72, 0.4, 0.04); K.box(FRAME, 0.36, 2.0, 0, 0.72, 0.1, 0.04); for (const x of [0.03, 0.69]) K.box(FRAME, x, 1.02, 0, 0.07, 2.04, 0.04, { fine: 0 }); K.box(FRAME, 0.36, 1.18, 0, 0.66, 0.05, 0.03);
    K.box(glass, 0.36, 1.2, 0, 0.62, 1.55, 0.01, { m: 'glass', fine: 0 }); K.rod(0xc9a04a, [0.12, 1.05, e * 0.05], [0.6, 1.05, e * 0.05], 0.014, { m: 'gloss' });
  });
  K.picture(K.cell('ih-push', 120, 60, text('歡迎', '#f4e2a8', '#8a3a24', { border: false })), 0.09, 2.34, (D0 + D1) / 2, 0.62, 0.3, { ry: -Math.PI / 2, glow: 0.35 });
  K.box(FRAME, 0.11, 2.34, (D0 + D1) / 2, 0.02, 0.36, D1 - D0); K.box(FRAME, 0.07, 2.12, (D0 + D1) / 2, 0.1, 0.07, D1 - D0);
  // ---- paper strips pasted inside the glass, read from the street
  const strip = (s, fg, bg) => K.cell(`ih-s${s}`, 60, 40 + s.length * 46, text(s, fg, bg, { vertical: true, border: false }));
  [['奶茶', '#8a2a1c', '#e9dcb4'], ['咖啡', '#2a3a34', '#d9c48c'], ['蛋撻', '#8a2a1c', '#e9dcb4'], ['菠蘿包', '#f2e4bc', '#33685a'], ['紅豆冰', '#8a2a1c', '#e9dcb4'], ['多士', '#2a3a34', '#d9c48c']].forEach(([s, fg, bg], i) => {
    const h = 0.12 + s.length * 0.135, x = 1.35 + i * 1.24; K.picture(strip(s, fg, bg), x, 2.52 - h / 2, 0.056, 0.17, h, { ry: Math.PI, glow: 0.42 });
    if (i < 3) K.picture(strip(s, fg, bg), 0.056, 2.52 - h / 2, 3.35 + i * 0.86, 0.17, h, { ry: -Math.PI / 2, glow: 0.42 });
  });
  // ---- street furniture by the door: menu board, plant pots, bicycle-high stack of drink crates; people
  K.at(-0.42, R.road, 0.78, -Math.PI / 2 + 0.12, () => { for (const e of [-1, 1]) { K.box(0x5a3a22, e * 0.3, 0.55, 0, 0.05, 1.1, 0.05, { rx: -0.1 }); } K.box(0x20302b, 0, 0.62, 0.0, 0.58, 0.88, 0.03, { rx: -0.1 });
    K.picture(K.cell('ih-aboard', 180, 260, (c, w, h) => { c.fillStyle = '#1b2a26'; c.fillRect(0, 0, w, h); c.fillStyle = '#f2ead2'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `700 40px ${FONT}`; c.fillText('常餐', w / 2, 32); c.font = `700 27px ${FONT}`; ['火腿通粉', '煎蛋多士', '奶茶咖啡'].forEach((s, i) => c.fillText(s, w / 2, 86 + i * 42)); c.fillStyle = '#f0c060'; c.font = `700 38px ${FONT}`; c.fillText('一元二角', w / 2, 226); }), 0, 0.62, 0.022, 0.52, 0.8, { rx: -0.1, glow: 0.12 }); });
  K.light(-0.55, 2.35, 2.25, { i: 1.5, r: 6 }); K.light(-0.5, 2.1, 4.8, { i: 1.1, r: 5.5 }); for (const x of [1.4, 4.2, 7]) K.light(x, 1.9, -0.6, { i: 1.1, r: 5.5 }); // what falls out through the glass K.ball(0xffe6b8, -0.5, 2.3, 2.25, 0.07, 0.07, 0.07, { m: 'glow', glow: 2.2, seg: 8 }); K.rod(DARK, [-0.5, 2.36, 2.25], [-0.5, 2.66, 2.25], 0.008); K.halo(-0.5, 2.3, 2.25, 0.8);
  K.who('smoke', -0.5, 3.75, -Math.PI / 2 - 0.3, { coat: 0x5d6a62, pants: 0x2a3036, sex: 'm', hair: 0x15120f });
  K.who('talk', 5.3, -1.1, 1.9, { coat: 0x7a5a63, pants: 0x2f3338, sex: 'f' }); K.who('stand', 6.15, -1.35, -1.35, { coat: 0x3d5566, pants: 0x2a3036, sex: 'm' });
}
