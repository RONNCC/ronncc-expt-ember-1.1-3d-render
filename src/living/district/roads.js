// Ground a visitor on foot can cross but the world's own walkers never use: the carriageways. Added to `walkable` for the
// walk only (camera/walk-mode.js), so navmesh paths, tapes and the shots do not change.
const RECTS = [[-40, 80, 26, 38], [58, 70, -20, 26], [-40, 80, 56, 66]]; // main road, side street, tram street

export function withRoads({ positions, indices }) {
  const n = positions.length, p = new Float32Array(n + RECTS.length * 12), t = new Uint32Array(indices.length + RECTS.length * 6);
  p.set(positions); t.set(indices);
  RECTS.forEach(([x0, x1, z0, z1], i) => {
    p.set([x0, 0, z0, x0, 0, z1, x1, 0, z1, x1, 0, z0], n + i * 12);
    const v = n / 3 + i * 4;
    t.set([v, v + 1, v + 2, v, v + 2, v + 3], indices.length + i * 6);
  });
  return { positions: p, indices: t };
}
