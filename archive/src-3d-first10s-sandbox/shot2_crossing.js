// Shot 2 (6.267-10s): top-down wet crosswalk, tracked pull-up camera.
// Adoptable standalone: buildShot2(THREE, opts) -> { group, update(t, camera?), ... }
// World: X east, Y-north/Z-up in spec -> three.js x=X, y=up, z=-north (south=+z).
// shortcut: fake streak reflections + fake DOF, upgrade to raytraced reflections/real DOF only on GPU
// shortcut: seeded crowd positions are approximations (source crowd not frame-tracked); count/colour at 9.9s is the check.

export const SHOT2_T0 = 6.267;
export const SHOT2_T1 = 10.0;
export const SEED = 1723;

// Exact hero keyframe table (spec §2.1): t, hero Ø %W, centre screen % (x,y from top-left), slant dist m, height m.
export const HERO_KEYS = [
  { t: 6.267, dia: 0.460, cx: 0.440, cy: 0.570, dist: 2.33, height: 2.3 },
  { t: 7.000, dia: 0.400, cx: 0.430, cy: 0.520, dist: 2.68, height: 2.6 },
  { t: 8.000, dia: 0.250, cx: 0.460, cy: 0.550, dist: 4.29, height: 4.2 },
  { t: 9.000, dia: 0.160, cx: 0.470, cy: 0.550, dist: 6.70, height: 6.6 },
  { t: 9.900, dia: 0.130, cx: 0.480, cy: 0.550, dist: 8.25, height: 8.1 },
  { t: 10.000, dia: 0.125, cx: 0.485, cy: 0.550, dist: 8.58, height: 8.5 },
];

const CROSS = { x: Math.sin(0.384), n: Math.cos(0.384) }; // 22deg east of north
const HERO_V = 0.58; // m/s
const HERO_START = { x: 0, n: 0 }; // world (east, north) at t=SHOT2_T0
const CANOPY_R = 0.575;
const CROWD_PALETTE = [
  // 19-slot pattern repeated/shuffled seeded; proportions must yield ~19 visible at 9.9s
  '#AC9F84', '#AC9F84', '#AC9F84',
  '#444A4B', '#4E5A60', '#5A6A72', '#444A4B', '#525E66', '#5A6A72',
  '#24262A', '#33383C', '#24262A', '#33383C',
  '#6B4A57', '#4E6A6B', '#4E6A6B', '#3D3523', '#3D3523', '#5F7484',
];

function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const lerp = (a, b, f) => a + (b - a) * f;
const smooth = (a, b, t) => { const f = clamp01((t - a) / (b - a)); return f * f * (3 - 2 * f); };

// Linear-in-distance interpolation between hero keys (spec §2.1).
export function heroKeyAt(t) {
  const tt = Math.min(SHOT2_T1, Math.max(SHOT2_T0, t));
  let i = 0;
  while (HERO_KEYS[i + 1] && tt > HERO_KEYS[i + 1].t) i++;
  const a = HERO_KEYS[i], b = HERO_KEYS[i + 1] || a, f = b.t > a.t ? (tt - a.t) / (b.t - a.t) : 0;
  return { t: tt, dia: lerp(a.dia, b.dia, f), cx: lerp(a.cx, b.cx, f), cy: lerp(a.cy, b.cy, f), dist: lerp(a.dist, b.dist, f), height: lerp(a.height, b.height, f) };
}

export function heroPosAt(t) {
  const dt = Math.min(SHOT2_T1, Math.max(SHOT2_T0, t)) - SHOT2_T0;
  return { x: HERO_START.x + CROSS.x * HERO_V * dt, n: HERO_START.n + CROSS.n * HERO_V * dt, dt };
}

// Camera: 80deg down (10deg off vertical), south of lookAt. lookAt solved so hero
// projects to the keyed (cx,cy): lookX = heroX-(cx-.5)*Wvis, lookN = heroN+(cy-.5)*HvisGround.
export function cameraStateAt(t) {
  const k = heroKeyAt(t), h = heroPosAt(t);
  const dist = k.dist, tilt = 0.174533; // 10deg
  const wVis = 1.072 * dist, hVis = 0.536 * dist / Math.cos(tilt);
  const look = { x: h.x - (k.cx - 0.5) * wVis, n: h.n + (k.cy - 0.5) * hVis };
  // three.js: north = -z, so camera sits south (+z) and up from lookAt
  const pos = { x: look.x, y: dist * Math.cos(tilt), z: -look.n + dist * Math.sin(tilt) };
  const look3 = { x: look.x, y: 0.95, z: -look.n };
  return { ...k, dist, hero: h, look, pos, look3, diaFrac: CANOPY_R * 2 / wVis };
}

function canvasTex(THREE, w, h, draw, opts = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = opts.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  if (opts.repeat) tex.repeat.set(opts.repeat[0], opts.repeat[1]);
  tex.anisotropy = 4;
  return tex;
}

export function buildShot2(THREE, opts = {}) {
  const rand = mulberry(opts.seed ?? SEED);
  const group = new THREE.Group(); group.name = 'shot2';
  const camera = opts.camera || null;

  // Environment: procedural equirect (dark blue-grey top, warm amber blob low-left = streetlight)
  const envTex = canvasTex(THREE, 512, 256, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#1c2836'); grad.addColorStop(0.55, '#334555'); grad.addColorStop(1, '#18222c');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
    const blob = g.createRadialGradient(w * 0.22, h * 0.62, 4, w * 0.22, h * 0.62, 90);
    blob.addColorStop(0, 'rgba(240,186,123,0.95)'); blob.addColorStop(1, 'rgba(240,186,123,0)');
    g.fillStyle = blob; g.fillRect(0, 0, w, h);
  });
  envTex.mapping = THREE.EquirectangularReflectionMapping;

  // --- Wet asphalt: albedo #232E38 variation #18222C-#2E3B47, roughness puddles 0.05 / worn 0.6, speckle bump
  const noiseDraw = (base, lo, hi, roughMode) => (g, w, h) => {
    const r = mulberry(99);
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    Array.from({ length: 2600 }).forEach(() => {
      g.fillStyle = r() > 0.5 ? lo : hi; g.globalAlpha = 0.05 + r() * 0.16;
      const s = 2 + r() * 26; g.fillRect(r() * w, r() * h, s, s * (0.3 + r()));
    });
    g.globalAlpha = 1;
    if (roughMode) { // dark = smooth puddle patches, light = worn rough highlights
      Array.from({ length: 26 }).forEach(() => {
        g.fillStyle = r() > 0.45 ? '#0d0d0d' : '#999999'; g.globalAlpha = 0.5 + r() * 0.4;
        g.beginPath(); g.ellipse(r() * w, r() * h, 20 + r() * 110, 12 + r() * 55, r() * 3.2, 0, 6.3); g.fill();
      });
      g.globalAlpha = 1;
    }
    Array.from({ length: 9000 }).forEach(() => { // speckle (bump on colour pass too)
      g.fillStyle = r() > 0.5 ? '#ffffff' : '#000000'; g.globalAlpha = 0.05 + r() * 0.12;
      g.fillRect(r() * w, r() * h, 1.4, 1.4);
    });
    g.globalAlpha = 1;
  };
  const asphaltTex = canvasTex(THREE, 1024, 1024, noiseDraw('#232E38', '#18222C', '#2E3B47', false), { repeat: [4, 2] });
  const roughTex = canvasTex(THREE, 1024, 1024, noiseDraw('#616161', '#333333', '#999999', true), { repeat: [4, 2], linear: true });
  const groundMat = new THREE.MeshStandardMaterial({
    map: asphaltTex, roughnessMap: roughTex, bumpMap: asphaltTex, bumpScale: 0.15,
    roughness: 0.38, metalness: 0.0, envMapIntensity: 0.7,
  });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(26, 14), groundMat);
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; group.add(ground);

  // Puddles: ~14 flattened organic blobs 0.006m up, rough 0.05; warm left (#6B543A), cool right (#2E3B47)
  const puddleTex = canvasTex(THREE, 256, 256, (g, w, h) => {
    const r = mulberry(7); g.clearRect(0, 0, w, h); g.fillStyle = '#ffffff';
    g.beginPath();
    Array.from({ length: 18 }).forEach((_, i) => {
      const a = (i / 18) * Math.PI * 2, rad = 92 * (0.62 + r() * 0.45);
      const x = 128 + Math.cos(a) * rad, y = 128 + Math.sin(a) * rad;
      if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
    });
    g.closePath(); g.fill();
  });
  const puddleMatL = new THREE.MeshStandardMaterial({ color: '#6B543A', roughness: 0.05, metalness: 0, envMapIntensity: 1.1, transparent: true, alphaMap: puddleTex, depthWrite: false });
  const puddleMatR = new THREE.MeshStandardMaterial({ color: '#2E3B47', roughness: 0.05, metalness: 0, envMapIntensity: 1.1, transparent: true, alphaMap: puddleTex, depthWrite: false });
  Array.from({ length: 14 }).forEach((_, i) => {
    const big = i === 0 || i === 1;
    const m = new THREE.Mesh(new THREE.CircleGeometry(big ? 1.5 : 0.35 + rand() * 0.75, 24), i === 0 || i === 1 || rand() > 0.7 ? puddleMatL : puddleMatR);
    m.rotation.x = -Math.PI / 2; m.rotation.z = rand() * 6.3;
    m.position.set(-6 + rand() * 12, 0.006, -3.5 + rand() * 7); // x east, z=-north
    if (i === 0) m.position.set(-3.4, 0.006, 1.2); if (i === 1) m.position.set(-2.2, 0.006, -2.4);
    m.scale.set(1, 0.55 + rand() * 0.3, 1); m.receiveShadow = true; group.add(m);
  });

  // Zebra stripes: long axis 22deg from vertical (top-right -> bottom-left), pitch 1.42m, width 0.80m, gap 0.62m
  // Gradient #6B5E34 -> #8A7A3F, worn feathered edges + dark speckle holes, roughness 0.30 wet.
  const stripeTex = canvasTex(THREE, 256, 512, (g, w, h) => {
    const r = mulberry(31);
    const grad = g.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, '#6B5E34'); grad.addColorStop(0.55, '#7D6D3A'); grad.addColorStop(1, '#8A7A3F');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
    Array.from({ length: 1400 }).forEach(() => { // worn speckle holes
      g.fillStyle = '#232E38'; g.globalAlpha = 0.12 + r() * 0.5;
      g.fillRect(r() * w, r() * h, 1 + r() * 4, 1 + r() * 3);
    });
    g.globalAlpha = 1;
    const edge = g.createLinearGradient(0, 0, w, 0); // feather both edges
    edge.addColorStop(0, 'rgba(0,0,0,1)'); edge.addColorStop(0.12, 'rgba(0,0,0,0)');
    edge.addColorStop(0.88, 'rgba(0,0,0,0)'); edge.addColorStop(1, 'rgba(0,0,0,1)');
    g.globalCompositeOperation = 'destination-out'; g.fillStyle = edge; g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'source-over';
  }, { repeat: [1, 5] });
  const stripeMat = new THREE.MeshStandardMaterial({
    map: stripeTex, transparent: true, roughness: 0.30, metalness: 0, envMapIntensity: 0.8,
    polygonOffset: true, polygonOffsetFactor: -1,
  });
  const stripeGeo = new THREE.PlaneGeometry(0.80, 15);
  stripeGeo.rotateX(-Math.PI / 2); // baked flat: width=X east, length along -Z (north); mesh.rotation.y then tilts NE
  // Phase: a stripe edge passes just west of hero centre at t=6.267 (hero straddles ochre west half)
  const phase = -0.55;
  Array.from({ length: 17 }).forEach((_, i) => {
    const perp = phase + (i - 8) * 1.42; // offset along (cos22,-sin22) pitch dir, metres
    const m = new THREE.Mesh(stripeGeo, stripeMat);
    m.rotation.y = -0.384; // long axis 22deg east of north: top-right -> bottom-left on screen
    m.position.set(CROSS.n * perp, 0.004, CROSS.x * perp);
    m.receiveShadow = true; group.add(m);
  });

  // Warm left wash: additive gradient plane over left third, alpha 0.18 fading east (#F0BA7B)
  const washTex = canvasTex(THREE, 256, 64, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, 'rgba(240,186,123,0.85)'); grad.addColorStop(1, 'rgba(240,186,123,0)');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
  });
  const wash = new THREE.Mesh(new THREE.PlaneGeometry(9, 14),
    new THREE.MeshBasicMaterial({ map: washTex, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false }));
  wash.rotation.x = -Math.PI / 2; wash.rotation.z = Math.PI / 2; wash.position.set(-8.5, 0.008, 0); group.add(wash);

  // Manhole: Ø0.62m at heroStart+(+0.60E,+0.42N)m -> x58-78%/y3-40% early (start scale Wvis 2.5m, Hvis 1.25m), exits frame as camera tracks/pulls.
  // shortcut: spec's 0.85m north offset conflicts its own screen-% math (0.36*1.25=0.45m); screen-% wins, verify on still.
  const manholeTex = canvasTex(THREE, 256, 256, (g, w, h) => {
    g.fillStyle = '#3F4F59'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#2a363f'; g.lineWidth = 5;
    [38, 66, 94, 118].forEach((r) => { g.beginPath(); g.arc(128, 128, r, 0, 6.3); g.stroke(); });
    g.strokeStyle = '#556873'; g.lineWidth = 7;
    Array.from({ length: 8 }).forEach((_, i) => {
      const a = (i / 8) * Math.PI * 2;
      g.beginPath(); g.moveTo(128 + Math.cos(a) * 40, 128 + Math.sin(a) * 40);
      g.lineTo(128 + Math.cos(a) * 112, 128 + Math.sin(a) * 112); g.stroke();
    });
  });
  const manhole = new THREE.Group();
  const mTop = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.015, 32),
    new THREE.MeshStandardMaterial({ map: manholeTex, roughness: 0.45, metalness: 0.6, envMapIntensity: 0.9 }));
  const mRim = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.012, 8, 32),
    new THREE.MeshStandardMaterial({ color: '#3F4F59', roughness: 0.45, metalness: 0.6 }));
  mRim.rotation.x = Math.PI / 2; mRim.position.y = 0.008;
  manhole.add(mTop, mRim);
  manhole.position.set(HERO_START.x + 0.60, 0.008, -(HERO_START.n + 0.42));
  manhole.traverse((o) => { o.receiveShadow = true; });
  group.add(manhole);

  // --- Umbrella geometry (spec 2.2a): 8-panel cone Ø1.15m h0.20m, flat shading, rim scallop,
  // gore vertex shading NW lit -> SE dark baked in (dynamic light alone unreliable top-down).
  const ribMat = new THREE.MeshStandardMaterial({ color: '#14161A', roughness: 0.4, metalness: 0.4 });
  const legMat = new THREE.MeshStandardMaterial({ color: '#101216', roughness: 0.8 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: '#0A0A0C', roughness: 0.25 });
  const aoTex = canvasTex(THREE, 128, 128, (g, w, h) => {
    const grad = g.createRadialGradient(64, 64, 4, 64, 64, 62);
    grad.addColorStop(0, 'rgba(0,0,0,0.85)'); grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
  });
  const smearTex = canvasTex(THREE, 128, 256, (g, w, h) => {
    const r = mulberry(5);
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, 'rgba(211,42,33,0.9)'); grad.addColorStop(1, 'rgba(211,42,33,0)');
    g.fillStyle = grad; g.fillRect(18, 0, w - 36, h);
    g.globalCompositeOperation = 'destination-out';
    Array.from({ length: 260 }).forEach(() => { g.fillRect(r() * w, r() * h, 2 + r() * 7, 2 + r() * 5); }); // noise-broken edges
    g.globalCompositeOperation = 'source-over';
  });

  function segmentBetween(THREE_, a, b, r, mat) {
    const dir = new THREE_.Vector3().subVectors(b, a), len = dir.length();
    const m = new THREE_.Mesh(new THREE_.CylinderGeometry(r, r, len, 5), mat);
    m.position.copy(a).addScaledVector(dir, 0.5);
    m.quaternion.setFromUnitVectors(new THREE_.Vector3(0, 1, 0), dir.normalize());
    return m;
  }

  function makeUmbrella({ lit, shadow, rough = 0.55, envInt = 0.5, hero = false }) {
    const g = new THREE.Group();
    const geo = new THREE.ConeGeometry(CANOPY_R, 0.20, 8, 1, true);
    const pos = geo.attributes.position;
    const cols = [];
    const cLit = new THREE.Color(lit), cSh = new THREE.Color(shadow), tmp = new THREE.Color();
    const NW = { x: -0.707, z: -0.707 }; // three.js: north=-z, west=-x
    Array.from({ length: pos.count }).forEach((_, i) => {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const seg = Math.round(((Math.atan2(z, x) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 4));
      if (0.01 > Math.abs(y + 0.1)) pos.setY(i, y + (seg % 2 === 0 ? 0.015 : -0.015)); // rim scallop
      const rl = Math.hypot(x, z) || 1, facing = (x / rl) * NW.x + (z / rl) * NW.z; // -1 SE .. +1 NW
      const f = Math.min(1, Math.max(0, 0.5 + facing * 0.62));
      tmp.copy(cSh).lerp(cLit, f); cols.push(tmp.r, tmp.g, tmp.b);
    });
    geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    geo.computeVertexNormals();
    const mat = hero
      ? new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.48, metalness: 0, flatShading: true, clearcoat: 0.25, envMapIntensity: 0.8, emissive: '#400A08', emissiveIntensity: 0.15, side: THREE.DoubleSide })
      : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, metalness: 0, flatShading: true, envMapIntensity: envInt, side: THREE.DoubleSide });
    const canopy = new THREE.Mesh(geo, mat);
    canopy.position.y = 1.05; canopy.castShadow = true; g.add(canopy);
    // 8 ribs hub->rim under canopy edge + hub nub (r0.03) + tip above apex + shaft down
    Array.from({ length: 8 }).forEach((_, s) => {
      const a = (s / 8) * Math.PI * 2 + Math.PI / 8;
      const rim = new THREE.Vector3(Math.cos(a) * (CANOPY_R - 0.02), 0.955 + (s % 2 === 0 ? 0.015 : -0.015), Math.sin(a) * (CANOPY_R - 0.02));
      g.add(segmentBetween(THREE, new THREE.Vector3(0, 1.12, 0), rim, 0.006, ribMat));
    });
    const hub = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8), ribMat); hub.position.y = 1.16; g.add(hub);
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.07, 6), ribMat); tip.position.y = 1.20; g.add(tip);
    g.add(segmentBetween(THREE, new THREE.Vector3(0, 1.12, 0), new THREE.Vector3(0.05, 0.82, 0.10), 0.011, ribMat));
    // AO blob offset SE (+x,+z three.js) 0.12m, alpha .35
    const ao = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5),
      new THREE.MeshBasicMaterial({ map: aoTex, transparent: true, opacity: 0.35, depthWrite: false }));
    ao.rotation.x = -Math.PI / 2; ao.position.set(0.12, 0.012, 0.12); g.add(ao);
    // Legs+shoes peeking south (+z) of rim; stepping animated in update via userData.legs
    const legs = new THREE.Group();
    [-0.09, 0.09].forEach((lx) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.045, 0.62, 8), legMat);
      leg.position.set(lx, 0.34, 0.38); legs.add(leg);
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.05, 0.24), shoeMat);
      shoe.position.set(lx, 0.025, 0.44); legs.add(shoe);
    });
    legs.traverse((o) => { o.castShadow = true; });
    g.add(legs); g.userData.legs = legs;
    return g;
  }

  const shade = (hex, f) => { const c = new THREE.Color(hex); c.multiplyScalar(f); return c; };

  // Hero: sole saturated object. Lit NW #D32A21 -> shadow SE #9E120E.
  const hero = makeUmbrella({ lit: '#D32A21', shadow: '#9E120E', hero: true });
  hero.name = 'hero';
  const smear = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.9),
    new THREE.MeshBasicMaterial({ map: smearTex, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
  smear.rotation.x = -Math.PI / 2; smear.rotation.z = Math.PI; // gradient extends south (+z) from hero
  smear.position.set(0, 0.01, 0.75); hero.add(smear);
  group.add(hero);

  // Crowd: ~34 seeded in hero-path ±6m X, ±3.5m north; min sep 0.95m; none within 0.85m of hero corridor.
  // 70% NE along crossing axis, 30% SW oncoming; speed 0.3-0.6 m/s. Legs on ~60%.
  const crowd = [];
  const placed = [];
  let guard = 0;
  while (34 > crowd.length && 4000 > guard++) {
    const x = HERO_START.x - 6 + rand() * 13, n = HERO_START.n - 1 + rand() * 7; // biased NE of start so pull-back frames fill
    const along = (x - HERO_START.x) * CROSS.x + (n - HERO_START.n) * CROSS.n;
    const perpD = Math.abs((x - HERO_START.x) * CROSS.n - (n - HERO_START.n) * CROSS.x);
    if (0.85 > perpD && along > -0.5 && 3 > along) continue; // hero corridor
    if (placed.some((p) => 0.95 > Math.hypot(p.x - x, p.n - n))) continue;
    placed.push({ x, n });
    const slot = CROWD_PALETTE[Math.floor(rand() * CROWD_PALETTE.length)];
    const u = makeUmbrella({ lit: shade(slot, 1.35), shadow: shade(slot, 0.55) });
    if (0.4 > rand()) u.remove(u.userData.legs); // ~60% keep legs
    const ne = 0.7 > rand(), sp = 0.3 + rand() * 0.3, sgn = ne ? 1 : -1;
    u.userData.dyn = {
      x, n, vx: CROSS.x * sp * sgn, vn: CROSS.n * sp * sgn,
      bobF: 1.6 + rand() * 0.4, phase: rand() * 6.28, yaw0: rand() * 6.28, yawAmp: (rand() - 0.5) * 0.17,
    };
    crowd.push(u); group.add(u);
  }

  // --- Lighting rig (spec 2.3)
  const pathCentre = { x: HERO_START.x + CROSS.x * HERO_V * 1.9, n: HERO_START.n + CROSS.n * HERO_V * 1.9 };
  const key = new THREE.DirectionalLight('#F0BA7B', 2.2);
  key.position.set(pathCentre.x - 6, 7, -(pathCentre.n + 3));
  key.target.position.set(pathCentre.x, 0, -pathCentre.n);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024); key.shadow.radius = 4;
  key.shadow.camera.left = -6; key.shadow.camera.right = 6; key.shadow.camera.top = 4; key.shadow.camera.bottom = -4;
  key.shadow.camera.near = 1; key.shadow.camera.far = 25; key.shadow.bias = -0.0005;
  group.add(key, key.target);
  group.add(new THREE.HemisphereLight('#334555', '#18222C', 0.65));
  const rim = new THREE.DirectionalLight('#7A8FA8', 0.35);
  rim.position.set(pathCentre.x, 6, -(pathCentre.n + 6)); rim.target.position.set(pathCentre.x, 0, -pathCentre.n);
  group.add(rim, rim.target);
  const heroSpot = new THREE.SpotLight('#FFD9B0', 0.6, 6, 0.5, 0.8); // tight accent keeps hero peak ~#D32A21, not blown
  heroSpot.position.set(-0.8, 2.6, 0.5); hero.add(heroSpot, heroSpot.target);

  // --- Rain streaks: ~280 instanced, screen-long ~18px (len=0.028*Hvis at depth), 65-75deg from horizontal,
  // down-left, recycle. Opacity ramp 0.18->0.35 over 6.267->8.0s. Keep subtle (overdone rain = named failure).
  const RAIN_N = 280;
  const rainMat = new THREE.MeshBasicMaterial({ color: '#CFE0EA', transparent: true, opacity: 0.18, depthWrite: false });
  const rainMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 5, 1, true), rainMat, RAIN_N);
  rainMesh.frustumCulled = false; rainMesh.renderOrder = 5;
  const rainSeeds = Array.from({ length: RAIN_N }).map(() => ({ x: rand() - 0.5, d: 0.25 + rand() * 0.75, ph: rand(), sp: 0.55 + rand() * 0.5 }));
  const rainGroup = new THREE.Group(); rainGroup.add(rainMesh); group.add(rainGroup);
  const fallDir = new THREE.Vector3(-Math.sin(0.349), -Math.cos(0.349), 0); // 70deg from horizontal = 20deg off vertical
  const fallQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), fallDir);

  // --- Splash rings: ~90 instanced flat rings, Ø0.04->0.22m over 0.55s loop, ramp in 6.267->8.0, #B9CBD6 additive fade via instanceColor
  const SPL_N = 90;
  const splashGeo = new THREE.RingGeometry(0.40, 0.50, 20); splashGeo.rotateX(-Math.PI / 2);
  const splashMat = new THREE.MeshBasicMaterial({ color: '#B9CBD6', transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const splashMesh = new THREE.InstancedMesh(splashGeo, splashMat, SPL_N);
  splashMesh.frustumCulled = false; splashMesh.renderOrder = 4; group.add(splashMesh);
  const splashSeeds = Array.from({ length: SPL_N }).map(() => ({
    x: pathCentre.x - 5 + rand() * 10, z: -(pathCentre.n - 2.5 + rand() * 5), ph: rand(),
  }));

  if (opts.scene) opts.scene.environment = envTex; // no fog in Shot 2 (max distance 8.5m)

  const dummy = new THREE.Object3D();
  const splashBase = new THREE.Color('#B9CBD6'), splashCol = new THREE.Color();
  const stepLegs = (unit, phase) => {
    const legs = unit.userData.legs; if (!legs) return;
    legs.children.forEach((ch, idx) => {
      if (ch.userData.baseZ === undefined) ch.userData.baseZ = ch.position.z;
      const sgn = idx > 1 ? -1 : 1;
      ch.position.z = ch.userData.baseZ + sgn * 0.12 * Math.sin(phase);
    });
  };

  // Pure update(t): all poses are absolute functions of t (6.267-10s clamped). No accumulation.
  function update(t, camArg) {
    const tt = Math.min(SHOT2_T1, Math.max(SHOT2_T0, t)), dt = tt - SHOT2_T0;
    const cs = cameraStateAt(tt), hp = cs.hero;
    const bob = 0.02 * Math.sin(dt * 11.31); // 1.8Hz step bob
    hero.position.set(hp.x, bob, -hp.n);
    hero.rotation.y = 0.384 + 0.105 * Math.sin(dt * 0.44); // slow ±6deg yaw, panel apex ~NE at start
    stepLegs(hero, dt * 11.31);
    crowd.forEach((u) => {
      const d = u.userData.dyn;
      u.position.set(d.x + d.vx * dt, 0.02 * Math.sin(dt * 6.283 * d.bobF + d.phase), -(d.n + d.vn * dt));
      u.rotation.y = d.yaw0 + d.yawAmp * Math.sin(dt * 0.19 + d.phase);
      stepLegs(u, dt * 6.283 * d.bobF + d.phase);
    });
    const cam = camArg || camera;
    if (cam) {
      cam.position.set(cs.pos.x, cs.pos.y, cs.pos.z);
      cam.lookAt(cs.look3.x, cs.look3.y, cs.look3.z);
    }
    // Rain group follows shot-camera pose (Matrix4.lookAt = -Z forward convention)
    const m = new THREE.Matrix4().lookAt(
      new THREE.Vector3(cs.pos.x, cs.pos.y, cs.pos.z),
      new THREE.Vector3(cs.look3.x, cs.look3.y, cs.look3.z),
      new THREE.Vector3(0, 1, 0));
    rainGroup.position.set(cs.pos.x, cs.pos.y, cs.pos.z);
    rainGroup.quaternion.setFromRotationMatrix(m);
    const ramp = smooth(SHOT2_T0, 8.0, tt);
    rainMat.opacity = lerp(0.18, 0.35, ramp);
    rainSeeds.forEach((s, i) => {
      const depth = 0.5 + s.d * cs.dist * 0.85, hvis = 0.536 * depth, wvis = 1.072 * depth;
      const travel = (s.ph + dt * s.sp * 0.9) % 1;
      dummy.position.set(s.x * wvis - travel * 0.45 * hvis, (0.62 - travel * 1.24) * hvis, -depth);
      dummy.quaternion.copy(fallQuat);
      dummy.scale.set((hvis / 640) * 0.8, 0.028 * hvis, (hvis / 640) * 0.8);
      dummy.updateMatrix(); rainMesh.setMatrixAt(i, dummy.matrix);
    });
    rainMesh.instanceMatrix.needsUpdate = true;
    splashSeeds.forEach((s, i) => {
      const ph = (s.ph + dt / 0.55) % 1, dia = lerp(0.04, 0.22, ph);
      dummy.position.set(s.x, 0.015, s.z); dummy.quaternion.identity(); dummy.scale.set(dia, dia, dia);
      dummy.updateMatrix(); splashMesh.setMatrixAt(i, dummy.matrix);
      splashCol.copy(splashBase).multiplyScalar((1 - ph) * 0.5 * (0.15 + 0.85 * ramp));
      splashMesh.setColorAt(i, splashCol);
    });
    splashMesh.instanceMatrix.needsUpdate = true;
    if (splashMesh.instanceColor) splashMesh.instanceColor.needsUpdate = true;
    return { t: tt, hero: { x: hp.x, n: hp.n }, camera: cs, cam };
  }

  update(SHOT2_T0, camera);
  return {
    group, update, hero, crowd, manhole, ground,
    heroKeyAt, heroPosAt, cameraStateAt,
    keys: HERO_KEYS, envTex,
    setShadowCameraTarget: (x, nz) => key.target.position.set(x, 0, nz),
  };
}

export default buildShot2;