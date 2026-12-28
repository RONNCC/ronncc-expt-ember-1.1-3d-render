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
const { MeshoptSimplifier: simplifier } = await import(pathToFileURL(createRequire(new URL('../../src/living/package.json', import.meta.url)).resolve('meshoptimizer')).href); await simplifier.ready;
await doc.transform(uninstance(), resample(), dedup(), prune({ keepAttributes: false }), weld());
for (const n of root.listNodes()) if (n.getName().startsWith('ped_still')) for (const p of n.getMesh().listPrimitives()) simplifyPrimitive(p, { simplifier, ratio: 0.4, error: 0.002 }); // 231 people who stand still: other programs draw them all at once
await doc.transform(prune({ keepAttributes: true }), draco({ quantizePosition: 16, quantizeNormal: 8, quantizeTexcoord: 13, quantizeColor: 8, quantizationVolume: 'mesh' }));
await io.write(process.argv[3], doc);
console.log(process.argv[3], (fs.statSync(process.argv[3]).size / 1e6).toFixed(1), 'MB');
