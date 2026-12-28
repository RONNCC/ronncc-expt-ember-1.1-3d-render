// Storm sky: a dome of rain cloud over the whole world, lit from below by the city.
// Same interface as far.js (MERGE.md): a static group, nothing walkable. The cloud is a flat ceiling seen in
// perspective (noise sampled where the view ray meets a plane), so it is large overhead and bunches into
// streaks toward the horizon, where a pale band of lit haze shows under it. Unlit; writes no depth.
import { WALKING, SHADED } from './walking.js';
export const DOME = { r: 2400, centre: [20, 0, 20], uMax: 3072, vMax: 640, elMin: -0.06 };
const GAIN = 2.6;   // texture stores radiance x GAIN, so the dark cloud keeps enough 8-bit steps

function hash(i, j, s) {
  let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(s, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function noise2(x, y, s) {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  const p = hash(i, j, s), q = hash(i + 1, j, s), r = hash(i, j + 1, s), t = hash(i + 1, j + 1, s);
  return p + (q - p) * a + (r - p) * b + (p - q - r + t) * a * b;
}
export function fbm(x, y, s, oct = 5) {
  let f = 0, a = 0.5, n = 0;
  for (let k = 0; k < oct; k++) { f += a * noise2(x, y, s + k); n += a; a *= 0.5; const X = 1.63 * x + 1.18 * y; y = -1.18 * x + 1.63 * y; x = X; }
  return f / n;
}
const smooth = (a, b, v) => { const u = Math.min(1, Math.max(0, (v - a) / (b - a))); return u * u * (3 - 2 * u); };
const mix = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];

// v 0..1 -> elevation: half of the rows cover the lowest 30 degrees, where every camera looks.
const elev = (v) => DOME.elMin + (Math.PI / 2 - DOME.elMin) * (0.42 * v + 0.58 * v ** 3);

// Linear radiance toward (azimuth, elevation). Cloud belly, torn edges, and the lit haze under it.
// On foot the cloud is 2 to 3 times lighter and greyer: the roofs stand before it, not cut out of black, and a band of mist lies over the hills.
const [BELLY, BODY, TORN, HAZE] = WALKING
  ? [[0.0225, 0.0320, 0.0395], [0.0300, 0.0418, 0.0508], [0.048, 0.064, 0.075], [0.086, 0.110, 0.123]]
  : [[0.0082, 0.0140, 0.0230], [0.0138, 0.0218, 0.0318], [0.035, 0.048, 0.060], [0.070, 0.091, 0.103]];
export function skyRadiance(az, el) {
  const e = Math.max(el, 0.02), d = 1 / Math.tan(e), x = Math.cos(az) * d, y = Math.sin(az) * d;
  const wx = fbm(x * 0.5, y * 0.5, 11, 3), wy = fbm(x * 0.5 + 9, y * 0.5, 17, 3);
  const n = fbm(x * 0.42 + 1.5 * wx, y * 0.42 + 1.5 * wy, 3, 6);
  const wisp = fbm(az * 6 + 1.6 * wx, el * 11 + 2 * wy, 29, 6);
  // The cloud base sags and lifts along the horizon: its lower edge is torn, not a ring.
  // Rounded cloud masses a few degrees across: ragged lumps that break the lower edge and mottle the dark belly.
  const lump = fbm(az * 15 + 1.4 * wx, el * 27 + 1.6 * wy, 53, 5) - 0.5;
  const edge = 0.228 + 0.10 * (fbm(Math.cos(az) * 3.2, Math.sin(az) * 3.2, 41, 4) - 0.5) + 0.05 * (wisp - 0.5) - 0.04 * lump;
  const under = 1 - smooth(edge - 0.075, edge + 0.075, el);        // 1 in the lit band below the cloud
  let c = mix(BELLY, BODY, smooth(0.36, 0.70, n));
  c = mix(c, TORN, 0.3 * smooth(0.60, 0.85, n) + 0.22 * smooth(0.5, 0.75, wisp));
  const glow = mix(TORN, HAZE, smooth(0.30, 0.72, wisp * 0.6 + n * 0.4));
  c = mix(c, glow, under);
  const puff = 1 + (WALKING ? 0.3 : 0.6) * lump * smooth(0.04, 0.16, el) * (1 - 0.6 * smooth(0.45, 0.8, el));
  // Soft masses above that: paler heads and darker bellies, twice the size of the lumps.
  const mass = fbm(az * 7 + 2.2 * wy, el * 15 + 2.0 * wx, 71, 4) - 0.5;
  const heap = 1 + (WALKING ? 0.32 : 0.75) * mass * smooth(0.07, 0.2, el) * (1 - smooth(0.5, 0.9, el));
  c = c.map((v) => v * puff * heap);
  return mix(c, TORN, 0.35 * (1 - smooth(0.0, 0.10, el)));            // thicker air low down
}

function skyTex(THREE) {
  if (typeof document === 'undefined') return null;   // headless sim: no renderer, skip the bake
  const W = DOME.uMax / (WALKING ? 2 : 1), H = DOME.vMax, // the walk opens a second sooner with half the columns; clouds are soft anyway
    px = new Uint8Array(W * H * 4);
  const enc = (v) => 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    // Wrap: the last 6% cross-fades into the first, so the azimuth seam does not show in the wisps.
    const u = (i + 0.5) / W, el = elev((j + 0.5) / H);
    let c = skyRadiance(u * 2 * Math.PI, el);
    if (u > 0.94) c = mix(c, skyRadiance((u - 1) * 2 * Math.PI, el), (u - 0.94) / 0.06);
    const dither = hash(i, j, 5) - 0.5, p = (j * W + i) * 4;
    for (let k = 0; k < 3; k++) px[p + k] = Math.max(0, Math.min(255, enc(c[k] * GAIN) + dither));
    px[p + 3] = 255;
  }
  const t = new THREE.DataTexture(px, W, H);
  t.colorSpace = THREE.SRGBColorSpace; t.magFilter = t.minFilter = THREE.LinearFilter; t.wrapS = THREE.RepeatWrapping; t.needsUpdate = true;
  return t;
}

export function buildDistrict(THREE) {
  const group = new THREE.Group(); group.name = 'district.sky';
  const NU = 64, NV = 20, pos = [], uv = [], idx = [];
  for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) {
    const az = i / NU * 2 * Math.PI, el = elev(j / NV);
    pos.push(DOME.r * Math.cos(el) * Math.cos(az), DOME.r * Math.sin(el), DOME.r * Math.cos(el) * Math.sin(az));
    uv.push(i / NU, j / NV);
  }
  for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const a = j * (NU + 1) + i, b = a + NU + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx);
  const map = skyTex(THREE);
  const mat = new THREE.MeshBasicMaterial({ name: 'sky.dome', map, side: THREE.DoubleSide, fog: false, depthWrite: false });
  if (map) mat.color.setRGB(1 / GAIN, 1 / GAIN, 1 / GAIN, THREE.LinearSRGBColorSpace); else mat.color.setHex(0x0e161b);
  // At the harbour the cloud hangs darker over the open water, as in the film, and the lit band over the hills stays; between the houses nothing changes.
  if (SHADED) { mat.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>\n{ float quay = smoothstep(-15.0, -25.0, cameraPosition.z) * (1.0 - smoothstep(8.0, 30.0, cameraPosition.y)); diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(0.82, 0.74, 0.70), vec3(0.62, 0.57, 0.545), smoothstep(0.24, 0.42, vMapUv.y)), quay); }`); }; mat.customProgramCacheKey = () => 'sky.dome.walk'; }
  const m = new THREE.Mesh(geo, mat); m.name = 'sky.dome'; m.renderOrder = -10; m.frustumCulled = false;
  m.position.set(...DOME.centre); m.matrixAutoUpdate = false; m.updateMatrix(); group.add(m);
  return { group, walkable: { positions: new Float32Array(0), indices: new Uint32Array(0) } };
}
