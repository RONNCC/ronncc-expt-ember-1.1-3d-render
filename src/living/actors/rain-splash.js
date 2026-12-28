// Rain landing: rings on the wet ground, the low fuzz of splash crowns over it, beads on umbrella cloth.
// Every impact is a pure function of (cell, slot, t) on a world-fixed lattice, so any camera can look at any place and
// any seek gives the same frame. sandbox/living/rain_splash.py draws the same impacts in Blender from splashForExport().
import { groundAt } from './rain-cover.js';
import { lampSites } from '../district/streetlights.js';
import { WET_GLSL } from './wet-ground.js';
import { OVERHEAD } from '../district/overhead.js';
import { lampSites as quayLamps } from '../district/harbour.js';
import { WALKING } from '../district/walking.js';

export const RAIN = {
  cell: 0.25, slots: 3,         // m; one big drop (slot 0, leaves a ring) and two small ones per cell and period
  period: 0.6,                  // s between impacts of a slot: about 80 a second per m2 in full rain
  ringLife: 0.42, ringR: 0.075, // s, m: a big drop's ring grows like sqrt(age) to about this radius
  ringShow: 0.35, ring: 0.3,    // share of the big drops that leave a ring worth drawing, and its height
  show: 0.1, spray: 0.25,       // share of the drops whose splash catches enough light to be seen, and how much
  crownLife: 0.1, dropV: 0.95,  // s, m/s: a big drop throws droplets about 4 cm up
  beads: 90, beadLife: 5, beadFar: 14, // per umbrella; s from first drop to run-off; m
  near: 8, far: 20, end: 60,    // m: single droplets, then one soft tuft a drop, then one a 1 m patch
  shutter: 1 / 60,
};
const G = 9.81, MAX_QUADS = 16000, MAX_RINGS = 1500, RING_FAR = 14, LAMPS = 12;

// Two 32-bit words per impact. rain_splash.py has the same functions: keep them equal.
const mix = (h) => { h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); return (h ^ (h >>> 15)) >>> 0; };
export const hashCell = (i, j, k, c) => mix(Math.imul(i, 0x9e3779b1) ^ Math.imul(j, 0x85ebca77) ^ Math.imul(k + 1, 0xc2b2ae3d) ^ Math.imul(c, 0x27d4eb2f));
// The impact in slot k of cell (i, j) at time t -> [x, z, age, size, seed, rank]; null when the slot rests (lighter rain).
export function impact(i, j, k, t, rain, out = []) {
  const ph = t / RAIN.period + hashCell(i, j, k, 0x7fff) / 4294967296, c = Math.floor(ph);
  const h = hashCell(i, j, k, c), g = mix((h + 0x6d2b79f5) | 0), u = (g & 1023) / 1024;
  if ((h >>> 22) / 1024 >= rain) return null;
  out[0] = (i + (h & 2047) / 2048) * RAIN.cell;
  out[1] = (j + ((h >>> 11) & 2047) / 2048) * RAIN.cell;
  out[2] = (ph - c) * RAIN.period;
  out[3] = k === 0 ? 0.6 + 0.6 * u * u : 0.3 + 0.35 * u; // many small drops, few big ones
  out[4] = (g >>> 10) / 4194304;
  out[5] = (h >>> 22) / 1024 / Math.max(rain, 1e-6); // 0..1 among those falling: which of them show
  return out;
}

// ---------- light on the ground: what makes a splash visible ----------

// Mean linear colour of a canvas texture: a neon sign lights the road with its own colour.
function meanColour(THREE, tex) {
  const cv = tex?.image;
  if (!cv?.getContext) return [1, 1, 1];
  const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data, c = new THREE.Color(), s = [0, 0, 0];
  const step = 4 * Math.max(1, Math.floor(d.length / 6000));
  let n = 0;
  for (let i = 0; i < d.length; i += step, n++) {
    c.setRGB(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255, THREE.SRGBColorSpace);
    s[0] += c.r; s[1] += c.g; s[2] += c.b;
  }
  return s.map((v) => v / n);
}
// Everything emissive in the fixed world, gathered into 2 m clumps, plus its point lights:
// [{p, n: facing or null (all round), e: rgb radiance x m2, lo, hi: the box it fills}]
export function emitters(THREE, district) {
  const bins = new Map(), out = [], V = () => new THREE.Vector3();
  const m = new THREE.Matrix4(), im = new THREE.Matrix4(), a = V(), b = V(), c = V(), n = V(), d = V();
  district?.group?.updateMatrixWorld(true);
  district?.group?.traverseVisible((o) => {
    if (o.isPointLight) return void out.push({ p: a.setFromMatrixPosition(o.matrixWorld).toArray(), n: null, e: o.color.toArray().map((v) => v * o.intensity), ...(WALKING ? { bare: true } : {}) }); // bare: nothing to see at the light itself, so no halo
    const mat = o.isMesh && [].concat(o.material)[0], e = mat && mat.emissive;
    if (!e || !(mat.emissiveIntensity > 0) || e.r + e.g + e.b < 0.05) return;
    const g = o.geometry, pos = g.attributes.position, idx = g.index;
    if (!g.boundingSphere) g.computeBoundingSphere();
    a.copy(g.boundingSphere.center).applyMatrix4(o.matrixWorld);
    if (Math.abs(a.x - 20) - g.boundingSphere.radius > 100 || Math.abs(a.z - 30) - g.boundingSphere.radius > 90) return;
    const tint = mat.emissiveMap ? meanColour(THREE, mat.emissiveMap) : [1, 1, 1];
    const rgb = [e.r, e.g, e.b].map((v, i) => v * tint[i] * mat.emissiveIntensity), sum = rgb[0] + rgb[1] + rgb[2];
    for (let k = 0; k < (o.isInstancedMesh ? o.count : 1); k++) {
      m.copy(o.matrixWorld);
      if (o.isInstancedMesh) { o.getMatrixAt(k, im); m.multiply(im); }
      for (let i = 0; i < (idx ? idx.count : pos.count); i += 3) {
        [a, b, c].forEach((q, x) => q.fromBufferAttribute(pos, idx ? idx.getX(i + x) : i + x).applyMatrix4(m));
        n.copy(b).sub(a).cross(d.copy(c).sub(a));
        const area = n.length() / 2;
        if (area < 1e-6) continue;
        const lo = [0, 1, 2].map((x) => Math.min(a.getComponent(x), b.getComponent(x), c.getComponent(x))), hi = [0, 1, 2].map((x) => Math.max(a.getComponent(x), b.getComponent(x), c.getComponent(x)));
        a.add(b).add(c).divideScalar(3); n.normalize();
        const f = Math.abs(n.y) > 0.7 ? (n.y > 0 ? 0 : 1) : Math.abs(n.x) > Math.abs(n.z) ? (n.x > 0 ? 2 : 3) : n.z > 0 ? 4 : 5;
        const key = `${Math.round(a.x / 2)},${Math.round(a.y / 2)},${Math.round(a.z / 2)},${f}`;
        let q = bins.get(key);
        if (!q) bins.set(key, q = { p: V(), n: V(), e: [0, 0, 0], w: 0, lo, hi });
        q.lo = q.lo.map((v, x) => Math.min(v, lo[x])); q.hi = q.hi.map((v, x) => Math.max(v, hi[x]));
        const w = area * sum;
        q.w += w; q.p.addScaledVector(a, w); q.n.addScaledVector(n, w);
        for (let x = 0; x < 3; x++) q.e[x] += area * rgb[x];
      }
    }
  });
  for (const q of bins.values()) out.push({ p: q.p.divideScalar(q.w).toArray(), n: q.n.normalize().toArray(), e: q.e, lo: q.lo, hi: q.hi });
  return out;
}
// The lamp globes glow softly so they do not burn out in the picture; what they throw on the street is this.
const lampLight = () => [...lampSites().map(([x, z]) => ({ p: [x, 5.05, z], n: [0, -1, 0], e: [16, 11.5, 6.5] })), ...(WALKING ? quayLight() : [])];
// Walking only: the harbour front's lamps light the rain there too (its places draw their lamps with plain glowing materials,
// which emitters() does not see, so rain fell there unlit and could not be seen): lamp posts, stall fronts, bulbs along the rail.
const quayLight = () => [...quayLamps().map(([x, z]) => ({ p: [x, 4.75, z], n: [0, -1, 0], e: [7, 5, 2.8] })), ...[4, 13, 22].map((x) => ({ p: [x, 2.2, -20.9], n: null, e: [2, 1.3, 0.6], bare: true })),
  ...[-16, -8, 0, 8, 16, 24, 31, 38, 46, 54, 62, 70, 77].map((x) => ({ p: [x, 2.3, -33.5], n: null, e: [0.9, 0.62, 0.34] }))];
const LIGHT = { x0: -60, z0: -40, cell: 1, nx: 160, nz: 145 }, REACH = 18;
// Irradiance (rgb) from the emitters just above the ground, one value per m2. Walls do not block it: emitters face away
// from the buildings they sit on, and REACH is less than a block.
export function groundLight(list) {
  const { x0, z0, cell, nx, nz } = LIGHT, L = new Float32Array(nx * nz * 3);
  for (const { p, n, e } of list) {
    const r = REACH / cell, ci = (p[0] - x0) / cell - 0.5, cj = (p[2] - z0) / cell - 0.5;
    if (p[1] > 14 || p[1] < 0 || (n && n[1] > 0.7)) continue;
    for (let j = Math.max(0, Math.ceil(cj - r)); j <= Math.min(nz - 1, cj + r); j++) for (let i = Math.max(0, Math.ceil(ci - r)); i <= Math.min(nx - 1, ci + r); i++) {
      const dx = (i - ci) * cell, dy = -p[1], dz = (j - cj) * cell, d2 = dx * dx + dy * dy + dz * dz + 0.3, h2 = (dx * dx + dz * dz) / (REACH * REACH);
      if (h2 >= 1) continue;
      const f = (n ? Math.max(0, n[0] * dx + n[1] * dy + n[2] * dz) / Math.sqrt(d2) : 1) / d2 * (1 - h2) ** 2, o = (j * nx + i) * 3;
      if (f > 0) { L[o] += e[0] * f; L[o + 1] += e[1] * f; L[o + 2] += e[2] * f; }
    }
  }
  return { ...LIGHT, rgb: L };
}
export function lightAt(g, x, z, out) {
  const u = Math.min(g.nx - 1.001, Math.max(0, (x - g.x0) / g.cell - 0.5)), v = Math.min(g.nz - 1.001, Math.max(0, (z - g.z0) / g.cell - 0.5));
  const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, o = (j * g.nx + i) * 3, q = o + g.nx * 3;
  for (let c = 0; c < 3; c++) out[c] = (g.rgb[o + c] * (1 - a) + g.rgb[o + 3 + c] * a) * (1 - b) + (g.rgb[q + c] * (1 - a) + g.rgb[q + 3 + c] * a) * b;
  return out;
}

// ---------- impacts -> little sheets of water ----------

// Quads (centre, half axes u and v, colour, shape) and rings (centre, radius, strength) the camera sees at time t.
// c: {p, r, u, f: camera position and axes; tx, ty: tan of the half angles; px: size of a pixel at 1 m}
// lit(x, z, out): irradiance there; open(x, z): false under an umbrella or a car. Shape 0 = soft blob, 1..2 = crown
// from the side .. from above.
// typed: plain arrays start out as whole numbers each frame, and writing fractions into them is slow
const SCRATCH_E = new Float64Array(3), KEPT = new Float64Array(3), SCRATCH_Q = new Float64Array(6);
export function buildSplashes(B, c, t, rain, cover, lit, open, canopies = null) {
  const { cell, slots, near, far, end, ringLife, ringR, crownLife, dropV, shutter } = RAIN;
  const e = SCRATCH_E, q = SCRATCH_Q;
  B.n = B.rings = 0;
  const down = Math.min(1, Math.abs(c.f[1])), side = Math.sqrt(1 - down * down); // how much from above the camera looks
  const seen = RAIN.spray * (1 - 0.93 * down * down); // water throws light on, not back up: spray is dimmer looked down on
  const quad = (x, y, z, ux, uy, uz, vx, vy, vz, k, shape) => {
    if (B.n >= MAX_QUADS) return;
    const i = B.n++ * 3, j = (B.n - 1) * 4;
    B.pos[i] = x; B.pos[i + 1] = y; B.pos[i + 2] = z; B.u[i] = ux; B.u[i + 1] = uy; B.u[i + 2] = uz; B.v[i] = vx; B.v[i + 1] = vy; B.v[i + 2] = vz;
    B.col[j] = e[0] * k * seen; B.col[j + 1] = e[1] * k * seen; B.col[j + 2] = e[2] * k * seen; B.col[j + 3] = shape;
  };
  // camera-facing blob of half size w x h, grown to a pixel and dimmed by as much
  const blob = (x, y, z, w, h, d, k, shape = 0) => {
    const W = Math.max(w, 0.6 * d * c.px), H = Math.max(h, 0.6 * d * c.px);
    quad(x, y, z, c.r[0] * W, c.r[1] * W, c.r[2] * W, c.u[0] * H, c.u[1] * H, c.u[2] * H, k * w * h / (W * H), shape);
  };
  // cells of size s between r0 and r1 from the camera and inside its view
  const cells = (s, r0, r1, fn) => {
    const R = Math.sqrt(Math.max(0, r1 * r1 - (c.p[1] - 0.15) ** 2));
    for (let j = Math.floor((c.p[2] - R) / s); j * s < c.p[2] + R; j++) for (let i = Math.floor((c.p[0] - R) / s); i * s < c.p[0] + R; i++) {
      const dx = (i + 0.5) * s - c.p[0], dy = 0.1 - c.p[1], dz = (j + 0.5) * s - c.p[2], D = dx * dx + dy * dy + dz * dz;
      if (D < r0 * r0 || D >= r1 * r1) continue;
      const f = dx * c.f[0] + dy * c.f[1] + dz * c.f[2], m = s * 0.8 + 0.15;
      if (f < -m || Math.abs(dx * c.r[0] + dy * c.r[1] + dz * c.r[2]) > f * c.tx + m * (1 + c.tx) || Math.abs(dx * c.u[0] + dy * c.u[1] + dz * c.u[2]) > f * c.ty + m * (1 + c.ty)) continue;
      const g = groundAt(cover, (i + 0.5) * s, (j + 0.5) * s);
      if (g >= 0) fn(i, j, g, Math.sqrt(D));
    }
  };
  cells(cell, 0, far, (i, j, g, d) => {
    for (let k = 0; k < slots; k++) {
      if (!impact(i, j, k, t, rain, q)) continue;
      const [x, z, age, s, seed, rank] = q, R = s * ringR * (0.5 + seed) * Math.sqrt(age / ringLife);
      if (k === 0 && rank < RAIN.ringShow && age < ringLife && d < RING_FAR && B.rings < MAX_RINGS
        && R * (c.p[1] - g) > 0.7 * d * d * c.px && open(x, z)) { // not once it is flatter than a pixel or so
        B.ring.set([x, g + 0.008, z, R, RAIN.ring * (1 - age / ringLife) ** 1.5 * Math.min(1, s), ...lit(x, z, e)], B.rings++ * 8);
      }
      if (rank > RAIN.show || age > 0.25 || (d > near && age >= 1.6 * crownLife) || !open(x, z)) continue; // over, or too far to see the last of it
      lit(x, z, e);
      const h = 0.03 * s, w = 0.022 * s;
      if (d > near) { // the whole splash as one tuft
        const f = 1 - age / (1.6 * crownLife);
        if (f > 0) blob(x, g + h * 0.7, z, w * (3.2 - 1.6 * f), 1.4 * h * side + 1.6 * w * down, d, 0.6 * f);
        continue;
      }
      const m = 1 - age / 0.25; // fine mist thrown up round the crown
      blob(x, g + h * 0.8, z, 0.05 * s * (1.4 - m), 0.045 * s * (1.4 - m) * side + 0.05 * s * (1.4 - m) * down, d, 0.22 * m);
      const f = 1 - age / crownLife;
      if (f > 0) {
        const H = h * Math.sin(Math.PI * Math.min(1, 0.25 + 0.75 * (1 - f))), W = w * (0.45 + 0.75 * Math.sqrt(1 - f));
        blob(x, g + H * 0.5, z, W, 0.5 * H * side + W * down, d, (1.2 - 0.7 * down) * f, 1 + down);
      }
      for (let n = 0; n < (k === 0 ? 5 : 3); n++) { // droplets on their arcs, streaked by the shutter
        const a = 6.2832 * (seed * 7 + n / (k === 0 ? 5 : 3)), rnd = (seed * (131 + 71 * n)) % 1, vr = s * (0.2 + 0.4 * rnd), vy0 = dropV * Math.sqrt(s) * (0.75 + 0.45 * ((rnd * 7) % 1));
        const y = vy0 * age - G / 2 * age * age, vy = vy0 - G * age;
        if (y < 0) continue;
        const vx = Math.cos(a) * vr, vz = Math.sin(a) * vr, sp = Math.hypot(vx, vy, vz) + 1e-6, L = sp * shutter / 2 + 0.0012, wd = 0.0013 * (0.6 + 0.6 * s), W = Math.max(wd, 0.45 * d * c.px);
        const px = x + vx * age, pz = z + vz * age, X = px - c.p[0], Y = g + y - c.p[1], Z = pz - c.p[2];
        let nx = vy * Z - vz * Y, ny = vz * X - vx * Z, nz = vx * Y - vy * X; // across the streak, facing the camera
        const nl = W / (Math.hypot(nx, ny, nz) + 1e-9); nx *= nl; ny *= nl; nz *= nl;
        const l = L / sp;
        quad(px, g + y, pz, vx * l, vy * l, vz * l, nx, ny, nz, 11 * wd / W * Math.min(1, 0.004 / L), 0);
      }
    }
  });
  // Far off only the sum is left: a low haze of spray, unsteady from patch to patch.
  cells(1, far, end, (i, j, g, d) => {
    const x = i + 0.5, z = j + 0.5;
    if (!open(x, z)) return;
    lit(x, z, e);
    const h = hashCell(i, j, 9, Math.floor(t / 0.1)) / 4294967296, fade = Math.min(1, (end - d) / 15);
    const H = 0.02 * side + 0.6 * down; // a thin layer: next to nothing when looked through from above
    blob(x + h - 0.5, g + 0.02, z + ((h * 61) % 1) - 0.5, 0.7, H, d, 0.005 / H * rain * fade * (0.5 + h));
  });
  if (canopies) wetCanopies(canopies, c, t, rain, lit, e, blob, quad);
  return B;
}
export const splashBuffers = () => ({ n: 0, rings: 0, pos: new Float32Array(MAX_QUADS * 3), u: new Float32Array(MAX_QUADS * 3), v: new Float32Array(MAX_QUADS * 3), col: new Float32Array(MAX_QUADS * 4), ring: new Float32Array(MAX_RINGS * 8) });

// ---------- umbrellas: beads that sit, then run off; splashes on the cloth; drips from the rib tips ----------

const TURN = 32, RINGS = 8; // polar table of the cloth: height at TURN angles x RINGS + 1 radii, and the rim
// Read from the geometry (apex up the y axis), so it follows whatever shape pedestrians.js gives the canopy.
export function canopyShape(geometry) {
  const p = geometry.attributes.position, ix = geometry.index, n = ix ? ix.count : p.count, y = new Float32Array(TURN * (RINGS + 1)), rim = new Float32Array(TURN);
  const at = (x, z) => {
    let top = -Infinity;
    for (let i = 0; i < n; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => (ix ? ix.getX(i + k) : i + k)), ax = p.getX(a), az = p.getZ(a), bx = p.getX(b) - ax, bz = p.getZ(b) - az, cx = p.getX(c) - ax, cz = p.getZ(c) - az;
      const D = bx * cz - cx * bz, v = ((x - ax) * cz - cx * (z - az)) / D, w = (bx * (z - az) - (x - ax) * bz) / D;
      if (Math.abs(D) > 1e-9 && v > -1e-3 && w > -1e-3 && v + w < 1.001) top = Math.max(top, p.getY(a) + v * (p.getY(b) - p.getY(a)) + w * (p.getY(c) - p.getY(a)));
    }
    return top;
  };
  for (let k = 0; k < TURN; k++) {
    const s = Math.sin((k / TURN) * 2 * Math.PI), c = Math.cos((k / TURN) * 2 * Math.PI);
    let R = 0; for (let r = 0.3; r < 0.8; r += 0.01) if (at(r * s, r * c) > -Infinity) R = r;
    rim[k] = R;
    for (let q = 0; q <= RINGS; q++) y[k * (RINGS + 1) + q] = at(Math.max(0.002, (R * q) / RINGS) * s, Math.max(0.002, (R * q) / RINGS) * c);
  }
  return { y, rim };
}
// Point of the cloth at angle a (turns) and radius f (0 apex .. 1 rim), local to the canopy.
export function onCanopy({ y, rim }, a, f, out) {
  const u = (((a % 1) + 1) % 1) * TURN, k = Math.floor(u) % TURN, m = (k + 1) % TURN, b = u - Math.floor(u), v = Math.min(f, 0.9999) * RINGS, q = Math.floor(v), w = v - q, W = RINGS + 1;
  const r = f * (rim[k] * (1 - b) + rim[m] * b), h = (o) => y[o * W + q] * (1 - w) + y[o * W + q + 1] * w;
  out[0] = r * Math.sin(a * 2 * Math.PI); out[1] = h(k) * (1 - b) + h(m) * b; out[2] = r * Math.cos(a * 2 * Math.PI);
  return out;
}
const unit = (h) => h / 4294967296;
function wetCanopies({ shape, matrices, count }, c, t, rain, lit, e, blob, quad) {
  const { beads, beadLife, beadFar, period, shutter } = RAIN, p = [0, 0, 0], q = [];
  for (let i = 0; i < count; i++) {
    const m = matrices.subarray(i * 16, i * 16 + 16), x = m[12], y = m[13], z = m[14], dx = x - c.p[0], dy = y - c.p[1], dz = z - c.p[2], d = Math.hypot(dx, dy, dz);
    if (m[5] < 0.1 || d > beadFar || dx * c.f[0] + dy * c.f[1] + dz * c.f[2] < -0.7) continue;
    lit(x, z, e);
    const world = (a, f, lift) => { onCanopy(shape, a, f, q); const Y = q[1] + lift; for (let k = 0; k < 3; k++) p[k] = m[k] * q[0] + m[4 + k] * Y + m[8 + k] * q[2] + m[12 + k]; };
    const near = Math.min(1, Math.max(0, (beadFar - d) / (beadFar - 4)));
    if (dy < 0.1) { // the cloth is only seen from above
      for (let n = 0; n < beads * near * near; n++) {
        const ph = t / beadLife + unit(hashCell(i, n, 20, 0)), g = Math.floor(ph), h = hashCell(i, n, 21, g), life = ph - g;
        const run = Math.max(0, life - 0.85) / 0.15, f = ((h & 1023) / 1024) ** 0.25, s = 0.0006 + 0.001 * Math.min(1, life * 2) * ((h >>> 20) / 4096);
        // they gather towards the edge
        world(((h >>> 10) & 1023) / 1024, f + (1 - f) * run * run, 0.002);
        const shine = unit(hashCell(i, n, 22, g)); // how well this bead happens to catch a light
        blob(p[0], p[1], p[2], s, s * (1 + 5 * run), d, 3 + 24 * shine ** 6);
      }
      for (let n = 0; n < 12; n++) {
        const ph = t / period + unit(hashCell(i, n, 23, 0)), g = Math.floor(ph), h = hashCell(i, n, 24, g), age = (ph - g) * period, k = 1 - age / 0.12;
        if (k <= 0 || (h >>> 22) / 1024 >= rain) continue;
        world((h & 2047) / 2048, Math.sqrt(((h >>> 11) & 2047) / 2048), 0.012);
        blob(p[0], p[1], p[2], 0.02 * (1.5 - k), 0.018 * (1.5 - k), d, 0.2 * k);
        blob(p[0], p[1] + 0.012, p[2], 0.002, 0.004, d, 9 * k);
      }
    }
    for (let n = 0; n < 8; n++) { // the water leaves at the ribs
      const T = 0.35 + 0.5 * unit(hashCell(i, n, 25, 0)), ph = t / T + unit(hashCell(i, n, 26, 0)), age = (ph - Math.floor(ph)) * T, v = G * age;
      if (unit(hashCell(i, n, 27, Math.floor(ph))) > 0.4 + 0.6 * rain) continue;
      world(n / 8, 1, 0);
      const Y = p[1] - G / 2 * age * age, L = v * shutter / 2 + 0.002, W = Math.max(0.0016, 0.45 * d * c.px);
      if (Y > 0.1) quad(p[0], Y, p[2], c.r[0] * W, 0, c.r[2] * W, 0, L, 0, 9 * 0.0016 / W * Math.min(1, 0.006 / L), 0);
    }
  }
}

// Low beams on the road ahead of a car; car: {x, z, dx, dz: heading, len, wid}
export const BEAM = { e: [5, 4.2, 3], len: 0.5 };
export function beamAt(car, x, z, out) {
  const X = x - car.x, Z = z - car.z; if (X * X + Z * Z > 784) return out; // 28 m: past the end of the beam
  const a = X * car.dx + Z * car.dz - car.len / 2, b = Math.abs(X * car.dz - Z * car.dx);
  if (a < 0 || a > 25 || b > 1 + 0.45 * a) return out;
  const k = Math.min(1, a / 1.2) / (1 + (a / 3.5) ** 2) * (1 - b / (1 + 0.45 * a)) ** 1.5 * (1 - a / 25);
  for (let i = 0; i < 3; i++) out[i] += BEAM.e[i] * k;
  return out;
}

const QUAD_VS = `attribute vec3 iPos; attribute vec3 iU; attribute vec3 iV; attribute vec4 iCol; varying vec2 vP; varying vec4 vC;
void main() { vP = position.xy; vC = iCol; gl_Position = projectionMatrix * viewMatrix * vec4(iPos + iU * position.x + iV * position.y, 1.0); }`;
const QUAD_FS = `varying vec2 vP; varying vec4 vC;
void main() {
  float a = exp(-3.0 * dot(vP, vP)) - 0.05;
  if (vC.a > 0.5) { // crown: a flaring wall of water with bright rims; from above a small ring
    float h = vP.y * 0.5 + 0.5, x = abs(vP.x) / (0.45 + 0.5 * h), r = length(vP);
    float s = (exp(-pow((x - 0.8) / 0.2, 2.0)) * (0.35 + 0.65 * h) + 0.12 * exp(-x * x)) * smoothstep(1.0, 0.6, h + 0.18 * cos(vP.x * 9.0)) + 0.5 * exp(-pow(h / 0.25, 2.0) - 3.0 * vP.x * vP.x);
    a = mix(s, exp(-pow((r - 0.65) / 0.2, 2.0)) + 0.4 * exp(-8.0 * r * r), vC.a - 1.0);
  }
  gl_FragColor = vec4(1.7 * vC.rgb * max(a, 0.0), 1.0); // 1.7: the live view is exposed darker than the renders
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
// A ring bends the mirror image the standing water shows (wet-ground.js); only the difference to calm water is drawn, so
// where nothing bright is reflected there is nothing to see. Its crest gathers a little of the light around, seen from the side.
const RING_VS = `attribute vec3 iPos; attribute vec2 iR; attribute vec3 iL; varying vec3 vL; varying vec3 vW; varying vec2 vP; varying vec2 vR;
void main() { vP = position.xy * (iR.x + 0.012); vR = iR; vL = iL; vW = iPos + vec3(vP.x, 0.0, vP.y); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }`;
const ringFS = () => `varying vec3 vW; varying vec3 vL; varying vec2 vP; varying vec2 vR;${WET_GLSL}
vec2 ridge(float r, float R) { float x = (r - R) / 0.0032; return vec2(-x, 1.0) * exp(-x * x); } // slope, height
void main() {
  float r = length(vP), water = standing(vW.xz, 0.0);
  vec2 h = vR.y * (ridge(r, vR.x) + 0.6 * ridge(r, vR.x * 0.62)), s = rippleAt(vW.xz);
  vec3 v = normalize(cameraPosition - vW), k = vL * h.y * 0.06 * (1.0 - v.y * v.y);
  if (water > 0.01) k += water * max(mirrored(vW, v, s, -1.4 * h.x * vP / max(r, 1e-4)) - mirrored(vW, v, s, vec2(0.0)), 0.0);
  gl_FragColor = vec4(1.7 * k * uWetness, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ---------- view ----------

export function createSplashes(THREE, district, cover) {
  const all = [...emitters(THREE, district), ...(district ? lampLight() : [])], light = groundLight(all);
  const list = [...all.filter((l) => l.p[1] < 12 && l.e[0] + l.e[1] + l.e[2] > 0.3), ...(district ? OVERHEAD : [])]; // the signs over the zebra light the drops too
  const group = new THREE.Group(); group.name = 'rain.splash';
  const B = splashBuffers(), mesh = (name, vs, fs, uniforms, attrs) => {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    for (const [k, a] of Object.entries(attrs)) g.setAttribute(k, a);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ name, vertexShader: vs, fragmentShader: fs, uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    m.name = name; m.frustumCulled = false; m.userData.liveOnly = true; group.add(m);
    return m;
  };
  const dyn = (arr, n) => new THREE.InstancedBufferAttribute(arr, n).setUsage(THREE.DynamicDrawUsage);
  const ringBuf = new THREE.InstancedInterleavedBuffer(B.ring, 8).setUsage(THREE.DynamicDrawUsage);
  const U = { uP: { value: Array.from({ length: LAMPS }, () => new THREE.Vector4()) }, uE: { value: Array.from({ length: LAMPS }, () => new THREE.Vector3()) }, uSky: { value: new THREE.Vector3() } };
  const quads = mesh('splashes', QUAD_VS, QUAD_FS, {}, { iPos: dyn(B.pos, 3), iU: dyn(B.u, 3), iV: dyn(B.v, 3), iCol: dyn(B.col, 4) });
  const rings = mesh('ripples', RING_VS, ringFS(), {}, { iPos: new THREE.InterleavedBufferAttribute(ringBuf, 3, 0), iR: new THREE.InterleavedBufferAttribute(ringBuf, 2, 3), iL: new THREE.InterleavedBufferAttribute(ringBuf, 3, 5) });
  let fine = null, canopy, cloth = null; // the umbrellas pedestrians.js draws, found on the first frame
  const amb = new Float64Array(3), camAt = { p: [14, 1.65, 26], r: [1, 0, 0], u: [0, 1, 0], f: [0, 0, 1], tx: 1, ty: 0.5, px: 0.0015 };
  let last = -1; const kept = KEPT, cars = [], brollies = []; // one pair of functions for all frames, so that they can be inlined
  const lit = WALKING ? (x, z, out) => { // the same light, looked up by quarter metres (worked out once each): it only changes over metres
    const i = Math.floor((x - LIGHT.x0) * 4), j = Math.floor((z - LIGHT.z0) * 4);
    if (i < 0 || j < 0 || i >= LIGHT.nx * 4 || j >= LIGHT.nz * 4) { lightAt(light, x, z, out); last = -1; }
    else {
      fine ??= new Float32Array(LIGHT.nx * LIGHT.nz * 48).fill(-1); const o = (j * LIGHT.nx * 4 + i) * 3;
      if (o === last) { out[0] = kept[0]; out[1] = kept[1]; out[2] = kept[2]; return out; } // the drops of one cell come one after the other
      last = o;
      if (fine[o] < 0) { lightAt(light, LIGHT.x0 + (i + 0.5) / 4, LIGHT.z0 + (j + 0.5) / 4, out); fine[o] = out[0]; fine[o + 1] = out[1]; fine[o + 2] = out[2]; }
      out[0] = fine[o]; out[1] = fine[o + 1]; out[2] = fine[o + 2];
    }
    for (let c = 0; c < cars.length; c++) beamAt(cars[c], x, z, out);
    out[0] = (out[0] + amb[0]) * 0.13; out[1] = (out[1] + amb[1]) * 0.13; out[2] = (out[2] + amb[2]) * 0.13;
    kept[0] = out[0]; kept[1] = out[1]; kept[2] = out[2];
    return out;
  } : (x, z, out) => {
    lightAt(light, x, z, out);
    for (const c of cars) beamAt(c, x, z, out);
    for (let i = 0; i < 3; i++) out[i] = (out[i] + amb[i]) * 0.13; // share of the light a sheet of spray throws back
    return out;
  };
  const open = (x, z) => {
    for (let i = 0; i < brollies.length; i += 2) if ((x - brollies[i]) ** 2 + (z - brollies[i + 1]) ** 2 < 0.28) return false;
    for (const c of cars) { const X = x - c.x, Z = z - c.z; if (Math.abs(X * c.dx + Z * c.dz) < c.len / 2 && Math.abs(X * c.dz - Z * c.dx) < c.wid / 2) return false; }
    return true;
  };
  return {
    group, quads, rings, buffers: B, light, ambient: amb, lamps: list, near: { uP: U.uP, uE: U.uE, uSky: U.uSky }, get eye() { return camAt.p; }, view: camAt,
    mirror(uniforms) { Object.assign(rings.material.uniforms, uniforms); }, // wet-ground.js: what the water shows
    apply(stateMap, t, cam, rain, wet) {
      // sky and moon light the spray evenly, whatever the time of day
      let root = group; while (root.parent) root = root.parent;
      amb.fill(0);
      for (const o of root.children) if (o.isHemisphereLight || o.isDirectionalLight) for (let i = 0; i < 3; i++) amb[i] += o.color.toArray()[i] * o.intensity * 0.5;
      if (cam) {
        cam.updateMatrixWorld();
        const e = cam.matrixWorld.elements;
        camAt.r = [e[0], e[1], e[2]]; camAt.u = [e[4], e[5], e[6]]; camAt.f = [-e[8], -e[9], -e[10]]; camAt.p = [e[12], e[13], e[14]];
        camAt.ty = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2) / cam.zoom; camAt.tx = camAt.ty * cam.aspect; camAt.px = 2 * camAt.ty / 640;
      }
      cars.length = brollies.length = 0;
      for (const s of stateMap?.values?.() ?? []) {
        if (s.kind !== 'car' && s.kind !== 'tram' && !(s.kind === 'ped' && s.a[2] > 0.5)) continue;
        const [x, , z] = s.pos, [qx, qy, qz, qw] = s.quat;
        if (WALKING && (x - camAt.p[0]) ** 2 + (z - camAt.p[2]) ** 2 > 7744) continue; // 88 m: neither roof nor beam reaches the splashes
        if (s.kind === 'ped') brollies.push(x, z);
        else cars.push({ x, z, dx: 1 - 2 * (qy * qy + qz * qz), dz: 2 * (qx * qz - qw * qy), len: s.kind === 'tram' ? 11 : 4.7, wid: s.kind === 'tram' ? 2.4 : 1.8 });
      }
      last = -1;
      if (canopy === undefined || (canopy && !canopy.parent)) {
        canopy = root.getObjectByName('ped_umbrella') ?? null;
        cloth = canopy && { shape: canopyShape(canopy.geometry) };
      }
      if (cloth) { cloth.matrices = canopy.instanceMatrix.array; cloth.count = canopy.count; }
      buildSplashes(B, camAt, t, rain, cover, lit, open, cloth);
      quads.geometry.instanceCount = B.n; rings.geometry.instanceCount = B.rings;
      for (const k of ['iPos', 'iU', 'iV', 'iCol']) { const a = quads.geometry.attributes[k]; a.clearUpdateRanges(); a.addUpdateRange(0, B.n * a.itemSize); a.needsUpdate = true; }
      ringBuf.clearUpdateRanges(); ringBuf.addUpdateRange(0, B.rings * 8); ringBuf.needsUpdate = true;
      // the lamps that matter most to the ground ahead
      const fx = camAt.p[0] + camAt.f[0] * 5, fz = camAt.p[2] + camAt.f[2] * 5;
      const w = ({ p, e }) => (e[0] + e[1] + e[2]) / ((p[0] - fx) ** 2 + p[1] ** 2 + (p[2] - fz) ** 2 + 1);
      const top = []; // short insertion sort: no garbage per frame worth naming
      for (const l of list) { const s = w(l); let i = top.length; if (i === LAMPS && s <= top[i - 1][0]) continue; if (i < LAMPS) top.push(null); else i--; for (; i > 0 && top[i - 1][0] < s; i--) top[i] = top[i - 1]; top[i] = [s, l]; }
      for (let i = 0; i < LAMPS; i++) { const l = top[i]?.[1]; U.uP.value[i].set(...(l ? l.p : [0, 1e3, 0]), 0); U.uE.value[i].set(...(l ? l.e : [0, 0, 0])); }
      U.uSky.value.set(...amb).multiplyScalar(1 / Math.PI);
    },
    // What rain_splash.py needs: the constants, the light on the ground and the ground's materials.
    exported() {
      const max = Math.max(1e-6, ...[0, 1, 2].map((c) => light.rgb.reduce((m, x, i) => (i % 3 === c && x > m ? x : m), 0)));
      let s = ''; for (const x of light.rgb) s += String.fromCharCode(Math.round(Math.sqrt(x / max) * 255));
      return { ...RAIN, ringFar: RING_FAR, beam: BEAM.e, lamps: list.map(({ p, e }) => [...p, ...e].map((v) => +v.toFixed(2))), light: { ...LIGHT, max, b64: btoa(s) }, ambient: [...amb] };
    },
  };
}
