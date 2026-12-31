// Locals: people with a job or pastime at a spot (sitting, cooking, fishing, chatting, walking a short errand), posed in closed form of t.
// createLocals(THREE, list) -> { group, update(t, camera?), inspect(i, t) }
// list: [{ pos: [x, y, z], yaw, act, look?, seat?, stool?, table?, path?, phase?, load? }]
//   pos    ground point under the person. Seated people have their HIPS over pos and their feet about 0.42 m in front of it.
//   yaw    radians, 0 faces +z, PI/2 faces +x (same as rotation.y)
//   act    one of ACTS
//   seat   seat height above the ground (default 0.45); stool: true draws a small folding stool under them
//   table  board height for 'play_board' (default seat + 0.3), wok rim height for 'cook' (default 0.93)
//   path   [[x, z], ...] for 'carry', 'push_cart', 'stroll': walked back and forth, corners rounded
//   phase  seconds added to t for this person (default: from a hash of the position)
//   load   'box' | 'pole' for 'carry'
//   warm   [r, g, b] lamp light falling on this person where no real light does (added as if from above and in front)
//   look   { coat, pants, skin, hair, hat, umbrella } hex colours; h height scale (child 0.62..0.8);
//          sex 'm' | 'f'; prop 'erhu' (with 'mend': plays the instrument a place has set up) or 'none' (with 'cook': the wok is the place's own); wear 'jacket' | 'shirt' | 'singlet' | 'dress' | 'raincoat' | 'shorts'; apron (hex); hair style: style 'short' | 'bun' | 'bob' | 'bald';
//          headwear 'cap' | 'straw'. All optional.
// Where the work is, so places can put the furniture under it (metres in front of pos, height above it; a child scales by h):
//   choose: goods 0.5 in front, their height in `table`. lean: rail 0.42 in front, 1.05 high. cook: wok rim 0.93 high, 0.50 in front (stove top at 0.82). serve: hands reach 0.55 in front at 1.1 (counter <= 1.0).
//   draw: the paper lies on a table (`table` high), its near edge from 0.40, the pencil about 0.65 in front. eat: the bowl is held up, table edge from 0.40 in front. play_board: the piece lands 0.50 in front. push_cart: the cart reaches 1.75 in front.
import { WALKING } from './walking.js';
import { WIND, airAt, canopyShader, CLOSE, FADE_GLSL } from '../actors/cloth-wind.js';
import { LIVE } from '../quality.js';
import { coarse } from '../walk-merge.js';
import { PARTS, newsprint, SIZE as Z, SINGLET, SINGLET_SKIN } from './locals-parts.js';

export const ACTS = ['stand', 'talk', 'phone', 'smoke', 'sit', 'sit_talk', 'sit_read', 'eat', 'cook', 'serve', 'choose', 'sweep', 'fish', 'lean', 'crouch',
  'mend', 'play_board', 'carry', 'push_cart', 'stroll', 'umbrella', 'taichi', 'wave', 'draw'];
export const RAIL = [1.05, 0.42]; // height, distance in front, for 'lean'
export const WOK = [0.93, 0.5];

const EMBER = -2; // a colour far above white: the night floor below makes it glow
const FAR = 70; // people further from the camera than this are not drawn
const SEATED = new Set(['sit', 'sit_talk', 'sit_read', 'eat', 'mend', 'play_board', 'draw']);
const FREE = new Set(['stand', 'talk', 'phone', 'smoke', 'umbrella', 'wave']); // touch nothing of a place, so they may be tall or short
const WALKS = new Set(['carry', 'push_cart', 'stroll']);
const COATS_M = [0x2c3d50, 0x3d4c55, 0x5b4838, 0x50523c, 0x6b6e6c, 0xa9a89c, 0x7690a0, 0x27484b, 0x8d8468];
const COATS_F = [0x4d6f78, 0x7a5a63, 0x8f8a7a, 0x3f5d6e, 0x6d7f6a, 0xa59b8b, 0x5a4d68];
const DRESSES = [0x3f6e62, 0x5b3852, 0x3c5678, 0x8a7d68, 0x2f4a50, 0x74414a];
const PANTS = [0x23272e, 0x2d3139, 0x3b362f, 0x45433d, 0x2a3338];
const SKINS = [0xb8845f, 0xa97550, 0xc4946e, 0x99684a, 0xbd8a68];
const HAIRS = [0x15120f, 0x1b1614, 0x211a16, 0x120f0e, 0x2a221d];
const GREYS = [0x6b6965, 0x8f8c86, 0x54514e];
const SHOES = [0x1d1a18, 0x2b211a, 0x33302c, 0x6d6a61];
const BAMBOO = 0x8a7448, WOOD = 0x6a5038, WICKER = 0x8f7446, STEEL = 0x8b939a, CHINA = 0xc9ccc4;

const { sin, cos, sqrt, abs, min, max, PI, atan2, floor, tanh, exp } = Math;
const TAU = PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, x) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
const mix = (a, b, u) => a + (b - a) * u;
const fract = (x) => x - floor(x);
const wrapPi = (a) => a - TAU * floor((a + PI) / TAU);
function hash(a, b, c) {
  let h = Math.imul(floor(a * 97) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(floor(b * 89) + 77, 0xc2b2ae35) ^ Math.imul(c + 1, 0x27d4eb2f);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const pick = (arr, u) => arr[floor(u * arr.length * 0.99999)];

// Path walked back and forth: corners rounded, resampled every 5 cm, distance along it is a closed form of t.
function makePath(pts, h, speed, turn, step) {
  const P = pts.filter((p, i) => i === 0 || Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) > 0.02), raw = [P[0]];
  for (let i = 1; i < P.length - 1; i++) {
    const [a, b, c] = [P[i - 1], P[i], P[i + 1]], la = Math.hypot(a[0] - b[0], a[1] - b[1]), lc = Math.hypot(c[0] - b[0], c[1] - b[1]), r = min(0.8, la / 2, lc / 2);
    const s = [b[0] + (a[0] - b[0]) * r / la, b[1] + (a[1] - b[1]) * r / la], e = [b[0] + (c[0] - b[0]) * r / lc, b[1] + (c[1] - b[1]) * r / lc];
    for (let k = 0; k <= 10; k++) { const u = k / 10, v = 1 - u; raw.push([v * v * s[0] + 2 * u * v * b[0] + u * u * e[0], v * v * s[1] + 2 * u * v * b[1] + u * u * e[1]]); }
  }
  raw.push(P[P.length - 1]);
  const cum = [0];
  for (let i = 1; i < raw.length; i++) cum.push(cum[i - 1] + Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]));
  const L = cum[cum.length - 1];
  if (!(L > 0.4)) return null;
  const n = Math.ceil(L / 0.05) + 1, x = new Float64Array(n), z = new Float64Array(n), yaw = new Float64Array(n);
  for (let i = 0, k = 0; i < n; i++) {
    const s = (i / (n - 1)) * L; while (k < cum.length - 2 && s > cum[k + 1]) k++;
    const u = (s - cum[k]) / max(1e-9, cum[k + 1] - cum[k]); x[i] = mix(raw[k][0], raw[k + 1][0], u); z[i] = mix(raw[k][1], raw[k + 1][1], u);
  }
  for (let i = 0; i < n; i++) { const a = max(0, i - 2), b = min(n - 1, i + 2); yaw[i] = atan2(x[b] - x[a], z[b] - z[a]); if (i) yaw[i] = yaw[i - 1] + wrapPi(yaw[i] - yaw[i - 1]); }
  const ta = 0.9, v = min(speed, (L / ta) * 0.7), Tw = L / v + ta;
  // a whole number of half cycles fits the path, so a walk ends with both feet under the body
  return { n, x, z, yaw, L, v, ta, Tw, turn, T: 2 * (Tw + turn), cycle: (2 * L) / max(1, Math.round(L / (step * h))) };
}

export function createLocals(THREE, list) {
  const group = new THREE.Group(); group.name = 'locals';
  const kinds = Object.keys(PARTS), K = {}; kinds.forEach((k, i) => { K[k] = i; });
  const NK = kinds.length, colors = kinds.map(() => []), arr = kinds.map(() => null), meshes = kinds.map(() => null);
  const cursor = new Int32Array(NK);
  let recording = true;

  // ---- instance output. Everything below works in the person's own frame (1.68 m adult, +z ahead); put() takes it to the world.
  let RX = 0, RY = 0, RZ = 0, RC = 1, RS = 0, RH = 1;
  const BODY = new Uint8Array(NK); // parts that a real figure (locals-people.js) replaces; everything else is a prop and stays
  for (const k of ['torso', 'singlet', 'pelvis', 'hem', 'skirt', 'skirtSit', 'panel', 'head', 'hairShort', 'hairBun', 'hairBob', 'cap', 'thigh', 'shin', 'calf', 'farm', 'sleeve', 'handL', 'handR', 'gripL', 'gripR', 'shoe']) BODY[K[k]] = 1;
  let fig = null, held = false; // the figure of the person being posed; held: a body part used as a prop (the shoe being mended)
  function put(k, color, m, x, y, z, sx, sy, sz) {
    if (recording) { colors[k].push(color); return; }
    if (fig && BODY[k] && !held) { const o = cursor[k]++ * 16; arr[k].fill(0, o, o + 16); return; }
    const a = arr[k], o = cursor[k]++ * 16, c = RC * RH, s = RS * RH, h = RH;
    a[o] = (c * m[0] + s * m[2]) * sx; a[o + 1] = h * m[1] * sx; a[o + 2] = (c * m[2] - s * m[0]) * sx;
    a[o + 4] = (c * m[3] + s * m[5]) * sy; a[o + 5] = h * m[4] * sy; a[o + 6] = (c * m[5] - s * m[3]) * sy;
    a[o + 8] = (c * m[6] + s * m[8]) * sz; a[o + 9] = h * m[7] * sz; a[o + 10] = (c * m[8] - s * m[6]) * sz;
    a[o + 12] = RX + c * x + s * z; a[o + 13] = RY + h * y; a[o + 14] = RZ + c * z - s * x; a[o + 15] = 1;
  }
  const m9 = () => new Float64Array([1, 0, 0, 0, 1, 0, 0, 0, 1]);
  const ID = m9(), M = m9(), Rp = m9(), Rc = m9(), Rh = m9(), HF = [m9(), m9()];
  function rot(m, yaw, pitch, roll) { // columns x, y, z of Ry(yaw) Rx(pitch) Rz(roll)
    const a = cos(pitch), b = sin(pitch), c = cos(yaw), d = sin(yaw), e = cos(roll), f = sin(roll);
    m[0] = c * e + d * f * b; m[1] = a * f; m[2] = c * f * b - d * e;
    m[3] = d * e * b - c * f; m[4] = a * e; m[5] = d * f + c * e * b;
    m[6] = a * d; m[7] = -b; m[8] = a * c;
    return m;
  }
  // part hanging from a down to b (its -y), its front turned to f; rx, rz thicken it
  function bone(k, color, ax, ay, az, bx, by, bz, len, fx, fy, fz, rx = 1, rz = rx) {
    let yx = ax - bx, yy = ay - by, yz = az - bz; const l = sqrt(yx * yx + yy * yy + yz * yz) || 1e-6; yx /= l; yy /= l; yz /= l;
    let d = fx * yx + fy * yy + fz * yz; fx -= d * yx; fy -= d * yy; fz -= d * yz;
    d = sqrt(fx * fx + fy * fy + fz * fz);
    if (d < 1e-4) { fx = 1 - yx * yx; fy = -yx * yy; fz = -yx * yz; d = sqrt(fx * fx + fy * fy + fz * fz); if (d < 1e-3) { fx = -yz * yx; fy = -yz * yy; fz = 1 - yz * yz; d = sqrt(fx * fx + fy * fy + fz * fz); } }
    fx /= d; fy /= d; fz /= d;
    M[0] = yy * fz - yz * fy; M[1] = yz * fx - yx * fz; M[2] = yx * fy - yy * fx; M[3] = yx; M[4] = yy; M[5] = yz; M[6] = fx; M[7] = fy; M[8] = fz;
    put(k, color, M, ax, ay, az, rx, l / len, rz);
  }
  const rod = (color, ax, ay, az, bx, by, bz, r) => bone(K.cyl, color, ax, ay, az, bx, by, bz, 1, 0.13, 0.1, 0.98, r);
  const box = (color, m, x, y, z, a, b, c) => put(K.box, color, m, x, y, z, a, b, c);

  // ---- body state, reset for every person
  let px, py, pz, pyaw, ppitch, proll, cyaw, cpitch, croll, hy, hp, hr, kneeOut, visitor, free, err;
  const FX = new Float64Array(2), FZ = new Float64Array(2), FA = new Float64Array(2), FP = new Float64Array(2), FL = new Float64Array(2); // feet: place, yaw, heel lift angle, height
  const AX = new Float64Array(2), AY = new Float64Array(2), AZ = new Float64Array(2); // ankles
  const SX = new Float64Array(2), SY = new Float64Array(2), SZ = new Float64Array(2); // shoulders
  const WX = new Float64Array(2), WY = new Float64Array(2), WZ = new Float64Array(2); // wrists
  const TX = new Float64Array(2), TY = new Float64Array(2), TZ = new Float64Array(2); // where the hands were asked to be (for inspect)
  const EX = new Float64Array(2), EY = new Float64Array(2), EZ = new Float64Array(2), KX = new Float64Array(2), KY = new Float64Array(2), KZ = new Float64Array(2);
  const PX = new Float64Array(2), PY = new Float64Array(2), PZ = new Float64Array(2); // elbow poles
  let wx, wy, wz, nx, ny, nz, mx, my, mz; // waist, neck, mouth
  let camX = 0, camY = 0, camZ = 0, camOn = false;
  let t = 0, p = null; // the person being posed and their time

  // what a figure needs of all this
  const J = { Rp, Rc, Rh, HF, FX, FZ, FA, FP, FL, KX, KY, KZ, EX, EY, EZ, PX, PY, PZ, px: 0, py: 0, pz: 0, mx: 0, my: 0, mz: 0, free: true };
  function reset() {
    px = 0; py = p.skirt > 0 ? 0.9 : 0.887; pz = 0; pyaw = ppitch = proll = cyaw = cpitch = croll = hy = hp = hr = 0; kneeOut = 0.12; visitor = 1; free = true; err = 0;
    for (let s = 0; s < 2; s++) { const g = s ? -1 : 1; FX[s] = 0.1 * g; FZ[s] = 0; FA[s] = 0.2 * g; FP[s] = 0; FL[s] = 0; PX[s] = 0.45 * g; PY[s] = -1; PZ[s] = -0.55; }
  }
  const lookAt = (x, y, z, w = 0.8) => { const d = sqrt(x * x + z * z); hy = atan2(x, z) * w; hp = -atan2(y - 1.55 - (py - 0.88), d) * w; };
  function ankles() {
    for (let s = 0; s < 2; s++) {
      const a = FP[s], c = cos(a), n = sin(a), b = a > 0 ? -0.12 : 0.05; // the heel lifts about the ball of the foot, the toe about the heel
      const z = b * c + Z.ankle * n - b, y = Z.ankle * c - b * n;
      AX[s] = FX[s] + sin(FA[s]) * z; AZ[s] = FZ[s] + cos(FA[s]) * z; AY[s] = y + FL[s];
    }
  }
  const HL = Z.thigh + Z.shin - 0.002;
  function body() { // pelvis, chest, head; call after the trunk angles and the feet are set and before the hands
    ankles();
    const breath = sin(t * 1.55 + p.r2 * 9);
    const ch = cos(pyaw), sh = sin(pyaw);
    if (free) for (let s = 0; s < 2; s++) { // hips sink until both legs reach the ground
      const g = s ? -Z.hipX : Z.hipX, dx = px + g * ch - AX[s], dz = pz - g * sh - AZ[s], lim = AY[s] + sqrt(max(0.01, HL * HL - dx * dx - dz * dz)) - g * sin(proll);
      const u = 0.008, k = lim - py; if (k < u) py = k < -u ? lim : py - ((u - k) * (u - k)) / (4 * u);
    }
    rot(Rp, pyaw, ppitch, proll);
    wx = px + Rp[3] * Z.waist; wy = py + Rp[4] * Z.waist; wz = pz + Rp[5] * Z.waist;
    rot(Rc, pyaw + cyaw, cpitch, croll);
    const shy = Z.shoulderY + 0.003 * breath;
    for (let s = 0; s < 2; s++) { const g = s ? -p.shX : p.shX; SX[s] = wx + Rc[0] * g + Rc[3] * shy; SY[s] = wy + Rc[1] * g + Rc[4] * shy; SZ[s] = wz + Rc[2] * g + Rc[5] * shy; }
    nx = wx + Rc[3] * Z.neck; ny = wy + Rc[4] * Z.neck; nz = wz + Rc[5] * Z.neck;
    if (camOn && visitor > 0) { // a visitor right in front gets a look; how much is a function of where they stand, nothing else
      const dx = camX - nx, dz = camZ - nz, d = sqrt(dx * dx + dz * dz), a = atan2(dx, dz), w = visitor * 0.85 * (1 - (WALKING ? smooth(1.5, 2.5, d) : smooth(1.8, 3.5, d))) * (1 - smooth(1.0, 1.31, abs(a)));
      if (w > 0) { hy = mix(hy, clamp(a, -0.87, 0.87), w); hp = mix(hp, clamp(-atan2(camY - ny - 0.14, max(0.4, d)), -0.4, 0.4), w); }
    }
    hy = pyaw + cyaw + 1.15 * tanh((hy - pyaw - cyaw) / 1.15);
    rot(Rh, hy, hp, hr);
    mx = nx + p.hs * (Rh[3] * Z.mouth[1] + Rh[6] * Z.mouth[2]); my = ny + p.hs * (Rh[4] * Z.mouth[1] + Rh[7] * Z.mouth[2]); mz = nz + p.hs * (Rh[5] * Z.mouth[1] + Rh[8] * Z.mouth[2]);
    // draw the trunk
    const cs = p.cs, b = 1 + 0.012 * breath, singlet = p.wear === 'singlet';
    put(singlet ? K.singlet : K.torso, p.coat, Rc, wx, wy, wz, cs, 1, b * (p.female ? 0.95 : 1));
    if (p.skirt === 0) { if (p.skirt === 0 && p.hem < 0) put(K.pelvis, p.pants, Rp, px, py, pz, p.ps, 1, 1); }
    put(K.head, p.skin, Rh, nx, ny, nz, p.hs, p.hs, p.hs);
    if (p.hairKind >= 0) put(p.hairKind, p.hair, Rh, nx, ny, nz, p.hs, p.hs, p.hs);
    if (p.apron >= 0) {
      const y = 0.29, z = 0.128;
      put(K.panel, p.apron, Rc, wx + Rc[3] * y + Rc[6] * z, wy + Rc[4] * y + Rc[7] * z, wz + Rc[5] * y + Rc[8] * z, 0.25 * cs, 0.33, 0.04);
    }
    // legs
    const sp = max(AZ[0], AZ[1]) - min(AZ[0], AZ[1]);
    if (p.skirt > 0) {
      if (p.seated) { // over the lap: tilt with the thighs
        legs(false);
        const kz = (KZ[0] + KZ[1]) / 2 - pz, ky = (KY[0] + KY[1]) / 2 - py; rot(M, 0, atan2(-ky, kz), 0);
        put(K.skirtSit, p.coat, M, px, py, pz, 1.02, 1, sqrt(kz * kz + ky * ky) / 0.42); // after legs(): bone() uses M too
      } else {
        legs(false);
        let f = -1, b = 1; for (let s = 0; s < 2; s++) { const z = mix(KZ[s], AZ[s], 0.25) - pz; f = max(f, KZ[s] - pz, z); b = min(b, z); }
        { const e = p.bareLeg ? 0.066 : 0.084; f += e; b -= e; } const k = max(1, (f - b) / 0.254), o = k > 1 ? (f + b) / 2 : clamp(0, f - 0.134, b + 0.122); // the hem gives way to the leading knee and the trailing calf
        rot(M, pyaw, 0, proll * 0.5); M[3] -= (sin(pyaw) * o) / 0.42; M[5] -= (cos(pyaw) * o) / 0.42;
        put(K.skirt, p.coat, M, px, py, pz, p.ps * (1 + max(0, abs(KX[0] - KX[1]) - 0.2) * 1.5), p.skirt, k);
      }
    } else {
      legs(true);
      if (p.hem >= 0) { // the shirt tail rides over the thighs
        const f = p.seated ? 0 : max(KZ[0], KZ[1]) - pz; put(K.hem, p.hem, Rp, px, py, pz, p.ps * max(1, (0.09 + abs(KX[0] - KX[1]) * 0.125 + 0.084) / 0.187), 1, max(1, (min(f, 0.42) * 0.27 + 0.11) / 0.13));
      }
    }
    if (p.apron >= 0) { const u = 0.135, v = 0.146, e = max(0, max(KZ[0], KZ[1]) - pz + 0.118 - v) / 0.5; for (let k = 0; k < 9; k++) M[k] = Rp[k]; for (let k = 0; k < 3; k++) M[3 + k] -= Rp[6 + k] * e; put(K.panel, p.apron, M, px + Rp[3] * u + Rp[6] * v, py + Rp[4] * u + Rp[7] * v, pz + Rp[5] * u + Rp[8] * v, 0.39, 0.56, v + 0.01); }
    if (fig) { J.px = px; J.py = py; J.pz = pz; J.mx = mx; J.my = my; J.mz = mz; J.free = free; fig.trunk(J); }
    if (p.hatKind >= 0) {
      if (fig) { const h = fig.hat, k = 1.06; put(p.hatKind, p.hat, Rh, h.x - k * (Rh[3] * 0.145 + Rh[6] * 0.018), h.y - k * (Rh[4] * 0.145 + Rh[7] * 0.018), h.z - k * (Rh[5] * 0.145 + Rh[8] * 0.018), k, k, k); } else put(p.hatKind, p.hat, Rh, nx, ny, nz, p.hs, p.hs, p.hs);
    }
    if (p.shadow) { const c = (min(AZ[0], AZ[1]) + max(AZ[0], AZ[1]) + pz) / 3; shadow(px * 0.5, c + 0.03, 0.62 + 0.3 * abs(AX[0] - AX[1]), 0.78 + abs(sp) * 0.6 + abs(pz - c) * 0.8); }
  }
  let mid0 = 0, mid1 = 0, mid2 = 0, end0 = 0, end1 = 0, end2 = 0;
  function ik(ax, ay, az, bx, by, bz, l1, l2, qx, qy, qz) { // two bones from a to b bending toward q; the end is pulled in if out of reach
    let dx = bx - ax, dy = by - ay, dz = bz - az, d = sqrt(dx * dx + dy * dy + dz * dz) || 1e-6; dx /= d; dy /= d; dz /= d;
    const far = (l1 + l2) * 0.9995, near = abs(l1 - l2) + 0.03, D = clamp(d, near, far); if (abs(D - d) > err) err = abs(D - d);
    end0 = ax + dx * D; end1 = ay + dy * D; end2 = az + dz * D;
    const x = (l1 * l1 - l2 * l2 + D * D) / (2 * D), h = sqrt(max(0, l1 * l1 - x * x)), k = qx * dx + qy * dy + qz * dz;
    qx -= k * dx; qy -= k * dy; qz -= k * dz; const q = sqrt(qx * qx + qy * qy + qz * qz) || 1e-6;
    mid0 = ax + dx * x + (qx / q) * h; mid1 = ay + dy * x + (qy / q) * h; mid2 = az + dz * x + (qz / q) * h;
  }
  function legs(showThigh) {
    for (let s = 0; s < 2; s++) {
      const g = s ? -1 : 1, hx = px + Rp[0] * g * Z.hipX, hyy = py + Rp[1] * g * Z.hipX, hz = pz + Rp[2] * g * Z.hipX;
      const qx = g * kneeOut + sin(FA[s]) * 0.6 + sin(pyaw), qy = 0.35, qz = 1;
      ik(hx, hyy, hz, AX[s], AY[s], AZ[s], Z.thigh, Z.shin, qx, qy, qz);
      KX[s] = mid0; KY[s] = mid1; KZ[s] = mid2;
      if (showThigh) bone(K.thigh, p.pants, hx, hyy, hz, mid0, mid1, mid2, Z.thigh, qx, qy, qz);
      const v = p.skirt > 0 ? 0.17 : 0; // under a skirt the calf starts below the knee
      bone(p.bareLeg ? K.calf : K.shin, p.bareLeg ? p.skin : p.pants, mix(mid0, end0, v), mix(mid1, end1, v), mix(mid2, end2, v), end0, end1, end2, Z.shin, qx, qy + 0.3, qz);
      rot(M, FA[s], FP[s], 0); put(K.shoe, p.shoe, M, end0, end1, end2, p.fs, p.fs, p.fs);
    }
  }
  function shadow(x, z, a, b) { if (!recording) { const o = blobN++ * 16, c = RC * RH, s = RS * RH; const m = blobA; m[o] = c * a; m[o + 2] = -s * a; m[o + 5] = 1; m[o + 8] = s * b; m[o + 10] = c * b; m[o + 12] = RX + c * x + s * z; m[o + 13] = RY + 0.006; m[o + 14] = RZ + c * z - s * x; m[o + 15] = 1; } else blobCount++; }
  let blobA = null, blobN = 0, blobCount = 0;

  // Hand s (0 left at +x, 1 right at -x) with its local point l at (x, y, z). Local axes: thumb +x, fingers -y, palm +z.
  // f: which way the fingers point; h: which way the thumb side points (a held stick runs along it). grip: closed round a stick.
  function hand(s, grip, x, y, z, fx, fy, fz, hx, hy_, hz, lx, ly, lz) {
    let d;
    if (grip) { d = sqrt(hx * hx + hy_ * hy_ + hz * hz); hx /= d; hy_ /= d; hz /= d; d = fx * hx + fy * hy_ + fz * hz; fx -= d * hx; fy -= d * hy_; fz -= d * hz; d = sqrt(fx * fx + fy * fy + fz * fz); fx /= d; fy /= d; fz /= d; } else { d = sqrt(fx * fx + fy * fy + fz * fz); fx /= d; fy /= d; fz /= d; d = fx * hx + fy * hy_ + fz * hz; hx -= d * fx; hy_ -= d * fy; hz -= d * fz; d = sqrt(hx * hx + hy_ * hy_ + hz * hz); hx /= d; hy_ /= d; hz /= d; }
    const m = HF[s], cx = fy * hz - fz * hy_, cy = fz * hx - fx * hz, cz = fx * hy_ - fy * hx, q = s ? -lz : lz;
    m[0] = hx; m[1] = hy_; m[2] = hz; m[3] = -fx; m[4] = -fy; m[5] = -fz; m[6] = cx; m[7] = cy; m[8] = cz;
    const hs = p.fs, tx = x - hs * (hx * lx - fx * ly + cx * q), ty = y - hs * (hy_ * lx - fy * ly + cy * q), tz = z - hs * (hz * lx - fz * ly + cz * q);
    TX[s] = tx; TY[s] = ty; TZ[s] = tz;
    // the shoulder follows a far reach a little
    let ax = SX[s], ay = SY[s], az = SZ[s]; const dx = tx - ax, dy = ty - ay, dz = tz - az, L = sqrt(dx * dx + dy * dy + dz * dz), g = 0.05 * smooth(0.44, 0.58, L) / (L || 1);
    ax += dx * g; ay += dy * g; az += dz * g;
    ik(ax, ay, az, tx, ty, tz, Z.uarm, Z.farm, PX[s], PY[s], PZ[s]);
    EX[s] = mid0; EY[s] = mid1; EZ[s] = mid2; WX[s] = end0; WY[s] = end1; WZ[s] = end2;
    if (fig) fig.arm(J, s, grip, x, y, z, lx, ly, lz);
    const bare = p.wear === 'singlet', w = p.as;
    bone(K.thigh, bare ? p.skin : p.coat, ax, ay, az, mid0, mid1, mid2, Z.thigh, 0, 0.2, 1, (bare ? 0.6 : 0.635) * w);
    bone(p.shortSleeve ? K.farm : K.sleeve, p.shortSleeve ? p.skin : p.coat, mid0, mid1, mid2, end0, end1, end2, Z.farm, cx, cy, cz, p.shortSleeve && !bare ? w * 0.92 : w);
    put((grip ? K.gripL : K.handL) + s, p.skin, m, end0, end1, end2, hs, hs, hs);
  }
  const palm = (s, x, y, z, fx, fy, fz, hx, hy_, hz) => hand(s, false, x, y, z, fx, fy, fz, hx, hy_, hz, 0, -0.072, 0.016);
  const grip = (s, x, y, z, fx, fy, fz, hx, hy_, hz) => hand(s, true, x, y, z, fx, fy, fz, hx, hy_, hz, 0, -0.083, 0.025);
  // where a point of hand s's own frame is now
  let ox = 0, oy = 0, oz = 0;
  const inHand = (s, x, y, z) => { const m = HF[s], q = s ? -z : z, k = p.fs; ox = WX[s] + k * (m[0] * x + m[3] * y + m[6] * q); oy = WY[s] + k * (m[1] * x + m[4] * y + m[7] * q); oz = WZ[s] + k * (m[2] * x + m[5] * y + m[8] * q); };
  // arm hanging at the side, swung fore and aft
  function hang(s, sw = 0, bend = 0) {
    const g = s ? -1 : 1, f = 0.05 + sw * 0.42 + bend * 0.12;
    pole(s, 0.12 * g, -0.2, -1);
    hand(s, false, SX[s] + g * (0.036 + 0.016 * p.r1), SY[s] - 0.505 + 0.13 * sw * sw + bend * 0.05, SZ[s] + f, -0.1 * g, -1, 0.18 + sw * 0.6 + bend, -0.35 * g, 0.1, 1, 0, 0, 0);
  }
  const pole = (s, x, y, z) => { PX[s] = x; PY[s] = y; PZ[s] = z; };
  const onThigh = (s, u = 0.72, lift = 0) => { // palm resting on the thigh
    const g = s ? -1 : 1, hx = px + g * Z.hipX; pole(s, 0.8 * g, -0.5, -0.8);
    palm(s, mix(hx, KX[s], u) + 0.005 * g, mix(py, KY[s], u) + 0.083 + (fig?.skirted ? 0.036 : p.skirt > 0 ? 0.012 : 0) + lift, mix(pz, KZ[s], u), -0.35 * g, -0.12, 1, -g, 0, -0.35);
  };

  // ---- shared stances
  const slow = (f, k) => sin(t * f + p.r3 * 40 + k) * 0.6 + sin(t * f * 1.73 + p.r4 * 40 + k * 2) * 0.4;
  function stance(sway = 1) { // standing at ease: weight goes from leg to leg, the free knee gives
    const w = tanh(2.5 * sin(t * 0.13 + p.r5 * TAU)) * sway;
    px = 0.034 * w + 0.004 * slow(0.7, 1); pz = -0.01 + 0.005 * slow(0.53, 2); proll = 0.045 * w; croll = -0.035 * w; pyaw = 0.05 * w; cyaw = -0.03 * w;
    const f = p.r1 > 0.5 ? 1 : 0; FZ[f] = 0.055 + 0.04 * p.r2; FZ[1 - f] = -0.03; FA[0] = 0.18 + 0.15 * p.r3; FA[1] = -0.18 - 0.15 * p.r4;
    if (p.skirt > 0) { FX[0] = 0.075; FX[1] = -0.075; } cpitch = 0.02 + 0.03 * p.r2; hp = 0.05; hy = 0.5 * tanh(2 * slow(0.21, 0));
    if (WALKING) { // more weight on one leg; eyes on whoever is near, else often on the ground
      px *= 1.35; proll *= 1.4; croll *= 1.3; FZ[f] += 0.02; const g = smooth(-0.25, 0.35, slow(0.17, 4)), y = hy;
      if (p.mate) { lookAt(p.mx, p.my + 1.5 * p.mh, p.mz, 0.9); hy = mix(y, hy, g); hp = mix(0.22, hp, g); } else { hp = mix(0.08, 0.36, g); hy *= 1 - 0.6 * g; }
    }
  }
  function seatedPose(lean = 0.05, apart = 0.5) {
    const lap = p.skirt > 0 || fig?.skirted; // in a skirt the knees stay together
    free = false; kneeOut = lap ? 0 : 0.1 + 0.6 * apart; const w = lap ? 0 : apart;
    py = p.seat + 0.09; pz = 0; ppitch = lean - 0.16; cpitch = lean + 0.01 * slow(0.4, 1); proll = 0.012 * slow(0.17, 2); croll = -0.015 * slow(0.23, 0);
    const k = clamp(py - 0.46, -0.3, 0.35), z = sqrt(max(0.02, Z.thigh * Z.thigh - k * k));
    for (let s = 0; s < 2; s++) { const g = s ? -1 : 1, a = s === (p.r1 > 0.5 ? 1 : 0); FX[s] = g * (0.075 + 0.09 * w); FA[s] = g * (0.08 + 0.25 * w); FZ[s] = z - 0.03 + (a ? 0.09 : -0.02) * (0.4 + 0.6 * p.r3) * (lap ? 0.35 : 1); }
  }
  function stool() { // folding stool: two crossed pairs of legs and a canvas seat
    const h = p.seat, w = 0.15;
    for (let s = -1; s <= 1; s += 2) { rod(WOOD, s * w, h - 0.02, -0.13, s * w, 0.01, 0.14, 0.011); rod(WOOD, s * (w - 0.025), h - 0.02, 0.13, s * (w - 0.025), 0.01, -0.14, 0.011); }
    for (let s = -1; s <= 1; s += 2) rod(WOOD, -w - 0.02, h - 0.018, s * 0.13, w + 0.02, h - 0.018, s * 0.13, 0.013);
    box(0x4c5a52, ID, 0, h - 0.012, 0, 0.3, 0.014, 0.28);
  }
  function umbrellaIn(s, x, y, z, lean) { // held upright by hand s
    const g = s ? -1 : 1; let tx = lean * 0.12 * -g, tz = 0.05; pole(s, 0.6 * g, -1, -0.35);
    if (WALKING) { // it gives to the wind and is brought back, a little late
      const w = WIND.uBw.value, a = 0.045 * airAt(RX, RZ) / (Math.hypot(w.x, w.y) || 1) * (0.7 + 0.3 * sin(t * 2.3 + p.r1 * 9)), q = 0.012 * sin(t * 6.4 + p.r2 * 9);
      tx += a * (RC * w.x - RS * w.y) + q * 0.6; tz += a * (RS * w.x + RC * w.y) + q;
    }
    grip(s, x, y, z, -0.45 * g, 0.1, 1, tx, 1, tz);
    const a = WALKING ? 0.745 : 0.8, b = -0.13; rod(0x3a3632, x + tx * a, y + a, z + tz * a, x + tx * b, y + b, z + tz * b, 0.0065);
    bone(K.canopy, p.umbrella, x + tx * a, y + a, z + tz * a, x + tx * (a - 0.2), y + a - 0.2, z + tz * (a - 0.2), 0.2, 0, 0, 1);
    rod(0x4a3524, x + tx * -0.05, y - 0.05, z + tz * -0.05, x + tx * -0.15, y - 0.15, z + tz * -0.15, 0.011);
  }

  // ---- walking. Feet are planted at fixed world points one step apart, so nothing slides; the turn at each end is stepped too.
  let gw = 0, gc = 0, gs = 0; // speed 0..1, gait cycle, distance
  let ppx = 0, ppz = 0, pyw = 0;
  const along = (P, s, back) => { const u = clamp((back ? P.L - s : s) / P.L, 0, 1) * (P.n - 1), i = min(P.n - 2, floor(u)), f = u - i; ppx = mix(P.x[i], P.x[i + 1], f); ppz = mix(P.z[i], P.z[i + 1], f); pyw = mix(P.yaw[i], P.yaw[i + 1], f) + (back ? PI : 0);
    const over = s < 0 ? s : s > P.L ? s - P.L : 0; if (over) { ppx += sin(pyw) * over; ppz += cos(pyw) * over; } };
  function walk(width = 0.07) {
    const P = p.path, T = P.T / 2, tt = t / T, leg = floor(tt), back = (leg & 1) !== 0, q = (tt - leg) * T;
    const on = min(q, P.Tw), ta = P.ta;
    gs = on < ta ? (P.v * on * on) / (2 * ta) : on > P.Tw - ta ? P.L - (P.v * (P.Tw - on) * (P.Tw - on)) / (2 * ta) : P.v * (on - ta / 2);
    gw = smooth(0, 1, min(1, on / ta, (P.Tw - on) / ta)); if (q >= P.Tw) gw = 0;
    along(P, gs, back); const bx = ppx, bz = ppz, u = q > P.Tw ? (q - P.Tw) / P.turn : 0, way = p.r4 > 0.5 ? 1 : -1;
    let yaw = pyw;
    const D = P.cycle, h = p.h; gc = gs / D + 0.25;
    if (u > 0) { // turning on the spot in three small steps a foot
      const v = clamp((u - 0.12) / 0.76, 0, 1); yaw += way * PI * smooth(0, 1, v);
      for (let s = 0; s < 2; s++) {
        const g = s ? -1 : 1, o = v * 3 - ((s === 1) === (way > 0) ? 0 : 0.5), n = clamp(floor(o), 0, 2), f = clamp((o - n) * 2, 0, 1), a = way * (PI / 3) * (n + smooth(0, 1, f)) + pyw + g * 0.08;
        world(bx + cos(a - g * 0.08) * g * width * h, bz - sin(a - g * 0.08) * g * width * h, a, s, bx, bz, yaw); FL[s] = 0.045 * sin(PI * f); FP[s] = 0.2 * sin(PI * f);
      }
    } else for (let s = 0; s < 2; s++) {
      const g = s ? -1 : 1, c = gc + (s ? 0.5 : 0), n = floor(c), f = c - n, S = 0.58, s0 = (n - (s ? 0.5 : 0)) * D;
      along(P, s0, back); let fx = ppx + cos(pyw) * g * width * h, fz = ppz - sin(pyw) * g * width * h, fa = pyw;
      if (f > S) {
        const e = smooth(0, 1, ((f - S) / (1 - S)) ** 0.767); along(P, s0 + D, back);
        fx = mix(fx, ppx + cos(pyw) * g * width * h, e); fz = mix(fz, ppz - sin(pyw) * g * width * h, e); fa += (pyw - fa) * e;
        const k = (f - S) / (1 - S); FL[s] = 0.05 * sin(PI * k) * gw; FP[s] = (k < 0.6 ? mix(0.72, -0.1, smooth(0, 0.6, k)) : mix(-0.1, -0.3, smooth(0.6, 1, k))) * gw;
      } else { FL[s] = 0; FP[s] = (f < 0.1 ? -0.3 * (1 - smooth(0, 0.1, f)) : 0.72 * smooth(0.34, S, f)) * gw; }
      world(fx, fz, fa + g * 0.08, s, bx, bz, yaw);
    }
    RX = bx; RZ = bz; RC = cos(yaw); RS = sin(yaw);
    const ph = gc * TAU; py = 0.89; pyaw = -0.09 * cos(ph) * gw; cyaw = 0.17 * cos(ph) * gw; proll = 0.03 * sin(ph) * gw; croll = -0.02 * sin(ph) * gw; px = 0.018 * sin(ph) * gw; pz = 0.012; cpitch = 0.035 + 0.03 * gw;
    if (u > 0) hy = way * 0.7 * sin(PI * clamp(u * 1.15, 0, 1)); else hy = 0.35 * slow(0.19, 0);
    hp = 0.06 + 0.012 * cos(ph * 2) * gw;
  }
  function world(x, z, a, s, bx, bz, yaw) { const c = cos(yaw), n = sin(yaw), dx = (x - bx) / p.h, dz = (z - bz) / p.h; FX[s] = c * dx - n * dz; FZ[s] = n * dx + c * dz; FA[s] = wrapPi(a - yaw); }
  const swing = (s) => (s ? 1 : -1) * 0.62 * cos((gc - 0.03) * TAU) * gw; // arms go against the legs

  // eased pulse: up over a..b, held, down over c..d
  const pulse = (u, a, b, c, d) => smooth(a, b, u) * (1 - smooth(c, d, u));
  const G3 = new Float64Array(9);
  function toward(s, w, x, y, z, fx, fy, fz, hx, hy_, hz) { // free hand, from hanging (w 0) to a pose given for its palm (w 1)
    const g = s ? -1 : 1; pole(s, 0.45 * g, mix(-0.2, -1, w), mix(-1, -0.5, w));
    palm(s, mix(SX[s] + g * 0.05, x, w), mix(SY[s] - 0.575, y, w), mix(SZ[s] + 0.06, z, w) + 0.08 * sin(PI * w), mix(-0.1 * g, fx, w), mix(-1, fy, w), mix(0.18, fz, w), mix(-0.35 * g, hx, w), mix(0.1, hy_, w), mix(1, hz, w));
  }
  const speaking = () => smooth(-0.15, 0.35, sin(p.talkT * 0.42 + p.talkP) * p.talkS); // partners share the clock and take turns
  function converse(w) { // head for a talker: on the partner, nodding while listening
    const k = p.talkT;
    if (p.mate) lookAt(p.mx, p.my + 1.5 * p.mh, p.mz, 0.9); else { hy = 0.35 * p.talkS; hp = 0.05; }
    hy += 0.22 * tanh(3 * slow(0.37, 3)) * 0.6; hp += 0.05 * w * sin(k * 3.1 + p.r1 * 9) + 0.07 * (1 - w) * max(0, sin(k * 0.9 + p.r2 * 9)) * sin(k * 6); hr = 0.06 * slow(0.5, 5);
    cyaw += clamp(hy, -0.5, 0.5) * 0.35;
  }

  // ---- the acts
  const act = {
    stand() {
      stance(); if (p.umbrella >= 0 && p.act === 'stand') { body(); umbrellaIn(1, SX[1] + 0.03, 1.16, SZ[1] + 0.24, 0.6); hang(0); return; }
      const v = floor(p.r6 * 3); body();
      if (v === 0) { hang(0); hang(1); } else if (v === 1) { // hands held behind the back
        pole(0, 0.9, -0.4, -0.3); pole(1, -0.9, -0.4, -0.3);
        palm(1, px + 0.040, py - 0.005, pz - 0.195, 0.70, -0.71, -0.05, 0.71, 0.70, 0); // the right hand half closed, its wrist held by the left
        hand(0, false, px - 0.03, py + 0.055, pz - 0.232, -0.55, -0.83, 0, -0.83, 0.55, 0, 0, -0.085, 0.034);
      } else { // one hand on the hip
        const s = p.r1 > 0.5 ? 0 : 1, g = s ? -1 : 1; pole(s, g, -0.2, -0.55); palm(s, px + 0.172 * g, py + 0.105, pz + 0.03, -0.35 * g, -0.5, 0.8, 0.1 * g, 0.8, 0.5); hang(1 - s);
      }
    },
    talk() {
      if (p.seated) { act.sit_talk(); return; }
      const w = speaking(); stance(0.7); converse(w); cpitch += 0.03 * w; body();
      const a = t * 2.3 + p.r1 * 9, b = t * 1.7 + p.r2 * 9, m = 0.7 + 0.3 * sin(t * 0.7);
      const L = p.r5 > 0.5 ? 0 : 1, g = L ? -1 : 1;
      toward(L, w * m, SX[L] + 0.02 * g + 0.05 * sin(b), 1.12 + 0.06 * sin(a), SZ[L] + 0.31 + 0.04 * sin(b + 1), -0.35 * g, 0.35 + 0.2 * sin(a), 1, 0.5 * g, 0.75, 0.2);
      if (p.umbrella >= 0) umbrellaIn(1 - L, SX[1 - L] + 0.03 * g, 1.16, SZ[1 - L] + 0.24, 0.6);
      else if (p.r6 > 0.55) { pole(1 - L, -g, -0.2, -0.55); palm(1 - L, px - 0.172 * g, py + 0.105, pz + 0.03, 0.35 * g, -0.5, 0.8, -0.1 * g, 0.8, 0.5); } else toward(1 - L, w * 0.55 * (0.5 + 0.5 * sin(t * 0.9 + 2)), SX[1 - L] - 0.02 * g, 1.05 + 0.05 * sin(b), SZ[1 - L] + 0.27, 0.3 * g, 0.2, 1, -0.4 * g, 0.8, 0.2);
    },
    phone() {
      if (p.seated) { act.sit_read(); return; }
      stance(); const peek = pulse(fract(t * 0.07 + p.r2), 0.1, 0.14, 0.24, 0.3);
      if (p.r6 > 0.5) { hy = 0.1 * slow(0.3, 1); hp = mix(0.42, 0.05, peek); hy = mix(hy, 0.5, peek); body(); readPaper(0, 1.2 + (py - 0.88), 0.35, -0.42); return; }
      hy = mix(-0.12, 0.5, peek); hp = mix(0.5, 0.05, peek); visitor = 0.7; body(); // pocket radio, the other hand on the dial
      const x = -0.05, y = 1.17, z = 0.29; pole(1, -0.6, -1, -0.3); pole(0, 0.6, -1, -0.3);
      rot(M, 0.1, -0.7, 0); const zx = M[6], zy = M[7], zz = M[8], ux = M[3], uy = M[4], uz = M[5]; // face of the set looks back up at the eyes
      box(0x7a2f28, M, x, y, z, 0.085, 0.13, 0.032); box(0xc9b98e, M, x - zx * 0.0165 + ux * 0.028, y - zy * 0.0165 + uy * 0.028, z - zz * 0.0165 + uz * 0.028, 0.07, 0.05, 0.003); box(0x2a2624, M, x - zx * 0.0165 - ux * 0.028, y - zy * 0.0165 - uy * 0.028, z - zz * 0.0165 - uz * 0.028, 0.07, 0.045, 0.003);
      rod(STEEL, x + 0.035 + ux * 0.27, y + uy * 0.27, z + uz * 0.27, x + 0.035 + ux * 0.06, y + uy * 0.06, z + uz * 0.06, 0.0022);
      palm(1, x - 0.028 + zx * 0.017, y - 0.015 + zy * 0.017, z + zz * 0.017, 0.75, 0.45, 0.35, -0.5, 0.8, 0.1);
      const d = 0.01 * sin(t * 2.2) * (1 - peek); hand(0, false, x + 0.05, y + 0.03 + d, z + 0.01, -0.8, 0.1, 0.55, 0.1, 0.9, -0.3, 0.01, -0.15, 0.02);
    },
    smoke() {
      const u = fract(t / 11 + p.r2), a = pulse(u, 0.05, 0.17, 0.3, 0.43); if (p.seated) { if (p.stool) stool(); seatedPose(0.12, 0.5); hy = 0.5 * tanh(2 * slow(0.2, 0)); } else stance(); hp = 0.04 - 0.16 * pulse(u, 0.34, 0.4, 0.5, 0.6); hy *= 1 - a; visitor = 1 - a; body();
      const fx = 0.85, fy = 0.45; // filter on the palm side of the fingertips, brought to the lips
      pole(1, mix(-0.5, -0.9, a), -1, mix(-0.4, 0.1, a));
      hand(1, false, mix(SX[1] - 0.02, mx - 0.006, a), mix(p.seated ? KY[1] + 0.2 : 0.98, my, a), mix(SZ[1] + (p.seated ? 0.24 : 0.27), mz + 0.012, a) + 0.05 * sin(PI * a), mix(0.25, fx, a), mix(-0.15, fy, a), mix(1, 0.1, a), mix(0.3, -0.45, a), mix(0.9, 0.85, a), mix(0.1, 0.1, a), 0.021, -0.135, 0.034);
      inHand(1, 0.021, -0.135, 0.034); const x = ox, y = oy, z = oz; inHand(1, 0.021, -0.135, -0.04); rod(0xd8d4c8, x, y, z, ox, oy, oz, 0.0042);
      inHand(1, 0.021, -0.135, -0.047); rod(EMBER, mix(ox, x, 0.1), mix(oy, y, 0.1), mix(oz, z, 0.1), ox, oy, oz, 0.0036 + 0.0012 * a);
      if (p.seated) onThigh(0, 0.7); else if (p.r6 > 0.5) { pole(0, 1, -0.2, -0.55); palm(0, px + 0.172, py + 0.105, pz + 0.03, -0.35, -0.5, 0.8, 0.1, 0.8, 0.5); } else hang(0);
    },
    sit() {
      const v = p.r6; if (p.stool) stool(); hy = 0.5 * tanh(2 * slow(0.2, 0)); hp = 0.08;
      if (v < 0.45 && !(p.skirt > 0)) { // elbows on the knees, hands together
        seatedPose(0.42, 0.7); hp = 0.12; body();
        for (let s = 0; s < 2; s++) { const g = s ? -1 : 1; pole(s, 0.9 * g, -0.9, -0.1); palm(s, 0.012 * g, KY[0] * 0.5 + KY[1] * 0.5 + 0.13 + 0.012 * g, KZ[0] * 0.5 + KZ[1] * 0.5 + 0.1, -0.75 * g, 0.05, 0.75, 0.15 * g, 1, -0.2); }
      } else { seatedPose(0.06, 0.5); body(); onThigh(0, 0.72); onThigh(1, 0.66); }
    },
    sit_talk() {
      if (p.stool) stool(); const w = speaking(); seatedPose(0.1 + 0.06 * w, 0.5); converse(w); body();
      const L = p.r5 > 0.5 ? 0 : 1, g = L ? -1 : 1, a = t * 2.3 + p.r1 * 9, k = w * (0.7 + 0.3 * sin(t * 0.7));
      const hx = px + g * Z.hipX, x0 = mix(hx, KX[L], 0.72), y0 = mix(py, KY[L], 0.72) + 0.083 + (p.skirt > 0 ? 0.012 : 0), z0 = mix(pz, KZ[L], 0.72); pole(L, 0.75 * g, -0.7, -0.6);
      palm(L, mix(x0, SX[L] + 0.03 * sin(a * 0.7), k), mix(y0, SY[L] - 0.2 + 0.05 * sin(a), k), mix(z0, SZ[L] + 0.33, k), mix(-0.35 * g, -0.3 * g, k), mix(-0.12, 0.4 + 0.2 * sin(a), k), 1, mix(-g, 0.4 * g, k), mix(0.001, 0.8, k), mix(-0.35, 0.2, k));
      onThigh(1 - L, 0.62);
    },
    sit_read() {
      if (p.stool) stool(); const peek = pulse(fract(t * 0.05 + p.r2), 0.1, 0.13, 0.2, 0.25); seatedPose(0.02, 0.45); hy = mix(0.12 * slow(0.35, 1), 0.5, peek); hp = mix(0.36, 0, peek); visitor = 0.8; body();
      readPaper(0, py + 0.44, 0.34, -0.4);
    },
    eat() {
      if (p.stool) stool(); const u = fract(t / 4.4 + p.r2), a = pulse(u, 0.3, 0.42, 0.55, 0.68), look = pulse(fract(t * 0.045 + p.r3), 0.1, 0.14, 0.24, 0.3) * (1 - a);
      seatedPose(0.2, 0.45); hp = mix(0.34, 0.05, look); hy = mix(0, p.mate ? clamp(atan2(p.mx, p.mz), -0.9, 0.9) : 0.4, look); visitor = 0.35 * (1 - a); body();
      const bx = 0.035, by = my - 0.115 - 0.02 * (1 - a), bz = mz + 0.115; pole(0, 0.7, -1, -0.2); pole(1, -0.75, -1, -0.1);
      put(K.bowl, CHINA, ID, bx, by, bz, 0.062, 0.055, 0.062); rod(0xd9d6c6, bx, by - 0.012, bz, bx, by - 0.02, bz, 0.056);
      hand(0, false, bx + 0.012, by - 0.052, bz, -0.75, 0.15, 0.6, 0.6, -0.1, 0.75, 0.0, -0.095, 0.022);
      const stir = (1 - a) * smooth(0, 0.05, u), tx = mix(bx - 0.012 + 0.016 * sin(t * 7) * stir, mx - 0.004, a), ty = mix(by - 0.005 + 0.008 * sin(t * 9) * stir, my - 0.002, a), tz = mix(bz, mz + 0.004, a); // chopstick tips
      hand(1, false, tx, ty, tz, mix(0.72, 0.8, a), mix(-0.62, -0.08, a), mix(-0.12, -0.5, a), mix(0.45, 0.1, a), mix(0.75, 1, a), mix(0.35, 0.1, a), 0.020, -0.235, 0.075);
      for (let k = -1; k <= 1; k += 2) { inHand(1, 0.040 + 0.003 * k, 0.034, 0.018 + 0.005 * k); const x = ox, y = oy, z = oz; inHand(1, 0.020 + 0.002 * k, -0.235, 0.075); rod(0x9c8256, x, y, z, ox, oy, oz, 0.0028); }
    },
    cook() {
      stance(0.5); const u = fract(t / 6.5 + p.r2), toss = pulse(u, 0.7, 0.76, 0.8, 0.9), a = t * 3.4 + p.r1 * 9; cpitch = 0.17; hp = 0.42; hy = mix(0, 0.45 * slow(0.2, 1), 0.4); visitor = 0.6; cyaw = 0.05 * sin(a) * (1 - toss); body();
      const X = 0.02, rim = clamp(p.rim, 0.8, 1.08), Y = rim + 0.05 * toss, zc = WOK[1] - 0.03 * toss; rot(M, 0, -0.3 * toss, 0);
      if (p.prop !== 'none') { put(K.bowl, 0x3a3c3e, M, X, Y, zc, 0.21, 0.105, 0.21); rod(0x7c8b4c, X, Y - 0.05, zc, X, Y - 0.062, zc, 0.155); }
      const hx = 0.22, hz = zc - 0.2, hyy = Y + 0.05; rod(0x5a4632, X + 0.13, Y - 0.005, zc - 0.13, hx + 0.03, hyy + 0.01, hz - 0.03, 0.012);
      pole(0, 0.8, -1, -0.4); grip(0, hx - 0.01, hyy - 0.005, hz + 0.01, -0.3, -0.5, 1, 0.68, 0.33, -0.65);
      const k = 1 - toss, lx = X - 0.03 + 0.085 * cos(a) * k, lz = zc - 0.01 + 0.075 * sin(a) * k, ly = Y - 0.045 + 0.03 * toss, gx = -0.15 + 0.03 * cos(a) * k, gy = rim + 0.16 + 0.06 * toss, gz = 0.33 + 0.03 * sin(a) * k; // ladle
      const dx = gx - lx, dy = gy - ly, dz = gz - lz; pole(1, -0.85, -0.7, -0.3); grip(1, gx, gy, gz, 0.45, -0.35, 1, dx, dy, dz);
      rod(STEEL, gx + dx * 0.35, gy + dy * 0.35, gz + dz * 0.35, lx, ly, lz, 0.0055); put(K.bowl, STEEL, ID, lx, ly + 0.018, lz, 0.042, 0.026, 0.042);
    },
    serve() {
      stance(0.6); const u = fract(t / 7.5 + p.r2), a = pulse(u, 0.15, 0.32, 0.5, 0.66); if (p.mate) lookAt(p.mx, p.my + 1.5 * p.mh, p.mz, 0.8 * (0.35 + 0.65 * a)); else hy *= 0.5; hp = mix(0.3, hp, 0.3 + 0.7 * a); cpitch = 0.05 + 0.2 * a; body();
      const x = 0, y = mix(1.03, 1.1, a), z = mix(0.27, 0.53, a); put(K.bowl, CHINA, ID, x, y, z, 0.075, 0.062, 0.075); rod(0xb08a52, x, y - 0.014, z, x, y - 0.02, z, 0.068);
      for (let s = 0; s < 2; s++) { const g = s ? -1 : 1; pole(s, 0.7 * g, -1, -0.3); palm(s, x + 0.055 * g, y - 0.035, z - 0.005, -0.45 * g, 0.12, 1, 0.55 * g, 0.75, 0.15); }
    },
    choose() { // over a stall: reaches for a piece of fruit, holds it up, puts it back; shopping basket in the other hand
      stance(0.5); const n = t / 7 + p.r2, u = fract(n), side = 0.34 * (fract(floor(n) * 0.618 + p.r1) - 0.5), take = pulse(u, 0.05, 0.18, 0.86, 0.97), up = pulse(u, 0.3, 0.44, 0.72, 0.84);
      cpitch = 0.08 + 0.15 * take * (1 - up); hp = mix(0.5, 0.34, up); hy = mix(side, -0.12, up); visitor = 0.7; body();
      const top = clamp(p.rim, 0.55, 1.08) + 0.075, low = take * (1 - up), x = mix(mix(-0.2, side - 0.06, take), -0.07, up), y = mix(mix(0.95, top, take), 1.2, up), z = mix(mix(0.2, 0.5, take), 0.31, up);
      pole(1, -0.85, -0.7, -0.3); palm(1, x, y, z, 0.3, mix(-0.15, 0.25, up), 1, 0.45 * up, mix(-1, 0.8, up), 0.1);
      if (u > 0.2 && u < 0.86) put(K.bowl, p.r1 < 0.5 ? 0xb8752e : 0x7f9a45, ID, x + 0.01, y + mix(-0.05, 0.045, up) - 0.01 * low, z + 0.01, 0.036, 0.034, 0.036);
      pole(0, 0.8, -1, -0.5); grip(0, 0.23, 0.93, 0.12, 0.1, -0.6, 0.8, 0, 0.2, 1);
      put(K.bowl, WICKER, ID, 0.25, 0.7, 0.13, 0.13, 0.12, 0.17); rod(WICKER, 0.25, 0.74, -0.03, 0.25, 0.92, 0.08, 0.007); rod(WICKER, 0.25, 0.74, 0.29, 0.25, 0.92, 0.17, 0.007); rod(WICKER, 0.25, 0.92, 0.08, 0.25, 0.92, 0.17, 0.007);
    },
    sweep() {
      const a = t * 2.05 + p.r1 * 9, s = sin(a), up = max(0, -cos(a)); py = 0.85; px = 0.03 * s; FZ[0] = 0.16; FZ[1] = -0.14; FX[0] = 0.12; FX[1] = -0.12; FA[0] = 0.12; FA[1] = -0.45; pz = 0.02;
      cpitch = 0.3; cyaw = 0.22 * s; pyaw = 0.08 * s; hp = 0.42; hy = 0.18 * s + 0.2 * slow(0.17, 1); visitor = 0.8; body();
      const x0 = 0.05 + 0.34 * s, y0 = 0.03 + 0.05 * up * up, z0 = 0.72 - 0.06 * s * s, x1 = 0.1 + 0.02 * s, y1 = 1.32, z1 = 0.2, dx = x1 - x0, dy = y1 - y0, dz = z1 - z0;
      rod(BAMBOO, x1, y1, z1, x0 + dx * 0.24, y0 + dy * 0.24, z0 + dz * 0.24, 0.0135);
      for (let k = -2; k <= 2; k++) { const w = k * 0.045; bone(K.box, k & 1 ? 0x7d6a3c : 0x92794a, x0 + dx * 0.29 + w * 0.12, y0 + dy * 0.29, z0 + dz * 0.29, x0 + w - 0.03 * cos(a), y0 - 0.02, z0 + 0.02 * abs(w) * 10, 1, 0, 0, 1, 0.034, 0.028); fixBox(); }
      const at = (h, u, fx, hs) => { pole(h, 0.9 * (h ? -1 : 1), -0.7, -0.35); grip(h, x0 + dx * u, y0 + dy * u, z0 + dz * u, fx, -0.15, 1, dx * hs, dy * hs, dz * hs); };
      at(0, 0.9, -0.5, 1); at(1, 0.66, 0.6, 1);
    },
    fish() {
      stance(0.5); hp = 0.2; hy *= 0.5; body(); const tug = pulse(fract(t / 17 + p.r2), 0.5, 0.52, 0.54, 0.62), w = 0.012 * sin(t * 0.9 + p.r1 * 9);
      const dx = 0.04, dy = 0.42 + w + 0.1 * tug, dz = 0.9, l = sqrt(dx * dx + dy * dy + dz * dz), ux = dx / l, uy = dy / l, uz = dz / l, x = -0.1, y = 0.98, z = 0.13;
      let bx = x - ux * 0.08, by = y - uy * 0.08, bz = z - uz * 0.08; const seg = [0.75, 0.95, 0.8, 0.75], rad = [0.013, 0.0095, 0.0065, 0.004]; let d = 0;
      for (let k = 0; k < 4; k++) { const n = seg[k]; d += [0, 0.05, 0.13, 0.24][k]; const vy = uy - d, m = sqrt(ux * ux + vy * vy + uz * uz), ex = bx + (ux / m) * n, ey = by + (vy / m) * n, ez = bz + (uz / m) * n; rod(k ? 0x8d7a50 : 0x3c332a, bx, by, bz, ex, ey, ez, rad[k]); bx = ex; by = ey; bz = ez; }
      const fz = bz + 0.15 + 0.05 * sin(t * 0.6), fx = bx + 0.06 * sin(t * 0.47); rod(0x9aa6ac, bx, by, bz, fx, -1.6, fz, 0.0013); rod(0xb8462c, fx, -1.52, fz, fx, -1.62, fz, 0.018);
      pole(1, -0.8, -0.8, -0.5); grip(1, x, y, z, 0.35, 0.1, 1, ux, uy + 0.001, uz + 0.0); pole(0, 0.9, -0.9, -0.1); grip(0, x + ux * 0.32, y + uy * 0.32, z + uz * 0.32, -0.8, 0.35, 0.3, ux, uy, uz);
      rod(0x5a5f63, x + ux * 0.14, y + uy * 0.14 - 0.055, z + uz * 0.14, x + ux * 0.14, y + uy * 0.14 - 0.012, z + uz * 0.14, 0.03);
    },
    lean() {
      const w = 0.02 * slow(0.2, 1); FZ[0] = -0.16; FZ[1] = -0.3; FX[0] = 0.1; FX[1] = -0.06; FA[0] = 0.15; FA[1] = -0.3; if (p.r1 > 0.5) FP[1] = 0.45; px = 0.03 + w; pz = -0.07; py = 0.85; ppitch = 0.14; proll = 0.05; cpitch = 0.56; croll = -0.02;
      hp = 0.06 + 0.06 * slow(0.3, 2); hy = 0.6 * tanh(2 * slow(0.17, 0)); body();
      const y = RAIL[0], z = RAIL[1]; // forearms across the rail, one hand over the other
      for (let s = 0; s < 2; s++) { const g = s ? -1 : 1; pole(s, 0.8 * g, -1, -0.15); hand(s, false, 0.045 * g, y + 0.048 + (s ? 0.026 : 0), z + 0.07 - 0.02 * s, -0.9 * g, s ? -0.05 : 0.02, 0.45, -0.45 * g, 0.25, -0.9, 0, 0, 0); }
    },
    crouch() { // flat-footed squat, busy with something on the ground
      free = false; const child = p.child; py = 0.27; pz = -0.18; ppitch = 0.2; cpitch = p.child ? 0.8 : 0.78; kneeOut = 0.45; hp = 0.52 + 0.05 * slow(0.6, 1); hy = 0.2 * slow(0.4, 2); visitor = 0.9;
      FX[0] = 0.14; FX[1] = -0.14; FA[0] = 0.4; FA[1] = -0.4; FZ[0] = 0.02; FZ[1] = -0.02; body();
      const a = t * 1.9 + p.r1 * 9, cx = 0.02, cz = 0.43;
      if (child) { // drawing on the ground with a stick, one arm round the knee
        const x = cx + 0.06 * sin(a * 0.8), z = 0.37 + 0.035 * sin(a * 1.3); pole(1, -0.9, 0, -0.2); grip(1, x - 0.05, 0.13, z - 0.07, 0.3, -0.6, 1, -0.3, 1, -0.45); rod(WOOD, x - 0.08, 0.23, z - 0.115, x, 0.004, z, 0.006);
        pole(0, 0.55, -1, -0.5); palm(0, KX[0] - 0.09, KY[0] + 0.045, KZ[0] + 0.05, -0.75, -0.45, 0.5, -0.5, 0.2, -0.8); for (let k = 0; k < 3; k++) rod([0x7d9a94, 0xb39a62, 0x9a5a48][k], 0.12 + 0.05 * k, 0.022, 0.42 + 0.06 * sin(k * 5), 0.12 + 0.05 * k, 0.002, 0.42 + 0.06 * sin(k * 5), 0.014);
      } else { // washing greens in a basin
        put(K.bowl, 0x6f8a8c, ID, cx, 0.15, cz, 0.19, 0.145, 0.19); rod(0x4c5f58, cx, 0.115, cz, cx, 0.105, cz, 0.165);
        for (let s = 0; s < 2; s++) { const g = s ? -1 : 1; pole(s, g, 0.1, -0.3); palm(s, cx + g * (0.05 + 0.02 * sin(a + s)), 0.135 + 0.012 * sin(a * 1.4 + s * 2), cz - 0.05 + 0.025 * sin(a + s * PI), -0.4 * g, -0.55, 1, 0.2 * g, 0.9, 0.5); }
        for (let k = 0; k < 4; k++) { rot(M, k * 1.9, 0.5, 0.4 * sin(a + k)); box(k & 1 ? 0x5d7a3c : 0x77924a, M, cx + 0.06 * sin(k * 2.2 + 0.3 * sin(a)), 0.122, cz + 0.06 * cos(k * 2.2), 0.11, 0.012, 0.045); }
      }
    },
    mend() { // a shoe on the lap, needle and thread drawn up and pushed back
      if (p.erhu) { // the place has set up the erhu: left hand slides on the neck, right hand draws the bow
        if (p.stool) stool(); seatedPose(0.08, 0.45); const b = sin(t * 2.1) * 0.02, v = 0.95 + 0.09 * slow(1.3, 1); hy = 0.22 + 0.15 * slow(0.4, 2); hp = 0.2 + 0.05 * sin(t * 1.05); croll = 0.03 * sin(t * 1.05); body();
        pole(0, 0.8, -1, -0.2); grip(0, 0.185 / p.h, v / p.h, 0.222 / p.h, -0.5, 0.15, 0.6, 0.03, 1, -0.05); pole(1, -0.8, -0.9, -0.3); hand(1, true, -0.17 / p.h + b, 0.66 / p.h, 0.3 / p.h, 0.35, -0.75, 0.55, 1, -0.06, 0, 0, -0.083, 0.025); return;
      }
      if (p.stool) stool(); seatedPose(0.24, 0.35); const u = fract(t / 2.6 + p.r2), a = pulse(u, 0.15, 0.5, 0.6, 0.95); hp = 0.5; hy = 0.08 * slow(0.3, 1); visitor = 0.8; body();
      const x = 0.05, y = py + 0.24, z = 0.27; rot(M, -1.1, 0.15, 0.1); held = true; put(K.shoe, 0x3a2a20, M, x, y, z, 1.02, 1.02, 1.02); held = false;
      pole(0, 0.85, -0.8, -0.2); pole(1, -0.85, -0.8, -0.2); palm(0, x + 0.045, y - 0.045, z + 0.02, -0.8, -0.05, 0.6, 0.4, 0.6, 0.55);
      const nx_ = x - 0.075 - 0.13 * a, ny_ = y + 0.005 + 0.15 * a, nz_ = z + 0.02 - 0.02 * a; hand(1, false, nx_, ny_, nz_, 0.8, -0.35, 0.45, 0.25, 0.85, 0.3, 0.04, -0.13, 0.032);
      inHand(1, 0.04, -0.135, 0.034); rod(0xcfc9b8, ox, oy, oz, x - 0.05, y - 0.02, z + 0.015, 0.0014);
    },
    play_board() {
      if (p.stool) stool(); const n = t / 11 + p.r2, c = floor(n), u = n - c, odd = c & 1, a = pulse(u, 0.42, 0.52, 0.66, 0.78), m = smooth(0.54, 0.62, u);
      seatedPose(0.22 + 0.1 * a, 0.5); hp = 0.42 - 0.3 * pulse(u, 0.84, 0.88, 0.95, 1); hy = p.mate ? 0.3 * pulse(u, 0.84, 0.88, 0.95, 1) * atan2(p.mx, p.mz) : 0; visitor = 0.6; body();
      const y = p.table, ax = -0.09, az = 0.44, bx = 0.03, bz = 0.52, q = odd ? 1 - m : m, x = mix(ax, bx, q), z = mix(az, bz, q), lift = 0.04 * sin(PI * m);
      rod(0xc8b284, x, y + 0.012 + lift, z, x, y + lift, z, 0.015);
      const hx = px - Z.hipX, x0 = mix(hx, KX[1], 0.7), y0 = mix(py, KY[1], 0.7) + 0.1, z0 = mix(pz, KZ[1], 0.7); pole(1, -0.9, -0.6, -0.4);
      hand(1, false, mix(x0, x, a), mix(y0, y + 0.022 + lift, a) + 0.09 * sin(PI * a), mix(z0, z, a), mix(0.3, 0.25, a), mix(-0.1, -0.75, a), 1, mix(1, 0.75, a), mix(0.1, 0.1, a), mix(-0.3, -0.1, a), 0.03, mix(-0.09, -0.155, a), mix(0.02, 0.03, a));
      // chin in the other hand, elbow on the knee side
      if (p.r6 > 0.4) { pole(0, 0.5, -1, 0.1); hand(0, false, mx + 0.012, my - 0.052, mz - 0.012, -0.3, 0.9, -0.35, 0.55, 0.45, 0.2, 0.01, -0.11, 0.02); } else onThigh(0, 0.7);
    },
    draw() { // bent over a sheet on a table: short pencil strokes that wander, now and then the head comes up to look at it whole
      if (p.stool) stool(); const u = fract(t / 13 + p.r2), up = pulse(u, 0.66, 0.74, 0.88, 0.97), a = t * 1.7 + p.r1 * 9, on = 1 - up;
      seatedPose(0.2, 0.3); cpitch = mix(0.44, 0.28, up) + 0.01 * slow(0.5, 1); cyaw = 0.08; croll = 0.04; hp = mix(0.8, 0.5, up); hy = 0.02 + 0.04 * slow(0.3, 1); hr = 0.09 * on; visitor = 0.55 * up; body();
      const y = p.table + 0.004, lift = 0.012 * smooth(0.55, 0.85, sin(a * 0.9)) + 0.05 * up; // the point leaves the paper between strokes
      const x = -0.045 + 0.05 * sin(a * 0.23) + 0.011 * sin(a * 2.9) * on, z = 0.655 + 0.03 * sin(a * 0.17 + 1) + 0.009 * sin(a * 3.7 + 0.6) * on;
      const dx = -0.28, dy = 0.86, dz = -0.42; // pencil, point to end
      pole(1, -0.8, -0.6, -0.2); hand(1, false, x + dx * 0.042, y + lift + dy * 0.042, z + dz * 0.042, 0.42, -0.52, 0.72, 0.62, 0.7, 0.12, 0.018, -0.122, 0.036);
      rod(0xb8862c, x + dx * 0.165, y + lift + dy * 0.165, z + dz * 0.165, x + dx * 0.02, y + lift + dy * 0.02, z + dz * 0.02, 0.0044); rod(0x1a1a1c, x + dx * 0.021, y + lift + dy * 0.021, z + dz * 0.021, x, y + lift, z, 0.002);
      pole(0, 0.95, -0.3, -0.3); palm(0, 0.2, y + 0.018, 0.6, -0.42, -0.06, 0.9, -0.9, 0.0, -0.42); // the other hand keeps the sheet still
    },
    umbrella() { stance(); body(); umbrellaIn(1, SX[1] + 0.03, 1.16, SZ[1] + 0.24, 0.6); if (p.r6 > 0.5) { hang(0); } else { pole(0, 0.9, -0.7, -0.4); palm(0, px + 0.05, py + 0.2, pz + 0.15, -0.95, 0.1, 0.25, 0.1, 0.95, 0.1); } },
    taichi() {
      const a = t * 0.5 + p.r1 * TAU, w = sin(a); FX[0] = 0.27; FX[1] = -0.27; FA[0] = 0.25; FA[1] = -0.25; px = 0.13 * w; py = 0.775; kneeOut = 0.35; cyaw = 0.45 * w; pyaw = 0.12 * w; cpitch = 0.0; hy = 0.75 * w; hp = 0.03; visitor = 0.3; body();
      for (let s = 0; s < 2; s++) { // cloud hands: two wheels in front of the chest, half a turn apart
        const g = s ? -1 : 1, b = a + (s ? PI : 0) + 0.35, c = pyaw + cyaw, x = g * 0.05 + 0.24 * sin(b), y = 1.07 + 0.2 * cos(b) * 1, z = 0.4, up = smooth(-0.6, 0.6, cos(b)); pole(s, g, -0.8, 0.1);
        palm(s, px + cos(c) * x + sin(c) * z, y, pz + cos(c) * z - sin(c) * x, -g * 0.9, mix(-0.1, 0.45, up), 0.25, g * 0.2, 1, 0.1);
      }
    },
    wave() {
      const u = fract(t / 9 + p.r2), a = pulse(u, 0.02, 0.1, 0.5, 0.62), k = sin(t * 7) * a; stance(0.6); hy = mix(hy, 0, a); hp = mix(0.03, -0.06, a); croll -= 0.05 * a; body();
      toward(1, a, SX[1] - 0.14 + 0.09 * k, SY[1] + 0.42, SZ[1] + 0.13, -0.15 + 0.45 * k, 1, 0.05, 1, 0.1, 0.05); hang(0);
    },
    carry() {
      const boxed = p.load === 'box'; walk(0.075); hp += 0.02; if (boxed) { cpitch = -0.05 + 0.02 * gw; pyaw *= 0.5; cyaw *= 0.4; } else { cyaw *= 0.5; cpitch += 0.05; } body();
      const b = 0.012 * cos(gc * TAU * 2 - 0.6) * gw;
      if (boxed) {
        const x = wx, y = 1.05 + (py - 0.88) + b * 0.5, z = 0.33; rot(M, pyaw + cyaw, -0.05, 0);
        if (!WALKING) {
          box(0x7a6244, M, x, y, z, 0.42, 0.25, 0.3);
          for (let k = -1; k <= 1; k += 2) for (let j = -1; j <= 1; j += 2) box(0x5c4830, M, x + 0.16 * k, y, z + 0.153 * j, 0.045, 0.256, 0.01); box(0x9a8a62, M, x, y + 0.127, z, 0.3, 0.004, 0.2);
        } else { // on foot one stands beside it: a slatted crate of bottles
          const X = M[0], Xy = M[1], Xz = M[2], Y = M[3], Yy = M[4], Yz = M[5], Zx = M[6], Zy = M[7], Zz = M[8], at = (a, b_, c) => { ox = x + a * X + b_ * Y + c * Zx; oy = y + a * Xy + b_ * Yy + c * Zy; oz = z + a * Xz + b_ * Yz + c * Zz; };
          const slat = (c, a, b_, d, sx, sy, sz) => { at(a, b_, d); box(c, M, ox, oy, oz, sx, sy, sz); };
          slat(0x4a3820, 0, -0.118, 0, 0.40, 0.012, 0.28); slat(0x17130e, 0, -0.02, 0, 0.39, 0.17, 0.27);
          for (let r = 0; r < 3; r++) { const yy = -0.085 + 0.082 * r, c = [0x8a6c42, 0x7c5f39, 0x93754a][r]; for (let j = -1; j <= 1; j += 2) { slat(c, 0, yy, 0.146 * j, 0.42, 0.066, 0.011); slat(r === 1 ? 0x8a6c42 : 0x7a5d38, 0.205 * j, yy, 0, 0.011, 0.066, 0.282); } }
          for (let k = -1; k <= 1; k += 2) for (let j = -1; j <= 1; j += 2) slat(0x6a5030, 0.188 * k, -0.002, 0.134 * j, 0.022, 0.236, 0.014);
          for (let k = 0; k < 4; k++) for (let j = 0; j < 3; j++) { const a = -0.138 + 0.092 * k, d = -0.086 + 0.086 * j; at(a, 0.06, d); const x0 = ox, y0 = oy, z0 = oz; at(a, 0.125, d); const x1 = ox, y1 = oy, z1 = oz; at(a, 0.176, d); rod(0x2c5038, x0, y0, z0, x1, y1, z1, 0.031); rod(0x2c5038, x1, y1, z1, ox, oy, oz, 0.0125); at(a, 0.183, d); const x2 = ox, y2 = oy, z2 = oz; at(a, 0.172, d); rod(0xb9a878, ox, oy, oz, x2, y2, z2, 0.0148); }
        }
        for (let s = 0; s < 2; s++) { const g = s ? -1 : 1; pole(s, 0.7 * g, -1, -0.5); hand(s, false, x + 0.165 * g, y - 0.128, z + 0.085, -0.30 * g, -0.05, 1, 1 * g, 0.12, 0.3 * g, 0, -0.09, 0.012); }
      } else { // shoulder pole, a basket fore and aft
        const x = SX[1] + 0.015, y = SY[1] + 0.072, z = SZ[1], e = 0.8; let qx = x, qy = y + 0.012;
        for (let g = -1; g <= 1; g += 2) {
          const ey = qy - 0.05 + b * 1.6, ez = z + g * e, sw = 0.05 * sin(gc * TAU + g) * gw, tz = ez + sw, by = ey - 0.72; rod(BAMBOO, qx, qy, z, qx, ey, ez, 0.0155);
          for (let k = 0; k < 3; k++) { const a = (k / 3) * TAU + 0.5; rod(0x6d5a38, qx, ey, ez - 0.03 * g, qx + 0.19 * sin(a), by, tz + 0.19 * cos(a), 0.0035); }
          put(K.bowl, WICKER, ID, qx, by, tz, 0.2, 0.19, 0.2);
          if (WALKING) { // on foot: woven bands and a bound rim, heaped with greens fore and oranges aft, not a lid with blocks on it
            for (const [dy, r, c, t] of [[0, 0.203, 0x6a5230, 0.009], [-0.05, 0.19, 0x5c4628, 0.0045], [-0.1, 0.162, 0x5c4628, 0.0045]]) for (let k = 0; k < 16; k++) { const a = (k / 16) * TAU, a1 = a + TAU / 16; rod(c, qx + r * sin(a), by + dy, tz + r * cos(a), qx + r * sin(a1), by + dy, tz + r * cos(a1), t); }
            rod(g > 0 ? 0x26341c : 0x6a4216, qx, by - 0.04, tz, qx, by - 0.055, tz, 0.175);
            for (let k = 0; k < 24; k++) { const q = sqrt((k + 0.5) / 24) * (g > 0 ? 0.155 : 0.145), a = k * 2.4, yy = by - 0.022 + 0.05 * (1 - q / 0.16) + 0.008 * sin(k * 7);
              if (g > 0) { rot(M, a, 0.25 + 0.5 * sin(k * 5), 0.3 * sin(k * 3)); put(K.ball, [0x587a34, 0x6c9040, 0x4a6a30, 0x86a44c][k % 4], M, qx + q * sin(a), yy, tz + q * cos(a), 0.03, 0.017, 0.062); }
              else put(K.ball, [0xc8761e, 0xb86418, 0xd48a2c][k % 3], ID, qx + q * sin(a), yy, tz + q * cos(a), 0.037, 0.034, 0.037); }
          } else { rod(g > 0 ? 0x5f7a3e : 0xa9702f, qx, by - 0.012, tz, qx, by - 0.03, tz, 0.182);
          for (let k = 0; k < 5; k++) { const a = k * 2.4; rot(M, a, 0.35, 0.3 * sin(k * 3)); box(g > 0 ? (k & 1 ? 0x6e8b45 : 0x55703a) : (k & 1 ? 0xb87a34 : 0x96602a), M, qx + 0.085 * sin(a), by + 0.012, tz + 0.085 * cos(a), 0.12, 0.05, 0.08); } }
        }
        pole(1, -0.8, -1, 0.2); grip(1, qx, qy - 0.012, z + 0.24, 0.75, 0.55, 0.15, 0, 0.06, -1); hang(0, swing(0) * 0.8);
      }
    },
    push_cart() {
      walk(0.08); cpitch = 0.2 + 0.05 * gw; pyaw *= 0.6; cyaw *= 0.15; croll = 0; hp = 0.02; body();
      const y = 0.96, z = 0.47, cz = 1.2, b = 0.004 * sin(gs * 31) * gw, W = 0.34;
      rod(WOOD, -0.33, y, z, 0.33, y, z, 0.016); for (let g = -1; g <= 1; g += 2) { rod(WOOD, g * 0.3, y, z, g * 0.3, 0.58 + b, 0.86, 0.018); rod(WOOD, g * 0.3, 0.55, 0.84, g * 0.3, 0.56 + b, 1.72, 0.02); }
      box(0x74583a, ID, 0, 0.585 + b, cz + 0.06, 0.68, 0.03, 0.96); for (let g = -1; g <= 1; g += 2) box(0x5f4830, ID, g * W, 0.65 + b, cz + 0.06, 0.022, 0.1, 0.96); box(0x5f4830, ID, 0, 0.65 + b, 1.735, 0.68, 0.1, 0.022);
      if (WALKING) { // on foot the load is looked into: slatted crates, two filled sacks and the cord over them, not bare blocks
        const crate = (x, y_, z_, w, h, d, c) => { box(0x2a2014, ID, x, y_, z_, w - 0.03, h - 0.02, d - 0.03);
          for (let k = -1; k <= 1; k++) { const yy = y_ + k * h * 0.34; for (const s of [-1, 1]) { box(c, ID, x, yy, z_ + s * d / 2, w, h * 0.24, 0.012); box(c, ID, x + s * w / 2, yy, z_, 0.012, h * 0.24, d); } }
          for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(0x5a4428, ID, x + sx * (w / 2 - 0.012), y_, z_ + sz * (d / 2 - 0.012), 0.03, h + 0.012, 0.03);
          for (let k = -1; k <= 1; k++) box(c, ID, x + k * w * 0.32, y_ + h / 2, z_, w * 0.27, 0.012, d); };
        crate(-0.15, 0.73 + b, 1.02, 0.32, 0.26, 0.34, 0x8a6c46); crate(0.17, 0.7 + b, 1.0, 0.27, 0.2, 0.3, 0x9a7e54); crate(-0.1, 0.94 + b, 1.03, 0.26, 0.15, 0.26, 0x80623c);
        for (const [x, y_, z_, turn] of [[-0.01, 0.69, 1.33, 0.1], [0.02, 0.685, 1.57, -0.14], [-0.03, 0.83, 1.45, 0.05]]) { // two sacks side by side across the bed, one on top, ends tied
          rot(M, turn, 0, 0); put(K.ball, 0x7c6840, M, x, y_ + b, z_, 0.29, 0.095, 0.125);
          for (const e of [-1, 1]) rod(0x6a5834, x + e * 0.27 * cos(turn), y_ + b, z_ - e * 0.27 * sin(turn), x + e * 0.325 * cos(turn), y_ + 0.045 + b, z_ - e * 0.325 * sin(turn), 0.018); }
        for (const z_ of [1.34, 1.55]) { rod(0x8a7a50, -0.33, 0.66 + b, z_, -0.14, 0.91 + b, z_, 0.0045); rod(0x8a7a50, -0.14, 0.91 + b, z_, 0.1, 0.955 + b, z_, 0.0045); rod(0x8a7a50, 0.1, 0.955 + b, z_, 0.33, 0.66 + b, z_, 0.0045); }
      } else {
      box(0x7d6446, ID, -0.15, 0.73 + b, 1.02, 0.32, 0.26, 0.34); box(0x8f7550, ID, 0.17, 0.7 + b, 1.0, 0.27, 0.2, 0.3); box(0x4d6468, ID, 0.02, 0.72 + b, 1.45, 0.5, 0.24, 0.36); box(0x9a8a62, ID, -0.15, 0.865 + b, 1.02, 0.27, 0.006, 0.29);
      rot(M, 0.2, 0, 0); box(0x86693f, M, -0.1, 0.94 + b, 1.03, 0.26, 0.15, 0.26);
      }
      const a = (gs * p.wayR) / (0.27 * p.h), r = 0.27; // wheels roll with the distance
      for (let g = -1; g <= 1; g += 2) { const x = g * 0.39; rod(0x26282a, x - 0.018, r, cz, x + 0.018, r, cz, r); rod(0x6a5038, x - 0.0195, r, cz, x + 0.0195, r, cz, r * 0.86); for (let k = 0; k < 3; k++) { rot(M, 0, a + (k * PI) / 3, 0); box(0x2e2a26, M, x, r, cz, 0.044, 0.03, r * 1.74); } rod(STEEL, x - 0.03, r, cz, x + 0.03, r, cz, 0.035); }
      rod(0x3a3632, -0.4, r, cz, 0.4, r, cz, 0.014);
      for (let g = -1; g <= 1; g += 2) rod(WOOD, g * 0.27, 0.56, 0.9, g * 0.27, 0.12, 0.84, 0.014);
      for (let s = 0; s < 2; s++) { const g = s ? -1 : 1; pole(s, 0.75 * g, -1, -0.5); grip(s, 0.22 * g, y, z, 0, 0.05, 1, -g, 0, 0); }
    },
    stroll() {
      walk(); body(); const u = p.umbrella >= 0, bag = !u && p.r6 > 0.55;
      hang(0, swing(0));
      if (u) umbrellaIn(1, SX[1] + 0.03, 1.16 + (py - 0.88), SZ[1] + 0.24, 0.6);
      else if (bag) { // string bag of shopping
        const sw = swing(1) * 0.25; pole(1, -0.4, -0.2, -1); const x = SX[1] - 0.06, y = SY[1] - 0.565, z = SZ[1] + 0.06 + sw * 0.4; grip(1, x, y, z, 0, -1, 0.1, 0, 0.1, 1); const q = 0.03 * sin(gc * TAU + 0.4) * gw;
        rod(0x6b6152, x, y - 0.0, z - 0.035, x, y - 0.12, z - 0.08 + q, 0.004); rod(0x6b6152, x, y, z + 0.035, x, y - 0.12, z + 0.08 + q, 0.004); rot(M, 0, -q * 2, 0); box(p.bag, M, x, y - 0.235, z + q * 1.6, 0.085, 0.24, 0.23); box(0x7f8f4c, M, x, y - 0.115, z + q * 1.3 + 0.04, 0.05, 0.05, 0.09);
      } else hang(1, swing(1));
    },
  };
  function fixBox() { // bone() hangs a part from its top; the unit box is centred, so move it half its length down
    if (recording) return; const a = arr[K.box], o = (cursor[K.box] - 1) * 16; for (let k = 0; k < 3; k++) a[o + 12 + k] -= a[o + 4 + k] * 0.5;
  }
  function readPaper(x, y, z, tilt) { // both hands on the outer edges
    y += 0.004 * sin(t * 1.1); rot(M, PI, -tilt, 0); put(K.paper, 0xa9a695, M, x, y, z, 1, 1, 1);
    const ux = M[3], uy = M[4], uz = M[5], fx = M[6], fy = M[7], fz = M[8];
    for (let s = 0; s < 2; s++) { const g = s ? -1 : 1; pole(s, 0.8 * g, -1, -0.2); palm(s, x + 0.285 * g - ux * 0.07 + fx * 0.043, y - uy * 0.07 + fy * 0.043, z - uz * 0.07 + fz * 0.043, -0.35 * g, 0.75, 0.55, 0.05, -0.5, -0.8 * 1); }
  }

  // ---- people: clothes, colours, partners. Everything random comes from a hash of the position.
  const people = list.map((d, i) => {
    const L = d.look ?? {}, [x, y, z] = d.pos, r = (k) => hash(x, z, k), h = L.h ?? (WALKING && FREE.has(d.act) ? 0.93 + 0.13 * r(20) : 0.96 + 0.07 * r(20)), child = h < 0.86;
    const actName = act[d.act] ? d.act : 'stand', seated = SEATED.has(actName) || (['smoke', 'phone', 'talk'].includes(actName) && d.seat != null), worker = ['cook', 'carry', 'push_cart', 'sweep', 'mend', 'crouch', 'fish'].includes(actName);
    const female = L.sex ? L.sex === 'f' : L.wear === 'dress' || L.style === 'bun' || L.style === 'bob' ? true : ['fish', 'push_cart'].includes(actName) || L.wear === 'singlet' ? false : r(7) < 0.42;
    let wear = L.wear ?? (child ? 'shorts' : female ? (r(8) < 0.42 && !worker && actName !== 'taichi' && actName !== 'lean' ? 'dress' : 'shirt') : actName === 'cook' || (worker && r(8) < 0.4) || (seated && r(8) < 0.2) ? 'singlet' : r(8) < 0.55 ? 'jacket' : 'shirt');
    if (['crouch', 'taichi'].includes(actName) && (wear === 'dress' || wear === 'raincoat')) wear = 'shirt';
    if (seated && wear === 'raincoat') wear = 'jacket';
    const old = !child && !L.hair && r(9) < 0.24, coatDefault = wear === 'dress' ? pick(DRESSES, r(10)) : child ? pick([0xb5b3a6, 0x8fa3a8, 0xa9a08a], r(10)) : pick(female ? COATS_F : COATS_M, r(10));
    const coat = wear === 'singlet' ? SINGLET : L.coat ?? (wear === 'raincoat' ? 0x9a8f63 : coatDefault), pants = L.pants ?? (child ? 0x2c3a4a : pick(PANTS, r(11)));
    const strawy = L.hat != null && (L.hat >> 16) > 1.3 * (L.hat & 255) && (L.hat >> 16) > 120, wantsHat = L.headwear ?? (L.hat != null ? (strawy ? 'straw' : 'cap') : ['carry', 'push_cart', 'fish'].includes(actName) && r(12) < 0.6 ? 'straw' : !female && !child && r(12) < 0.22 ? 'cap' : null);
    const style = L.style ?? (female ? (wantsHat ? 'bun' : r(13) < 0.5 ? 'bun' : 'bob') : !child && old && r(13) < 0.35 ? 'bald' : 'short');
    const skin = wear === 'singlet' ? SINGLET_SKIN : L.skin ?? pick(SKINS, r(14));
    const q = {
      act: actName, x, y, z, h, yaw: d.yaw ?? 0, seated, child, female, wear, coat, pants, skin, hair: L.hair ?? (old ? pick(GREYS, r(15)) : pick(HAIRS, r(15))), hat: L.hat ?? (wantsHat === 'straw' ? 0xa58c56 : pick([0x3a3f42, 0x4a4238, 0x2b3a46], r(16))),
      hairKind: style === 'bald' ? -1 : K[{ short: 'hairShort', bun: 'hairBun', bob: 'hairBob' }[style] ?? 'hairShort'], hatKind: wantsHat ? K[wantsHat] ?? -1 : -1,
      hem: L.apron || actName === 'cook' || actName === 'serve' || wear === 'singlet' || wear === 'shorts' || (wear === 'shirt' && !female) ? -1 : coat, skirt: wear === 'dress' ? 1 : wear === 'raincoat' ? 0.92 : 0, bareLeg: wear === 'dress' || wear === 'shorts',
      shortSleeve: wear === 'singlet' || wear === 'dress' || wear === 'shorts' || (wear === 'shirt' && r(17) < 0.5), shoe: wear === 'dress' ? pick([0x3a2a2a, 0x24262b, 0x7d776a], r(18)) : pick(SHOES, r(18)),
      apron: L.apron ?? (actName === 'cook' ? 0x9d9b8e : actName === 'serve' ? pick([0x9d9b8e, 0x4a6470, 0x5d6b58], r(19)) : -1), umbrella: L.umbrella ?? (actName === 'umbrella' ? pick([0x26323a, 0x3a4650, 0x2f4a48, 0x6b2f2a], r(21)) : -1),
      shX: (female ? 0.15 : 0.165) * (child ? 0.92 : 1), cs: (female ? 0.86 : 1) * (child ? 0.92 : 1), ps: female ? 0.99 : 0.95, hs: child ? 1 + (0.9 - h) * 1.2 : female ? 0.97 : 1, fs: child ? 1.06 : female ? 0.93 : 1, as: female ? 0.85 : child ? 0.92 : 1,
      seat: (d.seat ?? 0.45) / h, stool: !!d.stool, shadow: true, load: d.load ?? (r(22) < 0.5 ? 'box' : 'pole'), bag: pick([0x8a5a3a, 0x5a6b70, 0x9a8a60], r(23)), wayR: 1,
      r1: r(1), r2: r(2), r3: r(3), r4: r(4), r5: r(5), r6: r(6), time: d.phase ?? r(24) * 60, talkS: 1, talkP: 0, talkT: 0, mate: false, mx: 0, my: 0, mz: 0, mh: 1, path: null, base: new Int32Array(NK), start: new Int32Array(NK), num: new Int32Array(NK), blob: 0, on: true, fig: null, figOn: false, dist: 1e9, lit: true, far: false, i, warm: d.warm, erhu: L.prop === 'erhu', prop: L.prop, rim: (d.table ?? WOK[0] * h) / h,
    };
    q.table = (d.table ?? (d.seat ?? 0.45) + 0.3) / h;
    if (WALKS.has(actName) && d.path?.length > 1) q.path = makePath(d.path, h, (actName === 'stroll' ? 0.95 + 0.25 * r(25) : actName === 'carry' ? 0.95 : 0.8) * (0.4 + 0.6 * h), actName === 'push_cart' ? 5 : 2.6, wear === 'dress' ? 0.46 : 0.575);
    if (q.path) q.time = (d.phase ?? 0) + r(24) * q.path.T; else if (WALKS.has(actName)) q.path = { ...makePath([[x - sin(q.yaw), z - cos(q.yaw)], [x + sin(q.yaw), z + cos(q.yaw)]], h, 0.5, 6, 0.46) }; // no path given: a short pace to and fro
    return q;
  });
  const SOCIAL = new Set(['talk', 'sit_talk', 'eat', 'serve', 'play_board', 'stand', 'smoke', 'sit', 'crouch', 'phone', 'mend', 'umbrella', 'wave', 'cook', 'sit_read']);
  for (const a of people) if (['talk', 'sit_talk', 'eat', 'serve', 'play_board'].includes(a.act) || (WALKING && FREE.has(a.act))) { // nearest person within 2.4 m and not behind
    let best = null, bd = 2.4 ** 2; const c = cos(a.yaw), s = sin(a.yaw), talker = a.act === 'talk' || a.act === 'sit_talk';
    for (const b of people) if (b !== a && SOCIAL.has(b.act)) { const dx = b.x - a.x, dz = b.z - a.z, d2 = (dx * dx + dz * dz) * (talker && (b.act === 'talk' || b.act === 'sit_talk') ? 0.4 : 1); if (d2 < bd && s * dx + c * dz > -0.3) { bd = d2; best = b; } }
    if (!best) continue;
    const dx = (best.x - a.x) / a.h, dz = (best.z - a.z) / a.h; a.mate = best; a.mx = c * dx - s * dz; a.mz = s * dx + c * dz; a.my = (best.y - a.y + (SEATED.has(best.act) ? best.seat * best.h - 0.78 : 0)) / a.h; a.mh = best.h / a.h;
  }
  for (const a of people) { const b = a.mate, first = b && (b.mate === a) ? (a.i < b.i ? a : b) : a; a.talkS = first === a ? 1 : -1; a.talkP = first.r1 * TAU; a.talkO = first.time; }

  function pose(q, time) {
    p = q; t = WALKING && !q.path ? (time + q.time) * (0.86 + 0.28 * q.r6) + 1.1 * sin(time * 0.23 + q.r2 * 9) /* everybody at their own pace, now slower, now quicker: no act comes round like a clock */ : time + q.time; q.talkT = time + (q.talkO ?? 0); RH = q.h; RY = q.y; RX = q.x; RZ = q.z; RC = cos(q.yaw); RS = sin(q.yaw); q.wayR = 1;
    fig = q.figOn ? q.fig : null; reset(); act[q.act]();
    if (fig) { fig.end(RX, RY, RZ, RC, RS, RH); fig = null; }
  }

  // first pass: count the instances and collect their colours; the same calls then write the matrices
  for (const q of people) { for (let k = 0; k < NK; k++) q.base[k] = q.start[k] = colors[k].length; q.blob = blobCount; pose(q, 0); for (let k = 0; k < NK; k++) q.num[k] = colors[k].length - q.base[k]; }
  recording = false;
  const mat = (o, open = false) => { // open: an umbrella, in the wind; // night floor in the colour of the thing itself, so faces and dark coats never go to black or to grey
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, ...o });
    m.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 localWarm;\nvarying vec3 vWarm;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n { vec3 n = normalize(mat3(instanceMatrix) * normal); float k = 0.5 + 0.5 * dot(n, normalize(vec3(sin(localWarm.w), 1.0, cos(localWarm.w)))); vWarm = localWarm.rgb * (0.12 + 1.1 * k * k); }');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWarm;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * (vec3(0.05, 0.058, 0.066) + vWarm);');
      if (WALKING && !open) s.uniforms.uClose = CLOSE, s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${FADE_GLSL}`).replace('#include <color_fragment>', '#include <color_fragment>\n if (bGone(smoothstep(0.30, 0.42, length(vViewPosition)))) discard;');
      if (open) canopyShader(s, { r: 0.54, top: 0, inner: '(vBn < 0.0)' });
    };
    m.customProgramCacheKey = () => (open ? 'locals-canopy' : 'locals-floor'); return m;
  };
  const cloth = mat(), skinM = mat({ roughness: 0.72 }), hard = mat({ roughness: 0.5 }), brolly = WALKING ? mat({ roughness: 0.5 }, true) : hard;
  const SKIN_PARTS = new Set(['head', 'handL', 'handR', 'gripL', 'gripR', 'farm', 'calf']), HARD = new Set(['bowl', 'shoe', 'canopy']);
  const fars = [], FAR_BODY = [30, 33]; // m: out at the second, back at the first
  const col = new THREE.Color(), baseCol = [], baseWarm = [], warm = [];
  kinds.forEach((name, k) => {
    const n = colors[k].length; if (!n) return;
    const news = name === 'paper' ? newsprint(THREE) : null, m = new THREE.InstancedMesh(news ? news.geometry : PARTS[name](THREE), news ? mat({ map: news.map }) : SKIN_PARTS.has(name) ? skinM : name === 'canopy' ? brolly : HARD.has(name) ? hard : cloth, n);
    m.name = `local_${name}`; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < n; i++) m.setColorAt(i, colors[k][i] === EMBER ? col.setRGB(22, 5, 0.6) : col.setHex(colors[k][i]));
    m.instanceColor.setUsage(THREE.DynamicDrawUsage); baseCol[k] = m.instanceColor.array.slice();
    const w = warm[k] = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage); m.geometry.setAttribute('localWarm', w);
    for (const q of people) for (let i = 0; i < q.num[k]; i++) { const o = (q.base[k] + i) * 4; if (q.warm) w.array.set(q.warm, o); w.array[o + 3] = q.yaw; }
    baseWarm[k] = w.array.slice();
    let all = 0; // the lamp's shadow map draws only the people it shines on, who come first
    m.onBeforeShadow = () => { all = m.count; m.count = Math.min(all, lit[k]); }; m.onAfterShadow = () => { m.count = all; };
    meshes[k] = m; arr[k] = m.instanceMatrix.array; group.add(m);
    // Walking: whoever is farther than FAR_BODY is drawn from a second mesh of the same part in fewer triangles (corners 4 cm apart joined).
    const tris = (m.geometry.index ?? m.geometry.attributes.position).count / 3; if (!WALKING || tris < 100) return;
    const g = coarse(THREE, m.geometry, 0.04), f = new THREE.InstancedMesh(g, m.material, n); if (g.index.count / 3 > tris * 0.7) return;
    f.name = `${m.name}_far`; f.frustumCulled = false; f.receiveShadow = true; f.userData.noShadow = true; f.count = 0; f.setColorAt(0, col); f.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('localWarm', new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4)); f.raycast = () => {}; group.add(f); fars[k] = f;
  });
  if (blobCount) { // soft contact shadow, like the walkers'
    const S = 32, data = new Uint8Array(S * S * 4);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const a = smooth(0, 1, 1 - 2 * Math.hypot((x + 0.5) / S - 0.5, (y + 0.5) / S - 0.5)) * 255, i = (y * S + x) * 4; data[i] = data[i + 1] = data[i + 2] = a; data[i + 3] = 255; }
    const tex = new THREE.DataTexture(data, S, S, THREE.RGBAFormat); tex.needsUpdate = true;
    const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: 0x05070a, transparent: true, opacity: 0.6, depthWrite: false, alphaMap: tex, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), blobCount);
    m.name = 'local_shadow'; m.frustumCulled = false; m.renderOrder = -1; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); blobA = m.instanceMatrix.array; meshes[NK] = m; group.add(m);
  }

  function place(q, time) { for (let k = 0; k < NK; k++) cursor[k] = q.start[k]; blobN = q.blob; pose(q, time); }
  // The people in view are packed at the front of each mesh, so nobody else costs a vertex; colours move only when that set changes.
  const lit = new Int32Array(NK), nigh = new Int32Array(NK), fill = new Int32Array(NK), blobs = meshes[NK] ?? null;
  function pack() {
    fill.fill(0); let nb = 0;
    for (let round = 0; round < 3; round++, round === 1 ? lit.set(fill) : round === 2 && nigh.set(fill)) for (let i = 0; i < people.length; i++) { // those under the lamp first, the far ones last
      const q = people[i]; if (!q.on || round !== (q.lit ? 0 : q.far ? 2 : 1)) continue;
      q.blob = nb++;
      for (let k = 0; k < NK; k++) {
        const n = q.num[k]; if (!n) continue;
        const a = q.base[k], b = q.start[k] = fill[k]; fill[k] += n;
        const c = meshes[k].instanceColor.array, C = baseCol[k], w = warm[k].array, W = baseWarm[k];
        for (let j = 0, m = n * 3; j < m; j++) c[b * 3 + j] = C[a * 3 + j];
        for (let j = 0, m = n * 4; j < m; j++) w[b * 4 + j] = W[a * 4 + j];
      }
    }
    for (let k = 0; k < NK; k++) if (meshes[k]) { meshes[k].count = fill[k]; meshes[k].instanceColor.needsUpdate = true; warm[k].needsUpdate = true; }
    fars.forEach((f, k) => { // the far ones' own copies; their places are copied every frame
      const a = nigh[k], b = fill[k]; meshes[k].count = a; f.count = b - a; if (b === a) return;
      f.instanceColor.array.set(meshes[k].instanceColor.array.subarray(a * 3, b * 3)); f.instanceColor.needsUpdate = true;
      const w = f.geometry.attributes.localWarm; w.array.set(warm[k].array.subarray(a * 4, b * 4)); w.needsUpdate = true;
    });
    if (blobs) blobs.count = nb;
  }
  const frustum = new THREE.Frustum(), PV = new THREE.Matrix4(), ball = new THREE.Sphere();
  // ---- the nearest people get a real figure. Who has one is settled with some slack, so nobody flips between two bodies in view:
  // they come in at 22 m and leave at 26 m or when out of the picture and somebody else needs the place.
  let figures = null; const IN = 22, OUT = 26, queue = [];
  function useFigures(f) { figures = f; f.plan(people); group.add(f.group); }
  let atX = 1e9, atZ = 1e9; // making a figure takes some milliseconds: one a frame while walking, all at once after a jump
  function cast(x, z) {
    let n = 0, made = 0; queue.length = 0; const jumped = abs(x - atX) + abs(z - atZ) > 3; atX = x; atZ = z;
    for (const q of people) {
      if (q.figOn && (!q.on || q.dist > OUT || n >= figures.size)) { q.figOn = false; q.fig.hide(); }
      if (q.figOn) n++; else if (q.on && q.dist < IN) queue.push(q);
    }
    if (!queue.length) return;
    queue.sort((a, b) => a.dist - b.dist);
    for (const q of queue) {
      if (!q.fig && made && !jumped) continue;
      if (n >= figures.size) { // full: only someone clearly nearer takes the place of the farthest
        let far = null; for (const o of people) if (o.figOn && (!far || o.dist > far.dist)) far = o;
        if (!far || far.dist < q.dist + 4) break;
        far.figOn = false; far.fig.hide(); n--;
      }
      if (!q.fig) { q.fig = figures.make(q); made++; } q.figOn = true; n++;
    }
  }
  function update(time, camera) { // without a camera everybody is drawn; with one, those in view, and people in front of it may look at it
    let e = null, changed = false; const behind = camera?.userData.hidden, lamp = camera?.userData.lamp; // walking only
    if (camera) { camera.updateMatrixWorld(); e = camera.matrixWorld.elements; frustum.setFromProjectionMatrix(PV.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); }
    for (let i = 0; i < people.length; i++) {
      const q = people[i]; let on = true; q.near = false;
      if (e) {
        let x = q.x, z = q.z; if (q.path) { walkAt(q, time); x = ppx; z = ppz; }
        const dx = x - e[12], dy = q.y + 1 - e[13], dz = z - e[14], d2 = dx * dx + dy * dy + dz * dz;
        ball.center.set(x, q.y + 1, z); ball.radius = q.path || q.act === 'fish' ? 3.6 : 1.5;
        on = d2 < FAR * FAR && frustum.intersectsSphere(ball); q.dist = sqrt(d2); q.near = on && d2 < 20 && !q.path;
      }
      if (on && behind && behind(q.x - 1.5, q.y - 0.5, q.z - 1.5, q.x + 1.5, q.y + 2.6, q.z + 1.5) && !q.path) on = false;
      if (on !== q.on) { q.on = on; changed = true; }
      if (WALKING && e) { const far = q.dist > FAR_BODY[q.far ? 0 : 1] * LIVE.near; if (far !== q.far) { q.far = far; if (on) changed = true; } }
      if (lamp) { const near = (q.x - lamp.x) ** 2 + (q.z - lamp.z) ** 2 < (q.path ? 900 : 170); if (near !== q.lit) { q.lit = near; if (on) changed = true; } }
    }
    if (changed) pack();
    if (figures && e) cast(e[12], e[14]);
    for (let i = 0; i < people.length; i++) {
      const q = people[i]; if (!q.on) continue;
      if (q.figOn) { q.fig.lod(q.dist); if (lamp) q.fig.shade(q.lit); }
      camOn = q.near;
      if (camOn) { const dx = e[12] - q.x, dz = e[14] - q.z, c = cos(q.yaw), s = sin(q.yaw); camX = (c * dx - s * dz) / q.h; camZ = (s * dx + c * dz) / q.h; camY = (e[13] - q.y) / q.h; }
      place(q, time);
    }
    camOn = false;
    for (let k = 0; k < meshes.length; k++) if (meshes[k]) meshes[k].instanceMatrix.needsUpdate = true;
    fars.forEach((f, k) => { if (f.count) { f.instanceMatrix.array.set(arr[k].subarray(nigh[k] * 16, fill[k] * 16)); f.instanceMatrix.needsUpdate = true; } });
  }
  function walkAt(q, time) { // roughly where a walker is, for culling
    const P = q.path, T = P.T / 2, tt = (time + q.time) / T, leg = floor(tt), on = min((tt - leg) * T, P.Tw); along(P, clamp(P.v * (on - P.ta / 2), 0, P.L), (leg & 1) !== 0);
  }
  // for tests and measuring: joints of person i in world metres
  function inspect(i, time) {
    const q = people[i]; camOn = false; if (!q.on) { for (const o of people) o.on = true; pack(); } place(q, time);
    const w = (x, y, z) => [RX + RH * (RC * x + RS * z), RY + RH * y, RZ + RH * (RC * z - RS * x)], two = (A, B, C) => [w(A[0], B[0], C[0]), w(A[1], B[1], C[1])];
    return { act: q.act, h: q.h, reach: err * RH, pelvis: w(px, py, pz), neck: w(nx, ny, nz), mouth: w(mx, my, mz), shoulders: two(SX, SY, SZ), elbows: two(EX, EY, EZ), wrists: two(WX, WY, WZ), asked: two(TX, TY, TZ), knees: two(KX, KY, KZ), ankles: two(AX, AY, AZ), heel: [FP[0], FP[1]], lift: [FL[0] * RH, FL[1] * RH], headYaw: hy };
  }
  // for tests: give person i a figure (made with useFigures' factory) whatever the distance
  // The world as a file: everybody a real figure, held at one moment.
  function still(time, material) { for (let i = 0; i < people.length; i++) figure(i); update(time, null); for (const q of people) q.fig.lod(0); return figures.still(material); }
  function figure(i) { const q = people[i]; q.fig ??= figures.make(q); q.figOn = true; return q.fig; }
  update(0);
  return { group, update, inspect, useFigures, figure, still, people: people.length };
}
