// The wet road and what it mirrors. Its surface comes out of a simulation (wet-sim.js): a tile of asphalt and one of paint, with
// the water that rain left on them and the waves of falling drops, as slopes and as the variance of the slopes that are finer
// than a pixel. Two turned scales of the tile take turns, so that no repeat shows. Deep water stands at fixed low places.
// The mirror image is worked out here, not sampled: each source is a disc drawn out into a level bar, the slopes tilt it and
// the variance widens it. sandbox/living/wet_ground.py is the same thing in Blender: keep equal.
import { bytes } from './rain-glass.js';
import { hashCell } from './rain-splash.js';
import { SIM, tile, waves, half } from './wet-sim.js';
import { lampSites } from '../district/streetlights.js';
import { OVERHEAD } from '../district/overhead.js';
import { WALKING } from '../district/walking.js';
import { lampSites as quayLamps } from '../district/harbour.js';
import { LIVE, LIVE_U } from '../quality.js';

export const WET = {
  tile: 16, px: 1024,                                            // m, texels: the map of low places
  octaves: [[8, 1], [16, 0.75], [32, 0.5], [64, 0.3], [128, 0.18], [256, 0.14], [512, 0.3]], // lattice cells per tile, weight
  level: 0.505, edge: 0.018, paint: 0.02,                        // water stands where the map is above level; paint lies higher
  patch: [0.44, 0.56, 3.1],                                      // where the second scale of the tile takes over: map from, to, m: size of the map there
  drain: [0.38, 0.66, 2.3], bare: 0.4,                          // high places have shed their film: map from, to, m; share of the image that is left there
  steep: 1.8, grain: 0.4,                                        // the unevenness that is seen, exaggerated; share of the finest stones' spread that the film leaves: light breaks into dabs and does not wash out
  still: 0.12, fine: 0.0006,                                     // share of the stones' slopes that deep water shows; variance everywhere
  discs: WALKING ? 12 : 8,
};
export const LAYER2 = [0.8, 0.6, 0.83]; // cos, sin, scale of the second layer of the tile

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
// Everything the road can mirror: the lamps, what hangs over the crossing, the lit signs near the ground and the open shops.
// t: half the length of a bar along the ground (x, z).
export function mirrorDiscs(emitters, root) {
  const lamps = lampSites().map(([x, z]) => ({ p: [x, 5.05, z], n: [0, -1, 0], r: 0.25, e: [16, 11.5, 6.5] }));
  const signs = emitters.filter((l) => l.n && Math.abs(l.n[1]) < 0.5 && l.p[1] < 9 && l.e[0] + l.e[1] + l.e[2] > 1).map((l) => ({ ...l, r: 0.8 }));
  // on foot: the promenade's lamps too
  if (WALKING) lamps.push(...quayLamps().map(([x, z]) => ({ p: [x, 4.75, z], n: [0, -1, 0], r: 0.22, e: [10, 7, 3.8] })));
  const shops = [];
  root?.traverse((o) => { if (o.userData.panels) shops.push(...o.userData.panels); });
  return [...OVERHEAD, ...lamps, ...signs, ...shops].map((d) => ({ t: [0, 0], ...d }));
}
// The WET.discs that are brightest in the ground the eye p sees along f, each judged at the spot that mirrors it. The last
// ones fade to nothing, so a source never pops in. rain -> [{...disc, k}]
export function pickDiscs(list, p, f, n = WET.discs) {
  const w = ({ p: q, n: d, e }) => {
    const s = p[1] / (p[1] + q[1]), g = [(q[0] - p[0]) * s, -p[1], (q[2] - p[2]) * s], a = Math.hypot(...g), u = g.map((v) => v / a), b = a / s; // m from eye to spot, and on to the source
    const face = -(d[0] * u[0] - d[1] * u[1] + d[2] * u[2]), ahead = Math.min(1, Math.max(0, 2 * (u[0] * f[0] + u[1] * f[1] + u[2] * f[2])));
    return ahead * Math.max(0, face) * (e[0] + e[1] + e[2]) / (b * b + 1) * (0.02 + 0.98 * (1 + u[1]) ** 5);
  };
  const s = []; // the best n + 1, kept in order: cheaper every frame than sorting them all
  for (const d of p[1] > 0.1 ? list : []) {
    const v = w(d); let i = s.length; if (i > n && v <= s[n][0]) continue;
    const e = i > n ? s.pop() : [0, null]; e[0] = v; e[1] = d; i = s.length; s.push(e);
    for (; i > 0 && s[i - 1][0] < v; i--) s[i] = s[i - 1]; s[i] = e;
  }
  const last = s[n]?.[0] ?? 0;
  return s.slice(0, n).filter(([v]) => v > 0).map(([v, d]) => ({ ...d, k: Math.min(1, 3 * (1 - last / v)) }));
}

const WAVE_RANGE = 0.5; // slopes of the waves as bytes: -0.25..0.25
// Shared by the road and by the rings of rain-splash.js.
export const WET_GLSL = `
uniform sampler2D uSim, uWaves; uniform vec4 uDisc[${WET.discs}]; uniform vec3 uFace[${WET.discs}], uGlow[${WET.discs}]; uniform vec2 uBar[${WET.discs}]; uniform float uWetness;${WALKING ? ' uniform float uDiscs, uFilm, uRipples;' : ''} float wetVar = 0.0, wetFilm = 1.0;
float lowAt(vec2 p) { return texture2D(uSim, p).a; }
float standing(vec2 p, float raise) { float l = ${WET.level} + raise + 0.3 * (1.0 - uWetness); return smoothstep(l - ${WET.edge}, l + ${WET.edge}, lowAt(p / ${WET.tile.toFixed(1)})); }
// slope of the surface (n.xz / n.y); wetVar: variance of what is finer than the pixel (LEAN: mean square less square of the mean); wetFilm: how far a film covers the stones
vec2 wetSurface(vec2 p, float water) {${WALKING ? ' if (uRipples < 0.5) { wetVar = 0.012; wetFilm = 0.4 + 0.6 * water; return vec2(0.0); }' : ''}
  float w = clamp((lowAt(p.yx / ${WET.patch[2]} + 0.31) - ${WET.patch[0]}) / ${(WET.patch[1] - WET.patch[0]).toFixed(3)}, 0.0, 1.0), still = 1.0 - ${(1 - WET.still).toFixed(3)} * water;
  mat2 turn = mat2(${LAYER2[0]}, ${LAYER2[1]}, ${-LAYER2[1]}, ${LAYER2[0]});
  vec2 a = p / ${SIM.tile}, b = (vec2(${LAYER2[0]} * p.x + ${LAYER2[1]} * p.y, ${LAYER2[0]} * p.y - ${LAYER2[1]} * p.x) * ${LAYER2[2]} + vec2(0.37, 0.0)) / ${SIM.tile};
  vec3 s = texture2D(uSim, a).rgb, t = texture2D(uSim, b).rgb; t.xy = turn * t.xy; s = mix(s, t, w);
  vec2 r = mix(texture2D(uWaves, a).rg, turn * texture2D(uWaves, b).rg, w) * ${WAVE_RANGE.toFixed(1)} - ${WAVE_RANGE.toFixed(1)} * 0.50196;
  wetVar = max(s.z - dot(s.xy, s.xy), 0.0) * still * ${WET.grain} + ${WET.fine};
  wetFilm = mix(${WET.bare}, 1.0, max(water, smoothstep(${WET.drain[0]}, ${WET.drain[1]}, lowAt(p.yx / ${WET.drain[2]} + 0.31) + 0.02 - s.z))); // where stones stand bare first
  return s.xy * still * ${WET.steep.toFixed(2)} + r;
}
vec2 rippleAt(vec2 p) { return wetSurface(p, 1.0); } // for the rings of rain-splash.js, which are drawn on standing water
// mirrored light at w seen along v (to the eye), surface tilted by s; extra: further tilt
vec3 mirrored(vec3 w, vec3 v, vec2 s, vec2 extra) {
  float s2 = wetVar; vec3 c = vec3(0.0);
  s += extra;
  for (int i = 0; i < ${WET.discs}; i++) {${WALKING ? ' if (float(i) >= uDiscs) break;' : ''}
    vec3 l = uDisc[i].xyz - w; float d2 = dot(l, l), d = sqrt(d2); l /= d;
    vec3 h = l + v; float r = uDisc[i].w / (d * h.y), k = s2 + 0.5 * r * r, ch = h.y / length(h); vec2 q = h.xz / h.y - s, t = (uBar[i] - l.xz * dot(l.xz, uBar[i])) / (d * h.y); float t2 = dot(t, t) + 1e-9;
    q -= t * clamp(dot(q, t) / t2, -1.0, 1.0); // nearest point of the bar
    float F = 0.02 + 0.98 * pow(1.0 - dot(v, h) / length(h), 5.0);
    c += uGlow[i] * (max(0.0, -dot(uFace[i], l)) / d2 * F * exp(-dot(q, q) / k) / ((${(4 * Math.PI).toFixed(4)} * k + ${(8 * Math.sqrt(Math.PI)).toFixed(4)} * sqrt(k * t2)) * ch * ch * ch * ch * max(v.y, 0.05)));
  }
  return wetFilm * min(c, vec3(4.0));
}`;

const RAISE = { asphalt: 0, zebra: WET.paint, sidewalk: 0.05, plaza: 0.05, 'asphalt.patch': 0, gutter: 0, paint: WET.paint, paintYellow: WET.paint };
export const waveFrame = (t) => { const n = SIM.loop * SIM.fps; return ((Math.floor(t * SIM.fps + 1e-3) % n) + n) % n; };
// The two tiles with all their smaller copies, the map of low places in their alpha, and the loop of waves.
function simulated(THREE) {
  const n = SIM.px, low = half(lowPlaces(), WET.px, 1), stone = tile(0), paint = tile(1);
  const sims = [stone, paint].map(({ m }) => {
    for (let i = 0; i < low.length; i++) m[i * 4 + 3] = low[i];
    const mipmaps = [];
    for (let k = n, a = m; ; a = half(a, k), k >>= 1) { mipmaps.push({ data: Uint16Array.from(a, THREE.DataUtils.toHalfFloat), width: k, height: k }); if (k === 1) break; }
    const t = new THREE.DataTexture(mipmaps[0].data, n, n, THREE.RGBAFormat, THREE.HalfFloatType);
    t.mipmaps = mipmaps; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; t.needsUpdate = true;
    return t;
  });
  return { sims, frames: waves(stone.depth).map((s) => bytes(s, 255 / WAVE_RANGE, 128.5)) };
}
export function createWetGround(THREE, emitters, district) {
  const list = mirrorDiscs(emitters, district), N = WET.discs;
  const live = typeof document !== 'undefined'; // tests need no picture
  const { sims, frames } = live ? simulated(THREE) : { sims: [null, null], frames: null };
  const uniforms = {
    uSim: { value: sims[0] }, uWaves: { value: null },
    uDisc: { value: Array.from({ length: N }, () => new THREE.Vector4()) }, uFace: { value: Array.from({ length: N }, () => new THREE.Vector3()) }, uGlow: { value: Array.from({ length: N }, () => new THREE.Vector3()) },
    uBar: { value: Array.from({ length: N }, () => new THREE.Vector2()) }, uWetness: { value: 0 },
    ...(WALKING ? { uDiscs: LIVE_U.discs, uFilm: LIVE_U.film, uRipples: LIVE_U.ripples } : {}),
  };
  if (live) { const t = uniforms.uWaves.value = new THREE.DataTexture(frames[0], SIM.wavePx, SIM.wavePx, THREE.RGFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; }
  const done = new WeakSet();
  function patch(m) {
    if (done.has(m) || !(m.name in RAISE) || !m.isMeshStandardMaterial) return;
    done.add(m);
    const before = m.onBeforeCompile, key = m.customProgramCacheKey?.() ?? '', raise = RAISE[m.name].toFixed(3);
    m.onBeforeCompile = (sh, r) => {
      before?.call(m, sh, r);
      Object.assign(sh.uniforms, uniforms, raise === WET.paint.toFixed(3) ? { uSim: { value: sims[1] } } : null);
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
          if (uWetness > 0.01 && cameraPosition.y > vWetPos.y) { vec2 tilt = wetSurface(vWetPos.xz, water); totalEmissiveRadiance += 1.7 * uWetness${WALKING ? ' * mix(uFilm, 1.0, water)' : ''} * mirrored(vWetPos, normalize(cameraPosition - vWetPos), tilt, vec2(0.0)); } // 1.7 as in rain-splash.js`);
    };
    m.customProgramCacheKey = () => `${key}|wet${raise}`;
    m.needsUpdate = true;
  }
  let root = null, arm = [];
  // The lit saloon of the tram runs along with her: a bar of windows on either side (on foot).
  const saloon = [1, -1].map((side) => ({ side, p: [0, 1e3, 0], n: [0, 0, 1], r: 0.6, e: [16, 11.5, 6.8], t: [0, 0] })), all = WALKING ? [...list, ...saloon] : list;
  const tram = (state) => {
    const s = state?.get?.('tram0'), on = s && s.pos[1] > -2;
    for (const d of saloon) {
      if (!on) { d.p[1] = 1e3; continue; }
      const [qx, qy, qz, qw] = s.quat, fx = 1 - 2 * (qy * qy + qz * qz), fz = 2 * (qx * qz - qw * qy);
      d.n[0] = -fz * d.side; d.n[2] = fx * d.side; d.t[0] = fx * 4.6; d.t[1] = fz * 4.6; d.p[0] = s.pos[0] + d.n[0] * 1.15; d.p[1] = 2.2; d.p[2] = s.pos[2] + d.n[2] * 1.15;
    }
  };
  return {
    uniforms, list,
    apply(group, t, wet, eye, state = null) {
      if (WALKING) tram(state);
      let top = group; while (top.parent) top = top.parent;
      if (top !== root) { root = top; root.traverse((o) => { if (o.isMesh) [].concat(o.material).forEach(patch); }); arm = []; root.traverse((o) => { if (o.name === 'overhead.arm') arm.push(o); }); }
      if (!WALKING) for (const o of arm) o.visible = eye.p[1] < 12; // the mast's arm hangs in the way of the shots from above
      uniforms.uWetness.value = wet;
      const w = uniforms.uWaves.value, f = frames && frames[waveFrame(t)];
      if (w && w.image.data !== f) { w.image.data = f; w.needsUpdate = true; }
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
