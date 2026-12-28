// Streetlamp glow for the crossing district: a soft camera-facing halo around each lamp
// globe and an additive ellipse light pool on the asphalt under it, with a faint roughness
// breakup so the wet road is not one flat black sheet. No Light objects: everything is
// emissive/additive geometry, so it stays cheap and camera-agnostic like the rest of the
// district. Same interface as crossing.js / far.js (MERGE.md): buildDistrict(THREE, {seed}).
//
// Lamp sites mirror crossing.js's street-lamp loop (same x/z step and skips), so a glow
// sits on every pole without touching that file. Halo size and pool opacity fade with
// distance from the street centre, so far lamps read as dots and near ones as pools.

import { buildOverhead } from './overhead.js';
import { WALKING, SHRINK } from './walking.js';

const SW = 0.15;              // sidewalk top, same as crossing.js
const POLE_H = 5.05;          // globe centre height on a lamp pole (crossing.js)
const HALO_R = WALKING ? 2.3 : 1.25;           // m, halo sprite half-size before distance fade
const POOL_RX = 3.2, POOL_RZ = 2.4; // m, ellipse light pool half-axes on the road

// mulberry32: local so the breakup is seed-stable without a sim (same as far.js / harbour.js).
function rng32(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// Lamp pole sites: the same loop as crossing.js's "street lamps" block. Kept in sync here
// rather than exported from there, so this lane edits only its own file.
export function lampSites() {
  const out = [];
  for (const [z, armDz] of [[25.6, 1], [38.4, -1], [66.4, -1]]) for (let x = -34; x < 80; x += 20) {
    if ((x > 8 && x < 20) || (x > 32 && x < 44) || (z < 30 && x > 54 && x < 74)) continue;
    out.push([x, z + armDz * 1.2]); // globe x/z (the arm reaches over the road)
  }
  return out;
}

// Radial alpha texture painted from [radius 0..1, alpha] stops.
const POOL_STOPS = [[0, 1], [0.25, 0.55], [0.6, 0.12], [1, 0]]; // soft pool, unchanged
// Halo: Gaussian core windowed by (1-r^2)^2, so alpha and its slope are both exactly 0 at the
// quad edge: the linear ramp it replaces ended with a visible rim against the dark sky.
const HALO_STOPS = Array.from({ length: 21 }, (_, i) => { const r = i / 20; return [r, Math.exp(-(WALKING ? 7 : 3.5) * r * r) * (1 - r * r) ** 2]; });

function glowTex(THREE, stops) {
  if (typeof document === 'undefined') return null; // headless district build (record.mjs) needs no texture
  const S = 64, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const c = cv.getContext('2d'), g = c.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  for (const [r, a] of stops) g.addColorStop(r, `rgba(255,255,255,${a})`);
  c.fillStyle = g; c.fillRect(0, 0, S, S);
  const t = new THREE.CanvasTexture(cv);
  return t;
}

// Roughness breakup: a black-to-transparent noise overlay. It cannot rewrite the asphalt's
// roughness (that material lives in crossing.js), but darkening scattered patches dims both
// its diffuse and its specular there, so the sheen varies like rougher, drier tarmac.
function breakupTex(THREE, rng) {
  if (typeof document === 'undefined') return null;
  const S = 64, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const c = cv.getContext('2d'), img = c.createImageData(S, S);
  for (let i = 0; i < S * S; i++) {
    const a = Math.max(0, rng() - 0.45) ** 2 * 420; // mostly clear, a few strong dull patches
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = 0; img.data[i * 4 + 3] = Math.min(255, a);
  }
  c.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(48, 48); // one noise tile every ~3 m of road
  return t;
}

export function buildDistrict(THREE, { seed = 1723 } = {}) {
  const group = new THREE.Group(); group.name = 'district.streetlights';
  const sites = lampSites();
  // Distance fade: lamps far from the main crossing (x 14, z 32) dim, so the nearest pool
  // reads and the row of far lamps stays as faint dots rather than a wall of glow.
  const cx = 14, cz = 32, FADE_NEAR = 25, FADE_FAR = 95;
  const fadeAt = (x, z) => {
    const u = Math.min(1, Math.max(0, (Math.hypot(x - cx, z - cz) - FADE_NEAR) / (FADE_FAR - FADE_NEAR)));
    return 1 - u * u * (3 - 2 * u);
  };

  const tex = glowTex(THREE, POOL_STOPS);
  const haloMat = new THREE.SpriteMaterial({
    name: 'lamp.halo', color: WALKING ? 0xffecd2 : 0xffd9a0, map: glowTex(THREE, HALO_STOPS), transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, opacity: WALKING ? 0.27 : 0.35, fog: true,
  });
  const poolMat = new THREE.MeshBasicMaterial({
    name: 'lamp.pool', color: WALKING ? 0xffc48a : 0xffd9a0, map: tex, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, opacity: WALKING ? 0.09 : 0.15, fog: true,
  });
  const poolGeo = new THREE.PlaneGeometry(POOL_RX * 2, POOL_RZ * 2);

  // Halo sprites: camera-facing by construction (Sprite), one per lamp globe.
  let halos = 0; const glows = []; // on foot: [place, half width, share of the light], all in one draw
  for (const [x, z] of sites) {
    const f = fadeAt(x, z);
    if (f < 0.02) continue;
    if (WALKING) { glows.push([x, POLE_H, z, HALO_R * (0.6 + 0.4 * f), f]); halos++; continue; }
    const s = new THREE.Sprite(haloMat.clone());
    s.material.opacity = haloMat.opacity * f;
    s.position.set(x, POLE_H, z);
    const r = HALO_R * (0.6 + 0.4 * f);
    s.scale.set(r * 2, r * 2, 1);
    s.name = 'lamp.halo';
    group.add(s);
    halos++;
  }

  if (glows.length) { // drawn just as three.js draws a sprite
    const m = new THREE.MeshBasicMaterial({ name: 'lamp.halo', color: haloMat.color, map: haloMat.map, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: haloMat.opacity, fog: true });
    m.onBeforeCompile = (h) => {
      h.vertexShader = h.vertexShader.replace('#include <project_vertex>', `vec4 mvPosition = modelViewMatrix * instanceMatrix[3]; mvPosition.xy += position.xy * ${SHRINK} * instanceMatrix[0].x; vColor *= smoothstep(2.5, 13.0, length(mvPosition.xyz)); gl_Position = projectionMatrix * mvPosition; // close by it would fill half the view and end at the next roof`);
      h.fragmentShader = h.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.a *= vColor.r;');
    };
    m.customProgramCacheKey = () => 'lamp.halo.walk';
    const all = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), m, glows.length), at = new THREE.Matrix4(), c = new THREE.Color();
    glows.forEach(([x, y, z, r, f], i) => { all.setMatrixAt(i, at.makeScale(r * 2, r * 2, r * 2).setPosition(x, y, z)); all.setColorAt(i, c.setRGB(f, f, f)); });
    all.name = 'lamp.halo'; group.add(all);
  }

  // Light pools: additive ellipses flat on the road just above the asphalt, under each lamp.
  for (const [x, z] of sites) {
    const f = fadeAt(x, z);
    if (f < 0.02) continue;
    const m = new THREE.Mesh(poolGeo, poolMat.clone());
    m.material.opacity = poolMat.opacity * f;
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.012, z); // 1 cm over the asphalt, under the 2 cm paint plane
    m.matrixAutoUpdate = false; m.updateMatrix();
    m.name = 'lamp.pool';
    group.add(m);
  }

  // Roughness breakup: one translucent plane over the main road, black noise in its alpha
  // so scattered patches lose their sheen. Very low opacity: reflections stay, they vary.
  const brk = breakupTex(THREE, rng32(seed + 7));
  if (brk) {
    const roadMat = new THREE.MeshBasicMaterial({
      name: 'road.breakup', color: 0x000000, map: brk, transparent: true, opacity: 0.35, depthWrite: false,
    });
    const road = new THREE.Mesh(new THREE.PlaneGeometry(180, 130), roadMat);
    road.rotation.x = -Math.PI / 2;
    road.position.set(20, 0.004, 45); // same extent as crossing.js's asphalt plane, just under the paint
    road.matrixAutoUpdate = false; road.updateMatrix();
    road.name = 'road.breakup';
    group.add(road);
  }

  group.add(buildOverhead(THREE));

  return {
    group,
    walkable: { positions: new Float32Array(0), indices: new Uint32Array(0) },
    streetlights: { count: halos, pools: halos },
  };
}
