// Walking only: what people have hung on, nailed to and stood on the first blocks beyond the district (far-walk.js draws them as plain
// boxes with windows): closed-in balconies in all ages of paint, open ones with washing, air conditioners, awnings and signs over the
// shops, and on the roofs parapets of uneven height, tanks on legs, huts, aerials. All of it goes into the meshes of far-walk.js, so it
// costs no draw call, and it stands in the same haze.
import { signFont } from './walking.js';
import { rng32 } from './city.js';

export const PART = 5, GLOW = 6, REACH = 92; // kinds beside FAR of far-walk.js; metres beyond the walkable streets that are dressed, on the east side, where one looks far down the road
const BAY = 2.9, FLOOR = 3.05;               // the cell of a window in far-walk.js

// W: metres along, metres up (or cells across and up on a pane or a sign), number of its own, kind. Goes before the other kinds in farColor.
// Four names, one under the other on the far signs; a board with two characters has the last two of a name.
export function farSigns(THREE) {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 64; const t = new THREE.CanvasTexture(cv);
  const paint = () => { const c = cv.getContext('2d'); c.fillStyle = '#000'; c.fillRect(0, 0, 1024, 64); c.fillStyle = '#fff'; c.font = '700 52px "WingKeeSign","Noto Sans CJK HK","Noto Sans CJK TC","PingFang TC",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; [...'海景酒家永安藥房南華茶樓大明旅館'].forEach((ch, i) => c.fillText(ch, i * 64 + 32, 34)); t.needsUpdate = true; };
  paint(); if (!signFont.in) signFont.ready?.then(() => signFont.in && paint()); t.anisotropy = 8; return t;
}
// Signs far down the main road and the tram street, on the towers of far-walk.js: one sees more of their light in the mist than of
// their glyphs. [x, y, z of the middle, facing -1 west | 1 east, width, height, which name, colour of NEONS]; tall ones are read from the top down.
const IN_MIST = [[265.4, 60, 19, -1, 4.4, 17, 2, 0], [171.4, 57, 47, -1, 3.2, 12.5, 1, 1], [410.4, 101.5, 29, -1, 22, 5.5, 0, 2], [123.4, 33, 45, -1, 2.8, 11, 3, 3],
  [-102.4, 51, 45, 1, 3.2, 13, 1, 0], [-103.4, 77, 10, 1, 13, 3.4, 2, 3], [-136.4, 36, 74, 1, 3, 12, 0, 0], [-197.4, 78, 46, 1, 4, 14, 3, 2]];
export function mistSigns(THREE, map) {
  const P = [], A = [], B = [], T = [], R = 13; // R: metres of glow round a board
  for (const [x, y, z, f, w, h, word, c] of IN_MIST) for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { const a = u * (w / 2 + R), b = v * (h / 2 + R); P.push(x, y + b, z - f * a); A.push(a, b); B.push(w / 2, h / 2, word); T.push(...NEONS[c]); }
  const g = new THREE.BufferGeometry(); for (const [n, a, k] of [['position', P, 3], ['at', A, 2], ['board', B, 3], ['tint', T, 3]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, k));
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ name: 'far.signs', uniforms: { map }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneMinusDstColorFactor, blendDst: THREE.OneFactor,
    vertexShader: 'attribute vec2 at; attribute vec3 board, tint; varying vec2 vA; varying vec3 vB, vT; void main() { vA = at; vB = board; float d = distance( position, cameraPosition ); vT = 0.9 * tint * exp( - d / 420.0 ); gl_Position = projectionMatrix * viewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: `uniform sampler2D map; varying vec2 vA; varying vec3 vB, vT;
void main() {
	bool up = vB.y > vB.x; vec2 q = vA / vB.xy * 0.5 + 0.5, s = up ? vec2( q.x, fract( q.y * 4.0 ) ) : vec2( fract( q.x * 4.0 ), q.y ); float at = up ? 3.0 - floor( q.y * 4.0 ) : floor( q.x * 4.0 );
	float ink = textureLod( map, vec2( ( vB.z * 4.0 + clamp( at, 0.0, 3.0 ) + mix( 0.08, 0.92, s.x ) ) / 16.0, s.y ), 1.2 ).r, d = length( max( abs( vA ) - vB.xy, 0.0 ) ), on = 1.0 - smoothstep( 0.0, 0.5, d ), rim = 1.0 - d / ${R.toFixed(1)};
	gl_FragColor = vec4( vT * ( on * ( 0.05 + 0.85 * ink ) + max( rim, 0.0 ) * max( rim, 0.0 ) * ( 0.22 * exp( - d / 1.1 ) + 0.10 * exp( - d / 5.0 ) ) ), 1.0 );
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` }));
  m.name = 'far.signs'; m.matrixAutoUpdate = false; m.renderOrder = 2; m.userData.moving = true; return m;
}
export const STREET_GLSL = `
    if (W.w > 4.5) {
      if (W.w < 5.5) { c *= 0.62 + 0.6 * fn(W.xy * vec2(1.7, 0.45) + W.z); c += c * vec3(1.9, 1.25, 0.7) * exp(-max(W.y, 0.0) / 7.0); }
      else { vec2 id = floor(W.xy), f = fract(W.xy); float no = floor(W.z * 32.0 + 0.5) / 32.0; /* a pane's or a sign's number comes with rounding noise */ float close = 1.0 - smoothstep(0.12, 0.5, max(fwidth(W.x), fwidth(W.y)));
        if (no < 1.0) { // panes: bars, a curtain here and there, darker towards the sill
          float h = fh(id + no * 91.0), fold = 0.72 + 0.28 * sin(W.x * 38.0 + h * 6.0);
          float v = (0.45 + 0.55 * f.y) * (h < 0.45 ? 0.45 * fold : h < 0.6 ? 0.6 + 0.4 * step(0.5, fract(W.y * 9.0)) : 0.95);
          v *= smoothstep(0.02, 0.07, f.x) * (1.0 - smoothstep(0.93, 0.98, f.x)); c *= mix(0.5, v, close);
        } else { // a sign: strokes to a cell, a tube round the edge comes with the board
          float word = floor(fh(vec2(no, 2.0)) * 4.0) * 4.0, at = word + mod(3.0 - id.y + id.x, 4.0); // read from the top down, or across
          float s = textureGrad(uFarSigns, vec2((at + mix(0.06, 0.94, f.x)) / 16.0, f.y), vec2(dFdx(W.x) / 16.0, dFdx(W.y)), vec2(dFdy(W.x) / 16.0, dFdy(W.y))).r;
          c *= mix(0.34, 0.07 + 0.95 * s, close); } }
      c = mix(c, vec3(0.030, 0.036, 0.038), 0.65 * smoothstep(48.0, 100.0, D)); // far down the road the walls melt into the haze: what hangs on them goes with them, or it would float there by itself
    } else `;
// The windows of far-walk.js, near enough to tell: curtains, blinds, sills, no flat white; walls painted flat by flat, rain down them.
export const NEAR_WALL_GLSL = `
      { float near_ = 1.0 - smoothstep(0.2, 1.6, l); vec2 id = floor(uv), f = fract(uv); float h = fh(id * 1.3 + seed + 5.0), a = fh(id * 2.1 + seed + 1.7);
        float x = (f.x - 0.2) / 0.6, y = (f.y - 0.26) / 0.48, fold = 0.7 + 0.3 * sin(x * 44.0 + h * 9.0), side = h < 0.5 ? step(x, 0.3) + step(0.74, x) : h < 0.72 ? 1.0 : 0.0;
        float dress = mix(0.35 + 0.65 * y, 0.5 * fold, side); if (h > 0.72) dress *= y > 0.45 ? 0.45 + 0.55 * step(0.45, fract(y * 11.0)) : 0.8;
        vec3 tone = a < 0.55 ? vec3(1.0, 0.56, 0.24) : a < 0.9 ? vec3(0.34, 0.62, 0.62) : vec3(0.5, 0.62, 0.5);
        float e = dot(rooms, vec3(0.4)); rooms = mix(rooms, tone * min(e, 0.6) * 0.95 * dress, near_);
        c *= 1.0 - 0.38 * near_ * lamp; c *= mix(1.0, 0.72 + 0.56 * fh(vec2(id.x, seed + 4.0)), near_); c *= mix(vec3(1.0), mix(vec3(0.9, 1.06, 1.0), vec3(1.14, 0.98, 0.84), fh(id + seed + 21.0)), near_);
        float drop = fn(vec2(W.x * 8.3 + seed, floor(W.y / 3.05) * 7.0)), run = smoothstep(0.55, 0.8, drop) * smoothstep(0.05, 0.75, fract(W.y / 3.05) + 0.35 * (drop - 0.6)); // rain runs from each ledge, thin, and dies out on the way down
        c *= 1.0 - 0.34 * near_ * run; c *= mix(1.0, 0.86 + 0.28 * fn(W.xy * vec2(0.55, 0.9) + seed) + 0.1 * (fn(W.xy * 4.3) - 0.5), near_); }`;
export const SHOP_GLSL = 'farShop(W.xy, q.x, seed)', SHUT_GLSL = '(1.0 - step(0.35, fh(id))) * C * (0.6 + 0.7 * smoothstep(0.2, 0.6, fract(W.y * 6.0)))'; // shelves in lamplight, not a sheet of light; ribs on a shutter

const SHEETS = [[0.062, 0.058, 0.044], [0.036, 0.05, 0.04], [0.034, 0.047, 0.05], [0.066, 0.034, 0.024], [0.05, 0.052, 0.048], [0.058, 0.044, 0.028], [0.026, 0.04, 0.05]];
const CLOTHS = [[0.10, 0.032, 0.026], [0.045, 0.065, 0.085], [0.12, 0.115, 0.1], [0.05, 0.07, 0.045], [0.105, 0.075, 0.035], [0.025, 0.032, 0.045], [0.075, 0.055, 0.065]];
const NEONS = [[0.95, 0.13, 0.07], [0.12, 0.72, 0.5], [0.95, 0.5, 0.14], [0.2, 0.62, 0.74], [0.8, 0.72, 0.52]];

// walls: { o, a: [x, z], b: [x, z], n: [nx, nz], run, y0, h, far } ; roofs: { o, x0, x1, z0, z1, y, far }; quad is far-walk.js's own
export function dressFar({ walls, roofs, quad, seed = 1723 }) {
  const r = rng32(seed + 977), pick = (a) => a[Math.floor(r() * a.length)], mul = (c, k) => c.map((v) => v * k); let parts = 0;
  // a box standing out from a wall: u0..u1 along it, y0..y1, d0..d1 outward; faces: f front, s sides, t top, b underside
  const hush = (c, k = 0.55) => { const g = (c[0] + c[1] + c[2]) / 3; return [0.044 * k + (0.45 * c[0] + 0.55 * g) * (1 - k), 0.05 * k + (0.45 * c[1] + 0.55 * g) * (1 - k), 0.05 * k + (0.45 * c[2] + 0.55 * g) * (1 - k)]; }; // paint after years of rain: near the colour of the wall it hangs on
  const boxOn = (w, u0, u1, y0, y1, d0, d1, col, faces = 'fsb', kind = PART, uv = null, z = r() * 40) => {
    const [ax, az] = w.a, dx = (w.b[0] - ax) / w.len, dz = (w.b[1] - az) / w.len, [nx, nz] = w.n, P = (u, y, d) => [ax + dx * u + nx * d, w.y0 + y, az + dz * u + nz * d], g = (u, y) => [u, y, z, kind]; parts++;
    if (faces.includes('f')) quad(w.o, P(u0, y0, d1), P(u1, y0, d1), P(u1, y1, d1), P(u0, y1, d1), [nx, 0, nz], col, uv ? [[0, 0], [1, 0], [1, 1], [0, 1]].map(([a, b]) => [(uv[3] && dx * nz - dz * nx < 0 ? 1 - a : a) * uv[0], (uv[3] ?? 0) + b * uv[1], uv[2], kind]) : [g(u0, y0), g(u1, y0), g(u1, y1), g(u0, y1)]);
    if (faces.includes('s')) { const e = kind === GLOW ? PART : kind, c = mul(col, kind === GLOW ? 0.25 : 0.66), s = (u, a, b, n) => quad(w.o, P(u, y0, a), P(u, y0, b), P(u, y1, b), P(u, y1, a), n, c, [[a, y0, z, e], [b, y0, z, e], [b, y1, z, e], [a, y1, z, e]]); s(u0, d0, d1, [-dx, 0, -dz]); s(u1, d1, d0, [dx, 0, dz]); }
    if (faces.includes('b')) quad(w.o, P(u0, y0, d0), P(u1, y0, d0), P(u1, y0, d1), P(u0, y0, d1), [0, -1, 0], mul(col, 0.35), [g(u0, y0), g(u1, y0), g(u1, y0), g(u0, y0)]);
    if (faces.includes('t')) quad(w.o, P(u0, y1, d1), P(u1, y1, d1), P(u1, y1, d0), P(u0, y1, d0), [0, 1, 0], mul(col, 1.15), [g(u0, y1), g(u1, y1), g(u1, y1), g(u0, y1)]);
  };
  const board = (w, u, y0, y1, out, col) => { // a sign standing out over the pavement, read from both sides, on two arms
    const [ax, az] = w.a, dx = (w.b[0] - ax) / w.len, dz = (w.b[1] - az) / w.len, [nx, nz] = w.n, P = (e, y, d) => [ax + dx * (u + e) + nx * d, w.y0 + y, az + dz * (u + e) + nz * d], n = Math.max(2, Math.round((y1 - y0) / out)), z = 1 + Math.floor(r() * 1600) / 32, W = [[0, 0, z, GLOW], [1, 0, z, GLOW], [1, n, z, GLOW], [0, n, z, GLOW]].map((v) => (dx * nz - dz * nx < 0 ? [1 - v[0], ...v.slice(1)] : v)), a = 0.35, b = a + out, dk = [0.012, 0.014, 0.014];
    quad(w.o, P(0.09, y0, b), P(0.09, y0, a), P(0.09, y1, a), P(0.09, y1, b), [dx, 0, dz], col, W); quad(w.o, P(-0.09, y0, a), P(-0.09, y0, b), P(-0.09, y1, b), P(-0.09, y1, a), [-dx, 0, -dz], col, W);
    quad(w.o, P(-0.09, y0, b), P(0.09, y0, b), P(0.09, y1, b), P(-0.09, y1, b), [nx, 0, nz], mul(col, 0.12), [0, 1, 2, 3].map(() => [0, 9, 0, PART])); for (const y of [y0 + 0.3, y1 - 0.3]) boxOn(w, u - 0.03, u + 0.03, y - 0.03, y + 0.03, 0, a, dk, 's');
  };
  for (const w of walls) {
    w.len = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]); const first = Math.ceil(w.run / BAY - 1e-6) * BAY - w.run, floors = Math.floor((w.h - 0.5) / FLOOR), near = w.far < 48, own = hush(pick(SHEETS), 0.4);
    const at = (j) => j * FLOOR; // the shader's floors start at the pavement
    for (let u = first; u + BAY <= w.len + 0.01; u += BAY) {
      const col = r(), kind = col < 0.24 ? 'closed' : col < 0.46 ? 'open' : 'none', m = u + BAY / 2, hw = kind === 'closed' ? 1.18 : 1.12;
      for (let j = w.roofs ? Math.max(1, floors - 2) : 1; j < floors; j++) { // south of the town only the top storeys look over the roofs
        const y = at(j), k = r() < 0.26 ? pick(['closed', 'open', 'none', 'none']) : kind, out = 0.5 + 0.3 * r();
        if (k === 'closed') { // sheets below, a band of panes, a slab for a lid
          const c = mul(r() < 0.6 ? own : hush(pick(SHEETS)), 0.8 + r() * 0.35), lit = r(), pane = lit < 0.16 ? mul([0.17, 0.098, 0.046], 0.6 + r() * 0.6) : lit < 0.3 ? mul([0.055, 0.1, 0.094], 0.6 + r() * 0.6) : mul([0.03, 0.043, 0.049], 0.75 + r() * 0.5);
          boxOn(w, m - hw, m + hw, y + 0.12, y + 1.15, 0, out + 0.02, c, near ? 'fsb' : 'fs'); boxOn(w, m - hw, m + hw, y + 1.15, y + 2.4, 0, out, pane, 'f', GLOW, [4, 1, Math.floor(r() * 31) / 32]); boxOn(w, m - hw - 0.06, m + hw + 0.06, y + 2.4, y + 2.62, 0, out + 0.1, mul(c, 0.8), 'f');
          for (const s of [-1, 1]) boxOn(w, m + s * (hw - 0.03) - 0.03, m + s * (hw - 0.03) + 0.03, y + 1.15, y + 2.4, 0, out, mul(hush(pane, 0.3), 1.25), 's'); // panes on the narrow sides too, so that they are not seen as black boxes
          if (near && r() < 0.35) washing(w, m, y + 1.1, hw, out + 0.13);
        } else if (k === 'open') {
          const c = mul(own, 0.8 + r() * 0.4); boxOn(w, m - hw, m + hw, y + 0.02, y + 0.16, 0, 0.85, mul(c, 0.8), 'fsb'); boxOn(w, m - hw, m + hw, y + 0.16, y + (r() < 0.6 ? 0.98 : 0.6), 0.76, 0.84, c, near ? 'fs' : 'f');
          if (r() < 0.62) washing(w, m, y + 2.3, hw, 0.7);
        } else if (r() < 0.3) { const s = r() < 0.5 ? -0.45 : 0.45, c = mul([0.07, 0.07, 0.062], 0.7 + r() * 0.5); boxOn(w, m + s - 0.36, m + s + 0.36, y + 0.12, y + 0.6, 0.02, 0.42, c, 'fsb'); }
        else if (near && r() < 0.3) boxOn(w, m - 1, m + 1, y + 2.42, y + 2.5, 0, 0.6, mul(pick(SHEETS), 0.9), 'fsb'); // a tin hood
      }
      // over the shops: an awning or a board in light of its own
      if (w.y0 < 1 && !w.roofs) { const c = r(), g = r() < 0.5 ? 0.9 : 0.55; if (c < 0.42) boxOn(w, u + 0.1, u + BAY - 0.1, 2.62, 3.12, 0, 0.3, mul(pick(NEONS), 0.22 + r() * 0.2), 'fsb', GLOW, [4, 1, 1 + Math.floor(r() * 1600) / 32, 3]); else if (c < 0.8) boxOn(w, u + 0.05, u + BAY - 0.05, 2.55, 2.8, 0, 1.3, mul(hush(pick(CLOTHS), 0.2), g), 'fsbt'); }
    }
    if (w.y0 < 1 && !w.roofs) for (let u = 3 + r() * 5; u < w.len - 2; u += 7 + r() * 9) { const y = 4.4 + r() * 2.5; board(w, u, y, y + 2.2 + r() * 2.2, 0.85 + r() * 0.35, mul(pick(NEONS), 0.5 + r() * 0.35)); }
    // the edge of the roof, higher over some flats than over others
    for (let u = 0; u < w.len - 0.5;) { const l = Math.min(w.len - u, 3 + r() * 8), h = 0.35 + r() * r() * 2.0; boxOn(w, u, u + l, w.h, w.h + h, -0.3, 0.06, mul(own, 0.62 + r() * 0.25), 'fs'); u += l; }
  }
  function washing(w, m, y, hw, d) { const n = 2 + Math.floor(r() * 3); let u = m - hw + 0.15 + r() * 0.3; for (let i = 0; i < n && u < m + hw - 0.4; i++) { const a = 0.35 + r() * 0.4, l = 0.5 + r() * 0.5; boxOn(w, u, u + a, y - l, y, d, d, mul(hush(pick(CLOTHS), 0.25), 0.75 + r() * 0.4), 'f'); u += a + 0.08 + r() * 0.2; } }
  for (const f of roofs) { // f as a wall lying down is no use: boxes on the roof, seen from the street and from the quay
    const W4 = (y0, y1, z) => [[0, y0 + 30, z, PART], [2, y0 + 30, z, PART], [2, y1 + 30, z, PART], [0, y1 + 30, z, PART]];
    const crate = (x, z, y, a, b, h, col) => { const q = r() * 40; for (const [ax, az, bx, bz, nx, nz] of [[x - a, z + b, x + a, z + b, 0, 1], [x + a, z + b, x + a, z - b, 1, 0], [x + a, z - b, x - a, z - b, 0, -1], [x - a, z - b, x - a, z + b, -1, 0]]) quad(f.o, [ax, y, az], [bx, y, bz], [bx, y + h, bz], [ax, y + h, az], [nx, 0, nz], mul(col, nx ? 0.8 : 1), W4(y, y + h, q)); quad(f.o, [x - a, y + h, z + b], [x + a, y + h, z + b], [x + a, y + h, z - b], [x - a, y + h, z - b], [0, 1, 0], mul(col, 1.2), W4(y, y, q)); parts++; };
    const n = 3 + Math.floor((f.x1 - f.x0) / 6), X = () => f.x0 + 1.6 + r() * (f.x1 - f.x0 - 3.2), Z = () => { const s = r(); return s < 0.4 ? f.z0 + 1.4 + r() * 1.5 : s < 0.8 ? f.z1 - 1.4 - r() * 1.5 : (f.z0 + f.z1) / 2; };
    for (let i = 0; i < n; i++) { const x = X(), z = Z(), k = r(), c = mul(pick(SHEETS), 0.7 + r() * 0.4);
      if (k < 0.42) { const s = 0.7 + r() * 0.4, up = 1.2 + r() * 1.3; for (const e of [-1, 1]) for (const g of [-1, 1]) crateLeg(x + e * s * 0.8, z + g * s * 0.8, f.y, up); crate(x, z, f.y + up, s, s, 1.1 + r() * 0.5, c); } // a tank on legs
      else if (k < 0.78) { const a = 1.2 + r() * 1.6, b = 1.1 + r(), h = 1.9 + r() * 1.1; crate(x, z, f.y, a, b, h, c); crate(x, z, f.y + h, a + 0.3, b + 0.3, 0.09, mul(c, 0.6)); } // a hut with a tin lid
      else { const h = 2.6 + r() * 2.4; crateLeg(x, z, f.y, h, 0.05); for (let q = 0; q < 3; q++) { const l = 0.9 - q * 0.2, y = f.y + h - 0.12 - q * 0.42; quad(f.o, [x - l, y, z], [x + l, y, z], [x + l, y + 0.07, z], [x - l, y + 0.07, z], [0, 0, 1], [0.012, 0.014, 0.015], W4(y, y, 1)); quad(f.o, [x + l, y, z], [x - l, y, z], [x - l, y + 0.07, z], [x + l, y + 0.07, z], [0, 0, -1], [0.012, 0.014, 0.015], W4(y, y, 1)); } } } // aerials
    function crateLeg(x, z, y, h, a = 0.06) { for (const [ax, az, bx, bz, nx, nz] of [[x - a, z, x + a, z, 0, 1], [x + a, z, x - a, z, 0, -1], [x, z + a, x, z - a, 1, 0], [x, z - a, x, z + a, -1, 0]]) quad(f.o, [ax, y, az], [bx, y, bz], [bx, y + h, bz], [ax, y + h, az], [nx, 0, nz], [0.014, 0.016, 0.017], W4(y, y + h, 1)); }
  }
  return parts;
}
