// critic.mjs — render-critic harness for world3d (Twelve Steps, 0-122.767s)
// Captures GPU-Chrome stills via scene.html window.__camInfo(t) (integrator API),
// computes per-frame pixel stats in-page (no PIL/ImageMagick needed), builds
// contact sheets, and emits a collision/visual-flag checklist (CHECKLIST.md).
//
// REFRESH WORLD COPY (after scene.html/modules change in sandbox):
//   SBX=9ffefdc2-69dd-440a-a886-a2d163adf7d4 P=791b245a-ca0c-41dd-9f48-b3962757954c E=66d24e0e-a7b6-4646-b963-93668da251a3
//   railway sandbox exec --id $SBX -p $P -e $E --session refresh1 -- bash -lc \
//     'cd /work/world3d && tar czf - scene.html harbour3d.js street3d.js tram3d.js props3d.js camera3d.js ext60-a.js ext60-b.js ext60-c.js node_modules/three/build node_modules/three/examples/jsm/controls node_modules/puppeteer-core node_modules/@puppeteer node_modules/ws node_modules/chromium-bidi node_modules/devtools-protocol package.json | base64 -w0' \
//     > /tmp/critic-render/world.tgz.b64 2>/tmp/critic-render/transfer.err
//   base64 -d /tmp/critic-render/world.tgz.b64 | tar xzf - -C /tmp/world3d-render/world3d
//   (fonts/ on Mac = symlink to /System/Library/Fonts/PingFang.ttc; sandbox fonts are
//    symlinks to sandbox-only Noto .ttc — do NOT overwrite Mac fonts/ from sandbox tar.)
//
// USAGE
//   node critic.mjs                                   # every 2s, t=0..122 (62 frames), GPU metal, sheets+checklist
//   node critic.mjs --smoke                           # t=3,38,90 only
//   node critic.mjs --times 3,38,90 --out /tmp/critic-render/smoke
//   node critic.mjs --gpu swiftshader                 # software fallback (slow, stills only)
//   node critic.mjs --root /tmp/world3d-render/world3d --out /tmp/critic-render/frames --port 8941
// Env: WORLD_CHROME (default: first installed Chrome/Chromium), WORLD_GPU=metal|swiftshader, WORLD_PORT,
//      WORLD_ROOT (default: ../src/world3d next to this script), WORLD_OUT
// Exit: 0 ok; 2 = ran but renderer was SwiftShader while metal requested (not GPU); 1 = hard fail.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const argv = process.argv.slice(2);
const args = {};
for (let i = 0; i  < argv.length; i++) {
  const a = argv[i];
  if (!a.startsWith('--')) continue;
  const k = a.slice(2);
  args[k] = (i + 1 < argv.length && !argv[i + 1].startsWith('--')) ? argv[++i] : true;
}
const flag = (k) => args[k] === true || args[k] === 'true';
const ROOT = path.resolve(String(args.root || process.env.WORLD_ROOT || fileURLToPath(new URL('../src/world3d', import.meta.url))));
const OUT = path.resolve(String(args.out || process.env.WORLD_OUT || '/tmp/critic-render/frames'));
const PORT = Number(args.port || process.env.WORLD_PORT || 8941);
const GPU = String(args.gpu || process.env.WORLD_GPU || (process.platform === 'darwin' ? 'metal' : 'swiftshader'));
const CHROME = String(args.chrome || process.env.WORLD_CHROME ||
  ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/chromium-browser', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => fs.existsSync(p)) || 'google-chrome');
const END = 122.767;
let TIMES;
if (flag('smoke')) TIMES = [3, 38, 90];
else if (args.times) TIMES = String(args.times).split(',').map(Number).filter(Number.isFinite);
else { const step = Number(args.step || 2); TIMES = []; for (let t = 0; t <= 122; t += step) TIMES.push(t); }
const SHEET_N = Number(args.sheet || 12); // frames per contact sheet
const shots = [
  [0, 'S1 harbour night, ferry L->R, pole FG exits ~2s'],
  [6.267, 'S2 top-down crossing, red umbrella pull-up (Ø46%w->8%w)'],
  [13.5, 'S3 treasure map CU pull-back'],
  [19.5, 'S4 tram interior OTS elderly woman, neon night'],
  [24, 'S5 tram window neon->day wipe ~28.8-31.5'],
  [35.267, 'S6 Wing Kee shopfront, man opens shutter'],
  [41, 'S7 pocket-watch CU rack focus L->R'],
  [44.267, 'S8 Wing Kee wide -> Victoria Bank morph ~46.3-50.8'],
  [51.5, 'S9 fruit stall, woman+red umbrella exits right'],
  [54, 'S10 aerial neon street canyon, tiny umbrella'],
  [58, 'S11 ferry through alley gap, pan to lit window'],
  [61.5, 'S12 map returns, held close'],
  [65, 'S13 water tilt-down -> FORMER SHORELINE plaque'],
  [72.5, 'S14 feet/shoes CU on gold line, NO umbrella'],
  [77.267, 'S15 big-tree wide reveal, woman bends to roots'],
  [84.5, 'S16 hand at roots brushes leaves, tin sliver'],
  [89.5, 'S17 tin-lid ECU push-in, lid lifts at tail'],
  [94.767, 'S18 shells Daddy/Me -> pull-back -> sunset morph ~106.5 -> fade/title ~116.5+'],
];
const shotOf = (t) => { let s = shots[0]; for (const sh of shots) if (t >= sh[0]) s = sh; return s; };

if (!fs.existsSync(path.join(ROOT, 'scene.html'))) { console.error('FAIL no scene.html under', ROOT); process.exit(1); }
const req = createRequire(path.join(ROOT, 'package.json'));
let puppeteer;
// dynamic import: puppeteer-core >=24 is ESM-only and the path is ROOT-relative (runtime)
try { const m = await import(pathToFileURL(req.resolve('puppeteer-core')).href); puppeteer = m.default || m; }
catch (e) { console.error('FAIL puppeteer-core not under ROOT/node_modules:', e.message); process.exit(1); }
fs.mkdirSync(OUT, { recursive: true });
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.ttc': 'font/collection', '.png': 'image/png', '.jpg': 'image/jpeg' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const base = u.startsWith('/frames/') ? OUT : ROOT;
  const rel = u.startsWith('/frames/') ? u.slice('/frames/'.length) : u;
  const p = path.join(base, rel);
  if (!p.startsWith(base) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(p).pipe(res);
});
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));

const gpuArgs = GPU === 'metal' ? ['--use-angle=metal'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--window-size=1280,640', ...gpuArgs] });
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 640, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
await page.goto(`http://127.0.0.1:${PORT}/scene.html?t=0`, { waitUntil: 'load', timeout: 60000 });
await Promise.race([
  page.evaluate(() => Promise.allSettled([window.__ready, window.fontsReady])),
  new Promise((r) => setTimeout(r, 20000)),
]);
await new Promise((r) => setTimeout(r, 300));
const rendererInfo = await page.evaluate(() => {
  try {
    const c = document.querySelector('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    const ext = gl && gl.getExtension('WEBGL_debug_renderer_info');
    return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : String(gl && gl.getParameter(gl.RENDERER));
  } catch (e) { return 'unknown:' + e.message; }
});
const isSwift = /swiftshader|llvmpipe|software/i.test(rendererInfo || '');
console.log(`GPU(${GPU}) renderer=${rendererInfo}${isSwift ? '  <-- SOFTWARE, NOT GPU' : ''}`);

const results = [];
for (const t of TIMES) {
  const rec = await page.evaluate((tt) => {
    const info = window.__camInfo(tt);
    // pixel stats from the just-rendered canvas (preserveDrawingBuffer:true in scene.html)
    let stats = null;
    try {
      const src = document.querySelector('canvas');
      const c = document.createElement('canvas'); c.width = 64; c.height = 32;
      const x = c.getContext('2d'); x.drawImage(src, 0, 0, 64, 32);
      const d = x.getImageData(0, 0, 64, 32).data;
      let sum = 0, sq = 0, black = 0, white = 0; const n = 64 * 32;
      for (let i = 0; i < d.length; i += 4) {
        const l = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
        sum += l; sq += l * l; if (l < 10) black++; if (l > 247) white++;
      }
      const mean = sum / n;
      stats = { meanLuma: +mean.toFixed(1), stdLuma: +Math.sqrt(Math.max(0, sq / n - mean * mean)).toFixed(1),
        pctBlack: +(100 * black / n).toFixed(1), pctWhite: +(100 * white / n).toFixed(1) };
    } catch (e) { stats = { error: String(e.message || e) }; }
    return { ...info, stats };
  }, t);
  const name = `t${String(t).replace('.', '_')}.png`;
  await page.screenshot({ path: path.join(OUT, name) });
  const size = fs.statSync(path.join(OUT, name)).size;
  const s = rec.stats || {};
  const auto = [];
  if (s.pctBlack >= 90) auto.push('BLACK');
  if (s.stdLuma !== undefined && s.stdLuma < 3) auto.push('BLANK?');
  if (s.pctWhite >= 90) auto.push('WHITEOUT');
  if (size < 8000) auto.push('TINY-PNG');
  results.push({ t, file: name, bytes: size, shot: rec.shot, frame: rec.frame, window: rec.window,
    pos: rec.pos, lookAt: rec.lookAt, stats: rec.stats, autoFlags: auto });
  console.log(`t=${t} S${rec.shot} ${rec.window} luma=${s.meanLuma} std=${s.stdLuma} black%=${s.pctBlack} ${size}B ${auto.join('+')}`);
}
const pageErrors = await page.evaluate(() => window.__errors || []).catch(() => []);
const allErrors = [...errors, ...pageErrors];
// ---- contact sheets (rendered in Chrome from served /frames/, no ImageMagick) ----
const sheets = [];
if (!flag('no-sheets') && results.length) {
  for (let i = 0; i < results.length; i += SHEET_N) {
    const chunk = results.slice(i, i + SHEET_N);
    const cells = chunk.map((r) => {
      const [, label] = shotOf(r.t);
      return `<figure><img src="/frames/${r.file}"><figcaption>t=${r.t} S${r.shot} luma=${r.stats?.meanLuma ?? '?'}${r.autoFlags.length ? ' ⚑' + r.autoFlags.join('+') : ''}<br>${label}</figcaption></figure>`;
    }).join('');
    await page.setViewport({ width: 1296, height: 940, deviceScaleFactor: 1 });
    await page.setContent(`<style>body{margin:0;background:#111;color:#ddd;font:11px monospace}#g{display:flex;flex-wrap:wrap}figure{margin:4px;width:424px}img{width:424px;height:212px}figcaption{white-space:nowrap;overflow:hidden}</style><div id="g">${cells}</div>`, { waitUntil: 'load', timeout: 30000 });
    await page.evaluate(() => Promise.all([...document.images].map((im) => im.complete && im.naturalWidth ? null : new Promise((r) => { im.onload = r; im.onerror = r; }))));
    const name = `sheet-${String(sheets.length + 1).padStart(2, '0')}.png`;
    await page.screenshot({ path: path.join(OUT, name) });
    sheets.push(name); console.log('sheet', name, chunk.map((r) => r.t).join(','));
  }
  await page.setViewport({ width: 1280, height: 640, deviceScaleFactor: 1 });
}
fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify({ gpu: GPU, renderer: rendererInfo, swiftShader: isSwift, root: ROOT, times: TIMES, results, sheets, errors: allErrors }, null, 1));

// ---- checklist template ----
const L = [];
L.push('# Render-critic checklist — world3d stills', '');
L.push(`Generated by critic.mjs · root \`${ROOT}\` · GPU(${GPU}) renderer=\`${rendererInfo}\`${isSwift ? ' · **SOFTWARE RENDERER — not GPU evidence**' : ''} · ${results.length} frames: t=${TIMES[0]}..${TIMES[TIMES.length - 1]}`, '');
L.push('## How to use / limits', '',
  '- Camera-in-geometry (near plane inside a mesh, path clipping a wall) CANNOT be detected from',
  '  stills alone — there is no depth. Visual proxies only: sudden full-frame flat colour/wall',
  '  texture fill, subject absent where camera pos (results.json) is inside a known volume,',
  '  geometry slicing across frame edge at extreme close range. Confirm real collisions with',
  '  camera-pos vs geometry audit (ClipAudit/CollisionAudit), not this sheet.',
  '- Auto-flags come from pixel stats: BLACK = ≥90% pixels luma<10; BLANK? = luma stddev<3;',
  '  WHITEOUT = ≥90% pixels luma>247; TINY-PNG = file <8KB. `⚑` on contact sheets = auto-flagged.',
  '- S18 fade/title (t≈116.5-122) is intentionally near-black, then title on black: do NOT flag',
  '  BLACK there unless title text is missing/illegible. S1/S11 are the darkest narrative shots.',
  '- Mirrored text: check every sign/plaque/map — canvas textures flip easily; text must read L→R.',
  '- Tick per frame by eye on contact sheets, then open full PNG for any ticked frame.', '');
L.push('## Expected subject per shot (contract §2)', '');
for (const [t0, label] of shots) L.push(`- from t=${t0}: ${label}`);
L.push('', '## Per-frame flags', '',
  'Columns: ☐blank ☐wrong-subject ☐clipping-visible ☐floating ☐mirrored-text ☐black ☐ground-void ☐back-of-building ☐cam-in-geometry-suspect · notes', '',
  '| t | S | luma mean/std | %black | auto | blank | wrong-subject | clipping | floating | mirrored-text | black | ground-void | back-of-bldg | cam-in-geom? | notes |',
  '|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
for (const r of results) {
  const s = r.stats || {};
  L.push(`| ${r.t} | S${r.shot} | ${s.meanLuma ?? '?'}/${s.stdLuma ?? '?'} | ${s.pctBlack ?? '?'} | ${r.autoFlags.join('+') || '—'} | ☐ | ☐ | ☐ | ☐ | ☐ | ☐ | ☐ | ☐ | ☐ |  |`);
}
L.push('', '## Camera path (from __camInfo, for collision cross-check)', '', '| t | S | pos | lookAt |', '|---|---|---|---|');
for (const r of results) L.push(`| ${r.t} | S${r.shot} | ${r.pos.map((v) => (+v).toFixed(1)).join(', ')} | ${r.lookAt.map((v) => (+v).toFixed(1)).join(', ')} |`);
if (allErrors.length) L.push('', '## Page errors', '', ...allErrors.map((e) => `- ${e}`));
fs.writeFileSync(path.join(OUT, 'CHECKLIST.md'), L.join('\n') + '\n');

await browser.close(); server.close();
console.log(`done ${results.length} stills, ${sheets.length} sheets -> ${OUT}`);
console.log(`checklist: ${path.join(OUT, 'CHECKLIST.md')}`);
if (allErrors.length) console.log('ERRORS', JSON.stringify(allErrors));
process.exit(isSwift && GPU === 'metal' ? 2 : 0);
