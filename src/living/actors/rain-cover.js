// Where the sky is open: a height map of everything fixed that keeps rain off (roofs, awnings, decks, tree crowns).
// Rain falls and splashes at (x, z) only above coverAt(x, z), and lands at groundAt(x, z). Built once from the district meshes; pure data, so the
// live view and the Blender export (extras.ember3d.rain.cover) agree.

const X0 = -60, Z0 = -40, CELL = 0.5, NX = 320, NZ = 290; // x -60..100, z -40..105: the streets and the harbour front
const LOW = 0.4;  // m: slabs, kerbs and paint are the ground, not a cover
const STEP = 0.25; // m per unit of the exported bytes (up to 63.75 m)
const GSTEP = 0.002; // the same for the ground height
const NONE = -1;  // ground height where nothing is built (water, outside the map)

// Each cell is sampled at 2x2 points and its height is the third highest: a cover has to fill more than half of the
// cell, so poles, wires and hanging signs make no roof.
export function buildCover(THREE, district) {
  const nx = NX * 2, nz = NZ * 2, s = CELL / 2, top = new Float32Array(nx * nz), low = new Float32Array(nx * nz).fill(NONE);
  const m = new THREE.Matrix4(), im = new THREE.Matrix4(), box = new THREE.Box3();
  const fixed = (o) => {
    const mat = [].concat(o.material)[0];
    return !(mat.transparent && mat.opacity < 1) && !(mat.blending === THREE.AdditiveBlending) && !/water|mist|sky|glow/i.test(`${o.name} ${mat.name}`);
  };
  district?.group?.updateMatrixWorld(true);
  district?.group?.traverseVisible((o) => {
    if (!o.isMesh || !fixed(o)) return;
    const g = o.geometry, pos = g.attributes.position, idx = g.index, n = idx ? idx.count : pos.count;
    if (!g.boundingBox) g.computeBoundingBox();
    const P = new Float32Array(pos.count * 3); // grid x, y, grid z
    for (let k = 0; k < (o.isInstancedMesh ? o.count : 1); k++) {
      m.copy(o.matrixWorld);
      if (o.isInstancedMesh) { o.getMatrixAt(k, im); m.multiply(im); }
      box.copy(g.boundingBox).applyMatrix4(m);
      if (box.max.x < X0 || box.min.x > X0 + NX * CELL || box.max.z < Z0 || box.min.z > Z0 + NZ * CELL) continue;
      if (Math.min(box.max.x - box.min.x, box.max.z - box.min.z) < CELL / 2) continue;
      const e = m.elements;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        P[i * 3] = (e[0] * x + e[4] * y + e[8] * z + e[12] - X0) / s - 0.5;
        P[i * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
        P[i * 3 + 2] = (e[2] * x + e[6] * y + e[10] * z + e[14] - Z0) / s - 0.5;
      }
      for (let i = 0; i < n; i += 3) {
        const a = (idx ? idx.getX(i) : i) * 3, b = (idx ? idx.getX(i + 1) : i + 1) * 3, c = (idx ? idx.getX(i + 2) : i + 2) * 3;
        const ax = P[a], ay = P[a + 1], az = P[a + 2], bx = P[b], by = P[b + 1], bz = P[b + 2], cx = P[c], cy = P[c + 1], cz = P[c + 2];
        const grid = ay < LOW && by < LOW && cy < LOW ? low : top;
        const area = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
        if (Math.abs(area) < 1e-6) continue; // a wall
        const i0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx))), i1 = Math.min(nx - 1, Math.floor(Math.max(ax, bx, cx)));
        const j0 = Math.max(0, Math.ceil(Math.min(az, bz, cz))), j1 = Math.min(nz - 1, Math.floor(Math.max(az, bz, cz)));
        for (let j = j0; j <= j1; j++) for (let q = i0; q <= i1; q++) {
          const v = ((q - ax) * (cz - az) - (cx - ax) * (j - az)) / area, w = ((bx - ax) * (j - az) - (q - ax) * (bz - az)) / area;
          if (v < -1e-6 || w < -1e-6 || v + w > 1 + 1e-6) continue;
          const y = ay + v * (by - ay) + w * (cy - ay);
          if (y > grid[j * nx + q]) grid[j * nx + q] = y;
        }
      }
    }
  });
  const h = new Float32Array(NX * NZ), g = new Float32Array(NX * NZ);
  const third = (a, k) => {
    const p = a[k], q = a[k + 1], r = a[k + nx], s = a[k + nx + 1]; // the least but one of four
    return Math.min(Math.max(Math.min(p, q), Math.min(r, s)), Math.max(p, q), Math.max(r, s));
  };
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const k = j * 2 * nx + i * 2, y = third(top, k);
    h[j * NX + i] = y < LOW ? 0 : y;
    const y0 = third(low, k);
    g[j * NX + i] = y0 < -0.5 ? NONE : Math.max(0, y0); // a rotated plane at 0 comes out as -1e-15
  }
  return { x0: X0, z0: Z0, cell: CELL, nx: NX, nz: NZ, h, g };
}
// Height (m) of the highest cover over (x, z); 0 = open sky (also outside the map).
export function coverAt(c, x, z) {
  const i = Math.floor((x - c.x0) / c.cell), j = Math.floor((z - c.z0) / c.cell);
  return i < 0 || j < 0 || i >= c.nx || j >= c.nz ? 0 : c.h[j * c.nx + i];
}
// Height (m) of the ground that rain reaches at (x, z); -1 = nothing to splash on (water, void) or under a cover.
export function groundAt(c, x, z) {
  const i = Math.floor((x - c.x0) / c.cell), j = Math.floor((z - c.z0) / c.cell);
  return i < 0 || j < 0 || i >= c.nx || j >= c.nz || c.h[j * c.nx + i] > 0 ? NONE : c.g[j * c.nx + i];
}
// JSON-safe form for the Blender render; sandbox/living/rain.py cover_map() reads it back.
export function coverForExport(c) {
  let s = '', g = '';
  for (const y of c.h) s += String.fromCharCode(Math.min(255, Math.round(y / STEP)));
  for (const y of c.g) g += String.fromCharCode(y < -0.5 ? 255 : Math.max(0, Math.round(y / GSTEP))); // 255 = none
  return { x0: c.x0, z0: c.z0, cell: c.cell, nx: c.nx, nz: c.nz, step: STEP, b64: btoa(s), groundStep: GSTEP, ground: btoa(g) };
}
