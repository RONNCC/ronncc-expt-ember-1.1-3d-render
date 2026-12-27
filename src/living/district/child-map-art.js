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
  const stroke = (pts, width, color, jit = 1.2) => {
    ctx.strokeStyle = color;
    let prev = null;
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1], [bx, by] = pts[i];
      const n = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / 7));
      for (let j = prev ? 1 : 0; j <= n; j++) {
        const q = [ax + (bx - ax) * j / n + (rnd() - 0.5) * jit, ay + (by - ay) * j / n + (rnd() - 0.5) * jit];
        if (prev) {
          ctx.lineWidth = width * (0.78 + rnd() * 0.44);
          ctx.beginPath(); ctx.moveTo(...prev); ctx.lineTo(...q); ctx.stroke();
        }
        prev = q;
      }
    }
  };
  const poly = (pts, color) => { ctx.fillStyle = color; ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p))); ctx.closePath(); ctx.fill(); };
  // crayon: short hatching strokes clipped to a shape
  const crayon = (pts, rgb, angle, gap, width) => {
    ctx.save(); ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p))); ctx.closePath(); ctx.clip();
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    const R = Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) / 2 + 4;
    const c = Math.cos(angle), s = Math.sin(angle);
    for (let d = -R; d < R; d += gap) {
      stroke([[cx - c * R - s * d, cy - s * R + c * d], [cx + c * R - s * d, cy + s * R + c * d]], width, `rgba(${rgb},${0.55 + rnd() * 0.4})`, 2.4);
    }
    ctx.restore();
  };

  // paper: warm cream, mottled and grubby, browner towards the edges
  ctx.fillStyle = '#d3cbb4'; ctx.fillRect(PAGE.x0, PAGE.y0, PAGE.w, PAGE.h);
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
        blot(x, y, 34 + rnd() * 40, '96,74,40', 0.13 + rnd() * 0.12);
        if (rnd() < 0.3) blot(x + (rnd() - 0.5) * 24, y + (rnd() - 0.5) * 24, 6 + rnd() * 12, '74,52,28', 0.22 + rnd() * 0.25);
      }
    }
  }
  // folds: one side of each crease has worn pale, the other has collected grime
  for (const [path, h] of shape.CREASES) {
    const s = h > 0 ? 1 : -1;
    stroke(path.map(([x, y]) => [x + 2.5 * s, y + 2]), 4, 'rgba(96,82,56,0.30)', 1.6);
    stroke(path.map(([x, y]) => [x - 1.5 * s, y - 1]), 2.6, 'rgba(250,246,228,0.55)', 1.6);
    for (let i = 1; i < path.length; i++) for (let j = 0; j < 6; j++) {
      const u = rnd(), [ax, ay] = path[i - 1], [bx, by] = path[i];
      blot(ax + (bx - ax) * u, ay + (by - ay) * u, 5 + rnd() * 12, '110,88,52', 0.14 + rnd() * 0.18);
    }
  }

  // the sea: pale blue scribbles, the coast, and a little river mouth
  for (let i = 0; i < 26; i++) blot(100 + rnd() * 220, 250 + rnd() * 200, 40 + rnd() * 60, '112,146,160', 0.12, 0.45);
  for (let row = 0; row < 17; row++) {
    const y = 226 + row * 14.5;
    let x = 62 + rnd() * 26;
    const end = 340 - Math.max(0, 60 - Math.abs(row - 5) * 14) + rnd() * 24 - (row > 12 ? (row - 12) * 34 : 0);
    while (x < end) {
      const len = 24 + rnd() * 60;
      const pts = [];
      for (let u = 0; u <= len; u += 9) pts.push([x + u, y + Math.sin(u * 0.19 + row) * 3.2 + (rnd() - 0.5) * 2]);
      if (pts.length > 1) stroke(pts, 1.7 + rnd() * 1.2, `rgba(84,112,124,${0.35 + rnd() * 0.35})`, 1);
      x += len + 5 + rnd() * 26;
    }
  }
  const coast = [[350, 196], [345, 218], [326, 240], [300, 262], [283, 292], [286, 318], [312, 336], [345, 350], [372, 366], [382, 384], [372, 402], [345, 420], [325, 446], [318, 470], [304, 497]];
  stroke(coast.map(([x, y]) => [x - 9, y + 1]), 6, 'rgba(116,150,164,0.45)', 2);
  stroke(coast, 3.6, '#4a5f68', 2.4);
  stroke([[56, 436], [96, 428], [128, 434], [156, 452], [188, 470], [204, 492], [236, 506], [256, 526], [262, 558], [252, 598]], 2.4, 'rgba(96,112,110,0.7)', 5);

  // the junk: two ribbed red sails and a dark hull
  const sailA = [[138, 274], [160, 268], [189, 270], [197, 298], [206, 336], [176, 334], [150, 337], [142, 306]];
  const sailB = [[197, 237], [224, 240], [246, 248], [263, 262], [272, 296], [270, 337], [240, 334], [206, 338], [203, 290]];
  for (const sail of [sailA, sailB]) {
    poly(sail, 'rgba(150,72,50,0.62)');
    crayon(sail, '138,54,38', 1.42, 4.2, 2.6);
    stroke([...sail, sail[0]], 2.2, '#6b3427', 1.6);
  }
  for (const y of [286, 302, 318]) stroke([[141, y - 3], [202, y + 2]], 1.8, 'rgba(222,196,160,0.8)', 1);
  for (const y of [256, 274, 294, 314]) stroke([[200, y - 3], [270, y + 4]], 1.8, 'rgba(222,196,160,0.8)', 1);
  stroke([[186, 232], [192, 344]], 2.4, '#3c3026'); stroke([[152, 262], [156, 344]], 2, '#3c3026'); stroke([[180, 236], [204, 238]], 2, '#3c3026');
  const hull = [[126, 335], [170, 342], [238, 346], [281, 341], [258, 366], [220, 370], [168, 364], [142, 355]];
  poly(hull, '#463a2c'); crayon(hull, '52,40,28', 0.05, 4, 3); stroke([...hull, hull[0]], 2.4, '#2c241c');
  stroke([[134, 346], [200, 353], [272, 350]], 2.2, '#b59a54');
  for (let i = 0; i < 6; i++) blot(155 + i * 19, 358, 3.4, '20,16,12', 0.9);
  stroke([[122, 374], [180, 380], [268, 376]], 2.4, 'rgba(70,96,108,0.8)', 3);

  // far hills, hatched
  const ridge = (pts) => {
    stroke(pts, 1.8, 'rgba(80,88,80,0.8)', 1.4);
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1], [bx, by] = pts[i];
      for (let x = 0; x < bx - ax; x += 6.5) {
        const y = ay + (by - ay) * x / (bx - ax);
        stroke([[ax + x, y + 1], [ax + x + 9 + rnd() * 6, y + 9 + rnd() * 12]], 1.1, 'rgba(84,100,82,0.62)', 1);
      }
    }
  };
  ridge([[366, 238], [386, 229], [402, 227], [420, 238], [441, 252]]);
  ridge([[548, 246], [574, 236], [604, 250], [634, 264], [672, 259], [702, 262], [728, 254], [750, 256], [762, 270]]);

  // Daddy's shop: three little houses, red roofs, a clock
  const ink = '#2f2a24', red = '#8a3f30';
  const house = (x0, x1, top, bot, apex) => {
    poly([[x0, top], [x1, top], [x1, bot], [x0, bot]], 'rgba(226,218,196,0.95)');
    stroke([[x0, top], [x0 + 1, bot], [x1, bot + 1], [x1 - 1, top]], 2.3, ink);
    const roof = [[x0 - 7, top + 1], [(x0 + x1) / 2, apex], [x1 + 7, top + 2]];
    crayon(roof, '146,66,48', 1.0, 4, 2); stroke([...roof, roof[0]], 2.4, red);
  };
  house(429, 476, 271, 310, 254); house(558, 604, 279, 315, 263); house(479, 558, 259, 315, 238);
  for (const [x, y] of [[439, 281], [452, 281], [465, 282], [568, 289], [580, 289], [592, 290]]) stroke([[x, y], [x, y + 8]], 3.4, '#55626a');
  for (const [x, y] of [[489, 272], [489, 293], [545, 273], [545, 294]]) stroke([[x, y], [x, y + 9]], 5, '#55626a');
  stroke([[444, 310], [444, 297], [460, 297], [460, 310]], 2, ink); stroke([[573, 315], [573, 302], [588, 302], [588, 315]], 2, ink);
  stroke([[506, 315], [506, 297], [529, 297], [529, 315]], 2.2, ink);
  stroke(O(516, 277, 16, 16, 0, 368, 22), 3, '#201c18'); stroke([[516, 266], [516, 277], [526, 282]], 2.6, '#201c18');
  stroke([[655, 214], [642, 210]], 2, ink); stroke([[655, 214], [644, 222]], 2, ink);
  stroke([[655, 214], [636, 229], [600, 233], [558, 243]], 2, ink);
  stroke([[568, 234], [558, 243], [572, 245]], 2, ink);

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
  for (let i = 0; i < 1500; i++) {
    const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd());
    const lump = 1 + 0.13 * Math.sin(a * 6 + 1) + 0.08 * Math.sin(a * 11);
    const x = 921 + Math.cos(a) * r * 108 * lump, y = 259 + Math.sin(a) * r * 46 * lump;
    const t = rnd() * Math.PI * 2, l = 4 + rnd() * 9;
    const shade = y > 268 ? 0 : 14;
    stroke([[x, y], [x + Math.cos(t) * l, y + Math.sin(t) * l]], 2.1,
      `rgba(${52 + shade + rnd() * 34 | 0},${74 + shade + rnd() * 36 | 0},${40 + rnd() * 20 | 0},0.8)`, 2);
  }
  for (const [x, y0, y1] of [[836, 280, 340], [853, 286, 312], [871, 296, 372], [953, 298, 352], [966, 294, 330], [990, 284, 346]]) stroke([[x, y0], [x + 2, y1]], 1.5, 'rgba(84,62,44,0.8)', 1.6);

  // a father and a child holding hands
  stroke(O(1015, 359, 9, 9.5, 0, 370, 14), 2.6, ink);
  stroke([[1015, 369], [1016, 394], [1003, 416]], 2.6, ink); stroke([[1016, 394], [1029, 415]], 2.6, ink);
  stroke([[995, 389], [1015, 376], [1037, 390]], 2.4, ink);
  stroke(O(1051, 378, 6.5, 7, 0, 370, 12), 2.4, red);
  poly([[1051, 388], [1041, 408], [1062, 408]], 'rgba(138,63,48,0.35)'); stroke([[1051, 386], [1040, 408], [1062, 408], [1051, 386]], 2.2, red);
  stroke([[1037, 390], [1051, 394], [1066, 384]], 2, red); stroke([[1046, 408], [1045, 418]], 2, ink); stroke([[1057, 408], [1058, 418]], 2, ink);

  // handwriting: each word is fitted to its own box, letters bounce and lean a little
  const word = (text, x0, y0, x1, y1, cap, width) => {
    const gap = 0.14;
    const total = [...text].reduce((s, ch) => s + GLYPHS[ch][0] + gap, -gap);
    const sx = (x1 - x0) / total;
    let u = 0;
    for (const ch of text) {
      const [adv, ...strokes] = GLYPHS[ch];
      const bx = x0 + u * sx, by = y0 + (y1 - y0) * (u / total) + (rnd() - 0.5) * cap * 0.14;
      const size = cap * (0.93 + rnd() * 0.14), lean = (rnd() - 0.5) * 0.14 + (y1 - y0) / (x1 - x0);
      for (const s of strokes) {
        stroke(s.map(([gx, gy]) => [bx + gx * sx, by - gy * size + gx * sx * lean]), width * 0.82, 'rgba(48,40,32,0.9)', width * 0.3);
      }
      u += adv + gap;
    }
  };
  word('Twelve', 222, 130, 424, 146, 40, 6.6); word('steps', 452, 153, 620, 148, 39, 6.6); word('from', 658, 166, 786, 167, 40, 6.6);
  word('the', 818, 166, 884, 170, 38, 6.2); word('sea', 932, 179, 1030, 175, 34, 6.2);
  word("Daddy's", 409, 210, 530, 218, 24, 4.4); word('shop', 548, 217, 619, 215, 23, 4.4);
  word('Under', 399, 485, 583, 497, 46, 6.8); word('the', 624, 481, 700, 484, 41, 6.6); word('big', 732, 490, 810, 491, 41, 6.6);
  word('tree', 854, 490, 963, 498, 40, 6.4);
  word('Mei,', 887, 560, 989, 570, 31, 4.6); word('age', 1006, 569, 1072, 572, 30, 4.4); word('7', 1092, 563, 1111, 563, 34, 4.4);
}
