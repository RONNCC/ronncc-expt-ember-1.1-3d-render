// Pure walking geometry over a district's walkable triangles and box colliders. y is up, metres.
const STEP = 0.3; // largest rise or drop per stride
const RADIUS = 0.25, HEIGHT = 1.7; // body
const STRIDE = 0.1; // sweep sample spacing, well under the body diameter so nothing is tunnelled through
const EPS = 1e-5; // Float32 vertex slack

// Highest walkable surface at (x, z) not above fromY + STEP, or null (hole, road, water).
export function groundAt(walkable, x, z, fromY = Infinity) {
  const { positions: p, indices } = walkable;
  let best = null;
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i] * 3, b = indices[i + 1] * 3, c = indices[i + 2] * 3;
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

// Does a body standing at (x, y, z) overlap the box? Boxes ending at or below the feet are ground.
function hits({ center, half, rotY = 0 }, x, y, z) {
  if (center[1] + half[1] <= y + 0.01 || center[1] - half[1] >= y + HEIGHT) return false;
  const cos = Math.cos(rotY), sin = Math.sin(rotY), dx = x - center[0], dz = z - center[2];
  const ex = Math.max(Math.abs(cos * dx - sin * dz) - half[0], 0);
  const ez = Math.max(Math.abs(sin * dx + cos * dz) - half[2], 0);
  return ex * ex + ez * ez < RADIUS * RADIUS;
}

// Move feet [x, y, z] by (dx, dz), sliding along whatever blocks. Returns `feet` itself if nothing moved.
export function walkStep(district, feet, dx, dz) {
  const n = Math.ceil(Math.hypot(dx, dz) / STRIDE), sx = dx / n, sz = dz / n;
  let pos = feet;
  const move = (mx, mz) => {
    if (!mx && !mz) return false;
    const x = pos[0] + mx, z = pos[2] + mz, y = groundAt(district.walkable, x, z, pos[1]);
    if (y === null || pos[1] - y > STEP + EPS || district.colliders.some((b) => hits(b, x, y, z))) return false;
    pos = [x, y, z];
    return true;
  };
  for (let i = 0; i < n; i++) if (!move(sx, sz) && !move(sx, 0) && !move(0, sz)) break;
  return pos;
}
