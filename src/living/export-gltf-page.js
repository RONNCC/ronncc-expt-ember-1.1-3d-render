// export-gltf-page.js — in-page glTF bake of the living world. Loaded into living.html by export-gltf.mjs
// (addScriptTag type=module; living.html's importmap resolves 'three' to the player's module instance).
// window.__exportLiving({name, t0, t1, fps}) samples the player (district + tape + views + shot camera) every
// frame, bakes every node whose TRS/visibility changes into one AnimationClip, exports a binary glTF with
// three's GLTFExporter, re-parses it with GLTFLoader as a check and leaves the bytes in window.__glb.
// One export per page load: the scene is modified in place (instanced actors split into nodes), never restored.
//
// Animated InstancedMesh (peds, cars): Blender's importer cannot animate EXT_mesh_gpu_instancing instances, so each
// instance becomes its own node `<mesh>_i<k>` (geometry shared, one glTF mesh) with baked TRS; hidden/parked
// instances get scale 0. Instance colours become material copies `<material>_c<k>`.
// Weather-effect and huge InstancedMesh (rain streaks, splash rings; > SNAPSHOT_MIN instances) are exported static: the mid-frame
// matrices of the instances that are active and inside the camera's view at the first/mid/last frame (cap snapshotMax).
//
// extras.ember3d follows the legacy schema read by sandbox/blender/setup_scene.py (fps, frame0/1, background,
// toneMapping, exposure, fog, hemiLights, lightTracks, lightProps, opacityTracks, emissiveTracks, additive, post) plus
// living keys read by sandbox/living/blender_living.py: camera {name, fovTrack, sensorHeight, dof}, fogDensityTrack,
// rain (weather.userData.film: what sandbox/living/rain.py needs to build its own rain; meshes with userData.liveOnly are skipped),
// roughnessTracks, weather {a: [[rain, wetness, windX, windZ] per frame], roughnessMul, colorMul}, staticSnapshots.
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const SNAPSHOT_MIN = 3000;
const scene = window.__scene, camera = window.__camera, reader = window.__reader, shot = window.__shot;
const r5 = (x) => +x.toPrecision(5);
const TONE = { [THREE.NoToneMapping]: 'None', [THREE.ACESFilmicToneMapping]: 'ACESFilmic', [THREE.AgXToneMapping]: 'AgX', [THREE.NeutralToneMapping]: 'Neutral',
  [THREE.LinearToneMapping]: 'Linear', [THREE.ReinhardToneMapping]: 'Reinhard', [THREE.CineonToneMapping]: 'Cineon' };
const EXPORTABLE_MAT = (m) => m.isMeshStandardMaterial || m.isMeshBasicMaterial || m.isLineBasicMaterial || m.isPointsMaterial;

// the renderer is module-private in player.js; Scene.onBeforeRender hands it over on the next render
let renderer = null;
scene.onBeforeRender = (r) => { renderer = r; };
window.__setTime(shot ? shot.t0 : 0);
scene.onBeforeRender = () => {};

// --skinned: swap the procedural ped InstancedMesh views for skinned ped-rogue.glb clones (skinned-peds.js).
// Player now defaults to skinned peds, so guard against double-loading.
if (new URLSearchParams(location.search).has('skinned') && reader && !window.__skinnedPeds && !scene.getObjectByName('skinned_peds')) {
  scene.getObjectByName('pedestrians')?.removeFromParent(); // the detached view still applies, it is just not exported
  const { createSkinnedPeds } = await import('./skinned-peds.js');
  const sp = await createSkinnedPeds(reader);
  scene.add(sp.group);
  const setTime0 = window.__setTime;
  window.__setTime = (t) => { setTime0(t); sp.apply(t, camera); };
  window.__skinnedPeds = sp.count;
}

// glTF has no alphaMap: without this a soft puddle, foot shadow or light mask arrives in Blender as a hard rectangle.
// The mask (its green channel, as three reads it) moves into the alpha of the colour map. The page is not drawn again.
const alphaMaps = new Map();
const texels = (t) => {
  const i = t.image, w = i.width, h = i.height;
  if (i.data) return i.data.length === w * h * 4 && i.data.BYTES_PER_ELEMENT === 1 ? i.data : null;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); g.drawImage(i, 0, 0);
  return g.getImageData(0, 0, w, h).data;
};
function alphaIntoMap(m) {
  const am = m.alphaMap;
  if (!am || m.map) return; // a material with both keeps its colour map as it is
  if (!alphaMaps.has(am)) {
    const src = texels(am);
    let t = null;
    if (src) {
      const px = new Uint8Array(src.length);
      for (let i = 0; i < px.length; i += 4) { px[i] = px[i + 1] = px[i + 2] = 255; px[i + 3] = src[i + 1]; }
      t = new THREE.DataTexture(px, am.image.width, am.image.height, THREE.RGBAFormat);
      t.colorSpace = THREE.SRGBColorSpace; t.flipY = am.flipY; t.channel = am.channel;
      t.wrapS = am.wrapS; t.wrapT = am.wrapT; t.repeat.copy(am.repeat); t.offset.copy(am.offset); t.rotation = am.rotation; t.center.copy(am.center);
      t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
    }
    alphaMaps.set(am, t);
  }
  const t = alphaMaps.get(am);
  if (t) { m.map = t; m.alphaMap = null; }
}

const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _m = new THREE.Matrix4();
function trs(o) {
  if (o.matrixAutoUpdate) return [o.position, o.quaternion, o.scale];
  o.matrix.decompose(_p, _q, _s);
  return [_p, _q, _s];
}
// decompose a column-major matrix at arr[off]; a zero-scale (hidden) matrix keeps quaternion `qPrev`
function decomposeAt(arr, off, out, qPrev) {
  _m.fromArray(arr, off);
  const e = _m.elements;
  const sx = Math.hypot(e[0], e[1], e[2]), sy = Math.hypot(e[4], e[5], e[6]), sz = Math.hypot(e[8], e[9], e[10]);
  out[0] = e[12]; out[1] = e[13]; out[2] = e[14];
  if (Math.min(sx, sy, sz) < 1e-9) { out.set(qPrev, 3); out[7] = out[8] = out[9] = 0; return; }
  _m.decompose(_p, _q, _s);
  _q.toArray(out, 3); _s.toArray(out, 7);
}
const flipTo = (buf, off, prev) => { // keep quaternion hemisphere continuous so slerp never takes the long way
  if (buf[off] * prev[0] + buf[off + 1] * prev[1] + buf[off + 2] * prev[2] + buf[off + 3] * prev[3] < 0) for (let c = 0; c < 4; c++) buf[off + c] = -buf[off + c];
};

const GLTF_ATTR = new Set(['position', 'normal', 'uv', 'uv1', 'color', 'tangent', 'skinIndex', 'skinWeight']);
window.__exportLiving = async ({ name = shot?.name || 'living', t0 = shot?.t0 ?? 0, t1 = shot?.t1 ?? 60, fps = shot?.fps || 30, snapshotMax = 6000 } = {}) => {
  const tag = name;
  const f0 = Math.round(t0 * fps), N = Math.round((t1 - t0) * fps); // frames f0 .. f0+N-1 (shot.js frameCount)
  const times = new Float32Array(N); for (let k = 0; k < N; k++) times[k] = k / fps;
  const report = { converted: [], dropped: [], renamedLights: 0, renamedMaterials: 0 };

  // ---- prep: names, exportable materials ------------------------------------------------------------
  const objs = [], inPlace = (o) => { for (let p = o; p; p = p.parent) if (p.name?.startsWith('place.') || p.name === 'locals') return true; return false; };
  scene.traverse((o) => {
    if (o === scene) return;
    const p = o.parent;
    if (!o.name) o.name = `${p === scene ? '' : p.name + '/'}${o.type}_${p.children.indexOf(o)}`;
    objs.push(o);
    if (o.userData.liveOnly) { o.visible = false; report.dropped.push(`${o.name} (live view only: Blender builds its own)`); }
    if (o.isSprite || o.isPoints) report.dropped.push(`${o.name} (${o.type}: no glTF form)`);
    if (!o.material) return;
    if ((inPlace(o) || (globalThis.__wholeWorld && !o.userData.liveOnly && !o.material.isShaderMaterial)) && Object.keys(o.geometry.attributes).some((k) => !GLTF_ATTR.has(k))) { // baked light and per-person data for the live shaders
      const g = o.geometry.clone(); for (const k of Object.keys(g.attributes)) if (!GLTF_ATTR.has(k)) g.deleteAttribute(k);
      o.geometry = g;
    }
    if (o.material.isShaderMaterial && inPlace(o)) { o.visible = false; report.dropped.push(`${o.name} (glow and wet shine of a place: live view only)`); return; }
    // GLTFExporter writes only Standard/Physical (PBR) and Basic (unlit); Lambert/Phong/Shader become Standard
    const conv = (m) => {
      alphaIntoMap(m);
      if (EXPORTABLE_MAT(m)) return m;
      const s = new THREE.MeshStandardMaterial({
        name: m.name || `${o.name}_mat`, color: m.color, map: m.map || null, emissive: m.emissive || 0x000000,
        emissiveMap: m.emissiveMap || null, emissiveIntensity: m.emissiveIntensity ?? 1, transparent: m.transparent,
        opacity: m.opacity, side: m.side, alphaTest: m.alphaTest, vertexColors: m.vertexColors, roughness: m.shininess !== undefined ? 0.5 : 0.8, metalness: 0,
      });
      report.converted.push(`${o.name}: ${m.type} -> MeshStandardMaterial`);
      return s;
    };
    o.material = Array.isArray(o.material) ? o.material.map(conv) : conv(o.material);
  });
  // glTF names that extras tracks key on must be unique within a file
  const uniq = (list, nameOf, set) => { const used = new Set(); let renamed = 0;
    for (const x of list) { const b = nameOf(x); let nm = b, c = 1; while (used.has(nm)) nm = `${b}_${++c}`; used.add(nm); set(x, nm); renamed += nm !== b; }
    return renamed; };
  report.renamedLights = uniq(objs.filter((o) => o.isLight), (o) => o.name, (o, nm) => { o.name = nm; });
  const idx = new Map(objs.map((o, i) => [o, i]));
  const parentIdx = objs.map((o) => (o.parent === scene ? -1 : idx.get(o.parent)));
  const matOwner = new Map();
  for (const o of objs) for (const m of [].concat(o.material || [])) if (!matOwner.has(m)) matOwner.set(m, o);
  const mats = [...matOwner.keys()];
  report.renamedMaterials = uniq(mats, (m) => m.name || `${matOwner.get(m).name}_mat`, (m, nm) => { m.name = nm; });
  const matUsers = mats.map(() => []);
  { const mi = new Map(mats.map((m, i) => [m, i])); objs.forEach((o, j) => { for (const m of [].concat(o.material || [])) matUsers[mi.get(m)].push(j); }); }
  const n = objs.length;
  const inst = objs.filter((o) => o.isInstancedMesh && !o.isSprite);
  // per-frame effects (weather group: rain streaks, splash rings) or too many instances to bake as nodes
  const inWeather = (o) => { for (let p = o.parent; p; p = p.parent) if (p.name === 'weather') return true; return false; };
  const snapSet = new Set(inst.filter((o) => o.instanceMatrix.count > SNAPSHOT_MIN || inWeather(o)));
  const lights = []; objs.forEach((o, j) => { if (o.isLight) lights.push(j); });

  // ---- sample every frame -----------------------------------------------------------------------------
  scene.visible = false; // __setTime renders every call; an invisible root makes that a clear only
  const base = new Float32Array(n * 10), ownVis0 = new Uint8Array(n), v = new Float32Array(10);
  const tracks = new Array(n).fill(null), ownVis = new Array(n).fill(null);
  const ever = new Uint8Array(n), eff = new Uint8Array(n);
  const cam = new Float32Array(N * 7), fov = new Float32Array(N), focus = new Float32Array(N);
  const camPV = [], mid = N >> 1;
  const lightI = lights.map(() => new Float32Array(N));
  const hemiCol = lights.map((j) => (objs[j].isHemisphereLight ? new Float32Array(N * 6) : null));
  const bgCol = new Float32Array(N * 3).fill(NaN), fogD = new Float32Array(N);
  const matOp = mats.map(() => new Float32Array(N)), matEm = mats.map(() => new Float32Array(N)), matRough = mats.map(() => new Float32Array(N));
  const weather = [];
  // animated instancing: per mesh, lazily a Float32Array(N*cap*16) once its matrices change, plus per-frame count
  const im = new Map(inst.filter((o) => !snapSet.has(o)).map((o) => [o, { v0: -1, mats: null, count: new Int32Array(N), arr0: null }]));
  const snapMid = new Map();
  for (let k = 0; k < N; k++) {
    const t = t0 + k / fps;
    window.__setTime(t);
    camera.updateMatrixWorld(true);
    camera.position.toArray(cam, k * 7); camera.quaternion.toArray(cam, k * 7 + 3); fov[k] = camera.fov;
    if (k > 0) flipTo(cam, k * 7 + 3, cam.subarray((k - 1) * 7 + 3));
    focus[k] = window.__cam?.(t)?.dof?.focusDist ?? 0;
    if (k === 0 || k === mid || k === N - 1) camPV.push(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (let j = 0; j < n; j++) {
      const o = objs[j], [p, q, s] = trs(o);
      p.toArray(v, 0); q.toArray(v, 3); s.toArray(v, 7);
      const vis = o.visible ? 1 : 0;
      eff[j] = vis && (parentIdx[j] < 0 || eff[parentIdx[j]]); ever[j] |= eff[j];
      if (k === 0) { base.set(v, j * 10); ownVis0[j] = vis; continue; }
      let tr = tracks[j];
      if (!tr) {
        let same = true; for (let c = 0; c < 10 && same; c++) same = Math.abs(v[c] - base[j * 10 + c]) < 1e-6;
        if (!same) { tr = tracks[j] = new Float32Array(N * 10); for (let kk = 0; kk < k; kk++) tr.set(base.subarray(j * 10, j * 10 + 10), kk * 10); }
      }
      if (tr) { tr.set(v, k * 10); flipTo(tr, k * 10 + 3, tr.subarray((k - 1) * 10 + 3)); }
      if (!ownVis[j] && vis !== ownVis0[j]) ownVis[j] = new Uint8Array(N).fill(ownVis0[j]);
      if (ownVis[j]) ownVis[j][k] = vis;
    }
    for (const [o, r] of im) {
      const a = o.instanceMatrix.array, cap = o.instanceMatrix.count;
      r.count[k] = o.count;
      if (k === 0) { r.arr0 = a.slice(); continue; }
      if (!r.mats) {
        let same = true; for (let c = 0; c < cap * 16 && same; c++) same = Math.abs(a[c] - r.arr0[c]) < 1e-6;
        if (same) continue;
        r.mats = new Float32Array(N * cap * 16);
        for (let kk = 0; kk < k; kk++) r.mats.set(r.arr0, kk * cap * 16);
      }
      r.mats.set(a.subarray(0, cap * 16), k * cap * 16);
    }
    if (k === mid) for (const o of snapSet) snapMid.set(o, { arr: o.instanceMatrix.array.slice(), count: o.count });
    lights.forEach((j, a) => { lightI[a][k] = eff[j] ? objs[j].intensity : 0; }); // a hidden light is off
    hemiCol.forEach((h, a) => { if (h) { objs[lights[a]].color.toArray(h, k * 6); objs[lights[a]].groundColor.toArray(h, k * 6 + 3); } });
    if (scene.background?.isColor) scene.background.toArray(bgCol, k * 3);
    fogD[k] = scene.fog?.density ?? 0;
    for (let m = 0; m < mats.length; m++) {
      const mat = mats[m];
      matOp[m][k] = mat.visible === false ? 0 : mat.opacity ?? 1;
      matEm[m][k] = mat.emissiveIntensity ?? 0;
      matRough[m][k] = mat.roughness ?? 0;
    }
    const w = reader?.at(t).get('weather');
    if (w) weather.push(w.a.map(r5));
  }

  // ---- back to the first frame, build the scene graph that gets exported -------------------------------
  window.__setTime(t0);
  scene.visible = true;
  for (let j = 0; j < n; j++) {
    const o = objs[j];
    if (!o.matrixAutoUpdate) { o.matrix.decompose(o.position, o.quaternion, o.scale); o.matrixAutoUpdate = true; }
  }
  // per-instance colour -> material copy (Blender 4.3 ignores EXT_mesh_gpu_instancing _COLOR_0)
  const icMats = new Map(); // source material name -> copy names (they share its tracks)
  const colourMats = (o) => {
    const src = o.material, cap = o.instanceMatrix.count;
    if (!o.instanceColor || Array.isArray(src) || !src.color) return () => src;
    const bins = new Map(), c = new THREE.Color();
    return (a) => {
      const key = o.getColorAt(a, c).getHex();
      if (!bins.has(key)) {
        const m = src.clone(); m.name = `${src.name}_c${bins.size}`; m.color.multiply(c);
        bins.set(key, m);
        if (!icMats.has(src.name)) icMats.set(src.name, []);
        icMats.get(src.name).push(m.name);
      }
      return bins.get(key);
    };
  };
  const kt = [], animated = [], instanceNodes = {};
  const pushTRS = (o, pos, quat, scl) => kt.push(new THREE.VectorKeyframeTrack(`${o.uuid}.position`, times.slice(), pos),
    new THREE.QuaternionKeyframeTrack(`${o.uuid}.quaternion`, times.slice(), quat), new THREE.VectorKeyframeTrack(`${o.uuid}.scale`, times.slice(), scl));
  // animated instanced meshes -> group of per-instance nodes
  for (const [o, r] of im) {
    const j = idx.get(o);
    if (!r.mats || !ever[j]) continue;
    const cap = o.instanceMatrix.count, matOf = colourMats(o);
    const g = new THREE.Group(); g.name = o.name; g.position.copy(o.position); g.quaternion.copy(o.quaternion); g.scale.copy(o.scale);
    g.visible = true;
    o.parent.add(g); o.parent.remove(o);
    objs[j] = g; // its own TRS track (if any) now drives the group
    const e = new Float32Array(10), qPrev = new Float32Array(4);
    let made = 0;
    for (let a = 0; a < cap; a++) {
      qPrev.set([0, 0, 0, 1]);
      const pos = new Float32Array(N * 3), quat = new Float32Array(N * 4), scl = new Float32Array(N * 3);
      let seen = false;
      for (let k = 0; k < N; k++) {
        decomposeAt(r.mats, (k * cap + a) * 16, e, qPrev);
        if (a >= r.count[k]) e[7] = e[8] = e[9] = 0;
        if (k > 0) flipTo(e, 3, qPrev);
        qPrev.set(e.subarray(3, 7));
        pos.set(e.subarray(0, 3), k * 3); quat.set(e.subarray(3, 7), k * 4); scl.set(e.subarray(7, 10), k * 3);
        seen ||= e[7] !== 0;
      }
      if (!seen) continue;
      const mesh = new THREE.Mesh(o.geometry, matOf(a));
      mesh.name = `${o.name}_i${a}`;
      mesh.position.fromArray(pos, 0); mesh.quaternion.fromArray(quat, 0); mesh.scale.fromArray(scl, 0);
      g.add(mesh); pushTRS(mesh, pos, quat, scl); made++;
    }
    instanceNodes[o.name] = made;
  }
  // static instanced meshes keep EXT_mesh_gpu_instancing; their colours are split into per-colour children
  for (const o of inst) {
    if (snapSet.has(o) || instanceNodes[o.name] !== undefined || !o.instanceColor || Array.isArray(o.material) || !o.material.color) continue;
    const matOf = colourMats(o), groups = new Map();
    for (let a = 0; a < o.count; a++) { const m = matOf(a); if (!groups.has(m)) groups.set(m, []); groups.get(m).push(a); }
    if (!groups.size) continue; // nobody in view
    const list = [...groups], mtx = new THREE.Matrix4();
    const mk = (m, at) => { const x = new THREE.InstancedMesh(o.geometry, m, at.length); at.forEach((a, i) => x.setMatrixAt(i, o.getMatrixAt(a, mtx))); return x; };
    list.slice(1).forEach(([m, at], i) => { const ch = mk(m, at); ch.name = `${o.name}_c${i + 1}`; o.add(ch); });
    const [m0, at0] = list[0], first = mk(m0, at0);
    o.instanceMatrix = first.instanceMatrix; o.count = at0.length; o.instanceColor = null; o.material = m0;
  }
  // huge instanced meshes (rain) -> static snapshot of the drops the camera can see
  const staticSnapshots = {}, frustums = camPV.map((pv) => new THREE.Frustum().setFromProjectionMatrix(pv));
  const camPos = [0, mid, N - 1].map((k) => new THREE.Vector3().fromArray(cam, k * 7));
  scene.updateMatrixWorld(true);
  for (const o of snapSet) {
    const j = idx.get(o), s = snapMid.get(o);
    if (!ever[j] || !s) continue;
    const keep = [], wp = new THREE.Vector3();
    for (let a = 0; a < s.count; a++) {
      _m.fromArray(s.arr, a * 16);
      if (Math.abs(_m.determinant()) < 1e-12) continue; // inactive (scale 0)
      wp.setFromMatrixPosition(_m).applyMatrix4(o.matrixWorld);
      if (frustums.some((f, i) => f.containsPoint(wp) && wp.distanceTo(camPos[i]) < 80)) keep.push(a);
    }
    const stride = Math.max(1, keep.length / snapshotMax), picked = [];
    for (let x = 0; x < keep.length && picked.length < snapshotMax; x += stride) picked.push(keep[Math.floor(x)]);
    const arr = new Float32Array(picked.length * 16);
    picked.forEach((a, i) => arr.set(s.arr.subarray(a * 16, a * 16 + 16), i * 16));
    o.instanceMatrix = new THREE.InstancedBufferAttribute(arr, 16); o.count = picked.length; o.instanceColor = null;
    if (!picked.length) o.visible = false;
    staticSnapshots[o.name] = { frame: f0 + mid, kept: picked.length, visible: keep.length, of: s.count,
      note: 'static mid-frame snapshot of instances in view at first/mid/last frame within 80 m; no per-frame motion' };
  }
  // node TRS / visibility tracks
  for (let j = 0; j < n; j++) {
    const o = objs[j];
    o.visible = !!ever[j] && !o.isSprite && !o.isPoints && !(o.isInstancedMesh && o.count === 0); // onlyVisible export = everything seen at any frame
    if (!o.visible) continue;
    const t = tracks[j], ov = ownVis[j];
    if (!t && !ov) continue;
    const at = (k, c) => (t ? t[k * 10 + c] : base[j * 10 + c]);
    const pos = new Float32Array(N * 3), quat = new Float32Array(N * 4), scl = new Float32Array(N * 3);
    for (let k = 0; k < N; k++) {
      const vis = ov ? ov[k] : 1; // own-visibility toggles baked as scale 0 (glTF nodes have no visibility)
      for (let c = 0; c < 3; c++) { pos[k * 3 + c] = at(k, c); scl[k * 3 + c] = at(k, 7 + c) * vis; }
      for (let c = 0; c < 4; c++) quat[k * 4 + c] = at(k, 3 + c);
    }
    pushTRS(o, pos, quat, scl);
    animated.push(o.name + (ov ? ' (visibility as scale 0)' : ''));
  }
  // shot camera
  const camNode = new THREE.PerspectiveCamera(fov[0], 2, camera.near, camera.far);
  camNode.name = `Camera_${tag}`;
  const cp = new Float32Array(N * 3), cq = new Float32Array(N * 4);
  for (let k = 0; k < N; k++) { cp.set(cam.subarray(k * 7, k * 7 + 3), k * 3); cq.set(cam.subarray(k * 7 + 3, k * 7 + 7), k * 4); }
  camNode.position.fromArray(cp, 0); camNode.quaternion.fromArray(cq, 0);
  scene.add(camNode);
  kt.push(new THREE.VectorKeyframeTrack(`${camNode.uuid}.position`, times.slice(), cp), new THREE.QuaternionKeyframeTrack(`${camNode.uuid}.quaternion`, times.slice(), cq));
  // glTF lights shine down node -Z; three aims directional/spot lights at a separate target object
  for (const j of lights) {
    const o = objs[j];
    if (!(o.isDirectionalLight || o.isSpotLight) || o.target.parent === o) continue;
    o.target.updateMatrixWorld(true);
    o.lookAt(o.target.getWorldPosition(new THREE.Vector3()));
  }
  // glTF baseColorFactor is [0,1]; over-bright colours become base = colour/k plus emissive colour/k at strength k
  const hdr = new Map(), hdrNames = [];
  const fixHdr = (m) => {
    if (!m.color || Math.max(m.color.r, m.color.g, m.color.b) <= 1) return m;
    if (hdr.has(m)) return hdr.get(m);
    const kk = Math.max(m.color.r, m.color.g, m.color.b);
    const s = m.isMeshStandardMaterial ? m.clone() : new THREE.MeshStandardMaterial({ map: m.map || null, transparent: m.transparent, opacity: m.opacity, side: m.side, roughness: 1, metalness: 0 });
    s.name = m.name; s.color.copy(m.color).multiplyScalar(1 / kk); if (m.isMeshStandardMaterial && kk < 1.5) { hdr.set(m, s); return s; } // a lit thing a shade too pale (a pigeon) is not a lamp
    s.emissive.copy(s.color); s.emissiveMap = m.map || null; s.emissiveIntensity = kk;
    hdr.set(m, s); hdrNames.push(`${m.name} x${kk.toFixed(2)}`);
    return s;
  };
  scene.traverse((x) => { if (x.isMesh) x.material = Array.isArray(x.material) ? x.material.map(fixHdr) : fixHdr(x.material); });
  report.hdrMaterials = hdrNames;
  const clip = new THREE.AnimationClip(tag, (N - 1) / fps, kt).optimize();

  // ---- extras.ember3d -----------------------------------------------------------------------------------
  const varies = (a) => a.some((x) => Math.abs(x - a[0]) > 1e-6);
  const arr = (a) => Array.from(a, r5), rgb = (c) => c.toArray().map(r5);
  const rgbTrack = (buf, stride, off) => {
    const t = []; let changes = false;
    for (let k = 0; k < N; k++) {
      const c = [0, 1, 2].map((i) => buf[k * stride + off + i]);
      if (c.some(Number.isNaN)) return null;
      changes ||= c.some((x, i) => Math.abs(x - buf[off + i]) > 1e-6);
      t.push(c.map(r5));
    }
    return changes ? t : null;
  };
  const hemiLights = [], lightTracks = {}, lightProps = {}, opacityTracks = {}, emissiveTracks = {}, roughnessTracks = {}, additive = [];
  lights.forEach((j, a) => {
    const o = objs[j];
    if (!ever[j]) return;
    if (o.isHemisphereLight) {
      const h = { name: o.name, sky: rgb(o.color), ground: rgb(o.groundColor), intensity: r5(lightI[a][0]) };
      const sky = rgbTrack(hemiCol[a], 6, 0), ground = rgbTrack(hemiCol[a], 6, 3);
      if (sky) h.skyTrack = sky;
      if (ground) h.groundTrack = ground;
      hemiLights.push(h);
    }
    if (varies(lightI[a])) lightTracks[o.name] = arr(lightI[a]);
    if (o.isPointLight || o.isSpotLight) lightProps[o.name] = { castShadow: !!o.castShadow, decay: o.decay, distance: o.distance };
    else if (o.isDirectionalLight) lightProps[o.name] = { castShadow: !!o.castShadow, angleDeg: 0 };
  });
  const exported = (j) => ever[j];
  mats.forEach((mat, m) => {
    if (!matUsers[m].some(exported)) return;
    if (varies(matOp[m])) opacityTracks[mat.name] = arr(matOp[m]);
    if (mat.emissive && varies(matEm[m])) emissiveTracks[mat.name] = arr(matEm[m]);
    if (mat.roughness !== undefined && varies(matRough[m])) roughnessTracks[mat.name] = arr(matRough[m]);
    if (mat.blending === THREE.AdditiveBlending) additive.push(mat.name); // glTF has only alpha blend
  });
  for (const [nm, copies] of icMats) {
    for (const tr of [opacityTracks, emissiveTracks, roughnessTracks]) if (tr[nm]) for (const c of copies) tr[c] = tr[nm];
    if (additive.includes(nm)) additive.push(...copies);
  }
  const bg = scene.background, fog = scene.fog, backgroundTrack = rgbTrack(bgCol, 3, 0);
  // weather.js wetRoad: roughnessMul = 1 - 0.75 wet, colorMul = 1 - 0.35 wet
  const wx = weather.length === N ? { a: weather, roughnessMul: weather.map((w) => r5(1 - 0.75 * w[1])), colorMul: weather.map((w) => r5(1 - 0.35 * w[1])) } : null;
  scene.userData.ember3d = {
    fps, frame0: f0, frame1: f0 + N - 1, background: bg?.isColor ? rgb(bg) : null, ...(backgroundTrack ? { backgroundTrack } : {}),
    toneMapping: TONE[renderer.toneMapping] ?? String(renderer.toneMapping), exposure: renderer.toneMappingExposure, outputColorSpace: renderer.outputColorSpace,
    fog: !fog ? null : fog.isFogExp2 ? { type: 'exp2', color: rgb(fog.color), density: r5(fogD[0]) } : { type: 'linear', color: rgb(fog.color), near: fog.near, far: fog.far },
    ...(fog?.isFogExp2 && varies(fogD) ? { fogDensityTrack: arr(fogD) } : {}),
    hemiLights, lightTracks, lightProps, opacityTracks, emissiveTracks, uvTracks: {}, additive, post: null,
    roughnessTracks, weather: wx, rain: scene.getObjectByName('weather')?.userData.film ?? null, staticSnapshots,
    camera: { name: camNode.name, sensorHeight: 0.024, fovTrack: arr(fov), dof: shot?.dof ? { fstop: shot.dof.fstop ?? 2.8, focusTrack: arr(focus) } : null },
    living: { shot: shot?.name ?? null, t0, t1, tapeSeed: reader?.tape?.meta?.seed ?? null, tapeFrames: reader?.tape?.meta?.frames ?? null },
  };
  scene.name = tag;
  const unit = (v) => Math.min(1, Math.max(-1, v)); // rounding can leave 1.0000000000000002, which the validator refuses
  scene.traverse((o) => { const q = o.quaternion; q.set(unit(q.x), unit(q.y), unit(q.z), unit(q.w)); });
  const glb = await new GLTFExporter().parseAsync(scene, { binary: true, animations: [clip], onlyVisible: true, trs: true });

  // ---- re-load check: camera replay at first/middle/last frame -----------------------------------------------
  const gltf = await new GLTFLoader().parseAsync(glb.slice(0), '');
  let triangles = 0, meshes = 0;
  gltf.scene.traverse((o) => {
    if (!o.isMesh || !o.geometry) return;
    meshes++;
    const g = o.geometry;
    triangles += ((g.index ? g.index.count : g.attributes.position.count) / 3) * (o.isInstancedMesh ? o.count : 1);
  });
  const reClip = gltf.animations.find((a) => a.name === tag), reCam = gltf.scene.getObjectByName(camNode.name);
  let camErr = null;
  if (reClip && reCam) {
    const mixer = new THREE.AnimationMixer(gltf.scene), act = mixer.clipAction(reClip);
    act.setLoop(THREE.LoopOnce); act.clampWhenFinished = true; act.play();
    camErr = 0;
    for (const k of [0, mid, N - 1]) {
      mixer.setTime(k / fps);
      camErr = Math.max(camErr, reCam.position.distanceTo(new THREE.Vector3().fromArray(cam, k * 7)),
        2 * Math.acos(Math.min(1, Math.abs(reCam.quaternion.dot(new THREE.Quaternion().fromArray(cam, k * 7 + 3))))));
    }
  }
  window.__glb = new Uint8Array(glb);
  return {
    shot: tag, t0, t1, frame0: f0, frame1: f0 + N - 1, camera: camNode.name, bytes: glb.byteLength, triangles: Math.round(triangles), meshes,
    clipTracks: reClip?.tracks.length ?? 0, cameraReplayMaxErr: camErr, animated: animated.length, instanceNodes, staticSnapshots,
    extras: { hemiLights: hemiLights.length, lightTracks: Object.keys(lightTracks), opacityTracks: Object.keys(opacityTracks), roughnessTracks: Object.keys(roughnessTracks),
      emissiveTracks: Object.keys(emissiveTracks), fogDensityTrack: !!scene.userData.ember3d.fogDensityTrack, weather: !!wx },
    ...report,
    ...(window.__skinnedPeds ? { skinned: window.__skinnedPeds } : {}),
  };
};
window.__exportReady = true;
