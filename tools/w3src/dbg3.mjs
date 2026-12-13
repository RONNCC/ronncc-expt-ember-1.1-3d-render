import puppeteer from 'puppeteer-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const ROOT = '/work/world3d';
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, new URL(req.url, 'http://x').pathname);
  if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': p.endsWith('.html') ? 'text/html' : 'text/javascript' });
  fs.createReadStream(p).pipe(res);
});
await new Promise((r) => server.listen(8943, '127.0.0.1', r));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--window-size=1280,640', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage();
await p.setViewport({ width: 1280, height: 640 });
p.on('pageerror', (e) => console.log('PAGEERROR', e.message));
await p.goto('http://127.0.0.1:8943/scene.html?t=42.5', { waitUntil: 'load' });
await p.evaluate(() => window.__ready);
const info = await p.evaluate(() => {
  const M = window.__mods; const wp = (o) => { const v = new (o.position.constructor)(); o.getWorldPosition(v); return [v.x, v.y, v.z]; };
  const out = {};
  out.watchL = wp(M.props.refs.watchL); out.watchR = wp(M.props.refs.watchR);
  out.watches = wp(M.props.refs.watches);
  out.sceneChildren = window.__scene.children.map((c) => c.name || c.type);
  return out;
});
console.log(JSON.stringify(info, null, 1));
await p.evaluate(() => window.setTime(42.5));
await p.screenshot({ path: '/work/world3d/stills3/dbg42_base.png' });
await p.evaluate(() => { window.__mods.props.group.visible = false; window.__renderNow(); });
await p.screenshot({ path: '/work/world3d/stills3/dbg42_noprops.png' });
await p.evaluate(() => { window.__mods.props.group.visible = true; window.__scene.traverse((o) => { if (o.isMesh && o.geometry && o.geometry.type === 'CircleGeometry') o.visible = false; }); window.__renderNow(); });
await p.screenshot({ path: '/work/world3d/stills3/dbg42_nocircles.png' });
await b.close(); server.close();
console.log('done');
