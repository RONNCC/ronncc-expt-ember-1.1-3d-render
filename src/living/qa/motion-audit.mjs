// How things move in the live walk, measured at 60 pictures a second with the page's own world and poses (qa/walk-cost.mjs puts
// it together; nothing is drawn). Feet on the ground, knees, turns, starts and stops, umbrellas, cars, boats, people at tables.
//   node qa/motion-audit.mjs [--seconds 8] [--only quay] [--list]
// `seconds` is per spot; at each the visitor stands for the first part and walks for the second.
import { groundAt } from '../camera/walk.js';

export const SPOTS = [ // [name, x, z, look x, look z, walks to x, z]
  ['crossing', 20.5, 24.2, 12, 31, 8, 24.4], ['umbrellas', -22.6, 23.5, -22.9, 30, -12, 23.8], ['quay', 47, -16, 30, -24, 36, -18], ['tram stop', 22.4, 68, 18, 60, 14, 68.4],
  ['plaza', 36, 45, 40, 50, 31, 47], ['side street', 58, 2, 56, 14, 57, 12]];
const DT = 1 / 60, { hypot, abs, atan2, max, min, PI, sqrt } = Math, DEG = 180 / PI;
const wrap = (a) => a - 2 * PI * Math.floor((a + PI) / (2 * PI));
export const rank = (l, u) => { if (!l.length) return 0; const s = Float64Array.from(l).sort(); return s[Math.min(s.length - 1, Math.floor(u * s.length))]; };
const f2 = (v) => +v.toFixed(3);

// Everything about one body with bones: feet, knees, heading, head.
export function watchBody(THREE, name, bones, scale, ankle, ball, walkable) {
  const P = new THREE.Vector3(), Q = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), q = new THREE.Quaternion(), F = new THREE.Vector3();
  const b = { name, slide: [], under: [], over: [], knee: [], kneeAcc: [], yaw: [], head: [], spinNoStep: 0, startNoStep: 0, starts: 0, push: [], n: 0, run: [0, 1].map(() => ({ b: [], h: [] })), worst: null, prev: null };
  const at = (bone, y, z, out) => out.set(0, y, z).applyMatrix4(bone.matrixWorld);
  b.look = (t, near) => {
    const o = { t, feet: [], knee: [] };
    for (const s of ['L', 'R']) {
      const foot = bones[`foot${s}`]; at(foot, -ankle, ball, P); at(foot, -ankle, -0.045, Q); // under the ball, under the heel
      const g = groundAt(walkable, P.x, P.z) ?? 0, low = P.y < Q.y ? P : Q; o.feet.push({ bx: P.x, bz: P.z, by: P.y - g, hx: Q.x, hz: Q.z, hy: Q.y - (groundAt(walkable, Q.x, Q.z) ?? g), low: min(P.y, Q.y) - g, x: low.x, z: low.z });
      A.setFromMatrixPosition(bones[`shin${s}`].matrixWorld); P.setFromMatrixPosition(bones[`thigh${s}`].matrixWorld).sub(A).normalize(); B.setFromMatrixPosition(foot.matrixWorld).sub(A).normalize(); o.knee.push(Math.acos(max(-1, min(1, P.dot(B)))));
    }
    P.setFromMatrixPosition(bones.hips.matrixWorld); o.x = P.x; o.z = P.z; bones.hips.getWorldQuaternion(q); F.set(0, 0, 1).applyQuaternion(q); o.yaw = atan2(F.x, F.z);
    bones.head.getWorldQuaternion(q); F.set(0, 0, 1).applyQuaternion(q); o.head = wrap(atan2(F.x, F.z) - o.yaw);
    const p = b.prev; b.prev = o; if (!p || t - p.t > DT * 1.5 || !near) { b.since = 0; for (const r of b.run) r.b.length = r.h.length = 0; return; }
    b.n++; b.since = (b.since ?? 0) + 1; if (b.since < 3) return;
    const vx = (o.x - p.x) / DT, vz = (o.z - p.z) / DT, v = hypot(vx, vz); let moved = false;
    for (let i = 0; i < 2; i++) {
      const a = p.feet[i], c = o.feet[i]; b.under.push(max(0, -c.low)); b.over.push(max(0, min(o.feet[0].low, o.feet[1].low)));
      // on the ground: heel or ball within 12 mm for five pictures running (less is a foot that lands or leaves)
      const ballDown = a.by < 0.012 && c.by < 0.012, heelDown = a.hy < 0.012 && c.hy < 0.012, run = b.run[i]; if (!ballDown && !heelDown) moved = true;
      for (const [k, down, d] of [['b', ballDown, hypot(c.bx - a.bx, c.bz - a.bz)], ['h', heelDown, hypot(c.hx - a.hx, c.hz - a.hz)]]) if (down) run[k].push(d / DT); else run[k].length = 0;
      const mid = (l) => (l.length >= 5 ? l[l.length - 3] : null), m1 = mid(run.b), m2 = mid(run.h); if (m1 === null && m2 === null) continue;
      const sl = min(m1 ?? 9, m2 ?? 9); b.slide.push(sl); if (!b.worst || sl > b.worst[0]) b.worst = [f2(sl), f2(t), f2(v)];
    }
    const w = wrap(o.yaw - p.yaw) / DT; b.yaw.push(abs(w)); if (b.lastW !== undefined) b.head.push(abs(o.head - p.head) / DT); b.lastW = w;
    if (moved) b.lastMoved = t; b.turned = v < 0.25 ? (b.turned ?? 0) + w * DT : 0; if (moved) b.turned = 0; if (abs(b.turned) > 0.6) { b.spinNoStep++; b.turned = 0; } // half a radian with both soles down
    if (v > 0.3 && !b.going) { b.going = true; b.starts++; b.t0 = t; b.stepped = false; } if (b.going && moved) b.stepped = true; if (b.going && v < 0.08) { b.going = false; } if (b.going && !b.stepped && t - b.t0 > 0.35 && !b.told) { b.startNoStep++; b.told = true; } if (!b.going) b.told = false;
    if (p.kv) for (let i = 0; i < 2; i++) { const k = (o.knee[i] - p.knee[i]) / DT; b.knee.push(abs(k)); b.kneeAcc.push(abs(k - p.kv[i]) / DT); } o.kv = [0, 1].map((i) => (o.knee[i] - p.knee[i]) / DT);
    const side = abs(-vx * Math.cos(o.yaw) + vz * Math.sin(o.yaw)); if (v > 0.1) b.push.push(side); b.v = v;
  };
  return b;
}
export const summary = (list) => { const all = (k) => { const o = []; for (const b of list) for (const v of b[k]) o.push(v); return o; }, s = all('slide'), k = all('knee'), ka = all('kneeAcc'), y = all('yaw'), h = all('head'), sd = all('push'), sum = (q) => list.reduce((n, b) => n + b[q], 0);
  return { people: list.length, seconds: f2(sum('n') / 60), slide: { median: f2(rank(s, 0.5)), p95: f2(rank(s, 0.95)), p99: f2(rank(s, 0.99)), over5cm: f2(s.filter((v) => v > 0.05).length / max(1, s.length)) }, underMm: f2(1000 * rank(all('under'), 0.99)), floatMm: f2(1000 * rank(all('over'), 0.99)),
    kneeDegS: { p99: Math.round(DEG * rank(k, 0.99)), most: Math.round(DEG * rank(k, 1)) }, kneeSnaps: ka.filter((v) => v > 300).length, yawDegS: { p99: Math.round(DEG * rank(y, 0.99)), most: Math.round(DEG * rank(y, 1)) }, headDegS: { p95: Math.round(DEG * rank(h, 0.95)), most: Math.round(DEG * rank(h, 1)) },
    sideways: { p95: f2(rank(sd, 0.95)), most: f2(rank(sd, 1)) }, turnsWithoutStep: sum('spinNoStep'), starts: sum('starts'), startsWithoutStep: sum('startNoStep') }; };

export async function motion({ seconds = 8, only = null, world = null } = {}) {
  const { buildWalk } = await import('./walk-cost.mjs'), w = world ?? await buildWalk(), { THREE, reader, scene } = w, walkable = w.district.walkable, traffic = reader.sim.systems.find((s) => s.name === 'traffic');
  let t = w.t0 ?? 0; for (let u = 0; !w.t0 && u < 14; u += 0.5) reader.at(t = u);
  const crowd = new Map(), locals = new Map(), swings = new Map(), cars = new Map(), R = { overlaps: 0, pairsSeen: 0, nearVisitor: [] };
  for (const [name, x, z, lx, lz, x1, z1] of SPOTS) {
    if (only && !name.includes(only)) continue;
    const N = Math.round(seconds * 60), half = N * 0.4; let px = x, pz = z; const d = hypot(x1 - x, z1 - z);
    for (let i = 0; i < N; i++) {
      if (i > half) { const u = min(1, ((i - half) * DT * 1.4) / d); px = x + (x1 - x) * u; pz = z + (z1 - z) * u; }
      t += DT; reader.sim.visitor = [px, 0.15, pz];
      w.at([px, pz], i > half ? [px + (x1 - x), 1.5, pz + (z1 - z)] : [lx, 1.5, lz]); w.frame(t);
      const near = [];
      for (const q of w.people.peds) {
        const p = q.p, g = p.group; if (!g.visible) continue; const dist = hypot(q.drawn.x - px, q.drawn.z - pz); if (dist > 12) continue; near.push(q);
        let b = crowd.get(q.id); if (!b) crowd.set(q.id, b = watchBody(THREE, q.id, p.bones, 1, p.rest.footL.y, p.rest.toeL.z - p.rest.footL.z, walkable)); b.look(t, true); if (dist < 1) R.nearVisitor.push(dist);
        if (q.swing && q.side && reader.at(t).get(q.id)?.a[2] > 0.5) { let s = swings.get(q.id); if (!s) swings.set(q.id, s = { still: [], walk: [], x: [], t: [] }); const a = hypot(q.swing.x, q.swing.z) * DEG; ((b.v ?? 0) > 0.4 ? s.walk : s.still).push(a); s.x.push(q.swing.x); s.t.push(t); }
      }
      for (let a = 0; a < near.length; a++) for (let c = a + 1; c < near.length; c++) { const A = near[a], C = near[c]; R.pairsSeen++; if (hypot(A.drawn.x - C.drawn.x, A.drawn.z - C.drawn.z) < 0.38 && abs(A.drawn.y - C.drawn.y) < 0.5) R.overlaps++; }
      for (const o of w.locals.group.getObjectByName('local_people')?.children ?? []) { if (!o.visible) continue; const e = o.matrixWorld.elements; if (hypot(e[12] - px, e[14] - pz) > 12) continue;
        let b = locals.get(o.name); if (!b) { const bones = {}; o.traverse((c) => { if (c.isBone) bones[c.name.slice(o.name.length + 1)] = c; }); let sk; o.traverse((c) => { if (c.isSkinnedMesh) sk = c.skeleton; });
          const r = (n) => sk.boneInverses[sk.bones.indexOf(bones[n])].elements, y = -r('footL')[13], bz = -r('toeL')[14] + r('footL')[14]; locals.set(o.name, b = watchBody(THREE, o.name, bones, 1, y, bz, walkable)); }
        b.look(t, true); }
      for (const c of traffic.cars) { let k = cars.get(c.id); if (!k) cars.set(c.id, k = { a: [], j: [], v: c.v, yaw: null, w: [] }); const e = reader.at(t).get(c.id); const yaw = atan2(2 * (e.quat[3] * e.quat[1]), 1 - 2 * e.quat[1] ** 2);
        if (k.at && hypot(e.pos[0] - k.at[0], e.pos[2] - k.at[1]) < 1) { k.yaw = wrap(yaw - k.yaw0) / DT; k.w.push(abs(k.yaw)); } k.at = [e.pos[0], e.pos[2]]; k.yaw0 = yaw;
        if (i % 6) continue; const a = (c.v - k.v) / DT / 6, back = c.s < (k.s ?? c.s); k.s = c.s; if (!back && i) { if (a < -4.2 && (R.hard ??= []).length < 12) R.hard.push(`${c.id} t ${t.toFixed(1)} v ${k.v.toFixed(1)} a ${a.toFixed(1)}`); k.a.push(abs(a)); if (k.la !== undefined) k.j.push(abs(a - k.la) / DT / 6); k.la = a; } k.v = c.v; }
    }
  }
  const sw = [...swings.values()], cross = (x, ts) => { let m = 0, n = 0, run = 0; const M = x.reduce((a, b) => a + b, 0) / x.length; for (let i = 1; i < x.length; i++) { if (ts[i] - ts[i - 1] > 0.05) continue; run += ts[i] - ts[i - 1]; if ((x[i] - M) * (x[i - 1] - M) < 0) n++; } return run ? n / 2 / run : m; };
  const C = [...cars.values()], cat = (k) => C.flatMap((c) => c[k]);
  R.crowd = summary([...crowd.values()]); R.locals = summary([...locals.values()]); R.worst = [...crowd.values(), ...locals.values()].filter((b) => b.worst).sort((a, b) => b.worst[0] - a.worst[0]).slice(0, 8).map((b) => `${b.name} ${b.worst.join(' ')}`);
  R.localWorst = [...locals.values()].filter((b) => b.slide.length > 30).map((b) => [b.name, f2(rank(b.slide, 0.95))]).sort((a, b) => b[1] - a[1]).slice(0, 6).map((v) => v.join(' '));
  R.umbrella = { people: sw.length, walkDeg: { median: f2(rank(sw.flatMap((s) => s.walk), 0.5)), p95: f2(rank(sw.flatMap((s) => s.walk), 0.95)), most: f2(rank(sw.flatMap((s) => s.walk), 1)) }, stillDeg: { median: f2(rank(sw.flatMap((s) => s.still), 0.5)), p95: f2(rank(sw.flatMap((s) => s.still), 0.95)) }, hz: f2(rank(sw.filter((s) => s.x.length > 120).map((s) => cross(s.x, s.t)), 0.5)) };
  R.cars = { accel: { p95: f2(rank(cat('a'), 0.95)), p99: f2(rank(cat('a'), 0.99)), most: f2(rank(cat('a'), 1)) }, jerk: { p95: f2(rank(cat('j'), 0.95)), p99: f2(rank(cat('j'), 0.99)) }, yawDegS: f2(DEG * rank(cat('w'), 0.999)) };
  R.closest = f2(R.nearVisitor.length ? Math.min(...R.nearVisitor) : 9); delete R.nearVisitor; w.t0 = t; R.crowdBodies = crowd; return R;
}

// What floats, on the water of the moment: heights and tilts over a minute, their size and period.
export function floats(w, seconds = 60) {
  const out = {}, seen = [];
  w.scene.traverse((o) => { if (/sampan|junk|walla|boat|ferry\.hull|launch/i.test(o.name) && !o.userData.seen) seen.push(o); });
  const tr = new Map(seen.map((o) => [o, { y: [], r: [], p: [] }])), up = new w.THREE.Vector3(), fw = new w.THREE.Vector3(), T0 = 100;
  for (let t = T0; t < T0 + seconds; t += 0.1) { w.district.update?.(t); for (const [o, k] of tr) { k.y.push(o.position.y); up.set(0, 1, 0).applyQuaternion(o.quaternion); fw.set(1, 0, 0).applyQuaternion(o.quaternion); k.p.push(Math.asin(fw.y)); k.r.push(Math.asin(max(-1, min(1, up.x * -fw.z + up.z * fw.x)))); } }
  const per = (l) => { const m = l.reduce((a, b) => a + b, 0) / l.length; let n = 0; for (let i = 1; i < l.length; i++) if ((l[i] - m) * (l[i - 1] - m) < 0) n++; return n > 1 ? f2(2 * l.length * 0.1 / n) : 0; }, size = (l) => max(...l) - min(...l);
  for (const [o, k] of tr) if (size(k.y) + size(k.r) + size(k.p) > 1e-4) out[o.name] = { heaveM: f2(size(k.y)), rollDeg: f2(DEG * size(k.r)), rollS: per(k.r), pitchDeg: f2(DEG * size(k.p)), pitchS: per(k.p) };
  return out;
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
  const { buildWalk } = await import('./walk-cost.mjs'), w = await buildWalk(), R = await motion({ seconds: +arg('seconds', 8), only: arg('only', null), world: w });
  delete R.crowdBodies; console.dir(R, { depth: 4, breakLength: 160 }); console.dir({ boats: floats(w) }, { depth: 4, breakLength: 160 });
  process.exit(0);
}
