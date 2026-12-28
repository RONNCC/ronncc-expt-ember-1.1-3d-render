// What makes the shops of facades.js rooms one could walk into, on foot only: things on the walls, dirt, round chairs, a mirror
// that shows the shop turned round. Same wall coordinates and baked light (`sh`) as the kit; pictures from facade-signs.js (fk.lit).
import { LIT } from './facade-signs.js';

export function roomLife({ W, M, S, Q, r, between }) {
  const { C, quad, box, tube, lathe, sheet } = W, uv = (rect) => S.uvs(rect);
  const dim = (sh, k, tint = [1, 1, 1]) => (u, y, d, a, m, e) => sh(u, y, d, a, m, e).map((v, i) => v * k * tint[i]);
  // a quad on a side wall (s -1 left, 1 right) or on the back wall (s 0), middle (a, y), facing the room; a is d on a side wall, u on the back
  function on(s, at, a, y, w, h, off, mat, col, o) {
    const p = (t, v) => (s ? [at - s * off, v, a + s * t] : [a + t, v, at + off]); // left wall: d falls to the viewer's right
    quad(mat, p(-w / 2, y - h / 2), p(w / 2, y - h / 2), p(w / 2, y + h / 2), p(-w / 2, y + h / 2), col, o);
  }
  function framed(s, at, a, y, w, h, rect, sh, frame = [0.05, 0.025, 0.014], tone = 0.85) {
    const t = 0.024, b = (da, dy, ww, hh) => (s ? box(M.room, at - s * 0.014, y + dy, a + da, 0.028, hh, ww, frame, { sh, back: true }) : box(M.room, a + da, y + dy, at + 0.014, ww, hh, 0.028, frame, { sh, back: true }));
    if (frame) { b(0, h / 2, w + t, t); b(0, -h / 2, w + t, t); b(-w / 2, 0, t, h); b(w / 2, 0, t, h); }
    on(s, at, a, y, w, h, 0.012, M.lit, [tone, tone, tone], { sh, uv: uv(rect), div: [2, 2] });
  }
  // dirt that has run and risen on the walls, dark corners, a worn line at the height of hands and chair backs
  function grime(u0, u1, F, H, d1, walls = 3) {
    const st = (s, at, a, w, top, l, k) => { const q = Math.floor(r() * 4) / 4; on(s, at, a, top - l / 2, w, l, 0.01, M.stain, [0.012, 0.009, 0.005], { uv: [[q, 0], [q + 0.25, 0], [q + 0.25, 1], [q, 1]] }); };
    for (let k = 0; k < 5; k++) st(0, d1, between(u0 + 0.4, u1 - 0.4), between(0.5, 1.2), H - 0.01, between(0.5, 1.3));
    if (walls > 1) for (const s of [-1, 1]) for (let k = 0; k < 4; k++) st(s, s < 0 ? u0 : u1, d1 * (0.12 + 0.24 * k), between(0.4, 0.8), H - 0.01, between(0.5, 1.4));
  }
  // a rounded cushion (superellipsoid) of half sizes a, b, c, tilted by rx
  function cushion(u, y, d, a, b, c, rx, col, sh, n = 12) {
    const f = (v, p) => Math.sign(v) * Math.abs(v) ** p, cx = Math.cos(rx), sx = Math.sin(rx);
    sheet(M.room, n, 6, (s, t) => { const g = s * 6.2832, e = (t - 0.5) * 3.1416 * 0.999, w = f(Math.cos(e), 0.42), x = a * w * f(Math.sin(g), 0.5), z = c * w * f(Math.cos(g), 0.5), v = b * f(Math.sin(e), 0.42); return [u + x, y + v * cx - z * sx, d + v * sx + z * cx]; }, col, { sh });
  }
  function barberChair(x, d, F, sh, red) {
    const chrome = [0.5, 0.52, 0.5], hide = dim(sh, 1), seam = red.map((v) => v * 0.35);
    lathe(M.room, x, F, d, [[0.27, 0], [0.275, 0.025], [0.2, 0.05], [0.075, 0.075], [0.06, 0.12], [0.06, 0.32], [0.1, 0.36]], 18, chrome, sh);
    box(M.room, x, F + 0.39, d, 0.46, 0.05, 0.46, chrome.map((v) => v * 0.6), { sh, ch: 0.015, back: true });
    cushion(x, F + 0.49, d, 0.27, 0.085, 0.27, 0, red, hide, 14); cushion(x, F + 0.9, d + 0.29, 0.255, 0.33, 0.075, 0.2, red, hide, 16); cushion(x, F + 1.31, d + 0.4, 0.15, 0.085, 0.055, 0.2, red, hide, 12);
    tube(M.room, [[x, F + 1.12, d + 0.36], [x, F + 1.28, d + 0.4]], 0.018, 6, chrome, sh); for (const v of [-0.13, 0, 0.13]) tube(M.room, [[x + v, F + 0.68, d + 0.31], [x + v, F + 1.1, d + 0.415]], 0.005, 3, seam, sh); // seams on the back that the street sees
    for (const s of [-1, 1]) { cushion(x + s * 0.325, F + 0.74, d + 0.02, 0.042, 0.035, 0.22, 0, red.map((v) => v * 0.8), hide, 10); tube(M.room, [[x + s * 0.27, F + 0.42, d + 0.1], [x + s * 0.325, F + 0.5, d + 0.13], [x + s * 0.325, F + 0.7, d + 0.15]], 0.016, 6, chrome, sh); tube(M.room, [[x + s * 0.325, F + 0.7, d - 0.15], [x + s * 0.33, F + 0.52, d - 0.2], [x + s * 0.27, F + 0.42, d - 0.14]], 0.016, 6, chrome, sh); }
    tube(M.room, [[x - 0.17, F + 0.2, d - 0.42], [x + 0.17, F + 0.2, d - 0.42]], 0.02, 6, chrome, sh); for (const s of [-1, 1]) tube(M.room, [[x + s * 0.14, F + 0.2, d - 0.42], [x + s * 0.16, F + 0.38, d - 0.22]], 0.012, 5, chrome, sh);
    tube(M.room, [[x + 0.07, F + 0.22, d + 0.02], [x + 0.32, F + 0.3, d + 0.16]], 0.011, 5, chrome, sh); lathe(M.room, x + 0.33, F + 0.29, d + 0.165, [[0.001, 0], [0.022, 0.01], [0.022, 0.035], [0.001, 0.045]], 8, [0.03, 0.02, 0.02], sh);
  }
  // mirrors over a marble shelf, chairs, basin, towels, and what hangs on a barber's walls
  function barber(u, w, u0, u1, F, H, d1, sh) {
    Q.tiledFront(u0, u1, F, 1.02, d1 + 0.02, sh); const wood = [0.09, 0.035, 0.018];
    for (const k of [-1, 1]) { const x = u + k * w * 0.24, z = d1 + 0.05, W2 = 0.44, y0 = 1.2, y1 = 2.08, bar = (cu, cy, a, b, g) => box(M.room, cu, cy, d1 + 0.045, a, b, 0.06, wood.map((v) => v * g), { sh, ch: 0.014 });
      bar(x, y1 + 0.03, 2 * W2 + 0.12, 0.08, 1.3); bar(x, y0 - 0.03, 2 * W2 + 0.12, 0.07, 0.8); bar(x - W2 - 0.03, (y0 + y1) / 2, 0.065, y1 - y0, 0.9); bar(x + W2 + 0.03, (y0 + y1) / 2, 0.065, y1 - y0, 1.15); bar(x, y1 + 0.09, 0.5, 0.05, 1.1);
      const U = uv(LIT.mirror), flip = k < 0 ? U : [U[1], U[0], U[3], U[2]]; quad(M.lit, [x - W2, y0, z + 0.012], [x + W2, y0, z + 0.012], [x + W2, y1, z + 0.012], [x - W2, y1, z + 0.012], [0.62, 0.64, 0.6], { uv: flip });
      const m = [0.58, 0.56, 0.5]; box(M.room, x, 1.09, d1 + 0.17, 1.06, 0.035, 0.3, m, { sh, ch: 0.01 }); lathe(M.room, x + 0.02, 1.0, d1 + 0.18, [[0.03, -0.1], [0.12, -0.05], [0.18, 0.07], [0.19, 0.115], [0.17, 0.118], [0.14, 0.1], [0.001, 0.05]], 14, [0.7, 0.68, 0.6], sh);
      // bottles, a tumbler of combs, brush, folded towels
      for (let j = 0; j < 7; j++) { const q = x - 0.46 + j * 0.055 + (j > 3 ? 0.62 : 0), h = between(0.1, 0.19), c = [[0.32, 0.12, 0.02], [0.02, 0.13, 0.08], [0.5, 0.48, 0.4], [0.22, 0.03, 0.02], [0.03, 0.1, 0.2]][(j + (k > 0 ? 2 : 0)) % 5]; if (q > x + 0.5) break; lathe(M.room, q, 1.108, d1 + 0.12 + 0.03 * (j % 2), [[0.02, 0], [0.022, h * 0.55], [0.009, h * 0.72], [0.009, h * 0.86, [0.5, 0.46, 0.3]], [0.012, h], [0.001, h]], 8, c, sh); }
      lathe(M.room, x + 0.27, 1.108, d1 + 0.2, [[0.03, 0], [0.034, 0.09], [0.03, 0.09], [0.001, 0.02]], 10, [0.32, 0.4, 0.4], sh); for (let j = 0; j < 3; j++) tube(M.room, [[x + 0.265 + j * 0.006, 1.12, d1 + 0.2], [x + 0.25 + j * 0.02, 1.25, d1 + 0.2 + j * 0.01]], 0.006, 4, [[0.3, 0.05, 0.02], [0.03, 0.03, 0.03], [0.5, 0.42, 0.2]][j], sh);
      for (let j = 0; j < 3; j++) cushion(x - 0.3, 1.125 + j * 0.032, d1 + 0.25, 0.085, 0.017, 0.055, 0, [0.62, 0.62, 0.56], sh, 8);
      barberChair(x, d1 + 1.05, F, sh, k < 0 ? [0.2, 0.016, 0.012] : [0.17, 0.02, 0.012]);
      // the lamp over the mirror: a short tube on its batten
      box(M.room, x, y1 + 0.2, d1 + 0.05, 0.62, 0.05, 0.05, [0.3, 0.3, 0.28], { sh }); tube(M.lamp, [[x - 0.27, y1 + 0.2, d1 + 0.09], [x + 0.27, y1 + 0.2, d1 + 0.09]], 0.012, 6, [2.3, 2.1, 1.7]); S.card([x, y1 + 0.2, d1 + 0.1], [0.5, 0, 0], [0, 0.2, 0], [0.2, 0.18, 0.13]);
    }
    framed(0, d1, u, 1.72, 0.26, 0.35, LIT.picture(5), sh); 
    { const x = u + w * 0.02, y = 1.28; tube(M.room, [[x - 0.13, y, d1 + 0.07], [x + 0.13, y, d1 + 0.07]], 0.008, 5, [0.5, 0.5, 0.48], sh); sheet(M.room, 8, 4, (s, t) => [x - 0.1 + 0.2 * s, y - 0.42 * (1 - t), d1 + 0.085 + 0.006 * Math.sin(s * 19)], (s, t) => { const f = 0.45 + 0.2 * Math.sin(s * 19 + 1); return (t < 0.3 && t > 0.1 ? [0.5, 0.06, 0.04] : [0.66, 0.66, 0.6]).map((v) => v * f * 1.4); }, { sh }); } // towel on its rail
    for (const s of [-1, 1]) { const at = s < 0 ? u0 + 0.012 : u1 - 0.012; framed(s, at, d1 * 0.27, 1.86, 0.4, 0.53, LIT.picture(s < 0 ? 0 : 1), sh); framed(s, at, d1 * 0.55, 1.93, 0.34, 0.28, LIT.notice(s < 0 ? 0 : 1), sh, [0.04, 0.035, 0.03]); framed(s, at, d1 * 0.8, 1.8, 0.28, 0.37, LIT.picture(s < 0 ? 3 : 2), sh, s < 0 ? [0.16, 0.1, 0.03] : [0.05, 0.03, 0.02]); }
    // bench for those who wait, under the pictures, and the papers they read
    { const x = u1 - 0.2, a = d1 * 0.38, l = Math.min(1.1, -d1 * 0.5); box(M.room, x, F + 0.42, a, 0.3, 0.035, l, [0.2, 0.09, 0.04], { sh, back: true, uv: Q.g('wood') }); for (const e of [-0.42, 0.42]) box(M.room, x, F + 0.2, a + e * l, 0.26, 0.4, 0.035, [0.12, 0.05, 0.025], { sh, back: true, uv: Q.g('wood') }); box(M.room, x, F + 0.45, a + 0.15, 0.2, 0.02, 0.27, [0.8, 0.8, 0.7], { sh, uv: Q.g('news'), ry: 0.2 }); }
  }
  // the walls of the other shops: a framed licence, a picture, a calendar page, where the shelves leave room
  function pictures(u0, u1, F, H, d1, sh, trade) {
    const free = Math.floor(r() * 6), high = trade === 'food' ? 2.05 : 2.42;
    for (const s of [-1, 1]) { const at = s < 0 ? u0 + 0.012 : u1 - 0.012; framed(s, at, -0.24, 1.7, 0.2, 0.27, LIT.picture((free + s + 6) % 6), sh, r() < 0.5 ? null : [0.06, 0.03, 0.016]); if (trade !== 'cloth') framed(s, at, d1 * 0.42, high, 0.3, 0.24, LIT.notice(s < 0 ? 1 : 3), sh); }
  }
  // stairs to the flats: treads worn pale in the middle with a dark edge under each, dirt down the walls
  function stairs(u0, u1, F, sh) {
    const u = (u0 + u1) / 2, w = u1 - u0; for (let k = 0; k < 11; k++) { const y = F + 0.18 + k * 0.175, d = -0.65 - k * 0.24; quad(M.room, [u0, y - 0.176, d + 0.002], [u1, y - 0.176, d + 0.002], [u1, y - 0.02, d + 0.002], [u0, y - 0.02, d + 0.002], [0.06, 0.055, 0.045], { sh, div: [4, 1] }); box(M.room, u, y - 0.012, d + 0.004, w, 0.026, 0.02, [0.3, 0.28, 0.22], { sh, only: 'f' }); quad(M.room, [u - w * 0.25, y + 0.003, d], [u + w * 0.2, y + 0.003, d], [u + w * 0.16, y + 0.003, d - 0.23], [u - w * 0.2, y + 0.003, d - 0.23], [0.42, 0.4, 0.33], { sh }); }
  }
  return { barber, pictures, grime, stairs, framed, cushion };
}
