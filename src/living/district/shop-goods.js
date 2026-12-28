// shop-goods: what stands on the shelves of the rows' shops when somebody walks past them (facades.js, only when walking).
// Drawn with the facade writer in plain vertex colours: tins with a paper band and a seal, stoneware and glass jars, bottles
// with necks and labels, cartons and parcels stacked unevenly, bowls in piles. Products stand in small groups of the same
// thing with gaps between them, darker towards the board above and towards the back. Its own random stream: the rest of
// the front is the same with it or without it.
const rng = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const PAPER = ['#cbb88c', '#c4a870', '#b9b096', '#a83a28', '#c79a3c'], INK = ['#5a1c14', '#1f3a30', '#2a2620', '#263a52'], LID = '#8f8878', KRAFT = ['#7a5c38', '#8a6a42', '#6a4e30'];
const TINS = { grocer: ['#5e2018', '#27463a', '#8a6424', '#2c3e50', '#6b4a2c', '#8c8468'], pharmacy: ['#3a5e50', '#8a8c80', '#6a2c22', '#3c4e60', '#7a7450'], hardware: ['#4a4e4c', '#5a4026', '#30485a', '#6e5e2c', '#5c281e'], paper: ['#6a6250', '#5c2c22', '#3c4c56', '#7c6c44'], herbs: ['#5a3a22', '#6e4c2c', '#40281a', '#7c5c34'] };

export function shopGoods({ C, quad }, room, seed) {
  const q = rng(seed), pick = (a) => a[Math.floor(q() * a.length)], mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k], tone = (h, v = 0.2) => mul(C(h), 1 + (q() - 0.5) * 2 * v);
  // The half of a turned thing that faces the street, as bands [radius below, height, radius above, height, colour]; then its lid.
  const DIR = Array.from({ length: 5 }, (_, i) => { const a = (i / 4 - 0.5) * Math.PI; return [Math.sin(a), Math.cos(a)]; });
  function turned(x, y, d, bands, lid, sh) {
    for (const [r0, y0, r1, y1, c, wide] of bands) for (let i = 0; i < 4; i += wide ? 2 : 1) { const a = DIR[i], b = DIR[i + (wide ? 2 : 1)]; quad(room, [x + a[0] * r0, y + y0, d + a[1] * r0], [x + b[0] * r0, y + y0, d + b[1] * r0], [x + b[0] * r1, y + y1, d + b[1] * r1], [x + a[0] * r1, y + y1, d + a[1] * r1], c, { sh }); }
    if (lid) { const [r, h, c] = lid; quad(room, [x - r, y + h, d], [x - r * 0.7, y + h, d + r * 0.7], [x + r * 0.7, y + h, d + r * 0.7], [x + r, y + h, d], c, { sh }); }
  }
  function block(x, y, d, w, h, t, c, sh) { const a = x - w / 2, b = x + w / 2, f = d + t / 2, k = d - t / 2, v = y + h; quad(room, [a, y, f], [b, y, f], [b, v, f], [a, v, f], c, { sh }); quad(room, [a, v, f], [b, v, f], [b, v, k], [a, v, k], c, { sh }); quad(room, [a, y, k], [a, y, f], [a, v, f], [a, v, k], c, { sh }); quad(room, [b, y, f], [b, y, k], [b, v, k], [b, v, f], c, { sh }); }
  function tin(x, y, d, r, h, body, band, ink, sh) {
    turned(x, y, d, [[r, 0, r, h * 0.24, body], [r, h * 0.24, r, h * 0.76, band], [r, h * 0.76, r, h, body]], [r, h, C(LID)], sh);
    const s = Math.min(r * 0.45, h * 0.17), f = d + r * 1.01; quad(room, [x - s, y + h * 0.5 - s, f], [x + s, y + h * 0.5 - s, f], [x + s, y + h * 0.5 + s, f], [x - s, y + h * 0.5 + s, f], ink, { sh });
  }
  function bottle(x, y, d, r, h, glass, band, cap, sh) {
    turned(x, y, d, [[r, 0, r, h * 0.2, glass], [r, h * 0.2, r, h * 0.48, band], [r, h * 0.48, r * 0.9, h * 0.6, glass], [r * 0.9, h * 0.6, r * 0.34, h * 0.76, mul(glass, 1.6)], [r * 0.34, h * 0.76, r * 0.32, h * 0.92, glass, 1], [r * 0.42, h * 0.92, r * 0.4, h, cap, 1]], null, sh);
  }
  function jar(x, y, d, r, h, clay, cloth, sh) {
    turned(x, y, d, [[r * 0.66, 0, r * 0.98, h * 0.3, mul(clay, 0.8)], [r * 0.98, h * 0.3, r, h * 0.52, mul(clay, 1.2)], [r, h * 0.52, r * 0.74, h * 0.74, clay], [r * 0.78, h * 0.76, r * 0.62, h * 0.97, cloth]], [r * 0.62, h * 0.97, cloth], sh);
    if (r > 0.045) { const s = r * 0.42, f = d + r * 1.0, m = y + h * 0.46; quad(room, [x, m - s, f], [x + s, m, f], [x, m + s, f], [x - s, m, f], C('#8c2a1c'), { sh }); }
  }
  function carton(x, y, d, w, h, t, body, band, ink, sh) {
    block(x, y, d, w, h, t, body, sh); const f = d + t / 2 + 0.002, Q = (a, b, c, e, col, o = 0) => quad(room, [x + a * w, y + c * h, f + o], [x + b * w, y + c * h, f + o], [x + b * w, y + e * h, f + o], [x + a * w, y + e * h, f + o], col, { sh });
    Q(-0.4, 0.4, 0.2, 0.8, band); Q(-0.34, 0.34, 0.64, 0.7, ink, 0.001); Q(-0.13, 0.13, 0.3, 0.56, ink, 0.001);
  }
  function parcel(x, y, d, w, h, t, sh) { const s = C('#c8b890'), f = d + t / 2 + 0.002; block(x, y, d, w, h, t, tone(pick(KRAFT)), sh); quad(room, [x - 0.004, y, f], [x + 0.004, y, f], [x + 0.004, y + h, f], [x - 0.004, y + h, f], s, { sh }); quad(room, [x - w / 2, y + h * 0.48, f], [x + w / 2, y + h * 0.48, f], [x + w / 2, y + h * 0.53, f], [x - w / 2, y + h * 0.53, f], s, { sh }); }
  function bowls(x, y, d, r, n, col, sh) { for (let i = 0; i < n; i++) { const o = (q() - 0.5) * 0.006, v = i * r * 0.36; turned(x + o, y, d, [[r * 0.5, v, r, v + r * 0.6, i % 2 ? col : mul(col, 0.82)]], i === n - 1 ? [r, v + r * 0.6, mul(col, 0.5)] : null, sh); } }

  // one board, from u0 to u1, things standing at y with their middle at depth d under a clear height hmax
  return function board(u0, u1, y, d, hmax, trade, sh0) {
    const pal = TINS[trade] ?? TINS.grocer, cool = trade === 'pharmacy';
    const sh = (u, v, e, a, m, z) => { const o = sh0(u, v, e, a, m, z), k = (1 - 0.5 * Math.min(1, Math.max(0, (v - y) / hmax)) ** 1.5) * (0.5 + 0.5 * Math.min(1, Math.max(0, (e - d + 0.1) / 0.14))); return [o[0] * k, o[1] * k, o[2] * k]; };
    let x = u0 + q() * 0.05;
    while (x < u1 - 0.05) {
      const k = q(), n = 2 + Math.floor(q() * 5), body = tone(pick(pal)), band = tone(pick(PAPER), 0.15), ink = C(pick(INK)), z = () => d + (q() - 0.5) * 0.025;
      if (k < 0.3) { const r = 0.036 + q() * 0.028, h = Math.min(hmax * 0.9, r * (2 + q() * 1.1)), two = h * 2 < hmax * 0.95, three = h * 3 < hmax * 0.97; for (let i = 0; i < n && x + r * 2 < u1; i++) { const c = x + r; tin(c, y, z(), r, h, body, band, ink, sh); if (two && i % 4 !== 3 && q() < 0.75) { tin(c + (q() - 0.5) * 0.01, y + h, z(), r, h, body, band, ink, sh); if (three && i % 4 === 1) tin(c, y + h * 2, z(), r, h, body, band, ink, sh); } x += r * 2 + 0.004 + q() * 0.008; } }
      else if (k < 0.5) { const r = 0.026 + q() * 0.012, h = hmax * (0.62 + q() * 0.3), g = tone(pick(cool ? ['#3a2612', '#24403a', '#7c8a84'] : ['#1d3a28', '#4a2a10', '#22301e', '#6c7c74'])), cap = C(pick(['#8c2a1c', '#a8843a', '#2a2a26'])); for (let i = 0; i < n && x + r * 2 < u1; i++) { if (q() > 0.1) bottle(x + r, y, z(), r, h, g, band, cap, sh); x += r * 2 + 0.008 + q() * 0.01; } }
      else if (k < 0.66) { const r = 0.05 + q() * 0.035, h = Math.min(hmax * 0.92, r * 2.5), g = tone(pick(cool ? ['#8a8c80', '#5a7468'] : ['#4a2c1a', '#5e4228', '#3a4236', '#7a6a4a'])), t = tone(pick(['#7e2618', '#a08450', '#5a4a34'])); for (let i = 0; i < Math.min(3, n) && x + r * 2 < u1; i++) { jar(x + r, y, z(), r, h, g, t, sh); x += r * 2 + 0.012; } }
      else if (k < 0.86) { const w = 0.09 + q() * 0.12, h = 0.05 + q() * 0.08, t = 0.1 + q() * 0.05, cols = 1 + (n > 4), top = Math.floor(hmax * 0.92 / h); for (let c = 0; c < cols && x + w < u1; c++, x += w + 0.006) { const m = Math.min(top, 1 + Math.floor(q() * 5)); for (let j = 0; j < m; j++) carton(x + w / 2 + (q() - 0.5) * 0.012, y + j * h, d + (q() - 0.5) * 0.02, w, h * 0.985, t, body, band, ink, sh); } }
      else if (k < 0.94 || cool) { const w = 0.12 + q() * 0.09; if (x + w < u1) { const h = 0.07 + q() * 0.05; parcel(x + w / 2, y, d, w, h, 0.13, sh); if (h * 2.1 < hmax && q() < 0.6) parcel(x + w / 2 + 0.01, y + h, d - 0.01, w * 0.8, h * 0.8, 0.12, sh); } x += w; }
      else { const r = 0.055 + q() * 0.02; if (x + r * 2 < u1) bowls(x + r, y, d, r, Math.min(Math.floor((hmax - r * 0.6) / (r * 0.36)), 3 + Math.floor(q() * 5)), tone('#a8aca0'), sh); x += r * 2; }
      x += q() < 0.2 ? 0.05 + q() * 0.1 : 0.012 + q() * 0.03; // a gap where something was sold
    }
  };
}
