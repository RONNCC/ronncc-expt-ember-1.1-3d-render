// Standing water on the road: thin sheets between the grains of the asphalt, at fixed places in the world, that mirror
// the lamps and signs above and beside the street. Everywhere else the wet road is dark and matt.
// Between the pools one thin film lies over asphalt and paint alike, glossy in places and dull in others.
// The mirror image is worked out, not sampled: each source is a disc drawn out into a level bar, ripples are a slope of the
// surface, and ripples finer than a pixel only widen the image (Gaussian slopes). sandbox/living/wet_ground.py is the same
// thing in Blender: keep equal.
import { bytes } from './rain-glass.js';
import { hashCell } from './rain-splash.js';
import { lampSites } from '../district/streetlights.js';
import { OVERHEAD } from '../district/overhead.js';
import { WALKING } from '../district/walking.js';
import { FOLK, FOLK_GLSL, PUDDLE_GLSL, WET_NOW, colourful } from '../district/wet-streaks.js';
import { lampSites as quayLamps } from '../district/harbour.js';
import { LIVE, LIVE_U, texSize } from '../quality.js';

export const WET = {
  tile: 16, px: 1024,                                            // m, texels: the map of low places
  octaves: [[8, 1], [16, 0.75], [32, 0.5], [64, 0.3], [128, 0.18], [256, 0.14], [512, 0.3]], // lattice cells per tile, weight
  level: 0.505, edge: 0.018, paint: 0.02,                        // water stands where the map is above level; paint lies higher
  rippleTile: 0.4, ripplePx: 256, waves: 28, slope: [0.09, 0.02], // m, texels, waves, rms slope of the short and the long waves
  fine: WALKING ? [0.010, 0.003] : [0.014, 0.002],                                          // variance of what is finer still: where the film is dull, glossy
  gloss: WALKING ? [0.34, 0.64, 3.1] : [0.45, 0.56, 2.3], film: 0.6,                           // threshold from, to; m: size of the tile of glossy places; share of the image the film shows
  drift: WALKING ? [0.030, 0.045] : [0.11, 0.17],                // m/s; on foot the whole street shows its ripples, so they go slowly
  discs: WALKING ? 12 : 8,
};
// On foot the whole ground carries a film of water: under every sign and lamp a long soft streak about as wide as the sign, broken
// across by the ripples. In a puddle the image is only shorter and sharper; one passes into the other over the puddle's soft rim.
// How far the surface tilts across the line of sight and along it (as variances, twice), on the ground and in a puddle; how strong
// the streak on the ground is; how far the grain's own relief (the normal map) tilts it; and the slope of the ripples.
// chop: how much more a ripple leaning towards the light shows than one leaning away (in units of their usual slope).
const STREAK = { across: [0.0034, 0.0010], along: [0.030, 0.0070], dry: 0.40, grain: 0.34, chop: [0.42, 0.24] }, SLOPE = WALKING ? [0.022, 0.011] : WET.slope;
export const LAYER2 = [0.8, 0.6, 0.2]; // cos, sin, scale of the second ripple layer: waves of 0.3 to 1 m that chop the far images

// Height of the ground in the tile, 0..1 with mean 0.5.
export function lowPlaces(size = WET.px) {
  const h = new Float32Array(size * size);
  let sum = 0;
  WET.octaves.forEach(([n, w], o) => {
    sum += w;
    const g = new Float32Array(n * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) g[j * n + i] = hashCell(i, j, 40 + o, 0) / 4294967296;
    const K = new Uint16Array(size), L = new Uint16Array(size), F = new Float64Array(size);
    for (let i = 0; i < size; i++) { const u = ((i + 0.5) / size) * n, k = Math.floor(u), f = u - k; K[i] = k; L[i] = (k + 1) % n; F[i] = f * f * (3 - 2 * f); }
    for (let y = 0; y < size; y++) {
      const j = K[y], J = L[y], b = F[y];
      for (let x = 0; x < size; x++) {
        const i = K[x], I = L[x], a = F[x], p = g[j * n + i], q = g[J * n + i];
        h[y * size + x] += w * ((p + (g[j * n + I] - p) * a) * (1 - b) + (q + (g[J * n + I] - q) * a) * b);
      }
    }
  });
  for (let i = 0; i < h.length; i++) h[i] /= sum;
  return h;
}
// Slopes of a tile of small ripples from all sides (x, z per texel), rms length 1.
export function rippleSlopes(size = WET.ripplePx) {
  const s = new Float32Array(size * size * 2), rnd = (i, k) => hashCell(i, k, 60, 0) / 4294967296;
  let e = 0;
  for (let i = 0; i < WET.waves; i++) {
    const a = rnd(i, 0) * 2 * Math.PI, l = 5 + 17 * rnd(i, 1) ** 1.5, kx = Math.round(l * Math.cos(a)), kz = Math.round(l * Math.sin(a)), f = rnd(i, 2), k = Math.hypot(kx, kz) || 1, w = k ** -0.3;
    e += w * w / 2;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const c = w * Math.cos(2 * Math.PI * ((kx * (x + 0.5) + kz * (y + 0.5)) / size + f));
      s[(y * size + x) * 2] += c * kx / k; s[(y * size + x) * 2 + 1] += c * kz / k;
    }
  }
  const r = 1 / Math.sqrt(e);
  return s.map((v) => v * r);
}

// Everything the road can mirror: the lamps, what hangs over the crossing, the lit signs near the ground and the open shops.
// t: half the length of a bar along the ground (x, z).
export function mirrorDiscs(emitters, root) {
  const lamps = lampSites().map(([x, z]) => ({ p: [x, 5.05, z], n: [0, -1, 0], r: 0.25, e: [16, 11.5, 6.5] }));
  const signs = emitters.filter((l) => l.n && Math.abs(l.n[1]) < 0.5 && l.p[1] < 9 && l.e[0] + l.e[1] + l.e[2] > 1).map((l) => ({ ...l, r: 0.8 }));
  // on foot: the promenade's lamps too
  if (WALKING) lamps.push(...quayLamps().map(([x, z]) => ({ p: [x, 4.75, z], n: [0, -1, 0], r: 0.22, e: [10, 7, 3.8] })));
  const shops = [];
  root?.traverse((o) => { if (o.userData.panels) shops.push(...o.userData.panels); });
  if (WALKING) signs.push(...neonOf(root));
  const all = [...OVERHEAD, ...lamps, ...signs, ...shops].map((d) => ({ t: [0, 0], ...d }));
  if (!WALKING) return all;
  // on foot: nothing from across the harbour (its thousands of windows took every place), and red and green signs before one more amber lamp
  return all.filter((d) => d.p[2] > -60 && Math.abs(d.p[0] - 20) < 150).map((d) => {
    const over = OVERHEAD.some((o) => o.p === d.p), own = over ? 0 : colourful(...d.e), grey = (d.e[0] + d.e[1] + d.e[2]) / 3;
    return { ...d, w: over ? 0.3 : 0.6 + 2.4 * own, e: d.e.map((v) => Math.max(0, grey + (v - grey) * (0.96 + 0.06 * own)) * (over ? 0.2 : 0.55 + 0.25 * own)) };
  });
}
// The neon tubes of the house fronts (facades.js), which carry their colour in the vertices: one source per sign, 2.5 m at most.
function neonOf(root) {
  const bins = new Map();
  root?.traverse((o) => {
    if (!o.isMesh || !/fk\.neon$/.test(o.name)) return;
    const { position: P, color: C } = o.geometry.attributes, I = o.geometry.index; if (!C) return;
    const n = I ? I.count : P.count, at = (i) => (I ? I.getX(i) : i);
    for (let i = 0; i < n; i += 3) {
      const a = at(i), b = at(i + 1), c = at(i + 2), y = P.getY(a); if (y > 9) continue;
      const ux = P.getX(b) - P.getX(a), uy = P.getY(b) - y, uz = P.getZ(b) - P.getZ(a), vx = P.getX(c) - P.getX(a), vy = P.getY(c) - y, vz = P.getZ(c) - P.getZ(a);
      const w = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2, r = C.getX(a), g = C.getY(a), q = C.getZ(a), key = [P.getX(a), y, P.getZ(a)].map((v) => Math.round(v / 2.5)).join() + (r > g ? 'r' : 'g');
      let k = bins.get(key); if (!k) bins.set(key, k = { w: 0, p: [0, 0, 0], e: [0, 0, 0], lo: [1e9, 1e9], hi: [-1e9, -1e9] });
      k.w += w; k.p[0] += w * P.getX(a); k.p[1] += w * y; k.p[2] += w * P.getZ(a); k.e[0] += w * r; k.e[1] += w * g; k.e[2] += w * q;
      k.lo = [Math.min(k.lo[0], P.getX(a)), Math.min(k.lo[1], P.getZ(a))]; k.hi = [Math.max(k.hi[0], P.getX(a)), Math.max(k.hi[1], P.getZ(a))];
    }
  });
  // seen from the side it faces most: a round tube shines both ways, so each sign counts once for either side of its street
  return [...bins.values()].filter((k) => k.w > 0.02).flatMap((k) => {
    const p = k.p.map((v) => v / k.w), flat = k.hi[0] - k.lo[0] > k.hi[1] - k.lo[1], e = k.e.map((v) => 3 * v);
    return [1, -1].map((s) => ({ p, n: flat ? [0, 0, s] : [s, 0, 0], r: 0.35, e, neon: true }));
  });
}
// The WET.discs that are brightest in the ground the eye p sees along f, each judged at the spot that mirrors it. The last
// ones fade to nothing, so a source never pops in. rain -> [{...disc, k}]
const vals = new Float64Array(64), best = []; // the best n + 1, kept in order; written over every frame: this runs over hundreds of lamps and signs
export function pickDiscs(list, p, f, n = WET.discs) {
  let m = 0; const px = p[0], py = p[1], pz = p[2];
  if (py > 0.1) for (let k = 0; k < list.length; k++) {
    const D = list[k], q = D.p, d = D.n, e = D.e, s = py / (py + q[1]), gx = (q[0] - px) * s, gz = (q[2] - pz) * s, a = Math.sqrt(gx * gx + py * py + gz * gz), ux = gx / a, uy = -py / a, uz = gz / a, b = a / s; // m from eye to spot, and on to the source
    const face = -(d[0] * ux - d[1] * uy + d[2] * uz), ahead = Math.min(1, Math.max(0, 2 * (ux * f[0] + uy * f[1] + uz * f[2])));
    const v = ahead * Math.max(0, face) * (e[0] + e[1] + e[2]) / (b * b + 1) * (0.02 + 0.98 * (1 + uy) ** 5) * (D.w ?? 1) * (D.vis ?? 1) * (WALKING ? Math.min(1, Math.max(0, (95 - b) / 35)) : 1);
    if (m > n && v <= vals[n]) continue;
    let i = m > n ? n : m++;
    for (; i > 0 && vals[i - 1] < v; i--) { vals[i] = vals[i - 1]; best[i] = best[i - 1]; } vals[i] = v; best[i] = D;
  }
  const last = m > n ? vals[n] : 0, out = [];
  for (let i = 0; i < Math.min(n, m); i++) if (vals[i] > 0) out.push({ ...best[i], k: Math.min(1, 3 * (1 - last / vals[i])) });
  return out;
}

// Shared by the road and by the rings of rain-splash.js.
export const WET_GLSL = `${WALKING ? PUDDLE_GLSL : ''}
uniform sampler2D ${WALKING ? '' : 'uLow, '}uRipple; uniform vec4 uDisc[${WET.discs}]; uniform vec3 uFace[${WET.discs}], uGlow[${WET.discs}]; uniform vec2 uBar[${WET.discs}]; uniform float uTime, uWetness, uPix;${WALKING ? ' uniform float uDiscs, uFilm, uRipples;' : ''}
float standing(vec2 p, float raise) { ${WALKING ? 'return puddle(p, raise).x; ' : ''}float l = ${WET.level} + raise + 0.3 * (1.0 - uWetness); return smoothstep(l - ${WET.edge}, l + ${WET.edge}, texture2D(uLow, p / ${WET.tile.toFixed(1)}).r); }
// where the film is smooth (1) and where the stones break it (0): places a few decimetres across
float gloss(vec2 p) { return smoothstep(${WET.gloss[0]}, ${WET.gloss[1]}, texture2D(uLow, p.yx / ${WET.gloss[2]} + 0.31${WALKING ? ', 2.5' : ''}).r); }
float blurred(vec3 toEye) { float f = dot(toEye, toEye) * uPix / max(toEye.y, 0.05 * length(toEye)) / 0.022; return f * f; } // a pixel on the road against the short waves
vec2 rippleAt(vec2 p) {${WALKING ? ' if (uRipples < 0.5) return vec2(0.0);' : ''}
  float f = blurred(cameraPosition - vec3(p.x, 0.0, p.y));${WALKING ? ' if (f > 80.0) return vec2(0.0); // far off the waves are finer than a point: nothing left to read' : ''}
  vec2 a = texture2D(uRipple, (p - uTime * vec2(${WET.drift})) / ${WET.rippleTile.toFixed(1)}).rg * 8.0 - 4.0;
  vec2 q = vec2(${LAYER2[0]} * p.x + ${LAYER2[1]} * p.y, ${LAYER2[0]} * p.y - ${LAYER2[1]} * p.x);
  vec2 b = texture2D(uRipple, (q * ${LAYER2[2]} - uTime * vec2(${WET.drift[1]}, ${WET.drift[0]})) / ${WET.rippleTile.toFixed(1)}).rg * 8.0 - 4.0;
  return ${SLOPE[0]} / (1.0 + f) * a + ${SLOPE[1]} / (1.0 + f * ${(LAYER2[2] ** 2).toFixed(4)}) * vec2(${LAYER2[0]} * b.x - ${LAYER2[1]} * b.y, ${LAYER2[1]} * b.x + ${LAYER2[0]} * b.y);
}
// mirrored light at w seen along v (to the eye), surface tilted by s (= n.xz / n.y); extra: further tilt that is never blurred
vec3 mirrored(vec3 w, vec3 v, vec2 s, vec2 extra${WALKING ? ', float pool' : ''}) {
  float f = blurred(cameraPosition - w), a = 1.0 / (1.0 + f), b = 1.0 / (1.0 + f * ${(LAYER2[2] ** 2).toFixed(4)}), g = ${WALKING ? '1.0' : 'gloss(w.xz)'};
  float s2 = ${WALKING ? '0.0' : `mix(${WET.fine[0]}, ${WET.fine[1]}, g)`} + ${(SLOPE[0] ** 2).toFixed(6)} * (1.0 - a * a) + ${(SLOPE[1] ** 2).toFixed(6)} * (1.0 - b * b); vec3 c = vec3(0.0);
  s += extra;${WALKING ? `
  vec2 far = v.xz / max(length(v.xz), 1e-3), wide = vec2(-far.y, far.x); // along and across the line of sight
  s = far * dot(s, far) + wide * dot(s, wide) * 0.45;
  float chop = max(0.12, 1.0 + mix(${STREAK.chop[0].toFixed(2)}, ${STREAK.chop[1].toFixed(2)}, pool) * (0.35 + 1.3 * smoothstep(0.40, 0.60, texture2D(uLow, w.xz / 5.3 + 0.6).r)) * clamp(dot(s - extra, far) / ${(Math.hypot(...SLOPE) * 0.7).toFixed(4)}, -1.6, 2.0));` : ''}
  for (int i = 0; i < ${WET.discs}; i++) {${WALKING ? ' if (float(i) >= uDiscs) break;' : ''}
    vec3 l = uDisc[i].xyz - w; float d2 = dot(l, l), d = sqrt(d2); l /= d;
${WALKING ? '    if (dot(uFace[i], l) >= 0.0) continue; // it shines the other way\n' : ''}    vec3 h = l + v; float r = uDisc[i].w / (d * h.y), k = s2 + 0.5 * r * r, ch = h.y / length(h); vec2 q = h.xz / h.y - s, t = (uBar[i] - l.xz * dot(l.xz, uBar[i])) / (d * h.y); float t2 = dot(t, t) + 1e-9;
${WALKING ? `    float ka = k + mix(${STREAK.along.map((v) => v.toFixed(4))}, pool), kc = k + mix(${STREAK.across.map((v) => v.toFixed(4))}, pool); vec2 m = 1.0 / sqrt(vec2(ka, kc)); // measured in units of the streak's own length and width
    q = vec2(dot(q, far), dot(q, wide)) * m; t = vec2(dot(t, far), dot(t, wide)) * m; t2 = dot(t, t) + 1e-9; k = 1.0; float whole = sqrt(ka * kc);
` : ''}${WALKING ? '    vec2 q0 = q;\n' : ''}    q -= t * clamp(dot(q, t) / t2, -1.0, 1.0); // nearest point of the bar
${WALKING ? '    if (dot(q, q) > 9.0) continue; // nothing of it here\n' : ''}    float F = 0.02 + 0.98 * pow(1.0 - dot(v, h) / length(h), 5.0);
    ${WALKING ? 'vec3 one =' : 'c +='} uGlow[i] * (max(0.0, -dot(uFace[i], l)) / d2 * F * ${WALKING ? 'exp(-dot(q, q) * mix(1.0, dot(q, q), 0.45 * pool)) / (whole * ' : 'exp(-dot(q, q) / k) / ('}(${(4 * Math.PI).toFixed(4)} * k + ${(8 * Math.sqrt(Math.PI)).toFixed(4)} * sqrt(k * t2)) * ch * ch * ch * ch * max(v.y, 0.05)));${WALKING ? '\n    if (pool > 0.02) one *= mix(1.0, 0.55 + 0.80 * smoothstep(0.38, 0.66, textureLod(uLow, q0 * vec2(0.05, 0.11) + float(i) * 0.37, 3.0).r), pool); // a sign or a shop is no plain board: letters, shelves, dark gaps\n    one = mix(vec3(dot(one, vec3(0.3, 0.5, 0.2))), one, 0.82) * 1.12 * chop; c += one / (1.0 + mix(2.6, 1.9, pool) * max(one.r, max(one.g, one.b))); // a soft ceiling: a streak keeps its colour' : ''}
  }
  return (${WALKING ? '1.0' : '0.25 + 0.75 * g'}) * min(c, vec3(4.0));
}${WALKING ? '\nvec3 mirrored(vec3 w, vec3 v, vec2 s, vec2 extra) { return mirrored(w, v, s, extra, 1.0); }' : ''}`;

const RAISE = { ...(WALKING ? { flags: 0.05, setts: 0.02, trackBed: 0 } : {}), asphalt: 0, zebra: WET.paint, sidewalk: 0.05, plaza: 0.05, 'asphalt.patch': 0, gutter: 0, paint: WET.paint, paintYellow: WET.paint };
export function createWetGround(THREE, emitters, district) {
  const list = mirrorDiscs(emitters, district), N = WET.discs;
  const tex = (data, size, format) => { const t = new THREE.DataTexture(data, size, size, format); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; };
  const live = typeof document !== 'undefined'; // tests need no picture
  const uniforms = {
    uLow: { value: live ? tex(bytes(lowPlaces(texSize(WET.px, 512)), 255, 0.5), texSize(WET.px, 512), THREE.RedFormat) : null },
    uRipple: { value: live ? tex(new Uint8Array(WET.ripplePx ** 2 * 4).fill(255), WET.ripplePx, THREE.RGBAFormat) : null },
    uDisc: { value: Array.from({ length: N }, () => new THREE.Vector4()) }, uFace: { value: Array.from({ length: N }, () => new THREE.Vector3()) }, uGlow: { value: Array.from({ length: N }, () => new THREE.Vector3()) },
    uBar: { value: Array.from({ length: N }, () => new THREE.Vector2()) }, uTime: { value: 0 }, uWetness: { value: 0 }, uPix: { value: 0.001 },
    ...(WALKING ? { uDiscs: LIVE_U.discs, uFilm: LIVE_U.film, uRipples: LIVE_U.ripples } : {}),
  };
  if (WALKING) WET_NOW.uLow.value = uniforms.uLow.value;
  if (live) { const s = rippleSlopes(), d = uniforms.uRipple.value.image.data; for (let i = 0; i < s.length / 2; i++) for (let c = 0; c < 2; c++) d[i * 4 + c] = Math.max(0, Math.min(255, (s[i * 2 + c] / 8 + 0.5) * 255 + 0.5)); }
  const done = new WeakSet();
  function patch(m) {
    if (done.has(m) || !(m.name in RAISE) || !m.isMeshStandardMaterial) return;
    done.add(m);
    const before = m.onBeforeCompile, key = m.customProgramCacheKey?.() ?? '', raise = RAISE[m.name].toFixed(3);
    m.onBeforeCompile = (sh, r) => {
      before?.call(m, sh, r);
      Object.assign(sh.uniforms, uniforms, WALKING ? WET_NOW : {});
      const own = sh.fragmentShader.includes('gWater'); // district/ground.js has puddles of its own: only their mirror image is missing
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWetPos;').replace('#include <project_vertex>', `#include <project_vertex>
        { vec4 wp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          wp = instanceMatrix * wp;
        #endif
        vWetPos = (modelMatrix * wp).xyz; }`);
      if (WALKING && own) sh.fragmentShader = sh.fragmentShader.replace(PUDDLE_GLSL, ''); // it comes with WET_GLSL, which stands before it
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWetPos;${WET_GLSL}${WALKING ? FOLK_GLSL : ''}`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          float water = ${own ? 'gWater * uWetness' : WALKING ? `0.0; { vec2 pool = puddle(vWetPos.xz, 0.0) * uWetness; water = pool.x; roughnessFactor = mix(mix(roughnessFactor, 0.85, uWetness), 0.32, water); diffuseColor.rgb *= mix(0.78, 0.68, pool.y) * (1.0 - 0.12 * water); }` : `standing(vWetPos.xz, ${raise}); roughnessFactor = mix(mix(roughnessFactor, 0.85, uWetness), 0.2, water)`};`)
        .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>${WALKING ? '\nmaterial.specularF90 *= mix(0.6, 0.42, water); material.specularColorBlended *= mix(1.0, 0.7, water); // lamps and signs are mirrored below: of the general glow of the night a puddle keeps little, or it lies there as a pale rag' : ''}`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          float film = ${WALKING ? `uWetness * mix(${STREAK.dry} * uFilm * clamp(1.0 + 4.0 * (texture2D(uLow, vWetPos.xz / 3.1).r - textureLod(uLow, vWetPos.xz / 3.1, log2(float(textureSize(uLow, 0).x) / 64.0)).r), 0.22, 1.5), 1.0, water)` : `max(water, ${WET.film} * uWetness)`};
          if (film > 0.01 && cameraPosition.y > vWetPos.y) ${WALKING ? `{ vec2 rip = rippleAt(vWetPos.xz) * mix(0.3, 1.0, float(!(vWetPos.y > 0.1))); vec3 gn = inverseTransformDirection(normal, viewMatrix); vec2 stones = gn.xz / max(gn.y, 0.4) * ${STREAK.grain.toFixed(2)} * (1.0 - water); float free = cameraPosition.y < 6.0 ? folkFree(vWetPos, dot(rip, vec2(1.2))) : 1.0;
            diffuseColor.rgb *= 0.42 + 0.58 * free; // the dark of who stands there, broken by the ripples
            totalEmissiveRadiance += 1.7 * film * free * mirrored(vWetPos, normalize(cameraPosition - vWetPos), rip, stones, water); }` : 'totalEmissiveRadiance += 1.7 * film * mirrored(vWetPos, normalize(cameraPosition - vWetPos), rippleAt(vWetPos.xz), vec2(0.0));'} // 1.7 as in rain-splash.js`);
    };
    m.customProgramCacheKey = () => `${key}|wet${raise}`;
    m.needsUpdate = true;
  }
  let root = null;
  // The lit saloon of the tram runs along with her: a bar of windows on either side (on foot).
  const saloon = [1, -1].map((side) => ({ side, p: [0, 1e3, 0], n: [0, 0, 1], r: 0.6, e: [8, 5.75, 3.4], t: [0, 0] })), all = WALKING ? [...list, ...saloon] : list;
  const tram = (state) => {
    const s = state?.get?.('tram0'), on = s && s.pos[1] > -2;
    for (const d of saloon) {
      if (!on) { d.p[1] = 1e3; continue; }
      const [qx, qy, qz, qw] = s.quat, fx = 1 - 2 * (qy * qy + qz * qz), fz = 2 * (qx * qz - qw * qy);
      d.n[0] = -fz * d.side; d.n[2] = fx * d.side; d.t[0] = fx * 4.6; d.t[1] = fz * 4.6; d.p[0] = s.pos[0] + d.n[0] * 1.15; d.p[1] = 2.2; d.p[2] = s.pos[2] + d.n[2] * 1.15;
    }
  };
  // What stands behind houses is not mirrored: asked again after every step, and faded out and in.
  const askedAt = [1e9, 0, 0];
  const veil = (eye, hidden) => {
    const p = eye.p, again = hidden && Math.hypot(p[0] - askedAt[0], p[1] - askedAt[1], p[2] - askedAt[2]) > 0.4; if (again) for (let i = 0; i < 3; i++) askedAt[i] = p[i];
    for (const d of all) {
      if (again) { const [x, y, z] = d.p; d.shut = y < 900 && hidden(x - 0.3, y - 0.3, z - 0.3, x + 0.3, y + 0.3, z + 0.3); }
      const to = d.shut ? 0 : 1; d.vis = d.vis === undefined ? to : d.vis + Math.max(-0.08, Math.min(0.08, to - d.vis));
    }
  };
  // The people nearest ahead, from the soft shadows drawn at their feet (locals.js, skinned-peds.js).
  const soles = [], near = Array.from({ length: FOLK }, () => ({ d: 0, x: 0, z: 0 }));
  const folk = (eye) => {
    if (soles.length < 2) { soles.length = 0; for (const n of ['local_shadow', 'ped_shadow']) { const m = root?.getObjectByName(n); if (m?.instanceMatrix) soles.push(m); } }
    let n = 0; const [px, , pz] = eye.p, [fx, , fz] = eye.f;
    if (eye.p[1] < 6) for (const m of soles) for (let k = 0, a = m.instanceMatrix.array; k < m.count; k++) {
      const x = a[k * 16 + 12], z = a[k * 16 + 14], dx = x - px, dz = z - pz, d = dx * dx + dz * dz; if (d > 324 || d < 0.2 || dx * fx + dz * fz < 0 || (n === FOLK && d >= near[n - 1].d)) continue;
      let i = n < FOLK ? n++ : n - 1; const o = near[i]; for (; i > 0 && near[i - 1].d > d; i--) near[i] = near[i - 1]; near[i] = o; o.d = d; o.x = x; o.z = z;
    }
    for (let i = 0; i < n; i++) { WET_NOW.uFolk.value[i * 3] = near[i].x; WET_NOW.uFolk.value[i * 3 + 1] = near[i].z; WET_NOW.uFolk.value[i * 3 + 2] = 1.55; }
    WET_NOW.uFolkN.value = n;
  };
  return {
    uniforms, list,
    apply(group, t, wet, eye, state = null, hidden = null) {
      if (WALKING) { tram(state); veil(eye, hidden); }
      let top = group; while (top.parent) top = top.parent;
      if (top !== root) { root = top; root.traverse((o) => { if (o.isMesh) [].concat(o.material).forEach(patch); }); }
      if (WALKING) { WET_NOW.uStreakT.value = t; folk(eye); }
      uniforms.uTime.value = t; uniforms.uWetness.value = wet; uniforms.uPix.value = eye.px;
      const s = pickDiscs(all, eye.p, eye.f, WALKING ? LIVE.discs : N);
      for (let i = 0; i < N; i++) {
        const d = s[i];
        uniforms.uDisc.value[i].set(...(d ? d.p : [0, 1e3, 0]), d ? d.r : 1); uniforms.uFace.value[i].set(...(d ? d.n : [0, -1, 0]));
        uniforms.uGlow.value[i].set(...(d ? d.e : [0, 0, 0])).multiplyScalar(d ? d.k : 0); uniforms.uBar.value[i].set(...(d ? d.t : [0, 0]));
      }
    },
    exported: () => ({ discs: list.map(({ p, n, r, e, t }) => [...p, ...n, r, ...e, ...t].map((v) => +v.toFixed(2))) }),
  };
}
