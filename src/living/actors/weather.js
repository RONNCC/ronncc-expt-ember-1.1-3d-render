// Weather: rain intensity, wetness, wind. Sim state is a pure function of (seed, t)
// so the tape is deterministic and the view can be seeked closed-form.

import { lampSites } from '../district/streetlights.js';
import { buildCover, coverForExport } from './rain-cover.js';

const ID = 'weather';
const LAMP_H = 5.05; // streetlamp globe height (district/streetlights.js)
const RAIN_SECONDS = 60;
// Volume of falling drops: district bounds (contract x -40..80, z 0..90), drops 0..24 m.
const VOL = { x0: -40, x1: 80, z0: 0, z1: 90, h: 24 };
const DROP_COUNT = 36000;
const FALL_SPEED = 9; // m/s terminal velocity of rain
// Streaks are drawn at a near-constant angular width, so far drops stay about a pixel wide
// (a real 4 mm drop is sub-pixel past a few metres and vanishes). Depth then comes from
// length (world-sized, so it shrinks with distance) and additive brightness.
const STREAK_LEN = 0.55;
const STREAK_RADIUS = 0.002;
const STREAK_ANGLE = 0.0013; // width as a fraction of frame height (~1.2 px at 960)
const NEAR_CULL = 3; // m from camera: closer drops are hidden (DOF turns them into blobs)
const NEAR_RAMP_END = 9; // m: width and brightness ramp from 0 at NEAR_CULL to full here
const FADE_START = 12, FADE_END = 48; // m: brightness falls between these, to FAR_LEVEL
const FAR_LEVEL = 0.14; // far haze brightness relative to the near/mid layer
const FAR_THIN = 0.7; // share of drops dropped past FADE_START + 24 m
const LAMP_REACH = 4; // m: horizontal radius of the lit cone under a streetlamp
const LAMP_GAIN = 4; // extra brightness of a drop on the lamp axis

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

// Soft alpha textures for the ground decals: a puddle edge that fades out instead of a
// hard disc rim, and a splash ring that is a faint blur rather than a stamped O.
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
  for (let i = 0; i < data.length; i++) img.data.set([255, 255, 255, data[i]], i * 4);
  ctx.putImageData(img, 0, 0);
  return new THREE.CanvasTexture(cv);
}
// Puddle alpha: radial falloff squared off by low-frequency angle wobble, so the outline
// is an irregular blob, not a circle. r is in [0,1] of the texture radius.
const puddleAlpha = (x, y) => {
  const dx = x - 0.5, dy = y - 0.5, a = Math.atan2(dy, dx);
  const edge = 0.78 + 0.12 * Math.sin(3 * a + 1.7) + 0.07 * Math.sin(5 * a + 0.4) + 0.04 * Math.sin(9 * a + 2.2);
  const e = 1 - Math.hypot(dx, dy) / edge;
  return e <= 0 ? 0 : e * e * (3 - 2 * e); // smoothstep-ish feather, wide soft rim
};
// Splash alpha: a soft core with a few broken-off droplets. No outline: a closed thin ring
// read as a circle stamped on the dry-looking crossing paint.
const splashAlpha = (x, y) => {
  let a = Math.exp(-(((x - 0.5) ** 2 + (y - 0.5) ** 2) / 0.012)) * 0.6;
  for (const [dx, dy] of [[0.27, 0.08], [-0.19, 0.22], [-0.24, -0.15], [0.08, -0.29]]) a += Math.exp(-(((x - 0.5 - dx) ** 2 + (y - 0.5 - dy) ** 2) / 0.0025));
  return a;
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
  // Splash/puddle sites sampled from walkable triangles (+lane points) with a seeded hash.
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

export function createView(THREE, district, tapeMeta, { dropCount = DROP_COUNT, splashCount = 2000, puddleCount = 24 } = {}) {
  const seed = (tapeMeta?.seed ?? 1723) >>> 0;
  const group = new THREE.Group(); group.name = 'weather';
  const cover = buildCover(THREE, district);
  group.userData.film = { ...group.userData.film, cover: coverForExport(cover) }; // what sandbox/living/rain.py gets
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3(), col = new THREE.Color();

  const dropGeo = new THREE.CylinderGeometry(STREAK_RADIUS, STREAK_RADIUS, STREAK_LEN, 3, 1, true);
  const dropMat = new THREE.MeshBasicMaterial({ color: 0xaabbcc, transparent: true, opacity: 0.2, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const drops = new THREE.InstancedMesh(dropGeo, dropMat, dropCount);
  drops.name = 'rain'; drops.frustumCulled = false; drops.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  group.add(drops);

  // Splashes: one in three sites, small and faint: rain freckle, not painted decals.
  const ringN = Math.round(splashCount / 3);
  const ringGeo = new THREE.PlaneGeometry(0.09, 0.09).rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0x8fa3b5, transparent: true, opacity: 0.1, depthWrite: false, alphaMap: alphaTex(THREE, 128, splashAlpha) });
  const rings = new THREE.InstancedMesh(ringGeo, ringMat, ringN);
  rings.name = 'splashes'; rings.frustumCulled = false; rings.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  group.add(rings);
  const splashSites = walkPoints(district, ringN, seed ^ 0x51);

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
    m.name = `puddle_${puddles.length}`; group.add(m); puddles.push(m);
  }

  const lamps = lampSites();
  const view = {
    group, drops, rings, puddles,
    wetness: 0, rain: 0, wind: [0, 0],
    // Other views read these to drive road/sidewalk materials.
    wetRoad: { roughnessMul: 1, colorMul: 1 },
    // cam: the render camera, when the caller has one; without it no depth cull/fade runs.
    apply(stateMap, t, cam = null) {
      const st = stateMap?.get?.(ID)?.a ?? weatherAt(seed, t);
      const [rain, wet, wx, wz] = st;
      view.rain = rain; view.wetness = wet; view.wind = [wx, wz];
      view.wetRoad.roughnessMul = 1 - 0.75 * wet;
      view.wetRoad.colorMul = 1 - 0.35 * wet;

      // Streaks: each drop has a seeded phase; position is pure f(seed, i, t). Wind is
      // applied as current slant + drift with the current wind (no history) => seek-safe.
      const active = Math.round(dropCount * rain);
      dir.set(wx, -FALL_SPEED, wz).normalize();
      q.setFromUnitVectors(up, dir);
      // World metres per unit of frame height at 1 m, so width follows the lens (tele vs wide).
      const lens = cam ? 2 * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2) / cam.zoom : 1;
      const W = VOL.x1 - VOL.x0, D = VOL.z1 - VOL.z0;
      for (let i = 0; i < dropCount; i++) {
        if (i >= active) { m4.makeScale(0, 0, 0); drops.setMatrixAt(i, m4); continue; }
        const fallT = VOL.h / FALL_SPEED;
        const ph = t / fallT + hashUnit(seed, i, 0);
        const cyc = Math.floor(ph), f = ph - cyc; // per-cycle respawn location
        const y = VOL.h * (1 - f);
        const x = VOL.x0 + ((hashUnit(seed, i, 1 + cyc * 3) * W + wx * f * fallT) % W + W) % W;
        const z = VOL.z0 + ((hashUnit(seed, i, 2 + cyc * 3) * D + wz * f * fallT) % D + D) % D;
        p.set(x, y, z);
        // Depth layers, pure f(i, t, cam) so still seek-safe.
        let w = 1, level = 1, near = 1;
        if (cam) {
          const d = cam.position.distanceTo(p);
          if (d < NEAR_CULL) { m4.makeScale(0, 0, 0); drops.setMatrixAt(i, m4); continue; }
          // Long sightlines stack far drops into static: keep fewer of them with distance.
          if (hashUnit(seed, i, 9) > 1 - FAR_THIN * clamp01((d - FADE_START) / 24)) { m4.makeScale(0, 0, 0); drops.setMatrixAt(i, m4); continue; }
          const u = clamp01((d - NEAR_CULL) / (NEAR_RAMP_END - NEAR_CULL));
          near = u * u * (3 - 2 * u);
          w = Math.max(1, (d * lens * STREAK_ANGLE) / (2 * STREAK_RADIUS)) * near;
          level = 1 - (1 - FAR_LEVEL) * clamp01((d - FADE_START) / (FADE_END - FADE_START));
        }
        // Drops falling through a lamp's cone catch its warm light.
        let lit = 0;
        for (const [lx, lz] of lamps) {
          const r2 = (x - lx) ** 2 + (z - lz) ** 2;
          if (r2 < LAMP_REACH * LAMP_REACH && y < LAMP_H) lit = Math.max(lit, 1 - Math.sqrt(r2) / LAMP_REACH);
        }
        // Uneven brightness and length, so the sheet does not read as a regular screen.
        const h = hashUnit(seed, i, 7);
        const b = level * near * (0.45 + 1.1 * h * h);
        const g = lit * LAMP_GAIN;
        drops.setColorAt(i, col.setRGB(b * (1 + 1.3 * g), b * (1 + 0.8 * g), b * (1 + 0.25 * g)));
        s.set(w, 0.7 + 0.6 * hashUnit(seed, i, 8), w);
        m4.compose(p, q, s); drops.setMatrixAt(i, m4);
      }
      drops.instanceMatrix.needsUpdate = true;
      if (drops.instanceColor) drops.instanceColor.needsUpdate = true;
      // Faint per streak; the rain reads from their number.
      dropMat.opacity = 0.06 + 0.12 * rain;

      // Splashes: 0.3 s life, growing from a dot; phase seeded per site.
      // r = f*(a + b*f): zero at spawn (a dot, not a pop) and capped at 1.8 so splashes
      // never grow into decals. Pure f(seed, i, t).
      const life = 0.3, activeS = Math.round(ringN * rain);
      for (let i = 0; i < ringN; i++) {
        const f = ((t / life + hashUnit(seed, i, 90)) % 1 + 1) % 1;
        const r = i < activeS ? f * (0.6 + 1.2 * f) : 0;
        const [x, z] = splashSites[i];
        m4.makeScale(r, 1, r).setPosition(x, 0.015, z); rings.setMatrixAt(i, m4);
      }
      rings.instanceMatrix.needsUpdate = true;
      ringMat.opacity = 0.12 * rain;

      rippleUniform.value = t;
      puddleMat.opacity = 0.6 * wet;
    },
  };
  view.apply(null, 0);
  return view;
}
