// Shot 1 (0–6.267 s) night harbour — three.js scene module.
// Builder usage:
//   import { buildShot1 } from './shot1_harbour.js';
//   import * as THREE from 'three';
//   const shot1 = buildShot1(THREE);   // { scene, camera, update(t), refs }
//   render(shot1.scene, shot1.camera); per frame: shot1.update(t)
// THREE is injected (not imported) so this file syntax-checks standalone and
// the sandbox host stays free to pin/version three however it likes.
// update(t) is pure/deterministic: every transform, texture offset and opacity
// is a function of t only. No accumulated state, no clock reads inside.
// Spec: GraphicsDesignMuse §1 (screen-% anchors authoritative over metres).
// shortcut: fake streak reflections + fake DOF, upgrade to raytraced
// reflections/real DOF only on GPU

export const SHOT1_DURATION = 6.267;
export const SEED = 1723;

// Camera keys: [t, truckX m, pushIn m (toward scene), panRight deg, focalScale]
export const CAMERA_KEYS = [
  [0.0, 0.0, 0.0, 0.0, 1.0],
  [1.5, 1.8, 0.8, 0.35, 1.008],
  [2.0, 2.4, 1.0, 0.45, 1.011],
  [5.0, 6.0, 2.5, 1.1, 1.025],
  [6.267, 7.5, 3.0, 1.4, 1.03],
];

// Ferry screen-centre keys [t, u fraction of W]: 33% -> 40% -> 52% -> 57%
export const FERRY_U_KEYS = [
  [0.0, 0.33],
  [2.0, 0.4],
  [5.0, 0.52],
  [6.267, 0.57],
];

// Materials table (spec §1.2): albedo / roughness / metalness / emissive.
export const SHOT1_MATERIALS = {
  water: { albedo: '#273A4C', rough: 0.16, metal: 0.0, envIntensity: 0.7, note: 'patch to #364A48, animated ripple normal scale 0.35' },
  facade: { albedo: '#31383D', rough: 0.85, metal: 0.1, emissiveIntensity: 0.9, windowsLit: 0.28 },
  supertall: { albedo: '#647A84', rough: 0.55, metal: 0.25, emissiveIntensity: 1.3, windowsLit: 0.45, crown: '#EAF2F8 x2.0' },
  diagTower: { albedo: '#5A6E7A', rough: 0.6, metal: 0.2, emissiveIntensity: 0.7, brace: '#DDE6EA x1.3' },
  mountains: ['#5F7883', '#4A6473', '#3E5560'],
  mist: { albedo: '#8FA3AD', alpha: '0.30-0.45' },
  ferryHull: { albedo: '#375043', rough: 0.45, metal: 0.15, clearcoat: 0.3 },
  ferryDeck: { albedo: '#D8D5C4', rough: 0.6, metal: 0.05, roof: '#B9B4A4' },
  ferryWindows: { emissive: '#F2D492', emissiveIntensity: 2.2, rough: 0.3 },
  funnel: { albedo: '#14181A', rough: 0.5, metal: 0.1, star: '#F2F2EC' },
  pole: { albedo: '#17191C', rough: 0.7, metal: 0.3 },
  lamp: { core: '#F5E67D x4.0', halo: '#F5C65D alpha 0.6', light: '#FFC36B' },
  ferris: { emissive: '#C0272D', emissiveIntensity: 1.6, rough: 0.4, metal: 0.3 },
  sky: { top: '#26384B', horizon: '#566976' },
  clouds: { albedo: '#1E2C3E-#314457' },
};

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sampleKeys(keys, t, col) {
  if (t >= keys[keys.length - 1][0]) return keys[keys.length - 1][col];
  for (let i = 1; i !== keys.length; i++) {
    if (t >= keys[i][0]) continue;
    const a = keys[i - 1], b = keys[i];
    const f = (t - a[0]) / (b[0] - a[0]);
    return a[col] + (b[col] - a[col]) * f;
  }
  return keys[keys.length - 1][col];
}
function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}
function canvasTexture(THREE, canvas, srgb) {
  const tex = new THREE.CanvasTexture(canvas);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}
// Emissive window speckle: black bg, lit panes warm 60% / #C8A06A 30% / cool 10%.
function windowTexture(THREE, rng, litFraction) {
  const c = makeCanvas(128, 256);
  const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, 128, 256);
  const cols = 10, rows = 26, cw = 128 / cols, ch = 256 / rows;
  for (let r = 0; r !== rows; r++) for (let col = 0; col !== cols; col++) {
    if (rng() >= litFraction) continue;
    const p = rng();
    g.fillStyle = 0.6 >= p ? '#F2D492' : (0.9 >= p ? '#C8A06A' : '#E8EEF2');
    g.globalAlpha = 0.55 + rng() * 0.45;
    g.fillRect(col * cw + 1.5, r * ch + 2, cw - 3, ch - 4);
  }
  return canvasTexture(THREE, c, true);
}
function radialTexture(THREE, inner, outer) {
  const c = makeCanvas(128, 128);
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 2, 64, 64, 64);
  grad.addColorStop(0, inner); grad.addColorStop(1, outer);
  g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
  return canvasTexture(THREE, c, true);
}
function mistTexture(THREE) {
  const c = makeCanvas(64, 128);
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, 'rgba(143,163,173,0)');
  grad.addColorStop(0.35, 'rgba(143,163,173,0.85)');
  grad.addColorStop(0.65, 'rgba(143,163,173,0.85)');
  grad.addColorStop(1, 'rgba(143,163,173,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 64, 128);
  return canvasTexture(THREE, c, false);
}
// Fractal-ish storm clouds: layered soft blobs, dark slate range.
function cloudTexture(THREE, rng) {
  const c = makeCanvas(512, 256);
  const g = c.getContext('2d');
  g.clearRect(0, 0, 512, 256);
  for (let i = 0; i !== 260; i++) {
    const x = rng() * 512, y = rng() * 256, r = 18 + rng() * 70;
    const grad = g.createRadialGradient(x, y, 1, x, y, r);
    const dark = rng() > 0.5;
    grad.addColorStop(0, dark ? 'rgba(30,44,62,0.55)' : 'rgba(49,68,87,0.5)');
    grad.addColorStop(1, 'rgba(30,44,62,0)');
    g.fillStyle = grad;
    g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }
  return canvasTexture(THREE, c, true);
}
// Tileable height noise -> Sobel normal map (water ripple, animated by offset).
function normalTexture(THREE, rng) {
  const S = 256;
  const h = new Float32Array(S * S);
  for (let i = 0; i !== 900; i++) {
    const cx = rng() * S, cy = rng() * S, r = 4 + rng() * 20, amp = (rng() - 0.5) * 2;
    const R = Math.ceil(r);
    for (let y = -R; y !== R + 1; y++) for (let x = -R; x !== R + 1; x++) {
      const d2 = (x * x + y * y) / (r * r);
      if (d2 >= 1) continue;
      const px = ((Math.round(cx + x) % S) + S) % S;
      const py = ((Math.round(cy + y) % S) + S) % S;
      h[py * S + px] += amp * (1 - d2);
    }
  }
  const c = makeCanvas(S, S);
  const g = c.getContext('2d');
  const img = g.createImageData(S, S);
  const at = (x, y) => h[(((y % S) + S) % S) * S + (((x % S) + S) % S)];
  for (let y = 0; y !== S; y++) for (let x = 0; x !== S; x++) {
    const dx = at(x + 1, y) - at(x - 1, y);
    const dy = at(x, y + 1) - at(x, y - 1);
    const idx = (y * S + x) * 4;
    img.data[idx] = 128 + dx * 60;
    img.data[idx + 1] = 128 + dy * 60;
    img.data[idx + 2] = 255;
    img.data[idx + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return canvasTexture(THREE, c, false);
}
function streakTexture(THREE, rng, warm) {
  const c = makeCanvas(64, 256);
  const g = c.getContext('2d');
  g.clearRect(0, 0, 64, 256);
  for (let i = 0; i !== 90; i++) {
    const x = rng() * 64, y = rng() * 256, len = 6 + rng() * 34;
    g.fillStyle = warm ? 'rgba(242,212,146,0.5)' : 'rgba(200,220,235,0.4)';
    g.fillRect(x, y, 1 + rng() * 2, len);
  }
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(0,0,0,1)');
  g.globalCompositeOperation = 'destination-out';
  g.fillStyle = grad; g.fillRect(0, 0, 64, 256);
  return canvasTexture(THREE, c, true);
}
function foamTexture(THREE, rng) {
  const c = makeCanvas(256, 64);
  const g = c.getContext('2d');
  g.clearRect(0, 0, 256, 64);
  for (let i = 0; i !== 1400; i++) {
    g.fillStyle = 'rgba(235,242,245,' + (0.15 + rng() * 0.5).toFixed(2) + ')';
    g.fillRect(rng() * 256, rng() * 64, 1 + rng() * 3, 1 + rng() * 2);
  }
  return canvasTexture(THREE, c, false);
}
function starTexture(THREE) {
  const c = makeCanvas(128, 128);
  const g = c.getContext('2d');
  g.clearRect(0, 0, 128, 128);
  g.fillStyle = '#F2F2EC';
  g.beginPath();
  for (let i = 0; i !== 10; i++) {
    const r = i % 2 === 0 ? 52 : 22;
    const a = -Math.PI / 2 + i * Math.PI / 5;
    const x = 64 + Math.cos(a) * r, y = 64 + Math.sin(a) * r;
    if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
  }
  g.closePath(); g.fill();
  return canvasTexture(THREE, c, true);
}
function skyGradientTexture(THREE) {
  const c = makeCanvas(16, 256);
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#26384B');
  grad.addColorStop(0.62, '#3E5560');
  grad.addColorStop(1, '#566976');
  g.fillStyle = grad; g.fillRect(0, 0, 16, 256);
  return canvasTexture(THREE, c, true);
}
function envTexture(THREE, rng) {
  const c = makeCanvas(512, 256);
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#1E2C3E'); grad.addColorStop(0.52, '#566976');
  grad.addColorStop(0.58, '#273A4C'); grad.addColorStop(1, '#141E28');
  g.fillStyle = grad; g.fillRect(0, 0, 512, 256);
  for (let i = 0; i !== 90; i++) {
    g.fillStyle = rng() > 0.35 ? 'rgba(242,212,146,0.9)' : 'rgba(200,220,235,0.8)';
    g.fillRect(rng() * 512, 128 + rng() * 14, 2, 2);
  }
  const tex = canvasTexture(THREE, c, true);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  return tex;
}
// Camera frame at t=0. Pitch up is derived: waterline at D=400 reads v=62%
// and ferry hull base at D=100 reads v=82% -> tan(pitch)=0.027, camY=14.9 m.
const CAM_Y = 14.9;
const TAN_PITCH = 0.027;
const FOV_DEG = 30;
function screenPoint(THREE, u, v, depth) {
  const wVis = 1.072 * depth;
  const hVis = 0.536 * depth;
  const axisY = CAM_Y + depth * TAN_PITCH;
  return new THREE.Vector3((u - 0.5) * wVis, axisY + (0.5 - v) * hVis, -depth);
}
function planeAt(THREE, u, v, depth, wFrac, hFrac, material) {
  const p = screenPoint(THREE, u, v, depth);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(wFrac * 1.072 * depth, hFrac * 0.536 * depth), material);
  mesh.position.copy(p);
  return mesh;
}

export function buildShot1(THREE, opts) {
  const options = opts || {};
  const rng = mulberry32(SEED);
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x566976, 0.0018);
  scene.environment = envTexture(THREE, rng);

  const camera = new THREE.PerspectiveCamera(FOV_DEG, 2.0, 0.5, 2500);
  camera.rotation.order = 'YXZ';

  // Lighting rig (spec §1.3). No shadow lights in Shot 1 (overcast night).
  const key = new THREE.DirectionalLight(0x7a8fa8, 0.55);
  key.position.set(-60, 80, -40);
  scene.add(key);
  scene.add(new THREE.HemisphereLight(0x566976, 0x273a4c, 0.55));
  const rim = new THREE.DirectionalLight(0x9fb4c4, 0.3);
  rim.position.set(40, 60, -300);
  scene.add(rim);

  // Sky backdrop + storm cloud plane (drift in update via texture offset).
  const sky = planeAt(THREE, 0.5, 0.19, 900, 1.3, 0.55,
    new THREE.MeshBasicMaterial({ map: skyGradientTexture(THREE), fog: false }));
  scene.add(sky);
  const cloudTex = cloudTexture(THREE, rng);
  cloudTex.repeat.set(2, 1);
  const clouds = planeAt(THREE, 0.5, 0.14, 850, 1.35, 0.34,
    new THREE.MeshBasicMaterial({ map: cloudTex, transparent: true, depthWrite: false, fog: false }));
  scene.add(clouds);

  // Mist ridges: 3 seeded silhouette planes, far haziest. Unlit on purpose.
  const mistTex = mistTexture(THREE);
  const ridgeCols = ['#5F7883', '#4A6473', '#3E5560'];
  const ridgeDefs = [
    { depth: 620, vTop: 0.27, vVar: 0.05, seedOff: 0 },
    { depth: 540, vTop: 0.32, vVar: 0.055, seedOff: 40 },
    { depth: 470, vTop: 0.37, vVar: 0.05, seedOff: 90 },
  ];
  const mistBands = [];
  ridgeDefs.forEach((def, ri) => {
    const rr = mulberry32(SEED + def.seedOff);
    const w = 1.5 * 1.072 * def.depth;
    const shape = new THREE.Shape();
    const n = 42;
    for (let i = 0; i !== n + 1; i++) {
      const u = i / n;
      const v = def.vTop + (rr() - 0.5) * 2 * def.vVar + 0.03 * Math.sin(u * 9 + ri * 2);
      const p = screenPoint(THREE, 0.5 + (u - 0.5) * 1.5, v, def.depth);
      if (i === 0) shape.moveTo(p.x, p.y); else shape.lineTo(p.x, p.y);
    }
    shape.lineTo(w / 2, -10); shape.lineTo(-w / 2, -10); shape.closePath();
    const mat = new THREE.MeshBasicMaterial({ color: ridgeCols[ri] });
    const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape), mat);
    mesh.position.z = -def.depth;
    scene.add(mesh);
    // Feathered mist band just in front of each ridge.
    const bandMat = new THREE.MeshBasicMaterial({
      map: mistTex, transparent: true, depthWrite: false,
      opacity: 0.3 + ri * 0.07, color: 0x8fa3ad,
    });
    const band = planeAt(THREE, 0.5, def.vTop + 0.1, def.depth - 18, 1.4, 0.16, bandMat);
    scene.add(band);
    mistBands.push({ mat: bandMat, phase: ri * 1.7 });
  });
  // Low mist over skyline base (v 55-65%).
  const lowMistMat = new THREE.MeshBasicMaterial({
    map: mistTex, transparent: true, depthWrite: false, opacity: 0.42, color: 0x8fa3ad,
  });
  scene.add(planeAt(THREE, 0.5, 0.6, 360, 1.4, 0.12, lowMistMat));
  mistBands.push({ mat: lowMistMat, phase: 5.1 });
  // Skyline rows: seeded boxes, base at water (y=0), tops by screen anchor.
  const facadeMats = [];
  for (let i = 0; i !== 4; i++) {
    facadeMats.push(new THREE.MeshStandardMaterial({
      color: 0x31383d, roughness: 0.85, metalness: 0.1,
      emissive: 0xffffff, emissiveMap: windowTexture(THREE, rng, 0.28),
      emissiveIntensity: 0.9,
    }));
  }
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  function building(u, topV, depth, wFrac, mat, depthScale) {
    const wVis = 1.072 * depth;
    const topY = screenPoint(THREE, u, topV, depth).y;
    const h = Math.max(2, topY);
    const m = new THREE.Mesh(boxGeo, mat);
    m.scale.set(wFrac * wVis, h, (depthScale || 0.06) * depth);
    const cx = (u - 0.5) * wVis;
    m.position.set(cx, h / 2, -depth);
    scene.add(m);
    return m;
  }
  const srng = mulberry32(SEED + 7);
  // Back row (430 m, tops v 38-52%) then front row (380-400 m, tops v 42-55%).
  let u = -0.04;
  while (0.96 >= u) {
    const wFrac = 0.02 + srng() * 0.03;
    building(u + wFrac / 2, 0.38 + srng() * 0.14, 430, wFrac, facadeMats[Math.floor(srng() * 4)], 0.08);
    u += wFrac + 0.003;
  }
  u = -0.04;
  while (0.97 >= u) {
    const wFrac = 0.02 + srng() * 0.03;
    const uc = u + wFrac / 2;
    // Keep gaps where the hero towers and ferris wheel sit.
    const inSuper = uc >= 0.23 && 0.3 >= uc;
    const inDiag = uc >= 0.72 && 0.79 >= uc;
    const inFerris = uc >= 0.415 && 0.465 >= uc;
    if (!inSuper && !inDiag && !inFerris) {
      building(uc, 0.42 + srng() * 0.13, 380 + srng() * 20, wFrac, facadeMats[Math.floor(srng() * 4)], 0.06);
    }
    u += wFrac + 0.002;
  }

  // Supertall hero tower: x 24-29%, y 11-60% at D=395. Bright lattice facade.
  const superMat = new THREE.MeshStandardMaterial({
    color: 0x647a84, roughness: 0.55, metalness: 0.25,
    emissive: 0xffffff, emissiveMap: windowTexture(THREE, rng, 0.45),
    emissiveIntensity: 1.3,
  });
  const supertall = building(0.265, 0.11, 395, 0.05, superMat, 0.05);
  const superTopY = supertall.scale.y;
  const crownMat = new THREE.MeshStandardMaterial({
    color: 0x2a363e, emissive: 0xeaf2f8, emissiveIntensity: 2.0, roughness: 0.4,
  });
  const crown = new THREE.Mesh(boxGeo, crownMat);
  crown.scale.set(supertall.scale.x * 0.92, 3.2, supertall.scale.z * 0.9);
  crown.position.set(supertall.position.x, superTopY + 1.2, supertall.position.z);
  scene.add(crown);
  const edgeMat = new THREE.MeshStandardMaterial({
    color: 0x22303a, emissive: 0xdde6ea, emissiveIntensity: 0.9, roughness: 0.5,
  });
  [-0.48, 0.48].forEach((fx) => {
    const strip = new THREE.Mesh(boxGeo, edgeMat);
    strip.scale.set(0.7, superTopY, 0.7);
    strip.position.set(supertall.position.x + fx * supertall.scale.x, superTopY / 2, supertall.position.z + supertall.scale.z / 2 + 0.4);
    scene.add(strip);
  });

  // Triangular (diag-X) hero tower: x 73-78%, y 30-60% at D=395.
  const diagMat = new THREE.MeshStandardMaterial({
    color: 0x5a6e7a, roughness: 0.6, metalness: 0.2,
    emissive: 0xffffff, emissiveMap: windowTexture(THREE, rng, 0.18),
    emissiveIntensity: 0.7,
  });
  const diagTower = building(0.755, 0.3, 395, 0.05, diagMat, 0.05);
  const diagH = diagTower.scale.y;
  const diagW = diagTower.scale.x;
  const braceMat = new THREE.MeshStandardMaterial({
    color: 0x1c262e, emissive: 0xdde6ea, emissiveIntensity: 1.3, roughness: 0.4, metalness: 0.2,
  });
  const braceLen = Math.sqrt(diagW * diagW + diagH * diagH);
  const braceAng = Math.atan2(diagH, diagW);
  [braceAng, -braceAng].forEach((ang, bi) => {
    for (let k = 0; k !== 3; k++) {
      const f = 0.25 + k * 0.25;
      const brace = new THREE.Mesh(boxGeo, braceMat);
      brace.scale.set(braceLen * 0.55, 0.85, 0.5);
      brace.position.set(
        diagTower.position.x,
        diagH * f,
        diagTower.position.z + diagTower.scale.z / 2 + 0.5,
      );
      brace.rotation.z = ang + (bi === 0 ? 0 : Math.PI);
      if (bi === 1) brace.rotation.z = -ang;
      scene.add(brace);
    }
  });

  // Red Ferris wheel: centre x 44%, y 60%, diameter 5%W at D=380. Only red.
  const ferrisPos = screenPoint(THREE, 0.44, 0.6, 380);
  const ferrisR = 0.05 * 1.072 * 380 / 2;
  const ferris = new THREE.Group();
  ferris.position.copy(ferrisPos);
  const ferrisMat = new THREE.MeshStandardMaterial({
    color: 0x30100f, emissive: 0xc0272d, emissiveIntensity: 1.6, roughness: 0.4, metalness: 0.3,
  });
  const rimMesh = new THREE.Mesh(new THREE.TorusGeometry(ferrisR, 0.35, 8, 48), ferrisMat);
  ferris.add(rimMesh);
  for (let i = 0; i !== 8; i++) {
    const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, ferrisR * 2, 5), ferrisMat);
    spoke.rotation.z = i * Math.PI / 8;
    ferris.add(spoke);
  }
  const hub = new THREE.Mesh(new THREE.SphereGeometry(0.9, 10, 8), ferrisMat);
  ferris.add(hub);
  const ferrisGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: radialTexture(THREE, 'rgba(255,60,55,0.85)', 'rgba(192,39,45,0)'),
    transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  ferrisGlow.scale.set(ferrisR * 1.5, ferrisR * 1.5, 1);
  ferris.add(ferrisGlow);
  scene.add(ferris);
  // Water: dark dielectric, animated ripple normal, streak reflections.
  const rippleTex = normalTexture(THREE, rng);
  rippleTex.repeat.set(36, 18);
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x273a4c, roughness: 0.16, metalness: 0.0,
    normalMap: rippleTex, normalScale: new THREE.Vector2(0.35, 0.35),
    envMapIntensity: 0.7,
  });
  const water = new THREE.Mesh(new THREE.PlaneGeometry(1100, 520), waterMat);
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, 0, -190);
  scene.add(water);

  // Fake reflection streaks: additive planes lying on water under skyline
  // lights, elongated toward camera. Shimmer phase per material in update.
  const streakMats = [];
  const streakWarm = streakTexture(THREE, rng, true);
  const streakCool = streakTexture(THREE, rng, false);
  for (let i = 0; i !== 3; i++) {
    streakMats.push(new THREE.MeshBasicMaterial({
      map: i === 1 ? streakCool : streakWarm, transparent: true, opacity: 0.35,
      depthWrite: false, blending: THREE.AdditiveBlending,
    }));
  }
  const wrng = mulberry32(SEED + 31);
  for (let i = 0; i !== 26; i++) {
    const u = wrng() * 0.96 + 0.02;
    const depth = 150 + wrng() * 200;
    const len = 14 + wrng() * 30;
    const streak = new THREE.Mesh(new THREE.PlaneGeometry(1.2 + wrng() * 2.4, len), streakMats[i % 3]);
    streak.rotation.x = -Math.PI / 2;
    const p = screenPoint(THREE, u, 0.66, depth);
    streak.position.set(p.x, 0.06 + (i % 5) * 0.01, -depth + len / 3);
    scene.add(streak);
  }

  // Distant boats: dim hulls. Right boat static; left barge fades in at t>=4.
  const boatMat = new THREE.MeshStandardMaterial({ color: 0x1e2a33, roughness: 0.7, metalness: 0.1 });
  const boatWinMat = new THREE.MeshStandardMaterial({
    color: 0x111111, emissive: 0xf2d492, emissiveIntensity: 0.8, roughness: 0.4,
  });
  function distantBoat(u, depth, lenFrac, mat) {
    const g = new THREE.Group();
    const hullP = screenPoint(THREE, u, 0.68, depth);
    const len = lenFrac * 1.072 * depth;
    const hull = new THREE.Mesh(boxGeo, mat || boatMat);
    hull.scale.set(len, len * 0.14, len * 0.22);
    hull.position.set(0, hull.scale.y / 2, 0);
    g.add(hull);
    const deck = new THREE.Mesh(boxGeo, mat || boatMat);
    deck.scale.set(len * 0.55, len * 0.1, len * 0.16);
    deck.position.set(-len * 0.05, hull.scale.y + deck.scale.y / 2, 0);
    g.add(deck);
    const wins = new THREE.Mesh(boxGeo, boatWinMat);
    wins.scale.set(len * 0.5, len * 0.045, 0.15);
    wins.position.set(-len * 0.05, hull.scale.y + deck.scale.y * 0.55, len * 0.085);
    g.add(wins);
    g.position.set(hullP.x, 0, -depth);
    scene.add(g);
    return g;
  }
  distantBoat(0.89, 275, 0.08);
  const barge = distantBoat(0.135, 285, 0.07);
  barge.traverse((o) => { if (o.material) { o.material = (o.material).clone(); o.material.transparent = true; } });
  // Ferry (hero): D~100 m, length 22%W (~23.6 m), height 13%H (~7 m), bow +X.
  const ferry = new THREE.Group();
  const ferryLen = 23.6;
  const hullMat = new THREE.MeshPhysicalMaterial({
    color: 0x375043, roughness: 0.45, metalness: 0.15, clearcoat: 0.3, clearcoatRoughness: 0.5,
  });
  const hullShape = new THREE.Shape();
  hullShape.moveTo(-ferryLen / 2, 0.35);
  hullShape.lineTo(-ferryLen / 2 + 1.2, 2.1);
  hullShape.lineTo(ferryLen / 2 - 3.2, 2.1);
  hullShape.lineTo(ferryLen / 2, 1.25);
  hullShape.lineTo(ferryLen / 2 - 1.6, 0.3);
  hullShape.lineTo(-ferryLen / 2 + 1.5, 0.22);
  hullShape.closePath();
  const hullGeo = new THREE.ExtrudeGeometry(hullShape, { depth: 4.2, bevelEnabled: false });
  hullGeo.translate(0, 0, -2.1);
  ferry.add(new THREE.Mesh(hullGeo, hullMat));

  const deckMat = new THREE.MeshStandardMaterial({ color: 0xd8d5c4, roughness: 0.6, metalness: 0.05 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xb9b4a4, roughness: 0.65, metalness: 0.05 });
  const darkBandMat = new THREE.MeshStandardMaterial({ color: 0x23282a, roughness: 0.7, metalness: 0.05 });
  function deckBox(len, y0, y1, mat) {
    const m = new THREE.Mesh(boxGeo, mat || deckMat);
    m.scale.set(len, y1 - y0, 3.9);
    m.position.set(0, (y0 + y1) / 2, 0);
    ferry.add(m);
    return m;
  }
  deckBox(19.5, 2.1, 4.1);
  deckBox(19.9, 2.02, 2.28, darkBandMat);
  deckBox(16.5, 4.1, 5.85);
  deckBox(16.9, 4.02, 4.26, darkBandMat);
  deckBox(17.1, 5.85, 6.12, roofMat);

  const winMat = new THREE.MeshStandardMaterial({
    color: 0x201a10, emissive: 0xf2d492, emissiveIntensity: 2.2, roughness: 0.3,
  });
  function windowRow(y, len, count) {
    const paneGeo = new THREE.PlaneGeometry(0.95, 0.62);
    for (let i = 0; i !== count; i++) {
      const x = -len / 2 + (i + 0.5) * (len / count);
      const p = new THREE.Mesh(paneGeo, winMat);
      p.position.set(x, y, 1.96);
      ferry.add(p);
      const p2 = new THREE.Mesh(paneGeo, winMat);
      p2.position.set(x, y, -1.96);
      p2.rotation.y = Math.PI;
      ferry.add(p2);
    }
    // Warm glow strip along the cabin (fake bloom, additive).
    const strip = new THREE.Mesh(
      new THREE.PlaneGeometry(len, 1.5),
      new THREE.MeshBasicMaterial({
        map: radialTexture(THREE, 'rgba(255,214,150,0.55)', 'rgba(255,214,150,0)'),
        transparent: true, opacity: 0.25, depthWrite: false, blending: THREE.AdditiveBlending,
      }),
    );
    strip.position.set(0, y, 2.05);
    ferry.add(strip);
  }
  windowRow(3.05, 18.4, 13);
  windowRow(4.95, 15.4, 11);

  const funnelMat = new THREE.MeshStandardMaterial({ color: 0x14181a, roughness: 0.5, metalness: 0.1 });
  const funnel = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.3, 2.3, 14), funnelMat);
  funnel.position.set(-4.4, 6.9, 0);
  ferry.add(funnel);
  const starTex = starTexture(THREE);
  [2.02, -2.02].forEach((z) => {
    const star = new THREE.Mesh(
      new THREE.PlaneGeometry(1.7, 1.7),
      new THREE.MeshBasicMaterial({ map: starTex, transparent: true }),
    );
    star.position.set(-4.4, 7.0, z);
    if (0 > z) star.rotation.y = Math.PI;
    ferry.add(star);
  });
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.4, 6), funnelMat);
  mast.position.set(7.6, 7.0, 0);
  ferry.add(mast);
  const nameplate = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.5),
    new THREE.MeshStandardMaterial({ color: 0xe8e6da, roughness: 0.5 }));
  nameplate.position.set(5.5, 1.65, 2.11);
  ferry.add(nameplate);
  const ferryLight = new THREE.PointLight(0xffd9a0, 0.8, 20, 1.6);
  ferryLight.position.set(0, 4.2, 3.2);
  ferry.add(ferryLight);
  scene.add(ferry);

  // Ferry reflection smear + wake (scene-level so bob does not tilt them).
  const ferryReflMat = new THREE.MeshBasicMaterial({
    map: streakTexture(THREE, rng, true), transparent: true, opacity: 0.5,
    depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const ferryRefl = new THREE.Mesh(new THREE.PlaneGeometry(ferryLen, 5), ferryReflMat);
  ferryRefl.rotation.x = -Math.PI / 2;
  ferryRefl.renderOrder = 2;
  scene.add(ferryRefl);
  const wakeTex = foamTexture(THREE, rng);
  wakeTex.repeat.set(2, 1);
  const wakeGeo = new THREE.PlaneGeometry(18, 3.6);
  wakeGeo.translate(-9, 0, 0);
  const wake = new THREE.Mesh(wakeGeo, new THREE.MeshBasicMaterial({
    map: wakeTex, transparent: true, opacity: 0.55, depthWrite: false,
  }));
  wake.rotation.x = -Math.PI / 2;
  wake.position.y = 0.1;
  wake.renderOrder = 3;
  scene.add(wake);
  const churn = new THREE.Mesh(new THREE.CircleGeometry(1.7, 18), new THREE.MeshBasicMaterial({
    map: radialTexture(THREE, 'rgba(240,246,248,0.9)', 'rgba(240,246,248,0)'),
    transparent: true, opacity: 0.6, depthWrite: false,
  }));
  churn.rotation.x = -Math.PI / 2;
  churn.scale.set(1.5, 0.8, 1);
  churn.position.y = 0.12;
  churn.renderOrder = 3;
  scene.add(churn);
  // Foreground pole + lamp: D~12 m, shaft x 11-15% at t=0, lamp (16%, 38%).
  // Camera truck (lateral) exits it: gone by t=2 (enforced in update).
  const poleGroup = new THREE.Group();
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x17191c, roughness: 0.7, metalness: 0.3 });
  const poleX = (0.13 - 0.5) * 1.072 * 12;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.3, 21, 10), poleMat);
  shaft.position.set(poleX, 9.5, -12);
  poleGroup.add(shaft);
  const crossarm = new THREE.Mesh(boxGeo, poleMat);
  crossarm.scale.set(2.4, 0.22, 0.22);
  crossarm.position.set(poleX + 0.5, 17.6, -12);
  poleGroup.add(crossarm);
  function strutBetween(a, b, r) {
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 8), poleMat);
    m.position.copy(a).addScaledVector(dir, 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    return m;
  }
  poleGroup.add(strutBetween(
    new THREE.Vector3(poleX - 3.4, 20.5, -12),
    new THREE.Vector3(poleX, 17.8, -12), 0.11));
  const lampPos = screenPoint(THREE, 0.16, 0.38, 12);
  poleGroup.add(strutBetween(
    new THREE.Vector3(poleX, 16.7, -12), new THREE.Vector3(lampPos.x, lampPos.y + 0.55, -12), 0.07));
  const lampCore = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0x332a10, emissive: 0xf5e67d, emissiveIntensity: 4.0 }),
  );
  lampCore.position.copy(lampPos);
  poleGroup.add(lampCore);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: radialTexture(THREE, 'rgba(245,198,93,0.9)', 'rgba(245,198,93,0)'),
    transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  halo.scale.set(0.8, 0.8, 1);
  halo.position.copy(lampPos);
  poleGroup.add(halo);
  const lampLight = new THREE.PointLight(0xffc36b, 1.2, 15, 1.8);
  lampLight.position.copy(lampPos);
  poleGroup.add(lampLight);
  scene.add(poleGroup);

  const mistBase = mistBands.map((b) => b.mat.opacity);
  const bargeMats = [];
  barge.traverse((o) => { if (o.material && !bargeMats.includes(o.material)) bargeMats.push(o.material); });
  const PITCH = Math.atan(TAN_PITCH);
  const DEG = Math.PI / 180;

  // Pure function of t (s, 0..6.267): no accumulated state. Clamps outside.
  function update(t) {
    const tt = Math.min(SHOT1_DURATION, Math.max(0, t || 0));
    const truck = sampleKeys(CAMERA_KEYS, tt, 1);
    const push = sampleKeys(CAMERA_KEYS, tt, 2);
    const panDeg = sampleKeys(CAMERA_KEYS, tt, 3);
    const focal = sampleKeys(CAMERA_KEYS, tt, 4);
    camera.position.set(truck, CAM_Y, -push);
    camera.rotation.set(PITCH, -panDeg * DEG, 0);
    camera.fov = 2 * Math.atan(Math.tan(FOV_DEG * DEG / 2) / focal) / DEG;
    camera.updateProjectionMatrix();

    // Ferry: screen-u keys converted to world at its depth (D~100 m).
    const uFerry = sampleKeys(FERRY_U_KEYS, tt, 1);
    const depthFerry = 100 - push;
    const panRad = panDeg * DEG;
    const ferryX = truck + depthFerry * Math.tan(panRad) + (uFerry - 0.5) * 1.072 * depthFerry;
    const bob = Math.sin(tt * (2 * Math.PI / 1.2)) * 0.15;
    ferry.position.set(ferryX, bob, -100);
    ferry.rotation.set(
      Math.sin(tt * (2 * Math.PI / 1.2) + 0.7) * 0.4 * DEG,
      0,
      Math.sin(tt * (2 * Math.PI / 1.7) + 1.3) * 0.3 * DEG,
    );

    // Wake grows 0 -> 18 m behind stern (geometry anchored at stern edge).
    const sternX = ferryX - ferryLen / 2;
    wake.position.set(sternX, 0.1, -100);
    wake.scale.x = Math.max(0.02, tt / SHOT1_DURATION);
    wakeTex.offset.set(-tt * 0.12, 0);
    churn.position.set(sternX, 0.12, -100);
    ferryRefl.position.set(ferryX, 0.07, -97.4);
    ferryReflMat.map.offset.set(0, tt * 0.04);

    // Atmosphere + water shimmer, all phase-driven by t.
    rippleTex.offset.set(tt * 0.008, tt * 0.0025);
    cloudTex.offset.set(tt * 0.0015, 0);
    mistBands.forEach((b, i) => {
      b.mat.opacity = mistBase[i] * (0.9 + 0.1 * Math.sin(tt * 0.3 + b.phase));
    });
    streakMats.forEach((m, i) => {
      m.opacity = 0.35 * (0.82 + 0.18 * Math.sin(tt * 1.7 + i * 2.1));
    });
    ferris.rotation.z = -tt * 0.5 * DEG;
    const bargeOp = Math.min(1, Math.max(0, (tt - 3.6) / 0.8));
    bargeMats.forEach((m) => { m.opacity = bargeOp; });
    poleGroup.visible = 2 > tt;
  }

  update(0);
  return {
    scene, camera, update,
    duration: SHOT1_DURATION,
    refs: {
      ferry, poleGroup, ferris, water, wake, clouds,
      ferryReflection: ferryRefl, supertall, diagTower,
    },
  };
}