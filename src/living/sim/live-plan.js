// Who goes where in the live walk (sim/live.js): the walkers of actors/pedestrians.js ask here for their next goal.
// Goals are things to look at or wait for (a stall, the rail, a shop window, the shelter), found from the places' own people and
// the solids, each with room for one person. A quota per area keeps the whole district peopled. Also: the tram's passengers,
// and where the people of district/locals.js who walk (a cart, a porter) are, so that the others go round them.
import { groundAt } from '../camera/walk.js';
import { Q } from '../quality.js';

const TAU = Math.PI * 2;
// [people wanted, x0, x1, z0, z1]; first match wins.
const AREAS = {
  pier: [5, -40, -14, -130, -33.4], harbour: [34, -41, 81, -33.4, -10], alley: [1, 35.5, 40.5, -10, 22], side: [11, 53.5, 74.5, -10, 22],
  road: [20, -41, 81, 22, 42], plaza: [7, 26, 44, 42, 52], tram: [17, -41, 81, 52, 70.5], market: [10, -41, 81, 70.5, 81],
};
const areaOf = (x, z) => Object.keys(AREAS).find((k) => { const a = AREAS[k]; return x >= a[1] && x <= a[2] && z >= a[3] && z <= a[4]; });
// Where the tram takes people: local x of its door, side of the body, floor height; actors/traffic.js opens it on the north side.
// Who is out together: [how many such groups, the first one's clothes, then for each companion: clothes, place beside the first
// (metres to the left, metres ahead) and whether they have an umbrella of their own]. The first holds one, in the left hand.
const PARTIES = [
  [4, ['office', 'office', 'hero', 'raincoat'], [['trench', 'cardigan', 'office', 'auntie'], 0.52, 0, 0]],           // a couple under one umbrella
  [3, ['trench', 'office', 'auntie'], [['hero', 'elder', 'auntie'], -1.14, 0.05, 1]],                                // two friends, one each
  [4, ['cardigan', 'auntie', 'trench', 'office'], [['child', 'pupil', 'child', 'child'], 0.45, 0.04, 0]],            // with a child
  [2, ['office', 'trench'], [['trench', 'child'], 0.5, 0, 0], [['office', 'cardigan'], -1.14, -0.1, 1]],             // three
];
const COUNT = Q.people; // 92 at full quality, 80 in the tapes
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

  // Someone waiting for somebody: back to a wall or by the kerb, looking up and down the street.
  for (const [x, z, fx, fz] of [[-30, 23.4, -20, 30], [-9.5, 23.4, 0, 30], [8, 23.4, 16, 30], [46, 23.4, 38, 30], [-24, 40.8, -30, 34], [-3, 40.8, 6, 34], [32, 40.8, 24, 34], [50, 40.8, 44, 34],
    [-32, -22.5, -20, -27], [-12, -22.5, -4, -30], [6, -23, 0, -30], [22, -22.5, 30, -30], [41, -21, 41, -30], [60, -21.5, 50, -30], [74, -22, 62, -28],
    [-24, 54.9, -14, 58], [-6, 54.6, 4, 58], [6, 54.8, 14, 58], [30, 54.6, 22, 58], [48, 54.8, 40, 58], [-10, 68, 0, 62], [40, 68, 30, 62]]) add('wait', x, z, [fx, fz], [12, 34]);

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
    if (tram && !p.party && w.waiting.length < w.want && tram.mode !== 'dwell' && z > 38 && Math.hypot(x - 22, z - 55) < 45 && p.id !== 'ped_hero') {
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
  // Walking up to the visitor: a step to the side in good time (up to 0.9 m/s), to whichever side is nearer; null: nothing in the way.
  function giveWay(sim, p, dt) {
    const [ax, az] = sim.visitorV ?? [0, 0], V = { x: p.v.velocity.x - ax, z: p.v.velocity.z - az }, v = Math.hypot(V.x, V.z), dx = sim.visitor[0] - p.v.position.x, dz = sim.visitor[2] - p.v.position.z;
    if (v < 0.3 || dx * dx + dz * dz > 9) return null;
    const ux = V.x / v, uz = V.z / v, on = dx * ux + dz * uz, off = dx * uz - dz * ux; // metres ahead and to the left, as the two of them move
    if (on < 0.1 || Math.abs(off) > 0.8) return null;
    p.way = Math.abs(off) > 0.25 || !p.way ? (off > 0 ? -1 : 1) : p.way;
    const s = 0.9 * dt * p.way; return [uz * s, -ux * s];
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

  // ---------- people out together ----------
  const parties = [];
  function pair() { // called once, when everybody has a place: companions join their first
    const free_ = api.peds.slice(1, -3), n = PARTIES.reduce((s, [k, , ...rest]) => s + k * rest.length, 0), extra = free_.splice(-n);
    let g = 0;
    for (const [k, first, ...rest] of PARTIES) for (let i = 0; i < k; i++) {
      const l = free_[(g++ * 5 + 2) % free_.length], id = `party${g}`; if (!l || l.party) continue;
      Object.assign(l, { party: id, wear: first[i % first.length], umbrella: 1, hand: 1, canopy: 1.27, dir: l.yaw ?? 0, trail: [] });
      l.speed = l.pace = rest.some(([w]) => /child|pupil/.test(w[i % w.length])) ? 0.95 : 1.02 + 0.14 * rng();
      const mates = rest.map(([wear, left, ahead, own]) => {
        const p = extra.pop(); leave(p);
        Object.assign(p, { party: id, lead: l, wear: wear[i % wear.length], umbrella: own, hand: own ? -1 : 1, left, ahead, lag: 1, clear: false, mode: 'walk', path: l.path, tick: g % 6 });
        p.v.position.copy(l.v.position); p.y = l.y; return p;
      });
      parties.push({ lead: l, mates });
    }
    for (const p of extra) p.umbrella = 1;
    for (const p of api.peds) if (!p.party && !p.hero) p.umbrella = rng() < 0.64 ? 1 : 0;
  }
  const near2 = (a, x, z) => (a[0] - x) ** 2 + (a[1] - z) ** 2;
  function beside(sim, p, dt) {
    const l = p.lead, o = l.v.position, pos = p.v.position, V = p.v.velocity, tr = l.trail;
    if (l.partyT !== sim.t) { // once a step: which way the group faces, and where it came along
      l.partyT = sim.t;
      const lv = l.v.velocity, to = l.actual > 0.3 ? Math.atan2(lv.x, lv.z) : l.mode === 'idle' && l.face ? Math.atan2(l.face[0] - o.x, l.face[1] - o.z) : l.dir;
      let d = (to - l.dir) % TAU; if (d > Math.PI) d -= TAU; else if (d < -Math.PI) d += TAU;
      l.dir += Math.max(-1.7 * dt, Math.min(1.7 * dt, d));
      if (!tr.length || near2(tr.at(-1), o.x, o.z) > 0.09) { tr.push([o.x, o.z]); if (tr.length > 40) tr.shift(); }
      l.far = 0;
    }
    const s = Math.sin(l.dir), c = Math.cos(l.dir), x = o.x + c * p.left + s * p.ahead, z = o.z - s * p.left + c * p.ahead;
    if (!(++p.tick % 6)) { // is there room beside? a clear way there from the first, and not into a wall
      p.clear = false;
      if (solids.sample(x, z) > 0.32 && Math.hypot(x - sim.visitor[0], z - sim.visitor[2]) > 0.95) {
        const a = query.findNearestPoly(vec(o.x, o.z));
        if (a.success && a.nearestRef) { const r = query.raycast(a.nearestRef, vec(o.x, o.z), vec(x, z)); p.clear = r.success && r.t >= 1; }
      }
    }
    p.lag = Math.max(0, Math.min(1, p.lag + (p.clear ? -1 : 1) * 0.9 * dt));
    // behind: on the first one's own trail, a step and a half back (the second companion further)
    const back = (0.95 + (p.left < 0 ? 0.9 : 0)) ** 2; let k = tr.length - 1; while (k > 0 && near2(tr[k], o.x, o.z) < back) k--;
    let tx = x + (tr[k][0] - x) * p.lag, tz = z + (tr[k][1] - z) * p.lag, dx = tx - pos.x, dz = tz - pos.z, d = Math.hypot(dx, dz);
    if (d > 2) { // left behind: along the trail, not through the corner
      let b = 0, m = Infinity; for (let i = 0; i <= k; i++) { const q = near2(tr[i], pos.x, pos.z); if (q < m) { m = q; b = i; } }
      const q = tr[Math.min(k, b + 3)]; dx = q[0] - pos.x; dz = q[1] - pos.z; d = Math.hypot(dx, dz) || 1; dx *= 1.2 / d; dz *= 1.2 / d;
    }
    l.far = Math.max(l.far, Math.hypot(o.x - pos.x, o.z - pos.z)); l.speed = l.pace * (l.far > 2.6 ? 0.55 : 1);
    const still = l.actual < 0.1, lv = l.v.velocity; let vx = 2.2 * dx + (still ? 0 : lv.x), vz = 2.2 * dz + (still ? 0 : lv.z); const v = Math.hypot(vx, vz), most = 1.75;
    if (still && d < 0.14) vx = vz = 0; else if (v > most) { vx *= most / v; vz *= most / v; }
    const u = Math.min(1, 7 * dt); V.x += (vx - V.x) * u; V.z += (vz - V.z) * u; V.y = 0;
    if (still && d < 0.14 && Math.hypot(V.x, V.z) < 0.08) V.set(0, 0, 0);
    const ox = pos.x - sim.visitor[0], oz = pos.z - sim.visitor[2], od = Math.hypot(ox, oz) || 1; // never into the visitor: slide round
    if (od < 0.85) { const into = Math.min(0, (V.x * ox + V.z * oz) / od), out = Math.max(0, 0.6 - od) * 3; V.x += (out - into) * ox / od; V.z += (out - into) * oz / od; }
    pos.x += V.x * dt; pos.z += V.z * dt;
    p.mode = l.mode === 'idle' && V.x === 0 && V.z === 0 ? 'idle' : 'walk'; p.waitCw = l.waitCw;
    if (Math.hypot(V.x, V.z) > 0.3) api.turn(p, V.x, V.z, dt);
    else if (l.mode === 'idle' && l.face && p.left > 0) api.turn(p, l.face[0] - pos.x, l.face[1] - pos.z, dt, 2.5);
    else if (still) api.turn(p, o.x + 0.7 * s - pos.x, o.z + 0.7 * c - pos.z, dt, 2);
  }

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
    const v = sim.visitor, [wx, wz] = sim.visitorV ?? [0, 0]; // of a walking visitor, a hand to the left: people met head on give way to one side
    round[0].pos = [v[0] + 0.07 * wz, 0, v[2] - 0.07 * wx]; let n = 1;
    for (const m of movers) { const q = moverAt(m, sim.t); round[n++].pos = [q.x, 0, q.z]; if (m.cart) round[n++].pos = [q.x + q.dx * 1.25, 0, q.z + q.dz * 1.25]; }
    return round.slice(0, n);
  };

  return {
    count: COUNT, parties, beside, _peds: () => api.peds, spots, taken, passengers, movers, moverAt, areaOf, next, arrive, start, path, bodies, giveWay, stuck, step, stepOff, solids,
    bind(a, traffic) { api = a; tram = traffic; dwell = tram?.dwell; },
    ready() { pair(); for (const p of api.peds.slice(-3)) { leave(p); off(p); passengers.riding.push(p); } }, // already on the first tram
  };
}
