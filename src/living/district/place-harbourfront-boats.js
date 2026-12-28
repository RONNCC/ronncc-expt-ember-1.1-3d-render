// Walking only: a sampan worth looking down into from the quay rail. Broad flat boat, square raised ends, lapped strakes, ribs
// and floorboards inside, a shelter of three overlapping mats on bamboo hoops, an oar over the stern, stove, baskets, washing,
// and someone at home. Drawn into the shared geometry of the place's sampans (instanced), bow at +x, waterline y 0.
export const BOAT_LAMPS = [[0.55, 1.0, 0.0, 3.0, 1.9, 0.95, 5], [0, 2.6, 2.6, 1.5, 1.0, 0.6, 7], [0, 2.6, -2.6, 1.5, 1.0, 0.6, 7], [-2.4, 2.4, 2.2, 1.0, 0.7, 0.42, 6], [-2.4, 2.4, -2.2, 1.0, 0.7, 0.42, 6]];
export function buildSampan(BO, M, C) {
  const L = 6.0, m = M.matte, N = 16;
  // half section at u -1..1: [x, half beam at the floor, half beam at the gunwale, floor y, gunwale y]
  const sec = (u) => { const e = Math.abs(u), k = 1 - 0.42 * e ** 2.6; return [u * L / 2 * (1 + 0.02 * e), 0.62 * k, 0.86 * k, -0.24 + 0.4 * e ** 3.2, 0.4 + (u < 0 ? 0.42 : 0.3) * u * u]; };
  const S = 5, STRAKE = [0x3a2c20, 0x5a432c, 0x664c30, 0x5c442c, 0x2f5a52];
  const at = (s, v, side, out = 0) => { const [x, a, b, y0, y1] = s, q = Math.sin(v * 1.57); return [x, y0 + (y1 - y0) * v, side * (a + (b - a) * q + 0.07 * Math.sin(v * 3.14) + out)]; };
  for (let i = 0; i < N; i++) { const A = sec(-1 + 2 * i / N), D = sec(-1 + 2 * (i + 1) / N);
    for (const s of [-1, 1]) for (let j = 0; j < S; j++) { const v0 = j / S, v1 = (j + 1) / S, p = [at(A, v0, s, 0.022), at(D, v0, s, 0.022), at(D, v1, s), at(A, v1, s)]; // each plank laps over the one below
      const f = [p[0], p[1], p[2], p[0], p[2], p[3]], r = [p[0], p[2], p[1], p[0], p[3], p[2]]; BO.tris(m, STRAKE[j], s > 0 ? f : r, 0.86 + 0.28 * ((i * 7 + j * 5) % 4 === 0)); if (v1 > 0.35) BO.tris(m, 0x7a5c3a, (s > 0 ? r : f).map(([x, y, z]) => [x, y, z - s * 0.03]), 0.8); }
    for (const s of [-1, 1]) { BO.bar(m, 0x8a6a42, at(A, 1.02, s, 0.0), at(D, 1.02, s, 0.0), 0.034); BO.bar(m, 0x2a4c46, at(A, 0.8, s, 0.03), at(D, 0.8, s, 0.03), 0.022); }
    const y = Math.max(A[3], D[3]) + 0.14, a = A[1] + 0.05, b = D[1] + 0.05; for (let k = 0; k < 4; k++) { const z = (w, q) => -w + 2 * w * q; const q0 = k / 4 + 0.012, q1 = (k + 1) / 4 - 0.012; BO.tris(m, 0x7a5f3e, [[A[0], y, z(a, q0)], [A[0], y, z(a, q1)], [D[0], y, z(b, q1)], [A[0], y, z(a, q0)], [D[0], y, z(b, q1)], [D[0], y, z(b, q0)]], 0.8 + 0.12 * ((k + (i >> 2)) % 3)); } }
  for (const e of [-1, 1]) { const s = sec(e), n = 4; for (let j = 0; j < n; j++) { const p = [at(s, j / n, -1), at(s, j / n, 1), at(s, (j + 1) / n, 1), at(s, (j + 1) / n, -1)]; for (const o of [0, 1]) BO.tris(m, j === n - 1 ? 0x2f5a52 : 0x5a432c, o ? [p[0], p[1], p[2], p[0], p[2], p[3]] : [p[0], p[2], p[1], p[0], p[3], p[2]]); } BO.add('box', m, 0x8a6a42, s[0], s[4] + 0.02, 0, 0.09, 0.07, s[2] * 2 + 0.1); }
  // foredeck and stern deck, thwarts, ribs
  for (const [u0, u1, col] of [[0.66, 0.98, 0x7a5f3e], [-0.98, -0.6, 0x6e5436]]) { const a = sec(u0), b = sec(u1), n = 7; for (let k = 0; k < n; k++) { const s = sec(u0 + (u1 - u0) * (k + 0.5) / n); BO.add('box', m, col, s[0], s[4] - 0.07, 0, Math.abs(b[0] - a[0]) / n - 0.012, 0.03, s[2] * 1.92, 0, 0, 0, 0.8 + 0.1 * (k % 3)); } }
  for (const u of [0.45, 0.62]) { const s = sec(u); BO.add('box', m, 0x8a6a42, s[0], s[4] - 0.12, 0, 0.2, 0.035, s[2] * 1.9); }
  for (let u = -0.5; u < 0.66; u += 0.16) { const s = sec(u); for (const q of [-1, 1]) BO.bar(m, 0x4a3826, at(s, 0.3, q, -0.05), at(s, 1, q, -0.035), 0.02); }
  // mats: three arched sheets, the middle one on top, woven in bands, on hoops
  const arch = (x0, x1, r, h, lift, cols) => { const K = 12, X = 3, P = (x, i) => { const a = Math.PI * i / K; return [x, 0.36 + lift + Math.sin(a) ** 0.8 * h, -Math.cos(a) * r]; };
    for (let j = 0; j < X; j++) for (let i = 0; i < K; i++) { const xa = x0 + (x1 - x0) * j / X, xb = x0 + (x1 - x0) * (j + 1) / X, p = [P(xa, i), P(xb, i), P(xb, i + 1), P(xa, i + 1)]; BO.tris(m, cols[(i + j) % 2], [p[0], p[1], p[2], p[0], p[2], p[3]]); }
    for (const x of [x0, x1]) for (let i = 0; i < K; i++) BO.bar(m, 0xa08850, P(x, i), P(x, i + 1), 0.018);
    for (const i of [3, 6, 9]) BO.bar(m, 0x8f7a48, P(x0 - 0.03, i), P(x1 + 0.03, i), 0.014); };
  arch(-1.35, -0.25, 0.8, 0.98, 0.0, [0x7a6a40, 0x6c5e38]); arch(0.05, 1.0, 0.8, 0.98, 0.0, [0x7a6a40, 0x6c5e38]); arch(-0.42, 0.22, 0.84, 1.03, 0.02, [0x857448, 0x766640]);
  // under the mats: bedding, a crate, the lantern on its hook
  BO.add('box', m, 0x5a6a74, -0.85, 0.12, -0.1, 0.9, 0.12, 0.9); BO.add('box', m, 0x8a4438, -1.05, 0.22, -0.1, 0.4, 0.1, 0.8); BO.add('box', m, C.woodPale, 0.55, 0.1, -0.42, 0.42, 0.28, 0.3);
  BO.bar(m, 0x15181a, [0.55, 1.34, 0], [0.55, 1.12, 0], 0.007); BO.add('cyl', m, 0x2a2f2c, 0.55, 1.12, 0, 0.13, 0.04, 0.13); BO.add('cyl', M.glow, 0xffc070, 0.55, 1.02, 0, 0.1, 0.15, 0.1, 0, 0, 0, 2.6); BO.add('cyl', m, 0x2a2f2c, 0.55, 0.93, 0, 0.13, 0.03, 0.13);
  // long oar on its post over the stern, boathook along the mats
  BO.bar(m, 0x9a7a4e, [-0.9, 1.52, 0.5], [-4.1, 0.16, 0.24], 0.032); BO.add('box', m, 0x9a7a4e, -4.0, 0.14, 0.25, 1.0, 0.03, 0.16, 0, 0, 0.4); BO.bar(m, 0x5a4630, [-2.7, 0.5, 0.36], [-2.7, 0.92, 0.36], 0.03);
  BO.bar(m, 0xa88c50, [-1.7, 1.3, -0.46], [2.4, 0.95, -0.5], 0.018);
  // stove and kettle on the foredeck, basket of fish, bucket, coil, tyres over the side
  BO.add('tub', m, 0x7a4630, 1.7, 0.4, -0.32, 0.34, 0.24, 0.34); BO.add('disc', M.glow, 0xff6a22, 1.7, 0.505, -0.32, 0.2, 0.2, 1, 0, -Math.PI / 2, 0, 0.9); BO.add('ball', m, 0x6a7072, 1.7, 0.6, -0.32, 0.24, 0.2, 0.24); BO.add('ring', m, 0x3a4042, 1.7, 0.71, -0.32, 0.16, 0.16, 0.2);
  BO.add('tub', m, C.basket, 2.25, 0.62, 0.2, 0.42, 0.22, 0.42); BO.add('disc', m, 0x9fb0b4, 2.25, 0.71, 0.2, 0.36, 0.36, 1, 0, -Math.PI / 2); BO.add('tub', m, 0x6a7476, -2.15, 0.62, -0.35, 0.28, 0.26, 0.28); for (const k of [0, 1, 2]) BO.add('ring', m, C.rope, -2.45, 0.6 + k * 0.035, 0.12 - k * 0.01, 0.38 - k * 0.03, 0.38 - k * 0.03, 0.5, 0, Math.PI / 2);
  for (const s of [-1, 1]) for (const x of [-1.6, 0.3, 1.75]) { BO.add('ring', m, 0x14171a, x, 0.12, s * 0.97, 0.46, 0.46, 1.3); BO.bar(m, C.rope, [x, 0.33, s * 0.95], [x, 0.44, s * 0.84], 0.01); }
  // washing on a pole at the stern
  BO.bar(m, 0xa88c50, [-1.55, 0.4, -0.7], [-1.55, 1.75, -0.7], 0.018); BO.bar(m, 0xa88c50, [-2.75, 0.6, -0.62], [-2.75, 1.7, -0.62], 0.018); BO.bar(m, 0x8f8a78, [-1.55, 1.7, -0.7], [-2.75, 1.65, -0.62], 0.007);
  for (const [x, w, h, c] of [[-1.8, 0.34, 0.42, 0x8a97a0], [-2.15, 0.2, 0.52, 0x3f5a66], [-2.5, 0.36, 0.4, 0xb9ab86]]) BO.add('box', m, c, x, 1.67 - h / 2, -0.665, w, h, 0.018, 0.06);
  // the boat's owner on the thwart, minding the stove: seated, knees up, hat
  const x = 1.32, y = 0.5, coat = 0x4a5a60, leg = 0x22272b, skin = 0xa87a58;
  BO.add('cylF', m, coat, x, y + 0.27, 0.12, 0.36, 0.44, 0.27, 0, 0, -0.16); BO.add('ball', m, coat, x + 0.04, y + 0.47, 0.12, 0.3, 0.2, 0.44); BO.add('ball', m, leg, x + 0.02, y + 0.06, 0.12, 0.38, 0.22, 0.4);
  for (const s of [-1, 1]) { BO.bar(m, leg, [x + 0.05, y + 0.07, 0.12 + s * 0.1], [x + 0.42, y + 0.16, 0.12 + s * 0.13], 0.07); BO.bar(m, leg, [x + 0.42, y + 0.16, 0.12 + s * 0.13], [x + 0.46, y - 0.2, 0.12 + s * 0.12], 0.05); BO.bar(m, coat, [x + 0.05, y + 0.46, 0.12 + s * 0.2], [x + 0.2, y + 0.24, 0.12 + s * 0.24], 0.045); BO.bar(m, skin, [x + 0.2, y + 0.24, 0.12 + s * 0.24], [x + 0.4, y + 0.24, 0.12 + s * 0.06], 0.034); }
  BO.add('cylS', m, skin, x + 0.06, y + 0.58, 0.12, 0.1, 0.12, 0.1); BO.add('ball', m, skin, x + 0.1, y + 0.7, 0.12, 0.19, 0.24, 0.17); BO.add('cone', m, 0xb09a62, x + 0.09, y + 0.83, 0.12, 0.52, 0.15, 0.52); BO.add('ring', m, 0x8f7a48, x + 0.09, y + 0.76, 0.12, 0.5, 0.5, 0.12, 0, Math.PI / 2);
}
