// Weather: rain intensity, wetness, wind. Sim state is a pure function of (seed, t)
// so the tape is deterministic and the view can be seeked closed-form.

const ID = 'weather';
const RAIN_SECONDS = 60;
// Volume of falling drops: district bounds (contract x -40..80, z 0..90), drops 0..24 m.
const VOL = { x0: -40, x1: 80, z0: 0, z1: 90, h: 24 };
const DROP_COUNT = 20000;
const FALL_SPEED = 9; // m/s terminal velocity of rain
// Fine drizzle, not scratches: short thin streaks, culled close to the lens
// (near drops render metres long and bury the subject) and faded with distance.
const STREAK_LEN = 0.3;
const STREAK_RADIUS = 0.002;
const NEAR_CULL = 1.5; // m from camera: closer drops are hidden
const NEAR_RAMP_END = 4; // m: width and opacity ramp from 0 at NEAR_CULL to full here
const FADE_START = 15, FADE_END = 70; // m: streak length tapers between these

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
// Splash ring alpha: gaussian about the ring radius (uv radius 0.35..0.5 on the ring geometry).
// Soft band: a hard thin edge aliases into a stamped O at 4K, a wider gaussian reads as water.
const ringAlpha = (x, y) => {
  const d = Math.hypot(x - 0.5, y - 0.5);
  return Math.exp(-(((d - 0.44) / 0.02) ** 2)) * 0.5;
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

export function createView(THREE, district, tapeMeta, { dropCount = DROP_COUNT, splashCount = 1500, puddleCount = 24 } = {}) {
  const seed = (tapeMeta?.seed ?? 1723) >>> 0;
  const group = new THREE.Group(); group.name = 'weather';
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3(), col = new THREE.Color();

  const dropGeo = new THREE.CylinderGeometry(STREAK_RADIUS, STREAK_RADIUS, STREAK_LEN, 3, 1, true);
  const dropMat = new THREE.MeshBasicMaterial({ color: 0xaabbcc, transparent: true, opacity: 0.35, depthWrite: false });
  const drops = new THREE.InstancedMesh(dropGeo, dropMat, dropCount);
  drops.name = 'rain'; drops.frustumCulled = false; drops.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  group.add(drops);

  // Splash rings: a faint blurred ring, not a stamped O. One in three sites, a gaussian
  // alpha instead of a hard outline, and low opacity: rain freckle, not painted decals.
  // Each site splashes on its own seeded cycle (see apply): life, max radius and phase
  // vary per site, and a fifth of the instances re-splash an earlier site as an echo ring.
  const ringN = Math.round(splashCount / 3);
  const ringGeo = new THREE.PlaneGeometry(0.24, 0.24).rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0x8fa3b5, transparent: true, opacity: 0.06, depthWrite: false, alphaMap: alphaTex(THREE, 128, ringAlpha) });
  const rings = new THREE.InstancedMesh(ringGeo, ringMat, ringN);
  rings.name = 'splashes'; rings.frustumCulled = false; rings.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  group.add(rings);
  const splashSites = walkPoints(district, ringN, seed ^ 0x51);

  // Splash crowns: a tiny open cone that pops up with the ring's birth and is gone in the
  // first fifth of its life - the droplet the flat ring alone cannot show. One per few
  // sites, sharing the ring's life/phase so the two read as one splash.
  const crownN = Math.round(ringN / 4);
  const crownGeo = new THREE.CylinderGeometry(0.0025, 0.011, 0.028, 4, 1, true);
  const crownMat = new THREE.MeshBasicMaterial({ color: 0x9fb4c6, transparent: true, opacity: 0.05, depthWrite: false, side: THREE.DoubleSide });
  const crowns = new THREE.InstancedMesh(crownGeo, crownMat, crownN);
  crowns.name = 'splash_crowns'; crowns.frustumCulled = false; crowns.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  group.add(crowns);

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

  const view = {
    group, drops, rings, crowns, puddles,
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
        // Depth: hide drops at the lens (metres-long at 1 m), shorten and dim far ones
        // so drizzle reads as layers instead of a starfield. Radius stays so they show.
        let k = 1, fade = 1, near = 1;
        if (cam) {
          const d = cam.position.distanceTo(p);
          if (d < NEAR_CULL) { m4.makeScale(0, 0, 0); drops.setMatrixAt(i, m4); continue; }
          // Near ramp: a drop a metre from the lens projects metres wide, so it reads as a
          // white bar over the windshield. Thin and dim it instead of drawing the full streak.
          const u = Math.min(1, Math.max(0, (d - NEAR_CULL) / (NEAR_RAMP_END - NEAR_CULL)));
          near = u * u * (3 - 2 * u);
          k = 1 - 0.7 * Math.min(1, Math.max(0, (d - FADE_START) / (FADE_END - FADE_START)));
          // Depth dimming: far drops are sub-pixel dots that read as a starfield against
          // the black sky. Pure f(i, t, cam) like the rest, so still seek-safe.
          fade = 1 - 0.65 * Math.min(1, Math.max(0, (d - 20) / 50));
        }
        drops.setColorAt(i, col.setScalar(fade * near));
        s.set(near, k, near);
        m4.compose(p, q, s); drops.setMatrixAt(i, m4);
      }
      drops.instanceMatrix.needsUpdate = true;
      if (drops.instanceColor) drops.instanceColor.needsUpdate = true;
      // Drizzle, not stars: keep streaks faint and cool against the black sky.
      dropMat.opacity = 0.07 + 0.13 * rain;

      // Splash rings: each site splashes on its own seeded cycle - life 0.22..0.38 s,
      // max radius 0.45..1.3 base radii, phase offset - then rests before the next.
      // The ring grows from a dot and fades in and out over its life via per-instance
      // colour (a constant-opacity ring pops in and out like a decal); a fifth of the
      // instances are echo rings re-splashing an earlier site, smaller and behind it.
      // Pure f(seed, i, t): seek-safe.
      const echoN = Math.round(ringN * 0.2), activeS = Math.round(ringN * rain);
      const DUTY = 0.62; // fraction of a cycle a splash is visible; the rest is the gap
      for (let i = 0; i < ringN; i++) {
        const echo = i >= ringN - echoN, src = echo ? i - (ringN - echoN) : i;
        const [x, z] = splashSites[src];
        let r = 0, b = 0;
        if (i < activeS) {
          const life = 0.22 + hashUnit(seed, src, 91) * 0.16;
          const ph = hashUnit(seed, src, 90) + (echo ? 0.4 : 0);
          const f = ((t / life + ph) % 1 + 1) % 1, u = f / DUTY;
          if (u < 1) {
            const maxR = (0.45 + hashUnit(seed, src, 92) * 0.85) * (echo ? 0.55 : 1);
            r = maxR * (0.08 + 0.92 * Math.pow(u, 0.6));
            b = Math.pow(Math.sin(Math.PI * u), 1.5); // dot -> ring -> vanish, never a pop
          }
        }
        m4.makeScale(r, 1, r).setPosition(x, 0.015, z); rings.setMatrixAt(i, m4);
        rings.setColorAt(i, col.setScalar(b));
        if (i < crownN) {
          const csrc = Math.floor((i * ringN) / crownN);
          const [cx, cz] = splashSites[csrc];
          const life = 0.22 + hashUnit(seed, csrc, 91) * 0.16;
          const f = ((t / life + hashUnit(seed, csrc, 90)) % 1 + 1) % 1, u = f / DUTY;
          const s = i < activeS && u < 0.3 ? 1 - u / 0.3 : 0;
          m4.makeScale(s, s, s).setPosition(cx, 0.014 + 0.014 * s, cz); crowns.setMatrixAt(i, m4);
          crowns.setColorAt(i, col.setScalar(s * s));
        }
      }
      rings.instanceMatrix.needsUpdate = true;
      if (rings.instanceColor) rings.instanceColor.needsUpdate = true;
      crowns.instanceMatrix.needsUpdate = true;
      if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
      ringMat.opacity = 0.055 * rain;
      crownMat.opacity = 0.05 * rain;

      rippleUniform.value = t;
      puddleMat.opacity = 0.6 * wet;
    },
  };
  view.apply(null, 0);
  return view;
}
