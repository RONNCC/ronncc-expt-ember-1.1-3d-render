// Pictures of the live WebGL view (living.html), for helpers without a browser. Runs in .github/workflows/live-views.yml.
// Usage: node tools/ci/live-views.mjs <out dir>      after `npm install` and the opening20 tape in src/living
// Writes <view>_f<frame>.png, every view at two moments 1/3 s apart, and report.txt: per view the cost of a frame,
// then page errors and warnings. Exits 1 when a page throws, a view module is skipped or a picture is missing.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../src/living/', import.meta.url));
const puppeteer = createRequire(path.join(ROOT, 'package.json'))('puppeteer-core');
const OUT = path.resolve(process.argv[2]);
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
const FPS = 30, STEP = 10; // frames between the two pictures of a view
const COST_MS = 6000, COST_N = 5; // timing stops at whichever comes first
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm' };

// A page per shot, and one walking page for all street spots. `frame` is the first picture; the tram shot is too short for
// a second one after its check frame, so its pair is the check frame and 1/3 s before (the camera waits at the cut).
// pos: feet on the ground, eye 1.65 m up as in player.js; without one the walk button's own start is shown.
const PAGES = [
  { q: 'shot=opening_harbour', views: [{ name: 'harbour', frame: 90 }] },
  { q: 'shot=opening_crossing', views: [{ name: 'crossing', frame: 290 }] },
  { q: 'shot=opening_map', views: [{ name: 'map', frame: 480 }] },
  { q: 'shot=opening_tram', views: [{ name: 'tram', frame: 592 - STEP }] },
  { q: 'free=1', views: [
    { name: 'walk', frame: 290 },
    { name: 'lamp', frame: 290, pos: [21.5, 23.4], look: [26, 3, 26.8] }, // the street lamp at x 26
    { name: 'tramside', frame: 480, pos: [25, 55], look: [18, 2.2, 60.6] }, // the tram waiting at its stop
  ] },
];

fs.mkdirSync(OUT, { recursive: true });
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const launch = () => puppeteer.launch({ executablePath: CHROME, headless: true, protocolTimeout: 150000,
  args: ['--no-sandbox', '--window-size=1280,640', '--force-device-scale-factor=1', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

const t0 = Date.now(), log = (...a) => console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s`, ...a);
const cost = [], errors = new Set(), notes = new Set();

async function open(browser, { q, views }) {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 640 });
  page.on('pageerror', (e) => errors.add(`${q}: ${e.message}`));
  page.on('console', (m) => {
    if (!/^(error|warn)/.test(m.type())) return;
    if (/GPU stall due to ReadPixels/.test(m.text())) return; // our own flush
    (/^(skip|view|no tape) /.test(m.text()) ? errors : notes).add(`${q}: ${m.text().slice(0, 300)}`);
  });
  await page.goto(`http://127.0.0.1:${server.address().port}/living.html?${q}&tape=./out/opening20&t=${views[0].frame / FPS}`, { timeout: 240000 });
  await page.waitForFunction('window.__ready', { timeout: 240000, polling: 200 });
  if (q === 'free=1') await page.click('#walk');
  log('ready', q);
  return page;
}

const aim = (page, v) => v.pos && page.evaluate(async ({ pos: [x, z], look }) => {
  const { groundAt } = await import('./camera/walk.js');
  window.__camera.position.set(x, groundAt(window.__district.walkable, x, z) + 1.65, z);
  window.__camera.lookAt(...look);
}, v);

async function shoot(page, { views }) {
  for (const v of views) {
    await aim(page, v);
    for (const f of [v.frame, v.frame + STEP]) {
      const b64 = await page.evaluate((t) => { window.__setTime(t); return document.querySelector('canvas').toDataURL('image/png').split(',')[1]; }, f / FPS);
      fs.writeFileSync(path.join(OUT, `${v.name}_f${String(f).padStart(4, '0')}.png`), Buffer.from(b64, 'base64'));
    }
    log('pictures', v.name);
  }
}

// js: the main thread's share (rain and crowd placement, three.js), which a real GPU does not lower.
// all: until SwiftShader has drawn it, on the runner's CPU. Runners differ by 40%, so compare all/dry between runs, not ms.
const measure = (page, t) => page.evaluate((t, ms, n) => {
  const gl = document.querySelector('canvas').getContext('webgl2'), px = new Uint8Array(4), rain = window.__scene.getObjectByName('weather');
  const flush = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  const run = () => {
    let js = 0, all = 0, k = 0;
    for (const start = performance.now(); k < n && performance.now() - start < ms; k++) {
      flush();
      const a = performance.now(); window.__setTime(t + k / 30); const b = performance.now(); flush();
      js += b - a; all += performance.now() - a;
    }
    return { js: js / k, all: all / k, k };
  };
  const on = run();
  if (rain) rain.visible = false;
  const off = run();
  if (rain) rain.visible = true;
  return { ...on, off: off.all };
}, t, COST_MS / 2, COST_N);

let browser;
try {
  browser = await launch();
  const pages = await Promise.all(PAGES.map(async (p) => {
    try { return await open(browser, p); } catch (e) { errors.add(`${p.q}: ${e.message}`); return null; }
  }));
  // pictures only once every page is up: the pages share a thread, and one that draws keeps the others from opening in time
  for (const [i, p] of PAGES.entries()) if (pages[i]) try { await shoot(pages[i], p); } catch (e) { errors.add(`${p.q}: ${e.message}`); pages[i] = null; }
  for (const [i, p] of PAGES.entries()) { // one at a time: they share the runner's cores
    if (!pages[i]) continue; // the other pages still show their pictures
    for (const v of p.views) {
      await aim(pages[i], v);
      const c = await measure(pages[i], v.frame / FPS);
      cost.push(`${v.name.padEnd(9)} ${c.js.toFixed(0).padStart(5)} ${c.all.toFixed(0).padStart(6)} ${c.off.toFixed(0).padStart(6)}   ${c.k}`);
    }
    for (const e of await pages[i].evaluate(() => window.__errors)) errors.add(`${p.q}: ${e}`);
  }
  log('timed');
} catch (e) { errors.add(String(e)); }
await browser?.close();
server.close();

for (const v of PAGES.flatMap((p) => p.views)) for (const f of [v.frame, v.frame + STEP]) {
  const n = `${v.name}_f${String(f).padStart(4, '0')}.png`;
  if (!fs.existsSync(path.join(OUT, n))) errors.add(`no picture ${n}`);
}
const list = (s) => (s.size ? [...s].map((e) => `  ${e}`) : ['  none']);
fs.writeFileSync(path.join(OUT, 'report.txt'), [
  'ms per __setTime, 1280x640, SwiftShader on the runner (js = main thread, all = until drawn, dry = all with the weather group hidden)',
  'view         js    all    dry   calls', ...cost, 'page errors:', ...list(errors), 'other warnings:', ...list(notes), ''].join('\n'));
process.exit(errors.size ? 1 : 0);
