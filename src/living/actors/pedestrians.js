// Pedestrians: ~80 seeded walkers with goals (shop door, far side of a crosswalk, alley,
// district edge → respawn), navmesh paths, yuka steering (FollowPath + Separation +
// ObstacleAvoidance vs cars/tram), crosswalk signal obedience and idle/browse stops.
// a-channel: a0 walk phase (rad), a1 speed m/s, a2 umbrella 0|1, a3 variant int.
import { Vehicle, Path, FollowPathBehavior, SeparationBehavior, ObstacleAvoidanceBehavior, GameEntity, Vector3 } from 'yuka';
import { spline } from '../camera/shot.js';

export const HERO_ID = 'ped_hero';
export const HERO_VARIANT = 6; // red umbrella; normal walkers use variants 0..5
const VARIANTS = 6;
const RADIUS = 0.3; // body radius used for colliders, separation and avoidance
const CANOPY_R = 0.55; // umbrella canopy radius; two umbrella peds closer than 2*CANOPY_R overlap canopies
const MIN_SEP = 0.65; // body-to-body centre distance: 2*RADIUS plus air, so walkers never read as merged
const APPROACH_SEP = 0.25; // extra centre distance for a pair closing on each other: limbs swing further ahead than a standing body is wide
const STAND_GAP = 1.1; // centre distance held between a walker and a standing body: a full stride, so a passer never steps into a stander's foot space
const PROP_CLEAR = 0.2; // air kept between a body and a prop's collider radius
// prop collider radius by type id (TYPES order in props.js): cone bin box crate sign sheet
const PROP_R = [0.18, 0.3, 0.25, 0.3, 0.02, 0.12];
const NEIGHBOR_R = 1.2;
const HURRY = 2.0; // speed while still on a crosswalk after the signal turned 'dont'
const STRIDE = 1.4; // metres per full walk cycle (2π of a0)
const ARRIVE = 0.5;
const LOOKAHEAD = 0.8; // stop this far before a crosswalk on 'dont'
const QUEUE_LOOK = 3; // a red crosswalk this close ahead makes peds queue behind waiting ones
const QUEUE_GAP = 0.9;
const LANE = 0.9; // lateral offset of each crossing direction from the zebra centre line, so opposing walkers pass side by side
const LANE_SPREAD = 0.5; // extra lateral spread per walker inside its lane half, so same-direction crossers stagger instead of queuing single file
const LANE_STEP = 0.02; // max lateral drift per step (m) toward the lane, so joining it reads as a walk, not a snap
const STUCK_S = 4;
const MIN_COLLIDER_H = 0.5; // shorter boxes (kerbs, steps) are walk-over
const PHASE_WRAP = Math.PI * 2 * 256; // keeps a0 small for float32 without wrapping every cycle (tape lerp)
const FALLBACK = { shopDoor: [18.4, 0, 53.4], alley: [38, 0, 32], zebra: [14, 0.02, 32] };
const BOUNDS = { x0: -40, x1: 80, z0: 0, z1: 90 };

function inPoly(x, z, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j], xi = a[0], zi = a[1], xj = b[0], zj = b[1];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

// Signal state: live signals system if present, else the district cycle as a pure function of t.
function cycleState(sig, t) {
  const cyc = sig?.cycle;
  if (!cyc?.length) return 'walk';
  const total = cyc.reduce((s, c) => s + c.dur, 0);
  const tt = t + (sig.offset ?? 0);
  let u = ((tt % total) + total) % total;
  for (const c of cyc) { if (u < c.dur) return c.state; u -= c.dur; }
  return cyc[cyc.length - 1].state;
}

export function createSystem({ count = 80 } = {}) {
  const peds = [];
  let district, nav, rng, yrng, crosswalks, colliders, obstacles = [], heroCw = null;
  let anchors, plan = null; // plan: goals, passengers and solids of the live walk (sim/live-plan.js); never set for a tape

  const cwAt = (x, z) => {
    for (let i = 0; i < crosswalks.length; i++) {
      const c = crosswalks[i];
      if (x >= c.x0 && x <= c.x1 && z >= c.z0 && z <= c.z1 && inPoly(x, z, c.polygon)) return i;
    }
    return -1;
  };
  const cwOpen = (sim, i) => {
    const c = crosswalks[i];
    const s = sim.signals?.[c.signalId]?.state ?? cycleState(district.signals?.find((g) => g.id === c.signalId), sim.t);
    return s === 'walk';
  };
  const blocked = (x, z) => {
    for (const b of colliders) if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) return true; // AABB prefilter is enough here
    return false;
  };
  const clamp = (p) => nav.closestPoint(p) ?? p;
  const sample = (fn) => {
    for (let k = 0; k < 20; k++) {
      const p = fn();
      if (p && cwAt(p[0], p[2]) < 0 && !blocked(p[0], p[2])) return p;
    }
    return fn();
  };
  const randomWalkable = () => sample(() => nav.randomPoint(rng));
  const spawnPoint = () => {
    const polys = district.spawns?.pedestrians;
    if (!polys?.length) return randomWalkable();
    return sample(() => {
      const poly = polys[Math.floor(rng() * polys.length)];
      const xs = poly.map((q) => q[0]), zs = poly.map((q) => q[1]);
      const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
      for (let k = 0; k < 10; k++) {
        const x = x0 + rng() * (x1 - x0), z = z0 + rng() * (z1 - z0);
        if (inPoly(x, z, poly)) return clamp([x, 0, z]);
      }
      return clamp([(x0 + x1) / 2, 0, (z0 + z1) / 2]);
    });
  };
  const edgePoint = () => {
    const s = Math.floor(rng() * 4), u = rng();
    const x = s < 2 ? BOUNDS.x0 + u * (BOUNDS.x1 - BOUNDS.x0) : s === 2 ? BOUNDS.x0 : BOUNDS.x1;
    const z = s < 2 ? (s === 0 ? BOUNDS.z0 : BOUNDS.z1) : BOUNDS.z0 + u * (BOUNDS.z1 - BOUNDS.z0);
    return clamp([x, 0, z]);
  };
  const farEnd = (c, x, z) => {
    const [a, b] = c.ends;
    return (a[0] - x) ** 2 + (a[2] - z) ** 2 > (b[0] - x) ** 2 + (b[2] - z) ** 2 ? a : b;
  };

  function setGoal(p, kind, goal) {
    p.goalKind = kind;
    p.goal = goal;
    const from = [p.v.position.x, p.y, p.v.position.z];
    let pts = plan ? plan.path(from, goal, p) : nav.findPath(from, goal);
    if (!pts?.length) pts = [goal];
    p.path.clear();
    for (const q of pts) {
      if ((q[0] - from[0]) ** 2 + (q[2] - from[2]) ** 2 < 0.04 && pts.length > 1) continue;
      p.path.add(new Vector3(q[0], 0, q[2])); // steering is planar; ground y comes from clamp()
    }
    if (!p.path._waypoints.length) p.path.add(new Vector3(goal[0], 0, goal[2]));
    p.mode = 'walk';
    p.stuckT = 0;
  }

  function chooseGoal(p) {
    if (plan) return plan.next(p);
    const x = p.v.position.x, z = p.v.position.z;
    if (p.hero && heroCw) {
      p.heroEnd ^= 1;
      return setGoal(p, 'hero', heroCw.ends[p.heroEnd]);
    }
    const r = rng();
    if (r < 0.2) return setGoal(p, 'shop', anchors.shopDoor);
    if (r < 0.55 && crosswalks.length) return setGoal(p, 'cross', farEnd(crosswalks[Math.floor(rng() * crosswalks.length)], x, z));
    if (r < 0.65) return setGoal(p, 'alley', anchors.alley);
    if (r < 0.85) return setGoal(p, 'edge', edgePoint());
    return setGoal(p, 'wander', randomWalkable());
  }

  function idle(p, t, lo, hi) {
    p.mode = 'idle'; p.face = null;
    p.idleUntil = t + lo + rng() * (hi - lo);
    p.v.velocity.set(0, 0, 0);
  }

  function arrive(sim, p) {
    const t = sim.t;
    if (plan) return plan.arrive(sim, p);
    switch (p.goalKind) {
      case 'hero': {
        // the hero never stands: a goal reached on the far kerb turns it back, and while the crossing is red it paces
        // a short loop up the pavement instead of queuing at the kerb; with no crossing it continues along the pavement
        rng(); // the old idle() drew one number here; keep the stream (and so the rest of the seeded world) unchanged
        const ci = heroCw ? crosswalks.indexOf(heroCw) : -1;
        if (ci >= 0) {
          // crossing along the kerb-to-kerb axis; the pacing loop runs perpendicular to it, up the pavement
          const end = heroCw.ends[p.heroEnd], o = heroCw.ends[p.heroEnd ^ 1];
          const l = Math.hypot(end[0] - o[0], end[2] - o[2]) || 1, ux = (end[0] - o[0]) / l, uz = (end[2] - o[2]) / l;
          const reach = 3.5; // pacing loop extends 1.5..3.5 m up the pavement, clear of the kerb crowd
          if (cwOpen(sim, ci)) {
            // cross back: the next end is the far one; shorten the wait by turning on the kerb
            p.heroEnd ^= 1;
            return setGoal(p, 'hero', heroCw.ends[p.heroEnd]);
          }
          // red: pace up and down the pavement clear of the kerb crowd, turning at each end, so it is never still
          const at = (s) => clamp([end[0] + uz * (1.5 + reach * s), 0, end[2] - ux * (1.5 + reach * s)]);
          const far = at(p.heroPace ? 1 : -1), q = at(p.heroPace ? -1 : 1);
          if (Math.hypot(far[0] - p.v.position.x, far[2] - p.v.position.z) < 0.6) p.heroPace ^= 1; // reached the far end: turn
          return setGoal(p, 'hero', q);
        }
        const v = p.v.velocity, d = Math.hypot(v.x, v.z);
        if (d > 0.05) {
          const ux = v.x / d, uz = v.z / d;
          // smallest turn that lands on open pavement (either side), so the hero keeps walking instead of stalling at a wall
          for (let ang = 0.6; ang < Math.PI; ang += 0.4) {
            for (const sg of [1, -1]) {
              const c = Math.cos(ang), s = Math.sin(ang) * sg;
              const raw = [p.v.position.x + (ux * c - uz * s) * 5, 0, p.v.position.z + (ux * s + uz * c) * 5];
              const q = clamp(raw);
              if (Math.hypot(q[0] - raw[0], q[2] - raw[2]) < 0.5) return setGoal(p, 'hero', q);
            }
          }
        }
        return chooseGoal();
      }
      case 'shop':
        idle(p, t, 4, 12); // window shopping: face the door
        p.v.lookAt(new Vector3(anchors.shopDoor[0], 0, anchors.shopDoor[2]));
        return;
      case 'alley': return idle(p, t, 2, 5);
      case 'edge': return respawn(p);
      default:
        if (rng() < 0.3) return idle(p, t, 1, 4);
        return chooseGoal(p);
    }
  }

  function place(p, q) {
    p.v.position.set(q[0], 0, q[2]);
    p.y = q[1] ?? 0;
    p.v.velocity.set(0, 0, 0);
  }
  function respawn(p) {
    place(p, spawnPoint());
    chooseGoal(p);
  }

  function pushOut(v) {
    for (const b of colliders) {
      const px = v.position.x, pz = v.position.z;
      if (px < b.x0 || px > b.x1 || pz < b.z0 || pz > b.z1) continue;
      const dx = px - b.cx, dz = pz - b.cz;
      let lx = b.c * dx - b.s * dz, lz = b.s * dx + b.c * dz;
      const ox = b.hx + RADIUS - Math.abs(lx), oz = b.hz + RADIUS - Math.abs(lz);
      if (ox <= 0 || oz <= 0) continue;
      if (ox < oz) lx = Math.sign(lx || 1) * (b.hx + RADIUS); else lz = Math.sign(lz || 1) * (b.hz + RADIUS);
      v.position.x = b.cx + b.c * lx + b.s * lz;
      v.position.z = b.cz - b.s * lx + b.c * lz;
    }
    if (plan && plan.solids.sample(v.position.x, v.position.z, near) < RADIUS) { // what is drawn there but has no box
      v.position.x += near.nx * (RADIUS - near.d); v.position.z += near.nz * (RADIUS - near.d);
    }
  }
  // Live: out of a car that stands on the crossing, and along it to its nearer end. Someone who is stuck may squeeze by.
  function roundCars(sim, p, dt) {
    if (p.squeeze > sim.t) return;
    const pos = p.v.position;
    for (const b of boxes) {
      const dx = pos.x - b.x, dz = pos.z - b.z; if (dx * dx + dz * dz > 14) continue;
      let u = b.c * dx - b.s * dz, w = b.s * dx + b.c * dz; const ox = b.hx + 0.25 - Math.abs(u), oz = b.hz + 0.25 - Math.abs(w);
      if (ox <= 0 || oz <= 0) continue;
      if (ox < oz) u += Math.sign(u || 1) * Math.min(ox, 0.05); else { w += Math.sign(w || 1) * Math.min(oz, 0.05); u += Math.sign(u || 1) * 0.8 * dt; }
      const q = clamp([b.x + b.c * u + b.s * w, p.y, b.z - b.s * u + b.c * w]); pos.x = q[0]; pos.z = q[2]; p.y = q[1] ?? p.y;
    }
  }
  const near = { d: 0, nx: 0, nz: 0 };
  // Live only: nobody turns on the spot in one frame.
  function turn(p, dx, dz, dt, rate = 5) {
    if (dx * dx + dz * dz < 1e-8) return;
    const to = Math.atan2(dx, dz); p.yaw ??= to;
    let d = (to - p.yaw) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; else if (d < -Math.PI) d += Math.PI * 2;
    p.yaw += Math.max(-rate * dt, Math.min(rate * dt, d));
    p.v.rotation.set(0, Math.sin(p.yaw / 2), 0, Math.cos(p.yaw / 2));
  }

  // Cars/tram as yuka obstacles, refreshed each step from the traffic system's snapshot.
  const boxes = []; // live: the cars, as boxes nobody walks through
  function refreshObstacles(sim) {
    let n = 0; boxes.length = 0;
    const put = (x, z, r) => {
      const o = obstacles[n] ?? (obstacles[n] = new GameEntity());
      o.position.set(x, 0, z);
      o.boundingRadius = r;
      n++;
    };
    for (const sys of sim.systems ?? []) {
      if (!sys.kinds?.some((k) => k === 'car' || k === 'tram')) continue;
      for (const s of sys.snapshot(sim)) {
        if (s.kind === 'car') {
          put(s.pos[0], s.pos[2], 2.2);
          if (plan && s.pos[1] > -1) { const [, qy, , qw] = s.quat, bus = Math.round(s.a[2]) === 1; boxes.push({ x: s.pos[0], z: s.pos[2], c: 1 - 2 * qy * qy, s: 2 * qw * qy, hx: bus ? 3.1 : 2.35, hz: bus ? 1.03 : 0.9 }); }
        }
        else if (s.kind === 'tram') {
          // tram is long: spheres along its heading (local +z rotated by quat)
          const [qx, qy, qz, qw] = s.quat;
          const fx = 2 * (qx * qz + qw * qy), fz = 1 - 2 * (qx * qx + qy * qy);
          for (let k = -2; k <= 2; k++) put(s.pos[0] + fx * k * 3.2, s.pos[2] + fz * k * 3.2, 1.8);
        }
      }
    }
    if (sim.visitor) put(sim.visitor[0], sim.visitor[2], 0.45); // the person exploring the world (sim/live.js)
    obstacles.length = n;
  }

  function init(sim, dist) {
    plan = sim.live ?? null;
    plan?.bind({ peds, setGoal, idle: (p, lo, hi) => idle(p, sim.t, lo, hi), turn }, sim.systems.find((s) => s.name === 'traffic')?.tram ?? null);
    district = dist ?? sim.district;
    nav = sim.navmesh ?? district?.navmesh;
    peds.length = 0;
    if (!nav) { console.warn('pedestrians: no district navmesh, emitting no peds'); return; } // record.mjs may run before the district lane lands
    rng = sim.rng('pedestrians');
    yrng = sim.rng('pedestrians.yuka');
    anchors = {
      shopDoor: district.anchors?.shopDoor ?? district.anchors?.wingkeeDoor ?? FALLBACK.shopDoor,
      alley: district.anchors?.alley ?? district.anchors?.alleyGap ?? FALLBACK.alley,
      zebra: district.anchors?.zebra ?? district.anchors?.crossing ?? FALLBACK.zebra,
    };
    anchors.shopDoor = clamp(anchors.shopDoor);
    anchors.alley = clamp(anchors.alley);
    colliders = (district.colliders ?? [])
      .filter((b) => b.type === 'box' && b.half[1] * 2 >= MIN_COLLIDER_H && b.center[1] - b.half[1] < 1.8)
      .map((b) => {
        const r = Math.hypot(b.half[0], b.half[2]) + RADIUS, rot = b.rotY ?? 0;
        return { cx: b.center[0], cz: b.center[2], hx: b.half[0], hz: b.half[2], c: Math.cos(rot), s: Math.sin(rot),
          x0: b.center[0] - r, x1: b.center[0] + r, z0: b.center[2] - r, z1: b.center[2] + r };
      });
    crosswalks = (district.crosswalks ?? []).map((c) => {
      const xs = c.polygon.map((q) => q[0]), zs = c.polygon.map((q) => q[1]);
      const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      // walking axis = longer bbox side; ends stand just off the polygon on the kerb
      const alongX = x1 - x0 > z1 - z0, h = (alongX ? x1 - x0 : z1 - z0) / 2 + 1.2;
      const ends = alongX ? [[cx - h, 0, cz], [cx + h, 0, cz]] : [[cx, 0, cz - h], [cx, 0, cz + h]];
      return { ...c, x0, x1, z0, z1, cx, cz, ends: ends.map(clamp) };
    });
    heroCw = crosswalks.reduce((best, c) => {
      const d = (c.cx - anchors.zebra[0]) ** 2 + (c.cz - anchors.zebra[2]) ** 2;
      return !best || d < best.d ? { c, d } : best;
    }, null)?.c ?? null;

    const origRandom = Math.random;
    Math.random = yrng; // yuka's MathUtils/uuid use Math.random; keep them on a seeded stream
    try {
      for (let i = 0, n = plan?.count ?? count; i < n; i++) {
        const hero = i === 0;
        const v = new Vehicle();
        v.boundingRadius = RADIUS;
        v.maxForce = 8;
        const path = new Path();
        const follow = new FollowPathBehavior(path, 0.6);
        follow._arrive.deceleration = 0.6; // default 3 crawls the last ~4 m; peds should walk up to the goal
        const avoid = new ObstacleAvoidanceBehavior(obstacles);
        avoid.dBoxMinLength = 2.5;
        avoid.weight = 3;
        const sep = new SeparationBehavior();
        sep.weight = 0.6;
        v.steering.add(avoid).add(sep).add(follow); // priority order (yuka truncates by maxForce)
        const p = {
          id: hero ? HERO_ID : `ped_${String(i).padStart(3, '0')}`, hero, v, path, sep, waitCw: -1,
          speed: 1.1 + rng() * 0.4,
          umbrella: hero || rng() < 0.3 ? 1 : 0,
          variant: hero ? HERO_VARIANT : Math.floor(rng() * VARIANTS),
          phase: rng() * Math.PI * 2, actual: 0, y: 0, mode: 'walk', idleUntil: 0, stuckT: 0, heroEnd: 0, heroPace: 0,
          goalKind: 'wander', goal: null,
        };
        v.ped = p;
        peds.push(p);
        if (hero && heroCw) place(p, heroCw.ends[0]); else place(p, plan ? plan.start() : randomWalkable());
        pushOut(v);
        chooseGoal(p);
        if (!hero && rng() < 0.15) idle(p, sim.t, 0, 4);
      }
    } finally {
      Math.random = origRandom;
    }
  }

  // The live walk: the same neighbours as below, and the pairs that can touch within this step, without reading every position twice.
  const X = [], Z = [];
  function closeOnes(r2) {
    for (let i = 0; i < peds.length; i++) { const q = peds[i].v.position; X[i] = q.x; Z[i] = q.z; peds[i].pairs = []; }
    for (let i = 0; i < peds.length; i++) for (let j = i + 1; j < peds.length; j++) {
      const dx = X[i] - X[j]; if (dx > 1.8 || dx < -1.8) continue;
      const d2 = dx * dx + (Z[i] - Z[j]) ** 2; if (d2 > 3.24) continue;
      peds[i].pairs.push(peds[j]);
      if (d2 < r2) { peds[i].v.neighbors.push(peds[j].v); peds[j].v.neighbors.push(peds[i].v); }
    }
  }

  function step(sim, dt) {
    if (!peds.length) return;
    const origRandom = Math.random;
    Math.random = yrng;
    try {
      refreshObstacles(sim);
      // neighbours for separation: O(n²) is ~6k checks/step at 80 peds, cheaper than a grid's bookkeeping
      const r2 = NEIGHBOR_R * NEIGHBOR_R;
      for (const p of peds) p.v.neighbors.length = 0;
      if (plan) closeOnes(r2);
      else for (let i = 0; i < peds.length; i++) {
        const a = peds[i].v.position;
        for (let j = i + 1; j < peds.length; j++) {
          const b = peds[j].v.position;
          if ((a.x - b.x) ** 2 + (a.z - b.z) ** 2 < r2) { peds[i].v.neighbors.push(peds[j].v); peds[j].v.neighbors.push(peds[i].v); }
        }
      }
      const props = sim.byKind ? sim.byKind('prop') : [];
      if (plan) props.push(...plan.bodies(sim));
      if (plan) for (const p of peds) { p.x0 = p.v.position.x; p.z0 = p.v.position.z; }
      if (plan) for (const p of peds) { // the few things within reach this step
        const { x, z } = p.v.position; p.props = p.off ? [] : props.filter((q) => (q.pos[0] - x) ** 2 + (q.pos[2] - z) ** 2 < 2.5);
      }
      resolveCrowd(sim, props);
      for (const p of peds) stepPed(sim, p, dt);
      resolveCrowd(sim, props); // steering and clamps can re-enter a resolved pair; settle after the step too
      if (plan) for (const p of peds) { // nobody is shoved aside faster than they could hop
        const pos = p.v.position, dx = pos.x - p.x0, dz = pos.z - p.z0, d = Math.hypot(dx, dz), most = 3.2 * dt;
        if (d > most && d < 3) { pos.x = p.x0 + dx * most / d; pos.z = p.z0 + dz * most / d; }
      }
    } finally {
      Math.random = origRandom;
    }
  }

  // SeparationBehavior only pushes by 1/d, so peds settle ~0.4 m apart and read as merged, and
  // canopies (0.55 m) interpenetrate. Resolve every pair and prop contact hard around the step.
  // A group crossing together: each keeps a set offset from the walker it is with, so they move as one.
  function stepEscort(sim, p, dt) {
    const { of: lead, off, until } = p.escort;
    if (sim.t >= until) { p.escort = null; chooseGoal(p); return false; }
    const pos = p.v.position, px = pos.x, pz = pos.z;
    const q = clamp([lead.v.position.x + off[0], lead.y, lead.v.position.z + off[1]]);
    pos.x = q[0]; pos.z = q[2]; p.y = q[1] ?? lead.y;
    pushOut(p.v);
    p.v.velocity.copy(lead.v.velocity);
    p.v.rotation.copy(lead.v.rotation);
    p.actual = Math.hypot(pos.x - px, pos.z - pz) / dt;
    if (p.actual > 3) p.actual = lead.actual; // first step: it was placed, not walked
    p.phase = (p.phase + (p.actual * dt * Math.PI * 2) / STRIDE) % PHASE_WRAP;
    return true;
  }

  // Two streams through each other on one crossing: each walker comes along the pavement, turns the corner and keeps a line
  // of its own over the road, as a pure function of time: at z when t = at, dir +1 | -1 along z. wait: stands until then.
  const PAVE = { 1: 23.6, [-1]: 40.4 }, ROOM = 1.24, REACH = 2.6; // where each stream turns; canopy to canopy; how early they give way
  const wave = (p, k) => Math.sin(k + p.stream.n * 2.399); // small differences between people, so no two walk in step
  function along(w, t) { // metres past z, signed by dir; a waiting walker sets off over the first second
    if (w.wait === undefined) return w.speed * (t - w.at);
    const u = t - w.wait, ease = 0.95, go = (v) => (v <= 0 ? 0 : v < ease ? (v * v) / (2 * ease) : v - ease / 2);
    return w.speed * (go(u) - go(w.at - w.wait)) - Math.max(0, w.speed * (w.come - t)); // come: when it arrived where it waits
  }
  function streamAt(p, t) {
    const w = p.stream, line = PAVE[w.dir] - w.dir * w.row;
    const go = along(w, t), x = w.x + ((w.drift ?? 0) * go) / w.speed; // drift: m/s sideways, for one who crosses at a slant
    const z = w.z + w.dir * go + (w.wait === undefined ? 0.06 * wave(p, t * 0.9) : 0), short = (line - z) * w.dir;
    const at = short > 0 ? [x + w.side * short, line] : [x, z];
    if (w.sway) { const [dx, dz] = spline(w.sway, t, 'off'); at[0] += dx; at[1] += dz; }
    return at;
  }
  function stepStream(sim, p, dt) {
    const w = p.stream, pos = p.v.position, px = pos.x, pz = pos.z, t = sim.t;
    let [x, z] = streamAt(p, t), left = 0, right = 0;
    if (t >= w.until || (PAVE[-w.dir] + w.dir * 0.4 - z) * w.dir < 0) { p.stream = null; chooseGoal(p); return false; }
    // give way: both step aside by half of what is missing, smoothly, as they come up to each other
    for (const o of peds) {
      if (!o.stream || o.stream.dir === w.dir) continue;
      const [ox, oz] = streamAt(o, t), dx = x - ox, near = 1 - ((z - oz) / REACH) ** 2;
      if (near <= 0 || Math.abs(dx) >= ROOM) continue;
      const push = (ROOM - Math.abs(dx)) * Math.min(1, near * 1.35) ** 2 * (w.lead ? 0 : o.stream.lead ? 1 : 0.5);
      if (dx >= 0) right = Math.max(right, push); else left = Math.max(left, push);
    }
    x += right - left;
    pos.set(x, 0, z); p.y = z > 26 && z < 38 ? 0 : 0.15;
    const dx = x - px, dz = z - pz, d = Math.hypot(dx, dz), placed = d > 1;
    p.actual = placed ? w.speed : d / dt;
    p.v.velocity.set(placed ? 0 : dx / dt, 0, placed ? w.dir * w.speed : dz / dt);
    if (p.actual > 0.15) turn(p, p.v.velocity.x, p.v.velocity.z, placed ? 10 : dt, 4);
    p.phase = (p.phase + (p.actual * dt * Math.PI * 2) / STRIDE) % PHASE_WRAP;
    return true;
  }

  function resolveCrowd(sim, props) {
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < peds.length; i++) {
        const a = peds[i];
        if (a.off) continue; // live: getting on or off the tram, or riding it
        for (let j = plan ? 0 : i + 1; j < (plan ? a.pairs.length : peds.length); j++) {
          const b = plan ? a.pairs[j] : peds[j];
          if (b.off) continue;
          if ((a.escort && (b.escort || b.hero)) || (b.escort && a.hero)) continue; // the group holds its own spacing
          if (a.stream && b.stream) continue; // these give way by themselves
          if (a.party && a.party === b.party) continue; // live: people out together, likewise
          // canopies only clash umbrella-to-umbrella; an umbrella beside a body keeps a canopy radius
          let gap = a.umbrella && b.umbrella ? CANOPY_R * 2 : a.umbrella || b.umbrella ? CANOPY_R + RADIUS : MIN_SEP;
          let dx = b.v.position.x - a.v.position.x, dz = b.v.position.z - a.v.position.z;
          if (dx * dx + dz * dz > 1.44) continue; // no gap below is wider than 1.1 m: skip the costly questions for far pairs
          const d = Math.hypot(dx, dz);
          // closing pair ((b - a) shrinking): swinging limbs reach into each other, so hold them further apart
          const closing = (a.v.velocity.x - b.v.velocity.x) * dx + (a.v.velocity.z - b.v.velocity.z) * dz > 0;
          if (!a.umbrella && !b.umbrella && closing && d < gap + APPROACH_SEP) gap += APPROACH_SEP;
          // walker beside a standing body: hold a stride, and let the stander slide aside rather than the walker stop dead
          const aStill = a.mode === 'idle' || a.waitCw >= 0, bStill = b.mode === 'idle' || b.waitCw >= 0; // standing: browsing, or waiting at a kerb
          // only a ped standing OFF a crosswalk yields: on one, everyone is mid-crossing and the signal rules them
          const aCw = cwAt(a.v.position.x, a.v.position.z), bCw = cwAt(b.v.position.x, b.v.position.z);
          const stand = aStill !== bStill && d < STAND_GAP && (aStill ? aCw < 0 : bCw < 0);
          if (stand) gap = Math.max(gap, STAND_GAP);
          // two walkers on one crossing: hold a stride so a queue never merges into one body (the hero
          // lane stays its own person wide). A path heading flips sign once its waypoint is passed, so a
          // converging pair also reads as head-on: keep the stride when either heading points at the other.
          const heading = (p) => { const g = p.path.current(); return [g.x - p.v.position.x, g.z - p.v.position.z]; };
          const ha = heading(a), hb = heading(b);
          const meet = ha[0] * (b.v.position.x - a.v.position.x) + ha[1] * (b.v.position.z - a.v.position.z) > 0
            && hb[0] * (a.v.position.x - b.v.position.x) + hb[1] * (a.v.position.z - b.v.position.z) > 0;
          const follow = !stand && !aStill && !bStill && aCw >= 0 && aCw === bCw && d < STAND_GAP
            && (ha[0] * hb[0] + ha[1] * hb[1] > 0 || meet);
          if (follow) gap = Math.max(gap, STAND_GAP);
          if (a.squeeze > sim.t || b.squeeze > sim.t) gap = 0.5; // live: past each other in a narrow place, instead of facing off
          if (d >= gap) continue;
          if (d < 1e-4) { dx = 1; dz = 0; } else { dx /= d; dz /= d; }
          const push = (gap - Math.max(d, 1e-4)) / 2;
          // a ped hurrying off a red crosswalk squeezes past the kerb crowd (same as sep.active): the crowd takes the whole push
          const hA = clearRed(sim, a), hB = clearRed(sim, b);
          if (hA !== hB) { shift(sim, hA ? b : a, hA ? dx * 2 * push : -dx * 2 * push, hA ? dz * 2 * push : -dz * 2 * push); continue; }
          // the stander yields 3/4 of the gap: it has nowhere to walk back to, the walker has a path to keep
          const wa = a.escort || a.stream ? 0 : b.escort || b.stream ? 1 : stand ? (aStill ? 0.75 : 0.25) : 0.5;
          shift(sim, a, -dx * push * 2 * wa, -dz * push * 2 * wa);
          shift(sim, b, dx * push * 2 * (1 - wa), dz * push * 2 * (1 - wa));
        }
        if (a.stream) continue;
        for (const q of plan ? a.props : props) { // static furniture: move the ped, never the physics prop
          if (q.pos[1] > 1.5) continue; // hanging signs and awnings pass overhead
          const r = a.squeeze > sim.t && q.pos[1] !== 0 ? 0.4 : RADIUS + (PROP_R[q.a[0]] ?? 0.2) + PROP_CLEAR; // 0: a person or cart of the live walk
          let dx = a.v.position.x - q.pos[0], dz = a.v.position.z - q.pos[2];
          const d = Math.hypot(dx, dz);
          if (d >= r) continue;
          if (d < 1e-4) { dx = 1; dz = 0; } else { dx /= d; dz /= d; }
          const { x, z } = a.v.position, w = r - d;
          shift(sim, a, dx * w, dz * w);
          if (plan && q.pos[1] === 0 && a.v.position.x === x && a.v.position.z === z) { // a red crossing behind them: step sideways instead
            const k = dz * a.v.velocity.x - dx * a.v.velocity.z > 0 ? 1 : -1, m = Math.min(0.05, w);
            shift(sim, a, k * dz * m, -k * dx * m);
            if (a.v.position.x === x && a.v.position.z === z) shift(sim, a, -k * dz * m, k * dx * m);
          }
        }
      }
    }
  }

  // Still on a crosswalk after the signal turned 'dont': hurrying to clear it.
  const clearRed = (sim, p) => { const cw = cwAt(p.v.position.x, p.v.position.z); return cw >= 0 && !cwOpen(sim, cw); };

  // Move one ped by (mx, mz), then keep it walkable and off a red crosswalk (undo when it lands there).
  function shift(sim, p, mx, mz) {
    if (p.stream) return; // keeps its line
    const ox = p.v.position.x, oz = p.v.position.z, oy = p.y, wasCw = cwAt(ox, oz);
    p.v.position.x = ox + mx;
    p.v.position.z = oz + mz;
    const q = clamp([p.v.position.x, oy, p.v.position.z]);
    p.v.position.x = q[0]; p.v.position.z = q[2]; p.y = q[1] ?? oy;
    pushOut(p.v);
    const cw = cwAt(p.v.position.x, p.v.position.z);
    // a ped already clearing this crosswalk keeps its push; only a push ONTO a red one is undone
    if (cw >= 0 && cw !== wasCw && !cwOpen(sim, cw)) { p.v.position.x = ox; p.v.position.z = oz; }
  }

  // Live: someone out with somebody. sim/live-plan.js says where they would like to be; the same ground, walls and red lights hold them.
  function stepBeside(sim, p, dt) {
    const pos = p.v.position, px = pos.x, pz = pos.z, was = cwAt(px, pz);
    plan.beside(sim, p, dt);
    const q = clamp([pos.x, p.y, pos.z]); pos.x = q[0]; pos.z = q[2]; p.y = q[1] ?? p.y;
    pushOut(p.v); roundCars(sim, p, dt);
    if (was < 0) { const now = cwAt(pos.x, pos.z); if (now >= 0 && !cwOpen(sim, now)) { pos.x = px; pos.z = pz; p.v.velocity.set(0, 0, 0); } }
    p.actual = Math.hypot(pos.x - px, pos.z - pz) / dt;
    p.phase = (p.phase + (p.actual * dt * Math.PI * 2) / STRIDE) % PHASE_WRAP;
  }

  function stepPed(sim, p, dt) {
    const v = p.v, pos = v.position;
    if (p.escort && stepEscort(sim, p, dt)) return;
    if (p.stream && stepStream(sim, p, dt)) return;
    if (p.off) return plan.stepOff(sim, p, dt);
    if (p.lead) return stepBeside(sim, p, dt);
    p.actual = 0;
    if (p.mode === 'idle') {
      if (p.face) turn(p, p.face[0] - v.position.x, p.face[1] - v.position.z, dt, 2.5);
      if (sim.t >= p.idleUntil) chooseGoal(p);
      return;
    }
    const tgt = p.path.current();
    if (p.path.finished() && (tgt.x - pos.x) ** 2 + (tgt.z - pos.z) ** 2 < ARRIVE * ARRIVE) return arrive(sim, p);

    const px = pos.x, pz = pos.z, py = p.y;
    const onCw = cwAt(px, pz);
    p.waitCw = -1;
    if (onCw < 0) {
      const dx = tgt.x - px, dz = tgt.z - pz, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d;
      const ahead = cwAt(px + ux * LOOKAHEAD, pz + uz * LOOKAHEAD);
      let wait = ahead >= 0 && !cwOpen(sim, ahead) ? ahead : -1; // at the kerb
      if (wait < 0) {
        // queue behind someone already waiting for the same red crosswalk instead of shoving into them
        const far = cwAt(px + ux * QUEUE_LOOK, pz + uz * QUEUE_LOOK);
        if (far >= 0 && !cwOpen(sim, far)) {
          for (const nv of v.neighbors) {
            const ox = nv.position.x - px, oz = nv.position.z - pz;
            if (nv.ped.waitCw === far && ox * ux + oz * uz > 0.2 && ox * ox + oz * oz < QUEUE_GAP * QUEUE_GAP) { wait = far; break; }
          }
        }
      }
      // the hero's own arrive() paces the kerb while a crossing is red, so never hold it here
      if (wait >= 0 && (!p.hero || plan)) { p.waitCw = wait; v.velocity.set(0, 0, 0); p.stuckT = 0; return; }
    }
    const hurry = onCw >= 0 && !cwOpen(sim, onCw);
    v.maxSpeed = hurry ? HURRY : p.speed;
    p.sep.active = !hurry && !(p.squeeze > sim.t); // clearing a red crosswalk: squeeze past the kerb crowd instead of being held back
    v.update(dt);
    if (plan) turn(p, v.velocity.x, v.velocity.z, dt);
    pos.y = 0;
    const q = clamp([pos.x, py, pos.z]);
    pos.x = q[0]; pos.z = q[2]; p.y = q[1] ?? py;
    pushOut(v);
    if (onCw < 0) {
      const now = cwAt(pos.x, pos.z);
      if (now >= 0 && !cwOpen(sim, now)) { pos.set(px, 0, pz); p.y = py; v.velocity.set(0, 0, 0); return; } // pushed onto a red crosswalk: undo
    }
    p.actual = Math.hypot(pos.x - px, pos.z - pz) / dt;
    p.phase = (p.phase + (p.actual * dt * Math.PI * 2) / STRIDE) % PHASE_WRAP;
    p.stuckT = p.actual < 0.15 ? p.stuckT + dt : 0;
    if (plan) { if (plan.stuck(sim, p)) chooseGoal(p); } else if (p.stuckT > STUCK_S) p.hero ? setGoal(p, 'hero', p.goal) : chooseGoal(p);
    keepLane(sim, p, onCw, tgt);
    if (plan) { roundCars(sim, p, dt); const w = plan.giveWay(sim, p, dt); if (w) shift(sim, p, w[0], w[1]); }
  }

  // Two-way foot traffic on one zebra: each direction drifts to its own side of the centre line.
  // Runs after the gait update so the lateral drift never counts as forward speed.
  function keepLane(sim, p, cw, tgt) {
    if (cw < 0 || !cwOpen(sim, cw)) return; // red clearance: hurry straight across
    const c = crosswalks[cw], alongX = c.x1 - c.x0 > c.z1 - c.z0; // walking axis = long bbox side
    const pos = p.v.position, dir = alongX ? tgt.x - pos.x : tgt.z - pos.z;
    const centre = alongX ? c.cz : c.cx, lat = alongX ? pos.z : pos.x;
    let side = dir >= 0 ? 1 : -1;
    if (!p.hero && p.variant === 5) {
      const h = peds[0], hp = h.v.position;
      // maroon-coat walker near the hero on this crossing: take the other lane, so it never walks through it
      if (cwAt(hp.x, hp.z) === cw && Math.hypot(hp.x - pos.x, hp.z - pos.z) < 6) {
        const hgt = h.path.current(), hd = alongX ? hgt.x - hp.x : hgt.z - hp.z;
        if (Math.sign(hd) === Math.sign(dir)) side = -side;
      }
    }
    // stagger within the lane by a stable per-walker offset (the hero keeps the lane's inner edge), so
    // same-direction crossers walk abreast instead of queuing single file at the separation floor
    let h = 0;
    for (const id of p.id) h = Math.imul(h ^ id.charCodeAt(0), 16777619);
    const spread = p.hero ? 0 : ((h >>> 0) / 4294967296) * LANE_SPREAD;
    const want = centre + side * (LANE + spread) - lat;
    const d = Math.max(-LANE_STEP, Math.min(LANE_STEP, want));
    if (Math.abs(d) > 1e-4) shift(sim, p, alongX ? 0 : d, alongX ? d : 0);
  }

  function snapshot() {
    return peds.map((p) => {
      const r = p.v.rotation;
      return { id: p.id, kind: 'ped', pos: [p.v.position.x, p.y, p.v.position.z], quat: [r.x, r.y, r.z, r.w], a: [p.phase, p.actual, p.umbrella, p.variant] };
    });
  }

  // Director hooks: goals/placement are requests; steering and the crowd still resolve the outcome.
  const byId = (id) => peds.find((q) => q.id === id);
  const hooks = {
    setGoal: (id, pt, kind = 'wander') => { const p = byId(id); if (p) setGoal(p, kind, clamp(pt)); return !!p; },
    place: (id, pt, umbrella, speed) => {
      const p = byId(id);
      if (p) {
        if (umbrella !== undefined) p.umbrella = Number(umbrella);
        if (speed !== undefined) p.speed = speed; // story walkers can keep pace with each other
        place(p, clamp(pt));
        pushOut(p.v);
      }
      return !!p;
    },
    escort: (id, leadId, off, until = Infinity, look) => {
      const p = byId(id), lead = byId(leadId);
      if (p && lead) p.escort = { of: lead, off, until };
      if (p && look !== undefined) p.variant = look; // coat and umbrella colour
      return !!(p && lead);
    },
    // one of two streams on the crossing, see stepStream
    stream: (id, w, look) => {
      const p = byId(id);
      if (!p || plan) return false; // the live walk: they find their own way, round cars, posts and the visitor
      if (look !== undefined) p.variant = look;
      p.umbrella = 1;
      p.stream = { row: 0, side: w.x < 14 ? -1 : 1, until: Infinity, ...w, n: peds.indexOf(p) };
      if (w.sway) p.stream.sway = w.sway.map(([t, dx, dz]) => ({ t, off: [dx, dz] })); // [t, x, z]: metres off the straight line at time t, held before and after
      p.goalKind = 'stream'; p.waitCw = -1; p.mode = 'walk';
      const [x, z] = streamAt(p, 0); place(p, [x, z > 26 && z < 38 ? 0 : 0.15, z]);
      return true;
    },
    // last n non-hero ids: stable pool the director draws passengers from
    pool: (n) => peds.filter((q) => !q.hero).slice(-n).map((q) => q.id),
  };
  return { name: 'pedestrians', kinds: ['ped'], init, step, snapshot, ...hooks };
}
export default createSystem;

// ---------- view ----------
// Low-poly procedural humans as one InstancedMesh per body part; pose purely from tape state.

const HEAD_R = { x: 0.105, y: 0.1155, z: 0.0998 }; // head ellipsoid radii; hair/hat shells sit outside it
const SHOULDER_X = 0.178; // arm pivot x inside the torso shoulder (0.19), so the upper arm emerges smoothly with no protruding cap
const SHOULDER_Y = 1.39; // arm pivot y: keeps the round cap flush with the sloped torso shoulder line
const NECK_R = 0.085; // collar radius at the shoulders; head is 0.105, so the neck reads just under it
const RIBS = 8;

// Canopy profile: a rounded dome, apex +0.14 and rim -0.10 about the instance origin.
const domeY = (r) => -0.10 + 0.24 * Math.pow(Math.max(0, 1 - (r / CANOPY_R) ** 2), 0.8);

// Eight cloth panels, smooth inside a panel and creased on the ribs; the rim dips and draws in between ribs.
function domeCanopy(THREE) {
  const RINGS = 6, SUB = 4, pos = [], nrm = [], idx = [];
  const at = (a, rr, f) => {
    const s = Math.sin(Math.PI * f), tip = Math.pow(Math.abs(2 * f - 1), 6) * 0.035, r = CANOPY_R * rr * (1 - (0.062 * s - tip) * rr ** 3);   // scalloped rim, points at the rib tips
    return [r * Math.sin(a), domeY(CANOPY_R * rr) - 0.048 * s * rr * rr, r * Math.cos(a)];               // cloth sags between the ribs
  };
  for (let k = 0; k < RIBS; k++) {
    const g = new THREE.BufferGeometry(), v = [], tri = [];
    for (let i = 0; i <= RINGS; i++) for (let j = 0; j <= SUB; j++) {
      const f = j / SUB;
      v.push(...at(((k + f) * 2 * Math.PI) / RIBS, i / RINGS, f));
    }
    for (let i = 0; i < RINGS; i++) for (let j = 0; j < SUB; j++) {
      const a = i * (SUB + 1) + j, b = a + SUB + 1;
      tri.push(a, b, b + 1);
      if (i > 0) tri.push(a, b + 1, a + 1);
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(tri); g.computeVertexNormals();
    const base = pos.length / 3;
    pos.push(...v); nrm.push(...g.attributes.normal.array); for (const t of tri) idx.push(base + t);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setIndex(idx);
  return g;
}

// One rib along +x lying just on the cloth: the dark seam between two panels, with its slice of the ferrule cap.
function canopyRib(THREE) {
  const N = 7, pos = [], idx = [], CAP = 0.017, W = Math.tan(Math.PI / RIBS);
  for (let i = 0; i <= N; i++) {
    const x = (CANOPY_R * 1.015 * i) / N, y = domeY(Math.min(x, CANOPY_R)) + 0.005, w = 0.0024;
    pos.push(x, y, -w, x, y, w);
    if (i) { const b = 2 * i; idx.push(b - 2, b - 1, b + 1, b - 2, b + 1, b); }
  }
  const b = pos.length / 3, top = domeY(0) + 0.014;
  pos.push(0, top + 0.006, 0, CAP, top, CAP * W, CAP, top, -CAP * W);
  idx.push(b, b + 1, b + 2);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
const VIEW_SEP = 0.92; // drawn bodies never stand closer than this, whatever the tape says
const COAT = [0x2b3a55, 0x5a3d2b, 0x3c4a3a, 0x6b6f74, 0x1f1f24, 0x7a2f3a, 0x23262e];
const PANTS = [0x22252b, 0x34302a, 0x1b2430, 0x3d3f44, 0x2a2a2a, 0x2c2420, 0x1a1a1f];
const SKIN = [0xe0b89a, 0xc69575, 0x8d5a3c, 0xf0cfb4, 0xa8714f, 0xd9a984, 0xe3bfa3];
// cream, maroon, blue-grey, clear vinyl, charcoal, teal; the last is the red one
const UMBRELLA = [0x9d8c70, 0x613a44, 0x3c4350, 0x868e8a, 0x35343a, 0x2b4c4e, 0xcf1810];
const HAIR = [0x1a1410, 0x2a1d12, 0x101014, 0x3a2a1a, 0x1f1a16, 0x14100e, 0x241a14];
const HAT = [0x1d1a17, 0x2b2b30, 0x3a2f26, 0x14161a, 0x24211c, 0x30241e, 0x191a1f];
export function createView(THREE, district, tapeMeta) {
  const ids = Object.entries(tapeMeta?.actors ?? {}).filter(([, m]) => m.kind === 'ped').map(([id]) => id).sort();
  const n = Math.max(ids.length, 1);
  const group = new THREE.Group();
  group.name = 'pedestrians';
  const headShell = (ws, hs, arc = 0.5) => new THREE.SphereGeometry(1, ws, hs, 0, Math.PI * 2, 0, Math.PI * arc).scale(HEAD_R.x * 1.1, HEAD_R.y * 1.1, HEAD_R.z * 1.1);
  // limb from the pivot down to -len with round ends of radius r0/r1: neighbours share a radius at the shared
  // pivot, so elbows and knees stay closed at every bend without separate joint balls
  const limb = (r0, r1, len) => {
    const arc = (r, y, from) => Array.from({ length: 5 }, (_, i) => {
      const a = from + (i / 4) * (Math.PI / 2);
      return new THREE.Vector2(Math.max(1e-4, r * Math.cos(a)), y + r * Math.sin(a));
    });
    return new THREE.LatheGeometry([...arc(r1, -len, -Math.PI / 2), ...arc(r0, 0, 0)], 10);
  };
  const headGeo = new THREE.SphereGeometry(HEAD_R.x, 8, 6).scale(1, HEAD_R.y / HEAD_R.x, HEAD_R.z / HEAD_R.x); // round head, slightly egg-shaped
  // face features seated on the faceted head: each patch's z is the head surface (ray hit) + 3 mm, so no point
  // floats or sinks. Two eyes and a mouth read as a face at close range, where one bar read as a blindfold.
  const seatedBar = () => {
    const ray = new THREE.Raycaster(), skull = new THREE.Mesh(headGeo);
    const seat = (cx, cy, w, h, rows = 1) => {
      const g = new THREE.PlaneGeometry(w, h, 1, rows).toNonIndexed(), pos = g.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        ray.set(new THREE.Vector3(pos.getX(i) + cx, pos.getY(i) + cy, 1), new THREE.Vector3(0, 0, -1));
        pos.setZ(i, ray.intersectObject(skull)[0].point.z + 0.003);
      }
      for (let i = 0; i < pos.count; i++) pos.setXY(i, pos.getX(i) + cx, pos.getY(i) + cy);
      return g;
    };
    const patches = [seat(-0.034, 0.012, 0.024, 0.009), seat(0.034, 0.012, 0.024, 0.009), seat(0, -0.034, 0.032, 0.006)];
    const out = new THREE.BufferGeometry();
    for (const k of ['position', 'normal', 'uv']) {
      const n = patches.reduce((a, g) => a + g.attributes[k].array.length, 0);
      const arr = new Float32Array(n); let off = 0;
      for (const g of patches) { arr.set(g.attributes[k].array, off); off += g.attributes[k].array.length; }
      out.setAttribute(k, new THREE.BufferAttribute(arr, patches[0].attributes[k].itemSize));
    }
    for (const g of patches) g.dispose();
    out.computeVertexNormals();
    return out;
  };
  const parts = {
    // one lathed shell, shoulders rolled into the collar: no box edges or add-on shoulder caps to poke through
    torso: new THREE.LatheGeometry([[1e-4, -0.27], [0.135, -0.27], [0.142, -0.1], [0.175, 0.1], [0.192, 0.2], [0.19, 0.26], [0.165, 0.29], [0.09, 0.32], [1e-4, 0.33]]
      .map(([r, y]) => new THREE.Vector2(r, y)), 20).scale(1, 1, 0.66),
    // closed shirt/coat hem ending right at the hip joint (0.85): deep enough in Z to wrap the thigh cap
    // cleanly without the open-cylinder sawtooth clipping through swinging legs
    pelvis: new THREE.LatheGeometry([[1e-4, -0.03], [0.138, -0.03], [0.156, -0.022], [0.162, 0.0], [0.156, 0.06], [0.145, 0.11], [1e-4, 0.11]]
      .map(([r, y]) => new THREE.Vector2(r, y)), 24).scale(1, 1, 0.78),
    head: headGeo,
    neck: new THREE.CylinderGeometry(NECK_R * 0.75, NECK_R * 1.1, 0.2, 8),
    // hair/cap are shells 10% outside the head ellipsoid: a surface level with the head z-fights on it every frame
    hair: headShell(8, 5),
    hat: headShell(8, 4, 0.43),
    face: seatedBar(),
    leg: limb(0.075, 0.055, 0.45), // thigh
    shin: limb(0.055, 0.042, 0.4),
    arm: limb(0.048, 0.04, 0.28),
    forearm: limb(0.04, 0.032, 0.32),
    // rounded toe and heel, flat sole 4 cm under the centre
    shoe: (() => {
      const g = new THREE.CapsuleGeometry(0.055, 0.12, 4, 10).rotateX(Math.PI / 2).scale(1, 0.85, 1);
      const pos = g.attributes.position;
      for (let i = 0; i < pos.count; i++) pos.setY(i, Math.max(-0.04, pos.getY(i)));
      g.computeVertexNormals();
      return g.translate(0, 0, 0.035); // toe forward
    })(),
    canopy: domeCanopy(THREE),
    // 0.97: the shaft starts 0.22 below the grip and the canopy apex is 0.76 above it; 1 m poked a black nub through the apex
    // 0.005 (10 mm across): a real umbrella shaft; at 0.012 it rendered as a ~30 px silver pole at 4K
    shaft: new THREE.CylinderGeometry(0.005, 0.005, 0.97, 6).translate(0, 0.485, 0),
    hand: new THREE.SphereGeometry(0.044, 8, 6), // rounded fist at the wrist; the shaft passes through it
    // one umbrella rib, apex to rim along +x, just under the cloth
    rib: canopyRib(THREE),
  };
  const mk = (geo, name, count, mat) => {
    // emissive floor: coat/pants albedos (sRGB luma 26..111) crush to near-black under the night rig
    const m = new THREE.InstancedMesh(geo, mat ?? new THREE.MeshStandardMaterial({ roughness: 0.85, emissive: 0x141a20 }), count);
    m.name = `ped_${name}`;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.frustumCulled = false; // instances span the district
    group.add(m);
    return m;
  };
  // flatShading: the 8-segment cone has smooth normals, so it rendered as one dome; flat facets read as panels
  const canopyMat = new THREE.MeshStandardMaterial({ roughness: 0.62, side: THREE.FrontSide }); // wet cloth: a soft sheen
  // skin: no emissive floor (it is not multiplied by the pale instance colour, so it blew the head to white
  // under a streetlight at 1 m) and matte, so no specular bead on a close head or fist
  const skinMat = new THREE.MeshStandardMaterial({ roughness: 0.95 });
  const meshes = {
    torso: mk(parts.torso, 'torso', n), pelvis: mk(parts.pelvis, 'pelvis', n), head: mk(parts.head, 'head', n, skinMat), neck: mk(parts.neck, 'neck', n, skinMat),
    hair: mk(parts.hair, 'hair', n), hat: mk(parts.hat, 'hat', n),
    face: mk(parts.face, 'face', n, new THREE.MeshStandardMaterial({ color: 0x101014, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })),
    leg: mk(parts.leg, 'leg', n * 2), shin: mk(parts.shin, 'shin', n * 2), shoe: mk(parts.shoe, 'shoe', n * 2), arm: mk(parts.arm, 'arm', n * 2), forearm: mk(parts.forearm, 'forearm', n * 2),
    canopy: mk(parts.canopy, 'umbrella', n, canopyMat), shaft: mk(parts.shaft, 'shaft', n, new THREE.MeshStandardMaterial({ color: 0x9aa3ad, roughness: 0.4, metalness: 0.6, emissive: 0x2a2f36 })),
    // inner shell: the open cone's back faces caught the shopfront light as a lit pink plane. Outer mesh draws
    // FrontSide only, this one BackSide only, so the underside is shaded cloth and no surface draws twice.
    // Unlit on purpose: the underside faces down, so no streetlight reaches it and a lit material rendered it
    // solid black - it read as a hole, not a canopy. Its per-instance colour is the umbrella colour at half
    // brightness, so the red hero reads red from below while the dark umbrellas stay dark.
    canopyIn: mk(parts.canopy, 'umbrella_in', n, new THREE.MeshBasicMaterial({ side: THREE.BackSide })),
    rib: mk(parts.rib, 'umbrella_rib', n * RIBS, new THREE.MeshStandardMaterial({ color: 0x26221f, roughness: 0.6, metalness: 0.1, side: THREE.DoubleSide })),
    // white base so the per-instance skin colour is the tone shown
    // the fist is a small part often in the body's own shadow: a faint emissive floor keeps it from
    // going black at 8-10 m, where it is the only cue that the pole is held and not mounted
    hand: mk(parts.hand, 'hand', n * 2, new THREE.MeshStandardMaterial({ roughness: 0.95, emissive: 0x10141a })),
  };
  // Foot contact shadows: one soft radial blob per walker, laid flat on the ground under the feet.
  // No shadow map (too costly with 80 dynamic bodies): a feathered dark plane reads as occlusion
  // at this camera distance. Additive-inverse would need a custom blend; multiply at low opacity
  // over the already dark street is nearly invisible, so normal alpha blending with a near-black
  // colour keeps the drop readable on the bright zebra stripes too.
  const blobTex = (() => {
    const S = 64, data = new Uint8Array(S * S * 4), ss = (e) => e * e * (3 - 2 * e);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const u = (x + 0.5) / S - 0.5, v = (y + 0.5) / S - 0.5, r = Math.hypot(u, v) * 2;
      const a = Math.round(ss(Math.max(0, 1 - r)) * 255), i = (y * S + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = a; data[i + 3] = 255; // alphaMap samples .g
    }
    const t = new THREE.DataTexture(data, S, S, THREE.RGBAFormat); t.needsUpdate = true; return t;
  })();
  const blobMat = new THREE.MeshBasicMaterial({ color: 0x05070a, transparent: true, opacity: 0.55, depthWrite: false, alphaMap: blobTex, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const blobs = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), blobMat, n);
  blobs.name = 'ped_shadow';
  blobs.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  blobs.frustumCulled = false;
  blobs.renderOrder = -1; // ground decal: under every body part
  group.add(blobs);
  const col = new THREE.Color();
  const variantOf = new Int32Array(n).fill(-1);
  const idHash = (id, salt) => {
    let h = 2166136261 ^ salt;
    for (const ch of id) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
    h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  // Stable per-id coat shade: two walkers sharing a variant (the maroon pair) still differ slightly.
  const SHADE = ids.map((id) => (Math.floor(idHash(id, 0) * 5) - 2) * 0.03);
  const CANOPY_SIZE = ids.map((id) => 1.02 + idHash(id, 7) * 0.18);
  // Per-id gait offsets so nearby walkers sharing a tape phase do not march in rigid lockstep.
  const GAIT = ids.map((id) => ({
    phaseOff: (idHash(id, 1) - 0.5) * 2.6,
    ampScale: 0.86 + idHash(id, 2) * 0.28,
    armLag: 0.2 + idHash(id, 3) * 0.7,
    armScale: 0.72 + idHash(id, 4) * 0.52,
    armAsym: (idHash(id, 5) - 0.5) * 0.35,
  }));
  const setColors = (i, v) => {
    const k = ((v % COAT.length) + COAT.length) % COAT.length;
    const coat = () => col.setHex(COAT[k]).offsetHSL(0, 0, SHADE[i]);
    meshes.torso.setColorAt(i, coat()); meshes.pelvis.setColorAt(i, col);
    meshes.arm.setColorAt(2 * i, col); meshes.arm.setColorAt(2 * i + 1, col);
    meshes.forearm.setColorAt(2 * i, col); meshes.forearm.setColorAt(2 * i + 1, col);
    meshes.shoe.setColorAt(2 * i, col.setHex(0x14151a)); meshes.shoe.setColorAt(2 * i + 1, col);
    meshes.hand.setColorAt(2 * i, col.setHex(SKIN[k])); meshes.hand.setColorAt(2 * i + 1, col);
    meshes.head.setColorAt(i, col.setHex(SKIN[k]));
    meshes.leg.setColorAt(2 * i, col.setHex(PANTS[k])); meshes.leg.setColorAt(2 * i + 1, col);
    meshes.shin.setColorAt(2 * i, col); meshes.shin.setColorAt(2 * i + 1, col);
    meshes.neck.setColorAt(i, col.setHex(SKIN[k]));
    meshes.hair.setColorAt(i, col.setHex(HAIR[k]));
    meshes.hat.setColorAt(i, col.setHex(HAT[k]));
    meshes.canopy.setColorAt(i, col.setHex(UMBRELLA[k]));
    meshes.canopyIn.setColorAt(i, col.multiplyScalar(0.5)); // underside: same cloth, half brightness, unlit
  };

  const root = new THREE.Matrix4(), local = new THREE.Matrix4(), out = new THREE.Matrix4();
  const q = new THREE.Quaternion(), p = new THREE.Vector3(), s1 = new THREE.Vector3(1, 1, 1), zero = new THREE.Matrix4().makeScale(0, 0, 0);
  const rq = new THREE.Quaternion(), e = new THREE.Euler(), off = new THREE.Vector3(), hv = new THREE.Vector3();
  const Z_AXIS = new THREE.Vector3(0, 0, 1), qLean = new THREE.Quaternion();
  const sv = new THREE.Vector3(1, 1, 1);
  const DOWN = new THREE.Vector3(0, -1, 0);
  // Wing Kee's porch (posts x 17.0/19.8, jambs and door leaf out to z 53.40): window-shoppers idle on the door anchor
  // (18.4, 53.4), so on the recorded tape their bodies stood inside the jambs and overlapped each other. Shove any ped
  // inside this box (post/jamb edge + body radius 0.3) to its nearest face; continuous at the box edge, so walkers
  // passing by do not jump. View-only: the tape (sim output) is untouched.
  const DOOR_BOX = { x0: 16.6, x1: 20.2, z0: 52, z1: 54.0 };
  const keepOutOfDoorway = (v) => {
    const { x0, x1, z0, z1 } = DOOR_BOX;
    if (v.x <= x0 || v.x >= x1 || v.z <= z0 || v.z >= z1) return;
    const dx = Math.min(v.x - x0, x1 - v.x), dz = z1 - v.z; // the south face z0 is the shop body: never exit that way
    if (dz <= dx) v.z = z1; else v.x = v.x - x0 < x1 - v.x ? x0 : x1;
  };
  // View-only crowd separation: the doorway shove (and idlers recorded on one anchor) stacks bodies into one dark
  // blob. Also keep walkers clear of low props (cones/bins/crates). Pure function of this frame's state.
  const spread = (entries, props = []) => {
    for (const it of entries) keepOutOfDoorway(it.pos);
    for (let pass = 0; pass < 24; pass++) {
      let moved = false;
      for (let i = 0; i < entries.length; i++) {
        const a = entries[i].pos, au = entries[i].umb;
        for (let j = i + 1; j < entries.length; j++) {
          const b = entries[j].pos, bu = entries[j].umb;
          const sep = au && bu ? CANOPY_R * 2 : au || bu ? Math.max(VIEW_SEP, CANOPY_R + RADIUS + 0.15) : VIEW_SEP;
          let dx = b.x - a.x, dz = b.z - a.z;
          const d = Math.hypot(dx, dz);
          if (d >= sep - 0.005 || Math.abs(a.y - b.y) > 1) continue;
          if (d < 1e-4) { dx = 1; dz = 0; } else { dx /= d; dz /= d; }
          const push = (sep - d) / 2;
          a.x -= dx * push; a.z -= dz * push;
          b.x += dx * push; b.z += dz * push;
          keepOutOfDoorway(a); keepOutOfDoorway(b);
          moved = true;
        }
        for (const q of props) {
          const r = RADIUS + q.r + PROP_CLEAR;
          let dx = a.x - q.x, dz = a.z - q.z;
          const d = Math.hypot(dx, dz);
          if (d >= r - 0.005 || Math.abs(a.y - q.y) > 1.2) continue;
          if (d < 1e-4) { dx = 1; dz = 0; } else { dx /= d; dz /= d; }
          a.x += dx * (r - d); a.z += dz * (r - d);
          keepOutOfDoorway(a);
          moved = true;
        }
      }
      if (!moved) break;
    }
  };
  // Ground height under a foot, from the district's walkable rects (road = 0) plus the raised kerb strips
  // (district/crossing.js kerbX: top 0.18, 0.3 wide). Without a district every foot is on its root's level.
  const walk = district?.walkable?.positions;
  const groundAt = (x, z) => {
    let y = 0;
    for (let i = 0; i < walk.length; i += 12) if (x >= walk[i] && x <= walk[i + 6] && z >= walk[i + 2] && z <= walk[i + 8]) y = Math.max(y, walk[i + 1]);
    if ((x < 58 || x > 70) && Math.abs(z - 25.9) < 0.15 || Math.abs(z - 38.1) < 0.15 || Math.abs(z - 55.9) < 0.15 || Math.abs(z - 66.1) < 0.15) y = Math.max(y, 0.18);
    return y;
  };
  const drawn = ids.map(() => new THREE.Vector3()), foot = new THREE.Vector3();
  // Idle weight shift: a small pelvis shift sideways plus a counter-tilt of the upper body (y >= LEAN_Y: torso,
  // head, arms) about the hip line, so it reads as weight on one leg, not a fall; legs and
  // shoes stay planted (only the pelvis and upper body shift). shiftX and leanA are a pure function of the idle phase.
  const LEAN_Y = 1.0;
  const HIP_Y = 0.85; // hip joint height: the pivot of the idle tilt
  let shiftX = 0; // idle pelvis shift (m); the upper body counter-tilts by leanA over it
  let leanA = 0; // idle upper-body tilt angle (rad, capped) about the hip line
  const part = (mesh, idx, x, y, z, rx = 0, rz = 0, ry = 0, sc = 1) => {
    rq.setFromEuler(e.set(rx, ry, rz));
    if (y >= LEAN_Y) {
      off.set(x, y - HIP_Y, z).applyAxisAngle(Z_AXIS, -leanA); off.y += HIP_Y; off.x += shiftX; rq.premultiply(qLean);
    } else off.set(x, y, z);
    local.compose(off, rq, sc === 1 ? s1 : sv.setScalar(sc));
    mesh.setMatrixAt(idx, out.multiplyMatrices(root, local));
  };
  // limb segment from a to b: pivot at a, -Y axis turned onto b-a and stretched to its length
  const seg = (mesh, idx, ax, ay, az, bx, by, bz, len) => {
    hv.set(bx - ax, by - ay, bz - az);
    sv.set(1, hv.length() / len, 1);
    hv.normalize();
    rq.setFromUnitVectors(DOWN, hv);
    if (ay >= LEAN_Y) { off.set(ax, ay - HIP_Y, az).applyAxisAngle(Z_AXIS, -leanA); off.y += HIP_Y; off.x += shiftX; rq.premultiply(qLean); } else off.set(ax, ay, az);
    local.compose(off, rq, sv);
    mesh.setMatrixAt(idx, out.multiplyMatrices(root, local));
    return hv;
  };

  function apply(stateMap, t) {
    const live = [];
    const props = [];
    for (const [id, st] of stateMap) {
      if ((st.kind === 'prop' || String(id).startsWith('prop:')) && st.pos[1] < 1.5) {
        const isDoorCone = st.a[0] === 0 && st.pos[0] > 18.0 && st.pos[0] < 20.0 && st.pos[2] > 54.0 && st.pos[2] < 56.0;
        props.push({ x: isDoorCone ? 20.9 : st.pos[0], y: st.pos[1], z: st.pos[2], r: PROP_R[Math.round(st.a[0])] ?? 0.2 });
      }
    }
    ids.forEach((id, i) => { const st = stateMap.get(id); if (st) live.push({ pos: drawn[i].fromArray(st.pos), umb: st.a[2] > 0.5 }); });
    spread(live, props);
    for (let i = 0; i < ids.length; i++) {
      const st = stateMap.get(ids[i]);
      if (!st) { for (const m of Object.values(meshes)) for (let k = 0; k < (m.count / n); k++) m.setMatrixAt(i * (m.count / n) + k, zero); blobs.setMatrixAt(i, zero); continue; }
      const [phase, speed, umbrella, variantF] = st.a;
      const variant = Math.round(variantF);
      if (variantOf[i] !== variant) { variantOf[i] = variant; setColors(i, variant); }
      const k = ((variant % COAT.length) + COAT.length) % COAT.length;
      p.copy(drawn[i]);
      root.compose(p, q.fromArray(st.quat), s1);
      // Contact blob: sits on the ground (pos.y is the navmesh height), stretched along the walk
      // axis and wider with speed, so a stander has a round foot patch and a runner a long smear.
      {
        const size = 0.34 + 0.12 * Math.min(1, speed); // base diameter, m: two feet plus stance spread
        const len = size * (1 + 0.45 * Math.min(1, speed)); // speed stretches fore-aft
        const yaw = Math.atan2(2 * (st.quat[3] * st.quat[1] + st.quat[0] * st.quat[2]), 1 - 2 * (st.quat[1] ** 2 + st.quat[0] ** 2));
        e.set(0, yaw, 0);
        local.compose(off.set(p.x, p.y + 0.012, p.z), rq.setFromEuler(e), sv.set(len, 1, size));
        blobs.setMatrixAt(i, local);
      }
      // gait: every term is periodic in phase, so the loop has no snap. sin² bob is smooth where |cos| has cusps.
      // exponential approach keeps slow walkers articulated (a linear u/1.3 left companions with near-straight
      // legs sliding) and stays continuous at speed 0, so idle peds still stand.
      const g = GAIT[i];
      const u = 1 - Math.exp(-speed / 0.5);
      const wPhase = phase + g.phaseOff * u; // blend in only when walking so idle phase stays untouched
      const amp = 0.5 * u * g.ampScale, kneeAmp = 0.75 * u * Math.max(0.9, g.ampScale);
      // idle life, a pure function of (tape time, a0): fades to nothing by walking pace so the gait is untouched.
      // a0 is frozen while standing, so it doubles as a per-ped phase and two bystanders never sway in step.
      const w = Math.exp(-((speed / 0.15) ** 2)), ip = phase * 7.3;
      // amplitudes are in metres on the body, not pixels: at 1280x640 a stander 7 m out is ~127 px/m,
      // so ~1 px needs 8 mm. The weight shift is a multi-harmonic pelvis slide (three incommensurate rates,
      // so it never stalls at a zero crossing for a whole 5-frame sample), with the upper body counter-tilting
      // the other way (0.7 of the slide over the torso height), capped so a close-up reads as resting on one
      // hip, never tipping over: lean cap 0.13 rad + small roll = 7.7 deg at the peak.
      // At 20 m a bystander now moves a median ~2.2 px per 5 frames (was ~0.8), ~1.5-2.5 px at 6 m.
      const ws = 0.02 * Math.sin(10.7 * t + ip) + 0.03 * Math.sin(15.1 * t + ip * 1.7 + 1.9) + 0.06 * Math.sin(21.3 * t + ip * 2.3 + 0.7);
      shiftX = w * ws;
      leanA = -Math.max(-0.13, Math.min(0.13, Math.atan2(0.7 * w * ws, 1.15 - HIP_Y)));
      qLean.setFromAxisAngle(Z_AXIS, -leanA);
      const breath = w * 0.045 * Math.sin(1.2 * t + ip * 1.7);
      const roll = w * 0.005 * Math.sin(3 * t + ip + 1.2); // torso leans a touch into the shifted hip
      const look = w * (0.32 * Math.sin(0.45 * t + ip * 0.5) + 0.12 * Math.sin(1.2 * t + ip)); // slow head turn plus a glance
      const sag = w * 0.08 * Math.sin(1.0 * t + ip + 0.6); // loose arms drift with the shift
      // eased flex: a squared raised cosine never reaches 0 (floor 0.06), so the knee never snaps straight
      const gait = [0, 1].map((side) => {
        const ph = wPhase + side * Math.PI, thigh = amp * Math.sin(ph);
        const knee = kneeAmp * (0.06 + 0.94 * (0.5 + 0.5 * Math.cos(ph + 1.8)) ** 2); // flex peaks mid-swing, min at contact
        return { thigh, sa: thigh - knee };
      });
      // hips sit at the longer leg's reach, so one foot is always planted: neither hovering nor sunk
      const bob = Math.max(...gait.map((g) => 0.45 * Math.cos(g.thigh) + 0.4 * Math.cos(g.sa))) - 0.85;
      for (const side of [0, 1]) {
        const hipX = side ? 0.09 : -0.09, hipY = 0.85 + bob;
        const { thigh, sa } = gait[side];
        const kx = hipX, ky = hipY - 0.45 * Math.cos(thigh), kz = 0.45 * Math.sin(thigh);
        seg(meshes.leg, 2 * i + side, hipX, hipY, 0, kx, ky, kz, 0.45);
        const fx = kx, fz = kz + 0.4 * Math.sin(sa);
        // shoe pitches a third of the shin's angle (-sa: Rx turns -Y onto (0,-cos,-sin)), clamped: flat at
        // contact, toe down in swing
        const pitch = Math.max(-0.35, Math.min(0.35, -sa * 0.35));
        // each foot rides its own ground (heel or toe, whichever is higher), so it steps up a kerb, not through it
        let rise = 0;
        if (walk) {
          const at = (dz) => { foot.set(fx, 0, fz + dz).applyMatrix4(root); return groundAt(foot.x, foot.z); };
          rise = Math.max(at(-0.08), at(0.15)) - p.y;
        }
        const fy = ky - 0.4 * Math.cos(sa) + rise;
        seg(meshes.shin, 2 * i + side, kx, ky, kz, fx, fy, fz, 0.4);
        // the lift (0.15 m toe reach) keeps the lower end of a pitched sole on the ground instead of in it
        part(meshes.shoe, 2 * i + side, fx, fy + 0.04 + 0.15 * Math.abs(Math.sin(pitch)), fz, pitch, 0, 0);
      }
      const swingL = Math.sin(wPhase + g.armLag) * amp * g.armScale * (1 + g.armAsym) + sag; // arms lag the legs slightly, varied per ped
      const swingR = Math.sin(wPhase + g.armLag + g.armAsym * 0.8) * amp * g.armScale * (1 - g.armAsym) + sag;
      const ub = bob + breath; // chest-up parts breathe; hips stay put so the planted feet never lift
      part(meshes.torso, i, 0, 1.15 + ub, 0, 0.04 * u, -0.03 * Math.sin(wPhase) * u + roll);
      part(meshes.pelvis, i, shiftX, 0.88 + ub, 0); // closed hem sits right at the hip line, clear of swinging thighs; rides the idle shift
      part(meshes.neck, i, 0, 1.5 + ub, 0); // neck runs from the collar into the skull, so neither end floats
      part(meshes.head, i, 0, 1.65 + ub, 0, 0, 0, look);
      part(meshes.face, i, 0, 1.65 + ub, 0, 0, 0, look); // eye stripe gives the head a front at close range; its z is baked onto the head surface
      if (k === 1 || k === 4) { // some variants wear a cap instead of hair
        part(meshes.hat, i, 0, 1.65 + ub, 0, -0.4, 0, look);
        meshes.hair.setMatrixAt(i, zero);
      } else {
        part(meshes.hair, i, 0, 1.65 + ub, 0, -0.4, 0, look); // tilted back: hairline above the brow, nape covered
        meshes.hat.setMatrixAt(i, zero);
      }
      // left arm is always free and bends like the free right arm (shoulder -> elbow -> hand)
      const lex = -(SHOULDER_X + 0.015), ley = 1.12 + ub, lez = 0.02 - swingL * 0.3;
      seg(meshes.arm, 2 * i, -SHOULDER_X, SHOULDER_Y + ub, 0, lex, ley, lez, 0.28);
      const lhx = lex - 0.04, lhy = ley - 0.29, lhz = lez + 0.1 - swingL * 0.35;
      seg(meshes.forearm, 2 * i, lex, ley, lez, lhx, lhy, lhz, 0.32);
      part(meshes.hand, 2 * i, lhx, lhy, lhz);
      if (umbrella > 0.5) {
        // hold arm: shoulder -> elbow -> wrist; the fist sits on the wrist and the shaft runs through the fist
        const ex = 0.26, ey = 1.13 + ub, ez = 0.04, hx = 0.17, hy = 1.52 + ub, hz = 0.06;
        seg(meshes.arm, 2 * i + 1, SHOULDER_X, SHOULDER_Y + ub, 0, ex, ey, ez, 0.28);
        seg(meshes.forearm, 2 * i + 1, ex, ey, ez, hx, hy, hz, 0.32);
        part(meshes.hand, 2 * i + 1, hx, hy, hz);
        part(meshes.shaft, i, hx, hy - 0.22, hz); // handle below the grip, pole up through the canopy apex
        const cs = k === COAT.length - 1 ? 1.04 : CANOPY_SIZE[i]; // umbrellas come in different sizes
        part(meshes.canopy, i, hx, hy + 0.62, hz, 0, 0, 0, cs);
        // inner shell for the back faces, 1 cm lower: glTF has no BackSide, so in Blender it is drawn from above too, and
        // in the same place as the canopy the two flicker through each other from frame to frame
        part(meshes.canopyIn, i, hx, hy + 0.61, hz, 0, 0, 0, cs * 0.99);
        for (let r = 0; r < RIBS; r++) part(meshes.rib, RIBS * i + r, hx, hy + 0.62, hz, 0, 0, (r * 2 * Math.PI) / RIBS + Math.PI / 2, cs); // on the panel seams
      } else {
        // free arm bends at the elbow like the hold arm: upper arm to the elbow, forearm forward
        // from it, fist at the forearm's end. A straight stick with a ball on the end was the
        // stiffest thing on a walker at close range.
        const ex2 = SHOULDER_X + 0.015, ey2 = 1.12 + ub, ez2 = 0.02 + swingR * 0.3; // fore-aft, opposite the right leg
        seg(meshes.arm, 2 * i + 1, SHOULDER_X, SHOULDER_Y + ub, 0, ex2, ey2, ez2, 0.28);
        const hx2 = ex2 + 0.04, hy2 = ey2 - 0.29, hz2 = ez2 + 0.1 + swingR * 0.35; // 0.04 out: keeps the hand clear of the pelvis hem
        seg(meshes.forearm, 2 * i + 1, ex2, ey2, ez2, hx2, hy2, hz2, 0.32);
        part(meshes.hand, 2 * i + 1, hx2, hy2, hz2);
        meshes.shaft.setMatrixAt(i, zero);
        meshes.canopy.setMatrixAt(i, zero);
        meshes.canopyIn.setMatrixAt(i, zero);
        for (let r = 0; r < RIBS; r++) meshes.rib.setMatrixAt(RIBS * i + r, zero);
      }
    }
    blobs.instanceMatrix.needsUpdate = true;
    for (const m of Object.values(meshes)) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }

  return { group, apply, ids, meshes, blobs };
}
