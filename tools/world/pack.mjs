// The baked world as one small .glb for other 3D programs: geometry packed with Draco, the film's data and the sky dome left out.
// Usage: node tools/world/pack.mjs <world.glb> <out.glb>        needs @gltf-transform/{core,extensions,functions}, draco3dgltf and @napi-rs/canvas on NODE_PATH
import { createRequire } from 'node:module';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

const req = createRequire(import.meta.url), load = async (n) => { try { return req(n); } catch { return import(pathToFileURL(req.resolve(n)).href); } };
const { NodeIO } = await load('@gltf-transform/core'), { ALL_EXTENSIONS, KHRDracoMeshCompression } = await load('@gltf-transform/extensions');
const { dedup, prune, resample, weld, draco, uninstance, simplifyPrimitive } = await load('@gltf-transform/functions'), draco3d = await load('draco3dgltf');
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'draco3d.encoder': await draco3d.createEncoderModule(), 'draco3d.decoder': await draco3d.createDecoderModule() });
const doc = await io.read(process.argv[2]), root = doc.getRoot();
const film = root.listScenes().map((s) => s.getExtras().ember3d).find(Boolean) ?? {}, added = new Set(film.additive ?? []);
for (const m of root.listMeshes()) for (const p of m.listPrimitives()) if (added.has(p.getMaterial()?.getName())) p.dispose(); // light added to the picture: glTF has no such thing, and it would lie there as black patches
for (const s of root.listScenes()) s.setExtras({});
for (const n of root.listNodes()) { n.setExtras({}); if (n.getName() === 'sky.dome' || n.getName().startsWith('Camera_')) n.dispose(); } // the dome is 5 km wide: programs that fit the view to the model would show a dot
const { createCanvas, loadImage } = await load('@napi-rs/canvas');
for (const t of root.listTextures()) { // big pictures without holes are a tenth of the size as jpeg
  const png = t.getImage(); if (t.getMimeType() !== 'image/png' || png.length < 250000) continue;
  const i = await loadImage(Buffer.from(png)), c = createCanvas(i.width, i.height), g = c.getContext('2d'); g.drawImage(i, 0, 0);
  const px = g.getImageData(0, 0, i.width, i.height).data; let solid = true; for (let k = 3; k < px.length && solid; k += 4) solid = px[k] === 255;
  if (solid) t.setImage(new Uint8Array(await c.encode('jpeg', 82))).setMimeType('image/jpeg');
}
// The ground's grain, paving stones and granite are drawn by the page as it starts, so the baked world has plain grey streets: the same tiles, put on here.
globalThis.__walkPage = true; globalThis.location ??= { search: '?quality=high' };
const { wetSurface } = await import(new URL('../../src/living/district/ground.js', import.meta.url).href), THREE = createRequire(new URL('../../src/living/package.json', import.meta.url))('three');
const GROUND = { asphalt: 'road', 'asphalt.patch': 'road', zebra: 'road', paint: 'road', paintYellow: 'road', gutter: 'stone', kerb: 'stone', trackBed: 'stone', sidewalk: 'paving', plaza: 'paving', tactile: 'tactile', 'harbour/Mesh_0_mat': 'paving' }, tiles = {};
const picture = async (name, t, q) => { const { data, width, height } = t.image, c = createCanvas(width, height), g = c.getContext('2d'), i = g.createImageData(width, height); i.data.set(data); g.putImageData(i, 0, 0); return doc.createTexture(name).setImage(new Uint8Array(await c.encode('jpeg', q))).setMimeType('image/jpeg'); };
const laid = new Set(), buffer = root.listBuffers()[0];
for (const n of root.listNodes()) for (const p of n.getMesh()?.listPrimitives() ?? []) {
  const m = p.getMaterial(), kind = GROUND[m?.getName()]; if (!kind || laid.has(p) || !p.getAttribute('NORMAL')) continue; laid.add(p);
  const s = tiles[kind] ??= await (async () => { const w = wetSurface(THREE, kind); return { tile: w.tile, map: await picture(`ground.${kind}`, w.map, 86), normal: await picture(`ground.${kind}.normal`, w.normalMap, 90), rough: await picture(`ground.${kind}.rough`, w.roughnessMap, 80) }; })();
  if (!m.getBaseColorTexture()) m.setBaseColorTexture(s.map).setNormalTexture(s.normal).setMetallicRoughnessTexture(s.rough).setRoughnessFactor(0.85).setMetallicFactor(0).setBaseColorFactor(m.getBaseColorFactor().map((v, i) => (i < 3 ? Math.min(1, v * 1.8) : v))); // the tiles average a little over half
  const P = p.getAttribute('POSITION'), N = p.getAttribute('NORMAL'), uv = new Float32Array(P.getCount() * 2), at = n.getWorldTranslation(), q = [], v = [];
  for (let i = 0; i < P.getCount(); i++) { P.getElement(i, q); N.getElement(i, v); const [x, y, z] = q.map((c, k) => c + at[k]), a = v.map(Math.abs); uv.set(a[1] >= a[0] && a[1] >= a[2] ? [x, z] : a[0] > a[2] ? [z, y] : [x, y], i * 2); }
  p.setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2').setArray(uv.map((c) => c / s.tile)).setBuffer(buffer));
}
const { MeshoptSimplifier: simplifier } = await import(pathToFileURL(createRequire(new URL('../../src/living/package.json', import.meta.url)).resolve('meshoptimizer')).href); await simplifier.ready;
await doc.transform(uninstance(), resample(), dedup(), prune({ keepAttributes: false }), weld());
for (const n of root.listNodes()) if (n.getName().startsWith('ped_still')) for (const p of n.getMesh().listPrimitives()) simplifyPrimitive(p, { simplifier, ratio: 0.4, error: 0.002 }); // 231 people who stand still: other programs draw them all at once
await doc.transform(prune({ keepAttributes: true }), draco({ quantizePosition: 16, quantizeNormal: 8, quantizeTexcoord: 15, quantizeColor: 8, quantizationVolume: 'mesh' }));
await io.write(process.argv[3], doc);
console.log(process.argv[3], (fs.statSync(process.argv[3]).size / 1e6).toFixed(1), 'MB');
