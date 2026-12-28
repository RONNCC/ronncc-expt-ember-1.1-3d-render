// Who goes where in the live walk (sim/live.js): the walkers of actors/pedestrians.js ask here for their next goal.
// Goals are things to look at or wait for (a stall, the rail, a shop window, the shelter), found from the places' own people and
// the solids, each with room for one person. A quota per area keeps the whole district peopled. Also: the tram's passengers,
// and where the people of district/locals.js who walk (a cart, a porter) are, so that the others go round them.
import { groundAt } from '../camera/walk.js';

const TAU = Math.PI * 2;
// [people wanted, x0, x1, z0, z1]; first match wins.
const AREAS = {
  pier: [5, -40, -14, -130, -33.4], harbour: [18, -41, 81, -33.4, -10], alley: [2, 35.5, 40.5, -10, 22], side: [11, 53.5, 74.5, -10, 22],
  road: [17, -41, 81, 22, 42], plaza: [7, 26, 44, 42, 52], tram: [11, -41, 81, 52, 70.5], market: [11, -41, 81, 70.5, 81],
};
const areaOf = (x, z) => Object.keys(AREAS).find((k) => { const a = AREAS[k]; return x >= a[1] && x <= a[2] && z >= a[3] && z <= a[4]; });
// Where the tram takes people: local x of its door, side of the body, floor height; actors/traffic.js opens it on the north side.
const DOOR = { x: 3.6, side: 1.55, floor: 0.55 }, KERB = 55.1, OFF = -60;

export function createPlan({ district, navmesh, walkable, solids, rng }) {
  const { query } = navmesh, spots = [], taken = new Map();
  const locals = district.locals ?? [], seated = locals.filter((l) => !l.path);
  const vec = (x, z) => ({ x, y: 0.15, z });
  const onMesh = (x, z) => { const p = navmesh.closestPoint([x, 0.15, z]); return Math.hypot(p[0] - x, p[2] - z) < 0.12; };
  // The mesh has islands (behind a stall, inside a fence): a goal must be reachable from the main pavement.
  const reach = (x, z) => { const p = navmesh.findPath([30, 0.15, 24], [x, 0.15, z]).at(-1); return !!p && Math.hypot(p[0] - x, p[2] - z) < 0.3; };
  const add = (kind, x, z, face, stay) => {
    if (spots.some((s) => Math.hypot(s.x - x, s.z - z) < 1.25) || !onMesh(x, z) || !reach(x, z)) return false;
    if ((groundAt(walkable, x, z) ?? 0) < 0.1 && z > -12) return false; // never stop on a crossing
    spots.push({ id: spots.length, kind, area: areaOf(x, z), x, z, face, stay }); return true;
  };

  // In front of whoever sells, cooks or shows something; a step to the side if the front is taken.
  for (const l of seated) {
    if (!['serve', 'cook', 'play_board', 'mend', 'fish', 'stand', 'phone'].includes(l.act)) continue;
    const yaw = l.yaw ?? 0, back = l.act === 'play_board' || l.act === 'fish', d0 = back ? 0.9 : 1.3; let n = 0;
    if (['stand', 'phone'].includes(l.act) && !(l.pos[2] > 76)) continue; // the ones behind the market stalls
    for (const d of [d0, d0 + 0.35, d0 + 0.7, d0 + 1.05, d0 + 1.4]) for (const s of [0, 0.75, -0.75, 1.4, -1.4]) {
      if (n > 1) break;
      const g = back ? -1 : 1, x = l.pos[0] + g * Math.sin(yaw) * d + Math.cos(yaw) * s, z = l.pos[2] + g * Math.cos(yaw) * d - Math.sin(yaw) * s;
      if (add('stall', x, z, [l.pos[0], l.pos[2]], [5, 16])) n++;
    }
  }
  // Walls with a window or a railing in front: walk a line, look for something solid within reach of the arm.
  const along = (kind, stay, step, at) => {
    for (let u = 0; u < 1000; u += step) {
      const q = at(u + (rng() - 0.5) * step * 0.5); if (!q) break;
      const [x, z, dx, dz] = q;
      for (let d = 0; d < 1.6; d += 0.2) { // from the line towards the wall
        const px = x + dx * d, pz = z + dz * d;
        if (solids.sample(px + dx * 0.85, pz + dz * 0.85) < 0.25) { if (solids.sample(px, pz) > 0.4) add(kind, px, pz, [px + dx * 3, pz + dz * 3], stay); break; }
      }
    }
  };
  const row = (x0, x1, z, dz) => (u) => (x0 + u < x1 ? [x0 + u, z, 0, dz] : null), col = (z0, z1, x, dx) => (u) => (z0 + u < z1 ? [x, z0 + u, dx, 0] : null);
  along('rail', [10, 40], 5, row(-13, 79, -31.6, -1));
  along('rail', [10, 40], 9, col(-88, -36, -23.6, 1));
  along('window', [4, 11], 7, row(-34, 76, 23.6, -1));
  along('window', [4, 11], 7, row(-34, 76, 40.4, 1));
  along('window', [4, 11], 8, row(-34, 74, 53.4, -1));
  along('window', [4, 11], 8, col(-8, 20, 55.6, -1));
  along('window', [4, 11], 8, col(-8, 20, 72.4, 1));
  // The shelter's kerb, the pier hall, the plaza, the two street corners.
  for (const [x, z, fx, fz] of [[13.4, 66.7, 12, 60], [15, 66.3, 14, 60], [18.6, 66.3, 17, 60], [20.4, 66.7, 19, 60], [23.4, 67, 21, 60], [25, 68.6, 18, 62]]) add('shelter', x, z, [fx, fz], [12, 40]);
  for (const [x, z, fx, fz] of [[-24.5, -36.5, -26, -60], [-27.6, -42, -26, -60], [-26, -58, -23, -60], [-27.4, -66, -29, -70], [-25, -77, -26, -95], [-36, -48, -45, -52], [-36, -72, -45, -70]]) add('pier', x, z, [fx, fz], [10, 30]);
  for (const [x, z, fx, fz] of [[32, 44, 41, 48], [35.5, 48.5, 40, 49.4], [30.5, 50.5, 28, 48], [39.2, 47, 40, 49.4], [42.3, 48, 40, 49.4]]) add('plaza', x, z, [fx, fz], [6, 18]);

  const free = (s) => !taken.has(s.id), count = {};
  const passengers = { waiting: [], riding: [], out: [], moving: [], want: 2, open: false };
  let api = null, tram = null, dwell = 0;
  const off = (p) => { p.off = { mode: 'gone' }; p.v.position.set(1000 + 4 * Number(p.id.slice(-3)), 0, 0); p.y = OFF; p.v.velocity.set(0, 0, 0); p.actual = 0; };
  const leave = (p) => { if (p.spot) { taken.delete(p.spot.id); p.spot = null; } };

  // Straight legs cut long and moved to the walker's own side (keep left), so that two streams pass instead of meeting head on.
  function path(from, goal, p) {
    const raw = navmesh.findPath(from, goal); if (raw.length < 2) return raw;
    p.side ??= 0.15 + 0.85 * rng();
    const out = [raw[0]], legs = [];
    for (let i = 1; i < raw.length; i++) {
      const a = raw[i - 1], b = raw[i], l = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(1, Math.round(l / 9));
      for (let k = 1; k <= n; k++) legs.push([a[0] + (b[0] - a[0]) * k / n, a[1], a[2] + (b[2] - a[2]) * k / n, (b[2] - a[2]) / (l || 1), -(b[0] - a[0]) / (l || 1)]);
    }
    for (const [i, [x, y, z, lx, lz]] of legs.entries()) {
      const last = i === legs.length - 1;
      if (!last && (groundAt(walkable, x, z) ?? 0) > 0.1) {
        const q = query.findClosestPoint(vec(x + lx * p.side, z + lz * p.side), { halfExtents: { x: 0.5, y: 1, z: 0.5 } }), a = out.at(-1), ref = q.success && q.polyRef ? query.findNearestPoly(vec(a[0], a[2])) : null;
        if (ref?.success && ref.nearestRef && Math.hypot(q.point.x - x, q.point.z - z) < 1.4) {
          const r = query.raycast(ref.nearestRef, vec(a[0], a[2]), q.point), nx = legs[i + 1], r2 = r.success && r.t >= 1 ? query.raycast(q.polyRef, q.point, vec(nx[0], nx[2])) : r;
          if (r2.success && r2.t >= 1) { out.push([q.point.x, q.point.y, q.point.z]); continue; }
        }
      }
      out.push([x, y, z]);
    }
    return out;
  }

  // The next thing to do: an area that has too few people, not too far, then a free spot in it.
  function next(p) {
    leave(p);
    const x = p.v.position.x, z = p.v.position.z, w = passengers;
    if (w.waiting.includes(p)) w.waiting.splice(w.waiting.indexOf(p), 1);
    if (tram && w.waiting.length < w.want && tram.mode !== 'dwell' && z > 38 && Math.hypot(x - 22, z - 55) < 45 && p.id !== 'ped_hero') {
      w.waiting.push(p); const k = [0, 1, 2, 3].find((n) => !w.waiting.some((q) => q !== p && q.berth === n)) ?? 0; p.berth = k;
      return api.setGoal(p, 'tram', navmesh.closestPoint([23.4 + 1.15 * k, 0.15, KERB - 0.3 - 0.5 * (k % 2)]));
    }
    for (const k in AREAS) count[k] = 0;
    for (const q of api.peds) if (q !== p && !q.off) { const a = q.spot?.area ?? areaOf(q.v.position.x, q.v.position.z); if (a) count[a]++; }
    let best = null, top = -1;
    for (const s of spots) {
      if (!free(s) || s.id === p.lastSpot) continue;
      const d = Math.hypot(s.x - x, s.z - z), a = AREAS[s.area]; if (!a || d < 3) continue;
      const need = Math.max(0.04, (a[0] - count[s.area]) / a[0]), score = need * (0.25 + rng()) / (1 + d / 45);
      if (score > top) { top = score; best = s; }
    }
    if (!best) return api.setGoal(p, 'wander', navmesh.randomPoint(rng));
    p.spot = best; p.lastSpot = best.id; taken.set(best.id, p.id);
    p.pass = rng() < 0.3; // looks in walking by, does not stop
    api.setGoal(p, 'spot', [best.x, 0.15, best.z]);
  }
  function arrive(sim, p) {
    if (p.goalKind === 'tram') { api.idle(p, 60, 80); p.face = [22, 60.6]; return; }
    if (p.goalKind === 'spot' && p.spot && !p.pass) { api.idle(p, ...p.spot.stay); p.face = p.spot.face; return; }
    next(p);
  }
  // Held up: no ground won in 1.5 s means squeeze past whoever is there; still none after three tries, go somewhere else.
  function stuck(sim, p) {
    const q = p.mark ??= { x: 1e9, z: 0, t: 0, n: 0 }, { x, z } = p.v.position;
    if (sim.t < q.t) return false;
    const won = Math.hypot(x - q.x, z - q.z) > 0.6;
    q.n = won || sim.t - q.t > 0.5 ? 0 : q.n + 1; q.x = x; q.z = z; q.t = sim.t + 1.5;
    if (q.n) p.squeeze = sim.t + 2.5;
    return q.n > 3 && !(q.n = 0);
  }
  const start = () => { // first places: spread by quota
    let r = rng() * Object.values(AREAS).reduce((s, a) => s + a[0], 0), k = 'road';
    for (k in AREAS) if ((r -= AREAS[k][0]) < 0) break;
    const here = spots.filter((s) => s.area === k), s = here[Math.floor(rng() * here.length)] ?? spots[0];
    return navmesh.closestPoint([s.x + (rng() - 0.5) * 6, 0.15, s.z + (rng() - 0.5) * 2]);
  };

  // ---------- tram ----------
  const rail = (p, mode, pts, wait) => { leave(p); p.off = { mode, pts, i: 0, wait, held: 0 }; p.v.velocity.set(0, 0, 0); };
  function stepOff(sim, p, dt) {
    const o = p.off; p.actual = 0;
    if (o.mode === 'gone') return;
    if ((o.wait -= dt) > 0) return;
    const pos = p.v.position;
    if (o.from) { pos.set(o.from[0], 0, o.from[2]); p.y = o.from[1]; o.from = null; }
    const [tx, ty, tz] = o.pts[o.i], dx = tx - pos.x, dz = tz - pos.z, d = Math.hypot(dx, dz), s = 1.15 * dt, v = sim.visitor;
    if (v && Math.hypot(v[0] - pos.x - dx / (d || 1) * 0.5, v[2] - pos.z - dz / (d || 1) * 0.5) < 0.6 && (o.held += dt) < 4) return; // someone in the way: wait a little
    if (d <= s + 1e-6) { pos.x = tx; pos.z = tz; p.y = ty; if (++o.i < o.pts.length) return; if (o.mode === 'board') { off(p); passengers.riding.push(p); } else { p.off = null; next(p); } return; }
    pos.x += dx / d * s; pos.z += dz / d * s; p.y += (ty - p.y) * s / d;
    p.actual = 1.15; p.phase += (s * TAU) / 1.4;
    api.turn(p, dx, dz, dt);
  }
  function step(sim, dt) {
    const w = passengers; if (!tram || !api) return;
    if (tram.mode !== 'dwell') { w.open = false; tram.dwell = dwell; return; }
    if (!w.open && tram.doors < 0.95) return;
    const [x, , z] = tram.pose.pos, door = x + DOOR.x, side = z - DOOR.side, inside = [door, DOOR.floor, side + 0.75], stepUp = [door, 0.05, side - 0.35];
    if (!w.open) {
      w.open = true; w.out = w.riding.splice(0, Math.min(w.riding.length, 2 + Math.floor(rng() * 3)));
      w.out.forEach((p, k) => { rail(p, 'alight', [stepUp, [door - 1.5 - 0.7 * k, 0, 57.4], [door - 2.4 - 0.9 * k, 0.15, KERB - 0.5 * (k % 2)]], 0.05 + 1.3 * k); p.off.from = inside; });
      const here = w.waiting.filter((p) => p.mode === 'idle' && p.goalKind === 'tram').slice(0, 4), t0 = 1.3 * w.out.length + 0.6;
      here.forEach((p, k) => { w.waiting.splice(w.waiting.indexOf(p), 1); rail(p, 'board', [[door + 0.35, 0, 57.4], stepUp, inside], t0 + 1.4 * k); });
      w.want = 2 + Math.floor(rng() * 3); w.moving = [...w.out, ...here];
    }
    // The doors stay open while someone is still on the way through them.
    if (w.moving.some((p) => p.off && p.off.mode !== 'gone' && (p.off.mode === 'board' || p.off.from || p.v.position.z > 57.5))) tram.dwell = Math.max(tram.dwell, tram.dwellT + 1.9);
  }

  // ---------- locals who walk (the same closed form as district/locals.js) ----------
  const hash = (a, b, c) => {
    let h = Math.imul(Math.floor(a * 97) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(Math.floor(b * 89) + 77, 0xc2b2ae35) ^ Math.imul(c + 1, 0x27d4eb2f);
    h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const movers = locals.map((l, i) => ({ l, i })).filter(({ l }) => l.path?.length === 2).map(({ l, i }) => {
    const [x, , z] = l.pos, r = (k) => hash(x, z, k), h = l.look?.h ?? 0.96 + 0.07 * r(20), [a, b] = l.path, L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const v = Math.min((l.act === 'stroll' ? 0.95 + 0.25 * r(25) : l.act === 'carry' ? 0.95 : 0.8) * (0.4 + 0.6 * h), (L / 0.9) * 0.7), Tw = L / v + 0.9, half = Tw + (l.act === 'push_cart' ? 5 : 2.6);
    return { i, a, u: [(b[0] - a[0]) / L, (b[1] - a[1]) / L], L, v, Tw, half, t0: (l.phase ?? 0) + r(24) * 2 * half, cart: l.act === 'push_cart' };
  });
  const moverAt = (m, t) => {
    const n = (t + m.t0) / m.half, leg = Math.floor(n), on = Math.min((n - leg) * m.half, m.Tw), back = (leg & 1) !== 0;
    let s = Math.min(m.L, Math.max(0, m.v * (on - 0.45))); if (back) s = m.L - s;
    return { x: m.a[0] + m.u[0] * s, z: m.a[1] + m.u[1] * s, dx: back ? -m.u[0] : m.u[0], dz: back ? -m.u[1] : m.u[1] };
  };
  // Round things nobody walks through, as pedestrians.js takes props: the visitor, the walking locals and a cart in front of them.
  const round = Array.from({ length: 1 + movers.length * 2 }, () => ({ pos: [0, 99, 0], a: [2] }));
  const bodies = (sim) => {
    const v = sim.visitor; round[0].pos = [v[0], 0, v[2]]; let n = 1;
    for (const m of movers) { const q = moverAt(m, sim.t); round[n++].pos = [q.x, 0, q.z]; if (m.cart) round[n++].pos = [q.x + q.dx * 1.25, 0, q.z + q.dz * 1.25]; }
    return round.slice(0, n);
  };

  return {
    _peds: () => api.peds, spots, taken, passengers, movers, moverAt, areaOf, next, arrive, start, path, bodies, stuck, step, stepOff, solids,
    bind(a, traffic) { api = a; tram = traffic; dwell = tram?.dwell; },
    ready() { for (const p of api.peds.slice(-3)) { leave(p); off(p); passengers.riding.push(p); } }, // already on the first tram
  };
}
