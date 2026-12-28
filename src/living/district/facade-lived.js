// What stands and hangs behind the panes of a closed-in balcony, on foot only: the lit door or window of the flat it belongs to, washing
// that will not dry outside, pots, a bird cage, boxes. Flat pieces between the glass and the room picture of facades.js, a few dozen triangles each.
export function balconyLife({ W, M, jit, pick, between, r, detail, CLOTHS, COOL }) {
  const { quad } = W, q = (a, b, c, e, d, cols) => quad(M.room, [a, c, d], [b, c, d], [b, e, d], [a, e, d], null, { cols }), g = (c, ...k) => k.map((v) => c.map((x) => x * v)), flat = (c) => [c, c, c, c];
  // The flat behind: its wall, and one opening with a lamp somewhere beyond. Muted amber or teal, brightest under its lintel.
  function inner(L, R, B, T, z) {
    const w = R - L, h = T - B, glow = r() < 0.62 ? pick([[1, 0.56, 0.22], [1, 0.48, 0.16], [0.95, 0.64, 0.32]]) : pick(COOL), k = between(0.13, 0.26), a = L + w * between(0.08, 0.5), b = Math.min(R - 0.05, a + between(0.55, 0.95)), top = T - h * between(0.06, 0.2), m = (a + b) / 2;
    q(L, R, B, T, z, g(glow, 0.1 * k, 0.1 * k, 0.34 * k, 0.34 * k)); q(L, R, T - 0.07, T, z + 0.001, g(glow, 0.5 * k, 0.5 * k, 0.24 * k, 0.24 * k));
    q(a, m, B, top, z + 0.002, g(glow, 0.36 * k, 0.5 * k, 1.35 * k, 0.8 * k)); q(m, b, B, top, z + 0.002, g(glow, 0.5 * k, 0.34 * k, 0.75 * k, 1.35 * k)); const dk = [0.012, 0.01, 0.008];
    for (const x of [a, m, b]) q(x - 0.02, x + 0.02, B, top, z + 0.003, flat(dk)); q(a, b, top, top + 0.04, z + 0.003, flat(dk));
    const c = jit(pick(CLOTHS), 0.2).map((v, i) => (v * 0.8 + 0.1) * glow[i] * k), s = r() < 0.5 ? [a, a + (b - a) * between(0.25, 0.6)] : [b - (b - a) * between(0.25, 0.6), b], n = 4; // a curtain over part of it
    for (let i = 0; i < n; i++) { const x0 = s[0] + (s[1] - s[0]) * i / n, x1 = s[0] + (s[1] - s[0]) * (i + 1) / n; q(x0, x1, B, top - 0.02, z + 0.0035, g(c, 0.5, 0.9, 1.6, 0.9)); }
    return k * 2.6;
  }
  function washing(L, R, T, h, z, k) { // a line under the ceiling
    q(L, R, T - 0.1, T - 0.088, z, flat([0.07, 0.06, 0.04])); let x = L + between(0.05, 0.35);
    while (x < R - 0.35) { const c = jit(pick(CLOTHS), 0.25).map((v) => v * k), a = between(0.22, 0.46), l = Math.min(h - 0.1, between(0.35, 0.72)), e = Math.min(R - 0.03, x + a), m = x + a * between(0.3, 0.7), y1 = T - 0.1, y0 = y1 - l, d = z + 0.002;
      q(x, m, y0, y1, d, g(c, 0.55, 0.95, 1, 0.8)); q(m, e, y0 + between(-0.02, 0.03), y1, d, g(c, 0.95, 0.5, 0.75, 1)); if (r() < 0.45 && x - 0.12 > L && e + 0.12 < R) { q(x - 0.11, x, y1 - 0.24, y1 - 0.02, d, g(c, 0.5, 0.7, 0.9, 0.7)); q(e, e + 0.11, y1 - 0.24, y1 - 0.02, d, g(c, 0.7, 0.5, 0.7, 0.9)); } // sleeves
      x = e + between(0.1, 0.3); }
  }
  function pots(L, R, B, h, z, k) {
    for (let x = L + between(0.1, 0.4); x < R - 0.2; x += between(0.26, 0.6)) { const p = jit(pick(['#9a5236', '#7a4630', '#3a5a5c', '#c4bfa8']), 0.2).map((v) => v * k * 0.8), a = between(0.06, 0.1), t = B + a * 1.7; q(x - a, x + a, B, t, z, g(p, 0.6, 0.4, 0.8, 1));
      const c = jit(pick(['#3f6a34', '#58783c', '#2e5a3c', '#6a7a36']), 0.2).map((v) => v * k), n = detail() > 1 ? 9 : 5, s = Math.min(h * 0.62, between(0.22, 0.5)); // leaves fan out
      for (let i = 0; i < n; i++) { const e = (i + 0.5) / n * 2 - 1 + (r() - 0.5) * 0.3, l = s * between(0.6, 1.1), tx = x + e * l * 0.8, ty = t + l * (1 - 0.55 * Math.abs(e)), mx = x + e * l * 0.35, my = t + l * 0.5, o = 0.022 + 0.02 * s; quad(M.room, [x, t, z + 0.001], [mx + o, my - o * e, z + 0.001], [tx, ty, z + 0.001], [mx - o, my + o * e, z + 0.001], null, { cols: g(c, 0.45, 0.8, 1.25, 0.9) }); } }
  }
  function cage(x, T, z, k) { // bamboo, a cloth half over it, somebody inside
    const c = [0.42 * k, 0.26 * k, 0.1 * k], R0 = 0.17, y0 = T - 0.62, y1 = y0 + 0.24, bar = (a, b, y, e) => q(a, b, y, e, z, flat(c)), n = detail() > 1 ? 9 : 5;
    for (let i = 0; i < n; i++) { const e = (i / (n - 1)) * 2 - 1, u = x + e * R0; bar(u - 0.005, u + 0.005, y0, y1 + Math.sqrt(Math.max(0, 1 - e * e)) * 0.16); }
    for (const y of [y0, y0 + 0.12, y1]) bar(x - R0, x + R0, y - 0.007, y + 0.007); bar(x - 0.006, x + 0.006, y1 + 0.15, T - 0.02); bar(x - R0 - 0.01, x + R0 + 0.01, y0 - 0.035, y0); q(x - 0.05, x + 0.035, y0 + 0.075, y0 + 0.14, z - 0.001, flat([0.3 * k, 0.24 * k, 0.05 * k])); q(x + 0.02, x + 0.06, y0 + 0.115, y0 + 0.16, z - 0.001, flat([0.3 * k, 0.2 * k, 0.04 * k]));
  }
  function boxes(L, R, B, h, z, k) { let x = L + between(0.05, 0.5) * (R - L); for (let i = 0; i < 2; i++) { const a = between(0.3, 0.55), t = h * between(0.2, 0.5), c = jit(pick(['#8a6a42', '#6e7a6c', '#9a8a68', '#5a6a78']), 0.2).map((v) => v * k * 0.7), e = Math.min(R, x + a); if (e - x < 0.1) return; q(x, e, B, B + t, z, g(c, 0.5, 0.5, 1, 1)); q(x, e, B + t * 0.55, B + t * 0.6, z + 0.001, flat(c.map((v) => v * 0.4))); x = e + 0.02; } }
  // z: just in front of the room picture; lit: how much light falls on the things (0: only what the street gives)
  return { inner, things(L, R, B, T, z, lit) {
    const k = 0.17 + Math.min(0.4, lit), h = T - B, v = r(); L += 0.05; R -= 0.05;
    if (r() < 0.3) boxes(L, R, B, h, z, k); if (v < 0.42) washing(L, R, T, h, z + 0.004, k); else if (v < 0.6) cage(L + (R - L) * between(0.2, 0.8), T, z + 0.004, k * 1.3); if (r() < 0.55) pots(L, R, B, h, z + 0.01, k * 1.15);
  } };
}
