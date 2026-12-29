// On foot only: what grows and what pecks, for someone standing beside it: pot plants of four kinds, one picture of leafy sprays that the
// banyan, the shrubs and the hedges are cut from, and a pigeon. Deterministic: every plant has a random row of its own (seed).
const TAU = Math.PI * 2, mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const rowOf = (seed) => { let q = (Math.abs(Math.sin(seed * 127.1 + 311.7) * 43758.5453) % 1) * 2147483646 + 1 | 0; return () => (q = (q * 16807) % 2147483647) / 2147483647; };

// ---------- pot plants ----------
// growth(seed, h) -> sheets { nu, nv, at(s, t), tint(s, t) }: s across a leaf, t from its foot to its tip, metres from the middle of the soil, linear colours.
// Every leaf is folded along its rib; old ones hang lower and yellow from the tip.
const GREEN = [0.05, 0.115, 0.036], YELLOW = [0.27, 0.2, 0.045], DRY = [0.13, 0.07, 0.028], RIB = [0.12, 0.17, 0.06];
export function growth(seed, h, kind = Math.floor(rowOf(seed)() * 4)) {
  const r = rowOf(seed + 5), out = [], tone = 0.75 + 0.5 * r(), base = mix(GREEN, [[0.05, 0.12, 0.03], [0.045, 0.085, 0.045], [0.022, 0.062, 0.03], [0.07, 0.13, 0.03]][kind], 0.8).map((v) => v * tone);
  const leaf = ({ from = [0, 0, 0], a, out: o, up, droop, w, fold = 0.5, nu = 2, nv = 4, belly = 0.45, old = 0, rim = null, wave = 0, twist = 0 }) => {
    const ca = Math.cos(a), sa = Math.sin(a), k = 0.7 + 0.6 * r(), ph = r() * 6, wide = (t) => w * Math.sin(Math.PI * Math.min(1, t ** (Math.log(0.5) / Math.log(belly)) * 0.94 + 0.06)) ** 0.8;
    out.push({ nu, nv, at: (s, t) => {
      const e = (s - 0.5) * 2, W = wide(t) * e, q = a + twist * t, x = o * (t + 0.4 * t * t) / 1.4, y = up * t - droop * t * t * t + fold * Math.abs(W) + wave * w * Math.sin(t * 11 + ph) * e;
      return [from[0] + ca * x - Math.sin(q) * W, from[1] + y, from[2] + sa * x + Math.cos(q) * W];
    }, tint: (s, t) => {
      const e = Math.abs(s - 0.5) * 2; let c = mix(base, RIB, 0.45 * (1 - e)); if (rim) c = mix(c, rim, e * 0.75);
      c = mix(mix(c, YELLOW, old * step(0.35, 0.8, t + 0.15 * e)), DRY, old * step(0.82, 1, t));
      return c.map((v) => v * k * (0.4 + 0.6 * step(0, 0.5, t)));
    } });
  };
  if (kind === 0) for (let i = 0; i < 15; i++) { const lie = r(), old = r() < 0.25 ? 0.6 + 0.4 * r() : 0.15; leaf({ a: i * 2.4 + r() * 0.6, out: h * (0.2 + 0.5 * lie), up: h * (1.15 - 0.45 * lie), droop: h * (0.15 + 0.6 * lie), w: h * (0.05 + 0.025 * r()), fold: 0.7, old, from: [Math.cos(i) * 0.02, 0, Math.sin(i) * 0.02], wave: 0.25 }); } // aspidistra: arching straps
  else if (kind === 1) for (let i = 0; i < 11; i++) { const l = 0.45 + 0.6 * r(), a = i * 2.4; leaf({ a, out: h * 0.14 * r() + 0.03, up: h * l, droop: 0, w: h * 0.052, fold: 0.6, belly: 0.4, rim: [0.2, 0.19, 0.06], wave: 0.3, twist: (r() - 0.5) * 2, old: r() < 0.2 ? 0.7 : 0, from: [Math.cos(a) * h * 0.07 * r(), 0, Math.sin(a) * h * 0.07 * r()] }); } // mother-in-law's tongue
  else if (kind === 2) for (let k = 0; k < 3; k++) { // rubber plant: bare stems, broad leaves that hang
    const a = k * 2.1 + r(), l = h * (0.6 + 0.35 * r()), sx = Math.cos(a) * h * 0.16, sz = Math.sin(a) * h * 0.16, at = (t) => [sx * t, l * t, sz * t];
    for (const q of [0, 1]) out.push({ nu: 1, nv: 2, at: (s, t) => { const p = at(t), d = (s - 0.5) * 0.02; return q ? [p[0] + d, p[1], p[2]] : [p[0], p[1], p[2] + d]; }, tint: () => [0.05, 0.04, 0.025] });
    for (let i = 0; i < 7; i++) { const t = 0.28 + i * 0.12, s = 1 - 0.07 * i; leaf({ from: at(t), a: a + i * 2.4, out: h * 0.4 * s, up: h * (0.02 + 0.04 * i), droop: h * (0.2 - 0.03 * i) * (0.6 + r()), w: h * 0.125 * s, fold: 0.3, belly: 0.55, old: i < 2 && r() < 0.4 ? 0.9 : 0 }); }
  } else for (let f = 0; f < 7; f++) { // parlour palm: fronds of many narrow leaflets
    const a = f * 2.4 + 0.5 * r(), lie = f < 3 ? 0.25 * r() : 0.35 + 0.65 * r(), o = h * (0.15 + 0.5 * lie), up = h * (1.2 - 0.25 * lie), dr = h * (0.1 + 0.55 * lie), old = r() < 0.25 ? 0.9 : 0.1, ca = Math.cos(a), sa = Math.sin(a), at = (t) => [ca * o * (t + 0.4 * t * t) / 1.4, up * t - dr * t * t * t, sa * o * (t + 0.4 * t * t) / 1.4];
    out.push({ nu: 1, nv: 4, at: (s, t) => { const p = at(t), d = (s - 0.5) * 0.012; return [p[0] - sa * d, p[1], p[2] + ca * d]; }, tint: () => [0.06, 0.09, 0.025] });
    for (let i = 0; i < 9; i++) for (const e of [-1, 1]) { const t = 0.3 + i * 0.078, p = at(t), l = h * 0.26 * Math.sin(Math.PI * (0.25 + 0.68 * i / 9)), d = a + e * (1.15 - 0.09 * i), ox = Math.cos(d), oz = Math.sin(d), hang = l * (0.35 + 0.2 * r()), k = 0.7 + 0.5 * r(), dry = r() < 0.06 ? 1 : old;
      out.push({ nu: 1, nv: 2, at: (s, q) => { const w = (s - 0.5) * 0.062 * h * (q < 0.6 ? 0.6 + q : 1.2 * (1 - q) / 0.4 + 0.1), y = l * 0.25 * q - hang * q * q; return [p[0] + ox * l * q - oz * w, p[1] + y + Math.abs(w) * 0.4, p[2] + oz * l * q + ox * w]; }, tint: (s, q) => mix(base, dry > 0.5 ? YELLOW : base, dry * step(0.3, 1, q)).map((v) => v * k * (0.55 + 0.45 * q) * (s ? 1.15 : 0.8)) }); }
  }
  return out;
}
// The same as one shape. both: with a back of its own, for materials that show only fronts.
export function plantShape(THREE, seed, h, both = false, kind) {
  const pos = [], col = [], idx = [];
  for (const { nu, nv, at, tint } of growth(seed, h, kind)) for (const back of both ? [0, 1] : [0]) {
    const o = pos.length / 3, w = nu + 1;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { pos.push(...at(i / nu, j / nv)); col.push(...tint(i / nu, j / nv)); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = o + j * w + i; back ? idx.push(a, a + 1, a + w, a + 1, a + w + 1, a + w) : idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); }
  }
  return shape(THREE, pos, col, idx);
}
function shape(THREE, pos, col, idx) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}

// ---------- sprays ----------
// Four twigs with their leaves in one picture, each growing up from the middle of the lower edge of its quarter: SPRAY[k] = [u0, v0] of the quarter (side 0.5).
export const SPRAY = [[0, 0], [0.5, 0], [0, 0.5], [0.5, 0.5]], CUT = 0.32, BARK_UV = [0.5, 0.006]; // BARK_UV: a spot of plain bark
let picture;
export function sprays(THREE) {
  if (picture !== undefined || typeof document === 'undefined') return picture ?? null;
  const S = 512, H = 256, cv = document.createElement('canvas'); cv.width = cv.height = S; const c = cv.getContext('2d'), r = rowOf(3), rgb = (k, l) => `rgb(${k.map((v) => Math.min(255, v * l) | 0)})`;
  c.fillStyle = 'rgba(58,78,40,0.004)'; c.fillRect(0, 0, S, S);
  const leaf = (x, y, a, l, k) => {
    const old = r(), hue = old < 0.03 ? [146, 136, 58] : old < 0.14 ? [118, 138, 62] : r() < 0.5 ? [88, 124, 62] : [72, 112, 66], w = l * (0.2 + 0.06 * r()), half = (s, f) => { c.fillStyle = rgb(hue, k * f); c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(l * 0.2, s * w * 1.3, l * 0.62, s * w * 1.15, l, 0); c.closePath(); c.fill(); };
    c.save(); c.translate(x, y); c.rotate(a); const s = r() < 0.5 ? 1 : -1; half(s, 1.12); half(-s, 0.7); // folded along the rib: one half looks at the lamp
    c.strokeStyle = rgb([190, 200, 130], k * 0.8); c.lineWidth = 0.9; c.beginPath(); c.moveTo(0, 0); c.lineTo(l * 0.93, 0); c.stroke();
    if (k > 0.85 && r() < 0.25) { c.strokeStyle = 'rgba(248,252,240,0.95)'; c.lineWidth = 2; c.beginPath(); c.moveTo(l * 0.3, s * w * 0.5); c.quadraticCurveTo(l * 0.5, s * w * 0.66, l * 0.68, s * w * 0.42); c.stroke(); } // wet
    c.restore();
  };
  SPRAY.forEach(([u, v], n) => { // v runs up, the canvas down
    const X = u * S, Y = S - v * S; c.save(); c.beginPath(); c.rect(X + 1, Y - H + 1, H - 2, H - 2); c.clip();
    const twig = (x, y, a, L, deep) => { const N = Math.round(L / 17), P = []; const bend = (r() - 0.5) * 0.9; c.strokeStyle = '#33291c'; c.lineWidth = deep ? 1.6 : 2.6; c.beginPath(); c.moveTo(x, y); for (let j = 1; j <= N; j++) { a += bend / N; x += Math.cos(a) * L / N; y += Math.sin(a) * L / N; c.lineTo(x, y); P.push([x, y, a]); } c.stroke(); return P; };
    const stem = twig(X + H / 2, Y, -Math.PI / 2 + (r() - 0.5) * 0.3, 205, 0), rows = [stem]; for (const j of [2, 4, 5, 7]) { const [x, y, a] = stem[j + (n % 2)]; rows.push(twig(x, y, a + (j % 2 ? 1 : -1) * (0.6 + 0.4 * r()), 92 - j * 5, 1)); }
    for (const k of [0.55, 0.95]) for (const P of rows) P.forEach(([x, y, a], j) => { if (P === stem && j < 2) return; for (const s of [-1, 1]) if (r() < 0.62) leaf(x, y, a + s * (0.55 + 0.6 * r()), 27 + 13 * r(), k * (0.8 + 0.35 * r())); if (j === P.length - 1) leaf(x, y, a + 0.3 * (r() - 0.5), 34, k); });
    c.restore();
  });
  c.fillStyle = '#4a3c2a'; c.fillRect(H - 5, S - 7, 10, 7);
  picture = new THREE.CanvasTexture(cv); picture.colorSpace = THREE.SRGBColorSpace; picture.anisotropy = 8; return picture;
}

// ---------- pigeon ----------
// Three shapes round the same middle (feet at y 0, beak towards +z): body with folded wings and tail, pivot at the hip HIP; neck and head, pivot at NECK; legs.
export const HIP = [0, 0.1, 0], NECK = [0, 0.045, 0.062]; // the neck from the hip
export function pigeon(THREE) {
  const SLATE = [0.13, 0.15, 0.175], DARK = [0.035, 0.04, 0.05], PALE = [0.21, 0.235, 0.26], WHITE = [0.55, 0.57, 0.58], sum = (fn) => { const P = [], C = [], I = []; fn((nu, nv, at, tint, flip = false) => { const o = P.length / 3, w = nu + 1; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { P.push(...at(i / nu, j / nv)); C.push(...tint(i / nu, j / nv)); } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = o + j * w + i; flip ? I.push(a, a + 1, a + w, a + 1, a + w + 1, a + w) : I.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); } }); return shape(THREE, P, C, I); };
  const along = (K, t) => { const q = Math.min(K.length - 1.0001, t * (K.length - 1)), i = q | 0, f = q - i, s = f * f * (3 - 2 * f) * 0.5 + f * 0.5; return K[i].map((v, k) => v + (K[i + 1][k] - v) * s); };
  const round = (K, seg, n, tint) => [seg, n, (s, t) => { const [z, y, a, b] = along(K, t); return [Math.cos(s * TAU) * a, y + Math.sin(s * TAU) * b, z]; }, tint]; // rings [z, y, half width, half height], back to front
  const TRUNK = [[-0.12, 0.012, 0.008, 0.006], [-0.085, 0.006, 0.034, 0.024], [-0.03, 0, 0.052, 0.043], [0.03, 0.004, 0.056, 0.052], [0.07, 0.016, 0.045, 0.049], [0.096, 0.03, 0.02, 0.026], [0.104, 0.034, 0.002, 0.002]];
  const back = (z) => { let i = 0; while (i < TRUNK.length - 2 && TRUNK[i + 1][0] < z) i++; return (i + (z - TRUNK[i][0]) / (TRUNK[i + 1][0] - TRUNK[i][0])) / (TRUNK.length - 1); }; // where along the trunk
  const body = sum((add) => {
    add(...round(TRUNK, 12, 11, (s, t) => { const top = Math.sin(s * TAU); return t < 0.35 && top > 0.3 ? mix(SLATE, WHITE, 0.25) : mix(mix(SLATE, [0.2, 0.12, 0.17], step(0.5, 0.85, t) * 0.6), DARK, 0.45 * Math.max(0, -top)); }));
    for (const e of [-1, 1]) add(4, 17, (s, t) => { // folded wing: shoulder to crossed tips, pale with two dark bars, a light line between them, dark quills
      const z = 0.074 - 0.24 * t, b = Math.sin(Math.PI * Math.min(1, 0.1 + 0.9 * t) ** 0.7), a = 1.32 - s * (0.3 + 1.75 * b), [, y, w, h] = along(TRUNK, Math.max(0.12, Math.min(0.93, back(z)))); return [e * (Math.cos(a) * Math.max(w, 0.02) + 0.003 + 0.004 * Math.sin(s * Math.PI)), y + Math.sin(a) * h + 0.004 + 0.012 * step(0.6, 1, t), z];
    }, (s, t) => { const q = Math.round((t + (s > 0.6 ? 0.06 : 0)) * 17); return q > 12 || q === 7 || q === 10 ? DARK : q > 7 && q < 10 ? PALE.map((v) => v * 1.45) : mix(PALE, SLATE, 0.45 + 0.3 * s + 0.2 * (q % 2)).map((v) => v * 0.85); }, e > 0);
    for (const f of [0, 1]) add(4, 4, (s, t) => { const x = (s - 0.5) * (0.034 + 0.05 * t); return [x, 0.012 - 0.022 * t - Math.abs(x) * 0.25 + (f ? -0.005 : 0.001), -0.085 - 0.115 * t]; }, (s, t) => (t > 0.7 ? DARK : t > 0.45 ? PALE : SLATE), !f); // tail with its dark band
  });
  const head = sum((add) => { // up along y: neck, then the head with beak and eyes
    const K = [[-0.03, -0.01, 0.036, 0.036], [0.0, 0.0, 0.035, 0.036], [0.035, 0.012, 0.024, 0.026], [0.06, 0.018, 0.0195, 0.021], [0.078, 0.024, 0.0205, 0.025], [0.094, 0.026, 0.017, 0.021], [0.103, 0.024, 0.002, 0.002]];
    add(10, 12, (s, t) => { const [y, z, a, b] = along(K, t); return [Math.cos(s * TAU) * a, y, z + Math.sin(s * TAU) * b]; }, (s, t) => (t > 0.58 ? [0.085, 0.1, 0.125] : mix(mix(SLATE, [0.12, 0.05, 0.12], step(0.02, 0.2, t)), [0.03, 0.115, 0.08], step(0.24, 0.42, t))));
    for (const f of [0, 1]) add(2, 2, (s, t) => { const w = 0.0085 * (1 - t) * (s - 0.5) * 2; return [w, 0.082 - 0.012 * t + (f ? -0.007 * (1 - t) : 0.004 * (1 - Math.abs(s - 0.5) * 2) * (1 - t)), 0.044 + 0.026 * t]; }, (s, t) => (t < 0.3 && !f ? WHITE : [0.05, 0.045, 0.045]), !!f);
    for (const e of [-1, 1]) add(4, 2, (s, t) => { const a = s * TAU, q = 0.0045 * (1 - t); return [e * (0.0195 + 0.002 * t), 0.084 + Math.sin(a) * q, 0.032 + Math.cos(a) * q]; }, (s, t) => (t > 0.6 ? [0.004, 0.004, 0.004] : [0.5, 0.13, 0.03]), e < 0);
  });
  const legs = sum((add) => { for (const e of [-1, 1]) { const x = e * 0.02; add(4, 1, (s, t) => [x + Math.cos(s * TAU) * 0.0042, 0.004 + 0.066 * t, Math.sin(s * TAU) * 0.0042 - 0.008 * t], () => [0.33, 0.07, 0.05]); for (const a of [-0.5, 0, 0.5, Math.PI]) add(1, 1, (s, t) => [x + Math.sin(a) * 0.032 * t + (s - 0.5) * 0.007 * Math.cos(a), 0.005, Math.cos(a) * (a > 1 ? 0.016 : 0.032) * t - (s - 0.5) * 0.007 * Math.sin(a)], () => [0.3, 0.07, 0.05]); } });
  return { body, head, legs };
}
