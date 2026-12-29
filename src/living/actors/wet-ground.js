// The wet road and what it mirrors. Its surface comes out of a simulation (wet-sim.js): a tile of asphalt and one of paint, with
// the water that rain left on them and the waves of falling drops, as slopes and as the variance of the slopes that are finer
// than a pixel. Two turned scales of the tile take turns, so that no repeat shows. Deep water stands at fixed low places.
// The mirror image is worked out here, not sampled: each source is a disc drawn out into a level bar, the slopes tilt it and
// the variance widens it. sandbox/living/wet_ground.py is the same thing in Blender: keep equal.
import { bytes } from './rain-glass.js';
import { SIM, tile, waves, half } from './wet-sim.js';
import { WALKING } from '../district/walking.js';
import { LOW, lowPlaces, mirrorDiscs, pickDiscs } from './wet-lights.js';
import { WALK_GLSL, createWalkGround } from './wet-ground-walk.js';
export { lowPlaces, mirrorDiscs, pickDiscs };

export const WET = {
  ...LOW,
  patch: [0.44, 0.56, 3.1],                                      // where the second scale of the tile takes over: map from, to, m: size of the map there
  drain: [0.38, 0.66, 2.3], bare: 0.15,                          // high places have shed their film: map from, to, m; share of the image that is left there
  steep: 1, grain: 0.9,                                        // the unevenness that is seen, exaggerated; share of the finest stones' spread that the film leaves: light breaks into dabs and does not wash out
  // Where feet and wheels have worn the crossing hollow a smooth film stands, broken by the finest stones: x, z, half sizes (m), how much it shows. rest: what the road round them shows
  pools: [[14.4, 33.7, 2.4, 1.1, 1.1], [16.6, 28.7, 2.9, 0.6, 1.9], [14.81, 32.13, 0.55, 0.7, 2.6], [14.75, 33.45, 1.2, 0.62, 3.8], [16.3, 26.6, 0.4, 0.22, 2.4], [15, 26.9, 0.45, 0.25, 2.4], [16.35, 27.72, 0.6, 0.3, 3.4], [14.95, 27.5, 0.55, 0.3, 3.4], [14.2, 30.4, 1.7, 1.3, 1.2], [16.5, 33.9, 1, 0.32, 2.6], [14.1, 34.48, 0.62, 0.4, 2], [17.5, 28.8, 1.3, 0.5, 3.4], [15.8, 33.8, 0.75, 0.42, 4.2], [15.3, 28.6, 0.8, 0.35, 3.6]],
  ragged: 2.4, torn: 0.9, soft: 0.25, rest: 0.4, crisp: [0.4, 0.13], // steep and grain in the pools: light breaks into fine grain there, and washes out on the road round them
  wind: [[0.058, 0.9, 0.3], [0.034, 0.9, 0.75]], gust: 0.26, warp: 8, calm: [7, 9.5, 0.35, 0.012], // ripples that the wind draws on the pools: m, direction; steepest slope; how crooked they run
  still: 0.5,  fine: 0.0006,                                     // share of the stones' slopes that deep water shows; variance everywhere
};
export const LAYER2 = [0.8, 0.6, 0.83]; // cos, sin, scale of the second layer of the tile

const WAVE_RANGE = 0.5; // slopes of the waves as bytes: -0.25..0.25
// Shared by the road and by the rings of rain-splash.js.
export const WET_GLSL = WALKING ? WALK_GLSL : `
uniform sampler2D uSim, uWaves; uniform vec4 uDisc[${WET.discs}]; uniform vec3 uFace[${WET.discs}], uGlow[${WET.discs}]; uniform vec2 uBar[${WET.discs}]; uniform float uWetness, uNow; float wetVar = 0.0, wetFilm = 1.0;
float lowAt(vec2 p) { return texture2D(uSim, p).a; }
float standing(vec2 p, float raise) { float l = ${WET.level} + raise + 0.3 * (1.0 - uWetness); return smoothstep(l - ${WET.edge}, l + ${WET.edge}, lowAt(p / ${WET.tile.toFixed(1)})); }
// slope of the surface (n.xz / n.y); wetVar: variance of what is finer than the pixel (LEAN: mean square less square of the mean); wetFilm: how far a film covers the stones
vec2 wetSurface(vec2 p, float water) {
  float w = clamp((lowAt(p.yx / ${WET.patch[2]} + 0.31) - ${WET.patch[0]}) / ${(WET.patch[1] - WET.patch[0]).toFixed(3)}, 0.0, 1.0), still = 1.0 - ${(1 - WET.still).toFixed(3)} * water;
  mat2 turn = mat2(${LAYER2[0]}, ${LAYER2[1]}, ${-LAYER2[1]}, ${LAYER2[0]});
  vec2 a = p / ${SIM.tile}, b = (vec2(${LAYER2[0]} * p.x + ${LAYER2[1]} * p.y, ${LAYER2[0]} * p.y - ${LAYER2[1]} * p.x) * ${LAYER2[2]} + vec2(0.37, 0.0)) / ${SIM.tile};
  vec3 s = texture2D(uSim, a).rgb, t = texture2D(uSim, b).rgb; t.xy = turn * t.xy; s = mix(s, t, w);
  vec2 r = mix(texture2D(uWaves, a).rg, turn * texture2D(uWaves, b).rg, w) * ${WAVE_RANGE.toFixed(1)} - ${WAVE_RANGE.toFixed(1)} * 0.50196;
  float stones = max(s.z - dot(s.xy, s.xy), 0.0) * still;
  wetFilm = mix(${WET.bare}, 1.0, max(water, smoothstep(${WET.drain[0]}, ${WET.drain[1]}, lowAt(p.yx / ${WET.drain[2]} + 0.31) + 0.02 - s.z))); // where stones stand bare first
  float pool = 0.0, rag = ${WET.ragged.toFixed(2)} * (lowAt(p / 1.7) - 0.5) + ${WET.torn.toFixed(2)} * (lowAt(p / 0.47 + vec2(0.3, 0.7)) - 0.5);
  ${WET.pools.map(([x, z, a, b, k]) => `pool = max(pool, ${k.toFixed(2)} * smoothstep(0.0, ${WET.soft.toFixed(2)}, 1.0 - length((p - vec2(${x.toFixed(2)}, ${z.toFixed(2)})) / vec2(${a.toFixed(2)}, ${b.toFixed(2)})) + rag));`).join('\n  ')}
  wetFilm = max(wetFilm * ${WET.rest.toFixed(2)}, pool); pool = min(pool, 1.0);
  float ruf[2]; ruf[0] = lowAt(p / 1.3 + vec2(0.21, 0.4)) - 0.5; ruf[1] = lowAt(p / 1.9 + vec2(0.63, 0.7)) - 0.5; vec2 wind = vec2(0.0); float blur = 0.0, high, near, px = max(length(dFdx(p)), length(dFdy(p))); // ripples finer than the pixel only widen the image
  ${WET.wind.map(([l, x, z], i) => { const q = Math.hypot(x, z), k = `vec2(${(x / q).toFixed(4)}, ${(z / q).toFixed(4)})`, w = 2 * Math.PI; return `high = ${WET.gust.toFixed(3)} * pool * max(0.0, ruf[${i}] * 5.0 + 0.5); near = clamp(2.0 - ${(3 / l).toFixed(3)} * px, 0.0, 1.0); blur += high * high * (1.0 - near * near); wind += ${k} * (high * near * sin(${w.toFixed(5)} * (dot(p, ${k}) / ${l} + ${WET.warp.toFixed(1)} * ruf[${i}]) - ${(w / l * 0.25).toFixed(4)} * uNow));`; }).join('\n  ')}
  wetVar = stones * mix(${WET.grain.toFixed(2)}, ${WET.crisp[1].toFixed(2)}, pool) + ${WET.fine} + blur;
  float far = clamp((length(cameraPosition - vec3(p.x, 0.0, p.y)) - ${WET.calm[0].toFixed(1)}) / ${(WET.calm[1] - WET.calm[0]).toFixed(1)}, 0.0, 1.0), calm = mix(${WET.calm[2]}, 1.0, far); wetVar = wetVar * calm + pow(1.0 - far, 4.0) * ${WET.calm[3]}; wetFilm *= sqrt(calm); // close by, the waves would stand out like a relief: a dull sheen instead
  return calm * (s.xy * still * mix(${WET.steep.toFixed(2)}, ${WET.crisp[0].toFixed(2)}, pool) + r + wind);
}
vec2 rippleAt(vec2 p) { return wetSurface(p, 1.0); } // for the rings of rain-splash.js, which are drawn on standing water
// mirrored light at w seen along v (to the eye), surface tilted by s; extra: further tilt
vec3 mirrored(vec3 w, vec3 v, vec2 s, vec2 extra) {
  float s2 = wetVar; vec3 c = vec3(0.0);
  s += extra;
  for (int i = 0; i < ${WET.discs}; i++) {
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
  if (WALKING) return createWalkGround(THREE, emitters, district);
  const list = mirrorDiscs(emitters, district), N = WET.discs;
  const live = typeof document !== 'undefined'; // tests need no picture
  const { sims, frames } = live ? simulated(THREE) : { sims: [null, null], frames: null };
  const uniforms = {
    uSim: { value: sims[0] }, uWaves: { value: null },
    uDisc: { value: Array.from({ length: N }, () => new THREE.Vector4()) }, uFace: { value: Array.from({ length: N }, () => new THREE.Vector3()) }, uGlow: { value: Array.from({ length: N }, () => new THREE.Vector3()) },
    uBar: { value: Array.from({ length: N }, () => new THREE.Vector2()) }, uWetness: { value: 0 }, uNow: { value: 0 },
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
          if (uWetness > 0.01 && cameraPosition.y > vWetPos.y) { vec2 tilt = wetSurface(vWetPos.xz, water); totalEmissiveRadiance += 1.7 * uWetness * mirrored(vWetPos, normalize(cameraPosition - vWetPos), tilt, vec2(0.0)); } // 1.7 as in rain-splash.js`);
    };
    m.customProgramCacheKey = () => `${key}|wet${raise}`;
    m.needsUpdate = true;
  }
  let root = null, arm = [];
  return {
    uniforms, list,
    apply(group, t, wet, eye) {
      let top = group; while (top.parent) top = top.parent;
      if (top !== root) { root = top; root.traverse((o) => { if (o.isMesh) [].concat(o.material).forEach(patch); }); arm = []; root.traverse((o) => { if (o.name === 'overhead.arm') arm.push(o); }); }
      for (const o of arm) o.visible = eye.p[1] < 12; // the mast's arm hangs in the way of the shots from above
      uniforms.uWetness.value = wet; uniforms.uNow.value = t;
      const w = uniforms.uWaves.value, f = frames && frames[waveFrame(t)];
      if (w && w.image.data !== f) { w.image.data = f; w.needsUpdate = true; }
      const s = pickDiscs(list, eye.p, eye.f);
      for (let i = 0; i < N; i++) {
        const d = s[i];
        uniforms.uDisc.value[i].set(...(d ? d.p : [0, 1e3, 0]), d ? d.r : 1); uniforms.uFace.value[i].set(...(d ? d.n : [0, -1, 0]));
        uniforms.uGlow.value[i].set(...(d ? d.e : [0, 0, 0])).multiplyScalar(d ? d.k : 0); uniforms.uBar.value[i].set(...(d ? d.t : [0, 0]));
      }
    },
    exported: () => ({ discs: list.map(({ p, n, r, e, t }) => [...p, ...n, r, ...e, ...t].map((v) => +v.toFixed(2))) }),
  };
}
