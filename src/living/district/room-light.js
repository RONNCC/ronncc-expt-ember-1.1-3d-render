// Lamplight in a room, on foot only (walking.js): how the baked light of the kits is graded, so a room has a bright middle and dark edges.
//   lampTone(e, open, o) changes e = [r, g, b, ...] in place: light thins out faster than it did, never burns out, is amber where it falls
//   and brown-teal where it does not reach; open: 0..1 of the room a point sees. cornerShade(open): what is left in corners and under things.
const step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export function lampTone(e, open = 1, { full = 0.34, low = 0.45, lid = 0.62, gain = 1, fall = 0.6 } = {}) {
  const l = 0.3 * e[0] + 0.6 * e[1] + 0.1 * e[2]; if (l < 1e-6) return e;
  let k = Math.max(low, Math.min(1, (l / full) ** fall)) * gain; if (l * k > lid) k = (lid + (l * k - lid) * 0.45) / l;
  const s = step(0.04, 0.4, l * k), r = e[0] * k, g = e[1] * k, b = e[2] * k;
  const h = g / (r + 1e-6), w = step(0.22, 0.36, h) * (1 - step(0.68, 0.88, h)); // only lamplight: a red shrine lamp stays red, a tube cool
  e[0] = r * (0.80 + 0.18 * s); e[1] = g + (r * 0.57 - g) * 0.65 * w; e[2] = b + (Math.max(b, r * (0.38 - 0.05 * s)) - b) * 0.65 * w;
  const q = 0.012 * open * (1 - s); e[1] += q * 0.8; e[2] += q; return e;
}
export const cornerShade = (open) => 0.16 + 0.84 * Math.min(1, open * 1.12) ** 1.7;

// The inside of a box in wall coordinates (u, y, d): a point on one of its faces is darker the nearer the next face is. n: normal along u, y, d.
export function boxShade(u0, u1, y0, y1, d1) {
  return (u, y, d, a, m, e) => {
    let k = 1; const near = (x, deep, w) => { k *= 1 - deep * Math.exp(-Math.max(0, x) / w); };
    if (Math.abs(a) < 0.5) { near(u - u0, 0.5, 0.2); near(u1 - u, 0.5, 0.2); } if (Math.abs(m) < 0.5) { near(y - y0, 0.55, 0.22); near(y1 - y, 0.45, 0.26); } if (Math.abs(e) < 0.5) near(d - d1, 0.5, 0.24);
    return k;
  };
}
// Old dirt on tiles and plaster in broad soft patches, 0.6..1; x, z along the face in metres.
export const patchy = (x, z) => 1 - 0.38 * step(0.1, 1.5, Math.sin(x * 1.9 + 1.3 * Math.sin(z * 1.1)) + Math.sin(z * 2.7 + 1.7 * Math.sin(x * 0.8 + 2)) * 0.8);
