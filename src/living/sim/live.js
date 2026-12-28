// The living world run live instead of from a tape: the same systems, stepped as time goes on, so a walk never ends or
// loops. LiveReader has the TapeReader interface (at(t) -> Map(id -> {pos, quat, a})) for t that only moves forward.
// Unlike a tape it knows the places (district/places.js) and the visitor: people go round both, cars stop for the visitor.
// What only the live world does hangs on `sim.live`: where people go and who rides the tram (live-plan.js), the lanes and how
// drivers look out (live-roads.js). The recorder never sets it.
import { createSim, initPhysics } from './core.js';
import { buildNavMesh } from '../district/navmesh.js';
import { solidsFor } from '../camera/solids.js';
import { groundAt } from '../camera/walk.js';
import { createPlan } from './live-plan.js';
import { createRoad, liveLanes } from './live-roads.js';

const HZ = 30, STEPS = 2; // sampled like the tapes, 2 steps of 1/60 s per sample
const FAST = 1; // seconds of world time that at() will catch up in one call

// Everything drawn that stands in a walker's way but has no box, as boxes for the navmesh: runs of solid cells, 0.25 m deep.
function solidLids(solids, walkable) {
  const out = [], n = 3, nx = Math.floor(solids.nx / n), nz = Math.floor(solids.nz / n), size = n * solids.cell;
  const full = (i, k) => { for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) if (solids.occupied(i * n + a, k * n + b)) return true; return false; };
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
    if (!full(i, k)) continue;
    let e = i; while (e + 1 < nx && full(e + 1, k)) e++;
    const x = solids.x0 + (i + e + 1) / 2 * size, z = solids.z0 + (k + 0.5) * size, hx = (e - i + 1) / 2 * size;
    if ([-hx, 0, hx].some((q) => groundAt(walkable, x + q, z) !== null)) out.push({ center: [x, 0.7, z], half: [hx, 0.5, size / 2], rotY: 0 });
    i = e;
  }
  return out;
}

export async function createLive(district, { seed = 1723, story = null, loadSystems } = {}) {
  await initPhysics();
  const solids = district.solids ?? (district.group?.traverse ? solidsFor(district) : null);
  // What is drawn blocks people here, as it does the visitor (camera/solids.js); the hand-written boxes, some with nothing
  // to see in them, only stand in when there is no geometry to read. Everyone with a fixed spot is in the way too.
  const colliders = [...(solids ? [] : district.colliders), ...(district.locals ?? []).filter((l) => !l.path)
    .map((l) => ({ type: 'box', center: [l.pos[0], l.pos[1] + 0.8, l.pos[2]], half: [0.2, 0.8, 0.2], rotY: l.yaw ?? 0 }))];
  const world = { ...district, colliders, signals: district.signals.map((s) => ({ ...s })), anchors: { ...district.anchors }, lanes: liveLanes(district.lanes) };
  world.spawns = { ...district.spawns, vehicles: world.lanes.map((l) => l.id) };
  if (district.tramTrack) world.tramTrack = { ...district.tramTrack, dwell: 11 };
  // Cones, bins and crates are placed by their own system: a dry run of it tells where, so that paths lead round them.
  const props = (await loadSystems(story)).find((s) => s.name === 'props'), dry = createSim({ seed, district: world });
  if (props && solids) dry.register(props);
  const things = dry.snapshot().filter((e) => e.kind === 'prop' && e.pos[1] < 1.5 && e.a[0] < 4).map((e) => ({ center: [e.pos[0], 0.7, e.pos[2]], half: [0.3, 0.5, 0.3], rotY: 0 }));
  dry.physics?.free();
  world.navmesh = await buildNavMesh(district.walkable, solids ? [...colliders, ...solidLids(solids, district.walkable), ...things] : colliders, solids ? { walkableRadius: 1 } : {});
  if (story) for (const [id, offset] of Object.entries(story.signalOffsets ?? {})) { const s = world.signals.find((x) => x.id === id); if (s) s.offset = offset; }
  const sim = createSim({ seed, district: world });
  sim.visitor = [38, 0.15, 23]; sim.visitorV = [0, 0];
  if (solids) { sim.live = createPlan({ district: world, navmesh: world.navmesh, walkable: district.walkable, solids, rng: sim.rng('live') }); sim.live.road = createRoad(); }
  for (const s of await loadSystems(story)) sim.register(s);
  // Traffic looks for people on the crossings through byKind('ped'): show it the visitor as one of them.
  const trail = [];
  const step = () => { // how the visitor walks, over the last fifth of a second; a jump to another place is no speed
    trail.push([sim.visitor[0], sim.visitor[2]]); if (trail.length > 13) trail.shift();
    const a = trail[0], b = trail.at(-1), k = 60 / Math.max(1, trail.length - 1), v = [(b[0] - a[0]) * k, (b[1] - a[1]) * k];
    sim.visitorV = Math.hypot(...v) < 9 ? v : [0, 0];
  };
  sim.register({ name: 'visitor', kinds: ['ped'], step, snapshot: () => [{ id: 'visitor', kind: 'ped', pos: sim.visitor, quat: [0, 0, 0, 1], a: [0, 0, 0, 0] }] });

  if (sim.live) { sim.live.ready(); sim.register({ name: 'live', kinds: [], step: (s, dt) => sim.live.step(s, dt) }); }

  const sample = () => new Map(sim.snapshot().filter((e) => e.id !== 'visitor').map((e) => [e.id, e]));
  let prev = sample(), next = prev, frame = 0, lastT = -1, turn = 0;
  const kept = [new Map(), new Map()], made = [new Map(), new Map()]; // two sets of answers, used in turn, so that a frame leaves nothing behind
  const advance = () => { for (let i = 0; i < STEPS; i++) sim.step(); prev = next; next = sample(); frame++; };
  advance();
  const actors = {};
  for (const [id, e] of next) actors[id] = { kind: e.kind, ...(e.static ? { static: e.static } : {}) };
  return {
    sim, _peds: sim.live?._peds?.(),
    meta: { version: 1, seed, dt: sim.dt, fps: HZ, seconds: Infinity, ids: Object.keys(actors), actors },
    get t() { return (frame - 1) / HZ; },
    at(t) {
      for (let n = 0; t * HZ > frame && n < FAST * HZ; n++) advance();
      if (t === lastT) return kept[turn]; lastT = t; turn ^= 1; // asked twice a frame
      const u = Math.min(1, Math.max(0, t * HZ - (frame - 1))), out = kept[turn], own = made[turn], q0 = [0, 0, 0, 1], a0 = [0, 0, 0, 0]; out.clear();
      for (const [id, b] of next) {
        const a = prev.get(id) ?? b, p = a.pos, q = b.pos, dx = q[0] - p[0], dz = q[2] - p[2];
        if (dx * dx + dz * dz > 9) { out.set(id, b); continue; } // a car that starts its lane again
        let e = own.get(id); if (!e) own.set(id, e = { kind: b.kind, pos: [0, 0, 0], quat: [0, 0, 0, 1], a: [0, 0, 0, 0] });
        const qa = a.quat ?? q0, qb = b.quat ?? q0, ea = a.a ?? a0, eb = b.a ?? a0, sg = qa[0] * qb[0] + qa[1] * qb[1] + qa[2] * qb[2] + qa[3] * qb[3] < 0 ? -1 : 1;
        for (let k = 0; k < 3; k++) e.pos[k] = p[k] + (q[k] - p[k]) * u;
        let l = 0; for (let k = 0; k < 4; k++) { const v = qa[k] + (qb[k] * sg - qa[k]) * u; e.quat[k] = v; l += v * v; e.a[k] = (ea[k] ?? 0) + ((eb[k] ?? 0) - (ea[k] ?? 0)) * u; }
        l = Math.sqrt(l) || 1; for (let k = 0; k < 4; k++) e.quat[k] /= l;
        e.kind = b.kind; out.set(id, e);
      }
      return out;
    },
  };
}
