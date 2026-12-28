// Ferry: kind 'ferry', one boat on a closed loop between the harbour's two pier berths, with dwell.
// State is a pure function of t (cubic Bezier legs, smoothstep timing) so tape + view are seekable.
// a: a0 wake intensity 0..1, a1 bob phase (rad), a2 variant, a3 0.
import { BERTHS, FERRY } from '../district/harbour.js';
import { survey } from '../district/city.js';
import { SHADED } from '../district/walking.js';
import { seaAt, SHIP } from '../district/sea.js';
import { fbm } from '../district/sky.js';
import { WALKING } from '../district/walking.js';

const ID = 'ferry.0';
export const DWELL = 6, LEG = 72, PERIOD = 2 * (DWELL + LEG);   // 156 s loop
const T0 = DWELL + LEG * 0.111;  // t=0: just off the west berth, eastbound, crossing the opening frame left to right
const REACH = 353;              // Bezier handle length: wide swing so the hull clears both piers

const A = BERTHS.A, B = BERTHS.B;
const ctrl = (from, to) => [from.pos, [from.pos[0] + from.heading[0] * REACH, from.pos[1] + from.heading[1] * REACH],
  [to.pos[0] - to.heading[0] * REACH, to.pos[1] - to.heading[1] * REACH], to.pos];
const LEGS = [ctrl(A, B), ctrl(B, A)];

function bez(P, u) {
  const v = 1 - u, b0 = v * v * v, b1 = 3 * v * v * u, b2 = 3 * v * u * u, b3 = u * u * u;
  const d0 = -3 * v * v, d1 = 3 * v * v - 6 * u * v, d2 = 6 * u * v - 3 * u * u, d3 = 3 * u * u;
  return {
    p: [b0 * P[0][0] + b1 * P[1][0] + b2 * P[2][0] + b3 * P[3][0], b0 * P[0][1] + b1 * P[1][1] + b2 * P[2][1] + b3 * P[3][1]],
    d: [d0 * P[0][0] + d1 * P[1][0] + d2 * P[2][0] + d3 * P[3][0], d0 * P[0][1] + d1 * P[1][1] + d2 * P[2][1] + d3 * P[3][1]],
  };
}

// Out of the west berth she closes the promenade on a slant while she crosses, and only then swings north for the far
// pier: metres south of the plain curve at a few places along the leg, [curve parameter, m], joined smoothly.
const CLOSING = [[0, 0], [0.022, -0.7], [0.05, 6], [0.1, 21.8], [0.21, 47.9], [0.7, 0]];
function closing(s) {
  const K = CLOSING, n = K.length - 1; let i = 0; while (i < n - 1 && s > K[i + 1][0]) i++;
  const slope = (j) => (j <= 0 || j >= n ? 0 : (K[j + 1][1] - K[j - 1][1]) / (K[j + 1][0] - K[j - 1][0]));
  const [a, p] = K[i], [b, q] = K[i + 1], h = b - a, u = Math.min(1, (s - a) / h), m = slope(i) * h, k = slope(i + 1) * h, c = 2 * (p - q) + m + k, e = 3 * (q - p) - 2 * m - k;
  return [((c * u + e) * u + m) * u + p, s > b ? 0 : ((3 * c * u + 2 * e) * u + m) / h];   // metres, and their slope
}

// → {pos:[x,z], heading:[hx,hz] unit, speed m/s, docked}
export function ferryAt(t) {
  const c = (((t + T0) % PERIOD) + PERIOD) % PERIOD;
  const half = DWELL + LEG, k = c < half ? 0 : 1, lc = c - k * half;
  const berth = k ? B : A;
  if (lc < DWELL) return { pos: berth.pos.slice(), heading: berth.heading.slice(), speed: 0, docked: true };
  const u = (lc - DWELL) / LEG, s = u * u * (3 - 2 * u), ds = 6 * u * (1 - u) / LEG;
  const { p, d } = bez(LEGS[k], s);
  if (!k) { const [z, dz] = closing(s); p[1] += z; d[1] += dz; }
  const L = Math.hypot(d[0], d[1]);
  return { pos: p, heading: [d[0] / L, d[1] / L], speed: L * ds, docked: false };
}

let VMAX = 0;
for (let i = 0; i <= 200; i++) VMAX = Math.max(VMAX, ferryAt(DWELL + LEG * (i / 200) - T0).speed);

export function ferryState(t) {
  const f = ferryAt(t);
  // rotY mapping local +x (bow) onto heading; under way she crabs, bow held up a little against a tide that sets her onto the quay
  const yaw = Math.atan2(-f.heading[1], f.heading[0]) + 0.11 * Math.min(1, 2 * f.speed / VMAX) * Math.sign(f.heading[0]);
  return { id: ID, kind: 'ferry', pos: [f.pos[0], 0, f.pos[1]], quat: [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)], a: [Math.min(1, f.speed / VMAX), (t * 1.25) % (2 * Math.PI), 0, 0] };
}

// The sister boat's line along the far shore: there and back twice while the ferry goes round once.
export const SISTER_Z = -352;
export const sisterX = (t) => 278 + 140 * Math.sin(4 * Math.PI * t / PERIOD + 4);

export function createSystem() {
  return {
    name: 'ferry',
    kinds: ['ferry'],
    init() {},
    step() {},
    snapshot(sim) { return [ferryState(sim.t)]; },
  };
}
export default createSystem;

// ---------- view ----------
// RGBA texture from a per-texel function (u, v in 0..1, v up): works headless and exports to glTF.
function dataTex(THREE, w, h, texel) {
  const px = new Uint8Array(w * h * 4);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) px.set(texel((i + 0.5) / w, (j + 0.5) / h), (j * w + i) * 4);
  const t = new THREE.DataTexture(px, w, h);
  t.colorSpace = THREE.SRGBColorSpace; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}

// Five-point star outline, tip up, outer radius 1.25 m.
const STAR = Array.from({ length: 10 }, (_, i) => {
  const r = i % 2 ? 0.53 : 1.25, a = Math.PI / 2 + i * Math.PI / 5;
  return [r * Math.cos(a), r * Math.sin(a)];
});
function inStar(x, y) {
  let inside = false;
  for (let i = 0, j = 9; i < 10; j = i++) {
    const [ax, ay] = STAR[i], [bx, by] = STAR[j];
    if ((ay > y) !== (by > y) && x < ax + (y - ay) * (bx - ax) / (by - ay)) inside = !inside;
  }
  return inside;
}

// Double-ended harbour ferry, 41 x 8.4 m: deep green hull with rounded ends, rub rail and tyre fenders, railed open
// decks, two saloons with windows lit unevenly, a glazed wheelhouse at each end, black funnel with the star.
// Waterline at y 0, bow local +x. `full` is what Blender renders; the walking page builds the light one.
export function buildBoat(THREE, rng, full = !WALKING || globalThis.__wholeWorld === true) {
  const g = new THREE.Group(); g.name = 'ferry.model';
  const mat = (name, color, o) => new THREE.MeshStandardMaterial({ name: 'ferry.' + name, color, roughness: 0.6, metalness: 0, ...o });
  const M = {
    belt: mat('belt', 0x0e1b16, { roughness: 0.5 }), white: mat('white', 0xcfd9d4, { roughness: 0.45 }), pale: mat('pale', 0x8fa7a1, { roughness: 0.5 }),
    deck: mat('deck', 0x39433e, { roughness: 0.35 }), rail: mat('rail', 0x9aa8a4, { roughness: 0.4 }), wood: mat('wood', 0x46251a, { roughness: 0.45 }),
    tyre: mat('tyre', 0x08090a, { roughness: 0.85 }), ring: mat('ring', 0xb8461c), people: mat('people', 0x14161b, { roughness: 0.9 }),
    lamp: mat('lamp', 0x202020, { emissive: 0xfff0d0, emissiveIntensity: 5 }), green: mat('green', 0x062014, { emissive: 0x2cb890, emissiveIntensity: 0.6 }),
    glass: mat('glass', 0x1c2a30, { roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.22, depthWrite: false }),
  };
  const box = new THREE.BoxGeometry(1, 1, 1), by = new Map();
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const put = (geo, m, x, y, z, sx = 1, sy = 1, sz = 1, ry = 0, rz = 0, rx = 0) => {   // batched per material
    const k = geo.clone().applyMatrix4(m4.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set(rx, ry, rz, 'YZX')), new THREE.Vector3(sx, sy, sz)));
    if (!by.has(m)) by.set(m, []); by.get(m).push(k);
  };
  const b = (m, ...a) => put(box, m, ...a);
  const rod = (m, ax, ay, az, bx, by_, bz, t) => {   // a square bar from a to b
    const dx = bx - ax, dy = by_ - ay, dz = bz - az, l = Math.hypot(dx, dz);
    b(m, (ax + bx) / 2, (ay + by_) / 2, (az + bz) / 2, Math.hypot(l, dy), t, t, -Math.atan2(dz, dx), Math.atan2(dy, l));
  };
  // Hull loft: stations along x; the plan is a superellipse (blunt, rounded stern; a little finer bow), the sheer rises
  // to both ends and the bilge turns under.
  const H = 22, W = 4.55, plan = (x) => { const n = x < 0 ? 2.3 : 2.9; return W * Math.max(0, 1 - Math.abs(x / H) ** n) ** (1 / n); };
  const sheer = (x) => 2.55 + 0.9 * Math.abs(x / H) ** 2.4;
  const NS = full ? 72 : 24, hp = [], huv = [], hi = [], dp = [], di = [];
  const SEC = full ? [[-1.0, 0.62], [-0.45, 0.82], [0.1, 0.93], [0.6, 0.975], [1.3, 1.0], [1.9, 1.01], [null, 1.02]] : [[-1.0, 0.65], [0.4, 0.94], [null, 1.02]];
  const xs = Array.from({ length: NS + 1 }, (_, i) => -H * Math.cos(Math.PI * i / NS));   // close stations at the ends
  for (const side of [1, -1]) {
    const base = hp.length / 3, K = SEC.length;
    for (const x of xs) for (const [sy, k] of SEC) {
      const y = sy ?? sheer(x);
      hp.push(x * (0.965 + 0.035 * (y + 1) / (sheer(x) + 1)), y, side * plan(x) * k);
      huv.push((x + H) / (2 * H) + (side < 0 ? 1 : 0), (y + 1) / 5);
    }
    for (let i = 0; i < NS; i++) for (let k = 0; k < K - 1; k++) {
      const p = base + i * K + k, n = p + K;
      if (side > 0) hi.push(p, n, p + 1, p + 1, n, n + 1); else hi.push(p, p + 1, n, p + 1, n + 1, n);
    }
  }
  xs.forEach((x, i) => {
    dp.push(x, sheer(x) - 0.1, plan(x), x, sheer(x) - 0.1, -plan(x));
    if (i < NS) { const p = i * 2; di.push(p, p + 2, p + 1, p + 1, p + 2, p + 3); }
  });
  const loft = (p, uv, ix) => { const k = new THREE.BufferGeometry(); k.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); k.setAttribute('uv', new THREE.Float32BufferAttribute(uv ?? new Float32Array(p.length / 3 * 2), 2)); k.setIndex(ix); k.computeVertexNormals(); return k; };
  // Grime: paint streaked by run-off below the deck edge, rust weeps, a fouled dark band at the waterline.
  const grime = dataTex(THREE, 1024, 128, (u, v) => {
    const y = v * 5 - 1, run = fbm(u * 420, v * 3, 31, 3), blot = fbm(u * 60, v * 14, 17, 4), weep = fbm(u * 190, v * 1.5, 53, 2);
    let c = [52, 100, 80];
    const f = 0.78 + 0.34 * blot - 0.5 * Math.max(0, run - 0.52);
    c = c.map((x) => x * f);
    if (weep > 0.63 && y > 0.5) { const k = Math.min(1, (weep - 0.63) * 9) * 0.6; c = c.map((x, i) => x + ([96, 62, 40][i] - x) * k); }
    if (y < 0.45 + 0.3 * blot) c = [20 + 18 * blot, 30 + 16 * blot, 26 + 12 * blot];
    return [c[0], c[1], c[2], 255];
  });
  grime.wrapS = THREE.RepeatWrapping;
  put(loft(hp, huv, hi), mat('hull', 0xffffff, { map: grime, roughness: 0.34 }), 0, 0, 0);
  put(loft(dp, null, di), M.deck, 0, 0, 0);
  // Along the deck edge on both sides: rubbing rail (heavy, black), white sheer line, then the bulwark rail.
  const around = (x0, x1, n, fn) => { for (let i = 0; i < n; i++) { const a = x0 + (x1 - x0) * i / n, c = x0 + (x1 - x0) * (i + 1) / n; for (const s of [-1, 1]) fn(a, c, s, i); } };
  const edge = (x, out = 0) => plan(x) * 1.02 + out;
  const along = (m, t, dy, out, n) => around(-21.9, 21.9, n, (a, c, s) => rod(m, a, sheer(a) + dy, s * edge(a, out), c, sheer(c) + dy, s * edge(c, out), t));
  const nRail = full ? 56 : 18;
  along(M.tyre, 0.34, -0.5, 0.08, nRail); along(M.white, 0.12, -0.06, 0.04, nRail);
  along(M.rail, 0.1, 1.02, -0.12, nRail); if (full) along(M.rail, 0.07, 0.55, -0.12, nRail);
  for (let x = -21.5; x <= 21.5; x += full ? 1.05 : 3.2) for (const s of [-1, 1]) rod(M.rail, x, sheer(x) - 0.1, s * edge(x, -0.12), x, sheer(x) + 1.05, s * edge(x, -0.12), 0.08);
  // Tyre fenders hung on chains from the rubbing rail.
  const tyre = new THREE.TorusGeometry(0.46, 0.19, full ? 8 : 4, full ? 16 : 8);
  for (let x = -18; x <= 18.1; x += 4) for (const s of [-1, 1]) {
    const dx = x + (rng() - 0.5) * 0.9, y = sheer(dx) - 1.35 - rng() * 0.2, z = s * edge(dx, 0.22);
    put(tyre, M.tyre, dx, y, z, 1, 1, 1, -s * Math.atan2(plan(dx + 0.5) - plan(dx - 0.5), 1));
    rod(M.rail, dx, y + 0.45, z, dx, sheer(dx) - 0.45, s * edge(dx, 0.08), 0.06);
  }
  // Decks: slabs with rounded ends, a shadow line under each.
  const cyl = (n) => new THREE.CylinderGeometry(1, 1, 1, n);
  const slab = (y, x0, x1, half, t, m) => { b(m, (x0 + x1) / 2, y, 0, x1 - x0, t, half * 2); for (const x of [x0, x1]) put(cyl(full ? 32 : 12), m, x, y, 0, half * 0.55, t, half); };
  slab(5.38, -17, 17, 4.3, 0.24, M.white); slab(5.18, -17, 17, 4.12, 0.16, M.belt);
  slab(8.78, -16, 16, 4.15, 0.22, M.white); slab(8.6, -16, 16, 3.95, 0.14, M.belt);
  slab(9.0, -15.6, 15.6, 3.7, 0.2, M.deck);
  // Saloon windows: every pane its own tone (warm tungsten, cool tube light, a few dark or half blinded), brighter at
  // the ceiling, with seat backs and shoulders showing dimly behind the glass. One atlas per tone set.
  const tones = [[255, 228, 184], [255, 214, 156], [252, 238, 212], [212, 238, 234], [196, 228, 236], [255, 234, 194], [136, 112, 82], [46, 54, 58]];
  const PW = 32, PH = 32, atlas = new Uint8Array(tones.length * PW * PH * 4), AW = tones.length * PW;
  tones.forEach((c, n) => {
    for (let j = 0; j < PH; j++) for (let i = 0; i < PW; i++) {
      const u = (i + 0.5) / PW, v = (j + 0.5) / PH;
      let f = 0.34 + 0.66 * v ** 1.4;
      f *= 0.8 + 0.4 * fbm(u * 5 + n * 9, v * 5, 3, 3);
      if (v > 0.84) f = Math.min(1.25, f * 1.25);                                      // ceiling tubes
      const seat = v < 0.3 && Math.abs(((u * 2 + n * 0.3) % 1) - 0.5) < 0.34;
      const hx = 0.28 + 0.4 * ((n * 0.37) % 1), head = n % 3 !== 1 && ((u - hx) ** 2 + (v - 0.47) ** 2 < 0.012 || ((u - hx) / 0.24) ** 2 + ((v - 0.22) / 0.18) ** 2 < 1);
      if (seat) f *= 0.4; if (head) f *= 0.22;
      if (n === 2 && v > 0.62) f *= 0.45;                                              // a blind half down
      atlas.set([c[0] * f, c[1] * f, c[2] * f, 255].map((x) => Math.min(255, x)), (j * AW + n * PW + i) * 4);
    }
  });
  const panes = new THREE.DataTexture(atlas, AW, PH); panes.colorSpace = THREE.SRGBColorSpace; panes.magFilter = panes.minFilter = THREE.LinearFilter; panes.needsUpdate = true;
  const saloon = (name, k) => mat(name, 0x100c08, { emissive: 0xffffff, emissiveMap: panes, emissiveIntensity: k, roughness: 0.12 });
  const lower = saloon('saloon.lower', 0.68), upper = saloon('saloon.upper', 0.55);
  const pane = (m, tone, x, y, z, w, h, ry) => {
    const k = new THREE.PlaneGeometry(1, 1), uv = k.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, (tone + 0.02 + 0.96 * uv.getX(i)) / tones.length);
    put(k, m, x, y, z, w, h, 1, ry);
  };
  const pick = () => { const r = rng(); return r < 0.06 ? 7 : r < 0.13 ? 6 : Math.floor(rng() * 6); };
  const person = (x, y, z, stand) => {   // shoulders and a head, seen above a rail or a sill
    const w = 0.34 + rng() * 0.08, top = y + (stand ? 1.3 : 0.78) + rng() * 0.16;
    put(new THREE.SphereGeometry(1, full ? 10 : 6, full ? 7 : 4), M.people, x, top - 0.12, z, w, 0.34, 0.24);
    b(M.people, x, (y + top - 0.3) / 2, z, w * 1.5, Math.max(0.1, top - 0.3 - y), 0.3);
    put(new THREE.SphereGeometry(0.2, full ? 10 : 6, full ? 8 : 4), M.people, x, top + 0.34, z);
  };
  for (const s of [1, -1]) {
    const ry = s > 0 ? 0 : Math.PI;
    // lower saloon, set back from the deck edge, behind its own posts
    for (let x = -13.6; x < 13.2; x += 1.55) { pane(lower, pick(), x + 0.72, 3.98, s * (2.72 + rng() * 0.05), 1.3, 1.75, ry); b(M.pale, x, 3.95, s * 2.8, 0.14, 2.6, 0.16); }
    b(M.pale, -0.4, 2.85, s * 2.75, 27.4, 0.55, 0.12); b(M.pale, -0.4, 4.98, s * 2.75, 27.4, 0.26, 0.14);
    for (let i = 0; i <= 10; i++) b(M.white, -16 + i * 3.2, 3.9, s * 4.02, 0.2, 2.9, 0.2);   // deck stanchions, outboard
    // upper deck: saloon windows with mullions, open gallery with a solid teak balustrade and handrail
    for (let x = -12.6; x < 12.1;) {   // bays of one, two or three sashes, a few shut behind a teak shutter or a door
      const w = Math.min(12.55 - x, [1.0, 1.7, 2.4][Math.floor(rng() * 3)]), shut = rng() < 0.1;
      if (shut) b(M.wood, x + w / 2, 7.3, s * 2.92, w, 1.9, 0.1);
      else pane(upper, pick(), x + w / 2, 7.3 + 0.1 * rng(), s * 2.9, w - 0.12, 1.5 + 0.2 * rng(), ry);
      b(M.wood, x, 7.25, s * 2.97, 0.1, 2.6, 0.12); x += w;
    }
    b(M.white, -0.3, 8.25, s * 2.95, 25.4, 0.3, 0.14); b(M.wood, -0.3, 6.4, s * 2.95, 25.4, 0.42, 0.12);
    for (let i = 0; i <= 9; i++) b(M.white, -15.3 + i * 3.4, 7.1, s * 3.96, 0.14, 3.2, 0.14);
    b(M.wood, 0, 5.95, s * 4.08, 31, 0.8, 0.1); rod(M.rail, -16.5, 6.62, s * 4.12, 16.5, 6.62, s * 4.12, 0.11);
    for (let x = -16.4; x <= 16.4; x += full ? 0.82 : 2.7) rod(M.rail, x, 6.3, s * 4.12, x, 6.62, s * 4.12, 0.07);
    // roof edge rail
    rod(M.rail, -15.4, 9.75, s * 3.6, 15.4, 9.75, s * 3.6, 0.08);
    for (let x = -15.4; x <= 15.4; x += full ? 1.4 : 4.4) rod(M.rail, x, 9.05, s * 3.6, x, 9.75, s * 3.6, 0.07);
    for (const x of [-12.5, -8.5, 8.5, 12.5]) put(new THREE.TorusGeometry(0.34, 0.11, 6, full ? 16 : 8), M.ring, x, 5.98, s * 4.2);
    // passengers along the rails, head and shoulders
    for (let i = 0; i < 11; i++) person(-14 + rng() * 28, 2.5, s * (3.2 + rng() * 0.5), true);
    for (let i = 0; i < 12; i++) person(-14.5 + rng() * 29, 5.5, s * (3.35 + rng() * 0.45), rng() < 0.45);
  }
  // saloon end walls and stair lobbies
  for (const end of [-1, 1]) {
    const ry = end > 0 ? Math.PI / 2 : -Math.PI / 2;
    for (const [m, x, y, w] of [[lower, 13.75, 3.98, 2.75], [upper, 12.55, 7.35, 2.9]]) for (const z of [-1.4, 1.4]) pane(m, pick(), end * x, y, z, w - 0.35, 1.45, ry);
    b(M.pale, end * 13.6, 3.9, 0, 0.14, 2.7, 0.18); b(M.wood, end * 12.45, 7.25, 0, 0.14, 2.6, 0.18);
  }
  // Wheelhouses: glazed all round, so the helmsman, the console and the sky behind show through the frames.
  for (const end of [-1, 1]) {
    const x = end * 13.2, hw = 1.75, hz = 2.05;
    b(M.white, x, 9.55, 0, hw * 2 + 0.2, 0.9, hz * 2 + 0.2); b(M.wood, x, 10.06, 0, hw * 2 + 0.3, 0.14, hz * 2 + 0.3);
    for (const dz of [-hz, -hz / 3, hz / 3, hz]) for (const dx of [-hw, hw]) b(M.white, x + dx, 10.75, dz, 0.13, 1.35, 0.13);
    for (const dx of [-hw / 3, hw / 3]) for (const dz of [-hz, hz]) b(M.white, x + dx, 10.75, dz, 0.13, 1.35, 0.13);
    for (const dz of [-hz, hz]) pane(M.glass, 0, x, 10.75, dz, hw * 2, 1.3, dz > 0 ? 0 : Math.PI);
    for (const dx of [-hw, hw]) pane(M.glass, 0, x + dx, 10.75, 0, hz * 2, 1.3, dx > 0 ? Math.PI / 2 : -Math.PI / 2);
    b(M.green, x + end * 0.9, 10.25, 0, 0.5, 0.28, 2.2);                              // compass and telegraph glow
    b(lower, x, 11.36, 0, 1.6, 0.06, 1.2);                                            // chart-table lamp on the deckhead
    person(x + end * 0.35, 9.6, 0.5, true);
    b(M.white, x, 11.52, 0, hw * 2 + 0.7, 0.2, hz * 2 + 0.7); put(cyl(full ? 24 : 10), M.pale, x, 11.72, 0, hw, 0.22, hz * 0.8);
    rod(M.rail, x, 11.8, 0, x, 13.6, 0, 0.09); b(M.lamp, x, 13.6, 0, 0.2, 0.2, 0.2);
    // end decks: davit posts, a capstan and coiled lines
    for (const dz of [-1.7, 1.7]) put(cyl(8), M.belt, end * 19.6, sheer(19.6) + 0.35, dz, 0.22, 0.75, 0.22);
    put(cyl(12), M.wood, end * 18.4, sheer(18.4) + 0.3, 0, 0.5, 0.65, 0.5);
    for (const dz of [-2.6, 2.6]) put(new THREE.TorusGeometry(0.4, 0.12, 6, 12), M.wood, end * 17.6, sheer(17.6) + 0.05, dz, 1, 1, 1, 0, 0, Math.PI / 2);
  }
  // Roof: liferaft drums, mushroom vents, ventilator pipes, benches.
  for (const x of [-9.6, -7.9, 6.4, 8.1]) for (const s of [-1, 1]) put(cyl(12), M.white, x, 9.55, s * 2.5, 0.42, 1.4, 0.42, 0, Math.PI / 2);
  for (const x of [-10.4, -4.8, 3.4, 9.8]) { put(cyl(12), M.pale, x, 9.75, 0.9, 0.3, 1.3, 0.3); put(cyl(12), M.pale, x, 10.5, 0.9, 0.55, 0.28, 0.55); }
  b(M.pale, -0.5, 9.45, 0, 6.5, 0.7, 3.0); for (let x = -3.2; x <= 2.3; x += 1.1) pane(upper, pick(), x, 9.45, 1.52, 0.6, 0.34, 0);
  // Name board amidships: the name in 5 x 7 pixel letters on a lit cream board, both sides.
  const F = { E: '11111100001000011110100001000011111', M: '10001110111010110001100011000110001', B: '11110100011000111110100011000111110', R: '11110100011000111110101001001010001', F: '11111100001000011110100001000010000', Y: '10001100010101000100001000010000100' };
  const NAME = 'EMBER FERRY', BW = NAME.length * 6 + 5, BH = 11;
  const board = dataTex(THREE, BW * 8, BH * 8, (u, v) => {
    const i = Math.floor(u * BW) - 3, j = Math.floor((1 - v) * BH) - 2, ch = F[NAME[Math.floor(i / 6)]];
    const ink = i >= 0 && j >= 0 && j < 7 && i % 6 < 5 && ch && ch[j * 5 + (i % 6)] === '1';
    return ink ? [6, 14, 10, 255] : [236, 230, 208, 255];
  });
  const sign = mat('nameboard', 0x808078, { map: board, emissive: 0xffffff, emissiveMap: board, emissiveIntensity: 0.22 });
  for (const s of [1, -1]) {
    b(M.wood, -0.3, 6.0, s * 4.17, 10.4, 1.3, 0.08);
    put(new THREE.PlaneGeometry(10, 1.1), sign, -0.3, 6.0, s * 4.23, 1, 1, 1, s > 0 ? 0 : Math.PI);
  }
  for (const [m, geos] of by) {
    const keys = ['position', 'normal', 'uv'], out = new THREE.BufferGeometry(), idx = []; let off = 0;
    for (const k of geos) { const c = k.attributes.position.count; for (let i = 0; i < k.index.count; i++) idx.push(k.index.getX(i) + off); off += c; }
    for (const k of keys) { const sz = k === 'uv' ? 2 : 3, arr = new Float32Array(off * sz); let o = 0; for (const x of geos) { arr.set(x.attributes[k].array, o); o += x.attributes[k].array.length; } out.setAttribute(k, new THREE.BufferAttribute(arr, sz)); }
    out.setIndex(idx); const mesh = new THREE.Mesh(out, m); mesh.name = m.name; g.add(mesh);
  }
  // White star painted into the funnel side texture at u=0 (+z) and u=0.5 (-z), so nothing floats or z-fights.
  const starMap = dataTex(THREE, 512, 256, (u, v) => {
    const off = ((u + 0.25) % 0.5) - 0.25;   // turns from the nearest side face
    return inStar(off * 2 * Math.PI * 1.6, (v - 0.55) * 4.4) ? [228, 232, 230, 255] : [20, 22, 24, 255];
  });
  const side = mat('funnel', 0xffffff, { map: starMap, emissive: 0xffffff, emissiveMap: starMap, emissiveIntensity: 0.1 }), cap = mat('cap', 0x0c0e10);
  const funnel = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.75, 4.4, 28), [side, cap, cap]); funnel.name = 'ferry.funnel';
  funnel.position.set(-0.6, 11.2, 0); g.add(funnel);
  g.scale.setScalar(FERRY.len / 44);   // drawn at 44 m
  return g;
}

export function createView(THREE, district, tapeMeta) {
  const group = new THREE.Group(); group.name = 'ferries';
  const rng = (() => { let a = (tapeMeta?.seed ?? 1723) + 99; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })();
  const box = new THREE.BoxGeometry(1, 1, 1);
  const std = (color, o) => new THREE.MeshStandardMaterial({ color, ...o });
  const root = new THREE.Group(); group.add(root);       // follows pos/quat
  const boat = new THREE.Group(); root.add(boat);        // bob/pitch/roll
  const model = buildBoat(THREE, rng); boat.add(model);
  // Quiet traffic by the far shore: a smaller sister boat plying along it (double-ended, so she never turns) and a dark lighter with
  // a row of small lamps along her side.
  const far = model.clone(); far.name = 'ferry.sister'; far.scale.multiplyScalar(0.8); group.add(far);
  const [lx] = survey(160, 431, -396), lighter = new THREE.Group(); lighter.name = 'lighter'; lighter.position.set(lx, 0, -396); group.add(lighter);
  const dark = std(0x15191b, { roughness: 0.8 }), lamp = std(0x101010, { name: 'ferry.lamp.lighter', emissive: 0xffc890, emissiveIntensity: 1.6 }), row = Array.from({ length: 11 }, (_, i) => [lamp, -14.5 + 2.6 * i, 3.1, 4.05, i % 3 ? 0.8 : 1.3, 0.55, 0.1]);
  for (const [m, x, y, z, sx, sy, sz] of [[dark, 0, 0.8, 0, 34, 2.8, 8], [dark, 11, 3.6, 0, 7, 3.4, 5], [lamp, 11, 4.4, 2.6, 5, 0.8, 0.1], [lamp, -14, 5.2, 0, 0.5, 0.5, 0.5], ...row]) { const b = new THREE.Mesh(box, m); b.position.set(x, y, z); b.scale.set(sx, sy, sz); lighter.add(b); }
  // Wake: tapered foam trail behind the stern plus two bow waves; opacity/length from a0.
  const foamMap = dataTex(THREE, 512, 96, (u, v) => {
    const edge = 1 - (2 * v - 1) ** 2;
    const churn = fbm(u * 26, v * 7, 5, 4), streak = fbm(u * 7, v * 22, 8, 3);
    return [236, 244, 246, 255 * u ** 0.9 * edge * Math.min(1, Math.max(0, (0.55 * churn + 0.45 * streak - 0.36) * 3.6))];
  });
  const foam = new THREE.MeshBasicMaterial({ name: 'ferry.foam', color: 0x94a3aa, map: foamMap, transparent: true, opacity: 0, depthWrite: false });
  const wakeGeo = new THREE.PlaneGeometry(1, 1, 8, 1), wp = wakeGeo.attributes.position;
  for (let i = 0; i < wp.count; i++) wp.setY(i, wp.getY(i) * (0.25 + 0.75 * (wp.getX(i) + 0.5)));   // full width at stern (+x)
  const wake = new THREE.Mesh(wakeGeo, foam); wake.rotation.x = -Math.PI / 2; root.add(wake);
  // churned water along both sides of the hull, breaking at the bow
  const skirtMat = foam.clone(); skirtMat.name = 'ferry.foam.skirt';
  const skirts = [-1, 1].map((sd) => { const v = new THREE.Mesh(new THREE.PlaneGeometry(FERRY.len * 0.9, 1.3), skirtMat); v.rotation.x = -Math.PI / 2; v.position.set(2, 0.36, sd * (FERRY.beam / 2 + 0.45)); root.add(v); return v; });
  const bowMat = foam.clone();
  const bows = [-1, 1].map((sd) => { const v = new THREE.Mesh(new THREE.PlaneGeometry(20, 1.5), bowMat); v.rotation.x = -Math.PI / 2; v.rotation.z = sd * 0.32; v.position.set(FERRY.len / 2 - 6, 0.4, sd * (FERRY.beam / 2 + 1)); root.add(v); return v; });

  function apply(stateMap, t) {
    const st = stateMap.get(ID);
    if (!st) { root.visible = false; return; }
    root.visible = true;
    root.position.set(...st.pos); root.quaternion.set(...st.quat);
    const [wk, ph] = st.a, fx = sisterX(t);
    far.position.set(fx, Math.sin(ph + 2) * 0.12, SISTER_Z);
    boat.position.y = Math.sin(ph) * 0.28;
    boat.rotation.x = Math.sin(t * 0.9 + 0.6) * 0.008;
    boat.rotation.z = Math.sin(ph + 1.2) * 0.006;
    if (SHADED) { // on foot she rides the water that is drawn, and her wake is part of it (harbour-water-walk.js)
      const [x, , z] = st.pos, c = 1 - 2 * st.quat[1] ** 2, s = 2 * st.quat[1] * st.quat[3], w = (a, b) => seaAt(x + c * a + s * b, z - s * a + c * b, t), a = w(15, 0), b = w(-15, 0), l = w(0, 3.5), r = w(0, -3.5);
      boat.position.y = (a + b + l + r) / 4; boat.rotation.z = (a - b) / 30 + wk * 0.006; boat.rotation.x = -(l - r) / 7 * 0.6 + Math.sin(t * 0.9 + 0.6) * 0.006;
      SHIP.at[0] = x; SHIP.at[1] = z; SHIP.at[2] = c; SHIP.at[3] = -s; SHIP.run[0] = wk;
      far.position.y = seaAt(fx, SISTER_Z, t); far.rotation.x = 0.012 * Math.sin(0.8 * t); lighter.position.y = seaAt(lx, -396, t);
      wake.visible = false; for (const v of [...skirts, ...bows]) v.visible = false; return;
    }
    const wl = 8 + wk * 60;
    wake.scale.set(wl, FERRY.beam * (1.3 + wk * 1.1), 1);
    wake.position.set(-FERRY.len / 2 - wl / 2, 0.4, 0);
    foam.opacity = wk; bowMat.opacity = wk * 0.85; skirtMat.opacity = wk * 0.75;
    for (const v of skirts) v.visible = wk > 0.02;
    for (const b of bows) b.visible = wk > 0.02;
  }
  return { group, apply };
}
