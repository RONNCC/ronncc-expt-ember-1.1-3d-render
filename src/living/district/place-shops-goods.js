// Goods for shop windows and shelves close to a walker, built with place-tramstreet-kit.js: tins and bottles with printed
// paper labels (one shared atlas, words and pictures of our own), jars, parcels, bowls, bolts of cloth, shoes, clocks,
// tools on hooks, dried fish, rows of little medicine drawers. Everything stands on y in the frame it is called in.
const FONT = '"WingKeeSign","Noto Sans CJK HK","Noto Sans CJK TC",sans-serif';
export const write = (c, s, x, y, px, col, max = 1e9) => { c.fillStyle = col; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `700 ${px}px ${FONT}`; const w = c.measureText(s).width; if (w > max) c.font = `700 ${px * max / w}px ${FONT}`; c.fillText(s, x, y); };
export const grime = (c, w, h, r, n = 30, k = 0.12) => { for (let i = 0; i < n; i++) { const x = r() * w, y = r() * h, q = 4 + r() * w * 0.2, g = c.createRadialGradient(x, y, 0, x, y, q); g.addColorStop(0, `rgba(48,34,18,${k * r()})`); g.addColorStop(1, 'rgba(48,34,18,0)'); c.fillStyle = g; c.fillRect(x - q, y - q, 2 * q, 2 * q); } };
export const chance = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// [name, Latin line, ground, band, ink, emblem]
const LABELS = [
  ['香片茶', 'JASMINE TEA', '#274a3c', '#d8c48c', '#5e1f14', 'leaf'], ['煉奶', 'SWEET MILK', '#8c2a1c', '#e2d8bc', '#23405a', 'sun'],
  ['海魚', 'SARDINES', '#24465a', '#d6b860', '#6a1c14', 'fish'], ['餅乾', 'BISCUITS', '#b0842c', '#e6d8b0', '#5c2014', 'wheel'],
  ['紅豆', 'RED BEANS', '#5c1c16', '#d8b878', '#2a2016', 'leaf'], ['肥皂', 'SOAP', '#3c6a78', '#e4e0cc', '#7a2418', 'wave'],
  ['火柴', 'MATCHES', '#c0a050', '#a02c1c', '#f0dca0', 'sun'], ['可可', 'COCOA', '#4a2a1a', '#d8b46c', '#7a2418', 'wheel'],
  ['花生油', 'PEANUT OIL', '#c49a34', '#7e2416', '#f2dfa6', 'leaf'], ['豉油', 'SOY SAUCE', '#7a1f16', '#e0cc94', '#241a12', 'fish'],
  ['米酒', 'RICE WINE', '#d2c08c', '#8a2a1c', '#f0dfae', 'wave'], ['藥油', 'WHITE OIL', '#2c5a48', '#e8e0c4', '#8a2418', 'sun'],
  ['咖啡', 'COFFEE', '#33241a', '#c89a4a', '#2a140c', 'sun'], ['白糖', 'SUGAR', '#40566a', '#e6e0cc', '#40566a', 'wave'],
  ['麥片', 'OATS', '#a85a2a', '#ecd9a4', '#4a2414', 'leaf'], ['鐵釘', 'NAILS', '#5a5c58', '#cfc6a4', '#26261f', 'wheel']];
const emblem = (c, k, x, y, r, a, b) => {
  c.fillStyle = a; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.fillStyle = b; c.strokeStyle = b; c.lineWidth = r * 0.16;
  if (k === 'sun') { for (let i = 0; i < 12; i++) { const t = i * Math.PI / 6; c.beginPath(); c.moveTo(x + Math.cos(t) * r * 0.5, y + Math.sin(t) * r * 0.5); c.lineTo(x + Math.cos(t) * r * 0.86, y + Math.sin(t) * r * 0.86); c.stroke(); } c.beginPath(); c.arc(x, y, r * 0.36, 0, 7); c.fill(); }
  if (k === 'leaf') for (const e of [-1, 0, 1]) { c.save(); c.translate(x, y + r * 0.5); c.rotate(e * 0.7); c.beginPath(); c.ellipse(0, -r * 0.55, r * 0.2, r * 0.55, 0, 0, 7); c.fill(); c.restore(); }
  if (k === 'fish') { c.beginPath(); c.ellipse(x - r * 0.1, y, r * 0.52, r * 0.26, 0, 0, 7); c.fill(); c.beginPath(); c.moveTo(x + r * 0.32, y); c.lineTo(x + r * 0.78, y - r * 0.3); c.lineTo(x + r * 0.78, y + r * 0.3); c.fill(); }
  if (k === 'wave') for (const e of [-0.35, 0.05, 0.45]) { c.beginPath(); for (let i = 0; i <= 12; i++) c.lineTo(x - r * 0.7 + r * 1.4 * i / 12, y + e * r + Math.sin(i * 1.05) * r * 0.12); c.stroke(); }
  if (k === 'wheel') { c.beginPath(); c.arc(x, y, r * 0.62, 0, 7); c.stroke(); for (let i = 0; i < 8; i++) { const t = i * Math.PI / 4; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(t) * r * 0.62, y + Math.sin(t) * r * 0.62); c.stroke(); } }
};

export function makeGoods(K) {
  const T = K.THREE, q = K.rnd, pick = K.pick, M = new T.Matrix4(), at = (x, y, z, a, b, c, ry = 0) => M.makeRotationY(ry).scale(new T.Vector3(a, b, c)).setPosition(x, y, z).clone();
  const half = new T.CylinderGeometry(1, 1, 1, 6, 1, true, -Math.PI / 2, Math.PI), flat = new T.PlaneGeometry(1, 1);
  const label = LABELS.map(([zh, en, bg, band, ink, em], i) => K.cell(`label${i}`, 124, 96, (c, w, h) => {
    const r = chance(300 + i); c.fillStyle = bg; c.fillRect(0, 0, w, h); c.fillStyle = band; c.fillRect(0, h * 0.2, w, h * 0.6); c.fillStyle = ink; c.fillRect(0, h * 0.235, w, 1.6); c.fillRect(0, h * 0.75, w, 1.6);
    c.fillStyle = band; c.fillRect(0, h * 0.06, w, 2); c.fillRect(0, h * 0.92, w, 2); emblem(c, em, w * 0.25, h * 0.5, h * 0.19, ink, band); emblem(c, em, w * 0.94, h * 0.5, h * 0.14, ink, band); write(c, zh, w * 0.62, h * 0.43, 27, ink, w * 0.46); write(c, en, w * 0.62, h * 0.65, 10, ink, w * 0.46);
    grime(c, w, h, r, 14, 0.2); }));
  const paper = [0xffffff, 0xe6dfd0, 0xd8cfbe, 0xf2e6d2], tone = () => pick(paper);
  const G = {
    label,
    wrap(i, x, y, z, r, h, ry = 0, c = tone()) { K.mesh(half, c, { m: 'sign', uvRect: label[i] }, at(x, y + h / 2, z, r, h, r, ry)); },
    tin(i, x, y, z, r, h, c) { K.cyl(0x9c947e, x, y + h / 2, z, r * 0.985, r * 0.985, h, { seg: 9, m: 'gloss' }); G.wrap(i, x, y + h * 0.03, z, r, h * 0.94, K.jit(0.5), c); },
    square(i, x, y, z, w, h, t, ry = 0, c = tone()) { K.box(0x8a7a58, x, y + h / 2, z, w, h, t, { ry, fine: 0 }); K.mesh(flat, c, { m: 'sign', uvRect: label[i] }, at(x + Math.sin(ry) * (t / 2 + 0.002), y + h / 2, z + Math.cos(ry) * (t / 2 + 0.002), w * 0.96, h * 0.96, 1, ry)); },
    bottle(i, x, y, z, r, h, col = pick([0x1f4a34, 0x5a3214, 0x2a3a26, 0x7a8c82]), cap = pick([0x8a2a1c, 0xb8903c, 0x2c2a26])) { K.lathe(col, x, y, z, [[r, 0], [r, h * 0.52], [r * 0.82, h * 0.64], [r * 0.34, h * 0.76], [r * 0.32, h * 0.93]], { seg: 8, m: 'gloss' }); K.cyl(cap, x, y + h * 0.95, z, r * 0.4, r * 0.42, h * 0.09, { seg: 7 }); if (i !== null) G.wrap(i, x, y + h * 0.1, z, r * 1.03, h * 0.34, K.jit(0.4)); },
    jar(x, y, z, r, h, col = pick([0x5a3420, 0x3e4a3a, 0x6e4a2a, 0x8a7a5a]), cloth = pick([0x8a2a1c, 0xa88c58, 0x6a5a40])) { K.lathe(col, x, y, z, [[r * 0.68, 0], [r * 0.98, h * 0.3], [r, h * 0.5], [r * 0.72, h * 0.75]], { seg: 10, m: 'gloss' }); K.lathe(cloth, x, y, z, [[r * 0.72, h * 0.75], [r * 0.82, h * 0.78], [r * 0.7, h * 0.95], [0.001, h]], { seg: 10 }); },
    sweets(x, y, z, r, h, col) { K.cyl(col, x, y + h * 0.36, z, r * 0.92, r * 0.92, h * 0.68, { seg: 10, coat: 10 }); K.cyl(0xc8d4cc, x, y + h * 0.42, z, r, r, h * 0.84, { seg: 10, m: 'glass', open: true }); K.cyl(0x8a2a1c, x, y + h * 0.92, z, r * 0.86, r * 0.92, h * 0.16, { seg: 10, m: 'gloss' }); }, // glass jar
    parcel(x, y, z, w, h, t, ry = 0) { K.box(pick([0x8a6a42, 0x7a5c38, 0x94744a]), x, y + h / 2, z, w, h, t, { ry, fine: 0 }); K.box(0xc4b48c, x, y + h / 2, z, 0.008, h * 1.02, t * 1.02, { ry, fine: 0 }); K.box(0xc4b48c, x, y + h / 2, z, w * 1.01, h * 1.02, 0.008, { ry, fine: 0 }); },
    bowls(x, y, z, r, n, col = 0xb8c0b4) { for (let i = 0; i < n; i++) K.lathe(col, x + K.jit(0.004), y + i * r * 0.34, z, [[r * 0.45, 0], [r * 0.85, r * 0.3], [r, r * 0.6], [r * 0.93, r * 0.58], [r * 0.5, r * 0.15]], { seg: 10, m: 'gloss' }); },
    bolt(x, y, z, r, len, col) { K.cyl(col, x, y + r, z, r, r, len, { rx: Math.PI / 2, seg: 10, coat: 4 }); K.cyl(0xb8a684, x, y + r, z, r * 0.3, r * 0.3, len + 0.03, { rx: Math.PI / 2, seg: 7 }); },
    shoes(x, y, z, col, ry = 0) { K.at(x, y, z, ry, () => { for (const e of [-0.05, 0.05]) { K.box(0x1a120c, e, 0.008, 0, 0.07, 0.016, 0.24, { fine: 0 }); K.ball(col, e, 0.03, 0.05, 0.037, 0.034, 0.08, { m: 'gloss', seg: 8 }); K.ball(col, e, 0.05, -0.06, 0.034, 0.05, 0.062, { m: 'gloss', seg: 8 }); K.cyl(0x0c0a08, e, 0.098, -0.06, 0.026, 0.026, 0.006, { seg: 8 }); } }); },
    clock(x, y, z, r, face, col = 0x5a3420) { K.cyl(col, x, y, z, r, r, 0.07, { rx: Math.PI / 2, seg: 16, base: true }); K.ring(0xb8923c, x, y, z + 0.036, r * 0.9, r * 0.05, { seg: 18 }); K.picture(face, x, y, z + 0.04, r * 1.72, r * 1.72, { glow: 0.08 }); },
    pan(x, y, z, r, col = 0x2a2c2c) { K.cyl(col, x, y, z, r, r * 0.8, 0.05, { rx: Math.PI / 2, seg: 14, base: true }); K.rod(0x4a3626, [x, y + r, z], [x, y + r + 0.17, z - 0.01], 0.011); },
    bucket(x, y, z, r, col = 0x7a8484) { K.lathe(col, x, y, z, [[r * 0.7, 0], [r, r * 1.7], [r * 1.06, r * 1.72], [r * 1.06, r * 1.8], [r * 0.96, r * 1.8], [r * 0.68, r * 0.1], [0.001, r * 0.08]], { seg: 14, m: 'gloss' }); K.ring(0x4a5050, x, y + r * 1.75, z, r * 1.0, 0.006, { seg: 14, rx: 0.5 }); },
    fish(x, y, z, l) { K.ball(0x9a7a4c, x, y - l * 0.5, z, l * 0.17, l * 0.42, 0.018, { coat: 10, seg: 8 }); K.box(0x7a5c38, x, y - l * 0.97, z, l * 0.2, l * 0.14, 0.01, { fine: 0, coat: 10 }); K.rod(0xb8a884, [x, y + 0.08, z], [x, y - l * 0.08, z], 0.003, { seg: 3 }); },
    drawers(x, y, z, w, h, n, m) { K.box(0x3c2414, x, y + h / 2, z - 0.02, w, h, 0.06); const a = w / n, b = h / m; for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const u = x - w / 2 + a * (i + 0.5), v = y + b * (j + 0.5), o = q() < 0.08 ? 0.05 : 0; K.box(pick([0x6e4526, 0x7a4e2c, 0x643e22]), u, v, z + 0.015 + o, a - 0.012, b - 0.012, 0.03 + o, { fine: 0 }); K.box(0xcdbb8c, u, v + b * 0.16, z + 0.032 + o * 1.5, a * 0.5, b * 0.24, 0.003, { fine: 0, coat: 0 }); K.ring(0xb8923c, u, v - b * 0.2, z + 0.038 + o * 1.5, 0.014, 0.004, { seg: 7 }); } },
    // a board of mixed goods from u0 to u1: groups of one product, second layers, gaps
    board(u0, u1, y, z, top, kinds = 'tbjsp') {
      let x = u0 + q() * 0.05;
      while (x < u1 - 0.07) {
        const k = kinds[Math.floor(q() * kinds.length)], n = 2 + Math.floor(q() * 4), i = Math.floor(q() * 15), c = tone(), dz = () => z + K.jit(0.014);
        if (k === 't') { const r = 0.036 + q() * 0.022, h = Math.min(top * 0.9, r * (2 + q())); for (let j = 0; j < n && x + 2 * r < u1; j++) { G.tin(i, x + r, y, dz(), r, h, c); if (h * 2 < top * 0.97 && j % 3 !== 2 && q() < 0.66) G.tin(i, x + r + K.jit(0.006), y + h, dz(), r, h, c); x += 2 * r + 0.006 + q() * 0.01; } }
        else if (k === 'b') { const r = 0.03 + q() * 0.012, h = top * (0.66 + q() * 0.24), col = pick([0x1f4a34, 0x5a3214, 0x2a3a26, 0x7a8c82]), cap = pick([0x8a2a1c, 0xb8903c, 0x2c2a26]); for (let j = 0; j < n && x + 2 * r < u1; j++) { if (q() > 0.12) G.bottle(8 + i % 4, x + r, y, dz(), r, h, col, cap); x += 2 * r + 0.01 + q() * 0.012; } }
        else if (k === 'j') { const r = 0.055 + q() * 0.03, h = Math.min(top * 0.9, r * 2.4); for (let j = 0; j < Math.min(3, n) && x + 2 * r < u1; j++) { G.jar(x + r, y, dz(), r, h); x += 2 * r + 0.012; } }
        else if (k === 's') { const w = 0.1 + q() * 0.07, h = w * (0.55 + q() * 0.3); for (let j = 0; j < Math.min(3, n) && x + w < u1; j++, x += w + 0.008) { const m = Math.min(Math.floor(top * 0.94 / h), 1 + Math.floor(q() * 4)); for (let e = 0; e < m; e++) G.square(i, x + w / 2 + K.jit(0.008), y + e * h, dz(), w, h * 0.985, 0.12, K.jit(0.05), c); } }
        else if (k === 'o') { const r = 0.06 + q() * 0.025; if (x + 2 * r < u1) G.bowls(x + r, y, z, r, Math.max(2, Math.min(3 + Math.floor(q() * 5), Math.floor((top - r * 0.6) / (r * 0.34)))), pick([0xb8c0b4, 0x9ab0b0, 0xc0b494])); x += 2 * r + 0.01; }
        else { const w = 0.14 + q() * 0.08, h = 0.07 + q() * 0.05; if (x + w < u1) { G.parcel(x + w / 2, y, z, w, h, 0.14, K.jit(0.08)); if (h * 2 < top && q() < 0.6) G.parcel(x + w / 2, y + h, z - 0.01, w * 0.84, h * 0.9, 0.12, K.jit(0.15)); } x += w; }
        x += q() < 0.28 ? 0.07 + q() * 0.13 : 0.012 + q() * 0.03;
      }
    },
    shelves(u0, u1, ys, z, dep, kinds, wood = 0x4a3020) { ys.forEach((y, i) => { K.box(wood, (u0 + u1) / 2, y - 0.014, z, u1 - u0, 0.028, dep); K.box(0x2a1a10, (u0 + u1) / 2, y - 0.045, z + dep / 2 - 0.012, u1 - u0, 0.04, 0.014); G.board(u0 + 0.03, u1 - 0.03, y, z + dep * 0.12, (ys[i + 1] ?? y + 0.36) - y - 0.06, kinds); }); const n = Math.max(1, Math.round((u1 - u0) / 1.0)); for (let i = 0; i <= n; i++) K.box(wood, u0 + (u1 - u0) * i / n, (ys[0] + ys[ys.length - 1] + 0.32) / 2, z, 0.035, ys[ys.length - 1] + 0.36 - ys[0], dep, { fine: 0 }); },
  };
  return G;
}
