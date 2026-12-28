// Walking only: the harbour's waves, once for the graphics card (SEA_GLSL) and once for what floats on them (seaMove, seaAt).
// Eight Gerstner waves of 1.5 to 25 m running north-east before a south-west wind, a pure function of place and time. Calm at
// the wall and round the piers, so they never reach the decks (0.15 m); test/sea.test.mjs holds the two versions together.
const G = 9.81;
// [length m, height of the crest over still water m, degrees north of east it runs to, phase]
export const WAVES = [[25, 0.080, 38, 0.4], [17, 0.070, 64, 2.1], [11.3, 0.050, 21, 4.4], [7.6, 0.042, 79, 1.2], [5.1, 0.034, 47, 5.3], [3.4, 0.026, 8, 3.0], [2.3, 0.018, 71, 0.9], [1.5, 0.012, 33, 2.6]]
  .map(([len, amp, deg, ph]) => { const k = 2 * Math.PI / len, a = deg * Math.PI / 180; return { len, amp, ph, k, dx: Math.cos(a), dz: -Math.sin(a), w: 1.35 * Math.sqrt(G * k) }; });
export const SEA_MAX = WAVES.reduce((s, w) => s + w.amp, 0);
export const CALM = { wall: -34, near: [-39, -31, -129, -34], far: [20, 28, -438, -330], least: 0.38, from: 2, to: 62 };
export const CELL = { x0: -58, x1: 98, z: -34, size: 0.5, grow: 0.031 }; // the mesh: metres between its points, and how that grows with the way from the quay

const step = (a, b, v) => { const u = Math.min(1, Math.max(0, (v - a) / (b - a))); return u * u * (3 - 2 * u); };
const off = (x, z, [x0, x1, z0, z1]) => Math.hypot(Math.max(x0 - x, x - x1, 0), Math.max(z0 - z, z - z1, 0));
export const seaCalm = (x, z) => CALM.least + (1 - CALM.least) * step(CALM.from, CALM.to, Math.min(Math.max(CALM.wall - z, 0), off(x, z, CALM.near), off(x, z, CALM.far)));
export const seaCell = (x, z) => CELL.size + CELL.grow * Math.max(CELL.z - z, CELL.x0 - x, x - CELL.x1, 0);
// Where the water that rests at (x, z) is at time t: [dx, dy, dz]. Waves too short for the mesh there are left to the shading.
export function seaMove(x, z, t, o = [0, 0, 0]) {
  const c = seaCalm(x, z), h = seaCell(x, z); o[0] = o[1] = o[2] = 0;
  for (const w of WAVES) { const th = w.k * (w.dx * x + w.dz * z) - w.w * t + w.ph, a = w.amp * c * step(1.9, 3.6, w.len / h), q = a * Math.cos(th); o[0] += w.dx * q; o[1] += a * Math.sin(th); o[2] += w.dz * q; }
  return o;
}
const M = [0, 0, 0];
// Height of the drawn water above still water at the place (x, z) itself: look for the resting point that has moved there.
export function seaAt(x, z, t) { let a = x, b = z; for (let i = 0; i < 3; i++) { seaMove(a, b, t, M); a = x - M[0]; b = z - M[2]; } return seaMove(a, b, t, M)[1]; }

// The ferry on the water, set by its view and read by the shader: x, z, heading x, z; and how hard she is running (0..1).
export const SHIP = { at: [0, -5000, 1, 0], run: [0] };

const f = (v) => { const s = String(+v.toFixed(7)); return /[.e]/.test(s) ? s : s + '.0'; }, rect = (r) => r.map(f).join(', ');
export const SEA_GLSL = `
float seaStep(float a, float b, float v) { float u = clamp((v - a) / (b - a), 0.0, 1.0); return u * u * (3.0 - 2.0 * u); }
float seaOff(float x, float z, float x0, float x1, float z0, float z1) { float a = max(max(x0 - x, x - x1), 0.0); float b = max(max(z0 - z, z - z1), 0.0); return sqrt(a * a + b * b); }
float seaCalm(float x, float z) { float d = min(min(max(${f(CALM.wall)} - z, 0.0), seaOff(x, z, ${rect(CALM.near)})), seaOff(x, z, ${rect(CALM.far)})); return ${f(CALM.least)} + ${f(1 - CALM.least)} * seaStep(${f(CALM.from)}, ${f(CALM.to)}, d); }
float seaCell(float x, float z) { return ${f(CELL.size)} + ${f(CELL.grow)} * max(max(${f(CELL.z)} - z, ${f(CELL.x0)} - x), max(x - (${f(CELL.x1)}), 0.0)); }
vec3 seaMove(float x, float z, float t) {
  float c = seaCalm(x, z); float h = seaCell(x, z); float ox = 0.0; float oy = 0.0; float oz = 0.0; float th = 0.0; float a = 0.0; float q = 0.0;
${WAVES.map((w) => `  th = ${f(w.k * w.dx)} * x + ${f(w.k * w.dz)} * z - ${f(w.w)} * t + ${f(w.ph)}; a = ${f(w.amp)} * c * seaStep(1.9, 3.6, ${f(w.len)} / h); q = a * cos(th); ox += ${f(w.dx)} * q; oy += a * sin(th); oz += ${f(w.dz)} * q;`).join('\n')}
  return vec3(ox, oy, oz);
}`;
// Slope of the same waves for the shading (x, z), with what a pixel of foot metres cannot show given back as roughness (y^2 of slope).
export const SEA_SLOPE = `
vec3 seaSlope(float x, float z, float t, float foot) {
  float c = seaCalm(x, z); float sx = 0.0; float sz = 0.0; float j = 1.0; float lost = 0.0; float th = 0.0; float a = 0.0; float w = 0.0;
${WAVES.map((w) => `  th = ${f(w.k * w.dx)} * x + ${f(w.k * w.dz)} * z - ${f(w.w)} * t + ${f(w.ph)}; w = 1.0 - seaStep(0.18, 0.55, foot / ${f(w.len)}); a = ${f(w.amp * w.k)} * c; lost += a * a * 0.25 * (1.0 - w * w); a = a * w; sx += ${f(w.dx)} * a * cos(th); sz += ${f(w.dz)} * a * cos(th); j -= a * sin(th);`).join('\n')}
  return vec3(sx / j, sz / j, lost);
}`;

// The sheet of water: rows along the quay, half a metre apart there and wider further out, each with half as many points as the
// one before once that will do. One mesh, no cracks: where a row halves, its triangles fan out.
export function seaGeometry(THREE, x0, x1, z0) {
  const side = (from, to, s) => { const out = []; for (let x = from, h = CELL.size; ; ) { h = CELL.size + CELL.grow * Math.abs(x - from); x += s * h; if (s * (to - x) < h * 0.6) { out.push(to); return out; } out.push(x); } };
  const n0 = Math.round((CELL.x1 - CELL.x0) / CELL.size / 16) * 16, mid = Array.from({ length: n0 + 1 }, (_, i) => CELL.x0 + (CELL.x1 - CELL.x0) * i / n0);
  const fit = (a) => { while (a.length % 16) { let k = 0; for (let i = 1; i < a.length - 1; i++) if (Math.abs(a[i + 1] - a[i]) > Math.abs(a[k + 1] - a[k])) k = i; a.splice(k + 1, 0, (a[k] + a[k + 1]) / 2); } return a; }; // whole sixteens, so that rows can halve
  const X = [...fit(side(CELL.x0, x0, -1)).reverse(), ...mid, ...fit(side(CELL.x1, x1, 1))], P = [], I = [];
  let z = CELL.z, jump = 1, row = null;
  const lay = (j) => { const at = P.length / 3, n = (X.length - 1) / j; for (let i = 0; i <= n; i++) P.push(X[i * j], 0, z); return { at, n, j }; };
  row = lay(1);
  while (z > z0) {
    const h = CELL.size + CELL.grow * (CELL.z - z); z = z - h * 1.6 < z0 ? z0 : z - h;
    if (h > CELL.size * jump * 1.5 && jump < 16) jump *= 2;
    const next = lay(jump), a = row.at, b = next.at;
    if (next.j === row.j) for (let i = 0; i < row.n; i++) I.push(a + i, a + i + 1, b + i + 1, a + i, b + i + 1, b + i);
    else for (let i = 0; i < next.n; i++) I.push(a + 2 * i, a + 2 * i + 1, b + i, a + 2 * i + 1, b + i + 1, b + i, a + 2 * i + 1, a + 2 * i + 2, b + i + 1);
    row = next;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setIndex(I);
  g.computeBoundingBox(); g.boundingBox.min.y = -0.5; g.boundingBox.max.y = 0.5; g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
  return g;
}
