// Pictures from a walker's eye in the real page. Usage: node qa/walk-look.mjs --spots qa/spots/tour.json --out out/look [--res 1280x720] [--file walk.html]
// Each spot: { name, pos: [x, z], look: [x, y, z] } plus the file's t (world seconds) and optional "query" for the URL.
import fs from 'node:fs';
import path from 'node:path';
import { openWalk } from './walk-browser.mjs';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const file = JSON.parse(fs.readFileSync(arg('spots', 'qa/spots/tour.json'), 'utf8')), out = arg('out', 'out/look');
fs.mkdirSync(out, { recursive: true });
const { page, close, errors } = await openWalk({ res: arg('res', '1280x720'), query: file.query, file: arg('file', null) });
await page.evaluate((t) => { for (let u = 0; u < t; u += 0.5) window.__reader.at(u); }, file.t ?? 10);
for (const [i, s] of file.spots.entries()) {
  const t0 = Date.now();
  const r = await page.evaluate(async (s, t) => {
    window.__walk.place(...s.pos, s.look);
    window.__setTime(t); window.__setTime(t);
    const url = document.querySelector('canvas').toDataURL('image/jpeg', 0.9), n = window.__renderer.info.render;
    return { url, calls: n.calls, tris: n.triangles, feet: window.__walk.feet };
  }, s, file.t ?? 10);
  const name = `${String(i + 1).padStart(2, '0')}-${s.name.replace(/[^\w]+/g, '-')}.jpg`;
  fs.writeFileSync(path.join(out, name), Buffer.from(r.url.split(',')[1], 'base64'));
  console.log(name, 'draws', r.calls, 'tris', r.tris, 'feet', r.feet.map((v) => v.toFixed(2)).join(' '), ((Date.now() - t0) / 1000).toFixed(1) + 's');
}
await close();
if (errors.length) { console.log('PAGE ERRORS\n' + errors.join('\n')); process.exitCode = 1; }
