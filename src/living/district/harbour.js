// Harbour district: waterfront promenade, piers, water, far-shore skyline, ferris wheel, ridges.
// Always-on world geometry (no shot gating). Same interface as crossing.js buildDistrict.
// Layout (x east, +z south): promenade z -34..-20 meets crossing's north edge (z -20); quay z=-34;
// water z -34..-460; far shore z -438.., skyline z ~-445, ridges z -520..-660 (low-poly, distant).

const SW = 0.15;                       // walk surface top (matches crossing sidewalks)
const BX0 = -40, BX1 = 80;             // promenade x span = crossing bounds
export const QUAY_Z = -34, PROM_Z1 = -20, SHORE_Z = -438;
// Pier decks [x0, x1, z0, z1] (z0 north end). Near pier from quay; far pier from far shore.
export const PIERS = {
  near: [-30, -22, -110, QUAY_Z],
  far: [20, 28, SHORE_Z, -330],
};
// Ferry berths: centre [x, z] and heading yaw (forward local +x). Hull 44 x 9 m; 4.5 m clear of each pier head.
export const FERRY = { len: 44, beam: 9 };
export const BERTHS = {
  A: { pos: [-26, PIERS.near[2] - 9], heading: [1, 0] },   // north of near pier head, bow east
  B: { pos: [24, PIERS.far[3] + 9], heading: [-1, 0] },        // south of far pier head, bow west
};

// mulberry32: local so geometry is seed-stable without a sim.
function rng32(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// Closed-form water height: sum of 3 travelling sines (view-side, seekable from t).
export function waveHeight(x, z, t) {
  return 0.18 * Math.sin(0.11 * x + 0.07 * z + 1.3 * t)
    + 0.10 * Math.sin(-0.05 * x + 0.16 * z + 1.9 * t + 1.7)
    + 0.05 * Math.sin(0.31 * x - 0.23 * z + 2.7 * t + 0.4);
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
    lamp: std(0x3a2f14, { emissive: 0xf5e67d, emissiveIntensity: 3 }),
  };

  // ---------- promenade + quay wall ----------
  add(box, M.paving, (BX0 + BX1) / 2, SW / 2, (QUAY_Z + PROM_Z1) / 2, BX1 - BX0, SW, PROM_Z1 - QUAY_Z);
  walkRects.push([BX0, BX1, QUAY_Z + 0.6, PROM_Z1, SW]);
  add(box, M.quay, (BX0 + BX1) / 2, -1.5, QUAY_Z + 0.5, BX1 - BX0, 3.3, 1);           // quay wall face into water
  // Railing along the quay edge, broken at the pier gangway.
  const [nx0, nx1] = PIERS.near;
  for (const [a, b] of [[BX0, nx0], [nx1, BX1]]) {
    add(box, M.rail, (a + b) / 2, SW + 1.05, QUAY_Z + 0.3, b - a, 0.08, 0.08);
    collide((a + b) / 2, SW + 0.55, QUAY_Z + 0.3, (b - a) / 2, 0.55, 0.1);
  }
  for (let x = BX0; x <= BX1; x += 2) if (x < nx0 || x > nx1) add(box, M.rail, x, SW + 0.55, QUAY_Z + 0.3, 0.06, 1.1, 0.06);
  // Lamp posts every 16 m on the landward side of the promenade.
  for (let x = BX0 + 6; x < BX1; x += 16) {
    add(new THREE.CylinderGeometry(0.1, 0.12, 4.5, 8), M.rail, x, SW + 2.25, PROM_Z1 - 1.2);
    add(new THREE.SphereGeometry(0.25, 10, 8), M.lamp, x, SW + 4.6, PROM_Z1 - 1.2);
    collide(x, SW + 2.25, PROM_Z1 - 1.2, 0.15, 2.25, 0.15);
  }

  // ---------- piers (timber decks on piles, side rails) ----------
  for (const [name, [x0, x1, z0, z1]] of Object.entries(PIERS)) {
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0;
    add(box, M.timber, cx, SW - 0.2, cz, w, 0.4, d);
    for (let z = z0 + 2; z < z1; z += 6) for (const x of [x0 + 0.6, x1 - 0.6]) add(new THREE.CylinderGeometry(0.3, 0.3, 4, 8), M.timber, x, -2, z);
    for (const x of [x0 + 0.1, x1 - 0.1]) {
      add(box, M.rail, x, SW + 1.05, cz, 0.08, 0.08, d);
      collide(x, SW + 0.55, cz, 0.1, 0.55, d / 2);
    }
    collide(cx, -2, cz, w / 2, 2 + SW, d / 2);       // deck + piles: hull/ped blocker
    if (name === 'near') walkRects.push([x0 + 0.3, x1 - 0.3, z0, QUAY_Z + 0.6, SW]);
  }

  // ---------- water: open grid, y displaced in update(t) ----------
  const WX0 = -600, WX1 = 600, WZ0 = -470, WZ1 = QUAY_Z;
  const waterGeo = new THREE.PlaneGeometry(WX1 - WX0, WZ1 - WZ0, 120, 48);
  waterGeo.rotateX(-Math.PI / 2); waterGeo.translate((WX0 + WX1) / 2, 0, (WZ0 + WZ1) / 2);
  const water = new THREE.Mesh(waterGeo, std(0x273a4c, { roughness: 0.16, metalness: 0.1 }));
  water.name = 'harbour.water'; group.add(water);
  const wpos = waterGeo.attributes.position;
  function update(t) {
    for (let i = 0; i < wpos.count; i++) wpos.setY(i, waveHeight(wpos.getX(i), wpos.getZ(i), t));
    wpos.needsUpdate = true; waterGeo.computeVertexNormals();
    wheel.rotation.z = t * 0.05;
  }

  // ---------- far shore + skyline (low-poly) ----------
  add(box, M.shore, 0, 0.5, SHORE_Z - 50, 1200, 3, 100);
  const facadeMats = [0, 1, 2, 3].map(() => windowMat(THREE, rng, 0x31383d, 0.28, 0.9));
  const SKY_Z = SHORE_Z - 14;
  const sr = rng32(seed + 7);
  for (let x = -470; x < 470;) {
    const w = 16 + sr() * 26, cx = x + w / 2, h = 38 + sr() * 48, d = 16 + sr() * 10;
    const hero = Math.abs(cx + 142) < 13 || Math.abs(cx - 138) < 12 || Math.abs(cx - 24) < 14 || Math.abs(cx + 45) < 16;
    if (!hero) add(box, facadeMats[(sr() * 4) | 0], cx, h / 2, SKY_Z - (sr() * 30), w, h, d);
    x += w + 3;
  }
  // Supertall with lit crown and edge strips.
  add(box, windowMat(THREE, rng, 0x647a84, 0.45, 1.3), -142, 53, SKY_Z, 26, 106, 20);
  add(box, std(0x2a363e, { emissive: 0xeaf2f8, emissiveIntensity: 2, roughness: 0.4 }), -142, 108, SKY_Z, 24, 5, 18);
  const edgeMat = std(0x22303a, { emissive: 0xdde6ea, emissiveIntensity: 0.35 });
  for (const dx of [-12, 12]) add(box, edgeMat, -142 + dx, 53, SKY_Z + 10.4, 0.8, 106, 0.8);
  // Diagonal-braced tower.
  add(box, windowMat(THREE, rng, 0x5a6e7a, 0.18, 0.7), 138, 38, SKY_Z, 24, 76, 20);
  const braceMat = std(0x1c262e, { emissive: 0xdde6ea, emissiveIntensity: 1.3 });
  const bLen = Math.hypot(24, 76), bAng = Math.atan2(76, 24);
  for (const a of [bAng, -bAng]) for (let k = 0; k < 3; k++) {
    const b = add(box, braceMat, 138, 76 * (0.25 + k * 0.25), SKY_Z + 10.5, bLen * 0.48, 0.9, 0.6);
    b.rotation.z = a; b.updateMatrix();
  }

  // ---------- ferris wheel on far shore ----------
  const FER = [-45, 30, SHORE_Z - 8];
  const fMat = std(0x30100f, { emissive: 0xc0272d, emissiveIntensity: 1.6, roughness: 0.4, metalness: 0.3 });
  const ferris = new THREE.Group(); ferris.name = 'harbour.ferris'; ferris.position.set(...FER); group.add(ferris);
  const wheel = new THREE.Group(); ferris.add(wheel);
  const fR = 12;
  wheel.add(new THREE.Mesh(new THREE.TorusGeometry(fR, 0.4, 8, 48), fMat));
  for (let i = 0; i < 8; i++) { const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, fR * 2, 5), fMat); sp.rotation.z = i * Math.PI / 8; wheel.add(sp); }
  for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, g = new THREE.Mesh(box, fMat); g.scale.set(1.2, 1.4, 1.2); g.position.set(Math.cos(a) * fR, Math.sin(a) * fR, 0); wheel.add(g); }
  wheel.add(new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), fMat));
  for (const s of [-1, 1]) { const leg = new THREE.Mesh(box, fMat); leg.scale.set(0.5, 31, 0.5); leg.position.set(s * 6.5, -14.5, 0); leg.rotation.z = s * 0.22; ferris.add(leg); }

  // ---------- ridges behind skyline (flat silhouettes; distant, low-poly) ----------
  [[-520, '#3E5560', 95, 11], [-590, '#4A6473', 110, 23], [-660, '#5F7883', 125, 37]].forEach(([z, col, peak, off], ri) => {
    const rr = rng32(seed + off), shape = new THREE.Shape(), W = 1900;
    for (let i = 0; i <= 42; i++) {
      const u = i / 42, x = -W / 2 + u * W, y = peak * (0.55 + 0.45 * Math.sin(u * 9 + ri * 2 + rr() * 1.5)) + rr() * 18;
      i ? shape.lineTo(x, y) : shape.moveTo(x, y);
    }
    shape.lineTo(W / 2, -10); shape.lineTo(-W / 2, -10); shape.closePath();
    add(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({ color: col }), 0, 0, z).name = 'harbour.ridge' + ri;
  });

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
      'harbour.water': [0, 0, -250],
      'harbour.pier.near': [(nx0 + nx1) / 2, SW, PIERS.near[2]],
      'harbour.pier.far': [(PIERS.far[0] + PIERS.far[1]) / 2, SW, PIERS.far[3]],
      'harbour.berth.A': [BERTHS.A.pos[0], 0, BERTHS.A.pos[1]],
      'harbour.berth.B': [BERTHS.B.pos[0], 0, BERTHS.B.pos[1]],
      'harbour.skyline': [0, 0, SKY_Z],
      'harbour.supertall': [-142, 106, SKY_Z],
      'harbour.ferris': FER,
    },
    update, // view-side: water waves + ferris rotation, closed-form in t (see MERGE.md)
  };
}
