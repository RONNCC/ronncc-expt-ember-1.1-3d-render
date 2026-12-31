// mainroad: the two pavements of the main road (north z 22..26, south z 38..42), x -36..0 and 30..76, outside the
// crossing shot (x 2..28) and off the carriageway, the zebras and their kerbs. Small scenes, west to east:
//   north  bus stop and queue, tea house door, news stand, paper boy, wine shop, friends under the awning | letter box,
//          phone box, hotel door, fruit barrow
//   south  bench and cat, restaurant back door with a cook on his break, bicycle at the lamp post, pawnshop | hotel door,
//          greengrocer, street sweeper, shoe-shine, cafe door
// Built with place-lanes-kit.js: one mesh per material, lamplight baked into the vertices, no Light objects.
// Every frame starts at a shop wall: +z out to the road, y 0 on the pavement. Wall things reach z 1.2, kerb things
// start at z 2.75, so the way between them stays at least 1.8 m wide apart from people.
import { makeKit, PICS, SW } from './place-lanes-kit.js';
import { makeProps } from './place-lanes-props.js';
import { WALKING } from './walking.js';
import { plantShape } from './plants-walk.js';
import { walkCover } from './place-tramstreet-market.js';

const PI = Math.PI, WARM = 0xffc078, FAM = '"WingKeeSign","Noto Sans CJK TC",Arial,sans-serif';

// ---------- pictures ----------
const put = (c, s, x, y, px, col, fam = FAM) => { c.fillStyle = col; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `700 ${px}px ${fam}`; c.fillText(s, x, y); };
const ART = {
  paper: (c, w, h) => { // front page: masthead, headline, a photograph, columns
    c.fillStyle = '#ddd8c6'; c.fillRect(0, 0, w, h); put(c, '日報', w * 0.3, h * 0.11, h * 0.15, '#7e1d18'); c.fillStyle = '#1c1c1c'; c.fillRect(w * 0.56, h * 0.06, w * 0.36, h * 0.03); c.fillRect(w * 0.56, h * 0.12, w * 0.3, h * 0.02);
    c.fillRect(w * 0.06, h * 0.22, w * 0.88, h * 0.09); c.fillStyle = '#5c5c56'; c.fillRect(w * 0.06, h * 0.36, w * 0.48, h * 0.28); c.fillStyle = '#a8a69a'; c.beginPath(); c.arc(w * 0.3, h * 0.47, w * 0.09, 0, 7); c.fill(); c.fillRect(w * 0.16, h * 0.55, w * 0.28, h * 0.09);
    c.fillStyle = '#6a685e'; for (let k = 0; k < 3; k++) for (let i = 0; i < 12; i++) if (k > 1 || i > 5) c.fillRect(w * (0.06 + k * 0.31), h * (0.36 + i * 0.05), w * 0.26, h * 0.018);
  },
  cover: (i) => (c, w, h) => { // magazine covers: a face under a hat, a coast, a dress, a horse race's colours
    const [bg, a, b] = [['#c8503a', '#f2e2c0', '#241c1c'], ['#3a7a80', '#f0d890', '#183038'], ['#d8b04a', '#7a2030', '#fff2d0'], ['#e4d8c4', '#3c5a88', '#a83828'], ['#5a7a48', '#f4e8c8', '#28301c'], ['#b87a90', '#fff0e0', '#3a1c2c']][i];
    c.fillStyle = bg; c.fillRect(0, 0, w, h); c.fillStyle = a; if (i % 2) { c.beginPath(); c.moveTo(0, h * 0.7); c.quadraticCurveTo(w * 0.35, h * 0.4, w * 0.6, h * 0.66); c.quadraticCurveTo(w * 0.8, h * 0.52, w, h * 0.7); c.lineTo(w, h); c.lineTo(0, h); c.fill(); c.beginPath(); c.arc(w * 0.72, h * 0.38, w * 0.12, 0, 7); c.fill(); }
    else { c.beginPath(); c.ellipse(w * 0.5, h * 0.5, w * 0.19, h * 0.17, 0, 0, 7); c.fill(); c.beginPath(); c.ellipse(w * 0.5, h * 0.92, w * 0.42, h * 0.24, 0, PI, 0); c.fill(); c.fillStyle = b; c.beginPath(); c.ellipse(w * 0.5, h * 0.41, w * 0.24, h * 0.13, 0, PI, 0); c.fill(); }
    c.fillStyle = b; c.fillRect(0, 0, w, h * 0.19); put(c, ['明星', '海', '新旅', '香海', '生', '日昌'][i], w * 0.5, h * 0.1, h * 0.14, bg); c.fillStyle = b; c.fillRect(w * 0.1, h * 0.9, w * 0.5, h * 0.03);
  },
  bus: (c, w, h) => {
    c.fillStyle = '#e8dfc4'; c.fillRect(0, 0, w, h); c.fillStyle = '#1d4b3e'; c.fillRect(0, 0, w, h * 0.4); put(c, 'BUS', w / 2, h * 0.14, h * 0.17, '#f0e6c4', 'Arial,sans-serif'); put(c, 'STOP', w / 2, h * 0.29, h * 0.12, '#f0e6c4', 'Arial,sans-serif');
    [['2', '#9a3224'], ['5', '#1d4b3e'], ['11', '#2c4a72']].forEach(([s, k], i) => { c.fillStyle = k; c.fillRect(w * 0.1, h * (0.45 + i * 0.18), w * 0.8, h * 0.15); put(c, s, w / 2, h * (0.53 + i * 0.18), h * 0.12, '#f4ecd4', 'Arial,sans-serif'); });
  },
  times: (c, w, h) => { c.fillStyle = '#e4dcc2'; c.fillRect(0, 0, w, h); c.fillStyle = '#1d4b3e'; c.fillRect(0, 0, w, h * 0.16); c.fillStyle = 'rgba(30,30,28,0.8)'; for (let r = 0; r < 12; r++) for (let k = 0; k < 4; k++) c.fillRect(w * (0.08 + k * 0.22), h * (0.22 + r * 0.06), w * 0.16, h * 0.02); },
  // behind the pawnshop door: the standing screen that hides the customer, the high barred counter above it
  pawn: (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#7a5228'); g.addColorStop(0.25, '#f0bc70'); g.addColorStop(1, '#7c4e26'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.fillStyle = '#3a2212'; c.fillRect(0, h * 0.3, w, h * 0.03); for (let i = 0; i < 9; i++) c.fillRect(w * (0.04 + i * 0.115), h * 0.12, w * 0.014, h * 0.19); c.fillRect(0, h * 0.11, w, h * 0.018);
    c.fillStyle = '#5a1f18'; c.fillRect(w * 0.1, h * 0.38, w * 0.8, h * 0.6); c.strokeStyle = '#d0a04a'; c.lineWidth = w * 0.02; c.strokeRect(w * 0.14, h * 0.4, w * 0.72, h * 0.54);
    c.fillStyle = '#e8c878'; c.beginPath(); c.arc(w / 2, h * 0.64, w * 0.29, 0, 7); c.fill(); put(c, '押', w / 2, h * 0.645, w * 0.4, '#4a1510');
  },
  coin: (c, w, h) => { c.fillStyle = '#0b1210'; c.fillRect(0, 0, w, h); c.shadowColor = '#ffb83a'; c.shadowBlur = w * 0.12; put(c, '押', w / 2, h * 0.52, w * 0.86, '#ffc24e'); c.shadowBlur = 0; put(c, '押', w / 2, h * 0.52, w * 0.84, 'rgba(255,246,214,0.55)'); },
  jars: (c, w, h) => { // a wine shop's wall: stoneware jars with red labels, bottles between them
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#c89a60'); g.addColorStop(1, '#6a4626'); c.fillStyle = g; c.fillRect(0, 0, w, h); const sh = h / 4;
    for (let k = 0; k < 4; k++) {
      const y = (k + 1) * sh - 7; c.fillStyle = 'rgba(30,16,8,0.45)'; c.fillRect(0, k * sh, w, 9);
      for (let i = 0; i < 6; i++) { const x = w * (i + 0.5) / 6, big = (i + k * 2) % 3; if (big) { const r = sh * (big === 1 ? 0.33 : 0.27); c.fillStyle = ['#5a3420', '#3c4a3c', '#6e4a2a', '#2e2420'][(i * 3 + k) % 4]; c.beginPath(); c.moveTo(x - r * 0.6, y); c.bezierCurveTo(x - r * 1.35, y - r * 0.9, x - r * 1.05, y - r * 1.9, x - r * 0.45, y - r * 2); c.lineTo(x + r * 0.45, y - r * 2); c.bezierCurveTo(x + r * 1.05, y - r * 1.9, x + r * 1.35, y - r * 0.9, x + r * 0.6, y); c.fill(); c.fillStyle = 'rgba(255,230,190,0.28)'; c.fillRect(x - r * 0.72, y - r * 1.5, r * 0.14, r * 0.9); c.fillStyle = '#a8341f'; c.fillRect(x - r * 0.5, y - r * 2.2, r, r * 0.26); c.save(); c.translate(x, y - r); c.rotate(PI / 4); c.fillRect(-r * 0.36, -r * 0.36, r * 0.72, r * 0.72); c.restore(); put(c, '酒', x, y - r, r * 0.5, '#f0d088'); }
        else for (let q = -1; q < 2; q++) { const bx = x + q * w * 0.047, bh = sh * 0.62; c.fillStyle = ['#24503a', '#7a4418', '#93a69a'][(q + i + k + 3) % 3]; c.fillRect(bx - w * 0.017, y - bh * 0.66, w * 0.034, bh * 0.66); c.fillRect(bx - w * 0.007, y - bh, w * 0.014, bh * 0.4); c.fillStyle = '#e8dcb8'; c.fillRect(bx - w * 0.017, y - bh * 0.48, w * 0.034, bh * 0.24); } }
      c.fillStyle = '#3a2414'; c.fillRect(0, y, w, 7);
    }
  },
  tin: (c, w, h) => { c.fillStyle = '#c8a03c'; c.fillRect(0, 0, w, h); c.fillStyle = '#8c2a1c'; c.beginPath(); c.arc(w / 2, h * 0.44, w * 0.36, 0, 7); c.fill(); put(c, '油', w / 2, h * 0.45, w * 0.44, '#f4e4b0'); c.fillStyle = '#3a2a14'; c.fillRect(w * 0.12, h * 0.83, w * 0.76, h * 0.07); },
  slate: (lines) => (c, w, h) => { c.fillStyle = '#1c2a26'; c.fillRect(0, 0, w, h); lines.forEach((s, i) => put(c, s, w / 2, h * (0.16 + i * 0.72 / Math.max(1, lines.length - 1)), Math.min(h * 0.17, w * 0.8 / s.length), i ? '#e8e0c8' : '#f0c860')); },
};
const coverArt = (k) => (WALKING ? (c, w, h) => walkCover(c, w, h, k) : ART.cover(k));

export function buildDistrict(THREE, { seed = 1723 } = {}) {
  const group = new THREE.Group(); group.name = 'place.mainroad';
  const K = makeKit(THREE, seed + 77), P = makeProps(K), { M, C, rnd } = K;
  const N = (x, fn) => K.frame(x, 22.14, 0, fn), S = (x, fn) => K.frame(x, 41.86, PI, fn); // north: +x east; south: +x west
  const IRON = 0x24292c, GREEN = 0x2c5446;
  // wet ground takes many of these on top of each other: keep each one low, or the paving turns white
  const streak = K.streak, pool = K.pool; K.streak = (x, y, z, c, w = 0.4, a = 0.6) => streak(x, y, z, c, w, a * 0.5); K.pool = (x, y, z, w, h, c, a = 0.25, ry = 0, rx = -PI / 2) => pool(x, y, z, w, h, c, a * (rx ? 0.5 : 0.8), ry, rx);
  const V = (h, k) => C(h).multiplyScalar(k);
  const flat = (id, draw, px, py, x, y, z, w, h, ry = 0, rx = -PI / 2) => { const uv = K.atlas.cell(id, px, py, draw); K.plane(M.paint, uv ? 0xffffff : 0xc8c0a8, x, y, z, w, h, ry, rx, uv); }; // picture lying down
  const drips = (x0, x1) => { for (let x = x0; x < x1; x += 1.5 + rnd() * 1.6) K.drip(x, 2.84, 1.24); };

  // turned things (profile of [radius, height]) and round fruit, finer than the kit's own cylinders and beads
  const turn = (mat, c, x, y, z, prof, seg = 18) => { if (WALKING) return K.turned(mat, c, x, y, z, prof, { seg }); for (let j = 0; j + 1 < prof.length; j++) { const [r0, y0] = prof[j], [r1, y1] = prof[j + 1]; for (let i = 0; i < seg; i++) { const a = i / seg * PI * 2, b = (i + 1) / seg * PI * 2, f = (r, t, h) => [x + Math.sin(t) * r, y + h, z + Math.cos(t) * r]; if (r0 > 1e-3) K.quad(mat, c, f(r0, a, y0), f(r0, b, y0), f(r1, b, y1), f(r1, a, y1)); else K.quad(mat, c, f(r1, b, y1), f(r1, a, y1), f(r0, a, y0), f(r0, a, y0)); } } };
  // a big stoneware jar, on foot: raw clay foot, brown glaze run down in tongues, a window of light on its shoulder, a red paper diamond, a tied cloth
  const glazed = (x, y, z, k, { glaze = 0x5a3218, clay = 0xa08a64, cloth = 0x9a2c1c, mark = '酒' } = {}) => {
    const key = [[0.17, 0], [0.205, 0.03], [0.25, 0.14], [0.262, 0.26], [0.24, 0.37], [0.19, 0.45], [0.13, 0.495], [0.118, 0.515]], pr = []; for (let j = 0; j + 1 < key.length; j++) for (let i = 0; i < 2; i++) { const a = key[Math.max(0, j - 1)], b = key[j], c = key[j + 1], d = key[Math.min(key.length - 1, j + 2)], f = i / 2; pr.push([0, 1].map((e) => k * 0.5 * (2 * b[e] + (c[e] - a[e]) * f + (2 * a[e] - 5 * b[e] + 4 * c[e] - d[e]) * f * f + (3 * b[e] - a[e] - 3 * c[e] + d[e]) * f * f * f))); } pr.push([0.118 * k, 0.515 * k]);
    const g = C(glaze), raw = C(clay).multiplyScalar(0.62), off = x * 9.7 + z * 5.1, bump = (t, h, a, b, w, v) => { let d = Math.abs(t - a); d = Math.min(d, 1 - d); return Math.exp(-(d * d) / (w * w) - (h / k - b) ** 2 / (v * v)); };
    K.turned(M.metal, glaze, x, y, z, pr, { seg: 26, soft: true, paint: (t, h) => { const run = (0.1 + 0.035 * Math.sin(t * 6.2832 * 3 + off) + 0.025 * Math.sin(t * 6.2832 * 7 + off * 2)) * k, q = Math.min(1, Math.max(0, (h - run) / (0.05 * k))), v = 0.72 + 0.5 * h / k / 0.5 + 0.12 * Math.sin(t * 6.2832 * 5 + off), s = 0.62 * bump(t, h, 0.13, 0.36, 0.035, 0.05) + 0.2 * bump(t, h, 0.86, 0.33, 0.05, 0.09); return [g.r, g.g, g.b].map((e, i) => [raw.r, raw.g, raw.b][i] * (1 - q) + e * v * q + s * [0.75, 0.56, 0.36][i]); } });
    K.turned(M.matte, cloth, x, y + 0.5 * k, z, [[0.142, -0.035], [0.135, 0.0], [0.128, 0.012], [0.137, 0.03], [0.12, 0.062], [0.06, 0.078], [0.0001, 0.08]].map(([a, b]) => [a * k, b * k]), { seg: 20, soft: true }); K.turned(M.matte, 0xb09a62, x, y + 0.505 * k, z, [[0.139, 0], [0.144, 0.006], [0.139, 0.012]].map(([a, b]) => [a * k, b * k]), { seg: 16 });
    const uv = K.atlas.cell(`mr.mark${mark}`, 96, 96, (c, w, h) => { c.clearRect(0, 0, w, h); c.beginPath(); c.moveTo(w / 2, 1); c.lineTo(w - 1, h / 2); c.lineTo(w / 2, h - 1); c.lineTo(1, h / 2); c.closePath(); c.fillStyle = '#a3261a'; c.fill(); c.lineWidth = 2; c.strokeStyle = '#d8a850'; c.beginPath(); c.moveTo(w / 2, 8); c.lineTo(w - 8, h / 2); c.lineTo(w / 2, h - 8); c.lineTo(8, h / 2); c.closePath(); c.stroke(); c.fillStyle = '#1e120c'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `700 44px "WingKeeSign","Noto Sans CJK HK","Noto Sans CJK TC",sans-serif`; c.fillText(mark, w / 2, h / 2 + 2); }) ?? [0, 0, 1, 1];
    const H = 0.115 * k, n = 6, m = 6, rad = (h) => { const j = Math.max(1, pr.findIndex((q) => q[1] >= h)), [a, p] = pr[j - 1], [b, q] = pr[j]; return a + (b - a) * (h - p) / (q - p) + 0.0045; }; // pasted on: it follows the belly
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const T = (e) => (e / n - 0.5) * 0.86, Y = (e) => 0.255 * k + (e / m * 2 - 1) * H, P = (e, f) => { const h = Y(f), r = rad(h); return [x + Math.sin(T(e)) * r, y + h, z + Math.cos(T(e)) * r]; }, u = (e) => uv[0] + (uv[2] - uv[0]) * e / n, v = (e) => uv[1] + (uv[3] - uv[1]) * e / m; K.quad(M.paint, 0xffffff, P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1), [u(i), v(j), u(i + 1), v(j + 1)]); }
  };
  const fruit = (c, x, y, z, r, ry = r) => K.cyl(M.matte, c, x, y, z, r, ry * 2, 0, 0, 'ball');
  const basket = (x, y, z, r = 0.24, h = 0.28, c = 0xa08856) => { turn(M.matte, c, x, y, z, [[r * 0.78, 0], [r * 0.95, h * 0.55], [r, h * 0.93], [r * 1.06, h * 0.95], [r * 1.06, h], [r * 0.94, h], [r * 0.86, h * 0.35], [0.0001, h * 0.35]]); for (const k of [0.25, 0.5, 0.75]) turn(M.matte, V(c, 0.7), x, y + h * k, z, [[r * (0.8 + k * 0.22), 0], [r * (0.8 + k * 0.23), 0.012]]); };
  const lantern = (x, y, z, c, r = 0.18) => { K.dangle(y + r * 0.85 + 0.35, () => {
    const pr = []; for (let i = 0; i <= 9; i++) { const a = -1.15 + i * 2.3 / 9; pr.push([Math.cos(a) * r, Math.sin(a) * r * 0.9]); } for (let i = 0; i < 9; i++) turn(M.glow, V(c, 0.55 + 0.5 * Math.sin((i + 0.5) / 9 * PI)), x, y, z, [pr[i], pr[i + 1]], 20);
    for (const e of [-1, 1]) turn(M.matte, 0x2a1810, x, y + e * r * 0.84 - 0.02, z, [[0.0001, 0], [r * 0.45, 0], [r * 0.45, 0.045], [0.0001, 0.045]], 12); K.rod(M.matte, 0x14100c, [x, y + r * 0.85, z], [x, y + r * 0.85 + 0.35, z], 0.006); for (let i = 0; i < 4; i++) K.rod(M.matte, 0xa8602c, [x + (i - 1.5) * 0.008, y - r * 0.85, z], [x + (i - 1.5) * 0.013, y - r * 0.85 - 0.17, z], 0.004);
    }); K.lamp(x, y, z, c, 0.45, 3.6); K.halo(x, y, z, r * 6, c, 0.18); K.streak(x, y, z, c, r * 1.5, 0.4);
  };
  const bulb = (x, y, z, { i = 1, range = 4.6, halo = 0.7, shade = 0 } = {}) => { // a bulb in a proper enamel shade
    if (WALKING) turn(M.glow, C(0xffd090).multiplyScalar(2), x, y, z, [[0.0001, -0.055], [0.02, -0.05], [0.038, -0.028], [0.042, 0], [0.034, 0.028], [0.018, 0.06]], 12); else K.cyl(M.glow, C(0xffd090).multiplyScalar(2), x, y, z, 0.042, 0.1, 0, 0, 'ball'); K.cyl(M.matte, 0x14100c, x, y + 0.075, z, 0.02, 0.06, 0, 0, 'tube');
    if (shade && WALKING) { // a bell of enamel, closed at the neck; its white inside is brightest round the bulb
      turn(M.metal, shade, x, y + 0.02, z, [[0.205, -0.006], [0.2, 0.012], [0.17, 0.05], [0.115, 0.095], [0.06, 0.125], [0.042, 0.16], [0.03, 0.2], [0.0001, 0.2]], 16);
      const IN = [[0.0001, 0.112], [0.06, 0.108], [0.11, 0.08], [0.16, 0.04], [0.196, -0.004]]; for (let i = 0; i < 4; i++) turn(M.glow, C([0xffe2ae, 0xffca86, 0xe8a45a, 0xb87838][i]).multiplyScalar([1.0, 0.8, 0.55, 0.36][i]), x, y + 0.02, z, [IN[i], IN[i + 1]], 16);
    } else if (shade) { turn(M.metal, shade, x, y + 0.02, z, [[0.2, 0], [0.13, 0.09], [0.045, 0.14], [0.03, 0.2]], 18); turn(M.glow, C(0xffc880).multiplyScalar(0.9), x, y + 0.018, z, [[0.045, 0.13], [0.12, 0.085], [0.19, 0.0]], 18); }
    K.lamp(x, y, z, WARM, i, range); K.halo(x, y - (WALKING && shade ? 0.05 : 0), z + (WALKING && shade ? 0.12 : 0), halo, WARM, 0.34); K.streak(x, y, z, WARM, 0.2, 0.7);
  };
  let plants = 0;
  const plant = (x, z, h = 0.7, leaf = 0x4a7a4c, pot = 0x7c4a34) => { // long leaves bending over the rim of a glazed pot
    const r = h * 0.24, ph = h * 0.42; turn(M.metal, pot, x, 0, z, [[r * 0.7, 0], [r * 0.98, ph * 0.7], [r, ph * 0.9], [r * 1.12, ph * 0.92], [r * 1.12, ph], [r * 0.9, ph]], 16); turn(M.matte, 0x241a12, x, 0, z, [[r * 0.92, ph * 0.94], [0.0001, ph * 0.95]], 12);
    for (let i = 0; i < 13; i++) { const a = i * 2.4 + rnd() * 0.5, out = h * (0.2 + rnd() * 0.34), up = h * (0.45 + rnd() * 0.45), c = V(leaf, 0.65 + rnd() * 0.6), sx = Math.cos(a), sz = Math.sin(a), at = (u, e) => { const w = 0.045 * h * 1.5 * Math.sin(PI * Math.min(1, u * 0.85 + 0.15)) * e; return [x + sx * out * u * u + -sz * w, ph + up * (u * 1.5 - u * u * 0.75), z + sz * out * u * u + sx * w]; };
      if (!WALKING) for (let k = 0; k < 4; k++) K.quad(M.cloth, c, at(k / 4, -1), at(k / 4, 1), at((k + 1) / 4, 1), at((k + 1) / 4, -1)); }
    if (WALKING) K.mesh(M.cloth, plantShape(THREE, plants++ + 0.5, h * 0.82).translate(x, ph * 0.95, z));
  };

  // An open shop under the awning, w wide and d deep: back wall, ceiling, cheeks, a tube and warm ground in front.
  const booth = (w, d, wood, { light = WARM, i = 1.1, back = 'shelves', tone = 50, tubes = 1 } = {}) => {
    K.box(M.matte, V(wood, 0.5), 0, 1.36, 0.1, w, 2.72, 0.04);
    const n = Math.max(1, Math.round(w / 1.8)); if (back) for (let k = 0; k < n; k++) K.pic(`mr.${back}${tone + k}`, back === 'shelves' ? PICS.shelves(tone + k) : ART[back], 300, 260, (k - (n - 1) / 2) * (w / n), 1.62, 0.125, w / n - 0.06, 1.8, 0, { lit: false, flat: 0xa07848, dim: 0.62 });
    for (const e of [-1, 1]) { K.box(M.matte, wood, e * w / 2, 0.5, d / 2, 0.07, 1.0, d); for (const q of [0.04, d - 0.04]) K.box(M.matte, wood, e * w / 2, 1.86, q, 0.08, 1.72, 0.08); K.box(M.matte, V(wood, 1.3), e * w / 2, 1.02, d / 2, 0.1, 0.05, d + 0.04); K.box(M.matte, wood, e * w / 2, 1.9, d / 2, 0.05, 0.05, d); const q = tone + e > 60 ? 2 : 0; K.pic(`poster${q}`, PICS.poster(q), 150, 210, e * (w / 2 + 0.042), 0.55, d * 0.5, 0.5, 0.7, e * PI / 2, { lit: false, flat: 0xb09468 }); }
    K.box(M.matte, V(wood, 0.7), 0, 2.72, d / 2, w + 0.08, 0.06, d);
    K.box(M.glow, C(0xffdca8).multiplyScalar(1.5), 0, 2.655, d * 0.55, w * 0.5 * tubes, 0.04, 0.06);
    for (const u of [-0.33, 0, 0.33]) K.lamp(u * w, 2.4, d * 0.8, light, i, 4.8);
    K.streak(0, 2.0, d, light, w * 0.3, 0.6); K.pool(0, 0.02, d + 0.5, w * 1.5, 3.4, light, 0.34); K.pool(0, 1.6, 0.14, w, 2.4, light, 0.1, 0, 0);
  };
  const sill = (x, w, text, o = {}) => K.sign(text, { x, y: 2.78, z: 1.12, w, h: 0.44, kind: 'box', fg: '#5a1a14', bg: '#ecd8a4', d: 0.1, light: 0.4, ...o }); // light box on the awning's edge
  // hanging neon, square to the wall and clear of the awning
  const blade = (x, text, y, h, fg) => { K.sign(text, { x, y: y + h / 2, z: 1.75, w: 0.72, h, ry: PI / 2, kind: 'neon', fg, both: true, light: 0.7 }); for (const q of [y + 0.15, y + h - 0.15]) K.rod(M.metal, IRON, [x, q, 0], [x, q, 1.4], 0.025); };
  const steamers = (x, z, n, r = 0.27, y = 0) => { // bamboo steamers: a hoop, a groove, a hoop; a woven lid on top
    for (let i = 0; i < n; i++) { const e = (rnd() - 0.5) * 0.03, c = V(0xb0935a, 0.75 + rnd() * 0.4); turn(M.matte, c, x + e, y + i * 0.125, z + e, [[r, 0], [r, 0.06], [r * 0.955, 0.065], [r * 0.955, 0.08], [r, 0.085], [r, 0.115], [r * 0.9, 0.125]], 20); K.box(M.matte, 0x5c4826, x + e + r * Math.sin(i * 1.3), y + i * 0.125 + 0.05, z + e + r * Math.cos(i * 1.3), 0.06, 0.1, 0.012, i * 1.3); }
    turn(M.matte, 0xc0a468, x, y + n * 0.125, z, [[r, 0], [r, 0.03], [r * 0.8, 0.055], [r * 0.3, 0.075], [0.03, 0.08], [0.03, 0.11], [0.0001, 0.11]], 20);
    if (WALKING) { const H = (q) => y + n * 0.125 + (q > 0.8 ? 0.03 + (1 - q) * 0.125 : q > 0.3 ? 0.055 + (0.8 - q) * 0.04 : 0.075) + 0.002; // on foot the lid shows its weave: split bamboo laid across, held by hoops
      for (const q of [0.93, 0.66, 0.42]) for (let k = 0; k < 24; k++) { const a = (k / 24) * PI * 2, b = ((k + 1) / 24) * PI * 2; K.rod(M.matte, 0x7a5c30, [x + Math.sin(a) * r * q, H(q), z + Math.cos(a) * r * q], [x + Math.sin(b) * r * q, H(q), z + Math.cos(b) * r * q], 0.0045); }
      for (let k = 0; k < 16; k++) { const a = (k / 16) * PI * 2, p = [0.14, 0.3, 0.55, 0.8, 0.93].map((q) => [x + Math.sin(a) * r * q, H(q), z + Math.cos(a) * r * q]); for (let j = 1; j < p.length; j++) K.rod(M.matte, k % 2 ? 0x8a6c3a : 0xa88a50, p[j - 1], p[j], 0.0035); } }
  };
  const heap = (x, y, z, c, w, d, r = 0.066) => { // produce heaped in a tray, highest in the middle
    P.crate(x, y, z, w, 0.16, d);
    const nx = Math.floor((w - 0.06) / (r * 1.9)), nz = Math.floor((d - 0.06) / (r * 1.9));
    for (let k = 0; k < 2; k++) for (let i = 0; i < nx - k; i++) for (let j = 0; j < nz - k; j++) fruit(V(c, 0.78 + rnd() * 0.44), x + (i - (nx - k - 1) / 2) * r * 1.9 + (rnd() - 0.5) * 0.012, y + 0.17 + k * r * 1.35, z + (j - (nz - k - 1) / 2) * r * 1.9 + (rnd() - 0.5) * 0.012, r, r * 0.92);
  };
  const greens = (x, y, z, c, w, d) => { // bunches lying side by side: pale stems to the front, leaves behind
    P.crate(x, y, z, w, 0.16, d);
    for (let i = 0; i < 6; i++) {
      const u = x + (i - 2.5) * w / 6.3, k = V(c, 0.75 + rnd() * 0.5), j = (rnd() - 0.5) * 0.03, y0 = y + 0.18 + rnd() * 0.02;
      for (const e of [-1, 1]) K.rod(M.matte, 0xb8cc98, [u + e * 0.017 + j, y0 + 0.01, z + d * 0.46], [u + e * 0.026 + j, y0 + 0.03, z + d * 0.02], 0.017); K.box(M.matte, 0x8a5a3a, u + j, y0 + 0.02, z + d * 0.22, 0.085, 0.045, 0.012);
      for (let q = 0; q < 5; q++) { const f = (q - 2) * 0.026, h = 0.05 + (q % 2) * 0.03, col = V(k, 0.8 + (q % 3) * 0.2); K.quad(M.cloth, col, [u + j + f * 0.5 - 0.02, y0 + 0.03, z + d * 0.06], [u + j + f * 0.5 + 0.02, y0 + 0.03, z + d * 0.06], [u + j + f * 1.5 + 0.042, y0 + h + 0.03, z - d * 0.24], [u + j + f * 1.5 - 0.042, y0 + h + 0.03, z - d * 0.24]); K.quad(M.cloth, col, [u + j + f * 1.5 - 0.042, y0 + h + 0.03, z - d * 0.24], [u + j + f * 1.5 + 0.042, y0 + h + 0.03, z - d * 0.24], [u + j + f * 1.9 + 0.018, y0 + h - 0.02, z - d * 0.46], [u + j + f * 1.9 - 0.018, y0 + h - 0.02, z - d * 0.46]); }
    }
  };
  // a lamp on an arm under the awning, for the dark stretches
  const armLamp = (x, i = 1.5, z = 0.8) => {
    if (WALKING) { // clear of the shops' own awnings, which cut through it higher up and farther out
      const y = 2.12, q = 0.5; K.rod(M.metal, IRON, [x, y + 0.36, 0.02], [x, y + 0.36, q], 0.012); K.rod(M.metal, IRON, [x, y + 0.12, 0.02], [x, y + 0.35, q * 0.7], 0.008); K.rod(M.matte, 0x14100c, [x, y + 0.36, q], [x, y + 0.2, q], 0.007);
      bulb(x, y, q, { i, range: 5.2, halo: 0.75, shade: GREEN }); K.pool(x, 0.02, 1.3, 3.4, 2.8, WARM, 0.3); return;
    } K.rod(M.metal, IRON, [x, 2.86, 0.1], [x, 2.86, z], 0.014); K.rod(M.matte, 0x14100c, [x, 2.86, z], [x, 2.6, z], 0.007); bulb(x, 2.4, z, { i, range: 5.2, halo: 0.9, shade: GREEN }); K.pool(x, 0.02, z + 0.5, 3.4, 2.8, WARM, 0.3); };
  const barber = (x) => { // striped pole on the door post, lit from inside
    const n = 26, r = 0.085, cols = [0xf0ead8, 0xb03a30, 0xf0ead8, 0x3a5a86]; for (const y of [1.32, 2.12]) turn(M.metal, 0xb8b4a4, x, y, 0.36, [[0.0001, 0], [0.11, 0], [0.11, 0.07], [0.06, 0.12], [0.0001, 0.12]], 16);
    for (let j = 0; j < n; j++) for (let i = 0; i < 16; i++) { const a = i / 16 * PI * 2, b = (i + 1) / 16 * PI * 2, y0 = 1.42 + j * 0.7 / n, y1 = y0 + 0.7 / n, f = (t, y) => [x + Math.sin(t) * r, y, 0.36 + Math.cos(t) * r]; if (j % 2) continue; K.quad(M.glow, V(cols[((i >> 2) + (j >> 1)) % 4], 0.85), f(a, y0), f(b, y0), f(b, y1 + 0.7 / n), f(a, y1 + 0.7 / n)); }
    for (const y of [1.36, 2.18]) K.rod(M.metal, IRON, [x, y, 0], [x, y, 0.36], 0.018); K.lamp(x, 1.8, 0.8, 0xf0e0d0, 0.7, 3); K.halo(x, 1.77, 0.36, 1.2, 0xf0d8c8, 0.16); K.streak(x, 1.7, 0.4, 0xf0c8b8, 0.24, 0.6);
  };

  // ================= north side, west part =================
  N(-23.6, () => { // bus stop: flag, rail along the kerb, the queue
    K.rod(M.metal, 0xc8c2ac, [2.7, 0, 3.4], [2.7, 3.0, 3.4], 0.04); K.cyl(M.metal, GREEN, 2.7, 0.3, 3.4, 0.055, 0.6); K.solid(2.7, 3.4, 0.07, 0.07, 3);
    K.box(M.metal, 0x16241f, 2.7, 2.56, 3.02, 0.05, 0.9, 0.62); for (const e of [-1, 1]) K.pic('mr.bus', ART.bus, 180, 260, 2.7 + e * 0.028, 2.56, 3.02, 0.58, 0.86, e * PI / 2, { dim: 0.75, flat: 0xb0a888 });
    K.pic('mr.times', ART.times, 120, 180, 2.7, 1.5, 3.33, 0.3, 0.46, PI, { lit: false, flat: 0xc8c0a0 }); K.pic('mr.times', ART.times, 120, 180, 2.7, 1.5, 3.35, 0.3, 0.46, 0, { lit: false, flat: 0xc8c0a0 });
    K.rod(M.metal, IRON, [2.7, 3.0, 3.4], [2.7, 3.16, 2.86], 0.018); K.cyl(M.metal, GREEN, 2.7, 3.16, 2.86, 0.16, 0.12, 0, 0, 'cone'); bulb(2.7, 3.07, 2.86, { i: 1.3, range: 5.5, halo: 1.0 }); K.pool(2.4, 0.02, 2.6, 4.2, 2.0, WARM, 0.26);
    for (const y of [0.55, 0.98]) K.rod(M.metal, 0x7c8a84, [-2.6, y, 3.56], [2.1, y, 3.56], 0.022); for (let i = 0; i < 5; i++) K.rod(M.metal, 0x7c8a84, [-2.6 + i * 1.175, 0, 3.56], [-2.6 + i * 1.175, 0.98, 3.56], 0.026); K.solid(-0.25, 3.56, 2.4, 0.05, 1);
    const q = -PI / 2; // the bus comes from the west
    K.person(2.05, 3.08, q + 0.25, 'umbrella', { coat: 0x5a6a7a, pants: 0x2e3238, umbrella: 0x27424a, hat: 0x4a4438 });
    K.person(1.15, 3.18, q - 0.35, 'umbrella', { sex: 'f', wear: 'dress', coat: 0x8a5a4a, umbrella: 0x9a7a40, style: 'bun' }); K.person(0.82, 2.88, q + 0.8, 'stand', { coat: 0xc0b48a, pants: 0x34485a, h: 0.68 });
    K.person(-0.4, 3.12, 0.5 - PI / 2, 'phone', { coat: 0x8a7a5c, pants: 0x36342e, wear: 'jacket', headwear: 'cap', hat: 0x3a3f42 });
    K.person(-1.75, 3.02, q + 0.5, 'umbrella', { sex: 'f', coat: 0x5c8278, pants: 0x2e3438, style: 'bob', umbrella: 0x6b3430 });
    K.box(M.matte, 0x7a5230, 1.55, 0.19, 3.26, 0.46, 0.34, 0.16, 0.3); K.ring(M.matte, 0x3a2414, 1.55, 0.39, 3.26, 0.06, 0.3); // suitcase
    K.cyl(M.metal, 0x3d5148, 3.35, 0.4, 3.35, 0.2, 0.8, 0, 0, 'taper'); K.ring(M.metal, 0x22302a, 3.35, 0.8, 3.35, 0.2, 0, PI / 2); K.solid(3.35, 3.35, 0.2, 0.2, 0.8);
   
  });
  N(-21.8, () => { // tea house: the door stands open
    P.litDoor(0, 0.14, { real: true, w: 1.05, h: 2.15, id: 4, c: 0xffb468, lamp: false }); sill(0, 2.4, '新華茶樓'); K.lamp(0, 2.0, 1.2, WARM, 1.3, 5); K.pool(0, 0.02, 1.8, 3.6, 3.2, 0xffb468, 0.34); K.streak(0, 1.6, 0.4, 0xffb468, 0.9, 0.7);
    plant(-0.95, 0.42, 0.78); plant(-1.32, 0.36, 0.6, 0x5a7a40); K.solid(-1.1, 0.4, 0.4, 0.2, 0.7);
    for (const e of [-1, 1]) lantern(e * 1.55, 2.5, 0.95, 0xf0a048, 0.18); drips(-3, 3);
  });
  N(-14.3, () => { // news stand: counter of papers, magazines on a line, the seller behind
    booth(2.7, 1.06, 0x30493f, { back: null, i: 0.9 });
    for (let r = 0; r < 3; r++) for (let i = 0; i < 8; i++) { const k = WALKING ? (r * 8 + i * 5) % 12 : (r * 3 + i * 5) % 6; K.pic(`mr.cover${k}`, coverArt(k), 96, 128, -1.13 + i * 0.323, 1.1 + r * 0.47, 0.135, 0.29, 0.41, 0, { lit: false, dim: WALKING ? 0.62 : 1, flat: 0xa06a50 }); }
    K.box(M.matte, 0x3a2c1c, 0, 0.36, 0.8, 2.6, 0.72, 0.5); K.box(M.matte, 0x5c4a30, 0, 0.75, 0.82, 2.66, 0.05, 0.56);
    for (let i = 0; i < 4; i++) K.box(M.matte, 0x2c5a4a, -0.98 + i * 0.655, 0.36, 1.055, 0.6, 0.6, 0.012);
    for (let i = 0; i < 7; i++) { const u = -1.1 + i * 0.367, h = 0.05 + rnd() * 0.12; K.box(M.matte, 0xc4bea8, u, 0.775 + h / 2, 0.84, 0.31, h, 0.42); flat('mr.paper', ART.paper, 150, 210, u, 0.778 + h, 0.84, 0.31, 0.42); }
    K.rod(M.matte, 0x14100c, [-1.32, 2.28, 1.03], [1.32, 2.28, 1.03], 0.006); for (let i = 0; i < 8; i++) if (i !== 3 && i !== 4) { const k = WALKING ? (i * 5 + 3) % 12 : (i * 2 + 1) % 6; K.pic(`mr.cover${k}`, coverArt(k), 96, 128, -1.15 + i * 0.329, 2.08, 1.03, 0.27, 0.37, 0, { lit: false, dim: WALKING ? 0.62 : 1, flat: 0xa06a50 }); }
    K.sign('NEWS  日報', { x: 0, y: 2.62, z: 1.12, w: 2.5, h: 0.3, kind: 'box', fg: '#f0e2b8', bg: '#245040', d: 0.08, light: 0.2 });
    for (const u of [-0.62, 0.62]) bulb(u, 2.32, 0.7, { i: 1.1, shade: 0x2c5a4a, halo: 0.7 });
    K.person(0.05, 0.36, 0.1, 'stand', { sex: 'm', wear: 'shirt', coat: 0x7a8490, pants: 0x34383c, hair: 0x9a968c, apron: 0x3c4a44, prop: 'none' }, { table: 0.86 }); K.person(1.95, 0.75, -0.5, 'phone', { sex: 'm', coat: 0x8c8468, pants: 0x3a3630, wear: 'jacket' });
    K.solid(0, 0.55, 1.4, 0.55, 2.6); drips(-3, 4);
  });
  N(-9.6, () => { // the boy selling papers
    K.person(-1.35, 3.0, PI + 0.5, 'wave', { coat: 0xb8ac8c, pants: 0x3c4a5a, h: 0.78, headwear: 'cap', hat: 0x5a5040 }, { phase: 1 });
    P.crate(-0.75, 0, 3.12, 0.52, 0.3, 0.4, 0.1); K.box(M.matte, 0xc4bea8, -0.75, 0.38, 3.12, 0.44, 0.16, 0.32, 0.1); flat('mr.paper', ART.paper, 150, 210, -0.75, 0.464, 3.12, 0.32, 0.44, 0.1 - PI / 2); K.solid(-0.75, 3.12, 0.28, 0.22, 0.5);
    K.box(M.matte, 0x2a1c12, -0.42, 0.42, 2.98, 0.42, 0.64, 0.025, PI, 0.16); K.pic('mr.paper', ART.paper, 150, 210, -0.42, 0.42, 2.955, 0.36, 0.56, PI, { lit: false, flat: 0xc8c0a8 });
    K.lamp(-1.2, 2.2, 2.0, WARM, 0.5, 3);
  });
  N(-9.7, () => { // wine shop: jars with red paper seals, bottles, a zinc counter
    booth(3.5, 1.02, 0x4a352a, { back: WALKING ? null : 'jars', /* on foot place-shops.js puts real shelves there */ tone: 61, light: 0xffb868, i: 1.2 });
    K.box(M.matte, 0x3c2216, 0.55, 0.45, 0.8, 2.1, 0.9, 0.36); K.box(M.metal, 0xa8a698, 0.55, 0.92, 0.8, 2.2, 0.05, 0.46); for (let i = 0; i < 4; i++) K.box(M.matte, 0x5c3420, -0.22 + i * 0.52, 0.46, 0.985, 0.44, 0.66, 0.015);
    if (WALKING) for (let i = 0; i < 9; i++) { // round shoulders, a paper label, a cap; two sizes
      const q = i % 3 === 2 ? 0.8 : 1, x = 1.56 - (i % 5) * 0.125, z = 0.69 + (i > 4 ? 0.13 : 0), c = [0x1f4230, 0x4a2c14, 0x5c6a62][(i * 2) % 3], r = 0.036 * q, y = 0.945;
      turn(M.metal, c, x, y, z, [[r, 0], [r, 0.15 * q], [r * 0.86, 0.175 * q], [r * 0.42, 0.205 * q], [r * 0.34, 0.27 * q]], 10); turn(M.matte, 0xd0c090, x, y, z, [[r * 1.02, 0.045 * q], [r * 1.02, 0.125 * q]], 10); turn(M.matte, 0x9a3020, x, y, z, [[r * 1.03, 0.068 * q], [r * 1.03, 0.1 * q]], 10); turn(M.matte, [0x8c2a1c, 0xa8843a][i % 2], x, y, z, [[r * 0.42, 0.262 * q], [r * 0.4, 0.292 * q], [0.0001, 0.293 * q]], 10);
    } else for (let i = 0; i < 7; i++) P.bottle(1.55 - (i % 4) * 0.13, 0.945, 0.7 + (i > 3 ? 0.14 : 0), [0x2c5a3a, 0x7a4a20, 0x8a9a90][i % 3], 0.28); for (let i = 0; i < 3; i++) P.bowl(-0.25 + i * 0.2, 0.945, 0.86, 0xc8ccc0, 0.055);
    const jar = (x, y, z, r) => { if (WALKING) return glazed(x, y, z, r / 0.25, { glaze: [0x5a3218, 0x4a2c1c, 0x3c4a34][Math.abs(Math.round(x * 20)) % 3] }); K.ball(M.metal, 0x5c3a22, x, y + r * 1.05, z, r, r * 1.1, r); K.cyl(M.metal, 0x4a2e1a, x, y + r * 2.05, z, r * 0.5, r * 0.3); K.box(M.matte, 0xa8341f, x, y + r * 1.15, z + r * 0.93, r * 0.8, r * 0.8, 0.02, 0, -0.1, PI / 4); K.cyl(M.matte, 0xa8482a, x, y + r * 2.25, z, r * 0.62, 0.05); };
    jar(-1.35, 0, 0.8, 0.27); jar(-0.82, 0, 0.72, 0.25); jar(-1.38, 0, 0.35, 0.25); K.box(M.matte, 0x4a2e1c, -1.1, 0.72, 0.42, 1.1, 0.04, 0.4); jar(-1.3, 0.74, 0.42, 0.2); jar(-0.85, 0.74, 0.42, 0.2);
    sill(0, 2.6, '大生酒莊'); for (const u of [-0.9, 0.9]) bulb(u, 2.3, 0.75, { i: 0.9, shade: 0x8a2a1c, halo: 0.7 });
    K.person(0.6, 0.38, 0.15, 'serve', { sex: 'f', coat: 0x7c8a80, pants: 0x2e3438, style: 'bun', apron: 0x4a6470 }); K.solid(0, 0.55, 1.8, 0.5, 2.6); drips(-2.5, 3);
  });
  N(-3.2, () => { // two friends out of the rain, umbrella dripping against the wall
    K.person(-0.45, 0.62, PI / 2 - 0.25, 'talk', { sex: 'm', coat: 0x76808c, pants: 0x33363c, wear: 'jacket', headwear: 'cap', hat: 0x4a4238 }); K.person(0.42, 0.72, -PI / 2 - 0.1, 'talk', { sex: 'f', coat: 0x9a6a58, pants: 0x34343a, style: 'bob' });
    K.rod(M.matte, 0x27424a, [-1.12, 0.05, 0.5], [-1.2, 0.8, 0.2], 0.035); K.rod(M.matte, 0x8a7448, [-1.2, 0.8, 0.2], [-1.215, 0.98, 0.13], 0.012);
    K.rod(M.metal, IRON, [0, 2.85, 0.1], [0, 2.85, 0.75], 0.014); K.cyl(M.metal, GREEN, 0, 2.66, 0.75, 0.2, 0.14, 0, 0, 'cone'); bulb(0, 2.56, 0.75, { i: 1.7, range: 5, halo: 1.1 }); K.rod(M.matte, 0x14100c, [0, 2.85, 0.75], [0, 2.7, 0.75], 0.008); K.pool(0, 0.02, 1.0, 3.4, 2.6, WARM, 0.32);
    P.posters(-2.5, 1.7, 0.16, 1); drips(-1, 4); bulb(2.3, 2.5, 0.6, { i: 0.6 });
  });
  K.locals.push({ pos: [-30, SW, 24.45], yaw: PI / 2, act: 'stroll', look: { sex: 'm', coat: 0x5a6672, pants: 0x2e3236, umbrella: 0x33505a }, path: [[-30, 24.45], [-17, 24.3], [-3, 24.5]] });

  // ================= north side, east part =================
  N(WALKING ? 31.4 : 30.7, () => { P.litDoor(0, 0.14, { real: true, w: 1.0, h: 2.1, id: 6, bead: true, lamp: false }); K.lamp(0, 1.8, 1.1, WARM, 0.7, 4); plant(0.95, 0.4, 0.78); plant(1.3, 0.36, 0.6); K.solid(1.1, 0.4, 0.35, 0.2, 0.7); P.cat(1.9, 0, 0.55, 0.5); P.crate(2.35, 0, 0.42, 0.6, 0.32, 0.42); P.crate(2.32, 0.33, 0.42, 0.6, 0.32, 0.42, 0.1); K.solid(2.35, 0.42, 0.32, 0.22, 0.7); });
  N(42.7, () => { // letter box
    K.cyl(M.metal, 0x2f6450, 0, 0.66, 3.3, 0.23, 1.32); K.cyl(M.metal, 0x18261f, 0, 0.1, 3.3, 0.26, 0.2); K.cyl(M.metal, 0x2f6450, 0, 1.35, 3.3, 0.27, 0.07); K.ball(M.metal, 0x2f6450, 0, 1.38, 3.3, 0.24, 0.12, 0.24); K.box(M.matte, 0x0c1210, 0, 1.13, 3.075, 0.22, 0.04, 0.03); K.box(M.metal, 0x3a7460, 0, 1.18, 3.06, 0.28, 0.03, 0.05); K.box(M.matte, 0xd8cfae, 0, 0.86, 3.075, 0.17, 0.22, 0.02); K.solid(0, 3.3, 0.24, 0.24, 1.4);
  });
  N(44.4, () => { // phone box, its open side to the shops, a caller inside
    const z = 3.2, a = 0.46, c = 0x2f6450;
    K.box(M.stone, 0x8a887c, 0, 0.03, z, 1.0, 0.06, 1.0); for (const e of [-1, 1]) for (const f of [-1, 1]) K.box(M.metal, c, e * a, 1.18, z + f * a, 0.08, 2.3, 0.08);
    K.box(M.metal, c, 0, 2.42, z, 1.04, 0.22, 1.04); K.box(M.metal, V(c, 1.2), 0, 2.56, z, 0.9, 0.08, 0.9); K.box(M.metal, V(c, 0.8), 0, 2.62, z, 0.6, 0.06, 0.6);
    for (const [x, zz, ry] of [[-a, z, PI / 2], [a, z, PI / 2], [0, z + a, 0]]) { K.box(M.metal, c, x, 0.36, zz, 0.86, 0.6, 0.04, ry); for (let k = 0; k < 4; k++) K.box(M.metal, c, x, 0.68 + k * 0.42, zz, 0.86, 0.03, 0.035, ry); for (const u of [-0.15, 0.15]) K.box(M.metal, c, x + u * Math.cos(ry), 1.48, zz - u * Math.sin(ry), 0.025, 1.65, 0.03, ry); K.plane(WALKING ? M.pane : M.net, 0x9ab8b4, x, 1.48, zz, 0.84, 1.62, ry); }
    for (const [x, zz, ry] of [[0, z - 0.525, PI], [0, z + 0.525, 0], [-0.525, z, -PI / 2], [0.525, z, PI / 2]]) K.pic('mr.tel', (cc, w, h) => { cc.fillStyle = '#f2e6c0'; cc.fillRect(0, 0, w, h); put(cc, 'TELEPHONE', w / 2, h * 0.54, h * 0.62, '#1d4b3e', 'Arial,sans-serif'); }, 300, 50, x, 2.42, zz, 0.86, 0.15, ry, { flat: 0xd8cca0, dim: 0.9 });
    K.box(M.matte, 0x1c2422, 0.36, 1.35, z + 0.12, 0.12, 0.42, 0.3); K.cyl(M.metal, 0xb8b4a4, 0.29, 1.42, z + 0.12, 0.07, 0.02, 0, PI / 2); K.box(M.metal, 0x8a8c84, 0.33, 1.0, z, 0.2, 0.03, 0.5);
    K.box(M.glow, C(0xfff0cc).multiplyScalar(1.6), 0, 2.29, z, 0.4, 0.03, 0.4); K.lamp(0, 2.15, z, 0xffe6b8, WALKING ? 1.0 : 1.7, 3.6); /* on foot, at arm's length, the full lamp burnt the caller white */ K.halo(0, 2.2, z, 1.8, 0xffe0b0, 0.22); K.streak(0, 1.6, z, 0xffe0b0, 0.7, 0.6); K.pool(0, 0.02, z - 0.7, 2.6, 2.2, 0xffe0b0, 0.3);
    K.person(-0.08, z + 0.02, PI / 2 + 0.3, 'smoke', { sex: 'm', coat: 0x8a7a58, pants: 0x34363a, wear: 'jacket' }); K.solid(0, z, 0.5, 0.5, 2.4);
  });
  N(45.2, () => { P.litDoor(0, 0.14, { real: true, w: 1.05, h: 2.15, id: 9, c: 0xffb060, lamp: false }); sill(0, 2.2, WALKING ? '涼茶' : '冰室', { bg: '#cfe6d8', fg: '#1d4b3e' }); K.lamp(0, 2.0, 1.2, WARM, 1.2, 5); K.pool(0, 0.02, 1.7, 3.4, 3.0, 0xffb468, 0.32); K.pic('mr.slate1', ART.slate(['咖啡', '香茶', '麵']), 150, 220, -1.3, 0.55, 0.62, 0.5, 0.76, 0, { lit: false, flat: 0x24342e }); K.box(M.matte, 0x5a4028, -1.3, 0.55, 0.595, 0.58, 0.86, 0.04); K.rod(M.matte, 0x5a4028, [-1.3, 0.9, 0.58], [-1.3, 0, 0.25], 0.02); K.solid(-1.3, 0.5, 0.3, 0.2, 1); drips(-4, 1.5); });
  N(50.4, () => { // fruit barrow under a striped canvas, with its lamp
    const z = 3.12, wood = 0x7a5432;
    for (const e of [-1, 1]) { K.ring(M.matte, 0x4a3420, 0.25, 0.34, z + e * 0.42, 0.33); K.cyl(M.matte, 0x5a3e26, 0.25, 0.34, z + e * 0.42, 0.06, 0.1, PI / 2); for (let i = 0; i < 4; i++) { const a = i * PI / 4; K.rod(M.matte, 0x6a4a2c, [0.25 + Math.cos(a) * 0.32, 0.34 + Math.sin(a) * 0.32, z + e * 0.42], [0.25 - Math.cos(a) * 0.32, 0.34 - Math.sin(a) * 0.32, z + e * 0.42], 0.015); } K.rod(M.matte, wood, [-1.45, 0.72, z + e * 0.28], [1.0, 0.62, z + e * 0.3], 0.03); K.rod(M.matte, wood, [-0.75, 0.62, z + e * 0.28], [-0.75, 0, z + e * 0.28], 0.025); for (const x of [-0.95, 0.95]) K.rod(M.matte, 0x8a7448, [x, 0.6, z + e * 0.34], [x, e < 0 ? 2.3 : 2.05, z + e * 0.34], 0.02); }
    K.box(M.matte, wood, 0, 0.68, z, 2.0, 0.1, 0.76); K.box(M.matte, V(wood, 0.8), 0, 0.78, z - 0.38, 2.0, 0.12, 0.03);
    [0xe08a2c, 0xc0392b, 0xd8b83a].forEach((c, i) => heap(-0.64 + i * 0.64, 0.74, z - 0.17, c, 0.6, 0.38)); [0x8aa83c, 0xd87a4a, 0x7a3050].forEach((c, i) => heap(-0.64 + i * 0.64, 0.92, z + 0.2, c, 0.6, 0.34, 0.058)); K.box(M.matte, V(wood, 0.7), 0, 0.83, z + 0.2, 1.9, 0.18, 0.34);
    for (let i = 0; i < 9; i++) { const a = -1.0 + i * 0.222, b = a + 0.222, c = i % 2 ? 0xd8ccb0 : 0x2f6a58; K.quad(M.cloth, c, [a, 2.32, z - 0.62], [a, 2.02, z + 0.58], [b, 2.02, z + 0.58], [b, 2.32, z - 0.62]); K.quad(M.cloth, c, [a, 2.32, z - 0.62], [b, 2.32, z - 0.62], [b, 2.17, z - 0.63], [a, 2.17, z - 0.63]); }
    for (const u of [-0.5, 0.5]) { bulb(u, 1.82, z - 0.12, { i: 1.5, shade: 0x8a2a1c, halo: 0.9, range: 4.6 }); K.rod(M.matte, 0x14100c, [u, 1.92, z - 0.12], [u, 2.2, z - 0.12], 0.007); }
    K.pool(0, 0.02, z - 0.9, 4.4, 3.0, WARM, 0.36); K.drip(-0.8, 2.0, z + 0.58); K.drip(0.6, 2.0, z + 0.58); K.solid(-0.1, z, 1.1, 0.42, 1.4);
    K.rod(M.metal, 0xa8a890, [0.86, 2.05, z - 0.3], [0.86, 1.6, z - 0.3], 0.006); K.cyl(M.metal, 0xb8a060, 0.86, 1.58, z - 0.3, 0.13, 0.03, 0, 0, 'taper');
    K.person(1.42, z - 0.05, -PI / 2 - 0.35, 'talk', { sex: 'm', coat: 0x7a8a8a, pants: 0x34383c, headwear: 'straw', hat: 0xb09a62, apron: 0x5d6b58 }); K.person(-0.3, 2.26, 0.15, 'choose', { sex: 'f', wear: 'shirt', coat: 0xa06a5c, pants: 0x30343a, style: 'bun', apron: -1, prop: 'none' }, { table: 0.98 });
    basket(-1.35, 0, z + 0.1, 0.22, 0.3); K.solid(-1.35, z + 0.1, 0.2, 0.2, 0.4);
  });

  // ================= south side, west part (local +x is west) =================
  S(-28.8, () => { // a house door, a bench, somebody's grandmother and a cat
    P.litDoor(0, 0.14, { real: true, w: 1.0, h: 2.1, id: 12, bead: true }); K.pool(0, 0.02, 1.7, 3.2, 3.0, 0xffb468, 0.3);
    P.bench(1.75, 0.5, 1.4, 0.42, 0); K.solid(1.75, 0.5, 0.7, 0.18, 0.5); K.person(1.5, 0.52, 0.2, 'sit', { sex: 'f', coat: 0x6a7a80, pants: 0x2c3034, hair: 0xa8a49a, style: 'bun' }, { seat: 0.45 }); P.cat(2.15, 0.445, 0.5, 0.4, 0x8a6a48);
    plant(-1.0, 0.42, 0.83); plant(-1.4, 0.38, 0.69, 0x5a7a40); plant(-1.75, 0.4, 0.55); K.solid(-1.35, 0.4, 0.55, 0.2, 0.7); bulb(1.75, WALKING ? 2.12 : 2.4, WALKING ? 0.5 : 0.6, { i: 1.0, shade: 0x2c5a4a }); drips(-3, 4);
  });
  S(-16.7, () => { // the restaurant: kitchen door, baskets, the cook on his break
    P.litDoor(0, 0.14, { real: true, w: 1.1, h: 2.15, id: 15, c: 0xffb868, lamp: false }); K.steam(0.1, 1.9, 0.5, 8, 0.8, 1.3, 0xd8c8a8, 0.16); K.lamp(0, 2.0, 1.2, WARM, 1.6, 5.5); K.pool(0, 0.02, 1.7, 4.4, 3.4, 0xffb868, 0.4); K.streak(0, 1.5, 0.4, 0xffb868, 1.0, 0.8);
    steamers(-1.02, 0.45, 9); steamers(-1.6, 0.42, 6); steamers(-1.42, 0.92, 3, 0.24); K.solid(-1.35, 0.5, 0.6, 0.35, 1.2); for (const [x, z, c, k] of [[-2.15, 0.45, 0xa89a78, 1.05], [-2.62, 0.42, 0x9a8c6c, 0.92]]) if (WALKING) glazed(x, 0, z, k * 1.08, { glaze: k > 1 ? 0x6a3c1c : 0x46543a, mark: k > 1 ? '油' : '酒' }); else turn(M.matte, c, x, 0, z, [[0.2, 0], [0.245, 0.07], [0.255, 0.22], [0.23, 0.36], [0.14, 0.47], [0.05, 0.51], [0.05, 0.54], [0.1, 0.61], [0.0001, 0.57]].map(([a, b]) => [a * k, b * k]), 20); K.solid(-2.35, 0.45, 0.45, 0.25, 0.6);
    for (let i = 0; i < 3; i++) K.box(M.metal, i % 2 ? 0x8a9288 : 0xa08a50, 2.75 + (i % 2) * 0.3, 0.18 + (i > 1 ? 0.36 : 0), 0.38, 0.24, 0.34, 0.24, 0); for (let i = 0; i < 3; i++) K.pic('mr.tin', ART.tin, 90, 120, 2.75 + (i % 2) * 0.3, 0.18 + (i > 1 ? 0.36 : 0), 0.504, 0.19, 0.27, 0, { lit: false, flat: 0xb08a40 }); K.solid(2.9, 0.38, 0.3, 0.16, 0.7);
    K.person(1.95, 0.62, 0.45, 'smoke', { sex: 'm', wear: 'singlet', pants: 0x4a4c50, apron: 0xc8c4b4, headwear: 'cap', hat: 0xd8d4c8 }, { phase: 2 });
    K.person(-2.0, 1.12, -0.3, 'crouch', { sex: 'm', coat: 0x7e9098, pants: 0x34383c }); basket(-2.75, 0, 1.0, 0.2, 0.22);
    sill(-0.1, 3.0, '大明酒樓', { bg: '#f0d898' }); blade(3.4, '酒樓', 3.75, 1.9, '#ff7a4a'); for (const u of [-2.2, 2.1]) lantern(u, 2.45, 0.95, 0xf08a3c, 0.2); drips(-4, 5);
   
  });
  S(-13.2, () => { // the bicycle chained to the lamp post (x -14): its owner bends over the saddle
    P.bicycle(0.05, 3.3, 0.03, 0x2e5a52); K.solid(0.05, 3.3, 0.85, 0.2, 1); K.ring(M.metal, 0x9aa09c, 0.68, 0.62, 3.42, 0.15, 0.4, PI / 2 - 0.3);
    K.person(-0.28, 2.76, 0.1, 'crouch', { sex: 'm', coat: 0x4f6d84, pants: 0x3a3c3e, wear: 'jacket', apron: -1, headwear: 'cap', hat: 0x5a5040, prop: 'none' }, { table: 0.8 });
    K.lamp(0.2, 2.4, 2.3, 0xffd0a0, 0.6, 3.2);
  });
  S(-5.5, () => { // the pawnshop: stone door frame, screen inside, the bat and the coin over the pavement
    K.pic('mr.pawn', ART.pawn, 300, 480, 0, 1.24, 0.15, 1.36, 2.2, 0, { dim: 1.05, flat: 0xc08a48 }); for (const e of [-1, 1]) { K.box(M.stone, 0xb0aa98, e * 0.86, 1.3, 0.24, 0.36, 2.6, 0.32); K.box(M.stone, 0xc4beac, e * 0.86, 0.18, 0.27, 0.46, 0.36, 0.4); K.box(M.stone, 0xc4beac, e * 0.86, 2.36, 0.27, 0.44, 0.14, 0.38); }
    K.box(M.stone, 0xb0aa98, 0, 2.56, 0.24, 2.2, 0.36, 0.34); K.sign('永昌押', { x: 0, y: 2.56, z: 0.44, w: 1.5, h: 0.32, fg: '#f0c860', bg: '#5a1a14', d: 0.05 }); K.box(M.stone, 0xa8a496, 0, 0.07, 0.42, 2.1, 0.14, 0.62);
    K.lamp(0, 1.7, 0.95, WARM, 1.6, 5); K.lamp(0, 2.2, 1.5, WARM, 0.6, 4); K.pool(0, 0.02, 1.7, 3.6, 3.2, 0xffb868, 0.36); K.streak(0, 1.4, 0.4, 0xffb868, 1.1, 0.7);
    for (const e of [-1, 1]) { plant(e * 1.45, 0.42, 0.92, 0x4a7048); K.solid(e * 1.45, 0.42, 0.22, 0.22, 0.8); lantern(e * 1.45, 2.45, 0.8, 0xf0a048, 0.18); }
    K.frame(0, 2.1, PI / 2, () => { // hanging sign, seen from along the street
      const G = C(0x46e0a0).multiplyScalar(1.25), A = C(0xffb43c).multiplyScalar(1.3), back = 0x0b1210, r = 0.44;
      const half = [[0, 0.86], [0.09, 1.0], [0.17, 0.84], [0.42, 0.98], [0.86, 0.94], [0.72, 0.72], [0.62, 0.5], [0.42, 0.56], [0.26, 0.42], [0, 0.4]];
      for (const e of [-1, 1]) for (let i = 0; i + 1 < half.length; i++) { const [a, b] = [half[i], half[i + 1]], f = (x) => [[e * a[0], a[1], x], [e * b[0], b[1], x], [0, 0.62, x]]; for (const x of [-0.05, 0.05]) { const t = f(x); K.quad(M.glow, back, t[0], t[1], t[2], t[2]); K.quad(M.glow, back, t[1], t[0], t[2], t[2]); K.rod(M.glow, G, [t[0][0], t[0][1], x * 1.5], [t[1][0], t[1][1], x * 1.5], 0.017); } }
      K.cyl(M.glow, back, 0, -0.04, 0, r, 0.1, PI / 2); for (const x of [-0.07, 0.07]) { let p = null; for (let i = 0; i <= 20; i++) { const a = i * PI / 10, q = [Math.cos(a) * r, -0.04 + Math.sin(a) * r, x]; if (p) K.rod(M.glow, A, p, q, 0.019); p = q; } K.pic('mr.coin', ART.coin, 200, 200, 0, -0.04, x * 0.86, 0.56, 0.56, x > 0 ? 0 : PI, { dim: 1.35, flat: 0xffb43c }); }
      for (const x of [-0.6, 0.6]) { K.lamp(0, 0, x, 0xffb43c, 0.6, 4); K.lamp(0, 0.7, x, 0x46e0a0, 0.45, 4); } K.halo(0, 0, 0, 2.2, 0xffb43c, 0.2); K.halo(0, 0.7, 0, 2.4, 0x46e0a0, 0.14); K.streak(0, 0, 0, 0xffb43c, 0.5, 0.4); K.streak(0, 0.7, 0, 0x46e0a0, 0.5, 0.16);
    }, 3.95);
    K.rod(M.metal, IRON, [0, 5.02, 0], [0, 5.02, 3.0], 0.03); K.rod(M.metal, IRON, [0, 5.9, 0], [0, 5.02, 2.7], 0.014); for (const q of [1.7, 2.5]) K.rod(M.metal, IRON, [0, 5.02, q], [0, 4.86, q], 0.012);
    drips(-5, 4);
  });

  // ================= south side, east part =================
  S(48.8, () => { // hotel door, its porter sitting outside
    P.litDoor(0, 0.14, { real: true, w: 1.05, h: 2.15, id: 18, c: 0xffb468, lamp: false }); sill(0, 2.4, '海景旅館', { bg: '#d8ead8', fg: '#1d4b3e' }); K.lamp(0, 2.0, 1.2, WARM, 1.2, 5); K.pool(0, 0.02, 1.7, 3.4, 3.0, 0xffb468, 0.34);
    P.stool(-1.35, 0.55, 0.44); K.person(-1.35, 0.55, 0.35, 'smoke', { sex: 'm', coat: 0x7c7458, pants: 0x32363a, hair: 0x9a968c, wear: 'jacket' }, { seat: 0.45 }); plant(1.75, 0.42, 0.83); K.solid(1.75, 0.42, 0.2, 0.2, 0.8); drips(-3, 5);
  });
  S(54.3, () => { // greengrocer: three steps of crates, red lampshades, a woman choosing
    booth(3.7, 0.7, 0x3a4c40, { back: null, tone: 70, i: 0.8 });
    for (let j = 0; j < 6; j++) for (let i = 0; i < 14; i++) K.box(M.metal, V((i * 5 + j * 3) % 7 ? 0xa8b8a4 : 0x7c9a88, 0.62 + rnd() * 0.1), -1.69 + i * 0.26, 1.2 + j * 0.24, 0.13, 0.25, 0.23, 0.02); P.shelf(0, 1.95, 0.24, 3.4, 0.2, 15); P.shelf(0, 1.55, 0.24, 3.4, 0.2, 13);
    const G = [0x5d8a3c, 0x7a9a44, 0x4a7038];
    for (let r = 0; r < 3; r++) { const y = 0.78 - r * 0.32, z = 0.36 + r * 0.32; K.box(M.matte, 0x4a3826, 0, y / 2, z, 3.5, y, 0.32); for (let i = 0; i < 6; i++) { const x = -1.46 + i * 0.584, k = (i * 2 + r * 5) % 7; if (k < 3) greens(x, y, z, G[k], 0.55, 0.33); else heap(x, y, z, [0xb8402c, 0xd8863a, 0x5c3a5c, 0xd4cdb4][k - 3], 0.55, 0.33, k === 6 ? 0.06 : 0.068); if ((i + r) % 2) { K.rod(M.matte, 0x8a7448, [x + 0.16, y + 0.2, z + 0.1], [x + 0.16, y + 0.42, z + 0.1], 0.006); K.box(M.matte, 0xe8dcb8, x + 0.16, y + 0.44, z + 0.105, 0.15, 0.1, 0.008); } } }
    for (const u of [-1.2, 0, 1.2]) { bulb(u, 1.98, 0.85, { i: 1.15, shade: 0x9a2c1c, halo: 0.9, range: 4.6 }); K.rod(M.matte, 0x14100c, [u, 2.1, 0.85], [u, 2.7, 0.7], 0.007); }
    for (let i = 0; i < 5; i++) { const u = -1.5 + i * 0.16; K.rod(M.matte, 0xd8d0b0, [u, 2.35, 0.95], [u, 2.15, 0.95], 0.01); for (let j = 0; j < 3; j++) K.ball(M.matte, 0xd8cca8, u + (j - 1) * 0.035, 2.13 - (j % 2) * 0.05, 0.95, 0.04); } K.rod(M.matte, 0x8a7448, [-1.8, 2.36, 0.95], [1.8, 2.36, 0.95], 0.014); // garlic on a pole
    sill(0.3, 2.6, '大生菜行', { bg: '#d8e6c0', fg: '#24502c' }); K.solid(0, 0.6, 1.8, 0.6, 1.6);
    K.person(0.55, 1.5, PI - 0.1, 'choose', { sex: 'f', wear: 'dress', coat: 0x5a7a94, style: 'bun', apron: -1, prop: 'none' }, { table: 0.8 }); basket(1.05, 0, 1.55, 0.19, 0.24); K.person(-2.2, 0.85, 0.7, 'talk', { sex: 'm', coat: 0x8a8468, pants: 0x34383c, apron: 0x4a6a58 });
    K.pool(0, 0.02, 1.7, 5.4, 3.2, WARM, 0.3); drips(-3, 3);
  });
  S(60.4, () => { // the sweeper and his barrow
    K.person(0.5, 2.15, -0.9, 'sweep', { sex: 'm', coat: 0x8a7a50, pants: 0x3a3c3a, headwear: 'straw', hat: 0xb09a62 });
    const z = 3.2; for (const e of [-1, 1]) { K.ring(M.matte, 0x17191a, -1.5, 0.3, z + e * 0.3, 0.29); for (let i = 0; i < 3; i++) { const a = i * PI / 3; K.rod(M.metal, 0x6a7270, [-1.5 + Math.cos(a) * 0.28, 0.3 + Math.sin(a) * 0.28, z + e * 0.3], [-1.5 - Math.cos(a) * 0.28, 0.3 - Math.sin(a) * 0.28, z + e * 0.3], 0.01); } K.rod(M.metal, 0x5c6a62, [-1.9, 0.34, z + e * 0.22], [-0.55, 0.95, z + e * 0.22], 0.02); K.rod(M.metal, 0x5c6a62, [-0.95, 0.72, z + e * 0.2], [-0.95, 0, z + e * 0.2], 0.018); }
    for (const x of [-1.72, -1.24]) { K.cyl(M.metal, 0x7c8a80, x, 0.72, z, 0.22, 0.62, 0, 0, 'taper'); K.ring(M.metal, 0xa0aca0, x, 1.03, z, 0.22, 0, PI / 2); K.ball(M.matte, 0x5a5236, x, 1.0, z, 0.19, 0.09, 0.19); } K.rod(M.matte, 0x8a7448, [-1.2, 0.8, z - 0.2], [-1.95, 1.75, z - 0.12], 0.014); K.solid(-1.4, z, 0.55, 0.36, 1.1);
    for (let i = 0; i < 26; i++) { const a = rnd() * 6.3, q = Math.sqrt(rnd()) * 0.34; K.box(M.matte, [0x6a5a34, 0x8a7a50, 0x5a6a3c, 0xb8b09a][i % 4], -0.25 + Math.cos(a) * q, 0.012 + rnd() * 0.05 * (1 - q * 2), 2.62 + Math.sin(a) * q * 0.6, 0.09, 0.008, 0.06, rnd() * 3, rnd() * 0.5); }
    P.shutter(0.3, 0.14, 1.55, 2.4, 0x5e6c68, 0); K.rod(M.metal, IRON, [0.3, 2.8, 0.1], [0.3, 2.8, 0.8], 0.014); K.cyl(M.metal, GREEN, 0.3, 2.62, 0.8, 0.2, 0.14, 0, 0, 'cone'); bulb(0.3, 2.52, 0.8, { i: 1.8, range: 5.5, halo: 1.1 }); K.pool(0.2, 0.02, 1.5, 4.2, 3.4, WARM, 0.3); drips(-3, 3);
  });
  S(65.0, () => { // shoe-shine: high chair, foot rest, brushes; the customer reads
    const w = 0x6a3a22; K.box(M.matte, w, 0, 0.14, 0.55, 0.86, 0.28, 0.9); K.box(M.matte, w, 0, 0.5, 0.36, 0.62, 0.46, 0.5); K.box(M.matte, 0x2f5a50, 0, 0.75, 0.38, 0.6, 0.06, 0.52); K.box(M.matte, w, 0, 1.12, 0.13, 0.66, 0.9, 0.07); K.box(M.matte, 0x2f5a50, 0, 1.14, 0.175, 0.5, 0.66, 0.03); for (const e of [-1, 1]) { K.box(M.matte, w, e * 0.33, 1.0, 0.36, 0.06, 0.05, 0.5); K.rod(M.matte, w, [e * 0.33, 0.7, 0.58], [e * 0.33, 1.0, 0.58], 0.022); }
    K.box(M.metal, 0xb09050, 0, 0.31, 0.86, 0.5, 0.05, 0.12); K.solid(0, 0.5, 0.44, 0.48, 1.3);
    K.person(0, 0.42, 0, 'sit_read', { sex: 'm', coat: 0x8a8c88, pants: 0x3c4046, wear: 'jacket', headwear: 'cap', hat: 0x5a5246 }, { seat: 0.5 }); K.locals[K.locals.length - 1].pos[1] = SW + 0.28;
    P.stool(0.12, 1.6, 0.3, 0x5a4630, 0.16); K.person(0.12, 1.6, PI + 0.1, 'mend', { sex: 'm', coat: 0x5c6a58, pants: 0x34363a, hair: 0x8c8880, apron: 0x3a2c20 }, { seat: 0.3 });
    K.box(M.matte, 0x7a4a2a, 0.85, 0.16, 1.05, 0.44, 0.3, 0.3); K.rod(M.matte, 0x4a2c18, [0.66, 0.42, 1.05], [1.04, 0.42, 1.05], 0.02); for (let i = 0; i < 4; i++) { K.cyl(M.metal, [0x1c1c1c, 0x7a3a20, 0xb0a060, 0x2a3a4a][i], 0.72 + i * 0.09, 0.335, 1.12, 0.036, 0.04); if (i < 3) K.box(M.matte, 0x5a3a22, 0.72 + i * 0.13, 0.34, 0.98, 0.09, 0.05, 0.16, 0.2); }
    for (let i = 0; i < 6; i++) { const x = -0.75 - (i % 3) * 0.24, z = 0.42 + (i > 2 ? 0.36 : 0) ; K.ball(M.metal, [0x1a1614, 0x5a3020, 0x2a2624][i % 3], x, 0.05, z + 0.05, 0.05, 0.05, 0.13); K.ball(M.metal, [0x1a1614, 0x5a3020, 0x2a2624][i % 3], x, 0.1, z - 0.05, 0.045, 0.055, 0.06); }
    K.sign('SHOE SHINE', { x: 1.35, y: 1.75, z: 0.2, w: 1.0, h: 0.3, fg: '#f0e2b8', bg: '#5a2018', d: 0.04 }); K.rod(M.metal, IRON, [0, 2.85, 0.1], [0, 2.85, 0.95], 0.014); K.cyl(M.metal, GREEN, 0, 2.6, 0.95, 0.2, 0.14, 0, 0, 'cone'); K.rod(M.matte, 0x14100c, [0, 2.85, 0.95], [0, 2.64, 0.95], 0.008); bulb(0, 2.5, 0.95, { i: 2.0, range: 5, halo: 1.1 }); K.pool(0, 0.02, 1.2, 3.8, 3.0, WARM, 0.36); drips(-3, 4);
  });
  S(73.8, () => { // coffee house at the corner of the road works
    P.litDoor(0, 0.14, { real: true, w: 1.05, h: 2.15, id: 21, c: 0xffb060, lamp: false }); sill(0.2, 2.6, '香海咖啡', { bg: '#f0d898' }); K.lamp(0, 2.0, 1.2, WARM, 1.2, 5); K.pool(0, 0.02, 1.7, 3.6, 3.0, 0xffb468, 0.34); blade(2.2, '咖啡', 3.75, 1.7, '#5fe0b4');
    K.pic('mr.slate2', ART.slate(['咖啡', '餅', '飯']), 150, 220, -1.2, 0.55, 0.62, 0.5, 0.76, 0, { lit: false, flat: 0x24342e }); K.box(M.matte, 0x5a4028, -1.2, 0.55, 0.595, 0.58, 0.86, 0.04); K.solid(-1.2, 0.5, 0.3, 0.2, 1);
    P.bicycle(1.9, 3.3, -0.04, 0x5a2e28); K.solid(1.9, 3.3, 0.85, 0.2, 1); drips(-2, 5);
  });

  // ================= between the scenes: lamps, stacked goods, a barber's pole =================
  const stack = (x, n, z = 0.42) => { let k = 0; for (let r = 0; k < n; r++) for (let i = 0; i < 3 - r && k < n; i++, k++) P.crate(x + (i - (2 - r) / 2) * 0.64 + (rnd() - 0.5) * 0.05, r * 0.34, z, 0.6, 0.33, 0.44, (rnd() - 0.5) * 0.1); K.solid(x, z, 0.95, 0.26, 0.8); };
  const sacks = (x, z = 0.45) => { for (let r = 0; r < 3; r++) for (let i = 0; i < 2 - (r > 1 ? 1 : 0); i++) { const u = x + (i - 0.5) * 0.74 + (r > 1 ? 0.37 : 0) + (rnd() - 0.5) * 0.06, c = V(0xb0a07c, 0.85 + rnd() * 0.25); K.cyl(M.matte, c, u, 0.12 + r * 0.2, z, 0.37, 0.25, 0, 0, 'ball'); for (const e of [-1, 1]) K.ball(M.matte, c, u + e * 0.35, 0.13 + r * 0.2, z, 0.05, 0.04, 0.1); } K.solid(x, z, 0.75, 0.32, 0.7); };
  N(-28.6, () => { armLamp(0); stack(0.4, 5); plant(-1.1, 0.42, 0.75); K.solid(-1.1, 0.42, 0.2, 0.2, 0.7); });
  N(-18.0, () => { barber(0.3); });
  N(33.0, () => { armLamp(0.6, 1.2); });
  N(52.6, () => { armLamp(0); sacks(-0.6); K.pic('mr.slate3', ART.slate(['大米', '香米', '新米']), 150, 220, 0.75, 0.62, 0.24, 0.5, 0.76, 0, { lit: false, flat: 0x24342e }); });
  S(-23.4, () => { armLamp(-0.3, 1.4); barber(1.3); P.bench(-0.4, 0.42, 1.3, 0.42, 0); K.solid(-0.4, 0.42, 0.65, 0.18, 0.5); });
  S(-9.5, () => { stack(0, 4); plant(1.35, 0.42, 0.8); K.solid(1.35, 0.42, 0.2, 0.2, 0.7); });
  S(-1.0, () => { armLamp(0, 1.4); plant(-0.8, 0.4, 0.7); plant(0.9, 0.42, 0.85); K.solid(-0.8, 0.4, 0.2, 0.2, 0.7); K.solid(0.9, 0.42, 0.2, 0.2, 0.7); });
  S(45.8, () => { barber(0.5); armLamp(-0.7, 1.2); });
  S(69.9, () => { // rice shop shut for the night but for its lamp, the day's sacks still out
    armLamp(0, 1.7); sacks(0.7); stack(-1.35, 5);
  });

  // lamplight on the people, from the same lamps
  for (const l of K.locals) {
    const w = [0, 0, 0], [x, y, z] = [l.pos[0], l.pos[1] + 1.2, l.pos[2]];
    for (const [a, b, c, r, g, bl, R] of K.lamps) { const d2 = (a - x) ** 2 + (b - y) ** 2 + (c - z) ** 2; if (d2 >= R * R) continue; const f = (1 - d2 / (R * R)) ** 2 * Math.min(1.6, 1 / (0.35 + 0.55 * d2)) * 0.42; w[0] += r * f; w[1] += g * f; w[2] += bl * f; }
    const m = Math.max(...w, 1e-6), k = Math.min(1, 0.75 / m); l.warm = w.map((e) => +(e * k).toFixed(3));
  }
  K.flush(group, 'mainroad');
  return {
    group, walkable: K.walkable(), lanes: [], tramTrack: null, crosswalks: [], signals: [], spawns: { pedestrians: [], vehicles: [] },
    colliders: K.colliders, anchors: {}, locals: K.locals,
    update(t) { K.uT.value = t; },
  };
}
