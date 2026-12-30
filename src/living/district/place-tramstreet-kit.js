// Building kit for the tram street place: every solid is merged per region into a few vertex-coloured meshes,
// and the light of the stall bulbs is baked into the vertices, so a market with ~60 lamps needs no Light objects.
// Local frames nest: kit.at(x, y, z, ry, fn) runs fn with everything it adds placed in that frame.

import { WALKING, SHADED, GLARE, SHRINK, glowBlend, signFont } from './walking.js';
import { streakShaders, streakBlend, WET_NOW } from './wet-streaks.js';
import { signScale } from '../quality.js';
import { hang } from '../actors/cloth-wind.js';
import { cornerShade } from './room-light.js';
import { COAT, coatMaps, coatOf, shadeGrid, wearCoat } from './place-coats.js';

export const SW = 0.15; // pavement top, same as crossing.js

export function rngFor(seed, name) {
  let h = 2166136261;
  for (const c of `${seed}:${name}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const CJK = '"WingKeeSign","Noto Sans CJK HK","Noto Sans CJK TC","PingFang TC",sans-serif';
const hasDoc = () => typeof document !== 'undefined';

export function createKit(THREE, { seed = 1723, name = 'place', atlasSize: ATLAS = 2048 } = {}) {
  let source = rngFor(seed, name); const extra = rngFor(seed, `${name}.walk`), rnd = () => source();
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const buckets = new Map();   // `${region}|${mat}` -> { pos, nor, uv, col, bake, idx }
  const lights = [], halos = [], colliders = [], locals = [], steams = [], shade = [];
  let region = 'main', frame = new THREE.Matrix4(), yaw = 0;
  const o = new THREE.Object3D(), m4 = new THREE.Matrix4(), n3 = new THREE.Matrix3(), v = V(), c = new THREE.Color();

  // ---------- templates (indexed, unit sized) ----------
  const cache = new Map();
  const tpl = (key, make) => { if (!cache.has(key)) cache.set(key, make()); return cache.get(key); };
  const segs = (s, step, max) => Math.max(1, Math.min(max, Math.round(s / step)));

  const bucket = (m) => { // everything opaque is one mesh per region; panels and glass are few, so one mesh each
    const k = m === 'sign' || m === 'glass' ? `all|${m}` : `${region}|solid`;
    if (!buckets.has(k)) buckets.set(k, { pos: [], nor: [], uv: [], col: [], glow: [], rough: [], idx: [], face: [], coat: [] });
    return buckets.get(k);
  };
  // color: hex, or (i, x, y, z) => hex for per-vertex colour. glow: self-light, a multiple of the colour.
  // shape, sx, sy, sz: what it is and how big, for the coat it wears when walking (place-coats.js)
  const kinds = new Map(), R0 = 50; // round things have no edge along their girth: their face is moved far from both ends
  function push(geo, color, matrix, { m = 'matte', glow = 0, vary = 0.08, uvRect, coat } = {}, shape = null, sx = 1, sy = 1, sz = 1) {
    const b = bucket(m), base = b.pos.length / 3, P = geo.attributes.position, N = geo.attributes.normal, U = geo.attributes.uv;
    m4.multiplyMatrices(frame, matrix); n3.getNormalMatrix(m4);
    const k = 1 + (rnd() - 0.5) * 2 * vary;
    if (typeof color !== 'function') c.set(color);
    for (let i = 0; i < P.count; i++) {
      if (typeof color === 'function') c.set(color(i, P.getX(i), P.getY(i), P.getZ(i)));
      v.fromBufferAttribute(P, i).applyMatrix4(m4);
      const dirt = m === 'glow' || m === 'sign' ? 1 : 0.55 + 0.45 * Math.min(1, Math.max(0, (v.y - SW) / 0.35)); // damp and grime near the ground
      b.pos.push(v.x, v.y, v.z);
      v.fromBufferAttribute(N, i).applyMatrix3(n3).normalize(); b.nor.push(v.x, v.y, v.z);
      const u = U ? U.getX(i) : 0, w = U ? U.getY(i) : 0;
      if (uvRect) b.uv.push(uvRect[0] + (uvRect[2] - uvRect[0]) * u, uvRect[1] + (uvRect[3] - uvRect[1]) * w); else b.uv.push(u, w);
      b.col.push(c.r * k * dirt, c.g * k * dirt, c.b * k * dirt); b.glow.push(m === 'glow' ? -(glow || 1) : glow); b.rough.push(m === 'gloss' ? 0.3 : 0.88);
    }
    if (WALKING && m !== 'sign' && m !== 'glass') {
      let kind = m === 'glow' || !shape || glow > 0.3 ? 0 : coat ?? (typeof color === 'function' ? 0 : -1);
      if (kind < 0) { const dims = [sx, sy, sz].sort((p, q) => q - p), id = `${color}${m}${shape}${dims[1] > 0.32}${dims[1] > 0.4}`; if (!kinds.has(id)) kinds.set(id, coatOf(THREE, color, m === 'gloss', shape, dims)); kind = kinds.get(id); }
      const id = kind + 0.02 + 0.96 * ((b.pos.length * 0.618034 + color * 0.37) % 1 || 0), per = 2 * Math.PI * Math.max(sx, sz);
      for (let i = 0; i < P.count; i++) {
        let f = [0, 0, 1, 1];
        if (shape === 'box') { const X = Math.abs(N.getX(i)) > 0.5, Y = Math.abs(N.getY(i)) > 0.5, [p, q, w, h] = X ? [P.getZ(i), P.getY(i), sz, sy] : Y ? [P.getX(i), P.getZ(i), sx, sz] : [P.getX(i), P.getY(i), sx, sy]; f = [(p + 0.5) * w, (q + 0.5) * h, w, h]; if (h > w || (kind === COAT.boards && Y === false)) f = [f[1], f[0], h, w]; }
        else if (shape === 'cloth') f = [U.getX(i) * sx, U.getY(i) * sy, sx, sy];
        else if (shape === 'round' && Math.abs(N.getY(i)) > 0.95) f = [P.getX(i) * sx + R0, P.getZ(i) * sz + R0, 2 * R0, 2 * R0];
        else if (shape) f = [U.getY(i) * sy, U.getX(i) * per + R0, shape === 'ball' ? 1e3 : sy, 2 * R0 + per];
        b.face.push(...f); b.coat.push(id);
      }
    }
    const I = geo.index;
    if (I) for (let i = 0; i < I.count; i++) b.idx.push(base + I.getX(i)); else for (let i = 0; i < P.count; i++) b.idx.push(base + i);
  }
  const place = (x, y, z, sx, sy, sz, q = {}) => {
    o.position.set(x, y, z); o.rotation.set(q.rx ?? 0, q.ry ?? 0, q.rz ?? 0, q.order ?? 'YXZ'); o.scale.set(sx, sy, sz); o.updateMatrix(); return o.matrix;
  };

  const K = {
    THREE, rnd, colliders, locals,
    pick: (list) => list[Math.floor(rnd() * list.length)],
    jit: (a) => (rnd() - 0.5) * 2 * a,
    region(r) { region = r; },
    apart(fn) { const was = source; source = extra; fn(); source = was; }, // things only a walker sees: they draw their own chances, so the rest of the street stays as it is
    at(x, y, z, ry, fn) {
      const f0 = frame, y0 = yaw;
      frame = f0.clone().multiply(new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z)); yaw += ry;
      fn(K); frame = f0; yaw = y0;
    },
    world(x, y, z) { return V(x, y, z).applyMatrix4(frame); },
    box(color, x, y, z, sx, sy, sz, q = {}) {
      const e = frame.elements, FINE = WALKING && (e[14] > 74 || e[14] < 0) ? 0.55 : 0.7, g = q.fine === 0 ? [1, 1, 1] : WALKING ? [segs(sx, FINE, 12), segs(sy, FINE, 6), segs(sz, FINE, 12)] : [segs(sx, 0.7, 8), segs(sy, 0.7, 4), segs(sz, 0.7, 8)]; // baked light needs vertices on long faces
      push(tpl(`b${g}`, () => new THREE.BoxGeometry(1, 1, 1, ...g)), color, place(x, y, z, sx, sy, sz, q), q, 'box', sx, sy, sz);
    },
    cyl(color, x, y, z, rt, rb, h, q = {}) {
      const seg = q.seg ?? (WALKING ? (Math.max(rt, rb) < 0.05 ? 7 : 12) : Math.max(rt, rb) < 0.09 ? 7 : 9), r = Math.max(rt, rb), hs = segs(h, 0.8, 4), open = !!q.open, base = !!(q.base || q.rx || q.rz); // an upright one never shows its underside
      push(tpl(`c${seg},${hs},${(rt / r).toFixed(3)},${(rb / r).toFixed(3)},${open},${base}`, () => { const g = new THREE.CylinderGeometry(rt / r, rb / r, 1, seg, hs, open); if (!open && !base) g.setIndex([...g.index.array].slice(0, -seg * 3)); return g; }), color, place(x, y, z, r, h, r, q), q, 'round', r, h, r);
    },
    ball(color, x, y, z, rx, ry = rx, rz = rx, q = {}) {
      const s = q.seg ?? (Math.max(rx, ry, rz) < 0.1 ? 6 : 8);
      push(tpl(`s${s}`, () => new THREE.SphereGeometry(1, s, Math.max(4, Math.round(s * 0.7)))), color, place(x, y, z, rx, ry, rz, q), q, 'ball', rx, Math.PI * ry, rz);
    },
    lathe(color, x, y, z, profile, q = {}) {
      push(tpl(`l${JSON.stringify(profile)}${q.seg ?? 12}`, () => new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(r, h)), q.seg ?? 12)), color, place(x, y, z, q.s ?? 1, q.s ?? 1, q.s ?? 1, q), q, 'turned', 0.15, 0.6, 0.15);
    },
    ring(color, x, y, z, r, tube, q = {}) {
      const s = WALKING && r > 0.1 ? Math.max(q.seg ?? 0, 22) : q.seg ?? 14; // a hoop shows its corners to someone standing at it
      push(tpl(`t${s},${(tube / r).toFixed(3)}`, () => new THREE.TorusGeometry(1, tube / r, 4, s)), color, place(x, y, z, r, r, r, q), q);
    },
    rod(color, a, b, r = 0.02, q = {}) { // straight bar between two points
      const p = V(...a), d = V(...b).sub(p), len = d.length();
      const s = q.seg ?? 5, g = tpl(`r${s}`, () => new THREE.CylinderGeometry(1, 1, 1, s, 1, true));
      const quat = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize());
      push(g, color, new THREE.Matrix4().compose(p.addScaledVector(d, 0.5), quat, V(r, len, r)), q, 'rod', r, len, r);
    },
    // Any geometry; color: hex, null for the colours it carries itself, or a function as in push()
    mesh(geo, color, q = {}, matrix = new THREE.Matrix4()) {
      const C = geo.attributes.color; push(geo, color ?? ((i) => c.setRGB(C.getX(i), C.getY(i), C.getZ(i))), matrix, { vary: 0, ...q }, q.shape ?? null);
    },
    // Cloth: a surface fn(u, v) -> [x, y, z], both sides, optionally striped along u. Thin and translucent under a bulb.
    dangle(y, fn) { return K.hung(y, fn, 1, 2); }, // the same for a thing that keeps its shape, like a paper lantern
    hung(y, fn, k = 1, stiff = 0) { // what fn puts up hangs from height y and moves with the wind (actors/cloth-wind.js); k: how freely
      if (!SHADED) return fn(); const had = new Map(); for (const [m, b] of buckets) had.set(m, b.pos.length / 3); const top = K.world(0, y, 0).y; fn();
      for (const [m, b] of buckets) if (m.endsWith('solid')) { b.sway ??= []; for (let i = had.get(m) ?? 0; i < b.pos.length / 3; i++) { const v = Math.min(1, Math.max(0, top - b.pos[i * 3 + 1])) * k; b.sway[i] = v && stiff + v; } }
    },
    // Out of doors a sheet moves by itself: an upright one hangs from its top edge, a roof lifts in the middle, what lies flat lies still.
    cloth(color, fn, nu, nv, q = {}) {
      if (!SHADED || /^(interiors|tram)$/.test(name)) return K.sheet(color, fn, nu, nv, q);
      let lo = 1e9, hi = -1e9, x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const u of [0, 0.25, 0.5, 0.75, 1]) for (const v of [0, 0.5, 1]) { const [x, y, z] = fn(u, v); lo = Math.min(lo, y); hi = Math.max(hi, y); x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
      const flat = Math.min(x1 - x0, z1 - z0), tall = hi - lo;
      if (flat < 0.6 * tall) return K.hung(hi, () => K.sheet(color, fn, nu, nv, q), hi < 1 ? 0.4 : tall > 1.6 ? 0.3 : 1); // aprons and back walls are tied at the foot
      if (hi < 1.8) return K.sheet(color, fn, nu, nv, q);
      const at = new Map(); for (const [m, b] of buckets) at.set(m, b.pos.length / 3); K.sheet(color, fn, nu, nv, q);
      for (const [m, b] of buckets) if (m.endsWith('solid')) { b.sway ??= []; for (let i = at.get(m) ?? 0; i < b.pos.length / 3; i++) b.sway[i] = -Math.sin(Math.PI * Math.min(1, Math.max(0, b.uv[i * 2 + 1]))); }
    },
    sheet(color, fn, nu, nv, q = {}) {
      const g = new THREE.BufferGeometry(), pos = [], uv = [], idx = [];
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { pos.push(...fn(i / nu, j / nv)); uv.push(i / nu, j / nv); }
      if (q.stripe) { // hard stripes: one strip of quads per band, vertices not shared
        pos.length = uv.length = 0;
        for (let i = 0; i < nu; i++) for (let j = 0; j <= nv; j++) for (const e of [0, 1]) { pos.push(...fn((i + e) / nu, j / nv)); uv.push((i + e) / nu, j / nv); }
        for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = (i * (nv + 1) + j) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      } else for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i; idx.push(a, a + 1, a + nu + 1, a + 1, a + nu + 2, a + nu + 1); }
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      const band = q.shade ? (i) => q.shade(uv[i * 2], uv[i * 2 + 1]) : q.stripe ? (i) => (Math.floor(i / ((nv + 1) * 2)) % 2 ? q.stripe : color) : color; // shade(u, v): a colour of its own at every point
      const id = new THREE.Matrix4(), run = (f) => { let l = 0, a = f(0); for (let i = 1; i <= 6; i++) { const b = f(i / 6); l += Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); a = b; } return l; }, L = [run((t) => fn(t, 0.5)), run((t) => fn(0.5, t)), 1];
      g.setIndex(idx); g.computeVertexNormals(); push(g, band, id, { coat: COAT.cloth, ...q }, 'cloth', ...L);
      g.setIndex(idx.map((_, i) => idx[i - (i % 3) + [0, 2, 1][i % 3]])); g.computeVertexNormals(); push(g, band, id, { coat: COAT.cloth, ...q }, 'cloth', ...L);
    },
    // ---------- light ----------
    light(x, y, z, { color = 0xffb868, i = 1, r = 5.5 } = {}) {
      const p = K.world(x, y, z), k = new THREE.Color(color); lights.push({ p, c: [k.r * i, k.g * i, k.b * i], r }); return p;
    },
    halo(x, y, z, size = 0.8, color = 0xffb868, k = 0.35, streak = 1) { const q = new THREE.Color(color); halos.push({ p: K.world(x, y, z), size, c: [q.r * k, q.g * k, q.b * k], streak }); },
    bulb(x, y, z, { color = 0xffb868, i = 1, r = 5.5, cord = 0.35, shade: sh = 0x3d5a4c, halo = 0.75 } = {}) {
      if (cord) K.rod(0x15181a, [x, y, z], [x, y + cord, z], 0.008, { seg: 3 });
      if (sh !== null) K.cyl(sh, x, y + 0.1, z, 0.04, 0.17, 0.12, { base: true, seg: 10, glow: 0.06 });
      const k = new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.45);
      K.ball(k.getHex(), x, y, z, 0.045, 0.055, 0.045, { m: 'glow', glow: 3, seg: 6, vary: 0 });
      K.light(x, y - 0.03, z, { color, i, r }); K.halo(x, y, z, halo, color);
    },
    // ---------- text and pictures: cells of one canvas atlas ----------
    cell(key, w, h, draw) { // w, h in atlas pixels; draw(ctx, w, h) with the origin at the cell corner
      if (!cells.has(key)) {
        if (shelf.x + w + 4 > ATLAS) { shelf.x = 0; shelf.y += shelf.h + 4; shelf.h = 0; }
        if (shelf.y + h > ATLAS) throw new Error('tramstreet atlas full');
        cells.set(key, { x: shelf.x, y: shelf.y, w, h, draw }); shelf.x += w + 4; shelf.h = Math.max(shelf.h, h);
      }
      const t = cells.get(key);
      return [(t.x + 0.5) / ATLAS, 1 - (t.y + t.h - 0.5) / ATLAS, (t.x + t.w - 0.5) / ATLAS, 1 - (t.y + 0.5) / ATLAS];
    },
    picture(uvRect, x, y, z, w, h, q = {}) { // one-sided printed panel facing +z of the frame (ry turns it)
      push(tpl('p', () => new THREE.PlaneGeometry(1, 1)), hasDoc() ? 0xffffff : 0x6b5a40, place(x, y, z, w, h, 1, q), { ...q, m: 'sign', uvRect, vary: 0 });
    },
    // ---------- things a walker meets ----------
    collide(x, y, z, hx, hy, hz, ry = 0) {
      const p = K.world(x, y, z); colliders.push({ type: 'box', center: [p.x, p.y, p.z], half: [hx, hy, hz], rotY: yaw + ry });
      if (p.y - hy < 0.6) shade.push([p.x, p.z, hx + 0.22, hz + 0.22, yaw + ry]);
    },
    // Person at local (x, z) facing local yaw `a` (0 = +z).
    who(act, x, z, a, look = {}, extra = {}) {
      const p = K.world(x, 0, z), one = { pos: [p.x, SW, p.z], yaw: yaw + a, act, look, phase: +(rnd() * 10).toFixed(3), ...extra };
      if (extra.path) one.path = extra.path.map(([px, pz]) => { const q = K.world(px, 0, pz); return [q.x, q.z]; });
      locals.push(one); return one;
    },
    steam(x, y, z, n = 5, size = 0.5, rise = 1.1, k = 0.1) { const p = K.world(x, y, z); for (let i = 0; i < n; i++) steams.push({ p, size, rise, k, u: i / n, a: rnd() * 6.28, w: 0.13 + rnd() * 0.05 }); },
    irradiance, finish,
  };

  // the same, with the shade of the solids and the mean direction the light comes from (its length: how much the lamps agree)
  const E6 = new Float64Array(6);
  function lampsAt(px, py, pz, nx, ny, nz, near, grid) {
    let r = 0, g = 0, b = 0, ax = 0, ay = 0, az = 0, sum = 0, fr = 0, fg = 0, fb = 0; const down = 0.09 + 0.07 * Math.max(0, -ny) + 0.05 * (1 - Math.abs(ny)); // what floor and walls throw back
    for (const l of near) {
      const dx = l.p.x - px, dy = l.p.y - py, dz = l.p.z - pz, d2 = dx * dx + dy * dy + dz * dz; if (d2 > l.r * l.r) continue;
      const d = Math.sqrt(d2) + 1e-4, nl = ((nx * dx + ny * dy + nz * dz) / d + 0.25) / 1.25, e2 = (d / l.r) * (d / l.r), w = 1 - e2 * e2, far = down * w * w / (0.8 + d2); fr += l.c[0] * far; fg += l.c[1] * far * 0.86; fb += l.c[2] * far * 0.72; if (nl <= 0) continue; let a = nl * w * w / (0.22 + d2); if (grid && a * l.c[0] > 0.012) a *= grid.lit(px, py, pz, nx, ny, nz, l.p.x, l.p.y, l.p.z);
      r += l.c[0] * a; g += l.c[1] * a; b += l.c[2] * a; const q = a * (l.c[0] + l.c[1]); ax += dx / d * q; ay += dy / d * q; az += dz / d * q; sum += q;
    }
    if (sum > 0) { E6[0] = r + fr; E6[1] = g + fg; E6[2] = b + fb; E6[3] = ax / sum; E6[4] = ay / sum; E6[5] = az / sum; } else { E6[0] = fr; E6[1] = fg; E6[2] = fb; E6[3] = E6[4] = E6[5] = 0; }
    return E6;
  }

  const cells = new Map(), shelf = { x: 0, y: 0, h: 0 };

  function irradiance(px, py, pz, nx, ny, nz, wrap = 0.25, near = lights) {
    let r = 0, g = 0, b = 0;
    for (const l of near) {
      const dx = l.p.x - px, dy = l.p.y - py, dz = l.p.z - pz, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > l.r * l.r) continue;
      const d = Math.sqrt(d2) + 1e-4, nl = nx === null ? 0.6 : ((nx * dx + ny * dy + nz * dz) / d + wrap) / (1 + wrap);
      if (nl <= 0) continue;
      const w = 1 - (d / l.r) ** 4, a = nl * w * w / (0.22 + d2);
      r += l.c[0] * a; g += l.c[1] * a; b += l.c[2] * a;
    }
    return [r, g, b];
  }

  // grounds: [x0, x1, z0, z1] pavement rectangles that catch the baked light; dim(x, z) -> 0..1 for shade under tables.
  function finish(group, { grounds = [], exposure = 1.7, solids = [], within, cell = 0.08, mood } = {}) { // mood(e, open, x, y, z) -> true: on foot, a room; it grades the light (room-light.js)
    // lights binned in 6 m columns along x: each vertex only looks at the lamps near it
    const bins = new Map();
    lights.forEach((l) => { for (let k = Math.floor((l.p.x - l.r) / 6); k <= Math.floor((l.p.x + l.r) / 6); k++) { if (!bins.has(k)) bins.set(k, []); bins.get(k).push(l); } });
    const near = (x) => bins.get(Math.floor(x / 6)) ?? [];

    const grid = WALKING ? shadeGrid([...[...buckets].filter(([k]) => k.endsWith('solid')).map(([, b]) => [b.pos, b.idx]), ...solids], cell, ...(within ?? [])) : null, maps = WALKING ? coatMaps(THREE) : null;
    let atlas = null;
    if (hasDoc() && cells.size) {
      const cv = document.createElement('canvas'); cv.width = cv.height = ATLAS * signScale;
      const ctx = cv.getContext('2d'); if (signScale !== 1) ctx.scale(signScale, signScale);
      atlas = new THREE.CanvasTexture(cv); atlas.colorSpace = THREE.SRGBColorSpace; atlas.anisotropy = 16;
      const paint = () => {
        for (const t of cells.values()) { ctx.save(); ctx.translate(t.x, t.y); ctx.beginPath(); ctx.rect(0, 0, t.w, t.h); ctx.clip(); t.draw(ctx, t.w, t.h); ctx.restore(); }
        atlas.needsUpdate = true;
      };
      paint();
      if (!signFont.in && typeof FontFace !== 'undefined') new FontFace('WingKeeSign', `url(${new URL('../assets/fonts/wk-sign.woff2', import.meta.url).href})`).load().then((f) => { document.fonts.add(f); paint(); }, () => {});
    }
    // standard material plus the baked lamp light: emission = albedo * bake
    const baked = (id, opt, rough) => {
      const m = new THREE.MeshStandardMaterial({ name: `${name}.${id}`, vertexColors: true, ...opt });
      m.onBeforeCompile = (s) => {
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 bake;\nvarying vec3 vBake;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBake = bake;');
        if (rough) { s.vertexShader = s.vertexShader.replace('attribute vec3 bake;', 'attribute vec3 bake;\nattribute float rough;\nvarying float vRough;').replace('vBake = bake;', 'vBake = bake;\nvRough = rough;'); if (SHADED) hang(s); }
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vBake;').replace('#include <emissivemap_fragment>', maps && rough ? '#include <emissivemap_fragment>' : '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vBake;');
        if (rough) s.fragmentShader = s.fragmentShader.replace('varying vec3 vBake;', 'varying vec3 vBake;\nvarying float vRough;').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = vRough;');
        if (maps && rough) wearCoat(s, maps, 'vBake');
      };
      m.customProgramCacheKey = () => `baked-lamps${rough ? '-rough' : ''}${maps && rough ? '-coat' : ''}`;
      return m;
    };
    const mats = {
      solid: baked('solid', { roughness: 0.88, metalness: 0.02 }, true),
      sign: baked('sign', { roughness: 0.6, metalness: 0, map: atlas }),
      glass: new THREE.MeshStandardMaterial({ name: `${name}.glass`, vertexColors: true, roughness: 0.08, metalness: 0.2, transparent: true, opacity: 0.22, depthWrite: false }),
    };
    let tris = 0;
    for (const [key, b] of buckets) {
      const mat = key.split('|')[1], n = b.pos.length / 3, bake = new Float32Array(n * 3), col = new Float32Array(b.col), dir = grid && mat === 'solid' ? new Float32Array(n * 3) : null;
      for (let i = 0; i < n; i++) {
        const g = b.glow[i];
        if (g < 0) { bake.fill(-g, i * 3, i * 3 + 3); continue; } // a lamp: light of its own only
        if (dir) {
          const x = b.pos[i * 3], y = b.pos[i * 3 + 1], z = b.pos[i * 3 + 2], u = b.nor[i * 3], v = b.nor[i * 3 + 1], w = b.nor[i * 3 + 2], e = lampsAt(x, y, z, u, v, w, near(x), grid), seen = grid.open(x, y, z, u, v, w), k = mood?.(e, seen, x, y, z) ? cornerShade(seen) : 0.28 + 0.72 * Math.min(1, seen * 1.12);
          for (let q = 0; q < 3; q++) { bake[i * 3 + q] = e[q] * exposure + g; dir[i * 3 + q] = e[3 + q]; if (g < 0.5) col[i * 3 + q] *= k; } continue;
        }
        const e = irradiance(b.pos[i * 3], b.pos[i * 3 + 1], b.pos[i * 3 + 2], b.nor[i * 3], b.nor[i * 3 + 1], b.nor[i * 3 + 2], 0.25, near(b.pos[i * 3])); if (WALKING) mood?.(e, 1, b.pos[i * 3], b.pos[i * 3 + 1], b.pos[i * 3 + 2]);
        for (let k = 0; k < 3; k++) bake[i * 3 + k] = e[k] * exposure + g;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      if (mat === 'solid') geo.setAttribute('rough', new THREE.Float32BufferAttribute(b.rough, 1));
      if (dir) { geo.setAttribute('lampDir', new THREE.BufferAttribute(dir, 3)); geo.setAttribute('face', new THREE.Float32BufferAttribute(b.face, 4)); geo.setAttribute('coat', new THREE.Float32BufferAttribute(b.coat, 1)); }
      if (b.sway && mat === 'solid') { const w = new Float32Array(n); for (let i = 0; i < n; i++) w[i] = b.sway[i] ?? 0; geo.setAttribute('sway', new THREE.BufferAttribute(w, 1)); }
      if (mat === 'sign') geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
      if (mat !== 'glass') geo.setAttribute('bake', new THREE.BufferAttribute(bake, 3));
      geo.setIndex(b.idx); tris += b.idx.length / 3;
      const mesh = new THREE.Mesh(geo, mats[mat]); mesh.name = `${name}.${key.replace('|', '.')}`; mesh.matrixAutoUpdate = false; if (mat === 'glass') mesh.renderOrder = 2;
      group.add(mesh);
    }

    // pavement under the lamps: the paving is crossing.js's, so its share of the lamp light is an additive skin on top of it
    const soft = radial(THREE, 64, (r) => Math.exp(-3.5 * r * r) * (1 - r * r) ** 2);
    const pavers = WALKING && name !== 'interiors', slabTex = pavers ? smallPavers(THREE) : paving(THREE); // on foot: the 40 x 20 cm stones of ground.js, joint on joint
    const pos = [], col = [], uv = [], idx = [], alb = new THREE.Color(0x77736a), STEP = 0.5;
    const under = (x, z) => { let k = 1; for (const [cx, cz, hx, hz, ry] of shade) { const s = Math.sin(ry), q = Math.cos(ry), lx = q * (x - cx) - s * (z - cz), lz = s * (x - cx) + q * (z - cz); const d = Math.max(Math.abs(lx) - hx, Math.abs(lz) - hz); if (d < 0.1) k = Math.min(k, 0.22 + 0.78 * Math.max(0, (d + 0.3) / 0.4)); } return k; };
    for (const [x0, x1, z0, z1, y = SW + 0.004] of grounds) {
      const nx = Math.round((x1 - x0) / STEP), nz = Math.round((z1 - z0) / STEP), at0 = pos.length / 3, lit = [];
      for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
        const x = x0 + (x1 - x0) * i / nx, z = z0 + (z1 - z0) * j / nz, e = irradiance(x, SW, z, 0, 1, 0, 0, near(x)), k = under(x, z) * exposure * (pavers ? 0.6 : 0.8);
        pos.push(x, y, z); if (pavers) uv.push(x / 2.4, z / 2.4); else uv.push((x + 70) / 2, (80 - z) / 2); col.push(e[0] * alb.r * k, e[1] * alb.g * k, e[2] * alb.b * k); lit.push(e[0] + e[2] > 0.004);
      }
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
        const a = j * (nx + 1) + i;
        if (lit[a] || lit[a + 1] || lit[a + nx + 1] || lit[a + nx + 2]) idx.push(at0 + a, at0 + a + nx + 1, at0 + a + 1, at0 + a + 1, at0 + a + nx + 1, at0 + a + nx + 2);
      }
    }
    const add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false };
    if (idx.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ name: `${name}.pavementLight`, vertexColors: true, map: slabTex, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, ...add }));
      m.name = `${name}.pavementLight`; m.renderOrder = 1; group.add(m); tris += idx.length / 3;
    }
    // contact shade under everything that stands on the ground
    if (shade.length && !SHADED) { // (on foot contact-walk.js does it for the whole town)
      const g = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ name: `${name}.contact`, color: 0x05080a, map: null, alphaMap: boxShade(THREE), transparent: true, opacity: 0.55, depthWrite: false }), shade.length);
      shade.forEach(([x, z, hx, hz, ry], i) => { o.position.set(x, SW + 0.007, z); o.rotation.set(0, ry, 0); o.scale.set(hx + 0.12, 1, hz + 0.12); o.updateMatrix(); g.setMatrixAt(i, o.matrix); });
      g.name = `${name}.contact`; g.frustumCulled = false; group.add(g); tris += shade.length * 2;
    }
    // halos: one Points cloud
    const cloud = (n, size, tex, id) => {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('size', new THREE.Float32BufferAttribute(new Float32Array(n), 1));
      const m = new THREE.PointsMaterial({ name: `${name}.${id}`, size: 1, map: tex, vertexColors: true, sizeAttenuation: true, ...add, ...(id === 'halo' ? glowBlend(THREE) : {}) });
      m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('uniform float size;', 'attribute float size;'); if (WALKING) s.vertexShader = s.vertexShader.replace('#include <logdepthbuf_vertex>', `gl_PointSize *= ${SHRINK};${id === 'halo' ? ' vColor *= smoothstep( 1.5, 8.0, -mvPosition.z );' : ''}\n#include <logdepthbuf_vertex>`); };
      m.customProgramCacheKey = () => (WALKING ? `sized-points.${id}` : 'sized-points');
      const p = new THREE.Points(g, m); p.name = `${name}.${id}`; p.frustumCulled = false; p.renderOrder = 3; group.add(p); return g.attributes;
    };
    if (halos.length) {
      const a = cloud(halos.length, 1, WALKING ? radial(THREE, 64, GLARE) : soft, 'halo'), k = WALKING ? 1.9 : 1;
      halos.forEach((h, i) => { a.position.setXYZ(i, h.p.x, h.p.y, h.p.z); a.color.setXYZ(i, ...h.c.map((v) => v * k)); a.size.setX(i, h.size * 2); });
      group.add(streaks(THREE, halos.filter((h) => h.streak > 0), name)); tris += halos.length * 2;
    }
    let update = () => {};
    if (steams.length) {
      const a = cloud(steams.length, 1, soft, 'steam');
      update = (t) => {
        steams.forEach((s, i) => {
          const u = (s.u + t * s.w) % 1, sw = Math.sin(s.a + u * 4 + t * 0.7);
          a.position.setXYZ(i, s.p.x + sw * 0.12 * u * 2, s.p.y + s.rise * u, s.p.z + Math.cos(s.a + u * 3) * 0.1 * u * 2);
          const k = s.k * Math.min(1, u * 6) * (1 - u) ** 1.5; a.color.setXYZ(i, k * 1.05, k * 0.95, k * 0.8); a.size.setX(i, s.size * (0.5 + 1.6 * u));
        });
        a.position.needsUpdate = a.color.needsUpdate = a.size.needsUpdate = true;
      };
      update(0);
    }
    // how much lamp light falls on each person, for whoever draws them (locals.js may use or ignore it)
    for (const l of locals) l.warm = irradiance(l.pos[0], l.pos[1] + 1.2, l.pos[2], null, 0, 0, 0, near(l.pos[0])).map((e) => +(e * exposure).toFixed(3));
    return { update, tris, lamps: lights.length, grid, lampsAt: (...a) => lampsAt(...a, near(a[0]), grid) };
  }
  return K;
}

function radial(THREE, S, f) {
  if (!hasDoc()) return null;
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const c = cv.getContext('2d'), g = c.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  for (let i = 0; i <= 20; i++) g.addColorStop(i / 20, `rgba(255,255,255,${f(i / 20)})`);
  c.fillStyle = g; c.fillRect(0, 0, S, S);
  return new THREE.CanvasTexture(cv);
}
function boxShade(THREE) { // soft-edged rectangle, white = opaque (alphaMap reads green)
  if (!hasDoc()) return null;
  const S = 64, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const c = cv.getContext('2d'), img = c.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const e = Math.min(1, Math.min(x, S - 1 - x) / 14) * Math.min(1, Math.min(y, S - 1 - y) / 14), k = Math.round(255 * e * e * (3 - 2 * e));
    img.data.set([k, k, k, 255], (y * S + x) * 4);
  }
  c.putImageData(img, 0, 0); return new THREE.CanvasTexture(cv);
}
function paving(THREE) { // the slab joints of crossing.js's pavement, so lamp light does not wash them out
  if (!hasDoc()) return null;
  const S = 128, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const c = cv.getContext('2d'), r = rngFor(5, 'pave');
  c.fillStyle = '#cfcfcf'; c.fillRect(0, 0, S, S);
  for (let k = 0; k < 420; k++) { const g = 120 + Math.floor(r() * 130); c.fillStyle = `rgba(${g},${g},${g},0.4)`; c.fillRect(r() * S, r() * S, 1 + r() * 3, 1 + r() * 2); }
  c.strokeStyle = 'rgba(30,28,24,0.9)'; c.lineWidth = 2; c.strokeRect(0, 0, S / 2, S / 2); c.strokeRect(S / 2, S / 2, S / 2, S / 2);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 16;
  return t;
}

function smallPavers(THREE) { // the same joints and half bond as ground.js's paving (2.4 m, 12 rows of 6), every stone its own tone
  if (!hasDoc()) return null;
  const S = 768, w = S / 6, h = S / 12, cv = document.createElement('canvas'); cv.width = cv.height = S; const c = cv.getContext('2d'), r = rngFor(5, 'pavers');
  c.fillStyle = '#3a3630'; c.fillRect(0, 0, S, S);
  for (let j = 0; j < 12; j++) for (let i = 0; i < 6; i++) { const g = 128 + Math.floor(r() * 92), x = (i - (j % 2) * 0.5) * w, y = S - (j + 1) * h; c.fillStyle = `rgb(${g},${g - 5},${g - 12})`; for (const q of [x, x + S]) c.fillRect(q + 1.5, y + 1.5, w - 3, h - 3); }
  for (let k = 0; k < 9000; k++) { const g = r() < 0.55 ? 30 : 235; c.fillStyle = `rgba(${g},${g},${g},${0.05 + 0.2 * r()})`; c.fillRect(r() * S, r() * S, 1 + r() * 2.5, 1 + r() * 2); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}

// Lamp reflections on wet ground: one instanced quad per lamp, moved by the vertex shader to the mirror point between
// the camera and the lamp and stretched along the line of sight. Ripples come from world-space noise.
function streaks(THREE, list, name) {
  const base = new THREE.PlaneGeometry(2, 2), g = new THREE.InstancedBufferGeometry();
  g.index = base.index; g.setAttribute('position', base.attributes.position);
  g.setAttribute('lamp', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((h) => [h.p.x, h.p.y, h.p.z, h.size])), 4));
  g.setAttribute('tint', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((h) => h.c.map((v) => v * h.streak))), 3));
  g.instanceCount = list.length;
  const walk = SHADED && streakShaders('attribute vec4 lamp; attribute vec3 tint;', `vec2 corner = position.xy; vec3 L = lamp.xyz; float wide = clamp(lamp.w * 0.5, 0.2, 0.8), low = 1.0 - smoothstep(2.6, 3.3, cameraPosition.y);
      float mz = mix(cameraPosition.z, L.z, (cameraPosition.y - 0.15) / (cameraPosition.y - 0.15 + max(L.y - 0.15, 0.2))), G = mz > 56.0 && mz < 66.0 ? 0.014 : 0.165, gain = 2.0;`);
  const m = new THREE.ShaderMaterial({
    name: `${name}.wet`, side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: `attribute vec4 lamp; attribute vec3 tint; varying vec2 vQ; varying vec3 vT; varying vec2 vW;
      void main() {
        vec2 c = cameraPosition.xz, d = lamp.xz - c; float far = max(length(d), 0.01); vec2 dir = d / far, side = vec2(-dir.y, dir.x);
        vec2 p = c + d * ((cameraPosition.y - 0.15) / (cameraPosition.y - 0.15 + lamp.y - 0.15));
        float y = p.y > 56.0 && p.y < 66.0 ? 0.014 : 0.16;
        float h = max(cameraPosition.y - y, 0.05), reach = length(p - c), graze = h / length(vec2(h, reach));
        float len = clamp(0.35 + reach * 0.16, 0.3, 3.0), wid = 0.10 + reach * 0.012;
        vec2 q = p + dir * position.y * len + side * position.x * wid;
        vQ = position.xy; vW = q; vT = tint * (0.10 + 0.90 * pow(1.0 - graze, 3.0)) * step(0.0, cameraPosition.y - 0.3) * (1.0 - smoothstep(35.0, 60.0, far));
        gl_Position = projectionMatrix * viewMatrix * vec4(q.x, y, q.y, 1.0);
      }`,
    fragmentShader: `varying vec2 vQ; varying vec3 vT; varying vec2 vW;
      float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        float r = n2(vW * 9.0) * 0.55 + n2(vW * 23.0) * 0.45, x = vQ.x + (r - 0.5) * 1.1;
        float a = exp(-6.0 * x * x) * exp(-3.0 * vQ.y * vQ.y) * (1.0 - smoothstep(0.8, 1.0, abs(vQ.y))) * (1.0 - smoothstep(0.8, 1.0, abs(vQ.x))) * smoothstep(0.25, 0.65, r) * (0.35 + 0.65 * n2(vW * 0.9 + 7.0));
        gl_FragColor = vec4(vT * a * 3.2, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  if (walk) Object.assign(m, walk, { uniforms: { ...WET_NOW } }, streakBlend(THREE));
  const mesh = new THREE.Mesh(g, m); mesh.name = `${name}.wet`; mesh.frustumCulled = false; mesh.renderOrder = 1; return mesh;
}

// ---------- drawings for the atlas ----------
export const text = (str, fg, bg, { vertical = false, sub = '', border = true } = {}) => (c, w, h) => {
  c.fillStyle = bg; c.fillRect(0, 0, w, h);
  if (border) { c.strokeStyle = fg; c.lineWidth = Math.max(3, Math.min(w, h) * 0.03); c.strokeRect(6, 6, w - 12, h - 12); }
  c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle';
  const chars = [...str];
  if (vertical) {
    const step = (h - 30) / chars.length, px = Math.min(w * 0.72, step * 0.9); c.font = `700 ${px}px ${CJK}`;
    chars.forEach((ch, i) => c.fillText(ch, w / 2, 15 + step * (i + 0.52)));
  } else {
    const px = Math.min(h * (sub ? 0.5 : 0.68), (w * 0.88) / chars.length); c.font = `700 ${px}px ${CJK}`;
    const step = Math.min(w * 0.9 / chars.length, px * 1.25);
    chars.forEach((ch, i) => c.fillText(ch, w / 2 + (i - (chars.length - 1) / 2) * step, h * (sub ? 0.38 : 0.53)));
    if (sub) { c.font = `700 ${Math.min(h * 0.2, (w * 1.5) / sub.length)}px Georgia,serif`; c.fillText(sub, w / 2, h * 0.79); }
  }
};
