// Walking only: what the eye sees from above the streets. Merged into two meshes.
//   roofs: patched decks with standing rain, sheds of corrugated iron, tarpaulins on poles, light wells, pipes, crates and pots,
//          round the stair heads, tanks and aerials that facades.js puts on every deck;
//   light: the lamps and shopfronts on the road and on the feet of the houses, faded in with the height of the eye (the streaks
//          and pools a walker sees are made for a low eye and fade out up there), and a lamp by some of the sheds.
import { rng32 } from './city.js';
import { lampSites } from './streetlights.js';

export const HIGH = 'smoothstep(6.0, 17.0, cameraPosition.y)'; // 0 for a walker, 1 from above the first roofs

export function buildAbove(THREE, houses, { seed = 1723 } = {}) {
  const rng2 = rng32(seed + 811), rng = rng32(seed + 57), P = [], N = [], C = [], G = [], pick = (a) => a[Math.floor(rng() * a.length)], hex = (h, k = 1) => { const c = new THREE.Color(h); return [c.r * k, c.g * k, c.b * k]; };
  const quad = (a, b, c, d, col) => { const u = b.map((v, i) => v - a[i]), w = d.map((v, i) => v - a[i]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n) || 1; for (const v of [a, b, c, a, c, d]) { P.push(...v); N.push(n[0] / l, n[1] / l, n[2] / l); C.push(...col); } };
  const box = (x0, x1, y0, y1, z0, z1, col, top = col, y2 = y1) => { // y2: height of the top along z1 (a pitched lid)
    quad([x0, y0, z1], [x1, y0, z1], [x1, y2, z1], [x0, y2, z1], col); quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], col.map((v) => v * 0.8));
    quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y2, z1], col.map((v) => v * 0.9)); quad([x0, y0, z0], [x0, y0, z1], [x0, y2, z1], [x0, y1, z0], col.map((v) => v * 0.9)); quad([x0, y2, z1], [x1, y2, z1], [x1, y1, z0], [x0, y1, z0], top); };
  // light cards: corners, colour, and where in the pool each corner is
  const card = (q, uv, col) => { for (const i of [0, 1, 2, 0, 2, 3]) G.push(...q[i], ...uv[i], ...col); };
  const pool = (x, y, z, rx, rz, col) => card([[x - rx, y, z + rz], [x + rx, y, z + rz], [x + rx, y, z - rz], [x - rx, y, z - rz]], [[-1, 1], [1, 1], [1, -1], [-1, -1]], col);

  const DECK = [0x3c4442, 0x505654, 0x2e3638, 0x4a4540, 0x5a5148], TARP = [0x2f5f8a, 0x2f6a58, 0x8a4434, 0x8a8468], TIN = [0x5d6664, 0x70533e, 0x4c5c62, 0x6b6a5c];
  for (const [x0, x1, z0, z1, h] of houses) {
    const w = x1 - x0, d = z1 - z0, y = h;
    for (let k = 0, n = 2 + Math.floor(w * d / 60); k < n; k++) { const a = 1 + rng() * 2.4, b = 0.8 + rng() * 3, x = x0 + a + 0.4 + rng() * (w - 2 * a - 0.8), z = z0 + b + 0.4 + rng() * Math.max(0, d - 2 * b - 0.8), e = y + 0.012 + k * 0.0015; quad([x - a, e, z + b], [x + a, e, z + b], [x + a, e, z - b], [x - a, e, z - b], hex(pick(DECK), 0.8 + 0.4 * rng())); }
    for (let k = 0, n = 1 + Math.floor(w * d / 90); k < n; k++) { // standing rain: the sky lies in it
      const r = 0.6 + rng() * 1.3, x = x0 + r + 0.5 + rng() * Math.max(0, w - 2 * r - 1), z = z0 + r + 0.5 + rng() * Math.max(0, d - 2 * r - 1), p = Array.from({ length: 12 }, (_, i) => { const a = -i * Math.PI / 6, q = r * (0.62 + 0.38 * rng()); return [x + q * 1.25 * Math.cos(a), y + 0.045, z + q * Math.sin(a)]; });
      // the water darkens toward its edge into wet concrete: one flat pale shape looked like spilt paint from above
      const mid = [x, y + 0.045, z], tri = (...v) => { for (const [q, c] of v) { P.push(...q); N.push(0, 1, 0); C.push(...c); } }, deep = [0.078, 0.11, 0.14], near = [0.06, 0.083, 0.103], rim = [0.034, 0.043, 0.05], inner = p.map((v) => [x + (v[0] - x) * 0.72, v[1], z + (v[2] - z) * 0.72]);
      for (let i = 0; i < 12; i++) { const j = (i + 1) % 12; tri([mid, deep], [inner[i], near], [inner[j], near]); tri([inner[i], near], [p[i], rim], [p[j], rim]); tri([inner[i], near], [p[j], rim], [inner[j], near]); } }
    const ends = [[z0, 1], [z1, -1]], used = [];
    for (const [ze, s] of ends) for (let x = x0 + 0.6; x < x1 - 2.6;) { // along the two parapets, where the stair heads are not
      const t = rng(), room = x1 - x - 0.5;
      if (t < 0.30 && room > 3.2) { // a shed
        const L = 2.4 + rng() * Math.min(2.2, room - 2.8), D = Math.min(2.6, d * 0.22), H = 2.0 + rng() * 0.5, off = 0.6 + rng2() * 1.3, a = Math.min(ze + s * off, ze + s * (off + D)), b = a + D, tin = hex(pick(TIN)), n = Math.max(4, Math.round(L / 0.45));
        box(x, x + L, y, y + H + (s > 0 ? 0.35 : 0), a, b, hex(pick([0x4e4a40, 0x3f4c48, 0x5c4a3a])), tin, y + H + (s > 0 ? 0 : 0.35));
        for (let i = 0; i < n; i++) { const u = x - 0.15 + (L + 0.3) * (i + 0.5) / n, ya = y + H + (s > 0 ? 0.35 : 0) + 0.05, yb = y + H + (s > 0 ? 0 : 0.35) + 0.05; quad([u - 0.13, yb, b + 0.2], [u + 0.13, yb, b + 0.2], [u + 0.13, ya, a - 0.2], [u - 0.13, ya, a - 0.2], tin.map((v) => v * (i % 3 ? 1.25 : 0.8))); }
        const f = s > 0 ? b + 0.02 : a - 0.02, q = (u0, u1, v0, v1, c) => quad(...(s > 0 ? [[u0, v0, f], [u1, v0, f], [u1, v1, f], [u0, v1, f]] : [[u1, v0, f], [u0, v0, f], [u0, v1, f], [u1, v1, f]]), c);
        q(x + 0.25, x + 1.0, y, y + 1.85, hex(0x2a332f)); if (rng() < 0.6) { const c = pick([[1, 0.62, 0.28], [1, 0.7, 0.4], [0.7, 0.95, 0.9]]); card([[x + 1.25, y + 1.0, f + s * 0.02], [x + 2.0, y + 1.0, f + s * 0.02], [x + 2.0, y + 1.6, f + s * 0.02], [x + 1.25, y + 1.6, f + s * 0.02]], [[-0.25, -0.25], [0.25, -0.25], [0.25, 0.25], [-0.25, 0.25]], c.map((v) => v * 0.3)); pool(x + 1.5, y + 0.06, f + s * 0.9, 1.7, 1.3, c.map((v) => v * 0.03)); }
        { // the side the street sees, over the parapet: old boards and sheets, each its own colour, a small window
          const g = (s > 0 ? a : b) - s * 0.025, y9 = y + H + (s > 0 ? 0.32 : 0.32), face = (u0, u1, v0, v1, k0, k1, e = 0) => { const p = s > 0 ? [[u1, v0, g - s * e], [u0, v0, g - s * e], [u0, v1, g - s * e], [u1, v1, g - s * e]] : [[u0, v0, g - s * e], [u1, v0, g - s * e], [u1, v1, g - s * e], [u0, v1, g - s * e]]; quad(...p, k0); for (let i = C.length - 18, q = 0; q < 6; q++, i += 3) if (P[P.length - 18 + q * 3 + 1] > (v0 + v1) / 2) { C[i] = k1[0]; C[i + 1] = k1[1]; C[i + 2] = k1[2]; } };
          const m = Math.round(L / 0.42), base = hex(TIN[Math.floor(rng2() * 4)]); for (let i = 0; i < m; i++) { const k = 0.45 + rng2() * 0.75, c = (rng2() < 0.2 ? hex(TARP[Math.floor(rng2() * 4)], 0.7) : base).map((v) => v * k); face(x + L * i / m + 0.012, x + L * (i + 1) / m - 0.012, y, y9 - rng2() * 0.12, [c[0] * 0.5, c[1] * 0.4, c[2] * 0.32], c); }
          if (rng2() < 0.75) { const u = x + 0.4 + rng2() * (L - 1.5), k = rng2() < 0.5 ? [1.5, 0.75, 0.26] : [0.12, 0.2, 0.22]; face(u - 0.06, u + 0.76, y + 1.14, y + 1.86, [0.1, 0.1, 0.09], [0.13, 0.13, 0.12], 0.012); for (const e of [0, 0.36]) face(u + e, u + e + 0.33, y + 1.2, y + 1.8, k.map((v) => v * 0.5), k, 0.02); }
        }
        used.push(x); x += L + 0.5;
      } else if (t < 0.48 && room > 3.4) { // a tarpaulin on poles, bellied with rain
        const L = 2.6 + rng() * Math.min(1.8, room - 3), D = Math.min(2.4, d * 0.22), H = 2.1, col = hex(pick(TARP), 0.8), a = ze + s * 0.5, g = (i, j) => [x + L * i / 4, y + H + 0.25 * (j / 3) - 0.9 * (i / 4) * (1 - i / 4) * (j / 3) * (1 - j / 3) * 2.2, a + s * D * j / 3];
        for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { const p = [g(i, j), g(i + 1, j), g(i + 1, j + 1), g(i, j + 1)], c = col.map((v) => v * (0.8 + 0.35 * ((i * 7 + j * 3) % 4) / 3)); if (s > 0) p.reverse(); quad(...p, c); quad(p[3], p[2], p[1], p[0], c.map((v) => v * 0.5)); }
        for (const [i, j] of [[0, 0], [4, 0], [4, 3], [0, 3]]) { const [px, py, pz] = g(i, j); box(px - 0.03, px + 0.03, y, py, pz - 0.03, pz + 0.03, hex(0x7a6a4a)); }
        for (let i = 0; i < 3; i++) { const u = x + 0.3 + rng() * (L - 1), v = a + s * (0.3 + rng() * (D - 1)), q = 0.25 + rng() * 0.3; box(u, u + q * 1.3, y, y + q, Math.min(v, v + s * q), Math.max(v, v + s * q), hex(pick([0x6b4d31, 0x5a5c50, 0x3f5a60]))); }
        x += L + 0.6;
      } else if (t < 0.8) { // crates, pots with something green in them
        const q = 0.3 + rng() * 0.35, v = ze + s * 0.55; box(x, x + q, y, y + q * 0.9, Math.min(v, v + s * q), Math.max(v, v + s * q), hex(pick([0x7a4a34, 0x6b4d31, 0x4a5a60])));
        if (rng() < 0.6) { const g = q * 0.8, cy = y + q * 0.9, m = v + s * q / 2; for (let i = 0; i < 5; i++) { const a = i * 1.26 + rng(), e = [Math.cos(a) * g, Math.sin(a) * g]; quad([x + q / 2, cy, m], [x + q / 2 + e[0] * 0.6 - e[1] * 0.3, cy + g * 0.8, m + e[1] * 0.6 + e[0] * 0.3], [x + q / 2 + e[0], cy + g * 0.5, m + e[1]], [x + q / 2 + e[0] * 0.6 + e[1] * 0.3, cy + g * 0.8, m + e[1] * 0.6 - e[0] * 0.3], hex(0x2f5a34, 0.7 + 0.5 * rng())); } }
        x += q + 0.25 + rng() * 0.8;
      } else x += 0.8 + rng() * 1.2;
    }
    if (d > 20) { // deep houses have light wells: kitchens look into them
      const L = 2.2 + rng() * 1.4, D = 3 + rng() * 2, x = x0 + w * (rng() < 0.5 ? 0.2 : 0.8) - L / 2, z = (z0 + z1) / 2 - D / 2 + (rng() - 0.5) * 6, k = hex(0x6a6c64);
      quad([x, y + 0.05, z + D], [x + L, y + 0.05, z + D], [x + L, y + 0.05, z], [x, y + 0.05, z], [0.004, 0.006, 0.007]);
      box(x - 0.15, x + L + 0.15, y, y + 0.7, z - 0.15, z, k); box(x - 0.15, x + L + 0.15, y, y + 0.7, z + D, z + D + 0.15, k); box(x - 0.15, x, y, y + 0.7, z, z + D, k); box(x + L, x + L + 0.15, y, y + 0.7, z, z + D, k);
      card([[x, y + 0.07, z + D], [x + L, y + 0.07, z + D], [x + L, y + 0.07, z], [x, y + 0.07, z]], [[-0.8, 0.9], [0.8, 0.9], [0.8, -0.5], [-0.8, -0.5]], [0.085, 0.055, 0.028]);
    }
    { const z = z0 + d * (0.3 + 0.4 * rng()); box(x0 + 0.3, x1 - 0.3, y + 0.1, y + 0.2, z, z + 0.1, hex(0x5a5e58)); } // a pipe across
    // the street's light at its feet
    const fronts = z0 < 0 ? [[z1, 1, 1], [z0, -1, 0.55]] : z0 < 60 ? [[z0, -1, 0.9], [z1, 1, 1]] : [[z0, -1, 0.8], [z1, 1, 0.3]]; // the last: back doors on the lane behind the market
    for (const [z, s, k] of fronts) for (let x = x0; x < x1 - 1;) { // shop by shop
      const L = Math.min(3 + rng() * 3, x1 - x), c = pick([[1, 0.6, 0.26], [1, 0.66, 0.34], [1, 0.52, 0.2], [0.95, 0.88, 0.7], [0.35, 0.85, 0.72], [0.95, 0.3, 0.2]]), g = k * (rng() < 0.22 ? 0.12 : 0.55 + 0.45 * rng()), m = x + L / 2;
      pool(m, 0.24, z + s * 2.2, L * 0.85, 3.4, c.map((v) => v * 0.2 * g)); const f = z + s * 0.45, a = m - s * L * 0.6, b = m + s * L * 0.6;
      card([[a, 0.2, f], [b, 0.2, f], [b, 6.4, f], [a, 6.4, f]], [[-0.8, 0], [0.8, 0], [0.8, 1], [-0.8, 1]], c.map((v) => v * 0.22 * g)); x += L;
    }
  }
  const lamp = [1, 0.6, 0.24];
  for (const [x, z] of lampSites()) pool(x, 0.26, z, 13, 9, lamp.map((v) => v * 0.115));
  for (let z = -6; z < 22; z += 7) pool(38, 0.26, z, 3, 5, [0.3, 0.17, 0.07]); // the alley
  for (let z = -8; z < 80; z += 12) if (z < 22 || z > 40) pool(64, 0.26, z, 9, 8.5, [0.125, 0.076, 0.032]); // the side street
  for (let x = -64; x < 112; x += 24) pool(x + 3 * Math.sin(x), 0.26, 101.5, 10, 6.5, lamp.map((v) => v * 0.1)); // the lane behind the market, as the far streets go on (far-walk.js farStreet)
  for (let x = -34; x < 82; x += 16) pool(x, 0.26, -21.2, 9.5, 7.5, lamp.map((v) => v * 0.13)); // the quay

  const group = new THREE.Group(); group.name = 'district.above';
  const g = new THREE.BufferGeometry(); for (const [k, a] of [['position', P], ['normal', N], ['color', C]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, 3));
  const roofs = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ name: 'above.roofs', color: 0xffffff, vertexColors: true, roughness: 0.62, metalness: 0 })); roofs.name = 'above.roofs'; roofs.receiveShadow = true; roofs.matrixAutoUpdate = false; group.add(roofs);
  const lg = new THREE.BufferGeometry(), buf = new THREE.InterleavedBuffer(new Float32Array(G), 8); lg.setAttribute('position', new THREE.InterleavedBufferAttribute(buf, 3, 0)); lg.setAttribute('at', new THREE.InterleavedBufferAttribute(buf, 2, 3)); lg.setAttribute('tint', new THREE.InterleavedBufferAttribute(buf, 3, 5));
  const light = new THREE.Mesh(lg, new THREE.ShaderMaterial({ name: 'above.light', transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneMinusDstColorFactor, blendDst: THREE.OneFactor, side: THREE.DoubleSide, // like slides on one screen: pools that overlap never burn out to white
    vertexShader: `attribute vec2 at; attribute vec3 tint; varying vec2 vA; varying vec3 vT; varying vec2 vP;
void main() { vP = position.xz; float h = ${HIGH}; vA = at; vT = tint * h * mix( 1.0, 2.3, smoothstep( 20.0, 38.0, cameraPosition.y ) ) * exp( - distance( position, cameraPosition ) / 420.0 ); gl_Position = h > 0.0 ? projectionMatrix * viewMatrix * vec4( position, 1.0 ) : vec4( 0.0, 0.0, 2.0, 1.0 ); }`,
    fragmentShader: `varying vec2 vA; varying vec3 vT; varying vec2 vP;
float nh( vec2 p ) { p = fract( p * vec2( 0.1031, 0.1130 ) ); p += dot( p, p.yx + 33.33 ); return fract( ( p.x + p.y ) * p.x * 43.7 ); }
float nn( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( nh( i ), nh( i + vec2( 1.0, 0.0 ) ), f.x ), mix( nh( i + vec2( 0.0, 1.0 ) ), nh( i + 1.0 ), f.x ), f.y ); }
void main() { // bright under the lamp and thinning out all the way, broken by the wet and the worn places of the road: no disc
	float n = 0.6 * nn( vP * 0.42 ) + 0.4 * nn( vP * 1.7 + 7.0 ), r = min( length( vA ) * ( 0.86 + 0.32 * nn( vP * 0.21 + 3.0 ) ), 1.0 ), g = ( 1.0 - r ) * ( 1.0 - r ) / ( 1.0 + 2.6 * r ) * ( 0.62 + 0.76 * n ), up = smoothstep( 20.0, 38.0, cameraPosition.y ), f = mix( pow( g, 1.1 ), 0.84 * ( 1.0 - r * r ) * ( 1.0 - r * r ) * exp( - 1.2 * r * r ) * ( 0.62 + 0.76 * n ), up ); /* from high above the wide foot of the light is all one sees of it */ gl_FragColor = vec4( vT * mix( 1.25, 0.62, up ) * f * f, 1.0 ); // squared: the picture's own curve lifts faint light, and a pool that ends evenly in light ends in an edge on the screen
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` }));
  light.name = 'above.light'; light.renderOrder = 2; light.frustumCulled = false; light.matrixAutoUpdate = false; light.userData.moving = true; light.userData.liveOnly = true; group.add(light);
  group.userData.stats = { roofs: P.length / 9, light: G.length / 24 };
  return group;
}
