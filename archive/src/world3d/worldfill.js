// worldfill.js — gap-hunt backfill ONLY (no duplicates of existing geometry).
// Canonical export: build (single name, no aliases). Contract sections 2/3/4/6.
// INTEGRATOR WIRING (required): add this root to ALL FOUR VIS lists in scene.html
//   (main, extA, extB, extC). update(t) self-gates subgroups by window:
//   mainFill before 61.5, extAFill 61.5..84.5, extBFill 84.5..105, none from 105 (section 6).
// anchors: {} — this zone owns no section 3.2 registry anchor (camera3d precedent);
//   duplicating a live anchor (e.g. harbour.ferryTrack, which moves) would corrupt R.
// refs: mainFill, extAFill, extBFill, quayApron, connectorRoad, catenary, canyonEast, glitterWater.
//
// GAP LIST (coords filled here; everything else audited and already covered — see report):
// MAIN window:
//  G1 quay apron+kerb z-100..-78 x-110..130 (water/street seam at z=-100, S1 FG, S11 terminus)
//  G2 NS connector road x29.5..40.5 z-78..20 (alley lane mouth z20 north to quay; was bare lot)
//  G3 lane side walls x29.2/40.8 z-28..20 h1.1 + harbour sheds h2.0 x13.9..29.4 / 40.7..56.2 z-34..-12
//  G4 quay bollards z=-97.5 x-102..126 step6 + quay lamps z=-94 x-90..120 step30
//  G5 zebra-to-WingKee footpath x1..27 z44..53 (zebra south end z44 to pavement z53)
//  G6 WingKee rear annex x11..25.8 z48.5..51.1 h5.4; west neighbour body x4..10; east body x26.4..33.4
//     (facade was a 0.5-deep skin; east 5G sign floated at x29.9 with no building behind)
//  G7 pavement extensions: south z71..77 and north z53..60, x59..120 and x-50..-31 (existed only x-31..59)
//  G7b S5-tail day ground overlay x50..110 z55..80 + lighter ballast strips z60.6/63.2 (t33.6 black FG)
//  G8 catenary poles z70.5 (south) and z56.8 (north) x-10..110 step20, arms + contact wires z60.6/63.2
//     (no overhead poles existed; S5 contract beat: foreground pole streaks past in day tail)
//  G9 canyon east continuation x88..120 rows z44/z76 + end-cap silhouette x146..150 z-20..140 (S10 horizon)
// EXT-A window:
//  A1 glitter water plane x-60..100 z-60..84 y0.01 (S13 65-66.5 frame top beyond wash/pavement north edges z80/81)
//  A2 west pavement x-58..-18 z81..139 (S15 left frame edge past extA pavement west edge x-18)
//  A3 seawall extensions x-17..3 and x37..57 z112.5 (existing wall only x3..37)
//  A4 road strip x-18..58 z114..123 + kerb lines (extA window had taxi on bare pavement; mirrors extB road)
//  A5 west shop backfill x-35.8..-12.2 z128..131.2 h7.5 (S15 left BG past existing row west end x-11.8)
// EXT-B window:
//  B1 west ground x-45..-15 z84..144 + west road continuation x-45..-15 z114..123 with kerb lines
//  B2 shop backfill x-15.8..29.3 z128.2..131.4 h5.2 (existing extB shops only x30.8..54.3;
//     existing signs at world x15.2/24.8 floated with nothing behind them — fronts here at z128.2, signs z128.14)
//  B3 seawall extensions x-1.9..12.1 and x29.1..43.1 z110.35 (existing x12.1..29.1)
// Audited, NO fill needed: extC (sky/sea/wall cover S18 fov40 frame); S2 pull-up ground (street plane
//  covers frame); S9 stall surroundings (canyon south row continuous); dayrow backs (never framed);
//  north side of tram street in S4/S5 (canyon north row z39.5..48.5 already behind WingKee skin).

const SEED = 1723;
function mulberry(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export function build(THREE, scene, R) {
  const group = new THREE.Group();
  group.name = 'worldfill';
  scene.add(group);
  const std = (color, o) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.9, metalness: 0.05 }, o || {}));
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  function box(parent, w, h, d, mat, x, y, z) {
    const m = new THREE.Mesh(boxGeo, mat);
    m.scale.set(w, h, d); m.position.set(x, y, z); parent.add(m); return m;
  }
  function flat(parent, w, d, mat, x, y, z) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
    m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); parent.add(m); return m;
  }
  function cyl(parent, r1, r2, h, mat, x, y, z, seg) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg || 8), mat);
    m.position.set(x, y, z); parent.add(m); return m;
  }
  const refs = {};
  const mainFill = new THREE.Group(); mainFill.name = 'worldfillMain'; group.add(mainFill);
  const extAFill = new THREE.Group(); extAFill.name = 'worldfillExtA'; group.add(extAFill);
  const extBFill = new THREE.Group(); extBFill.name = 'worldfillExtB'; group.add(extBFill);
  refs.mainFill = mainFill; refs.extAFill = extAFill; refs.extBFill = extBFill;

  // ================= MAIN =================
  // G1 quay apron + kerb (seam: harbour water north edge z=-100, street plane south of it)
  const quayMat = std(0x2b353b, { roughness: 0.85 });
  refs.quayApron = flat(mainFill, 240, 22, quayMat, 10, 0.03, -89); // x-110..130 z-100..-78
  box(mainFill, 240, 0.25, 0.6, std(0x3a4147), 10, 0.155, -99.7); // kerb top y0.28, face to water
  // G2 NS connector road: alley lane (x29.5..40.5) north from z20 to quay strip
  refs.connectorRoad = flat(mainFill, 11, 98, std(0x272f36, { roughness: 0.6 }), 35, 0.03, -29); // z-78..20
  // G3 lane walls + low harbour sheds flanking connector (h2.0 stays under S11 ferry sightline, ray y≈2.7 at z0)
  const laneMat = std(0x0e1a1b);
  box(mainFill, 0.6, 1.1, 48, laneMat, 29.2, 0.55, -4); // x28.9..29.5 z-28..20
  box(mainFill, 0.6, 1.1, 48, laneMat, 40.8, 0.55, -4); // x40.5..41.1
  [[21.6, 0x1c2426], [48.4, 0x20282a]].forEach(([sx, col]) => {
    box(mainFill, 15.5, 2.0, 22, std(col, { roughness: 0.95 }), sx, 1.0, -23); // z-34..-12
    box(mainFill, 16.1, 0.18, 22.6, std(0x14181a), sx, 2.09, -23); // roof lip
  });
  // G4 quay bollards (instanced) + lamps
  const bolGeo = new THREE.CylinderGeometry(0.09, 0.11, 0.75, 8);
  const bols = new THREE.InstancedMesh(bolGeo, std(0x22282c, { metalness: 0.4, roughness: 0.5 }), 39);
  const dummy = new THREE.Object3D();
  for (let i = 0; 39 > i; i++) {
    dummy.position.set(-102 + i * 6, 0.41, -97.5); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1);
    dummy.updateMatrix(); bols.setMatrixAt(i, dummy.matrix);
  }
  bols.instanceMatrix.needsUpdate = true; mainFill.add(bols);
  const lampPoleMat = std(0x17191c, { metalness: 0.3, roughness: 0.7 });
  const lampHeadMat = std(0x3a2f14, { emissive: 0xf5e67d, emissiveIntensity: 2.2 });
  [-90, -60, -30, 0, 30, 60, 90, 120].forEach((lx) => {
    cyl(mainFill, 0.06, 0.08, 4.2, lampPoleMat, lx, 2.13, -94, 8);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), lampHeadMat);
    head.position.set(lx, 4.35, -94); mainFill.add(head);
  });
  // G5 footpath: zebra south end (z44) to WingKee pavement north edge (z53)
  flat(mainFill, 26, 9, std(0x39423c, { roughness: 0.7 }), 14, 0.03, 48.5); // x1..27 z44..53
  // G6 building bodies behind thin facades (fronts abut existing facade backs at z51.1/51.15)
  // Integrator subgroup: scene.html hides ONLY this in S5 tail 31.5-35.267 (annex blocks left frame at t33.6; ground G7b must stay).
  const wingkeeBodies = new THREE.Group(); wingkeeBodies.name = 'wingkeeBodies'; mainFill.add(wingkeeBodies); refs.wingkeeBodies = wingkeeBodies;
  box(wingkeeBodies, 14.8, 5.4, 2.6, std(0x5c554b), 18.4, 2.7, 49.8); // WingKee annex x11..25.8 z48.5..51.1
  box(wingkeeBodies, 6, 3.6, 2.6, std(0x6e6250), 7, 1.8, 49.8); // west neighbour body x4..10
  box(wingkeeBodies, 7, 4.5, 2.6, std(0x4c5650), 29.9, 2.25, 49.8); // east body behind 5G sign x26.4..33.4
  // G7 pavement extensions (match existing strips: south z71..77, north z53..60, top y0.09)
  box(mainFill, 61, 0.09, 6, std(0x5c6862, { roughness: 0.85, metalness: 0, emissive: 0x1e2622 }), 89.5, 0.045, 74); // south x59..120
  box(mainFill, 19, 0.09, 6, std(0x5c6862, { roughness: 0.85, metalness: 0, emissive: 0x1e2622 }), -40.5, 0.045, 74); // south x-50..-31
  box(mainFill, 61, 0.09, 7, std(0x68736c, { roughness: 0.85, metalness: 0, emissive: 0x222b27 }), 89.5, 0.045, 56.5); // north x59..120
  box(mainFill, 19, 0.09, 7, std(0x68736c, { roughness: 0.85, metalness: 0, emissive: 0x222b27 }), -40.5, 0.045, 56.5); // north x-50..-31
  // G7b S5-tail day ground x50..110 z55..80 (t33.6 bottom frame): street asphalt plane (street3d, in
  //   S5 hidden) + gap z60..71 between pavements read unlit black. Thin overlay y0.015 sits above that
  //   plane, below pavement tops (0.09) and tram ballast/rails; MeshStandard, metalness 0 -> catches dayHemi+sun.
  const s5GroundMat = std(0x6b7885, { roughness: 0.95, metalness: 0, emissive: 0x27313a });
  refs.s5TailGround = flat(mainFill, 60, 25, s5GroundMat, 80, 0.015, 67.5); // x50..110 z55..80
  // tram ballast strips lighter (cover tram3d ballast top 0.04 at z60.6; add south-track strip z63.2)
  const ballastMat = std(0x7d8894, { roughness: 0.95, metalness: 0, emissive: 0x2c363e });
  box(mainFill, 60, 0.012, 2.2, ballastMat, 80, 0.046, 60.6); // x50..110, top 0.052 < rail top 0.08
  box(mainFill, 60, 0.012, 2.2, ballastMat, 80, 0.046, 63.2);
  // G8 catenary: poles both kerbs (north x10/30 clear of S6 frame: off-axis 48/62 deg, half-fov 36)
  const cat = new THREE.Group(); cat.name = 'catenary'; mainFill.add(cat); refs.catenary = cat;
  const poleMat2 = std(0x232a2e, { metalness: 0.6, roughness: 0.5 });
  const wireMat = std(0x11161a, { roughness: 0.7 });
  [-10, 10, 30, 50, 70, 90, 110].forEach((px) => {
    cyl(cat, 0.07, 0.1, 6.8, poleMat2, px, 3.4, 70.5, 8); // south pole
    box(cat, 0.08, 0.08, 7.6, poleMat2, px, 6.55, 66.7); // arm over south track z63.2 (spans 62.9..70.5)
    cyl(cat, 0.07, 0.1, 6.8, poleMat2, px, 3.4, 56.8, 8); // north pole
    box(cat, 0.08, 0.08, 4.0, poleMat2, px, 6.55, 58.8); // arm over north track z60.6 (spans 56.8..60.8)
  });
  box(cat, 170, 0.035, 0.035, wireMat, 35, 6.45, 60.6); // contact wires x-50..120
  box(cat, 170, 0.035, 0.035, wireMat, 35, 6.45, 63.2);
  // G9 canyon east continuation + end-cap silhouette (S10 horizon past last towers x~88)
  const canyonEast = new THREE.Group(); canyonEast.name = 'canyonEast'; mainFill.add(canyonEast); refs.canyonEast = canyonEast;
  [[93, 24, 44, 0x252b28], [104, 28, 44, 0x252b28], [115, 22, 44, 0x252b28],
   [93, 26, 76, 0x2a2f2c], [104, 22, 76, 0x2a2f2c], [115, 30, 76, 0x2a2f2c]].forEach(([bx, bh, bz, col]) => {
    box(canyonEast, 9.5, bh, 9, std(col, { roughness: 0.9 }), bx, bh / 2, bz);
  });
  box(canyonEast, 4, 28, 160, std(0x1e2426), 148, 14, 60); // end cap x146..150 z-20..140

  // ================= EXT-A =================
  // A1 glitter water north of wash/pavement (former sea; contract S13: full-frame water, no horizon)
  const glitterTex = (() => {
    const c = document.createElement('canvas'); c.width = 256; c.height = 256;
    const g = c.getContext('2d'); const rnd = mulberry(SEED);
    g.fillStyle = '#4d4a3e'; g.fillRect(0, 0, 256, 256);
    for (let i = 0; 2600 > i; i++) {
      const p = rnd();
      g.fillStyle = 0.45 > p ? '#c6b384' : 0.75 > p ? '#445550' : '#8a7a52';
      g.globalAlpha = 0.25 + rnd() * 0.6;
      g.fillRect(rnd() * 256, rnd() * 256, 1 + rnd() * 3, 1 + rnd() * 2);
    }
    g.globalAlpha = 1;
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(10, 9);
    return t;
  })();
  const glitterMat = new THREE.MeshStandardMaterial({ map: glitterTex, roughness: 0.3, metalness: 0.35, emissive: 0x6b5626, emissiveIntensity: 0.25 });
  refs.glitterWater = flat(extAFill, 160, 144, glitterMat, 20, 0.01, 12); // x-60..100 z-60..84 (under wash y0.02 z80..120)
  // A2 west pavement (abuts extA pavement west edge x-18)
  flat(extAFill, 40, 58, std(0x232a2c, { roughness: 0.95 }), -38, 0.004, 110); // x-58..-18 z81..139
  // A3 seawall extensions (existing x3..37 z112.5 h0.8)
  box(extAFill, 20, 0.8, 0.7, std(0x2e3331), -7, 0.4, 112.5); // x-17..3
  box(extAFill, 20, 0.8, 0.7, std(0x2e3331), 47, 0.4, 112.5); // x37..57
  // A4 road strip + kerb lines (same footprint as extB road; extA taxi drives z119)
  flat(extAFill, 76, 9, std(0x11181a, { roughness: 0.65, metalness: 0.04 }), 20, 0.012, 118.5); // z114..123
  box(extAFill, 76, 0.012, 0.14, std(0x8a7a3f, { roughness: 0.6 }), 20, 0.018, 114.2);
  box(extAFill, 76, 0.012, 0.14, std(0x8a7a3f, { roughness: 0.6 }), 20, 0.018, 122.6);
  // A5 west shop backfill (existing row x-11.8..51.8 z128..131.2 h7.5; warm fronts, no invented signage)
  const warmFrontMat = new THREE.MeshStandardMaterial({ color: 0x2a2419, emissive: 0xcaa46a, emissiveIntensity: 0.55, roughness: 0.7 });
  [[-32, 0x2b3134], [-24, 0x33302a], [-16, 0x2b3134]].forEach(([sx, col]) => {
    box(extAFill, 7.6, 7.5, 3.2, std(col, { roughness: 0.95 }), sx, 3.75, 129.6); // front face z128
    const f = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 4.6), warmFrontMat);
    f.position.set(sx, 2.4, 127.95); f.rotation.y = Math.PI; extAFill.add(f);
  });

  // ================= EXT-B =================
  // B1 west ground + road continuation (abuts extB ground/road west edge x-15)
  flat(extBFill, 30, 60, std(0x16211f, { roughness: 0.75, metalness: 0.02 }), -30, 0.004, 114); // x-45..-15 z84..144
  flat(extBFill, 30, 9, std(0x11181a, { roughness: 0.65, metalness: 0.04 }), -30, 0.012, 118.5);
  box(extBFill, 30, 0.012, 0.14, std(0x8a7a3f, { roughness: 0.6 }), -30, 0.018, 114.2);
  box(extBFill, 30, 0.012, 0.14, std(0x8a7a3f, { roughness: 0.6 }), -30, 0.018, 122.6);
  // B2 shop backfill west+centre (existing buildings world x30.8..54.3, fronts z128.2;
  //    existing signs world x15.2/24.8 at z128.14 had no building behind — fronts here z128.2)
  const coolFrontMat = new THREE.MeshStandardMaterial({ color: 0x36494c, emissive: 0x9fc4bd, emissiveIntensity: 0.35, roughness: 0.4 });
  const shopCols = [0x2a2f30, 0x232b2c, 0x2e2a26];
  [-12, -4.5, 3, 10.5, 18, 25.5].forEach((sx, i) => {
    box(extBFill, 7.5, 5.2, 3.2, std(shopCols[i % 3], { roughness: 0.9 }), sx, 2.6, 129.8); // front z128.2 x sx+-3.75
    const f = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 1.5), coolFrontMat);
    f.position.set(sx, 1.7, 128.15); f.rotation.y = Math.PI; extBFill.add(f);
  });
  // B3 seawall extensions (existing x12.1..29.1 z110.35 h0.62)
  box(extBFill, 14, 0.62, 0.9, std(0x33393b, { roughness: 0.85 }), 5.1, 0.31, 110.35); // x-1.9..12.1
  box(extBFill, 14, 0.62, 0.9, std(0x33393b, { roughness: 0.85 }), 36.1, 0.31, 110.35); // x29.1..43.1

  const anchors = {}; // owns no registry anchor (see header)
  function update(t) {
    const tc = Number.isFinite(t) ? t : 0;
    mainFill.visible = (61.5 > tc); // main window 0..61.5
    extAFill.visible = (tc >= 61.5) && (84.5 > tc);
    extBFill.visible = (tc >= 84.5) && (105 > tc);
  }
  update(0);
  return { group, update, anchors, refs };
}
