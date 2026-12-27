// skinned-peds.js — skinned ped-rogue.glb clones driven from tape state.
// Used by default in player.js (fallback ?procedural=1) and by export-gltf.mjs --skinned.
// One SkeletonUtils clone + one AnimationMixer per tape ped (41 bones each), clip picked by speed and
// phase-offset by the tape's walk phase so feet do not sync.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';

const SCALE = 0.80; // ped-rogue head bone is 1.24 m but chibi head reaches ~2.1 m -> 0.80 matches ~1.7 m procedural ped
const TAU = Math.PI * 2;
const RIBS = 8;
const VIEW_SEP = 0.92;
const CANOPY_R = 0.55;
const RADIUS = 0.28;
const DOOR_BOX = { x0: 16.6, x1: 20.2, z0: 52, z1: 54.0 }; // Wing Kee porch (matches pedestrians.js)

// Distinct outfit/skin/hair tints. rogue_texture has very dark cloth, so we combine bright color
// multipliers with a soft tinted emissive floor so the crowd stays varied and readable at night.
const COAT_TINTS = [0x3b5b8c, 0x8c5a38, 0x4d7348, 0x7c828a, 0x4a4d5c, 0x9e3a4a, 0x3b6e78, 0x8c6f38, 0x6c4a7a, 0x9a523a];
const LEG_TINTS = [0x363e4d, 0x4e463a, 0x2c3c54, 0x52565c, 0x423a36, 0x3e4842];
const HEAD_TINTS = [0xf5d6bc, 0xd8a888, 0xb88464, 0xffe4cc, 0xc89674, 0xe8c0a0];
const UMBRELLA = [0x15161a, 0x1d2b4a, 0x2a3d2c, 0x4a4d52, 0x15161a, 0x3a2a4a, 0xc41e2a];

const idHash = (id, salt) => {
  let h = 2166136261 ^ salt;
  for (const ch of id) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

const keepOutOfDoorway = (v) => {
  const { x0, x1, z0, z1 } = DOOR_BOX;
  if (v.x <= x0 || v.x >= x1 || v.z <= z0 || v.z >= z1) return;
  const dx = Math.min(v.x - x0, x1 - v.x), dz = z1 - v.z;
  if (dz <= dx) v.z = z1; else v.x = v.x - x0 < x1 - v.x ? x0 : x1;
};

function spread(entries) {
  for (const it of entries) keepOutOfDoorway(it.pos);
  for (let pass = 0; pass < 16; pass++) {
    let moved = false;
    for (let i = 0; i < entries.length; i++) {
      const a = entries[i].pos, au = entries[i].umb;
      for (let j = i + 1; j < entries.length; j++) {
        const b = entries[j].pos, bu = entries[j].umb;
        const sep = au && bu ? CANOPY_R * 2 : au || bu ? Math.max(VIEW_SEP, CANOPY_R + RADIUS + 0.15) : VIEW_SEP;
        let dx = b.x - a.x, dz = b.z - a.z;
        const d = Math.hypot(dx, dz);
        if (d >= sep - 0.005 || Math.abs(a.y - b.y) > 1) continue;
        if (d < 1e-4) { dx = 1; dz = 0; } else { dx /= d; dz /= d; }
        const push = (sep - d) / 2;
        a.x -= dx * push; a.z -= dz * push;
        b.x += dx * push; b.z += dz * push;
        keepOutOfDoorway(a); keepOutOfDoorway(b);
        moved = true;
      }
    }
    if (!moved) break;
  }
}

function makeUmbrellaResources() {
  const canopyGeo = new THREE.ConeGeometry(0.55, 0.28, 8, 1, true);
  const shaftGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.97, 4).translate(0, 0.485, 0);
  const ribGeo = new THREE.BoxGeometry(Math.hypot(0.55, 0.28), 0.012, 0.012)
    .rotateZ(-Math.atan2(0.28, 0.55))
    .translate(0.275, -0.012, 0);
  const shaftMat = new THREE.MeshStandardMaterial({ color: 0x9aa3ad, roughness: 0.4, metalness: 0.6, emissive: 0x2a2f36 });
  const ribMat = new THREE.MeshStandardMaterial({ color: 0x9aa3ad, roughness: 0.6, emissive: 0x20252c });
  const canopyMats = UMBRELLA.map((hex) => ({
    out: new THREE.MeshStandardMaterial({ color: hex, roughness: 0.55, side: THREE.FrontSide, flatShading: true }),
    in: new THREE.MeshStandardMaterial({ color: new THREE.Color(hex).offsetHSL(0, 0, 0.04), roughness: 0.9, emissive: 0x0d1016, flatShading: true, side: THREE.BackSide }),
  }));
  return { canopyGeo, shaftGeo, ribGeo, shaftMat, ribMat, canopyMats };
}

function buildUmbrella(res, variant) {
  const k = ((Math.round(variant) % UMBRELLA.length) + UMBRELLA.length) % UMBRELLA.length;
  const g = new THREE.Group();
  g.name = 'ped_umbrella';
  g.scale.setScalar(1 / SCALE); // keep real-world 0.55 m canopy radius under scaled ped root
  g.position.set(0.36 / SCALE, 1.50 / SCALE, 0.05 / SCALE); // clear of chibi head, matching pedestrians.js side
  const shaft = new THREE.Mesh(res.shaftGeo, res.shaftMat);
  shaft.position.y = -0.22;
  g.add(shaft);
  const canopy = new THREE.Mesh(res.canopyGeo, res.canopyMats[k].out);
  canopy.position.y = 0.72;
  g.add(canopy);
  const canopyIn = new THREE.Mesh(res.canopyGeo, res.canopyMats[k].in);
  canopyIn.position.y = 0.72;
  g.add(canopyIn);
  for (let r = 0; r < RIBS; r++) {
    const rib = new THREE.Mesh(res.ribGeo, res.ribMat);
    rib.position.y = 0.72;
    rib.rotation.y = (r * TAU) / RIBS;
    g.add(rib);
  }
  return g;
}

function makeBlobMesh(count) {
  const S = 64, data = new Uint8Array(S * S * 4), ss = (e) => e * e * (3 - 2 * e);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = (x + 0.5) / S - 0.5, v = (y + 0.5) / S - 0.5, r = Math.hypot(u, v) * 2;
    const a = Math.round(ss(Math.max(0, 1 - r)) * 255), i = (y * S + x) * 4;
    data[i] = data[i + 1] = data[i + 2] = a; data[i + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, S, S, THREE.RGBAFormat);
  tex.needsUpdate = true;
  const mat = new THREE.MeshBasicMaterial({ color: 0x05070a, transparent: true, opacity: 0.55, depthWrite: false, alphaMap: tex, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const blobs = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mat, Math.max(count, 1));
  blobs.name = 'ped_shadow';
  blobs.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  blobs.frustumCulled = false;
  blobs.renderOrder = -1;
  return blobs;
}

function tintClone(root, id) {
  const isHero = id === 'ped_hero';
  const coatHex = isHero ? COAT_TINTS[5] : COAT_TINTS[Math.floor(idHash(id, 1) * COAT_TINTS.length)];
  const legHex = LEG_TINTS[Math.floor(idHash(id, 2) * LEG_TINTS.length)];
  const headHex = HEAD_TINTS[Math.floor(idHash(id, 3) * HEAD_TINTS.length)];
  const lumShift = (Math.floor(idHash(id, 4) * 5) - 2) * 0.05;
  const byPart = new Map();
  const getMat = (src, key, hex, emI) => {
    if (byPart.has(key)) return byPart.get(key);
    const m = src.clone();
    const c = new THREE.Color(hex).offsetHSL(0, 0, lumShift);
    m.color.copy(c).multiplyScalar(1.25);
    m.emissive.copy(c);
    m.emissiveIntensity = emI;
    byPart.set(key, m);
    return m;
  };
  root.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    const nm = o.name;
    if (nm.includes('Head')) o.material = getMat(o.material, 'head', headHex, 0.03);
    else if (nm.includes('Leg')) o.material = getMat(o.material, 'leg', legHex, 0.07);
    else o.material = getMat(o.material, 'coat', coatHex, 0.12);
  });
}

export async function createSkinnedPeds(reader, url = './assets/ped-rogue.glb') {
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url);
  const ids = reader.ids.filter((id) => reader.tape.meta.actors[id]?.kind === 'ped');
  const group = new THREE.Group();
  group.name = 'skinned_peds';
  const umbRes = makeUmbrellaResources();
  const blobs = makeBlobMesh(ids.length);
  group.add(blobs);
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  const local = new THREE.Matrix4(), off = new THREE.Vector3(), rq = new THREE.Quaternion(), e = new THREE.Euler(), sv = new THREE.Vector3();

  const peds = ids.map((id) => {
    const root = cloneSkinned(gltf.scene);
    root.name = `skinned_${id}`;
    root.scale.setScalar(SCALE);
    tintClone(root, id);
    const mixer = new THREE.AnimationMixer(root);
    group.add(root);
    return {
      id, root, mixer,
      actions: Object.fromEntries(gltf.animations.map((c) => [c.name, mixer.clipAction(c)])),
      clip: null,
      umbrella: null,
      umbVariant: -1,
      drawn: new THREE.Vector3(),
    };
  });

  // seek-safe: state and mixer time are pure functions of tape time t
  function apply(t) {
    const state = reader.at(t);
    const live = [];
    for (const p of peds) {
      const st = state.get(p.id);
      if (st) live.push({ pos: p.drawn.fromArray(st.pos), umb: st.a[2] > 0.5 });
    }
    spread(live);
    for (let i = 0; i < peds.length; i++) {
      const p = peds[i];
      const st = state.get(p.id);
      p.root.visible = !!st;
      if (!st) { blobs.setMatrixAt(i, zero); continue; }
      p.root.position.copy(p.drawn);
      // Probe verified ped-rogue.glb faces +Z (same as tape quat); omitting FLIP keeps walkers facing forward.
      p.root.quaternion.fromArray(st.quat);
      const [phase, speed, hasUmb, variantF] = st.a;
      const name = speed < 0.15 ? 'idle' : speed < 1.6 ? 'walk' : 'run';
      if (p.clip !== name) { if (p.clip) p.actions[p.clip].stop(); p.clip = name; p.actions[name].play(); }
      const act = p.actions[name];
      act.time = (((phase % TAU) + TAU) % TAU) / TAU * act.getClip().duration; // phase wraps at PHASE_WRAP (2π multiple), can be negative
      p.mixer.update(0);
      if (hasUmb > 0.5) {
        const variant = Math.round(variantF ?? 0);
        if (!p.umbrella || p.umbVariant !== variant) {
          if (p.umbrella) p.root.remove(p.umbrella);
          p.umbrella = buildUmbrella(umbRes, variant);
          p.umbVariant = variant;
          p.root.add(p.umbrella);
        }
        p.umbrella.visible = true;
      } else if (p.umbrella) {
        p.umbrella.visible = false;
      }
      const size = 0.34 + 0.12 * Math.min(1, speed);
      const len = size * (1 + 0.45 * Math.min(1, speed));
      const yaw = Math.atan2(2 * (st.quat[3] * st.quat[1] + st.quat[0] * st.quat[2]), 1 - 2 * (st.quat[1] ** 2 + st.quat[0] ** 2));
      local.compose(off.set(p.drawn.x, p.drawn.y + 0.012, p.drawn.z), rq.setFromEuler(e.set(0, yaw, 0)), sv.set(len, 1, size));
      blobs.setMatrixAt(i, local);
    }
    blobs.instanceMatrix.needsUpdate = true;
  }
  return { group, apply, count: peds.length };
}
