// How much the walking page draws: one table, one choice, made before anything is built. The film and the tapes always get FULL.
//   import { Q, LIVE } from './quality.js'
//   Q     what was chosen when the page opened: texture sizes, number of people, drops of rain. It does not change afterwards.
//   LIVE  what may change while walking, by the governor or the G key. Read it each frame, or put LIVE_U.x into a shader's uniforms.
// ?quality=low|medium|high, else what the visitor chose last time, else a guess at the graphics card (guess()).
import { WALKING } from './district/walking.js';

export const ORDER = ['low', 'medium', 'high'];
// size: screen points drawn per CSS point at most, and at least; px: millions of points a frame it is meant for (very large windows get fewer per CSS point); lights: lighting.js QUALITY
// tex: share of the full size of textures made in code; aniso: how sharp they stay when seen at a slant; people: the live crowd;
// rain: share of the falling drops; splash: share of the distance at which splashes are drawn
// discs: lamps and signs mirrored in the wet ground; film: the thin film between puddles mirrors too; ripples: it moves;
// cloth: metres within which clothes and faces have folds and pores;
// rings: 1 rain rings on the harbour, 0 none; glints: lamps of this side mirrored in it; samples: points measured per picture point for smooth edges (0: the lens smooths them afterwards)
// figures: people with a job drawn as full figures; near: share of the distance at which the full models are used;
// lod: how much sooner fine facets are left out; brolly: metres beyond which umbrellas have fewer facets
export const PRESETS = {
  high: { size: [1.5, 1.25, 1], px: 3.2, lens: true, lights: 'medium', tex: 1, aniso: 16, people: 92, rain: 1, splash: 1, live: { discs: 16, film: 1, ripples: 1, cloth: 9, rings: 1, glints: 19, samples: 4, brolly: 16, figures: 16, near: 1, lod: 1 } },
  medium: { size: [1.25, 1], px: 1.5, lens: true, lights: 'fewer', tex: 0.5, aniso: 4, people: 70, rain: 0.6, splash: 0.8, live: { discs: 7, film: 1, ripples: 1, cloth: 6, rings: 1, glints: 19, samples: 0, brolly: 9, figures: 9, near: 0.6, lod: 1.4 } },
  low: { size: [1, 0.8], px: 0.8, lens: false, lights: 'low', tex: 0.25, aniso: 2, people: 45, rain: 0.3, splash: 0.5, live: { discs: 4, film: 0, ripples: 0, cloth: 3, rings: 0, glints: 8, samples: 0, brolly: 5, figures: 4, near: 0.35, lod: 2.2 } },
};
export const below = (name) => ORDER[Math.max(0, ORDER.indexOf(name) - 1)];

// ---------------------------------------------------------------- the guess
// Names that say it all. An unknown name is judged by the speed test alone.
const SLOW = /swiftshader|llvmpipe|softpipe|basic render|software|mali|adreno|powervr|videocore|\bgma\b|\b(u?hd) graphics( \d+)?|intel.*(hd|uhd)/i;
const MIDDLE = /iris|\barc\b|radeon(\(tm\))? (graphics|vega|[67]\d\dm)|\bvega\b|apple (m\d|gpu)|\bmx\d{3}|gt ?[67]\d\dm?\b/i;
const FAST = /\brtx\b|\bgtx (9[6-9]|1[0-9])|radeon(\(tm\))? (rx|pro)|apple m\d+ (pro|max|ultra)|\bquadro\b/i;
// Basis of the limits 500 and 2600 (billions of sums a second as probe() measures them). Peak figures of the makers: UHD 620 about 400,
// Iris Xe 2000, Apple M1 2600, GTX 1650 3000, laptop RTX 3060 10000. A page reaches perhaps half of that, so 500 stands between the oldest
// built-in cards and the newer ones, 2600 between built-in and separate ones. Nobody has yet checked them on such machines: the walk's own
// governor (lighting.js) corrects a wrong guess within the first seconds.
// Firefox gives only a class of cards ("Intel(R) HD Graphics 400, or similar" for all Intel ones since 2015): then speed alone decides.
// what: { name, gflops, cores, memory, maxTexture, dpr, touch } -> 'low' | 'medium' | 'high'. gflops: probe(); null when not measured.
export function guess({ name = '', gflops = null, cores = 8, memory = 8, maxTexture = 16384, touch = false } = {}) {
  if (/or similar/i.test(name) && gflops != null) name = '';
  let at = FAST.test(name) ? 2 : MIDDLE.test(name) ? 1 : SLOW.test(name) ? 0 : -1;
  const speed = gflops == null ? 1 : gflops < 500 ? 0 : gflops < 2600 ? 1 : 2;
  if (at < 0) at = speed; else if (gflops != null && speed < at) at = Math.max(speed, at - 1); // a card asleep looks slow for its first moments: one step at most
  if (cores <= 4 || memory <= 4 || touch) at = Math.min(at, 1); // the crowd and the rain are worked out by the processor
  if (cores <= 2 || memory <= 2 || maxTexture < 8192) at = 0;
  return ORDER[at];
}

// The card's name, and how fast it fills: a small picture with a known amount of sums per point, drawn until two runs of 4 ms
// or more agree within a fifth: a shorter run says more about the clock than about the card, and a card that was asleep gets faster from run to run.
export function probe({ budget = 200 } = {}) {
  const out = { cores: navigator.hardwareConcurrency || 8, memory: navigator.deviceMemory ?? 8, dpr: globalThis.devicePixelRatio || 1, touch: !!globalThis.matchMedia?.('(pointer: coarse)').matches && !globalThis.matchMedia?.('(any-pointer: fine)').matches };
  const cv = document.createElement('canvas'); cv.width = cv.height = 512;
  const gl = cv.getContext('webgl2', { antialias: false, depth: false, powerPreference: 'high-performance' }); if (!gl) return out;
  try {
    const info = gl.getExtension('WEBGL_debug_renderer_info'); out.name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); out.maxTexture = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    if (/swiftshader|llvmpipe|softpipe|basic render/i.test(out.name)) return out; // no need to ask
    const LOOPS = 256, sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, `#version 300 es\nprecision highp float;\n${src}`); gl.compileShader(s); return s; }, p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, 'void main() { gl_Position = vec4(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0, 0.0, 1.0); }'));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, `uniform vec4 k; out vec4 o; void main() { vec4 a = gl_FragCoord.xyxy * 0.001 + k, b = a.wzyx; for (int i = 0; i < ${LOOPS}; i++) { a = a * b + k; b = b * a - k; a = a * 0.37 + b; } o = a; }`)); // 24 sums a turn
    gl.linkProgram(p); gl.useProgram(p); gl.uniform4f(gl.getUniformLocation(p, 'k'), 0.11, 0.23, 0.31, 0.43);
    const px = new Uint8Array(4), draw = (side, n) => { const t = performance.now(); gl.viewport(0, 0, side, side); for (let i = 0; i < n; i++) gl.drawArrays(gl.TRIANGLES, 0, 3); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return performance.now() - t; };
    const t0 = performance.now(); draw(8, 1); // compiles
    let side = 128, n = 1, ms = draw(side, n), best = 0, steady = false;
    const rate = () => side * side * n * LOOPS * 24 / Math.max(ms, 0.05) / 1e6;
    while (!steady && performance.now() - t0 < budget - 2.2 * ms) {
      const long = ms >= 4; if (long) { const r = rate(); steady = best > 0 && Math.abs(r - best) < 0.2 * best; best = Math.max(best, r); if (ms > 40 || steady) break; }
      if (ms < 12) { if (side < 512) side *= 2; else n *= 2; } ms = draw(side, n);
    }
    if (ms >= 4 || !best) best = Math.max(best, rate()); out.steady = steady; out.gflops = Math.round(best); out.ms = Math.round(performance.now() - t0);
  } catch (e) { console.warn('no speed test:', e.message); } finally { gl.getExtension('WEBGL_lose_context')?.loseContext(); }
  return out;
}

// ---------------------------------------------------------------- the choice
const KEY = 'harbour.quality', params = new URLSearchParams(globalThis.location?.search ?? '');
export const remembered = () => { try { const v = globalThis.localStorage?.getItem(KEY); return ORDER.includes(v) ? v : null; } catch { return null; } }; // a file from disk or a private window may have no memory
export const remember = (v) => { try { if (ORDER.includes(v)) localStorage.setItem(KEY, v); else localStorage.removeItem(KEY); } catch { /* then it holds for this visit */ } };
function choose() {
  if (!WALKING || typeof document === 'undefined') return { name: 'high', by: 'film' };
  const asked = params.get('quality'); if (ORDER.includes(asked)) return { name: asked, by: 'asked' };
  if (params.get('auto') === '0' || typeof WebGL2RenderingContext === 'undefined') return { name: 'high', by: 'pictures' }; // the tools that photograph the walk: always the same, whatever machine they run on
  const kept = remembered(); if (kept) return { name: kept, by: 'visitor' };
  const seen = probe(); return { name: guess(seen), by: 'guess', seen };
}
export const chosen = choose();
export const Q = { name: chosen.name, ...PRESETS[chosen.name] };
// side of a texture made in code, still a power of two; `least` where small print or a fine pattern needs it
export const texSize = (full, least = 64) => Math.max(Math.min(full, least), Math.round(full * Q.tex));

// share of the full size of the canvases with many small signs: halved at most, so that they can still be read
export const signScale = Q.tex < 1 ? 0.5 : 1;

export const LIVE = { name: Q.name, ...Q.live };
export const LIVE_U = Object.fromEntries(Object.entries(Q.live).map(([k, v]) => [k, { value: v }])); // the same as uniforms, one object for all materials
export function setLive(name) { const p = PRESETS[name]?.live; if (!p || LIVE.name === name) return; LIVE.name = name; for (const k in p) { LIVE[k] = p[k]; LIVE_U[k].value = p[k]; } }

export const qualityLine = (name, auto) => `Picture quality: ${name}${auto ? ' (chosen for this computer)' : ''}, change with G`;
