// place-coats: what the small things of the walk are made of. Only the walking page uses it (walking.js), so the film's
// materials stay as they are. Three 512 maps made here and shared by the market, the tea house and the pier:
//   grain  r: tone of the wood, gb: its slope, a: pores and cracks          (tiles over 1.6 m along the grain, 0.4 m across)
//   wear   r: broad stains, g: chips and pits, b: fine speckle, a: scratches (used at two sizes)
//   weave  r: thread tone, gb: slope of the threads, a: slubs
// Every vertex says where it lies on its own face in metres (`face`: along, across, face length, face width) and what the
// thing is made of (`coat` = kind + a random fraction per thing). So the grain follows each plank, paint chips along real
// edges, and every edge has a rounded shine. The baked lamps carry a direction (`lampDir`): relief and gloss answer to them.
export const COAT = { none: 0, wood: 1, paint: 2, boards: 3, cloth: 4, metal: 5, china: 6, tile: 7, plaster: 8, vinyl: 9, food: 10, planks: 11, top: 12, bark: 13, mat: 14, rope: 15, lay: 16, hull: 17, hullPaint: 18, sail: 19, iron: 20, stone: 21, soil: 22 };
// 14 rattan matting, 15 a rope (face: along, round its girth), 16 rope lying in turns, 17/18 a boat's planks bare/painted, wet at the waterline, 19 sailcloth, 20 iron under many coats of paint, 21 stone out in the rain, 22 trodden soil.
import { texSize } from '../quality.js';
const N = texSize(512, 256), W1 = N - 1, HEADLESS = typeof document === 'undefined';
const rng = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function noise(octaves, seed) { // tiling value noise: [cells across, cells up, weight]; mean 0.5, spread to 0..1
  const out = new Float32Array(N * N), r = rng(seed); let sum = 0, sq = 0;
  for (const [px, py, w] of octaves) {
    const lat = Float32Array.from({ length: px * py }, () => (r() - 0.5) * w);
    for (let y = 0; y < N; y++) { const v = y * py / N, j = Math.floor(v), f = v - j, g = f * f * (3 - 2 * f), a = j * px, b = ((j + 1) % py) * px;
      for (let x = 0; x < N; x++) { const u = x * px / N, i = Math.floor(u), q = u - i, h = q * q * (3 - 2 * q), i1 = (i + 1) % px, p = lat[a + i] + (lat[b + i] - lat[a + i]) * g, s = lat[a + i1] + (lat[b + i1] - lat[a + i1]) * g; out[y * N + x] += p + (s - p) * h; } }
  }
  for (const v of out) { sum += v; sq += v * v; } const k = 1 / (6 * Math.sqrt(sq / out.length - (sum / out.length) ** 2)), m = sum / out.length;
  for (let i = 0; i < out.length; i++) out[i] = Math.min(1, Math.max(0, 0.5 + (out[i] - m) * k)); return out;
}
function pack(r, h, a, k) { // gb: slope of h
  const d = new Uint8Array(N * N * 4), c = (v) => Math.min(255, Math.max(0, 127.5 + v * k * 127));
  for (let y = 0, o = 0; y < N; y++) for (let x = 0; x < N; x++, o++) { d[o * 4] = r[o] * 255; d[o * 4 + 1] = c(h[y * N + ((x + 1) & W1)] - h[y * N + ((x - 1) & W1)]); d[o * 4 + 2] = c(h[((y + 1) & W1) * N + x] - h[((y - 1) & W1) * N + x]); d[o * 4 + 3] = a[o] * 255; }
  return d;
}
export function makeCoats() {
  // wood: rings cut lengthwise, bent by a slow warp, pores along the grain
  const warp = noise([[3, 4, 1], [7, 9, 0.35]], 41), fibre = noise([[6, 128, 1], [14, 256, 0.9]], 42), pore = noise([[24, 200, 1], [40, 256, 0.6]], 43), tone = new Float32Array(N * N), pits = new Float32Array(N * N);
  for (let y = 0, o = 0; y < N; y++) for (let x = 0; x < N; x++, o++) { const ring = (y / N * 9 + warp[o] * 4.5) % 1, s = sm(0, 0.75, ring) * (1 - sm(0.86, 1, ring)); pits[o] = sm(0.7, 0.86, pore[o]); tone[o] = Math.min(1, Math.max(0, 0.18 + 0.42 * s + 0.4 * fibre[o] - 0.25 * pits[o])); }
  const grain = pack(tone, tone, pits, 1.6);
  const broad = noise([[3, 3, 1], [6, 6, 0.8], [13, 13, 0.55], [29, 29, 0.35], [70, 70, 0.2]], 51), chip = noise([[9, 9, 1], [21, 21, 0.8], [48, 48, 0.55], [110, 110, 0.35]], 52), fine = noise([[90, 90, 1], [190, 190, 1], [256, 256, 0.7]], 53), scr = new Float32Array(N * N), r = rng(54), wear = new Uint8Array(N * N * 4);
  for (let k = 0; k < 150; k++) { let x = r() * N, y = r() * N; const a = (r() - 0.5) * 1.3 + (r() < 0.2 ? 1.5 : 0), l = 12 + r() * r() * 150, s = 0.25 + r() * 0.75; for (let i = 0; i < l; i++) { x += Math.cos(a); y += Math.sin(a); scr[(Math.floor(y) & W1) * N + (Math.floor(x) & W1)] = s * Math.sin(i / l * Math.PI); } }
  for (let i = 0; i < N * N; i++) { wear[i * 4] = broad[i] * 255; wear[i * 4 + 1] = chip[i] * 255; wear[i * 4 + 2] = fine[i] * 255; wear[i * 4 + 3] = scr[i] * 255; }
  const slub = noise([[8, 128, 1], [128, 8, 1]], 61), wh = new Float32Array(N * N), wt = new Float32Array(N * N); // 64 x 64 threads
  for (let y = 0, o = 0; y < N; y++) for (let x = 0; x < N; x++, o++) { const u = x * 64 / N, v = y * 64 / N, over = (Math.floor(u) + Math.floor(v)) & 1, a = Math.sin((u % 1) * Math.PI), b = Math.sin((v % 1) * Math.PI), q = over ? a * (0.45 + 0.55 * b) : b * (0.45 + 0.55 * a); wh[o] = q; wt[o] = Math.min(1, 0.3 + 0.45 * q + 0.25 * slub[o]); }
  return { grain, wear, weave: pack(wt, wh, slub, 0.9) };
}
let shared = null; // one set for every place
export function coatMaps(THREE) {
  if (HEADLESS) return null; if (shared) return shared;
  const tex = (d) => { const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t; };
  const m = makeCoats(); return shared = { cGrain: { value: tex(m.grain) }, cWear: { value: tex(m.wear) }, cWeave: { value: tex(m.weave) } };
}

// What a thing is made of, guessed from its colour and shine, so that hundreds of calls need not say it. sx >= sy >= sz: its size.
export function coatOf(THREE, hex, gloss, shape, [a, b, c] = [1, 1, 1]) {
  const k = new THREE.Color(hex).getHSL({}, THREE.SRGBColorSpace), brown = k.h > 0.03 && k.h < 0.13 && k.s > 0.17 && k.l < 0.52, grey = k.s < 0.13;
  if (shape === 'cloth') return COAT.cloth;
  if (shape === 'turned') return gloss && !brown ? COAT.china : COAT.metal;
  if (shape === 'ball') return gloss ? COAT.china : COAT.food;
  if (grey && (k.l < 0.75 || gloss)) return k.l > 0.7 && gloss ? COAT.china : COAT.metal;
  if (brown && gloss && shape !== 'box') return COAT.metal; // brass and bronze
  if (brown) return shape === 'box' && b > 0.32 && !gloss ? COAT.planks : COAT.wood;
  if (gloss) return COAT.china;
  if (shape === 'box') return b > 0.4 ? COAT.boards : COAT.paint;
  return shape === 'round' && k.l > 0.7 ? COAT.china : COAT.paint;
}

const VARY = 'varying vec4 vFace; varying vec4 vCoat; varying vec3 vCp; varying vec3 vCn;';
export const COAT_VERTEX = [`${VARY}\nattribute vec4 face; attribute float coat; attribute vec3 lampDir;`,
  `#ifdef USE_INSTANCING
    mat4 cM = modelMatrix * instanceMatrix;
  #else
    mat4 cM = modelMatrix;
  #endif
  vFace = face; vCoat = vec4(mat3(cM) * lampDir, coat); vCp = (cM * vec4(position, 1.0)).xyz; vCn = mat3(cM) * normal;`];
export const COAT_HEAD = `${VARY}
uniform sampler2D cGrain, cWear, cWeave; vec3 cN; float cRough, cGloss;`;
export const COAT_COLOR = `
  float cK = floor(vCoat.w + 0.001), cSeed = fract(vCoat.w + 0.001); cN = normalize(vCn); cRough = -1.0; cGloss = 0.0;
  bool afloat = cK > 16.5 && cK < 18.5; if (afloat) cK -= 16.0;
  if (cK > 0.5) {
    vec2 f = vFace.xy, off = vec2(cSeed * 7.31, fract(cSeed * 37.7)); vec3 col = diffuseColor.rgb; vec2 S = vec2(0.0);
    vec4 w1 = texture2D(cWear, f / 1.37 + off), w2 = texture2D(cWear, f.yx / 0.36 + off.yx), gr = texture2D(cGrain, f / vec2(1.6, 0.4) + off);
    vec2 e2 = min(f, vFace.zw - f); float ed = max(0.0, min(e2.x, e2.y)), px = max(fwidth(f.x), fwidth(f.y));
    float worn = 1.0 - smoothstep(0.002, 0.006 + 0.022 * w2.g * w2.g, ed), dirt = smoothstep(0.42, 0.8, w1.r), lum = dot(col, vec3(0.3, 0.6, 0.1));
    vec3 bare = vec3(0.13, 0.085, 0.052) * (0.5 + 1.0 * gr.r);
    if (cK > 13.5 && cK < 14.5) {                                             // 14 matting: strips of rattan in a herringbone, over two and under two
      const float W = 0.021; vec2 q = f / W, id = floor(q), t = fract(q); float turn = mod(id.x, 16.0) < 8.0 ? id.x : -id.x, m4 = mod(turn + id.y + 64.0, 4.0); bool up = m4 < 1.5;
      float along = up ? t.y : t.x, x = up ? t.x : t.y, far = smoothstep(0.35, 0.9, px / W), seg = up ? mod(id.y + turn + 64.0, 4.0) : mod(m4 - 2.0, 4.0), arch = sin((seg + along) * 1.5708), h = fract(sin(dot(up ? vec2(id.x, floor((id.y + turn) / 4.0)) : vec2(floor((turn + id.y) / 4.0) + 31.0, id.y), vec2(12.9, 78.2)) + cSeed * 9.0) * 4375.5);
      float gap = smoothstep(0.02, 0.16, min(x, 1.0 - x)); vec3 straw = col * (0.62 + 0.75 * h) * (0.6 + 0.4 * arch) * (0.22 + 0.78 * gap) * (0.85 + 0.3 * step(0.5, fract(x * 3.0)));
      float band = mod(floor(id.x / 8.0), 2.0); col = mix(straw, col * (0.56 + 0.08 * band), far); // the zigzag still shows when the strips no longer do
      col = mix(col, vec3(dot(col, vec3(0.34))) * vec3(1.0, 1.02, 0.96), smoothstep(0.35, 0.7, w1.r) * 0.55); col *= 0.7 + 0.6 * w1.r; col = mix(col, col * vec3(0.32, 0.33, 0.28), smoothstep(0.55, 0.8, texture2D(cWear, vec2(f.x * 0.9, f.y * 0.16) + off).g) * 0.75); // bleached above, runs of damp
      float torn = smoothstep(0.80, 0.83, w2.g * 0.45 + w1.g * 0.55) * (1.0 - far * 0.5); col *= 1.0 - 0.8 * torn; float lace = 1.0 - smoothstep(0.004, 0.009, abs(ed - 0.035)); col = mix(col, vec3(0.09, 0.075, 0.05), lace * step(0.45, fract(f.x * 14.0 + f.y * 14.0)));
      vec2 sl = up ? vec2(cos(x * 3.1416), 0.0) : vec2(0.0, cos(x * 3.1416)); S -= sl * 0.6 * (1.0 - far); cRough = 0.7; cGloss = 0.45;
    } else if (cK > 14.5 && cK < 16.5) {                                      // 15, 16 rope: three strands laid up, yarns in each
      vec2 g; float q, turnShade = 1.0;
      if (cK < 15.5) { float per = vFace.w - 100.0, n = max(1.0, floor(vFace.z / (per * 0.42) + 0.5)); g = vec2(n / vFace.z, 3.0 / per); q = dot(vec2(f.x, f.y - 50.0), g); }
      else { const float D = 0.036; float t = f.y / D, u = fract(t); g = vec2(1.0 / 0.05, 0.9 / D); q = f.x * g.x + u * 0.9 + floor(t) * 0.37; float r = sin(u * 3.1416); turnShade = 0.12 + 0.88 * smoothstep(0.0, 0.55, r); S.y -= cos(u * 3.1416) * 1.5 * (1.0 - smoothstep(0.3, 0.9, px / D)); }
      float s = fract(q), h = sin(s * 3.1416), far = smoothstep(0.25, 0.8, fwidth(q)); vec2 gn = normalize(g);
      col *= mix((0.25 + 0.9 * h) * (0.82 + 0.3 * step(0.45, fract(s * 4.0 + dot(f, vec2(-gn.y, gn.x)) * 30.0))), 0.8, far) * turnShade * (0.65 + 0.7 * w1.r); col = mix(col, col * vec3(0.45, 0.45, 0.42), dirt * 0.7);
      S -= gn * cos(s * 3.1416) * 1.1 * (1.0 - far); cRough = 0.75; cGloss = 0.35;
    } else if (cK > 18.5 && cK < 19.5) {                                      // 19 sailcloth: seams, patches, tan bark washed out by the rain
      float cw = f.x / 0.62, seam = 1.0 - smoothstep(0.004, 0.008 + px, abs(fract(cw) - 0.5) * 0.62 - 0.29 + 0.012); vec2 pq = f / vec2(0.83, 0.57) + off, pid = floor(pq), pt = (fract(pq) - 0.5) * vec2(0.83, 0.57); float ph = fract(sin(dot(pid, vec2(12.9, 78.2))) * 4375.5);
      vec2 half2 = vec2(0.13 + 0.2 * fract(ph * 7.0), 0.1 + 0.13 * fract(ph * 13.0)), pe = half2 - abs(pt + 0.1 * (vec2(fract(ph * 23.0), fract(ph * 31.0)) - 0.5)); float pd = min(pe.x, pe.y), patchy = step(0.66, ph) * smoothstep(-px, px, pd), stitch = step(0.66, ph) * (1.0 - smoothstep(0.003, 0.006 + px, abs(pd - 0.016))) * step(0.4, fract((pt.x + pt.y) * 28.0));
      vec4 we = texture2D(cWeave, f / 0.3 + off); col *= (0.7 + 0.6 * w1.r) * mix(0.75 + 0.45 * we.r, 1.0, smoothstep(0.001, 0.003, px)); col *= 0.94 + 0.12 * mod(floor(cw + 0.5), 2.0);
      vec3 other = ph > 0.88 ? vec3(0.23, 0.21, 0.16) : ph > 0.78 ? col * vec3(0.5, 0.55, 0.6) : col * 1.5; col = mix(col, other * (0.75 + 0.5 * w2.r), patchy); col = mix(col, vec3(0.3, 0.26, 0.19), stitch * 0.7);
      col *= 1.0 - 0.45 * max(1.0 - smoothstep(0.004, 0.01 + px, abs(abs(fract(cw) - 0.5) * 0.62 - 0.3)), 0.0); col = mix(col, col * vec3(0.4, 0.42, 0.4), smoothstep(0.55, 0.85, texture2D(cWear, vec2(f.x * 0.7, f.y * 0.12) + off).g) * 0.7); S -= vec2(texture2D(cWear, (f + vec2(0.02, 0.0)) / 1.9 + off).r - texture2D(cWear, f / 1.9 + off).r, texture2D(cWear, (f + vec2(0.0, 0.02)) / 1.9 + off).r - texture2D(cWear, f / 1.9 + off).r) * 3.0; cRough = 0.85; cGloss = 0.15; col = mix(col, col * 0.7, seam * 0.3);
    } else if (cK > 20.5) {                                                   // 21 stone: grain, pits, stains, wet where it is worn hollow; 22 soil: clods, crumbs, wet hollows
      float soil = step(21.5, cK); vec2 q = f / mix(0.46, 0.62, soil) + off, q2 = q.yx * 3.1 + 0.37, d = vec2(0.006, 0.0); vec4 a0 = texture2D(cWear, q), b0 = texture2D(cWear, q2); vec2 wt = mix(vec2(0.3, 0.7), vec2(0.62, 0.38), soil);
      float h0 = dot(wt, vec2(a0.g, b0.g)), hx = dot(wt, vec2(texture2D(cWear, q + d).g, texture2D(cWear, q2 + d.yx * 3.1).g)), hy = dot(wt, vec2(texture2D(cWear, q + d.yx).g, texture2D(cWear, q2 + d * 3.1).g)), fine = 1.0 - smoothstep(0.004, 0.02, px);
      float pit = 1.0 - smoothstep(0.24, 0.36, h0), wet = smoothstep(0.40, 0.66, 0.75 * w1.r + 0.35 * (1.0 - h0)), crumb = smoothstep(0.70, 0.76, b0.g) * fine;
      vec3 st = col * (0.42 + 0.95 * w1.r) * (0.72 + 0.56 * b0.b) * (1.0 - 0.6 * pit); st = mix(st, st * vec3(0.62, 0.66, 0.5), smoothstep(0.5, 0.75, a0.r) * 0.7); st *= 1.0 - 0.3 * wet; // green-black where water stands
      vec3 so = col * (0.28 + 1.5 * h0 * h0 + 0.5 * a0.r) * (0.7 + 0.6 * b0.b); so = mix(so, col * 2.6 + 0.012, crumb * step(0.55, a0.b) * 0.7); so *= 1.0 - 0.4 * wet;
      col = mix(st, so, soil); S -= vec2(hx - h0, hy - h0) * mix(2.6, 6.5, soil) * (0.35 + 0.65 * fine); cRough = mix(0.82, 0.34, wet); cGloss = mix(0.2, mix(0.75, 1.0, soil), wet);
    } else if (cK > 19.5) {                                                   // 20 iron: flaked paint over red lead over rust, with runs below
      float lift = w2.g * 0.5 + w1.g * 0.5 + 0.16 * worn, chip = smoothstep(0.69, 0.702, lift), rust = smoothstep(0.735, 0.775, lift), lip = smoothstep(0.65, 0.69, lift) * (1.0 - chip), run = smoothstep(0.55, 0.8, texture2D(cWear, vec2((vCp.x + vCp.z) * 1.7, vCp.y * 0.35)).g) * (1.0 - abs(cN.y));
      col *= (0.72 + 0.5 * w1.r) * (0.94 + 0.12 * w2.b); col = mix(col, col * vec3(0.7, 0.5, 0.32), run * 0.6); col = mix(col, col * 1.35 + 0.015, lip * 0.6); col = mix(col, vec3(0.16, 0.055, 0.03) * (0.7 + 0.5 * w2.r), chip); col = mix(col, vec3(0.10, 0.048, 0.022) * (0.4 + 1.3 * w2.b), rust); col *= 1.0 - 0.4 * dirt;
      S -= vec2(texture2D(cWear, ((f + vec2(0.0015, 0.0)).yx) / 0.36 + off.yx).g - w2.g, texture2D(cWear, ((f + vec2(0.0, 0.0015)).yx) / 0.36 + off.yx).g - w2.g) * 5.0 * smoothstep(0.58, 0.69, lift); cRough = mix(0.36, 0.85, chip); cGloss = 1.1 * (1.0 - 0.85 * chip);
    } else if (cK > 12.5) {                                                          // 13 bark: along the strand, round its girth, in metres
      vec2 q = vec2(f.x * 0.55, f.y * 2.6) + off; float r0 = texture2D(cWear, q).g, r1 = texture2D(cWear, q * 2.3 + 0.37).g, ridge = 0.65 * r0 + 0.35 * r1;
      vec2 dq = vec2(0.02, 0.0); float rx = texture2D(cWear, q + dq).g, ry = texture2D(cWear, q + dq.yx).g; gr = texture2D(cGrain, f / vec2(0.9, 0.22) + off);
      float furrow = 1.0 - smoothstep(0.34, 0.56, ridge), run = smoothstep(0.52, 0.7, texture2D(cWear, vec2((vCp.x + vCp.z * 0.8) * 0.9, vCp.y * 0.07) + 0.2).r);
      col *= (0.45 + 1.1 * gr.r) * (0.75 + 0.6 * w1.r) * mix(1.0, 0.16, furrow); col = mix(col, col * vec3(1.7, 1.75, 1.7) + 0.006, smoothstep(0.6, 0.85, ridge) * 0.5);
      float mo = smoothstep(0.40, 0.62, w1.r * 0.7 + w2.r * 0.3 + 0.16 * (1.0 - smoothstep(0.7, 2.6, vCp.y)) + 0.1 * cN.y) * (1.0 - smoothstep(2.4, 5.0, vCp.y)); col = mix(col, vec3(0.03, 0.043, 0.018) * (0.35 + 1.2 * w2.b), mo * 0.7);
      col *= 1.0 - 0.45 * run; S -= vec2((rx - r0) * 1.2, (ry - r0) * 3.6) * (1.0 - 0.6 * mo); S -= (gr.gb * 2.0 - 1.0) * 0.8; cRough = mix(0.8, 0.3, run * (1.0 - mo)); cGloss = mix(0.12, 0.8, run * (1.0 - mo));
    } else if (cK < 1.5 || cK > 10.5) {                                              // 1 wood, 11 planks, 12 rubbed table top
      float seam = 0.0;
      if (cK > 10.5 && cK < 11.5) { float n = max(1.0, floor(vFace.w / 0.15 + 0.5)), q = f.y / vFace.w * n, id = floor(q), h = fract(id * 0.381 + cSeed * 5.0); gr = texture2D(cGrain, (f + vec2(h * 3.0, h * 1.7)) / vec2(1.6, 0.4)); float d = min(fract(q), 1.0 - fract(q)) * vFace.w / n; seam = 1.0 - smoothstep(0.0015, 0.005 + px, d); col *= 0.72 + 0.5 * h; S.y += (fract(q) < 0.5 ? -1.0 : 1.0) * (1.0 - smoothstep(0.003, 0.012, d)) * 0.8; }
      col *= (0.42 + 1.05 * gr.r) * (1.0 - 0.45 * gr.a); col = mix(col, col * vec3(0.5, 0.47, 0.44), dirt * 0.75);
      col = mix(col, col * 1.55 + 0.012, worn * 0.65) * (1.0 - 0.9 * seam); S -= (gr.gb * 2.0 - 1.0) * 0.7; cRough = 0.72 + 0.2 * gr.a; cGloss = 0.22;
      if (cK > 11.5) { float ring = abs(length(fract(f / 0.43 + off) - 0.5) * 0.43 - 0.045); col *= 1.0 - 0.3 * (1.0 - smoothstep(0.001, 0.004, ring)) * smoothstep(0.45, 0.6, w1.g); cGloss = 0.7 * (1.0 - 0.6 * dirt); cRough = 0.4; }
    } else if (cK < 3.5) {                                                    // 2 paint, 3 painted boards
      float seam = 0.0, lift = w2.g * 0.45 + w1.g * 0.55 + 0.2 * worn;
      if (cK > 2.5) { float n = max(1.0, floor(vFace.w / 0.17 + 0.5)), q = f.y / vFace.w * n, d = min(fract(q), 1.0 - fract(q)) * vFace.w / n; seam = 1.0 - smoothstep(0.0015, 0.005 + px, d); col *= 0.88 + 0.24 * fract(floor(q) * 0.381 + cSeed * 5.0); lift += 0.1 * (1.0 - smoothstep(0.0, 0.012, d)); S.y += (fract(q) < 0.5 ? -1.0 : 1.0) * (1.0 - smoothstep(0.003, 0.012, d)) * 0.8; }
      float chip = smoothstep(0.775, 0.79, lift), lip = smoothstep(0.74, 0.775, lift) * (1.0 - chip);
      col *= (0.74 + 0.5 * w1.r) * (0.9 + 0.2 * gr.r); col = mix(col, col * 1.3 + 0.02, lip * 0.5); col = mix(col, mix(bare, col * 0.55, smoothstep(0.25, 0.6, lum)), chip); col = mix(col, col * vec3(0.55, 0.52, 0.46), dirt * 0.6) * (1.0 - 0.85 * seam);
      col *= 1.0 - 0.35 * w1.a; S -= (gr.gb * 2.0 - 1.0) * mix(0.25, 0.7, chip); cRough = mix(0.5, 0.85, max(chip, dirt)); cGloss = 0.4 * (1.0 - chip);
    } else if (cK < 4.5) {                                                    // 4 cloth
      vec4 we = texture2D(cWeave, f / 0.19 + off); float far = smoothstep(0.0005, 0.0018, px);
      col *= mix(0.55 + 0.75 * we.r, 0.97, far) * (0.78 + 0.44 * w1.r); col = mix(col, col * vec3(0.5, 0.46, 0.38), smoothstep(0.6, 0.9, w1.g) * 0.5);
      col *= 1.0 - 0.35 * (1.0 - smoothstep(0.012, 0.016, abs(ed - 0.02) + 0.01)) * step(0.3, vFace.w); S -= (we.gb * 2.0 - 1.0) * 0.5 * (1.0 - far); S -= (vec2(texture2D(cWear, (f + vec2(0.01, 0.0)) / 1.37 + off).r, texture2D(cWear, (f + vec2(0.0, 0.01)) / 1.37 + off).r) - w1.r) * 2.4; cRough = 0.95;
    } else if (cK < 5.5) {                                                    // 5 metal: dents, scratches, rust at the edges
      float rust = smoothstep(0.62, 0.78, w1.g * 0.6 + w2.r * 0.4 + 0.22 * worn) * (1.0 - smoothstep(0.5, 0.75, lum) * 0.75) * (1.0 - 0.85 * smoothstep(0.08, 0.2, col.r - col.b));
      col *= 0.80 + 0.36 * w1.r; col += lum * 0.7 * w1.a + lum * 0.5 * worn; col = mix(col, vec3(0.16, 0.07, 0.03) * (0.5 + w2.b), rust * 0.75); col *= 1.0 - 0.32 * dirt;
      S -= (vec2(texture2D(cWear, (f + vec2(0.006, 0.0)) / 0.36 + off.yx).r, texture2D(cWear, (f + vec2(0.0, 0.006)) / 0.36 + off.yx).r) - texture2D(cWear, f / 0.36 + off.yx).r) * 0.45; cRough = mix(0.3, 0.8, max(rust, dirt * 0.6)); cGloss = 1.5 - 1.3 * rust;
    } else if (cK < 6.5) {                                                    // 6 china, enamel, tin, lacquer
      float chip = smoothstep(0.80, 0.82, w2.g * 0.6 + w1.g * 0.25 + 0.2 * worn);
      col *= 0.82 + 0.36 * w1.r; col = mix(col, vec3(0.05, 0.035, 0.03), chip * 0.8); col = mix(col, col * vec3(0.62, 0.55, 0.45), smoothstep(0.55, 0.85, w1.r) * 0.6); cRough = mix(0.2, 0.5, w1.r); cGloss = 1.3 * (1.0 - chip) * (0.5 + 0.5 * (1.0 - w1.r));
    } else if (cK < 7.5) {                                                    // 7 glazed tiles: vFace.zw is the size of one tile
      vec2 q = f / vFace.zw, id = floor(q), t = fract(q) * vFace.zw, d2 = min(t, vFace.zw - t); float d = min(d2.x, d2.y), g = 1.0 - smoothstep(0.0022, 0.0042 + px, d), h = fract(sin(dot(id, vec2(12.9, 78.2)) + cSeed * 40.0) * 4375.5), foot = w1.r * 0.6 + w2.r * 0.4;
      col *= 0.86 + 0.24 * h; float crack = smoothstep(0.93, 0.95, h) * (1.0 - smoothstep(0.0008, 0.0025 + px, abs(t.x - t.y * 0.7 - 0.02 + (w2.g - 0.5) * 0.03)));
      col = mix(col, col * vec3(0.52, 0.48, 0.40), smoothstep(0.38, 0.85, foot) * 0.75); col *= 1.0 - 0.7 * crack; col = mix(col, vec3(0.085, 0.075, 0.058) * (0.6 + w2.r), g);
      vec2 sd = sign(t - 0.5 * vFace.zw); S += sd * (1.0 - smoothstep(0.003, 0.011, d2)) * 0.7 * (1.0 - g) + (vec2(h, fract(h * 17.0)) - 0.5) * 0.09 + (w2.rg - 0.5) * 0.05; cRough = mix(0.16, 0.6, max(g, smoothstep(0.35, 0.8, foot))); cGloss = 1.6 * (1.0 - g) * (1.0 - 0.75 * smoothstep(0.35, 0.8, foot));
    } else if (cK < 8.5) {                                                    // 8 distemper: brush, smoke and damp
      float flake = smoothstep(0.80, 0.81, w1.g * 0.75 + w2.g * 0.25); col *= 0.78 + 0.34 * w1.r + 0.12 * (texture2D(cGrain, f.yx / vec2(1.1, 0.7)).r - 0.5); col = mix(col, col * vec3(0.60, 0.48, 0.32), smoothstep(0.5, 0.85, texture2D(cWear, f / 3.9 + off).r) * 0.6); col = mix(col, col * vec3(0.72, 0.70, 0.66), flake);
      col *= 1.0 - 0.35 * w1.a; S += (w2.rg - 0.5) * 0.22; cRough = 0.92;
    } else if (cK < 9.5) {                                                    // 9 leathercloth: welts, creases, a rubbed middle
      float crease = smoothstep(0.55, 0.9, texture2D(cWear, f.yx * vec2(1.0, 0.35) / 0.5 + off).a + 0.3 * w2.b); vec2 c = f / vFace.zw - 0.5; float rub = exp(-dot(c, c) * 9.0) * w1.r;
      col *= 0.8 + 0.3 * w1.r; col = mix(col, col * 1.5 + 0.01, rub * 0.7); col *= 1.0 - 0.4 * crease; col *= 1.0 - 0.45 * (1.0 - smoothstep(0.002, 0.005, abs(ed - 0.022))); S += (c * 0.5) + (vec2(w2.b, w2.r) - 0.5) * 0.07; cRough = mix(0.34, 0.55, w1.r); cGloss = 0.9;
    } else {                                                                  // 10 skins, crusts, paper
      col *= 0.62 + 0.76 * (w2.r * 0.6 + w2.b * 0.4); col = mix(col, col * vec3(0.55, 0.42, 0.3), smoothstep(0.55, 0.8, w2.g) * 0.6); S += (vec2(w2.b, w2.g) - 0.5) * 0.5; cRough = 0.6; cGloss = 0.35;
    }
    if (afloat) { float wl = vCp.y + 0.05 * (w1.g - 0.5), wet = 1.0 - smoothstep(0.10, 0.24, wl), weed = 1.0 - smoothstep(0.0, 0.11, wl), salt = (1.0 - smoothstep(0.0, 0.03, abs(wl - 0.25))) * w2.b; // wet to where the last wave reached, weed below, a line of salt above
      col *= 1.0 - 0.5 * wet; col = mix(col, vec3(0.018, 0.03, 0.014) * (0.4 + 1.2 * w2.r), weed * 0.8); col += 0.05 * salt; cRough = mix(cRough, 0.18, wet); cGloss = mix(cGloss + 0.15, 1.5, wet); }
    if (cK != 7.0 && cK != 4.0 && cK != 8.0 && cK < 12.5) { vec2 sd = sign(f - 0.5 * vFace.zw); S += sd * (1.0 - smoothstep(vec2(0.0), vec2(0.009), e2)) * 0.75; } // no edge is knife-sharp
    vec3 dpx = dFdx(vCp), dpy = dFdy(vCp); vec2 dux = dFdx(f), duy = dFdy(f); float det = dux.x * duy.y - duy.x * dux.y;
    if (abs(det) > 1e-14) { vec3 T = (dpx * duy.y - dpy * dux.y) * sign(det), B = (dpy * dux.x - dpx * duy.x) * sign(det); T /= max(length(T), 1e-9); B /= max(length(B), 1e-9); cN = normalize(cN + T * S.x + B * S.y); }
    diffuseColor.rgb = col;
  }`;
export const COAT_LAMP = (bake) => `
  { float cn = length(vCoat.xyz); vec3 n0 = normalize(vCn), albedo = diffuseColor.rgb;
    if (cK > 0.5 && cn > 0.02) { vec3 L = vCoat.xyz / cn, V = normalize(cameraPosition - vCp), H = normalize(L + V); if (dot(n0, V) < 0.0) { n0 = -n0; }
      float g = clamp((dot(cN, L) + 0.35) / (max(dot(n0, L), -0.1) + 0.35), 0.25, 1.9); totalEmissiveRadiance += albedo * ${bake} * mix(1.0, g, min(1.0, cn * 1.3));
      float nh = max(dot(cN, H), 0.0), fr = 0.05 + 0.5 * pow(1.0 - max(dot(cN, V), 0.0), 4.0), sh = mix(14.0, 120.0, 1.0 - max(cRough, 0.0)); totalEmissiveRadiance += ${bake} * pow(nh, sh) * fr * cGloss * 2.6 * cn;
      vec3 R = reflect(-V, cN); if (cK == 5.0) totalEmissiveRadiance *= mix(0.62, 1.45, smoothstep(-0.1, 0.75, R.y)) * (1.0 - 0.4 * smoothstep(0.22, 0.0, abs(R.y + 0.12))); // the room in the metal: bright above, a dark line at eye height
      totalEmissiveRadiance += ${bake} * fr * cGloss * 0.35 * smoothstep(-0.2, 0.9, dot(R, L)); }
    else totalEmissiveRadiance += albedo * ${bake}; }`;
export function wearCoat(s, maps, bake) { // s: the shader in onBeforeCompile, after the place's own replacements; bake: name of its baked light
  Object.assign(s.uniforms, maps);
  s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${COAT_VERTEX[0]}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${COAT_VERTEX[1]}`);
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${COAT_HEAD}`).replace('#include <color_fragment>', `#include <color_fragment>\n${COAT_COLOR}`)
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif (cRough >= 0.0) roughnessFactor = cRough;')
    .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif (cRough >= 0.0) normal = normalize((viewMatrix * vec4(cN * (dot(cN, cameraPosition - vCp) < 0.0 ? -1.0 : 1.0), 0.0)).xyz);')
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${COAT_LAMP(bake)}`);
}

// ---------- shade: the solids in small cells, rays through them ----------
// tris: list of [positions, index|null]; size: cell in metres. Returns open(p, n) -> 0..1 of the sky or room seen, lit(p, n, q) -> 0..1 of a lamp at q seen.
export function shadeGrid(tris, size = 0.08, lo = [-1e9, -1e9, -1e9], hi = [1e9, 1e9, 1e9]) {
  const a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9]; for (const [P] of tris) for (let i = 0; i < P.length; i++) { const k = i % 3; if (P[i] < a[k]) a[k] = P[i]; if (P[i] > b[k]) b[k] = P[i]; }
  for (let k = 0; k < 3; k++) { a[k] = Math.max(a[k], lo[k]) - size; b[k] = Math.min(b[k], hi[k]) + size; }
  const [nx, ny, nz] = [0, 1, 2].map((k) => Math.max(1, Math.ceil((b[k] - a[k]) / size))), g = new Uint8Array(nx * ny * nz);
  const a0 = a[0], a1 = a[1], a2 = a[2];
  const full = (x, y, z) => { const i = Math.floor((x - a0) / size), j = Math.floor((y - a1) / size), k = Math.floor((z - a2) / size); return i >= 0 && j >= 0 && k >= 0 && i < nx && j < ny && k < nz && g[(j * nz + k) * nx + i] === 1; };
  for (const [P, I] of tris) for (let t = 0, n = I ? I.length : P.length / 3; t < n; t += 3) {
    const [p, q, r] = [0, 1, 2].map((k) => (I ? I[t + k] : t + k) * 3); let far = false; for (let k = 0; k < 3 && !far; k++) far = (P[p + k] < a[k] && P[q + k] < a[k] && P[r + k] < a[k]) || (P[p + k] > b[k] && P[q + k] > b[k] && P[r + k] > b[k]); if (far) continue;
    const e1 = Math.hypot(P[q] - P[p], P[q + 1] - P[p + 1], P[q + 2] - P[p + 2]), e2 = Math.hypot(P[r] - P[p], P[r + 1] - P[p + 1], P[r + 2] - P[p + 2]), n1 = Math.ceil(e1 / size * 1.3), n2 = Math.ceil(e2 / size * 1.3);
    if (Math.max(e1, e2) < size * 0.7) continue; // crumbs throw no shade
    for (let i = 0; i <= n1; i++) for (let j = 0; j <= n2; j++) { const u = i / n1, v = j / n2; if (u + v > 1.0001) break; const x = Math.floor((P[p] + (P[q] - P[p]) * u + (P[r] - P[p]) * v - a[0]) / size), y = Math.floor((P[p + 1] + (P[q + 1] - P[p + 1]) * u + (P[r + 1] - P[p + 1]) * v - a[1]) / size), z = Math.floor((P[p + 2] + (P[q + 2] - P[p + 2]) * u + (P[r + 2] - P[p + 2]) * v - a[2]) / size); if (x >= 0 && y >= 0 && z >= 0 && x < nx && y < ny && z < nz) g[(y * nz + z) * nx + x] = 1; }
  }
  const DIRS = [[0, 1, 0]], Q = new Float64Array(36); for (let i = 0; i < 11; i++) { const y = 0.12 + 0.76 * ((i * 5) % 11) / 10, w = Math.sqrt(1 - y * y), t = i * 2.39996; DIRS.push([Math.cos(t) * w, y, Math.sin(t) * w]); }
  DIRS.forEach((d, i) => Q.set(d, i * 3));
  return {
    open(x, y, z, u, v, w, reach = 1.1) {
      if (x < a[0] || x > b[0] || y < a[1] || y > b[1] || z < a[2] || z > b[2]) return 1;
      let sum = 0; const lies = Math.abs(v) < 0.9, ax = lies ? w : 0, ay = lies ? 0 : -w, az = lies ? -u : v, al = Math.hypot(ax, ay, az), tx = ax / al, ty = ay / al, tz = az / al, bx = v * tz - w * ty, by = w * tx - u * tz, bz = u * ty - v * tx, o = size * 1.6; x += u * o; y += v * o; z += w * o;
      for (let i = 0; i < 36; i += 3) { const p = Q[i], q = Q[i + 1], r = Q[i + 2], dx = tx * p + u * q + bx * r, dy = ty * p + v * q + by * r, dz = tz * p + w * q + bz * r; let k = 1; for (let d = size * 0.6; d < reach; d += size * 1.1) if (full(x + dx * d, y + dy * d, z + dz * d)) { k = d / reach; break; } sum += k; }
      return sum / DIRS.length;
    },
    lit(x, y, z, u, v, w, qx, qy, qz) {
      if (x < a[0] || x > b[0] || y < a[1] || y > b[1] || z < a[2] || z > b[2]) return 1;
      const o = size * 1.6; x += u * o; y += v * o; z += w * o; const dx = qx - x, dy = qy - y, dz = qz - z, l = Math.hypot(dx, dy, dz), end = l - 0.28; for (let d = size; d < end; d += size) if (full(x + dx * d / l, y + dy * d / l, z + dz * d / l)) return Math.min(1, 0.12 + 0.25 * d / l); return 1;
    },
  };
}

// ---------- for places that keep their own geometry (harbourfront) ----------
// Where every vertex of g lies on its face; T is the unit template it was cut from, sx, sy, sz its size.
export function coatFace(g, T, shape, sx, sy, sz, id) {
  const P = T.attributes.position, N = T.attributes.normal, U = T.attributes.uv, n = P.count, f = new Float32Array(n * 4), q = new Float32Array(n), R0 = 50, per = Math.PI * Math.max(sx, sz), boards = Math.floor(id) === COAT.boards, sides = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    let a = [0, 0, 1, 1];
    if (shape === 'box' || shape === 'sheet') { const X = shape === 'box' && Math.abs(N.getX(i)) > 0.5, Y = shape === 'box' && Math.abs(N.getY(i)) > 0.5, [u, v, w, h] = X ? [P.getZ(i), P.getY(i), sz, sy] : Y ? [P.getX(i), P.getZ(i), sx, sz] : [P.getX(i), P.getY(i), sx, sy]; a = [(u + 0.5) * w, (v + 0.5) * h, w, h]; if (h > w || (boards && !Y)) a = [a[1], a[0], h, w]; }
    else if (shape === 'round') a = Math.abs(N.getY(i)) > 0.95 ? [P.getX(i) * sx + R0, P.getZ(i) * sz + R0, 2 * R0, 2 * R0] : [(P.getY(i) + 0.5) * sy, U.getX(i) * per + R0, sy, 2 * R0 + per];
    else if (shape === 'ball') a = [U.getY(i) * sy * 1.57, U.getX(i) * per + R0, 1e3, 1e3];
    f.set(a, i * 4); q[i] = shape ? id : 0;
  }
  const at = (a, k) => { const A = g.attributes.position; return new A.constructor(a, k); }; g.setAttribute('face', at(f, 4)); g.setAttribute('coat', at(q, 1));
}
// Mean direction of the lamps at every vertex; inside a zone also their shadows (into lit) and the shade of corners (into color).
export function lampSide(P, N, lamps, zones, lit, color, want, twoSided, S = 14) {
  const out = want ? new Float32Array(P.length) : null, cells = new Map(), key = (x, z) => (Math.floor(x / S) + 100) * 1000 + Math.floor(z / S) + 100;
  for (const l of lamps) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const k = key(l[0] + a * S, l[2] + b * S); (cells.get(k) ?? cells.set(k, []).get(k)).push(l); }
  for (const [k, l] of cells) cells.set(k, Float64Array.from(l.flatMap((q) => q.slice(0, 7))));
  let last = null, near = null;
  for (let i = 0; i < P.length; i += 3) {
    const x = P[i], y = P[i + 1], z = P[i + 2], u = N[i], v = N[i + 1], w = N[i + 2], zone = twoSided ? null : zones.find((q) => x > q[1] && x < q[2] && z > q[3] && z < q[4] && y < q[5]); if (!zone && !want) continue;
    let ax = 0, ay = 0, az = 0, sum = 0, seen = 0, all = 0;
    const at = key(x, z); if (at !== last) { last = at; near = cells.get(at) ?? null; }
    for (let j = 0; near !== null && j < near.length; j += 7) { const lx = near[j], ly = near[j + 1], lz = near[j + 2], r = near[j + 3], g = near[j + 4], b = near[j + 5], R = near[j + 6], dx = lx - x, dy = ly - y, dz = lz - z, d2 = dx * dx + dy * dy + dz * dz; if (d2 >= R * R) continue; const d = Math.sqrt(d2) + 1e-4, nl = (dx * u + dy * v + dz * w) / d, f = Math.max(0.06, (nl + 0.2) / 1.2) * (1 - d2 / (R * R)) ** 2 * Math.min(2.2, 1 / (0.35 + 0.55 * d2)) * (r + g + b); all += f; const s = zone && f > 0.02 && nl > -0.1 ? zone[0].lit(x, y, z, u, v, w, lx, ly, lz) * f : f; seen += s; ax += dx / d * s; ay += dy / d * s; az += dz / d * s; sum += s; }
    if (out && sum > 0) { out[i] = ax / sum; out[i + 1] = ay / sum; out[i + 2] = az / sum; }
    if (zone) { const q = all > 0 ? 0.22 + 0.78 * seen / all : 1, k = 0.25 + 0.75 * Math.min(1, zone[0].open(x, y, z, u, v, w, 1.3) * 1.12); for (let e = 0; e < 3; e++) { lit[i + e] *= q; color[i + e] *= k; } }
  }
  return out;
}
