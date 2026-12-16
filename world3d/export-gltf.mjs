// export-gltf.mjs — export every camera shot (S01..S18) of scene.html as a binary glTF for Blender.
// Each S<NN>.glb holds the scene as seen in that shot (everything visible at any of its frames, t0 pose),
// a camera node Camera_S<NN> and an AnimationClip S<NN> baked at 30 fps (camera + every node whose
// transform or visibility changes). The export itself runs in-page (export-gltf-page.js, three's GLTFExporter).
// The glTF scene's extras.ember3d carries scene settings, hemisphere lights, light properties and per-frame
// light/material/texture-transform tracks.
// Usage: node export-gltf.mjs [--out dir] [--shots 1,5,18] [--root dir] [--chrome path] [--gpu swiftshader|metal] [--port n]
// Writes <out>/S<NN>.glb, <out>/index.json and <out>/export-details.json (per-shot lists for the report).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import validator from 'gltf-validator';

const CHROMES = ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/chromium-browser', '/usr/bin/chromium', '/usr/bin/google-chrome'];
const args = {};
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i];
  if (a.startsWith('--')) args[a.slice(2)] = process.argv[i + 1]?.startsWith('--') ? true : process.argv[++i];
}
const ROOT = path.resolve(args.root || fileURLToPath(new URL('.', import.meta.url))) + path.sep;
const OUT = args.out || 'out/gltf';
const PORT = Number(args.port || 8961);
const GPU = args.gpu || (process.platform === 'darwin' ? 'metal' : 'swiftshader');
const CHROME = args.chrome || CHROMES.find((p) => fs.existsSync(p)) || 'google-chrome';
fs.mkdirSync(OUT, { recursive: true });

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.ttc': 'font/collection', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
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
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 640 });
let warnings = [];
page.on('pageerror', (e) => warnings.push('pageerror: ' + e.message));
page.on('console', (m) => { if (['warn', 'warning', 'error'].includes(m.type())) warnings.push(m.text()); });
await page.goto(`http://127.0.0.1:${PORT}/scene.html?t=0`, { waitUntil: 'load', timeout: 60000 });
await page.evaluate(() => window.__ready);
await page.addScriptTag({ type: 'module', url: `http://127.0.0.1:${PORT}/export-gltf-page.js` });
await page.waitForFunction(() => window.__exportPrep, { timeout: 60000 });
const prep = await page.evaluate(() => window.__exportPrep);
console.log(`prep: ${prep.objects} objects, ${prep.materials} materials, ${prep.converted.length} converted, ${prep.sprites.length} sprites, ${prep.points.length} points, ${prep.hemiLights.length} hemi lights, renamed ${prep.renamedMaterials} materials/${prep.renamedLights} lights, ${prep.shots} shots`);

const want = args.shots ? new Set(String(args.shots).split(',').map(Number)) : null;
const indexFile = path.join(OUT, 'index.json'), detailsFile = path.join(OUT, 'export-details.json');
const index = fs.existsSync(indexFile) && want ? JSON.parse(fs.readFileSync(indexFile, 'utf8')) : [];
const details = fs.existsSync(detailsFile) && want ? JSON.parse(fs.readFileSync(detailsFile, 'utf8')) : { shots: {} };
details.prep = prep;

for (let i = 0; i < prep.shots; i++) {
  if (want && !want.has(i + 1)) continue;
  const t = Date.now();
  warnings = [];
  const r = await page.evaluate((ii) => window.__exportShot(ii), i);
  const chunks = [];
  for (let off = 0; off < r.bytes; off += 1 << 22) { // 4 MiB base64 slices through CDP
    chunks.push(Buffer.from(await page.evaluate((o) => {
      const b = window.__glb.subarray(o, o + (1 << 22));
      let s = ''; for (let k = 0; k < b.length; k += 0x8000) s += String.fromCharCode(...b.subarray(k, k + 0x8000));
      return btoa(s);
    }, off), 'base64'));
  }
  const glb = Buffer.concat(chunks);
  if (glb.length !== r.bytes) throw new Error(`${r.shot}: transferred ${glb.length} of ${r.bytes} bytes`);
  const file = `${r.shot}.glb`;
  fs.writeFileSync(path.join(OUT, file), glb);
  const json = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString('utf8')); // GLB chunk 0 = JSON
  const v = await validator.validateBytes(new Uint8Array(glb), { maxIssues: 50 });
  // extras present, every track keys a name that exists exactly once in the file, every proxy is a mesh node
  const ex = json.scenes?.[json.scene ?? 0]?.extras?.ember3d;
  const count = (list, nm) => (list || []).filter((x) => x.name === nm).length;
  const lightsJ = json.extensions?.KHR_lights_punctual?.lights;
  const hemi = new Set((ex?.hemiLights || []).map((h) => h.name));
  const badKeys = !ex ? ['no extras.ember3d'] : [
    ...Object.keys(ex.lightTracks).filter((nm) => !hemi.has(nm) && (count(json.nodes, nm) !== 1 || count(lightsJ, nm) !== 1)),
    ...Object.keys(ex.lightProps).filter((nm) => count(json.nodes, nm) !== 1 || count(lightsJ, nm) !== 1),
    ...[...Object.keys(ex.opacityTracks), ...Object.keys(ex.emissiveTracks), ...Object.keys(ex.uvTracks), ...ex.additive].filter((nm) => count(json.materials, nm) !== 1),
    ...Object.entries(ex.uvTracks).flatMap(([nm, u]) => Object.entries(u).filter(([, s]) => s.offset.length !== r.frame1 - r.frame0 + 1).map(([sl]) => `${nm}.${sl} length`)),
    ...[['backgroundTrack', ex.backgroundTrack], ...(ex.hemiLights || []).flatMap((h) => [[`${h.name}.skyTrack`, h.skyTrack], [`${h.name}.groundTrack`, h.groundTrack]])]
      .filter(([, t]) => t && (t.length !== r.frame1 - r.frame0 + 1 || t.some((c) => c.length !== 3))).map(([nm]) => `${nm} length`),
    ...r.proxies.filter((nm) => !json.nodes.some((n) => n.name === nm && n.mesh !== undefined)),
    ...(ex.background?.length === 3 && ex.toneMapping ? [] : ['background/toneMapping']),
  ];
  const ok = r.triangles > 0 && r.reload.camera && r.reload.clip && r.reload.cameraReplayMaxErr < 1e-3 && v.issues.numErrors === 0 && badKeys.length === 0;
  const entry = { shot: r.shot, file, t0: r.t0, t1: r.t1, frame0: r.frame0, frame1: r.frame1, camera: r.camera, nodes: json.nodes.length, triangles: r.triangles, bytes: r.bytes };
  const at = index.findIndex((e) => e.shot === r.shot);
  if (at >= 0) index[at] = entry; else index.push(entry);
  index.sort((a, b) => a.shot.localeCompare(b.shot));
  details.shots[r.shot] = { ...r, nodes: json.nodes.length, meshesInJson: (json.meshes || []).length, images: (json.images || []).length, extensionsUsed: json.extensionsUsed || [],
    validator: { errors: v.issues.numErrors, warnings: v.issues.numWarnings, infos: v.issues.numInfos, messages: v.issues.messages.filter((m) => m.severity <= 1).map((m) => `${m.code} ${m.pointer || ''} ${m.message}`) },
    badKeys, pageWarnings: [...new Set(warnings)], ok, seconds: (Date.now() - t) / 1000 };
  fs.writeFileSync(indexFile, JSON.stringify(index, null, 1));
  fs.writeFileSync(detailsFile, JSON.stringify(details, null, 1));
  console.log(`${r.shot} ${ok ? 'OK' : 'FAIL'} ${(r.bytes / 1e6).toFixed(1)}MB nodes=${json.nodes.length} tris=${r.triangles} tracks=${r.reload.clipTracks} animated=${r.animated.length} proxies=${r.proxies.length} hemi=${r.extras.hemiLights.length} lightTr=${r.extras.lightTracks.length} opTr=${r.extras.opacityTracks.length} emTr=${r.extras.emissiveTracks.length} add=${r.extras.additive.length} uvTr=${Object.keys(r.extras.uvTracks).length} lProps=${r.extras.lightProps.length} icSplit=${Object.keys(r.instanceColorSplits).length} bgTr=${+r.extras.backgroundTrack} hemiCol=${r.extras.hemiColorTracks.join(',') || 0}${badKeys.length ? ' BAD=' + badKeys.slice(0, 5).join(',') : ''} camErr=${r.reload.cameraReplayMaxErr?.toExponential(1)} validator=${v.issues.numErrors}E/${v.issues.numWarnings}W ${((Date.now() - t) / 1000).toFixed(1)}s`);
}
await browser.close();
server.close();
const bad = index.filter((e) => !details.shots[e.shot].ok).map((e) => e.shot);
console.log(bad.length ? `FAILED: ${bad.join(' ')}` : `done ${index.length} shots -> ${OUT}`);
process.exit(bad.length ? 1 : 0);
