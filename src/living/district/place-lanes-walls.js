// place-lanes-walls: the surface of the old walls in the lanes. Four 1024 maps made here, shared by plaster, stone and paper:
//   mask   r: broad noise (mean 0.5, sigma 1/6), gb: its slope, a: hairline cracks       lime  r: tone, gb: trowel relief, a: pits
//   brick  r: tone of each brick, gb: relief of the courses, a: mortar                   bills  eight printed bills, four scraps
// One shader puts them together from the position in the world, so nothing repeats and nothing has an outline: a limewash coat
// over render over brick, broken where noise says so, runs under everything that drips (K.stain), damp and moss at the foot.
// The baked lamplight carries its direction (`litDir`), so lamps graze over the relief and shine in the wet without Light objects.
import { texSize } from '../quality.js';
import { signFont } from './walking.js';
const HEADLESS = typeof document === 'undefined', FULL = 1024, N = texSize(FULL), W1 = N - 1, PX = N / FULL; // PX: lengths in texels are given for the full size

function rng32(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// tiling value noise, octaves given as [cells across, cells up, weight]
export function fbm(octaves, seed) {
  const out = new Float32Array(N * N), r = rng32(seed);
  for (const [px, py, w] of octaves) {
    const lat = Float32Array.from({ length: px * py }, () => (r() - 0.5) * w), row = new Float32Array(px + 1), X = new Uint16Array(N), F = new Float32Array(N);
    for (let x = 0; x < N; x++) { const u = x * px / N, i = Math.floor(u), f = u - i; X[x] = i; F[x] = f * f * (3 - 2 * f); }
    for (let y = 0; y < N; y++) {
      const v = y * py / N, j = Math.floor(v), f = v - j, g = f * f * (3 - 2 * f), a = j * px, b = ((j + 1) % py) * px;
      for (let i = 0; i < px; i++) row[i] = lat[a + i] + (lat[b + i] - lat[a + i]) * g; row[px] = row[0];
      for (let x = 0, o = y * N; x < N; x++, o++) { const p = row[X[x]]; out[o] += p + (row[X[x] + 1] - p) * F[x]; }
    }
  }
  return out;
}
const sigma = (f) => { let m = 0, s = 0; for (let i = 0; i < f.length; i += 7) m += f[i]; m /= Math.ceil(f.length / 7); for (let i = 0; i < f.length; i += 7) s += (f[i] - m) ** 2; return [m, Math.sqrt(s / Math.ceil(f.length / 7))]; };
function unit(f) { const [m, s] = sigma(f), k = 1 / (6 * s); for (let i = 0; i < f.length; i++) f[i] = Math.min(1, Math.max(0, 0.5 + (f[i] - m) * k)); return f; }
// pack r and a as given, gb = slope of h; `steep`: the slope per texel that fills the range (default: 3 sigma)
function pack(r, h, a, steep) {
  const d = new Uint8Array(N * N * 4), gx = new Float32Array(N * N), gy = new Float32Array(N * N);
  for (let y = 0, o = 0; y < N; y++) { const u = ((y + 1) & W1) * N, v = ((y - 1) & W1) * N; for (let x = 0; x < N; x++, o++) { gx[o] = (h[y * N + ((x + 1) & W1)] - h[y * N + ((x - 1) & W1)]) / 2; gy[o] = (h[u + x] - h[v + x]) / 2; } }
  const k = 127 / (steep ?? 3 * Math.max(sigma(gx)[1], sigma(gy)[1]));
  for (let i = 0, o = 0; i < N * N; i++, o += 4) { d[o] = r[i] * 255; d[o + 1] = Math.min(255, Math.max(0, 127.5 + gx[i] * k)); d[o + 2] = Math.min(255, Math.max(0, 127.5 + gy[i] * k)); d[o + 3] = a[i] * 255; }
  return d;
}
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function makeMaps() {
  // mask: warped, so that its contours are ragged like broken plaster and not like clouds
  const raw = fbm([[5, 5, 1], [11, 11, 0.62], [23, 23, 0.4], [47, 47, 0.26], [96, 96, 0.17], [200, 200, 0.1]], 11), wx = fbm([[9, 9, 1], [31, 31, 0.45], [90, 90, 0.2]], 12), wy = fbm([[9, 9, 1], [31, 31, 0.45], [90, 90, 0.2]], 13), f = new Float32Array(N * N), cr = new Float32Array(N * N);
  for (let y = 0, o = 0; y < N; y++) for (let x = 0; x < N; x++, o++) {
    const u = x + wx[o] * 62 * PX + N, v = y + wy[o] * 62 * PX + N, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, p = (j & W1) * N, q = ((j + 1) & W1) * N, i0 = i & W1, i1 = (i + 1) & W1;
    f[o] = (raw[p + i0] * (1 - a) + raw[p + i1] * a) * (1 - b) + (raw[q + i0] * (1 - a) + raw[q + i1] * a) * b;
    const c = Math.abs(wx[o] - wy[(o + 5000) % (N * N)] * 0.6 + 0.03); cr[o] = 1 - sm(0.0015, 0.007, c); // zero lines of a field: long wandering hairlines
  }
  unit(f); const mask = pack(f, f, cr);
  // limewash: brushed and trowelled in all directions, grit, pits
  const t1 = fbm([[7, 31, 0.32], [17, 70, 0.2], [34, 13, 0.5], [83, 26, 0.3], [44, 48, 0.4]], 21), grit = fbm([[128, 128, 0.7], [256, 256, 0.8]], 22), tone = fbm([[4, 4, 1], [9, 9, 0.8], [21, 21, 0.6], [60, 60, 0.5], [170, 170, 0.5]], 23), h = new Float32Array(N * N), pit = new Float32Array(N * N);
  for (let i = 0; i < N * N; i++) { pit[i] = sm(0.47, 0.6, grit[i]) * sm(-0.1, 0.4, tone[i]); h[i] = t1[i] * 1.6 + tone[i] * 0.9 + grit[i] * 0.45 - pit[i] * 1.2; }
  const lime = pack(unit(tone), h, pit);
  // brick: 8 x 28 to the tile of 2 m, worn arrises, sunk mortar
  const r = rng32(31), g2 = fbm([[60, 60, 0.7], [140, 140, 0.7], [256, 256, 0.6]], 32), edge = fbm([[40, 40, 1], [100, 100, 0.7]], 33), bt = new Float32Array(N * N), bh = new Float32Array(N * N), mo = new Float32Array(N * N), B = Array.from({ length: 28 * 8 }, () => [r(), r() - 0.5, r() - 0.5]);
  for (let y = 0, o = 0; y < N; y++) { const v = y * 28 / N, j = Math.floor(v), dv = Math.min(v - j, j + 1 - v) * FULL / 28; for (let x = 0; x < N; x++, o++) {
    const u = x * 8 / N + (j & 1) * 0.5, i = Math.floor(u), du = Math.min(u - i, i + 1 - u) * FULL / 8, [tn, ax, ay] = B[j * 8 + (i & 7)], k = sm(1.5, 7.5, Math.min(du, dv) + edge[o] * 5);
    mo[o] = 1 - k; bt[o] = Math.min(1, Math.max(0, 0.14 + tn * 0.62 + g2[o] * 0.4 * k)); bh[o] = k * (3.2 + (u - i - 0.5) * ax * 3 + (v - j - 0.5) * ay * 2.4) + g2[o] * 1.6;
  } }
  return { mask, lime, brick: pack(bt, bh, mo, 0.75) };
}

const texOf = (THREE, data) => { const t = new THREE.DataTexture(data, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t; };
export function wallMaps(THREE) {
  if (HEADLESS) return null;
  const m = makeMaps(); return { wMask: { value: texOf(THREE, m.mask) }, wLime: { value: texOf(THREE, m.lime) }, wBrick: { value: texOf(THREE, m.brick) } };
}

const VARY = 'varying vec3 vLit; varying vec3 vLd; varying vec3 vWear; varying vec3 vWp; varying vec3 vNw;';
const HEAD = `${VARY}
uniform sampler2D wMask, wLime, wBrick; vec3 gN; float gWet, gRough;
vec2 slope(vec4 t) { return t.gb * 2.0 - 1.0; }`;
const FRAME = `
  vec3 wN = normalize(vNw), wA = abs(wN), wT, wB; vec2 wq; float flat_ = step(0.7, wA.y);
  if (flat_ > 0.5) { wq = vWp.xz; wT = vec3(1.0, 0.0, 0.0); wB = vec3(0.0, 0.0, 1.0); }
  else if (wA.x > wA.z) { wq = vWp.zy; wT = vec3(0.0, 0.0, 1.0); wB = vec3(0.0, 1.0, 0.0); } else { wq = vWp.xy; wT = vec3(1.0, 0.0, 0.0); wB = vec3(0.0, 1.0, 0.0); }
  float wy = vWp.y - 0.15; vec2 G = vec2(0.0);
  vec4 m1 = texture2D(wMask, wq / 5.3), m2 = texture2D(wMask, wq / 1.73 + vec2(0.37, 0.61)); float m0 = texture2D(wMask, wq / 13.0 + 0.2).r;
  float rn = texture2D(wMask, vec2(wq.x / 2.3 + 0.11, wq.y / 27.0)).r * 0.7 + texture2D(wMask, vec2(wq.x / 0.61, wq.y / 19.0 + 0.5)).r * 0.3;
  float foot = (1.0 - smoothstep(0.05, 0.35 + 1.1 * m0, wy + 0.5 * (m2.r - 0.5))) * (1.0 - flat_);
  float run = smoothstep(0.45, 0.66, rn + 0.16 * vWear.x) * min(1.0, 0.22 + 0.95 * vWear.x) * (1.0 - flat_), rust = vWear.y * smoothstep(0.4, 0.6, rn);`;
const TAIL = `
  col *= mix(vec3(1.0), vec3(0.36, 0.36, 0.31), run * 0.85); col = mix(col, col * vec3(0.72, 0.36, 0.17), rust);
  col *= 1.0 + 0.45 * foot * (1.0 - foot);                                                         // salts at the tide mark
  col = mix(col, col * vec3(0.30, 0.31, 0.27), foot * 0.92); col = mix(col, vec3(0.045, 0.062, 0.028), foot * smoothstep(0.5, 0.68, m2.r) * 0.6);
  gWet = clamp(0.1 + 0.75 * foot + 0.55 * run, 0.0, 1.0); gRough = mix(0.86, 0.3, gWet);
  gN = normalize(wN - wT * G.x - wB * G.y); diffuseColor.rgb = col;`;
const COAT = {
  wall: `
  vec4 li = texture2D(wLime, wq / 2.4);
  float f = m1.r * 0.62 + m2.r * 0.38, th = 0.75 - 0.30 * vWear.z - 0.07 * (1.0 - smoothstep(0.1, 0.8, wy)) + 0.2 * flat_;
  float U = smoothstep(th, th + 0.012, f), K = smoothstep(th + 0.042, th + 0.058, f + (m2.r - 0.5) * 0.1);
  vec2 df = slope(m1) * 0.35 + slope(m2) * 0.65; df /= length(df) + 0.12;
  float lip = 4.0 * U * (1.0 - U), lip2 = 4.0 * K * (1.0 - K);
  vec3 coat = vColor.rgb * mix(0.72, 1.2, m0) * (0.74 + 0.52 * li.r);
  float old = smoothstep(0.40, 0.385, m1.r * 0.3 + m2.r * 0.7); coat = mix(coat, vec3(dot(coat, vec3(0.34))) * vec3(1.16, 1.12, 0.98), old * 0.6); // an older coat showing
  coat *= 1.0 - 0.62 * m1.a * smoothstep(0.42, 0.58, m0 * 0.4 + m2.r * 0.6) - 0.25 * li.a;
  vec3 col = coat;
  col = mix(col, vec3(0.255, 0.23, 0.19) * (0.62 + 0.75 * li.r), U);
  vec4 br = texture2D(wBrick, wq / 2.0);
  col = mix(col, mix(mix(vec3(0.095, 0.052, 0.04), vec3(0.235, 0.118, 0.08), br.r), vec3(0.21, 0.195, 0.165), br.a), K);
  col *= 1.0 - 0.4 * lip - 0.35 * lip2;
  G = slope(li) * mix(0.2, 0.5, U) * (1.0 - K) + slope(br) * 0.75 * K - df * (lip * 0.95 + lip2 * 0.7);`,
  stone: `
  vec4 li = texture2D(wLime, wq / 1.9); vec3 col = diffuseColor.rgb * mix(0.7, 1.15, m0) * (0.72 + 0.56 * li.r) * (1.0 - 0.35 * li.a);
  vec2 jp = wq / vec2(0.8, 0.4); jp.x -= 0.5 * (1.0 - mod(floor(jp.y), 2.0)); vec2 jf = fract(jp), je = min(jf, 1.0 - jf) * vec2(0.8, 0.4); je = 1.0 - smoothstep(0.004, 0.028, je + (m2.r - 0.5) * 0.02);
  G = slope(li) * 0.5 + je * sign(0.5 - jf) * 0.8;`,
  paper: `
  vec3 col = diffuseColor.rgb * mix(0.62, 1.0, m0) * (0.75 + 0.45 * m2.r); G = slope(m2) * 0.34 + vec2(slope(m1).x * 0.3, 0.0); run *= 0.8; foot *= 0.6;`,
};
const LAMP = `
  { float cn = length(vLd); vec3 L = vLd / max(cn, 1e-3), V = normalize(cameraPosition - vWp), wNN = normalize(vNw);
    float a = max(dot(gN, L), 0.0), b = max(dot(wNN, L), 0.0), graze = clamp((a + 0.07) / (b + 0.07), 0.15, 2.1);
    totalEmissiveRadiance += diffuseColor.rgb * vLit * mix(1.0, graze, smoothstep(0.0, 0.7, cn));
    vec3 H = normalize(L + V); float nh = max(dot(gN, H), 0.0), nv = max(dot(gN, V), 0.0), fr = 0.05 + 0.55 * pow(1.0 - nv, 4.0), sh = mix(10.0, 60.0, gWet);
    totalEmissiveRadiance += vLit * min(1.0, a * 5.0) * pow(nh, sh) * fr * gWet * 1.5 * cn; }`;

// m: a MeshStandardMaterial with vertex colours. kind: wall | stone | paper
export function wallMaterial(m, kind, maps) {
  m.userData.lit = m.userData.wall = true;
  if (!maps) return m;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, maps);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec3 lit; attribute vec3 litDir; attribute vec3 wear;\n${VARY}`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLit = lit; vLd = litDir; vWear = wear; vWp = (modelMatrix * vec4(position, 1.0)).xyz; vNw = mat3(modelMatrix) * normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${HEAD}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${FRAME}${COAT[kind]}${TAIL}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = gRough;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize((viewMatrix * vec4(gN, 0.0)).xyz);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${LAMP}`);
  };
  m.customProgramCacheKey = () => `lanes.wall.${kind}`;
  return m;
}

// Where the baked light comes from at every vertex (length: how much it agrees on one direction), and the wear there:
// x dark runs, y rust, z plaster coming off. stains: [x, y, z, half width, length, dark, rust]; bares: [x, y, z, rx, ry, amount]
export function bakeWalls(b, lamps, stains, bares) {
  const n = b.p.length / 3, dir = new Float32Array(n * 3), wear = new Float32Array(n * 3), seen = new Map(), S = 6;
  const grid = (rows) => { const c = new Map(); for (const l of rows) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const k = (Math.floor(l[0] / S) + i) * 1000 + Math.floor(l[2] / S) + j; (c.get(k) ?? c.set(k, []).get(k)).push(l); } return c; }, gl = grid(lamps), gs = grid(stains), gb = grid(bares);
  for (let i = 0; i < n; i++) {
    const x = b.p[i * 3], y = b.p[i * 3 + 1], z = b.p[i * 3 + 2], id = `${x.toFixed(3)},${y.toFixed(3)},${z.toFixed(3)}`, was = seen.get(id);
    if (was !== undefined) { for (let k = 0; k < 3; k++) { dir[i * 3 + k] = dir[was * 3 + k]; wear[i * 3 + k] = wear[was * 3 + k]; } continue; }
    seen.set(id, i); const cell = Math.floor(x / S) * 1000 + Math.floor(z / S); let sx = 0, sy = 0, sz = 0, sw = 0;
    for (const [lx, ly, lz, r, g, bl, R] of gl.get(cell) ?? []) { const dx = lx - x, dy = ly - y, dz = lz - z, d2 = dx * dx + dy * dy + dz * dz; if (d2 >= R * R) continue; const d = Math.sqrt(d2) + 1e-4, w = (r + g + bl) * (1 - d2 / (R * R)) ** 2 * Math.min(2.2, 1 / (0.35 + 0.55 * d2)); sx += dx / d * w; sy += dy / d * w; sz += dz / d * w; sw += w; }
    if (sw > 0) { dir[i * 3] = sx / sw; dir[i * 3 + 1] = sy / sw; dir[i * 3 + 2] = sz / sw; }
    let a = 0, u = 0, e = 0;
    for (const [px, py, pz, w, len, dark, rust] of gs.get(cell) ?? []) { const q = Math.hypot(px - x, pz - z); if (q >= w || y > py + 0.25 || y < py - len) continue; const k = (1 - q / w) * Math.min(1, 1.25 * (1 - (py - y) / len)); a += dark * k; u += rust * k; }
    for (const [px, py, pz, rx, ry, k] of gb.get(cell) ?? []) { const q = Math.hypot(Math.hypot(px - x, pz - z) / rx, (py - y) / ry); if (q < 1) e = Math.max(e, k * (1 - q * q)); }
    wear[i * 3] = Math.min(1, a); wear[i * 3 + 1] = Math.min(0.9, u); wear[i * 3 + 2] = e;
  }
  return { dir, wear };
}

// ---------- the bills: 1024 x 1024, two rows of four at 256 x 384, below them four cells of scraps at 256 x 256 ----------
export const BILL = (i) => (i < 8 ? [(i % 4) * 0.25, 1 - (Math.floor(i / 4) + 1) * 0.375, (i % 4 + 1) * 0.25, 1 - Math.floor(i / 4) * 0.375] : [(i - 8) * 0.25, 0, (i - 7) * 0.25, 0.25]).map((v, k) => v + (k < 2 ? 0.003 : -0.003));
const FAM = '"WingKeeSign","Noto Sans CJK TC",Arial,sans-serif', SERIF = 'Georgia,"Times New Roman",serif';
// a sheet torn along noise: long bites from the edges, a corner gone
function tear(c, w, h, r, bite) {
  const p = [], g = 5, per = 2 * (w + h), k = Array.from({ length: 9 }, () => [r() * per, 10 + r() * 46, r() * r() * bite]), cut = r() < 0.75 ? [w, w + h, 2 * w + h, 0][r() * 4 | 0] : -1e3, cl = 16 + r() * bite * 1.6;
  let j = 0;
  for (let s = 0; s < per; s += 5) {
    let d = g; j += (r() - 0.5) * 2.4; j *= 0.86; d += Math.abs(j);
    for (const [a, b, e] of k) { const q = Math.abs(((s - a + per * 1.5) % per) - per / 2); if (q < b) d += e * (1 - q / b) ** 0.7; }
    const q = Math.abs(((s - cut + per * 1.5) % per) - per / 2); if (cut > -1 && q < cl) d += (cl - q) * 0.75;
    p.push(s < w ? [s, d] : s < w + h ? [w - d, s - w] : s < 2 * w + h ? [2 * w + h - s, h - d] : [d, per - s]);
  }
  c.beginPath(); p.forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo'](Math.min(w - 3, Math.max(3, x)), Math.min(h - 3, Math.max(3, y)))); c.closePath();
}
const RED = '#8a2c1e', INK = '#26221d', TEAL = '#2c5552', CREAM = '#d9cba6';
const DRAW = [
  // tea: a caddy on a sunburst
  (c, w, h, T) => { c.fillStyle = '#cbb688'; c.fillRect(0, 0, w, h); c.fillStyle = '#b77747'; for (let i = 0; i < 24; i += 2) { const a = i * Math.PI / 12; c.beginPath(); c.moveTo(w / 2, h * 0.42); c.arc(w / 2, h * 0.42, h, a, a + Math.PI / 12); c.fill(); }
    c.fillStyle = TEAL; c.beginPath(); c.roundRect(w * 0.29, h * 0.24, w * 0.42, h * 0.38, 8); c.fill(); c.fillRect(w * 0.36, h * 0.17, w * 0.28, h * 0.08); c.fillStyle = CREAM; c.beginPath(); c.ellipse(w / 2, h * 0.43, w * 0.15, h * 0.12, 0, 0, 7); c.fill(); T('茶', 0.5, 0.435, 58, RED); c.fillStyle = 'rgba(255,240,200,0.22)'; c.fillRect(w * 0.32, h * 0.25, 8, h * 0.36);
    c.fillStyle = RED; c.fillRect(0, h * 0.74, w, h * 0.26); T('蓮香茶', 0.5, 0.825, 52, CREAM); T('FINE TEAS · EST. 1928', 0.5, 0.93, 15, CREAM, SERIF); },
  // the night boat
  (c, w, h, T) => { c.fillStyle = CREAM; c.fillRect(0, 0, w, h); const s = c.createLinearGradient(0, 0, 0, h * 0.62); s.addColorStop(0, '#28444f'); s.addColorStop(1, '#b98a5a'); c.fillStyle = s; c.fillRect(14, 14, w - 28, h * 0.6); c.fillStyle = '#e8d49a'; c.beginPath(); c.arc(w * 0.72, h * 0.2, 24, 0, 7); c.fill();
    c.fillStyle = '#1d2f36'; c.fillRect(14, h * 0.5, w - 28, h * 0.14); c.fillStyle = '#15130f'; c.beginPath(); c.moveTo(w * 0.1, h * 0.42); c.lineTo(w * 0.93, h * 0.4); c.lineTo(w * 0.82, h * 0.54); c.lineTo(w * 0.17, h * 0.54); c.fill(); c.fillStyle = '#dccfae'; c.fillRect(w * 0.24, h * 0.345, w * 0.5, h * 0.065); c.fillRect(w * 0.3, h * 0.295, w * 0.34, h * 0.045); c.fillStyle = '#15130f'; for (let i = 0; i < 9; i++) c.fillRect(w * 0.27 + i * 13, h * 0.365, 6, 7);
    for (const u of [0.38, 0.52]) { c.fillStyle = RED; c.fillRect(w * u, h * 0.19, 19, h * 0.11); c.fillStyle = INK; c.fillRect(w * u, h * 0.19, 19, 9); } c.fillStyle = 'rgba(30,26,22,0.35)'; for (let i = 0; i < 6; i++) { c.beginPath(); c.arc(w * 0.38 - i * 13, h * 0.17 - i * 3, 9 + i * 3, 0, 7); c.fill(); }
    T('海景輪', 0.5, 0.75, 54, RED); T('NIGHT BOAT', 0.5, 0.865, 28, INK, SERIF); T('DAILY 9 P.M. · 五號', 0.5, 0.94, 16, INK); },
  // a sale notice set in columns
  (c, w, h, T) => { c.fillStyle = '#c98c74'; c.fillRect(0, 0, w, h); c.strokeStyle = INK; c.lineWidth = 5; c.strokeRect(14, 14, w - 28, h - 28); c.lineWidth = 1.5; c.strokeRect(21, 21, w - 42, h - 42); [...'大平賣'].forEach((q, i) => T(q, 0.73, 0.2 + i * 0.23, 84, INK));
    const t = [...'新記菜油香茶米酒大場各國貨票五地日日平安']; for (let k = 0; k < 3; k++) for (let i = 0; i < 11 - k * 2; i++) T(t[(k * 9 + i) % t.length], 0.45 - k * 0.14, 0.14 + i * 0.068, 22, INK); T('SALE', 0.24, 0.9, 30, INK, SERIF); },
  // rice wine: a jar
  (c, w, h, T) => { c.fillStyle = '#93402a'; c.fillRect(0, 0, w, h); c.fillStyle = '#d3bf8b'; c.fillRect(12, 12, w - 24, h - 24); c.fillStyle = '#7b3324'; c.fillRect(24, 24, w - 48, h * 0.62); c.fillStyle = '#3a2618'; c.beginPath(); c.ellipse(w / 2, h * 0.42, w * 0.25, h * 0.17, 0, 0, 7); c.fill(); c.fillRect(w * 0.36, h * 0.2, w * 0.28, h * 0.12); c.fillStyle = '#c9b487'; c.fillRect(w * 0.33, h * 0.16, w * 0.34, h * 0.06);
    c.save(); c.translate(w / 2, h * 0.42); c.rotate(Math.PI / 4); c.fillStyle = '#c0492f'; c.fillRect(-38, -38, 76, 76); c.restore(); T('酒', 0.5, 0.425, 58, CREAM); T('珠記米酒', 0.5, 0.78, 52, RED); T('AGED THREE YEARS', 0.5, 0.905, 17, INK, SERIF); },
  // a dance hall
  (c, w, h, T) => { c.fillStyle = '#1e3b45'; c.fillRect(0, 0, w, h); c.fillStyle = '#d2b566'; c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? 36 : 88; c[i ? 'lineTo' : 'moveTo'](w / 2 + Math.cos(a) * q, h * 0.33 + Math.sin(a) * q); } c.fill();
    c.fillStyle = '#122229'; for (const [e, y] of [[-1, 0.27], [1, 0.285]]) { c.beginPath(); c.arc(w / 2 + e * 11, h * y, 9, 0, 7); c.fill(); c.beginPath(); c.moveTo(w / 2 + e * 3, h * 0.31); c.lineTo(w / 2 + e * 20, h * 0.31); c.lineTo(w / 2 + e * (e > 0 ? 38 : 18), h * 0.5); c.lineTo(w / 2 + e * 4, h * 0.5); c.fill(); } c.lineWidth = 5; c.strokeStyle = '#122229'; c.beginPath(); c.moveTo(w / 2 + 14, h * 0.325); c.lineTo(w / 2 + 44, h * 0.27); c.stroke();
    T('銀星', 0.5, 0.65, 66, '#d2b566'); T('SILVER STAR', 0.5, 0.775, 29, CREAM, SERIF); T('DANCING NIGHTLY', 0.5, 0.855, 19, CREAM, SERIF); T('SAT. TILL 2 A.M.', 0.5, 0.92, 15, '#d2b566', SERIF); },
  // boxing night
  (c, w, h, T) => { c.fillStyle = '#c8b27c'; c.fillRect(0, 0, w, h); c.fillStyle = RED; c.fillRect(0, 0, w, h * 0.21); T('GRAND BOUT', 0.5, 0.11, 34, CREAM, SERIF); for (const [e, col] of [[-1, '#8f2414'], [1, '#17403d']]) { c.save(); c.translate(w / 2 + e * 54, h * 0.41); c.scale(-e, 1); c.rotate(0.25); c.fillStyle = col; c.beginPath(); c.roundRect(-44, -36, 82, 66, 28); c.fill(); c.beginPath(); c.ellipse(-4, 24, 26, 13, 0.2, 0, 7); c.fill(); c.fillStyle = CREAM; c.fillRect(-62, -26, 20, 48); c.restore(); } T('大', 0.16, 0.65, 56, INK); T('vs', 0.5, 0.65, 40, RED, SERIF); T('華', 0.84, 0.65, 56, INK); c.fillStyle = INK; c.fillRect(20, h * 0.75, w - 40, 3); T('TEN ROUNDS · FRI. 8 P.M.', 0.5, 0.81, 16, INK, SERIF); T('票 1.50 · 3.00', 0.5, 0.905, 27, RED); },
  // a room to let, written by hand, with tabs to tear off
  (c, w, h, T) => { c.fillStyle = '#d6d0bc'; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(60,90,120,0.25)'; for (let i = 0; i < 12; i++) c.fillRect(0, 40 + i * 25, w, 1.5); T('ROOM TO LET', 0.5, 0.13, 32, '#2a3448', SERIF); T('旅館', 0.5, 0.32, 70, '#2a3448'); T('2nd floor, back', 0.5, 0.48, 23, '#2a3448', SERIF); T('quiet · water laid on', 0.5, 0.56, 21, '#2a3448', SERIF); T('no cooking', 0.5, 0.64, 21, RED, SERIF);
    for (let i = 0; i < 8; i++) { const gone = [1, 2, 5].includes(i); if (gone) c.clearRect(i * w / 8, h * 0.78, w / 8, h); else { c.strokeStyle = INK; c.lineWidth = 1.5; c.strokeRect(i * w / 8, h * 0.78, w / 8, h * 0.22); c.save(); c.translate((i + 0.5) * w / 8, h * 0.88); c.rotate(-Math.PI / 2); c.fillStyle = '#2a3448'; c.font = `15px ${SERIF}`; c.textAlign = 'center'; c.fillText('ask within', 0, 4); c.restore(); } } },
  // lamps
  (c, w, h, T) => { c.fillStyle = '#b99a4e'; c.fillRect(0, 0, w, h); c.fillStyle = TEAL; c.fillRect(12, 12, w - 24, h * 0.62); c.strokeStyle = '#d9bd6a'; c.lineWidth = 5; for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8; c.beginPath(); c.moveTo(w / 2 + Math.cos(a) * 74, h * 0.31 + Math.sin(a) * 74); c.lineTo(w / 2 + Math.cos(a) * 104, h * 0.31 + Math.sin(a) * 104); c.stroke(); } c.fillStyle = '#ead9a0'; c.beginPath(); c.arc(w / 2, h * 0.29, 48, 0, 7); c.fill(); c.fillRect(w / 2 - 24, h * 0.36, 48, 34); c.fillStyle = INK; c.fillRect(w / 2 - 21, h * 0.45, 42, 32); c.strokeStyle = RED; c.lineWidth = 3; c.beginPath(); c.moveTo(w / 2 - 16, h * 0.36); c.lineTo(w / 2 - 14, h * 0.27); c.lineTo(w / 2, h * 0.31); c.lineTo(w / 2 + 14, h * 0.27); c.lineTo(w / 2 + 16, h * 0.36); c.stroke();
    T('明華電行', 0.5, 0.76, 52, INK); T('BRIGHT HOME LAMPS', 0.5, 0.875, 18, INK, SERIF); T('25 · 40 · 60 WATT', 0.5, 0.935, 16, RED, SERIF); },
];
export function billsTexture(THREE) {
  if (HEADLESS) return null;
  const cv = document.createElement('canvas'); cv.width = cv.height = Math.max(N, FULL / 2); const c = cv.getContext('2d'), tmp = document.createElement('canvas'); tmp.width = 256; tmp.height = 384; const x = tmp.getContext('2d');
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  c.scale(cv.width / FULL, cv.width / FULL);
  const age = (w, h, r) => { // sun, damp, paste showing through, folds, scuffs
    x.globalCompositeOperation = 'source-atop'; x.fillStyle = 'rgba(168,152,116,0.3)'; x.fillRect(0, 0, w, h);
    for (let k = 0; k < 26; k++) { const u = r() * w, v = r() * h, q = 14 + r() * 70, g = x.createRadialGradient(u, v, 0, u, v, q), t = r() < 0.6 ? '66,52,32' : '214,200,166'; g.addColorStop(0, `rgba(${t},0.2)`); g.addColorStop(0.8, `rgba(${t},0.15)`); g.addColorStop(1, `rgba(${t},0)`); x.fillStyle = g; x.fillRect(u - q, v - q, 2 * q, 2 * q); }
    for (let k = 0; k < 60; k++) { x.fillStyle = `rgba(206,192,160,${0.15 + r() * 0.4})`; x.fillRect(r() * w, r() * h, 1 + r() * 9, 1 + r() * 2); }
    for (const [a, b, d, e] of [[0, 0.5, 1, 0.5], [0, 0.25, 1, 0.255], [0.5, 0, 0.5, 1]]) { x.strokeStyle = 'rgba(50,40,28,0.3)'; x.lineWidth = 1.2; x.beginPath(); x.moveTo(a * w, b * h); x.lineTo(d * w, e * h); x.stroke(); x.strokeStyle = 'rgba(240,228,196,0.13)'; x.beginPath(); x.moveTo(a * w + 1.5, b * h + 1.5); x.lineTo(d * w + 1.5, e * h + 1.5); x.stroke(); }
    x.globalCompositeOperation = 'source-over';
  };
  const cell = (i, w, h, r, bite, draw) => {
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, 256, 384); x.save(); tear(x, w, h, r, bite); x.save(); x.clip(); draw(); age(w, h, r); x.restore(); x.strokeStyle = 'rgba(222,212,184,0.75)'; x.lineWidth = 2.6; x.stroke(); x.restore(); // the torn edge shows the white of the paper
    const px = i < 8 ? (i % 4) * 256 : (i - 8) * 256, py = i < 8 ? Math.floor(i / 4) * 384 : 768; c.clearRect(px, py, 256, i < 8 ? 384 : 256); c.drawImage(tmp, 0, 0, w, h, px, py, w, h);
  };
  const text = (w, h) => (s, u, v, px, col, fam = FAM) => { x.fillStyle = col; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `700 ${px}px ${fam}`; x.fillText(s, u * w, v * h, w * 0.9); };
  const all = () => {
    DRAW.forEach((d, i) => cell(i, 256, 384, rng32(700 + i), [26, 40, 60, 30, 52, 34, 14, 46][i], () => d(x, 256, 384, text(256, 384))));
    for (let i = 0; i < 4; i++) { const r = rng32(800 + i); cell(8 + i, 256, 256, r, 118, () => { x.save(); x.translate(-20 * i, -70 - 30 * i); x.scale(1.25, 1.25); DRAW[(i * 3 + 2) % 8](x, 256, 384, text(256, 384)); x.restore(); x.fillStyle = `rgba(${[150, 128, 160, 140][i]},${[136, 118, 148, 122][i]},104,0.62)`; x.fillRect(0, 0, 256, 256); }); }
    tex.needsUpdate = true;
  };
  all(); if (!signFont.in && typeof FontFace !== 'undefined') new FontFace('WingKeeSign', `url(${new URL('../assets/fonts/wk-sign.woff2', import.meta.url).href})`).load().then((f) => { document.fonts.add(f); all(); }, () => {});
  return tex;
}
