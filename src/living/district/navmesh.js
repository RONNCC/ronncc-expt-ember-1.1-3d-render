// Navmesh for the district walkable surface (recast-navigation). Works in node and browser.
import { init, NavMeshQuery } from '@recast-navigation/core';
import { generateSoloNavMesh } from '@recast-navigation/generators';

// Voxel config: cs 0.25 m, ch 0.05 m. Kerb step 0.13 m < climb 0.3 m, so crosswalks connect to sidewalks.
const CONFIG = {
  cs: 0.25, ch: 0.05,
  walkableHeight: 40, walkableClimb: 6, walkableRadius: 2, // 2.0 m, 0.3 m, 0.5 m (voxels)
  maxEdgeLen: 48, maxSimplificationError: 1.1, minRegionArea: 8, mergeRegionArea: 20,
  maxVertsPerPoly: 6, detailSampleDist: 2, detailSampleMaxError: 0.05,
};
const HALF = { x: 4, y: 20, z: 4 };
const FAR = { x: 80, y: 40, z: 80 }; // fallback for points far off the walkable
const arr = (p) => [p.x, p.y, p.z];
const vec = (p) => ({ x: p[0], y: p[1], z: p[2] });

// `blockers` (box colliders) cut holes: each gets a downward-facing lid, which recast counts as unwalkable with no headroom.
function withLids({ positions, indices }, blockers) {
  const p = Array.from(positions), t = Array.from(indices);
  for (const { center: [x, y, z], half: [hx, hy, hz], rotY = 0 } of blockers) {
    if (y + hy < 0.5 || y - hy > 1.8) continue; // kerbs are stepped over, signs walked under
    const c = Math.cos(rotY), s = Math.sin(rotY), v = p.length / 3;
    for (const [a, b] of [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]]) p.push(x + c * a + s * b, 0.55, z - s * a + c * b);
    t.push(v, v + 1, v + 2, v, v + 2, v + 3); // seen from below
  }
  return [new Float32Array(p), new Uint32Array(t)];
}

// `config` overrides CONFIG (the live walk keeps less distance: its blockers already follow what is drawn).
export async function buildNavMesh(walkable, blockers = null, config = {}) {
  await init();
  const { positions, indices } = walkable;
  const res = generateSoloNavMesh(...(blockers ? withLids(walkable, blockers) : [positions, indices]), { ...CONFIG, ...config });
  if (!res.success) throw new Error(`navmesh: ${res.error}`);
  const query = new NavMeshQuery(res.navMesh);
  query.defaultQueryHalfExtents = HALF;

  // Area-weighted triangle table for deterministic random points (recast's own RNG is global state).
  const tris = indices.length / 3, cum = new Float64Array(tris);
  let total = 0;
  for (let t = 0; t < tris; t++) {
    const [a, b, c] = [indices[t * 3] * 3, indices[t * 3 + 1] * 3, indices[t * 3 + 2] * 3];
    total += Math.abs((positions[b] - positions[a]) * (positions[c + 2] - positions[a + 2]) - (positions[c] - positions[a]) * (positions[b + 2] - positions[a + 2])) / 2;
    cum[t] = total;
  }
  let bx0 = Infinity, bx1 = -Infinity, bz0 = Infinity, bz1 = -Infinity;
  for (let i = 0; i < positions.length; i += 3) {
    bx0 = Math.min(bx0, positions[i]); bx1 = Math.max(bx1, positions[i]);
    bz0 = Math.min(bz0, positions[i + 2]); bz1 = Math.max(bz1, positions[i + 2]);
  }

  const closestPoint = (p) => {
    const r = query.findClosestPoint(vec(p));
    if (r.success && r.polyRef) return arr(r.point);
    const c = [Math.min(bx1, Math.max(bx0, p[0])), p[1], Math.min(bz1, Math.max(bz0, p[2]))]; // walkable bounds
    return arr(query.findClosestPoint(vec(c), { halfExtents: FAR }).point);
  };
  return {
    navMesh: res.navMesh,
    query,
    findPath(a, b) {
      const r = query.computePath(vec(a), vec(b));
      return r.success ? r.path.map(arr) : [];
    },
    randomPoint(rng) {
      const u = rng() * total;
      let lo = 0, hi = tris - 1;
      while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] < u) lo = m + 1; else hi = m; }
      let r1 = rng(), r2 = rng();
      if (r1 + r2 > 1) { r1 = 1 - r1; r2 = 1 - r2; }
      const [a, b, c] = [indices[lo * 3] * 3, indices[lo * 3 + 1] * 3, indices[lo * 3 + 2] * 3];
      const p = [0, 1, 2].map(k => positions[a + k] + r1 * (positions[b + k] - positions[a + k]) + r2 * (positions[c + k] - positions[a + k]));
      return closestPoint(p); // snaps off the eroded 0.5 m edge band
    },
    closestPoint,
  };
}
