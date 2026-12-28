// Compress a plain .glb of build_people.py with EXT_meshopt_compression: node pack.mjs <in.glb> <out.glb> [near limit in triangles: unused]
import fs from 'node:fs'; import { createRequire } from 'node:module'; import path from 'node:path'; import { pathToFileURL } from 'node:url';
const dir = path.resolve(import.meta.dirname, '../../../src/living/node_modules/meshoptimizer');
const { MeshoptEncoder: E } = await import(pathToFileURL(path.join(dir, 'meshopt_encoder.js')).href);
await E.ready;
const [src, dst] = process.argv.slice(2), b = fs.readFileSync(src), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n)), bin = b.subarray(28 + n);
const view = (a) => { const v = j.bufferViews[j.accessors[a].bufferView]; return new Uint8Array(bin.subarray(v.byteOffset, v.byteOffset + v.byteLength)); };
const chunks = [], views = []; let off = 0, raw = 0;
const put = (bytes, count, stride, mode, target) => {
  const e = E.encodeGltfBuffer(bytes, count, stride, mode); chunks.push(e, new Uint8Array((4 - (e.length % 4)) % 4));
  views.push({ buffer: 1, byteOffset: raw, byteLength: count * stride, target, ...(mode === 'ATTRIBUTES' ? { byteStride: stride } : {}),
    extensions: { EXT_meshopt_compression: { buffer: 0, byteOffset: off, byteLength: e.length, byteStride: stride, count, mode } } });
  off += e.length + ((4 - (e.length % 4)) % 4); raw += count * stride + ((4 - ((count * stride) % 4)) % 4);
  return views.length - 1;
};
for (const m of j.meshes) for (const p of m.primitives) {
  const ix = new Uint32Array(new Uint16Array(view(p.indices).buffer)), [remap, unique] = E.reorderMesh(ix, true, true);
  for (const a of Object.values(p.attributes)) {
    const s = view(a), stride = j.bufferViews[j.accessors[a].bufferView].byteStride, o = new Uint8Array(unique * stride);
    for (let i = 0; i < remap.length; i++) if (remap[i] !== 0xffffffff) o.set(s.subarray(i * stride, (i + 1) * stride), remap[i] * stride);
    j.accessors[a].count = unique; j.accessors[a].bufferView = put(o, unique, stride, 'ATTRIBUTES', 34962);
  }
  j.accessors[p.indices].bufferView = put(new Uint8Array(Uint16Array.from(ix).buffer), ix.length, 2, 'TRIANGLES', 34963);
}
j.bufferViews = views; j.buffers = [{ byteLength: off }, { byteLength: raw, extensions: { EXT_meshopt_compression: { fallback: true } } }];
for (const k of ['extensionsUsed', 'extensionsRequired']) j[k] = [...new Set([...(j[k] ?? []), 'EXT_meshopt_compression'])];
let js = Buffer.from(JSON.stringify(j)); js = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 32)]);
const h = Buffer.alloc(20), h2 = Buffer.alloc(8);
h.writeUInt32LE(0x46546c67, 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(28 + js.length + off, 8); h.writeUInt32LE(js.length, 12); h.writeUInt32LE(0x4e4f534a, 16);
h2.writeUInt32LE(off, 0); h2.writeUInt32LE(0x004e4942, 4);
fs.writeFileSync(dst, Buffer.concat([h, js, h2, ...chunks.map((c) => Buffer.from(c))]));
console.log(dst, fs.statSync(dst).size);
