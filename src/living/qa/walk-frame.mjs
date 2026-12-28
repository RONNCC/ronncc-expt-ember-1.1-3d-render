// What a drawn frame costs at each picture quality, in Chrome with software drawing: milliseconds here say nothing about a real card, but
// their ranking does. One table: ms a frame at 960x540 for each preset at each spot, start-up and programs. Then the edges with 4, 2 and 1
// samples a point side by side (edges.jpg). What does not fit into --most seconds is left out and said so.
// --parts: what each part costs at --at; --step: the lamps while going through the presets.
// Usage: node qa/walk-frame.mjs [--out out/look] [--only low,high] [--most 190] [--parts high --at kerb,promenade] [--step]     With --step it fails if stepping through the presets keeps compiling.
import fs from 'node:fs';
import path from 'node:path';
import { openWalk } from './walk-browser.mjs';

const ORDER = ['high', 'medium', 'low'];
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const out = arg('out', 'out/look'), only = arg('only', 'high,low,medium').split(','), began = Date.now(), late = () => (Date.now() - began) / 1000 > +arg('most', 190), parts = arg('parts', '').split(','); fs.mkdirSync(out, { recursive: true });
const SPOTS = [
  { name: 'kerb', pos: [20.5, 24.2], look: [8, 1.4, 40] }, { name: 'tram-street', pos: [6, 57], look: [22, 2, 52] },
  { name: 'promenade', pos: [30, -30], look: [44, 1, -44] }, { name: 'market', pos: [20, 72], look: [8, 1.4, 77] },
];
const problems = [], table = {}, start = {};
for (const quality of only) {
  if (late()) { console.log(`no time left for ${quality}`); continue; }
  const { page, close, errors } = await openWalk({ res: '960x540', query: `quality=${quality}` });
  start[quality] = await page.evaluate(() => ({ warm: window.__quality.warm, programs: window.__quality.programs, ready: window.__steps.at(-1)[1] }));
  await page.evaluate(() => {
    for (let u = 0; u < 12; u += 0.5) window.__reader.at(u);
    const gl = window.__renderer.getContext(), px = new Uint8Array(4);
    window.__draw = () => { const t = performance.now(); window.__render(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return performance.now() - t; };
    window.__ms = (n = 2) => { window.__draw(); let best = 1e9; for (let i = 0; i < n; i++) best = Math.min(best, window.__draw()); return best; };
  });
  table[quality] = [];
  for (const [i, s] of SPOTS.entries()) {
    if (late()) continue;
    const r = await page.evaluate((s) => { window.__walk.place(...s.pos, s.look); window.__setTime(12); const ms = window.__ms(1), n = window.__renderer.info.render; const at = { ms, calls: n.calls, tris: n.triangles }; window.__draw(); at.url = document.querySelector('canvas').toDataURL('image/jpeg', 0.88); return at; }, s);
    fs.writeFileSync(path.join(out, `${i + 1}-${s.name}-${quality}.jpg`), Buffer.from(r.url.split(',')[1], 'base64'));
    table[quality][i] = r;
  }
  start[quality].later = await page.evaluate(() => window.__renderer.info.programs.length) - start[quality].programs;
  if (quality === 'high' && !late()) { // smooth edges: is the cheaper way as good?
    const r = await page.evaluate((s) => {
      window.__walk.place(...s.pos, s.look); window.__setTime(12); const L = window.__quality.LIVE, was = L.samples, cv = document.querySelector('canvas'), out = document.createElement('canvas'), c = out.getContext('2d'), ms = []; out.width = 1440; out.height = 1080; c.imageSmoothingEnabled = false;
      [4, 2, 0].forEach((n, i) => { L.samples = n; ms.push([n, window.__ms(1)]); window.__draw(); for (const [j, x, y] of [[0, 250, 120], [1, 560, 170]]) c.drawImage(cv, x, y, 160, 180, i * 480, j * 540, 480, 540); }); L.samples = was;
      return { ms, url: out.toDataURL('image/jpeg', 0.9) };
    }, SPOTS[0]);
    fs.writeFileSync(path.join(out, 'edges.jpg'), Buffer.from(r.url.split(',')[1], 'base64')); start.edges = r.ms;
  }
  if (parts.includes(quality)) for (const s of SPOTS.filter((s) => arg('at', 'kerb').split(',').includes(s.name))) {
    const r = await page.evaluate((s) => {
      window.__walk.place(...s.pos, s.look); window.__setTime(12);
      const scene = window.__scene, lens = window.__lens, U = window.__quality.LIVE_U, lamp = scene.getObjectByName('walk.lamp0'), rows = {}, all = window.__ms(1);
      const hide = (test) => { const l = []; scene.traverse((o) => { if (test(o)) l.push([o, o.layers.mask]); }); for (const [o] of l) o.layers.mask = 0; return () => { for (const [o, m] of l) o.layers.mask = m; }; };
      const uni = (k, v) => () => { const was = U[k].value; U[k].value = v; return () => { U[k].value = was; }; }, under = (name) => { const s = new Set(); scene.getObjectByName(name)?.traverse((o) => s.add(o)); return (o) => s.has(o); };
      const tries = {
        'lens and 4 samples': () => { const on = lens?.on; if (lens) lens.on = false; return () => { if (lens) lens.on = on; }; },
        'edges (4 samples)': () => { if (!lens?.on) return () => {}; const n = lens.target.samples; lens.target.dispose(); lens.target.samples = 0; return () => { lens.target.dispose(); lens.target.samples = n; }; },
        'mirrored discs': uni('discs', 0), 'film between puddles': uni('film', 0), ripples: uni('ripples', 0), 'cloth and faces': uni('cloth', 0.01),
        'harbour water': () => hide((o) => o.name === 'harbour.water'), 'rain and splashes': () => hide(under('weather')),
        'shadow map': () => { if (!lamp?.castShadow) return () => {}; lamp.shadow.autoUpdate = false; const u = window.__lights.update; window.__lights.update = () => {}; return () => { window.__lights.update = u; lamp.shadow.autoUpdate = true; }; },
        people: () => hide((o) => o.isSkinnedMesh || /^local_/.test(o.name)), 'see-through things': () => hide((o) => o.material && [].concat(o.material).some((m) => m.transparent)),
        'ground (all of it)': () => hide((o) => /^district\.|harbourfront\.(flags|setts)/.test(o.name)),
      };
      for (const [k, on] of Object.entries(tries)) { const off = on(); rows[k] = all - window.__ms(1); off(); }
      return { all, rows };
    }, s);
    console.log(`parts of ${quality} ${s.name}, all ${r.all.toFixed(0)} ms a frame; of which: ` + Object.entries(r.rows).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v.toFixed(0)}`).join(', '));
  }
  if (quality === only[0] && process.argv.includes('--step')) { // stepping: twice round the presets; the second time nothing may be compiled any more
    const r = await page.evaluate(() => {
      const L = window.__lights, n = () => window.__renderer.info.programs.length, seen = [n()], out = { most: 0, frames: 0, swap: 0 };
      for (const q of ['medium', 'low', 'high', 'medium', 'low', 'high']) {
        window.__page.pick(q); let done = !L.waiting;
        while (!done) { const t = performance.now(); done = L.step(window.__camera); const ms = performance.now() - t; out.most = Math.max(out.most, ms); if (++out.frames > 1e5) break; }
        window.__draw(); seen.push(n());
      }
      out.seen = seen; return out;
    });
    console.log(`programs while stepping high-medium-low twice: ${r.seen.join(' ')}; longest single step ${r.most.toFixed(0)} ms`);
    if (r.seen.at(-1) !== r.seen[3]) problems.push('programs are compiled again on the second round');
  }
  await close(); problems.push(...errors);
}
const names = ORDER.filter((q) => table[q]), cell = (t, n = 22) => String(t).padEnd(n);
console.log(`ms a frame, same picture size (calls/thousand triangles)\n${cell('')}${names.map((q) => cell(q)).join('')}`);
for (const [i, s] of SPOTS.entries()) console.log(cell(s.name) + names.map((q) => { const r = table[q][i]; return cell(r ? `${r.ms.toFixed(0)} (${r.calls}/${(r.tris / 1000).toFixed(0)}k)` : '-'); }).join(''));
const share = (q) => { const l = (table[q] ?? []).map((r, i) => (r && table.high?.[i] ? r.ms / table.high[i].ms : null)).filter((v) => v); return l.length ? (l.reduce((a, b) => a + b, 0) / l.length).toFixed(2) : '-'; };
console.log(cell('share of high') + names.map((q) => cell(share(q))).join(''));
for (const [k, f] of [['ready after s', (s) => (s.ready / 1000).toFixed(1)], ['of it warm-up s', (s) => (s.warm / 1000).toFixed(1)], ['programs + later ones', (s) => `${s.programs} + ${s.later}`]]) console.log(cell(k) + names.map((q) => cell(f(start[q]))).join(''));
if (start.edges) console.log('edges at the kerb, high: ' + start.edges.map(([n, ms]) => `${n || 1} sample${n ? 's' : ''}${n < 4 ? ' and smoothing' : ''} ${ms.toFixed(0)} ms`).join(', '));
console.log(`frame job took ${((Date.now() - began) / 1000).toFixed(0)} s`);
if (problems.length) { console.log('PROBLEMS\n' + problems.join('\n')); process.exitCode = 1; }
