// place-lanes-kit: what the lanes are built with. One batcher (a mesh per material for the whole place), a sign atlas,
// lamplight baked into the vertices, and four tiny shaders that need no Light objects: wet-ground streaks, halos,
// steam and drips. Everything is placed in local frames: +z out of the wall, +x along it, y 0 on the ground there.
//
// Lamplight: K.lamp() only records a lamp. At flush every vertex of a "lit" material gets the sum of the lamps near it
// as a `lit` attribute, and the shader adds albedo * lit to the emitted light. PointLights would cost every material in
// the scene; these cost nothing.
import { signText } from './crossing.js';
import { WALKING, SHADED, glowBlend, signFont } from './walking.js';
import { streakShaders, streakBlend, WET_NOW } from './wet-streaks.js';
import { grimeOn } from './grime-walk.js';
import { signScale } from '../quality.js';
import { hang } from '../actors/cloth-wind.js';
import { wallMaps, wallMaterial, bakeWalls, billsTexture, BILL } from './place-lanes-walls.js';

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
// squared granite blocks with dark joints. Tile = 3.2 m.
const drawStone = (c, w, h) => {
  const r = rng32(17);
  c.fillStyle = '#4c4a44'; c.fillRect(0, 0, w, h);
  const bh = h / 8;
  for (let j = 0; j < 8; j++) for (let i = -1; i < 4; i++) {
    const bw = w / 4, x = i * bw + (j % 2) * bw / 2, v = 140 + r() * 62 | 0;
    c.fillStyle = `rgb(${v},${v - 4},${v - 14})`; c.fillRect(x + 2, j * bh + 2, bw - 4, bh - 4);
    for (let k = 0; k < 16; k++) { const q = r() < 0.5 ? 40 : 230; c.fillStyle = `rgba(${q},${q},${q - 8},0.07)`; c.fillRect(x + r() * bw, j * bh + r() * bh, 1 + r() * 3, 1 + r() * 3); }
  }
  for (let i = 0; i < 34; i++) { const x = r() * w, y = r() * h, l = 40 + r() * 160, g = c.createLinearGradient(0, y, 0, y + l); g.addColorStop(0, 'rgba(26,34,28,0)'); g.addColorStop(0.25, 'rgba(26,34,28,0.07)'); g.addColorStop(1, 'rgba(26,34,28,0)'); c.fillStyle = g; const sw = 14 + r() * 40; for (let k = 0; k < 4; k++) c.fillRect(x + k * sw * 0.12, y, sw * (1 - k * 0.24), l); }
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

// outline of a sheet of paper with ragged edges and sometimes a missing corner
function torn(c, x, y, w, h, r, k = 0.05) {
  const p = [], n = 9, m = Math.min(w, h) * k * 0.35, cut = r() < 0.7 ? Math.floor(r() * 4) : -1, q = Math.min(w, h) * k * 2.4;
  const cs = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
  for (let e = 0; e < 4; e++) { const [a, b] = [cs[e], cs[(e + 1) % 4]], L = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let i = 0; i < n; i++) { let u = i / n; if (e === cut) u = Math.max(u, q / L); if ((e + 1) % 4 === cut) u = Math.min(u, 1 - q / L); p.push([a[0] + (b[0] - a[0]) * u + (r() - 0.5) * m, a[1] + (b[1] - a[1]) * u + (r() - 0.5) * m]); } }
  c.beginPath(); p.forEach(([a, b], i) => c[i ? 'lineTo' : 'moveTo'](a, b)); c.closePath();
}
// one printed bill in two or three inks on cheap paper
function sheet(c, x, y, w, h, kind, r) {
  const F = '"WingKeeSign",sans-serif', T = (s, u, v, px, col) => { c.fillStyle = col; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `700 ${px}px ${F}`; c.fillText(s, x + w * u, y + h * v); };
  const box = (u, v, a, b, col) => { c.fillStyle = col; c.fillRect(x + w * u, y + h * v, w * a, h * b); };
  c.save(); torn(c, x, y, w, h, r, 0.05); c.clip();
  if (kind % 4 === 0) { // tea: a caddy on a sunburst
    box(0, 0, 1, 1, '#c9b48a'); c.fillStyle = '#b06a3c'; for (let i = 0; i < 16; i += 2) { const a = i * Math.PI / 8; c.beginPath(); c.moveTo(x + w / 2, y + h * 0.45); c.lineTo(x + w / 2 + Math.cos(a) * h, y + h * 0.45 + Math.sin(a) * h); c.lineTo(x + w / 2 + Math.cos(a + 0.39) * h, y + h * 0.45 + Math.sin(a + 0.39) * h); c.fill(); }
    box(0.3, 0.27, 0.4, 0.38, '#2c4f47'); box(0.34, 0.21, 0.32, 0.06, '#234039'); box(0.36, 0.34, 0.28, 0.24, '#e6d6a8'); T('茶', 0.5, 0.465, h * 0.17, '#7e2a1c'); box(0, 0.76, 1, 0.24, '#7e2a1c'); T('香茶', 0.5, 0.885, h * 0.15, '#ecdcae');
  } else if (kind % 4 === 1) { // steamer line
    box(0, 0, 1, 1, '#d2c6a6'); box(0.07, 0.05, 0.86, 0.63, '#49767a'); c.fillStyle = '#e3cf96'; c.beginPath(); c.arc(x + w * 0.7, y + h * 0.22, w * 0.11, 0, 7); c.fill(); box(0.07, 0.52, 0.86, 0.16, '#24474f');
    c.fillStyle = '#2a2622'; c.beginPath(); c.moveTo(x + w * 0.14, y + h * 0.44); c.lineTo(x + w * 0.88, y + h * 0.42); c.lineTo(x + w * 0.78, y + h * 0.55); c.lineTo(x + w * 0.2, y + h * 0.55); c.fill(); box(0.3, 0.36, 0.42, 0.075, '#e6dcc0'); box(0.42, 0.24, 0.07, 0.13, '#9a3826'); box(0.56, 0.24, 0.07, 0.13, '#9a3826'); T('海晶輪', 0.5, 0.8, h * 0.13, '#7e2a1c'); box(0.2, 0.91, 0.6, 0.02, '#5a5444');
  } else if (kind % 4 === 2) { // notice in columns
    box(0, 0, 1, 1, '#cdbf9c'); c.strokeStyle = '#7e2a1c'; c.lineWidth = Math.max(1.5, w * 0.025); c.strokeRect(x + w * 0.07, y + h * 0.05, w * 0.86, h * 0.9); [...'大平賣'].forEach((q, i) => T(q, 0.74, 0.2 + i * 0.25, h * 0.19, '#7e2a1c'));
    const NOTE = [...'新記菜油香茶米酒大場各國貨票五地日日平安']; for (let k = 0; k < 3; k++) for (let i = 0; i < 8 - k; i++) T(NOTE[(k * 8 + i) % NOTE.length], 0.5 - k * 0.15, 0.17 + i * 0.094, h * 0.07, 'rgba(46,38,30,0.85)');
  } else { // rice wine
    box(0, 0, 1, 1, '#a8482e'); box(0.06, 0.04, 0.88, 0.92, '#d9c48e'); box(0.1, 0.07, 0.8, 0.6, '#8f3a26'); c.fillStyle = '#e9dcae'; c.beginPath(); c.ellipse(x + w * 0.5, y + h * 0.47, w * 0.17, h * 0.17, 0, 0, 7); c.fill(); box(0.44, 0.17, 0.12, 0.16, '#e9dcae'); box(0.42, 0.14, 0.16, 0.05, '#2c4f47'); T('酒', 0.5, 0.48, h * 0.14, '#2a2622'); T('珠記米酒', 0.5, 0.82, w * 0.19, '#7e2a1c');
  }
  for (let k = 0; k < 10; k++) blot(c, x + r() * w, y + r() * h, w * (0.1 + r() * 0.3), '70,62,46', 0.28); c.strokeStyle = 'rgba(255,250,230,0.18)'; c.lineWidth = 1; for (let k = 1; k < 3; k++) { c.beginPath(); c.moveTo(x, y + h * k / 3 + r() * 6); c.lineTo(x + w, y + h * k / 3 + r() * 6); c.stroke(); }
  c.restore();
}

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
  // what an old mirror on the barber's wall gives back: the wall across the alley in the dusk, its lamps, a shutter, the wet stones, somebody passing
  mirror: (c, w, h) => {
    const r = rng32(77), box = (x, y, bw, bh, col) => { c.fillStyle = col; c.fillRect(x * w, y * h, bw * w, bh * h); };
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#8a8c72'); g.addColorStop(0.55, '#b09a70'); g.addColorStop(1, '#4c4434'); c.fillStyle = g; c.fillRect(0, 0, w, h); c.filter = 'blur(2px)'; // across the alley, a little out of focus
    for (let i = 0; i < 90; i++) { c.fillStyle = `rgba(${r() < 0.5 ? '30,26,18' : '190,175,140'},${0.04 + r() * 0.07})`; c.beginPath(); c.ellipse(r() * w, r() * h * 0.75, 4 + r() * 18, 3 + r() * 9, 0, 0, 7); c.fill(); } // damp in the limewash
    box(0, 0.64, 1, 0.16, '#33463f'); box(0, 0.8, 1, 0.2, '#242520'); // dado and ground
    box(0.06, 0.2, 0.26, 0.6, '#283330'); for (let i = 0; i < 11; i++) box(0.07, 0.23 + i * 0.05, 0.24, 0.012, 'rgba(150,165,150,0.35)'); // shutter
    box(0.62, 0.26, 0.17, 0.54, '#2a1a10'); box(0.64, 0.29, 0.13, 0.5, '#c58a48'); for (let i = 0; i < 7; i++) box(0.645 + i * 0.018, 0.29, 0.006, 0.5, 'rgba(60,30,12,0.55)'); // lit doorway with a bead curtain
    box(0.4, 0.14, 0.09, 0.34, '#6e231c'); for (let i = 0; i < 3; i++) box(0.424, 0.18 + i * 0.095, 0.042, 0.065, 'rgba(236,205,140,0.75)'); // hanging board
    box(0.86, 0, 0.018, 0.8, '#2b2d28'); box(0, 0.1, 1, 0.012, '#2a2c28'); // pipe and a wire
    for (let i = 0; i < 26; i++) box(r() * 0.96, 0.82 + r() * 0.16, 0.015 + r() * 0.05, 0.008, `rgba(${r() < 0.5 ? '240,180,100' : '120,190,200'},${0.15 + r() * 0.3})`); // shine on the stones
    c.fillStyle = 'rgba(20,20,20,0.85)'; c.beginPath(); c.ellipse(w * 0.54, h * 0.47, w * 0.085, h * 0.07, 0, Math.PI, 0); c.fill(); c.fillRect(w * 0.537, h * 0.46, 2, h * 0.1); c.beginPath(); c.roundRect(w * 0.51, h * 0.52, w * 0.06, h * 0.25, 9); c.fill(); box(0.518, 0.75, 0.016, 0.12, '#151515'); box(0.547, 0.75, 0.016, 0.11, '#151515');
    c.filter = 'blur(0.8px)'; // near the glass: the man in the chair under his sheet, and the barber bent to him
    const oval = (x, y, rx, ry, col) => { c.fillStyle = col; c.beginPath(); c.ellipse(x * w, y * h, rx * w, ry * h, 0, 0, 7); c.fill(); };
    oval(0.43, 1.02, 0.17, 0.33, '#d9d6c6'); oval(0.43, 0.63, 0.052, 0.098, '#b98a68'); oval(0.43, 0.575, 0.058, 0.065, '#1d1814'); oval(0.412, 0.64, 0.008, 0.008, '#33241a'); oval(0.45, 0.64, 0.008, 0.008, '#33241a');
    oval(0.6, 0.86, 0.085, 0.36, '#c9cdc2'); oval(0.575, 0.45, 0.044, 0.083, '#a87c5c'); oval(0.578, 0.41, 0.05, 0.055, '#56524a'); c.strokeStyle = '#c9cdc2'; c.lineWidth = w * 0.035; c.lineCap = 'round'; c.beginPath(); c.moveTo(w * 0.58, h * 0.62); c.lineTo(w * 0.5, h * 0.6); c.lineTo(w * 0.475, h * 0.55); c.stroke();
    c.filter = 'none';
    blot(c, w * 0.34, h * 0.13, w * 0.13, '255,214,150', 0.8); blot(c, w * 0.34, h * 0.13, 5, '255,248,225', 1); blot(c, w * 0.93, h * 0.3, w * 0.07, '255,200,130', 0.7); blot(c, w * 0.705, h * 0.5, w * 0.16, '255,170,90', 0.35);
    const s = c.createLinearGradient(0, h, w, 0); s.addColorStop(0.3, 'rgba(210,225,225,0)'); s.addColorStop(0.42, 'rgba(210,225,225,0.16)'); s.addColorStop(0.5, 'rgba(210,225,225,0.03)'); s.addColorStop(0.56, 'rgba(210,225,225,0.1)'); s.addColorStop(0.62, 'rgba(210,225,225,0)'); c.fillStyle = s; c.fillRect(0, 0, w, h); // the glass itself
    for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]]) blot(c, x * w, y * h, w * 0.2, '40,32,18', 0.7); // silvering gone at the corners
    c.strokeStyle = 'rgba(225,235,230,0.45)'; c.lineWidth = 2; c.strokeRect(5, 5, w - 10, h - 10); // bevel
  },
  // on foot, the room behind a bead curtain: walls running back to a far one, boards, a table with its flask and cups, somebody at it, a clock, photographs
  home: (tone) => (c, w, h) => {
    const r = rng32(tone * 31 + 5), X = (x) => x * w, Y = (y) => y * h;
    const poly = (col, pts) => { c.fillStyle = col; c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(X(x), Y(y)) : c.moveTo(X(x), Y(y)))); c.fill(); };
    const oval = (x, y, rx, ry, col) => { c.fillStyle = col; c.beginPath(); c.ellipse(X(x), Y(y), X(rx), Y(ry), 0, 0, 7); c.fill(); };
    const wall = ['#b98a50', '#9a9a6c', '#b07c58'][r() * 3 | 0], g = c.createLinearGradient(0, 0, 0, h);
    c.fillStyle = wall; c.fillRect(0, 0, w, h); c.filter = 'blur(1.2px)';
    poly('rgba(40,22,10,0.55)', [[0, 0], [0.22, 0.17], [0.22, 0.7], [0, 0.92]]); poly('rgba(40,22,10,0.35)', [[1, 0], [0.8, 0.17], [0.8, 0.7], [1, 0.92]]); poly('rgba(24,14,8,0.6)', [[0, 0], [1, 0], [0.8, 0.17], [0.22, 0.17]]);
    poly('#4a2e1a', [[0, 0.92], [0.22, 0.7], [0.8, 0.7], [1, 0.92], [1, 1], [0, 1]]); for (let i = 0; i <= 6; i++) { c.strokeStyle = 'rgba(16,8,4,0.6)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(X(0.22 + i * 0.097), Y(0.7)); c.lineTo(X(-0.25 + i * 0.25), Y(1)); c.stroke(); }
    poly('rgba(50,34,20,0.5)', [[0.22, 0.56], [0.8, 0.56], [0.8, 0.7], [0.22, 0.7]]); // dado on the far wall
    for (let i = 0; i < 2 + (r() * 2 | 0); i++) { const x = 0.28 + i * 0.13, y = 0.29 + r() * 0.04; poly('#2c1a0e', [[x, y], [x + 0.1, y], [x + 0.1, y + 0.07], [x, y + 0.07]]); poly('#cdbd98', [[x + 0.012, y + 0.008], [x + 0.088, y + 0.008], [x + 0.088, y + 0.062], [x + 0.012, y + 0.062]]); oval(x + 0.05, y + 0.033, 0.018, 0.015, '#5a4632'); }
    oval(0.69, 0.29, 0.065, 0.033, '#2c1a0e'); oval(0.69, 0.29, 0.05, 0.026, '#e8ddc0'); c.strokeStyle = '#2c1a0e'; c.beginPath(); c.moveTo(X(0.69), Y(0.272)); c.lineTo(X(0.69), Y(0.29)); c.lineTo(X(0.715), Y(0.296)); c.stroke();
    poly('#3a2212', [[0.5, 0.47], [0.78, 0.47], [0.78, 0.485], [0.5, 0.485]]); for (let x = 0.52; x < 0.76; x += 0.055 + r() * 0.02) { const t = 0.02 + r() * 0.025; oval(x, 0.47 - t, 0.022, t, ['#7a4028', '#3c5a48', '#b09a68', '#4a5468'][r() * 4 | 0]); oval(x - 0.007, 0.465 - t, 0.005, t * 0.6, 'rgba(255,230,180,0.5)'); }
    const coat = [['#56687a', '#232c36'], ['#7a4640', '#331a18'], ['#667456', '#2a3224']][r() * 3 | 0], hair = r() < 0.4 ? ['#8e8880', '#4a4640'] : ['#362c26', '#100c0a'];
    const lit = (x0, x1, [a, b]) => { const l = c.createLinearGradient(X(x0), 0, X(x1), 0); l.addColorStop(0, b); l.addColorStop(1, a); return l; }; // the lamp is to the right of them
    const path = (col, x, y, to) => { c.fillStyle = col; c.beginPath(); c.moveTo(X(x), Y(y)); for (const q of to) q.length > 2 ? c.bezierCurveTo(...q.map((v, i) => (i % 2 ? Y(v) : X(v)))) : c.lineTo(X(q[0]), Y(q[1])); c.fill(); };
    oval(0.38, 0.835, 0.14, 0.014, 'rgba(10,6,2,0.55)'); // somebody at supper on a stool, back half turned to the door
    for (const x of [0.29, 0.42]) poly('#2a170a', [[x, 0.72], [x + 0.022, 0.72], [x + 0.016, 0.83], [x - 0.004, 0.83]]); poly('#2a170a', [[0.3, 0.775], [0.43, 0.775], [0.43, 0.787], [0.3, 0.787]]); poly('#4a2a12', [[0.27, 0.71], [0.46, 0.71], [0.46, 0.73], [0.27, 0.73]]);
    path('#201a18', 0.3, 0.68, [[0.48, 0.68], [0.505, 0.71], [0.5, 0.825], [0.465, 0.825], [0.46, 0.73], [0.33, 0.72]]); poly('#0e0a08', [[0.462, 0.82], [0.52, 0.825], [0.52, 0.838], [0.462, 0.836]]); // the near leg, bent
    path(lit(0.27, 0.47, coat), 0.292, 0.715, [[0.262, 0.64, 0.268, 0.565, 0.335, 0.54], [0.36, 0.532, 0.39, 0.532, 0.41, 0.545], [0.47, 0.565, 0.462, 0.65, 0.445, 0.715]]);
    c.strokeStyle = 'rgba(12,8,6,0.35)'; c.lineWidth = w * 0.012; c.beginPath(); c.moveTo(X(0.322), Y(0.585)); c.quadraticCurveTo(X(0.318), Y(0.66), X(0.34), Y(0.705)); c.stroke(); // the fold under the arm
    c.strokeStyle = lit(0.3, 0.52, coat); c.lineWidth = w * 0.062; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); c.moveTo(X(0.412), Y(0.568)); c.lineTo(X(0.445), Y(0.628)); c.lineTo(X(0.522), Y(0.612)); c.stroke(); oval(0.538, 0.61, 0.02, 0.01, '#a8764e'); // an arm to the bowl
    poly('#8a5c3c', [[0.348, 0.515], [0.392, 0.515], [0.394, 0.542], [0.346, 0.542]]); oval(0.374, 0.49, 0.048, 0.037, '#9a6a46'); oval(0.362, 0.482, 0.052, 0.035, lit(0.31, 0.43, hair)); oval(0.405, 0.494, 0.009, 0.01, '#b07c54'); // neck, head, ear
    c.strokeStyle = 'rgba(255,214,150,0.5)'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(X(0.385), Y(0.448)); c.quadraticCurveTo(X(0.425), Y(0.462), X(0.424), Y(0.495)); c.moveTo(X(0.418), Y(0.55)); c.quadraticCurveTo(X(0.462), Y(0.572), X(0.456), Y(0.625)); c.stroke(); // lamplight down the edge
    poly('#5a3418', [[0.46, 0.62], [0.78, 0.62], [0.82, 0.66], [0.43, 0.66]]); poly('#241408', [[0.47, 0.66], [0.5, 0.66], [0.49, 0.83], [0.47, 0.83]]); poly('#241408', [[0.75, 0.66], [0.78, 0.66], [0.79, 0.83], [0.77, 0.83]]);
    oval(0.66, 0.585, 0.032, 0.04, '#8c2a20'); oval(0.652, 0.575, 0.007, 0.028, 'rgba(255,220,190,0.6)'); for (const x of [0.53, 0.59, 0.73]) oval(x, 0.622, 0.025, 0.008, '#e8e0d0'); // flask and bowls
    c.filter = 'none'; c.strokeStyle = '#1c120a'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(X(0.56), 0); c.lineTo(X(0.56), Y(0.13)); c.stroke();
    blot(c, X(0.56), Y(0.15), w * 0.55, '255,222,160', 0.6); oval(0.56, 0.147, 0.03, 0.017, '#fff6dc');
    g.addColorStop(0, 'rgba(14,8,4,0.35)'); g.addColorStop(0.3, 'rgba(14,8,4,0)'); g.addColorStop(0.7, 'rgba(14,8,4,0.05)'); g.addColorStop(1, 'rgba(14,8,4,0.55)'); c.fillStyle = g; c.fillRect(0, 0, w, h);
  },
  // goods on lit shelves: jars, tins, bottles and wrapped boxes, each round or square with its own light side, shadow and label
  shelves: (tone) => (c, w, h) => {
    const r = rng32(tone), g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#a87a44'); g.addColorStop(1, '#4a3019'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    const rows = 4, sh = h / rows, INK = ['#6e3022', '#2a4c40', '#b9a271', '#37455c', '#8e6a2e', '#5a3f2c', '#7b7d6a'];
    const solid = (x, y, bw, bh, col, round) => { c.fillStyle = col; c.beginPath(); c.roundRect(x, y, bw, bh, round); c.fill(); const s = c.createLinearGradient(x, 0, x + bw, 0); s.addColorStop(0, 'rgba(255,220,160,0.12)'); s.addColorStop(0.35, 'rgba(255,220,160,0.03)'); s.addColorStop(1, 'rgba(12,8,4,0.5)'); c.fillStyle = s; c.beginPath(); c.roundRect(x, y, bw, bh, round); c.fill(); };
    for (let k = 0; k < rows; k++) {
      const y = (k + 1) * sh - 5, s = c.createLinearGradient(0, y - sh, 0, y); s.addColorStop(0, 'rgba(16,9,4,0.6)'); s.addColorStop(0.35, 'rgba(16,9,4,0.08)'); s.addColorStop(1, 'rgba(16,9,4,0.3)'); c.fillStyle = s; c.fillRect(0, y - sh, w, sh);
      for (let x = 3; x < w - 9;) {
        const kind = r(), n = 1 + (r() * 3 | 0), col = INK[r() * 7 | 0], bh = sh * (0.42 + r() * 0.34), bw = kind < 0.3 ? 9 + r() * 4 : kind < 0.65 ? 13 + r() * 8 : 16 + r() * 14;
        for (let q = 0; q < n && x < w - bw; q++, x += bw + 1.5) {
          if (kind < 0.3) { solid(x, y - bh * 0.68, bw, bh * 0.68, ['#26402e', '#5a3416', '#3c4a48'][n - 1], 2); solid(x + bw * 0.33, y - bh, bw * 0.34, bh * 0.36, '#2a2a20', 1); c.fillStyle = 'rgba(190,170,120,0.65)'; c.fillRect(x + 1, y - bh * 0.45, bw - 2, bh * 0.24); }
          else if (kind < 0.65) { solid(x, y - bh * 0.8, bw, bh * 0.8, n > 1 ? col : '#6e5c3c', 3); solid(x + 1, y - bh * 0.9, bw - 2, bh * 0.13, '#6b2a1c', 1.5); c.fillStyle = 'rgba(196,176,128,0.5)'; c.beginPath(); c.ellipse(x + bw / 2, y - bh * 0.4, bw * 0.27, bh * 0.15, 0, 0, 7); c.fill(); }
          else { solid(x, y - bh, bw, bh, col, 0.5); c.strokeStyle = 'rgba(226,206,150,0.45)'; c.lineWidth = 1; c.strokeRect(x + 3, y - bh + 4, bw - 6, bh - 8); }
        }
        x += 2 + r() * 7;
      }
      c.fillStyle = '#2b1b0e'; c.fillRect(0, y, w, 5); c.fillStyle = 'rgba(255,214,150,0.25)'; c.fillRect(0, y, w, 1);
    }
    const v = c.createRadialGradient(w / 2, h * 0.3, w * 0.2, w / 2, h * 0.45, w * 0.85); v.addColorStop(0, 'rgba(255,190,110,0.08)'); v.addColorStop(1, 'rgba(10,6,3,0.55)'); c.fillStyle = v; c.fillRect(0, 0, w, h);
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
  poster: (i) => (c, w, h) => { sheet(c, 3, 3, w - 6, h - 6, i % 4, rng32(60 + i)); },
  price: (c, w, h) => {
    c.fillStyle = '#efe6cc'; c.fillRect(0, 0, w, h); c.fillStyle = '#8c2018'; c.font = `700 ${h * 0.12}px "WingKeeSign",sans-serif`; c.textAlign = 'left'; c.textBaseline = 'middle';
    [['涼茶', '10'], ['香茶', '20'], ['燒餅', '30'], ['米酒', '50'], ['麵', '60']].forEach(([a, b], i) => { c.fillText(a, w * 0.1, h * (0.14 + i * 0.18)); c.fillText(b, w * 0.7, h * (0.14 + i * 0.18)); });
  },
  // looking down a long lit tunnel: ribs closing on a point, two rows of lamps, the wet road between them
  tunnel: (c, w, h) => {
    const vx = w * 0.46, vy = h * 0.66, S = (d) => 1 / (1 + d), arch = (s) => { const x0 = vx - vx * s, x1 = vx + (w - vx) * s, y0 = vy - vy * s, y1 = vy + (h - vy) * s, m = y0 + (y1 - y0) * 0.42; c.beginPath(); c.moveTo(x0, y1); c.lineTo(x0, m); c.bezierCurveTo(x0, y0, x0 + (x1 - x0) * 0.2, y0, (x0 + x1) / 2, y0); c.bezierCurveTo(x1 - (x1 - x0) * 0.2, y0, x1, y0, x1, m); c.lineTo(x1, y1); c.closePath(); };
    c.fillStyle = '#0a0c0c'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) { // the lining, ring by ring: brighter under each pair of lamps, darker between, warmer into the distance
      const d = i * 0.13, s = S(d), near = 0.5 + 0.5 * Math.cos((d / 0.9) * 2 * Math.PI), far = Math.min(1, d / 7), v = 16 + 20 * near + 58 * far; arch(s); c.fillStyle = `rgb(${v * 1.12 | 0},${v * 0.92 | 0},${v * 0.66 | 0})`; c.fill();
      if (i % 7 === 0 && i < 50) { c.strokeStyle = `rgba(4,5,5,${0.6 * s + 0.12})`; c.lineWidth = Math.max(0.8, 7 * s); c.stroke(); }
    }
    const road = c.createLinearGradient(0, vy, 0, h); road.addColorStop(0, '#6a5a40'); road.addColorStop(0.18, '#2c2a24'); road.addColorStop(1, '#12171a'); c.fillStyle = road; c.beginPath(); c.moveTo(w * 0.02, h); c.lineTo(vx - 3, vy + 1); c.lineTo(vx + 3, vy + 1); c.lineTo(w * 0.98, h); c.fill();
    c.fillStyle = 'rgba(190,186,166,0.55)'; for (let i = 1; i < 12; i++) { const a = S(i * 0.5), b = S(i * 0.5 + 0.22); c.beginPath(); c.moveTo(vx - 5 * a, vy + (h - vy) * a); c.lineTo(vx + 5 * a, vy + (h - vy) * a); c.lineTo(vx + 5 * b, vy + (h - vy) * b); c.lineTo(vx - 5 * b, vy + (h - vy) * b); c.fill(); }
    for (let i = 1; i < 9; i++) { const s = S(i * 0.9), s2 = S(i * 0.9 + 0.16); for (const e of [-1, 1]) { // long lamps on the vault and their shine on the road
      const p = (q) => [vx + e * w * 0.17 * q, vy - vy * 0.86 * q], [ax, ay] = p(s), [bx, by] = p(s2); blot(c, (ax + bx) / 2, (ay + by) / 2, 30 * s + 2, '255,196,112', 0.4); c.strokeStyle = '#ffe2ae'; c.lineWidth = Math.max(1, 7 * s); c.lineCap = 'round'; c.beginPath(); c.moveTo(ax, ay); c.lineTo(bx, by); c.stroke();
      const y0 = vy + (h - vy) * s * 0.55, y1 = vy + (h - vy) * s, g = c.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, 'rgba(255,184,96,0)'); g.addColorStop(0.5, 'rgba(255,184,96,0.24)'); g.addColorStop(1, 'rgba(255,184,96,0)'); c.fillStyle = g; c.fillRect(vx + e * w * 0.15 * s - 9 * s, y0, 18 * s, y1 - y0); } }
    blot(c, vx, vy, w * 0.09, '226,176,104', 0.5); for (const [x, col] of [[-0.03, '255,70,46'], [-0.017, '255,70,46'], [0.035, '255,246,214'], [0.05, '255,246,214']]) { blot(c, vx + w * x, vy + 7, 5, col, 1); }
  },
  // the street carrying on past the arch: house fronts closing on a point and sinking into wet haze, small lamps, wet road
  street: (c, w, h) => {
    const vx = w * 0.55, vy = h * 0.66, r = rng32(77), g = c.createLinearGradient(0, 0, 0, vy);
    g.addColorStop(0, '#0f181e'); g.addColorStop(1, '#3a4542'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    for (const e of [-1, 1]) for (let i = 11; i >= 0; i--) {
      const s0 = 1 / (1 + i * 0.36), s1 = 1 / (1.36 + i * 0.36), W2 = e < 0 ? vx : w - vx, x0 = vx + e * W2 * s0, x1 = vx + e * W2 * s1, hh = 1.0 + r() * 0.55, d = Math.min(1, i / 10), v = (a, b) => a + (b - a) * d | 0;
      const f = c.createLinearGradient(0, vy - vy * s0, 0, vy + 10); f.addColorStop(0, `rgb(${v(12, 44)},${v(16, 54)},${v(18, 56)})`); f.addColorStop(0.75, `rgb(${v(20, 58)},${v(22, 64)},${v(22, 62)})`); f.addColorStop(1, `rgb(${v(58, 84)},${v(44, 76)},${v(28, 60)})`);
      c.fillStyle = f; c.beginPath(); c.moveTo(x0, vy + (h - vy) * s0 * 0.8); c.lineTo(x0, vy - vy * hh * s0); c.lineTo(x1, vy - vy * hh * s1); c.lineTo(x1, vy + (h - vy) * s1 * 0.8); c.fill();
      const q = (u, k) => { const s = 1 / (1 + (i + u) * 0.36); return [vx + e * W2 * s, vy - vy * k * s]; }, quad = (u0, u1, k0, k1, col) => { const a = q(u0, k0), b = q(u1, k0), m = q(u1, k1), n = q(u0, k1); c.fillStyle = col; c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.lineTo(...m); c.lineTo(...n); c.fill(); };
      if (WALKING) { // on foot one stands right before it: small panes with their bars, storeys marked off, most of them dark, all of it sinking into the wet air
        for (let y = 0; y < 7; y++) { quad(0, 1, 0.205 + y * 0.125, 0.213 + y * 0.125, `rgba(8,12,14,${0.5 - 0.35 * d})`); for (let k = 0; k < 7; k++) { const lit = r(), u = 0.05 + k * 0.133, b = 0.235 + y * 0.125, m = r(); quad(u, u + 0.075, b, b + 0.062, `rgba(8,13,15,${0.55 - 0.35 * d})`);
          if (lit < 0.26) { const col = m < 0.6 ? `${196 + 40 * m | 0},${150 + 30 * m | 0},92` : m < 0.85 ? '150,176,168' : '176,96,70'; quad(u + 0.006, u + 0.07, b + 0.004, b + 0.03 + 0.028 * m, `rgba(${col},${(0.34 + 0.3 * r()) * (1 - 0.6 * d)})`); quad(u + 0.034, u + 0.041, b, b + 0.062, `rgba(8,12,14,${0.6 - 0.3 * d})`); } } }
      } else
      for (let y = 0; y < 5; y++) for (let k = 0; k < 4; k++) { const lit = r(); quad(0.1 + k * 0.22, 0.24 + k * 0.22, 0.24 + y * 0.17, 0.34 + y * 0.17, lit < 0.3 ? `rgba(222,178,106,${0.7 - 0.4 * d})` : lit < 0.38 ? `rgba(130,168,170,${0.45 - 0.2 * d})` : 'rgba(6,10,12,0.4)'); }
      for (let k = 0; k < 4; k++) { const u = r(); quad(0.05 + k * 0.23, 0.24 + k * 0.23, -0.13, 0.1, u < 0.55 ? `rgba(${200 + u * 60 | 0},150,84,${0.5 - 0.25 * d})` : u < 0.7 ? 'rgba(110,150,140,0.3)' : 'rgba(10,12,12,0.5)'); if (u < 0.55) quad(0.07 + k * 0.23, 0.22 + k * 0.23, -0.13, -0.04, 'rgba(30,20,12,0.5)'); } quad(0.04, 0.96, 0.11, 0.15, 'rgba(14,14,12,0.8)');
      if (i % 3 === 1) { const [nx, ny] = q(0.4, 0.4), col = ['255,96,70', '92,214,176', '240,190,96'][(i / 3 | 0) % 3]; c.fillStyle = `rgba(${col},0.85)`; c.fillRect(nx - e * 9 * s0 - 3 * s0, ny - 26 * s0, 7 * s0, 56 * s0); blot(c, nx - e * 6 * s0, ny, 46 * s0, col, 0.22); }
    }
    if (WALKING) { const m = c.createLinearGradient(0, 0, 0, vy); m.addColorStop(0, 'rgba(58,76,82,0.10)'); m.addColorStop(1, 'rgba(96,106,98,0.34)'); c.fillStyle = m; c.fillRect(0, 0, w, vy + 2); }
    const road = c.createLinearGradient(0, vy, 0, h); road.addColorStop(0, '#59594e'); road.addColorStop(0.25, '#23292a'); road.addColorStop(1, '#11171a'); c.fillStyle = road; c.beginPath(); c.moveTo(-w * 0.5, h); c.lineTo(vx - 4, vy + 2); c.lineTo(vx + 4, vy + 2); c.lineTo(w * 1.5, h); c.fill();
    for (let i = 1; i < 7; i++) { const s = 1 / (1 + i * 0.75); for (const e of [-1, 1]) { const x = vx + e * w * 0.27 * s, y = vy - vy * 0.6 * s; c.strokeStyle = 'rgba(10,12,12,0.8)'; c.lineWidth = Math.max(1, 4 * s); c.beginPath(); c.moveTo(x, y); c.lineTo(x, vy + (h - vy) * s * 0.5); c.stroke(); blot(c, x, y, 26 * s + 2, '255,214,146', 0.5); c.fillStyle = '#ffe9be'; c.beginPath(); c.arc(x, y, 4.5 * s + 0.8, 0, 7); c.fill();
      const l = c.createLinearGradient(0, vy + (h - vy) * s * 0.5, 0, vy + (h - vy) * s * 0.95); l.addColorStop(0, 'rgba(255,190,110,0)'); l.addColorStop(0.5, 'rgba(255,190,110,0.3)'); l.addColorStop(1, 'rgba(255,190,110,0)'); c.fillStyle = l; c.fillRect(x - 5 * s, vy + (h - vy) * s * 0.5, 10 * s, (h - vy) * s * 0.45); } }
    blot(c, vx, vy - 6, w * 0.2, '150,142,116', 0.5);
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

// value noise on the ground plane or a wall
export const NOISE = `float vh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(vh(i), vh(i + vec2(1.0, 0.0)), f.x), mix(vh(i + vec2(0.0, 1.0)), vh(i + vec2(1.0, 1.0)), f.x), f.y); }`;

// what years of rain do to a wall: slow changes of tone (harbour front; the lanes' walls are in place-lanes-walls.js), runs under the eaves, damp and green at the foot. Needs vWp and NOISE.
export const WEATHER_WALL = `{ vec2 q = vec2(vWp.x + vWp.z, vWp.y); float big = vn(q * vec2(0.55, 0.4) + 3.0), mid = vn(q * vec2(2.1, 1.3)), fine = vn(q * 9.0);
  float foot = 1.0 - smoothstep(0.0, 0.55 + 1.3 * big, vWp.y - 0.12 + 0.3 * (mid - 0.5) + 0.14 * (fine - 0.5));
  float lo = vn(vec2(q.x * 2.9, q.y * 0.16)), hi = vn(vec2(q.x * 13.0 + 5.0, q.y * 0.35)), run = smoothstep(0.45, 0.85, lo * 0.65 + hi * 0.35) * (0.5 + 0.5 * mid);
  float up = abs(normalize(cross(dFdx(vWp), dFdy(vWp))).y); run *= 1.0 - smoothstep(0.3, 0.7, up); // nothing runs along a ceiling
  diffuseColor.rgb *= 0.72 + 0.46 * big + 0.12 * (mid - 0.5) + 0.06 * (fine - 0.5); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.4, 0.41, 0.36), run * 0.85);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.25, 0.3, 0.23), foot * (0.75 + 0.25 * fine)); }`;

// ---------- the kit ----------
export function makeKit(THREE, seed) {
  const rnd = rng32(seed);
  const C = (h) => new THREE.Color(h);
  const uT = { value: 0 }, lights = [];

  // baked lamplight: albedo * lit is added to the emitted light
  const withLit = (m) => {
    const old = SHADED && /^(matte|metal)$/.test(m.name); // on foot: grain, dirt, a splashed foot
    m.userData.lit = true;
    m.onBeforeCompile = (s) => {
      if (SHADED) hang(s); // `sway`: washing, awnings, lanterns in the wind
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 lit;\nvarying vec3 vLit;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLit = lit;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLit;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vLit;');
      if (old) grimeOn(THREE, s);
    };
    m.customProgramCacheKey = () => (old ? 'lanes.lit.old' : 'lanes.lit');
    return m;
  };
  // ground, from the world position: it gets standing water, dark and smooth, with soft edges
  const weathered = (m, kind) => {
    const inner = m.onBeforeCompile;
    m.onBeforeCompile = (s) => {
      inner(s);
      s.vertexShader = s.vertexShader.replace('varying vec3 vLit;', 'varying vec3 vLit;\nvarying vec3 vWp;').replace('vLit = lit;', 'vLit = lit;\nvWp = (modelMatrix * vec4(position, 1.0)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('varying vec3 vLit;', `varying vec3 vLit;\nvarying vec3 vWp;\n${NOISE}`);
      if (kind === 'ground') s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        { float w = smoothstep(0.56, 0.7, vn(vWp.xz * vec2(1.1, 0.8)) * 0.75 + vn(vWp.xz * 3.1) * 0.25); roughnessFactor = mix(roughnessFactor, 0.4, w); diffuseColor.rgb *= mix(${WALKING ? '0.9, 0.82' : '1.0, 0.5'}, w); }`);
    };
    m.customProgramCacheKey = () => `lanes.lit.${kind}`;
    return m;
  };
  const std = (name, o) => withLit(new THREE.MeshStandardMaterial({ name, vertexColors: true, roughness: 0.85, metalness: 0, ...o }));
  const atlas = makeAtlas(THREE), maps = wallMaps(THREE);
  const radial = canvasTex(THREE, 64, 64, drawRadial);
  const M = {
    matte: std('matte', {}),
    metal: std('metal', { roughness: 0.38, metalness: 0.35 }),
    cloth: std('cloth', { side: THREE.DoubleSide, roughness: 0.95 }),
    net: std('net', { side: THREE.DoubleSide, transparent: true, opacity: 0.72, depthWrite: false }),
    pane: std('pane', { side: THREE.DoubleSide, transparent: true, opacity: 0.16, depthWrite: false, roughness: 0.15 }), // on foot: window glass one looks through
    plaster: wallMaterial(std('plaster', {}), 'wall', maps),
    stone: wallMaterial(std('stone', { map: canvasTex(THREE, 512, 512, drawStone, true) }), 'stone', maps),
    bills: wallMaterial(std('bills', { map: billsTexture(THREE), alphaTest: HEADLESS ? 0 : 0.5, side: THREE.DoubleSide }), 'paper', maps),
    setts: weathered(std('setts', { map: canvasTex(THREE, 512, 512, drawSetts, true), roughness: 0.55, metalness: 0.05, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), 'ground'),
    paint: std('paint', { map: atlas.tex, roughness: 0.7, alphaTest: HEADLESS ? 0 : 0.5 }),
    screen: new THREE.MeshBasicMaterial({ name: 'screen', map: atlas.tex, vertexColors: true }),
    glow: new THREE.MeshBasicMaterial({ name: 'glow', vertexColors: true }),
    pool: new THREE.MeshBasicMaterial({ name: 'pool', map: radial, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, visible: !HEADLESS }),
  };
  M.paint.userData.board = true; // signs and printed matter, not road paint, though it shares the name: the wet ground leaves it dry
  M.stone.userData.tile = 3.2; M.setts.userData.tile = 2;

  const T = {};
  for (const [k, g] of Object.entries({
    box: new THREE.BoxGeometry(1, 1, 1), plane: new THREE.PlaneGeometry(1, 1), cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, WALKING ? 16 : 10), tube: new THREE.CylinderGeometry(0.5, 0.5, 1, 5, 1, true),
    thin: new THREE.CylinderGeometry(0.5, 0.5, 1, 3, 1, true), pin: new THREE.CylinderGeometry(0.5, 0.5, 1, WALKING ? 9 : 5), pea: WALKING ? new THREE.SphereGeometry(0.5, 7, 5) : new THREE.IcosahedronGeometry(0.5, 0), bead: new THREE.SphereGeometry(0.5, WALKING ? 10 : 6, WALKING ? 7 : 4),
    ball: new THREE.SphereGeometry(0.5, WALKING ? 14 : 8, WALKING ? 10 : 6), cone: new THREE.CylinderGeometry(0.12, 0.5, 1, 10, 1, true), taper: new THREE.CylinderGeometry(0.5, 0.36, 1, WALKING ? 16 : 10), ring: new THREE.TorusGeometry(0.5, 0.03, WALKING ? 4 : 3, WALKING ? 22 : 12),
    bowl: new THREE.LatheGeometry([[0.27, -0.5], [0.43, -0.08], [0.5, 0.5]].map(([r, y]) => new THREE.Vector2(r, y)), 12), disc: new THREE.CircleGeometry(0.5, 10).rotateX(-Math.PI / 2),
  })) { const n = g.index ? g.toNonIndexed() : g; T[k] = { p: n.attributes.position.array, n: n.attributes.normal.array, uv: n.attributes.uv.array }; }

  const buckets = new Map();
  const bucket = (mat) => { let b = buckets.get(mat); if (!b) buckets.set(mat, b = { p: [], n: [], uv: [], c: [] }); return b; };
  const base = new THREE.Matrix4(), stack = [];
  const o = new THREE.Object3D(), m4 = new THREE.Matrix4(), n3 = new THREE.Matrix3(), v = new THREE.Vector3(), q0 = new THREE.Vector3(), q1 = new THREE.Vector3();
  const UP = new THREE.Vector3(0, 1, 0);
  const colliders = [], shells = [], locals = [], walkRects = [], lamps = [], haloes = [], streaks = [], puffs = [], drips = [], stains = [], bares = [];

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
    poolGain: 0.42, // how much of a pool() shows: low where the ground is ours and carries the baked light itself
    THREE, M, rnd, C, uT, lights, colliders, shells, locals, walkRects, lamps, atlas,
    // run fn in a frame whose origin is (x, y, z) and whose +z points along yaw ry
    frame(x, z, ry, fn, y = SW) { stack.push(base.clone()); base.multiply(new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z)); fn(); base.copy(stack.pop()); },
    dangle(y, fn) { return this.hung(y, fn, 2); }, // the same for a thing that keeps its shape, like a paper lantern
    hung(y, fn, stiff = 0) { // what fn puts up hangs from height y and moves with the wind (actors/cloth-wind.js)
      if (!SHADED) return fn(); const had = new Map(); for (const [m, b] of buckets) had.set(m, b.p.length / 3); const top = world(0, y, 0).y, r = fn();
      for (const [m, b] of buckets) { b.s ??= []; for (let i = had.get(m) ?? 0; i < b.p.length / 3; i++) { const v = Math.min(1, Math.max(0, top - b.p[i * 3 + 1])); b.s[i] = v && stiff + v; } }
      return r;
    },
    box(mat, c, x, y, z, sx, sy, sz, ry, rx, rz) { pose(x, y, z, sx, sy, sz, ry, rx, rz); emit(T.box, mat, c); },
    plane(mat, c, x, y, z, w, h, ry, rx, uv, rz) { pose(x, y, z, w, h, 1, ry, rx, rz); emit(T.plane, mat, c, uv); },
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
    // walking: a smooth sheet from fn(u, v) -> [x, y, z], lighter and darker by shade(u, v)
    skin(mat, c, nu, nv, fn, shade) {
      const e = 0.004, g = [], P = [], N = [], U = [], b = bucket(mat); for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, w = j / nv; q0.fromArray(fn(u + e, w)).sub(v.fromArray(fn(u - e, w))); q1.fromArray(fn(u, w + e)).sub(v.fromArray(fn(u, w - e))); const n = q0.clone().cross(q1).normalize(); g.push([fn(u, w), n.toArray(), [u, w], shade ? shade(u, w) : 1]); }
      const at = b.c.length, S = []; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i; for (const k of [a, a + 1, a + nu + 2, a, a + nu + 2, a + nu + 1]) { P.push(...g[k][0]); N.push(...g[k][1]); U.push(...g[k][2]); S.push(g[k][3]); } }
      o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1); o.updateMatrix(); emit({ p: P, n: N, uv: U }, mat, c); for (let i = 0; i < S.length * 3; i++) b.c[at + i] *= S[(i / 3) | 0];
    },
    // Turned things as a walker sees them: round without facets, sharp only where the profile bends (or nowhere: soft). paint(turn 0..1, height, colour) may shade the glaze.
    turned(mat, c, x, y, z, prof, { seg = 18, soft = false, paint = null } = {}) {
      const col = c?.isColor ? c : C(c), N = prof.slice(1).map(([r, h], j) => { const a = h - prof[j][1], b = prof[j][0] - r, l = Math.hypot(a, b) || 1; return [a / l, b / l]; });
      const mid = (a, b) => { const q = [a[0] + b[0], a[1] + b[1]], l = Math.hypot(...q) || 1; return [q[0] / l, q[1] / l]; }, at = (j, e) => { const k = j + e; return !soft || k === 0 || k === N.length ? N[j] : mid(N[k - 1], N[k]); };
      const g = { p: [], n: [], uv: [] }, put = (j, e, t) => { const [r, h] = prof[j + e], [a, b] = at(j, e), s = Math.sin(t * 2 * Math.PI), k = Math.cos(t * 2 * Math.PI); g.p.push(s * r, h, k * r); g.n.push(s * a, b, k * a); g.uv.push(t, h); };
      for (let q = 0; q < seg; q++) for (let j = 0; j < N.length; j++) { const a = q / seg, b = (q + 1) / seg; if (prof[j][0] > 1e-3) { put(j, 0, a); put(j, 0, b); put(j, 1, b); } if (prof[j + 1][0] > 1e-3) { put(j, 0, a); put(j, 1, b); put(j, 1, a); } }
      pose(x, y, z, 1, 1, 1); const b = bucket(mat), at0 = b.c.length; emit(g, mat, col); if (paint) for (let q = 0; q < g.uv.length / 2; q++) { const k = paint(g.uv[q * 2], g.uv[q * 2 + 1], col); b.c[at0 + q * 3] = k[0]; b.c[at0 + q * 3 + 1] = k[1]; b.c[at0 + q * 3 + 2] = k[2]; }
    },
    mesh(mat, geo) { // any indexed shape with colours of its own, in this frame
      const g = geo.toNonIndexed(), c = g.attributes.color.array; pose(0, 0, 0, 1, 1, 1); const b = bucket(mat), at0 = b.c.length; emit({ p: g.attributes.position.array, n: g.attributes.normal.array, uv: g.attributes.uv.array }, mat, 0xffffff); for (let i = 0; i < c.length; i++) b.c[at0 + i] = c[i];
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
    // what drips here has marked the wall below: a run of dirt (and rust) hw to each side and len down
    stain(x, y, z, hw = 0.5, len = 2, dark = 0.8, rust = 0) { const p = world(x, y, z); stains.push([p.x, p.y, p.z, hw, len, dark, rust]); },
    // the plaster is coming off round here
    bare(x, y, rx = 0.8, ry = 0.7, k = 1) { const p = world(x, y, 0); bares.push([p.x, p.y, p.z, rx, ry, k]); },
    // bill i (0..7; 8..11 scraps of older ones) on the wall; peel: how far its loose corner hangs out
    bill(i, x, y, z, w, h, rz = 0, peel = 0) {
      const [u0, v0, u1, v1] = BILL(i), nx = peel ? 3 : 1, ny = peel ? 4 : 2, side = i % 2 ? 1 : -1, g = { p: [], n: [], uv: [] };
      const at = (a, b) => { const u = side > 0 ? a : 1 - a, k = Math.max(0, u + b - 1.05) / 0.95; return [a - 0.5 - side * k * k * 0.16, b - 0.5 - k * k * 0.2, k * k * peel]; };
      for (let j = 0; j < ny; j++) for (let m = 0; m < nx; m++) { const q = [[m, j], [m + 1, j], [m + 1, j + 1], [m, j], [m + 1, j + 1], [m, j + 1]]; for (const [a, b] of q) { const p = at(a / nx, b / ny); g.p.push(...p); const k = Math.max(0, (side > 0 ? a / nx : 1 - a / nx) + b / ny - 1.05); g.n.push(-side * k * 0.8 * (peel ? 1 : 0), -k * 0.8 * (peel ? 1 : 0), 1); g.uv.push(u0 + (u1 - u0) * a / nx, v0 + (v1 - v0) * b / ny); } }
      pose(x, y, z, w, h, 1, 0, 0, rz); emit(g, M.bills, 0xffffff);
    },
    // a course of stone along x in short lengths, so that lamplight has vertices to fall on
    course(c, x0, x1, y, z, h, d, step = 0.8) { const n = Math.max(1, Math.round((x1 - x0) / step)), w = (x1 - x0) / n; for (let i = 0; i < n; i++) K.box(M.stone, C(c).multiplyScalar(0.94 + 0.12 * rnd()), x0 + (i + 0.5) * w, y, z, w, h, d); },
    // a picture from the atlas on a plane: lit = glows by itself
    pic(id, draw, px, py, x, y, z, w, h, ry, { lit = true, tint = 0xffffff, dim = 1, flat = 0x8a7a5c, rz = 0 } = {}) {
      const uv = atlas.cell(id, px, py, draw);
      const c = C(HEADLESS ? flat : tint).multiplyScalar(dim);
      K.plane(lit ? M.screen : M.paint, c, x, y, z, w, h, ry, 0, uv, rz);
    },
    // board with lettering on one or both faces. kind: neon | box (light box) | paint
    sign(text, { x, y, z, w, h, ry = 0, kind = 'paint', fg = '#efe3c8', bg = '#233026', both = false, d = 0.08, vertical = h > w, case: cs = 0x15191a, light = 0.55 }) {
      const s = Math.min(200, 180 / Math.min(w, h), 480 / Math.max(w, h)), px = Math.round(w * s), py = Math.round(h * s);
      const draw = kind === 'neon' ? neonText(text, fg, vertical) : /^[ -~]+$/.test(text) ? latinText(text, fg, bg) : signText(text, fg, bg, vertical);
      const id = `${text}|${fg}|${bg}|${kind}|${px}x${py}`;
      K.box(M.metal, cs, x, y, z, w, h, d, ry);
      const nx = Math.sin(ry), nz = Math.cos(ry), e = d / 2 + 0.006, flat = parseInt((kind === 'neon' ? fg : bg).slice(1), 16);
      const opaline = WALKING && kind === 'box' && [1, 3, 5].every((i) => parseInt(bg.slice(i, i + 2), 16) > 130); // on foot a light box is opal glass, not a hole in the night: its letters stay crisp
      const tube = C(parseInt(fg.slice(1), 16)), tubeDim = WALKING && kind === 'neon' ? Math.min(1.5, 0.3 / (0.2126 * tube.r + 0.7152 * tube.g + 0.0722 * tube.b)) : 1.5; // on foot: amber and teal tubes are far brighter to the eye than red ones, and burnt into blocks with no characters
      const opt = { lit: kind !== 'paint', dim: kind === 'neon' ? tubeDim : opaline ? 0.36 : 1, flat };
      K.pic(id, draw, px, py, x + nx * e, y, z + nz * e, w - 0.03, h - 0.03, ry, opt);
      if (both) K.pic(id, draw, px, py, x - nx * e, y, z - nz * e, w - 0.03, h - 0.03, ry + Math.PI, opt);
      if (kind !== 'paint') {
        const col = kind === 'neon' ? fg : bg;
        const lc = C(parseInt(col.slice(1), 16));
        for (const s2 of both ? [1, -1] : [1]) K.lamp(x + nx * 0.5 * s2, y, z + nz * 0.5 * s2, lc, light, 4.2);
        K.streak(x + nx * 0.1, y, z + nz * 0.1, lc, Math.min(0.9, Math.max(w, 0.35) * 0.8), kind === 'neon' ? 0.6 : 0.3);
        K.halo(x + nx * (opaline ? -0.1 : 0.12), y, z + nz * (opaline ? -0.1 : 0.12), Math.max(w, h) * 1.5, lc, opaline ? 0.07 : 0.12);
      }
    },
    lamp(x, y, z, c, i = 1, range = 5) { const p = world(x, y, z), k = (c?.isColor ? c.clone() : C(c)); lamps.push([p.x, p.y, p.z, k.r * i, k.g * i, k.b * i, range]); },
    halo(x, y, z, size, c, a = 0.35) { const p = world(x, y, z), k = (c?.isColor ? c : C(c)); haloes.push([p.x, p.y, p.z, size, k.r * a, k.g * a, k.b * a]); },
    // a light mirrored in the wet ground, drawn as a streak toward the viewer
    streak(x, y, z, c, w = 0.4, a = 0.6) { const p = world(x, y, z), k = (c?.isColor ? c : C(c)); streaks.push([p.x, p.y, p.z, w, k.r * a, k.g * a, k.b * a]); },
    // additive light pool lying on a surface: rx -PI/2 = on the ground
    pool(x, y, z, w, h, c, a = 0.25, ry = 0, rx = -Math.PI / 2) { const k = (c?.isColor ? c.clone() : C(c)).multiplyScalar(a * K.poolGain); K.plane(M.pool, k, x, y, z, w, h, ry, rx); },
    steam(x, y, z, n = 6, size = 0.5, rise = 1.6, c = 0xb8b0a0, a = 0.2) { const p = world(x, y, z), k = C(c); for (let i = 0; i < n; i++) puffs.push([p.x, p.y, p.z, i / n + rnd() * 0.08, size * (0.8 + rnd() * 0.5), rise * (0.8 + rnd() * 0.4), k.r, k.g, k.b, a]); },
    drip(x, y, z) { const p = world(x, y, z), g = world(x, 0, z).y; drips.push([p.x, p.y, p.z, p.y - g, rnd(), 1.1 + rnd() * 1.7]); },
    // a bare bulb with everything that belongs to it
    bulb(x, y, z, { c = 0xffc680, i = 0.9, range = 4.5, r = 0.045, halo = 0.9, shade = 0 } = {}) {
      K.ball(M.glow, C(c).multiplyScalar(2.2), x, y, z, r, r * 1.25); K.cyl(M.matte, 0x14100c, x, y + r * 1.9, z, 0.022, 0.07, 0, 0, 'tube');
      if (shade) K.cyl(M.cloth, shade, x, y + 0.07, z, 0.2, 0.16, 0, 0, 'cone');
      K.lamp(x, y, z, c, i, range); K.halo(x, y, z, halo, c, 0.42); K.streak(x, y, z, c, 0.22, 0.6);
    },
    // a full-height box that stops the walker (camera/solids.js reads userData.shells), in the current frame
    shell(x, z, hx, hz) { K.solid(x, z, hx, hz); const { center: c, half: h } = colliders.pop(); shells.push([c[0] - h[0], c[0] + h[0], c[2] - h[2], c[2] + h[2]]); },
    // solid for the walker, in the current frame
    solid(x, z, hx, hz, h = 1, y = 0) { // quarter turns are baked in, so rotY stays 0
      const p = world(x, y + h / 2, z), turned = Math.abs(Math.sin(yawNow())) > 0.5;
      colliders.push({ type: 'box', center: [p.x, p.y, p.z], half: turned ? [hz, h / 2, hx] : [hx, h / 2, hz], rotY: 0 });
    },
    person(x, z, yaw, act, look = {}, extra = {}) { const p = world(x, 0, z); locals.push({ pos: [p.x, p.y, p.z], yaw: yawNow() + yaw, act, look, ...extra }); },
    walk(x0, x1, z0, z1, y = SW) { walkRects.push([x0, x1, z0, z1, y]); },
    flush(group, prefix) {
      warmPeople(locals, lamps);
      for (const [mat, b] of buckets) {
        const g = new THREE.BufferGeometry(), n = b.p.length / 3, tile = mat.userData.tile;
        if (tile) for (let i = 0; i < n; i++) { // textured walls: uv from the world, so blocks run through
          const [x, y, z] = [b.p[i * 3], b.p[i * 3 + 1], b.p[i * 3 + 2]], ax = Math.abs(b.n[i * 3]), ay = Math.abs(b.n[i * 3 + 1]), az = Math.abs(b.n[i * 3 + 2]);
          b.uv[i * 2] = (ax > az && ax > ay ? z : x) / tile; b.uv[i * 2 + 1] = (ay > ax && ay > az ? z : y) / tile;
        }
        g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3));
        if (b.s) { const w = new Float32Array(n); for (let i = 0; i < n; i++) w[i] = b.s[i] ?? 0; if (w.some((v) => v)) g.setAttribute('sway', new THREE.BufferAttribute(w, 1)); }
        if (mat.userData.lit) g.setAttribute('lit', new THREE.BufferAttribute(bake(b, lamps, mat.side === THREE.DoubleSide), 3));
        if (mat.userData.wall) { const { dir, wear } = bakeWalls(b, lamps, stains, bares); g.setAttribute('litDir', new THREE.BufferAttribute(dir, 3)); g.setAttribute('wear', new THREE.BufferAttribute(wear, 3)); }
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

// lamplight on each person at chest height, for locals.js (`warm`); cool: what comes from the sky and the far city
export function warmPeople(people, lamps, k = 1, cool = [0.02, 0.027, 0.034]) {
  for (const l of people) {
    const pts = l.path?.length ? l.path.map(([x, z]) => [x, z]) : [[l.pos[0], l.pos[2]]], sum = [...cool], y = l.pos[1] + 1.25;
    if (l.path?.length) for (let i = 0; i + 1 < l.path.length; i++) pts.push([(l.path[i][0] + l.path[i + 1][0]) / 2, (l.path[i][1] + l.path[i + 1][1]) / 2]);
    for (const [px, pz] of pts) for (const [lx, ly, lz, r, g, b, R] of lamps) {
      const d2 = (lx - px) ** 2 + (ly - y) ** 2 + (lz - pz) ** 2; if (d2 >= R * R) continue;
      const f = 0.6 * k / pts.length * (1 - d2 / (R * R)) ** 2 * Math.min(1.5, 1 / (0.35 + 0.55 * d2));
      sum[0] += r * f; sum[1] += g * f; sum[2] += b * f;
    }
    const top = Math.max(...sum), cap = top > 0.75 ? 0.75 / top : 1; // nobody burns out under a bulb
    l.warm = sum.map((v) => +(v * cap).toFixed(3));
  }
}

// Sum of the lamps at every vertex: soft falloff to zero at `range`, a wrap term so the far side is not black.
export function bake(b, lamps, twoSided, S = 6) { // S: cell size, at least the longest range
  const n = b.p.length / 3, out = new Float32Array(n * 3), cells = new Map(), key = (x, z) => (Math.floor(x / S) + 100) * 1000 + Math.floor(z / S) + 100;
  for (const l of lamps) for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) { const k = key(l[0] + dx * S, l[2] + dz * S); (cells.get(k) ?? cells.set(k, []).get(k)).push(l); }
  for (const [k, l] of cells) cells.set(k, Float64Array.from(l.flatMap((q) => q.slice(0, 7)))); // seven numbers a lamp, one after the other
  let last = null, near = null;
  for (let i = 0; i < n; i++) {
    const x = b.p[i * 3], y = b.p[i * 3 + 1], z = b.p[i * 3 + 2], at = key(x, z); if (at !== last) { last = at; near = cells.get(at) ?? null; }
    for (let q = 0; near !== null && q < near.length; q += 7) {
      const lx = near[q], ly = near[q + 1], lz = near[q + 2], r = near[q + 3], g = near[q + 4], bl = near[q + 5], R = near[q + 6], dx = lx - x, dy = ly - y, dz = lz - z, d2 = dx * dx + dy * dy + dz * dz;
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
  const cv = document.createElement('canvas'); cv.width = W * signScale; cv.height = H * signScale;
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
      if (signScale !== 1) c.scale(signScale, signScale);
      const all = () => { cells.forEach(paint); tex.needsUpdate = true; };
      all();
      if (!signFont.in && typeof FontFace !== 'undefined') new FontFace('WingKeeSign', `url(${new URL('../assets/fonts/wk-sign.woff2', import.meta.url).href})`).load().then((f) => { document.fonts.add(f); all(); }, () => {});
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
export function streakMesh(THREE, rows) {
  const g = quads(THREE, rows, [['position', 3], ['wide', 1], ['tint', 3]]); if (!g) return null;
  if (SHADED) { const sh = streakShaders('attribute vec2 corner; attribute float wide; attribute vec3 tint;', `${LOW} float G = 0.172, gain = 1.0; vec3 L = position;`), m = new THREE.Mesh(g, fx(THREE, 'streaks', { ...WET_NOW }, sh.vertexShader, sh.fragmentShader)); Object.assign(m.material, streakBlend(THREE)); m.name = 'streaks'; m.renderOrder = 3; return m; }
  const m = new THREE.Mesh(g, fx(THREE, 'streaks', {}, `
    attribute vec2 corner; attribute float wide; attribute vec3 tint; varying vec2 vC; varying vec3 vT; varying vec3 vP;
    void main() { ${LOW}
      const float G = 0.172; vec3 e = cameraPosition; vec2 d = position.xz - e.xz; float D = max(length(d), 0.3); vec2 u = d / D;
      float h = max(position.y - G, 0.2), k = max(e.y - G, 0.3);
      float a = D * k / (k + h * 1.9), b = D * k / (k + h * 0.45); // the mirror point, smeared along the line of sight
      float s = mix(a, b, corner.y * 0.5 + 0.5), graze = k / length(vec2(k, s));
      vec3 p = vec3(e.x + u.x * s, G, e.z + u.y * s) + vec3(-u.y, 0.0, u.x) * corner.x * wide * (0.35 + 0.65 * s / D);
      vC = corner; vP = p; vT = tint * low * smoothstep(1.8, 5.0, s) * (0.12 + 0.88 * pow(1.0 - graze, 1.3)) * (1.0 - smoothstep(24.0, 48.0, D));
      gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`, `
    varying vec2 vC; varying vec3 vT; varying vec3 vP;
    ${NOISE}
    void main() { float r = vn(vP.xz * 9.0) * 0.5 + vn(vP.xz * 23.0) * 0.5, x = vC.x + (r - 0.5) * 0.8;
      float wet = smoothstep(0.08, 0.8, r) * (0.3 + 0.7 * smoothstep(0.25, 0.7, vn(vP.xz * 0.9 + 7.0)));
      float a = exp(-5.0 * x * x) * (1.0 - smoothstep(0.75, 1.0, abs(vC.x))) * smoothstep(-1.0, -0.2, vC.y) * (1.0 - smoothstep(0.2, 1.0, vC.y));
      vec3 c = vT * a * wet * 1.5; gl_FragColor = vec4(c / (1.0 + 0.45 * max(c.r, max(c.g, c.b))), 1.0); ${OUT} }`));
  m.name = 'streaks'; m.renderOrder = 3; return m;
}
function haloMesh(THREE, rows) {
  const g = quads(THREE, rows, [['position', 3], ['size', 1], ['tint', 3]]); if (!g) return null;
  const m = new THREE.Mesh(g, fx(THREE, 'halos', {}, `
    attribute vec2 corner; attribute float size; attribute vec3 tint; varying vec2 vC; varying vec3 vT;
    void main() { ${LOW} vec4 p = viewMatrix * vec4(position, 1.0); p.z += min(0.25, -p.z * 0.3); p.xy += corner * size * 0.5; vC = corner; vT = tint * low * smoothstep(${WALKING ? '1.5, 8.0' : '0.4, 1.6'}, -p.z); gl_Position = projectionMatrix * p; }`, `
    varying vec2 vC; varying vec3 vT; void main() { float r = dot(vC, vC); if (r > 1.0) discard; float a = ${WALKING ? '1.9 / (1.0 + pow(r / 0.034, 0.85))' : 'exp(-3.5 * r)'} * (1.0 - r) * (1.0 - r); gl_FragColor = vec4(vT * a, 1.0); ${OUT} }`));
  Object.assign(m.material, glowBlend(THREE)); m.name = 'halos'; m.renderOrder = 4; return m;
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
