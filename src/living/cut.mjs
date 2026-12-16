// cut.mjs — render a multi-angle film from an EDL in edits/.
// Usage: node cut.mjs [--edl edits/m2.json] [--out out/cut/m2] [--tape ./out/m1] [--res 1280x640] [--port 8961] [--gpu swiftshader] [--validate]
// Each segment renders via render-shot.mjs --t0/--t1 (absolute tape seconds, so frames match a full-shot render),
// then segments concat (stream copy; validation enforces one fps/res) to OUT/NAME.mp4.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const ROOT = fileURLToPath(new URL('.', import.meta.url));

// Validate an EDL against shots/ on disk. Returns normalised segments with frame
// counts and timeline offsets; throws on the first bad segment. Pure except for
// reading shot JSONs, so tests can call it directly.
export function validateEDL(edl, shotsDir = path.join(ROOT, 'shots'), resOverride = null) {
  if (!edl || typeof edl !== 'object' || !Array.isArray(edl.segments) || !edl.segments.length)
    throw new Error('EDL needs a non-empty segments array');
  const name = typeof edl.name === 'string' && edl.name ? edl.name : 'cut';
  let fps = null, res = null, prevT1 = -Infinity, timeline = 0;
  const segments = edl.segments.map((seg, i) => {
    const label = `segment ${i} (${seg && seg.shot}):`;
    if (!seg || typeof seg.shot !== 'string' || !seg.shot) throw new Error(`${label} missing shot`);
    if (typeof seg.angle !== 'string' || !seg.angle) throw new Error(`${label} missing angle`);
    if (!Number.isFinite(seg.t0) || !Number.isFinite(seg.t1) || !(seg.t1 > seg.t0))
      throw new Error(`${label} bad range ${seg.t0}..${seg.t1}`);
    if (prevT1 > seg.t0) throw new Error(`${label} overlaps previous segment (t0 ${seg.t0} before prev t1 ${prevT1})`);
    let shot;
    try { shot = JSON.parse(fs.readFileSync(path.join(shotsDir, `${seg.shot}.json`), 'utf8')); }
    catch { throw new Error(`${label} unknown shot, no shots/${seg.shot}.json`); }
    if (shot.t0 > seg.t0 || seg.t1 > shot.t1) throw new Error(`${label} ${seg.t0}..${seg.t1} outside shot ${shot.t0}..${shot.t1}`);
    const sFps = shot.fps || 30;
    if (edl.fps && edl.fps !== sFps) throw new Error(`${label} edl fps ${edl.fps} != shot fps ${sFps}`);
    fps = fps || sFps;
    if (fps !== sFps) throw new Error(`${label} fps ${sFps} != cut fps ${fps}`);
    const frames = Math.round((seg.t1 - seg.t0) * fps);
    if (!(frames >= 1)) throw new Error(`${label} shorter than one frame`);
    const sRes = (resOverride || shot.res || [1280, 640]).join('x');
    res = res || sRes;
    if (res !== sRes) throw new Error(`${label} res ${sRes} != cut res ${res} (concat needs one res)`);
    prevT1 = seg.t1;
    const timelineT0 = timeline; timeline += frames / fps;
    return { ...seg, frames, timelineT0, timelineT1: timeline, res: sRes };
  });
  return { name, fps, res, segments, totalFrames: segments.reduce((a, s) => a + s.frames, 0), totalDuration: timeline };
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isMain) {
  const args = {};
  for (let i = 2; process.argv.length > i; i++) {
    const a = process.argv[i];
    if (!a.startsWith('--')) continue;
    const nxt = process.argv[i + 1];
    args[a.slice(2)] = (nxt === undefined || nxt.startsWith('--')) ? true : process.argv[++i];
  }
  const edlPath = path.resolve(ROOT, args.edl || 'edits/m2.json');
  const edl = JSON.parse(fs.readFileSync(edlPath, 'utf8'));
  const resOverride = args.res ? args.res.split('x').map(Number) : null;
  const plan = validateEDL(edl, path.join(ROOT, 'shots'), resOverride);
  console.log(`EDL ${plan.name}: ${plan.segments.length} segments, ${plan.totalFrames} frames, ${plan.totalDuration.toFixed(2)}s ${plan.fps}fps ${plan.res}`);
  if (args.validate) process.exit(0);
  const OUT = path.resolve(ROOT, args.out || path.join('out', 'cut', plan.name));
  fs.mkdirSync(OUT, { recursive: true });
  const mp4s = [];
  plan.segments.forEach((seg, i) => {
    const segDir = path.join(OUT, `seg${String(i).padStart(2, '0')}_${seg.shot}`);
    const cmd = [path.join(ROOT, 'render-shot.mjs'), '--shot', seg.shot, '--t0', String(seg.t0), '--t1', String(seg.t1), '--out', segDir];
    if (args.res) cmd.push('--res', args.res);
    if (args.tape) cmd.push('--tape', args.tape);
    if (args.gpu) cmd.push('--gpu', args.gpu);
    if (args.port) cmd.push('--port', args.port);
    console.log(`segment ${i} ${seg.shot} angle=${seg.angle} tape ${seg.t0}..${seg.t1} (${seg.frames} frames)`);
    const r = spawnSync(process.execPath, cmd, { stdio: 'inherit', cwd: ROOT });
    if (r.status !== 0) throw new Error(`render-shot ${seg.shot} exit ${r.status}`);
    const mp4 = path.join(segDir, seg.shot, `${seg.shot}.mp4`);
    if (!fs.existsSync(mp4)) throw new Error(`missing segment mp4 ${mp4}`);
    mp4s.push(mp4);
  });
  const list = path.join(OUT, 'concat.txt');
  fs.writeFileSync(list, mp4s.map((p) => `file '${p.replaceAll("'", "'\\''")}'`).join('\n') + '\n');
  const film = path.join(OUT, `${plan.name}.mp4`);
  const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', film], { stdio: 'inherit' });
  if (r.status !== 0) throw new Error(`ffmpeg concat exit ${r.status}`);
  fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify({ ...plan, file: `${plan.name}.mp4`, edl: args.edl || 'edits/m2.json' }, null, 2) + '\n');
  console.log('wrote', film);
}