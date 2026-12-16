// farm.mjs — render an EDL at 4K across N docker containers (one per worker), then concat.
// Usage: node farm.mjs --edl edits/m2.json --res 3840x1920 --workers 2 --out out/farm [--only 0,2] [--resume]
//        [--chunk-frames 30] [--tape /restore/living/tape/m1] [--image ember3d-living:m2cov] [--cpus 6]
//         [--node-modules src/living/node_modules]
// Each segment is split into frame-aligned chunks; each chunk renders in container farm-w<k> via
// render-shot.mjs --t0/--t1, writing its own mp4 under <out>/chunks/<chunk>/. --resume skips chunks whose
// mp4 exists, is non-empty, and has the expected frame count (ffprobe). A chunk that fails is retried once.
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { validateEDL, ROOT } from './cut.mjs';

const REPO = path.resolve(ROOT, '../..');

// Split a validated EDL plan into frame-aligned chunks: chunk frames [a,b) of a segment render
// tape t0+a/fps .. t0+b/fps. Chunks never overlap and their frames sum to the segment (EDL) frames.
// `only` (array of segment indices) restricts the plan to those segments. Pure.
export function planChunks(plan, { chunkFrames = 30, only = null } = {}) {
  if (!Number.isInteger(chunkFrames) || chunkFrames < 1) throw new Error(`chunkFrames must be a positive integer, got ${chunkFrames}`);
  const segs = only ? only.map((i) => {
    if (!Number.isInteger(i) || i < 0 || i >= plan.segments.length) throw new Error(`--only ${i}: EDL has ${plan.segments.length} segments (0..${plan.segments.length - 1})`);
    return [i, plan.segments[i]];
  }) : plan.segments.map((s, i) => [i, s]);
  const chunks = [];
  for (const [si, seg] of segs) {
    for (let a = 0, c = 0; a < seg.frames; a += chunkFrames, c++) {
      const b = Math.min(a + chunkFrames, seg.frames);
      chunks.push({
        id: `s${String(si).padStart(2, '0')}c${String(c).padStart(2, '0')}`,
        seg: si, shot: seg.shot, angle: seg.angle, startFrame: a, frames: b - a,
        t0: seg.t0 + a / plan.fps, t1: seg.t0 + b / plan.fps,
      });
    }
  }
  return chunks;
}

// Resume decision: a chunk is done when its mp4 is non-empty and holds exactly the expected frames. Pure.
export function chunkDone(chunk, { bytes = 0, frames = null } = {}) {
  return bytes > 0 && frames === chunk.frames;
}

const fmt = (s) => (s < 60 ? `${s.toFixed(1)}s` : `${Math.floor(s / 60)}m${String(Math.round(s % 60)).padStart(2, '0')}s`);

function probeFrames(file) {
  const r = spawnSync('ffprobe', ['-v', 'error', '-count_frames', '-select_streams', 'v:0', '-show_entries', 'stream=nb_read_frames', '-of', 'csv=p=0', file], { encoding: 'utf8' });
  if (r.status !== 0) return null;
  const n = parseInt(r.stdout.trim(), 10);
  return Number.isFinite(n) ? n : null;
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isMain) main();

async function main() {
  const args = {};
  for (let i = 2; process.argv.length > i; i++) {
    const a = process.argv[i];
    if (!a.startsWith('--')) continue;
    const nxt = process.argv[i + 1];
    args[a.slice(2)] = (nxt === undefined || nxt.startsWith('--')) ? true : process.argv[++i];
  }

  // Fail fast: docker + host ffmpeg/ffprobe, then the EDL (cut.mjs validateEDL also reads shots/).
  for (const [bin, flag, why] of [['docker', '--version', 'start Docker'], ['ffmpeg', '-version', 'install ffmpeg (concat)'], ['ffprobe', '-version', 'install ffmpeg (frame-count check)']]) {
    if (spawnSync(bin, [flag], { stdio: 'ignore' }).status !== 0) throw new Error(`${bin} not found: ${why}`);
  }
  const edlPath = path.resolve(ROOT, args.edl || 'edits/m2.json');
  let edl;
  try { edl = JSON.parse(fs.readFileSync(edlPath, 'utf8')); }
  catch (e) { throw new Error(`cannot read EDL ${edlPath}: ${e.message}`); }
  const res = args.res || '3840x1920';
  if (!/^\d+x\d+$/.test(res)) throw new Error(`--res must be WxH, got ${res}`);
  const plan = validateEDL(edl, path.join(ROOT, 'shots'), res.split('x').map(Number));

  const only = args.only ? String(args.only).split(',').map((s) => Number(s.trim())) : null;
  const chunkFrames = Number(args.chunkFrames || 30);
  const chunks = planChunks(plan, { chunkFrames, only });
  const workers = Math.max(1, Number(args.workers || 2));
  const OUT = path.resolve(args.out || 'out/farm');
  const IMAGE = args.image || 'ember3d-living:m2cov';
  const CPUS = String(args.cpus || 6);
  const TAPE = args.tape || '/restore/living/tape/m1';
  // docker -v over a symlinked node_modules keeps the symlink, so mount the real dir at its target path
  const nmPath = path.resolve(args.nodeModules || args['node-modules'] || path.join(ROOT, 'node_modules'));
  const NM = fs.existsSync(nmPath) ? fs.realpathSync(nmPath) : nmPath;
  const nmMount = fs.existsSync(nmPath) && fs.lstatSync(nmPath).isSymbolicLink()
    ? `${NM}:${path.resolve(path.dirname(nmPath), fs.readlinkSync(nmPath))}` : `${NM}:/app/src/living/node_modules`;
  const resume = Boolean(args.resume);

  fs.mkdirSync(path.join(OUT, 'chunks'), { recursive: true });
  fs.mkdirSync(path.join(OUT, 'status'), { recursive: true });

  const chunkMp4 = (c) => path.join(OUT, 'chunks', c.id, c.shot, `${c.shot}.mp4`);
  const state = new Map(chunks.map((c) => [c.id, { status: 'pending', attempts: 0, ms: 0, container: null }]));
  const saveStatus = (c) => fs.writeFileSync(path.join(OUT, 'status', `${c.id}.json`),
    JSON.stringify({ ...c, ...state.get(c.id), output: chunkMp4(c) }, null, 2) + '\n');
  const saveManifest = () => fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify({
    name: plan.name, edl: path.relative(ROOT, edlPath), res, fps: plan.fps, workers, chunkFrames,
    only, totalFrames: chunks.reduce((a, c) => a + c.frames, 0), totalDuration: chunks.reduce((a, c) => a + c.frames, 0) / plan.fps,
    chunks: chunks.map((c) => ({ id: c.id, seg: c.seg, shot: c.shot, angle: c.angle, startFrame: c.startFrame, frames: c.frames, t0: c.t0, t1: c.t1, output: path.relative(OUT, chunkMp4(c)), ...state.get(c.id) })),
  }, null, 2) + '\n');

  console.log(`farm ${plan.name}: ${chunks.length} chunks x <=${chunkFrames} frames, ${chunks.reduce((a, c) => a + c.frames, 0)} frames, ${workers} workers, ${res}, image ${IMAGE}`);
  console.log(`  out ${OUT}${resume ? ' (resume)' : ''}${only ? ` only segments ${only.join(',')}` : ''}`);

  // Resume: skip chunks whose output validates.
  let skipped = 0;
  if (resume) for (const c of chunks) {
    const f = chunkMp4(c);
    if (!fs.existsSync(f)) continue;
    const bytes = fs.statSync(f).size;
    const frames = bytes > 0 ? probeFrames(f) : null;
    if (chunkDone(c, { bytes, frames })) { state.set(c.id, { status: 'skipped', attempts: 0, ms: 0, container: null }); skipped++; }
    else fs.rmSync(path.dirname(path.dirname(f)), { recursive: true, force: true }); // partial chunk: rerender clean
  }
  if (skipped) console.log(`  resume: ${skipped}/${chunks.length} chunks already valid`);

  const names = Array.from({ length: workers }, (_, k) => `farm-w${k}`);
  for (const n of names) spawnSync('docker', ['rm', '-f', n], { stdio: 'ignore' });

  let next = 0, failed = null;
  const runChunk = (c, name) => new Promise((resolve) => {
    const t = Date.now();
    const chunkOut = `/out/chunks/${c.id}`;
    const dockArgs = ['run', '--rm', '--name', name, '--cpus', CPUS,
      '-v', `${REPO}:/app`, '-v', `${OUT}:/out`,
      ...(fs.existsSync(NM) ? ['-v', nmMount] : []),
      '-v', 'ember3d-restore:/restore', '-w', '/app/src/living', IMAGE,
      'node', 'render-shot.mjs', '--shot', c.shot, '--t0', String(c.t0), '--t1', String(c.t1),
      '--res', res, '--tape', TAPE, '--out', chunkOut];
    const st = state.get(c.id);
    st.status = 'running'; st.attempts++; st.container = name; saveStatus(c); saveManifest();
    const p = spawn('docker', dockArgs, { stdio: ['ignore', 'pipe', 'pipe'] });
    let tail = '';
    const keep = (d) => { tail = (tail + d).slice(-4000); };
    p.stdout.on('data', keep); p.stderr.on('data', keep);
    p.on('close', (code) => {
      st.ms += Date.now() - t;
      const f = chunkMp4(c);
      const bytes = fs.existsSync(f) ? fs.statSync(f).size : 0;
      const frames = bytes > 0 ? probeFrames(f) : null;
      if (code === 0 && chunkDone(c, { bytes, frames })) {
        st.status = 'done';
        console.log(`  ${c.id} ${c.shot} ${c.frames}f ${fmt(st.ms / 1000)} (${name})`);
      } else {
        st.status = 'failed'; st.error = code === 0 ? `output invalid: ${bytes} bytes, ${frames} frames (want ${c.frames})` : `docker exit ${code}`;
        st.log = tail;
        console.error(`  ${c.id} ${c.shot} attempt ${st.attempts} failed: ${st.error}`);
      }
      saveStatus(c); saveManifest();
      resolve();
    });
  });

  const worker = async (name) => {
    while (!failed && next < chunks.length) {
      const c = chunks[next++];
      if (state.get(c.id).status === 'skipped') continue;
      await runChunk(c, name);
      const st = state.get(c.id);
      if (st.status === 'failed' && st.attempts < 2) { await runChunk(c, name); } // retry once
      if (state.get(c.id).status === 'failed') {
        failed = c;
        for (const n of names) spawnSync('docker', ['rm', '-f', n], { stdio: 'ignore' }); // fail fast: stop workers
      }
    }
  };
  const t0 = Date.now();
  await Promise.all(names.map(worker));
  const wall = (Date.now() - t0) / 1000;

  // Summary table.
  const rows = chunks.map((c) => [c.id, c.shot, String(c.frames), state.get(c.id).status, fmt(state.get(c.id).ms / 1000)]);
  const w = [0, 1, 2, 3, 4].map((i) => Math.max(...rows.map((r) => r[i].length), 5));
  const pad = (r) => r.map((v, i) => v.padEnd(w[i])).join('  ');
  console.log('\n' + pad(['chunk', 'shot', 'frames', 'status', 'time']));
  for (const r of rows) console.log(pad(r));
  console.log(`\nwall ${fmt(wall)} for ${chunks.filter((c) => state.get(c.id).status !== 'skipped').length} rendered chunks`);

  if (failed) throw new Error(`chunk ${failed.id} (${failed.shot}) failed twice after retry; see ${path.join(OUT, 'status', `${failed.id}.json`)}`);

  // Concat: chunk mp4s per segment, then segments into the final film.
  const segFiles = [];
  for (let si = 0; si < plan.segments.length; si++) {
    const cs = chunks.filter((c) => c.seg === si);
    if (!cs.length) continue;
    const list = path.join(OUT, `seg${String(si).padStart(2, '0')}.txt`);
    fs.writeFileSync(list, cs.map((c) => `file '${chunkMp4(c).replaceAll("'", "'\\''")}'`).join('\n') + '\n');
    const seg = path.join(OUT, `seg${String(si).padStart(2, '0')}.mp4`);
    const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', seg], { stdio: 'inherit' });
    if (r.status !== 0) throw new Error(`ffmpeg concat segment ${si} exit ${r.status}`);
    segFiles.push(seg);
  }
  const finalList = path.join(OUT, 'concat.txt');
  fs.writeFileSync(finalList, segFiles.map((p) => `file '${p.replaceAll("'", "'\\''")}'`).join('\n') + '\n');
  const film = path.join(OUT, `${plan.name}.mp4`);
  const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', finalList, '-c', 'copy', film], { stdio: 'inherit' });
  if (r.status !== 0) throw new Error(`ffmpeg concat final exit ${r.status}`);
  saveManifest();
  console.log('wrote', film);
}
