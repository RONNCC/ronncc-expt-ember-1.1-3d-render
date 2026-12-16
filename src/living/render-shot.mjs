// render-shot.mjs — render a shot (src/living/shots/<name>.json) through living.html to PNG frames + mp4.
// Usage: node render-shot.mjs --shot umbrella_crane [--res 1280x640] [--tape ./out/m1] [--out out] [--every 1]
//        [--chrome path] [--gpu swiftshader|metal] [--port 8961] [--t0 s --t1 s] [--tod start]
// --tod dawn|day|dusk|night|hour|HH:MM turns on deterministic time-of-day lighting (default off).
// --t0/--t1 render only that sub-range of the shot (tape seconds, inside the shot's t0..t1); cut.mjs uses it for EDL cuts.
// Frames: <out>/<shot>/f%04d.png (frame f at t = t0 + f/fps; existing frames are skipped, so reruns resume),
// then ffmpeg -> <out>/<shot>/<shot>.mp4. In Docker use debian chromium (Alpine chromium lacks WebGL) + swiftshader.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const CHROMES = ['/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'];
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm' };

const args = {};
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i];
  if (a.startsWith('--')) args[a.slice(2)] = process.argv[i + 1]?.startsWith('--') ? true : process.argv[++i];
}
const ROOT = fileURLToPath(new URL('.', import.meta.url));
const NAME = args.shot || 'umbrella_crane';
const shot = JSON.parse(fs.readFileSync(path.join(ROOT, 'shots', `${NAME}.json`), 'utf8'));
const [W, H] = (args.res || (shot.res || [1280, 640]).join('x')).split('x').map(Number);
const OUT = path.join(args.out || path.join(ROOT, 'out'), NAME);
const EVERY = Number(args.every || 1); // >1 = quick preview of every Nth frame (mp4 skipped)
const PORT = Number(args.port || 8961);
const GPU = args.gpu || (process.platform === 'darwin' ? 'metal' : 'swiftshader');
const CHROME = args.chrome || CHROMES.find((p) => fs.existsSync(p));
const FPS = shot.fps || 30;
const T0 = Number(args.t0 ?? shot.t0), T1 = Number(args.t1 ?? shot.t1);
if (!(T0 >= shot.t0 && T1 <= shot.t1 && T1 > T0)) throw new Error(`--t0/--t1 ${T0}..${T1} outside shot ${shot.t0}..${shot.t1}`);
fs.mkdirSync(OUT, { recursive: true });

const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
});
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: 'new',
  args: ['--no-sandbox', `--window-size=${W},${H}`, '--force-device-scale-factor=1',
    ...(GPU === 'metal' ? ['--use-angle=metal'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'])],
});
try {
  const page = await browser.newPage();
  await page.setViewport({ width: W, height: H });
  const pageError = new Promise((_, rej) => page.on('pageerror', (e) => { console.log('PAGEERROR', e.message); rej(e); }));
  page.on('console', (m) => { if (m.type() === 'warning' || m.type() === 'error') console.log('PAGE', m.text()); });
  const q = new URLSearchParams({ shot: NAME, t: String(T0), res: `${W}x${H}`, ...(args.tape ? { tape: args.tape } : {}), ...(args.tod ? { tod: args.tod } : {}) });
  await page.goto(`http://127.0.0.1:${PORT}/living.html?${q}`, { waitUntil: 'load', timeout: 120000 });
  // a throw while the player module loads means __ready never appears: fail fast instead of timing out
  await Promise.race([page.waitForFunction('window.__ready', { timeout: 300000 }), pageError]);
  await page.evaluate(() => window.__ready);

  const N = Math.round((T1 - T0) * FPS), t0 = Date.now();
  console.log(`rendering ${NAME} ${N} frames ${W}x${H} -> ${OUT}`);
  for (let f = 0; f < N; f += EVERY) {
    const file = path.join(OUT, `f${String(f).padStart(4, '0')}.png`);
    if (fs.existsSync(file) && fs.statSync(file).size > 1000) continue;
    const b64 = await page.evaluate(async (tt) => {
      window.__setTime(tt);
      const blob = await new Promise((r) => document.querySelector('canvas').toBlob(r, 'image/png'));
      const buf = new Uint8Array(await blob.arrayBuffer());
      let s = '';
      for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
      return btoa(s);
    }, T0 + f / FPS);
    fs.writeFileSync(file, Buffer.from(b64, 'base64'));
    if (f % 60 === 0) console.log(`f${f}/${N} ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  }
  if (EVERY === 1) {
    const mp4 = path.join(OUT, `${NAME}.mp4`);
    const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', path.join(OUT, 'f%04d.png'),
      '-c:v', 'libx264', '-crf', '17', '-pix_fmt', 'yuv420p', mp4], { stdio: 'inherit' });
    if (r.status !== 0) throw new Error(`ffmpeg exit ${r.status}`);
    console.log('wrote', mp4);
  }
} finally {
  await browser.close();
  server.close();
}
