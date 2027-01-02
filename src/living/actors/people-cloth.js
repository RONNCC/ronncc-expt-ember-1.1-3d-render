// people-cloth.js — cloth, skin and hair of the figures seen from close by, and what makes neighbours differ. Only the walking page
// uses this (people.js asks for it when WALKING); the film keeps the plain material.
//   dressGeometry(pack, look)    adds one attribute per vertex, `clo`: soft shade in hollows, nearness to a joint, share of arm, share of leg
//   person(pack, look, seed)     32 numbers of one person, kept in the unused end of the bone texture: one material, no extra draw calls
//   wear(shader)                 puts it all into the shader of the 'people' material
// Everything is drawn in the rest pose's space, so folds, seams and strands stay sewn to the figure while it moves.
import { LIVE_U } from '../quality.js';

const { sin, floor, sqrt, max, min, abs, exp } = Math;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const h1 = (s, k) => { const x = sin(s * 91.7 + k * 47.31) * 24634.6345; return x - floor(x); };
import { WIND_GLSL, FADE_GLSL, blow } from './cloth-wind.js';
export const SLOT = 30; // the figures have 29 bones, their texture has room for 36

const MEN = new Set(['office', 'elder', 'cook', 'hoodie', 'raincoat']);
const OLD = new Set(['elder']);
// how much of a look is outdoors in the rain without cover is up to who poses it: `wet` 0..1

// The shoulder bag was built 10 cm thick and as wide at the top as at the foot: two blocks on a string. Thinner, and drawn in under its flap.
function slimBag(P, g, look, I) {
  const uv = g.attributes.uv.array, si = g.attributes.skinIndex.array, sw = g.attributes.skinWeight.array, H = look.height, k = H / 1.65, bag = [];
  for (let i = 0; i < P.length / 3; i++) {
    let hips = 0; for (let j = 0; j < 4; j++) if (si[4 * i + j] === I.hips) hips += sw[4 * i + j];
    if (Math.round(uv[2 * i] * 15.94) === 7 && hips > 0.99 && P[3 * i + 1] < 0.5 * H + 0.105 * k && P[3 * i + 1] > 0.5 * H - 0.105 * k && Math.abs(P[3 * i]) > 0.19 * k) bag.push(i);
  }
  const mid = bag.reduce((a, i) => a + P[3 * i], 0) / (bag.length || 1);
  for (const i of bag) { P[3 * i] = mid + (P[3 * i] - mid) * 0.82; P[3 * i + 2] *= 1 - 0.17 * clamp((P[3 * i + 1] - 0.5 * H) / (0.1 * k) + 0.2, 0, 1); }
}

// Soft shade baked once per look from the rest pose: how many of 26 directions are closed within 12 cm, on a 2 cm grid.
export function dressGeometry(pack, name, look) {
  const g = pack.geo[name];
  if (g.attributes.clo) return g.attributes.clo;
  const P = g.attributes.position.array, N = g.attributes.normal.array, idx = g.index.array, n = P.length / 3, rest = look.rest, I = pack.index, C = 0.02;
  if (!pack.draped) tailor(P, N, g, look, I); // simulated clothes fit as they are
  slimBag(P, g, look, I);
  const key = (x, y, z) => ((floor(x / C) + 60) * 140 + floor(y / C) + 5) * 120 + floor(z / C) + 60;
  const full = new Set(), put = (x, y, z) => full.add(key(x, y, z));
  for (let i = 0; i < idx.length; i += 3) { // corners, middles of the sides, centre
    const a = 3 * idx[i], b = 3 * idx[i + 1], c = 3 * idx[i + 2]; let q = [0, 0, 0];
    for (const [u, v, w] of [[1, 0, 0], [0.5, 0.5, 0], [0, 0.5, 0.5], [0.5, 0, 0.5], [0.33, 0.33, 0.34]]) { for (let k = 0; k < 3; k++) q[k] = P[a + k] * u + P[b + k] * v + P[c + k] * w; put(...q); }
  }
  const D = []; for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) if (x || y || z) { const l = Math.hypot(x, y, z); D.push([x / l, y / l, z / l]); }
  const uv = g.attributes.uv.array, arm = new Float32Array(n), leg = new Float32Array(n), ao = new Float32Array(n), si = g.attributes.skinIndex.array, sw = g.attributes.skinWeight.array;
  const ARM = new Set(['uarmL', 'farmL', 'handL', 'curlAL', 'curlBL', 'thumbL', 'uarmR', 'farmR', 'handR', 'curlAR', 'curlBR', 'thumbR'].map((b) => I[b])), LEG = new Set(['thighL', 'shinL', 'footL', 'toeL', 'thighR', 'shinR', 'footR', 'toeR'].map((b) => I[b]));
  const seen = new Map();
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 4; k++) { const b = si[4 * i + k], w = sw[4 * i + k]; if (ARM.has(b)) arm[i] += w; else if (LEG.has(b)) leg[i] += w; }
    let open = 0, all = 0; const x = P[3 * i], y = P[3 * i + 1], z = P[3 * i + 2], a = N[3 * i], b = N[3 * i + 1], c = N[3 * i + 2];
    for (const [dx, dy, dz] of D) {
      const d = a * dx + b * dy + c * dz; if (d < 0.25) continue; all += d;
      let u = 1; for (const r of [0.045, 0.07, 0.1, 0.14]) if (full.has(key(x + a * 0.012 + dx * r, y + b * 0.012 + dy * r, z + c * 0.012 + dz * r))) { u = r * 4.5; break; }
      open += d * u * (0.8 + 0.2 * (dy > -0.3 ? 1 : 0));
    }
    ao[i] = open / all;
    const k = `${floor(x * 300)},${floor(y * 300)},${floor(z * 300)}`; seen.set(k, seen.has(k) ? [seen.get(k)[0] + ao[i], seen.get(k)[1] + 1] : [ao[i], 1]);
  }
  for (let r = 0; r < 3; r++) { // smooth along the surface
    const s = ao.slice(), m = new Float32Array(n).fill(1);
    for (let i = 0; i < idx.length; i += 3) for (let k = 0; k < 3; k++) { const a = idx[i + k], b = idx[i + (k + 1) % 3]; s[a] += ao[b]; s[b] += ao[a]; m[a]++; m[b]++; }
    for (let i = 0; i < n; i++) ao[i] = s[i] / m[i];
  }
  // the folds of the cloth simulation: where neighbouring normals lean towards each other lies a crease, where they part a ridge
  const bend = new Float32Array(n), cnt = new Float32Array(n), cloth = (i) => { const k = Math.round(uv[2 * i] * 15.94); return k > 2 && k !== 7 && k !== 8 && k !== 9 && k !== 12; };
  for (let i = 0; i < idx.length; i += 3) for (let k = 0; k < 3; k++) {
    const a = idx[i + k], b = idx[i + (k + 1) % 3], x = P[3 * b] - P[3 * a], y = P[3 * b + 1] - P[3 * a + 1], z = P[3 * b + 2] - P[3 * a + 2];
    const v = -((N[3 * b] - N[3 * a]) * x + (N[3 * b + 1] - N[3 * a + 1]) * y + (N[3 * b + 2] - N[3 * a + 2]) * z) / max(1e-5, x * x + y * y + z * z);
    bend[a] += v; bend[b] += v; cnt[a]++; cnt[b]++;
  }
  for (let i = 0; i < n; i++) if (cnt[i] && cloth(i)) ao[i] *= clamp((1 - 0.011 * (bend[i] / cnt[i] + 5)) * (g.userData.crease ? 0.10 + 1.02 * g.userData.crease[i] : 1), 0.25, 1.18);
  g.userData.fringe?.forEach((_, i) => { ao[i] = 0.62; }); // a fringe lies in no hollow of its own
  const near = (i, j, r) => { const a = rest[I[j]]; return exp(-(((P[3 * i] - a[0]) ** 2 + (P[3 * i + 1] - a[1]) ** 2 + (P[3 * i + 2] - a[2]) ** 2) / (r * r))); };
  const H = look.height, out = new Uint8Array(4 * n), fringe = g.userData.fringe;
  for (let i = 0; i < n; i++) {
    const sd = P[3 * i] > 0 ? 'L' : 'R', y = P[3 * i + 1] / H;
    const cr = arm[i] * (1.1 * near(i, `farm${sd}`, 0.10 * H / 1.7) + 0.9 * near(i, `hand${sd}`, 0.10)) + near(i, `uarm${sd}`, 0.10) * 0.95
      + leg[i] * (0.9 * near(i, `shin${sd}`, 0.12) + 1.0 * near(i, `foot${sd}`, 0.13)) + 0.8 * near(i, `thigh${sd}`, 0.13) + 0.75 * (1 - arm[i]) * exp(-(((y - 0.59) / 0.05) ** 2));
    const open_ = ao[i] + (cloth(i) ? 0.75 : 0) * arm[i] * max(0, 0.66 - ao[i]); // a sleeve carries its shade of the arm at rest wherever the arm goes: a bent one came out blotched
    out[4 * i] = 255 * clamp((open_ - 0.1) / 0.75, 0, 1); out[4 * i + 1] = 255 * min(1, uv[2 * i] * 15.94 > 1.5 && uv[2 * i] * 15.94 < 2.5 ? fringe?.get(i) ?? 0 : cr); out[4 * i + 2] = 255 * min(1, arm[i]); out[4 * i + 3] = 255 * min(1, leg[i]);
  }
  return new pack.BufferAttribute(out, 4, true);
}

// A fringe shades the forehead: without this the skin in its gaps was brighter than the face below. a: the shade bytes of a body with its haircut, own: how many are the body's.
export function shadeUnderHair(a, own, g, look, I) {
  const P = g.attributes.position.array, uv = g.attributes.uv.array, n = P.length / 3, hd = look.rest[I.head], k = look.height / 1.7, hair = [], kind = (i) => Math.round(uv[2 * i] * 15.94);
  const high = (i) => P[3 * i + 1] > hd[1] + 0.02 * k && P[3 * i + 2] > hd[2];
  for (let i = own; i < n; i++) if (kind(i) === 2 && high(i)) hair.push(P[3 * i], P[3 * i + 1], P[3 * i + 2]);
  for (let i = 0; i < n; i++) if (kind(i) === 0 && high(i)) {
    let s = 0; for (let j = 0; j < hair.length; j += 3) { const d = (P[3 * i] - hair[j]) ** 2 + (P[3 * i + 1] - hair[j + 1]) ** 2 + (P[3 * i + 2] - hair[j + 2]) ** 2; if (d < 0.0016) s += Math.exp(-d / 0.00022); }
    a[4 * i] *= 1 - 0.55 * min(1, s / 2.2); }
}

// The scalp is painted like the hair on it. Where it came through the cap it made black holes in brown hair and brown ones in white: it sinks a little.
export function sinkScalp(g, look, I) {
  const P = g.attributes.position.array, uv = g.attributes.uv.array, base = g.userData.base, n = P.length / 3, hd = look.rest[I.head], k = look.height / 1.7, lum = (i) => base[3 * i] + base[3 * i + 1] + base[3 * i + 2], skin = (i) => uv[2 * i] * 15.94 < 0.5;
  let tone = 0, m = 0;
  for (let i = 0; i < n; i++) if (skin(i) && P[3 * i + 1] > hd[1] - 0.01 * k && P[3 * i + 1] < hd[1] + 0.05 * k && abs(P[3 * i]) > 0.03 && P[3 * i + 2] > hd[2] + 0.02) { tone += lum(i); m++; }
  if (!m) return; tone /= m;
  for (let i = 0; i < n; i++) if (skin(i) && P[3 * i + 1] > hd[1] + 0.03 * k) {
    const f = 1 - 0.07 * clamp(max((abs(lum(i) - tone) / tone - 0.3) / 0.3, (P[3 * i + 1] - hd[1] - 0.085 * k) / (0.02 * k)), 0, 1);
    P[3 * i] *= f; P[3 * i + 1] = hd[1] + (P[3 * i + 1] - hd[1]) * f; P[3 * i + 2] = hd[2] + (P[3 * i + 2] - hd[2]) * f; }
}

// Sleeves closer to the arm, collars closer to the neck, and no ragged edge of vest on the throat. In place: the walk's own copy of the pack.
function tailor(P, N, g, look, I) {
  const uv = g.attributes.uv.array, n = P.length / 3, rest = look.rest, k = look.height / 1.7, base = g.userData.base, nk = rest[I.neck], hd = rest[I.head], BINS = 20, si = g.attributes.skinIndex.array, sw = g.attributes.skinWeight.array;
  const kind = (i) => Math.round(uv[2 * i] * 15.94), axis = (y) => { const u = clamp((y - nk[1]) / (hd[1] - nk[1]), -0.5, 1); return nk[2] + (hd[2] - nk[2]) * u; };
  const smooth = (a, b, x) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
  const skin = new Map(), at = (y, a) => Math.round(y / 0.012) * 100 + ((Math.round((a / (2 * Math.PI)) * BINS) % BINS) + BINS) % BINS, tone = [0, 0, 0]; let m = 0;
  for (let i = 0; i < n; i++) if (kind(i) === 0) {
    const x = P[3 * i], y = P[3 * i + 1], z = P[3 * i + 2] - axis(y);
    if (y > hd[1] - 0.01 * k && y < hd[1] + 0.05 * k && abs(x) > 0.03 && z > 0.02) { for (let c = 0; c < 3; c++) tone[c] += base[3 * i + c]; m++; }
    if (y > nk[1] - 0.05 * k && y < hd[1] + 0.02 && abs(x) < 0.1) { const q = at(y, Math.atan2(x, z)); skin.set(q, min(skin.get(q) ?? 9, Math.hypot(x, z))); }
  }
  const collar = (i, kd, y) => kd > 2 && kd !== 7 && kd !== 8 && kd !== 9 && kd !== 12 && y > nk[1] - 0.045 * k && abs(P[3 * i]) < 0.12 && /office|elder|cook|auntie|trench|hero/.test(look.name) && (uv[2 * i + 1] > 0.75 || kd === 6 || look.name === 'cook' || look.name === 'elder');
  const u = [0.84, 0.76, 0.66]; // how far the collar can close before it meets the throat: behind, at the sides, in front
  const part = (x, z) => clamp(1 + z / (Math.hypot(x, z) + 1e-6), 0, 2);
  for (let i = 0; i < n; i++) { const y = P[3 * i + 1]; if (!collar(i, kind(i), y) || y < nk[1] + 0.012 * k) continue;
    const x = P[3 * i], z = P[3 * i + 2] - axis(y), r = Math.hypot(x, z), s = skin.get(at(y, Math.atan2(x, z))) ?? 0; if (s > 0.02) { const q = Math.round(part(x, z)); u[q] = max(u[q], min(1, (s + 0.004) / r)); } }
  const close = (x, z) => { const q = part(x, z); return q < 1 ? u[0] + (u[1] - u[0]) * q : u[1] + (u[2] - u[1]) * (q - 1); };
  for (let i = 0; i < n; i++) {
    const kd = kind(i), x = P[3 * i], y = P[3 * i + 1], z = P[3 * i + 2] - axis(y);
    if (kd === 0 && m && /office|cook|auntie|elder|raincoat/.test(look.name) && y > nk[1] + 0.004 * k && y < nk[1] + 0.4 * (hd[1] - nk[1]) && base[3 * i + 2] > 0.66 * base[3 * i]) for (let c = 0; c < 3; c++) base[3 * i + c] = (tone[c] / m) * 0.92;
    if (kd === 7 && look.name === 'office' && y > 0.55 * look.height && y < 0.6 * look.height && abs(x) < 0.2) { P[3 * i] *= 0.975; P[3 * i + 2] *= 0.97; if (y < 0.572 * look.height) P[3 * i + 1] -= 0.011; }
    if ((kd === 7 || (kd === 3 && uv[2 * i + 1] < 0.1)) && y > 0.76 * look.height && y < nk[1] + 0.01 && abs(x) > 0.075 && !/office|cook|elder/.test(look.name)) { P[3 * i + 1] += 0.012; continue; } // bag straps lie on the shoulder
    const under = (kd === 0 && abs(x) > 0.13 * k && look.name !== 'cook'); // an arm inside a sleeve
    if (kd === 2 && abs(x) > 0.12 * k && y < nk[1]) { P[3 * i] = Math.sign(x) * 0.11 * k; continue; } // long locks fall behind the shoulder, not through the sleeve
    if ((kd < 3 && !under) || kd === 7 || kd === 8 || kd === 9 || kd === 12) continue;
    if (look.name === 'cook' && kd === 4 && base[3 * i] > 0.5 && base[3 * i] < 0.6 && y > nk[1] - 0.11 * k && abs(x) < 0.12) { P[3 * i] *= 0.35; P[3 * i + 2] = nk[2] + (P[3 * i + 2] - nk[2]) * 0.2; continue; } // the vest's stiff neckband stood off like a hoop: gone inside
    if (collar(i, kd, y)) { const w = (1 + (close(x, z) - 1) * smooth(nk[1] - 0.055 * k, nk[1] + 0.005 * k, y)) * (kd === 11 ? 0.84 : 1); P[3 * i] = x * w; P[3 * i + 2] = axis(y) + z * w; const on = 0.066; if (look.name === 'office' && kd !== 6 && P[3 * i + 2] > on) P[3 * i + 2] = on + (P[3 * i + 2] - on) * 0.3; continue; } // shirt points lie on the shirt
    let arm = 0; for (let j = 0; j < 4; j++) { const b = si[4 * i + j], w = sw[4 * i + j]; if (b === I.uarmL || b === I.uarmR || b === I.farmL || b === I.farmR || b === I.handL || b === I.handR) arm += w; }
    if (look.name === 'office' && arm < 0.3 && uv[2 * i + 1] > 0.75 && y < 0.574 * look.height) uv[2 * i + 1] = 0.5; // the shirt is tucked in
    if (look.name === 'office' && base[3 * i] > 0.88 && y > 0.68 * look.height && y < 0.74 * look.height && x > 0.05 && x < 0.13 && arm < 0.3) { P[3 * i + 2] -= 0.012; continue; } // the breast pocket is drawn: its own patch goes under the shirt
    if (look.name === 'raincoat' && base[3 * i] > 0.66 && base[3 * i] < 0.72 && arm < 0.3 && y < 0.56 * look.height && y > 0.5 * look.height) { P[3 * i + 2] -= 0.02; continue; } // so are the coat's
    if (arm < 0.35) continue;
    const sd = x > 0 ? 'L' : 'R', S = rest[I[`uarm${sd}`]], E = rest[I[`farm${sd}`]], W = rest[I[`hand${sd}`]], p = [x, y, P[3 * i + 2]]; // towards the bone, all layers alike
    const on = (A, B) => { const d = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], q = ((p[0] - A[0]) * d[0] + (p[1] - A[1]) * d[1] + (p[2] - A[2]) * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2); return [q, d.map((v, c) => A[c] + v * q)]; };
    let [q, c] = on(S, E); const low = q > 1; if (low) [q, c] = on(E, W); if (under && low && q > 0.6) continue;
    let f = 1 - smooth(0.35, 0.95, arm) * (low ? 0.15 - 0.09 * smooth(0.3, 1, q) : 0.10 * smooth(-0.2, 0.25, q) + 0.02) - (under ? 0.08 : 0);
    if (low && kd !== 0 && q > 0.6) { const r = Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) * f, most = (look.name === 'raincoat' ? 0.058 : look.name === 'auntie' || look.name === 'trench' || look.name === 'hero' ? 0.050 : 0.044) * k; if (r > most) f *= (most + (r - most) * 0.2) / r; } // no wide open cuffs
    const cut = low && kd !== 0 && q > 0.945 ? (0.945 + (q - 0.945) * 0.25 - q) : 0; // cuffs end in one line
    for (let j = 0; j < 3; j++) P[3 * i + j] = c[j] + (p[j] - c[j]) * f + cut * (W[j] - E[j]);
  }
}

// Eyes of a look (metres, rest pose), for the features of the face.
const eyes = new Map();
function eyeOf(pack, look) {
  const k = `${look}`; if (eyes.has(k)) return eyes.get(k);
  const a = pack.geo[`${look}_near`].attributes; let y = 0, z = 0, x = 0, n = 0;
  for (let i = 0; i < a.position.count; i++) if (Math.round(a.uv.getX(i) * 15.94) === 1) { x += abs(a.position.getX(i)); y += a.position.getY(i); z += a.position.getZ(i); n++; }
  const e = [x / max(1, n), y / max(1, n), z / max(1, n)], b = pack.geo[`${look}_near`].userData.base; let my = 0, m = 0; // the line of the mouth: its inside is nearly black
  for (let i = 0; i < a.position.count; i++) { const dy = a.position.getY(i) - e[1]; if (a.uv.getX(i) < 0.03 && b[3 * i] < 0.1 && abs(a.position.getX(i)) < 0.018 && dy < -0.04 && dy > -0.1 && a.position.getZ(i) > e[2] - 0.03) { my += dy; m++; } }
  e.push(m ? my / m : -0.07 * pack.looks[look].height / 1.7); eyes.set(k, e); return e;
}

export function person(pack, look, seed, wet = 0) {
  const L = pack.looks[look], r = (k) => h1(seed + 0.137, k), e = eyeOf(pack, look), man = MEN.has(look), child = L.height < 1.45, kid = child ? 0.3 : 1;
  const tone = r(1), warm = r(2) - 0.5, age = child ? 0 : OLD.has(look) ? 0.75 + 0.25 * r(3) : clamp((r(3) - 0.35) * 1.25, 0, 0.8);
  const l = 1.12 - 0.42 * tone; // fair to deeply tanned
  return Float32Array.from([
    l * (1.0 + 0.03 * warm), l * (0.99 - 0.07 * tone - 0.04 * warm), l * (0.97 - 0.15 * tone - 0.10 * warm), seed * 17 + r(4) * 40,
    age, OLD.has(look) ? 0.4 : age > 0.45 ? (age - 0.45) * 1.6 * r(5) : 0, r(6), man ? clamp(r(7) * 1.5 - 0.45, 0, 1) : 0,
    e[0], e[1], e[2], L.height / 1.7,
    wet, L.rest[pack.index.hips][1], (r(8) - 0.45) * 0.17 * kid, (man ? 0.045 : 0.03) * clamp(r(9) * 1.6 - 0.6 + 0.3 * age, 0, 1) * kid,
    (r(10) - 0.5) * 0.09 * kid, (r(11) - 0.5) * 0.14 * kid, (r(12) - 0.45) * 0.009 * kid, (r(13) - 0.5) * 0.034 * kid, // head width, face length, nose, shoulders
    (r(14) - 0.5) * 0.10 * kid, r(15), man ? 1 : 0, L.rest[pack.index.chest][1], // cheeks, blush, man, height of the chest
    r(16) < 0.5 ? 0.022 : -0.024, r(17), (r(18) - 0.5) * 0.006 * kid, look === 'cook' ? 3 : look === 'office' ? 1 : look === 'raincoat' || look === 'trench' ? 2 : 0, // parting, brows, eye size, shirt or coat
    L.rest[pack.index.hips][1], e[3] / (L.height / 1.7), 0, 1, // height of the mouth under the eyes
  ]);
}

const NOISE = `
float cH(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float cN3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(cH(i), cH(i + vec3(1,0,0)), f.x), mix(cH(i + vec3(0,1,0)), cH(i + vec3(1,1,0)), f.x), f.y), mix(mix(cH(i + vec3(0,0,1)), cH(i + vec3(1,0,1)), f.x), mix(cH(i + vec3(0,1,1)), cH(i + vec3(1,1,1)), f.x), f.y), f.z); }
float cR(vec3 p){ float n = 1.0 - abs(2.0 * cN3(p) - 1.0); return n * n; } // ridges
float cS(vec3 p){ float n = cN3(p) * 0.65 + cN3(p * 1.9 + 4.7) * 0.35; return smoothstep(0.25, 0.75, n); } // rolls: soft valleys, broad backs
float cG(float x, float w){ x /= w; return exp(-x * x); }
`;
const VARY = 'varying vec3 cP; varying vec3 cNr; varying vec4 cClo; varying float cTint; flat varying mat4 cA; flat varying mat4 cB; flat varying float cKd;';
export const VERTEX_HEAD = `attribute vec4 clo; ${VARY}\nfloat cSq(float x, float w) { x /= w; return exp(-x * x); }\n`;
// c: the rest position, moved a little so that no two people share a face or a build; the mouth, the eyes and the hands stay where they are
export const VERTEX_BODY = `
  cP = position; cNr = normal; cClo = clo; cTint = uv.y; cKd = uv.x * 15.94;
  { float k = cA[2].w; vec3 f = (position - vec3(0.0, cA[2].y, cA[2].z)) / k; float hd = smoothstep(-0.165, -0.12, f.y) * step(clo.z, 0.5);
    float jaw = smoothstep(-0.005, -0.075, f.y), front = smoothstep(-0.05, 0.02, f.z);
    transformed.x *= 1.0 + hd * (cB[0].x + cA[3].z * jaw + cB[1].x * cSq(f.y + 0.03, 0.022) * front);
    transformed.y += k * hd * cB[0].y * min(0.0, f.y + 0.066) * smoothstep(-0.16, -0.11, f.y) + k * hd * 0.10 * cB[0].x * max(0.0, f.y);
    transformed.z += k * hd * cB[0].z * cSq(f.y + 0.036, 0.014) * cSq(f.x, 0.013) * front;
    float y = position.y / (1.7 * k), ax = abs(position.x), tr = (1.0 - clo.z) * (1.0 - 0.7 * clo.w);
    float belly = cA[3].w * cSq(y - 0.615, 0.075) * tr;
    transformed.z += belly * smoothstep(-0.01, 0.07, position.z); transformed.x += sign(position.x) * belly * 0.35 * smoothstep(0.03, 0.12, ax);
    transformed.x += sign(position.x) * cB[0].w * smoothstep(0.05, 0.14, ax) * (1.0 - smoothstep(0.24, 0.42, ax)) * smoothstep(0.68, 0.78, y) * (1.0 - smoothstep(0.83, 0.86, y)); }
`;
// Coat tails, skirts, trouser ends and long hair in the wind: more the further below the hips (the ears) they hang. Rest pose's space, so it rides on whatever the bones do.
const FLUTTER = `
  { vec3 o = modelMatrix[3].xyz; vec2 a = bAir(o.xz); float m = length(a), kd = floor(cKd + 0.5), k = cA[2].w; vec3 l = transpose(mat3(modelMatrix)) * vec3(a.x, 0.0, a.y);
    bool cloth = kd > 2.5 && kd != 7.0 && kd != 8.0 && kd != 9.0 && kd != 12.0; float ph = o.x * 1.7 + o.z * 2.3 + cA[0].w;
    float drop = cloth ? (1.0 - clo.z) * (1.0 - clo.w) * smoothstep(0.02, 0.48, (cA[3].y - position.y) / k) : 0.0; // hangs free
    float leg = cloth ? clo.w * smoothstep(0.38, 0.05, position.y / k) : 0.0, hair = kd == 2.0 ? smoothstep(-0.09, -0.27, (position.y - cA[2].y) / k) : 0.0, an = atan(position.x, position.z);
    float wave = sin(uBt * 5.1 + ph + an * 3.0 + position.y * 9.0), quick = sin(uBt * 11.7 + ph * 1.7 - an * 5.0 + position.y * 17.0);
    transformed += normal * (drop * (0.008 + 0.020 * m) * (1.0 + 0.6 * wave + 0.4 * quick) + leg * (0.002 + 0.006 * m) * (1.0 + quick));
    transformed += vec3(l.x, 0.0, l.z) * ((drop * 0.035 + hair * 0.030) * (1.0 + 0.5 * wave)) + hair * vec3(0.007, 0.0, 0.004) * (0.4 + m) * quick;
    float d = length(o.xz - cameraPosition.xz); cKeep = abs(cameraPosition.y - o.y - k) < 1.6 * k ? smoothstep(0.38, 0.52, d) : 1.0;
    cB[3].z = smoothstep(-0.3, 0.8, dot(normalize(modelMatrix[2].xyz), normalize(vec3(o.x - cameraPosition.x, 0.0, o.z - cameraPosition.z) + 1e-4))); } // whoever comes too near steps out of the picture; cB[3].z: 1 seen from behind, 0 from the front
`;
export const FRAGMENT_HEAD = `${VARY}\nuniform float uCloth;\nfloat cRough = -1.0, cBump = 0.0, cShine = 1.0;\n${NOISE}
vec3 cTilt(vec3 N, vec3 P, float h) { // the surface leans with the slope of h (metres)
  vec3 dx = dFdx(P), dy = dFdy(P), r1 = cross(dy, N), r2 = cross(N, dx); float d = dot(dx, r1);
  vec3 g = sign(d) * (dFdx(h) * r1 + dFdy(h) * r2); float a = abs(d), l = length(g); if (l > 1.1 * a) g *= 1.1 * a / l;
  return normalize(max(a, 1e-12) * N - g); }
`;
// col: linear colour (rgb), k: surface kind, dist: metres from the eye
export const FRAGMENT_BODY = (col, kind, dist) => `
  { float k = floor(${kind} + 0.5), near = 1.0 - smoothstep(uCloth * 0.72, uCloth, ${dist}), seed = cA[0].w; vec3 c = ${col}, p = cP, n = normalize(cNr);
    float px = max(length(dFdx(p)), length(dFdy(p))), H = 1.7 * cA[2].w, ao = cClo.x, side = p.x < 0.0 ? -1.0 : 1.0;
    vec3 f = (p - vec3(0.0, cA[2].y, cA[2].z)) / cA[2].w; float L = dot(c, vec3(0.3, 0.6, 0.1));
    if (k < 0.5) { // skin
      c *= cA[0].rgb; { float g = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = mix(vec3(g), c, 0.88) * vec3(0.97, 0.99, 1.01); } // the painted tones are for a lamp's white light: under the street's warm ones they went orange
      float head = step(cClo.z, 0.5) * smoothstep(-0.17, -0.13, f.y), ax = abs(f.x), front = smoothstep(-0.03, 0.02, f.z);
      if (near > 0.01) {
        float m = cN3(p * 95.0 + seed), m2 = cN3(p * 26.0 + seed), blush = 0.55 + 0.6 * cB[1].y, age = cA[1].x;
        float red = head * (front * (0.75 * cG(length(vec2(ax - 0.042, f.y + 0.038)), 0.021) + 0.8 * cG(length(vec2(ax * 0.9, f.y + 0.036)), 0.013) + 0.25 * cG(length(vec2(ax, f.y + 0.10)), 0.016)) + 0.8 * smoothstep(0.062, 0.076, ax) * step(-0.07, f.y));
        red += (1.0 - head) * cClo.z * (0.25 + 0.5 * m2); // knuckles and fingertips
        c = mix(c, c * vec3(1.10, 0.70, 0.62), near * clamp(red * blush, 0.0, 1.0) * 0.30);
        c *= mix(1.0, 0.84 + 0.22 * m2 + 0.10 * m, near);
        float eyeD = length(vec2((ax - cA[2].x / cA[2].w) / 1.45, f.y - 0.003)); // sockets, the fold above the lid, bags of the older
        c *= mix(vec3(1.0), vec3(0.63, 0.55, 0.55), near * head * front * (0.62 * cG(eyeD, 0.0150) + 0.22 * cG(eyeD, 0.0260) + 0.30 * age * cG(length(vec2((ax - cA[2].x / cA[2].w) / 1.7, f.y + 0.014)), 0.006)));
        c *= 1.0 - near * head * front * 0.60 * cG(f.y + 0.049, 0.0042) * cG(ax - 0.004, 0.009); // under the nose
        float lines = cG(ax - 0.030 - 0.35 * (-0.045 - f.y), 0.0022) * smoothstep(-0.078, -0.066, f.y) * smoothstep(-0.040, -0.052, f.y); // from the nose to the corners of the mouth
        lines += age * (cG(fract(f.y * 105.0) - 0.5, 0.13) * smoothstep(0.030, 0.038, f.y) * smoothstep(0.075, 0.055, f.y) * smoothstep(0.045, 0.02, ax) * 0.7 + cG(fract((f.y + ax * 0.5) * 190.0) - 0.5, 0.16) * cG(length(vec2(ax - 0.056, f.y - 0.002)), 0.010));
        c *= 1.0 - near * head * front * clamp(lines, 0.0, 1.0) * (0.10 + 0.40 * age); cBump -= near * head * front * lines * 0.0006 * age;
        float my = f.y - cB[3].y, lip = smoothstep(0.025, 0.017, ax) * front * head * near; // the lower lip as wide as the upper, the line between them dark
        c = mix(c, c * vec3(0.92, 0.60, 0.58), lip * smoothstep(0.0, -0.002, my) * smoothstep(-0.013, -0.008, my) * step(0.24, L) * 0.40); c *= 1.0 - lip * 0.50 * cG(my + 0.0008, 0.0028);
        float beard = smoothstep(-0.050, -0.062, f.y) * smoothstep(-0.150, -0.112, f.y) * smoothstep(-0.075, -0.02, f.z) * (1.0 - 0.95 * cG(length(vec2(ax * 0.55, my + 0.002)), 0.012)) + 0.7 * cG(length(vec2(ax * 0.5, my - 0.016)), 0.006) * front;
        c = mix(c, c * vec3(0.50, 0.53, 0.58), near * head * cA[1].w * clamp(beard, 0.0, 1.0) * (0.35 + 0.35 * smoothstep(0.35, 0.65, cN3(p * 1400.0)) + 0.2 * m2));
        cBump += near * (m - 0.5) * 0.0003;
      }
      c *= 1.0 - near * head * front * (0.36 * cG(ax - 0.017, 0.0050) * cG(f.y + 0.036, 0.011) + 0.36 * cG(f.y + 0.084, 0.006) * cG(ax, 0.017) + 0.24 * smoothstep(0.040, 0.066, ax + 0.18 * max(0.0, -0.05 - f.y))); // beside the nose, under the lower lip
      c *= 1.0 - 0.45 * smoothstep(-0.10, -0.125, f.y) * smoothstep(0.075, 0.03, f.z); // the chin's shade on the throat
      c *= mix(1.0, 0.56 + 0.26 * smoothstep(0.02, -0.11, f.y), head); // the canopy shades brow and eyes most, the wet street lights the chin
      cRough = mix(0.56, 0.64, cClo.z); { float in_ = smoothstep(0.015, 0.09, L); cShine = in_ * (0.35 + 0.65 * ao); cBump *= in_; } // no gleam from inside the mouth
      c *= mix(vec3(1.0), vec3(0.40, 0.35, 0.36) + ao * vec3(0.60, 0.65, 0.64), 0.9); // light bleeds warm into the hollows of skin
    } else if (k < 1.5) { c *= 0.62 - 0.36 * smoothstep(0.000, 0.006, f.y); c *= 0.55 + 0.45 * ao; { float g0 = 0.0008 / (0.0008 + 0.5 * px); c = min(c, vec3(mix(0.075, 0.16, g0))); c += near * vec3(0.17, 0.185, 0.20) * g0 * g0 * cG(length(vec2(abs(f.x) - cA[2].x / cA[2].w - 0.0012 * sign(f.x), f.y - 0.0016)), 0.0008 + 0.5 * px); cRough = 0.45; cShine = 0.35 * g0 * g0; } // one glint; // the lid's shade on the eye
    } else if (k < 2.5) { // hair: strands out of a whorl at the crown, a parting, grey that comes strand by strand
      float grey = cA[1].y, brow = step(length(f - vec3(0.0, 0.02, 0.0)), 0.062); vec3 w = f - vec3(cB[2].x * 0.6, 0.0, -0.085); float a = atan(w.x, w.z), r = length(w);
      float s1 = cN3(vec3(a * 17.0, r * 9.0 + f.y * 6.0, seed)), s2 = cN3(vec3(a * 62.0 + s1 * 3.0, r * 16.0 + f.y * 12.0, seed + 7.0)), s3 = cN3(vec3(a * 190.0, r * 22.0, seed + 3.0));
      float fine = 1.0 - smoothstep(0.0002, 0.0006, px), mid = 1.0 - smoothstep(0.0007, 0.0022, px), low = 1.0 - smoothstep(0.0030, 0.0080, px); s1 = mix(0.5, s1, low); s2 = mix(0.5, s2, mid); s3 = mix(0.5, s3, fine);
      float st = mix(0.5, s1 * 0.45 + s2 * 0.4 + s3 * 0.25, near);
      float old_ = smoothstep(0.045, 0.085, L); // a head of grey hair: warmed like dark hair it read as blonde under the lamps
      c = mix(c, vec3(L) * mix(vec3(1.42, 1.02, 0.78), vec3(0.80, 1.0, 1.30), old_), mix(0.45 + 0.4 * cA[1].z, 0.9, old_)); c = max(c, vec3(0.0120, 0.0098, 0.0086)); c *= mix(0.72 + 1.45 * st * st + 0.20 * cA[1].z, 0.44 + 0.75 * st * st, old_);
      c = mix(c, vec3(0.30, 0.295, 0.285) * (0.35 + 1.0 * st), clamp(grey * 1.5 * smoothstep(0.75 - grey, 1.15 - grey * 0.6, s2 + 0.35 * smoothstep(0.03, -0.02, f.y) * smoothstep(-0.05, 0.0, f.z)), 0.0, 0.9) * (1.0 - 0.6 * brow));
      float pale = smoothstep(0.08, 0.20, L); // white hair lit like dark hair was a flat white cap: duller, colder, in locks light and dark
      c = mix(c, vec3(dot(c, vec3(0.3, 0.6, 0.1))) * vec3(0.99, 1.0, 1.0), 0.8 * pale);
      c *= mix(1.0, 0.40 + 0.26 * smoothstep(0.30, 0.70, mix(0.5, cN3(vec3(a * 70.0 + s1 * 2.0, r * 14.0 + f.y * 9.0, seed + 11.0)), mid)), pale); // fine and soft: broad bands read as stripes
      c *= 1.0 - 0.45 * pale * brow; // white brows stood out like paint
      if (brow < 0.5) { cBump += near * ((s1 - 0.5) * 0.0022 + (s2 - 0.5) * 0.0017 + (s3 - 0.5) * 0.0006);
        float pt = cG(f.x - cB[2].x - 0.004 * sin(f.z * 90.0), 0.0016 + px * 0.5) * smoothstep(0.055, 0.075, f.y) * smoothstep(-0.055, -0.03, f.z); c = mix(c, vec3(0.16, 0.085, 0.055) * cA[0].rgb, near * pt * 0.12 * step(cB[2].w, 1.5)); cBump -= near * pt * 0.0012; }
      cRough = 0.74 + 0.2 * s2; cShine = 0.22 + 0.10 * cA[3].x; c *= 0.35 + 0.65 * ao;
      if (cClo.y > 0.004) { float an = atan(p.x, 0.02 - p.z); if (mix(0.5, smoothstep(0.24, 0.76, 0.28 * cN3(vec3(an * 22.0, p.y * 3.0, seed)) + 0.36 * mix(cN3(vec3(an * 34.0, p.y * 2.0, seed + 9.0)), cN3(vec3(an * 58.0, p.y * 4.0, seed)), mid) + 0.36 * mix(0.5, cN3(vec3(an * 150.0, p.y * 6.0, seed + 5.0)), fine)), near) < cClo.y * cClo.y * 0.95) discard; } // the neckline ends in single locks
    } else if (k == 7.0 || k == 8.0 || k == 9.0 || k == 1.0) { float m = near > 0.01 ? cN3(p * 60.0 + seed) : 0.5; c *= (0.88 + 0.24 * m) * (0.45 + 0.55 * ao); cRough = k == 7.0 ? 0.34 + 0.25 * m : k == 9.0 ? 0.35 : 0.8; // leather, soles, metal
      float kb = H / 1.65, hn = (p.y - 0.5 * H) / (0.1 * kb), zn = p.z / (0.135 * kb);
      if (k == 7.0 && abs(hn) < 1.1 && abs(p.x) > 0.19 * kb) { // the shoulder bag: a flap with its edge and stitching, a tab and a brass clasp
        float flap = smoothstep(-0.10, -0.06, hn), under = (1.0 - flap) * smoothstep(-0.42, -0.08, hn);
        c *= 0.70 * (1.0 - 0.6 * under); c *= 1.0 + 0.5 * cG(hn, 0.045);
        float st = cG(abs(zn) - 0.82, 0.025) * step(0.5, fract(p.y * 90.0)) * step(hn, 0.86) + cG(hn - 0.10, 0.028) * step(0.5, fract(p.z * 90.0)) * step(abs(zn), 0.82);
        c = mix(c, c * 2.6, near * clamp(st, 0.0, 1.0) * 0.8);
        float tab = smoothstep(0.17, 0.13, abs(zn)) * step(-0.42, hn); c *= 1.0 - 0.4 * tab;
        float cl = smoothstep(0.12, 0.10, abs(zn)) * smoothstep(0.17, 0.14, abs(hn + 0.24)), in_ = smoothstep(0.07, 0.05, abs(zn)) * smoothstep(0.09, 0.07, abs(hn + 0.24));
        c = mix(c, vec3(0.32, 0.23, 0.08), cl * (1.0 - in_)); cRough = mix(cRough, 0.28, cl);
      }
    } else { // cloth
      float arm = cClo.z, leg = cClo.w * (1.0 - arm), trunk = max(0.0, 1.0 - arm - leg), cr = cClo.y, stiff = k == 6.0 ? 1.0 : 0.0, soft = k == 4.0 ? 0.6 : 1.0, h = 0.0, y = p.y / H;
      if (k == 12.0) { cRough = 0.7; c *= 0.5 + 0.5 * ao; }
      else {
        c *= 1.0 - 0.45 * smoothstep(0.35, 0.80, L); // washed white cotton, not paper: under a lamp the folds went lost in white
        if (near > 0.01) {
          vec3 ad = vec3(side * 0.70711, -0.70711, 0.0); float a = dot(p, ad), b = dot(p, vec3(side * 0.70711, 0.70711, 0.0)); vec3 q; float big = 0.0, fine = 0.0, hang = 0.0;
          float wob = cN3(p * 9.0 + seed);
          if (arm > 0.02) { q = vec3(a * 27.0 + p.z * 16.0 * (wob - 0.2) + b * 9.0, b * 11.0, p.z * 11.0) + seed; big += arm * cS(q); fine += arm * cR(q * vec3(1.6, 0.8, 0.8) + 5.0); hang += arm * cS(vec3(a * 5.0, b * 24.0, p.z * 24.0) + seed); }
          if (leg > 0.02) { q = vec3(p.x * 11.0, p.y * 24.0 + p.z * 15.0 + side * p.x * 14.0 * wob, p.z * 11.0) + seed; big += leg * cS(q); fine += leg * cR(q * vec3(0.9, 1.5, 0.9) + 3.0); hang += leg * cS(vec3(p.x * 26.0, p.y * 3.2, p.z * 26.0) + seed + 3.0); }
          if (trunk > 0.02) { q = vec3(p.x * 9.0, p.y * 25.0 + p.x * 16.0 * (fract(seed) - 0.5) + 9.0 * (cN3(p * 4.5 + seed * 1.7) - 0.5), p.z * 9.0) + seed; big += trunk * cS(q); fine += trunk * cR(q * vec3(0.9, 1.4, 0.9) + 9.0);
            hang += trunk * cS(vec3(p.x * 19.0 + wob, p.y * 3.4 + abs(p.x) * 2.0, p.z * 19.0) + seed + 1.0); }
          float drop = smoothstep(0.62, 0.45, y) * (1.0 - leg * 0.35); // coats and skirts fall in long folds
          h = 0.55 * soft * (cr * (0.0085 * big + 0.0040 * fine) + (1.0 - 0.55 * cr) * hang * (0.0040 + 0.0065 * drop) + 0.0022 * big);
          float deep = soft * (cr * (0.52 * big + 0.26 * fine) + (1.0 - 0.6 * cr) * hang * (0.40 + 0.30 * drop) + 0.18 * big); // ridges carry the light, valleys lose it
          c *= mix(1.0, (0.56 + 0.72 * clamp(deep * 1.25, 0.0, 1.0)) * (0.90 + 0.2 * wob), near * (0.54 - 0.24 * stiff) * (1.0 - 0.15 * smoothstep(0.30, 0.60, dot(c, vec3(0.3, 0.6, 0.1)))));
          // seams: shoulder, side, trouser leg; the button side of a front; a pocket; the hem
          float w = 0.0011 + px * 0.6, seam = 0.0, stitch = 0.0;
          seam += trunk * cG(p.z + 0.012, w) * step(0.1, abs(p.x)) + leg * cG(p.z + 0.004, w) * step(0.4, abs(n.x)) * step(cTint, 0.75) + 0.7 * cG(cClo.z - 0.5, fwidth(cClo.z) * 0.8 + 0.012) * step(0.6, y);
          if (cTint > 0.75 && n.z > 0.35 && arm < 0.3 && cB[2].w < 2.5) {
            float shirt = step(0.5, cB[2].w) * step(cB[2].w, 1.5), fx = p.x - 0.0175; seam += cG(fx, w) * step(y, 0.83) * (cB[2].w > 0.5 ? 1.0 : 0.6);
            stitch += cG(p.x + 0.0175, w) * step(y, 0.83) * step(0.5, cB[2].w);
            vec2 bt = vec2(p.x, (fract(p.y / 0.088) - 0.5) * 0.088); float bd = length(bt); if (shirt > 0.5 && y > 0.575 && y < 0.81) { c = mix(c, vec3(0.55, 0.53, 0.48), near * (1.0 - smoothstep(0.0040, 0.0046 + px, bd))); c *= 1.0 - near * 0.5 * cG(bd - 0.0052, 0.0012 + px * 0.5); }
            vec2 pk = abs(vec2(abs(p.x) - 0.105 * cA[2].w, p.y - (cB[2].w > 1.5 ? 0.535 : 0.70) * H)) - vec2(0.052, 0.058) * cA[2].w; float pd = max(pk.x, pk.y); if (cB[2].w > 1.5 || (p.x > 0.0 && cB[1].z > 0.5)) { seam += 0.8 * cG(pd, w); h += near * 0.0009 * smoothstep(0.002, -0.002, pd); }
          }
          if (cTint > 0.25 && cTint < 0.75) seam += 0.8 * step(0.5, y) * cG(abs(p.x) - 0.115 - (y - 0.5) * 0.3, w) * step(0.2, n.z); // slanted trouser pockets
          if (k == 6.0 && n.z < 0.1) { float back = smoothstep(0.1, -0.15, n.z); seam += back * (cG(p.x, w * 1.6) * step(0.58, y) + cG(y - 0.742 + 1.6 * p.x * p.x, w * 1.4) * (1.0 - arm) + cG(p.x, w * 1.6) * step(y, 0.44)); } // a raincoat from behind: the hood's seam, the cape over the shoulders, the vent
          c *= 1.0 - near * (0.55 * clamp(seam, 0.0, 1.0) + 0.22 * clamp(stitch, 0.0, 1.0) * step(0.4, fract(p.y * 220.0))); h -= near * 0.0013 * clamp(seam, 0.0, 1.0);
          // the weave, a hand's breadth from the eye; ribs of knitwear a little further
          float fw = 1.0 - smoothstep(0.0003, 0.0009, px); if (k != 6.0) { float pale = 1.0 - 0.5 * smoothstep(0.30, 0.60, dot(c, vec3(0.3, 0.6, 0.1))), yarn = pale * (1.0 - smoothstep(0.0012, 0.0036, px)), slub = pale * (1.0 - smoothstep(0.0022, 0.0055, px)); // uneven yarn, seen from an arm's length; its thick places and small creases from across a table
            if (yarn > 0.0) c *= 1.0 + near * yarn * 0.17 * (cN3(vec3((p.x + p.z) * 620.0, p.y * 70.0, seed)) + cN3(vec3((p.x - p.z) * 70.0, p.y * 620.0, seed + 4.0)) - 1.0);
            if (slub > 0.0) { float t1 = cN3(vec3((p.x + p.z) * 330.0, p.y * 60.0, seed + 2.0)), t2 = cN3(vec3((p.x - p.z) * 60.0, p.y * 330.0, seed + 6.0)), t3 = cN3(p * 62.0 + seed); c *= 1.0 + near * slub * (0.13 * (t1 + t2 - 1.0) + 0.05 * (t3 - 0.5)); h += near * slub * 0.0005 * (0.5 * t3 + t1 + t2); } }
          if (fw > 0.0 && k != 6.0) { vec2 wv = vec2(p.x + p.z, p.y) * 2900.0; c *= 1.0 + near * fw * 0.10 * sin(wv.x) * sin(wv.y); }
          if (k == 4.0) { float rb = (1.0 - smoothstep(0.0005, 0.0012, px)) * (1.0 - 0.7 * arm); float rr = sin((arm > 0.5 ? b * 1.6 + p.z : atan(p.x, p.z) * 0.13) * 1500.0); c *= 1.0 + near * rb * 0.14 * rr; h += near * rb * rr * 0.0004; }
          cBump += near * h;
        } else c *= 0.87;
        float dust = smoothstep(0.10, 0.02, y) * leg; c = mix(c, c * 0.6 + 0.004, dust * 0.8); // splashed trouser ends
        float wetN = cN3(p * 14.0 + seed), wet = cA[3].x * smoothstep(0.15, 0.55, n.y * 0.8 + 0.35 * wetN + 0.75 * smoothstep(0.66, 0.83, y + 0.16 * (cN3(vec3(p.x * 30.0, p.y * 5.0, p.z * 30.0) + seed) - 0.5)) - 0.12) ; wet = max(wet, cA[3].x * 0.7 * smoothstep(0.16, 0.04, y + 0.05 * wetN));
        wet = clamp(max(wet * 1.25, 0.75 * min(1.0, 4.0 * cA[3].x) * smoothstep(0.30, 0.06, y + 0.10 * (wetN - 0.5))), 0.0, 1.0); // the street splashes whoever is out in it up to the knee
        c *= 1.0 - (k == 6.0 ? 0.20 : 0.58) * wet; cRough = mix(k == 6.0 ? 0.46 : 0.86, k == 6.0 ? 0.26 : 0.34, wet); cShine = k == 6.0 ? 0.9 : 0.55 + 1.05 * wet;
        c *= mix(0.68, 1.0, smoothstep(0.05, 0.60, y)); // between other people's legs there is less sky
        c *= 0.30 + 0.70 * ao;
      }
    }
    ${col} = c; }
`;
const DEFAULTS = 'cA = mat4(1.0, 1.0, 1.0, 3.0, 0.2, 0.0, 0.5, 0.0, 0.031, 1.55, 0.09, 1.0, 0.0, 0.9, 0.0, 0.0); cB = mat4(0.0);';

// A thin cool edge of sky and rain light on the outline (the smooth normal: creases would sparkle), as strong as the open light of the place allows, strongest on a back.
const RIM = `
  { float rE = 1.0 - clamp(abs(dot(nonPerturbedNormal, geometryViewDir)), 0.0, 1.0); rE *= rE; rE *= rE;
    float rA = dot(reflectedLight.indirectDiffuse, vec3(0.3333)) / max(dot(material.diffuseColor, vec3(0.3333)), 0.02);
    // lit windows and wet ground all round: under a dark umbrella a face and hair still get this much
    if (cKd < 2.5) { float fill = max(0.0, (cKd < 1.5 ? 0.16 : 0.24) - rA) * (0.35 + 0.65 * clamp(1.0 - abs(dot(nonPerturbedNormal, geometryViewDir)) * 0.6, 0.0, 1.0)) * (0.4 + 0.6 * cClo.x);
      reflectedLight.indirectDiffuse += material.diffuseColor * vec3(1.12, 0.98, 0.84) * fill;
      if (cKd > 1.5) reflectedLight.indirectSpecular += vec3(0.80, 0.92, 1.0) * 0.045 * fill; }
    reflectedLight.indirectSpecular += vec3(0.62, 0.82, 1.0) * (min(rA, 0.5) * rE * (0.12 + 0.46 * cB[3].z) * (0.3 + 0.7 * cClo.x) * (abs(cKd - 2.0) < 0.5 ? 0.60 : abs(cKd - 1.0) < 0.5 ? 0.0 : 1.0)); } // loose locks turn their edge to you all over the head
`;

export function wear(s) {
  s.uniforms.uCloth = LIVE_U.cloth;
  blow(s);
  s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${VERTEX_HEAD}${WIND_GLSL} flat varying float cKeep;`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>\n#ifdef USE_SKINNING\n cA = getBoneMatrix(${SLOT}.0); cB = getBoneMatrix(${SLOT + 1}.0);\n#else\n ${DEFAULTS}\n#endif\n${VERTEX_BODY}${FLUTTER}`);
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${FRAGMENT_HEAD}${FADE_GLSL} flat varying float cKeep;`)
    .replace('#include <color_fragment>', `#include <color_fragment>\n if (bGone(cKeep)) discard;\n${FRAGMENT_BODY('diffuseColor.rgb', 'cKd', 'length(vViewPosition)')}`)
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n if (cRough >= 0.0) roughnessFactor = cRough;')
    .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n if (cBump != 0.0) normal = cTilt(normal, -vViewPosition, cBump);')
    .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.specularColor *= cShine; material.specularColorBlended *= cShine;')
    .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${RIM}`);
}
