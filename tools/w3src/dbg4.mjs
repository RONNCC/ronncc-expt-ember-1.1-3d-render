import puppeteer from 'puppeteer-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { fileURLToPath } from 'node:url';
// Env: WORLD_ROOT (default ../../src/world3d), WORLD_OUT (default ROOT), WORLD_CHROME, WORLD_PORT
const ROOT = path.resolve(process.env.WORLD_ROOT || fileURLToPath(new URL('../../src/world3d', import.meta.url)));
const OUT = path.resolve(process.env.WORLD_OUT || ROOT);
const CHROME = process.env.WORLD_CHROME || ['/usr/bin/google-chrome', '/usr/bin/chromium-browser', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((c) => fs.existsSync(c));
const PORT = Number(process.env.WORLD_PORT || 8944);
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, new URL(req.url, 'http://x').pathname);
  if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': p.endsWith('.html') ? 'text/html' : 'text/javascript' });
  fs.createReadStream(p).pipe(res);
});
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--window-size=1280,640', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage();
await p.setViewport({ width: 1280, height: 640 });
p.on('pageerror', (e) => console.log('PAGEERROR', e.message));
await p.goto(`http://127.0.0.1:${PORT}/scene.html?t=42.5`, { waitUntil: 'load' });
await p.evaluate(() => window.__ready);
const info = await p.evaluate(() => {
  window.setTime(42.5);
  const M = window.__mods; const cam = window.__camera;
  const wp = (o) => { const v = new o.position.constructor(); o.getWorldPosition(v); return v; };
  const proj = (o) => { const v = wp(o); const n = v.clone().project(cam); return { w: [v.x, v.y, v.z], ndc: [n.x, n.y, n.z] }; };
  let chain = []; let o = M.props.refs.watchR; while (o) { chain.push([o.name || o.type, o.visible]); o = o.parent; }
  const veils = window.__scene.children.filter((c) => c.isMesh && c.geometry && c.geometry.type === 'CircleGeometry');
  return {
    cam: window.__camInfo(42.5),
    watchL: proj(M.props.refs.watchL), watchR: proj(M.props.refs.watchR),
    chain, watchesVisible: M.props.refs.watches.visible, propsGroupVisible: M.props.group.visible,
    veils: veils.map((v) => ({ vis: v.visible, op: v.material.opacity, pos: [v.position.x, v.position.y, v.position.z] })),
    fb: M.props.refs.focusBlend.value,
  };
});
console.log(JSON.stringify(info, null, 1));
await b.close(); server.close();
