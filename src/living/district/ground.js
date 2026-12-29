// Ground of the crossing district: asphalt with repairs and tar, worn paint, paving, kerb stones, gutters, ironwork, litter.
// Geometry here is shared by the walking view and the film. Surfaces differ: the film shades by world position
// (sandbox/living/look_surfaces.py); the walking view gets tiling textures made in code, on the first drawn frame only,
// so a headless build (record.mjs, tests, the .glb export) never pays for them.
// Heights: asphalt 0, paint 0.006, sidewalk 0.15. Nothing here is a collider, and nothing stands in a walking area.

import { WALKING } from './walking.js';
import { PUDDLE_GLSL, WET_NOW } from './wet-streaks.js';
import { texSize, Q } from '../quality.js';

const SW = 0.15, PAINT_Y = 0.006;

function rngFor(seed, name) { // same scheme as crossing.js, own streams: the district's stream must not move
  let h = 2166136261;
  for (const c of `${seed}:${name}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------- tiling textures (walking view)
const hash = (x, y, s) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const mod = (a, n) => ((a % n) + n) % n;
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function vnoise(u, v, p, s) { // periodic value noise, p cells across the tile, u and v in 0..1
  const x = u * p, y = v * p, i = Math.floor(x), j = Math.floor(y), f = sstep(0, 1, x - i), g = sstep(0, 1, y - j);
  const a = hash(mod(i, p), mod(j, p), s), b = hash(mod(i + 1, p), mod(j, p), s), c = hash(mod(i, p), mod(j + 1, p), s), d = hash(mod(i + 1, p), mod(j + 1, p), s);
  return a + (b - a) * f + (c - a) * g + (a - b - c + d) * f * g;
}
const fbm = (u, v, p, s, n = 4) => { let a = 0, w = 0.5, t = 0; for (let k = 0; k < n; k++) { a += w * vnoise(u, v, p << k, s + k); t += w; w *= 0.5; } return a / t; };

// f(u, v) -> [height m, albedo 0..1, roughness 0..1, optional warm tint]; returns { map, normalMap, roughnessMap }
function surface(THREE, N, tile, f) {
  const H = new Float32Array(N * N), col = new Uint8Array(N * N * 4), rgh = new Uint8Array(N * N * 4), nrm = new Uint8Array(N * N * 4);
  for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) {
    const [h, a, r, warm = 0] = f((x + 0.5) / N, (y + 0.5) / N);
    H[i] = h;
    const g = 255 * Math.min(1, Math.max(0, a));
    col.set([Math.min(255, g * (1 + warm)), g, g * (1 - warm), 255], i * 4);
    rgh.set([255, 255 * r, 0, 255], i * 4);
  }
  const k = N / tile / 2;
  for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) {
    const dx = (H[y * N + mod(x + 1, N)] - H[y * N + mod(x - 1, N)]) * k, dy = (H[mod(y + 1, N) * N + x] - H[mod(y - 1, N) * N + x]) * k;
    const l = 1 / Math.hypot(dx, dy, 1);
    nrm.set([127.5 - 127.5 * dx * l, 127.5 - 127.5 * dy * l, 127.5 + 127.5 * l, 255], i * 4);
  }
  const tex = (data) => {
    const t = new THREE.DataTexture(data, N, N);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = Math.min(8, Q.aniso); t.generateMipmaps = true;
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.needsUpdate = true; return t;
  };
  return { map: tex(col), normalMap: tex(nrm), roughnessMap: tex(rgh) };
}

function stones(u, v, cells, s) { // nearest stone of a jittered grid: [dome 0..1, tone 0..1]
  const x = u * cells, y = v * cells, i = Math.floor(x), j = Math.floor(y);
  let best = 9, tone = 0;
  for (let b = j - 1; b <= j + 1; b++) for (let a = i - 1; a <= i + 1; a++) {
    const p = mod(a, cells), q = mod(b, cells), size = 0.75 + 0.5 * hash(p, q, s + 2);
    const d = Math.hypot(x - a - 0.15 - 0.7 * hash(p, q, s), y - b - 0.15 - 0.7 * hash(p, q, s + 1)) / size;
    if (d < best) { best = d; tone = hash(p, q, s + 3); }
  }
  return [Math.max(0, 1 - best * best * 2.2), tone];
}
const TILE = { road: 2.56, paving: 2.4, stone: 1.8, tactile: 0.6, setts: 1.6 }; // metres per texture
const SURFACES = {
  road: (T) => surface(T, texSize(1024), TILE.road, (u, v) => {
    const [d, tone] = stones(u, v, 256, 11), wear = fbm(u, v, 5, 31);
    return [d * 0.0022, 0.5 + d * (0.16 + 0.42 * tone * tone) + (wear - 0.5) * 0.3, 0.72 - 0.25 * d + (wear - 0.5) * 0.3];
  }),
  paving: (T) => surface(T, texSize(1024), TILE.paving, (u, v) => { // 40 x 20 cm concrete pavers, half bond
    const row = Math.floor(v * 12), x = u * 6 + (row % 2) * 0.5, c = mod(Math.floor(x), 6);
    const fx = x - Math.floor(x), fy = v * 12 - row, n = fbm(u, v, 32, 5);
    const e = Math.min(Math.min(fx, 1 - fx) * 0.4, Math.min(fy, 1 - fy) * 0.2) - (WALKING ? 0.0022 : 0.0035) - 0.004 * Math.max(0, n - 0.62) * 6;
    const top = WALKING ? sstep(-0.002, 0.009, e + 0.004 * (n - 0.5)) : sstep(0, 0.005, e), k = hash(c, row, 7), sand = hash(Math.floor(u * 1024), Math.floor(v * 1024), 3); // on foot: edges worn round, joints filled with grit
    const h = top * 0.005 + (k - 0.5) * 0.003 + top * ((fx - 0.5) * (hash(c, row, 8) - 0.5) + (fy - 0.5) * (hash(c, row, 9) - 0.5)) * 0.004 + sand * 0.0003;
    return [h, (0.5 + 0.2 * k + 0.1 * (sand - 0.5) + (fbm(u, v, 4, 6) - 0.5) * 0.4) * (WALKING ? (0.46 + 0.54 * top) * (1 - 0.34 * sstep(0.52, 0.72, fbm(u, v, 9, 15))) : 0.3 + 0.7 * top), 0.62 - 0.2 * k + 0.2 * (n - 0.5), 0.04 * (hash(c, row, 12) - 0.3)];
  }),
  stone: (T) => surface(T, texSize(512, 256), TILE.stone, (u, v) => { // granite and cast concrete
    const n = fbm(u, v, 24, 41), s = hash(Math.floor(u * 512), Math.floor(v * 512), 43), pit = sstep(0.7, 0.8, fbm(u, v, 48, 44, 2));
    return [n * 0.002 - pit * 0.002, 0.62 + (s - 0.5) * 0.35 + (fbm(u, v, 4, 42) - 0.5) * 0.45 - pit * 0.2, 0.6 + (n - 0.5) * 0.3];
  }),
  setts: (T) => surface(T, texSize(512, 256), TILE.setts, (u, v) => { // granite setts 20 x 13 cm in half bond, worn round
    const row = Math.floor(v * 12), x = u * 8 + (row % 2) * 0.5, c = mod(Math.floor(x), 8), fx = x - Math.floor(x), fy = v * 12 - row, n = fbm(u, v, 24, 101);
    const e = Math.min(Math.min(fx, 1 - fx) * 0.2, Math.min(fy, 1 - fy) * 0.133) - 0.005 - 0.006 * n, dome = sstep(0, 0.03, e), k = hash(c, row, 102);
    return [dome * 0.016 + n * 0.002 + (k - 0.5) * 0.004, (0.42 + 0.34 * k + 0.3 * (n - 0.5)) * (0.22 + 0.78 * sstep(0, 0.012, e)), 0.66 - 0.2 * dome * k];
  }),
  tactile: (T) => surface(T, texSize(256, 256), TILE.tactile, (u, v) => { // 30 cm tiles, 5 x 5 warning domes
    const fx = mod(u * 2, 1), fy = mod(v * 2, 1), e = Math.min(fx, 1 - fx, fy, 1 - fy) * 0.3;
    const d = Math.hypot(mod(fx * 5, 1) - 0.5, mod(fy * 5, 1) - 0.5) * 0.06, dome = 1 - sstep(0.009, 0.0145, d), n = fbm(u, v, 12, 51);
    return [dome * 0.005 + sstep(0, 0.004, e) * 0.003, (0.6 + dome * 0.2 + (n - 0.5) * 0.5) * (0.4 + 0.6 * sstep(0.001, 0.004, e)), 0.55];
  }),
};
let macroTex = null, wetEnv = null;
const made = {}, dressed = new WeakSet();
// The same wet surfaces for ground that a place lays itself (place-harbourfront.js, walking only).
export function wetSurface(THREE, kind) { macroTex ??= macro(THREE); wetEnv ??= nightEnv(THREE); made[kind] ??= SURFACES[kind](THREE); return { ...made[kind], macro: macroTex, env: wetEnv, tile: TILE[kind] }; }
function macro(THREE) { // R lie of the ground (low = water), G stains, B wear
  const N = 256, px = new Uint8Array(N * N * 4);
  for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) {
    const u = x / N, v = y / N;
    px.set([255 * fbm(u, v, 8, 61, 5), 255 * fbm(u, v, 16, 71, 4), 255 * fbm(u, v, 32, 81, 3), 255], i * 4);
  }
  const t = new THREE.DataTexture(px, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.needsUpdate = true; return t;
}
function nightEnv(THREE) { // what a wet street mirrors: dark sky, a warm band of shop windows, a few signs
  const W = 128, H = 64, px = new Float32Array(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const e = (y + 0.5) / H - 0.5, band = Math.exp(-((e - 0.05) ** 2) / 0.0022), shop = hash(x >> 2, y >> 2, 91), sign = hash(x >> 1, y >> 2, 92) > 0.93 && e > 0.02 && e < 0.22;
    const g = Math.max(0, 1 - Math.abs(e) * 2.6), dim = WALKING ? 0.45 : 1, c = [0.012 + 0.03 * g, 0.018 + 0.035 * g, 0.026 + 0.04 * g];
    const w = band * shop * shop * 1.1 * dim; // on foot the real lamps and signs are mirrored by actors/wet-ground.js
    c[0] += w; c[1] += w * 0.68; c[2] += w * 0.36;
    // on foot a water patch by your shoes mirrors 25 degrees and more above the roofs: a hard-edged sign there reads as a teal rag on the road
    const k = WALKING ? 0.4 * (1 - sstep(0.05, 0.11, e)) : 1;
    if (sign) { const r = hash(x >> 1, y >> 2, 93) < 0.5; c[0] += k * (r ? 1.5 : 0.1); c[1] += k * (r ? 0.12 : 1.0); c[2] += k * (r ? 0.1 : 0.8); }
    px.set([...c, 1], (y * W + x) * 4);
  }
  const t = new THREE.DataTexture(px, W, H, THREE.RGBAFormat, THREE.FloatType);
  t.mapping = THREE.EquirectangularReflectionMapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}
// Water, stains and broken-up tiling on top of the tile, by world position. wet = [level, softness, deepest share]
// walkTone: the same for someone walking on it: soaked, so darker (rain fills the grain of asphalt more than of paving)
// stone: paving for a walker, not moonlit: warm grey, in blotches of wet and half dry, the odd replaced slab darker
function wetPatch(mat, wet, walkTone = 1.6, stone = false) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uGroundMacro = { value: macroTex }; if (WALKING) sh.uniforms.uLow = WET_NOW.uLow;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vGroundXZ;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vGroundXZ = (modelMatrix * vec4(transformed, 1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vGroundXZ;\nuniform sampler2D uGroundMacro;${WALKING ? PUDDLE_GLSL : ''}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
  vec3 gA = texture2D(uGroundMacro, vGroundXZ / 21.0).rgb;
  vec3 gB = texture2D(uGroundMacro, vGroundXZ.yx / 6.7 + 0.37).rgb;
${WALKING ? `  vec2 gPool = puddle(vGroundXZ, ${wet[0].toFixed(3)}); float gWater = gPool.x;` : `  float gWater = smoothstep(${(wet[0] - wet[1]).toFixed(3)}, ${(wet[0] + wet[1]).toFixed(3)}, 1.0 - (gA.r * 0.7 + gB.r * 0.3)) * ${wet[2].toFixed(2)};`}
  diffuseColor.rgb *= ${WALKING ? '(0.80 + 0.36 * gB.g) * (0.86 + 0.24 * gA.g) * mix(0.68, 0.58, gPool.y) * (1.0 - 0.12 * gWater)' : '(0.62 + 0.76 * gB.g) * (0.75 + 0.5 * gA.g) * (1.0 - 0.45 * gWater)'} * ${(WALKING ? walkTone : 1.6).toFixed(2)};${WALKING && stone ? ' diffuseColor.rgb *= vec3(1.1, 1.0, 0.86) * mix(0.88, 0.74, smoothstep(0.35, 0.65, gA.b * 0.45 + gB.r * 0.55));' : ''}`) // 1.6: the tiles average about 0.6
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(roughnessFactor * (0.8 + 0.4 * gB.b)' + (WALKING ? ' * mix(1.2, 1.0, gPool.y), 0.32' : ', 0.05') + ', gWater);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n  normal = normalize(mix(normal, nonPerturbedNormal, ' + (WALKING ? '0.80' : '0.94') + ' * gWater));');
  };
  mat.customProgramCacheKey = () => `ground:${wet}${WALKING ? `:${walkTone}:${stone}` : ''}`;
}

// ---------------------------------------------------------------- geometry
class Mesh { // triangles for one material: position, normal, uv (world metres / tile), colour
  constructor(tile = 1, alpha = false) { this.p = []; this.n = []; this.u = []; this.c = []; this.t = tile; this.k = alpha ? 4 : 3; }
  tri(a, b, c, col = [1, 1, 1], uvs = null, alphas = [1, 1, 1]) {
    const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], l = Math.hypot(...n) || 1;
    [a, b, c].forEach((v, i) => {
      this.p.push(...v); this.n.push(n[0] / l, n[1] / l, n[2] / l); this.c.push(...col); if (this.k === 4) this.c.push(alphas[i]);
      // sides of a kerb take their texture from the height, so it does not smear
      this.u.push(...(uvs ? uvs[i] : Math.abs(n[1]) > 0.4 * l ? [v[0] / this.t, v[2] / this.t] : Math.abs(n[2]) > Math.abs(n[0]) ? [v[0] / this.t, v[1] / this.t] : [v[1] / this.t, v[2] / this.t]));
    });
  }
  quad(a, b, c, d, col, al = [1, 1, 1, 1]) { this.tri(a, b, c, col, null, [al[0], al[1], al[2]]); this.tri(a, c, d, col, null, [al[0], al[2], al[3]]); }
  flat(x0, x1, z0, z1, y, col) { this.quad([x0, y, z0], [x0, y, z1], [x1, y, z1], [x1, y, z0], col); }
  // box without a bottom, top edges cut by c; at(x, y, z) places it
  block(sx, sy, sz, c, col, at) {
    const r = (dx, y, dz) => [at(-dx, y, -dz), at(-dx, y, dz), at(dx, y, dz), at(dx, y, -dz)];
    const x = sx / 2, z = sz / 2, rings = c > 0 ? [r(x, 0, z), r(x, sy - c, z), r(x - c, sy, z - c)] : [r(x, 0, z), r(x, sy, z)];
    for (let k = 1; k < rings.length; k++) for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.quad(rings[k - 1][i], rings[k - 1][j], rings[k][j], rings[k][i], col); }
    this.quad(...rings.at(-1), col);
  }
  build(THREE, mat, name) {
    const g = new THREE.BufferGeometry();
    for (const [k, a, s] of [['position', this.p, 3], ['normal', this.n, 3], ['uv', this.u, 2]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(a), s));
    if (mat.vertexColors) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(this.c), this.k));
    const m = new THREE.Mesh(g, mat); m.name = name; m.matrixAutoUpdate = false; m.updateMatrix();
    return m;
  }
}
const place = (x, y, z, ry = 0, tilt = 0) => { const c = Math.cos(ry), s = Math.sin(ry); return (a, h, b) => [x + a * c + b * s, y + h + a * tilt, z - a * s + b * c]; };

export function createGround(THREE, { seed = 1723 } = {}) {
  const std = (name, color, o) => new THREE.MeshStandardMaterial({ name, color, roughness: 0.8, metalness: 0, ...o });
  const flat = { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 };
  const decal = { transparent: true, depthWrite: false, vertexColors: true, ...flat };
  const M = {
    asphalt: std('asphalt', 0x4a545e, { roughness: 0.6 }),
    patch: std('asphalt.patch', WALKING ? 0x424b53 : 0x3a4249, { roughness: 0.6, ...flat }),
    tar: std('asphalt.tar', WALKING ? 0x15181b : 0x14171a, { roughness: WALKING ? 0.95 : 0.22, ...flat, polygonOffsetFactor: -5 }),
    gutter: std('gutter', 0x6a6e6c, { roughness: 0.6, ...flat }),
    sidewalk: std('sidewalk', 0x8d908b), plaza: std('plaza', 0x978d7e),
    tactile: std('tactile', 0xb08a34, { roughness: 0.6 }),
    kerb: std('kerb', 0xa2a29b, { roughness: 0.7 }),
    trackBed: std('trackBed', 0x5d605c, { roughness: 0.7 }),
    zebra: std('zebra', 0x96753c, { roughness: 0.5, ...decal, polygonOffsetFactor: -6 }),
    paint: std('paint', WALKING ? 0x84877f : 0xb4b6ae, { roughness: 0.5, ...decal, polygonOffsetFactor: -6 }),
    paintYellow: std('paintYellow', 0xa07c30, { roughness: 0.5, ...decal, polygonOffsetFactor: -6 }),
    iron: std('castIron', WALKING ? 0x24282a : 0x3a3b3b, WALKING ? { roughness: 0.82, metalness: 0.05 } : { roughness: 0.42, metalness: 0.6 }), // on foot: as a mirror it took the whole colour of one sign
    ironTrod: std('castIron.trod', 0x3a4046, { roughness: 0.42, metalness: 0.2 }), // rubbed clean by feet on a crossing
    pit: std('drainPit', 0x050606, { roughness: 0.15 }),
    rail: std('railing', 0x8b9294, { roughness: 0.38, metalness: 0.75 }),
    litter: std('litter', 0xffffff, { roughness: 0.55, vertexColors: true, side: THREE.DoubleSide }),
  };
  const kind = { asphalt: 'road', patch: 'road', zebra: 'road', paint: 'road', paintYellow: 'road', gutter: 'stone', kerb: 'stone', trackBed: 'stone', sidewalk: 'paving', plaza: 'paving', tactile: 'tactile' };
  const B = {};
  for (const k of Object.keys(M)) B[k] = new Mesh(TILE[kind[k]] ?? 1, ['zebra', 'paint', 'paintYellow'].includes(k));
  const W = (film, walk) => (WALKING ? walk : film); // on foot: how much higher it lies than the ground round it (puddle() in wet-streaks.js)
  for (const k of ['asphalt', 'patch', 'gutter', 'trackBed']) wetPatch(M[k], W([0.56, 0.035, 1], [0]), 0.95);
  for (const k of ['zebra', 'paint', 'paintYellow']) wetPatch(M[k], W([0.57, 0.04, 0.8], [0.02]), 1.35);
  for (const k of ['sidewalk', 'plaza', 'kerb', 'tactile']) wetPatch(M[k], W([0.6, 0.05, 0.75], [k === 'sidewalk' || k === 'plaza' ? 0 : 0.06]), k === 'sidewalk' || k === 'plaza' ? 1.0 : 1.2, k === 'sidewalk' || k === 'plaza');

  const r = rngFor(seed, 'ground');
  const J = (v) => (r() - 0.5) * 2 * v;
  const shared = {}; // geometry drawn many times: name -> { mat, mesh, at: [matrix] }
  const mtx = (x, y, z, ry = 0, sx = 1, sy = 1, sz = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(sx, sy, sz));
  const many = (name, mat, make, m) => { (shared[name] ??= { mat, mesh: make(new Mesh(TILE[kind[mat]] ?? 1)), at: [] }).at.push(m); };
  const drops = []; // [x0, x1, z0, z1]: where a kerb is lowered

  const api = {
    materials: M,
    asphalt(x0, x1, z0, z1) { B.asphalt.flat(x0, x1, z0, z1, 0); },
    slab(x0, x1, z0, z1, mat = 'sidewalk') { B[mat].block(x1 - x0, SW, z1 - z0, 0, [1, 1, 1], place((x0 + x1) / 2, 0, (z0 + z1) / 2)); },
    // Thermoplastic laid on the road: the rim carries alpha 0 -> 1 over `edge` metres, which wears it unevenly.
    paint(mat, cx, cz, sx, sz) {
      const e = Math.min(0.05, sx * 0.3, sz * 0.3), x = sx / 2, z = sz / 2, y = PAINT_Y;
      const ring = (d) => [[cx - x + d, y, cz - z + d], [cx - x + d, y, cz + z - d], [cx + x - d, y, cz + z - d], [cx + x - d, y, cz - z + d]];
      const o = ring(0), i = ring(e);
      for (const k of sx > sz ? [1, 3] : [0, 2]) { const j = (k + 1) % 4; B[mat].quad(o[k], o[j], i[j], i[k], undefined, [0, 0, 1, 1]); }
      B[mat].quad(...i);
    },
    drop(x0, x1, z0, z1) { drops.push([x0, x1, z0, z1]); },
    // Kerb stones 0.9 m long with 1 cm joints; flush with the paving where a crossing meets them.
    kerb(a0, a1, b, w, alongX = true) {
      const n = Math.round((a1 - a0) / 0.9), L = (a1 - a0) / n;
      for (let i = 0; i < n; i++) {
        const a = a0 + (i + 0.5) * L, [x, z] = alongX ? [a, b] : [b, a];
        const low = drops.some(([x0, x1, z0, z1]) => x > x0 && x < x1 && z > z0 - 0.6 && z < z1 + 0.6);
        many(low ? 'kerbLow' : 'kerbStone', 'kerb', (m) => { m.block(1, 0.17, 0.3, low ? 0.03 : 0.018, undefined, (u, h, v) => [u, h, v]); return m; },
          mtx(x + J(0.002), J(0.003) - (low ? 0.016 : 0), z + J(0.004), (alongX ? 0 : Math.PI / 2) + J(0.003), L - 0.008 - r() * 0.006, 1, w / 0.3));
      }
    },
    trackBed(x0, x1, z, w) { B.trackBed.flat(x0, x1, z - w / 2, z + w / 2, 0.01); },
    finish(parent) {
      details();
      let tris = 0, draws = 0;
      const add = (k, m, n) => {
        parent.add(m); tris += n; draws++;
        const s = kind[k];
        if (!s) return;
        // The textures hang on the material only while it is drawn: made on the first frame of a real renderer, and never
        // seen by the .glb exporter, which cannot write them and does not need them (the film has its own surfaces).
        m.onBeforeRender = () => {
          macroTex ??= macro(THREE); wetEnv ??= nightEnv(THREE); made[s] ??= SURFACES[s](THREE);
          Object.assign(M[k], made[s], { envMap: wetEnv, envMapIntensity: 0.9 });
          if (!dressed.has(M[k])) { dressed.add(M[k]); M[k].needsUpdate = true; }
        };
        m.onAfterRender = () => Object.assign(M[k], { map: null, normalMap: null, roughnessMap: null, envMap: null });
      };
      for (const k of Object.keys(M)) if (B[k].p.length) add(k, B[k].build(THREE, M[k], `district.${M[k].name}`), B[k].p.length / 9);
      for (const [name, { mat, mesh, at }] of Object.entries(shared)) {
        const one = mesh.build(THREE, M[mat], name), m = new THREE.InstancedMesh(one.geometry, M[mat], at.length);
        m.name = `district.${name}`; at.forEach((a, i) => m.setMatrixAt(i, a)); m.matrixAutoUpdate = false;
        add(mat, m, at.length * mesh.p.length / 9);
      }
      return { triangles: tris, drawCalls: draws };
    },
  };

  const inDrop = (x, z, pad = 0.6) => drops.some(([x0, x1, z0, z1]) => x > x0 - pad && x < x1 + pad && z > z0 - 1 && z < z1 + 1);
  // a hand-poured ribbon of tar through points: width wobbles, ends taper
  function ribbon(m, pts, w, taper = true) {
    let prev = null; if (WALKING) w *= 0.5; // at one's feet a finger wide
    pts.forEach(([x, z], i) => {
      const [ax, az] = pts[Math.max(0, i - 1)], [bx, bz] = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(bx - ax, bz - az) || 1, end = i === 0 || i === pts.length - 1;
      const h = w * (end ? (taper ? 0.15 : 0.5) : 0.35 + r() * 0.35), nx = -(bz - az) / l, nz = (bx - ax) / l;
      const cur = [[x + nx * h, 0, z + nz * h], [x - nx * h, 0, z - nz * h]];
      if (prev) m.quad(prev[0], cur[0], cur[1], prev[1]);
      prev = cur;
    });
  }
  function seam(x0, z0, x1, z1) { // poured joint round a repair, in 1.2 m lengths
    const len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(len / 1.2)), a = -Math.atan2(z1 - z0, x1 - x0);
    for (let i = 0; i < n; i++) many(`tarSeam${i % 2}`, 'tar', (m) => { ribbon(m, Array.from({ length: 9 }, (_, k) => [k / 8 - 0.5, k % 8 ? J(0.011) : 0]), 0.055, false); return m; },
      mtx(x0 + (x1 - x0) * (i + 0.5) / n, 0.0035, z0 + (z1 - z0) * (i + 0.5) / n, a + (r() < 0.5 ? Math.PI : 0), len / n));
  }
  const lift = (a, y, b) => (u, h, v) => [a + u, y + h, b + v];
  const cover = (x, z, R, y, ry, trod = false) => many(trod ? 'manhole.trod' : 'manhole', trod ? 'ironTrod' : 'iron', (m) => { // round iron cover, 0.6 m: frame ring, joint, plate with raised studs; the trodden one, seen from above only, without its bevels
    const R = 0.3, N = 24, at = (q, a, h) => [q * Math.cos(a), h, -q * Math.sin(a)];
    const ring = (q0, h0, q1, h1) => { for (let i = 0; i < N; i++) { const a = (i / N) * 2 * Math.PI, b = ((i + 1) / N) * 2 * Math.PI; m.quad(at(q0, a, h0), at(q0, b, h0), at(q1, b, h1), at(q1, a, h1)); } };
    if (!trod) ring(R + 0.05, 0.003, R + 0.045, 0.011); ring(R + 0.045, 0.011, R + 0.007, 0.011); ring(R + 0.007, 0.011, R + 0.004, 0.0065); ring(R + 0.004, 0.0065, R, 0.0065); ring(R, 0.0065, R - 0.004, 0.009);
    ring(R - 0.004, 0.009, 0.0001, 0.009); if (!trod) ring(R * 0.93, 0.009, R * 0.915, 0.0135); ring(R * 0.915, 0.0135, R * 0.87, 0.0135); if (!trod) ring(R * 0.87, 0.0135, R * 0.855, 0.009);
    const s = R / 5.4; // studs in basket weave
    for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) {
      if (Math.hypot(i, j) * s > R * 0.8) continue;
      const w = (i + j) & 1; m.block(w ? s * 0.78 : s * 0.3, 0.0045, w ? s * 0.3 : s * 0.78, 0, undefined, lift(i * s, 0.009, j * s));
    }
    return m;
  }, mtx(x, y, z, ry, R / 0.3, 1, R / 0.3));
  const hatch = (x, z, w, d, y) => many('hatch', 'iron', (m) => { // small lid (hydrant, valve, telecoms) set in the paving, 0.5 x 0.36
    const w = 0.5, d = 0.36;
    for (const [a, b, sx, sz] of [[0, -d / 2, w + 0.05, 0.025], [0, d / 2, w + 0.05, 0.025], [-w / 2, 0, 0.025, d], [w / 2, 0, 0.025, d]]) m.block(sx, 0.006, sz, 0.002, undefined, lift(a, 0, b));
    m.block(w - 0.035, 0.005, d - 0.035, 0.002, undefined, lift(0, 0, 0));
    for (let i = 1; i < 8; i++) for (let j = 1; j < 5; j++) m.block(0.032, 0.0025, 0.032, 0, undefined, (u, h, v) => [(i / 8 - 0.5) * w + (u + v) * 0.707, 0.005 + h, (j / 5 - 0.5) * d + (v - u) * 0.707]);
    return m;
  }, mtx(x, y, z, 0, w / 0.5, 1, d / 0.36));
  const grate = (x, z) => { // gully grate 0.5 x 0.3 with slanted bars over a dark pit
    B.pit.flat(x - 0.25, x + 0.25, z - 0.135, z + 0.135, 0.005);
    many('grate', 'iron', (m) => {
      for (const [a, b, sx, sz] of [[0, -0.14, 0.54, 0.03], [0, 0.14, 0.54, 0.03], [-0.255, 0, 0.03, 0.25], [0.255, 0, 0.03, 0.25], [0, 0, 0.48, 0.018]]) m.block(sx, 0.012, sz, 0.003, undefined, lift(a, 0, b));
      for (let i = -7; i <= 7; i++) m.block(0.014, 0.011, 0.255, 0, undefined, (u, h, v) => [i * 0.031 + u + v * 0.12, h, v]);
      return m;
    }, mtx(x, 0.0045, z));
  };
  function railing(x0, x1, z) { // the grey pedestrian railing in 2 m panels, on the kerb line where nobody can walk
    const n = Math.round((x1 - x0) / 2), L = (x1 - x0) / n;
    for (let i = 0; i < n; i++) many('railing', 'rail', (m) => {
      const bar = (x, y, sx, sy, sz) => m.block(sx, sy, sz, sz > 0.02 ? sz * 0.25 : 0, undefined, lift(x, y, 0));
      bar(-1, 0, 0.05, 1.02, 0.05); bar(1, 0, 0.05, 1.02, 0.05);
      bar(0, 0.96, 2, 0.042, 0.042); bar(0, 0.14, 2, 0.03, 0.03); bar(0, 0.8, 2, 0.026, 0.026);
      for (let k = 1; k < 15; k++) bar(-1 + 2 * k / 15, 0.16, 0.014, 0.65, 0.014);
      return m;
    }, mtx(x0 + (i + 0.5) * L, SW, z, 0, L / 2));
  }
  function litter() { // eleven pieces drawn once each and scattered
    const P = (x, y, z) => [x, y + 0.003, z];
    const butt = (m) => { // cigarette end: cork tip and grey paper
      const R = 0.004, seg = (a0, a1, c) => { for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3, b = a + Math.PI / 3, v = (s, t) => P(s, R * (1 + Math.sin(t)), R * Math.cos(t)); m.quad(v(a0, a), v(a0, b), v(a1, b), v(a1, a), c); } };
      seg(-0.014, 0.008, [0.55, 0.3, 0.12]); seg(0.008, 0.017, [0.6, 0.58, 0.54]); return m;
    };
    const leaf = (c) => (m) => {
      const L = 0.03 + r() * 0.03, w = L * (0.3 + r() * 0.15), up = 0.004 + r() * 0.01, mid = P(0, 0.001, 0);
      const s = [[-1, 0, 0], [-0.6, 0.65, up], [0, 0.95, up * 1.4], [0.55, 0.6, up], [1, 0, up * 0.5], [0.55, -0.6, up * 0.3], [0, -0.95, up * 0.5], [-0.6, -0.65, up]].map(([a, b, h]) => P(a * L, h, b * w));
      for (let k = 0; k < 8; k++) m.tri(mid, s[k], s[(k + 1) % 8], c.map((v) => v * (k < 4 ? 1 : 0.8))); return m;
    };
    const paper = (c, L, w, s) => (m) => { // receipt, ticket or flyer, trodden flat with one corner up
      const g = (i, j) => P((i / 4 - 0.5) * L, 0.001 + 0.004 * hash(i, j, s) + (i === 4 && j === 2 ? 0.014 : 0), (j / 2 - 0.5) * w * (0.94 + 0.12 * hash(i, 0, s)));
      for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) m.quad(g(i, j), g(i, j + 1), g(i + 1, j + 1), g(i + 1, j), c.map((v) => v * (0.8 + 0.2 * hash(i, j, s + 1)))); return m;
    };
    const kinds = [['butt', butt], ['leaf0', leaf([0.2, 0.12, 0.035])], ['leaf1', leaf([0.13, 0.13, 0.035])], ['leaf2', leaf([0.27, 0.15, 0.04])], ['leaf3', leaf([0.07, 0.085, 0.025])],
      ['receipt0', paper([0.55, 0.53, 0.48], 0.13, 0.055, 1)], ['receipt1', paper([0.5, 0.47, 0.4], 0.08, 0.045, 3)], ['flyer0', paper([0.5, 0.16, 0.1], 0.2, 0.14, 5)], ['flyer1', paper([0.55, 0.5, 0.38], 0.21, 0.15, 7)], ['flyer2', paper([0.16, 0.28, 0.33], 0.17, 0.12, 9)]];
    const pick = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 7, 8, 9];
    const put = (x, z, y, leafy = false) => { const [name, make] = kinds[leafy ? 1 + Math.floor(r() * 4) : pick[Math.floor(r() * pick.length)]], s = 0.75 + r() * 0.5; many(name, 'litter', make, mtx(x, y, z, r() * 6.283, s, 1, s)); };
    for (let k = 0; k < 420; k++) { const x = -36 + r() * 112, g = r() * r() * 0.5, n = r() < 0.5; if (!(x > 57 && x < 71)) put(x, n ? 26.07 + g : 37.93 - g, 0.004); } // gutters
    for (let k = 0; k < 260; k++) { const x = -36 + r() * 112; put(x, r() < 0.5 ? 22.1 + r() * 3.5 : 38.4 + r() * 3.5, SW); }
    for (let k = 0; k < 80; k++) put(41 + J(4), 47.2 + J(1.6) + (r() < 0.4 ? 1 : 0), SW, true); // under the plaza tree
    for (let k = 0; k < 90; k++) put(-36 + r() * 112, r() < 0.5 ? 56.1 + r() * 0.4 : 65.9 - r() * 0.4, 0.002);
  }
  function details() {
    // gutters: precast channel beside each kerb, with grates
    for (const [x0, x1, z] of [[-70, 58, 26.2], [70, 110, 26.2], [-70, 110, 37.8], [-70, 110, 56.2], [-70, 110, 65.8]]) {
      B.gutter.flat(x0, x1, z - 0.15, z + 0.15, 0.0025);
      for (let x = Math.max(x0, -42) + 1.7; x < Math.min(x1, 82); x += 11.6) if (!inDrop(x, z)) grate(x, z);
    }
    grate(21.6, 26.2); grate(3.4, 26.2);
    // trenches and patches from road works, each with its poured seam
    for (const [x0, x1, z0, z1] of [[20.6, 24.3, 28.0, 29.7], [26.2, 33.0, 33.3, 34.25], [2.3, 3.2, 26.4, 31.7], [5.0, 7.9, 30.3, 31.6], [23.0, 23.9, 32.5, 37.6], [-13, -6.5, 27.2, 28.6], [44.5, 51, 34.3, 36.2], [61.1, 62.0, -9, 9], [64.6, 67.4, 22.2, 24.9], [-30, -22, 34.2, 35.0], [8, 13, 57.2, 58.6], [24, 30, 62.8, 64.2]]) {
      B.patch.flat(x0, x1, z0, z1, 0.002);
      seam(x0, z0, x1, z0); seam(x1, z0, x1, z1); seam(x1, z1, x0, z1); seam(x0, z1, x0, z0);
    }
    // sealed cracks wander along and across the lanes: three hand-drawn ones, turned and stretched
    const crack = (m) => {
      const walk = (x, z, a, len) => { const pts = []; for (let d = 0; d < len; d += 0.12) { pts.push([x, z]); a += J(0.55) - 0.1 * a; x += Math.cos(a) * 0.12; z += Math.sin(a) * 0.12; } return pts; };
      const p = walk(-1.8, 0, 0, 3.6), q = p[Math.floor(p.length * (0.35 + 0.3 * r()))];
      ribbon(m, p, 0.036); ribbon(m, walk(q[0], q[1], 0.9, 1.1), 0.028); return m;
    };
    [[17.4, 27.4, 0.2], [-25.6, 31.4, 0.5], [25.4, 28.4, 1.3], [28.8, 30.4, 0], [0, 28.8, 0.3], [6.6, 28.4, 1.2], [21.4, 35.7, 0.1], [31, 35.4, -1.3], [-7, 35, 0], [48, 28.4, 0.2], [51.4, 32.2, 1.3], [-19, 30, 0.1], [-12.4, 34.1, 0.3], [1.6, 34.9, 0.6], [9, 59, 0.2], [22, 64, 0.1]]
      .forEach(([x, z, a], i) => many(`tarCrack${i % 3}`, 'tar', crack, mtx(x, 0.0032, z, -a + (r() < 0.5 ? Math.PI : 0), 0.8 + r() * 0.5, 1, 0.8 + r() * 0.6)));
    // yellow no-stopping lines along the main road
    for (const z of [26.47, 26.62, 37.53, 37.38]) for (const [a, b] of [[-70, 8.4], [19.6, 33.8], [42.2, 56.5], [71.5, 110]]) api.paint('paintYellow', (a + b) / 2, z, b - a, 0.075);
    // warning tiles where a crossing meets the pavement
    for (const [x0, x1, z0, z1] of [[9.6, 18.4, 25.14, 25.74], [9.6, 18.4, 38.26, 38.86], [35, 41, 25.14, 25.74], [35, 41, 38.26, 38.86], [57.19, 57.79, 16, 20], [70.21, 70.81, 16, 20], [33, 37, 55.14, 55.74], [33, 37, 66.26, 66.86]]) B.tactile.block(x1 - x0, 0.006, z1 - z0, 0.002, [1, 1, 1], place((x0 + x1) / 2, SW, (z0 + z1) / 2));
    for (const [x, z, R] of [[11.6, 29.02, 0.27], [22.2, 31.3, 0.32], [28.6, 28.6, 0.3], [4.4, 34.4, 0.32], [-9, 31.2, 0.32], [38.2, 31.4, 0.3], [49, 29.8, 0.32], [64.2, 12, 0.32], [16.2, 58.2, 0.3]]) cover(x, z, R, 0.0005, r() * 6);
    cover(15.76, 29.57, 0.33, 0.0005, -0.23, !WALKING); // between two stripes of the zebra, upper right as the crossing shot opens
    for (const [x, z, w, d] of [[21.2, 24.6, 0.5, 0.36], [24.9, 23.3, 0.62, 0.62], [1.7, 25.2, 0.36, 0.26], [7.3, 24.1, 0.5, 0.36], [6.2, 39.6, 0.62, 0.42], [20.6, 40.3, 0.36, 0.26], [29.4, 39.3, 0.62, 0.62], [46.2, 24.2, 0.5, 0.36], [38.8, 47.4, 0.62, 0.42]]) hatch(x, z, w, d, SW + 0.001);
    railing(-36, -8, 25.9); railing(44, 56, 25.9); railing(44, 72, 38.1);
    litter();
  }
  return api;
}
