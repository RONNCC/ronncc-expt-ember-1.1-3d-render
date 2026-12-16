// rigs.js — virtual cinematographer: compile a shot *intent* into contract shot JSON (the camera/shot.js format).
//
// A rig is a pure function (t, ctx) -> {pos, target, fov}, ctx = {t0, t1, reader}. compile() samples it into catmull
// keys, so output is deterministic and every t evaluates the same whatever was evaluated before (seekable).
// Actor rigs (follow, pov) read a TapeReader through a centred window average (no filter state). Without a tape,
// compile() emits shot.js's native `follow` block from the intent's heading/speed hints instead
// (shortcut: fixed heading and speed, exact once re-baked with --tape).
//
// Intent: {name, t0, t1, fps?, res?, keyStep?, rig:{type, ...}, rack?:{from, to, t0?, t1?}, dof?:{focusDist?, fstop}}
//   dolly  {from:{pos,target,fov}, to:{...}, ease?}         crane {from, to, height, ease?}   (height = arc lift at mid-move)
//   orbit  {center, radius, deg, startDeg?, height?, fov?, ease?}
//   follow {actor, pick?, offsetLocal, lookAhead?, lookHeight?, smoothingFrames?, fov?, heading?, speed?}
//   pov    {actor, pick?, eyeOffset, look?, smoothingFrames?, fov?, heading?}
//   pick {kind?, variant?, near:[x,y,z], t?} chooses, on the tape, the actor closest to `near` at time t (default: the
//   closest pass within t0..t1).
//   Actor-local frame: x forward, y up, z right (L4 car/tram models face +x).
// Output = the intent plus interp/keys (and follow when unbaked), so a shot file is itself a valid intent.
// CLI: node camera/rigs.js <intent.json> [--tape out/m1] > /tmp/x.json   (not straight onto the intent: `>` truncates it first)
import { loadTape, TapeReader } from '../sim/tape.js';

const STEP = 1 / 30; // tape sample step of the smoothing windows (same as camera/shot.js)
const ZEBRA = [14, 0.02, 32]; // crossing anchor; unbaked keys' target, only used if the actor is missing from the tape

const R = (v) => Math.round(v * 1e4) / 1e4;
const lerp = (a, b, u) => a + (b - a) * u;
const lerp3 = (a, b, u) => a.map((v, i) => lerp(v, b[i], u));
const add = (a, b) => a.map((v, i) => v + b[i]);
const progress = (t, c, ease = true) => {
  const u = Math.min(1, Math.max(0, (t - c.t0) / (c.t1 - c.t0)));
  return ease ? u * u * (3 - 2 * u) : u; // smoothstep: the move starts and ends at rest
};
// actor-local [forward, up, right] -> world, for world forward [fx, fz]; right = forward × up = [-fz, 0, fx]
const toWorld = ([a, b, c], [fx, fz]) => [a * fx - c * fz, b, a * fz + c * fx];
const unit = ([x, z]) => { const m = Math.hypot(x, z) || 1; return [x / m, z / m]; };

// Centred average over `frames` tape samples of an actor's position and of its forward (quat applied to +x, on xz).
// Pure function of t, so seeking is exact. null when the actor is absent in every sample.
export function smoothedPose(reader, id, t, frames = 1) {
  const half = Math.floor(frames / 2), p = [0, 0, 0], f = [0, 0];
  let n = 0;
  for (let k = -half; k <= half; k++) {
    const s = reader.at(t + k * STEP).get(id);
    if (!s) continue;
    const [x, y, z, w] = s.quat;
    p[0] += s.pos[0]; p[1] += s.pos[1]; p[2] += s.pos[2];
    f[0] += 1 - 2 * (y * y + z * z); f[1] += 2 * (x * z - w * y);
    n++;
  }
  return n ? { pos: p.map((v) => v / n), fwd: f[0] || f[1] ? unit(f) : [1, 0] } : null;
}

export const dolly = (from, to, { ease = true } = {}) => (t, c) => {
  const u = progress(t, c, ease);
  return { pos: lerp3(from.pos, to.pos, u), target: lerp3(from.target, to.target, u), fov: lerp(from.fov ?? 40, to.fov ?? from.fov ?? 40, u) };
};

export const crane = (from, to, height = 0, { ease = true } = {}) => {
  const d = dolly(from, to, { ease });
  return (t, c) => {
    const s = d(t, c), u = progress(t, c, ease);
    s.pos[1] += 4 * height * u * (1 - u);
    return s;
  };
};

export const orbit = (center, radius, deg, { startDeg = 0, height = 2, fov = 40, ease = true } = {}) => (t, c) => {
  const a = ((startDeg + deg * progress(t, c, ease)) * Math.PI) / 180;
  return { pos: [center[0] + radius * Math.cos(a), center[1] + height, center[2] + radius * Math.sin(a)], target: center.slice(), fov };
};

// Chase: camera at offsetLocal in the actor's smoothed frame, looking at where the actor will be lookAhead s later.
export const follow = (actorId, offsetLocal, lookAhead = 0.5, smoothingFrames = 15, { lookHeight = 1, fov = 40 } = {}) => (t, c) => {
  const p = smoothedPose(c.reader, actorId, t, smoothingFrames);
  if (!p) return null;
  const q = smoothedPose(c.reader, actorId, t + lookAhead, smoothingFrames) ?? p;
  return { pos: add(p.pos, toWorld(offsetLocal, p.fwd)), target: add(q.pos, [0, lookHeight, 0]), fov };
};

// Ride an actor: eye fixed in its frame, looking along `look` (actor-local).
export const pov = (actorId, eyeOffset, { look = [10, 0, 0], smoothingFrames = 3, fov = 55 } = {}) => (t, c) => {
  const p = smoothedPose(c.reader, actorId, t, smoothingFrames);
  if (!p) return null;
  const pos = add(p.pos, toWorld(eyeOffset, p.fwd));
  return { pos, target: add(pos, toWorld(look, p.fwd)), fov };
};

// Eased focus pull from dist0 to dist1 over [t0, t1] (default: the whole shot).
export const rackFocus = (dist0, dist1, { t0, t1 } = {}) => (t, c) => lerp(dist0, dist1, progress(t, { t0: t0 ?? c.t0, t1: t1 ?? c.t1 }));

const RIGS = {
  dolly: (r) => dolly(r.from, r.to, r),
  crane: (r) => crane(r.from, r.to, r.height, r),
  orbit: (r) => orbit(r.center, r.radius, r.deg, r),
  follow: (r) => follow(r.actor, r.offsetLocal, r.lookAhead, r.smoothingFrames, r),
  pov: (r) => pov(r.actor, r.eyeOffset, r),
};

// The actor matching pick.kind / pick.variant (a2) closest to pick.near at pick.t, or at any time in [t0, t1].
export function pickActor(reader, { pick, actor }, t0, t1) {
  const kinds = reader.tape?.meta?.actors ?? {};
  let best = actor, bestD = Infinity;
  if (pick.t !== undefined) t0 = t1 = pick.t;
  for (let t = t0; t <= t1 + 1e-9; t += 0.25) {
    for (const [id, s] of reader.at(t)) {
      if ((pick.kind && kinds[id]?.kind !== pick.kind) || (pick.variant !== undefined && Math.round(s.a[2]) !== pick.variant)) continue;
      const d = Math.hypot(s.pos[0] - pick.near[0], s.pos[2] - pick.near[2]);
      if (d < bestD) { bestD = d; best = id; }
    }
  }
  return best;
}

// Unbaked actor rig -> shot.js native follow (world offsets from the heading hint; keys' pos relative to the actor).
function nativeFollow(r) {
  const h = unit(r.heading ?? [1, 0]), window = 2 * Math.floor((r.smoothingFrames ?? (r.type === 'pov' ? 3 : 15)) / 2) * STEP;
  if (r.type === 'pov') {
    const offset = toWorld(r.eyeOffset, h);
    return { actorId: r.actor, offset: offset.map(R), lookOffset: add(offset, toWorld(r.look ?? [10, 0, 0], h)).map(R), window: R(window) };
  }
  const ahead = (r.lookAhead ?? 0.5) * (r.speed ?? 0);
  return { actorId: r.actor, offset: toWorld(r.offsetLocal, h).map(R), lookOffset: [h[0] * ahead, r.lookHeight ?? 1, h[1] * ahead].map(R), window: R(window) };
}

export function compile(intent, reader = null) {
  const { name, t0, t1, fps = 30, res = [1280, 640], keyStep, rack, dof } = intent;
  let rig = intent.rig;
  const actorRig = rig.type === 'follow' || rig.type === 'pov';
  if (!RIGS[rig.type]) throw new Error(`unknown rig type ${rig.type}`);
  if (actorRig && reader && rig.pick) rig = { ...rig, actor: pickActor(reader, rig, t0, t1) };
  const shot = { name, t0, t1, fps, res, interp: 'catmull', keys: [] };
  const c = { t0, t1, reader };
  const baked = !actorRig || reader;
  const at = baked ? RIGS[rig.type](rig) : () => ({ pos: [0, 0, 0], target: ZEBRA, fov: rig.fov ?? 40 });
  const focus = rack && rackFocus(rack.from, rack.to, rack);
  // unbaked actor keys are constant, so two suffice unless they carry a focus rack
  const step = keyStep ?? (!baked && !rack ? t1 - t0 : actorRig && reader ? 0.25 : 0.5);
  const n = Math.ceil((t1 - t0) / step - 1e-9);
  for (let i = 0; i <= n; i++) {
    const t = Math.min(t0 + i * step, t1), s = at(t, c);
    if (!s) throw new Error(`actor ${rig.actor} is not on the tape at t=${t}`);
    const k = { t: R(t), pos: s.pos.map(R), target: s.target.map(R), fov: R(s.fov) };
    if (focus) k.focus = R(focus(t, c));
    shot.keys.push(k);
  }
  if (!baked) shot.follow = nativeFollow(rig);
  // keys[].focus carries the rack (shot.js splines it); dof.focusDist is the end value for readers that ignore keys[].focus.
  if (dof || rack) shot.dof = { ...dof, focusDist: rack ? rack.to : dof.focusDist ?? 'follow', fstop: dof?.fstop ?? 2.8 };
  shot.rig = rig;
  if (rack) shot.rack = rack;
  if (keyStep !== undefined) shot.keyStep = keyStep;
  return shot;
}

// Readable JSON: numeric arrays inline, one key per line.
export function format(shot) {
  const body = JSON.stringify({ ...shot, keys: '@KEYS@' }, null, 2).replace(/\[\s+([^[\]{}]*?)\s+\]/g, (_, s) => `[${s.replace(/\s*\n\s*/g, ' ')}]`);
  return body.replace('"@KEYS@"', `[\n${shot.keys.map((k) => '    ' + JSON.stringify(k)).join(',\n')}\n  ]`) + '\n';
}

async function cli([intentPath, flag, base]) {
  const fs = await import('node:fs/promises'); // dynamic: keeps this module loadable in the browser (as sim/tape.js does)
  const intent = JSON.parse(await fs.readFile(intentPath, 'utf8'));
  let reader = null;
  if (flag === '--tape') {
    const bin = await fs.readFile(base + '.tape.bin');
    reader = new TapeReader(loadTape(await fs.readFile(base + '.tape.json', 'utf8'), bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength)));
  }
  process.stdout.write(format(compile(intent, reader)));
}

if (typeof process !== 'undefined' && /rigs\.js$/.test(process.argv?.[1] ?? '')) {
  cli(process.argv.slice(2)).catch((e) => { console.error(e.message); process.exit(1); });
}
