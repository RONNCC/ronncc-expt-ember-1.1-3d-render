// Pure walking geometry over a district's walkable triangles and what stands on them. y is up, metres.
// What blocks: `district.solids` (camera/solids.js, read from the visible geometry) when present, else the hand-written
// box `district.colliders`. `district.movers`, an optional array of boxes that may change every frame, blocks in both cases.
const STEP = 0.3; // largest rise or drop per stride
const RADIUS = 0.25, HEIGHT = 1.7; // body
const STRIDE = 0.1; // sweep sample spacing, well under the body radius so nothing is tunnelled through
const EPS = 1e-5; // Float32 vertex slack
const SLACK = 0.004; // overlap left after pushing out that still counts as clear
const DEEP = 0.06; // overlap from which the walker counts as inside something and is led out
const WEDGED = 0.05; // share of a stride won in the wanted direction below which a slide is only a shiver
const SLIDES = 0.25; // and share of it that a slide must cover at all (a wall met at 75 degrees)
const ASIDE = 0.75, PASSED = 0.15; // metres a caught walker may ease sideways, and must win by it
const detours = new WeakMap(); // the sidestep under way, carried by the position array that walkStep returned

// ---------- ground, indexed by 1 m cells ----------
const grounds = new WeakMap();
function groundIndex(walkable) {
  let g = grounds.get(walkable);
  if (g && g.p === walkable.positions && g.indices === walkable.indices) return g;
  const { positions: p, indices } = walkable;
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < p.length; i += 3) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); z0 = Math.min(z0, p[i + 2]); z1 = Math.max(z1, p[i + 2]); }
  const nx = p.length ? Math.floor(x1 - x0) + 2 : 0, nz = p.length ? Math.floor(z1 - z0) + 2 : 0;
  const cells = new Array(nx * nz);
  g = { p, indices, x0: x0 - 0.5, z0: z0 - 0.5, nx, nz, cells };
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i] * 3, b = indices[i + 1] * 3, c = indices[i + 2] * 3, m = 1e-3;
    const i0 = Math.floor(Math.min(p[a], p[b], p[c]) - m - g.x0), i1 = Math.floor(Math.max(p[a], p[b], p[c]) + m - g.x0);
    const k0 = Math.floor(Math.min(p[a + 2], p[b + 2], p[c + 2]) - m - g.z0), k1 = Math.floor(Math.max(p[a + 2], p[b + 2], p[c + 2]) + m - g.z0);
    for (let k = Math.max(0, k0); k <= Math.min(nz - 1, k1); k++) for (let j = Math.max(0, i0); j <= Math.min(nx - 1, i1); j++) (cells[k * nx + j] ??= []).push(a, b, c);
  }
  grounds.set(walkable, g);
  return g;
}

// Highest walkable surface at (x, z) not above fromY + STEP, or null (hole, road, water).
export function groundAt(walkable, x, z, fromY = Infinity) {
  const g = groundIndex(walkable), p = g.p, i = Math.floor(x - g.x0), k = Math.floor(z - g.z0);
  const tris = i >= 0 && k >= 0 && i < g.nx && k < g.nz ? g.cells[k * g.nx + i] : undefined;
  if (!tris) return null;
  let best = null;
  for (let t = 0; t < tris.length; t += 3) {
    const a = tris[t], b = tris[t + 1], c = tris[t + 2];
    const abx = p[b] - p[a], abz = p[b + 2] - p[a + 2], acx = p[c] - p[a], acz = p[c + 2] - p[a + 2];
    const det = abx * acz - acx * abz;
    if (!det) continue;
    const u = ((x - p[a]) * acz - acx * (z - p[a + 2])) / det;
    const v = (abx * (z - p[a + 2]) - (x - p[a]) * abz) / det;
    if (u < -EPS || v < -EPS || u + v > 1 + EPS) continue;
    const y = p[a + 1] + u * (p[b + 1] - p[a + 1]) + v * (p[c + 1] - p[a + 1]);
    if (y <= fromY + STEP + EPS && (best === null || y > best)) best = y;
  }
  return best;
}

// ---------- boxes, indexed by 4 m cells ----------
const BOX_CELL = 4, NO_BOXES = [];
const boxGrids = new WeakMap();
function boxesNear(colliders, x, z) {
  let g = boxGrids.get(colliders);
  if (!g || g.count !== colliders.length) {
    g = { count: colliders.length, cells: new Map() };
    for (const b of colliders) {
      const c = Math.abs(Math.cos(b.rotY ?? 0)), s = Math.abs(Math.sin(b.rotY ?? 0));
      const ex = c * b.half[0] + s * b.half[2] + 1, ez = s * b.half[0] + c * b.half[2] + 1;
      for (let k = Math.floor((b.center[2] - ez) / BOX_CELL); k <= Math.floor((b.center[2] + ez) / BOX_CELL); k++)
        for (let i = Math.floor((b.center[0] - ex) / BOX_CELL); i <= Math.floor((b.center[0] + ex) / BOX_CELL); i++) {
          const key = k * 65536 + i, list = g.cells.get(key);
          if (list) list.push(b); else g.cells.set(key, [b]);
        }
    }
    boxGrids.set(colliders, g);
  }
  return g.cells.get(Math.floor(z / BOX_CELL) * 65536 + Math.floor(x / BOX_CELL)) ?? NO_BOXES;
}

// Deepest overlap of a body standing at (x, y, z), in metres (0 when clear); hit.nx, hit.nz point the way out.
const hit = { depth: 0, nx: 0, nz: 0 }, field = { d: 0, nx: 0, nz: 0 };
function boxDepth({ center, half, rotY = 0 }, x, y, z) {
  if (center[1] + half[1] <= y + 0.01 || center[1] - half[1] >= y + HEIGHT) return; // ground underfoot, or overhead
  const cos = Math.cos(rotY), sin = Math.sin(rotY), dx = x - center[0], dz = z - center[2];
  const lx = cos * dx - sin * dz, lz = sin * dx + cos * dz, ox = Math.abs(lx) - half[0], oz = Math.abs(lz) - half[2];
  let nx, nz, depth;
  if (ox > 0 || oz > 0) { // centre outside the box
    const ex = Math.max(ox, 0), ez = Math.max(oz, 0), d = Math.hypot(ex, ez);
    depth = RADIUS - d; nx = Math.sign(lx) * ex / d; nz = Math.sign(lz) * ez / d;
  } else if (ox > oz) { depth = RADIUS - ox; nx = lx < 0 ? -1 : 1; nz = 0; } else { depth = RADIUS - oz; nx = 0; nz = lz < 0 ? -1 : 1; }
  if (depth <= hit.depth) return;
  hit.depth = depth; hit.nx = cos * nx + sin * nz; hit.nz = -sin * nx + cos * nz;
}
function overlap(district, x, y, z) {
  hit.depth = 0; hit.nx = 0; hit.nz = 0;
  if (district.solids) {
    const depth = RADIUS - district.solids.sample(x, z, field);
    if (depth > 0) { hit.depth = depth; hit.nx = field.nx; hit.nz = field.nz; }
  } else if (district.colliders?.length) for (const b of boxesNear(district.colliders, x, z)) boxDepth(b, x, y, z);
  if (district.movers) for (const b of district.movers) boxDepth(b, x, y, z);
  return hit.depth;
}
// Metres of overlap between a body with its feet at [x, y, z] and whatever blocks there; 0 when it stands clear.
export const bodyOverlap = (district, [x, y, z]) => overlap(district, x, y, z);

// Nearest clear standing spot around `pos`, leaning towards the wanted direction, or null.
function wayOut(district, pos, dx, dz) {
  let best = null, score = Infinity;
  for (let r = 0.1; r <= 6 && r * 0.6 < score; r += 0.1) {
    const n = Math.ceil(r * 40);
    for (let a = 0; a < n; a++) {
      const c = Math.cos((a / n) * 2 * Math.PI), s = Math.sin((a / n) * 2 * Math.PI), sc = r * (1 - 0.4 * (c * dx + s * dz));
      if (sc >= score) continue;
      const x = pos[0] + c * r, z = pos[2] + s * r, y = groundAt(district.walkable, x, z, pos[1]);
      if (y !== null && overlap(district, x, y, z) <= SLACK) { best = [x, y, z]; score = sc; }
    }
  }
  return best;
}

// Move feet [x, y, z] by (dx, dz), sliding along whatever blocks. Returns `feet` itself if nothing moved.
// A walker who is inside something (spawned there, or a cart moved onto them) is led to the nearest clear spot.
export function walkStep(district, feet, dx, dz) {
  const n = Math.ceil(Math.hypot(dx, dz) / STRIDE - 1e-9);
  if (!n) return feet;
  const sx = dx / n, sz = dz / n, len = Math.hypot(sx, sz), ux = sx / len, uz = sz / len;
  let pos = feet;
  // Step from `at` by (mx, mz), then push the body out of what it touches; that push is the slide. Null if wedged.
  const slide = (at, mx, mz) => {
    const ground = (x, z) => { const y = groundAt(district.walkable, x, z, at[1]); return y === null || at[1] - y > STEP + EPS ? null : y; };
    let x = at[0] + mx, z = at[2] + mz, y = ground(x, z), depth = 0;
    if (y === null) return null;
    for (let i = 0; i < 8 && (depth = overlap(district, x, y, z)) > (i ? SLACK / 20 : 0); i++) { x += hit.nx * depth; z += hit.nz * depth; }
    if (depth > SLACK && overlap(district, x, y, z) > SLACK) return null;
    return (y = ground(x, z)) === null ? null : [x, y, z];
  };
  const won = (from, to) => (to[0] - from[0]) * ux + (to[2] - from[2]) * uz; // metres in the wanted direction
  // A stride of l metres in the wanted direction, or null if what is left of it is too little to be more than a shiver.
  const stride = (at, l, mx = ux * l, mz = uz * l) => {
    const to = slide(at, mx, mz);
    return to && won(at, to) >= WEDGED * l && Math.hypot(to[0] - at[0], to[2] - at[2]) > SLIDES * l ? to : null;
  };
  // Caught on something shallow (a pole, a pilaster, a door frame): how far to ease sideways before going on lets the
  // walker pass? Plays it through first, so nobody sets out on a detour that leads back to the same spot.
  const around = () => {
    const l = Math.max(len, 0.015);
    for (let j = 1, q = [pos, pos]; j <= ASIDE / l; j++) for (const side of [1, -1]) {
      const at = q[side < 0 ? 1 : 0]; if (!at) continue;
      const vx = -uz * l * side, vz = ux * l * side, next = slide(at, vx, vz);
      const ok = next && (next[0] - at[0]) * vx + (next[2] - at[2]) * vz > 0.02 * l * l;
      q[side < 0 ? 1 : 0] = ok ? next : null;
      if (!ok) continue;
      for (let f = stride(next, l), k = 0.8 / l; f && k > 0; k--, f = stride(f, l)) if (won(pos, f) > PASSED) return { side, left: j * l, ux, uz };
    }
    return null;
  };
  let detour = detours.get(feet);
  if (detour && detour.ux * ux + detour.uz * uz < 0.9) detour = null; // turned away
  for (let i = 0; i < n; i++) {
    if (overlap(district, pos[0], pos[1], pos[2]) > DEEP) {
      const out = wayOut(district, pos, ux, uz);
      const tx = out ? out[0] - pos[0] : sx, tz = out ? out[2] - pos[2] : sz, d = Math.hypot(tx, tz), s = Math.min(1, len / d);
      const x = pos[0] + tx * s, z = pos[2] + tz * s, y = groundAt(district.walkable, x, z, pos[1]);
      if (y !== null) pos = [x, y, z]; else if (out) pos = out; else break;
      continue;
    }
    let next = null;
    if (!detour && !(next = stride(pos, len))) detour = around();
    if (detour) {
      next = slide(pos, -uz * len * detour.side, ux * len * detour.side);
      detour = next && detour.left > len * 1.01 ? { ...detour, left: detour.left - len } : null;
    }
    next ??= stride(pos, len, sx, 0) ?? stride(pos, len, 0, sz); // along the edge of the ground
    if (!next) break;
    pos = next;
  }
  if (detour && pos !== feet) detours.set(pos, detour);
  return pos;
}
