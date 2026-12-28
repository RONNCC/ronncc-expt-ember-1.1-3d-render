// Run player.js and export-gltf-page.js in plain node (no browser): the same .glb as src/living/export-gltf.mjs in ~12 s.
// A fake renderer and canvas stand in for the page; nothing is drawn, so this cannot show the live WebGL view.
// Usage: node export.mjs <living dir> <shot name | shot .json file> <out dir>      (see tools/local/climb.sh)
import { createRequire, registerHooks } from 'node:module';
import fs from 'node:fs'; import path from 'node:path'; import { pathToFileURL } from 'node:url';
const { createCanvas, GlobalFonts, ImageData, loadImage } = createRequire(import.meta.url)('@napi-rs/canvas'); // found through NODE_PATH
const ROOT = path.resolve(process.argv[2]), OUT = path.resolve(process.argv[4]);
let shot = process.argv[3], shotFile = null;
if (shot.endsWith('.json')) { shotFile = path.resolve(shot); shot = path.basename(shot, '.json'); }
const like = shotFile && !JSON.parse(fs.readFileSync(shotFile)).tape ? '&tape=./out/opening20' : '';
const real = pathToFileURL(path.join(ROOT, 'node_modules/three/build/three.module.js')).href;
const shim = 'data:text/javascript,' + encodeURIComponent(`export * from ${JSON.stringify(real)}; export const WebGLRenderer = globalThis.__FakeRenderer;`);
// A shot with depth of field renders through EffectComposer, which needs a real GL context: stand in for it too.
const composer = 'data:text/javascript,' + encodeURIComponent('export class EffectComposer { constructor(r) { this.r = r; } addPass(p) { if (p.scene) this.p = p; } setSize() {} setPixelRatio() {} dispose() {} render() { if (this.p) this.r.render(this.p.scene, this.p.camera); } }');
registerHooks({ resolve(s, c, next) {
  if (s.endsWith('/postprocessing/EffectComposer.js') && c.parentURL && c.parentURL.endsWith('/player.js')) return { url: composer, shortCircuit: true };
  if (s === 'three' && c.parentURL && (c.parentURL.endsWith('/player.js') || c.parentURL.endsWith('export-gltf-page.js'))) return { url: shim, shortCircuit: true };
  return next(s, c);
} });
globalThis.__FakeRenderer = class { constructor() { this.domElement = el(); this.toneMapping = 0; } setPixelRatio() {} setSize() {} render(s, c) { s.updateMatrixWorld(); c.updateMatrixWorld(); s.onBeforeRender?.(this, s, c); } getSize(v) { return v.set(1280, 640); } getPixelRatio() { return 1; } };
const el = () => ({ style: {}, appendChild() {}, setAttribute() {}, addEventListener() {}, textContent: '' });
const els = {};
const canvas = () => createCanvas(300, 150);
const CP = createCanvas(1, 1).constructor.prototype;
Object.defineProperty(CP, 'data', { value: undefined, configurable: true });
CP.toBlob = function (cb) { this.getContext('2d').getImageData(0, 0, 1, 1); cb(new Blob([this.toBuffer('image/png')], { type: 'image/png' })); };
if (shotFile && JSON.parse(fs.readFileSync(shotFile)).everyone) globalThis.__wholeWorld = true; // tools/world: with all that a walker finds
globalThis.window = globalThis; globalThis.self = globalThis; globalThis.addEventListener = () => {};
globalThis.HTMLCanvasElement = createCanvas(1, 1).constructor;
globalThis.HTMLImageElement = class {}; globalThis.ImageBitmap ??= class {};
globalThis.document = { createElement: (n) => (n === 'canvas' ? canvas() : el()), createElementNS: () => el(), body: el(), getElementById: (i) => (els[i] ??= el()), fonts: { add() {} } };
globalThis.ImageData = ImageData; globalThis.navigator ??= { userAgent: 'node' };
globalThis.createImageBitmap = async (b) => { const i = await loadImage(Buffer.from(await b.arrayBuffer())); const c = canvas(); c.width = i.width; c.height = i.height; c.getContext('2d').drawImage(i, 0, 0); return c; };
globalThis.ProgressEvent ??= class { constructor(t, o) { Object.assign(this, { type: t }, o); } };
globalThis.Request = class { constructor(u) { this.url = String(u); } };
globalThis.FontFace = class { constructor(f, u) { this.f = f; } async load() { const p = fs.readdirSync(path.join(ROOT, 'assets/fonts')).find((x) => x.endsWith('.woff2')); GlobalFonts.registerFromPath(path.join(ROOT, 'assets/fonts', p), this.f); return this; } };
globalThis.FileReader = class { readAsArrayBuffer(b) { b.arrayBuffer().then((r) => { this.result = r; this.onloadend?.(); }); } readAsDataURL(b) { b.arrayBuffer().then((r) => { this.result = `data:${b.type};base64,${Buffer.from(r).toString('base64')}`; this.onloadend?.(); }); } };
globalThis.location = { search: `?shot=${shot}&res=1280x640${like}`, href: pathToFileURL(ROOT + '/living.html').href };
globalThis.requestAnimationFrame = () => {};
// The film wears the full-detail people (tools/assets/people/build_people.py); EMBER_PEOPLE=light exports what the page shows.
const film = [path.join(ROOT, 'assets/people-film.glb')].find((p) => fs.existsSync(p) && process.env.EMBER_PEOPLE !== 'light' && !globalThis.__wholeWorld);
const rf = globalThis.fetch;
globalThis.fetch = async (u) => { u = String(u.url || u); if (/^(data|blob):/.test(u)) return rf(u); let p = u.startsWith('file:') ? new URL(u).pathname : path.join(ROOT, u); if (shotFile && p.endsWith(`shots/${shot}.json`)) p = shotFile; if (film && p.endsWith('assets/people.glb')) p = film; return fs.existsSync(p) ? new Response(fs.readFileSync(p)) : new Response('', { status: 404 }); };
const t = Date.now();
await import(pathToFileURL(path.join(ROOT, 'player.js')).href);
await import(pathToFileURL(path.join(ROOT, 'export-gltf-page.js')).href);
for (const k of ['warn', 'error']) { const f = console[k]; console[k] = (...a) => (/GLTFExporter|Interleaved/.test(String(a[0])) ? 0 : f(...a)); }
// EMBER_FRAMES=288-292 bakes only those film frames: much smaller and faster when one frame is wanted. The rain snapshot is
// then the middle of that range, not of the whole shot, so its drops differ from a full bake.
const w = (process.env.EMBER_FRAMES ?? '').match(/^(\d+)-(\d+)$/), fps = window.__shot?.fps ?? 30;
const r = await window.__exportLiving({ name: shot, ...(w ? { t0: +w[1] / fps, t1: (+w[2] + 1) / fps } : {}) });
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, `${shot}.glb`), window.__glb);
const { converted, extras, ...o } = r;
console.log(shot, r.bytes, 'tris', r.triangles, 'camErr', r.cameraReplayMaxErr, JSON.stringify(r.staticSnapshots).slice(0, 300), (Date.now() - t) / 1000 + 's', window.__errors);
process.exit(0);
