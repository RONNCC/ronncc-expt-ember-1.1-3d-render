// One-off asset build (run in Docker, see README): KayKit Adventurers glb -> small ped glb.
// Keeps only the skinned body meshes (drops weapons/props) and the idle/walk/run clips.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, resample, quantize, textureCompress, weld } from '@gltf-transform/functions';
import sharp from 'sharp';
import { MeshoptEncoder } from 'meshoptimizer';

const KEEP = { Unarmed_Idle: 'idle', Walking_A: 'walk', Running_A: 'run' };
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const [src, dst] = process.argv.slice(2);
if (!src || !dst) { console.error('usage: node optimize.mjs src.glb dst.glb'); process.exit(2); }
const doc = await io.read(src);
const root = doc.getRoot();
for (const a of root.listAnimations()) { if (KEEP[a.getName()]) a.setName(KEEP[a.getName()]); else { a.listChannels().forEach((c) => c.dispose()); a.listSamplers().forEach((x) => x.dispose()); a.dispose(); } }
for (const n of root.listNodes()) if (n.getMesh() && !n.getSkin()) n.dispose();
await doc.transform(prune(), resample(), weld(), quantize(), dedup(), prune(),
  textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512] }));
doc.createExtension((await import('@gltf-transform/extensions')).EXTMeshoptCompression).setRequired(true)
  .setEncoderOptions({ method: 'quantize' });
await io.write(dst, doc);
