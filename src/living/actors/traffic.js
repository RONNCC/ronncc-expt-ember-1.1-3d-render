// Traffic: cars on district.lanes + a double-decker tram on district.tramTrack.
// Cars use the Intelligent Driver Model (Treiber 2000): the standard collision-free
// car-following law, so queues, stop lines and pedestrian holds all reduce to "a leader".
// Every vehicle owns a rapier kinematicPositionBased body so other systems (and cross-lane
// conflict checks here) can run collision queries. Sim uses only sqrt (no trig) so node and
// browser tapes hash the same.
import RAPIER from '@dimforge/rapier3d-compat';
import { carGreen } from './signals.js';
import { WALKING, SHADED } from '../district/walking.js';
import { createWetGlass, FILM_PANE, glassClock } from './rain-glass.js';
import { paintUnder } from '../walk-merge.js';
import { JACKET, LOCKS } from './window-rider.data.js';

export const CAR_COUNT = 12;
export const TRAM_ID = 'tram0';
// Body dims (m) and colours per variant; a2 indexes this table.
export const VARIANTS = [
  { name: 'taxiRed', len: 4.5, wid: 1.75, h: 1.5, body: 0xc4262b, roof: 0xeeeeea, aMax: 1.6, w: 0.4 },
  { name: 'minibus', len: 6.2, wid: 2.05, h: 2.6, body: 0xece4c8, roof: 0xb8262a, aMax: 1.0, w: 0.15 },
  { name: 'sedanGrey', len: 4.7, wid: 1.8, h: 1.45, body: 0x3a3f45, roof: 0x3a3f45, aMax: 1.8, w: 0.15 },
  { name: 'sedanSilver', len: 4.6, wid: 1.78, h: 1.45, body: 0xb4b8bc, roof: 0xb4b8bc, aMax: 1.8, w: 0.15 },
  { name: 'sedanNavy', len: 4.8, wid: 1.82, h: 1.47, body: 0x1d2944, roof: 0x1d2944, aMax: 1.7, w: 0.15 },
];
const WHEEL_R = 0.32;
const IDM = { T: 1.2, s0: 2.0, b: 2.0 };
const B_COMMIT = 5; // m/s^2: if stopping at the line would need more, a car runs the amber
const LOOK = 80; // m ahead scanned for stop lines
const TRAM = { len: 11, wid: 3.0, h: 4.4, v0: 9, aMax: 1.0, bComf: 1.2, dwell: 8, doorT: 1.5, wheelR: 0.3 };

// Arc-length polyline. Beyond either end it extrapolates along the end segment, so cars
// queued for respawn sit off-district before the lane start.
export class Path {
  constructor(points, closed = false) {
    this.p = closed ? [...points, points[0]] : points.slice();
    this.closed = closed;
    this.cum = [0];
    for (let i = 1; i < this.p.length; i++) {
      const a = this.p[i - 1], b = this.p[i];
      this.cum.push(this.cum[i - 1] + Math.hypot(b[0] - a[0], b[2] - a[2]));
    }
    this.len = this.cum[this.cum.length - 1];
  }
  at(s) {
    const { p, cum } = this;
    if (this.closed) s = ((s % this.len) + this.len) % this.len;
    let i = 1;
    if (s >= this.len) i = p.length - 1;
    else if (s > 0) { let lo = 1, hi = p.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] < s) lo = m + 1; else hi = m; } i = lo; }
    const a = p[i - 1], b = p[i], u = (s - cum[i - 1]) / (cum[i] - cum[i - 1]);
    return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
  }
  // pose at s: position + yaw quaternion (model forward = +x), axle span 2*h
  pose(s, h = 1.3) {
    const f = this.at(s + h), r = this.at(s - h), pos = this.at(s);
    let dx = f[0] - r[0], dz = f[2] - r[2];
    const n = Math.hypot(dx, dz) || 1; dx /= n; dz /= n;
    // yaw with cos=dx, sin=-dz; half-angle via sqrt avoids trig
    const qy = (dz > 0 ? -1 : 1) * Math.sqrt(Math.max(0, (1 - dx) / 2)), qw = Math.sqrt(Math.max(0, (1 + dx) / 2));
    return { pos, quat: [0, qy, 0, qw], dir: [dx, dz] };
  }
}

export function pointInPoly(x, z, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j], xi = a[0], zi = a[1], xj = b[0], zj = b[1];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
function distToPoly(x, z, poly) {
  let d = Infinity, dx = Infinity, dz = 0;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[j], b = poly[i], ax = a[0], az = a[1], bx = b[0], bz = b[1];
    const ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez || 1;
    const u = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / l2));
    const qx = x - ax - ex * u, qz = z - az - ez * u, q = qx * qx + qz * qz; if (q < d) { d = q; dx = qx; dz = qz; }
  }
  return Math.hypot(dx, dz);
}
// Ped counts as "on" a crosswalk inside it or within 0.4 m of its edge (stepping in).
export const onCrosswalk = (x, z, poly) => pointInPoly(x, z, poly) || distToPoly(x, z, poly) < 0.4;

// [sEntry, sExit] of a lane centreline inside a polygon, by 0.1 m sampling (lanes are short).
export function laneSpanIn(path, poly) {
  let s0 = null, s1 = null;
  for (let s = 0; s <= path.len; s += 0.1) {
    const q = path.at(s);
    if (pointInPoly(q[0], q[2], poly)) { if (s0 === null) s0 = s; s1 = s; } else if (s0 !== null) break;
  }
  return s0 === null ? null : [s0, s1];
}

// All crossings of two polylines (x/z): [sP, sQ, sin of crossing angle].
export function pathCrossings(P, Q) {
  const out = [];
  for (let i = 1; i < P.p.length; i++) for (let j = 1; j < Q.p.length; j++) {
    const a = P.p[i - 1], b = P.p[i], c = Q.p[j - 1], d = Q.p[j];
    const rx = b[0] - a[0], rz = b[2] - a[2], sx = d[0] - c[0], sz = d[2] - c[2];
    const den = rx * sz - rz * sx;
    if (Math.abs(den) < 1e-9) continue; // parallel / collinear: no point conflict
    const qx = c[0] - a[0], qz = c[2] - a[2];
    const u = (qx * sz - qz * sx) / den, v = (qx * rz - qz * rx) / den;
    if (u < 0 || u > 1 || v < 0 || v > 1) continue;
    const lr = Math.hypot(rx, rz), ls = Math.hypot(sx, sz);
    out.push([P.cum[i - 1] + u * lr, Q.cum[j - 1] + v * ls, den / (lr * ls)]);
  }
  return out;
}

const tiltOf = (q) => 2 * (q[0] * q[1] + q[2] * q[3]); // how much a car's nose is up (rad), from yaw then pitch
function idmAccel(v, v0, aMax, gap, dv, s0 = IDM.s0) {
  const free = 1 - (v / v0) ** 4;
  if (gap === Infinity) return aMax * free;
  const sStar = s0 + Math.max(0, v * IDM.T + (v * dv) / (2 * Math.sqrt(aMax * IDM.b)));
  return aMax * (free - (sStar / Math.max(gap, 0.05)) ** 2);
}

// Variant mix by weight (so 12 cars always include taxis and a minibus), seeded shuffle.
function variantBag(n, r) {
  const bag = [];
  VARIANTS.forEach((V, i) => { for (let k = 0; k < Math.round(V.w * n); k++) bag.push(i); });
  while (bag.length < n) bag.push(0);
  bag.length = n;
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; }
  return bag;
}

export function createSystem({ carCount = CAR_COUNT } = {}) {
  let lanes = [], vehLanes = [], cars = [], tram = null, crosswalks = [], zones = [], rng = null, world = null;
  const byId = new Map();
  const peds = (sim) => (sim.byKind ? sim.byKind('ped')
    : sim.systems.filter((s) => s.kinds.includes('ped')).flatMap((s) => s.snapshot(sim)));

  function mkBody(sim, id, kind, half) {
    if (!world) return null;
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
    const col = world.createCollider(RAPIER.ColliderDesc.cuboid(half[0], half[1], half[2]), body);
    body.userData = { id, kind }; // queries: collider.parent().userData
    return { body, col, half };
  }
  function syncBody(phys, pose, h, teleport) {
    if (!phys) return;
    const t = { x: pose.pos[0], y: pose.pos[1] + h / 2, z: pose.pos[2] };
    const q = { x: pose.quat[0], y: pose.quat[1], z: pose.quat[2], w: pose.quat[3] };
    if (teleport) { phys.body.setTranslation(t, true); phys.body.setRotation(q, true); }
    else { phys.body.setNextKinematicTranslation(t); phys.body.setNextKinematicRotation(q); }
  }

  function respawn(car) {
    const ln = vehLanes[Math.floor(rng() * vehLanes.length)];
    let back = -car.len / 2 - 2, vIn = car.v0 * 0.7;
    for (const o of cars) {
      if (o === car || o.lane !== ln) continue;
      const lim = o.s - o.len / 2 - IDM.s0 - 3 - car.len / 2;
      if (lim < back) { back = lim; vIn = Math.min(vIn, o.v); }
    }
    for (const z of zones) if (z.owner === car.id) z.owner = null;
    car.lane = ln; car.s = back; car.v = vIn; car.waitT = 0; car.stopFor.clear();
    car.v0 = lanes[ln].speedLimit * car.vFrac;
    car.pose = lanes[ln].path.pose(car.s);
    syncBody(car.phys, car.pose, car.h, true);
  }

  // Conflict zones where lanes (and the tram track) cross. A zone has one owner: a car claims
  // it before its braking point only if nothing is in it or about to arrive; everyone else
  // holds at the zone entry. Claims are processed in car order, so the result is deterministic.
  const holder = (key) => (key === 'tram' ? tram : lanes[key]);
  const onLeg = (key) => (key === 'tram' ? (tram ? [tram] : []) : cars.filter((c) => c.lane === key));
  const halfLen = (o) => (o === tram ? TRAM.len / 2 : o.len / 2);
  function buildZones() {
    const ps = lanes.map((l, i) => ({ path: l.path, key: i, w: l.width || 3 }));
    if (tram) ps.push({ path: tram.path, key: 'tram', w: TRAM.wid + 0.5 });
    for (const p of ps) holder(p.key).zones = [];
    for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
      for (const [sa, sb, sin] of pathCrossings(ps[i].path, ps[j].path)) {
        const z = { id: zones.length, owner: null, pos: ps[i].path.at(sa) }, k = Math.max(Math.abs(sin), 0.3);
        const A = { zone: z, s: sa, hw: (ps[j].w / 2 + 1.2) / k, key: ps[i].key };
        const B = { zone: z, s: sb, hw: (ps[i].w / 2 + 1.2) / k, key: ps[j].key };
        A.other = B; B.other = A;
        holder(A.key).zones.push(A); holder(B.key).zones.push(B); zones.push(z);
      }
    }
    for (const p of ps) holder(p.key).zones.sort((a, b) => a.s - b.s);
  }
  // signed distance from o's front to the leg entry (wrapped on a closed track), and in-zone test
  function legRel(leg, o) {
    const path = leg.key === 'tram' ? tram.path : lanes[leg.key].path, h = halfLen(o);
    let d = leg.s - leg.hw - (o.s + h);
    if (path.closed) d = ((d + path.len / 2) % path.len + path.len) % path.len - path.len / 2;
    return { d, inZone: d <= 0 && d + 2 * leg.hw + 2 * h >= 0 };
  }
  // Is anything on the crossing leg in the zone, due within tMe + 1.5 s, or queued at its
  // entry longer than me (longest waiter goes first, ties by index: no starvation, no deadlock)?
  function arriving(leg, tMe, me) {
    for (const o of onLeg(leg.other.key)) {
      const { d, inZone } = legRel(leg.other, o);
      if (inZone || (d > 0 && o.v > 0.5 && d / o.v < tMe + 1.5)) return true;
      if (o !== tram && d >= 0 && d < 3 && o.waitT > 2 && (o.waitT > me.waitT || (o.waitT === me.waitT && o.idx < me.idx))) return true;
    }
    return false;
  }
  // rapier query: any car/tram body from another lane touching the zone centre
  function bodyIn(z, car) {
    if (!world) return false;
    let hit = false;
    world.intersectionsWithShape({ x: z.pos[0], y: 1, z: z.pos[2] }, { x: 0, y: 0, z: 0, w: 1 }, new RAPIER.Ball(1.2), (col) => {
      const u = col.parent() && col.parent().userData;
      if (u && (u.kind === 'tram' || (u.kind === 'car' && u.id !== car.id && byId.get(u.id).lane !== car.lane))) hit = true;
      return !hit;
    });
    return hit;
  }

  return {
    name: 'traffic',
    kinds: ['car', 'tram'],
    init(sim, district) {
      district = district || {};
      world = sim.physics || null;
      rng = sim.rng('traffic');
      lanes = (district.lanes || []).map((l) => ({ ...l, path: new Path(l.points) }));
      const laneIdx = new Map(lanes.map((l, i) => [l.id, i]));
      const spawnIds = (district.spawns && district.spawns.vehicles) || lanes.map((l) => l.id);
      vehLanes = spawnIds.map((id) => laneIdx.get(id)).filter((i) => i !== undefined);
      crosswalks = (district.crosswalks || []).map((c) => ({ ...c, occupied: false }));
      for (const l of lanes) {
        l.crossings = [];
        for (const c of crosswalks) {
          if (c.crossesLanes && !c.crossesLanes.includes(l.id)) continue;
          const span = laneSpanIn(l.path, c.polygon);
          if (span) l.crossings.push({ cw: c, sEntry: span[0], sExit: span[1] });
          if (span && sim.live) { // a live lane may come back over the same crossing
            let s0 = null, s1 = 0;
            for (let s = span[1] + 0.2; s <= l.path.len; s += 0.1) { const q = l.path.at(s); if (pointInPoly(q[0], q[2], c.polygon)) { s0 ??= s; s1 = s; } }
            if (s0 !== null) l.crossings.push({ cw: c, sEntry: s0, sExit: s1 });
          }
        }
        l.crossings.sort((a, b) => a.sEntry - b.sEntry);
      }
      // cars: round-robin over spawn lanes, spread along each lane with seeded jitter
      cars = [];
      const bag = variantBag(carCount, rng);
      for (let i = 0; i < carCount && vehLanes.length; i++) {
        const variant = bag[i], V = VARIANTS[variant];
        // car7 waits in the corner of the crossing film, where a red roof would compete with the red umbrella: it is painted grey (size and drive unchanged)
        cars.push({ id: `car${i}`, idx: i, variant: i === 7 ? 2 : variant, len: V.len, wid: V.wid, h: V.h, aMax: V.aMax, vFrac: 0.85 + rng() * 0.15,
          lane: vehLanes[i % vehLanes.length], s: 0, v: 0, a: 0, dist: rng() * 6, waitT: 0, stopFor: new Set(), phys: null });
      }
      for (const li of new Set(cars.map((c) => c.lane))) {
        const on = cars.filter((c) => c.lane === li), L = lanes[li].path.len, slot = L / on.length;
        on.forEach((c, k) => { c.s = L - slot * (k + 0.5) + (rng() - 0.5) * Math.max(0, slot - c.len - 2 * IDM.s0 - 4) * 0.8; });
      }
      // tram: loop if the track closes on itself (or closing it is a short hop), else wrap
      const tt = district.tramTrack;
      if (tt && tt.points && tt.points.length > 1) {
        const pts = tt.points, open = new Path(pts);
        const gap = Math.hypot(pts[0][0] - pts.at(-1)[0], pts[0][2] - pts.at(-1)[2]);
        const path = tt.loop && gap > 0.01 && gap < 0.5 * open.len ? new Path(pts, true) : open;
        const anchor = (district.anchors && (district.anchors.tramStop || district.anchors['tram.stop'])) || [18.4, 0, 60.6];
        let sStop = 0, best = Infinity;
        for (let s = 0; s <= path.len; s += 0.25) { const q = path.at(s), d = Math.hypot(q[0] - anchor[0], q[2] - anchor[2]); if (d < best) { best = d; sStop = s; } }
        tram = { id: TRAM_ID, path, sStop, s: ((sStop - 70 - rng() * 20) % path.len + path.len) % path.len, v: TRAM.v0 * 0.8, a: 0,
          dist: 0, mode: 'run', dwell: tt.dwell ?? TRAM.dwell, dwellT: 0, served: false, doors: 0, laps: 0, phys: mkBody(sim, TRAM_ID, 'tram', [TRAM.len / 2, TRAM.h / 2, TRAM.wid / 2]) };
        tram.pose = path.pose(tram.s, 3.6);
        syncBody(tram.phys, tram.pose, TRAM.h, true);
      }
      buildZones();
      // no car starts inside a crossing box; push back (and keep same-lane gaps) until clear
      for (const li of new Set(cars.map((c) => c.lane))) {
        const on = cars.filter((c) => c.lane === li).sort((p, q) => q.s - p.s);
        on.forEach((c, k) => {
          for (let it = 0; it < 8; it++) {
            const prev = on[k - 1];
            if (prev) c.s = Math.min(c.s, prev.s - prev.len / 2 - IDM.s0 - 1 - c.len / 2);
            const hit = lanes[li].zones.find((lg) => c.s + c.len / 2 >= lg.s - lg.hw - 1 && c.s - c.len / 2 <= lg.s + lg.hw);
            if (!hit) break;
            c.s = hit.s - hit.hw - 1.5 - c.len / 2;
          }
        });
      }
      for (const c of cars) {
        c.v0 = lanes[c.lane].speedLimit * c.vFrac; c.v = c.v0 * 0.6;
        c.pose = lanes[c.lane].path.pose(c.s);
        c.phys = mkBody(sim, c.id, 'car', [c.len / 2, c.h / 2, c.wid / 2]);
        syncBody(c.phys, c.pose, c.h, true);
        byId.set(c.id, c);
      }
    },

    step(sim, dt) {
      // crosswalk occupancy from last-step ped snapshot
      const ps = peds(sim);
      for (const c of crosswalks) c.occupied = ps.some((p) => onCrosswalk(p.pos[0], p.pos[2], c.polygon));

      const road = sim.live?.road; // the live walk: people may be anywhere (sim/live-roads.js)
      if (road) { road.look(sim); for (const c of crosswalks) c.occupied = road.on(c.polygon, pointInPoly); } // on the stripes, not waiting at the kerb
      // live: a foot that eases off as the car comes to its place, instead of standing on the brake for the last metre
      const soft = road ? (a, v, d) => Math.max(a, -(0.62 * v * v / Math.max(d, 0.06) + 0.5)) : (a) => a;
      for (const c of cars) {
        const lane = lanes[c.lane], front = c.s + c.len / 2;
        let a = idmAccel(c.v, c.v0, c.aMax, Infinity, 0);
        const gap = road ? road.gap(lane.path, c.s, c.len / 2, c.wid / 2, c.v) : Infinity;
        if (road) {
          const cap = road.cap(lane, c.s, c.v);
          if (c.v > cap * 0.9) a = Math.min(a, (cap - c.v) * 2);
          if (gap <= 0.35) a = -9; // as short as the tyres can
          else if (gap < Infinity) a = Math.min(a, soft(idmAccel(c.v, c.v0, c.aMax, gap - 0.3, c.v, 0.9), c.v, gap - 0.6));
        }
        let lead = null;
        for (const o of cars) if (o.lane === c.lane && o.s > c.s && (!lead || o.s < lead.s)) lead = o;
        if (lead) a = Math.min(a, soft(idmAccel(c.v, c.v0, c.aMax, lead.s - lead.len / 2 - front, c.v - lead.v), c.v, lead.s - lead.len / 2 - front - 1 + (lead.v * lead.v) / 7));
        c.hold = Infinity; // hard limit for the front bumper this step
        for (const x of lane.crossings) {
          if (x.sEntry < front - 0.1 || x.sEntry - front > LOOK) { if (front > x.sExit) c.stopFor.delete(x.cw.id); continue; }
          const stopS = x.sEntry - 1.0, dist = stopS - front;
          const red = !carGreen(sim.signals && sim.signals[x.cw.signalId]);
          if (!red) c.stopFor.delete(x.cw.id);
          else if (c.stopFor.has(x.cw.id) || dist >= (c.v * c.v) / (2 * B_COMMIT)) c.stopFor.add(x.cw.id);
          // live: wait before the stripes when the queue beyond leaves no room
          const full = road && lead && lead.s - lead.len / 2 + (lead.v * lead.v) / 5 < x.sExit + c.len + 1.2 && dist >= (c.v * c.v) / (2 * B_COMMIT);
          if (full || x.cw.occupied || c.stopFor.has(x.cw.id)) a = Math.min(a, soft(idmAccel(c.v, c.v0, c.aMax, dist, c.v, 1.0), c.v, dist + (dist < 1 ? 0.6 : 0)));
          if (x.cw.occupied) c.hold = Math.min(c.hold, Math.max(front, x.sEntry - 0.3));
        }
        for (let zi = 0; zi < lane.zones.length; zi++) {
          const lg = lane.zones[zi], z = lg.zone, entry = lg.s - lg.hw, exit = lg.s + lg.hw;
          if (c.s - c.len / 2 > exit) { if (z.owner === c.id) z.owner = null; continue; }
          const dist = entry - front;
          if (z.owner === c.id || dist > LOOK) continue;
          if (dist < 0) { if (z.owner === null) z.owner = c.id; continue; } // already inside: clear it
          // claim this zone together with any following ones the car cannot stop between
          const chain = [lg];
          for (let k = zi + 1; k < lane.zones.length; k++) {
            const nx = lane.zones[k], pv = chain[chain.length - 1];
            if (nx.s - nx.hw < pv.s + pv.hw + c.len + 1) chain.push(nx); else break;
          }
          const exitAll = chain[chain.length - 1].s + chain[chain.length - 1].hw;
          if (z.owner === null && dist <= (c.v * c.v) / (2 * IDM.b) + 4) {
            const D = exitAll - front + c.len, tMe = Math.min(D / Math.max(c.v, 0.1), Math.sqrt((2 * D) / c.aMax));
            const boxFree = !lead || lead.v > 2 || lead.s - lead.len / 2 > exitAll + c.len + 1; // don't block the box
            const free = chain.every((g) => (g.zone.owner === null || g.zone.owner === c.id) && !arriving(g, tMe, c) && !bodyIn(g.zone, c));
            if (boxFree && free) { for (const g of chain) g.zone.owner = c.id; continue; }
          }
          a = Math.min(a, soft(idmAccel(c.v, c.v0, c.aMax, dist - 0.5, c.v, 0.5), c.v, dist - 0.3));
          c.hold = Math.min(c.hold, Math.max(front, entry - 0.2));
          break; // zones past a hold don't matter this step
        }
        if (gap < Infinity && c.v < 1.2) c.hold = Math.min(c.hold, front + Math.max(0, gap - 0.2)); // no creeping up to someone's knees
        a = Math.max(-9, a);
        if (road && a > -4.5) { const was = c.v < 0.02 && a <= 0 ? 0 : c.a; a = Math.max(was - 16 * dt, Math.min(was + 6 * dt, a)); if (a > 0 && c.v < 0.05 && c.hold - front < 0.05) a = 0; } // pedals are pressed, not switched
        c.a = a;
      }
      // integrate front-to-back per lane so hard gaps use the leader's new position
      const order = cars.slice().sort((p, q) => (p.lane - q.lane) || (q.s - p.s));
      for (const c of order) {
        const vNew = Math.max(0, c.v + c.a * dt);
        let sNew = c.s + Math.max(0, (c.v + vNew) / 2 * dt), v = vNew;
        let lead = null;
        for (const o of cars) if (o !== c && o.lane === c.lane && o.s > c.s && (!lead || o.s < lead.s)) lead = o;
        let lim = c.hold - c.len / 2;
        if (lead) lim = Math.min(lim, lead.s - lead.len / 2 - 0.5 - c.len / 2);
        if (sNew > lim) { sNew = Math.max(c.s, lim); v = Math.min(v, (sNew - c.s) / dt); }
        if (road) { // the body dips on its springs, 1.4 swings a second; the front wheels turn into the bend ahead
          const push = v > 0.03 || c.v > 0.03 ? (v - c.v) / dt : 0; c.pitch ??= 0; c.vp ??= 0; c.vp += (-77 * (c.pitch - 0.0062 * Math.max(-6, Math.min(3, push))) - 6.2 * c.vp) * dt; c.pitch += c.vp * dt;
          const p = lanes[c.lane].path, a = p.pose(c.s + 0.4).dir, b = p.pose(c.s + 2.4).dir, w = Math.atan2(b[0] * a[1] - b[1] * a[0], a[0] * b[0] + a[1] * b[1]) * 1.3; c.steer = (c.steer ?? 0) + (Math.max(-0.6, Math.min(0.6, w)) - (c.steer ?? 0)) * Math.min(1, 5 * dt);
        }
        c.dist += sNew - c.s; c.s = sNew; c.v = v;
        c.waitT = v < 0.5 ? c.waitT + dt : 0;
        if (c.s - c.len / 2 > lanes[c.lane].path.len + 2) respawn(c);
        else { c.pose = lanes[c.lane].path.pose(c.s); syncBody(c.phys, c.pose, c.h, false); }
      }

      if (tram) {
        const t = tram;
        if (t.mode === 'dwell') {
          t.dwellT += dt; t.v = 0; t.a = 0;
          const u = t.dwellT, D = t.dwell, T = TRAM.doorT;
          t.doors = u < T ? u / T : u > D - T ? Math.max(0, (D - u) / T) : 1;
          if (u >= D) { t.mode = 'run'; t.served = true; t.doors = 0; }
        } else {
          let gap = t.sStop - t.s;
          if (t.path.closed) gap = ((gap % t.path.len) + t.path.len) % t.path.len;
          let a = TRAM.aMax * (1 - (t.v / TRAM.v0) ** 4);
          if (!t.served && gap >= 0) {
            const need = (t.v * t.v) / (2 * Math.max(gap, 1e-3));
            if (need >= TRAM.bComf || gap < 0.05) a = -need;
          }
          // trams have priority (cars only claim when it is far), but never run into a claimed box
          for (const lg of t.zones) {
            if (lg.zone.owner === null) continue;
            const d = legRel(lg, t).d - 1;
            if (d > -1 && d < 60) { const need = (t.v * t.v) / (2 * Math.max(d, 1e-3)); if (need >= TRAM.bComf * 0.5 || d < 0.5) a = Math.min(a, -need); }
          }
          if (sim.live) {
            const road = sim.live.road, brake = (d, least) => { const need = (t.v * t.v) / (2 * Math.max(d, 1e-3)); if (need >= least || d < 0.3) a = Math.min(a, -Math.min(4.5, need * 1.05 + 0.1)); };
            const d = road.gap(t.path, t.s, TRAM.len / 2, TRAM.wid / 2, t.v);
            if (d < Infinity) { brake(d - 0.9, 0.8); if (d < 4 && t.v < 1) a = Math.min(a, -1); } // does not set off towards someone
            t.crossings ??= crosswalks.map((c) => ({ c, span: laneSpanIn(t.path, c.polygon) })).filter((x) => x.span);
            for (const { c, span } of t.crossings) {
              const to = span[0] - 1 - t.s - TRAM.len / 2, need = (t.v * t.v) / (2 * Math.max(to, 1e-3));
              const red = Object.values(sim.signals ?? {}).some((g) => g.id === c.signalId && !carGreen(g));
              if (to > -0.8 && (red || c.occupied) && (need < 2.2 || t.v < 0.3)) brake(to, 0.9);
            }
          }
          const vNew = Math.max(0, t.v + a * dt);
          let ds = Math.max(0, (t.v + vNew) / 2 * dt);
          if (!t.served && gap >= 0 && ds >= gap - 0.02 && vNew < 0.6) { ds = Math.max(0, gap); t.v = 0; t.mode = 'dwell'; t.dwellT = 0; }
          else t.v = vNew;
          t.a = a; t.s += ds; t.dist += ds;
          if (t.s >= t.path.len) { t.s -= t.path.len; t.laps++; t.served = false; }
          // open track: the arc past sStop is "served" until we wrap
          if (t.path.closed && t.served && ((t.s - t.sStop + t.path.len) % t.path.len) > t.path.len / 2) t.served = false;
        }
        t.pose = t.path.pose(t.s, 3.6);
        syncBody(t.phys, t.pose, TRAM.h, false);
      }
    },

    snapshot() {
      const tilted = (q, p) => (p ? [q[1] * Math.sin(p / 2), q[1] * Math.cos(p / 2), q[3] * Math.sin(p / 2), q[3] * Math.cos(p / 2)] : q);
      const out = cars.map((c) => ({ id: c.id, kind: 'car', pos: c.pose.pos, quat: tilted(c.pose.quat, c.pitch),
        a: [c.dist / WHEEL_R, c.a < -0.5 || c.v < 0.1 ? 1 : 0, c.variant, c.steer ?? 0] })); // pitch and steer: the live walk only
      if (tram) out.push({ id: TRAM_ID, kind: 'tram', pos: tram.pose.pos, quat: tram.pose.quat,
        a: [tram.dist / TRAM.wheelR, tram.a < -0.3 || tram.v < 0.05 ? 1 : 0, 0, tram.doors] });
      return out;
    },
    // test/debug hooks
    get cars() { return cars; },
    get tram() { return tram; },
    get crosswalks() { return crosswalks; },
    lanes: () => lanes,
  };
}

// ---------------------------------------------------------------- views
// Pure tape playback: pose from tape, wheels from a0, brake lights from a1, doors from a3.
export function createView(THREE, district, meta) {
  const group = new THREE.Group(); group.name = 'living.traffic';
  const std = (color, o) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.15, ...o });
  // Vehicle bodies modelled in Blender (tools/assets/vehicles/build.py). Node tests stay synchronous on the plain fallback body.
  // Paint and roof colours are set here per variant; every other material is shared by all cars, under its name in the file (veh.*).
  const CAR_GLB = {
    taxiRed: { url: './assets/veh-taxi.glb', paint: 0x9c0f14, roof: 0x9a9ea0 },
    minibus: { url: './assets/veh-minibus.glb', paint: 0xcfc5a2, roof: 0x8f1318 },
    sedanGrey: { url: './assets/veh-saloon.glb', paint: 0x2c3136, roof: 0x2c3136 },
    sedanSilver: { url: './assets/veh-estate.glb', paint: 0x767c80, roof: 0x767c80 },
    sedanNavy: { url: './assets/veh-saloon.glb', paint: 0x121d38, roof: 0x121d38 },
  };
  const LOD_NEAR = 20; // m x tan(fov / 2): beyond this a car is drawn with its plain far body
  const carModels = new Map();
  let modelsReady = null;
  const glass = std(0x1a2228, { roughness: 0.08, metalness: 0.6 });
  // minibus only: translucent so the lit cabin behind it shows (tram-style pane)
  const busGlass = new THREE.MeshStandardMaterial({ name: 'busGlass', color: 0x2a3a40, transparent: true, opacity: 0.45, roughness: 0.1, metalness: 0.3, depthWrite: false });
  const trim = std(0x14161a, { roughness: 0.85, metalness: 0.05 }); // cabin trim (POV hints)
  const tyre = std(0x161616, { roughness: 0.9, metalness: 0 });
  const hub = std(0x9aa0a6, { roughness: 0.3, metalness: 0.8 });
  const box = (parent, w, h, d, mat, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); parent.add(m); return m;
  };
  const _v = new THREE.Vector3(), _q = new THREE.Quaternion(); // car-local camera probe
  // Feathered alpha mask for the flat glass quads: alpha is 0 on every border and rises
  // smoothly toward the centre, so a quad edge never shows as a hard line when the same
  // vehicle is seen from another angle. RGBA grey because alphaMap samples .g.
  const maskTex = (size, fn) => {
    const data = new Uint8Array(size * size * 4);
    const ss = (e) => e * e * (3 - 2 * e);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const v = Math.round(ss(fn((x + 0.5) / size, (y + 0.5) / size)) * 255), i = (y * size + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = v; data[i + 3] = 255;
    }
    if (typeof document === 'undefined') { const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat); t.needsUpdate = true; return t; }
    const cv = document.createElement('canvas'); cv.width = cv.height = size;
    const ctx = cv.getContext('2d'), img = ctx.createImageData(size, size);
    img.data.set(data);
    ctx.putImageData(img, 0, 0);
    return new THREE.CanvasTexture(cv);
  };
  const radialMask = (size, feather = 0.5) => maskTex(size, (u, v) => Math.min(1, Math.min(u, 1 - u, v, 1 - v) / feather));
  // Headlight lamp: feathered round lens (bezel and glass read as a lamp, not a rectangle) with
  // a soft additive halo sprite on top, so a stopped car's lights bloom like the street lamps.
  const headMat = new THREE.MeshStandardMaterial(WALKING ? { color: 0xfff4d8, emissive: 0xffdc9c, emissiveIntensity: 1.7 } : { color: 0xfff4d8, emissive: 0xfff0c8, emissiveIntensity: 2.5 });
  const headLensMat = headMat.clone();
  headLensMat.alphaMap = maskTex(64, (u, v) => Math.max(0, 1 - Math.hypot(u - 0.5, v - 0.5) * 2) ** 0.8);
  headLensMat.transparent = true; headLensMat.depthWrite = false;
  const haloMat = new THREE.SpriteMaterial({ color: WALKING ? 0xffc987 : 0xffe6b8, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, opacity: WALKING ? 0.32 : 0.55, fog: true,
    map: maskTex(64, (u, v) => { const r2 = Math.min(1, ((u - 0.5) ** 2 + (v - 0.5) ** 2) * 4); return Math.exp(-3.5 * r2) * (1 - r2) ** 2; }) });
  // Pool on the wet road ahead of each lamp: a dipped beam grazing the asphalt. It lands about a metre ahead, is brightest
  // near 2 m, widens with distance and dies away; every edge of the quad is black. Dim, because the picture is exposed at
  // 4: a stronger pool clips to a hard white rectangle. Additive, unlit, no Light (as in district/streetlights.js).
  const POOL_LEN = 9, POOL_HW = 2.4;
  const poolMat = new THREE.MeshBasicMaterial({ color: WALKING ? 0xffc27a : 0xffdfae, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, opacity: WALKING ? 0.085 : 0.13, fog: true,
    ...(WALKING ? { polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8 } : {}), // over tar patches and paint as well
    map: maskTex(128, (u, v) => { // u: nose -> far end
      const d = u * POOL_LEN, w = 0.4 + 0.17 * d, side = (v - 0.5) * 2 * POOL_HW, rim = (1 - Math.abs(v - 0.5) * 2);
      return Math.min(1, d / 1.7) ** 1.3 / (1 + (d / 3.6) ** 2) * (1 - u) ** 0.7 * Math.exp(-0.5 * (side / w) ** 2) * Math.min(1, rim * 3);
    }) });
  const poolGeo = new THREE.PlaneGeometry(POOL_LEN, POOL_HW * 2);
  const lensGeo = new THREE.CircleGeometry(0.1, 20);
  const wheel = (parent, r, w, x, y, z, list) => {
    const pivot = new THREE.Group(); pivot.position.set(x, y, z); parent.add(pivot);
    const t = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 14), tyre); t.rotation.x = Math.PI / 2; pivot.add(t);
    const h = new THREE.Mesh(new THREE.BoxGeometry(r * 1.1, r * 0.25, w * 1.02), hub); pivot.add(h); // spoke bar shows the spin
    list.push(pivot);
  };
  // metalness 0.1: there is no env map, so metallic body/roof faces had no diffuse term and read as flat slabs
  const varMats = VARIANTS.map((V) => ({ body: std(V.body, { roughness: 0.35, metalness: 0.1 }), roof: std(V.roof, { roughness: 0.35, metalness: 0.1 }) }));

  // Shared vehicle materials by name. There is no environment map in the live view, so pure metals would be black: they are
  // kept half dielectric here, and the film gives them their real values (sandbox/living/look_vehicles.py).
  const vehMats = new Map();
  function vehMat(src, vname) {
    const own = src.name === 'veh.paint' || src.name === 'veh.roof';
    const key = own ? `${src.name}.${vname}` : src.name;
    if (vehMats.has(key)) return vehMats.get(key);
    const m = own ? new THREE.MeshPhysicalMaterial({ color: CAR_GLB[vname][src.name.slice(4)], roughness: 0.34, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.06 })
      : new THREE.MeshStandardMaterial({ color: src.color, roughness: src.roughness, metalness: Math.min(src.metalness, 0.45), emissive: src.emissive, emissiveIntensity: src.emissiveIntensity,
        transparent: src.transparent, opacity: src.opacity, depthWrite: !src.transparent, side: src.transparent ? THREE.DoubleSide : THREE.FrontSide });
    m.name = key;
    vehMats.set(key, m);
    return m;
  }
  // Walking view only (?free=1): everything without a finish of its own goes into two vertex-coloured meshes, one matt and one
  // metallic, so a near car costs about 20 draw calls instead of 50. The film export keeps the parts apart for its materials.
  const LEAN = typeof location !== 'undefined' && /[?&]free=1/.test(location.search || '');
  const KEEP = /^veh\.(paint|roof|glass|lens|bulb|brake|tail|sign|farglass|farlit|farlamp|hire|cabinlight)$/;
  function lean(parts) {
    const out = [], bins = new Map();
    for (const part of parts) {
      if (KEEP.test(part[1].name)) { out.push(part); continue; }
      const k = part[1].metalness > 0.5 ? 'veh.metal' : 'veh.matt';
      if (!bins.has(k)) bins.set(k, []);
      bins.get(k).push(part);
    }
    for (const [name, list] of bins) {
      const P = [], N = [], C = [], I = [];
      for (const [g, m] of list) {
        const o = P.length / 3, c = m.color;
        for (const v of g.attributes.position.array) P.push(v);
        for (const v of g.attributes.normal.array) N.push(v);
        for (let i = 0; i < g.attributes.position.count; i++) C.push(c.r, c.g, c.b);
        for (const v of g.index.array) I.push(v + o);
      }
      const g = new THREE.BufferGeometry(), put = (k, a) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, 3));
      put('position', P); put('normal', N); put('color', C); g.setIndex(I);
      if (!vehMats.has(name)) vehMats.set(name, new THREE.MeshStandardMaterial({ name, vertexColors: true, roughness: name === 'veh.metal' ? 0.25 : 0.55, metalness: name === 'veh.metal' ? 0.45 : 0 }));
      out.push([g, vehMats.get(name)]);
    }
    return out;
  }
  // One vehicle file -> { near, far, wheel, plates: [[geometry, source material]], axles, head }, in plain metres
  function readModel(scene) {
    const out = { plates: [], axles: null, head: null };
    for (const node of scene.children) {
      const parts = [];
      node.updateMatrixWorld(true);
      node.traverse((o) => {
        if (!o.isMesh) return;
        const g = new THREE.BufferGeometry(), pos = o.geometry.attributes.position, nor = o.geometry.attributes.normal, n = pos.count;
        const P = new Float32Array(n * 3), N = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) {
          _v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld).toArray(P, i * 3);
          _v.fromBufferAttribute(nor, i).normalize().toArray(N, i * 3);
        }
        g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
        g.setIndex(new THREE.BufferAttribute(o.geometry.index.array.slice(), 1));
        parts.push([g, o.material]);
      });
      if (node.name.startsWith('plate')) out.plates.push(parts); else out[node.name] = LEAN ? lean(parts) : parts;
      if (node.userData.axles) { out.axles = node.userData.axles; out.head = node.userData.head; }
    }
    return out;
  }
  // The road light has no shadows of its own, so each car carries its own: dark under the floor, soft at the edges.
  const shadowMat = new THREE.MeshBasicMaterial({ name: 'veh.shadow', color: 0x000000, transparent: true, opacity: 0.8, depthWrite: false,
    alphaMap: maskTex(64, (u, v) => Math.min(1, Math.min(u, 1 - u) / 0.12) * Math.min(1, Math.min(v, 1 - v) / 0.24)) });
  const shadowGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  // No two cabs alike: another shirt and head of hair at the wheel, the flag lit or down, and stickers on the doors.
  const SHIRTS = [0x8d9aa3, 0x3b4a63, 0xb8ab8c, 0x5a3630, 0x55614c], HAIRS = [0x0d0b0a, 0x3a3835, 0x17110c];
  const tinted = (src, key, color, o) => { if (!vehMats.has(key)) { const m = vehMat(src, '').clone(); m.name = key; m.color.setHex(color); Object.assign(m, o); vehMats.set(key, m); } return vehMats.get(key); };
  const ownMat = (src, vname, idx) => {
    if (src.name === 'veh.shirt') return tinted(src, `veh.shirt.${idx % 5}`, SHIRTS[idx % 5]);
    if (src.name === 'veh.hair') return tinted(src, `veh.hair.${idx % 3}`, HAIRS[idx % 3]);
    if (src.name === 'veh.hire' && idx % 3 === 1) return tinted(src, 'veh.trim.flag', 0x2a0a08, { emissiveIntensity: 0 });
    return vehMat(src, vname);
  };
  const stickerGeo = new THREE.BoxGeometry(1, 1, 1);
  function stickers(near, idx) {
    if (LEAN || typeof document === 'undefined') return;
    for (const side of [-1, 1]) for (const [on, x, y, w, h, z, color, name] of [
      [true, -0.44, 0.735, 0.1, 0.05, 0.8635, 0xd8d6c8, 'plate'], [true, -0.415, 0.735, 0.03, 0.03, 0.8655, 0x1d6a38, 'mark'],
      [idx % 2 === 0, -0.62, 0.66, 0.16, 0.065, 0.873, 0xd8b23a, 'ad'], [idx % 3 === 2, 0.58, 0.67, 0.09, 0.09, 0.8725, 0xcfd4d2, 'club']]) if (on) {
      const m = new THREE.Mesh(stickerGeo, tinted({ name: `sticker.${name}`, color: new THREE.Color(color), roughness: 0.4, metalness: 0, emissive: new THREE.Color(0), emissiveIntensity: 0 }, `veh.plastic.${name}`, color));
      m.name = `car.sticker.${name}`; m.position.set(x, y, side * z); m.scale.set(w, h, 0.004); m.rotation.x = side * 0.05; near.add(m);
    }
  }
  function modelCar(g, model, vname, idx, brakeMat, wheels) {
    const put = (parent, parts) => { for (const [geo, src] of parts) {
      const m = new THREE.Mesh(geo, src.name === 'veh.brake' ? brakeMat : ownMat(src, vname, idx));
      m.name = `car.${vname}.${src.name.slice(4)}`;
      if (src.transparent) m.renderOrder = 1;
      parent.add(m);
    } };
    const near = new THREE.Group(), far = new THREE.Group(); near.name = 'car.near'; far.name = 'car.far';
    put(near, model.near); put(near, model.plates[idx % model.plates.length]); put(far, model.far);
    const [xF, xR, track, r] = model.axles;
    for (const x of [xF, xR]) for (const side of [-1, 1]) { // wheel file: outward is -z (left); the right-hand ones are turned about
      const pivot = new THREE.Group(), w = new THREE.Group();
      pivot.position.set(x, r, side * track); w.rotation.y = side > 0 ? Math.PI : 0;
      put(w, model.wheel); pivot.add(w); near.add(pivot); wheels.push(pivot);
    }
    if (vname === 'taxiRed') stickers(near, idx);
    far.visible = false;
    if (SHADED) { // one mesh for all plain parts of a body, one for each wheel
      for (const p of wheels) paintUnder(THREE, p);
      for (const b of [near, far]) paintUnder(THREE, b, { moving: new Set([...wheels, ...b.children.filter((m) => m.material === brakeMat)]) });
    }
    const V = VARIANTS.find((x) => x.name === vname), sh = new THREE.Mesh(shadowGeo, shadowMat);
    sh.name = 'car.shadow'; sh.position.y = 0.024; sh.scale.set(V.len * 1.09, 1, V.wid * 1.22); // between the 2 cm road paint and the lamp pools
    g.add(near, far, sh);
    return { near, far };
  }

  function buildCar(variant, idx = 0) {
    const V = VARIANTS[variant], M = varMats[variant], L = V.len, W = V.wid, H = V.h;
    const g = new THREE.Group(), wheels = [], pools = [];
    const bus = V.name === 'minibus';
    const sill = 0.3, lowerH = bus ? H * 0.42 : H * 0.42;
    const cabL = bus ? L * 0.92 : L * 0.55, cabX = bus ? -L * 0.02 : -L * 0.06, cabH = H - sill - lowerH - 0.06;
    const wx = L / 2 - (bus ? 0.9 : 0.8);
    const glbModel = carModels.get(CAR_GLB[V.name].url);
    const brakeMat = new THREE.MeshStandardMaterial({ name: 'veh.brake', color: 0x3a0806, emissive: 0xff1a10, emissiveIntensity: 0.4, roughness: 0.16 });
    let lod = null;
    if (glbModel) {
      lod = modelCar(g, glbModel, V.name, idx, brakeMat, wheels);
    } else {
      box(g, L, lowerH, W, M.body, 0, sill + lowerH / 2, 0); // lower body
      // the minibus cabin is see-through: an opaque dark box hid any interior and read as a black hole.
      // Other cars keep the opaque glass (their cockpits are built around it).
      box(g, cabL, cabH, W * 0.9, bus ? busGlass : glass, cabX, sill + lowerH + cabH / 2, 0); // glass cabin
      for (const px of [-cabL / 2 + 0.06, cabL / 2 - 0.06]) box(g, 0.1, cabH, W * 0.92, M.roof, cabX + px, sill + lowerH + cabH / 2, 0); // pillars
      box(g, cabL + 0.04, 0.08, W * 0.92, M.roof, cabX, H - 0.04, 0); // roof
      for (const sd of [1, -1]) {
        box(g, cabL - 0.1, 0.05, 0.03, M.roof, cabX, sill + lowerH + 0.02, sd * W * 0.45); // waist rail
        box(g, 0.07, cabH - 0.1, 0.03, M.roof, cabX + cabL * 0.12, sill + lowerH + cabH / 2, sd * W * 0.45); // B-pillar
        box(g, cabL - 0.12, cabH * 0.42, 0.012, trim, cabX, sill + lowerH + cabH * 0.62, sd * (W * 0.45 + 0.017));
        box(g, cabL + 0.02, 0.012, 0.04, M.roof, cabX, H - 0.084, sd * (W * 0.46 - 0.01)).rotation.x = sd * 0.25; // roof-edge bevel (shallow: a deep tilt read as crossed sticks from the front)
      }
      box(g, 0.04, 0.05, W * 0.7, std(0x241a12, { emissive: 0xffb060, emissiveIntensity: 0.25 }), cabX - cabL / 2 + 0.09, sill + lowerH + 0.05, 0);
    }
    // Cockpit for the driver POV (m2_driver_view: eye [1.15, 1.44, -0.4] car-local, 60 deg
    // vertical FOV, ~1 deg down). Every piece hangs off one windscreen frame -- opening at
    // x = winX, y = cowlY..headY, half-width winHW -- so pillars, header, glass and dash
    // and wheel cannot drift apart. Depth, near to far: wheel and dash (x 1.4..1.7), frame
    // (~1.83), glass (1.86).
    // The eye is 0.4 m off-centre, so the frame edges are the car's true half width: any
    // narrower and the near pillar reaches into the frame over the traffic beside us.
    const cabStart = g.children.length; // driver-POV cockpit pieces, gathered into one group below
    const winX = 1.86, winHW = W / 2, cowlY = 1.02, headY = 1.76;
    // Rim strips: the night cabin has no lamp of its own, so thin edges catch the street.
    const rimWarm = new THREE.MeshBasicMaterial({ color: 0x7a5226 });
    const rimCool = new THREE.MeshBasicMaterial({ color: 0x24343a });
    // Chamfer faces along a post edge: a 45 deg strip, brightest mid-post, so the corner
    // reads as a bevelled edge under the street light instead of a raw box edge.
    const rimGrad = new THREE.MeshBasicMaterial({ color: 0x2c3e46, map: maskTex(16, (u) => 0.3 + 0.7 * Math.sin(Math.PI * u)) });
    const pillar = (z, x0, y0, x1, y1) => { // A-pillar: a solid post, raked back to the header
      const len = Math.hypot(x1 - x0, y1 - y0), rot = Math.atan2(y1 - y0, x1 - x0);
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
      box(g, len, 0.03, 0.036, trim, cx, cy, z).rotation.z = rot;
      // both long corners are chamfered: the narrow post plus two 45 deg strips reads as a
      // rounded section, and the strips catch the street where the flat faces stay black
      for (const s of [-1, 1]) {
        const e = box(g, len, 0.008, 0.008, rimGrad, cx - s * 0.015 * Math.sin(rot), cy + s * 0.015 * Math.cos(rot), z - Math.sign(z) * 0.018);
        e.rotation.z = rot;
      }
    };
    for (const sd of [-1, 1]) pillar(sd * winHW, winX + 0.02, cowlY, winX - 0.16, headY);
    // header band joining the pillar tops: its underside catches the street, fading up into black.
    // It runs on past the pillars to the full frame width: the eye is off-centre, so a band cut
    // at the car's half width leaves a wedge of street showing in the top corner of the POV.
    const headerShade = new THREE.MeshBasicMaterial({ color: 0x2a3a40, map: maskTex(16, (u, v) => Math.pow(1 - v, 2)) });
    box(g, 0.05, 0.03, 2 * winHW + 1.0, headerShade, winX - 0.16, headY, 0);
    // chamfered lower-front corner of the header: the edge the eye sees against the sky
    box(g, 0.009, 0.009, 2 * winHW + 1.0, rimGrad, winX - 0.16 - 0.021, headY - 0.0115, 0).rotation.z = Math.PI / 4;
    // Headliner over the band: one dark slab from the header up past the top of the frame, so
    // no sky, building or lamp shows above the header in the driver POV. Its shade gradient
    // and the chamfer at the join keep it from reading as a flat black band.
    const linerShade = new THREE.MeshBasicMaterial({ color: 0x2a3138, map: maskTex(16, (u, v) => 0.35 + 0.65 * (1 - v) * (1 - v)) });
    const liner = new THREE.Group(); g.add(liner);
    box(liner, 0.012, 0.14, 2 * winHW + 1.2, linerShade, winX - 0.179, headY + 0.085, 0);
    box(liner, 0.009, 0.009, 2 * winHW + 1.2, rimGrad, winX - 0.187, headY + 0.021, 0).rotation.z = Math.PI / 4;
    box(g, 0.06, 0.018, 2 * winHW, trim, winX, cowlY - 0.01, 0); // cowl lip the wiper pivots on
    // rear-view mirror hung BELOW the header, glass face toward the eye. The eye is 0.4 m
    // off-centre, so the z -0.127 offset (parallax) puts the head on the windscreen's
    // screen centre. Head and stalk sit under the band on screen, so the mirror reads as
    // mounted and never floats above the header against the sky.
    box(g, 0.02, 0.018, 0.07, trim, winX - 0.18, headY - 0.045, -0.127);
    box(g, 0.006, 0.014, 0.058, std(0x46565c, { roughness: 0.15, metalness: 0.5 }), winX - 0.192, headY - 0.045, -0.1335);
    box(g, 0.012, 0.012, 0.01, trim, winX - 0.184, headY - 0.024, -0.127); // vertical stalk into the header
    // Night interior: no light source inside, so every surface carries a little emissive or it
    // reads as one black box. The dash top is lightest (it faces the street lamps).
    const dashMat = new THREE.MeshStandardMaterial({ color: 0x2a2d33, roughness: 0.8, emissive: 0x0e1114 });
    const dashTop = new THREE.MeshStandardMaterial({ color: 0x434b52, roughness: 0.5, emissive: 0x1c2228 });
    box(g, 0.14, 0.22, W * 0.98, dashMat, 1.77, 1.06, 0); // dash body x 1.70..1.84, y 0.95..1.17
    const dt = box(g, 0.22, 0.022, W * 0.98, dashTop, 1.80, 1.10, 0);
    dt.rotation.z = -0.50; // 1.15 at the eye end -> 1.04 at the cowl
    box(g, 0.012, 0.012, W * 0.98, trim, 1.855, 1.00, 0); // dash/cowl seam
    const dr = box(g, 0.008, 0.004, W * 0.98, rimWarm, 1.703, 1.152, 0); // warm rim on the dash-top lip facing the eye
    dr.rotation.z = -0.50;
    // Steering wheel, nearest the eye: rim centre 0.25 m below eye level and 0.4 m ahead (32 deg
    // down), so the rim's top arc sits ~13 deg down and the hub runs off the bottom edge, as in
    // a real car. Thick rim, hub pad, spoke bar, column.
    const swMat = new THREE.MeshStandardMaterial({ color: 0x566069, roughness: 0.5, metalness: 0.2, emissive: 0x272e35 });
    const swg = new THREE.Group(); swg.position.set(1.55, 1.07, -0.42); swg.rotation.y = Math.PI / 2; g.add(swg);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.023, 10, 32), swMat);
    rim.rotation.x = 0.5; swg.add(rim); // rake: the rim's top tips toward the eye
    box(swg, 0.3, 0.022, 0.018, swMat, 0, -0.03, 0.02); // spoke bar across the rim
    box(swg, 0.06, 0.05, 0.032, std(0x22272b), 0, 0, 0.022); // hub pad
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.3, 8), trim); // column to the dash
    col.rotation.z = Math.PI / 2 - 0.35; col.position.set(1.71, 1.05, -0.42); g.add(col);
    // binnacle: a hood rising out of the dash top, its face recessed behind the dials
    // (seen through the rim's upper opening)
    const hoodMat = new THREE.MeshStandardMaterial({ color: 0x33393f, roughness: 0.7, emissive: 0x0c0f11 });
    box(g, 0.08, 0.20, 0.30, hoodMat, 1.76, 1.19, -0.42); // body y 1.09..1.29, rooted in the dash
    box(g, 0.05, 0.014, 0.24, hoodMat, 1.78, 1.295, -0.40); // eyebrow
    box(g, 0.01, 0.18, 0.26, new THREE.MeshStandardMaterial({ color: 0x20262a, roughness: 0.9 }), 1.717, 1.19, -0.42); // face
    // Dials: dim amber speedo, dim teal tacho -- soft face, thin ring, ticks, needle. Basic
    // materials (no light reaches the binnacle) but low values, so they read as lit, not white.
    const faceTex = maskTex(32, (u, v) => 0.35 + 0.65 * (1 - Math.min(1, Math.hypot(u - 0.5, v - 0.5) * 2)));
    const dialFace = new THREE.MeshBasicMaterial({ color: 0x243038, map: faceTex });
    const dials = [[-0.50, 0.026, 0.034, 0xb06a2c], [-0.34, 0.016, 0.021, 0x3d8a84]];
    for (const [dz, r0, r1, col] of dials) {
      const glow = new THREE.MeshBasicMaterial({ color: col });
      const f = new THREE.Mesh(new THREE.CircleGeometry(r1 + 0.006, 18), dialFace);
      f.position.set(1.712, 1.21, dz); f.rotation.y = -Math.PI / 2; g.add(f);
      const d = new THREE.Mesh(new THREE.RingGeometry(r0, r1, 18), glow);
      d.position.set(1.710, 1.21, dz); d.rotation.y = -Math.PI / 2; g.add(d);
      for (let k = 0; k < 9; k++) { // ticks over a 230 deg sweep
        const th = -2.0 + k * 0.5;
        const tk = box(g, 0.0018, 0.004, 0.006, glow, 1.714, 1.21 + Math.cos(th) * r1 * 0.6, dz + Math.sin(th) * r1 * 0.6);
        tk.rotation.x = -th;
      }
      const th = 0.9; // needle parked mid-dial
      const nd = new THREE.Mesh(new THREE.PlaneGeometry(0.0025, r1 * 0.7), glow);
      nd.position.set(1.709, 1.21 + Math.cos(th) * r1 * 0.35, dz + Math.sin(th) * r1 * 0.35);
      nd.rotation.set(-th, -Math.PI / 2, 0, 'XZY');
      g.add(nd);
    }
    for (const dz of [-0.16, 0.16]) box(g, 0.03, 0.03, 0.13, std(0x0d0f11), 1.72, 1.06, dz); // vent slots
    // windscreen glass filling the opening: feathered tint, and rain water on it.
    // renderOrder pins the translucent stack (glass, sheen, water) so it cannot pop.
    const wGlass = new THREE.Mesh(new THREE.PlaneGeometry(2 * winHW + 0.3, headY - cowlY + 0.3),
      new THREE.MeshBasicMaterial({ color: 0x9fc4cc, transparent: true, opacity: 0.05, depthWrite: false, side: THREE.DoubleSide, alphaMap: radialMask(64) }));
    wGlass.position.set(winX, (cowlY + headY) / 2, 0); wGlass.rotation.y = Math.PI / 2; wGlass.renderOrder = 1; g.add(wGlass);
    // specular sheen on the glass: additive, bright under the header and fading to the cowl,
    // so the screen reads as a reflective pane and not a hole in the cabin at night
    const sheen = new THREE.Mesh(new THREE.PlaneGeometry(2 * winHW, headY - cowlY),
      new THREE.MeshBasicMaterial({ color: 0xa8ccd4, transparent: true, opacity: 0.11, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
        // v=0 is the top edge (flipY=true); feather it so no hard horizontal seam cuts across facades.
        alphaMap: maskTex(64, (u, v) => Math.min(1, v / 0.25) * Math.pow(1 - v, 1.4) * Math.min(1, Math.min(u, 1 - u) / 0.2)) }));
    sheen.position.set(winX - 0.002, (cowlY + headY) / 2, 0); sheen.rotation.y = Math.PI / 2; sheen.renderOrder = 2; g.add(sheen);
    const drops = createWetGlass(THREE, { w: 2 * winHW, h: headY - cowlY, seed: 7, lean: 0, density: 70 });
    drops.position.set(winX - 0.004, (cowlY + headY) / 2, 0); drops.rotation.y = Math.PI / 2; g.add(drops);
    // One group for the whole driver-POV cockpit. The eye sits at the top of the glass
    // cabin and ahead of it, so the frame has to stand over the bonnet; gathered here it
    // is hidden whenever the camera is outside this car (see apply), and exterior shots
    // keep the plain body/roof/glass silhouette with no sticks or slabs on the hood.
    const cab = new THREE.Group(); cab.name = 'cockpit';
    for (const c of g.children.slice(cabStart)) cab.add(c);
    g.add(cab);
    // Lamp halos and road pools ahead of the nose; a modelled car brings its own lamps.
    const pool = (x, dz) => {
      const p = new THREE.Mesh(poolGeo, poolMat);
      // Plane's +x is the long axis: lay it flat, so +x stays the car's forward and u=0 sits at the nose (bright end of the mask).
      p.rotation.x = -Math.PI / 2; p.position.set(x + POOL_LEN / 2, 0.03, dz * 0.6); // over the 2 cm paint
      p.visible = false; g.add(p); pools.push(p);
    };
    if (glbModel) {
      const [hx, hz, hy] = glbModel.head;
      for (const dz of [-hz, hz]) {
        const halo = new THREE.Sprite(haloMat);
        halo.position.set(hx + 0.03, hy, dz); halo.scale.set(0.42, 0.42, 1); g.add(halo);
        pool(hx + 0.03, dz);
      }
      return { g, wheels, brakeMat, variant, sheen, drops, liner, cab, pools, lod };
    }
    if (bus) box(g, L * 0.5, 0.12, W * 0.94, M.roof, cabX, sill + lowerH + 0.06, 0); // HK minibus waist stripe
    if (V.name === 'taxiRed') box(g, 0.32, 0.14, 0.6, std(0xf2f0e0, { emissive: 0xffe0a0, emissiveIntensity: 1.2 }), cabX, H + 0.07, 0); // roof TAXI sign
    const amberMat = std(0x8a4a10, { roughness: 0.4 });
    const plateMat = std(0xe8e4d4, { roughness: 0.5, metalness: 0.05 });
    const chrome = std(0x9aa0a6, { roughness: 0.25, metalness: 0.85 });
    const fasciaY = sill + lowerH * 0.64;
    // Front end: bumper with a plate, a dark full-width fascia carrying both lamp housings,
    // a slatted grille between them, and (cars) a framed, raked windscreen with one wiper:
    // the nose is a face with parts instead of a flat slab with stuck-on balls.
    {
      box(g, 0.1, 0.14, W * 0.96, trim, L / 2 + 0.01, sill + 0.12, 0); // front bumper
      box(g, 0.05, 0.07, 0.44, plateMat, L / 2 + 0.065, sill + 0.12, 0); // front number plate
      box(g, 0.06, 0.2, W * 0.9, trim, L / 2 + 0.01, fasciaY, 0); // fascia the lamps sit in
      box(g, 0.05, 0.13, W * 0.34, std(0x0b0d0f, { roughness: 0.9 }), L / 2 + 0.045, fasciaY, 0); // grille recess
      for (let k = -1; k <= 1; k++) box(g, 0.02, 0.016, W * 0.3, chrome, L / 2 + 0.062, fasciaY + k * 0.037, 0); // grille slats
      box(g, 0.02, 0.02, W * 0.34, chrome, L / 2 + 0.06, fasciaY + 0.075, 0); // grille surround top
    }
    for (const dz of [-W / 2 + 0.28, W / 2 - 0.28]) {
      {
        box(g, 0.05, 0.17, 0.36, trim, L / 2 + 0.03, fasciaY, dz); // lamp housing
        box(g, 0.02, 0.13, 0.3, std(0x090a0b, { roughness: 0.95 }), L / 2 + 0.05, fasciaY, dz); // dark inset
        box(g, 0.012, 0.02, 0.32, chrome, L / 2 + 0.058, fasciaY + 0.075, dz); // chrome brow
      }
      // Round lens seated in the inset (feathered edge), plus the halo sprite: together
      // they read as a lit lamp behind glass, not a ball stuck on a rectangle.
      const hl = new THREE.Mesh(lensGeo, headLensMat);
      hl.position.set(L / 2 + 0.062, fasciaY, dz); hl.rotation.y = Math.PI / 2; g.add(hl);
      const halo = new THREE.Sprite(haloMat);
      halo.position.set(L / 2 + 0.075, fasciaY, dz); halo.scale.set(0.42, 0.42, 1); g.add(halo);
      box(g, 0.014, 0.045, 0.2, amberMat, L / 2 + 0.058, fasciaY - 0.085, dz); // indicator strip under the lamp
      pool(L / 2, dz); // on the road ahead: starts at the bumper and stretches forward. Additive and unlit, like the streetlamp pools
    }
    if (!bus) {
      // bonnet: a raised centre slab stepping down to the nose, with a crease line
      const hoodX0 = cabX + cabL / 2, hoodLen = L / 2 - hoodX0;
      box(g, hoodLen + 0.04, 0.05, W * 0.9, M.body, hoodX0 + hoodLen / 2, sill + lowerH + 0.01, 0);
      box(g, hoodLen - 0.24, 0.012, W * 0.5, trim, hoodX0 + hoodLen / 2 + 0.06, sill + lowerH + 0.042, 0); // bonnet shut line
      // windscreen: framed pane raked back over the bonnet, one wiper, a sheen down the glass
      const wsW = W * 0.8, wsH = cabH * 0.8, ws = new THREE.Group();
      ws.position.set(hoodX0 - 0.005, sill + lowerH + wsH / 2 + 0.06, 0);
      ws.rotation.z = 0.3; g.add(ws);
      box(ws, 0.035, 0.05, wsW, trim, 0, wsH / 2, 0); // header
      box(ws, 0.035, 0.05, wsW, trim, 0, -wsH / 2, 0); // cowl
      for (const sd of [-1, 1]) box(ws, 0.035, wsH, 0.05, trim, 0, 0, sd * wsW / 2); // pillars
      box(ws, 0.02, wsH - 0.04, wsW - 0.04, glass, 0.012, 0, 0); // glass pane
      const sheen = new THREE.Mesh(new THREE.PlaneGeometry(wsW - 0.06, wsH - 0.08),
        new THREE.MeshBasicMaterial({ color: 0xa8ccd4, transparent: true, opacity: 0.1, depthWrite: false, blending: THREE.AdditiveBlending,
          alphaMap: maskTex(32, (u, v) => Math.pow(1 - v, 1.4) * Math.min(1, Math.min(u, 1 - u) / 0.25)) }));
      sheen.position.set(0.025, 0, 0); sheen.rotation.y = Math.PI / 2; ws.add(sheen);
      box(ws, 0.012, wsH * 0.62, 0.014, trim, -0.02, -wsH * 0.08, 0.14).rotation.z = 0.5; // single wiper arm
    }
    // Rear end (-x): bumper, plate, framed lamp clusters, rear-screen split. Thin overlays
    // only, so the side profile and nose (hero_follow, low_reverse) stay as they were.
    const tailMat = new THREE.MeshStandardMaterial({ color: 0x2a0303, emissive: 0xff2010, emissiveIntensity: 1.0 });
    box(g, 0.1, 0.18, W * 0.96, trim, -L / 2 - 0.02, sill + 0.14, 0); // bumper
    box(g, 0.04, 0.18, 0.5, trim, -L / 2 - 0.05, sill + lowerH * 0.42, 0); // plate surround
    box(g, 0.03, 0.14, 0.44, plateMat, -L / 2 - 0.075, sill + lowerH * 0.42, 0); // number plate
    for (const dz of [-W / 2 + 0.2, W / 2 - 0.2]) {
      box(g, 0.06, 0.3, 0.26, trim, -L / 2 - 0.02, sill + lowerH * 0.72, dz); // lamp housing
      const bl = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.1), brakeMat);
      bl.position.set(-L / 2 - 0.055, sill + lowerH * 0.78, dz); bl.rotation.y = -Math.PI / 2; g.add(bl);
      const tl = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.05), tailMat); // always-lit tail lens
      tl.position.set(-L / 2 - 0.056, sill + lowerH * 0.78, dz); tl.rotation.y = -Math.PI / 2; g.add(tl);
      const am = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.06), amberMat);
      am.position.set(-L / 2 - 0.055, sill + lowerH * 0.62, dz); am.rotation.y = -Math.PI / 2; g.add(am);
    }
    if (bus) {
      // minibus: rear-screen split, a tailgate panel with real handles, waist stripe wraps
      const cx = cabX - cabL / 2 - 0.01;
      box(g, 0.04, cabH - 0.1, 0.08, M.roof, cx, sill + lowerH + cabH / 2, 0); // centre mullion
      box(g, 0.04, 0.06, W * 0.84, M.roof, cx, sill + lowerH + cabH - 0.04, 0); // top rail
      box(g, 0.04, 0.06, W * 0.84, M.roof, cx, sill + lowerH + 0.04, 0); // bottom rail
      box(g, 0.04, 0.12, W * 0.94, M.roof, -L / 2 - 0.02, sill + lowerH + 0.03, 0); // waist stripe wraps
      // tailgate: a recessed panel with a hinge line, two handle recesses and chrome grips,
      // so the handles are door hardware, not bars floating on the paint
      box(g, 0.03, lowerH * 0.5, 1.3, M.roof, -L / 2 - 0.015, sill + lowerH * 0.62, 0); // tailgate panel
      box(g, 0.02, 0.03, 1.2, trim, -L / 2 - 0.04, sill + lowerH * 0.86, 0); // hinge line at the top
      for (const dz of [-0.16, 0.16]) {
        box(g, 0.02, 0.06, 0.16, trim, -L / 2 - 0.04, sill + lowerH * 0.62, dz); // handle recess
        box(g, 0.012, 0.02, 0.1, chrome, -L / 2 - 0.052, sill + lowerH * 0.62, dz); // grip
      }
      box(g, 0.02, lowerH * 0.5, 0.02, trim, -L / 2 - 0.04, sill + lowerH * 0.62, 0.62); // panel edge line
    } else {
      // car / taxi: rear-screen split so the cabin end is not one black band
      box(g, 0.03, cabH - 0.08, 0.07, M.roof, cabX - cabL / 2 - 0.005, sill + lowerH + cabH / 2, 0);
      // and a dark rear-screen band inset in the boot end, so the back is not one flat slab
      box(g, 0.012, cabH * 0.5, W * 0.62, trim, cabX - cabL / 2 - 0.024, sill + lowerH + cabH * 0.58, 0);
    }
    for (const x of [wx, -wx]) for (const z of [-W / 2 + 0.12, W / 2 - 0.12]) wheel(g, WHEEL_R, 0.22, x, WHEEL_R, z, wheels);
    if (bus) {
      // minibus as a bus from the side: window band with mullions, a sliding door with
      // hardware, full-length waist stripe, wheel arches with hub caps, mirror and a lit
      // route header -- so the close wide shot shows a designed body, not a blank wall.
      const signMat = std(0x2a1f10, { emissive: 0xffd68a, emissiveIntensity: 0.9 }); // lit destination roll
      const cabGlow = new THREE.MeshBasicMaterial({ color: 0x8a5c2c }); // warm saloon behind the glass
      const wy0 = sill + lowerH + 0.14, wy1 = sill + lowerH + cabH - 0.1, wm = (wy0 + wy1) / 2, wh = wy1 - wy0;
      for (const sd of [1, -1]) {
        const zf = sd * (W / 2 + 0.006), zp = sd * (W / 2 + 0.008); // side-face overlays
        // wheel arches: brow, dark well, arch sides and a chrome hub cap, so the wheels
        // read as seated in wells instead of half-sunk into the body
        for (const x of [wx, -wx]) {
          box(g, 0.9, 0.05, 0.03, M.roof, x, WHEEL_R * 2 + 0.05, zp); // arch brow
          box(g, 0.76, 0.12, 0.02, trim, x, WHEEL_R * 2 - 0.03, zf); // dark well
          for (const sx of [-1, 1]) box(g, 0.05, 0.26, 0.02, trim, x + sx * 0.45, WHEEL_R + 0.02, zf); // arch sides
          const hc = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.025, 10), hub);
          hc.rotation.x = Math.PI / 2; hc.position.set(x, WHEEL_R, sd * (W / 2 + 0.008)); g.add(hc);
        }
        // window band: rails and five mullions over the glass, warm saloon behind it
        box(g, cabL - 0.16, 0.05, 0.02, trim, cabX, wy0, zf); // sill rail
        box(g, cabL - 0.16, 0.05, 0.02, trim, cabX, wy1, zf); // header rail
        for (let i = 0; i <= 5; i++) box(g, 0.05, wh, 0.024, M.roof, cabX - (cabL - 0.16) / 2 + i * (cabL - 0.16) / 5, wm, zp); // mullions
        box(g, cabL - 0.4, wh - 0.1, 0.02, cabGlow, cabX, wm, sd * (W * 0.4)); // warm interior band
        // sliding door: recessed outline, top rail, handle recess with a chrome grip
        const dx = cabX + cabL * 0.2, dw = 0.9;
        for (const [ox, oy, ww, hh] of [[0, 0.34, dw, 0.03], [0, -0.34, dw, 0.03], [-dw / 2, 0, 0.03, 0.71], [dw / 2, 0, 0.03, 0.71]])
          box(g, ww, hh, 0.02, M.roof, dx + ox, sill + lowerH * 0.46 + oy, zf);
        box(g, 0.56, 0.03, 0.02, trim, dx + 0.1, sill + lowerH * 0.82, zf); // top slider rail
        box(g, 0.2, 0.05, 0.03, trim, dx - dw * 0.3, sill + lowerH * 0.6, sd * (W / 2 + 0.012)); // handle recess
        box(g, 0.12, 0.02, 0.02, chrome, dx - dw * 0.3, sill + lowerH * 0.6, sd * (W / 2 + 0.02)); // grip
        // waist stripe runs the whole side (the end wrap meets it at the back)
        box(g, L - 0.4, 0.12, 0.02, M.roof, 0, sill + lowerH + 0.03, zf);
        // lit route header near the front top of the band, and the mirror on the A-post
        box(g, 0.55, 0.1, 0.02, signMat, cabX + cabL * 0.36, wy1 + 0.05, sd * (W / 2 + 0.007));
        box(g, 0.03, 0.03, 0.12, trim, cabX + cabL / 2 - 0.2, sill + lowerH + cabH - 0.14, sd * (W / 2 + 0.05));
        box(g, 0.02, 0.14, 0.08, std(0x2a2f33, { roughness: 0.4, metalness: 0.5 }), cabX + cabL / 2 - 0.2, sill + lowerH + cabH - 0.22, sd * (W / 2 + 0.11));
      }
      box(g, 0.05, 0.1, W * 0.9, M.roof, cabX + cabL / 2 + 0.02, sill + lowerH + cabH - 0.03, 0); // windscreen header
      box(g, cabL - 0.3, 0.03, W * 0.64, cabGlow, cabX, sill + lowerH + cabH - 0.12, 0); // ceiling strip
      box(g, cabL - 0.5, 0.34, W * 0.6, std(0x241a10), cabX, sill + lowerH + 0.28, 0); // seat row silhouette
      for (const sd of [1, -1]) box(g, 0.05, cabH - 0.08, 0.07, M.roof, cabX + cabL / 2 + 0.02, sill + lowerH + cabH / 2, sd * W * 0.43); // A-posts
      box(g, 0.06, 0.16, W * 0.6, signMat, cabX + cabL / 2 + 0.02, sill + lowerH + cabH + 0.06, 0); // route number
      box(g, 0.16, 0.2, W * 1.0, trim, L / 2 + 0.06, sill + 0.1, 0); // deep front bumper
    }
    return { g, wheels, brakeMat, variant, sheen, drops, liner, cab, pools, lod };
  }

  // Her hair on the walk page, seen from half a metre: the same guide strands, but as smooth ribbons lying close, and in each the
  // shader draws single hairs: a tone, a roundness and an end of its own. Its light runs along the strands like a comb.
  function hairMaterial(cap = false) { // cap: a whole surface of hair, nothing cut away
    const m = std(0x6d7886, { roughness: 0.42, metalness: 0, side: THREE.DoubleSide });
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 hair; varying vec3 vHair;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHair = hair;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vHair; float hash1( float x ) { return fract( sin( x * 91.345 ) * 47453.5453 ); }`).replace('#include <color_fragment>', `#include <color_fragment>
        float across = ( vHair.x * 0.5 + 0.5 ) * 11.0 + sin( vHair.y * 7.0 + vHair.z * 40.0 ) * 0.8, one = floor( across ), own = hash1( one + vHair.z * 517.0 ), round1 = fract( across ) * 2.0 - 1.0;
        float seen = 1.0 - smoothstep( 0.35, 1.1, fwidth( across ) ); // from farther off the hairs melt into one another
        ${cap ? '' : `if ( own < smoothstep( 0.72, 1.0, vHair.y ) * 1.05 || ( abs( vHair.x ) > 0.8 && own < 0.45 ) ) discard; // every hair ends where it likes`}
        diffuseColor.rgb *= mix( 1.0, ( 0.62 + 0.7 * own ) * ( 1.0 - 0.45 * round1 * round1 ), 0.35 + 0.65 * seen ) * ( 0.75 + 0.5 * hash1( vHair.z * 7.0 ) );`)
        .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
        normal = normalize( normal + normalize( dFdx( vHair.x ) * dFdx( vViewPosition ) + dFdy( vHair.x ) * dFdy( vViewPosition ) + vec3( 1e-9 ) ) * -round1 * 0.4 * seen );`);
    };
    m.customProgramCacheKey = () => `rider.fineHair${cap}`;
    return m;
  }
  function fineHair(P) {
    const M = LOCKS.points, STEPS = 16, ROWS = 6, pos = [], nor = [], at = [], idx = [], V = () => new THREE.Vector3(), mid = new THREE.Vector3(0.01, 0.57, 0);
    const curve = (l) => new THREE.CatmullRomCurve3(Array.from({ length: M }, (_, i) => new THREE.Vector3().fromArray(P, (l * M + i) * 3)), false, 'centripetal');
    const p = V(), t = V(), n = V(), side = V(), q = V();
    for (let l = 0; l < LOCKS.n; l++) {
      const tip = (l * M + M - 1) * 3; if (P[tip + 1] < 0.575 && P[tip] * 0.77 - P[tip + 2] * 0.64 > 0.055) continue; // keeps her eyes free
      const line = curve(l), under = +LOCKS.layers[l] > 2 ? 0 : 0.0025;
      for (let k = 0; k < ROWS; k++) {
        const h = Math.sin(l * 12.9898 + k * 78.233) * 43758.5453, u = h - Math.floor(h), v = (u * 97.31) % 1, w = 0.0024 + 0.0016 * v, base = pos.length / 3;
        const off = (k - (ROWS - 1) / 2 + (v - 0.5)) * 0.0036, lift = (u - 0.35) * 0.0045 - under, far = 0.86 + 0.14 * ((u * 31.7) % 1);
        for (let i = 0; i <= STEPS; i++) {
          const d = i / STEPS; line.getPoint(d * far, p); line.getTangent(d * far, t); q.copy(p).sub(mid).normalize(); p.addScaledVector(q, lift);
          n.copy(q).addScaledVector(t, -q.dot(t)).normalize(); side.crossVectors(n, t);
          const o = off * (1 - 0.5 * d) + Math.sin(d * 5 + v * 6.3) * 0.0011, ww = w * (1 - 0.6 * d * d);
          for (const s of [-1, 1]) { pos.push(p.x + side.x * (o + s * ww), p.y + side.y * (o + s * ww), p.z + side.z * (o + s * ww)); q.copy(n).addScaledVector(side, s * 0.45).normalize(); nor.push(q.x, q.y, q.z); at.push(s, d, u); }
        }
        for (let i = 0; i < STEPS; i++) { const a = base + i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('hair', new THREE.Float32BufferAttribute(at, 3)); g.setIndex(idx);
    const mesh = new THREE.Mesh(g, hairMaterial()); mesh.name = 'rider.hair'; return mesh;
  }

  // The grey-haired woman at the upper-deck window (seen over the shoulder by opening_tram). Her jacket is a frozen cloth
  // simulation and her hair combed guide strands, both made by sandbox/living/sim_rider.py and thinned out for this view;
  // Blender swaps her for the full version. Local x = right of the shot, y up, z back toward its camera.
  function windowRider() {
    const rider = new THREE.Group(); rider.name = 'tram.windowRider';
    const triples = (s) => { const b = atob(s), a = new Float32Array(b.length / 2); for (let i = 0; i < a.length; i++) a[i] = (((b.charCodeAt(2 * i) | (b.charCodeAt(2 * i + 1) << 8)) << 16) >> 16) / 20000; return a; };
    const mesh = (geo, mat, name) => { const m = new THREE.Mesh(geo, mat); m.name = name; rider.add(m); return m; };
    const surface = (pos, idx) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; };
    const skin = std(0x8a6350, { roughness: 0.6, metalness: 0 }), ball = new THREE.SphereGeometry(1, 24, 18);
    // head turned 50 degrees to the right of the window: skull, jaw, neck, ears, glasses
    const head = new THREE.Group(); head.position.set(0.01, 0.58, 0); head.rotation.y = -50 * Math.PI / 180; rider.add(head); // -z = her front
    const part = (geo, mat, x, y, z, sx = 1, sy = 1, sz = 1) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); head.add(m); return m; };
    part(ball, skin, 0, 0, 0, 0.067, 0.099, 0.084); part(ball, skin, 0, -0.055, -0.026, 0.055, 0.062, 0.066);
    if (SHADED) { // where the strands leave the crown bare one sees combed hair too, and her neck lies in the shade of it
      const cap = new THREE.SphereGeometry(1, 64, 32), uv = cap.attributes.uv, h = new Float32Array(uv.count * 3);
      for (let i = 0; i < uv.count; i++) h.set([uv.getX(i) * 72, 1 - uv.getY(i), 0.37], i * 3);
      cap.setAttribute('hair', new THREE.BufferAttribute(h, 3)); cap.rotateX(0.5);
      part(cap, hairMaterial(true), 0, 0.014, 0.018, 0.0705, 0.093, 0.079);
    } else part(ball, std(0x2b313a, { roughness: 1, metalness: 0 }), 0, 0.014, 0.018, 0.0695, 0.092, 0.078); // scalp under the locks
    part(new THREE.CylinderGeometry(0.05, 0.06, 0.15, 16), SHADED ? std(0x33251f, { roughness: 0.8, metalness: 0 }) : skin, 0, -0.09, 0.012);
    for (const s of [-1, 1]) {
      part(new THREE.TorusGeometry(0.02, 0.006, 6, 14), skin, s * 0.066, -0.05, 0.004, 1, 1.35, 1).rotation.y = Math.PI / 2;
      part(new THREE.TorusGeometry(0.023, 0.0007, 5, 20), std(0x1a1410, { metalness: 0.6, roughness: 0.3 }), s * 0.034, -0.042, -0.086);
      part(new THREE.BoxGeometry(0.0012, 0.0014, 0.085), std(0x1a1410, { metalness: 0.6, roughness: 0.3 }), s * 0.062, -0.031, -0.036);
    }
    const { nu, nv, xyz } = JACKET, idx = [];
    for (let i = 0; i < nu - 1; i++) for (let j = 0; j < nv - 1; j++) { const a = i * nv + j; idx.push(a, a + nv, a + nv + 1, a, a + nv + 1, a + 1); }
    mesh(surface(triples(xyz), idx), std(0x27484f, { roughness: 0.88, metalness: 0, emissive: 0x08161c, emissiveIntensity: 0.7, side: THREE.DoubleSide }), 'rider.jacket');
    if (SHADED) { rider.add(fineHair(triples(LOCKS.xyz))); return rider; }
    // every guide strand carries seven thin locks that lie beside and over one another and close towards the tip, two triangles a step
    const P = triples(LOCKS.xyz), M = LOCKS.points, tones = [0x4b5563, 0x616c7b, 0x7a8696].map((c) => std(c, { roughness: 0.55, metalness: 0.08, side: THREE.DoubleSide })), out = tones.map(() => ({ pos: [], idx: [] }));
    const p = new THREE.Vector3(), q = new THREE.Vector3(), n = new THREE.Vector3(), mid = new THREE.Vector3(0.01, 0.57, 0);
    for (let l = 0; l < LOCKS.n; l++) {
      const tip = (l * M + M - 1) * 3; if (P[tip + 1] < 0.575 && P[tip] * 0.77 - P[tip + 2] * 0.64 > 0.055) continue; // keeps her eyes free
      const under = +LOCKS.layers[l] > 2 ? 0 : 0.0025;
      for (let k = 0; k < 7; k++) {
        const h = Math.sin(l * 12.9898 + k * 78.233) * 43758.5453, u = h - Math.floor(h), v = (u * 97.31) % 1; // two numbers of its own
        const b = out[u < 0.3 ? 0 : u < 0.75 ? 1 : 2], base = b.pos.length / 3, side = (k - 3 + (v - 0.5) * 0.9) * 0.0032, lift = (u - 0.3) * 0.005 - under;
        for (let i = 0; i < M; i++) {
          const at = (l * M + i) * 3, e = (l * M + Math.min(M - 1, i + 1)) * 3, f = (l * M + Math.max(0, i - 1)) * 3;
          p.fromArray(P, at); q.set(P[e] - P[f], P[e + 1] - P[f + 1], P[e + 2] - P[f + 2]).normalize(); n.copy(p).sub(mid).normalize(); p.addScaledVector(n, lift); n.cross(q).normalize();
          const down = i / (M - 1), w = 0.0023 * (1 - 0.75 * down ** 2), o = side * (1 - 0.55 * down) + Math.sin(down * 5 + v * 6.3) * 0.0012;
          for (const s of [-1, 1]) b.pos.push(p.x + n.x * (o + s * w), p.y + n.y * (o + s * w), p.z + n.z * (o + s * w));
        }
        for (let i = 0; i < M - 1; i++) { const a = base + i * 2; b.idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      }
    }
    out.forEach((b, i) => mesh(surface(b.pos, b.idx), tones[i], `rider.hair${i}`));
    return rider;
  }

  // Tram exterior copy-adapted from src/world3d/tram3d.js (hero tram body, legacy film set):
  // cream/green double-decker, glazed upper/lower bands, cab, bogies; plus north-side doors.
  function buildTram() {
    const g = new THREE.Group(), wheels = [];
    const cream = std(0xd8cdb2, { roughness: 0.55, metalness: 0.08 }), green = std(0x2e5a44, { roughness: 0.55, metalness: 0.08 });
    const darkTrim = std(0x22332c, { roughness: 0.7, metalness: 0.08 }), roofMat = std(0x4a4a42, { roughness: 0.8 });
    const tGlass = new THREE.MeshStandardMaterial({ color: 0xa8c8d0, transparent: true, opacity: 0.25, roughness: 0.12, metalness: 0.1, side: THREE.DoubleSide, depthWrite: false, alphaMap: radialMask(64) });
    const cabGlass = new THREE.MeshStandardMaterial({ color: 0xa8c8d0, transparent: true, opacity: 0.25, roughness: 0.12, metalness: 0.1, side: THREE.DoubleSide, depthWrite: false, alphaMap: radialMask(64, 1.0) });
    // lit saloon behind glass, three warmth levels so the window band is not one flat cream
    const lit = (c, i) => new THREE.MeshStandardMaterial({ color: 0x302418, emissive: c, emissiveIntensity: i });
    const warmA = lit(0xffc880, 0.6), warmB = lit(0xffab5a, 0.45), warmC = lit(0xffe2ac, 0.85);
    const warmMats = [warmA, warmB, warmC];
    const woodDark = std(0x141a18, { roughness: 0.45, metalness: 0.2 });
    const coolPost = std(0x101c1f, { roughness: 0.28, metalness: 0.45, emissive: 0x04090a, emissiveIntensity: 1 }); // the post beside her head, cold from the street
    // interior depth: one dark warm gradient pane over the lit saloon, opaque at the sill and
    // fading to nothing at the top of the glass, so each window falls off smoothly instead of
    // being one emissive panel (one material for every window, no extra lights)
    const dimGrad = maskTex(32, (u, v) => 0.12 + 0.88 * (1 - v));
    const gradMat = new THREE.MeshBasicMaterial({ color: 0x2a1a0e, transparent: true, opacity: 0.8, depthWrite: false, alphaMap: dimGrad });
    // Passengers behind glass. No saloon lights exist, so warm interior light (up and to one side,
    // plus a rim from the other) is baked into vertex colours to give heads and torsos form.
    const paxMat = new THREE.MeshBasicMaterial({ vertexColors: true });
    const key = new THREE.Vector3(0.6, 0.7, 0.4).normalize(), rim = new THREE.Vector3(-0.85, 0.35, -0.1).normalize();
    const nv = new THREE.Vector3();
    // shape is a unit-space transform [sx, sy, sz, rx, rz] applied before shading
    const lump = (geo, hex, [sx, sy, sz, ax = 0, az = 0]) => {
      const q = geo.clone().scale(sx, sy, sz).rotateX(ax).rotateZ(az);
      const n = q.attributes.normal, base = new THREE.Color(hex), col = new Float32Array(n.count * 3);
      for (let i = 0; i < n.count; i++) {
        nv.fromBufferAttribute(n, i).normalize();
        const d = 0.14 + 0.72 * Math.max(0, nv.dot(key)), r = 0.5 * Math.max(0, nv.dot(rim));
        col.set([base.r * (d + r) + r * 0.08, base.g * (d * 0.93 + r * 0.6) + r * 0.04, base.b * (d * 0.82 + r * 0.3)], i * 3);
      }
      q.setAttribute('color', new THREE.BufferAttribute(col, 3));
      return q;
    };
    // people seen waist up behind a tram's glass: sloped shoulders, a small head turned its own way, no bright colours
    const torsoGeo = new THREE.LatheGeometry([[0.11, -0.03], [0.118, 0.05], [0.138, 0.11], [0.134, 0.134], [0.108, 0.158], [0.064, 0.176], [0.04, 0.198], [0, 0.202]].map(([r, h]) => new THREE.Vector2(r, h)), 18); // one line from hip to neck
    const ballGeo = new THREE.SphereGeometry(1, 16, 12);
    const hairGeo = new THREE.SphereGeometry(1, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55);
    const brimGeo = new THREE.CylinderGeometry(1, 1, 1, 16);
    const sheetGeo = new THREE.BoxGeometry(2, 2, 2);
    const COATS = [0x273a52, 0x50302a, 0x2e4234, 0x3a3042, 0x6a5a40, 0x274044, 0x77746a, 0x22262a];
    const SKINS = [0xb98a6c, 0x9a6e52, 0xc69a7e];
    const HAIRS = [0x17100c, 0x2c1c14, 0x100e12, 0x6a6660];
    let paxN = 0;
    // (x, y, z) is the base of the shoulders, facing ry; k is size, lean is head offset,
    // flat squashes front-to-back for the shallow rear alcove
    const passenger = (x, y, z, ry, k, lean, long, tone, flat = 1) => {
      const p = new THREE.Group(); p.position.set(x, y, z); p.rotation.y = ry; p.scale.set(k, k, k * flat); g.add(p);
      const n = paxN++, coat = COATS[(n * 3 + tone) % COATS.length], skin = SKINS[(n + tone) % 3], hairC = HAIRS[(n * 3 + 1) % 4];
      let at = p;
      const add = (geo, hex, shape, px, py, pz) => { const m = new THREE.Mesh(lump(geo, hex, shape), paxMat); m.position.set(px, py, pz); at.add(m); };
      add(torsoGeo, coat, [1, 1, 0.58], 0, 0, 0);
      for (const sx of [-1, 1]) add(ballGeo, coat, [0.034, 0.09, 0.046, 0, sx * 0.16], sx * 0.126, 0.042, 0.022); // arms
      add(ballGeo, 0xa8a498, [0.036, 0.02, 0.036], 0, 0.2, 0.012); // shirt collar
      add(ballGeo, skin, [0.027, 0.05, 0.027], lean * 0.5, 0.232, 0.008); // neck
      const head = new THREE.Group(); head.position.set(lean, 0.308, 0.012); head.rotation.set(0.08 - ((n * 5) % 3) * 0.07, ((n * 7) % 5 - 2) * 0.3, lean * 2); p.add(head); at = head;
      add(ballGeo, skin, [0.06, 0.077, 0.066], 0, 0, 0);
      add(ballGeo, skin, [0.009, 0.017, 0.012], 0, -0.008, 0.064); // nose
      for (const sx of [-1, 1]) add(ballGeo, skin, [0.008, 0.018, 0.01], sx * 0.059, -0.004, -0.004); // ears
      for (const sx of [-1, 1]) add(ballGeo, 0x4a3026, [0.012, 0.0045, 0.004], sx * 0.022, 0.006, 0.063); // the shade of the eyes
      add(hairGeo, hairC, [0.068, 0.084, 0.074, -0.6], 0, 0.006, -0.003);
      add(ballGeo, hairC, [0.06, 0.062, 0.05], 0, 0.008, -0.022); // back of the head
      if (long) for (const sx of [-1, 1]) add(ballGeo, hairC, [0.026, 0.085, 0.046], sx * 0.056, -0.034, -0.016);
      if (n % 4 === 1 && !long) { const felt = COATS[(n * 5 + 3) % COATS.length]; add(brimGeo, felt, [0.084, 0.007, 0.088, -0.08], 0, 0.052, 0); add(hairGeo, felt, [0.064, 0.072, 0.068], 0, 0.052, -0.002); } // a hat
      at = p;
      if (n % 5 === 2) add(sheetGeo, 0x9a968a, [0.08, 0.052, 0.003, -0.35], 0.012, 0.072, 0.11); // a newspaper held up
    };
    // painted saloon interior (ceiling and lamps, far-side windows, seat backs) for depth
    const saloonTex = (() => {
      const N = 128, data = new Uint8Array(N * N * 4);
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const u = (i + 0.5) / N, v = (j + 0.5) / N; // v = 0 at the floor
        let c = [150 + 60 * v, 98 + 48 * v, 54 + 30 * v]; // back wall
        if (v > 0.38 && v < 0.7 && Math.abs((u * 2) % 1 - 0.5) < 0.36) c = [42, 40, 48]; // far windows
        if (v > 0.78) c = [112, 76, 48]; // ceiling
        for (const lu of [0.27, 0.73]) {
          const d = Math.hypot((u - lu) * 1.3, (v - 0.86) * 1.6), glow = Math.max(0, 1 - d / 0.3) ** 2;
          c = d < 0.075 ? [255, 244, 214] : [c[0] + 110 * glow, c[1] + 85 * glow, c[2] + 45 * glow];
        }
        const su = (u * 3) % 1, top = 0.3 - 0.9 * Math.max(0, Math.abs(su - 0.5) - 0.26); // rounded seat backs
        if (v < top && su > 0.1 && su < 0.9) c = v > top - 0.045 ? [172, 104, 62] : [76, 40, 28];
        data.set([Math.min(255, c[0]), Math.min(255, c[1]), Math.min(255, c[2]), 255], (j * N + i) * 4);
      }
      const t = new THREE.DataTexture(data, N, N);
      t.colorSpace = THREE.SRGBColorSpace; t.magFilter = t.minFilter = THREE.LinearFilter; t.wrapS = THREE.RepeatWrapping; t.needsUpdate = true;
      return t;
    })();
    const saloonMats = [0.8, 0.68, 0.92].map((i) => new THREE.MeshBasicMaterial({ map: saloonTex, color: new THREE.Color(i, i, i) }));
    const L = TRAM.len, W = TRAM.wid;
    // Bevelled double-decker body: rounded corner pillars, arched barrel roof, moldings, framed windows.
    box(g, L - 0.12, 0.18, W - 0.08, darkTrim, 0, 0.95, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const cp = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 3.16, 12), cream);
      cp.position.set(sx * (L / 2 - 0.08), 2.48, sz * (W / 2 - 0.08));
      g.add(cp);
    }
    const ceilingMat = new THREE.MeshBasicMaterial({ color: 0xffdfad });
    for (const sd of [1, -1]) {
      box(g, L - 0.16, 0.7, 0.12, green, 0, 1.3, sd * W / 2);
      box(g, L - 0.16, 0.5, 0.12, green, 0, 2.7, sd * W / 2);
      box(g, L - 0.16, sd < 0 ? 0.16 : 0.3, 0.12, cream, 0, sd < 0 ? 3.97 : 3.9, sd * W / 2); // the viewed windows reach a little higher
      // projecting belt moldings and skirt lip wrap the bevelled profile
      box(g, L - 0.1, 0.055, 0.05, cream, 0, 1.63, sd * (W / 2 + 0.065));
      box(g, L - 0.1, 0.055, 0.05, cream, 0, 2.93, sd * (W / 2 + 0.065));
      box(g, L - 0.1, 0.04, 0.04, darkTrim, 0, 0.96, sd * (W / 2 + 0.06));
      for (const [y, h] of [[2.05, 0.8], sd < 0 ? [3.41, 0.92] : [3.35, 0.8]]) {
        const openView = sd < 0 && h > 0.9; // the window the opening shot looks through: dark frames, no transom
        const upper = y > 2.7; // real see-through room (the opening_tram camera sits in it): no fake panels
        const p = new THREE.Mesh(new THREE.PlaneGeometry(L - 0.24, h), tGlass); p.position.set(0, y, sd * (W / 2 + 0.01)); if (sd < 0) p.rotation.y = Math.PI; if (!openView) g.add(p); // the viewed window is wound down: rain film only
        { const wet = createWetGlass(THREE, { w: L - 0.24, h, seed: 20 + sd + (upper ? 0 : 5), lean: -0.14 * sd, front: !upper, dress: openView ? FILM_PANE : null }); wet.position.set(0, y, sd * (W / 2 + 0.018)); wet.rotation.y = p.rotation.y; g.add(wet); }
        // recessed dark window sill/lintel + horizontal hopper transom bar
        box(g, L - 0.22, 0.045, 0.06, darkTrim, 0, y - h / 2 - 0.01, sd * (W / 2 + 0.025));
        box(g, L - 0.22, 0.045, 0.06, darkTrim, 0, y + h / 2 + 0.01, sd * (W / 2 + 0.025));
        if (!openView) box(g, L - 0.24, 0.03, 0.045, cream, 0, y + h * 0.18, sd * (W / 2 + 0.02));
        if (!upper) {
          const gp = new THREE.Mesh(new THREE.PlaneGeometry(L - 0.24, h), gradMat); gp.position.set(0, y, sd * (W / 2 - 0.305)); if (sd < 0) gp.rotation.y = Math.PI; g.add(gp);
          const room = new THREE.PlaneGeometry(L - 0.6, h), ruv = room.attributes.uv;
          for (let i = 0; i < ruv.count; i++) ruv.setX(i, ruv.getX(i) * 6);
          const back = new THREE.Mesh(room, saloonMats[0]); back.position.set(0, y, sd * (W / 2 - 0.32)); if (sd < 0) back.rotation.y = Math.PI; g.add(back);
        }
        // warm ceiling light strip inside each deck (upper: up on the ceiling, clear of the view)
        box(g, L - 0.8, 0.025, 0.08, ceilingMat, 0, upper ? 3.955 : y + h / 2 - 0.04, sd * (W / 2 - 0.36));
        // upper north side has no busts: the seated window rider below replaces them
        const seats = !upper ? [[0, 1.1, 0.02, 0, 0], [3, 0.88, -0.03, 1, 2], [4, 1, 0, 0, 1], [8, 0.95, 0.03, 1, 0]] : sd > 0 ? [[1, 0.9, -0.02, 1, 1], [5, 1.05, 0.03, 0, 2], [7, 0.82, 0, 0, 0]] : [];
        for (const [i, k, lean, hair, tone] of seats) {
          const bay = sd > 0 ? i : 9 - i;
          passenger(-L / 2 + 0.2 + (bay + 0.5) * (L - 0.4) / 10, y - h / 2 + 0.02, sd * (W / 2 - 0.18), sd > 0 ? -0.6 : Math.PI + 0.6, k * 1.35, lean, hair, tone);
        }
        for (let i = 0; i <= 10; i++) {
          const x = -L / 2 + 0.2 + i * (L - 0.4) / 10 + (openView ? 0.56 : 0);
          if (openView) { // a slim dark post
            if (i === 10) continue;
            // the two on either side of the film's view are set as its frame 592 has them: the near one broad, the far one raked a little
            const [dx, w, rake] = i === 5 ? [-0.022, 0.027, 0.049] : i === 4 ? [0.004, 0.066, 0] : [0, 0.022, 0];
            box(g, w, h + 0.04, 0.04, i === 4 ? coolPost : woodDark, x + dx, y, sd * (W / 2 + 0.012)).rotation.z = rake;
          } else box(g, 0.09, h + 0.04, 0.08, cream, x, y, sd * (W / 2 + 0.015));
        }
        if (openView) { // sash head and sill rail, seen from inside
          const brass = std(0x665a3c, { roughness: 0.4, metalness: 0.5, emissive: 0x2a1e0c, emissiveIntensity: 0.6 }), zi = -(W / 2 - 0.085);
          const post = -L / 2 + 0.2 + 5 * (L - 0.4) / 10 + 0.538; // the broad post on the right of the film's view
          const left = post + L / 2 - 0.15, right = L / 2 - 0.15 - post, bay = (L - 0.4) / 10; // bay: to the next post
          // in the one bay right of the post the rails are raked as the film's frame 592 has them; level elsewhere, as seen from outside
          for (const [from, len, rake] of [[post, -left, 0], [post, bay, 1], [post + bay, right - bay, 0]]) {
            const head = new THREE.Group(), foot = new THREE.Group();
            head.position.set(from, 3.826 - 0.012 * rake, 0); head.rotation.z = -0.17 * rake; g.add(head);
            foot.position.set(from, 2.999, 0); foot.rotation.z = 0.085 * rake; g.add(foot);
            const x = len / 2, w = Math.abs(len);
            box(head, w, 0.5, 0.05, woodDark, x, 0.25, zi); // lining up to the ceiling and down to the floor: no livery shows past the frame
            box(head, w, 0.01, 0.054, brass, x, 0, zi);
            box(foot, w, 0.34, 0.05, coolPost, x, -0.174, zi); // cold and dark under the rail, as the film has it
            box(foot, w, 0.03, 0.17, coolPost, x, -0.019, -(W / 2 - 0.025)); // sill board, over the livery's belt moulding
            box(foot, w, 0.01, 0.054, brass, x, 0, zi);
          }
        }
      }
    }
    // lit lower saloon behind glass, recessed inward so 3D passengers sit inside the alcove
    for (let i = 0; i < 3; i++) box(g, (L - 0.6) / 3 - 0.05, 1.49, W - 0.7, warmMats[i], -L / 2 + 0.3 + (i + 0.5) * (L - 0.6) / 3, 1.795, 0);
    box(g, L - 0.3, 0.12, W - 0.2, darkTrim, 0, 2.6, 0); // upper deck floor
    // upper saloon (pieces adapted from world3d/tram3d.js): ceiling, one warm lamp, rearward-facing
    // seats and poles along the north windows, and a grey-haired rider seen from behind
    box(g, L - 0.3, 0.04, W - 0.2, std(0x9a8a72, { roughness: 0.9, emissive: 0x6b4a24, emissiveIntensity: 0.6 }), 0, 3.99, 0);
    const lamp = new THREE.PointLight(0xffd9a0, 2.2, 5, 2); lamp.position.set(0.4, 3.85, 0.1); g.add(lamp);
    const benchMat = std(0x35251f, { roughness: 0.8 }), poleMat = std(0xb0a890, { roughness: 0.35, metalness: 0.7 });
    const SEAT_Y = 2.86; // cushion top; floor top is 2.66 (low seat: the deck has only 1.36 m headroom)
    for (const x of [-1.59, -0.53, 0.53, 1.59]) {
      box(g, 0.06, 0.12, 0.5, darkTrim, x, 2.72, -1.1);
      box(g, 0.46, 0.08, 0.64, benchMat, x, SEAT_Y - 0.04, -1.1);
      box(g, 0.07, 0.12, 0.64, benchMat, x + 0.25, SEAT_Y + 0.01, -1.1); // low back: below the window view
    }
    for (const x of [-2.12, 0.53]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.31, 8), poleMat); pole.position.set(x, 3.315, -0.72); g.add(pole);
    }
    const rider = windowRider(); rider.position.set(-0.5, SEAT_Y - 0.026, -1.02); g.add(rider);
    { // the film looks 20 degrees forward along the street, so that it comes towards us: the seat turns with the view, about the camera (shots/opening_tram.json)
      const turn = -18.6 * Math.PI / 180, // it looked 1.4 degrees that way before
        up = new THREE.Vector3(0, 1, 0), was = new THREE.Vector3(-0.23, 0, -0.55), now = new THREE.Vector3(-0.41, 0, -0.635);
      rider.position.sub(was).applyAxisAngle(up, turn).add(now); rider.rotation.y += turn;
    }
    for (const x of [-L / 2, L / 2]) box(g, 0.14, 3.1, W - 0.18, cream, x, 2.5, 0);
    // arched barrel roof (rounded crown + bevelled eaves)
    box(g, L + 0.18, 0.16, W + 0.18, roofMat, 0, 4.10, 0);
    const roofCrown = new THREE.Mesh(new THREE.CylinderGeometry(W * 0.54, W * 0.54, L + 0.16, 16, 1, false, 0, Math.PI), roofMat);
    roofCrown.rotation.z = Math.PI / 2; roofCrown.rotation.x = Math.PI / 2; roofCrown.scale.set(0.24, 1, 1); roofCrown.position.set(0, 4.14, 0); g.add(roofCrown);
    for (const sd of [1, -1]) {
      const eave = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, L + 0.22, 10), roofMat);
      eave.rotation.z = Math.PI / 2; eave.position.set(0, 4.10, sd * (W / 2 + 0.04)); g.add(eave);
      box(g, L + 0.26, 0.04, 0.06, cream, 0, 4.02, sd * (W / 2 + 0.14)); // drip rail gutter
    }
    for (const sx of [-1, 1]) {
      const endEave = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, W + 0.08, 10), roofMat);
      endEave.rotation.x = Math.PI / 2; endEave.position.set(sx * (L / 2 + 0.06), 4.10, 0); g.add(endEave);
    }
    // louvered roof vents along crown
    for (const vx of [-3.4, -1.5, 1.8, 3.6]) {
      box(g, 0.65, 0.12, 0.55, darkTrim, vx, 4.44, 0);
      box(g, 0.78, 0.045, 0.68, roofMat, vx, 4.52, 0);
    }
    for (const y of [2.05, 3.35]) { const cab = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.7), cabGlass); cab.position.set(L / 2 + 0.08, y, 0); cab.rotation.y = Math.PI / 2; g.add(cab); } // front cab glazing
    for (const dz of [-0.75, 0.75]) {
      const hl = new THREE.Mesh(new THREE.CircleGeometry(0.14, WALKING ? 36 : 12), headMat); hl.position.set(L / 2 + 0.09, 1.3, dz); hl.rotation.y = Math.PI / 2; g.add(hl);
    }
    const brakeMat = new THREE.MeshStandardMaterial({ color: 0x3a0806, emissive: 0xff1a10, emissiveIntensity: 0.4 });
    // Rear end (-x face; the m2_tram_tele camera follows it): band wrap, framed two-deck
    // rear windows with lit saloon panes, destination board, bumper, plate, tail lamps.
    const rx = -L / 2;
    box(g, 0.18, 0.7, W - 0.1, green, rx, 1.3, 0); // green skirt band wraps the end
    box(g, 0.18, 0.5, W - 0.1, green, rx, 2.7, 0); // green mid band
    box(g, 0.18, 0.3, W - 0.1, cream, rx, 3.9, 0); // cream top rail
    box(g, 0.22, 0.16, W * 0.96, darkTrim, rx - 0.03, 0.86, 0); // bumper
    for (const [y, h] of [[2.05, 0.8], [3.35, 0.8]]) {
      box(g, 0.06, h + 0.1, W * 0.82, darkTrim, rx - 0.075, y, 0); // window frame
      [-W * 0.27, 0, W * 0.27].forEach((dz, k) => {
        box(g, 0.04, h - 0.04, W * 0.25, saloonMats[k], rx - 0.095, y, dz);
        const gp = new THREE.Mesh(new THREE.PlaneGeometry(W * 0.25, h - 0.04), gradMat);
        gp.position.set(rx - 0.122, y, dz); gp.rotation.y = -Math.PI / 2; g.add(gp);
        const riders = y < 2.7 ? [[[-0.11, 1.05, 0.015, 0, 0], [0.14, 0.88, -0.015, 1, 1]], [], [[0.04, 1, -0.03, 0, 2]]]
          : [[], [[-0.09, 1.05, 0.03, 1, 2]], [[0.08, 0.8, 0, 0, 1]]];
        for (const [off, size, lean, hair, tone] of riders[k]) passenger(rx - 0.14, y - h / 2 + 0.03, dz + off, -Math.PI / 2, size * 1.32, lean, hair, tone, 0.36);
      });
      for (const dz of [-W * 0.135, W * 0.135]) box(g, 0.07, h + 0.14, 0.065, cream, rx - 0.15, y, dz); // mullions span the full band
      box(g, 0.08, 0.05, W * 0.84, cream, rx - 0.14, y + h / 2 + 0.035, 0); // top rail
      box(g, 0.08, 0.055, W * 0.84, cream, rx - 0.14, y - h / 2 - 0.035, 0); // bottom sill
      box(g, 0.05, 0.028, W * 0.80, cream, rx - 0.16, y + h * 0.18, 0); // horizontal transom
    }
    // route sign: amber dot-matrix "6 CENTRAL" on a canvas, on the band between the decks at both ends
    const FONT = {
      '6': ['01110', '10000', '10000', '11110', '10001', '10001', '01110'],
      C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
      E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
      N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
      T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
      R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
      A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
      L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
      ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
    };
    // raw RGBA pixels (bottom row first) so the headless tests need no canvas; round LEDs, soft edge
    const TEXT = '6 CENTRAL', CELL = 16, SW = (TEXT.length * 6 + 1) * CELL, SH = 9 * CELL;
    const spx = new Uint8Array(SW * SH * 4);
    for (let y = 0; y < SH; y++) for (let x = 0; x < SW; x++) {
      const c = Math.floor(x / CELL) - 1, r = 7 - Math.floor(y / CELL); // one dark cell of margin
      const on = c >= 0 && r >= 0 && FONT[TEXT[Math.floor(c / 6)]]?.[r]?.[c % 6] === '1';
      const d = Math.hypot((x % CELL) + 0.5 - CELL / 2, (y % CELL) + 0.5 - CELL / 2);
      const k = on ? Math.min(1, Math.max(0, CELL * 0.54 - d)) : 0;
      spx.set([12 + 243 * k, 8 + 184 * k, 3 + 77 * k, 255], (y * SW + x) * 4);
    }
    const signTex = new THREE.DataTexture(spx, SW, SH, THREE.RGBAFormat);
    Object.assign(signTex, { colorSpace: THREE.SRGBColorSpace, anisotropy: 8, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, needsUpdate: true });
    const signGeo = new THREE.PlaneGeometry(2.1, 0.34), signFaceMat = new THREE.MeshBasicMaterial({ map: signTex });
    for (const sd of [-1, 1]) { // -1 rear, +1 front
      box(g, 0.1, 0.36, 2.16, darkTrim, sd * (L / 2 + 0.14), 2.7, 0);
      const face = new THREE.Mesh(signGeo, signFaceMat);
      face.position.set(sd * (L / 2 + 0.194), 2.7, 0); face.rotation.y = sd * Math.PI / 2; g.add(face);
    }
    const tailLensMat = new THREE.MeshStandardMaterial({ color: 0x2a0303, emissive: 0xff2010, emissiveIntensity: 1.0 });
    const tailMat = new THREE.MeshStandardMaterial({ color: 0x2a0303, emissive: 0xff2010, emissiveIntensity: 1.0 });
    const amberTram = new THREE.MeshStandardMaterial({ color: 0x3a2004, emissive: 0xffa030, emissiveIntensity: 0.8 });
    for (const dz of [-0.9, 0.9]) {
      box(g, 0.06, 0.4, 0.3, darkTrim, rx - 0.08, 1.35, dz); // lamp housing
      const bl = new THREE.Mesh(new THREE.CircleGeometry(0.13, WALKING ? 36 : 10), brakeMat); bl.position.set(rx - 0.115, 1.42, dz); bl.rotation.y = -Math.PI / 2; g.add(bl);
      const tl = new THREE.Mesh(new THREE.SphereGeometry(0.08, 16, 10), tailLensMat); tl.position.set(rx - 0.11, 1.25, dz); g.add(tl); // domed tail lens (lens geometry)
      const am = new THREE.Mesh(new THREE.CircleGeometry(0.035, WALKING ? 24 : 8), amberTram); am.position.set(rx - 0.095, 1.12, dz); am.rotation.y = -Math.PI / 2; g.add(am); // indicator
    }
    box(g, 0.03, 0.15, 0.44, cream, rx - 0.12, 1.02, 0); // number plate
    // lower panel under the lamps: door leaves, hinge blocks, vent slats and the coupler,
    // so the green skirt band is not one flat slab
    box(g, 0.02, 0.56, 0.02, darkTrim, rx - 0.1, 1.28, -0.36); // door leaf edges
    box(g, 0.02, 0.56, 0.02, darkTrim, rx - 0.1, 1.28, 0.36);
    box(g, 0.02, 0.04, 0.7, darkTrim, rx - 0.1, 0.99, 0); // door bottom rail
    for (const dz of [-0.55, 0.55]) box(g, 0.03, 0.09, 0.03, darkTrim, rx - 0.11, 1.26, dz); // hinges
    for (const dz of [-0.62, 0.62]) for (let k = 0; k < 3; k++) box(g, 0.012, 0.02, 0.28, darkTrim, rx - 0.11, 1.1 + k * 0.05, dz); // vent slats
    box(g, 0.12, 0.18, 0.5, darkTrim, rx - 0.06, 0.66, 0); // coupler
    // trolley base with ceramic insulators, pole reaching catenary wire at y = 6.0 m, collector shoe, rope
    box(g, 2.2, 0.08, 0.65, darkTrim, 0.5, 4.46, 0);
    for (const ix of [-0.8, 0.8]) for (const iz of [-0.22, 0.22]) {
      const ins = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.12, 8), cream);
      ins.position.set(0.5 + ix, 4.38, iz); g.add(ins);
    }
    const springBase = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.14, 10), darkTrim);
    springBase.position.set(0.6, 4.54, 0); g.add(springBase);
    const pX0 = 0.6, pY0 = 4.54, pX1 = -1.2, pY1 = 6.0;
    const pDx = pX1 - pX0, pDy = pY1 - pY0, pLen = Math.hypot(pDx, pDy);
    const bow = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.036, pLen, 8), darkTrim);
    bow.position.set(pX0 + pDx / 2, pY0 + pDy / 2, 0);
    bow.rotation.z = Math.atan2(-pDx, pDy);
    g.add(bow);
    // collector fork/shoe touching overhead contact wire (crossing.js y=6.0)
    const shoe = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.24, 8), hub);
    shoe.rotation.x = Math.PI / 2; shoe.position.set(pX1, pY1 - 0.01, 0); g.add(shoe);
    // trailing retriever rope from collector tip to rear roof reel
    const rX0 = pX1, rY0 = pY1 - 0.04, rX1 = -4.9, rY1 = 4.32;
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, Math.hypot(rX1 - rX0, rY1 - rY0), 6), trim);
    rope.position.set((rX0 + rX1) / 2, (rY0 + rY1) / 2, 0);
    rope.rotation.z = Math.atan2(-(rX1 - rX0), rY1 - rY0);
    g.add(rope);
    for (const bx of [-3.6, 3.6]) {
      box(g, 2.4, 0.5, 1.8, darkTrim, bx, 0.33, 0);
      for (const wx of [-0.8, 0.8]) for (const wz of [-0.95, 0.95]) wheel(g, TRAM.wheelR, 0.12, bx + wx, TRAM.wheelR + 0.08, wz, wheels);
    }
    // two-leaf doors on the north (-z, stop/shop) side near the front; leaves slide apart by a3
    // tram cab dash: dark shelf with two dials behind the front glazing
    box(g, 0.16, 0.05, 1.2, darkTrim, L / 2 - 0.3, 1.3, 0); // dash shelf
    for (const dz of [-0.3, 0.3]) {
      const dial = new THREE.Mesh(new THREE.CircleGeometry(0.09, 12), std(0x0a0c0e, { roughness: 0.35 }));
      dial.rotation.y = -Math.PI / 2; dial.position.set(L / 2 - 0.39, 1.42, dz); g.add(dial);
      box(g, 0.008, 0.06, 0.01, cream, L / 2 - 0.385, 1.44, dz).rotation.z = 0.6; // needle
    }
    passenger(L / 2 - 0.1, 1.0, 0, Math.PI / 2, 0.05, 0.01, false, 0);
    const doorMat = std(0x2e5a44, { roughness: 0.5 });
    const doors = [];
    for (const sx of [-1, 1]) {
      const d = box(g, 0.6, 1.5, 0.06, doorMat, 3.6 + sx * 0.3, 1.7, -W / 2 - 0.08);
      d.userData.x0 = 3.6 + sx * 0.3; d.userData.sx = sx; doors.push(d);
    }
    return { g, wheels, brakeMat, doors, plain: { busts: paxMat, panes: [gradMat, ...warmMats, ...saloonMats, signFaceMat], livery: [cream, green, darkTrim, roofMat, hub, trim] } };
  }

  let dressed = null;
  const items = new Map();
  const ensure = (id, kind, variant) => {
    let it = items.get(id);
    if (it && (kind === 'tram' || (it.variant === variant && it.withGlb === (carModels.size > 0)))) return it;
    if (it) group.remove(it.g);
    it = kind === 'tram' ? buildTram() : buildCar(variant, +id.replace(/\D/g, '') || 0);
    it.withGlb = kind === 'tram' || carModels.size > 0;
    if (kind === 'tram' && SHADED) dressed = import('./tram-walk.js').then((m) => m.dressTram(THREE, it)).then(() => { const moving = new Set([...it.wheels, ...it.doors]); it.g.traverse((o) => { if (o.material === it.brakeMat) moving.add(o); }); paintUnder(THREE, it.g, { moving }); for (const w of it.wheels) paintUnder(THREE, w); }).catch((e) => console.warn('tram', e.message)); // on foot: a real saloon (the shots keep the plain one)
    if (WALKING && it.cab) { it.g.remove(it.cab); it.cab = null; } // nobody on foot sits at the wheel
    it.g.name = `traffic.${id}`; group.add(it.g); items.set(id, it);
    return it;
  };
  for (const [id, info] of Object.entries((meta && meta.actors) || {})) if (info.kind === 'tram') ensure(id, 'tram');

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    modelsReady = (async () => {
      const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
      const loader = new GLTFLoader();
      const urls = [...new Set(Object.values(CAR_GLB).map((c) => c.url))];
      await Promise.all(urls.map(async (url) => {
        try {
          carModels.set(url, readModel((await loader.loadAsync(url)).scene));
        } catch (e) { console.warn('vehicle glb', url, e.message); }
      }));
    })();
  }

  return {
    group,
    ready: dressed ? Promise.all([modelsReady, dressed]) : modelsReady,
    apply(stateMap, t = 0, cam = null) {
      const behind = cam?.userData.hidden;
      glassClock.t.value = t; glassClock.wet.value = stateMap.get('weather')?.a[1] ?? 1;
      for (const [id, st] of stateMap) {
        const kind = (meta && meta.actors && meta.actors[id] && meta.actors[id].kind) || st.kind;
        if (kind !== 'car' && kind !== 'tram') continue;
        const it = ensure(id, kind, Math.round(st.a[2]));
        it.g.position.set(st.pos[0], st.pos[1], st.pos[2]);
        if (behind) { // walking: not drawn at all behind a row of houses
          const l = kind === 'tram' ? 6.5 : 4, w = 2, [x, y, z] = st.pos, c = Math.abs(1 - 2 * st.quat[1] ** 2), n = Math.abs(2 * st.quat[1] * st.quat[3]), r = l * c + w * n, q = l * n + w * c; // half its length and width, turned as it stands
          if (!(it.g.visible = !behind(x - r, y - 0.5, z - q, x + r, y + (kind === 'tram' ? 6.6 : 3), z + q))) continue;
        }
        it.g.quaternion.set(st.quat[0], st.quat[1], st.quat[2], st.quat[3]);
        for (const w of it.wheels) {
          w.rotation.z = -st.a[0];
          if (WALKING && kind === 'car') { // the body dips, the wheels stay on the road; the front pair steers
            w.userData.y0 ??= w.position.y; w.position.y = w.userData.y0 - w.position.x * tiltOf(st.quat);
            if (w.position.x > 0) { w.rotation.order = 'YXZ'; w.rotation.y = st.a[3]; }
          }
        }
        // The driver-POV cockpit belongs to an eye inside this car: probe the camera in
        // car-local space and require it inside the cabin volume. From any exterior camera
        // the whole cockpit group is hidden, so no dash/wheel/pillar/header sticks out of a
        // car in a chase or wide shot. No camera (tests, offline views) keeps it visible.
        let inside = !WALKING;
        if (cam && it.cab) {
          _v.copy(cam.position).sub(it.g.position).applyQuaternion(_q.copy(it.g.quaternion).invert());
          const V = VARIANTS[it.variant];
          inside = Math.abs(_v.z) < V.wid * 0.45 && _v.y > 1.25 && _v.y < 1.55 && _v.x > -V.len / 2 && _v.x < V.len / 2;
        }
        if (it.cab) it.cab.visible = inside;
        // Modelled cars: the full body near the camera, the plain one beyond LOD_NEAR, none around an eye in the cockpit.
        if (it.lod) {
          const d = cam ? cam.position.distanceTo(it.g.position) * Math.tan((cam.fov || 50) * Math.PI / 360) : 0, full = d < LOD_NEAR || (WALKING && !SHADED); // the world as a file: all of them in full
          it.lod.near.visible = (!cam || !inside) && full;
          it.lod.far.visible = !!cam && !inside && !full;
        }
        // Headlight pools only while the car is stopped or braking (a1 holds the brake), and
        // never from inside its own cabin: there the pools are under the eye and read as glare.
        if (it.pools) {
          const show = st.a[1] > 0.05 && !inside;
          for (const p of it.pools) p.visible = show;
        }
        it.brakeMat.emissiveIntensity = 0.4 + st.a[1] * 3.6;
        if (it.doors) for (const d of it.doors) d.position.x = d.userData.x0 + d.userData.sx * 0.55 * st.a[3];
      }
    },
  };
}
