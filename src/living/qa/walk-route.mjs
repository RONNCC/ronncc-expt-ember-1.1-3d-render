// A walker for tests: plans round what is seen, then walks with walkStep like someone holding W and steering.
//   const { legs, failure } = walkRoute(district, [[x, z, 'name'], ...]);
import { groundAt, walkStep, bodyOverlap } from '../camera/walk.js';

const DT = 0.05, SPEED = 2.5, STUCK = 2, ARRIVE = 0.3, PASS = 0.45;
const f = (v) => v.toFixed(2);
const clear = (d, x, z, r) => groundAt(d.walkable, x, z) !== null && d.solids.sample(x, z) >= r;

// Is the straight line free for a body with `r` m of room?
function lineClear(d, a, b, r) {
  const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.1);
  let y = null;
  for (let i = 0; i <= n; i++) {
    const x = a[0] + (b[0] - a[0]) * i / n, z = a[1] + (b[1] - a[1]) * i / n, g = groundAt(d.walkable, x, z);
    if (g === null || d.solids.sample(x, z) < r || (y !== null && Math.abs(g - y) > 0.3)) return false;
    y = g;
  }
  return true;
}
// Points to steer through from a to b (exclusive a), or null if no way exists. The navmesh knows the ground but not what
// stands on it, so this searches the solids themselves: A* over a 0.2 m grid that prefers room, then pulled straight.
export function planPath(d, a, b, r = 0.3) {
  if (lineClear(d, a, b, 0.35)) return [b];
  const C = 0.2, S = d.solids, nx = Math.ceil(S.nx * S.cell / C), nz = Math.ceil(S.nz * S.cell / C);
  const X = (i) => S.x0 + (i + 0.5) * C, Z = (k) => S.z0 + (k + 0.5) * C;
  const cell = ([x, z]) => { // nearest standable cell
    const i = Math.floor((x - S.x0) / C), k = Math.floor((z - S.z0) / C); let best = -1, bd = Infinity;
    for (let dk = -4; dk <= 4; dk++) for (let di = -4; di <= 4; di++) { const e = Math.hypot(X(i + di) - x, Z(k + dk) - z); if (e < bd && clear(d, X(i + di), Z(k + dk), r)) { bd = e; best = (k + dk) * nx + i + di; } }
    return best;
  };
  const s = cell(a), g = cell(b);
  if (s < 0 || g < 0) return null;
  const cost = new Float32Array(nx * nz).fill(Infinity), from = new Int32Array(nx * nz).fill(-1), done = new Uint8Array(nx * nz);
  const gi = g % nx, gk = (g - gi) / nx, buckets = []; // 0.1 m wide priority buckets
  const push = (c, w) => { const i = c % nx, k = (c - i) / nx; (buckets[Math.floor((w + Math.hypot(i - gi, k - gk) * C) * 10)] ??= []).push(c); };
  cost[s] = 0; push(s, 0);
  for (let q = 0; q < buckets.length && !done[g]; q++) while (buckets[q]?.length) {
    const c = buckets[q].pop(); if (done[c]) continue;
    done[c] = 1; const i = c % nx, k = (c - i) / nx, y = groundAt(d.walkable, X(i), Z(k));
    for (let dk = -1; dk <= 1; dk++) for (let di = -1; di <= 1; di++) {
      const a2 = i + di, b2 = k + dk, m = b2 * nx + a2;
      if ((!di && !dk) || a2 < 0 || b2 < 0 || a2 >= nx || b2 >= nz || done[m] || !clear(d, X(a2), Z(b2), r) || Math.abs(groundAt(d.walkable, X(a2), Z(b2)) - y) > 0.3) continue;
      const w = cost[c] + Math.hypot(di, dk) * C * (1 + 2 * Math.max(0, 0.6 - S.sample(X(a2), Z(b2))));
      if (w < cost[m]) { cost[m] = w; from[m] = c; push(m, w); }
    }
  }
  if (!done[g]) return null;
  const cells = []; for (let c = g; c >= 0; c = from[c]) cells.unshift([X(c % nx), Z((c - c % nx) / nx)]);
  cells.push(b);
  const path = []; let at = a;
  for (let i = 0; i < cells.length;) { // furthest cell in plain sight
    let j = i; for (let step = 64; step; step >>= 1) while (j + step < cells.length && lineClear(d, at, cells[j + step], r)) j += step;
    path.push(at = cells[j]); i = j + 1;
  }
  return path;
}

export const touching = (d, x, z) => {
  const n = d.solids.what?.(x, z, 0.5);
  return n ? `touching ${n}` : groundAt(d.walkable, x, z) === null ? 'off the walkable ground' : 'touching nothing visible: the walkable ground ends here';
};

const firstBlock = (d, a, b) => {
  const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.1);
  for (let i = 0; i <= n; i++) { const x = a[0] + (b[0] - a[0]) * i / n, z = a[1] + (b[1] - a[1]) * i / n; if (!clear(d, x, z, 0.25)) return `The straight line first meets something at (${f(x)}, ${f(z)}): ${touching(d, x, z)}`; }
  return '';
};

// Walks the stops in order. legs: [{ to, seconds, straight }]; failure: null or a sentence saying where and against what.
export function walkRoute(district, stops) {
  let feet = [stops[0][0], groundAt(district.walkable, stops[0][0], stops[0][1]), stops[0][1]];
  const legs = [], fail = (why) => ({ legs, feet, failure: why });
  if (feet[1] === null) return fail(`the route starts off the walkable ground at (${stops[0]})`);
  for (const [tx, tz, name] of stops.slice(1)) {
    const leg = `on the way to ${name} (${tx}, ${tz})`, plan = planPath(district, [feet[0], feet[2]], [tx, tz]);
    if (!plan) return fail(`no way ${leg}: nothing open leads there from (${f(feet[0])}, ${f(feet[2])}); at the goal, ${touching(district, tx, tz)}`);
    const direct = Math.hypot(tx - feet[0], tz - feet[2]), way = plan.reduce((n, p, i) => n + Math.hypot(p[0] - (plan[i - 1]?.[0] ?? feet[0]), p[1] - (plan[i - 1]?.[1] ?? feet[2])), 0);
    if (way > direct * 1.6 + 3) return fail(`the direct way is closed ${leg}: ${f(way)} m round for ${f(direct)} m. ${firstBlock(district, [feet[0], feet[2]], [tx, tz])}`);
    let t = 0;
    for (let w = 0; w < plan.length; w++) {
      const [px, pz] = plan[w], last = w === plan.length - 1; let best = Infinity, since = 0;
      for (;;) {
        const dx = px - feet[0], dz = pz - feet[2], left = Math.hypot(dx, dz);
        if (left < (last ? ARRIVE : PASS)) break;
        if (left < best - 0.1) { best = left; since = 0; } else if ((since += DT) > STUCK)
          return fail(`stuck for ${STUCK} s at (${f(feet[0])}, ${f(feet[2])}) ${leg}, steering to (${f(px)}, ${f(pz)}): ${touching(district, feet[0], feet[2])}`);
        const s = Math.min(left, SPEED * DT); feet = walkStep(district, feet, dx / left * s, dz / left * s); t += DT;
        const g = groundAt(district.walkable, feet[0], feet[2]);
        if (g === null || Math.abs(g - feet[1]) > 0.02) return fail(`left the ground at (${f(feet[0])}, ${f(feet[2])}) ${leg}`);
        if (bodyOverlap(district, feet) > 0.02) return fail(`walked into something at (${f(feet[0])}, ${f(feet[2])}) ${leg}: ${touching(district, feet[0], feet[2])}`);
      }
    }
    const miss = Math.hypot(tx - feet[0], tz - feet[2]);
    if (miss > 0.6) return fail(`ended ${f(miss)} m from ${name}`);
    legs.push({ to: name, seconds: t, straight: plan.length === 1, metres: t * SPEED });
  }
  return { legs, feet, failure: null };
}

export const ROUTE = [
  [14, 40, 'crossing south kerb'], [14, 24, 'crossing north kerb'], [38, 24, 'alley mouth'], [38, 0, 'alley'], [38, -26, 'promenade'],
  [-26, -40, 'pier'], [-26, -100, 'pier end'], [38, -26, 'promenade again'], [38, 0, 'alley again'], [38, 24, 'alley mouth again'],
  [38, 32, 'cw.east'], [34, 44, 'plaza'], [37, 45, "child's map"], [30, 54, 'tram stop frontage'], [35, 61, 'cw.tram'], [35, 70, 'day row'], [18, 74, 'fruit stall'],
];
