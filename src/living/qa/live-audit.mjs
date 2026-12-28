// The live walk as someone standing in it sees it: what pops, what hits the visitor, who walks through things or gets stuck,
// where the people are, and what a second of it costs. No pictures.
//   node qa/live-audit.mjs [--seconds 240] [--quiet]
import fs from 'node:fs';
import { buildWorld } from './world.mjs';
import { createLive } from '../sim/live.js';
import { loadSystems } from '../systems.js';

const CAR = [2.35, 0.9], BUS = [3.1, 1.03], TRAM = [5.5, 1.5]; // half length, half width
export const ZONES = { // [x0, x1, z0, z1], first match
  pier: [-40, -14, -130, -33.4], harbour: [-41, 81, -33.4, -10], alley: [35.5, 40.5, -10, 22], side: [53.5, 74.5, -10, 22],
  road: [-41, 81, 22, 42], plaza: [26, 44, 42, 52], tram: [-41, 81, 52, 70.5], market: [-41, 81, 70.5, 81],
};
export const zoneOf = (x, z) => Object.keys(ZONES).find((k) => { const b = ZONES[k]; return x >= b[0] && x <= b[1] && z >= b[2] && z <= b[3]; }) ?? 'none';
// Where the visitor goes: [seconds to stay, x, z] after walking there at 1.6 m/s, over any road.
export const TOUR = [[6, 20.5, 24.2], [14, 5, 27.5], [3, 5, 40], [9, -10, 33.5], [2, -10, 24.5], [6, 38, 24], [2, 38, -8], [5, 46, -15], [16, 61, -8], [3, 72, -12], [12, 67, 8], [2, 56, 12],
  [3, 56, 23], [8, 34, 40], [3, 32, 54], [12, 23.5, 57.5], [16, 30, 60.6], [3, 30, 67], [10, 17, 69], [4, 36, 72]];

const hidden = (e) => e.pos[1] < -2 || e.pos[0] < -39.6 || e.pos[0] > 79.6; // behind the pictures that close the road ends (nose 2.3 m further)
const overlap = (e, h, x, z, r) => {
  const [qx, qy, qz, qw] = e.quat, fx = 1 - 2 * (qy * qy + qz * qz), fz = 2 * (qx * qz - qw * qy), dx = x - e.pos[0], dz = z - e.pos[2];
  return Math.abs(dx * fx + dz * fz) < h[0] + r && Math.abs(-dx * fz + dz * fx) < h[1] + r;
};

export async function audit({ seconds = 240, tour = TOUR, world = null } = {}) {
  const { district } = world ?? await buildWorld({ names: false });
  const story = JSON.parse(fs.readFileSync(new URL('../story/opening20.json', import.meta.url)));
  const b0 = performance.now(), live = await createLive(district, { story, loadSystems: (s) => loadSystems(undefined, s) }), buildMs = performance.now() - b0;
  const R = { seconds, buildMs, msPerSecond: 0, worstMs: 0, carPops: [], pedJumps: [], carHits: [], tramHits: [], inSolid: 0, inLocal: 0, inVisitor: 0, inVehicle: 0, stuck: new Set(), standing: {}, zones: {}, doorMost: 0, doorMean: 0, trips: 0, boarded: 0, alighted: 0, carsGone: 0, crowdMost: 0, samples: 0, hitSpots: {} };
  const seats = (district.locals ?? []).filter((l) => !l.path).map((l) => l.pos), solids = district.solids;
  let last = live.at(0), leg = 0, stay = tour[0][0], v = [tour[0][1], 0.15, tour[0][2]], cpu = 0, hit = null;
  const still = new Map(), N = seconds * 30;
  live.sim.visitor = v;
  for (let i = 1; i <= N; i++) {
    const t = i / 30;
    if (stay > 0) stay -= 1 / 30;
    else {
      const [, x, z] = tour[leg + 1] ?? tour[leg = 0], dx = x - v[0], dz = z - v[2], d = Math.hypot(dx, dz), s = 1.6 / 30;
      if (d <= s) { leg++; stay = tour[leg][0]; } else v = [v[0] + dx / d * s, 0.02, v[2] + dz / d * s];
    }
    live.sim.visitor = v;
    const c0 = performance.now(), s = live.at(t), c1 = performance.now() - c0; cpu += c1; R.worstMs = Math.max(R.worstMs, c1);
    let bump = null;
    for (const [id, e] of s) {
      const a = last.get(id) ?? e, d = Math.hypot(e.pos[0] - a.pos[0], e.pos[2] - a.pos[2]);
      if (e.kind === 'car' || e.kind === 'tram') {
        if (d > 3 && !(hidden(a) && hidden(e))) R.carPops.push([+t.toFixed(1), id, a.pos.map((q) => +q.toFixed(1)), e.pos.map((q) => +q.toFixed(1))]);
        else if (d > 0.01 && e.pos[1] > -1 && overlap(e, e.kind === 'tram' ? TRAM : Math.round(e.a[2]) === 1 ? BUS : CAR, v[0], v[2], 0.2)) bump = { t: +t.toFixed(1), id, speed: +(d * 30).toFixed(1), at: [v[0], v[2]].map((q) => +q.toFixed(1)) };
        continue;
      }
      if (e.kind !== 'ped') continue;
      const [x, y, z] = e.pos;
      if (y < -20 || a.pos[1] < -20) { still.delete(id); if (y < -20 && a.pos[1] > -20) R.boarded++; if (y > -20 && a.pos[1] < -20) R.alighted++; continue; }
      if (t > 0.1 && d > 0.35) R.pedJumps.push([+t.toFixed(1), id, a.pos.map((q) => +q.toFixed(1)), e.pos.map((q) => +q.toFixed(1))]);
      if (Math.hypot(x - v[0], z - v[2]) < 0.4) R.inVisitor++;
      if (i % 15) continue;
      R.samples++;
      const zone = zoneOf(x, z); R.zones[zone] = (R.zones[zone] ?? 0) + 1;
      if (solids.sample(x, z) < 0.08) { R.inSolid++; const k = `${Math.round(x / 2) * 2},${Math.round(z / 2) * 2}`; R.hitSpots[k] = (R.hitSpots[k] ?? 0) + 1; }
      for (const q of seats) if (Math.hypot(x - q[0], z - q[2]) < 0.38) R.inLocal++;
      if (y < 0.3 && !(z > 58.8 && z < 62.4)) for (const c of s.values()) if ((c.kind === 'car' || c.kind === 'tram') && c.pos[1] > -1 && Math.abs(c.pos[0] - x) < 8 && overlap(c, c.kind === 'tram' ? TRAM : CAR, x, z, 0)) { R.inVehicle++; const k = `${c.kind} ${x.toFixed(0)},${z.toFixed(0)}`; R.hitSpots[k] = (R.hitSpots[k] ?? 0) + 1; }
      const w = still.get(id); if (!w || Math.hypot(w.x - x, w.z - z) > 0.8) still.set(id, { x, z, t }); else if (t - w.t > 40) { R.stuck.add(id); R.standing[`${id} ${x.toFixed(0)},${z.toFixed(0)}`] = Math.round(t - w.t); }
    }
    if (bump) { if (!hit || hit.id !== bump.id) { hit = bump; hit.most = 0; (bump.id === 'tram0' ? R.tramHits : R.carHits).push(hit); } hit.most = Math.max(hit.most, bump.speed); hit.last = t; } else if (hit && t - hit.last > 1) hit = null;
    if (i % 15 === 0) {
      const P = [...s.values()].filter((e) => e.kind === 'ped' && e.pos[1] > -20), door = P.filter((e) => Math.hypot(e.pos[0] - 18.4, e.pos[2] - 53.4) < 3).length;
      R.doorMost = Math.max(R.doorMost, door); R.doorMean += door / (N / 15);
      for (const p of P) R.crowdMost = Math.max(R.crowdMost, P.filter((q) => Math.hypot(q.pos[0] - p.pos[0], q.pos[2] - p.pos[2]) < 2).length);
    }
    last = s;
  }
  R.msPerSecond = cpu / seconds;
  for (const k in R.zones) R.zones[k] = +(R.zones[k] / (N / 15)).toFixed(1);
  R.stuck = [...R.stuck];
  return R;
}

if (process.argv[1]?.endsWith('live-audit.mjs')) {
  const i = process.argv.indexOf('--seconds'), R = await audit({ seconds: i > 0 ? +process.argv[i + 1] : 240 });
  const short = (l) => ({ n: l.length, first: l.slice(0, 12).map((q) => JSON.stringify(q)) });
  console.log({ ...R, carPops: short(R.carPops), pedJumps: short(R.pedJumps), carHits: short(R.carHits), tramHits: short(R.tramHits), stuck: R.stuck.length, hitSpots: Object.entries(R.hitSpots).sort((a, b) => b[1] - a[1]).slice(0, 12).join(' | ') });
}
