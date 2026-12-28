// The child's drawing, stroke by stroke: paper, sea and junk, the shop, the big tree, and uneven handwriting.
// Coordinates are the 1280x640 page space of child-map.js; the canvas covers PAGE at `k` pixels per unit.

export const PAGE = { x0: 0, y0: -20, w: 1280, h: 680 };

function seededRand(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

// Hand-printed letters: advance width and strokes, in units of the cap height (y up from the baseline, x-height 0.66).
const O = (cx, cy, rx, ry, a0 = 0, a1 = 360, n = 14) => Array.from({ length: n + 1 }, (_, i) => {
  const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180;
  return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry];
});
const GLYPHS = {
  T: [0.62, [[0, 0.97], [0.62, 1.02]], [[0.3, 0.98], [0.33, 0]]],
  U: [0.66, [[0.04, 1], [0.03, 0.3], [0.14, 0.04], [0.34, 0], [0.54, 0.08], [0.62, 0.34], [0.63, 1]]],
  D: [0.62, [[0.06, 1], [0.08, 0]], [[0.02, 0.97], [0.3, 0.99], [0.52, 0.84], [0.62, 0.52], [0.54, 0.18], [0.32, 0.02], [0.05, 0.02]]],
  M: [0.82, [[0, 0], [0.12, 1], [0.41, 0.3], [0.68, 1], [0.82, 0]]],
  7: [0.55, [[0, 0.95], [0.55, 1], [0.2, 0]], [[0.14, 0.52], [0.46, 0.55]]],
  a: [0.5, O(0.24, 0.3, 0.23, 0.31), [[0.47, 0.66], [0.48, 0.08], [0.55, 0]]],
  b: [0.5, [[0.04, 1.04], [0.05, 0]], O(0.27, 0.32, 0.22, 0.31)],
  d: [0.52, O(0.23, 0.31, 0.22, 0.31), [[0.47, 1.04], [0.48, 0]]],
  e: [0.5, [[0.03, 0.33], [0.47, 0.37], ...O(0.25, 0.33, 0.23, 0.32, 10, 325)]],
  f: [0.4, [[0.42, 0.98], [0.28, 1.03], [0.17, 0.9], [0.15, 0]], [[0, 0.62], [0.36, 0.65]]],
  g: [0.52, O(0.23, 0.36, 0.22, 0.3), [[0.46, 0.66], [0.48, -0.15], [0.36, -0.34], [0.1, -0.29]]],
  h: [0.48, [[0.03, 1.04], [0.05, 0]], [[0.05, 0.45], [0.2, 0.65], [0.38, 0.62], [0.45, 0.46], [0.46, 0]]],
  i: [0.14, [[0.06, 0.64], [0.08, 0]], [[0.06, 0.92], [0.08, 0.85]]],
  l: [0.16, [[0.05, 1.05], [0.07, 0.1], [0.15, 0]]],
  m: [0.72, [[0.03, 0.66], [0.04, 0]], [[0.04, 0.46], [0.18, 0.65], [0.31, 0.57], [0.35, 0.42], [0.35, 0]], [[0.35, 0.44], [0.5, 0.65], [0.64, 0.58], [0.69, 0.4], [0.7, 0]]],
  n: [0.48, [[0.03, 0.66], [0.05, 0]], [[0.05, 0.45], [0.2, 0.65], [0.38, 0.63], [0.45, 0.45], [0.46, 0]]],
  o: [0.5, O(0.25, 0.32, 0.23, 0.32)],
  p: [0.52, [[0.04, 0.66], [0.05, -0.36]], O(0.27, 0.33, 0.23, 0.31)],
  r: [0.36, [[0.04, 0.66], [0.05, 0]], [[0.05, 0.42], [0.18, 0.63], [0.36, 0.63]]],
  s: [0.44, [[0.42, 0.58], [0.26, 0.67], [0.08, 0.6], [0.07, 0.45], [0.22, 0.36], [0.39, 0.27], [0.4, 0.11], [0.24, 0], [0.04, 0.07]]],
  t: [0.36, [[0.14, 0.92], [0.16, 0.12], [0.24, 0], [0.36, 0.04]], [[0, 0.64], [0.34, 0.67]]],
  v: [0.46, [[0, 0.65], [0.22, 0], [0.46, 0.66]]],
  w: [0.72, [[0, 0.65], [0.17, 0], [0.36, 0.52], [0.53, 0], [0.72, 0.66]]],
  y: [0.46, [[0.02, 0.66], [0.24, 0.05]], [[0.46, 0.66], [0.2, -0.1], [0.06, -0.33]]],
  "'": [0.12, [[0.08, 1.02], [0.04, 0.8]]],
  ',': [0.14, [[0.09, 0.07], [0.02, -0.17]]],
};

export function drawMap(ctx, k, shape) {
  const rnd = seededRand(1723);
  ctx.setTransform(k, 0, 0, k, -PAGE.x0 * k, -PAGE.y0 * k);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const blot = (x, y, r, rgb, a, sq = 1) => {
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.save(); ctx.translate(x, y); ctx.scale(1, sq); ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill(); ctx.restore();
  };
  // slow noise along a line, -0.5..0.5
  const drift = (scale) => {
    const v = Array.from({ length: 64 }, () => rnd() - 0.5);
    return (s) => { const t = s / scale, i = Math.floor(t), u = (t - i) * (t - i) * (3 - 2 * (t - i)); return v[i & 63] * (1 - u) + v[(i + 1) & 63] * u; };
  };
  // one movement of the hand: a smooth curve through the points, wavering slowly, its width and weight swelling and thinning
  // with the pressure. Filled as a single shape, so that no joints show.
  const stroke = (pts, width, color, jit = 1.2, vary = 0.44, sharp = false) => {
    const line = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const b = pts[i], c = pts[i + 1], a = sharp ? b : pts[i - 1] || b, d = sharp ? c : pts[i + 2] || c;
      const n = Math.max(1, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / 1.6));
      for (let j = i ? 1 : 0; j <= n; j++) {
        const t = j / n;
        line.push([0, 1].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t)));
      }
    }
    if (line.length < 2) return;
    const wx = drift(11), wy = drift(11), press = drift(17), L = [], R = [];
    let len = 0;
    const q = line.map((p, i) => { if (i) len += Math.hypot(p[0] - line[i - 1][0], p[1] - line[i - 1][1]); return [p[0] + wx(len) * jit, p[1] + wy(len) * jit, len]; });
    q.forEach((p, i) => {
      const a = q[Math.max(0, i - 1)], b = q[Math.min(q.length - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
      const ends = Math.min(1, 0.7 + p[2] / 14, 0.55 + (len - p[2]) / 14);
      const w = width / 2 * ends * (1 + press(p[2]) * vary * 1.7);
      L.push([p[0] - dy / l * w, p[1] + dx / l * w]); R.push([p[0] + dy / l * w, p[1] - dx / l * w]);
    });
    const a = q[0], b = q[q.length - 1];
    const g = ctx.createLinearGradient(a[0], a[1], b[0] + 0.01, b[1] + 0.01), was = ctx.globalAlpha;
    for (let i = 0; i <= 4; i++) {
      ctx.globalAlpha = was * (0.72 + rnd() * 0.28); ctx.fillStyle = color;                  // let the canvas parse the colour
      const m = /^rgba\(([^)]*),([^,)]*)\)$/.exec(color);
      const rgb = m ? m[1] : [1, 3, 5].map((k) => parseInt(color.slice(k, k + 2), 16)).join(',');
      g.addColorStop(i / 4, `rgba(${rgb},${(m ? +m[2] : 1) * ctx.globalAlpha})`);
    }
    ctx.globalAlpha = was; ctx.fillStyle = g;
    ctx.beginPath();
    L.concat(R.reverse()).forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p)));
    ctx.closePath(); ctx.fill();
    for (const [p, w] of [[a, 0.33], [b, 0.26]]) { ctx.beginPath(); ctx.arc(p[0], p[1], width * w, 0, 7); ctx.fill(); }
  };
  // pencil: two light passes that do not quite agree
  const pencil = (pts, width, rgb, alpha = 0.7, jit = 1.6) => {
    stroke(pts, width * 1.15, `rgba(${rgb},${Math.min(1, alpha * 1.25)})`, jit * 0.7, 0.55);
    stroke(pts.map(([x, y]) => [x + (rnd() - 0.5) * jit, y + (rnd() - 0.5) * jit]), width * 0.6, `rgba(${rgb},${alpha * 0.45})`, jit * 1.4, 0.9);
  };
  const poly = (pts, color) => { ctx.fillStyle = color; ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p))); ctx.closePath(); ctx.fill(); };
  // crayon: short hatching strokes clipped to a shape
  const crayon = (pts, rgb, angle, gap, width) => {
    ctx.save(); ctx.beginPath();
    pts.forEach((p, i) => { const q = [p[0] + (rnd() - 0.5) * 9, p[1] + (rnd() - 0.5) * 7]; if (i) ctx.lineTo(...q); else ctx.moveTo(...q); });
    ctx.closePath(); ctx.clip();
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    const R = Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) / 2 + 4;
    const c = Math.cos(angle), s = Math.sin(angle);
    for (let d = -R; d < R; d += gap) {
      const t = (rnd() - 0.5) * 0.22, ct = Math.cos(angle + t), st = Math.sin(angle + t), e = d + (rnd() - 0.5) * gap;
      stroke([[cx - ct * R - s * e, cy - st * R + c * e], [cx + ct * R - s * e, cy + st * R + c * e]], width * (0.6 + rnd() * 0.9), `rgba(${rgb},${0.25 + rnd() * 0.55})`, 3.2);
    }
    ctx.restore();
  };

  // paper: warm cream, mottled and grubby, browner towards the edges
  ctx.fillStyle = '#d8d3c4'; ctx.fillRect(PAGE.x0, PAGE.y0, PAGE.w, PAGE.h);
  for (let i = 0; i < 260; i++) blot(rnd() * 1280, rnd() * 660 - 20, 30 + rnd() * 90, rnd() < 0.6 ? '128,112,76' : '236,230,210', 0.05 + rnd() * 0.1, 0.4 + rnd() * 0.6);
  for (let i = 0; i < 9000; i++) {
    ctx.fillStyle = rnd() < 0.6 ? `rgba(96,84,58,${0.05 + rnd() * 0.13})` : `rgba(248,244,228,${0.06 + rnd() * 0.14})`;
    ctx.fillRect(rnd() * 1280, rnd() * 660 - 20, 0.6 + rnd() * 1.8, 0.6 + rnd() * 1.4);
  }
  for (const path of [shape.TOP, shape.RIGHT, shape.BOTTOM, shape.LEFT]) {
    for (let i = 1; i < path.length; i++) {
      const [ax, ay] = path[i - 1], [bx, by] = path[i];
      const n = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / 14));
      for (let j = 0; j < n; j++) {
        const x = ax + (bx - ax) * j / n, y = ay + (by - ay) * j / n;
        blot(x, y, 24 + rnd() * 44, '104,86,54', 0.04 + rnd() * 0.08);
        if (rnd() < 0.3) blot(x + (rnd() - 0.5) * 24, y + (rnd() - 0.5) * 24, 6 + rnd() * 12, '86,66,40', 0.16 + rnd() * 0.2);
      }
    }
  }
  // cloudy stains: water and fingers, each a cluster of soft patches with a darker tide line in places
  for (const [x, y, r, a] of [[130, 120, 90, 0.07], [330, 545, 120, 0.05], [760, 90, 110, 0.05], [1120, 220, 100, 0.08], [1080, 560, 130, 0.08], [700, 590, 80, 0.05], [90, 470, 70, 0.09], [520, 420, 150, 0.035]]) {
    for (let i = 0; i < 26; i++) blot(x + (rnd() - 0.5) * r * 1.6, y + (rnd() - 0.5) * r, r * (0.15 + rnd() * 0.45), '116,96,62', a * (0.4 + rnd()), 0.5 + rnd() * 0.5);
    for (let i = 0; i < 40; i++) { const t = rnd() * 6.283; blot(x + Math.cos(t) * r * (0.75 + 0.1 * Math.sin(t * 5)), y + Math.sin(t) * r * 0.55, 3 + rnd() * 6, '112,90,56', a * 0.9 * rnd()); }
  }
  // the torn edge: brown, with pale fibres standing out of it
  for (const path of [shape.TOP, shape.RIGHT, shape.BOTTOM, shape.LEFT]) {
    for (let i = 1; i < path.length; i++) {
      const [ax, ay] = path[i - 1], [bx, by] = path[i], len = Math.hypot(bx - ax, by - ay);
      for (let u = 0; u < len; u += 1.6) {
        const x = ax + (bx - ax) * u / len, y = ay + (by - ay) * u / len;
        if (rnd() < 0.07) blot(x + (rnd() - 0.5) * 10, y + (rnd() - 0.5) * 10, 2 + rnd() * 9, '70,52,30', 0.1 + rnd() * 0.3);
        ctx.fillStyle = rnd() < 0.55 ? `rgba(240,232,212,${0.3 + rnd() * 0.5})` : `rgba(80,62,40,${0.2 + rnd() * 0.4})`;
        ctx.fillRect(x + (rnd() - 0.5) * 6, y + (rnd() - 0.5) * 6, 0.6 + rnd() * 1.6, 0.6 + rnd() * 1.6);
      }
    }
  }

  // everything the child drew goes on a layer of its own, so that the tooth of the paper can be taken out of it afterwards
  const sheet = ctx, layer = document.createElement('canvas');
  layer.width = sheet.canvas.width; layer.height = sheet.canvas.height;
  ctx = layer.getContext('2d');
  ctx.setTransform(k, 0, 0, k, -PAGE.x0 * k, -PAGE.y0 * k);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';

  // the sea: a grey-teal wash smeared about with the side of the hand, and a few wavy lines over it
  for (let i = 0; i < 70; i++) blot(70 + rnd() * 250 - (rnd() < 0.3 ? 20 : 0), 240 + rnd() * 190, 18 + rnd() * 46, '108,138,142', 0.05 + rnd() * 0.08, 0.3 + rnd() * 0.3);
  for (let i = 0; i < 170; i++) {
    const x = 56 + rnd() * 250, y = 230 + rnd() * 216;
    stroke([[x, y], [x + 16 + rnd() * 30, y + (rnd() - 0.5) * 5], [x + 40 + rnd() * 50, y + (rnd() - 0.5) * 7]], 3 + rnd() * 8, `rgba(${80 + rnd() * 30 | 0},132,142,${0.05 + rnd() * 0.11})`, 3, 0.8);
  }
  for (let row = 0; row < 14; row++) {
    const y = 232 + row * 16.5;
    let x = 60 + rnd() * 40;
    const end = 330 - Math.max(0, 60 - Math.abs(row - 4) * 14) + rnd() * 20 - (row > 9 ? (row - 9) * 34 : 0);
    while (x < end) {
      const len = 30 + rnd() * 70, pts = [];
      for (let u = 0; u <= len; u += 8) pts.push([x + u, y + Math.sin(u * 0.2 + row) * (row % 3 ? 2.2 : 4) + (rnd() - 0.5) * 2]);
      if (pts.length > 2) stroke(pts, 1.6 + rnd() * 1.4, `rgba(80,106,114,${0.22 + rnd() * 0.34})`, 1.5, 0.8);
      x += len + 8 + rnd() * 44;
    }
  }
  const coast = [[350, 196], [345, 218], [326, 240], [300, 262], [283, 292], [286, 318], [312, 336], [345, 350], [372, 366], [382, 384], [372, 402], [345, 420], [325, 446], [318, 470], [304, 497]];
  stroke(coast.map(([x, y]) => [x - 7, y + 1]), 10, 'rgba(84,118,128,0.3)', 3, 0.8);
  stroke(coast.map(([x, y]) => [x - 4, y]), 4, 'rgba(84,112,122,0.42)', 3, 0.9);
  stroke(coast, 2.9, 'rgba(52,66,68,0.92)', 1.8, 0.75);
  stroke([[56, 436], [96, 428], [128, 434], [156, 452], [188, 470], [204, 492], [236, 506], [256, 526], [262, 558], [252, 598]], 2.4, 'rgba(96,112,110,0.7)', 5);

  // the junk: two fan sails, their free edge scalloped out between the battens, and a dark hull
  const fan = (mast, leech, foot) => {
    const out = [...mast];
    for (let i = 1; i < leech.length; i++) {
      const [ax, ay] = leech[i - 1], [bx, by] = leech[i];
      out.push([ax, ay], [(ax + bx) / 2 + 6, (ay + by) / 2 - 3]);
    }
    return [...out, leech[leech.length - 1], ...foot];
  };
  const sails = [
    { pts: fan([[143, 272]], [[162, 272], [183, 283], [197, 301], [206, 334]], [[180, 337], [152, 339], [145, 310]]), from: [143, 273], ribs: [[186, 287], [198, 304], [204, 322]] },
    { pts: fan([[196, 242]], [[213, 244], [240, 258], [263, 280], [273, 304], [277, 327]], [[243, 335], [209, 342], [201, 298]]), from: [197, 243], ribs: [[236, 256], [259, 277], [272, 300], [276, 320]] },
  ];
  for (const { pts: sail, ribs } of sails) {
    poly(sail, 'rgba(150,62,40,0.55)');
    crayon(sail, '146,56,38', 1.45, 3.6, 3.4);
    crayon(sail, '112,40,30', 0.2, 9, 3);
    crayon(sail, '168,80,50', 1.1, 8, 4);
    ctx.globalCompositeOperation = 'destination-out';                                          // the battens are paper left bare
    ribs.forEach(([x, y], i) => { const lx = sail[0][0] - 4 + i * 2; stroke([[lx, y + 6], [(lx + x) / 2, (y + 6 + y) / 2 + 5], [x + 6, y]], 1.9, 'rgba(0,0,0,0.6)', 2.5, 0.8); });
    ctx.globalCompositeOperation = 'source-over';
    ribs.forEach(([x, y], i) => { const lx = sail[0][0] - 2 + i * 2; stroke([[lx, y + 9], [(lx + x) / 2, (y + 6 + y) / 2 + 8], [x + 4, y + 3]], 1.3, 'rgba(92,34,26,0.6)', 2, 0.8); });
    pencil([...sail, sail[0]], 1.6, '98,40,30', 0.62, 2.0);
  }
  stroke([[186, 232], [192, 344]], 2.4, '#3c3026'); stroke([[152, 262], [156, 344]], 2, '#3c3026'); stroke([[180, 236], [204, 238]], 2, '#3c3026');
  const hull = [[126, 335], [170, 342], [238, 346], [281, 341], [258, 366], [220, 370], [168, 364], [142, 355]];
  poly(hull, '#463a2c'); crayon(hull, '52,40,28', 0.05, 4, 3); stroke([...hull, hull[0]], 2.4, '#2c241c');
  stroke([[134, 346], [200, 353], [272, 350]], 2.2, '#b59a54');
  for (let i = 0; i < 6; i++) blot(155 + i * 19, 358, 3.4, '20,16,12', 0.9);
  stroke([[122, 374], [180, 380], [268, 376]], 2.4, 'rgba(70,96,108,0.8)', 3);

  // far hills, hatched
  const ridge = (pts) => {
    pencil(pts, 1.5, '82,88,82', 0.62, 2.2);
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1], [bx, by] = pts[i];
      for (let x = 0; x < bx - ax; x += 6.5) {
        const y = ay + (by - ay) * x / (bx - ax);
        pencil([[ax + x + rnd() * 4, y + rnd() * 3], [ax + x + 9 + rnd() * 9, y + 7 + rnd() * 16]], 1, '90,100,88', 0.34 + rnd() * 0.25, 1);
      }
    }
  };
  ridge([[366, 238], [386, 229], [402, 227], [420, 238], [441, 252]]);
  ridge([[548, 246], [574, 236], [604, 250], [634, 264], [672, 259], [702, 262], [728, 254], [750, 256], [762, 270]]);

  // Daddy's shop: three little houses, red roofs, a clock
  const red = '#8a4a3a', inkRgb = '70,64,56';
  const house = (x0, x1, top, bot, apex) => {
    poly([[x0, top], [x1, top], [x1, bot], [x0, bot]], 'rgba(226,218,196,0.95)');
    pencil([[x0, top - 3], [x0 + 1, bot + 2]], 1.8, inkRgb, 0.72); pencil([[x0 - 3, bot], [x1 + 3, bot + 1]], 1.8, inkRgb, 0.72);
    pencil([[x1, bot + 3], [x1 - 1, top - 2]], 1.8, inkRgb, 0.72);
    const roof = [[x0 - 7, top + 1], [(x0 + x1) / 2, apex], [x1 + 7, top + 2]];
    crayon(roof, '146,66,48', 1.0, 4.4, 2); pencil([...roof, roof[0]], 1.9, '128,58,44', 0.75);
  };
  house(429, 476, 271, 310, 254); house(558, 604, 279, 315, 263); house(479, 558, 259, 315, 238);
  for (const [x, y] of [[439, 281], [452, 281], [465, 282], [568, 289], [580, 289], [592, 290]]) stroke([[x, y], [x, y + 8]], 3.4, '#55626a');
  for (const [x, y] of [[489, 272], [489, 293], [545, 273], [545, 294]]) stroke([[x, y], [x, y + 9]], 5, '#55626a');
  pencil([[444, 310], [444, 297], [460, 297], [460, 310]], 1.6, inkRgb, 0.7); pencil([[573, 315], [573, 302], [588, 302], [588, 315]], 1.6, inkRgb, 0.7);
  pencil([[506, 315], [506, 297], [529, 297], [529, 315]], 1.8, inkRgb, 0.75);
  pencil(O(516, 277, 16, 15, -20, 372, 22), 2.6, '36,32,28', 0.85); pencil([[516, 266], [516, 277], [526, 282]], 2.4, '36,32,28', 0.85, 1);
  pencil([[655, 214], [642, 210]], 1.7, inkRgb, 0.75); pencil([[655, 214], [644, 222]], 1.7, inkRgb, 0.75);
  pencil([[655, 214], [636, 229], [600, 233], [558, 243]], 1.7, inkRgb, 0.75);
  pencil([[568, 234], [558, 243], [572, 245]], 1.7, inkRgb, 0.75);

  // twelve footprints from the river to the tree
  const feet = [[377, 355], [392, 360], [417, 382], [431, 386], [458, 371], [471, 373], [499, 387], [513, 388], [540, 368], [553, 363], [582, 377], [594, 374],
    [628, 352], [640, 347], [662, 367], [676, 364], [704, 350], [716, 348], [745, 369], [759, 372], [786, 358], [798, 362], [826, 382], [839, 387]];
  feet.forEach(([x, y], i) => {
    const a = (i % 2 ? 0.25 : 0.05) + (rnd() - 0.5) * 0.3;
    ctx.fillStyle = `rgba(70,68,60,${0.62 + rnd() * 0.2})`;
    ctx.beginPath(); ctx.ellipse(x, y, 7.2, 4.4, a, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.ellipse(x - 9 * Math.cos(a), y - 9 * Math.sin(a), 3.4, 3.2, a, 0, 7); ctx.fill();
  });
  stroke([[855, 369], [885, 405]], 6.5, '#7e3027', 2); stroke([[882, 370], [856, 406]], 6.5, '#7e3027', 2);

  // the banyan: bundled trunk, spreading roots, hanging roots and a scribbled crown
  stroke([[640, 340], [830, 344], [1000, 352], [1180, 362]], 1.4, 'rgba(90,100,82,0.45)', 2);
  poly([[906, 290], [937, 288], [942, 372], [964, 408], [884, 410], [900, 370]], 'rgba(118,84,58,0.2)');
  for (const [x0, x1, x2] of [[906, 902, 866], [912, 911, 892], [919, 917, 912], [925, 926, 934], [931, 934, 956], [937, 941, 978], [909, 906, 852], [922, 920, 898], [928, 931, 944], [934, 937, 962]]) {
    const dx = (rnd() - 0.5) * 5;
    stroke([[x0 + dx, 284 + rnd() * 16], [x1 + dx * 0.4, 340 + rnd() * 20], [x1, 376], [(x1 + x2) / 2, 397], [x2, 412 - rnd() * 6]], 1.6 + rnd() * 3, `rgba(${76 + rnd() * 30 | 0},${46 + rnd() * 20 | 0},32,${0.55 + rnd() * 0.4})`, 4, 0.9);
  }
  stroke([[914, 300], [884, 262]], 5, '#5d4030'); stroke([[928, 296], [962, 258]], 5, '#5d4030'); stroke([[920, 292], [918, 236]], 5, '#5d4030');
  stroke([[846, 412], [890, 409], [940, 414], [996, 410]], 2, 'rgba(80,66,48,0.8)', 3);
  const crown = (a, r) => {
    const lump = 1 + 0.13 * Math.sin(a * 6 + 1) + 0.08 * Math.sin(a * 11);
    return [921 + Math.cos(a) * r * 106 * lump, 259 + Math.sin(a) * r * 46 * lump];
  };
  for (let i = 0; i < 70; i++) { const [x, y] = crown(rnd() * 6.283, Math.sqrt(rnd()) * 0.9); blot(x, y, 14 + rnd() * 22, '96,108,70', 0.1 + rnd() * 0.12, 0.7); }
  for (let i = 0; i < 90; i++) { const [x, y] = crown(rnd() * 6.283, Math.sqrt(rnd()) * 0.95), dx = 8 + rnd() * 14; stroke([[x - dx, y + 3], [x, y - 2], [x + dx, y + rnd() * 6]], 4 + rnd() * 8, `rgba(96,110,68,${0.07 + rnd() * 0.12})`, 4, 0.9); }
  // loose loops of the crayon going round and round, thickest inside
  for (let i = 0; i < 520; i++) {
    const [x, y] = crown(rnd() * 6.283, Math.sqrt(rnd()) * (i < 80 ? 1.08 : 0.98));
    const r = 3.5 + rnd() * 8, a0 = rnd() * 6.283, sweep = 3 + rnd() * 3.6;
    const shade = y > 268 ? -22 : -6;
    const pts = Array.from({ length: 8 }, (_, k) => { const t = a0 + sweep * k / 7; return [x + Math.cos(t) * r * 1.2, y + Math.sin(t) * r * 0.8]; });
    stroke(pts, 1.2 + rnd() * 1.3, `rgba(${112 + shade + rnd() * 36 | 0},${130 + shade + rnd() * 36 | 0},${86 + rnd() * 24 | 0},${0.22 + rnd() * 0.4})`, 2);
  }
  for (let i = 0; i < 520; i++) {
    const [x, y] = crown(rnd() * 6.283, Math.sqrt(rnd()));
    const t = -1 + (rnd() - 0.5) * 1.6, l = 6 + rnd() * 12;
    stroke([[x, y], [x + Math.cos(t) * l, y + Math.sin(t) * l]], 1.8, `rgba(${78 + rnd() * 50 | 0},${92 + rnd() * 50 | 0},${56 + rnd() * 24 | 0},${0.3 + rnd() * 0.36})`, 2.6);
  }
  for (const [x, y0, y1] of [[836, 280, 340], [853, 286, 312], [871, 296, 372], [953, 298, 352], [966, 294, 330], [990, 284, 346]]) stroke([[x, y0], [x + 2, y1]], 1.5, 'rgba(84,62,44,0.8)', 1.6);

  // a father and a child holding hands
  pencil(O(1015, 359, 9, 9.5, -30, 380, 12), 2.1, inkRgb, 0.8);
  pencil([[1015, 368], [1017, 394], [1003, 417]], 2.1, inkRgb, 0.8); pencil([[1017, 394], [1029, 416]], 2.1, inkRgb, 0.8);
  pencil([[994, 390], [1015, 376], [1038, 390]], 2, inkRgb, 0.8);
  pencil(O(1051, 378, 6.5, 7, 20, 420, 10), 1.9, '132,58,46', 0.85);
  poly([[1051, 388], [1041, 408], [1062, 408]], 'rgba(138,63,48,0.2)'); pencil([[1051, 386], [1040, 408], [1062, 409], [1051, 386]], 1.8, '132,58,46', 0.8);
  pencil([[1037, 390], [1051, 394], [1066, 383]], 1.7, '132,58,46', 0.8); pencil([[1046, 408], [1045, 419]], 1.7, inkRgb, 0.75); pencil([[1057, 408], [1058, 419]], 1.7, inkRgb, 0.75);

  // handwriting: each word is fitted to its own box; every letter has its own size, lean, height, shape and pressure
  const word = (text, x0, y0, x1, y1, cap, width) => {
    const gap = 0.14;
    const total = [...text].reduce((s, ch) => s + GLYPHS[ch][0] + gap, -gap);
    const sx = (x1 - x0) / total;
    let u = 0;
    for (const ch of text) {
      const [adv, ...strokes] = GLYPHS[ch];
      const bx = x0 + u * sx + (rnd() - 0.5) * sx * 0.09, by = y0 + (y1 - y0) * (u / total) + (rnd() - 0.5) * cap * 0.26;
      const size = cap * (0.82 + rnd() * 0.34), wide = sx * (0.86 + rnd() * 0.26);
      const lean = (rnd() - 0.42) * 0.36, turn = (rnd() - 0.5) * 0.2 + (y1 - y0) / (x1 - x0);
      const heavy = 0.72 + rnd() * 0.42;
      for (const raw of strokes) {
        const pts = raw.map(([gx, gy]) => {
          const X = (gx + gy * lean * 0.5) * wide + (rnd() - 0.5) * cap * 0.03;
          return [bx + X, by - gy * size + X * turn + (rnd() - 0.5) * cap * 0.03];
        });
        const sharp = 'MvwT7'.includes(ch) || (ch === 'y' && raw.length === 2);
        stroke(pts, width * 0.93 * heavy, `rgba(30,28,26,${0.9 + rnd() * 0.1})`, width * 0.2, 0.55, sharp);
        stroke(pts, width * 0.3, 'rgba(30,28,26,0.55)', width * 0.7, 0.9, sharp);
      }
      u += adv + gap;
    }
  };
  word('Twelve', 222, 130, 424, 146, 41, 6.2); word('steps', 452, 153, 620, 148, 39, 6.2); word('from', 658, 166, 786, 167, 40, 6.2);
  word('the', 818, 166, 884, 170, 38, 5.8); word('sea', 932, 179, 1030, 175, 34, 5.8);
  word("Daddy's", 409, 210, 530, 218, 24, 4.2); word('shop', 548, 217, 619, 215, 23, 4.2);
  word('Under', 399, 485, 583, 497, 46, 6.4); word('the', 624, 481, 700, 484, 41, 6.2); word('big', 732, 490, 810, 491, 41, 6.2);
  word('tree', 854, 490, 963, 498, 40, 6);
  word('Mei,', 887, 560, 989, 570, 31, 4.4); word('age', 1006, 569, 1072, 572, 30, 4.2); word('7', 1092, 563, 1111, 563, 34, 4.2);

  // the grain of the paper shows through the wax and graphite
  // the paper's tooth shows through whatever was drawn: crayon and pencil catch on the high spots only
  const N = 256, tile = document.createElement('canvas'); tile.width = tile.height = N;
  const t = tile.getContext('2d'), img = t.createImageData(N, N), cells = Array.from({ length: 128 * 128 }, () => rnd());
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const n = (cells[(y >> 1) * 128 + (x >> 1)] + cells[(((y + 1) >> 1) & 127) * 128 + (((x + 1) >> 1) & 127)] + rnd()) / 3;
    img.data[(y * N + x) * 4 + 3] = 8 + Math.max(0, n - 0.57) * 400;
  }
  t.putImageData(img, 0, 0);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = ctx.createPattern(tile, 'repeat'); ctx.fillRect(0, 0, layer.width, layer.height);
  ctx = sheet;
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'multiply'; ctx.drawImage(layer, 0, 0); ctx.restore();
  stroke([[134, 346], [200, 353], [272, 350]], 2, 'rgba(178,150,84,0.8)', 2);                  // the gold line on the hull

  // folds: ink and colour are rubbed off the ridge, the paper is bruised pale on one lip and grimed beside it
  for (const { path, amp } of shape.CREASES) {
    const strong = Math.min(1, Math.abs(amp) / 0.0014), wear = drift(23);
    for (let i = 1; i < path.length; i++) {
      const [ax, ay] = path[i - 1], [bx, by] = path[i], len = Math.hypot(bx - ax, by - ay), nx = -(by - ay) / len, ny = (bx - ax) / len;
      for (let u = 0; u < len; u += 1.3) {
        const x = ax + (bx - ax) * u / len, y = ay + (by - ay) * u / len, w = 0.55 + wear(u + i * 17);
        if (rnd() < 0.85 * w) blot(x + (rnd() - 0.5) * 2.4, y + (rnd() - 0.5) * 2.4, 1.1 + rnd() * 2.2 * strong, '226,219,200', (0.35 + rnd() * 0.6) * strong * w);
        if (rnd() < 0.22) blot(x + (rnd() - 0.5) * 12, y + (rnd() - 0.5) * 12, 2 + rnd() * 5, '92,76,50', 0.07 + rnd() * 0.14);
      }
      stroke([[ax, ay], [bx, by]], 0.9 + 1.2 * strong, `rgba(246,240,224,${0.65 * strong * Math.max(0.2, 0.6 + wear(i * 31))})`, 1, 0.9);
    }
  }
  for (let i = 0; i < 16000; i++) {
    ctx.fillStyle = rnd() < 0.55 ? `rgba(66,54,34,${0.04 + rnd() * 0.15})` : `rgba(250,246,232,${0.04 + rnd() * 0.12})`;
    ctx.fillRect(70 + rnd() * 1040, 20 + rnd() * 600, 0.5 + rnd() * 1.3, 0.5 + rnd() * 1.3);
  }
}
