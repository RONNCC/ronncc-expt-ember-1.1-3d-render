// people.js — real human figures from assets/people.glb (built by tools/assets/people/), posed in closed form.
//
//   const pack = await loadPeople();                              // once; share it
//   const p = createPerson(pack, { look: 'office', seed: 0.3, coat: 0x2b3a55, legs: 0x22252b });
//   // also: hair (0..looks[look].hairs - 1), face (0..faces - 1), skin and hairTint (colours multiplied in), dry (under an umbrella)
//   scene.add(p.group);                                           // group.position / quaternion are yours; faces +z, feet on y = 0
//   poseWalk(p, { phase, speed, t, hold });                       // walking, standing; hold -1 | 0 | 1 = umbrella in the right / no / left hand
//   p.reach('L', [x, y, z], [px, py, pz]); p.aim('uarmL', [x, y, z]); p.turn('chest', rx, ry, rz); p.flush();   // or your own acts
//   p.lod(distance);                                              // swaps between about 12k and 1.6k triangles
//
// pack.looks: names, height (m), rest joints. pack.bones: 29 bones, all with identity rest rotation, so a world rotation of a bone is
// simply "how far it has turned from the rest pose" (A-pose, arms about 45 degrees down). Colours: vertex colours with the coat and
// leg tints multiplied in, so every person of one pack shares ONE material ('people') and geometry buffers.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import SHAPE from './umbrella-shape.js';
import { WALKING } from '../district/walking.js';
import { wear, dressGeometry, shadeUnderHair, sinkScalp, person as traits, SLOT } from './people-cloth.js';

const TAU = Math.PI * 2, NEAR_DIST = 13;
const { sin, cos, sqrt, max, min, atan2, abs, exp, floor, PI } = Math;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, x) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
const X = new THREE.Vector3(1, 0, 0);
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3(), v5 = new THREE.Vector3();
const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), e1 = new THREE.Euler();
const m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4();

const packs = new Map(); // read once, whoever asks: the crowd, the tram's passengers
export const loadPeople = (url = './assets/people.glb') => { if (!packs.has(url)) packs.set(url, readPeople(url)); return packs.get(url); };
async function readPeople(url) {
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url);
  const x = gltf.parser.json.extras, geo = {};
  gltf.scene.traverse((o) => {
    if (!o.isMesh) return;
    const a = o.geometry.attributes, n = a.position.count, s = o.scale.x;
    const g = new THREE.BufferGeometry(), read = (src, k, f = (y) => y) => {
      const out = new Float32Array(n * k), get = ['getX', 'getY', 'getZ', 'getW'];
      for (let i = 0; i < n; i++) for (let c = 0; c < k; c++) out[i * k + c] = f(src[get[c]](i));
      return out;
    };
    g.setAttribute('position', new THREE.BufferAttribute(read(a.position, 3, (y) => y * s), 3));
    const nm = read(a.normal, 3);
    for (let i = 0; i < n; i++) { const l = Math.hypot(nm[3 * i], nm[3 * i + 1], nm[3 * i + 2]) || 1; for (let c = 0; c < 3; c++) nm[3 * i + c] /= l; }
    g.setAttribute('normal', new THREE.BufferAttribute(nm, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(read(a.uv, 2), 2));
    g.setAttribute('uv1', new THREE.BufferAttribute(a.uv1 ? read(a.uv1, 2) : new Float32Array(2 * n), 2)); // hair cards: strand pattern, root to tip
    g.userData.faces = []; // how far each vertex moves for the other faces of this look
    for (let f = 1; a[`_f${f}`]; f++) g.userData.faces.push(read(a[`_f${f}`], 3, (y) => y * x.faceScale));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(Uint16Array.from(read(a.skinIndex, 4)), 4));
    const w = read(a.skinWeight, 4);
    for (let i = 0; i < n; i++) { const l = w[4 * i] + w[4 * i + 1] + w[4 * i + 2] + w[4 * i + 3] || 1; for (let c = 0; c < 4; c++) w[4 * i + c] /= l; }
    g.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4));
    g.setIndex(new THREE.BufferAttribute(Uint16Array.from(o.geometry.index.array), 1));
    g.userData.base = read(a.color, 3, (y) => (y <= 0.04045 ? y / 12.92 : ((y + 0.055) / 1.055) ** 2.4)); // stored as sRGB bytes
    if (WALKING && a.color.itemSize > 3) { g.userData.crease = new Float32Array(n); for (let i = 0; i < n; i++) g.userData.crease[i] = a.color.getW(i); } // how deep in a fold (build_people.py)
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.6);
    geo[o.name] = g;
  });
  const parent = x.bones.map(([, p]) => (p ? x.bones.findIndex(([b]) => b === p) : -1));
  const looks = Object.fromEntries(x.looks.map((l) => [l.name, l]));
  return { names: x.bones.map(([b]) => b), index: Object.fromEntries(x.bones.map(([b], i) => [b, i])), parent, looks, geo, tinted: new Map(), shapes: new Map(), material: peopleMaterial(), kinds: x.kinds, draped: !!looks.office?.hairs, BufferAttribute: THREE.BufferAttribute };
}

// Wet cloth, skin, hair and leather in one material: the surface kind sits in uv.x (see KIND in build_people.py).
function peopleMaterial() {
  const m = new THREE.MeshStandardMaterial({ name: 'people', vertexColors: true, roughness: 0.75, side: THREE.DoubleSide, emissive: 0x05070a });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vKind;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvKind = uv.x * 15.94;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vKind;').replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      { float k = floor(vKind + 0.5);
        roughnessFactor = k < 0.5 ? 0.52 : k < 1.5 ? 0.08 : k < 2.5 ? 0.42 : k == 6.0 ? 0.56 : k == 7.0 ? 0.30 : k == 9.0 ? 0.35 : 0.78; }`);
    if (WALKING) wear(s); // folds, strands, faces: seen from close by
    // a hair card is cut into strands: thin at the hairline and the tips, dense between
    s.vertexShader = s.vertexShader.replace('varying float vKind;', 'varying float vKind;\nattribute vec2 uv1;\nvarying vec2 vStrand;').replace('vKind = uv.x * 15.94;', 'vKind = uv.x * 15.94; vStrand = uv1;');
    s.fragmentShader = s.fragmentShader.replace('varying float vKind;', `varying float vKind;
      varying vec2 vStrand;
      float hh1(float n) { return fract(sin(n * 91.345) * 47453.5453); }
      float strands(vec2 c) { float x = c.x * 150.0 + 1.6 * sin(c.y * 2.3 + floor(c.x * 8.0) * 2.1), i = floor(x), f = fract(x);
        return mix(hh1(i), hh1(i + 1.0), f * f * (3.0 - 2.0 * f)); }`).replace('#include <color_fragment>', `#include <color_fragment>
      if (vStrand.y > 0.01) {
        // a strand narrower than a pixel cannot be cut out without breaking into specks: there the whole lock stays solid and only tapers
        float fine = 1.0 - smoothstep(0.35, 0.8, fwidth(vStrand.x) * 150.0), e = abs(fract(vStrand.x * 8.0) * 2.0 - 1.0), n = mix(0.62, strands(vStrand), fine), y = vStrand.y;
        float gone = 0.10 + 0.78 * y * y * (0.8 + 0.2 * y) + 0.45 * e * e * e + 0.35 * (1.0 - smoothstep(0.02, 0.14, y));
        if (mix(0.93, n, fine) < gone - 0.12 * (1.0 - fine)) discard;
        diffuseColor.rgb *= 0.62 + 0.62 * n;
      }`);
  };
  m.customProgramCacheKey = () => 'people';
  return m;
}

// One geometry for a body, one of its haircuts and one of its faces (built once, shared by everyone who has the same).
function shape(pack, look, hair, face, bag = true) {
  const key = `${look}_near|${hair}|${face}${bag ? '' : '|nobag'}`;
  if (pack.shapes.has(key)) return pack.shapes.get(key);
  const parts = [pack.geo[`${look}_near`], pack.geo[`${look}_h${hair}`]].filter(Boolean), g = new THREE.BufferGeometry();
  const N = parts.reduce((q, a) => q + a.attributes.position.count, 0);
  const join = (get, k, T = Float32Array) => { const o = new T(N * k); let at = 0; for (const a of parts) { const v = get(a); o.set(v, at); at += v.length; } return o; };
  for (const [k, w, T] of [['position', 3], ['normal', 3], ['uv', 2], ['uv1', 2], ['skinIndex', 4, Uint16Array], ['skinWeight', 4]]) g.setAttribute(k, new THREE.BufferAttribute(join((a) => a.attributes[k].array, w, T), w));
  let off = 0; let ix = []; for (const a of parts) { for (const i of a.index.array) ix.push(i + off); off += a.attributes.position.count; }
  if (!bag) ix = withoutBag(ix, g, pack);
  g.setIndex(new THREE.BufferAttribute(Uint16Array.from(ix), 1));
  g.userData.base = join((a) => a.userData.base, 3);
  if (WALKING && parts[1]?.userData.crease) g.userData.edge = join((a) => a.userData.crease ?? new Float32Array(a.attributes.position.count).fill(1), 1); // a haircut: how near its edge
  g.boundingSphere = parts[0].boundingSphere;
  if (face > 0 && parts.every((a) => a.userData.faces[face - 1])) { // move the head to the other face and turn its normals by as much as the surface turned
    const d = join((a) => a.userData.faces[face - 1], 3), P = g.attributes.position.array, M = g.attributes.normal.array, q = new THREE.BufferGeometry();
    q.setIndex(g.index); q.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); q.computeVertexNormals();
    const n0 = q.attributes.normal.array.slice();
    for (let i = 0; i < P.length; i++) P[i] += d[i];
    q.attributes.position.array.set(P); q.computeVertexNormals(); const n1 = q.attributes.normal.array, uv1 = g.attributes.uv1.array;
    for (let i = 0; i < N; i++) {
      if (uv1[2 * i + 1] > 0 || !(d[3 * i] || d[3 * i + 1] || d[3 * i + 2])) continue;
      const a = M[3 * i] + n1[3 * i] - n0[3 * i], b = M[3 * i + 1] + n1[3 * i + 1] - n0[3 * i + 1], c = M[3 * i + 2] + n1[3 * i + 2] - n0[3 * i + 2], l = Math.hypot(a, b, c) || 1;
      M[3 * i] = a / l; M[3 * i + 1] = b / l; M[3 * i + 2] = c / l;
    }
  }
  if (WALKING && parts[1]) sinkScalp(g, pack.looks[look], pack.index);
  pack.shapes.set(key, g);
  return g;
}

// A shoulder bag is leather that hangs from the hips and a collar bone only (build_people.py, shoulder_bag): held out stiff in the air
// beside someone on a seat, so whoever sits has put it down.
function withoutBag(ix, g, pack) {
  const uv = g.attributes.uv.array, J = g.attributes.skinIndex.array, W = g.attributes.skinWeight, held = new Set(['hips', 'clavL', 'clavR'].map((b) => pack.index[b]));
  const bag = (i) => { if (Math.round(uv[2 * i] * 16) !== 7) return false; for (let k = 0; k < 4; k++) if (W.getComponent(i, k) > 0.001 && !held.has(J[4 * i + k])) return false; return true; };
  const out = [];
  for (let t = 0; t < ix.length; t += 3) if (!(bag(ix[t]) && bag(ix[t + 1]) && bag(ix[t + 2]))) out.push(ix[t], ix[t + 1], ix[t + 2]);
  return out;
}

// The walk's soft shade and folds (people-cloth.js), worked out once per body; a haircut hangs free, so it is simply open to the light.
function clothOf(pack, name, src) {
  const body = pack.geo[name].userData.clothed ??= dressGeometry(pack, name, pack.looks[name.replace(/_(near|far)$/, '')]), n = src.attributes.position.count;
  if (body.count === n) return body;
  const a = new Uint8Array(4 * n); a.set(body.array); for (let i = body.count; i < n; i++) { a[4 * i] = 215; if (src.userData.edge) a[4 * i + 1] = Math.round(255 * (1 - src.userData.edge[i])); } // the edge ends in single locks
  shadeUnderHair(a, body.count, src, pack.looks[name.replace(/_(near|far)$/, '')], pack.index);
  return new THREE.BufferAttribute(a, 4, true);
}

function tinted(pack, name, coat, legs, src = pack.geo[name], variant = '', skin = 0xffffff, hairTint = 0xffffff, dry = false) {
  const key = `${name}${variant}|${coat}|${legs}|${skin}|${hairTint}|${dry}`;
  if (pack.tinted.has(key)) return pack.tinted.get(key);
  const g = new THREE.BufferGeometry(), uv = src.attributes.uv.array, base = src.userData.base;
  for (const k of ['position', 'normal', 'uv', 'uv1', 'skinIndex', 'skinWeight']) g.setAttribute(k, src.attributes[k]);
  g.setIndex(src.index); g.boundingSphere = src.boundingSphere;
  const c = new Float32Array(base), A = new THREE.Color(coat), B = new THREE.Color(legs), S = new THREE.Color(skin), H = new THREE.Color(hairTint);
  for (let i = 0; i < uv.length / 2; i++) {
    const t = uv[2 * i + 1], k = Math.round(uv[2 * i] * 16), m = t > 0.75 ? A : t > 0.25 ? B : k === 0 ? S : k === 2 ? H : null;
    if (m) { c[3 * i] *= m.r; c[3 * i + 1] *= m.g; c[3 * i + 2] *= m.b; }
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  if (dry) { // walks under an umbrella: the film keeps the shoulders dry (uv1.x = 1 where there is no hair card)
    const u = src.attributes.uv1.array.slice(); for (let i = 0; i < u.length; i += 2) if (u[i + 1] < 0.01) u[i] = 1;
    g.setAttribute('uv1', new THREE.BufferAttribute(u, 2));
  }
  if (WALKING) g.setAttribute('clo', src.userData.clo ??= clothOf(pack, name, src));
  g.name = key;
  pack.tinted.set(key, g);
  return g;
}

export function createPerson(pack, { look = 'office', seed = 0.5, coat = 0x3a4656, legs = 0x24272e, hair = 0, face = 0, skin = 0xffffff, hairTint = 0xffffff, dry = false, bag = true, name = `person_${look}` } = {}) {
  const L = pack.looks[look], n = pack.names.length, I = pack.index;
  const group = new THREE.Group(); group.name = name;
  const rest = L.rest.map((r) => new THREE.Vector3(...r));
  const bones = pack.names.map((b) => { const o = new THREE.Bone(); o.name = `${name}_${b}`; return o; });
  bones.forEach((b, i) => {
    const p = pack.parent[i];
    b.position.copy(rest[i]); if (p >= 0) { b.position.sub(rest[p]); bones[p].add(b); } else group.add(b);
  });
  const cut = L.hairs ? hair % L.hairs : 0, fc = face % (L.faces ?? 1);
  const near = tinted(pack, `${look}_near`, coat, legs, shape(pack, look, cut, fc, bag), `|${cut}|${fc}${bag ? '' : '|nobag'}`, skin, hairTint, dry), far = tinted(pack, `${look}_far`, coat, legs, pack.geo[`${look}_far`], '', skin, hairTint, dry);
  const mesh = new THREE.SkinnedMesh(near, pack.material);
  mesh.name = `${name}_mesh`;
  mesh.frustumCulled = false; // culled as a whole by whoever owns the group
  group.add(mesh);
  mesh.bind(new THREE.Skeleton(bones, rest.map((r) => new THREE.Matrix4().makeTranslation(-r.x, -r.y, -r.z))), new THREE.Matrix4());
  if (WALKING) { mesh.skeleton.computeBoneTexture(); mesh.skeleton.boneMatrices.set(traits(pack, look, seed), SLOT * 16); } // what is this person's own rides at the end of the bone texture
  const R = rest.map(() => new THREE.Quaternion()); // turn of every bone from the rest pose, in the group's frame
  const at = rest.map((r) => r.clone()); // joint positions in the group's frame
  const hips = new THREE.Vector3();
  const len = (a, b) => rest[I[a]].distanceTo(rest[I[b]]);
  const p = {
    group, mesh, bones: Object.fromEntries(pack.names.map((b, i) => [b, bones[i]])), rest: Object.fromEntries(pack.names.map((b, i) => [b, rest[i]])),
    look, height: L.height, seed, R, wet(v) { if (WALKING) mesh.skeleton.boneMatrices[SLOT * 16 + 12] = v; return p; } /* 0 dry .. 1 rained on */, at, I, hips, k: L.height / 1.7,
    legLen: len('thighL', 'shinL') + len('shinL', 'footL'),
    // stride: metres per full cycle, a whole number of 1/256 of the tape's phase so the wrap stays seamless
    cadence: Math.round(256 * clamp(1.4 / (0.835 * L.height), 1, 1.6)) / 256,
    lod(d) { const g = d > NEAR_DIST ? far : near; if (mesh.geometry !== g) mesh.geometry = g; },
    reset() { for (const q of R) q.identity(); hips.set(0, 0, 0); },
    turn(b, rx, ry = 0, rz = 0) { const i = I[b], par = pack.parent[i]; R[i].setFromEuler(e1.set(rx, ry, rz)); if (par >= 0) R[i].premultiply(R[par]); return p; }, // relative to its parent
    world(b, rx, ry = 0, rz = 0) { R[I[b]].setFromEuler(e1.set(rx, ry, rz)); return p; }, // absolute
    follow(...list) { for (const b of list) R[I[b]].copy(R[pack.parent[I[b]]]); return p; },
    joint(b, out = new THREE.Vector3()) { // position of a joint from the turns set so far
      const i = I[b], par = pack.parent[i];
      if (par < 0) return out.copy(rest[i]).add(hips);
      const chain = []; for (let j = i; j >= 0; j = pack.parent[j]) chain.push(j);
      out.copy(rest[0]).add(hips);
      for (let c = chain.length - 2; c >= 0; c--) out.add(v5.copy(rest[chain[c]]).sub(rest[pack.parent[chain[c]]]).applyQuaternion(R[pack.parent[chain[c]]]));
      return out;
    },
    aim(b, child, dir) { // turn a bone so that the line to its child points along dir
      const i = I[b]; v4.copy(rest[I[child]]).sub(rest[i]).normalize();
      R[i].setFromUnitVectors(v4, v5.copy(dir).normalize()); return p;
    },
    // two-bone reach: upper + lower limb to a point, the middle joint pushed towards pole
    reach(a, b, c, target, pole) {
      const A = p.joint(a, new THREE.Vector3()), l1 = len(a, b), l2 = len(b, c), D = new THREE.Vector3().copy(target).sub(A);
      const d = clamp(D.length(), abs(l1 - l2) + 0.02, (l1 + l2) * 0.9985); D.normalize();
      const P = new THREE.Vector3().copy(pole).addScaledVector(D, -D.dot(pole)).normalize();
      const u = (l1 * l1 + d * d - l2 * l2) / (2 * d), h = sqrt(max(0, l1 * l1 - u * u));
      const M = D.clone().multiplyScalar(u).addScaledVector(P, h);
      p.aim(a, b, M); p.aim(b, c, D.multiplyScalar(d).sub(M));
      return p;
    },
    flush() { // write the turns into the bones
      bones[0].position.copy(rest[0]).add(hips);
      for (let i = 0; i < n; i++) { const par = pack.parent[i]; if (par < 0) bones[i].quaternion.copy(R[i]); else bones[i].quaternion.copy(q1.copy(R[par]).invert()).multiply(R[i]); }
      return p;
    },
  };
  // hand frames: f = wrist to knuckles, t = towards the thumb, s * f x t = out of the palm
  p.hand = Object.fromEntries(['L', 'R'].map((sd) => {
    const s = sd === 'L' ? 1 : -1, f = p.rest[`curlA${sd}`].clone().sub(p.rest[`hand${sd}`]), fl = f.length(); f.normalize();
    const t = p.rest[`thumb${sd}`].clone().sub(p.rest[`hand${sd}`]); t.addScaledVector(f, -t.dot(f)).normalize();
    const pl = f.clone().cross(t).multiplyScalar(s);
    return [sd, { s, f, t, p: pl, len: fl, basis: new THREE.Matrix4().makeBasis(f, t, pl) }];
  }));
  return p;
}

function curl(p, sd, a, b, th) { // fingers close about the thumb axis
  const h = p.hand[sd], ax = v3.copy(h.t).multiplyScalar(-h.s), H = p.R[p.I[`hand${sd}`]];
  p.R[p.I[`curlA${sd}`]].copy(H).multiply(q2.setFromAxisAngle(ax, a));
  p.R[p.I[`curlB${sd}`]].copy(H).multiply(q2.setFromAxisAngle(ax, a + b));
  p.R[p.I[`thumb${sd}`]].copy(H).multiply(q2.setFromAxisAngle(ax, th));
  if (a < 1) thumbIn(p.R[p.I[`thumb${sd}`]], h, 0.62);
}
// An open hand at ease: the thumb lies along the fingers instead of standing off like a claw.
export const thumbIn = (R, h, a) => R.multiply(q2.setFromAxisAngle(v3.copy(h.t).cross(h.f).normalize(), a));

// Put a fist round a point with the held thing running along `up` (thumb side) and the knuckles towards `fwd`.
export function grip(p, sd, point, up, fwd, pole) {
  const h = p.hand[sd];
  const t = v1.copy(up).normalize(), f = v2.copy(fwd).addScaledVector(t, -t.dot(fwd)).normalize(), pl = v3.copy(f).cross(t).multiplyScalar(h.s);
  m1.makeBasis(f, t, pl).multiply(m2.copy(h.basis).transpose());
  const wrist = new THREE.Vector3().copy(point).addScaledVector(f, -0.84 * h.len).addScaledVector(pl, -0.021 * p.k);
  p.reach(`uarm${sd}`, `farm${sd}`, `hand${sd}`, wrist, pole);
  p.R[p.I[`hand${sd}`]].setFromRotationMatrix(m1);
  curl(p, sd, 1.25, 1.30, 0.15); thumbIn(p.R[p.I[`thumb${sd}`]], p.hand[sd], 1.0);
}

const FOOT = { S: 0.61, LEAD: 0.245 };
// One foot over one cycle (c = 0 at heel strike): ankle z, height above its ground, foot pitch, toe pitch. In stance the contact
// point moves back at exactly the walking speed, so it stays put on the ground.
function footPath(c, L, ah, ball, heel, out) {
  const { S, LEAD } = FOOT, st = (cc) => {
    const zf = L * (LEAD - cc), th = cc < 0.09 ? -0.30 * (1 - smooth(0, 0.09, cc)) : 0.98 * smooth(0.33, S + 0.03, cc) ** 1.25;
    const o = th < 0 ? heel : ball; // rolls over the heel, then over the ball
    const s = sin(th), k = cos(th); // Rx(th): y' = y k - z s, z' = y s + z k, applied to the ankle seen from the contact point (0, ah, -o)
    return [zf + o + ah * s - o * k, ah * k + o * s, th];
  };
  if (c < S) { const [z, y, th] = st(c); out.z = z; out.y = y; out.th = th; out.toe = min(th, 0); return out; }
  const u = (c - S) / (1 - S), a = st(S - 1e-4), b = st(0), T = 1 - S;
  const h = (p0, p1, v0, v1_) => { const u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * p0 + (u3 - 2 * u2 + u) * v0 + (3 * u2 - 2 * u3) * p1 + (u3 - u2) * v1_; };
  out.z = h(a[0], b[0], -L * T * 0.5, -L * T * 0.8);
  out.y = h(a[1], b[1], 0.10, -0.03) + 0.018 * sin(PI * u);
  out.th = u < 0.55 ? a[2] * (1 - smooth(0, 0.55, u)) : -0.30 * smooth(0.5, 1, u);
  out.toe = out.th * smooth(0, 0.35, u);
  return out;
}

// who wears what a free hand can hold on to: -1 right, 1 left
const BAG = { trench: -1, cardigan: 1, auntie: -1 }, PACK = { hoodie: 1, pupil: 1 }, POCKET = { trench: 1, office: 1, hoodie: 1, elder: 1, raincoat: 1, hero: 1, auntie: 1 };
const hash = (s, k) => { const x = sin(s * 127.1 + k * 311.7) * 43758.5453; return x - floor(x); };
const F0 = {}, F1 = {}, tgt = new THREE.Vector3(), pole = new THREE.Vector3();

// Walk and stand, a pure function of its arguments. rise(side, zAnkle, x) -> ground height under a foot relative to the person (kerbs).
export function poseWalk(p, { phase = 0, speed = 0, t = 0, hold = 0, rise = null, load = 0, dt = 0, gust = 0, plant = null /* walking: a Footing (footing.js) that holds the feet */ } = {}) {
  const { seed, k, I, R } = p, g = p.gait ??= {
    off: hash(seed, 1), sway: 0.8 + 0.5 * hash(seed, 2), arm: 0.7 + 0.6 * hash(seed, 3), asym: (hash(seed, 4) - 0.5) * 0.3, lean: 0.015 + 0.05 * hash(seed, 5),
    out: 0.05 + 0.14 * hash(seed, 6), width: 0.36 + 0.20 * hash(seed, 7), stand: 0.55 + 0.25 * hash(seed, 20), hip: hash(seed, 8) < 0.5 ? 1 : -1, nod: 0.03 + 0.12 * hash(seed, 9),
    tilt: 0.20 * (hash(seed, 21) - 0.5), slump: 0.07 * hash(seed, 31), roll: 0.07 * (hash(seed, 32) - 0.5), // head to one side, round back, one shoulder lower
    el: [0.42 * hash(seed, 33) ** 1.4, 0.42 * hash(seed, 34) ** 1.4], hang: [0.20 * hash(seed, 35) - 0.08, 0.20 * hash(seed, 36) - 0.08], // how much each arm stays bent; how far ahead it hangs
  };
  p.reset();
  const w = 1 - exp(-((speed / 0.32) ** 2)), idle = 1 - w; // 0 standing .. 1 walking
  const ph = (phase * p.cadence) / TAU + g.off, c = ph - floor(ph), L = 1.4 / p.cadence, a = c * TAU;
  // standing: weight on one hip, slowly traded, breathing, looking about
  const it = t * 0.9 + seed * 40, ws = Math.tanh(1.6 * sin(it * 0.37) + 0.5 * sin(it * 0.61 + 1)) * g.hip;
  const breathe = 0.5 + 0.5 * sin(t * 1.5 + seed * 20), glance = 0.38 * sin(it * 0.31) * smooth(0.1, 0.6, sin(it * 0.19 + 2)) + 0.12 * sin(it * 0.53);
  const spd = clamp(speed / 1.3, 0.6, 1.5);
  // pelvis: low at double support, high over the standing leg; turns and drops with the swinging leg
  const yawP = -0.085 * cos(a) * w, rollP = 0.045 * sin(a) * g.sway * w + 0.055 * ws * idle;
  const drop = (0.030 + 0.012 * (spd - 1)) * k;
  p.hips.set((0.020 * sin(a) * g.sway * w + 0.030 * ws * idle) * k, (-drop + 0.019 * k * cos(2 * a - 1.2 * PI)) * w - (0.012 + 0.006 * abs(ws)) * k * idle, 0);
  const fs = [[1, 'L', c, F0], [-1, 'R', (c + 0.5) % 1, F1]];
  const ah = p.rest.footL.y, ballO = p.rest.toeL.z - p.rest.footL.z, heelO = -0.045 * k, ground = [0, 0];
  fs.forEach(([s, sd, cc, F], i) => {
    footPath(cc, L, ah, ballO, heelO, F);
    F.x = p.rest[`foot${sd}`].x * (g.width * w + g.stand * idle);
    const zi = (s * ws > 0 ? -0.01 : 0.045) * k; // the resting leg stands a little ahead
    F.z = p.rest[`foot${sd}`].z * idle + F.z * w + zi * idle + 0.0 * w; F.y = F.y * w + ah * idle; F.th *= w; F.toe *= w;
    if (rise && !plant) { ground[i] = rise(s, F.z, F.x); F.y += ground[i]; }
  });
  if (plant) { // the same walk, on soles that stay where they come down
    const out = 0.6 * (g.out + 0.05 * idle);
    for (const [i, [s, sd, cc, F]] of fs.entries()) {
      footPath(cc, L, ah, ballO, heelO, F);
      const o = { ah, ball: ballO, heel: heelO, w, x: p.rest[`foot${sd}`].x * (g.width * w + 0.92 * idle), z: p.rest[`foot${sd}`].z + (s * g.hip > 0 ? -0.01 : 0.045) * k, out: s * out };
      ground[i] = plant.plant(i, cc, F, o, rise && ((z, x) => rise(s, z, x))); F.y += ground[i];
    }
  } else for (const q of fs) q[3].turn = 0;
  // The body goes over a kerb in the course of a stride. Following the feet's ground, it dropped by a whole kerb in one frame.
  const over = !plant && rise?.under ? rise.under() : null;
  p.hips.y += over ?? min(ground[0], ground[1]) * 0.85 + 0.15 * max(ground[0], ground[1]);
  R[0].setFromEuler(e1.set(0.02 * w, yawP, rollP));
  if (plant || over != null) { // hips sink, softly, until both legs reach their feet
    let need = 0; const u = 0.012;
    const soft = (s, F) => { let y = 0; for (let j = 0; j < 8; j++) for (let i = -2; i < 3; i++) y += rise(s, F.z - 0.28 + 0.08 * j, F.x + 0.09 * i); return y / 40 - ground[s > 0 ? 0 : 1]; }; // the edge under a foot, blurred, or the body still falls with it
    for (const [s, sd, cc, F] of fs) { const A = p.joint(`thigh${sd}`, tgt), dx = A.x - F.x, dz = A.z - F.z, lim = F.y + (over != null ? soft(s, F) : 0) + sqrt(max(0.01, (p.legLen * 0.995) ** 2 - dx * dx - dz * dz)) - A.y; const on = plant || cc < FOOT.S ? 1 : 1 - w * smooth(FOOT.S, FOOT.S + 0.12, cc) * (1 - smooth(0.78, 1, cc)); need = max(need, on * (lim > u ? 0 : lim < -u ? -lim : (u - lim) ** 2 / (4 * u))); } // a foot in the air pulls nobody down
    p.hips.y -= plant ? plant.settle(need) : need;
  }
  for (const [s, sd, , F] of fs) {
    tgt.set(F.x, F.y, F.z);
    const out = (s * (g.out + 0.05 * idle)) + F.turn;
    if (plant) pole.set(sin(out * 0.8), 0, cos(out * 0.8)); else pole.set(out * 0.8, 0, 1);
    p.reach(`thigh${sd}`, `shin${sd}`, `foot${sd}`, tgt, pole);
    R[I[`foot${sd}`]].setFromEuler(e1.set(F.th, out * 0.6 + 0.4 * F.turn, 0, 'YXZ'));
    R[I[`toe${sd}`]].setFromEuler(e1.set(F.toe, out * 0.6 + 0.4 * F.turn, 0, 'YXZ')); e1.order = 'XYZ';
    F.pitch = thighPitch(p, sd);
  }
  let hemF = -max(F0.pitch, F1.pitch) * 0.85, hemB = -min(F0.pitch, F1.pitch) * 0.8;
  if (WALKING && dt > 0) { // the hem comes after the legs: a leg pushes it at once, back it falls on a spring. gust: air from behind (+) or in front (-)
    const h = p.hem ??= new Float64Array([hemF, 0, hemB, 0]), n = Math.ceil(min(dt, 0.1) / 0.02), s = min(dt, 0.1) / n, toF = min(hemF, 0) - 0.10 * max(0, gust), toB = max(hemB, 0) + 0.10 * max(0, -gust);
    for (let i = 0; i < n; i++) { h[1] += (-95 * (h[0] - toF) - 6 * h[1]) * s; h[0] += h[1] * s; h[3] += (-95 * (h[2] - toB) - 6 * h[3]) * s; h[2] += h[3] * s; }
    if (h[0] > hemF) { h[0] = hemF; h[1] = min(0, h[1]); } if (h[2] < hemB) { h[2] = hemB; h[3] = max(0, h[3]); } h[0] = max(h[0], -1.1); h[2] = min(h[2], 0.9);
    hemF = h[0]; hemB = h[2];
  }
  p.world('skirtF', hemF, yawP, rollP * 0.5);
  p.world('skirtB', hemB, yawP, rollP * 0.5);
  // trunk: counter-turn, slight lean, head level and mostly still
  const yawC = 0.09 * cos(a) * w * g.arm, old = p.look === 'elder' ? 1 : 0;
  p.world('spine', g.lean * w + 0.01 + 0.10 * old + g.slump * 0.4, yawP * 0.35 + yawC * 0.3, rollP * 0.2 - 0.05 * ws * idle + g.roll * 0.4);
  p.world('chest', g.lean * 1.5 * w + 0.17 * old + g.slump - 0.012 * breathe, yawC, -0.022 * sin(a) * w - 0.075 * ws * idle + g.roll);
  // under an umbrella the head is up; in the open rain it goes down and in. Now and then a look to the side, a pure function of t
  const nod = g.nod * 0.6 + (hold ? -0.03 : 0.10 * w + 0.03);
  const look = w * (0.42 * (hash(seed, 26) - 0.5) + 0.40 * sin(t * 0.43 + seed * 31) * smooth(0.35, 0.9, sin(t * 0.27 + seed * 17)));
  const wet = WALKING ? (hold ? 0.05 : 0.17) : 0; // on foot, in the rain: heads down, more so without an umbrella
  if (wet) p.world('chest', g.lean * 1.5 * w + 0.17 * old + g.slump - 0.012 * breathe + wet * 0.45, yawC, -0.022 * sin(a) * w - 0.075 * ws * idle + g.roll);
  p.world('neck', wet * 0.9 + nod * 0.5 + 0.10 + 0.12 * old, yawC * 0.4 + glance * 0.4 * idle, -0.02 * ws * idle + g.tilt * 0.4);
  p.world('head', wet * (1.35 - 0.6 * idle * smooth(0.1, 0.6, sin(it * 0.19 + 2))) + nod + 0.012 * cos(2 * a) * w, glance * idle + (hash(seed, 12) - 0.5) * 0.3 * w + look, 0.03 * ws * idle + g.tilt);
  const free = (s) => { // what the hand without the umbrella does: strap, pocket or just swinging
    const act = hash(seed, 22 + (s > 0 ? 1 : 0)), bag = BAG[p.look];
    if (PACK[p.look] && act < 0.42) return 'strap';
    if (bag === s && act < 0.62) return 'bag';
    return POCKET[p.look] && hash(seed, 24) < 0.42 && (hold || s === (hash(seed, 25) < 0.5 ? 1 : -1)) ? 'pocket' : null;
  };
  for (const [s, sd] of fs) {
    p.follow(`clav${sd}`);
    if (hold === s) { p.R[I[`clav${sd}`]].multiply(q2.setFromAxisAngle(v1.set(0, 0, 1), s * (0.05 + 0.08 * hash(seed, 37)))); continue; } // the shoulder under the umbrella rides up
    const act = free(s);
    if (act === 'pocket') {
      const c = p.joint('spine', new THREE.Vector3()).sub(p.rest.spine), kx = p.rest[`thigh${sd}`].x;
      tgt.set(kx * 1.22 + s * 0.012, 0.548 * p.height, 0.030 * k).add(c);
      p.reach(`uarm${sd}`, `farm${sd}`, `hand${sd}`, tgt, pole.set(s * 0.75, 0.1, -1));
      p.aim(`hand${sd}`, `curlA${sd}`, v1.set(-s * 0.05, -1, 0.06));
      curl(p, sd, 0.08, 0.16, 0.0);
      continue;
    }
    if (act) { // round the strap in front of the shoulder
      const c = p.joint('neck', new THREE.Vector3()).sub(p.rest.neck);
      tgt.set(s * (act === 'bag' ? 0.150 : 0.112) * k, (0.735 + 0.02 * hash(seed, 27)) * p.height, (act === 'bag' ? 0.125 : 0.150) * k).add(c);
      grip(p, sd, tgt.clone(), new THREE.Vector3(-s * 0.15, 1, -0.25), new THREE.Vector3(-s * 1, 0.25, 0.10), new THREE.Vector3(s * 0.55, -1, -0.2));
      continue;
    }
    const sw = -s * cos(a + 0.12) * 0.40 * g.arm * (1 + s * g.asym) * w * spd * (load === s ? 0.35 : 1); // opposite the leg of the same side
    const abd = (0.105 + 0.04 * hash(seed, 13)) + (p.look === 'raincoat' || p.look === 'hoodie' ? 0.07 : 0), side = s > 0 ? 1 : 0, fwd = sw + 0.03 + g.hang[side], el = 0.21 + 0.07 * idle + g.el[side] + 0.42 * max(0, sw) + 0.10 * w;
    p.aim(`uarm${sd}`, `farm${sd}`, v1.set(s * abd, -cos(fwd), sin(fwd)));
    p.aim(`farm${sd}`, `hand${sd}`, v1.set(s * (abd * 0.35 - 0.05), -cos(fwd + el), sin(fwd + el)));
    R[I[`hand${sd}`]].copy(R[I[`farm${sd}`]]).premultiply(q2.setFromAxisAngle(X, -0.08));
    { // the palm turns to the thigh, the thumb ahead; forearm and hand share the turn
      const h = p.hand[sd], H = R[I[`hand${sd}`]], f = v1.copy(h.f).applyQuaternion(H), th = v2.copy(h.t).applyQuaternion(H), to = v3.set(-s * 0.25, 0, 1); to.addScaledVector(f, -to.dot(f)).normalize();
      const tw = clamp(atan2(v4.crossVectors(th, to).dot(f), th.dot(to)), -1.5, 1.5) * 0.85; q2.setFromAxisAngle(f, tw * 0.45); R[I[`farm${sd}`]].premultiply(q2); H.premultiply(q2.setFromAxisAngle(f, tw));
      curl(p, sd, 0.16 + 0.32 * hash(seed, 14 + s), 0.38 + 0.30 * hash(seed, 28 + s), 0.10);
    }
  }
  const um = p.umbrella ??= { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), scale: 1 };
  if (hold) {
    const sd = hold > 0 ? 'L' : 'R', H = p.height;
    const ch = p.joint('neck', new THREE.Vector3()).sub(p.rest.neck); // travels with the chest
    if (WALKING) um.pos.set(hold * (0.175 + 0.03 * hash(seed, 16)) * k, (0.622 + 0.02 * hash(seed, 17)) * H, 0.225 * k).add(ch); else um.pos.set(hold * (0.215 + 0.025 * hash(seed, 16)) * k, (0.640 + 0.03 * hash(seed, 17)) * H, 0.205 * k).add(ch);
    // the shaft goes up beside the cheek and back over the shoulder, never across the face; some tip it into the rain
    const up = WALKING ? new THREE.Vector3(-hold * (0.035 + 0.06 * hash(seed, 18)) + 0.006 * sin(a) * w, 1, 0.05 - 0.03 * hash(seed, 19) + 0.010 * cos(2 * a) * w + 0.006 * sin(t * 1.3 + seed * 9)).normalize()
      : new THREE.Vector3(-hold * (0.05 + 0.07 * hash(seed, 18)) + 0.006 * sin(a) * w, 1, -0.20 + 0.16 * hash(seed, 19) + 0.010 * cos(2 * a) * w + 0.006 * sin(t * 1.3 + seed * 9)).normalize();
    um.quat.setFromUnitVectors(v5.set(0, 1, 0), up);
    um.scale = clamp(k, 0.86, 1);
    grip(p, sd, um.pos, up, v5.set(-hold * 0.35, 0.05, 1).clone(), pole.set(hold * 0.55, -1, -0.35).clone());
  }
  return p.flush();
}
function thighPitch(p, sd) { v4.copy(p.rest[`shin${sd}`]).sub(p.rest[`thigh${sd}`]).normalize().applyQuaternion(p.R[p.I[`thigh${sd}`]]); return atan2(v4.z, -v4.y); }

// ---- umbrella -------------------------------------------------------------------------------------------
// Origin at the fist, shaft up +y. Cloth and frame are separate geometries (two materials, two instanced meshes for a whole crowd).
export const UMBRELLA_R = 0.55;
export function umbrellaGeometry({ ribs = 8, apex = 0.80, r = UMBRELLA_R, dome = 0.215, simple = false } = {}) { // simple: the same outline in few facets, for far away
  const rib = (u) => apex - dome * (0.72 * u * u + 0.28 * u ** 4); // the steel bends more towards the tip
  // cloth: hung on the ribs and simulated (sandbox/living/sim_umbrellas.py --browser), so it sags between them and at the rim
  const cloth = new THREE.BufferGeometry(), k = r / SHAPE.r;
  if (simple) {
    const RINGS = 3, m = ribs * 2, P = [], T = [];
    for (let i = 0; i <= RINGS; i++) for (let j = 0; j < m; j++) { const u = i / RINGS, s = j % 2, a = (j / m) * TAU, rr = r * u * (1 - 0.05 * s * u ** 4); P.push(rr * sin(a), rib(u) - 0.04 * s * u * (1.25 - u), rr * cos(a)); }
    for (let i = 0; i < RINGS; i++) for (let j = 0; j < m; j++) { const a = i * m + j, b = i * m + ((j + 1) % m), c = a + m, d = b + m; if (i) T.push(a, c, b); T.push(b, c, d); }
    cloth.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); cloth.setIndex(T);
  } else {
    cloth.setAttribute('position', new THREE.Float32BufferAttribute(SHAPE.position.map((v, i) => (i % 3 === 1 ? v : v * k)), 3));
    cloth.setIndex(SHAPE.index);
  }
  cloth.computeVertexNormals();
  const V = [], Q = [], C = [], tube = (pts, rad, col, n = 6) => {
    const rad_ = (i) => (Array.isArray(rad) ? rad[i] : rad), b0 = V.length / 3;
    pts.forEach((q, i) => {
      const d = v1.copy(pts[min(i + 1, pts.length - 1)]).sub(pts[max(i - 1, 0)]).normalize(), x = v2.crossVectors(d, abs(d.y) > 0.9 ? v4.set(0, 0, 1) : v4.set(0, 1, 0)).normalize(), y = v3.crossVectors(x, d);
      for (let k = 0; k < n; k++) { const a = (k / n) * TAU; V.push(q.x + (x.x * cos(a) + y.x * sin(a)) * rad_(i), q.y + (x.y * cos(a) + y.y * sin(a)) * rad_(i), q.z + (x.z * cos(a) + y.z * sin(a)) * rad_(i)); C.push(...col); }
    });
    for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < n; k++) { const a = b0 + i * n + k, b = b0 + i * n + ((k + 1) % n); Q.push(a, a + n, b, b, a + n, b + n); }
  };
  const pt = (x, y, z) => new THREE.Vector3(x, y, z), steel = [0.42, 0.44, 0.46], black = [0.02, 0.02, 0.022], wood = [0.10, 0.045, 0.02];
  tube([pt(0, -0.07, 0), pt(0, apex + 0.012, 0)], 0.0048, steel, simple ? 3 : 7);
  if (!simple) tube([pt(0, apex - 0.004, 0), pt(0, apex + 0.012, 0), pt(0, apex + 0.05, 0), pt(0, apex + 0.058, 0)], [0.016, 0.009, 0.0045, 0.001], black, 7); // ferrule
  const run = apex - 0.27; // runner
  if (!simple) tube([pt(0, run - 0.03, 0), pt(0, run - 0.028, 0), pt(0, run + 0.012, 0), pt(0, run + 0.014, 0)], [0.005, 0.0105, 0.0105, 0.005], black, 7);
  const hk = []; for (let i = 0, n = simple ? 2 : 8; i <= n; i++) { const a = PI * (i / n); hk.push(pt(0, -0.155 - 0.032 * sin(a), 0.032 - 0.032 * cos(a))); } // curved handle
  tube([pt(0, 0.05, 0), pt(0, 0.045, 0), pt(0, -0.10, 0), ...hk, pt(0, -0.135, 0.064)], [0.006, 0.0115, 0.0115, ...hk.map(() => 0.0115), 0.009], wood, simple ? 3 : 8);
  for (let k = 0; k < ribs && !simple; k++) {
    const a = (k / ribs) * TAU, s = sin(a), c = cos(a), on = (u, dy) => pt(s * r * u, rib(u) + dy, c * r * u);
    tube([on(0.02, -0.007), on(0.35, -0.006), on(0.7, -0.005), on(1.0, -0.003), on(1.022, -0.006)], [0.002, 0.002, 0.0017, 0.0016, 0.0022], steel, 4);
    tube([pt(s * 0.009, run, c * 0.009), on(0.47, -0.008)], 0.0017, steel, 4); // stretcher
  }
  const frame = new THREE.BufferGeometry();
  frame.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); frame.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); frame.setIndex(Q); frame.computeVertexNormals();
  return { cloth, frame };
}
