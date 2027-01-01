// harbourfront: the waterfront as a place, z -46..-10 (landing stage to z -90), x -40..80, with closed ends beyond.
//
//   z -12.5..-10   back pavement along the north row (doors, bins, pipes, wall lamps)
//   z -20..-12.5   waterfront road at road level (setts, parked lorry, handcarts, the backs of the food stalls)
//   z -34..-20     promenade (slab, railing and lamp posts are harbour.js): food stall tables, benches, trees, cargo
//   x -38..-14     ferry pier building; its landing stage lies beside the long pier of harbour.js, where the ferry berths, open hall x -30..-22
//   z -80..-50     roofed waiting shed on the pier deck
//   x < -40 / > 80 godown and goods yard / boatyard: the ends of the walkable ground, both with something behind
//
// Kept open: (38,-20) -> (38,-26) -> (-26,-34) -> pier end, 2 m wide (test/place-harbourfront.test.mjs).
// The opening harbour shot looks north over x 20..85 from 7 m up: what stands there is low, see the same test.
// Lamps are not Light objects: lamp() records them, their light is baked into the vertices (`lit`) with a little cool light from
// the sky and the far city, and mirrored in the wet ground as streaks (see place-lanes-kit.js).
// Static geometry is merged per material with vertex colours; motion (boats, steam, bulbs) is closed form in t.
import { waveHeight } from './harbour.js';
import { MOORED } from './harbour-water-walk.js';
import { signText } from './crossing.js';
import { WALKING, SHADED, SHRINK, GLARE, glowBlend, onQuayShop, signFont } from './walking.js';
import { sprays, SPRAY, CUT, BARK_UV, rowOf } from './plants-walk.js';
import { hang } from '../actors/cloth-wind.js';
import { grimeOn } from './grime-walk.js';
import { signScale } from '../quality.js';
import { wetSurface } from './ground.js';
import { PUDDLE_GLSL, WET_NOW } from './wet-streaks.js';
import { buildMast } from './place-harbourfront-mast.js';
import { COAT, coatFace, coatMaps, coatOf, lampSide, shadeGrid, wearCoat } from './place-coats.js';
import { dressPierHall } from './place-harbourfront-hall.js';
import { BOAT_LAMPS, JUNK_LAMPS, buildJunk, buildSampan } from './place-harbourfront-boats.js';
import { buildWaitingRoom } from './place-harbourfront-room.js';
import { fillGodown } from './place-harbourfront-godown.js';
import { PEELED, dressQuay } from './place-harbourfront-dress.js';
import { walkCover } from './place-tramstreet-market.js';
import { NOISE, WEATHER_WALL, bake, streakMesh, warmPeople } from './place-lanes-kit.js';

const SW = 0.15, ROAD = 0.02, ROPE = WALKING ? 0x8f8468 : 0xa08a5c;
const X0 = -40, X1 = 80;

function rng32(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ---------- merged geometry with vertex colours and a transform stack ----------
function makeBatch(THREE, rnd, ao = true, lamps = []) {
  const tpl = {
    box: new THREE.BoxGeometry(1, 1, 1), plane: new THREE.PlaneGeometry(1, 1),
    cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 6), cylF: new THREE.CylinderGeometry(0.5, 0.5, 1, WALKING ? 24 : 11), top: new THREE.CylinderGeometry(0.5, 0.5, 1, 26),
    tub: new THREE.CylinderGeometry(0.5, 0.38, 1, WALKING ? 20 : 8, 1, true), rod: new THREE.CylinderGeometry(0.5, 0.5, 1, 4, 1, true),
    cone: new THREE.ConeGeometry(0.5, 1, WALKING ? 18 : 7), roof4: new THREE.ConeGeometry(Math.SQRT1_2, 1, 4).rotateY(Math.PI / 4),
    ...(WALKING ? { ballR: new THREE.SphereGeometry(0.5, 14, 9) } : {}), // a lit bulb at the rail is looked at from close by
    ball: new THREE.SphereGeometry(0.5, WALKING ? 12 : 7, WALKING ? 8 : 5), ring: new THREE.TorusGeometry(0.5, 0.11, 4, 10),
    wheel: new THREE.TorusGeometry(0.5, 0.04, 3, 16), pole: new THREE.CylinderGeometry(0.5, 0.5, 1, WALKING ? 12 : 6, 1, true),
    ballS: new THREE.SphereGeometry(0.5, WALKING ? 9 : 5, WALKING ? 6 : 3), ringS: new THREE.TorusGeometry(0.5, 0.11, 3, 8), cylS: new THREE.CylinderGeometry(0.5, 0.5, 1, WALKING ? 9 : 5), // hand-sized things
    hood: new THREE.CylinderGeometry(0.5, 0.5, 1, 9, 1, true, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2),
    disc: new THREE.CircleGeometry(0.5, 18),
    prism: (() => { // gable roof: ridge along x, unit box footprint
      const s = new THREE.Shape(); s.moveTo(-0.5, 0); s.lineTo(0.5, 0); s.lineTo(0, 1); s.closePath();
      return new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5).rotateY(Math.PI / 2);
    })(),
  };
  for (const k in tpl) if (tpl[k].index) tpl[k] = tpl[k].toNonIndexed();
  const cut = new Map(); // boxes and planes in pieces, so that baked light has vertices to live on
  const pieces = (kind, mat, sx, sy, sz) => {
    if (!mat.userData.lit || (kind !== 'box' && kind !== 'plane')) return tpl[kind];
    const px = m.elements[12], pz = m.elements[14], near = mat.userData.coat && ((px > -39 && px < -12 && pz > -47 && pz < -31) || (px > -2 && px < 28 && pz > -28 && pz < -18)); // where walkers stand among the things
    const d = kind === 'box' ? [sx, sy, sz] : [sx, sy], big = [...d].sort((a, b) => b - a), c = big[1] > 0.5 ? (mat.userData.fine ?? (near ? 0.7 : WALKING && !mat.userData.coat && ao ? 1.7 : WALKING && ao && sy < 1.2 ? 1.6 : 2.5)) : near ? 1.2 : 9, far = Math.abs(o.position.x - 20) > 63 ? 2.2 : 1;
    const n = d.map((v) => Math.min(110, Math.max(1, Math.round(v / c / far))));
    if (n.every((v) => v === 1)) return tpl[kind];
    const id = kind + n.join(); if (!cut.has(id)) cut.set(id, (kind === 'box' ? new THREE.BoxGeometry(1, 1, 1, ...n) : new THREE.PlaneGeometry(1, 1, ...n)).toNonIndexed());
    return cut.get(id);
  };
  const kinds = new Map(); let things = 0;
  const coatId = (hex, kind, mat, s) => { const d = [s.x, s.y, kind === 'plane' ? 0 : s.z].sort((a, b) => b - a), id = `${hex}${kind}${mat.name}${d[1] > 0.32}${d[1] > 0.4}`; if (!kinds.has(id)) kinds.set(id, coatOf(THREE, hex, mat.name === 'metal', kind === 'plane' ? 'box' : /ball/.test(kind) ? 'ball' : kind === 'box' ? 'box' : 'round', d)); return (next ?? kinds.get(id)) + 0.02 + 0.96 * ((++things * 0.618034) % 1); };
  let next = null; // the coat asked for by coated()
  let line = null; // height of the line that cloth is hanging from: it moves with the wind (actors/cloth-wind.js)
  const zones = []; // shade of the solids where a walker stands among them: [grid, x0, x1, z0, z1]
  const buckets = new Map(), stack = [new THREE.Matrix4()], yaws = [0];
  const o = new THREE.Object3D(), m = new THREE.Matrix4(), c = new THREE.Color(), v = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3();
  function put(kind, mat, hex, gain, metres, uvRect) {
    o.updateMatrix(); m.multiplyMatrices(stack.at(-1), o.matrix);
    const T = pieces(kind, mat, o.scale.x, o.scale.y, o.scale.z), g = T.clone().applyMatrix4(m), n = g.attributes.position.count, col = new Float32Array(n * 3), p = g.attributes.position, uv = g.attributes.uv;
    c.set(hex); const j = gain * (mat.userData.flat ? 1 : 0.92 + rnd() * 0.16);
    for (let i = 0; i < n; i++) {
      const s = ao && !mat.userData.flat ? j * (0.6 + 0.4 * Math.min(1, Math.max(0, p.getY(i) - 0.02) / 0.9)) : j;
      col[i * 3] = c.r * s; col[i * 3 + 1] = c.g * s; col[i * 3 + 2] = c.b * s;
    }
    if (metres) { // texture repeats per metre on every face
      const [w, h, d] = o.scale.toArray(), span = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
      for (let i = 0; i < n; i++) { const N = T.attributes.normal, [a, b] = kind === 'box' ? span[Math.abs(N.getX(i)) > 0.5 ? 0 : Math.abs(N.getY(i)) > 0.5 ? 2 : 4] : [w, h]; uv.setXY(i, uv.getX(i) * a / metres, uv.getY(i) * b / metres); }
    }
    if (mat.userData.coat) coatFace(g, T, kind === 'plane' ? 'sheet' : kind === 'box' ? 'box' : /ball/.test(kind) ? 'ball' : /ring|wheel|free|prism|hood/.test(kind) ? null : 'round', o.scale.x, o.scale.y, o.scale.z, coatId(hex, kind, mat, o.scale));
    if (uvRect) for (let i = 0; i < n; i++) uv.setXY(i, uvRect[0] + uv.getX(i) * uvRect[2], uvRect[1] + uv.getY(i) * uvRect[3]);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    if (line !== null) { const q = new Float32Array(n); for (let i = 0; i < n; i++) q[i] = Math.max(0, line - p.getY(i)); g.setAttribute('sway', new THREE.BufferAttribute(q, 1)); }
    if (!buckets.has(mat)) buckets.set(mat, []);
    buckets.get(mat).push(g);
  }
  const add = (kind, mat, hex, x, y, z, sx, sy, sz, ry = 0, rx = 0, rz = 0, gain = 1, uvRect = null) => {
    if (WALKING && /^ballS?$/.test(kind) && /glow/.test(mat.name)) kind = 'ballR'; else if (tpl[`${kind}S`] && Math.max(sx, sy, sz) < (kind === 'ring' ? 0.55 : 0.36)) kind += 'S';
    o.position.set(x, y, z); o.rotation.set(rx, ry, rz, 'YXZ'); o.scale.set(sx, sy, sz);
    put(kind, mat, hex, gain, mat.userData.metres, uvRect);
  };
  return {
    add,
    hung(y, fn) { const was = line; line = WALKING ? y : null; fn(); line = was; },
    coated(kind, fn) { const was = next; next = WALKING ? kind : null; fn(); next = was; },
    shadeIn(lo, hi, size) { const tris = []; for (const [mat, gs] of buckets) if (mat.userData.lit && mat.name !== 'leaf') for (const g of gs) tris.push([g.attributes.position.array, null]); zones.push([shadeGrid(tris, size, lo, hi), lo[0], hi[0], lo[2], hi[2], hi[1]]); },
    // round bar between two points
    bar(mat, hex, a, b, r, gain = 1) {
      dir.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const len = dir.length();
      o.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
      o.quaternion.setFromUnitVectors(up, dir.normalize()); o.scale.set(r * 2, len, r * 2);
      const was = next; if (WALKING && hex === ROPE) next = COAT.rope; put('rod', mat, hex, gain); next = was;
    },
    // free-hand triangles: pts [[x,y,z]*3n]
    tris(mat, hex, pts, gain = 1) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts.flat()), 3));
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(pts.flatMap(([x, y, z]) => [(x + z) / 3, y / 3])), 2));
      g.computeVertexNormals(); tpl.free = g;
      o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1);
      put('free', mat, hex, gain);
    },
    // Walking: a smooth sheet from fn(u, v) -> [x, y, z], seen from the side u x v points to. coat: what it is made of (COAT), su x sv: its size in
    // metres along u and v (sv >= 100: closed round v), shade(u, v): how light, uv(u, v): where on the texture (rect: a region of it)
    skin(mat, hex, nu, nv, fn, { coat = 0, su = 1, sv = 1, gain = 1, flip = false, shade = null, uv = null, rect = null } = {}) {
      const e = 0.004, k = flip ? -1 : 1, P = [], N = [], U = [], F = [], G = [], grid = [];
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, w = j / nv, a = fn(u - e, w), b = fn(u + e, w), c = fn(u, w - e), d = fn(u, w + e), p = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], q = [d[0] - c[0], d[1] - c[1], d[2] - c[2]], n = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], l = (Math.hypot(...n) || 1) * k; grid.push([fn(u, w), n.map((x) => x / l), uv ? uv(u, w) : [u, w], [u * su, w * (sv > 99 ? sv - 100 : sv) + (sv > 99 ? 50 : 0), su, sv], shade ? shade(u, w) : 1]); }
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, d = a + nu + 1, c = d + 1; for (const g of flip ? [a, c, b, a, d, c] : [a, b, c, a, c, d]) { const [p, n, t, f, s] = grid[g]; P.push(...p); N.push(...n); U.push(...t); F.push(...f); G.push(s); } }
      const g = new THREE.BufferGeometry(); for (const [n, a, s] of [['position', P, 3], ['normal', N, 3], ['uv', U, 2]]) g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(a), s)); tpl.free = g;
      o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1); put('free', mat, hex, gain, 0, rect);
      const made = buckets.get(mat).at(-1).attributes; for (let i = 0; i < G.length * 3; i++) made.color.array[i] *= G[(i / 3) | 0];
      if (mat.userData.coat && coat) { made.face.array.set(F); made.coat.array.fill(coat + 0.02 + 0.96 * ((++things * 0.618034) % 1)); }
    },
    at(x, y, z, ry, fn) {
      o.position.set(x, y, z); o.rotation.set(0, ry, 0); o.scale.set(1, 1, 1); o.updateMatrix();
      stack.push(stack.at(-1).clone().multiply(o.matrix)); yaws.push(yaws.at(-1) + ry);
      fn(); stack.pop(); yaws.pop();
    },
    world: (x, y, z) => v.set(x, y, z).applyMatrix4(stack.at(-1)).toArray(),
    yaw: () => yaws.at(-1),
    geometry(mat) {
      const geos = buckets.get(mat) ?? [], out = new THREE.BufferGeometry();
      for (const [k, size] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]]) {
        const arr = new Float32Array(geos.reduce((n, g) => n + g.attributes[k].array.length, 0));
        let off = 0;
        for (const g of geos) { arr.set(g.attributes[k].array, off); off += g.attributes[k].array.length; }
        out.setAttribute(k, new THREE.BufferAttribute(arr, size));
      }
      if (geos.some((g) => g.attributes.sway)) { const q = new Float32Array(out.attributes.position.count); let at = 0; for (const g of geos) { if (g.attributes.sway) q.set(g.attributes.sway.array, at); at += g.attributes.position.count; } out.setAttribute('sway', new THREE.BufferAttribute(q, 1)); }
      if (mat.userData.lit) { // lamps, then the night itself: a cool sky from above, the lights of the other shore from the north
        const N = out.attributes.normal.array, L = bake({ p: out.attributes.position.array, n: N }, lamps, mat.side === THREE.DoubleSide, 14), steep = WALKING && ao && !mat.userData.fine; // on foot the light falls off quicker away from a lamp; the ground does so in its shader
        for (let i = 0; i < L.length; i += 3) { const u = 0.5 + 0.5 * N[i + 1], c = Math.max(0, -N[i + 2]); const top = Math.max(L[i], L[i + 1], L[i + 2]), q = steep ? Math.min(1, Math.max(0, (top - 0.06) / 0.8)) : 0, fall = steep ? 0.54 + 0.90 * q * q * (3 - 2 * q) : 1, k = fall / (1 + 0.3 * top * fall); L[i] *= k; L[i + 1] *= k; L[i + 2] *= k; L[i] += 0.018 + 0.05 * u + 0.03 * c; L[i + 1] += 0.024 + 0.066 * u + 0.036 * c; L[i + 2] += 0.03 + 0.085 * u + 0.042 * c; }
        if (mat.userData.coat) { const f = new Float32Array(L.length / 3 * 4), q = new Float32Array(L.length / 3); let at = 0; for (const g of geos) { f.set(g.attributes.face.array, at * 4); q.set(g.attributes.coat.array, at); at += q.length ? g.attributes.coat.count : 0; } out.setAttribute('face', new THREE.BufferAttribute(f, 4)); out.setAttribute('coat', new THREE.BufferAttribute(q, 1)); }
        if (mat.userData.coat || zones.length) { const D = lampSide(out.attributes.position.array, N, lamps, zones, L, out.attributes.color.array, mat.userData.coat, mat.side === THREE.DoubleSide); if (mat.userData.coat) out.setAttribute('lampDir', new THREE.BufferAttribute(D, 3)); }
        out.setAttribute('lit', new THREE.BufferAttribute(L, 3));
      }
      if (WALKING && ao) { // undersides below a walker's knee are never seen
        const p = out.attributes.position.array, n = out.attributes.normal.array, keep = []; for (let i = 0; i < p.length; i += 9) if (!(n[i + 1] < -0.98 && n[i + 4] < -0.98 && n[i + 7] < -0.98 && Math.max(p[i + 1], p[i + 4], p[i + 7]) < 1)) keep.push(i / 3);
        for (const k of Object.keys(out.attributes)) { const a = out.attributes[k], w = 3 * a.itemSize, b = new Float32Array(keep.length * w); keep.forEach((v, i) => b.set(a.array.subarray(v * a.itemSize, v * a.itemSize + w), i * w)); out.setAttribute(k, new THREE.BufferAttribute(b, a.itemSize)); }
      }
      out.computeBoundingSphere(); out.computeBoundingBox();
      geos.forEach((g) => g.dispose());
      return out;
    },
    flush(parent, prefix) {
      for (const mat of buckets.keys()) {
        const mesh = new THREE.Mesh(this.geometry(mat), mat); mesh.name = `${prefix}.${mat.name}`;
        mesh.matrixAutoUpdate = false; parent.add(mesh);
        if (mat.userData.dress) mesh.onBeforeRender = mat.userData.dress;
        if (WALKING && mat.name === 'leaf') mesh.userData.passThrough = true; // a branch over the edge stops nobody, its planter does
      }
      buckets.clear();
    },
  };
}

// ---------- textures (browser only; the node build keeps plain colours) ----------
const HAS_DOM = typeof document !== 'undefined';
function canvasTex(THREE, S, draw, { srgb = true, repeat = true } = {}) {
  if (!HAS_DOM) return null;
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  draw(cv.getContext('2d'), S);
  const t = new THREE.CanvasTexture(cv); if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 16; return t;
}
const speckle = (c, S, r, n, a) => { for (let i = 0; i < n; i++) { const g = Math.floor(60 + r() * 180); c.fillStyle = `rgba(${g},${g},${g},${a})`; const s = 1 + r() * 3; c.fillRect(r() * S, r() * S, s, s); } };
const blotch = (c, S, r, n, rgb, a, size) => {
  for (let i = 0; i < n; i++) {
    const x = r() * S, y = r() * S, q = S * size * (0.4 + r());
    for (const [ox, oy] of [[0, 0], [S, 0], [-S, 0], [0, S], [0, -S]]) { // tile seamlessly
      const g = c.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, q);
      g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(0.6, `rgba(${rgb},${a * 0.7})`); g.addColorStop(1, `rgba(${rgb},0)`);
      c.fillStyle = g; c.fillRect(x + ox - q, y + oy - q, 2 * q, 2 * q);
    }
  }
};
// blocks in running bond: nx x ny over the tile
const bond = (nx, ny, joint, lo, hi, joints = 0.05) => (c, S, r) => {
  c.fillStyle = joint; c.fillRect(0, 0, S, S);
  const w = S / nx, h = S / ny, j = Math.max(1.2, h * joints);
  for (let y = 0; y < ny; y++) for (let x = -1; x < nx; x++) {
    const g = Math.floor(lo + r() * (hi - lo)), ox = (y % 2) * w / 2;
    c.fillStyle = `rgb(${g},${g},${g - 4})`;
    for (const dx of x < 0 ? [] : [0, -S]) c.fillRect(x * w + ox + j + dx, y * h + j, w - 2 * j, h - 2 * j);
  }
};
const hex = (n) => `#${n.toString(16).padStart(6, '0')}`;

export function buildDistrict(THREE, { seed = 1723 } = {}) {
  const group = new THREE.Group(); group.name = 'place.harbourfront';
  const rnd = rng32(seed + 401), trnd = rng32(seed + 402);
  const lights = [], streaks = []; // [x, y, z, r, g, b, range], [x, y, z, width, r, g, b]
  const B = makeBatch(THREE, rnd, true, lights);

  // ---------- materials ----------
  const std = (name, o, metres, wet, afloat = false) => {
    const old = SHADED && !wet && !afloat && /^(matte|metal|plaster|brick|plank)$/.test(name); // on foot: splashed dark at the foot, runs, grain
    const m = new THREE.MeshStandardMaterial({ name, color: 0xffffff, vertexColors: true, roughness: 0.85, metalness: 0.05, ...o }); if (metres) m.userData.metres = metres;
    const worn = name === 'plaster' || name === 'brick', coats = WALKING && (name === 'matte' || name === 'metal') ? coatMaps(THREE) : null; m.userData.lit = true; if (WALKING && (name === 'matte' || name === 'metal')) m.userData.coat = true; if (wet) m.userData.fine = 1.35;
    m.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 lit;\nvarying vec3 vLit;\nvarying vec3 vWp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLit = lit; vWp = (modelMatrix * vec4(position, 1.0)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vLit;\nvarying vec3 vWp;${wet || worn ? `\n${NOISE}\nfloat wetAt;` : ''}`).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>' + (coats ? '' : '\ntotalEmissiveRadiance += diffuseColor.rgb * vLit;') + (wet ? `
        { vec3 V = normalize(cameraPosition - vWp); vec2 rip = vec2(vn(vWp.xz * vec2(7.0, 3.0)), vn(vWp.xz * vec2(5.0, 9.0) + 4.0)) - 0.5; rip /= 1.0 + 0.05 * distance(cameraPosition, vWp); // the far shore and the sky, mirrored in the wet stone
          vec3 R = normalize(vec3(-V.x + rip.x * 0.05, V.y + rip.y * 0.05, -V.z)); float el = max(R.y, 0.0), az = R.x / max(-R.z, 0.08), north = smoothstep(0.02, 0.3, -R.z);
          float col = vn(vec2(az * 26.0, 2.0)) * 0.6 + vn(vec2(az * 71.0, 5.0)) * 0.4, k = 0.04 + 0.96 * pow(1.0 - V.y, 5.0);
          vec3 city = mix(vec3(1.0, 0.66, 0.34), vec3(0.42, 0.66, 0.8), smoothstep(0.35, 0.65, vn(vec2(az * 9.0, 9.0)))) * smoothstep(0.5, 0.85, col) * exp(-5.5 * el) * north * 0.75;
          totalEmissiveRadiance += (city + vec3(0.05, 0.075, 0.1) * (0.45 + 0.9 * exp(-4.0 * el) * north)) * k * (0.22 + 0.78 * wetAt); }` : ''));
      if (worn) s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>\n${WEATHER_WALL}${WALKING && name === 'plaster' ? PEELED : ''}`);
      if (wet) s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n{ float d1 = vn(vWp.xz * 0.45 + 11.0), d2 = vn(vWp.xz * 2.7), d3 = vn(vWp.xz * 14.0); diffuseColor.rgb *= 0.52 + 0.5 * d1 + 0.2 * d2 + 0.14 * d3; }');
      if (wet) s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nwetAt = smoothstep(0.42, 0.66, vn(vWp.xz * vec2(0.55, 0.8)) * 0.7 + vn(vWp.xz * 2.3) * 0.3); roughnessFactor = mix(0.68, 0.42, wetAt); diffuseColor.rgb *= mix(1.0, 0.68, wetAt);');
      if (coats) wearCoat(s, coats, 'vLit');
      if (coats && SHADED) hang(s); // washing on the boats
      if (old) { grimeOn(THREE, s, { wall: name === 'plaster' || name === 'brick' }); // what lies flat in the paving (lids, grates, joints) is as dirty as it was
        s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', 'vec3 swept = diffuseColor.rgb;\n#include <normal_fragment_maps>').replace('#include <emissivemap_fragment>', 'diffuseColor.rgb = mix(diffuseColor.rgb, swept, 0.9 * step(0.9, vGrimeN.y) * smoothstep(0.10, 0.05, vGrime.w));\n#include <emissivemap_fragment>'); }
    };
    m.customProgramCacheKey = () => `harbourfront.lit${coats ? '.coat' : ''}${wet ? '.wet' : worn ? '.worn' : ''}${WALKING ? name === 'plaster' : ''}${old ? '.old' : ''}`;
    return m;
  };
  // Walking: the crossing's own wet surfaces (ground.js: relief, roughness, standing water, a mirrored night) under this
  // place's baked lamp light, and more of that light, so a walker sees where they walk.
  const wetGround = (name, kind) => {
    const m = new THREE.MeshStandardMaterial({ name, color: 0xffffff, vertexColors: true, roughness: 0.85, metalness: 0, envMapIntensity: 0.12, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    Object.assign(m.userData, { metres: kind === 'setts' ? 1.6 : 2.4, lit: true, fine: 1.35 });
    let T = null; // textures are made on the first drawn frame, as in ground.js
    m.userData.dress = () => { if (T) return; T = wetSurface(THREE, kind); Object.assign(m, { map: T.map, normalMap: T.normalMap, roughnessMap: T.roughnessMap, envMap: T.env, needsUpdate: true }); };
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uMacro = { value: T?.macro ?? null }; sh.uniforms.uLow = WET_NOW.uLow;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 lit;\nvarying vec3 vLit;\nvarying vec3 vWp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLit = lit; vWp = (modelMatrix * vec4(position, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vLit;\nvarying vec3 vWp;\nuniform sampler2D uMacro;\n${NOISE}${PUDDLE_GLSL}`)
        .replace('#include <map_fragment>', `#include <map_fragment>
          vec3 gA = texture2D(uMacro, vWp.xz / 21.0).rgb, gB = texture2D(uMacro, vWp.zx / 6.7 + 0.37).rgb;
          float indoor = step(vWp.z, -34.2) * step(-30.0, vWp.x) * step(vWp.x, -14.0), wetAt = 0.0, damp = 0.0; { vec2 pool = puddle(vWp.xz, 0.0) * (1.0 - indoor); wetAt = pool.x; damp = pool.y; } float gWater = wetAt;
          float eyeD = distance(cameraPosition, vWp), nearG = 1.0 - smoothstep(9.0, 32.0, eyeD), seam = 0.0;
          #ifdef USE_MAP
          { vec2 pv = vMapUv * vec2(${kind === 'setts' ? '8.0' : '6.0'}, 12.0); pv.x += mod(floor(pv.y), 2.0) * 0.5; vec2 id = floor(pv), fp = fract(pv); float h1 = vh(id), h2 = vh(id + 17.0); // every paver its own tone, some replaced
            float tone = mix(0.7, 1.2, h1) * (h2 > 0.94 ? 0.55 : h2 < 0.04 ? 1.35 : 1.0); diffuseColor.rgb *= mix(1.0, tone, 0.35 + 0.65 * nearG);
            float edge = min(min(fp.x, 1.0 - fp.x) * ${kind === 'setts' ? '0.2, min(fp.y, 1.0 - fp.y) * 0.133' : '0.4, min(fp.y, 1.0 - fp.y) * 0.2'}); // moss and grit in the joints, where nobody walks
            seam = (1.0 - smoothstep(0.004, 0.016, edge)) * nearG; float moss = (1.0 - smoothstep(0.006, 0.02 + 0.012 * h2, edge)) * smoothstep(0.46, 0.66, vn(vWp.xz * 0.33 + 30.0)) * nearG * (1.0 - indoor); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.035, 0.06, 0.022), moss * 0.85); }
          #endif
          ${kind === 'setts' ? '' : `{ float w1 = -24.7 + 0.8 * sin(vWp.x * 0.09) + 0.25 * sin(vWp.x * 0.31), w2 = w1 - 1.45, tr = min(abs(vWp.z - w1), abs(vWp.z - w2)); // where the delivery carts and the lorry roll
            diffuseColor.rgb *= 1.0 - 0.22 * (1.0 - smoothstep(0.05, 0.13, tr)) * smoothstep(0.35, 0.6, vn(vWp.xz * vec2(0.5, 1.0))) * (1.0 - indoor); }`}
          diffuseColor.rgb *= (0.88 + 0.24 * gB.g) * (0.9 + 0.2 * gA.g) * mix(1.0, mix(0.84, 0.64, damp), 1.0 - indoor) * (1.0 - 0.12 * wetAt) * 0.36; diffuseColor.rgb *= vec3(1.1, 1.0, 0.86) * mix(0.92, 0.78, smoothstep(0.35, 0.65, gA.b * 0.45 + gB.r * 0.55)); // soaked stone is dark; a puddle is only where it mirrors sharper, as on the streets (ground.js)`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(mix(roughnessFactor * (0.8 + 0.4 * gB.b) * mix(1.2, 1.0, damp), 0.95, 0.7 * seam), 0.32, wetAt); // grit in the joints does not shine')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n { float pix = fwidth(vWp.x) + fwidth(vWp.z); normal = normalize(mix(normal, nonPerturbedNormal, max(0.80 * wetAt, max(0.45 * seam, 0.85 * smoothstep(0.012, 0.05, pix))))); } // a joint finer than a pixel would only sparkle')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          { float lk = max(vLit.r, max(vLit.g, vLit.b)); totalEmissiveRadiance += diffuseColor.rgb * vLit * (0.45 + 2.0 * smoothstep(0.12, 0.7, lk)); vec3 V = normalize(cameraPosition - vWp), Nw = inverseTransformDirection(normal, viewMatrix);
            // The far shore and the sky, mirrored: long soft streaks towards the eye. The ripples draw a light out along the line of sight and hardly
            // move it across, and its place on the shore is an angle: divided by the way north it ran into thin jagged lines wherever one looks along the quay.
            vec2 gaze = V.xz / max(length(V.xz), 1e-3), wide = vec2(-gaze.y, gaze.x); float pix = fwidth(vWp.x) + fwidth(vWp.z);
            vec2 rip = mix(vec2(vn(vWp.xz * vec2(2.3, 1.7)), vn(vWp.xz * vec2(1.9, 2.9) + 4.0)) - 0.5, vec2(0.0), smoothstep(0.10, 0.30, pix)) * 0.09 + Nw.xz * 0.34 * (1.0 - wetAt);
            rip = gaze * dot(rip, gaze) + wide * dot(rip, wide) * 0.22;
            vec3 R = normalize(vec3(-V.x + rip.x, V.y, -V.z + rip.y)); float el = max(V.y + dot(rip, gaze) * 0.6, 0.0), phi = atan(R.x, -R.z), north = smoothstep(0.02, 0.45, -R.z) * (1.0 - indoor), fp = fwidth(phi);
            float col = mix(vn(vec2(phi * 13.0 + 40.0, 2.0)), 0.5, smoothstep(0.02, 0.06, fp)) * 0.62 + mix(vn(vec2(phi * 34.0 + 90.0, 5.0)), 0.5, smoothstep(0.008, 0.025, fp)) * 0.38;
            vec3 Nf = normalize(mix(vec3(0.0, 1.0, 0.0), Nw, 0.35 * (1.0 - wetAt))); float k = 0.04 + 0.96 * pow(1.0 - clamp(dot(V, Nf), 0.0, 1.0), 5.0);
            vec3 city = mix(vec3(1.0, 0.66, 0.34), vec3(0.42, 0.66, 0.8), smoothstep(0.35, 0.65, vn(vec2(phi * 6.0 + 20.0, 9.0)))) * smoothstep(0.44, 0.80, col) * exp(-5.5 * el) * north * 0.8 * (0.45 + 1.1 * vn(vWp.xz * vec2(0.9, 0.7) + 8.0));
            totalEmissiveRadiance += (city + vec3(0.05, 0.062, 0.076) * (0.5 + 0.7 * exp(-4.0 * el) * north) + vLit * 0.25) * k * (0.13 + 0.29 * wetAt); }`); // only where water stands, and dim: no pale sheet
    };
    m.customProgramCacheKey = () => `harbourfront.ground.walk.${kind}`; return m;
  };
  const ground = (name, metres, draw) => SHADED ? wetGround(name, name === 'setts' ? 'setts' : 'paving') : std(name, {
    map: canvasTex(THREE, 1024, (c, S) => { draw(c, S, trnd); speckle(c, S, trnd, 5000, 0.07); blotch(c, S, trnd, 12, '40,46,48', 0.12, 0.16); }),
    roughness: 0.6, metalness: 0.02, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
  }, metres, true);
  const M = {
    matte: std('matte', {}),
    metal: std('metal', { roughness: 0.42, metalness: 0.55 }),
    wall: std('plaster', { map: canvasTex(THREE, 512, (c, S) => {
      c.fillStyle = '#e4e4e0'; c.fillRect(0, 0, S, S); speckle(c, S, trnd, 2500, 0.1);
    }) }, 4),
    brick: std('brick', { map: canvasTex(THREE, 512, (c, S) => { bond(8, 24, '#57534c', 150, 192, 0.07)(c, S, trnd); }) }, 2),
    plank: std('plank', { map: canvasTex(THREE, 512, (c, S) => {
      for (let i = 0; i < 10; i++) { const g = Math.floor(135 + trnd() * 95); c.fillStyle = `rgb(${g},${g - 4},${g - 10})`; c.fillRect(i * S / 10, 0, S / 10, S); c.fillStyle = 'rgba(10,8,6,0.85)'; c.fillRect(i * S / 10, 0, 3, S); }
      for (let i = 0; i < 260; i++) { c.fillStyle = `rgba(30,22,14,${0.08 + trnd() * 0.2})`; c.fillRect(trnd() * S, trnd() * S, 1.5, 30 + trnd() * 160); }
    }) }, 1.6),
    flags: ground('flags', 6, bond(6, 10, '#4a4d4d', 148, 186, 0.02)),
    setts: ground('setts', 3, bond(12, 20, '#1d2123', 85, 165)),
    leaf: std('leaf', { side: THREE.DoubleSide, alphaTest: HAS_DOM ? (WALKING ? CUT : 0.5) : 0, map: WALKING ? sprays(THREE) : canvasTex(THREE, 128, (c, S) => {
      c.clearRect(0, 0, S, S);
      for (let i = 0; i < 46; i++) { const g = Math.floor(120 + trnd() * 120), a = trnd() * 6.28, q = Math.sqrt(trnd()) * S * 0.4; c.fillStyle = `rgb(${g},${g},${g})`; c.beginPath(); c.ellipse(S / 2 + Math.cos(a) * q, S / 2 + Math.sin(a) * q, 11, 4.5, trnd() * 3.14, 0, 6.28); c.fill(); }
    }, { repeat: false }) }),
    glow: new THREE.MeshBasicMaterial({ name: 'glow', vertexColors: true }),
    sign: new THREE.MeshBasicMaterial({ name: 'sign', vertexColors: true }),
    pool: new THREE.MeshBasicMaterial({ name: 'pool', vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -8 }),
  };
  const card = (at) => canvasTex(THREE, 64, (c, S) => {
    const g = c.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    for (let i = 0; i <= 16; i++) { const r = i / 16, a = at(r); g.addColorStop(r, `rgba(255,255,255,${a})`); }
    c.fillStyle = g; c.fillRect(0, 0, S, S);
  }, { repeat: false });
  const radial = card((r) => Math.exp(-3 * r * r) * (1 - r * r) ** 2);
  M.pool.map = radial; if (!radial) { M.pool.opacity = 0; }
  for (const k of ['glow', 'sign', 'pool']) M[k].userData.flat = true;

  // ---------- one atlas for every painted sign, dial and lit window ----------
  const ATLAS = 2048, regions = new Map(), jobs = [];
  let ax = 0, ay = 0, ah = 0;
  function region(name, w, h, draw) {
    if (ax + w > ATLAS) { ax = 0; ay += ah + 4; ah = 0; }
    const r = [ax / ATLAS, 1 - (ay + h) / ATLAS, w / ATLAS, h / ATLAS];
    jobs.push([ax, ay, w, h, draw]); regions.set(name, r); ax += w + 4; ah = Math.max(ah, h);
    return r;
  }
  const FACE = '"WingKeeSign","Noto Sans CJK HK","Noto Sans CJK TC","PingFang TC",sans-serif', CREAM = '#efe2c0', GREEN = '#1d4a3c', DARK = '#1a1612';
  region('pier', 1200, 170, (c, w, h) => { // name of the pier over the entrance
    c.fillStyle = GREEN; c.fillRect(0, 0, w, h); c.strokeStyle = CREAM; c.lineWidth = 6; c.strokeRect(9, 9, w - 18, h - 18);
    c.fillStyle = CREAM; c.textBaseline = 'middle'; c.textAlign = 'left';
    c.font = '700 112px "WingKeeSign","Noto Sans CJK HK","Noto Sans CJK TC","PingFang HK","Microsoft JhengHei",sans-serif'; c.fillText('渡輪碼頭', 60, h * 0.53);
    c.font = '700 92px Georgia,"DejaVu Serif",serif'; c.fillText('FERRY PIER', 580, h * 0.54);
  });
  const two = (name, zh, en, fg, bg, w = 440, h = 170) => region(name, w, h, signText(zh, fg, bg, false, en));
  two('tickets', '船票', 'TICKETS', CREAM, '#5b2017'); two('waiting', '候船室', 'WAITING ROOM', CREAM, GREEN);
  if (WALKING) for (let k = 0; k < 6; k++) region(`mag${k}`, 96, 124, (c, w, h) => walkCover(c, w, h, k * 2 + (k > 3 ? 1 : 0))); // the paper stand's magazines and papers
  if (WALKING) region('buoy', 300, 300, (c, w) => { // the pier's life ring: white canvas, red quarters, its name round it
    c.fillStyle = '#d9d4c2'; c.fillRect(0, 0, w, w); c.translate(w / 2, w / 2); const R = w * 0.375, T = w * 0.24; c.lineWidth = T; c.strokeStyle = '#a83222';
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; c.beginPath(); c.arc(0, 0, R, a - 0.25, a + 0.25); c.stroke(); } c.strokeStyle = 'rgba(60,40,24,0.55)'; c.lineWidth = 2; for (let i = 0; i < 4; i++) for (const s of [-0.25, 0.25]) { const a = i * Math.PI / 2 + Math.PI / 4 + s; c.beginPath(); c.moveTo(Math.cos(a) * (R - T), Math.sin(a) * (R - T)); c.lineTo(Math.cos(a) * (R + T), Math.sin(a) * (R + T)); c.stroke(); }
    c.fillStyle = '#1b2a30'; c.textAlign = 'center'; c.textBaseline = 'middle';
    const word = (t, mid, px, step, turn, f) => { c.font = `700 ${px}px ${f}`; [...t].forEach((ch, i) => { const a = mid + (i - (t.length - 1) / 2) * step * turn; c.save(); c.rotate(a); c.translate(0, turn > 0 ? -R : R); c.fillText(ch, 0, 0); c.restore(); }); };
    word('渡輪碼頭', 0, 30, 0.265, 1, FACE); word('FERRY PIER', 0, 21, 0.125, -1, 'Georgia,serif');
    for (let k = 0; k < 160; k++) { const a = k * 2.4, r = R + ((k * 37) % 60 - 30) * w / 300; c.fillStyle = `rgba(${k % 4 ? '70,58,40' : '235,230,215'},${0.06 + (k * 7 % 10) / 60})`; c.fillRect(Math.cos(a) * r, Math.sin(a) * r, 2 + (k * 13) % 14, 1 + (k * 5) % 6); }
  });
  two('godown', '永泰貨倉', 'WING TAI GODOWN', '#d9cfae', '#23302f', 700, 190); two('boatyard', '海安船廠', 'HOI ON BOATYARD', '#d9cfae', '#2b2a24', 700, 190);
  two('noentry', '貨場重地', 'NO THROUGH ROAD', '#1a1612', '#c9b57a', 440, 180);
  region('stallA', 520, 120, signText('海記麵家', '#f6e7b8', '#7a1f16', false)); region('stallB', 520, 120, signText('廣記燒臘', '#7a1f16', '#e6c46a', false)); region('stallC', 520, 120, signText('大安涼茶', '#f0ead0', '#205244', false));
  region('papers', 260, 90, signText('書報', '#efe2c0', '#24435a', false));
  ['生油蠔菜', '新米白飯', '大蝦雲吞', '香茶咖啡'].forEach((s, i) => region(`menu${i}`, 70, 260, signText(s, i % 2 ? '#7a1f16' : '#201812', i % 2 ? '#e8d9ae' : '#d8a53e', true)));
  region('clock', 256, 256, (c, w) => {
    c.fillStyle = '#10100e'; c.fillRect(0, 0, w, w); c.fillStyle = '#f7eccb'; c.beginPath(); c.arc(w / 2, w / 2, w * 0.47, 0, 6.3); c.fill();
    c.strokeStyle = '#1a1612'; c.fillStyle = '#1a1612';
    for (let i = 0; i < 60; i++) { const a = i * Math.PI / 30, r0 = i % 5 ? 0.42 : 0.36; c.lineWidth = i % 5 ? 2 : 8; c.beginPath(); c.moveTo(w / 2 + Math.sin(a) * w * r0, w / 2 - Math.cos(a) * w * r0); c.lineTo(w / 2 + Math.sin(a) * w * 0.44, w / 2 - Math.cos(a) * w * 0.44); c.stroke(); }
    const hand = (a, l, lw) => { c.lineWidth = lw; c.beginPath(); c.moveTo(w / 2 - Math.sin(a) * 14, w / 2 + Math.cos(a) * 14); c.lineTo(w / 2 + Math.sin(a) * l * w, w / 2 - Math.cos(a) * l * w); c.stroke(); };
    hand((9 + 40 / 60) * Math.PI / 6, 0.23, WALKING ? 20 : 13); hand(40 * Math.PI / 30, 0.36, WALKING ? 13 : 8); // twenty to ten
  });
  region('fares', 300, 380, (c, w, h) => {
    c.fillStyle = '#1c2a26'; c.fillRect(0, 0, w, h); c.fillStyle = CREAM; c.textAlign = 'center'; c.font = '700 44px "WingKeeSign","PingFang HK","Noto Sans CJK HK",sans-serif'; c.fillText('船期 TIMES', w / 2, 56);
    c.font = '28px "DejaVu Sans Mono",monospace'; for (let i = 0; i < 8; i++) { c.globalAlpha = 0.9; c.fillText(`${6 + i * 2}.${i % 2 ? '45' : '10'}   ${i % 3 ? '10c' : '20c'}`, w / 2, 112 + i * 34); }
    c.globalAlpha = 1; c.strokeStyle = CREAM; c.lineWidth = 4; c.strokeRect(6, 6, w - 12, h - 12);
  });
  const lit = (name, w, h, top, base, draw) => region(name, w, h, (c) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, top); g.addColorStop(1, base); c.fillStyle = g; c.fillRect(0, 0, w, h); draw(c, w, h); });
  const head = (c, x, y, s) => { c.beginPath(); c.arc(x, y, s, 0, 6.3); c.fill(); c.beginPath(); c.ellipse(x, y + s * 3, s * 2, s * 2.2, 0, Math.PI, 0); c.fill(); c.fillRect(x - s * 2, y + s * 3, s * 4, s * 3); };
  const panes = (c, w, h, nx, ny, lw = 7) => { c.fillStyle = '#1b211e'; for (let i = 0; i <= nx; i++) c.fillRect(i * w / nx - lw / 2, 0, lw, h); for (let i = 0; i <= ny; i++) c.fillRect(0, i * h / ny - lw / 2, w, lw); };
  // someone behind glass: hair, a bit of cheek, collar, coat; soft edges, no icons
  const sitter = (c, x, y, k, coat, hair = '#1f1814', skin = '#a8764e', turn = 0) => {
    c.fillStyle = skin; c.fillRect(x - k * 0.36, y + k * 0.5, k * 0.72, k * 0.8);
    c.fillStyle = coat; c.beginPath(); c.moveTo(x - k * 2.0, y + k * 6); c.bezierCurveTo(x - k * 2.3, y + k * 2.2, x - k * 1.9, y + k * 1.5, x - k * 0.6, y + k * 1.0); c.lineTo(x + k * 0.6, y + k * 1.0); c.bezierCurveTo(x + k * 1.9, y + k * 1.5, x + k * 2.3, y + k * 2.2, x + k * 2.0, y + k * 6); c.fill();
    const s = c.createLinearGradient(0, y + k, 0, y + k * 4); s.addColorStop(0, 'rgba(255,206,130,0.2)'); s.addColorStop(0.4, 'rgba(255,206,130,0)'); s.addColorStop(1, 'rgba(8,8,8,0.5)'); c.fillStyle = s; c.fill();
    c.fillStyle = skin; c.beginPath(); c.ellipse(x + turn * k * 0.22, y + k * 0.05, k * 0.8, k * 0.95, 0, 0, 6.3); c.fill();
    c.fillStyle = hair; c.beginPath(); c.ellipse(x - turn * k * 0.16, y - k * 0.12, k * (turn ? 0.82 : 0.9), k * (turn ? 0.84 : 1.0), 0, 0, 6.3); c.fill();
  };
  lit('hall', 512, 360, '#b98f55', '#4a341d', (c, w, h) => { // waiting room seen through its windows
    const lampAt = (x, y, q) => { const g = c.createRadialGradient(x, y, 0, x, y, q); g.addColorStop(0, 'rgba(255,246,214,0.95)'); g.addColorStop(0.12, 'rgba(255,232,180,0.6)'); g.addColorStop(1, 'rgba(255,220,150,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h); };
    c.fillStyle = 'rgba(44,72,60,0.8)'; c.fillRect(0, h * 0.56, w, h * 0.44); c.fillStyle = 'rgba(30,40,34,0.9)'; c.fillRect(0, h * 0.555, w, 4);
    c.fillStyle = '#3a2a1c'; c.fillRect(178, 72, 104, 82); c.fillStyle = '#dcc79a'; c.fillRect(184, 78, 92, 70); c.fillStyle = 'rgba(60,46,32,0.8)'; for (let i = 0; i < 6; i++) { c.fillRect(192, 88 + i * 9.5, 44, 3); c.fillRect(246, 88 + i * 9.5, 20, 3); } // times board
    c.fillStyle = '#5a3d24'; c.fillRect(352, 40, 92, 220); c.fillStyle = '#8a6238'; c.fillRect(360, 48, 76, 206); c.fillStyle = 'rgba(255,226,160,0.6)'; c.fillRect(368, 60, 60, 74); // a door with a glazed top
    lampAt(96, 34, 150); lampAt(318, 30, 170);
    c.fillStyle = '#4b321d'; c.fillRect(0, h * 0.8, w, 13); c.fillRect(0, h * 0.9, w, 12);
    sitter(c, 58, 196, 25, '#26363c'); sitter(c, 140, 210, 23, '#54332a', '#1a1210', '#8d6040', 1); sitter(c, 300, 204, 24, '#3d4134', '#4e4a44', '#85593a', -1); sitter(c, 458, 194, 26, '#2a2d36', '#120e0c');
    const g = c.createLinearGradient(0, h * 0.6, 0, h); g.addColorStop(0, 'rgba(18,16,12,0)'); g.addColorStop(1, 'rgba(18,16,12,0.65)'); c.fillStyle = g; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(210,225,220,0.07)'; c.beginPath(); c.moveTo(w * 0.1, 0); c.lineTo(w * 0.34, 0); c.lineTo(w * 0.1, h); c.lineTo(0, h); c.lineTo(0, h * 0.4); c.fill();
    panes(c, w, h, 6, 4, 6);
  });
  lit('booth', 260, 220, '#f4dda2', '#b98f4e', (c, w, h) => { c.fillStyle = '#6b5232'; c.fillRect(0, 30, w, 10); c.fillRect(20, 40, 60, 46); c.fillStyle = '#231c17'; sitter(c, w * 0.55, h * 0.36, 23, '#39505a'); c.fillStyle = 'rgba(25,28,26,0.9)'; for (let i = 0; i < 9; i++) c.fillRect(8 + i * 31, 0, 5, h * 0.72); c.fillRect(0, h * 0.72, w, 8); });
  lit('win', 128, 160, '#e9c684', '#94703f', (c, w, h) => { c.fillStyle = 'rgba(80,60,36,0.6)'; c.fillRect(0, 0, w, h * 0.3); c.fillRect(w * 0.76, 0, w * 0.24, h); panes(c, w, h, 2, 3, 6); });
  lit('winCool', 128, 160, '#8fb0a4', '#3f5a54', (c, w, h) => { c.fillStyle = '#22302e'; c.fillRect(18, 90, 40, 60); panes(c, w, h, 2, 3, 6); });
  lit('winDark', 128, 160, '#26343a', '#10181b', (c, w, h) => panes(c, w, h, 2, 3, 6));
  if (WALKING) { // printed matter for the hall, at a size one can read
    const line = (c, s, x, y, px, col, f = FACE, al = 'center') => { c.fillStyle = col; c.font = `700 ${px}px ${f}`; c.textAlign = al; c.textBaseline = 'middle'; c.fillText(s, x, y); }, old = (c, w, h) => { c.fillStyle = 'rgba(120,88,40,0.2)'; c.fillRect(0, 0, w, h); for (let k = 0; k < 90; k++) { c.fillStyle = `rgba(${k % 3 ? '52,38,22' : '232,220,190'},${0.05 + (k * 7 % 10) / 70})`; c.fillRect((k * 131) % w, (k * 77) % h, 2 + (k * 13) % 26, 1 + (k * 5) % 5); } c.strokeStyle = 'rgba(30,22,14,0.28)'; c.lineWidth = 1.4; for (const q of [0.5]) { c.beginPath(); c.moveTo(0, h * q); c.lineTo(w, h * q + 2); c.moveTo(w * q, 0); c.lineTo(w * q - 1, h); c.stroke(); } };
    lit('hatch', 248, 176, '#f0c682', '#7a5028', (c, w, h) => { // the cook's side seen through the serving hatch: two shelves of bowls and jars, a cloth on a line
      c.fillStyle = 'rgba(74,48,24,0.85)'; for (const y of [70, 128]) c.fillRect(0, y, w, 7);
      for (let i = 0; i < 5; i++) { const x = 16 + i * 46; c.fillStyle = 'rgba(232,226,208,0.9)'; for (let q = 0; q < 2 + (i % 3); q++) { c.beginPath(); c.ellipse(x + 12, 66 - q * 8, 17, 6, 0, 0, Math.PI); c.fill(); }
        c.fillStyle = ['#6e3a1c', '#3c5c34', '#8a6a24', '#5a2a1c', '#33504c'][i]; c.fillRect(x + 4, 128 - 26 - (i % 2) * 10, 24, 26 + (i % 2) * 10); c.fillStyle = 'rgba(30,18,10,0.8)'; c.fillRect(x + 7, 128 - 31 - (i % 2) * 10, 18, 6); c.fillStyle = 'rgba(255,240,200,0.35)'; c.fillRect(x + 8, 128 - 22, 4, 16); }
      c.fillStyle = 'rgba(206,196,170,0.9)'; c.fillRect(150, 135, 44, 30); c.fillStyle = 'rgba(120,40,28,0.8)'; c.fillRect(150, 146, 44, 5);
      const g = c.createRadialGradient(64, 8, 0, 64, 8, 110); g.addColorStop(0, 'rgba(255,246,214,0.85)'); g.addColorStop(1, 'rgba(255,230,170,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    });
    region('hallMap', 420, 300, (c, w, h) => { c.fillStyle = '#d6c79c'; c.fillRect(0, 0, w, h); c.fillStyle = '#7fa09a'; c.fillRect(14, 48, w - 28, h - 62); c.fillStyle = '#cdb983'; for (const [y0, s] of [[48, 1], [h - 14, -1]]) { c.beginPath(); c.moveTo(14, y0); for (let x = 14; x <= w - 14; x += 7) c.lineTo(x, y0 + s * (52 + 15 * Math.sin(x * 0.031 + s) + 7 * Math.sin(x * 0.11))); c.lineTo(w - 14, y0); c.fill(); c.strokeStyle = '#5a4a2c'; c.lineWidth = 1.5; c.stroke(); } c.setLineDash([7, 5]); c.lineWidth = 3; for (const [a, b, col] of [[96, 130, '#8a2418'], [230, 190, '#24435a'], [330, 372, '#8a2418']]) { c.strokeStyle = col; c.beginPath(); c.moveTo(a, 118); c.quadraticCurveTo((a + b) / 2 + 22, 160, b, 214); c.stroke(); c.setLineDash([]); for (const [x, y] of [[a, 116], [b, 216]]) { c.fillStyle = col; c.beginPath(); c.arc(x, y, 5, 0, 7); c.fill(); } c.setLineDash([7, 5]); } c.setLineDash([]); line(c, '渡海輪船', w / 2, 25, 25, '#2a2016'); line(c, 'HARBOUR FERRY ROUTES', w / 2, 168, 15, '#26383a', 'Georgia,serif'); old(c, w, h); });
    region('hallShip', 260, 370, (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, 240); g.addColorStop(0, '#25465a'); g.addColorStop(0.6, '#c98d56'); g.addColorStop(1, '#e6c98a'); c.fillStyle = '#ddcfa6'; c.fillRect(0, 0, w, h); c.fillStyle = g; c.fillRect(14, 14, w - 28, 236); c.fillStyle = '#22566a'; c.fillRect(14, 196, w - 28, 54); c.fillStyle = '#141a1c'; c.beginPath(); c.moveTo(40, 150); c.lineTo(224, 128); c.lineTo(200, 210); c.lineTo(66, 214); c.fill(); c.fillStyle = '#8a2418'; c.beginPath(); c.moveTo(63, 200); c.lineTo(204, 196); c.lineTo(200, 210); c.lineTo(66, 214); c.fill(); c.fillStyle = '#e8dcba'; c.beginPath(); c.moveTo(74, 144); c.lineTo(196, 130); c.lineTo(192, 98); c.lineTo(84, 106); c.fill(); c.fillStyle = '#2a3a40'; for (let k = 0; k < 9; k++) { c.fillRect(88 + k * 11.5, 112 - k * 0.8, 6, 7); c.fillRect(84 + k * 12, 128 - k * 1.3, 6, 7); } for (const x of [112, 152]) { c.fillStyle = '#a83420'; c.beginPath(); c.moveTo(x, 102); c.lineTo(x + 24, 99); c.lineTo(x + 20, 50); c.lineTo(x + 2, 52); c.fill(); c.fillStyle = '#14181a'; c.fillRect(x + 2, 49, 19, 11); } c.strokeStyle = '#e8dcba'; c.lineWidth = 3; for (let k = 0; k < 5; k++) { c.beginPath(); c.moveTo(20 + k * 10, 218 + k * 7); c.lineTo(236 - k * 14, 216 + k * 7); c.globalAlpha = 0.35; c.stroke(); c.globalAlpha = 1; } line(c, '海國輪', w / 2, 284, 52, '#8a2418'); line(c, 'TO THE ISLANDS', w / 2, 326, 21, '#1f3a44', 'Georgia,serif'); line(c, 'EVERY SUNDAY · 9 A.M.', w / 2, 350, 13, '#1f3a44', 'Georgia,serif'); old(c, w, h); });
    region('hallTea', 260, 370, (c, w, h) => { c.fillStyle = '#7e2a1c'; c.fillRect(0, 0, w, h); c.fillStyle = '#e2c678'; c.fillRect(16, 16, w - 32, h - 32); c.fillStyle = '#1f4f48'; c.beginPath(); c.ellipse(w / 2, 142, 92, 108, 0, 0, 7); c.fill(); c.fillStyle = '#e9dcb4'; c.beginPath(); c.moveTo(74, 152); c.lineTo(186, 152); c.quadraticCurveTo(178, 216, 130, 218); c.quadraticCurveTo(82, 216, 74, 152); c.fill(); c.lineWidth = 9; c.strokeStyle = '#e9dcb4'; c.beginPath(); c.arc(190, 174, 17, -1.4, 1.6); c.stroke(); c.fillStyle = '#8a4a20'; c.beginPath(); c.ellipse(130, 153, 54, 10, 0, 0, 7); c.fill(); c.strokeStyle = 'rgba(240,230,200,0.75)'; c.lineWidth = 5; for (const x of [108, 132, 156]) { c.beginPath(); c.moveTo(x, 134); c.bezierCurveTo(x - 16, 112, x + 16, 96, x, 66); c.stroke(); } line(c, '蓮香茶', w / 2, 284, 56, '#7e2a1c'); line(c, 'A CUP FOR THE CROSSING', w / 2, 328, 15, '#2a2016', 'Georgia,serif'); old(c, w, h); });
    region('hallRules', 200, 280, (c, w, h) => { c.fillStyle = '#e0d6b6'; c.fillRect(0, 0, w, h); c.strokeStyle = '#24443c'; c.lineWidth = 5; c.strokeRect(8, 8, w - 16, h - 16); c.fillStyle = '#24443c'; c.fillRect(8, 8, w - 16, 46); line(c, '輪船處', w / 2, 32, 29, '#efe4c0'); line(c, 'NOTICE TO PASSENGERS', w / 2, 72, 13, '#1f2a28', 'Georgia,serif'); for (let k = 0; k < 11; k++) { c.fillStyle = 'rgba(34,34,30,0.75)'; for (let x = 22, n = 0; x < (k % 4 === 3 ? 110 : 172); n++) { const l = 5 + ((k * 31 + n * 17) % 5) * 3; c.fillRect(x, 92 + k * 14.5, l, 4.5); x += l + 3.5; } } c.strokeStyle = '#8a2418'; c.lineWidth = 3; c.beginPath(); c.arc(146, 240, 19, 0, 7); c.stroke(); line(c, '輪', 146, 241, 20, '#8a2418'); old(c, w, h); });
    region('gateNo', 130, 90, (c, w, h) => { c.fillStyle = '#efe6cc'; c.fillRect(0, 0, w, h); c.strokeStyle = '#8a2418'; c.lineWidth = 6; c.strokeRect(5, 5, w - 10, h - 10); line(c, '票一毫', w / 2, 32, 34, '#8a2418'); line(c, '10 CENTS', w / 2, 68, 17, '#1f2a28', 'Georgia,serif'); });
  }
  region('poster0', 150, 210, WALKING ? (c, w, h) => { // a harbour lithograph: low sun over the hills, a junk under battened sails
    c.fillStyle = '#e2d3ac'; c.fillRect(0, 0, w, h); const sky = c.createLinearGradient(0, 8, 0, 100); sky.addColorStop(0, '#2c5a62'); sky.addColorStop(0.65, '#c8935a'); sky.addColorStop(1, '#e8c884'); c.fillStyle = sky; c.fillRect(8, 8, w - 16, 140);
    c.fillStyle = '#f4dfa4'; c.beginPath(); c.arc(108, 62, 17, 0, 6.3); c.fill();
    for (const [y, col, pts] of [[100, '#5c6e68', [[8, 92], [34, 76], [52, 88], [80, 70], [104, 90], [126, 82], [142, 94]]], [104, '#37504c', [[8, 98], [28, 92], [58, 102], [96, 94], [120, 104], [142, 98]]]]) { c.fillStyle = col; c.beginPath(); c.moveTo(8, y + 4); for (const [x, q] of pts) c.lineTo(x, q); c.lineTo(142, y + 4); c.fill(); }
    c.fillStyle = '#2a5058'; c.fillRect(8, 104, w - 16, 44); c.lineWidth = 1.5; for (let i = 0; i < 34; i++) { const x = 14 + (i * 47) % 116, y = 108 + (i * 13) % 38; c.strokeStyle = i % 3 ? 'rgba(232,200,132,0.55)' : 'rgba(20,40,46,0.7)'; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + 4, y - 2, x + 9 + (i % 5), y); c.stroke(); }
    c.strokeStyle = '#2b1a12'; c.lineWidth = 2; for (const [x, y] of [[62, 28], [96, 62]]) { c.beginPath(); c.moveTo(x, y); c.lineTo(x, 120); c.stroke(); }
    for (const [pts, col] of [[[[64, 34], [84, 52], [88, 112], [52, 106], [56, 62]], '#8a2a1a'], [[[97, 68], [110, 80], [112, 112], [90, 110]], '#9a3822'], [[[34, 80], [46, 74], [48, 108], [30, 106]], '#7a2416']]) {
      c.fillStyle = col; c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.fill(); c.save(); c.clip(); c.strokeStyle = 'rgba(36,14,8,0.75)'; c.lineWidth = 1.4; for (let y = 40; y < 114; y += 9) { c.beginPath(); c.moveTo(24, y + 6); c.lineTo(116, y - 4); c.stroke(); } c.restore(); }
    c.fillStyle = '#3a2316'; c.beginPath(); c.moveTo(22, 108); c.quadraticCurveTo(40, 118, 68, 118); c.lineTo(108, 114); c.lineTo(128, 102); c.lineTo(122, 126); c.quadraticCurveTo(84, 134, 40, 128); c.fill(); c.fillStyle = '#c8935a'; c.fillRect(44, 121, 68, 2);
    c.fillStyle = 'rgba(58,35,22,0.45)'; for (let k = 0; k < 5; k++) c.fillRect(44 + k * 6, 132 + k * 3, 66 - k * 10, 2);
    c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillStyle = '#7a1f16'; c.font = '700 40px "WingKeeSign",sans-serif'; c.fillText('海國', w / 2, 188); c.font = '700 8px Georgia,serif'; c.fillStyle = '#2c4a46'; c.fillText('SEE THE HARBOUR BY FERRY', w / 2, 202);
  } : (c, w, h) => { c.fillStyle = '#d8c39a'; c.fillRect(0, 0, w, h); c.fillStyle = '#1f5a5e'; c.fillRect(10, 10, w - 20, 120); c.fillStyle = '#e8d9ae'; c.beginPath(); c.arc(100, 50, 20, 0, 6.3); c.fill(); c.fillStyle = '#7a1f16'; c.beginPath(); c.moveTo(24, 104); c.lineTo(128, 104); c.lineTo(112, 122); c.lineTo(40, 122); c.fill(); c.fillRect(60, 60, 5, 44); c.beginPath(); c.moveTo(68, 58); c.lineTo(68, 98); c.lineTo(104, 98); c.fill(); c.font = '700 40px "WingKeeSign",sans-serif'; c.textAlign = 'center'; c.fillText('海國', w / 2, 180); });
  region('poster1', 150, 210, WALKING ? (c, w, h) => { // a tea merchant's bill: a lidded cup on its saucer, steam, two leaves
    c.fillStyle = '#7e2a1c'; c.fillRect(0, 0, w, h); c.strokeStyle = '#d8b25a'; c.lineWidth = 3; c.strokeRect(6, 6, w - 12, h - 12);
    c.fillStyle = '#e8c86a'; c.beginPath(); c.arc(w / 2, 80, 56, 0, 6.3); c.fill();
    c.fillStyle = '#f3ead0'; c.beginPath(); c.moveTo(42, 80); c.bezierCurveTo(46, 116, 60, 128, 75, 128); c.bezierCurveTo(90, 128, 104, 116, 108, 80); c.closePath(); c.fill(); // cup
    c.beginPath(); c.ellipse(75, 130, 48, 8, 0, 0, 6.3); c.fill(); c.fillStyle = '#1f5a5e'; c.fillRect(44, 87, 62, 4); c.fillRect(48, 96, 54, 2); c.fillRect(60, 126, 30, 3);
    c.fillStyle = '#8a4a1c'; c.beginPath(); c.ellipse(75, 80, 33, 6, 0, 0, 6.3); c.fill(); c.strokeStyle = '#f3ead0'; c.lineWidth = 2.5; c.beginPath(); c.ellipse(75, 80, 33, 6, 0, 0, 6.3); c.stroke();
    c.strokeStyle = 'rgba(126,42,28,0.55)'; c.lineWidth = 4; c.lineCap = 'round'; for (const [x, k] of [[62, 1], [78, -1], [92, 1]]) { c.beginPath(); c.moveTo(x, 70); c.bezierCurveTo(x - 9 * k, 60, x + 9 * k, 50, x - 2 * k, 36); c.stroke(); }
    c.fillStyle = '#2f5c34'; for (const [x, y, r] of [[30, 136, -0.6], [120, 136, 0.6], [22, 122, -1.2], [128, 122, 1.2]]) { c.beginPath(); c.ellipse(x, y, 13, 5, r, 0, 6.3); c.fill(); }
    c.fillStyle = '#f0e2b4'; c.textAlign = 'center'; c.font = '700 44px "WingKeeSign",sans-serif'; c.fillText('香茶', w / 2, 185); c.font = '700 11px Georgia,serif'; c.fillText('FINE TEAS', w / 2, 200);
  } : (c, w, h) => { c.fillStyle = '#7e2a1c'; c.fillRect(0, 0, w, h); c.fillStyle = '#e8c86a'; c.beginPath(); c.arc(w / 2, 78, 46, 0, 6.3); c.fill(); c.fillStyle = '#7e2a1c'; head(c, w / 2, 62, 16); c.fillStyle = '#f0e2b4'; c.font = '700 44px "WingKeeSign",sans-serif'; c.textAlign = 'center'; c.fillText('香茶', w / 2, 185); });
  if (HAS_DOM) {
    const cv = document.createElement('canvas'); cv.width = cv.height = ATLAS * signScale; const c = cv.getContext('2d'); if (signScale !== 1) c.scale(signScale, signScale);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 16; M.sign.map = tex;
    const paint = () => { for (const [x, y, w, h, draw] of jobs) { c.save(); c.translate(x, y); c.beginPath(); c.rect(0, 0, w, h); c.clip(); draw(c, w, h); c.restore(); } tex.needsUpdate = true; };
    paint();
    // same subset face as crossing.js; glyphs it lacks fall back to the system's CJK face
    if (!signFont.in && typeof FontFace !== 'undefined') new FontFace('WingKeeSign', `url(${new URL('../assets/fonts/wk-sign.woff2', import.meta.url).href})`).load().then((f) => { document.fonts.add(f); paint(); }, () => {});
  }

  // ---------- short names ----------
  const box = (mat, col, x, y, z, sx, sy, sz, ry, rx, rz) => B.add('box', mat, col, x, y, z, sx, sy, sz, ry, rx, rz);
  const post = (mat, col, x, y0, y1, z, r) => B.add(r < 0.06 ? 'pole' : 'cyl', mat, col, x, (y0 + y1) / 2, z, r * 2, y1 - y0, r * 2);
  const pane = (name, x, y, z, w, h, ry = 0, gain = 1) => B.add('plane', M.sign, 0xffffff, x, y, z, w, h, 1, ry, 0, 0, gain, regions.get(name));
  const shine = (x, y, z, i, R = 8, col = 0xffc78c, streak = 0.55, w = 0.24) => { const p = B.world(x, y, z), c = new THREE.Color(col); lights.push([...p, c.r * i, c.g * i, c.b * i, R]); if (streak) streaks.push([...p, w, c.r * streak, c.g * streak, c.b * streak]); };
  const lamp = (x, y, z, r, col = 0xffd08a, gain = 2.2, i = r < 0.08 ? 1.0 : 2.4, R = r < 0.08 ? 6.5 : 9) => { B.add('ball', M.glow, col, x, y, z, r * 2, r * 2, r * 2, 0, 0, 0, gain); shine(x, y, z, i, R); };
  const colliders = [], locals = [], halos = [], puffs = [], walkRects = [];
  // collider in the current local frame
  const block = (cx, cz, hx, hz, h = 1) => { const p = B.world(cx, h / 2, cz); colliders.push({ type: 'box', center: p, half: [hx, h / 2, hz], rotY: B.yaw() }); };
  const halo = (x, y, z, size, col = 0xffc27a, gain = 0.5) => halos.push([...B.world(x, y, z), size, new THREE.Color(col).multiplyScalar(gain)]);
  const pool = (x, z, rx, rz, gain = 0.2, col = 0xffb868, y = SW + 0.03) => B.add('plane', M.pool, col, x, y, z, rx * 2, rz * 2, 1, 0, -Math.PI / 2, 0, gain * 0.45);
  const person = (x, z, yaw, act, o = {}) => { const { y = 0, h, ...rest } = o; const p = B.world(x, y, z); const l = { pos: p, yaw: yaw + B.yaw(), act, phase: +(locals.length * 0.37 % 1).toFixed(3), ...rest }; if (h) l.look = { ...l.look, h }; locals.push(l); };
  const walk = (x0, x1, z0, z1, y) => walkRects.push([x0, x1, z0, z1, y]);
  const sag = (mat, col, a, b, drop, r, n = 7) => { // hanging cable or rope
    let p = a; for (let i = 1; i <= n; i++) { const u = i / n, q = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u - drop * 4 * u * (1 - u), a[2] + (b[2] - a[2]) * u]; B.bar(mat, col, p, q, r); p = q; }
  };

  const C = { wood: 0x6b4d31, woodDark: 0x3d2c1e, woodPale: 0x9a7a4e, iron: 0x22282a, green: 0x2f5f4e, greenDark: 0x1f4035, cream: 0xc9bd9c, stone: 0x8d8f8a, granite: 0x787b77, rope: ROPE, basket: 0xa5803f, rust: 0x6a3b26, tarp: 0x3d5a63, white: 0xd6d2c4, red: 0x8a2c1e };

  // ================= ground =================
  const slab = (mat, col, x0, x1, z0, z1, y) => B.add('plane', mat, col, (x0 + x1) / 2, y, (z0 + z1) / 2, x1 - x0, z1 - z0, 1, 0, -Math.PI / 2);
  const FL = 0xaab0ac, ST = 0x929a9a;
  slab(M.flags, FL, X0, X1, -33.2, -20.35, SW + 0.012);
  slab(M.flags, 0xc4c8c2, X0, X1, -34, -33.2, SW + 0.014);                       // granite coping along the quay
  for (let x = X0; x < X1; x += 3) WALKING ? B.add('plane', M.matte, 0x23292b, x, SW + 0.021, -33.6, 0.03, 0.8, 1, 0, -Math.PI / 2) : B.add('box', M.matte, 0x23292b, x, SW + 0.018, -33.6, 0.03, 0.006, 0.8); // coping joints
  for (const [a, b] of [[X0, 36], [40, 54], [58, 70], [74, X1]]) {                // kerb line where the promenade meets the road
    box(M.matte, C.granite, (a + b) / 2, 0.085, -20.15, b - a, 0.19, 0.36);
  }
  // road: setts, a gutter each side, worn centre line; the side street mouth (x 58..70) stays plain asphalt
  for (const [a, b] of [[X0, 36], [40, 54], [74, X1]]) {
    slab(M.setts, ST, a, b, -19.97, -12.6, 0.012);
    for (const z of [-19.7, -12.85]) slab(M.setts, 0x4a5356, a, b, z - 0.22, z + 0.22, 0.016);
    box(M.wall, 0x7a7d78, (a + b) / 2, SW / 2, -11.3, b - a, SW, 2.6);            // back pavement
    box(M.matte, C.granite, (a + b) / 2, 0.085, -12.55, b - a, 0.19, 0.3);
    slab(M.flags, 0x858c8c, a, b, -12.4, -10, SW + 0.012);
    walk(a, b, -12.7, -10.05, SW);
  }
  walk(X0, X1, -20, -12.7, ROAD);
  walk(58, 70, -12.7, -10, ROAD);
  walk(-22.2, -20.4, -33.62, -33.38, SW); // the corner where the promenade turns onto the pier
  for (const x of [36, 40, 54, 74]) box(M.matte, C.granite, x, 0.085, -16.3, 0.24, 0.19, 7.4); // the raised crossings of alley and side street pavements
  for (let x = -37; x < 34; x += 5) slab(M.matte, 0x8a8c84, x, x + 2, -16.25, -16.13, 0.03);
  for (const [x, z] of [[-31, -13.6], [-7, -19.3], [28, -13.6], [47, -19.2], [77, -13.6]]) { box(M.metal, 0x2a3032, x, 0.02, z, 0.7, 0.03, 0.4); for (let k = -3; k < 4; k++) box(M.matte, 0x07090a, x + k * 0.09, 0.037, z, 0.035, 0.004, 0.32); } // drains
  for (let i = 0; i < 26 * 4; i++) rnd(); // (keeps the rest of the layout where it was)
  for (let x = X0 + 6; x < X1; x += 16) { shine(x, 4.6, -21.2, 15, 11, 0xffb868, 0.8, 0.3); halo(x, 4.75, -21.2, 2.0, 0xffcf90, 0.3);
    B.add('cylF', M.metal, 0x48685c, x, SW + 2.2, -21.2, 0.255, 4.4, 0.255); B.add('cylF', M.metal, 0x3c584d, x, SW + 0.2, -21.2, 0.42, 0.4, 0.42); B.add('cylF', M.metal, 0x3c584d, x, SW + 4.36, -21.2, 0.34, 0.07, 0.34); } // enamel over the iron // the promenade's own lamp posts (harbour.js)
  // ================= small things =================
  // on foot: turned iron with a lip, and rope that lies in turns
  const turned = (mat, col, x, y, z, prof, coat, o = {}) => { const n = prof.length - 1, at = (w) => { const q = Math.min(n - 1e-6, Math.max(0, w * n)), i = Math.floor(q), f = q - i; return [prof[i][0] + (prof[i + 1][0] - prof[i][0]) * f, prof[i][1] + (prof[i + 1][1] - prof[i][1]) * f]; }; let len = 0; for (let i = 0; i < n; i++) len += Math.hypot(prof[i + 1][0] - prof[i][0], prof[i + 1][1] - prof[i][1]);
    B.skin(mat, col, o.seg ?? 11, n, (u, w) => { const [r, h] = at(w), a = -u * 2 * Math.PI; return [x + Math.cos(a) * r, y + h + (o.lift ? o.lift(a, w) : 0), z + Math.sin(a) * r]; }, { coat, su: 2 * Math.PI * Math.max(...prof.map((p) => p[0])), sv: len, ...o }); };
  const bollard = (x, z, y = SW) => { if (WALKING) { turned(M.metal, 0x3a4644, x, y, z, [[0.2, 0], [0.18, 0.07], [0.11, 0.11], [0.105, 0.5], [0.17, 0.6], [0.13, 0.69], [0.001, 0.72]], COAT.iron); block(x, z, 0.14, 0.14, 1); return; } post(M.metal, C.iron, x, y, y + 0.62, z, 0.11); B.add('ball', M.metal, C.iron, x, y + 0.66, z, 0.32, 0.2, 0.32); B.add('cyl', M.metal, C.iron, x, y + 0.04, z, 0.36, 0.08, 0.36); block(x, z, 0.14, 0.14, 1); };
  const coil = (x, y, z, r = 0.32, n = 3) => { if (WALKING) { const h = 0.05 * n; turned(M.matte, C.rope, x, y, z, [[r, 0.0], [r * 0.99, h], [r * 0.52, h * 1.04], [r * 0.5, 0.0]], COAT.lay, { seg: 16, lift: (a, w) => 0.012 * Math.sin(a * 2 + x) * (w > 0.2 && w < 0.8 ? 1 : 0) }); const e = [x + r * 1.05, y + 0.022, z + r * 0.2]; B.bar(M.matte, C.rope, [x + r * 0.7, y + h, z - r * 0.5], e, 0.018); B.bar(M.matte, C.rope, e, [x + r * 1.5, y + 0.02, z + r * 0.75], 0.018); return; } for (let i = 0; i < n; i++) B.add('ringS', M.matte, C.rope, x, y + 0.05 + i * 0.075, z, r * 2 - i * 0.05, r * 2 - i * 0.05, 0.9, 0, Math.PI / 2); };
  const basket = (x, y, z, r = 0.26, h = 0.3, fill = 0) => { if (WALKING) turned(M.matte, C.basket, x, y, z, [[r * 0.76, 0], [r * 0.98, h * 0.97], [r * 1.05, h], [r * 0.98, h + 0.025], [r * 0.9, h * 0.9], [r * 0.88, h * 0.75]], COAT.mat, { seg: 11, gain: 1.1 }); else B.add('tub', M.matte, C.basket, x, y + h / 2, z, r * 2, h, r * 2); if (!WALKING) B.add('ringS', M.matte, 0xc09a56, x, y + h, z, r * 1.92, r * 1.92, 0.45, 0, Math.PI / 2); B.add('disc', M.matte, fill || 0x2a2016, x, y + h * 0.78, z, r * 1.8, r * 1.8, 1, 0, -Math.PI / 2); if (WALKING && fill === 0x9fb0b4) for (let i = 0; i < 13; i++) { // fish, lying every way: a long flat body, a dark back and a forked tail
      const q = i * 2.4, R = r * 0.66 * Math.sqrt(i / 13), a = i * 2.13 + x * 7, px = x + Math.cos(q) * R, py = y + h * 0.84 + (r - R) * 0.16, pz = z + Math.sin(q) * R, dx = Math.cos(a), dz = -Math.sin(a);
      B.add('ballS', M.metal, fill, px, py, pz, r * 0.98, r * 0.2, r * 0.32, a); B.add('ballS', M.matte, 0x44565c, px, py + r * 0.07, pz, r * 0.78, r * 0.08, r * 0.14, a);
      for (const e of [-1, 1]) B.add('ballS', M.metal, 0x7a8c92, px - dx * r * 0.52 + dz * e * r * 0.07, py, pz - dz * r * 0.52 - dx * e * r * 0.07, r * 0.28, r * 0.05, r * 0.11, a + e * 0.6); }
    else if (WALKING && fill) for (let i = 0; i < 13; i++) { const q = i * 2.4, R = r * 0.72 * Math.sqrt(i / 13), k = 0.62 + 0.6 * Math.abs(Math.sin(x * 53 + z * 29 + i * 5)), c = [16, 8, 0].reduce((o, b) => o | Math.min(255, ((fill >> b) & 255) * k) << b, 0); B.add('ballS', M.matte, c, x + Math.cos(q) * R, y + h * 0.86 + (r - R) * 0.2, z + Math.sin(q) * R, r * 0.52, r * 0.46, r * 0.52); }
    if (fill) for (let i = 0; i < 5; i++) { const a = rnd() * 6.3, q = r * 0.5 * rnd(); B.add('ballS', M.metal, fill, x + Math.cos(a) * q, y + h * 0.82, z + Math.sin(a) * q, 0.26, 0.05, 0.08, a); } };
  const crate = (x, y, z, w = 0.8, h = 0.55, d = 0.6, ry = 0, col = C.woodPale) => { B.at(x, y, z, ry, () => {
    box(M.plank, col, 0, h / 2, 0, w - 0.05, h - 0.04, d - 0.05);
    for (const s of [-1, 1]) box(M.matte, col, 0, h / 2 + s * (h / 2 - 0.05), 0, w, 0.08, d);
  }); };
  const crates = (x, z, ry, y = SW, rows = [3, 2, 1]) => B.at(x, y, z, ry, () => { rows.forEach((n, j) => { for (let i = 0; i < n; i++) crate((i - (n - 1) / 2) * 0.86 + (rnd() - 0.5) * 0.08, j * 0.56, (rnd() - 0.5) * 0.1, 0.8, 0.55, 0.62, (rnd() - 0.5) * 0.14, [C.woodPale, C.wood, 0x7a6a4a][(rnd() * 3) | 0]); }); block(0, 0, rows[0] * 0.43 + 0.02, 0.36, rows.length * 0.56); });
  const sack = (x, y, z, ry = 0, col = 0x9a8a66) => { if (!WALKING) { B.add('ball', M.matte, col, x, y + 0.14, z, 0.85, 0.32, 0.5, ry); return; }
    const c = Math.cos(ry), s = Math.sin(ry), sq = (v, e) => Math.sign(v) * Math.abs(v) ** e, at = (px, py, pz) => [x + px * c + pz * s, y + py, z - px * s + pz * c]; // a filled sack: square-shouldered, sat flat, creased, its corners tied
    B.skin(M.matte, col, 24, 12, (u, w) => { const a = -u * 2 * Math.PI, f = (w - 0.5) * Math.PI, q = Math.abs(Math.cos(f)) ** 0.6, h = sq(Math.sin(f), 0.85), k = 1 + 0.035 * Math.sin(a * 7 + x * 9 + w * 8) * q;
      return at(sq(Math.cos(a), 0.62) * q * 0.42 * k, 0.11 + h * (h > 0 ? 0.17 : 0.11) - 0.02 * Math.cos(a) ** 2 * q * (h > 0 ? 1 : 0), sq(Math.sin(a), 0.75) * q * 0.245 * k); }, { coat: COAT.cloth, su: 2.2, sv: 0.6 });
    for (const e of [-1, 1]) for (const k of [-1, 1]) B.bar(M.matte, col, at(e * 0.39, 0.115, k * 0.02), at(e * 0.475, 0.14 + 0.02 * k, k * 0.07), 0.022); };
  const sacks = (x, z, ry, y = SW) => B.at(x, y, z, ry, () => { for (let i = 0; i < 3; i++) sack((i - 1) * 0.7, 0, 0, 0.1 * i); for (let i = 0; i < 2; i++) sack((i - 0.5) * 0.7, 0.24, 0.03, -0.1); sack(0.1, 0.48, 0, 0.2); block(0, 0, 1.1, 0.32, 0.8); });
  const drum = (x, z, y = SW, col = C.rust) => { if (WALKING) { turned(M.metal, col, x, y, z, [[0.28, 0], [0.305, 0.015], [0.29, 0.035], [0.29, 0.28], [0.308, 0.3], [0.29, 0.32], [0.29, 0.56], [0.308, 0.58], [0.29, 0.6], [0.29, 0.85], [0.308, 0.87], [0.3, 0.885], [0.28, 0.88], [0.272, 0.853], [0.14, 0.855], [0.001, 0.858]], COAT.metal, { seg: 30 }); B.add('cylS', M.metal, 0x55503f, x + 0.15, y + 0.866, z + 0.05, 0.07, 0.022, 0.07); return; } B.add('cylF', M.metal, col, x, y + 0.44, z, 0.58, 0.88, 0.58); for (const h of [0.3, 0.58]) B.add('cylF', M.metal, col, x, y + h, z, 0.62, 0.035, 0.62); };
  const bin = (x, z, y = SW) => { B.add('tub', M.metal, 0x4c5a58, x, y + 0.4, z, 0.56, 0.8, 0.56); B.add('cylF', M.metal, 0x5c6a68, x, y + 0.82, z, 0.6, 0.06, 0.6); B.add('ball', M.metal, 0x5c6a68, x, y + 0.87, z, 0.16, 0.08, 0.16); block(x, z, 0.28, 0.28, 0.9); };
  const buoy = (x, y, z, ry, gain = 0.4) => B.at(x, y, z, ry, () => {
    if (WALKING) { const R = 0.27, q = 0.075, at = (u, w, a0, a1) => { const a = -u * 2 * Math.PI, b = a0 + (a1 - a0) * w, r = R + Math.cos(b) * q; return [Math.cos(a) * r, Math.sin(a) * r, Math.sin(b) * q]; }; // cork ring in painted canvas: its lettered side is a picture bent round it
      for (const s of [1, -1]) B.skin(M.sign, 0xffffff, s > 0 ? 16 : 10, s > 0 ? 3 : 2, (u, w) => (s > 0 ? at(u, w, -0.35, Math.PI + 0.35) : at(u, w, Math.PI + 0.35, 2 * Math.PI - 0.35)), { gain, uv: (u, w) => { const [px, py] = at(u, w, s > 0 ? -0.35 : Math.PI + 0.35, s > 0 ? Math.PI + 0.35 : 2 * Math.PI - 0.35); return [0.5 + s * px / 0.72, 0.5 + py / 0.72]; }, rect: regions.get('buoy'), shade: (u, w) => 0.62 + 0.38 * Math.sin(Math.min(1, w) * Math.PI) - 0.16 * Math.sin(u * 2 * Math.PI), flip: true }); // (lit from above)
      for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.785; let p = null; for (let k = 0; k <= 10; k++) { const f = Math.sin(k / 10 * Math.PI), c = a + k / 10 * Math.PI / 2, r = R + q + 0.004 + 0.022 * f, p1 = [Math.cos(c) * r, Math.sin(c) * r - 0.022 * f, 0.012]; if (p) B.bar(M.matte, C.rope, p, p1, 0.008); p = p1; } // the grab line, hanging slack
        const ring = (r, z) => [Math.cos(a) * r, Math.sin(a) * r, z]; for (const [r0, z0, r1, z1] of [[R - q - 0.006, 0.012, R - 0.053, 0.06], [R - 0.053, 0.06, R, q + 0.006], [R, q + 0.006, R + 0.053, 0.06], [R + 0.053, 0.06, R + q + 0.008, 0.012]]) B.bar(M.matte, C.rope, ring(r0, z0), ring(r1, z1), 0.012); } // and the lashings that hold it round the cork
      return; }
    B.add('ring', M.matte, C.white, 0, 0, 0, 0.62, 0.62, 0.9); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.78; box(M.matte, 0xa83a22, Math.cos(a) * 0.31, Math.sin(a) * 0.31, 0, 0.16, 0.17, 0.17, 0, 0, a); } });
  const bench = (x, z, ry, y = SW, w = 1.8) => B.at(x, y, z, ry, () => { // sits facing +z local
    for (const k of [-0.14, 0.02, 0.18]) box(M.matte, C.wood, 0, 0.44, k, w, 0.045, 0.13);
    for (const k of [0.62, 0.8]) box(M.matte, C.wood, 0, k, -0.26 - (k - 0.6) * 0.25, w, 0.12, 0.04, 0, -0.2);
    for (const s of [-1, 1]) { box(M.metal, C.iron, s * (w / 2 - 0.15), 0.22, 0.02, 0.05, 0.44, 0.42); box(M.metal, C.iron, s * (w / 2 - 0.15), 0.64, -0.28, 0.05, 0.5, 0.05, 0, -0.2); box(M.metal, C.iron, s * (w / 2 - 0.15), 0.63, 0.02, 0.05, 0.04, 0.44); }
    block(0, -0.02, w / 2, 0.3, 0.85);
  });
  const stool = (x, z, y = SW, col = C.wood) => { box(M.matte, col, x, y + 0.43, z, 0.32, 0.045, 0.32); for (const a of [-1, 1]) for (const b of [-1, 1]) box(M.matte, col, x + a * 0.12, y + 0.21, z + b * 0.12, 0.035, 0.42, 0.035); };
  // On foot: a mound of n sprays, rx by ry by rz (longer than deep: a hedge), each lying along its skin with the root inside, over a dark core; low ones hang over the edge. crown: round a bough
  const bush = (x, y, z, rx, ry, rz, n, len, crown = false) => { const r = rowOf(x * 3.1 + z + n), R = Math.min(rx, rz), row = rx - R; if (!crown) B.add('ball', M.leaf, 0x2c3420, x, y, z, rx * 1.5, ry * 1.25, rz * 1.5, 0, 0, 0, 1, [...BARK_UV, 1e-4, 1e-4]);
    for (let i = 0; i < n; i++) { const a = r() * 6.2832, up = crown ? 1.7 * r() - 0.7 : r() ** 1.2, q = Math.sqrt(1 - up * up), N = new THREE.Vector3(Math.cos(a) * q, up, Math.sin(a) * q), lie = r() * 6.2832, l = len * (0.65 + 0.7 * r()), sag = l * (0.1 + 0.75 * (1 - Math.max(0, up)) * r()), tone = 0.65 + 0.6 * r();
      const d = new THREE.Vector3(Math.cos(lie), 0.35, Math.sin(lie)).projectOnPlane(N).normalize().multiplyScalar(0.75).addScaledVector(N, 0.35 + 0.4 * r()).normalize(), s = new THREE.Vector3().crossVectors(N, d).normalize().multiplyScalar(l * 0.5), p = [x + (2 * r() - 1) * row + N.x * R * 0.66, y + N.y * ry * 0.66, z + N.z * R * 0.66];
      B.skin(M.leaf, r() < 0.15 ? 0xe0d4a0 : crown ? 0xc8d0b8 : 0xe4ecd0, 1, 2, (u, t) => [p[0] + d.x * l * t + s.x * (2 * u - 1), p[1] + d.y * l * t - sag * t * t + s.y * (2 * u - 1), p[2] + d.z * l * t + s.z * (2 * u - 1)], { rect: [...SPRAY[i % 4], 0.5, 0.5], shade: (u, t) => tone * (crown ? 1 : 1.35) * (0.2 + 0.8 * t) * (0.55 + 0.45 * Math.max(0, up)) }); } };
  const leafBall = (x, y, z, r, n, col, big = 1) => { if (WALKING) { for (let i = 0; i < n * 7; i++) rnd(); return bush(x, y, z, r * 0.8, r * 0.6, r * 0.8, n * 3, 0.5, true); } for (let i = 0; i < n; i++) { const a = rnd() * 6.3, e = Math.acos(rnd() * 1.7 - 0.7), q = r * (0.45 + 0.55 * Math.sqrt(rnd())); B.add('plane', M.leaf, col, x + Math.cos(a) * Math.sin(e) * q, y + Math.cos(e) * q * 0.75, z + Math.sin(a) * Math.sin(e) * q, r * 0.75 * big, r * 0.75 * big, 1, rnd() * 6.3, (rnd() - 0.5) * 2.2, rnd() * 3); } };
  const planter = (x, z, s = 1.5) => { box(M.wall, 0x8f8c80, x, SW + 0.24, z, s, 0.48, s); if (WALKING) B.coated(COAT.stone, () => box(M.matte, 0x6a675e, x, SW + 0.5, z, s + 0.1, 0.075, s + 0.1)); else box(M.matte, C.granite, x, SW + 0.5, z, s + 0.1, 0.07, s + 0.1); if (WALKING) B.coated(COAT.soil, () => box(M.matte, 0x33281c, x, SW + 0.535, z, s - 0.24, 0.02, s - 0.24)); else box(M.matte, 0x241c14, x, SW + 0.535, z, s - 0.24, 0.02, s - 0.24); block(x, z, s / 2 + 0.04, s / 2 + 0.04, 0.6); };
  // On foot a trunk and its boughs are round, tapered and barked, not square bars; the foot spreads into the soil
  const limb = (p, q, r0, r1, flare = 0) => { const d = new THREE.Vector3(q[0] - p[0], q[1] - p[1], q[2] - p[2]), len = d.length(), n = d.clone().normalize(), a = new THREE.Vector3(1, 0, 0).cross(n).lengthSq() > 0.05 ? new THREE.Vector3(1, 0, 0).cross(n).normalize() : new THREE.Vector3(0, 0, 1).cross(n).normalize(), b = a.clone().cross(n);
    B.skin(M.matte, 0x4a3b2c, 14, 5, (u, w) => { const t = u * 2 * Math.PI, f = flare * Math.max(0, 1 - w * 3) ** 2, r = (r0 + (r1 - r0) * w) * (1 + 0.09 * Math.sin(t * 5 + p[0] * 3 + w * 4) + f * (1 + 0.5 * Math.sin(t * 4 + p[2]))), c = Math.cos(t) * r, s = Math.sin(t) * r;
      return [p[0] + d.x * w + a.x * c + b.x * s, p[1] + d.y * w + a.y * c + b.y * s, p[2] + d.z * w + a.z * c + b.z * s]; }, { coat: COAT.bark, su: 2 * Math.PI * r0, sv: len }); };
  const tree = (x, z, h = 5) => { planter(x, z); if (WALKING) bush(x, SW + 0.58, z, 0.5, 0.12, 0.5, 44, 0.17, true); const lean = (rnd() - 0.5) * 0.5; let p = [x, SW + 0.5, z]; for (let i = 1; i <= 4; i++) { const q = [x + lean * i * 0.25 + (rnd() - 0.5) * 0.1, SW + 0.5 + (h - 2) * i / 4, z + (rnd() - 0.5) * 0.12]; if (WALKING) limb(p, q, (0.14 - (i - 1) * 0.018) * 0.72, (0.14 - i * 0.018) * 0.72, i === 1 ? 0.55 : 0); else B.bar(M.matte, 0x4a3b2c, p, q, 0.14 - i * 0.018); p = q; }
    for (let i = 0; i < 5; i++) { const a = i * 1.26 + rnd(), e = [p[0] + Math.cos(a) * 1.0, p[1] + 0.5 + rnd() * 0.6, p[2] + Math.sin(a) * 1.0]; if (WALKING) limb(p, e, 0.045, 0.018); else B.bar(M.matte, 0x4a3b2c, p, e, 0.045); leafBall(...e, 0.95, 26, i % 2 ? 0x2c4a30 : 0x233d2a); } leafBall(p[0], p[1] + 1.1, p[2], 1.1, 34, 0x31533a); };
  const shrub = (x, z, h = 0.45) => { planter(x, z, 1.1); if (WALKING) return bush(x, SW + 0.53, z, 0.6, h * 0.75, 0.6, 170, 0.36); leafBall(x, SW + 0.55 + h * 0.5, z, 0.55, 34, 0x35583a); };
  const wheel = (x, y, z, r, ry = 0, spokes = 8) => B.at(x, y, z, ry, () => { B.add('wheel', M.metal, 0x1b1f21, 0, 0, 0, r * 1.92, r * 1.92, r * 1.5); B.add('cyl', M.metal, C.iron, 0, 0, 0, 0.08, 0.1, 0.08, 0, Math.PI / 2); for (let i = 0; i < spokes / 2; i++) { const a = i * Math.PI * 2 / spokes, q = r * 0.875; if (WALKING) B.bar(M.metal, 0x5a6062, [Math.sin(a) * q, -Math.cos(a) * q, 0], [-Math.sin(a) * q, Math.cos(a) * q, 0], 0.009); else box(M.metal, 0x5a6062, 0, 0, 0, 0.02, r * 1.75, 0.02, 0, 0, a); } });
  const handcart = (x, z, ry, y = 0, load = 0) => B.at(x, y, z, ry, () => { // two wheels, shafts toward +x
    box(M.plank, C.wood, -0.1, 0.62, 0, 1.8, 0.07, 0.95); for (const s of [-1, 1]) { wheel(-0.15, 0.42, s * 0.56, 0.42, 0, 10); box(M.matte, C.wood, 0.55, 0.62, s * 0.38, 2.7, 0.07, 0.07, 0, 0, -0.05); box(M.matte, C.wood, -0.1, 0.76, s * 0.46, 1.8, 0.2, 0.04); }
    box(M.matte, C.wood, 1.86, 0.55, 0, 0.06, 0.06, 0.8); post(M.matte, C.woodDark, 0.9, 0, 0.6, 0, 0.03);
    if (load === 1) { crate(-0.5, 0.66, 0, 0.75, 0.5, 0.7); crate(0.32, 0.66, 0.02, 0.75, 0.42, 0.65, 0.1, C.wood); } if (load === 2) { for (let i = 0; i < 4; i++) basket(-0.7 + i * 0.4, 0.66, i % 2 ? 0.18 : -0.2, 0.22, 0.26, i % 2 ? 0x9fb0b4 : 0x5f7a3c); }
    if (load === 3) { sack(-0.45, 0.64, -0.2); sack(-0.45, 0.64, 0.24); sack(0.3, 0.64, 0, 1.4); sack(-0.3, 0.9, 0, 0.4); }
    block(-0.1, 0, 1.0, 0.62, 1.1);
  });
  const tricycle = (x, z, ry, y = 0, load = 1) => B.at(x, y, z, ry, () => { // delivery tricycle: box in front of the rider (+x)
    wheel(-0.75, 0.33, 0, 0.33); for (const s of [-1, 1]) wheel(0.75, 0.3, s * 0.46, 0.3);
    box(M.plank, C.greenDark, 0.75, 0.62, 0, 1.0, 0.36, 0.78); box(M.metal, C.iron, 0.75, 0.42, 0, 1.0, 0.05, 0.8);
    B.bar(M.metal, C.iron, [-0.75, 0.33, 0], [-0.35, 0.82, 0], 0.025); B.bar(M.metal, C.iron, [-0.45, 0.72, 0], [0.25, 0.62, 0], 0.025); B.bar(M.metal, C.iron, [-0.3, 0.32, 0], [0.22, 0.5, 0], 0.025); B.bar(M.metal, C.iron, [-0.75, 0.33, 0], [-0.3, 0.32, 0], 0.02);
    box(M.matte, 0x1c1510, -0.42, 0.88, 0, 0.26, 0.07, 0.17); box(M.metal, 0x8a9092, 0.2, 0.96, 0, 0.04, 0.04, 0.72); B.bar(M.metal, C.iron, [0.2, 0.96, 0], [0.24, 0.62, 0], 0.02);
    if (load) for (let i = 0; i < 3; i++) basket(0.48 + i * 0.28, 0.8, (i - 1) * 0.16, 0.2, 0.22, i % 2 ? 0x8a5a2a : 0x6a8a44);
    block(0, 0, 1.2, 0.5, 1);
  });
  const suitcase = (x, y, z, ry, col = 0x5a3522, s = 1) => B.at(x, y, z, ry, () => { box(M.matte, col, 0, 0.21 * s, 0, 0.62 * s, 0.42 * s, 0.2 * s); for (const k of [-0.2, 0.2]) box(M.matte, 0x2a1a10, k * s, 0.21 * s, 0, 0.05 * s, 0.43 * s, 0.215 * s); box(M.matte, 0x1c120c, 0, 0.45 * s, 0, 0.16 * s, 0.04 * s, 0.03 * s); });
  const bundle = (x, y, z, col) => { if (!WALKING) { B.add('ball', M.matte, col, x, y + 0.2, z, 0.56, 0.42, 0.5); B.add('ball', M.matte, col, x, y + 0.43, z, 0.14, 0.12, 0.1); return; }
    const P = [[0.02, 0], [0.23, 0.015], [0.285, 0.11], [0.27, 0.22], [0.2, 0.31], [0.09, 0.375], [0.035, 0.405]], at = (w) => { const q = Math.max(0, Math.min(P.length - 1.001, w * (P.length - 1))), i = Math.floor(q), f = q - i; return [P[i][0] + (P[i + 1][0] - P[i][0]) * f, P[i][1] + (P[i + 1][1] - P[i][1]) * f]; }; // a cloth bundle: folds drawn up into a knot with two ends
    B.skin(M.matte, col, 30, 12, (u, w) => { const [r, h] = at(w), a = -u * 2 * Math.PI, k = 1 + (0.04 + 0.13 * w * w) * Math.sin(a * 6 + x * 5) * Math.sin(Math.PI * Math.min(1, w * 1.1)); return [x + Math.cos(a) * r * k, y + h, z + Math.sin(a) * r * k * 0.9]; }, { coat: COAT.cloth, su: 1.7, sv: 0.6 });
    B.add('ballS', M.matte, col, x, y + 0.41, z, 0.09, 0.07, 0.08); for (const e of [-1, 1]) { B.bar(M.matte, col, [x, y + 0.42, z], [x + e * 0.07, y + 0.47, z + e * 0.02], 0.02); B.bar(M.matte, col, [x + e * 0.07, y + 0.47, z + e * 0.02], [x + e * 0.12, y + 0.44, z + e * 0.04], 0.011); } };
  const bulb = (x, y, z, drop = 0.35, haloSize = 0.9, shade = true) => { B.bar(M.matte, 0x0c0e0f, [x, y, z], [x, y + drop, z], 0.008); if (shade) B.add('cone', M.metal, 0x2f5f4e, x, y + 0.1, z, 0.34, 0.14, 0.34); lamp(x, y, z, 0.055, 0xffd694, 3); halo(x, y, z, haloSize); };
  const lampPost = (x, z, h, y = SW) => { B.coated(COAT.iron, () => { post(M.metal, 0x3f5a50, x, y, y + h, z, 0.05); post(M.metal, 0x3f5a50, x, y, y + 0.5, z, 0.09); B.add('cone', M.metal, 0x2f4a42, x, y + h + 0.06, z, 0.46, 0.14, 0.46); }); lamp(x, y + h - 0.13, z, 0.12, 0xffd694, 2.4, 0, 9); shine(x, y + h - 0.13, z, 5.5, 8.5, 0xffb868, 0); halo(x, y + h - 0.14, z, 1.0, 0xffc27a, 0.35); block(x, z, 0.1, 0.1, h); };

  // On foot: the back of a stall or a paper stand was one blank board. It gets battens, a tin eave, the serving hatch with the lamp seen through its bars,
  // bills, a pipe and what hangs on nails. z: the face of the back wall, what is added stands out towards -z.
  function stallBack(w, z, i, board) {
    for (let x = -w / 2 + 0.12; x <= w / 2 - 0.1; x += (w - 0.24) / Math.round(w / 0.34)) box(M.matte, 0x16241f, x, 1.2, z - 0.012, 0.035, 2.3, 0.02); for (const y of [0.3, 1.02, 2.22]) box(M.matte, C.woodDark, 0, y, z - 0.03, w + 0.02, 0.09, 0.035);
    box(M.metal, 0x59666a, 0, 2.36, z - 0.2, w + 0.3, 0.035, 0.45, 0, -0.32);
    const hx = -w / 2 + 0.62 + (i % 2) * 0.2; pane('hatch', hx, 1.62, z - 0.042, 0.62, 0.44, Math.PI, 0.62); for (let k = -2; k <= 2; k++) box(M.metal, C.iron, hx + k * 0.12, 1.62, z - 0.055, 0.018, 0.46, 0.018); for (const y of [1.38, 1.86]) box(M.matte, C.woodDark, hx, y, z - 0.055, 0.72, 0.05, 0.05); box(M.matte, C.wood, hx, 1.34, z - 0.1, 0.76, 0.035, 0.14);
    for (let k = 0; k < 2 + (i % 2); k++) B.add('tub', M.matte, [0xd8d4c4, 0x8a4a22, 0x4a6a3a][k], hx - 0.22 + k * 0.2, 1.42, z - 0.1, 0.11, 0.12, 0.11);
    pane(`poster${i % 2}`, w / 2 - 0.52, 1.42, z - 0.045, 0.46, 0.66, Math.PI, 0.55); pane(board, 0.14, 1.93, z - 0.045, board === 'papers' ? 0.78 : 1.25, 0.24, Math.PI, 0.5);
    box(M.matte, C.wood, 0.22, 1.69, z - 0.05, 0.66, 0.05, 0.04); // a rail with hooks: a pan, an enamel mug and a bamboo strainer hang from it
    for (const x of [0.0, 0.22, 0.44]) { B.add('ball', M.metal, 0x9aa2a4, x, 1.69, z - 0.075, 0.022, 0.022, 0.022); B.bar(M.metal, 0x8a9294, [x, 1.69, z - 0.08], [x, x === 0.22 ? 1.54 : 1.56, z - 0.08], 0.005); }
    B.add('cylF', M.metal, 0x2a3032, 0.0, 1.31, z - 0.07, 0.2, 0.035, 0.2, 0, Math.PI / 2); B.add('ring', M.metal, 0x596266, 0.0, 1.31, z - 0.092, 0.19, 0.19, 0.1); B.bar(M.metal, 0x2a3032, [0.0, 1.4, z - 0.08], [0.0, 1.56, z - 0.08], 0.014);
    B.add('tub', M.matte, 0xd8d4c4, 0.22, 1.47, z - 0.09, 0.11, 0.12, 0.11); B.add('ring', M.matte, 0xd8d4c4, 0.29, 1.47, z - 0.09, 0.07, 0.08, 0.14); B.add('ring', M.matte, 0x2f4a6a, 0.22, 1.53, z - 0.09, 0.11, 0.11, 0.1, 0, Math.PI / 2);
    B.add('cylF', M.matte, 0xa8884c, 0.44, 1.34, z - 0.07, 0.17, 0.02, 0.17, 0, Math.PI / 2); B.add('ring', M.matte, 0x6a4a24, 0.44, 1.34, z - 0.084, 0.18, 0.18, 0.14); B.bar(M.matte, 0x8a6a34, [0.44, 1.42, z - 0.08], [0.44, 1.56, z - 0.08], 0.011);
    B.bar(M.metal, 0x4a5a54, [w / 2 - 0.09, 0.1, z - 0.07], [w / 2 - 0.09, 2.3, z - 0.07], 0.028);
    crate(-w / 2 + 0.45, 0, z - 0.22, 0.52, 0.34, 0.36, 0.06); if (i !== 1) crate(-w / 2 + 0.48, 0.34, z - 0.22, 0.44, 0.28, 0.32, -0.1); basket(w / 2 - 0.45, 0, z - 0.24, 0.19, 0.3, 0x5f7a3c);
    bulb(hx + 0.55, 2.0, z - 0.2, 0.3, 0.8);
  }

  // ================= cooked-food stalls: backs to the road, tables on the promenade =================
  const PAINT = [0x2f6b55, 0x35606b, 0x3f6a48];
  function stall(x, i, sign) { // local +z is the serving side (north)
    B.at(x, 0, -18.4, Math.PI, () => {
      const p = PAINT[i], w = 3.3;
      box(M.plank, p, 0, 0.47, 0.55, w, 0.86, 0.5); box(M.metal, 0x8a9294, 0, 0.92, 0.55, w + 0.12, 0.05, 0.62); // counter
      box(M.plank, p, 0, 1.2, -0.85, w, 2.3, 0.08); for (const s of [-1, 1]) box(M.plank, p, s * (w / 2), 0.75, -0.2, 0.06, 1.4, 1.3);
      for (const s of [-1, 1]) for (const z of [-0.85, 0.8]) box(M.matte, C.greenDark, s * (w / 2), 1.25, z, 0.08, 2.5, 0.08);
      box(M.metal, 0x59666a, 0, 2.5, 0.0, w + 0.4, 0.05, 2.1, 0, 0.06); for (let k = 0; k < 9; k++) box(M.metal, 0x46525a, -1.7 + k * 0.42, 2.535, 0, 0.05, 0.03, 2.1, 0, 0.06); // tin roof
      // canvas fly reaching over the kerb on two poles
      for (let k = 0; k < 8; k++) box(M.matte, k % 2 ? [0xb9ab86, 0x9fb0a8, 0xb9ab86][i] : [0x7e2f20, 0x2f5a5e, 0x35604a][i], -1.62 + k * 0.463, 2.29, 1.98, 0.465, 0.025, 2.35, 0, 0.13);
      for (let k = 0; k < 8; k++) box(M.matte, k % 2 ? [0xb9ab86, 0x9fb0a8, 0xb9ab86][i] : [0x7e2f20, 0x2f5a5e, 0x35604a][i], -1.62 + k * 0.463, 2.05, 3.14, 0.465, 0.18, 0.02);
      for (const s of [-1, 1]) { post(M.matte, C.woodPale, s * 1.78, 0.15, 2.14, 3.1, 0.03); block(s * 1.78, 3.1, 0.06, 0.06, 2.1); }
      box(M.matte, 0x140f0b, 0, 2.2, 0.86, 2.75, 0.56, 0.05); pane(sign, 0, 2.2, 0.892, 2.6, 0.5, 0, 0.9);
      for (let k = 0; k < 4; k++) pane(`menu${(k + i) % 4}`, -1.45 + k * 0.2, 1.62, 0.84, 0.17, 0.6, 0, 0.7);
      // back shelves: bowls, jars, bottles, a lit back wall
      B.add('box', M.glow, 0xffb466, 0, 1.55, -0.79, w - 0.2, 1.35, 0.02, 0, 0, 0, WALKING ? 0.13 : 0.3);
      if (WALKING) { for (const y of [1.15, 1.55, 1.92]) box(M.matte, 0x6a4526, 0, y - 0.055, -0.775, w - 0.2, 0.09, 0.004); for (let k = 0; k <= 10; k++) box(M.matte, 0x6a4526, -(w - 0.2) / 2 + k * (w - 0.2) / 10, 1.55, -0.775, 0.012, 1.35, 0.003); } // on foot: boards with a shadow under each shelf, not one lit sheet
      for (const y of [1.15, 1.55, 1.92]) { box(M.matte, C.woodDark, 0, y, -0.66, w - 0.12, 0.03, 0.26);
        for (let k = 0; k < 11; k++) { const bx = -1.45 + k * 0.29 + rnd() * 0.05, t = rnd(); if (t < 0.4) for (let q = 0; q < 3; q++) B.add('tub', M.matte, 0xd8d4c4, bx, y + 0.05 + q * 0.04, -0.66, 0.15, 0.06, 0.15); else if (t < 0.75) { B.add('cyl', M.metal, [0x8a4a22, 0x4a6a3a, 0xa8863a][k % 3], bx, y + 0.12, -0.66, 0.12, 0.2, 0.12); B.add('cyl', M.matte, 0x9a2f20, bx, y + 0.23, -0.66, 0.11, 0.03, 0.11); } else { B.add('cyl', M.metal, 0x2f5a3c, bx, y + 0.1, -0.66, 0.07, 0.2, 0.07); B.add('cyl', M.metal, 0x2f5a3c, bx, y + 0.24, -0.66, 0.03, 0.1, 0.03); } } }
      // counter top: stove and wok, pots, chopping board, bowls
      if (i < 2) { B.add('cylF', M.metal, 0x1c1f20, 0.35, 1.0, 0.5, 0.52, 0.14, 0.52); B.add('ring', M.glow, 0xff7a2a, 0.35, 1.07, 0.5, 0.4, 0.4, 0.3, 0, Math.PI / 2, 0, 1.6); B.add('tub', M.metal, 0x23282a, 0.35, 1.12, 0.5, 0.66, 0.15, 0.66); puffs.push([...B.world(0.35, 1.25, 0.5), 0.9, 1]); }
      B.add('cylF', M.metal, 0x9aa2a4, 1.15, 1.1, 0.5, 0.46, 0.34, 0.46); B.add('cylF', M.metal, 0xaab2b4, 1.15, 1.28, 0.5, 0.48, 0.03, 0.48); puffs.push([...B.world(1.15, 1.35, 0.5), 0.6, 0.7]);
      for (let k = 0; k < 3; k++) for (let q = 0; q < 5; q++) B.add('tub', M.matte, 0xd8d4c4, -0.45 - k * 0.24, 0.98 + q * 0.035, 0.55, 0.17, 0.06, 0.17);
      if (i === 1 && !WALKING) for (let k = 0; k < 5; k++) { B.bar(M.metal, 0x777, [-1.3 + k * 0.28, 1.95, 0.72], [-1.3 + k * 0.28, 1.8, 0.72], 0.008); B.add('ball', M.metal, [0x8a3a18, 0x9a4a1c, 0x7a2c14][k % 3], -1.3 + k * 0.28, 1.64, 0.72, 0.17, 0.36, 0.13); }
      if (i === 1 && WALKING) for (let k = 0; k < 5; k++) { // roast ducks hung by the neck: a glazed pear of a body, wings folded to it, legs short, the head hooked over (as eggs they read as gourds)
        const u = -1.3 + k * 0.28, y = 1.45 + (k % 2) * 0.02;
        turned(M.metal, [0x74280a, 0x862f0c, 0x6a2208][k % 3], u, y, 0.72, [[0, 0], [0.043, 0.014], [0.076, 0.062], [0.085, 0.128], [0.07, 0.204], [0.043, 0.27], [0.022, 0.318], [0.016, 0.352]], 0);
        for (const e of [-1, 1]) { B.add('ball', M.metal, 0x571a06, u + e * 0.07, y + 0.155, 0.732, 0.042, 0.17, 0.084); B.bar(M.metal, 0x6a2208, [u + e * 0.031, y + 0.052, 0.772], [u + e * 0.056, y - 0.016, 0.778], 0.014); B.add('ball', M.metal, 0x3e1204, u + e * 0.059, y - 0.027, 0.778, 0.026, 0.034, 0.026); }
        B.add('ball', M.metal, 0xa4521a, u - 0.012, y + 0.12, 0.779, 0.064, 0.13, 0.05);
        B.bar(M.metal, 0x7a2a0a, [u, y + 0.34, 0.72], [u + 0.022, y + 0.405, 0.72], 0.015); B.bar(M.metal, 0x7a2a0a, [u + 0.022, y + 0.405, 0.72], [u, y + 0.44, 0.72], 0.012);
        B.add('ball', M.metal, 0x6a2208, u + 0.03, y + 0.378, 0.748, 0.04, 0.048, 0.04); B.bar(M.metal, 0x9a6a1c, [u + 0.036, y + 0.37, 0.762], [u + 0.05, y + 0.332, 0.778], 0.007);
        B.bar(M.metal, 0x777777, [u, 1.95, 0.72], [u, y + 0.43, 0.72], 0.006); }
      if (i === 2) for (let k = 0; k < 2; k++) { B.add('ball', M.metal, 0xb08a3c, 0.1 + k * 0.6, 1.22, 0.5, 0.46, 0.5, 0.46); B.add('cone', M.metal, 0xb08a3c, 0.1 + k * 0.6, 1.52, 0.5, 0.2, 0.18, 0.2); puffs.push([...B.world(0.1 + k * 0.6, 1.6, 0.5), 0.5, 0.5]); }
      for (const s of [-0.95, 0.15, 1.15]) bulb(s, 1.98, 0.3, 0.45, 1.1); bulb(0, 1.95, 2.2, 0.3, 1.0);
      // behind the stall: buckets, washing basin, charcoal, gas drum
      B.add('tub', M.metal, 0x7a8486, -1.1, 0.16, -1.35, 0.7, 0.3, 0.7); B.add('tub', M.matte, 0x8a3a2a, -0.35, 0.16, -1.3, 0.36, 0.32, 0.36); for (let q = 0; q < 4; q++) B.add('tub', M.matte, 0xd8d4c4, -1.1 + (q % 2) * 0.16, 0.2 + q * 0.03, -1.35, 0.17, 0.06, 0.17); stool(-1.65, -1.55, 0);
      crate(1.0, 0, -1.25, 0.7, 0.4, 0.5, 0.1); basket(0.35, 0, -1.3, 0.22, 0.3, 0x5f7a3c);
      if (WALKING) stallBack(w, -0.9, i, sign); // the road walks past it
      block(0, -0.1, w / 2 + 0.05, 1.0, 2.4); block(-0.7, -1.4, 0.75, 0.35, 0.5); block(0.75, -1.3, 0.7, 0.3, 0.5);
      person(0.35, -0.12, 0, i === 2 ? 'serve' : 'cook', { look: { coat: [0xd8d4c4, 0x8a97a0, 0x3a4f5a][i], pants: 0x23262a, hat: i === 0 ? 0xd8d4c4 : undefined } });
    });
    pool(x, -21.6, 4.6, 3.6, WALKING ? 0.17 : 0.42, 0xffb060); pool(x, -19.2, 3, 2, WALKING ? 0.14 : 0.3, 0xffa850, 0.03);
  }
  stall(4, 2, 'stallC'); stall(13, 1, 'stallB'); stall(22, 0, 'stallA');
  // folding table with stools; eaters: [angle, act, look]
  function table(x, z, eaters, stools, tea = false) {
    if (WALKING) { B.coated(COAT.top, () => B.add('top', M.matte, [0x8a5a34, 0x6a5a40, 0x8a6a44][(rnd() * 3) | 0], x, SW + 0.725, z, 1.0, 0.035, 1.0)); B.add('top', M.metal, 0x8a9294, x, SW + 0.718, z, 1.022, 0.03, 1.022); } // a turned board with a steel band
    else { B.add('cylF', M.matte, [0x7a4a2c, 0x4a6258, 0x8a6a44][(rnd() * 3) | 0], x, SW + 0.72, z, 1.0, 0.035, 1.0); B.add('ring', M.metal, 0x8a9294, x, SW + 0.72, z, 0.93, 0.93, 0.28, 0, Math.PI / 2); }
    for (const a of [0.78, 2.36]) for (const s of [-1, 1]) B.bar(M.matte, C.woodDark, [x + Math.cos(a) * 0.36 * s, SW, z + Math.sin(a) * 0.36 * s], [x - Math.cos(a) * 0.3 * s, SW + 0.71, z - Math.sin(a) * 0.3 * s], 0.02);
    B.add('cyl', M.matte, 0x7a3020, x, SW + 0.8, z, 0.09, 0.13, 0.09); for (let k = 0; k < 4; k++) B.bar(M.matte, 0xb08a50, [x, SW + 0.82, z], [x + (rnd() - 0.5) * 0.08, SW + 0.98, z + (rnd() - 0.5) * 0.08], 0.005);
    if (tea) { B.add('ball', M.matte, 0xc8c2ae, x + 0.2, SW + 0.81, z + 0.12, 0.2, 0.17, 0.2); B.add('cyl', M.matte, 0xc8c2ae, x + 0.2, SW + 0.91, z + 0.12, 0.05, 0.04, 0.05); }
    for (let k = 0; k < stools; k++) { const a = k * 2 * Math.PI / stools + 0.4, sx = x + Math.sin(a) * 0.82, sz = z + Math.cos(a) * 0.82; stool(sx, sz);
      const bx = x + Math.sin(a) * 0.32, bz = z + Math.cos(a) * 0.32; B.add('tub', M.matte, 0xd8d4c4, bx, SW + 0.775, bz, 0.17, 0.075, 0.17); B.add('disc', M.matte, 0xa8763a, bx, SW + 0.8, bz, 0.14, 0.14, 1, 0, -Math.PI / 2);
      const e = eaters[k]; if (e) { person(sx, sz, a + Math.PI, e[0], { y: SW, look: e[1] }); if (e[0] === 'eat') puffs.push([bx, SW + 0.85, bz, 0.25, 0.35]); } }
    block(x, z, 0.5, 0.5, 0.75); if (stools) for (let k = 0; k < stools; k++) { const a = k * 2 * Math.PI / stools + 0.4; block(x + Math.sin(a) * 0.82, z + Math.cos(a) * 0.82, 0.16, 0.16, 0.5); }
  }
  table(23.2, -23.4, [['eat', { coat: 0x4a5f6b, pants: 0x1f2428 }], ['sit_talk', { coat: 0x7a5a3a, pants: 0x2a2c30 }], ['eat', { coat: 0x6a7a6a, pants: 0x23262a }]], 3);
  table(19.4, -24.2, [null, null, null], 3); table(15.0, -23.5, [['eat', { coat: 0x34454f, pants: 0x1c2024 }], null], 2);
  table(11.0, -24.4, [null, ['sit_talk', { coat: 0x5a3f34, pants: 0x22262a }], ['sit_talk', { coat: 0x3e5a52, pants: 0x1c2024, hat: 0x4a3a28 }]], 3, true); table(5.6, -23.4, [['sit_read', { coat: 0x5c6a70, pants: 0x23262a }], null], 2, true);
  // festoon of bulbs from the stalls to poles by the walk, below the shot's line east of x 20
  for (const [x, h] of [[1.2, 3.1], [8.6, 3.1], [17.2, 3.1]]) { post(M.matte, C.woodPale, x, SW, SW + h, -25.9, 0.045); B.add('tub', M.matte, 0x5a6462, x, SW + 0.17, -25.9, 0.4, 0.34, 0.4); block(x, -25.9, 0.18, 0.18, 1.2); }
  const festoon = [[1.2, 3.2, -25.9], [8.6, 3.2, -25.9], [17.2, 3.2, -25.9], [23.9, 2.12, -21.4]];
  for (let i = 0; i < 3; i++) { sag(M.matte, 0x0c0e0f, festoon[i], festoon[i + 1], 0.4, 0.01, 8); for (let k = 1; k < 5; k++) { const u = k / 5, a = festoon[i], b = festoon[i + 1]; bulb(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u - 1.6 * u * (1 - u) - 0.1, a[2] + (b[2] - a[2]) * u, 0.1, 0.6, false); } }
  for (const [x, z] of [[1.2, -25.9], [8.6, -25.9], [17.2, -25.9]]) sag(M.matte, 0x0c0e0f, [x, 3.2, z], [x + 1, 2.35, -20], 0.1, 0.008, 4);

  // ================= promenade: alley exit to the pier =================
  tricycle(33.4, -18.7, 0.12, 0, 1); tricycle(31.0, -18.9, 0.05, 0, 0); handcart(28.6, -14.0, Math.PI, 0, 2);
  bin(34.8, -21.0); bin(8.2, -21.2); bin(-26.6, -21.0);
  shrub(31.8, -24.2, 0.7); shrub(31.8, -22.6, 0.6);
  bench(27.4, -31.6, Math.PI); bench(18.0, -31.9, Math.PI); bench(6.4, -32.4, Math.PI, SW, 1.6);
  buoy(24, 0.85, -33.62, 0); buoy(-2, 0.85, -33.62, 0); buoy(46, 0.85, -33.62, 0); buoy(66, 0.85, -33.62, 0);
  person(30.2, -33.25, Math.PI, 'lean', { y: SW, look: { coat: 0x3a4a58, pants: 0x20242a } }); person(31.0, -33.25, Math.PI - 0.15, 'lean', { y: SW, look: { coat: 0x9a4a3c, pants: 0x2a2c30 } });
  person(18.4, -31.8, Math.PI, 'sit', { y: SW, look: { coat: 0x6b6f66, pants: 0x25282c } });
  crates(12.6, -32.8, 0.04, SW, [2, 1]); coil(10.6, SW, -33.0); basket(14.4, SW, -32.9, 0.28, 0.34, 0x9fb0b4); basket(15.1, SW, -32.8, 0.24, 0.3, 0x9fb0b4);
  bollard(9.4, -33.1); bollard(-0.6, -33.1); bollard(24.8, -33.1);

  // ----- forecourt of the pier: trees, chess, papers, rickshaw rank
  tree(-7, -23.4, 5.2); tree(-14.2, -24.4, 5.6); tree(-22.4, -23.2, 5.0); tree(-34, -23.6, 5.4);
  bench(-7.1, -25.0, Math.PI); bench(-22.4, -24.8, Math.PI); bench(-34, -25.2, Math.PI);
  { // chess under the lamp
    const x = -17.8, z = -23.6; box(M.matte, C.wood, x, SW + 0.55, z, 0.62, 0.05, 0.62); box(M.matte, 0xc8a868, x, SW + 0.58, z, 0.5, 0.015, 0.5); post(M.matte, C.woodDark, x, SW, SW + 0.54, z, 0.05); for (let i = 0; i < 14; i++) B.add('cyl', M.matte, i % 2 ? 0x8a2c1e : 0x1c1712, x - 0.2 + (i % 5) * 0.1, SW + 0.6, z - 0.18 + ((i * 3) % 5) * 0.09, 0.055, 0.02, 0.055);
    stool(x - 0.72, z); stool(x + 0.72, z); block(x, z, 0.9, 0.34, 0.6);
    person(x - 0.72, z, Math.PI / 2, 'play_board', { y: SW, look: { coat: 0x7c8078, pants: 0x25282c } }); person(x + 0.72, z, -Math.PI / 2, 'play_board', { y: SW, look: { coat: 0x33424a, pants: 0x1c2024 } });
  }
  B.at(-12.2, SW, -27.6, Math.PI, () => { // paper stand, open to the walk (north)
    if (WALKING) stallBack(2.1, -0.65, 3, 'papers');
    if (WALKING) for (const s of [-1, 1]) { const X = (d) => s * (1.08 + d), ry = s * Math.PI / 2; // and its two sides, which the walk passes too: framing, bills, magazines pegged on wires
      for (const z of [-0.6, -0.17, 0.22, 0.61]) box(M.matte, 0x16241f, X(0.01), 1.15, z, 0.022, 2.28, 0.04); for (const y of [0.3, 1.0, 2.2]) box(M.matte, C.woodDark, X(0.028), y, 0, 0.03, 0.085, 1.32);
      pane(`poster${s > 0 ? 1 : 0}`, X(0.046), 1.55, -0.33, 0.44, 0.64, ry, 0.4); pane(`poster${s > 0 ? 0 : 1}`, X(0.05), 0.66, 0.3, 0.34, 0.48, ry, 0.34);
      for (const [y, n] of [[1.93, 0], [1.56, 1], [1.22, 2]]) { if (y === 1.93 && s > 0) continue; B.bar(M.matte, 0x0c0e0f, [X(0.052), y, -0.02], [X(0.052), y, 0.6], 0.004);
        for (let k = 0; k < 3; k++) { const z = 0.08 + k * 0.21, j = (k * 3 + n * 2 + (s > 0 ? 1 : 0)) % 5, h = 0.25 + (j % 3) * 0.02; box(M.matte, [0xb9a26a, 0x9a4a34, 0x5a7a86, 0xc8c2ae, 0x6a7a4a][j], X(0.056), y - h / 2 - 0.004, z, 0.008, h, 0.17); pane(`mag${(j + n + k) % 6}`, X(0.062), y - h / 2 - 0.004, z, 0.155, h - 0.014, ry, 0.42); /* its printed cover */ box(M.matte, C.woodPale, X(0.064), y, z, 0.012, 0.045, 0.016); } }
      B.bar(M.metal, 0x4a5a54, [X(0.04), 0.05, -0.56], [X(0.04), 2.3, -0.56], 0.024); }
    box(M.plank, 0x35606b, 0, 1.15, -0.62, 2.1, 2.3, 0.06); for (const s of [-1, 1]) box(M.plank, 0x35606b, s * 1.05, 1.15, 0, 0.06, 2.3, 1.3); box(M.metal, 0x59666a, 0, 2.36, 0.15, 2.5, 0.06, 1.9, 0, 0.08); box(M.plank, 0x35606b, 0, 0.42, 0.5, 2.1, 0.84, 0.3); box(M.matte, C.wood, 0, 0.86, 0.62, 2.16, 0.05, 0.62);
    pane('papers', 0, 2.12, 0.82, 1.3, 0.4, 0, 0.85); box(M.matte, 0x140f0b, 0, 2.12, 0.79, 1.4, 0.46, 0.04);
    for (let i = 0; i < 9; i++) { const x = -0.9 + (i % 5) * 0.42, y = 0.9 + ((i / 5) | 0) * 0.02, z = 0.5 + ((i / 5) | 0) * 0.3, a = (rnd() - 0.5) * 0.2; box(M.matte, [0xc8c2ae, 0xb9a26a, 0x9a4a34, 0x5a7a86][i % 4], x, y, z, 0.34, 0.05, 0.26, a); if (WALKING) B.add('plane', M.sign, 0xffffff, x, y + 0.027, z, 0.32, 0.245, 1, a, -Math.PI / 2, 0, 0.42, regions.get(`mag${(i * 5 + 1) % 6}`)); }
    if (WALKING) for (let r = 0; r < 3; r++) { box(M.matte, C.woodDark, 0, 1.04 + r * 0.36, -0.555, 2.04, 0.025, 0.06); for (let i = 0; i < 6; i++) pane(`mag${(i + r * 2) % 6}`, -0.85 + i * 0.34, 1.2 + r * 0.36, -0.575, 0.26, 0.31, 0, 0.5); }
    else for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) box(M.matte, [0xb9a26a, 0x9a4a34, 0x5a7a86, 0xc8c2ae, 0x6a7a4a][(i * 3 + r * 2) % 5], -0.85 + i * 0.34, 1.2 + r * 0.36, -0.57, 0.27, 0.32, 0.015);
    bulb(0.3, 1.85, 0.3, 0.4, 1.0); block(0, 0.05, 1.12, 0.85, 2.3); person(0, -0.1, 0, 'serve', { look: { coat: 0x5c5348, pants: 0x23262a, hat: 0x2e3a3c } });
  });
  pool(-12.2, -29.4, 2.8, 2.2, 0.32);
  handcart(-10.5, -18.4, 0.05, 0, 3); tricycle(-30.6, -21.9, 1.3, SW, 1); tricycle(-32.2, -21.8, 1.45, SW, 0); crates(-3.2, -21.2, 0.1, SW, [2, 1]);
  suitcase(-29.2, SW, -29.8, 0.4); bundle(-28.7, SW, -29.4, 0x7a4a5a);
  person(-34.6, -30.7, Math.PI, 'stand', { y: SW, look: { coat: 0x46525c, pants: 0x1f2428 } }); person(-34.4, -29.8, Math.PI + 0.2, 'phone', { y: SW, look: { coat: 0x8a7a5a, pants: 0x25282c, hat: 0x5a4a34 } });
  person(-29.6, -29.0, -1.9, 'talk', { y: SW, look: { coat: 0x7e3a34, pants: 0x2a2c30 } }); person(-30.6, -29.4, 1.2, 'stand', { y: SW, look: { coat: 0x3e4a44, pants: 0x1c2024 } });
  person(-3.4, -28.0, 1.5, 'sweep', { y: SW, look: { coat: 0x3c5560, pants: 0x23262a, hat: 0xb09a62 }, });

  // ================= ferry pier building =================
  const wallC = WALKING ? 0x968f76 : 0xb8b296, trim = WALKING ? 0x2c4c42 : 0x34574c;
  {
    for (const [a, b] of [[-38, -30], [-22, -14]]) { box(M.wall, 0x6a706c, (a + b) / 2, -0.25, -40, b - a, 0.8, 12); for (let z = -45; z <= -35; z += 5) for (const x of [a + 0.6, b - 0.6]) post(M.matte, 0x3a332a, x, -3, -0.6, z, 0.24); }
    slab(M.flags, 0xa7a58f, -29.95, -22.05, -46, -34, SW + 0.016);                             // hall floor
    for (const x of [-25, -27]) slab(M.matte, trim, x - 0.05, x + 0.05, -46, -34, SW + 0.03);
    // west wing: ticket office, stands forward on the promenade
    box(M.wall, wallC, -34.05, 2.3, -37.8, 7.9, 4.3, 12.4); box(M.wall, trim, -34.05, 0.72, -37.8, 7.96, 1.14, 12.46); block(-34.05, -37.8, 3.95, 6.2, 4);
    for (const x of [-36.4, -34.6, -32.4]) { box(M.matte, trim, x, 1.72, -31.6, 1.36, 1.3, 0.1); pane(x === -32.4 ? 'fares' : 'booth', x, 1.74, -31.53, 1.14, x === -32.4 ? 1.14 : 1.04, 0, x === -32.4 ? 0.6 : 1.1); if (x !== -32.4) box(M.matte, C.wood, x, 1.12, -31.42, 1.3, 0.06, 0.4); }
    box(M.matte, 0x15110d, -34.6, 2.95, -31.56, 2.5, 0.8, 0.08); pane('tickets', -34.6, 2.95, -31.51, 2.3, 0.68, 0, 0.95);
    for (const x of [-37.2, -33.4, -31]) { bulb(x, 2.75, -31.1, 0.1, 0.9); box(M.metal, C.iron, x, 2.9, -31.35, 0.03, 0.03, 0.5); } pool(-34.4, -30.2, 4.2, 2, 0.3);
    // queue rail in front of the windows
    for (const x of [-35.5, -33.5]) { for (const z of [-31.2, -29.8]) post(M.metal, 0x8a9294, x, SW, SW + 0.95, z, 0.025); box(M.metal, 0x8a9294, x, SW + 0.95, -30.5, 0.05, 0.05, 1.45); block(x, -30.5, 0.05, 0.72, 1); }
    // east wing: waiting room behind the quay rail
    if (WALKING) buildWaitingRoom({ THREE, B, M, group, box, lamp, halo, shine, pane, post, person, C }, { wall: wallC, trim }, SW);
    else { box(M.wall, wallC, -17.95, 2.3, -39.1, 7.9, 4.3, 9.8); box(M.wall, trim, -17.95, 0.72, -39.1, 7.96, 1.14, 9.86); }
    block(-17.95, -39.25, 3.9, 4.65, 4);
    if (!WALKING) for (const x of [-20.2, -17.95, -15.7]) { box(M.matte, trim, x, 2.25, -34.18, 2.0, 1.9, 0.1); pane('hall', x, 2.25, -34.12, 1.82, 1.72, 0, 0.9); }
    pane('waiting', -17.95, 3.72, -34.1, 2.1, 0.62, 0, 0.8); pool(-17.95, -32.6, 4, 1.4, 0.3);
    if (!WALKING) for (const z of [-41.5, -37]) { box(M.matte, trim, -13.96, 2.25, z, 0.1, 1.9, 2.0); pane('hall', -13.88, 2.25, z, 1.82, 1.72, Math.PI / 2, 0.9); }
    // hall: portal beams, ceiling, posts, side walls dressed
    box(M.wall, 0x9a957e, -26, 4.2, -40.2, 8.4, 0.24, 11.8); for (const z of [-34.7, -38.5, -42.3, -45.9]) box(M.matte, trim, -26, 3.96, z, 8.2, 0.3, 0.24);
    for (const x of [-29.85, -22.15]) for (const z of [-34.7, -45.9]) box(M.wall, wallC, x, 2.1, z, 0.36, 4.1, 0.36);
    for (const z of [-36.6, -40.4, -44.2]) for (const x of [-28, -24]) { B.bar(M.matte, 0x0c0e0f, [x, 3.3, z], [x, 4.1, z], 0.012); B.add('cone', M.metal, trim, x, 3.38, z, 0.55, 0.18, 0.55); lamp(x, 3.26, z, 0.12, 0xffd694, 2.6, 1.7, 8); halo(x, 3.26, z, 1.1); }
    pool(-26, -40, 4.2, 6.6, 0.3); pool(-26, -32.2, 5, 2.6, 0.34);
    for (const [s, ry] of [[-30.04, Math.PI / 2], [-21.96, -Math.PI / 2]]) { const d = s < -26 ? 0.05 : -0.05;
      pane('poster0', s + d, 2.1, -39.4, 0.85, 1.2, ry, 0.55); pane('poster1', s + d, 2.1, -40.6, 0.85, 1.2, ry, 0.55); pane('fares', s + d, 2.1, -42.4, 1.1, 1.4, ry, 0.7); box(M.matte, trim, s + d * 0.3, 1.2, -44.7, 0.06, 2.1, 1.0); buoy(s + d * 2, 2.0, -38.2, ry); }
    // canopy over the entrance, hung from rods, and the name on it
    box(M.wall, 0x9a957e, -26, 3.62, -33.6, 9.4, 0.18, 2.9); box(M.matte, trim, -26, 3.62, -32.1, 9.5, 0.3, 0.1); for (const x of [-30, -26, -22]) B.bar(M.metal, C.iron, [x, 3.7, -32.4], [x, 5.4, -34.9], 0.025);
    for (const x of [-29, -26, -23]) { lamp(x, 3.45, -33.0, 0.1, 0xffd694, 2.6); halo(x, 3.42, -33.0, 1.1); }
    box(M.matte, C.greenDark, -26, 4.36, -32.2, 8.1, 1.16, 0.12); pane('pier', -26, 4.36, -32.13, 7.9, 1.06, 0, 1.0); pane('pier', -26, 4.9, -46.12, 7.0, 0.95, Math.PI, 0.9);
    // upper storey with a band of windows, balustrade, clock tower
    box(M.wall, wallC, -26, 6.0, -40, 22.4, 3.2, 9.6); for (const [y, h] of [[4.5, 0.22], [7.7, 0.26]]) box(M.wall, 0xcfc8ac, -26, y, -40, 23.2, h, 10.4);
    for (let i = 0; i < 9; i++) for (const s of [1, -1]) { const x = -35.6 + i * 2.4, k = (i * 7 + (s > 0 ? 0 : 3)) % 5; if (s > 0 && Math.abs(x + 26) < 1.4) continue; box(M.matte, trim, x, 6.05, -40 + s * 4.8, 1.36, 1.86, 0.08); pane(k < 2 ? 'win' : k === 2 ? 'winCool' : 'winDark', x, 6.05, -40 + s * 4.85, 1.2, 1.7, s > 0 ? 0 : Math.PI, 0.9); }
    for (let i = 0; i < 3; i++) for (const s of [1, -1]) { box(M.matte, trim, -26 + s * 11.2, 6.05, -43 + i * 3, 0.08, 1.86, 1.36); pane(i === 1 ? 'win' : 'winDark', -26 + s * 11.26, 6.05, -43 + i * 3, 1.2, 1.7, s * Math.PI / 2, 0.9); }
    box(M.matte, 0x59605a, -26, 8.3, -40, 22.8, 0.08, 10); for (let i = 0; i < 12; i++) for (const s of [-1, 1]) box(M.wall, 0xcfc8ac, -37 + i * 2, 8.05, -40 + s * 5, 0.16, 0.6, 0.16);
    box(M.wall, wallC, -26, 10.8, -38, 4, 6.0, 4); box(M.wall, 0xcfc8ac, -26, 13.85, -38, 4.6, 0.26, 4.6); box(M.wall, 0xcfc8ac, -26, 10.2, -38, 4.3, 0.2, 4.3); for (const s of [-1, 1]) for (const k of [-1, 1]) box(M.wall, 0xcfc8ac, -26 + s * 1.9, 10.8, -38 + k * 1.9, 0.36, 6, 0.36);
    B.add('roof4', M.metal, 0x3c5a50, -26, 14.85, -38, 4.4, 1.7, 4.4); post(M.metal, C.iron, -26, 15.6, 18.4, -38, 0.04);
    for (const [x, z, ry] of [[-26, -35.94, 0], [-23.94, -38, Math.PI / 2], [-28.06, -38, -Math.PI / 2], [-26, -40.06, Math.PI]]) { pane('clock', x, 12.1, z, 2.3, 2.3, ry, WALKING ? 0.3 : 1.15); } // on foot the hands and marks must read
    halo(-26, 12.1, -35.6, 3.2, 0xffe2a8, WALKING ? 0.0 : 0.18); halo(-23.6, 12.1, -38, 3.2, 0xffe2a8, WALKING ? 0.0 : 0.18);
    // turnstiles either side of the open middle gate
    if (WALKING) dressPierHall({ B, M, box, pane, post, trim, C, SW }); else for (const [a, n] of [[-29.45, 3], [-24.45, 3]]) for (let i = 0; i < n; i++) { const x = a + i * 0.95; box(M.metal, trim, x, SW + 0.5, -37.2, 0.26, 1.0, 1.1); box(M.metal, 0x9aa2a4, x, SW + 1.02, -37.2, 0.3, 0.05, 1.16); if (i < n - 1) for (let k = 0; k < 3; k++) { const q = k * 2.09 + 0.5; B.bar(M.metal, 0x9aa2a4, [x + 0.15, SW + 0.86, -37.2], [x + 0.72, SW + 0.86 + Math.cos(q) * 0.25, -37.2 + Math.sin(q) * 0.34], 0.018); } }
    block(-28.58, -37.2, 1.32, 0.58, 1.1); block(-23.32, -37.2, 1.28, 0.58, 1.1);
    for (const [x, ry] of [[-29.35, Math.PI / 2], [-22.65, -Math.PI / 2]]) { bench(x, -42.6, ry, SW, 2.2); }
suitcase(-28.6, SW, -43.3, 1.3); bundle(-28.6, SW, -41.4, 0x4a6a72);
    person(-23.0, -38.6, -Math.PI / 2 - 0.4, 'stand', { y: SW, look: { coat: 0x22384a, pants: 0x1a2026, hat: 0x1a2c3a } });
  }

  // ================= pier deck =================
  slab(M.plank, 0x7d6d58, -29.85, -22.15, -84.2, -46, SW + 0.014); slab(M.plank, 0x7d6d58, -29.85, -22.15, -90, -84.2, SW + 0.014);
  { // the stage itself: deck on piles, rails, a chain across the head
    const [a, b, z0] = [-30, -22, -90];
    walk(a + 0.3, b - 0.3, z0 + 0.3, -33.38, SW);
    box(M.matte, 0x4a3b2c, -26, SW - 0.2, (z0 - 34) / 2, b - a, 0.4, -34 - z0);
    for (let z = z0 + 1; z < -46; z += 6) for (const x of [a + 0.6, b - 0.6]) post(M.matte, 0x3a332a, x, -3, -0.2, z, 0.26);
    B.coated(COAT.iron, () => { for (const x of [a + 0.1, b - 0.1]) { for (const y of [0.55, 1.05]) box(M.metal, 0x6d8076, x, SW + y, (z0 - 46) / 2, 0.06, 0.06, -46 - z0); for (let z = z0 + 0.1; z <= -46; z += 2) post(M.metal, 0x6d8076, x, SW, SW + 1.05, z, 0.03); block(x, (z0 - 46) / 2, 0.05, (-46 - z0) / 2, 1.1); } });
    for (const y of [0.6, 1.0]) for (const [x0, x1] of [[a, -26], [-26, b]]) sag(M.metal, 0x6a7072, [x0 + 0.1, SW + y, z0 + 0.12], [x1 - 0.1, SW + y, z0 + 0.12], 0.12, 0.022, 8);
    post(M.metal, C.iron, -26, SW, SW + 1.1, z0 + 0.12, 0.05); block(-26, z0 + 0.12, 4, 0.05, 1.1);
  }
  { // waiting shed: posts both sides, low gable, bulbs down the middle
    const z0 = -80, z1 = -50, P = 6;
    for (let z = z0; z <= z1; z += P) { for (const x of [-29.4, -22.6]) { box(M.matte, trim, x, 1.75, z, 0.18, 3.2, 0.18); block(x, z, 0.1, 0.1, 3); B.bar(M.matte, trim, [x, 2.7, z], [x + (x < -26 ? 0.7 : -0.7), 3.32, z], 0.05); } box(M.matte, trim, -26, 3.36, z, 7.4, 0.16, 0.16); box(M.matte, trim, -26, 3.75, z, 0.12, 0.7, 0.12); }
    for (const s of [-1, 1]) { box(M.plank, 0x4d5a58, -26 + s * 1.98, 3.75, (z0 + z1) / 2, 4.15, 0.07, z1 - z0 + 1.4, 0, 0, -s * 0.2); box(M.matte, trim, -26 + s * 3.4, 3.33, (z0 + z1) / 2, 0.14, 0.18, z1 - z0); }
    for (let z = z0 + 3; z < z1; z += P) { bulb(-26, 3.0, z, 0.36, 1.2); shine(-26, 2.95, z, 2.4, 9, 0xffc78c, 0); pool(-26, z, 3.8, 3.2, 0.3); }
    for (const s of [-1, 1]) for (let z = z0 + 1.5; z < z1; z += 3) bulb(-26 + s * 3.15, 2.98, z, 0.28, 0.55, false); // a string under each eave
    for (let i = 0; i < 4; i++) { bench(-22.95, -53.5 - i * 6, -Math.PI / 2, SW, 2.2); if (i !== 1) bench(-29.05, -53.5 - i * 6, Math.PI / 2, SW, 2.2); }
    for (const [x, z, ry] of [[-29.28, -62, Math.PI / 2], [-22.72, -56, -Math.PI / 2], [-22.72, -74, -Math.PI / 2]]) buoy(x, 1.7, z, ry);
    crates(-28.9, -59.6, Math.PI / 2, SW, [2, 1]); sacks(-28.9, -62.6, Math.PI / 2); basket(-28.6, SW, -57.4, 0.28, 0.34, 0x9fb0b4);
    person(-23.0, -53.1, -Math.PI / 2, 'sit_talk', { y: SW, look: { coat: 0x8a5a4a, pants: 0x2a2c30 } }); person(-23.0, -54.0, -Math.PI / 2 - 0.3, 'sit', { y: SW, look: { coat: 0x4a5a66, pants: 0x23262a } });
    suitcase(-23.7, SW, -55.1, 0.2); suitcase(-23.7, SW, -55.45, 0.1, 0x3c4a44, 0.8);
    person(-28.4, -72.4, 1.2, 'crouch', { y: SW, h: 0.68, look: { coat: 0x9a4a3c, pants: 0x2a3440 } }); person(-28.9, -71.5, 1.57, 'sit', { y: SW, look: { coat: 0x5a6a72, pants: 0x25282c } }); bundle(-28.7, SW, -70.4, 0x7a6a3a);
    // open head of the pier: low things only 
    for (const [x, z] of [[-28.9, -88.6], [-23.1, -88.6]]) bollard(x, z);
bench(-22.95, -86.4, -Math.PI / 2, SW, 2.2); suitcase(-23.6, SW, -84.6, 0.5, 0x3c4a44);
    coil(-28.7, SW, -87.2); crate(-29.1, SW, -84.2, 0.8, 0.5, 0.6, 1.5); crate(-29.1, SW, -85.2, 0.8, 0.5, 0.6, 1.6, C.wood); block(-29.1, -84.7, 0.36, 0.95, 0.6);
  }

  // ================= east promenade: quay steps, fishing, cargo =================
  { // steps down to the water outside the rail, gate posts and chain in line with them
    for (let i = 0; i < 7; i++) box(M.wall, 0x7a807c, 36.6 + i * 0.42, -0.95 - i * 0.12, -34.75, 0.42, 2.2 - i * 0.22, 1.5); box(M.wall, 0x7a807c, 35.6, -0.85, -34.75, 1.6, 2.0, 1.5); box(M.wall, 0x6a706c, 40.4, -1.4, -34.75, 2.0, 0.9, 1.5);
    for (const x of [34.9, 36.3]) { post(M.metal, C.white, x, SW, SW + 1.25, -33.7, 0.07); B.add('ball', M.metal, C.white, x, SW + 1.3, -33.7, 0.18, 0.18, 0.18); } sag(M.metal, 0x6a7072, [34.9, 1.1, -33.55], [36.3, 1.1, -33.55], 0.16, 0.018, 6);
    B.add('box', M.matte, 0xb9b28a, 35.6, SW + 0.02, -33.0, 1.6, 0.01, 0.12);
  }
  for (const x of [43, 51, 60, 74]) { bollard(x, -33.1); } coil(43.8, SW, -32.8); coil(60.8, SW, -32.7, 0.4);
  bench(43.6, -30.4, Math.PI); bench(55.6, -30.6, Math.PI); bench(78.0, -30.6, Math.PI, SW, 1.6);
  shrub(41.8, -26.4, 0.7); shrub(49.5, -26.4, 0.7); shrub(57.2, -26.4, 0.7);
  person(47.0, -33.2, Math.PI, 'fish', { y: SW, look: { coat: 0x5a6258, pants: 0x25282c, hat: 0xb09a62 } }); person(49.4, -33.2, Math.PI + 0.1, 'fish', { y: SW, look: { coat: 0x3a4a58, pants: 0x20242a } });
  basket(47.8, SW, -32.6, 0.24, 0.3, 0x9fb0b4); B.add('tub', M.metal, 0x6a7476, 48.6, SW + 0.16, -32.3, 0.36, 0.32, 0.36); basket(50.4, SW, -32.7, 0.22, 0.28); crate(46.1, SW, -32.6, 0.5, 0.35, 0.4, 0.3);
  const paperShade = (x, z) => { // seen from under it on foot: an oil-paper umbrella, its sheet sagging between sixteen bamboo ribs (a solid cone's floor read as a wooden disc)
    const N = 16, R = 1.25, at = (u, w, drop = 0) => { const a = u * 2 * Math.PI, sag = Math.abs(Math.sin(Math.PI * N * u)), r = R * w * (1 - 0.025 * sag * w); return [x + Math.cos(a) * r, 2.5 - 0.31 * w ** 1.15 - 0.035 * sag * w * w - drop, z + Math.sin(a) * r]; };
    for (const flip of [false, true]) B.skin(M.matte, 0x8c4a30, 96, 7, (u, w) => at(u, 0.015 + 0.985 * Math.min(1, Math.max(0, w))), { flip, shade: (u, w) => (w > 0.8 && w < 0.92 ? 0.55 : 1) * (Math.floor(u * N) % 2 ? 0.9 : 1) });
    for (let i = 0; i < N; i++) { const u = i / N; for (let j = 0; j < 4; j++) B.bar(M.matte, 0xb89058, at(u, j / 4 + 0.015, 0.014), at(u, (j + 1) / 4, 0.014), 0.008); B.bar(M.matte, 0x8a6a40, [x, 2.06, z], at(u, 0.55, 0.018), 0.006); }
    B.add('cylF', M.matte, 0x5a3a20, x, 2.06, z, 0.09, 0.08, 0.09); B.add('ball', M.matte, 0x3a2414, x, 2.52, z, 0.07, 0.09, 0.07);
  };
  B.at(51.6, SW, -27.6, Math.PI, () => { // hot chestnut barrow, umbrella below the shot's line
    box(M.plank, 0x35606b, 0, 0.62, 0, 1.5, 0.5, 0.8); box(M.matte, C.wood, 0, 0.89, 0, 1.6, 0.05, 0.9); for (const s of [-1, 1]) wheel(s * 0.5, 0.36, -0.46, 0.36); for (const s of [-1, 1]) B.bar(M.matte, C.wood, [-0.75, 0.6, s * 0.3], [-1.5, 0.74, s * 0.3], 0.03); for (const s of [-1, 1]) post(M.matte, C.wood, 0.6 * s, 0, 0.4, 0.34, 0.03);
    B.add('tub', M.metal, 0x23282a, 0.3, 0.99, 0, 0.66, 0.18, 0.66); B.add('disc', M.matte, 0x3a2416, 0.3, 1.03, 0, 0.6, 0.6, 1, 0, -Math.PI / 2); for (let i = 0; i < 10; i++) B.add('ballS', M.matte, 0x6a3a1c, 0.3 + (rnd() - 0.5) * 0.4, 1.05, (rnd() - 0.5) * 0.4, 0.07, 0.05, 0.07); B.add('cylF', M.glow, 0xff6a22, 0.3, 0.89, 0.405, 0.3, 0.06, 0.02, 0, 0, 0, 1.2);
    for (let i = 0; i < 4; i++) B.add('cone', M.matte, 0xc8bc96, -0.35 + (i % 2) * 0.16, 1.0, -0.15 + ((i / 2) | 0) * 0.22, 0.12, 0.2, 0.12, 0, Math.PI); pane('menu3', -0.62, 1.2, 0.42, 0.17, 0.6, 0, 0.7);
    post(M.matte, C.woodPale, -0.1, 0.5, 2.44, -0.1, 0.025); if (WALKING) paperShade(-0.1, -0.1); else { B.add('cone', M.matte, 0x8a7a4a, -0.1, 2.3, -0.1, 2.5, 0.38, 2.5); B.add('cone', M.matte, 0x4a4a34, -0.1, 2.28, -0.1, 2.3, 0.3, 2.3); } bulb(0.1, 1.75, 0.25, 0.4, 1.4, false);
    block(0, 0, 0.8, 0.5, 1); puffs.push([...B.world(0.3, 1.1, 0), 0.5, 0.8]); person(0.15, -0.75, 0, 'serve', { look: { coat: 0x5a5648, pants: 0x23262a, hat: 0xb09a62 } });
  });
  pool(51.6, -28.4, 3.6, 2.6, 0.36); person(51.9, -29.2, 0.1, 'stand', { y: SW, look: { coat: 0x46606a, pants: 0x25282c } }); person(51.2, -29.0, 0.4, 'stand', { y: SW, h: 0.7, look: { coat: 0xa8884a, pants: 0x2a3440 } });
  person(43.2, -30.3, Math.PI, 'sit_talk', { y: SW, look: { coat: 0x54606a, pants: 0x20242a } }); person(44.0, -30.3, Math.PI, 'sit', { y: SW, look: { coat: 0x8a5a4a, pants: 0x25282c } });
  for (let k = 0; k < 3; k++) { const x = 42.6 + k * 8.2, z = -22.0; // clipped beds: a low brick box with a stone rim, soil, a hedge that fills it (under 1 m: the shot's camera passes)
    box(M.brick, 0x8a6a58, x, SW + 0.17, z, 5.4, 0.34, 0.9); if (WALKING) B.coated(COAT.stone, () => { for (const s of [-1, 1]) { for (let i = 0; i < 6; i++) box(M.matte, i % 3 ? 0x77746a : 0x66645b, x - 2.7 + (i + 0.5) * 0.9, SW + 0.362 + 0.003 * (i % 2), z + s * 0.4, 0.892, 0.08, 0.175); box(M.matte, 0x706d63, x + s * 2.615, SW + 0.36, z, 0.17, 0.08, 0.62); } }); /* stones laid end to end */
    else for (const s of [-1, 1]) { box(M.matte, 0x8d8f86, x, SW + 0.36, z + s * 0.4, 5.5, 0.07, 0.17); box(M.matte, 0x8d8f86, x + s * 2.67, SW + 0.36, z, 0.17, 0.07, 0.7); }
    box(M.matte, 0x1c1812, x, SW + 0.35, z, 5.2, 0.02, 0.68); if (!WALKING) box(M.matte, 0x16241a, x, SW + 0.4, z, 5.0, 0.12, 0.3); block(x, z, 2.75, 0.5, 0.6);
    if (WALKING) for (let i = 0; i < 7; i++) bush(x - 2.16 + i * 0.72, SW + 0.37, z, 0.42, 0.27 + 0.07 * Math.abs(Math.sin(x + i * 2.3)), 0.33, 76, 0.28); /* seven plants grown into one */ else for (let i = 0; i < 13; i++) leafBall(x - 2.4 + i * 0.4, SW + 0.4, z, 0.3, 13, [0x4f7a4c, 0x3f6a45, 0x5c8550][i % 3], 1.35); }
  { // net spread to dry over trestles
    const x = 62.6, z = -27.2; for (const s of [-1, 1]) { B.bar(M.matte, C.woodPale, [x + s * 1.9, SW, z - 0.5], [x + s * 1.9, SW + 1.5, z], 0.035); B.bar(M.matte, C.woodPale, [x + s * 1.9, SW, z + 0.5], [x + s * 1.9, SW + 1.5, z], 0.035); } B.bar(M.matte, C.woodPale, [x - 2.1, SW + 1.48, z], [x + 2.1, SW + 1.48, z], 0.03);
    for (const s of [-1, 1]) { for (let i = 0; i <= 14; i++) B.bar(M.matte, 0x5a5a44, [x - 1.8 + i * 0.257, SW + 1.48, z], [x - 1.8 + i * 0.257 + 0.04, SW + 0.22, z + s * 0.62], 0.008); for (let j = 1; j < 7; j++) B.bar(M.matte, 0x5a5a44, [x - 1.8, SW + 1.48 - j * 0.19, z + s * j * 0.093], [x + 1.8, SW + 1.48 - j * 0.19, z + s * j * 0.093], 0.008); }
    for (let i = 0; i < 8; i++) B.add('ballS', M.matte, 0xb07a3a, x - 1.7 + i * 0.48, SW + 0.2, z + 0.64, 0.12, 0.1, 0.1); block(x, z, 2.1, 0.6, 1.5);
  }
  { // net mender beside heaped nets
    stool(56.6, -32.3); person(56.6, -32.3, 0.5, 'mend', { y: SW, look: { coat: 0x4a4f4a, pants: 0x23262a, hat: 0xb09a62 } }); for (let i = 0; i < 5; i++) B.add('ball', M.matte, i % 2 ? 0x3e4a3c : 0x54523c, 57.6 + i * 0.3, SW + 0.2 + (i === 2 ? 0.2 : 0), -32.1 + (i % 2) * 0.35, 0.9, 0.62, 0.7, i); for (let i = 0; i < 9; i++) B.add('ball', M.matte, 0xb07a3a, 57.2 + rnd() * 1.7, SW + 0.44, -32.3 + rnd() * 0.7, 0.1, 0.09, 0.1); block(58.2, -32.0, 0.95, 0.5, 0.75);
  }
  crates(67.4, -31.9, 0.05, SW, [3, 2, 1]); crates(69.9, -32.3, -0.06, SW, [2, 2]); sacks(67.6, -29.6, 0.1); crates(77.6, -26.6, Math.PI / 2, SW, [3, 2, 1]); for (const [x, z] of [[76.4, -23.4], [77.1, -23.7], [76.8, -23.0]]) drum(x, z, SW, x === 77.1 ? 0x2f5a5e : C.rust); block(76.8, -23.4, 0.7, 0.65, 0.95);
  handcart(71.0, -22.6, 0.3, SW, 1); tricycle(68.1, -23.4, 2.9, SW, 0); for (let i = 0; i < 4; i++) basket(65.4 + (i % 2) * 0.6, SW, -31.2 - ((i / 2) | 0) * 0.6, 0.26, 0.32, [0x9fb0b4, 0, 0xb07a3a, 0x9fb0b4][i]);
  person(72.6, -31.8, Math.PI, 'carry', { y: SW, path: [[72.6, -31.8], [72.9, -24.0]], look: { coat: 0x6a5a44, pants: 0x23262a, hat: 0xb09a62 } });
  for (const [x, z] of [[72.6, -28.4]]) pool(x, z, 4.6, 3.6, 0.18);
  for (let x = 58.9; x < 70; x += 1.7) { post(M.matte, C.white, x, SW, SW + 0.75, -20.5, 0.08); B.add('cyl', M.matte, 0x1c1f20, x, SW + 0.55, -20.5, 0.175, 0.14, 0.175); block(x, -20.5, 0.1, 0.1, 0.8); } // stops for the side street
  const fender = (x) => { if (!WALKING) return B.add('ring', M.matte, 0x15181a, x, -0.35, -34.12, 0.9, 0.9, 1.6); B.skin(M.matte, 0x2a2e30, 10, 4, (u, w) => { const a = u * 2 * Math.PI, b = w * 2 * Math.PI, r = 0.34 + Math.cos(b) * 0.1; return [x + Math.cos(a) * r, -0.35 + Math.sin(a) * r, -34.13 + Math.sin(b) * 0.11]; }, { coat: COAT.hullPaint, su: 2.1, sv: 0.65 }); B.bar(M.matte, C.rope, [x, -0.02, -34.2], [x, SW + 0.03, -33.95], 0.014); };
  for (let x = 34; x < 80; x += 8) { fender(x); } for (let x = -10; x < 34; x += 7) fender(x); // tyre fenders

  // ================= along the quay rail: enamel over the old iron, a string of bulbs on short poles =================
  B.coated(COAT.iron, () => { for (const [a, b] of [[X0, -39.02], [-21.98, X1]]) { for (const y of [1.05, 0.55]) box(M.metal, 0x7d9086, (a + b) / 2, SW + y + (WALKING && y > 1 ? 0.006 : 0), -33.7, b - a, y > 1 ? (WALKING ? 0.106 : 0.094) : 0.05, y > 1 ? 0.094 : 0.05); for (let x = Math.ceil(a / 2) * 2; x <= b; x += 2) { box(M.metal, 0x6d8076, x, SW + 0.5, -33.7, 0.074, 1.0, 0.074); box(M.metal, 0x5a6a62, x, SW + 0.04, -33.7, 0.17, 0.08, 0.17); } } });
  {
    const X = [-20, -12, -4, 4, 12, 20, 28, 34, 42, 50, 58, 66, 74, 79.6], H = 2.62;
    X.forEach((x, i) => { post(M.metal, 0x6d8076, x, SW, H, -33.7, 0.03); B.add('ballS', M.metal, 0x7d9086, x, H + 0.02, -33.7, 0.1, 0.1, 0.1);
      const x1 = X[i + 1]; if (x1 === undefined) return; const sagAt = (u) => H - 0.04 - 1.5 * u * (1 - u), n = Math.round((x1 - x) / 1.6);
      sag(M.matte, 0x0c0e0f, [x, H - 0.04, -33.7], [x1, H - 0.04, -33.7], 0.375, 0.009, 5);
      for (let k = 1; k < n; k++) { const u = k / n, y = sagAt(u) - 0.09; B.add('rod', M.matte, 0x15181a, x + (x1 - x) * u, y + 0.075, -33.7, 0.035, 0.06, 0.035); B.add('ballS', M.glow, 0xffcf8a, x + (x1 - x) * u, y, -33.7, 0.095, 0.115, 0.095, 0, 0, 0, 2.6); shine(x + (x1 - x) * u, y, -33.6, 1.05, 6.5, 0xffc78c, 0.5, 0.18); halo(x + (x1 - x) * u, y, -33.7, 0.7, 0xffc27a, 0.45); } });
  }
  const kit = { THREE, B, M, group, box, lamp, halo, shine, pane, post, person, block, C };
  if (WALKING) buildMast(kit, 33.1, -33.75, SW);
  else { // foot of the old signal mast (harbour.js): plank fenders, iron bands, a bill, a lamp for the notice, rope
    const x = 33.1, z = -33.75, n = 18; for (let i = 0; i < n; i++) { const a = i / n * 2 * Math.PI, h = 2.36 + 0.1 * Math.sin(i * 5.1); if (Math.cos(a) < -0.75) continue; box(M.plank, [0x7a6248, 0x6a5440, 0x826a4e][i % 3], x + Math.sin(a) * 0.965, SW + h / 2, z + Math.cos(a) * 0.965, 0.33, h, 0.07, a); }
    for (const y of [0.45, 2.1]) for (let i = 0; i < n; i++) { const a = i / n * 2 * Math.PI; if (Math.cos(a) > -0.75) box(M.metal, 0x4a4f4e, x + Math.sin(a) * 1.01, SW + y, z + Math.cos(a) * 1.01, 0.36, 0.09, 0.025, a); }
    for (const [a, name, w, h] of [[0.75, 'poster0', 0.5, 0.7], [-0.55, 'fares', 0.62, 0.8]]) { box(M.matte, 0x2f4a42, x + Math.sin(a) * 1.03, SW + 1.42, z + Math.cos(a) * 1.03, w + 0.1, h + 0.1, 0.04, a); pane(name, x + Math.sin(a) * 1.056, SW + 1.42, z + Math.cos(a) * 1.056, w, h, a, 0.42); }
    B.bar(M.metal, C.iron, [x + 0.1, 2.5, z + 1.0], [x + 0.14, 2.66, z + 1.45], 0.02); B.add('cone', M.metal, 0x2f5f4e, x + 0.14, 2.6, z + 1.45, 0.4, 0.15, 0.4); lamp(x + 0.14, 2.5, z + 1.45, 0.075, 0xffd694, 2.6, 2.4, 7); halo(x + 0.14, 2.48, z + 1.45, 1.0); coil(x + 1.45, SW, z + 0.9, 0.3);
  }
  for (const [x, z] of [[33.2, -24.9], [46, -26.8], [54.6, -26.6], [65.4, -26.6], [75.2, -27.4], [-3.6, -25.6]]) lampPost(x, z, 2.5);

  // ================= backs of the north row =================
  for (const x of [-37, -26, -15.5, -8.5, 1, 9.4, 19, 28.5, 42.5, 51, 76.5]) { if (WALKING && onQuayShop(x, 0.6)) continue; // lamp over a back door
    B.bar(M.metal, C.iron, [x, 3.05, -10.1], [x, 3.2, -10.75], 0.02); B.add('cone', M.metal, 0x2f5f4e, x, 3.12, -10.8, 0.44, 0.16, 0.44); lamp(x, 3.02, -10.8, 0.08, 0xffd694, 2.4); halo(x, 3.02, -10.8, 1.1); pool(x, -11.6, 2.6, 2.0, 0.26); }
  for (const [x, w, c] of [[-33, 2.8, 0x4a5a56], [-12, 3.2, 0x5a4a3a], [6, 2.6, 0x3f5a5c], [24, 3.4, 0x4a5a56], [46.5, 3, 0x5a4a3a]]) { if (WALKING && onQuayShop(x, 1)) continue; box(M.metal, c, x, 2.82, -10.8, w, 0.05, 1.5, 0, 0.16); for (const s of [-1, 1]) B.bar(M.metal, C.iron, [x + s * w * 0.42, 2.05, -10.1], [x + s * w * 0.42, 2.72, -11.35], 0.018); } // tin hoods
  for (const [a, b] of [[-39.5, 35.5], [40.5, 53.5]]) { sag(M.matte, 0x0c0e0f, [a, 3.9, -10.14], [(a + b) / 2, 3.9, -10.14], 0.06, 0.02, 6); sag(M.matte, 0x0c0e0f, [(a + b) / 2, 3.9, -10.14], [b, 3.9, -10.14], 0.1, 0.02, 6); }
  for (const x of WALKING ? [] : [-35.2, -21, -3, 12, 26.4, 33.4, 48.7]) { // (walking, the fronts bring their own pipes and washing)
    post(M.metal, 0x39423f, x, 0.15, 6.4, -10.16, 0.055); post(M.metal, 0x39423f, x + 0.2, 0.15, 4.6, -10.14, 0.035); box(M.metal, 0x4a5552, x + 0.1, 1.5, -10.18, 0.5, 0.34, 0.16); }
  for (const x of WALKING ? [] : [-30, -17, 3.6, 16.4, 44.4]) { // laundry poles from first-floor windows
    B.bar(M.matte, C.woodPale, [x, 4.5, -10.1], [x + 0.2, 4.9, -12.6], 0.025); for (let k = 0; k < 4; k++) box(M.matte, [0x8a97a0, 0xc8c2ae, 0x5a7a86, 0x9a5a4a, 0xb9b28a][(k + ((x + 40) | 0)) % 5], x + 0.04 + k * 0.05, 4.22 + k * 0.08, -10.7 - k * 0.5, 0.03, 0.7 + (k % 2) * 0.16, 0.4); }
  for (const [x, z] of [[-38.4, -10.7], [-28, -10.7], [-1.2, -10.7], [14.6, -10.7], [30.6, -10.7], [31.3, -10.7], [52.6, -10.6]]) if (!(WALKING && onQuayShop(x))) bin(x, z);
  crates(-19.4, -10.8, 0.02, SW, [3, 2]); crates(8.0, -10.8, -0.03, SW, [2, 2, 1]); sacks(-5.6, -10.8, 0.05); for (const x of [20.8, 21.5]) drum(x, -10.8, SW, x > 21 ? 0x3a4f5a : C.rust); block(21.15, -10.8, 0.68, 0.32, 0.95); basket(27, SW, -10.7, 0.28, 0.34, 0x5f7a3c); basket(27.6, SW, -10.8, 0.24, 0.3);
  stool(-9.6, -11.3); person(18.2, -11.4, Math.PI + 0.5, 'smoke', { y: SW, look: { coat: 0xd0cbb8, pants: 0x23262a } });
  person(-26, -17.4, Math.PI / 2, 'push_cart', { y: 0, path: [[-26, -17.0], [26, -16.4]], look: { coat: 0x4a4438, pants: 0x23262a, hat: 0xb09a62 } });
  person(34, -28.4, -1.7, 'stroll', { y: SW, path: [[32, -29.4], [-8, -29.6]], look: { coat: 0x7a4a52, pants: 0x25282c } });
  { // parked lorry
    const lorry = (x, z, ry, c) => B.at(x, 0, z, ry, () => { // nose toward +x
      for (const wx of [-1.9, 1.95]) for (const s of [-1, 1]) { B.add('cylF', M.matte, 0x121416, wx, 0.46, s * 0.92, 0.92, 0.28, 0.92, 0, Math.PI / 2); B.add('cylF', M.metal, 0x6a7072, wx, 0.46, s * 1.07, 0.42, 0.02, 0.42, 0, Math.PI / 2); }
      box(M.metal, 0x1a1d1f, 0, 0.72, 0, 5.8, 0.18, 0.9); box(M.plank, c, -1.15, 1.0, 0, 3.7, 0.12, 2.1); for (const s of [-1, 1]) box(M.plank, c, -1.15, 1.32, s * 1.03, 3.7, 0.55, 0.06); box(M.plank, c, -3.0, 1.32, 0, 0.06, 0.55, 2.1);
      box(M.metal, c, 1.35, 1.62, 0, 1.25, 1.35, 1.9); box(M.metal, c, 1.3, 2.36, 0, 1.35, 0.14, 1.96); box(M.metal, 0x18242a, 1.985, 1.95, 0, 0.03, 0.5, 1.6); for (const s of [-1, 1]) box(M.metal, 0x18242a, 1.4, 1.95, s * 0.96, 0.8, 0.5, 0.03);
      box(M.metal, c, 2.55, 1.28, 0, 1.2, 0.72, 1.2); B.add('cylF', M.metal, c, 2.55, 1.62, 0, 1.2, 1.2, 0.3, 0, 0, Math.PI / 2); for (const s of [-1, 1]) { box(M.metal, c, 2.2, 1.02, s * 0.84, 1.5, 0.12, 0.46); B.add('ball', M.metal, 0xb8b498, 3.05, 1.24, s * 0.72, 0.18, 0.3, 0.3); } for (let k = 0; k < 6; k++) box(M.metal, 0x7a8082, 3.17, 1.25, -0.4 + k * 0.16, 0.03, 0.6, 0.04); box(M.metal, 0x7a8082, 3.25, 0.7, 0, 0.1, 0.16, 2.0);
      B.at(-1.2, 1.06, 0, 0, () => { for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) crate(-1.1 + i * 1.05, 0, -0.45 + j * 0.9, 0.95, 0.62, 0.8, 0, i === j ? C.wood : C.woodPale); sack(-0.6, 0.62, 0.1, 0.4); sack(0.3, 0.62, -0.2, 1.2); });
      if (WALKING) { // seen at arm's length: glass in its frames, door lines and handles, the firm's name, mirrors, wipers, boards and stanchions on the bed
        for (const s of [-1, 1]) { const Z = s * 0.978;
          for (const [y, h] of [[1.68, 0.035], [2.215, 0.035]]) box(M.metal, c, 1.4, y, Z, 0.86, h, 0.02); for (const x of [0.99, 1.52, 1.81]) box(M.metal, c, x, 1.95, Z, 0.035, 0.54, 0.02);
          for (const [x, w] of [[1.2, 0.055], [1.29, 0.014]]) B.add('box', M.metal, 0x2c4048, x, 1.95, s * 0.979, w, 0.4, 0.004, 0, 0, -0.55); // the sky in the glass
          for (const x of [0.86, 1.94]) box(M.matte, 0x101314, x, 1.6, s * 0.956, 0.015, 1.2, 0.006); box(M.matte, 0x101314, 1.4, 1.0, s * 0.956, 1.1, 0.015, 0.006); box(M.metal, 0xb8b498, 1.02, 1.55, s * 0.968, 0.14, 0.03, 0.025);
          pane('godown', 1.42, 1.34, s * 0.958, 0.84, 0.23, s > 0 ? 0 : Math.PI, 0.45);
          B.bar(M.metal, C.iron, [1.96, 1.78, s * 0.95], [2.14, 1.95, s * 1.16], 0.014); box(M.metal, C.iron, 2.14, 2.02, s * 1.16, 0.05, 0.24, 0.15);
          for (const y of [1.17, 1.33, 1.49]) box(M.matte, 0x14181a, -1.15, y, s * 1.062, 3.7, 0.014, 0.005); for (let k = 0; k < 5; k++) box(M.metal, C.iron, -2.95 + k * 0.9, 1.32, s * 1.07, 0.05, 0.62, 0.025);
          B.bar(M.metal, C.iron, [2.015, 1.73, s * 0.5], [2.02, 2.05, s * 0.16], 0.01); }
        box(M.metal, c, 2.006, 1.95, 0, 0.02, 0.54, 0.06); for (const y of [1.69, 2.21]) box(M.metal, c, 2.006, y, 0, 0.02, 0.035, 1.64); B.add('box', M.metal, 0x2c4048, 2.004, 1.95, 0.45, 0.004, 0.4, 0.06, 0, 0.5, 0);
        box(M.matte, 0xd8d2b8, 3.31, 0.72, 0, 0.012, 0.12, 0.42);
        // the glass takes the sky from above (flat, the windows read as black holes); wheels with a tread, rim, hub and nuts; arched wings; lamps in shells
        for (const [y, h, g] of [[2.13, 0.13, 0x3e5866], [2.0, 0.13, 0x2c414d]]) { for (const s of [-1, 1]) for (const [x, w] of [[1.255, 0.5], [1.665, 0.26]]) box(M.metal, g, x, y, s * 0.9762, w, h, 0.002); for (const z of [-0.41, 0.41]) box(M.metal, g, 2.001, y, z, 0.002, h, 0.74); }
        for (const wx of [-1.9, 1.95]) for (const s of [-1, 1]) {
          for (const [d, z, col, m] of [[0.78, 1.062, 0x07080a, M.matte], [0.5, 1.085, 0x8a9294, M.metal], [0.18, 1.1, 0x5a6264, M.metal]]) B.add('ring', m, col, wx, 0.46, s * z, d, d, d * 0.35);
          B.add('ball', M.metal, 0x8a9294, wx, 0.46, s * 1.085, 0.15, 0.15, 0.08);
          for (let k = 0; k < 6; k++) B.add('ball', M.metal, C.iron, wx + Math.cos(k * Math.PI / 3) * 0.155, 0.46 + Math.sin(k * Math.PI / 3) * 0.155, s * 1.088, 0.035, 0.035, 0.035);
          for (let k = 0; k < 7; k++) { const a = Math.PI * (0.1 + k * 0.8 / 6); B.add('box', M.metal, c, wx + Math.cos(a) * 0.56, 0.46 + Math.sin(a) * 0.56, s * 0.95, 0.25, 0.035, 0.42, 0, 0, a - Math.PI / 2); }
        }
        for (const s of [-1, 1]) { B.add('cylF', M.metal, C.iron, 2.97, 1.24, s * 0.72, 0.34, 0.16, 0.34, 0, 0, Math.PI / 2); B.add('ring', M.metal, 0xa8aeb0, 3.06, 1.24, s * 0.72, 0.3, 0.3, 0.12, Math.PI / 2); }
      }
      block(0, 0, 3.3, 1.08, 2.4);
    });
    lorry(-33, -14.3, 0, 0x3f5a50); lorry(-51, -15.2, 0.2, 0x5a4634); lorry(93, -14.6, Math.PI, 0x43545c);
  }

  // ================= west end: godown on the quay, gated goods yard on the road =================
  const gate = (x, z0, z1, h, mat = C.iron) => { const n = Math.round((z1 - z0) / 0.16); for (let i = 0; i <= n; i++) B.bar(M.metal, mat, [x, 0.05, z0 + (z1 - z0) * i / n], [x, h - 0.05, z0 + (z1 - z0) * i / n], 0.016); for (const y of [0.18, h * 0.55, h - 0.08]) box(M.metal, mat, x, y, (z0 + z1) / 2, 0.06, 0.06, z1 - z0); B.bar(M.metal, mat, [x, 0.2, z0], [x, h * 0.55, (z0 + z1) / 2], 0.02); B.bar(M.metal, mat, [x, 0.2, z1], [x, h * 0.55, (z0 + z1) / 2], 0.02); };
  {
    const red = 0x84695a, F = -40.35; // brick face of the godown
    box(M.wall, 0x5a605c, -52, -1.5, -27, 24, 3.3, 14); slab(M.flags, FL, -64, X0, -34, -20, SW + 0.012);
    box(M.brick, red, -53.2, 4.2, -27, 20.5, 8.3, 13.2); // body behind the door bay
    for (const [z0, z1, y0, y1] of [[-33.6, -30.2, 0, 8.35], [-25.4, -20.4, 0, 8.35], [-30.2, -25.4, 4.4, 8.35]]) box(M.brick, red, F - 1.3, (y0 + y1) / 2, (z0 + z1) / 2, 2.6, y1 - y0, z1 - z0);
    B.add('prism', M.brick, red, -51.8, 8.3, -27, 23, 2.6, 13.3); B.add('prism', M.metal, 0x3a4648, -51.9, 8.5, -27, 22.8, 2.75, 14.2);
    for (const y of [4.6, 8.2]) box(M.wall, 0x9a9684, F - 0.02, y, -27, 0.16, 0.24, 13.3); for (const z of [-33.4, -30.4, -25.2, -20.6]) box(M.brick, red, F + 0.03, 4.1, z, 0.14, 8.2, 0.5);
    for (const z of [-32, -22.9]) { box(M.matte, C.iron, F, 6.4, z, 0.08, 1.5, 1.3); pane(z < -30 ? 'winDark' : 'win', F + 0.06, 6.4, z, 1.15, 1.35, Math.PI / 2, 0.7); }
    box(M.matte, 0x15110d, F + 0.06, 5.5, -27.8, 0.1, 1.35, 4.9); pane('godown', F + 0.13, 5.5, -27.8, 4.7, 1.24, Math.PI / 2, 0.75); B.bar(M.metal, C.iron, [F, 6.6, -27.8], [F + 0.9, 6.7, -27.8], 0.025); lamp(F + 0.9, 6.55, -27.8, 0.12, 0xffd694, 2.6); halo(F + 0.9, 6.5, -27.8, 1.8);
    if (WALKING) { // the long side over the water, seen from the pier: piers, two rows of windows, the firm's name, down pipes
      const Z = -33.6;
      for (const y of [0.3, 4.5, 8.2]) box(M.wall, 0x77746a, -53.2, y, Z - 0.05, 20.5, y < 1 ? 0.5 : 0.2, 0.14);
      for (let i = 0; i <= 5; i++) box(M.brick, red, -63.2 + i * 4.0, 4.1, Z - 0.08, 0.5, 8.2, 0.16);
      for (let i = 0; i < 5; i++) for (const s of [-1, 1]) { const x = -61.2 + i * 4.0 + s * 0.85, lit = (i * 3 + (s > 0 ? 1 : 0)) % 7 === 2;
        box(M.matte, C.iron, x, 2.5, Z - 0.03, 1.12, 1.5, 0.05); pane(lit ? 'win' : 'winDark', x, 2.5, Z - 0.065, 1.0, 1.38, Math.PI, lit ? 0.6 : 0.9); box(M.wall, 0x77746a, x, 1.7, Z - 0.1, 1.24, 0.09, 0.2); box(M.wall, 0x77746a, x, 3.3, Z - 0.06, 1.24, 0.14, 0.12);
        if (i !== 2) { box(M.matte, C.iron, x, 6.2, Z - 0.03, 1.12, 1.25, 0.05); pane((i * 5 + (s > 0 ? 3 : 0)) % 9 === 4 ? 'winCool' : 'winDark', x, 6.2, Z - 0.065, 1.0, 1.13, Math.PI, 0.6); box(M.wall, 0x77746a, x, 5.53, Z - 0.1, 1.24, 0.08, 0.18); } }
      box(M.matte, 0x15110d, -53.2, 6.2, Z - 0.05, 3.66, 1.12, 0.08); pane('godown', -53.2, 6.2, Z - 0.1, 3.5, 0.95, Math.PI, 0.55);
      for (const x of [-59.45, -47.45]) { B.bar(M.metal, C.iron, [x, 0.3, Z - 0.2], [x, 8.3, Z - 0.2], 0.055); for (const y of [1.4, 3.6, 5.8, 8.0]) box(M.metal, C.iron, x, y, Z - 0.15, 0.2, 0.05, 0.14); }
      for (const x of [-57.2, -49.2]) { B.bar(M.metal, C.iron, [x, 4.2, Z], [x, 4.2, Z - 0.45], 0.02); B.add('cone', M.metal, 0x2f5f4e, x, 4.1, Z - 0.45, 0.4, 0.18, 0.4); lamp(x, 3.98, Z - 0.45, 0.08, 0xffd694, 2.2); halo(x, 3.96, Z - 0.45, 1.0); }
    }
    // open bay: sliding leaf half across, lit stacks inside
    if (!WALKING) { box(M.plank, 0x7a6a50, F - 2.52, 2.2, -27.8, 0.06, 4.4, 4.8); B.add('box', M.glow, 0xffb060, F - 2.47, 2.4, -27.2, 0.02, 3.4, 3.4, 0, 0, 0, 0.16); } box(M.plank, C.greenDark, F + 0.12, 2.15, -30.6, 0.1, 4.3, 2.6); box(M.metal, C.iron, F + 0.12, 4.42, -28.8, 0.12, 0.14, 7.2);
    if (WALKING) fillGodown({ B, M, C, box, post, crate, sack, drum, bulb, person, SW, rnd }, F); else B.at(F - 1.6, SW, -27, Math.PI / 2, () => { crates(-0.4, 0, 0, 0, [3, 3, 2, 1]); sacks(1.6, 0.3, 0.3, 0); crates(-2.1, -0.4, 0.1, 0, [1, 1, 1]); }); bulb(F - 1.0, 3.3, -27.2, 1.0, 1.8); pool(X0 + 1.2, -27.2, 3, 2.6, WALKING ? 0.16 : 0.42);
    for (const z of [-32.6, -23.4, -20.9]) { B.bar(M.metal, C.iron, [F, 3.7, z], [F + 0.25, 4.0, z], 0.02); B.bar(M.metal, C.iron, [F + 0.25, 4.0, z], [F + 0.75, 3.85, z], 0.02); B.add('cone', M.metal, 0x2f5f4e, F + 0.75, 3.76, z, 0.5, 0.2, 0.5); lamp(F + 0.75, 3.64, z, 0.09, 0xffd694, 2.4, 3.6, 9); halo(F + 0.75, 3.62, z, 1.2); }
    shine(F + 0.4, 2.2, -27.2, WALKING ? 1.5 : 3.2, 9, 0xffa850, 0.4, 0.5); // out of the open bay
    // painted band where the walk stops, a loading stage
    for (let i = 0; i < 8; i++) box(M.matte, i % 2 ? 0x1c1f20 : 0xb9a04a, F + 0.42, 0.42, -30.0 + i * 0.58 + 0.29, 0.12, 0.1, 0.58); for (const z of [-30, -27.7, -25.4]) post(M.metal, C.iron, F + 0.42, SW, 0.44, z, 0.05);
    block(X0 + 0.06, -27, 0.06, 7, 3);
    // yard gate on the road
    for (const z of [-20.1, -10.4]) { box(M.brick, red, X0 - 0.3, 1.9, z, 0.7, 3.8, 0.7); box(M.wall, 0x9a9684, X0 - 0.3, 3.88, z, 0.86, 0.16, 0.86); lamp(X0 - 0.3, 4.14, z, 0.17, 0xffd694, 2.0); halo(X0 - 0.3, 4.14, z, 1.5); }
    gate(X0 - 0.3, -19.75, -15.25, 3.0); gate(X0 - 0.3, -15.2, -10.75, 3.0); pane('noentry', X0 - 0.24, 1.75, -17.4, 1.5, 0.62, Math.PI / 2, 0.55); block(X0 - 0.12, -15.2, 0.06, 5.2, 3); pool(X0 + 0.8, -15, 3, 4.4, 0.2, 0xffb868, 0.03);
    box(M.brick, red, -62, 2.2, -15, 0.5, 4.4, 10.4); box(M.matte, C.greenDark, -61.7, 1.7, -14, 0.1, 3.3, 3.2); B.bar(M.metal, C.iron, [-61.7, 3.9, -14], [-60.9, 4, -14], 0.03); lamp(-60.9, 3.85, -14, 0.14, 0xffd694, 2.6); halo(-60.9, 3.85, -14, 2.2); pool(-58, -14.4, 5, 4, 0.36, 0xffb868, 0.03);
    crates(-45, -18.6, 0, 0, [3, 3, 2, 1]); crates(-48.4, -18.7, 0.05, 0, [3, 2, 1]); for (let i = 0; i < 4; i++) drum(-43.4 + i * 0.7 - 2, -11.3, 0, i % 2 ? 0x3a4f5a : C.rust);
  }

  // ================= east end: boatyard behind a slat fence, gated road =================
  {
    box(M.wall, 0x5a605c, 93, -1.5, -27, 26, 3.3, 14); slab(M.setts, 0x6d7270, X1, 106, -34, -20, SW + 0.012);
    const fence = (z0, z1) => { for (let z = z0 + 0.09; z < z1; z += 0.19) box(M.matte, rnd() < 0.5 ? 0x4f5a54 : 0x5c5648, X1 + 0.12, 1.2 + rnd() * 0.05, z, 0.03, 2.1, 0.165); for (const y of [0.6, 1.9]) box(M.matte, C.woodDark, X1 + 0.18, y, (z0 + z1) / 2, 0.07, 0.1, z1 - z0); for (let z = z0; z <= z1 + 0.1; z += (z1 - z0) / 3) box(M.matte, C.woodDark, X1 + 0.12, 1.25, z, 0.14, 2.3, 0.14); };
    fence(-33.9, -29.6); fence(-24.4, -20.3); B.at(0, SW, 0, 0, () => gate(X1 + 0.12, -29.5, -24.5, 2.3)); pane('noentry', X1 + 0.05, 1.7, -22.4, 1.4, 0.58, -Math.PI / 2, 0.5); block(X1 - 0.0, -27, 0.05, 7, 2.4);
    B.at(91.5, SW, -27.4, 0, () => { // fishing-boat hull on the slip, planked half way
      const L = 6.2, ribs = 9; const sec = (u) => { const k = 1 - Math.abs(u) ** 2.4 * 0.86; return [u * L, 1.9 * k, 0.9 + 0.55 * u * u, 3.1 + 0.75 * u * u]; };
      for (let i = 0; i < ribs; i++) { const [xa, wa, ba, ta] = sec(-1 + 2 * i / ribs), [xb, wb, bb, tb] = sec(-1 + 2 * (i + 1) / ribs);
        for (const s of [-1, 1]) { const q = (x, w, b, t, v) => [x, b + (t - b) * v, s * w * Math.sin(Math.min(1, v * 1.25) * 1.45)]; for (let j = 0; j < 4; j++) { const v0 = j / 4, v1 = (j + 1) / 4; const p = [q(xa, wa, ba, ta, v0), q(xb, wb, bb, tb, v0), q(xb, wb, bb, tb, v1), q(xa, wa, ba, ta, v1)]; const f = s > 0 ? [p[0], p[1], p[2], p[0], p[2], p[3]] : [p[0], p[2], p[1], p[0], p[3], p[2]]; if (j < 3 || i % 2) B.tris(M.matte, j === 0 ? 0x5a2a20 : j % 2 ? 0x7a5a38 : 0x6a4c30, f); } }
        for (const s of [-1, 1]) B.bar(M.matte, C.woodDark, [xa, 0, s * (wa + 0.7)], [xa, (ba + ta) / 2, s * wa * 0.9], 0.05); }
      box(M.matte, C.woodDark, 0, 0.55, 0, 11, 0.5, 0.35); for (let i = 0; i < 5; i++) box(M.matte, C.woodDark, -4.6 + i * 2.3, 0.14, 0, 0.3, 0.28, 3.6); box(M.plank, C.wood, -1.8, 3.6, 0, 2.4, 1.4, 1.7); box(M.plank, C.greenDark, -1.8, 4.36, 0, 2.8, 0.1, 2.1);
      for (const x of [-5.4, 0, 5]) { post(M.matte, C.woodPale, x, 0, 4.4, 3.0, 0.045); post(M.matte, C.woodPale, x, 0, 4.4, 2.3, 0.045); box(M.matte, C.woodPale, x, 2.4, 2.65, 0.06, 0.06, 0.9); } box(M.plank, C.woodPale, -0.2, 2.48, 2.65, 10.8, 0.05, 0.6); box(M.matte, C.woodPale, -0.2, 4.2, 3.0, 10.8, 0.06, 0.06);
      bulb(-5.4, 4.0, 2.9, 0.3, 2.0); bulb(3, 3.9, 2.9, 0.3, 2.0);
    });
    pool(88, -24.6, 5, 3.4, 0.4); pool(82.6, -27, 2.4, 3, 0.2);
    box(M.plank, 0x5a5c50, 103, 3, -27, 4, 6, 13.4); B.add('prism', M.metal, 0x3a4648, 103, 6, -27, 13.8, 2, 4.6, Math.PI / 2); pane('boatyard', 100.95, 4.6, -27, 5.6, 1.5, -Math.PI / 2, 0.75); lamp(100.4, 5.7, -27, 0.14, 0xffd694, 2.6); halo(100.3, 5.7, -27, 2); box(M.plank, C.greenDark, 100.95, 1.7, -24, 0.1, 3.1, 3); pane('win', 100.94, 2, -29.5, 1.6, 1.4, -Math.PI / 2, 0.9);
    for (let i = 0; i < 9; i++) box(M.matte, C.woodPale, 83.6 + (i % 3) * 0.34, 0.3 + ((i / 3) | 0) * 0.3, -31.4, 0.3, 0.26, 4.0); crates(84.2, -21.6, 0, SW, [3, 2]); drum(82, -22); drum(82.7, -22.2, SW, 0x3a4f5a);
    // road end
    for (const z of [-20.1, -10.4]) { box(M.brick, 0x7d7a6c, X1 + 0.3, 1.9, z, 0.7, 3.8, 0.7); box(M.wall, 0x9a9684, X1 + 0.3, 3.88, z, 0.86, 0.16, 0.86); lamp(X1 + 0.3, 4.14, z, 0.17, 0xffd694, 2.0); halo(X1 + 0.3, 4.14, z, 1.5); }
    gate(X1 + 0.3, -19.75, -15.25, 3.0); gate(X1 + 0.3, -15.2, -10.75, 3.0); pane('noentry', X1 + 0.24, 1.75, -13.2, 1.5, 0.62, -Math.PI / 2, 0.55); block(X1 + 0.12, -15.2, 0.06, 5.2, 3); pool(X1 - 0.8, -15, 3, 4.4, 0.2, 0xffb868, 0.03);
    box(M.brick, 0x7d7a6c, 106, 2.4, -15, 0.5, 4.8, 10.4); lamp(105.4, 3.9, -14, 0.14, 0xffd694, 2.6); halo(105.4, 3.9, -14, 2.2); pool(102, -14.4, 5, 4, 0.36, 0xffb868, 0.03); crates(86, -18.8, 0, 0, [3, 3, 2]); crates(88.8, -18.7, 0, 0, [2, 1]);
  }

  if (WALKING) dressQuay({ THREE, sacks, lampPost, B, M, rnd, C, SW, box, post, pane, lamp, shine, halo, pool, bulb, block, sag, bollard, coil, basket, crate, crates, sack, bench, wheel, suitcase, bundle, slab, stool });

  for (const [x, z, i] of [[-20, -33.2, 2.2], [-16, -33.2, 2.2], [-13.2, -39, 1.6], [-35.4, -30.9, 1.6]]) if (!(WALKING && x > -22 && x < -13)) shine(x, 2.2, z, i, 8, 0xffc88a, 0.35, 0.5); // out of the waiting room and the ticket windows
  for (const x of [4, 13, 22]) { shine(x, 1.7, -19.1, 1.8, 7, 0xffa850, 0.45, 0.6); shine(x, 1.5, -17.2, 0.8, 5, 0xffa850, 0); }
  if (WALKING) { // shade of the hall, the waiting room and the cooked-food stalls
    B.shadeIn([-38, 0.1, -46.5], [-13, 4.6, -31], 0.1); B.shadeIn([-2, 0.1, -28], [28, 3.6, -18], 0.1);
  }
  B.flush(group, 'harbourfront');
  // (streaks and halos fade out for the high film cameras)
  { const m = streakMesh(THREE, streaks); m.name = 'harbourfront.streaks'; m.frustumCulled = false; m.matrixAutoUpdate = false; m.visible = HAS_DOM; group.add(m); }
  warmPeople(locals, lights);

  // ================= boats: bob on the harbour's own waves =================
  const BO = makeBatch(THREE, rnd, false, WALKING ? BOAT_LAMPS : []);
  const boatFigure = (x, y, z, coat) => { BO.add('ball', M.matte, coat, x, y + 0.36, z, 0.42, 0.62, 0.34); BO.add('ball', M.matte, 0x1f2428, x + 0.16, y + 0.12, z, 0.5, 0.22, 0.42); BO.add('ball', M.matte, 0xa87a58, x + 0.03, y + 0.76, z, 0.2, 0.24, 0.2); BO.add('cone', M.matte, 0xb09a62, x + 0.03, y + 0.9, z, 0.56, 0.16, 0.56); BO.bar(M.matte, coat, [x, y + 0.55, z + 0.18], [x + 0.34, y + 0.34, z + 0.12], 0.05); BO.bar(M.matte, coat, [x, y + 0.55, z - 0.18], [x + 0.34, y + 0.34, z - 0.12], 0.05); };
  const hull = (L, W, low, high, sheer, cols, n = 10) => { // open boat along x
    const sec = (u) => { const k = 1 - Math.abs(u) ** 3 * 0.55; return [u * L / 2, W / 2 * k, low + sheer * 0.6 * u ** 4, high + sheer * u * u]; };
    for (let i = 0; i < n; i++) { const [xa, wa, ba, ta] = sec(-1 + 2 * i / n), [xb, wb, bb, tb] = sec(-1 + 2 * (i + 1) / n);
      for (const s of [-1, 1]) { const o1 = [[xa, ba, s * wa * 0.55], [xb, bb, s * wb * 0.55], [xb, tb, s * wb], [xa, ta, s * wa]]; const f = (p) => [p[0], p[1], p[2], p[0], p[2], p[3]], r = (p) => [p[0], p[2], p[1], p[0], p[3], p[2]];
        const mid = (a, b, k) => a.map((v, j) => v + (b[j] - v) * k); const band = [o1[0], o1[1], mid(o1[1], o1[2], 0.72), mid(o1[0], o1[3], 0.72)], top = [band[3], band[2], o1[2], o1[3]];
        BO.tris(M.matte, cols[0], (s > 0 ? f : r)(band)); BO.tris(M.matte, cols[1], (s > 0 ? f : r)(top)); BO.tris(M.matte, cols[2], (s > 0 ? r : f)(o1)); BO.bar(M.matte, cols[1], o1[3], o1[2], 0.05); }
      const y0 = ba + (ta - ba) * 0.35, y1 = bb + (tb - bb) * 0.35, qa = wa * 0.72, qb = wb * 0.72; BO.tris(M.matte, cols[2], [[xa, y0, qa], [xb, y1, qb], [xb, y1, -qb], [xa, y0, qa], [xb, y1, -qb], [xa, y0, -qa]]); }
    for (const e of [-1, 1]) { const [x, w, b, t] = sec(e), q = [[x, b, -w * 0.55 * e], [x, b, w * 0.55 * e], [x, t, w * e], [x, t, -w * e]]; BO.tris(M.matte, cols[0], [q[1], q[0], q[3], q[1], q[3], q[2]]); }
  };
  // sampan: hooped mat shelter, lantern, someone aboard
  const MB = WALKING ? { ...M, matte: std('matte', { color: 0xb4b2b0 }, 0, false, true) } : M; // the boats' own copy: seen from both sides, light from outside
  if (WALKING) buildSampan(BO, MB, C);
  else {
  hull(5.6, 1.7, -0.3, 0.38, 0.42, [0x4a3826, 0x2f5a5e, 0x6b5236], 8);
  for (let i = 0; i < 4; i++) BO.add('hood', M.matte, i % 2 ? 0x8a7446 : 0x76643e, -0.75 + i * 0.52, 0.34, 0, 0.56, 1.9 + (i % 2) * 0.06, 1.42 + (i % 2) * 0.05);
  BO.bar(M.matte, C.wood, [2.3, 0.5, 0.2], [-2.0, 1.35, 0.62], 0.03); BO.add('box', M.matte, C.wood, 1.7, 0.42, 0, 0.3, 0.05, 1.3); boatFigure(1.55, 0.36, 0, 0x4a5a60);
  BO.add('tub', M.matte, C.basket, 2.1, 0.3, -0.35, 0.4, 0.26, 0.4); BO.add('ball', M.glow, 0xffc070, 1.12, 1.02, 0.1, 0.13, 0.17, 0.13, 0, 0, 0, 2.4); BO.add('ring', M.matte, C.rope, -2.0, 0.2, 0, 0.5, 0.5, 0.7, 0, Math.PI / 2);
  }
  const sampanGeo = BO.geometry(MB.matte), sampanGlow = BO.geometry(M.glow);
  const SAMPANS = MOORED;
  const sampans = [new THREE.InstancedMesh(sampanGeo, WALKING ? MB.matte : M.matte.clone(), SAMPANS.length), new THREE.InstancedMesh(sampanGlow, M.glow, SAMPANS.length)];
  if (!WALKING) sampans[0].material.side = THREE.DoubleSide;
  sampans.forEach((s, i) => { s.name = `harbourfront.sampans.${i ? 'glow' : 'hull'}`; s.frustumCulled = WALKING; s.boundingSphere = new THREE.Sphere(new THREE.Vector3(31, 0, -36.5), 46); s.userData.moving = true; group.add(s); });
  // junk: high stern, two masts, one battened sail half up
  const JB = makeBatch(THREE, rnd, false, WALKING ? JUNK_LAMPS : []);
  const junk = new THREE.Group(); junk.name = 'harbourfront.junk'; junk.userData.moving = true; group.add(junk);
  if (WALKING) { buildJunk(JB, { ...MB, sign: M.sign }, C, regions.get('win')); JB.flush(junk, 'harbourfront.junk'); }
  else {
    const L = 13, n = 12, sec = (u) => { const k = 1 - Math.max(0, u) ** 3 * 0.62 - Math.max(0, -u) ** 4 * 0.25; return [u * L / 2, 2.1 * k, -0.7 + 0.8 * u ** 4, 1.0 + (u < 0 ? 1.5 * u * u : 0.95 * u * u)]; };
    for (let i = 0; i < n; i++) { const [xa, wa, ba, ta] = sec(-1 + 2 * i / n), [xb, wb, bb, tb] = sec(-1 + 2 * (i + 1) / n), da = Math.min(ta - 0.35, 1.0), db = Math.min(tb - 0.35, 1.0);
      for (const s of [-1, 1]) for (let j = 0; j < 4; j++) { const q = (x, w, b, t, v) => [x, b + (t - b) * v, s * w * (0.5 + 0.5 * Math.sin(v * 1.57))], v0 = j / 4, v1 = (j + 1) / 4, p = [q(xa, wa, ba, ta, v0), q(xb, wb, bb, tb, v0), q(xb, wb, bb, tb, v1), q(xa, wa, ba, ta, v1)];
        const f = [p[0], p[1], p[2], p[0], p[2], p[3]], r = [p[0], p[2], p[1], p[0], p[3], p[2]]; JB.tris(M.matte, j === 3 ? 0x7a3a26 : j % 2 ? 0x54402a : 0x4a3826, s > 0 ? f : r); if (j === 3) JB.tris(M.matte, 0x5a4630, s > 0 ? r : f); if (j === 3) JB.bar(M.matte, 0xa08a5c, p[3], p[2], 0.07); }
      const a = wa * 0.9, b = wb * 0.9; JB.tris(M.matte, 0x7a6244, [[xa, da, a], [xb, db, b], [xb, db, -b], [xa, da, a], [xb, db, -b], [xa, da, -a]]); }
    for (const e of [-1, 1]) { const [x, w, b, t] = sec(e), q = [[x, b, -w * 0.5 * e], [x, b, w * 0.5 * e], [x, t, w * e], [x, t, -w * e]]; JB.tris(M.matte, 0x5a3424, [q[1], q[0], q[3], q[1], q[3], q[2]]); JB.tris(M.matte, 0x4a3826, [q[0], q[1], q[3], q[1], q[2], q[3]]); }
    JB.add('box', M.plank, 0x6b5236, -3.9, 1.85, 0, 2.8, 1.7, 2.6); JB.add('box', M.plank, 0x3a4a44, -3.9, 2.74, 0, 3.2, 0.1, 3.0); JB.add('hood', M.matte, 0x8a7446, -0.9, 1.0, 0, 2.6, 2.7, 2.6);
    for (const s of [-1, 1]) for (const x of [-4.6, -3.3]) JB.add('plane', M.sign, 0xffffff, x, 1.95, s * 1.32, 0.7, 0.7, 1, s > 0 ? 0 : Math.PI, 0, 0, 1, regions.get('win'));
    for (const [x, h] of [[1.6, 10], [4.7, 6.8]]) JB.bar(M.matte, 0x5a4630, [x, 0.8, 0], [x + 0.25, h, 0], 0.11);
    const sail = (mx, y0, y1, w, col) => { const nB = 6; for (let i = 0; i < nB; i++) { const v0 = i / nB, v1 = (i + 1) / nB, W = (v) => w * (1 - 0.28 * v * v), yy = (v, u) => y0 + (y1 - y0) * v + u * (0.25 + v * 0.5), z = 0.16, p = [[mx - W(v0) * 0.72, yy(v0, 1), z], [mx + W(v0) * 0.28, yy(v0, 0), z], [mx + W(v1) * 0.28, yy(v1, 0), z], [mx - W(v1) * 0.72, yy(v1, 1), z]];
      for (const s of [0, 1]) JB.tris(M.matte, i % 2 ? col : 0x7a4a32, s ? [p[0], p[2], p[1], p[0], p[3], p[2]] : [p[0], p[1], p[2], p[0], p[2], p[3]]); JB.bar(M.matte, C.woodPale, p[0], p[1], 0.035); if (i === nB - 1) JB.bar(M.matte, C.woodPale, p[3], p[2], 0.05); } };
    sail(1.75, 2.6, 7.2, 4.4, 0x8a5638); sail(4.8, 2.3, 3.4, 2.6, 0x8a5638);
    for (const [a, b] of [[[1.85, 9.8, 0], [6.3, 1.9, 0]], [[1.85, 9.8, 0], [-6.2, 2.5, 0]], [[4.9, 6.6, 0], [6.4, 1.9, 0]]]) JB.bar(M.matte, 0x2a2418, a, b, 0.015);
    for (const [x, y] of [[-2.4, 2.4], [3.2, 1.9]]) { JB.add('ball', M.glow, 0xffc070, x, y, 0, 0.2, 0.26, 0.2, 0, 0, 0, 2.6); }
    for (let i = 0; i < 4; i++) JB.add('box', M.plank, C.woodPale, 3.0 + (i % 2) * 0.8, 1.28 + ((i / 2) | 0) * 0.5, 0.9 - (i % 2) * 0.1, 0.7, 0.5, 0.6, 0.1 * i); for (let i = 0; i < 5; i++) JB.add('ring', M.matte, 0x15181a, -4 + i * 2, 0.5, 2.05, 0.8, 0.8, 1.4);
    JB.flush(junk, 'harbourfront.junk'); junk.children.forEach((m) => { if (m.material === M.matte) m.material = sampans[0].material; });
  }
  sampans[0].material.side = THREE.DoubleSide; // (walking, only now: their light was worked out one side at a time)
  const JUNK = [4.2, -38.6, Math.PI];
  // mooring lines are slack enough not to follow the bob
  const L2 = makeBatch(THREE, rnd, false), ropes = []; // ropes: on foot their far ends ride with the boats: [y array, rest y, share of the lift, x, z]
  { const lines = [[[-0.6, 0.75, -33.1], [-1.6, 1.9, -36.9]], [[9.4, 0.75, -33.1], [10.0, 2.0, -36.9]], [[24.8, 0.75, -33.1], [22.8, 0.6, -36.3]], [[43, 0.75, -33.1], [44, 0.6, -36.6]], [[51, 0.75, -33.1], [52.8, 0.6, -36.4]], [[60, 0.75, -33.1], [60, 0.6, -36.9]], [[74, 0.75, -33.1], [73.8, 0.6, -36.5]]];
    for (const [a, b] of lines) { let p = a; for (let i = 1; i <= 6; i++) { const u = i / 6, q = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u - 1.2 * u * (1 - u), a[2] + (b[2] - a[2]) * u]; L2.bar(M.matte, C.rope, p, q, 0.022); p = q; } } }
  L2.flush(group, 'harbourfront.lines');
  if (SHADED) { const m = group.children.at(-1), P = m.geometry.attributes.position, ends = [-1.6, 10, 22.8, 44, 52.8, 60, 73.8]; m.userData.moving = true; // which line a point is on: the one whose way it lies on
    const from = [-0.6, 9.4, 24.8, 43, 51, 60, 74], back = [-36.9, -36.9, -36.3, -36.6, -36.4, -36.9, -36.5];
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i); let k = 0; for (let j = 1; j < 7; j++) if (Math.abs(x - (from[j] + ends[j]) / 2) < Math.abs(x - (from[k] + ends[k]) / 2)) k = j; ropes.push([P.getY(i), k, Math.min(1, Math.max(0, (z + 33.1) / (back[k] + 33.1)))]); }
    ropes.move = (t) => { const lift = ends.map((x, k) => waveHeight(x, back[k], t)); ropes.forEach(([y, k, u], i) => P.setY(i, y + u * lift[k])); P.needsUpdate = true; }; }

  // ================= lights, glow and steam =================
  for (const [x, y, z, col, i, r] of [[13, 3.0, -21.6, 0xffb060, 34, 15], [-26, 2.3, -33.2, 0xffc27a, 17, 14], [-26, 2.2, -62, 0xffc27a, 13, 14]]) { const l = new THREE.PointLight(col, i, r, 2); l.position.set(x, y, z); l.name = 'harbourfront.light'; group.add(l); }
  // camera-facing glow cards with a size of their own, as one Points object
  const points = (name, n, opacity) => {
    const g = new THREE.BufferGeometry(); for (const [k, s] of [['position', 3], ['color', 3], ['aSize', 1]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * s), s));
    const m = new THREE.PointsMaterial({ name, map: WALKING && name === 'halo' ? card(GLARE) : radial, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity, sizeAttenuation: true, ...(name === 'halo' ? glowBlend(THREE) : {}) });
    m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('uniform float size;', 'attribute float aSize;').replace('gl_PointSize = size;', 'gl_PointSize = aSize * projectionMatrix[1][1]; vColor.rgb *= mix(1.0, 0.3, smoothstep(10.0, 55.0, -mvPosition.z));'); if (WALKING) s.vertexShader = s.vertexShader.replace('#include <logdepthbuf_vertex>', `gl_PointSize *= ${SHRINK};${name === 'halo' ? ' vColor.rgb *= smoothstep( 1.5, 8.0, -mvPosition.z );' : ''}\n#include <logdepthbuf_vertex>`); };
    const p = new THREE.Points(g, m); p.name = `harbourfront.${name}`; p.visible = HAS_DOM; group.add(p); return g;
  };
  const haloGeo = points('halo', halos.length, 1);
  halos.forEach(([x, y, z, s, c], i) => { haloGeo.attributes.position.setXYZ(i, x, y, z); if (WALKING) { c.multiplyScalar(1.9); if (c.r > c.b * 1.2) { c.g *= 0.86; c.b *= 0.66; } } haloGeo.attributes.color.setXYZ(i, c.r, c.g, c.b); haloGeo.attributes.aSize.setX(i, s * 2); });
  haloGeo.computeBoundingSphere();
  const PUFF = 9, steamGeo = points('steam', puffs.length * PUFF, 1);
  steamGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(13, 2, -21), 20);

  const mat4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), pv = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), sway = new THREE.Quaternion();
  const ride = (x, z, yaw, len, t, damp) => { // height, pitch and roll from the water under bow, stern and sides
    const c = Math.cos(yaw), s = Math.sin(yaw), w = (a, b) => waveHeight(x + c * a + s * b, z - s * a + c * b, t);
    const a = w(len / 2, 0), b = w(-len / 2, 0), l = w(0, 0.8), r = w(0, -0.8);
    e.set(-(l - r) / 1.6 * 0.5 * damp + 0.02 * Math.sin(1.1 * t + x), yaw, (a - b) / len * damp, 'YXZ'); q.setFromEuler(e); pv.set(x, (a + b) / 2, z);
    if (SHADED) { if (len < 10) q.multiply(sway.setFromEuler(e.set(0.03 * Math.sin(1.45 * t + 1.7 * x), 0.02 * Math.sin(0.37 * t + x), 0.01 * Math.sin(1.05 * t + x)))); } // on the drawn water, and rolling a little of its own
    else if (WALKING && len < 10) { pv.y += 0.035 * Math.sin(1.25 * t + x) + 0.02 * Math.sin(2.1 * t + 2.0 * x); q.multiply(sway.setFromEuler(e.set(0.05 * Math.sin(1.45 * t + 1.7 * x), 0.03 * Math.sin(0.37 * t + x), 0.022 * Math.sin(1.05 * t + x)))); } // by the wall the chop slaps back: a moored boat is never still
    return mat4.compose(pv, q, one);
  };
  function update(t) {
    SAMPANS.forEach(([x, z, yaw], i) => { ride(x, z + 0.06 * Math.sin(0.5 * t + i), yaw, 5.6, t, 1); sampans[0].setMatrixAt(i, mat4); sampans[1].setMatrixAt(i, mat4); });
    sampans.forEach((s) => { s.instanceMatrix.needsUpdate = true; });
    ropes.move?.(t); ride(...JUNK, 13, t, 0.7); junk.position.setFromMatrixPosition(mat4); junk.quaternion.setFromRotationMatrix(mat4);
    const P = steamGeo.attributes.position, K = steamGeo.attributes.color, S = steamGeo.attributes.aSize;
    puffs.forEach(([x, y, z, h, g], i) => { for (let k = 0; k < PUFF; k++) { const j = i * PUFF + k, u = ((t * 0.32 + k / PUFF + i * 0.137) % 1 + 1) % 1, a = g * 0.085 * Math.sin(Math.PI * Math.sqrt(u)); P.setXYZ(j, x + 0.22 * u * Math.sin(2.1 * t + k * 2.4 + i) * h + 0.25 * u * h, y + u * 1.7 * h, z + 0.12 * u * Math.cos(1.7 * t + k * 1.9) * h); K.setXYZ(j, a, a * 0.95, a * 0.86); S.setX(j, (0.25 + 0.95 * u) * h); } });
    for (const k of ['position', 'color', 'aSize']) steamGeo.attributes[k].needsUpdate = true;
  }
  update(0);

  const positions = new Float32Array(walkRects.length * 12), indices = new Uint32Array(walkRects.length * 6);
  walkRects.forEach(([x0, x1, z0, z1, y], i) => { positions.set([x0, y, z0, x0, y, z1, x1, y, z1, x1, y, z0], i * 12); const v = i * 4; indices.set([v, v + 1, v + 2, v, v + 2, v + 3], i * 6); });
  return {
    group, walkable: { positions, indices },
    lanes: [], tramTrack: null, crosswalks: [], signals: [], spawns: { pedestrians: [], vehicles: [] },
    colliders, locals, update,
    anchors: { 'harbourfront.pierHall': [-26, SW, -40], 'harbourfront.stalls': [13, SW, -23], 'harbourfront.shed': [-26, SW, -65] },
  };
}
