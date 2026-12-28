// Physics props: cones, bins, boxes, crates (dynamic, sleep), hanging shop signs
// (revolute joints, wind drag), paper/leaf sheets (light, wind drag). Kind 'prop':
// a0 type id, a1 asleep 0|1, a2 variant, a3 0. Cars/trams knock props through their
// own kinematic colliders in sim.physics (L4); no proxies needed.
import RAPIER from '@dimforge/rapier3d-compat';
import { textMat, signText } from '../district/crossing.js';
import { SHADED } from '../district/walking.js';
import { paintUnder } from '../walk-merge.js';
import { blobShade } from '../district/contact-walk.js';
import { groundAt } from '../camera/walk.js';

export const TYPES = ['cone', 'bin', 'box', 'crate', 'sign', 'sheet'];
const T = Object.fromEntries(TYPES.map((n, i) => [n, i]));
// half extents [x,y,z], mass kg, friction, restitution, variants
const SPEC = {
  cone: { h: [0.18, 0.35, 0.18], m: 2, f: 0.8, r: 0.1, v: 2 },
  bin: { h: [0.3, 0.5, 0.3], m: 12, f: 0.7, r: 0.05, v: 3 },
  box: { h: [0.25, 0.2, 0.2], m: 1.5, f: 0.6, r: 0.05, v: 3 },
  crate: { h: [0.3, 0.15, 0.2], m: 2.5, f: 0.5, r: 0.1, v: 3 },
  sign: { h: [0.02, 0.25, 0.4], m: 6, f: 0.5, r: 0, v: 3 },
  sheet: { h: [0.12, 0.002, 0.09], m: 0.03, f: 0.5, r: 0, v: 2 },
};
const COUNTS = { cone: 8, bin: 6, box: 8, crate: 6, sign: 4, sheet: 8 }; // 40
const RHO_CD = 0.5 * 1.2 * 1.2; // ½ ρ_air C_d

const wind = (sim) => { const w = sim.byKind?.('weather')[0]?.a; return w ? [w[2], w[3]] : [0, 0]; };

// Spawn layout: shopfront pavement south of the wingkee facade (district anchor; pavement z facade..facade+4).
function layout(sim) {
  const rng = sim.rng('props'), out = [];
  const shopZ = sim.district?.anchors?.['shop.wingkee']?.[2] ?? 52, kerbZ = shopZ + 3.6;
  for (const [type, n] of Object.entries(COUNTS)) for (let i = 0; i < n; i++) {
    const s = SPEC[type], rVar = Math.floor(rng() * s.v), variant = type === 'sign' ? [3, 0, 4, 3][i % 4] : rVar, yaw = rng() * Math.PI * 2;
    let x = -6 + rng() * 40, z;
    if (type === 'cone') z = kerbZ - rng() * 0.6; // pavement kerb line
    else if (type === 'sign') { x = 12 + i * 4; z = shopZ + 0.7; } // hung off the facade
    else if (type === 'sheet') z = shopZ + 0.5 + rng() * 3;
    else z = shopZ + 0.6 + rng() * 1.2; // against shop front
    out.push({ type, variant, x, z, yaw: type === 'sign' ? 0 : yaw });
  }
  return out;
}

export function createSystem() {
  let props = [];
  return {
    name: 'props',
    kinds: ['prop'],
    init(sim) {
      const world = sim.physics;
      // Ground slab under the whole district (district colliders may add curbs/buildings).
      world.createCollider(RAPIER.ColliderDesc.cuboid(200, 1, 200).setTranslation(20, -1, 45).setFriction(0.8));
      props = layout(sim).map((p, i) => {
        const s = SPEC[p.type], [hx, hy, hz] = s.h;
        const y = p.type === 'sign' ? 2.8 : hy + 0.02;
        const q = { x: 0, y: Math.sin(p.yaw / 2), z: 0, w: Math.cos(p.yaw / 2) };
        const desc = RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x, y, p.z).setRotation(q)
          .setLinearDamping(p.type === 'sheet' ? 2 : 0.1).setAngularDamping(p.type === 'sheet' ? 2 : 0.6)
          .setCcdEnabled(p.type === 'sheet');
        const body = world.createRigidBody(desc);
        const shape = p.type === 'cone' ? RAPIER.ColliderDesc.cone(hy, hx)
          : p.type === 'bin' ? RAPIER.ColliderDesc.cylinder(hy, hx) : RAPIER.ColliderDesc.cuboid(hx, hy, hz);
        world.createCollider(shape.setMass(s.m).setFriction(s.f).setRestitution(s.r), body);
        // Square rubber base: stops a toppled cone rolling in circles forever.
        if (p.type === 'cone') world.createCollider(RAPIER.ColliderDesc.cuboid(0.2, 0.02, 0.2).setTranslation(0, -hy + 0.02, 0).setMass(0.8).setFriction(0.9), body);
        if (p.type === 'sign') {
          // Hinge along the bracket arm (z) at the panel's top edge; swings in x.
          const anchor = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(p.x, y + hy + 0.1, p.z));
          world.createImpulseJoint(RAPIER.JointData.revolute({ x: 0, y: 0, z: 0 }, { x: 0, y: hy + 0.1, z: 0 }, { x: 0, y: 0, z: 1 }), anchor, body, true);
        }
        return { id: `prop:${i}`, type: p.type, t: T[p.type], variant: p.variant, phase: i * 1.37, body };
      });
    },
    step(sim) {
      const [wx, wz] = wind(sim);
      for (const p of props) {
        if (p.type !== 'sign' && p.type !== 'sheet') continue;
        const b = p.body; b.resetForces(false);
        // Deterministic turbulence so steady wind still keeps signs/sheets moving.
        const g = 1 + 0.35 * Math.sin(1.7 * sim.t + p.phase);
        const v = b.linvel(), ux = wx * g - v.x, uz = wz * g - v.z;
        if (p.type === 'sign') {
          b.addForce({ x: RHO_CD * 0.4 * ux * Math.abs(ux), y: 0, z: 0 }, true); // panel normal is x
        } else {
          const k = RHO_CD * 0.02, sp = Math.hypot(ux, uz);
          if (sp > 0.5) b.addForce({ x: k * ux * sp, y: 0.3 * k * sp * sp, z: k * uz * sp }, true);
        }
      }
    },
    // Director hook: impulse (m/s of velocity change, scaled by mass) on props matching
    // {types, near:[x,z], radius} (nearest only when radius is omitted). Returns count hit.
    applyImpulse({ types = TYPES, near, radius }, v, spin = 0) {
      let hit = props.filter((p) => types.includes(p.type));
      if (near) {
        const d = (p) => { const t = p.body.translation(); return (t.x - near[0]) ** 2 + (t.z - near[1]) ** 2; };
        hit = radius ? hit.filter((p) => d(p) <= radius * radius) : (hit.length ? [hit.reduce((a, b) => (d(b) < d(a) ? b : a))] : []);
      }
      for (const p of hit) {
        const m = p.body.mass();
        p.body.applyImpulse({ x: v[0] * m, y: v[1] * m, z: v[2] * m }, true);
        if (spin) p.body.applyTorqueImpulse({ x: 0, y: spin * m * Math.sin(p.phase), z: 0 }, true);
      }
      return hit.length;
    },
    snapshot() {
      return props.map((p) => {
        const t = p.body.translation(), r = p.body.rotation();
        return { id: p.id, kind: 'prop', pos: [t.x, t.y, t.z], quat: [r.x, r.y, r.z, r.w], a: [p.t, p.body.isSleeping() ? 1 : 0, p.variant, 0] };
      });
    },
  };
}
export default createSystem;

// ---------- view ----------

const COLORS = {
  cone: [0xff6a13, 0xff4b1f], bin: [0x2f5d3a, 0x55595e, 0x1f3f66], box: [0xa77b4f, 0x8c6239, 0xc19a6b],
  crate: [0x2a7fd4, 0xd43a2a, 0x3aa655], sign: [0xc8102e, 0x1d4e89, 0xe0b000, 0x1e2b24, 0x22384f], sheet: [0x4c483e, 0x5c3614],
};

if (SHADED) Object.assign(COLORS, { cone: [0x9c5c36, 0x8c4e30], crate: [0x2b5474, 0x82332a, 0x37634a], box: [0x8a6440, 0x73532f, 0x9a7a52] }); // on foot: years out in the rain and the sun

// glyphs must be in assets/fonts/wk-sign.woff2
const SIGN_TEXT = [['修錶', '#f5e6b8', '#a3101f'], ['涼茶', '#eef2f4', '#1d4e89'], ['金行', '#3a1206', '#e0b000'], ['鐘錶', '#f2d492', '#1e2b24'], ['錶行', '#f5e6b8', '#22384f']];

function makeMesh(THREE, type, variant, faceZ = false) {
  const [hx, hy, hz] = SPEC[type].h;
  const color = COLORS[type][variant % COLORS[type].length];
  const mat = new THREE.MeshStandardMaterial({ color, roughness: type === 'crate' || type === 'bin' ? 0.5 : 0.8, side: type === 'sheet' ? THREE.DoubleSide : THREE.FrontSide, flatShading: type === 'cone' });
  const std = (c, o) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, ...o });
  const steel = () => std(0x555b60, { metalness: 0.6, roughness: 0.4 });
  const mesh = new THREE.Mesh(undefined, mat);
  const add = (geo, m, x, y, z) => { const c = new THREE.Mesh(geo, m); c.position.set(x, y, z); c.castShadow = true; mesh.add(c); return c; };
  const box = (m, sx, sy, sz, x = 0, y = 0, z = 0) => add(new THREE.BoxGeometry(sx, sy, sz), m, x, y, z);
  const cyl = (m, rt, rb, h, x = 0, y = 0, z = 0, seg = 20) => add(new THREE.CylinderGeometry(rt, rb, h, seg), m, x, y, z);
  if (type === 'cone') {
    mesh.geometry = new THREE.ConeGeometry(hx, hy * 2, 16);
    cyl(std(SHADED ? 0x9c9686 : 0xffffff, { roughness: SHADED ? 0.6 : 0.3 }), hx * 0.55, hx * 0.7, 0.08, 0, 0.02, 0, 16); // reflective band
    box(mat, 0.4, 0.04, 0.4, 0, -hy + 0.02);
  } else if (type === 'bin') { // tapered can with hoops, a domed lid and its knob
    mesh.geometry = new THREE.CylinderGeometry(hx * 0.9, hx * 0.8, hy * 2 - 0.08, 20);
    mesh.geometry.translate(0, -0.04, 0);
    const trim = std(0x1c1f22, { metalness: 0.3 });
    for (const [y, r] of [[-hy + 0.04, hx * 0.84], [-0.12, hx * 0.88], [0.18, hx * 0.91]]) cyl(trim, r, r, 0.03, 0, y);
    cyl(trim, hx, hx, 0.04, 0, hy - 0.08);
    cyl(mat, hx * 0.45, hx * 0.95, 0.05, 0, hy - 0.035);
    cyl(trim, 0.035, 0.035, 0.03, 0, hy - 0.005, 0, 8);
  } else if (type === 'box') { // taped cardboard carton with a shipping label
    mesh.geometry = new THREE.BoxGeometry(hx * 2, hy * 2, hz * 2);
    const tape = std(0x6b4a26, { roughness: 0.35 });
    box(tape, 0.07, 0.004, hz * 2 + 0.004, 0, hy);
    for (const s of [-1, 1]) { box(tape, 0.07, 0.14, 0.004, 0, hy - 0.07, s * hz); box(std(0x4a3420), hx * 2, 0.008, 0.004, 0, hy - 0.004, s * hz); }
    box(std(0xd8d4c8), 0.13, 0.08, 0.004, 0.11, -0.04, hz + 0.001);
  } else if (type === 'crate') { // slatted bottle crate, open top
    mesh.geometry = new THREE.BoxGeometry(hx * 2, 0.03, hz * 2);
    mesh.geometry.translate(0, -hy + 0.015, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(mat, 0.04, hy * 2, 0.04, sx * (hx - 0.02), 0, sz * (hz - 0.02));
    for (const y of [-hy + 0.08, -0.005, hy - 0.025]) {
      for (const s of [-1, 1]) { box(mat, hx * 2, 0.05, 0.02, 0, y, s * (hz - 0.01)); box(mat, 0.02, 0.05, hz * 2, s * (hx - 0.01), y, 0); }
    }
    const glass = std(0x23402c, { roughness: 0.15, metalness: 0.2 }), cap = std(0xc9a24e, { metalness: 0.7 });
    for (let i = 0; i < 4; i++) for (let k = 0; k < 2; k++) {
      const x = (i - 1.5) * 0.13, z = (k - 0.5) * 0.17;
      cyl(glass, 0.045, 0.045, 0.19, x, -hy + 0.125, z, 10); cyl(glass, 0.016, 0.04, 0.07, x, -hy + 0.255, z, 10); cyl(cap, 0.018, 0.018, 0.012, x, -hy + 0.296, z, 8);
    }
  } else if (type === 'sign') { // lettered lightbox on two hangers under a bracket arm fixed to the facade
    const [text, fg, bg] = SIGN_TEXT[variant % SIGN_TEXT.length];
    const [sx, sz] = faceZ ? [hz, hx] : [hx, hz]; // faceZ faces the panel toward +Z (street) while keeping the arm straight
    mesh.geometry = new THREE.BoxGeometry(sx * 2, hy * 2, sz * 2);
    mesh.material = textMat(THREE, `hang.${variant}`, 256, 160, color, true, signText(text, fg, bg, false));
    const metal = steel(), top = hy + 0.1; // the hinge axis: an arm along z through it stays still as the panel swings
    box(metal, 0.035, 0.035, 1.5, 0, top, -0.34);
    box(metal, 0.12, 0.2, 0.02, 0, top, -1.08); // wall plate
    for (const o of [-0.3, 0.3]) box(metal, 0.02, 0.1, 0.02, faceZ ? o : 0, hy + 0.05, faceZ ? 0 : o);
  } else mesh.geometry = new THREE.BoxGeometry(hx * 2, hy * 2, hz * 2);
  mesh.castShadow = true; mesh.name = `prop-${type}`;
  return mesh;
}

// Walking: all props of one kind and colour are instances of one or two merged meshes (246 draws for the crates alone otherwise).
function createStock(THREE, group, walkable) {
  const kinds = new Map(), foot = blobShade(THREE, 64), fm = new THREE.Matrix4(), rot = new THREE.Matrix4(); foot.name = 'prop-shade'; group.add(foot);
  // the dark under a thing that can be pushed over: as wide as it is now, on the ground it lies on
  // (the physics has one flat floor at the height of the road: on the pavement things are lifted onto the stones)
  const tread = (slot, [hx, hy, hz], p, q) => {
    const e = rot.makeRotationFromQuaternion(q).elements, up = Math.abs(e[5]) > 0.9, ext = (i) => Math.abs(e[i]) * hx + Math.abs(e[4 + i]) * hy + Math.abs(e[8 + i]) * hz;
    const a = up ? Math.atan2(e[8], e[10]) : 0, sx = (up ? hx : ext(0)) * 1.15 + 0.2, sz = (up ? hz : ext(2)) * 1.15 + 0.2, c = Math.cos(a), s = Math.sin(a), low = p.y - ext(1), g = (walkable && groundAt(walkable, p.x, p.z)) ?? low, lift = g > low && g - low < 0.16 ? g - low : 0;
    fm.set(c * sx, 0, s * sz, p.x, 0, 1, 0, low + lift + 0.008, -s * sx, 0, c * sz, p.z, 0, 0, 0, 1); foot.setMatrixAt(slot, fm); foot.instanceMatrix.needsUpdate = true; return lift;
  };
  return {
    look(cam) { // a whole kind is left out when none of it is in sight; shadows only for what stands by the lamp that casts them
      const hidden = cam?.userData.hidden, lamp = cam?.userData.lamp; if (!hidden) return;
      for (const k of kinds.values()) {
        const on = k.at.some((p) => !hidden(p.x - 0.8, p.y - 1.2, p.z - 1.3, p.x + 0.8, p.y + 1.2, p.z + 0.8)), cast = !lamp || k.at.some((p) => (p.x - lamp.x) ** 2 + (p.z - lamp.z) ** 2 < 150);
        for (const i of k.parts) { i.visible = on; i.castShadow = cast; }
      }
    },
    add(key, m, count) { // m: a finished prop; from now on only its position, quaternion and visible matter
      if (!kinds.has(key)) {
        const g = new THREE.Group(); g.add(m); paintUnder(THREE, g); paintUnder(THREE, g); g.updateMatrixWorld(true); // twice: a body is free to join once its trim is gone
        const parts = []; g.traverse((o) => { if (o.isMesh && o.geometry.attributes.position) parts.push(o); });
        kinds.set(key, { n: 0, at: [], parts: parts.map((o) => { const i = new THREE.InstancedMesh(o.geometry.clone().applyMatrix4(o.matrixWorld), o.material, count); i.name = `prop-${key}`; i.count = 0; i.castShadow = true; i.frustumCulled = false; group.add(i); return i; }) });
      }
      const k = kinds.get(key), slot = k.n++, was = new Float32Array(7).fill(NaN), mat = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1);
      k.at.push(m.position); const type = key.split('.')[0], under = type === 'sign' || type === 'sheet' || foot.count >= 64 ? -1 : foot.count++;
      for (const i of k.parts) i.count = k.n;
      return () => {
        const p = m.position, q = m.quaternion;
        if (was[0] === Math.fround(p.x) && was[1] === Math.fround(p.y) && was[2] === Math.fround(p.z) && was[3] === Math.fround(q.x) && was[4] === Math.fround(q.y) && was[5] === Math.fround(q.z) && was[6] === Math.fround(q.w)) return;
        was.set([p.x, p.y, p.z, q.x, q.y, q.z, q.w]); mat.compose(p, q, one); if (under >= 0) mat.elements[13] += tread(under, SPEC[type].h, p, q);
        for (const i of k.parts) { i.setMatrixAt(slot, mat); i.instanceMatrix.needsUpdate = true; }
      };
    },
  };
}

export function createView(THREE, district = null) {
  const group = new THREE.Group(); group.name = 'props';
  const meshes = new Map(), stock = SHADED ? createStock(THREE, group, district?.walkable) : null, put = new Map();
  return {
    group, meshes,
    apply(stateMap, t = 0, cam = null) {
      stock?.look(cam);
      for (const [id, e] of stateMap) {
        if (e.kind !== 'prop' && !String(id).startsWith('prop:')) continue;
        let m = meshes.get(id);
        if (!m) {
          const type = TYPES[e.a[0]];
          // Keep baked tapes aligned with the watch shop: distinct watch-shop signs across Wing Kee's four facade slots.
          const slot = Math.max(0, Math.min(3, Math.round((e.pos[0] - 12) / 4)));
          const isWK = e.pos[0] >= 10.9 && e.pos[0] <= 25.9 && e.pos[2] >= 50 && e.pos[2] <= 55;
          const v = type === 'sign' && isWK ? [3, 0, 4, 3][slot] : e.a[2];
          // Face left 鐘錶 and red 修錶 signs +Z toward shopfront_dolly; hide slot 2 sliver behind the doorway edge.
          m = makeMesh(THREE, type, v, type === 'sign' && isWK && (slot === 0 || slot === 1));
          m.userData.wkSignSlot = type === 'sign' && isWK ? slot : -1;
          if (m.userData.wkSignSlot === 2) m.visible = false;
          meshes.set(id, m);
          if (!stock) group.add(m); else if (m.visible) put.set(id, stock.add(`${type}.${m.userData.wkSignSlot === 0 || m.userData.wkSignSlot === 1 ? 'z' : ''}${v}`, m, 64));
        }
        // Keep the baked doorway cone slightly east of Wing Kee's porch throat so doorway walkers clear it.
        const isDoorCone = e.a[0] === 0 && e.pos[0] > 18.0 && e.pos[0] < 20.0 && e.pos[2] > 54.0 && e.pos[2] < 56.0;
        m.position.set(isDoorCone ? 20.9 : e.pos[0], e.pos[1], e.pos[2]);
        // Hang +Z-facing Wing Kee signs upright instead of tilting them with the baked wind roll.
        if (m.userData.wkSignSlot === 0 || m.userData.wkSignSlot === 1) m.quaternion.set(0, 0, 0, 1);
        else m.quaternion.set(e.quat[0], e.quat[1], e.quat[2], e.quat[3]);
        put.get(id)?.();
      }
    },
  };
}
