// nape.js — the back of the head, seen by whoever walks behind. In the pack the neck shows through the hair in patches and the hair
// ends in a ragged notch. Here skin goes under the hair (and the collar), and a thin fringe of its own closes the neckline; the shader
// breaks it into locks (g.userData.fringe: share of hair missing, 0..1 per vertex; people-cloth.js). Once per pack, on foot only.
const { sin, cos, min, max, abs, atan2, hypot, round, floor, PI } = Math;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const BIN = 0.05, ROW = 0.006, SPAN = 1.05, N = 31; // rad, m; how far round the neck the fringe goes, its columns

export function closeNape(THREE, g, look, I) {
  const P = g.attributes.position.array, U = g.attributes.uv.array, ix = g.index.array, nk = look.rest[I.neck], hd = look.rest[I.head], k = look.height / 1.7, tail = /pupil|child/.test(look.name) ? hd[2] - 0.12 * k : -9;
  const kind = (i) => round(U[2 * i] * 15.94), axis = (y) => nk[2] + (hd[2] - nk[2]) * clamp((y - nk[1]) / (hd[1] - nk[1]), -0.5, 1.2);
  const y0 = nk[1] - 0.12 * k, cols = round(2 * PI / BIN), key = (a, y) => floor((y - y0) / ROW) * cols + (((round(a / BIN) % cols) + cols) % cols), hair = new Map(), cloth = new Map(), skin = new Map(), low = new Array(N).fill(null);
  if (look.name === 'cook') { // the vest climbed the neck in long white shards: that is neck
    const base = g.userData.base, tone = [0, 0, 0]; let m = 0; for (let i = 0; i < P.length / 3; i++) if (kind(i) === 0 && P[3 * i + 1] > nk[1] + 0.015 * k && P[3 * i + 1] < hd[1] + 0.02 * k && abs(P[3 * i]) < 0.1) { for (let c = 0; c < 3; c++) tone[c] += base[3 * i + c]; m++; }
    for (let i = 0; i < P.length / 3; i++) if (m && kind(i) === 4 && P[3 * i + 1] > nk[1] + 0.006 * k && abs(P[3 * i]) < 0.1) { U[2 * i] = U[2 * i + 1] = 0; for (let c = 0; c < 3; c++) base[3 * i + c] = tone[c] / m; }
  }
  const back = (x, z) => atan2(x, -z); // 0 straight behind
  for (let t = 0; t < ix.length; t += 3) {
    const kd = kind(ix[t]), map = kd === 2 ? hair : kd === 0 ? skin : kd < 7 && kd > 2 ? cloth : null; if (!map) continue;
    const a = 3 * ix[t], b = 3 * ix[t + 1], c = 3 * ix[t + 2]; if (max(P[a + 1], P[b + 1], P[c + 1]) < y0) continue;
    const n = clamp(Math.ceil(max(hypot(P[a] - P[b], P[a + 1] - P[b + 1], P[a + 2] - P[b + 2]), hypot(P[a] - P[c], P[a + 1] - P[c + 1], P[a + 2] - P[c + 2])) / 0.004), 1, 30);
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
      const u = i / n, v = j / n, w = 1 - u - v, x = P[a] * w + P[b] * u + P[c] * v, y = P[a + 1] * w + P[b + 1] * u + P[c + 1] * v, zz = P[a + 2] * w + P[b + 2] * u + P[c + 2] * v, z = zz - axis(y);
      if (y < y0 || zz > hd[2] + 0.05 * k || (kd === 2 && zz < tail)) continue;
      const r = hypot(x, z), q = key(back(x, z), y); if (map === cloth && (r > 0.14 * k || abs(x) > 0.1 * k)) continue; if (!(map.get(q) >= r)) map.set(q, r);
      if (kd === 2) { const s = round((back(x, z) / SPAN + 1) / 2 * (N - 1)); if (s >= 0 && s < N && (!low[s] || y < low[s].y)) low[s] = { y, r, i: ix[t + (u > w && u > v ? 1 : v > w ? 2 : 0)] }; }
    }
  }
  // skin under what lies on it
  for (let i = 0; i < P.length / 3; i++) {
    const x = P[3 * i], y = P[3 * i + 1], zz = P[3 * i + 2]; if (kind(i) !== 0 || y < nk[1] - 0.03 * k || zz > hd[2] + 0.012 * k || abs(x) > 0.1 * k) continue;
    const z = zz - axis(y), r = hypot(x, z), a = back(x, z); let R = 9;
    for (let d = -1; d <= 1; d++) for (let e = -1; e <= 1; e++) { const h = hair.get(key(a + d * BIN, y + e * ROW)), c = cloth.get(key(a + d * BIN, y + e * ROW)); if (h) R = min(R, h - 0.009 * k); if (c && y < nk[1] + 0.05 * k) R = min(R, c - 0.007 * k); }
    if (r > R && R > 0.03) { P[3 * i] = x * R / r; P[3 * i + 2] = axis(y) + z * R / r; }
  }
  if (low.filter(Boolean).length < N * 0.6 || /trench|hero/.test(look.name)) return g; // a hood; long hair hangs clear of the neck
  for (let s = 0; s < N; s++) if (!low[s]) low[s] = low[s - 1] ?? low.find(Boolean);
  const ys = low.map((l) => l.y); for (let q = 0; q < 24; q++) for (let s = 1; s < N - 1; s++) ys[s] = min(ys[s], (ys[s - 1] + ys[s + 1]) / 2 + 0.0006); // no notch
  const at = P.length / 3, A = { position: [], normal: [], uv: [], skinIndex: [], skinWeight: [] }, C = [], T = [], fringe = new Map(), base = g.userData.base, tone = [0, 0, 0]; let m = 0;
  for (let i = 0; i < at; i++) if (kind(i) === 2 && P[3 * i + 1] > hd[1] + 0.03 * k && P[3 * i + 2] < hd[2]) { for (let c = 0; c < 3; c++) tone[c] += base[3 * i + c]; m++; } for (let c = 0; c < 3; c++) tone[c] /= m || 1; // the colour of the head, not of its dark edge
  const under = (a, y, r) => { for (let e = 0; e < 4; e++) { const s = skin.get(key(a, y - e * ROW)); if (s) return s; } return r - 0.004; };
  const rows = [[0.014, 0], [0.004, 0], [-0.006, 0.35], [-0.017, 1]];
  for (let s = 0; s < N; s++) {
    const l = low[s], a = (s / (N - 1) * 2 - 1) * SPAN, fall = 1 - 0.45 * max(0, abs(a) / SPAN - 0.6) / 0.4;
    rows.forEach(([dy, miss], j) => {
      const y = (dy > 0 ? max(ys[s], j ? ys[s] : l.y) : ys[s]) + dy * k * (dy < 0 ? fall : 1), h = hair.get(key(a, y)), r = dy > 0 ? (h ?? l.r) + 0.0012 : min(l.r, max(under(a, y, l.r) + 0.0035 - 0.001 * j, l.r - 0.006 * j)), ax = axis(y);
      A.position.push(sin(a) * r, y, ax - cos(a) * r); A.normal.push(sin(a) * 0.98, -0.2, -cos(a) * 0.98); A.uv.push(2 / 15.94, 0); C.push(...tone);
      for (let c = 0; c < 4; c++) { A.skinIndex.push(g.attributes.skinIndex.array[4 * l.i + c]); A.skinWeight.push(g.attributes.skinWeight.array[4 * l.i + c]); }
      fringe.set(at + s * 4 + j, miss);
      if (s && j) { const d = at + s * 4 + j, b = d - 1, c = d - 4, e = d - 5; T.push(b, d, e, e, d, c); }
    });
  }
  const out = new THREE.BufferGeometry();
  for (const [n, a] of Object.entries(g.attributes)) { const more = A[n], arr = new a.array.constructor(a.array.length + more.length); arr.set(a.array); arr.set(more, a.array.length); out.setAttribute(n, new THREE.BufferAttribute(arr, a.itemSize, a.normalized)); }
  out.setIndex(new THREE.BufferAttribute(Uint16Array.from([...ix, ...T]), 1)); out.boundingSphere = g.boundingSphere; out.name = g.name;
  out.userData = { ...g.userData, base: Float32Array.from([...base, ...C]), fringe }; return out;
}
