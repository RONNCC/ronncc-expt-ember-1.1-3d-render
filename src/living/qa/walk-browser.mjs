// Opens walk.html in the installed Chrome (GitHub's runners have one), frames driven by the caller (?auto=0).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm', '.woff2': 'font/woff2' };
const CHROMES = ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'];

export async function openWalk({ res = '1280x720', query = '', auto = false, file = null } = {}) {
  const server = http.createServer((req, r) => {
    const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' });
    fs.createReadStream(p).pipe(r);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const [width, height] = res.split('x').map(Number);
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || CHROMES.find((p) => fs.existsSync(p)), headless: 'new', protocolTimeout: 600000,
    args: ['--no-sandbox', `--window-size=${width},${height}`, '--force-device-scale-factor=1', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage(), errors = [];
  await page.setViewport({ width, height });
  page.on('pageerror', (e) => errors.push(e.stack || e.message));
  page.on('console', (m) => { const t = m.text(); if (m.type() === 'error' || (m.type() === 'warn' && !/GPU stall|swiftshader/i.test(t))) { console.log('PAGE', m.type(), t.slice(0, 1500)); if (/Shader Error|skip|view /.test(t)) errors.push(t.slice(0, 1500)); } });
  const t0 = Date.now(), q = new URLSearchParams({ res, ...(auto ? {} : { auto: '0' }) });
  const url = file ? `file://${path.resolve(file)}` : `http://127.0.0.1:${server.address().port}/walk.html`; // file: the one-file build of tools/walk/bundle.mjs
  await page.goto(`${url}?${q}${query ? '&' + query : ''}`, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction('window.__ready', { timeout: 240000 }).catch((e) => { console.log(errors.join('\n')); throw e; });
  console.log(`page ready in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  return { page, errors, close: async () => { await browser.close(); server.close(); } };
}
