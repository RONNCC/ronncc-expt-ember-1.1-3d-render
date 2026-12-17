// check-shot.mjs — automatic QA of camera shots (src/living/shots/*.json): geometry from tape + district + shot json
// (no rendering), optional low-res image checks through render-shot.mjs. Exit 1 on any FAIL. Docs: qa/README.md.
// Usage: node qa/check-shot.mjs shots/*.json [--tape out/m1] [--out out/qa] [--images] [--res 320] [--every 6] [--chrome path]
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as THREE from 'three';
import { evalShot, frameCount, frameTime } from '../camera/shot.js';
import { loadTape, TapeReader } from '../sim/tape.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

// Thresholds: [WARN, FAIL] (value above the number trips it unless the row says "below"). Calibrated on shots/ at 2026-12-16.
export const LIMITS = {
  speed: [20, 60],          // m/s camera speed
  accel: [15, 60],          // m/s^2
  jerk: [150, 600],         // m/s^3 (fps finite differences)
  pan: [60, 150],           // deg/s view-direction rate
  fovRate: [15, 40],        // deg/s
  fovStep: [2, 6],          // deg between consecutive frames
  clearance: [0.3, 0],      // m camera -> nearest collider or ground: WARN below 0.3 (near-plane risk), FAIL inside
  inFrame: [90, 70],        // % of frames the follow target is inside the frame: WARN/FAIL below
  size: [4, 1.5],           // % of frame height the follow target spans (median): WARN/FAIL below
  sizeMax: [90, 150],       // ... and above
  occluded: [25, 60],       // % of frames a collider sits between camera and follow target
  black: 5, blown: 235,     // mean luma (0..255) of a frame; 5 (was 10): darkest real frames measured mean 8 (shopfront night dolly, 2026-12-16), broken renders are ~0
  blownFrac: 0.6,           // fraction of pixels >= 250 counted as blown
  flicker: [5, 12, 12],     // [WARN ratio, abs floor, FAIL ratio]: mean abs luma diff of consecutive sampled frames vs the shot's median diff
  edge: [0.03, 0.012],      // fraction of pixels with gradient > 24: WARN/FAIL below, per frame
  edgeFrames: [20, 50],     // % of frames below `edge` that WARN/FAIL
};
// m: camera closer than this to its follow actor = rides it (pov shot), target frustum checks skipped (~half body length + 1)
const CARRY = { ped: 1, car: 3, tram: 6.5, ferry: 15, prop: 1 };
const ACTOR_H = { ped: 1.75, car: 1.5, tram: 3.6, ferry: 8, prop: 0.6 }; // m, projected-size heuristic; default 1.5

const f2 = (v, n = 2) => (Number.isFinite(v) ? +v.toFixed(n) : v);
const grade = (v, [w, f], below = false) => (below ? (v < f ? 'FAIL' : v < w ? 'WARN' : 'PASS') : (v > f ? 'FAIL' : v > w ? 'WARN' : 'PASS'));
const ORDER = { PASS: 0, WARN: 1, FAIL: 2 };
const worst = (rows) => rows.reduce((a, r) => (ORDER[r.status] > ORDER[a] ? r.status : a), 'PASS');
const row = (check, status, detail) => ({ check, status, detail });

// ---- pure geometry (unit-tested) ----

// Oriented collider: {type:'box', center, half, rotY} -> world->local matrix and AABB-in-local.
export function prepCollider(c) {
  const world = new THREE.Matrix4().compose(new THREE.Vector3(...c.center), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), c.rotY ?? 0), new THREE.Vector3(1, 1, 1));
  const h = new THREE.Vector3(...c.half);
  return { inv: world.clone().invert(), box: new THREE.Box3(h.clone().negate(), h), half: h };
}

// Distance from point p ([x,y,z]) to the collider's surface; 0 when inside (insideness reported separately).
export function pointBox(pc, p) {
  const q = new THREE.Vector3(...p).applyMatrix4(pc.inv);
  const d = new THREE.Vector3(Math.max(Math.abs(q.x) - pc.half.x, 0), Math.max(Math.abs(q.y) - pc.half.y, 0), Math.max(Math.abs(q.z) - pc.half.z, 0));
  const inside = Math.abs(q.x) < pc.half.x && Math.abs(q.y) < pc.half.y && Math.abs(q.z) < pc.half.z;
  return { dist: d.length(), inside };
}

// True if the open segment a->b crosses the collider.
export function segmentHitsBox(pc, a, b) {
  const la = new THREE.Vector3(...a).applyMatrix4(pc.inv), lb = new THREE.Vector3(...b).applyMatrix4(pc.inv);
  const dir = lb.clone().sub(la), len = dir.length();
  if (!len) return false;
  const hit = new THREE.Ray(la, dir.divideScalar(len)).intersectBox(pc.box, new THREE.Vector3());
  return !!hit && hit.distanceTo(la) < len;
}

// Project world point through a shot camera (vertical fov in degrees, as player.js): NDC x/y in [-1,1] when on screen,
// depth = metres along the view axis (<= 0 behind the camera), heightFrac = fraction of frame height `h` metres span there.
export function makeCamera(cam, aspect) {
  const c = new THREE.PerspectiveCamera(cam.fov, aspect, 0.05, 900);
  c.position.set(...cam.pos);
  c.lookAt(...cam.target);
  c.updateMatrixWorld(true);
  return c;
}
export function project(camera, p, h = 0) {
  const v = new THREE.Vector3(...p), depth = -v.clone().applyMatrix4(camera.matrixWorldInverse).z;
  const n = v.project(camera);
  const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
  return { x: n.x, y: n.y, depth, onScreen: depth > 0 && Math.abs(n.x) <= 1 && Math.abs(n.y) <= 1, heightFrac: depth > 0 ? h / (2 * depth * tan) : 0 };
}

// ---- geometric pass ----

export async function buildQaDistrict() {
  // crossing + harbour merged as player.js / record.mjs do; no navmesh (not needed, slow wasm init)
  const crossing = await import('../district/crossing.js');
  const parts = [crossing.buildDistrict(THREE, { seed: 1723 })];
  try {
    const harbour = await import('../district/harbour.js');
    const { mergeDistricts } = await import('../district/merge.js');
    return mergeDistricts(THREE, parts[0], harbour.buildDistrict(THREE, { seed: 1723 }));
  } catch (e) { if (e.code !== 'ERR_MODULE_NOT_FOUND') throw e; return parts[0]; }
}

export function loadTapeReader(base) {
  const bin = fs.readFileSync(base + '.tape.bin');
  return new TapeReader(loadTape(fs.readFileSync(base + '.tape.json', 'utf8'), bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength)));
}

const median = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)] ?? 0; };
const max = (a) => a.reduce((m, v) => Math.max(m, v), 0);
const pct = (n, d) => (d ? (100 * n) / d : 0);

export function geometricChecks(shot, reader, colliders) {
  const rows = [];
  const fps = shot.fps || 30, N = frameCount(shot), [W, H] = shot.res || [1280, 640], aspect = W / H;
  const meta = reader.tape.meta, tapeEnd = (meta.frames - 1) / meta.fps;

  // 5. timing: shot window inside the tape and keys sane
  const keys = shot.keys ?? [];
  const bad = [];
  if (!(shot.t1 > shot.t0)) bad.push('t1<=t0');
  if (shot.t0 < 0) bad.push('t0<0');
  if (!keys.length) bad.push('no keys');
  keys.forEach((k, i) => {
    if (i && !(k.t > keys[i - 1].t)) bad.push(`key ${i} t not increasing`);
    if (![...k.pos, ...k.target, k.fov].every(Number.isFinite)) bad.push(`key ${i} non-finite`);
    if (!(k.fov >= 5 && k.fov <= 120)) bad.push(`key ${i} fov ${k.fov}`);
  });
  const overrun = shot.t1 - tapeEnd;
  const keyGap = keys.length ? Math.max(keys[0].t - shot.t0, shot.t1 - keys[keys.length - 1].t, 0) : 0;
  rows.push(row('timing', bad.length || overrun > 1e-6 ? 'FAIL' : keyGap > 1e-6 ? 'WARN' : 'PASS',
    bad.length ? bad.join('; ') : `t ${shot.t0}..${shot.t1} s, tape 0..${f2(tapeEnd)} s${overrun > 1e-6 ? `, shot runs ${f2(overrun)} s past the tape (world freezes)` : ''}${keyGap > 1e-6 ? `, keys leave ${f2(keyGap)} s clamped` : ''}`));
  if (bad.length) return rows; // later checks need valid keys

  // sample every frame
  const S = [];
  for (let f = 0; f !== N; f++) {
    const t = Math.min(frameTime(shot, f), shot.t1);
    S.push({ t, ...evalShot(shot, t, reader) });
  }
  const dt = 1 / fps;
  const d1 = (get) => S.slice(1).map((s, i) => get(s).map((v, k) => (v - get(S[i])[k]) / dt));
  const mag = (v) => Math.hypot(...v), sub = (a, b) => a.map((v, i) => v - b[i]);
  const vel = d1((s) => s.pos), acc = vel.slice(1).map((v, i) => sub(v, vel[i]).map((x) => x / dt)), jerk = acc.slice(1).map((a, i) => sub(a, acc[i]).map((x) => x / dt));
  const dirs = S.map((s) => { const d = sub(s.target, s.pos), m = mag(d) || 1; return d.map((x) => x / m); });
  const pan = dirs.slice(1).map((d, i) => (Math.acos(Math.min(1, Math.max(-1, d[0] * dirs[i][0] + d[1] * dirs[i][1] + d[2] * dirs[i][2]))) * 180) / Math.PI / dt);
  const fovStep = S.slice(1).map((s, i) => Math.abs(s.fov - S[i].fov));
  const pitchMax = max(dirs.map((d) => Math.abs((Math.asin(d[1]) * 180) / Math.PI)));
  const m = { speed: max(vel.map(mag)), accel: max(acc.map(mag)), jerk: max(jerk.map(mag)), pan: max(pan), fovStep: max(fovStep), fovRate: max(fovStep) / dt };

  // 1b. camera path speed / accel / jerk, look-direction rate, fov jumps
  for (const [key, label, unit] of [['speed', 'speed', 'm/s'], ['accel', 'accel', 'm/s²'], ['jerk', 'jerk', 'm/s³'], ['pan', 'pan rate', '°/s']]) {
    rows.push(row(`motion ${label}`, grade(m[key], LIMITS[key]), `max ${f2(m[key], 1)} ${unit}` + (key === 'speed' ? `, median ${f2(median(vel.map(mag)), 1)}` : '') + (key === 'pan' ? `, max pitch ${f2(pitchMax, 0)}°${pitchMax > 85 ? ' (near-vertical: lookAt up-vector degenerates)' : ''}` : '')));
  }
  if (pitchMax > 85 && rows[rows.length - 1].status === 'PASS') rows[rows.length - 1].status = 'WARN';
  rows.push(row('fov', ORDER[grade(m.fovStep, LIMITS.fovStep)] >= ORDER[grade(m.fovRate, LIMITS.fovRate)] ? grade(m.fovStep, LIMITS.fovStep) : grade(m.fovRate, LIMITS.fovRate),
    `fov ${f2(Math.min(...S.map((s) => s.fov)), 1)}..${f2(Math.max(...S.map((s) => s.fov)), 1)}°, max step ${f2(m.fovStep)}°/frame, ${f2(m.fovRate, 1)}°/s`));

  // 1a + 4. camera inside a collider / below ground; clearance (near-plane risk)
  const pcs = colliders.map(prepCollider);
  let inside = 0, below = 0, near = 0, minClear = Infinity, firstBad = null, hitAt = null;
  for (const s of S) {
    let clear = s.pos[1]; // distance to the ground plane y=0
    let isIn = false;
    for (let i = 0; i < pcs.length; i++) {
      const r = pointBox(pcs[i], s.pos);
      if (r.inside) { isIn = true; hitAt ??= colliders[i].center.map((v) => f2(v, 1)); }
      clear = Math.min(clear, r.dist);
    }
    if (isIn) inside++;
    if (s.pos[1] < 0) below++;
    if (!isIn && s.pos[1] >= 0 && clear < LIMITS.clearance[0]) near++;
    minClear = Math.min(minClear, isIn || s.pos[1] < 0 ? 0 : clear);
    if ((isIn || s.pos[1] < 0) && firstBad === null) firstBad = s.t;
  }
  rows.push(row('camera inside collider / below ground', inside || below ? 'FAIL' : 'PASS',
    inside || below ? `${inside} frames inside a collider (box at ${hitAt ?? '-'}), ${below} below ground, first at t=${f2(firstBad)}` : '0 frames'));
  rows.push(row('near-plane clipping risk', near ? 'WARN' : 'PASS', `min clearance to collider/ground ${f2(minClear)} m, ${near} frames < ${LIMITS.clearance[0]} m`));

  // 2. follow target in frame, size, occlusion
  const f = shot.follow;
  if (f?.actorId) {
    const kind = meta.actors?.[f.actorId]?.kind, H_ACTOR = ACTOR_H[kind] ?? 1.5;
    if (!reader.ids.includes(f.actorId)) rows.push(row('follow target', 'FAIL', `actor ${f.actorId} not in tape`));
    else {
      const sizes = [];
      const pov = shot.rig?.type === 'pov'; // the camera rides the actor: it cannot frame its own vehicle
      let carried = 0, inFrame = 0, occ = 0, counted = 0;
      for (const s of S) {
        const a = reader.at(s.t).get(f.actorId);
        if (!a) continue; // actor absent from the tape at t: nothing to project
        const aim = [a.pos[0], a.pos[1] + (f.lookOffset?.[1] ?? 1), a.pos[2]];
        if (pov || Math.hypot(a.pos[0] - s.pos[0], a.pos[1] - s.pos[1], a.pos[2] - s.pos[2]) < (CARRY[kind] ?? 3)) { carried++; continue; }
        counted++;
        const p = project(makeCamera(s, aspect), aim, H_ACTOR);
        if (p.onScreen) inFrame++;
        sizes.push(p.heightFrac * 100);
        if (pcs.some((pc) => segmentHitsBox(pc, s.pos, aim))) occ++;
      }
      if (!counted) rows.push(row('follow target', 'PASS', `${f.actorId} (${kind}) carries the camera${pov ? ' (pov rig)' : ` (within ${CARRY[kind] ?? 3} m)`} all ${S.length} frames: frustum checks skipped`));
      else {
        const inPct = pct(inFrame, counted), sz = median(sizes), occPct = pct(occ, counted);
        rows.push(row('follow target in frame', grade(inPct, LIMITS.inFrame, true), `${f.actorId} (${kind}) on screen ${f2(inPct, 0)}% of ${counted} frames${carried ? `, ${carried} carried frames skipped` : ''}`));
        const sg = sz < LIMITS.size[1] || sz > LIMITS.sizeMax[1] ? 'FAIL' : sz < LIMITS.size[0] || sz > LIMITS.sizeMax[0] ? 'WARN' : 'PASS';
        rows.push(row('follow target screen size', sg, `median ${f2(sz, 1)}% of frame height (${H_ACTOR} m tall), range ${f2(Math.min(...sizes), 1)}..${f2(Math.max(...sizes), 1)}%`));
        rows.push(row('follow target occluded', grade(occPct, LIMITS.occluded), `${f2(occPct, 0)}% of frames a collider blocks the line camera -> ${f.actorId}`));
      }
    }
  } else rows.push(row('follow target', 'PASS', 'no follow block'));
  return rows;
}

// ---- image pass ----

// Frames of `dir` as one raw rgb24 buffer via ffmpeg (no PNG decoder dependency). Returns [{luma:Uint8Array}] and frame names.
export function decodeFrames(dir, W, H) {
  const names = fs.readdirSync(dir).filter((n) => /^f\d+\.png$/.test(n)).sort();
  if (!names.length) return { names, lumas: [] };
  const r = spawnSync('ffmpeg', ['-loglevel', 'error', '-pattern_type', 'glob', '-i', path.join(dir, 'f*.png'), '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], { maxBuffer: 1 << 30 });
  if (r.status !== 0) throw new Error(`ffmpeg decode: ${r.stderr}`);
  const n = r.stdout.length / (W * H);
  if (!Number.isInteger(n) || n !== names.length) throw new Error(`ffmpeg decode: ${n} frames for ${names.length} files`);
  return { names, lumas: Array.from({ length: n }, (_, i) => r.stdout.subarray(i * W * H, (i + 1) * W * H)) };
}

export function frameStats(luma, W, H) {
  let sum = 0, blown = 0, edge = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const v = luma[y * W + x];
    sum += v;
    if (v >= 250) blown++;
    if (x < W - 1 && y < H - 1 && Math.abs(luma[y * W + x + 1] - v) + Math.abs(luma[(y + 1) * W + x] - v) > 24) edge++;
  }
  return { mean: sum / (W * H), blownFrac: blown / (W * H), edge: edge / ((W - 1) * (H - 1)) };
}

export function imageChecks(lumas, W, H) {
  if (!lumas.length) return [row('image frames', 'FAIL', 'no frames decoded')];
  const rows = [], st = lumas.map((l) => frameStats(l, W, H)), n = st.length;
  const black = st.filter((s) => s.mean < LIMITS.black).length, blown = st.filter((s) => s.mean > LIMITS.blown || s.blownFrac > LIMITS.blownFrac).length;
  rows.push(row('image black/blown frames', black || blown ? 'FAIL' : 'PASS', `${black} black, ${blown} blown of ${n}; mean luma ${f2(Math.min(...st.map((s) => s.mean)), 0)}..${f2(Math.max(...st.map((s) => s.mean)), 0)}`));
  const diffs = lumas.slice(1).map((l, i) => { let d = 0; for (let k = 0; k < l.length; k++) d += Math.abs(l[k] - lumas[i][k]); return d / l.length; });
  const med = median(diffs), peak = max(diffs), [ratio, floor, failRatio] = LIMITS.flicker;
  rows.push(row('image flicker', peak > floor && peak > med * failRatio ? 'FAIL' : peak > floor && peak > med * ratio ? 'WARN' : 'PASS', `frame-to-frame mean abs diff max ${f2(peak, 1)}, median ${f2(med, 1)} (${n} sampled frames)`));
  const low = st.filter((s) => s.edge < LIMITS.edge[1]).length, soft = st.filter((s) => s.edge < LIMITS.edge[0]).length;
  const lowPct = pct(low, n), softPct = pct(soft, n);
  rows.push(row('image mostly sky/wall (low edge density)', softPct > LIMITS.edgeFrames[1] ? 'FAIL' : softPct > LIMITS.edgeFrames[0] ? 'WARN' : 'PASS',
    `edge density median ${f2(median(st.map((s) => s.edge)) * 100, 1)}%, min ${f2(Math.min(...st.map((s) => s.edge)) * 100, 1)}%; ${f2(softPct, 0)}% of frames < ${LIMITS.edge[0] * 100}%, ${f2(lowPct, 0)}% < ${LIMITS.edge[1] * 100}%`));
  return rows;
}

function renderImages(name, tapeBase, outDir, res, every, chrome, port) {
  const [w] = res.split('x');
  const frames = path.join(outDir, name);
  const args = [path.join(ROOT, 'render-shot.mjs'), '--shot', name, '--res', res, '--every', String(every), '--out', outDir, '--port', String(port), ...(tapeBase ? ['--tape', tapeBase] : []), ...(chrome ? ['--chrome', chrome] : [])];
  const r = spawnSync('node', args, { cwd: ROOT, stdio: ['ignore', 'inherit', 'inherit'] });
  if (r.status !== 0) throw new Error(`render-shot ${name} exit ${r.status}`);
  return { frames, w: Number(w) };
}

function contactSheet(frames, n, cols) {
  const png = path.join(frames, 'contact.png');
  const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-pattern_type', 'glob', '-i', path.join(frames, 'f*.png'), '-vf', `tile=${cols}x${Math.ceil(n / cols)}:padding=2:color=black`, '-frames:v', '1', png]);
  if (r.status !== 0) throw new Error(`ffmpeg contact sheet: ${r.stderr}`);
  return png;
}

// ---- report ----

const EMOJI = { PASS: 'PASS', WARN: 'WARN', FAIL: 'FAIL' };
export function renderReport(template, results, meta) {
  const summary = ['| shot | status | FAIL | WARN | contact sheet |', '|---|---|---|---|---|',
    ...results.map((r) => `| ${r.name} | **${r.status}** | ${r.rows.filter((x) => x.status === 'FAIL').map((x) => x.check).join(', ') || '-'} | ${r.rows.filter((x) => x.status === 'WARN').map((x) => x.check).join(', ') || '-'} | ${r.contact ? `\`${r.contact}\`` : '-'} |`)].join('\n');
  const shots = results.map((r) => [`### ${r.name} — ${r.status}`, '', `t ${r.shot.t0}..${r.shot.t1} s, ${frameCount(r.shot)} frames @ ${r.shot.fps || 30} fps, ${r.shot.keys?.length ?? 0} keys${r.shot.follow ? `, follow ${r.shot.follow.actorId}` : ''}`, '',
    '| check | status | numbers |', '|---|---|---|', ...r.rows.map((x) => `| ${x.check} | ${EMOJI[x.status]} | ${x.detail} |`), ''].join('\n')).join('\n');
  return template.replace('{{summary}}', () => summary).replace('{{shots}}', () => shots).replace('{{tape}}', () => meta.tape).replace('{{mode}}', () => meta.mode).replace('{{date}}', () => meta.date);
}

export async function main(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--images') args.images = true;
    else if (argv[i].startsWith('--')) args[argv[i].slice(2)] = argv[++i];
    else args._.push(argv[i]);
  }
  if (!args._.length) { console.error('usage: node qa/check-shot.mjs shots/*.json [--tape out/m1] [--out out/qa] [--images] [--res 320] [--every 6]'); return 2; }
  const tapeBase = path.resolve(ROOT, args.tape || 'out/m1'), outDir = path.resolve(ROOT, args.out || 'out/qa');
  if (!fs.existsSync(tapeBase + '.tape.json')) { console.error(`no tape at ${tapeBase}.tape.{json,bin}: run \`node record.mjs\` first`); return 2; }
  const reader = loadTapeReader(tapeBase);
  const district = await buildQaDistrict();
  const res = args.res ? `${args.res}x${Math.round(Number(args.res) / 2)}` : '320x160', every = Number(args.every || 6);
  fs.mkdirSync(outDir, { recursive: true });
  const results = [];
  let port = 8970;
  for (const file of args._) {
    const shot = JSON.parse(fs.readFileSync(file, 'utf8'));
    const name = path.basename(file, '.json'), t0 = Date.now();
    const rows = geometricChecks(shot, reader, district.colliders);
    let contact = null;
    if (args.images) {
      const [sw, sh] = shot.res || [1280, 640], rw = Number((args.res || '320')), size = `${rw}x${Math.round((rw * sh) / sw)}`;
      const dir = path.join(outDir, name);
      fs.rmSync(dir, { recursive: true, force: true }); // stale frames from another tape/shot would skew the checks
      try {
        const { frames } = renderImages(name, args.tape ? './' + path.relative(ROOT, tapeBase) : null, outDir, size, every, args.chrome, port++);
        const [w, h] = size.split('x').map(Number), { names, lumas } = decodeFrames(frames, w, h);
        rows.push(...imageChecks(lumas, w, h));
        contact = path.relative(process.cwd(), contactSheet(frames, names.length, 6));
      } catch (e) { rows.push(row('image render', 'FAIL', String(e.message).slice(0, 200))); }
    }
    results.push({ name, shot, rows, contact, status: worst(rows) });
    console.error(`${name}: ${worst(rows)} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  }
  const template = fs.readFileSync(new URL('./report.template.md', import.meta.url), 'utf8');
  const report = renderReport(template, results, { tape: path.relative(process.cwd(), tapeBase), mode: args.images ? `geometry + images (${res}, every ${every}th frame)` : 'geometry only', date: new Date().toISOString().slice(0, 10) });
  fs.writeFileSync(path.join(outDir, 'report.md'), report);
  console.log(report);
  return results.some((r) => r.status === 'FAIL') ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exit(await main(process.argv.slice(2)));
