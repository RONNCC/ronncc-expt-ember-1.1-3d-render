// The real walking page (player.js) in node, with a graphics card that only takes notes: how many programs are compiled and by whom,
// what is sent to the card and when, and which frames of a walk take the processor long. No picture is drawn.
// Usage: node qa/walk-gl.mjs [--quality low] [--programs] [--walk 60 [--garbage | --cpu]]     --walk: seconds of a visitor going round the tour
import './walk-cost.mjs';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const note = { programs: 0, sources: [], texels: 0, bytes: 0, uploads: 0, draws: 0 }, ids = new Map(), noop = () => {};
const num = (k) => { if (!ids.has(k)) ids.set(k, 0x9000 + ids.size); return ids.get(k); };
const special = (gl, cv) => ({
  canvas: cv, NO_ERROR: 0, getError: () => 0, isContextLost: () => false, getContextAttributes: () => ({ alpha: true, antialias: false }),
  getExtension: (n) => (/KHR_parallel|disjoint/.test(n) ? null : new Proxy({}, { get: (o, k) => (typeof k !== 'string' ? undefined : /^[A-Z]/.test(k) ? num(k) : noop) })), getSupportedExtensions: () => [],
  getParameter: (p) => { const k = [...ids].find(([, v]) => v === p)?.[0] ?? ''; return /VERSION/.test(k) ? 'WebGL 2.0' : /BOX|VIEWPORT/.test(k) ? [0, 0, 960, 540] : /RENDERER|VENDOR/.test(k) ? 'note taker' : /SIZE/.test(k) ? 16384 : /MAX_SAMPLES/.test(k) ? 4 : /MAX_/.test(k) ? 1024 : null; },
  getShaderPrecisionFormat: () => ({ precision: 23, rangeMin: 127, rangeMax: 127 }), checkFramebufferStatus: () => num('FRAMEBUFFER_COMPLETE'),
  getProgramParameter: (p, k) => (k === num('ACTIVE_UNIFORMS') || k === num('ACTIVE_ATTRIBUTES') || k === num('ACTIVE_UNIFORM_BLOCKS') ? 0 : true), getShaderParameter: () => true, getProgramInfoLog: () => '', getShaderInfoLog: () => '', getShaderSource: () => '',
  createProgram: () => { note.programs++; return {}; }, shaderSource: (s, src) => { s.src = src; },
  texImage2D: (...a) => { note.uploads++; const s = a.at(-1); note.texels += a.length > 6 ? a[3] * a[4] : (s?.width ?? 0) * (s?.height ?? 0); }, texSubImage2D: (...a) => { note.uploads++; const s = a.at(-1); note.texels += a.length > 7 ? a[4] * a[5] : (s?.width ?? 0) * (s?.height ?? 0); },
  texImage3D: noop, bufferData: (t, d) => { note.uploads++; note.bytes += d?.byteLength ?? d ?? 0; }, bufferSubData: (t, o, d) => { note.bytes += d?.byteLength ?? 0; },
  drawElements: () => { note.draws++; }, drawArrays: () => { note.draws++; }, drawElementsInstanced: () => { note.draws++; }, drawArraysInstanced: () => { note.draws++; }, readPixels: noop,
});
const card = (cv) => { const own = {}, gl = new Proxy(own, { get: (o, k) => (k in o ? o[k] : typeof k !== 'string' ? undefined : (o[k] = /^[A-Z]/.test(k) ? num(k) : /^create/.test(k) ? () => ({}) : noop)), has: () => true }); Object.assign(own, special(gl, cv)); return gl; };
globalThis.WebGL2RenderingContext = class { static [Symbol.hasInstance](o) { return !!o?.drawElements; } };

// a page with the few things player.js asks for
const plain = document.createElement, el = () => ({ style: {}, dataset: {}, classList: { add: noop, remove: noop, toggle: noop }, setAttribute: noop, append: noop, appendChild: noop, addEventListener: noop, removeEventListener: noop, firstChild: { textContent: '' }, lastChild: { append: noop }, focus: noop, querySelector: () => null, querySelectorAll: () => [], getBoundingClientRect: () => ({ left: 0, top: 0, width: 960, height: 540 }) });
document.createElement = (n) => { if (n !== 'canvas') return el(); const cv = Object.assign(el(), plain('canvas')), two = cv.getContext; let gl = null; cv.getContext = (k) => (/webgl/.test(k) ? gl ??= card(cv) : two()); return cv; };
document.createElementNS = (_, n) => document.createElement(n); document.body = el(); document.head = el(); document.documentElement = el(); document.querySelector = () => null; document.querySelectorAll = () => []; document.getElementById = () => null; document.removeEventListener = noop; document.exitPointerLock = noop;
Object.assign(globalThis, { innerWidth: 960, innerHeight: 540, devicePixelRatio: 1, addEventListener: noop, removeEventListener: noop, matchMedia: () => ({ matches: false, addEventListener: noop }), requestAnimationFrame: (f) => setTimeout(() => f(performance.now()), 0), localStorage: { getItem: () => null, setItem: noop, removeItem: noop } });
globalThis.location.search = `?auto=0&res=960x540&quality=${arg('quality', 'high')}`;

const t0 = performance.now(); await import('../player.js');
const steps = window.__steps, R = window.__renderer;
console.log('steps: ' + steps.map(([n, t], i) => `${n.replace('Building the streets… ', 'part ')} ${((steps[i + 1]?.[1] ?? t) - t)}`).join(', '));
console.log(`${arg('quality', 'high')}: ready after ${((performance.now() - t0) / 1000).toFixed(1)} s, ${R.info.programs.length} programs (${note.programs} compiled), ${(note.texels / 1e6).toFixed(1)} million texels and ${(note.bytes / 1e6).toFixed(0)} MB of shapes sent; errors ${JSON.stringify(window.__errors)}`);
if (process.argv.includes('--programs')) {
  const by = new Map(); for (const p of R.info.programs) by.set(p.name, [...(by.get(p.name) ?? []), p]);
  for (const [n, l] of [...by].sort((a, b) => b[1].length - a[1].length)) {
    console.log(`${l.length} x ${n}`); if (l.length < 2) continue;
    const keys = l.map((p) => p.cacheKey.split(',')), at = keys[0].map((_, i) => i).filter((i) => new Set(keys.map((k) => k[i])).size > 1).slice(0, 14);
    for (const k of keys) console.log('     ' + at.map((i) => `${i}:${String(k[i]).replace(/\s+/g, ' ').slice(0, 40)}`).join(' '));
  }
}
const early = new Set(R.info.programs.map((p) => p.cacheKey)), secs = +arg('walk', 0);
if (secs) {
  const fs = await import('node:fs'), spots = JSON.parse(fs.readFileSync(new URL('./spots/tour.json', import.meta.url), 'utf8')).spots, W = window.__walk;
  const { PerformanceObserver } = await import('node:perf_hooks'); const gc = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) gc.push([e.startTime, e.duration]); }).observe({ entryTypes: ['gc'] });
  const lap = {}, wrap = (o, k, name) => { const f = o[k]; o[k] = function (...a) { const t = performance.now(); try { return f.apply(this, a); } finally { lap[name] = (lap[name] ?? 0) + performance.now() - t; } }; };
  wrap(window.__reader, 'at', 'sim'); wrap(window, '__render', 'draw'); wrap(R, 'render', 'draw');
  const rows = [], n = secs * 60, per = Math.ceil(n / (spots.length)); let t = 12; for (let u = 0; u < t; u += 0.5) window.__reader.at(u);
  const garbage = process.argv.includes('--garbage'), ins = garbage || process.argv.includes('--cpu') ? new (await import('node:inspector/promises')).Session() : null; // --garbage: who makes it; --cpu: where the time goes
  if (ins) { ins.connect(); if (garbage) await ins.post('HeapProfiler.startSampling', { samplingInterval: 16384, includeObjectsCollectedByMinorGC: true, includeObjectsCollectedByMajorGC: true }); else { await ins.post('Profiler.enable'); await ins.post('Profiler.start'); } }
  for (let f = 0; f < n; f++) {
    const s = spots[Math.floor(f / per) % spots.length], u = (f % per) / 60; // jump to the next place, then stroll and look about
    const yaw = u * 0.7, dx = s.look[0] - s.pos[0], dz = s.look[2] - s.pos[1], c = Math.cos(yaw), q = Math.sin(yaw); for (const k in lap) lap[k] = 0;
    const a = performance.now(), before = { ...note }; W.place(s.pos[0] + Math.sin(u) * 0.8, s.pos[1] + Math.cos(u) * 0.8, [s.pos[0] + dx * c - dz * q, s.look[1], s.pos[1] + dx * q + dz * c]); window.__setTime(t += 1 / 60);
    rows.push({ f, at: s.name, u, ms: performance.now() - a, t0: a, sim: lap.sim, draw: lap.draw, bytes: note.bytes - before.bytes, texels: note.texels - before.texels, up: note.uploads - before.uploads, programs: note.programs - before.programs });
    if (f % 20 === 0) await new Promise((r) => setTimeout(r));
  }
  if (ins) {
    const by = new Map(), add = (c, v) => { const k = `${c.functionName || '(nameless)'} ${c.url.split('/').slice(-2).join('/')}:${c.lineNumber + 1}`; by.set(k, (by.get(k) ?? 0) + v); };
    if (garbage) { const go = (x) => { add(x.callFrame, x.selfSize); x.children.forEach(go); }; go((await ins.post('HeapProfiler.stopSampling')).profile.head); }
    else { const { profile: p } = await ins.post('Profiler.stop'), at = new Map(p.nodes.map((x) => [x.id, x])); p.samples.forEach((id, i) => add(at.get(id).callFrame, p.timeDeltas[i] / 1000)); }
    for (const [k, v] of [...by].sort((a, b) => b[1] - a[1]).slice(0, 30)) console.log(garbage ? `  ${(v / 1024 / n).toFixed(1)} kB a frame  ${k}` : `  ${(v / n).toFixed(3)} ms a frame  ${k}`);
  }
  await new Promise((r) => setTimeout(r, 50));
  const ms = rows.map((r) => r.ms).sort((a, b) => a - b), pct = (p) => ms[Math.floor(p * (ms.length - 1))].toFixed(1);
  console.log(`${n} frames: middle ${pct(0.5)} ms, 95% ${pct(0.95)}, 99% ${pct(0.99)}, worst ${pct(1)}; above 12 ms: ${rows.filter((r) => r.ms > 12).length}; garbage ${gc.length} times, longest ${Math.max(0, ...gc.map((g) => g[1])).toFixed(1)} ms`);
  for (const r of rows.filter((r) => r.ms > 12).sort((a, b) => b.ms - a.ms).slice(0, 24)) console.log(`  ${r.at} +${r.u.toFixed(2)} s: ${r.ms.toFixed(1)} ms (sim ${r.sim?.toFixed(1)}, draw ${r.draw?.toFixed(1)}, garbage ${gc.filter((g) => g[0] >= r.t0 && g[0] < r.t0 + r.ms).reduce((a, g) => a + g[1], 0).toFixed(1)}; ${r.up} uploads, ${(r.bytes / 1e6).toFixed(2)} MB, ${(r.texels / 1e6).toFixed(2)} Mtexels, ${r.programs} programs)`);
}
{ const late = R.info.programs.filter((p) => !early.has(p.cacheKey)); if (late.length) console.log(`compiled only after the start: ${late.length}: ` + late.map((p) => p.name || p.cacheKey.split(',')[0] + ' ' + p.type).join(', ')); }
process.exit(0);
