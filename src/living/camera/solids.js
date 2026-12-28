// What a walker's body cannot pass through, read from the visible geometry itself instead of hand-listed boxes.
// A grid over the walkable area holds, at every node, the distance to the nearest visible surface that crosses the
// body band (ground + LO .. ground + HI). Built once at load; pure, no three.js import (reads geometry and matrices).
//
//   district.solids = solidsFor(district);   // walkStep in walk.js picks it up
//
// Left out: transparent and additive materials, sprites, points, lines, skinned meshes, invisible objects, water and
// weather by name, and any object (or child of one) with userData.passThrough or userData.moving.
// userData.shells = [[x0, x1, z0, z1], ...] on any object: plain full-height boxes in world space that stand for its detail
// (the shop fronts of district/facades.js).
// A see-through thing that should still block (a glass pane) sets userData.solid = true on the mesh.
import { groundAt } from './walk.js';

const CELL = 0.1;       // m between grid nodes
const LO = 0.35, HI = 1.6; // body band above the ground: lower is stepped over, higher is overhead
const REACH = 0.6;      // m; distances are only known this far from a surface
const SPACING = 0.05;   // m between samples along a surface edge
const PIECE = 1;        // m; larger triangles are split so that each piece uses its own ground height
const NAMES = /water|\brain\b|splash|puddle|mist|cloud|\bsky\b|halo|glow/i;
const Q = 10000;        // field units per metre

const flagged = (o) => o.userData && (o.userData.passThrough || o.userData.moving);
const seeThrough = (m) => !m || m.visible === false || m.transparent || m.blending === 2 || m.colorWrite === false;

// groundAt(x, z) -> height or null. bounds { x0, x1, z0, z1, y0, y1 }: y0..y1 is the range of ground heights.
// opts.discs: [{ x, z, r, name }] upright round things to add that are not in the group.
// opts.names keeps which mesh made each cell solid (for audits and failure messages).
export function buildSolids(group, ground, bounds = { x0: -41, x1: 81, z0: -111, z1: 97, y0: -0.5, y1: 2 }, { names = false, discs = [] } = {}) {
  const x0 = bounds.x0, z0 = bounds.z0, yLo = (bounds.y0 ?? -0.5) + LO, yHi = (bounds.y1 ?? 2) + HI;
  const nx = Math.ceil((bounds.x1 - x0) / CELL) + 1, nz = Math.ceil((bounds.z1 - z0) / CELL) + 1;
  const x1 = x0 + (nx - 1) * CELL, z1 = z0 + (nz - 1) * CELL;
  const FAR = REACH * Q;
  const field = new Uint16Array(nx * nz).fill(FAR);
  const seen = new Uint16Array(nx * nz); // 4 x 4 sub-cells already sampled
  const owner = names ? new Uint16Array(nx * nz) : null, meshes = [null];
  let meshId = 0, points = 0, triangles = 0;

  // Ground near a point, cached per 0.25 m: the body may stand up to its own radius away from what it touches.
  const GC = 0.25, gnx = Math.ceil((x1 - x0) / GC) + 1, gnz = Math.ceil((z1 - z0) / GC) + 1;
  const gcache = new Float32Array(gnx * gnz).fill(NaN), NONE = -1e9;
  const near = (x, z) => {
    const i = Math.max(0, Math.min(gnx - 1, Math.floor((x - x0) / GC))), k = Math.max(0, Math.min(gnz - 1, Math.floor((z - z0) / GC)));
    const c = k * gnx + i;
    let g = gcache[c];
    if (g === g) return g;
    const cx = x0 + (i + 0.5) * GC, cz = z0 + (k + 0.5) * GC;
    let y = ground(cx, cz);
    for (let a = 0; y === null && a < 8; a++) y = ground(cx + 0.4 * Math.cos(a * Math.PI / 4), cz + 0.4 * Math.sin(a * Math.PI / 4));
    return (gcache[c] = y ?? NONE);
  };

  const SPLAT = Math.ceil(REACH / CELL);
  const mark = (x, z) => {
    const fx = (x - x0) / CELL, fz = (z - z0) / CELL, i = Math.floor(fx), k = Math.floor(fz);
    if (i < 0 || k < 0 || i >= nx - 1 || k >= nz - 1) return;
    const bit = 1 << (((fz - k) * 4 | 0) * 4 + ((fx - i) * 4 | 0)), c = k * nx + i;
    if (seen[c] & bit) return;
    seen[c] |= bit; points++;
    if (owner && !owner[c]) owner[c] = meshId;
    const a0 = Math.max(0, i - SPLAT + 1), a1 = Math.min(nx - 1, i + SPLAT), b0 = Math.max(0, k - SPLAT + 1), b1 = Math.min(nz - 1, k + SPLAT);
    for (let b = b0; b <= b1; b++) {
      const dz = (b - fz) * CELL, dz2 = dz * dz;
      for (let a = a0, n = b * nx + a0; a <= a1; a++, n++) {
        const dx = (a - fx) * CELL, cur = field[n], d2 = (dx * dx + dz2) * (Q * Q);
        if (d2 < cur * cur) field[n] = Math.sqrt(d2);
      }
    }
  };
  const edge = (ax, az, bx, bz) => {
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / SPACING));
    for (let s = 0; s <= n; s++) mark(ax + (bx - ax) * s / n, az + (bz - az) * s / n);
  };

  // Clip polygon `src` (xyz triples, n corners) to y >= lo (sign 1) or y <= hi (sign -1).
  const bufA = new Float64Array(36), bufB = new Float64Array(36);
  const clip = (src, n, dst, y, sign) => {
    let m = 0;
    for (let a = 0; a < n; a++) {
      const p = a * 3, q = ((a + 1) % n) * 3, da = (src[p + 1] - y) * sign, db = (src[q + 1] - y) * sign;
      if (da >= 0) { dst[m++] = src[p]; dst[m++] = src[p + 1]; dst[m++] = src[p + 2]; }
      if ((da > 0 && db < 0) || (da < 0 && db > 0)) {
        const t = da / (da - db);
        dst[m++] = src[p] + (src[q] - src[p]) * t; dst[m++] = y; dst[m++] = src[p + 2] + (src[q + 2] - src[p + 2]) * t;
      }
    }
    return m / 3;
  };
  // One piece small enough to have a single ground height: clip to the band, draw outline and filled cells.
  const piece = (ax, ay, az, bx, by, bz, cx, cy, cz) => {
    const g = near((ax + bx + cx) / 3, (az + bz + cz) / 3);
    if (g === NONE) return;
    const lo = g + LO, hi = g + HI;
    if (Math.max(ay, by, cy) < lo || Math.min(ay, by, cy) > hi) return;
    bufA[0] = ax; bufA[1] = ay; bufA[2] = az; bufA[3] = bx; bufA[4] = by; bufA[5] = bz; bufA[6] = cx; bufA[7] = cy; bufA[8] = cz;
    let n = 3, P = bufA;
    if (Math.min(ay, by, cy) < lo) { n = clip(P, n, bufB, lo, 1); P = bufB; }
    if (Math.max(ay, by, cy) > hi) { const D = P === bufA ? bufB : bufA; n = clip(P, n, D, hi, -1); P = D; }
    if (!n) return;
    let mz0 = Infinity, mz1 = -Infinity;
    for (let a = 0; a < n; a++) {
      const p = a * 3, q = ((a + 1) % n) * 3;
      edge(P[p], P[p + 2], P[q], P[q + 2]);
      if (P[p + 2] < mz0) mz0 = P[p + 2];
      if (P[p + 2] > mz1) mz1 = P[p + 2];
    }
    for (let k = Math.ceil((mz0 - z0) / CELL - 0.5); k <= Math.floor((mz1 - z0) / CELL - 0.5); k++) { // fill (tables, counters)
      const z = z0 + (k + 0.5) * CELL;
      let l = Infinity, r = -Infinity;
      for (let a = 0; a < n; a++) {
        const p = a * 3, q = ((a + 1) % n) * 3, za = P[p + 2], zb = P[q + 2];
        if ((za <= z) === (zb <= z)) continue;
        const x = P[p] + (P[q] - P[p]) * (z - za) / (zb - za);
        if (x < l) l = x;
        if (x > r) r = x;
      }
      if (r - l > SPACING * 2) for (let x = l + CELL; x < r; x += CELL) mark(x, z);
    }
  };
  const split = (ax, ay, az, bx, by, bz, cx, cy, cz, depth) => {
    if (Math.min(ax, bx, cx) > x1 || Math.max(ax, bx, cx) < x0 || Math.min(az, bz, cz) > z1 || Math.max(az, bz, cz) < z0) return;
    if (Math.max(ay, by, cy) < yLo || Math.min(ay, by, cy) > yHi) return;
    const ab = (bx - ax) ** 2 + (bz - az) ** 2, bc = (cx - bx) ** 2 + (cz - bz) ** 2, ca = (ax - cx) ** 2 + (az - cz) ** 2;
    const m = Math.max(ab, bc, ca);
    if (m <= PIECE * PIECE || depth > 24) return piece(ax, ay, az, bx, by, bz, cx, cy, cz);
    if (m === ab) { const x = (ax + bx) / 2, y = (ay + by) / 2, z = (az + bz) / 2; split(ax, ay, az, x, y, z, cx, cy, cz, depth + 1); split(x, y, z, bx, by, bz, cx, cy, cz, depth + 1); }
    else if (m === bc) { const x = (bx + cx) / 2, y = (by + cy) / 2, z = (bz + cz) / 2; split(ax, ay, az, bx, by, bz, x, y, z, depth + 1); split(ax, ay, az, x, y, z, cx, cy, cz, depth + 1); }
    else { const x = (ax + cx) / 2, y = (ay + cy) / 2, z = (az + cz) / 2; split(ax, ay, az, bx, by, bz, x, y, z, depth + 1); split(x, y, z, bx, by, bz, cx, cy, cz, depth + 1); }
  };

  // Big triangles are first cut to the global band, so that a 20 m facade costs no more than its lowest metres.
  const t0 = new Float64Array(36), t1 = new Float64Array(36);
  const triangle = (ax, ay, az, bx, by, bz, cx, cy, cz) => {
    triangles++;
    const lo = Math.min(ay, by, cy), hi = Math.max(ay, by, cy);
    if (lo >= yLo && hi <= yHi) return split(ax, ay, az, bx, by, bz, cx, cy, cz, 0);
    t0[0] = ax; t0[1] = ay; t0[2] = az; t0[3] = bx; t0[4] = by; t0[5] = bz; t0[6] = cx; t0[7] = cy; t0[8] = cz;
    let n = 3, P = t0;
    if (lo < yLo) { n = clip(P, n, t1, yLo, 1); P = t1; }
    if (hi > yHi) { const D = P === t0 ? t1 : t0; n = clip(P, n, D, yHi, -1); P = D; }
    const R = P.slice(0, n * 3);
    for (let a = 1; a < n - 1; a++) split(R[0], R[1], R[2], R[a * 3], R[a * 3 + 1], R[a * 3 + 2], R[a * 3 + 3], R[a * 3 + 4], R[a * 3 + 5], 0);
  };

  let vx = new Float32Array(0), vy = vx, vz = vx;
  const drawMesh = (geo, e, ranges) => {
    const pos = geo.attributes?.position;
    if (!pos) return;
    const sphere = geo.boundingSphere ?? (geo.computeBoundingSphere?.(), geo.boundingSphere);
    if (sphere && sphere.radius >= 0) { // whole mesh out of reach?
      const c = sphere.center, s = sphere.radius * Math.sqrt(Math.max(e[0] ** 2 + e[1] ** 2 + e[2] ** 2, e[4] ** 2 + e[5] ** 2 + e[6] ** 2, e[8] ** 2 + e[9] ** 2 + e[10] ** 2)) + 1e-3;
      const sx = e[0] * c.x + e[4] * c.y + e[8] * c.z + e[12], sy = e[1] * c.x + e[5] * c.y + e[9] * c.z + e[13], sz = e[2] * c.x + e[6] * c.y + e[10] * c.z + e[14];
      if (sx + s < x0 || sx - s > x1 || sz + s < z0 || sz - s > z1 || sy + s < yLo || sy - s > yHi) return;
    }
    const n = pos.count, raw = !pos.isInterleavedBufferAttribute && !pos.normalized ? pos.array : null, st = pos.itemSize;
    if (vx.length < n) { vx = new Float32Array(n); vy = new Float32Array(n); vz = new Float32Array(n); }
    for (let i = 0; i < n; i++) {
      const x = raw ? raw[i * st] : pos.getX(i), y = raw ? raw[i * st + 1] : pos.getY(i), z = raw ? raw[i * st + 2] : pos.getZ(i);
      vx[i] = e[0] * x + e[4] * y + e[8] * z + e[12]; vy[i] = e[1] * x + e[5] * y + e[9] * z + e[13]; vz[i] = e[2] * x + e[6] * y + e[10] * z + e[14];
    }
    const idx = geo.index?.array ?? null, total = idx ? idx.length : n;
    for (const [start, count] of ranges ?? [[0, total]]) {
      const end = Math.min(total, start + count);
      for (let i = start; i + 2 < end; i += 3) {
        const a = idx ? idx[i] : i, b = idx ? idx[i + 1] : i + 1, c = idx ? idx[i + 2] : i + 2;
        const ay = vy[a], by = vy[b], cy = vy[c];
        if ((ay < yLo && by < yLo && cy < yLo) || (ay > yHi && by > yHi && cy > yHi)) continue;
        triangle(vx[a], ay, vz[a], vx[b], by, vz[b], vx[c], cy, vz[c]);
      }
    }
  };
  const mul = (a, b, out) => { // column-major 4 x 4, affine
    for (let c = 0; c < 4; c++) for (let r = 0; r < 3; r++) out[c * 4 + r] = a[r] * b[c * 4] + a[r + 4] * b[c * 4 + 1] + a[r + 8] * b[c * 4 + 2] + (c === 3 ? a[r + 12] : 0);
    return out;
  };
  const im = new Float64Array(16);
  const visit = (o) => {
    if (o.visible === false || flagged(o)) return;
    if (o.isMesh && !o.isSkinnedMesh && o.geometry && !NAMES.test(o.name)) {
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      const skip = mats.map((m) => (seeThrough(m) && !o.userData?.solid && !m?.userData?.solid) || NAMES.test(m?.name ?? ''));
      if (skip.includes(false)) {
        if (names) { meshes.push(o); meshId = meshes.length - 1; }
        const ranges = mats.length > 1 && o.geometry.groups?.length
          ? o.geometry.groups.filter((g) => !skip[g.materialIndex ?? 0]).map((g) => [g.start, g.count]) : null;
        if (o.isInstancedMesh) for (let i = 0; i < o.count; i++) drawMesh(o.geometry, mul(o.matrixWorld.elements, o.instanceMatrix.array.subarray(i * 16, i * 16 + 16), im), ranges);
        else drawMesh(o.geometry, o.matrixWorld.elements, ranges);
      }
    }
    if (o.userData?.shells) {
      if (names) { meshes.push({ name: `${o.name}.shell`, material: null, parent: null }); meshId = meshes.length - 1; }
      for (const [ax, bx, az, bz] of o.userData.shells) for (const [px, pz, qx, qz] of [[ax, az, bx, az], [bx, az, bx, bz], [bx, bz, ax, bz], [ax, bz, ax, az]]) {
        triangle(px, yLo, pz, qx, yLo, qz, qx, yHi, qz); triangle(px, yLo, pz, qx, yHi, qz, px, yHi, pz);
      }
    }
    for (const c of o.children) visit(c);
  };
  group.updateMatrixWorld?.(true);
  visit(group);

  // People at a fixed spot are drawn by a view of their own, so only their place is known here.
  for (const { x, z, r, name } of discs) {
    if (names) { meshes.push({ name, material: null, parent: null }); meshId = meshes.length - 1; }
    for (let a = 0, n = Math.ceil(r * 2 * Math.PI / SPACING); a < n; a++) mark(x + r * Math.cos(a / n * 2 * Math.PI), z + r * Math.sin(a / n * 2 * Math.PI));
    mark(x, z);
  }

  // Distance (m, at most REACH) from (x, z) to the nearest solid surface; `out` also gets the direction away from it.
  const sample = (x, z, out) => {
    const fx = (x - x0) / CELL, fz = (z - z0) / CELL, i = Math.floor(fx), k = Math.floor(fz);
    if (!(i >= 0 && k >= 0 && i < nx - 1 && k < nz - 1)) { if (out) { out.d = REACH; out.nx = out.nz = 0; } return REACH; }
    const n = k * nx + i, u = fx - i, v = fz - k, a = field[n], b = field[n + 1], c = field[n + nx], e = field[n + nx + 1];
    const d = (a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + e * u * v) / Q;
    if (out) {
      const gx = (b - a) * (1 - v) + (e - c) * v, gz = (c - a) * (1 - u) + (e - b) * u, l = Math.hypot(gx, gz);
      out.d = d; out.nx = l > 1 ? gx / l : 0; out.nz = l > 1 ? gz / l : 0;
    }
    return d;
  };
  const nameOf = (o) => { const m = Array.isArray(o.material) ? o.material[0] : o.material; const path = []; for (let p = o; p && path.length < 3; p = p.parent) if (p.name) path.unshift(p.name); return `${path.join('/') || o.type}${m?.name ? ` [${m.name}]` : ''}`; };
  return {
    cell: CELL, x0, z0, nx, nz, lo: LO, hi: HI,
    stats: { points, triangles },
    sample,
    // Is a body of this radius at (x, z) touching something solid? The band is measured from the ground there, so y is
    // only for callers that carry a feet position; this world has one walkable level.
    hits: (x, y, z, radius = 0.25) => sample(x, z) < radius,
    occupied: (i, k) => seen[k * nx + i] !== 0,
    ownerIndex: owner ? (i, k) => owner[k * nx + i] : null,
    ownerName: owner ? (id) => nameOf(meshes[id]) : null,
    // Name of the nearest solid thing within r (needs opts.names).
    what(x, z, r = 0.45) {
      if (!owner) return null;
      let best = Infinity, id = 0;
      const c = Math.ceil(r / CELL), i0 = Math.floor((x - x0) / CELL), k0 = Math.floor((z - z0) / CELL);
      for (let k = Math.max(0, k0 - c); k <= Math.min(nz - 1, k0 + c); k++) for (let i = Math.max(0, i0 - c); i <= Math.min(nx - 1, i0 + c); i++) {
        if (!owner[k * nx + i]) continue;
        const d = Math.hypot(x0 + (i + 0.5) * CELL - x, z0 + (k + 0.5) * CELL - z);
        if (d < best) { best = d; id = owner[k * nx + i]; }
      }
      return id && best <= r + CELL ? nameOf(meshes[id]) : null;
    },
  };
}

// Solids of a merged district over the bounds of its own walkable ground, with its locals who keep to one spot
// (district/locals.js); those who walk a path belong in district.movers.
const BODY = 0.18;
export function solidsFor(district, opts = {}) {
  const p = district.walkable.positions, b = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity, z0: Infinity, z1: -Infinity };
  for (let i = 0; i < p.length; i += 3) {
    b.x0 = Math.min(b.x0, p[i]); b.x1 = Math.max(b.x1, p[i]);
    b.y0 = Math.min(b.y0, p[i + 1]); b.y1 = Math.max(b.y1, p[i + 1]);
    b.z0 = Math.min(b.z0, p[i + 2]); b.z1 = Math.max(b.z1, p[i + 2]);
  }
  b.x0 -= 1; b.x1 += 1; b.z0 -= 1; b.z1 += 1;
  const discs = (district.locals ?? []).filter((l) => !l.path?.length).map((l) => ({ x: l.pos[0], z: l.pos[2], r: BODY, name: `local.${l.act}` }));
  return buildSolids(district.group, (x, z) => groundAt(district.walkable, x, z), b, { ...opts, discs });
}
