import puppeteer from 'puppeteer-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const ROOT = '/work/world3d';
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, new URL(req.url, 'http://x').pathname);
  if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': p.endsWith('.html') ? 'text/html' : 'text/javascript' });
  fs.createReadStream(p).pipe(res);
});
await new Promise((r) => server.listen(8946, '127.0.0.1', r));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--window-size=1280,640', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage();
await p.setViewport({ width: 1280, height: 640 });
p.on('pageerror', (e) => console.log('PAGEERROR', e.message));
await p.goto('http://127.0.0.1:8946/scene.html?free=1&t=38', { waitUntil: 'load' });
await p.evaluate(() => window.__ready);
const info = await p.evaluate(() => {
  const jm = window.__jumpTo(81);
  const btns = [...document.querySelectorAll('#shots button')].map((x) => x.textContent);
  return { shot: jm.shot, btns: btns.length, first: btns[0], last: btns[btns.length - 1] };
});
console.log('FREECAM', JSON.stringify(info));
await p.screenshot({ path: '/work/world3d/stillsF/free81.png' });
await b.close(); server.close();
