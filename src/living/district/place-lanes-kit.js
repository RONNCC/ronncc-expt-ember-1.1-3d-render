// place-lanes-kit: what the lanes are built with. One batcher (a mesh per material for the whole place), a sign atlas,
// lamplight baked into the vertices, and four tiny shaders that need no Light objects: wet-ground streaks, halos,
// steam and drips. Everything is placed in local frames: +z out of the wall, +x along it, y 0 on the ground there.
//
// Lamplight: K.lamp() only records a lamp. At flush every vertex of a "lit" material gets the sum of the lamps near it
// as a `lit` attribute, and the shader adds albedo * lit to the emitted light. PointLights would cost every material in
// the scene; these cost nothing.
import { signText } from './crossing.js';

export const SW = 0.15; // pavement top
const HEADLESS = typeof document === 'undefined';

export function rng32(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ---------- textures (browser only) ----------
function canvasTex(THREE, w, h, draw, repeat) {
  if (HEADLESS) return null;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
const blot = (c, x, y, r, rgb, a) => {
  const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(1, `rgba(${rgb},0)`);
  c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r);
};
// old limewash over brick: stains running down, patches where the plaster has fallen off. Tile = 3.2 m.
const drawPlaster = (c, w, h) => {
  const r = rng32(91);
  c.fillStyle = '#d9d4c8'; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 90; i++) blot(c, r() * w, r() * h, 20 + r() * 70, r() < 0.5 ? '90,88,76' : '236,230,214', 0.16);
  for (let k = 0; k < 7; k++) { // fallen plaster: brick underneath
    const x = r() * w, y = h * (0.35 + r() * 0.6), rw = 30 + r() * 60, rh = 18 + r() * 40;
    c.save(); c.beginPath();
    for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2, q = 0.7 + r() * 0.4; c[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * rw * q, y + Math.sin(a) * rh * q); }
    c.closePath(); c.clip();
    c.fillStyle = '#6b6258'; c.fillRect(x - rw * 1.2, y - rh * 1.2, rw * 2.4, rh * 2.4);
    for (let by = 0, n = 0; by < h; by += 13, n++) for (let bx = -(n % 2) * 15; bx < w; bx += 30) { const v = 105 + r() * 45 | 0; c.fillStyle = `rgb(${v + 28},${v - 12},${v - 30})`; c.fillRect(bx + 1, by + 1, 27, 11); }
    c.restore();
  }
  for (let i = 0; i < 60; i++) { // rain and rust runs
    const x = r() * w, y = r() * h * 0.6, l = 40 + r() * h * 0.5, g = c.createLinearGradient(0, y, 0, y + l), rust = r() < 0.25;
    g.addColorStop(0, rust ? 'rgba(120,70,35,0.35)' : 'rgba(52,54,48,0.32)'); g.addColorStop(1, 'rgba(52,54,48,0)');
    c.fillStyle = g; c.fillRect(x, y, 1 + r() * 6, l);
  }
  const g = c.createLinearGradient(0, h * 0.72, 0, h); g.addColorStop(0, 'rgba(38,44,38,0)'); g.addColorStop(1, 'rgba(34,40,34,0.75)');
  c.fillStyle = g; c.fillRect(0, h * 0.72, w, h * 0.28); // damp rising from the ground
  c.strokeStyle = 'rgba(40,36,30,0.55)'; c.lineWidth = 1.2;
  for (let i = 0; i < 9; i++) { let x = r() * w, y = r() * h; c.beginPath(); c.moveTo(x, y); for (let k = 0; k < 8; k++) c.lineTo(x += (r() - 0.5) * 26, y += r() * 20); c.stroke(); }
};
// squared granite blocks with dark joints. Tile = 3.2 m.
const drawStone = (c, w, h) => {
  const r = rng32(17);
  c.fillStyle = '#4c4a44'; c.fillRect(0, 0, w, h);
  const bh = h / 8;
  for (let j = 0; j < 8; j++) for (let i = -1; i < 4; i++) {
    const bw = w / 4, x = i * bw + (j % 2) * bw / 2, v = 140 + r() * 62 | 0;
    c.fillStyle = `rgb(${v},${v - 4},${v - 14})`; c.fillRect(x + 2, j * bh + 2, bw - 4, bh - 4);
    for (let k = 0; k < 16; k++) { const q = r() < 0.5 ? 40 : 230; c.fillStyle = `rgba(${q},${q},${q - 8},0.12)`; c.fillRect(x + r() * bw, j * bh + r() * bh, 2 + r() * 7, 2 + r() * 4); }
  }
  for (let i = 0; i < 34; i++) { const x = r() * w, y = r() * h, l = 40 + r() * 160, g = c.createLinearGradient(0, y, 0, y + l); g.addColorStop(0, 'rgba(26,34,28,0.4)'); g.addColorStop(1, 'rgba(26,34,28,0)'); c.fillStyle = g; c.fillRect(x, y, 3 + r() * 9, l); }
};
// worn setts, wet: dark joints, pale crowns. Tile = 2 m.
const drawSetts = (c, w, h) => {
  const r = rng32(5);
  c.fillStyle = '#2a2d2d'; c.fillRect(0, 0, w, h);
  for (let j = 0; j < 12; j++) for (let i = -1; i < 7; i++) {
    const bw = w / 6, bh = h / 12, x = i * bw + (j % 2) * bw / 2, v = 96 + r() * 74 | 0;
    const g = c.createLinearGradient(0, j * bh, 0, (j + 1) * bh); g.addColorStop(0, `rgb(${v + 16},${v + 16},${v + 10})`); g.addColorStop(1, `rgb(${v - 22},${v - 20},${v - 20})`);
    c.fillStyle = g; c.fillRect(x + 2, j * bh + 2, bw - 4, bh - 4);
  }
  for (let i = 0; i < 26; i++) blot(c, r() * w, r() * h, 16 + r() * 50, r() < 0.7 ? '20,24,24' : '150,150,140', 0.3);
};
const drawRadial = (c, w) => {
  const g = c.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
  for (let i = 0; i <= 12; i++) { const q = i / 12; g.addColorStop(q, `rgba(255,255,255,${(Math.exp(-3.2 * q * q) * (1 - q * q) ** 2).toFixed(4)})`); }
  c.fillStyle = g; c.fillRect(0, 0, w, w);
};

// ---------- pictures for the atlas ----------
const hex = (n) => `#${n.toString(16).padStart(6, '0')}`;
export const PICS = {
  // a room seen through an open door: a bulb, a table edge, a calendar, somebody's shelves
  room: (tone) => (c, w, h) => {
    const r = rng32(tone);
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#6a4a28'); g.addColorStop(0.3, '#e0a860'); g.addColorStop(0.75, '#b07a40'); g.addColorStop(1, '#4a3018');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(90,56,28,0.55)'; c.beginPath(); c.moveTo(0, 0); c.lineTo(w * 0.24, h * 0.16); c.lineTo(w * 0.24, h * 0.76); c.lineTo(0, h); c.fill(); // side wall
    for (let k = 0; k < 3; k++) { const y = h * (0.3 + k * 0.14); c.fillStyle = '#4c3018'; c.fillRect(w * 0.5, y, w * 0.44, 4); for (let x = w * 0.52; x < w * 0.9;) { const bw = 5 + r() * 11, bh = 8 + r() * 18; c.fillStyle = ['#7a3b28', '#2f5a48', '#d8c8a0', '#3a4a6a', '#b58a3a'][r() * 5 | 0]; c.fillRect(x, y - bh, bw, bh); x += bw + 3; } }
    c.fillStyle = '#efe4c8'; c.fillRect(w * 0.29, h * 0.3, w * 0.15, h * 0.12); c.fillStyle = '#9a2f22'; c.fillRect(w * 0.29, h * 0.3, w * 0.15, h * 0.03);
    c.fillStyle = '#3a2414'; c.fillRect(w * 0.3, h * 0.72, w * 0.7, 9); c.fillRect(w * 0.36, h * 0.72, 7, h * 0.2); c.fillRect(w * 0.88, h * 0.72, 7, h * 0.2);
    c.fillStyle = '#e8e0d0'; c.beginPath(); c.arc(w * 0.62, h * 0.7, 8, Math.PI, 0); c.fill();
    c.strokeStyle = '#1c120a'; c.lineWidth = 2; c.beginPath(); c.moveTo(w * 0.56, 0); c.lineTo(w * 0.56, h * 0.1); c.stroke();
    blot(c, w * 0.56, h * 0.13, w * 0.42, '255,240,200', 0.95); blot(c, w * 0.56, h * 0.13, 12, '255,255,245', 1);
  },
  shelves: (tone) => (c, w, h) => {
    const r = rng32(tone), g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#e8b878'); g.addColorStop(1, '#7a5430'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    const rows = 5, sh = h / rows, cols = ['#7a3b28', '#2f5a48', '#d8c8a0', '#3a4a6a', '#b58a3a', '#efe4c8', '#5a4030'];
    for (let k = 0; k < rows; k++) {
      const y = (k + 1) * sh - 6;
      for (let x = 4; x < w - 8;) { const bw = 8 + r() * 20, bh = sh * (0.4 + r() * 0.45); c.fillStyle = cols[r() * 7 | 0]; c.fillRect(x, y - bh, bw, bh); c.fillStyle = 'rgba(255,244,214,0.45)'; c.fillRect(x + 2, y - bh * 0.7, bw - 4, bh * 0.25); x += bw + 2 + r() * 4; }
      c.fillStyle = '#3a2616'; c.fillRect(0, y, w, 6); c.fillStyle = 'rgba(20,10,4,0.35)'; c.fillRect(0, y + 6, w, 10);
    }
  },
  drawers: (c, w, h) => {
    c.fillStyle = '#5a3a20'; c.fillRect(0, 0, w, h);
    const n = 10, m = 6, bw = w / n, bh = h / m;
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { c.fillStyle = '#80552e'; c.fillRect(i * bw + 2, j * bh + 2, bw - 4, bh - 4); c.fillStyle = '#ead8ae'; c.fillRect(i * bw + bw * 0.28, j * bh + bh * 0.2, bw * 0.44, bh * 0.3); c.fillStyle = '#d0a850'; c.fillRect(i * bw + bw * 0.42, j * bh + bh * 0.66, bw * 0.16, bh * 0.12); }
  },
  cloth: (c, w, h) => { // bolts of cloth on their sides
    const r = rng32(33), cols = ['#7e2f3a', '#2f4f6a', '#3c6a58', '#c8a860', '#8a6a90', '#d8ccb4', '#4a4a58', '#a8683a'];
    c.fillStyle = '#2a1c12'; c.fillRect(0, 0, w, h);
    for (let j = 0; j < 4; j++) { for (let x = 4; x < w - 10;) { const bw = 12 + r() * 12; c.fillStyle = cols[r() * 8 | 0]; c.fillRect(x, j * h / 4 + 12, bw, h / 4 - 18); c.fillStyle = 'rgba(255,240,210,0.25)'; c.fillRect(x + 2, j * h / 4 + 12, 3, h / 4 - 18); x += bw + 2; } c.fillStyle = '#6a4a2a'; c.fillRect(0, (j + 1) * h / 4 - 6, w, 6); }
  },
  poster: (i) => (c, w, h) => {
    const [bg, fg, ink] = [['#c8a878', '#7e1d18', '#2a2018'], ['#4e6a68', '#e8dcc0', '#1a2426'], ['#d8ccb0', '#2c5a4a', '#5a2018'], ['#a85838', '#f0dcb0', '#2a1408']][i % 4];
    c.fillStyle = bg; c.fillRect(0, 0, w, h);
    c.fillStyle = ink; c.beginPath(); c.arc(w * 0.5, h * 0.36, w * 0.17, 0, 7); c.fill(); c.beginPath(); c.moveTo(w * 0.18, h * 0.78); c.quadraticCurveTo(w * 0.5, h * 0.34, w * 0.82, h * 0.78); c.fill();
    c.fillStyle = fg; c.fillRect(0, h * 0.78, w, h * 0.22); c.fillStyle = bg; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `700 ${h * 0.12}px "WingKeeSign",sans-serif`; c.fillText(['大平賣', '香油', '茶樓', '米酒'][i % 4], w / 2, h * 0.9);
    c.fillStyle = fg; c.fillRect(w * 0.1, h * 0.06, w * 0.8, h * 0.05);
    const r = rng32(60 + i); for (let k = 0; k < 12; k++) blot(c, r() * w, r() * h, 10 + r() * 30, '40,36,28', 0.35);
    c.fillStyle = '#6b6558'; c.beginPath(); c.moveTo(w, 0); c.lineTo(w * 0.72, 0); c.lineTo(w, h * 0.16); c.fill(); // torn corner
  },
  price: (c, w, h) => {
    c.fillStyle = '#efe6cc'; c.fillRect(0, 0, w, h); c.fillStyle = '#8c2018'; c.font = `700 ${h * 0.12}px "WingKeeSign",sans-serif`; c.textAlign = 'left'; c.textBaseline = 'middle';
    [['涼茶', '10'], ['香茶', '20'], ['燒餅', '30'], ['米酒', '50'], ['麵', '60']].forEach(([a, b], i) => { c.fillText(a, w * 0.1, h * (0.14 + i * 0.18)); c.fillText(b, w * 0.7, h * (0.14 + i * 0.18)); });
  },
  // looking down a long lit tunnel: ribs closing on a point, two rows of lamps, the wet road between them
  tunnel: (c, w, h) => {
    c.fillStyle = '#0a0d0e'; c.fillRect(0, 0, w, h);
    const vx = w * 0.46, vy = h * 0.66;
    for (let i = 0; i < 26; i++) {
      const s = 1 / (1 + i * 0.34), v = 16 + 34 * (1 - s) | 0;
      const x0 = vx - vx * s, x1 = vx + (w - vx) * s, y0 = vy - vy * s, y1 = vy + (h - vy) * s;
      c.fillStyle = `rgb(${v + 10},${v + 7},${v})`; c.beginPath(); c.moveTo(x0, y1); c.lineTo(x0, y0 + (y1 - y0) * 0.35); c.quadraticCurveTo(x0, y0, (x0 + x1) / 2, y0); c.quadraticCurveTo(x1, y0, x1, y0 + (y1 - y0) * 0.35); c.lineTo(x1, y1); c.fill();
      c.strokeStyle = `rgba(6,8,8,${0.8 * s + 0.1})`; c.lineWidth = Math.max(1, 14 * s); c.stroke();
    }
    blot(c, vx, vy, w * 0.1, '220,170,100', 0.55);
    c.fillStyle = '#14181a'; c.beginPath(); c.moveTo(0, h); c.lineTo(vx - 6, vy + 4); c.lineTo(vx + 6, vy + 4); c.lineTo(w, h); c.fill();
    c.fillStyle = 'rgba(190,190,176,0.5)'; for (let i = 1; i < 12; i++) { const s = 1 / (1 + i * 0.5), s2 = 1 / (1.25 + i * 0.5); c.beginPath(); c.moveTo(vx - 5 * s, vy + (h - vy) * s); c.lineTo(vx + 5 * s, vy + (h - vy) * s); c.lineTo(vx + 5 * s2, vy + (h - vy) * s2); c.lineTo(vx - 5 * s2, vy + (h - vy) * s2); c.fill(); }
    for (let i = 1; i < 16; i++) { const s = 1 / (1 + i * 0.6); for (const e of [-1, 1]) { const x = vx + e * w * 0.2 * s, y = vy - vy * 0.92 * s; blot(c, x, y, 46 * s + 4, '255,196,110', 0.9); c.fillStyle = '#fff0cc'; c.fillRect(x - 9 * s, y - 2 * s, 18 * s, 4 * s + 1); blot(c, x, vy + (h - vy) * s * 0.9, 34 * s + 3, '255,180,90', 0.35); } }
    for (const [x, col] of [[-0.05, '255,60,40'], [-0.035, '255,60,40'], [0.07, '255,250,220'], [0.09, '255,250,220']]) blot(c, vx + w * x, vy + 10, 9, col, 1);
  },
  // the street carrying on past the arch: two house fronts closing on a point, signs and lamps in the wet haze
  street: (c, w, h) => {
    const vx = w * 0.55, vy = h * 0.66, r = rng32(77), g = c.createLinearGradient(0, 0, 0, vy);
    g.addColorStop(0, '#131d23'); g.addColorStop(1, '#46544f'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    for (const e of [-1, 1]) for (let i = 9; i >= 0; i--) {
      const s0 = 1 / (1 + i * 0.42), s1 = 1 / (1.42 + i * 0.42), W2 = e < 0 ? vx : w - vx, x0 = vx + e * W2 * s0, x1 = vx + e * W2 * s1, hh = 0.8 + r() * 0.5, d = Math.min(1, i / 9);
      const v = (a, b) => a + (b - a) * d | 0;
      c.fillStyle = `rgb(${v(26, 62)},${v(27, 74)},${v(26, 74)})`; c.beginPath(); c.moveTo(x0, vy + (h - vy) * s0 * 0.86); c.lineTo(x0, vy - vy * hh * s0); c.lineTo(x1, vy - vy * hh * s1); c.lineTo(x1, vy + (h - vy) * s1 * 0.86); c.fill();
      const q = (u, k) => [x0 + (x1 - x0) * u, vy - vy * k * (s0 + (s1 - s0) * u)];
      for (let f = 0; f < 5; f++) for (let k = 0; k < 3; k++) if (r() < 0.5) { const [ax, ay] = q(0.12 + k * 0.3, 0.22 + f * 0.13), [bx, by] = q(0.3 + k * 0.3, 0.29 + f * 0.13); c.fillStyle = r() < 0.7 ? 'rgba(232,196,130,0.75)' : 'rgba(150,190,196,0.5)'; c.fillRect(Math.min(ax, bx), by, Math.abs(bx - ax), Math.max(1, ay - by)); }
      const [gx, gy] = q(0.5, 0.02); blot(c, gx, gy, 70 * s0, '255,180,100', 0.7);
      if (i % 2) { const [nx, ny] = q(0.4, 0.42); const col = ['255,90,70', '90,240,190', '250,205,110'][i % 3]; c.fillStyle = `rgb(${col})`; c.fillRect(nx - 8 * s0, ny - 40 * s0, 16 * s0, 80 * s0); blot(c, nx, ny, 80 * s0, col, 0.4); }
    }
    c.fillStyle = '#161c1f'; c.beginPath(); c.moveTo(-w, h); c.lineTo(vx - 5, vy + 3); c.lineTo(vx + 5, vy + 3); c.lineTo(w * 2, h); c.fill();
    for (let i = 1; i < 12; i++) { const s = 1 / (1 + i * 0.55); for (const e of [-1, 1]) { blot(c, vx + e * w * 0.3 * s, vy - vy * 0.62 * s, 30 * s + 3, '255,206,130', 0.95); blot(c, vx + e * w * 0.3 * s, vy + (h - vy) * 0.7 * s, 44 * s + 3, '255,180,100', 0.3); } }
    blot(c, vx, vy, w * 0.14, '190,170,130', 0.5);
  },
  stripes: (c, w, h) => { c.fillStyle = '#e8e4d8'; c.fillRect(0, 0, w, h); for (let i = -2; i < 8; i++) { c.fillStyle = i % 2 ? '#9a2f28' : '#2f5a78'; c.beginPath(); c.moveTo(0, i * h / 6); c.lineTo(w, i * h / 6 - h / 6); c.lineTo(w, i * h / 6 - h / 6 + h / 13); c.lineTo(0, i * h / 6 + h / 13); c.fill(); } },
  chevron: (c, w, h) => { c.fillStyle = '#d8d0b8'; c.fillRect(0, 0, w, h); c.fillStyle = '#8c2a20'; for (let i = -1; i < 9; i += 2) { c.beginPath(); c.moveTo(i * w / 8, h); c.lineTo((i + 1) * w / 8, h); c.lineTo((i + 2) * w / 8, 0); c.lineTo((i + 1) * w / 8, 0); c.fill(); } },
  dial: (c, w, h) => { c.fillStyle = '#1a1c1a'; c.fillRect(0, 0, w, h); c.fillStyle = '#f0e4c0'; c.beginPath(); c.arc(w / 2, h / 2, w * 0.46, 0, 7); c.fill(); c.strokeStyle = '#201a12'; for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; c.lineWidth = i % 3 ? 3 : 7; c.beginPath(); c.moveTo(w / 2 + Math.cos(a) * w * 0.36, h / 2 + Math.sin(a) * w * 0.36); c.lineTo(w / 2 + Math.cos(a) * w * 0.43, h / 2 + Math.sin(a) * w * 0.43); c.stroke(); } c.lineWidth = 7; c.beginPath(); c.moveTo(w * 0.5, h * 0.5); c.lineTo(w * 0.36, h * 0.36); c.stroke(); c.lineWidth = 4; c.beginPath(); c.moveTo(w * 0.5, h * 0.5); c.lineTo(w * 0.58, h * 0.16); c.stroke(); },
};
// neon tube lettering on a dark board; painted lettering uses crossing.js's signText
const neonText = (text, col, vertical) => (c, w, h) => {
  c.fillStyle = '#0b0f10'; c.fillRect(0, 0, w, h);
  c.shadowColor = col; c.strokeStyle = col; c.fillStyle = col; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.lineWidth = 4; c.shadowBlur = 16; c.strokeRect(10, 10, w - 20, h - 20);
  const ch = [...text], fam = '"WingKeeSign","Noto Sans CJK TC",Arial,sans-serif';
  const put = (s, x, y, px) => { c.font = `700 ${px}px ${fam}`; c.shadowBlur = 22; c.fillText(s, x, y); c.shadowBlur = 6; c.fillStyle = 'rgba(255,255,255,0.45)'; c.font = `700 ${px * 0.97}px ${fam}`; c.fillText(s, x, y); c.fillStyle = col; };
  if (vertical) { const st = (h - 44) / ch.length; ch.forEach((s, i) => put(s, w / 2, 22 + st * (i + 0.5), Math.min(w * 0.68, st * 0.86))); }
  else put(text, w / 2, h * 0.52, Math.min(h * 0.62, w * 0.86 / (/[ -~]/.test(text) ? text.length * 0.62 : text.length)));
};

const latinText = (text, fg, bg) => (c, w, h) => {
  c.fillStyle = bg; c.fillRect(0, 0, w, h); c.strokeStyle = fg; c.lineWidth = Math.max(2, h * 0.03); c.strokeRect(h * 0.07, h * 0.07, w - h * 0.14, h - h * 0.14);
  c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `700 ${Math.min(h * 0.62, w * 0.86 / (text.length * 0.66))}px "WingKeeSign",Arial,sans-serif`; c.fillText(text, w / 2, h * 0.53);
};

// ---------- the kit ----------
export function makeKit(THREE, seed) {
  const rnd = rng32(seed);
  const C = (h) => new THREE.Color(h);
  const uT = { value: 0 }, lights = [];

  // baked lamplight: albedo * lit is added to the emitted light
  const withLit = (m) => {
    m.userData.lit = true;
    m.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 lit;\nvarying vec3 vLit;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLit = lit;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLit;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vLit;');
    };
    m.customProgramCacheKey = () => 'lanes.lit';
    return m;
  };
  const std = (name, o) => withLit(new THREE.MeshStandardMaterial({ name, vertexColors: true, roughness: 0.85, metalness: 0, ...o }));
  const atlas = makeAtlas(THREE);
  const radial = canvasTex(THREE, 64, 64, drawRadial);
  const M = {
    matte: std('matte', {}),
    metal: std('metal', { roughness: 0.38, metalness: 0.35 }),
    cloth: std('cloth', { side: THREE.DoubleSide, roughness: 0.95 }),
    net: std('net', { side: THREE.DoubleSide, transparent: true, opacity: 0.72, depthWrite: false }),
    plaster: std('plaster', { map: canvasTex(THREE, 512, 512, drawPlaster, true) }),
    stone: std('stone', { map: canvasTex(THREE, 512, 512, drawStone, true), roughness: 0.75 }),
    setts: std('setts', { map: canvasTex(THREE, 512, 512, drawSetts, true), roughness: 0.42, metalness: 0.1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
    wet: std('wet', { roughness: 0.06, metalness: 0.2, transparent: true, opacity: 0.38, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    paint: std('paint', { map: atlas.tex, roughness: 0.7 }),
    screen: new THREE.MeshBasicMaterial({ name: 'screen', map: atlas.tex, vertexColors: true }),
    glow: new THREE.MeshBasicMaterial({ name: 'glow', vertexColors: true }),
    pool: new THREE.MeshBasicMaterial({ name: 'pool', map: radial, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, visible: !HEADLESS }),
  };
  M.plaster.userData.tile = M.stone.userData.tile = 3.2; M.setts.userData.tile = 2;

  const T = {};
  for (const [k, g] of Object.entries({
    box: new THREE.BoxGeometry(1, 1, 1), plane: new THREE.PlaneGeometry(1, 1), cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 10), tube: new THREE.CylinderGeometry(0.5, 0.5, 1, 5, 1, true),
    thin: new THREE.CylinderGeometry(0.5, 0.5, 1, 3, 1, true), pin: new THREE.CylinderGeometry(0.5, 0.5, 1, 5), pea: new THREE.IcosahedronGeometry(0.5, 0), bead: new THREE.SphereGeometry(0.5, 6, 4),
    ball: new THREE.SphereGeometry(0.5, 8, 6), cone: new THREE.CylinderGeometry(0.12, 0.5, 1, 10, 1, true), taper: new THREE.CylinderGeometry(0.5, 0.36, 1, 10), ring: new THREE.TorusGeometry(0.5, 0.03, 3, 12),
  })) { const n = g.index ? g.toNonIndexed() : g; T[k] = { p: n.attributes.position.array, n: n.attributes.normal.array, uv: n.attributes.uv.array }; }

  const buckets = new Map();
  const bucket = (mat) => { let b = buckets.get(mat); if (!b) buckets.set(mat, b = { p: [], n: [], uv: [], c: [] }); return b; };
  const base = new THREE.Matrix4(), stack = [];
  const o = new THREE.Object3D(), m4 = new THREE.Matrix4(), n3 = new THREE.Matrix3(), v = new THREE.Vector3(), q0 = new THREE.Vector3(), q1 = new THREE.Vector3();
  const UP = new THREE.Vector3(0, 1, 0);
  const colliders = [], locals = [], walkRects = [], lamps = [], haloes = [], streaks = [], puffs = [], drips = [];

  function emit(tpl, mat, color, uvRect) {
    m4.multiplyMatrices(base, o.matrix); n3.getNormalMatrix(m4);
    const b = bucket(mat), c = color?.isColor ? color : C(color), [u0, v0, u1, v1] = uvRect ?? [0, 0, 1, 1];
    for (let i = 0; i < tpl.p.length; i += 3) {
      v.set(tpl.p[i], tpl.p[i + 1], tpl.p[i + 2]).applyMatrix4(m4); b.p.push(v.x, v.y, v.z);
      v.set(tpl.n[i], tpl.n[i + 1], tpl.n[i + 2]).applyMatrix3(n3).normalize(); b.n.push(v.x, v.y, v.z);
      const k = i / 3 * 2; b.uv.push(u0 + (u1 - u0) * tpl.uv[k], v0 + (v1 - v0) * tpl.uv[k + 1]);
      b.c.push(c.r, c.g, c.b);
    }
  }
  const pose = (x, y, z, sx, sy, sz, ry = 0, rx = 0, rz = 0) => { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.scale.set(sx, sy, sz); o.updateMatrix(); };
  const world = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(base);
  const yawNow = () => Math.atan2(base.elements[8], base.elements[10]);

  const K = {
    THREE, M, rnd, C, uT, lights, colliders, locals, walkRects, lamps, atlas,
    // run fn in a frame whose origin is (x, y, z) and whose +z points along yaw ry
    frame(x, z, ry, fn, y = SW) { stack.push(base.clone()); base.multiply(new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z)); fn(); base.copy(stack.pop()); },
    box(mat, c, x, y, z, sx, sy, sz, ry, rx, rz) { pose(x, y, z, sx, sy, sz, ry, rx, rz); emit(T.box, mat, c); },
    plane(mat, c, x, y, z, w, h, ry, rx, uv) { pose(x, y, z, w, h, 1, ry, rx); emit(T.plane, mat, c, uv); },
    cyl(mat, c, x, y, z, r, h, rx, rz, kind = 'cyl') { pose(x, y, z, r * 2, h, r * 2, 0, rx, rz); emit(T[kind === 'cyl' && r < 0.08 ? 'pin' : kind], mat, c); },
    ball(mat, c, x, y, z, rx, ry = rx, rz = rx, yaw) { pose(x, y, z, rx * 2, ry * 2, rz * 2, yaw); const r = Math.max(rx, ry, rz); emit(T[r < 0.06 ? 'pea' : r < 0.2 ? 'bead' : 'ball'], mat, c); },
    ring(mat, c, x, y, z, r, ry, rx) { pose(x, y, z, r * 2, r * 2, r * 2, ry, rx); emit(T.ring, mat, c); },
    // a rod between two points
    rod(mat, c, a, b, r = 0.02) {
      q0.fromArray(a); q1.fromArray(b); const d = q1.clone().sub(q0), l = d.length();
      o.position.copy(q0).addScaledVector(d, 0.5); o.quaternion.setFromUnitVectors(UP, d.normalize()); o.scale.set(r * 2, l, r * 2); o.updateMatrix(); emit(r < 0.0145 ? T.thin : T.tube, mat, c);
    },
    wire(a, b, sag = 0.2, r = 0.012, c = 0x0c0e0e, n = 5) {
      let p = a;
      for (let i = 1; i <= n; i++) { const u = i / n, s = sag * 4 * u * (1 - u), q = a.map((k, j) => k + (b[j] - k) * u - (j === 1 ? s : 0)); K.rod(M.matte, c, p, q, r); p = q; }
    },
    // free quad a b c d, counter-clockwise from the front
    quad(mat, c, a, b, cc, d, uv) {
      const P = [a, b, cc, a, cc, d].flat();
      q0.fromArray(b).sub(v.fromArray(a)); q1.fromArray(d).sub(v.fromArray(a)); const n = q0.clone().cross(q1).normalize();
      o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1); o.updateMatrix();
      emit({ p: P, n: [n, n, n, n, n, n].flatMap((k) => [k.x, k.y, k.z]), uv: [0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1] }, mat, c, uv);
    },
    // an upright sheet cut into cells, so baked light has vertices to live on
    sheet(mat, c, x, y, z, w, h, ry, rx, cell = 0.45) {
      const nx = Math.max(1, Math.round(w / cell)), ny = Math.max(1, Math.round(h / cell));
      const g = { p: [], n: [], uv: [] };
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const x0 = i / nx - 0.5, x1 = (i + 1) / nx - 0.5, y0 = j / ny - 0.5, y1 = (j + 1) / ny - 0.5;
        for (const [a, b] of [[x0, y0], [x1, y0], [x1, y1], [x0, y0], [x1, y1], [x0, y1]]) { g.p.push(a, b, 0); g.n.push(0, 0, 1); g.uv.push(a + 0.5, b + 0.5); }
      }
      pose(x, y, z, w, h, 1, ry, rx); emit(g, mat, c);
    },
    // a picture from the atlas on a plane: lit = glows by itself
    pic(id, draw, px, py, x, y, z, w, h, ry, { lit = true, tint = 0xffffff, dim = 1, flat = 0x8a7a5c } = {}) {
      const uv = atlas.cell(id, px, py, draw);
      const c = C(HEADLESS ? flat : tint).multiplyScalar(dim);
      K.plane(lit ? M.screen : M.paint, c, x, y, z, w, h, ry, 0, uv);
    },
    // board with lettering on one or both faces. kind: neon | box (light box) | paint
    sign(text, { x, y, z, w, h, ry = 0, kind = 'paint', fg = '#efe3c8', bg = '#233026', both = false, d = 0.08, vertical = h > w, case: cs = 0x15191a, light = 0.55 }) {
      const s = Math.min(200, 180 / Math.min(w, h), 480 / Math.max(w, h)), px = Math.round(w * s), py = Math.round(h * s);
      const draw = kind === 'neon' ? neonText(text, fg, vertical) : /^[ -~]+$/.test(text) ? latinText(text, fg, bg) : signText(text, fg, bg, vertical);
      const id = `${text}|${fg}|${bg}|${kind}|${px}x${py}`;
      K.box(M.metal, cs, x, y, z, w, h, d, ry);
      const nx = Math.sin(ry), nz = Math.cos(ry), e = d / 2 + 0.006, flat = parseInt((kind === 'neon' ? fg : bg).slice(1), 16);
      const opt = { lit: kind !== 'paint', dim: kind === 'neon' ? 1.5 : 1, flat };
      K.pic(id, draw, px, py, x + nx * e, y, z + nz * e, w - 0.03, h - 0.03, ry, opt);
      if (both) K.pic(id, draw, px, py, x - nx * e, y, z - nz * e, w - 0.03, h - 0.03, ry + Math.PI, opt);
      if (kind !== 'paint') {
        const col = kind === 'neon' ? fg : bg;
        const lc = C(parseInt(col.slice(1), 16));
        for (const s2 of both ? [1, -1] : [1]) K.lamp(x + nx * 0.5 * s2, y, z + nz * 0.5 * s2, lc, light, 4.2);
        K.streak(x + nx * 0.1, y, z + nz * 0.1, lc, Math.max(w, 0.35) * 0.8, kind === 'neon' ? 0.75 : 0.4);
        K.halo(x + nx * 0.12, y, z + nz * 0.12, Math.max(w, h) * 1.5, lc, 0.12);
      }
    },
    lamp(x, y, z, c, i = 1, range = 5) { const p = world(x, y, z), k = (c?.isColor ? c.clone() : C(c)); lamps.push([p.x, p.y, p.z, k.r * i, k.g * i, k.b * i, range]); },
    halo(x, y, z, size, c, a = 0.35) { const p = world(x, y, z), k = (c?.isColor ? c : C(c)); haloes.push([p.x, p.y, p.z, size, k.r * a, k.g * a, k.b * a]); },
    // a light mirrored in the wet ground, drawn as a streak toward the viewer
    streak(x, y, z, c, w = 0.4, a = 0.6) { const p = world(x, y, z), k = (c?.isColor ? c : C(c)); streaks.push([p.x, p.y, p.z, w, k.r * a, k.g * a, k.b * a]); },
    // additive light pool lying on a surface: rx -PI/2 = on the ground
    pool(x, y, z, w, h, c, a = 0.25, ry = 0, rx = -Math.PI / 2) { const k = (c?.isColor ? c.clone() : C(c)).multiplyScalar(a); K.plane(M.pool, k, x, y, z, w, h, ry, rx); },
    steam(x, y, z, n = 6, size = 0.5, rise = 1.6, c = 0xb8b0a0, a = 0.2) { const p = world(x, y, z), k = C(c); for (let i = 0; i < n; i++) puffs.push([p.x, p.y, p.z, i / n + rnd() * 0.08, size * (0.8 + rnd() * 0.5), rise * (0.8 + rnd() * 0.4), k.r, k.g, k.b, a]); },
    drip(x, y, z) { const p = world(x, y, z), g = world(x, 0, z).y; drips.push([p.x, p.y, p.z, p.y - g, rnd(), 1.1 + rnd() * 1.7]); },
    // a bare bulb with everything that belongs to it
    bulb(x, y, z, { c = 0xffc680, i = 0.9, range = 4.5, r = 0.045, halo = 0.9, shade = 0 } = {}) {
      K.ball(M.glow, C(c).multiplyScalar(2.2), x, y, z, r, r * 1.25); K.cyl(M.matte, 0x14100c, x, y + r * 1.9, z, 0.022, 0.07, 0, 0, 'tube');
      if (shade) K.cyl(M.cloth, shade, x, y + 0.07, z, 0.2, 0.16, 0, 0, 'cone');
      K.lamp(x, y, z, c, i, range); K.halo(x, y, z, halo, c, 0.42); K.streak(x, y, z, c, 0.22, 0.6);
    },
    // solid for the walker, in the current frame
    solid(x, z, hx, hz, h = 1, y = 0) { // quarter turns are baked in, so rotY stays 0
      const p = world(x, y + h / 2, z), turned = Math.abs(Math.sin(yawNow())) > 0.5;
      colliders.push({ type: 'box', center: [p.x, p.y, p.z], half: turned ? [hz, h / 2, hx] : [hx, h / 2, hz], rotY: 0 });
    },
    person(x, z, yaw, act, look = {}, extra = {}) { const p = world(x, 0, z); locals.push({ pos: [p.x, p.y, p.z], yaw: yawNow() + yaw, act, look, ...extra }); },
    walk(x0, x1, z0, z1, y = SW) { walkRects.push([x0, x1, z0, z1, y]); },
    flush(group, prefix) {
      for (const [mat, b] of buckets) {
        const g = new THREE.BufferGeometry(), n = b.p.length / 3, tile = mat.userData.tile;
        if (tile) for (let i = 0; i < n; i++) { // textured walls: uv from the world, so blocks run through
          const [x, y, z] = [b.p[i * 3], b.p[i * 3 + 1], b.p[i * 3 + 2]], ax = Math.abs(b.n[i * 3]), ay = Math.abs(b.n[i * 3 + 1]), az = Math.abs(b.n[i * 3 + 2]);
          b.uv[i * 2] = (ax > az && ax > ay ? z : x) / tile; b.uv[i * 2 + 1] = (ay > ax && ay > az ? z : y) / tile;
        }
        g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3));
        if (mat.userData.lit) g.setAttribute('lit', new THREE.BufferAttribute(bake(b, lamps, mat.side === THREE.DoubleSide), 3));
        g.computeBoundingSphere(); g.computeBoundingBox();
        const mesh = new THREE.Mesh(g, mat); mesh.name = `${prefix}.${mat.name}`; mesh.matrixAutoUpdate = false; mesh.renderOrder = mat === M.pool ? 2 : 0;
        group.add(mesh);
      }
      buckets.clear();
      for (const m of [streakMesh(THREE, streaks), haloMesh(THREE, haloes), steamMesh(THREE, puffs, uT), dripMesh(THREE, drips, uT)]) if (m) { m.name = `${prefix}.${m.name}`; m.frustumCulled = false; m.matrixAutoUpdate = false; group.add(m); }
      atlas.done();
    },
    walkable() {
      const positions = new Float32Array(walkRects.length * 12), indices = new Uint32Array(walkRects.length * 6);
      walkRects.forEach(([x0, x1, z0, z1, y], i) => { positions.set([x0, y, z0, x0, y, z1, x1, y, z1, x1, y, z0], i * 12); const k = i * 4; indices.set([k, k + 1, k + 2, k, k + 2, k + 3], i * 6); });
      return { positions, indices };
    },
  };
  return K;
}

// Sum of the lamps at every vertex: soft falloff to zero at `range`, a wrap term so the far side is not black.
function bake(b, lamps, twoSided) {
  const n = b.p.length / 3, out = new Float32Array(n * 3), cells = new Map(), S = 6, key = (x, z) => (Math.floor(x / S) + 100) * 1000 + Math.floor(z / S) + 100;
  for (const l of lamps) for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) { const k = key(l[0] + dx * S, l[2] + dz * S); (cells.get(k) ?? cells.set(k, []).get(k)).push(l); }
  for (let i = 0; i < n; i++) {
    const x = b.p[i * 3], y = b.p[i * 3 + 1], z = b.p[i * 3 + 2];
    for (const [lx, ly, lz, r, g, bl, R] of cells.get(key(x, z)) ?? []) {
      const dx = lx - x, dy = ly - y, dz = lz - z, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 >= R * R) continue;
      const d = Math.sqrt(d2) + 1e-4; let nl = (dx * b.n[i * 3] + dy * b.n[i * 3 + 1] + dz * b.n[i * 3 + 2]) / d;
      if (twoSided) nl = Math.abs(nl) * 0.8 + 0.2;
      const f = Math.max(0.06, (nl + 0.2) / 1.2) * (1 - d2 / (R * R)) ** 2 * Math.min(2.2, 1 / (0.35 + 0.55 * d2));
      out[i * 3] += r * f; out[i * 3 + 1] += g * f; out[i * 3 + 2] += bl * f;
    }
  }
  return out;
}

// Shelf-packed canvas shared by every sign and picture; repainted once the sign font has arrived.
function makeAtlas(THREE) {
  const W = 4096, H = 2048, cells = new Map(), rows = [{ x: 0, y: 0, h: 480 }, { x: 0, y: 488, h: 360 }]; // tall shelves first: blade signs and doors
  if (HEADLESS) return { tex: null, cell: () => null, done() {}, cells };
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d'), tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const paint = ({ x, y, w, h, draw }) => { c.save(); c.beginPath(); c.rect(x - 2, y - 2, w + 4, h + 4); c.clip(); c.translate(x, y); draw(c, w, h); c.restore(); };
  return {
    tex, cells,
    cell(id, w, h, draw) {
      let k = cells.get(id);
      if (!k) {
        let r = rows.find((q) => q.h >= h && q.h < h * 1.3 + 8 && q.x + w + 8 <= W); // first shelf of about the right height
        if (!r) { const y = rows.reduce((m, q) => m + q.h + 8, 0); if (y + h + 8 > H) r = rows.find((q) => q.h >= h && q.x + w + 8 <= W); else rows.push(r = { x: 0, y, h }); if (!r) { console.warn('lanes atlas full', id); return [0, 0, 0.001, 0.001]; } }
        k = { x: r.x + 4, y: r.y + 4, w, h, draw }; cells.set(id, k); r.x += w + 8;
      }
      return [(k.x + 1) / W, 1 - (k.y + k.h - 1) / H, (k.x + k.w - 1) / W, 1 - (k.y + 1) / H];
    },
    done() {
      const all = () => { cells.forEach(paint); tex.needsUpdate = true; };
      all();
      if (typeof FontFace !== 'undefined') new FontFace('WingKeeSign', `url(${new URL('../assets/fonts/wk-sign.woff2', import.meta.url).href})`).load().then((f) => { document.fonts.add(f); all(); }, () => {});
    },
  };
}

// ---------- shader-only things ----------
// Low eye only: from the film cameras (3.4 m and up) these fade out, so the shots keep their look.
const LOW = 'float low = 1.0 - smoothstep(2.6, 3.3, cameraPosition.y);';
const OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n'; // includes are only seen at the start of a line
function quads(THREE, rows, attrs) {
  if (!rows.length) return null;
  const g = new THREE.BufferGeometry(), n = rows.length, idx = [], corner = [];
  for (let i = 0; i < n; i++) { corner.push(-1, -1, 1, -1, 1, 1, -1, 1); idx.push(...[0, 1, 2, 0, 2, 3].map((k) => i * 4 + k)); }
  g.setIndex(idx); g.setAttribute('corner', new THREE.Float32BufferAttribute(corner, 2));
  let off = 0;
  for (const [name, size] of attrs) { const a = []; for (const r of rows) for (let k = 0; k < 4; k++) a.push(...r.slice(off, off + size)); g.setAttribute(name, new THREE.Float32BufferAttribute(a, size)); off += size; }
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(20, 0, 40), 120);
  return g;
}
const fx = (THREE, name, uniforms, vertexShader, fragmentShader, blending = THREE.AdditiveBlending) =>
  new THREE.ShaderMaterial({ name, uniforms, vertexShader, fragmentShader, transparent: true, depthWrite: false, blending, side: THREE.DoubleSide });
function streakMesh(THREE, rows) {
  const g = quads(THREE, rows, [['position', 3], ['wide', 1], ['tint', 3]]); if (!g) return null;
  const m = new THREE.Mesh(g, fx(THREE, 'streaks', {}, `
    attribute vec2 corner; attribute float wide; attribute vec3 tint; varying vec2 vC; varying vec3 vT; varying vec3 vP;
    void main() { ${LOW}
      const float G = 0.172; vec3 e = cameraPosition; vec2 d = position.xz - e.xz; float D = max(length(d), 0.3); vec2 u = d / D;
      float h = max(position.y - G, 0.2), k = max(e.y - G, 0.3);
      float a = D * k / (k + h * 1.9), b = D * k / (k + h * 0.45); // the mirror point, smeared along the line of sight
      float s = mix(a, b, corner.y * 0.5 + 0.5);
      vec3 p = vec3(e.x + u.x * s, G, e.z + u.y * s) + vec3(-u.y, 0.0, u.x) * corner.x * wide * (0.35 + 0.65 * s / D);
      vC = corner; vP = p; vT = tint * low * (1.0 - smoothstep(16.0, 34.0, D));
      gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`, `
    varying vec2 vC; varying vec3 vT; varying vec3 vP;
    float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); vec4 h = fract(sin(vec4(dot(i, vec2(127.1, 311.7)), dot(i + vec2(1, 0), vec2(127.1, 311.7)), dot(i + vec2(0, 1), vec2(127.1, 311.7)), dot(i + vec2(1, 1), vec2(127.1, 311.7)))) * 43758.5453); return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y); }
    void main() { float wet = 0.3 + 1.1 * smoothstep(0.35, 0.75, n(vP.xz * 1.7)); wet *= 0.6 + 0.6 * n(vP.xz * 11.0);
      float a = pow(1.0 - vC.x * vC.x, 1.6) * smoothstep(-1.0, -0.2, vC.y) * (1.0 - smoothstep(0.3, 1.0, vC.y));
      gl_FragColor = vec4(vT * a * wet, 1.0); ${OUT} }`));
  m.name = 'streaks'; m.renderOrder = 3; return m;
}
function haloMesh(THREE, rows) {
  const g = quads(THREE, rows, [['position', 3], ['size', 1], ['tint', 3]]); if (!g) return null;
  const m = new THREE.Mesh(g, fx(THREE, 'halos', {}, `
    attribute vec2 corner; attribute float size; attribute vec3 tint; varying vec2 vC; varying vec3 vT;
    void main() { ${LOW} vec4 p = viewMatrix * vec4(position, 1.0); p.z += min(0.25, -p.z * 0.3); p.xy += corner * size * 0.5; vC = corner; vT = tint * low * smoothstep(0.4, 1.6, -p.z); gl_Position = projectionMatrix * p; }`, `
    varying vec2 vC; varying vec3 vT; void main() { float r = dot(vC, vC); if (r > 1.0) discard; float a = exp(-3.5 * r) * (1.0 - r) * (1.0 - r); gl_FragColor = vec4(vT * a, 1.0); ${OUT} }`));
  m.name = 'halos'; m.renderOrder = 4; return m;
}
function steamMesh(THREE, rows, uT) {
  const g = quads(THREE, rows, [['position', 3], ['phase', 1], ['size', 1], ['rise', 1], ['tint', 3], ['dens', 1]]); if (!g) return null;
  const m = new THREE.Mesh(g, fx(THREE, 'steam', { t: uT }, `
    attribute vec2 corner; attribute float phase, size, rise, dens; attribute vec3 tint; uniform float t; varying vec2 vC; varying vec4 vT; varying float vS;
    void main() { float q = fract(t * 0.22 + phase), w = phase * 40.0; vec3 c = position + vec3(0.16 * sin(w + t * 0.7) * q, q * rise, 0.16 * cos(w * 1.7 + t * 0.5) * q);
      vec4 p = viewMatrix * vec4(c, 1.0); p.xy += corner * size * (0.3 + 0.9 * q); vC = corner; vS = w; vT = vec4(tint, dens * smoothstep(0.0, 0.15, q) * (1.0 - q) * (1.0 - q) * smoothstep(0.5, 1.6, -p.z)); gl_Position = projectionMatrix * p; }`, `
    varying vec2 vC; varying vec4 vT; varying float vS;
    void main() { float r = dot(vC, vC); if (r > 1.0) discard; float k = 0.75 + 0.25 * sin(vC.x * 5.0 + vS) * sin(vC.y * 6.0 + vS * 1.3); gl_FragColor = vec4(vT.rgb, vT.a * k * (1.0 - r) * (1.0 - r)); ${OUT} }`, THREE.NormalBlending));
  m.name = 'steam'; m.renderOrder = 5; return m;
}
function dripMesh(THREE, rows, uT) {
  const g = quads(THREE, rows, [['position', 3], ['fall', 1], ['phase', 1], ['period', 1]]); if (!g) return null;
  const m = new THREE.Mesh(g, fx(THREE, 'drips', { t: uT }, `
    attribute vec2 corner; attribute float fall, phase, period; uniform float t; varying float vA; varying vec2 vC;
    void main() { float q = fract(t / period + phase) * period, y = 4.9 * q * q; vC = corner; vA = y < fall ? 0.7 : 0.0; vec3 c = position; c.y -= y;
      vec4 p = viewMatrix * vec4(c, 1.0); p.xy += corner * vec2(0.006, 0.02 + 0.05 * q); gl_Position = projectionMatrix * p; }`, `
    varying float vA; varying vec2 vC; void main() { gl_FragColor = vec4(vec3(0.5, 0.62, 0.66) * vA * (1.0 - vC.x * vC.x), 1.0); ${OUT} }`));
  m.name = 'drips'; return m;
}
