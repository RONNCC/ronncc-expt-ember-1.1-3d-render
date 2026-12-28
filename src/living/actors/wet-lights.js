// What the wet ground is made of and what it mirrors, for the film's road (wet-ground.js) and the walk's (wet-ground-walk.js).
import { hashCell } from './rain-splash.js';
import { lampSites } from '../district/streetlights.js';
import { OVERHEAD } from '../district/overhead.js';
import { WALKING } from '../district/walking.js';
import { lampSites as quayLamps } from '../district/harbour.js';

export const LOW = {
  tile: 16, px: 1024,                                            // m, texels: the map of low places
  octaves: [[8, 1], [16, 0.75], [32, 0.5], [64, 0.3], [128, 0.18], [256, 0.14], [512, 0.3]], // lattice cells per tile, weight
  level: 0.505, edge: 0.018, paint: 0.02,                        // water stands where the map is above level; paint lies higher
  discs: WALKING ? 12 : 8,                                       // lights mirrored at a time
};

// Height of the ground in the tile, 0..1 with mean 0.5.
export function lowPlaces(size = LOW.px) {
  const h = new Float32Array(size * size);
  let sum = 0;
  LOW.octaves.forEach(([n, w], o) => {
    sum += w;
    const g = new Float32Array(n * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) g[j * n + i] = hashCell(i, j, 40 + o, 0) / 4294967296;
    const K = new Uint16Array(size), L = new Uint16Array(size), F = new Float64Array(size);
    for (let i = 0; i < size; i++) { const u = ((i + 0.5) / size) * n, k = Math.floor(u), f = u - k; K[i] = k; L[i] = (k + 1) % n; F[i] = f * f * (3 - 2 * f); }
    for (let y = 0; y < size; y++) {
      const j = K[y], J = L[y], b = F[y];
      for (let x = 0; x < size; x++) {
        const i = K[x], I = L[x], a = F[x], p = g[j * n + i], q = g[J * n + i];
        h[y * size + x] += w * ((p + (g[j * n + I] - p) * a) * (1 - b) + (q + (g[J * n + I] - q) * a) * b);
      }
    }
  });
  for (let i = 0; i < h.length; i++) h[i] /= sum;
  return h;
}
// Everything the road can mirror: the lamps, what hangs over the crossing, the lit signs near the ground and the open shops.
// t: half the length of a bar along the ground (x, z).
export function mirrorDiscs(emitters, root) {
  const lamps = lampSites().map(([x, z]) => ({ p: [x, 5.05, z], n: [0, -1, 0], r: 0.25, e: [16, 11.5, 6.5] }));
  // film: neon is far brighter than it is painted, or its colour would clip to white; the road sees all of it
  const neon = (e) => { const m = Math.max(...e); return WALKING ? 1 : 1 + 7 * (1 - Math.min(...e) / m) ** 2; };
  const signs = emitters.filter((l) => l.n && Math.abs(l.n[1]) < 0.5 && l.p[1] < (WALKING ? 9 : 16)).map((l) => { const k = neon(l.e); return { ...l, e: l.e.map((v) => v * k), r: 0.8 }; }).filter((l) => l.e[0] + l.e[1] + l.e[2] > 1);
  // on foot: the promenade's lamps too
  if (WALKING) lamps.push(...quayLamps().map(([x, z]) => ({ p: [x, 4.75, z], n: [0, -1, 0], r: 0.22, e: [10, 7, 3.8] })));
  const shops = [];
  root?.traverse((o) => { if (o.userData.panels) shops.push(...o.userData.panels); });
  return [...OVERHEAD, ...lamps, ...signs, ...shops].map((d) => ({ t: [0, 0], ...d }));
}
// The LOW.discs that are brightest in the ground the eye p sees along f, each judged at the spot that mirrors it. The last
// ones fade to nothing, so a source never pops in. rain -> [{...disc, k}]
const vals = new Float64Array(64), best = []; // the best n + 1, kept in order; written over every frame: this runs over hundreds of lamps and signs
export function pickDiscs(list, p, f, n = LOW.discs) {
  let m = 0; const px = p[0], py = p[1], pz = p[2];
  if (py > 0.1) for (let k = 0; k < list.length; k++) {
    const D = list[k], q = D.p, d = D.n, e = D.e, s = py / (py + q[1]), gx = (q[0] - px) * s, gz = (q[2] - pz) * s, a = Math.sqrt(gx * gx + py * py + gz * gz), ux = gx / a, uy = -py / a, uz = gz / a, b = a / s; // m from eye to spot, and on to the source
    const face = -(d[0] * ux - d[1] * uy + d[2] * uz), ahead = Math.min(1, Math.max(0, 2 * (ux * f[0] + uy * f[1] + uz * f[2])));
    const v = ahead * Math.max(0, face) * (e[0] + e[1] + e[2]) / (b * b + 1) * (0.02 + 0.98 * (1 + uy) ** 5);
    if (m > n && v <= vals[n]) continue;
    let i = m > n ? n : m++;
    for (; i > 0 && vals[i - 1] < v; i--) { vals[i] = vals[i - 1]; best[i] = best[i - 1]; } vals[i] = v; best[i] = D;
  }
  const last = m > n ? vals[n] : 0, out = [];
  for (let i = 0; i < Math.min(n, m); i++) if (vals[i] > 0) out.push({ ...best[i], k: Math.min(1, 3 * (1 - last / vals[i])) });
  return out;
}
