// Child with the treasure map at the west edge of the plaza tree planter. Always-on, no lights, no visibility gating.
// The sheet lies on a low table covered in dark cloth, with a desk lamp over it (the Blender render lights it).
// Page coordinates px, py (1280x640, the sheet and a little around it): 1 unit = M metres, centred at (640, 320),
// py growing towards +z. Local frame: origin = centre of the page on the table top, +z = reader/camera side, ground at y = -0.95.

import { drawMap, PAGE } from './child-map-art.js';
import { WALKING } from './walking.js';

const M = 0.7 / 1180;
const local = (px, py) => [(px - 640) * M, (py - 320) * M];

function seededRand(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

// Torn outline of the sheet, each side listed from left to right or from top to bottom.
const TOP = [[108, 14], [200, 9], [300, 7], [400, 9], [480, 10], [560, 15], [640, 17], [700, 24], [760, 27], [830, 24], [890, 27], [950, 30], [1000, 35], [1080, 44]];
const RIGHT = [[1080, 44], [1094, 70], [1128, 98], [1172, 142], [1177, 250], [1183, 380], [1188, 500], [1186, 640]];
const BOTTOM = [[30, 575], [150, 592], [250, 599], [450, 613], [620, 619], [800, 628], [900, 626], [1050, 634], [1186, 640]];
const LEFT = [[108, 14], [101, 100], [86, 160], [76, 220], [62, 290], [56, 340], [49, 420], [41, 500], [30, 575]];
// Fold lines: [points, height (m), width (page units)]
const FOLDS = [[[1188, 120], [1300, 330], [1420, 420]], [[20, 200], [-90, 380], [-60, 640]], [[1190, 470], [1330, 520]], [[300, -40], [520, -90], [760, -60]],
  [[1150, -30], [1290, 80]], [[-80, 60], [40, -20]], [[200, 690], [600, 720], [900, 700]]];
const CREASES = [
  [[[378, 0], [362, 150], [345, 300], [333, 450], [322, 640]], 0.0036, 16],
  [[[630, 10], [627, 180], [625, 330], [623, 470], [622, 640]], -0.0030, 13],
  [[[888, 20], [893, 180], [896, 330], [902, 480], [906, 640]], 0.0034, 17],
  [[[40, 288], [200, 300], [350, 313], [630, 328], [895, 345], [1190, 366]], 0.0028, 15],
  [[[170, 30], [150, 200], [130, 440]], 0.0013, 22],
  [[[990, 500], [1060, 560], [1130, 630]], 0.0017, 14],
  [[[1000, 36], [1080, 150], [1180, 230]], -0.0018, 24],
];

function along(path, t) { // point at fraction t of a polyline's length
  const seg = [];
  let total = 0;
  for (let i = 1; i < path.length; i++) { const l = Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]); seg.push(l); total += l; }
  let d = t * total;
  for (let i = 0; i < seg.length; i++) {
    if (d <= seg[i] || i === seg.length - 1) {
      const u = seg[i] ? d / seg[i] : 0;
      return [path[i][0] + (path[i + 1][0] - path[i][0]) * u, path[i][1] + (path[i + 1][1] - path[i][1]) * u];
    }
    d -= seg[i];
  }
  return path[path.length - 1];
}

function distTo(path, x, y) {
  let best = Infinity, bx = Infinity, by = 0;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i], ax = a[0], ay = a[1], dx = b[0] - ax, dy = b[1] - ay;
    const u = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy))), ex = x - ax - dx * u, ey = y - ay - dy * u, d = ex * ex + ey * ey;
    if (d < best) { best = d; bx = ex; by = ey; }
  }
  return Math.hypot(bx, by);
}

// Smooth value noise, 0..1.
function lumps(x, y) {
  const at = (i, j) => { const n = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return n - Math.floor(n); };
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
}

// Height of the paper's folds and wrinkles at a page point (metres).
function foldHeight(px, py) {
  let h = 0;
  for (const [path, a, w] of CREASES) h += 1.4 * a * Math.exp(-Math.hypot(distTo(path, px, py), 7) / w);    // rounded, not a seam
  // crumpling: uneven patches, never stripes
  return h + 0.0022 * (lumps(px / 120, py / 95) - 0.5) + 0.0009 * (lumps(px / 41 + 7, py / 36 + 3) - 0.5);
}

function clothHeight(px, py) {
  let y = 0.0016 * Math.sin(px * 0.031 + py * 0.017) + 0.0013 * Math.sin(px * 0.013 - py * 0.044);
  for (const f of FOLDS) y += 0.010 * Math.exp(-((distTo(f, px, py) / 26) ** 2));
  return y;
}

// Tangent-space normal map of a height field over the page rectangle (x0, y0, w, h) in page units.
function normalTexture(THREE, height, x0, y0, w, h, cell) {
  const nx = Math.round(w / cell), ny = Math.round(h / cell);
  const H = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) H[j * nx + i] = height(x0 + (i + 0.5) * cell, y0 + (j + 0.5) * cell);
  const cv = document.createElement('canvas'); cv.width = nx; cv.height = ny;
  const ctx = cv.getContext('2d'), img = ctx.createImageData(nx, ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const at = (a, b) => H[Math.max(0, Math.min(ny - 1, b)) * nx + Math.max(0, Math.min(nx - 1, a))];
    const dx = (at(i + 1, j) - at(i - 1, j)) / (2 * cell * M), dz = (at(i, j + 1) - at(i, j - 1)) / (2 * cell * M);
    const l = Math.hypot(dx, dz, 1), k = (j * nx + i) * 4;
    img.data[k] = 127.5 + 127.5 * (-dx / l); img.data[k + 1] = 127.5 + 127.5 * (dz / l); img.data[k + 2] = 127.5 + 127.5 / l; img.data[k + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.NoColorSpace; tex.anisotropy = 8;
  return tex;
}

function sheetGeometry(THREE) {
  const nu = 56, nv = 32, rnd = seededRand(41);
  const jag = (path, n, amp) => Array.from({ length: n + 1 }, (_, i) => {
    const [x, y] = along(path, i / n);
    const j = i === 0 || i === n ? 0 : 1;
    return [x + (rnd() - 0.5) * amp * j, y + (rnd() - 0.5) * amp * j];
  });
  const top = jag(TOP, nu, 4.5), bot = jag(BOTTOM, nu, 4.5), left = jag(LEFT, nv, 4.5), right = jag(RIGHT, nv, 4.5);
  const c00 = top[0], c10 = top[nu], c01 = bot[0], c11 = bot[nu];
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= nv; j++) {
    const t = j / nv;
    for (let i = 0; i <= nu; i++) {
      const s = i / nu;
      const [px, py] = [0, 1].map((k) => (1 - t) * top[i][k] + t * bot[i][k] + (1 - s) * left[j][k] + s * right[j][k]
        - ((1 - s) * (1 - t) * c00[k] + s * (1 - t) * c10[k] + (1 - s) * t * c01[k] + s * t * c11[k]));
      // the paper has been carried in a pocket: the panels bow (folds and fine wrinkles are in the normal map)
      let h = 0.0020 * Math.sin(px * 0.0115 + 0.6) * Math.sin(py * 0.0103 + 1.9);
      for (const [path, a, w] of CREASES) h += 0.6 * a * Math.exp(-distTo(path, px, py) / (w * 2.5));
      const edge = Math.min(s * 1.6, (1 - s) * 1.6, t, 1 - t);
      h += 0.010 * Math.max(0, 1 - edge / 0.09) ** 2;                                           // edges lift
      h += 0.028 * Math.max(0, 1 - Math.hypot(px - 1150, py - 90) / 150) ** 2;                  // curled top-right corner
      h += 0.014 * Math.max(0, 1 - Math.hypot(px - 40, py - 570) / 170) ** 2;
      const [x, z] = local(px, py);
      pos.push(x, 0.006 + h, z);
      uv.push((px - PAGE.x0) / PAGE.w, 1 - (py - PAGE.y0) / PAGE.h);
    }
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// The cloth over the table top: a flat sheet (its folds are in the normal map) that drops over the edges.
function clothGeometry(THREE, w, d) {
  const g = new THREE.PlaneGeometry(w, d, 22, 16);
  g.rotateX(-Math.PI / 2);
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const drop = Math.max(0, Math.abs(p.getX(i)) - w / 2 + 0.07, Math.abs(p.getZ(i)) - d / 2 + 0.07);
    p.setY(i, -0.004 - drop * drop * 14);
    uv.setXY(i, p.getX(i) / w + 0.5, 0.5 - p.getZ(i) / d);
  }
  g.computeVertexNormals();
  return g;
}

// On foot the child is a real figure (district/locals.js): on a higher stool, so that the arms lie on the table. Ground 0.15, table top 0.95.
export const CHILD = WALKING ? [{ pos: [38.95, 0.15, 43.22], yaw: 0, act: 'draw', seat: 0.5, table: 0.806, warm: [1.25, 0.8, 0.38], phase: 3, look: { h: 0.76, sex: 'f', style: 'bob', wear: 'shorts', coat: 0x3f5a52 } }] : [];

export function buildChildMap(THREE) {
  const group = new THREE.Group(); group.name = 'childMap';
  group.position.set(38.95, 0.95, 43.8);
  const std = (name, color, o) => new THREE.MeshStandardMaterial({ name: `childMap.${name}`, color, roughness: 0.9, ...o });
  const teal = std('teal', 0x1e3438), skin = std('skin', 0xc99674), hair = std('hair', 0x17110d),
    wood = std('wood', 0x3a2418), metal = std('metal', 0x2e3436, { roughness: 0.5, metalness: 0.6 }),
    cloth = std('cloth', 0x2a414c, { roughness: 1.0 }), stitch = std('stitch', 0x6f6748),
    glow = std('glow', 0xfff2cc, { emissive: 0xffd98a, emissiveIntensity: 2.4, roughness: 0.4 });
  const add = (geo, mat, x = 0, y = 0, z = 0, name = mat.name) => {
    const m = new THREE.Mesh(geo, mat); m.name = name; m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true; group.add(m); return m;
  };
  const limb = (from, to, r, mat) => {
    const a = new THREE.Vector3(...from), d = new THREE.Vector3(...to).sub(a);
    const m = add(new THREE.CapsuleGeometry(r, d.length(), 4, 10), mat);
    m.position.copy(a).addScaledVector(d, 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    return m;
  };
  const ball = (r, mat, x, y, z, name) => add(new THREE.SphereGeometry(r, 10, 7), mat, x, y, z, name);
  const box = (w, h, d, mat, x, y, z) => add(new THREE.BoxGeometry(w, h, d), mat, x, y, z);

  // the map
  const paper = std('paper', 0xcfc7b4, { roughness: 0.82, side: THREE.DoubleSide });
  if (typeof document !== 'undefined') {
    const cv = document.createElement('canvas'); cv.width = PAGE.w * 2; cv.height = PAGE.h * 2;
    drawMap(cv.getContext('2d'), 2, { TOP, RIGHT, BOTTOM, LEFT, CREASES });
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 16;
    // shortcut: a faint warm self-glow keeps it readable in the walk view, which has no lamp light
    Object.assign(paper, { map: tex, emissiveMap: tex });
    paper.color.set(0xffffff); paper.emissive.set(0xffd9a0); paper.emissiveIntensity = 0.12;
    paper.normalMap = normalTexture(THREE, foldHeight, PAGE.x0, PAGE.y0, PAGE.w, PAGE.h, 2);
  }
  add(sheetGeometry(THREE), paper);

  // table with its cloth, and two rows of stitching along one hem
  const TW = 1.3, TD = 0.78;
  if (typeof document !== 'undefined') cloth.normalMap = normalTexture(THREE, clothHeight, 640 - TW / 2 / M, 320 - TD / 2 / M, TW / M, TD / M, 4);
  add(clothGeometry(THREE, TW, TD), cloth);
  box(TW - 0.08, 0.04, TD - 0.08, wood, 0, -0.045, 0);
  for (const x of [-0.56, 0.56]) for (const z of [-0.3, 0.3]) box(0.05, 0.89, 0.05, wood, x, -0.505, z);
  for (let i = 0; i < 26; i += 2) {
    const [x, z] = local(1196 + i * 9, 590 - i * 3.1 - 8 * Math.sin(i / 8));
    for (const off of [0, 17]) box(0.0045, 0.0016, 0.0016, stitch, x, 0.0015, z + off * M).rotation.y = 0.33;
  }

  // the child, on a stool across the table, leaning over the map
  if (WALKING) {
    add(new THREE.CylinderGeometry(0.165, 0.155, 0.035, 24), wood, 0, -0.3175, -0.58);
    for (const x of [-1, 1]) for (const z of [-1, 1]) limb([0.1 * x, -0.33, -0.58 + 0.1 * z], [0.14 * x, -0.79, -0.58 + 0.14 * z], 0.014, wood);
    for (const s of [-1, 1]) { limb([-0.125, -0.64, -0.58 + 0.125 * s], [0.125, -0.64, -0.58 + 0.125 * s], 0.009, wood); limb([0.12 * s, -0.56, -0.7], [0.12 * s, -0.56, -0.46], 0.009, wood); }
  } else {
    add(new THREE.CylinderGeometry(0.17, 0.17, 0.05, 20), wood, 0, -0.455, -0.55);
    for (const x of [-0.1, 0.1]) for (const z of [-0.65, -0.45]) box(0.035, 0.45, 0.035, wood, x, -0.71, z);
    for (const s of [-1, 1]) {
      limb([0.08 * s, -0.36, -0.54], [0.11 * s, -0.36, -0.29], 0.065, teal);
      limb([0.11 * s, -0.38, -0.27], [0.12 * s, -0.88, -0.25], 0.048, teal);
      box(0.1, 0.07, 0.17, hair, 0.12 * s, -0.915, -0.21);
    }
    limb([0, -0.31, -0.55], [0, 0.04, -0.5], 0.115, teal);
    limb([0, 0.13, -0.49], [0, 0.2, -0.47], 0.042, skin);
    ball(0.125, skin, 0, 0.3, -0.44);
    ball(0.137, hair, 0, 0.34, -0.47);
    for (const s of [-1, 1]) {
      ball(0.055, hair, 0.11 * s, 0.27, -0.455); // bob
      ball(0.013, hair, 0.042 * s, 0.275, -0.323); // eyes, looking down
      limb([0.14 * s, 0.07, -0.5], [0.34 * s, 0.04, -0.37], 0.047, teal);
      limb([0.34 * s, 0.04, -0.37], [0.3 * s, 0.018, -0.26], 0.036, teal);
      ball(0.03, skin, 0.29 * s, 0.014, -0.235).scale.set(1, 0.55, 1.2); // hand at the top corner of the sheet
    }
  }

  // desk lamp clamped to the back edge; its bulb is where the render puts the light
  limb([-0.6, 0, -0.34], [-0.55, 0.45, -0.38], 0.012, metal);
  limb([-0.55, 0.45, -0.38], [-0.34, 0.6, -0.31], 0.012, metal);
  const shade = add(new THREE.ConeGeometry(0.085, 0.11, 24, 1, true), std('shade', 0x26373a, { side: THREE.DoubleSide }), -0.31, 0.6, -0.29);
  shade.rotation.set(-0.45, 0, 0.55);
  ball(0.026, glow, -0.29, 0.565, -0.27, 'childMap.lampBulb');

  // small lantern on the far corner
  add(new THREE.CylinderGeometry(0.06, 0.07, 0.03, 16), metal, 0.56, 0.01, -0.3);
  ball(0.045, glow, 0.56, 0.075, -0.3).scale.set(1, 1.3, 1);
  for (const dx of [-0.05, 0.05]) box(0.01, 0.14, 0.01, metal, 0.56 + dx, 0.09, -0.3);
  add(new THREE.ConeGeometry(0.078, 0.055, 16), metal, 0.56, 0.19, -0.3);
  return group;
}
