import puppeteer from 'puppeteer-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const ROOT = '/work/world3d';
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, new URL(req.url, 'http://x').pathname);
  if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': p.endsWith('.html') ? 'text/html' : 'text/javascript' });
  fs.createReadStream(p).pipe(res);
});
await new Promise((r) => server.listen(8941, '127.0.0.1', r));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--window-size=1280,640', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage();
await p.setViewport({ width: 1280, height: 640 });
p.on('pageerror', (e) => console.log('PAGEERROR', e.message));
await p.goto('http://127.0.0.1:8941/scene.html?t=47.3', { waitUntil: 'load' });
await p.evaluate(() => window.__ready);
const shots = [
  ['s8_all', 47.3, null],
  ['s8_notram', 47.3, 'tram'],
  ['s8_nostreet', 47.3, 'street3d'],
  ['s6_all', 38, null],
  ['s9_all', 52.75, null],
  ['s9_nostreetfg', 52.75, 'street3d'],
  ['s15_all', 81, null],
];
for (const [name, t, hide] of shots) {
  await p.evaluate((tt, h) => {
    const M = window.__mods;
    for (const k of Object.keys(M)) if (M[k].group) M[k].group.visible = true;
    if (h) { const g = Object.values(M).find((m) => m.group && m.group.name === h); if (g) g.group.visible = false; }
    window.setTime(tt);
    if (h) { const g = Object.values(M).find((m) => m.group && m.group.name === h); if (g) g.group.visible = false; window.__scene.updateMatrixWorld(true); }
  }, t, hide);
  // re-render after toggle-hide (setTime already rendered with group shown again via VIS logic in main window)
  await p.evaluate((h) => {
    if (h) { const M = window.__mods; const g = Object.values(M).find((m) => m.group && m.group.name === h); if (g) g.group.visible = false; }
    window.__renderNow();
  }, hide);
  await p.screenshot({ path: `/work/world3d/stills1/${name}.png` });
  console.log(name, 'done');
}
await b.close(); server.close();
