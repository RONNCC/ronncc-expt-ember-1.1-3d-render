// ext60-a.js — extA zone (S12-S15, 61.5-84.5): map CU at shop.mapProp, golden
// water-wash + shoreline plaque/brass line, feet CU + walker, banyan wide +
// night shops z128. Canonical export: build only (no aliases).
// refs: mapSheet, plaque, wash, redReflection, walker, legL,
// legR, torso, walkerUmbrellaMesh, taxi, canopy.
// CAMERA_KEYS (internal, NOT exported — camera fixer owns keys): {t,p,l,fov} at fov 40 (§5.1).
// Walker path: pure in t (keyframed, see WALK_KEYS); update(t) is seekable.

const CAMERA_KEYS = [
  // S12 map CU — held close on mapProp sheet, very slow push only
  { t: 61.5,   p: [11.8, 1.62, 49.15], l: [11.8, 1.05, 47.4], fov: 40 },
  { t: 63.25,  p: [11.85, 1.60, 49.05], l: [11.8, 1.05, 47.4], fov: 40 },
  { t: 65.0,   p: [11.9, 1.58, 48.95], l: [11.8, 1.05, 47.4], fov: 40 },
  // S13 glitter water (no horizon) -> tilt-down -> steep push-in on plaque
  { t: 65.0,   p: [19.5, 1.1, 104.5], l: [19.5, 0.0, 93.0], fov: 40 },
  { t: 66.5,   p: [19.8, 1.8, 104.0], l: [19.5, 0.0, 95.0], fov: 40 },
  { t: 67.5,   p: [20.3, 4.8, 101.6], l: [19.5, 0.09, 98.0], fov: 40 },
  { t: 70.0,   p: [20.2, 4.3, 101.3], l: [19.5, 0.09, 98.0], fov: 40 },
  { t: 72.5,   p: [20.1, 3.9, 101.0], l: [19.5, 0.09, 98.0], fov: 40 },
  // S14 low feet CU, camera y0.5 behind walker (walker walks south, cam north of her)
  { t: 72.5,   p: [19.0, 0.5, 93.9],  l: [19.45, 0.12, 95.8], fov: 40 },
  { t: 74.0,   p: [19.4, 0.5, 96.1],  l: [19.85, 0.12, 98.0], fov: 40 },
  { t: 75.5,   p: [19.5, 0.5, 96.5],  l: [19.95, 0.12, 98.4], fov: 40 },
  { t: 77.267, p: [19.7, 0.5, 98.8],  l: [20.15, 0.12, 100.7], fov: 40 },
  // S15 banyan reveal: NE eye-level, dist ~10-11m (trunk x32-48%w, canopy y0-48%, woman y50-80%)
  { t: 77.267, p: [27.5, 1.7, 100.0], l: [16.0, 2.2, 110.0], fov: 40 },
  { t: 80.5,   p: [28.0, 1.7, 100.5], l: [20.0, 2.0, 108.0], fov: 40 },
  { t: 84.5,   p: [28.4, 1.7, 101.0], l: [20.4, 1.8, 108.0], fov: 40 },
];

// Walker path [t, x, z] — crosses brass line z98 heading south to banyan roots,
// ends NW of trunk (screen-right from the NE camera), bends 82.8-84.5.
const WALK_KEYS = [
  [72.5, 19.3, 95.6], [74.0, 19.7, 97.8], [75.5, 19.9, 98.2],
  [77.267, 20.05, 100.5], [79.0, 19.6, 102.8], [81.0, 18.8, 104.8],
  [82.5, 18.3, 105.6], [84.5, 18.3, 105.6],
];

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smooth = (v) => { v = clamp01(v); return v * v * (3 - 2 * v); };
const lerp = (a, b, u) => a + (b - a) * u;

// Pure walker position + travelled distance (for gait phase) at time t.
function walkAt(t) {
  const K = WALK_KEYS;
  if (t <= K[0][0]) return { x: K[0][1], z: K[0][2], dist: 0, moving: 0 };
  let dist = 0;
  for (let i = 0; i < K.length - 1; i++) {
    const [t0, x0, z0] = K[i], [t1, x1, z1] = K[i + 1];
    const seg = Math.hypot(x1 - x0, z1 - z0);
    if (t < t1) {
      const u = smooth((t - t0) / (t1 - t0));
      return { x: lerp(x0, x1, u), z: lerp(z0, z1, u), dist: dist + seg * u, moving: seg > 0.05 ? 1 : 0 };
    }
    dist += seg;
  }
  const L = K[K.length - 1];
  return { x: L[1], z: L[2], dist, moving: 0 };
}

function mulberry(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let r = Math.imul(a ^ (a >>> 15), 1 | a); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };
}

let _T = null; // set from build's THREE param (helpers stay module-private)
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new _T.CanvasTexture(c);
  t.colorSpace = _T.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
const CJK = `'Noto Sans CJK SC','Noto Sans CJK','PingFang SC',sans-serif`;
const HAND = `'Comic Sans MS','Segoe Print',cursive`;

function mapTexture(THREE) {
  return canvasTex(1024, 540, (g, w, h) => {
    const rnd = mulberry(1723);
    g.fillStyle = '#C9C0AA'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) { // paper grain
      g.fillStyle = `rgba(${120 + rnd() * 60 | 0},${105 + rnd() * 50 | 0},${80 + rnd() * 40 | 0},${0.05 + rnd() * 0.08})`;
      g.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 5, 1 + rnd() * 3);
    }
    // fold creases at thirds + shading
    for (const fx of [w / 3, 2 * w / 3]) {
      const gr = g.createLinearGradient(fx - 26, 0, fx + 26, 0);
      gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.5, 'rgba(60,52,38,0.35)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(fx - 26, 0, 52, h);
    }
    g.strokeStyle = 'rgba(46,42,36,0.55)'; g.lineWidth = 2;
    for (const fx of [w / 3, 2 * w / 3]) { g.beginPath(); g.moveTo(fx, 0); g.lineTo(fx, h); g.stroke(); }
    g.strokeStyle = '#2E2A24'; g.lineWidth = 4; g.strokeRect(14, 14, w - 28, h - 28);
    g.fillStyle = '#2E2A24'; g.textAlign = 'center';
    g.font = `44px ${HAND}`;
    g.fillText('Twelve steps from the sea', w / 2, 74);
    // footprint trail L->R across middle
    g.fillStyle = 'rgba(46,42,36,0.8)';
    for (let i = 0; i < 11; i++) {
      const fx = 120 + i * 72, fy = 300 + Math.sin(i * 1.3) * 26 + (i % 2 ? 16 : -10);
      g.save(); g.translate(fx, fy); g.rotate(0.5);
      g.beginPath(); g.ellipse(0, 0, 7, 13, 0, 0, 7); g.fill();
      g.beginPath(); g.ellipse(0, -15, 6, 5, 0, 0, 7); g.fill(); g.restore();
    }
    // junk at left edge (mostly cropped in S12)
    g.strokeStyle = '#9E4A38'; g.lineWidth = 5;
    g.beginPath(); g.moveTo(18, 330); g.quadraticCurveTo(70, 360, 130, 335); g.stroke();
    g.beginPath(); g.moveTo(72, 340); g.lineTo(72, 205); g.stroke();
    g.fillStyle = '#9E4A38';
    g.beginPath(); g.moveTo(78, 215); g.lineTo(128, 300); g.lineTo(80, 300); g.fill();
    g.beginPath(); g.moveTo(66, 235); g.lineTo(30, 300); g.lineTo(64, 300); g.fill();
    // Daddy's shop: little clock building centre-left + arrow
    g.strokeStyle = '#2E2A24'; g.lineWidth = 4;
    g.strokeRect(300, 235, 90, 110);
    g.beginPath(); g.moveTo(290, 235); g.lineTo(345, 195); g.lineTo(400, 235); g.stroke();
    g.beginPath(); g.arc(345, 272, 20, 0, 7); g.stroke();
    g.beginPath(); g.moveTo(345, 272); g.lineTo(345, 257); g.moveTo(345, 272); g.lineTo(356, 278); g.stroke();
    g.fillStyle = '#2E2A24'; g.font = `34px ${HAND}`; g.textAlign = 'left';
    g.fillText("Daddy's shop", 215, 205);
    g.beginPath(); g.moveTo(300, 215); g.quadraticCurveTo(330, 235, 338, 250); g.stroke();
    // big tree right + red X at roots
    g.strokeStyle = '#5A6E4A'; g.lineWidth = 7;
    g.beginPath(); g.moveTo(795, 360); g.quadraticCurveTo(790, 270, 800, 205); g.stroke();
    g.fillStyle = '#5A6E4A';
    for (const [cx, cy, r] of [[800, 175, 62], [738, 205, 42], [862, 200, 46], [800, 140, 40]]) {
      g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill();
    }
    g.strokeStyle = '#B03A2E'; g.lineWidth = 9; g.lineCap = 'round';
    g.beginPath(); g.moveTo(772, 352); g.lineTo(828, 402); g.moveTo(828, 352); g.lineTo(772, 402); g.stroke();
    g.fillStyle = '#2E2A24'; g.font = `32px ${HAND}`; g.textAlign = 'center';
    g.fillText('Under the big tree', 800, 450);
    // stick figures
    g.strokeStyle = '#2E2A24'; g.lineWidth = 4;
    for (const [sx, sy, s] of [[560, 330, 1], [610, 345, 0.62]]) {
      g.beginPath(); g.arc(sx, sy - 26 * s, 8 * s, 0, 7); g.stroke();
      g.beginPath(); g.moveTo(sx, sy - 18 * s); g.lineTo(sx, sy + 12 * s);
      g.moveTo(sx, sy + 12 * s); g.lineTo(sx - 12 * s, sy + 34 * s);
      g.moveTo(sx, sy + 12 * s); g.lineTo(sx + 12 * s, sy + 34 * s);
      g.moveTo(sx, sy - 8 * s); g.lineTo(sx - 14 * s, sy + 4 * s);
      g.moveTo(sx, sy - 8 * s); g.lineTo(sx + 14 * s, sy); g.stroke();
    }
    g.font = `32px ${HAND}`; g.textAlign = 'right';
    g.fillText('Mei, age 7', w - 46, h - 40);
  });
}

function pavementTexture(THREE) {
  const tex = canvasTex(1024, 1024, (g, w, h) => {
    const rnd = mulberry(991);
    g.fillStyle = '#222B2C'; g.fillRect(0, 0, w, h);
    const n = 6, s = w / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const v = 28 + rnd() * 16;
      g.fillStyle = `rgb(${v | 0},${v + 8 | 0},${v + 9 | 0})`;
      g.fillRect(i * s + 3, j * s + 3, s - 6, s - 6);
      for (let k = 0; k < 26; k++) {
        g.fillStyle = `rgba(190,200,190,${0.03 + rnd() * 0.07})`;
        g.fillRect(i * s + rnd() * s, j * s + rnd() * s, 2 + rnd() * 9, 1 + rnd() * 3);
      }
    }
    g.strokeStyle = 'rgba(8,12,12,0.9)'; g.lineWidth = 5;
    for (let i = 0; i <= n; i++) {
      g.beginPath(); g.moveTo(i * s, 0); g.lineTo(i * s, h); g.stroke();
      g.beginPath(); g.moveTo(0, i * s); g.lineTo(w, i * s); g.stroke();
    }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(7, 6);
  return tex;
}

function glitterTexture(THREE) {
  const tex = canvasTex(1024, 640, (g, w, h) => {
    const rnd = mulberry(4242);
    g.fillStyle = 'rgba(60,70,62,1)'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) {
      const gold = rnd() > 0.35;
      g.fillStyle = gold ? `rgba(${185 + rnd() * 60 | 0},${160 + rnd() * 45 | 0},${105 + rnd() * 40 | 0},${0.25 + rnd() * 0.65})`
        : `rgba(30,42,40,${0.3 + rnd() * 0.5})`;
      const len = 2 + rnd() * 14;
      g.fillRect(rnd() * w, rnd() * h, len, 1 + rnd() * 2.4);
    }
    for (let i = 0; i < 60; i++) { // bright sparkle cores
      g.fillStyle = `rgba(255,240,200,${0.5 + rnd() * 0.5})`;
      g.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 4, 2);
    }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function radialAlpha(THREE) {
  const tex = canvasTex(256, 256, (g, w, h) => {
    const gr = g.createRadialGradient(w/2, h/2, 10, w/2, h/2, w/2);
    gr.addColorStop(0, '#fff'); gr.addColorStop(0.55, '#bbb'); gr.addColorStop(1, '#000');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
  tex.colorSpace = THREE.NoColorSpace;
  return tex;
}
function streakAlpha(THREE) {
  const tex = canvasTex(256, 256, (g, w, h) => {
    const rnd = mulberry(5150);
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) {
      const x = rnd() * w, len = 30 + rnd() * 120;
      const gr = g.createLinearGradient(x, 0, x, len);
      gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, `rgba(255,255,255,${0.35 + rnd() * 0.6})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(x, rnd() * h * 0.5, 1 + rnd() * 3, len);
    }
  });
  tex.colorSpace = THREE.NoColorSpace;
  return tex;
}
function plaqueTexture(THREE) {
  return canvasTex(1024, 440, (g, w, h) => {
    const rnd = mulberry(777);
    const gr = g.createLinearGradient(0, 0, w, h);
    gr.addColorStop(0, '#A17E4C'); gr.addColorStop(0.5, '#8A6E42'); gr.addColorStop(1, '#77603C');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 3200; i++) {
      g.fillStyle = rnd() > 0.5 ? `rgba(50,44,30,${rnd() * 0.18})` : `rgba(220,190,130,${rnd() * 0.14})`;
      g.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 6, 1 + rnd() * 3);
    }
    g.strokeStyle = 'rgba(52,42,24,0.85)'; g.lineWidth = 10; g.strokeRect(26, 26, w - 52, h - 52);
    g.textAlign = 'center';
    g.fillStyle = 'rgba(40,32,18,0.92)';
    g.font = `150px ${CJK}`;
    g.fillText('舊海岸線', w / 2, 205);
    g.font = `64px Georgia,'Times New Roman',serif`;
    g.fillText('F O R M E R   S H O R E L I N E', w / 2, 335);
    g.fillStyle = 'rgba(255,230,180,0.20)'; // engraved highlight offset
    g.font = `150px ${CJK}`; g.fillText('舊海岸線', w / 2, 209);
  });
}

function shopTexture(THREE, kind) {
  return canvasTex(512, 384, (g, w, h) => {
    const rnd = mulberry(kind === 'warm' ? 31 : kind === 'dark' ? 47 : 59);
    if (kind === 'warm') {
      g.fillStyle = '#6E4A2C'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#97663F'; g.fillRect(0, 0, w, 90);
      g.fillStyle = '#F0B97A'; g.fillRect(36, 130, w - 72, 200); // lit shopfront
      g.fillStyle = 'rgba(120,70,30,0.55)';
      for (let i = 0; i < 5; i++) g.fillRect(60 + i * 88, 150, 58, 170);
      g.fillStyle = '#2E1E10'; g.font = `58px ${CJK}`; g.textAlign = 'left';
      g.fillText('成記茶…', 28, 66);
      g.fillStyle = 'rgba(255,214,150,0.8)'; g.font = `30px ${CJK}`;
      g.fillText('茶', 60, 300); g.fillText('食', 400, 300);
    } else if (kind === 'dark') {
      g.fillStyle = '#2A2E30'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#15181A'; g.fillRect(60, 60, w - 120, 110);
      g.fillStyle = '#E8ECE8'; g.font = `64px ${CJK}`; g.textAlign = 'center';
      g.fillText('停車場入口', w / 2, 140);
      g.fillStyle = '#3E464A'; g.fillRect(40, 210, w - 80, 130);
      g.fillStyle = 'rgba(180,190,185,0.5)';
      for (let i = 0; i < 4; i++) g.fillRect(70 + i * 100, 235, 64, 84);
    } else { // cool teal-white, sign left blurred/abstract (no verbatim text)
      g.fillStyle = '#274A4C'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#7FA8A4'; g.fillRect(0, 0, w, 96);
      g.fillStyle = 'rgba(40,80,80,0.75)';
      for (let i = 0; i < 4; i++) g.fillRect(40 + i * 122, 26, 74, 44); // blurred glyph blocks
      g.fillStyle = '#BFE0DA'; g.fillRect(36, 136, w - 72, 198);
      g.fillStyle = 'rgba(70,110,108,0.55)';
      for (let i = 0; i < 5; i++) g.fillRect(60 + i * 88, 156, 58, 164);
      for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(30,50,50,${rnd() * 0.2})`; g.fillRect(rnd() * w, rnd() * h, 3, 2); }
    }
  });
}

export function build(THREE, scene, R) {
  _T = THREE;
  const group = new THREE.Group();
  group.name = 'extA';
  scene.add(group);
  const rnd = mulberry((R && R.seed) || 1723);
  const anchors = {};
  const mkAnchor = (name, x, y, z) => {
    const o = new THREE.Object3D(); o.name = name; o.position.set(x, y, z);
    group.add(o); anchors[name] = o; return o;
  };
  const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0.05, ...o });

  // ---- lights (inside group so collector hide toggles them too) ----
  group.add(new THREE.HemisphereLight(0x8CA3B0, 0x1E2A24, 0.55));
  const moon = new THREE.DirectionalLight(0x9DB4C4, 0.7);
  moon.position.set(45, 35, 80); group.add(moon);
  const shopGlow = new THREE.PointLight(0xF0B97A, 220, 60, 2);
  shopGlow.position.set(20, 3.5, 122); group.add(shopGlow);
  const mapLight = new THREE.PointLight(0xFFE2B0, 6, 7, 2);
  mapLight.position.set(10.6, 2.6, 49.6); group.add(mapLight);

  // ================= S12 map at shop.mapProp =================
  const mapAnchor = mkAnchor('shop.mapProp', 11.8, 1.05, 47.4);
  const fabric = new THREE.Mesh(new THREE.PlaneGeometry(7, 4.6),
    std(0x1E3438, { roughness: 1 }));
  fabric.rotation.x = -Math.PI / 2; fabric.position.set(11.8, 0.97, 48.1);
  group.add(fabric);
  const mapGeo = new THREE.PlaneGeometry(2.25, 1.18, 28, 14);
  { // crumple: deterministic folds at thirds + edge lift
    const pos = mapGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i);
      const d3 = Math.min(Math.abs(x + 0.375), Math.abs(x - 0.375));
      pos.setZ(i, Math.sin(x * 6.1 + y * 3.2) * 0.018 + Math.exp(-d3 * d3 * 90) * -0.035 + Math.max(0, Math.abs(x) - 0.95) * 0.22);
    }
    mapGeo.computeVertexNormals();
  }
  const mapSheet = new THREE.Mesh(mapGeo, new THREE.MeshStandardMaterial({
    map: mapTexture(THREE), roughness: 0.95, side: THREE.DoubleSide,
  }));
  mapSheet.name = 'mapSheet';
  // lean sheet back like propped on fabric, facing the CU camera (south, above)
  mapSheet.rotation.set(-0.94, 0, 0.02);
  mapSheet.position.set(0, 0.10, 0.12);
  mapAnchor.add(mapSheet);

  // ================= ground: wet pavement =================
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(76, 58),
    new THREE.MeshStandardMaterial({ map: pavementTexture(THREE), roughness: 0.55, metalness: 0.15 }));
  ground.rotation.x = -Math.PI / 2; ground.position.set(20, 0, 110);
  ground.name = 'pavement';
  group.add(ground);

  // golden water-wash (S13 65-70.5): glitter layer over pavement, fades in update
  const washTex = glitterTexture(THREE);
  const wash = new THREE.Mesh(new THREE.PlaneGeometry(36, 40),
    new THREE.MeshStandardMaterial({ map: washTex, alphaMap: radialAlpha(THREE), transparent: true, opacity: 0.95, roughness: 0.25, metalness: 0.4, emissive: 0x8A6E35, emissiveIntensity: 0.35, depthWrite: false }));
  wash.rotation.x = -Math.PI / 2; wash.position.set(19.5, 0.02, 100);
  wash.name = 'waterWash';
  group.add(wash);

  // red-umbrella reflection (S13, grows top-right) + teal neon reflection left
  const streakTex = streakAlpha(THREE);
  const redReflection = new THREE.Mesh(new THREE.CircleGeometry(1.6, 24),
    new THREE.MeshBasicMaterial({ color: 0x8E241C, alphaMap: streakTex, transparent: true, opacity: 0, depthWrite: false }));
  redReflection.rotation.x = -Math.PI / 2; redReflection.scale.set(1.5, 0.8, 1);
  redReflection.position.set(24.5, 0.035, 93.5); redReflection.name = 'redReflection';
  group.add(redReflection);
  const tealReflection = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 7),
    new THREE.MeshBasicMaterial({ color: 0x2E7F7A, alphaMap: streakTex, transparent: true, opacity: 0.35, depthWrite: false }));
  tealReflection.rotation.x = -Math.PI / 2; tealReflection.rotation.z = 0.25;
  tealReflection.position.set(14.2, 0.03, 95); tealReflection.name = 'tealReflection';
  group.add(tealReflection);

  // ================= shoreline brass line + plaque =================
  const brassMat = std(0x987747, { metalness: 0.75, roughness: 0.38, emissive: 0x4A3818, emissiveIntensity: 0.5 });
  const lineAnchor = mkAnchor('shoreline.brassLine', 19.5, 0.02, 98);
  const brassLine = new THREE.Mesh(new THREE.BoxGeometry(64, 0.025, 0.15), brassMat);
  brassLine.position.set(0, 0, 0); lineAnchor.add(brassLine);
  const plaqueAnchor = mkAnchor('shoreline.plaque', 19.5, 0.09, 98);
  const plaqueBase = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.07, 1.85), brassMat);
  plaqueBase.position.y = -0.02; plaqueAnchor.add(plaqueBase);
  const plaqueFace = new THREE.Mesh(new THREE.PlaneGeometry(4.15, 1.72),
    new THREE.MeshStandardMaterial({ map: plaqueTexture(THREE), metalness: 0.55, roughness: 0.42 }));
  plaqueFace.rotation.x = -Math.PI / 2; plaqueFace.position.y = 0.022;
  plaqueFace.name = 'plaque';
  plaqueAnchor.add(plaqueFace);
  for (const [sx, sz] of [[-1.9, -0.72], [1.9, -0.72], [-1.9, 0.72], [1.9, 0.72]]) {
    const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.025, 12),
      std(0x5A4A2C, { metalness: 0.8, roughness: 0.4 }));
    screw.position.set(sx, 0.03, sz); plaqueAnchor.add(screw);
  }

  // ================= banyan =================
  const planterAnchor = mkAnchor('banyan.planter', 20, 0.45, 108);
  const planter = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.9, 5.2),
    std(0x3A3F3D, { roughness: 0.95 }));
  planter.position.y = -0.45; planterAnchor.add(planter);
  const soil = new THREE.Mesh(new THREE.CircleGeometry(2.45, 24), std(0x2A2018, { roughness: 1 }));
  soil.rotation.x = -Math.PI / 2; soil.position.y = 0.01; planterAnchor.add(soil);

  const trunkAnchor = mkAnchor('banyan.trunk', 20, 0.45, 108);
  const trunkMat = std(0x2E2620, { roughness: 1 });
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.5, 6.2, 12), trunkMat);
  trunk.position.y = 3.1; trunkAnchor.add(trunk);
  const flare = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 2.0, 1.1, 12), trunkMat);
  flare.position.y = 0.45; trunkAnchor.add(flare);
  for (let i = 0; i < 5; i++) { // leaning limbs
    const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.24, 3.4, 7), trunkMat);
    const a = (i / 5) * Math.PI * 2 + 0.4;
    limb.position.set(Math.cos(a) * 1.2, 6.1, Math.sin(a) * 1.2);
    limb.rotation.set(Math.sin(a) * 0.85, 0, -Math.cos(a) * 0.85);
    trunkAnchor.add(limb);
  }
  const rootsAnchor = mkAnchor('banyan.roots', 20, 0.45, 108);
  for (let i = 0; i < 7; i++) { // gnarled surface roots (tube arcs)
    const a = (i / 7) * Math.PI * 2 + rnd() * 0.5;
    const pts = [];
    for (let s = 0; s <= 4; s++) {
      const r = 0.45 + s * 0.42;
      pts.push(new THREE.Vector3(Math.cos(a) * r, 0.30 - s * 0.055 + (s === 2 ? 0.06 : 0), Math.sin(a) * r));
    }
    const root = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.11 - (i % 3) * 0.02, 6), trunkMat);
    rootsAnchor.add(root);
  }
  for (let i = 0; i < 26; i++) { // dry leaves on soil
    const leaf = new THREE.Mesh(new THREE.CircleGeometry(0.09 + rnd() * 0.07, 6),
      std(rnd() > 0.5 ? 0x33241A : 0x453322, { roughness: 1, side: THREE.DoubleSide }));
    const a = rnd() * Math.PI * 2, r = 0.6 + rnd() * 1.7;
    leaf.rotation.set(-Math.PI / 2 + (rnd() - 0.5) * 0.5, 0, rnd() * 3);
    leaf.position.set(Math.cos(a) * r, 0.03, Math.sin(a) * r);
    rootsAnchor.add(leaf);
  }

  const canopyAnchor = mkAnchor('banyan.canopy', 20, 7.4, 108);
  const canopyLight = new THREE.PointLight(0xFFD9A0, 0, 18, 2); canopyLight.position.set(-2.5, 1.8, 4.5); canopyAnchor.add(canopyLight); // warm backlight through leaves (S15 gate in update)
  const underMat = std(0x3A5034, { roughness: 1, emissive: 0x223D1A, emissiveIntensity: 0.55 });
  for (let i = 0; i < 3; i++) { // <=3 dark under-blobs, deep inside canopy only
    const blob = new THREE.Mesh(new THREE.SphereGeometry(1.4 + rnd() * 0.8, 10, 8), underMat);
    const a = (i / 3) * Math.PI * 2 + rnd() * 0.5, r = 0.4 + rnd() * 1.2;
    blob.position.set(Math.cos(a) * r, -0.4 + (rnd() - 0.5) * 0.6, Math.sin(a) * r);
    blob.scale.set(1.25, 0.55, 1.15);
    canopyAnchor.add(blob);
  }
  { // ~700 bent leaf quads on limb-end shells r2.5-5.5, biased outward-down
    const LEAF_N = 700;
    const leafGeo = new THREE.PlaneGeometry(0.28, 0.1, 1, 1);
    const lp = leafGeo.attributes.position;
    for (let i = 0; i < lp.count; i++) lp.setZ(i, Math.abs(lp.getX(i)) * 0.35 + Math.abs(lp.getY(i)) * 0.2); // bent
    leafGeo.computeVertexNormals();
    const leafMesh = new THREE.InstancedMesh(leafGeo,
      new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.DoubleSide, emissive: 0x2A4420, emissiveIntensity: 0.45 }), LEAF_N);
    leafMesh.name = 'canopyLeaves';
    const greens = [new THREE.Color(0x5A7048), new THREE.Color(0x476038), new THREE.Color(0x6B7F52)];
    const dummy = new THREE.Object3D();
    for (let i = 0; i < LEAF_N; i++) {
      const a = rnd() * Math.PI * 2, r = 2.5 + rnd() * 3.0, dy = -(0.3 + rnd() * 1.8);
      dummy.position.set(Math.cos(a) * r, dy + (rnd() - 0.5) * 0.8, Math.sin(a) * r);
      dummy.rotation.set(rnd() * Math.PI, rnd() * Math.PI, rnd() * Math.PI);
      const s = 0.9 + rnd() * 0.9; dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      leafMesh.setMatrixAt(i, dummy.matrix);
      leafMesh.setColorAt(i, greens[i % 3]);
    }
    leafMesh.instanceMatrix.needsUpdate = true;
    if (leafMesh.instanceColor) leafMesh.instanceColor.needsUpdate = true;
    canopyAnchor.add(leafMesh);
  }
  for (let i = 0; i < 9; i++) { // hanging aerial roots
    const a = rnd() * Math.PI * 2, r = 1.6 + rnd() * 2.6;
    const drop = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.035, 2.6 + rnd() * 1.6, 5), trunkMat);
    drop.position.set(Math.cos(a) * r, -2.0, Math.sin(a) * r);
    canopyAnchor.add(drop);
  }

  // dark pillar: occludes left of frame at S15 start, pan reveals past it
  const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.3, 8, 1.3), std(0x11161A, { roughness: 1 }));
  pillar.position.set(25.2, 4, 102.5); pillar.name = 'darkPillar';
  group.add(pillar);

  // low stone seawall across, south of planter (S15)
  const seawall = new THREE.Mesh(new THREE.BoxGeometry(34, 0.8, 0.7),
    std(0x2E3331, { roughness: 0.95 }));
  seawall.position.set(20, 0.4, 112.5); seawall.name = 'seawall';
  group.add(seawall);

  // ================= night shops row z=128 =================
  const shopsAnchor = mkAnchor('shops.nightRow', 20, 0, 128);
  const shopKinds = ['warm', 'dark', 'cool', 'warm', 'cool', 'dark', 'warm', 'cool'];
  for (let i = 0; i < 8; i++) {
    const sx = -28 + i * 8;
    const bld = new THREE.Mesh(new THREE.BoxGeometry(7.6, 7.5, 3.2),
      std(i % 2 ? 0x2B3134 : 0x33302A, { roughness: 0.95 }));
    bld.position.set(sx, 3.75, 1.6);
    shopsAnchor.add(bld);
    const tex = shopTexture(THREE, shopKinds[i]);
    const front = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 4.6),
      new THREE.MeshStandardMaterial({ map: tex, emissive: 0xFFFFFF, emissiveMap: tex, emissiveIntensity: 0.85, roughness: 0.7 }));
    front.rotation.y = Math.PI; // face north (-z) toward banyan/street
    front.position.set(sx, 2.4, -0.01); // flush with bld front face (z=0 local)
    shopsAnchor.add(front);
    const signBox = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.9, 0.06),
      std(0x1C2426, { roughness: 0.8 }));
    signBox.position.set(sx, 4.95, -0.04); shopsAnchor.add(signBox); // proud 0.06
    for (let m = 0; m < 4; m++) {
      const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.14, 4.4, 0.06),
        std(0x14181A, { roughness: 0.9 }));
      mullion.position.set(sx - 2.7 + m * 1.8, 2.4, -0.04); shopsAnchor.add(mullion);
    }
  }

  // ================= walker (feet S14, full figure + umbrella S15) =================
  const walker = new THREE.Group(); walker.name = 'walker';
  group.add(walker);
  const trouserMat = std(0x2C383A, { roughness: 0.95 });
  const shoeMat = std(0x171D1F, { roughness: 0.5, metalness: 0.2 });
  const buckleMat = std(0xC9A848, { metalness: 0.8, roughness: 0.3, emissive: 0x6E5518, emissiveIntensity: 0.8 });
  function makeLeg(side) {
    const hip = new THREE.Group(); hip.position.set(0.11 * side, 0.98, 0);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.06, 0.82, 8), trouserMat);
    leg.position.y = -0.45; hip.add(leg);
    const shoe = new THREE.Group(); shoe.position.set(0, -0.90, 0.05);
    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.30), shoeMat);
    upper.position.y = 0.055; shoe.add(upper);
    const toe = new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 8), shoeMat);
    toe.scale.set(0.9, 0.62, 1.5); toe.position.set(0, 0.045, 0.15); shoe.add(toe);
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.03, 0.33), std(0x0E1113, { roughness: 0.7 }));
    sole.position.y = 0.015; shoe.add(sole);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.025, 0.05), buckleMat);
    buckle.position.set(0, 0.10, 0.02); shoe.add(buckle);
    hip.add(shoe);
    walker.add(hip);
    return hip;
  }
  const legL = makeLeg(-1), legR = makeLeg(1);
  const torso = new THREE.Group(); torso.position.y = 0.98; walker.add(torso);
  const coat = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.26, 0.72, 10),
    std(0x40524E, { roughness: 0.95 }));
  coat.position.y = 0.36; torso.add(coat);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 12, 10),
    std(0xB38972, { roughness: 0.7 }));
  head.position.y = 0.92; torso.add(head);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.122, 12, 10),
    std(0x9AA0A2, { roughness: 1 }));
  hair.scale.set(1, 0.82, 1); hair.position.set(0, 0.985, -0.025); torso.add(hair);
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.04, 0.55, 8),
    std(0x40524E, { roughness: 0.95 }));
  arm.position.set(0.20, 0.62, 0.10); arm.rotation.set(-0.7, 0, -0.5); torso.add(arm);
  const armL = new THREE.Mesh(arm.geometry, arm.material); // mirrored left arm, hangs free
  armL.position.set(-0.20, 0.62, 0.02); armL.rotation.set(0.08, 0, 0.42); torso.add(armL);

  const umbrella = new THREE.Group(); umbrella.name = 'woman.redUmbrella';
  umbrella.position.set(0.30, 0.62, 0.24); torso.add(umbrella);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1.05, 6),
    std(0x222222, { roughness: 0.5, metalness: 0.5 }));
  shaft.position.y = 0.5; umbrella.add(shaft);
  const walkerUmbrellaMesh = new THREE.Mesh(new THREE.ConeGeometry(0.58, 0.24, 12, 1, true),
    std(0xAA3228, { roughness: 0.7, side: THREE.DoubleSide, emissive: 0x4A0F0A, emissiveIntensity: 0.7 }));
  walkerUmbrellaMesh.position.y = 1.02; walkerUmbrellaMesh.name = 'walkerUmbrellaMesh';
  umbrella.add(walkerUmbrellaMesh);
  const umbAnchor = new THREE.Object3D(); umbAnchor.name = 'woman.redUmbrella';
  umbAnchor.position.copy(umbrella.position); torso.add(umbAnchor);
  anchors['woman.redUmbrella'] = umbAnchor;

  // ================= red taxi (S15 passes behind tree on z119 road) =================
  const taxi = new THREE.Group(); taxi.name = 'taxi'; group.add(taxi);
  const taxiAnchor = new THREE.Object3D(); taxiAnchor.name = 'street.taxi'; taxi.add(taxiAnchor);
  anchors['street.taxi'] = taxiAnchor;
  const taxiMat = std(0x7A1E18, { roughness: 0.35, metalness: 0.4, emissive: 0x380B08, emissiveIntensity: 0.7 });
  const taxiBody = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.62, 1.7), taxiMat);
  taxiBody.position.y = 0.55; taxi.add(taxiBody);
  const taxiCab = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.55, 1.55),
    std(0x2A3438, { roughness: 0.25, metalness: 0.5 }));
  taxiCab.position.set(-0.2, 1.08, 0); taxi.add(taxiCab);
  for (const [wx, wz] of [[-1.3, 0.82], [1.3, 0.82], [-1.3, -0.82], [1.3, -0.82]]) {
    const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.16, 12), std(0x101314, { roughness: 0.8 }));
    wh.rotation.x = Math.PI / 2; wh.position.set(wx, 0.32, wz); taxi.add(wh);
  }
  const tailLight = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.16, 1.4),
    new THREE.MeshBasicMaterial({ color: 0xD8341E }));
  tailLight.position.set(1.98, 0.62, 0); taxi.add(tailLight);

  // ---- pure update(t) ----
  function update(t) {
    // S13 golden wash: full glitter 65-66.5, settles as tilt reveals pavement
    const washO = t < 65 ? 0.95 : t < 67.5 ? lerp(0.95, 0.55, smooth((t - 65) / 2.5))
      : t < 70.5 ? lerp(0.55, 0.0, smooth((t - 67.5) / 3)) : 0;
    wash.material.opacity = washO;
    if (washO > 0.3) washTex.offset.set((t * 0.008) % 1, (t * 0.005) % 1);
    // red reflection grows 68 -> 72
    redReflection.material.opacity = t < 68 ? 0 : 0.5 * smooth((t - 68) / 4);
    const rs = 0.6 + 0.9 * smooth((t - 68) / 4);
    redReflection.scale.set(1.5 * rs, 0.8 * rs, 1);

    // walker path + gait (pure in t)
    const w = walkAt(t);
    walker.visible = t >= 72.5; // collision fix (4): walker only from S14 (was visible in S13)
    walker.position.set(w.x, 0, w.z);
    const ahead = walkAt(Math.min(t + 0.15, 84.5)), behind = walkAt(Math.max(t - 0.15, 72.5));
    const dx = ahead.x - behind.x, dz = ahead.z - behind.z;
    walker.rotation.y = Math.hypot(dx, dz) > 1e-4 ? Math.atan2(dx, dz) : 0.15;
    const phase = w.dist * 3.4; // ~0.54 m steps
    const amp = w.moving ? 0.48 : 0;
    legL.rotation.x = Math.sin(phase) * amp;
    legR.rotation.x = Math.sin(phase + Math.PI) * amp;
    // S14 beat: pause straddling line, right foot lifts & resettles ~74.3-75.3
    const lift = (t > 74.3 && t < 75.3) ? Math.sin(((t - 74.3) / 1.0) * Math.PI) : 0;
    if (lift) { legR.rotation.x -= lift * 0.55; legR.rotation.z = lift * 0.15; }
    else legR.rotation.z = 0;
    // bob while walking
    walker.position.y = w.moving ? Math.abs(Math.sin(phase)) * 0.03 : 0;
    // S15 bend to roots 82.8-84.5 (umbrella tips with torso)
    const bend = smooth((t - 82.8) / 1.7);
    torso.rotation.x = bend * 0.85;
    umbrella.rotation.x = bend * 0.35;
    canopyLight.intensity = 80 * smooth((t - 77.267) / 1.2); // S15 only canopy fill
    // taxi passes behind tree 79-84.5 (x 42 -> 6), parked off-frame otherwise
    const tu = clamp01((t - 79) / 5.5);
    taxi.position.set(lerp(42, 6, tu), 0, 119);
    taxi.rotation.y = 0; // travels -x, tail light at +x rear
  }
  update(61.5);

  return {
    group, update, anchors,
    refs: {
      mapSheet, plaque: plaqueFace, wash, redReflection,
      walker, legL, legR, torso, walkerUmbrellaMesh, umbrellaCanopy: walkerUmbrellaMesh, taxi,
      canopy: canopyAnchor, trunk: trunkAnchor,
    },
  };
}
