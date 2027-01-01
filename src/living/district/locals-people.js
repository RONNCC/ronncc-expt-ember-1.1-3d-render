// locals-people.js — real figures (actors/people.js) for the nearest people of district/locals.js. Only the walk uses this (player.js).
// locals.js keeps all the pose maths and the props; for a person with a figure it leaves out the body parts and hands the joints over:
//   const figures = createLocalPeople(pack);  locals.useFigures(figures);
//   fig = figures.make(q)    one figure per person, made when they first come near and kept (skeletons are small, geometry is shared)
//   fig.trunk(J) · fig.arm(J, s, ...) · fig.end(...) · fig.lod(d) · fig.hide()
// J: joints in the person's own frame (1.68 m adult, +z ahead), 3x3 matrices as columns; see `J` in locals.js.
// Figures differ in build: the group is scaled so heights match, hips, ankles and hands go to the same points, the back leans until
// the mouth is where locals.js thinks it is (bowls and cigarettes meet it), shoulders give and short arms grow a little to reach.
import * as THREE from 'three';
import { createPerson, thumbIn } from '../actors/people.js';
import { WALKING } from './walking.js';
import { LIVE } from '../quality.js';
import { periodClothes } from './clothes-walk.js';

const { sin, cos, sqrt, abs, min, max, floor, atan2, PI } = Math;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const ADULT = 1.68;
// What each look may wear here: few colours, since every coat and trouser pair is a colour buffer of its own.
const WEAR = {
  office: { coat: [0xc3cbd4, 0x6f86a6, 0xd5cdb8, 0x8b949c], legs: [0x2a2b2f, 0x33302c] },
  elder: { coat: [0x33403a, 0x2e3444, 0x4d3b30, 0x55585c], legs: [0x2b2c30, 0x3a362f] },
  cook: { coat: [0x9d9b8e, 0x4a6470, 0x3d5244], legs: [0x24262c, 0x3b362f] },
  raincoat: { coat: [0x87834a, 0x50708c, 0x6c7e68], legs: [0x222222] },
  hoodie: { coat: [0x2b3a55, 0x5b3b2c, 0x3c4a3a], legs: [0x20242c] },
  auntie: { coat: [0x5a2f3c, 0x34445a, 0x5b4b60, 0x3f5d58], legs: [0x232327, 0x2d2a2c] },
  cardigan: { coat: [0x6b3f48, 0x46595a, 0x8b7a66, 0x3e4660], legs: [0x2a2a30, 0x4a3d36] },
  trench: { coat: [0x8c7f6a, 0x2b2e38, 0x4a4f55], legs: [0x222222] },
  hero: { coat: [0x3a3640, 0x4b3f3a, 0x2f4a50], legs: [0x222222] },
  pupil: { coat: [0x222b44], legs: [0x222b44] },
  child: { coat: [0x7a3b38, 0x3f5a52, 0xa08350, 0x4a5a78], legs: [0x2a3040, 0x4a3d36] },
};
const CHILD = WALKING ? 'child' : 'pupil', YOUTH = WALKING ? 'office' : 'hoodie'; // on foot: no rucksacks, no hooded tops (clothes-walk.js)
const CHATS = new Set(['talk', 'smoke', 'phone', 'stand']); // one looks these in the face, and a raincoat's hood is a blank from the side or behind
const WORKS = new Set(['cook', 'serve', 'carry', 'push_cart', 'sweep', 'mend', 'crouch', 'choose']);
export function dress(q) { // look and colours from what locals.js already decided about the person
  const u = q.r5, white = q.hair >= 0x600000 && !q.child;
  const look = q.child ? CHILD
    : q.female ? (WORKS.has(q.act) || white ? 'auntie' : q.skirt > 0 ? (q.seated ? 'cardigan' : u < 0.4 ? 'cardigan' : u < 0.7 ? 'trench' : 'hero') : u < 0.6 ? 'auntie' : 'cardigan')
      : q.act === 'cook' || (q.act === 'serve' && u < 0.75) || q.apron >= 0 ? 'cook' : white ? 'elder' : q.wear === 'raincoat' ? 'raincoat'
        : WORKS.has(q.act) || q.wear === 'singlet' ? (u < (q.seated && q.act !== 'eat' ? 0 : 0.7) ? 'cook' : u < 0.85 ? 'office' : 'elder') : q.act === 'fish' ? (u < 0.7 && !(q.hatKind >= 0) ? 'raincoat' : 'elder')
          : q.wear === 'shirt' ? 'office' : u < 0.2 && !q.seated ? YOUTH : u < 0.35 && !q.seated && !CHATS.has(q.act) && !(q.hatKind >= 0) ? 'raincoat' : u < 0.82 ? 'office' : 'elder';
  const w = WEAR[look], want = new THREE.Color(look === 'cook' ? (q.apron >= 0 ? q.apron : 0x4a6470) : q.coat), c = new THREE.Color();
  let coat = w.coat[0], bd = 9;
  for (const h of w.coat) { c.setHex(h); const d = (c.r - want.r) ** 2 + (c.g - want.g) ** 2 + (c.b - want.b) ** 2; if (d < bd) { bd = d; coat = h; } }
  if (look !== 'cook' && bd > 0.02) coat = w.coat[Math.floor(q.r4 * w.coat.length * 0.999)];
  return { look, coat, legs: w.legs[Math.floor(q.r3 * w.legs.length * 0.999)] };
}

// how far the fingers close (first joint, second joint, thumb) per act for open hands: [left, right]
const REST = WALKING ? [0.12, 0.28, 0.06] : [0.36, 0.5, 0.24], PINCH = [0.72, 0.85, 0.5], CUP = [0.42, 0.5, 0.3], FIST = WALKING ? [1.25, 1.30, 0.15] : [1.25, 1.5, 0.75], UNDER = [-0.05, 0.28, 0.2], HOLD = [0.75, 1.15, 0.10], HELD = [0.55, 0.95, 0.20]; // UNDER: a bowl on the flat hand
const CURL = { eat: [UNDER, PINCH], draw: [[0.2, 0.3, 0.14], [0.95, 1.15, 0.6]], mend: [CUP, PINCH], play_board: [REST, [0.5, 0.6, 0.45]], smoke: [REST, [0.25, 0.5, 0.35]], serve: [CUP, CUP], choose: [CUP, CUP], phone: [PINCH, CUP], sit_read: [PINCH, PINCH],
  wave: [REST, [0.06, 0.1, 0.05]], taichi: [[0.12, 0.2, 0.1], [0.12, 0.2, 0.1]], lean: [CUP, CUP], sit: [CUP, CUP], cook: [FIST, FIST] };

const e1 = new THREE.Euler(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), qy = new THREE.Quaternion(), m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4();
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3(), v5 = new THREE.Vector3(), D = new THREE.Vector3(), M = new THREE.Vector3(), T = new THREE.Vector3(), X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);
const fromM9 = (q, m) => q.setFromRotationMatrix(m1.set(m[0], m[3], m[6], 0, m[1], m[4], m[7], 0, m[2], m[5], m[8], 0, 0, 0, 0, 1));

// Where the eyes and the crown are, seen from the head joint; read once per look from the eye vertices.
const faces = new Map();
function faceOf(pack, look, p, cut) {
  const key = `${look}|${cut}`; if (faces.has(key)) return faces.get(key);
  const a = pack.geo[`${look}_near`].attributes, h = p.rest.head, k = p.height / ADULT, eye = new THREE.Vector3(); let n = 0, top = 0;
  for (let i = 0; i < a.position.count; i++) {
    if (Math.round(a.uv.getX(i) * 15.94) === 1) { eye.x += a.position.getX(i); eye.y += a.position.getY(i); eye.z += a.position.getZ(i); n++; }
    if (abs(a.position.getX(i)) < 0.06) top = max(top, a.position.getY(i));
  }
  const hair = pack.geo[`${look}_h${cut}`]?.attributes.position; // the haircut is a mesh of its own
  for (let i = 0; i < (hair?.count ?? 0); i++) if (abs(hair.getX(i)) < 0.06) top = max(top, hair.getY(i));
  eye.multiplyScalar(1 / max(1, n)); eye.x = 0;
  const f = { mouth: eye.clone().sub(h).add(v1.set(0, -0.066 * k, 0.014 * k)), top: top - h.y, z: eye.z - h.z - 0.085 * k };
  faces.set(key, f); return f;
}

function localMaterial(pack, warm) { // the crowd's material plus the lamp light a place gives this person, and the night floor of locals.js
  const m = pack.material.clone(), w = new THREE.Vector3(...(warm ?? [0, 0, 0]));
  m.onBeforeCompile = (s, r) => {
    pack.material.onBeforeCompile(s, r); s.uniforms.uWarm = { value: w };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vUp;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vUp = 0.5 + 0.5 * dot(normalize(objectNormal), vec3(0.0, 0.7071, 0.7071));');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vUp;\nuniform vec3 uWarm;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * (vec3(0.035, 0.041, 0.047) + uWarm * (0.12 + 1.1 * vUp * vUp));');
  };
  m.customProgramCacheKey = () => 'people-local';
  return m;
}

export function createLocalPeople(pack, { max: room = 16 } = {}) {
  if (WALKING) periodClothes(pack);
  const group = new THREE.Group(); group.name = 'local_people';
  const materials = new Map();
  // Everybody's clothes are settled at once, in list order: nobody within 5 m wears the same thing, where there is a choice.
  const planned = [];
  function plan(people) {
    for (const q of people) {
      const w = dress(q), near = people.filter((o) => o.i < q.i && planned[o.i] && Math.hypot(o.x - q.x, o.z - q.z) < 5).map((o) => planned[o.i]);
      const same = (look, coat) => near.filter((n) => n.look === look && (coat == null || n.coat === coat)).length;
      if (w.look === 'auntie' && same('auntie') && !WORKS.has(q.act)) w.look = same('cardigan') < same('auntie') ? 'cardigan' : 'auntie';
      const c = WEAR[w.look].coat, k = max(0, c.indexOf(w.coat)); let best = 99;
      for (let j = 0; j < c.length; j++) { const h = c[(k + j) % c.length], n = same(w.look, h); if (n < best) { best = n; w.coat = h; } }
      if (!WEAR[w.look].legs.includes(w.legs)) w.legs = WEAR[w.look].legs[0];
      planned[q.i] = w;
    }
  }
  function make(q) {
    const w = planned[q.i] ?? dress(q), L = pack.looks[w.look], cut = L.hairs ? floor(q.r1 * 97) % L.hairs : 0, p = createPerson(pack, { look: w.look, hair: cut, face: floor(q.r1 * 31) % (L.faces ?? 1), seed: q.r1, coat: w.coat, legs: w.legs, bag: !q.seated, name: `local_${q.i}`,
      hairTint: WALKING && q.hatKind >= 0 && q.hair < 0x600000 ? 0x4a403a : 0xffffff }); // under a straw hat a pale head of hair read as a pink hood
    p.wet(q.umbrella >= 0 ? 0.25 : w.look === 'raincoat' ? 0.7 : q.act === 'stroll' || q.act === 'carry' || q.act === 'push_cart' ? 0.5 : 0);
    const mk = q.warm ? q.warm.join() : ''; if (!materials.has(mk)) materials.set(mk, localMaterial(pack, q.warm));
    p.mesh.material = materials.get(mk); p.mesh.castShadow = p.mesh.receiveShadow = true;
    p.group.visible = false; group.add(p.group);
    const up = p.group.updateMatrixWorld; p.group.updateMatrixWorld = function (f) { if (this.visible) up.call(this, f); }; // no bones to work out for the unseen
    const k = p.height / ADULT, rest = p.rest, R = Object.fromEntries(pack.names.map((n, i) => [n, p.R[i]])), B = p.bones, face = faceOf(pack, w.look, p, cut);
    const off = (a, b) => rest[b].clone().sub(rest[a]), O = { spine: off('hips', 'spine'), chest: off('spine', 'chest'), neck: off('chest', 'neck'), head: off('neck', 'head') };
    const side = ['L', 'R'].map((sd, s) => {
      const f = off(`farm${sd}`, `hand${sd}`), h = p.hand[sd];
      return { s, g: s ? -1 : 1, thigh: off('hips', `thigh${sd}`), clav: off('chest', `clav${sd}`), uarm: off(`clav${sd}`, `uarm${sd}`),
        a1: off(`uarm${sd}`, `farm${sd}`), a2: f, l1: off(`thigh${sd}`, `shin${sd}`), l2: off(`shin${sd}`, `foot${sd}`), inv: h.basis.clone().transpose(), h,
        ax: h.t.clone().multiplyScalar(-h.s), axis: f.clone().normalize(), rThigh: R[`thigh${sd}`], rShin: R[`shin${sd}`], rFoot: R[`foot${sd}`], rToe: R[`toe${sd}`],
        rClav: R[`clav${sd}`], rU: R[`uarm${sd}`], rF: R[`farm${sd}`], rH: R[`hand${sd}`], rA: R[`curlA${sd}`], rB: R[`curlB${sd}`], rT: R[`thumb${sd}`], bU: B[`uarm${sd}`], bH: B[`hand${sd}`] };
    });
    const mid = side[0].thigh.clone().add(side[1].thigh).multiplyScalar(0.5), ah = rest.footL.y, ball = rest.toeL.z - rest.footL.z, heel = -0.05 * k, legs = (side[0].l1.length() + side[0].l2.length()) * 0.998;
    const grow = clamp((0.525 * 0.97 * k) / (side[0].a1.length() + side[0].a2.length()), 1, 1.14);
    const hips = new THREE.Vector3(), chest = new THREE.Vector3(), neck = new THREE.Vector3(), head = new THREE.Vector3(), foot = [new THREE.Vector3(), new THREE.Vector3()];
    const curls = CURL[q.act] ?? (WALKING && q.act === 'stand' && !(q.umbrella >= 0) && floor(q.r6 * 3) === 1 ? [HOLD, HELD] : [REST, REST]); // behind the back one hand holds the other
    // two bones from A by l1, l2 (rest vectors) to T, bending towards the direction P; scale u on both. Sets ra, rb.
    function limb(A, a, b, P, ra, rb, u = 1) {
      const la = a.length() * u, lb = b.length() * u; D.copy(T).sub(A);
      const d = clamp(D.length(), abs(la - lb) + 0.02, (la + lb) * 0.9985); D.normalize();
      P.addScaledVector(D, -D.dot(P)).normalize();
      const x = (la * la + d * d - lb * lb) / (2 * d), h = sqrt(max(0, la * la - x * x));
      M.copy(D).multiplyScalar(x).addScaledVector(P, h);
      ra.setFromUnitVectors(v5.copy(a).normalize(), v4.copy(M).normalize());
      rb.setFromUnitVectors(v5.copy(b).normalize(), D.multiplyScalar(d).sub(M).normalize());
    }
    const pitchOf = (S, yaw) => { v1.copy(S.l1).applyQuaternion(S.rThigh); return atan2(v1.z * cos(yaw) + v1.x * sin(yaw), -v1.y); };
    const fig = {
      q, p, look: w.look, skirted: w.look === 'cardigan' || w.look === CHILD, hat: new THREE.Vector3(), lean: 0,
      trunk(J) {
        fromM9(R.hips, J.Rp); fromM9(R.chest, J.Rc); fromM9(R.head, J.Rh);
        hips.set(J.px, J.py, J.pz).multiplyScalar(k).sub(v1.copy(mid).applyQuaternion(R.hips));
        for (const S of side) { // ankles from the foot on the ground: same foot place and pitch, this figure's own ankle height
          const a = J.FP[S.s], c = cos(a), n = sin(a), b = a > 0 ? -ball : -heel, z = b * c + ah * n - b, f = foot[S.s];
          f.set(J.FX[S.s] * k + sin(J.FA[S.s]) * z, ah * c - b * n + J.FL[S.s] * k, J.FZ[S.s] * k + cos(J.FA[S.s]) * z);
          if (J.free) { v1.copy(S.thigh).applyQuaternion(R.hips).add(hips); const dx = v1.x - f.x, dz = v1.z - f.z, lim = f.y + sqrt(max(0.01, legs * legs - dx * dx - dz * dz)) - v1.y; if (lim < 0) hips.y += lim; }
        }
        const yaw = atan2(J.Rp[6], J.Rp[8]); let hi = -9, lo = 9;
        for (const S of side) {
          const s = S.s; v1.copy(S.thigh).applyQuaternion(R.hips).add(hips); T.copy(foot[s]);
          v2.set(J.KX[s] * k - v1.x, J.KY[s] * k - v1.y, J.KZ[s] * k - v1.z); v2.x += 0.12 * sin(J.FA[s] + yaw) * k; v2.z += 0.12 * cos(J.FA[s]) * k;
          limb(v1, S.l1, S.l2, v2, S.rThigh, S.rShin);
          S.rFoot.setFromEuler(e1.set(J.FP[s], J.FA[s], 0, 'YXZ')); S.rToe.setFromEuler(e1.set(min(0, J.FP[s]), J.FA[s], 0, 'YXZ')); e1.order = 'XYZ';
          const a = pitchOf(S, yaw); hi = max(hi, a); lo = min(lo, a);
        }
        qy.setFromAxisAngle(Y, yaw); // coat tails, skirt and apron go with the thighs
        R.skirtF.copy(qy).multiply(q1.setFromAxisAngle(X, -clamp(hi * (hi > 1 ? 0.97 : 0.88) + (fig.skirted && q.seated ? 0.17 : 0), -0.3, 1.75)));
        R.skirtB.copy(qy).multiply(q1.setFromAxisAngle(X, -clamp(lo * (q.seated ? 0.92 : 0.8), -0.7, 1.45)));
        R.spine.copy(R.hips).slerp(R.chest, 0.55); R.neck.copy(R.chest).slerp(R.head, 0.45);
        const base = v3.copy(O.spine).applyQuaternion(R.hips).add(hips);
        const up = () => { chest.copy(O.chest).applyQuaternion(R.spine).add(base); neck.copy(O.neck).applyQuaternion(R.chest).add(chest); head.copy(O.head).applyQuaternion(R.neck).add(neck); };
        up();
        v1.copy(face.mouth).applyQuaternion(R.head).add(head); v2.set(J.mx * k, J.my * k, J.mz * k).sub(v1); // how far the mouth is off
        v1.copy(neck).sub(base); v2.add(v1).normalize(); q1.setFromUnitVectors(v1.normalize(), v2); fig.lean = 2 * Math.acos(min(1, abs(q1.w)));
        R.spine.premultiply(q1); R.chest.premultiply(q1); up();
        fig.hat.set(0, face.top - 0.135 * k, face.z).applyQuaternion(R.head).add(head).multiplyScalar(1 / k); // middle of the skull, for hats
      },
      arm(J, s, grip, x, y, z, lx, ly, lz) {
        const S = side[s], h = S.h, m = J.HF[s];
        // hand: fingers f, thumb t, palm n; the wrist sits back from the held point by this figure's own hand
        const f = v1.set(-m[3], -m[4], -m[5]), t = v2.set(m[0], m[1], m[2]), n = v3.copy(f).cross(t).multiplyScalar(h.s);
        S.rH.setFromRotationMatrix(m1.makeBasis(f, t, n).multiply(S.inv));
        T.set(x, y, z).multiplyScalar(k).addScaledVector(t, -lx * k).addScaledVector(f, grip && WALKING ? -0.84 * h.len : ly < -0.086 ? -0.5 * (h.len + 0.086 * k) + (ly + 0.086) * k : (ly * h.len) / 0.086).addScaledVector(n, -(grip ? (WALKING ? 0.021 : 0.03) : lz) * k);
        // shoulder: the collar bone gives towards a far target, then the arm grows by what is still missing
        S.rClav.copy(R.chest); const cj = v4.copy(S.clav).applyQuaternion(R.chest).add(chest), L = S.a1.length() + S.a2.length();
        const A = v1.copy(S.uarm).applyQuaternion(R.chest), far = v2.copy(T).sub(cj).sub(A).length() - L * grow * 0.97;
        if (far > 0) { v5.copy(A).addScaledVector(v2.normalize(), min(far, 0.05 * k)); q1.setFromUnitVectors(v2.copy(A).normalize(), v5.normalize()); S.rClav.premultiply(q1); A.applyQuaternion(q1); }
        A.add(cj); const w = clamp(v2.copy(T).sub(A).length() / (L * 0.995), grow, 1.2);
        S.bU.scale.setScalar(w); S.bH.scale.setScalar(1 / w);
        v2.set(J.EX[s] * k - A.x, J.EY[s] * k - A.y, J.EZ[s] * k - A.z).normalize(); v2.x += 0.15 * J.PX[s]; v2.y += 0.15 * J.PY[s]; v2.z += 0.15 * J.PZ[s];
        limb(A, S.a1, S.a2, v2, S.rU, S.rF, w);
        // the forearm takes most of the turn between elbow and hand, so the wrist does not wring
        q1.copy(S.rF).invert().multiply(S.rH); const b = S.axis; let a = 2 * atan2(q1.x * b.x + q1.y * b.y + q1.z * b.z, q1.w); a -= 2 * PI * Math.floor((a + PI) / (2 * PI));
        S.rF.multiply(q2.setFromAxisAngle(b, a * 0.6));
        const c = grip ? FIST : curls[s];
        S.rA.copy(S.rH).multiply(q2.setFromAxisAngle(S.ax, c[0])); S.rB.copy(S.rH).multiply(q2.setFromAxisAngle(S.ax, c[0] + c[1])); S.rT.copy(S.rH).multiply(q2.setFromAxisAngle(S.ax, c[2]));
        if (WALKING && c !== UNDER && c !== CUP) thumbIn(S.rT, S.h, c === FIST ? 1.0 : c === PINCH ? 0.55 : 0.62);
      },
      end(x, y, z, yawC, yawS, h) {
        p.hips.copy(hips).sub(rest.hips); p.flush();
        p.group.position.set(x, y, z); p.group.quaternion.setFromAxisAngle(Y, atan2(yawS, yawC)); p.group.scale.setScalar(h / k); p.group.visible = true;
      },
      lod(d) { p.lod(d * 1.5 / LIVE.near); }, // the full figure within about 8.5 m
      shade(on) { p.mesh.castShadow = on; },
      hide() { p.group.visible = false; },
    };
    return fig;
  }
  // The world as a file: whoever has a figure, frozen as it stands, as plain meshes without bones.
  function still(material) {
    const out = new THREE.Group(), p = new THREE.Vector3(), n = new THREE.Vector3(), rel = new THREE.Matrix4(); out.name = 'people.still'; group.updateMatrixWorld(true);
    group.traverse((o) => {
      if (!o.isSkinnedMesh) return;
      let own = o; while (own.parent !== group) own = own.parent; if (!own.visible) return;
      o.skeleton.update(); rel.copy(own.matrixWorld).invert().multiply(o.matrixWorld);
      const { position, normal, index, uv, uv1, color } = { ...o.geometry.attributes, index: o.geometry.index }, N = position.count, P = new Float32Array(N * 3), Q = new Float32Array(N * 3);
      for (let i = 0; i < N; i++) {
        o.applyBoneTransform(i, p.fromBufferAttribute(position, i)); p.applyMatrix4(rel);
        n.fromBufferAttribute(normal, i).multiplyScalar(1e-3); n.x += position.getX(i); n.y += position.getY(i); n.z += position.getZ(i);
        o.applyBoneTransform(i, n); n.applyMatrix4(rel).sub(p).normalize(); p.toArray(P, i * 3); n.toArray(Q, i * 3);
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Q, 3)); g.setIndex(index);
      for (const [k, a] of Object.entries({ uv, uv1, color })) if (a) g.setAttribute(k, a);
      const m = new THREE.Mesh(g, material); m.name = `ped_still_${out.children.length}`; m.position.copy(own.position); m.quaternion.copy(own.quaternion); m.scale.copy(own.scale); out.add(m);
    });
    group.removeFromParent(); return out;
  }
  return { group, still, get size() { return Math.min(room, LIVE.figures); }, plan, make };
}
