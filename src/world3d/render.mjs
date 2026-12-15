// render.mjs — full 3683-frame in-page capture for ffmpeg crf17. Resumes: skips frames already on disk.
// Usage: node render.mjs [--out dir] [--frames N] [--root dir] [--chrome path] [--gpu metal|swiftshader] [--port n]
// Env: WORLD_OUT (default ./out), WORLD_FRAMES (default 3683), WORLD_ROOT (default: this script's directory),
//      WORLD_CHROME (default: first installed Chrome/Chromium), WORLD_GPU (default metal on macOS, else swiftshader), WORLD_PORT
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const CHROMES = ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/chromium-browser', '/usr/bin/chromium', '/usr/bin/google-chrome'];

const args = {};
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i];
  if (a.startsWith('--')) args[a.slice(2)] = process.argv[i + 1]?.startsWith('--') ? true : process.argv[++i];
}
const ROOT = path.resolve(args.root || process.env.WORLD_ROOT || fileURLToPath(new URL('.', import.meta.url))) + path.sep;
const OUT = args.out || process.env.WORLD_OUT || 'out';
const PORT = Number(args.port || process.env.WORLD_PORT || 8954);
const N = Number(args.frames || process.env.WORLD_FRAMES || 3683), FPS = 30;
const GPU = args.gpu || process.env.WORLD_GPU || (process.platform === 'darwin' ? 'metal' : 'swiftshader');
const CHROME = args.chrome || process.env.WORLD_CHROME || CHROMES.find((p) => fs.existsSync(p)) || 'google-chrome';
fs.mkdirSync(OUT, { recursive: true });

const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  const mime = p.endsWith('.html') ? 'text/html' : p.endsWith('.ttc') ? 'font/collection' : 'text/javascript';
  res.writeHead(200, { 'Content-Type': mime });
  fs.createReadStream(p).pipe(res);
});
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: 'new',
  args: ['--no-sandbox', '--window-size=1280,640', '--force-device-scale-factor=1',
    ...(GPU === 'metal' ? ['--use-angle=metal'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'])],
});
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 640 });
page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
await page.goto(`http://127.0.0.1:${PORT}/scene.html?t=0`, { waitUntil: 'load', timeout: 60000 });
await page.evaluate(() => window.__ready);
console.log('ready, capturing', N, 'frames');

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
for (let f = 0; f < N; f++) {
  const file = path.join(OUT, `f${String(f).padStart(4, '0')}.png`);
  if (fs.existsSync(file) && fs.statSync(file).size > 1000) continue;
  const b64 = await cap(f / FPS);
  fs.writeFileSync(file, Buffer.from(b64, 'base64'));
  if (f % 250 === 0) console.log(`f${f}/${N} ${(Date.now() - t0) / 1000}s`);
}
console.log('captured all in', (Date.now() - t0) / 1000, 's');
await browser.close();
server.close();
