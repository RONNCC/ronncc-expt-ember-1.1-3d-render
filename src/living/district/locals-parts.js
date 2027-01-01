// Body parts, clothes and props for district/locals.js: small smooth meshes with baked vertex colours.
// Every mesh is drawn instanced, tinted by its instance colour: a baked colour is a FACTOR on that tint, so skin with
// lips and eyes, or a jacket with a collar and buttons, is one draw call (a factor may be above 1, e.g. eye whites).
// Limbs hang from their joint at the origin down -y, +z is the front. Sizes are for a 1.68 m adult.

import { WALKING, signFont } from './walking.js';

export const SIZE = {
  thigh: 0.42, shin: 0.39, ankle: 0.075, hipX: 0.088, hip: 0.88, waist: 0.12, // hip joint height; waist pivot above the hips
  shoulderX: 0.165, shoulderY: 0.325, neck: 0.42, // on the chest, above the waist pivot
  uarm: 0.275, farm: 0.25, palm: 0.082, grip: 0.028, // wrist to the centre of the palm, and palm to the axis of a held stick
  mouth: [0, 0.083, 0.108], eyes: [0, 0.143, 0.1], // on the head, from the neck pivot
};

const G = (x, s) => Math.exp(-(x * x) / (2 * s * s));
const sstep = (a, b, x) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
const spow = (v, e) => Math.sign(v) * Math.abs(v) ** e;
const WHITE = [1, 1, 1];

class Mesher {
  constructor() { this.p = []; this.c = []; this.i = []; }
  get n() { return this.p.length / 3; }
  vert(p, c = WHITE) { this.p.push(p[0], p[1], p[2]); this.c.push(c[0], c[1], c[2]); return this.n - 1; }
  tri(a, b, c, flip) { if (flip) this.i.push(a, c, b); else this.i.push(a, b, c); }
  // rows x cols of points; `wrap` closes the columns, capA/capB fan the first/last row to a point
  grid(rows, cols, at, { color = () => WHITE, wrap = true, flip = false, capA = null, capB = null } = {}) {
    const s = this.n;
    for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) { const p = at(r, k); this.vert(p, color(r, k, p)); }
    const last = wrap ? cols : cols - 1;
    for (let r = 0; r + 1 < rows; r++) for (let k = 0; k < last; k++) {
      const a = s + r * cols + k, b = s + r * cols + ((k + 1) % cols), c = a + cols, d = b + cols;
      this.tri(a, b, d, flip); this.tri(a, d, c, flip);
    }
    if (capA) { const o = this.vert(capA, color(0, 0, capA)); for (let k = 0; k < last; k++) this.tri(o, s + ((k + 1) % cols), s + k, flip); }
    if (capB) { const o = this.vert(capB, color(rows - 1, 0, capB)), b = s + (rows - 1) * cols; for (let k = 0; k < last; k++) this.tri(o, b + k, b + ((k + 1) % cols), flip); }
    return this;
  }
  // rings along y, bottom to top: [y, rx, zFront, zBack, cz?]; e < 1 squares the section off
  loft(rings, cols, { e = 1, color, capA = true, capB = true } = {}) {
    const sec = (r, k) => {
      const [y, rx, zf, zb = zf, cz = 0] = rings[r], a = (k / cols) * Math.PI * 2, c = spow(Math.cos(a), e);
      return [rx * spow(Math.sin(a), e), y, cz + c * (c > 0 ? zf : zb)];
    };
    const f = rings[0], l = rings[rings.length - 1];
    return this.grid(rings.length, cols, sec, { color, capA: capA ? [0, f[0], f[4] ?? 0] : null, capB: capB ? [0, l[0], l[4] ?? 0] : null });
  }
  tube(pts, radii, sides, color) { // round tube through pts, closed at both ends
    const n = pts.length, sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const unit = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
    const d0 = unit(sub(pts[1], pts[0]));
    let u = unit(cross(Math.abs(d0[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], d0));
    const fr = pts.map((_, i) => {
      const d = unit(sub(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)])), k = u[0] * d[0] + u[1] * d[1] + u[2] * d[2];
      u = unit([u[0] - k * d[0], u[1] - k * d[1], u[2] - k * d[2]]);
      return [u, cross(d, u)];
    });
    return this.grid(n, sides, (r, k) => {
      const a = (k / sides) * Math.PI * 2, c = Math.cos(a) * radii[r], s = Math.sin(a) * radii[r], [q, w] = fr[r];
      return [0, 1, 2].map((j) => pts[r][j] + q[j] * c + w[j] * s);
    }, { color: color && (() => color), capA: pts[0], capB: pts[n - 1] });
  }
  blob(c, r, ws, hs, color) {
    return this.grid(hs - 1, ws, (i, k) => {
      const v = -Math.PI / 2 + ((i + 1) / hs) * Math.PI, a = (k / ws) * Math.PI * 2;
      return [c[0] + r[0] * Math.cos(v) * Math.sin(a), c[1] + r[1] * Math.sin(v), c[2] + r[2] * Math.cos(v) * Math.cos(a)];
    }, { color: color && (() => color), capA: [c[0], c[1] - r[1], c[2]], capB: [c[0], c[1] + r[1], c[2]] });
  }
  quad(a, b, c, d, color) { const i = [a, b, c, d].map((p) => this.vert(p, color)); this.tri(i[0], i[1], i[2]); this.tri(i[0], i[2], i[3]); return this; }
  box(c, h, color) {
    const [x, y, z] = c, [a, b, d] = h, v = (i, j, k) => [x + i * a, y + j * b, z + k * d];
    this.quad(v(-1, -1, 1), v(1, -1, 1), v(1, 1, 1), v(-1, 1, 1), color); this.quad(v(1, -1, -1), v(-1, -1, -1), v(-1, 1, -1), v(1, 1, -1), color);
    this.quad(v(1, -1, 1), v(1, -1, -1), v(1, 1, -1), v(1, 1, 1), color); this.quad(v(-1, -1, -1), v(-1, -1, 1), v(-1, 1, 1), v(-1, 1, -1), color);
    this.quad(v(-1, 1, 1), v(1, 1, 1), v(1, 1, -1), v(-1, 1, -1), color); return this.quad(v(-1, -1, -1), v(1, -1, -1), v(1, -1, 1), v(-1, -1, 1), color);
  }
  mirrorX() { for (let k = 0; k < this.p.length; k += 3) this.p[k] *= -1; return this.flip(); }
  mirrorZ() { for (let k = 2; k < this.p.length; k += 3) this.p[k] *= -1; return this.flip(); }
  flip() { for (let k = 0; k < this.i.length; k += 3) { const a = this.i[k + 1]; this.i[k + 1] = this.i[k + 2]; this.i[k + 2] = a; } return this; }
  build(THREE) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(this.c), 3));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(this.i), 1));
    g.computeVertexNormals();
    return g;
  }
}

// ---------------------------------------------------------------- head
// Skull profile about the head centre: [y, half width, front depth, back depth]
const HC = [0, 0.145, 0.018]; // head centre above the neck pivot
const SKULL = [[-0.115, 0.014, 0.066, -0.02], [-0.108, 0.030, 0.076, 0.004], [-0.095, 0.045, 0.081, 0.03], [-0.075, 0.0575, 0.083, 0.052], [-0.052, 0.066, 0.0845, 0.072],
  [-0.03, 0.071, 0.0855, 0.088], [-0.005, 0.0735, 0.0865, 0.097], [0.02, 0.0745, 0.0885, 0.1], [0.05, 0.073, 0.0855, 0.096], [0.075, 0.0645, 0.0735, 0.083],
  [0.095, 0.049, 0.055, 0.063], [0.108, 0.029, 0.031, 0.037], [0.115, 0.004, 0.004, 0.005]];
function skull(y, j) {
  let i = 0; while (i < SKULL.length - 2 && y > SKULL[i + 1][0]) i++;
  const a = SKULL[i], b = SKULL[i + 1], h = b[0] - a[0], u = Math.min(1, Math.max(0, (y - a[0]) / h));
  const m = (k) => { const p = SKULL[Math.max(0, k - 1)], q = SKULL[Math.min(SKULL.length - 1, k + 1)]; return ((q[j] - p[j]) / (q[0] - p[0])) * h; };
  const u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * a[j] + (u3 - 2 * u2 + u) * m(i) + (-2 * u3 + 3 * u2) * b[j] + (u3 - u2) * m(i + 1);
}
const relief = (x, y) => { // nose, eye sockets, lips, cheeks and chin pushed out of the front of the skull
  const ax = Math.abs(x), down = Math.min(1, Math.max(0, (0.012 - y) / 0.045));
  const nose = y > -0.045 ? (0.002 + 0.019 * down ** 1.15) * G(x, 0.0062 + 0.0045 * down) * sstep(-0.045, -0.034, y) * sstep(0.03, 0.005, y) : 0;
  return nose + 0.0045 * G(ax - 0.0125, 0.005) * G(y + 0.034, 0.005) // nostril wings
    - 0.0075 * G(ax - 0.031, 0.0145) * G(y - 0.001, 0.0095) + 0.003 * G(ax - 0.026, 0.02) * G(y - 0.02, 0.006)
    + 0.003 * G(ax - 0.044, 0.014) * G(y + 0.022, 0.012)
    + (0.0055 * G(y + 0.0555, 0.0036) + 0.006 * G(y + 0.0655, 0.0042) - 0.002 * G(y + 0.0605, 0.0016) - 0.003 * G(y + 0.077, 0.006)) * G(x, 0.016)
    + 0.004 * G(x, 0.018) * G(y + 0.097, 0.009);
};
const headAt = (y, a) => {
  const c = Math.cos(a), x = skull(y, 1) * spow(Math.sin(a), 0.94);
  const z = c > 0 ? skull(y, 2) * spow(c, 0.9) : skull(y, 3) * c;
  return [x, y, z + (c > 0 ? relief(x, y) * sstep(0, 0.35, c) : 0)];
};
const faceZ = (x, y) => { // front surface at (x, y)
  let lo = 0, hi = Math.PI / 2;
  for (let k = 0; k < 24; k++) { const m = (lo + hi) / 2; if (headAt(y, m)[0] < Math.abs(x)) lo = m; else hi = m; }
  return headAt(y, lo)[2];
};
const at = (p) => [p[0] + HC[0], p[1] + HC[1], p[2] + HC[2]];
const COLS = [0, 5, 10, 17, 26, 37, 52, 72, 98, 135].map((d) => (d * Math.PI) / 180);
const HEAD_A = [...COLS, Math.PI, ...COLS.slice(1).reverse().map((a) => 2 * Math.PI - a)];
const HEAD_Y = [-0.113, -0.106, -0.096, -0.082, -0.0725, -0.066, -0.0605, -0.0555, -0.0505, -0.046, -0.042, -0.0365, -0.029, -0.018, -0.007, 0.004, 0.016, 0.034, 0.06, 0.085, 0.105];

function head(THREE) {
  const m = new Mesher();
  m.grid(HEAD_Y.length, HEAD_A.length, (r, k) => at(headAt(HEAD_Y[r], HEAD_A[k])), {
    capA: at([0, -0.115, 0.045]), capB: at([0, 0.1145, 0]),
    color: (r, k, p) => {
      const x = p[0], y = p[1] - HC[1], ax = Math.abs(x);
      if (p[2] < 0.05) return WHITE;
      const lip = Math.min(1, (G(y + 0.0555, 0.0034) + G(y + 0.0655, 0.0036)) * sstep(0.026, 0.017, ax) * 1.2);
      const seam = G(y + 0.0605, 0.0018) * sstep(0.027, 0.02, ax);
      const socket = 0.22 * G(ax - 0.031, 0.013) * G(y - 0.004, 0.009), under = -0.35 * G(ax, 0.016) * G(y + 0.0445, 0.003);
      const s = 1 - socket - under - 0.3 * seam, cheek = 0.06 * G(ax - 0.044, 0.014) * G(y + 0.03, 0.014);
      return [s * (1 - 0.02 * lip + cheek), s * (1 - 0.22 * lip - cheek * 0.6), s * (1 - 0.18 * lip - cheek * 0.6)];
    },
  });
  const skin = (dx, dy, cx, cy, out) => at([cx + dx, cy + dy, faceZ(cx + dx, cy + dy) + out]);
  // lips and the line between them
  const mouth = (lo, hi, w, out, c) => m.grid(2, 7, (r, k) => { const u = k / 3 - 1; return skin(u * w, (r ? hi : lo)(u), 0, -0.0605, out); }, { wrap: false, color: () => c });
  mouth(() => 0, (u) => 0.0058 * (1 - u * u) ** 0.7 - 0.0012 * G(u, 0.16), 0.0225, 0.0008, [0.86, 0.6, 0.62]);
  mouth((u) => -0.0072 * (1 - u * u) ** 0.7, () => 0, 0.0205, 0.0008, [0.95, 0.68, 0.68]);
  mouth((u) => -0.0009 - 0.0006 * u * u, (u) => 0.0007 - 0.0006 * u * u, 0.0235, 0.0014, [0.34, 0.22, 0.23]);
  for (const s of [-1, 1]) {
    // almond eye: white, iris, lash line; then the brow. Laid on the face surface, 1-2 mm proud
    const cx = 0.0312 * s, cy = 0.0005, N = 7, W = 0.0145;
    const lid = (u) => 0.0058 * (1 - u * u) ** 0.8, low = (u) => -0.0042 * (1 - u * u) ** 0.9, tilt = (u) => 0.0018 * u * s;
    const strip = (lo, hi, w, out, c, n = N, bow = 0.0022) => m.grid(2, n, (r, k) => { const u = (k / (n - 1)) * 2 - 1; return skin(u * w, tilt(u) + (r ? hi : lo)(u), cx, cy, out + bow * (1 - u * u)); }, { wrap: false, color: () => c });
    strip(low, lid, W, 0.0006, [1.5, 1.75, 2.1]);
    strip((u) => -0.0046 * Math.sqrt(Math.max(0, 1 - u * u)), (u) => 0.0054 * Math.sqrt(Math.max(0, 1 - u * u)), 0.0058, 0.0032, [0.07, 0.05, 0.045], 7, 0.0004);
    strip((u) => lid(u) - 0.0012, (u) => lid(u) + 0.0016, W * 1.06, 0.0014, [0.12, 0.09, 0.08]);
    m.grid(2, 5, (r, k) => { // brow, thick at the nose, thin at the temple
      const u = s > 0 ? k / 4 : 1 - k / 4, x = s * (0.013 + 0.034 * u), y = 0.0165 + 0.005 * Math.sin(u * 2.3) + (r ? 0.0034 : -0.0024) * (1 - 0.65 * u);
      return at([x, y, faceZ(x, y) + 0.0014]);
    }, { wrap: false, color: () => [0.16, 0.13, 0.13] });
    m.blob(at([0.0755 * s, -0.012, -0.012]), [0.007, 0.026, 0.0155], 6, 5, [0.96, 0.88, 0.86]); // ear
  }
  // neck into the skull, leaning forward a little
  m.loft([[-0.04, 0.05, 0.042, 0.05, -0.006], [0, 0.052, 0.049, 0.052, 0.002], [0.045, 0.0495, 0.049, 0.05, 0.008], [0.1, 0.05, 0.05, 0.052, 0.012]], 10, { capA: false, capB: false, color: (r) => (r === 3 ? [0.75, 0.72, 0.72] : [0.93, 0.92, 0.92]) });
  return m.build(THREE);
}

// hair is a shell over the skull whose thickness runs to nothing at the hairline, so its edge follows the head
const strand = (a, y) => { const n = 0.5 + 0.5 * Math.sin(a * 23 + Math.sin(a * 9 + y * 31) * 1.7); return 0.72 + 0.5 * n * n; };
const lerpKeys = (keys, a) => { let i = 0; while (i < keys.length - 2 && a > keys[i + 1][0]) i++; const [a0, v0] = keys[i], [a1, v1] = keys[i + 1]; return v0 + (v1 - v0) * sstep(0, 1, (a - a0) / (a1 - a0)); };
function hairShell(m, line, thick, { soft = 0.02, hang = false, cols = 24, rows = 8 } = {}) {
  const TOP = 0.1125, pt = (r, a) => {
    const s = a > Math.PI ? 2 * Math.PI - a : a, y0 = lerpKeys(line, s), u = r < 2 ? 0 : (r - 1) / (rows - 2), y = r === 0 ? y0 + (hang ? 0.002 : -0.004) : y0 + (TOP - y0) * (0.12 * u + 0.88 * (1 - (1 - u) ** 1.4));
    const lift = hang ? 0.75 + 0.25 * sstep(0, soft, y - y0) : 0.12 + 0.88 * sstep(0, soft, y - y0), t = r === 0 ? (hang ? 0.001 : -0.006) : thick(y, a, s) * lift;
    const p = headAt(y, a); if (p[2] > 0) p[2] -= relief(p[0], y);
    if (hang && y < 0) { const q = headAt(0, a), k = r === 0 ? 0.9 : 0.985; p[0] = q[0] * k; p[2] = q[2] > 0 ? Math.min(q[2], p[2] + 0.012) * k : q[2] * k; } // long hair hangs straight past the jaw
    const up = Math.max(0, y) / 0.115, n = Math.sqrt(Math.max(0, 1 - up * up * 0.8));
    return at([p[0] + Math.sin(a) * t * n, y + t * up * 0.95, p[2] + Math.cos(a) * t * n]);
  };
  m.grid(rows, cols, (r, k) => pt(r, (k / cols) * Math.PI * 2), {
    capB: at([0, 0.1145 + thick(0.114, 0, 0) * 0.95, -0.002]),
    color: (r, k) => { const v = strand((k / cols) * Math.PI * 2, r * 0.03) * (r === 0 ? 0.4 : 0.78 + 0.22 * (r / rows)); return [v, v, v]; },
  });
  return m;
}
const SHORT = [[0, 0.062], [0.45, 0.066], [0.8, 0.055], [1.05, 0.036], [1.3, -0.004], [1.52, -0.012], [1.75, 0.014], [2.05, -0.02], [2.4, -0.062], [Math.PI, -0.078]];
const hairShort = (THREE) => hairShell(new Mesher(), SHORT, (y, a, s) => 0.006 + 0.012 * sstep(0.02, 0.09, y) + 0.004 * G(a - 0.5, 0.5) * sstep(0.04, 0.08, y) + 0.003 * sstep(1.4, 2.6, s)).build(THREE);
const hairBun = (THREE) => {
  const m = hairShell(new Mesher(), [[0, 0.066], [0.5, 0.06], [0.95, 0.036], [1.25, 0.004], [1.6, -0.016], [2, -0.03], [2.5, -0.07], [Math.PI, -0.084]], (y, a) => 0.009 + 0.004 * sstep(0.03, 0.1, y) - 0.004 * G(a > Math.PI ? a - 2 * Math.PI : a, 0.07) * sstep(0.05, 0.09, y));
  m.blob(at([0, -0.004, -0.128]), [0.036, 0.033, 0.026], 10, 6, [0.8, 0.8, 0.8]);
  return m.build(THREE);
};
const hairBob = (THREE) => hairShell(new Mesher(), [[0, 0.03], [0.5, 0.03], [0.78, 0.022], [0.95, -0.03], [1.12, -0.082], [1.6, -0.088], [2.2, -0.092], [Math.PI, -0.096]],
  (y, a, s) => 0.013 + 0.004 * sstep(0.03, 0.09, y) + 0.005 * sstep(0.02, -0.06, y) * sstep(0.7, 1.3, s), { soft: 0.013, hang: true, rows: 9, cols: 26 }).build(THREE);
function cap(THREE) { // soft flat cap with a short peak
  const m = new Mesher(), Y = [0.028, 0.034, 0.046, 0.062, 0.078, 0.092, 0.103, 0.111];
  m.grid(Y.length, 20, (r, k) => {
    const a = (k / 20) * Math.PI * 2, p = headAt(Y[r], a), t = [0.01, 0.018, 0.024, 0.027, 0.028, 0.028, 0.026, 0.02][r], up = r / 7;
    return at([p[0] * 1.01 + Math.sin(a) * t, Y[r] + 0.018 * up + 0.012 * Math.cos(a) * -1 * (1 - up), (p[2] > 0 ? p[2] - relief(p[0], Y[r]) : p[2]) + Math.cos(a) * t]);
  }, { capB: at([0, 0.136, 0]), color: (r) => (r < 2 ? [0.6, 0.6, 0.6] : WHITE) });
  const peak = (dy) => (r, k) => { const u = (k / 10) * 2 - 1, a = u * 1.05, R = r / 2; return at([Math.sin(a) * (0.084 + 0.012 * R), 0.024 - 0.013 * R - 0.006 * u * u + dy, Math.cos(a) * (0.09 + 0.05 * R * Math.sqrt(1 - u * u * 0.85)) + 0.004]); };
  m.grid(3, 11, peak(0.004), { wrap: false, flip: true, color: () => [0.8, 0.8, 0.8] }); m.grid(3, 11, peak(0), { wrap: false, color: () => [0.35, 0.35, 0.35] });
  return m.build(THREE);
}
function straw(THREE) { // wide cone hat, woven rings
  const m = new Mesher(), N = WALKING ? 16 : 6, R = 0.21; // on foot more and darker rings: six soft ones read as a smooth lampshade
  const pt = (o) => (r, k) => { const u = 1 - r / N, a = (k / 22) * Math.PI * 2; return at([Math.sin(a) * R * u, 0.047 + 0.108 * (1 - u ** 1.12) + o, Math.cos(a) * R * u]); };
  const tone = (d) => (r, k) => { const v = d * ((r % 2 ? (WALKING ? 0.56 : 0.78) : 1) - (k % (WALKING ? 2 : 4) === 0 ? 0.08 : 0)); return [v, v, v]; };
  m.grid(N, 22, pt(0), { capB: at([0, 0.157, 0]), color: tone(1) });
  m.grid(N, 22, pt(-0.005), { capB: at([0, 0.151, 0]), color: tone(0.45), flip: true });
  m.tube([[-0.082, 0.05, 0.0], [-0.077, -0.02, 0.012], [-0.066, -0.075, 0.03], [-0.035, -0.112, 0.045], [0, -0.118, 0.05], [0.035, -0.112, 0.045], [0.066, -0.075, 0.03], [0.077, -0.02, 0.012], [0.082, 0.05, 0]].map(at), Array(9).fill(0.0022), 5, [0.25, 0.2, 0.16]);
  return m.build(THREE);
}

// ---------------------------------------------------------------- trunk
// chest-local rings from inside the waistband up to the neck: [y, rx, zFront, zBack]
const TRUNK = [[-0.07, 0.128, 0.092, 0.09], [-0.01, 0.132, 0.096, 0.09], [0.05, 0.143, 0.104, 0.095], [0.12, 0.151, 0.112, 0.1], [0.19, 0.161, 0.12, 0.108], [0.25, 0.17, 0.12, 0.114],
  [0.3, 0.18, 0.11, 0.114], [0.335, 0.186, 0.098, 0.106], [0.36, 0.177, 0.083, 0.095], [0.383, 0.146, 0.074, 0.087], [0.402, 0.104, 0.067, 0.077], [0.416, 0.074, 0.062, 0.068]];
const trunk = (y, j) => { let i = 0; while (i < TRUNK.length - 2 && y > TRUNK[i + 1][0]) i++; const a = TRUNK[i], b = TRUNK[i + 1]; return a[j] + (b[j] - a[j]) * Math.min(1, (y - a[0]) / (b[0] - a[0])); };
const zf = (x, y, back = false) => { const q = 1 - Math.min(1, Math.abs(x) / trunk(y, 1)) ** (2 / 0.86); return (back ? -trunk(y, 3) : trunk(y, 2)) * q ** 0.43; };
function torso(THREE) { // buttoned shirt or jacket with a small stand collar
  const m = new Mesher();
  m.loft([...TRUNK, [0.424, 0.066, 0.06, 0.064], [0.45, 0.061, 0.058, 0.06, 0.003], [0.452, 0.056, 0.053, 0.055, 0.003], [0.42, 0.05, 0.048, 0.05]], 18, {
    e: 0.86, capB: false,
    color: (r, k, p) => {
      if (r === 15) return [0.3, 0.3, 0.3];
      if (r >= 12) return [1.12, 1.12, 1.12];
      const fold = 1 - 0.1 * G(Math.abs(p[0]) - 0.12, 0.03) * sstep(0.2, 0.32, p[1]);
      return [fold, fold, fold];
    },
  });
  // placket, buttons and pockets lie on the cloth
  m.grid(9, 3, (r, k) => { const y = -0.05 + 0.455 * (r / 8), x = (k - 1) * 0.011; return [x, y, zf(x, y) + (k === 1 ? 0.0055 : 0.003)]; }, { wrap: false, color: (r, k) => (k === 2 ? [0.55, 0.55, 0.55] : [1.05, 1.05, 1.05]) });
  for (let b = 0; b < 5; b++) { const y = 0.0 + b * 0.085; m.blob([0, y, zf(0, y) + 0.006], [0.0055, 0.0055, 0.003], 5, 3, [0.45, 0.42, 0.4]); }
  for (const s of [-1, 1]) for (const [y0, y1, w, c] of [[0.17, 0.245, 0.034, 0.93], [0.232, 0.252, 0.036, 0.8]])
    m.grid(2, 4, (r, k) => { const x = s * 0.078 + (k / 1.5 - 1) * w, y = r ? y1 : y0; return [x, y, zf(x, y) + 0.0045]; }, { wrap: false, color: () => [c, c, c] });
  return m.build(THREE);
}
// singlet: shoulders and arms bare. Its instance colour is always SINGLET, so the bare part can be baked as skin/cloth.
export const SINGLET = 0xb9b7ab, SINGLET_SKIN = 0xb07c56;
function singlet(THREE) {
  const lin = (h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; }, a = lin(SINGLET), b = lin(SINGLET_SKIN), skin = [b[0] / a[0], b[1] / a[1], b[2] / a[2]];
  const m = new Mesher(), N = 26, e = 0.86;
  m.loft([...TRUNK, [0.44, 0.056, 0.053, 0.056]], 22, { e, color: () => skin });
  const edge = (x, back) => { const ax = Math.abs(x), n = back ? 0.31 : 0.25; return ax < 0.085 ? n + (0.335 - n) * (ax / 0.085) ** 2.2 : 0.335 - 0.115 * sstep(0.1, 0.165, ax); }; // scooped neck, cut-away arms
  m.grid(8, N, (r, k) => {
    const a = (k / N) * Math.PI * 2, c = spow(Math.cos(a), e), sn = spow(Math.sin(a), e), top = edge(0.165 * sn, c < 0), y = r === 7 ? top : -0.07 + (top + 0.07) * (r / 6), o = r === 7 ? -0.002 : 0.0035;
    return [(trunk(y, 1) + o) * sn, y, c * ((c > 0 ? trunk(y, 2) : trunk(y, 3)) + o)];
  }, { color: (r, k) => (r === 6 ? [0.86, 0.86, 0.86] : k % 2 ? [0.95, 0.95, 0.95] : WHITE) });
  const over = (ax) => { let y = 0.36; while (y < 0.415 && trunk(y, 1) > ax) y += 0.001; return y; }; // height of the shoulder line at ax
  for (const s of [-1, 1]) m.grid(11, 3, (r, k) => { // straps over the shoulders
    const x = s * (0.078 + 0.034 * (s > 0 ? k / 2 : 1 - k / 2)), yt = over(Math.abs(x)), u = Math.abs(r - 5) / 5, y = yt - (yt - 0.3) * u ** 1.7, back = r > 5;
    return [x, y + 0.008 * (1 - u), r === 5 ? -0.004 : zf(x, y, back) + (back ? -1 : 1) * (0.0035 + 0.006 * Math.sin(Math.PI * u))];
  }, { wrap: false, color: (r, k) => (k === 1 ? WHITE : [0.88, 0.88, 0.88]) });
  return m.build(THREE);
}
const pelvis = (THREE) => new Mesher().loft([[-0.095, 0.085, 0.07, 0.075], [-0.085, 0.135, 0.095, 0.11], [-0.06, 0.158, 0.108, 0.13], [-0.01, 0.17, 0.113, 0.136], [0.05, 0.165, 0.114, 0.124], [0.105, 0.155, 0.113, 0.111], [0.107, 0.158, 0.116, 0.114], [0.142, 0.155, 0.116, 0.111], [0.1, 0.15, 0.111, 0.106]], 16,
  { e: 0.86, color: (r) => (r >= 6 ? [0.5, 0.48, 0.46] : WHITE) }).build(THREE);

const hem = (THREE) => new Mesher().loft([[-0.105, 0.15, 0.1, 0.11], [-0.115, 0.185, 0.13, 0.139], [-0.06, 0.183, 0.128, 0.141], [0.0, 0.179, 0.124, 0.138], [0.06, 0.169, 0.119, 0.128], [0.12, 0.154, 0.113, 0.11], [0.17, 0.146, 0.107, 0.099], [0.21, 0.138, 0.098, 0.09]], 20,
  { e: 0.88, capB: false, color: (r) => (r === 0 ? [0.12, 0.12, 0.12] : r === 1 ? [0.85, 0.85, 0.85] : WHITE) }).build(THREE); // untucked shirt or jacket below the waist
function skirt(THREE) { // straight dress or coat skirt, waist to mid-calf, from the hip joint
  const Y = [-0.52, -0.52, -0.4, -0.26, -0.13, -0.04, 0.04, 0.1, 0.135];
  const RX = [0.12, 0.172, 0.17, 0.17, 0.174, 0.177, 0.17, 0.156, 0.146], ZF = [0.1, 0.158, 0.15, 0.13, 0.126, 0.122, 0.117, 0.113, 0.108], ZB = [0.1, 0.146, 0.142, 0.14, 0.142, 0.142, 0.13, 0.112, 0.102];
  return new Mesher().loft(Y.map((y, i) => [y, RX[i], ZF[i], ZB[i]]), 32, {
    e: 0.92, color: (r, k) => { if (r === 0) return [0.15, 0.15, 0.15]; const v = 0.88 + 0.12 * Math.cos((k / 32) * Math.PI * 16) * (1 - r / 9) + 0.06; return k === 8 || k === 24 ? [0.6, 0.6, 0.6] : [v, v, v]; },
  }).build(THREE);
}
function skirtSit(THREE) { // the same skirt over a lap: back of the hips, along the thighs, down over the knees
  const P = [[-0.135, 0.0, 0.1, 0.04], [-0.12, 0.0, 0.15, 0.1], [-0.02, 0.012, 0.176, 0.112], [0.1, 0.014, 0.176, 0.098], [0.22, 0.008, 0.168, 0.086], [0.33, 0.002, 0.16, 0.078], [0.415, -0.01, 0.158, 0.08], [0.462, -0.06, 0.158, 0.078], [0.46, -0.14, 0.158, 0.074], [0.44, -0.25, 0.162, 0.07], [0.436, -0.255, 0.12, 0.04]];
  const N = 22;
  return new Mesher().grid(P.length, N, (r, k) => {
    const [z, y, w, h] = P[r], a = P[Math.max(0, r - 1)], b = P[Math.min(P.length - 1, r + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]), dz = (b[0] - a[0]) / l, dy = (b[1] - a[1]) / l;
    const t = (k / N) * Math.PI * 2, c = spow(Math.cos(t), 0.75) * h, dip = 1 - 0.14 * G(Math.sin(t), 0.35) * (r > 2 && r < 8 ? 1 : 0); // cloth dips between the thighs
    return [w * spow(Math.sin(t), 0.75), y + c * dip * dz, z - c * dip * dy];
  }, { capA: [0, 0, -0.137], capB: [0, -0.25, 0.437], flip: true, color: (r) => (r > 9 ? [0.15, 0.15, 0.15] : WHITE) }).build(THREE);
}
function panel(THREE) { // apron piece: a sheet bent round the front of the body, 1 wide, 1 tall downwards, 1 deep
  const m = new Mesher(), A = 1.25, pt = (o) => (r, k) => { const a = ((k / 12) * 2 - 1) * A; return [Math.sin(a) / Math.sin(A) / 2, -1 + r / 5, (Math.cos(a) - Math.cos(A)) / (1 - Math.cos(A)) - 1 + o * Math.cos(a) + 0.02 * Math.cos(a * 9) * (1 - r / 5)]; };
  m.grid(6, 13, pt(0), { wrap: false, color: (r, k) => (r === 5 || k === 0 || k === 12 ? [0.75, 0.75, 0.75] : [0.96 + 0.06 * Math.cos(k * 2.1), 0.96 + 0.06 * Math.cos(k * 2.1), 0.96 + 0.06 * Math.cos(k * 2.1)]) });
  m.grid(6, 13, pt(-0.05), { wrap: false, flip: true, color: () => [0.4, 0.4, 0.4] });
  return m.build(THREE);
}

// ---------------------------------------------------------------- limbs
const round = (y, r, up) => [0.45, 0.85].map((c) => [y + up * r * Math.sqrt(1 - c * c), r * c]); // rounded end, outermost first
function limb(THREE, rings, cols, color) { // rings top to bottom without ends: [y, rx, zf, zb]
  const t = rings[0], b = rings[rings.length - 1], end = (q, up) => round(q[0], q[1], up).map(([y, r]) => [y, r, r * (q[2] / q[1]), r * ((q[3] ?? q[2]) / q[1])]);
  const all = [...end(t, 1), ...rings, ...end(b, -1).reverse()].reverse();
  return new Mesher().loft(all, cols, { color }).build(THREE);
}
const thigh = (THREE) => limb(THREE, [[0, 0.088, 0.088, 0.092], [-0.08, 0.087, 0.09, 0.09], [-0.2, 0.079, 0.083, 0.08], [-0.32, 0.07, 0.074, 0.07], [-0.42, 0.063, 0.066, 0.063]], 10);
const shin = (THREE) => new Mesher().loft([[-0.352, 0.03, 0.03], [-0.372, 0.0635, 0.07, 0.068], [-0.374, 0.068, 0.0745, 0.0725], [-0.3, 0.066, 0.07, 0.07], [-0.18, 0.0645, 0.066, 0.071], [-0.07, 0.063, 0.065, 0.067], [0, 0.063, 0.066, 0.063], [0.022, 0.059, 0.061, 0.058], [0.045, 0.044, 0.046, 0.043], [0.059, 0.022, 0.023, 0.021]], 9,
  { color: (r) => (r < 2 ? [0.1, 0.1, 0.1] : r === 2 ? [0.8, 0.8, 0.8] : WHITE) }).build(THREE); // open trouser leg, dark inside the hem
const calf = (THREE) => limb(THREE, [[0, 0.054, 0.058, 0.053], [-0.05, 0.05, 0.052, 0.056], [-0.12, 0.051, 0.045, 0.062], [-0.2, 0.045, 0.041, 0.054], [-0.3, 0.034, 0.036, 0.038], [-0.36, 0.033, 0.036, 0.038], [-0.385, 0.035, 0.04, 0.042]], 10);
function shoe(THREE) { // from the ankle joint: low leather shoe, flat sole at -0.075
  const S = [[-0.062, 0.016, 0.004], [-0.058, 0.03, 0.02], [-0.04, 0.0365, 0.034], [-0.01, 0.0385, 0.03], [0.03, 0.04, 0.012], [0.07, 0.0445, -0.012], [0.11, 0.0475, -0.026], [0.145, 0.043, -0.034], [0.17, 0.031, -0.042], [0.183, 0.014, -0.05]];
  const m = new Mesher(), N = 8, mid = -0.05, sole = -SIZE.ankle;
  m.grid(S.length, N, (r, k) => {
    const [z, w, h] = S[r], a = (k / N) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    return [w * spow(s, 0.8), c > 0 ? mid + (h - mid) * spow(c, 0.85) : mid + (sole - mid) * Math.min(1, -c * 1.9), z];
  }, { flip: true, capA: [0, -0.05, -0.064], capB: [0, -0.062, 0.185], color: (r, k, p) => (p[1] < -0.062 ? [0.45, 0.45, 0.45] : WHITE) });
  m.loft([[-0.03, 0.036, 0.042, 0.04], [0.015, 0.034, 0.037, 0.038], [0.05, 0.033, 0.034, 0.036]], 7, { color: () => [0.7, 0.7, 0.72] }); // sock
  return m.build(THREE);
}
const farm = (THREE) => limb(THREE, [[0, 0.041, 0.042, 0.042], [-0.05, 0.0415, 0.041, 0.041], [-0.13, 0.037, 0.034, 0.034], [-0.21, 0.031, 0.026, 0.026], [-0.245, 0.0285, 0.0225, 0.0225]], 8);
const sleeve = (THREE) => new Mesher().loft([[-0.215, 0.02, 0.02], [-0.232, 0.0365, 0.032], [-0.234, 0.04, 0.0355], [-0.2, 0.0395, 0.0365], [-0.1, 0.043, 0.0425], [-0.03, 0.0435, 0.044], [0, 0.042, 0.043], [0.02, 0.037, 0.038], [0.036, 0.022, 0.023]], 8,
  { color: (r) => (r < 2 ? [0.12, 0.12, 0.12] : r === 2 ? [0.8, 0.8, 0.8] : WHITE) }).build(THREE);

// left hand from the wrist: fingers -y, thumb +x, palm +z. The right hand is its mirror in z.
function hand(THREE, grip, right) {
  const m = new Mesher();
  m.loft([[-0.098, 0.034, 0.0095, 0.0105], [-0.088, 0.041, 0.0125, 0.0135], [-0.062, 0.043, 0.015, 0.0145], [-0.032, 0.036, 0.0165, 0.0155], [-0.01, 0.028, 0.0185, 0.0175], [0.012, 0.0265, 0.02, 0.02]], 8, { e: 0.85 });
  const F = [[0.031, 0.072, 0.0087], [0.0105, 0.08, 0.009], [-0.0105, 0.075, 0.0087], [-0.0305, 0.058, 0.0077]];
  F.forEach(([x, len, r], i) => {
    const bend = grip ? [1.0, 1.35, 1.0] : [0.16 + i * 0.05, 0.26 + i * 0.05, 0.22], seg = [0.45, 0.31, 0.24];
    let y = -0.086, z = -0.001, a = 0; const pts = [[x, y, z]];
    seg.forEach((q, j) => { a += bend[j]; const l = len * q * (grip ? 1.06 : 1); y -= Math.cos(a) * l; z += Math.sin(a) * l; pts.push([x * (grip ? 0.97 : 1 + 0.03 * (j + 1)), y, z]); });
    m.tube(pts, [r * 1.08, r * 1.04, r * 0.95, r * 0.72], 4, [1.02, 0.97, 0.96]);
  });
  const T = grip ? [[0.024, -0.022, 0.004], [0.043, -0.05, 0.018], [0.037, -0.077, 0.036], [0.018, -0.094, 0.047]] : [[0.022, -0.02, 0.004], [0.044, -0.045, 0.013], [0.055, -0.071, 0.019], [0.059, -0.095, 0.021]];
  m.tube(T, [0.015, 0.0125, 0.0105, 0.0078], 5, [1.02, 0.97, 0.96]);
  if (right) m.mirrorZ();
  return m.build(THREE);
}

// ---------------------------------------------------------------- props: unit shapes, scaled and tinted per use
const box = (THREE) => new Mesher().box([0, 0, 0], [0.5, 0.5, 0.5], WHITE).build(THREE);
const cyl = (THREE) => { // radius 1, from the origin down to -1
  const m = new Mesher(), N = 10, ring = (y, k) => [Math.sin((k / N) * Math.PI * 2), y, Math.cos((k / N) * Math.PI * 2)];
  m.grid(2, N, (r, k) => ring(r - 1, k));
  for (const y of [-1, 0]) { const s = m.n; for (let k = 0; k < N; k++) m.vert(ring(y, k)); const o = m.vert([0, y, 0]); for (let k = 0; k < N; k++) m.tri(o, s + k, s + ((k + 1) % N), y === -1); }
  return m.build(THREE);
};
function bowl(THREE) { // rim radius 1 at the origin, 1 deep; bowls, woks and baskets
  const m = new Mesher(), N = 20, out = [[0.36, -1], [0.4, -0.9], [0.55, -0.82], [0.78, -0.6], [0.92, -0.32], [0.98, -0.1], [1, 0]], inn = [[0.96, 0], [0.93, -0.12], [0.86, -0.32], [0.71, -0.56], [0.48, -0.74], [0.2, -0.8]];
  const P = [...out, ...inn];
  m.grid(P.length, N, (r, k) => { const a = (k / N) * Math.PI * 2; return [P[r][0] * Math.sin(a), P[r][1], P[r][0] * Math.cos(a)]; }, { capA: [0, -0.94, 0], capB: [0, -0.8, 0], color: (r, k) => { const v = (r < 6 ? 0.8 : r < 8 ? 1.15 : 0.62) * (k % 2 ? 0.94 : 1); return [v, v, v]; } });
  return m.build(THREE);
}
function canopy(THREE) { // open umbrella, apex at the origin: 8 bowed panels, dark underside, ribs
  const m = new Mesher(), R = 0.54, H = 0.21, Q = WALKING ? 6 : 3, N = 8 * Q, S = WALKING ? 8 : 5; // finer on foot: its cloth moves
  const pt = (o) => (r, k) => { const u = 1 - r / S, a = (k / N) * Math.PI * 2, f = (k % Q) / Q, sag = Math.sin(f * Math.PI), q = R * u * (1 - 0.055 * sag * u); return [q * Math.sin(a), -H * u ** 1.9 + 0.018 * sag * u * u + o, q * Math.cos(a)]; };
  m.grid(S, N, pt(0), { capB: [0, 0, 0], color: (r, k) => (k % Q === 0 && !WALKING ? [0.72, 0.72, 0.72] : WHITE) });
  m.grid(S, N, pt(-0.003), { capB: [0, -0.003, 0], flip: true, color: () => [0.5, 0.5, 0.5] });
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; m.tube([0, 0.35, 0.7, 1].map((u) => [R * u * Math.sin(a), -H * u ** 1.9 - 0.007, R * u * Math.cos(a)]), [0.0025, 0.0025, 0.0025, 0.002], 3, [0.25, 0.25, 0.25]); }
  m.tube([[0, 0.05, 0], [0, -0.02, 0]], [0.005, 0.007], 6, [0.2, 0.2, 0.2]);
  return m.build(THREE);
}
// Real print for the walk, where one can read over somebody's shoulder: columns of small type, headlines, a picture. Only characters the sign font has.
const TYPE = '一七三上二五今修候價元八公冰出刀前包各和品售四國地報場士多夜大奶好安室家專小山平店座彩房新旅日昌明星景月期毫永沙海渡滑火燈生當發白票立米紅船花茶街行西記豆貨賣車輪迎通酒重金鋪鎖鐘鐵院雨電頭飯館香魚';
export function newsprint(THREE) {
  if (!WALKING || typeof document === 'undefined') return null;
  const W = 2048, H = 1366, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const paint = () => {
    const c = cv.getContext('2d'); let n = 7; const r = () => { n = (n * 16807) % 2147483647; return n / 2147483647; };
    const F = '"WingKeeSign","Noto Sans CJK HK","PingFang TC",sans-serif', ink = '#2b2a2c'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = '#fbf8ee'; c.fillRect(0, 0, W, H); for (let k = 0; k < 500; k++) { c.fillStyle = `rgba(90,80,60,${0.05 * r()})`; c.fillRect(W * r(), H * r(), 2 + 60 * r(), 1 + 2 * r()); }
    const down = (t, x, y, px, col = ink) => { c.font = `700 ${px}px ${F}`; c.fillStyle = col; [...t].forEach((q, k) => c.fillText(q, x, y + (k + 0.5) * px * 1.08)); };
    const across = (t, x, y, px, col = ink) => { c.font = `700 ${px}px ${F}`; c.fillStyle = col; [...t].forEach((q, k) => c.fillText(q, x + (k + 0.5) * px * 1.06, y)); };
    const type = (x0, x1, y0, y1) => { // set from right to left, now and then the end of a paragraph
      c.font = `400 15px ${F}`; c.fillStyle = 'rgba(43,42,44,0.82)';
      for (let x = x1 - 9; x > x0 + 6; x -= 21) { const end = r() < 0.16 ? y0 + (y1 - y0) * (0.2 + 0.6 * r()) : y1; for (let y = y0 + 8; y < end - 6; y += 16.5) c.fillText(TYPE[Math.floor(r() * TYPE.length)], x, y); }
    };
    const rule = (x0, y0, x1, y1, w = 2) => { c.fillStyle = 'rgba(43,42,44,0.7)'; c.fillRect(x0, y0, Math.max(w, x1 - x0), Math.max(w, y1 - y0)); };
    const photo = (x, y, w, h) => { const g = c.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, '#a9a69e'); g.addColorStop(0.55, '#8a8882'); g.addColorStop(1, '#4c4b49'); c.fillStyle = g; c.fillRect(x, y, w, h);
      c.fillStyle = '#45444a'; for (let k = 0; k < 9; k++) { const a = h * (0.25 + 0.35 * r()); c.fillRect(x + (k * w) / 9, y + h * 0.78 - a, w / 9 - 3, a); } // a skyline over water
      c.fillStyle = '#2e2d31'; c.fillRect(x + w * 0.3, y + h * 0.72, w * 0.4, h * 0.07); c.fillRect(x + w * 0.42, y + h * 0.6, w * 0.12, h * 0.13);
      c.fillStyle = 'rgba(250,248,238,0.20)'; for (let j = 0; j < h; j += 4) for (let i = (j / 4) % 2 ? 2 : 0; i < w; i += 4) c.fillRect(x + i, y + j, 2, 2); };
    // the right page: name of the paper down the edge, the day's headline, its picture
    down('雨街日報', 1950, 60, 96); rule(1878, 50, 1880, H - 60); down('今夜電車新票價', 1800, 62, 94); down('渡海船票公價八毫', 1700, 70, 50);
    photo(1090, 70, 520, 380); type(1090, 1610, 470, 800); type(1650, 1860, 830, H - 56); rule(1090, 812, 1860, 814); down('大平賣', 1590, 840, 66); type(1090, 1540, 830, H - 56); type(1900, 2000, 520, H - 56);
    // the left page: short news in four bands, and what the shops pay for
    across('大安館茶樓', 80, 100, 78); rule(70, 156, 950, 160, 4); type(70, 950, 176, 440); rule(70, 452, 950, 454); down('米價平', 900, 470, 56); type(70, 850, 470, 720); rule(70, 732, 950, 734);
    photo(90, 760, 300, 230); type(410, 950, 750, 1000); rule(70, 1012, 950, 1014);
    for (const [x, t] of [[70, '金輪鐘錶行'], [510, '海景大酒家']]) { rule(x, 1040, x + 430, 1043, 3); rule(x, 1286, x + 430, 1289, 3); rule(x, 1040, x + 3, 1289, 3); rule(x + 427, 1040, x + 430, 1289, 3); across(t, x + 30, 1110, 68); type(x + 24, x + 406, 1170, 1270); }
    c.fillStyle = 'rgba(70,60,45,0.16)'; c.fillRect(W / 2 - 6, 0, 12, H); tex.needsUpdate = true;
  };
  paint(); if (!signFont.in) signFont.ready?.then(() => signFont.in && paint());
  const m = new Mesher(), w = 0.3, h = 0.2, zAt = (x) => 0.05 * (Math.abs(x) / w) ** 1.3 + 0.006 * Math.sin(Math.abs(x) * 30);
  for (const side of [1, -1]) m.grid(2, 13, (r, k) => { const x = -w + (2 * w * k) / 12; return [x, r ? h : -h, zAt(x) + side * 0.0006]; }, { wrap: false, flip: side < 0, color: () => [1, 1, 0.98] });
  const geometry = m.build(THREE), P = geometry.attributes.position, N = geometry.attributes.normal, uv = new Float32Array(2 * P.count);
  for (let i = 0; i < P.count; i++) { const x = P.getX(i) / (2 * w); uv[2 * i] = 0.5 + (N.getZ(i) > 0 ? x : -x); uv[2 * i + 1] = 0.5 + P.getY(i) / (2 * h); }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return { geometry, map: tex };
}
function paper(THREE) { // open newspaper, 0.6 x 0.4, fold on the y axis, print on both faces
  const m = new Mesher(), W = 0.3, H = 0.2, zAt = (x) => 0.05 * (Math.abs(x) / W) ** 1.3 + 0.006 * Math.sin(Math.abs(x) * 30);
  const sheet = (x0, x1, y0, y1, side, lift, c) => m.grid(2, 5, (r, k) => { const x = x0 + (x1 - x0) * (k / 4); return [x, r ? y1 : y0, zAt(x) + side * lift]; }, { wrap: false, flip: side < 0, color: () => c });
  for (const side of [1, -1]) for (const p of [-1, 1]) {
    const X = (u) => (p > 0 ? 0.004 + u * (W - 0.004) : -W + u * (W - 0.004));
    sheet(X(0), X(1), -H, H, side, 0.0006, [1, 1, 0.98]);
    const ink = [0.32, 0.32, 0.34];
    sheet(X(0.07), X(p > 0 ? 0.62 : 0.93), 0.148, 0.18, side, 0.0014, [0.2, 0.2, 0.22]); // headline
    sheet(X(p > 0 ? 0.45 : 0.07), X(p > 0 ? 0.93 : 0.5), -0.02, 0.085, side, 0.0014, [0.42, 0.42, 0.42]); // picture
    for (let l = 0; l < 13; l++) for (let q = 0; q < 4; q++) {
      const y = 0.128 - l * 0.0235, u0 = 0.07 + q * 0.22;
      if (y < 0.095 && y > -0.03 && (p > 0 ? q > 1 : q < 2)) continue;
      const w = 0.19 * (((l * 7 + q * 5) % 6 === 0) ? 0.55 : 1), a = X(u0), b = X(u0 + w);
      m.quad(...(side > 0 ? [[a, y - 0.006], [b, y - 0.006], [b, y + 0.006], [a, y + 0.006]] : [[b, y - 0.006], [a, y - 0.006], [a, y + 0.006], [b, y + 0.006]]).map(([x, yy]) => [x, yy, zAt(x) + side * 0.0016]), ink);
    }
  }
  return m.build(THREE);
}

// name -> geometry maker. One draw call each, and only when somebody uses it.
const ball = (THREE) => { // radius 1 about the origin: fruit and leaves in a basket
  const m = new Mesher(), R = 7, N = 10;
  m.grid(R, N, (r, k) => { const f = ((r + 1) / (R + 1) - 0.5) * Math.PI, a = (k / N) * Math.PI * 2; return [Math.cos(f) * Math.sin(a), Math.sin(f), Math.cos(f) * Math.cos(a)]; }, { capA: [0, -1, 0], capB: [0, 1, 0] });
  return m.build(THREE);
};
export const PARTS = {
  head, hairShort, hairBun, hairBob, cap, straw, torso, singlet, pelvis, hem, skirt, skirtSit, panel, thigh, shin, calf, shoe, farm, sleeve,
  handL: (T) => hand(T, false, false), handR: (T) => hand(T, false, true), gripL: (T) => hand(T, true, false), gripR: (T) => hand(T, true, true),
  box, cyl, bowl, canopy, paper, ball,
};
