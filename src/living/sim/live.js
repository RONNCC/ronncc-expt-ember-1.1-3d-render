// The living world run live instead of from a tape: the same systems, stepped as time goes on, so a walk never ends or
// loops. LiveReader has the TapeReader interface (at(t) -> Map(id -> {pos, quat, a})) for t that only moves forward.
// Unlike a tape it knows the places (district/places.js) and the visitor: people go round both, cars stop for the visitor.
import { createSim, initPhysics } from './core.js';
import { buildNavMesh } from '../district/navmesh.js';

const HZ = 30, STEPS = 2; // sampled like the tapes, 2 steps of 1/60 s per sample
const FAST = 1; // seconds of world time that at() will catch up in one call

export async function createLive(district, { seed = 1723, story = null, loadSystems } = {}) {
  await initPhysics();
  // Everyone with a fixed spot is in the way too.
  const colliders = [...district.colliders, ...(district.locals ?? []).filter((l) => !l.path)
    .map((l) => ({ type: 'box', center: [l.pos[0], l.pos[1] + 0.8, l.pos[2]], half: [0.28, 0.8, 0.28], rotY: l.yaw ?? 0 }))];
  const world = { ...district, colliders, signals: district.signals.map((s) => ({ ...s })), anchors: { ...district.anchors } };
  world.anchors.alley = world.anchors.alleyGap = [37.4, 0.15, 3]; // a stop inside the alley, not on the zebra in front of it
  world.navmesh = await buildNavMesh(district.walkable, colliders);
  if (story) for (const [id, offset] of Object.entries(story.signalOffsets ?? {})) { const s = world.signals.find((x) => x.id === id); if (s) s.offset = offset; }
  const sim = createSim({ seed, district: world });
  sim.visitor = [38, 0.15, 23];
  for (const s of await loadSystems(story)) sim.register(s);
  // Traffic looks for people on the crossings through byKind('ped'): show it the visitor as one of them.
  sim.register({ name: 'visitor', kinds: ['ped'], snapshot: () => [{ id: 'visitor', kind: 'ped', pos: sim.visitor, quat: [0, 0, 0, 1], a: [0, 0, 0, 0] }] });

  const sample = () => new Map(sim.snapshot().filter((e) => e.id !== 'visitor').map((e) => [e.id, e]));
  let prev = sample(), next = prev, frame = 0;
  const advance = () => { for (let i = 0; i < STEPS; i++) sim.step(); prev = next; next = sample(); frame++; };
  advance();
  const actors = {};
  for (const [id, e] of next) actors[id] = { kind: e.kind, ...(e.static ? { static: e.static } : {}) };
  return {
    sim,
    meta: { version: 1, seed, dt: sim.dt, fps: HZ, seconds: Infinity, ids: Object.keys(actors), actors },
    get t() { return (frame - 1) / HZ; },
    at(t) {
      for (let n = 0; t * HZ > frame && n < FAST * HZ; n++) advance();
      const u = Math.min(1, Math.max(0, t * HZ - (frame - 1))), out = new Map();
      for (const [id, b] of next) {
        const a = prev.get(id) ?? b, qa = a.quat ?? [0, 0, 0, 1], qb = b.quat ?? [0, 0, 0, 1], mix = (x, y) => x + (y - x) * u;
        if (Math.hypot(b.pos[0] - a.pos[0], b.pos[2] - a.pos[2]) > 3) { out.set(id, b); continue; } // a car that starts its lane again
        const sg = qa[0] * qb[0] + qa[1] * qb[1] + qa[2] * qb[2] + qa[3] * qb[3] < 0 ? -1 : 1;
        const q = qa.map((v, k) => mix(v, qb[k] * sg)), l = Math.hypot(...q) || 1;
        out.set(id, { kind: b.kind, pos: a.pos.map((v, k) => mix(v, b.pos[k])), quat: q.map((v) => v / l), a: (a.a ?? [0, 0, 0, 0]).map((v, k) => mix(v, (b.a ?? [0, 0, 0, 0])[k])) });
      }
      return out;
    },
  };
}
