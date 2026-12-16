// Smoke-check a deployed (or locally served) site in headless Chromium with SwiftShader WebGL.
// node site/check.mjs <baseUrl|distDir> [shotDir]  — runs in the pagesviewer image (see check.sh). Exits 1 on any failure.
// A directory argument is served on localhost first (pre-deploy check).
import puppeteer from '/deps/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

let base = process.argv[2] || 'site/dist';
if (!/^https?:/.test(base)) {
  const root = base, types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png' };
  const srv = createServer(async (q, s) => {
    let p = join(root, normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, ''));
    if (p.endsWith('/')) p += 'index.html';
    try { const b = await readFile(p); s.writeHead(200, { 'content-type': types[extname(p)] || 'application/octet-stream' }); s.end(b); }
    catch { s.writeHead(404); s.end(); }
  });
  await new Promise((r) => srv.listen(0, r));
  base = `http://localhost:${srv.address().port}/`;
  process.on('exit', () => srv.close());
}
base = base.replace(/\/?$/, '/');
const shots = process.argv[3] || '/tmp';
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/chromium',
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'],
});
const results = [];
let failed = false;

// Mean/stddev of the WebGL canvas (preserveDrawingBuffer is on in both viewers): blank = near-zero spread.
const canvasStats = () => {
  const src = document.querySelector('canvas');
  const c = document.createElement('canvas'); c.width = 160; c.height = 80;
  const g = c.getContext('2d'); g.drawImage(src, 0, 0, 160, 80);
  const d = g.getImageData(0, 0, 160, 80).data;
  let s = 0, s2 = 0, n = 0;
  for (let i = 0; i < d.length; i += 4) { const l = (d[i] + d[i + 1] + d[i + 2]) / 3; s += l; s2 += l * l; n++; }
  const mean = s / n;
  return { w: src.width, h: src.height, mean: +mean.toFixed(1), std: +Math.sqrt(s2 / n - mean * mean).toFixed(1) };
};

async function visit(name, path, readyExpr, extra) {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 720 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // Media elements abort their first request once metadata is in (normal), so aborted media fetches are not errors.
  page.on('requestfailed', (r) => { if (!/fonts\//.test(r.url()) && !(r.resourceType() === 'media' && r.failure()?.errorText === 'net::ERR_ABORTED')) errors.push(`requestfailed ${r.url()} ${r.failure()?.errorText}`); });
  page.on('response', (r) => { if (r.status() >= 400 && !/fonts\//.test(r.url())) errors.push(`${r.status()} ${r.url()}`); });
  const t0 = Date.now();
  await page.goto(base + path, { waitUntil: 'domcontentloaded', timeout: 120e3 });
  const r = { name, path, errors };
  try {
    if (readyExpr) { await page.waitForFunction(readyExpr, { timeout: 180e3, polling: 100 }); r.firstFrameMs = Date.now() - t0; }
    if (extra) Object.assign(r, await extra(page));
  } catch (e) { errors.push(String(e.message)); }
  await page.screenshot({ path: `${shots}/${name}.png` });
  const fail = errors.length || (r.canvas && r.canvas.std < 4);
  failed ||= !!fail;
  results.push({ ...r, ok: !fail });
  console.log(JSON.stringify({ ...r, ok: !fail }));
  await page.close();
}

const tapeTiming = (page) => page.evaluate(() => performance.getEntriesByType('resource').filter((e) => /tape\.bin|rapier|three\.module/.test(e.name))
  .map((e) => ({ url: e.name.split('/').slice(-2).join('/'), ms: Math.round(e.duration), transfer: e.transferSize, encoded: e.encodedBodySize, decoded: e.decodedBodySize })));

await visit('landing', '', null, async (p) => ({
  cards: await p.$$eval('.card h2', (h) => h.map((x) => x.textContent)),
  video: await p.evaluate(() => { const v = document.querySelector('video'); v.muted = true; v.play().catch(() => {}); })
    .then(() => p.waitForFunction(() => document.querySelector('video').currentTime > 1, { timeout: 60e3 }))
    .then(() => p.evaluate(() => { const v = document.querySelector('video'); return { playedTo: +v.currentTime.toFixed(2), duration: v.duration, w: v.videoWidth, h: v.videoHeight }; })),
}));
await visit('living-free', 'living/living.html?free=1&res=1280x640&t=20', 'window.__ready && window.__reader', async (p) => {
  await p.click('#play'); await new Promise((r) => setTimeout(r, 1500)); await p.click('#play');
  await p.click('#copykey');
  return {
    canvas: await p.evaluate(canvasStats), hud: await p.$eval('#hud', (e) => e.textContent), key: await p.$eval('#key', (e) => e.textContent),
    shotOptions: await p.$$eval('#free select option', (o) => o.map((x) => x.value || 'free')), net: await tapeTiming(p),
  };
});
await visit('living-shot', 'living/living.html?free=1&res=1280x640&shot=umbrella_crane', 'window.__ready && window.__reader', async (p) => ({
  canvas: await p.evaluate(canvasStats), hud: await p.$eval('#hud', (e) => e.textContent),
}));
await visit('filmset', 'world3d/scene.html?free=1&t=20', "document.getElementById('hud').textContent", async (p) => {
  const t = Date.now(); await p.waitForFunction('window.__sceneReady', { timeout: 120e3 }); // + font settle
  const fontsSettledMs = Date.now() - t;
  const buttons = await p.$$eval('#shots button', (b) => b.map((x) => x.textContent));
  const before = await p.evaluate(canvasStats);
  await p.evaluate(() => [...document.querySelectorAll('#shots button')].find((b) => b.textContent === 'S5')?.click());
  return { fontsSettledMs, buttons: `${buttons[0]}–${buttons.at(-1)} (${buttons.length})`, canvas: await p.evaluate(canvasStats), canvasAtT20: before, hud: await p.$eval('#hud', (e) => e.textContent), net: await tapeTiming(p) };
});
if (process.env.BENCH !== '0') await visit('sim-bench', 'living/sim-bench.html', 'window.__bench', async (p) => {
  const bench = await p.evaluate(() => window.__bench);
  if (bench.error || !bench.match) throw new Error(`bench: ${bench.error || 'tape hash differs from prebaked tape'}`);
  return { bench };
});

await browser.close();
process.exit(failed ? 1 : 0);
