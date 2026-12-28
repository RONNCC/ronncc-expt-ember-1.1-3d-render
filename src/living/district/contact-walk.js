// On foot only: the soft dark that everything standing on the ground leaves round its foot, for the whole town in one draw.
//   contactShade(THREE, { root, walkable, skip }) -> Mesh | null
// Seen from above, every triangle of what never moves and reaches down to the ground is drawn into one fine grid (TEXEL metres);
// blurred twice, narrow and wide, that is the shade. It lies on the walkable ground as thin tiles, only where there is any, so it
// needs no list of things: a crate, a pillar, a wall and a table leg all get theirs. blobShade: the same for things that can move.
const TEXEL = 0.08, TILE = 12, HIGH = 0.85; // m a texel, texels a tile, m above ground beyond which a thing leaves no shade
const DEEP = 0.84; // how much of the ground's light goes at the darkest

// Two bytes a texel and instances even for the one big sheet: so it is drawn with the program people's shadows have already.
const picture = (THREE, D, w, h) => { const G = new Uint8Array(D.length * 2); for (let i = 0; i < D.length; i++) G[i * 2 + 1] = D[i]; const t = new THREE.DataTexture(G, w, h, THREE.RGFormat); t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
const shadeMaterial = (THREE, name, o) => new THREE.MeshBasicMaterial({ name, color: 0x04060a, transparent: true, opacity: DEEP, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8, ...o });

function blur(A, w, h, r, tmp) { // box blur along both axes, twice: near enough to a bell
  const n = 2 * r + 1;
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y < h; y++) { let s = 0; const o = y * w; for (let x = 0; x < Math.min(r, w); x++) s += A[o + x]; for (let x = 0; x < w; x++) { if (x + r < w) s += A[o + x + r]; if (x - r - 1 >= 0) s -= A[o + x - r - 1]; tmp[o + x] = s / n; } }
    const col = new Float32Array(w); for (let y = 0; y < Math.min(r, h); y++) for (let x = 0; x < w; x++) col[x] += tmp[y * w + x];
    for (let y = 0; y < h; y++) { const a = (y + r) * w, b = (y - r - 1) * w, o = y * w; if (y + r < h) for (let x = 0; x < w; x++) col[x] += tmp[a + x]; if (y - r - 1 >= 0) for (let x = 0; x < w; x++) col[x] -= tmp[b + x]; for (let x = 0; x < w; x++) A[o + x] = Math.max(0, col[x] / n); }
  }
}

// Triangles seen from above into the grid: put(index) for every texel whose middle is inside, or that a thin one passes over.
function spread(ax, az, bx, bz, cx, cz, w, h, put) {
  const area = (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
  if (Math.abs(area) > 1e-6) {
    const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx))), x1 = Math.min(w - 1, Math.floor(Math.max(ax, bx, cx))), z0 = Math.max(0, Math.floor(Math.min(az, bz, cz))), z1 = Math.min(h - 1, Math.floor(Math.max(az, bz, cz))), k = 1 / area;
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { const px = x + 0.5, pz = z + 0.5, u = ((bx - ax) * (pz - az) - (bz - az) * (px - ax)) * k, v = ((cx - bx) * (pz - bz) - (cz - bz) * (px - bx)) * k; if (u >= 0 && v >= 0 && u + v <= 1) put(z * w + x); }
  }
  const e = [[ax, az, bx, bz], [bx, bz, cx, cz], [cx, cz, ax, az]]; let best = e[0], long = -1; for (const s of e) { const l = (s[2] - s[0]) ** 2 + (s[3] - s[1]) ** 2; if (l > long) { long = l; best = s; } }
  const n = Math.max(1, Math.ceil(Math.sqrt(long) * 1.2)); // walls stand on edge and are a line from above
  if (Math.abs(area) < 2.5 * Math.sqrt(long)) for (let i = 0; i <= n; i++) { const x = Math.floor(best[0] + (best[2] - best[0]) * i / n), z = Math.floor(best[1] + (best[3] - best[1]) * i / n); if (x >= 0 && z >= 0 && x < w && z < h) put(z * w + x); }
}

export function contactShade(THREE, { root, walkable, skip = () => false, bounds = [-84, -46, 132, 92] }) {
  const P = walkable.positions, I = walkable.indices; if (!I.length) return null;
  let [X0, Z0, X1, Z1] = [Infinity, Infinity, -Infinity, -Infinity]; for (let i = 0; i < P.length; i += 3) { X0 = Math.min(X0, P[i]); X1 = Math.max(X1, P[i]); Z0 = Math.min(Z0, P[i + 2]); Z1 = Math.max(Z1, P[i + 2]); }
  X0 = Math.max(X0, bounds[0]); Z0 = Math.max(Z0, bounds[1]); X1 = Math.min(X1, bounds[2]); Z1 = Math.min(Z1, bounds[3]);
  const w = Math.ceil((X1 - X0) / TEXEL / TILE) * TILE, h = Math.ceil((Z1 - Z0) / TEXEL / TILE) * TILE, gx = (x) => (x - X0) / TEXEL, gz = (z) => (z - Z0) / TEXEL;
  const ground = new Float32Array(w * h).fill(-9); // height of what one walks on, -9: nobody can stand here
  for (let i = 0; i < I.length; i += 3) { const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3; const y = (P[a + 1] + P[b + 1] + P[c + 1]) / 3; if (Math.max(P[a + 1], P[b + 1], P[c + 1]) - Math.min(P[a + 1], P[b + 1], P[c + 1]) > 0.03) continue; const put = (q) => { if (y > ground[q]) ground[q] = y; }; const ar = Math.abs((P[b] - P[a]) * (P[c + 2] - P[a + 2]) - (P[b + 2] - P[a + 2]) * (P[c] - P[a])); if (ar > 0.02) spread(gx(P[a]), gz(P[a + 2]), gx(P[b]), gz(P[b + 2]), gx(P[c]), gz(P[c + 2]), w, h, put); }
  const seen = new Float32Array(w * h), box = new THREE.Box3(), one = new THREE.Matrix4(); let V = new Float32Array(3000), used = 0;
  root.updateMatrixWorld(true);
  const things = (o) => {
    if (!o.visible || skip(o)) return;
    const m = Array.isArray(o.material) ? o.material[0] : o.material, g = o.geometry;
    if (o.isMesh && !o.isSkinnedMesh && g.attributes.position && m && !m.transparent && m.depthWrite !== false && !m.isShaderMaterial) {
      if (!g.boundingBox) g.computeBoundingBox();
      for (let j = 0; j < (o.isInstancedMesh ? Math.min(o.count, 400) : 1); j++) {
      const M = o.isInstancedMesh ? (o.getMatrixAt(j, one), one.premultiply(o.matrixWorld)) : o.matrixWorld; box.copy(g.boundingBox).applyMatrix4(M);
      if (box.min.y < 1 && box.max.y > 0.2 && box.max.x > X0 && box.min.x < X1 && box.max.z > Z0 && box.min.z < Z1) {
        const A = g.attributes.position, n = A.count, e = M.elements, ix = g.index?.array, k = ix ? ix.length : n; if (V.length < n * 3) V = new Float32Array(n * 3);
        const raw = A.isInterleavedBufferAttribute ? null : A.array;
        for (let i = 0; i < n; i++) { const x = raw ? raw[i * 3] : A.getX(i), y = raw ? raw[i * 3 + 1] : A.getY(i), z = raw ? raw[i * 3 + 2] : A.getZ(i); V[i * 3] = gx(e[0] * x + e[4] * y + e[8] * z + e[12]); V[i * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; V[i * 3 + 2] = gz(e[2] * x + e[6] * y + e[10] * z + e[14]); }
        for (let i = 0; i < k; i += 3) {
          const a = (ix ? ix[i] : i) * 3, b = (ix ? ix[i + 1] : i + 1) * 3, c = (ix ? ix[i + 2] : i + 2) * 3, ya = V[a + 1], yb = V[b + 1], yc = V[c + 1], lo = ya < yb ? (ya < yc ? ya : yc) : yb < yc ? yb : yc, hi = ya > yb ? (ya > yc ? ya : yc) : yb > yc ? yb : yc;
          if (lo > 0.15 + HIGH || hi < 0.21 || lo < -1) continue;
          if (hi - lo > 1.6 && lo > 0.3) continue; // something long and slanting, a rope or a stay
          used++;
          const qx = V[a] | 0, qz = V[a + 2] | 0; if (qx === (V[b] | 0) && qx === (V[c] | 0) && qz === (V[b + 2] | 0) && qz === (V[c + 2] | 0)) { // most facets are smaller than a texel
            if (qx < 0 || qz < 0 || qx >= w || qz >= h) continue; const q = qz * w + qx, f = lo - (ground[q] < -1 ? 0.15 : ground[q]), t = f < 0.06 ? 1 : f < HIGH ? 0.62 * (1 - f / HIGH) : 0; if (t > seen[q]) seen[q] = t; continue;
          }
          spread(V[a], V[a + 2], V[b], V[b + 2], V[c], V[c + 2], w, h, (q) => { const f = lo - (ground[q] < -1 ? 0.15 : ground[q]), s = f < 0.06 ? 1 : f < HIGH ? 0.62 * (1 - f / HIGH) : 0; if (s > seen[q]) seen[q] = s; });
        }
      } }
    }
    for (const c of o.children) things(c);
  };
  things(root);
  const near = seen, wide = Float32Array.from(seen), tmp = new Float32Array(w * h); blur(near, w, h, 1, tmp); blur(wide, w, h, 4, tmp);
  const D = new Uint8Array(w * h); for (let q = 0; q < D.length; q++) { const v = near[q] + 3.2 * wide[q]; D[q] = v < 0.01 ? 0 : 255 * (1 - Math.exp(-2.2 * v)); }
  // tiles: one for each height in it, no larger than the ground of that height (kerbs run along the grid)
  const pos = [], uv = [], idx = [];
  for (let tz = 0; tz < h; tz += TILE) for (let tx = 0; tx < w; tx += TILE) {
    const lv = new Map();
    for (let z = tz; z < tz + TILE; z++) for (let x = tx; x < tx + TILE; x++) { const q = z * w + x, y = ground[q]; if (y < -1) continue; let l = lv.get(y); if (!l) lv.set(y, l = [x, z, x, z, 0]); if (x < l[0]) l[0] = x; if (x > l[2]) l[2] = x; if (z < l[1]) l[1] = z; if (z > l[3]) l[3] = z; if (D[q] > l[4]) l[4] = D[q]; }
    for (const [y, l] of lv) { if (l[4] < 10) continue; const b = pos.length / 3, x1 = l[2] + 1, z1 = l[3] + 1; for (const [x, z] of [[l[0], l[1]], [l[0], z1], [x1, z1], [x1, l[1]]]) { pos.push(X0 + x * TEXEL, y + 0.007, Z0 + z * TEXEL); uv.push(x / w, z / h); } idx.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  }
  if (!idx.length) return null;
  const tex = picture(THREE, D, w, h); tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.anisotropy = 4;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setIndex(idx);
  const mesh = new THREE.InstancedMesh(g, shadeMaterial(THREE, 'contact.town', { alphaMap: tex }), 1); mesh.setMatrixAt(0, one.identity()); mesh.name = 'walk.contact'; mesh.renderOrder = 3.5; mesh.matrixAutoUpdate = false;
  mesh.userData.contact = { texels: [w, h], tiles: idx.length / 6, used };
  return mesh;
}

// One soft square for each of `count` things that may be pushed about: an instance is its foot, half sizes in the scale.
export function blobShade(THREE, count) {
  const N = 32, D = new Uint8Array(N * N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const f = (v) => Math.max(0, Math.abs((v + 0.5) / N * 2 - 1) - 0.42) / 0.58, d = Math.min(1, Math.hypot(f(x), f(y))); D[y * N + x] = 255 * (1 - d) ** 1.8; }
  const tex = picture(THREE, D, N, N); tex.minFilter = THREE.LinearFilter;
  const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), shadeMaterial(THREE, 'contact.loose', { alphaMap: tex }), count); m.name = 'walk.contact.loose'; m.renderOrder = 3.5; m.frustumCulled = false; m.count = 0; return m;
}
