// tram3d.js — build. Zones: S4 tram interior OTS + S5 window morph (tram/street).
// Anchors (contract §3.2): street.tramTrack [30,0,60.6], street.tram (moving, z=60.6),
// street.dayrow [40,4,80], street.dayrow.signs [40,3.5,75.8]; assignment aliases:
// interiorCam (child of tram at S4 ride offset), fgWomanS4 (woman head anchor, child of tram),
// daySigns (= street.dayrow.signs). Refs: tram, tramGlassMat, passingTram, flankMat,
// fgWoman, fgWomanHead, passengers, neonMatsS4, daySignMats, daySkyMat, dayPlaneMat,
// dayHemi, facadeMat (night→day lerp), winMat, roofMat, awnMat, getDayF(), fontsReady.
// OWNERSHIP: tram3d owns dayHemi — integrator must NOT add a second hemisphere;
// tune grade via refs.dayHemi / getDayF(). neonMatsS4 (not neonMats: street3d owns that name).
// fgWomanS4: FROZEN constant body-local pose (-0.5, 1.42, 0.2), own seat block beneath her;
// never repositioned per-frame from camera constants.
// South buildings (z=80 frontage z~77) are shared night-neon/day-row facades, colour-lerped
// by dayF = smoothstep(29.2,30.9,t), hard-gated off at/after t=35.267 (S6 cut).
export function build(THREE, scene, R) {
  const group = new THREE.Group(); group.name = 'tram3d';
  scene.add(group);
  const seed = (R && R.seed) || 1723;
  let rs = seed >>> 0;
  const rnd = () => { rs = (rs * 1664525 + 1013904223) >>> 0; return rs / 4294967296; };
  const clamp01 = v => Math.max(0, Math.min(1, v));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, u) => a + (b - a) * u;
  const sstep = (a, b, t) => { const u = clamp01((t - a) / (b - a)); return u * u * (3 - 2 * u); };
  const track1 = (t, keys) => {
    if (t <= keys[0][0]) return keys[0][1];
    for (let i = 0; i < keys.length - 1; i++) {
      if (t <= keys[i + 1][0]) { const u = (t - keys[i][0]) / (keys[i + 1][0] - keys[i][0]); return lerp(keys[i][1], keys[i + 1][1], u); }
    }
    return keys[keys.length - 1][1];
  };
  // hero tram centre x keys (front window ride, contract camera fallback trajectories)
  // Tail (post-31.5) races east far ahead of the S5 camera tail: camera tail speed
  // (~48m/4.07s) matched the old tram tail, trapping the camera inside the tram at
  // t=33.6 so south glass/pillars/rain sat between camera and the day signs.
  const TRAM_X = [[19.5, -2], [24, 14], [27.3, 22], [31.5, 32], [32.8, 95], [35.267, 130]];

  // ---------- CJK canvas (TTC via FontFace; pseudo-glyph fallback) ----------
  const redraws = [];
  const loadedFaces = new Set(); // weights ('400'/'700') whose FontFace loaded
  let sysCJK = false; // system CJK fallback usable (fonts/ absent)
  let fontsReady = Promise.resolve();
  function pseudoGlyph(ctx, ch, x, y, s, color) {
    let h = ch.charCodeAt(0) * 2654435761 >>> 0;
    const r = () => { h = (h * 1664525 + 1013904223) >>> 0; return h / 4294967296; };
    ctx.strokeStyle = color; ctx.lineWidth = Math.max(1, s * 0.09); ctx.beginPath();
    const n = 3 + Math.floor(r() * 3);
    for (let i = 0; i < n; i++) {
      const yy = y + s * (0.18 + r() * 0.64);
      if (r() < 0.6) { ctx.moveTo(x + s * r() * 0.3, yy); ctx.lineTo(x + s * (0.55 + r() * 0.4), yy); }
      else { const xx = x + s * (0.2 + r() * 0.6); ctx.moveTo(xx, y + s * (0.6 + r() * 0.35)); }
    }
    ctx.stroke();
  }
  function drawText(ctx, text, cx, cy, px, color, weight) {
    ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `${weight || 700} ${px}px NotoCJK,"PingFang SC","Hiragino Sans GB","Noto Sans CJK SC","Noto Sans CJK TC",sans-serif`;
    const faceReady = sysCJK || loadedFaces.has(String(weight || 700));
    let x = cx - (text.length - 1) * px * 0.52;
    for (const ch of text) {
      if (ch.charCodeAt(0) >= 0x2e80 && !faceReady) pseudoGlyph(ctx, ch, x - px * 0.5, cy - px * 0.5, px, color);
      else ctx.fillText(ch, x, cy);
      x += px * 1.04;
    }
  }
  function signCanvas(w, h, draw) {
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const tex = new THREE.CanvasTexture(cv); tex.anisotropy = 4; tex.colorSpace = THREE.SRGBColorSpace;
    const render = () => { const ctx = cv.getContext('2d'); ctx.clearRect(0, 0, w, h); draw(ctx, w, h); tex.needsUpdate = true; };
    render(); redraws.push(render); return tex;
  }
  try {
    const faces = [
      new FontFace('NotoCJK', "local('Noto Sans CJK SC'), local('PingFang SC'), local('Hiragino Sans GB'), url(fonts/NotoSansCJK-Regular.ttc)", { weight: '400' }),
      new FontFace('NotoCJK', "local('Noto Sans CJK SC'), local('PingFang SC'), local('Hiragino Sans GB'), url(fonts/NotoSansCJK-Bold.ttc)", { weight: '700' }),
    ];
    const loads = faces.map(f => f.load().then(() => {
      document.fonts.add(f); loadedFaces.add(String(f.weight)); redraws.forEach(r => r());
    }).catch(() => {})); // per-face: one failure never blocks the other face
    fontsReady = Promise.allSettled(loads).then(() => undefined); // never rejects
    // mirror street3d: once fonts settle, fall back to system CJK if a face is missing
    if (document.fonts && document.fonts.ready) fontsReady = Promise.all([fontsReady, document.fonts.ready])
      .then(() => { if (loadedFaces.size < 2 && (document.fonts.check('16px "Noto Sans CJK SC"') || document.fonts.check('16px NotoCJK'))) { sysCJK = true; redraws.forEach(r => r()); } })
      .catch(() => {});
  } catch (e) { /* pseudo-glyphs stand; fontsReady stays resolved */ }

  const std = (color, o) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.85, metalness: 0.08 }, o || {}));
  function box(parent, w, h, d, mat, x, y, z, ry) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z); if (ry) m.rotation.y = ry; parent.add(m); return m;
  }
  function cyl(parent, r1, r2, h, mat, x, y, z, seg) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg || 14), mat);
    m.position.set(x, y, z); parent.add(m); return m;
  }
  const anchors = {};
  const mkAnchor = (name, parent, x, y, z) => { const o = new THREE.Object3D(); o.name = name; o.position.set(x, y, z); parent.add(o); anchors[name] = o; return o; };

  // ---------- track (street.tramTrack, z=60.6) ----------
  mkAnchor('street.tramTrack', group, 30, 0, 60.6);
  const railMat = std(0x8a949c, { roughness: 0.35, metalness: 0.85 });
  box(group, 170, 0.06, 0.09, railMat, 35, 0.05, 60.6 - 0.75);
  box(group, 170, 0.06, 0.09, railMat, 35, 0.05, 60.6 + 0.75);
  box(group, 170, 0.04, 2.2, std(0x2b3438, { roughness: 0.6 }), 35, 0.02, 60.6);
  box(group, 170, 0.06, 0.09, railMat, 35, 0.05, 63.2 - 0.75); // passing-tram track (south pair)
  box(group, 170, 0.06, 0.09, railMat, 35, 0.05, 63.2 + 0.75);

  // ---------- hero tram (street.tram, moving) ----------
  const tram = new THREE.Group(); tram.name = 'street.tram'; group.add(tram);
  const tramAnchor = mkAnchor('street.tram', tram, 0, 2, 0);
  const cream = std(0xd8cdb2, { roughness: 0.55 });
  const green = std(0x2e5a44, { roughness: 0.55 });
  const darkTrim = std(0x22332c, { roughness: 0.7 });
  const L = 11, W = 3.0;
  // body sits north of the track-centre group origin (world centre z=59.75):
  // S5 camera pull-back keys reach z=58.4 and must stay INSIDE the hero tram
  // until the day tail, so the passing tram south of it does the occluding.
  const body = new THREE.Group(); body.position.z = -0.85; tram.add(body);
  box(body, L, 0.18, W, darkTrim, 0, 0.95, 0);                    // floor
  box(body, L, 0.95, 0.12, green, 0, 1.45, W / 2);               // south lower panel
  box(body, L, 0.95, 0.12, green, 0, 1.45, -W / 2);              // north lower panel
  box(body, L, 0.5, 0.12, cream, 0, 2.95, W / 2);                // south waist rail under upper band
  box(body, L, 0.5, 0.12, cream, 0, 2.95, -W / 2);
  box(body, L, 0.55, 0.12, cream, 0, 3.5, W / 2);                // upper band top rail / clerestory
  box(body, L, 0.55, 0.12, cream, 0, 3.5, -W / 2);
  box(body, 0.14, 2.5, W, cream, -L / 2, 2.1, 0);                // ends
  box(body, 0.14, 2.5, W, cream, L / 2, 2.1, 0);
  box(body, L + 0.3, 0.22, W + 0.25, std(0x4a4a42, { roughness: 0.8 }), 0, 3.85, 0); // roof
  cyl(body, 0.3, 0.3, L, std(0x4a4a42), 0, 3.8, W / 2 - 0.05, 10).rotation.z = Math.PI / 2;
  cyl(body, 0.3, 0.3, L, std(0x4a4a42), 0, 3.8, -W / 2 + 0.05, 10).rotation.z = Math.PI / 2;
  // window pillars + glass (south band is what the interior camera looks through)
  const rainTex = signCanvas(512, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h); ctx.strokeStyle = 'rgba(210,230,235,0.55)';
    let s2 = 99; const rr = () => { s2 = (s2 * 1664525 + 1013904223) >>> 0; return s2 / 4294967296; };
    for (let i = 0; i < 160; i++) {
      const x = rr() * w, y = rr() * h, len = 6 + rr() * 26;
      ctx.lineWidth = 0.6 + rr() * 1.4; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 1.5, y + len); ctx.stroke();
      ctx.fillStyle = 'rgba(220,238,242,0.5)'; ctx.beginPath(); ctx.arc(x, y + len, 1 + rr() * 1.6, 0, 7); ctx.fill();
    }
  });
  const tramGlassMat = new THREE.MeshStandardMaterial({ color: 0xa8c8d0, transparent: true, opacity: 0.16, roughness: 0.12, metalness: 0.1, side: THREE.DoubleSide, depthWrite: false });
  const rainMat = new THREE.MeshBasicMaterial({ map: rainTex, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide });
  for (const side of [1, -1]) {
    const g = new THREE.Mesh(new THREE.PlaneGeometry(L - 0.2, 0.85), tramGlassMat);
    g.position.set(0, 2.42, side * (W / 2)); if (side < 0) g.rotation.y = Math.PI; g.renderOrder = 3; body.add(g);
    const rn = new THREE.Mesh(new THREE.PlaneGeometry(L - 0.2, 0.85), rainMat);
    rn.position.set(0, 2.42, side * (W / 2 + 0.02)); if (side < 0) rn.rotation.y = Math.PI; rn.renderOrder = 4; body.add(rn);
    const g2 = new THREE.Mesh(new THREE.PlaneGeometry(L - 0.2, 0.5), tramGlassMat);
    g2.position.set(0, 3.32, side * (W / 2)); if (side < 0) g2.rotation.y = Math.PI; g2.renderOrder = 3; body.add(g2);
    for (let i = 0; i <= 10; i++) box(body, 0.09, 0.85, 0.07, darkTrim, -L / 2 + 0.2 + i * (L - 0.4) / 10, 2.42, side * (W / 2));
  }
  // front (east) cab window, headlights, destination box, pantograph, wheels/bogies hint
  const cab = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.8), tramGlassMat);
  cab.position.set(L / 2 + 0.08, 2.45, 0); cab.rotation.y = Math.PI / 2; cab.renderOrder = 3; body.add(cab);
  for (const dz of [-0.75, 0.75]) {
    const hl = new THREE.Mesh(new THREE.CircleGeometry(0.14, 12), new THREE.MeshBasicMaterial({ color: 0xf5e6b0 }));
    hl.position.set(L / 2 + 0.09, 1.55, dz); hl.rotation.y = Math.PI / 2; body.add(hl);
  }
  box(body, 0.1, 0.35, 1.6, darkTrim, L / 2 + 0.06, 3.15, 0);
  box(body, 2.2, 0.1, 0.5, darkTrim, 0.5, 4.25, 0);
  for (const bx of [-3.6, 3.6]) { box(body, 2.4, 0.5, 1.8, darkTrim, bx, 0.33, 0); // P0-5: bogie bottom 0.08 = rail top
    for (const wx of [-0.8, 0.8]) for (const wz of [-0.75, 0.75]) { const wh = cyl(body, 0.3, 0.3, 0.12, darkTrim, bx + wx, 0.38, wz, 12); wh.rotation.x = Math.PI / 2; } }
  // interior: ceiling, longitudinal bench along south wall, poles + straps
  box(body, L - 0.4, 0.08, W - 0.2, std(0x9a8a72, { roughness: 0.9 }), 0, 3.55, 0);
  const benchMat = std(0x7a4a35, { roughness: 0.8 });
  box(body, L - 1.2, 0.12, 0.55, benchMat, -0.4, 1.5, 0.72);
  box(body, L - 1.2, 0.5, 0.1, benchMat, -0.4, 1.75, 0.95);
  box(body, L - 1.2, 0.12, 0.55, benchMat, -0.4, 1.5, -0.72); // mirrored north bench (north passengers sit on it)
  box(body, L - 1.2, 0.5, 0.1, benchMat, -0.4, 1.75, -0.95);
  const poleMat = std(0xb0a890, { roughness: 0.35, metalness: 0.7 });
  for (const px of [-4, -1.5, 1.5, 4]) cyl(body, 0.03, 0.03, 1.9, poleMat, px, 2.0, -0.5, 8);
  for (const px of [-3.2, -0.7, 1.8, 4.3]) cyl(body, 0.015, 0.015, 0.3, darkTrim, px, 2.75, -0.5, 6);

  const tramLight = new THREE.PointLight(0xffd9a0, 2.5, 13, 2);
  tramLight.position.set(2.0, 2.9, 0); body.add(tramLight);
  // passengers (silhouettes on the south bench) + FG woman (S4)
  const figures = new THREE.Group(); body.add(figures);
  const skin = std(0x9a7a62, { roughness: 0.85 });
  function seatedFigure(x, z, coatColor, headR, hair) {
    const f = new THREE.Group(); f.position.set(x, 1.56, z); figures.add(f);
    const coat = std(coatColor, { roughness: 0.95 });
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 0.42, 4, 10), coat);
    torso.position.set(0, 0.34, 0); torso.scale.set(1, 1.15, 0.78); f.add(torso);
    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.13, 0.3), coat);
    thigh.position.set(0.24, 0.05, 0.02); f.add(thigh);
    const head = new THREE.Mesh(new THREE.SphereGeometry(headR || 0.13, 14, 12), skin);
    head.position.set(0.02, 0.82, 0.02); head.scale.set(0.92, 1.12, 0.98); f.add(head);
    if (hair !== false) {
      const cap = new THREE.Mesh(new THREE.SphereGeometry((headR || 0.13) * 1.06, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), std(0x3a352e, { roughness: 1 }));
      cap.position.set(-0.015, 0.855, -0.01); cap.scale.set(0.96, 1.1, 1.0); f.add(cap);
    }
    return f;
  }
  seatedFigure(0.6, 0.68, 0x3c4652); seatedFigure(1.9, 0.7, 0x54423a);
  seatedFigure(3.2, 0.68, 0x40483a); seatedFigure(-3.4, 0.7, 0x4a3f4a);
  seatedFigure(2.6, -0.55, 0x37424a); seatedFigure(-2.8, -0.55, 0x554a3c);
  // FG woman: back-of-head OTS, grey bun, dark teal coat. FROZEN body-local pose (see header).
  const fgWoman = new THREE.Group(); fgWoman.position.set(-0.5, 1.42, 0.2); figures.add(fgWoman);
  const coatMatW = std(0x22383a, { roughness: 0.98 });
  const wTorso = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.55, 4, 12), coatMatW);
  wTorso.position.set(0, 0.45, 0.02); wTorso.scale.set(1.05, 1.25, 0.85); fgWoman.add(wTorso);
  const wHead = new THREE.Mesh(new THREE.SphereGeometry(0.155, 16, 14), skin);
  wHead.position.set(0.03, 1.18, 0.04); wHead.scale.set(0.92, 1.15, 0.98); fgWoman.add(wHead);
  const hairMat = std(0xcac6be, { roughness: 1 });
  const wHair = new THREE.Mesh(new THREE.SphereGeometry(0.168, 16, 14, 0, Math.PI * 2, 0, Math.PI * 0.72), hairMat);
  wHair.position.set(-0.01, 1.21, -0.015); wHair.scale.set(0.97, 1.12, 1.0); fgWoman.add(wHair);
  const bun = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 10), hairMat);
  bun.position.set(-0.06, 1.32, -0.13); fgWoman.add(bun); // bun toward camera (back of head, -z/-x side)
  // her own seat block under her at the frozen spot: slab on a pedestal down toward the floor
  box(fgWoman, 0.7, 0.14, 0.6, benchMat, 0, -0.08, 0.03);
  box(fgWoman, 0.6, 0.5, 0.5, benchMat, 0, -0.38, 0.02);
  const fgWomanHead = mkAnchor('fgWomanS4', fgWoman, 0.03, 1.18, 0.04);
  const interiorCam = mkAnchor('interiorCam', tram, -1.6, 2.6, -1.0); // S4 ride perch inside tram

  // ---------- passing tram (occlusion 28.8–31.2, flank smear) ----------
  const flankTex = signCanvas(1024, 256, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#4a4a42'); grad.addColorStop(0.16, '#d8cdb2'); grad.addColorStop(0.55, '#cbbf9f'); grad.addColorStop(1, '#2e5a44');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);
    let s3 = 7; const rr = () => { s3 = (s3 * 1664525 + 1013904223) >>> 0; return s3 / 4294967296; };
    // smeared window band: stretched warm rectangles, then horizontal streaks over everything
    for (let i = 0; i < 9; i++) {
      const x = 30 + i * 108, y = h * 0.3;
      ctx.fillStyle = 'rgba(176,116,52,0.9)'; ctx.fillRect(x, y, 74, h * 0.3);
      ctx.fillStyle = 'rgba(246,222,160,0.85)'; ctx.fillRect(x + 8, y + 6, 30, h * 0.3 - 12);
      ctx.fillStyle = 'rgba(24,30,34,0.8)'; ctx.fillRect(x + 64, y, 10, h * 0.3);
    }
    for (let i = 0; i < 260; i++) {
      const y = rr() * h, x = rr() * w, len = 40 + rr() * 260;
      ctx.fillStyle = `rgba(${200 + rr() * 55 | 0},${195 + rr() * 40 | 0},${160 + rr() * 40 | 0},${0.05 + rr() * 0.16})`;
      ctx.fillRect(x, y, len, 1 + rr() * 3);
    }
    ctx.fillStyle = 'rgba(20,26,24,0.35)'; ctx.fillRect(0, h * 0.62, w, 5);
  });
  const flankMat = new THREE.MeshBasicMaterial({ map: flankTex });
  const passingTram = new THREE.Group(); passingTram.name = 'passingTram'; group.add(passingTram);
  box(passingTram, 16, 3.1, 2.3, std(0xcbbf9f, { roughness: 0.7 }), 0, 1.63, 0.4); // P0-6: lowered 0.37, bogie box reaches rail
  box(passingTram, 16.3, 0.3, 2.6, std(0x4a4a42, { roughness: 0.85 }), 0, 3.33, 0.4);
  box(passingTram, 12, 0.45, 2.0, darkTrim, 0, 0.3, 0.4);
  const flank = new THREE.Mesh(new THREE.PlaneGeometry(16, 3.2), flankMat);
  flank.position.set(0, 1.63, -0.78); flank.rotation.y = Math.PI; passingTram.add(flank); // north flank faces hero tram/camera

  // ---------- south building row (shared night neon / day facades, z=80) ----------
  const facadeMat = std(0x1c282b, { roughness: 0.9 });
  const roofMat = std(0x2c332e, { roughness: 0.9 });
  const awnMat = std(0x2c6b52, { roughness: 0.85 });
  const winMat = new THREE.MeshStandardMaterial({ color: 0x3a3f38, emissive: 0xe8b46a, emissiveIntensity: 1.1, roughness: 0.6 });
  mkAnchor('street.dayrow', group, 40, 4, 80);
  const daySignsAnchor = mkAnchor('street.dayrow.signs', group, 40, 3.5, 75.8);
  anchors.daySigns = daySignsAnchor;
  const winGeo = new THREE.PlaneGeometry(0.9, 1.2);
  for (let bx = -16; bx < 140; bx += 11) {
    const bh = 8.5 + rnd() * 4;
    box(group, 10.4, bh, 6, facadeMat, bx + 5, bh / 2, 80);
    box(group, 10.8, 0.5, 6.4, roofMat, bx + 5, bh + 0.25, 80);
    const awn = box(group, 8.5, 0.08, 2.2, awnMat, bx + 5, 2.7, 75.6); awn.rotation.x = 0.42;
    for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) {
      if (rnd() < 0.35) continue;
      const wp = new THREE.Mesh(winGeo, winMat);
      wp.position.set(bx + 1.6 + c * 2.3, 4 + r * 2.2, 76.9); wp.rotation.y = Math.PI; group.add(wp);
    }
  }
  // night neon signs (order W→E; emissive CJK, fade out with dayF)
  const neonMatsS4 = [];
  function neonSign(text, latin, x, y, opts) {
    const o = Object.assign({ vertical: true, color: '#ee321b', bg: '#140d0b', w: 1.5, h: 6.2, edge: null }, opts || {});
    const tex = signCanvas(o.vertical ? 256 : 1024, o.vertical ? 1024 : 256, (ctx, w, h) => {
      ctx.fillStyle = o.bg; ctx.fillRect(0, 0, w, h);
      if (o.edge) { ctx.strokeStyle = o.edge; ctx.lineWidth = 10; ctx.strokeRect(8, 8, w - 16, h - 16); }
      ctx.shadowColor = o.color; ctx.shadowBlur = 26;
      if (o.vertical) {
        const px = w * 0.52;
        text.split('').forEach((ch, i) => drawText(ctx, ch, w / 2, h * 0.1 + i * px * 1.55, px, o.color));
        ctx.shadowBlur = 10; ctx.fillStyle = o.color; ctx.font = `700 ${w * 0.13}px sans-serif`;
        ctx.textAlign = 'center'; ctx.fillText(latin, w / 2, h - h * 0.05);
      } else {
        drawText(ctx, text, w / 2, h * 0.42, h * 0.34, o.color);
        ctx.shadowBlur = 10; ctx.fillStyle = o.color; ctx.font = `700 ${h * 0.16}px sans-serif`;
        ctx.textAlign = 'center'; ctx.fillText(latin, w / 2, h * 0.82);
      }
    });
    const m = new THREE.MeshBasicMaterial({ map: tex, transparent: true });
    neonMatsS4.push(m);
    const p = new THREE.Mesh(new THREE.PlaneGeometry(o.w, o.h), m);
    p.position.set(x, y, 76.85); p.rotation.y = Math.PI; group.add(p);
    box(group, o.w + 0.18, o.h + 0.18, 0.18, std(0x10151a, { roughness: 0.8 }), x, y, 76.95);
    return p;
  }
  neonSign('星輝戲院', 'CINEMA', 16, 5.0, { color: '#ee321b', bg: '#160b09', w: 1.5, h: 6.4 });
  neonSign('廣發辦館', 'KWONG FAT', 33, 4.9, { color: '#e8f0e4', bg: '#0d1f18', w: 1.4, h: 5.8, edge: '#3fa17a' });
  neonSign('和記五金', 'WO KEE', 47, 4.0, { vertical: false, color: '#f2d492', bg: '#141210', w: 4.6, h: 1.4 });
  neonSign('明珠冰室', 'PEARL', 61, 4.1, { vertical: false, color: '#f4ead2', bg: '#1a1210', w: 5.2, h: 1.5 });
  neonSign('德安大藥房', 'TAK ON', 74, 4.9, { color: '#eef4e8', bg: '#0e2018', w: 1.4, h: 6.0, edge: '#3fa17a' });

  // day signs (gold-on-cream, opacity=dayF, on z=80 facades at z=75.8 facing north)
  const daySignMats = [];
  const DAY_SIGNS = ['永泰紙鋪', '南華茶莊', '永興綢緞莊', '廣生油行', '陳記染號', '萬福茶號', '蓮香餅家'];
  DAY_SIGNS.forEach((text, i) => {
    const tex = signCanvas(1024, 256, (ctx, w, h) => {
      ctx.fillStyle = '#f3e9ce'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#6e4f00'; ctx.lineWidth = 10; ctx.strokeRect(10, 10, w - 20, h - 20);
      drawText(ctx, text, w / 2, h / 2, h * 0.48, '#7c4d00');
    });
    const m = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0 });
    daySignMats.push(m);
    const p = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 1.2), m);
    // Compressed row (x68-88): at t=33.6 the straight-ahead sightlines to the
    // old x100+ signs pass behind the worldfill annex; x68-88 stays in the
    // clear SE window right of it (verified via hide-worldfill probe still).
    p.position.set(68 + i * 3.3, 3.9, 76.8); p.rotation.y = Math.PI; group.add(p);
  });

  // ---------- day sky (dome + south plane, gated dayF, fog:false) ----------
  const skyTex = signCanvas(64, 512, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#5f9fd4'); g.addColorStop(0.55, '#9cc6e6'); g.addColorStop(1, '#dfeef5');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  });
  const daySkyMat = new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, transparent: true, opacity: 0, depthWrite: false, fog: false });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(420, 24, 16), daySkyMat);
  skyDome.position.set(40, 0, 40); skyDome.renderOrder = -2; group.add(skyDome);
  const dayPlaneMat = new THREE.MeshBasicMaterial({ color: 0x8fc0e4, transparent: true, opacity: 0, depthWrite: false, fog: false });
  const skyPlane = new THREE.Mesh(new THREE.PlaneGeometry(560, 110), dayPlaneMat);
  skyPlane.position.set(40, 58, 195); skyPlane.rotation.y = Math.PI; skyPlane.renderOrder = -1; group.add(skyPlane);

  // ---------- day hemisphere (lerped in update) ----------
  const dayHemi = new THREE.HemisphereLight(0x2a3f4a, 0x14262b, 0.5);
  group.add(dayHemi);
  const FACADE_NIGHT = new THREE.Color(0x1c282b), FACADE_DAY = new THREE.Color(0xf7eed6);
  const HEMI_SKY_N = new THREE.Color(0x2a3f4a), HEMI_SKY_D = new THREE.Color(0xbfd9e8);
  const HEMI_G_N = new THREE.Color(0x14262b), HEMI_G_D = new THREE.Color(0x9a8a68);
  const WIN_N = new THREE.Color(0x3a3f38), WIN_D = new THREE.Color(0xbccdd4);
  const ROOF_N = new THREE.Color(0x2c332e), ROOF_D = new THREE.Color(0x8a7a5e);
  const AWN_N = new THREE.Color(0x2c6b52), AWN_D = new THREE.Color(0x7fb069);
  let lastDayF = 0;

  // ---------- pure update ----------
  function update(t) {
    const tc = Number.isFinite(t) ? t : 0;
    const dayF = sstep(29.2, 30.9, tc) * (tc >= 35.267 ? 0 : 1); // flip inside full cover; hard off at S6 cut
    lastDayF = dayF;
    tram.position.set(track1(tc, TRAM_X), 0, 60.6);
    // Day tail: once the passing-tram occlusion flip is done (wPass=0 at 32.5 in
    // camera3d), the hero tram must not sit between the S5 camera and the day
    // signs; it has raced east ahead of camera (TRAM_X tail) — hide the rest.
    tram.visible = 32.5 > tc;
    const occupied = tc < 24;
    figures.visible = occupied;
    // FG woman: frozen body-local pose set at build (no per-frame placement).
    // passing tram: visible from S5 cut at t=24 (entrance hidden by cut), westbound keys
    passingTram.position.set(track1(tc, [[24, 84], [28.8, 36], [31.2, 28], [32.5, 16]]), 0, 63.2);
    passingTram.visible = tc >= 24 && tc < 32.6;
    // day gates
    for (const m of daySignMats) { m.opacity = dayF; }
    daySkyMat.opacity = dayF;
    dayPlaneMat.opacity = dayF * 0.95;
    skyDome.visible = dayF > 0.001; skyPlane.visible = dayF > 0.001;
    for (const m of neonMatsS4) m.opacity = 1 - dayF;
    facadeMat.color.copy(FACADE_NIGHT).lerp(FACADE_DAY, dayF);
    facadeMat.emissive.copy(FACADE_DAY); facadeMat.emissiveIntensity = dayF * 0.35;
    roofMat.color.copy(ROOF_N).lerp(ROOF_D, dayF);
    awnMat.color.copy(AWN_N).lerp(AWN_D, dayF);
    winMat.emissiveIntensity = 1.1 * (1 - dayF);
    winMat.color.copy(WIN_N).lerp(WIN_D, dayF);
    rainMat.opacity = 0.55 * (1 - dayF) + 0.08;
    tramLight.intensity = 2.5 * (1 - dayF);
    dayHemi.intensity = lerp(0.5, 1.7, dayF);
    dayHemi.color.copy(HEMI_SKY_N).lerp(HEMI_SKY_D, dayF);
    dayHemi.groundColor.copy(HEMI_G_N).lerp(HEMI_G_D, dayF);
  }
  update(0);
  return {
    group, update, anchors,
    refs: {
      tram, body, tramAnchor, tramGlassMat, rainMat, tramLight, fgWoman, fgWomanHead, passengers: figures,
      interiorCam, passingTram, flankMat, neonMatsS4, daySignMats, daySkyMat, dayPlaneMat,
      dayHemi, facadeMat, winMat, roofMat, awnMat, skyDome, skyPlane, daySigns: daySignsAnchor,
      fontsReady, getDayF: () => lastDayF,
    },
  };
}
