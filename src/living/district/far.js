// Far district: distant skyline silhouettes beyond the street ends, so the road vanishing
// points close against a city instead of empty sky. Always-on, camera-agnostic static world.
// Same interface as crossing.js buildDistrict (MERGE.md): shared world coordinates, no
// colliders (everything here is far outside the playable bounds x -40..80, z -34..96), no
// lights, no walkable surface. Only geometry: layered tower slabs + glazed window rows,
// batched into one mesh per material.
//
// Placement (x east, y up, +z south):
//   west cluster  x -105..-345, z 20..80  (main road end, seen from the wide / low-reverse cams looking -x)
//   east cluster  x 125..340, z 15..95    (tram street end, seen from the driver POV / stopline looking +x)
//   south cluster z 175..340, x -70..130  (beyond the day row, seen from hero-follow looking +z)
//   ridges        x -430, x +455, z +390  (flat haze silhouettes behind the towers)
// Heights are layered by distance so tower tops land in the sky band above the rooflines
// (near rows are 8-30 m at <= 95 m; a top at 40 m, 200 m out, sits ~11 deg above the horizon).
//
// Depth read: three silhouette tones (near brightest, far darkest) under exponential night
// haze, and every slab fades into the sky colour toward its top, so the skyline melts into
// the sky instead of ending on a hard edge. Windows are rows on the facade, mostly dim.

import { WALKING } from './walking.js';
import { buildFarWalk } from './far-walk.js';

// mulberry32: local so geometry is seed-stable without a sim (same as harbour.js).
function rng32(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// Batches transformed copies of template geometries per material into one mesh per material
// (same idea as crossing.js makeBatcher; local because THREE is injected). A colour function
// bakes per-vertex colours, so gradients and haze need no shader.
function makeBatcher(THREE) {
  const buckets = new Map();
  const o = new THREE.Object3D();
  const tpl = {
    box: new THREE.BoxGeometry(1, 1, 1).toNonIndexed(),
    plane: new THREE.PlaneGeometry(1, 1).toNonIndexed(),
  };
  function add(kind, mat, x, y, z, sx, sy, sz, ry = 0, colFn = null) {
    o.position.set(x, y, z); o.rotation.set(0, ry, 0); o.scale.set(sx, sy, sz); o.updateMatrix();
    const g = tpl[kind].clone().applyMatrix4(o.matrix);
    if (colFn) {
      const p = g.attributes.position, c = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) {
        const rgb = colFn(p.getX(i), p.getY(i), p.getZ(i));
        c[i * 3] = rgb.r; c[i * 3 + 1] = rgb.g; c[i * 3 + 2] = rgb.b;
      }
      g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    }
    if (!buckets.has(mat)) buckets.set(mat, []);
    buckets.get(mat).push(g);
  }
  function flush(parent, prefix) {
    for (const [mat, geos] of buckets) {
      const keys = geos[0].attributes.color ? ['position', 'normal', 'uv', 'color'] : ['position', 'normal', 'uv'];
      const out = new THREE.BufferGeometry();
      for (const k of keys) {
        const arr = new Float32Array(geos.reduce((n, g) => n + g.attributes[k].array.length, 0));
        let off = 0;
        for (const g of geos) { arr.set(g.attributes[k].array, off); off += g.attributes[k].array.length; }
        out.setAttribute(k, new THREE.BufferAttribute(arr, geos[0].attributes[k].itemSize));
      }
      out.computeBoundingSphere();
      const m = new THREE.Mesh(out, mat);
      m.name = `${prefix}.${mat.name}`;
      m.matrixAutoUpdate = false;
      parent.add(m);
      geos.forEach((g) => g.dispose());
    }
    buckets.clear();
  }
  return {
    box: (mat, x, y, z, sx, sy, sz, ry, colFn) => add('box', mat, x, y, z, sx, sy, sz, ry, colFn),
    plane: (mat, x, y, z, sx, sy, ry, colFn) => add('plane', mat, x, y, z, sx, sy, 1, ry, colFn),
    flush,
  };
}

const SUNK = 6; // tower bases sit this far below y=0, so no sky sliver shows under a silhouette

export function buildDistrict(THREE, { seed = 1723 } = {}) {
  if (WALKING) return { group: buildFarWalk(THREE, { seed }), walkable: { positions: new Float32Array(0), indices: new Uint32Array(0) } }; // on foot: all the way round
  const group = new THREE.Group(); group.name = 'district.far';
  const B = makeBatcher(THREE);
  const rng = rng32(seed);        // layout only
  const wrng = rng32(seed + 101); // windows / antennas, so tuning them never reshuffles the skyline

  // The night sky the skyline melts into, as vertex colours (linear working space).
  // SKY matches PAL.bg exactly, so a slab that fades to it vanishes against the background.
  const col = (hex) => new THREE.Color(hex);
  const SKY = col(0x0e161b);       // PAL.bg: the flat sky above the glow
  const GLOW = col(0x3d5866);      // city glow hugging the horizon, brighter than the sky
  const GLOW_WARM = col(0x8c6450); // sodium spill at street level, under the teal haze
  const mix = (a, b, u) => a.clone().lerp(b, u);
  const clamp01 = (v) => Math.min(1, Math.max(0, v));
  const smooth = (a, b, v) => { const u = clamp01((v - a) / (b - a)); return u * u * (3 - 2 * u); };
  const skyAt = (y) => mix(GLOW, SKY, smooth(2, 60, y)); // glow at the ground, flat sky by ~60 m
  // Exponential night haze (FogExp2's curve): at 105-345 m a tower is ~10-65% mixed into the
  // air colour, so the farthest layer is barely a step above the sky. Baked per vertex, not
  // scene fog, because the scene fog is linear and shared with the street.
  const HAZE_D = 0.0045;
  const hazeAt = (d) => 1 - Math.exp(-((HAZE_D * d) ** 2));

  // Three silhouette tones, near to far: each layer darker, so overlap reads as depth.
  const LAYER = [0x1c2833, 0x151f29, 0x101821];
  const slabMat = new THREE.MeshBasicMaterial({ name: 'sky.slab', vertexColors: true, fog: false });
  const winMat = new THREE.MeshBasicMaterial({ name: 'sky.window', vertexColors: true, fog: false });
  const ridgeMat = new THREE.MeshBasicMaterial({ name: 'sky.ridge', vertexColors: true, fog: false });
  let wins = 0;

  // One tower: gradient slab + glazed window rows on the face toward the street.
  // faceRy is the plane yaw that points the windows at the street (PI/2 = +x, -PI/2 = -x, PI = -z).
  function tower(x, z, w, d, h, layer, faceRy) {
    const fog = hazeAt(Math.hypot(x, z)); // camera-agnostic depth: distance from the street centre
    // Slab value: its layer tone, lifted by the horizon glow at the base and hazed into the
    // sky with distance; the top fades fully into the sky so no hard edge is left.
    const slabAt = (y) => {
      const v = mix(mix(col(LAYER[layer]), skyAt(y), 0.3), skyAt(y), fog * 0.7);
      return mix(v, SKY, smooth(h * 0.55, h * 1.15, y));
    };
    B.box(slabMat, x, (h - SUNK) / 2, z, d, h + SUNK, w, 0, (vx, vy) => slabAt(vy + SUNK));
    if (h > 30 && wrng() < 0.5) { // antenna spike, faded with its tower
      B.box(slabMat, x, h + 4, z, 0.7, 8, 0.7, 0, (vx, vy) => mix(slabAt(h), SKY, smooth(h, h + 8, vy)));
    }
    // Facade: outward normal (fx, fz), face plane just proud of the slab. Each floor is a
    // glazed band on the facade, with panes that are a multiple of that band's value: rows of
    // glass, never isolated dots, and a pane can never outshine the row it sits in.
    const fx = Math.round(Math.sin(faceRy)), fz = Math.round(Math.cos(faceRy));
    const ax = x + fx * (d / 2 + 0.07), az = z + fz * (w / 2 + 0.07);
    const faceW = fx ? w : d;
    const glass = col(0x2e4252);
    for (let wy = 6.8; wy < h - 2.5 && wins < 1400; wy += 3.3) {
      if (wrng() < 0.3) continue; // a dark floor here and there
      const sl = slabAt(wy);
      const band = mix(mix(glass, skyAt(wy), fog * 0.7).multiplyScalar(0.35 + wrng() * 0.2), sl, 0.4);
      B.plane(winMat, ax, wy, az, faceW - 2.4, 1, faceRy, () => band);
      const cols = Math.max(1, Math.floor((faceW - 3) / 2.1));
      for (let c = 0; c < cols && wins < 1400; c++) {
        const r = wrng();
        if (r < 0.5) continue; // most panes unlit
        const warm = wrng() < 0.55;
        // Dim or bright is a multiplier on the band, so lit panes stay inside their row.
        const k = r < 0.85 ? 1.25 + wrng() * 0.5 : 2 + wrng() * 1.1;
        const lit = mix(band.clone().multiplyScalar(k), col(warm ? 0xffd8a0 : 0xbdd6e8), 0.35);
        B.plane(winMat, ax - fz * (c - (cols - 1) / 2) * 2.1, wy, az + fx * (c - (cols - 1) / 2) * 2.1, 0.8, 0.6, faceRy, () => lit);
        wins++;
      }
    }
  }

  // Towers along x beyond one street end: bands [near, far, count, hMin, hMax, layer, z0, z1].
  // The z window per band is the span whose sightline from the street still clears the side
  // rows (a tower at x=-200, z 24..60 passes x=-70 inside the road corridor z 22..42), so the
  // skyline lands in the open wedge above the road instead of hiding behind a roofline.
  function alongX(dir, bands) {
    const faceRy = dir < 0 ? Math.PI / 2 : -Math.PI / 2; // west towers face +x, east face -x
    for (const [a0, a1, count, h0, h1, layer, z0, z1] of bands) {
      for (let i = 0; i < count; i++) {
        const ax = a0 + (a1 - a0) * rng(), z = z0 + (z1 - z0) * rng();
        // Tops fall off with depth inside a band, so overlapping slabs show stair-stepped
        // silhouettes instead of one flat wall at the band's max height.
        const u = (ax - a0) / (a1 - a0);
        tower(dir * ax, z, 9 + rng() * 16, 8 + rng() * 12, h0 + (h1 - h0) * (0.35 + 0.65 * u) * (0.6 + 0.4 * rng()), layer, faceRy);
      }
    }
  }
  // West: tuned so tops from the wide camera (24, 2.6, 23.5) land ~3-13 deg above the
  // horizon -- visible over the road end, layered by depth (near ~150 m, far ~330 m).
  alongX(-1, [
    [105, 150, 6, 12, 22, 0, 26, 46],
    [150, 220, 8, 17, 32, 1, 24, 56],
    [220, 300, 7, 24, 44, 2, 22, 68],
    [300, 345, 3, 34, 58, 2, 20, 80],
  ]);
  // East: same layering for the +x street end (driver POV / stopline / tram side).
  alongX(1, [
    [125, 190, 5, 13, 24, 0, 20, 70],
    [190, 265, 6, 18, 32, 1, 15, 85],
    [265, 340, 5, 26, 44, 2, 15, 95],
  ]);

  // South cluster beyond the day row (hero-follow looks +z): windows face -z (ry = PI).
  for (const [z0, z1, count, h0, h1, layer] of [
    [175, 230, 3, 12, 20, 0],
    [230, 280, 3, 17, 28, 1],
    [280, 340, 3, 24, 40, 2],
  ]) {
    for (let i = 0; i < count; i++) {
      const z = z0 + (z1 - z0) * rng(), x = -70 + 200 * rng();
      tower(x, z, 12 + rng() * 22, 10 + rng() * 13, h0 + rng() * (h1 - h0), layer, Math.PI);
    }
  }

  // Glow backdrop behind each cluster: a warm band on the horizon turning teal above it, so
  // near silhouettes have something lighter to sit against and read as a skyline, not a void.
  // It fades out by alpha, not to SKY, so its top edge can never show against the background.
  // Needs rows of vertices: a single quad would only interpolate its two end colours.
  const glowMat = new THREE.MeshBasicMaterial({ name: 'sky.glow', vertexColors: true, fog: false, transparent: true, depthWrite: false });
  for (const [x, z, ry] of [[-520, 0, Math.PI / 2], [560, 0, -Math.PI / 2], [0, 480, Math.PI]]) {
    const geo = new THREE.PlaneGeometry(1600, 120, 1, 30).translate(0, 50, 0); // y = -10..110
    const p = geo.attributes.position, c = new Float32Array(p.count * 4);
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i), rgb = mix(GLOW_WARM, GLOW, smooth(14, 62, y));
      c.set([rgb.r, rgb.g, rgb.b, 1 - smooth(14, 108, y)], i * 4);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(c, 4));
    const m = new THREE.Mesh(geo, glowMat);
    m.name = 'district.far.glow'; m.position.set(x, 0, z); m.rotation.y = ry;
    m.matrixAutoUpdate = false; m.updateMatrix();
    group.add(m);
  }

  // Flat haze ridges behind the towers: jagged silhouette polygons, base below ground,
  // faded into the sky toward their peaks.
  function ridge(x, z, ry, peak, baseHex) {
    const shape = new THREE.Shape(), W = 1400;
    const pts = [];
    for (let i = 0; i <= 40; i++) {
      const u = i / 40, px = -W / 2 + u * W;
      const py = peak * (0.45 + 0.4 * Math.sin(u * 7 + rng() * 2.5)) + rng() * peak * 0.3;
      i ? shape.lineTo(px, py) : shape.moveTo(px, py);
      pts.push(py);
    }
    shape.lineTo(W / 2, -12); shape.lineTo(-W / 2, -12); shape.closePath();
    const geo = new THREE.ShapeGeometry(shape);
    const p = geo.attributes.position, c = new Float32Array(p.count * 3), base = col(baseHex);
    for (let i = 0; i < p.count; i++) {
      const rgb = mix(base, skyAt(p.getY(i)), smooth(0, peak * 1.2, p.getY(i)));
      c[i * 3] = rgb.r; c[i * 3 + 1] = rgb.g; c[i * 3 + 2] = rgb.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
    const m = new THREE.Mesh(geo, ridgeMat);
    m.name = 'district.far.ridge'; m.position.set(x, 0, z); m.rotation.y = ry;
    m.matrixAutoUpdate = false; m.updateMatrix();
    group.add(m);
  }
  ridge(-430, 0, Math.PI / 2, 12, 0x0d151c);   // west, faces +x
  ridge(455, 0, -Math.PI / 2, 11, 0x0c141b);   // east, faces -x
  ridge(0, 390, Math.PI, 11, 0x0b1319);        // south, faces -z

  B.flush(group, 'district.far');

  return {
    group,
    walkable: { positions: new Float32Array(0), indices: new Uint32Array(0) },
  };
}
