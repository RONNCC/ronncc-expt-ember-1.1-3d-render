// Pictures from a walker's eye in the real page. Usage: node qa/walk-look.mjs --spots qa/spots/tour.json --out out/look [--res 1280x720] [--file walk.html]
// "strip": 12 (or { "n": 12, "step": 0.12 }) in a spot: that many small pictures one after the other on one sheet, to see things move. "turn": degrees the visitor turns from one to the next. "walk": metres a second straight on.
// Each spot: { name, pos: [x, z], look: [x, y, z], eye: height above the ground (default: a walker's 1.65 m) } plus the file's t (world seconds) and optional "query" for the URL; a spot may have its own later t.
import fs from 'node:fs';
import path from 'node:path';
import { openWalk } from './walk-browser.mjs';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const file = JSON.parse(fs.readFileSync(arg('spots', 'qa/spots/tour.json'), 'utf8')), out = arg('out', 'out/look');
fs.mkdirSync(out, { recursive: true });
const { page, close, errors } = await openWalk({ res: arg('res', '1280x720'), query: file.query, file: arg('file', null) });
console.log('start-up: ' + await page.evaluate(() => (window.__steps ?? []).map(([n, t, w], i, l) => `${n.replace(/^Building the streets… /, 'part ')} ${((l[i + 1]?.[1] ?? t) - t) / 1000}${w > 300 ? ` (${w / 1000} of it waiting to paint)` : ''}`).join(', ') + ` s; ready after ${(window.__steps?.at(-1)?.[1] ?? 0) / 1000} s`));
await page.evaluate((t) => { for (let u = 0; u < t; u += 0.5) window.__reader.at(u); }, file.t ?? 10);
for (const [i, s] of file.spots.entries()) {
  const t0 = Date.now();
  if (s.strip) { // one sheet, four across, 480x270 each, the seconds in the corner
    const url = await page.evaluate(async (s, t) => {
      const n = s.strip.n ?? s.strip, step = s.strip.step ?? 0.12, W = 480, H = 270, across = 4;
      const sheet = Object.assign(document.createElement('canvas'), { width: W * across, height: H * Math.ceil(n / across) }), c = sheet.getContext('2d'), cv = document.querySelector('canvas');
      window.__walk.place(...s.pos, s.look); for (let u = window.__reader.t; u < t - 0.6; u += 0.5) window.__reader.at(u);
      for (let u = t - 0.6; u < t; u += 0.1) window.__setTime(u); // what swings is swinging
      for (let k = 0; k < n; k++) { if (s.strip.walk) { const dx = s.look[0] - s.pos[0], dz = s.look[2] - s.pos[1], m = k * step * s.strip.walk / Math.hypot(dx, dz); window.__walk.place(s.pos[0] + dx * m, s.pos[1] + dz * m, [s.look[0] + dx * m, s.look[1], s.look[2] + dz * m]); } if (s.strip.turn) { const a = k * s.strip.turn * Math.PI / 180, dx = s.look[0] - s.pos[0], dz = s.look[2] - s.pos[1]; window.__walk.place(...s.pos, [s.pos[0] + dx * Math.cos(a) - dz * Math.sin(a), s.look[1], s.pos[1] + dx * Math.sin(a) + dz * Math.cos(a)]); } window.__setTime(t + k * step); const x = (k % across) * W, y = Math.floor(k / across) * H; c.drawImage(cv, x, y, W, H); c.font = '14px sans-serif'; c.fillStyle = '#fff'; c.fillText((k * step).toFixed(2), x + 6, y + 18); }
      return sheet.toDataURL('image/jpeg', 0.9);
    }, s, s.t ?? file.t ?? 10);
    const name = `${String(i + 1).padStart(2, '0')}-${s.name.replace(/[^\w]+/g, '-')}.jpg`; fs.writeFileSync(path.join(out, name), Buffer.from(url.split(',')[1], 'base64'));
    console.log(name, 'strip', ((Date.now() - t0) / 1000).toFixed(1) + 's'); continue;
  }
  const r = await page.evaluate(async (s, t) => {
    window.__walk.place(...s.pos, s.look);
    if (s.js) (0, eval)(s.js); // to find out where something in the picture comes from: a line of script run before it
    if (s.eye) { const c = window.__camera, [x, y, z] = s.look; c.position.set(s.pos[0], s.eye, s.pos[1]); c.rotation.set(Math.atan2(y - s.eye, Math.hypot(x - s.pos[0], z - s.pos[1])), Math.atan2(s.pos[0] - x, s.pos[1] - z), 0, 'YXZ'); c.updateMatrixWorld(); } // from the air
    if (s.t) for (let u = Math.max(t, s.t - 0.6); u < s.t; u += 0.1) window.__setTime(u); t = s.t ?? t; // a spot's own time (later than those before it): the last moments in steps, so that what swings is swinging
    window.__setTime(t); window.__setTime(t);
    const cv = document.querySelector('canvas'), url = cv.toDataURL('image/jpeg', 0.9), n = { ...window.__renderer.info.render }; // the last thing drawn, so the lens (walk-lens.js) is in it
    const sm = Object.assign(document.createElement('canvas'), { width: 640, height: 360 }), c2 = sm.getContext('2d'); c2.drawImage(cv, 0, 0, 640, 360);
    const px = c2.getImageData(0, 0, 640, 360).data, l = []; let clip = 0; for (let i = 0; i < px.length; i += 4) { l.push(0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]); if (Math.max(px[i], px[i + 1], px[i + 2]) > 251) clip++; }
    l.sort((p, q) => p - q); const light = `light ${[0.5, 0.9, 0.99].map((u) => l[Math.floor(u * l.length)].toFixed(0)).join('/')} clipped ${(100 * clip / l.length).toFixed(2)}%${window.__lens?.on ? ' lens' : ''}`; // median, 90th, 99th percentile
    if (s.plain) { window.__lens && (window.__lens.on = false); window.__setTime(t); const plain = cv.toDataURL('image/jpeg', 0.9); window.__lens && (window.__lens.on = true); window.__setTime(t); s.other = plain; }
    let by = null;
    if (n.calls > 600) try { // what costs so much: the six groups with most draw calls in view
      const [THREE, { count, shadowCam }] = await Promise.all([import('three'), import('./qa/draw-count.js')]), S = window.__scene, sc = shadowCam(THREE, S), v = count(THREE, S, window.__camera), sh = sc ? count(THREE, S, sc, { shadow: true }) : { n: 0 };
      by = [...v.by].sort((a, b) => b[1].n - a[1].n).slice(0, 6).map(([k, e]) => `${k} ${e.n}`).join(', ') + `; shadow map ${sh.n}`;
    } catch (e) { by = String(e.message); }
    return { url, light, plain: s.other, by, calls: n.calls, tris: n.triangles, feet: window.__walk.feet };
  }, s, s.t ?? file.t ?? 10); // a spot may have its own time, to see things move
  const name = `${String(i + 1).padStart(2, '0')}-${s.name.replace(/[^\w]+/g, '-')}.jpg`;
  fs.writeFileSync(path.join(out, name), Buffer.from(r.url.split(',')[1], 'base64'));
  console.log(name, 'draws', r.calls, 'tris', r.tris, 'feet', r.feet.map((v) => v.toFixed(2)).join(' '), ((Date.now() - t0) / 1000).toFixed(1) + 's');
  console.log('   ' + r.light);
  if (r.plain) fs.writeFileSync(path.join(out, name.replace('.jpg', '-plain.jpg')), Buffer.from(r.plain.split(',')[1], 'base64')); // "plain": true in the spot: once more without the lens
  if (r.by) console.log('   most draws: ' + r.by);
}
await close();
if (errors.length) { console.log('PAGE ERRORS\n' + errors.join('\n')); process.exitCode = 1; }
