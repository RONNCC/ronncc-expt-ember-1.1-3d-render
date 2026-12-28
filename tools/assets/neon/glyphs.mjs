// Outlines of the neon sign letters as polylines for bent glass tube: raster each glyph of the subset font, trace its edge a little
// inside the stroke, thin the points, write src/living/district/facade-glyphs.js.
// Usage: NODE_PATH=~/.cache/ember-local/node/node_modules node tools/assets/neon/glyphs.mjs
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const { createCanvas, GlobalFonts } = createRequire(import.meta.url)('@napi-rs/canvas');
const living = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../../src/living');
GlobalFonts.registerFromPath(path.join(living, 'assets/fonts/wk-sign.woff2'), 'WingKeeSign');
const src = fs.readFileSync(path.join(living, 'district/facades.js'), 'utf8');
const list = src.slice(src.indexOf('const BLADES'), src.indexOf('const RECT'));
const chars = [...new Set([...list.matchAll(/\['([^']+)', '#[0-9a-f]+', true/g)].flatMap((m) => [...m[1]]))];
const N = 160, EM = 128, out = {};
for (const ch of chars) {
  const c = createCanvas(N, N).getContext('2d'); c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `700 ${EM}px WingKeeSign`; c.fillStyle = '#fff'; c.fillText(ch, N / 2, N / 2);
  c.globalCompositeOperation = 'destination-out'; c.lineWidth = 2.4; c.strokeText(ch, N / 2, N / 2);
  const a = c.getImageData(0, 0, N, N).data, v = (x, y) => a[(y * N + x) * 4 + 3] / 255 - 0.4;
  const next = new Map(), key = (e) => e.join(), P = new Map(); // marching squares: edge -> edge, inside on the left
  const pt = (e) => { const [x, y, h] = e, p = v(x, y), q = h ? v(x + 1, y) : v(x, y + 1), t = p / (p - q); return h ? [x + t, y] : [x, y + t]; };
  for (let y = 0; y < N - 1; y++) for (let x = 0; x < N - 1; x++) {
    const k = (v(x, y) > 0) | ((v(x + 1, y) > 0) << 1) | ((v(x + 1, y + 1) > 0) << 2) | ((v(x, y + 1) > 0) << 3), T = [x, y, 1], B = [x, y + 1, 1], L = [x, y, 0], R = [x + 1, y, 0];
    const S = { 1: [[L, T]], 2: [[T, R]], 3: [[L, R]], 4: [[R, B]], 5: [[L, T], [R, B]], 6: [[T, B]], 7: [[L, B]], 8: [[B, L]], 9: [[B, T]], 10: [[T, R], [B, L]], 11: [[B, R]], 12: [[R, L]], 13: [[R, T]], 14: [[T, L]] }[k] || [];
    for (const [p, q] of S) { next.set(key(p), key(q)); P.set(key(p), pt(p)); P.set(key(q), pt(q)); }
  }
  const loops = [], thin = (L, e) => { if (L.length < 3) return L; const [p, q] = [L[0], L.at(-1)], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; let m = 0, at = 0; for (let i = 1; i < L.length - 1; i++) { const d = l < 1.01 ? Math.hypot(L[i][0] - p[0], L[i][1] - p[1]) : Math.abs((q[0] - p[0]) * (p[1] - L[i][1]) - (p[0] - L[i][0]) * (q[1] - p[1])) / l; if (d > m) { m = d; at = i; } } return m <= e ? [p, q] : [...thin(L.slice(0, at + 1), e).slice(0, -1), ...thin(L.slice(at), e)]; };
  while (next.size) { let k = next.keys().next().value; const L = []; while (next.has(k)) { L.push(P.get(k)); const q = next.get(k); next.delete(k); k = q; } L.push(L[0]); if (L.length > 14) loops.push(thin(L, 2.1)); }
  out[ch] = loops.filter((l) => l.length > 3).map((l) => l.flatMap(([x, y]) => [Math.round(((x - N / 2) / EM) * 200), Math.round(((N / 2 - y) / EM) * 200)]));
}
fs.writeFileSync(path.join(living, 'district/facade-glyphs.js'), `// Written by tools/assets/neon/glyphs.mjs from the subset font (OFL): closed outlines, x then y, 200 units to the em, origin in the middle.\nexport const GLYPHS = ${JSON.stringify(out).replace(/\]\],/g, ']],\n').replace(/"/g, "'")};\n`);
console.log(chars.length, 'glyphs', Object.values(out).flat().reduce((n, l) => n + l.length / 2, 0), 'points');
