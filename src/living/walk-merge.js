// Making the walk cheap to draw (walk.html only: the film, the tapes and the export never load this file).
//   mergeForWalk(THREE, { district, views, scene }) -> { cull(camera), hidden(...), stats }
// 1. Everything in the district that never moves is merged by finish. Plain untextured materials go into one mesh whatever their
//    colour, roughness, metalness or glow: those travel with the vertices, so the picture is the same.
// 2. The merged meshes are sorted into clusters of GRID metres. What is out of the picture, behind a row of houses, or in a room and
//    not to be seen through its window from here, is left out of the index: a mesh stays one draw call however much of it shows.
//    The choice holds for AHEAD metres and TURN radians of movement, so nothing ever appears late; then it is made anew.
// 3. Far clusters leave out facets thinner than about half a pixel. Nothing is left out nearer than FINE[0] metres.
import { batchStatic } from './district/batch.js';
import { WIND_GLSL, blow } from './actors/cloth-wind.js';
import { LIVE } from './quality.js';
import { contactShade } from './district/contact-walk.js';
import { grimeOn } from './district/grime-walk.js';

const SPLIT = 1000; // triangles from which a mesh is worth cutting
const AHEAD = 0.45, RISE = 0.1, TURN = 0.12, BLOWN = AHEAD + 0.25; // the last: and what the wind moves
const FINE = [[27, 0.014], [36, 0.02], [50, 0.028], [66, 0.038], [90, 0.052], [130, 0.075], [200, 0.115]]; // beyond [m], facets thinner than [m] are left out: about 0.55 mrad
const PLAIN = ['side', 'fog', 'toneMapped', 'depthTest', 'depthWrite', 'polygonOffset', 'polygonOffsetFactor', 'polygonOffsetUnits', 'envMapIntensity', 'colorWrite'];
const MAPS = ['map', 'emissiveMap', 'alphaMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'bumpMap', 'envMap', 'lightMap', 'aoMap', 'displacementMap'];
const free = (m, names = ['onBeforeCompile', 'customProgramCacheKey']) => !names.some((k) => Object.hasOwn(m, k));

// A material that differs from others of its type only in things a vertex can carry.
export const paintable = (m) => (m.type === 'MeshStandardMaterial' || m.type === 'MeshBasicMaterial') && !m.transparent && m.blending === 1 && m.opacity === 1 && !m.alphaTest && !m.flatShading && !m.wireframe
  && !m.clippingPlanes && m.visible && free(m) && MAPS.every((k) => !m[k]);

const paints = new Map();
function paintMaterial(THREE, key, like, glow) { // one shared material per kind
  if (paints.has(key)) return paints.get(key);
  const basic = like.type === 'MeshBasicMaterial', o = { name: `walk.${basic ? 'flat' : glow ? 'glow' : 'paint'}`, vertexColors: true };
  for (const k of PLAIN) if (like[k] !== undefined) o[k] = like[k];
  const m = basic ? new THREE.MeshBasicMaterial(o) : new THREE.MeshStandardMaterial({ ...o, roughness: 1, metalness: 1 });
  const AIR = ' if (aSurf.z + aSurf.w > 0.0) transformed += bSway(position, aSurf.z, aSurf.w);'; // washing, awnings, lanterns: `sway` of the parts, cloth-wind.js
  if (basic) {
    m.onBeforeCompile = (s) => { blow(s); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aSurf;\n${WIND_GLSL}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${AIR}`); };
    m.customProgramCacheKey = () => 'walk.flat';
  } else {
    m.onBeforeCompile = (s) => { blow(s);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${WIND_GLSL}\nattribute vec4 aSurf; varying vec2 vSurf;${glow ? ' attribute vec3 aGlow; varying vec3 vGlow;' : ''}`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n vSurf = aSurf.xy;${glow ? ' vGlow = aGlow;' : ''}${AIR}`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vSurf;${glow ? ' varying vec3 vGlow;' : ''}`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vSurf.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurf.y;')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${glow ? 'totalEmissiveRadiance += vGlow;' : ''}`);
      grimeOn(THREE, s);
    };
    m.customProgramCacheKey = () => `walk.paint${glow ? '.glow' : ''}`;
  }
  paints.set(key, m); return m;
}
const shines = (m) => !!m.emissive && m.emissiveIntensity * (m.emissive.r + m.emissive.g + m.emissive.b) > 0;

// Merge meshes with paintable materials: list of [mesh, matrix into the target's frame] -> new meshes.
export function paintMerge(THREE, list) {
  const sets = new Map(), out = [], v = new THREE.Vector3(), nm = new THREE.Matrix3();
  for (const e of list) {
    const [o] = e, m = o.material, basic = m.type === 'MeshBasicMaterial', glow = shines(m);
    const kind = [m.type, glow, ...PLAIN.map((k) => m[k])].join(), key = [kind, o.castShadow, !basic && o.receiveShadow, o.renderOrder, o.layers.mask].join('|');
    if (!sets.has(key)) sets.set(key, { kind, basic, glow, like: m, list: [] });
    sets.get(key).list.push(e);
  }
  for (const { kind, basic, glow, like, list: L } of sets.values()) {
    let nv = 0, ni = 0;
    for (const [o] of L) { const g = o.geometry, n = g.attributes.position.count; nv += n; ni += g.index ? g.index.count : n; }
    const P = new Float32Array(nv * 3), N = basic ? null : new Float32Array(nv * 3), C = new Float32Array(nv * 3), S = new Uint8Array(nv * 4), G = glow ? new Float32Array(nv * 3) : null, I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    let av = 0, ai = 0;
    for (const [o, m] of L) {
      const g = o.geometry, A = g.attributes, n = A.position.count, M = o.material, col = M.vertexColors && A.color, flip = m.determinant() < 0; nm.getNormalMatrix(m);
      for (let i = 0; i < n; i++) {
        const q = (av + i) * 3;
        v.fromBufferAttribute(A.position, i).applyMatrix4(m); P[q] = v.x; P[q + 1] = v.y; P[q + 2] = v.z;
        if (N) { v.fromBufferAttribute(A.normal, i).applyMatrix3(nm).normalize(); N[q] = v.x; N[q + 1] = v.y; N[q + 2] = v.z; }
        C[q] = M.color.r * (col ? col.getX(i) : 1); C[q + 1] = M.color.g * (col ? col.getY(i) : 1); C[q + 2] = M.color.b * (col ? col.getZ(i) : 1);
        { const s = (av + i) * 4, w = A.sway ? A.sway.getX(i) : 0; if (!basic) { S[s] = Math.round(M.roughness * 255); S[s + 1] = Math.round(M.metalness * 255); } if (w > 1.5) { S[s + 2] = Math.max(1, Math.round((w - 2) * 255)); S[s + 3] = 255; } /* keeps its shape */ else if (w > 0) S[s + 2] = Math.min(255, Math.round(w * 255)); else if (w < 0) S[s + 3] = Math.min(255, Math.round(-w * 255)); }
        if (G) { G[q] = M.emissive.r * M.emissiveIntensity; G[q + 1] = M.emissive.g * M.emissiveIntensity; G[q + 2] = M.emissive.b * M.emissiveIntensity; }
      }
      const k = g.index ? g.index.count : n;
      for (let i = 0; i < k; i += 3) for (let j = 0; j < 3; j++) { const q = i + (flip ? 2 - j : j); I[ai + i + j] = av + (g.index ? g.index.getX(q) : q); }
      av += n; ai += k;
    }
    const geo = new THREE.BufferGeometry(), put = (k, a, s, norm = false) => geo.setAttribute(k, new THREE.BufferAttribute(a, s, norm));
    put('position', P, 3); if (N) put('normal', N, 3); put('color', C, 3); put('aSurf', S, 4, true); if (G) put('aGlow', G, 3);
    geo.setIndex(new THREE.BufferAttribute(I, 1));
    const f = L[0][0], mesh = new THREE.Mesh(geo, paintMaterial(THREE, kind, like, glow));
    mesh.name = mesh.material.name; mesh.castShadow = f.castShadow; mesh.receiveShadow = f.receiveShadow; mesh.renderOrder = f.renderOrder; mesh.layers.mask = f.layers.mask;
    out.push(mesh);
  }
  return out;
}

const mergeable = (o) => o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && !Array.isArray(o.material) && !o.children.length && !Object.hasOwn(o, 'onBeforeRender') && !o.geometry.morphAttributes.position
  && o.geometry.drawRange.start === 0 && o.geometry.drawRange.count === Infinity && !Object.values(o.geometry.attributes).some((a) => a.isInterleavedBufferAttribute);

// Merge every paintable, still part under `root` into root itself. moving: Set of objects (and so their children) to leave alone.
export function paintUnder(THREE, root, { moving = new Set(), into = root, many = false } = {}) {
  into.updateWorldMatrix(true, false); root.updateMatrixWorld(true);
  const inv = into.matrixWorld.clone().invert(), list = [], whole = [];
  const visit = (o, top) => {
    if (!top && (!o.visible || moving.has(o) || o.userData.moving)) return;
    if (!top && mergeable(o) && paintable(o.material) && (o.geometry.attributes.normal || o.material.type === 'MeshBasicMaterial') && (o.geometry.attributes.color?.itemSize ?? 3) === 3) list.push([o, new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld)]);
    // the same thing in many places (manholes, grates, railings): part of the merged town as well, and so only drawn where it can be seen
    if (!top && many && o.isInstancedMesh && !o.children.length && !Array.isArray(o.material) && !Object.hasOwn(o, 'onBeforeRender') && paintable(o.material) && o.geometry.attributes.normal && !o.geometry.attributes.color && o.count * (o.geometry.index ?? o.geometry.attributes.position).count < 120000) {
      const at = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
      for (let i = 0; i < o.count; i++) { const m = new THREE.Matrix4(); o.getMatrixAt(i, m); let mat = o.material; if (o.instanceColor) { mat = Object.create(mat, { color: { value: mat.color.clone() } }); mat.color.r *= o.instanceColor.getX(i); mat.color.g *= o.instanceColor.getY(i); mat.color.b *= o.instanceColor.getZ(i); }
        list.push([{ geometry: o.geometry, material: mat, castShadow: o.castShadow, receiveShadow: o.receiveShadow, renderOrder: o.renderOrder, layers: o.layers }, m.premultiply(at)]); }
      whole.push(o);
    }
    for (const c of o.children) visit(c);
  };
  visit(root, true);
  const made = paintMerge(THREE, list); for (const o of whole) o.removeFromParent();
  for (const [o] of list) o.removeFromParent?.();
  for (const m of made) { m.matrixAutoUpdate = false; into.add(m); }
  return made;
}

// A box with a material for each side is a draw call for each side: one mesh for each different material instead.
function unstack(THREE, root, moving) {
  const list = []; root.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && Array.isArray(o.material) && o.geometry.index && !o.children.length && !moving.has(o) && !Object.hasOwn(o, 'onBeforeRender')) list.push(o); });
  for (const o of list) {
    for (const mat of new Set(o.material)) {
      const I = o.geometry.groups.filter((g) => o.material[g.materialIndex] === mat).flatMap((g) => Array.from(o.geometry.index.array.subarray(g.start, g.start + g.count))); if (!I.length) continue;
      const used = [...new Set(I)], at = new Map(used.map((v, k) => [v, k])), g = new THREE.BufferGeometry();
      for (const [k, a] of Object.entries(o.geometry.attributes)) { const n = a.itemSize, A = new Float32Array(used.length * n); used.forEach((v, q) => { for (let c = 0; c < n; c++) A[q * n + c] = a.array[v * n + c]; }); g.setAttribute(k, new THREE.BufferAttribute(A, n)); }
      g.setIndex(I.map((v) => at.get(v)));
      const m = new THREE.Mesh(g, mat); for (const k of ['name', 'castShadow', 'receiveShadow', 'renderOrder', 'visible', 'userData']) m[k] = o[k];
      m.position.copy(o.position); m.quaternion.copy(o.quaternion); m.scale.copy(o.scale); m.updateMatrix(); o.parent.add(m);
    }
    o.removeFromParent();
  }
}

// The same shape in fewer triangles, for far away: corners that share a cube of `size` metres (and face the same way) become one.
export function coarse(THREE, g, size) {
  const P = g.attributes.position, N = g.attributes.normal, ids = new Map(), to = new Uint32Array(P.count), I = [], n = g.index ? g.index.count : P.count;
  for (let i = 0; i < P.count; i++) {
    const key = [P.getX(i), P.getY(i), P.getZ(i)].map((v) => Math.round(v / size)).join() + (N ? [N.getX(i), N.getY(i), N.getZ(i)].map((v) => Math.sign(Math.round(v * 0.8))).join() : '');
    if (!ids.has(key)) ids.set(key, i); to[i] = ids.get(key);
  }
  for (let i = 0; i < n; i += 3) {
    const t = [0, 1, 2].map((k) => to[g.index ? g.index.getX(i + k) : i + k]), c = t.map((v) => [P.getX(v), P.getY(v), P.getZ(v)].join());
    if (c[0] !== c[1] && c[1] !== c[2] && c[0] !== c[2]) I.push(...t);
  }
  const out = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(g.attributes)) out.setAttribute(k, a);
  out.setIndex(I); return out;
}

// What the district's own clock moves or recolours: seen by letting it run.
function movers(THREE, district) {
  const objs = [], mats = new Map(), moving = new Set();
  const look = (m) => [m.color?.r, m.color?.g, m.color?.b, m.emissive?.r, m.emissive?.g, m.emissive?.b, m.emissiveIntensity, m.opacity, m.visible, m.map?.offset.x, m.map?.offset.y].join();
  const pose = (o) => { if (o.matrixAutoUpdate) o.updateMatrix(); return o.matrix.elements.join() + o.visible + (o.instanceMatrix?.version ?? '') + Object.values(o.geometry?.attributes ?? {}).map((a) => a.version).join(); };
  district.group.traverse((o) => { objs.push([o, pose(o)]); for (const m of [].concat(o.material ?? [])) if (!mats.has(m)) mats.set(m, look(m)); });
  const live = new Set();
  for (const t of [0.7, 2.9, 11.3, 31.1]) {
    district.update?.(t);
    for (const [m, was] of mats) if (look(m) !== was) live.add(m);
    for (const [o, was] of objs) if (!moving.has(o) && (pose(o) !== was || [].concat(o.material ?? []).some((m) => live.has(m)))) moving.add(o);
  }
  district.update?.(0);
  return moving;
}

// Rooms behind windows and shop fronts (facades.js): which one a triangle belongs to, and whether any of a box in it can be seen
// through the opening. The four walls of a room are solid, so the opening is the only way in.
function roomFinder(rooms) {
  const by = new Map(rooms.map((r, i) => [r.id, i]));
  const inside = (r, x, y, z) => { const a = x - r.x, b = z - r.z, u = a * r.nz - b * r.nx, d = a * r.nx + b * r.nz; return u > r.u0 - 0.03 && u < r.u1 + 0.03 && y > r.y0 - 0.03 && y < r.y1 + 0.03 && d > r.d1 - 0.03 && d < r.d0 + 0.002 && d < r.open[4]; };
  return (id, ax, ay, az, bx, by_, bz, cx, cy, cz) => { const i = by.get(id), r = rooms[i]; return r && inside(r, ax, ay, az) && inside(r, bx, by_, bz) && inside(r, cx, cy, cz) ? i : -1; };
}
// From anywhere within `slack` metres of the eye. b: the box in the world.
function throughOpening(r, b, ex, ey, ez, slack) {
  const [p0, p1, q0, q1, pd] = r.open, a = ex - r.x, c = ez - r.z, eu = a * r.nz - c * r.nx, ed = a * r.nx + c * r.nz;
  if (ed - slack <= pd + 0.02) return true; // in the doorway, or behind the front: no opinion
  let u0 = Infinity, u1 = -Infinity, d0 = Infinity, d1 = -Infinity;
  for (let i = 0; i < 4; i++) { const x = b[i & 1 ? 3 : 0] - r.x, z = b[i & 2 ? 5 : 2] - r.z, u = x * r.nz - z * r.nx, d = x * r.nx + z * r.nz; if (u < u0) u0 = u; if (u > u1) u1 = u; if (d < d0) d0 = d; if (d > d1) d1 = d; }
  if (d1 > pd) d1 = pd; if (d0 > d1) d0 = d1;
  // where the ways from the eye to the box go through the plane of the opening
  let U0 = Infinity, U1 = -Infinity, Y0 = Infinity, Y1 = -Infinity;
  for (const d of [d0, d1]) for (const e of [ed - slack, ed + slack]) {
    const s = (pd - d) / (e - d); // 0 at the opening, 1 at the eye
    U0 = Math.min(U0, u0 + (eu - slack - u0) * s); U1 = Math.max(U1, u1 + (eu + slack - u1) * s);
    Y0 = Math.min(Y0, b[1] + (ey - slack - b[1]) * s); Y1 = Math.max(Y1, b[4] + (ey + slack - b[4]) * s);
  }
  return U1 > p0 && U0 < p1 && Y1 > q0 && Y0 < q1;
}

// A mesh in small clusters of triangles, each with its own box: what cannot be seen is left out of the index the graphics card gets,
// so one draw call shows all that is left of the mesh. A cluster is sorted by which way its facets look: straight along an axis (east, west,
// up, down, south, north), or any way; of a one-sided mesh those that look away from the eye are left out. Within each, thin facets come last (FINE).
const GRID = 4, WIDER = 60, ROOMS = 1.2, SCRAP = 24; // m: side of a cluster in the streets, over the water and in the far city, inside a room; triangles below which it is shared with its neighbours
function clusters(THREE, mesh, room, rooms, { fine = true, front = Infinity } = {}) { // front: triangles after this one are for those who fly
  const g = mesh.geometry, P0 = g.attributes.position, R = g.attributes.room?.array, ix = g.index?.array ?? Uint32Array.from({ length: P0.count }, (_, i) => i), n = ix.length / 3, nv = P0.count, E = mesh.matrixWorld.elements, A = P0.array, W = new Float32Array(nv * 3);
  for (let i = 0; i < nv * 3; i += 3) { const x = A[i], y = A[i + 1], z = A[i + 2]; W[i] = E[0] * x + E[4] * y + E[8] * z + E[12]; W[i + 1] = E[1] * x + E[5] * y + E[9] * z + E[13]; W[i + 2] = E[2] * x + E[6] * y + E[10] * z + E[14]; }
  const ids = new Map(), of = new Uint32Array(n), bin = new Uint8Array(n), oneSided = mesh.material.side === THREE.FrontSide, hand = mesh.matrixWorld.determinant() < 0 ? -1 : 1, wide = [], ofRoom = [], sums = [], L = FINE.length, small = Math.min(1, n / SPLIT); let last = null, li = 0;
  for (let f = 0; f < n; f++) {
    const a = ix[f * 3] * 3, b = ix[f * 3 + 1] * 3, c = ix[f * 3 + 2] * 3, ax = W[a], ay = W[a + 1], az = W[a + 2], bx = W[b], by = W[b + 1], bz = W[b + 2], cx = W[c], cy = W[c + 1], cz = W[c + 2];
    const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az, nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const long = Math.max(ux * ux + uy * uy + uz * uz, vx * vx + vy * vy + vz * vz, (ux - vx) ** 2 + (uy - vy) ** 2 + (uz - vz) ** 2), thin = long ? Math.sqrt((nx * nx + ny * ny + nz * nz) / long) : 0;
    let k = 0; while (k < L && thin >= FINE[k][1]) k++; bin[f] = fine ? L - k : 0; // 0: thick enough for any distance
    if (f >= front) bin[f] = 7 * (L + 1); else if (oneSided || (R && R[ix[f * 3]] % 1)) { const l = Math.sqrt(nx * nx + ny * ny + nz * nz) * 0.999999 * hand, w = nx / l > 1 ? 1 : nx / l < -1 ? 2 : ny / l > 1 ? 3 : ny / l < -1 ? 4 : nz / l > 1 ? 5 : nz / l < -1 ? 6 : 0; bin[f] += w * (L + 1); }
    const mx = (ax + bx + cx) / 3, my = (ay + by + cy) / 3, mz = (az + bz + cz) / 3, r = R ? room(Math.floor(R[ix[f * 3]]), ax, ay, az, bx, by, bz, cx, cy, cz) : -1;
    const near = mx > -84 && mx < 132 && mz > -96 && mz < 120, s = r >= 0 ? ROOMS : near ? GRID : WIDER;
    const key = ((Math.floor(mx / s) + 2048) * 4096 + Math.floor(mz / s) + 2048) * 512 + (Math.floor(my / s) & 511) + (r + 1) * 8589934592 + (near ? 0 : 4398046511104);
    if (key !== last) { last = key; li = ids.get(key); if (li === undefined) { ids.set(key, li = ids.size); wide.push(near); ofRoom.push(r); sums.push([0, mx, mz]); } }
    of[f] = li; sums[li][0]++;
  }
  // scraps go together, each room's own and each neighbourhood's
  const to = new Uint32Array(ids.size), scraps = new Map(), box = [], start = []; let m = 0;
  for (let i = 0; i < to.length; i++) {
    const [k, x, z] = sums[i]; let j = m;
    if (k < SCRAP) { const r = ofRoom[i], q = r >= 0 ? `r${r}` : `${wide[i]}${Math.floor(x / 8 * (wide[i] ? 1 : 0.05))}/${Math.floor(z / 8 * (wide[i] ? 1 : 0.05))}`; if (scraps.has(q)) j = scraps.get(q); else scraps.set(q, m); }
    if (j === m) { box.push([Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]); start.push(ofRoom[i]); m++; } to[i] = j;
  }
  const B = (L + 1) * 8, fill = new Uint32Array(m * B + 1), src = new ix.constructor(n * 3);
  for (let f = 0; f < n; f++) { of[f] = to[of[f]] * B + bin[f]; fill[of[f] + 1]++; }
  for (let i = 0; i < m * B; i++) fill[i + 1] += fill[i];
  const upto = fill.slice();
  for (let f = 0; f < n; f++) {
    const q = fill[of[f]]++ * 3, b = box[Math.floor(of[f] / B)];
    for (let j = 0; j < 3; j++) { const v = src[q + j] = ix[f * 3 + j], x = W[v * 3], y = W[v * 3 + 1], z = W[v * 3 + 2]; if (x < b[0]) b[0] = x; if (x > b[3]) b[3] = x; if (y < b[1]) b[1] = y; if (y > b[4]) b[4] = y; if (z < b[2]) b[2] = z; if (z > b[5]) b[5] = z; }
  }
  const index = new THREE.BufferAttribute(src.slice(), 1); index.setUsage(THREE.DynamicDrawUsage); g.setIndex(index); g.setDrawRange(0, n * 3);
  g.deleteAttribute('room'); mesh.frustumCulled = false;
  const M = L + 1; // ways: where the facets of each way begin and, by fineness, end
  const list = box.map((b, i) => ({ b, room: start[i] < 0 ? null : rooms[start[i]], d: 0, k: 0, n: 0, ways: Array.from({ length: B / M }, (_, w) => w).filter((w) => upto[i * B + w * M + M] > upto[i * B + w * M]).map((w) => ({ w, from: upto[i * B + w * M] * 3, upto: Array.from({ length: M }, (_, k) => upto[i * B + w * M + k + 1] * 3) })) }));
  const blocks = new Map(); // neighbours are asked together first
  for (const c of list) { const { b } = c, x = (b[0] + b[3]) / 2, z = (b[2] + b[5]) / 2, s = x > -84 && x < 132 && z > -96 && z < 120 ? 12 : 200, k = `${s}/${Math.floor(x / s)}/${Math.floor(z / s)}`; let q = blocks.get(k); if (!q) blocks.set(k, q = { b: [...b], list: [], d: 0 }); q.list.push(c); for (let i = 0; i < 3; i++) { q.b[i] = Math.min(q.b[i], b[i]); q.b[i + 3] = Math.max(q.b[i + 3], b[i + 3]); } }
  return { mesh, src, index, list, blocks: [...blocks.values()], tris: n, at: new THREE.Vector4(1e9, 0, 0, 0), q: new THREE.Quaternion() };
}

// The corners of the still town in fewer bytes: a colour in three half floats, a normal in three bytes, each filled up to four, as graphics cards want them.
export function slim(THREE, g) {
  const one = new Float32Array(1), bits = new Uint32Array(one.buffer);
  const half = (v) => { one[0] = v; const b = bits[0] + 0x1000, e = ((b >> 23) & 255) - 112; return e <= 0 ? Math.min(1023, Math.round(Math.max(0, v) * 16777216)) : e > 30 ? 0x7bff : (e << 10) | ((b >> 13) & 1023); }; // colours are never below 0
  for (const [k, A, put] of [['color', Uint16Array, half], ['normal', Int8Array, (v) => Math.round(Math.max(-1, Math.min(1, v)) * 127)]]) {
    const a = g.attributes[k]; if (!a || a.itemSize !== 3 || !(a.array instanceof Float32Array) || a.isInterleavedBufferAttribute || a.usage !== THREE.StaticDrawUsage) continue;
    const n = a.count, to = new A(n * 4); for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) to[i * 4 + c] = put(a.array[i * 3 + c]);
    const b = new THREE.InterleavedBuffer(to, 4); if (k === 'color') b.isFloat16BufferAttribute = true;
    g.setAttribute(k, new THREE.InterleavedBufferAttribute(b, 3, 0, k === 'normal'));
  }
}

// The rows of houses as thin upright slabs inside them: what lies wholly behind one cannot be seen. Rooms and shops are up to
// `room` deep behind the walls, so the slab keeps that far from the fronts. Next houses are joined, up to the lower one's roof.
export function slabsFrom(district, { room = 4, rooms = [] } = {}) {
  const lines = [...(district.lanes ?? []), ...(district.tramTrack ? [district.tramTrack] : [])].flatMap((l) => l.points);
  const rows = new Map();
  for (const { type, center: [x, y, z], half: [hx, hy, hz], rotY } of district.colliders) {
    if (type !== 'box' || rotY || hy < 2.5 || hx < 3.6 || hz < 4.8 || Math.abs(y - hy) > 0.05) continue;
    if (lines.some((p) => Math.abs(p[0] - x) < hx && Math.abs(p[2] - z) < hz)) continue; // a tram drives through it
    const key = z.toFixed(2); if (!rows.has(key)) rows.set(key, []); rows.get(key).push({ x0: x - hx, x1: x + hx, h: 2 * hy, z, hz: Math.max(0.5, hz - room) });
  }
  const out = [];
  for (const row of rows.values()) {
    row.sort((a, b) => a.x0 - b.x0); const seen = new Set();
    for (let i = 0; i < row.length; i++) { // the widest run of houses at least as tall as this one
      let a = i, b = i; const { h, z, hz } = row[i];
      while (a > 0 && row[a - 1].h >= h && row[a].x0 - row[a - 1].x1 < 0.1) a--;
      while (b < row.length - 1 && row[b + 1].h >= h && row[b + 1].x0 - row[b].x1 < 0.1) b++;
      if (seen.has(`${a},${b}`)) continue; seen.add(`${a},${b}`);
      out.push([row[a].x0 + 1, 0, z - hz, row[b].x1 - 1, h - 0.3, z + hz]);
    }
  }
  for (const s of out) for (const { x, z, nx, nz, u0, u1, y0, d1 } of rooms) { // rooms in the end walls, along a side street: the slab ends behind them
    if (Math.abs(nx) < 0.5 || y0 >= s[4]) continue; const p = z - u0 * nx, q = z - u1 * nx; if (Math.max(p, q) < s[2] || Math.min(p, q) > s[5]) continue;
    const back = x + d1 * nx; if (nx > 0 ? back < s[3] && x > s[0] && x > (s[0] + s[3]) / 2 : back > s[0] && x < s[3] && x < (s[0] + s[3]) / 2) s[nx > 0 ? 3 : 0] = back - 0.1 * nx;
  }
  return out.filter((s) => s[3] - s[0] > 1);
}
// eye behind slabs? hidden(x0, y0, z0, x1, y1, z1): true when the whole box is behind one slab (the shadow of a convex thing is convex,
// so eight corners are enough).
export function createHider(slabs, reach = 90, fuse = false) {
  let ex = 1e9, ey = 0, ez = 0, near = [];
  const blocked = (s, x, y, z) => { // does the way from the eye to the point pass through the slab
    let a = 0, b = 1; const dx = x - ex, dy = y - ey, dz = z - ez;
    if (Math.abs(dz) < 1e-9) { if (ez < s[2] || ez > s[5]) return false; } else { let p = (s[2] - ez) / dz, q = (s[5] - ez) / dz; if (p > q) { const t = p; p = q; q = t; } if (p > a) a = p; if (q < b) b = q; if (a > b) return false; }
    if (Math.abs(dx) < 1e-9) { if (ex < s[0] || ex > s[3]) return false; } else { let p = (s[0] - ex) / dx, q = (s[3] - ex) / dx; if (p > q) { const t = p; p = q; q = t; } if (p > a) a = p; if (q < b) b = q; if (a > b) return false; }
    if (Math.abs(dy) < 1e-9) { if (ey > s[4]) return false; } else { let p = (s[1] - 1 - ey) / dy, q = (s[4] - ey) / dy; if (p > q) { const t = p; p = q; q = t; } if (p > a) a = p; if (q < b) b = q; if (a > b) return false; }
    return true;
  };
  const from = (x, y, z) => {
    if (x === ex && y === ey && z === ez) return; ex = x; ey = y; ez = z;
    near = slabs.map((s) => [Math.hypot(Math.max(s[0] - x, 0, x - s[3]), Math.max(s[2] - z, 0, z - s[5])), s]).filter(([d]) => d > 0.05 && d < reach).sort((a, b) => a[0] - b[0]).map((e) => e[1]);
  };
  const hidden = (x0, y0, z0, x1, y1, z1) => {
    for (let i = 0; i < near.length; i++) {
      const s = near[i];
      if (blocked(s, x0, y1, z0) && blocked(s, x1, y1, z1) && blocked(s, x0, y1, z1) && blocked(s, x1, y1, z0) && blocked(s, x0, y0, z0) && blocked(s, x1, y0, z1) && blocked(s, x0, y0, z1) && blocked(s, x1, y0, z0)) return true;
    }
    return false;
  };
  if (!fuse) return { from, hidden, slabs };
  // Several houses side by side hide what no single one does: for each of BINS directions round the eye, the slabs that fill it, with how far
  // off they begin and how high they reach there. A box is hidden when in each direction it takes up some slab stands before it, high enough.
  const BINS = 1024, STEP = 2 * Math.PI / BINS, MOST = 8, far = new Float32Array(BINS * MOST), high = new Float32Array(BINS * MOST), many = new Uint8Array(BINS);
  const span = new Float64Array(2), round = (x0, z0, x1, z1) => { // directions a rectangle takes up, as seen from outside it
    const m = Math.atan2((z0 + z1) / 2 - ez, (x0 + x1) / 2 - ex); let a = 0, b = 0;
    for (let i = 0; i < 4; i++) { let d = Math.atan2((i & 2 ? z1 : z0) - ez, (i & 1 ? x1 : x0) - ex) - m; if (d > Math.PI) d -= 2 * Math.PI; else if (d < -Math.PI) d += 2 * Math.PI; if (d < a) a = d; if (d > b) b = d; }
    span[0] = (m + a) / STEP; span[1] = (m + b) / STEP;
  };
  const enter = (s, k) => { const c = Math.cos(k * STEP), q = Math.sin(k * STEP); let t = 0; if (ex < s[0]) t = Math.max(t, (s[0] - ex) / c); else if (ex > s[3]) t = Math.max(t, (s[3] - ex) / c); if (ez < s[2]) t = Math.max(t, (s[2] - ez) / q); else if (ez > s[5]) t = Math.max(t, (s[5] - ez) / q); return t; };
  return { slabs, hidden: (x0, y0, z0, x1, y1, z1) => {
    const dx = Math.max(x0 - ex, 0, ex - x1), dz = Math.max(z0 - ez, 0, ez - z1), D = Math.sqrt(dx * dx + dz * dz); if (D < 1) return false;
    round(x0, z0, x1, z1); const top = y1 > ey ? (y1 - ey) / D : 0;
    for (let k = Math.floor(span[0]), end = Math.floor(span[1]); k <= end; k++) {
      const q = ((k % BINS) + BINS) % BINS; let ok = false;
      for (let i = q * MOST, e = i + many[q]; i < e; i++) if (far[i] < D && high[i] > top) { ok = true; break; }
      if (!ok) return false;
    }
    return true;
  }, from: (x, y, z) => {
    if (x === ex && y === ey && z === ez) return; from(x, y, z); many.fill(0);
    for (const s of near) {
      if (ey > s[4]) continue; round(s[0], s[2], s[3], s[5]); let k = Math.ceil(span[0]); const end = Math.floor(span[1]); if (k >= end) continue;
      for (let was = enter(s, k); k < end; k++) { const now = enter(s, k + 1), q = ((k % BINS) + BINS) % BINS, f = Math.max(was, now); was = now; if (many[q] < MOST && f > 0.01) { const i = q * MOST + many[q]++; far[i] = f; high[i] = (s[4] - ey) / f; } }
    }
  } };
}

const far3 = (x, y, z) => Math.sqrt(x * x + y * y + z * z); // Math.hypot makes garbage
const still = () => {};
// Moving things merged within themselves; follow: [object, radius, height] hidden as a whole when behind houses.
function mergeActors(THREE, views) {
  const by = (n) => views.find((v) => v.name === n)?.view, follow = [];
  const boats = by('ferry')?.group;
  for (const o of boats?.children ?? []) { paintUnder(THREE, o.children[0]?.children[0]?.children.length ? o.children[0].children[0] : o); follow.push([o, 30, 16]); }
  const signals = by('signals')?.group, lamps = [];
  for (const g of signals?.children ?? []) for (const c of g.children) if (c.material?.emissive?.getHex()) lamps.push(c.material);
  if (lamps.length) { // every lamp of every signal in one mesh whose glow is rewritten when a light changes
    signals.updateMatrixWorld(true);
    const list = [], span = []; let n = 0;
    signals.traverse((c) => { if (c.isMesh && lamps.includes(c.material)) { c.material.emissiveIntensity ||= 1e-6; list.push([c, c.matrixWorld.clone()]); span.push([n, n += c.geometry.attributes.position.count, c.material, -1]); } });
    const [mesh, ...more] = paintMerge(THREE, list);
    if (!more.length && mesh.geometry.attributes.aGlow) {
      for (const [c] of list) c.removeFromParent();
      const a = mesh.geometry.attributes.aGlow; signals.add(mesh);
      follow.sync = () => { for (const s of span) { const m = s[2], k = m.emissiveIntensity; if (k === s[3]) continue; s[3] = k; for (let i = s[0]; i < s[1]; i++) a.setXYZ(i, m.emissive.r * k, m.emissive.g * k, m.emissive.b * k); a.needsUpdate = true; } };
    }
  }
  for (const g of signals?.children ?? []) { if (!g.isGroup) continue; paintUnder(THREE, g, { moving: new Set(g.children.filter((c) => c.material?.emissive?.getHex())) }); follow.push([g, 0.6, 4]); }
  follow.panes = []; for (const v of views) v.view.group?.traverse((o) => { if (o.userData.seenFrom) follow.panes.push(o); });
  return follow;
}
export function mergeForWalk(THREE, { district, views }) {
  const follow = mergeActors(THREE, views), wheel = district.group.getObjectByName('harbour.ferris')?.children[0];
  if (wheel) paintUnder(THREE, wheel);
  const world = district.group; world.updateMatrixWorld(true);
  const moving = movers(THREE, district), before = { meshes: 0 }; world.traverse((o) => { if (o.isMesh) before.meshes++; });
  const shade = contactShade(THREE, { root: world, walkable: district.walkable, skip: (o) => moving.has(o) || o.userData.moving || /ferris|water/.test(o.name) }); // while every thing is still in one piece
  unstack(THREE, world, moving);
  // see-through and special materials stay within their own part of town, so that they are sorted as before
  const own = (o) => moving.has(o) || /ferris|water/.test(o.name) || (o.isMesh && !Array.isArray(o.material) && paintable(o.material));
  for (const g of world.children) if (!g.name.startsWith('place.')) batchStatic(THREE, g, { cell: 1e6, keep: (o) => own(o) || (o.isMesh && [].concat(o.material)[0].transparent) }); // walls with a texture
  for (const g of world.children) if (!g.name.startsWith('place.')) batchStatic(THREE, g, { keep: own });
  paintUnder(THREE, world, { moving, many: true });
  const pieces = [], big = [], rooms = []; world.traverse((o) => { if (o.userData.rooms) rooms.push(...o.userData.rooms); });
  const slabs = slabsFrom(district, { rooms }), room = roomFinder(rooms), people = createHider(slabs, 160, true), traffic = createHider(slabsFrom(district), 160, true), lamps = createHider(slabsFrom(district)), v = new THREE.Vector3(), box = new THREE.Box3();
  // Who is in a shop in the end wall of a house may be seen in there; a tram or a car is never in one, and those houses hide it with their whole width. Lamps (small boxes, asked for by the wet ground) likewise, one house at a time.
  const hider = { slabs, from: (x, y, z) => { people.from(x, y, z); traffic.from(x, y, z); lamps.from(x, y, z); }, hidden: (a, b, c, d, e, f) => (d - a > 3.1 || f - c > 3.1 ? traffic : e - b < 0.9 ? lamps : people).hidden(a, b, c, d, e, f) };
  // hidden behind a slab made smaller all round by AHEAD is hidden behind the slab itself from everywhere within AHEAD of the eye
  const ahead = createHider(slabs.map(([a, b, c, d, e, f]) => [a + AHEAD, b, Math.min(c + AHEAD, (c + f) / 2), d - AHEAD, e - RISE, Math.max(f - AHEAD, (c + f) / 2)]).filter((q) => q[3] > q[0]), 160, true);
  const add = (mesh) => { box.copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld); pieces.push({ mesh, b: [box.min.x, box.min.y, box.min.z, box.max.x, box.max.y, box.max.z], on: true }); };
  const visit = (o) => {
    if (!o.visible || moving.has(o) || o.userData.moving) return;
    if (o.isMesh && !o.isInstancedMesh && o.frustumCulled && o.geometry.attributes.position && !Object.hasOwn(o, 'onBeforeRender')) {
      const g = o.geometry; g.computeBoundingBox();
      const many = !o.children.length && (g.index ?? g.attributes.position).count / 3 >= SPLIT && g.drawRange.count === Infinity && !g.groups.length && !o.material.transparent && g.attributes.position.array instanceof Float32Array && !g.attributes.position.isInterleavedBufferAttribute;
      if (many) big.push(clusters(THREE, o, room, rooms)); else { g.deleteAttribute('room'); add(o); }
      return;
    }
    if (o.isInstancedMesh) { o.frustumCulled = true; o.computeBoundingBox(); o.computeBoundingSphere(); const b = box.copy(o.boundingBox).applyMatrix4(o.matrixWorld); pieces.push({ mesh: o, b: [b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z], on: true }); return; }
    for (const c of [...o.children]) visit(c);
  };
  for (const c of [...world.children]) visit(c);
  // The water is one wide moving sheet: it is drawn when any strip of it can be seen, and only then does harbour.js make waves.
  const water = world.getObjectByName('harbour.water'), strips = [], see = new THREE.Frustum(), pv = new THREE.Matrix4();
  if (water) { water.geometry.computeBoundingBox(); box.copy(water.geometry.boundingBox).applyMatrix4(water.matrixWorld); const w = (box.max.x - box.min.x) / 48; for (let i = 0; i < 48; i++) strips.push(new THREE.Box3(new THREE.Vector3(box.min.x + i * w, box.min.y - 1.5, box.min.z), new THREE.Vector3(box.min.x + (i + 1) * w, box.max.y + 1.5, box.max.z))); }
  // The city across the harbour and the roads beyond the last houses, in clusters too, at any distance with all their facets.
  const towers = world.getObjectByName('harbour.city.towers');
  if (towers) { const near = towers.userData.near; towers.onBeforeRender = THREE.Object3D.prototype.onBeforeRender; towers.geometry.setDrawRange(0, Infinity); big.push(clusters(THREE, towers, room, rooms, { fine: false, front: near / 3 })); }
  world.traverse((o) => { if (/^far\.walk\./.test(o.name)) big.push(clusters(THREE, o, room, rooms, { fine: false })); });
  // Moored boats and flags stir, but stay where they are.
  world.traverse((o) => { if (!moving.has(o) || !o.isMesh || !/sampans|junk|flags/.test(o.name)) return; if (o.isInstancedMesh) o.computeBoundingBox(); else o.geometry.computeBoundingBox(); const b = box.copy(o.isInstancedMesh ? o.boundingBox : o.geometry.boundingBox).applyMatrix4(o.matrixWorld).expandByScalar(2); pieces.push({ mesh: o, b: [b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z], on: true }); });
  if (shade) world.add(shade);
  // The slabs are really there, dark, inside the houses: through a gap over a shop one looks into the dark, not at what is or is not drawn behind the house.
  const core = paintMerge(THREE, slabs.map(([a, b, c, d, e, f]) => [new THREE.Mesh(new THREE.BoxGeometry(d - a, e - b, f - c), new THREE.MeshBasicMaterial({ color: 0x1b2123 })), new THREE.Matrix4().makeTranslation((a + d) / 2, (b + e) / 2, (c + f) / 2)]))[0];
  if (core) { core.name = 'walk.cores'; core.geometry.computeBoundingSphere(); core.matrixAutoUpdate = false; world.add(core); }
  // nothing in here moves: three.js need not walk through it every frame
  const calm = (o) => { if (moving.has(o)) return false; let all = true; for (const c of o.children) if (!calm(c)) all = false; if (all) o.updateMatrixWorld = still; else if (o.matrixAutoUpdate) { o.updateMatrix(); o.matrixAutoUpdate = false; } return all; };
  world.updateMatrixWorld(true); calm(world);

  // One material on plain and on instanced meshes (or with and without a colour for each) sends three.js looking for the right program at every change: a twin for each kind.
  const kinds = new Map();
  for (const root of [world, ...views.map((w) => w.view.group)]) root.traverse((o) => {
    const m = o.material; if (!o.isMesh || !m || Array.isArray(m) || m.isShaderMaterial || moving.has(o)) return;
    const kind = (o.isInstancedMesh ? 1 : 0) + (o.instanceColor ? 2 : 0) + (o.isSkinnedMesh ? 4 : 0); let of = kinds.get(m); if (!of) kinds.set(m, of = new Map([[kind, m]]));
    if (!of.has(kind)) { if (!/^walk\./.test(m.name)) return; const t = m.clone(); for (const k of ['onBeforeCompile', 'customProgramCacheKey']) if (Object.hasOwn(m, k)) t[k] = m[k]; of.set(kind, t); }
    o.material = of.get(kind);
  });

  for (const m of big) slim(THREE, m.mesh.geometry);
  const stats = { before: before.meshes, pieces: pieces.length, clusters: big.reduce((a, m) => a + m.list.length, 0), slabs: slabs.length };
  // Which clusters to draw, and how finely, from here and a little around here: one mesh at a time, so that no frame has much to do.
  let lx = 1e9, ly = 0, lz = 0; const q = new THREE.Quaternion(), lp = new THREE.Matrix4(), S = new Float64Array(24), shown = [];
  let open = strips.map(() => true);
  const inView = (b) => { // the edges of the picture may turn by TURN
    const far = -TURN * far3(Math.max(b[3] - lx, lx - b[0]), Math.max(b[4] - ly, ly - b[1]), Math.max(b[5] - lz, lz - b[2]));
    for (let i = 0; i < 20; i += 4) { const x = S[i], y = S[i + 1], z = S[i + 2]; if (x * b[x > 0 ? 3 : 0] + y * b[y > 0 ? 4 : 1] + z * b[z > 0 ? 5 : 2] + S[i + 3] < far) return false; }
    return true;
  };
  const off = (b) => far3(b[0] > lx ? b[0] - lx : lx > b[3] ? lx - b[3] : 0, b[1] > ly ? b[1] - ly : ly > b[4] ? ly - b[4] : 0, b[2] > lz ? b[2] - lz : lz > b[5] ? lz - b[5] : 0);
  const away = (w, b) => (w === 0 ? false : w === 1 ? lx < b[0] - BLOWN : w === 2 ? lx > b[3] + BLOWN : w === 3 ? ly < b[1] - BLOWN : w === 4 ? ly > b[4] + BLOWN : w === 5 ? lz < b[2] - BLOWN : w === 6 ? lz > b[5] + BLOWN : ly < 12);
  const small = { at: new THREE.Vector4(1e9, 0, 0, 0), q: new THREE.Quaternion() }, parts = [small, ...big]; // what is left whole, and the merged meshes
  const chooseSmall = () => {
    open = strips.map((b) => !ahead.hidden(b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z));
    for (const p of pieces) { const b = p.b, on = !ahead.hidden(b[0], b[1], b[2], b[3], b[4], b[5]); if (on !== p.on) p.mesh.visible = p.on = on; }
  };
  const nearer = (a, b) => a.d - b.d;
  const choose = (m) => {
    shown.length = 0; let at = 0; const to = m.index.array, src = m.src;
    for (const k of m.blocks) { const b = k.b; if (!inView(b) || ahead.hidden(b[0], b[1], b[2], b[3], b[4], b[5])) continue; k.d = off(b); shown.push(k); }
    shown.sort(nearer); // near ones first: they hide the others
    for (const block of shown) for (const c of block.list) {
      const b = c.b; if (!inView(b) || (c.room && !throughOpening(c.room, b, lx, ly, lz, AHEAD)) || ahead.hidden(b[0], b[1], b[2], b[3], b[4], b[5])) continue;
      const d = LIVE.lod * (off(b) - AHEAD); let k = 0; while (k < FINE.length && d >= FINE[k][0]) k++;
      for (const { w, from, upto } of c.ways) { if (away(w, b)) continue; const e = upto[FINE.length - k]; if (e - from < 64) for (let i = from; i < e; i++) to[at++] = src[i]; else { to.set(src.subarray(from, e), at); at += e - from; } }
    }
    m.mesh.visible = at > 0; if (!at) return;
    m.mesh.geometry.drawRange.count = at; m.index.clearUpdateRanges(); m.index.addUpdateRange(0, at); m.index.needsUpdate = true;
  };
  return {
    stats, pieces, clusters: big, hider, moving,
    from(camera) { v.setFromMatrixPosition(camera.matrixWorld); hider.from(v.x, v.y, v.z); },
    // Once a frame, after the camera has moved: which pieces to draw, and how finely. Free while the eye stands still.
    cull(camera) {
      follow.sync?.();
      see.setFromProjectionMatrix(pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      v.setFromMatrixPosition(camera.matrixWorld); hider.from(v.x, v.y, v.z);
      for (const p of follow.panes) p.userData.seenFrom(v); // water on the windows of trams and vans, only close by
      for (const [o, r, h] of follow) { const p = o.children.length && o.children[0].isGroup ? o.children[0].position : null, q = o.position.lengthSq() ? o.position : p ?? o.position; o.visible = !hider.hidden(q.x - r, q.y - 1, q.z - r, q.x + r, q.y + h, q.z + r); }
      q.setFromRotationMatrix(camera.matrixWorld);
      const anew = !lp.equals(camera.projectionMatrix); let ready = false; if (anew) lp.copy(camera.projectionMatrix);
      // how much of its allowance each part has used up: all that are nearly through it, and otherwise the one most in need
      let worst = null, most = 0.6;
      const use = (p) => (anew || p.at.w !== LIVE.lod ? 9 : Math.max(Math.abs(v.y - p.at.y) / RISE, far3(v.x - p.at.x, 0, v.z - p.at.z) / AHEAD, 2 * Math.acos(Math.min(1, Math.abs(q.dot(p.q)))) / TURN)); // two orientations differ by 2 acos |dot|
      const renew = (p) => {
        if (!ready) {
          ready = true; lx = v.x; ly = v.y; lz = v.z; ahead.from(lx, ly, lz);
          for (let i = 0; i < 6; i++) { const e = see.planes[i]; S[i * 4] = e.normal.x; S[i * 4 + 1] = e.normal.y; S[i * 4 + 2] = e.normal.z; S[i * 4 + 3] = e.constant + AHEAD; }
        }
        p.at.set(v.x, v.y, v.z, LIVE.lod); p.q.copy(q); if (p === small) chooseSmall(); else choose(p);
      };
      for (const p of parts) { const u = use(p); if (u > 0.85) renew(p); else if (u > most) { most = u; worst = p; } }
      if (worst && !ready) renew(worst);
      if (water) {
        water.visible = strips.some((b, i) => open[i] && see.intersectsBox(b));
      }
    },
  };
}
