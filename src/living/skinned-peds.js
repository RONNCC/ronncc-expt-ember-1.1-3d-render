// skinned-peds.js — the crowd: one real figure (actors/people.js, assets/people.glb) per tape pedestrian, posed from tape state.
// Used by player.js by default and so by the film export; ?procedural=1 shows the old capsule figures instead.
// Live: people off screen are not posed or drawn, far ones use about 1.6k triangles. Export: only people the camera can see are baked.
import * as THREE from 'three';
import { loadPeople, createPerson, poseWalk, umbrellaGeometry, UMBRELLA_R } from './actors/people.js';

const HERO_ID = 'ped_hero';
const VIEW_SEP = 0.92, CANOPY_R = UMBRELLA_R, RADIUS = 0.3, PROP_CLEAR = 0.2; // as in actors/pedestrians.js
const PROP_R = [0.18, 0.3, 0.25, 0.3, 0.02, 0.12];
const DOOR_BOX = { x0: 16.6, x1: 20.2, z0: 52, z1: 54.0 }; // Wing Kee porch
const COAT = [0x2b3a55, 0x5a3d2b, 0x3c4a3a, 0x6b6f74, 0x25252b, 0x6b2f3a, 0x23262e]; // per tape variant, as the old figures wore
const LEGS = [0x1c2029, 0x2f2b26, 0x18202b, 0x3a3c42, 0x1f1f21, 0x2c2420, 0x17171c];
// cream, maroon, teal-grey, pale grey, charcoal, teal; the last is the one red umbrella
const UMBRELLA = [0xaba38c, 0x66404a, 0x40474a, 0x868e8a, 0x35353a, 0x2b4a4c, 0xbc1712];
// what each look may wear beside its variant's coat: [coat colours] (null = the variant's own), trousers
const WARDROBE = {
  hoodie: { coat: [0x2b3a55, 0x3c4a3a, 0x24262b, 0x55585c, 0x5b3b2c, 0x2c4a50], legs: [0x1d2940, 0x20242c, 0x2b3346] },
  trench: { coat: [0xa08a68, 0x2b2e38, 0x7d6f5c, 0x4a4f55, 0x8c7f6a], legs: [0x222222] },
  office: { coat: [0xc3cbd4, 0x6f86a6, 0xd5cdb8, 0x8b949c, 0x9fb0c4], legs: [0x1c1f26, 0x2a2b2f, 0x33302c] },
  cardigan: { coat: [0x6b3f48, 0x46595a, 0x8b7a66, 0x3e4660, 0x77707a], legs: [0x2a2a30, 0x4a3d36, 0x353b48] },
  elder: { coat: [0x33403a, 0x2e3444, 0x4d3b30, 0x3b3b3f], legs: [0x2b2c30, 0x3a362f] },
  raincoat: { coat: [0x6f6c3d, 0x35506a, 0x4e5a4a, 0x7a7d80], legs: [0x222222] },
  hero: { coat: [0x25272f, 0x3a3640, 0x4b3f3a, 0x2e3a44], legs: [0x222222] },
  pupil: { coat: [0x222b44], legs: [0x222b44] },
  cook: { coat: [0x32506a, 0x3d5244, 0x2b2d33], legs: [0x24262c, 0x33343a] },
  auntie: { coat: [0x5a2f3c, 0x34445a, 0x5b4b60, 0x3f4a42], legs: [0x232327, 0x2d2a2c] },
};
const OWN = { hoodie: 1, auntie: 1, raincoat: 1 }, RARE = { cook: 1.2, pupil: 0.8, elder: 0.3 }; // looks that may wear the variant's own colour; seldom seen
// multiplied into skin and hair: fair to tanned, a little ruddier or paler; black to dark brown
const SKIN = [0xffffff, 0xf6eee6, 0xfff4f0, 0xeadccf, 0xf2e2d2, 0xdcc8b8, 0xfaf0ea];
const HAIR = [0xffffff, 0xd8d4d2, 0xfff0e4, 0xffffff, 0xc8c4c4];
// dry walkers can be anyone; under an umbrella nobody wears a rain hood or an apron
const DRY = ['hoodie', 'office', 'raincoat', 'cardigan', 'elder', 'raincoat', 'auntie', 'hoodie', 'cook', 'trench', 'raincoat', 'pupil', 'office'];
const UNDER = ['trench', 'office', 'hoodie', 'cardigan', 'elder', 'hero', 'auntie', 'hoodie', 'trench', 'office', 'pupil', 'cardigan', 'hero', 'hoodie'];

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

// Same crowd separation as the old view: a pure function of this frame's state, the tape is untouched.
function spread(entries, props) {
  for (const it of entries) keepOutOfDoorway(it.pos);
  for (let pass = 0; pass < 24; pass++) {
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
      for (const q of props) {
        const r = RADIUS + q.r + PROP_CLEAR;
        let dx = a.x - q.x, dz = a.z - q.z;
        const d = Math.hypot(dx, dz);
        if (d >= r - 0.005 || Math.abs(a.y - q.y) > 1.2) continue;
        if (d < 1e-4) { dx = 1; dz = 0; } else { dx /= d; dz /= d; }
        a.x += dx * (r - d); a.z += dz * (r - d);
        keepOutOfDoorway(a);
        moved = true;
      }
    }
    if (!moved) break;
  }
}

function blobMesh(count) {
  const S = 64, data = new Uint8Array(S * S * 4), ss = (e) => e * e * (3 - 2 * e);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = (x + 0.5) / S - 0.5, v = (y + 0.5) / S - 0.5, r = Math.hypot(u, v) * 2;
    const a = Math.round(ss(Math.max(0, 1 - r)) * 255), i = (y * S + x) * 4;
    data[i] = data[i + 1] = data[i + 2] = a; data[i + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, S, S, THREE.RGBAFormat);
  tex.needsUpdate = true;
  const mat = new THREE.MeshBasicMaterial({ name: 'ped_shadow', color: 0x05070a, transparent: true, opacity: 0.6, depthWrite: false, alphaMap: tex, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const blobs = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mat, Math.max(count, 1));
  blobs.name = 'ped_shadow'; blobs.frustumCulled = false; blobs.renderOrder = -1;
  blobs.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  return blobs;
}

export async function createSkinnedPeds(reader, { url = './assets/people.glb', district = null } = {}) {
  const pack = await loadPeople(url);
  const meta = reader.tape?.meta ?? reader.meta; // a tape, or the live world (sim/live.js)
  const ids = (reader.ids ?? meta.ids).filter((id) => meta.actors[id]?.kind === 'ped');
  const n = Math.max(ids.length, 1);
  const group = new THREE.Group();
  group.name = 'skinned_peds';
  const blobs = blobMesh(n);
  group.add(blobs);
  // umbrellas: cloth and frame, one instance each per person
  const { cloth, frame } = umbrellaGeometry();
  const inst = (geo, name, mat) => {
    const m = new THREE.InstancedMesh(geo, mat, n);
    m.name = name; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); group.add(m); return m;
  };
  // the cloth lets a little lamp light through: a low glow in its own colour keeps the underside from going black in the live view
  const clothMat = new THREE.MeshStandardMaterial({ name: 'ped_umbrella', roughness: 0.5, side: THREE.DoubleSide });
  clothMat.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * (gl_FrontFacing ? 0.02 : 0.16);'); };
  const canopy = inst(cloth, 'ped_umbrella', clothMat);
  const sticks = inst(frame, 'ped_umbrella_frame', new THREE.MeshStandardMaterial({ name: 'ped_umbrella_frame', vertexColors: true, roughness: 0.35, metalness: 0.6, side: THREE.DoubleSide }));

  const first = reader.at(0);
  // where everyone is at a few moments, so that people who meet differ in outfit, coat colour, face and hair
  const when = reader.tape ? [0, 2.5, 5, 7.5, 9.5, 12, 15, 18] : [0];
  const track = when.map((t) => { const at = reader.at(t); return ids.map((id) => { const q = at.get(id)?.pos; return q ? [q[0], q[2]] : null; }); });
  const closeness = (i, j) => { let d = 99; for (const T of track) if (T[i] && T[j]) d = Math.min(d, Math.hypot(T[i][0] - T[j][0], T[i][1] - T[j][1])); return Math.exp(-d / 3.5); };
  const rgb = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255], alike = (a, b) => { const x = rgb(a), y = rgb(b); return Math.max(0, 1 - Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) / 70); };
  const used = {}, chosen = [];
  const choose = (id, i, st, umb) => {
    const k = (((Math.round(st?.a[3] ?? 0)) % 7) + 7) % 7, near = chosen.map((c, j) => [c, closeness(i, j)]);
    let best = null;
    [...new Set(umb ? UNDER : DRY)].forEach((look, n) => {
      const w = WARDROBE[look], L = pack.looks[look], coats = OWN[look] ? [...w.coat, COAT[k]] : w.coat;
      coats.forEach((coat, c) => {
        for (let v = 0; v < 3; v++) {
          const face = Math.floor(idHash(id, 31 + v) * (L.faces ?? 1)), hair = L.hairs ? Math.floor(idHash(id, 41 + v) * L.hairs) : 0;
          let cost = 0.5 * idHash(id, 50 + 37 * n + 5 * c + v) + (used[look] ?? 0) * 0.35 + (RARE[look] ?? 0);
          for (const [o, q] of near) cost += q * ((o.look === look ? (look === 'office' || look === 'cook' || look === 'pupil' ? 5 : 2.5) + (o.face === face ? 1 : 0) + (o.hair === hair ? 1 : 0) : 0) + 1.5 * alike(o.coat, coat));
          if (!best || cost < best.cost) best = { cost, look, coat, face, hair };
        }
      });
    });
    used[best.look] = (used[best.look] ?? 0) + 1;
    const w = WARDROBE[best.look]; best.legs = OWN[best.look] && idHash(id, 23) < 0.4 ? LEGS[k] : w.legs[Math.floor(idHash(id, 24) * w.legs.length)];
    return best;
  };
  const peds = ids.map((id, i) => {
    const hero = id === HERO_ID, st = first.get(id), umb = (st?.a[2] ?? 0) > 0.5;
    const c = hero ? { look: 'hero', coat: COAT[6], legs: 0x222222, hair: 0, face: 0 } : choose(id, i, st, umb);
    chosen.push(c);
    const skin = SKIN[hero ? 0 : Math.floor(idHash(id, 28) * SKIN.length)], hairTint = HAIR[hero ? 0 : Math.floor(idHash(id, 29) * HAIR.length)];
    const p = createPerson(pack, { ...c, skin, hairTint, dry: umb, seed: idHash(id, 25), name: `ped_${id.replace(/^ped_/, '')}` });
    const tall = 0.95 + 0.10 * idHash(id, 26), wide = tall * (0.96 + 0.10 * idHash(id, 30)); // stature and build
    p.group.scale.set(wide, tall, wide);
    p.group.visible = false;
    group.add(p.group);
    return { id, i, p, drawn: new THREE.Vector3(), side: hero || idHash(id, 27) < 0.88 ? 1 : -1, size: hero ? 1.16 : 1.10 + idHash(id, 7) * 0.18, variant: -1 };
  });

  const walk = district?.walkable?.positions;
  const groundAt = (x, z) => { // pavement, road and the raised kerb strips, as in actors/pedestrians.js
    let y = 0;
    for (let i = 0; i < walk.length; i += 12) if (x >= walk[i] && x <= walk[i + 6] && z >= walk[i + 2] && z <= walk[i + 8]) y = Math.max(y, walk[i + 1]);
    if ((x < 58 || x > 70) && Math.abs(z - 25.9) < 0.15 || Math.abs(z - 38.1) < 0.15 || Math.abs(z - 55.9) < 0.15 || Math.abs(z - 66.1) < 0.15) y = Math.max(y, 0.18);
    return y;
  };
  const zero = new THREE.Matrix4().makeScale(0, 0, 0), local = new THREE.Matrix4(), out = new THREE.Matrix4(), vp = new THREE.Matrix4();
  const off = new THREE.Vector3(), rq = new THREE.Quaternion(), e = new THREE.Euler(), sv = new THREE.Vector3(), foot = new THREE.Vector3(), col = new THREE.Color();
  const frustum = new THREE.Frustum(), ball = new THREE.Sphere();

  // seek-safe: a pure function of tape time and the camera (which only decides who is worth drawing)
  function apply(t, camera) {
    const state = reader.at(t), bake = !!globalThis.__exportReady;
    const live = [], props = [];
    for (const [id, st] of state) {
      if ((st.kind === 'prop' || String(id).startsWith('prop:')) && st.pos[1] < 1.5) {
        const isDoorCone = st.a[0] === 0 && st.pos[0] > 18.0 && st.pos[0] < 20.0 && st.pos[2] > 54.0 && st.pos[2] < 56.0;
        props.push({ x: isDoorCone ? 20.9 : st.pos[0], y: st.pos[1], z: st.pos[2], r: PROP_R[Math.round(st.a[0])] ?? 0.2 });
      }
    }
    for (const d of peds) { const st = state.get(d.id); if (st) live.push({ pos: d.drawn.fromArray(st.pos), umb: st.a[2] > 0.5 }); }
    spread(live, props);
    if (camera) { camera.updateMatrixWorld(); frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); }
    blobs.visible = !bake; // the film has real shadows
    for (const d of peds) {
      const { p, i } = d, st = state.get(d.id);
      // margin: long shadows and wet reflections of people just outside the picture
      const seen = !!st && (!camera || frustum.intersectsSphere((ball.center.set(d.drawn.x, d.drawn.y + 0.9, d.drawn.z), ball.radius = bake ? 2.6 : 1.7, ball)));
      p.group.visible = seen;
      if (!seen) { blobs.setMatrixAt(i, zero); canopy.setMatrixAt(i, zero); sticks.setMatrixAt(i, zero); continue; }
      const [phase, speed, umbrella, variantF] = st.a, g = p.group;
      g.position.copy(d.drawn); g.quaternion.fromArray(st.quat); g.updateMatrix();
      const dist = camera ? camera.position.distanceTo(d.drawn) : 5;
      p.lod(bake ? 0 : dist);
      const hold = umbrella > 0.5 ? d.side : 0;
      const rise = walk ? (s, z, x) => {
        const at = (dz) => { foot.set(x, 0, z + dz).applyMatrix4(g.matrix); return groundAt(foot.x, foot.z); };
        return (Math.max(at(-0.05), at(0.13)) - d.drawn.y) / g.scale.y;
      } : null;
      poseWalk(p, { phase, speed, t, hold, rise });
      if (hold) {
        const um = p.umbrella, v = ((Math.round(variantF) % UMBRELLA.length) + UMBRELLA.length) % UMBRELLA.length;
        if (d.variant !== v) { d.variant = v; canopy.setColorAt(i, col.setHex(UMBRELLA[v])); canopy.instanceColor.needsUpdate = true; }
        local.compose(um.pos, um.quat, sv.set(um.scale * d.size, um.scale, um.scale * d.size)); out.multiplyMatrices(g.matrix, local);
        sticks.setMatrixAt(i, out); canopy.setMatrixAt(i, out);
      } else { canopy.setMatrixAt(i, zero); sticks.setMatrixAt(i, zero); }
      const size = 0.42 + 0.12 * Math.min(1, speed), len = size * (1 + 0.5 * Math.min(1, speed));
      const yaw = Math.atan2(2 * (st.quat[3] * st.quat[1] + st.quat[0] * st.quat[2]), 1 - 2 * (st.quat[1] ** 2 + st.quat[0] ** 2));
      blobs.setMatrixAt(i, local.compose(off.set(d.drawn.x, d.drawn.y + 0.012, d.drawn.z), rq.setFromEuler(e.set(0, yaw, 0)), sv.set(size, 1, len)));
    }
    for (const m of [blobs, canopy, sticks]) m.instanceMatrix.needsUpdate = true;
  }
  for (const d of peds) canopy.setColorAt(d.i, col.setHex(UMBRELLA[0]));
  return { group, apply, count: peds.length, peds, pack };
}
