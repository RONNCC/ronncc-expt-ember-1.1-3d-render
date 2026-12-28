// Mesh writer for facades.js: every part of a street front is written in the local frame of its wall
// (u along the wall to the viewer's right, y up, d out of the wall) and merged into one indexed mesh per material,
// with a colour per vertex. So a whole street costs one draw call per material and region.

import { SHADED } from './walking.js';

export function meshWriter(THREE) {
  const buckets = new Map();
  let F = { x: 0, z: 0, nx: 0, nz: 1 }, region = '', soft = null; // soft: how far cloth being written may move, (u, y, d) -> `sway` of actors/cloth-wind.js
  const tmp = new THREE.Color();
  const memo = new Map();
  // hex (sRGB) -> linear rgb, times k
  const C = (hex, k = 1) => {
    let c = memo.get(hex);
    if (!c) { tmp.set(hex); memo.set(hex, c = [tmp.r, tmp.g, tmp.b]); }
    return k === 1 ? c : [c[0] * k, c[1] * k, c[2] * k];
  };
  const bucket = (mat) => {
    const key = `${region}|${mat.name}`;
    let b = buckets.get(key);
    if (!b) buckets.set(key, b = { mat, region, p: [], n: [], t: [], c: [], i: [], w: SHADED && /cloth/.test(mat.name) ? [] : null });
    return b;
  };
  // vertex: local position, local normal, colour, uv; `sh` is an optional light function (p, n) -> rgb factor
  function vert(b, u, y, d, a, m, e, col, s, t, sh) {
    const { x, z, nx, nz } = F;
    b.p.push(x + u * nz + d * nx, y, z - u * nx + d * nz);
    b.n.push(a * nz + e * nx, m, -a * nx + e * nz);
    b.t.push(s, t); if (b.w) b.w.push(soft ? soft(u, y, d) : 0);
    if (sh) { const l = sh(u, y, d, a, m, e); b.c.push(col[0] * l[0], col[1] * l[1], col[2] * l[2]); } else b.c.push(col[0], col[1], col[2]);
    return b.p.length / 3 - 1;
  }
  const UV0 = [[0, 0], [1, 0], [1, 1], [0, 1]];
  // four corners counter-clockwise seen from outside. o: {uv, cols (one per corner), sh, metres (uv = wall metres), div: [nu, nv]}
  function quad(mat, p0, p1, p2, p3, col, o = {}) {
    const b = bucket(mat);
    const ax = p1[0] - p0[0], ay = p1[1] - p0[1], az = p1[2] - p0[2], bx = p3[0] - p0[0], by = p3[1] - p0[1], bz = p3[2] - p0[2];
    let n0 = ay * bz - az * by, n1 = az * bx - ax * bz, n2 = ax * by - ay * bx;
    const l = Math.hypot(n0, n1, n2) || 1; n0 /= l; n1 /= l; n2 /= l;
    const [du, dv] = o.div || [1, 1], uv = o.uv || UV0, P = [p0, p1, p2, p3], base = b.p.length / 3;
    const cols = o.cols || [col, col, col, col];
    for (let j = 0; j <= dv; j++) for (let i = 0; i <= du; i++) {
      const s = i / du, t = j / dv, w = [(1 - s) * (1 - t), s * (1 - t), s * t, (1 - s) * t];
      const mix = (k, L) => w[0] * L[0][k] + w[1] * L[1][k] + w[2] * L[2][k] + w[3] * L[3][k];
      const u = mix(0, P), y = mix(1, P), d = mix(2, P);
      let c = o.cols ? [mix(0, cols), mix(1, cols), mix(2, cols)] : col;
      if (o.ao) { const e = Math.min(1, 0.55 + 1.1 * Math.min(s, 1 - s, t, 1 - t)); c = [c[0] * e, c[1] * e, c[2] * e]; } // darker into the corners
      vert(b, u, y, d, n0, n1, n2, c, o.metres ? u + F.x + F.z : mix(0, uv), o.metres ? y : mix(1, uv), o.sh);
    }
    for (let j = 0; j < dv; j++) for (let i = 0; i < du; i++) {
      const q = base + j * (du + 1) + i, r = q + du + 1;
      b.i.push(q, q + 1, r + 1, q, r + 1, r);
    }
  }
  // Box centred at (u, y, d). o: {ch: chamfer of the front edges, back: also the wall side, ry: turn in plan, rz: turn in the
  // wall plane, rx: tilt, sh, metres, front: false leaves the front open, only: 'f' front face only, nb: no
  // underside, for things that stand on something}
  function box(mat, u, y, d, w, h, t, col, o = {}) {
    const W = w / 2, H = h / 2, T = t / 2, ch = Math.min(o.ch || 0, W * 0.6, H * 0.6, t * 0.6);
    const cy = Math.cos(o.ry || 0), sy = Math.sin(o.ry || 0), cz = Math.cos(o.rz || 0), sz = Math.sin(o.rz || 0), cx = Math.cos(o.rx || 0), sx = Math.sin(o.rx || 0);
    const plain = !o.ry && !o.rz && !o.rx;
    const P = (a, b, c) => {
      if (plain) return [u + a, y + b, d + c];
      let A = a * cz - b * sz, B = a * sz + b * cz, D = c;
      [B, D] = [B * cx - D * sx, B * sx + D * cx];
      [A, D] = [A * cy + D * sy, -A * sy + D * cy];
      return [u + A, y + B, d + D];
    };
    const q = (a, b, c, e) => quad(mat, P(...a), P(...b), P(...c), P(...e), col, o);
    const I = W - ch, J = H - ch, K = T - ch;
    if (o.front !== false) q([-I, -J, T], [I, -J, T], [I, J, T], [-I, J, T]);
    if (o.only === 'f') return;
    q([W, -H, K], [W, -H, -T], [W, H, -T], [W, H, K]);
    q([-W, -H, -T], [-W, -H, K], [-W, H, K], [-W, H, -T]);
    q([-W, H, K], [W, H, K], [W, H, -T], [-W, H, -T]);
    if (!o.nb) q([-W, -H, -T], [W, -H, -T], [W, -H, K], [-W, -H, K]);
    if (o.back) q([W, -H, -T], [-W, -H, -T], [-W, H, -T], [W, H, -T]);
    if (ch) {
      q([I, -J, T], [W, -H, K], [W, H, K], [I, J, T]); q([-W, -H, K], [-I, -J, T], [-I, J, T], [-W, H, K]);
      q([-I, J, T], [I, J, T], [W, H, K], [-W, H, K]); q([-W, -H, K], [W, -H, K], [I, -J, T], [-I, -J, T]);
    }
  }
  // Round bar along a polyline of local points, smooth normals. seg 3 for thin bars, 6 to 8 for pipes.
  function tube(mat, pts, r, seg, col, sh) {
    const b = bucket(mat), n = pts.length, base = b.p.length / 3;
    let px = 0, py = 0, pz = 0;
    for (let k = 0; k < n; k++) {
      const a = pts[Math.max(0, k - 1)], c = pts[Math.min(n - 1, k + 1)];
      let tx = c[0] - a[0], ty = c[1] - a[1], tz = c[2] - a[2]; const l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
      if (!k) { if (Math.abs(ty) < 0.9) { px = -tz; py = 0; pz = tx; } else { px = 1; py = 0; pz = 0; } }
      const dt = px * tx + py * ty + pz * tz; px -= dt * tx; py -= dt * ty; pz -= dt * tz;
      const m = Math.hypot(px, py, pz) || 1; px /= m; py /= m; pz /= m;
      const qx = ty * pz - tz * py, qy = tz * px - tx * pz, qz = tx * py - ty * px;
      const R = Array.isArray(r) ? r[k] : r;
      for (let i = 0; i <= seg; i++) {
        const g = (i / seg) * Math.PI * 2, cg = Math.cos(g), sg = Math.sin(g);
        const nx = px * cg + qx * sg, ny = py * cg + qy * sg, nz = pz * cg + qz * sg;
        vert(b, pts[k][0] + nx * R, pts[k][1] + ny * R, pts[k][2] + nz * R, nx, ny, nz, col, i / seg, k, sh);
      }
    }
    for (let k = 0; k < n - 1; k++) for (let i = 0; i < seg; i++) {
      const q = base + k * (seg + 1) + i, s = q + seg + 1;
      b.i.push(q, q + 1, s + 1, q, s + 1, s);
    }
  }
  // Turned shape about a vertical axis: profile [[radius, height], ...] from the bottom up.
  function lathe(mat, u, y, d, prof, seg, col, sh) {
    const b = bucket(mat), base = b.p.length / 3, n = prof.length;
    for (let k = 0; k < n; k++) {
      const a = prof[Math.max(0, k - 1)], c = prof[Math.min(n - 1, k + 1)];
      let nr = c[1] - a[1], ny = a[0] - c[0]; const l = Math.hypot(nr, ny) || 1; nr /= l; ny /= l;
      const kc = prof[k][2] || col;
      for (let i = 0; i <= seg; i++) {
        const g = (i / seg) * Math.PI * 2, s = Math.sin(g), e = Math.cos(g);
        vert(b, u + s * prof[k][0], y + prof[k][1], d + e * prof[k][0], s * nr, ny, e * nr, kc, i / seg, k / (n - 1), sh);
      }
    }
    for (let k = 0; k < n - 1; k++) for (let i = 0; i < seg; i++) {
      const q = base + k * (seg + 1) + i, s = q + seg + 1;
      b.i.push(q, q + 1, s + 1, q, s + 1, s);
    }
  }
  // Sheet from a function (s, t in 0..1) -> local point, normals from the sheet itself. Cloth, corrugated iron.
  function sheet(mat, nu, nv, fn, colFn, o = {}) {
    const b = bucket(mat), base = b.p.length / 3, e = 1e-3;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const s = i / nu, t = j / nv, p = fn(s, t), a = fn(s + e, t), c = fn(s, t + e);
      const ax = a[0] - p[0], ay = a[1] - p[1], az = a[2] - p[2], bx = c[0] - p[0], by = c[1] - p[1], bz = c[2] - p[2];
      let n0 = ay * bz - az * by, n1 = az * bx - ax * bz, n2 = ax * by - ay * bx; const l = Math.hypot(n0, n1, n2) || 1;
      vert(b, p[0], p[1], p[2], n0 / l, n1 / l, n2 / l, typeof colFn === 'function' ? colFn(s, t) : colFn, s, t, o.sh);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const q = base + j * (nu + 1) + i, r = q + nu + 1;
      b.i.push(q, q + 1, r + 1, q, r + 1, r);
    }
  }
  function flush(parent, prefix) {
    let tris = 0;
    for (const { mat, region: rg, p, n, t, c, i, w } of buckets.values()) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3));
      g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n), 3));
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(t), 2));
      g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(c), 3));
      if (w) g.setAttribute('sway', new THREE.BufferAttribute(new Float32Array(w), 1));
      g.setIndex(new THREE.BufferAttribute(p.length / 3 > 65535 ? new Uint32Array(i) : new Uint16Array(i), 1));
      g.computeBoundingSphere(); g.computeBoundingBox();
      const m = new THREE.Mesh(g, mat); m.name = `${prefix}.${rg}.${mat.name}`;
      m.matrixAutoUpdate = false; m.updateMatrix(); parent.add(m); tris += i.length / 3;
    }
    const calls = buckets.size; buckets.clear();
    return { tris, calls };
  }
  return { C, quad, box, tube, lathe, sheet, flush,
    frame: (f) => { F = f; }, getFrame: () => F, region: (r) => { region = r; }, soft: (f) => { soft = f; } };
}
