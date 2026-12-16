// harness.mjs — serve this directory, capture setTime stills via puppeteer-core.
// Usage: node harness.mjs [--out dir] [--times 3,9.9,...] [--gpu swiftshader|metal] [--root dir] [--chrome path]
// Env: WORLD_ROOT (default: this script's directory), WORLD_CHROME (default: first installed Chrome/Chromium),
//      WORLD_GPU=metal|swiftshader (default metal on macOS, else swiftshader), WORLD_PORT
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
const OUT = args.out || '/tmp/w3stills';
const TIMES = (args.times || '3,9.9,16.5,21.75,30,33.6,38,42.5,47.3,51.2,52.75,56,59.9,63,68,75,81,87,90,97,110,115,120,122.5')
  .split(',').map(Number).filter(Number.isFinite);
const PORT = Number(args.port || process.env.WORLD_PORT || 8931);
const GPU = args.gpu || process.env.WORLD_GPU || (process.platform === 'darwin' ? 'metal' : 'swiftshader');
const CHROME = args.chrome || process.env.WORLD_CHROME || CHROMES.find((p) => fs.existsSync(p)) || 'google-chrome';

const MIME = { '.html':'text/html', '.js':'text/javascript', '.mjs':'text/javascript', '.json':'application/json', '.ttc':'font/collection', '.png':'image/png' };
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
});
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
fs.mkdirSync(OUT, { recursive: true });

const gpuArgs = GPU === 'metal'
  ? ['--use-angle=metal']
  : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--window-size=1280,640', ...gpuArgs],
});
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 640 });
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

await page.goto(`http://127.0.0.1:${PORT}/scene.html?t=0`, { waitUntil: 'load', timeout: 60000 });
await page.evaluate(() => window.__ready);
await new Promise((r) => setTimeout(r, 300));

const results = [];
for (const t of TIMES) {
  const info = await page.evaluate((tt) => window.__camInfo(tt), t);
  const file = path.join(OUT, `t${t}.png`);
  await page.screenshot({ path: file });
  const size = fs.statSync(file).size;
  results.push({ t, ...info, file, size });
  console.log(`t=${t} S${info.shot} ${info.window} pos=${info.pos.map((v)=>v.toFixed(1)).join(',')} look=${info.lookAt.map((v)=>v.toFixed(1)).join(',')} ${size}B`);
}
const pageErrors = await page.evaluate(() => window.__errors || []);
console.log('ERRORS', JSON.stringify([...errors, ...pageErrors]));
fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify({ results, errors: [...errors, ...pageErrors] }, null, 1));
await browser.close();
server.close();
console.log(`done ${results.length} stills -> ${OUT}`);
