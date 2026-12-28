// Walking only: what makes the far shore shine for someone at the rail: warm lamps along the whole waterfront, neon on the fronts
// behind them, sheets of mist between the rows of houses, warning lights on the towers and a lit ferris wheel. Three draw calls.
// Everything that shines is also written down along the shore (low: lamps and signs, high: lit fronts), for the water to mirror
// (harbour-water-walk.js), so every column on the harbour hangs under a light that is there.
import { rng32 } from './city.js';
import { fbm } from './sky.js';
import { Q } from '../quality.js';

const NEON = [[1.0, 0.30, 0.12], [0.16, 0.85, 0.72], [1.0, 0.62, 0.18], [0.30, 0.62, 1.0], [1.0, 0.24, 0.40], [0.45, 1.0, 0.50], [1.0, 0.85, 0.60]];
// Big neon on the roofs of the first rows, large enough to be read from the other side: [where along the shore, words, letters, lines above and below]. Invented names.
const NAMES = [[-262, 'LIN HEUNG', '#ff3a1c', '#ff8a2a'], [-130, '海國', '#1fd8c0', '#1f6fff'], [-30, 'WING TAI', '#ff8a1c', '#ff3a1c'], [74, '大安', '#ff2448', '#ffb04a'], [176, 'HOI ON', '#3f8cff', '#1fd8c0'], [296, '廣生', '#ffb43a', '#2fc86a']];
const MIST = [[-443, 0, 13, 0.26], [-457, 0, 24, 0.40], [-475, 0, 36, 0.48], [-503, 0, 48, 0.50], [-540, 0, 58, 0.46], [-594, 6, 70, 0.44], [-645, 18, 84, 0.34], [-695, 34, 104, 0.34], [-755, 52, 124, 0.36], [-842, 24, 150, 0.42], [-985, 40, 190, 0.44], [-1290, 60, 270, 0.50]]; // z, foot, top, how thick
const X0 = -660, WIDTH = 1400, N = 2048;

export function cityNight(THREE, group, { faces, supertall, braced, seed, shoreZ, wheel, time, walls }) {
  const rng = rng32(seed + 577), low = new Float32Array(N * 3), high = new Float32Array(N * 3);
  const note = (row, x, w, rgb, k) => { const a = Math.max(0, Math.floor((x - w / 2 - X0) / WIDTH * N)), b = Math.min(N - 1, Math.max(a, Math.floor((x + w / 2 - X0) / WIDTH * N))); for (let i = a; i <= b; i++) for (let c = 0; c < 3; c++) row[i * 3 + c] += rgb[c] * k; };
  // ---------- points of light: [x, y, z, size m, r, g, b, blink (0 steady, > 0 seconds between flashes, -1 turns with the wheel, -2 only the haze round a sign)] ----------
  const pts = [], point = (x, y, z, s, [r, g, b], k, blink = 0) => pts.push([x, y, z, s, r * k, g * k, b * k, blink]);
  const WARM = [1.0, 0.60, 0.26], PALE = [1.0, 0.86, 0.66], COOL = [0.72, 0.90, 1.0];
  for (let x = -620; x < 700; x += 8 + rng() * 5) { // promenade lamps, in groups of the same kind
    const kind = fbm(x * 0.013, 3, 41, 2), c = kind > 0.62 ? COOL : rng() < 0.75 ? WARM : PALE, k = 0.25 + 1.15 * rng() ** 1.6;
    point(x, 5.2, shoreZ + 0.6, 5.0, c, k); note(low, x, 1.4, c, 0.75 * k * k);
  }
  for (let x = -600; x < 690; x += 26 + rng() * 50) { const c = rng() < 0.7 ? WARM : COOL; point(x, 8 + 5 * rng(), shoreZ + 0.4, 11, c, 1.1); note(low, x, 2.4, c, 1.7); } // piers and yards: a floodlight
  // ---------- neon and lit boards on the first two rows ----------
  const P = [], C = [], I = [];
  const board = (x, y, z, w, h, rgb, k) => { const o = P.length / 3; P.push(x - w / 2, y - h / 2, z, x + w / 2, y - h / 2, z, x + w / 2, y + h / 2, z, x - w / 2, y + h / 2, z); for (let i = 0; i < 4; i++) C.push(rgb[0] * k, rgb[1] * k, rgb[2] * k); I.push(o, o + 1, o + 2, o, o + 2, o + 3); };
  for (const [x, w, z, base, h] of faces) {
    if (z < -466) continue; const cx = x + w / 2, front = z + 0.35, r = rng();
    note(high, cx, w, [1.0, 0.74, 0.46], 0.10 + 0.012 * h);
    if (z > -452) { const c = rng() < 0.7 ? [1, 0.68, 0.36] : [0.85, 0.95, 0.9], k = 2.6 + 2.6 * rng(); for (let u = x + 1.2; u < x + w - 1; u += 2.6) if (rng() < 0.75) board(u, base + 2.1, front, 1.9, 1.9, c, k * (0.6 + 0.6 * rng())); note(low, cx, w * 0.8, c, 0.022 * k); } // open shops at the foot
    if (r < 0.40) { // a name along the parapet, letter by letter
      const c = NEON[Math.floor(rng() * NEON.length)], n = 3 + Math.floor(rng() * 4), s = Math.min(3.6, (w - 1) / n / 1.25), y = base + h + s * 0.8; if (s < 1) continue;
      for (let i = 0; i < n; i++) { const u = cx + (i - (n - 1) / 2) * s * 1.25; board(u, y + s * 0.32, front, s * 0.9, s * 0.2, c, 11); board(u, y - s * 0.34, front, s * 0.9, s * 0.18, c, 11); board(u - s * 0.28 * (i % 2 ? 1 : -1), y, front, s * 0.2, s * 0.95, c, 11); }
      note(low, cx, n * s, c, rng() < 0.4 ? 0.35 : 0.08); point(cx, y, front + 0.3, 9 + n * s * 1.1, c, 0.11, -2);
    } else if (r < 0.62) { // an upright sign down one corner
      const c = NEON[Math.floor(rng() * NEON.length)], n = 3 + Math.floor(rng() * 3), s = Math.min(3.2, h * 0.6 / n), u = x + (rng() < 0.5 ? 1.8 : w - 1.8), top = base + h * 0.92; if (s < 1) continue;
      for (let i = 0; i < n; i++) { const y = top - (i + 0.5) * s * 1.2; board(u, y + s * 0.3, front, s * 0.85, s * 0.2, c, 10); board(u, y - s * 0.3, front, s * 0.85, s * 0.2, c, 10); board(u + s * 0.1 * (i % 2 ? 1 : -1), y, front, s * 0.22, s * 0.85, c, 10); }
      note(low, u, 2.2, c, rng() < 0.4 ? 0.55 : 0.12); point(u, top - n * s * 0.6, front + 0.3, 9 + n * s * 0.9, c, 0.11, -2);
    }
  }
  // ---------- the names on the roofs: one picture for all, one draw call ----------
  const roofs = faces.filter(([, w, z, , h]) => z > -470 && w > 12 && h > 14), CW = 1024, RH = 160, used = new Set(), np = [], nu = [], ni = [], rowsAt = [];
  const taken = []; NAMES.forEach(([at, word, ink], i) => {
    const f = roofs.filter((q) => !used.has(q) && taken.every((t) => Math.abs(q[0] + q[1] / 2 - t) > 76) && Math.abs(q[0] + q[1] / 2 - wheel.at[0]) > wheel.r + 24).sort((a, b) => Math.abs(a[0] + a[1] / 2 - at) - Math.abs(b[0] + b[1] / 2 - at))[0]; if (!f) return; used.add(f); taken.push(f[0] + f[1] / 2);
    const [x, w, z, base, h] = f, H = 12.5, len = H * (word.length < 4 ? 0.95 : 0.6) * word.length, W = H * CW / RH, cx = x + w / 2, y0 = base + h + 1.2, o = np.length / 3; // letters stand on a scaffold over the parapet
    np.push(cx - W / 2, y0, z + 0.6, cx + W / 2, y0, z + 0.6, cx + W / 2, y0 + H, z + 0.6, cx - W / 2, y0 + H, z + 0.6); const v0 = 1 - (i + 1) / 6, v1 = 1 - i / 6; nu.push(0, v0, 1, v0, 1, v1, 0, v1); ni.push(o, o + 1, o + 2, o, o + 2, o + 3); rowsAt.push(i);
    const c = new THREE.Color(ink); note(low, cx, Math.min(len, 60), [c.r, c.g, c.b], 0.26); point(cx, y0 + H / 2, z + 0.9, 40, [c.r, c.g, c.b], 0.045, -2);
  });
  if (typeof document !== 'undefined' && np.length) {
    const cv = document.createElement('canvas'); cv.width = CW; cv.height = RH * 6; const c = cv.getContext('2d'), tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8;
    const paint = () => { c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#000'; c.fillRect(0, 0, CW, RH * 6); c.textBaseline = 'middle'; c.lineJoin = 'round';
      for (const i of rowsAt) { const [, word, ink, edge] = NAMES[i], y = i * RH + RH / 2, zh = word.length < 4; c.textAlign = 'center';
        c.font = zh ? '700 118px "WingKeeSign","Noto Sans CJK HK","Noto Sans CJK TC","PingFang HK",sans-serif' : '700 124px Arial,"Liberation Sans","DejaVu Sans",sans-serif'; const wide = c.measureText(word).width;
        c.shadowColor = ink; c.shadowBlur = 9; c.fillStyle = ink; c.fillText(word, CW / 2, y + 3); c.shadowBlur = 0; c.lineWidth = 3; c.globalAlpha = 0.35; c.strokeStyle = '#fff'; c.strokeText(word, CW / 2, y + 3); c.globalAlpha = 1;
        c.fillStyle = edge; for (const q of [5, RH - 11]) c.fillRect(CW / 2 - wide / 2 - 14, y - RH / 2 + q, wide + 28, 6); }
      tx.needsUpdate = true; };
    paint(); document.fonts?.load?.('700 60px "WingKeeSign"', '海').then(paint, () => {}); document.fonts?.ready?.then?.(paint);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(np, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(nu, 2)); g.setIndex(ni); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ name: 'city.names.walk', map: tx, color: new THREE.Color(0.95, 0.95, 0.95), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); m.name = 'city.names.walk'; m.matrixAutoUpdate = false; m.userData.moving = true; m.renderOrder = 2; group.add(m);
  }

  // ---------- towers: red lamps that flash; the wheel: a red ring of tubes ----------
  const RED = [1.0, 0.10, 0.05]; point(supertall[0], supertall[1] + 9, supertall[2], 9, RED, 2.4, 1.9); point(braced[0] + 3, braced[1] + 15, braced[2] - 8, 8, RED, 2.2, 2.6);
  for (const [px, y, z, s] of [[-250, 78, -520, 3.1], [180, 74, -520, 2.3], [330, 80, -548, 2.8], [-60, 66, -500, 2.2]]) point(px, y, z, 6, RED, 1.4, s);
  const [wx, wy, wz] = wheel.at; for (let i = 0; i < 132; i++) { const a = i / 132 * 2 * Math.PI; point(wx + Math.cos(a) * wheel.r, wy + Math.sin(a) * wheel.r, wz + 0.8, 2.6, [1.0, 0.16, 0.09], 1.0, -1); } // one red ring
  point(wx, wy, wz + 1.2, 5, [1.0, 0.3, 0.16], 0.7); note(low, wx, 24, [1.0, 0.36, 0.18], 0.35);
  for (const [t, w, c] of [[supertall, 40, [0.7, 0.88, 1]], [braced, 34, [0.65, 0.85, 1]]]) note(high, t[0], w, c, 0.75);

  const own = (o, name) => { o.name = name; o.matrixAutoUpdate = false; o.userData.moving = true; group.add(o); return o; }; // moving: walk-merge.js leaves it in one piece
  const lights = new THREE.BufferGeometry(), put = (k, s, at) => lights.setAttribute(k, new THREE.Float32BufferAttribute(pts.flatMap((p) => p.slice(at, at + s)), s));
  put('position', 3, 0); put('aSize', 1, 3); put('color', 3, 4); put('aBlink', 1, 7); lights.computeBoundingSphere();
  const glow = new THREE.PointsMaterial({ name: 'city.lamps.walk', vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, sizeAttenuation: true });
  glow.onBeforeCompile = (s) => {
    s.uniforms.uT = time;
    s.vertexShader = s.vertexShader.replace('uniform float size;', `attribute float aSize, aBlink; uniform float uT; varying float vCore; const vec2 WHEEL = vec2(${wx.toFixed(3)}, ${wy.toFixed(3)});`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vCore = aBlink < -1.5 ? 0.0 : 1.0; if (aBlink < 0.0 && aBlink > -1.5) { float a = uT * 0.05, c = cos(a), n = sin(a); vec2 d = transformed.xy - WHEEL; transformed.xy = WHEEL + vec2(d.x * c - d.y * n, d.x * n + d.y * c); }')
      .replace('gl_PointSize = size;', 'gl_PointSize = aSize * projectionMatrix[1][1]; if (aBlink > 0.0) { float f = fract(uT / aBlink + position.x * 0.37); vColor.rgb *= 0.12 + smoothstep(0.0, 0.05, f) * (1.0 - smoothstep(0.16, 0.42, f)); }')
      .replace('#include <logdepthbuf_vertex>', '{ float px = max(gl_PointSize, 3.0); vColor.rgb *= min(1.0, gl_PointSize / 3.0); gl_PointSize = px; }\n#include <logdepthbuf_vertex>');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vCore;').replace('#include <map_particle_fragment>', 'float r = min(1.0, length(gl_PointCoord - 0.5) * 2.0); diffuseColor.rgb *= (1.0 - r) * (1.0 - r) * (0.30 + 2.6 * vCore * exp(-r * r * 26.0));');
  };
  glow.customProgramCacheKey = () => 'city.lamps.walk';
  own(new THREE.Points(lights, glow), 'city.lamps.walk').renderOrder = 2;

  const signs = new THREE.BufferGeometry(); signs.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); signs.setAttribute('aWall', new THREE.Float32BufferAttribute(C.flatMap((v, i) => (i % 3 < 2 ? [v] : [])), 2)); signs.setAttribute('aKind', new THREE.Float32BufferAttribute(C.flatMap((v, i) => (i % 3 < 2 ? [] : [7, v, 0])), 3)); signs.setIndex(I); signs.computeBoundingSphere();
  own(new THREE.Mesh(signs, walls), 'city.neon.walk');

  // ---------- mist: from the back forward, each sheet stands in the lane behind a row ----------
  const mp = [], mc = [], mi = [], STEPS = [0, 0.28, 0.62, 1], A = [1, 0.86, 0.36, 0];
  const few = Q.name === 'low'; // every second sheet, and those thicker: each is a wide see-through layer
  for (const [z, y0, y1, thin] of [...MIST].reverse().filter((_, i) => !few || i % 2)) for (let i = 0; i < 24; i++) { const wide = z < -800 ? -z / 480 : 1, k = mp.length / 3, xa = 40 + (-720 + 60 * i) * wide, xb = xa + 60 * wide, end = (x) => (wide > 1 ? Math.min(1, (720 * wide - Math.abs(x - 40)) / 300) : 1); // behind the city they lie between the hills, wider, and thin out at both ends
    STEPS.forEach((u, j) => { for (const x of [xa, xb]) { const near = Math.min(1, Math.max(0, (z + 640) / 180)); mp.push(x, y0 + (y1 - y0) * u - (j ? 0 : 6), z); const thick = few ? 1 - (1 - thin) ** 2 : thin; mc.push(0.045 + 0.055 * near * (1 - u) ** 2, 0.060 + 0.026 * near * (1 - u) ** 2, 0.069, thick * A[j] * end(x)); } });
    for (let j = 0; j < 3; j++) { const q = k + j * 2; mi.push(q, q + 1, q + 3, q, q + 3, q + 2); } }
  const mist = new THREE.BufferGeometry(); mist.setAttribute('position', new THREE.Float32BufferAttribute(mp, 3)); mist.setAttribute('color', new THREE.Float32BufferAttribute(mc, 4)); mist.setIndex(mi); mist.computeBoundingSphere();
  const air = new THREE.MeshBasicMaterial({ name: 'city.mist.walk', vertexColors: true, transparent: true, depthWrite: false, fog: false });
  air.onBeforeCompile = (s) => {
    s.uniforms.uT = time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vM;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvM = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vM; uniform float uT;
      float mh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float mn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mh(i), mh(i + vec2(1.0, 0.0)), f.x), mix(mh(i + vec2(0.0, 1.0)), mh(i + 1.0), f.x), f.y); }`)
      .replace('#include <color_fragment>', '#include <color_fragment>\n{ vec2 q = vec2(vM.x * 0.011 + uT * 0.006 + vM.z, vM.y * 0.035 + vM.z * 0.31); diffuseColor.a *= clamp(0.25 + 1.5 * (0.65 * mn(q) + 0.35 * mn(q * 2.7 + 5.0)), 0.0, 1.5); }');
  };
  air.customProgramCacheKey = () => 'city.mist.walk';
  own(new THREE.Mesh(mist, air), 'city.mist.walk').renderOrder = 1;

  // ---------- the shore as the water sees it: square roots in bytes, one texel 0.68 m ----------
  const tex = (row) => { const px = new Uint8Array(N * 4); for (let i = 0; i < N; i++) { for (let c = 0; c < 3; c++) px[i * 4 + c] = Math.min(255, Math.round(255 * Math.sqrt(row[i * 3 + c] / 2))); px[i * 4 + 3] = 255; }
    const t = new THREE.DataTexture(px, N, 1); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; };
  return { low: tex(low), high: tex(high), x0: X0, width: WIDTH };
}
