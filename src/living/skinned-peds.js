// skinned-peds.js — the crowd: one real figure (actors/people.js, assets/people.glb) per tape pedestrian, posed from tape state.
// Used by player.js by default and so by the film export; ?procedural=1 shows the old capsule figures instead.
// Live: people off screen are not posed or drawn, far ones use about 1.6k triangles. Export: only people the camera can see are baked.
import * as THREE from 'three';
import { loadPeople, createPerson, poseWalk, umbrellaGeometry, UMBRELLA_R } from './actors/people.js';

import { WALKING, SHADED } from './district/walking.js';
import { Swing, airAt, canopyShader, WIND } from './actors/cloth-wind.js';
import { groundAt as indexedGround } from './camera/walk.js';
import { Footing } from './actors/footing.js';
import { LIVE } from './quality.js';
import { periodClothes } from './district/clothes-walk.js';

const HERO_ID = 'ped_hero';
const VIEW_SEP = 0.92, CANOPY_R = UMBRELLA_R, RADIUS = 0.3, PROP_CLEAR = 0.2; // as in actors/pedestrians.js
const PROP_R = [0.18, 0.3, 0.25, 0.3, 0.02, 0.12];
const DOOR_BOX = { x0: 16.6, x1: 20.2, z0: 52, z1: 54.0 }; // Wing Kee porch
const COAT = [0x2b3a55, 0x5a3d2b, 0x3c4a3a, 0x6b6f74, 0x25252b, 0x6b2f3a, 0x23262e]; // per tape variant, as the old figures wore
const LEGS = [0x1c2029, 0x2f2b26, 0x18202b, 0x3a3c42, 0x1f1f21, 0x2c2420, 0x17171c];
// cream, maroon, teal-grey, pale grey, charcoal, slate teal (wet cloth, hardly coloured); the last is the one red umbrella
const UMBRELLA = [0xaba38c, 0x604b50, 0x40474a, 0x868e8a, 0x35353a, 0x314244, 0xc2381e];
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
const SKIN = [0xffffff, 0xf6eee6, 0xfff4f0, 0xf0e4da, 0xf4e8dc, 0xe8d8ca, 0xfaf0ea];
const HAIR = [0xffffff, 0xd8d4d2, 0xfff0e4, 0xffffff, 0xc8c4c4];
// dry walkers can be anyone; under an umbrella nobody wears a rain hood or an apron
const DRY = ['hoodie', 'office', 'raincoat', 'cardigan', 'elder', 'raincoat', 'auntie', 'hoodie', 'cook', 'trench', 'raincoat', 'pupil', 'office'];
const UNDER = ['trench', 'office', 'hoodie', 'cardigan', 'elder', 'hero', 'auntie', 'hoodie', 'trench', 'office', 'pupil', 'cardigan', 'hero', 'hoodie'];

// On foot, close up: a street of the 1960s. Coats, padded jackets, shirts and waistcoats; one windcheater; whoever has no umbrella wears something for the rain.
const DRY_WALK = ['raincoat', 'trench', 'elder', 'raincoat', 'office', 'auntie', 'raincoat', 'trench', 'cook', 'elder', 'raincoat', 'hero', 'hoodie'];
const UNDER_WALK = ['trench', 'office', 'cardigan', 'elder', 'office', 'auntie', 'hero', 'cardigan', 'office', 'trench', 'auntie', 'pupil', 'office', 'elder', 'cardigan', 'hoodie'];
const WEAR_WALK = {
  hoodie: { coat: [0x4a4a3c, 0x3a4048, 0x55483a], legs: [0x2a2b2f, 0x33302c] },
  trench: { coat: [0xa08a68, 0x7d6f5c, 0x4a4f55, 0x8c7f6a, 0x5a6058, 0x6e4a3c], legs: [0x222222] },
  office: { coat: [0xc9ccc8, 0x8fa0b0, 0xd5cdb8, 0xb9b6a6, 0x9aa79e], legs: [0x1c1f26, 0x2a2b2f, 0x33302c, 0x45423a] },
  cardigan: { coat: [0x6b3f48, 0x46595a, 0x8b7a66, 0x3e4660, 0x5c6b4e, 0x9a8a70], legs: [0x2a2a30, 0x4a3d36, 0x353b48] },
  raincoat: { coat: [0x6f6c4d, 0x5b5040, 0x4e5a4a, 0x7a7566, 0x3c464c], legs: [0x222222] },
  auntie: { coat: [0x5a2f3c, 0x34445a, 0x5b4b60, 0x3f5d58, 0x6a5c44], legs: [0x232327, 0x2d2a2c] },
  child: { coat: [0x7a3b38, 0x3f5a52, 0xa08350, 0x4a5a78], legs: [0x2a3040, 0x4a3d36] },
};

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

let XS = new Float64Array(64), YS = new Float64Array(64), ZS = new Float64Array(64);
// Same crowd separation as the old view: a pure function of this frame's state, the tape is untouched.
function spread(entries, props) {
  for (const it of entries) keepOutOfDoorway(it.pos);
  const n = entries.length; if (n > XS.length) { XS = new Float64Array(n * 2); YS = new Float64Array(n * 2); ZS = new Float64Array(n * 2); }
  const X = XS, Y = YS, Z = ZS; for (let i = 0; i < n; i++) { const p = entries[i].pos; X[i] = p.x; Y[i] = p.y; Z[i] = p.z; } // worked on side by side: far quicker to go through
  const door = (i) => { const p = entries[i].pos; p.x = X[i]; p.z = Z[i]; keepOutOfDoorway(p); X[i] = p.x; Z[i] = p.z; };
  const one = VIEW_SEP, mixed = Math.max(VIEW_SEP, CANOPY_R + RADIUS + 0.15), both = CANOPY_R * 2 + (WALKING ? 0.07 : 0) /* on foot they swing */, most = Math.max(one, mixed, both);
  for (let pass = 0; pass < 24; pass++) {
    let moved = false;
    for (let i = 0; i < n; i++) {
      const A = entries[i], au = A.umb;
      for (let j = i + 1; j < n; j++) {
        let dx = X[j] - X[i], dz = Z[j] - Z[i];
        if (dx >= most || dx <= -most || dz >= most || dz <= -most) continue; // most pairs are far apart
        const B = entries[j], bu = B.umb;
        if (A.party && A.party === B.party) continue; // out together: they keep their own distance
        const sep = au && bu ? both : au || bu ? mixed : one;
        if (dx >= sep || dx <= -sep || dz >= sep || dz <= -sep) continue;
        const d = Math.hypot(dx, dz);
        if (d >= sep - 0.005 || Math.abs(Y[i] - Y[j]) > 1) continue;
        if (d < 1e-4) { dx = 1; dz = 0; } else { dx /= d; dz /= d; }
        const push = (sep - d) / 2;
        X[i] -= dx * push; Z[i] -= dz * push;
        X[j] += dx * push; Z[j] += dz * push;
        door(i); door(j);
        moved = true;
      }
      for (let k = 0; k < props.length; k++) {
        const q = props[k], r = RADIUS + q.r + PROP_CLEAR;
        let dx = X[i] - q.x, dz = Z[i] - q.z;
        if (dx >= r || dx <= -r || dz >= r || dz <= -r) continue;
        const d = Math.hypot(dx, dz);
        if (d >= r - 0.005 || Math.abs(Y[i] - q.y) > 1.2) continue;
        if (d < 1e-4) { dx = 1; dz = 0; } else { dx /= d; dz /= d; }
        X[i] += dx * (r - d); Z[i] += dz * (r - d);
        door(i);
        moved = true;
      }
    }
    if (!moved) break;
  }
  for (let i = 0; i < n; i++) { const p = entries[i].pos; p.x = X[i]; p.z = Z[i]; }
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
  const stickMat = new THREE.MeshStandardMaterial({ name: 'ped_umbrella_frame', vertexColors: true, roughness: 0.35, metalness: 0.6, side: THREE.DoubleSide }), lag = WALKING ? new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2).setUsage(THREE.DynamicDrawUsage) : null;
  if (WALKING) { // cloth in the wind: actors/cloth-wind.js
    clothMat.onBeforeCompile = (s) => canopyShader(s, { r: UMBRELLA_R, lag: true }); stickMat.onBeforeCompile = (s) => canopyShader(s, { r: UMBRELLA_R, lag: true, cloth: false });
    clothMat.customProgramCacheKey = () => 'umbrella.cloth'; stickMat.customProgramCacheKey = () => 'umbrella.frame'; cloth.setAttribute('aLag', lag); frame.setAttribute('aLag', lag);
  }
  const canopy = inst(cloth, 'ped_umbrella', clothMat);
  const sticks = inst(frame, 'ped_umbrella_frame', stickMat);
  let far = null; // on foot: umbrellas some way off have the same outline in few facets
  if (SHADED) { // a file can be looked at from close by anywhere
    const g = umbrellaGeometry({ simple: true }), none = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2); g.cloth.setAttribute('aLag', none); g.frame.setAttribute('aLag', none);
    far = { cloth: inst(g.cloth, 'ped_umbrella_far', clothMat), sticks: inst(g.frame, 'ped_umbrella_frame_far', stickMat), n: 0, col: UMBRELLA.map((c) => new THREE.Color(c)) };
    far.sticks.userData.noShadow = true; for (let i = 0; i < n; i++) far.cloth.setColorAt(i, far.col[0]); far.cloth.instanceColor.setUsage(THREE.DynamicDrawUsage);
  }

  if (WALKING) sticks.userData.noShadow = true; // ribs and shaft are finer than a point of the shadow map

  const first = reader.at(0), people = new Map((WALKING && reader._peds || []).map((q) => [q.id, q])); // of the live world: who is out with whom, in what
  if (WALKING) periodClothes(pack);
  const dryLooks = WALKING ? DRY_WALK : DRY, underLooks = WALKING ? UNDER_WALK : UNDER, mine = (id, k) => people.get(id)?.[k];
  const wardrobe = (look) => (WALKING && WEAR_WALK[look]) || WARDROBE[look], own = (look) => !WALKING && OWN[look]; // own: may wear the variant's colour
  // where everyone is at a few moments, so that people who meet differ in outfit, coat colour, face and hair
  const when = reader.tape ? [0, 2.5, 5, 7.5, 9.5, 12, 15, 18] : [0];
  const track = when.map((t) => { const at = reader.at(t); return ids.map((id) => { const q = at.get(id)?.pos; return q ? [q[0], q[2]] : null; }); });
  const closeness = (i, j) => { let d = 99; for (const T of track) if (T[i] && T[j]) d = Math.min(d, Math.hypot(T[i][0] - T[j][0], T[i][1] - T[j][1])); return Math.exp(-d / 3.5); };
  const rgb = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255], alike = (a, b) => { const x = rgb(a), y = rgb(b); return Math.max(0, 1 - Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) / 70); };
  const used = {}, chosen = [];
  const choose = (id, i, st, umb) => {
    const k = (((Math.round(st?.a[3] ?? 0)) % 7) + 7) % 7, near = chosen.map((c, j) => [c, closeness(i, j)]);
    let best = null;
    (mine(id, 'wear') ? [mine(id, 'wear')] : [...new Set(umb ? underLooks : dryLooks)]).forEach((look, n) => {
      const w = wardrobe(look), L = pack.looks[look], coats = own(look) ? [...w.coat, COAT[k]] : w.coat;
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
    const w = wardrobe(best.look); best.legs = own(best.look) && idHash(id, 23) < 0.4 ? LEGS[k] : w.legs[Math.floor(idHash(id, 24) * w.legs.length)];
    return best;
  };
  const peds = ids.map((id, i) => {
    const hero = id === HERO_ID, st = first.get(id), umb = (st?.a[2] ?? 0) > 0.5;
    const c = hero ? { look: 'hero', coat: COAT[6], legs: 0x222222, hair: 0, face: 0 } : choose(id, i, st, umb);
    chosen.push(c);
    const skin = SKIN[hero ? 0 : Math.floor(idHash(id, 28) * SKIN.length)], hairTint = HAIR[hero ? 0 : Math.floor(idHash(id, 29) * HAIR.length)];
    const p = createPerson(pack, { ...c, skin, hairTint, dry: umb, seed: idHash(id, 25), name: `ped_${id.replace(/^ped_/, '')}` });
    const tall = 0.95 + 0.10 * idHash(id, 26), wide = tall * (0.96 + 0.10 * idHash(id, 30)); // stature and build
    p.group.scale.set(wide, tall, wide); p.wet(umb ? 0.25 : 1);
    p.group.visible = false;
    group.add(p.group);
    if (WALKING) { const g = p.group, up = g.updateMatrixWorld; g.updateMatrixWorld = function (f) { if (this.visible) up.call(this, f); }; }
    return { id, i, p, drawn: new THREE.Vector3(), side: mine(id, 'hand') ?? (hero || idHash(id, 27) < 0.88 ? 1 : -1), size: mine(id, 'canopy') ?? (hero ? 1.20 : 1.10 + idHash(id, 7) * 0.18), party: mine(id, 'party'), variant: -1 };
  });

  const walk = district?.walkable?.positions;
  const groundAt = (x, z) => { // pavement, road and the raised kerb strips, as in actors/pedestrians.js
    let y = 0;
    if (WALKING) y = Math.max(0, indexedGround(district.walkable, x, z) ?? 0); // the same ground, looked up by its square metre
    else for (let i = 0; i < walk.length; i += 12) if (x >= walk[i] && x <= walk[i + 6] && z >= walk[i + 2] && z <= walk[i + 8]) y = Math.max(y, walk[i + 1]);
    if ((x < 58 || x > 70) && Math.abs(z - 25.9) < 0.15 || Math.abs(z - 38.1) < 0.15 || Math.abs(z - 55.9) < 0.15 || Math.abs(z - 66.1) < 0.15) y = Math.max(y, 0.18);
    return y;
  };
  // Walking: umbrellas and contact shadows of the people in view only, packed at the front. A person keeps the place while in
  // view, so the beads of rain on the cloth (rain-splash.js counts them by place) stay put.
  let turn = 0;
  const slots = WALKING ? new Int16Array(n).fill(-1) : null, taken = [];
  const slotOf = (i) => { if (!slots) return i; if (slots[i] < 0) { let s = 0; while (taken[s]) s++; taken[s] = true; slots[i] = s; peds[i].variant = -1; } return slots[i]; };
  const zero = new THREE.Matrix4().makeScale(0, 0, 0), local = new THREE.Matrix4(), out = new THREE.Matrix4(), vp = new THREE.Matrix4();
  const off = new THREE.Vector3(), rq = new THREE.Quaternion(), e = new THREE.Euler(), sv = new THREE.Vector3(), foot = new THREE.Vector3(), col = new THREE.Color();
  const tilt = new THREE.Quaternion(), unturn = new THREE.Quaternion(), axis = new THREE.Vector3(), eye = { x: 0, y: 0, z: 0, r: 0.5 }; let lastT = 0; // walking only
  const frustum = new THREE.Frustum(), ball = new THREE.Sphere();

  // seek-safe: a pure function of tape time and the camera (which only decides who is worth drawing)
  function apply(t, camera) {
    const state = reader.at(t), bake = !!globalThis.__exportReady;
    const live = [], props = []; turn++; const dt = WALKING && t > lastT && t - lastT < 0.4 ? t - lastT : 0; lastT = t;
    if (WALKING && camera) { const c = camera.position; eye.x = c.x; eye.y = c.y - 1.5; eye.z = c.z; props.push(eye); } // nobody walks into the visitor's face
    for (const [id, st] of state) {
      if ((st.kind === 'prop' || String(id).startsWith('prop:')) && st.pos[1] < 1.5) {
        const isDoorCone = st.a[0] === 0 && st.pos[0] > 18.0 && st.pos[0] < 20.0 && st.pos[2] > 54.0 && st.pos[2] < 56.0;
        props.push({ x: isDoorCone ? 20.9 : st.pos[0], y: st.pos[1], z: st.pos[2], r: PROP_R[Math.round(st.a[0])] ?? 0.2 });
      }
    }
    for (const d of peds) { const st = state.get(d.id); if (st) live.push({ pos: d.drawn.fromArray(st.pos), umb: st.a[2] > 0.5, party: d.party }); }
    spread(live, props);
    if (camera) { camera.updateMatrixWorld(); frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); }
    const behind = camera?.userData.hidden, lamp = camera?.userData.lamp; // walking only: hidden behind houses; the lamp that casts shadows
    if (far) far.n = 0;
    blobs.visible = !bake; // the film has real shadows
    for (const d of peds) {
      const { p, i } = d, st = state.get(d.id);
      // margin: long shadows and wet reflections of people just outside the picture
      const seen = !!st && !(behind && behind(d.drawn.x - 1.5, d.drawn.y - 0.5, d.drawn.z - 1.5, d.drawn.x + 1.5, d.drawn.y + 2.6, d.drawn.z + 1.5)) && (!camera || frustum.intersectsSphere((ball.center.set(d.drawn.x, d.drawn.y + 0.9, d.drawn.z), ball.radius = bake ? 2.6 : 1.7, ball)));
      p.group.visible = seen;
      if (!seen) {
        d.posed = false; d.foot?.forget();
        const s = slots ? slots[i] : i; if (s < 0) continue;
        blobs.setMatrixAt(s, zero); canopy.setMatrixAt(s, zero); sticks.setMatrixAt(s, zero); if (slots) { slots[i] = -1; taken[s] = false; } continue;
      }
      const slot = slotOf(i);
      if (lamp) p.mesh.castShadow = (d.drawn.x - lamp.x) ** 2 + (d.drawn.z - lamp.z) ** 2 < 170; // m2: outside its cone
      let [phase, speed, umbrella, variantF] = st.a, quat = st.quat; const g = p.group;
      let f = null;
      if (WALKING) { // a body with weight, on feet that hold (actors/footing.js); phase and pace are those of what is drawn
        d.foot ??= new Footing(g.scale.x, p.cadence, 0, g.scale.y); d.foot.off = p.gait?.off ?? 0;
        f = d.foot.follow(t, d.drawn.x, d.drawn.y, d.drawn.z, Math.atan2(2 * (quat[3] * quat[1] + quat[0] * quat[2]), 1 - 2 * (quat[1] ** 2 + quat[0] ** 2)), phase, speed);
        d.drawn.set(f.x, f.y, f.z); phase = f.phase; speed = Math.max(0, f.v); quat = d.turn ??= [0, 0, 0, 1]; quat[1] = Math.sin(f.yaw / 2); quat[3] = Math.cos(f.yaw / 2);
      }
      g.position.copy(d.drawn); g.quaternion.fromArray(quat); g.updateMatrix();
      const dist = camera ? camera.position.distanceTo(d.drawn) : 5;
      p.lod(bake ? 0 : dist / LIVE.near);
      const hold = umbrella > 0.5 ? d.side : 0;
      const rise = walk ? (s, z, x) => {
        const at = (dz) => { foot.set(x, 0, z + dz).applyMatrix4(g.matrix); return groundAt(foot.x, foot.z); };
        return (Math.max(at(-0.05), at(0.13)) - d.drawn.y) / g.scale.y;
      } : null;
      if (rise && !WALKING) rise.under = () => { // the ground averaged over a stride: where the body rides (a pure function of place, as the film needs)
        let y = 0; for (let j = 0; j < 24; j++) for (let k = -2; k < 3; k++) { foot.set(0.09 * k, 0, -0.30 + 0.85 * (j + 0.5) / 24).applyMatrix4(g.matrix); y += groundAt(foot.x, foot.z); }
        return (y / 120 - d.drawn.y) / g.scale.y;
      };
      if (slots && dist > 25 && d.posed && (turn + i) % 2) { /* walking: far people move their limbs in every other frame */ } else { let gust = 0; if (dt && dist < 14) { const w = WIND.uBw.value, a = airAt(d.drawn.x, d.drawn.z) / (Math.hypot(w.x, w.y) || 1); gust = a * (2 * (quat[0] * quat[2] + quat[3] * quat[1]) * w.x + (1 - 2 * (quat[0] ** 2 + quat[1] ** 2)) * w.y); }
        poseWalk(p, { phase, speed, t, hold, rise, dt: dist < 14 ? dt : 0, gust, plant: dist < 14 ? f : (f?.feet.forEach((q) => { q.set = false; }), null) }); d.posed = true; }
      if (hold) {
        const um = p.umbrella, v = ((Math.round(variantF) % UMBRELLA.length) + UMBRELLA.length) % UMBRELLA.length;
        if (d.variant !== v) { d.variant = v; canopy.setColorAt(slot, col.setHex(UMBRELLA[v])); canopy.instanceColor.needsUpdate = true; }
        if (lag) { // the nearest swing about the hand; the rest only move in the shader
          const sw = d.swing ??= new Swing(), s1 = Math.min(1, speed);
          if (dist < 14) { sw.step(t, d.drawn.x, d.drawn.z, phase * p.cadence, s1); tilt.setFromAxisAngle(axis.set(sw.z, 0, -sw.x).normalize(), Math.hypot(sw.x, sw.z)); if (axis.lengthSq() > 0.5) um.quat.premultiply(unturn.copy(g.quaternion).invert().multiply(tilt).multiply(g.quaternion)); }
          lag.setX(slot, dist < 14 ? sw.nod : 0);
        }
        local.compose(um.pos, um.quat, sv.set(um.scale * d.size, um.scale, um.scale * d.size)); out.multiplyMatrices(g.matrix, local);
        if (far && dist > LIVE.brolly) { far.cloth.setMatrixAt(far.n, out); far.sticks.setMatrixAt(far.n, out); far.cloth.setColorAt(far.n++, far.col[v]); sticks.setMatrixAt(slot, zero); canopy.setMatrixAt(slot, zero); }
        else { sticks.setMatrixAt(slot, out); canopy.setMatrixAt(slot, out); }
      } else { canopy.setMatrixAt(slot, zero); sticks.setMatrixAt(slot, zero); }
      const size = 0.42 + 0.12 * Math.min(1, speed), len = size * (1 + 0.5 * Math.min(1, speed));
      const yaw = Math.atan2(2 * (quat[3] * quat[1] + quat[0] * quat[2]), 1 - 2 * (quat[1] ** 2 + quat[0] ** 2));
      blobs.setMatrixAt(slot, local.compose(off.set(d.drawn.x, d.drawn.y + 0.012, d.drawn.z), rq.setFromEuler(e.set(0, yaw, 0)), sv.set(size, 1, len)));
    }
    if (slots) { while (taken.length && !taken[taken.length - 1]) taken.pop(); blobs.count = canopy.count = sticks.count = taken.length; }
    if (far) { far.cloth.count = far.sticks.count = far.n; if (far.n) far.cloth.instanceMatrix.needsUpdate = far.sticks.instanceMatrix.needsUpdate = far.cloth.instanceColor.needsUpdate = true; }
    for (const m of [blobs, canopy, sticks]) m.instanceMatrix.needsUpdate = true;
    if (lag) lag.needsUpdate = true;
  }
  for (const d of peds) canopy.setColorAt(d.i, col.setHex(UMBRELLA[0]));
  return { group, apply, count: peds.length, peds, pack };
}
