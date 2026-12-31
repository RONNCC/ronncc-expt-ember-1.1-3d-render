// place-lanes-ends: where the streets stop, x -40 and x 80. Buildings go on behind, so every end gets a reason:
//   main road west  a road tunnel in the hillside; the pavements run into it and end at locked stairs
//   main road east  a house built over the street; the pavements end at roadworks (north) and a shut market (south)
//   tram street     both tram gatehouses get a face; west: a night market shut for the day; east: a street dug up under scaffolding
// Cars appear at x -40 and x 80 (their noses 2.3 m further in), so the road openings close on a picture of what lies
// beyond at x -37.4 and 77.4: a car is only ever seen coming out of it.
import { PICS, SW } from './place-lanes-kit.js';
import { WALKING, SHADED } from './walking.js';

const PI = Math.PI;
// On foot: what one sees through the upper windows of the tram gatehouses. One clerk still at his desk behind a half drawn blind, one room with the lamp left on over the lockers.
const gateOffice = (e) => (c, w, h) => {
  const x = e < 0 ? w * 0.36 : w * 0.7, g = c.createRadialGradient(x, h * 0.34, 4, x, h * 0.4, h * 0.85); g.addColorStop(0, e < 0 ? '#e8a858' : '#b8824a'); g.addColorStop(0.45, e < 0 ? '#9a6430' : '#6a4a2c'); g.addColorStop(1, '#1e1a14'); c.fillStyle = g; c.fillRect(0, 0, w, h);
  c.fillStyle = 'rgba(38,26,16,0.8)'; if (e < 0) { c.fillRect(w * 0.6, h * 0.42, w * 0.3, h * 0.58); c.fillRect(0, h * 0.84, w, h); c.beginPath(); c.arc(w * 0.3, h * 0.55, 9, 0, 7); c.fill(); c.beginPath(); c.moveTo(w * 0.12, h * 0.86); c.quadraticCurveTo(w * 0.14, h * 0.64, w * 0.3, h * 0.63); c.quadraticCurveTo(w * 0.46, h * 0.64, w * 0.48, h * 0.86); c.fill(); } else for (let k = 0; k < 4; k++) c.fillRect(w * (0.04 + k * 0.24), h * (0.5 + 0.02 * k), w * 0.2, h * 0.5);
  const n = e < 0 ? 9 : 5; for (let k = 0; k < n; k++) { c.fillStyle = `rgba(${150 - k * 5},${132 - k * 5},${92 - k * 3},0.86)`; c.fillRect(0, k * 6, w, 4.4); c.fillStyle = 'rgba(24,18,12,0.8)'; c.fillRect(0, k * 6 + 4.4, w, 1.6); }
  if (e > 0) { c.fillStyle = 'rgba(52,74,66,0.95)'; for (let q = 0; q < 26; q += 5) { c.fillRect(q, 0, 4, h); } }
};

export function buildEnds(K, P) {
  const { M, rnd, C } = K;
  const slab = (mat, c, x0, x1, y0, y1, z0, z1) => K.box(mat, c, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0);
  const block = (x0, x1, z0, z1, h = 3) => K.colliders.push({ type: 'box', center: [(x0 + x1) / 2, h / 2, (z0 + z1) / 2], half: [(x1 - x0) / 2, h / 2, (z1 - z0) / 2], rotY: 0 });
  // wall of windows on a plane facing the street (frame: +z out)
  const windows = (w, y0, y1, dx = 2.3, dy = 3.1, skip = 0) => {
    const n = Math.floor(w / dx);
    for (let y = y0; y < y1; y += dy) for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * dx, k = rnd();
      K.box(M.matte, 0x23282a, x, y, 0.03, 1.3, 1.6, 0.08); K.plane(k < 0.42 ? M.glow : M.metal, k < 0.3 ? C(0xe0b070).multiplyScalar(0.4 + rnd() * 0.35) : k < 0.42 ? C(0x9ab8a8).multiplyScalar(0.35) : 0x1a262c, x, y, 0.08, 1.1, 1.4);
      K.box(M.matte, 0x23282a, x, y, 0.09, 0.05, 1.4, 0.03); K.box(M.stone, 0x9a9688, x, y - 0.86, 0.12, 1.5, 0.08, 0.24);
      if (rnd() < 0.25) K.box(M.metal, 0x8a918a, x, y - 0.55, 0.26, 0.7, 0.45, 0.34); else if (rnd() < 0.2 && !skip) { K.rod(M.matte, 0x9a8450, [x - 0.3, y - 0.3, 0.1], [x - 0.4, y - 0.1, 1.5], 0.02); K.quad(M.cloth, [0xd8d4c8, 0x8aa0a8, 0x7a5a5c][rnd() * 3 | 0], [x - 0.36, y - 1.1, 0.7], [x - 0.4, y - 1.1, 1.3], [x - 0.4, y - 0.13, 1.3], [x - 0.36, y - 0.18, 0.7]); }
    }
  };

  // ================= main road, west: the tunnel =================
  // Face at x -35.5: road arch z 26.4..37.6, a small arch over each pavement.
  {
    const X = -35.5, TOP = 8.8;
    // arch: face strips between the curve and a level line, and the soffit behind it
    const arch = (z0, z1, spring, rise, top, depth, n, c) => {
      const p = (i) => { const q = PI * i / n; return [(z0 + z1) / 2 - Math.cos(q) * (z1 - z0) / 2, spring + rise * Math.sin(q)]; };
      for (let i = 0; i < n; i++) {
        const [a, ya] = p(i), [b, yb] = p(i + 1);
        K.quad(M.stone, c, [X, yb, b], [X, ya, a], [X, top, a], [X, top, b]);
        K.quad(M.stone, 0x8a867a, [X, ya, a], [X, yb, b], [X - depth, yb, b], [X - depth, ya, a]);
        const m = (a + b) / 2, y = (ya + yb) / 2, ang = Math.atan2(yb - ya, b - a);                    // voussoirs, a little proud
        K.box(M.stone, i % 2 ? 0xb4b0a2 : 0x9c988a, X + 0.06, y + 0.2 * Math.cos(ang), m - 0.2 * Math.sin(ang), 0.14, 0.44, Math.hypot(b - a, yb - ya) * 1.16, 0, -ang);
      }
    };
    const stone = 0xa8a498;
    arch(26.4, 37.6, 3.0, 2.3, 6.1, 2.0, 18, stone); arch(22.6, 25.4, 2.0, 1.0, 6.1, 4.5, 10, stone); arch(38.6, 41.4, 2.0, 1.0, 6.1, 4.5, 10, stone);
    for (const [a, b] of [[21.8, 22.6], [25.4, 26.4], [37.6, 38.6], [41.4, 42.2]]) { slab(M.stone, stone, X - 4.5, X, 0, 6.1, a, b); slab(M.stone, 0x8c887c, X, X + 0.12, 0, 0.7, a, b); block(X - 4.5, X, a, b, 6); }
    K.frame(X, 32, PI / 2, () => K.sheet(M.stone, stone, 0, 7.4, 0, 20.4, 2.6, 0, 0, 0.8), 0);          // upper face
    slab(M.stone, 0xb8b4a6, X - 0.3, X + 0.25, 6.0, 6.22, 21.8, 42.2); slab(M.stone, 0xb8b4a6, X - 0.5, X + 0.3, TOP, TOP + 0.3, 21.8, 42.2);
    slab(M.stone, 0x6c6a60, -58, X - 0.02, 6.12, TOP, 21.8, 42.2);                                        // the hill the tunnel goes under
    for (let z = 22; z <= 42; z += 1.25) slab(M.stone, 0x9a978a, X - 0.2, X, TOP + 0.3, TOP + 1.05, z - 0.09, z + 0.09); slab(M.stone, 0xb0ac9e, X - 0.25, X + 0.05, TOP + 1.05, TOP + 1.2, 21.8, 42.2);
    // road bore: painted distance, lit lining. On foot: tunnel-walk.js, and so the leaves on the terrace; the chances drawn for the plain ones are still drawn
    if (!SHADED) K.frame(-37.4, 32, PI / 2, () => K.pic('tunnel', PICS.tunnel, 640, 330, 0, 2.7, 0, 11.4, 5.5, 0, { flat: 0x3a342a }), 0);
    for (const z of [26.42, 37.58]) { K.frame(X - 1, z, z < 32 ? 0 : PI, () => { K.sheet(M.stone, 0xc0bcae, 0, 1.6, 0.0, 2.2, 3.2, 0, 0, 0.5); K.box(M.glow, C(0xffc070).multiplyScalar(1.4), 0.2, 2.75, 0.08, 0.5, 0.1, 0.08); K.lamp(0.2, 2.7, 0.5, 0xffb860, 1.2, 4); K.streak(0.2, 2.7, 0.1, 0xffb060, 0.4, 0.6); }, 0); }
    K.lamp(X + 0.6, 4.6, 32, 0xffc080, 0.9, 6); K.lamp(X - 1, 4.2, 29, 0xffb060, 1.0, 5); K.lamp(X - 1, 4.2, 35, 0xffb060, 1.0, 5); K.pool(-33.6, 0.02, 32, 5, 13, 0xffb060, SHADED ? 0.035 : 0.22);
    // name, height bar, three lane lamps
    K.frame(X, 32, PI / 2, () => {
      K.sign('HILL ROAD TUNNEL', { x: 0, y: 7.45, z: 0.1, w: 6.4, h: 0.72, fg: '#efe6cc', bg: '#24443c' }); K.sign('南華', { x: -4.2, y: 7.45, z: 0.1, w: 1.5, h: 0.72, fg: '#efe6cc', bg: '#24443c' }); K.sign('南華', { x: 4.2, y: 7.45, z: 0.1, w: 1.5, h: 0.72, fg: '#efe6cc', bg: '#24443c' });
      for (const x of [-2.6, 0, 2.6]) { K.rod(M.metal, 0x22282a, [x, 8.3, 0], [x, 8.3, 0.8], 0.025); K.cyl(M.metal, 0x2c4038, x, 8.2, 0.8, 0.2, 0.14, 0, 0, 'cone'); K.bulb(x, 8.1, 0.8, { i: 1.3, range: 4, halo: 1.3 }); K.pool(x, 7.3, 0.03, 3.4, 2.4, 0xffc890, 0.2, 0, 0); }
      for (const x of [-4.2, -1.4, 1.4, 4.2]) { K.box(M.metal, 0x101416, x, 5.75, 0.14, 0.34, 0.34, 0.2); K.ball(M.glow, C(x < 0 ? 0x48e0a0 : 0xff4030).multiplyScalar(1.4), x, 5.75, 0.24, 0.1, 0.1, 0.04); K.halo(x, 5.75, 0.3, 1, x < 0 ? 0x48e0a0 : 0xff4030, 0.4); }
      for (const x of [-9.7, -6.1, 6.1, 9.7]) { K.box(M.metal, 0x2a3230, x, 3.4, 0.12, 0.22, 0.4, 0.2); K.box(M.glow, C(0xffd090).multiplyScalar(1.5), x, 3.38, 0.23, 0.14, 0.28, 0.02); K.lamp(x, 3.4, 0.6, 0xffc070, 1.1, 4.5); K.halo(x, 3.4, 0.3, 1.5, 0xffc070, 0.4); K.streak(x, 3.4, 0.2, 0xffc070, 0.3, 0.7); }
    }, 0);
    // pavements: a lamplit passage, then a locked gate with stairs going up behind it
    for (const s of [0, 1]) K.frame(-39.4, s ? 40 : 24, PI / 2, () => {
      const w = 2.8; K.sheet(M.stone, 0x9a978a, -1.42 * (s ? 1 : -1), 1.5, 2, 4, 3, PI / 2 * (s ? 1 : -1), 0, 0.6);
      P.lattice(0, 0, w, 2.7); K.solid(0, 0, 1.6, 0.12, 2.7); K.bulb(0, 2.5, 1.6, { i: 1.2, range: 5 }); K.pool(0, 0.02, 1.6, 2.8, 4, 0xffb868, 0.35);
      K.sign(s ? 'STAIRS CLOSED' : 'TERRACE GATE SHUT', { x: 0.55, y: 1.55, z: 0.05, w: 1.0, h: 0.34, fg: '#7e1d18', bg: '#e0d4b4', d: 0.02 });
      for (let i = 0; i < 9; i++) K.box(M.stone, 0xa09c8e, 0, 0.09 + i * 0.18, -0.9 - i * 0.3, w, 0.18, 0.32); K.sheet(M.plaster, 0x9a9680, 0, 1.9, -3.7, w, 3.6); for (const e of [-1, 1]) K.box(M.stone, 0x8a867a, e * 1.45, 1.8, -2, 0.1, 3.6, 4); K.box(M.stone, 0x6a675e, 0, 3.05, -1.0, w, 0.1, 6);
      K.bulb(0.4, 2.75, -2.6, { i: 1.3, range: 5 }); K.rod(M.metal, 0x30383a, [-1.2, 0.9, -0.9], [-1.2, 2.5, -3.5], 0.025);
      if (s) { P.crate(-1.05, 0, 0.5, 0.5); P.crate(-1.0, 0.34, 0.5, 0.5); K.solid(-1.05, 0.5, 0.3, 0.25, 0.7); } else { K.person(0.85, 0.75, -0.9, 'smoke', { coat: 0x46505a, pants: 0x24262a, hair: 0x1a1816 }); K.solid(0.85, 0.75, 0.22, 0.22, 1.6); P.cat(-0.9, 0, 0.4, 0.4, 0x8a8478); }
    });
    // policeman's box and a barrier on the kerb: why nobody walks into the road bore
    for (const z of [26.05, 37.95]) { K.frame(-33.2, z, 0, () => { for (let i = 0; i < 3; i++) { K.rod(M.metal, 0xc8c4b0, [-2 + i * 1.6, 0, 0], [-2 + i * 1.6, 0.95, 0], 0.04); } for (const y of [0.55, 0.92]) K.rod(M.metal, 0x8a8c84, [-2.2, y, 0], [1.3, y, 0], 0.025); K.solid(-0.45, 0, 1.8, 0.06, 1); }, 0.15); }
    // terrace on top: trees and a lit house, so the sky above the tunnel is not empty
    const none = () => {}, leaf = WALKING ? none : K.ball;
    for (let i = 0; i < 9; i++) { const x = -37.5 - rnd() * 5, z = 23 + i * 2.2, r = 1 + rnd() * 0.9; if (!WALKING) K.cyl(M.matte, 0x3b2f24, x, TOP + 1, z, 0.12, 2.2); for (let k = 0; k < 4; k++) leaf(M.matte, C(0x24382c).multiplyScalar(0.7 + rnd() * 0.8), x + (rnd() - 0.5) * r, TOP + 2 + rnd() * r, z + (rnd() - 0.5) * r * 1.4, r * 0.8, r * 0.6, r * 0.8, rnd() * 3); }
    for (let i = 0; i < 26; i++) { const z = 22.4 + rnd() * 19, l = 0.8 + rnd() * 2.2; if (z > 28 && z < 36.5) continue; (WALKING ? none : K.rod)(M.matte, 0x2e3a2c, [X + 0.04, TOP + 0.3, z], [X + 0.05 + rnd() * 0.06, TOP + 0.3 - l, z + (rnd() - 0.5) * 0.7], 0.02 + rnd() * 0.02); leaf(M.matte, 0x2c4632, X + 0.08, TOP + 0.3 - l * rnd(), z, 0.16, 0.24, 0.24); }
    if (!WALKING) { // on foot: two houses of the facade kit (crossing.js)
    slab(M.plaster, 0x6e7468, -56, -45, TOP, 27, 22.5, 33); slab(M.plaster, 0x857a66, -57, -47, TOP, 21, 33, 41.5); slab(M.stone, 0x5a5a52, -56.2, -44.7, 27, 27.4, 22.3, 33.2); slab(M.stone, 0x5a5a52, -57.2, -46.7, 21, 21.4, 32.8, 41.7);
    K.frame(-45, 27.75, PI / 2, () => windows(10, TOP + 2.2, 26), 0); K.frame(-47, 37.25, PI / 2, () => windows(8, TOP + 2.2, 20), 0);
    }
    for (const z of [25, 31, 38]) { K.bulb(-37, TOP + 2.6, z, { i: 1.2, range: 5, halo: 1.6 }); K.cyl(M.metal, 0x22282a, -37, TOP + 1.3, z, 0.04, 2.6); }
  }

  // ================= main road, east: the house over the street =================
  {
    const X = 76, W = 0x9a8c74;
    for (const [a, b] of [[21.8, 22.5], [25.4, 26.3], [37.7, 38.6], [41.5, 42.2]]) { slab(M.plaster, W, X, 80.5, 0, 5.2, a, b); slab(M.stone, 0x86826f, X - 0.1, X, 0, 0.9, a, b); block(X, 80.5, a, b, 5); }
    slab(M.stone, 0x77746a, X - 0.15, 80.5, 4.7, 5.5, 21.8, 42.2);                                          // the beam that carries it
    slab(M.stone, 0x77746a, X, 80.5, 3.15, 4.72, 22.4, 25.5); slab(M.stone, 0x77746a, X, 80.5, 3.15, 4.72, 38.5, 41.6);
    if (WALKING) { // its underside, seen from the road below: cross beams, two runs of pipe and caged lamps, where it was one black ceiling
      for (let x = 76.3; x < 89; x += 1.55) { const y = x < 80.4 ? 4.7 : 5.18; slab(M.stone, 0x99958a, x - 0.11, x + 0.11, y - 0.2, y + 0.02, 22.5, 41.5); }
      for (const [z, c] of [[25.9, 0x6a7a70], [37.9, 0x7a6450]]) { K.rod(M.metal, c, [76, 4.42, z], [80.3, 4.42, z], 0.07); K.rod(M.metal, c, [80.3, 4.9, z], [89, 4.9, z], 0.07); K.rod(M.metal, c, [80.3, 4.42, z], [80.3, 4.9, z], 0.07); }
      for (const [x, y] of [[77.85, 4.7], [84.05, 5.18]]) for (const z of [27.4, 32, 36.6]) {
        K.box(M.metal, 0x2a3230, x, y - 0.04, z, 0.34, 0.08, 0.62); K.box(M.glow, C(0xffd090).multiplyScalar(1.25), x, y - 0.11, z, 0.2, 0.06, 0.46); for (const e of [-0.16, 0, 0.16]) K.box(M.metal, 0x1c2020, x, y - 0.15, z + e, 0.24, 0.02, 0.02);
        K.lamp(x, y - 0.55, z, 0xffc070, 1.1, 3.8); K.halo(x, y - 0.16, z, 1.1, 0xffc070, 0.28); K.pool(x, y - 0.215, z, 2.6, 3.4, 0xffb868, 0.16, 0, PI / 2); // and what it throws back up at the beams
      }
    }
    if (WALKING) { // the piers that carry it: posted bills, a down pipe, a banded foot, where each was one bare slab
      for (const [z, ry, n] of [[26.3, 0, 0], [37.7, PI, 4]]) { const out = ry ? -1 : 1;
        for (const [dx, y, w, h, i, rz] of [[0.75, 1.75, 0.5, 0.75, 0, 0.02], [1.32, 1.68, 0.5, 0.75, 1, -0.03], [1.9, 1.8, 0.46, 0.7, 2, 0.015], [3.15, 1.6, 0.52, 0.78, 3, -0.02], [3.3, 2.45, 0.4, 0.55, 5, 0.04], [1.05, 2.5, 0.36, 0.34, 9, -0.1]]) K.frame(76 + dx, z, ry, () => K.bill(i < 8 ? (i + n) % 8 : i, 0, y, 0.012, w, h, rz, i === 1 ? 0.04 : 0), 0);
        K.rod(M.metal, 0x46524e, [78.6, 0, z + out * 0.09], [78.6, 4.7, z + out * 0.09], 0.065); for (const y of [0.9, 2.2, 3.5]) slab(M.metal, 0x2a302e, 78.5, 78.7, y, y + 0.07, z + (out > 0 ? 0 : -0.17), z + (out > 0 ? 0.17 : 0));
      }
      for (const [a, b] of [[21.8, 22.5], [25.4, 26.3], [37.7, 38.6], [41.5, 42.2]]) { for (let k = 0; k < 6; k++) slab(M.matte, k % 2 ? 0x1c1f20 : 0xa8903c, X - 0.13, X - 0.1, k * 0.15, (k + 1) * 0.15, a + 0.04, b - 0.04);
        K.frame(X - 0.01, (a + b) / 2, -PI / 2, () => K.bill(a % 3 | 0, 0, 1.85, 0.012, Math.min(0.5, b - a - 0.14), 0.72, 0.02), 0); }
    }
    if (!WALKING) { // on foot crossing.js builds four houses of the facade kit here
    slab(M.plaster, W, X + 0.05, 90, 5.5, 18.5, 21.9, 42.1); slab(M.stone, 0x6a6a60, X - 0.4, 90, 18.5, 18.9, 21.6, 42.4);
    for (const y of [8.6, 11.7, 14.8]) slab(M.stone, 0x7a776a, X - 0.08, X + 0.1, y - 0.07, y + 0.07, 21.9, 42.1);
    K.frame(X + 0.02, 32, -PI / 2, () => windows(19.5, 7.0, 18, 2.4, 3.1, 1), 0);
    }
    if (!WALKING) K.frame(77.4, 32, -PI / 2, () => K.pic('street', PICS.street, 640, 300, 0, 2.4, 0, 11.6, 4.9, 0, { flat: 0x46544f }), 0);
    else { // on foot the road goes on: ground, kerbs and houses of crossing.js to x 110, the blocks of far-walk.js after that. Here: the underside of the houses, what carries it, lamps down both kerbs
      slab(M.stone, 0x6f6c62, 80.4, 89.2, 5.18, 5.5, 21.8, 42.2);
      for (const x of [84.6, 88.8]) { slab(M.stone, 0x77746a, x - 0.25, x + 0.25, 4.72, 5.2, 21.9, 42.1); for (const z of [25.6, 38.4]) { slab(M.plaster, W, x - 0.32, x + 0.32, 0.1, 4.75, z - 0.32, z + 0.32); slab(M.stone, 0x86826f, x - 0.38, x + 0.38, 0.1, 0.9, z - 0.38, z + 0.38); } }
      for (const z of [28.6, 35.4]) { K.bulb(86.6, 4.55, z, { i: 1.3, range: 5.5, halo: 1.2 }); K.pool(86.4, 0.03, z, 5, 4.4, 0xffb868, 0.2); }
      const LAMP = 0xdfe8dc; [[93, 1], [103, -1], [113, 1], [125, -1], [139, 1], [155, -1]].forEach(([x, s], i) => { // staggered, the far ones only a light in the haze
        const z = s > 0 ? 38.6 : 25.4, arm = -s * 1.7, k = 1 / (1 + i * 0.28); K.cyl(M.metal, 0x232a2a, x, 3.3, z, 0.07, 6.6); K.rod(M.metal, 0x232a2a, [x, 6.55, z], [x, 6.7, z + arm], 0.045);
        K.ball(M.glow, C(LAMP).multiplyScalar(1.7), x, 6.58, z + arm, 0.34, 0.12, 0.2); K.halo(x, 6.55, z + arm, 3.2, LAMP, 0.5 * k); if (i < 3) { K.streak(x, 6.5, z + arm, LAMP, 0.7, 0.5); K.lamp(x, 6.2, z + arm, LAMP, 1.2, 6); K.pool(x, 0.03, z + arm, 9, 6.5, LAMP, 0.16); }
      });
      K.frame(91.6, 23.3, -PI / 2, () => K.sign('押店', { x: 0, y: 4.5, z: 0, w: 1.0, h: 2.1, kind: 'neon', fg: '#ffd268', both: true, light: 0.6 }), 0); K.frame(97.5, 40.7, -PI / 2, () => K.sign('海景旅館', { x: 0, y: 5.0, z: 0, w: 1.05, h: 4.6, kind: 'neon', fg: '#6ad0e8', both: true, light: 0.8 }), 0);
      for (const [x, y, z, e] of [[91.6, 5.3, 23.3, 22], [97.5, 6.6, 40.7, 42]]) K.rod(M.metal, 0x22282a, [x, y, z], [x, y, e], 0.03);
      K.frame(93.4, 25.2, 0.06, () => { if (WALKING) for (const [u, y, z, r] of [[-0.62, 0.67, -0.02, 1.52], [-0.12, 0.67, 0.02, 1.66], [0.4, 0.67, 0, 1.5], [-0.36, 0.95, 0.03, 1.4], [0.16, 0.95, -0.03, 1.7]]) P.lying(u, y, z, 0.86, 0.24, u > 0.3 ? 0x9a8a66 : 0x7d6f52, r); else for (const [u, h] of [[-0.6, 0.3], [0, 0.42], [0.55, 0.3]]) K.ball(M.cloth, 0x8a7c5c, u, 0.72 + h * 0.4, 0, 0.36, 0.24, 0.4); K.box(M.matte, 0x5a4228, 0, 0.62, 0, 2.0, 0.1, 0.95); for (const e of [-1, 1]) { K.ring(M.metal, 0x1c1e1e, -0.1, 0.42, e * 0.54, 0.42); K.ring(M.metal, 0x1c1e1e, -0.1, 0.42, e * 0.54, 0.36); for (let i = 0; i < 4; i++) { const a = i * PI / 4; K.rod(M.matte, 0x6a4c2c, [-0.1 - Math.cos(a) * 0.4, 0.42 - Math.sin(a) * 0.4, e * 0.54], [-0.1 + Math.cos(a) * 0.4, 0.42 + Math.sin(a) * 0.4, e * 0.54], 0.016); } K.rod(M.matte, 0x5a4228, [0.9, 0.6, e * 0.4], [2.2, 0.2, e * 0.36], 0.03); } }); // a loaded handcart left at the kerb
      K.halo(150, 4, 32, 30, 0xc8b898, 0.05); // the glow of the town at the end of the street
    }
    for (const z of [26.32, 37.68]) K.frame(76.8, z, z < 32 ? 0 : PI, () => { K.sheet(M.plaster, 0xa8a290, 0, 2.3, 0, 1.5, 4.6, 0, 0, 0.5); K.box(M.glow, C(0xffc070).multiplyScalar(1.4), 0, 3.3, 0.06, 0.16, 0.3, 0.08); K.lamp(0, 3.2, 0.5, 0xffb860, 1.2, 4); K.streak(0, 3.2, 0.1, 0xffb060, 0.35, 0.6); }, 0);
    for (const z of [28.6, 32, 35.4]) { K.bulb(75.7, 4.4, z, { i: 1.3, range: 5, halo: 1.3 }); K.pool(74.6, 0.02, z, 4.4, 3.6, 0xffb868, 0.22); }
    K.frame(X, 32, -PI / 2, () => {
      if (WALKING) { // the tea house's name stands on its roof, the others' hang flat on the walls that face the street; lanterns along the verandah
        K.sign('永安酒樓', { x: -0.4, y: 11.35, z: 0.1, w: 5.2, h: 1.15, kind: 'neon', fg: '#ff7a50', light: 0.8 }); for (const u of [-2.6, -0.9, 0.9, 1.8]) K.rod(M.metal, 0x22282a, [u, 9.7, -0.1], [u, 11.9, 0], 0.035);
        K.sign('海景旅館', { x: -9.2, y: 13.6, z: 1.0, w: 1.05, h: 4.6, kind: 'neon', fg: '#6ad0e8', light: 0.8 }); for (const y of [11.6, 15.6]) K.rod(M.metal, 0x22282a, [-9.2, y, 0], [-9.2, y, 1.0], 0.03);
        K.sign('押店', { x: 8.9, y: 9.2, z: 0.3, w: 1.0, h: 2.1, kind: 'neon', fg: '#ffd268', light: 0.6 }); K.sign('南華茶莊', { x: 5.9, y: 6.0, z: 0.16, w: 3.6, h: 0.7, kind: 'box', fg: '#24443c', bg: '#e8d8a8', light: 0.4 });
        for (let u = -3.3; u < 2.6; u += 1.15) { K.ball(M.glow, C(0xe07a3a).multiplyScalar(0.9), u, 8.35, 0.72, 0.17, 0.15); for (const e of [-1, 1]) K.cyl(M.matte, 0x2a1810, u, 8.35 + e * 0.145, 0.72, 0.08, 0.04); K.rod(M.matte, 0x2a1810, [u, 8.5, 0.72], [u, 8.66, 0.72], 0.006); K.lamp(u, 8.35, 0.72, 0xe07a3a, 0.45, 3.6); K.halo(u, 8.35, 0.72, 0.9, 0xe07a3a, 0.2); } // tied fast at the top and the bottom: up here the wind would tear hanging ones
        K.wire([-3.4, 8.66, 0.72], [2.7, 8.66, 0.72], 0.06, 0.008); for (const u of [-3.4, -0.3, 2.7]) K.rod(M.metal, 0x22282a, [u, 8.9, 0], [u, 8.66, 0.74], 0.018);
      } else {
      K.sign('永安酒樓', { x: 0, y: 6.05, z: 0.3, w: 5.2, h: 1.0, kind: 'neon', fg: '#ff7a50', light: 1 }); for (const e of [-1, 1]) K.sign('海景旅館', { x: e * 6.4, y: 9.6, z: 0.75, w: 0.95, h: 4.4, ry: PI / 2, kind: 'neon', fg: e < 0 ? '#6ad0e8' : '#ffd268', both: true, light: 0.9 });
      for (const e of [-1, 1]) for (const y of [7.9, 11.3]) K.rod(M.metal, 0x22282a, [e * 6.4, y, 0], [e * 6.4, y, 0.8], 0.03);
      }
      K.sign('HEIGHT 14 FT', { x: 0, y: 5.1, z: 0.2, w: 1.9, h: 0.32, fg: '#1a1816', bg: '#d8c890', d: 0.04 });
    }, 0);
    // scaffolding and netting on the north third, standing off the wall above head height
    if (WALKING) K.frame(X - 0.05, 39.9, -PI / 2, () => { // on foot: on the plastered house, with the net hung inside the poles in strips, so that the bamboo is seen against it
      P.scaffold(0, 4.2, 3.4, 15.2, 0.95, 1.05, 1.6); for (const [u, y0, y1, w] of [[-1.05, 9.6, 14.3, 1.9], [1.0, 8.1, 13.4, 1.8], [0.9, 5.3, 7.2, 1.7]]) P.netting(u, y0, y1, w, 0.8, 0x34584c); for (const e of [-2, -0.7, 0.7, 2]) K.rod(M.matte, 0x9a8450, [e, 2.75, 0], [e, 3.5, 0.95], 0.04);
    }, 0); else K.frame(X - 0.05, 25.3, -PI / 2, () => { P.scaffold(0, 6.2, 3.4, 16.5, 0.8, 1.25, 1.7); P.netting(0.3, 8.4, 15.8, 5.2, 0.95); for (const e of [-3, -1, 1, 3]) K.rod(M.matte, 0x9a8450, [e, 2.75, 0], [e, 3.5, 0.8], 0.04); }, 0);

    // north pavement: it is up. Barriers with red lamps, a pit, a man in it, spoil, a tent lamp; hoarding behind
    K.frame(76.45, 24, -PI / 2, () => {
      P.barrier(-0.75, 0.0, 1.45, 0.05); P.barrier(0.75, 0.05, 1.4, -0.06); K.solid(0, 0, 1.55, 0.22, 1.1); for (const x of [-1.25, 0, 1.25]) P.stormLamp(x, 1.03, 0.0);
      K.sign('ROAD UP', { x: 0.0, y: 1.42, z: -0.05, w: 1.0, h: 0.42, fg: '#1a1816', bg: '#d8b850', d: 0.03 }); K.rod(M.matte, 0x6a5a40, [-0.35, 1.0, -0.05], [-0.35, 1.25, -0.05], 0.02); K.rod(M.matte, 0x6a5a40, [0.35, 1.0, -0.05], [0.35, 1.25, -0.05], 0.02);
      K.box(M.matte, 0x120e0a, 0.1, 0.012, -1.9, 1.9, 0.02, 1.9); for (const [x, z, w, d] of [[0.1, -0.92, 2.1, 0.12], [0.1, -2.88, 2.1, 0.12], [-0.9, -1.9, 0.12, 1.9], [1.1, -1.9, 0.12, 1.9]]) K.box(M.matte, 0x6a5438, x, 0.07, z, w, 0.12, d); // the pit, planked round
      for (let i = 0; i < 12; i++) K.ball(M.matte, C(0x5a4a38).multiplyScalar(0.7 + rnd() * 0.5), -1.05 + rnd() * 0.4, 0.1 + rnd() * 0.25, -1.1 - rnd() * 1.6, 0.2 + rnd() * 0.12, 0.16, 0.22);
      K.person(0.3, -1.7, 0.4, 'crouch', { coat: 0x7a6a50, pants: 0x2c2a26, hair: 0x1a1816, hat: 0xb09a60 }); K.person(0.95, -3.05, -0.3, 'stand', { coat: 0x5a5c50, pants: 0x2a2826, hair: 0x1a1816, hat: 0xb09a60 });
      K.rod(M.matte, 0x7a6444, [-0.6, 0.1, -2.9], [-1.1, 1.4, -3.6], 0.02); K.sheet(M.plaster, 0x7a8478, 0, 1.6, -3.95, 3.2, 3.2); P.posters(-1.0, 1.6, -3.93, 3); K.bulb(0.2, 2.6, -1.7, { i: 1.6, range: 5.5, halo: 1.4 }); K.wire([-1.4, 3.05, -1.2], [1.4, 3.05, -2.2], 0.25, 0.01); K.pool(0.1, 0.03, -1.2, 3.2, 4.5, 0xffc070, 0.35);
    });
    // south pavement: the market gate, shut; stalls under tarpaulins behind the lattice and a watchman
    K.frame(77.0, 40, -PI / 2, () => {
      P.lattice(0, 0, 2.9, 2.75, 0x44504a); K.solid(0, 0, 1.6, 0.12, 2.7); K.sign('MARKET CLOSED', { x: 0, y: 1.7, z: 0.06, w: 1.3, h: 0.4, fg: '#7e1d18', bg: '#e0d4b4', d: 0.02 }); K.sign('南華香油', { x: 0, y: 2.95, z: 0.12, w: 2.4, h: 0.4, kind: 'box', fg: '#24443c', bg: '#e8d8a8', light: 0.4 });
      for (const [x, z, c] of [[-0.85, -1.4, 0x3c5a58], [0.9, -1.9, 0x5a4a3c], [-0.7, -3.0, 0x4a5a44]]) { if (WALKING) { P.covered(x, z, 1.0, 0.9, c); continue; } K.box(M.matte, 0x4a3826, x, 0.45, z, 1.0, 0.9, 0.9); K.ball(M.cloth, c, x, 0.95, z, 0.62, 0.28, 0.55); K.box(M.cloth, c, x, 0.72, z, 1.08, 0.4, 0.98); }
      K.sheet(M.plaster, 0x8a8a78, 0, 1.6, -4.4, 3.0, 3.2); P.shutter(0, -4.35, 1.8, 2.3); K.bulb(0.2, 2.55, -2.2, { i: 1.5, range: 5 }); K.pool(0, 0.02, -1.8, 3, 4, 0xffb868, 0.3);
      P.stool(-1.1, 0.55, 0.42); K.person(-1.1, 0.55, 0.4, 'sit', { coat: 0x3c4a54, pants: 0x24262a, hair: 0x8a8886, h: 0.96 }, { seat: 0.44 }); P.stormLamp(-0.72, 0, 0.5, 0xffc070); K.solid(-1.0, 0.55, 0.42, 0.28, 1.1); P.basket(1.15, 0, 0.35, 0.24, 0.3); P.basket(1.15, 0.31, 0.35, 0.22, 0.28); K.solid(1.15, 0.35, 0.26, 0.24, 0.6);
    });
  }

  // ================= the tram gatehouses get a face =================
  for (const [x, ry] of [[-35.97, PI / 2], [75.97, -PI / 2]]) K.frame(x, 61, ry, () => {
    if (WALKING) { const c = ry > 0 ? 0.4 : -0.4, T = 4.3; // old limewash over brick on the faces beside and over the mouth, as on the long sides, damp below the gutters
      for (const [a, b, y0, y1] of [[-5, c - 1.9, 0, T], [c + 1.9, 5, 0, T], [-5, 5, T, 8]]) K.sheet(M.plaster, 0x8a9488, (a + b) / 2, (y0 + y1) / 2, 0.015, b - a, y1 - y0, 0, 0, 1.4);
      for (const [u, y, w, l, d, r] of [[-4.4, 7.8, 0.5, 6, 0.9, 0.2], [4.3, 7.8, 0.6, 7, 0.9, 0.1], [-3.6, 5.5, 0.7, 2.6, 0.8, 0.4], [3.6, 5.5, 0.7, 2.6, 0.8, 0.4], [1.6, 7.7, 0.4, 2.4, 0.7, 0]]) K.stain(u, y, 0.02, w, l, d, r); K.bare(-3.9, 1.2, 0.9, 1.1, 1); K.bare(3.8, 2.6, 0.8, 0.9, 0.8); K.bare(4.2, 0.6, 0.7, 0.8, 1); K.bare(-2.6, 7.0, 1.0, 0.6, 0.7); K.bare(-1.6, 4.95, 0.8, 0.5, 0.8); K.bare(2.9, 4.7, 0.7, 0.6, 0.9);
      for (const [u, y, w, l, d, r] of [[-2.2, 7.75, 1.5, 3.2, 0.75, 0.1], [2.9, 7.75, 1.7, 3.6, 0.8, 0.05], [-0.6, 7.75, 0.9, 2.2, 0.6, 0.2], [-3.0, 5.5, 0.35, 4.4, 1, 0.5], [4.35, 5.4, 0.35, 4.2, 0.9, 0.3], [c - 2.6, 3.1, 0.5, 2.6, 0.8, 0.6], [c + 2.6, 3.1, 0.5, 2.6, 0.8, 0.6], [-4.3, 1.9, 0.9, 1.9, 0.9, 0.1], [4.3, 1.9, 0.9, 1.9, 0.9, 0.1]]) K.stain(u, y, 0.02, w, l, d, r); // hours of rain, and years of it
      for (const e of [-1, 1]) { const a = c + e * 2.25, b = e * 4.98; K.sheet(M.plaster, 0x3c5248, (a + b) / 2, 1.22, 0.022, Math.abs(b - a), 1.06, 0, 0, 1.0); K.box(M.stone, 0x2c3a34, (a + b) / 2, 1.77, 0.03, Math.abs(b - a), 0.05, 0.03); } // green paint to the shoulder
      P.pipe(-4.45, 0, 7.75, 0.12, 0.06, 0x4a5650); P.pipe(ry > 0 ? 3.15 : -2.75, 1.9, 5.4, 0.08, 0.028, 0x5c4a38); K.rod(M.matte, 0x14181a, [-4.6, 5.1, 0.05], [c - 1.8, 4.98, 0.05], 0.012); K.rod(M.matte, 0x14181a, [c + 1.8, 5.02, 0.05], [4.6, 5.16, 0.05], 0.012); P.meters(ry > 0 ? 3.75 : -3.75, 2.35, 0.02);
      K.box(M.stone, 0x8a887c, (-5 + c - 1.9) / 2, 0.35, 0.05, c + 3.1, 0.7, 0.1); K.box(M.stone, 0x8a887c, (5 + c + 1.9) / 2, 0.35, 0.05, 3.1 - c, 0.7, 0.1); P.posters(ry > 0 ? 3.0 : -4.4, 1.75, 0.025, 3); }
    const m = ry > 0 ? 0.4 : -0.4;                                                                          // the mouth is centred on z 60.6
    for (const e of [-1, 1]) K.box(M.stone, 0xb0ac9e, m + e * 2.0, 2.1, 0.06, 0.36, 4.4, 0.26); K.box(M.stone, 0xb8b4a6, m, 4.42, 0.08, 4.5, 0.36, 0.3); K.box(M.stone, 0xa8a496, m, WALKING ? 4.6 : 4.7, 0.1, 0.5, WALKING ? 0.56 : 0.7, 0.34);
    for (const u of [-4.8, 4.8]) K.box(M.stone, 0x9a978a, u, 4, 0.05, 0.4, 8, 0.16); K.box(M.stone, 0xa8a496, 0, 7.9, 0.08, 10.2, 0.3, 0.4);
    K.sign('TRAMWAY', { x: m, y: 5.25, z: 0.08, w: 3.2, h: 0.5, fg: '#efe6cc', bg: '#24443c' }); K.pic('dial', PICS.dial, 160, 160, m, 6.85, 0.05, 1.2, 1.2, 0, { dim: 0.85, flat: 0xd8ccb0 }); K.ring(M.metal, 0x8a7a48, m, 6.85, 0.08, 0.6); K.lamp(m, 6.8, 0.6, 0xffe0b0, 0.5, 3);
    for (const e of [-1, 1]) { K.box(M.matte, 0x23282a, e * 3.6, 6.3, 0.04, 1.3, 1.5, 0.1); if (WALKING) { K.pic(`gate.office${e}`, gateOffice(e), 110, 130, e * 3.6, 6.3, 0.1, 1.1, 1.3, 0, { dim: 0.55, flat: 0x8a6030 }); K.box(M.matte, 0x23282a, e * 3.6, 6.52, 0.11, 1.1, 0.045, 0.03); K.box(M.stone, 0x77766a, e * 3.6, 5.5, 0.1, 1.56, 0.1, 0.24); K.box(M.stone, 0x77766a, e * 3.6, 7.12, 0.14, 1.6, 0.08, 0.34); } else K.plane(M.glow, C(0xe0b070).multiplyScalar(e < 0 ? 0.6 : 0.3), e * 3.6, 6.3, 0.1, 1.1, 1.3); K.box(M.matte, 0x23282a, e * 3.6, 6.3, 0.11, 0.05, 1.3, 0.03);
      K.box(M.metal, 0x2a3230, m + e * 2.55, 3.3, 0.14, 0.2, 0.36, 0.2); K.box(M.glow, C(0xffd090).multiplyScalar(1.5), m + e * 2.55, 3.28, 0.25, 0.13, 0.26, 0.02); K.lamp(m + e * 2.55, 3.3, WALKING ? 0.75 : 0.6, 0xffc070, WALKING ? 0.66 : 2.0, WALKING ? 3.9 : 5.5); K.halo(m + e * 2.55, 3.3, 0.3, 1.4, 0xffc070, WALKING ? 0.28 : 0.4); K.streak(m + e * 2.55, 3.3, 0.2, 0xffc070, 0.3, 0.6); K.pool(m + e * 2.55, 0.03, 1.2, 3, 3, 0xffb868, 0.25); K.pool(m + e * 2.55, 3.0, 0.04, 2.6, 3.4, 0xffc890, WALKING ? 0.1 : 0.2, 0, 0); }
    // its two long sides look onto the pavements
    for (const e of [-1, 1]) K.frame(e * 5.0, -5, e * PI / 2, () => { K.sheet(M.plaster, 0x8a9488, 0, 4, 0.02, 10, 8, 0, 0, 0.8); K.box(M.stone, 0x8a887c, 0, 0.35, 0.06, 10, 0.7, 0.1); for (const u of [-3.4, 0, 3.4]) { K.box(M.matte, 0x23282a, u, 5.6, 0.05, 1.3, 1.5, 0.08); K.plane(M.metal, 0x1a262c, u, 5.6, 0.1, 1.1, 1.3); } P.posters(-4.3, 1.75, 0.03, 4); P.posters(2.4, 1.8, 0.03, 3); P.pipe(-4.8, 0, 7.8, 0.1, 0.06); }, 0);
  }, 0);

  // ================= tram street, west: the night market, shut =================
  K.frame(-39.6, 73, PI / 2, () => { // spans z 66..80; local x = 73 - z
    for (const u of [-6.8, -2.4, 2.4, 6.8]) { K.box(M.stone, 0x9a4034, u, 2.4, -0.2, 0.5, 4.8, 0.5); K.box(M.stone, 0xa8a496, u, 0.25, -0.2, 0.7, 0.5, 0.7); }
    K.box(M.matte, 0x2c4a40, 0, 4.5, -0.2, 14.2, 0.5, 0.36); K.box(M.matte, 0x8a6a30, 0, 4.22, -0.2, 14.0, 0.08, 0.42); K.box(M.matte, 0x2c4a40, 0, 5.5, -0.2, 5.6, 0.3, 0.36);
    for (const [u, w, y] of [[0, 6.2, 6.0], [-4.7, 4.6, 5.0], [4.7, 4.6, 5.0]]) for (const s of [-1, 1]) for (let i = 0; i < Math.round(w / 0.3); i++) K.box(M.metal, i % 2 ? 0x2f5a4c : 0x3c6c5c, u - w / 2 + (i + 0.5) * 0.3 * (w / 0.3 / Math.round(w / 0.3)), y, -0.2 + s * 0.42, 0.28, 0.07, 1.0, 0, s * 0.5);  // tiled roofs
    for (const u of [-2.4, 2.4]) K.box(M.stone, 0x9a4034, u, 5.2, -0.2, 0.34, 1.2, 0.34);
    K.sign('海景大茶樓', { x: 0, y: 4.98, z: 0.05, w: 4.2, h: 0.72, kind: 'neon', fg: '#ffc850', light: 1.1 });
    for (const u of [-4.6, 4.6]) P.shutter(u, -0.2, 3.9, 3.2, 0x5a6a64); P.lattice(0, -0.2, 4.3, 3.4, 0x46524c); K.sign('MARKET CLOSED', { x: 0.8, y: 1.7, z: -0.12, w: 1.5, h: 0.42, fg: '#7e1d18', bg: '#e0d4b4', d: 0.02 });
    K.solid(0, -0.2, 7.0, 0.3, 4.5);
    for (const u of [-3.4, -1.7, 1.7, 3.4]) P.lantern(u, 3.75, 0.15, 0xe07a3a, 0.24); for (const u of [-5.9, 5.9]) P.lantern(u, 3.7, 0.15, 0xe07a3a, 0.24, 0.35);
    // beyond the lattice: an aisle of covered stalls and two forgotten bulbs
    for (let i = 0; i < 5; i++) for (const e of [-1, 1]) { const z = -1.9 - i * 1.9; if (WALKING) P.covered(e * 1.75, z, 1.0, 1.4, [0x3c5a58, 0x5a4a3c, 0x4a5a44, 0x6a5a48][(i + (e > 0)) % 4], 40); else { K.box(M.matte, 0x4a3826, e * 1.75, 0.45, z, 1.0, 0.9, 1.4); K.box(M.cloth, [0x3c5a58, 0x5a4a3c, 0x4a5a44, 0x6a5a48][(i + (e > 0)) % 4], e * 1.75, 0.95, z, 1.1, 0.3, 1.5); } P.canvasRoof(e * 2.1, 2.7, z, 1.5, 0.8, [0x7a3a2c, 0x3c5a50][i % 2], 0xa89c80, 0.2); }
    for (const z of [-2.6, -6.6]) { K.bulb(0, 2.9, z, { i: 1.4, range: 5.5 }); K.pool(0, 0.02, z, 4, 4, 0xffb868, 0.3); }
    K.sheet(M.plaster, 0x7a7c6c, 0, 2.2, -11.4, 14, 4.4, 0, 0, 1); K.pic('room1', PICS.room(4), 220, 440, 0.6, 1.1, -11.36, 0.9, 2.1, 0, { flat: 0xd89850 });
    P.crate(-5.6, 0, 0.55); P.crate(-4.9, 0, 0.5); P.crate(-5.3, 0.34, 0.5); P.basket(-4.2, 0, 0.5); K.solid(-5.0, 0.5, 1.1, 0.35, 0.8);
    P.bench(4.6, 0.55, 1.5); K.person(4.2, 0.55, 0.15, 'sit_talk', { coat: 0x5a5a4c, pants: 0x2a2826, hair: 0x7a7876 }, { seat: 0.44 }); K.person(5.0, 0.55, -0.3, 'smoke', { coat: 0x4a5660, pants: 0x26282c, hair: 0x1c1a18 }, { seat: 0.44 }); K.solid(4.6, 0.6, 0.85, 0.3, 1.1);
    K.person(-1.2, 1.3, 0.5, 'sweep', { coat: 0x6a6a5a, pants: 0x2c2a2a, hair: 0x5a5856, h: 0.95 }); P.pot(2.45, 0, 0.5, 0.18); P.pot(-2.45, 0, 0.5, 0.18);
  });
  // the narrow strip between the gatehouse and the houses, z 52..56, both ends: a locked yard door under a lamp
  for (const [x, ry, s] of [[-39.5, PI / 2, 0], [79.5, -PI / 2, 1]]) K.frame(x, 54, ry, () => {
    K.sheet(M.plaster, 0x8a8c7c, 0, 2.6, 0, 4.0, 5.2, 0, 0, 0.7); K.box(M.stone, 0x9a988a, 0, 5.25, 0, 4.0, 0.16, 0.5); K.solid(0, -0.1, 2.0, 0.12, 5);
    P.litDoor(-1.0, 0, { id: s ? 2 : 3, w: 1.0, c: 0xffb868 }); K.solid(-1.0, 0.22, 0.65, 0.24, 0.13); K.sign(s ? '安華旅館' : '永興押店', { x: -0.4, y: 3.35, z: 0.08, w: 2.2, h: 0.5, kind: 'box', fg: '#5a1a14', bg: '#e8d8ac', light: 0.5 }); P.window(1.35, 1.8, 0, 0.8, 0.9, { id: s, lit: 0.7 }); P.pot(1.3, 0, 0.35, 0.16); P.pot(0.85, 0, 0.3, 0.12); P.bicycle(1.6, 1.75, PI / 2 + 0.1); K.solid(1.6, 1.75, 0.26, 0.85, 1); P.ac(1.1, 4.3, 0);
  });

  // ================= tram street, east: the street dug up =================
  K.frame(77.2, 73, -PI / 2, () => { // local x = z - 73, +z back toward the walker
    for (let i = 0; i < 6; i++) { const u = -5.8 + i * 2.32; P.barrier(u, (i % 2) * 0.12, 2.1, (rnd() - 0.5) * 0.12); P.stormLamp(u - 0.6, 1.03, (i % 2) * 0.12); if (i % 2) P.stormLamp(u + 0.7, 1.03, 0.12); }
    K.solid(0, 0.05, 7.0, 0.28, 1.1);
    K.sign('ROAD UP', { x: -1.2, y: 1.5, z: -0.12, w: 1.3, h: 0.5, fg: '#1a1816', bg: '#d8b850', d: 0.03 }); K.sign('修理', { x: 1.0, y: 1.5, z: -0.1, w: 0.9, h: 0.5, fg: '#1a1816', bg: '#d8b850', d: 0.03 });
    // trench with shoring, a pipe laid in it, spoil heap, planks across
    K.box(M.matte, 0x0e0b08, 0, 0.014, -2.6, 11.5, 0.02, 1.5); for (const z of [-1.8, -3.4]) { K.box(M.matte, 0x6a5438, 0, 0.12, z, 11.6, 0.24, 0.08); for (let i = 0; i < 9; i++) K.box(M.matte, 0x7a6244, -5.6 + i * 1.4, 0.2, z, 0.12, 0.4, 0.14); } K.rod(M.metal, 0x5a5048, [-5.6, 0.14, -2.7], [5.6, 0.14, -2.7], 0.16); K.box(M.matte, 0x8a7450, 2.6, 0.27, -2.6, 0.6, 0.05, 2.2);
    for (let i = 0; i < 40; i++) { const a = rnd() * 7, r = rnd(); K.ball(M.matte, C(0x5a4a38).multiplyScalar(0.6 + rnd() * 0.6), -3.6 + Math.cos(a) * r * 1.6, 0.08 + (1 - r) * 0.75, -4.7 + Math.sin(a) * r * 0.7, 0.24 + rnd() * 0.16, 0.18, 0.24, a); }
    for (let i = 0; i < 5; i++) K.rod(M.metal, 0x6a6058, [3.4, 0.17 + (i > 2 ? 0.28 : 0), -4.4 - (i % 3) * 0.33 - (i > 2 ? 0.16 : 0)], [6.2, 0.17 + (i > 2 ? 0.28 : 0), -4.4 - (i % 3) * 0.33 - (i > 2 ? 0.16 : 0)], 0.16);
    K.rod(M.matte, 0x7a6444, [-2.4, 0.5, -4.5], [-2.1, 1.7, -4.2], 0.02);
    // brazier with the night shift round it
    K.cyl(M.metal, 0x3a2a20, 0.4, 0.3, -1.15, 0.22, 0.5); K.ball(M.glow, C(0xff7a28).multiplyScalar(1.4), 0.4, 0.56, -1.15, 0.18, 0.09); K.lamp(0.4, 0.8, -1.1, 0xff8a38, 1.8, 5); K.halo(0.4, 0.6, -1.1, 1.8, 0xff7a28, 0.4); K.streak(0.4, 0.6, -1.0, 0xff7a28, 0.4, 0.6); K.pool(0.4, 0.03, -1.1, 4, 3, 0xff8030, 0.4); K.steam(0.4, 0.7, -1.15, 5, 0.35, 1.6, 0x6a645c, 0.2);
    P.crate(-0.4, 0, -1.2, 0.5, 0.36, 0.4); K.person(-0.4, -1.2, PI / 2, 'sit_talk', { coat: 0x6a6450, pants: 0x2a2826, hair: 0x1a1816, hat: 0xb09a60 }, { seat: 0.38 }); P.crate(1.2, 0, -1.2, 0.5, 0.36, 0.4); K.person(1.2, -1.2, -PI / 2, 'sit', { coat: 0x4c5a58, pants: 0x2a2826, hair: 0x2a2826 }, { seat: 0.38 }); K.person(-3.0, -2.5, 0.3, 'crouch', { coat: 0x7a6a50, pants: 0x2c2a26, hair: 0x1a1816, hat: 0xb09a60 }); K.person(4.4, -1.2, -0.5, 'carry', { coat: 0x5a5c50, pants: 0x2a2826, hair: 0x1a1816, hat: 0xb09a60 }, { path: [[78.6, 74.6], [78.6, 79.0]] });
    for (const u of [-4.6, 0.2, 4.8]) { K.rod(M.matte, 0x6a5a40, [u, 0, -3.8], [u, 3.0, -3.8], 0.035); K.bulb(u, 2.85, -3.65, { i: 3.0, range: 6, halo: 1.2 }); K.pool(u, 0.03, 1.4, 5, 4.6, 0xffb868, 0.2); K.pool(u, 0.03, -2.8, 4.5, 4, 0xffc070, 0.32); } K.wire([-4.6, 3.0, -3.8], [0.2, 3.0, -3.8], 0.3); K.wire([0.2, 3.0, -3.8], [4.8, 3.0, -3.8], 0.3);
    // behind it a house being mended, caged in bamboo and green net, closing the view
    K.frame(0, -6.6, 0, () => { if (WALKING) { // two houses of the facade kit stand on this ground floor (crossing.js); the bamboo cages the lower one, its net in strips
      K.sheet(M.plaster, 0x8c8672, 0, 1.8, 0, 14.2, 3.6, 0, 0, 0.9); P.shutter(-4.2, 0, 3.0, 2.8); P.shutter(0, 0, 3.0, 2.8, 0x6c6a58); P.litDoor(3.2, 0, { id: 1, w: 1.0 }); P.posters(4.6, 1.6, 0, 4);
      P.scaffold(3.3, 7.0, 0, 11.4, 0.95); for (const [u, y0, y1, w] of [[1.2, 7.4, 11.2, 2.4], [4.4, 5.0, 9.4, 2.7]]) P.netting(u, y0, y1, w, 0.8, 0x34584c); K.sign('大平賣', { x: -3.6, y: 6.1, z: 1.0, w: 2.2, h: 0.62, kind: 'box', fg: '#7e1d18', bg: '#e8d8a8', light: 0.4 }); return; }
      K.sheet(M.plaster, 0x8c8672, 0, 6.5, 0, 14.2, 13, 0, 0, 0.9); windows(13, 4.6, 12.5, 2.4, 3.1, 1); P.shutter(-4.2, 0, 3.0, 2.8); P.shutter(0, 0, 3.0, 2.8, 0x6c6a58); P.litDoor(3.2, 0, { id: 1, w: 1.0 }); P.posters(4.6, 1.6, 0, 4); P.scaffold(0, 13.6, 0, 13.4, 0.75); P.netting(-2.2, 6.2, 12.6, 9.2, 0.9); K.box(M.stone, 0x5a5a52, 0, 13.1, -4, 14.4, 0.3, 8.6); K.box(M.plaster, 0x8c8672, 0, 6.4, -4.1, 14.2, 12.9, 8); });
  });
}
