// Ferry: kind 'ferry', one boat on a closed loop between the harbour's two pier berths, with dwell.
// State is a pure function of t (cubic Bezier legs, smoothstep timing) so tape + view are seekable.
// a: a0 wake intensity 0..1, a1 bob phase (rad), a2 variant, a3 0.
import { BERTHS, FERRY } from '../district/harbour.js';
import { survey } from '../district/city.js';
import { SHADED } from '../district/walking.js';
import { seaAt, SHIP } from '../district/sea.js';
import { fbm } from '../district/sky.js';

const ID = 'ferry.0';
export const DWELL = 6, LEG = 72, PERIOD = 2 * (DWELL + LEG);   // 156 s loop
const T0 = DWELL + LEG * 0.12;  // t=0: just off the west berth, eastbound, crossing the opening frame left to right
const REACH = 320;              // Bezier handle length: wide swing so the hull clears both piers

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

// → {pos:[x,z], heading:[hx,hz] unit, speed m/s, docked}
export function ferryAt(t) {
  const c = (((t + T0) % PERIOD) + PERIOD) % PERIOD;
  const half = DWELL + LEG, k = c < half ? 0 : 1, lc = c - k * half;
  const berth = k ? B : A;
  if (lc < DWELL) return { pos: berth.pos.slice(), heading: berth.heading.slice(), speed: 0, docked: true };
  const u = (lc - DWELL) / LEG, s = u * u * (3 - 2 * u), ds = 6 * u * (1 - u) / LEG;
  const { p, d } = bez(LEGS[k], s);
  const L = Math.hypot(d[0], d[1]);
  return { pos: p, heading: [d[0] / L, d[1] / L], speed: L * ds, docked: false };
}

let VMAX = 0;
for (let i = 0; i <= 200; i++) VMAX = Math.max(VMAX, ferryAt(DWELL + LEG * (i / 200) - T0).speed);

export function ferryState(t) {
  const f = ferryAt(t);
  const yaw = Math.atan2(-f.heading[1], f.heading[0]);   // rotY mapping local +x (bow) onto heading
  return { id: ID, kind: 'ferry', pos: [f.pos[0], 0, f.pos[1]], quat: [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)], a: [Math.min(1, f.speed / VMAX), (t * 1.25) % (2 * Math.PI), 0, 0] };
}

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

// Double-ended harbour ferry, 41 x 8.4 m: lofted green hull, open lit lower deck, upper saloon, a wheelhouse at each
// end, black funnel with the star. Waterline at y 0, bow local +x. Passengers stand and sit on both decks.
export function buildBoat(THREE, rng) {
  const g = new THREE.Group(); g.name = 'ferry.model';
  const mat = (name, color, o) => new THREE.MeshStandardMaterial({ name: 'ferry.' + name, color, roughness: 0.6, metalness: 0, ...o });
  const M = {
    hull: mat('hull', 0x456c5e, { roughness: 0.42 }), belt: mat('belt', 0x14281f), white: mat('white', 0xdfeae6), pale: mat('pale', 0x9db6b2),
    deck: mat('deck', 0x3b4440, { roughness: 0.35 }), rail: mat('rail', 0x74827f), wood: mat('wood', 0x3f2219), people: mat('people', 0x0d0e11, { roughness: 0.9 }),
    lamp: mat('lamp', 0x202020, { emissive: 0xfff0d0, emissiveIntensity: 5 }), green: mat('green', 0x062014, { emissive: 0x2cb890, emissiveIntensity: 0.05 }),
  };
  const box = new THREE.BoxGeometry(1, 1, 1), by = new Map();
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const put = (geo, m, x, y, z, sx, sy, sz, ry = 0, rz = 0) => {   // batched per material
    const k = geo.clone().applyMatrix4(m4.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set(0, ry, rz)), new THREE.Vector3(sx, sy, sz)));
    if (!by.has(m)) by.set(m, []); by.get(m).push(k);
  };
  const b = (m, ...a) => put(box, m, ...a);
  // Hull loft: stations along x; plan narrows to both ends, sheer rises, sides tumble in to the waterline.
  const H = 22, plan = (x) => 4.5 * Math.sqrt(Math.max(0, 1 - Math.abs(x / (H + 0.4)) ** 3.2)), sheer = (x) => 2.7 + 1.1 * Math.abs(x / H) ** 2.6;
  const NS = 40, hp = [], hi = [], dp = [], di = [];
  for (let i = 0; i <= NS; i++) {
    const x = -H + 2 * H * i / NS, w = plan(x) + 0.12, y = sheer(x), rake = Math.sign(x) * 1.6 * Math.abs(x / H) ** 6;
    for (const [sx, sy, k] of [[1, -1.2, 0.72], [1, 0.4, 0.92], [1, y, 1], [-1, y, 1], [-1, 0.4, 0.92], [-1, -1.2, 0.72]]) hp.push(x + rake * (sy + 1.2) / 4, sy, sx * w * k);
    dp.push(x + rake, y - 0.12, w, x + rake, y - 0.12, -w);
    if (i < NS) {
      for (const k of [0, 1, 3, 4]) { const p = i * 6 + k, n = p + 6; hi.push(p, n, p + 1, p + 1, n, n + 1); }
      const p = i * 2; di.push(p, p + 2, p + 1, p + 1, p + 2, p + 3);
    }
  }
  const loft = (p, ix) => { const k = new THREE.BufferGeometry(); k.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); k.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(p.length / 3 * 2), 2)); k.setIndex(ix); k.computeVertexNormals(); return k; };
  put(loft(hp, hi), M.hull, 0, 0, 0, 1, 1, 1); put(loft(dp, di), M.deck, 0, 0, 0, 1, 1, 1);
  for (let i = 0; i < NS; i++) {   // rubbing strake just under the deck edge
    const x0 = -H + 2 * H * i / NS, x1 = x0 + 2 * H / NS, xm = (x0 + x1) / 2, w = plan(xm) + 0.2;
    for (const s of [-1, 1]) b(M.belt, xm, sheer(xm) - 0.35, s * w, 1.25, 0.28, 0.16, -s * Math.atan2(plan(x1) - plan(x0), x1 - x0));
  }
  // Decks: slab plus rounded ends.
  const slab = (y, x0, x1, half, t, m) => { b(m, (x0 + x1) / 2, y, 0, x1 - x0, t, half * 2); for (const x of [x0, x1]) put(new THREE.CylinderGeometry(half, half, t, 28), m, x, y, 0, 0.42, 1, 1); };
  slab(5.45, -18, 18, 4.35, 0.34, M.white); slab(9.0, -18, 18, 4.35, 0.3, M.white);
  // Lit interiors: a glowing saloon wall on the centreline side of each deck; people and posts stand in front of it.
  const glow = (name, w, bays, set) => {
    const N = bays * 16, px = new Uint8Array(N * 16 * 4);
    for (let i = 0; i < N; i++) for (let j = 0; j < 16; j++) {
      const bay = Math.floor(i / 16), c = set[(bay * 5 + (bay >> 2)) % set.length], f = 0.55 + 0.45 * (j / 15), post = i % 16 < 2 ? 0.25 : 1;
      px.set([c[0] * f * post, c[1] * f * post, c[2] * f * post, 255], (j * N + i) * 4);
    }
    const t = new THREE.DataTexture(px, N, 16); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
    return mat(name, 0x201a14, { emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.3 });
  };
  const lower = glow('saloon.lower', 29, 20, [[255, 236, 196], [250, 226, 176], [206, 240, 232], [196, 238, 236], [255, 240, 210]]);
  const upper = glow('saloon.upper', 25, 17, [[240, 190, 120], [226, 168, 96], [244, 206, 146], [196, 140, 82]]);
  const plane = new THREE.PlaneGeometry(1, 1);
  for (const s of [1, -1]) {
    const ry = s > 0 ? 0 : Math.PI;
    put(plane, lower, -2, 4.15, s * 2.6, 29, 2.2, 1, ry); put(plane, upper, -0.5, 7.7, s * 2.4, 25, 2.1, 1, ry);
    b(M.wood, -0.5, 6.15, s * 3.7, 26, 1.05, 0.1);                                    // upper balustrade
    b(M.white, -1.5, 6.25, s * 3.8, 5.2, 0.8, 0.1);                                   // name board
    b(M.pale, -2, 3.05, s * 3.75, 30, 0.35, 0.12);
    for (let i = 0; i <= 14; i++) b(M.pale, -16.5 + i * 2.1, 4.1, s * 3.75, 0.16, 2.5, 0.16);
    for (let i = 0; i <= 12; i++) b(M.wood, -13 + i * 2.1, 7.4, s * 3.7, 0.14, 3, 0.14);
    b(M.wood, 14.4, 4.1, s * 2.6, 2.6, 2.4, 0.2); b(lower, 16.2, 4.3, s * 2.7, 0.9, 1.1, 0.1);
    for (const x of [-15.3, 14.4]) b(M.pale, x, 7.3, s * 2.6, 3.4, 3.1, 1.6);          // stair lobbies
    for (const end of [-1, 1]) for (let i = 0; i < 6; i++) {                              // bow and stern rails
      const x0 = end * (17.4 + i * 0.75), x1 = x0 + end * 0.75, z0 = s * plan(x0), z1 = s * plan(x1), L = Math.hypot(0.75, z1 - z0);
      for (const y of [0.55, 1.05]) b(M.rail, (x0 + x1) / 2, sheer(x0) + y, (z0 + z1) / 2, L, 0.05, 0.05, -Math.atan2(z1 - z0, x1 - x0));
      b(M.rail, x0, sheer(x0) + 0.5, z0, 0.06, 1.1, 0.06);
    }
    for (let i = 0; i < 34; i++) {                                                       // passengers, both sides of both decks
      const up = i % 2, x = -14.5 + rng() * (up ? 26 : 25), y = up ? 5.62 : 2.72, z = s * (2.9 + rng() * 0.6), h = rng() < 0.4 ? 1.25 : 1.68;
      put(new THREE.CapsuleGeometry(0.2, h - 0.75, 2, 6), M.people, x, y + (h - 0.35) / 2, z, 1, 1, 1);
      put(new THREE.SphereGeometry(0.13, 6, 5), M.people, x, y + h - 0.1, z, 1, 1, 1);
    }
  }
  for (const end of [-1, 1]) {   // wheelhouses, glazed on all sides
    const x = end * 14.6;
    b(M.pale, x, 9.75, 0, 5, 1.2, 5); b(M.white, x - end * 0.6, 11.05, 0, 3.6, 1.5, 4.4);
    b(M.green, x - end * 0.6, 11.25, 0, 3.64, 0.5, 4.44); b(M.pale, x - end * 0.4, 11.95, 0, 4.6, 0.2, 5.2);
    b(M.lamp, x, 12.15, 0, 0.22, 0.22, 0.22);
  }
  for (const x of [-9.5, -4.6, 2.4, 7]) put(new THREE.CylinderGeometry(0.42, 0.42, 1, 12), M.pale, x, x === -9.5 || x === 7 ? 9.6 : 10.4, 1.2, 1, x === -9.5 || x === 7 ? 1.1 : 2.6, 1);
  b(M.pale, -1, 9.35, 0, 16, 0.45, 3.6);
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
  funnel.position.set(-0.6, 11.3, 0); g.add(funnel);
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
  // Quiet traffic by the far shore: a sister boat lying off and a dark lighter with one lamp.
  const [fx] = survey(1060, 433, -384), far = model.clone(); far.name = 'ferry.moored'; far.scale.setScalar(0.6); far.position.set(fx, 0, -384); group.add(far);
  const [lx] = survey(160, 431, -396), lighter = new THREE.Group(); lighter.name = 'lighter'; lighter.position.set(lx, 0, -396); group.add(lighter);
  const dark = std(0x15191b, { roughness: 0.8 }), lamp = std(0x101010, { name: 'ferry.lamp.lighter', emissive: 0xffc890, emissiveIntensity: 2.5 });
  for (const [m, x, y, z, sx, sy, sz] of [[dark, 0, 0.8, 0, 34, 2.8, 8], [dark, 11, 3.6, 0, 7, 3.4, 5], [lamp, 11, 4.4, 2.6, 5, 0.8, 0.1], [lamp, -14, 3.4, 0, 0.5, 0.5, 0.5]]) { const b = new THREE.Mesh(box, m); b.position.set(x, y, z); b.scale.set(sx, sy, sz); lighter.add(b); }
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
    const [wk, ph] = st.a;
    boat.position.y = Math.sin(ph) * 0.28;
    boat.rotation.x = Math.sin(t * 0.9 + 0.6) * 0.008;
    boat.rotation.z = Math.sin(ph + 1.2) * 0.006;
    if (SHADED) { // on foot she rides the water that is drawn, and her wake is part of it (harbour-water-walk.js)
      const [x, , z] = st.pos, c = 1 - 2 * st.quat[1] ** 2, s = 2 * st.quat[1] * st.quat[3], w = (a, b) => seaAt(x + c * a + s * b, z - s * a + c * b, t), a = w(15, 0), b = w(-15, 0), l = w(0, 3.5), r = w(0, -3.5);
      boat.position.y = (a + b + l + r) / 4; boat.rotation.z = (a - b) / 30 + wk * 0.006; boat.rotation.x = -(l - r) / 7 * 0.6 + Math.sin(t * 0.9 + 0.6) * 0.006;
      SHIP.at[0] = x; SHIP.at[1] = z; SHIP.at[2] = c; SHIP.at[3] = -s; SHIP.run[0] = wk;
      far.position.y = seaAt(fx, -384, t); far.rotation.x = 0.012 * Math.sin(0.8 * t); lighter.position.y = seaAt(lx, -396, t);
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
