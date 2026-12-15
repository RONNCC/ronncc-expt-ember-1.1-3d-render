// render.mjs — deterministic first-10s capture: serves this dir, drives index.html setTime(f/30), writes fNNNN.png.
// Usage: node render.mjs [--out dir] [--frames 300] [--only 0,90,180] [--port 8952] [--chrome path]
// Resumes: skips frames already on disk. Encode: ffmpeg -framerate 30 -i out/f%04d.png -c:v libx264 -crf 17 -pix_fmt yuv420p x.mp4
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer';

const args = {};
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i];
  if (a.startsWith('--')) args[a.slice(2)] = process.argv[++i];
}
const ROOT = path.resolve(fileURLToPath(new URL('.', import.meta.url))) + path.sep;
const OUT = args.out || 'out';
const PORT = Number(args.port || process.env.FIRST10S_PORT || 8952);
const N = Number(args.frames || 300), FPS = 30;
const FRAMES = args.only ? args.only.split(',').map(Number) : [...Array(N).keys()];
const CHROME = args.chrome || process.env.PUPPETEER_EXECUTABLE_PATH || '/usr/bin/chromium-browser';
fs.mkdirSync(OUT, { recursive: true });

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript' };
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
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--window-size=1280,640', '--force-device-scale-factor=1',
    '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 640 });
page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log('CONSOLE', m.text()); });
await page.goto(`http://127.0.0.1:${PORT}/index.html?t=0`, { waitUntil: 'load', timeout: 120000 });
await page.waitForFunction(() => window.__ready === true, { timeout: 300000 });
const errs = await page.evaluate(() => window.__errors);
if (errs.length) throw new Error('page errors: ' + errs.join('; '));
console.log('ready, capturing', FRAMES.length, 'frames');

const cap = async (t) => page.evaluate(async (tt) => {
  window.setTime(tt);
  const c = document.querySelector('canvas');
  const b = await new Promise((r) => c.toBlob(r, 'image/png'));
  const buf = new Uint8Array(await b.arrayBuffer());
  let s = '';
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(s);
}, t);

const t0 = Date.now();
for (const f of FRAMES) {
  const file = path.join(OUT, `f${String(f).padStart(4, '0')}.png`);
  if (fs.existsSync(file) && fs.statSync(file).size > 1000) continue;
  fs.writeFileSync(file, Buffer.from(await cap(f / FPS), 'base64'));
  if (f % 30 === 0) console.log(`f${f} ${(Date.now() - t0) / 1000}s`);
}
console.log('captured in', (Date.now() - t0) / 1000, 's');
await browser.close();
server.close();
