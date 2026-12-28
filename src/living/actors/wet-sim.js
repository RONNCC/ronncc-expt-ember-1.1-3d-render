// The wet road as a simulated material. ground() lays stones in binder as a height field in metres; flood() rains on it and
// lets the water run (shallow flow through virtual pipes, thin films held back by their own viscosity), then lets surface
// tension draw the film up the stones that stand out (linear Young-Laplace, stones as obstacles); waves() keeps drops falling
// on it for one seamless loop. wet-ground.js lights the result by its slopes. sandbox/living/wet_sim.py is the same: keep equal.

export const SIM = {
  tile: 1.28, px: 512, cells: 128, radius: [0.0032, 0.0078], dome: 0.36, bed: 0.0011, worn: 0.0028, // m, texels, stones a side, m; height of a dome against its radius; m
  sway: [[3, 0.0040], [7, 0.0026], [16, 0.0016], [34, 0.0026], [70, 0.0017]], wear: [[6, 1], [15, 0.9], [33, 0.8], [70, 0.6]], // lattice cells per tile, m or weight
  fill: 0.4,                                                    // share of the relief that paint takes away
  rain: 0.0004, steps: 160, dt: 0.01, nu: 1e-6,                // m of water, s, m2/s
  cap: 0.0027, skin: 0.00008, relax: 40,                        // m: capillary length, film that clings to a stone
  fine: [0.0035, 0.0006, 0.0009],                                // slope variance finer than a texel: of a thin film, of deep water, m between them
  loop: 2, fps: 30, sub: 4, wavePx: 256, drops: 260, speed: 0.23, damp: 5, hit: 0.0014, // s; m/s: the slowest waves on water; 1/s; m: deepest crater
};
// hashCell of rain-splash.js, 0..1; written out, because that file needs this one to be there first
const mix = (h) => { h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); return (h ^ (h >>> 15)) >>> 0; };
const unit = (i, j, k, c) => mix(Math.imul(i, 0x9e3779b1) ^ Math.imul(j, 0x85ebca77) ^ Math.imul(k + 1, 0xc2b2ae3d) ^ Math.imul(c, 0x27d4eb2f)) / 4294967296;

// Smooth lattice noise, n cells to the tile, -0.5..0.5, added to out with weight w.
function noise(out, n, px, layer, w) {
  const g = new Float64Array(n * n), K = new Uint16Array(px), F = new Float64Array(px);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) g[j * n + i] = unit(i, j, layer, 0) - 0.5;
  for (let i = 0; i < px; i++) { const u = ((i + 0.5) / px) * n, f = u - (K[i] = Math.floor(u)); F[i] = f * f * (3 - 2 * f); }
  for (let y = 0; y < px; y++) {
    const j = K[y] * n, J = ((K[y] + 1) % n) * n, b = F[y];
    for (let x = 0; x < px; x++) {
      const i = K[x], I = (i + 1) % n, a = F[x], p = g[j + i] + (g[j + I] - g[j + i]) * a, q = g[J + i] + (g[J + I] - g[J + i]) * a;
      out[y * px + x] += w * (p + (q - p) * b);
    }
  }
  return out;
}

export function ground(paint = 0) {
  const n = SIM.px, c = SIM.cells, s = SIM.tile / c, N = n * n, [r0, r1] = SIM.radius, h = new Float32Array(N);
  const lie = new Float64Array(N), wear = new Float64Array(N), sand = noise(new Float64Array(N), 160, n, 82, 1), S = new Float64Array(c * c * 7);
  SIM.sway.forEach(([k, w], o) => noise(lie, k, n, 70 + o, w)); SIM.wear.forEach(([k, w], o) => noise(wear, k, n, 90 + o, w));
  for (let j = 0; j < c; j++) for (let i = 0; i < c; i++) { // of every stone: place, cos, sin, half axes, height it lies at
    const u = (k) => unit(i, j, 81, k), r = r0 + (r1 - r0) * u(2), a = 2 * Math.PI * u(3);
    S.set([u(0), u(1), Math.cos(a), Math.sin(a), r, r * (0.6 + 0.4 * u(5)), SIM.bed * (u(4) - 0.5) * 2], (j * c + i) * 7);
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const px = ((x + 0.5) / n) * c, pz = ((y + 0.5) / n) * c, ki = Math.floor(px), kj = Math.floor(pz), o = y * n + x;
    let top = 0; // binder
    for (let dj = -1; dj < 2; dj++) for (let di = -1; di < 2; di++) {
      const q = (((kj + dj + c) % c) * c + ((ki + di + c) % c)) * 7, X = (px - ki - di - S[q]) * s, Z = (pz - kj - dj - S[q + 1]) * s;
      const a = (X * S[q + 2] + Z * S[q + 3]) / S[q + 4], b = (Z * S[q + 2] - X * S[q + 3]) / S[q + 5], v = SIM.dome * S[q + 4] * (1 - a * a - b * b) + S[q + 6];
      if (v > top) top = v;
    }
    const w = Math.min(1, Math.max(0, 0.5 + 1.5 * wear[o])), v = Math.max(top, 0.0004 * (sand[o] + 0.5)) * (0.35 + 0.65 * w) - SIM.worn * w * 0.5; // 1: the binder is gone and the stones stand free
    h[o] = lie[o] + (paint ? v * (1 - SIM.fill) + 0.0015 : v);
  }
  return h;
}

// -> surface of the water, m
export function flood(h, n = SIM.px, dx = SIM.tile / n) {
  const N = n * n, dt = SIM.dt, nu3 = 3 * SIM.nu * dt + 1e-14, k = (9.81 * dt) / dx, v = dt / dx, wet = SIM.steps >> 1;
  const d = new Float32Array(N), qx = new Float32Array(N), qz = new Float32Array(N), keep = new Float32Array(N), H = new Float32Array(N);
  const R = new Int32Array(n), L = new Int32Array(n), hx = new Float32Array(N), hz = new Float32Array(N); // the texel to the right, to the left; sills between texels
  for (let x = 0; x < n; x++) { R[x] = x === n - 1 ? 1 - n : 1; L[x] = x ? -1 : n - 1; }
  for (let o = 0; o < N; o++) { hx[o] = Math.max(h[o], h[o + R[o % n]]); hz[o] = Math.max(h[o], h[(o + n) % N]); }
  for (let t = 0; t < SIM.steps; t++) {
    const rain = t < wet ? SIM.rain / wet : 0;
    for (let i = 0; i < N; i++) { d[i] += rain; H[i] = d[i] + h[i]; }
    for (let y = 0, o = 0; y < n; y++) {
      const D = y === n - 1 ? n - N : n;
      for (let x = 0; x < n; x++, o++) {
        const A = H[o], B = H[o + R[x]], C = H[o + D], f = (A > B ? A : B) - hx[o], g = (A > C ? A : C) - hz[o];
        qx[o] = f > 0 ? (qx[o] + k * f * (A - B)) * (f * f / (f * f + nu3)) : 0;
        qz[o] = g > 0 ? (qz[o] + k * g * (A - C)) * (g * g / (g * g + nu3)) : 0;
      }
    }
    for (let y = 0, o = 0; y < n; y++) {
      const U = y ? -n : N - n;
      for (let x = 0; x < n; x++, o++) { // no more leaves a texel than it holds
        const a = qx[o], b = qz[o], c = qx[o + L[x]], e = qz[o + U], out = ((a > 0 ? a : 0) + (b > 0 ? b : 0) - (c < 0 ? c : 0) - (e < 0 ? e : 0)) * v + 1e-12;
        keep[o] = out > d[o] ? d[o] / out : 1;
      }
    }
    for (let y = 0, o = 0; y < n; y++) { const D = y === n - 1 ? n - N : n; for (let x = 0; x < n; x++, o++) { qx[o] *= keep[qx[o] > 0 ? o : o + R[x]]; qz[o] *= keep[qz[o] > 0 ? o : o + D]; } }
    for (let y = 0, o = 0; y < n; y++) { const U = y ? -n : N - n; for (let x = 0; x < n; x++, o++) { const w = d[o] - (qx[o] - qx[o + L[x]] + qz[o] - qz[o + U]) * v; d[o] = w > 0 ? w : 0; } }
  }
  const a = (SIM.cap / dx) ** 2, w = 1 / (1 + 4 * a);
  let e = new Float32Array(N), f = new Float32Array(N);
  for (let i = 0; i < N; i++) { H[i] = h[i] + d[i]; e[i] = Math.max(H[i], h[i] + SIM.skin); }
  for (let r = 0; r < SIM.relax; r++) {
    for (let y = 0, o = 0; y < n; y++) {
      const U = y ? -n : N - n, D = y === n - 1 ? n - N : n;
      for (let x = 0; x < n; x++, o++) f[o] = Math.max(h[o] + SIM.skin, (H[o] + a * (e[o + U] + e[o + D] + e[x ? o - 1 : o + n - 1] + e[x === n - 1 ? o + 1 - n : o + 1])) * w);
    }
    [e, f] = [f, e];
  }
  return e;
}

// LEAN: per texel slope x, slope z (the tilt of the normal, n.xz / n.y), mean square of all slopes down to the roughness of the film; 1.
export function moments(e, h, n = SIM.px, dx = SIM.tile / n) {
  const m = new Float32Array(n * n * 4), [thin, deep, reach] = SIM.fine;
  for (let y = 0, o = 0; y < n; y++) {
    const u = ((y + n - 1) % n) * n, d = ((y + 1) % n) * n;
    for (let x = 0; x < n; x++, o++) {
      const sx = (e[y * n + (x + n - 1) % n] - e[y * n + (x + 1) % n]) / (2 * dx), sz = (e[u + x] - e[d + x]) / (2 * dx), depth = e[o] - h[o];
      m[o * 4] = sx; m[o * 4 + 1] = sz; m[o * 4 + 2] = sx * sx + sz * sz + deep + (thin - deep) * Math.exp(-depth / reach); m[o * 4 + 3] = 1;
    }
  }
  return m;
}
export function half(m, n, c = 4) { // the mean of 2 x 2 texels
  const k = n >> 1, r = new Float32Array(k * k * c);
  for (let y = 0; y < k; y++) for (let x = 0; x < k; x++) for (let i = 0; i < c; i++) {
    const a = (2 * y * n + 2 * x) * c + i; r[(y * k + x) * c + i] = (m[a] + m[a + c] + m[a + n * c] + m[a + n * c + c]) / 4;
  }
  return r;
}

// Slopes of the waves of falling drops, a loop of frames of x, z a texel. depth: m, n x n
export function waves(depth, n = SIM.px, dx = SIM.tile / n) {
  for (; n > SIM.wavePx; n >>= 1, dx *= 2) depth = half(depth, n, 1);
  const N = n * n, F = SIM.loop * SIM.fps, sub = SIM.sub, dt = 1 / (SIM.fps * sub), steps = F * sub, rub = SIM.damp * dt;
  const pool = depth.map((v) => Math.min(1, v / 0.0012)), c2 = pool.map((v) => SIM.speed ** 2 * Math.min(1, 0.25 + 0.75 * v) * (dt / dx) ** 2), hits = Array.from({ length: steps }, () => []);
  for (let k = 0; k < SIM.drops; k++) hits[Math.floor(unit(k, 0, 83, 2) * steps)].push([Math.floor(unit(k, 0, 83, 0) * n), Math.floor(unit(k, 0, 83, 1) * n), SIM.hit * (0.3 + 0.7 * unit(k, 0, 83, 3) ** 2)]);
  let a = new Float32Array(N), b = new Float32Array(N), c = new Float32Array(N);
  const out = [];
  for (let t = 0; t < 2 * steps; t++) { // the first round leaves the waves that the loop starts with
    for (let y = 0, o = 0; y < n; y++) {
      const U = y ? -n : N - n, D = y === n - 1 ? n - N : n;
      for (let x = 0; x < n; x++, o++) c[o] = ((2 - rub) * a[o] - (1 - rub) * b[o] + c2[o] * (a[o + U] + a[o + D] + a[x ? o - 1 : o + n - 1] + a[x === n - 1 ? o + 1 - n : o + 1] - 4 * a[o])) * (0.8 + 0.2 * pool[o]);
    }
    [a, b, c] = [c, a, b];
    for (const [x, z, A] of hits[t % steps]) for (let j = -3; j < 4; j++) for (let i = -3; i < 4; i++) { const u = (i * i + j * j) / 2.5; a[((z + j + n) % n) * n + (x + i + n) % n] -= (1 - u) * Math.exp(-u) * A * pool[z * n + x]; } // a crater and the wall round it
    if (t >= steps && t % sub === 0) {
      const s = new Float32Array(N * 2);
      for (let y = 0, o = 0; y < n; y++) {
        const U = y ? -n : N - n, D = y === n - 1 ? n - N : n;
        for (let x = 0; x < n; x++, o++) { s[o * 2] = (a[x ? o - 1 : o + n - 1] - a[x === n - 1 ? o + 1 - n : o + 1]) / (2 * dx); s[o * 2 + 1] = (a[o + U] - a[o + D]) / (2 * dx); }
      }
      out.push(s);
    }
  }
  return out;
}

export function tile(paint = 0) {
  const h = ground(paint), e = flood(h);
  return { m: moments(e, h), depth: e.map((v, i) => v - h[i]) };
}
