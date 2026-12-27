// Ferry: kind 'ferry', one boat on a closed loop between the harbour's two pier berths, with dwell.
// State is a pure function of t (cubic Bezier legs, smoothstep timing) so tape + view are seekable.
// a: a0 wake intensity 0..1, a1 bob phase (rad), a2 variant, a3 0.
import { BERTHS, FERRY, windowMat, windowUv } from '../district/harbour.js';

const ID = 'ferry.0';
export const DWELL = 6, LEG = 26, PERIOD = 2 * (DWELL + LEG);   // 64 s loop
const T0 = DWELL + LEG * 0.16;  // t=0: just off the west berth, eastbound, crossing the opening frame left to right
const REACH = 120;              // Bezier handle length: wide swing so the hull clears both piers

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

export function createView(THREE, district, tapeMeta) {
  const group = new THREE.Group(); group.name = 'ferries';
  const rng = (() => { let a = (tapeMeta?.seed ?? 1723) + 99; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })();
  const box = new THREE.BoxGeometry(1, 1, 1);
  const std = (color, o) => new THREE.MeshStandardMaterial({ color, ...o });
  const root = new THREE.Group(); group.add(root);       // follows pos/quat
  const boat = new THREE.Group(); root.add(boat);        // bob/pitch/roll
  const part = (mat, x, y, z, sx, sy, sz, ry = 0) => { const m = new THREE.Mesh(box, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.rotation.y = ry; boat.add(m); return m; };
  const s = FERRY.len / 56;                               // legacy hull 56 m scaled to contract length
  const hull = std(0x375043, { roughness: 0.45, metalness: 0.15 });
  part(hull, -3 * s, 1.5, 0, 50 * s, 5, FERRY.beam);
  part(hull, 22 * s, 1.3, 0, 7, 4.2, 7, Math.PI / 4);   // bow wedge
  part(std(0xd8d5c4, { roughness: 0.6 }), -4 * s, 5.6, 0, 38 * s, 3.4, FERRY.beam - 1.6);
  part(std(0xb9b4a4, { roughness: 0.6 }), -5 * s, 8.7, 0, 26 * s, 2.6, FERRY.beam - 3);   // 8.6 put its bottom face exactly on the deck below (z-fight)
  const win = windowMat(THREE, rng, 0x201a10, 0.85, 0.9);
  win.emissive.set(0xf2d492);
  for (const z of [1, -1]) {
    const w1 = new THREE.Mesh(windowUv(new THREE.PlaneGeometry(36 * s, 2.2), 36 * s, 2.2), win); w1.position.set(-4 * s, 5.8, z * (FERRY.beam / 2 - 0.55)); if (z < 0) w1.rotation.y = Math.PI; boat.add(w1);
    const w2 = new THREE.Mesh(windowUv(new THREE.PlaneGeometry(24 * s, 1.8), 24 * s, 1.8), win); w2.position.set(-5 * s, 8.8, z * (FERRY.beam / 2 - 1.25)); if (z < 0) w2.rotation.y = Math.PI; boat.add(w2);
  }
  // White star painted into the funnel side texture at u=0 (+z) and u=0.5 (-z), so nothing floats or z-fights.
  const starMap = dataTex(THREE, 512, 256, (u, v) => {
    const off = ((u + 0.25) % 0.5) - 0.25;   // turns from the nearest side face
    return inStar(off * 2 * Math.PI * 1.75, (v - 0.5) * 5) ? [242, 242, 236, 255] : [20, 24, 26, 255];
  });
  const funnelSide = std(0xffffff, { map: starMap, emissive: 0xffffff, emissiveMap: starMap, emissiveIntensity: 0.5, roughness: 0.5 });
  const funnelCap = std(0x14181a, { roughness: 0.5 });
  const funnel = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.9, 5, 28), [funnelSide, funnelCap, funnelCap]);
  funnel.position.set(-14 * s, 12, 0); boat.add(funnel);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 10.5, 6), std(0x2a2e30, {}));
  mast.position.set(18 * s, 9.25, 0); boat.add(mast);   // foot on the hull top (y 4)
  const light = new THREE.PointLight(0xf2d492, 12, 24, 2); light.position.set(0, 11.5, 0); boat.add(light); // above the decks: at y 9 it sat inside the upper deck and blew out the white hull sides
  // Wake: tapered foam trail behind the stern plus two bow waves; opacity/length from a0.
  const foamMap = dataTex(THREE, 128, 32, (u, v) => {
    const edge = 1 - (2 * v - 1) ** 2;
    return [230, 238, 240, 255 * u ** 0.7 * edge * (0.3 + 0.7 * rng())];
  });
  const foam = new THREE.MeshBasicMaterial({ map: foamMap, transparent: true, opacity: 0, depthWrite: false });
  const wakeGeo = new THREE.PlaneGeometry(1, 1, 8, 1), wp = wakeGeo.attributes.position;
  for (let i = 0; i < wp.count; i++) wp.setY(i, wp.getY(i) * (0.25 + 0.75 * (wp.getX(i) + 0.5)));   // full width at stern (+x)
  const wake = new THREE.Mesh(wakeGeo, foam); wake.rotation.x = -Math.PI / 2; root.add(wake);
  const bowMat = foam.clone();
  const bows = [-1, 1].map((sd) => { const v = new THREE.Mesh(new THREE.PlaneGeometry(16, 0.9), bowMat); v.rotation.x = -Math.PI / 2; v.rotation.z = sd * 0.32; v.position.set(FERRY.len / 2 - 6, 0.4, sd * (FERRY.beam / 2 + 1)); root.add(v); return v; });

  function apply(stateMap, t) {
    const st = stateMap.get(ID);
    if (!st) { root.visible = false; return; }
    root.visible = true;
    root.position.set(...st.pos); root.quaternion.set(...st.quat);
    const [wk, ph] = st.a;
    boat.position.y = Math.sin(ph) * 0.28;
    boat.rotation.x = Math.sin(t * 0.9 + 0.6) * 0.008;
    boat.rotation.z = Math.sin(ph + 1.2) * 0.006;
    const wl = 8 + wk * 60;
    wake.scale.set(wl, FERRY.beam * (0.8 + wk * 0.6), 1);
    wake.position.set(-FERRY.len / 2 - wl / 2, 0.4, 0);
    foam.opacity = wk * 0.95; bowMat.opacity = wk * 0.7;
    for (const b of bows) b.visible = wk > 0.02;
  }
  return { group, apply };
}
