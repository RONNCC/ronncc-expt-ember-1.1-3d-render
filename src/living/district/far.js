// Far district: distant skyline silhouettes beyond the street ends, so the road vanishing
// points close against a city instead of empty sky. Always-on, camera-agnostic static world.
// Same interface as crossing.js buildDistrict (MERGE.md): shared world coordinates, no
// colliders (everything here is far outside the playable bounds x -40..80, z -34..96), no
// lights, no walkable surface. Only geometry: low-poly tower boxes + sparse lit windows,
// batched into one mesh per material.
//
// Placement (x east, y up, +z south):
//   west cluster  x -105..-345, z 20..80  (main road end, seen from the wide / low-reverse cams looking -x)
//   east cluster  x 125..340, z 15..95    (tram street end, seen from the driver POV / stopline looking +x)
//   south cluster z 175..340, x -70..130  (beyond the day row, seen from hero-follow looking +z)
//   ridges        x -430, x +455, z +390  (flat haze silhouettes behind the towers)
// Heights are layered by distance so tower tops land in the sky band above the rooflines
// (near rows are 8-30 m at <= 95 m; a top at 40 m, 200 m out, sits ~11 deg above the horizon).

// mulberry32: local so geometry is seed-stable without a sim (same as harbour.js).
function rng32(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// Batches transformed copies of template geometries per material into one mesh per material
// (same idea as crossing.js makeBatcher; local because THREE is injected).
function makeBatcher(THREE) {
  const buckets = new Map();
  const o = new THREE.Object3D();
  const tpl = {
    box: new THREE.BoxGeometry(1, 1, 1).toNonIndexed(),
    plane: new THREE.PlaneGeometry(1, 1).toNonIndexed(),
  };
  function add(kind, mat, x, y, z, sx, sy, sz, ry = 0) {
    o.position.set(x, y, z); o.rotation.set(0, ry, 0); o.scale.set(sx, sy, sz); o.updateMatrix();
    const g = tpl[kind].clone().applyMatrix4(o.matrix);
    if (!buckets.has(mat)) buckets.set(mat, []);
    buckets.get(mat).push(g);
  }
  function flush(parent, prefix) {
    for (const [mat, geos] of buckets) {
      const out = new THREE.BufferGeometry();
      for (const k of ['position', 'normal', 'uv']) {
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
    box: (mat, x, y, z, sx, sy, sz, ry) => add('box', mat, x, y, z, sx, sy, sz, ry),
    plane: (mat, x, y, z, sx, sy, ry) => add('plane', mat, x, y, z, sx, sy, 1, ry),
    flush,
  };
}

const SUNK = 6; // tower bases sit this far below y=0, so no sky sliver shows under a silhouette

export function buildDistrict(THREE, { seed = 1723 } = {}) {
  const group = new THREE.Group(); group.name = 'district.far';
  const B = makeBatcher(THREE);
  const rng = rng32(seed);        // layout only
  const wrng = rng32(seed + 101); // windows / antennas, so tuning them never reshuffles the skyline

  // Muted hazy blue-greys, lighter nearest so the skyline separates from the sky by depth;
  // MeshBasicMaterial like harbour's ridges: exact values, independent of the night rig.
  const basic = (name, color) => new THREE.MeshBasicMaterial({ name, color });
  const HAZE = [basic('haze.near', 0x303d51), basic('haze.mid', 0x293445), basic('haze.far', 0x212b3a)];
  const ridgeMat = basic('haze.ridge', 0x1a2330);
  const winWarm = new THREE.MeshStandardMaterial({ name: 'win.warm', color: 0x000000, emissive: 0xffd9a0, emissiveIntensity: 0.6, roughness: 1 });
  const winCool = new THREE.MeshStandardMaterial({ name: 'win.cool', color: 0x000000, emissive: 0xbfe0ff, emissiveIntensity: 0.45, roughness: 1 });
  let dots = 0;

  // One tower: box silhouette + sparse window planes on the face toward the street.
  // faceRy is the plane yaw that points the window at the street (PI/2 = +x, -PI/2 = -x, PI = -z).
  function tower(x, z, w, d, h, mat, faceRy) {
    B.box(mat, x, (h - SUNK) / 2, z, d, h + SUNK, w);
    if (h > 52 && wrng() < 0.5) B.box(mat, x, h + 4, z, 0.7, 8, 0.7); // antenna spike
    const fx = Math.round(Math.sin(faceRy)), fz = Math.round(Math.cos(faceRy)); // outward normal
    const n = 2 + ((wrng() * 3) | 0) + (h > 40 ? 1 : 0); // taller towers carry more lit floors
    for (let i = 0; i < n && dots < 200; i++) {
      const wy = 5 + wrng() * Math.max(4, h - 10);
      const u = (wrng() - 0.5) * (fx ? w - 4 : d - 4); // slide along the face
      const wm = wrng() < 0.65 ? winWarm : winCool;
      const run = 1 + ((wrng() * 3) | 0); // a few stacked floors read as one lit column
      for (let k = 0; k < run && dots < 200; k++, dots++) {
        B.plane(wm, x + fx * (d / 2 + 0.06) - fz * u, wy + k * 2.4, z + fz * (w / 2 + 0.06) + fx * u, 0.6 + wrng() * 0.6, 0.35 + wrng() * 0.35, faceRy);
      }
    }
    if (h > 64 && wrng() < 0.5 && dots < 200) { // a lit stairwell strip on some tall ones
      B.plane(winWarm, x + fx * (d / 2 + 0.06), h * 0.55, z + fz * (w / 2 + 0.06) + (wrng() - 0.5) * (w - 4), 0.7, h * 0.18, faceRy);
      dots++;
    }
  }

  // Towers along x beyond one street end: bands [near, far, count, hMin, hMax, mat, z0, z1].
  // The z window per band is the span whose sightline from the street still clears the side
  // rows (a tower at x=-200, z 24..60 passes x=-70 inside the road corridor z 22..42), so the
  // skyline lands in the open wedge above the road instead of hiding behind a roofline.
  function alongX(dir, bands) {
    const faceRy = dir < 0 ? Math.PI / 2 : -Math.PI / 2; // west towers face +x, east face -x
    for (const [a0, a1, count, h0, h1, mat, z0, z1] of bands) {
      const mi = HAZE.indexOf(mat);
      for (let i = 0; i < count; i++) {
        const ax = a0 + (a1 - a0) * rng(), z = z0 + (z1 - z0) * rng();
        // Neighbouring tones inside a band: overlapping silhouettes keep a value edge instead of one flat mass.
        const m = HAZE[Math.max(0, Math.min(2, mi + (rng() < 0.5 ? 0 : rng() < 0.5 ? -1 : 1)))];
        tower(dir * ax, z, 12 + rng() * 23, 10 + rng() * 14, h0 + rng() * (h1 - h0), m, faceRy);
      }
    }
  }
  // West: tuned so tops from the wide camera (24, 2.6, 23.5) land ~3-13 deg above the
  // horizon -- visible over the road end, layered by depth (near ~150 m, far ~330 m).
  alongX(-1, [
    [105, 150, 6, 14, 28, HAZE[0], 26, 46],
    [150, 220, 8, 18, 46, HAZE[1], 24, 56],
    [220, 300, 7, 32, 70, HAZE[2], 22, 68],
    [300, 345, 3, 55, 95, HAZE[2], 20, 80],
  ]);
  // East: same layering for the +x street end (driver POV / stopline / tram side).
  alongX(1, [
    [125, 190, 5, 16, 32, HAZE[0], 20, 70],
    [190, 265, 6, 28, 55, HAZE[1], 15, 85],
    [265, 340, 5, 42, 80, HAZE[2], 15, 95],
  ]);

  // South cluster beyond the day row (hero-follow looks +z): windows face -z (ry = PI).
  for (const [z0, z1, count, h0, h1, mat] of [
    [175, 230, 3, 22, 45, HAZE[0]],
    [230, 280, 3, 36, 62, HAZE[1]],
    [280, 340, 3, 50, 82, HAZE[2]],
  ]) {
    for (let i = 0; i < count; i++) {
      const z = z0 + (z1 - z0) * rng(), x = -70 + 200 * rng();
      tower(x, z, 12 + rng() * 22, 10 + rng() * 13, h0 + rng() * (h1 - h0), mat, Math.PI);
    }
  }

  // Flat haze ridges behind the towers: jagged silhouette polygons, base below ground.
  function ridge(x, z, ry, peak) {
    const shape = new THREE.Shape(), W = 1400;
    for (let i = 0; i <= 40; i++) {
      const u = i / 40, px = -W / 2 + u * W;
      const py = peak * (0.45 + 0.4 * Math.sin(u * 7 + rng() * 2.5)) + rng() * peak * 0.3;
      i ? shape.lineTo(px, py) : shape.moveTo(px, py);
    }
    shape.lineTo(W / 2, -12); shape.lineTo(-W / 2, -12); shape.closePath();
    const m = new THREE.Mesh(new THREE.ShapeGeometry(shape), ridgeMat);
    m.name = 'district.far.ridge'; m.position.set(x, 0, z); m.rotation.y = ry;
    m.matrixAutoUpdate = false; m.updateMatrix();
    group.add(m);
  }
  ridge(-430, 0, Math.PI / 2, 30);   // west, faces +x
  ridge(455, 0, -Math.PI / 2, 28);   // east, faces -x
  ridge(0, 390, Math.PI, 26);        // south, faces -z

  B.flush(group, 'district.far');

  return {
    group,
    walkable: { positions: new Float32Array(0), indices: new Uint32Array(0) },
  };
}
