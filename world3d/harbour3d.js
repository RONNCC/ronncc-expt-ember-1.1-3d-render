// harbour3d.js — S1 harbour + S11 alley-gap ferry + S10-edge skyline cameos.
// Contract: WORLD-CONTRACT.md §2 S1/S10/S11, §3 harbour anchors, §4 API.
// Canonical export: build (single name, no aliases).
// Root group name 'harbour'; integrator hides root at t>=105. Shot gating in update.
// Screen-matched (no proven world x): supertall/diag/ferris x at z=-438, pole pos.
// refs: ferry, wake, ferris, water, poleLamp, skyline, mountains[]
// anchors: harbour.water, harbour.ferryTrack, harbour.skyline, harbour.ferris,
//          harbour.pole, harbour.alleyGap
// update(t): pure/seekable. Ferry: S1 lap x -78->-9 z=-255 over 0-6.267, then
// loop-ish (each 12.534 s cycle: cross 6.267 s, exit east, wrap west off-cam);
// S11 window 58-61.5 overrides: crosses the alley gap L->R at z=-255.

const SEED = 1723;
function rng32(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function cnv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function tex(THREE, c, srgb, repeat) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  if (repeat) t.repeat.set(repeat[0], repeat[1]);
  return t;
}
function windowTex(THREE, rng, lit) {
  const c = cnv(128, 256), g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, 128, 256);
  for (let r = 0; r < 26; r++) for (let col = 0; col < 10; col++) {
    if (rng() >= lit) continue;
    const p = rng();
    g.fillStyle = p < 0.6 ? '#F2D492' : p < 0.9 ? '#C8A06A' : '#E8EEF2';
    g.globalAlpha = 0.55 + rng() * 0.45;
    g.fillRect(col * 12.8 + 1.5, r * 9.8 + 2, 9.8, 5.8);
  }
  return tex(THREE, c, true);
}
function mistTex(THREE) {
  const c = cnv(64, 128), g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 128);
  gr.addColorStop(0, 'rgba(143,163,173,0)'); gr.addColorStop(0.35, 'rgba(143,163,173,0.85)');
  gr.addColorStop(0.65, 'rgba(143,163,173,0.85)'); gr.addColorStop(1, 'rgba(143,163,173,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 128);
  return tex(THREE, c, false);
}
function skyTex(THREE) {
  const c = cnv(64, 256), g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, '#26384B'); gr.addColorStop(0.75, '#3A4E61'); gr.addColorStop(1, '#566976');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 256);
  return tex(THREE, c, true);
}
function cloudTex(THREE, rng) {
  const c = cnv(512, 256), g = c.getContext('2d');
  for (let i = 0; i < 260; i++) {
    const x = rng() * 512, y = rng() * 256, r = 18 + rng() * 70;
    const gr = g.createRadialGradient(x, y, 1, x, y, r);
    const dark = rng() > 0.5;
    gr.addColorStop(0, dark ? 'rgba(30,44,62,0.55)' : 'rgba(49,68,87,0.5)');
    gr.addColorStop(1, 'rgba(30,44,62,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }
  return tex(THREE, c, true, [2, 1]);
}
function rippleTex(THREE, rng) {
  const S = 256, h = new Float32Array(S * S);
  for (let i = 0; i < 900; i++) {
    const cx = rng() * S, cy = rng() * S, r = 4 + rng() * 20, amp = (rng() - 0.5) * 2, R = Math.ceil(r);
    for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
      if (x * x + y * y >= r * r) continue;
      h[((Math.round(cy + y) % S + S) % S) * S + ((Math.round(cx + x) % S + S) % S)] += amp * (1 - (x * x + y * y) / (r * r));
    }
  }
  const c = cnv(S, S), g = c.getContext('2d'), img = g.createImageData(S, S);
  const at = (x, y) => h[(((y % S) + S) % S) * S + (((x % S) + S) % S)];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = (y * S + x) * 4;
    img.data[i] = 128 + (at(x + 1, y) - at(x - 1, y)) * 60;
    img.data[i + 1] = 128 + (at(x, y + 1) - at(x, y - 1)) * 60;
    img.data[i + 2] = 255; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return tex(THREE, c, false, [36, 18]);
}
function starTex(THREE) {
  const c = cnv(128, 128), g = c.getContext('2d');
  g.clearRect(0, 0, 128, 128); g.fillStyle = '#F2F2EC'; g.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 22 : 52, a = -Math.PI / 2 + i * Math.PI / 5;
    const x = 64 + Math.cos(a) * r, y = 64 + Math.sin(a) * r;
    i ? g.lineTo(x, y) : g.moveTo(x, y);
  }
  g.closePath(); g.fill();
  return tex(THREE, c, true);
}
function foamTex(THREE, rng) {
  const c = cnv(256, 64), g = c.getContext('2d');
  g.clearRect(0, 0, 256, 64);
  for (let i = 0; i < 1400; i++) {
    g.fillStyle = 'rgba(235,242,245,' + (0.15 + rng() * 0.5).toFixed(2) + ')';
    g.fillRect(rng() * 256, rng() * 64, 1 + rng() * 3, 1 + rng() * 2);
  }
  return tex(THREE, c, false);
}
function glowTex(THREE, inner, outer) {
  const c = cnv(128, 128), g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 2, 64, 64, 64);
  gr.addColorStop(0, inner); gr.addColorStop(1, outer);
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return tex(THREE, c, true);
}

export function build(THREE, scene, R) {
  const group = new THREE.Group();
  group.name = 'harbour';
  scene.add(group);
  const rng = rng32(SEED);
  const anchors = {};
  const anchor = (name, x, y, z) => { const o = new THREE.Object3D(); o.name = name; o.position.set(x, y, z); group.add(o); anchors[name] = o; return o; };
  const box = new THREE.BoxGeometry(1, 1, 1);
  const std = (color, o) => new THREE.MeshStandardMaterial(Object.assign({ color }, o || {}));
  const refs = {};
  const backLayer = []; // toggled in update by shot gate

  // --- sky + clouds (z=-720) ---
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(2200, 520),
    new THREE.MeshBasicMaterial({ map: skyTex(THREE), fog: false }));
  sky.position.set(0, 150, -720); group.add(sky); backLayer.push(sky);
  const clouds = new THREE.Mesh(new THREE.PlaneGeometry(2000, 260),
    new THREE.MeshBasicMaterial({ map: cloudTex(THREE, rng), transparent: true, depthWrite: false, fog: false }));
  clouds.position.set(0, 210, -690); group.add(clouds); backLayer.push(clouds);
  refs.clouds = clouds;

  // --- mountains: 3 ridge layers behind skyline (z -500/-570/-650) ---
  const mTex = mistTex(THREE);
  const mountains = [];
  [[-500, '#3E5560', 95, 11], [-575, '#4A6473', 110, 23], [-655, '#5F7883', 125, 37]].forEach(([z, col, peak, off], ri) => {
    const rr = rng32(SEED + off), shape = new THREE.Shape(), W = 1900;
    for (let i = 0; i <= 42; i++) {
      const u = i / 42, x = -W / 2 + u * W;
      const y = peak * (0.55 + 0.45 * Math.sin(u * 9 + ri * 2 + rr() * 1.5)) + rr() * 18;
      i ? shape.lineTo(x, y) : shape.moveTo(x, y);
    }
    shape.lineTo(W / 2, -10); shape.lineTo(-W / 2, -10); shape.closePath();
    const m = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({ color: col }));
    m.position.z = z; m.name = 'mountains' + ri; group.add(m); mountains.push(m); backLayer.push(m);
    const band = new THREE.Mesh(new THREE.PlaneGeometry(1800, 42),
      new THREE.MeshBasicMaterial({ map: mTex, transparent: true, depthWrite: false, opacity: 0.3 + ri * 0.07, color: 0x8fa3ad }));
    band.position.set(0, peak * 0.72, z + 14); group.add(band); backLayer.push(band);
  });
  refs.mountains = mountains;

  // --- water: z -100 (quay edge) .. -460, centre z=-280 ---
  const waterAnchor = anchor('harbour.water', 0, 0, -280);
  const rip = rippleTex(THREE, rng);
  const water = new THREE.Mesh(new THREE.PlaneGeometry(1500, 360),
    std(0x273a4c, { roughness: 0.16, normalMap: rip, normalScale: new THREE.Vector2(0.35, 0.35), envMapIntensity: 0.7 }));
  water.rotation.x = -Math.PI / 2; water.position.copy(waterAnchor.position);
  group.add(water); refs.water = water; backLayer.push(water);
  // fake skyline reflection streaks on water
  const streakMat = new THREE.MeshBasicMaterial({ color: 0xf2d492, transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending });
  const srng = rng32(SEED + 31);
  for (let i = 0; i < 26; i++) {
    const s = new THREE.Mesh(new THREE.PlaneGeometry(1.2 + srng() * 2, 24 + srng() * 46), streakMat);
    s.rotation.x = -Math.PI / 2;
    s.position.set(-380 + srng() * 760, 0.07 + (i % 5) * 0.01, -180 - srng() * 220);
    group.add(s); backLayer.push(s);
  }

  // --- skyline far shore z=-438 ---
  const skyAnchor = anchor('harbour.skyline', 0, 0, -438);
  const skyline = new THREE.Group(); skyline.name = 'skyline'; skyline.position.z = -438; group.add(skyline); backLayer.push(skyline);
  refs.skyline = skyline;
  const facadeMats = [0, 1, 2, 3].map(() => std(0x31383d, {
    roughness: 0.85, metalness: 0.1, emissive: 0xffffff,
    emissiveMap: windowTex(THREE, rng, 0.28), emissiveIntensity: 0.9,
  }));
  const tower = (x, w, h, mat, d) => {
    const m = new THREE.Mesh(box, mat);
    m.scale.set(w, h, d || 18); m.position.set(x, h / 2, 0); skyline.add(m); return m;
  };
  const sr = rng32(SEED + 7);
  let x = -470;
  while (x < 470) {
    const w = 16 + sr() * 26, cx = x + w / 2;
    const hero = Math.abs(cx + 142) < 13 || Math.abs(cx - 138) < 12;
    if (!hero) tower(cx, w, 38 + sr() * 48, facadeMats[(sr() * 4) | 0], 16 + sr() * 10);
    x += w + 3;
  }
  // supertall (centre screen x26.5% at S1 t=3, frozen cam): crested, x=-142 z=-438
  const superMat = std(0x647a84, { roughness: 0.55, metalness: 0.25, emissive: 0xffffff, emissiveMap: windowTex(THREE, rng, 0.45), emissiveIntensity: 1.3 });
  const supertall = tower(-142, 26, 106, superMat, 20);
  const crown = new THREE.Mesh(box, std(0x2a363e, { emissive: 0xeaf2f8, emissiveIntensity: 2.0, roughness: 0.4 }));
  crown.scale.set(24, 5, 18); crown.position.set(-142, 108, 0); skyline.add(crown);
  const edgeMat = std(0x22303a, { emissive: 0xdde6ea, emissiveIntensity: 0.35, roughness: 0.5 });
  [-12, 12].forEach(dx => {
    const strip = new THREE.Mesh(box, edgeMat);
    strip.scale.set(0.8, 106, 0.8); strip.position.set(-142 + dx, 53, 10.4); skyline.add(strip);
  });
  refs.supertall = supertall;
  // diagonal-X tower (centre screen x75.5% at S1 t=3, frozen cam): x=+138, h=115
  const diagMat = std(0x5a6e7a, { roughness: 0.6, metalness: 0.2, emissive: 0xffffff, emissiveMap: windowTex(THREE, rng, 0.18), emissiveIntensity: 0.7 });
  tower(138, 24, 76, diagMat, 20);
  const braceMat = std(0x1c262e, { emissive: 0xdde6ea, emissiveIntensity: 1.3, roughness: 0.4, metalness: 0.2 });
  const bLen = Math.hypot(24, 76), bAng = Math.atan2(76, 24);
  [bAng, -bAng].forEach(a => {
    for (let k = 0; k < 3; k++) {
      const b = new THREE.Mesh(box, braceMat);
      b.scale.set(bLen * 0.48, 0.9, 0.6); // 0.48: top brace stays under roofline
      b.position.set(138, 76 * (0.25 + k * 0.25), 10.5);
      b.rotation.z = a; skyline.add(b);
    }
  });
  // low mist over skyline base
  const lowMist = new THREE.Mesh(new THREE.PlaneGeometry(1100, 46),
    new THREE.MeshBasicMaterial({ map: mTex, transparent: true, depthWrite: false, opacity: 0.42, color: 0x8fa3ad }));
  lowMist.position.set(0, 26, -428); group.add(lowMist); backLayer.push(lowMist);
  refs.mist = lowMist;

  // --- red ferris wheel on far shore (z=-438), centre screen (44,~56)% at S1 t=3 frozen cam (x solved, y kept) ---
  const ferrisAnchor = anchor('harbour.ferris', -45, 30, -438);
  const ferris = new THREE.Group(); ferris.name = 'ferris'; ferrisAnchor.add(ferris); backLayer.push(ferrisAnchor);
  const wheel = new THREE.Group(); wheel.name = 'ferrisWheel'; ferris.add(wheel);
  const fMat = std(0x30100f, { emissive: 0xc0272d, emissiveIntensity: 1.6, roughness: 0.4, metalness: 0.3 });
  const fR = 12;
  wheel.add(new THREE.Mesh(new THREE.TorusGeometry(fR, 0.4, 8, 48), fMat));
  for (let i = 0; i < 8; i++) {
    const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, fR * 2, 5), fMat);
    sp.rotation.z = i * Math.PI / 8; wheel.add(sp);
  }
  const hub = new THREE.Mesh(new THREE.SphereGeometry(1.0, 10, 8), fMat); wheel.add(hub);
  const fGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTex(THREE, 'rgba(255,60,55,0.85)', 'rgba(192,39,45,0)'),
    transparent: true, opacity: 0.25, depthWrite: false, blending: THREE.AdditiveBlending }));
  fGlow.scale.set(fR * 1.25, fR * 1.25, 1); ferris.add(fGlow);
  // support legs
  [-1, 1].forEach(s => {
    const leg = new THREE.Mesh(box, fMat);
    leg.scale.set(0.5, 26, 0.5); leg.position.set(s * 6, -11, 0); leg.rotation.z = s * 0.24; ferris.add(leg);
  });
  refs.ferris = ferris; refs.ferrisWheel = wheel;

  // --- ferry: track z=-255, S1 x -78@0 -> -9@6.267 (screen-solved for frozen S1 cam) ---
  const trackAnchor = anchor('harbour.ferryTrack', 0, 0, -255); backLayer.push(trackAnchor);
  const ferry = new THREE.Group(); ferry.name = 'ferry'; ferry.position.set(-78, 0, 0); ferry.scale.setScalar(0.78); trackAnchor.add(ferry); // 0.78: stillsF t3 hull 33%w -> ~25%w source
  refs.ferry = ferry;
  const hullMat = std(0x375043, { roughness: 0.45, metalness: 0.15 });
  const hull = new THREE.Mesh(box, hullMat); hull.scale.set(56, 5, 11); hull.position.set(0, 2.5, 0); ferry.add(hull);
  const bow = new THREE.Mesh(box, hullMat); bow.scale.set(10, 4.2, 8); bow.position.set(31, 2.2, 0); bow.rotation.y = Math.PI / 4; ferry.add(bow);
  const deckMat = std(0xd8d5c4, { roughness: 0.6 });
  const deck = new THREE.Mesh(box, deckMat); deck.scale.set(42, 3.4, 9.4); deck.position.set(-2, 6.6, 0); ferry.add(deck);
  const upper = new THREE.Mesh(box, std(0xb9b4a4, { roughness: 0.6 })); upper.scale.set(30, 2.6, 8); upper.position.set(-3, 9.6, 0); ferry.add(upper);
  // lit window bands (south + north faces)
  const winMatF = std(0x201a10, { emissive: 0xf2d492, emissiveIntensity: 2.2, roughness: 0.3, emissiveMap: windowTex(THREE, rng, 0.85) });
  [4.75, -4.75].forEach(z => {
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(40, 2.2), winMatF);
    strip.position.set(-2, 6.8, z); if (z < 0) strip.rotation.y = Math.PI; ferry.add(strip);
    const strip2 = new THREE.Mesh(new THREE.PlaneGeometry(28, 1.8), winMatF);
    strip2.position.set(-3, 9.8, z * 0.85); if (z < 0) strip2.rotation.y = Math.PI; ferry.add(strip2);
  });
  // funnel with white star (both sides)
  const funnel = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.3, 5.5, 14), std(0x14181a, { roughness: 0.5, metalness: 0.1 }));
  funnel.position.set(-14, 12.5, 0); ferry.add(funnel);
  const star = starTex(THREE);
  [2.05, -2.05].forEach(z => {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(3, 3),
      new THREE.MeshBasicMaterial({ map: star, transparent: true }));
    p.position.set(-14, 13, z); if (z < 0) p.rotation.y = Math.PI; ferry.add(p);
  });
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 7, 6), std(0x2a2e30, {}));
  mast.position.set(18, 11, 0); ferry.add(mast);
  const fLight = new THREE.PointLight(0xf2d492, 60, 30, 1.8); fLight.position.set(0, 9, 6); ferry.add(fLight);
  // red flag dot above stern (S11)
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.4), std(0x30100f, { emissive: 0xc0272d, emissiveIntensity: 1.2, side: THREE.DoubleSide }));
  flag.position.set(-24, 13.5, 0); ferry.add(flag); refs.flag = flag;
  // wake: foam plane trailing -x, length set in update
  const wake = new THREE.Mesh(new THREE.PlaneGeometry(1, 9),
    new THREE.MeshBasicMaterial({ map: foamTex(THREE, rng), transparent: true, opacity: 0.75, depthWrite: false }));
  wake.rotation.x = -Math.PI / 2; wake.position.set(-40, 0.08, 0); trackAnchor.add(wake);
  wake.material.map.repeat.set(6, 1);
  refs.wake = wake;
  const bowWaveMat = new THREE.MeshBasicMaterial({ color: 0xdfe8ea, transparent: true, opacity: 0.35, depthWrite: false });
  [-1, 1].forEach(s => {
    const v = new THREE.Mesh(new THREE.PlaneGeometry(20, 0.9), bowWaveMat);
    v.rotation.x = -Math.PI / 2; v.rotation.z = s * 0.32;
    v.position.set(22, 0.08, s * 5.5); trackAnchor.add(v);
  });

  // --- pole + lamp FG left (S1 only; screen-matched near origin cam) ---
  const poleAnchor = anchor('harbour.pole', -52.8, 0, -69.8);
  const pole = new THREE.Group(); pole.name = 'pole'; poleAnchor.add(pole);
  const quaySlab = new THREE.Mesh(box, std(0x3a4147, { roughness: 0.9 }));
  quaySlab.scale.set(7, 0.5, 7); quaySlab.position.set(0, 0.25, 0); pole.add(quaySlab);
  const poleMat = std(0x17191c, { roughness: 0.7, metalness: 0.3 });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 16, 10), poleMat);
  shaft.position.y = 8; pole.add(shaft);
  const lampHead = new THREE.Mesh(new THREE.SphereGeometry(0.45, 12, 10),
    std(0x3a2f14, { emissive: 0xf5e67d, emissiveIntensity: 4.0 }));
  lampHead.position.set(0.9, 10.2, 0); pole.add(lampHead);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTex(THREE, 'rgba(245,198,93,0.9)', 'rgba(245,198,93,0)'),
    transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending }));
  halo.scale.set(2.5, 2.5, 1); halo.position.copy(lampHead.position); pole.add(halo);
  const pLight = new THREE.PointLight(0xffc36b, 120, 40, 1.8); pLight.position.copy(lampHead.position); pole.add(pLight);
  refs.pole = pole; refs.poleLamp = lampHead;

  // --- S11 alley gap: lane x~38, buildings z20-44 flanking it ---
  const gapAnchor = anchor('harbour.alleyGap', 38, 0, 32);
  const alley = new THREE.Group(); alley.name = 'alleyGap'; gapAnchor.add(alley);
  const abMat = std(0x0e1a1b, { roughness: 0.9 });
  const abMat2 = std(0x122021, { roughness: 0.9 });
  const bL = new THREE.Mesh(box, abMat); bL.scale.set(44, 28, 24); bL.position.set(-30.5, 14, 0); alley.add(bL);
  const bR = new THREE.Mesh(box, abMat2); bR.scale.set(52, 32, 24); bR.position.set(28.5, 16, 0); alley.add(bR);
  // sparse lit windows on lane faces: bL east world x=29.5, bR west world x=40.5
  const litMat = std(0x201a10, { emissive: 0xe8c88a, emissiveIntensity: 1.8, emissiveMap: windowTex(THREE, rng, 0.16) });
  const lwL = new THREE.Mesh(new THREE.PlaneGeometry(22, 24), litMat); lwL.rotation.y = Math.PI / 2; lwL.position.set(-8.4, 14, 0); alley.add(lwL);
  const lwR = new THREE.Mesh(new THREE.PlaneGeometry(22, 28), litMat); lwR.rotation.y = -Math.PI / 2; lwR.position.set(2.4, 16, 0); alley.add(lwR);
  // AC boxes + fan discs on lane faces
  const acMat = std(0x4a5257, { roughness: 0.7, metalness: 0.3 });
  [[-7.9, 1], [1.9, -1]].forEach(([lx, dir]) => {
    const ac = new THREE.Mesh(box, acMat); ac.scale.set(1.2, 0.9, 1.8); ac.position.set(lx, 5.5, -2); alley.add(ac);
    const fan = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.2, 12), acMat);
    fan.rotation.z = Math.PI / 2; fan.position.set(lx + dir * 0.65, 5.5, -2); alley.add(fan);
  });
  refs.alleyGap = alley;
  // lit window on right building's west lane face (world 40.4,5,38) — S11 pan target (camera res('litWindow'))
  const litWin = new THREE.Mesh(new THREE.PlaneGeometry(8, 4.5),
    std(0x2a1e0e, { emissive: 0xe8c88a, emissiveIntensity: 2.4 }));
  litWin.rotation.y = -Math.PI / 2; litWin.position.set(2.32, 5, 6); alley.add(litWin); // P0-3: 8cm proud of lwR, no z-fight
  const heroGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTex(THREE, 'rgba(232,200,138,0.8)', 'rgba(232,200,138,0)'),
    transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending }));
  heroGlow.scale.set(11, 7, 1); heroGlow.position.set(1.9, 5, 6); alley.add(heroGlow);
  refs.litWindow = litWin; refs.heroWindow = litWin;

  function ferryX(t) {
    if (t >= 58 && t < 61.5) return -10 + ((t - 58) / 3.5) * 120; // S11 gap crossing
    const cyc = ((t % 12.534) + 12.534) % 12.534;
    if (cyc <= 6.267) return -78 + 69 * (cyc / 6.267);
    return -9 + (cyc - 6.267) * 24; // exit east off-frame, wraps next cycle
  }

  function update(t) {
    const inS11 = t >= 58 && !(t >= 61.5);
    const backVis = !(t >= 6.267) || inS11;
    for (const o of backLayer) o.visible = backVis;
    gapAnchor.visible = inS11; alley.visible = inS11;
    // ferry track + bob/pitch, wake lengthens with lap progress
    const fx = ferryX(t);
    trackAnchor.position.set(fx, 0, -255); // camera derives S1 lookAt from live ferryTrack anchor
    ferry.position.set(0, Math.sin(t * 1.25) * 0.28, 0);
    ferry.rotation.z = Math.sin(t * 0.9 + 0.6) * 0.008;
    ferry.rotation.x = Math.sin(t * 1.25 + 1.2) * 0.006;
    const cyc = ((t % 12.534) + 12.534) % 12.534;
    const prog = inS11 ? (t - 58) / 3.5 : Math.min(1, cyc / 6.267);
    const wl = 14 + prog * 52;
    wake.scale.x = wl * 0.78; wake.position.x = -22 - (wl * 0.78) / 2;
    wake.material.opacity = 0.35 + prog * 0.45;
    flag.rotation.y = Math.sin(t * 3.1) * 0.35;
    flag.visible = inS11;
    // water ripple drift + cloud drift + ferris slow turn
    rip.offset.set(t * 0.004, t * 0.0025);
    clouds.material.map.offset.set(t * 0.0015, 0);
    wheel.rotation.z = t * 0.05;
    // pole exits by ~1.5-2 s in S1 via camera pan; self-hide after t=2 (S1 only)
    pole.visible = !(t >= 2);
    // mist drift
    lowMist.position.x = Math.sin(t * 0.05) * 8;
  }

  update(0);
  return { group, update, anchors, refs };
}
