// Bare walls of the tram street that a walker passes at arm's length, dressed for walkers only (the shots keep them plain):
// the watch shop's workshop wall beside its show case, and the long sides of both tram gatehouses.
import { text, SW } from './place-tramstreet-kit.js';
import { COAT } from './place-coats.js';

const IRON = 0x2a3032, TILE = [0x2f5a4c, 0x35624f, 0x2a5246, 0x3a6853], FRAME = 0x5a4632;

function acUnit(K, x, y) {
  K.box(0x8f9690, x, y, 0.24, 0.72, 0.46, 0.4); K.ring(IRON, x - 0.1, y, 0.445, 0.17, 0.012); K.cyl(0x1a1f20, x - 0.1, y, 0.442, 0.16, 0.16, 0.006, { rx: Math.PI / 2, seg: 14, base: true });
  for (let k = 0; k < 5; k++) K.box(0x5c635e, x + 0.23, y - 0.14 + k * 0.07, 0.445, 0.16, 0.018, 0.01, { fine: 0 });
  for (const e of [-1, 1]) K.rod(IRON, [x + e * 0.28, y - 0.25, 0.42], [x + e * 0.28, y - 0.55, 0.02], 0.014); K.rod(0x6a6e68, [x + 0.3, y - 0.23, 0.1], [x + 0.32, y - 1.5, 0.04], 0.012);
}
const poster = (K, str, bg, fg, x, y, w, h, tilt = 0) => K.picture(K.cell(`bill${str}${bg}`, 96, 140, text(str, fg, bg, { vertical: true })), x, y, 0.018, w, h, { rz: tilt });

export function buildWalls(K) {
  // ---- workshop wall of the watch shop: x 20.6..25.8, front at z 51.65
  K.region('walls');
  K.at(23.2, SW, 51.66, 0, () => {
    for (let r = 0; r < 5; r++) for (let k = 0; k < 13; k++) K.box(TILE[Math.floor(K.rnd() * 4)], -2.4 + k * 0.4, 0.13 + r * 0.2, 0.012, 0.385, 0.185, 0.03, { m: 'gloss', fine: 0 });
    K.box(0x9a947e, 0, 1.1, 0.03, 5.24, 0.09, 0.09); K.box(0x6a675a, 0, 0.02, 0.05, 5.24, 0.12, 0.12);
    // window onto the bench: the watchmaker's lamp, drawers and clocks on the wall behind bars
    const wall = K.cell('workshop', 300, 200, (c, w, h) => {
      const g = c.createRadialGradient(150, 120, 10, 150, 120, 190); g.addColorStop(0, '#e8b46a'); g.addColorStop(0.5, '#8a5a30'); g.addColorStop(1, '#2c1a10'); c.fillStyle = g; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 9; i++) { const x = 28 + (i % 5) * 61 + (i > 4 ? 28 : 0), y = i > 4 ? 88 : 36, r = 19 - (i * 7) % 6; c.fillStyle = '#3a2214'; c.beginPath(); c.arc(x, y, r + 4, 0, 7); c.fill(); c.fillStyle = '#ead9b0'; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.strokeStyle = '#1a1210'; c.lineWidth = 2.5; for (const a of [i * 1.3, i * 2.9 + 1]) { c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.sin(a) * r * 0.75, y - Math.cos(a) * r * 0.75); c.stroke(); } }
      c.fillStyle = '#4a2c18'; c.fillRect(0, 150, w, 50); c.strokeStyle = '#22140c'; for (let i = 0; i < 8; i++) { c.strokeRect(6 + i * 37, 160, 32, 30); c.fillStyle = '#c9a050'; c.fillRect(19 + i * 37, 172, 6, 5); }
    });
    K.at(-1.15, 2.0, 0, 0, () => {
      K.picture(wall, 0, 0, 0.03, 1.9, 1.3, { glow: 0.95 }); // bench and figure stand proud of it, inside the frame
      K.ball(0x1a120c, -0.35, -0.3, 0.06, 0.2, 0.26, 0.03); K.ball(0x2a1a10, -0.33, 0.02, 0.065, 0.1, 0.12, 0.03); K.box(0x3a2414, 0, -0.55, 0.09, 1.9, 0.12, 0.12);
      K.rod(IRON, [0.3, -0.5, 0.09], [0.12, -0.02, 0.09], 0.01); K.cyl(0x2f6a4c, 0.05, -0.05, 0.1, 0.03, 0.1, 0.09, { seg: 10, base: true, rz: -0.4 }); K.ball(0xffe2a8, 0.02, -0.11, 0.1, 0.035, 0.03, 0.03, { m: 'glow', glow: 3 }); K.halo(0.02, -0.1, 0.22, 0.45, 0xffd090, 0.35, 0.5);
      for (const [x, w] of [[-0.98, 0.09], [0.98, 0.09], [0, 0.05]]) K.box(FRAME, x, 0, 0.12, w, 1.4, 0.12); for (const y of [-0.69, 0.69, 0.3]) K.box(FRAME, 0, y, 0.12, 2.05, y === 0.3 ? 0.04 : 0.09, 0.12);
      K.box(0x9a947e, 0, -0.79, 0.14, 2.25, 0.09, 0.26); K.cloth(0x3f6b58, (u, v) => [(u - 0.5) * 2.4, 1.0 - 0.24 * v, 0.02 + 0.62 * v], 12, 1, { stripe: 0xc4b896 });
      for (let k = 0; k < 9; k++) K.rod(IRON, [-0.88 + k * 0.22, -0.64, 0.2], [-0.88 + k * 0.22, 0.64, 0.2], 0.008, { seg: 4 }); K.rod(IRON, [-0.95, -0.2, 0.2], [0.95, -0.2, 0.2], 0.01); K.light(0, 0.1, 0.6, { i: 0.55, r: 3.2 });
    });
    // painted board, bills, letter boxes, cooler, pipes and a lamp on a bracket
    K.at(1.35, 2.35, 0.03, 0, () => { K.box(0x2a1a12, 0, 0, 0, 1.5, 1.7, 0.05); K.picture(K.cell('repair', 300, 340, (c, w, h) => { c.fillStyle = '#e4d6ae'; c.fillRect(0, 0, w, h); c.strokeStyle = '#8a2418'; c.lineWidth = 8; c.strokeRect(12, 12, w - 24, h - 24); c.fillStyle = '#8a2418'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '700 74px "WingKeeSign","Noto Sans CJK HK",sans-serif'; c.fillText('修理鐘錶', w / 2, 74, w - 50); c.strokeStyle = '#26303a'; c.lineWidth = 7; c.beginPath(); c.arc(w / 2, 188, 58, 0, 7); c.stroke(); for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6; c.beginPath(); c.moveTo(w / 2 + Math.sin(a) * 45, 188 - Math.cos(a) * 45); c.lineTo(w / 2 + Math.sin(a) * 53, 188 - Math.cos(a) * 53); c.stroke(); } c.beginPath(); c.moveTo(w / 2 - 26, 166); c.lineTo(w / 2, 188); c.lineTo(w / 2 + 38, 160); c.stroke(); c.fillStyle = '#26303a'; c.font = '700 30px Georgia,serif'; c.fillText('REPAIRS', w / 2, 278); c.font = 'italic 21px Georgia,serif'; c.fillText('while you wait', w / 2, 306); }), 0, 0, 0.03, 1.4, 1.6, { glow: 0.1 }); });
    K.rod(IRON, [1.35, 3.5, 0], [1.35, 3.62, 0.55], 0.016); K.bulb(1.35, 3.36, 0.55, { i: 1.1, r: 4.2, cord: 0.2 });
    poster(K, '酒家', '#d8c23a', '#1a1a18', 0.28, 1.62, 0.3, 0.44, 0.03); poster(K, '押店', '#d6cdb6', '#8a1c14', 0.33, 2.2, 0.32, 0.46, -0.04); poster(K, '麵家', '#8a1f18', '#f0dcb0', 2.36, 1.7, 0.32, 0.46, 0.05);
    acUnit(K, -1.5, 3.75); acUnit(K, 0.1, 4.0);
    for (const x of [2.5, -2.48]) { K.rod(0x55605a, [x, 0.05, 0.09], [x, 5.1, 0.09], 0.05, { seg: 8 }); for (let y = 0.7; y < 5; y += 1.4) K.box(IRON, x, y, 0.07, 0.16, 0.04, 0.1); }
    for (let k = 0; k < 3; k++) { K.box([0x3f5a4c, 0x7a3a2a, 0x4a5a6a][k], 2.05, 1.32 + k * 0.24, 0.07, 0.3, 0.2, 0.12, { m: 'gloss' }); K.box(0x0c0e0e, 2.05, 1.37 + k * 0.24, 0.132, 0.18, 0.018, 0.004, { fine: 0 }); }
    K.box(0x9a947e, 0, 4.55, 0.05, 5.24, 0.12, 0.14); for (let k = 0; k < 3; k++) K.rod(0x14181a, [-2.6, 4.72 + k * 0.07, 0.05], [2.6, 4.66 + k * 0.08, 0.05], 0.012, { seg: 4 });
  });
  // ---- the bare brick side of the house beside the neon frontage, x -8.5..3.5 at z 52: advertisements painted on it long ago
  // (a tea and a soap that never were), pipes, a fuse box, bills, two lamps on arms over the paintwork
  const BRICK = (c, w, h, m, r) => { // m: pixels per metre. Joints of the wall show through the paint, and here and there the brick itself
    const ch = 4 / 52 * m, cw = 4 / 17 * m; for (let y = 0, j = 0; y < h; y += ch, j++) for (let x = -(j % 2) * cw / 2; x < w; x += cw) { const q = r(); if (q < 0.13) { c.fillStyle = `rgba(${74 + 40 * r()},${40 + 18 * r()},${30 + 12 * r()},${0.45 + 0.5 * r()})`; c.fillRect(x, y, cw - 1, ch - 1); } else { c.fillStyle = q < 0.55 ? `rgba(20,14,8,${0.05 + 0.2 * r()})` : `rgba(255,240,210,${0.07 * r()})`; c.fillRect(x, y, cw - 1, ch - 1); } c.fillStyle = 'rgba(26,18,12,0.5)'; c.fillRect(x, y + ch - 1.2, cw, 1.2); c.fillRect(x + cw - 1.1, y, 1.1, ch); }
    for (let k = 0; k < 26; k++) { const x = r() * w, l = h * (0.25 + 0.75 * r()), g = c.createLinearGradient(0, 0, 0, l), a = 0.12 + 0.3 * r(); g.addColorStop(0, `rgba(16,12,8,${a})`); g.addColorStop(1, 'rgba(16,12,8,0)'); c.fillStyle = g; c.fillRect(x, 0, 2 + r() * 14, l); }
    const g = c.createLinearGradient(0, h * 0.6, 0, h); g.addColorStop(0, 'rgba(20,16,10,0)'); g.addColorStop(1, 'rgba(20,16,10,0.55)'); c.fillStyle = g; c.fillRect(0, 0, w, h); };
  const say = (c, s, x, y, px, col, max, fam = '"WingKeeSign","Noto Sans CJK HK",sans-serif') => { c.fillStyle = col; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `700 ${px}px ${fam}`; c.fillText(s, x, y, max); }, dice = (q) => () => (q = (q * 16807) % 2147483647) / 2147483647;
  const tea = K.cell('adTea', 480, 250, (c, w, h) => { c.fillStyle = '#23564a'; c.fillRect(0, 0, w, h); c.strokeStyle = '#d8c48a'; c.lineWidth = 6; c.strokeRect(9, 9, w - 18, h - 18); c.fillStyle = '#d6a83e'; c.beginPath(); c.arc(100, 122, 74, 0, 7); c.fill(); c.fillStyle = '#e9dcb4'; c.beginPath(); c.moveTo(50, 118); c.lineTo(150, 118); c.quadraticCurveTo(146, 172, 116, 176); c.lineTo(84, 176); c.quadraticCurveTo(54, 172, 50, 118); c.fill(); c.strokeStyle = '#e9dcb4'; c.lineWidth = 8; c.beginPath(); c.arc(154, 138, 15, -1.4, 1.6); c.stroke(); c.lineWidth = 4; for (const x of [82, 100, 118]) { c.beginPath(); c.moveTo(x, 106); c.bezierCurveTo(x - 12, 92, x + 12, 80, x, 64); c.stroke(); } say(c, '海景香茶', 322, 96, 74, '#eddcA8', 270); say(c, 'SEAVIEW TEA', 322, 168, 38, '#d6a83e', 270, 'Georgia,serif'); say(c, 'GOOD IN ALL WEATHERS', 322, 208, 17, '#eddca8', 260, 'Georgia,serif'); BRICK(c, w, h, 104, dice(91)); });
  const soap = K.cell('adSoap', 270, 210, (c, w, h) => { c.fillStyle = '#b9a67c'; c.fillRect(0, 0, w, h); c.fillStyle = '#7e2a1e'; c.fillRect(0, 0, w, 56); c.fillRect(0, h - 40, w, 40); say(c, '蓮香', w / 2, 30, 44, '#ecdcae', 200); c.fillStyle = '#c98a86'; for (let k = 0; k < 7; k++) { const a = -Math.PI + k * Math.PI / 6; c.beginPath(); c.ellipse(70 + Math.cos(a) * 24, 128 + Math.sin(a) * 26, 30, 11, a, 0, 7); c.fill(); } c.fillStyle = '#3f6a50'; c.beginPath(); c.ellipse(70, 140, 50, 9, 0, 0, 7); c.fill(); c.fillStyle = '#e6dcc0'; c.fillRect(140, 92, 104, 52); c.strokeStyle = '#7e2a1e'; c.lineWidth = 3; c.strokeRect(146, 98, 92, 40); say(c, 'LOTUS', 192, 118, 22, '#7e2a1e', 84, 'Georgia,serif'); say(c, 'LOTUS SOAP', w / 2, h - 19, 24, '#ecdcae', 230, 'Georgia,serif'); BRICK(c, w, h, 100, dice(37)); });
  K.region('sideW'); K.at(-2.5, SW, 52.0, 0, () => {
    K.picture(tea, 2.6, 2.25, 0.012, 4.6, 2.4); K.picture(soap, -3.1, 2.15, 0.012, 2.7, 2.1);
    K.box(0x5d5a50, 0, 0.2, 0.03, 12, 0.4, 0.08, { coat: COAT.plaster }); K.box(0x7a7464, 0, 3.62, 0.05, 12, 0.13, 0.16, { coat: COAT.plaster });
    for (const [x, i] of [[1.3, 1.1], [4.0, 1.1], [-3.1, 1.0]]) { K.rod(IRON, [x, 3.78, 0], [x, 3.98, 0.45], 0.014); K.rod(IRON, [x, 3.98, 0.45], [x, 3.86, 0.72], 0.014); K.bulb(x, 3.68, 0.74, { i, r: 4.6, cord: 0.12, halo: 0.6 }); }
    for (const [x, r, y1, col] of [[-0.55, 0.06, 7.4, 0x4a554f], [-0.32, 0.03, 5.2, 0x6a5a48], [-5.55, 0.05, 7.4, 0x55605a], [5.55, 0.055, 6.6, 0x5c5046]]) { K.rod(col, [x, 0.05, 0.1], [x, y1, 0.1], r, { seg: 8 }); for (let y = 0.6; y < y1; y += 1.5) { K.cyl(col, x, y, 0.1, r * 1.35, r * 1.35, 0.1, { seg: 8 }); K.box(IRON, x, y - 0.2, 0.06, r * 3.6, 0.035, 0.1); } }
    K.rod(0x55605a, [-0.55, 0.35, 0.1], [-0.42, 0.1, 0.22], 0.06, { seg: 8 }); K.rod(0x6a5a48, [-0.32, 3.45, 0.08], [-1.5, 3.45, 0.08], 0.022); K.box(0x59635d, -1.2, 1.55, 0.09, 0.42, 0.56, 0.16); K.box(0x3c4541, -1.2, 1.55, 0.174, 0.34, 0.46, 0.012); K.rod(0x55605a, [-1.2, 1.83, 0.07], [-1.2, 3.45, 0.07], 0.016); K.box(0xb03020, -1.2, 1.62, 0.183, 0.1, 0.1, 0.004, { fine: 0, rz: 0.785 });
    for (const x of [-4.95, 5.15]) { K.box(0x15181a, x, 0.75, 0.02, 0.42, 0.28, 0.04, { fine: 0 }); for (let k = 0; k < 5; k++) K.box(IRON, x, 0.65 + k * 0.05, 0.045, 0.4, 0.018, 0.02, { fine: 0, rx: 0.5 }); }
    poster(K, '酒家', '#d8c23a', '#1a1a18', -0.92, 2.4, 0.3, 0.44, 0.04); poster(K, '押店', '#d6cdb6', '#8a1c14', 0.0, 1.5, 0.34, 0.48, -0.05); poster(K, '麵家', '#8a1f18', '#f0dcb0', -5.2, 1.75, 0.34, 0.48, 0.05); poster(K, '押店', '#d6cdb6', '#8a1c14', 5.2, 1.7, 0.34, 0.48, 0.03);
    acUnit(K, -1.6, 4.25);
  });
  // ---- gatehouses: x -46..-36 and 76..86, long sides at z 56 and 66; place-lanes-ends.js has dark upper windows there
  const room = K.cell('office', 110, 130, (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#f2cf8c'); g.addColorStop(1, '#7a4c26'); c.fillStyle = g; c.fillRect(0, 0, w, h); c.fillStyle = '#5a3820'; c.fillRect(0, 96, w, 34); c.fillRect(66, 44, 34, 60); c.fillStyle = '#c8b48a'; c.fillRect(12, 30, 36, 28); c.fillStyle = 'rgba(240,226,190,0.55)'; for (let x = 0; x < 26; x += 6) c.fillRect(x, 0, 4, h); c.fillStyle = '#2a1c12'; c.fillRect(w / 2 - 2, 0, 4, h); c.fillRect(0, h * 0.34, w, 4); });
  for (const cx of [-41, 81]) for (const s of [-1, 1]) K.at(cx, 0, 61 + s * 5, s > 0 ? 0 : Math.PI, () => {
    K.region(cx < 0 ? 'gateW' : 'gateE'); const near = (cx < 0 ? 1 : -1) * s; // the street end of this wall
    for (const [u, lit] of [[near * 3.4, 0.9], [0, 0], [-near * 3.4, 0.5]]) { if (lit) K.picture(room, u, 5.6, 0.125, 1.1, 1.3, { glow: lit }); K.box(0x8a887c, u, 4.78, 0.12, 1.5, 0.1, 0.22); K.box(0x8a887c, u, 6.46, 0.14, 1.6, 0.12, 0.26); }
    K.box(0xa8a496, 0, 4.35, 0.08, 10, 0.16, 0.16); K.box(0xa8a496, 0, 7.75, 0.1, 10, 0.22, 0.22);
    for (const u of [-4.8, -1.7, 1.7, 4.8]) K.box(0x9a978a, u, 4, 0.08, 0.36, 8, 0.14);
    K.picture(K.cell('depot', 460, 200, (c, w, h) => { c.fillStyle = '#24443c'; c.fillRect(0, 0, w, h); c.strokeStyle = '#d8c89a'; c.lineWidth = 5; c.strokeRect(10, 10, w - 20, h - 20); c.fillStyle = '#efe2bc'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '700 92px "WingKeeSign","Noto Sans CJK HK",sans-serif'; c.fillText('電車', w / 2, 74); c.font = '700 40px Georgia,serif'; c.fillText('TRAM DEPOT', w / 2, 154); }), near * 3.25, 2.95, 0.05, 2.5, 1.1, { glow: 0.12 });
    K.rod(IRON, [near * 3.25, 3.85, 0], [near * 3.25, 3.98, 0.6], 0.018); K.bulb(near * 3.25, 3.72, 0.6, { i: 1.4, r: 4.5, cord: 0.2 });
    for (const u of [0.0, -near * 3.25]) { K.box(0x1a2426, u, 2.5, 0.04, 1.7, 1.0, 0.06); for (let k = 0; k < 8; k++) K.rod(IRON, [u - 0.77 + k * 0.22, 2.02, 0.1], [u - 0.77 + k * 0.22, 2.98, 0.1], 0.012, { seg: 4 }); K.box(0x8a887c, u, 1.95, 0.1, 1.9, 0.09, 0.2); }
    K.rod(0x55605a, [near * 4.45, 0.2, 0.12], [near * 4.45, 7.6, 0.12], 0.06, { seg: 8 });
  });
}
