// The splashes of rain-splash.js worked out fast enough for every frame of the walk: the same impacts from the same hashes, drawn the
// same within 12 m. What is different is only how: rows of cells are clipped to the view instead of testing each cell; ground, light and
// phase of a cell are worked out once and kept; a slot between two splashes costs one subtraction, no hash; ground behind houses is
// left out; past 12 m every second drop stands for two. Nothing is allocated per frame.
const G = 9.81, HALF = 12, TILE = 16, MAX_CARS = 64, MAX_BROLLIES = 256;
const TURN = 32, RINGS = 8; // canopyShape() in rain-splash.js
const mix = (h) => { h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); return (h ^ (h >>> 15)) >>> 0; };
const hash = (i, j, k, c) => mix(Math.imul(i, 0x9e3779b1) ^ Math.imul(j, 0x85ebca77) ^ Math.imul(k + 1, 0xc2b2ae3d) ^ Math.imul(c, 0x27d4eb2f));

// gain: light a splash throws back; dark: light (brightest channel) at which half of that is
// left, so that splashes show by the lamps and not as white specks all over the road; drop: brightness of the flying drops.
export const LOOK = { gain: 0.1, dark: 1.6, sky: 0.3, drop: 0.4, size: 0.8 }, SAME = { gain: 0.13, dark: 0, sky: 1, drop: 1, size: 1 };

export function createFastSplashes({ RAIN, BEAM, light, lightAt, cover, groundAt, B, MAX_QUADS, MAX_RINGS, RING_FAR, look = SAME }) {
  const { cell, near, far, end, period, ringLife, ringR, crownLife, dropV, shutter, show, ringShow, spray } = RAIN, TUFT = 1.6 * crownLife;
  const X0 = light.x0, Z0 = light.z0, NX = light.nx / cell, NZ = light.nz / cell, IX = Math.round(X0 / cell), JZ = Math.round(Z0 / cell); // the lattice within the map
  const rec = new Float32Array(NX * NZ * 8);        // per cell: ground, phase of three slots, light rgb
  const made = new Uint8Array(Math.ceil(NX / TILE) * Math.ceil(NZ / TILE)), TX = Math.ceil(NX / TILE);
  const wide = new Float32Array(light.nx * light.nz * 4).fill(NaN); // per metre: ground, light rgb
  const shut = new Uint8Array(made.length);         // per tile: 0 not asked yet, 1 may be seen, 2 behind houses
  const cars = new Float64Array(MAX_CARS * 10), brollies = new Float64Array(MAX_BROLLIES * 2), rowCars = new Int32Array(MAX_CARS), rowBrollies = new Int32Array(MAX_BROLLIES);
  const S = new Float64Array(8), e = new Float64Array(3), amb = new Float64Array(3), tmp = new Float64Array(3), A = new Float64Array(5), P = new Float64Array(3);
  const { pos, u: qu, v: qv, col, ring } = B;
  // Between functions numbers go through S (x, z, ground, age, size, seed, squared distance): handed over as arguments each would be a little object.
  let nCars = 0, nBrollies = 0, nrc = 0, nrb = 0, hx = 1e9, hy = 0, hz = 0, hidden = null;
  let p0 = 0, p1 = 0, p2 = 0, r0 = 1, r1 = 0, r2 = 0, u0 = 0, u1 = 1, u2 = 0, f0 = 0, f1 = 0, f2 = 1, tx = 1, ty = 1, px = 0.001, seen = 1;

  function fill(tile) {
    made[tile] = 1;
    const a = (tile % TX) * TILE, b = Math.floor(tile / TX) * TILE;
    for (let q = b; q < Math.min(NZ, b + TILE); q++) for (let w = a; w < Math.min(NX, a + TILE); w++) {
      const o = (q * NX + w) * 8, x = X0 + (w + 0.5) * cell, z = Z0 + (q + 0.5) * cell;
      rec[o] = groundAt(cover, x, z); if (rec[o] < 0) continue;
      for (let k = 0; k < 3; k++) rec[o + 1 + k] = hash(w + IX, q + JZ, k, 0x7fff) / 4294967296;
      lightAt(light, x, z, tmp); rec[o + 4] = tmp[0]; rec[o + 5] = tmp[1]; rec[o + 6] = tmp[2];
    }
  }
  // is the 4 m tile behind houses? Asked again once the eye has moved 0.2 m; the box asked about is larger by more than that.
  function behind(tile) {
    if (!hidden) return false;
    if (shut[tile] === 0) { const x = X0 + (tile % TX) * TILE * cell, z = Z0 + Math.floor(tile / TX) * TILE * cell, s = TILE * cell; shut[tile] = hidden(x - 0.4, -0.2, z - 0.4, x + s + 0.4, 0.7, z + s + 0.4) ? 2 : 1; }
    return shut[tile] === 2;
  }
  // the part of a row (dx from the eye) within r1 metres and the view; m: how far outside still counts
  function clip(dy, dz, m, r) {
    const w = r * r - dy * dy - dz * dz; if (w <= 0) return false;
    let hi = Math.sqrt(w), lo = -hi;
    const F = dy * f1 + dz * f2, R = dy * r1 + dz * r2, U = dy * u1 + dz * u2, mx = F * tx + m * (1 + tx), my = F * ty + m * (1 + ty);
    for (let k = 0; k < 5; k++) {
      const a = A[k], K = k === 0 ? F + m : k === 1 ? mx - R : k === 2 ? mx + R : k === 3 ? my - U : my + U;
      if (a > 1e-9) { const q = -K / a; if (q > lo) lo = q; } else if (a < -1e-9) { const q = -K / a; if (q < hi) hi = q; } else if (K < 0) return false;
    }
    P[0] = lo; P[1] = hi; return lo <= hi;
  }
  function rowThings(z, s) { // the cars and umbrellas that matter to this row
    nrc = nrb = 0;
    for (let c = 0; c < nCars; c++) if (z + s > cars[c * 10 + 8] && z - s < cars[c * 10 + 9]) rowCars[nrc++] = c * 10;
    for (let b = 0; b < nBrollies; b++) if (Math.abs(brollies[b * 2 + 1] - z) < 0.54 + s) rowBrollies[nrb++] = b * 2;
  }
  function open() {
    const x = S[0], z = S[1];
    for (let k = 0; k < nrb; k++) { const b = rowBrollies[k], X = x - brollies[b], Z = z - brollies[b + 1]; if (X * X + Z * Z < 0.28) return false; }
    for (let k = 0; k < nrc; k++) { const c = rowCars[k], X = x - cars[c], Z = z - cars[c + 1], dx = cars[c + 2], dz = cars[c + 3]; if (Math.abs(X * dx + Z * dz) < cars[c + 4] && Math.abs(X * dz - Z * dx) < cars[c + 5]) return false; }
    return true;
  }
  function shine(from, o) { // what a sheet of spray throws back there: fixed light (three numbers from o on), headlamps, sky
    const x = S[0], z = S[1]; let r = from[o], g = from[o + 1], b = from[o + 2];
    for (let k = 0; k < nrc; k++) { // as beamAt()
      const c = rowCars[k]; if (x < cars[c + 6] || x > cars[c + 7]) continue;
      const X = x - cars[c], Z = z - cars[c + 1], a = X * cars[c + 2] + Z * cars[c + 3] - cars[c + 4]; if (a < 0 || a > 25) continue;
      const w = 1 + 0.45 * a, q = 1 - Math.abs(X * cars[c + 3] - Z * cars[c + 2]) / w; if (q <= 0) continue;
      const s = (a < 1.2 ? a / 1.2 : 1) / (1 + a * a / 12.25) * q * Math.sqrt(q) * (1 - a / 25);
      r += BEAM.e[0] * s; g += BEAM.e[1] * s; b += BEAM.e[2] * s;
    }
    r += amb[0] * look.sky; g += amb[1] * look.sky; b += amb[2] * look.sky; const top = r > g ? (r > b ? r : b) : g > b ? g : b, k = look.dark ? look.gain * top / (top + look.dark) : look.gain;
    e[0] = r * k; e[1] = g * k; e[2] = b * k;
  }
  function quad(x, y, z, ux, uy, uz, vx, vy, vz, k, shape) {
    if (B.n >= MAX_QUADS) return;
    const n = B.n++, i = n * 3, j = n * 4; k *= seen;
    pos[i] = x; pos[i + 1] = y; pos[i + 2] = z; qu[i] = ux; qu[i + 1] = uy; qu[i + 2] = uz; qv[i] = vx; qv[i + 1] = vy; qv[i + 2] = vz;
    col[j] = e[0] * k; col[j + 1] = e[1] * k; col[j + 2] = e[2] * k; col[j + 3] = shape;
  }
  function blob(x, y, z, w, h, d, k, shape) {
    const least = 0.6 * d * px, W = w > least ? w : least, H = h > least ? h : least;
    quad(x, y, z, r0 * W, r1 * W, r2 * W, u0 * H, u1 * H, u2 * H, k * w * h / (W * H), shape);
  }

  function impacts(t, rain, down, side) {
    const tp = t / period, R = Math.sqrt(Math.max(0, far * far - (p1 - 0.15) ** 2)), dy = 0.1 - p1, m = cell * 0.8 + 0.15, near2 = near * near, half2 = HALF * HALF, ring2 = RING_FAR * RING_FAR;
    const j0 = Math.max(JZ, Math.floor((p2 - R) / cell)), j1 = Math.min(JZ + NZ - 1, Math.ceil((p2 + R) / cell));
    for (let j = j0; j <= j1; j++) {
      const zc = (j + 0.5) * cell, dz = zc - p2; if (!clip(dy, dz, m, far)) continue;
      const i0 = Math.max(IX, Math.ceil((P[0] + p0) / cell - 0.5)), i1 = Math.min(IX + NX - 1, Math.floor((P[1] + p0) / cell - 0.5)); if (i0 > i1) continue;
      rowThings(zc, cell / 2);
      const base = (j - JZ) * NX - IX, tiles = Math.floor((j - JZ) / TILE) * TX, yz = dy * dy + dz * dz;
      let tile = -1, skip = false;
      for (let i = i0; i <= i1; i++) {
        const T = tiles + ((i - IX) >> 4);
        if (T !== tile) { tile = T; skip = behind(T); if (!skip && made[T] === 0) fill(T); }
        if (skip) { i = ((i - IX) | 15) + IX; continue; }
        const o = (base + i) * 8, g = rec[o]; if (g < 0) continue;
        const dx = (i + 0.5) * cell - p0, D = dx * dx + yz, many = D > half2, life = D > near2 ? TUFT : 0.25;
        for (let k = 0; k < 3; k++) {
          const ph = tp + rec[o + 1 + k], c = Math.floor(ph), age = (ph - c) * period, ring1 = k === 0 && age < ringLife && D < ring2;
          if ((age >= life && !ring1) || (many && ((i + j + k) & 1))) continue;
          const h = hash(i, j, k, c), rank = (h >>> 22) / 1024 / rain, rings = ring1 && rank < ringShow, spat = age < life && rank <= show; if (rank >= 1 || !(rings || spat)) continue; // few of them catch enough light to be seen
          const q = mix((h + 0x6d2b79f5) | 0), w = (q & 1023) / 1024, s = (k === 0 ? 0.6 + 0.6 * w * w : 0.3 + 0.35 * w) * look.size;
          const x = (i + (h & 2047) / 2048) * cell, z = (j + ((h >>> 11) & 2047) / 2048) * cell; // as impact()
          const grown = rings ? s * ringR * (0.5 + (q >>> 10) / 4194304) * Math.sqrt(age / ringLife) : 0, drawn = rings && B.rings < MAX_RINGS && grown * (p1 - g) > 0.7 * D * px;
          if (!spat && !drawn) continue;
          S[0] = x; S[1] = z; if (!open()) continue;
          shine(rec, o + 4);
          if (drawn) {
            const n = B.rings++ * 8, a = 1 - age / ringLife;
            ring[n] = x; ring[n + 1] = g + 0.008; ring[n + 2] = z; ring[n + 3] = grown; ring[n + 4] = RAIN.ring * a * Math.sqrt(a) * (s < 1 ? s : 1); ring[n + 5] = e[0]; ring[n + 6] = e[1]; ring[n + 7] = e[2];
          }
          if (spat) { S[2] = g; S[3] = age; S[4] = s; S[5] = (q >>> 10) / 4194304; S[6] = D; S[7] = down; splash(k === 0 ? 5 : 3, many); }
        }
      }
    }
  }
  function splash(drops, many) {
    const x = S[0], z = S[1], g = S[2], age = S[3], s = S[4], seed = S[5], d = Math.sqrt(S[6]), down = S[7], side = Math.sqrt(1 - down * down), h = 0.03 * s, w = 0.022 * s;
    if (d > near) { const f = 1 - age / TUFT; blob(x, g + h * 0.7, z, w * (3.2 - 1.6 * f), 1.4 * h * side + 1.6 * w * down, d, (many ? 1.1 : 0.6) * f, 0); return; }
    const m = 1 - age / 0.25, f = 1 - age / crownLife, wide = 0.05 * s * (1.4 - m);
    blob(x, g + h * 0.8, z, wide, 0.9 * wide * side + wide * down, d, 0.22 * m, 0);
    if (f > 0) {
      const H = h * Math.sin(Math.PI * Math.min(1, 0.25 + 0.75 * (1 - f))), W = w * (0.45 + 0.75 * Math.sqrt(1 - f));
      blob(x, g + H * 0.5, z, W, 0.5 * H * side + W * down, d, (1.2 - 0.7 * down) * f, 1 + down);
    }
    const v0 = dropV * Math.sqrt(s), wd = 0.0013 * (0.6 + 0.6 * s), W = Math.max(wd, 0.45 * d * px), fall = G / 2 * age * age;
    for (let n = 0; n < drops; n++) {
      const q = seed * (131 + 71 * n), rnd = q - Math.floor(q), q7 = rnd * 7, vy0 = v0 * (0.75 + 0.45 * (q7 - Math.floor(q7))), y = vy0 * age - fall; if (y < 0) continue;
      const a = 6.2832 * (seed * 7 + n / drops), vr = s * (0.2 + 0.4 * rnd), vy = vy0 - G * age, vx = Math.cos(a) * vr, vz = Math.sin(a) * vr, sp = Math.sqrt(vr * vr + vy * vy) + 1e-6, L = sp * shutter / 2 + 0.0012;
      const qx = x + vx * age, qz = z + vz * age, X = qx - p0, Y = g + y - p1, Z = qz - p2, nx = vy * Z - vz * Y, ny = vz * X - vx * Z, nz = vx * Y - vy * X;
      const nl = W / (Math.sqrt(nx * nx + ny * ny + nz * nz) + 1e-9), l = L / sp;
      quad(qx, g + y, qz, vx * l, vy * l, vz * l, nx * nl, ny * nl, nz * nl, look.drop * 11 * wd / W * Math.min(1, 0.004 / L), 0);
    }
  }
  function haze(t, rain, down, side) { // far off only the sum is left
    const dy = 0.1 - p1, R = Math.sqrt(Math.max(0, end * end - (p1 - 0.15) ** 2)), far2 = far * far, beat = Math.floor(t / 0.1), H = 0.02 * side + 0.6 * down, per = TILE * cell;
    const j0 = Math.max(Z0, Math.floor(p2 - R)), j1 = Math.min(Z0 + light.nz - 1, Math.ceil(p2 + R));
    for (let j = j0; j <= j1; j++) {
      const z = j + 0.5, dz = z - p2; if (!clip(dy, dz, 0.95, end)) continue;
      const i0 = Math.max(X0, Math.ceil(P[0] + p0 - 0.5)), i1 = Math.min(X0 + light.nx - 1, Math.floor(P[1] + p0 - 0.5)); if (i0 > i1) continue;
      rowThings(z, 0.01);
      const tiles = Math.floor((j - Z0) / per) * TX, yz = dy * dy + dz * dz; let tile = -1, skip = false;
      for (let i = i0; i <= i1; i++) {
        const T = tiles + Math.floor((i - X0) / per); if (T !== tile) { tile = T; skip = behind(T); } if (skip) continue;
        const x = i + 0.5, dx = x - p0, D = dx * dx + yz; if (D < far2) continue;
        const o = ((j - Z0) * light.nx + i - X0) * 4; let g = wide[o];
        if (g !== g) { g = wide[o] = groundAt(cover, x, z); lightAt(light, x + 0.125, z + 0.125, tmp); wide[o + 1] = tmp[0]; wide[o + 2] = tmp[1]; wide[o + 3] = tmp[2]; }
        if (g < 0) continue; S[0] = x; S[1] = z; if (!open()) continue;
        const d = Math.sqrt(D), h = hash(i, j, 9, beat) / 4294967296, h61 = h * 61, fade = d > end - 15 ? (end - d) / 15 : 1;
        shine(wide, o + 1);
        if (B.n >= MAX_QUADS) return;
        const least = 0.6 * d * px, W = least > 0.7 ? least : 0.7, V = H > least ? H : least, k = 0.005 / H * rain * fade * (0.5 + h) * 0.7 * H / (W * V) * seen, n = B.n++, a = n * 3, b = n * 4; // blob(), written out
        pos[a] = x + h - 0.5; pos[a + 1] = g + 0.02; pos[a + 2] = z + h61 - Math.floor(h61) - 0.5; qu[a] = r0 * W; qu[a + 1] = r1 * W; qu[a + 2] = r2 * W; qv[a] = u0 * V; qv[a + 1] = u1 * V; qv[a + 2] = u2 * V;
        col[b] = e[0] * k; col[b + 1] = e[1] * k; col[b + 2] = e[2] * k; col[b + 3] = 0;
      }
    }
  }

  // ---------- umbrellas ----------
  let M = null, o0 = 0, Y = null, rim = null;
  function onCloth(a, f, lift) { // onCanopy() and the umbrella's matrix, into P
    const w = a * TURN, k = Math.floor(w) % TURN, n = (k + 1) % TURN, b = w - Math.floor(w), v = Math.min(f, 0.9999) * RINGS, q = Math.floor(v), g = v - q, W = RINGS + 1;
    const r = f * (rim[k] * (1 - b) + rim[n] * b), i = k * W + q, j = n * W + q, x = r * Math.sin(a * 2 * Math.PI), z = r * Math.cos(a * 2 * Math.PI);
    const y = (Y[i] * (1 - g) + Y[i + 1] * g) * (1 - b) + (Y[j] * (1 - g) + Y[j + 1] * g) * b + lift;
    P[0] = M[o0] * x + M[o0 + 4] * y + M[o0 + 8] * z + M[o0 + 12]; P[1] = M[o0 + 1] * x + M[o0 + 5] * y + M[o0 + 9] * z + M[o0 + 13]; P[2] = M[o0 + 2] * x + M[o0 + 6] * y + M[o0 + 10] * z + M[o0 + 14];
  }
  function cloths(cloth, t, rain) {
    const { beads, beadLife, beadFar } = RAIN; M = cloth.matrices; Y = cloth.shape.y; rim = cloth.shape.rim;
    for (let i = 0; i < cloth.count; i++) {
      o0 = i * 16; const x = M[o0 + 12], y = M[o0 + 13], z = M[o0 + 14], dx = x - p0, dy = y - p1, dz = z - p2, d = Math.sqrt(dx * dx + dy * dy + dz * dz), F = dx * f0 + dy * f1 + dz * f2;
      if (M[o0 + 5] < 0.1 || d > beadFar || F < -0.7 || Math.abs(dx * r0 + dy * r1 + dz * r2) > F * tx + 0.75 * (1 + tx) + 0.1) continue; // 0.75 m: the cloth and what drips off it
      rowThings(z, 0.01); lightAt(light, x, z, tmp); S[0] = x; S[1] = z; shine(tmp, 0);
      const close = Math.min(1, Math.max(0, (beadFar - d) / (beadFar - 4)));
      if (dy < 0.1) { // seen from above only
        for (let n = 0, N = beads * close * close; n < N; n++) {
          const ph = t / beadLife + hash(i, n, 20, 0) / 4294967296, g = Math.floor(ph), h = hash(i, n, 21, g), life = ph - g, run = life > 0.85 ? (life - 0.85) / 0.15 : 0;
          const f = Math.sqrt(Math.sqrt((h & 1023) / 1024)), s = 0.0006 + 0.001 * Math.min(1, life * 2) * ((h >>> 20) / 4096);
          onCloth(((h >>> 10) & 1023) / 1024, f + (1 - f) * run * run, 0.002);
          const c = hash(i, n, 22, g) / 4294967296, c3 = c * c * c;
          blob(P[0], P[1], P[2], s, s * (1 + 5 * run), d, 3 + 24 * c3 * c3, 0);
        }
        for (let n = 0; n < 12; n++) {
          const ph = t / period + hash(i, n, 23, 0) / 4294967296, g = Math.floor(ph), k = 1 - (ph - g) * period / 0.12; if (k <= 0) continue;
          const h = hash(i, n, 24, g); if ((h >>> 22) / 1024 >= rain) continue;
          onCloth((h & 2047) / 2048, Math.sqrt(((h >>> 11) & 2047) / 2048), 0.012);
          blob(P[0], P[1], P[2], 0.02 * (1.5 - k), 0.018 * (1.5 - k), d, 0.2 * k, 0);
          blob(P[0], P[1] + 0.012, P[2], 0.002, 0.004, d, 9 * k, 0);
        }
      }
      for (let n = 0; n < 8; n++) { // the water leaves at the ribs
        const T = 0.35 + 0.5 * hash(i, n, 25, 0) / 4294967296, ph = t / T + hash(i, n, 26, 0) / 4294967296, c = Math.floor(ph), age = (ph - c) * T, v = G * age;
        if (hash(i, n, 27, c) / 4294967296 > 0.4 + 0.6 * rain) continue;
        onCloth(n / 8, 1, 0);
        const yy = P[1] - G / 2 * age * age, L = v * shutter / 2 + 0.002, W = Math.max(0.0016, 0.45 * d * px);
        if (yy > 0.1) quad(P[0], yy, P[2], r0 * W, 0, r2 * W, 0, L, 0, 9 * 0.0016 / W * Math.min(1, 0.006 / L), 0);
      }
    }
  }

  return {
    clear() { nCars = nBrollies = 0; },
    brolly(x, z) { if (nBrollies < MAX_BROLLIES) { brollies[nBrollies * 2] = x; brollies[nBrollies * 2 + 1] = z; nBrollies++; } },
    car(x, z, dx, dz, len, wid) {
      if (nCars >= MAX_CARS) return; const c = nCars++ * 10, L = len / 2;
      cars[c] = x; cars[c + 1] = z; cars[c + 2] = dx; cars[c + 3] = dz; cars[c + 4] = L; cars[c + 5] = wid / 2;
      const ax = Math.abs(dz) * 12.25, az = Math.abs(dx) * 12.25, ex = x + dx * (L + 25), ez = z + dz * (L + 25), bx = Math.abs(dx) * L + Math.abs(dz) * wid / 2, bz = Math.abs(dz) * L + Math.abs(dx) * wid / 2; // the ground its beams and body cover
      cars[c + 6] = Math.min(x - bx, ex - ax, x + dx * L - ax); cars[c + 7] = Math.max(x + bx, ex + ax, x + dx * L + ax); cars[c + 8] = Math.min(z - bz, ez - az, z + dz * L - az); cars[c + 9] = Math.max(z + bz, ez + az, z + dz * L + az);
    },
    build(c, t, rain, ambient, cloth, hider) {
      p0 = c.p[0]; p1 = c.p[1]; p2 = c.p[2]; r0 = c.r[0]; r1 = c.r[1]; r2 = c.r[2]; u0 = c.u[0]; u1 = c.u[1]; u2 = c.u[2]; f0 = c.f[0]; f1 = c.f[1]; f2 = c.f[2]; tx = c.tx; ty = c.ty; px = c.px;
      amb[0] = ambient[0]; amb[1] = ambient[1]; amb[2] = ambient[2];
      A[0] = f0; A[1] = f0 * tx - r0; A[2] = f0 * tx + r0; A[3] = f0 * ty - u0; A[4] = f0 * ty + u0;
      hidden = hider ?? null; if ((p0 - hx) ** 2 + (p1 - hy) ** 2 + (p2 - hz) ** 2 > 0.04) { shut.fill(0); hx = p0; hy = p1; hz = p2; }
      const down = Math.min(1, Math.abs(f1)), side = Math.sqrt(1 - down * down); seen = spray * (1 - 0.93 * down * down);
      B.n = B.rings = 0;
      impacts(t, rain, down, side); haze(t, rain, down, side);
      if (cloth) cloths(cloth, t, rain);
    },
  };
}
