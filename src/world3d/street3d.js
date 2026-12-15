// street3d.js — build. Zones: S2 crossing, S6/S8 WingKee shopfront→Victoria Bank,
// S9 fruit market, S10 neon canyon. Camera3d owns all cameras (fov40 forced at merge).
// Anchors (contract §3.2 + assignment names): crossing.zebra/hero/manhole/crowd, shop.wingkee,
// shop.wingkee.door (18.4,53.4 exact), shop.wingkee.signboard, shop.pedSignal, street.marketStall,
// woman.redUmbrella, man.shutter; aliases: man, fgWoman, fruitSign, heroUmbrellaS2.
// Refs: heroUmbrella, crowd, shutter, hangingClock, man, fgWoman, pedRedMat, pedGreenMat,
// bankSign, bankSignMat, wingkeeSignMat, house63Mat, house65Mat, bankTowers, bicycle,
// fruitSign, fruitLampMats, neonMats, tinyUmbrellaS10, splashRings.
// Screen-fit placements (not proven coords): crossing.hero/manhole world path, market stall, canyon neon.
export function build(THREE, scene, R) {
  const group = new THREE.Group(); group.name = 'street3d';
  scene.add(group);
  const seed = (R && R.seed) || 1723;
  let rs = seed >>> 0;
  const rnd = () => { rs = (rs * 1664525 + 1013904223) >>> 0; return rs / 4294967296; };
  const clamp01 = v => Math.max(0, Math.min(1, v));
  const smooth = (a, b, t) => { const u = clamp01((t - a) / (b - a)); return u * u * (3 - 2 * u); };
  const lerp = (a, b, u) => a + (b - a) * u;

  // ---------- CJK canvas signs (TTC via FontFace; pseudo-glyph fallback) ----------
  const redraws = [];
  let cjkReady = false;
  function pseudoGlyph(ctx, ch, x, y, s, color) {
    let h = ch.charCodeAt(0) * 2654435761 >>> 0;
    const r = () => { h = (h * 1664525 + 1013904223) >>> 0; return h / 4294967296; };
    ctx.strokeStyle = color; ctx.lineWidth = Math.max(1, s * 0.09); ctx.beginPath();
    const n = 3 + Math.floor(r() * 3);
    for (let i = 0; i < n; i++) {
      const yy = y + s * (0.18 + r() * 0.64);
      if (r() < 0.6) { ctx.moveTo(x + s * r() * 0.3, yy); ctx.lineTo(x + s * (0.55 + r() * 0.4), yy); }
      else { const xx = x + s * (0.2 + r() * 0.6); ctx.moveTo(xx, y + s * r() * 0.3); ctx.lineTo(xx, y + s * (0.6 + r() * 0.35)); }
    }
    ctx.stroke();
  }
  function drawText(ctx, text, cx, cy, px, color, weight) {
    ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `${weight || 700} ${px}px NotoCJK,"Noto Sans CJK SC","Noto Sans CJK TC",sans-serif`;
    let x = cx - (text.length - 1) * px * 0.52;
    for (const ch of text) {
      const isCJK = ch.charCodeAt(0) >= 0x2e80;
      if (isCJK && !cjkReady) pseudoGlyph(ctx, ch, x - px * 0.5, cy - px * 0.5, px, color);
      else ctx.fillText(ch, x, cy);
      x += px * 1.04;
    }
  }
  function signTex(w, h, draw) {
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const tex = new THREE.CanvasTexture(cv); tex.anisotropy = 4; tex.colorSpace = THREE.SRGBColorSpace;
    const render = () => { const ctx = cv.getContext('2d'); ctx.clearRect(0, 0, w, h); draw(ctx, w, h); tex.needsUpdate = true; };
    render(); redraws.push(render); return tex;
  }
  let fontsReady;
  try {
    const loads = [
      new FontFace('NotoCJK', "local('Noto Sans CJK SC'), local('PingFang SC'), local('Hiragino Sans GB'), url(fonts/NotoSansCJK-Regular.ttc)"),
      new FontFace('NotoCJK', "local('Noto Sans CJK SC'), local('PingFang SC'), local('Hiragino Sans GB'), url(fonts/NotoSansCJK-Bold.ttc)", { weight: '700' }),
    ];
    fontsReady = Promise.all(loads.map(f => f.load().then(f => { document.fonts.add(f); return f; })))
      .then(() => { cjkReady = true; redraws.forEach(f => f()); })
      .catch(() => {}); // pseudo-glyph fallback stands; promise still resolves
    if (document.fonts && document.fonts.ready) fontsReady = Promise.all([fontsReady, document.fonts.ready])
      .then(() => { if (document.fonts.check('16px "Noto Sans CJK SC"') || document.fonts.check('16px NotoCJK')) { cjkReady = true; redraws.forEach(f => f()); } })
      .catch(() => {});
  } catch (e) { fontsReady = Promise.resolve(); /* pseudo-glyphs stand */ }

  // ---------- helpers ----------
  const std = (color, o) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.9, metalness: 0.05 }, o || {}));
  function box(parent, w, h, d, mat, x, y, z, ry) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z); if (ry) m.rotation.y = ry; parent.add(m); return m;
  }
  function cyl(parent, r1, r2, h, mat, x, y, z, seg) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg || 12), mat);
    m.position.set(x, y, z); parent.add(m); return m;
  }

  // ---------- ground / street ----------
  const asphalt = std(0x44525e, { roughness: 0.35, metalness: 0.35, emissive: 0x141c22, emissiveIntensity: 0.5 });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(240, 260), asphalt);
  ground.rotation.x = -Math.PI / 2; ground.position.set(10, 0, 30); group.add(ground);
  // pavement strips (south side, shop frontage)
  box(group, 90, 0.09, 7, std(0x3b4540, { roughness: 0.6 }), 14, 0.045, 56.5);
  box(group, 90, 0.09, 6, std(0x333d38, { roughness: 0.6 }), 14, 0.045, 74);

  // ---------- S2 crossing ----------
  const zebra = new THREE.Group(); zebra.name = 'crossing.zebra'; zebra.position.set(14, 0.02, 32); group.add(zebra);
  const zebraTilt = new THREE.Group(); zebraTilt.rotation.y = 0.38; zebra.add(zebraTilt); // ~22° off vertical
  const stripeMat = std(0x7a6c3c, { roughness: 0.5 });
  for (let i = -14; i !== 15; i++) box(zebraTilt, 0.5, 0.04, 24, stripeMat, i * 0.9, 0, 0);
  // manholes
  const manhole = new THREE.Group(); manhole.name = 'crossing.manhole'; manhole.position.set(11.1, 0.03, 40); group.add(manhole); // r0.45, ~1.4m NE of hero start (10,41)
  const mhMat = std(0x151c22, { roughness: 0.45, metalness: 0.5 });
  cyl(manhole, 0.45, 0.45, 0.06, mhMat, 0, 0, 0, 24);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.04, 8, 24), std(0x2c3842, { metalness: 0.6, roughness: 0.4 }));
  rim.rotation.x = Math.PI / 2; rim.position.y = 0.04; manhole.add(rim);
  // puddles
  const puddleMat = std(0x46555e, { roughness: 0.05, metalness: 0.7, transparent: true, opacity: 0.75 });
  [[4, 18, 3.2, 1.6], [24, 40, 4.5, 2], [33, 22, 2.4, 1.2], [-2, 44, 3, 1.5], [16, 14, 2, 1]].forEach(p => {
    const m = new THREE.Mesh(new THREE.CircleGeometry(1, 24), puddleMat);
    m.rotation.x = -Math.PI / 2; m.scale.set(p[2], p[3], 1); m.position.set(p[0], 0.025, p[1]); group.add(m);
  });
  // splash rings (pulse in update, t>=8 in S2)
  const splashRings = [];
  const ringMat = new THREE.MeshBasicMaterial({ color: 0x9fb4bc, transparent: true, opacity: 0.5 });
  for (let i = 0; i < 10; i++) {
    const m = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.02, 6, 20), ringMat);
    m.rotation.x = Math.PI / 2;
    m.position.set(-2 + rnd() * 36, 0.05, 14 + rnd() * 34); group.add(m); splashRings.push(m);
  }
  // low rooftops only near crossing (edges, h<=7)
  const roofMat = std(0x272e2a, { roughness: 0.95 });
  [[-18, 20, 7, 5], [-19, 38, 6, 6], [44, 18, 7, 5], [45, 36, 6, 7], [-6, 4, 8, 4], [36, 2, 7, 4]].forEach(r => {
    box(group, r[2], r[3], r[2] * 0.8, roofMat, r[0], r[3] / 2, r[1]);
    box(group, r[2] * 0.3, 0.5, r[2] * 0.3, std(0x39423c), r[0] + 1, r[3] + 0.25, r[1]);
  });

  // ---------- people / umbrellas ----------
  function makePerson(o) {
    const g = new THREE.Group();
    const skin = std(o.skin || 0xc9a17e, { transparent: !!o.fade }), shirt = std(o.shirt, { transparent: !!o.fade }),
      pants = std(o.pants, { transparent: !!o.fade }), hairM = std(o.hair || 0x2a2320, { transparent: !!o.fade });
      const shoeM = std(0x1c1a18, { transparent: !!o.fade });
    const torso = cyl(g, 0.16, 0.2, 0.62, shirt, 0, 1.12, 0, 10);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 12), skin);
    head.position.y = 1.62; g.add(head);
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.135, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), hairM);
    hair.position.y = 1.645; g.add(hair);
    const limbs = {};
    [['armL', -0.24], ['armR', 0.24]].forEach(([n, x]) => {
      const p = new THREE.Group(); p.position.set(x, 1.36, 0); g.add(p);
      cyl(p, 0.045, 0.04, 0.58, shirt, 0, -0.28, 0, 8); limbs[n] = p;
    });
    [['legL', -0.09], ['legR', 0.09]].forEach(([n, x]) => {
      const p = new THREE.Group(); p.position.set(x, 0.82, 0); g.add(p);
      cyl(p, 0.06, 0.05, 0.8, pants, 0, -0.4, 0, 8);
      box(p, 0.09, 0.05, 0.24, shoeM, 0, -0.8, 0.05); limbs[n] = p;
    });
    g.userData = { limbs, mats: [skin, shirt, pants, hairM, shoeM] };
    return g;
  }
  function makeUmbrella(parent, color, r, poleMat) {
    const p = new THREE.Group(); parent.add(p);
    const canopy = new THREE.Mesh(new THREE.ConeGeometry(r, r * 0.42, 10, 1, true),
      std(color, { roughness: 0.55, side: THREE.DoubleSide }));
    canopy.position.y = 0; p.add(canopy);
    const pole = cyl(p, 0.022, 0.022, 1.15, poleMat || std(0x222222, { metalness: 0.7, roughness: 0.35 }), 0, -0.55, 0, 8);
    const tip = cyl(p, 0.012, 0.012, 0.22, std(0x333333), 0, r * 0.3, 0, 6);
    return { group: p, canopy, pole };
  }

  // hero red umbrella (S2) — shrink is camera pull-up; world size constant
  const heroAnchor = new THREE.Group(); heroAnchor.name = 'crossing.hero'; group.add(heroAnchor);
  const hero = makePerson({ shirt: 0x4a4238, pants: 0x2e2c28 });
  const heroUmb = makeUmbrella(hero, 0xd32a21, 0.6); heroUmb.group.position.y = 1.78;
  heroAnchor.add(hero); heroAnchor.userData.person = hero;

  // crowd 25+ muted umbrellas (S2)
  const crowdAnchor = new THREE.Group(); crowdAnchor.name = 'crossing.crowd'; group.add(crowdAnchor);
  const muted = [0x3a4148, 0x4b4038, 0x2f3a3f, 0x51473a, 0x3d3a44, 0x44483e, 0x5a4a42, 0x39424a];
  const crowd = []; // 80 seeded; ~half clustered in hero-path band so 19+ land in frame at 9.9
  for (let i = 0; i !== 80; i++) {
    const p = makePerson({ shirt: muted[i % muted.length], pants: 0x2a2a2c });
    const u = makeUmbrella(p, muted[(i * 3 + 1) % muted.length], 0.72 + rnd() * 0.25);
    u.group.position.y = 1.72; u.group.rotation.z = (rnd() - 0.5) * 0.2;
    let bx = i > 39 ? 10 + rnd() * 10 : 6 + rnd() * 20, bz = i > 39 ? 27 + rnd() * 14 : 18 + rnd() * 28; // corridor x6-26 z18-46, denser near hero mid-path
    if (2.5 > Math.hypot(bx - 14.5, bz - 34)) bx += 3; // keep hero canopy clear at 9.9
    p.position.set(bx, 0, bz); p.rotation.y = rnd() * Math.PI * 2;
    crowdAnchor.add(p);
    crowd.push({ p, bx, bz, ph: rnd() * 6.28, sp: 0.7 + rnd() * 0.8 });
  }

  // ---------- S6/S8 Wing Kee shopfront (frontage z~52, door 18.4,53.4) ----------
  const shop = new THREE.Group(); shop.name = 'shop.wingkee'; shop.position.set(18.4, 0, 52); group.add(shop);
  const wallMat = std(0x8a7f68, { roughness: 0.95 }), darkWood = std(0x33291e, { roughness: 0.9 });
  box(shop, 15, 5.4, 0.5, wallMat, 0, 2.7, -0.6);                       // facade
  // tiled roof (sloped slabs + ridge)
  const roofSlab = box(shop, 16, 0.18, 3.4, std(0x2c332e, { roughness: 0.9 }), 0, 5.9, 0.6);
  roofSlab.rotation.x = 0.42;
  const ridge = cyl(shop, 0.09, 0.09, 16, std(0x232a26), 0, 6.55, -0.15, 8); ridge.rotation.z = Math.PI / 2;
  for (let i = -7; i <= 7; i++) { const t = box(shop, 0.16, 0.06, 3.2, std(0x3a423c), i * 1.05, 5.95, 0.62); t.rotation.x = 0.42; }
  // display window (left, warm) + doorway (right of centre)
  const winGlow = std(0xe8c88a, { emissive: 0xe8c88a, emissiveIntensity: 0.85, roughness: 0.4 });
  box(shop, 4.6, 2.2, 0.2, winGlow, -3.4, 1.6, -0.3);
  box(shop, 4.9, 0.16, 0.3, darkWood, -3.4, 2.78, -0.28); box(shop, 4.9, 0.16, 0.3, darkWood, -3.4, 0.42, -0.28);
  for (let i = 0; i < 4; i++) { // watches in window
    const d = cyl(shop, 0.3, 0.3, 0.08, std(i % 2 ? 0xd5bb96 : 0x22392f, { metalness: 0.7, roughness: 0.3 }), -4.9 + i * 1.05, 1.5, -0.15, 20);
    d.rotation.x = Math.PI / 2;
  }
  // signboard (Wing Kee) + bank overlay signboard (ghost fade by integrator/update)
  const wkTex = signTex(1024, 200, (c, w, h) => {
    c.fillStyle = '#1e2b24'; c.fillRect(0, 0, w, h);
    c.strokeStyle = '#d9b45c'; c.lineWidth = 6; c.strokeRect(10, 10, w - 20, h - 20);
    drawText(c, '永記鐘錶', w / 2, h * 0.38, 84, '#d9b45c');
    c.fillStyle = '#d9b45c'; c.font = '700 44px Georgia,serif'; c.textAlign = 'center';
    c.fillText('WING KEE  WATCH CO.', w / 2, h * 0.78);
  });
  const wkMat = new THREE.MeshStandardMaterial({ map: wkTex, transparent: true, roughness: 0.7 });
  const signboard = box(shop, 11, 2.1, 0.25, wkMat, 0, 4.35, -0.25);
  const signAnchor = new THREE.Group(); signAnchor.name = 'shop.wingkee.signboard';
  signAnchor.position.set(0, 4.35, -0.1); shop.add(signAnchor);
  const bankTex = signTex(1024, 200, (c, w, h) => {
    c.fillStyle = '#14242b'; c.fillRect(0, 0, w, h);
    c.strokeStyle = '#8cb2bb'; c.lineWidth = 6; c.strokeRect(10, 10, w - 20, h - 20);
    drawText(c, '維港銀行', w / 2, h * 0.38, 84, '#cfe6ec');
    c.fillStyle = '#8cb2bb'; c.font = '700 44px Georgia,serif'; c.textAlign = 'center';
    c.fillText('VICTORIA BANK', w / 2, h * 0.78);
  });
  const bankMat = new THREE.MeshBasicMaterial({ map: bankTex, transparent: true, opacity: 0 });
  const bankSign = box(shop, 11, 2.1, 0.12, bankMat, 0, 4.35, -0.08);
  // vertical red sign 專修各國鐘錶 (east jamb)
  const vertTex = signTex(160, 640, (c, w, h) => {
    c.fillStyle = '#7e1d18'; c.fillRect(0, 0, w, h);
    '專修各國鐘錶'.split('').forEach((ch, i) => drawText(c, ch, w / 2, 55 + i * 88, 62, '#f2d492'));
  });
  const vertMat = new THREE.MeshStandardMaterial({ map: vertTex, roughness: 0.7 });
  const vert = new THREE.Mesh(new THREE.BoxGeometry(0.7, 3.4, 0.18), vertMat);
  vert.position.set(6.1, 3.4, 0.1); shop.add(vert);
  // house numbers 63 -> 65 (crossfade in morph)
  function housePlate(txt, x, z) {
    const t = signTex(128, 96, (c, w, h) => { c.fillStyle = '#26302a'; c.fillRect(0, 0, w, h); drawText(c, txt, w / 2, h / 2, 52, '#e8dcc0'); });
    const m = new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.8 });
    const p = box(shop, 0.55, 0.42, 0.06, m, x, 2.9, z || -0.2); return m;
  }
  const house63Mat = housePlate('63', 2.6), house65Mat = housePlate('65', 2.6, -0.18); house65Mat.opacity = 0; // 65 plate +0.02z
  // left neighbour 德昌茶莊 + green awning (S6)
  const nbTex = signTex(512, 160, (c, w, h) => { c.fillStyle = '#234534'; c.fillRect(0, 0, w, h); drawText(c, '德昌茶莊', w / 2, h / 2, 72, '#e8dcc0'); });
  box(shop, 6.5, 2, 0.3, std(0x6e6250), -11.5, 2.6, -0.7);
  const nbMat = new THREE.MeshStandardMaterial({ map: nbTex, roughness: 0.8 });
  const nb = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.1, 0.15), nbMat);
  nb.position.set(-11.5, 4.1, -0.4); shop.add(nb);
  const awningMat = std(0x3fa17a, { roughness: 0.8 });
  const awn = box(shop, 6.4, 0.1, 1.8, awningMat, -11.5, 3.3, 0.1); awn.rotation.x = 0.35;
  // modern glass slabs flanking (fade in with bank morph)
  const bankTowerMat = std(0x26383f, { roughness: 0.25, metalness: 0.6, transparent: true, opacity: 0 });
  const bankTowers = new THREE.Group(); shop.add(bankTowers);
  box(bankTowers, 9, 16, 2, bankTowerMat, -14, 8, -2); box(bankTowers, 9, 18, 2, bankTowerMat, 14, 9, -2);
  // ATM / 5G / 便利店 small signs (S8 bank dressing, fade with bank)
  function smallSign(txt, sub, w2, x, y, z, fg, bg) {
    const t = signTex(512, 160, (c, w, h) => {
      c.fillStyle = bg; c.fillRect(0, 0, w, h); drawText(c, txt, w / 2, sub ? h * 0.36 : h / 2, 58, fg);
      if (sub) { c.fillStyle = fg; c.font = '700 40px sans-serif'; c.textAlign = 'center'; c.fillText(sub, w / 2, h * 0.76); }
    });
    const m = new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0 });
    const p = new THREE.Mesh(new THREE.BoxGeometry(w2, w2 * 0.31, 0.08), m); p.position.set(x, y, z); shop.add(p); return m;
  }
  const atmMat1 = smallSign('ATM', '', 1.1, -4.6, 2.95, -0.15, '#dff2f5', '#1d3a42');
  const atmMat2 = smallSign('ATM', '', 1.1, 4.4, 2.95, -0.15, '#dff2f5', '#1d3a42');
  const convMat = smallSign('社會便利店', '', 3.4, -11.5, 4.1, -0.25, '#e8f0e4', '#20302a');
  const fiveGMat = smallSign('5G 無限數據', '$128 每月', 3.6, 11.5, 3.6, -0.3, '#ffd9d2', '#8e1f16');
  const poster428Mat = smallSign('4.28%', '年利率', 1.4, 5.4, 1.9, -0.18, '#ffe9a8', '#5a3a14');
  const displayWindowAnchor = new THREE.Group(); displayWindowAnchor.name = 'shop.displayWindow';
  displayWindowAnchor.position.set(-3.4, 1.6, -0.2); shop.add(displayWindowAnchor);

  // door anchor (exact 18.4, 0, 53.4 world)
  const doorAnchor = new THREE.Group(); doorAnchor.name = 'shop.wingkee.door';
  doorAnchor.position.set(18.4, 0, 53.3); group.add(doorAnchor);
  box(shop, 2.2, 3.1, 0.15, std(0x1e1a16), 0, 1.55, 1.3); // doorway dark opening on porch plane z=53.3
  box(shop, 5, 0.12, 2.2, darkWood, 0, 3.25, 0.35); // porch roof facade to door plane
  cyl(shop, 0.06, 0.06, 3.2, darkWood, -1.4, 1.6, 1.28, 8); cyl(shop, 0.06, 0.06, 3.2, darkWood, 1.4, 1.6, 1.28, 8);
  // roller shutter over doorway (raises 35.3–38)
  const shutter = new THREE.Group(); shutter.name = 'man.shutter'; shop.add(shutter);
  const shutterMat = std(0x7d8a8c, { metalness: 0.65, roughness: 0.45, transparent: true });
  const shutterSlats = [];
  for (let i = 0; i < 9; i++) shutterSlats.push(box(shutter, 2.2, 0.3, 0.08, shutterMat, 0, 0.35 + i * 0.31, 0));
  shutter.position.set(0, 0.1, 1.42); // P0-1 (clip audit): slats were inside door box
  // hanging round clock (appears as shutter rises) — y lowered so rim stays below sign bottom border under S6 parallax
  const clockG = new THREE.Group(); clockG.position.set(-1.9, 2.70, 1.45); shop.add(clockG);
  cyl(clockG, 0.03, 0.03, 0.5, std(0x222222, { metalness: 0.6 }), 0, 0.25, 0, 6);
  const clockFace = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.1, 24),
    std(0xefe3c8, { emissive: 0xefe3c8, emissiveIntensity: 0.25 }));
  clockFace.rotation.x = Math.PI / 2; clockFace.position.y = -0.1; clockG.add(clockFace);
  const clockRim = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.045, 8, 24), std(0x8a6d2f, { metalness: 0.8, roughness: 0.35 }));
  clockRim.position.y = -0.1; clockG.add(clockRim);
  const handH = box(clockG, 0.04, 0.26, 0.02, std(0x1c1a16), 0, -0.02, 0.16); handH.geometry.translate(0, 0.1, 0);
  const handM2 = box(clockG, 0.03, 0.36, 0.02, std(0x1c1a16), 0, -0.1, 0.17); handM2.geometry.translate(0, 0.16, 0);
  handH.rotation.z = -0.9; handM2.rotation.z = 2.4; // ~10:09-ish, static
  clockG.visible = false;

  // man at door (back to camera, white shirt) — anchor `man`
  const manAnchor = new THREE.Group(); manAnchor.name = 'man.shutter';
  manAnchor.position.set(18.4, 0, 53.55); group.add(manAnchor); // just south of porch door plane 53.3
  const man = makePerson({ shirt: 0x66788a, pants: 0x232529, hair: 0x1e1a16, fade: true });
  man.scale.setScalar(1.15);
  man.rotation.y = Math.PI; // back to camera (faces shop, -z)
  manAnchor.add(man);
  const manMats = man.userData.mats;

  // bicycle leaning left of shop (fades out in S8 morph)
  const bicycle = new THREE.Group(); bicycle.position.set(11.2, 0, 53.2); bicycle.rotation.z = 0.1; group.add(bicycle);
  const bikeMat = std(0x24382e, { metalness: 0.6, roughness: 0.4, transparent: true });
  [[-0.55], [0.55]].forEach(([x]) => {
    const w = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.03, 8, 20), bikeMat);
    w.position.set(x, 0.34, 0); bicycle.add(w);
  });
  const bar = (x, y, len, rz) => { const b = cyl(bicycle, 0.025, 0.025, len, bikeMat, x, y, 0, 6); b.rotation.z = rz; };
  bar(0, 0.62, 1.1, Math.PI / 2); bar(-0.3, 0.5, 0.75, 0.5); bar(0.35, 0.52, 0.7, -0.55);
  box(bicycle, 0.3, 0.04, 0.16, bikeMat, -0.42, 0.86, 0);

  // pedestrian signal (RED standing S6 → green walking at 47.3)
  const pedAnchor = new THREE.Group(); pedAnchor.name = 'shop.pedSignal';
  pedAnchor.position.set(11.5, 0, 54); group.add(pedAnchor);
  cyl(pedAnchor, 0.06, 0.07, 3.4, std(0x2e3436, { metalness: 0.6 }), 0, 1.7, 0, 10);
  box(pedAnchor, 0.55, 1.25, 0.3, std(0x14181a, { roughness: 0.6 }), 0, 3.1, 0);
  function pedLamp(color, walking) {
    const t = signTex(128, 160, (c, w, h) => {
      c.fillStyle = '#0c0f10'; c.fillRect(0, 0, w, h);
      c.fillStyle = color; c.beginPath(); c.arc(w / 2, h / 2, 52, 0, 7); c.fill();
      c.fillStyle = '#0c0f10';
      if (walking) { c.fillRect(w / 2 - 6, 34, 12, 34); c.fillRect(w / 2 - 22, 66, 44, 10); c.fillRect(w / 2 + 4, 68, 10, 44); c.fillRect(w / 2 - 20, 104, 10, 38); }
      else { c.fillRect(w / 2 - 6, 34, 12, 40); c.fillRect(w / 2 - 20, 72, 9, 44); c.fillRect(w / 2 + 11, 72, 9, 44); }
    });
    return new THREE.MeshBasicMaterial({ map: t, transparent: true });
  }
  const pedRedMat = pedLamp('#e83a26', false), pedGreenMat = pedLamp('#37d67a', true);
  const pedRed = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.52), pedRedMat);
  pedRed.position.set(0, 3.38, 0.17); pedAnchor.add(pedRed);
  const pedGreen = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.52), pedGreenMat);
  pedGreen.position.set(0, 2.82, 0.17); pedAnchor.add(pedGreen);

  // fgWoman — S6 right-FG amble / S8 stand (13,66.8) / S9 exit east
  const fgAnchor = new THREE.Group(); fgAnchor.name = 'woman.redUmbrella'; group.add(fgAnchor);
  const fgWoman = makePerson({ shirt: 0xb8b0a4, pants: 0x3a3f42, hair: 0x8a8a86, fade: true });
  const fgUmb = makeUmbrella(fgWoman, 0xc0271b, 0.85); fgUmb.group.position.y = 1.76;
  fgUmb.pole.position.set(0.24, -0.55, 0.45); // grip at raised right hand
  fgWoman.userData.limbs.armR.rotation.x = -0.9;
  fgAnchor.add(fgWoman);

  // ---------- S9 fruit market (stalls z~79) ----------
  const stallAnchor = new THREE.Group(); stallAnchor.name = 'street.marketStall';
  stallAnchor.position.set(18, 0, 79); group.add(stallAnchor);
  const stallWood = std(0x4a3826, { roughness: 0.95 });
  const fruitSignAnchor = new THREE.Group(); fruitSignAnchor.name = 'fruitSign'; stallAnchor.add(fruitSignAnchor);
  let fruitSign;
  [[10, 0.9, 0xE8862A, 26], [15.5, 0.9, 0xA81E1E, 22], [21, 0.95, 0xC8C25E, 20]].forEach(([x, ty, col, n]) => {
    box(stallAnchor, 5.4, 0.12, 1.8, stallWood, x - 18, ty, 0);
    box(stallAnchor, 5.4, 0.7, 0.1, stallWood, x - 18, ty - 0.4, 0.85);
    const fm = std(col, { roughness: 0.45 });
    for (let i = 0; i < n; i++) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), fm);
      const row = Math.floor(i / 7), cx2 = (i % 7) - 3;
      s.position.set(x - 18 + cx2 * 0.34 + (rnd() - 0.5) * 0.08, ty + 0.2 + row * 0.2 - Math.abs(cx2) * 0.015, -0.3 + rnd() * 1.1);
      stallAnchor.add(s);
    }
    // crate stack behind
    box(stallAnchor, 1.2, 0.5, 0.9, std(0x6e5638), x - 18 - 1.8, ty + 0.3, -1);
  });
  // canopy over stalls
  const canopy9 = box(stallAnchor, 20, 0.08, 3.4, std(0x4a6b5e, { roughness: 0.9, side: THREE.DoubleSide }), 0, 3.1, -0.3);
  canopy9.rotation.x = 0.12;
  cyl(stallAnchor, 0.05, 0.05, 3.1, stallWood, -9.5, 1.55, 1.2, 8); cyl(stallAnchor, 0.05, 0.05, 3.1, stallWood, 9.5, 1.55, 1.2, 8);
  // handwritten price sign BEHIND piles
  const fsTex = signTex(640, 320, (c, w, h) => {
    c.fillStyle = '#e9e2cf'; c.fillRect(0, 0, w, h);
    drawText(c, '砂糖桔', w / 2, h * 0.34, 110, '#8e2f1c');
    c.fillStyle = '#33302a'; c.font = '700 84px "Comic Sans MS",cursive,sans-serif'; c.textAlign = 'center';
    c.fillText('$18/斤', w / 2, h * 0.72);
  });
  fruitSign = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.3), new THREE.MeshStandardMaterial({ map: fsTex, roughness: 0.85, side: THREE.DoubleSide }));
  fruitSign.position.set(0, 2.6, -1.35); fruitSign.rotation.x = -0.12; stallAnchor.add(fruitSign);
  fruitSignAnchor.position.copy(fruitSign.position);
  // red cone lamps receding east
  const fruitLampMats = [];
  for (let i = 0; i < 5; i++) {
    const lg = new THREE.Group(); lg.position.set(-7 + i * 4.2, 2.75, 0.9); stallAnchor.add(lg);
    const lm = std(0xb13521, { emissive: 0xff9a5c, emissiveIntensity: 0.55, roughness: 0.6 });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.4, 14, 1, true), lm);
    cone.rotation.x = Math.PI; lg.add(cone);
    const bulbM = new THREE.MeshBasicMaterial({ color: 0xfaf6f3 });
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), bulbM);
    bulb.position.y = -0.18; lg.add(bulb);
    cyl(lg, 0.015, 0.015, 0.5, std(0x222222), 0, 0.35, 0, 6);
    fruitLampMats.push(lm);
  }

  // ---------- S10 canyon: tall buildings z<-45 / z>90, real CJK neon ----------
  const canyon = new THREE.Group(); canyon.name = 'street.canyon'; group.add(canyon);
  function facadeTex(base, lit) {
    return signTex(256, 512, (c, w, h) => {
      c.fillStyle = base; c.fillRect(0, 0, w, h);
      let s2 = 999; const r2 = () => { s2 = (s2 * 1664525 + 1013904223) >>> 0; return s2 / 4294967296; };
      for (let y = 14; y < h - 20; y += 30) for (let x = 12; x < w - 20; x += 34) {
        c.fillStyle = r2() < 0.62 ? lit : '#2c383e'; c.fillRect(x, y, 20, 16);
      }
    });
  }
  const facades = [facadeTex('#3d4741', '#ffd98f'), facadeTex('#434a44', '#ffc978'), facadeTex('#38413d', '#ffe1a3')];
  let fi = 0;
  for (let x = -18; x !== 92; x += 11) {
    const hn = 20 + rnd() * 18, hs = 18 + rnd() * 16;
    const fn = facades[fi++ % 3], fs = facades[fi++ % 3];
    const bn = new THREE.Mesh(new THREE.BoxGeometry(9.5, hn, 9), new THREE.MeshStandardMaterial({ map: fn, emissiveMap: fn, emissive: 0xffffff, emissiveIntensity: 0.55, roughness: 0.9 }));
    bn.position.set(x + rnd() * 2, hn / 2, 44); canyon.add(bn); // north row centre z=44, south face 48.5
    const bs = new THREE.Mesh(new THREE.BoxGeometry(9.5, hs, 9), new THREE.MeshStandardMaterial({ map: fs, emissiveMap: fs, emissive: 0xffffff, emissiveIntensity: 0.55, roughness: 0.9 }));
    bs.position.set(x + rnd() * 2, hs / 2, 76); canyon.add(bs); // south row centre z=76, north face 71.5
    box(canyon, 9.8, 0.5, 9.3, std(0x1e2421), bn.position.x, hn + 0.2, bn.position.z);
    box(canyon, 9.8, 0.5, 9.3, std(0x1e2421), bs.position.x, hs + 0.2, bs.position.z);
  }
  // street canyon floor glow strip handled by ground; neon signs
  const neonMats = [];
  function neonSign(text, opts) {
    const vertical = opts.vertical, w = vertical ? 180 : 720, h = vertical ? 760 : 200;
    const t = signTex(w, h, (c) => {
      c.fillStyle = opts.bg; c.fillRect(0, 0, w, h);
      c.shadowColor = opts.fg; c.shadowBlur = 26;
      if (vertical) text.split('').forEach((ch, i) => drawText(c, ch, w / 2, 70 + i * (h - 120) / Math.max(1, text.length - 1), 96, opts.fg));
      else drawText(c, text, w / 2, h / 2, opts.px || 92, opts.fg);
    });
    const m = new THREE.MeshBasicMaterial({ map: t, transparent: true }); m.color.setScalar(2); // x2 neon intensity (Basic has no emissiveIntensity)
    const geo = vertical ? new THREE.PlaneGeometry(1.1, 5.2) : new THREE.PlaneGeometry(5.2, 1.45);
    const mesh = new THREE.Mesh(geo, m); mesh.position.set(opts.x, opts.y, opts.z);
    if (opts.faceSouth) mesh.rotation.y = Math.PI; // south row faces -z to street
    canyon.add(mesh); neonMats.push(m); return mesh;
  }
  neonSign('海景旅館', { vertical: true, x: 44, y: 12, z: 71.3, fg: '#ff5a3c', bg: '#2a0f0c', faceSouth: true }); // right (south) red
  neonSign('萬興茶樓', { vertical: true, x: 16, y: 12, z: 48.7, fg: '#3dffb0', bg: '#0c2418' }); // left (north) green
  neonSign('新華理髮', { x: 48, y: 13, z: 48.7, fg: '#f0c95e', bg: '#241a08', px: 80 });
  neonSign('永安藥房', { x: 62, y: 11, z: 71.3, fg: '#f2f4ee', bg: '#1c2422', faceSouth: true, px: 80 });
  neonSign('明興電器', { x: 24, y: 9, z: 71.3, fg: '#f0c95e', bg: '#241a08', faceSouth: true, px: 80 });
  // pawn shield 押 (top-centre, green)
  const pawnTex = signTex(256, 300, (c, w, h) => {
    c.fillStyle = '#14532d'; c.beginPath();
    c.moveTo(8, 8); c.lineTo(w - 8, 8); c.lineTo(w - 8, h * 0.55); c.quadraticCurveTo(w / 2, h * 1.02, 8, h * 0.55); c.closePath(); c.fill();
    c.shadowColor = '#3dffb0'; c.shadowBlur = 16; drawText(c, '押', w / 2, h * 0.42, 130, '#b9ffd9');
  });
  const pawnMat = new THREE.MeshBasicMaterial({ map: pawnTex, transparent: true }); pawnMat.color.setScalar(1.8);
  const pawn = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.9), pawnMat);
  pawn.position.set(30, 15, 48.7); canyon.add(pawn); neonMats.push(pawnMat);
  // tiny red umbrella S10 (only saturated point) + red taxi blob bottom
  const tinyAnchor = new THREE.Group(); canyon.add(tinyAnchor);
  const tinyPerson = makePerson({ shirt: 0x33383c, pants: 0x24262a });
  const tinyUmb = makeUmbrella(tinyPerson, 0xc0271b, 0.55); tinyUmb.group.position.y = 1.72;
  tinyAnchor.add(tinyPerson);
  const taxi10 = new THREE.Group(); taxi10.position.set(62, 0, 63); canyon.add(taxi10); // westbound lane z=63, length along x
  box(taxi10, 4.2, 0.65, 1.8, std(0xa81f18, { roughness: 0.35, metalness: 0.4 }), 0, 0.45, 0);
  box(taxi10, 2.2, 0.5, 1.6, std(0x9c1a14, { roughness: 0.35 }), -0.2, 0.95, 0); // cabin parented to body group
  [[-1.4, -0.85], [1.4, -0.85], [-1.4, 0.85], [1.4, 0.85]].forEach(([wx, wz]) => {
    const w = cyl(taxi10, 0.32, 0.32, 0.18, std(0x14161a, { roughness: 0.6 }), wx, 0.32, wz, 12); w.rotation.x = Math.PI / 2;
  });

  // S10 street lamps along the lane (z=61) — PointLights gated S10 in update
  const canyonLamps = [];
  const lampPoleMat = std(0x2a3138, { roughness: 0.5, metalness: 0.6 });
  const lampHeadMat = new THREE.MeshBasicMaterial({ color: 0xffd9a0 }); lampHeadMat.color.setScalar(2.2);
  [18, 38, 58].forEach(lx => {
    const lg = new THREE.Group(); lg.position.set(lx, 0, 61); canyon.add(lg);
    cyl(lg, 0.07, 0.09, 5.2, lampPoleMat, 0, 2.6, 0, 8);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), lampHeadMat); head.position.y = 5.05; lg.add(head);
    const pl = new THREE.PointLight(0xffc37a, 90, 34, 1.8); pl.position.y = 5; lg.add(pl);
    canyonLamps.push(pl);
  });
  // power lines (S8+) + rain streaks (S8-S10)
  const powerLines = new THREE.Group(); group.add(powerLines);
  const plMat = std(0x11161a, { roughness: 0.7 });
  [2, 14, 26, 38].forEach(px => { // cross-street spans, sagging
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(px, 7.2, 43), new THREE.Vector3(px, 6.1, 60), new THREE.Vector3(px, 7.2, 77)]);
    powerLines.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.025, 5), plMat));
  });
  [52, 68].forEach(pz => { // along-street spans
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(-6, 7.4, pz), new THREE.Vector3(18, 6.3, pz), new THREE.Vector3(44, 7.4, pz)]);
    powerLines.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.025, 5), plMat));
  });
  const rainPts = [];
  for (let i = 0; i !== 180; i++) {
    const rx = -5 + rnd() * 70, ry = rnd() * 10, rz = 44 + rnd() * 38;
    rainPts.push(rx, ry, rz, rx + 0.06, ry - 0.55, rz);
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.Float32BufferAttribute(rainPts, 3));
  const rainMat = new THREE.LineBasicMaterial({ color: 0xafc4cc, transparent: true, opacity: 0.35 });
  const rainStreaks = new THREE.LineSegments(rainGeo, rainMat); group.add(rainStreaks);
  const anchors = {
    'crossing.zebra': zebra, 'crossing.hero': heroAnchor, 'crossing.manhole': manhole, 'crossing.crowd': crowdAnchor,
    'shop.wingkee': shop, 'shop.wingkee.door': doorAnchor, 'shop.wingkee.signboard': signAnchor, 'shop.pedSignal': pedAnchor,
    'street.marketStall': stallAnchor, 'woman.redUmbrella': fgAnchor, 'man.shutter': manAnchor,
    man: manAnchor, fgWoman: fgAnchor, fruitSign: fruitSignAnchor, heroUmbrellaS2: heroAnchor,
    'shop.displayWindow': displayWindowAnchor,
  };
  const refs = {
    heroUmbrella: heroUmb.group, heroPerson: hero, crowd: crowdAnchor, crowdPeople: crowd.map(c => c.p),
    shutter, hangingClock: clockG, man, fgWoman, fgUmbrella: fgUmb.group,
    pedRedMat, pedGreenMat, pedRed, pedGreen,
    bankSign, bankSignMat: bankMat, wingkeeSignMat: wkMat, house63Mat, house65Mat, bankTowers,
    atmMats: [atmMat1, atmMat2], convMat, fiveGMat, bicycle, fruitSign, fruitLampMats,
    neonMats, pawnMat, canyonLamps, tinyUmbrellaS10: tinyAnchor, taxiS10: taxi10, splashRings, fontsReady,
    '德昌茶莊': nbMat, dechangMat: nbMat, nbMat, '專修': vertMat, zhuanxiuMat: vertMat, vertMat, vertSignMat: vertMat,
    awning: awn, awningMat, displayGlowMat: winGlow, winGlow, shutterMat, asphaltMat: asphalt, asphalt,
    powerLines, rainStreaks, rainMat, poster428Mat, posterMat: poster428Mat, '4.28%poster': poster428Mat,
  };

  // ---------- update(t): pure / seekable ----------
  function setFade(mats, o) { mats.forEach(m => { m.transparent = true; m.opacity = o; }); }
  function update(t) {
    // S2 hero over crossing 6.267–13.5 (screen keys in contract §2; camera pull-up shrinks canopy)
    const hs = smooth(6.267, 13.5, t);
    heroAnchor.visible = t >= 5.5 && t < 14;
    heroAnchor.position.set(lerp(10, 19, hs), 0, lerp(41, 27, hs));
    heroAnchor.rotation.y = lerp(2.6, 2.2, hs);
    heroUmb.group.rotation.z = Math.sin(t * 1.7) * 0.05;
    const hl = hero.userData.limbs, walkPh = Math.sin(t * 5.2) * 0.5;
    hl.legL.rotation.x = walkPh; hl.legR.rotation.x = -walkPh; hl.armL.rotation.x = -walkPh * 0.6;
    // crowd bob/drift, S2 only
    crowdAnchor.visible = t < 14 && t > 4;
    for (const c of crowd) {
      c.p.position.set(c.bx + Math.sin(t * 0.25 * c.sp + c.ph) * 0.8, Math.abs(Math.sin(t * 3 * c.sp + c.ph)) * 0.03, c.bz + Math.cos(t * 0.2 * c.sp + c.ph) * 0.6);
      c.p.userData.limbs.legL.rotation.x = Math.sin(t * 4 * c.sp + c.ph) * 0.35;
      c.p.userData.limbs.legR.rotation.x = -Math.sin(t * 4 * c.sp + c.ph) * 0.35;
    }
    splashRings.forEach((r, i) => {
      const u = ((t * 0.7 + i * 0.37) % 1);
      r.visible = t >= 8 && t < 13.5; r.scale.setScalar(0.4 + u * 1.6);
      r.material.opacity = 0.5;
    });
    // S6 shutter raise 35.3–38 (arms raised ~37.5), clock hangs, man steps back ~40.5
    const raise = smooth(35.27, 38.0, t);
    // Compress slats into a rolled header at the doorway top (local y ~2.55–2.87 (top edge world 3.12, clears sign glyphs under S6 parallax))
    // instead of translating the rigid curtain up across the signboard (bottom y=3.3, centre x=18.4).
    shutterSlats.forEach((s, i) => { s.position.y = lerp(0.35 + i * 0.31, 2.55 + i * 0.04, raise); });
    clockG.visible = raise > 0.85 && t >= 35 && 51.5 > t && 0.4 > smooth(46.3, 48.3, t);
    clockG.rotation.x = Math.sin(t * 1.4) * 0.06;
    const ml = man.userData.limbs;
    const armUp = smooth(35.27, 36.4, t) * (1 - smooth(37.8, 39.2, t));
    ml.armL.rotation.x = -2.7 * armUp; ml.armR.rotation.x = -2.7 * armUp;
    man.visible = t >= 34.5 && t < 41 || t >= 44.267 && t < 51.5; // out of S7 watch CU
    const back = smooth(39.8, 40.8, t);
    man.position.set(0, 0, back * 0.9);
    manAnchor.position.set(18.4, 0, 53.55);
    // S8 morph 46.3–50.8 (midpoint ~47.3): man+bicycle fade out, bank ghost in
    const morph = smooth(46.3, 48.3, t); // midpoint 47.3
    setFade(manMats, 1 - morph);
    bikeMat.opacity = 1 - morph; bicycle.visible = t >= 34 && t < 51.5;
    bankMat.opacity = morph;
    wkMat.opacity = Math.max(0, 1 - morph);
    bankTowerMat.opacity = morph * 0.92;
    house63Mat.opacity = 1 - morph; house65Mat.opacity = morph;
    [atmMat1, atmMat2, convMat, fiveGMat, poster428Mat].forEach(m => m.opacity = morph);
    asphalt.roughness = lerp(0.35, 0.08, morph); asphalt.envMapIntensity = lerp(0.2, 2, morph); // wet morph
    // Per-shot gating inside the main window (collector owns root show/hide at t>=105):
    // keep zones out of shots that must not see them (canyon towers behind WingKee roof, etc.)
    shop.visible = t >= 34 && 51.5 > t;
    pedAnchor.visible = t >= 34 && 51.5 > t;
    stallAnchor.visible = t >= 51.5 && 54 > t;
    canyon.visible = t >= 54 && 58 > t;
    powerLines.visible = t >= 44.267 && 58 > t;
    rainStreaks.visible = t >= 44.267 && 58 > t;
    // pedestrian signal RED (S6) -> green walking (47.3 midpoint of morph)
    const sig = smooth(46.8, 47.8, t);
    pedRedMat.opacity = 1 - sig; pedGreenMat.opacity = Math.max(0.0, sig);
    // fgWoman windows (cuts between shots are collector/camera fracas; position is pure f(t))
    if (t >= 35.267 && 41 > t) { // S6: cam+[1.65,up,-1.7] from new S6 camera keys, moving with push-in
      fgAnchor.visible = true;
      const camU = (t - 35.267) / (41 - 35.267);
      const camX = lerp(16.6, 16.7, camU), camZ = lerp(61, 60.2, camU); // S6 camera keys pos[16.6,1.8,61]->[16.7,1.8,60.2] look[18.2,2.2,52]
      fgAnchor.position.set(camX + 1.65, 0.48 + Math.abs(Math.sin(t * 4.4)) * 0.04, camZ - 1.7); // up-axis raise: feet off-frame at this dist; still t38 canopy x~65-100 y~5-42, head x86-100
      fgWoman.rotation.y = Math.atan2(0.1, -0.8); // facing = movement dir (push-in)
      const l = fgWoman.userData.limbs; l.legL.rotation.x = Math.sin(t * 4.4) * 0.4; l.legR.rotation.x = -Math.sin(t * 4.4) * 0.4;
    } else if (t >= 44.267 && 51.5 > t) { // S8 stand (18.6, 74.5), rack-focus target
      fgAnchor.visible = true;
      fgAnchor.position.set(18.6, 0, 74.5); // S8 cam[16.8,2.6,78] look[18.9,3,52]: head x79%, umb x63-100% (20.5 was x112%)
      fgWoman.rotation.y = Math.PI; fgWoman.position.y = 0;
      fgWoman.userData.limbs.legL.rotation.x = 0; fgWoman.userData.limbs.legR.rotation.x = 0;
    } else if (t >= 51.5 && 54 > t) { // S9: start SE of sign near stall east end, exit east
      fgAnchor.visible = true;
      const u = smooth(51.5, 54, t);
      fgAnchor.position.set(lerp(29.5, 36, (t - 51.5) / 2.5), Math.abs(Math.sin(t * 5)) * 0.04, 80); // integrator (g): start x29.5 so she starts right ~86%
      fgWoman.rotation.y = Math.PI / 2; // facing east = movement dir
      const l = fgWoman.userData.limbs; l.legL.rotation.x = Math.sin(t * 5) * 0.5; l.legR.rotation.x = -Math.sin(t * 5) * 0.5;
    } else fgAnchor.visible = false;
    fgUmb.group.rotation.z = Math.sin(t * 1.3) * 0.04;
    // S10 tiny umbrella drifts toward camera (south) 54–58
    const ts = smooth(54, 58, t);
    tinyAnchor.visible = t >= 54 && 58 > t;
    tinyAnchor.position.set(lerp(55, 40, ts), 0, 62); // westbound along canyon lane
    tinyPerson.rotation.y = -Math.PI / 2; // facing west = movement dir
    taxi10.position.x = lerp(62, 22, smooth(54, 58, t)); taxi10.position.z = 63;
    canyonLamps.forEach(l => l.visible = t >= 54 && 58 > t); // S10 gate
    // lamp / neon subtle flicker (pure)
    fruitLampMats.forEach((m, i) => m.emissiveIntensity = 0.55 + Math.sin(t * 11 + i * 2.1) * 0.07);
    neonMats.forEach((m, i) => { if (m.opacity !== undefined && i === 99) m.opacity = 1; });
  }
  update(0);
  return { group, update, anchors, refs };
}
