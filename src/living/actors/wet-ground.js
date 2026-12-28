// Standing water on the road: thin sheets between the grains of the asphalt, at fixed places in the world, that mirror
// the lamps and signs above and beside the street. Everywhere else the wet road is dark and matt.
// The mirror image is worked out, not sampled: each source is a disc, ripples are a slope of the surface, and ripples finer
// than a pixel only widen the image (Gaussian slopes). sandbox/living/wet_ground.py is the same thing in Blender: keep equal.
import { bytes } from './rain-glass.js';
import { hashCell } from './rain-splash.js';
import { lampSites } from '../district/streetlights.js';
import { OVERHEAD } from '../district/overhead.js';
import { WALKING } from '../district/walking.js';
import { lampSites as quayLamps } from '../district/harbour.js';
import { LIVE, LIVE_U, texSize } from '../quality.js';

export const WET = {
  tile: 16, px: 1024,                                            // m, texels: the map of low places
  octaves: [[8, 1], [16, 0.75], [32, 0.5], [64, 0.3], [128, 0.18], [256, 0.14], [512, 0.3]], // lattice cells per tile, weight
  level: 0.505, edge: 0.018, paint: 0.02,                        // water stands where the map is above level; paint lies higher
  rippleTile: 1.3, ripplePx: 256, waves: 28, slope: 0.06, fine: 0.010, // m, texels, waves, rms slope, variance of what is finer
  stones: [0.42, 0.58, 1.7],                                      // threshold from, to; m: size of the tile that mottles it
  drift: [0.11, 0.17],                                           // m/s
  discs: WALKING ? 12 : 8,
  // on foot: the film of rain between the puddles mirrors too, spread by the grain of the ground into long broken streaks
  film: 0.035, filmGain: 0.75,                                    // variance of its slopes, strength against 1.7 of standing water
};
export const LAYER2 = [0.8, 0.6, 1.37]; // cos, sin, scale of the second ripple layer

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
// Slopes of a tile of wind ripples (x, z per texel), rms length 1.
export function rippleSlopes(size = WET.ripplePx) {
  const s = new Float32Array(size * size * 2), rnd = (i, k) => hashCell(i, k, 60, 0) / 4294967296;
  let e = 0;
  for (let i = 0; i < WET.waves; i++) {
    const a = 0.5 + (rnd(i, 0) - 0.5) * 1.5, l = 5 + 17 * rnd(i, 1) ** 1.5, kx = Math.round(l * Math.cos(a)), kz = Math.round(l * Math.sin(a)), f = rnd(i, 2), k = Math.hypot(kx, kz) || 1, w = k ** -0.3;
    e += w * w / 2;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const c = w * Math.cos(2 * Math.PI * ((kx * (x + 0.5) + kz * (y + 0.5)) / size + f));
      s[(y * size + x) * 2] += c * kx / k; s[(y * size + x) * 2 + 1] += c * kz / k;
    }
  }
  const r = 1 / Math.sqrt(e);
  return s.map((v) => v * r);
}

// Everything the road can mirror: the lamps, what hangs over the crossing, and the lit signs near the ground.
export function mirrorDiscs(emitters) {
  const lamps = lampSites().map(([x, z]) => ({ p: [x, 5.05, z], n: [0, -1, 0], r: 0.25, e: [16, 11.5, 6.5] }));
  // on foot: the promenade's lamps too, and lit shop fronts as wide as they are, so that they lay their colour on the road
  if (WALKING) lamps.push(...quayLamps().map(([x, z]) => ({ p: [x, 4.75, z], n: [0, -1, 0], r: 0.22, e: [10, 7, 3.8] })));
  const signs = emitters.filter((l) => l.n && Math.abs(l.n[1]) < 0.5 && l.p[1] < 9 && l.e[0] + l.e[1] + l.e[2] > 1).map((l) => (WALKING && l.p[1] < 4.2 ? { ...l, r: 1.1, e: l.e.map((v) => v * 2.4) } : { ...l, r: 0.8 }));
  return [...OVERHEAD, ...lamps, ...signs];
}
// The WET.discs that matter most to the ground ahead of the eye p looking along f. The last ones fade to nothing, so a
// source never pops in. rain -> [{...disc, k}]
export function pickDiscs(list, p, f, n = WET.discs) {
  const ax = p[0] + f[0] * 12, az = p[2] + f[2] * 12;
  const w = ({ p: q, n: d, e }) => {
    const dx = ax - q[0], dz = az - q[2], l = dx * dx + q[1] * q[1] + dz * dz + 1;
    return (e[0] + e[1] + e[2]) / l * Math.max(0, d[0] * dx - d[1] * q[1] + d[2] * dz) / Math.sqrt(l);
  };
  const s = []; // the best n + 1, kept in order: cheaper every frame than sorting them all
  for (const d of list) {
    const v = w(d); let i = s.length; if (i > n && v <= s[n][0]) continue;
    const e = i > n ? s.pop() : [0, null]; e[0] = v; e[1] = d; i = s.length; s.push(e);
    for (; i > 0 && s[i - 1][0] < v; i--) s[i] = s[i - 1]; s[i] = e;
  }
  const last = s[n]?.[0] ?? 0;
  return s.slice(0, n).filter(([v]) => v > 0).map(([v, d]) => ({ ...d, k: Math.min(1, 3 * (1 - last / v)) }));
}

// Shared by the road and by the rings of rain-splash.js.
export const WET_GLSL = `
uniform sampler2D uLow, uRipple; uniform vec4 uDisc[${WET.discs}]; uniform vec3 uFace[${WET.discs}], uGlow[${WET.discs}]; uniform float uTime, uWetness, uPix;${WALKING ? ' uniform float uDiscs, uFilm, uRipples;' : ''}
float standing(vec2 p, float raise) { float l = ${WET.level} + raise + 0.3 * (1.0 - uWetness); return smoothstep(l - ${WET.edge}, l + ${WET.edge}, texture2D(uLow, p / ${WET.tile.toFixed(1)}).r); }
// the film is thinnest over the stones and shows them: the mirror image is mottled at the size of a hand and less
float stones(vec2 p) { return 0.2 + smoothstep(${WET.stones[0]}, ${WET.stones[1]}, texture2D(uLow, p.yx / ${WET.stones[2]} + 0.31).r); }
vec2 rippleAt(vec2 p) {${WALKING ? ' if (uRipples < 0.5) return vec2(0.0);' : ''}
  vec2 a = texture2D(uRipple, (p - uTime * vec2(${WET.drift})) / ${WET.rippleTile.toFixed(1)}).rg * 8.0 - 4.0;
  vec2 q = vec2(${LAYER2[0]} * p.x + ${LAYER2[1]} * p.y, ${LAYER2[0]} * p.y - ${LAYER2[1]} * p.x);
  vec2 b = texture2D(uRipple, (q * ${LAYER2[2]} - uTime * vec2(${WET.drift[1]}, ${WET.drift[0]})) / ${WET.rippleTile.toFixed(1)}).rg * 8.0 - 4.0;
  return ${(WET.slope * Math.SQRT1_2).toFixed(4)} * (a + vec2(${LAYER2[0]} * b.x - ${LAYER2[1]} * b.y, ${LAYER2[1]} * b.x + ${LAYER2[0]} * b.y));
}
// mirrored light at w seen along v (to the eye), surface tilted by s (= n.xz / n.y); extra: further tilt that is never blurred
float wetSpread = 0.0;
vec3 mirrored(vec3 w, vec3 v, vec2 s, vec2 extra) {
  float foot = length(cameraPosition - w) * uPix / max(v.y, 0.05) / 0.07, a = 1.0 / (1.0 + foot * foot);
  float s2 = wetSpread + ${WET.fine} + ${(WET.slope ** 2).toFixed(6)} * (1.0 - a * a); vec3 c = vec3(0.0);
  s = s * a + extra;
  for (int i = 0; i < ${WET.discs}; i++) {${WALKING ? ' if (float(i) >= uDiscs) break;' : ''}
    vec3 l = uDisc[i].xyz - w; float d2 = dot(l, l), d = sqrt(d2); l /= d;
    vec3 h = l + v; float r = uDisc[i].w / (d * h.y), k = s2 + 0.5 * r * r, ch = h.y / length(h); vec2 q = h.xz / h.y - s;
    float F = 0.02 + 0.98 * pow(1.0 - dot(v, h) / length(h), 5.0);
    c += uGlow[i] * (max(0.0, -dot(uFace[i], l)) / d2 * F * exp(-dot(q, q) / k) / (${(4 * Math.PI).toFixed(4)} * k * ch * ch * ch * ch * max(v.y, 0.05)));
  }
  return min(c, vec3(4.0));
}`;

const RAISE = { ...(WALKING ? { flags: 0.05, setts: 0.02 } : {}),  asphalt: 0, zebra: WET.paint, sidewalk: 0.05, plaza: 0.05, 'asphalt.patch': 0, gutter: 0, paint: WET.paint, paintYellow: WET.paint };
export function createWetGround(THREE, emitters) {
  const list = mirrorDiscs(emitters), N = WET.discs;
  const tex = (data, size, format) => { const t = new THREE.DataTexture(data, size, size, format); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; };
  const live = typeof document !== 'undefined'; // tests need no picture
  const uniforms = {
    uLow: { value: live ? tex(bytes(lowPlaces(texSize(WET.px, 512)), 255, 0.5), texSize(WET.px, 512), THREE.RedFormat) : null },
    uRipple: { value: live ? tex(new Uint8Array(WET.ripplePx ** 2 * 4).fill(255), WET.ripplePx, THREE.RGBAFormat) : null },
    uDisc: { value: Array.from({ length: N }, () => new THREE.Vector4()) }, uFace: { value: Array.from({ length: N }, () => new THREE.Vector3()) }, uGlow: { value: Array.from({ length: N }, () => new THREE.Vector3()) },
    uTime: { value: 0 }, uWetness: { value: 0 }, uPix: { value: 0.001 },
    ...(WALKING ? { uDiscs: LIVE_U.discs, uFilm: LIVE_U.film, uRipples: LIVE_U.ripples } : {}),
  };
  if (live) { const s = rippleSlopes(), d = uniforms.uRipple.value.image.data; for (let i = 0; i < s.length / 2; i++) for (let c = 0; c < 2; c++) d[i * 4 + c] = Math.max(0, Math.min(255, (s[i * 2 + c] / 8 + 0.5) * 255 + 0.5)); }
  const done = new WeakSet();
  function patch(m) {
    if (done.has(m) || !(m.name in RAISE) || !m.isMeshStandardMaterial) return;
    done.add(m);
    const before = m.onBeforeCompile, key = m.customProgramCacheKey?.() ?? '', raise = RAISE[m.name].toFixed(3);
    m.onBeforeCompile = (sh, r) => {
      before?.call(m, sh, r);
      Object.assign(sh.uniforms, uniforms);
      const own = sh.fragmentShader.includes('gWater'); // district/ground.js has puddles of its own: only their mirror image is missing
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWetPos;').replace('#include <project_vertex>', `#include <project_vertex>
        { vec4 wp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          wp = instanceMatrix * wp;
        #endif
        vWetPos = (modelMatrix * wp).xyz; }`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWetPos;${WET_GLSL}`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          float water = ${own ? 'gWater * uWetness' : `standing(vWetPos.xz, ${raise}); roughnessFactor = mix(mix(roughnessFactor, 0.85, uWetness), 0.2, water)`};`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
${WALKING ? `
          wetSpread = ${WET.film} * (1.0 - water) * (1.0 - water);
          if (cameraPosition.y > vWetPos.y && (uFilm > 0.5 || water > 0.02)) totalEmissiveRadiance += mix(${WET.filmGain} * uWetness * uFilm, 1.7, water) * stones(vWetPos.xz) * mirrored(vWetPos, normalize(cameraPosition - vWetPos), rippleAt(vWetPos.xz), vec2(0.0));` : `
          if (water > 0.01 && cameraPosition.y > vWetPos.y) totalEmissiveRadiance += 1.7 * water * stones(vWetPos.xz) * mirrored(vWetPos, normalize(cameraPosition - vWetPos), rippleAt(vWetPos.xz), vec2(0.0)); // 1.7 as in rain-splash.js`}`);
    };
    m.customProgramCacheKey = () => `${key}|wet${raise}`;
    m.needsUpdate = true;
  }
  let root = null;
  // The lit saloon of the tram runs along with her: three patches of window a side (on foot).
  const saloon = Array.from({ length: 6 }, () => ({ p: [0, 1e3, 0], n: [0, 0, 1], r: 1.3, e: [7, 5, 2.9] })), all = WALKING ? [...list, ...saloon] : list;
  const tram = (state) => {
    const s = state?.get?.('tram0'), on = s && s.pos[1] > -2;
    for (let i = 0; i < 6; i++) {
      const d = saloon[i]; if (!on) { d.p[1] = 1e3; continue; }
      const [qx, qy, qz, qw] = s.quat, fx = 1 - 2 * (qy * qy + qz * qz), fz = 2 * (qx * qz - qw * qy), a = ((i % 3) - 1) * 3.3, side = i < 3 ? 1 : -1;
      d.n[0] = -fz * side; d.n[2] = fx * side; d.p[0] = s.pos[0] + fx * a + d.n[0] * 1.15; d.p[1] = 2.1; d.p[2] = s.pos[2] + fz * a + d.n[2] * 1.15;
    }
  };
  return {
    uniforms, list,
    apply(group, t, wet, eye, state = null) {
      if (WALKING) tram(state);
      let top = group; while (top.parent) top = top.parent;
      if (top !== root) { root = top; root.traverse((o) => { if (o.isMesh) [].concat(o.material).forEach(patch); }); }
      uniforms.uTime.value = t; uniforms.uWetness.value = wet; uniforms.uPix.value = eye.px;
      const s = pickDiscs(all, eye.p, eye.f, WALKING ? LIVE.discs : N);
      for (let i = 0; i < N; i++) {
        const d = s[i];
        uniforms.uDisc.value[i].set(...(d ? d.p : [0, 1e3, 0]), d ? d.r : 1); uniforms.uFace.value[i].set(...(d ? d.n : [0, -1, 0]));
        uniforms.uGlow.value[i].set(...(d ? d.e : [0, 0, 0])).multiplyScalar(d ? d.k : 0);
      }
    },
    exported: () => ({ discs: list.map(({ p, n, r, e }) => [...p, ...n, r, ...e].map((v) => +v.toFixed(2))) }),
  };
}
