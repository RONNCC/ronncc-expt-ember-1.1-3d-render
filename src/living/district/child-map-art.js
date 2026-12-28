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
  // a polyline drawn by an unsteady hand: resampled, nudged, and pressed unevenly
  const stroke = (pts, width, color, jit = 1.2, vary = 0.44) => {
    ctx.strokeStyle = color;
    let prev = null;
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1], [bx, by] = pts[i];
      const n = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / 7));
      for (let j = prev ? 1 : 0; j <= n; j++) {
        const q = [ax + (bx - ax) * j / n + (rnd() - 0.5) * jit, ay + (by - ay) * j / n + (rnd() - 0.5) * jit];
        if (prev) {
          ctx.lineWidth = width * (1 - vary / 2 + rnd() * vary);
          ctx.beginPath(); ctx.moveTo(...prev); ctx.lineTo(...q); ctx.stroke();
        }
        prev = q;
      }
    }
  };
  // pencil: two light passes that do not quite agree, pressed unevenly and lifted now and then
  const pencil = (pts, width, rgb, alpha = 0.7, jit = 1.6) => {
    for (let pass = 0; pass < 2; pass++) {
      const ox = (rnd() - 0.5) * jit * pass * 2, oy = (rnd() - 0.5) * jit * pass * 2;
      let prev = null, press = 0.8;
      for (let i = 1; i < pts.length; i++) {
        const [ax, ay] = pts[i - 1], [bx, by] = pts[i];
        const len = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.round(len / 6));
        const bow = (rnd() - 0.5) * Math.min(5, len * 0.07), nx = -(by - ay) / (len || 1), ny = (bx - ax) / (len || 1);
        for (let j = prev ? 1 : 0; j <= n; j++) {
          const u = j / n, b = Math.sin(u * Math.PI) * bow;
          const q = [ax + (bx - ax) * u + nx * b + ox + (rnd() - 0.5) * jit * 0.6, ay + (by - ay) * u + ny * b + oy + (rnd() - 0.5) * jit * 0.6];
          if (prev && rnd() > (pass ? 0.3 : 0.04)) {
            press = Math.max(0.35, Math.min(1, press + (rnd() - 0.5) * 0.4));
            ctx.strokeStyle = `rgba(${rgb},${alpha * press * (pass ? 0.6 : 1)})`;
            ctx.lineWidth = width * (0.6 + press * 0.55);
            ctx.beginPath(); ctx.moveTo(...prev); ctx.lineTo(...q); ctx.stroke();
          }
          prev = q;
        }
      }
    }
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
    ctx.fillStyle = rnd() < 0.6 ? `rgba(96,84,58,${0.08 + rnd() * 0.22})` : `rgba(248,244,228,${0.1 + rnd() * 0.25})`;
    ctx.fillRect(rnd() * 1280, rnd() * 660 - 20, 0.6 + rnd() * 1.8, 0.6 + rnd() * 1.4);
  }
  for (const path of [shape.TOP, shape.RIGHT, shape.BOTTOM, shape.LEFT]) {
    for (let i = 1; i < path.length; i++) {
      const [ax, ay] = path[i - 1], [bx, by] = path[i];
      const n = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / 14));
      for (let j = 0; j < n; j++) {
        const x = ax + (bx - ax) * j / n, y = ay + (by - ay) * j / n;
        blot(x, y, 34 + rnd() * 40, '104,86,54', 0.09 + rnd() * 0.1);
        if (rnd() < 0.3) blot(x + (rnd() - 0.5) * 24, y + (rnd() - 0.5) * 24, 6 + rnd() * 12, '86,66,40', 0.16 + rnd() * 0.2);
      }
    }
  }
  // folds: a soft shade on one side of each crease, a thin worn line on the fold itself
  const line = (path, dx, dy, width, color) => {
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath();
    path.forEach(([x, y], i) => (i ? ctx.lineTo(x + dx, y + dy) : ctx.moveTo(x + dx, y + dy))); ctx.stroke();
  };
  for (const [path, h] of shape.CREASES) {
    const side = h > 0 ? 1 : -1;
    for (const [w, off, a] of [[34, 12, 0.036], [20, 7, 0.052], [9, 3.5, 0.078]]) line(path, off * side, off * 0.8, w, `rgba(104,96,76,${a})`);
    line(path, -5 * side, -4, 10, 'rgba(246,242,228,0.10)');
    for (let i = 1; i < path.length; i++) {
      const [ax, ay] = path[i - 1], [bx, by] = path[i];
      for (let u = 0; u < 1; u += 0.14) {
        line([[ax + (bx - ax) * u, ay + (by - ay) * u], [ax + (bx - ax) * (u + 0.14), ay + (by - ay) * (u + 0.14)]],
          0, 0, 1 + rnd() * 1.4, `rgba(250,247,234,${0.08 + rnd() * 0.3})`);
        if (rnd() < 0.3) blot(ax + (bx - ax) * u, ay + (by - ay) * u, 4 + rnd() * 9, '110,92,60', 0.08 + rnd() * 0.14);
      }
    }
  }

  // the sea: pale blue scribbles, the coast, and a little river mouth
  for (let i = 0; i < 26; i++) blot(100 + rnd() * 220, 250 + rnd() * 200, 40 + rnd() * 60, '122,142,150', 0.1, 0.45);
  for (let i = 0; i < 230; i++) {
    const x = 66 + rnd() * 240, y = 224 + rnd() * 240;
    stroke([[x, y], [x + 22 + rnd() * 48, y + (rnd() - 0.5) * 6]], 3 + rnd() * 4, `rgba(112,142,158,${0.07 + rnd() * 0.14})`, 2);
  }
  for (let row = 0; row < 17; row++) {
    const y = 226 + row * 14.5;
    let x = 62 + rnd() * 26;
    const end = 340 - Math.max(0, 60 - Math.abs(row - 5) * 14) + rnd() * 24 - (row > 12 ? (row - 12) * 34 : 0);
    while (x < end) {
      const len = 24 + rnd() * 60;
      const pts = [];
      for (let u = 0; u <= len; u += 9) pts.push([x + u, y + Math.sin(u * 0.19 + row) * 3.2 + (rnd() - 0.5) * 2]);
      if (pts.length > 1) stroke(pts, 1.7 + rnd() * 1.2, `rgba(104,116,116,${0.28 + rnd() * 0.3})`, 1);
      x += len + 5 + rnd() * 26;
    }
  }
  const coast = [[350, 196], [345, 218], [326, 240], [300, 262], [283, 292], [286, 318], [312, 336], [345, 350], [372, 366], [382, 384], [372, 402], [345, 420], [325, 446], [318, 470], [304, 497]];
  stroke(coast.map(([x, y]) => [x - 9, y + 1]), 6, 'rgba(128,146,150,0.4)', 2);
  stroke(coast, 3, '#66726f', 2.4);
  stroke([[56, 436], [96, 428], [128, 434], [156, 452], [188, 470], [204, 492], [236, 506], [256, 526], [262, 558], [252, 598]], 2.4, 'rgba(96,112,110,0.7)', 5);

  // the junk: two ribbed red sails and a dark hull
  const sailA = [[138, 274], [160, 268], [189, 270], [197, 298], [206, 336], [176, 334], [150, 337], [142, 306]];
  const sailB = [[197, 237], [224, 240], [246, 248], [263, 262], [272, 296], [270, 337], [240, 334], [206, 338], [203, 290]];
  for (const sail of [sailA, sailB]) {
    poly(sail, 'rgba(190,108,78,0.26)');
    crayon(sail, '192,96,68', 1.42, 3.8, 3.4);
    crayon(sail, '174,82,58', 0.22, 10, 3);
    for (let i = 0; i < 2; i++) poly(sail.map(([x, y]) => [x + (rnd() - 0.5) * 12, y + (rnd() - 0.5) * 9]), 'rgba(188,110,84,0.09)');   // smudged by a small hand
    for (let i = 0; i < 34; i++) {
      const k = rnd() * (sail.length - 1) | 0, t = rnd(), x = sail[k][0] + (sail[k + 1][0] - sail[k][0]) * t, y = sail[k][1] + (sail[k + 1][1] - sail[k][1]) * t;
      stroke([[x - 5, y + (rnd() - 0.5) * 7], [x + 3 + rnd() * 7, y + (rnd() - 0.5) * 7]], 1 + rnd() * 2, `rgba(172,78,52,${0.18 + rnd() * 0.3})`, 2);
    }
    pencil([...sail, sail[0]], 1.8, '110,50,38', 0.6, 2.4);
  }
  for (const y of [286, 302, 318]) stroke([[141, y - 3], [202, y + 2]], 1.8, 'rgba(222,196,160,0.62)', 2.4);
  for (const y of [256, 274, 294, 314]) stroke([[200, y - 3], [270, y + 4]], 1.8, 'rgba(222,196,160,0.62)', 2.4);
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
  poly([[905, 290], [938, 288], [944, 372], [968, 410], [880, 412], [900, 370]], 'rgba(112,78,56,0.62)');
  for (const [x0, x1, x2] of [[906, 902, 866], [912, 911, 892], [919, 917, 912], [925, 926, 934], [931, 934, 956], [937, 941, 978], [909, 906, 852]]) {
    stroke([[x0, 288], [x1, 372], [(x1 + x2) / 2, 396], [x2, 411]], 3.8, '#5d4030', 2.2);
  }
  stroke([[914, 300], [884, 262]], 5, '#5d4030'); stroke([[928, 296], [962, 258]], 5, '#5d4030'); stroke([[920, 292], [918, 236]], 5, '#5d4030');
  stroke([[846, 412], [890, 409], [940, 414], [996, 410]], 2, 'rgba(80,66,48,0.8)', 3);
  const crown = (a, r) => {
    const lump = 1 + 0.13 * Math.sin(a * 6 + 1) + 0.08 * Math.sin(a * 11);
    return [921 + Math.cos(a) * r * 106 * lump, 259 + Math.sin(a) * r * 46 * lump];
  };
  for (let i = 0; i < 70; i++) { const [x, y] = crown(rnd() * 6.283, Math.sqrt(rnd()) * 0.9); blot(x, y, 14 + rnd() * 20, '112,126,88', 0.1 + rnd() * 0.1, 0.7); }
  // loose loops of the crayon going round and round, thickest inside
  for (let i = 0; i < 520; i++) {
    const [x, y] = crown(rnd() * 6.283, Math.sqrt(rnd()) * (i < 80 ? 1.08 : 0.98));
    const r = 3.5 + rnd() * 8, a0 = rnd() * 6.283, sweep = 3 + rnd() * 3.6;
    const shade = y > 268 ? 0 : 16;
    const pts = Array.from({ length: 8 }, (_, k) => { const t = a0 + sweep * k / 7; return [x + Math.cos(t) * r * 1.2, y + Math.sin(t) * r * 0.8]; });
    stroke(pts, 1.2 + rnd() * 1.3, `rgba(${90 + shade + rnd() * 34 | 0},${108 + shade + rnd() * 34 | 0},${72 + rnd() * 22 | 0},${0.26 + rnd() * 0.42})`, 2);
  }
  for (let i = 0; i < 520; i++) {
    const [x, y] = crown(rnd() * 6.283, Math.sqrt(rnd()));
    const t = -1 + (rnd() - 0.5) * 1.6, l = 6 + rnd() * 12;
    stroke([[x, y], [x + Math.cos(t) * l, y + Math.sin(t) * l]], 1.8, `rgba(${76 + rnd() * 50 | 0},${94 + rnd() * 50 | 0},${64 + rnd() * 24 | 0},${0.3 + rnd() * 0.36})`, 2.6);
  }
  for (const [x, y0, y1] of [[836, 280, 340], [853, 286, 312], [871, 296, 372], [953, 298, 352], [966, 294, 330], [990, 284, 346]]) stroke([[x, y0], [x + 2, y1]], 1.5, 'rgba(84,62,44,0.8)', 1.6);

  // a father and a child holding hands
  pencil(O(1015, 359, 9, 9.5, -30, 380, 12), 2.1, inkRgb, 0.8);
  pencil([[1015, 368], [1017, 394], [1003, 417]], 2.1, inkRgb, 0.8); pencil([[1017, 394], [1029, 416]], 2.1, inkRgb, 0.8);
  pencil([[994, 390], [1015, 376], [1038, 390]], 2, inkRgb, 0.8);
  pencil(O(1051, 378, 6.5, 7, 20, 420, 10), 1.9, '132,58,46', 0.85);
  poly([[1051, 388], [1041, 408], [1062, 408]], 'rgba(138,63,48,0.2)'); pencil([[1051, 386], [1040, 408], [1062, 409], [1051, 386]], 1.8, '132,58,46', 0.8);
  pencil([[1037, 390], [1051, 394], [1066, 383]], 1.7, '132,58,46', 0.8); pencil([[1046, 408], [1045, 419]], 1.7, inkRgb, 0.75); pencil([[1057, 408], [1058, 419]], 1.7, inkRgb, 0.75);

  // a hand rounds its corners: put a smooth curve through a letter's points (Catmull-Rom)
  const round = (p) => (p.length < 3 ? p : p.flatMap((b, i) => {
    const c = p[i + 1];
    if (!c) return [b];
    const a = p[i - 1] || b, d = p[i + 2] || c;
    return [0, 0.34, 0.67].map((t) => [0, 1].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t)));
  }));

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
        const s = 'MvwyT7fr'.includes(ch) ? raw : round(raw);
        const pts = s.map(([gx, gy]) => {
          const X = (gx + gy * lean * 0.5) * wide + (rnd() - 0.5) * cap * 0.03;
          return [bx + X, by - gy * size + X * turn + (rnd() - 0.5) * cap * 0.03];
        });
        stroke(pts, width * 0.68 * heavy, `rgba(52,45,37,${0.6 + rnd() * 0.3})`, width * 0.1, 0.14);
        pencil(pts, width * 0.24, '52,45,37', 0.45, 2.2);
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
  for (let i = 0; i < 16000; i++) {
    ctx.fillStyle = `rgba(214,208,192,${0.2 + rnd() * 0.45})`;
    ctx.fillRect(70 + rnd() * 1040, 120 + rnd() * 450, 0.7 + rnd() * 1.6, 0.6 + rnd() * 1.2);
  }
}
