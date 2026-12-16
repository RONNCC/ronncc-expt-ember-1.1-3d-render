// export-gltf-page.js — in-page glTF export of one camera shot. Loaded into scene.html by export-gltf.mjs
// (addScriptTag type=module; the scene's importmap resolves 'three' to the same module instance).
// window.__exportShot(i) bakes shot cuts[i] at 30 fps into an AnimationClip, exports a binary glTF with
// three's GLTFExporter, re-parses it with GLTFLoader as a check, and leaves the bytes in window.__glb.
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const FPS = 30;
const scene = window.__scene, camera = window.__camera, mods = window.__mods;
const cuts = mods.camera.cuts;
const EXPORTABLE_MAT = (m) => m.isMeshStandardMaterial || m.isMeshBasicMaterial || m.isLineBasicMaterial || m.isPointsMaterial;

// One-time scene prep (the page only exports; nothing renders a frame anyone sees).
const prep = { converted: [], sprites: [], skippedLights: [] };
const objs = [];
scene.traverse((o) => {
  if (o === scene) return;
  const p = o.parent;
  if (!o.name) o.name = `${p === scene ? '' : p.name + '/'}${o.type}_${p.children.indexOf(o)}`;
  objs.push(o);
  if (o.isSprite) prep.sprites.push(o.name);
  if (o.isLight && !(o.isDirectionalLight || o.isPointLight || o.isSpotLight)) prep.skippedLights.push(`${o.name} (${o.type})`);
  if (!o.material) return;
  // GLTFExporter writes only Standard/Physical (PBR) and Basic (unlit); Lambert/Phong/etc. become Standard.
  const conv = (m) => {
    if (EXPORTABLE_MAT(m) || o.isSprite) return m;
    const s = new THREE.MeshStandardMaterial({
      name: m.name || `${o.name}_mat`, color: m.color, map: m.map || null, emissive: m.emissive || 0x000000,
      emissiveMap: m.emissiveMap || null, emissiveIntensity: m.emissiveIntensity ?? 1, transparent: m.transparent,
      opacity: m.opacity, side: m.side, alphaTest: m.alphaTest, vertexColors: m.vertexColors, roughness: 0.8, metalness: 0,
    });
    prep.converted.push(`${o.name}: ${m.type} -> MeshStandardMaterial`);
    return s;
  };
  o.material = Array.isArray(o.material) ? o.material.map(conv) : conv(o.material);
});
const idx = new Map(objs.map((o, i) => [o, i]));
const parentIdx = objs.map((o) => (o.parent === scene ? -1 : idx.get(o.parent)));
const matOwner = new Map();
for (const o of objs) for (const m of [].concat(o.material || [])) if (!matOwner.has(m)) matOwner.set(m, o);
const mats = [...matOwner.keys()];
const matLabel = (m) => `${m.name || matOwner.get(m).name} (${m.type})`;
const matUsers = mats.map(() => []);
{ const mi = new Map(mats.map((m, i) => [m, i])); objs.forEach((o, j) => { for (const m of [].concat(o.material || [])) matUsers[mi.get(m)].push(j); }); }
// material state glTF can hold; modules animate these per frame (fades, crossfades, scrolling water)
const MAT_KEYS = ['opacity', 'transparent', 'depthWrite', 'visible', 'emissiveIntensity'];
const MAT_OBJ_KEYS = ['color', 'emissive'], TEX_KEYS = ['offset', 'repeat'];
const snapMat = (m) => ({
  ...Object.fromEntries(MAT_KEYS.filter((k) => m[k] !== undefined).map((k) => [k, m[k]])),
  ...Object.fromEntries(MAT_OBJ_KEYS.filter((k) => m[k]).map((k) => [k, m[k].clone()])),
  map: m.map ? Object.fromEntries([...TEX_KEYS.map((k) => [k, m.map[k].clone()]), ['rotation', m.map.rotation]]) : null,
});
const applyMat = (m, s) => {
  for (const k of MAT_KEYS) if (k in s) m[k] = s[k];
  for (const k of MAT_OBJ_KEYS) if (s[k]) m[k].copy(s[k]);
  if (s.map) { for (const k of TEX_KEYS) m.map[k].copy(s.map[k]); m.map.rotation = s.map.rotation; }
};

const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3();
// local TRS; objects driven by .matrix (matrixAutoUpdate off) are decomposed so TRS matches what renders
function trs(o) {
  if (o.matrixAutoUpdate) return [o.position, o.quaternion, o.scale];
  o.matrix.decompose(_p, _q, _s);
  return [_p, _q, _s];
}
const matSig = (m) => `${m.opacity}|${m.color ? m.color.getHex() : ''}|${m.emissive ? m.emissive.getHex() : ''}|${m.emissiveIntensity ?? ''}|${m.visible}|${m.map ? m.map.uuid + ':' + m.map.version + ':' + m.map.offset.x.toFixed(4) + ',' + m.map.offset.y.toFixed(4) : ''}`;
const geoSig = (o) => {
  const g = o.geometry; if (!g) return '';
  const pos = g.attributes.position;
  return `${g.uuid}|${pos ? pos.version : ''}|${g.drawRange.start},${g.drawRange.count}|${o.isInstancedMesh ? o.instanceMatrix.version + ':' + o.count : ''}`;
};

window.__exportShot = async (i) => {
  const cut = cuts[i], tag = 'S' + String(cut.shot).padStart(2, '0');
  const f0 = cut.startFrame, N = cut.endFrame - f0 + 1, n = objs.length;
  const times = new Float32Array(N); for (let k = 0; k < N; k++) times[k] = k / FPS;

  // ---- sample the shot -------------------------------------------------------------------------
  scene.visible = false; // setTime renders every call; an invisible root makes that a clear only
  const base = new Float32Array(n * 10), ownVis0 = new Uint8Array(n);
  const tracks = new Array(n).fill(null);        // Float32Array(N*10) once an object's TRS/vis departs from frame 0
  const ownVis = new Array(n).fill(null);        // Uint8Array(N) once own .visible varies
  const ever = new Uint8Array(n), eff = new Uint8Array(n);
  const geo0 = objs.map(geoSig), geoChanged = new Set(), mat0 = mats.map(matSig), matChanged = new Set();
  // material state is not animatable in glTF: each material is exported as it is at the frame where it is
  // most opaque while one of its meshes is visible (earliest such frame), so fades in or out of a shot
  // export the visible look instead of whatever state the frame-0 update left behind
  const bestOp = new Float32Array(mats.length).fill(-1), snap = new Array(mats.length).fill(null), snapK = new Int32Array(mats.length);
  const cam = new Float32Array(N * 7); const fovs = new Set();
  const v = new Float32Array(10);
  for (let k = 0; k < N; k++) {
    window.setTime((f0 + k) / FPS);
    camera.updateMatrixWorld(true);
    camera.position.toArray(cam, k * 7); camera.quaternion.toArray(cam, k * 7 + 3); fovs.add(camera.fov);
    if (k > 0) { // keep quaternion hemisphere continuous so linear/slerp sampling never takes the long way
      const a = (k - 1) * 7 + 3, b = k * 7 + 3;
      if (cam[a] * cam[b] + cam[a + 1] * cam[b + 1] + cam[a + 2] * cam[b + 2] + cam[a + 3] * cam[b + 3] < 0) for (let c = 0; c < 4; c++) cam[b + c] = -cam[b + c];
    }
    for (let j = 0; j < n; j++) {
      const o = objs[j], [p, q, s] = trs(o);
      p.toArray(v, 0); q.toArray(v, 3); s.toArray(v, 7);
      const vis = o.visible ? 1 : 0;
      eff[j] = vis && (parentIdx[j] < 0 || eff[parentIdx[j]]); ever[j] |= eff[j];
      if (k === 0) { base.set(v, j * 10); ownVis0[j] = vis; continue; }
      let t = tracks[j];
      if (!t) {
        let same = true; for (let c = 0; c < 10 && same; c++) same = Math.abs(v[c] - base[j * 10 + c]) < 1e-6;
        if (!same) { t = tracks[j] = new Float32Array(N * 10); for (let kk = 0; kk < k; kk++) t.set(base.subarray(j * 10, j * 10 + 10), kk * 10); }
      }
      if (t) {
        const prev = (k - 1) * 10 + 3;
        if (t[prev] * v[3] + t[prev + 1] * v[4] + t[prev + 2] * v[5] + t[prev + 3] * v[6] < 0) for (let c = 3; c < 7; c++) v[c] = -v[c];
        t.set(v, k * 10);
      }
      if (!ownVis[j] && vis !== ownVis0[j]) ownVis[j] = new Uint8Array(N).fill(ownVis0[j]);
      if (ownVis[j]) ownVis[j][k] = vis;
      if (geoSig(o) !== geo0[j]) geoChanged.add(j);
    }
    for (let m = 0; m < mats.length; m++) {
      const mat = mats[m];
      if (!matChanged.has(m) && matSig(mat) !== mat0[m]) matChanged.add(m);
      const op = mat.visible === false ? 0 : mat.opacity ?? 1;
      if (op > bestOp[m] + 1e-6 && matUsers[m].some((j) => eff[j])) { bestOp[m] = op; snap[m] = snapMat(mat); snapK[m] = k; }
    }
  }

  // ---- reset to the shot's first frame and build the clip ---------------------------------------
  window.setTime(f0 / FPS);
  scene.visible = true;
  const savedVis = objs.map((o) => o.visible);
  const savedMats = [];
  for (const m of matChanged) if (snap[m]) { savedMats.push([mats[m], snapMat(mats[m])]); applyMat(mats[m], snap[m]); }
  const animated = [];
  const kt = [];
  for (let j = 0; j < n; j++) {
    const o = objs[j];
    o.visible = !!ever[j]; // onlyVisible export = everything seen at any frame of the shot (and its ancestors)
    if (!ever[j]) continue;
    if (!o.matrixAutoUpdate) { o.matrix.decompose(o.position, o.quaternion, o.scale); }
    const t = tracks[j], ov = ownVis[j];
    if (!t && !ov) continue;
    const src = t || null;
    const at = (k, c) => (src ? src[k * 10 + c] : base[j * 10 + c]);
    const pos = new Float32Array(N * 3), quat = new Float32Array(N * 4), scl = new Float32Array(N * 3);
    for (let k = 0; k < N; k++) {
      const vis = ov ? ov[k] : 1; // own-visibility toggles baked as scale 0 (glTF nodes have no visibility)
      for (let c = 0; c < 3; c++) { pos[k * 3 + c] = at(k, c); scl[k * 3 + c] = at(k, 7 + c) * vis; }
      for (let c = 0; c < 4; c++) quat[k * 4 + c] = at(k, 3 + c);
    }
    kt.push(new THREE.VectorKeyframeTrack(`${o.uuid}.position`, times.slice(), pos),
      new THREE.QuaternionKeyframeTrack(`${o.uuid}.quaternion`, times.slice(), quat),
      new THREE.VectorKeyframeTrack(`${o.uuid}.scale`, times.slice(), scl));
    animated.push(o.name + (ov ? ' (visibility as scale 0)' : ''));
  }
  const camNode = camera.clone();
  camNode.name = `Camera_${tag}`;
  camNode.aspect = 2; camNode.updateProjectionMatrix();
  scene.add(camNode);
  const cp = new Float32Array(N * 3), cq = new Float32Array(N * 4);
  for (let k = 0; k < N; k++) { for (let c = 0; c < 3; c++) cp[k * 3 + c] = cam[k * 7 + c]; for (let c = 0; c < 4; c++) cq[k * 4 + c] = cam[k * 7 + 3 + c]; }
  camNode.position.fromArray(cp, 0); camNode.quaternion.fromArray(cq, 0);
  kt.push(new THREE.VectorKeyframeTrack(`${camNode.uuid}.position`, times.slice(), cp),
    new THREE.QuaternionKeyframeTrack(`${camNode.uuid}.quaternion`, times.slice(), cq));
  // optimize drops redundant keys; it compacts times in place, hence one times array per track
  const clip = new THREE.AnimationClip(tag, (N - 1) / FPS, kt).optimize();

  // ---- export -----------------------------------------------------------------------------------
  // glTF baseColorFactor is [0,1]; over-bright (HDR) colours become base = colour/k plus emissive colour/k at strength k
  const hdrSwaps = [], hdrFixed = new Map();
  const isHdr = (m) => m.color && Math.max(m.color.r, m.color.g, m.color.b) > 1;
  const fixHdr = (m) => {
    if (!isHdr(m)) return m;
    if (hdrFixed.has(m)) return hdrFixed.get(m);
    const k = Math.max(m.color.r, m.color.g, m.color.b), c = m.color.clone().multiplyScalar(1 / k);
    const s = m.isMeshStandardMaterial ? m.clone() : new THREE.MeshStandardMaterial({ map: m.map || null, transparent: m.transparent,
      opacity: m.opacity, side: m.side, alphaTest: m.alphaTest, vertexColors: m.vertexColors, depthWrite: m.depthWrite, roughness: 1, metalness: 0 });
    s.name = matLabel(m); s.color.copy(c); s.emissive.copy(c); s.emissiveMap = m.map || null; s.emissiveIntensity = k;
    hdrFixed.set(m, s);
    return s;
  };
  for (const o of objs) {
    if (!o.visible || !o.isMesh || ![].concat(o.material).some(isHdr)) continue;
    hdrSwaps.push([o, o.material]);
    o.material = Array.isArray(o.material) ? o.material.map(fixHdr) : fixHdr(o.material);
  }
  // glTF lights shine down node -Z; three aims directional/spot lights at a separate target object
  const lightRots = [];
  for (const o of objs) {
    if (!o.visible || !(o.isDirectionalLight || o.isSpotLight) || o.target.parent === o) continue;
    lightRots.push([o, o.quaternion.clone()]);
    o.target.updateMatrixWorld(true);
    o.lookAt(o.target.getWorldPosition(new THREE.Vector3())); // Object3D.lookAt points a light's -Z at the target
  }
  const prevName = scene.name; scene.name = tag;
  let glb;
  try {
    glb = await new GLTFExporter().parseAsync(scene, { binary: true, animations: [clip], onlyVisible: true, trs: true });
  } finally {
    scene.remove(camNode); scene.name = prevName;
    for (const [o, m] of hdrSwaps) o.material = m;
    for (const [o, q] of lightRots) o.quaternion.copy(q);
    for (const [m, s] of savedMats) applyMat(m, s);
    for (const s of hdrFixed.values()) s.dispose();
    objs.forEach((o, j) => { o.visible = savedVis[j]; });
    window.setTime(f0 / FPS);
  }

  // ---- re-load check ----------------------------------------------------------------------------
  const gltf = await new GLTFLoader().parseAsync(glb.slice(0), '');
  let triangles = 0, meshes = 0, instances = 0;
  gltf.scene.traverse((o) => {
    if (!o.isMesh || !o.geometry) return;
    meshes++;
    const g = o.geometry, tri = (g.index ? g.index.count : g.attributes.position.count) / 3;
    const ic = o.isInstancedMesh ? o.count : 1; instances += ic > 1 ? ic : 0;
    triangles += tri * ic;
  });
  const reCam = gltf.cameras.find((c) => c.name === camNode.name);
  const reClip = gltf.animations.find((a) => a.name === tag);
  // replay the re-loaded clip and compare the camera with the live samples at first/middle/last frame
  let camErr = null;
  const reCamNode = gltf.scene.getObjectByName(camNode.name);
  if (reClip && reCamNode) {
    const mixer = new THREE.AnimationMixer(gltf.scene);
    const act = mixer.clipAction(reClip); act.setLoop(THREE.LoopOnce); act.clampWhenFinished = true; act.play(); // repeat would wrap the last frame to 0
    camErr = 0;
    for (const k of [0, N >> 1, N - 1]) {
      mixer.setTime(k / FPS);
      camErr = Math.max(camErr, reCamNode.position.distanceTo(new THREE.Vector3().fromArray(cam, k * 7)),
        2 * Math.acos(Math.min(1, Math.abs(reCamNode.quaternion.dot(new THREE.Quaternion().fromArray(cam, k * 7 + 3))))));
    }
  }
  gltf.scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); for (const m of [].concat(o.material || [])) { for (const k in m) if (m[k] && m[k].isTexture) m[k].dispose(); m.dispose(); } });

  window.__glb = new Uint8Array(glb);
  return {
    shot: tag, t0: cut.t0, t1: cut.t1, frame0: f0, frame1: cut.endFrame, camera: camNode.name, bytes: glb.byteLength,
    triangles: Math.round(triangles), meshes, instancedCopies: instances, exportedObjects: ever.reduce((a, b) => a + b, 0),
    fov: [...fovs], reload: { camera: !!reCam, cameraFov: reCam ? reCam.fov : null, cameraAspect: reCam ? reCam.aspect : null, clip: !!reClip, clipTracks: reClip ? reClip.tracks.length : 0, clipDuration: reClip ? reClip.duration : 0, cameraReplayMaxErr: camErr },
    hdrMaterials: [...hdrFixed.keys()].map((m) => `${matLabel(m)} x${Math.max(m.color.r, m.color.g, m.color.b).toFixed(2)}`),
    animated, notBaked: { geometryAtT0: [...geoChanged].filter((j) => ever[j]).map((j) => objs[j].name), materialsAtPeakOpacity: [...matChanged].filter((m) => snap[m]).map((m) => `${matLabel(mats[m])} @frame ${f0 + snapK[m]}`) },
  };
};
window.__exportPrep = { ...prep, objects: objs.length, materials: mats.length, shots: cuts.length };
