// Walking only: washing on a pole, for the alley, the balconies and the boats. garment(kind, seed, fine) gives the sheets it is sewn
// from, each { nu, nv, at(u, v) -> [along the pole, down, out], shade(u, v) }: bodies and legs are tubes with a front and a back,
// cloth is thrown in folds that grow toward the hem, valleys are darker, wet hems darker still. pegs: where they sit on the pole.
const rng = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const TAU = 2 * Math.PI, { sin, cos, abs, min, max } = Math;
export function garment(kind, seed, fine = 1) {
  const r = rng(Math.floor(seed * 65536) + 11), ph = r() * TAU, lean = (r() - 0.5) * 0.1, parts = [], N = (n) => max(3, Math.round(n * fine));
  const hem = (v) => (v > 0.94 ? 0.72 : 1) * (1 - 0.22 * v * v);
  const add = (nu, nv, at, shade) => parts.push({ nu: N(nu), nv: max(2, Math.round(nv * fine)), at, shade });
  if (kind === 'shirt') { // the pole runs through both sleeves
    const W = 0.21 + 0.03 * r(), H = 0.6 + 0.12 * r(), n = 4 + Math.floor(r() * 2);
    const wave = (t, v) => 0.7 * sin(t * n + ph + 1.2 * sin(v * 2.4 + ph)) + 0.3 * sin(t * (n + 4) - v * 5 + ph);
    add(18, 4, (u, v) => { const t = u * TAU; return [cos(t) * W * (1 + 0.1 * v) + lean * v + 0.012 * v * wave(t, v), 0.005 + v * H + 0.05 * v * sin(t * 2 + ph) * 0.6 + 0.02 * (1 - v) * sin(t) ** 2, sin(t) * (0.045 + 0.05 * v) + 0.042 * (0.25 + v) * wave(t, v)]; },
      (u, v) => (0.4 + 0.6 * (0.5 + 0.5 * wave(u * TAU, v) * (sin(u * TAU) < 0 ? -1 : 1))) * hem(v) * (abs(u - 0.25) < 0.02 ? 0.8 : 1));
    for (const s of [-1, 1]) { const d = 0.03 + 0.05 * r(), l = 0.26 + 0.06 * r(); add(6, 2, (u, v) => { const t = u * TAU * s; return [s * (W * 0.88 + v * l), 0.075 - cos(t) * 0.085 + d * v * (1 - cos(t)) * 0.8 + 0.012 * sin(v * 7 + ph), sin(t) * (0.05 - 0.01 * v) + 0.014 * sin(v * 8 + t * 2 + ph)]; }, (u, v) => (0.72 + 0.28 * cos(u * TAU) ** 2) * (v > 0.92 ? 0.75 : 1)); }
    add(4, 2, (u, v) => { const t = (u - 0.5) * 2.4; return [sin(t) * 0.085, -0.035 + 0.045 * v + 0.02 * cos(t), cos(t) * 0.055 + 0.02 * v]; }, () => 1.08); // collar
    return { parts, pegs: [] };
  }
  if (kind === 'trousers') {
    const H = 0.86 + 0.14 * r(), rise = 0.27, W = 0.19;
    for (const s of [-1, 1]) { const q = ph + s; add(8, 5, (u, v) => { const t = u * TAU * 1, y = v * H, k = min(1, y / rise), f = sin(t * 3 + q + v * 5); return [s * (0.095 + 0.012 * k + 0.02 * v) + cos(t) * (0.098 - 0.02 * v) + lean * v, 0.02 + y + 0.015 * sin(t + q) * v + 0.012 * cos(u * TAU * 2) * (1 - k), sin(t) * (0.026 + 0.022 * k) + 0.022 * (0.2 + v) * f]; }, (u, v) => (v < 0.07 ? 0.7 : 1) * (0.45 + 0.55 * (0.5 + 0.5 * sin(u * TAU * 3 + q + v * 5))) * hem(v) * (abs(cos(u * TAU)) < 0.1 ? 1.12 : 1)); }
    return { parts, pegs: [-W * 0.85, 0, W * 0.85] };
  }
  const big = kind === 'sheet', w = big ? 1.05 + 0.15 * r() : 0.4 + 0.08 * r(), H = big ? 1.0 + 0.2 * r() : 0.68 + 0.1 * r(), k = big ? 17 : 15, stripes = r() < 0.5; // a sheet is thrown over the pole, a towel pegged
  const f = (u, v) => sin(u * w * k + ph + 0.9 * sin(v * 2.1 + ph)), g = (u, v) => sin(u * w * k * 0.43 + 2 * ph + v);
  const front = (u, v) => [(u - 0.5) * w * (1 - 0.05 * v * v) + lean * v, (big ? -0.012 : 0.0 + 0.03 * sin(u * TAU * 1) ** 2) + v * H + 0.03 * v * sin(u * 7 + ph), 0.022 + (0.004 + 0.045 * min(1, v * 1.6)) * f(u, v) + 0.03 * v * g(u, v)];
  const tone = (u, v) => (0.45 + 0.55 * (0.5 + 0.35 * f(u, v) + 0.15 * g(u, v))) * hem(v) * (stripes && (v > 0.72 && v < 0.78 || v > 0.82 && v < 0.88) ? 0.5 : 1) * (big && abs(v - 0.5) < 0.012 ? 0.85 : 1);
  add(big ? 18 : 9, 4, front, tone);
  if (big) add(9, 3, (u, v) => { const p = front(u, v * 0.62); return [p[0] + 0.03, v < 0.02 ? p[1] - 0.004 : p[1], -0.03 - 0.03 * v - (p[2] - 0.022) * 0.7]; }, (u, v) => 0.8 * tone(u, v * 0.62));
  return { parts, pegs: big ? [-w * 0.42, w * 0.42] : [-w * 0.46, w * 0.46] };
}
