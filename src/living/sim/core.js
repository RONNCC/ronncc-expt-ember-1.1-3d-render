// Living world sim core: seeded RNG streams, rapier physics, ordered systems.
import RAPIER from '@dimforge/rapier3d-compat';

let physicsReady = false;
export async function initPhysics() {
  if (!physicsReady) { await RAPIER.init(); physicsReady = true; }
  return RAPIER;
}

// FNV-1a 32-bit: deterministic seed per (seed, stream) — no crypto needed.
export function hash(seed, name) {
  let h = 2166136261 ^ (seed >>> 0);
  for (const c of String(name)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

export function mulberry32(a) {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createSim({ seed = 1723, dt = 1 / 60, district = null } = {}) {
  const streams = new Map();
  // navmesh: set by record.mjs as district.navmesh; mirrored on sim.navmesh.
  const actors = new Map(); // id → last snapshot entry, refreshed each step
  const sim = {
    t: 0, frame: 0, dt, seed, district, navmesh: district?.navmesh ?? null, systems: [], signals: {},
    physics: physicsReady ? new RAPIER.World({ x: 0, y: -9.81, z: 0 }) : null,
    rng(name) {
      if (!streams.has(name)) streams.set(name, mulberry32(hash(seed, name)));
      return streams.get(name);
    },
    register(system) { sim.systems.push(system); system.init?.(sim, sim.district); return sim; },
    snapshot() {
      const out = [];
      for (const s of sim.systems) for (const e of s.snapshot?.(sim) ?? []) out.push(e);
      return out;
    },
    step() {
      for (const s of sim.systems) s.step?.(sim, sim.dt);
      if (sim.physics) { sim.physics.timestep = sim.dt; sim.physics.step(); }
      sim.frame++; sim.t = sim.frame * sim.dt;
      actors.clear();
      for (const e of sim.snapshot()) actors.set(e.id, e);
    },
    get(id) { return actors.get(id); },
    // Previous-step snapshot entries of a kind (cheap; no extra snapshot calls).
    byKind(kind) { const o = []; for (const e of actors.values()) if (e.kind === kind) o.push(e); return o; },
  };
  return sim;
}
