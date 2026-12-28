// ext60-c.js — S18 beats 3-5 (105-122.767): night street dissolves to
// seawall sunset memory, fade to black, title card. Ext-C local frame:
// seawall near origin, camera seaward -Z (CONTRACT §3.1). Designed at fov 40.
// Export: build (canonical, no aliases). Camera keys owned by camera3d.
// Anchors (§3.2): extc.seawall, extc.tree, extc.sea, extc.junks, extc.fatherChild.
// refs: oldFigure, youngMan, youngWoman, junks, sunSprite, titlePlane,
//       titleBackdrop, seaMat, skyMat.
// Timeline: dissolve-in 105-107.2; old woman alone -> young couple crossfade
// 109-109.9; embrace lean 111.5-114.5; fade black (all mats) 116.8-117.6;
// title in 117.4-118.4, holds, ghost ≤10% at 122.77.

export function build(THREE, scene, R) {
  const group = new THREE.Group();
  group.name = 'extc';
  scene.add(group);
  const MATS = [];
  const M = (mat, kind = 'world') => {
    mat.transparent = true;
    MATS.push({ mat, kind, base: mat.opacity == null ? 1 : mat.opacity });
    return mat;
  };
  const basic = (color, kind, opts = {}) => M(new THREE.MeshBasicMaterial({ color, ...opts }), kind);
  const lam = (color, kind, opts = {}) =>
    M(new THREE.MeshStandardMaterial({ color, roughness: 0.95, metalness: 0, ...opts }), kind);
  const clamp01 = (v) => Math.min(1, Math.max(0, v));
  const smooth = (a, b, t) => { const u = clamp01((t - a) / (b - a)); return u * u * (3 - 2 * u); };
  const canvasTex = (w, h, draw) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };
  let seed = 1723;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

  const anchors = {};
  const anchor = (name, x, y, z) => {
    const o = new THREE.Object3D(); o.name = name; o.position.set(x, y, z);
    group.add(o); anchors[name] = o; return o;
  };

  // ---------- sky: warm 0xffe0ae ----------
  const skyTex = canvasTex(16, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#ffe0ae'); gr.addColorStop(0.55, '#ffdfae');
    gr.addColorStop(0.82, '#fad9a4'); gr.addColorStop(1, '#f2c38b');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
  const skyMat = M(new THREE.MeshBasicMaterial({ map: skyTex }));
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(900, 280), skyMat);
  sky.position.set(0, 70, -242); group.add(sky);

  // ---------- sun sprite ----------
  const sunTex = canvasTex(256, 256, (g) => {
    const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    gr.addColorStop(0, 'rgba(255,252,238,1)');
    gr.addColorStop(0.18, 'rgba(255,240,200,0.85)');
    gr.addColorStop(0.45, 'rgba(255,214,150,0.35)');
    gr.addColorStop(1, 'rgba(255,200,130,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  });
  const sunSprite = new THREE.Sprite(M(new THREE.SpriteMaterial({ map: sunTex, depthWrite: false })));
  sunSprite.position.set(26, 17, -120); sunSprite.scale.set(95, 95, 1);
  group.add(sunSprite);
  const cloudTex = canvasTex(256, 128, (g) => {
    const gr = g.createRadialGradient(128, 64, 4, 128, 64, 120);
    gr.addColorStop(0, 'rgba(255,244,220,0.85)');
    gr.addColorStop(0.6, 'rgba(252,225,190,0.4)');
    gr.addColorStop(1, 'rgba(252,225,190,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 128);
  });
  for (const [cx, cy, cz, cs] of [[-70, 42, -190, 130], [55, 52, -200, 160], [120, 30, -185, 100], [-130, 30, -195, 110]]) {
    const cl = new THREE.Sprite(M(new THREE.SpriteMaterial({ map: cloudTex, transparent: true, opacity: 0.55, depthWrite: false })));
    cl.position.set(cx, cy, cz); cl.scale.set(cs, cs * 0.32, 1);
    group.add(cl);
  }

  // ---------- ridges ----------
  const ridge = (pts, color, z, op) => {
    const s = new THREE.Shape();
    s.moveTo(pts[0][0], 0);
    for (const [x, y] of pts) s.lineTo(x, y);
    s.lineTo(pts[pts.length - 1][0], 0); s.lineTo(pts[0][0], 0);
    const m = new THREE.Mesh(new THREE.ShapeGeometry(s), basic(color, 'world', { opacity: op }));
    m.position.set(0, 0.4, z); group.add(m);
  };
  ridge([[-240, 6], [-180, 13], [-140, 20], [-105, 12], [-70, 7], [-30, 9], [10, 5], [60, 8], [120, 6], [190, 9], [240, 5]],     0xc7bda9, -205, 0.5);
  ridge([[-240, 4], [-170, 10], [-125, 24], [-95, 14], [-55, 8], [-5, 11], [50, 7], [110, 10], [165, 26], [210, 15], [240, 7]],     0xaebbb5, -175, 0.75);
  ridge([[-240, 3], [-150, 6], [-80, 5], [0, 7], [80, 5], [150, 4], [240, 6]],     0xa7b4b8, -145, 0.7);

  // ---------- sea + sun glitter ----------
  const seaTex = canvasTex(512, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#dcbd8f'); gr.addColorStop(1, '#c0a07c');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,240,205,0.5)';
    for (let i = 0; i < 1500; i++) g.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 9, 1.4);
  });
  seaTex.wrapS = seaTex.wrapT = THREE.RepeatWrapping;
  seaTex.repeat.set(6, 6);
  const seaAnchor = anchor('extc.sea', 0, 0.5, -60);
  const seaMat = M(new THREE.MeshBasicMaterial({ map: seaTex }));
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(700, 260), seaMat);
  sea.rotation.x = -Math.PI / 2; sea.position.set(0, 0, -68);
  seaAnchor.add(sea);

  const glitTex = canvasTex(256, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      const y = rnd() * h, spread = 20 + (y / h) * 90;
      g.fillStyle = `rgba(255,242,205,${0.25 + rnd() * 0.5})`;
      g.fillRect(w / 2 + (rnd() - 0.5) * spread, y, 3 + rnd() * 14, 1.6);
    }
  });
  const glit = new THREE.Mesh(new THREE.PlaneGeometry(22, 95),
    M(new THREE.MeshBasicMaterial({ map: glitTex, transparent: true, opacity: 0.75, depthWrite: false })));
  glit.rotation.x = -Math.PI / 2; glit.position.set(12, 0.6, -48);
  group.add(glit);

  // ---------- junks: orange sails, unlit basic ----------
  const sailTex = canvasTex(128, 256, (g, w, h) => {
    g.fillStyle = '#e8862a'; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(150,70,20,0.55)';
    for (let y = 18; y < h; y += 30) g.fillRect(0, y, w, 3);
  });
  const sailMat = M(new THREE.MeshBasicMaterial({ map: sailTex, side: THREE.DoubleSide }));
  const hullMat = lam(0x4a3421, 'world');
  const junkAnchor = anchor('extc.junks', 13, 0.5, -38);
  const junks = [];
  function makeJunk(scale, plain) {
    const j = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.45, 11, 8, 1), hullMat);
    hull.rotation.z = Math.PI / 2; hull.scale.set(1, 1, 0.55); hull.position.y = 0.75;
    j.add(hull);
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.1, 1.5), hullMat);
    cabin.position.set(0.6, 1.35, 0); j.add(cabin);
    if (!plain) {
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 7.2, 6), hullMat);
      mast.position.set(-0.6, 4, -0.18); j.add(mast);
      const mast2 = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 5.6, 6), hullMat);
      mast2.position.set(3.4, 3.2, -0.18); j.add(mast2);
      const sailShape = (w2, h2) => {
        const s = new THREE.Shape();
        s.moveTo(0, 0); s.lineTo(w2, 0.4); s.lineTo(w2 * 0.82, h2);
        s.quadraticCurveTo(w2 * 0.3, h2 * 1.06, 0, h2 * 0.92); s.lineTo(0, 0);
        return new THREE.ShapeGeometry(s);
      };
      const s1 = new THREE.Mesh(sailShape(4.6, 6.4), sailMat);
      s1.position.set(-2.9, 1.1, 0); j.add(s1);
      const s2 = new THREE.Mesh(sailShape(3.2, 4.6), sailMat);
      s2.position.set(1.8, 1.1, 0); j.add(s2);
    }
    j.scale.setScalar(scale);
    return j;
  }
  const junkDefs = [
    { p: [13, 0.5, -38], s: 1, ph: 0 },
    { p: [40, 0.5, -80], s: 0.62, ph: 2.1 },
    { p: [-6.5, 0.5, -55], s: 0.5, ph: 4.0, plain: true },
  ];
  for (const d of junkDefs) {
    const j = makeJunk(d.s, d.plain);
    j.position.set(...d.p); j.userData = { baseY: d.p[1], ph: d.ph };
    junkAnchor.parent.add(j); junks.push(j);
  }

  // ---------- seawall + foreground pavement ----------
  const wallAnchor = anchor('extc.seawall', 0, 1.25, 3.2);
  const wallTex = canvasTex(512, 128, (g, w, h) => {
    g.fillStyle = '#33322f'; g.fillRect(0, 0, w, h);
    let s2 = 99; const r2 = () => { s2 = (s2 * 16807) % 2147483647; return s2 / 2147483647; };
    for (let row = 0; row < 2; row++) for (let x = (row ? -40 : 0); x < w; x += 86) {
      const v = 62 + Math.floor(r2() * 26);
      g.fillStyle = `rgb(${v},${v - 1},${v - 5})`;
      g.fillRect(x + 3, row * 64 + 3, 80, 58);
    }
  });
  wallTex.wrapS = THREE.RepeatWrapping; wallTex.repeat.set(5, 1);
  const wallMat = M(new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.95 }));
  const wall = new THREE.Mesh(new THREE.BoxGeometry(34, 1.25, 1.7), wallMat);
  wall.position.set(0, 0.625, 3.2); wallAnchor.parent.add(wall);
  const wallTop = new THREE.Mesh(new THREE.BoxGeometry(34, 0.14, 2.0), lam(0x3b3a36, 'world'));
  wallTop.position.set(0, 1.32, 3.2); wallAnchor.parent.add(wallTop);

  const pave = new THREE.Mesh(new THREE.PlaneGeometry(40, 16), lam(0x1e1f1e, 'world'));
  pave.rotation.x = -Math.PI / 2; pave.position.set(0, 0, 7.5);
  group.add(pave);

  const grassMat = lam(0x3a5226, 'world');
  for (let i = 0; i < 26; i++) {
    const blade = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.2 + rnd() * 0.16, 5), grassMat);
    blade.position.set(-7 + rnd() * 14, 0.1, 4.25 + rnd() * 0.5);
    blade.rotation.z = (rnd() - 0.5) * 0.7;
    group.add(blade);
  }

  // ---------- tree (left, trunk screen x18-30%) ----------
  const treeAnchor = anchor('extc.tree', -2.0, 0, 3.6);
  const barkMat = lam(0x4a3826, 'world');
  const leafMats = [lam(0x7fa34a, 'world'), lam(0x5d7d35, 'world'), lam(0x93b45c, 'world')];
  const tree = new THREE.Group(); tree.position.set(-2.0, 0, 3.6); group.add(tree);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.78, 4.6, 10), barkMat);
  trunk.position.y = 2.3; trunk.rotation.z = 0.04; tree.add(trunk);
  const branch = (x, y, z, len, rz, rx) => {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.2, len, 7), barkMat);
    b.position.set(x, y, z); b.rotation.set(rx, 0, rz); tree.add(b);
  };
  branch(-1.3, 5.0, 0, 3.4, 1.15, 0.1); branch(1.4, 5.1, -0.2, 3.6, -1.2, 0);
  branch(0.3, 5.4, 0.3, 2.8, -0.25, 0.5); branch(-0.6, 5.2, -0.4, 2.6, 0.7, -0.4);
  const canopy = new THREE.Group(); canopy.position.set(0, 5.0, 0); tree.add(canopy);
  for (let i = 0; i < 30; i++) {
    const blob = new THREE.Mesh(new THREE.IcosahedronGeometry(0.28 + rnd() * 0.3, 1),
      leafMats[i % 3]);
    blob.position.set(-3.4 + rnd() * 8.4, -0.7 + rnd() * 1.9, -1 + rnd() * 2);
    blob.scale.set(1.25, 0.85, 1);
    canopy.add(blob);
  }
  for (let i = 0; i < 5; i++) {
    const vine = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.9 + rnd() * 0.7, 4), barkMat);
    vine.position.set(-1.8 + rnd() * 3.6, -1.1, 0.4 + rnd() * 0.8);
    canopy.add(vine);
  }

  // ---------- figures (backs to camera, seated on seawall, facing -Z) ----------
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  function limb(a, b, r, mat) {
    const dir = V3(b.x - a.x, b.y - a.y, b.z - a.z);
    const len = dir.length();
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, Math.max(0.01, len - r), 3, 8), mat);
    m.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    m.quaternion.setFromUnitVectors(V3(0, 1, 0), dir.normalize());
    return m;
  }
  function figure({ kind, shirt, trousers, skinC, hairC, bulk, sitH, bun }) {
    const g = new THREE.Group();
    const shirtM = lam(shirt, kind), skinM = lam(skinC, kind), hairM = lam(hairC, kind);
    const trouserM = lam(trousers, kind);
    const torso = new THREE.Group(); torso.position.y = 0.05; g.add(torso);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.17 * bulk, 0.24 * bulk, sitH, 12), shirtM);
    body.position.y = sitH / 2; body.scale.z = 0.78; torso.add(body);
    const shoulders = new THREE.Mesh(new THREE.SphereGeometry(0.2 * bulk, 12, 10), shirtM);
    shoulders.position.y = sitH - 0.04; shoulders.scale.set(1.15, 0.55, 0.75); torso.add(shoulders);
    const headG = new THREE.Group(); headG.position.y = sitH + 0.12; torso.add(headG);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.12, 8), skinM);
    neck.position.y = -0.04; headG.add(neck);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), skinM);
    head.scale.set(0.92, 1.12, 0.98); head.position.y = 0.1; headG.add(head);
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 12), hairM);
    hair.scale.set(0.95, 1.08, 1.0); hair.position.set(0, 0.13, 0.035); headG.add(hair);
    if (bun) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), hairM);
      b.position.set(0, 0.2, 0.15); headG.add(b);
    }
    // seated legs: thighs forward (-Z) over wall edge, shins down far side
    for (const s of [-1, 1]) {
      g.add(limb(V3(s * 0.11, 0.03, -0.05), V3(s * 0.13, -0.02, -0.46), 0.075, trouserM));
      g.add(limb(V3(s * 0.13, -0.02, -0.46), V3(s * 0.13, -0.45, -0.5), 0.06, trouserM));
    }
    return { g, torso, headG, shirtM, skinM, hairM, trouserM };
  }

  const coupleAnchor = anchor('extc.fatherChild', 0.4, 1.39, 3.55);

  // OLD: grey-haired woman alone in teal coat (visible 105, crossfades out 109-109.9)
  const oldF = figure({ kind: 'old', shirt: 0x1f4a48, trousers: 0x22332f, skinC: 0xb38972, hairC: 0xb9bdc2, bulk: 1.18, sitH: 0.62, bun: false });
  oldF.g.position.set(0.4, 1.39, 3.55); oldF.torso.rotation.x = -0.14;
  oldF.torso.add(limb(V3(-0.3, 0.58, 0), V3(-0.38, 0.05, 0.14), 0.07, oldF.shirtM));
  oldF.torso.add(limb(V3(0.3, 0.58, 0), V3(0.38, 0.05, 0.14), 0.07, oldF.shirtM));
  group.add(oldF.g);

  // YOUNG couple: woman left (dark bun), man right (arm around her), white shirts
  const woman = figure({ kind: 'young', shirt: 0xe6dcc4, trousers: 0xcfc4ae, skinC: 0xc98a66, hairC: 0x241a16, bulk: 1.05, sitH: 0.6, bun: true });
  woman.g.position.set(0.05, 1.39, 3.55);
  woman.torso.add(limb(V3(-0.17, 0.55, 0), V3(-0.3, 0.04, 0.15), 0.055, woman.shirtM)); // left arm down to wall
  woman.torso.add(limb(V3(0.17, 0.55, 0), V3(0.34, 0.3, 0.16), 0.055, woman.shirtM));  // right arm across to man
  group.add(woman.g);

  const man = figure({ kind: 'young', shirt: 0xede5d2, trousers: 0x35302a, skinC: 0xc98a66, hairC: 0x1e1712, bulk: 1.22, sitH: 0.72, bun: false });
  man.g.position.set(0.82, 1.39, 3.55);
  man.torso.add(limb(V3(0.22, 0.68, 0), V3(0.36, 0.04, 0.16), 0.065, man.shirtM)); // right arm propped on wall
  man.torso.add(limb(V3(-0.22, 0.68, 0.02), V3(-0.55, 0.52, 0.2), 0.065, man.shirtM)); // left arm around woman
  man.torso.add(limb(V3(-0.55, 0.52, 0.2), V3(-0.72, 0.34, 0.24), 0.055, man.shirtM));
  group.add(man.g);
  coupleAnchor.position.set(0.4, 1.39, 3.55);

  // ---------- lights (own group; other roots hidden from 105) ----------
  group.add(new THREE.HemisphereLight(0xffe0ae, 0x33404a, 0.95));
  const sunLight = new THREE.DirectionalLight(0xffd9a0, 1.5);
  sunLight.position.set(-14, 24, -8); group.add(sunLight);
  const fill = new THREE.DirectionalLight(0xfff1da, 1.05);
  fill.position.set(5, 10, 25); group.add(fill);

  // ---------- title: black backdrop + unclipped centred plane ----------
  const titleCanvas = document.createElement('canvas');
  titleCanvas.width = 1024; titleCanvas.height = 512;
  const titleTex = new THREE.CanvasTexture(titleCanvas);
  titleTex.colorSpace = THREE.SRGBColorSpace;
  function drawTitle() {
    const g = titleCanvas.getContext('2d');
    g.clearRect(0, 0, 1024, 512);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#f2e7c8';
    g.font = '118px "NotoSansCJK","Noto Sans CJK SC","Noto Sans CJK TC","Songti SC","SimSun",serif';
    try { g.letterSpacing = '14px'; } catch { /* older canvas */ }
    g.fillText('離海十二步', 512, 205);
    try { g.letterSpacing = '3px'; } catch { /* older canvas */ }
    g.fillStyle = '#e9e1cf';
    g.font = '46px Georgia,"Times New Roman",serif';
    g.fillText('Twelve Steps from the Sea', 512, 325);
    titleTex.needsUpdate = true;
  }
  drawTitle();
  // CJK webfont: .ttc in sandbox fonts/ (symlink); redraw once loaded. Fallback = system CJK serif.
  try {
    if (document.fonts && document.fonts.load) {
      const ff = new FontFace('NotoSansCJK', "local('Noto Sans CJK SC'), local('PingFang SC'), local('Hiragino Sans GB'), url(fonts/NotoSansCJK-Regular.ttc)");
      ff.load().then((loaded) => { document.fonts.add(loaded); drawTitle(); }).catch(() => {});
      document.fonts.load('118px NotoSansCJK').then(() => drawTitle()).catch(() => {});
    }
  } catch { /* headless/no FontFace: system fallback already drawn */ }

  const backdropMat = new THREE.MeshBasicMaterial({ color: 0x030608, transparent: true, opacity: 0, depthTest: false });
  const titleBackdrop = new THREE.Mesh(new THREE.PlaneGeometry(70, 36), backdropMat);
  titleBackdrop.position.set(0.45, 2.6, -6.5); titleBackdrop.renderOrder = 998;
  titleBackdrop.visible = false; group.add(titleBackdrop);

  const titleMat = new THREE.MeshBasicMaterial({ map: titleTex, transparent: true, opacity: 0, depthTest: false });
  const titlePlane = new THREE.Mesh(new THREE.PlaneGeometry(11, 5.5), titleMat);
  titlePlane.position.set(0.45, 2.6, -6); titlePlane.renderOrder = 999;
  titlePlane.visible = false; group.add(titlePlane);

  function update(t) {
    group.visible = t >= 105;
    if (t < 105) return;

    const dissolveIn = 0.12 + 0.88 * smooth(105, 106.9, t);
    const fadeBlack = 1 - smooth(116.8, 117.6, t);
    const crossYoung = smooth(109, 109.9, t);
    const kindF = {
      world: dissolveIn * fadeBlack,
      old: dissolveIn * fadeBlack * (1 - crossYoung),
      young: dissolveIn * fadeBlack * crossYoung,
    };
    for (const r of MATS) {
      r.mat.opacity = r.base * kindF[r.kind];
      r.mat.depthWrite = r.mat.opacity > 0.6;
    }

    oldF.g.visible = kindF.old > 0.01;
    const youngOn = kindF.young > 0.01;
    man.g.visible = youngOn; woman.g.visible = youngOn;

    // embrace lean 111.5-114.5: heads/torsos incline toward each other, partial release after
    const lean = smooth(111.5, 112.6, t) * (1 - 0.55 * smooth(113.8, 114.5, t));
    man.torso.rotation.z = 0.075 * lean;
    woman.torso.rotation.z = -0.06 * lean;
    man.headG.rotation.z = 0.05 * lean;
    woman.headG.rotation.z = -0.09 * lean;

    for (const j of junks) {
      j.position.y = j.userData.baseY + Math.sin(t * 0.85 + j.userData.ph) * 0.09;
      j.rotation.z = Math.sin(t * 0.65 + j.userData.ph) * 0.018;
      j.rotation.x = Math.sin(t * 0.5 + j.userData.ph * 1.7) * 0.012;
    }
    seaTex.offset.set(0, (t * 0.01) % 1);
    canopy.rotation.z = Math.sin(t * 0.5) * 0.006;

    // fade to black backdrop + title (ghost <=10% at 122.77)
    const bdIn = smooth(116.8, 117.6, t);
    titleBackdrop.visible = bdIn > 0.001;
    backdropMat.opacity = bdIn;
    const titleIn = smooth(117.4, 118.4, t);
    const ghost = 1 - 0.92 * smooth(120.8, 122.767, t);
    titlePlane.visible = titleIn > 0.001;
    titleMat.opacity = titleIn * ghost;
  }

  const refs = {
    oldFigure: oldF.g, youngMan: man.g, youngWoman: woman.g,
    youngManTorso: man.torso, youngWomanTorso: woman.torso,
    junks, sunSprite, titlePlane, titleBackdrop, seaMat, skyMat,
  };
  return { group, update, anchors, refs };
}
