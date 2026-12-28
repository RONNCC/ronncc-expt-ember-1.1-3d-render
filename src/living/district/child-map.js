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
const TOP = [[104, 7], [120, 3], [200, 1], [300, 1], [400, 3], [480, 6], [560, 9], [626, 12], [650, 14], [700, 15], [750, 18], [800, 21], [850, 24], [930, 27], [980, 31], [1030, 37], [1076, 44]];
const RIGHT = [[1076, 44], [1125, 96], [1175, 148], [1171, 164], [1177, 208], [1181, 252], [1184, 328], [1186, 370], [1183, 432], [1184, 478], [1188, 508], [1190, 568], [1194, 612], [1192, 652]];
const BOTTOM = [[26, 577], [33, 591], [43, 606], [71, 611], [109, 619], [150, 619], [200, 624], [250, 625], [305, 629], [390, 633], [520, 637], [700, 642], [900, 646], [1100, 650], [1192, 652]];
const LEFT = [[104, 7], [95, 20], [94, 50], [85, 80], [87, 109], [81, 149], [76, 194], [74, 229], [67, 251], [67, 283], [61, 294], [57, 330], [56, 391], [46, 434], [40, 480], [37, 517], [31, 542], [26, 577]];
// The top right corner is folded over: the torn edge of the flap, from one end of the fold to the other.
const FLAP = [[1076, 44], [1078, 64], [1083, 92], [1089, 110], [1101, 125], [1112, 132], [1128, 135], [1150, 139], [1175, 148]];
// Fold lines: [points, height (m), width (page units)]
const FOLDS = [[[1188, 120], [1300, 330], [1420, 420]], [[20, 200], [-90, 380], [-60, 640]], [[1190, 470], [1330, 520]], [[300, -40], [520, -90], [760, -60]],
  [[1150, -30], [1290, 80]], [[-80, 60], [40, -20]], [[200, 690], [600, 720], [900, 700]]];
// Creases, traced by eye: the line, the height of its raised ridge (m, negative for a fold the other way).
const FOLDED = [
  [[[373, 10], [369, 47], [358, 189], [346, 309], [340, 410], [330, 492], [322, 585], [319, 624]], 0.0019],
  [[[628, 12], [628, 37], [631, 169], [629, 327], [627, 448], [626, 577], [626, 624]], 0.0022],
  [[[884, 22], [886, 35], [896, 185], [903, 321], [910, 429], [914, 534], [919, 634]], 0.0022],
  [[[58, 291], [199, 306], [346, 313], [510, 321], [629, 327], [744, 334], [903, 346], [1009, 354], [1071, 363], [1192, 374]], 0.0018],
  [[[150, 60], [145, 232], [133, 418]], 0.00040],
  [[[985, 476], [1003, 497], [1046, 552], [1084, 598], [1128, 650]], -0.0016],
  [[[93, 209], [112, 180], [160, 130], [184, 100], [226, 40]], -0.00045],
  [[[640, 30], [672, 82], [715, 148]], -0.00028],
];
const HOLE = [629, 327]; // worn through where two folds cross
// a fold is never ruled: each line wanders a couple of units either side
const CREASES = FOLDED.map(([path, amp], n) => {
  const rnd = seededRand(300 + n), pts = [path[0]];
  let drift = 0;
  for (let i = 1; i < path.length; i++) {
    const [ax, ay] = path[i - 1], [bx, by] = path[i], len = Math.hypot(bx - ax, by - ay), m = Math.max(1, Math.round(len / 17));
    for (let j = 1; j <= m; j++) {
      drift = drift * 0.45 + (rnd() - 0.5) * 3.4;
      const u = j / m, k = Math.hypot(ax + (bx - ax) * u - HOLE[0], ay + (by - ay) * u - HOLE[1]) < 30 ? 0 : drift;
      pts.push([ax + (bx - ax) * u - (by - ay) / len * k, ay + (by - ay) * u + (bx - ax) / len * k]);
    }
  }
  return { path: pts, amp };
});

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

// Wrinkles and tooth of the paper at a page point (metres). The folds themselves are in the mesh.
function paperHeight(px, py) {
  return 0.0013 * (lumps(px / 120, py / 95) - 0.5) + 0.00055 * (lumps(px / 41 + 7, py / 36 + 3) - 0.5) + 0.00012 * (lumps(px / 3.1, py / 3.1) - 0.5);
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

// What the drawing (child-map-art.js) needs to know of the sheet.
export const SHAPE = { TOP, RIGHT, BOTTOM, LEFT, FLAP, CREASES };

// Value of a polyline at u along axis k (0: x from py, 1: y from px), held flat beyond its ends.
function crossing(path, v, k) {
  const o = 1 - k;
  if (v <= path[0][o]) return path[0][k];
  for (let i = 1; i < path.length; i++) if (v <= path[i][o]) {
    const u = (v - path[i - 1][o]) / (path[i][o] - path[i - 1][o] || 1);
    return path[i - 1][k] + (path[i][k] - path[i - 1][k]) * u;
  }
  return path[path.length - 1][k];
}

// The sheet as a mesh whose columns and rows run along the four main folds, packed close beside them:
// each fold is a real ridge a few millimetres wide, and each panel between them leans its own way.
function sheetGeometry(THREE) {
  const rnd = seededRand(41);
  const IN = 3; // the sheet stops this far inside its outline: the torn fringe (fringeGeometry) covers the rest
  const top = (px) => (px <= 1076 ? crossing(TOP, px, 1) + IN : Math.min(148, 44 + (px - 1076) * 1.05) + IN / 2);
  const across = [(py) => crossing(LEFT, py, 0) + IN, (py) => crossing(CREASES[0].path, py, 0), (py) => crossing(CREASES[1].path, py, 0),
    (py) => crossing(CREASES[2].path, py, 0), (py) => crossing(RIGHT, py, 0) - (py > 148 ? IN : 0)];
  const down = [top, (px) => crossing(CREASES[3].path, px, 1), (px) => crossing(BOTTOM, px, 1) - IN];
  const near = WALKING ? [0, 3, 8] : [0, 1.5, 3.5, 6, 11]; // page units either side of a fold: fewer for the browser's walk view
  const lines = (n, step) => { // [segment, offset from its start or end, or a fraction between]
    const out = [];
    for (let s = 0; s < n; s++) {
      const pre = s ? near : [0, 4, 10], post = s < n - 1 ? near : [0, 4, 10], inner = WALKING ? 8 : step;
      for (const d of pre.slice(s ? 1 : 0)) out.push([s, d, 0]);
      for (let i = 1; i < inner; i++) out.push([s, null, i / inner]);
      for (const d of [...post].reverse()) out.push([s, -d, 1]);
    }
    return out;
  };
  const place = (fs, [s, d, f], v) => {
    const a = fs[s](v), b = fs[s + 1](v), m = 17, len = Math.max(1, b - a - 2 * m);
    if (d === null) return a + m + len * f;
    return d >= 0 && f === 0 ? a + d : b + d;
  };
  const cols = lines(4, 11), rows = lines(2, 12), nu = cols.length - 1, nv = rows.length - 1;
  const knots = (v, at, h) => { // piecewise straight: a panel is flat and leans
    for (let i = 1; i < at.length; i++) if (v <= at[i] || i === at.length - 1) return h[i - 1] + (h[i] - h[i - 1]) * (v - at[i - 1]) / (at[i] - at[i - 1]);
    return 0;
  };
  const ridge = (px, py) => {
    let h = 0;
    for (const c of CREASES) {
      let best = 18, side = 1;
      for (let i = 1; i < c.path.length; i++) {
        const [ax, ay] = c.path[i - 1], dx = c.path[i][0] - ax, dy = c.path[i][1] - ay;
        const u = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
        const d = Math.hypot(px - ax - dx * u, py - ay - dy * u);
        if (d < best) { best = d; side = Math.abs(dy) > Math.abs(dx) ? Math.sign(px - ax - dx * u) : Math.sign(py - ay - dy * u); }
      }
      // steep on one flank, long on the other, and stronger here than there
      const w = side > 0 ? 9 : 4.5;
      if (best < w) h += c.amp * (1 - best / w) ** 1.4 * (0.65 + 0.7 * lumps(px / 63 + 3, py / 63));
    }
    return h;
  };
  const heightAt = (px, py) => {
    let h = knots(px, [across[0](py), across[1](py), across[2](py), across[3](py), across[4](py)], [0.0004, 0.0046, 0.0008, 0.0042, 0.001])
      + knots(py, [down[0](px), down[1](px), down[2](px)], [0.0004, 0.0030, 0]);
    h += ridge(px, py) + 0.0012 * Math.sin(px * 0.0115 + 0.6) * Math.sin(py * 0.0103 + 1.9);
    const edge = Math.max(0, Math.min(px - across[0](py), across[4](py) - px, py - down[0](px), down[2](px) - py)) / 60;
    h += 0.004 * Math.max(0, 1 - edge) ** 2;                                                  // edges lift
    h += 0.008 * Math.max(0, 1 - Math.hypot(px - 1130, py - 95) / 130) ** 2;                  // pulled up by the flap
    return h + 0.014 * Math.max(0, 1 - Math.hypot(px - 40, py - 570) / 170) ** 2;
  };
  const pos = [], uv = [], idx = [], at = [];
  for (let j = 0; j <= nv; j++) {
    for (let i = 0; i <= nu; i++) {
      let px = 640, py = place(down, rows[j], 640);
      for (let n = 0; n < 4; n++) { px = place(across, cols[i], py); py = place(down, rows[j], px); }
      const h = heightAt(px, py);
      const [x, z] = local(px, py);
      pos.push(x, 0.006 + h, z); at.push([px, py]);
      uv.push((px - PAGE.x0) / PAGE.w, 1 - (py - PAGE.y0) / PAGE.h);
    }
  }
  const holed = (p, q, r) => Math.hypot(((p[0] + q[0] + r[0]) / 3 - HOLE[0] - 0.6) * 1.35, ((p[1] + q[1] + r[1]) / 3 - HOLE[1]) * 0.8) < 1.7 + 1.7 * rnd(); // a frayed nick, longer down the page
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
    for (const t of [[a, c, b], [b, c, d]]) if (!holed(at[t[0]], at[t[1]], at[t[2]])) idx.push(...t);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return { sheet: g, heightAt };
}

// Geometry from rows of [page x, page y, height, texture x, texture y].
function stripGeometry(THREE, rows) {
  const pos = [], uv = [], idx = [], n = rows[0].length;
  for (const row of rows) for (const [px, py, h, tx, ty] of row) {
    const [x, z] = local(px, py);
    pos.push(x, 0.006 + h, z); uv.push((tx - PAGE.x0) / PAGE.w, 1 - (ty - PAGE.y0) / PAGE.h);
  }
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i; idx.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

// The torn edge: a narrow band lying on the border of the sheet whose outer side is ragged, down to a couple of millimetres.
function fringeGeometry(THREE, heightAt) {
  const rim = [...LEFT.slice().reverse(), ...TOP.slice(1)], rest = [...BOTTOM, ...RIGHT.slice(2).reverse().slice(1)], step = WALKING ? 9 : 3.4;
  return [[rim, 1], [rest, -1]].map(([path, side], n) => {
    let len = 0;
    for (let i = 1; i < path.length; i++) len += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
    const rnd = seededRand(77 + n), count = Math.round(len / step), rows = [];
    for (let i = 0; i <= count; i++) {
      const s = i * step, p = along(path, i / count), a = along(path, Math.max(0, i / count - 7 / len)), b = along(path, Math.min(1, i / count + 7 / len));
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = (b[1] - a[1]) / l * side, ny = -(b[0] - a[0]) / l * side; // outwards
      const bite = Math.max(0, lumps(s / 21 + 5, n) - 0.72) * 9, ends = Math.min(1, i / 6, (count - i) / 6);
      const out = ((lumps(s / 37, 3 + n) - 0.5) * 4 + (lumps(s / 8, 9 + n) - 0.45) * 4.4 + (rnd() - 0.5) * 2.6 - bite) * ends;
      rows.push([-12, -4, out].map((d, k) => {
        const px = p[0] + nx * d, py = p[1] + ny * d;
        const inside = Math.min(d, -4), h = heightAt(p[0] + nx * inside, p[1] + ny * inside);
        return [px, py, h + [-0.0004, 0.0004, 0][k], px, py];
      }));
    }
    return stripGeometry(THREE, rows);
  });
}

// The folded-over corner. Its underside is painted beyond the fold, where the corner would lie if it were opened again.
function flapGeometry(THREE, heightAt) {
  const [a, b] = [FLAP[0], FLAP[FLAP.length - 1]], dx = b[0] - a[0], dy = b[1] - a[1], q = dx * dx + dy * dy, rnd = seededRand(9), rows = [];
  const nu = WALKING ? 14 : 32, nv = 5;
  for (let i = 0; i <= nu; i++) {
    const u = i / nu, f = [a[0] + dx * u, a[1] + dy * u], e = along(FLAP, u), rag = i && i < nu ? (rnd() - 0.5) * 2.4 : 0, row = [];
    for (let j = 0; j <= nv; j++) {
      const v = j / nv, px = f[0] + (e[0] + rag - f[0]) * v + 0.8 * (1 - v), py = f[1] + (e[1] + rag - f[1]) * v - 0.8 * (1 - v);
      const reach = Math.min(1, Math.hypot(e[0] - f[0], e[1] - f[1]) / 30);
      const k = 2 * ((px - a[0]) * dy - (py - a[1]) * dx) / q;                                 // mirrored over the fold
      row.push([px, py, heightAt(px, py) + 0.0006 + reach * (0.0055 * Math.sin(Math.PI * Math.min(1, v * 0.8)) + 0.001 * v), px - k * dy, py + k * dx]);
    }
    rows.push(row);
  }
  return stripGeometry(THREE, rows);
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
    const cv = document.createElement('canvas'), k = WALKING ? 1.5 : 2; cv.width = PAGE.w * k; cv.height = PAGE.h * k;
    drawMap(cv.getContext('2d', { willReadFrequently: true }), k, SHAPE);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 16;
    // shortcut: a faint warm self-glow keeps it readable in the walk view, which has no lamp light
    Object.assign(paper, { map: tex, emissiveMap: tex });
    paper.color.set(0xffffff); paper.emissive.set(0xffd9a0); paper.emissiveIntensity = 0.12;
    paper.normalMap = normalTexture(THREE, paperHeight, PAGE.x0, PAGE.y0, PAGE.w, PAGE.h, 1.5);
  }
  const { sheet, heightAt } = sheetGeometry(THREE);
  add(sheet, paper);
  for (const g of fringeGeometry(THREE, heightAt)) add(g, paper);
  add(flapGeometry(THREE, heightAt), paper);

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
