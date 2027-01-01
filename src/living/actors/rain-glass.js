// Wet window glass. Water has no colour of its own: it only bends the light that comes through the pane.
//   beads  drops of a simulation (glass-sim.js): they land, stand, merge, hang, run and dry. Each one is a cap of water, a small
//          strong lens (capTilt), so it shows what is behind the pane upside down
//   film   a thin uneven layer left by the runs. Its ridges follow the runs (down, and back along the airflow), so it
//          throws every light out at right angles to them. The film is thick only in threads (strandSpec), so what shows
//          is bundles of hair-fine lines that start at a light and die out; between the bundles the pane is wiped clear.
//          A small strong light (a street lamp) also shows a few fine rays of its own, from single scratches and ridges
//   veil   condensation, thickest low on the pane: it passes on a little of all the light that reaches the pane
// The drops' lives and the layout of the film (bandSpec, strandSpec) are data; dropsAt, filmAt, strandMap and veilAt are pure functions of it and of time. The live view bends a
// copy of the frame drawn so far, which costs no second render. Blender builds the same water from the group's
// userData (extras in the glTF) in sandbox/living/rain_glass.py: keep dropsAt, onPane, capTilt, filmAt, psiAt, strandMap, veilAt and RAYS equal there.

import { HANG, SEG, SIM, simulateGlass } from './glass-sim.js';
import { WALKING, SHADED } from '../district/walking.js';

export const BAND = 5; // numbers per film patch: x, y, half length, half height, amount
export const STRAND = 6; // numbers per thread of film: psi, x, half length, half width, amount, slope against its neighbours
export const glassClock = { t: { value: 0 }, wet: { value: 1 }, lamps: [], sky: { value: [0.32, 0.36, 0.37] } }; // shared by every pane; lamps: glassLamps()
// Rays of a small light: angle from the smear, strength. Most lie near the smear, as most of the ridges are the runs'.
export const RAYS = [[-0.14, 1], [-0.26, 0.9], [Math.PI - 0.1, 0.2]];
const NEON = 0.8; // how much of a pure red or green sign's light the wet glass spreads round it (NEON of the Blender side)
const VEIL = WALKING ? [0.08, 0.12, 0.155] : [0.15, 0.27, 0.355], DIM = 0.31, HALO = WALKING ? 0.014 : 0.024, BURN = 0.6; // share of the light that the mist passes on; how much of the view it hides; share of a sign's light it spreads round it; the brightest a smear gets
export const RIDING = { value: false }; // the page's tram camera looks out past the passenger: through a pane this close the street came out black, so its water is left out
export const NEAR = [9, 15]; // m: on foot, from where to where the water on a pane fades
const LAMPS = 6; // lamps that get rays

const rng = (seed) => () => { // mulberry32
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const r4 = (x) => +x.toPrecision(4);
const smooth = (a, b, x) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); };

// The airflow leans the runs back, and the smear lies across the ridges they leave: both slopes come from lean.
export const runLean = (lean) => -0.45 * lean;
// A pane shows the simulated strip of glass over and over, from its own starting point (off), the other way round where the air comes from the
// other side; so panes of one size share a simulation.
const sims = new Map();
export function glassDrops(seed, w, h, lean, density) {
  const key = [w, h, Math.abs(lean), density].map((v) => v.toFixed(4)).join();
  if (!sims.has(key)) sims.set(key, simulateGlass(29, w, h, lean, density, density > 200));
  const { tile, copies, loop, fade, seg } = sims.get(key);
  return { tile, copies, loop, fade, seg, off: r4(rng(seed ^ 0x2f1d)() * tile), mirror: lean > 0 ? -1 : 1, hang: r4(HANG) };
}
// x of a simulated drop on the pane, in copy k of the strip
export const onPane = ({ tile, copies, off, mirror }, x, k) => ((mirror * x + off) % tile + tile) % tile + (k - copies / 2) * tile;
// The water surface at q (place in the drop, in radii): the x and y of its unit normal. Even all round it would be a slice of a sphere; the more a
// drop hangs (g, 0..1), the steeper its lower edge (advancing) and the flatter its upper (receding).
export const TILT = [Math.sin(SIM.contact * Math.PI / 180), 0.5 * (Math.sin(SIM.advancing * Math.PI / 180) - Math.sin(SIM.receding * Math.PI / 180)), 0.3, 0.6].map(r4); // sines of the slope; how much longer than wide; slope at the edge of a run
export const capTilt = (qx, qy, g) => [qx, qy].map((q) => q * (TILT[0] - TILT[1] * g * qy));

export function bandSpec(seed, w, h) {
  const r = rng(seed ^ 0x51ed), out = [];
  for (let i = Math.ceil(w * h * 3.5); i > 0; i--) out.push(...[(r() - 0.5) * w, (r() - 0.5) * h, 0.5 + 0.7 * r(), 0.014 + 0.03 * r() ** 1.5, 0.35 + 0.65 * r()].map(r4));
  return out;
}
// Lines of equal psi (m) are the lines along which the film smears light; fanAt is their direction, radians from the x axis.
export const psiAt = (lean, x, y) => y - Math.tan(lean) * x - 0.015 * Math.sin(1.7 * x + 5 * y) - 0.006 * Math.sin(4.3 * x - 3 * y + 1);
export function fanAt(lean, x, y) {
  const a = Math.cos(1.7 * x + 5 * y), b = Math.cos(4.3 * x - 3 * y + 1);
  return Math.atan2(Math.tan(lean) + 0.0255 * a + 0.0258 * b, 1 - 0.075 * a + 0.018 * b);
}
// Threads of thicker film, in bundles on the patches.
export function strandSpec(seed, bands, lean) {
  const r = rng(seed ^ 0x7e11), out = [];
  for (let i = 0; i < bands.length; i += BAND) for (let n = 3 + Math.floor(5 * r()); n > 0; n--) {
    const off = (r() + r() - 1) * 1.7 * bands[i + 3];
    out.push(...[psiAt(lean, bands[i], bands[i + 1]) + off, bands[i] + (r() - 0.5) * bands[i + 2], bands[i + 2] * (0.1 + 0.5 * r() ** 2), ...(r() < 0.3 ? [0.0012 + 0.001 * r(), bands[i + 4]] : [0.006 + 0.014 * r(), bands[i + 4] * (0.2 + 0.8 * r() ** 2)]), 0.02 * (r() - 0.5)].map(r4));
  }
  return out;
}
// The threads as a picture: x along the pane, psi (repeating every `period` m, more than a pane is high) up.
export function strandMap(strands, w, h) {
  const nx = Math.min(1024, Math.round(w * 40)), period = 1.25 * h + 0.1, ny = Math.min(2048, Math.round(period * 1250)), out = new Float32Array(nx * ny);
  for (let i = 0; i < strands.length; i += STRAND) {
    const [psi, x0, len, wid, amt, slope] = strands.slice(i, i + STRAND);
    for (let k = Math.max(0, Math.floor(((x0 - 2 * len) / w + 0.5) * nx)); k <= Math.min(nx - 1, ((x0 + 2 * len) / w + 0.5) * nx); k++) {
      const dx = ((k + 0.5) / nx - 0.5) * w - x0, mid = psi + slope * dx, a = amt * Math.exp(-((dx / len) ** 2));
      for (let j = Math.floor((mid - 2.5 * wid) / period * ny); j <= (mid + 2.5 * wid) / period * ny; j++) {
        const d = ((j + 0.5) / ny * period - mid) / wid, q = (((j % ny) + ny) % ny) * nx + k;
        out[q] = Math.min(1, out[q] + a * Math.exp(-d * d));
      }
    }
  }
  return { nx, ny, period, data: out };
}
// Condensation 0..1: mist all over, thickest near the sill.
export const veilAt = (h, x, y) => (0.42 + 0.58 * (1 - smooth(0.05, 0.8, y / h + 0.5))) * (0.85 + 0.15 * Math.sin(2.3 * x + 4 * y) * Math.sin(5.1 * x - 7 * y));
// Film thickness 0..1. The patches lie along the smear.
export function filmAt(bands, lean, x, y) {
  let f = 0.02;
  const c = Math.cos(lean), s = Math.sin(lean);
  for (let i = 0; i < bands.length; i += BAND) {
    const dx = x - bands[i], dy = y - bands[i + 1], a = (dx * c + dy * s) / bands[i + 2], b = (dy * c - dx * s) / bands[i + 3];
    const q = a * a + b * b;
    if (q < 9) f += bands[i + 4] * Math.exp(-q);
  }
  return Math.min(1, f);
}

export function bytes(a, k, c) { const d = new Uint8Array(a.length); for (let i = 0; i < d.length; i++) d[i] = a[i] * k + c; return d; } // many times quicker than Uint8Array.from(a, f)
// 255 * filmAt() over a whole pane: each patch only touches the points it reaches.
function filmInto(data, nx, ny, bands, lean, w, h) {
  const f = new Float64Array(nx * ny).fill(0.02), c = Math.cos(lean), s = Math.sin(lean), X = Float64Array.from({ length: nx }, (_, i) => ((i + 0.5) / nx - 0.5) * w);
  for (let k = 0; k < bands.length; k += BAND) {
    const bx = bands[k], by = bands[k + 1], L = bands[k + 2], H = bands[k + 3], amount = bands[k + 4], rx = 3 * Math.hypot(L * c, H * s) + 1e-6, ry = 3 * Math.hypot(L * s, H * c) + 1e-6;
    const i0 = Math.max(0, Math.floor(((bx - rx) / w + 0.5) * nx - 0.5)), i1 = Math.min(nx - 1, Math.ceil(((bx + rx) / w + 0.5) * nx - 0.5)), j0 = Math.max(0, Math.floor(((by - ry) / h + 0.5) * ny - 0.5)), j1 = Math.min(ny - 1, Math.ceil(((by + ry) / h + 0.5) * ny - 0.5));
    for (let j = j0; j <= j1; j++) {
      const dy = ((j + 0.5) / ny - 0.5) * h - by;
      for (let i = i0; i <= i1; i++) { const dx = X[i] - bx, a = (dx * c + dy * s) / L, b = (dy * c - dx * s) / H, q = a * a + b * b; if (q < 9) f[j * nx + i] += amount * Math.exp(-q); }
    }
  }
  for (let i = 0; i < f.length; i++) data[i] = 255 * Math.min(1, f[i]);
}

// ---------- live view ----------

const COMMON = `
uniform sampler2D tScene; uniform vec2 uRes; uniform float uLinear;
vec3 dec(vec3 c) { return uLinear > 0.5 ? c : c * c * (1.0 + 2.0 * c * c * c * c); } // undo the display curve, roughly
vec3 enc(vec3 c) { return uLinear > 0.5 ? c : min(vec3(1.0), sqrt(c / (1.0 + 0.6 * c))); }
vec3 deep(vec3 c) { float m = max(max(c.r, c.g), max(c.b, 1e-4)); c -= 0.75 * min(c.r, min(c.g, c.b)); return c * m / max(max(c.r, c.g), max(c.b, 1e-4)); } // a sign's own colour: the frame shows it burnt towards white
vec2 toUv(vec4 c) { return c.xy / c.w * 0.5 + 0.5; }`;
// clip position is linear in the pane plane, so a fragment can project any other point of the pane, i.e. any other ray
const VARY = 'varying vec4 vClip; varying vec2 vP; varying float vD; flat varying vec4 vCx; flat varying vec4 vCy;';
const PLACE = `vec4 place(vec2 p) {
  mat4 m = projectionMatrix * modelViewMatrix; vP = p; vCx = m[0]; vCy = m[1];
  vD = max(0.05, abs((inverse(modelMatrix) * vec4(cameraPosition, 1.0)).z)); // eye to pane
  return vClip = m * vec4(p, 0.0, 1.0);
}`;

const FILM_VS = `${VARY} varying vec2 vUv; ${PLACE}
void main() { vUv = uv; gl_Position = place(position.xy); }`;
const FILM_FS = `${VARY} varying vec2 vUv; ${COMMON}
uniform sampler2D tFilm, tStrand; uniform float uLean, uWet, uPeriod, uH; uniform vec3 uSky;
void main() {
  vec2 uv = toUv(vClip);
  float film = texture2D(tFilm, vUv).r * uWet, c1 = 1.7 * vP.x + 5.0 * vP.y, c2 = 4.3 * vP.x - 3.0 * vP.y + 1.0, k = tan(uLean);
  float thread = texture2D(tStrand, vec2(vUv.x, (vP.y - k * vP.x - 0.015 * sin(c1) - 0.006 * sin(c2)) / uPeriod)).r * uWet; // psiAt
  vec2 bend = film * vec2(sin(vP.x * 210.0 + 9.0 * sin(vP.y * 23.0)), 0.5 * sin(vP.y * 160.0 + 7.0 * sin(vP.x * 31.0))) * 0.00025;
  vec3 col = dec(textureLod(tScene, toUv(vClip + (bend.x * vCx + bend.y * vCy) * vD), ${WALKING ? '0.1' : '1.7 + 0.5 * (1.0 - smoothstep(-0.26, -0.18, vP.y)) + 0.05 * smoothstep(-0.08, -0.02, vP.y)'} + 0.5 * film).rgb); // a wet pane is never quite sharp: SOFT of the Blender side
  float veil = (1.0 - 0.58 * smoothstep(0.05, 0.8, vP.y / uH + 0.5)) * (0.85 + 0.15 * sin(2.3 * vP.x + 4.0 * vP.y) * sin(5.1 * vP.x - 7.0 * vP.y)) * uWet${WALKING ? ' * 0.18' : ''}; // veilAt; on foot one looks in from the street, close by: hardly any
  float low = 0.34 + 0.86 * smoothstep(0.18, 0.55, vP.y / uH + 0.5); // less of it low down, as on the Blender side
  if (veil > 0.0) col = col * (1.0 - ${DIM} * veil) + veil * low * (0.35 * vec3(${VEIL.map((v) => v.toFixed(3))}) * (uSky + 3.0 * dec(textureLod(tScene, mix(uv, vec2(0.5), 0.3), 7.0).rgb)) + ${HALO.toFixed(3)} * 4.0 * deep(dec(textureLod(tScene, uv, 5.5).rgb)));
  ${WALKING ? '' : `float bloom = smoothstep(0.53, 0.6, -vP.x); // the window past the post: the film's signs bloom warm on it
  if (veil > 0.0) col += veil * low * ${(HALO * 3.2).toFixed(4)} * bloom * (smoothstep(0.68, 0.74, -vP.x) - 0.3) * deep(dec(textureLod(tScene, uv, 5.5).rgb));
  col += uWet * bloom * (1.0 - smoothstep(-0.22, -0.1, vP.y)) * vec3(0.008, 0.009, 0.007); // a thin mist below the signs there, as on the Blender side
  col += uWet * bloom * smoothstep(-0.14, -0.06, vP.y) * smoothstep(0.6, 0.72, -vP.x) * vec3(0.019, 0.015, 0.014); // and a grey haze over the flats above them
  col += uWet * bloom * exp(-(vP.y + 0.17) * (vP.y + 0.17) / 0.002025) * smoothstep(0.6, 0.7, -vP.x) * vec3(0.022, 0.009, 0.005); // warm off the shop signs, as on the Blender side
  vec3 pure = dec(textureLod(tScene, uv, 5.0).rgb); float hi = max(pure.r, max(pure.g, pure.b)), mid = pure.r + pure.g + pure.b - hi - min(pure.r, min(pure.g, pure.b));
  col += veil * ${NEON.toFixed(1)} * (1.0 - 0.45 * bloom) * pure * pow(1.0 - mid / max(hi, 0.001), 4.0);`} // signs of one pure colour: a wide soft mist
  float fan = 0.7 * max(0.0, film - 0.03) + 0.45 * thread;
  if (fan > 0.01) { // the clear parts cost four lookups
    vec2 d = normalize(vec2(1.0 - 0.075 * cos(c1) + 0.018 * cos(c2), k + 0.0255 * cos(c1) + 0.0258 * cos(c2))); // fanAt
    vec4 along = (d.x * vCx + d.y * vCy) * vD;
    float px = length(toUv(vClip + along * 0.01) * uRes - uv * uRes) * 100.0, s = 0.02; // pixels per radian
    vec3 glare = vec3(0.0);
    for (int i = 0; i < 7; i++) {
      float w = s * (0.16 * exp(-s / 0.1) + 0.84 * exp(-s / 0.6)), lod = log2(max(1.0, 0.4 * s * px)); // fade() of the Blender side
      for (float g = -1.0; g < 2.0; g += 2.0) {
        vec2 q = toUv(vClip + along * (s * g));
        vec2 in2 = smoothstep(vec2(0.0), vec2(0.06), q) * smoothstep(vec2(0.0), vec2(0.06), 1.0 - q);
        glare += w * in2.x * in2.y * max(vec3(0.0), deep(dec(textureLod(tScene, q, lod).rgb)) - 0.06);
      }
      s *= 1.6;
    }
    glare = mix(glare, vec3(dot(glare, vec3(1.0 / 3.0))), 0.4);
    col += fan * glare / (1.0 + max(glare.r, max(glare.g, glare.b)) / ${BURN.toFixed(1)});
  }
  gl_FragColor = vec4(enc(col), 1.0);
}`;

// A quad per lamp and ray. The frame says whether the lamp can be seen: its own pixels are bright.
const RAY_VS = `${VARY} varying vec2 vQ; varying vec3 vL; ${COMMON} uniform float uLean, uWet; uniform vec2 uSize; uniform vec4 uLamp[${LAMPS}]; uniform vec3 uGlow[${LAMPS}]; attribute vec4 a; ${PLACE}
void main() {
  int i = int(a.x); vQ = position.xy; vL = vec3(0.0); gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  if (uLamp[i].w < 0.5) return;
  vec3 eye = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz, to = (inverse(modelMatrix) * vec4(uLamp[i].xyz, 1.0)).xyz;
  if (eye.z * to.z >= 0.0) return;
  vec2 c = mix(eye.xy, to.xy, eye.z / (eye.z - to.z));
  if (any(greaterThan(abs(c), uSize * 0.5))) return;
  vec2 q = toUv(projectionMatrix * viewMatrix * vec4(uLamp[i].xyz, 1.0));
  vec3 seen = dec(textureLod(tScene, q, 2.0).rgb);
  float amt = a.z * (0.35 + 0.65 * pow(sin(11.0 * c.x + 7.0 * c.y + 2.4 * a.w), 2.0)), ang = uLean + a.y, D = abs(eye.z);
  vL = uGlow[i] * vec3(0.8, 0.4, 0.176) * smoothstep(0.2, 0.6, max(seen.r, max(seen.g, seen.b))) * amt * uWet * step(0.0, q.x) * step(q.x, 1.0) * step(0.0, q.y) * step(q.y, 1.0);
  gl_Position = place(c + D * (vec2(cos(ang), sin(ang)) * (position.x * 0.5 + 0.5) * 0.27 * sqrt(amt) + vec2(-sin(ang), cos(ang)) * position.y * 0.0075));
}`;
const RAY_FS = `${VARY} varying vec2 vQ; varying vec3 vL; ${COMMON}
void main() { float t = vQ.x * 0.5 + 0.5; gl_FragColor = vec4(enc(vL * (1.0 - t) * (1.0 - t) * exp(-6.0 * vQ.y * vQ.y)), 1.0); }`;

const BEAD_VS = `${VARY} varying vec2 vQ; varying float vTail, vR, vFade, vHang, vCatch; uniform float uT, uWet, uLean, uHang; uniform vec2 uRes, uSize; uniform vec3 uLoop; uniform vec4 uStrip; attribute vec4 a, b; attribute vec3 c; ${PLACE}
void main() {
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vQ = vec2(0.0); vTail = vR = vFade = vHang = 0.0; vCatch = 0.35 + 1.6 * c.z * c.z;
  float now = mod(uT, uLoop.x), late = now + uLoop.x, k = min(1.0, now / uLoop.y); // dropsAt
  bool early = now >= a.x && now < a.x + a.y, again = k < 1.0 && late >= a.x && late < a.x + a.y;
  if (!early && !again) return;
  float s = (early ? now : late) - a.x, u = s / a.y, r = sqrt(mix(b.z * b.z, b.w * b.w, u)) * (early && again ? 1.0 : early ? k : 1.0 - k) * uWet, run = max(0.0, c.x + c.y * s);
  vec2 p = a.zw + b.xy * u; p.x = mod(uStrip.w * p.x + uStrip.z, uStrip.x) + (float(gl_InstanceID % int(uStrip.y)) - 0.5 * uStrip.y) * uStrip.x; // onPane
  if (r <= 1e-5 || any(greaterThan(abs(p), 0.5 * uSize - 0.004))) return;
  r += ${WALKING ? '0.0' : '0.001'} * place(p).w; // BLUR: out of focus
  vR = r; vTail = run / r; vHang = min(1.0, r * r / (uHang * uHang));
  float tall = 1.0 + ${TILT[2]} * vHang;
  vQ = vec2(position.x * 1.15, position.y < 0.0 ? -1.15 : 1.15 + vTail);
  vec2 q = vQ * r * (vQ.y < 1.0 ? vec2(1.0 / sqrt(tall), tall) : vec2(1.0));
  gl_Position = place(p + q + vec2(-0.45 * uLean, 0.0) * max(0.0, q.y)); // runLean
  float px = r * projectionMatrix[1][1] * uRes.y * 0.5 / gl_Position.w; // radius on screen: too small to draw fades away
  vFade = smoothstep(0.2, 0.7, px);
}`;
const BEAD_FS = `${VARY} varying vec2 vQ; varying float vTail, vR, vFade, vHang, vCatch; ${COMMON}
void main() {
  float up = clamp(vQ.y / max(vTail, 0.001), 0.0, 1.0), th = atan(vQ.y, vQ.x), ph = 40.0 * vCatch, rho = length(vQ) * 1.1 / (1.0 + 0.16 * sin(2.0 * th + ph) + 0.1 * sin(3.0 * th + 1.7 * ph)), w = (0.35 + 0.65 * exp(-max(vQ.y, 0.0))) * (1.0 - 0.5 * up); // the drop is drawn out into its run
  bool run = vQ.y > 0.0 && vTail > 1.0 && vQ.y < vTail && abs(vQ.x) < w;
  if (rho > 1.0 && !run) discard;
  vec2 tilt = rho < 1.0 ? vQ * min(1.0, rho / max(length(vQ), 1e-3)) * (${TILT[0]} - ${TILT[1]} * vHang * vQ.y) : vec2(vQ.x / w * ${TILT[3]}, 0.0); // capTilt
  float sn = length(tilt), out1 = 1.33 * sn; // Snell, water to air
  float ci = sqrt(1.0 - sn * sn), co = sqrt(max(0.0, 1.0 - out1 * out1)), rs = (1.33 * ci - co) / (1.33 * ci + co), rp = (ci - 1.33 * co) / (ci + 1.33 * co);
  float pass = out1 < 1.0 ? 1.0 - 0.5 * (rs * rs + rp * rp) : 0.0; // Fresnel; past the critical angle nothing gets through
  vec2 lens = out1 < 1.0 && sn > 0.0 ? tilt / sn * (asin(out1) - asin(sn)) : tilt;
  float k = 0.6; // less than true: the frame holds only what is near the view
  vec2 uv = toUv(vClip - (lens.x * vCx + lens.y * vCy) * k * vD);
  uv = 1.0 - abs(1.0 - mod(uv, 2.0)); // light from outside the frame: the frame folded over stands in for it
  float lod = min(6.0, log2(max(1.0, k * 0.4 * vD / vR * (rho < 1.0 ? 0.6 : 0.3))));
  vec3 seen = dec(textureLod(tScene, uv, lod).rgb), lit = ${WALKING ? '1.7' : '1.15'} * vCatch * max(vec3(0.0), deep(seen) - 0.25); // real signs are far brighter than the white of the frame: SIGN
  vec3 sheen = vec3(${WALKING ? '0.0' : '0.13, 0.185, 0.21'}) * (0.25 + 0.75 * vCatch) * smoothstep(0.1, 0.8, -vQ.y) * smoothstep(0.25, 0.65, rho); // SHEEN of the Blender side
  gl_FragColor = vec4(enc((GAIN * seen + lit) * pass + sheen), vFade * (rho < 1.0 ? 0.62 - 0.6 * smoothstep(0.45, 1.0, rho) : 0.55 * (1.0 - 0.8 * up)));
}`.replace('GAIN', '1.0');

// The small strong lights of the fixed world, [{p, e}]: `poles` (positions of lamp heads merged into bigger meshes) and
// every glowing thing under 0.35 m. e is on the scale of a street lamp, about 16.
export function glassLamps(THREE, root, poles = []) {
  const out = poles.map((p) => ({ p, e: [16, 11.5, 6.5] })), at = new THREE.Vector3(), size = new THREE.Vector3();
  root?.updateMatrixWorld(true);
  root?.traverseVisible((o) => {
    const m = o.isMesh && !o.isInstancedMesh && !Array.isArray(o.material) && o.material;
    if (!m || m.transparent || m.map || m.emissiveMap) return;
    const c = m.isMeshBasicMaterial ? m.color : m.emissive, k = m.isMeshBasicMaterial ? 1 : m.emissiveIntensity;
    if (!c || Math.max(c.r, c.g, c.b) * k < 1.5) return; // brighter than any painted sign
    if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
    const s = o.geometry.boundingSphere, r = s.radius * o.getWorldScale(size).x, e = c.toArray().map((v) => +(v * k * Math.PI * r * r * 100).toFixed(2));
    if (r < 0.35 && Math.max(...e) > 4) out.push({ p: at.copy(s.center).applyMatrix4(o.matrixWorld).toArray().map((v) => +v.toFixed(2)), e: e.map((v) => Math.min(v, 20)) });
  });
  return out;
}
// The lamps that matter most from here: [distance squared, lamp]
export const lampsFor = (list, eye) => list.map((l) => [(l.p[0] - eye.x) ** 2 + (l.p[1] - eye.y) ** 2 + (l.p[2] - eye.z) ** 2, l]).sort((a, b) => a[0] - b[0]).slice(0, LAMPS);
const rayGain = (d2) => 6 / (d2 + 60);

let screen = null; // copy of the frame, shared by all panes
function grab(THREE, renderer, u) {
  const rt = renderer.getRenderTarget(), size = renderer.getDrawingBufferSize(new THREE.Vector2());
  if (rt) size.set(rt.width, rt.height);
  const type = rt ? rt.texture.type : THREE.UnsignedByteType;
  if (!screen || screen.type !== type || screen.image.width !== size.x || screen.image.height !== size.y) {
    screen?.dispose();
    screen = new THREE.FramebufferTexture(size.x, size.y);
    Object.assign(screen, { type, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
  }
  const gl = renderer.getContext();
  renderer.state.activeTexture(gl.TEXTURE0); // three skips this when the copy is still bound there from the last pane
  const many = rt?.samples > 0 && renderer.properties.get(rt), st = renderer.state; // a texture drawn with several samples a point (the walk's lens): they are put together first
  if (many?.__webglMultisampledFramebuffer) {
    st.bindFramebuffer(gl.READ_FRAMEBUFFER, many.__webglMultisampledFramebuffer); st.bindFramebuffer(gl.DRAW_FRAMEBUFFER, many.__webglFramebuffer);
    gl.blitFramebuffer(0, 0, size.x, size.y, 0, 0, size.x, size.y, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    st.bindFramebuffer(gl.READ_FRAMEBUFFER, many.__webglFramebuffer);
    renderer.copyFramebufferToTexture(screen);
    st.bindFramebuffer(gl.READ_FRAMEBUFFER, null); st.bindFramebuffer(gl.FRAMEBUFFER, many.__webglMultisampledFramebuffer); gl.bindFramebuffer(gl.FRAMEBUFFER, many.__webglMultisampledFramebuffer);
  } else renderer.copyFramebufferToTexture(screen);
  // three fills the smaller copies only for textures it uploads itself
  renderer.state.bindTexture(gl.TEXTURE_2D, renderer.properties.get(screen).__webglTexture);
  gl.generateMipmap(gl.TEXTURE_2D);
  renderer.state.unbindTexture();
  u.tScene.value = screen; u.uRes.value.copy(size); u.uLinear.value = rt && !rt.isXRRenderTarget ? 1 : 0; // the lens keeps display values
}

// Water on a w x h pane in the local xy plane. front: nobody can look out through it, so the back is never drawn. lean: slope of the smear in radians (negative = falls
// towards +x, which is right when the vehicle drives towards +x).
// dress: a stretch of pane with water put where one wants it, for a window that a shot looks through: { x, half (m along the pane), keep (share of the simulated
// drops that stay there), drops: [x, y, radius, run in m, number], bands }. The water stays on the glass for as long as the story runs.
export function dressed({ x, half, keep, drops: placed, runners: run_ }, d) {
  const w = d.tile * d.copies, seg = [], u = (v) => Math.round((((v + w / 2) % w + w) % w) * 1e4);
  for (let k = 0; k < d.copies; k++) for (let i = 0; i < d.seg.length; i += SEG) {
    const at = onPane(d, d.seg[i + 3] * 1e-4, k);
    if (Math.abs(at - x) < half && ((d.seg[i] * 0.7548776662) % 1 >= keep || d.seg[i + 7] < 130)) continue;
    seg.push(d.seg[i], d.seg[i + 1], d.seg[i + 2], u(at), d.seg[i + 4], d.mirror * d.seg[i + 5], ...d.seg.slice(i + 6, i + SEG));
  }
  // Three small drops in four creep down the pane, as in the film: each its own short stretch again and again, and through its own place in frame 592, so no jump falls inside the tram shot.
  const seen = 592 / 30, end = d.loop + d.fade;
  for (const [px, py, r, run, id] of placed) {
    const own = (k) => (id * k) % 1, R = Math.round(r * 1e5);
    if (own(0.7548776662) > 0.75 || r > 0.0032) { seg.push(id, 0, Math.round(end * 100), u(px), Math.round(py * 1e4), 0, -30, R, R, Math.round(run * 1e4), 0); continue; } // the rest cling
    const period = 1.6 + 1.4 * own(0.5698402909), fall = period * (0.055 + 0.045 * own(0.3819660113)), dx = -fall * runLean(run_?.lean ?? 0.14);
    for (let t = seen - period * (Math.ceil(seen / period) + 0.5); t < end; t += period) {
      const from = Math.max(0, t), to = Math.min(end, t + period), a = (from - t) / period, b = (to - t) / period;
      if (to - from >= 0.01) seg.push(id, Math.round(from * 100), Math.round((to - from) * 100), u(px + dx * (a - 0.5)), Math.round((py - fall * (a - 0.5)) * 1e4), Math.round(dx * (b - a) * 1e4), Math.round(-fall * (b - a) * 1e4), R, R, Math.round(run * 1e4), 0);
    }
  }
  if (run_) for (const p of runners(run_.seed, run_, d)) seg.push(p.n, Math.round(p.t * 100), Math.round(p.len * 100), u(p.x), Math.round(p.y * 1e4), Math.round(p.dx * 1e4), Math.round(p.dy * 1e4), Math.round(p.r * 1e5), Math.round(p.r * 1e5), Math.round(p.run * 1e4), 0);
  return { ...d, seg, tile: w, copies: 1, off: 0, mirror: 1 };
}
// Rain all over such a stretch: many fine drops of mixed sizes, mostly dull, and a few thin trickles that broke up into rows of short runs.
export function spray(seed, { x, half, h, lean, drops, trickles }) {
  const r = rng(seed), out = [], id = (k) => { let n = 1000 + 7 * out.length; while ((n * 0.6180339887) % 1 > k) n++; return n; }, u = () => (r() - 0.5) * (h - 0.02);
  for (let i = 0; i < drops; i++) { const a = 0.0012 + 0.0022 * r() ** 3; out.push([x + (2 * r() - 1) * half, u(), a, a > 0.0016 && r() < 0.5 ? 0.008 + 0.024 * r() : 0, id(r() < 0.25 ? 1 : 0.3)]); } // one in four is a bright one
  for (let i = 0; i < trickles; i++) {
    let px = x + ((i + 0.2 + 0.6 * r()) / trickles * 2 - 1) * half, y = u();
    for (let k = 2 + Math.floor(4 * r()); k > 0 && y < h / 2 - 0.02; k--) {
      const run = 0.012 + 0.025 * r(); out.push([px, y, 0.0009 + 0.0009 * r(), run, id(0.4)]);
      const up = run * (1.15 + 0.5 * r()); y += up; px += runLean(lean) * up + 0.003 * (r() - 0.5);
    }
  }
  return out.map((v) => v.map(r4));
}
// The film's tram window, measured in its frame 592: slim drops in a row where the pane is lit from the cinema board, two broken trickles high up, one broad band.
// And a mist of tiny specks between them, uneven and very faint: they take the colour of what is behind them and none runs.
export function specks(seed, { x, half, h, count }) {
  const r = rng(seed), out = [];
  for (let i = 0, n = 500000; i < count; i++) { while ((++n * 0.6180339887) % 1 > 0.22) ; out.push([x + (2 * r() - 1) * half, (r() - 0.5) * (h - 0.02), 0.0007 + 0.0007 * r() ** 2, 0, n]); }
  return out;
}
// Drops that slide down the pane while one watches, each drawing its trail: without something that moves, still water does not read as rain.
// Each falls its own stretch again and again, `per` times in the story, so the loop closes. Pieces as in glass-sim.js.
export function runners(seed, { x, half, h, lean, count, per }, { loop, fade }) {
  const r = rng(seed), out = [], period = loop / per, end = loop + fade;
  for (let i = 0, n = 700000; i < count; i++) {
    while ((++n * 0.6180339887) % 1 < 0.8) ; // bright ones
    const px = x + ((i + r()) / count * 2 - 1) * half, fall = 0.14 + 0.34 * r(), y = -h / 2 + fall + 0.03 + r() * Math.max(0, h - fall - 0.08), a = 0.0016 + 0.0034 * r() ** 2, tail = 0.008 + 0.045 * r() ** 2, phase = period * r(), dx = runLean(lean) * -fall * (0.3 + 1.4 * r()); // none alike: size, trail and slant
    for (let t = -phase; t < end; t += period) {
      const from = Math.max(0, t), to = Math.min(end, t + period), u = (from - t) / period, v = (to - t) / period;
      if (to - from >= 0.01) out.push({ n, t: from, len: to - from, x: px + dx * u, y: y - fall * u, dx: dx * (v - u), dy: -fall * (v - u), r: a, run: tail });
    }
  }
  return out;
}
// A few big round drops that have gathered low on the pane, in loose bunches: the film's window has them among far fewer small ones.
export function bunches(seed, { x, half, y, rise, count }) {
  const r = rng(seed), out = [];
  for (let i = 0, n = 900000; i < count; i++) {
    while ((++n * 0.6180339887) % 1 < 0.7) ;
    const cx = x + ((Math.floor(i / 3) + 0.5) / Math.ceil(count / 3) * 2 - 1) * half;
    out.push([cx + (r() - 0.5) * 0.09, y + r() ** 2 * rise, 0.0036 + 0.0022 * r(), 0, n]);
  }
  return out.map((v) => v.map(r4));
}
export const FILM_PANE = { x: -0.2, half: 0.75, keep: 0.14,
  runners: { seed: 81, x: -0.28, half: 0.64, h: 0.92, lean: 0.14, count: 48, per: 8 },
  drops: [[-0.12, -0.053, 0.0027, 0.032, 5], [-0.151, -0.052, 0.0022, 0.018, 13], [-0.183, -0.071, 0.0025, 0.04, 18], [-0.132, -0.036, 0.0013, 0.004, 26], [-0.292, -0.05, 0.0017, 0.006, 34],
    [-0.297, -0.056, 0.0012, 0, 47], [-0.262, -0.076, 0.0014, 0.005, 60], [-0.336, -0.083, 0.0013, 0.007, 68], [-0.391, -0.085, 0.0015, 0.004, 81], [-0.399, -0.087, 0.0012, 0, 89],
    [-0.026, 0.0065, 0.0013, 0.005, 4], [-0.268, 0.01, 0.0011, 0, 12], [-0.296, 0.011, 0.0011, 0.006, 25], [-0.075, -0.068, 0.0012, 0.045, 7], [-0.021, -0.078, 0.0011, 0.034, 20],
    [0.0433, 0.241, 0.0014, 0.05, 33], [0.0345, 0.143, 0.0013, 0.03, 46], [0.037, 0.176, 0.001, 0.022, 59],
    // fine ones beside the red sign, over the shops at its right and by the stairs at its left
    [-0.674, 0.378, 0.0022, 0, 100], [-0.674, 0.346, 0.002, 0.004, 107], [-0.678, 0.314, 0.0025, 0, 114], [-0.679, 0.28, 0.002, 0, 121], [-0.659, 0.275, 0.0024, 0, 128],
    [-0.681, 0.247, 0.0022, 0, 135], [-0.671, 0.246, 0.002, 0, 142], [-0.68, 0.213, 0.0024, 0, 149], [-0.683, 0.183, 0.0019, 0, 156], [-0.685, 0.153, 0.0023, 0, 163],
    [-0.666, 0.148, 0.002, 0, 170], [-0.686, 0.113, 0.002, 0, 177], [-0.69, 0.073, 0.0023, 0, 184], [-0.694, 0.038, 0.0026, 0, 191], [-0.696, 0.013, 0.002, 0, 198],
    [-0.698, -0.029, 0.0021, 0.004, 205], [-0.7, -0.057, 0.0025, 0, 212], [-0.7, -0.092, 0.0028, 0, 219], [-0.624, 0.363, 0.0024, 0, 226], [-0.809, -0.11, 0.0023, 0, 233],
    [-0.885, -0.058, 0.0028, 0, 240], [-0.927, -0.038, 0.0019, 0, 247], [-0.816, 0.004, 0.0027, 0, 254], [-0.805, -0.027, 0.0022, 0, 261], [-0.335, -0.086, 0.002, 0.004, 268],
    [-0.433, -0.081, 0.002, 0, 275], [-0.321, -0.043, 0.0022, 0.004, 282], [-0.368, -0.014, 0.0026, 0, 289], [-0.354, 0.025, 0.0021, 0.012, 296], [-0.32, 0.049, 0.0024, 0.012, 303],
    [-0.34, 0.051, 0.0025, 0.012, 310], [-0.889, 0.33, 0.0022, 0.004, 317],
    ...spray(77, { x: -0.35, half: 0.85, h: 0.92, lean: 0.14, drops: 250, trickles: 7 }).filter(([x]) => x > -0.95),
    ...spray(78, { x: -0.79, half: 0.155, h: 0.92, lean: 0.14, drops: 60, trickles: 1 }),
    ...specks(79, { x: -0.35, half: 0.85, h: 0.92, count: 110 }).filter(([x]) => x > -0.95),
    ...specks(80, { x: -0.79, half: 0.155, h: 0.92, count: 24 }),
    ...bunches(82, { x: -0.3, half: 0.6, y: -0.32, rise: 0.22, count: 36 })],
  bands: [[0.36, 0.15, 0.24, 0.028, 0.8], [-0.19, 0.099, 0.34, 0.015, 0.55], [-0.11, 0.087, 0.3, 0.01, 0.38], [-0.27, 0.112, 0.2, 0.007, 0.35], [-0.86, 0.13, 0.12, 0.008, 0.35], [0.0, 0.247, 0.16, 0.02, 0.6], [0.0, 0.063, 0.1, 0.006, 0.4]] };
export function createWetGlass(THREE, { w, h, seed = 1, lean = -0.2, front = false, density = front || WALKING ? 170 : 400, dress = null }) { // the upper deck's panes, which the film looks through, are covered in fine drops
  const g = new THREE.Group(); g.name = 'wetGlass';
  if (WALKING) dress = null;
  const loose = glassDrops(seed, w, h, lean, density), drops = dress ? dressed(dress, loose) : loose;
  const bands = dress ? [...bandSpec(seed, w, h).filter((_, i, a) => Math.abs(a[i - i % BAND] - dress.x) > dress.half + 0.5), ...dress.bands.flat()] : bandSpec(seed, w, h), strands = strandSpec(seed, bands, lean), map = strandMap(strands, w, h);
  g.userData.wetGlass = { w, h, lean, drops, bands, strands };
  const nx = Math.min(1024, Math.round(w * 100)), ny = Math.max(8, Math.round(h * 100)), data = new Uint8Array(nx * ny);
  filmInto(data, nx, ny, bands, lean, w, h);
  const tFilm = new THREE.DataTexture(data, nx, ny, THREE.RedFormat);
  Object.assign(tFilm, { magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, unpackAlignment: 1, needsUpdate: true });
  const tStrand = new THREE.DataTexture(bytes(map.data, 255, 0), map.nx, map.ny, THREE.RedFormat);
  Object.assign(tStrand, { magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, wrapT: THREE.RepeatWrapping, anisotropy: 4, unpackAlignment: 1, needsUpdate: true });
  const lamp = Array.from({ length: LAMPS }, () => new THREE.Vector4()), glow = Array.from({ length: LAMPS }, () => new THREE.Vector3());
  const uniforms = { tStrand: { value: tStrand }, uPeriod: { value: map.period }, uH: { value: h }, uSky: glassClock.sky, uSize: { value: new THREE.Vector2(w, h) }, uLamp: { value: lamp }, uGlow: { value: glow }, tScene: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uLinear: { value: 0 }, tFilm: { value: tFilm }, uLean: { value: lean }, uT: glassClock.t, uHang: { value: drops.hang }, uLoop: { value: new THREE.Vector3(drops.loop, drops.fade, 0) }, uStrip: { value: new THREE.Vector4(drops.tile, drops.copies, drops.off, drops.mirror) }, uWet: SHADED ? { value: 1 } : glassClock.wet };
  const mat = (vertexShader, fragmentShader) => new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, transparent: true, depthWrite: false, side: front ? THREE.FrontSide : THREE.DoubleSide, toneMapped: false });
  const film = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat(FILM_VS, FILM_FS));
  const eye = new THREE.Vector3();
  film.onBeforeRender = (renderer, scene, cam) => {
    eye.setFromMatrixPosition(cam.matrixWorld);
    lampsFor(glassClock.lamps, eye).forEach(([d, l], i) => { lamp[i].set(...l.p, 1); glow[i].set(...l.e).multiplyScalar(rayGain(d)); });
    if (!front || film.worldToLocal(eye).z > 0) grab(THREE, renderer, uniforms);
  };
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); geo.setIndex([0, 1, 2, 0, 2, 3]);
  const rows = drops.seg.length / SEG, si = new Float32Array(rows * 11), unit = [0.01, 0.01, 1e-4, 1e-4, 1e-4, 1e-4, 1e-5, 1e-5, 1e-4, 1e-4]; // a piece without its drop's number, in s and m
  for (let i = 0; i < rows; i++) { for (let j = 0; j < 10; j++) si[i * 11 + j] = drops.seg[i * SEG + j + 1] * unit[j]; si[i * 11 + 10] = (drops.seg[i * SEG] * 0.6180339887) % 1; } // last: how much light this drop catches
  const ib = new THREE.InstancedInterleavedBuffer(si, 11, drops.copies);
  for (const [name, n, at] of [['a', 4, 0], ['b', 4, 4], ['c', 3, 8]]) geo.setAttribute(name, new THREE.InterleavedBufferAttribute(ib, n, at));
  geo.instanceCount = rows * drops.copies;
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Math.hypot(w, h) / 2);
  const beads = new THREE.Mesh(geo, mat(BEAD_VS, BEAD_FS));
  const rg = new THREE.InstancedBufferGeometry();
  rg.setAttribute('position', geo.attributes.position); rg.setIndex(geo.index); rg.boundingSphere = geo.boundingSphere;
  rg.setAttribute('a', new THREE.InstancedBufferAttribute(new Float32Array(lamp.flatMap((_, i) => RAYS.flatMap(([ang, k], j) => [i, ang, k, j]))), 4));
  rg.instanceCount = LAMPS * RAYS.length;
  const rays = new THREE.Mesh(rg, mat(RAY_VS, RAY_FS)); rays.material.blending = THREE.AdditiveBlending; rays.material.side = THREE.DoubleSide;
  film.name = 'wetGlass.film'; beads.name = 'wetGlass.beads'; rays.name = 'wetGlass.rays';
  film.renderOrder = 4; rays.renderOrder = 4.5; beads.renderOrder = 5; // after the street, the pane's tint and the rain, so all of them get bent
  for (const m of [film, rays, beads]) { m.userData.liveOnly = true; g.add(m); }
  // On foot every pane in sight costs a copy of the whole picture and up to 20 000 triangles, and from some way off its water cannot be made out:
  // it fades and is then left out. eye: Vector3 in the world; the pane's matrix must be up to date
  if (SHADED) g.userData.seenFrom = (at) => {
    if (RIDING.value) { g.visible = false; return; }
    g.worldToLocal(eye.copy(at)); const d = Math.hypot(Math.max(0, Math.abs(eye.x) - w / 2), Math.max(0, Math.abs(eye.y) - h / 2), eye.z), k = 1 - smooth(NEAR[0], NEAR[1], d);
    beads.visible = d < 6; // farther off even a large drop is thinner than a point and fades (vFade)
    uniforms.uWet.value = glassClock.wet.value * k; g.visible = k > 0 && glassClock.wet.value > 0 && (!front || eye.z > 0);
  };
  return g;
}
