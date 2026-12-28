// Weather: rain intensity, wetness, wind. Sim state is a pure function of (seed, t)
// so the tape is deterministic and the view can be seeked closed-form.

import { createFall } from './rain-fall.js';
import { buildCover, coverForExport } from './rain-cover.js';
import { createSplashes } from './rain-splash.js';
import { glassClock, glassLamps } from './rain-glass.js';
import { lampSites } from '../district/streetlights.js';
import { createWetGround } from './wet-ground.js';
import { WALKING } from '../district/walking.js';

const ID = 'weather';
const RAIN_SECONDS = 60;
const VOL = { x0: -40, x1: 80, z0: 0, z1: 90 }; // district bounds (contract)

// mulberry32 + string hash: kept local so the view needs no sim (closed-form per drop).
function hash32(...parts) {
  let h = 2166136261 >>> 0;
  for (const p of parts) {
    const s = String(p);
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
    h = Math.imul(h ^ 0x9e3779b9, 16777619) >>> 0;
  }
  return h >>> 0;
}
function hashUnit(seed, i, k) {
  let x = (Math.imul(seed ^ Math.imul(i, 0x9e3779b1), 0x85ebca6b) ^ Math.imul(k + 1, 0xc2b2ae35)) >>> 0;
  x ^= x >>> 16; x = Math.imul(x, 0x7feb352d) >>> 0; x ^= x >>> 15; x = Math.imul(x, 0x846ca68b) >>> 0; x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

// Seeded gust table: a few Gaussian bumps added to a smooth ramp-in/plateau.
function gustTable(seed) {
  const n = 6, g = [];
  for (let i = 0; i < n; i++) {
    g.push({ t: hashUnit(seed, i, 0) * RAIN_SECONDS, w: 2 + hashUnit(seed, i, 1) * 5, amp: 0.15 + hashUnit(seed, i, 2) * 0.3, dir: hashUnit(seed, i, 3) * Math.PI * 2 });
  }
  return g;
}

const clamp01 = (v) => Math.min(1, Math.max(0, v));

// Soft alpha texture for the puddles: an edge that fades out, not a hard disc rim.
// Canvas in the browser; in node (tests) a DataTexture from the same function.
function alphaTex(THREE, size, fn) {
  const data = new Uint8Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) data[y * size + x] = Math.round(clamp01(fn((x + 0.5) / size, (y + 0.5) / size)) * 255);
  if (typeof document === 'undefined') {
    const t = new THREE.DataTexture(data, size, size, THREE.RedFormat);
    t.needsUpdate = true;
    return t;
  }
  const cv = document.createElement('canvas'); cv.width = cv.height = size;
  const ctx = cv.getContext('2d'), img = ctx.createImageData(size, size);
  for (let i = 0; i < data.length; i++) img.data.set([data[i], data[i], data[i], 255], i * 4); // alphaMap reads green, not alpha
  ctx.putImageData(img, 0, 0);
  return new THREE.CanvasTexture(cv);
}
// Puddle alpha: radial falloff squared off by low-frequency angle wobble, so the outline
// is an irregular blob, not a circle. r is in [0,1] of the texture radius.
const puddleAlpha = (x, y) => {
  const dx = x - 0.5, dy = y - 0.5, a = Math.atan2(dy, dx);
  const edge = 0.78 + 0.12 * Math.sin(3 * a + 1.7) + 0.07 * Math.sin(5 * a + 0.4) + 0.04 * Math.sin(9 * a + 2.2);
  const e = 1 - (2 * Math.hypot(dx, dy)) / edge; // 2: dx, dy reach 0.5 at the rim; without it the square of the plane shows
  return e <= 0 ? 0 : e * e * (3 - 2 * e); // smoothstep-ish feather, wide soft rim
};

export function weatherAt(seed, t, gusts = gustTable(seed)) {
  const base = 0.35 + 0.3 * clamp01(t / 8) + 0.1 * Math.sin(t * 0.21);
  let gust = 0, wx = 1.2, wz = 0.4;
  for (const g of gusts) {
    const k = Math.exp(-(((t - g.t) / g.w) ** 2));
    gust += g.amp * k;
    wx += Math.cos(g.dir) * 3 * k;
    wz += Math.sin(g.dir) * 3 * k;
  }
  const rain = clamp01(base + gust);
  // Wetness integrates rain (closed form approx: rises with exposure, decays slowly when light).
  const wet = clamp01(1 - Math.exp(-t * 0.25 * (0.4 + rain)));
  return [rain, wet, wx, wz];
}

export function createSystem() {
  let gusts = null, state = [0, 0, 0, 0];
  return {
    name: 'weather',
    kinds: ['weather'],
    init(sim) { gusts = gustTable(sim.seed >>> 0); state = weatherAt(sim.seed >>> 0, sim.t, gusts); },
    step(sim) { state = weatherAt(sim.seed >>> 0, sim.t, gusts); },
    snapshot() { return [{ id: ID, kind: 'weather', pos: [0, 0, 0], quat: [0, 0, 0, 1], a: state.slice() }]; },
  };
}
export default createSystem;

// ---------- view ----------

function walkPoints(district, n, seed) {
  // Puddle sites sampled from walkable triangles (+lane points) with a seeded hash.
  const out = [];
  const w = district?.walkable;
  const tris = w ? w.indices.length / 3 : 0;
  const lanePts = (district?.lanes ?? []).flatMap((l) => l.points);
  for (let i = 0; i < n; i++) {
    const u = hashUnit(seed, i, 50), v = hashUnit(seed, i, 51), r = hashUnit(seed, i, 52);
    if (tris && (r < 0.6 || !lanePts.length)) {
      const ti = Math.floor(hashUnit(seed, i, 53) * tris) * 3, P = w.positions, I = w.indices;
      let a = u, b = v; if (a + b > 1) { a = 1 - a; b = 1 - b; }
      const p = (k) => [P[I[ti] * 3 + k], P[I[ti + 1] * 3 + k], P[I[ti + 2] * 3 + k]];
      const xs = p(0), zs = p(2);
      out.push([xs[0] + a * (xs[1] - xs[0]) + b * (xs[2] - xs[0]), zs[0] + a * (zs[1] - zs[0]) + b * (zs[2] - zs[0])]);
    } else if (lanePts.length) {
      const q = lanePts[Math.floor(u * lanePts.length)];
      out.push([q[0] + (v - 0.5) * 4, q[2] + (r - 0.5) * 4]);
    } else out.push([VOL.x0 + u * (VOL.x1 - VOL.x0), VOL.z0 + v * (VOL.z1 - VOL.z0)]);
  }
  return out;
}

export function createView(THREE, district, tapeMeta, { puddleCount = 24 } = {}) {
  const seed = (tapeMeta?.seed ?? 1723) >>> 0;
  const group = new THREE.Group(); group.name = 'weather';
  const cover = buildCover(THREE, district);
  const splash = createSplashes(THREE, district, cover); // rings and spray where drops land
  group.add(splash.group);
  const wetGround = createWetGround(THREE, splash.lamps, district?.group); // standing water on the road and what it mirrors
  splash.mirror(wetGround.uniforms);
  const fall = createFall(THREE, { seed, gusts: gustTable(seed), cover, lamps: splash.lamps, near: splash.near, district });
  group.add(fall.group);
  glassClock.lamps = glassLamps(THREE, district?.group, district ? lampSites().map(([x, z]) => [x, 5.05, z]) : []); glassClock.sky.value = splash.ambient; // what the water on the windows lights up with
  group.userData.film = { ...group.userData.film, cover: coverForExport(cover), splash: splash.exported(), fall: fall.exported(), wet: wetGround.exported(), glass: { lamps: glassClock.lamps.map(({ p, e }) => [...p, ...e]) } }; // what sandbox/living/rain.py gets

  // Puddles: feathered irregular wet patches (alpha-mapped, not hard discs); ripples via an
  // animated normal-ish vertex wobble in the shader time uniform.
  const puddleMat = new THREE.MeshPhysicalMaterial({ color: 0x1a1e24, roughness: 0.05, specularIntensity: 0.06, metalness: 0.0, transparent: true, opacity: 0, alphaMap: alphaTex(THREE, 256, puddleAlpha) });
  const rippleUniform = { value: 0 };
  puddleMat.onBeforeCompile = (sh) => {
    sh.uniforms.uRippleT = rippleUniform;
    sh.fragmentShader = 'uniform float uRippleT;\n' + sh.fragmentShader.replace('#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
      { vec2 pp = vViewPosition.xz * 6.0; float r = length(fract(pp) - 0.5);
        normal = normalize(normal + 0.05 * vec3(sin(r * 40.0 - uRippleT * 8.0), 0.0, cos(r * 40.0 - uRippleT * 8.0))); }`);
  };
  // Plane, not a circle: the alpha texture carries the shape (an irregular blob), and the
  // plane's uvs span the full texture (a circle's only reach r=0.5 of it).
  const puddleGeo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const puddles = [];
  for (const [x, z] of walkPoints(district, puddleCount, seed ^ 0x9d)) {
    const m = new THREE.Mesh(puddleGeo, puddleMat);
    m.position.set(x, 0.012, z);
    m.scale.set(0.5 + hashUnit(seed, puddles.length, 70) * 1.3, 1, 0.3 + hashUnit(seed, puddles.length, 71) * 0.8);
    m.rotation.y = hashUnit(seed, puddles.length, 72) * Math.PI;
    m.name = `puddle_${puddles.length}`; m.visible = !WALKING; group.add(m); puddles.push(m); // on foot they were dark clouds on the paving: standing water shows by what it mirrors (wet-ground.js)
  }

  const view = {
    group, fall, splash, puddles, wetGround,
    wetness: 0, rain: 0, wind: [0, 0],
    // Other views read these to drive road/sidewalk materials.
    wetRoad: { roughnessMul: 1, colorMul: 1 },
    // cam: the render camera, when the caller has one
    apply(stateMap, t, cam = null) {
      const st = stateMap?.get?.(ID)?.a ?? weatherAt(seed, t);
      const [rain, wet, wx, wz] = st;
      view.rain = rain; view.wetness = wet; view.wind = [wx, wz];
      view.wetRoad.roughnessMul = 1 - 0.75 * wet;
      view.wetRoad.colorMul = 1 - 0.35 * wet;

      splash.apply(stateMap, t, cam, rain, wet);
      wetGround.apply(group, t, wet, splash.view, stateMap, cam?.userData.hidden);
      fall.apply(stateMap, t, cam, st, splash.eye); // after splash: they share the lights near the camera

      rippleUniform.value = t;
      puddleMat.opacity = 0.6 * wet;
    },
  };
  view.apply(null, 0);
  return view;
}
