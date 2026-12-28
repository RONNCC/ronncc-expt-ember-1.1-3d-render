// export-gltf.mjs — export the two first-10s shots as binary glTF (.glb) for Blender.
// Serves this dir, opens an in-memory export page in headless Chromium (GLTFExporter needs a DOM
// canvas to encode CanvasTextures as PNG), builds each shot exactly as index.html does, samples
// every frame of the shot to bake camera + moving-node transform tracks, exports, then reloads
// each .glb with GLTFLoader to verify triangles/cameras/clips.
// Usage: node export-gltf.mjs [--out /restore/gltf/first10s] [--port 8962] [--chrome path]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer';

const args = {};
for (let i = 2; i < process.argv.length; i++) if (process.argv[i].startsWith('--')) args[process.argv[i].slice(2)] = process.argv[++i];
const ROOT = path.resolve(fileURLToPath(new URL('.', import.meta.url))) + path.sep;
const OUT = args.out || '/restore/gltf/first10s';
const PORT = Number(args.port || process.env.FIRST10S_PORT || 8962);
const CHROME = args.chrome || process.env.PUPPETEER_EXECUTABLE_PATH || '/usr/bin/chromium-browser';
fs.mkdirSync(OUT, { recursive: true });

const PAGE = `<!doctype html><meta charset="utf-8">
<script type="importmap">{"imports":{"three":"./node_modules/three/build/three.module.js","three/addons/":"./node_modules/three/examples/jsm/"}}</script>
<script type="module">
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { buildShot1 } from './shot1_harbour.js';
import { buildShot2 } from './shot2_crossing.js';
import { VFOV_DEG, ASPECT, FPS, CUT_FRAME, FRAME_COUNT, POST } from './camera_post.js';

// Unique, meaningful names: keep three names, name unnamed nodes by parent path + type + index.
function nameAll(root) {
  const seen = new Map();
  root.traverse((o) => {
    if (o === root) { o.name ||= 'Scene'; return; }
    let n = o.name || (o.parent.name + '_' + o.type + (o.parent.children.indexOf(o)));
    n = n.replace(/[^A-Za-z0-9_\\-]/g, '_');
    const c = seen.get(n) || 0; seen.set(n, c + 1);
    o.name = c ? n + '_' + c : n;
  });
  // Materials too: tracks in extras.ember3d key by material name, so names must be unique per file.
  const mats = new Set(), mseen = new Map();
  root.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => { if (!mats.has(m)) { mats.add(m); m.__owner = o.name; } }); });
  for (const m of mats) {
    const n = (m.name || m.__owner + '_mat').replace(/[^A-Za-z0-9_\-]/g, '_');
    const c = mseen.get(n) || 0; mseen.set(n, c + 1);
    m.name = c ? n + '_' + c : n;
  }
  return [...mats];
}
const lin = (c) => [c.r, c.g, c.b].map((x) => +x.toFixed(6));
const changed = (a) => a.some((x) => Math.abs(x - a[0]) > 1e-6);

const FILE = { shot1: 'shot1_harbour.glb', shot2: 'shot2_crossing.glb' };
function bake({ scene, stepTo, srcCam, tag, f0, f1 }) {
  const cam = new THREE.PerspectiveCamera(VFOV_DEG, ASPECT, srcCam.near, srcCam.far);
  cam.name = 'Camera_' + tag;
  scene.add(cam);
  const mats = nameAll(scene);
  const lights = []; scene.traverse((o) => { if (o.isLight && !o.isHemisphereLight) lights.push(o); });
  const lt = new Map(lights.map((l) => [l, []]));
  const op = new Map(mats.map((m) => [m, []])), em = new Map(mats.map((m) => [m, []]));
  // UV scroll: glTF has no texture-transform animation (KHR_animation_pointer unsupported by the exporter) → extras.
  const SLOTS = ['map', 'emissiveMap', 'alphaMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'bumpMap', 'aoMap'];
  const uv = []; for (const m of mats) for (const k of SLOTS) if (m[k]?.isTexture) uv.push({ m, k, t: m[k], o: [], r: [] });
  // glTF directional/spot lights shine down local −Z; three aims them via .target instead, so bake the
  // aim into the node rotation every frame (Object3D.lookAt on a light points −Z at the target).
  const aimed = lights.filter((l) => l.target), tw = new THREE.Vector3();
  const aim = () => { scene.updateMatrixWorld(true); for (const l of aimed) l.lookAt(l.target.getWorldPosition(tw)); scene.updateMatrixWorld(true); };
  const fmid = Math.round((f0 + f1) / 2), midQ = new THREE.Quaternion();
  const nodes = []; scene.traverse((o) => { if (o !== scene && o !== cam) nodes.push(o); });
  const rec = new Map(nodes.map((o) => [o, { p: [], q: [], s: [] }]));
  const cp = [], cq = [], times = [];
  const v = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  for (let f = f0; f <= f1; f++) {
    stepTo(f / FPS); aim();
    scene.updateMatrixWorld(true); srcCam.updateMatrixWorld(true);
    times.push((f - f0) / FPS);
    srcCam.matrixWorld.decompose(v, q, s); cp.push(...v.toArray()); cq.push(...q.toArray());
    if (f === fmid) srcCam.getWorldQuaternion(midQ);
    for (const l of lights) lt.get(l).push(l.intensity);
    for (const m of mats) { op.get(m).push(m.opacity); if (m.emissiveIntensity !== undefined) em.get(m).push(m.emissiveIntensity); }
    for (const u of uv) { u.o.push([+u.t.offset.x.toFixed(6), +u.t.offset.y.toFixed(6)]); u.r.push(+u.t.rotation.toFixed(6)); }
    for (const o of nodes) {
      const r = rec.get(o);
      r.p.push(...o.position.toArray()); r.q.push(...o.quaternion.toArray());
      // glTF has no visibility track: fold three's .visible into scale (0 = hidden).
      r.s.push(...(o.visible ? o.scale.toArray() : [0, 0, 0]));
    }
  }
  const moved = (a, k) => a.some((x, i) => Math.abs(x - a[i % k]) > 1e-6);
  const tracks = [
    new THREE.VectorKeyframeTrack(cam.name + '.position', times, cp),
    new THREE.QuaternionKeyframeTrack(cam.name + '.quaternion', times, cq),
  ];
  let animated = 0;
  for (const o of nodes) {
    const r = rec.get(o); let any = false;
    if (moved(r.p, 3)) { tracks.push(new THREE.VectorKeyframeTrack(o.name + '.position', times, r.p)); any = true; }
    if (moved(r.q, 4)) { tracks.push(new THREE.QuaternionKeyframeTrack(o.name + '.quaternion', times, r.q)); any = true; }
    if (moved(r.s, 3)) { tracks.push(new THREE.VectorKeyframeTrack(o.name + '.scale', times, r.s)); any = true; }
    animated += any;
  }
  stepTo(f0 / FPS); aim(); srcCam.updateMatrixWorld(true); // static state = first frame of the shot
  srcCam.matrixWorld.decompose(cam.position, cam.quaternion, s);
  // Sprites: glTF has none → camera-facing quad (facing = camera at shot mid-frame), emissive + alpha.
  const sprites = []; scene.traverse((o) => { if (o.isSprite) sprites.push(o); });
  const converted = [];
  for (const sp of sprites) {
    const sm = sp.material;
    const mat = new THREE.MeshStandardMaterial({ name: sm.name, color: 0x000000, emissive: sm.color, emissiveMap: sm.map,
      map: sm.map, transparent: true, opacity: sm.opacity, depthWrite: false, side: THREE.DoubleSide });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
    quad.name = sp.name + '_sprite';
    quad.position.copy(sp.position); quad.scale.copy(sp.scale);
    sp.parent.updateMatrixWorld(true);
    quad.quaternion.copy(sp.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(midQ));
    sp.parent.add(quad); sp.parent.remove(sp);
    for (let i = tracks.length - 1; i >= 0; i--) {
      if (!tracks[i].name.startsWith(sp.name + '.')) continue;
      if (tracks[i].name.endsWith('.quaternion')) tracks.splice(i, 1);
      else tracks[i].name = quad.name + tracks[i].name.slice(sp.name.length);
    }
    converted.push(quad.name);
  }
  // HemisphereLights: not in KHR_lights_punctual → removed, carried in extras for the Blender world.
  const hemi = []; scene.traverse((o) => { if (o.isHemisphereLight) hemi.push(o); });
  const hemiLights = hemi.map((h) => { h.parent.remove(h); return { name: h.name, sky: lin(h.color), ground: lin(h.groundColor), intensity: h.intensity }; });
  const pick = (m, key) => Object.fromEntries([...m].filter(([, a]) => a.length && changed(a)).map(([k, a]) => [k.name, a.map((x) => +x.toFixed(6))]));
  const fog = scene.fog ? (scene.fog.isFogExp2 ? { type: 'exp2', color: lin(scene.fog.color), density: scene.fog.density }
    : { type: 'linear', color: lin(scene.fog.color), near: scene.fog.near, far: scene.fog.far }) : null;
  const post = POST[tag];
  const uvTracks = {};
  for (const u of uv) {
    const oc = u.o.some((x) => x[0] !== u.o[0][0] || x[1] !== u.o[0][1]), rc = u.r.some((x) => x !== u.r[0]);
    if (oc || rc) (uvTracks[u.m.name] ??= {})[u.k] = { offset: u.o, repeat: [u.t.repeat.x, u.t.repeat.y], rotation: rc ? u.r : null };
  }
  // angleDeg: PCF penumbra = shadow.radius texels × texel size (ortho frustum width / mapSize), seen across 1 m
  // occluder→receiver gap → angle = 2·atan(penumbra/2). Blender sun.angle for an equivalent soft edge.
  const lightProps = Object.fromEntries(lights.map((l) => {
    const sc = l.shadow?.camera, w = sc?.isOrthographicCamera ? Math.max(sc.right - sc.left, sc.top - sc.bottom) : 0;
    const pen = w ? l.shadow.radius * w / l.shadow.mapSize.x : 0;
    return [l.name, { castShadow: !!l.castShadow, shadowRadius: l.shadow?.radius ?? 0, shadowMapSize: l.shadow?.mapSize.x ?? 0,
      angleDeg: l.isDirectionalLight && l.castShadow ? +(2 * Math.atan(pen / 2) * 180 / Math.PI).toFixed(3) : null }];
  }));
  scene.userData.ember3d = { fps: FPS, frame0: f0, frame1: f1,
    background: scene.background?.isColor ? lin(scene.background) : [0, 0, 0], // shot 1: sky is geometry, renderer clears black
    toneMapping: post.toneMapping, exposure: post.exposure, outputColorSpace: 'srgb', fog, hemiLights,
    lightTracks: pick(lt), opacityTracks: pick(op), emissiveTracks: pick(em), uvTracks, lightProps, post,
    additive: mats.filter((m) => m.blending === THREE.AdditiveBlending).map((m) => m.name),
    fogExclude: mats.filter((m) => m.fog === false).map((m) => m.name) };
  let envPng = null; // equirect CanvasTexture → PNG written beside the glb (glTF has no environment)
  if (scene.environment?.image?.toDataURL) {
    envPng = scene.environment.image.toDataURL('image/png').split(',')[1];
    scene.userData.ember3d.environment = { image: FILE[tag].replace('.glb', '_env.png'), intensity: scene.environmentIntensity ?? 1 };
  }
  const clip = new THREE.AnimationClip(tag, (f1 - f0) / FPS, tracks);
  const skipped = [];
  scene.traverse((o) => { if (o.isPoints) skipped.push(o.name + ' (' + o.type + ')'); });
  return { clip, animated, skipped, converted, envPng, extras: scene.userData.ember3d };
}

async function exportShot(o) {
  const { clip, animated, skipped, converted, envPng, extras } = bake(o);
  const glb = await new GLTFExporter().parseAsync(o.scene, { binary: true, animations: [clip], onlyVisible: false, maxTextureSize: 4096 });
  // Verify: reload and count.
  const g = await new GLTFLoader().parseAsync(glb, '');
  let tris = 0, meshes = 0, nodes = 0;
  g.scene.traverse((m) => {
    nodes++;
    if (!m.isMesh) return; meshes++;
    const t = (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3;
    tris += t * (m.isInstancedMesh ? m.count : 1);
  });
  const u8 = new Uint8Array(glb); let b64 = '';
  for (let i = 0; i < u8.length; i += 0x8000) b64 += String.fromCharCode(...u8.subarray(i, i + 0x8000));
  return {
    b64: btoa(b64), envPng, env: extras.environment, additive: extras.additive, fogExclude: extras.fogExclude, bytes: u8.length, triangles: tris, meshes, nodes, animatedNodes: animated, skipped, converted,
    extrasOK: !!g.scene.userData.ember3d?.post, lightTracks: Object.keys(extras.lightTracks), opacityTracks: Object.keys(extras.opacityTracks), emissiveTracks: Object.keys(extras.emissiveTracks),
    uvTracks: Object.fromEntries(Object.entries(extras.uvTracks).map(([k, v]) => [k, Object.keys(v)])), lightProps: extras.lightProps,
    cameras: g.cameras.map((c) => ({ name: c.name, fov: c.fov, aspect: c.aspect, near: c.near, far: c.far })),
    clips: g.animations.map((a) => ({ name: a.name, duration: a.duration, tracks: a.tracks.length })),
  };
}

window.runExport = async () => {
  const s1 = buildShot1(THREE);
  const shot1 = await exportShot({ scene: s1.scene, srcCam: s1.camera, tag: 'shot1', f0: 0, f1: CUT_FRAME - 1,
    stepTo: (t) => s1.update(t) });
  const scene2 = new THREE.Scene(); scene2.name = 'Shot2';
  scene2.background = new THREE.Color(0x18222c);
  const cam2 = new THREE.PerspectiveCamera(VFOV_DEG, ASPECT, 0.05, 200);
  const s2 = buildShot2(THREE, { camera: cam2, scene: scene2 });
  scene2.add(s2.group);
  const shot2 = await exportShot({ scene: scene2, srcCam: cam2, tag: 'shot2', f0: CUT_FRAME, f1: FRAME_COUNT - 1,
    stepTo: (t) => { // same camera fix as index.html (dist measured from canopy plane)
      const { camera: cs } = s2.update(t, cam2);
      cam2.position.y += cs.look3.y; cam2.lookAt(cs.look3.x, cs.look3.y, cs.look3.z); cam2.updateMatrixWorld(true);
    } });
  return { shot1, shot2 };
};
window.__ready = true;
</script>`;

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (u === '/__export.html') { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end(PAGE); }
  const p = path.join(ROOT, u);
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
});
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage();
page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log('CONSOLE', m.text()); });
await page.goto(`http://127.0.0.1:${PORT}/__export.html`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__ready === true, { timeout: 120000 });
const res = await page.evaluate(() => window.runExport());
const FILES = { shot1: ['shot1_harbour.glb', 0, 187], shot2: ['shot2_crossing.glb', 188, 299] };
const index = [];
for (const [k, r] of Object.entries(res)) {
  const [file, frame0, frame1] = FILES[k];
  fs.writeFileSync(path.join(OUT, file), Buffer.from(r.b64, 'base64'));
  if (r.envPng) fs.writeFileSync(path.join(OUT, r.env.image), Buffer.from(r.envPng, 'base64'));
  if (!(r.triangles > 0 && r.cameras.some((c) => c.name === 'Camera_' + k) && r.clips.some((c) => c.name === k) && r.extrasOK)) throw new Error(k + ' verify failed');
  index.push({ shot: k, file, t0: frame0 / 30, t1: (frame1 + 1) / 30, frame0, frame1, camera: 'Camera_' + k,
    nodes: r.nodes, triangles: r.triangles, bytes: r.bytes, meshes: r.meshes, animatedNodes: r.animatedNodes,
    cameras: r.cameras, clips: r.clips, skipped: r.skipped, sprites: r.converted, environment: r.env, additive: r.additive, fogExclude: r.fogExclude,
    lightTracks: r.lightTracks, opacityTracks: r.opacityTracks, emissiveTracks: r.emissiveTracks, uvTracks: r.uvTracks, lightProps: r.lightProps });
}
fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(index, null, 2));
console.log(JSON.stringify(index, null, 2));
await browser.close();
server.close();
