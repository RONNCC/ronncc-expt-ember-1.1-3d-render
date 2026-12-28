// Pose people without a browser and write raw triangles for studio_pose.py: node pose.mjs <pack.glb> <out.json> '[{"look":"trench","phase":0,"speed":1.3,"hold":1,"x":0,"yaw":0}]'
import fs from 'node:fs'; import path from 'node:path'; import { pathToFileURL } from 'node:url';
const L = path.resolve(import.meta.dirname, '../../../src/living');
globalThis.self = globalThis; globalThis.ProgressEvent ??= class {};
const THREE = await import(pathToFileURL(L + '/node_modules/three/build/three.module.js')).then((m) => m);
const P = await import(pathToFileURL(L + '/actors/people.js'));
const [src, dst, spec] = process.argv.slice(2), rf = globalThis.fetch;
globalThis.fetch = async (u) => { u = String(u.url || u); return /^(data|blob):/.test(u) ? rf(u) : new Response(fs.readFileSync(u)); };
globalThis.Request = class { constructor(u) { this.url = String(u); } };
const pack = await P.loadPeople(src), um = P.umbrellaGeometry(), out = [], v = new THREE.Vector3();
function posedNormals(p) { // the skinned normals as the film export writes them
  const g = p.mesh.geometry, N = g.attributes.normal, I = g.attributes.skinIndex, W = g.attributes.skinWeight, n = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), o = [];
  for (let i = 0; i < N.count; i++) {
    n.fromBufferAttribute(N, i); a.set(0, 0, 0);
    for (let c = 0; c < 4; c++) { const w = W.getComponent(i, c); if (w) a.addScaledVector(b.copy(n).applyQuaternion(p.R[I.getComponent(i, c)]), w); }
    a.normalize().applyQuaternion(p.group.quaternion); o.push(+a.x.toFixed(3), +a.y.toFixed(3), +a.z.toFixed(3));
  }
  return o;
}
for (const s of JSON.parse(spec)) {
  const p = P.createPerson(pack, { coat: 0x5b4b3f, legs: 0x22262e, seed: 0.37, ...s });
  if (s.far) p.lod(99);
  p.group.position.x = s.x ?? 0; p.group.rotation.y = s.yaw ?? 0;
  P.poseWalk(p, { phase: 0, speed: 1.3, t: 1, hold: 0, ...s });
  p.group.updateMatrixWorld(true); p.mesh.skeleton.update();
  const g = p.mesh.geometry, pos = [];
  for (let i = 0; i < g.attributes.position.count; i++) { v.fromBufferAttribute(g.attributes.position, i); p.mesh.applyBoneTransform(i, v); v.applyMatrix4(p.group.matrixWorld); pos.push(+v.x.toFixed(4), +v.y.toFixed(4), +v.z.toFixed(4)); }
  const kind = []; for (let i = 0; i < g.attributes.uv.count; i++) kind.push(Math.round(g.attributes.uv.getX(i) * 16));
  const uv1 = [...g.attributes.uv1.array].map((x) => +x.toFixed(4));
  out.push({ nrm: posedNormals(p), uv1, pos, idx: [...g.index.array], col: [...g.attributes.color.array].map((x) => +x.toFixed(4)), kind });
  if (s.hold) for (const [q, c] of [[um.cloth, new THREE.Color(s.umbrella ?? 0xbc1712)], [um.frame, null]]) {
    const m = new THREE.Matrix4().compose(p.umbrella.pos, p.umbrella.quat, new THREE.Vector3().setScalar(p.umbrella.scale)).premultiply(p.group.matrixWorld), ps = [], n = q.attributes.position.count;
    for (let i = 0; i < n; i++) { v.fromBufferAttribute(q.attributes.position, i).applyMatrix4(m); ps.push(v.x, v.y, v.z); }
    out.push({ pos: ps, idx: [...q.index.array], col: c ? Array.from({ length: n }, () => [c.r, c.g, c.b]).flat() : [...q.attributes.color.array], cloth: !!c });
  }
}
fs.writeFileSync(dst, JSON.stringify(out));
