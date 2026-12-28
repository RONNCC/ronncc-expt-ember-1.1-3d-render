// The city across the harbour: facades, landmarks, waterfront lights and the hills it climbs.
// Real geometry at real distances (front row 440 m out, summits 1.4 km), so it holds up from any viewpoint.
import { fbm } from './sky.js';

export function rng32(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// Survey: where a sightline from the harbour lookout (the opening camera at 3 s) meets the plane z = Z. Bearings and
// heights of the landmarks and the hill line were read off as (px, py) in a 1280 x 640 view; world metres come out.
const EYE = [51.6, 19, -19.6], YAW = 0.1121, PITCH = 0.0674, FOCAL = 903.7;
export function survey(px, py, Z) {
  const r = (px - 640) / FOCAL, u = (320 - py) / FOCAL, cp = Math.cos(PITCH), sp = Math.sin(PITCH), cy = Math.cos(YAW), sy = Math.sin(YAW);
  const f = cp - u * sp, up = u * cp + sp, dx = -sy * f + cy * r, dz = -cy * f - sy * r, k = (Z - EYE[2]) / dz;
  return [EYE[0] + dx * k, EYE[1] + up * k];
}

// ---------- facade textures: one tile = 32 x 58 m = 24 windows x 32 floors ----------
const TW = 32, TH = 58, COLS = 24, ROWS = 32;
const WARM = [255, 200, 140], ORANGE = [255, 148, 84], WHITE = [240, 240, 232], COOL = [186, 224, 244];
const pick = (r, set) => { let v = r; for (const [c, w] of set) { if (v < w) return c; v -= w; } return set[set.length - 1][0]; };
// even: 1 lights a wall all over, 0 in clumps; out: share of rooms dark inside a lit run
const STYLES = {
  flats: { wall: [13, 17, 21], lit: 0.66, even: 0.45, run: 1, w: [0.2, 0.62], h: [0.3, 0.72], mix: [[WARM, 0.42], [ORANGE, 0.2], [WHITE, 0.27], [COOL, 0.11]] },
  homes: { wall: [15, 19, 24], lit: 0.4, even: 0.3, run: 1, w: [0.1, 0.8], h: [0.2, 0.84], mix: [[WARM, 0.2], [ORANGE, 0.05], [WHITE, 0.45], [COOL, 0.3]] },   // hillside flats, read through the mist
  bands: { wall: [14, 17, 21], lit: 0.72, even: 0.4, run: 2, w: [0.08, 0.8], h: [0.34, 0.74], mix: [[WARM, 0.34], [ORANGE, 0.26], [WHITE, 0.26], [COOL, 0.14]] },
  glass: { wall: [16, 25, 32], lit: 0.6, even: 0.4, run: 3, w: [0.04, 0.9], h: [0.25, 0.8], mix: [[WARM, 0.12], [ORANGE, 0.05], [WHITE, 0.28], [COOL, 0.55]] },
  crown: { wall: [34, 54, 66], lit: 0.95, even: 0.9, out: 0.16, run: 2, w: [0.06, 0.86], h: [0.18, 0.84], mix: [[WHITE, 0.25], [COOL, 0.75]] },
  shops: { wall: [15, 16, 18], lit: 0.75, even: 0.4, run: 3, w: [0.06, 0.86], h: [0.22, 0.8], mix: [[WARM, 0.3], [ORANGE, 0.16], [WHITE, 0.34], [COOL, 0.2]] },
};
function facadeTex(THREE, rng, st) {
  const cw = 16, ch = 16, W = COLS * cw, H = ROWS * ch, px = new Uint8Array(W * H * 4);
  // Offices light by the floor and homes by the cluster: some rows are lit from end to end, some are dark, and the
  // rest follow a slow patchiness, so a far tower reads as bright storeys and clumps and not as even dots.
  // Inside a lit run every room is its own: some dark, each with its own strength, now and then another colour. That
  // has its own random stream, so the buildings placed after the textures stay where they are.
  const seed = Math.floor(rng() * 997), room = rng32(seed + 40961);
  for (let r = 0; r < ROWS; r++) {
    const kind = rng(), full = kind < 0.13, dark = kind > 0.74, tone = pick(rng(), st.mix);
    let left = 0, on = false, col = WARM, gain = 1;
    for (let c = 0; c < COLS; c++) {
      if (left-- <= 0) {
        const clump = Math.min(2.4, Math.max(0.08, 1 + (fbm(c * 0.19, r * 0.14, seed, 3) - 0.5) * 7 * (1 - st.even)));
        on = rng() < (full ? 0.95 : dark ? 0.04 + 0.7 * st.even * st.lit : st.lit * clump); left = Math.floor(rng() * st.run);
        col = full ? tone : pick(rng(), st.mix); gain = full ? 0.55 + 0.2 * rng() : 0.3 + 0.7 * rng() ** 1.5;
      }
      const own = room(), hue = room(), out = own < (st.out ?? 0.3), tint = hue < 0.3 ? pick(room(), st.mix) : col, g = gain * (0.75 + 0.25 * rng()) * (0.55 + 0.75 * own);
      for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
        const u = (x + 0.5) / cw, v = (y + 0.5) / ch, p = ((r * ch + y) * W + c * cw + x) * 4;
        const win = u > st.w[0] && u < st.w[1] && v > st.h[0] && v < st.h[1];
        for (let k = 0; k < 3; k++) px[p + k] = win && on && !out ? Math.min(255, Math.max(st.wall[k], tint[k] * g)) : win ? st.wall[k] * 0.7 : st.wall[k];
        px[p + 3] = 255;
      }
    }
  }
  const t = new THREE.DataTexture(px, W, H);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}

// Collects boxes / prisms per material into one mesh each.
function batcher(THREE) {
  const B = new Map();
  const get = (mat) => { if (!B.has(mat)) B.set(mat, { p: [], n: [], u: [], i: [] }); return B.get(mat); };
  function quad(mat, a, b, c, d, uv) {   // CCW from outside
    const o = get(mat), k = o.p.length / 3;
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    for (const v of [a, b, c, d]) { o.p.push(...v); o.n.push(nx, ny, nz); }
    o.u.push(...uv); o.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  // Extrude a CCW-from-above plan [[x, z], ...] from y0 to y1; UVs run in metres so windows keep their size.
  function prism(mat, roof, plan, y0, y1, u0 = 0, v0 = 0, top = plan) {
    let run = 0;
    plan.forEach((a, i) => {
      const j = (i + 1) % plan.length, b = plan[j], w = Math.hypot(b[0] - a[0], b[1] - a[1]), A = top[i], C = top[j];
      const s0 = u0 + run / TW, s1 = u0 + (run + w) / TW, t0 = v0, t1 = v0 + (y1 - y0) / TH; run += w;
      quad(mat, [a[0], y0, a[1]], [b[0], y0, b[1]], [C[0], y1, C[1]], [A[0], y1, A[1]], [s0, t0, s1, t0, s1, t1, s0, t1]);
    });
    for (let i = 1; i + 1 < top.length; i++) { const [a, b, c] = [top[0], top[i], top[i + 1]]; quad(roof, [a[0], y1, a[1]], [b[0], y1, b[1]], [c[0], y1, c[1]], [c[0], y1, c[1]], [0, 0, 0, 0, 0, 0, 0, 0]); }
  }
  const rect = (x, z, w, d) => [[x - w / 2, z + d / 2], [x + w / 2, z + d / 2], [x + w / 2, z - d / 2], [x - w / 2, z - d / 2]];
  // Square bar between two points.
  function bar(mat, a, b, r) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d), h = Math.abs(d[1] / L) > 0.99 ? [1, 0, 0] : [0, 1, 0];
    const cr = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
    let s = cr(d, h); const sl = Math.hypot(...s); s = s.map((v) => v / sl * r); let t = cr(d, s); const tl = Math.hypot(...t); t = t.map((v) => v / tl * r);
    const c = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([i, j]) => [0, 1, 2].map((k) => i * s[k] + j * t[k]));
    for (let i = 0; i < 4; i++) { const p = c[i], q = c[(i + 1) % 4]; quad(mat, a.map((v, k) => v + q[k]), a.map((v, k) => v + p[k]), b.map((v, k) => v + p[k]), b.map((v, k) => v + q[k]), [0, 0, 1, 0, 1, 1, 0, 1]); }
  }
  function flush(parent) {
    for (const [mat, o] of B) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(o.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(o.u, 2)); g.setIndex(o.i);
      const m = new THREE.Mesh(g, mat); m.name = 'harbour.' + mat.name; m.matrixAutoUpdate = false; parent.add(m);
    }
  }
  return { prism, rect, bar, quad, flush };
}

export function buildCity(THREE, group, { seed, shoreZ }) {
  const rng = rng32(seed + 7), B = batcher(THREE);
  const F = Object.fromEntries(Object.entries(STYLES).map(([k, st]) => [k, new THREE.MeshStandardMaterial({
    name: 'city.' + k, color: 0x161c22, roughness: 0.75, metalness: 0, emissive: 0xffffff, emissiveMap: facadeTex(THREE, rng, st), emissiveIntensity: 0.8 })]));
  F.crown.emissiveIntensity = 0.68; F.shops.emissiveIntensity = 0.95; F.glass.emissiveIntensity = 0.6; F.homes.emissiveIntensity = 0.45;
  const roof = new THREE.MeshStandardMaterial({ name: 'city.roof', color: 0x14181c, roughness: 0.9 });
  const glow = (name, hex, k) => new THREE.MeshStandardMaterial({ name: 'city.light.' + name, color: 0x101418, emissive: hex, emissiveIntensity: k });
  const L = { cool: glow('cool', 0xd6ecf6, 0.45), white: glow('white', 0xf4ecdc, 2.6), amber: glow('amber', 0xffa64a, 2.4), red: glow('red', 0xff1c14, 0.5), trim: glow('trim', 0xa9cbdc, 0.1) };
  const lights = [];   // [x, z, width, sRGB, power] of the lamps strong enough to lay a streak on the water
  const uv0 = () => [Math.floor(rng() * COLS) / COLS, Math.floor(rng() * ROWS) / ROWS];
  const tower = (style, x, z, w, d, y0, h) => {
    B.prism(F[style], roof, B.rect(x, z, w, d), y0, y0 + h, ...uv0());
    if (h > 26) {   // plant room, sometimes a mast
      const a = 0.35 + 0.3 * rng(); B.prism(roof, roof, B.rect(x + (rng() - 0.5) * w * 0.3, z, w * a, d * a), y0 + h, y0 + h + 2 + 3 * rng());
      if (rng() < 0.3) B.bar(roof, [x, y0 + h, z], [x, y0 + h + 8 + 8 * rng(), z], 0.18);
    }
  };
  // ---------- landmarks ----------
  const at = (p0, p1, top, z) => { const [a, y] = survey(p0, top, z), [b] = survey(p1, top, z); return { x: (a + b) / 2, w: b - a, h: y, z }; };
  const kept = [];
  const place = (style, p0, p1, top, z, d = 13) => { const o = at(p0, p1, top, z); tower(style, o.x, z - d / 2, o.w, d, 1, o.h - 1); kept.push([o.x, o.w / 2, z]); return o; };
  const red = place('bands', 38, 97, 252, -478);
  B.prism(L.red, roof, B.rect(red.x - 2, -477.6, 12, 0.6), red.h - 6, red.h - 3);
  place('bands', 345, 384, 290, -500); place('bands', 395, 440, 264, -482); place('bands', 447, 488, 276, -474);
  const sign = place('flats', 522, 574, 274, -470); for (let i = 0; i < 4; i++) { // a sign of four characters, three strokes each
    const cx = sign.x - 6 + 3.6 * i;
    for (const [dx, dy, w, h] of [[0, 2, 2.4, 0.4], [i % 2 ? 0.7 : -0.7, 0, 0.45, 2.4], [0, i % 3 - 0.2, 2, 0.35]]) B.prism(L.white, roof, B.rect(cx + dx, -469.6, w, 0.4), sign.h - 5 + dy, sign.h - 5 + dy + h);
  }
  const strip = place('glass', 752, 803, 284, -486); for (const k of [-0.5, -0.24, 0.02, 0.26, 0.5]) B.bar(L.trim, [strip.x + k * strip.w, 4, -485.6], [strip.x + k * strip.w, strip.h, -485.6], 0.35);
  const cool = place('glass', 827, 884, 212, -505, 26);
  for (const y of [cool.h, cool.h - 4]) B.bar(L.cool, [cool.x - cool.w / 2, y, -504.6], [cool.x + cool.w / 2, y, -504.6], 0.35);
  place('glass', 1185, 1248, 247, -492, 28); place('bands', 1040, 1090, 288, -510); place('flats', 1098, 1150, 278, -540);
  place('flats', 1252, 1300, 300, -470); place('flats', -60, -10, 300, -470); place('bands', -140, -80, 270, -490); place('glass', 1330, 1400, 262, -500);

  // Supertall: a rounded, tapering shaft with a lit crown of fins and dark mechanical floors.
  const S = at(277, 341, 100, -486), sr = S.w / 2, sz = -470 - sr;
  kept.push([S.x, sr, -470]);
  const ring = (r) => Array.from({ length: 16 }, (_, i) => { const a = -i * Math.PI / 8 + Math.PI / 2; const q = 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))), k = 0.7 + 0.3 * Math.min(q, 1.25); return [S.x + r * k * Math.cos(a), sz + r * k * Math.sin(a)]; });
  const secs = [[0, 1], [0.27, 1], [0.52, 0.985], [0.73, 0.95], [0.89, 0.87], [1, 0.76]];
  for (let i = 0; i + 1 < secs.length; i++) {
    const [a, ra] = secs[i], [b, rb] = secs[i + 1], y0 = 1 + a * S.h, y1 = 1 + b * S.h - 1.6;
    B.prism(F.crown, roof, ring(sr * ra), y0, y1, 0, a * S.h / TH, ring(sr * rb));
    B.prism(roof, roof, ring(sr * rb * 0.97), y1, y1 + 1.6);
  }
  for (let i = 0; i < 32; i++) {   // crown fins
    const a = i * Math.PI / 16, r = sr * 0.74, x = S.x + r * Math.cos(a), z = sz + r * Math.sin(a);
    B.bar(L.cool, [x, S.h, z], [x + 1.2 * Math.cos(a), S.h + 4 + 3 * ((i * 7) % 5) / 4, z + 1.2 * Math.sin(a)], 0.32);
  }
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + 0.39, x = S.x + sr * 0.99 * Math.cos(a), z = sz + sr * 0.99 * Math.sin(a); B.bar(L.trim, [x, 1, z], [x, S.h * 0.86, z], 0.3); }

  // Braced tower: a prism cut by one long slope, edges and bracing lit.
  const K = at(924, 976, 196, -480), kz = -480, kl = K.x - K.w / 2, kr = K.x + K.w / 2, ks = survey(924, 266, kz)[1], kt = kl + K.w * 0.52, kd = 22;
  kept.push([K.x, K.w / 2, kz]);
  B.prism(F.glass, roof, B.rect(K.x, kz - kd / 2, K.w, kd), 1, ks, 0.2, 0.1);
  B.prism(F.glass, roof, B.rect(K.x, kz - kd / 2, K.w, kd), ks, K.h, 0.2, 0.7, [[kt, kz], [kr, kz], [kr, kz - kd], [kt, kz - kd]]);
  const zf = kz + 0.5, e = (a, b, r = 0.36) => B.bar(L.cool, [a[0], a[1], zf], [b[0], b[1], zf], r);
  e([kl, 1], [kl, ks]); e([kl, ks], [kt, K.h]); e([kt, K.h], [kr, K.h]); e([kr, K.h], [kr, 1]);
  const bay = (ks - 14) / 2;
  for (let i = 0; i < 2; i++) { const y = 14 + i * bay; e([kl, y], [kr, y + bay], 0.26); e([kr, y], [kl, y + bay], 0.26); }
  e([kl, ks], [kr, K.h - 16], 0.26); e([kt, K.h], [kr, K.h - 16], 0.26); e([kr, 2], [kl + K.w * 0.4, 14], 0.26);
  for (const k of [0.56, 0.68]) B.bar(roof, [kl + K.w * k, K.h, kz - 8], [kl + K.w * k, K.h + 15, kz - 8], 0.28);

  // ---------- the rest of the city: five rows, the back ones standing on the hillside ----------
  const faces = [];
  const clear = (x, w, z) => kept.every(([kx, kw, kz2]) => Math.abs(x - kx) > kw + w / 2 + 0.5 || z < kz2 - 30 || z - 20 > kz2);
  for (const [z, w0, w1, h0, h1, base, gap, styles] of [
    [-446, 10, 26, 6, 17, 1, 1.2, ['shops', 'shops', 'bands', 'flats']],
    [-459, 9, 19, 15, 34, 1, 0.8, ['bands', 'shops', 'flats', 'glass', 'flats']],
    [-478, 9, 18, 24, 50, 1, 1, ['flats', 'flats', 'bands', 'shops', 'glass']],
    [-508, 9, 17, 32, 56, 2, 1.2, ['flats', 'flats', 'glass', 'bands']],
    [-545, 9, 16, 36, 62, 4, 2.5, ['homes', 'flats', 'homes', 'bands']],
    [-600, 8, 14, 38, 66, 12, 4, ['homes']],
    [-650, 8, 13, 38, 68, 26, 6, ['homes']],
    [-700, 8, 12, 38, 70, 42, 9, ['homes']],
    [-760, 8, 11, 36, 66, 62, 14, ['homes']],
  ]) for (let x = -620; x < 700;) {
    const w = w0 + rng() * (w1 - w0), cx = x + w / 2, cl = 0.72 + 0.56 * fbm(cx * 0.012, z * 0.02, 77, 3);   // clusters of tall blocks
    const zz = z - rng() * 4, d = (z > -470 ? 8 : 12) + rng() * 6, h = (h0 + rng() * (h1 - h0)) * cl;
    if (clear(cx, w, zz)) {
      tower(styles[Math.floor(rng() * styles.length)], cx, zz - d / 2, w, d, base, h);
      if (z > -520) faces.push([x, w, zz, base, h]);   // near rows carry lamps and lit signs on their faces
    }
    x += w + gap * rng() * 2;
  }

  // Lamps, shop fronts and small signs on the near faces: the warm specks that make the far shore glitter. Their own
  // random stream, so the rest of the city does not move.
  const speck = rng32(seed + 191);
  for (const [x, w, z, base, h] of faces) for (let k = 0; k < 9; k++) {
    const c = speck(), m = c < 0.55 ? L.amber : c < 0.78 ? L.white : c < 0.86 ? L.red : null;
    if (!m) continue;
    const s = 0.26 + 0.26 * speck(), y = base + 1 + speck() ** 2.2 * (h - 3);
    B.prism(m, roof, B.rect(x + speck() * w, z + 0.25, s * (speck() < 0.2 ? 3.5 : 1), 0.2), y, y + s * 0.8);
  }

  // The low town glows without a break: lit shop floors and canopy strips along the first two rows.
  const low = rng32(seed + 523);
  const shop = [[0xffbe78, 0.6], [0xffe6c4, 0.45], [0xbfe4ff, 0.35], [0xff7a50, 0.4]].map(([hex, k], i) => new THREE.MeshStandardMaterial({ name: 'city.shopfront' + i, color: 0x101418, emissive: hex, emissiveIntensity: k }));
  for (const [x, w, z, base, h] of faces) {
    if (z < -470) continue;
    for (let y = base + 1.2; y < Math.min(base + h - 2, 13); y += 2.6 + 2 * low()) {
      for (let at = x + low() * 2; at < x + w - 1;) {
        const run = 0.8 + 3.2 * low() ** 2;
        if (low() < 0.35) B.prism(shop[Math.floor(low() ** 1.4 * 4)], roof, B.rect(at + run / 2, z + 0.3, Math.min(run, x + w - at), 0.2), y, y + 0.35 + 0.4 * low());
        at += run + 0.4 + 2 * low();
      }
    }
  }

  // ---------- waterfront: sea wall, promenade lamps, floodlights ----------
  B.prism(roof, roof, B.rect(40, shoreZ - 60, 1500, 120), -3, 1.6);
  for (let x = -600; x < 680; x += 2.6 + rng() * 3.8) {
    const c = rng(), y = 3.4 + rng() * 1.6, z = shoreZ - 1.5, s = 0.24 + 0.2 * rng();
    B.prism(c < 0.62 ? L.amber : L.white, roof, B.rect(x, z, s * 1.6, s), y, y + s * 1.3);
    if (rng() < 0.16) B.prism(c < 0.4 ? L.red : L.amber, roof, B.rect(x + 3, z - 3, 1 + 2.5 * rng(), 0.4), 2.3, 2.65);
  }
  for (const [px, warm] of [[752, 0], [1020, 0], [1131, 0], [1184, 0], [1274, 1], [497, 1], [505, 1], [68, 1], [688, 1], [943, 1], [870, 1], [90, 0], [340, 1]]) {
    const [x] = survey(px, 413, shoreZ), s = warm ? 0.7 : px > 1000 ? 1.15 : 0.7;   // the floodlights on the right
    B.prism(warm ? L.amber : L.white, roof, B.rect(x, shoreZ - 1, s * 1.3, s), 5, 5 + s);
    lights.push([x, shoreZ - 1, 9, warm ? [255, 150, 70] : [214, 234, 248], warm ? 0.16 : 0.34]);
  }
  // the brightest towers and floodlit piers lay their own columns on the water
  for (const [px, rgb, p] of [[312, [206, 232, 250], 0.2], [952, [190, 226, 250], 0.16], [1015, [235, 242, 255], 0.3], [1108, [235, 242, 255], 0.26], [1140, [220, 236, 255], 0.2], [1268, [255, 168, 80], 0.2], [430, [255, 176, 96], 0.12], [830, [255, 190, 120], 0.1], [250, [255, 160, 70], 0.12]]) {
    const [x] = survey(px, 413, shoreZ); lights.push([x, shoreZ - 2, 6, rgb, p]);
  }
  const [wx] = survey(567, 390, shoreZ); for (const dx of [-11, 0, 11]) lights.push([wx + dx, shoreZ - 1, 9, [255, 60, 50], 0.09]);   // the wheel
  const [rx] = survey(501, 410, shoreZ); B.prism(L.red, roof, B.rect(rx, shoreZ - 6, 7, 0.5), 4.5, 10);
  B.flush(group);
  return { lights, supertall: [S.x, S.h, sz], braced: [K.x, K.h, kz], material: F, glow: L, faces };
}

// ---------- hills: one height field, ridge lines at their surveyed bearings and distances ----------
const RIDGES = [   // [z, half-depth m, [[px, py] ...]]
  [-1500, 330, [[-420, 215], [-200, 190], [-60, 185], [0, 181], [60, 172], [125, 173], [165, 185], [190, 180], [235, 196], [300, 205], [350, 194], [400, 193], [450, 206], [520, 222], [640, 262], [760, 262], [800, 238], [850, 230], [890, 212], [925, 200], [960, 180], [1000, 168], [1060, 166], [1120, 160], [1175, 164], [1205, 178], [1230, 194], [1270, 207], [1320, 214], [1450, 205], [1700, 230]]],
  [-1130, 210, [[-420, 250], [-100, 236], [20, 226], [120, 232], [230, 240], [330, 246], [410, 226], [480, 200], [530, 190], [572, 190], [605, 197], [650, 206], [695, 224], [740, 252], [860, 275], [960, 258], [1030, 236], [1085, 213], [1130, 209], [1200, 209], [1240, 214], [1262, 238], [1330, 250], [1600, 240]]],
  [-860, 130, [[-420, 262], [-60, 246], [0, 241], [45, 239], [95, 252], [180, 264], [300, 290], [470, 292], [530, 268], [600, 246], [655, 236], [700, 226], [750, 226], [790, 240], [825, 255], [880, 263], [940, 272], [1010, 292], [1100, 300], [1200, 290], [1300, 280], [1600, 290]]],
];
export function buildHills(THREE, group) {
  const lines = RIDGES.map(([z, half, pts]) => [z, half, pts.map(([px, py]) => survey(px, py, z))]);
  const crest = (pts, x) => {
    if (x <= pts[0][0]) return pts[0][1];
    for (let i = 1; i < pts.length; i++) if (x < pts[i][0]) { const u = (x - pts[i - 1][0]) / (pts[i][0] - pts[i - 1][0]), s = u * u * (3 - 2 * u); return pts[i - 1][1] * (1 - s) + pts[i][1] * s; }
    return pts[pts.length - 1][1];
  };
  const NX = 420, Z0 = -600, Z1 = -1840, X0 = -1500, X1 = 1300, zs = [];
  for (let z = Z0; z >= Z1; z -= 14) zs.push(z);
  for (const [z] of lines) zs.push(z);
  zs.sort((a, b) => b - a);
  const height = (x, z) => {
    let h = 0;
    for (const [zr, half, pts] of lines) {
      const s = Math.abs(z - zr) / half, fall = Math.max(0, 1 - s) ** 1.25;
      if (!fall) continue;
      const spur = 1 + 0.5 * (1 - fall) * (fbm(x * 0.011, z * 0.004 + zr, 5, 3) - 0.5) * 2;   // spurs and gullies run down from the crest
      h = Math.max(h, crest(pts, x) * fall * spur);
    }
    return h + 10 * (fbm(x * 0.05, z * 0.05, 9, 3) - 0.5) * Math.min(1, h / 60) + 5 * (fbm(x * 0.21, z * 0.21, 13, 2) - 0.5);   // woods on the skyline
  };
  const pos = [], col = [], idx = [], W = NX + 1;
  for (const z of zs) for (let i = 0; i <= NX; i++) {
    const x = X0 + (X1 - X0) * i / NX; pos.push(x, height(x, z), z);
    const g = 0.6 + 0.8 * fbm(x * 0.03, z * 0.03, 21, 4); col.push(0.022 * g, 0.034 * g, 0.036 * g);
  }
  for (let j = 0; j + 1 < zs.length; j++) for (let i = 0; i < NX; i++) { const a = j * W + i, b = a + W; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ name: 'harbour.hills', vertexColors: true, roughness: 1, metalness: 0 }));
  m.name = 'harbour.hills'; group.add(m);
}
