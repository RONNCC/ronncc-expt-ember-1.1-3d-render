// Director: turns story beats {t, kind, ...} into goals and impulses on the live sim.
// Beats only request (setGoal / applyImpulse); steering, crowd and rapier decide the outcome.
// Kinds: goal, walk, alight, gust, knock. (splash: not implemented — needs car/puddle contact events.)
const sys = (sim, name) => sim.systems.find((s) => s.name === name);

// Anchor name from district.anchors, or a literal [x,z] / [x,y,z].
function point(sim, p) {
  if (typeof p === 'string') {
    const a = sim.district?.anchors?.[p];
    if (!a) throw new Error(`director: unknown anchor ${p}`);
    return a;
  }
  return p.length === 2 ? [p[0], 0, p[1]] : p;
}

export function createSystem(story) {
  const pending = story.beats.map((b, i) => ({ ...b, i })).sort((a, b) => a.t - b.t || a.i - b.i);
  const fired = [], ramps = [];
  let nPassengers = 0;
  const run = {
    goal(sim, b) {
      const peds = sys(sim, 'pedestrians');
      if (b.from) peds.place(b.actor, point(sim, b.from), b.umbrella, b.speed);
      peds.setGoal(b.actor, point(sim, b.to), b.as ?? (b.actor === 'ped_hero' ? 'hero' : 'wander'));
      if (b.stream && peds.stream(b.actor, b.stream, b.stream.look)) return; // on the tape; live they go to the goal
      if (b.with) peds.escort(b.actor, b.with, b.off, b.until, b.look);
    },
    // One of two streams on the crossing: x, z at time `at`, dir along z, speed (actors/pedestrians.js stepStream). Tape only.
    walk(sim, b) { sys(sim, 'pedestrians').stream(b.actor, b, b.look); },
    // Needs open tram doors: waits (returns false) until the tram dwells with doors fully open.
    alight(sim, b) {
      const tram = sys(sim, 'traffic')?.tram;
      if (!tram || tram.mode !== 'dwell' || tram.doors < 0.99) return false;
      const peds = sys(sim, 'pedestrians'), [x, , z] = tram.pose.pos, off = b.doorOffset ?? [0, 2.2];
      peds.pool(b.n + nPassengers).slice(0, b.n).forEach((id, k) => {
        peds.place(id, [x + (k - (b.n - 1) / 2) * 0.9, 0, z + off[1]]);
        peds.setGoal(id, point(sim, b.goals[k % b.goals.length]), b.goalKinds?.[k % b.goals.length] ?? 'wander');
      });
      nPassengers += b.n;
    },
    gust(sim, b) { ramps.push({ b, left: b.duration ?? 2 }); },
    knock(sim, b) {
      const [x, , z] = b.near ? point(sim, b.near) : [0, 0, 0];
      return sys(sim, 'props').applyImpulse({ types: [b.type ?? 'bin'], near: b.near ? [x, z] : undefined }, [b.dir[0] * b.speed, b.dir[1] ?? 0.3, b.dir[2] * b.speed], b.spin ?? 0) > 0;
    },
  };
  function fire(sim) {
    for (let k = 0; k < pending.length; k++) {
      const b = pending[k];
      if (b.t > sim.t + 1e-9) break;
      if (run[b.kind](sim, b) === false) continue; // not ready (e.g. doors closed): retry next step
      fired.push({ i: b.i, kind: b.kind, t: +sim.t.toFixed(3) });
      pending.splice(k--, 1);
    }
  }
  return {
    name: 'director',
    kinds: [],
    fired,
    init: fire, // t=0 beats stage actors before the first frame is sampled, so nothing jumps on screen
    step(sim, dt) {
      fire(sim);
      // gust: spread the impulse over `duration` s so sheets stream instead of popping
      for (const r of ramps) {
        const { dir, speed, near, radius = 40, types = ['sheet', 'sign'] } = r.b, f = Math.min(dt, r.left) / (r.b.duration ?? 2);
        sys(sim, 'props').applyImpulse({ types, near: near ? point(sim, near).filter((_, j) => j !== 1) : undefined, radius }, [dir[0] * speed * f, 0.25 * speed * f, dir[1] * speed * f], r.b.spin ?? 0.2 * f);
        r.left -= dt;
      }
      for (let k = ramps.length - 1; k >= 0; k--) if (ramps[k].left <= 0) ramps.splice(k, 1);
    },
  };
}
export default createSystem;
