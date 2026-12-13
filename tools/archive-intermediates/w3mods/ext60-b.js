// ext60-b — S16-S18 beats 1-2 (84.5-105.6): banyan roots hand sweep, tin-lid macro, shells pull-back.
// Canonical export: build only. Camera lives in camera3d.js.
// Anchors (contract §3.2): banyan.planter/trunk/roots, shops.nightRow, tin, tinLid, hands,
//   woman.redUmbrella, street.taxi. Refs: tinGrp, lidPivot, brushHand, pryThumb, holdL/R,
//   leafPile, womanGrp, taxiGrp, umbrellaGrp, rainPts.
// Events: leaf sweep 86.2-88.4; lid opens 91.2-93.6 (thumb pry right); tin lift-to-lap 94.767-97.8;
//   shells held 98+; pull-back 98-105.6; taxi passes road z~118 from ~100.
const clamp01 = v => Math.min(1, Math.max(0, v));
const ss = (a, b, t) => { const u = clamp01((t - a) / (b - a)); return u * u * (3 - 2 * u); };
const lerp = (a, b, u) => a + (b - a) * u;
function mulberry(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let z = s; z = Math.imul(z ^ (z >>> 15), z | 1); z ^= z + Math.imul(z ^ (z >>> 7), z | 61); return ((z ^ (z >>> 14)) >>> 0) / 4294967296; }; }
const rnd = mulberry(1723);

// contract coords (section 3): planter (20,0.45,108), shops z=128. Tin ground pose = roots SE edge (screen-fit).
const PLANTER = [20, 0.45, 108];
const TIN_GROUND = { x: 20.45, y: 0.52, z: 108.95 };
const TIN_HELD = { x: 20.55, y: 1.0, z: 110.72 };
let T3 = null; // injected THREE namespace, set by build (canvas helpers are module-scope)
const SEAWALL = [20.6, 0.62, 110.35];

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new T3.CanvasTexture(c);
  t.colorSpace = T3.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
function speckle(g, w, h, n, cols, rMax, rndFn) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = cols[(rndFn() * cols.length) | 0];
    g.globalAlpha = 0.25 + rndFn() * 0.6;
    const r = 1 + rndFn() * rMax;
    g.beginPath(); g.arc(rndFn() * w, rndFn() * h, r, 0, 7); g.fill();
  }
  g.globalAlpha = 1;
}
// Lid emblem: cream oval medallion, red sun disc + two batten sails over black hull, gold border, rust + droplets.
function lidTexture() {
  return canvasTex(1024, 720, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#4E8574'); grad.addColorStop(0.5, '#35685E'); grad.addColorStop(1, '#2A564E');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
    speckle(g, w, h, 900, ['#6E3B26', '#7d4a2e', '#22473f', '#5E8A7A'], 5, rnd);
    // gold pinstripe frame
    g.strokeStyle = '#C9A848'; g.lineWidth = 5; g.strokeRect(26, 26, w - 52, h - 52);
    g.strokeStyle = 'rgba(201,168,72,.55)'; g.lineWidth = 2; g.strokeRect(44, 44, w - 88, h - 88);
    // side star motifs
    for (const sx of [80, w - 80]) {
      g.strokeStyle = '#C9A848'; g.lineWidth = 3; g.beginPath();
      for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; g.moveTo(sx, h / 2); g.lineTo(sx + Math.cos(a) * 34, h / 2 + Math.sin(a) * 34); }
      g.stroke(); g.beginPath(); g.arc(sx, h / 2, 30, 0, 7); g.stroke();
    }
    // oval medallion
    const cx = w / 2, cy = h / 2, rx = w * 0.36, ry = h * 0.38;
    g.fillStyle = '#EFE3C8'; g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, 7); g.fill();
    g.strokeStyle = '#C9A848'; g.lineWidth = 7; g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, 7); g.stroke();
    g.lineWidth = 2; g.beginPath(); g.ellipse(cx, cy, rx - 14, ry - 14, 0, 0, 7); g.stroke();
    g.save(); g.beginPath(); g.ellipse(cx, cy, rx - 8, ry - 8, 0, 0, 7); g.clip();
    // distant shore shade
    g.fillStyle = 'rgba(90,120,110,.45)'; g.beginPath(); g.ellipse(cx - 150, cy + ry * 0.55, rx * 0.85, ry * 0.42, 0, 0, 7); g.fill();
    // red sun disc
    g.fillStyle = '#C0392B'; g.beginPath(); g.arc(cx - rx * 0.42, cy - ry * 0.28, ry * 0.34, 0, 7); g.fill();
    // two batten sails (junk): broad fan trapezoids, curved outer edge, cream batten lines
    const sail = (x0, y0, x1, y1) => {
      g.fillStyle = '#B04A38'; g.beginPath();
      g.moveTo(x0, y0 + 20);
      g.quadraticCurveTo(x1 + 30, y0 + 30, x1 + 12, (y0 + y1) / 2);
      g.quadraticCurveTo(x1 + 22, y1 - 14, x1 - 16, y1);
      g.lineTo(x0 + 44, y1);
      g.quadraticCurveTo(x0 + 16, (y0 + y1) / 2, x0, y0 + 20);
      g.closePath(); g.fill();
      g.strokeStyle = 'rgba(240,225,190,.9)'; g.lineWidth = 5;
      for (let i = 1; i < 6; i++) {
        const u = i / 6, yy = lerp(y0 + 22, y1 - 6, u);
        const xl = x0 + 24 + 22 * Math.sin(u * Math.PI), xr = x1 + 6 - 26 * u;
        g.beginPath(); g.moveTo(xl, yy); g.lineTo(xr, yy); g.stroke();
      }
    };
    sail(cx - 120, cy - ry * 0.50, cx + 45, cy + ry * 0.30);
    sail(cx + 40, cy - ry * 0.66, cx + 210, cy + ry * 0.28);
    // black hull
    g.fillStyle = '#26221E'; g.beginPath();
    g.moveTo(cx - rx * 0.62, cy + ry * 0.34); g.lineTo(cx + rx * 0.55, cy + ry * 0.30);
    g.lineTo(cx + rx * 0.66, cy + ry * 0.44); g.lineTo(cx + rx * 0.30, cy + ry * 0.52); g.lineTo(cx - rx * 0.55, cy + ry * 0.50); g.closePath(); g.fill();
    g.fillStyle = '#EFE3C8'; for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(cx - rx * 0.4 + i * 52, cy + ry * 0.43, 6, 0, 7); g.fill(); }
    // water lines
    g.strokeStyle = '#3E5A63'; g.lineWidth = 5;
    for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(cx - rx * 0.55, cy + ry * (0.62 + i * 0.13)); g.lineTo(cx + rx * 0.5, cy + ry * (0.60 + i * 0.13)); g.stroke(); }
    g.restore();
    speckle(g, w, h, 500, ['#6E3B26', '#8a5a34'], 4, rnd);
    // droplets
    g.fillStyle = 'rgba(255,255,255,.75)';
    for (let i = 0; i < 130; i++) { g.beginPath(); g.arc(rnd() * w, rnd() * h, 1 + rnd() * 2.4, 0, 7); g.fill(); }
  });
}
function shellTexture() {
  return canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#E8E2D2'; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 7) { // radial ridges -> vertical stripes in polar UV
      g.fillStyle = (x / 7) % 2 ? 'rgba(120,115,100,.35)' : 'rgba(255,255,250,.35)';
      g.fillRect(x, 0, 3.5, h);
    }
    speckle(g, w, h, 260, ['#9a8d78', '#7a6a58', '#b09a80'], 3, rnd);
    g.strokeStyle = '#2A2622'; g.lineWidth = 9; g.lineCap = 'round';
    g.fillStyle = '#2A2622';
    g.beginPath(); g.arc(w * 0.42, h * 0.52, 10, 0, 7); g.fill();
    g.beginPath(); g.arc(w * 0.58, h * 0.52, 10, 0, 7); g.fill();
    g.beginPath(); g.arc(w * 0.5, h * 0.58, w * 0.11, 0.25 * Math.PI, 0.75 * Math.PI); g.stroke();
  });
}
function labelTexture(text, rot) {
  return canvasTex(512, 192, (g, w, h) => {
    g.fillStyle = '#E4D9BC'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, 120, ['#b09a78', '#8a7a5c'], 3, rnd);
    g.strokeStyle = 'rgba(90,75,55,.5)'; g.lineWidth = 3; g.strokeRect(6, 6, w - 12, h - 12);
    g.fillStyle = '#26221E'; g.font = 'italic 700 108px "Comic Sans MS", cursive, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.save(); g.translate(w / 2, h / 2); g.rotate(rot); g.fillText(text, 0, 6); g.restore();
  });
}
function signTexture(text, bg, fg, sub) {
  const tex = canvasTex(1024, 256, (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    speckle(g, w, h, 90, ['rgba(0,0,0,.5)'], 3, rnd);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '700 118px "Noto Sans CJK SC","Noto Sans CJK","Noto Sans",sans-serif';
    g.fillText(text, w / 2, sub ? h * 0.42 : h * 0.52);
    if (sub) { g.font = '600 52px "Noto Sans",sans-serif'; g.fillText(sub, w / 2, h * 0.78); }
  });
  tex.wrapS = T3.RepeatWrapping; // boards rotated PI to face -z; viewer facing +z sees u increasing screen-right (verified stills)
  return tex;
}
function barkTexture() {
  return canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#4A3E32'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) {
      g.strokeStyle = ['#5d5042', '#382c22', '#6b5d4c', '#2c241c'][(rnd() * 4) | 0];
      g.lineWidth = 2 + rnd() * 7; g.beginPath();
      let x = rnd() * w; g.moveTo(x, 0);
      for (let y = 0; y <= h; y += 64) { x += (rnd() - 0.5) * 26; g.lineTo(x, y); }
      g.stroke();
    }
  });
}
function stoneTexture() {
  return canvasTex(512, 256, (g, w, h) => {
    g.fillStyle = '#4c4f4c'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 64) for (let x = 0; x < w; x += 128) {
      g.fillStyle = ['#565a56', '#43463f', '#5d6058'][(rnd() * 3) | 0];
      g.fillRect(x + 3, y + 3, 122, 58);
    }
    speckle(g, w, h, 300, ['#33362f', '#6a6d64'], 3, rnd);
  });
}
function sandTexture() {
  return canvasTex(512, 384, (g, w, h) => {
    g.fillStyle = '#CBBFA2'; g.fillRect(0, 0, w, h);
    const gr = g.createRadialGradient(w / 2, h / 2, 40, w / 2, h / 2, w * 0.7);
    gr.addColorStop(0, 'rgba(255,244,214,.5)'); gr.addColorStop(1, 'rgba(110,90,60,.45)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    speckle(g, w, h, 700, ['#a68f68', '#8a7550', '#6E3B26'], 3, rnd);
  });
}
function leafTexture() {
  return canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#3A2418'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#5a3d22'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(10, h / 2); g.lineTo(w - 10, h / 2); g.stroke();
    speckle(g, w, h, 60, ['#221C13', '#54402a'], 4, rnd);
  });
}

function makeShell(THREE, radius, tex) {
  const A = THREE.MathUtils.degToRad(72), sec = 30, rings = 9, pos = [], uv = [], idx = [];
  for (let rI = 0; rI <= rings; rI++) {
    const v = rI / rings;
    for (let sI = 0; sI <= sec; sI++) {
      const u = sI / sec, a = (u - 0.5) * 2 * A;
      const edge = 1 + 0.045 * Math.sin(a * 9); // scalloped rim
      const rr = radius * v * edge * (1 - 0.12 * Math.pow(Math.abs(a) / A, 2) * v);
      const x = Math.sin(a) * rr, y = Math.cos(a) * rr * 0.94;
      const z = 0.16 * radius * Math.sin(v * Math.PI * 0.55) + 0.055 * radius * Math.sin(a * 13) * v - 0.35 * radius * Math.pow(Math.sin(a), 2) * v * v;
      pos.push(x, y, z); uv.push(u, v);
    }
  }
  for (let rI = 0; rI < rings; rI++) for (let sI = 0; sI < sec; sI++) {
    const a = rI * (sec + 1) + sI, b = a + 1, c = a + sec + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx); geo.computeVertexNormals();
  return new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, metalness: 0.05, side: THREE.DoubleSide }));
}

function makeHand(THREE, s, skinMat, sleeveMat) {
  const g = new THREE.Group();
  const palm = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 12), skinMat);
  palm.scale.set(0.62 * s, 0.20 * s, 0.82 * s); g.add(palm);
  const fingerGrp = new THREE.Group(); fingerGrp.position.z = 0.34 * s; g.add(fingerGrp);
  for (let i = 0; i < 4; i++) {
    const f = new THREE.Mesh(new THREE.CapsuleGeometry(0.062 * s, 0.34 * s, 3, 8), skinMat);
    f.position.set((-0.24 + i * 0.16) * s, -0.03 * s, 0.20 * s);
    f.rotation.x = Math.PI / 2 + 0.28; f.rotation.z = (i - 1.5) * 0.05;
    fingerGrp.add(f);
  }
  const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.075 * s, 0.30 * s, 3, 8), skinMat);
  thumb.position.set(0.34 * s, -0.04 * s, 0.14 * s); thumb.rotation.set(Math.PI / 2 + 0.5, 0, -0.7); g.add(thumb);
  const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.20 * s, 0.26 * s, 0.9 * s, 12), sleeveMat);
  sleeve.position.set(-0.05 * s, 0.02 * s, -0.62 * s); sleeve.rotation.x = Math.PI / 2 - 0.12; g.add(sleeve);
  g.userData.fingers = fingerGrp;
  return g;
}

export function build(THREE, scene, R) {
  T3 = THREE;
  const group = new THREE.Group(); group.name = 'extB';
  scene.add(group);
  const std = (color, rough = 0.85, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
  const skinMat = std(0xB38972, 0.7);
  const sleeveMat = std(0x1A4547, 0.9);
  const anchors = {}, refs = {};

  // lights (prior modules carry their own; collector may add, kept modest)
  group.add(new THREE.HemisphereLight(0x4a6570, 0x1c2422, 0.75));
  const key = new THREE.DirectionalLight(0xd8cfbc, 1.15); key.position.set(14, 9, 102); group.add(key);
  const glint = new THREE.PointLight(0xffe0b0, 0.3, 3, 2); glint.position.set(20.1, 1.35, 109.3); group.add(glint);

  const anchor = (name, x, y, z, parent = group) => {
    const o = new THREE.Object3D(); o.name = name; o.position.set(x, y, z); parent.add(o); anchors[name] = o; return o;
  };

  // ---- ground / road / seawall ----
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(70, 60), std(0x16211f, 0.75, 0.02));
  ground.rotation.x = -Math.PI / 2; ground.position.set(20, 0, 114); group.add(ground);
  const road = new THREE.Mesh(new THREE.PlaneGeometry(70, 9), std(0x11181a, 0.65, 0.04));
  road.rotation.x = -Math.PI / 2; road.position.set(20, 0.005, 118.5); group.add(road);
  for (const z of [114.2, 122.6]) {
    const line = new THREE.Mesh(new THREE.BoxGeometry(70, 0.012, 0.14), std(0x8a7a3f, 0.6));
    line.position.set(20, 0.012, z); group.add(line);
  }
  const stoneTex = stoneTexture();
  const seawallMesh = new THREE.Mesh(new THREE.BoxGeometry(17, 0.62, 0.9), new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.8 }));
  seawallMesh.position.set(20.6, 0.31, SEAWALL[2]); group.add(seawallMesh);

  // ---- planter, trunk, roots, canopy ----
  const planterA = anchor('banyan.planter', ...PLANTER);
  const planter = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.55, 0.45, 24), new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.85 }));
  planter.position.set(0, -0.225, 0); planterA.add(planter);
  const soil = new THREE.Mesh(new THREE.CircleGeometry(1.42, 24), std(0x1a120b, 1));
  soil.rotation.x = -Math.PI / 2; soil.position.y = 0.005; planterA.add(soil);
  const trunkA = anchor('banyan.trunk', PLANTER[0], PLANTER[1], PLANTER[2]);
  const barkT = (() => { const t = barkTexture(); return t; })();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.52, 3.4, 14), new THREE.MeshStandardMaterial({ map: barkT, roughness: 0.95 }));
  trunk.position.y = 1.7; trunkA.add(trunk);
  const canopyA = anchor('banyan.canopy', PLANTER[0], PLANTER[1] + 3.2, PLANTER[2]);
  const leafMat = std(0x314329, 1);
  for (let i = 0; i < 7; i++) {
    const blob = new THREE.Mesh(new THREE.IcosahedronGeometry(0.9 + rnd() * 0.8, 1), leafMat);
    blob.position.set((rnd() - 0.5) * 3.4, rnd() * 1.4, (rnd() - 0.5) * 3.0);
    blob.scale.y = 0.55; canopyA.add(blob);
  }
  const rootsA = anchor('banyan.roots', 20.3, 0.52, 108.6);
  const rootMat = new THREE.MeshStandardMaterial({ map: barkT, roughness: 0.95 });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + rnd() * 0.4, len = 0.9 + rnd() * 0.9;
    const pts = [];
    for (let k = 0; k <= 4; k++) {
      const u = k / 4;
      pts.push(new THREE.Vector3(
        PLANTER[0] + Math.cos(a) * 0.3 * (1 - u) + Math.cos(a) * len * u,
        PLANTER[1] + 0.22 * (1 - u) - 0.45 * u * u + 0.06 * Math.sin(u * 9 + i),
        PLANTER[2] + Math.sin(a) * 0.3 * (1 - u) + Math.sin(a) * len * u));
    }
    const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 0.075 - 0.01 * (i % 3), 7), rootMat);
    rootsA.add(tube); tube.position.set(-0.3, 0, -0.6);
  }

  // ---- south shops + signs (z=128, facing -z) ----
  const shopsA = anchor('shops.nightRow', 20, 0, 128);
  const signDefs = [
    { text: '停車場入口', sub: 'PARKING', bg: '#23282c', fg: '#e8ecea', x: 15.2, y: 3.3, w: 5.2 },
    { text: '大安藥房', sub: 'TAK ON PHARMACY', bg: '#1d4a47', fg: '#eef3ee', x: 24.8, y: 3.1, w: 4.4 },
  ];
  refs.signs = [];
  for (let i = 0; i < 3; i++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(7.5, 5.2, 1.2), std([0x2a2f30, 0x232b2c, 0x2e2a26][i], 0.9));
    b.position.set(14.5 + i * 8, 2.6, 0.8); shopsA.add(b);
    const win = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 1.5), new THREE.MeshStandardMaterial({ color: 0x36494c, emissive: 0x9fc4bd, emissiveIntensity: 0.35, roughness: 0.4 }));
    win.position.set(14.5 + i * 8, 1.7, 0.18); win.rotation.y = Math.PI; shopsA.add(win);
  }
  for (const s of signDefs) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(s.w, s.w * 0.25),
      new THREE.MeshStandardMaterial({ map: signTexture(s.text, s.bg, s.fg, s.sub), roughness: 0.6, emissive: 0xffffff, emissiveMap: null, emissiveIntensity: 0 }));
    m.material.emissiveMap = m.material.map; m.material.emissive = new THREE.Color(0x999999);
    m.position.set(s.x - 20, s.y, 0.14); m.rotation.y = Math.PI; shopsA.add(m); refs.signs.push(m);
  }

  // ---- tin with lid, shells, labels, ribbon ----
  const tinA = anchor('tin', TIN_GROUND.x, TIN_GROUND.y, TIN_GROUND.z);
  const tinGrp = new THREE.Group(); tinA.add(tinGrp); refs.tinGrp = tinGrp;
  const TW = 0.34, TD = 0.24, TH = 0.09;
  const sideTexC = canvasTex(512, 128, (g, w, h) => {
    g.fillStyle = '#2E6B66'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#C9A848'; g.fillRect(0, 18, w, 4); g.fillRect(0, h - 22, w, 4);
    speckle(g, w, h, 260, ['#6E3B26', '#22473f'], 4, rnd);
    const gr = g.createLinearGradient(0, h * 0.6, 0, h); gr.addColorStop(0, 'rgba(110,59,38,0)'); gr.addColorStop(1, 'rgba(110,59,38,.75)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
  const sideMat = new THREE.MeshStandardMaterial({ map: sideTexC, roughness: 0.5, metalness: 0.35, side: THREE.DoubleSide }); // P0-4: tin interiors visible from above
  // open-top tin: bottom + 4 outer walls (solid box top would hide shells)
  const tinBottom = new THREE.Mesh(new THREE.BoxGeometry(TW, 0.014, TD), sideMat);
  tinBottom.position.y = -TH / 2 + 0.007; tinGrp.add(tinBottom);
  for (const [w2, x, z, ry] of [[TW, 0, TD / 2, 0], [TW, 0, -TD / 2, Math.PI], [TD, TW / 2, 0, Math.PI / 2], [TD, -TW / 2, 0, -Math.PI / 2]]) {
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(w2, TH), sideMat);
    wall.position.set(x, 0, z); wall.rotation.y = ry; tinGrp.add(wall);
  }
  const innerMat = std(0x24473f, 0.6, 0.3);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(TW - 0.02, TD - 0.02), new THREE.MeshStandardMaterial({ map: sandTexture(), roughness: 0.95 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = TH / 2 - 0.02; tinGrp.add(floor);
  for (const [w2, h2, x, z, ry] of [[TW - 0.02, 0.035, 0, TD / 2 - 0.01, Math.PI], [TW - 0.02, 0.035, 0, -TD / 2 + 0.01, 0], [TD - 0.02, 0.035, -TW / 2 + 0.01, 0, Math.PI / 2], [TD - 0.02, 0.035, TW / 2 - 0.01, 0, -Math.PI / 2]]) {
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(w2, h2), innerMat);
    wall.position.set(x, TH / 2 - 0.017, z); wall.rotation.y = ry; tinGrp.add(wall);
  }
  // shells + labels + ribbon (flat inside tin, local +z = front/south edge)
  const shellTex = shellTexture();
  const shellMat = new THREE.MeshStandardMaterial({ map: shellTex, roughness: 0.5, metalness: 0.05, side: THREE.DoubleSide, emissive: 0x35302a, emissiveMap: shellTex, emissiveIntensity: 0.7 });
  const shellL = makeShell(THREE, 0.102, shellTex); shellL.material = shellMat;
  shellL.rotation.x = -Math.PI / 2 + 0.12; shellL.rotation.z = 0.15;
  shellL.position.set(-0.06, TH / 2 - 0.024, 0.005); tinGrp.add(shellL); // dome top stays below closed lid
  const shellS = makeShell(THREE, 0.068, shellTex); shellS.material = shellMat;
  shellS.rotation.x = -Math.PI / 2 + 0.12; shellS.rotation.z = -0.1;
  shellS.position.set(0.08, TH / 2 - 0.024, 0.01); tinGrp.add(shellS);
  refs.shellBig = shellL; refs.shellSmall = shellS;
  const labelM = (txt, rot) => new THREE.Mesh(new THREE.PlaneGeometry(txt === 'Daddy' ? 0.105 : 0.07, 0.04),
    new THREE.MeshStandardMaterial({ map: labelTexture(txt, rot), roughness: 0.95 }));
  const labD = labelM('Daddy', -0.04); labD.rotation.x = -Math.PI / 2; labD.rotation.z = 0.12;
  labD.position.set(-0.055, TH / 2 - 0.008, 0.082); tinGrp.add(labD);
  const labM2 = labelM('Me', -0.18); labM2.rotation.x = -Math.PI / 2; labM2.rotation.z = -0.22;
  labM2.position.set(0.085, TH / 2 - 0.008, 0.078); tinGrp.add(labM2);
  const ribbonMat = std(0xB03028, 0.7);
  const ribbon = new THREE.Group(); ribbon.position.set(0.14, TH / 2 - 0.006, 0.015); tinGrp.add(ribbon);
  for (const [rx, rz, ry] of [[0.012, -0.014, 0.5], [-0.004, 0.016, -0.8]]) {
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.005, 6, 14), ribbonMat);
    loop.position.set(rx, 0.004, rz); loop.rotation.set(Math.PI / 2.4, 0, ry); ribbon.add(loop);
  }
  for (const [rz, ry] of [[0.03, 0.7], [0.042, 1.2]]) {
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.003, 0.045), ribbonMat);
    tail.position.set(0.006, 0, rz); tail.rotation.y = ry; ribbon.add(tail);
  }
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.009, 8, 8), ribbonMat); ribbon.add(knot);
  refs.ribbon = ribbon;
  // lid on hinge pivot (back/north edge)
  const lidA = anchor('tinLid', 0, TH / 2, -TD / 2, tinGrp);
  const lidPivot = new THREE.Group(); lidA.add(lidPivot); refs.lidPivot = lidA;
  const lidTex = lidTexture(); lidTex.anisotropy = 8; // no UV rotation: south-side macro camera reads emblem upright (verified against stills)
  const lidTopMat = new THREE.MeshStandardMaterial({ map: lidTex, roughness: 0.42, metalness: 0.3 });
  const lidSideMat = std(0x35685E, 0.5, 0.3);
  const lidUnderMat = std(0x51685c, 0.6, 0.3);
  const lid = new THREE.Mesh(new THREE.BoxGeometry(TW + 0.006, 0.013, TD + 0.006),
    [lidSideMat, lidSideMat, lidTopMat, lidUnderMat, lidSideMat, lidSideMat]);
  lid.position.set(0, 0.007, (TD + 0.006) / 2); lidPivot.add(lid);
  // thumb pry at front-right edge (macro tail only; whole hand would swamp the lid)
  const handsA = anchor('hands', TIN_GROUND.x, TIN_GROUND.y, TIN_GROUND.z);
  const pry = new THREE.Group();
  const pryThumbMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.021, 0.055, 4, 10), skinMat); pry.add(pryThumbMesh);
  const pryPalm = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 10), skinMat);
  pryPalm.scale.set(1.1, 0.55, 1.5); pryPalm.position.set(0.012, -0.028, 0.06); pry.add(pryPalm);
  pry.position.set(TW / 2 - 0.03, TH / 2 + 0.005, TD / 2 + 0.012);
  pry.rotation.set(1.15, 0, -0.35); tinGrp.add(pry); refs.pryThumb = pry;
  // holding hands (E3), cradling tin sides, sleeves trailing toward woman (-z local back)
  const holdL = makeHand(THREE, 0.34, skinMat, sleeveMat);
  holdL.position.set(-TW / 2 - 0.045, -0.015, 0.01); holdL.rotation.set(0.35, 0.7, 1.3); tinGrp.add(holdL);
  const holdR = makeHand(THREE, 0.34, skinMat, sleeveMat);
  holdR.position.set(TW / 2 + 0.045, -0.015, 0.01); holdR.rotation.set(0.35, -0.7, -1.3); tinGrp.add(holdR);
  refs.holdL = holdL; refs.holdR = holdR;

  // ---- dry leaf pile over tin (sweeps away 86.2-88.4) ----
  const leafTex = leafTexture();
  const leafGeo = new THREE.PlaneGeometry(0.11, 0.07, 3, 2);
  { const p = leafGeo.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, 0.012 * Math.sin(p.getX(i) * 20)); leafGeo.computeVertexNormals(); }
  const leafMat2 = new THREE.MeshStandardMaterial({ map: leafTex, roughness: 1, side: THREE.DoubleSide });
  const leafPile = new THREE.Group(); group.add(leafPile); refs.leafPile = leafPile;
  const leafRecs = [];
  const lr = mulberry(99);
  for (let i = 0; i < 30; i++) {
    const m = new THREE.Mesh(leafGeo, leafMat2);
    const bx = TIN_GROUND.x + (lr() - 0.5) * 0.42, bz = TIN_GROUND.z + (lr() - 0.5) * 0.30;
    const by = TIN_GROUND.y + TH / 2 + 0.016 + lr() * 0.02;
    m.position.set(bx, by, bz); m.rotation.set(-Math.PI / 2 + (lr() - 0.5) * 0.7, 0, lr() * Math.PI * 2);
    leafPile.add(m);
    leafRecs.push({ m, bx, by, bz, dx: -0.22 - lr() * 0.25, dz: (lr() - 0.5) * 0.3, spin: (lr() - 0.5) * 2.4 });
  }
  // static soil leaves
  for (let i = 0; i < 22; i++) {
    const m = new THREE.Mesh(leafGeo, leafMat2);
    m.position.set(20 + (lr() - 0.5) * 3.2, 0.47 + lr() * 0.02, 108 + (lr() - 0.5) * 3.0);
    m.rotation.set(-Math.PI / 2 + (lr() - 0.5) * 0.5, 0, lr() * 6.3); group.add(m);
  }

  // ---- brush hand (E1) ----
  const brush = makeHand(THREE, 0.42, skinMat, sleeveMat);
  group.add(brush); refs.brushHand = brush;

  // ---- woman seated on seawall, back to camera, facing +z (south) ----
  const woman = new THREE.Group(); woman.position.set(SEAWALL[0] + 0.1, SEAWALL[1], SEAWALL[2] - 0.15); group.add(woman); refs.womanGrp = woman;
  const coatMat = std(0x1B3F3E, 0.9);
  const coat = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.31, 0.60, 14), coatMat);
  coat.position.y = 0.33; woman.add(coat);
  const shoulders = new THREE.Mesh(new THREE.SphereGeometry(0.23, 14, 10), coatMat);
  shoulders.scale.set(1.15, 0.62, 0.8); shoulders.position.y = 0.66; woman.add(shoulders);
  const hood = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.05, 8, 16, Math.PI * 1.25), coatMat);
  hood.position.set(0, 0.72, -0.10); hood.rotation.set(0.5, 0, Math.PI * 0.88); woman.add(hood);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 12), skinMat);
  head.position.set(0, 0.88, 0.01); woman.add(head);
  const hairTex = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#8b9096'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 120; i++) { g.strokeStyle = ['#8f959c', '#c7ccd1', '#7c8288'][(rnd() * 3) | 0]; g.lineWidth = 2 + rnd() * 3; g.beginPath(); const x = rnd() * w; g.moveTo(x, 0); g.lineTo(x + (rnd() - 0.5) * 40, h); g.stroke(); }
  });
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.128, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62),
    new THREE.MeshStandardMaterial({ map: hairTex, roughness: 0.95 }));
  hair.position.set(0, 0.905, -0.015); hair.rotation.x = -0.55; woman.add(hair);
  for (const sgn of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.045, 0.60, 10), coatMat);
    arm.position.set(sgn * 0.215, 0.49, 0.285); arm.rotation.set(-1.05, 0, sgn * 0.08); woman.add(arm);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.06, 0.34, 10), std(0x22302e, 0.95));
    thigh.position.set(sgn * 0.11, 0.02, 0.22); thigh.rotation.x = Math.PI / 2 - 0.15; woman.add(thigh);
  }

  // ---- planted red umbrella in seawall (right FG in pull-back) ----
  const umbA = anchor('woman.redUmbrella', 19.55, SEAWALL[1], SEAWALL[2] + 0.5); // west of woman = screen-right when facing south
  const umb = new THREE.Group(); umbA.add(umb); refs.umbrellaGrp = umb;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.35, 8), std(0x2c2c2c, 0.5, 0.6));
  shaft.position.y = 0.58; umb.add(shaft);
  const canopyMat = std(0xC0271B, 0.65);
  const canopy = new THREE.Mesh(new THREE.ConeGeometry(0.60, 0.22, 8, 1, true), new THREE.MeshStandardMaterial({ color: 0xC0271B, roughness: 0.65, side: THREE.DoubleSide }));
  canopy.position.y = 1.22; umb.add(canopy);
  umb.rotation.z = 0.22; umb.rotation.x = -0.10;

  // ---- red taxi on road (tail passes ~102-105.6) ----
  const taxiA = anchor('street.taxi', 26, 0, 118.5);
  const taxi = new THREE.Group(); taxiA.add(taxi); refs.taxiGrp = taxi;
  const taxiMat = std(0xA81E1E, 0.35, 0.4);
  const tbody = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.62, 1.55), taxiMat); tbody.position.y = 0.55; taxi.add(tbody);
  const tcab = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.52, 1.42), std(0x24333a, 0.25, 0.4)); tcab.position.set(-0.25, 1.08, 0); taxi.add(tcab);
  const troof = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.06, 1.3), taxiMat); troof.position.set(-0.25, 1.37, 0); taxi.add(troof);
  const wheelG = new THREE.CylinderGeometry(0.27, 0.27, 0.18, 14);
  for (const [wx, wz] of [[1.25, 0.78], [1.25, -0.78], [-1.25, 0.78], [-1.25, -0.78]]) {
    const wh = new THREE.Mesh(wheelG, std(0x141414, 0.9)); wh.rotation.x = Math.PI / 2; wh.position.set(wx, 0.27, wz); taxi.add(wh);
  }
  for (const sgn of [-1, 1]) { // tail lights on +x rear (car heads -x)
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.42),
      new THREE.MeshStandardMaterial({ color: 0x7a0f0f, emissive: 0xff2a1a, emissiveIntensity: 2.2 }));
    tl.position.set(1.82, 0.68, sgn * 0.5); taxi.add(tl);
  }
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.18), std(0xe8e8e2, 0.6));
  plate.position.set(1.815, 0.52, 0); plate.rotation.y = Math.PI / 2; taxi.add(plate);

  // ---- rain (deterministic function of t) ----
  const RAIN_N = 260;
  const rainPos = new Float32Array(RAIN_N * 3);
  const rainSeed = mulberry(7);
  const rainBase = [];
  for (let i = 0; i < RAIN_N; i++) rainBase.push([16 + rainSeed() * 10, rainSeed() * 3.2, 104 + rainSeed() * 18, rainSeed()]);
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rainPts = new THREE.Points(rainGeo, new THREE.PointsMaterial({ color: 0xbdd2d8, size: 0.035, transparent: true, opacity: 0.5 }));
  group.add(rainPts); refs.rainPts = rainPts;

  const GROUND_E = new THREE.Euler(0.05, -0.35, 0.02);
  const HELD_E = new THREE.Euler(-0.18, 0.05, 0.03);

  function update(t) {
    group.visible = 105.6 > t;
    // leaf sweep 86.2-88.4
    const sweep = ss(86.2, 88.4, t);
    for (const r of leafRecs) {
      r.m.position.set(r.bx + r.dx * sweep, r.by - 0.09 * sweep * sweep, r.bz + r.dz * sweep);
      r.m.rotation.y = r.spin * sweep;
    }
    leafPile.visible = t < 89.6;
    // brush hand: enters from west, contacts leaves, sweeps them westward, exits low-west
    const inU = ss(84.5, 86.2, t), outU = ss(87.8, 89.2, t);
    const bx = lerp(lerp(19.45, 19.92, inU), 19.62, sweep) - 0.55 * outU;
    const bz = 108.98;
    const by = 0.68 - 0.04 * sweep - 0.28 * outU;
    brush.position.set(bx, by, bz);
    brush.rotation.set(-0.20 - 0.25 * sweep, 0.95, 0.10);
    brush.visible = t < 89.2;
    if (brush.userData.fingers) brush.userData.fingers.rotation.x = -0.5 * sweep;
    // tin pose: ground -> lap between 94.767 and 97.8
    const lift = ss(94.767, 97.8, t);
    tinA.position.lerpVectors(TIN_GROUND, TIN_HELD, lift);
    tinGrp.rotation.set(lerp(GROUND_E.x, HELD_E.x, lift), lerp(GROUND_E.y, HELD_E.y, lift), lerp(GROUND_E.z, HELD_E.z, lift));
    // lid opens 91.2-93.6
    const open = ss(91.2, 93.6, t) * 1.22;
    lidPivot.rotation.x = -open;
    pry.visible = t >= 91.0 && 93.6 > t;
    pry.position.y = TH / 2 + 0.005 + 0.035 * ss(91.2, 93.6, t);
    const holding = t >= 94.767;
    holdL.visible = holdR.visible = holding;
    // taxi: enters right ~100, tail crosses frame by 105.6 (heads -x on z=118.5)
    const taxiU = clamp01((t - 100.5) / 4.5);
    taxiA.position.x = lerp(32, 13.5, taxiU);
    taxi.visible = t > 100.5;
    // rain fall (pure function of t)
    for (let i = 0; i < RAIN_N; i++) {
      const b = rainBase[i];
      const yy = 3.2 - ((b[3] * 3.2 + t * 2.6) % 3.2);
      rainPos[i * 3] = b[0] + yy * 0.12; rainPos[i * 3 + 1] = yy; rainPos[i * 3 + 2] = b[2];
    }
    rainGeo.attributes.position.needsUpdate = true;
    rainPts.visible = t < 105.7;
  }
  update(84.5);
  return { group, update, anchors, refs };
}

