// export-gltf.mjs — bake the living world (district + tape + views) through a camera shot into a binary glTF for
// Blender (sandbox/living/blender_living.py). The bake runs in-page (export-gltf-page.js, three's GLTFExporter) inside
// living.html, so the glTF holds exactly what the browser player shows: every node whose transform or visibility
// changes is sampled every frame at the shot fps into one AnimationClip named after the output, the shot camera is
// `Camera_<name>`, and the glTF scene's extras.ember3d carries what glTF cannot (see export-gltf-page.js).
// Usage: node export-gltf.mjs [--shot umbrella_crane] [--name <name>] [--t0 s --t1 s | --full] [--tape ./out/m1]
//        [--out out/gltf] [--chrome path] [--gpu swiftshader|metal] [--port n] [--snapshot-max 6000] [--skinned]
// --skinned swaps the procedural ped InstancedMesh views for skinned ped-rogue.glb clones (skinned-peds.js);
// default off keeps the output byte-identical.
// --full bakes the whole tape (0 .. tape seconds) with the shot camera evaluated over it (shot.js clamps its keys).
// Writes <out>/<name>.glb and <out>/<name>.json (bake report + Khronos validator summary); exit 1 if validation fails.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import validator from 'gltf-validator';

const CHROMES = ['/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'];
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm' };
const args = {};
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i];
  if (a.startsWith('--')) args[a.slice(2)] = process.argv[i + 1] === undefined || process.argv[i + 1].startsWith('--') ? true : process.argv[++i];
}
const ROOT = fileURLToPath(new URL('.', import.meta.url));
const SHOT = args.shot || 'umbrella_crane';
const NAME = args.name || (args.full ? `${SHOT}_full` : SHOT);
const OUT = args.out || path.join(ROOT, 'out', 'gltf');
const PORT = Number(args.port || 8962);
const GPU = args.gpu || (process.platform === 'darwin' ? 'metal' : 'swiftshader');
const CHROME = args.chrome || CHROMES.find((p) => fs.existsSync(p));
fs.mkdirSync(OUT, { recursive: true });

const server = http.createServer((req, res) => {
  let p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  const film = p.replace(/people\.glb$/, 'people-film.glb'); // the film's full-detail people
  if (film !== p && fs.existsSync(film)) p = film;
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
});
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
const browser = await puppeteer.launch({
  executablePath: CHROME, headless: 'new', protocolTimeout: 0,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--window-size=1280,640',
    ...(GPU === 'metal' ? ['--use-angle=metal'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'])],
});
let code = 1;
const warnings = [];
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 640 });
  page.on('pageerror', (e) => warnings.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (['warn', 'warning', 'error'].includes(m.type())) warnings.push(m.text()); });
  const q = new URLSearchParams({ shot: SHOT, res: '1280x640', ...(args.tape ? { tape: args.tape } : {}), ...(args.skinned ? { skinned: '1' } : {}) });
  await page.goto(`http://127.0.0.1:${PORT}/living.html?${q}`, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction('window.__ready', { timeout: 300000 });
  await page.evaluate(() => window.__ready);
  await page.addScriptTag({ type: 'module', url: `http://127.0.0.1:${PORT}/export-gltf-page.js` });
  await page.waitForFunction('window.__exportReady', { timeout: 60000 });
  const range = await page.evaluate((full) => {
    const s = window.__shot, m = window.__reader?.tape?.meta;
    return full ? { t0: 0, t1: m ? m.frames / m.fps : 60 } : { t0: s.t0, t1: s.t1 };
  }, !!args.full);
  if (args.t0 !== undefined) range.t0 = Number(args.t0);
  if (args.t1 !== undefined) range.t1 = Number(args.t1);
  const t = Date.now();
  const r = await page.evaluate((o) => window.__exportLiving(o), { name: NAME, ...range, snapshotMax: Number(args['snapshot-max'] || 6000) });
  const chunks = [];
  for (let off = 0; off < r.bytes; off += 1 << 22) { // 4 MiB base64 slices through CDP
    chunks.push(Buffer.from(await page.evaluate((o) => {
      const b = window.__glb.subarray(o, o + (1 << 22));
      let s = ''; for (let k = 0; k < b.length; k += 0x8000) s += String.fromCharCode(...b.subarray(k, k + 0x8000));
      return btoa(s);
    }, off), 'base64'));
  }
  const glb = Buffer.concat(chunks);
  if (glb.length !== r.bytes) throw new Error(`${NAME}: transferred ${glb.length} of ${r.bytes} bytes`);
  fs.writeFileSync(path.join(OUT, `${NAME}.glb`), glb);
  const v = await validator.validateBytes(new Uint8Array(glb), { maxIssues: 50 });
  const ok = r.triangles > 0 && r.clipTracks > 0 && r.cameraReplayMaxErr !== null && r.cameraReplayMaxErr < 1e-3 && v.issues.numErrors === 0;
  const rep = { ...r, validator: { errors: v.issues.numErrors, warnings: v.issues.numWarnings, infos: v.issues.numInfos,
    messages: v.issues.messages.filter((m) => m.severity <= 1).map((m) => `${m.code} ${m.pointer || ''} ${m.message}`) },
    pageWarnings: [...new Set(warnings)], ok, seconds: (Date.now() - t) / 1000 };
  fs.writeFileSync(path.join(OUT, `${NAME}.json`), JSON.stringify(rep, null, 1));
  console.log(`${NAME} ${ok ? 'OK' : 'FAIL'} ${(r.bytes / 1e6).toFixed(1)}MB frames ${r.frame0}..${r.frame1} tris=${r.triangles} meshes=${r.meshes} tracks=${r.clipTracks}`
    + ` animated=${r.animated} instanceNodes=${JSON.stringify(r.instanceNodes)} snapshots=${JSON.stringify(Object.fromEntries(Object.entries(r.staticSnapshots).map(([k, s]) => [k, s.kept])))}`
    + ` camErr=${r.cameraReplayMaxErr?.toExponential(1)} validator=${v.issues.numErrors}E/${v.issues.numWarnings}W ${rep.seconds}s`);
  code = ok ? 0 : 1;
} finally {
  if (code) console.log('page warnings:\n' + [...new Set(warnings)].join('\n'));
  await browser.close();
  server.close();
}
process.exit(code);
