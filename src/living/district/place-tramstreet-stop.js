// The tram stop on the day row side (shelter x 13..21, z 66.5..68.2), the kerb line beside it, and the small life of
// the shop frontage pavement (z 52..56) outside the tram shot's view (x -5..30).
import { WALKING } from './walking.js';
import { lyingDog } from './animals-walk.js';
import { SW, text } from './place-tramstreet-kit.js';
import { crate, stool, bowl, plant } from './place-tramstreet-market.js';

const GREEN = 0x2f5a48, IRON = 0x24292c, WOOD = 0x6a4a2e, CREAM = 0xd9ccb0;

// 電車: 車 is not in the sign font's subset, so it is drawn stroke by stroke (all its strokes are straight).
function tramChars(c, x, y, s, fg) {
  c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `700 ${s}px "WingKeeSign","Noto Sans CJK HK",sans-serif`; c.fillText('電', x, y);
  const cx = x + s * 1.05, w = s * 0.095, bar = (px, py, bw, bh) => c.fillRect(cx + px * s - bw * s / 2, y + py * s - bh * s / 2, bw * s, bh * s);
  bar(0, -0.33, 0.8, 0.09); bar(0, 0.0, 0.095, 0.9); bar(0, 0.27, 0.92, 0.09); for (const q of [-0.19, 0, 0.16]) bar(0, q, 0.64, 0.075); for (const e of [-1, 1]) bar(e * 0.29, -0.015, 0.085, 0.42);
  return w;
}
const STOPS = [['WEST POINT', '海景'], ['MARKET', '街'], ['WING KEE', '永記鐘錶'], ['THEATRE', '明樓'], ['EAST QUAY', '香海']];
function routeBoard(c, w, h) { // an invented line: five stops on a green rule, this one ringed
  c.fillStyle = '#e8dfc2'; c.fillRect(0, 0, w, h); c.fillStyle = '#23523f'; c.fillRect(0, 0, w, h * 0.2); tramChars(c, w * 0.12, h * 0.1, h * 0.13, '#f0e6c4');
  c.fillStyle = '#f0e6c4'; c.font = `700 ${h * 0.09}px Georgia,serif`; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText('TRAM  ROUTE 7', w * 0.36, h * 0.105);
  c.strokeStyle = '#23523f'; c.lineWidth = h * 0.03; c.beginPath(); c.moveTo(w * 0.09, h * 0.42); c.lineTo(w * 0.91, h * 0.42); c.stroke();
  STOPS.forEach(([en, zh], i) => {
    const x = w * (0.09 + i * 0.205); c.fillStyle = i === 2 ? '#a8432a' : '#23523f'; c.beginPath(); c.arc(x, h * 0.42, h * (i === 2 ? 0.055 : 0.035), 0, 7); c.fill(); c.fillStyle = '#e8dfc2'; c.beginPath(); c.arc(x, h * 0.42, h * 0.018, 0, 7); c.fill();
    c.fillStyle = '#26221c'; c.textAlign = 'center'; c.font = `700 ${h * 0.045}px Georgia,serif`; c.fillText(en, x, h * 0.54); c.font = `700 ${h * 0.06}px "WingKeeSign",sans-serif`; c.fillText(zh === '街' ? '大樓' : zh, x, h * 0.62);
  });
  c.fillStyle = 'rgba(38,34,28,0.75)'; for (let r = 0; r < 5; r++) for (let k = 0; k < 11; k++) c.fillRect(w * (0.07 + k * 0.08), h * (0.72 + r * 0.05), w * 0.05, h * 0.016); // timetable
}
const poster = (k) => (c, w, h) => { // invented posters: a tonic, a film, a ferry
  const [bg, a, b] = [['#d8b25a', '#7a2a1c', '#f4e8c4'], ['#243a4c', '#e09a50', '#f0e4c8'], ['#b8c8b4', '#2c5a58', '#c05a38']][k];
  c.fillStyle = bg; c.fillRect(0, 0, w, h); c.fillStyle = a;
  if (k === 0) { c.fillRect(w * 0.36, h * 0.34, w * 0.28, h * 0.4); c.fillRect(w * 0.44, h * 0.24, w * 0.12, h * 0.12); c.fillStyle = b; c.fillRect(w * 0.38, h * 0.46, w * 0.24, h * 0.14); }
  if (k === 1) { for (const e of [0.36, 0.64]) { c.beginPath(); c.arc(w * e, h * 0.42, w * 0.13, 0, 7); c.fill(); c.beginPath(); c.moveTo(w * (e - 0.24), h * 0.78); c.quadraticCurveTo(w * e, h * 0.42, w * (e + 0.24), h * 0.78); c.fill(); } }
  if (k === 2) { c.beginPath(); c.moveTo(w * 0.1, h * 0.55); c.lineTo(w * 0.9, h * 0.55); c.lineTo(w * 0.78, h * 0.68); c.lineTo(w * 0.2, h * 0.68); c.fill(); c.fillStyle = b; c.fillRect(w * 0.3, h * 0.42, w * 0.4, h * 0.12); c.fillRect(w * 0.46, h * 0.28, w * 0.08, h * 0.14); }
  c.fillStyle = b; c.font = `700 ${w * 0.2}px "WingKeeSign",sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(['大新藥行', '金樓', '海記'][k], w / 2, h * 0.13); c.fillStyle = a; c.font = `700 ${w * 0.09}px Georgia,serif`; c.fillText(['GOLDEN TONIC', 'MOON OVER THE BAY', 'HARBOUR FERRIES'][k], w / 2, h * 0.9);
};

export function buildStop(K) {
  K.region('stop');
  K.at(17, SW, 66.5, 0, () => { // shelter: kerb at local z 0, back panels at 1.7
    const W = 8, D = 1.7, hw = W / 2;
    for (const x of [-hw, -hw / 3, hw / 3, hw]) { K.cyl(GREEN, x, 1.3, D, 0.055, 0.07, 2.6, { seg: 10 }); K.cyl(GREEN, x, 0.12, D, 0.1, 0.13, 0.24, { seg: 10 }); K.cloth(GREEN, (u, v) => [x + (u - 0.5) * 0.03, 2.6 - 0.55 * v * (1 - u * 0), D - (1 - v) ** 2 * 0.7], 1, 5); K.collide(x, 1.3, D, 0.09, 1.3, 0.09); }
    for (const x of [-hw + 0.1, hw - 0.1]) { K.cyl(GREEN, x, 1.3, 0.35, 0.05, 0.065, 2.6, { seg: 10 }); K.collide(x, 1.3, 0.35, 0.08, 1.3, 0.08); }
    K.box(0x3c5a4e, 0, 2.66, D / 2 + 0.05, W + 0.7, 0.07, D + 0.75, { rx: -0.05 }); K.box(0x232b2a, 0, 2.6, D / 2 + 0.05, W + 0.5, 0.05, D + 0.5, { rx: -0.05 });
    for (let k = 0; k <= 16; k++) K.box(0x32493f, -hw - 0.3 + k * (W + 0.6) / 16, 2.72, D / 2 + 0.05, 0.05, 0.05, D + 0.75, { rx: -0.05 }); // roof ribs
    const fascia = K.cell('stopFascia', 1024, 72, (c, w, h) => { c.fillStyle = '#20483a'; c.fillRect(0, 0, w, h); for (const x of [0.2, 0.7]) { tramChars(c, w * x, h * 0.53, h * 0.66, '#f0e2b4'); c.fillStyle = '#f0e2b4'; c.font = `700 ${h * 0.5}px Georgia,serif`; c.textAlign = 'left'; c.fillText('TRAM STOP', w * x + h * 1.5, h * 0.55); } });
    K.box(0x1c2a26, 0, 2.6, -0.33, W + 0.7, 0.32, 0.05); K.picture(fascia, 0, 2.6, -0.36, W + 0.6, 0.27, { ry: Math.PI, glow: 0.55 }); K.picture(fascia, 0, 2.6, D + 0.46, W + 0.6, 0.27, { glow: 0.35 });
    // back wall: a timber dado, glazing, the route board in the middle bay, posters either side
    for (let b = 0; b < 3; b++) {
      const x = -hw + (b + 0.5) * W / 3, bw = W / 3 - 0.16;
      K.box(0x3a5a4c, x, 0.42, D, bw, 0.6, 0.05); for (let k = 1; k < 6; k++) K.box(0x274238, x - bw / 2 + k * bw / 6, 0.42, D - 0.03, 0.015, 0.58, 0.01, { fine: 0 });
      K.box(GREEN, x, 0.76, D, bw, 0.06, 0.08); K.box(GREEN, x, 2.16, D, bw, 0.06, 0.08); K.box(0x9fc0bc, x, 1.46, D, bw, 1.34, 0.012, { m: 'glass', fine: 0 }); K.collide(x, 1.0, D, bw / 2, 1.0, 0.06);
      if (b === 1) { const uv = K.cell('route', 768, 384, routeBoard); K.box(0x1c2422, x, 1.5, D - 0.01, 2.02, 1.06, 0.05); K.picture(uv, x, 1.5, D - 0.045, 1.94, 0.98, { ry: Math.PI, glow: 0.42 }); K.picture(uv, x, 1.5, D + 0.025, 1.94, 0.98, { glow: 0.2 }); }
      else for (const e of [0, 1]) { const k = b === 0 ? e : 2 - e, uv = K.cell(`poster${k}`, 192, 288, poster(k)); K.picture(uv, x - 0.55 + e * 1.1, 1.48, D - 0.02, 0.78, 1.16, { ry: Math.PI, glow: 0.22 }); K.picture(uv, x - 0.55 + e * 1.1, 1.48, D + 0.02, 0.78, 1.16, { glow: 0.1 }); }
    }
    for (const [x, w] of [[-2.55, 2.2], [2.55, 2.2]]) { for (let k = 0; k < 3; k++) K.box(WOOD, x, 0.45, D - 0.24 - k * 0.13, w, 0.035, 0.11); for (let k = 0; k < 2; k++) K.box(WOOD, x, 0.68 + k * 0.15, D - 0.1, w, 0.1, 0.03); for (const e of [-0.9, 0.9]) { K.rod(IRON, [x + e, 0, D - 0.5], [x + e, 0.44, D - 0.5], 0.02); K.rod(IRON, [x + e, 0, D - 0.12], [x + e, 0.85, D - 0.1], 0.02); } K.collide(x, 0.25, D - 0.34, w / 2, 0.25, 0.2); }
    for (const x of [-2.6, 0, 2.6]) K.bulb(x, 2.36, D / 2, { cord: 0.16, shade: 0x2c4a3e, color: 0xffca88, i: 1.15, halo: 0.7 });
    const L = (coat, pants, more) => ({ coat, pants, ...more });
    K.who('sit_read', -3.0, D - 0.36, Math.PI, L(0x56666c, 0x2c3236, { hat: 0x3a3630 })); K.who('sit', -2.0, D - 0.36, Math.PI + 0.2, L(0x8a6d74, 0x3a3436, { hair: 0xa09c94 }));
    K.who('sit_talk', 2.2, D - 0.36, Math.PI - 0.35, L(0x4d7470, 0x2a3034)); K.who('sit_talk', 2.95, D - 0.36, Math.PI + 0.4, L(0xb39a6a, 0x33343a));
    K.who('phone', 0.55, 0.55, Math.PI + 0.3, L(0x6a5b48, 0x2c2e32, { hat: 0x4a4438 })); K.who('stand', -0.7, 0.35, Math.PI + 0.9, L(0x7e8f98, 0x38404a)); K.who('stand', -1.15, 0.3, Math.PI + 0.8, L(0xb98a4a, 0x3a4450, { h: 0.68 }));
    K.who('umbrella', 5.0, 0.35, Math.PI - 0.5, L(0x5a5f78, 0x2e3238, { umbrella: 0x33505a })); K.who('umbrella', -5.1, 0.6, Math.PI + 0.7, L(0x75806a, 0x30343a, { umbrella: 0x8a7a52 }));
    // litter bin and a suitcase by the bench
    K.cyl(0x3d5148, 4.45, 0.42, D - 0.1, 0.22, 0.19, 0.84, { seg: 12 }); K.ring(0x223029, 4.45, 0.84, D - 0.1, 0.21, 0.02, { rx: Math.PI / 2 }); K.collide(4.45, 0.42, D - 0.1, 0.2, 0.42, 0.2);
    K.box(0x7a5230, -1.2, 0.2, D - 0.55, 0.52, 0.36, 0.18, { m: 'gloss' }); K.ring(0x3a2414, -1.2, 0.41, D - 0.55, 0.06, 0.012, { seg: 8 });
  });
  // stop pole at the head of the queue
  K.at(11.6, SW, 66.45, 0, () => {
    K.cyl(0xc9c2a8, 0, 1.5, 0, 0.04, 0.045, 3.0, { seg: 10 }); K.cyl(GREEN, 0, 0.3, 0, 0.055, 0.06, 0.6, { seg: 10 }); K.collide(0, 1.5, 0, 0.07, 1.5, 0.07);
    const uv = K.cell('stopDisc', 200, 260, (c, w, h) => { c.fillStyle = '#20483a'; c.fillRect(0, 0, w, h); c.strokeStyle = '#f0e2b4'; c.lineWidth = 7; c.strokeRect(10, 10, w - 20, h - 20); tramChars(c, w * 0.285, h * 0.36, h * 0.3, '#f0e2b4'); c.fillStyle = '#f0e2b4'; c.font = `700 ${h * 0.15}px Georgia,serif`; c.fillText('TRAM', w / 2, h * 0.68); c.font = `700 ${h * 0.12}px Georgia,serif`; c.fillText('STOP', w / 2, h * 0.84); });
    K.box(0x16211d, 0, 2.62, 0, 0.05, 0.82, 0.64); for (const e of [-1, 1]) K.picture(uv, e * 0.03, 2.62, 0, 0.58, 0.76, { ry: e * Math.PI / 2, glow: 0.7 }); K.halo(0, 2.62, 0, 0.7, 0x9fd0a8, 0.16, 0.8);
  });
  // kerb line east and west of the stop: a rickshaw and its puller, a handcart, bicycles, a letter box
  K.region('mid');
  K.at(43.5, SW, 67.35, Math.PI / 2 + 0.12, () => rickshaw(K));
  K.at(41.6, SW, 67.5, 0, () => { crate(K, 0, 0, 0.1); K.who('smoke', 0, -0.75, -0.6, { coat: 0x4c5a5e, pants: 0x3a3a38, hat: 0xb09a62 }); });
  K.at(29.2, SW, 66.9, 0, () => { K.cyl(0x2f5a48, 0, 0.65, 0, 0.24, 0.24, 1.3, { seg: 14 }); K.cyl(0x2f5a48, 0, 1.36, 0, 0.12, 0.28, 0.14, { seg: 14 }); K.cyl(0x1a2420, 0, 0.12, 0, 0.27, 0.28, 0.24, { seg: 14 }); K.box(0x0c1210, 0, 1.12, 0.23, 0.24, 0.04, 0.04, { fine: 0 }); K.box(0xd8cfae, 0, 0.88, 0.235, 0.2, 0.26, 0.02, { fine: 0 }); K.collide(0, 0.7, 0, 0.24, 0.7, 0.24); }); // letter box
  K.region('west');
  bicycle(K, 1.2, 66.95, 0.06, 0x2e4a44); bicycle(K, -1.0, 66.95, -0.05, 0x5a3a2a); K.at(-6.5, SW, 67.2, 0.05, () => handcart(K, true));
  bicycle(K, -21.5, 66.95, 0.04, 0x3a4a5a);
  K.region('east'); bicycle(K, 52, 66.95, 0.05, 0x3a4a5a); bicycle(K, 54.1, 66.95, -0.03, 0x4a5a3a); K.at(60, SW, 67.3, Math.PI + 0.05, () => handcart(K, false));
}

export function bicycle(K, x, z, a, col) { // upright roadster on its stand, wheels along x
  K.at(x, SW, z, a, () => {
    const R = 0.33, A = [-0.52, R, 0], B = [0.52, R, 0], S = [-0.18, 0.82, 0], H = [0.36, 0.84, 0], P = [-0.08, 0.3, 0];
    for (const c of [A, B]) { K.ring(0x14181a, ...c, R, 0.02, { seg: 18 }); for (let k = 0; k < 6; k++) { const t = k * Math.PI / 6; K.rod(0x8a9294, [c[0] + Math.cos(t) * R, c[1] + Math.sin(t) * R, 0], [c[0] - Math.cos(t) * R, c[1] - Math.sin(t) * R, 0], 0.003, { seg: 3 }); } }
    for (const [p, q] of [[S, P], [P, H], [S, H], [A, P], [A, S], [H, B]]) K.rod(col, p, q, 0.016);
    K.rod(0x9aa2a4, H, [0.33, 1.02, 0], 0.012); K.rod(0x9aa2a4, [0.3, 1.02, -0.26], [0.3, 1.02, 0.26], 0.012); for (const e of [-1, 1]) K.rod(0x1a1612, [0.3, 1.02, e * 0.2], [0.18, 1.0, e * 0.3], 0.017); K.rod(col, S, [-0.21, 0.94, 0], 0.013); K.ball(0x2a1c14, -0.23, 0.96, 0, 0.14, 0.04, 0.09);
    for (let k = 0; k < 3; k++) K.rod(IRON, [-0.86, 0.72, -0.1 + k * 0.1], [-0.3, 0.72, -0.1 + k * 0.1], 0.01, { seg: 3 }); K.rod(IRON, [-0.8, 0.72, 0], [-0.52, R, 0.06], 0.01, { seg: 3 }); crate(K, -0.58, 0.73, 0, 0.42, 0.24, 0.3, 0, 0x7a6240); K.rod(IRON, [-0.05, 0.28, 0], [-0.2, 0, 0.2], 0.012);
    K.collide(0, 0.45, 0, 0.85, 0.45, 0.2);
  });
}
function wheel(K, x, y, z, r, col) { K.ring(0x17191a, x, y, z, r, 0.03, { seg: 20 }); K.cyl(col, x, y, z, 0.07, 0.07, 0.14, { rx: Math.PI / 2, seg: 8 }); for (let k = 0; k < 8; k++) { const t = k * Math.PI / 4; K.rod(col, [x, y, z], [x + Math.cos(t) * r, y + Math.sin(t) * r, z], 0.012, { seg: 4 }); } }
function handcart(K, loaded) {
  for (const e of [-1, 1]) { wheel(K, 0, 0.36, e * 0.46, 0.36, 0x7a5a36); K.rod(WOOD, [-1.6, 0.56, e * 0.36], [0.95, 0.56, e * 0.36], 0.035); K.rod(WOOD, [-0.85, 0.52, e * 0.3], [-0.85, 0, e * 0.3], 0.025); }
  for (let k = 0; k < 7; k++) K.box(0x6a5034, -0.8 + k * 0.27, 0.6, 0, 0.24, 0.03, 0.78); K.rod(WOOD, [-1.6, 0.56, -0.36], [-1.6, 0.56, 0.36], 0.025); K.collide(0, 0.5, 0, 0.95, 0.5, 0.5);
  if (loaded) { for (let k = 0; k < 5; k++) crate(K, -0.5 + (k % 3) * 0.54, 0.62 + (k > 2 ? 0.29 : 0), 0, 0.52, 0.28, 0.6, K.jit(0.06)); K.rod(0xb8a884, [-0.7, 1.2, -0.3], [0.8, 1.2, 0.3], 0.01, { seg: 3 }); }
  else for (let k = 0; k < 4; k++) sack(K, -0.45 + (k % 2) * 0.75, 0.62 + (k > 1 ? 0.2 : 0), 0, K.jit(0.1), 0.95);
}
export function sack(K, x, y, z, a = 0, s = 1, col = 0xb0a07c) { K.at(x, y, z, a, () => { K.ball(col, 0, 0.12 * s, 0, 0.38 * s, 0.13 * s, 0.24 * s, { seg: 10 }); for (const e of [-1, 1]) K.ball(col, e * 0.36 * s, 0.12 * s, 0, 0.06 * s, 0.05 * s, 0.12 * s, { seg: 6 }); }); }
function rickshaw(K) { // facing +x, shafts resting on the ground
  for (const e of [-1, 1]) { wheel(K, 0, 0.46, e * 0.46, 0.46, 0x9a7a3c); K.rod(0x5a2a1e, [-0.3, 0.62, e * 0.34], [1.75, 0.1, e * 0.3], 0.022); K.rod(0x9a7a3c, [-0.32, 0.6, e * 0.36], [-0.36, 1.2, e * 0.36], 0.018); }
  K.rod(0x5a2a1e, [1.7, 0.11, -0.3], [1.7, 0.11, 0.3], 0.02); K.box(0x6e2c20, 0.02, 0.62, 0, 0.62, 0.22, 0.68, { m: 'gloss' }); K.box(0x3f5a50, 0.04, 0.77, 0, 0.56, 0.1, 0.62); K.box(0x3f5a50, -0.27, 1.02, 0, 0.1, 0.5, 0.62, { rz: 0.15 }); K.box(0x6e2c20, 0.55, 0.36, 0, 0.4, 0.05, 0.5);
  K.cloth(0x2b3f3a, (u, v) => { const t = -0.35 + v * 2.25; return [-0.12 - Math.cos(t) * 0.52, 1.18 + Math.sin(t) * 0.62, (u - 0.5) * 0.78]; }, 3, 8); // folding hood
  K.cyl(0xd8b46a, 0.32, 0.55, 0.42, 0.05, 0.06, 0.14, { glow: 0.8 }); K.light(0.4, 0.5, 0.5, { i: 0.25, r: 2.5 }); K.halo(0.32, 0.56, 0.44, 0.3, 0xffb868, 0.25); K.collide(0.1, 0.8, 0, 0.7, 0.8, 0.5); K.collide(1.2, 0.2, 0, 0.55, 0.2, 0.34);
}
function dog(K, x, z, a, col, lying) {
  if (WALKING) { K.apart(() => K.at(x, SW, z, a, () => { K.mesh(lyingDog(K.THREE, { coat: 'tan', asleep: false }), null, { coat: 0 }); K.light(0.2, 1.3, 0.5, { i: 0.35, r: 2.4 }); K.collide(0, 0.2, 0, 0.42, 0.2, 0.18); })); return; }
  K.at(x, SW, z, a, () => {
    if (lying) { K.ball(col, 0, 0.13, 0, 0.32, 0.13, 0.17, { seg: 10 }); K.ball(col, 0.34, 0.11, 0.1, 0.11, 0.08, 0.08); K.ball(col, 0.44, 0.08, 0.12, 0.07, 0.045, 0.045); K.ball(0x14100e, 0.505, 0.09, 0.125, 0.016); for (const e of [-1, 1]) K.ball(0x4a3422, 0.31, 0.17, 0.1 + e * 0.07, 0.035, 0.05, 0.02); K.rod(col, [0.12, 0.05, 0.18], [0.4, 0.04, 0.24], 0.032); K.rod(col, [-0.28, 0.08, 0.04], [-0.44, 0.04, 0.22], 0.025); }
    else { K.ball(col, 0, 0.36, 0, 0.27, 0.12, 0.11, { seg: 10 }); for (const e of [-1, 1]) for (const f of [-1, 1]) K.rod(col, [e * 0.17, 0.34, f * 0.06], [e * 0.18, 0, f * 0.06], 0.026); K.rod(col, [0.2, 0.4, 0], [0.33, 0.56, 0], 0.055); K.ball(col, 0.37, 0.6, 0, 0.09, 0.075, 0.07); K.ball(col, 0.46, 0.575, 0, 0.065, 0.04, 0.04); K.ball(0x14100e, 0.52, 0.585, 0, 0.015); for (const e of [-1, 1]) K.ball(0x4a3422, 0.33, 0.67, e * 0.05, 0.025, 0.05, 0.02); K.rod(col, [-0.25, 0.4, 0], [-0.42, 0.58, 0.03], 0.022); K.collide(0, 0.3, 0, 0.3, 0.3, 0.12); }
  });
}

export function buildFrontage(K) {
  const F = 52.0; // shop fronts, doors facing +z; frames here have +z towards the street
  K.region('frontE');
  K.at(49.5, SW, F, 0, () => { // rice shop: open sacks and bins under the awning, more stacked by the door
    const rice = [[0xe6e0cc, '米'], [0xd2b98a, '新'], [0xc7a27a, '香'], [0x8c5a3c, '南'], [0xd8d29c, '大']];
    rice.forEach(([col], k) => { const x = -1.9 + k * 0.72; K.cyl(0xa89468, x, 0.24, 0.62, 0.3, 0.27, 0.48, { seg: 12 }); K.ring(0xb8a478, x, 0.49, 0.62, 0.29, 0.035, { rx: Math.PI / 2 }); K.ball(col, x, 0.47, 0.62, 0.27, 0.12, 0.27, { seg: 10 }); K.picture(K.cell(`rice${k}`, 96, 64, text(['米', '新米', '香米', '南華', '大米'][k], '#2a1a12', '#e6d8ac', { border: false })), x, 0.72, 0.62, 0.22, 0.14, { rx: -0.2, glow: 0.12 }); K.rod(0x8a6a3c, [x, 0.5, 0.6], [x, 0.68, 0.61], 0.008, { seg: 3 }); });
    K.collide(-0.46, 0.3, 0.62, 1.75, 0.3, 0.3);
    for (let r = 0; r < 4; r++) for (let k = 0; k < 2 - (r > 2 ? 1 : 0); k++) sack(K, 2.25 + k * 0.72, r * 0.21, 0.5, K.jit(0.12), 1, 0xb8a884); K.collide(2.6, 0.45, 0.5, 0.75, 0.45, 0.28);
    K.box(0x6a5034, 3.75, 0.45, 0.45, 0.5, 0.9, 0.5); K.box(0x9aa2a4, 3.75, 0.95, 0.45, 0.4, 0.06, 0.4, { m: 'gloss' }); K.cyl(0xd8d2bc, 3.75, 1.2, 0.35, 0.16, 0.16, 0.05, { rx: Math.PI / 2, seg: 14 }); K.collide(3.75, 0.5, 0.45, 0.26, 0.5, 0.26); // scales
    K.bulb(-1.2, 2.45, 0.75, { cord: 0.5 }); K.bulb(1.1, 2.45, 0.75, { cord: 0.5 }); K.bulb(3.2, 2.45, 0.75, { cord: 0.5 });
    K.picture(K.cell('riceSign', 360, 96, text('永泰米舖', '#f2dca0', '#30382e')), 0, 2.85, 1.34, 2.2, 0.56, { glow: 0.5 }); K.box(0x1c1f1c, 0, 2.85, 1.3, 2.3, 0.64, 0.05);
    K.who('stand', 1.35, 0.75, 0.3, { coat: 0xc0b89c, pants: 0x33383c, hair: 0x8c8c84 }); K.who('talk', 0.6, 1.4, Math.PI + 0.6, { coat: 0x6c7c5c, pants: 0x3a3a3c });
    K.who('carry', 5.0, 1.6, Math.PI / 2, { coat: 0x7a7466, pants: 0x34383a }, { path: [[5.0, 1.75], [15, 1.75]] });
  });
  dog(K, 54.6, 52.95, 0.4, 0xa07c50, true); bicycle(K, 57.2, 55.25, 0.04, 0x2e4a44); K.at(61.3, SW, 55.25, 0.03, () => handcart(K, true));
  K.at(65.5, SW, F, 0, () => { // shoe mender in a doorway
    K.box(0x5a4430, -0.5, 0.2, 0.85, 0.5, 0.4, 0.34); for (let k = 0; k < 6; k++) K.ball(K.pick([0x2a1a12, 0x5a3420, 0x16181a]), -1.15 + (k % 3) * 0.2, 0.05, 0.7 + (k > 2 ? 0.28 : 0), 0.06, 0.05, 0.13, { seg: 7 }); stool(K, 0.15, 0.6, 0x6a4a30, 0.4); stool(K, 0.1, 1.55, 0x6a4a30, 0.4); K.collide(-0.6, 0.2, 0.85, 0.7, 0.2, 0.25);
    K.bulb(-0.1, 2.1, 0.7, { cord: 0.8 }); K.who('mend', 0.15, 0.6, 0.1, { coat: 0x5d6058, pants: 0x2e3234, hair: 0xb0aca0 }, { seat: 0.4 }); K.who('sit_talk', 0.1, 1.55, Math.PI, { coat: 0x6a7f92, pants: 0x2b2f36 }, { seat: 0.4 });
  });
  for (const x of [45.2, 58.8, 63.2, 70.5]) K.at(x, SW, F + 0.42, 0, () => { plant(K, -0.2, 0, 0.9); plant(K, 0.25, 0.05, 0.6); K.collide(0, 0.4, 0, 0.35, 0.4, 0.15); });
  K.region('frontW');
  K.at(WALKING ? -22.3 : -16, SW, F, 0, () => { // card game in a doorway (on foot place-shops.js has a picture house at -16)
    K.box(0x5a4430, 0, 0.5, 1.15, 0.8, 0.05, 0.8); for (const e of [-1, 1]) for (const f of [-1, 1]) K.rod(0x4a3626, [e * 0.35, 0, 1.15 + f * 0.35], [e * 0.35, 0.5, 1.15 + f * 0.35], 0.02); K.collide(0, 0.26, 1.15, 0.4, 0.26, 0.4);
    for (let k = 0; k < 11; k++) K.box(k % 4 ? 0xe6dfc8 : 0x7a3a2c, K.jit(0.28), 0.532, 1.15 + K.jit(0.28), 0.06, 0.004, 0.09, { ry: K.jit(1.5), fine: 0 }); K.cyl(0xb8a060, 0.3, 0.56, 0.85, 0.03, 0.03, 0.07); K.cyl(0x7a9a90, -0.3, 0.56, 1.45, 0.035, 0.025, 0.06, { m: 'gloss' });
    [[0, 0.42, 0, 0x5a6e74], [0, 1.88, Math.PI, 0x8a7550], [-0.78, 1.15, Math.PI / 2, 0x4c5c50], [0.78, 1.15, -Math.PI / 2, 0x84604c]].forEach(([x, z, a, coat], k) => { stool(K, x, z, 0x7a5a38, 0.38); K.who(k % 2 ? 'sit_talk' : 'play_board', x, z, a, { coat, pants: 0x2e3236, ...(k === 2 ? { hair: 0xb4b0a4 } : {}) }, { seat: 0.38, table: 0.53 }); });
    K.who('stand', 1.15, 0.6, -0.95, { coat: 0x6c7480, pants: 0x2e3034 }); K.bulb(0, 1.95, 1.0, { cord: 0.95, i: 1.2 });
  });
  if (!WALKING) dog(K, -13.6, 54.85, 2.6, 0x4a3a2c, false); /* on foot it lies under the picture house's canopy (place-shops.js) */ bicycle(K, -20.4, 55.25, 0.04, 0x5a3a2a); bicycle(K, -22.3, 55.25, -0.04, 0x33464f);
  if (!WALKING) K.at(-23, SW, F, 0, () => { for (let r = 0; r < 3; r++) for (let k = 0; k < 3 - (r === 2 ? 1 : 0); k++) crate(K, -0.6 + k * 0.6 + r * 0.05, r * 0.31, 0.5, 0.55, 0.3, 0.4, K.jit(0.08)); K.collide(0, 0.45, 0.5, 0.95, 0.45, 0.24); K.who('sweep', 1.9, 1.3, 0.8, { coat: 0x5c5a4c, pants: 0x33363a, hair: 0x9a968c }); });
  K.at(-29, SW, F, 0, () => { K.box(0x6a4a2c, 0, 0.36, 0.75, 1.1, 0.05, 0.5); for (const e of [-0.45, 0.45]) K.box(0x5a3e26, e, 0.18, 0.75, 0.05, 0.36, 0.44); K.cyl(0x8a5a3c, 0, 0.45, 0.75, 0.09, 0.07, 0.12, { m: 'gloss' }); for (const e of [-0.28, 0.28]) bowl(K, e, 0.385, 0.75); K.collide(0, 0.2, 0.75, 0.55, 0.2, 0.25); stool(K, -0.95, 0.8); stool(K, 0.95, 0.8); K.bulb(0, 2.2, 0.8, { cord: 0.6 }); K.who('sit_talk', -0.95, 0.8, Math.PI / 2 - 0.2, { coat: 0x7a8a7c, pants: 0x34363a, hair: 0xa8a49a }); K.who('sit_talk', 0.95, 0.8, -Math.PI / 2 + 0.2, { coat: 0x8a5c50, pants: 0x34363a }); });
  for (const x of WALKING ? [-8.2, -26, -33] : [-8.2, -11.5, -26, -33]) K.at(x, SW, F + 0.42, 0, () => { plant(K, -0.2, 0, 0.8); plant(K, 0.25, 0.05, 0.6); K.collide(0, 0.4, 0, 0.35, 0.4, 0.15); });
}
