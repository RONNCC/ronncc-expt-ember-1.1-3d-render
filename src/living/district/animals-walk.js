// The street's dogs and cats as a walker meets them: one skin drawn over rings along the back, neck, muzzle, legs and tail, with fur
// that is darker on the back, pale below, brushed in streaks, and rough at the edge. +x is forwards, y 0 the ground. Only the
// walking page builds them (place-shops.js, place-tramstreet-stop.js, place-lanes-props.js). No Math.random.
const hash = (a, b, c) => { let h = (a * 374761393 + b * 668265263 + c * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const PI = Math.PI, unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((q) => q / l); }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

function skin(THREE, coat) {
  const p = [], col = [], idx = []; let parts = 0;
  // rings: [x, y, z, half width, half height]; a curve is laid through them, so a few are enough
  const tube = (R, paint, { seg = 12, step = 3, rough = 0.05 } = {}) => {
    const n = (R.length - 1) * step, at = (t) => { const k = Math.min(R.length - 2, Math.floor(t)), f = t - k, a = R[Math.max(0, k - 1)], b = R[k], c = R[k + 1], d = R[Math.min(R.length - 1, k + 2)]; return b.map((v, i) => 0.5 * (2 * v + (c[i] - a[i]) * f + (2 * a[i] - 5 * v + 4 * c[i] - d[i]) * f * f + (3 * v - a[i] - 3 * c[i] + d[i]) * f * f * f)); };
    const base = p.length / 3, id = ++parts;
    for (let j = 0; j <= n; j++) {
      const q = at(j / step), a = at(Math.max(0, (j - 0.5) / step)), b = at(Math.min(R.length - 1, (j + 0.5) / step)), t = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
      const s = unit([-t[0] * t[2], -t[1] * t[2], 1 - t[2] * t[2] + 1e-4]), up = cross(s, t), sg = up[1] < 0 && Math.abs(t[1]) < 0.9 ? -1 : 1;
      for (let i = 0; i <= seg; i++) {
        const w = i / seg * 2 * PI, c = Math.cos(w), h = Math.sin(w), k = 1 + rough * (hash(i % seg, j, id) - 0.5) * 2, W = Math.max(0.0005, q[3]) * k, H = Math.max(0.0005, q[4]) * k;
        const P = [0, 1, 2].map((e) => q[e] + s[e] * c * W + up[e] * sg * h * H); p.push(...P); col.push(...paint(h, j / n, 0.74 + 0.34 * hash(i % seg, j >> 1, id + 40) + 0.16 * hash(i % seg, 7, id), P));
      }
    }
    for (let j = 0; j < n; j++) for (let i = 0; i < seg; i++) { const a = base + j * (seg + 1) + i, b = a + seg + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  };
  const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k), sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const { back, side, belly, mask } = coat, fur = (h, u, k, P) => { let c = h > 0 ? mix(side, back, sm(0.1, 0.75, h + 0.25 * (k - 1))) : mix(side, belly, sm(0.1, 0.8, -h)); if (coat.tabby) c = mix(c, back, 0.75 * sm(0.2, 0.7, Math.sin((P[0] * 1.3 + P[1]) * coat.tabby + 2 * h))); return c.map((v) => v * k); };
  const plain = (c) => (h, u, k) => c.map((v) => v * (0.75 + 0.25 * h) * (0.6 + 0.4 * k)), dotAt = (x, y, z, r, c) => tube([[x - r, y, z, 0, 0], [x - r * 0.6, y, z, r * 0.8, r * 0.8], [x + r * 0.2, y, z, r, r], [x + r, y, z, 0, 0]], () => c, { seg: 7, step: 2, rough: 0 });
  const done = () => { // one normal per point; the seam's two rows share theirs
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(p.length / 3 * 2), 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
  };
  return { tube, fur, plain, dotAt, mask, mix, sm, done };
}
const lin = (THREE, h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
const coatOf = (THREE, o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, k === 'tabby' ? v : lin(THREE, v)]));

const DOGS = { tan: { back: 0x7a5230, side: 0xb58a56, belly: 0xe2cda4, mask: 0x3a2618 }, black: { back: 0x3a332e, side: 0x5c4c40, belly: 0xb08a5c, mask: 0x8a6440 } };
// a street dog lying with its forelegs out: head up and watching, or down on its paws
export function lyingDog(THREE, { coat = 'tan', asleep = false, collar = 0xa82a1c } = {}) {
  const c = coatOf(THREE, DOGS[coat]), S = skin(THREE, c), { tube, fur, plain, dotAt, mix, sm } = S, hx = asleep ? 0.06 : 0, hy = asleep ? -0.235 : 0;
  tube([[-0.40, 0.12, 0, 0, 0], [-0.375, 0.125, 0, 0.09, 0.09], [-0.24, 0.135, 0, 0.145, 0.13], [-0.05, 0.13, 0, 0.13, 0.12], [0.12, 0.15, 0, 0.125, 0.14], [0.22, 0.21 + hy * 0.3, 0, 0.09, 0.11], [0.28 + hx, 0.31 + hy * 0.75, 0, 0.066, 0.075], [0.32 + hx, 0.385 + hy, 0, 0.06, 0.06]], fur);
  tube([[0.255 + hx, 0.40 + hy, 0, 0.012, 0.012], [0.285 + hx, 0.405 + hy, 0, 0.068, 0.062], [0.345 + hx, 0.402 + hy, 0, 0.074, 0.062], [0.40 + hx, 0.378 + hy, 0, 0.045, 0.043], [0.46 + hx, 0.362 + hy, 0, 0.032, 0.032], [0.492 + hx, 0.36 + hy, 0, 0.02, 0.022], [0.5 + hx, 0.36 + hy, 0, 0, 0]], (h, u, k, P) => mix(fur(h, u, k, P), c.mask.map((v) => v * k), 0.8 * sm(0.5, 0.85, u) * (h > -0.5 ? 1 : 0.4)));
  dotAt(0.497 + hx, 0.372 + hy, 0, 0.0135, [0.008, 0.007, 0.007]);
  for (const e of [-1, 1]) {
    dotAt(0.388 + hx, 0.41 + hy, e * 0.044, asleep ? 0.006 : 0.0105, [0.012, 0.007, 0.004]); if (!asleep) dotAt(0.3965 + hx, 0.4145 + hy, e * 0.0455, 0.003, [0.8, 0.7, 0.55]);
    tube([[0.29 + hx, 0.45 + hy, e * 0.05, 0.026, 0.012], [0.3 + hx, 0.485 + hy, e * 0.066, 0.024, 0.01], [0.335 + hx, 0.48 + hy, e * 0.082, 0.016, 0.008], [0.355 + hx, 0.45 + hy, e * 0.088, 0.001, 0.001]], (h, u, k) => c.back.map((v) => v * k * 0.85), { seg: 8, step: 3 }); // half-dropped ears
    tube([[0.05, 0.13, e * 0.085, 0.001, 0.001], [0.09, 0.10, e * 0.1, 0.03, 0.05], [0.14, 0.055, e * 0.105, 0.032, 0.036], [0.28, 0.034, e * 0.09, 0.026, 0.027], [0.41, 0.028, e * 0.085, 0.024, 0.024], [0.455, 0.026, e * 0.085, 0.03, 0.022], [0.485, 0.02, e * 0.085, 0.004, 0.004]], (h, u, k) => mix(c.side, c.belly, sm(0.55, 0.9, u)).map((v) => v * k), { seg: 9, step: 2 });
    tube([[-0.375, 0.09, e * 0.08, 0.001, 0.001], [-0.35, 0.09, e * 0.095, 0.024, 0.045], [-0.27, 0.115, e * 0.135, 0.052, 0.092], [-0.17, 0.1, e * 0.15, 0.045, 0.078], [-0.09, 0.05, e * 0.16, 0.022, 0.03], [-0.06, 0.03, e * 0.165, 0.004, 0.004]], fur, { seg: 9, step: 2 });
    tube([[-0.24, 0.026, e * 0.17, 0.02, 0.02], [-0.1, 0.022, e * 0.18, 0.02, 0.02], [-0.02, 0.022, e * 0.182, 0.026, 0.021], [0.015, 0.018, e * 0.182, 0.003, 0.003]], (h, u, k) => mix(c.side, c.belly, u).map((v) => v * k), { seg: 9, step: 2 });
  }
  tube([[-0.38, 0.11, 0, 0.028, 0.028], [-0.46, 0.05, 0.05, 0.026, 0.026], [-0.46, 0.032, 0.17, 0.03, 0.028], [-0.38, 0.03, 0.27, 0.022, 0.02], [-0.32, 0.028, 0.3, 0.002, 0.002]], (h, u, k) => mix(c.back, c.belly, sm(0.6, 1, u)).map((v) => v * k), { seg: 9, step: 3, rough: 0.12 });
  const r = lin(THREE, collar); tube([[0.255 + hx * 0.8, 0.272 + hy * 0.6, 0, 0.078, 0.092], [0.268 + hx * 0.85, 0.29 + hy * 0.65, 0, 0.079, 0.09]], plain(r), { step: 1, rough: 0, seg: 18 }); dotAt(0.345 + hx, 0.235 + hy * 0.72, 0, 0.013, [0.5, 0.36, 0.1]);
  return S.done();
}

const CATS = { ginger: { back: 0x8a4e20, side: 0xc88444, belly: 0xeadcc0, mask: 0xeadcc0, tabby: 46 }, grey: { back: 0x3c3a36, side: 0x7e786c, belly: 0xc8c0ae, mask: 0xc8c0ae, tabby: 52 }, tuxedo: { back: 0x2e2a28, side: 0x3c3632, belly: 0xe6dcc8, mask: 0xe6dcc8 } };
export function sittingCat(THREE, kind = 'grey') { // upright, tail round its feet
  const c = coatOf(THREE, CATS[kind]), S = skin(THREE, c), { tube, fur, dotAt, mix, sm } = S, chest = (h, u, k, P) => mix(fur(h, u, k, P), c.belly.map((v) => v * k), 0.9 * sm(0.02, 0.075, P[0]) * sm(0.3, 0.7, u));
  tube([[-0.13, 0.05, 0, 0, 0], [-0.115, 0.06, 0, 0.055, 0.05], [-0.06, 0.085, 0, 0.085, 0.08], [-0.005, 0.15, 0, 0.07, 0.075], [0.025, 0.215, 0, 0.056, 0.058], [0.042, 0.27, 0, 0.043, 0.044], [0.052, 0.305, 0, 0.038, 0.038]], chest);
  tube([[-0.005, 0.335, 0, 0, 0], [0.008, 0.336, 0, 0.042, 0.038], [0.05, 0.338, 0, 0.058, 0.05], [0.09, 0.328, 0, 0.042, 0.036], [0.113, 0.318, 0, 0.022, 0.019], [0.122, 0.317, 0, 0, 0]], (h, u, k, P) => mix(fur(h, u, k, P), c.mask.map((v) => v * k), 0.9 * sm(0.6, 0.85, u) * sm(0.35, -0.1, h)));
  dotAt(0.12, 0.3225, 0, 0.0055, [0.32, 0.12, 0.09]);
  for (const e of [-1, 1]) {
    dotAt(0.0985, 0.343, e * 0.0235, 0.0095, [0.3, 0.36, 0.07]); dotAt(0.1055, 0.3435, e * 0.0245, 0.0045, [0.006, 0.006, 0.005]);
    tube([[0.036, 0.35, e * 0.03, 0.024, 0.016], [0.036, 0.372, e * 0.034, 0.021, 0.013], [0.036, 0.398, e * 0.039, 0.012, 0.008], [0.037, 0.421, e * 0.043, 0.0008, 0.0008]], (h, u, k) => c.back.map((v) => v * k), { seg: 8, step: 2, rough: 0 });
    tube([[0.005, 0.2, e * 0.03, 0.001, 0.001], [0.03, 0.165, e * 0.034, 0.022, 0.026], [0.055, 0.09, e * 0.031, 0.02, 0.021], [0.062, 0.025, e * 0.03, 0.018, 0.019], [0.082, 0.013, e * 0.03, 0.019, 0.012], [0.1, 0.009, e * 0.03, 0.001, 0.001]], (h, u, k, P) => mix(fur(h, u, k, P), c.belly.map((v) => v * k), sm(0.55, 0.8, u)), { seg: 9, step: 2 });
    tube([[-0.115, 0.05, e * 0.045, 0.001, 0.001], [-0.095, 0.055, e * 0.055, 0.022, 0.034], [-0.045, 0.068, e * 0.075, 0.034, 0.06], [0.02, 0.04, e * 0.08, 0.026, 0.034], [0.06, 0.014, e * 0.075, 0.018, 0.013], [0.085, 0.01, e * 0.072, 0.001, 0.001]], fur, { seg: 9, step: 2 });
  }
  tube([[-0.12, 0.03, 0, 0.018, 0.018], [-0.13, 0.02, 0.09, 0.018, 0.018], [-0.04, 0.018, 0.135, 0.018, 0.017], [0.07, 0.018, 0.115, 0.016, 0.016], [0.125, 0.018, 0.04, 0.012, 0.012], [0.13, 0.018, 0.0, 0.001, 0.001]], (h, u, k, P) => fur(h * 0.5 + 0.3, u, k, P), { seg: 8, step: 4, rough: 0.1 });
  return S.done();
}
