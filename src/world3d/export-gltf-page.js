// export-gltf-page.js — in-page glTF export of one camera shot. Loaded into scene.html by export-gltf.mjs
// (addScriptTag type=module; the scene's importmap resolves 'three' to the same module instance).
// window.__exportShot(i) bakes shot cuts[i] at 30 fps into an AnimationClip, exports a binary glTF with
// three's GLTFExporter, re-parses it with GLTFLoader as a check, and leaves the bytes in window.__glb.
// What glTF cannot hold rides in the glTF scene's extras.ember3d (scene settings, hemisphere lights, light
// properties, and per-frame light-intensity / material opacity / emissive / texture-transform tracks keyed by
// the file's unique names).
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const FPS = 30;
const scene = window.__scene, camera = window.__camera, mods = window.__mods;
const cuts = mods.camera.cuts;
const EXPORTABLE_MAT = (m) => m.isMeshStandardMaterial || m.isMeshBasicMaterial || m.isLineBasicMaterial || m.isPointsMaterial;
const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3();
// local TRS; objects driven by .matrix (matrixAutoUpdate off) are decomposed so TRS matches what renders
function trs(o) {
  if (o.matrixAutoUpdate) return [o.position, o.quaternion, o.scale];
  o.matrix.decompose(_p, _q, _s);
  return [_p, _q, _s];
}
// the renderer is module-private in scene.html; Scene.onBeforeRender hands it over on the next render
let renderer = null;
scene.onBeforeRender = (r) => { renderer = r; };
window.__renderNow();
scene.onBeforeRender = () => {};
const TONE = { [THREE.NoToneMapping]: 'None', [THREE.ACESFilmicToneMapping]: 'ACESFilmic', [THREE.AgXToneMapping]: 'AgX', [THREE.NeutralToneMapping]: 'Neutral',
  [THREE.LinearToneMapping]: 'Linear', [THREE.ReinhardToneMapping]: 'Reinhard', [THREE.CineonToneMapping]: 'Cineon' };
const r5 = (x) => +x.toPrecision(5);

// One-time scene prep (the page only exports; nothing renders a frame anyone sees).
const prep = { converted: [], sprites: [], points: [], hemiLights: [], renamedMaterials: 0, renamedLights: 0 };
const objs = [];
scene.traverse((o) => {
  if (o === scene) return;
  const p = o.parent;
  if (!o.name) o.name = `${p === scene ? '' : p.name + '/'}${o.type}_${p.children.indexOf(o)}`;
  objs.push(o);
  if (o.isSprite) prep.sprites.push(o.name);
  if (o.isPoints) prep.points.push(o.name);
  if (o.isHemisphereLight) prep.hemiLights.push(o.name);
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
// Sprites and Points have no glTF form: each gets a sibling proxy mesh (`<name>_sprite`: a quad facing the
// camera at the shot's middle frame; `<name>_points`: instanced quads at the shot's first frame) that copies the
// original's transform, visibility and material opacity every frame; the originals are left out of the file.
const proxies = new Map(); // original -> proxy
const proxyMat = (src, name) => new THREE.MeshStandardMaterial({ name, color: 0x000000, emissive: src.color, emissiveMap: src.map || null,
  map: src.map || null, transparent: true, opacity: src.opacity, depthWrite: false, side: THREE.DoubleSide, roughness: 1, metalness: 0, blending: src.blending });
for (const o of objs.filter((x) => x.isSprite || x.isPoints)) {
  let px;
  if (o.isSprite) {
    const g = new THREE.PlaneGeometry(1, 1).translate(0.5 - o.center.x, 0.5 - o.center.y, 0);
    px = new THREE.Mesh(g, proxyMat(o.material, `${o.name}_sprite`)); px.name = `${o.name}_sprite`;
  } else {
    const n = o.geometry.attributes.position.count, m = o.material;
    // sizeAttenuation points are `size` px at the canvas half-height per unit depth = size*tan(fov/2) metres at fov 40
    const w = m.sizeAttenuation ? m.size * Math.tan(THREE.MathUtils.degToRad(20)) : m.size * 0.01;
    px = new THREE.InstancedMesh(new THREE.PlaneGeometry(w, w), proxyMat(m, `${o.name}_points`), n); px.name = `${o.name}_points`;
  }
  o.parent.add(px); objs.push(px); proxies.set(o, px);
}
const faceQ = new Map(); // sprite -> proxy local quaternion facing the camera at the shot's middle frame
const syncProxies = () => {
  for (const [o, px] of proxies) {
    const [p, q, s] = trs(o);
    px.position.copy(p); px.scale.copy(s); px.quaternion.copy(o.isPoints ? q : faceQ.get(o));
    px.visible = o.visible;
    px.material.opacity = o.material.visible === false ? 0 : o.material.opacity; px.material.emissive.copy(o.material.color);
  }
};
// glTF names that extras tracks key on must be unique within a file
const uniq = (list, nameOf, set) => { const used = new Set(); let renamed = 0;
  for (const x of list) { const b = nameOf(x); let nm = b, c = 1; while (used.has(nm)) nm = `${b}_${++c}`; used.add(nm); set(x, nm); renamed += nm !== b; }
  return renamed; };
prep.renamedLights = uniq(objs.filter((o) => o.isLight), (o) => o.name, (o, nm) => { o.name = nm; });
const idx = new Map(objs.map((o, i) => [o, i]));
const parentIdx = objs.map((o) => (o.parent === scene ? -1 : idx.get(o.parent)));
const matOwner = new Map();
for (const o of objs) for (const m of [].concat(o.material || [])) if (!matOwner.has(m)) matOwner.set(m, o);
const mats = [...matOwner.keys()];
prep.renamedMaterials = uniq(mats, (m) => m.name || `${matOwner.get(m).name}_mat`, (m, nm) => { m.name = nm; });
const matLabel = (m) => `${m.name || matOwner.get(m).name} (${m.type})`;
const matUsers = mats.map(() => []);
{ const mi = new Map(mats.map((m, i) => [m, i])); objs.forEach((o, j) => { for (const m of [].concat(o.material || [])) matUsers[mi.get(m)].push(j); }); }
// texture slots per material (map, emissiveMap, ...); their offset/rotation is sampled per frame into extras uvTracks
const texSlots = mats.map((m) => Object.keys(m).filter((k) => m[k] && m[k].isTexture));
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
  // per-frame scalars glTF cannot animate; they go to extras.ember3d tracks
  const lights = []; objs.forEach((o, j) => { if (o.isLight) lights.push(j); });
  const lightI = lights.map(() => new Float32Array(N)), matOp = mats.map(() => new Float32Array(N)), matEm = mats.map(() => new Float32Array(N));
  // linear background colour and hemisphere sky/ground colours per frame (tram3d's day blend cross-fades them)
  const bgCol = new Float32Array(N * 3).fill(NaN), hemiCol = lights.map((j) => (objs[j].isHemisphereLight ? new Float32Array(N * 6) : null));
  const uvS = texSlots.map((sl) => sl.map(() => new Float32Array(N * 3))); // per slot: offset.x, offset.y, rotation
  window.setTime((f0 + (N >> 1)) / FPS);
  const _z = new THREE.Vector3(0, 0, 1);
  for (const o of proxies.keys()) if (o.isSprite) faceQ.set(o, o.parent.getWorldQuaternion(new THREE.Quaternion()).invert()
    .multiply(camera.quaternion).multiply(new THREE.Quaternion().setFromAxisAngle(_z, o.material.rotation)));
  for (let k = 0; k < N; k++) {
    window.setTime((f0 + k) / FPS);
    syncProxies();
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
    lights.forEach((j, a) => { lightI[a][k] = eff[j] ? objs[j].intensity : 0; }); // a hidden light is off; scale 0 does not dim it
    hemiCol.forEach((h, a) => { if (h) { objs[lights[a]].color.toArray(h, k * 6); objs[lights[a]].groundColor.toArray(h, k * 6 + 3); } });
    if (scene.background && scene.background.isColor) scene.background.toArray(bgCol, k * 3);
    for (let m = 0; m < mats.length; m++) {
      const mat = mats[m];
      if (!matChanged.has(m) && matSig(mat) !== mat0[m]) matChanged.add(m);
      const op = mat.visible === false ? 0 : mat.opacity ?? 1;
      matOp[m][k] = op; matEm[m][k] = mat.emissiveIntensity ?? 0;
      texSlots[m].forEach((sl, a) => { const t = mat[sl]; if (t) { uvS[m][a][k * 3] = t.offset.x; uvS[m][a][k * 3 + 1] = t.offset.y; uvS[m][a][k * 3 + 2] = t.rotation; } });
      if (op > bestOp[m] + 1e-6 && matUsers[m].some((j) => eff[j])) { bestOp[m] = op; snap[m] = snapMat(mat); snapK[m] = k; }
    }
  }

  // ---- reset to the shot's first frame and build the clip ---------------------------------------
  window.setTime(f0 / FPS);
  syncProxies();
  scene.visible = true;
  const _m = new THREE.Matrix4(), _one = new THREE.Vector3(1, 1, 1), _v3 = new THREE.Vector3();
  for (const [o, px] of proxies) {
    if (!o.isPoints) continue;
    const pos = o.geometry.attributes.position, face = o.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(camera.quaternion);
    for (let a = 0; a < pos.count; a++) px.setMatrixAt(a, _m.compose(_v3.fromBufferAttribute(pos, a), face, _one));
    px.instanceMatrix.needsUpdate = true;
  }
  const savedVis = objs.map((o) => o.visible);
  const savedMats = [];
  for (const m of matChanged) if (snap[m]) { savedMats.push([mats[m], snapMat(mats[m])]); applyMat(mats[m], snap[m]); }
  const animated = [];
  const kt = [];
  for (let j = 0; j < n; j++) {
    const o = objs[j];
    o.visible = !!ever[j] && !proxies.has(o); // onlyVisible export = everything seen at any frame of the shot (and its ancestors)
    if (!o.visible) continue;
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
    s.name = m.name; s.color.copy(c); s.emissive.copy(c); s.emissiveMap = m.map || null; s.emissiveIntensity = k;
    hdrFixed.set(m, s);
    return s;
  };
  for (const o of objs) {
    if (!o.visible || !o.isMesh || ![].concat(o.material).some(isHdr)) continue;
    hdrSwaps.push([o, o.material]);
    o.material = Array.isArray(o.material) ? o.material.map(fixHdr) : fixHdr(o.material);
  }
  // glTF has no back-side-only material: BackSide (the tram3d day-sky dome, seen from inside) becomes doubleSided,
  // which shows the inside faces; a same-named copy is swapped in for the export and restored after
  const sideSwaps = [], sideFixed = new Map();
  const fixSide = (m) => {
    if (m.side !== THREE.BackSide) return m;
    if (!sideFixed.has(m)) { const s = m.clone(); s.name = m.name; s.side = THREE.DoubleSide; sideFixed.set(m, s); }
    return sideFixed.get(m);
  };
  for (const o of objs) {
    if (!o.visible || !o.material || ![].concat(o.material).some((m) => m.side === THREE.BackSide)) continue;
    sideSwaps.push([o, o.material]);
    o.material = Array.isArray(o.material) ? o.material.map(fixSide) : fixSide(o.material);
  }
  // three instanceColor goes to EXT_mesh_gpu_instancing _COLOR_0, which Blender 4.3's importer ignores (leaves import
  // white): an instanced mesh is split per distinct instance colour, the colour multiplied into a material copy as three
  // multiplies base colour by it. Bin 0 stays in the original node (same name, its material copy keeps the name); bins
  // 1.. become identity children `<name>_c<k>` with material `<material>_c<k>`. Restored after the export.
  const icRestore = [], icChildren = [], icMats = new Map(), icSplits = {};
  for (const o of objs) {
    if (!o.visible || !o.isInstancedMesh || !o.instanceColor || Array.isArray(o.material) || !o.material.color) continue;
    const bins = new Map(), c = new THREE.Color(), mtx = new THREE.Matrix4();
    for (let a = 0; a < o.count; a++) {
      const key = o.getColorAt(a, c).getHex(); // 8-bit sRGB key merges near-identical colours
      if (!bins.has(key)) bins.set(key, { color: c.clone(), at: [] });
      bins.get(key).at.push(a);
    }
    if (bins.size > 32) continue; // shortcut: >32 colours keeps _COLOR_0 only; quantize if such a mesh appears
    const src = o.material, list = [...bins.values()];
    const matrices = list.map((b) => b.at.map((a) => o.getMatrixAt(a, mtx).clone()));
    const copy = (k) => { const m = src.clone(); m.name = k ? `${src.name}_c${k}` : src.name; m.color.multiply(list[k].color); return m; };
    icRestore.push([o, o.material, o.instanceMatrix, o.instanceColor, o.count]);
    o.material = copy(0); o.instanceColor = null; o.count = list[0].at.length;
    o.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(16 * o.count), 16);
    matrices[0].forEach((m, a) => o.setMatrixAt(a, m));
    for (let k = 1; k < list.length; k++) {
      const ch = new THREE.InstancedMesh(o.geometry, copy(k), list[k].at.length); ch.name = `${o.name}_c${k}`;
      matrices[k].forEach((m, a) => ch.setMatrixAt(a, m));
      o.add(ch); icChildren.push(ch);
    }
    icMats.set(src.name, list.slice(1).map((_, k) => `${src.name}_c${k + 1}`));
    icSplits[o.name] = list.map((b) => `#${new THREE.Color().copy(b.color).getHexString()} x${b.at.length}`);
  }
  // glTF lights shine down node -Z; three aims directional/spot lights at a separate target object
  const lightRots = [];
  for (const o of objs) {
    if (!o.visible || !(o.isDirectionalLight || o.isSpotLight) || o.target.parent === o) continue;
    lightRots.push([o, o.quaternion.clone()]);
    o.target.updateMatrixWorld(true);
    o.lookAt(o.target.getWorldPosition(new THREE.Vector3())); // Object3D.lookAt points a light's -Z at the target
  }
  // ---- extras.ember3d (contract shared with the first10s exporter and the Blender importer) ---------------
  const exported = (j) => ever[j] && !proxies.has(objs[j]);
  const varies = (a) => a.some((x) => Math.abs(x - a[0]) > 1e-6);
  const arr = (a) => Array.from(a, r5), rgb = (c) => c.toArray().map(r5);
  // [[r,g,b] per frame] from a strided buffer, or null when the colour never changes (NaN = not a colour that frame)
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
  const hemiLights = [], lightTracks = {}, lightProps = {}, opacityTracks = {}, emissiveTracks = {}, uvTracks = {}, additive = [];
  const sm = renderer.shadowMap;
  lights.forEach((j, a) => {
    if (!ever[j]) return;
    const o = objs[j];
    if (o.isHemisphereLight) {
      const h = { name: o.name, sky: rgb(o.color), ground: rgb(o.groundColor), intensity: r5(lightI[a][0]) };
      const sky = rgbTrack(hemiCol[a], 6, 0), ground = rgbTrack(hemiCol[a], 6, 3);
      if (sky) h.skyTrack = sky;
      if (ground) h.groundTrack = ground;
      hemiLights.push(h);
    }
    if (varies(lightI[a])) lightTracks[o.name] = arr(lightI[a]);
    if (!(o.isDirectionalLight || o.isPointLight || o.isSpotLight)) return;
    const sh = o.shadow, cast = !!(o.castShadow && sm.enabled), p = { castShadow: cast, shadowRadius: r5(sh.radius), shadowMapSize: sh.mapSize.x };
    if (o.isDirectionalLight) {
      // PCF blurs `radius` shadow-map texels (Basic: none), a penumbra of 2·radius·texel metres at any distance; a sun
      // of angular diameter θ gives 2·d·tan(θ/2) at occluder distance d. Matched at d = 1 m. No shadows: 0 (three's
      // directional light is a delta direction, so highlights are sharp too).
      const texel = (sh.camera.right - sh.camera.left) / sh.mapSize.x, rad = sm.type === THREE.BasicShadowMap ? 0 : sh.radius;
      p.angleDeg = cast ? r5(THREE.MathUtils.radToDeg(2 * Math.atan(rad * texel))) : 0;
    } else { p.decay = o.decay; p.distance = o.distance; } // three: distance 0 = no cutoff
    lightProps[o.name] = p;
  });
  mats.forEach((mat, m) => {
    if (!matUsers[m].some(exported)) return;
    if (varies(matOp[m])) opacityTracks[mat.name] = arr(matOp[m]);
    // HDR-split materials carry emissive = colour/k at strength k, so their own emissiveIntensity does not apply
    if (mat.emissive && !hdrFixed.has(mat) && varies(matEm[m])) emissiveTracks[mat.name] = arr(matEm[m]);
    if (mat.blending === THREE.AdditiveBlending) additive.push(mat.name); // glTF has only alpha blend
    const uv = {};
    texSlots[m].forEach((sl, a) => {
      const s = uvS[m][a], t = mat[sl];
      if (!t) return;
      let vo = false, vr = false;
      for (let k = 1; k < N && !(vo && vr); k++) {
        vo ||= Math.abs(s[k * 3] - s[0]) > 1e-6 || Math.abs(s[k * 3 + 1] - s[1]) > 1e-6;
        vr ||= Math.abs(s[k * 3 + 2] - s[2]) > 1e-6;
      }
      if (!vo && !vr) return;
      const offset = [], rotation = [];
      for (let k = 0; k < N; k++) { offset.push([r5(s[k * 3]), r5(s[k * 3 + 1])]); rotation.push(r5(s[k * 3 + 2])); }
      uv[sl] = { offset, repeat: t.repeat.toArray().map(r5), rotation: vr ? rotation : null };
    });
    if (hdrFixed.has(mat) && uv.map) uv.emissiveMap = uv.map; // the HDR split reuses map as emissiveMap
    if (Object.keys(uv).length) uvTracks[mat.name] = uv;
  });
  // instance-colour copies share every per-material track of their source material
  for (const [nm, copies] of icMats) for (const tr of [opacityTracks, emissiveTracks, uvTracks]) if (tr[nm]) for (const c of copies) tr[c] = tr[nm];
  for (const [nm, copies] of icMats) if (additive.includes(nm)) additive.push(...copies);
  const bg = scene.background, fog = scene.fog, backgroundTrack = rgbTrack(bgCol, 3, 0);
  scene.userData.ember3d = {
    fps: FPS, frame0: f0, frame1: cut.endFrame, background: bg && bg.isColor ? rgb(bg) : null, ...(backgroundTrack ? { backgroundTrack } : {}),
    toneMapping: TONE[renderer.toneMapping] ?? String(renderer.toneMapping), exposure: renderer.toneMappingExposure, outputColorSpace: renderer.outputColorSpace,
    fog: !fog ? null : fog.isFogExp2 ? { type: 'exp2', color: rgb(fog.color), density: fog.density } : { type: 'linear', color: rgb(fog.color), near: fog.near, far: fog.far },
    hemiLights, lightTracks, lightProps, opacityTracks, emissiveTracks, uvTracks, additive, post: null,
  };
  const prevName = scene.name; scene.name = tag;
  let glb;
  try {
    glb = await new GLTFExporter().parseAsync(scene, { binary: true, animations: [clip], onlyVisible: true, trs: true });
  } finally {
    scene.remove(camNode); scene.name = prevName; delete scene.userData.ember3d;
    for (const [o, m] of sideSwaps) o.material = m; // before hdrSwaps: a material can be HDR-split, then side-fixed
    for (const s of sideFixed.values()) s.dispose();
    for (const [o, m] of hdrSwaps) o.material = m;
    for (const [o, q] of lightRots) o.quaternion.copy(q);
    for (const ch of icChildren) { ch.parent.remove(ch); ch.material.dispose(); ch.dispose(); }
    for (const [o, mat, im, ic, cnt] of icRestore) { o.material.dispose(); o.material = mat; o.instanceMatrix = im; o.instanceColor = ic; o.count = cnt; }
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
    backSideToDouble: [...sideFixed.keys()].map((m) => m.name),
    proxies: [...proxies].filter(([o]) => ever[idx.get(o)]).map(([, px]) => px.name),
    extras: { backgroundTrack: !!backgroundTrack, hemiColorTracks: hemiLights.filter((h) => h.skyTrack || h.groundTrack).map((h) => `${h.name}:${h.skyTrack ? 'sky' : ''}${h.groundTrack ? '+ground' : ''}`),
      hemiLights: hemiLights.map((h) => h.name), lightTracks: Object.keys(lightTracks), lightProps: Object.keys(lightProps), opacityTracks: Object.keys(opacityTracks), emissiveTracks: Object.keys(emissiveTracks),
      uvTracks: Object.fromEntries(Object.entries(uvTracks).map(([nm, u]) => [nm, Object.keys(u)])), additive },
    instanceColorSplits: icSplits,
    animated, notBaked: { geometryAtT0: [...geoChanged].filter((j) => ever[j]).map((j) => objs[j].name), materialsAtPeakOpacity: [...matChanged].filter((m) => snap[m]).map((m) => `${matLabel(mats[m])} @frame ${f0 + snapK[m]}`) },
  };
};
window.__exportPrep = { ...prep, objects: objs.length, materials: mats.length, shots: cuts.length };
