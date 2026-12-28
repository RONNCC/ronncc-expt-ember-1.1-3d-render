// What the walk costs per frame, measured in node: draw calls and triangles by top-level object in a walker's view and in the
// lamp's shadow map, and milliseconds per frame by part (nothing is drawn). Everything is put together as player.js does.
// Usage: node qa/walk-cost.mjs [--spots tour] [--top 8] [--only name] [--frames 60]
import fs from 'node:fs';

globalThis.window ??= globalThis; globalThis.self ??= globalThis; globalThis.__walkPage = true; globalThis.ProgressEvent ??= class {};
globalThis.location ??= { search: '', href: 'http://local/walk.html' };
// A page without a screen: canvases that take any drawing order and keep nothing.
const blank = () => new Proxy(function () {}, { get: (o, k) => (k === Symbol.toPrimitive ? () => 1 : k === 'width' ? 10 : k === 'data' ? (o.data ??= new Uint8ClampedArray(4)) : k in o ? o[k] : blank()), set: (o, k, v) => ((o[k] = v), true), apply: () => blank() });
const context = (cv) => new Proxy({}, { get: (o, k) => (k in o ? o[k] : k === 'canvas' ? cv : k === 'measureText' ? (s) => ({ width: 10 * String(s).length }) : k === 'createImageData' || k === 'getImageData' ? (...a) => { const [w, h] = a.slice(-2); return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; } : blank()), set: (o, k, v) => ((o[k] = v), true) });
globalThis.document ??= { hidden: false, fonts: { load: async () => [], add() {}, ready: Promise.resolve() }, addEventListener() {}, getElementById: () => null, createElement: () => { const cv = { width: 1, height: 1, style: {}, addEventListener() {} }; const c = context(cv); cv.getContext = () => c; return cv; } };
globalThis.FontFace ??= class { load() { return Promise.resolve(this); } };
const real = globalThis.fetch, root = new URL('../', import.meta.url);
globalThis.Request = class { constructor(u) { this.url = String(u); } };
globalThis.fetch = async (u) => { u = String(u.url || u); if (/^(data|blob):/.test(u)) return real(u); return new Response(fs.readFileSync(u.startsWith('file:') ? new URL(u) : u.startsWith('/') ? u : new URL(u, root))); };

export async function buildWalk({ log = () => {} } = {}) {
  let t0 = performance.now(); const lap = (n) => { const t = performance.now(); log(n, (t - t0).toFixed(0) + ' ms'); t0 = t; };
  const THREE = await import('three');
  const { mergeDistricts } = await import('../district/merge.js'), { PLACES } = await import('../district/places.js');
  const names = ['crossing', 'harbour', 'far', 'streetlights', 'sky', 'neon-street'], mods = await Promise.all(names.map((n) => import(`../district/${n}.js`)));
  lap('modules');
  const parts = [...mods, ...PLACES].map((m, i) => { const t = performance.now(), d = m.buildDistrict(THREE, { seed: 1723 }); log('  build', names[i] ?? d.group.name, (performance.now() - t).toFixed(0)); return d; });
  const district = mergeDistricts(THREE, ...parts); lap('district');
  const scene = new THREE.Scene(); scene.add(district.group);
  const locals = (await import('../district/locals.js')).createLocals(THREE, district.locals); scene.add(locals.group); lap('locals');
  const story = JSON.parse(fs.readFileSync(new URL('../story/opening20.json', import.meta.url), 'utf8'));
  const { createLive } = await import('../sim/live.js'), { loadSystems } = await import('../systems.js');
  const reader = await createLive(district, { seed: 1723, story, loadSystems: (s) => loadSystems(undefined, s) }); lap('live');
  const views = [];
  for (const name of ['signals', 'traffic', 'ferry', 'props', 'weather']) {
    const m = await import(`../actors/${name}.js`), v = m.createView(THREE, district, reader.meta);
    if (v.ready) await v.ready;
    scene.add(v.group); views.push({ name, view: v }); lap('view ' + name);
  }
  const people = await (await import('../skinned-peds.js')).createSkinnedPeds(reader, { district }); scene.add(people.group); lap('people');
  locals.useFigures((await import('../district/locals-people.js')).createLocalPeople(people.pack)); lap('figures');
  const { createWalkLights } = await import('../lighting.js');
  const light = () => ({ intensity: 1 }), lamps = mods[3].lampSites, more = mods[1].lampSites;
  const lights = createWalkLights({ ...THREE, PMREMGenerator: null }, { scene, renderer: { shadowMap: {} }, sites: [...lamps(), ...(more?.() || [])], hemi: light(), moon: light(), street: light(),
    casters: [...views.filter((v) => ['traffic', 'props'].includes(v.name)).map((v) => v.view.group), people.group, locals.group], quality: 'medium' });
  const page = process.argv.includes('--before') ? null : await import('../walk-merge.js'), cheap = page?.mergeForWalk(THREE, { district, views, locals, people, scene });
  if (cheap) log(cheap.stats);
  else {
    const { batchStatic } = await import('../district/batch.js');
    for (const g of district.group.children) if (!g.name.startsWith('place.')) batchStatic(THREE, g, { keep: (o) => /ferris|water/.test(o.name) });
    for (const g of views.find((v) => v.name === 'props')?.view.group.children ?? []) if (!g.isMesh) batchStatic(THREE, g);
  }
  lap('merge');
  const camera = new THREE.PerspectiveCamera(62, 1280 / 720, 0.08, 5000);
  const ms = {}, time = (k, f) => { const t = performance.now(), r = f(); ms[k] = (ms[k] ?? 0) + performance.now() - t; return r; };
  const at = (pos, look) => { camera.position.set(pos[0], 1.8, pos[1]); camera.lookAt(...look); camera.updateMatrixWorld(); };
  const frame = (t) => {
    if (cheap) { camera.userData.hidden = cheap.hider.hidden; camera.userData.lamp = lights.shade; cheap.from(camera); lights.update(camera.position); }
    const state = time('sim', () => reader.at(t));
    time('district', () => district.update?.(t));
    time('locals', () => locals.update(t, camera));
    for (const v of views) time(v.name, () => v.view.apply(state, t, camera));
    time('people', () => people.apply(t, camera));
    time('lights', () => lights.update(camera.position));
    if (cheap) time('cull', () => cheap.cull(camera));
    time('matrices', () => scene.updateMatrixWorld());
  };
  return { THREE, scene, camera, district, views, locals, people, reader, lights, cheap, at, frame, ms };
}

// What three.js would draw: visible, on, and in the frustum of `cam`. Grouped by the names from the top of the scene down.
const label = (o) => { const p = []; for (let q = o; q.parent; q = q.parent) p.unshift(q.name || q.type); if (p[0] === 'world') p.shift(); return p.slice(0, 2).join('/'); };
export function count(THREE, scene, cam, { shadow = false } = {}) {
  const fr = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)), by = new Map(), all = { n: 0, tris: 0, by };
  const visit = (o) => {
    if (!o.visible) return;
    if (o.isMesh || o.isSprite || o.isPoints || o.isLine) {
      if (shadow) o.onBeforeShadow();
      const mats = [].concat(o.material), ok = !shadow || (o.castShadow && !o.isSprite);
      if (ok && (!o.frustumCulled || (o.isSprite ? fr.intersectsSprite(o) : fr.intersectsObject(o))) && mats.some((m) => m.visible) && !(o.isInstancedMesh && !o.count)) {
        const g = o.geometry, k = Math.min(g.index ? g.index.count : g.attributes.position.count, g.drawRange.count) / 3 * (o.isInstancedMesh ? o.count : g.isInstancedBufferGeometry ? Math.min(g.instanceCount, 1e9) : 1), n = Array.isArray(o.material) ? g.groups.length : 1;
        const l = label(o), e = by.get(l) ?? { n: 0, tris: 0, off: 0 }; e.n += n; e.tris += k; if (!o.frustumCulled) e.off += n; by.set(l, e); all.n += n; all.tris += k;
      }
      if (shadow) o.onAfterShadow();
    }
    for (const c of o.children) visit(c);
  };
  visit(scene); return all;
}
export function shadowCam(THREE, scene) {
  let l = null; scene.traverse((o) => { if (o.isSpotLight && o.castShadow) l = o; });
  if (!l || !l.intensity) return null; // three draws the map even for a dark lamp; the page turns that off
  l.updateMatrixWorld(); l.target.updateMatrixWorld(); l.shadow.updateMatrices(l); return l.shadow.camera;
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
  const w = await buildWalk({ log: process.argv.includes('--build') ? (...a) => console.log(...a) : undefined }), { THREE } = w, top = +arg('top', 8), only = arg('only');
  const files = arg('spots', 'speed').split(',').map((f) => JSON.parse(fs.readFileSync(new URL(`./spots/${f}.json`, import.meta.url), 'utf8')));
  let t = 0; for (; t < 12; t += 0.5) w.reader.at(t);
  const seen = new Set();
  for (const f of files) for (const s of f.spots) {
    if (seen.has(s.name) || (only && !s.name.includes(only))) continue; seen.add(s.name);
    w.at(s.pos, s.look); w.frame(t); w.frame(t);
    const v = count(THREE, w.scene, w.camera), sc = shadowCam(THREE, w.scene), sh = sc ? count(THREE, w.scene, sc, { shadow: true }) : { n: 0, tris: 0, by: new Map() };
    const list = (m) => [...m].sort((a, b) => b[1].n - a[1].n).slice(0, top).map(([k, e]) => `${k} ${e.n}/${(e.tris / 1000).toFixed(0)}k`).join(', ');
    const fat = [...v.by].sort((a, b) => b[1].tris - a[1].tris).slice(0, top).map(([k, e]) => `${k} ${(e.tris / 1000).toFixed(0)}k`).join(', ');
    console.log(`${s.name}: ${v.n + sh.n} draws, ${((v.tris + sh.tris) / 1e6).toFixed(2)}M triangles (shadow ${sh.n} / ${(sh.tris / 1e6).toFixed(2)}M)`);
    if (top) console.log(`   draws: ${list(v.by)}\n   tris: ${fat}${sh.n ? `\n   shadow: ${list(sh.by)}` : ''}`);
  }
  const frames = +arg('frames', 0);
  if (frames) {
    for (const s of files[0].spots) {
      if (only && !s.name.includes(only)) continue;
      w.at(s.pos, s.look); for (let i = 0; i < 20; i++) w.frame(t += 1 / 60);
      for (const k in w.ms) w.ms[k] = 0; const n0 = performance.now(); let worst = 0;
      for (let i = 0; i < frames; i++) { const a = performance.now(); w.frame(t += 1 / 60); worst = Math.max(worst, performance.now() - a); }
      console.log(`${s.name}: ${((performance.now() - n0) / frames).toFixed(2)} ms a frame (worst ${worst.toFixed(1)}): ${Object.entries(w.ms).map(([k, v]) => `${k} ${(v / frames).toFixed(2)}`).join(', ')}`);
    }
  }
  process.exit(0);
}
