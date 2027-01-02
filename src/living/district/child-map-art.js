// The child's drawing, stroke by stroke: old paper, sea and junk, the shop, the big tree, and uneven handwriting.
// Everything drawn is wax or pencil: a stroke is laid down as pressure, and only takes where the pressure reaches the
// height of the paper (tooth). So light strokes break up, hard ones close, and no line has a clean edge.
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

// Smooth noise on a square tile that repeats: n cells across, stretched by the caller. Values 0..1.
function noiseTile(rnd, size, layers) {
  const out = new Float32Array(size * size);
  let sum = 0;
  for (const [nx, ny, weight] of layers) {
    const v = Float32Array.from({ length: nx * ny }, () => rnd());
    sum += weight;
    for (let y = 0; y < size; y++) {
      const fy = y * ny / size, j = Math.floor(fy), b = fy - j, w = b * b * (3 - 2 * b), j0 = j * nx, j1 = ((j + 1) % ny) * nx;
      for (let x = 0; x < size; x++) {
        const fx = x * nx / size, i = Math.floor(fx), a = fx - i, u = a * a * (3 - 2 * a), i1 = (i + 1) % nx;
        out[y * size + x] += weight * ((v[j0 + i] * (1 - u) + v[j0 + i1] * u) * (1 - w) + (v[j1 + i] * (1 - u) + v[j1 + i1] * u) * w);
      }
    }
  }
  for (let i = 0; i < out.length; i++) out[i] /= sum;
  return out;
}

const mix = (a, b, t) => a + (b - a) * t;

// k: pixels per page unit. Under 2 (the browser's walk) the crayon is laid down in fewer, plainer dabs.
export function drawMap(ctx, k, shape) {
  const quick = k < 2, rnd = seededRand(1723), W = ctx.canvas.width, H = ctx.canvas.height;
  const page = (c) => { c.setTransform(k, 0, 0, k, -PAGE.x0 * k, -PAGE.y0 * k); c.lineCap = 'round'; c.lineJoin = 'round'; };
  const newLayer = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d', { willReadFrequently: true }); page(x); return x; };
  page(ctx);
  const near = (a) => (rnd() - 0.5) * 2 * a; // -a..a
  const blot = (c, x, y, r, rgb, a, sq = 1, turn = 0) => {
    const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(0.5, `rgba(${rgb},${a * 0.45})`); g.addColorStop(1, `rgba(${rgb},0)`);
    c.save(); c.translate(x, y); c.rotate(turn); c.scale(1, sq); c.fillStyle = g;
    c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill(); c.restore();
  };
  // slow noise along a line, -0.5..0.5
  const drift = (scale) => {
    const v = Array.from({ length: 64 }, () => rnd() - 0.5);
    return (s) => { const t = s / scale, i = Math.floor(t), u = (t - i) * (t - i) * (3 - 2 * (t - i)); return v[i & 63] * (1 - u) + v[(i + 1) & 63] * u; };
  };
  // points every `step` along a smooth curve (or a bent line, when sharp)
  const curve = (pts, step, sharp) => {
    const line = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const b = pts[i], c = pts[i + 1], a = sharp ? b : pts[i - 1] || b, d = sharp ? c : pts[i + 2] || c;
      const n = Math.max(1, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / step));
      for (let j = 1; j <= n; j++) {
        const t = j / n;
        line.push(sharp ? [mix(b[0], c[0], t), mix(b[1], c[1], t)]
          : [0, 1].map((m) => 0.5 * (2 * b[m] + (c[m] - a[m]) * t + (2 * a[m] - 5 * b[m] + 4 * c[m] - d[m]) * t * t + (3 * b[m] - a[m] - 3 * c[m] + d[m]) * t * t * t)));
      }
    }
    return line;
  };

  // One movement of the hand. It wavers slowly, trembles a little, presses harder here than there, and `skip` of the way
  // hardly touches the paper. p is the pressure, 0..1.
  const wax = (c, pts, width, rgb, p, { jit = 1, vary = 0.5, skip = 0.08, sharp = false } = {}) => {
    const step = Math.max(0.45, Math.min(1.1, width * 0.22)) * (quick ? 1.8 : 1), line = curve(pts, step, sharp), dabs = Math.max(1, width * 0.8 / step);
    const wx = drift(15), wy = drift(15), tx = drift(3.4), ty = drift(3.4), press = drift(9), swell = drift(13), lift = drift(21);
    const total = line.length * step;
    c.fillStyle = `rgb(${rgb})`;
    line.forEach(([x, y], i) => {
      const s = i * step, ends = Math.min(1, 0.5 + s / Math.min(5, total * 0.2), 0.35 + (total - s) / Math.min(7, total * 0.3));
      let q = p * ends * (1 + press(s) * vary * 1.6);
      if (lift(s) + 0.5 < skip * 2) q *= 0.25;
      if (q <= 0.02) return;
      const f = 1 - (1 - Math.min(0.97, q)) ** (1 / dabs), r = width / 2 * (1 + swell(s) * 0.55) * (0.8 + 0.2 * ends);
      const cx = x + wx(s) * jit * 2 + tx(s) * jit * 0.9, cy = y + wy(s) * jit * 2 + ty(s) * jit * 0.9;
      const dab = (alpha, size) => { c.globalAlpha = alpha; c.beginPath(); c.arc(cx, cy, r * size, 0, 7); c.fill(); };
      if (quick) dab(f, 0.95); else { dab(f * 0.45, 1.25); dab(f * 0.8, 0.75); }              // hardest in the middle of the line
    });
    c.globalAlpha = 1;
  };
  // a line gone over more than once: the passes do not agree, and each starts and stops somewhere else
  const again = (c, pts, width, rgb, p, passes = 2, o = {}) => {
    const off = o.off ?? 1.1;
    for (let n = 0; n < passes; n++) {
      const q = pts.map(([x, y]) => [x + near(off), y + near(off)]), e = q.length - 1;
      const run = (a, b, l) => { const d = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1; return [a[0] + (a[0] - b[0]) / d * l, a[1] + (a[1] - b[1]) / d * l]; };
      const over = o.over ?? 2.5;
      q[0] = run(q[0], q[1], near(over) * 0.7); q[e] = run(q[e], q[e - 1], over * (rnd() * 1.3 - 0.3));
      wax(c, q, width * (n ? 0.75 : 1) * mix(0.85, 1.15, rnd()), rgb, p * (n ? 0.75 : 1), o);
    }
  };
  // colouring in: the crayon goes back and forth across the shape without leaving the paper
  const rub = (c, pts, rgbs, angle, gap, width, p, spill = 1) => {
    c.save(); c.beginPath();
    curve([...pts, pts[0]], 9, true).forEach((q, i) => { const e = [q[0] + near(spill), q[1] + near(spill)]; if (i) c.lineTo(...e); else c.moveTo(...e); });
    c.closePath(); c.clip();
    const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    const R = Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) / 2 + 3;
    for (let d = -R, side = 1; d < R; d += gap * mix(0.6, 1.4, rnd()), side = -side) {
      const a = angle + near(0.05), cs = Math.cos(a), sn = Math.sin(a), bow = near(3);
      const at = (u) => [cx + cs * u * side - sn * (d + bow * (1 - (u / R) ** 2)), cy + sn * u * side + cs * (d + bow * (1 - (u / R) ** 2))];
      wax(c, [at(-R), at(0), at(R)], width * mix(0.7, 1.3, rnd()), rgbs[Math.floor(rnd() * rgbs.length)], p * mix(0.7, 1.15, rnd()), { jit: 1.2, vary: 0.7, skip: 0.12 });
    }
    c.restore();
  };

  // ---- the paper: warm where the lamp and hands were, blue-grey where the damp got in
  ctx.fillStyle = '#d3ccba'; ctx.fillRect(PAGE.x0, PAGE.y0, PAGE.w, PAGE.h);
  const patch = (x, y, rx, ry, rgb, a, n = 9) => {
    for (let i = 0; i < n; i++) blot(ctx, x + near(rx * 0.5), y + near(ry * 0.5), rx * mix(0.5, 1, rnd()), rgb, a * mix(0.4, 1.1, rnd()), ry / rx, near(0.3));
  };
  const COOL = '142,160,164', WARM = '222,190,140', DIRT = '98,84,62', SOOT = '70,64,54';
  patch(210, 330, 190, 170, COOL, 0.05); patch(170, 500, 190, 110, COOL, 0.03);
  
  patch(1000, 130, 220, 150, WARM, 0.11); patch(780, 240, 220, 130, WARM, 0.11); patch(420, 150, 110, 100, WARM, 0.06); patch(1040, 440, 190, 170, WARM, 0.09);
  // rubbed-in dirt: a few places that were touched and leant on, not an even sprinkling
  for (const [x, y, r, a] of [[345, 196, 22, 0.24], [362, 192, 14, 0.2], [385, 178, 34, 0.08], [1110, 70, 60, 0.12], [395, 400, 26, 0.12], [520, 330, 46, 0.05], [838, 396, 24, 0.1], [440, 535, 34, 0.05], [690, 470, 60, 0.04], [1010, 470, 40, 0.06], [205, 150, 40, 0.05], [768, 198, 20, 0.08]]) {
    for (let i = 0; i < 12; i++) blot(ctx, x + near(r), y + near(r * 0.7), r * mix(0.15, 0.7, rnd()), rnd() < 0.5 ? DIRT : SOOT, a * mix(0.3, 1, rnd()), mix(0.4, 1, rnd()), near(1.5));
    for (let i = 0; i < 16; i++) blot(ctx, x + near(r) * rnd(), y + near(r) * rnd(), mix(0.5, 2.2, rnd() ** 2), SOOT, a * 2.2 * rnd());
  }

  // the edges: handled, damp and dark, much more in some places than in others
  const rims = [shape.TOP, shape.RIGHT, shape.BOTTOM, shape.LEFT];
  rims.forEach((path) => {
    const much = drift(70), fine = drift(16);
    let s = 0;
    for (const [x, y] of curve(path, 3, true)) {
      s += 3;
      const g = Math.max(0, much(s) + 0.28), f = fine(s) + 0.5;
      blot(ctx, x + near(5), y + near(5), mix(14, 46, rnd()), rnd() < 0.7 ? '112,92,62' : COOL, 0.07 * g);
      blot(ctx, x + near(3), y + near(3), mix(4, 15, f), '84,66,42', 0.34 * g * f);
      if (rnd() < 0.25) blot(ctx, x + near(7), y + near(7), mix(1, 5, rnd()), '62,50,36', 0.4 * g);
    }
  });
  patch(48, 560, 60, 70, '104,82,54', 0.17, 10); patch(115, 530, 110, 80, '104,98,84', 0.13, 10); patch(46, 582, 34, 26, '84,62,38', 0.26, 8); patch(170, 575, 90, 40, '104,92,74', 0.13, 8);
  patch(375, 45, 45, 40, '96,84,64', 0.12, 6); patch(840, 30, 60, 22, '96,78,52', 0.2, 6); patch(1060, 60, 50, 30, '86,68,46', 0.22, 6); patch(650, 40, 24, 40, '80,72,60', 0.2, 6);

  // small damp smudges that kept the dirt, mostly near the edges
  for (const [x, y, r] of [[118, 34, 14], [112, 62, 16], [100, 88, 12], [130, 120, 11], [1050, 52, 9], [1034, 78, 12], [1152, 470, 9], [1140, 490, 10], [1176, 546, 9], [1080, 604, 12], [96, 500, 18], [420, 560, 13], [372, 606, 16], [556, 590, 18], [742, 566, 14], [830, 610, 17], [470, 40, 12], [246, 34, 14], [905, 60, 12], [1130, 250, 12], [1160, 330, 10], [690, 602, 10], [980, 560, 11]]) {
    for (let i = 0; i < 9; i++) blot(ctx, x + near(r), y + near(r), r * mix(0.3, 1, rnd()), rnd() < 0.7 ? '96,112,116' : DIRT, mix(0.05, 0.17, rnd()), mix(0.35, 1, rnd()), near(1.5));
  }
  // grime: specks in drifts, short dark scuffs, hairline cracks running in from the edges
  for (let i = 0; i < 900; i++) { const x = rnd() * 1180 + 40, y = rnd() * 640, d = Math.sin(x * 0.013 + y * 0.007 + 1) * Math.sin(y * 0.021 - x * 0.006); if (rnd() > 0.12 + 0.8 * d * d) continue; blot(ctx, x, y, mix(0.6, 2.3, rnd() ** 2), SOOT, mix(0.12, 0.5, rnd())); }
  for (let i = 0; i < 46; i++) { const x = rnd() * 1100 + 70, y = rnd() * 600 + 20; wax(ctx, [[x, y], [x + near(9), y + near(5)], [x + near(16), y + near(8)]], mix(0.6, 1.6, rnd()), '92,82,64', mix(0.12, 0.34, rnd()), { vary: 1, skip: 0.2 }); }
  for (let i = 0; i < 16; i++) { const y = mix(170, 630, rnd()), x = crossingX(shape.RIGHT, y); wax(ctx, [[x, y], [x - mix(8, 30, rnd()), y + near(2)]], 0.8, '96,80,54', mix(0.3, 0.6, rnd())); }
  for (let i = 0; i < 12; i++) { const y = mix(20, 560, rnd()), x = crossingX(shape.LEFT, y); wax(ctx, [[x, y], [x + mix(8, 30, rnd()), y + near(2)]], 0.8, '96,80,54', mix(0.25, 0.5, rnd())); }

  // spilt water, long dry: the paper inside is duller, and the dirt it carried settled where it stopped, twice
  const tide = [[50, 421], [62, 425], [73, 437], [92, 438], [112, 431], [135, 429], [160, 433], [178, 441], [192, 459], [208, 474], [227, 478], [244, 488], [257, 501], [267, 518], [270, 540], [274, 566], [272, 600]];
  ctx.save(); ctx.beginPath(); tide.forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p))); ctx.lineTo(20, 610); ctx.lineTo(20, 421); ctx.closePath();
  ctx.fillStyle = 'rgba(126,120,102,0.07)'; ctx.fill(); ctx.restore();
  for (const [dx, dy, a, r] of [[0, 0, 0.13, 1.7], [-11, 13, 0.045, 2.2], [-4, 6, 0.018, 7]]) {
    const sway = drift(9), tremble = drift(3), deep = drift(30);
    curve(tide, 0.9).forEach(([x, y], i) => blot(ctx, x + dx + sway(i) * 5 + tremble(i) * 3, y + dy + sway(i + 40) * 5 + tremble(i + 17) * 3, r * mix(0.7, 1.4, rnd()), '92,86,78', a * Math.max(0.12, 0.7 + deep(i) * 1.3)));
  }

  // fibres in the pulp: short, bent, in drifts
  for (let i = 0; i < 1500; i++) {
    const cx = rnd() * 1240 + 20, cy = rnd() * 640, pale = rnd() < 0.55;
    if (rnd() > 0.25 + 0.75 * Math.abs(Math.sin(cx * 0.011 + 2) * Math.sin(cy * 0.017 + cx * 0.004))) continue;
    const a = rnd() * 6.283, l = mix(3, 11, rnd() ** 2), b = near(0.9);
    ctx.strokeStyle = pale ? `rgba(244,238,220,${mix(0.1, 0.34, rnd())})` : `rgba(104,88,62,${mix(0.06, 0.24, rnd())})`;
    ctx.lineWidth = mix(0.4, 0.9, rnd());
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.quadraticCurveTo(cx + Math.cos(a) * l, cy + Math.sin(a) * l, cx + Math.cos(a) * l + Math.cos(a + b) * l, cy + Math.sin(a) * l + Math.sin(a + b) * l); ctx.stroke();
  }

  // ---- washes and smudges: colour rubbed flat with a finger, too soft for the tooth
  const wash = newLayer(), dry = newLayer(), pen = newLayer(); // pen: pressed hard, takes nearly everywhere
  const seaEnd = (y) => crossingX(coast, y) - 4;
  const coast = [[349, 200], [347, 220], [337, 243], [313, 260], [293, 277], [285, 293], [293, 313], [313, 330], [347, 343], [370, 357], [382, 373], [377, 393], [353, 410], [327, 427], [313, 443], [312, 467], [307, 492]];
  // long level strokes of a flat blue-grey crayon, thin where it ran out
  for (let i = 0; i < 190; i++) {
    const y = mix(234, 428, rnd()), end = seaEnd(y), x = mix(66, end - 60, rnd() ** 1.3), x1 = Math.min(end, x + mix(50, 210, rnd()));
    const l = near(2.4), dark = rnd() < 0.3;
    wax(wash, [[x, y], [(x + x1) / 2, y + near(2)], [x1, y + l]], mix(0.9, 5.5, rnd() ** 1.8), dark ? '92,116,128' : '126,152,160', dark ? mix(0.1, 0.28, rnd()) : mix(0.1, 0.32, rnd()), { jit: 1.1, vary: 0.9, skip: 0.16 });
  }
  for (let i = 0; i < 70; i++) { const y = mix(236, 432, rnd()); blot(wash, mix(66, seaEnd(y) - 14, rnd()), y, mix(24, 70, rnd()), '122,152,162', mix(0.09, 0.24, rnd()), mix(0.1, 0.3, rnd())); }
  // the shore: blue leaking away on the water side
  wax(wash, coast.map(([x, y]) => [x - 3, y + 1]), 9, '104,140,156', 0.36, { jit: 1.6, vary: 0.9 });
  wax(wash, coast.map(([x, y]) => [x + 2, y + 1]), 6, '96,132,148', 0.3, { jit: 1.6, vary: 1 });

  // ---- the drawing
  const INK = '56,52,46', PENCIL = '92,70,60', BLUE = '92,116,126';
  const rough = (w, rgb, p, from, to, off) => { for (let i = from; i < to; i += 2) again(dry, coast.slice(i, i + 4).map(([x, y]) => [x + near(off), y + near(off)]), w * mix(0.7, 1.2, rnd()), rgb, p * mix(0.7, 1.1, rnd()), 1, { off: 0.8, over: 5, vary: 0.9, jit: 2, skip: 0.14 }); };
  rough(3.4, '104,132,144', 0.5, 0, 16, 1); rough(1.8, '84,104,112', 0.66, 0, 16, 1.4); rough(1.4, '78,96,104', 0.6, 1, 16, 1.8); rough(1.2, '84,114,128', 0.55, 0, 16, 3);
  // waves: quick zigzags, twice over
  const waves = (x, y, x1, hop, high, p, n = 2) => {
    for (let m = 0; m < n; m++) {
      const pts = [];
      for (let u = x + near(5), up = 0; u < x1; u += hop * mix(0.7, 1.35, rnd()), up = 1 - up) pts.push([u, y + (up ? -high : high) * mix(0.6, 1.3, rnd()) + (u - x) * 0.035]);
      if (pts.length > 2) wax(dry, pts, mix(1.2, 1.7, rnd()), BLUE, p * mix(1.05, 1.4, rnd()), { jit: 0.7, vary: 0.7, skip: 0.08, sharp: true });
    }
  };
  waves(104, 256, 196, 14, 3.4, 0.5); waves(168, 262, 206, 15, 4, 0.46); waves(256, 258, 286, 14, 4, 0.5); waves(106, 384, 190, 15, 3, 0.5); waves(135, 396, 272, 16, 4, 0.55); waves(103, 417, 190, 17, 4.6, 0.55, 3); waves(94, 355, 128, 13, 3.4, 0.55);
  for (let i = 0; i < 26; i++) { const y = mix(238, 412, rnd()), x = mix(70, seaEnd(y) - 40, rnd()); wax(dry, [[x, y], [x + mix(14, 60, rnd()), y + near(2)]], mix(0.7, 1.3, rnd()), BLUE, mix(0.2, 0.46, rnd()), { vary: 1, skip: 0.22 }); }
  for (const [x, y, l] of [[122, 367, 44], [160, 367, 40], [212, 371, 40], [262, 371, 20], [128, 372, 38], [170, 374, 44], [216, 378, 52], [176, 379, 78], [254, 367, 25], [148, 384, 62], [232, 386, 34]]) wax(dry, [[x, y], [x + l, y + l * 0.05]], 1.5, '88,108,118', 0.8, { jit: 0.6, skip: 0.1 });

  // the junk: two sails coloured in hard, battens showing through as scratches of bare paper, and a dark hull
  const REDS = ['190,84,60', '200,94,66', '180,74,52'];
  const small = [[143, 274], [171, 277], [184, 285], [195, 296], [203, 309], [205, 325], [180, 332], [153, 339], [150, 318]];
  const big = [[197, 242], [220, 246], [243, 254], [258, 265], [265, 281], [275, 296], [275, 318], [270, 328], [244, 334], [213, 342], [205, 316], [200, 280]];
  const flat = (pts, rgb, a) => { wash.globalAlpha = a; wash.fillStyle = `rgb(${rgb})`; wash.beginPath(); pts.forEach((q) => wash.lineTo(...q)); wash.closePath(); wash.fill(); wash.globalAlpha = 1; }; // wax dust rubbed into the paper
  for (const [sail, ribs] of [[small, [[290, 192], [303, 200], [316, 205], [329, 196]]], [big, [[256, 246], [272, 262], [289, 270], [306, 276], [324, 274]]]]) {
    flat(sail, REDS[0], 0.36); rub(dry, sail, REDS, 0.07, 2.7, 3.4, 0.7); rub(dry, sail, REDS, 0.2, 6, 3, 0.5); rub(dry, sail, ['156,58,44'], 0.02, 10, 1.6, 0.4);
    dry.globalCompositeOperation = 'destination-out';
    const x0 = sail[0][0];
    for (const [y, x1] of ribs) for (let n = 0; n < 8; n++) { const a = mix(x0 + 4, x1 - 24, rnd()), h = y + near(7); wax(dry, [[a, h], [a + mix(10, 40, rnd()), h + near(2)]], mix(0.6, 1.5, rnd()), '0,0,0', mix(0.4, 0.85, rnd()), { jit: 0.4, vary: 0.9 }); }
    dry.globalCompositeOperation = 'source-over';
    for (const [y, x1] of ribs) wax(dry, [[x0 + 5, y + 2], [(x0 + x1) / 2, y + 4], [x1 + 1, y + 1]], 0.9, '96,30,26', 0.3, { vary: 1, skip: 0.3 });
    again(dry, [...sail, sail[0]], 1.7, '146,48,38', 0.6, 2, { off: 0.6, over: 1, jit: 0.4 });
  }
  again(dry, [[139, 272], [156, 273], [173, 275]], 1.4, '132,46,38', 0.75); again(dry, [[195, 238], [212, 239], [229, 241]], 1.5, '132,46,38', 0.75);
  const DARK = '58,48,38';
  again(dry, [[172, 273], [172, 281]], 1.5, DARK, 0.7); again(dry, [[228, 239], [225, 250], [222, 344]], 1.6, '88,38,30', 0.6, 2, { sharp: true });
  again(dry, [[146, 310], [130, 328], [126, 340]], 0.9, DARK, 0.5, 2); again(dry, [[143, 316], [150, 338]], 0.9, DARK, 0.45, 1); again(dry, [[258, 318], [262, 350]], 1, DARK, 0.5, 1);
  rub(dry, [[172, 334], [205, 338], [204, 344], [170, 341]], ['164,142,96'], 0.1, 2, 2.4, 0.6);
  const hull = [[131, 341], [146, 342], [204, 346], [247, 349], [262, 348], [284, 336], [262, 371], [204, 369], [148, 362]];
  flat(hull, '122,102,78', 0.7); rub(dry, hull, ['104,86,64', '114,94,70', '92,76,58'], 0.06, 2.1, 3.2, 0.74); rub(dry, hull, ['70,58,45'], 1.3, 7, 1.8, 0.45);
  again(dry, [...hull, hull[0]], 1.4, '40,35,29', 0.7, 2, { off: 0.7, over: 1.5, sharp: true });
  again(dry, [[121, 329], [132, 344], [146, 360]], 1.4, '44,40,34', 0.7, 2, { off: 0.8 });

  // far hills: one unsure line, then fast slanting hatching that overshoots it
  const ridge = (pts, slope, every) => {
    again(dry, pts, 1.4, '84,90,78', 0.62, 2, { off: 1.4, vary: 0.9, skip: 0.12 });
    const at = curve(pts, 1, true);
    for (let i = 3; i < at.length; i += every * mix(0.5, 1.6, rnd())) {
      const [x, y] = at[Math.floor(i)], l = mix(9, 27, rnd()) * slope;
      if (rnd() < 0.12) continue;
      wax(dry, [[x + near(1), y - rnd() * 3], [x + l * 0.42, y + l * 0.55], [x + l * 0.7, y + l]], mix(0.9, 1.5, rnd()), rnd() < 0.5 ? '96,102,88' : '78,84,74', mix(0.5, 0.85, rnd()), { jit: 0.7, vary: 1, skip: 0.12 });
    }
  };
  ridge([[368, 236], [390, 233], [406, 235], [428, 247], [454, 257], [482, 253]], 1.15, 3.4);
  ridge([[552, 254], [572, 244], [588, 243], [604, 250], [627, 263]], 1.2, 2.9);
  ridge([[627, 263], [667, 270], [700, 264], [733, 269], [753, 254]], 0.6, 3.6);
  again(dry, [[748, 253], [752, 262], [764, 274]], 1, '84,90,78', 0.5, 2);

  // Daddy's shop: three little houses in pencil, the walls just paper; red roofs, a clock
  const ROOF = '134,52,44';
  const house = (x0, x1, top, bot, e0, e1, apex) => {
    const wall = { off: 0.8, over: 2.6, sharp: true, vary: 0.7, jit: 0.8 };
    again(pen, [[x0, top], [x0 + near(1), bot]], 1.8, PENCIL, 0.8, 2, wall); again(pen, [[x1, top], [x1 + near(1), bot]], 1.8, PENCIL, 0.8, 2, wall);
    again(pen, [[x0, bot], [x1, bot + 1]], 1.8, PENCIL, 0.8, 2, wall);
    const mid = (x0 + x1) / 2 + near(1.5), n = Math.round((e1 - e0) / 5);
    for (let i = 1; i < n; i++) { const u = i / n, x = mix(e0, e1, u) + near(1); wax(pen, [[mix(mid, x, 0.3 + 0.2 * rnd()), mix(apex, top, 0.35 + 0.2 * rnd())], [x, top + near(1)]], 1.4, ROOF, mix(0.4, 0.75, rnd()), { jit: 0.6, vary: 1 }); }
    for (let i = 0; i < 9; i++) { const u = rnd() * 0.85, y = mix(top, apex, u); wax(pen, [[mix(e0, mid, u) + 3, y], [mix(e1, mid, u) - 3, y + near(1)]], 2.4, '150,82,70', 0.24, { jit: 0.8, vary: 1 }); }
    again(pen, [[e0, top], [e1, top + 1]], 1.7, ROOF, 0.72, 2, { off: 0.7, over: 3 }); again(pen, [[e0, top], [mid, apex], [e1, top]], 1.3, ROOF, 0.62, 2, { off: 0.9, over: 2.6, sharp: true });
  };
  house(429, 477, 271, 311, 424, 482, 259); house(561, 608, 279, 314, 555, 614, 267); house(480, 555, 262, 315, 473, 561, 245);
  for (const [x, y, h] of [[440, 279, 9], [452, 280, 9], [465, 281, 9], [570, 287, 9], [582, 288, 8], [595, 288, 9]]) wax(pen, [[x, y], [x + near(0.6), y + h]], 3, '88,96,96', 0.7, { jit: 0.4 });
  for (const [x, y] of [[490, 273], [489, 295], [545, 274], [543, 298]]) for (let n = 0; n < 2; n++) wax(pen, [[x + near(0.8), y], [x + near(0.8), y + 12]], 4, '88,96,96', 0.62, { jit: 0.5 });
  const door = (x0, x1, y0, y1, w) => { again(pen, [[x0, y1], [x0, y0], [x1, y0], [x1, y1]], w, PENCIL, 0.66, 2, { off: 0.7, over: 1.5, sharp: true, jit: 0.6 }); };
  door(447, 461, 298, 311, 1.1); door(577, 590, 301, 313, 1.1); door(505, 526, 298, 315, 1.7);
  again(pen, O(515.5, 279.5, 16.5, 16.5, -70, 330, 20), 2.3, INK, 0.9, 2, { off: 0.7 }); again(pen, [[516, 266], [516, 280], [525, 284]], 1.9, INK, 0.9, 2, { off: 0.6, sharp: true });
  again(pen, [[418, 314], [470, 317], [540, 319], [612, 316]], 0.9, PENCIL, 0.36, 2, { off: 1.4, vary: 1, skip: 0.2 });
  again(pen, [[641, 215], [658, 225], [650, 232], [610, 238], [557, 249]], 1.7, '66,62,54', 0.82, 2, { off: 0.6, sharp: true, vary: 0.3 }); again(pen, [[576, 237], [555, 249], [581, 255]], 1.9, '66,62,54', 0.88, 2, { off: 0.5, sharp: true, vary: 0.3, skip: 0 });

  // twelve footprints from the river to the tree: a heel and a sole, dabbed on and smudged with the thumb
  for (const [x, y, a] of [[386, 359, 0.18], [427, 383, 0.3], [467, 371, 0.04], [508, 385, 0.06], [549, 363, -0.2], [591, 372, -0.08], [633, 347, -0.22], [672, 362, 0.02], [713, 347, -0.12], [755, 366, 0.16], [795, 358, 0.1], [835, 383, 0.36]]) {
    const c = Math.cos(a), s = Math.sin(a), at = (u, v) => [x + u * c - v * s, y + u * s + v * c], grey = '106,103,94';
    for (const [u, r, p] of [[-8, 4.6, 0.8], [5.2, 5.4, 0.9]]) {
      const l = u < 0 ? 2.2 : 5.4;
      wash.fillStyle = dry.fillStyle = `rgb(${grey})`; wash.globalAlpha = p * mix(0.74, 0.9, rnd());
      wash.beginPath();
      for (let t = 0; t < 6.28; t += 0.45) wash.lineTo(...at(u + Math.cos(t) * (l + r * 0.55) * mix(0.88, 1.1, rnd()), Math.sin(t) * r * mix(0.82, 1.1, rnd())));
      wash.fill();
      for (let n = 0; n < 14; n++) { // gone over with a blunt crayon
        const t = rnd() * 6.283, q = Math.sqrt(rnd());
        dry.globalAlpha = p * mix(0.05, 0.13, rnd());
        dry.beginPath(); dry.arc(...at(u + Math.cos(t) * q * l, Math.sin(t) * q * r * 0.55), r * mix(0.35, 0.6, rnd()), 0, 7); dry.fill();
      }
      wash.globalAlpha = dry.globalAlpha = 1;
      blot(wash, ...at(u + 1, 1), r * 2.6, grey, 0.22, 0.7, a);
    }
  }
  for (const pts of [[[857, 364], [871, 383], [887, 404]], [[886, 362], [871, 383], [854, 405]]]) {
    blot(wash, 871, 384, 22, '150,70,58', 0.09);
    again(dry, pts, 5.4, '142,44,38', 0.8, 3, { off: 0.9, over: 1.5, jit: 0.9 });
  }

  // the banyan: straight trunk strokes pressed hard with bare paper left between them, roots kinked outwards
  again(dry, [[858, 403], [900, 407], [940, 412], [984, 412]], 2, '98,108,84', 0.55, 2, { off: 0.8 });
  const BARK = ['92,48,36', '80,42,32', '104,58,42'], bark = () => BARK[Math.floor(rnd() * 3)];
  const bough = (pts, w, p, n = 1) => { for (let i = 0; i < n; i++) wax(dry, pts.map(([x, y]) => [x + near(0.9), y + near(1.5)]), w * mix(0.85, 1.15, rnd()), bark(), p, { jit: 0.9, vary: 0.6, sharp: true, skip: 0.05 }); };
  for (const [x, w, b, e, ye] of [[905, 4, 905, 893, 402], [909, 4.4, 910, 899, 403], [913, 3.4, 915, 906, 404]]) bough([[x, 296 + near(8)], [b, 340], [b, 370 + near(5)], [e, ye]], w, 0.8, 2);
  for (const [x, w, b, e, ye] of [[922, 4, 922, 930, 404], [926, 4.6, 927, 937, 408], [930, 3.6, 933, 946, 410]]) bough([[x, 298 + near(8)], [b, 340], [b, 372 + near(5)], [e, ye]], w, 0.8, 2);
  bough([[935, 322], [938, 350], [943, 382], [962, 410]], 1.8, 0.72, 2); bough([[947, 318], [941, 349], [945, 383], [976, 412]], 2.3, 0.74, 2); bough([[948, 318], [933, 330]], 1.6, 0.6);
  bough([[903, 362], [896, 380], [866, 402]], 1.6, 0.62, 2); bough([[905, 368], [898, 384], [874, 401]], 1.9, 0.7, 2); bough([[908, 374], [884, 402]], 1.8, 0.66, 2);
  for (const [x, e, ye] of [[915, 903, 404], [916, 911, 405], [917, 917, 406], [918, 923, 406], [919, 928, 408], [938, 954, 411], [940, 968, 411]]) bough([[x, 376 + near(6)], [e, ye]], 1.1, 0.5);
  for (const [x, y] of [[890, 262], [902, 268], [934, 262], [948, 272], [917, 256]]) bough([[916, 304], [(x + 916) / 2 + near(3), (y + 304) / 2], [x, y]], 1.7, 0.42, 2);
  for (const [x, y0, y1] of [[838, 282, 341], [868, 298, 361], [964, 312, 344], [995, 298, 350]]) again(dry, [[x, y0], [x - 1, mix(y0, y1, 0.45)], [x + 3, y1]], 1.2, '86,74,58', 0.6, 2, { off: 0.6 });

  // its crown, scribbled round and round: a rubbed base, loose loops, then the dark clumps gone over again and again
  const inCrown = (a, r) => { // wider than high, bulging over the trunk, thin at the two ends
    const c = Math.cos(a), s = Math.sin(a), deep = s > 0 ? 38 + 16 * Math.exp(-(((c - 0.12) / 0.42) ** 2)) : 46;
    return [924 + c * r * 112 * (1 + 0.05 * Math.sin(a * 7)), 263 + s * r * deep * (1 + 0.1 * Math.sin(a * 9 + 1))];
  };
  const GREENS = ['126,148,112', '138,154,120', '114,138,106', '134,144,106'], DEEP = ['96,120,96', '90,112,92', '104,126,98'];
  const scribble = (x, y, reach, r, turns, width, rgb, p, squash = 0.62) => {
    const pts = [], dir = rnd() < 0.5 ? 1 : -1, a0 = rnd() * 6.283, lean = near(0.35);
    for (let i = 0; i <= turns * 7; i++) {
      const u = i / (turns * 7), a = a0 + dir * i / 7 * 6.283, q = r * mix(0.6, 1.3, rnd());
      pts.push([x + (u - 0.5) * reach + Math.cos(a) * q, y + (u - 0.5) * reach * lean + Math.sin(a) * q * squash]);
    }
    wax(dry, pts, width, rgb, p, { jit: 0.8, vary: 0.8, skip: 0.1 });
  };
  const pickOf = (list) => list[Math.floor(rnd() * list.length)];
  for (let i = 0; i < 90; i++) { const [x, y] = inCrown(rnd() * 6.283, Math.sqrt(rnd()) * 0.86); blot(wash, x, y, mix(12, 26, rnd()), '116,136,112', mix(0.08, 0.2, rnd()), 0.6); }
  for (let i = 0; i < 120; i++) { const [x, y] = inCrown(rnd() * 6.283, Math.sqrt(rnd()) * 0.93), a = -0.5 + near(0.5), l = mix(6, 15, rnd()); wax(dry, [[x - Math.cos(a) * l, y - Math.sin(a) * l], [x + Math.cos(a) * l, y + Math.sin(a) * l]], mix(2.4, 5.5, rnd()), pickOf(rnd() < 0.2 ? DEEP : GREENS), mix(0.2, 0.46, rnd()), { jit: 1.4, vary: 0.8 }); }
  for (let i = 0; i < 190; i++) { const [x, y] = inCrown(rnd() * 6.283, Math.sqrt(rnd()) * 0.9); scribble(x, y, mix(8, 26, rnd()), mix(4, 9, rnd()), mix(1.6, 4, rnd()), mix(1, 1.8, rnd()), pickOf(GREENS), mix(0.5, 0.85, rnd()), 0.8); }
  for (const [u, v, n] of [[-0.62, 0.12, 5], [-0.32, -0.35, 6], [-0.2, 0.3, 6], [0.02, -0.42, 4], [0.14, 0.62, 6], [0.36, -0.12, 6], [0.5, 0.42, 5], [0.7, -0.05, 5], [-0.45, 0.62, 4], [0.3, 0.2, 4], [-0.02, 0.05, 3]]) {
    for (let i = 0; i < n; i++) scribble(924 + u * 104 + near(17), 263 + v * 42 + near(9), mix(10, 34, rnd()), mix(2.4, 6, rnd()), mix(1.2, 3, rnd()), mix(1, 1.9, rnd()), pickOf(DEEP), mix(0.45, 0.75, rnd()), 0.8);
  }
  for (let i = 0; i < 34; i++) { const a = rnd() * 6.283, [x, y] = inCrown(a, mix(0.9, 1.04, rnd())); scribble(x, y, mix(8, 22, rnd()), mix(3, 6.5, rnd()), mix(1, 2.4, rnd()), mix(0.8, 1.3, rnd()), rnd() < 0.5 ? '92,100,88' : pickOf(GREENS), mix(0.4, 0.7, rnd())); }
  for (let i = 0; i < 15; i++) { const [x, y] = inCrown(mix(3.5, 5.95, i / 14), mix(0.93, 1.03, rnd())); scribble(x, y, mix(6, 14, rnd()), mix(6, 10, rnd()), mix(1, 1.7, rnd()), 1, '100,114,96', 0.66, 0.85); }
  // big arcs over the top, one after the other
  for (let i = 0; i < 9; i++) { const a = mix(3.6, 6.1, i / 8), [x, y] = inCrown(a, 0.96), w = mix(12, 20, rnd()); wax(dry, [[x - w, y + 7], [x - w * 0.5, y - 1], [x + 2, y - 3], [x + w * 0.7, y + 1], [x + w, y + 9]], 1.1, '90,98,86', 0.6, { jit: 1, vary: 0.8 }); }

  // a father and a child
  const FIG = '52,49,44', GIRL = '138,52,46', fig = { off: 0.5, over: 1.4, sharp: true, jit: 0.6 };
  again(dry, O(1015, 361, 9, 9, -80, 300, 14), 1.7, FIG, 0.86, 2, { off: 0.5 });
  for (const l of [[[1015, 371], [1015, 391]], [[1016, 390], [1004, 412]], [[1015, 391], [1029, 414]], [[1015, 375], [995, 385]], [[1016, 375], [1037, 392]]]) again(dry, l, 1.7, FIG, 0.86, 2, fig);
  again(dry, O(1051, 378, 7, 6.6, 20, 395, 12), 1.6, GIRL, 0.84, 2, { off: 0.5 });
  for (const l of [[[1051, 385], [1041, 404], [1061, 405], [1051, 385]], [[1048, 392], [1035, 397]], [[1053, 391], [1067, 384]], [[1048, 405], [1042, 418]], [[1053, 405], [1059, 419]]]) again(dry, l, 1.6, GIRL, 0.84, 2, fig);

  // handwriting: every letter set down on its own, with its own height, lean and pressure: [letter, x from, x to, top, baseline, width]
  const TOPS = { T: 1, U: 1, D: 1, M: 1, 7: 1, "'": 1.02, ',': 0.12, t: 0.92, i: 0.92, b: 1.04, d: 1.04, h: 1.04, l: 1.05, f: 1.03 };
  const letter = ([ch, x0, x1, top, base, width]) => {
    const [adv, ...strokes] = GLYPHS[ch], sx = (x1 - x0) / adv, sy = (base - top) / (TOPS[ch] || 0.66), lean = near(0.07), heavy = mix(0.76, 1, rnd());
    for (const raw of strokes) {
      const pts = raw.map(([gx, gy]) => [x0 + gx * sx + gy * sy * lean + near(0.7), base - gy * sy + near(0.7)]), e = pts.length - 1;
      const sharp = 'MvwT7'.includes(ch) || (ch === 'y' && raw.length === 2);
      if (raw.length < 5) { const d = Math.hypot(pts[e][0] - pts[e - 1][0], pts[e][1] - pts[e - 1][1]) || 1, l = near(1.6) + 0.6; pts[e] = [pts[e][0] + (pts[e][0] - pts[e - 1][0]) / d * l, pts[e][1] + (pts[e][1] - pts[e - 1][1]) / d * l]; }
      wax(pen, pts, width * 1.24 * mix(0.92, 1.12, rnd()), INK, 0.96 * heavy, { jit: 0.85, vary: 0.34, skip: 0, sharp });
      wax(pen, pts.map(([x, y]) => [x + near(0.8), y + near(0.8)]), width * 0.6, INK, 0.62 * heavy, { jit: 1.1, vary: 0.9, skip: 0.14, sharp });
    }
  };
  [['T', 216, 260, 100, 141, 4.4], ['w', 265, 301, 130, 149, 3.6], ['e', 306, 331, 138, 167, 3.6], ['l', 338, 347, 117, 158, 3.9], ['v', 355, 392, 129, 154, 3.4], ['e', 398, 425, 136, 165, 4.8],
    ['s', 450, 477, 137, 168, 3.8], ['t', 487, 513, 121, 163, 5], ['e', 519, 550, 137, 165, 4.4], ['p', 562, 588, 137, 167, 4.4], ['s', 594, 621, 129, 158, 4.2],
    ['f', 657, 686, 122, 172, 4.6], ['r', 688, 711, 139, 166, 4.8], ['o', 716, 742, 149, 178, 4.4], ['m', 749, 787, 142, 175, 4.2],
    ['t', 820, 842, 132, 168, 4], ['h', 846, 868, 131, 175, 4], ['e', 884, 912, 148, 177, 3.4], ['s', 930, 956, 157, 191, 4], ['e', 965, 997, 162, 193, 4.3], ['a', 1006, 1031, 160, 187, 4.3],
    ['D', 408, 427, 196, 219, 3], ['a', 435, 452, 204, 220, 2.8], ['d', 457, 471, 195, 220, 2.8], ['d', 475, 490, 196, 223, 2.8], ['y', 493, 508, 206, 219, 2.7], ["'", 510, 514, 199, 204, 2.6], ['s', 517, 531, 206, 222, 2.8],
    ['s', 548, 564, 208, 225, 2.8], ['h', 567, 580, 198, 223, 2.8], ['o', 584, 599, 206, 223, 2.7], ['p', 605, 621, 206, 222, 2.7],
    ['U', 400, 440, 434, 485, 4.8], ['n', 453, 485, 451, 483, 4.4], ['d', 498, 531, 432, 483, 4.2], ['e', 536, 567, 460, 491, 4.5], ['r', 565, 590, 454, 480, 4.2],
    ['t', 626, 646, 438, 475, 5], ['h', 648, 674, 434, 480, 4.6], ['e', 680, 706, 450, 480, 4.4], ['b', 736, 761, 437, 481, 4.4], ['i', 769, 776, 440, 481, 4.4], ['g', 788, 817, 452, 482, 4.4],
    ['t', 843, 869, 438, 475, 4.8], ['r', 871, 897, 456, 485, 4.4], ['e', 900, 929, 457, 487, 4.6], ['e', 938, 967, 460, 491, 4.6],
    ['M', 890, 930, 520, 554, 3.2], ['e', 937, 960, 537, 559, 3], ['i', 966, 971, 530, 557, 2.9], [',', 981, 986, 555, 558, 2.8], ['a', 1007, 1031, 541, 561, 3], ['g', 1036, 1058, 543, 562, 3], ['e', 1062, 1084, 544, 565, 3], ['7', 1096, 1117, 536, 565, 3],
  ].forEach(letter);

  // ---- what of it the paper took. Tooth: the height of the paper, 0..1, coarse pulp with a faint weave in it.
  const N = 512, unit = N / k, tooth = noiseTile(rnd, N, [[unit / 2.6 | 0, unit / 2.6 | 0, 0.9], [unit / 1.3 | 0, unit / 1.3 | 0, 1], [unit / 9 | 0, unit / 1.4 | 0, 0.45], [unit / 1.4 | 0, unit / 9 | 0, 0.35]]);
  for (const [layer, bite, lift] of [[dry, 0.5, 1.32], [pen, 0.26, 1.36]]) {
    const img = layer.getImageData(0, 0, W, H), px = img.data;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4 + 3;
      if (!px[i]) continue;
      const a = px[i] / 255, h = Math.max(0, Math.min(1, (tooth[(y & 511) * N + (x & 511)] - 0.28) / 0.44));
      px[i] = 255 * Math.max(0, Math.min(1, (a * lift - h * bite) / 0.74)) * (0.5 + 0.4 * a);
    }
    layer.putImageData(img, 0, 0);
  }
  const lay = (from, alpha) => { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = alpha; ctx.globalCompositeOperation = 'multiply'; ctx.drawImage(from.canvas, 0, 0); ctx.restore(); };
  lay(wash, 0.9); lay(dry, 0.84); lay(pen, 0.93);
  wax(ctx, [[137, 345], [200, 350], [258, 355]], 1.5, '186,158,86', 0.7, { jit: 0.5, skip: 0.1 });                 // a gold line along the hull, and ports
  for (const x of [157, 178, 199, 219, 240]) wax(ctx, [[x, 353 + (x - 157) * 0.08], [x + 4, 353.4 + (x - 157) * 0.08]], 1.7, '186,162,98', 0.7, { jit: 0.3 });

  // ---- folds: the colour is rubbed off the ridge, dirt has settled beside it, warm on one side and grey on the other
  // a slope of shade beside a fold: hard at the line, gone `reach` further on, and never the same strength for long
  const slope = (path, reach, rgb, a) => {
    const line = curve(path, 4, true), much = drift(60), wide = drift(90), e = line.length - 1;
    const side = line.map((_, i) => { // where the shade ends, off the smoothed line so that neighbouring pieces join
      const a = line[Math.max(0, i - 7)], b = line[Math.min(e, i + 7)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, w = reach * (1 + wide(i * 4));
      return [-(b[1] - a[1]) / l * w, (b[0] - a[0]) / l * w];
    });
    for (let i = 1; i <= e; i++) {
      const [x, y] = line[i - 1], [u, v] = line[i], [p, q] = side[i - 1], [r, t] = side[i];
      const ends = Math.min(1, i / 9, (e - i) / 9), g = ctx.createLinearGradient(x, y, x + p, y + q), k = a * ends * Math.max(0.15, 0.75 + much(i * 4) * 1.5);
      g.addColorStop(0, `rgba(${rgb},${k})`); g.addColorStop(0.35, `rgba(${rgb},${k * 0.45})`); g.addColorStop(1, `rgba(${rgb},0)`);
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(u, v); ctx.lineTo(u + r, v + t); ctx.lineTo(x + p, y + q); ctx.fill();
    }
  };
  const [F1, F2, F3, ROW, , DIAG, CORNER, TOPLINE] = shape.CREASES.map((c) => c.path);
  slope(F1, -34, '84,98,102', 0.26); slope(F1, 26, '150,116,76', 0.17); slope(F2, -46, '84,94,96', 0.3); slope(F2, 20, '150,116,76', 0.18);
  slope(F3, -30, '92,96,92', 0.2); slope(F3, 30, '150,116,76', 0.18); slope(ROW, 22, '96,96,86', 0.24); slope(ROW, -14, '160,126,84', 0.14);
  slope(CORNER, 26, '92,108,112', 0.36); slope(CORNER, -9, '236,228,206', 0.3); slope(TOPLINE, 22, '96,90,76', 0.24);
  slope(DIAG, 11, '66,66,56', 0.62); slope(DIAG, -13, '240,230,204', 0.6); slope(DIAG, 44, '104,96,76', 0.2);
  slope([[629, 327], [652, 344], [690, 382]], 13, '92,90,78', 0.3); slope([[629, 327], [664, 292], [688, 276]], 12, '92,90,78', 0.24); slope([[629, 327], [598, 352], [574, 384]], -12, '92,90,78', 0.2);
  slope([[632, 14], [650, 48], [690, 96]], 18, '78,70,56', 0.4); slope([[640, 14], [676, 40], [742, 62]], 16, '78,70,56', 0.3);

  for (const { path, amp } of shape.CREASES) {
    const strong = Math.min(1, Math.abs(amp) / 0.0014), wear = drift(24), grime = drift(38), fine = drift(5);
    const line = curve(path, 1.2, true);
    line.forEach(([x, y], i) => {
      const s = i * 1.2, a = line[Math.max(0, i - 3)], b = line[Math.min(line.length - 1, i + 3)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const turn = Math.abs(b[1] - a[1]) > Math.abs(b[0] - a[0]) ? 1 : -1, nx = -(b[1] - a[1]) / l * turn, ny = (b[0] - a[0]) / l * turn, g = Math.max(0, grime(s) + 0.25) * strong, w = 0.55 + wear(s);
      if (i % 4 === 0) {
        blot(ctx, x + nx * 8, y + ny * 8, mix(6, 14, rnd()), '178,140,94', 0.09 * strong * (0.4 + g)); blot(ctx, x - nx * 10, y - ny * 10, mix(9, 20, rnd()), '96,108,112', 0.1 * strong * (0.4 + g));
      }
      if (rnd() < 0.5) blot(ctx, x + nx * (2.4 + near(1.6)), y + ny * (2.4 + near(1.6)), mix(1, 3.4, rnd()), '88,68,44', 0.42 * g * rnd());
      if (rnd() < 0.05) blot(ctx, x + near(9), y + near(9), mix(1.5, 6, rnd()), '80,66,46', 0.3 * g);
      const pale = strong * Math.max(0, w) * mix(0.35, 0.75, fine(s) + 0.5);
      blot(ctx, x + near(0.7), y + near(0.7), mix(1.2, 2.5, rnd()), '236,224,198', pale);
      if (strong > 0.5) blot(ctx, x, y, 1.6, '246,234,210', 0.85 * mix(0.3, 1, fine(s) + 0.5) * Math.max(0.25, w));
      if (strong < 0.5) blot(ctx, x + nx, y + ny, 1.3, '112,104,88', 0.2 * Math.max(0, 0.6 + wear(s + 90)));
    });
  }
  // where two folds cross the sheet is worn thin and dirty
  for (const [x, y, r] of [[346, 313, 13], [629, 327, 9], [903, 346, 11]]) for (let i = 0; i < 14; i++) blot(ctx, x + near(r), y + near(r * 0.7), mix(1, r * 0.6, rnd()), '86,68,46', mix(0.05, 0.22, rnd()), mix(0.4, 1, rnd()), near(1.5));

  // the folded-over corner: its underside, painted beyond the fold (see flapGeometry), and its soft shadow on the sheet
  const [fa, fb] = [shape.FLAP[0], shape.FLAP[shape.FLAP.length - 1]];
  ctx.save(); ctx.beginPath(); ctx.moveTo(fa[0] - 2, fa[1] - 2); ctx.lineTo(1100, PAGE.y0); ctx.lineTo(1280, PAGE.y0); ctx.lineTo(1280, fb[1] - 4); ctx.lineTo(fb[0] + 1, fb[1] - 2); ctx.clip();
  ctx.fillStyle = '#c0c1b6'; ctx.fillRect(1060, PAGE.y0, 220, 180);
  for (let i = 0; i < 60; i++) blot(ctx, mix(1080, 1230, rnd()), mix(-10, 140, rnd()), mix(6, 24, rnd()), rnd() < 0.6 ? '128,142,146' : '206,196,170', mix(0.04, 0.14, rnd()), mix(0.4, 1, rnd()), near(1.5));
  ctx.restore();
  curve(shape.FLAP, 2, true).forEach(([x, y], i, all) => {
    const m = Math.sin(Math.PI * i / all.length);
    blot(ctx, x - 9 + near(4), y + 9 + near(4), mix(12, 26, rnd()), '104,82,56', 0.085 * m); blot(ctx, x - 1.5 + near(1), y + 1.5 + near(1), mix(2.5, 6, rnd()), '58,46,32', 0.26 * m);
  });
  // tears: at the foot of the first fold, and on the left where the level fold runs out. The dark cloth shows
  for (const tear of [[[298, 660], [301, 621], [307, 617], [310, 598], [313, 617], [314, 660]], [[52, 290], [68, 287], [82, 289], [68, 292], [52, 294]]]) {
    ctx.fillStyle = 'rgb(28,34,36)'; ctx.beginPath(); curve(tear, 2.5, true).forEach(([x, y]) => ctx.lineTo(x + near(0.6), y + near(0.6))); ctx.fill();
  }

  // browned right along the tear, unevenly
  for (const path of [shape.LEFT, shape.TOP, shape.BOTTOM, shape.RIGHT.slice(2)]) {
    const much = drift(46), fine = drift(9);
    curve(path, 1.6, true).forEach(([x, y], i) => { const g = Math.max(0.1, 0.62 + much(i * 1.6) * 1.1); blot(ctx, x + near(2.5), y + near(2.5), mix(2.5, 9, fine(i * 1.6) + 0.5), '98,74,46', 0.15 * g); });
  }

  // the torn edge: feathered pulp, pale where it broke last
  for (const path of rims) for (const [x, y] of curve(path, 1.1, true)) {
    ctx.fillStyle = rnd() < 0.5 ? `rgba(232,222,198,${mix(0.15, 0.6, rnd())})` : `rgba(92,74,50,${mix(0.1, 0.45, rnd())})`;
    ctx.fillRect(x + near(2.4), y + near(2.4), mix(0.4, 1.2, rnd()), mix(0.4, 1.2, rnd()));
  }

  // the pulp itself: soft clouds, and the weave, over everything
  const cloud = noiseTile(rnd, N, [[5, 6, 1], [13, 11, 0.5], [47, 50, 0.4]]), out = ctx.getImageData(0, 0, W, H), d = out.data;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4, t = tooth[(y & 511) * N + (x & 511)] - 0.5, c = cloud[((y * 0.53) & 511) * N + ((x * 0.47 + y * 0.09) & 511)] - 0.5, m = 1 + t * 0.17 + c * 0.05;
    d[i] *= m * (1 + c * 0.04); d[i + 1] *= m; d[i + 2] *= m * (1 - c * 0.07);
  }
  ctx.putImageData(out, 0, 0);
}

// x of a line going down the page, at height y
function crossingX(path, y) {
  for (let i = 1; i < path.length; i++) if (y <= path[i][1]) { const [ax, ay] = path[i - 1], [bx, by] = path[i]; return mix(ax, bx, Math.max(0, (y - ay) / (by - ay || 1))); }
  return path[path.length - 1][0];
}
