// Old Hong Kong street fronts (tong lau): a kit of parts and a seeded generator that puts them on a wall.
// Everything is real geometry with depth: window reveals, sashes, rooms behind the glass, balconies, pipes, shops you can
// look into. Any part of the city can use it:
//
//   import { facadeKit } from './facades.js';
//   const kit = facadeKit(THREE, { seed });
//   kit.front({ x, z, nx, nz, len, h, ground: 'shops', detail: 2 });   // (x, z) is the middle of the wall foot,
//   kit.flush(group, 'district.facades');                               // (nx, nz) points out of the wall
//
// ground: 'shops' (open shop fronts), 'service' (back doors, shutters, barred windows), 'plain' (windows only).
// detail: 2 close to the camera (rooms, goods, bevels), 1 seen across the street, 0 far or hidden (flat windows).
// blank: true gives a party wall without windows, calm: true leaves out what sticks out of the windows (for a sign in front). No Light objects: rooms carry their own light in the vertex colours,
// so they look the same live and in the film and cost nothing to light. The film refines the same materials, by name
// (fk.*), in sandbox/living/look_buildings.py. The kit has its own random stream and never touches a shared one.
import { textMat, CJK } from './crossing.js';
import { meshWriter } from './facade-mesh.js';
import { GOODS, drawGoods, uvIn } from './facade-goods.js';
import { shopParts } from './facade-shop.js';
import { GLYPHS } from './facade-glyphs.js';
import { shopCrew } from './facade-people.js';
import { WALKING, SHADED } from './walking.js';
import { growth } from './plants-walk.js';
import { grimeOn } from './grime-walk.js';
import { balconyLife } from './facade-lived.js';
import { litSigns, HANG, hangStep, BULBS } from './facade-signs.js';
import { roomLife } from './facade-rooms.js';
import { NOOKS, nookKit } from './facade-nooks.js';
import { lampTone, boxShade } from './room-light.js';

import { garment as sewn } from './washing-walk.js';
function rngOf(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ---------- sign atlas: one canvas for every board, blade, poster and price card ----------
// Only glyphs of the subset font (assets/fonts/wk-sign.woff2).
const S = 2048;
const BOARDS = [ // [name, Latin line, ground, ink, trade]
  ['南華茶莊', 'NAM WAH TEA', '#17382a', '#e9c876', 'herbs'], ['廣生油行', 'KWONG SANG OIL', '#e9e2cc', '#a3231a', 'grocer'],
  ['永泰紙鋪', 'WING TAI PAPER', '#7c1a14', '#f0d9a0', 'paper'], ['永興綢緞莊', 'WING HING SILK', '#241a16', '#e6b95a', 'cloth'],
  ['陳記染號', 'CHAN KEE DYERS', '#1d3a52', '#efe6d0', 'cloth'], ['蓮香餅家', 'LIN HEUNG CAKES', '#efe7d2', '#b0261a', 'food'],
  ['新華理髮', 'SUN WAH BARBER', '#e8efe8', '#1c5a86', 'barber'], ['永安藥房', 'WING ON DISPENSARY', '#e9f2ea', '#0f6a43', 'pharmacy'],
  ['明興電器', 'MING HING ELECTRIC', '#13294a', '#f2d24a', 'hardware'], ['日昌五金', 'YAT CHEONG METALS', '#e6dfc8', '#1d2a5a', 'hardware'],
  ['和記五金', 'WO KEE METALS', '#2e5a3e', '#f1ead2', 'hardware'], ['萬興茶樓', 'MAN HING TEA HOUSE', '#8a1c14', '#f6dc92', 'food']];
const BLADES = [ // [text, colour, neon tubes (true) or light box (false), ground]
  ['酒家', '#ff3b22', true], ['燒臘', '#ff5a30', true], ['新華理髮', '#f0c95e', true], ['涼茶', '#24e6a0', true],
  ['藥行', '#0d6d45', false, '#eef7ee'], ['金行', '#ffc23c', true], ['明興電器', '#ffce52', true], ['麵家', '#ffb648', true],
  ['押店', '#38f0b0', true], ['萬興茶樓', '#3dffb0', true], ['永安藥房', '#0f7a4a', false, '#f0f8ee'], ['海景旅館', '#ff4a2c', true]];
const DEAD = { 7: 1, 11: 2 }; // letters whose tubes have gone out
const RECT = {
  board: (i) => [(i % 2) * 1024, Math.floor(i / 2) * 128, 1024, 128],
  blade: (i) => [i * 170, 780, 160, 640],
  poster: (i) => [(i % 12) * 170, 1430, 128, 176],
  card: (i) => [(i % 16) * 84, 1620, 72, 48],
  menu: (i) => [i * 340, 1700, 320, 160],
};
const uvOf = ([x, y, w, h], pad = 1) => { // corners in quad order (bottom left, bottom right, top right, top left)
  const a = (x + pad) / S, b = (x + w - pad) / S, t = 1 - (y + pad) / S, c = 1 - (y + h - pad) / S;
  return [[a, c], [b, c], [b, t], [a, t]];
};
function drawAtlas(c) {
  const r = rngOf(99);
  c.fillStyle = '#777'; c.fillRect(0, 0, S, S);
  const tubes = (ch, x, y, px, col, on) => { // painted letter on the board under the glass tubes, with the light they throw on it
    c.font = `700 ${px}px ${CJK}`; c.lineJoin = 'round'; c.fillStyle = '#3a342c'; c.fillText(ch, x, y);
    if (!on) return;
    c.save(); c.globalAlpha = 0.24; c.fillStyle = col; c.fillText(ch, x, y); c.shadowColor = col; c.strokeStyle = col;
    for (const [blur, a, lw] of [[px * 0.42, 0.42, 0.03], [px * 0.2, 0.4, 0.03], [px * 0.06, 0.34, 0.05]]) { c.shadowBlur = blur; c.globalAlpha = a; c.lineWidth = px * lw; c.strokeText(ch, x, y); } c.restore();
  };
  c.textAlign = 'center'; c.textBaseline = 'middle';
  BOARDS.forEach(([name, sub, bg, ink], i) => {
    const [x, y, w, h] = RECT.board(i);
    c.fillStyle = bg; c.fillRect(x, y, w, h);
    const g = c.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, 'rgba(0,0,0,0.28)'); g.addColorStop(0.35, 'rgba(255,255,255,0.05)'); g.addColorStop(1, 'rgba(0,0,0,0.3)');
    c.fillStyle = g; c.fillRect(x, y, w, h);
    c.strokeStyle = ink; c.lineWidth = 3; c.strokeRect(x + 9, y + 9, w - 18, h - 18);
    c.fillStyle = ink; c.font = `700 74px ${CJK}`;
    [...name].forEach((ch, k) => c.fillText(ch, x + w * (0.12 + 0.76 * (k / (name.length - 1))), y + h * 0.42));
    c.font = '700 21px Georgia,serif'; c.fillText(sub.split('').join(' '), x + w / 2, y + h * 0.83);
    // old plastic lit from behind by two rows of tubes: bright bands, dark joints and ends, one tube gone, yellowing, dirt washed to the edges
    c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
    c.globalCompositeOperation = 'multiply'; c.fillStyle = ['#f6e2ae', '#efe0b8', '#ecd29a', '#f2e6c6'][i % 4]; c.fillRect(x, y, w, h);
    const dead = r() < 0.6 ? Math.floor(r() * 6) : -1;
    { const g = c.createLinearGradient(0, y, 0, y + h); for (const [t, v] of [[0, 90], [0.12, 170], [0.3, 255], [0.5, 205], [0.7, 250], [0.88, 165], [1, 80]]) g.addColorStop(t, `rgb(${v},${v},${v})`); c.fillStyle = g; c.fillRect(x, y, w, h); }
    for (let k = 0; k <= 3; k++) { const q = x + (w * k) / 3, g = c.createLinearGradient(q - 46, 0, q + 46, 0); g.addColorStop(0, '#fff'); g.addColorStop(0.5, k % 3 ? '#a8a296' : '#6a6050'); g.addColorStop(1, '#fff'); c.fillStyle = g; c.fillRect(q - 46, y, 92, h); }
    if (dead >= 0) { const q = x + (w * (dead % 3) + w / 2) / 3, v = y + (dead < 3 ? 0.28 : 0.72) * h, g = c.createRadialGradient(q, v, 0, q, v, w * 0.17); g.addColorStop(0, '#4a4238'); g.addColorStop(0.6, '#857a68'); g.addColorStop(1, '#fff'); c.fillStyle = g; c.fillRect(q - w / 6, y, w / 3, h); }
    c.globalCompositeOperation = 'source-over';
    for (let k = 0; k < 90; k++) { const u = r() * w, up = r() < 0.7, l = h * (0.1 + r() * r() * 0.9), g = c.createLinearGradient(0, up ? y : y + h, 0, up ? y + l : y + h - l * 0.4), a = 0.1 + r() * 0.34; g.addColorStop(0, `rgba(38,24,10,${a})`); g.addColorStop(1, 'rgba(38,24,10,0)'); c.fillStyle = g; c.fillRect(x + u, up ? y : y + h - l * 0.4, 1.5 + r() * 9, up ? l : l * 0.4); }
    for (let k = 0; k < 14; k++) { const u = r() * w, v = r() < 0.5 ? r() * 14 : h - r() * 14, q = 8 + r() * 26, g = c.createRadialGradient(x + u, y + v, 0, x + u, y + v, q); g.addColorStop(0, `rgba(24,16,8,${0.3 + r() * 0.4})`); g.addColorStop(1, 'rgba(24,16,8,0)'); c.fillStyle = g; c.fillRect(x + u - q * 1.6, y + v - q, q * 3.2, q * 2); }
    if (i % 3 === 1) { c.strokeStyle = 'rgba(30,20,10,0.7)'; c.lineWidth = 1.6; c.beginPath(); let a = x + r() * w * 0.8, b = y; c.moveTo(a, b); for (let k = 0; k < 7; k++) { a += r() * 26 - 6; b += h / 7; c.lineTo(a, b); } c.stroke(); } // cracked
    for (const a of [0.02, 0.34, 0.66, 0.98]) for (const b of [0.1, 0.9]) { c.fillStyle = 'rgba(20,14,8,0.6)'; c.beginPath(); c.arc(x + w * a, y + h * b, 6, 0, 7); c.fill(); c.fillStyle = '#8c8474'; c.beginPath(); c.ellipse(x + w * a - 0.6, y + h * b - 0.8, 3, 3.6, 0, 0, 7); c.fill(); }
    c.restore();
  });
  BLADES.forEach(([text, col, neon, bg], i) => {
    const [x, y, w, h] = RECT.blade(i), step = (h - 40) / text.length, px = Math.min(w * 0.76, step * 0.86);
    c.fillStyle = neon ? ['#1a100c', '#0e1512', '#14100e'][i % 3] : WALKING ? '#a9b3a2' : bg; c.fillRect(x, y, w, h);
    if (neon) { c.save(); c.shadowColor = col; c.strokeStyle = col; c.shadowBlur = 26; c.globalAlpha = 0.45; c.lineWidth = 4; c.strokeRect(x + 7, y + 7, w - 14, h - 14); c.restore(); }
    else { c.strokeStyle = col; c.lineWidth = 7; c.strokeRect(x + 5, y + 5, w - 10, h - 10); }
    [...text].forEach((ch, k) => {
      const cy = y + 20 + step * (k + 0.5);
      if (neon) tubes(ch, x + w / 2, cy, px, col, DEAD[i] !== k); else { c.fillStyle = col; c.font = `700 ${px}px ${CJK}`; c.fillText(ch, x + w / 2, cy); }
    });
    if (!neon) for (let k = 0; k < 3; k++) { const g = c.createLinearGradient(x, 0, x + w, 0); g.addColorStop(0, 'rgba(0,0,0,0.35)'); g.addColorStop(0.2, 'rgba(0,0,0,0)'); g.addColorStop(0.8, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.35)'); c.fillStyle = g; if (!k) c.fillRect(x, y, w, h); }
    if (!neon) { c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.globalCompositeOperation = 'multiply'; c.fillStyle = '#efdcae'; c.fillRect(x, y, w, h); for (let k = 0; k < 4; k++) { const v = y + (h * (k + 0.5)) / 4, g = c.createRadialGradient(x + w / 2, v, 10, x + w / 2, v, 120); g.addColorStop(0, '#fff'); g.addColorStop(0.6, k === 2 ? '#7a7264' : '#d8d2c4'); g.addColorStop(1, '#8a8274'); c.fillStyle = g; c.fillRect(x, v - h / 8, w, h / 4); } c.restore(); }
    for (let k = 0; k < 40; k++) { const u = r() * w, l = h * r() * r() * 0.6, g = c.createLinearGradient(0, y, 0, y + l); g.addColorStop(0, `rgba(${neon ? '70,34,14' : '40,26,12'},${0.1 + r() * 0.35})`); g.addColorStop(1, 'rgba(40,26,12,0)'); c.fillStyle = g; c.fillRect(x + u, y, 1 + r() * 8, l); }
  });
  const words = ['大平賣', '涼茶', '金行', '押店', '餅家', '燒臘', '酒家', '米舖', '藥行', '麵家', '修理', '鐘錶'];
  for (let i = 0; i < 12; i++) {
    if (WALKING) { // on foot no street is papered with one bill: four ways of setting one out, on eight papers
      const [x, y, w, h] = RECT.poster(i), paper = ['#d8c49a', '#9a2018', '#cfd6cc', '#e2c75c', '#e6e0d0', '#b8c4cc', '#d8a89a', '#2f4a42'][(i * 3 + (i >> 2)) % 8], dark = paper === '#9a2018' || paper === '#2f4a42', ink = dark ? '#f0dca0' : ['#8a1c14', '#1e1a16', '#1c3a5a'][i % 3], t = words[i], kind = (i + (i >> 2)) % 4, mid = x + w / 2;
      c.fillStyle = paper; c.fillRect(x, y, w, h); c.fillStyle = ink; c.strokeStyle = ink;
      if (kind === 0) { const st = (h - 50) / t.length; c.font = `700 ${Math.min(66, st * 0.9)}px ${CJK}`; [...t].forEach((ch, k) => c.fillText(ch, mid, y + 14 + st * (k + 0.5))); for (let k = 0; k < 3; k++) c.fillRect(x + 14, y + h - 28 + k * 8, w - 28 - r() * 40, 3); }
      else if (kind === 1) { c.lineWidth = 4; c.strokeRect(x + 7, y + 7, w - 14, h - 14); c.lineWidth = 3; c.beginPath(); c.arc(mid, y + 66, 44, 0, 7); c.stroke(); c.font = `700 60px ${CJK}`; c.fillText(t[0], mid, y + 68); c.font = `700 ${Math.min(34, (w - 26) / Math.max(1, t.length - 1))}px ${CJK}`; c.fillText(t.slice(1), mid, y + 134); c.fillRect(x + 22, y + h - 20, w - 44, 4); }
      else if (kind === 2) { c.beginPath(); c.roundRect(mid - 20, y + 46, 40, 76, 8); c.fill(); c.fillRect(mid - 8, y + 20, 16, 30); c.fillStyle = paper; c.fillRect(mid - 14, y + 70, 28, 30); c.fillStyle = dark ? '#c8503a' : '#b0261a'; c.beginPath(); c.arc(mid, y + 85, 9, 0, 7); c.fill(); c.fillStyle = ink; c.fillRect(x, y + h - 46, w, 46); c.fillStyle = paper; c.font = `700 ${Math.min(34, (w - 12) / t.length)}px ${CJK}`; c.fillText(t, mid, y + h - 22); }
      else { c.font = `700 ${Math.min(36, (w - 14) / t.length)}px ${CJK}`; c.fillText(t, mid, y + 28); c.fillRect(x + 12, y + 50, w - 24, 2); for (let q = 0; q < 6; q++) for (let k = 0, v = y + 60; k < 9 && v < y + h - 36; k++, v += 11) if (r() < 0.85) c.fillRect(x + w - 20 - q * 19, v, 6 + r() * 5, 3 + r() * 4); c.fillStyle = 'rgba(176,38,26,0.85)'; c.fillRect(x + 14, y + h - 34, 24, 24); }
      for (let k = 0; k < 18; k++) { c.fillStyle = `rgba(60,44,26,${r() * 0.18})`; c.fillRect(x + r() * w, y + r() * h, r() * 40, r() * 18); }
      continue;
    }
    const [x, y, w, h] = RECT.poster(i), dark = i % 4 === 1;
    c.fillStyle = ['#d8c49a', '#9a2018', '#cfd6cc', '#e2c75c'][i % 4]; c.fillRect(x, y, w, h);
    c.fillStyle = dark ? '#f0dca0' : '#8a1c14';
    const t = words[i], st = (h - 50) / t.length; c.font = `700 ${Math.min(66, st * 0.9)}px ${CJK}`;
    [...t].forEach((ch, k) => c.fillText(ch, x + w * 0.5, y + 14 + st * (k + 0.5)));
    c.fillStyle = dark ? '#e8d8b0' : '#3a3026'; for (let k = 0; k < 3; k++) c.fillRect(x + 14, y + h - 28 + k * 8, w - 28 - r() * 40, 3);
    for (let k = 0; k < 18; k++) { c.fillStyle = `rgba(60,44,26,${r() * 0.18})`; c.fillRect(x + r() * w, y + r() * h, r() * 40, r() * 18); }
  }
  for (let i = 0; i < 16; i++) { const [x, y, w, h] = RECT.card(i); c.fillStyle = i % 3 ? '#efe6c8' : '#d23a22'; c.fillRect(x, y, w, h); c.fillStyle = i % 3 ? '#a01c14' : '#fff2c8'; c.font = '700 34px Georgia,serif'; c.fillText(`$${1 + Math.floor(r() * 9)}${r() < 0.5 ? '.' + Math.floor(1 + r() * 9) : Math.floor(r() * 9)}`, x + w / 2, y + h / 2); }
  for (let i = 0; i < 6; i++) { const [x, y, w, h] = RECT.menu(i); c.fillStyle = i % 2 ? '#f3efe0' : '#7a1a14'; c.fillRect(x, y, w, h); c.fillStyle = i % 2 ? '#8a1c14' : '#f3e2b0'; for (let k = 0; k < 9; k++) { const cx = x + 26 + k * 33; c.font = `700 24px ${CJK}`; [...words[(i * 3 + k) % 12]].slice(0, 2).forEach((ch, q) => c.fillText(ch, cx, y + 26 + q * 28)); c.font = '700 19px Georgia,serif'; c.fillText(String(1 + Math.floor(r() * 9)), cx, y + 100); c.fillText('00', cx, y + 124); } }
}
// water streaks and dirt that run down from every ledge: alpha only
function drawStains(c, w, h) {
  c.clearRect(0, 0, w, h); const r = rngOf(7);
  for (let col = 0; col < 4; col++) {
    const x0 = (col * w) / 4, W = w / 4;
    c.save(); c.beginPath(); c.rect(x0 + 2, 0, W - 4, h); c.clip();
    for (let k = 0; k < 30; k++) {
      const x = x0 + W * (0.5 + (r() + r() - 1) * 0.42), ww = 2 + r() * W * 0.09, l = h * (0.25 + r() * 0.72), a = 0.1 + r() * 0.3;
      for (const [o, q] of [[0, a], [ww * 0.3, a * 0.6]]) { const g = c.createLinearGradient(0, 0, 0, l); g.addColorStop(0, `rgba(255,255,255,${q})`); g.addColorStop(0.3, `rgba(255,255,255,${q * 0.75})`); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(x + o, 0, Math.max(1, ww - o * 2), l); }
    }
    c.restore();
  }
}
// live wall surfaces, 4 m square (the film replaces them with shaders in world space)
function drawWall(kind) {
  return (c, w, h) => {
    const r = rngOf(31 + kind.length);
    c.fillStyle = '#d6d6d6'; c.fillRect(0, 0, w, h);
    if (kind === 'tile') for (let y = 0; y < 80; y++) for (let x = 0; x < 80; x++) { const v = r(), g = WALKING ? Math.floor((v < 0.03 ? 168 : 208) + v * 16) : 188 + Math.floor(v * 60); c.fillStyle = `rgb(${g},${g},${g})`; c.fillRect((x * w) / 80 + 1, (y * h) / 80 + 1, w / 80 - 1, h / 80 - 1); if (WALKING) { c.fillStyle = 'rgba(40,38,32,0.5)'; c.fillRect((x * w) / 80, (y * h) / 80, w / 80, 1.6); c.fillRect((x * w) / 80, (y * h) / 80, 1.6, h / 80); } } // on foot: one glaze with dark joints, not a chequer of greys
    if (kind === 'brick') { c.fillStyle = '#8d8780'; c.fillRect(0, 0, w, h); for (let y = 0; y < 52; y++) for (let x = -1; x < 17; x++) { const g = 150 + Math.floor(r() * 95); c.fillStyle = `rgb(${g},${Math.floor(g * 0.96)},${Math.floor(g * 0.92)})`; c.fillRect(((x + (y % 2) * 0.5) * w) / 17 + 1, (y * h) / 52 + 1, w / 17 - 2, h / 52 - 2); } }
    for (let k = 0; k < 260; k++) { const x = r() * w, y = r() * h, q = 4 + r() * 50, d = r() < 0.65; for (const ox of [0, x < q ? w : -w]) { const g = c.createRadialGradient(x + ox, y, 0, x + ox, y, q); g.addColorStop(0, d ? `rgba(50,46,38,${0.05 + r() * 0.12})` : `rgba(255,252,240,${0.05 + r() * 0.14})`); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(x + ox - q, y - q, 2 * q, 2 * q); } }
    if (kind === 'render' || kind === 'paint') for (let k = 0; k < 7; k++) { // hairline cracks and patched cement
      let x = r() * w, y = r() * h; c.strokeStyle = 'rgba(30,26,20,0.55)'; c.lineWidth = 0.8 + r(); c.beginPath(); c.moveTo(x, y);
      for (let i = 0; i < 16; i++) { x += (r() - 0.5) * 26; y += r() * 17; c.lineTo(x, y); } c.stroke();
      if (k < 3) { c.fillStyle = 'rgba(120,120,112,0.5)'; c.fillRect(r() * w * 0.8, r() * h * 0.8, 40 + r() * 80, 30 + r() * 60); }
    }
  };
}

const WALLS = { render: ['#b9a98a', '#a7a392', '#8f9a8c', '#c0b49c', '#93897a'], tile: ['#8fa39a', '#b8b49e', '#8a9698', '#a58f84'], brick: ['#94705e', '#866656', '#9a8270'], paint: ['#7f9a88', '#b09282', '#8c9ca0', '#b8a880'] };
const ROOM_WALL = ['#c9d6c4', '#d9cfae', '#b9ccd0', '#d8b8a2', '#a9c2a8', '#e2ddcf'];
const COOL = [[0.4, 0.74, 0.72], [0.5, 0.8, 0.7], [0.36, 0.64, 0.7], [0.6, 0.8, 0.62]], PALE = ['#d8dcd4', '#c4d2ce', '#b6c8cc', '#dcd6c4', '#a9c0b8'], ROOM_PALE = ['#c9d6c4', '#b9ccd0', '#e2ddcf', '#a9c2b4', '#cdd3d0']; // on foot: rooms under tubes
// A shuffle that is the same in every engine: `sort` with a random comparator asks as often, and in such an order, as the engine likes.
// Written out here is what node's does with a short list (runs, then insertion by halves), so every street keeps the shops it had.
export function shuffled(A, r) {
  const less = () => r() - 0.5 < 0, n = A.length; if (n < 2) return A;
  let run = 2; const down = less(); while (run < n && less() === down) run++; if (down) A.splice(0, run, ...A.slice(0, run).reverse());
  for (let i = run; i < n; i++) { const v = A[i]; let a = 0, b = i; while (a < b) { const m = a + ((b - a) >> 1); if (less()) b = m; else a = m + 1; } A.splice(i, 1); A.splice(a, 0, v); }
  return A;
}
const SILKS = ['#7a2c32', '#345470', '#a88c50', '#54405e', '#3a6050', '#b0a898', '#96606a'];
const CLOTHS = ['#7e3a34', '#465f74', '#b0aa9a', '#56684f', '#9a7c48', '#665062', '#c0bcb0', '#2f3a4c', '#94706c', '#6e6e68'];

let rooms = 0; // so that the rooms of two kits have different numbers
// On foot: drawn glass, a little uneven, no two panes set quite alike, so that the street's lights break up in it differently from pane to pane.
function oldGlass(m) {
  if (!SHADED) return m; m.envMapIntensity = 0.38;
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPane;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPane = (modelMatrix * vec4(position, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vPane; float gH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }').replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 P = vPane; float u = P.x + P.z; vec2 id = floor(vec2(u / 1.1, P.y / 1.4)); vec3 lean = vec3(gH(id) - 0.5, gH(id + 7.0) - 0.5, gH(id + 13.0) - 0.5) * 0.16;
        lean += 0.035 * vec3(sin(u * 5.1 + 3.0 * sin(P.y * 2.3)), sin(P.y * 4.3 + 2.0 * sin(u * 3.1)), sin(u * 3.7 + P.y * 2.9)); normal = normalize(normal + (viewMatrix * vec4(lean, 0.0)).xyz); }`);
  }; m.customProgramCacheKey = () => 'fk.glass.old'; return m;
}

export function facadeKit(THREE, { seed = 1723 } = {}) {
  const W = meshWriter(THREE), { C, quad, box, tube, lathe, sheet } = W;
  const std = (name, o) => { const m = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.85, metalness: 0, ...o }); m.name = name; return m; };
  const age = (m) => { if (SHADED && m.map) { m.onBeforeCompile = (s) => grimeOn(THREE, s, { wall: true }); m.customProgramCacheKey = () => 'fk.wall.grime'; } }; // walls, and what is pasted on them
  const wallMat = (kind) => {
    const m = textMat(THREE, `fk.wall.${kind}`, WALKING ? 1024 : 512, WALKING ? 1024 : 512, 0xffffff, false, drawWall(kind));
    m.vertexColors = true; m.roughness = kind === 'tile' ? 0.45 : 0.9;
    if (m.map) { m.map.wrapS = m.map.wrapT = THREE.RepeatWrapping; m.map.repeat.set(0.25, 0.25); }
    if (SHADED && kind === 'tile') m.roughness = 0.75; // seen along the wall, small old tiles threw back the neon of a street they cannot see
    age(m);
    return m;
  };
  const signLit = textMat(THREE, 'fk.sign', S, S, 0x888888, true, drawAtlas);
  const stain = textMat(THREE, 'fk.stain', 256, 256, 0xffffff, false, drawStains);
  Object.assign(stain, { transparent: true, depthWrite: false, vertexColors: true, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const M = {
    wall: { render: wallMat('render'), tile: wallMat('tile'), brick: wallMat('brick'), paint: wallMat('paint') },
    stone: std('fk.stone'), metal: std('fk.metal', { metalness: 0.45, roughness: 0.5 }), prop: std('fk.prop', { roughness: 0.6 }),
    cloth: std('fk.cloth', { side: THREE.DoubleSide, roughness: 0.95 }), leaf: std('fk.leaf', { side: THREE.DoubleSide, roughness: 0.7 }),
    glass: oldGlass(new THREE.MeshStandardMaterial({ name: 'fk.glass', color: 0x20292c, roughness: 0.08, metalness: 0.4, transparent: true, opacity: 0.2, depthWrite: false })),
    room: new THREE.MeshBasicMaterial({ name: 'fk.room', color: 0xffffff, vertexColors: true, side: THREE.DoubleSide }),
    lamp: new THREE.MeshBasicMaterial({ name: 'fk.lamp', color: 0xffffff, vertexColors: true }), neon: new THREE.MeshBasicMaterial({ name: 'fk.neon', color: 0xffffff, vertexColors: true }),
    sign: signLit, paint: new THREE.MeshStandardMaterial({ name: 'fk.paintsign', color: 0xffffff, map: signLit.map, roughness: 0.55 }),
    stain,
  };
  signLit.emissiveIntensity = 0.7;
  { const print = textMat(THREE, 'fk.print', GOODS.size, GOODS.size, 0xffffff, false, drawGoods(rngOf)); print.vertexColors = true; print.roughness = 0.6; age(print); M.print = print; M.room.map = print.map ?? null; }
  M.wet = std('fk.wet', { roughness: 0.22 });
  if (WALKING) { for (const m of Object.values(M.wall)) m.roughness *= 0.68; stain.roughness = 0.34; } // on foot: it has rained for hours, the runs under every ledge shine
  W.plain.set('fk.room', GOODS.white); W.plain.set('fk.print', GOODS.white);
  let r = rngOf(seed), D = 2; // random stream and detail of the front being built
  const pick = (a) => a[Math.floor(r() * a.length)];
  const between = (a, b) => a + (b - a) * r();
  const jit = (hex, k = 0.12) => { const c = C(hex), q = 1 + (r() - 0.5) * 2 * k; return [c[0] * q * (1 + (r() - 0.5) * 0.06), c[1] * q, c[2] * q * (1 + (r() - 0.5) * 0.06)]; };

  const signs = WALKING ? litSigns(THREE, { W, M, rngOf, BOARDS }) : null; // on foot: signs that are light themselves, and what they throw on wall and road
  const crew = shopCrew(THREE, M.room, GOODS.white[0]);
  const Q = shopParts({ W, M, jit, pick, between, r: () => r(), detail: () => D, signs });
  const lived = signs && balconyLife({ W, M, jit, pick, between, r: () => r(), detail: () => D, CLOTHS, COOL }); // behind the panes of closed-in balconies
  const life = signs && roomLife({ W, M, S: signs, Q, r: () => r(), between });
  let makeNook = null; // the narrow places between the shops (facade-nooks.js), on foot

  // ---------- light inside a room ----------
  // lamps: [[u, y, d, colour, power], ...] -> factor for a surface point; amb is what bounces around the room
  const lightOf = (lamps, amb) => (u, y, d, a, m, e) => {
    const o = [amb[0], amb[1], amb[2]];
    for (const [lu, ly, ld, c, pw] of lamps) {
      const x = lu - u, v = ly - y, w = ld - d, q = x * x + v * v + w * w, l = Math.sqrt(q) || 1e-3;
      const f = pw * Math.max(0.12, (x * a + v * m + w * e) / l) / (q + 0.35);
      o[0] += c[0] * f; o[1] += c[1] * f; o[2] += c[2] * f;
    }
    if (signs) return lampTone(o, 1, { full: 0.26, low: 0.72, lid: 0.7 }).map((v) => v * 1.35); // on foot: amber in the light, brown-teal out of it
    return [o[0] * 1.35, o[1] * 1.35, o[2] * 1.35];
  };
  const WARM = [1, 0.62, 0.28], TUBE = [0.78, 1, 0.92], DAYL = [1, 0.95, 0.82], TV = [0.3, 0.5, 1], RED = [1, 0.12, 0.05];

  // On foot: every room and the opening one looks into it through, in the frame of its wall: walk-merge.js draws of a room only what can be seen that way.
  const boxes = [], boxed = (u0, u1, y0, y1, d0, d1, [a, b, c, e, d] = [u0, u1, y0, y1, d0]) => { if (WALKING) { const { x, z, nx, nz } = W.getFrame(); boxes.push({ id: ++rooms, x, z, nx, nz, u0, u1, y0, y1, d0, d1, open: [a - 0.02, b + 0.02, c - 0.02, e + 0.02, d] }); W.room(rooms); } };
  // The four sides of a hole in the wall. In the film's houses they face the wrong way and one looks past them into the house; on foot they face the street.
  const cheek = (m, a, b, c, d, col) => (WALKING ? quad(m, b, a, d, c, col) : quad(m, a, b, c, d, col));
  // The inside of a box, seen from the street: floor, ceiling, back and two side walls with the light on them.
  function roomShell(u0, u1, y0, y1, d0, d1, wall, floor, ceil, sh0, n = 3, open) {
    boxed(u0, u1, y0, y1, d0, d1, open);
    const dim = signs && boxShade(u0, u1, y0, y1, d1), sh = signs ? (u, y, d, a, m, e) => { const k = dim(u, y, d, a, m, e); return sh0(u, y, d, a, m, e).map((v) => v * k); } : sh0;
    const o = { sh, ao: true, div: [n, n] };
    quad(M.room, [u0, y0, d1], [u1, y0, d1], [u1, y1, d1], [u0, y1, d1], wall, o);
    quad(M.room, [u0, y0, d0], [u0, y0, d1], [u0, y1, d1], [u0, y1, d0], wall, o);
    quad(M.room, [u1, y0, d1], [u1, y0, d0], [u1, y1, d0], [u1, y1, d1], wall, o);
    quad(M.room, [u0, y0, d0], [u1, y0, d0], [u1, y0, d1], [u0, y0, d1], floor, o);
    quad(M.room, [u0, y1, d1], [u1, y1, d1], [u1, y1, d0], [u0, y1, d0], ceil, o);
  }

  if (signs) makeNook = nookKit({ W, M, S: signs, Q, life, crew, lightOf, roomShell, r: () => r(), pick, between, jit });

  // ---------- windows ----------
  // Room behind a window of a flat. kind: warm | cool | tv | altar | dim | dark
  function flat(u, y, w, h, rec, kind, near, tight = false) { // tight: no wider than its window (a closed-in balcony at the corner of a house)
    const u0 = u - w / 2 - (tight ? 0 : 0.3), u1 = u + w / 2 + (tight ? 0 : 0.35), y0 = y - h / 2 - (D > 1 ? 0.75 : 0.25), y1 = y + h / 2 + 0.3, d1 = -rec - Math.min(near, D > 1 ? between(1.5, 2.3) : 1.1);
    const wall = C(pick(ROOM_WALL)), mid = -rec + (d1 + rec) * 0.55, lu = u + (r() - 0.5) * w * 0.7;
    const K = { warm: [[[lu, y1 - 0.5, mid, WARM, between(0.35, 0.75)]], [0.09, 0.05, 0.022]], cool: [[[lu, y1 - 0.12, mid, TUBE, between(0.4, 0.75)]], [0.07, 0.095, 0.085]],
      tv: [[[u - w * 0.3, y - 0.3, mid, TV, 0.28]], [0.008, 0.014, 0.03]], altar: [[[lu, y + 0.15, d1 + 0.25, RED, 0.16]], [0.012, 0.004, 0.003]],
      dim: [[[lu, y1 - 0.3, d1 + 0.3, WARM, 0.1]], [0.016, 0.011, 0.006]], dark: [[], [0.006, 0.008, 0.01]] }[kind];
    const sh = lightOf(K[0], K[1]), n = D > 1 && kind !== 'dark' ? 3 : 1;
    roomShell(u0, u1, y0, y1, -rec, d1, wall, C('#6a4a34'), C('#d8d4c8'), sh, n, [u - w / 2, u + w / 2, y - h / 2, y + h / 2, 0.05 - rec]);
    if (kind === 'dark' || D < 1) return sh;
    const L = K[0][0], bx = (cu, cy, cd, a, b, c, hex) => box(M.room, cu, cy, cd, a, b, c, jit(hex), { sh });
    if (kind === 'warm' && D > 1) { tube(M.room, [[L[0], y1, L[2]], [L[0], L[1] + 0.1, L[2]]], 0.008, 3, [0.02, 0.02, 0.02]); lathe(M.lamp, L[0], L[1], L[2], [[0.001, -0.05], [0.055, 0], [0.03, 0.07]], 6, [1.0, 0.72, 0.38]); lathe(M.room, L[0], L[1] + 0.02, L[2], [[0.19, 0], [0.06, 0.13], [0.02, 0.15]], 8, [0.42, 0.2, 0.07]); }
    if (kind === 'cool') box(M.lamp, L[0], y1 - 0.05, L[2], Math.min(1.1, w * 0.8), 0.045, 0.05, [0.8, 1, 0.94]);
    if (kind === 'tv') box(M.lamp, L[0], L[1], d1 + 0.35, 0.55, 0.4, 0.05, [0.3, 0.5, 0.95], { ry: 0.3 });
    if (kind === 'altar') for (const s of [-0.12, 0.12]) box(M.lamp, L[0] + s, L[1], L[2], 0.04, 0.09, 0.04, [1, 0.14, 0.05]);
    // furniture: wardrobe, shelf, picture, calendar, someone's coats
    bx(u0 + 0.35, y0 + 0.95, d1 + 0.25, 0.65, 1.7 + r() * 0.3, 0.45, '#5c3f2a');
    if (D > 1) {
      if (r() < 0.6) { bx(u + w * 0.2, y + 0.25, d1 + 0.12, 0.7, 0.03, 0.2, '#5a422c'); for (let k = 0; k < 5; k++) bx(u + w * 0.2 - 0.28 + k * 0.13, y + 0.36, d1 + 0.12, 0.05 + r() * 0.05, 0.12 + r() * 0.12, 0.1, pick(CLOTHS)); }
      if (r() < 0.6) bx(u + (r() - 0.3) * w * 0.6, y + 0.35 + r() * 0.2, d1 + 0.02, 0.32, 0.42, 0.02, pick(['#c23a2a', '#e6dcc0', '#3d5a52']));
      if (r() < 0.35) for (let k = 0; k < 4; k++) bx(u1 - 0.2 - k * 0.1, y - 0.05, mid - 0.1, 0.07, 0.7, 0.4, pick(CLOTHS)); // coats on a rail
      if (r() < 0.22) { // somebody home, with the lamp behind them: dark against the room, with shoulders, arms and hair
        const pu = u + (r() - 0.5) * w * 0.5, pd = mid - 0.1, sk = C('#8a5c44').map((v) => v * 0.45), co = jit(pick(CLOTHS)).map((v) => v * 0.34), hair = C('#120f0d'), grey = r() >= 0.5;
        lathe(M.room, pu, y0, pd, [[0.17, 0.55], [0.17, 0.95], [0.21, 1.3], [0.05, 1.47]], 6, co, sh);
        for (const s of [-1, 1]) box(M.room, pu + s * 0.225, y0 + 1.04, pd, 0.075, 0.6, 0.1, co, { sh });
        lathe(M.room, pu, y0 + 1.6, pd, [[0.02, -0.14], [0.085, -0.06], [0.09, 0.05], [0.01, 0.13]], 6, sk, sh);
        lathe(M.room, pu, y0 + 1.6, pd - 0.012, [[0.1, -0.01], [0.095, 0.09], [0.01, 0.15]], 6, grey ? C('#3c3a38') : hair, sh);
      }
    }
    return sh;
  }
  // hanging cloth between u0 and u1, gathered in folds; lit from behind when the room is on
  function curtain(u0, u1, y0, y1, d, col, sh, bright) {
    const n = Math.max(3, Math.round((u1 - u0) / (D > 1 ? 0.045 : 0.16))), ph = r() * 6;
    sheet(M.room, n, 1, (s, t) => [u0 + (u1 - u0) * s, y0 + (y1 - y0) * t, d + Math.sin(s * n * 1.55 + ph) * 0.028], (s, t) => {
      const f = bright * (0.55 + 0.45 * Math.sin(s * n * 1.55 + ph + 1.2)) * (0.65 + 0.35 * t); return [col[0] * f, col[1] * f, col[2] * f];
    });
  }
  // metal window: frame, sashes (some slid open or swung out), glass, blind or curtains, room
  function windowIn(u, y, w, h, o = {}) {
    if (WALKING && D > 0 && !o.lived) { W.ghost(() => windowIn(u, y, w, h, { ...o, lived: 'film' })); aside(u, y, () => windowIn(u, y, w, h, { ...o, lived: 'walk' })); return; } // the film's window still draws its chances, so the shops below stay as they are
    const near2 = D > 1 && y < 6.6, rec = o.rec ?? 0.17, kind = o.kind, fr = o.frame, wall = o.wall, tint = o.tint;
    const L = u - w / 2, R = u + w / 2, B = y - h / 2, T = y + h / 2, dk = [tint[0] * 0.7, tint[1] * 0.7, tint[2] * 0.7];
    if (D < 1 && WALKING) { aside(u, y, () => farWindow(u, y, w, h, kind, fr)); box(M.stone, u, B - 0.05, 0.05, w + 0.15, 0.08, 0.14, dk, { only: 'f' }); return; }
    if (D < 1) { quad(M.room, [L, B, 0.012], [R, B, 0.012], [R, T, 0.012], [L, T, 0.012], null, { cols: { warm: [0.32, 0.19, 0.08], cool: [0.2, 0.28, 0.25], tv: [0.03, 0.05, 0.11] }[kind] ? Array(4).fill({ warm: [0.32, 0.19, 0.08], cool: [0.2, 0.28, 0.25], tv: [0.03, 0.05, 0.11] }[kind]).map((c, i) => c.map((v) => v * (i > 1 ? 1 : 0.55))) : Array(4).fill([0.004, 0.006, 0.008]) }); box(M.stone, u, B - 0.05, 0.05, w + 0.15, 0.08, 0.14, dk); return; }
    cheek(wall, [L, B, -rec], [L, B, 0], [L, T, 0], [L, T, -rec], dk); cheek(wall, [R, B, 0], [R, B, -rec], [R, T, -rec], [R, T, 0], dk);
    cheek(wall, [L, T, 0], [R, T, 0], [R, T, -rec], [L, T, -rec], dk); cheek(M.stone, [L, B, -rec], [R, B, -rec], [R, B, 0], [L, B, 0], dk);
    const sh = o.lived === 'walk' ? home(u, y, w, h, rec, o) : flat(u, y, w, h, rec + 0.05, kind, o.near ?? 9), on = { warm: 1, cool: 1, tv: 0.25, altar: 0.1, dim: 0.14, dark: 0.02 }[kind];
    // frame
    if (o.closed && (r() < 0.8)) lived.things(L, R, B, T, -rec - 0.045, typeof sh === 'number' ? sh : 0.12); const fd = -rec + 0.02, ft = 0.045, bar = (cu, cy, a, b, t = 0.05) => box(M.metal, cu, cy, fd, a, b, t, fr);
    bar(u, B + ft / 2, w, ft); bar(u, T - ft / 2, w, ft); bar(L + ft / 2, y, ft, h); bar(R - ft / 2, y, ft, h);
    const n = o.panes ?? (w > 1.9 ? 4 : w > 1.1 ? 3 : 2), tr = h > 1.15 ? T - h * 0.27 : T, pw = (w - 2 * ft) / n;
    if (tr < T) bar(u, tr, w, 0.05);
    const pane = (a, b, c, e, d, ry = 0) => { // one sash: thin frame round a sheet of glass, hinged at its left or right edge
      const cu = (a + b) / 2, cy = (c + e) / 2, pwid = b - a, ph = e - c, s = 0.028;
      if (!ry) { // fixed or sliding sash: seen square on, so its bars need no sides beyond the nearest storeys
        const f = near2 ? {} : { only: 'f' };
        quad(M.glass, [a, c, d], [b, c, d], [b, e, d], [a, e, d], C('#fff')); box(M.metal, a + s / 2, cy, d, s, ph, 0.03, fr, f); box(M.metal, b - s / 2, cy, d, s, ph, 0.03, fr, f);
        if (D > 1) { box(M.metal, cu, c + s / 2, d, pwid, s, 0.03, fr, { only: 'f' }); box(M.metal, cu, e - s / 2, d, pwid, s, 0.03, fr, { only: 'f' }); } return;
      }
      const hinge = ry > 0 ? a : b, q = ry > 0 ? 1 : -1, ang = Math.abs(ry), cx = hinge + q * Math.cos(ang) * pwid / 2, cd = d + Math.sin(ang) * pwid / 2, e1 = [hinge, d], e2 = [hinge + q * Math.cos(ang) * pwid, d + Math.sin(ang) * pwid];
      const A = q > 0 ? e1 : e2, Bq = q > 0 ? e2 : e1; quad(M.glass, [A[0], c, A[1]], [Bq[0], c, Bq[1]], [Bq[0], e, Bq[1]], [A[0], e, A[1]], C('#fff'));
      const rt = -q * ang; for (const v of [c + s / 2, e - s / 2]) box(M.metal, cx, v, cd, pwid, s, 0.025, fr, { ry: rt, back: true });
      for (const f of [0.02, 0.98]) box(M.metal, hinge + q * Math.cos(ang) * pwid * f, cy, d + Math.sin(ang) * pwid * f, s, ph, 0.025, fr, { ry: rt, back: true });
    };
    const casement = r() < 0.4;
    for (let i = 0; i < n; i++) {
      const a = L + ft + pw * i, b = a + pw, open = r();
      if (casement) pane(a, b, B + ft, tr, fd + 0.02, D > 0 && open < 0.24 ? (i % 2 ? -1 : 1) * between(0.35, 1.3) : 0);
      else { const slid = i % 2 && open < 0.3 ? -pw * between(0.4, 0.9) : 0; pane(a + slid, b + slid, B + ft, tr, fd + (i % 2 ? 0.015 : -0.015)); }
      if (tr < T) pane(a, b, tr, T - ft, fd);
    }
    if (o.lived === 'walk') return;
    // blind or curtains, every flat its own
    const dress = r(), cd = -rec - 0.07, bright = on * (kind === 'cool' ? 0.46 : 0.42), tone = kind === 'cool' ? [0.75, 1, 0.9] : kind === 'tv' ? [0.4, 0.6, 1] : [1, 0.72, 0.42];
    const cloth = jit(pick(CLOTHS), 0.25), cc = cloth.map((v, i) => (v * 0.8 + 0.14) * tone[i]), bg = bright + 0.012;
    if (dress < 0.24) curtain(L, L + w * between(0.18, 0.42), B, T, cd, cc, sh, bg), r() < 0.7 && curtain(R - w * between(0.16, 0.36), R, B, T, cd, cc, sh, bg);
    else if (dress < 0.4) curtain(L, R, B + h * (r() < 0.5 ? 0 : 0.4), T, cd, cc, sh, bg);
    else if (dress < 0.56) { const k = Math.round((h * between(0.3, 0.85)) / 0.055), sl = jit('#d8d2bc', 0.1).map((v, i) => v * bg * tone[i] * 0.8); for (let i = 0; i < (D > 1 ? k : 0); i++) box(M.room, u, T - 0.04 - i * 0.055, cd, w - 0.06, 0.006, 0.045, sl, { rx: 0.75, back: true }); if (D < 2) { const m = WALKING ? Math.min(9, Math.ceil(k / 2)) : 1, s = k * 0.055 / m; for (let i = 0; i < m; i++) { const a = T - i * s, lo = sl.map((v) => v * 0.45); quad(M.room, [L, a - s, cd], [R, a - s, cd], [R, a, cd], [L, a, cd], sl, m > 1 ? { cols: [lo, lo.map((v) => v * 0.8), sl.map((v) => v * 0.85), sl] } : {}); } } } // venetian blind
    else if (dress < 0.64) quad(M.room, [L, B, cd], [L + w / 2, B, cd], [L + w / 2, T, cd], [L, T, cd], C('#b9b49c').map((v, i) => v * bg * tone[i])); // newspaper
  }
  // What a walker sees behind the panes: about four windows in ten lit, no two alike; in the others the street lies in the glass.
  function home(u, y, w, h, rec, o) {
    const L = u - w / 2, R = u + w / 2, B = y - h / 2, T = y + h / 2, z = -rec - 0.05, near = o.near ?? 9, shut = near < 0.6, q = (a, b, c, e, d, cols) => quad(M.room, [a, c, d], [b, c, d], [b, e, d], [a, e, d], null, { cols }), g = (c, ...k) => k.map((v) => c.map((x) => x * v));
    const v = r() / (o.busy ?? 1), amber = r() < 0.55, glow = pick(amber ? [[1, 0.6, 0.25], [1, 0.52, 0.19], [1, 0.72, 0.4]] : COOL); // the film's panes: muted amber and teal, never white
    if (v < 0.33 && !shut && !amber) { // a room under tubes: the ceiling is what one sees from the pavement
      const tight = rec < 0.1 ? 0 : 0.22, k = between(0.24, 0.44) * (o.closed ? 0.7 : 1), c = jit(pick(PALE), 0.12).map((e, i) => e * glow[i] * k);
      tubeRoom(L - tight, R + tight, B, T, z, Math.min(near - 0.1, between(1.7, 2.6)), glow, k, { tight }); const what = r();
      if (what < 0.3) blind(L, R, T - h * between(0.25, 0.6), T, z + 0.012, c); else if (what < 0.62) { curtain(L, L + w * between(0.14, 0.32), B, T, z, c, null, 0.8); if (r() < 0.5) curtain(R - w * between(0.12, 0.3), R, B, T, z, c, null, 0.8); }
      if (r() < 0.3) person(L + w * between(0.3, 0.7), B, z - 0.35, h, glow.map((e) => e * 0.018));
      return null;
    }
    if (v < 0.33 && !shut) { // one looks in: the lamp, the wardrobe, a curtain pushed aside
      const kind = glow[0] === 1 ? 'warm' : 'cool', sh = flat(u, y, w, h, rec + 0.05, kind, near, rec < 0.1), bright = 0.4;
      if (D < 2) { const x = L + w * between(0.25, 0.75), v0 = T - h * 0.16; if (kind === 'warm') { box(M.room, x, (T + v0) / 2, z - 0.4, 0.015, T - v0 + 0.2, 0.01, [0.02, 0.02, 0.02], { only: 'f' }); lathe(M.lamp, x, v0, z - 0.4, [[0.13, -0.05], [0.05, 0.06], [0.01, 0.08]], 6, [1, 0.62, 0.28]); } }
      const c = jit(pick(CLOTHS), 0.25).map((e, i) => (e * 0.8 + 0.12) * glow[i]); if (r() < 0.75) curtain(L, L + w * between(0.14, 0.34), B, T, z - 0.03, c, sh, bright); if (r() < 0.6) curtain(R - w * between(0.12, 0.3), R, B, T, z - 0.03, c, sh, bright);
      if (r() < 0.45) person(L + w * between(0.3, 0.7), B, z - 0.06, h, [0.007, 0.005, 0.004]);
      return sh;
    }
    if (v < 0.46) { // closed: a curtain or a blind with the lamp behind it, now and then somebody's shadow on it
      const m = L + w * between(0.25, 0.75), k = between(0.22, 0.42) * (o.closed ? 0.62 : 1), top = T - (r() < 0.3 ? h * 0.27 : 0), c = jit(pick(amber ? ['#c9b48c', '#b98a6a', '#a8b29a', '#c2a06a', '#9ab0b0', '#b4746a'] : PALE), 0.2).map((e, i) => (e * 0.85 + 0.12) * glow[i] * k * 1.7), fall = (a, b) => Math.exp(-(((a - m) / (0.45 * w + 0.35)) ** 2) - (((b - T + 0.35) / (0.9 * h)) ** 2)) + 0.16;
      if (top < T) q(L, R, top, T, z - 0.02, g(glow, 0.3 * k, 0.3 * k, 0.42 * k, 0.42 * k));
      if (r() < 0.62) { const n = Math.max(6, Math.round(w / (D > 1 ? 0.085 : 0.19))), ph = r() * 6, gap = between(0.3, 0.7); sheet(M.room, n, 2, (s, t) => [L + w * s, B + (top - B) * t, z + Math.sin(s * n * 1.5 + ph) * 0.02], (s, t) => { const f = fall(L + w * s, B + h * t) * (0.62 + 0.38 * Math.sin(s * n * 1.5 + ph + 1)) * (Math.abs(s - gap) < 0.6 / n ? 1.9 : 1); return c.map((e) => e * f); }); }
      else { const n = Math.round((top - B) / (D > 1 ? 0.075 : 0.15)), s = (top - B) / n, lift = r() < 0.4 ? Math.floor(n * between(0.2, 0.55)) : 0; for (let i = lift; i < n; i++) { const a = B + i * s, f = fall(L, a), m2 = fall(m, a), e = fall(R, a); for (const [x0, x1, p, t] of [[L, m, f, m2], [m, R, m2, e]]) q(x0, x1, a, a + s, z, [g(c, 0.32 * p)[0], g(c, 0.32 * t)[0], g(c, 1.05 * t)[0], g(c, 1.05 * p)[0]]); } if (lift) q(L, R, B, B + lift * s, z - 0.02, g(glow, 0.1, 0.1, 0.24, 0.24)); }
      if (r() < 0.36 && w > 0.8) person(L + w * between(0.3, 0.7), B, z + 0.028, h, c.map((e) => e * 0.16));
      return null;
    }
    if (o.closed && v < 0.76) return lived.inner(L, R, B, T, z); // a closed-in balcony: one looks through it at the lit door of the flat
    // unlit: what stands across the road lies in the panes, each hung a little differently; a curtain or the household god's red bulbs behind
    const n = Math.max(2, Math.round(w / 0.55)), lampAt = [r(), r(), r()], hue = [[0.15, 0.09, 0.042], [0.085, 0.055, 0.03], pick([[0.02, 0.085, 0.066], [0.12, 0.032, 0.02], [0.1, 0.062, 0.03]])];
    for (let i = 0; i < n; i++) { const a = L + w * i / n, b = L + w * (i + 1) / n, tilt = (r() - 0.5) * 0.35, k = between(0.75, 1.3), m = y + tilt * h * 0.5, sky = [0.034 * k, 0.054 * k, 0.066 * k], mid = [0.018 * k, 0.026 * k, 0.031 * k], low = [0.06 * k, 0.04 * k, 0.022 * k];
      q(a, b, m, T, z, [mid, mid, sky, sky]); q(a, b, B, m, z, [low, low.map((e) => e * 0.7), mid, mid]); }
    lampAt.forEach((s, i) => { const x = L + w * (0.1 + 0.8 * s), v0 = B + h * between(0.1, 0.6), a = between(0.05, 0.13), l = h * between(0.06, 0.2), c = hue[i], o0 = [0.026, 0.024, 0.021]; q(x - a, x, v0 - l, v0, z + 0.002, [o0, o0, c, o0]); q(x, x + a, v0 - l, v0, z + 0.002, [o0, o0, o0, c]); q(x - a, x, v0, v0 + a * 0.9, z + 0.002, [o0, c, o0, o0]); q(x, x + a, v0, v0 + a * 0.9, z + 0.002, [c, o0, o0, o0]); }); // lamps across the way, drawn out by the wet pane
    const c = jit(pick(CLOTHS), 0.2).map((e, i) => e * [0.05, 0.055, 0.055][i] + 0.004); if (r() < 0.6) curtain(L, L + w * between(0.15, 0.42), B, T, z + 0.03, c, null, 1); if (r() < 0.4) curtain(R - w * between(0.12, 0.35), R, B, T, z + 0.03, c, null, 1);
    if (v > 0.93) for (const e of [-0.1, 0.1]) { const x = u + w * 0.15 + e; box(M.lamp, x, B + h * 0.42, z + 0.01, 0.035, 0.07, 0.02, [0.95, 0.1, 0.04], { only: 'f' }); q(x - 0.13, x + 0.13, B + h * 0.3, B + h * 0.55, z + 0.004, g([0.16, 0.014, 0.007], 1, 1, 0.6, 0.6)); }
    return null;
  }
  // A room lit by tubes, seen from the street below through its window: the ceiling with its lamps, pale walls that darken
  // downwards, a cupboard or shelves, a picture. No light worked out: the falling off is in the corner colours.
  function tubeRoom(L, R, B, T, z, dep, glow, k, { rows = 1, bare = false, soft = false, tight = 0 } = {}) { // soft: a whole storey behind glass, where a bright ceiling would read as one pale sheet: the light keeps to the lamps
    const top = T + 0.2, d1 = z - dep, w = R - L, wall = C(pick(ROOM_PALE)), g = (...f) => f.map((e) => wall.map((v, i) => v * glow[i] * k * e)), Q4 = (a, b, c, d, cols) => quad(M.room, a, b, c, d, null, { cols });
    boxed(L, R, B, top, z, d1, [L + tight - 0.06, R - tight + 0.06, B - 0.06, T + 0.06, z + (tight ? 0.05 : 0)]);
    const n = Math.max(1, Math.round(w / 2.1)), half = Math.min(0.62, w * 0.36), m = (B + top) / 2 + 0.1;
    Q4([L, top, d1], [R, top, d1], [R, top, z], [L, top, z], soft ? g(0.6, 0.6, 0.2, 0.2) : g(0.62, 0.62, 0.92, 0.92));
    Q4([L, B, d1], [R, B, d1], [R, m, d1], [L, m, d1], g(0.2, 0.26, 0.82, 0.7)); Q4([L, m, d1], [R, m, d1], [R, top, d1], [L, top, d1], g(0.7, 0.82, 0.62, 0.54));
    Q4([L, B, z], [L, B, d1], [L, top, d1], [L, top, z], g(0.12, 0.18, 0.5, 0.42)); Q4([R, B, d1], [R, B, z], [R, top, z], [R, top, d1], g(0.24, 0.16, 0.5, 0.6));
    for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) { const x = L + w * (i + 0.5) / n, d = z - dep * (soft ? 0.62 : rows > 1 ? 0.2 + 0.52 * j : 0.4), y = T - (soft ? 0.3 : 0.14), l = half * 2; if (soft && r() < 0.3) continue; // hung low enough to be seen from the pavement, each with its glow on what is behind it
      box(M.room, x, y + 0.055, d, l + 0.1, 0.035, 0.16, g(0.9)[0], { back: true }); box(M.lamp, x, y, d, l, 0.055, 0.055, glow.map((v) => v * (soft ? 0.3 + 0.9 * k : 0.5 + 1.6 * k))); if (soft) { const a = T - 0.1, dim = g(0.24)[0], lit = g(1.15)[0]; Q4([x - l, a, d - 0.1], [x, a, d - 0.1], [x, a, d + 0.7], [x - l, a, d + 0.7], [dim, lit, dim, dim]); Q4([x, a, d - 0.1], [x + l, a, d - 0.1], [x + l, a, d + 0.7], [x, a, d + 0.7], [lit, dim, dim, dim]); } if (D > 1) for (const e of [-0.8, 0.8]) box(M.room, x + e * half, (y + top) / 2, d, 0.012, top - y, 0.012, [0.03, 0.035, 0.035], { only: 'f' });
      const v = T - 0.2, s = l * 0.62, hot = g(1.5)[0], off = g(0.72)[0]; if (!j) { Q4([x - s, v - 0.34, d1 + 0.004], [x, v - 0.34, d1 + 0.004], [x, v, d1 + 0.004], [x - s, v, d1 + 0.004], [off, off, hot, off]); Q4([x, v - 0.34, d1 + 0.004], [x + s, v - 0.34, d1 + 0.004], [x + s, v, d1 + 0.004], [x, v, d1 + 0.004], [off, off, off, hot]); } }
    if (bare) return;
    for (let q = 0, N = Math.max(1, Math.round(w / 1.5)); q < N; q++) { if (N > 1 && r() < 0.2) continue; const x = L + w * (q + between(0.25, 0.75)) / N, hh = Math.min(top - B - 0.35, between(0.7, 1.3)), a = between(0.5, 0.9), c = jit(pick(['#7c8a86', '#8a7a62', '#5f7072', '#9aa09a']), 0.15).map((v, i) => v * glow[i] * k * 0.6); box(M.room, x, B + hh / 2, d1 + 0.2, Math.min(a, w * 0.6), hh, 0.36, c); if (D > 1) for (const e of [0.34, 0.67]) box(M.room, x, B + hh * e, d1 + 0.385, Math.min(a, w * 0.6), 0.02, 0.01, c.map((v) => v * 0.4), { only: 'f' }); // cupboard, and what is stacked on it
      for (let i = 0; i < (D > 1 ? 3 : 1); i++) box(M.room, x - 0.2 + i * 0.2, B + hh + 0.09, d1 + 0.2, 0.17, 0.18, 0.25, jit(pick(CLOTHS), 0.2).map((v, q) => v * glow[q] * k)); }
    if (r() < 0.55) { const x = L + w * between(0.15, 0.85), y = Math.min(T - 0.2, B + between(0.7, 1.1)), c = pick([[0.5, 0.1, 0.06], [0.6, 0.55, 0.4], [0.1, 0.22, 0.24]]).map((v) => v * k); quad(M.room, [x - 0.17, y - 0.24, d1 + 0.012], [x + 0.17, y - 0.24, d1 + 0.012], [x + 0.17, y + 0.24, d1 + 0.012], [x - 0.17, y + 0.24, d1 + 0.012], c); }
  }
  function blind(a, b, y0, y1, d, c) { // slats, each darker along its lower edge
    const n = Math.max(3, Math.round((y1 - y0) / (D > 1 ? 0.075 : 0.15))), s = (y1 - y0) / n, lo = c.map((v) => v * 0.34); for (let i = 0; i < n; i++) quad(M.room, [a, y0 + i * s, d], [b, y0 + i * s, d], [b, y0 + (i + 1) * s, d], [a, y0 + (i + 1) * s, d], null, { cols: [lo, lo, c, c] });
  }
  // On foot: a whole storey behind glass from pier to pier, an office, a clinic, a dance school. A few in every street, so that the row has bands of cool light.
  function glazedFloor(len, y0, y1, st, wq) {
    const use = pick(['office', 'office', 'clinic', 'dance']), e = 0.34, L = -len / 2 + e, R = len / 2 - e, B = y0 + (use === 'dance' ? 0.42 : 0.82), T = y1 - 0.34, z = -0.2, AMBER = [[1, 0.6, 0.28], [1, 0.52, 0.2], [0.95, 0.68, 0.38]], house = r() < 0.5, fr = st.sash.map((v) => v * 0.7), rooms = Math.max(1, Math.round((R - L) / 5.4)), rw = (R - L) / rooms;
    wq(-len / 2, L, y0, y1); wq(R, len / 2, y0, y1); wq(L, R, y0, B); wq(L, R, T, y1); box(M.stone, 0, B - 0.04, 0.06, R - L + 0.1, 0.09, 0.22, st.trim, { ch: D > 1 ? 0.018 : 0 }); box(M.stone, 0, T + 0.05, 0.1, R - L + 0.2, 0.08, 0.32, st.trim, { back: true });
    const dk = st.tint.map((v) => v * 0.5); cheek(M.stone, [L, B, z], [L, B, 0], [L, T, 0], [L, T, z], dk); cheek(M.stone, [R, B, 0], [R, B, z], [R, T, z], [R, T, 0], dk); cheek(M.stone, [L, T, 0], [R, T, 0], [R, T, z], [L, T, z], dk);
    for (let i = 0; i < rooms; i++) {
      const a = L + rw * i + 0.05, b = a + rw - 0.1, on = i === 0 || r() < 0.62, glow = pick((r() < 0.72) === house ? AMBER : COOL), k = between(0.2, 0.34), n = Math.max(2, Math.round(rw / 1.05)), pw = (b - a) / n; box(M.stone, a - 0.05, (B + T) / 2, z + 0.03, 0.16, T - B, 0.1, dk);
      if (!on) { const s = [0.034, 0.054, 0.066], q = [0.016, 0.023, 0.028]; for (let j = 0; j < n; j++) { const v = between(0.7, 1.35); quad(M.room, [a + pw * j, B, z - 0.03], [a + pw * (j + 1), B, z - 0.03], [a + pw * (j + 1), T, z - 0.03], [a + pw * j, T, z - 0.03], null, { cols: [q, q, s, s].map((c) => c.map((x) => x * v)) }); } }
      else {
        tubeRoom(a, b, B, T, z - 0.03, 2.7, glow, k, { bare: use === 'dance', soft: true }); if (use === 'dance') box(M.room, (a + b) / 2, B + 0.75, z - 2.62, (b - a) * 0.96, 0.05, 0.08, [0.1, 0.07, 0.04]); const pale = jit(pick(PALE), 0.1).map((v, q) => v * glow[q] * k * 0.8);
        if (use === 'office') for (let j = 0, was = 0; j < n; j++) { const v = r(), drop = v < 0.2 ? 1 : v < 0.8 ? between(0.2, 0.65) : v < 0.9 ? was : 0; was = drop; if (drop) blind(a + pw * j + 0.03, a + pw * (j + 1) - 0.03, T - (T - B) * drop, T, z - 0.05, pale.map((e) => e * between(0.7, 1))); }
        if (use === 'clinic') { const c = jit(pick(CLOTHS), 0.2).map((v, q) => (v * 0.7 + 0.12) * glow[q] * k * 1.1); for (let j = 0; j < n; j++) { const v = r(); if (v < 0.8) curtain(a + pw * j, a + pw * (j + (v < 0.12 ? 0.45 : 1)), B, v < 0.3 ? T : B + (T - B) * 0.42, z - 0.06, c, null, 0.75); } } // half curtains, some drawn right up
        if (use === 'dance') for (let j = 0; j <= n; j += 2) curtain(Math.max(a, a + pw * j - 0.3), Math.min(b, a + pw * j + 0.3), B, T, z - 0.06, pale.map((v) => v * 0.8), null, 0.8);
        if (use !== 'dance') for (let x = a + between(0.1, 0.5); x < b - 0.4;) { const w = between(0.18, 0.5), h = between(0.14, 0.5), dark = jit(pick(CLOTHS), 0.2).map((v, q) => v * glow[q] * k * 0.3 + 0.004); if (r() < 0.55) quad(M.room, [x, B, z - 0.12], [x + w, B, z - 0.12], [x + w, B + h, z - 0.12], [x, B + h, z - 0.12], dark); x += w + between(0.02, 0.7); } // files, boxes and pots on the sill, against the light
        for (let j = 0; j < (use === 'dance' ? 3 : 1); j++) if (r() < 0.8) person(a + (b - a) * between(0.12, 0.88), use === 'dance' ? y0 + 0.62 : B, z - between(0.4, 1.1), T - B, glow.map((v) => v * 0.05));
      }
      for (let j = 0; j <= n; j++) box(M.metal, a + pw * j, (B + T) / 2, z + 0.02, 0.05, T - B, 0.06, fr, { only: D > 1 ? undefined : 'f' });
    }
    for (const v of [B + 0.03, T - 0.62, T - 0.03]) box(M.metal, 0, v, z + 0.025, R - L, 0.05, 0.05, fr, { only: 'f' }); quad(M.glass, [L, B, z + 0.01], [R, B, z + 0.01], [R, T, z + 0.01], [L, T, z + 0.01], C('#fff'));
    for (let x = L + 0.5; x < R; x += between(1.4, 2.6)) streak(x, B - 0.08, between(0.4, 1), between(0.3, 0.7));
    if (D > 0 && r() < 0.8) aircon(L + (R - L) * between(0.1, 0.9), B - 0.42, 0);
  }
  function person(x, B, d, h, c) { // a dark shape against the light: shoulders, neck, head
    const s = Math.min(1.25, h) * between(0.9, 1.05), lean = (r() - 0.5) * 0.06, P = [[-0.2, 0], [0.2, 0], [0.19, 0.34], [0.13, 0.43], [0.045, 0.47], [-0.045, 0.47], [-0.13, 0.43], [-0.19, 0.34]].map(([a, b]) => [x + a * s + lean * b, B + b * s, d]), hx = x + lean * 0.6, hy = B + 0.585 * s, H = Array.from({ length: 9 }, (_, i) => [hx + Math.sin(-i * 0.7854) * 0.077 * s, hy + Math.cos(-i * 0.7854) * 0.1 * s, d]);
    quad(M.room, P[0], P[1], P[2], P[7], c); quad(M.room, P[7], P[2], P[3], P[6], c); quad(M.room, P[6], P[3], P[4], P[5], c); quad(M.room, [hx - 0.03 * s, B + 0.45 * s, d], [hx + 0.03 * s, B + 0.45 * s, d], [hx + 0.03 * s, hy, d], [hx - 0.03 * s, hy, d], c);
    for (let i = 0; i < 8; i += 2) quad(M.room, [hx, hy, d], H[i], H[i + 1], H[i + 2], c);
  }
  // everything that hangs round a window: sill, rain hood, cage with plants, streaks
  function dressWindow(u, y, w, h, st, fl) {
    const B = y - h / 2, T = y + h / 2, tn = st.trim;
    box(M.stone, u, B - 0.045, 0.06, w + 0.2, 0.09, 0.2, tn, { ch: D > 1 ? 0.018 : 0 });
    if (st.hood) box(M.stone, u, T + 0.13, 0.2, w + 0.34, 0.08, 0.42, tn, { ch: D > 1 ? 0.02 : 0, rx: 0.04 });
    streak(u - w * 0.3, B - 0.08, w * between(0.5, 0.9), between(0.8, 1.7)); if (r() < 0.6) streak(u + w * 0.45, B - 0.08, 0.35, between(0.7, 1.5));
    const what = r();
    if (what < 0.2 && fl < 6 && D > 1) { // steel cage with pots
      const o = 0.42, b0 = B - 0.12, b1 = T + 0.04, n = Math.round(w / (D > 1 ? 0.15 : 0.3)), col = jit(pick(['#8a9088', '#5a4a3c', '#7d8a90']));
      for (let i = 0; i <= n; i++) { const x = u - w / 2 - 0.06 + ((w + 0.12) * i) / n; tube(M.metal, [[x, b0, 0.02], [x, b0, o], [x, b1, o], [x, b1 + 0.02, 0.02]], 0.008, 3, col); }
      for (let j = 0; j <= 4; j++) { const v = b0 + ((b1 - b0) * j) / 4; tube(M.metal, [[u - w / 2 - 0.06, v, 0.02], [u - w / 2 - 0.06, v, o], [u + w / 2 + 0.06, v, o], [u + w / 2 + 0.06, v, 0.02]], 0.01, 3, col); }
      for (let k = 0; k < 3; k++) if (r() < 0.7) plant(u - w * 0.35 + k * w * 0.33, b0 + 0.02, 0.24, between(0.18, 0.4));
    } else if (what < 0.38) { // corrugated sheet on two arms
      const a = w + 0.5, col = jit(pick(['#5c7468', '#8a5a44', '#7d8684', '#46606e']), 0.2), top = T + 0.36, n = Math.round(a / (D > 1 ? 0.05 : 0.12));
      sheet(M.cloth, n, 1, (s, t) => [u - a / 2 + a * s, top - 0.36 * (1 - t) + Math.sin(s * n * Math.PI * 0.5) * 0.018, 0.72 * (1 - t) + 0.02], (s, t) => { const f = 0.75 + 0.25 * t + 0.12 * Math.sin(s * 40); return [col[0] * f, col[1] * f, col[2] * f]; });
      for (const s of [-0.44, 0.44]) { tube(M.metal, [[u + a * s, top - 0.55, 0.02], [u + a * s, top - 0.36, 0.7]], 0.012, 3, C('#3a3632')); }
    }
    if (what > 0.4 && what < 0.72) aircon(u + (r() - 0.5) * w * 0.5, B - 0.48, 0);
    else if (what > 0.82 && fl < 7) laundry(u, B - 0.2, w);
  }
  let foot = 0; // where the wall of this front begins
  function streak(u, top, w, l, col) {
    if (foot) { l = Math.min(l, top - foot); if (l < 0.15) return; }
    if (D < 1) return; const k = Math.floor(r() * 4) / 4, c = col || pick([C('#1c1812'), C('#15150f'), C('#2a1d12')]);
    quad(M.stain, [u - w / 2, top - l, 0.006], [u + w / 2, top - l, 0.006], [u + w / 2, top, 0.006], [u - w / 2, top, 0.006], c, { uv: [[k, 0], [k + 0.25, 0], [k + 0.25, 1], [k, 1]] });
  }
  function aircon(u, y, d) {
    const col = jit(pick(['#b9b7a6', '#a8a89c', '#c6bea2']), 0.15), w = between(0.6, 0.78), h = between(0.42, 0.52), t = 0.34, cd = d + 0.2 + t / 2;
    box(M.metal, u, y, cd, w, h, t, col, { ch: D > 1 ? 0.022 : 0, back: true });
    if (D > 0) { // fan ring and grille
      const fu = u - w * 0.14, R = h * 0.4, f = cd + t / 2 + 0.004;
      const seg = D > 1 ? 14 : 7, dk = C('#171a1a');
      if (WALKING) { const n = D > 1 ? 16 : 8, P = (i) => [fu + Math.cos(i / n * 6.2832) * R, y + Math.sin(i / n * 6.2832) * R, f], g = C('#262b2b'); for (let i = 0; i < n; i += 2) quad(M.metal, [fu, y, f], P(i), P(i + 1), P(i + 2), g); for (const e of D > 1 ? [-0.5, 0, 0.5] : [0]) { const c = Math.sqrt(1 - e * e) * R; box(M.metal, fu, y + e * R, f + 0.006, c * 2, 0.014, 0.006, col.map((v) => v * 0.7), { only: 'f' }); } } // on foot: a disc with a true normal (the film's has none and draws as a black hole, haze or not)
      else for (let i = 0; i < seg; i++) { const a = (i / seg) * 6.2832, b = ((i + 1) / seg) * 6.2832; quad(M.metal, [fu, y, f], [fu + Math.cos(a) * R, y + Math.sin(a) * R, f], [fu + Math.cos(b) * R, y + Math.sin(b) * R, f], [fu, y, f], dk); }
      if (D > 1) { for (const q of [0.55, 1]) tube(M.metal, Array.from({ length: 12 }, (_, i) => [fu + Math.cos((i / 11) * 6.2832) * R * q, y + Math.sin((i / 11) * 6.2832) * R * q, f + 0.012]), 0.007, 3, col); for (let i = 0; i < 6; i++) box(M.metal, u + w * 0.38, y - h * 0.32 + i * h * 0.13, f, w * 0.16, 0.012, 0.012, dk); }
    }
    for (const s of [-0.36, 0.36]) tube(M.metal, [[u + w * s, y - h / 2 - 0.28, d + 0.02], [u + w * s, y - h / 2 - 0.02, cd + t / 2], [u + w * s, y - h / 2 - 0.02, d + 0.02]], 0.014, 3, C('#4a3c30'));
    if (D > 1) { const q = u + w * 0.4; tube(M.prop, [[q, y - 0.1, d + 0.1], [q + 0.06, y - 0.4, d + 0.07], [q + 0.02, y - 0.8, d + 0.05], [q + 0.05, y - 1.25, d + 0.05]], 0.013, 4, C('#c9c6b8')); }
    streak(u, y - h / 2 - 0.03, w * 1.1, between(1.1, 2.4)); streak(u + 0.1, y - h / 2 - 0.05, 0.4, between(1.4, 2.8), C('#3a1f0e'));
  }
  function plant(u, y, d, s) {
    const pot = jit(pick(['#9a5236', '#7a4630', '#3a5a5c', '#c4bfa8']), 0.2), k = s * 0.36;
    lathe(M.prop, u, y, d, [[k * 0.62, 0], [k * 0.95, k * 1.25], [k * 1.08, k * 1.28], [k * 1.05, k * 1.5], [k * 0.85, k * 1.45], [0.001, k * 1.3]], 8, pot);
    const n = D > 1 ? 16 : 7, g = C(pick(['#3f6a34', '#58783c', '#2e5a3c', '#6a7a36'])), y0 = y + k * 1.3, grown = WALKING && D > 1 && y < 7;
    if (grown) for (const l of growth(u * 7.3 + y, s * 1.15)) sheet(M.leaf, l.nu, l.nv, (a, t) => { const p = l.at(a, t); return [u + p[0], y0 + p[1], d + p[2] * 0.8]; }, l.tint);
    for (let i = 0; i < n; i++) { // arched leaves
      const a = r() * 6.2832, l = s * between(0.6, 1.25), up = between(0.35, 1.1), wd = l * 0.13, q = between(0.6, 1.25), c = [g[0] * q, g[1] * q, g[2] * q], ca = Math.cos(a), sa = Math.sin(a) * 0.8;
      const at = (t, side) => { const x = l * t, v = up * l * t * (1.55 - t); return [u + ca * x - sa * side * wd * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.1)), y0 + v, d + sa * x + ca * side * wd * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.1))]; };
      if (!grown) sheet(M.leaf, 1, D > 1 ? 3 : 1, (s2, t) => at(t, s2 * 2 - 1), c);
    }
  }
  function garment(u, y, d, along) { // shirt, trousers, towel or sheet hanging from a pole that runs outward (along 0) or beside the wall (1)
    const kind = Math.floor(r() * 4), w = [0.5, 0.34, 0.42, 0.85][kind] * between(0.85, 1.1), h = [0.62, 0.85, 0.7, 0.9][kind], c = jit(pick(CLOTHS), 0.25), ph = r() * 6, sway = (r() - 0.5) * 0.08, X = (a, b, e) => (along ? [u + a, b, d + e] : [u + e, b, d + a]);
    const piece = (a0, a1, y0, y1) => sheet(M.cloth, D > 1 ? 6 : 2, D > 1 ? 4 : 1, (s, t) => { const v = 1 - t; return X(a0 + (a1 - a0) * s, y - y0 - (y1 - y0) * v, Math.sin(s * 5 + ph + v * 2) * 0.03 * (0.3 + v) + sway * v); }, (s, t) => { const f = 0.7 + 0.3 * t + 0.12 * Math.sin(s * 9 + ph); return [c[0] * f, c[1] * f, c[2] * f]; });
    W.soft((_, v) => Math.max(0, y - v)); // hangs from its pole
    if (WALKING) { const g = sewn(['shirt', 'trousers', 'towel', 'sheet'][kind], ph + sway * 9, D > 1 ? 0.8 : 0.4), k = w / [0.5, 0.36, 0.44, 1.1][kind], pin = C('#8a7048'); // on foot: sewn and folded
      for (const p of g.parts) sheet(M.cloth, p.nu, p.nv, (s, t) => { const [a, b, e] = p.at(s, 1 - t); return X(a * k, y - b, e); }, (s, t) => { const f = p.shade(s, 1 - t); return [c[0] * f, c[1] * f, c[2] * f]; });
      if (D > 1) for (const a of g.pegs) { const q = X(a * k, y - 0.01, 0); box(M.cloth, q[0], q[1], q[2], along ? 0.016 : 0.034, 0.07, along ? 0.034 : 0.016, pin); }
    } else if (kind === 0) { piece(-w * 0.36, w * 0.36, 0, h); piece(-w * 0.62, -w * 0.36, 0.02, h * 0.42); piece(w * 0.36, w * 0.62, 0.02, h * 0.42); } else if (kind === 1) { piece(-w * 0.5, w * 0.5, 0, h * 0.3); piece(-w * 0.5, -0.02, h * 0.3, h); piece(0.02, w * 0.5, h * 0.3, h); } else piece(-w / 2, w / 2, 0, h);
    W.soft(null); return w;
  }
  function laundry(u, y, w) { // bamboo poles pushed out of the window; nobody hangs shirts over a lit name (drawn as air, so that everything after it stays as it was)
    return signs?.crowds(u) ? W.ghost(() => poles(u, y, w)) : poles(u, y, w);
  }
  function poles(u, y, w) {
    const n = 1 + Math.floor(r() * 2);
    for (let k = 0; k < n; k++) { const x = u + (k - (n - 1) / 2) * 0.6 + (r() - 0.5) * 0.2, l = between(1.3, 1.9), up = between(0.05, 0.25); tube(M.prop, [[x, y, 0], [x, y + up, l]], 0.016, 5, C('#a08a58')); let d = 0.35; while (d < l - 0.2) { d += garment(x, y + up * (d / l), d + 0.1, 0) * 0.9 + 0.08; } }
  }
  function balcony(u, y, w, st) { // y: floor level. Slab, railing, washing, junk
    const o = 0.85, col = jit(pick(['#2f4a40', '#3a3a38', '#5a3a2c', '#38505c']), 0.2), rail = 0.98;
    box(M.stone, u, y - 0.07, o / 2, w, 0.14, o, st.trim, { ch: D > 1 ? 0.025 : 0, back: true }); streak(u, y - 0.15, w * 0.8, 1.1);
    const n = Math.round(w / (D > 1 ? 0.115 : 0.26));
    if (st.solidRail) { sheet(M.stone, 1, 1, (s, t) => [u - w / 2 + w * s, y + t * 0.55, o - 0.04], st.tint); box(M.stone, u, y + 0.3, o - 0.06, w, 0.6, 0.08, st.tint, { back: true }); }
    const y0 = st.solidRail ? y + 0.6 : y + 0.08;
    for (let i = 0; i <= n; i++) { const x = u - w / 2 + 0.03 + ((w - 0.06) * i) / n; tube(M.metal, [[x, y0, o - 0.05], [x, y + rail, o - 0.05]], 0.009, 4, col); }
    for (const s of [-1, 1]) for (let i = 1; i < 5; i++) tube(M.metal, [[u + s * (w / 2 - 0.03), y0, (o * i) / 5], [u + s * (w / 2 - 0.03), y + rail, (o * i) / 5]], 0.009, 4, col);
    for (const v of [y0, y + rail]) tube(M.metal, [[u - w / 2 + 0.03, v, 0], [u - w / 2 + 0.03, v, o - 0.05], [u + w / 2 - 0.03, v, o - 0.05], [u + w / 2 - 0.03, v, 0]], v > y0 ? 0.022 : 0.014, 5, col);
    if (r() < 0.65) { const v = y + 1.95; tube(M.prop, [[u - w / 2, v, 0.5], [u + w / 2, v + 0.03, 0.5]], 0.014, 5, C('#a08a58')); let x = u - w / 2 + 0.3; while (x < u + w / 2 - 0.25) x += garment(x + 0.1, v, 0.5, 1) + 0.1; }
    if (D > 1) for (let k = 0; k < 4; k++) if (r() < 0.65) r() < 0.6 ? plant(u - w * 0.4 + k * w * 0.27, y, o - 0.24, between(0.25, 0.5)) : box(M.prop, u - w * 0.4 + k * w * 0.27, y + 0.18, o - 0.3, 0.36, 0.36, 0.3, jit(pick(['#7a5a3a', '#8a3a2c', '#4a6a7a', '#b0a888']), 0.2), { back: true });
  }
  function enclosed(u, y, w, h, st, kind) { // balcony closed in with a strip of windows; y is the floor
    if (WALKING && !st.film) { W.ghost(() => enclosed(u, y, w, h, { ...st, film: true }, kind)); aside(u, y + 0.3, () => { const was = D; if (y > 5.5) D = 1; closedIn(u, y, w, h, st); D = was; }); return; }
    const o = 0.8, wall = M.metal, col = jit(pick(['#7f8f86', '#a59f8c', '#6f7f8a', '#8c7a62']), 0.2), B = y + 0.95, T = y + h - 0.45, F = W.getFrame();
    box(M.stone, u, y - 0.07, o / 2, w + 0.06, 0.14, o + 0.04, st.trim, { ch: 0.02, back: true });
    box(wall, u, (y + B) / 2, o / 2, w, B - y, o, col, { back: true });
    for (let k = 1; k < 6; k++) box(wall, u - w / 2 + (w * k) / 6, (y + B) / 2, o + 0.008, 0.03, B - y, 0.016, col.map((v) => v * 0.8));
    box(wall, u, T + 0.11, o / 2, w + 0.16, 0.22, o + 0.12, col.map((v) => v * 0.85), { ch: 0.02, back: true });
    const cs = st.sash; for (const s of [-1, 1]) { box(M.metal, u + s * (w / 2 - 0.03), (B + T) / 2, o / 2, 0.06, T - B, o, cs, { back: true }); }
    const keep = F; W.frame({ ...F, x: F.x + F.nx * o, z: F.z + F.nz * o });
    windowIn(u, (B + T) / 2, w - 0.06, T - B, { kind, frame: cs, wall: M.stone, tint: col, rec: 0.06, near: o + 1.0, panes: Math.max(3, Math.round(w / 0.6)) });
    W.frame(keep); streak(u, y - 0.15, w, 1.4);
  }

  // The same on foot: sheets nailed up by whoever lives there, each with its own years: seams, rust from the nails and along the foot, one
  // sheet newer than the rest, a rack of pots, poles with washing, a tin hood. The face is drawn in a frame of its own, 0.8 m out.
  function closedIn(u, y, w, h, st) {
    const o = 0.8, col = jit(pick(['#b9ad8c', '#8b9c84', '#7f9a94', '#94604c', '#aeb0a6', '#a08c68', '#8a949a', '#8f9a7c', '#8e5e4c', '#66897e', '#bdb088', '#61767f', '#a08a68']), 0.16), B = y + 0.95, T = y + h - 0.45, F = W.getFrame(), L = u - w / 2, R = u + w / 2, cs = st.sash, rust = () => jit(pick(['#5a2f18', '#6e3c1c', '#43281a']), 0.25), P = M.prop, was = foot; foot = y;
    box(M.stone, u, y - 0.07, o / 2, w + 0.06, 0.14, o + 0.04, st.trim, { ch: D > 1 ? 0.02 : 0, back: true });
    for (const s of D > 1 ? [-0.36, 0.02, 0.38] : y < 8 ? [-0.3, 0.3] : []) box(M.stone, u + w * s, y - 0.2, o * 0.42, 0.12, 0.14, o * 0.84, st.trim.map((v) => v * 0.7), { back: true }); // the beams that carry it
    box(P, u, (y + B) / 2, o / 2, w - 0.02, B - y, o - 0.03, col.map((v) => v * 0.16), { back: true }); // the dark one sees in the seams
    box(P, u, T + 0.11, o / 2, w + 0.16, 0.22, o + 0.12, col.map((v) => v * 0.62), { ch: D > 1 ? 0.02 : 0, back: true });
    for (const s of [-1, 1]) { const x = u + s * (w / 2 - 0.004), a = s > 0 ? o - 0.01 : 0.02, b = s > 0 ? 0.02 : o - 0.01, k = between(0.7, 1), lo = [col[0] * 0.42 * k, col[1] * 0.36 * k, col[2] * 0.3 * k], hi = col.map((v) => v * 0.85 * k); quad(P, [x, y, a], [x, y, b], [x, B, b], [x, B, a], null, { cols: [lo, lo, hi, hi], div: [1, 2] }); box(M.metal, u + s * (w / 2 - 0.03), (B + T) / 2, o / 2, 0.06, T - B, o, cs, { back: true }); }
    W.frame({ ...F, x: F.x + F.nx * o, z: F.z + F.nz * o });
    const n = Math.max(3, Math.round(w / between(0.5, 0.66))), pw = w / n, odd = r() < 0.7 ? Math.floor(r() * n) : -1, tin = r() < 0.28, H = B - y;
    if (tin) { const m = Math.round(w / (D > 1 ? 0.045 : 0.1)); sheet(P, m, 3, (s, t) => [L + w * s, y + H * t, Math.sin(s * m * Math.PI * 0.5) * 0.014], (s, t) => { const f = (0.72 + 0.3 * t + 0.16 * Math.sin(s * m * Math.PI * 0.5 + 0.9)) * (0.9 + 0.12 * Math.sin(Math.floor(s * n) * 7.3)), e = Math.max(0, 1 - t * 2.4) * (0.5 + 0.5 * Math.sin(s * 19 + n)); return [col[0] * f * (1 - 0.35 * e), col[1] * f * (1 - 0.55 * e), col[2] * f * (1 - 0.68 * e)]; }); }
    else for (let i = 0; i < n; i++) {
      const g = 0.011, a = L + pw * i + g, b = a + pw - 2 * g, k = between(0.8, 1.12), c = i === odd || r() < 0.14 ? jit(pick(['#c2bda8', '#5f7f86', '#8c5a3c', '#6f7a70', '#8f6a48', '#586f5f']), 0.2) : col, d = (i === odd ? 0.012 : 0) + r() * 0.004, y1 = i === odd ? B - between(0, 0.3) : B, mid = y + H * between(0.25, 0.45);
      const foot = [c[0] * 0.5 * k, c[1] * 0.4 * k, c[2] * 0.31 * k], body = c.map((v) => v * k), head = c.map((v) => v * k * 0.74); // rain keeps the foot brown and the lee under the sill dark
      quad(P, [a, y + 0.01, d], [b, y + 0.01, d], [b, mid, d], [a, mid, d], null, { cols: [foot, foot.map((v) => v * between(0.8, 1.3)), body, body] }); quad(P, [a, mid, d], [b, mid, d], [b, y1, d], [a, y1, d], null, { cols: [body, body, head, head] });
      if (y1 < B) quad(P, [a, y1, 0.001], [b, y1, 0.001], [b, B, 0.001], [a, B, 0.001], col.map((v) => v * 0.6));
      if (D > 1) { quad(P, [a, y + 0.01, d + 0.001], [a + 0.012, y + 0.01, d + 0.001], [a + 0.012, y1, d + 0.001], [a, y1, d + 0.001], c.map((v) => v * 1.25 * k + 0.01)); if (r() < 0.5) box(P, a + 0.03, y + H * 0.5, d + 0.01, 0.05, H * 0.96, 0.018, c.map((v) => v * 0.62), { only: r() < 2 ? undefined : 'f' }); }
    }
    for (let k = 0; k < (D > 1 ? n : 1); k++) patch(P, between(L + 0.15, R - 0.15), y + between(0.03, 0.16), 0.0165 + (k % 4) * 0.0006, between(0.06, 0.14), between(0.02, 0.07), rust(), 8);
    for (let k = 0; k < 2; k++) if (r() < 0.6) patch(P, between(L + 0.25, R - 0.25), y + H * between(0.35, 0.8), 0.0155, between(0.08, 0.22), between(0.06, 0.18), pick([rust(), col.map((v) => v * 1.45 + 0.02), col.map((v) => v * 0.55)]), 12); // where the paint came off
    box(M.stone, u, B - 0.02, 0.03, w + 0.06, 0.07, 0.12, st.trim, { ch: D > 1 ? 0.012 : 0 });
    W.frame({ ...F, x: F.x + F.nx * (o + 0.014), z: F.z + F.nz * (o + 0.014) }); // runs of dirt and rust over the sheets
    for (let k = 0; k < n; k++) streak(L + pw * (k + 0.5) + (r() - 0.5) * pw, B - 0.05, between(0.25, 0.7), between(0.35, H), r() < 0.45 ? rust().map((v) => v * 0.8) : undefined);
    streak(u - w * 0.22, y + 0.05, w * 0.5, 0.2);
    W.frame({ ...F, x: F.x + F.nx * o, z: F.z + F.nz * o });
    windowIn(u, (B + T) / 2, w - 0.06, T - B, { frame: cs, wall: M.stone, tint: col, rec: 0.06, near: o + 1.0, panes: Math.max(3, Math.round(w / 0.6)), lived: 'walk', closed: true });
    const what = r(), low = y < 9;
    if (what < 0.26) { const a = w * between(0.7, 1), c2 = jit(pick(['#5c7468', '#8a5a44', '#7d8684', '#a08c5c']), 0.2), m = Math.round(a / (D > 1 ? 0.07 : 0.14)); sheet(M.cloth, m, 1, (s, t) => [u - a / 2 + a * s, T + 0.3 - 0.3 * (1 - t) + Math.sin(s * m * Math.PI * 0.5) * 0.018, 0.66 * (1 - t) + 0.04], (s, t) => { const f = 0.62 + 0.3 * t + 0.13 * Math.sin(s * 40); return c2.map((v) => v * f); }); for (const s of [-0.42, 0.42]) tube(M.metal, [[u + a * s, T - 0.28, 0.04], [u + a * s, T + 0.02, 0.64]], 0.012, 3, C('#3a3632')); }
    if (what > 0.24 && what < 0.5 && low) { const was = D; if (y > 5.5) D = 1; laundry(u, B + 0.12, w); D = was; } if (what > 0.62 && what < 0.8) aircon(u + (r() - 0.5) * w * 0.5, B - 0.42, -0.16);
    if (r() < 0.36 && low) { const a = w * between(0.4, 0.8), x0 = u - a / 2 + (r() - 0.5) * (w - a), v = B - 0.16, c2 = C('#4a4038'); for (const e of [0.03, 0.17, 0.3]) tube(M.metal, [[x0, v, e], [x0 + a, v, e]], 0.009, 3, c2); tube(M.metal, [[x0, v + 0.16, 0.02], [x0, v + 0.16, 0.31], [x0 + a, v + 0.16, 0.31], [x0 + a, v + 0.16, 0.02]], 0.008, 3, c2); for (let x = x0 + 0.14; x < x0 + a - 0.08; x += between(0.24, 0.42)) if (r() < 0.8) { const was = D; D = 1; plant(x, v + 0.01, 0.17, between(0.2, 0.4)); D = was; } } // a rack of pots
    foot = was; W.frame(F); streak(L, y - 0.15, 0.7, 1.8); streak(R, y - 0.15, 0.7, 2.0);
  }
  // Bare wall between the windows, on foot: mended, peeling, brick where the render fell, rain down it.
  function weathered(a, b, y0, y1, st, wall, holes) {
    const t = st.tint, free = (x, v, p, q) => x - p > a && x + p < b && v - q > y0 + 0.12 && v + q < y1 - 0.05 && holes.every(([hu, hy, hw, hz]) => Math.abs(x - hu) > hw / 2 + p + 0.05 || Math.abs(v - hy) > hz / 2 + q + 0.12);
    for (let k = 0, n = D > 1 ? 6 : 2; k < n; k++) { const x = between(a, b), v = between(y0, y1), p = between(0.12, 0.42), q = between(0.1, 0.38); if (!free(x, v, p, q)) continue; const c = r(); if (c < 0.24 && wall !== M.wall.brick) { patch(M.wall.render, x, v, 0.0035, p * 1.12, q * 1.12, t.map((e) => e * 1.35 + 0.01), 14); patch(M.wall.brick, x, v, 0.0048, p * 0.92, q * 0.92, C('#8a5a48').map((e) => e * 0.62), 14); } else patch(wall, x, v, 0.0035 + k * 0.0002, p, q, t.map((e) => e * (c < 0.62 ? 1.4 : 0.6)), 12); }
    for (const [hu, hy, hw, hz] of holes) { const s = hy - hz / 2 - 0.1; streak(hu - hw * 0.46, s, 0.45, between(0.9, 2.2)); streak(hu + hw * 0.44, s, 0.5, between(0.8, 2)); if (r() < 0.5) streak(hu + (r() - 0.5) * hw * 0.6, s, hw * 0.5, between(0.5, 1.1), C('#4a2612').map((e) => e * 0.8)); }
    for (let k = 0; k < 2; k++) streak(between(a, b), y1 - 0.05, between(0.3, 0.9), between(0.8, 2.6));
  }
  // ---------- pipes, cables, boxes on the wall ----------
  function pipe(u, y0, y1, rad, d, col, floors) {
    tube(M.metal, [[u, y0, d], [u, y1, d]], rad, D > 1 ? 8 : 5, col);
    if (D > 1) for (let y = y0 + 0.7; y < y1; y += floors) { lathe(M.metal, u, y, d, [[rad * 1.02, -0.09], [rad * 1.45, -0.07], [rad * 1.45, 0.06], [rad * 1.02, 0.08]], D > 1 ? 8 : 5, col.map((v) => v * 0.9)); if (D > 1) { box(M.metal, u, y - 0.4, d / 2, rad * 3.4, 0.035, d, C('#3a342c')); } }
  }
  function services(u, h, st, sh, foot) { // the run of pipes in the slot between two flats
    const main = jit(pick(['#5c5046', '#7c7a70', '#46504c']), 0.2); pipe(u, foot, h - 0.3, 0.062, 0.12, main, sh); if (foot > 1) tube(M.metal, [[u, foot + 0.06, 0.12], [u + 0.08, foot - 0.03, 0.12], [u + 0.5, foot - 0.08, 0.12]], 0.062, D > 1 ? 7 : 5, main);
    pipe(u + 0.19, WALKING ? Math.max(3.9, foot) : 3.9, h - 1, 0.035, 0.08, jit('#8a867a', 0.2), sh);
    if (D > 1) { pipe(u - 0.16, foot, h - 2, 0.026, 0.07, jit('#a29a84', 0.2), sh); pipe(u - 0.24, foot, h * 0.7, 0.018, 0.06, C('#7a4a30'), sh); }
    for (let y = 3.9 + 0.55; y < h - 1.5; y += sh) if (r() < 0.75) { const s = r() < 0.5 ? -1 : 1; tube(M.metal, [[u + s * between(0.5, 1), y + 0.32, 0.06], [u + s * 0.22, y + 0.2, 0.09], [u, y, 0.12]], 0.034, 6, main); streak(u, y, 0.6, 1.6); }
    if (D > 1) for (let k = 0; k < 3; k++) { const y = foot + 1 + k * 0.42; box(M.metal, u + 0.42, y, 0.08, 0.26, 0.34, 0.14, jit('#8c8f88', 0.2), { ch: 0.012 }); box(M.metal, u + 0.42, y + 0.05, 0.155, 0.12, 0.09, 0.01, C('#1c2424')); }
  }
  function cables(len, y, n, sag) {
    for (let k = 0; k < n; k++) { const pts = [], N = Math.max(4, Math.round(len / 0.9)), off = r() * 0.12, q = between(0.5, 1.4); for (let i = 0; i <= N; i++) pts.push([-len / 2 + (len * i) / N, y + off - Math.abs(Math.sin((i / N) * Math.PI * Math.round(len / 3))) * sag * q, 0.05 + k * 0.012]); tube(M.prop, pts, 0.007 + r() * 0.006, 3, C('#0f1011')); }
  }

  // ---------- what shines on the street ----------
  // Every lit shop front (kind 0), light-box board (1) and hanging sign (2) as a flat list, 11 numbers each: x, y, z, normal x, z,
  // width, height, colour r, g, b (linear), kind. The film rig (sandbox/living/look_lights.py) makes lamps of them; the walking view may.
  const shining = [];
  let site = { x: 0, z: 0, nx: 0, nz: 1 };
  const shine = (kind, u, y, d, w, h, [a, b, c]) => { const { x, z, nx, nz } = site; shining.push(x + u * nz + d * nx, y, z - u * nx + d * nz, nx, nz, w, h, a, b, c, kind); };

  // ---------- signs ----------
  function boxSign(rect, u, y, d, w, h, t, mat = M.sign) { // a box with the picture on its front
    box(M.metal, u, y, d, w, h, t, C('#2a2a28'), { ch: 0.02, back: true });
    const a = w / 2 - 0.035, b = h / 2 - 0.035, f = d + t / 2 + 0.004;
    quad(mat, [u - a, y - b, f], [u + a, y - b, f], [u + a, y + b, f], [u - a, y + b, f], C('#fff'), { uv: uvOf(rect) });
  }
  // sign standing out from the wall on a steel frame, both faces printed, neon round the rim, guy wires to the wall
  function projecting(u, y, i, w = 0.85, h = 2.4, out = 0.35) {
    if (!signs) return hang(u, y, i, w, h, out);
    const o = signs.order(site.x + u * site.nz, site.z - u * site.nx, site.nx, i, y, w, h, roofAt); // on foot: a few very large ones, the others smaller, and none close beside a large one
    if (o) return hang(u, o.y, o.i, o.w, o.h, out, o.big);
    const was = [signs.lamps.length, shining.length]; W.ghost(() => hang(u, y, i, w, h, out, null)); signs.lamps.length = was[0]; shining.length = was[1];
  }
  let roofAt = 99; // how high the wall goes on which a sign hangs
  function hang(u, y, i, w, h, out, big = false) {
    const [, col, neon] = signs ? HANG[i] : BLADES[i], rect = signs ? null : RECT.blade(i), d0 = out, d1 = out + w, t = big ? 0.16 : 0.1, thick = big ? 1.8 : 1, st = C('#33302c'), g = C(col), rim = g.map((v) => Math.min(1.3, v * 0.8 + 0.004));
    box(M.metal, u, y, (d0 + d1) / 2, t * 2, h, w, st, { ch: 0.02, back: true });
    for (const s of [-1, 1]) {
      const x = u + s * (t + 0.006), a = d0 + 0.04, b = d1 - 0.04, p = h / 2 - 0.04;
      const A = s > 0 ? b : a, Bq = s > 0 ? a : b; quad(signs ? M.lit : M.sign, [x, y - p, A], [x, y - p, Bq], [x, y + p, Bq], [x, y + p, A], signs ? Array(3).fill(signs.bladeTone(i, big)) : C('#fff'), { uv: signs ? signs.bladeUV(i) : uvOf(rect) });
      if (neon && D > 0) { const q = x + s * 0.042, hot = (_u, _y, _d, n) => { const f = Math.max(0, n * s) ** 2.5; if (signs) return g.map((v, k) => (v * (0.9 + 1.3 * f) + (0.12 + (big ? 1.5 : 0.75) * f) * [0.75, 0.62, 0.5][k]) * (big ? 1.15 : 0.8)); return g.map((v) => Math.min(1.35, v * (0.34 + 0.62 * f) + 0.2 * f + 0.003)); }; // glass tube: deep colour at its edges, the bright gas along the middle
        const bent = (pts, R, post) => { const [A, B] = pts, l = Math.hypot(B[1] - A[1], B[2] - A[2]) || 1, k = Math.min(1, 0.045 / l), e = [A[0], A[1] + (B[1] - A[1]) * k, A[2] + (B[2] - A[2]) * k], wall = u + s * t; // the end that turns back through the board, painted black
          tube(M.prop, [[wall, A[1], A[2]], A, e], R * 1.25, 4, C('#070707')); if (!post) return; const m = pts[Math.floor(pts.length / 2)]; tube(M.prop, [[wall, m[1], m[2]], [m[0] - s * R * 1.5, m[1], m[2]], [m[0] + s * R * 0.2, m[1], m[2]]], [0.0045, 0.0045, R * 1.3], 5, C('#9a988c')); }; // glass post with its cup
        { const loop = [[q, y - p, a], [q, y - p, b], [q, y + p, b], [q, y + p, a], [q, y - p + 0.06, a]]; if (signs && BULBS.has(i)) { const W2 = Math.abs(b - a), H2 = 2 * p, nb = Math.round(W2 / (0.11 * thick)), nh = Math.round(H2 / (0.11 * thick)), R = 0.021 * thick; for (let k = 0; k < 2 * (nb + nh); k++) { if ((k * 7 + i) % 31 === 4) continue; const e = Math.min(a, b), [z, v] = k < nb ? [e + W2 * k / nb, y - p] : k < nb + nh ? [e + W2, y - p + H2 * (k - nb) / nh] : k < 2 * nb + nh ? [e + W2 * (1 - (k - nb - nh) / nb), y + p] : [e, y + p - H2 * (k - 2 * nb - nh) / nh], X = q - s * 0.01, P = (t) => [X, v + Math.sin(t * 1.0472) * R, z - s * Math.cos(t * 1.0472) * R], hot2 = [2.0, 1.45, 0.8]; quad(M.lamp, P(0), P(1), P(2), P(3), hot2); quad(M.lamp, P(3), P(4), P(5), P(6), hot2); } } else { tube(M.neon, loop, 0.0145 * thick, D > 1 ? 8 : 4, [1, 1, 1], hot); bent(loop, 0.0145 * thick, true); } } if (D > 1) for (const v of [-0.6, 0, 0.6]) for (const e of [a, b]) box(M.prop, u + s * (t + 0.02), y + v * p, e, 0.04, 0.03, 0.03, C('#c8c8c0'), { back: true }); 
        const text = [...(signs ? HANG : BLADES)[i][0]], ku = (b - a) / 160, kv = (2 * p) / 640, step = (signs ? hangStep(i) : 600) / text.length, px = Math.min(160 * 0.76, step * 0.86) / 200, X = x + s * 0.034, md = (a + b) / 2;
        text.forEach((ch, k) => { const on = DEAD[i] !== k, cy = y + p - (20 + step * (k + 0.5)) * kv; for (const l of GLYPHS[ch] || []) { const pts = []; for (let n = 0; n < l.length; n += 2) pts.push([X, cy + l[n + 1] * px * kv, md - s * l[n] * px * ku]); if (on) tube(M.neon, pts, 0.0112 * thick, D > 1 ? 5 : 3, [1, 1, 1], hot); else tube(M.prop, pts, 0.0112, D > 1 ? 4 : 3, C('#8a8078')); if (D > 1) bent(pts, 0.0112 * thick); } }); }
    }
    for (const v of [y + h / 2 + 0.05, y - h / 2 - 0.05, y + h * 0.18]) { box(M.metal, u, v, (d1 + 0.02) / 2, 0.05, 0.05, d1 + 0.02, st, { back: true }); }
    box(M.metal, u, y, 0.02, 0.2, h + 0.3, 0.03, st); tube(M.metal, [[u, y + h / 2 + 0.05, d1], [u, y + h / 2 + 1.0, 0.02]], 0.007, 3, st);
    for (const s of [-1, 1]) tube(M.metal, [[u, y + h / 2 + 0.05, d1 - 0.1], [u + s * 0.95, y + h / 2 + 0.45, 0.02]], 0.006, 3, st);
    if (D > 1) { box(M.metal, u + 0.2, y - h * 0.3, 0.09, 0.2, 0.3, 0.16, C('#6a6c66'), { ch: 0.01 }); for (let k = 0; k < 4; k++) box(M.metal, u + 0.2, y - h * 0.3 + 0.09 - k * 0.03, 0.175, 0.14, 0.008, 0.012, C('#22241f')); for (const s of [-1, 1]) tube(M.prop, [[u + 0.2 + s * 0.05, y - h * 0.3 + 0.15, 0.09], [u + 0.2 + s * 0.1, y - h * 0.3 + 0.34, 0.12], [u + s * 0.08, y - h * 0.1, 0.2], [u + s * 0.07, y - h * 0.05, d0]], 0.007, 4, C('#5a1410')); tube(M.prop, [[u + 0.2, y - h * 0.3 - 0.15, 0.1], [u + 0.15, y - h * 0.3 - 0.35, 0.16], [u + 0.05, y - h * 0.3 - 0.2, 0.3], [u, y - h * 0.25, d0]], 0.01, 4, C('#101010')); }
    streak(u, y - h / 2, 0.5, 1.6, C('#3a1c0c'));
    if (big) { // steel for its weight: a beam over it and one under it, short arms with a strut between, all clear of the letters, and two stays from the wall
      for (const v of [y + h / 2 + 0.07, y - h / 2 - 0.07]) box(M.metal, u, v, (d1 + 0.05) / 2, 2 * t + 0.06, 0.12, d1 + 0.05, st, { back: true });
      for (const v of [y + h * 0.44, y + h * 0.15, y - h * 0.15, y - h * 0.42]) { for (const e of [-1, 1]) box(M.metal, u + e * t, v, d0 / 2, 0.06, 0.09, d0, st, { back: true }); tube(M.metal, [[u, v - 0.6, 0.03], [u, v - 0.05, d0]], 0.03, 4, st); box(M.metal, u, v, 0.03, 0.62, 0.3, 0.04, st); }
      for (const e of [-1, 1]) tube(M.metal, [[u, y + h / 2, d1 - 0.15], [u + e * 1.5, Math.min(roofAt - 0.2, y + h / 2 + 0.9), 0.02]], 0.011, 3, st);
    }
    if (signs) signs.blade(i, u, y, d0, d1, h, big);
    if (D > 0 && i < 12) shine(2, u, y, (d0 + d1) / 2, w, h, C(neon ? col : BLADES[i][3]));
  }

  // ---------- awnings ----------
  // On foot: one piece of canvas. The valance is a single run of round scallops, darker where the wet has drawn up into it, with drops along the hem;
  // the frame is held at its two ends by stays that start from plates on the piers and meet the front bar in a joint, so nothing hangs loose before the windows.
  function stay(x, y0, y1, out, col) { // plate on the pier at y0, arm to the front bar at (out, y1)
    box(M.metal, x, y0, 0.142, 0.06, 0.2, 0.024, col, { ch: 0.006 }); for (const v of [-0.07, 0.07]) box(M.metal, x, y0 + v, 0.158, 0.018, 0.018, 0.01, col.map((c) => c * 1.7)); box(M.metal, x, y0, 0.17, 0.02, 0.06, 0.05, col.map((c) => c * 0.8));
    tube(M.metal, [[x, y0, 0.175], [x, y1, out]], 0.0125, 6, col); box(M.metal, x, y1, out, 0.032, 0.056, 0.056, col.map((c) => c * 1.2), { ch: 0.008, back: true });
  }
  function walkAwning(u, y, w, out, drop, a, b) {
    const ribs = Math.max(2, Math.round(w / 1.3)), n = Math.max(8, Math.round(w / 0.2)), ph = r() * 9, L = u - w / 2, e = out + 0.05, belly = Array.from({ length: ribs + 1 }, () => between(0.05, 0.11)), wave = (s) => { const q = Math.min(ribs - 1, Math.floor(s * ribs)); return [Math.sin(Math.PI * (s * ribs - q)), belly[q]]; };
    const sag = (s, t) => { const [f, k] = wave(s); return f * k * Math.sin(Math.PI * Math.min(1, t * 0.93)) + 0.026 * f * t * t; }, wet = (s) => 0.5 + 0.28 * Math.sin(s * 17 + ph) + 0.22 * Math.sin(s * 41 + ph * 2);
    const hem = (s) => y - drop - sag(s, 1) - 0.135 - 0.01 * Math.sin(s * 13 + ph);
    W.soft((x, v, d) => { const q = (d - 0.05) / out; return q > 0.98 ? Math.max(0, y - drop - 0.06 - v) * 1.1 : -0.8 * Math.sin(Math.PI * Math.max(0, q)) * Math.abs(Math.sin(Math.PI * ribs * ((x - L) / w))); });
    for (let k = 0; k < n; k++) { const c = k % 2 ? a : b, S0 = (s) => (k + s) / n, round = (s) => (1 - Math.cos(Math.PI * s)) / 2;
      sheet(M.cloth, D > 1 ? 2 : 1, D > 1 ? 5 : 3, (s, t) => { const q = S0(s); return [L + w * q, y - drop * (1 - t) - sag(q, 1 - t), 0.05 + out * (1 - t)]; }, (s, t) => { const q = S0(s), f = 0.86 - 0.3 * (1 - t) * (0.55 + 0.6 * wet(q)) + 0.1 * Math.sin(q * 23 + ph) * Math.sin((1 - t) * 5 + ph) - 0.12 * wave(q)[0]; return [c[0] * f, c[1] * f, c[2] * f * 1.02]; });
      sheet(M.cloth, D > 1 ? 8 : 6, 3, (s, t) => { const g = round(s), q = S0(g), v = 1 - t, top = y - drop - sag(q, 1); return [L + w * q, top - v * (top - hem(q) + 0.052 * Math.sin(Math.PI * s)), e + v * (0.016 * Math.sin(q * 31 + ph) + 0.008 * Math.sin(q * 83)) - 0.012 * v]; },
        (s, t) => { const q = S0(round(s)), v = 1 - t, f = (0.8 - 0.46 * Math.min(1, Math.max(0, v * 1.5 - 0.65 + 0.5 * wet(q)))) * (v > 0.95 ? 0.6 : 1); return c.map((x) => x * f); }); }
    W.soft(null);
    const fr = C('#5d625a'), bar = y - drop - 0.012; tube(M.metal, [[L, bar, out + 0.03], [L + w, bar, out + 0.03]], 0.017, 6, fr);
    for (let k = 0; k <= ribs; k++) { const x = Math.min(L + w - 0.03, Math.max(L + 0.03, L + (w * k) / ribs)); tube(M.metal, [[x, y - 0.03, 0.03], [x, bar, out + 0.03]], 0.011, 5, fr); }
    for (const x of [L + 0.03, L + w - 0.03]) stay(x, bar - 0.27, bar, out + 0.03, fr);
    for (let k = 0; k < w * 4; k++) { const q = (Math.floor(r() * n) + 0.5) / n, x = L + w * q, v = hem(q) - 0.052; lathe(M.wet, x, v - 0.018, e, [[0.001, -0.004], [0.0052, 0.004], [0.0015, 0.022]], 5, [0.5, 0.55, 0.55]); } // drops gathering at the points
  }
  function clothAwning(u, y, w, out, drop, a, b) {
    if (WALKING && D > 0) { W.ghost(() => filmAwning(u, y, w, out, drop, a, b)); aside(u, y, () => walkAwning(u, y, w, out, drop, a, b)); return; }
    filmAwning(u, y, w, out, drop, a, b);
  }
  function filmAwning(u, y, w, out, drop, a, b) { // striped canvas over a pipe frame: sags between the ribs, scalloped edge
    const ribs = Math.max(2, Math.round(w / 1.15)), n = Math.max(8, Math.round(w / 0.19)), grime = r() * 9;
    // the cloth hangs in a belly between the ribs, deeper where water has stood in it, and droops at the free edge
    const belly = Array.from({ length: ribs + 1 }, () => between(0.045, 0.12)), sag = (s, t) => { const q = Math.min(ribs - 1, Math.floor(s * ribs)), f = Math.sin(Math.PI * (s * ribs - q)); return f * belly[q] * (Math.sin(Math.PI * Math.min(1, t * 0.95)) + 0.35 * t) + 0.008 * Math.sin(s * 61 + grime) * t; };
    W.soft((x, v, d) => { const e = (d - 0.05) / out; return e > 0.98 ? Math.max(0, y - drop - 0.06 - v) * 1.3 : -0.8 * Math.sin(Math.PI * Math.max(0, e)) * Math.abs(Math.sin(Math.PI * ribs * ((x - u) / w + 0.5))); }); // the canvas lifts between its ribs, the scallops hang
    for (let k = 0; k < n; k++) { // one strip per stripe, each with its scallop, so the colours change on a clean edge
      const c = k % 2 ? a : b, S0 = (s) => (k + s) / n;
      sheet(M.cloth, D > 1 ? 2 : 1, D > 1 ? 5 : 1, (s, t) => { const q = S0(s); return [u - w / 2 + w * q, y - drop * (1 - t) - sag(q, 1 - t), 0.05 + out * (1 - t)]; },
        (s, t) => { const f = 0.7 + 0.2 * Math.sin(S0(s) * 23 + grime) * Math.sin((1 - t) * 5 + grime) - 0.25 * (1 - t); return [c[0] * f, c[1] * f, c[2] * f]; });
      sheet(M.cloth, D > 1 ? 4 : 1, 1, (s, t) => { const q = S0(s); return [u - w / 2 + w * q, y - drop - sag(q, 1) - (1 - t) * (0.12 + 0.06 * Math.sin(Math.PI * s) + 0.02 * Math.sin(k * 7.3 + grime)), 0.05 + out + (0.03 * Math.sin(q * 31 + grime) + 0.012 * Math.sin(q * 83)) * (1 - t)]; }, c.map((v) => v * 0.72));
    }
    W.soft(null);
    const fr = C('#55524a'); tube(M.metal, [[u - w / 2, y - drop - 0.01, out + 0.03], [u + w / 2, y - drop - 0.01, out + 0.03]], 0.018, 5, fr);
    for (let k = 0; k <= ribs; k++) { const x = u - w / 2 + (w * k) / ribs; tube(M.metal, [[x, y - 0.02, 0.03], [x, y - drop - 0.015, out + 0.03], [x, y - drop - 0.35, 0.03]], 0.013, 4, fr); }
    if (D > 1) for (let k = 0; k < 7; k++) { const x = u - w / 2 + w * r(); lathe(M.glass, x, y - drop - 0.24 - r() * 0.12, out + 0.05, [[0.001, 0], [0.006, 0.012], [0.001, 0.035]], 4, C('#fff')); } // drips
  }

  // ---------- shops ----------
  const pend = (u, y, d, col, top) => { tube(M.room, [[u, top, d], [u, y + 0.12, d]], 0.008, 3, [0.01, 0.01, 0.01]); lathe(M.lamp, u, y - 0.03, d, [[0.001, -0.052], [0.026, -0.044], [0.042, -0.018], [0.036, 0.015], [0.02, 0.05]], 9, [1, 0.8, 0.5]); if (signs) { // seen from close by the enamel is round: it catches the street on one side, is dark on the other, white and bright inside, with a chipped pale rim
      const P = [[0.195, -0.012], [0.2, 0.0], [0.188, 0.022], [0.17, 0.05], [0.14, 0.075], [0.11, 0.095], [0.05, 0.125], [0.03, 0.15], [0.02, 0.19]], on = (a, Y, e) => { const x = a - u, z = e - d, r = Math.hypot(x, z) || 1, q = (x * -0.55 + z * 0.83) / r, v = (Y - y) / 0.13, k = 0.34 + 0.42 * Math.max(0, q) + 0.5 * Math.max(0, q) ** 6 * Math.max(0, 1 - Math.abs(v - 0.45) * 2.4) + 0.12 * v; return [k, k * 0.98, k * 0.94]; };
      lathe(M.room, u, y, d, P, 24, col, on); lathe(M.lamp, u, y - 0.004, d, P.slice(0, 7).map(([r, h]) => [r * 0.965, h - 0.003, [1, 1, 1].map((v, i) => v * [0.95, 0.78, 0.5][i] * (0.3 + 0.55 * Math.max(0, 1 - r / 0.2)))]), 24, [0.9, 0.7, 0.45]); lathe(M.room, u, y, d, [[0.194, -0.016], [0.203, -0.012], [0.202, -0.004]], 24, [0.3, 0.27, 0.2], on); return; }
    lathe(M.room, u, y, d, [[0.195, -0.012], [0.2, 0.0], [0.17, 0.05], [0.11, 0.095], [0.05, 0.125], [0.03, 0.15], [0.02, 0.19]], 16, col); }; // lamp under an enamel shade
  function shutter(u, w, y0, y1, d, tags, slat = D > 1 ? 0.085 : 0.25) { // steel roller shutter: curved slats, side rails, bottom bar
    if (WALKING && slat > 0.2) { W.ghost(() => shutter(u, w, y0, y1, d, tags, 0.199)); aside(u, 8, () => shutter(u, w, y0, y1, d, tags, 0.085)); return; } // on foot always the narrow slats
    const col = jit(pick(['#7f8c88', '#6e7c84', '#8f8a78', '#5f7a6a']), 0.18), n = Math.round((y1 - y0) / (slat === 0.199 ? 0.25 : slat));
    const bow = WALKING ? 0.007 : 0.024; // on foot shallow: steeply tilted, each slat took the sky on one face and the road on the other, and a shutter was a blue and black barcode
    for (let i = 0; i < n; i++) { const a = y0 + ((y1 - y0) * i) / n, b = y0 + ((y1 - y0) * (i + 1)) / n, m = (a + b) / 2, f = 0.86 + r() * 0.2, c = col.map((v) => v * f); quad(M.metal, [u - w / 2, a, d], [u + w / 2, a, d], [u + w / 2, m, d + bow], [u - w / 2, m, d + bow], c); quad(M.metal, [u - w / 2, m, d + bow], [u + w / 2, m, d + bow], [u + w / 2, b, d], [u - w / 2, b, d], c.map((v) => v * (WALKING ? 0.66 : 0.8))); }
    for (const s of [-1, 1]) box(M.metal, u + s * (w / 2 - 0.02), (y0 + y1) / 2, d + 0.02, 0.07, y1 - y0, 0.08, col.map((v) => v * 0.6)); box(M.metal, u, y0 + 0.04, d + 0.03, w, 0.08, 0.05, col.map((v) => v * 0.7), { ch: 0.01 });
    if (tags) for (let k = 0; k < 4; k++) if (r() < 0.7) poster(u + (r() - 0.5) * w * 0.7, y0 + between(0.9, 1.7), d + 0.03, between(0.25, 0.42), (r() - 0.5) * 0.1);
  }
  function poster(u, y, d, w, rz = 0, i = Math.floor(r() * 12)) { const h = w * 1.375, c = Math.cos(rz), s = Math.sin(rz), P = (a, b) => [u + a * c - b * s, y + a * s + b * c, d];
    if (WALKING && D > 0) { // aged by the weather, each in its own way: yellowed, a corner torn off, a strip of an older one showing under it
      const k = (n) => { const v = Math.sin(u * 127.1 + y * 311.7 + n * 74.7 + (W.getFrame().x + W.getFrame().z) * 3.3) * 43758.5453; return v - Math.floor(v); }, U = uvOf(RECT.poster(i)), at = (a, b) => [U[0][0] + (U[1][0] - U[0][0]) * (a / w + 0.5), U[0][1] + (U[3][1] - U[0][1]) * (b / h + 0.5)];
      const age = [[0.92, 0.88, 0.78], [0.72, 0.64, 0.5], [0.56, 0.52, 0.44], [0.82, 0.76, 0.62], [0.62, 0.6, 0.56]][Math.floor(k(1) * 5)], dim = (v) => age.map((q) => q * v), side = k(2) < 0.5 ? -1 : 1, X = (a) => a * side, tear = k(3) < 0.62 ? [w * (0.12 + 0.34 * k(4)), h * (0.08 + 0.22 * k(5))] : [0, 0], low = k(6) < 0.4 ? h * (0.04 + 0.16 * k(7)) : 0;
      if (k(8) < 0.45) { const V = uvOf(RECT.poster((i + 5) % 12)), o = w * (0.06 + 0.1 * k(9)), g = [0.3, 0.27, 0.21], e = d - 0.0012; quad(M.paint, [u - w / 2 + o, y - h / 2 - o * 1.3, e], [u + w / 2 + o, y - h / 2 - o * 1.1, e], [u + w / 2 + o * 0.8, y + h / 2 - o, e], [u - w / 2 + o, y + h / 2 - o, e], g, { uv: V }); }
      const poly = (pts, v) => quad(M.paint, ...pts.map(([a, b]) => P(a, b)), dim(v), { uv: pts.map(([a, b]) => at(a, b)), cols: pts.map(([, b]) => dim(0.62 + 0.38 * Math.min(1, (b / h + 0.5) * 1.6))) }), turn = (p) => (side < 0 ? p.reverse() : p);
      const l = -w / 2, q = w / 2, t = h / 2, f = -h / 2; poly(turn([[X(l), f + low], [X(q), f + low * 0.3], [X(q), t - tear[1]], [X(l), t - tear[1]]]), 1); if (tear[0]) { poly(turn([[X(l), t - tear[1]], [X(q), t - tear[1]], [X(q - tear[0] * 0.55), t - tear[1] * 0.5], [X(l), t - tear[1] * 0.5]]), 1); poly(turn([[X(l), t - tear[1] * 0.5], [X(q - tear[0] * 0.55), t - tear[1] * 0.5], [X(q - tear[0]), t], [X(l), t]]), 1); }
      return;
    }
    quad(M.paint, P(-w / 2, -h / 2), P(w / 2, -h / 2), P(w / 2, h / 2), P(-w / 2, h / 2), C('#fff'), { uv: uvOf(RECT.poster(i)) }); }

  // panels: what an open front throws on the wet road (actors/wet-ground.js), {p, n, r, t, e: rgb radiance x m2}
  const panels = [];
  let unseen = false; // true while a shop is only worked through for its random numbers
  function shop(u0, u1, top, board, st, near) {
    const u = (u0 + u1) / 2, w = u1 - u0, F = 0.16, trade = board < 0 ? 'shut' : BOARDS[board][4], dep = Math.min(near, D > 1 ? 3.2 : 2), d1 = -dep, H = top - 0.02, detail = D;
    const cool = trade === 'pharmacy' || trade === 'hardware' || (trade === 'paper' && r() < 0.5), lampC = cool ? TUBE : trade === 'food' ? DAYL : signs && trade === 'barber' ? [1, 0.9, 0.7] : WARM;
    if (trade === 'shut') { quad(M.stone, [u0, F, -0.3], [u1, F, -0.3], [u1, F, 0.02], [u0, F, 0.02], st.trim); shutter(u, w, F, H, -0.12, true); return; }
    if (WALKING && D < 1) { aside(u, 6, () => { const was = D; D = 1; shop(u0, u1, top, board, st, near); D = was; }); return; } // a pane of light will do for the film; whoever walks up to it finds a shop
    shine(0, u, (F + H) / 2, 0.02, w, H - F, lampC);
    if (D < 1) { quad(M.room, [u0, F, 0.01], [u1, F, 0.01], [u1, H, 0.01], [u0, H, 0.01], null, { cols: [[0.06, 0.04, 0.02], [0.06, 0.04, 0.02], lampC.map((v) => v * 0.3), lampC.map((v) => v * 0.3)] }); return; }
    const pw = cool ? 0.72 : 0.8, L = [[u - w * 0.18, H - 0.24, -dep * 0.3, lampC, pw], [u + w * 0.14, H - 0.24, -dep * 0.74, lampC, pw * 0.62]];
    if (trade === 'food') L.push([u - w * 0.28, 2.42, 0.08, [1, 0.7, 0.4], 0.75], [u - w * 0.02, 2.42, 0.08, [1, 0.7, 0.4], 0.75]); else if (!cool) L.push([u - w * 0.3, H - 0.6, 0.42, WARM, 0.34], [u + w * 0.3, H - 0.6, 0.42, WARM, 0.34]); // the lamps over the stock at the front
    else L.push([u - w * 0.25, H - 0.5, 0.2, lampC, 0.3], [u + w * 0.25, H - 0.5, 0.2, lampC, 0.3]); // strip over the window display
    const over = WALKING && trade === 'herbs' ? [[u - w * 0.22, 2.0, 0.34], [u + w * 0.27, 2.0, 0.34]] : []; for (const [a, y, d] of over) L.push([a, y - 0.1, d, WARM, 0.5]); // on foot, a lamp over each row of open boxes
    const flat0 = lightOf(L, lampC.map((v) => v * 0.02)) , // lamplight falls away into the corners and towards the floor
      foot = trade === 'barber' ? [[u - w * 0.24, d1 + 1.05, 0.42], [u + w * 0.24, d1 + 1.05, 0.42]] : [[u, d1 + 0.2, 0.7]], // what stands on the floor and shades it
      worn = (a, y, d, m) => { let q = 0.62 + 0.38 * Math.min(1, (y - F) / 0.7); q *= 0.8 + 0.2 * Math.min(1, (H - y) / 0.35 + (m < -0.5 ? 1 : 0)); q *= 0.92 + 0.08 * Math.sin(a * 5.3 + y * 3.1 + d * 4.7) + 0.05 * Math.sin(a * 11.7 - d * 9.1 + y * 7.7); if (m > 0.5 && y < F + 0.03) for (const [x, z, R] of foot) q *= 1 - 0.7 * Math.exp(-((a - x) ** 2 + (d - z) ** 2) / (R * R)); return q; },
      sh = (a, y, d, p, m, e) => { const l = signs ? flat0(a, y, d, p, m, e).map((v) => v * worn(a, y, d, m)) : flat0(a, y, d, p, m, e), k = Math.min(1.25, Math.max(l[0], l[1])), q = (0.42 + 0.6 * k) * (d > -0.3 ? 1 : 0.7 + 0.3 * Math.min(1, Math.max(0, (y - F) / 1.5))); return [l[0] * q, l[1] * q, l[2] * q * 0.96]; }, wood = cool ? [0.62, 0.66, 0.62] : [0.5, 0.36, 0.26], tiled = trade === 'food' || trade === 'barber' || cool;
    const wallT = C(cool ? pick(['#a8b8ac', '#b4b4a0', '#94aca8']) : pick(['#a89468', '#8a9678', '#a07c5c', '#7c8a7a'])), wallC = signs && trade === 'barber' ? C('#b4b6a4') : wallT;
    { const { x, z, nx, nz } = site, half = Math.max(0, w / 2 - 0.8); panels.push({ p: [x + u * nz, 1.5, z - u * nx], n: [nx, 0, nz], r: 0.9, t: [half * nz, -half * nx], e: lampC.map((v, i) => v * wallC[i] * (signs ? 0.8 : 1.5) * w * H) }); }
    roomShell(u0, u1, F, H, 0, d1, wallC, C('#8a7a68'), C('#c6c0b0'), sh, D > 1 ? 7 : signs ? 5 : 2);
    if (signs) aside(u, 4, () => { life.grime(u0, u1, F, H, d1); if (cool) shopExtras(u0, u1, F, H, dep, trade, sh, d1); if (trade !== 'barber') life.pictures(u0, u1, F, H, d1, sh, trade); });
    if (D > 1 || signs) { // printed tile floor, tiled dado, brown line of grease and hands above it
      const nu = Math.max(1, Math.round(w / 1.2)), nd = Math.max(1, Math.round(dep / 1.2)), ft = Q.g('floorTile', cool ? 1 : 0);
      for (let i = 0; i < nu; i++) for (let j = 0; j < nd; j++) { const a = u0 + (w * i) / nu, b = a + w / nu, e = (-dep * j) / nd, f = e - dep / nd; quad(M.room, [a, F + 0.003, e], [b, F + 0.003, e], [b, F + 0.003, f], [a, F + 0.003, f], [0.9, 0.9, 0.9], { sh, uv: ft, div: D > 1 ? [3, 3] : [2, 2] }); }
      if (tiled) { const top = 1.5, n = Math.max(1, Math.round(dep / 0.9)), wt = Q.g('wallTile'); for (let j = 0; j < n; j++) for (const q of [0, 1]) { const e = (-dep * j) / n, f = e - dep / n, y0 = F + (q * (top - F)) / 2, y1 = y0 + (top - F) / 2, o = { sh, uv: wt, div: [2, 2] }, c = q ? [0.72, 0.7, 0.6] : [0.5, 0.47, 0.38]; quad(M.room, [u0 + 0.006, y0, e], [u0 + 0.006, y0, f], [u0 + 0.006, y1, f], [u0 + 0.006, y1, e], c, o); quad(M.room, [u1 - 0.006, y0, f], [u1 - 0.006, y0, e], [u1 - 0.006, y1, e], [u1 - 0.006, y1, f], c, o); } }
    }
    if (over.length) aside(u, 7, () => { for (const [a, y, d] of over) pend(a, y, d, [0.03, 0.12, 0.07], H); });
    for (const l of L.slice(0, 2)) { if (cool || trade === 'food' || trade === 'barber') Q.fluorescent(l[0], H, l[2], Math.min(1.15, w * 0.5), cool ? [0.9, 1.1, 1.02] : [1.1, 1.02, 0.86]); else pend(l[0], H - 0.55, l[2], pick([[0.3, 0.03, 0.015], [0.03, 0.12, 0.07]]), H); }
    if (D > 1) { const x = u + w * 0.3; tube(M.room, [[x, H, -dep * 0.5], [x, H - 0.3, -dep * 0.5]], 0.012, 5, C('#c8c8b8'), sh); lathe(M.room, x, H - 0.42, -dep * 0.5, [[0.03, 0], [0.09, 0.03], [0.09, 0.09], [0.02, 0.13]], 10, C('#d8d8c8'), sh); for (let k = 0; k < 3; k++) box(M.room, x + Math.cos(k * 2.094) * 0.32, H - 0.37, -dep * 0.5 + Math.sin(k * 2.094) * 0.32, 0.46, 0.008, 0.11, C('#a8a894'), { sh, ry: -k * 2.094 }); // ceiling fan
      tube(M.room, [[u0 + 0.02, H - 0.2, 0], [u0 + 0.02, H - 0.18, -dep * 0.5], [u0 + 0.02, H - 0.25, -dep]], 0.012, 4, C('#1c1a16'), sh); }
    const back = d1 + 0.16, side = -dep * 0.5, sr = r() < 0.5 ? -1 : 1;
    if (D > 1) Q.wallThings(sr < 0 ? u0 + 0.01 : u1 - 0.01, sr, -0.55, sh);
    if (trade === 'herbs') { // wall of little drawers, jars above, counter with scales
      const nx = Math.max(4, Math.round((w - 0.4) / 0.24)), ny = 6; for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const x = u0 + 0.2 + ((w - 0.4) * (i + 0.5)) / nx, y = 0.55 + j * 0.2, c = jit('#a87850', 0.22); box(M.room, x, y, back, (w - 0.4) / nx - 0.014, 0.186, 0.06, c, { sh, uv: Q.g('wood') }); if (D > 1) { box(M.room, x, y - 0.05, back + 0.045, 0.05, 0.014, 0.03, C('#d8b060'), { sh }); quad(M.room, [x - 0.04, y, back + 0.033], [x + 0.04, y, back + 0.033], [x + 0.04, y + 0.07, back + 0.033], [x - 0.04, y + 0.07, back + 0.033], [0.9, 0.85, 0.75], { sh, uv: Q.g('ticket', 5) }); } }
      Q.shelfWall(u0 + 0.2, u1 - 0.2, back, sh, 'herbs', wood, 2, 1.8, 0.45);
    } else if (trade === 'cloth') { // bolts of cloth standing and lying
      for (let k = 0; k < 4; k++) { box(M.room, u, 0.5 + k * 0.55, back, w - 0.3, 0.03, 0.4, wood, { sh, uv: Q.g('wood') }); let x = u0 + 0.22; while (x < u1 - 0.22) { const R = between(0.05, 0.085), y = 0.52 + k * 0.55, n = 1 + Math.floor(r() * 3), uv = Q.g('cloth'), us = Q.under(sh, y, y + 0.55); for (let j = 0; j < n && (j + 1) * R * 1.7 < 0.5; j++) { const v = y + R + j * R * 1.7, c = jit(pick(SILKS), 0.3).map((q) => q * 1.5 + 0.02); box(M.room, x, v, back + 0.04, R * 1.9, R * 1.55, 0.4, c, { sh: us, uv, ch: R * 0.5 }); box(M.room, x, v, back + 0.245, R * 0.7, R * 0.4, 0.012, C('#b89a68'), { sh: us }); } x += R * 2 + 0.01; } }
      for (let k = 0; k < 5; k++) { const x = u0 + 0.3 + ((w - 0.6) * k) / 4, c = jit(pick(SILKS), 0.2); sheet(M.room, 14, 5, (s, t) => [x - 0.22 + 0.44 * s, 1.0 + 1.5 * t, -0.55 + Math.sin(s * 16 + k + t) * (0.045 - 0.025 * t)], (s, t) => { const f = (0.5 + 0.42 * Math.sin(s * 16 + k + t + 1)) * (0.5 + 0.7 * t); return [c[0] * f, c[1] * f * 0.85, c[2] * f * 0.7]; }, { uv: Q.g('cloth') }); }
    } else if (trade === 'food') { // tiled wall, menu boards, glass case with the roasts on their rail, chopping block, tables
      Q.tiledFront(u0, u1, F, 1.9, d1 + 0.02, sh);
      for (let k = 0; k < 2; k++) { const x = u + (k - 0.5) * w * 0.48; box(M.room, x, 2.225, d1 + 0.03, w * 0.44, 0.56, 0.04, C('#3a2418'), { sh }); quad(M.sign, [x - w * 0.21, 1.98, d1 + 0.055], [x + w * 0.21, 1.98, d1 + 0.055], [x + w * 0.21, 2.47, d1 + 0.055], [x - w * 0.21, 2.47, d1 + 0.055], C('#fff'), { uv: uvOf(RECT.menu(Math.floor(r() * 6))) }); }
      const g0 = u0 + 0.15, g1 = u + w * 0.12, rl = 2.12, lo = D > 1 ? 0.19 : 0.3; for (const v of [rl, rl + 0.05]) tube(M.room, [[g0, v, -0.35], [g1, v, -0.35]], 0.009, 5, C('#d0d4d0'), sh);
      { let x = g0 + 0.14, kind = 0; while (x < g1 - 0.05) { const k = kind % 7; if (k === 3 || k === 4) { Q.charsiu(x, rl, -0.35, sh); x += lo * 0.8; } else if (k === 6) { Q.porkbelly(x + 0.05, rl, -0.35, sh); x += 0.33; } else { Q.goose(x, rl, -0.35 + (r() - 0.5) * 0.05, sh, between(0.88, 1.08)); x += lo + r() * 0.03; } kind++; } }
      for (const x of [g0 + (g1 - g0) * 0.25, g0 + (g1 - g0) * 0.75]) pend(x, 2.42, -0.06, [0.42, 0.04, 0.02], H - 0.02); // red lamps over the meat
      Q.tiledFront(g0, g1, F, 1.05, -0.14, sh); box(M.room, (g0 + g1) / 2, 1.06, -0.4, g1 - g0 + 0.04, 0.04, 0.56, C('#c8ccc8'), { sh, ch: 0.01 }); box(M.room, g1 - 0.01, 0.62, -0.4, 0.03, 0.88, 0.5, C('#a8b0a8'), { sh });
      lathe(M.room, g0 + 0.35, 1.08, -0.38, [[0.17, 0], [0.175, 0.09], [0.16, 0.1], [0.001, 0.098]], 14, [0.9, 0.75, 0.6], sh, { uv: Q.g('wood') }); box(M.room, g0 + 0.38, 1.24, -0.4, 0.2, 0.1, 0.006, C('#b8c0c0'), { sh, rz: 0.3, back: true }); Q.goods(g0 + 0.65, g1 - 0.1, 1.08, -0.35, 0.16, 'food', sh, { near: true });
      quad(M.glass, [g0, 1.07, -0.1], [g1, 1.07, -0.1], [g1, 2.25, -0.1], [g0, 2.25, -0.1], C('#fff')); for (const x of [g0, g1]) box(M.room, x, 1.66, -0.1, 0.025, 1.2, 0.03, C('#b8bcb8'), { sh }); box(M.room, (g0 + g1) / 2, 2.26, -0.1, g1 - g0, 0.03, 0.03, C('#b8bcb8'), { sh });
      for (let k = 0; k < 3; k++) { const x = u + w * 0.3, dd = -0.9 - k * 0.8; if (dd < d1 + 0.4) break; box(M.room, x, 0.86, dd, 0.6, 0.035, 0.55, C('#d8d4c4'), { sh, back: true, ch: 0.008 }); box(M.room, x, 0.835, dd, 0.61, 0.015, 0.56, C('#6a6c68'), { sh, back: true }); tube(M.room, [[x, F, dd], [x, 0.85, dd]], 0.03, 8, C('#8a8e8c'), sh); lathe(M.room, x, F, dd, [[0.18, 0], [0.17, 0.02], [0.04, 0.05]], 12, C('#5a5c5a'), sh); for (const s of [-1, 1]) lathe(M.room, x + s * 0.42, F, dd, [[0.12, 0], [0.04, 0.06], [0.03, 0.1], [0.03, 0.4], [0.15, 0.43], [0.155, 0.455], [0.14, 0.475], [0.001, 0.48]], 12, C('#a02a1c'), sh); // table with its sauces, chopsticks and napkins
        if (D > 1) { lathe(M.room, x - 0.15, 0.88, dd - 0.12, [[0.03, 0], [0.034, 0.1], [0.03, 0.1], [0.001, 0.02]], 9, C('#c8a030'), sh); for (let j = 0; j < 5; j++) tube(M.room, [[x - 0.15, 0.9, dd - 0.12], [x - 0.15 + (r() - 0.5) * 0.05, 1.08, dd - 0.12 + (r() - 0.5) * 0.05]], 0.003, 3, C('#a83a20'), sh); Q.goods(x - 0.08, x + 0.14, 0.88, dd - 0.12, 0.17, 'barber', sh); lathe(M.room, x + 0.05, 0.88, dd + 0.08, [[0.04, 0], [0.075, 0.05], [0.07, 0.05], [0.001, 0.025]], 12, C('#e8e8dc'), sh); } }
    } else if (trade === 'barber' && signs) aside(u, 5, () => life.barber(u, w, u0, u1, F, H, d1, sh));
    else if (trade === 'barber') { // mirrors with a shelf of bottles under each, two reclining chairs
      Q.tiledFront(u0, u1, F, 1.0, d1 + 0.02, sh); for (const k of [-1, 1]) { const x = u + k * w * 0.23; box(M.room, x, 1.65, d1 + 0.03, 0.86, 1.0, 0.04, C('#4a2a1a'), { sh, ch: 0.01 }); quad(M.room, [x - 0.39, 1.19, d1 + 0.055], [x + 0.39, 1.19, d1 + 0.055], [x + 0.39, 2.11, d1 + 0.055], [x - 0.39, 2.11, d1 + 0.055], null, { cols: [[0.05, 0.06, 0.06], [0.03, 0.035, 0.035], [0.3, 0.34, 0.32], [0.18, 0.2, 0.19]], div: [3, 3] });
        box(M.room, x, 1.08, d1 + 0.17, 0.95, 0.035, 0.28, C('#c8c4b4'), { sh }); Q.goods(x - 0.44, x + 0.44, 1.1, d1 + 0.18, 0.24, 'barber', sh);
        const dd = d1 + 1.0, red = C('#7a1c18'); lathe(M.room, x, F, dd, [[0.24, 0], [0.22, 0.04], [0.06, 0.07], [0.06, 0.34]], 14, C('#b8bcbc'), sh); box(M.room, x, 0.6, dd, 0.52, 0.13, 0.5, red, { sh, ch: 0.035 }); box(M.room, x, 0.98, dd + 0.27, 0.48, 0.62, 0.11, red, { sh, ch: 0.035, rx: 0.22 }); box(M.room, x, 1.4, dd + 0.36, 0.26, 0.17, 0.08, red, { sh, ch: 0.025, rx: 0.2 }); for (const s of [-1, 1]) { box(M.room, x + s * 0.29, 0.82, dd, 0.07, 0.05, 0.42, C('#c8cccc'), { sh, ch: 0.012 }); tube(M.room, [[x + s * 0.29, 0.6, dd], [x + s * 0.29, 0.8, dd]], 0.018, 6, C('#a8acac'), sh); } }
    } else Q.shelfWall(u0 + 0.12, u1 - 0.12, back, sh, trade, wood, 5, 0.5, 0.44);
    // shelves along both sides, a drinks fridge, the counter with its cash box
    const plainTrade = trade !== 'food' && trade !== 'barber';
    if (WALKING && signs && D === 1 && plainTrade && !unseen) aside(u, 7, () => { for (const s of [-1, 1]) Q.sideShelves(s < 0 ? u0 : u1, s, d1 + 0.45, s === sr ? -0.95 : -0.35, sh, trade, wood); }); // no bare side walls for whoever looks in at an angle
    if (D > 1 && plainTrade) for (const s of [-1, 1]) Q.sideShelves(s < 0 ? u0 : u1, s, d1 + 0.45, s === sr ? -1.15 : -0.35, sh, trade, wood);
    if (D > 1 && plainTrade && trade !== 'cloth') { const x = sr < 0 ? u1 - 0.62 : u0 + 0.62, dd = d1 + 0.5; box(M.room, x, 1.1, dd, 0.64, 1.86, 0.5, C('#b8bcb8'), { sh }); quad(M.room, [x - 0.28, 0.4, dd + 0.256], [x + 0.28, 0.4, dd + 0.256], [x + 0.28, 1.95, dd + 0.256], [x - 0.28, 1.95, dd + 0.256], null, { cols: [[0.35, 0.4, 0.4], [0.35, 0.4, 0.4], [0.8, 0.95, 0.95], [0.8, 0.95, 0.95]], uv: Q.g('fridge') }); box(M.room, x + 0.25, 1.15, dd + 0.28, 0.025, 0.5, 0.03, C('#d8dcd8'), { sh }); }
    if (plainTrade) { const cu = u + w * 0.12 * -sr, cd = -dep * 0.46, cw = w * 0.42, dark = (a, y, b, p, m, e) => { const l = sh(a, y, b, p, m, e), k = 0.4 + 0.6 * Math.min(1, (y - F) / 0.9); return [l[0] * k, l[1] * k, l[2] * k]; };
      box(M.room, cu, 0.6, cd, cw, 0.88, 0.45, wood, { sh: dark, ch: 0.012, uv: Q.g('wood') }); if (cool && D > 1) Q.tiledFront(cu - cw / 2, cu + cw / 2, F, 1.0, cd + 0.24, sh); box(M.room, cu, 1.06, cd, cw + 0.08, 0.04, 0.52, wood.map((v) => v * 1.3), { sh, ch: 0.01, uv: Q.g('wood') }); Q.goods(cu - cw * 0.48, cu - cw * 0.02, 1.08, cd + 0.12, 0.24, trade, sh, { near: true });
      if (D > 1) { const x = cu + cw * 0.28; box(M.room, x, 1.16, cd, 0.3, 0.16, 0.26, C('#4a5a52'), { sh, ch: 0.01 }); box(M.room, x, 1.25, cd - 0.06, 0.26, 0.05, 0.12, C('#8a968c'), { sh, rx: 0.5, ch: 0.008 }); for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) box(M.room, x - 0.09 + i * 0.06, 1.25 + j * 0.02, cd + 0.06 - j * 0.04, 0.035, 0.012, 0.022, C(j ? '#e8e0c8' : '#a83020'), { sh }); // till, stool, bags on a nail
        lathe(M.room, cu + cw * 0.2, F, cd + 0.62, [[0.15, 0], [0.13, 0.02], [0.03, 0.05], [0.03, 0.38], [0.16, 0.4], [0.165, 0.43], [0.001, 0.44]], 12, C('#8a3a24'), sh); for (let k = 0; k < 4; k++) Q.bag(u0 + w * (0.2 + k * 0.17), H - 0.6 - r() * 0.15, -0.3 - r() * 0.3, sh, jit(pick(['#c83a2a', '#d8d4c4', '#d8d4c4', '#2a6a8a']), 0.15)); } }
    if (D > 1 && !unseen) crew.add(W.getFrame(), trade, { u, w, F, d1, side: -sr, counter: [u + w * 0.12 * -sr, -dep * 0.46, w * 0.42], table: [u + w * 0.3, -0.9], rail: [u0 + 0.15, u + w * 0.12], sh });
    // the front: glazed, or open with the stock out on the pavement
    const open = trade === 'grocer' || trade === 'herbs' || trade === 'food' || (trade === 'hardware' && r() < 0.6), fr = C(cool ? '#8a9290' : pick(['#4a2a1a', '#2e4438', '#5a2018']));
    box(M.stone, u, F + 0.03, 0.03, w, 0.07, 0.22, st.trim, { ch: 0.015 }); // threshold
    if (open) {
      box(M.metal, u, H - 0.13, -0.02, w, 0.26, 0.24, jit('#6f7a78', 0.2), { ch: 0.03 }); // rolled-up shutter box
      if (trade === 'grocer' || trade === 'herbs') for (const [a, b] of [[u0 + 0.32, u - 0.2], [u + w * 0.26, u1 - 0.1]]) for (let q = a; q < b - 0.1; q += 0.5) { // crates on two steps, sacks and baskets
        Q.crate(q + 0.05, 0.82, 0.14, 0.47, 0.42, 0.35, sh, trade); if (D > 1) Q.crate(q + 0.05, 0.46, 0.38, 0.47, 0.3, 0.35, sh, trade); box(M.room, q + 0.05, 0.4, 0.08, 0.46, 0.5, 0.35, [0.3, 0.2, 0.13], { sh: (a2, y, d, p, m, e) => { const l = sh(a2, y, d, p, m, e); return l.map((v) => v * 0.4); }, uv: Q.g('wood') }); }
      if (D > 1 && (trade === 'grocer' || trade === 'herbs')) { Q.sack(u + w * 0.12, F, -0.18, sh); Q.basket(u + w * 0.02, F, 0.05, 0.17, sh); for (let k = 0; k < 5; k++) { const x = u0 + w * (0.12 + k * 0.19); if (r() < 0.5) Q.bag(x, H - 0.72 - r() * 0.12, 0.12, sh, jit(pick(['#c83a2a', '#d8d4c4', '#e0b030']), 0.15)); else Q.basket(x, H - 0.55, 0.1, 0.13, sh); } }
      if (trade === 'hardware') for (let k = 0; k < 9; k++) { const x = u0 + 0.22 + (k * (w - 0.44)) / 8, c = jit(pick(['#b02a20', '#2a5a9a', '#3a8a5a', '#a8acaa']), 0.2), y = 2.0 - (k % 2) * 0.32; tube(M.room, [[x, H, 0.08], [x, y + 0.36, 0.08]], 0.004, 3, [0.02, 0.02, 0.02]); // buckets, brushes, coils of hose
        if (WALKING) { const e = c.map((v, i) => 0.62 * v + 0.38 * [0.09, 0.1, 0.09][i]), dk = (q) => e.map((v) => v * q), tin = C('#8e948f'); // on foot: worn enamel with ribs and a rim, coiled hose in loops, and a straw broom among them
          if (k % 3 === 2) { for (let n = 0; n < 4; n++) tube(M.room, Array.from({ length: 33 }, (_, i) => { const a = i / 32 * Math.PI * 2, R = 0.108 + 0.009 * n + 0.006 * Math.sin(a * 3 + n * 2); return [x + Math.cos(a) * R, y + 0.2 + Math.sin(a) * R * 1.08, 0.055 + n * 0.011 + 0.004 * Math.cos(a * 2 + n)]; }), 0.0065, 5, dk(0.75 + 0.1 * n), sh);
            for (const q of [0.315, 0.085]) tube(M.room, [[x, y + q + 0.03, 0.05], [x + 0.004, y + q, 0.11], [x, y + q - 0.03, 0.05]], 0.005, 4, C('#b8a678'), sh); continue; }
          if (k === 4) { tube(M.room, [[x, y + 0.37, 0.08], [x, y + 0.04, 0.08]], 0.011, 6, C('#6a4a2a'), sh); lathe(M.room, x, y - 0.04, 0.08, [[0.022, 0], [0.028, 0.03], [0.018, 0.085]], 8, C('#7a2a1c'), sh);
            for (let n = 0; n < 48; n++) { const a = n * 2.4, q = Math.sqrt((n + 0.5) / 48); tube(M.room, [[x + Math.cos(a) * 0.014, y - 0.03, 0.08 + Math.sin(a) * 0.01], [x + Math.cos(a) * q * 0.06, y - 0.17, 0.08 + Math.sin(a) * q * 0.03], [x + Math.cos(a) * q * 0.11, y - 0.31 - 0.02 * Math.sin(n * 7), 0.08 + Math.sin(a) * q * 0.05]], 0.0046, 3, [0.24, 0.17, 0.06].map((v) => v * (0.55 + (n % 5) * 0.16)), sh); } continue; }
          for (let j = 0; j < 1 + (k % 2); j++) lathe(M.room, x, y - j * 0.07, 0.08, [[0.001, 0.008, dk(0.45)], [0.076, 0.006, dk(0.5)], [0.084, 0, tin], [0.083, 0.018, dk(0.6)], [0.096, 0.085, dk(0.8)], [0.104, 0.095, dk(1.15)], [0.1, 0.105, dk(0.8)], [0.111, 0.165, dk(0.9)], [0.119, 0.172, dk(1.2)], [0.116, 0.182, dk(0.95)], [0.124, 0.222, e], [0.131, 0.229, tin], [0.127, 0.24, tin], [0.116, 0.234, dk(0.35)], [0.09, 0.12, dk(0.18)], [0.001, 0.11, dk(0.12)]], 16, e, sh);
          tube(M.room, [[x - 0.12, y + 0.22, 0.08], [x - 0.1, y + 0.3, 0.09], [x - 0.04, y + 0.362, 0.095], [x, y + 0.37, 0.095], [x + 0.04, y + 0.362, 0.095], [x + 0.1, y + 0.3, 0.09], [x + 0.12, y + 0.22, 0.08]], 0.0038, 4, tin, sh); tube(M.room, [[x - 0.036, y + 0.364, 0.095], [x + 0.036, y + 0.364, 0.095]], 0.011, 6, C('#6a4a2a'), sh); continue; }
        if (k % 3 === 2) { tube(M.room, Array.from({ length: WALKING ? 61 : 25 }, (_, i, k = WALKING ? 0.4 : 1) => [x + Math.cos(i * k * 0.785) * 0.12, y + 0.2 + Math.sin(i * k * 0.785) * 0.12, 0.06 + i * k * 0.002]), 0.011, 5, c, sh); continue; }
        for (let j = 0; j < 1 + (k % 2); j++) lathe(M.room, x, y - j * 0.07, 0.08, [[0.08, 0], [0.118, 0.22], [0.128, 0.225], [0.128, 0.245], [0.11, 0.24], [0.07, 0.02]], 14, c, sh); tube(M.room, [[x - 0.115, y + 0.23, 0.08], [x - 0.08, y + 0.33, 0.08], [x, y + 0.37, 0.08], [x + 0.08, y + 0.33, 0.08], [x + 0.115, y + 0.23, 0.08]], 0.004, 3, C('#b8bcb8'), sh); }
      if (!cool && D > 1) for (const s of [-0.3, 0.3]) pend(u + w * s, H - 0.72, 0.3, [0.45, 0.03, 0.015], H - 0.25);
    } else {
      const du = r() < 0.5 ? -1 : 1, dw = Math.min(0.95, w * 0.36), dc = u + du * (w / 2 - dw / 2 - 0.05), g0 = du < 0 ? dc + dw / 2 + 0.03 : u0 + 0.05, g1 = du < 0 ? u1 - 0.05 : dc - dw / 2 - 0.03, dy = 2.25, B = 0.62, t = 0.07, f = 0.02;
      const aged = signs && ((a, y, d, p, m, e) => { const q = (0.5 + 0.5 * Math.min(1, (y - F) / 1.1)) * (0.85 + 0.22 * Math.sin(a * 23 + y * 5) + 0.12 * Math.sin(y * 31 + a * 7)) * (m > 0.5 ? 1.5 : 1), g = e < -0.3 || Math.abs(p) > 0.5 || m < -0.5 ? 1.25 : 1; return [q * g * 1.1, q * g, q * g * 0.92]; }), tone = (k) => (signs ? fr.map((v) => v * (0.8 + 0.5 * signs.hash(u + k, 3))) : fr);
      const bar = (cu, cy, a, b, e = 0.09) => box(M.metal, cu, cy, f, a, b, e, tone(cu + cy), { ch: D > 1 || signs ? 0.01 : 0, back: true, sh: aged });
      bar(u, H - 0.04, w, 0.08); bar(u, dy + 0.04, w, 0.07); for (const x of [u0 + 0.035, u1 - 0.035, g0, g1]) bar(x, (F + H) / 2, t, H - F);
      if (signs) woodBoarding(g0, g1, F, B, 0.03, 0.12, fr.map((v) => v * 0.9)); else box(M.stone, (g0 + g1) / 2, (F + B) / 2, 0.03, g1 - g0, B - F, 0.12, st.tint, { ch: 0.01, back: true }); bar((g0 + g1) / 2, B + 0.02, g1 - g0, 0.05, 0.16);
      const mid = (g0 + g1) / 2; if (g1 - g0 > 1.5) bar(mid, (B + dy) / 2, 0.045, dy - B); for (let k = 1; k < 4; k++) bar(u0 + (w * k) / 4, (dy + H) / 2, 0.035, H - dy);
      const gl = (a, b, c, e) => quad(M.glass, [a, c, f], [b, c, f], [b, e, f], [a, e, f], C('#fff')); gl(g0, g1, B, dy); gl(u0, u1, dy, H); if (signs) { signs.pane([g0, f + 0.01], [g1, f + 0.01], B, dy, 0.1); signs.pane([u0, f + 0.01], [u1, f + 0.01], dy, H, 0.08); }
      Q.goods(g0 + 0.1, g1 - 0.1, B + 0.04, -0.2, 0.36, trade, sh, { near: true, pyramid: true }); if (D > 1) Q.goods(g0 + 0.2, g1 - 0.2, B + 0.04, -0.36, 0.42, trade, sh); box(M.room, (g0 + g1) / 2, B, -0.25, g1 - g0, 0.04, 0.5, wood, { sh });
      if (D > 1) for (let k = 0; k < 3; k++) { const x = g0 + 0.25 + r() * (g1 - g0 - 0.5); if (r() < 0.7) poster(x, between(1.4, 1.95), f + 0.012, between(0.2, 0.32)); }
      const ajar = r() < 0.5 ? 0.9 : 0; // door leaf: stiles, kick plate, push bar
      const hu = dc + (du * dw) / 2, s = -du, P = (a) => [hu + s * Math.cos(ajar) * a, f - Math.sin(ajar) * a], ry = s * ajar; const leaf = (a, y, ww, hh, e = 0.045) => { const [x, dd] = P(a); box(M.metal, x, y, dd, ww, hh, e, tone(a + y), { ry, back: true, sh: aged }); };
      leaf(0.04, (F + dy) / 2, 0.08, dy - F - 0.04); leaf(dw - 0.05, (F + dy) / 2, 0.08, dy - F - 0.04); leaf(dw / 2, F + 0.2, dw, 0.36); leaf(dw / 2, dy - 0.06, dw, 0.1); leaf(dw / 2, 1.15, dw, 0.05, 0.09);
      const a = P(0.05), b = P(dw - 0.05), A = s > 0 ? a : b, Bq = s > 0 ? b : a; quad(M.glass, [A[0], F + 0.38, A[1]], [Bq[0], F + 0.38, Bq[1]], [Bq[0], dy - 0.1, Bq[1]], [A[0], dy - 0.1, A[1]], C('#fff')); if (signs) signs.pane([A[0], A[1] + 0.01], [Bq[0], Bq[1] + 0.01], F + 0.38, dy - 0.1, 0.12);
    }
    D = detail;
  }
  function stairLife(u0, u1, F, top, d1, sh) { // on foot: a hall people live over. Green paint to the shoulder, climbing with the steps, a bare bulb, notices, the meters and their pipes
    const u = (u0 + u1) / 2, g = pick([[0.035, 0.11, 0.075], [0.05, 0.1, 0.12], [0.13, 0.05, 0.03]]), hi = (z) => F + 1.12 + Math.max(0, -0.8 - z) * 0.73, n = 5;
    for (const s of [-1, 1]) { const x = s < 0 ? u0 + 0.008 : u1 - 0.008; for (let k = 0; k < n; k++) { const a = d1 * k / n, b = d1 * (k + 1) / n, v = 0.75 + 0.4 * r(), c = g.map((q) => q * v), l = c.map((q) => q * 0.55), P = [[x, F, b], [x, F, a], [x, hi(a), a], [x, hi(b), b]], T = [[x - s * 0.001, hi(b), b], [x - s * 0.001, hi(a), a], [x - s * 0.001, hi(a) + 0.03, a], [x - s * 0.001, hi(b) + 0.03, b]], q = (p, cc, cols) => quad(M.room, ...(s < 0 ? p : [p[1], p[0], p[3], p[2]]), cc, { sh, cols }); q(P, c, [l, l, c, c]); q(T, [0.03, 0.03, 0.025]); } }
    tube(M.room, [[u, top, -0.75], [u, top - 0.3, -0.75]], 0.005, 3, [0.02, 0.02, 0.02]); lathe(M.lamp, u, top - 0.4, -0.75, [[0.001, -0.045], [0.026, -0.036], [0.038, -0.012], [0.03, 0.02], [0.016, 0.045]], 10, [1, 0.76, 0.42]); lathe(M.room, u, top - 0.355, -0.75, [[0.018, 0], [0.02, 0.05], [0.001, 0.055]], 8, [0.03, 0.025, 0.02]);
    const x = u1 - 0.014; for (let k = 0; k < 4; k++) { const d = -0.2 - (k % 2) * 0.3 - r() * 0.05, y = 1.5 + (k >> 1) * 0.42 + r() * 0.05, a = 0.1 + r() * 0.03, uv = uvOf(RECT.poster(Math.floor(r() * 12))), t = 0.45 + 0.4 * r(); quad(M.paint, [x, y - a * 1.37, d + a], [x, y - a * 1.37, d - a], [x, y + a * 1.37, d - a], [x, y + a * 1.37, d + a], [t, t * 0.92, t * 0.76], { uv }); }
    for (let k = 0; k < 3; k++) { const d = -0.22 - k * 0.2; box(M.room, u0 + 0.06, 1.98, d, 0.09, 0.2, 0.15, [0.045, 0.05, 0.048], { sh, back: true }); box(M.room, u0 + 0.108, 2.01, d, 0.006, 0.08, 0.09, [0.5, 0.5, 0.42], { sh, back: true }); tube(M.room, [[u0 + 0.05, 2.08, d], [u0 + 0.05, top, d]], 0.011, 5, [0.1, 0.095, 0.08], sh); }
  }
  function stairDoor(u0, u1, top, st) { // the way up to the flats: steps, letter boxes, one bare tube
    const w = u1 - u0, u = (u0 + u1) / 2, F = 0.16, d1 = -2.6, sh = lightOf([[u, top - (signs ? 0.42 : 0.25), signs ? -0.75 : -0.9, signs ? WARM : TUBE, signs ? 0.42 : 0.5]], signs ? [0.022, 0.018, 0.012] : [0.03, 0.045, 0.04]); roomShell(u0, u1, F, top, 0, d1, C('#9ab0a0'), C('#6a6a62'), C('#c8c8bc'), sh, 4);
    for (let k = 0; k < 11; k++) box(M.room, u, F + 0.09 + k * 0.175, -0.8 - k * 0.24, w, 0.18, 0.3, C('#8a8a80'), { sh }); if (!signs) box(M.lamp, u, top - 0.06, -0.9, 0.05, 0.04, 0.8, [0.8, 1, 0.94]); else aside(u, 6, () => { stairLife(u0, u1, F, top, d1, sh); life.stairs(u0, u1, F, sh); life.grime(u0, u1, F, top, d1); signs.card([u, top - 0.4, -0.72], [0.34, 0, 0], [0, 0.34, 0], [0.5, 0.33, 0.15]); });
    if (D > 1) for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) i || j || quad(M.room, [u0 + 0.03, 1.0, -0.12], [u0 + 0.03, 1.0, -0.8], [u0 + 0.03, 1.62, -0.8], [u0 + 0.03, 1.62, -0.12].map((v) => v), [1, 1, 1], { sh, uv: Q.g('letters') });
    tube(M.room, [[u1 - 0.06, F + 0.9, -0.7], [u1 - 0.06, F + 0.9 + 1.7, -3]], 0.02, 5, C('#6a3a24'), sh); const g = C('#3a423e'); // folded gate
    for (let k = 0; k < 6; k++) box(M.metal, u0 + 0.05 + k * 0.045, (F + 2.3) / 2, 0.03, 0.02, 2.15, 0.03, g, { back: true }); box(M.stone, u, top - 0.1, 0.05, w + 0.06, 0.2, 0.12, st.trim, { ch: 0.02 }); poster(u, top - 0.42, 0.03, 0.26, 0, Math.floor(r() * 12));
  }

  // ---------- one front ----------
  // What a walker's body meets (camera/solids.js): one smooth box per front, out to where the goods and doors end, instead
  // of every crate and sash. The drawn pieces themselves are passed through.
  let tall = 0; const shells = [], HOUSE_SIGNS = [[16, 22], [46, 22], [50, 42], [62, 42], [-6, 42]]; // the tall signs that crossing.js hangs by hand
  function front(o) {
    { const deep = Math.abs(o.nz) > 0.5 ? 0.4 : 0.15, hx = Math.abs(o.nz) > 0.5 ? o.len / 2 : 0, hz = Math.abs(o.nz) > 0.5 ? 0 : o.len / 2;
      shells.push([Math.min(o.x - hx, o.x - hx + o.nx * deep), Math.max(o.x + hx, o.x + hx + o.nx * deep), Math.min(o.z - hz, o.z - hz + o.nz * deep), Math.max(o.z + hz, o.z + hz + o.nz * deep)]); }
    const { x, z, nx, nz, len, h, ground = 'plain', blank = false, blade = null } = o; roofAt = h;
    const pos = Math.round(x * 8) * 73856093 ^ Math.round(z * 8) * 19349663 ^ Math.round(nx * 2 + nz) * 83492791;
    r = rngOf(seed ^ pos ^ 0x51ab); foot = o.over ?? 0; D = o.detail ?? 2; W.frame(site = { x, z, nx, nz }); W.region(o.region || 'a');
    const full = D, kind = o.wall || pick(['render', 'render', 'paint', 'tile', 'tile', 'brick']), tint = jit(o.tint || pick(WALLS[kind]), 0.12).map((v) => v * 0.6), wall = M.wall[kind];
    const trim = kind === 'brick' ? jit('#a8a294', 0.1) : tint.map((v) => v * 0.82 + 0.02);
    const st = { tint, trim, hood: r() < 0.6, solidRail: r() < 0.4, sash: jit(pick(['#5a6a5e', '#8c8f88', '#2f5a4a', '#6a3a2a', '#3c4a5a']), 0.15) };
    const G = o.over ?? (blank ? 0 : ground === 'shops' ? 3.72 : 3.6), n = Math.max(1, Math.round((h - G - 0.35) / 3.05)), fh = (h - G - 0.3) / n;
    const wq = (a, b, c, e) => { // stretch of wall: grubby at the foot and under each floor, wet and mossy at the ground
      if (b - a < 0.01 || e - c < 0.01) return; const shade = (y) => { const k = y < 1.2 ? 0.45 + 0.4 * (y / 1.2) : 0.85 + 0.15 * Math.min(1, (y - 1.2) / 4), g = y < 0.6 ? 0.94 : 1; return [tint[0] * k * g, tint[1] * k, tint[2] * k * g]; };
      quad(wall, [a, c, 0], [b, c, 0], [b, e, 0], [a, e, 0], tint, { cols: [shade(c), shade(c), shade(e), shade(e)], metres: true });
    };
    if (blank) { // party wall
      if (G) wq(-len / 2, len / 2, G, h); else { wq(-len / 2, len / 2, 0, Math.min(1.2, h)); wq(-len / 2, len / 2, 1.2, h); } if (D > 0) for (let k = 0; k < len / 1.5; k++) streak((r() - 0.5) * len * 0.9, h - 0.02, between(0.6, 1.6), between(1.5, 5)); parapet(len, h, st); return;
    }
    // storeys: each bay column keeps its type from floor to floor, the way flats are stacked
    const bays = Math.max(1, Math.round((len - 0.3) / between(2.7, 3.5))), bw = len / bays, types = [], real = [];
    for (let i = 0; i < bays; i++) types.push(pick(D > 0 ? ['wide', 'pair', 'balcony', 'balcony', 'enclosed', 'enclosed', 'pair'] : ['wide', 'pair']));
    if (o.types) for (let i = 0; i < bays; i++) types[i] = o.types[i % o.types.length];
    const band = signs && ground === 'shops' && full > 0 && len > 7 && !o.calm && signs.hash(3, 17) < 0.66 ? Math.floor(signs.hash(5, 17) * Math.min(3, n)) : -1, bands = signs && signs.hash(7, 17) < 0.35 ? 2 : 1; // the glazed storeys
    for (let k = 0; k < n; k++) {
      D = full > 1 && k > 3 ? 1 : full; if (full > 0 && k > (full > 1 ? 5 : 4)) D = 0; // the rain and the dark eat the upper floors
      const y0 = G + k * fh, y1 = y0 + fh, storey = () => {
      for (let i = 0; i < bays; i++) {
        const a = -len / 2 + i * bw, b = a + bw, u = (a + b) / 2, holes = [], q = r();
        const edge = o.side && (i === 0 || i === bays - 1), near = edge ? 0.16 : 9; // side fronts: no deep rooms at the corner, the main front has one there
        const lit = () => { const v = r(); return edge ? 'dark' : v < 0.32 ? 'warm' : v < 0.54 ? 'cool' : v < 0.6 ? 'tv' : v < 0.64 ? 'altar' : v < 0.82 ? 'dim' : 'dark'; };
        let T = types[i]; if (q < 0.18) T = 'wide'; if (y1 > h - 0.4 && T !== 'pair') T = 'wide'; if ((D < 1 || o.calm) && T !== 'pair') T = 'wide'; (real[k] ??= [])[i] = T;
        const slit = WALKING && fh < 2.1, c = slit ? y0 + fh * 0.56 : y0 + 0.95 + (Math.min(1.45, fh - 1.4)) / 2, hh = slit ? 0.68 : Math.min(1.45, fh - 1.4); // slit: the low lofts over the shops had windows a hand high
        if (T === 'wide') holes.push([u, c, Math.min(bw - 0.9, between(1.5, 2.1)), hh]); else if (T === 'pair') holes.push([u - bw * 0.23, c, 0.92, hh], [u + bw * 0.23, c, 0.92, hh]);
        else if (T === 'balcony') holes.push([u, y0 + 1.16, bw - 1.0, 2.2]);
        const winO = { frame: st.sash, wall, tint, near, busy: o.busy };
        if (T === 'enclosed') { wq(a, b, y0, y1); enclosed(u, y0 + 0.05, bw - 0.55, fh, st, lit()); }
        else {
          let x0 = a; for (const [hu, hy, hw, hz] of holes) { wq(x0, hu - hw / 2, y0, y1); wq(hu - hw / 2, hu + hw / 2, y0, hy - hz / 2); wq(hu - hw / 2, hu + hw / 2, hy + hz / 2, y1); x0 = hu + hw / 2; } wq(x0, b, y0, y1);
          const share = lit(); for (const [hu, hy, hw, hz] of holes) { windowIn(hu, hy, hw, hz, { ...winO, kind: r() < 0.6 ? share : lit() }); if (T !== 'balcony' && D > 0 && !o.calm) dressWindow(hu, hy, hw, hz, st, k); }
          if (T === 'balcony') balcony(u, y0 + 0.05, bw - 0.5, st);
          if (WALKING && D > 0) aside(u, y0 + 1.7, () => weathered(a, b, y0, y1, st, wall, holes));
        }
      } };
      if (band >= 0 && k >= band && k < band + bands && fh > 2.4) { W.ghost(storey); real[k] = []; aside(0, y0 + 1.1, () => glazedFloor(len, y0, y1, st, wq)); } else storey(); // the flats still draw their chances
      box(M.stone, 0, y0 + 0.02, 0.03, len, 0.14, 0.09, trim, { ch: D > 1 ? 0.02 : 0 }); // slab edge at each floor
      if (D > 0) for (let q = 0; q < len / 2.2; q++) streak((r() - 0.5) * len * 0.95, y0 - 0.04, between(0.4, 1.2), between(0.5, 1.6));
    }
    D = full; wq(-len / 2, len / 2, G + n * fh, h);
    const wing = WALKING ? o.wing : null; // [u0, u1]: a stretch of a plain front that has shops, where no other frontage stands
    if (D > 0) for (let i = 1; i < bays; i++) if (r() < 0.6) { const u = -len / 2 + i * bw; services(u, h, st, fh, ground === 'shops' || o.over || (wing && u > wing[0] - 0.3 && u < wing[1] + 0.3) ? G + 0.15 : 0.2); }
    if (D > 1) cables(len - 0.4, G - 0.12, 4, 0.16);
    if (WALKING && D > 0) aside(0, 7, () => { D = 1; // on foot: a drain in every gap, wires stapled from floor to floor and slung from house to house
      for (let i = 0; i <= bays; i++) { const u = Math.max(-len / 2 + 0.14, Math.min(len / 2 - 0.14, -len / 2 + i * bw + (i && i < bays ? between(-0.12, 0.12) : 0))), rad = between(0.036, 0.055), c = jit(pick(['#6a4a34', '#7c7a70', '#4c5a50', '#8a8676']), 0.2), top = G + n * fh, stop = r() < 0.7 ? top : G + fh * Math.max(1, Math.floor(r() * n)); pipe(u, G + 0.1, stop, rad, 0.1, c, fh); streak(u, stop - 0.2, 0.5, between(1.5, 4)); if (stop < top) tube(M.metal, [[u, stop, 0.1], [u + 0.04, stop + 0.1, 0.08], [u + 0.3, stop + 0.16, 0.05]], rad, 5, c); for (let k = 0; k < Math.min(3, n); k++) if (r() < 0.4) { const s = r() < 0.5 ? -1 : 1, v = G + k * fh + between(0.4, 0.9); tube(M.metal, [[u + s * between(0.35, 0.6), v + 0.22, 0.03], [u + s * 0.12, v + 0.12, 0.08], [u, v, 0.1]], rad * 0.7, 4, c); } }
      for (let k = 0; k < Math.min(3, n); k++) cables(len - 0.3, G + (k + 1) * fh - 0.16, 1, 0.2);
      if (full > 1) for (let k = 0; k < 2; k++) { const a = -len / 2 + len * r() * 0.3, b = len / 2 - len * r() * 0.3, v = G + between(0.3, 1.2) + k * fh, m = 9, e = between(0.95, 1.15); tube(M.prop, Array.from({ length: m + 1 }, (_, i) => { const t = i / m; return [a + (b - a) * t, v - Math.sin(Math.PI * t) * between(0.28, 0.32) * (1 + k), t === 0 || t === 1 ? 0.03 : e]; }), 0.008, 3, C('#0f1011')); }
      D = full;
    });
    parapet(len, h, st);
    // ground floor
    if (ground === 'shops') groundShops(len, G, st, o, wq); else if (ground === 'service') groundService(len, G, st, wq, wall);
    else if (wing) { // the rest stays wall; the shops are set out as on any front, about their own middle
      const [a, b] = wing, m = (a + b) / 2, was = site; for (const [p, q] of [[-len / 2, a], [b, len / 2]]) { wq(p, q, 0, 1.2); wq(p, q, 1.2, G); }
      W.frame(site = { x: x + m * nz, z: z - m * nx, nx, nz }); groundShops(b - a, G, st, o, wq); W.frame(site = was);
    } else if (ground !== 'none') { wq(-len / 2, len / 2, 0, 1.2); wq(-len / 2, len / 2, 1.2, G);
      if (WALKING && full > 0) aside(0, 5, () => { // a wall that has been mended, painted over and rained on
        for (let k = 0; k < len * 0.9; k++) { const u = (r() - 0.5) * (len - 1.6), q = pick([0.6, 0.72, 1.3, 1.5]); patch(wall, u, between(0.5, G - 0.4), 0.003 + (k % 5) * 0.0004, between(0.3, 0.8), between(0.15, 0.5), tint.map((v) => v * q)); }
        for (let k = 0; k < len * 0.16; k++) patch(M.wall.render, (r() - 0.5) * (len - 2), between(0.7, G - 0.6), 0.0065, between(0.25, 0.6), between(0.2, 0.5), C('#8a8474').map((v) => v * 0.5));
        for (let k = 0; k < len * 1.1; k++) streak((r() - 0.5) * (len - 0.6), between(G - 0.9, G + 0.3), between(0.3, 1.1), between(1.2, 3.2)); });
    }
    // projecting signs over the pavement
    if (blade !== false && D > 0) { const N = blade === null ? 0 : blade.length; for (let k = 0; k < N; k++) { const [u, y, i, w, hh] = blade[k]; projecting(u, y, i, w, hh); } }
    if (signs && blade !== false && !o.calm && full > 0 && ground === 'shops' && h > 9.5 && len > 7) for (let k = 0; k < Math.max(1, Math.round(len / 16)); k++) { // tall ones between two bays, most of them red, never beside another hanging sign
      const N = Math.max(1, Math.round(len / 16)), i = Math.max(1, Math.min(bays - 1, Math.round(bays * ((k + 0.3 + 0.4 * signs.hash(k, 11)) / N)))), u = bays > 1 ? -len / 2 + i * bw : len * 0.3, H = Math.min(h - G - 1, 4.6), wx = x + u * nz, wz = z - u * nx;
      if ((blade || []).some((b) => Math.abs(b[0] - u) < 2.2) || HOUSE_SIGNS.some(([a, b]) => Math.hypot(a - wx, b - wz) < 6)) continue; const i2 = [12, 10, 13, 14, 9, 5][tall++ % 6], pale = i2 < 12, hh = pale ? H * 0.8 : H; projecting(u, G + 0.5 + hh / 2, i2, pale ? 0.95 : 1.05, hh, 0.35);
      const B = signs.bigAt(wx, wz, nx); if (B) for (let q = 0; q < n && G + q * fh < Math.min(h, 12); q++) for (const s of [-1, 1]) { const T = real[q]?.[i + (s > 0 ? 0 : -1)], v = G + q * fh; if (q && (T === 'balcony' || T === 'enclosed')) signs.under(u, s, v - 0.11, bw, B); if (T === 'enclosed') signs.flank(u + s * 0.235, v - 0.1, v + fh - 0.35, B); } // on the undersides of the balconies to either side, and on the cheeks of the closed-in ones
    }
    if (D > 1 && r() < 0.35 && n > 1) scaffold(-len / 2 + bw * Math.floor(r() * bays), bw, G + 0.1, Math.min(h, G + 2 * fh));
  }
  function scaffold(u0, w, y0, y1) { const c = C('#a88c50'); for (let k = 0; k < 4; k++) { const x = u0 + (w * k) / 3; tube(M.prop, [[x, y0, 1.25], [x + 0.03, y1 + 0.5, 1.22]], 0.028, 5, c); tube(M.prop, [[x, y0 + 0.2, 0], [x, y0 + 0.1, 1.3]], 0.022, 5, c); } for (let y = y0 + 0.4; y < y1 + 0.4; y += 0.95) tube(M.prop, [[u0 - 0.3, y, 1.28], [u0 + w + 0.3, y + 0.04, 1.27]], 0.026, 5, c); tube(M.prop, [[u0, y0 + 0.2, 1.31], [u0 + w, y1, 1.31]], 0.024, 5, c); }
  function parapet(len, h, st) {
    box(M.stone, 0, h + 0.42, -0.1, len, 0.84, 0.18, st.tint.map((v) => v * 0.8), { back: true }); box(M.stone, 0, h + 0.88, -0.08, len + 0.04, 0.1, 0.3, st.trim, { ch: D > 1 ? 0.025 : 0, back: true }); box(M.stone, 0, h + 0.02, 0.06, len, 0.16, 0.18, st.trim, { ch: D > 1 ? 0.03 : 0 });
    if (D > 0) for (let k = 0; k < len / 3; k++) streak((r() - 0.5) * len * 0.9, h + 0.8, between(0.5, 1.4), 0.9);
  }
  // On foot one stands beside the pillars between the shops: glazed tiles laid in bond with some gone, a stone foot, distemper
  // come off the brick in places, bills, a number plate. Its own chances, so the rest of the front stays the same.
  const aside = (u, y, fn) => { const was = r, f = W.getFrame(); r = rngOf((seed ^ Math.round((f.x + u * 1.31) * 97) * 7919 ^ Math.round((f.z + y * 3.7 - u * 0.77) * 89) * 104729) >>> 0); fn(); r = was; };
  function patch(mat, u, y, d, a, b, col, n = D > 1 ? 30 : 16) { // a ragged patch of another surface: bays and tongues, then nibbled along the edge, no straight sides
    const o = r() * 6.28, o2 = r() * 6.28, P = Array.from({ length: n + 1 }, (_, i) => { const t = (i % n) / n * 6.2832; return [t, 0.74 + 0.13 * Math.sin(2 * t + o) + 0.08 * Math.sin(5 * t + o2) + 0.1 * (r() - 0.5)]; }); P[n] = P[0];
    const at = ([t, k]) => [u + Math.cos(t) * a * k, y + Math.sin(t) * b * k, d]; for (let i = 0; i < n; i += 2) quad(mat, [u, y, d], at(P[i]), at(P[i + 1]), at(P[i + 2]), col, { metres: true });
  }
  const PAINTED = ['#2c463a', '#4a2722', '#36424c', '#54452f', '#3f4a34'].map((h) => C(h, 0.8));
  // painted woodwork instead of a bare board: a post with foot, cap and sunk fields; the boarding under a shop window
  function woodPost(u, y0, y1, w, d, t, col) {
    const f = d + t / 2, dk = col.map((v) => v * 0.55), lt = col.map((v) => v * 1.25); box(M.prop, u, (y0 + y1) / 2, d, w, y1 - y0, t, dk, { ch: 0.012, back: true });
    box(M.prop, u, y0 + 0.13, d + 0.012, w + 0.03, 0.26, t, col, { ch: 0.012, back: true }); box(M.prop, u, y1 - 0.06, d + 0.014, w + 0.05, 0.1, t, col, { ch: 0.02, back: true }); box(M.prop, u, y1 - 0.15, d + 0.006, w + 0.02, 0.025, t, lt, { ch: 0.006, back: true });
    const a = y0 + 0.3, b = y1 - 0.2, m = a + (b - a) * 0.36; for (const [p, q] of [[a, m - 0.03], [m + 0.03, b]]) { for (const s of [-1, 1]) box(M.prop, u + s * (w / 2 - 0.018), (p + q) / 2, f, 0.034, q - p, 0.016, col, { ch: 0.005 }); box(M.prop, u, p + 0.017, f, w, 0.034, 0.016, col, { ch: 0.005 }); box(M.prop, u, q - 0.017, f, w, 0.034, 0.016, col, { ch: 0.005 }); }
  }
  function woodBoarding(a, b, y0, y1, d, t, col) {
    const f = d + t / 2, w = b - a, n = Math.max(1, Math.round(w / 0.62)), dk = col.map((v) => v * 0.6); box(M.prop, (a + b) / 2, (y0 + y1) / 2, d, w, y1 - y0, t, dk, { ch: 0.01, back: true });
    box(M.prop, (a + b) / 2, y0 + 0.055, f + 0.006, w, 0.11, 0.03, dk, { ch: 0.008 }); box(M.prop, (a + b) / 2, y1 - 0.03, f, w, 0.05, 0.02, col, { ch: 0.006 }); for (let k = 0; k <= n; k++) box(M.prop, Math.min(b - 0.03, Math.max(a + 0.03, a + w * k / n)), (y0 + y1) / 2 + 0.04, f, 0.06, y1 - y0 - 0.1, 0.02, col, { ch: 0.006 });
    for (let k = 0; k < n; k++) box(M.prop, a + w * (k + 0.5) / n, (y0 + y1) / 2 + 0.04, f - 0.002, w / n - 0.14, y1 - y0 - 0.24, 0.018, col.map((v) => v * 0.85), { ch: 0.009 });
  }
  let bills = 0;
  function tilePillar(u, w, st) {
    aside(u, 1.2, () => {
      const col = pick([[0.03, 0.15, 0.1], [0.2, 0.04, 0.026], [0.04, 0.1, 0.17], [0.3, 0.25, 0.15], [0.2, 0.24, 0.19], [0.1, 0.05, 0.03]]), y0 = 0.42, y1 = 1.5, f = 0.176, hw = w / 2 + 0.006, rows = D > 1 ? 16 : 14, th = (y1 - y0) / rows, n = Math.max(2, Math.round(w / 0.125)), g = 0.0034; // small glazed tiles, each with the light on its upper edge
      const bed = [0.115, 0.105, 0.086], grime = (k) => (0.42 + 0.58 * Math.min(1, k * 2.6)) * (1 - 0.4 * Math.max(0, (k - 0.78) / 0.22)); // splashed at the foot, soot under the cap
      quad(M.prop, [u - hw, y0, 0.1695], [u + hw, y0, 0.1695], [u + hw, y1, 0.1695], [u - hw, y1, 0.1695], bed, { cols: [bed.map((v) => v * 0.4), bed.map((v) => v * 0.4), bed, bed] }); for (const s of [-1, 1]) { const x = u + s * (hw - 0.004), P = [[x, y0, s > 0 ? 0.1695 : 0], [x, y0, s > 0 ? 0 : 0.1695], [x, y1, s > 0 ? 0 : 0.1695], [x, y1, s > 0 ? 0.1695 : 0]]; quad(M.prop, ...P, bed.map((v) => v * 0.7)); } // the bed of mortar, seen in the joints and where tiles have gone
      const tile = (P, k) => { if (r() < 0.045) return; const q = r(), v = (0.84 + 0.26 * r()) * grime(k) * (q < 0.05 ? 1.35 : 1), c = col.map((e, i) => e * v * (1 + (q - 0.5) * 0.14 * (i - 1))), h = c.map((e) => e * 1.6 + 0.016), l = c.map((e) => e * 0.74), m = c.map((e) => e * 1.2 + 0.006); quad(M.wet, ...P, c, { cols: [l, c, h, m] });
        if (r() < 0.13) { const z = Math.floor(r() * 4), A = P[z], B = P[(z + 1) % 4], E = P[(z + 3) % 4], t0 = 0.12 + 0.3 * r(), t1 = 0.3 + 0.5 * r(), o = [P[1][0] - P[0][0] ? 0 : Math.sign(A[0] - u) * 0.0012, 0, P[1][0] - P[0][0] ? 0.0012 : 0], at = (a, b, t) => a.map((e, i) => e + (b[i] - e) * t + o[i]), body = [0.3, 0.25, 0.17].map((e) => e * (0.4 + 0.6 * k)); quad(M.prop, at(A, A, 0), at(A, B, t0), at(at(A, B, t0 * 0.7).map((e, i) => e - o[i]), at(A, E, t1).map((e, i) => e - o[i]), 0.55), at(A, E, t1), body); } }; // a corner knocked off, the clay showing
      for (let j = 0; j < rows; j++) { const a = y0 + j * th + g, b = y0 + (j + 1) * th - g, o = j % 2 ? 0.5 : 0, k = (j + 0.5) / rows;
        for (let i = 0; i < n + (o ? 1 : 0); i++) { const x0 = Math.max(-hw, -hw + (i - o) * 2 * hw / n) + g, x1 = Math.min(hw, -hw + (i + 1 - o) * 2 * hw / n) - g; tile([[u + x0, a, f], [u + x1, a, f], [u + x1, b, f], [u + x0, b, f]], k); }
        for (const s of [-1, 1]) { const x = u + s * (hw + 0.001), d0 = 0.005, d1 = f - 0.004; tile(s > 0 ? [[x, a, d1], [x, a, d0], [x, b, d0], [x, b, d1]] : [[x, a, d0], [x, a, d1], [x, b, d1], [x, b, d0]], k); } }
      const run = (x, wd, top, l, z, c, up) => { const q = Math.floor(r() * 4) / 4, U = [[q, 0], [q + 0.25, 0], [q + 0.25, 1], [q, 1]]; quad(M.stain, [x - wd / 2, top - l, z], [x + wd / 2, top - l, z], [x + wd / 2, top, z], [x - wd / 2, top, z], c, { uv: up ? [U[3], U[2], U[1], U[0]] : U }); }; // dirt: down from the cap, up from the pavement
      run(u, w * 0.98, y1, between(0.3, 0.7), f + 0.0022, C('#3a3427')); run(u, w * 0.98, y0 + 0.42, 0.42, f + 0.0024, C(pick(['#141710', '#1c1710'])), true);
      const stone = st.trim.map((v) => v * 0.8); box(M.stone, u, 0.28, 0.09, w + 0.05, 0.3, 0.22, stone, { ch: 0.02 }); box(M.stone, u, 1.525, 0.085, w + 0.04, 0.06, 0.22, stone, { ch: 0.015 });
      // plaster above: a grubby face, brick where it has fallen off
      const t = st.tint, F1 = 0.132, X = w / 2 - 0.012, dn = t.map((v) => v * 0.62), up = t.map((v) => v * 0.95), ph = t.map((v) => v * 0.7);
      quad(M.wall.render, [u - X, 1.56, F1], [u + X, 1.56, F1], [u + X, 2.2, F1], [u - X, 2.2, F1], t, { metres: true, cols: [dn, ph, up, t] }); quad(M.wall.render, [u - X, 2.2, F1], [u + X, 2.2, F1], [u + X, 2.79, F1], [u - X, 2.79, F1], t, { metres: true, cols: [t, up, dn, ph] });
      const brick = C('#8a5a48').map((v) => v * 1.05), k = D > 1 ? 1 + Math.floor(r() * 2.4) : 0; for (let i = 0; i < k; i++) { const pu = u + (r() - 0.5) * w * 0.5, py = between(1.7, 2.6), a = Math.min(w * 0.36, between(0.07, 0.16)), b = between(0.08, 0.24); patch(M.wall.render, pu, py, F1 + 0.002, Math.min(a * 1.2, w / 2 - Math.abs(pu - u)), b * 1.15, t.map((v) => v * 1.25)); patch(M.wall.brick, pu, py, F1 + 0.004, Math.min(a, w / 2 - 0.02 - Math.abs(pu - u)), b, brick); }
      run(u, w * 0.96, 2.76, between(0.5, 1.1), F1 + 0.0062, C('#1b1710')); run(u, w * 0.96, 1.86, 0.3, F1 + 0.0064, C('#1b1710'), true);
      const kind = r(), one = (v) => [v, v * 0.95, v * 0.84], tilt = () => (r() - 0.5) * 0.12, bill = (x, y, z, a, i, q) => { if (i < 12) { poster(x, y, z, a, q, i); return; } const h = a * 1.25, c = Math.cos(q), s = Math.sin(q), P = (e, v) => [x + e * c - v * s, y + e * s + v * c, z], t = between(0.75, 1), lo = one(t * 0.7); quad(M.print, P(-a / 2, -h / 2), P(a / 2, -h / 2), P(a / 2, h / 2), P(-a / 2, h / 2), one(t), { uv: Q.g('bill', i - 12), cols: [lo, lo, one(t), one(t)] }); };
      if (kind > 0.5) { // half of them bare; on the others one to three bills, sixteen kinds
        const m = 1 + Math.floor(r() * 2.6), first = (bills += 7) % 16, a = Math.min(w * 0.74, between(0.2, 0.29)); bill(u + (r() - 0.5) * (w - a) * 0.7, between(1.84, 2.1), F1 + 0.008, a, first, tilt());
        if (m > 1) bill(u + (r() - 0.5) * 0.08, between(2.36, 2.5), F1 + 0.0072, Math.min(w * 0.6, between(0.16, 0.22)), (first + 5) % 16, tilt()); if (m > 2) bill(u + (r() - 0.5) * 0.06, between(1.05, 1.22), f + 0.004, Math.min(w * 0.66, between(0.17, 0.22)), (first + 10) % 16, tilt());
      } else if (kind > 0.42) { const v = between(1.8, 1.95), a = w * 0.42; quad(M.print, [u - a, v - a, F1 + 0.008], [u + a, v - a, F1 + 0.008], [u + a, v + a, F1 + 0.008], [u - a, v + a, F1 + 0.008], one(0.8), { uv: Q.g('torn') }); } // years of them, torn down
      const x = u + (r() < 0.5 ? -1 : 1) * w * 0.4, box2 = r();
      if (box2 < 0.16) { const y = between(2.3, 2.5), z = F1 + 0.05, X = u - (x - u) * 0.3; box(M.metal, X, y, z, 0.19, 0.21, 0.1, C('#5a5e58'), { ch: 0.01 }); quad(M.print, [X - 0.082, y - 0.085, z + 0.052], [X + 0.082, y - 0.085, z + 0.052], [X + 0.082, y + 0.085, z + 0.052], [X - 0.082, y + 0.085, z + 0.052], one(1), { uv: Q.g('meter') }); tube(M.prop, [[X, y + 0.1, z], [X + 0.015, y + 0.22, F1 + 0.02], [X, 2.8, F1 + 0.015]], 0.012, 5, C('#1a1a18')); }
      else if (box2 < 0.42) { tube(M.metal, [[x, 1.56, F1 + 0.014], [x, 2.78, F1 + 0.014]], 0.011, 5, [0.05, 0.05, 0.045]); for (const y of [1.75, 2.2, 2.65]) box(M.metal, x, y, F1 + 0.012, 0.045, 0.016, 0.03, [0.09, 0.09, 0.08]); if (r() < 0.4) box(M.metal, x, 1.6, F1 + 0.02, 0.075, 0.1, 0.045, [0.08, 0.09, 0.085], { ch: 0.006 }); }
      if (r() < 0.22) { const q = u + (x < u ? 1 : -1) * w * 0.3; box(M.metal, q, 1.66, F1 + 0.01, 0.045, 0.09, 0.02, C('#b0a88c'), { ch: 0.005 }); lathe(M.prop, q, 1.66, F1 + 0.022, [[0.011, -0.011], [0.011, 0.011], [0.001, 0.012]], 8, C('#8a1c14')); tube(M.prop, [[q, 1.7, F1 + 0.006], [q - 0.01, 2.7, F1 + 0.006]], 0.0035, 3, C('#a8a088')); } // a bell push
    });
  }
  const keepers = []; // for locals.js: nobody, since facade-people.js puts a keeper in the shops
  // The far windows (no room behind them): on foot the flat pane gets sashes, curtains or a blind, light that falls off from the lamp, now and then somebody.
  function farWindow(u, y, w, h, kind, fr) {
    const L = u - w / 2, R = u + w / 2, B = y - h / 2, T = y + h / 2, z = 0.012, on = { warm: [0.3, 0.16, 0.06], cool: [0.23, 0.33, 0.33], tv: [0.03, 0.05, 0.12], altar: [0.09, 0.012, 0.006], dim: [0.06, 0.036, 0.016] }[kind = r() < 0.43 ? (r() < 0.13 ? 'warm' : 'cool') : r() < 0.06 ? 'altar' : 'dark'], q = (a, b, c, e, d, cols) => quad(M.room, [a, c, d], [b, c, d], [b, e, d], [a, e, d], null, { cols });
    const g = (c, ...k) => k.map((v) => c.map((x) => x * v));
    if (!on) q(L, R, B, T, z, g([0.012, 0.019, 0.024], 1.4, 1.0, 2.6, 1.8));
    else {
      const m = L + w * between(0.3, 0.7); // the lamp hangs at m, near the top
      q(L, m, B, T, z, g(on, 0.16, 0.4, 1.5, 0.55)); q(m, R, B, T, z, g(on, 0.4, 0.16, 0.55, 1.5));
      if (kind === 'cool') q(L + w * 0.2, R - w * 0.2, T - h * 0.17, T - h * 0.12, z + 0.002, g([0.8, 1.05, 1.02], 1, 1, 1, 1));
      const how = r(), c = jit(pick(kind === 'cool' ? PALE : CLOTHS), 0.2).map((v, i) => (v * 0.7 + 0.1) * on[i] * 2.2);
      if (how < 0.5) { const a = w * between(0.14, 0.34), b = w * between(0.1, 0.3); q(L, L + a, B, T, z + 0.004, g(c, 0.3, 0.7, 1.1, 0.5)); q(R - b, R, B, T, z + 0.004, g(c, 0.7, 0.3, 0.5, 1)); }
      else if (how < 0.72) q(L, R, T - h * between(0.3, 0.7), T, z + 0.004, g(c, 0.55, 0.7, 1.1, 0.8));
      else if (how < 0.86) { const x = L + w * between(0.25, 0.75), s = h * 0.2, dk = on.map((v) => v * 0.1); q(x - s * 0.8, x + s * 0.8, B, B + h * 0.36, z + 0.003, g(dk, 1, 1, 1, 1)); q(x - s * 0.36, x + s * 0.36, B + h * 0.36, B + h * 0.62, z + 0.003, g(dk, 1, 1, 1, 1)); }
      else q(L + w * 0.08, L + w * 0.4, B, B + h * 0.7, z + 0.003, g(on, 0.12, 0.12, 0.2, 0.2));
    }
    const dk = fr.map((v) => v * 0.5), bar = (a, b, c, e) => quad(M.metal, [a, c, z + 0.012], [b, c, z + 0.012], [b, e, z + 0.012], [a, e, z + 0.012], dk), n = w > 1.3 ? 3 : 2, tr = T - h * 0.27;
    for (let k = 0; k <= n; k++) { const x = L + w * k / n; bar(x - 0.022, x + 0.022, B, T); } for (const v of [B + 0.02, tr, T - 0.02]) bar(L, R, v - 0.022, v + 0.022);
  }
  // Shops lit by a tube, on foot: not one pale box, but a painted dado, a counter of wood with its things, a clock and a calendar, fuller side walls.
  function shopExtras(u0, u1, F, H, dep, trade, sh, d1) {
    const w = u1 - u0, pal = trade === 'pharmacy' ? [0.05, 0.13, 0.1] : [0.04, 0.085, 0.09], n = D > 1 ? 4 : 2;
    for (const s of [-1, 1]) { const x = s < 0 ? u0 + 0.008 : u1 - 0.008, a = [x, F, d1], b = [x, F, 0], c = [x, F + 0.95, 0], e = [x, F + 0.95, d1]; quad(M.room, ...(s < 0 ? [a, b, c, e] : [b, a, e, c]), pal, { sh, div: [n, 2] }); box(M.room, x, F + 0.98, d1 / 2, 0.03, 0.05, dep, pal.map((v) => v * 0.5), { sh }); }
    quad(M.room, [u0, F, d1 + 0.008], [u1, F, d1 + 0.008], [u1, F + 0.95, d1 + 0.008], [u0, F + 0.95, d1 + 0.008], pal, { sh, div: [n, 2] });
    { const x = u1 - 0.02, y = 2.42, d = d1 * 0.78, R = 0.15, N = 12, P = (k, q) => [x - 0.03 * q, y + Math.cos(k / N * 6.2832) * R * q, d - Math.sin(k / N * 6.2832) * R * q]; // clock on the side wall, over the shelves
      for (const [q, c] of [[1.12, [0.09, 0.045, 0.02]], [0.98, [0.62, 0.58, 0.46]]]) for (let k = 0; k < N; k += 2) quad(M.room, [x - 0.02 - 0.03 * (q < 1), y, d], ...[0, 1, 2].map((i) => { const p = P(k + i, q); return [x - 0.02 - 0.03 * (q < 1), p[1], p[2]]; }), c, { sh });
      for (const [l, a] of [[0.075, 1.9], [0.115, 0.5]]) { const z = x - 0.056, s = Math.sin(a), c = Math.cos(a), t = 0.007; quad(M.room, [z, y - s * t, d - c * t], [z, y + s * t, d + c * t], [z, y + c * l + s * t, d - s * l + c * t], [z, y + c * l - s * t, d - s * l - c * t], [0.02, 0.02, 0.02], { sh }); } }
    { const x = u0 + 0.02, y = 2.36, d = d1 * 0.32, a = 0.15, uv = uvOf(RECT.poster(Math.floor(r() * 12))); quad(M.paint, [x, y - 0.21, d - a], [x, y - 0.21, d + a], [x, y + 0.21, d + a], [x, y + 0.21, d - a], C('#fff'), { uv }); quad(M.room, [x, y - 0.4, d - a * 0.8], [x, y - 0.4, d + a * 0.8], [x, y - 0.22, d + a * 0.8], [x, y - 0.22, d - a * 0.8], [0.6, 0.56, 0.44], { sh }); } // calendar
  }
  function groundShops(len, G, st, o, wq) {
    const e = 0.42, [cl, cr] = o.corner || [0, 0], span = len - 2 * e - cl - cr, top = 2.78, stair = span > 6 ? 1.15 : 0, N = Math.max(1, Math.round((span - stair) / 3.1)), w = (span - stair) / N, at = Math.floor(r() * (N + 1));
    wq(-len / 2, len / 2, top, G); const pillar = (u, pw) => { const tl = jit(pick(['#5a7a6c', '#8a4a38', '#a8a48c', '#46606e']), 0.12); box(M.stone, u, 0.85, 0.06, pw, 1.4, 0.18, tl, { ch: 0.02 }); box(M.wall.tile, u, 0.85, 0.16, pw - 0.03, 1.4, 0.01, tl, { metres: true, only: 'f' }); box(M.stone, u, 2.17, 0.05, pw - 0.02, 1.25, 0.15, st.tint, { ch: 0.015 }); streak(u, 2.7, pw, 1.6); };
    pillar(-len / 2 + e / 2, e); pillar(len / 2 - e / 2, e); if (WALKING && D > 0) for (const s of [-1, 1]) { pierDress(s * (len / 2 - e / 2), e, false, true); tilePillar(s * (len / 2 - e / 2), e, st); }
    // blind stretch beside a corner shop of the main front: bills, meters, a bin
    for (const [a, b] of [[-len / 2 + e, -len / 2 + e + cl], [len / 2 - e - cr, len / 2 - e]]) if (b > a) { wq(a, b, 0, 1.2); wq(a, b, 1.2, top); for (let k = 0; k < 7; k++) poster(between(a + 0.3, b - 0.3), between(1.1, 2.2), 0.012 + k * 0.002, between(0.25, 0.42), (r() - 0.5) * 0.1); streak((a + b) / 2, 2.7, b - a, 1.8); }
    if (span < 1.6) return;
    let u = -len / 2 + e + cl; const order = shuffled(BOARDS.map((_, i) => i), r);
    for (let i = 0; i <= N; i++) {
      if (stair && i === at) { stairDoor(u + 0.1, u + stair - 0.1, 2.6, st); for (const x of [u + 0.05, u + stair - 0.05]) if (signs && D > 0) woodPost(x, 0.15, top, 0.1, 0.04, 0.14, PAINTED[Math.floor(signs.hash(u, 5) * PAINTED.length) % PAINTED.length]); else box(M.stone, x, top / 2, 0.04, 0.1, top, 0.14, st.trim, { ch: 0.012 }); u += stair; }
      if (i === N) break;
      const p = 0.16, a = u + (i ? p : 0), b = u + w - (i < N - 1 ? p : 0), c = (a + b) / 2, bj = o.shut || r() < 0.13 ? -1 : order[i % 12], near = 9;
      const nook = WALKING && D > 0 && NOOKS.find((n) => Math.abs(n.z - site.z) < 0.1 && n.nz === site.nz && (n.x - site.x) * site.nz > a - 0.3 && (n.x - site.x) * site.nz < b + 0.3);
      let bi = bj, [a1, b1] = [a, b];
      if (nook) { // a narrow place beside a narrower shop; the shop as it was is still worked through, so all the others stay as they are
        const was = [panels.length, shining.length]; unseen = true; W.ghost(() => shop(a, b, top, bj, st, near)); unseen = false; panels.length = was[0]; shining.length = was[1];
        const nw = 1.24, left = (n => n - a < b - n)((nook.x - site.x) * site.nz), post = 0.14; if (left) a1 = a + nw + post; else b1 = b - nw - post; const n0 = left ? a : b - nw, m = left ? a + nw + post / 2 : b - nw - post / 2;
        if (bj >= 0 && /barber|food/.test(BOARDS[bj][4])) bi = order.find((k, q) => q > i && !/barber|food/.test(BOARDS[k][4])) ?? 0; // too narrow for chairs and tables
        aside(c, 3, () => { shop(a1, b1, top, bi, st, near); woodPost(m, 0.16, top, post + 0.02, 0.04, 0.17, PAINTED[Math.floor(signs.hash(m, 5) * PAINTED.length) % PAINTED.length]); makeNook(n0, n0 + nw, nook.kind, st, W.getFrame()); });
      } else shop(a, b, top, bi, st, near);
      if (i) pillar(u, p * 2); if (i && WALKING && D > 0) tilePillar(u, p * 2, st);
      if (D > 1) pierDress(i ? u : u - e / 2, i ? p * 2 : e, bj < 0);
      if (D > 1 && bi < 0) { r() < 0.7 ? Q.bicycle(c + (r() - 0.5) * 0.3, pick(['#1f3a2c', '#5a1c18', '#1c2a44'])) : (Q.clutter(c - 0.7, 0), Q.clutter(c, 1)); }
      const q = bi < 0 ? order[(i + 5) % 12] : bi, lit = r() < 0.55 && bi >= 0;
      if (D < 1) { u += w; continue; }
      if (signs) signs.board(q, (a1 + b1) / 2, 3.2, 0.14, Math.max(1.5, b1 - a1), 0.62, 0.22, signs.hash(c, 7) < (bi < 0 ? 0.3 : 0.8)); else boxSign(RECT.board(q), c, 3.2, 0.14, b - a, 0.62, 0.22, lit ? M.sign : M.paint);
      if (lit) shine(1, c, 3.2, 0.3, b - a, 0.62, C(BOARDS[q][2]).map((v, k) => v * 0.8 + C(BOARDS[q][3])[k] * 0.2));
      if (!lit && D > 1 && !signs) for (const s of [-0.28, 0.28]) { const x = c + (b - a) * s; tube(M.metal, [[x, 3.5, 0.12], [x, 3.72, 0.35], [x, 3.68, 0.62]], 0.012, 4, C('#2a2a28')); lathe(M.metal, x, 3.58, 0.64, [[0.085, 0], [0.05, 0.08], [0.02, 0.11]], 8, C('#23382e')); lathe(M.lamp, x, 3.585, 0.64, [[0.001, -0.015], [0.05, 0]], 8, [1, 0.75, 0.42]); }
      const cover = r(); if (cover < 0.62) { const pal = pick([['#2c5a44', '#a8a288'], ['#6e261c', '#a89c80'], ['#34485e', '#a09c8c'], ['#7a5a28', '#b0a482']]); clothAwning(c, 2.92, b - a + 0.1, between(0.95, 1.3), between(0.3, 0.48), C(pal[0]), C(pal[1])); }
      else if (cover < 0.8) { const col = jit(pick(['#5c6e66', '#7a5240']), 0.2), aw = b - a, m = Math.round(aw / (D > 1 ? 0.045 : 0.12)); sheet(M.cloth, m, 1, (s, t) => [a + aw * s, 2.9 - 0.3 * (1 - t) + Math.sin(s * m * Math.PI * 0.5) * 0.02, 0.05 + 1.15 * (1 - t)], (s, t) => { const f = 0.7 + 0.2 * t + 0.15 * Math.sin(s * 31); return [col[0] * f, col[1] * f, col[2] * f]; }); if (WALKING) { tube(M.metal, [[a, 2.575, 1.17], [b, 2.575, 1.17]], 0.015, 6, C('#565a52')); for (const x of [a + 0.03, b - 0.03]) { tube(M.metal, [[x, 2.88, 0.03], [x, 2.575, 1.17]], 0.012, 5, C('#565a52')); stay(x, 2.3, 2.575, 1.17, C('#565a52')); } } else for (const s of [0.1, 0.5, 0.9]) tube(M.metal, [[a + aw * s, 2.9, 0.03], [a + aw * s, 2.57, 1.18], [a + aw * s, 2.2, 0.03]], 0.014, 4, C('#3a3a36')); }
      u += w;
    }
  }
  function pierDress(u, w, shut, spare = false) { // (on foot tilePillar has its own bills and boxes: here only the things at the foot; spare: not even those) what gathers on a pier between shops: meters, door bells, stencils, torn bills, conduit, and things at its foot
    const P = M.print, one = [1, 1, 1], pic = (x, y, d, a, b, rect, col = one) => quad(P, [x - a / 2, y - b / 2, d], [x + a / 2, y - b / 2, d], [x + a / 2, y + b / 2, d], [x - a / 2, y + b / 2, d], col, { uv: rect });
    const on = () => { const v = r(), f = 0.128; pic(u, between(1.75, 1.95), f, w * 0.9, w * 0.95, Q.g('torn')); if (v < 0.5) pic(u, 2.35, f + 0.001, w * 0.86, w * 0.43, Q.g('stencil')); else { box(M.metal, u, 2.33, 0.17, 0.2, 0.22, 0.1, C('#5a5e58'), { ch: 0.01 }); pic(u, 2.33, 0.222, 0.17, 0.17, Q.g('meter')); tube(M.prop, [[u, 2.44, 0.16], [u + 0.02, 2.62, 0.14], [u, 2.8, 0.13]], 0.012, 5, C('#1a1a18')); }
    { const x = u + w * 0.3; box(M.metal, x, 1.42, 0.17, 0.045, 0.09, 0.02, C('#c8c0a0'), { ch: 0.005 }); lathe(M.prop, x, 1.42, 0.182, [[0.011, -0.011], [0.011, 0.011], [0.001, 0.012]], 8, C('#8a1c14')); tube(M.prop, [[x, 1.46, 0.165], [x + 0.004, 1.6, 0.165], [x - 0.02, 2.7, 0.135]], 0.004, 3, C('#d0c8b0')); } }; // bell push and its wire
    if (WALKING) W.ghost(on); else on();
    if (r() < 0.8) { const foot = () => Q.clutter(u + (r() - 0.5) * 0.06, shut ? pick([0, 1, 7]) : pick([0, 1, 2, 2, 3, 3, 4, 4, 5, 6, 7])); if (spare) W.ghost(foot); else foot(); }
  }
  function groundService(len, G, st, wq, wall) {
    const n = Math.max(1, Math.round(len / 2.7)), w = len / n;
    for (let i = 0; i < n; i++) {
      const a = -len / 2 + i * w, b = a + w, u = (a + b) / 2, k = r(), hw = Math.min(w - 0.7, k < 0.35 ? 1.9 : k < 0.7 ? 1.3 : 0.95), y0 = k < 0.35 || k >= 0.7 ? 0.16 : 1.15, y1 = k < 0.7 && k >= 0.35 ? 2.2 : 2.35;
      wq(a, u - hw / 2, 0, 1.2); wq(a, u - hw / 2, 1.2, G); wq(u + hw / 2, b, 0, 1.2); wq(u + hw / 2, b, 1.2, G); wq(u - hw / 2, u + hw / 2, y1, G); if (y0 > 0.2) { wq(u - hw / 2, u + hw / 2, 0, y0); }
      const dk = st.tint.map((v) => v * 0.6), R = -0.14; for (const [p, q] of [[u - hw / 2, 1], [u + hw / 2, -1]]) cheek(wall, q > 0 ? [p, y0, R] : [p, y0, 0], q > 0 ? [p, y0, 0] : [p, y0, R], q > 0 ? [p, y1, 0] : [p, y1, R], q > 0 ? [p, y1, R] : [p, y1, 0], dk); quad(wall, [u - hw / 2, y1, 0], [u + hw / 2, y1, 0], [u + hw / 2, y1, R], [u - hw / 2, y1, R], dk);
      if (k < 0.35) shutter(u, hw, y0, y1, R, D > 1); else if (k < 0.7) { windowIn(u, (y0 + y1) / 2, hw, y1 - y0, { kind: r() < 0.3 ? 'cool' : r() < 0.4 ? 'dim' : 'dark', frame: st.sash, wall, tint: st.tint, near: 1.2 }); if (D > 0) for (let q = 0; q <= 9; q++) tube(M.metal, [[u - hw / 2 + (hw * q) / 9, y0, 0.03], [u - hw / 2 + (hw * q) / 9, y1, 0.03]], 0.009, 4, C('#3a3a36')); box(M.stone, u, y0 - 0.04, 0.05, hw + 0.2, 0.08, 0.18, st.trim, { ch: 0.015 }); streak(u, y0 - 0.08, hw, 1); }
      else { const c = jit(pick(['#3f5a4a', '#6a3426', '#4a5560']), 0.15); box(M.metal, u, (y0 + y1) / 2, R + 0.03, hw - 0.06, y1 - y0, 0.05, c); for (const v of [0.3, 0.72]) box(M.metal, u, y0 + (y1 - y0) * v, R + 0.065, hw - 0.3, (y1 - y0) * 0.32, 0.025, c.map((q) => q * 0.85), { ch: 0.012 }); box(M.metal, u + hw * 0.34, 1.15, R + 0.1, 0.05, 0.16, 0.06, C('#b8a878'), { ch: 0.01 }); box(M.metal, u, y1 + 0.22, 0.12, 0.16, 0.1, 0.24, C('#2a2a28'), { ch: 0.01 }); box(M.lamp, u, y1 + 0.165, 0.14, 0.12, 0.02, 0.18, [1, 0.72, 0.4]); }
      if (D > 1 && r() < 0.5) poster(a + 0.3, between(1.3, 1.8), 0.012, between(0.26, 0.4), (r() - 0.5) * 0.12);
      if (D > 1 && r() < 0.5) Q.clutter(b - 0.28, pick([0, 1, 1, 2, 5, 7])); if (D > 1 && r() < 0.18) Q.bicycle(a + 0.9, '#1f3a2c'); if (D > 1 && r() < 0) { const x = b - 0.25; box(M.prop, x, 0.36, 0.22, 0.4, 0.42, 0.34, jit(pick(['#8a6a42', '#3a6a5a', '#6a6e70']), 0.2), { ch: 0.012, back: true }); if (r() < 0.6) box(M.prop, x - 0.03, 0.74, 0.2, 0.34, 0.32, 0.3, jit('#a08660', 0.2), { ry: 0.2, back: true }); }
    }
    box(M.stone, 0, 0.32, 0.03, len, 0.5, 0.08, st.trim.map((v) => v * 0.6), { ch: 0.02 });
  }

  // ---------- roofs ----------
  function roof(x0, x1, z0, z1, h, detail = 1) { // deck with the usual rooftop clutter
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0; W.frame({ x: cx, z: cz, nx: 0, nz: 1 }); r = rngOf(seed ^ Math.round(cx * 91) ^ Math.round(cz * 57)); D = detail;
    quad(M.stone, [-w / 2, h, d / 2], [w / 2, h, d / 2], [w / 2, h, -d / 2], [-w / 2, h, -d / 2], C('#4b5450')); if (D < 1) return;
    const spot = () => [between(-w * 0.32, w * 0.32), between(-d * 0.32, d * 0.36)];
    const head = spot(); { const [u, e] = head, c = jit('#8a8f88', 0.2); box(M.stone, u, h + 1.2, e, 2.4, 2.4, 2.2, jit('#8f8a7a', 0.2), { back: true }); box(M.stone, u, h + 2.46, e, 2.7, 0.12, 2.5, c, { back: true }); box(M.metal, u + 0.4, h + 1.0, e + 1.12, 0.85, 1.95, 0.05, C('#4a5a50')); }
    for (let k = 0; k < 2; k++) { const [u, e] = spot(), R = between(0.55, 0.85); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) tube(M.metal, [[u + a * R * 0.7, h, e + b * R * 0.7], [u + a * R * 0.7, h + 1.1, e + b * R * 0.7]], 0.04, 4, C('#4a4038')); lathe(M.metal, u, h + 1.1, e, [[R, 0], [R, 0.4], [R * 1.03, 0.42], [R, 0.44], [R, 1.35], [R * 0.4, 1.55], [0.001, 1.58]], 14, jit(pick(['#9aa0a0', '#6a8a94', '#a8a48c']), 0.15)); }
    for (let k = 0; k < 3; k++) { const [u, e] = spot(), H = between(2.2, 4.2), c = C('#9a9c98'); tube(M.metal, [[u, h, e], [u, h + H, e]], 0.022, 4, c); for (let q = 0; q < 6; q++) tube(M.metal, [[u - 0.55 + q * 0.05, h + H - 0.1, e - 0.6 + q * 0.24], [u + 0.55 - q * 0.05, h + H - 0.1, e - 0.6 + q * 0.24]], 0.009, 3, c); tube(M.metal, [[u, h + H - 0.1, e - 0.65], [u, h + H - 0.1, e + 0.65]], 0.012, 3, c); }
    if (r() < 0.6) { const v = h + 1.9, a = -w * 0.35, b = w * 0.1, e = d * 0.4; for (const x of [a, b]) tube(M.metal, [[x, h, e], [x, v + 0.1, e]], 0.025, 4, C('#7a7c78')); tube(M.prop, [[a, v, e], [b, v, e]], 0.008, 3, C('#b0b0a8')); let x = a + 0.4; while (x < b - 0.4) x += garment(x, v, e, 1) + 0.12; }
    if (WALKING) stairHead(...head, h);
  }
  // On foot: the stair head is no bare cube against the sky. Render stained by the rain on all four sides, a barred window with the stair's lamp in it, a tin
  // porch, a small tank and a bent aerial on its lid, a lean-to of old boards.
  function stairHead(u, e, h) {
    const lit = r() < 0.55, c = jit(pick(['#8f8a7a', '#7d8a80', '#9a8468', '#87908e']), 0.15), n = 4;
    for (const [ax, az, w] of [[0, 1, 1.2], [0, -1, 1.2], [1, 0, 1.1], [-1, 0, 1.1]]) { // the four sides: outward (ax, az), half as wide as w
      const o = (ax ? 1.2 : 1.1) + 0.006, P = (a, y, d = 0) => [u + ax * (o + d) + az * a, h + y, e + az * (o + d) - ax * a], q = (a, b, y0, y1, d, cols, m = M.stone) => quad(m, P(a, y0, d), P(b, y0, d), P(b, y1, d), P(a, y1, d), null, { cols });
      for (let i = 0; i < n; i++) { const a = -w + 2 * w * i / n, b = a + 2 * w / n, k = between(0.55, 1.05), run = between(0.25, 0.75), top = c.map((v) => v * k * 0.42), mid = c.map((v) => v * k), low = c.map((v, j) => v * k * [0.5, 0.42, 0.34][j]), y1 = 2.38 - 1.7 * run; q(a, b, 0.02, 0.6, 0, [low, low, mid, mid]); q(a, b, 0.6, y1 > 0.7 ? y1 : 0.7, 0, [mid, mid, mid, mid]); q(a, b, Math.max(0.7, y1), 2.38, 0, [mid, mid, top, top]); }
      if (r() < 0.6) { const x = between(-0.5, 0.3), g = lit ? [0.3, 0.16, 0.06].map((v) => v * between(0.6, 1)) : [0.02, 0.03, 0.036]; q(x, x + 0.6, 1.35, 1.95, 0.006, [g, g, g.map((v) => v * 1.6), g.map((v) => v * 1.6)], M.room); for (const s of [0, 0.2, 0.4, 0.57]) q(x + s, x + s + 0.03, 1.35, 1.95, 0.02, Array(4).fill([0.03, 0.035, 0.034]), M.metal); }
    }
    const [tu, te, R] = [u + between(-0.5, 0.5), e + between(-0.4, 0.4), between(0.42, 0.6)]; lathe(M.metal, tu, h + 2.52, te, [[R, 0], [R, 0.9], [R * 0.92, 0.95], [R * 0.3, 1.12], [0.001, 1.14]], 12, jit(pick(['#9aa0a0', '#6a8a94', '#8a6a50', '#a8a48c']), 0.15)); // a tank on the lid
    tube(M.metal, [[u - 1.05, h + 2.5, e + 0.9], [u - 1.0, h + 4.1, e + 0.88], [u - 0.8, h + 4.5, e + 0.85]], 0.02, 4, C('#6a6c68')); for (const y of [3.4, 3.7, 4.0]) tube(M.metal, [[u - 1.4, h + y, e + 0.88], [u - 0.6, h + y + 0.03, e + 0.88]], 0.01, 3, C('#6a6c68'));
    for (const s of [-1, 1]) { const a = u + s * 1.2, L = between(1.3, 2), t = between(1.5, 1.9), col = jit(pick(['#70533e', '#5d6664', '#5c7468']), 0.2), m = 9; sheet(M.cloth, m, 1, (p, v) => [a + s * L * (1 - v), h + t + 0.5 * v + Math.sin(p * m * 1.5708) * 0.02, e - 0.9 + 1.8 * p], (p, v) => { const f = 0.7 + 0.25 * v + 0.12 * Math.sin(p * 31); return col.map((x) => x * f); }); box(M.prop, a + s * L * 0.92, h + t / 2, e, 0.05, t, 1.7, jit('#5e4a34', 0.25), { back: true }); if (r() < 0.5) break; } // lean-tos
  }
  // the kit's parts, for places that build their own fronts: call at(...) first, then any part in wall coordinates (u, y, d)
  const at = (x, z, nx, nz, { detail = 2, region = 'a', salt = 0 } = {}) => { W.frame(site = { x, z, nx, nz }); W.region(region); D = detail; foot = 0; roofAt = 15; r = rngOf(seed ^ Math.round(x * 97) ^ Math.round(z * 131) ^ salt); };
  return { keepers, front, roof, at, projecting, clothAwning, aircon, plant, balcony, shutter, poster, laundry, pipe, streak, boxSign, materials: M, BOARDS, BLADES, RECT, C, flush: (p, n) => {
    const before = new Set(p.children), r = W.flush(p, n); crew.fill(p, n);
    for (const c of p.children) if (!before.has(c)) c.userData.passThrough = true;
    if (WALKING) p.userData.rooms = [...(p.userData.rooms ?? []), ...boxes.splice(0)];
    p.userData.shells = [...(p.userData.shells ?? []), ...shells.splice(0)];
    if (signs) p.userData.panels = [...(p.userData.panels ?? []), ...panels.splice(0), ...signs.lamps.splice(0)];
    p.userData.glows = [...(p.userData.glows ?? []), ...shining.splice(0)].map((v) => +v.toFixed(3));
    return r;
  } };
}
