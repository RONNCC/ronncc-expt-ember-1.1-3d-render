// What can be walked through, what blocks without being seen, and where a walker could get trapped.
//   node qa/solid-audit.mjs [--all] [--min 0.3]   (--min: least distance outside every hand collider)
// (a) visible geometry in the body band next to walkable ground that no hand collider covers
// (b) hand colliders with nothing visible in the body band, or that keep a walker off open ground (invisible walls)
// (c) walkable pockets cut off from the main area, and walkable spots walkStep cannot leave
// (d) where walkable ground ends with nothing in sight to end it (kerbs of roads, the quay without a rail)
import { groundAt, walkStep, bodyOverlap } from '../camera/walk.js';
import { buildWorld } from './world.mjs';

const R = 0.25;
const inBox = ({ center, half, rotY = 0 }, x, z, pad) => {
  const c = Math.cos(rotY), s = Math.sin(rotY), dx = x - center[0], dz = z - center[2];
  return Math.abs(c * dx - s * dz) <= half[0] + pad && Math.abs(s * dx + c * dz) <= half[2] + pad;
};

export function auditSolids(district) {
  const S = district.solids, { nx, nz, cell, x0, z0 } = S, N = nx * nz, W = district.walkable;
  const X = (i) => x0 + (i + 0.5) * cell, Z = (k) => z0 + (k + 0.5) * cell;
  const ground = new Float32Array(N).fill(NaN), free = new Uint8Array(N);
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
    const y = groundAt(W, X(i), Z(k));
    if (y === null) continue;
    ground[k * nx + i] = y;
    free[k * nx + i] = S.sample(X(i), Z(k)) >= R ? 1 : 0;
  }
  const flood = (start, ok, into, id, out) => {
    const stack = [start]; into[start] = id;
    while (stack.length) {
      const c = stack.pop(), i = c % nx, k = (c - i) / nx; out(i, k, c);
      for (let dk = -1; dk <= 1; dk++) for (let di = -1; di <= 1; di++) {
        const a = i + di, b = k + dk, m = b * nx + a;
        if ((di || dk) && a >= 0 && b >= 0 && a < nx && b < nz && !into[m] && ok(m, c)) { into[m] = id; stack.push(m); }
      }
    }
  };
  // (a) solid cells within a body radius of walkable ground, not covered by a box that reaches the body band
  const boxes = district.colliders ?? [], uncovered = new Uint8Array(N);
  const reach = Math.ceil(R / cell);
  for (let k = reach; k < nz - reach; k++) for (let i = reach; i < nx - reach; i++) {
    if (!S.occupied(i, k)) continue;
    let g = NaN;
    for (let dk = -reach; dk <= reach && g !== g; dk++) for (let di = -reach; di <= reach && g !== g; di++) g = ground[(k + dk) * nx + i + di];
    if (g !== g) continue;
    if (!boxes.some((b) => b.center[1] + b.half[1] > g + S.lo && b.center[1] - b.half[1] < g + S.hi && inBox(b, X(i), Z(k), 0.1))) uncovered[k * nx + i] = 1;
  }
  // How far a point sticks out of the nearest box: facade relief is a few centimetres, a missing collider is much more.
  const proud = (x, z) => boxes.reduce((m, { center, half, rotY = 0 }) => {
    const c = Math.cos(rotY), s = Math.sin(rotY), dx = x - center[0], dz = z - center[2];
    return Math.min(m, Math.hypot(Math.max(Math.abs(c * dx - s * dz) - half[0], 0), Math.max(Math.abs(s * dx + c * dz) - half[2], 0)));
  }, Infinity);
  const mark = new Int32Array(N), clusters = [];
  for (let c = 0; c < N; c++) if (uncovered[c] && !mark[c]) {
    const q = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity, cells: 0, proud: 0, names: new Map() };
    flood(c, (m) => uncovered[m], mark, clusters.length + 1, (i, k) => {
      q.x0 = Math.min(q.x0, X(i)); q.x1 = Math.max(q.x1, X(i)); q.z0 = Math.min(q.z0, Z(k)); q.z1 = Math.max(q.z1, Z(k)); q.cells++;
      q.proud = Math.max(q.proud, proud(X(i), Z(k)));
      const o = S.ownerIndex?.(i, k); if (o) q.names.set(o, (q.names.get(o) ?? 0) + 1);
    });
    q.names = [...q.names].sort((a, b) => b[1] - a[1]).map(([o]) => S.ownerName(o));
    clusters.push(q);
  }
  clusters.sort((a, b) => b.proud - a.proud);
  // (b) boxes over or beside walkable ground: share of their footprint outline-or-inside that shows anything
  const invisible = [];
  for (const b of boxes) {
    const r = Math.hypot(b.half[0], b.half[2]) + 0.1; let seen = 0, floor = 0, open = 0, y = null;
    for (let k = Math.max(0, Math.floor((b.center[2] - r - z0) / cell)); k <= Math.min(nz - 1, (b.center[2] + r - z0) / cell); k++)
      for (let i = Math.max(0, Math.floor((b.center[0] - r - x0) / cell)); i <= Math.min(nx - 1, (b.center[0] + r - x0) / cell); i++) {
        if (!inBox(b, X(i), Z(k), 0.15)) continue;
        if (S.occupied(i, k)) seen++;
        if (ground[k * nx + i] === ground[k * nx + i]) { floor++; y = ground[k * nx + i]; }
        if (free[k * nx + i]) open++;
      }
    if (!floor || b.center[1] + b.half[1] <= y + 0.01 || b.center[1] - b.half[1] >= y + 1.7) continue; // not in anyone's way
    const area = open * cell * cell; // ground the box takes from a body that would touch nothing there
    if (!seen || area >= 0.5) invisible.push({ ...b, seen, area, low: b.center[1] + b.half[1] <= y + S.lo });
  }
  invisible.sort((a, b) => b.area - a.area);
  // (c) connected free ground, largest first; then every blocked walkable spot on a 0.5 m raster must be left within 4 s
  const comp = new Int32Array(N), areas = [];
  for (let c = 0; c < N; c++) if (free[c] && !comp[c]) {
    const a = { id: areas.length + 1, cells: 0, x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity };
    flood(c, (m, from) => free[m] && Math.abs(ground[m] - ground[from]) <= 0.3, comp, a.id, (i, k) => {
      a.cells++; a.x0 = Math.min(a.x0, X(i)); a.x1 = Math.max(a.x1, X(i)); a.z0 = Math.min(a.z0, Z(k)); a.z1 = Math.max(a.z1, Z(k));
    });
    a.area = a.cells * cell * cell; areas.push(a);
  }
  areas.sort((a, b) => b.cells - a.cells);
  const main = areas[0]?.id, trapped = [], step = Math.round(0.5 / cell);
  const reaches = ([x, , z], where) => {
    const i = Math.floor((x - x0) / cell), k = Math.floor((z - z0) / cell);
    for (let b = k - 1; b <= k + 1; b++) for (let a = i - 1; a <= i + 1; a++) if (where(comp[b * nx + a])) return true;
    return false;
  };
  // Deep inside a shop or a stall nobody ever stands: only spots an arm's length from open ground can trap a walker.
  const nearMain = (i, k, r = Math.ceil(0.6 / cell)) => { for (let b = Math.max(0, k - r); b <= Math.min(nz - 1, k + r); b++) for (let a = Math.max(0, i - r); a <= Math.min(nx - 1, i + r); a++) if (comp[b * nx + a] === main) return true; return false; };
  let blockedSpots = 0, pocketed = 0;
  for (let k = 0; k < nz; k += step) for (let i = 0; i < nx; i += step) {
    const c = k * nx + i;
    if (ground[c] !== ground[c] || comp[c] === main) continue;
    blockedSpots++;
    let out = false, pocket = false;
    for (let a = 0; a < 8 && !out; a++) {
      let p = [X(i), ground[c], Z(k)];
      for (let t = 0; t < 32 && !out; t++) { p = walkStep(district, p, 0.125 * Math.cos(a * Math.PI / 4), 0.125 * Math.sin(a * Math.PI / 4)); const ok = bodyOverlap(district, p) < 0.01; out = ok && reaches(p, (id) => id === main); pocket ||= ok && reaches(p, (id) => id > 0); }
    }
    if (!out && pocket) pocketed++; // led into a corner cut off from the rest, such as the inside of a stall
    else if (!out && nearMain(i, k)) trapped.push([X(i), ground[c], Z(k)]);
  }
  // (d) free ground that ends in the open: the walker stops though nothing is there to stop them
  const open = new Uint8Array(N), edges = [], seenEdge = new Int32Array(N);
  for (let c = nx + 1; c < N - nx - 1; c++) {
    if (comp[c] !== main) continue;
    for (const [m, dx, dz] of [[c - 1, -1, 0], [c + 1, 1, 0], [c - nx, 0, -1], [c + nx, 0, 1]]) if (ground[m] !== ground[m]) {
      const i = c % nx, k = (c - i) / nx; let blocked = false;
      for (let s = 0; s <= 0.6 && !blocked; s += 0.1) blocked = S.sample(X(i) + dx * s, Z(k) + dz * s) < 0.2;
      if (!blocked) open[c] = 1;
    }
  }
  for (let c = 0; c < N; c++) if (open[c] && !seenEdge[c]) {
    const e = { cells: 0, x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity };
    flood(c, (m) => open[m], seenEdge, edges.length + 1, (i, k) => { e.cells++; e.x0 = Math.min(e.x0, X(i)); e.x1 = Math.max(e.x1, X(i)); e.z0 = Math.min(e.z0, Z(k)); e.z1 = Math.max(e.z1, Z(k)); });
    e.metres = e.cells * cell; edges.push(e);
  }
  edges.sort((a, b) => b.metres - a.metres);
  return { clusters, invisible, areas, trapped, pocketed, blockedSpots, edges };
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  const arg = (n, d) => { const i = process.argv.indexOf(n); return i < 0 ? d : +process.argv[i + 1]; };
  const all = process.argv.includes('--all'), min = arg('--min', 0.3), f = (v) => v.toFixed(2);
  const { district, buildMs } = await buildWorld();
  const t = performance.now(), r = auditSolids(district);
  const list = (rows, n = all ? Infinity : 40) => { rows.slice(0, n).forEach((s) => console.log(s)); if (rows.length > n) console.log(`  ... ${rows.length - n} more (--all)`); };
  console.log(`solids built in ${buildMs.toFixed(0)} ms (${district.solids.stats.triangles} triangles near the walker), audit ${(performance.now() - t).toFixed(0)} ms`);
  const big = r.clusters.filter((c) => c.proud >= min);
  console.log(`\n(a) visible, no hand collider: ${big.length} things standing ${min} m or more clear of every collider; ${r.clusters.length - big.length} smaller reliefs (facades, sills)`);
  list(big.map((c) => `  x ${f(c.x0)}..${f(c.x1)}  z ${f(c.z0)}..${f(c.z1)}  out by ${f(c.proud)}  ${c.names.slice(0, 3).join(', ')}`));
  console.log(`\n(b) hand colliders that block where nothing is seen: ${r.invisible.length}`);
  list(r.invisible.map((b) => `  centre ${b.center.map(f).join(', ')}  half ${b.half.map(f).join(', ')}  ${b.seen ? 'partly empty' : 'nothing visible'}, ${f(b.area)} m2 of open ground${b.low ? ', lower than a step over' : ''}`));
  console.log(`\n(c) free ground: main area ${r.areas[0]?.area.toFixed(0)} m2; ${r.areas.length - 1} pockets cut off from it`);
  list(r.areas.slice(1).filter((a) => a.area >= 0.05).map((a) => `  ${f(a.area)} m2  x ${f(a.x0)}..${f(a.x1)}  z ${f(a.z0)}..${f(a.z1)}  beside ${district.solids.what((a.x0 + a.x1) / 2, (a.z0 + a.z1) / 2, 1) ?? '?'}`));
  console.log(`spots walkStep cannot leave: ${r.trapped.length} of ${r.blockedSpots} blocked ones tried; ${r.pocketed} more lead only into a pocket`);
  list(r.trapped.map((p) => `  ${p.map(f).join(', ')}`));
  const edges = r.edges.filter((e) => e.metres >= 1);
  console.log(`\n(d) ground that ends in the open: ${edges.reduce((n, e) => n + e.metres, 0).toFixed(0)} m in ${edges.length} runs`);
  list(edges.map((e) => `  ${e.metres.toFixed(0)} m  x ${f(e.x0)}..${f(e.x1)}  z ${f(e.z0)}..${f(e.z1)}`));
}
