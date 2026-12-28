// Harbour district: waterfront promenade, piers, water, far-shore skyline, ferris wheel, ridges.
// Always-on world geometry (no shot gating). Same interface as crossing.js buildDistrict.
// Layout (x east, +z south): promenade z -34..-20 meets crossing's north edge (z -20); quay z=-34;
// water z -34..-460; far shore z -438.., skyline z ~-445, ridges z -520..-660 (low-poly, distant).

import { buildCity, buildHills, survey } from './city.js';
import { WALKING, SHADED } from './walking.js';
import { walkWater, seaWall } from './harbour-water-walk.js';
import { cityNight } from './city-night-walk.js';
import { seaAt, seaGeometry } from './sea.js';

const SW = 0.15;                       // walk surface top (matches crossing sidewalks)
const BX0 = -40, BX1 = 80;             // promenade x span = crossing bounds
export const QUAY_Z = -34, PROM_Z1 = -20, SHORE_Z = -438;
// Pier decks [x0, x1, z0, z1] (z0 north end). Near pier from quay; far pier from far shore.
export const PIERS = {
  near: [-39, -31, -129, QUAY_Z],
  far: [20, 28, SHORE_Z, -400],
};
// Lamp posts of the promenade [x, z]: lends the walk's real lamps to them (player.js) and lights the rain there.
export const lampSites = () => { const out = []; for (let x = BX0 + 6; x < BX1; x += 16) out.push([x, PROM_Z1 - 1.2]); return out; };
export const LANDING_X1 = -22; // east side of the ferry landing stage
// Ferry berths: centre [x, z] and heading yaw (forward local +x). Hull 41 x 8.4 m; 4.5 m clear of each pier head.
export const FERRY = { len: 41, beam: 8.4 };
export const BERTHS = {
  A: { pos: [-35, PIERS.near[2] - 9], heading: [1, 0] },   // north of near pier head, bow east
  B: { pos: [24, PIERS.far[3] + 9], heading: [-1, 0] },        // south of far pier head, bow west
};

// mulberry32: local so geometry is seed-stable without a sim.
function rng32(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// Closed-form water height: sum of 3 travelling sines (view-side, seekable from t).
// Calm by the sea wall: full height would wash over the pier decks.
export function waveHeight(x, z, t) {
  if (SHADED) return seaAt(x, z, t); // on foot: the waves the graphics card makes (sea.js)
  const u = Math.min(1, Math.max(0, (-130 - z) / 90)), k = 0.35 + 0.65 * u * u * (3 - 2 * u);
  return k * (0.18 * Math.sin(0.11 * x + 0.07 * z + 1.3 * t)
    + 0.10 * Math.sin(-0.05 * x + 0.16 * z + 1.9 * t + 1.7)
    + 0.05 * Math.sin(0.31 * x - 0.23 * z + 2.7 * t + 0.4));
}

// Lit-window canvas texture in the browser; null in node (record.mjs builds headless).
// Tiled via RepeatWrapping: callers scale UVs (windowUv / scaleBoxUv) so windows keep their size at any range.
const TILE_X = 24, TILE_Y = 64;   // metres covered by one texture tile (12 columns x 32 rows)
function windowTex(THREE, rng, lit) {
  if (typeof document === 'undefined') return null;
  const W = 512, H = 1024, cols = 12, rows = 32;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  const cw = W / cols, ch = H / rows;
  for (let r = 0; r < rows; r++) for (let col = 0; col < cols; col++) {
    if (rng() >= lit) continue;
    const p = rng();
    g.fillStyle = p < 0.6 ? '#F2D492' : p < 0.9 ? '#C8A06A' : '#E8EEF2';
    g.globalAlpha = 0.55 + rng() * 0.45;
    g.fillRect(col * cw + cw * 0.12, r * ch + ch * 0.2, cw * 0.76, ch * 0.6);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;   // clamped to the renderer's max at upload
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

// Scale a plane's UVs so one tile covers w x h metres.
export function windowUv(geo, w, h) {
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / TILE_X, uv.getY(i) * h / TILE_Y);
  uv.needsUpdate = true;
  return geo;
}

// BoxGeometry faces are px nx py ny pz nz, 4 verts each: scale each face's UVs by its real-world span.
export function scaleBoxUv(geo, w, h, d) {
  const uv = geo.attributes.uv, span = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) {
    const i = f * 4 + k;
    uv.setXY(i, uv.getX(i) * span[f][0] / TILE_X, uv.getY(i) * span[f][1] / TILE_Y);
  }
  uv.needsUpdate = true;
  return geo;
}
export function windowMat(THREE, rng, color, lit, intensity) {
  const map = windowTex(THREE, rng, lit);
  // Headless: no canvas, so a dim uniform glow stands in for the window grid.
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.8, metalness: 0.1, emissive: map ? 0xffffff : 0xc8a06a, emissiveMap: map, emissiveIntensity: map ? intensity : intensity * 0.15 });
  m.userData.tiled = !!map;   // add() then scales each face's UVs to its real-world span
  return m;
}

// DataTextures (not canvas) so the water looks the same headless and exports; mips + anisotropy for grazing angles.
function waterTex(THREE, px, w, h) {
  const t = new THREE.DataTexture(px, w, h);
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}

// Separate canvas-backed normal texture lets GLTFExporter convert green channels.
function rippleNormal(THREE) {
  // Wind sea over one 63 x 51 m tile: long crests across the harbour (kv = wave count along z), shorter chop on top.
  const N = 512, px = new Uint8Array(N * N * 4), rng = rng32(91), waves = [];
  for (let i = 0; i < 26; i++) {
    const kv = Math.round(4 + 44 * (i / 25) ** 1.6), ku = Math.round((rng() - 0.5) * 0.7 * kv);
    waves.push([ku, kv, 0.11 * (0.6 + 0.8 * rng()), rng() * 6.283]);   // [ku, kv, slope, phase]
  }
  const KU = Int32Array.from(waves, (w) => w[0]), KV = Int32Array.from(waves, (w) => w[1]), table = new Float64Array(26 * N); // whole waves to the tile: N heights each are all there are
  waves.forEach(([, , a, p], k) => { for (let i = 0; i < N; i++) table[k * N + i] = a * Math.cos(2 * Math.PI * i / N + p); });
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    let du = 0, dv = 0; const o = (j * N + i) * 4;
    for (let k = 0; k < 26; k++) { const c = table[k * N + ((KU[k] * i + KV[k] * j) & (N - 1))]; du += c * KU[k] / KV[k]; dv += c; }
    const l = Math.sqrt(du * du + dv * dv + 1);
    px[o] = 128 - 127 * du / l; px[o + 1] = 128 - 127 * dv / l; px[o + 2] = 128 + 127 / l; px[o + 3] = 255;
  }
  let t;
  if (typeof document === 'undefined') {
    t = new THREE.DataTexture(px, N, N);
  } else {
    const c = document.createElement('canvas'); c.width = c.height = N;
    const ctx = c.getContext('2d'), image = ctx.createImageData(N, N);
    image.data.set(px); ctx.putImageData(image, 0, 0);
    t = new THREE.CanvasTexture(c); t.flipY = false;
  }
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// Glitter paths: each strong lamp on the far shore lays a broken streak on the water that always runs from the lamp
// toward the eye, so it is computed per view, not painted. lamps: [x, z, r, g, b (linear), power] each.
// The Blender render builds the same formula from water.userData.lamps (glitter_paths in blender_living.py).
export const MAX_LAMPS = 32;
function addGlitter(THREE, mat, lamps) {
  const uT = { value: 0 }, n = Math.min(MAX_LAMPS, lamps.length);
  const pos = lamps.slice(0, n).map((l) => new THREE.Vector2(l[0], l[1])), col = lamps.slice(0, n).map((l) => new THREE.Vector3(l[2], l[3], l[4]).multiplyScalar(l[5]));
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uGlT: uT, uGlPos: { value: pos }, uGlCol: { value: col } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGlPos;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlPos = ( modelMatrix * vec4( position, 1.0 ) ).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vGlPos; uniform float uGlT; uniform vec2 uGlPos[${n}]; uniform vec3 uGlCol[${n}];`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { vec2 a = vGlPos.xz - cameraPosition.xz; float d = max(length(a), 1.0), row = 260.0 * log(d);
        float brk = smoothstep(0.1, 0.9, 0.5 + 0.3 * sin(row * 0.9 + 5.0 * a.x / d + 2.2 * uGlT) + 0.3 * sin(row * 0.37 - 9.0 * a.x / d + 1.4 * uGlT));
        for (int i = 0; i < ${n}; i++) { vec2 b = uGlPos[i] - cameraPosition.xz; float L = length(b), off = (b.x * a.y - b.y * a.x) / (L * d) + 0.004 * sin(row * 0.5 + float(i));
          totalEmissiveRadiance += uGlCol[i] * brk * exp(-off * off / 0.00006) * step(d, L) * pow(clamp(d / L, 0.0, 1.0), 1.2); } }`);
  };
  return uT;
}

export function buildDistrict(THREE, { seed = 1723 } = {}) {
  const group = new THREE.Group(); group.name = 'harbour';
  const rng = rng32(seed);
  const box = new THREE.BoxGeometry(1, 1, 1);
  const std = (color, o) => new THREE.MeshStandardMaterial({ color, ...o });
  const add = (geo, mat, x, y, z, sx = 1, sy = 1, sz = 1, ry = 0) => {
    if (mat.userData.tiled) scaleBoxUv(geo === box ? new THREE.BoxGeometry(1, 1, 1) : geo, sx, sy, sz);
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.rotation.y = ry;
    m.matrixAutoUpdate = false; m.updateMatrix(); group.add(m); return m;
  };
  const colliders = [];
  const collide = (cx, cy, cz, hx, hy, hz) => colliders.push({ type: 'box', center: [cx, cy, cz], half: [hx, hy, hz], rotY: 0 });
  const walkRects = [];

  const M = {
    paving: std(0x6b6a66, { roughness: 0.85 }),
    quay: std(0x3a4147, { roughness: 0.9 }),
    timber: std(0x4a3b2c, { roughness: 0.9 }),
    rail: std(0x17191c, { roughness: 0.6, metalness: 0.5 }),
    shore: std(0x2c3236, { roughness: 0.95 }),
    poleLamp: std(0x3a2008, { name: 'harbour.pole.lamp', emissive: 0xff9a2e, emissiveIntensity: 0.9 }),
    lamp: std(0x3a2f14, { emissive: 0xf5e67d, emissiveIntensity: 3 }),
  };

  // ---------- promenade + quay wall ----------
  add(box, M.paving, (BX0 + BX1) / 2, SW / 2, (QUAY_Z + PROM_Z1) / 2, BX1 - BX0, SW, PROM_Z1 - QUAY_Z);
  walkRects.push([BX0, BX1, QUAY_Z + 0.6, PROM_Z1, SW]);
  add(box, M.quay, (BX0 + BX1) / 2, -1.5, QUAY_Z + 0.5, BX1 - BX0, 3.3, 1);           // quay wall face into water
  // Railing along the quay edge, broken at the pier gangway and the landing stage beside it (place-harbourfront.js).
  const nx0 = PIERS.near[0], nx1 = LANDING_X1;
  for (const [a, b] of [[BX0, nx0], [nx1, BX1]]) {
    add(box, M.rail, (a + b) / 2, SW + 1.05, QUAY_Z + 0.3, b - a, 0.08, 0.08);
    const c = a === BX0 ? a : PIERS.near[1]; // the recorded walkers keep off the landing stage: it is not in their world
    collide((c + b) / 2, SW + 0.55, QUAY_Z + 0.3, (b - c) / 2, 0.55, 0.1);
  }
  for (let x = BX0; x <= BX1; x += 2) if (x < nx0 || x > nx1) add(box, M.rail, x, SW + 0.55, QUAY_Z + 0.3, 0.06, 1.1, 0.06);
  // Lamp posts every 16 m on the landward side of the promenade.
  for (let x = BX0 + 6; x < BX1; x += 16) {
    add(new THREE.CylinderGeometry(0.1, 0.12, 4.5, 8), M.rail, x, SW + 2.25, PROM_Z1 - 1.2);
    add(new THREE.SphereGeometry(0.25, 10, 8), M.lamp, x, SW + 4.6, PROM_Z1 - 1.2);
    collide(x, SW + 2.25, PROM_Z1 - 1.2, 0.15, 2.25, 0.15);
  }

  // Old timber signal mast on the promenade, seaward of the walkable: cross-arms, brace, lamp and stay wires. Tall
  // enough that its lamp hangs level with the lookout the opening shot films from.
  const POLE = [33.1, SW, QUAY_Z + 0.25];
  // Walking, the mast seen from its foot is a slim steel one: place-harbourfront-mast.js. The film keeps this one.
  if (WALKING) { const l = new THREE.PointLight(0xffa040, 6, 30, 1.8); l.name = 'harbour.pole.light'; l.position.set(33.1, 7.4, QUAY_Z + 1.1); group.add(l); collide(33.1, 4, QUAY_Z + 0.25, 0.36, 4, 0.36); }
  else {
    const HEAD = [POLE[0] + 0.62, 21.4, POLE[2] + 0.85], TOP = 27;
    const tarred = std(0x171310, { roughness: 0.95 }), strut = (x0, y0, x1, y1, z, t) => { const m = add(box, tarred, (x0 + x1) / 2, (y0 + y1) / 2, z, Math.hypot(x1 - x0, y1 - y0), t, t); m.rotation.z = Math.atan2(y1 - y0, x1 - x0); m.updateMatrix(); return m; };
    add(new THREE.CylinderGeometry(0.8, 0.94, TOP, 16), tarred, POLE[0], SW + TOP / 2, POLE[2]).name = 'harbour.pole';
    for (const y of [15.2, 18.4, 22.6]) add(new THREE.CylinderGeometry(0.93, 0.93, 0.22, 16), M.rail, POLE[0], y, POLE[2]);   // iron bands
    strut(POLE[0] - 3.6, 20.4, POLE[0] - 0.4, 23.6, POLE[2] + 0.6, 0.6); strut(POLE[0] - 7, 25.2, POLE[0] + 0.6, 26, POLE[2] + 0.7, 0.45);
    for (const [dx, y0, y1] of [[-20, 24.6, 16], [26, 25.2, 31], [26, 24.7, 29]]) { const w = strut(POLE[0], y0, POLE[0] + dx, y1, POLE[2], 0.05); w.name = 'harbour.pole.wire'; }
    add(box, M.rail, HEAD[0] - 0.1, HEAD[1] + 0.62, HEAD[2], 0.5, 0.1, 0.1);                       // lamp arm
    add(new THREE.CylinderGeometry(0.29, 0.25, 0.85, 12), M.poleLamp, ...HEAD).name = 'harbour.pole.lamp';
    add(new THREE.CylinderGeometry(0.14, 0.36, 0.2, 12), M.rail, HEAD[0], HEAD[1] + 0.5, HEAD[2]);
    const poleLight = new THREE.PointLight(0xffa040, 1.2, 6, 1.8); poleLight.name = 'harbour.pole.light';
    poleLight.position.set(HEAD[0] + 0.1, HEAD[1], HEAD[2] + 0.6); group.add(poleLight);
    collide(POLE[0], SW + TOP / 2, POLE[2], 0.8, TOP / 2, 0.8);
  }

  // ---------- piers (timber decks on piles, side rails) ----------
  for (const [name, [x0, x1, z0, z1]] of Object.entries(PIERS)) {
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0;
    // On film the near pier ends with the landing stage beside it: the outer deck is there for those who walk it.
    const head = name === 'near' && !WALKING ? -94 : z0;
    add(box, M.timber, cx, SW - 0.2, (head + z1) / 2, w, 0.4, z1 - head);
    for (let z = z0 + 2; z < z1; z += 6) if (z > head) for (const x of [x0 + 0.6, x1 - 0.6]) add(new THREE.CylinderGeometry(0.3, 0.3, 4, 8), M.timber, x, -2, z);
    for (const x of [x0 + 0.1, x1 - 0.1]) {
      add(box, M.rail, x, SW + 1.05, (head + z1) / 2, 0.08, 0.08, z1 - head);
      collide(x, SW + 0.55, cz, 0.1, 0.55, d / 2);
    }
    collide(cx, -2, cz, w / 2, 2 + SW, d / 2);       // deck + piles: hull/ped blocker
    if (name === 'near') walkRects.push([x0 + 0.3, x1 - 0.3, z0, QUAY_Z + 0.6, SW]);
  }

  // ---------- water: open grid, y displaced in update(t) ----------
  const WX0 = -760, WX1 = 760, WZ0 = -442, WZ1 = QUAY_Z;
  const waterGeo = SHADED ? seaGeometry(THREE, WX0, WX1, WZ0) : new THREE.PlaneGeometry(WX1 - WX0, WZ1 - WZ0, 120, 48);
  if (!SHADED) { waterGeo.rotateX(-Math.PI / 2); waterGeo.translate((WX0 + WX1) / 2, 0, (WZ0 + WZ1) / 2); }
  const ripple = rippleNormal(THREE); ripple.repeat.set(24, 8);   // 63 x 51 m tile
  const water = new THREE.Mesh(waterGeo, std(0x0b1218, {
    roughness: 0.16, metalness: 0.1, normalMap: ripple, normalScale: new THREE.Vector2(0.35, 0.35), emissive: 0x111b22,
  }));
  water.name = 'harbour.water'; group.add(water);
  const wpos = waterGeo.attributes.position;
  let beat = 0;
  // waveHeight() over the whole grid at once: the sine of a sum, so sines are only taken once for each row and column; slopes from the neighbours
  const NXW = 121, NZW = 49, W3 = [[0.18, 0.11, 0.07, 1.3, 0], [0.10, -0.05, 0.16, 1.9, 1.7], [0.05, 0.31, -0.23, 2.7, 0.4]], sinX = new Float64Array(3 * NXW), cosX = new Float64Array(3 * NXW);
  if (WALKING && !SHADED) W3.forEach(([, a], k) => { for (let i = 0; i < NXW; i++) { sinX[k * NXW + i] = Math.sin(a * wpos.getX(i)); cosX[k * NXW + i] = Math.cos(a * wpos.getX(i)); } });
  function waves(t) {
    const P = wpos.array, N = waterGeo.attributes.normal.array, sx = 2 * (WX1 - WX0) / (NXW - 1), sz = 2 * (WZ1 - WZ0) / (NZW - 1);
    for (let j = 0; j < NZW; j++) {
      const z = P[j * NXW * 3 + 2], u = Math.min(1, Math.max(0, (-130 - z) / 90)), calm = 0.35 + 0.65 * u * u * (3 - 2 * u);
      const p = 0.07 * z + 1.3 * t, q = 0.16 * z + 1.9 * t + 1.7, r = -0.23 * z + 2.7 * t + 0.4;
      const s0 = calm * 0.18 * Math.sin(p), c0 = calm * 0.18 * Math.cos(p), s1 = calm * 0.10 * Math.sin(q), c1 = calm * 0.10 * Math.cos(q), s2 = calm * 0.05 * Math.sin(r), c2 = calm * 0.05 * Math.cos(r);
      for (let i = 0; i < NXW; i++) P[(j * NXW + i) * 3 + 1] = sinX[i] * c0 + cosX[i] * s0 + sinX[NXW + i] * c1 + cosX[NXW + i] * s1 + sinX[2 * NXW + i] * c2 + cosX[2 * NXW + i] * s2;
    }
    for (let j = 0; j < NZW; j++) for (let i = 0; i < NXW; i++) {
      const o = (j * NXW + i) * 3, l = i ? 3 : 0, m = i < NXW - 1 ? 3 : 0, a = j ? NXW * 3 : 0, b = j < NZW - 1 ? NXW * 3 : 0;
      const nx = (P[o - l + 1] - P[o + m + 1]) / (l && m ? sx : sx / 2), nz = (P[o - a + 1] - P[o + b + 1]) / (a && b ? sz : sz / 2), k = 1 / Math.sqrt(nx * nx + 1 + nz * nz);
      N[o] = nx * k; N[o + 1] = k; N[o + 2] = nz * k;
    }
  }
  function update(t) {
    if (SHADED) { wheel.rotation.z = t * 0.05; glitterT.value = t; return; } // the waves are the shader's
    if (WALKING && (!water.visible || beat++ % 2)) { wheel.rotation.z = t * 0.05; glitterT.value = t; return; } // walking: no waves behind houses (walk-merge.js), else every other frame
    if (WALKING) { waves(t); wpos.needsUpdate = waterGeo.attributes.normal.needsUpdate = true; wheel.rotation.z = t * 0.05; glitterT.value = t; return; }
    for (let i = 0; i < wpos.count; i++) wpos.setY(i, waveHeight(wpos.getX(i), wpos.getZ(i), t));
    wpos.needsUpdate = true; waterGeo.computeVertexNormals();
    wheel.rotation.z = t * 0.05; glitterT.value = t;
  }

  // ---------- far shore: city, waterfront lights, hills (city.js) ----------
  const SKY_Z = SHORE_Z - 14;
  const city = buildCity(THREE, group, { seed, shoreZ: SHORE_Z });
  buildHills(THREE, group);
  const [ferX] = survey(567, 390, SHORE_Z - 2);
  const lamps = city.lights.map(([x, z, , rgb, p]) => { const c = new THREE.Color().setRGB(...rgb.map((v) => v / 255), THREE.SRGBColorSpace); return [x, z, c.r, c.g, c.b, p]; });
  const glitterT = addGlitter(THREE, water.material, lamps);
  water.userData.lamps = lamps.flat();

  // ---------- ferris wheel on far shore ----------
  const FER = [ferX, 16, SHORE_Z - 2];
  const fMat = std(0x30100f, { name: 'harbour.wheel', emissive: 0xff2420, emissiveIntensity: 0.95, roughness: 0.4, metalness: 0.3 });
  const ferris = new THREE.Group(); ferris.name = 'harbour.ferris'; ferris.position.set(...FER); group.add(ferris);
  const wheel = new THREE.Group(); ferris.add(wheel);
  const fR = 13;
  wheel.add(new THREE.Mesh(new THREE.TorusGeometry(fR, 0.34, 8, 64), fMat));
  for (let i = 0; i < 8; i++) { const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, fR * 2, 5), M.rail); sp.rotation.z = i * Math.PI / 8; wheel.add(sp); }
  for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, g = new THREE.Mesh(box, fMat); g.scale.set(0.9, 1.1, 0.9); g.position.set(Math.cos(a) * fR, Math.sin(a) * fR, 0); wheel.add(g); }
  wheel.add(new THREE.Mesh(new THREE.SphereGeometry(0.6, 10, 8), fMat));
  for (const s of [-1, 1]) { const leg = new THREE.Mesh(box, M.rail); leg.scale.set(0.35, 16, 0.35); leg.position.set(s * 3.5, -7.5, -1); leg.rotation.z = s * 0.22; ferris.add(leg); }

  if (SHADED) { // seen from the rail: a brighter shore, and water that moves and mirrors it
    for (const [k, v] of Object.entries({ flats: 1.4, homes: 1.1, bands: 1.45, glass: 1.25, crown: 0.9, shops: 2.4 })) city.material[k].emissiveIntensity = v;
    for (const [k, v] of Object.entries({ cool: 1.1, red: 2.2, trim: 0.5, amber: 7 })) city.glow[k].emissiveIntensity = v;
    fMat.emissiveIntensity = 2.6;
    const shore = cityNight(THREE, group, { ...city, seed, shoreZ: SHORE_Z, wheel: { at: FER, r: fR }, time: glitterT });
    water.material = walkWater(THREE, { ripple, time: glitterT, shoreZ: SHORE_Z, shore }); water.userData.moving = true; // moving: walk-merge.js leaves it whole
    group.add(seaWall(THREE, { time: glitterT, spans: [[BX0 - 30, nx0], [nx1, BX1 + 30]] }));
  }

  // ---------- walkable mesh (2 tris per rect, CCW from +y; same layout as crossing.js) ----------
  const positions = new Float32Array(walkRects.length * 12), indices = new Uint32Array(walkRects.length * 6);
  walkRects.forEach(([x0, x1, z0, z1, y], i) => {
    positions.set([x0, y, z0, x0, y, z1, x1, y, z1, x1, y, z0], i * 12);
    const v = i * 4; indices.set([v, v + 1, v + 2, v, v + 2, v + 3], i * 6);
  });
  const rectPoly = ([x0, x1, z0, z1]) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
  update(0);

  return {
    group,
    walkable: { positions, indices },
    lanes: [],
    tramTrack: null,
    crosswalks: [],
    signals: [],
    spawns: { pedestrians: walkRects.map(rectPoly), vehicles: [] },
    colliders,
    anchors: {
      'harbour.promenade': [20, SW, (QUAY_Z + PROM_Z1) / 2],
      'harbour.quay': [20, SW, QUAY_Z],
      'harbour.pole': POLE,
      'harbour.water': [0, 0, -250],
      'harbour.pier.near': [(PIERS.near[0] + PIERS.near[1]) / 2, SW, PIERS.near[2]],
      'harbour.pier.far': [(PIERS.far[0] + PIERS.far[1]) / 2, SW, PIERS.far[3]],
      'harbour.berth.A': [BERTHS.A.pos[0], 0, BERTHS.A.pos[1]],
      'harbour.berth.B': [BERTHS.B.pos[0], 0, BERTHS.B.pos[1]],
      'harbour.skyline': [0, 0, SKY_Z],
      'harbour.supertall': city.supertall,
      'harbour.ferris': FER,
    },
    update, // view-side: water waves + ferris rotation, closed-form in t (see MERGE.md)
  };
}
