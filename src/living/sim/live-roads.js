// Traffic of the live walk (sim/live.js): lanes whose ends nobody sees, and drivers who look out for people anywhere.
// actors/traffic.js asks `sim.live.road` for both; a tape has none, so its lanes and cars are untouched.

// The recorded lanes stop at z -20 of the side street, in full view of the harbour front. Here the kerb lane goes on: up the
// side street, round on the waterfront road like a taxi turning, and back down into the main road's kerb lane.
export function liveLanes(lanes) {
  const up = lanes.find((l) => l.id === 'main.eb.1'), down = lanes.find((l) => l.id === 'side.sb');
  const calm = (l) => ({ ...l, speedLimit: Math.min(l.speedLimit, 10.5) }); // a wet night street, 38 km/h
  if (!up || !down) return lanes.map(calm);
  const C = [64.2, -13], R = 4.4, loop = [[61, 0, -7], [60.3, 0, -9.4]];
  for (let k = 0; k <= 12; k++) { const a = Math.PI * k / 12; loop.push([C[0] - R * Math.cos(a), 0, C[1] - R * Math.sin(a)]); }
  loop.push([68.1, 0, -9.4], [67, 0, -7]);
  const points = [...up.points.slice(0, -1), ...loop, ...down.points.slice(1)];
  return lanes.filter((l) => l !== up && l !== down).map(calm).concat({ ...calm(up), points,
    slow: [[56, 62, 22, 28, 5], [58, 71, -20, -8, 3.4], [66, 73, 23, 28, 5], [58, 70, -8, 22, 7], ...(down.slow ?? [])] }); // [x0, x1, z0, z1, m/s]
}

const AHEAD = 30, LOOK_ON = 1.6; // m a driver watches; s a person's walk is thought ahead

export function createRoad() {
  const people = []; // everyone about: { x, z, vx, vz }
  const at = { s: 0, d: 0 };
  // Place on a lane nearest to (x, z), only from s0 to s0 + AHEAD: arc length and distance from the centre line.
  const project = (path, s0, s1, x, z) => {
    at.d = Infinity;
    for (let i = 1; i < path.p.length; i++) {
      if (path.cum[i] < s0 || path.cum[i - 1] > s1) continue;
      const a = path.p[i - 1], b = path.p[i], ex = b[0] - a[0], ez = b[2] - a[2], l2 = ex * ex + ez * ez;
      if (!l2 || a[1] < -1 || b[1] < -1) continue;
      const u = Math.max(0, Math.min(1, ((x - a[0]) * ex + (z - a[2]) * ez) / l2)), d = Math.hypot(x - a[0] - ex * u, z - a[2] - ez * u);
      if (d < at.d) { at.d = d; at.s = path.cum[i - 1] + u * Math.sqrt(l2); }
    }
    return at.d < Infinity;
  };
  return {
    people,
    look(sim) { // once a step
      people.length = 0;
      const v = sim.visitor, w = sim.visitorV ?? [0, 0];
      people.push({ x: v[0], z: v[2], vx: w[0], vz: w[1] });
      for (const p of sim.byKind('ped')) if (p.pos[1] > -1 && p.id !== 'visitor') people.push({ x: p.pos[0], z: p.pos[2], vx: 0, vz: 0 });
    },
    on: (poly, inside) => people.some((q) => inside(q.x, q.z, poly) || ((q.vx || q.vz) && inside(q.x + q.vx, q.z + q.vz, poly))),
    // Metres from the front bumper to the nearest person in the way of a body of this half width (Infinity: none; <= 0: beside
    // or under the body, which must not move). In the way: standing in it, or walking into it within LOOK_ON seconds.
    gap(path, s, half, wide, v) {
      const front = s + half; let g = Infinity;
      const [cx, , cz] = path.at(s), far = half + AHEAD + 2;
      for (const q of people) if (Math.abs(q.x - cx) < far && Math.abs(q.z - cz) < far) for (const u of [0, 0.5, 1, LOOK_ON]) {
        if (u && !(q.vx || q.vz)) break;
        if (!project(path, s - half, front + AHEAD, q.x + q.vx * u, q.z + q.vz * u)) continue;
        const d = at.s - front;
        if (at.d > wide + (d < 0.3 ? 0.22 : 0.42) || at.s < s - half - 0.2) continue;
        if (u && d < 0.3 && !(v < 1.5)) continue; // walking up against a flank is their own doing, unless the car is only just setting off
        g = Math.min(g, d - 0.3);
      }
      return g;
    },
    // Speed the bends ahead allow.
    cap(lane, s, v) {
      let c = Infinity;
      if (!lane.slow) return c;
      lane.bends ??= lane.slow.map(([x0, x1, z0, z1, vs]) => {
        let a = Infinity, b = -Infinity;
        for (let u = 0; u <= lane.path.len; u += 0.5) { const q = lane.path.at(u); if (q[0] >= x0 && q[0] <= x1 && q[2] >= z0 && q[2] <= z1) { a = Math.min(a, u); b = Math.max(b, u); } }
        return [a, b, vs];
      });
      for (const [a, b, vs] of lane.bends) if (s < b) c = Math.min(c, Math.sqrt(vs * vs + 2.4 * Math.max(0, a - s)));
      return c;
    },
  };
}
