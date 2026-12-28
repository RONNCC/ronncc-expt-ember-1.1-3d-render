// Neon tong-lau frontage on the tram street, west of Wing Kee (south block, face z = 52, facing +z): grocer fascia,
// cinema marquee, tall neon blades, balconies, lit upper windows, wet-night shoppers under umbrellas and a lamp.
// This is what the tram passes at 19.5 s. Real geometry, visible from anywhere on the street. No Light objects:
// everything that glows is emissive or additive. Same interface as crossing.js (MERGE.md).
import { textMat, signText } from './crossing.js';
import { WALKING } from './walking.js';

const Z = 52.0;        // building line of the south block
const CX = -17.4;      // centre of the composed stretch (abreast of the tram window at 19.7 s)

function rng32(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// radial falloff for neon bloom in wet air (RGBA data texture, works headless)
function haloTex(THREE) {
  const N = 64, d = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const r = Math.hypot((x + 0.5) / N * 2 - 1, (y + 0.5) / N * 2 - 1);
    const a = r >= 1 ? 0 : Math.exp(-3.2 * r * r) * (1 - r * r);
    d.set([255, 255, 255, Math.round(255 * a)], (y * N + x) * 4);
  }
  const t = new THREE.DataTexture(d, N, N); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

// On foot, in place of the shapes under umbrellas that the tram passes: people with something to do, clear of the way along the kerb.
const WARM = [0.2, 0.13, 0.07], SHOPPERS = [
  { pos: [-12.75, 0.15, 53.28], yaw: Math.PI, act: 'choose', table: 0.74, warm: WARM, look: { sex: 'f', wear: 'shirt', style: 'bun', coat: 0x5b4b60 } },       // over the fruit
  { pos: [-11.55, 0.15, 53.0], yaw: -1.75, act: 'talk', warm: WARM, look: { sex: 'm', wear: 'singlet', apron: 0x4a6470 } },                                     // the fruit seller
  { pos: [-9.75, 0.15, 54.35], yaw: 1.35, act: 'talk', look: { sex: 'm', wear: 'shirt', coat: 0xd5cdb8, umbrella: 0x35353a } },                                  // two who met
  { pos: [-8.55, 0.15, 54.6], yaw: -1.8, act: 'talk', look: { sex: 'f', wear: 'dress', coat: 0x7a5a63, style: 'bob', umbrella: 0x66404a } },
  { pos: [-13.0, 0.15, 54.35], yaw: 2.3, act: 'phone', warm: [0.1, 0.12, 0.11], look: { sex: 'm', wear: 'shirt', coat: 0x8b949c } },                            // waiting for the second house
  { pos: [-19.35, 0.15, 54.5], yaw: 2.9, act: 'umbrella', look: { sex: 'f', wear: 'shirt', style: 'bun', coat: 0x46595a, umbrella: 0xaba38c } },                 // mother and child, looking in
  { pos: [-18.85, 0.15, 54.36], yaw: 3.05, act: 'stand', look: { h: 0.74 } },
  { pos: [-24.6, 0.15, 55.25], yaw: Math.PI / 2, act: 'carry', load: 'box', path: [[-24.6, 55.25], [-6.4, 55.25]], look: { sex: 'm', headwear: 'cap' } },        // a delivery
];

export function buildDistrict(THREE, { seed = 1723 } = {}) {
  const group = new THREE.Group(); group.name = 'district.neonStreet';
  const r = rng32(seed ^ 0x4e0a);
  const std = (color, o) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0.05, ...o });
  const glow = (color, k, base = 0x050505) => std(base, { emissive: color, emissiveIntensity: k });
  const box = (mat, x, y, z, w, h, d) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); group.add(m); return m; };
  const wallA = std(0x2b4143, { emissive: 0x0b181c, emissiveIntensity: 1 }), wallB = std(0x34423f, { emissive: 0x0d1a1c, emissiveIntensity: 1 }), ledge = std(0x4c5c57, { emissive: 0x0a1416, emissiveIntensity: 1 }), iron = std(0x10181a, { roughness: 0.6, metalness: 0.4 });
  const dim = glow(0x2b4448, 1.0), teal = glow(0x4f9a90, 0.55), warm = glow(0xd68a3a, 0.55), amber = glow(0xffb14a, 1.4), off = std(0x0a1214, { roughness: 0.3 });

  // ---------- facade wall: two slightly different bays so it does not read as one slab ----------
  const low = WALKING ? 2.6 : 0; // on foot the ground floors are place-shops.js's, with depth behind them
  box(wallA, CX - 3.8, (10 + low) / 2, Z + 0.1, 7.6, 10 - low, 0.3);
  box(wallB, CX + 4.4, (10 + low) / 2, Z + 0.1, 8.8, 10 - low, 0.3);
  for (const y of [3.02, 5.05, 7.15]) box(ledge, CX + 0.3, y, Z + 0.32, 16.2, 0.09, 0.16);
  for (const x of [-7.5, -3.2, -0.05, 2.55, 5.85, 8.7]) box(wallB, CX + x, WALKING ? 6.5 : 5.2, Z + 0.33, 0.16, WALKING ? 7 : 9.6, 0.18);

  // ---------- upper windows: frames + mullions; lit ones teal or warm, some with blinds ----------
  const zw = Z + 0.26;
  const win = (x, y, w, h, mat, cols = 3, rows = 2) => {
    box(ledge, x, y, zw - 0.01, w + 0.12, h + 0.12, 0.02);
    box(mat, x, y, zw, w, h, 0.03);
    for (let i = 1; i < cols; i++) box(iron, x - w / 2 + (w * i) / cols, y, zw + 0.03, 0.035, h, 0.02);
    for (let j = 1; j < rows; j++) box(iron, x, y - h / 2 + (h * j) / rows, zw + 0.03, w, 0.035, 0.02);
  };
  // hand-placed bright ones, then a dim grid filling the rest of the face
  const lit = [[-2.1, 5.75, 1.7, 1.05, teal, 4, 2], [-0.85, 3.55, 0.55, 0.95, warm, 2, 3], [0.95, 4.5, 0.75, 0.9, warm, 2, 3],
    [1.85, 3.6, 0.6, 0.7, teal, 2, 1], [3.3, 3.75, 0.5, 0.85, warm, 1, 4], [-4.6, 4.1, 1.3, 0.9, dim, 3, 2], [6.8, 4.0, 1.1, 0.9, teal, 3, 2]];
  for (const [x, y, w, h, m, c, rr] of lit) win(CX + x, y, w, h, m, c, rr);
  for (let y = 3.75; y < 9.6; y += 1.45) for (let x = -7.0; x < 8.6; x += 1.25) {
    if (lit.some(([lx, ly, lw, lh]) => Math.abs(lx - x) < (lw + 0.9) / 2 && Math.abs(ly - y) < (lh + 1.0) / 2)) continue;
    const k = r();
    win(CX + x, y, 0.85, 0.95, k < 0.08 ? warm : k < 0.18 ? teal : k < 0.6 ? dim : off, 2, r() < 0.5 ? 2 : 3);
    if (r() < 0.25) box(std(0x3a4444, { roughness: 0.6 }), CX + x + 0.2, y - 0.62, Z + 0.45, 0.42, 0.26, 0.28); // air conditioner
  }
  // ---------- iron balconies ----------
  const balcony = (x, y, w) => {
    box(ledge, x, y, Z + 0.55, w, 0.08, 0.6);
    box(iron, x, y + 0.62, Z + 0.84, w, 0.045, 0.045);
    box(iron, x, y + 0.14, Z + 0.84, w, 0.03, 0.03);
    for (let u = -w / 2; u <= w / 2 + 1e-6; u += 0.115) box(iron, x + u, y + 0.33, Z + 0.84, 0.018, 0.6, 0.018);
    for (const s of [-1, 1]) box(iron, x + (s * w) / 2, y + 0.33, Z + 0.55, 0.03, 0.6, 0.6);
  };
  balcony(CX + 1.7, 4.0, 2.0); balcony(CX + 1.7, 5.45, 2.0); balcony(CX + 0.5, 3.05, 2.2); balcony(CX + 4.9, 5.2, 1.5); balcony(CX - 4.6, 5.2, 2.0);

  // laundry poles and hanging washing on the upper floors
  for (let i = 0; i < 16; i++) {
    const x = CX - 6.5 + r() * 14.5, y = 4.3 + Math.floor(r() * 3) * 1.45;
    box(iron, x, y, Z + 0.85, 0.02, 0.02, 0.9);
    for (let j = 0; j < 3; j++) if (r() < 0.7) box(std([0x55676a, 0x6a5a4c, 0x3c4c58, 0x70706a][Math.floor(r() * 4)]), x + (r() - 0.5) * 0.04, y - 0.17, Z + 0.55 + j * 0.24, 0.02, 0.3, 0.18);
  }

  // ---------- signs ----------
  const halo = haloTex(THREE);
  const bloom = (x, y, z, w, h, color, opacity) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color, map: halo, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity }));
    m.position.set(x, y, z); group.add(m);
  };
  let n = 0;
  const sign = (text, x, y, z, w, h, fg, bg, { vertical = false, sub, k = 1.0, halo: hc, ho = 0.22 } = {}) => {
    const px = 200; // canvas pixels per metre
    const mat = textMat(THREE, `neonStreet.sign${n++}`, Math.round(w * px), Math.round(h * px), parseInt(bg.slice(1), 16), true, signText(text, fg, bg, vertical, sub));
    const pale = WALKING && [1, 3, 5].every((i) => parseInt(bg.slice(i, i + 2), 16) > 150); // a light box: opal glass over tubes, with letters one can read; what glows is the air round its edge
    mat.emissiveIntensity = pale ? 0.27 : WALKING ? Math.min(k, 1.35) : k; if (pale) mat.color.setScalar(0.35);
    box(iron, x, y, z - 0.07, w + 0.07, h + 0.07, 0.11);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(x, y, z); group.add(m);
    if (hc !== undefined) bloom(x, y, pale ? z - 0.13 : z + 0.06, w * 1.6 + 1.2, h * 1.25 + 1.0, hc, WALKING ? Math.min(0.4, ho * 1.2) : ho);
  };
  const up = 0, over = WALKING ? 2.72 : 0; // on foot the awnings hang above people's heads, and the boards above the awnings
  // grocer fascia: amber characters on a dark board
  sign('廣發辦館', CX - (WALKING ? 1.95 : 1.2), over || 2.45, Z + 0.5, 2.75, 0.56, '#f4b84a', '#15130e', { k: 1.0, halo: 0xffa030, ho: 0.08 });
  if (!WALKING) sign('KWONG FAT', CX + 0.62, 2.45, Z + 0.5, 0.86, 0.3, '#f4b84a', '#15130e', { k: 1.0 });
  // cinema: cream lightbox with a row of bulbs under it
  const cy = WALKING ? 2.63 : 2.52, cz = WALKING ? 1.58 : 0.95; // on foot they hang on the edge of a real canopy
  sign('星輝戲院', CX + (WALKING ? 2.9 : 2.03), cy, Z + cz, 1.55, 0.42, '#8c2a12', '#fff0cc', { k: 1.25, halo: 0xffc070, ho: 0.22 });
  if (!WALKING) sign('CINEMA', CX + 3.12, 2.52, Z + 0.95, 0.6, 0.42, '#8c2a12', '#fff0cc', { k: 1.25 });
  if (!WALKING) for (let x = 1.3; x < 3.45; x += 0.17) box(amber, CX + x, 2.24, Z + 1.0, 0.055, 0.055, 0.055);
  // tall blade: white lightbox, green characters, English foot board
  sign('廣發辦館', CX - 0.1, 4.75, Z + 1.05, 0.55, 2.55, '#0f6a3c', '#e9f6ea', { vertical: true, k: 1.15, halo: 0xbfffdc, ho: 0.3 });
  sign('KWONG FAT', CX - 0.1, 3.28, Z + 1.05, 0.55, 0.3, '#e9f6ea', '#0f5a36', { k: 0.9 });
  // red neon blade
  sign('星輝戲院', CX + 4.1, 4.5, Z + 1.1, 0.74, 2.8, '#ff2c14', '#3c0302', { vertical: true, k: 2.1, halo: 0xff1a06, ho: 0.85 });
  sign('CINEMA', CX + 4.1, 2.92, Z + 1.12, 0.74, 0.26, '#ffffff', '#8a0f06', { k: 1.1 });
  // white hardware blade and green foot
  sign('日昌五金', CX + 4.86, 4.15, Z + 0.95, 0.4, 2.0, '#8c1f10', '#efeee2', { vertical: true, k: 1.0, halo: 0xfff6e0, ho: 0.07 });
  sign('WO KEE', CX + 4.86, 2.98, Z + 0.95, 0.4, 0.22, '#eaf4e0', '#1c4a2c', { k: 0.8 });
  sign('和記五金', CX + 4.85, over || 2.42, Z + 0.45, 1.05, 0.27, '#f4b84a', '#17140e', { k: 0.9 });
  sign('明珠冰室', CX + 6.35, 2.55, Z + 0.9, 1.15, 0.38, '#2a2a22', '#f6f4e8', { k: 1.1, halo: 0xfff4da, ho: 0.15 });
  sign('永順押', CX - 5.4, 3.9, Z + 0.95, 0.6, 1.9, '#ffd9a0', '#7a120a', { vertical: true, k: 1.1, halo: 0xff5030, ho: 0.25 });

  // ---------- ground floor: awnings, dim shop mouths, door lights ----------
  const awn = std(0x17302e, { roughness: 0.9 });
  if (!WALKING) for (const [x, w, y, m] of [[-4.9, 3.2, 1.98, awn], [-1.25, 3.3, 1.96, awn], [5.2, 2.6, 2.0, std(0x2c2420)]]) {
    const a = box(m, CX + x, y + up, Z + 0.8, w, 0.06, 1.05); a.rotation.x = 0.28;
    box(m, CX + x, y + up - 0.24, Z + 1.3, w, 0.18, 0.03);
  }
  const mouth = glow(0x8a5a2a, 0.6), mouthCool = glow(0x2e5456, 0.7);
  for (const [x, w, m] of [[-5.2, 2.2, mouthCool], [-2.5, 1.9, mouth], [-0.45, 1.7, mouthCool], [2.2, 2.3, mouth], [5.0, 2.1, mouthCool], [7.4, 1.8, mouth]]) {
    if (WALKING) { for (let i = 0; i < 6; i++) { r(); r(); r(); r(); } continue; }
    box(m, CX + x, 0.95, Z + 0.27, w, 1.9, 0.03);
    for (let i = 0; i < 6; i++) box(std(0x141a1a), CX + x - w / 2 + 0.2 + r() * (w - 0.4), 0.25 + r() * 0.9, Z + 0.34, 0.12 + r() * 0.22, 0.2 + r() * 0.5, 0.1); // stock
  }
  if (!WALKING) {
  for (const x of [0.72, 3.62]) box(amber, CX + x, 1.35, Z + 0.55, 0.075, 1.2, 0.06);
  sign('售票處', CX + 2.1, 1.82, Z + 0.45, 0.6, 0.2, '#ffd0b0', '#7a1408', { k: 0.9 });
  for (const x of [1.45, 2.95]) { const m = new THREE.Mesh(new THREE.CircleGeometry(0.17, 20), amber); m.position.set(CX + x, 1.55, Z + 0.4); group.add(m); }
  for (const x of [-6.3, -3.55, -1.4, 0.45, 3.95, 6.45]) box(wallB, CX + x, 1.15, Z + 0.5, 0.3, 2.3, 0.3); // piers between shops
  for (const [x, y, c] of [[-2.9, 1.5, 0xffb060], [-1.9, 1.62, 0x7fe0c8], [0.1, 1.45, 0xffd9a0], [4.5, 1.55, 0x9fe8d8], [5.7, 1.4, 0xff9a50], [-5.6, 1.5, 0xffc070]]) {
    box(glow(c, 0.9), CX + x, y, Z + 0.36, 0.5 + r() * 0.4, 0.1, 0.03); // shop strip lights
  }
  } else for (let i = 0; i < 6; i++) r();

  // ---------- shoppers under umbrellas on the pavement ----------
  const cyl = (mat, x, y, z, r0, r1, h) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, 10), mat); m.position.set(x, y, z); group.add(m); return m; };
  const coats = [0x14201f, 0x23262c, 0x2a1c18, 0x173028, 0x30302a].map((c) => std(c));
  const skin = std(0x6a4a38), canopy = [0x10181c, 0x1a2226, 0x25282e, 0x122420].map((c) => std(c, { roughness: 0.35, metalness: 0.2 }));
  if (WALKING) { // a fruit stall under the hardware shop's awning (nothing below draws from r)
    const wood = std(0x5a4028), pale = std(0x8a6c44), fruit = [0xc8721e, 0x7f9a45, 0xb03a24].map((c) => std(c, { roughness: 0.5, emissive: c, emissiveIntensity: 0.1 })), ball = new THREE.IcosahedronGeometry(0.046, 2), ripe = fruit.map((m) => [0.72, 1, 1.22].map((q, i) => { const n = m.clone(); n.color.multiplyScalar(q); if (i === 2) n.color.lerp(new THREE.Color(0xd8a83a), 0.28); n.emissive.copy(n.color); return n; }));
    for (const e of [-0.72, 0.72]) for (const z of [0.42, 0.86]) box(wood, -12.75 + e, 0.48, Z + z, 0.05, 0.66, 0.05);
    box(wood, -12.75, 0.82, Z + 0.64, 1.56, 0.04, 0.54);
    fruit.forEach((m, k) => {
      const x = -13.26 + k * 0.51;
      for (const z of [0.41, 0.87]) box(pale, x, 0.885, Z + z, 0.47, 0.09, 0.014);
      for (const e of [-0.235, 0.235]) box(pale, x + e, 0.885, Z + 0.64, 0.014, 0.09, 0.46);
      for (let n = 0; n < 34; n++) { // heaped, no two the same: size, ripeness and lie; the second layer sits in the hollows of the first
        const h = (q) => { const v = Math.sin((n + 1) * 12.9898 + q * 78.233 + k * 37.719) * 43758.5453; return v - Math.floor(v); }, up = n > 21, i = up ? (n - 22) % 4 : n % 5, j = up ? Math.floor((n - 22) / 4) : Math.floor(n / 5), w = 0.84 + 0.34 * h(1);
        const s = new THREE.Mesh(ball, ripe[k][Math.floor(h(2) * 3)]); s.scale.set(w, w * (0.86 + 0.1 * h(3)), w); s.rotation.set(h(6), h(7) * 6, h(8)); s.position.set(x - (up ? 0.13 : 0.172) + i * 0.0865 + 0.02 * (h(4) - 0.5), 0.884 + (up ? 0.056 : 0) + 0.014 * h(5), Z + (up ? 0.51 : 0.468) + j * 0.0865 + 0.02 * (h(9) - 0.5)); group.add(s); }
    });
    box(pale, -13.75, 0.27, Z + 0.62, 0.4, 0.24, 0.4); box(wood, -11.72, 0.27, Z + 0.55, 0.36, 0.24, 0.42);
  } else for (let i = 0; i < 26; i++) {
    const x = CX - 4.5 + (i % 17) * 0.6 + (r() - 0.5) * 0.4, z = Z + 1.2 + r() * 1.9, h = 0.9 + r() * 0.1, coat = coats[Math.floor(r() * coats.length)];
    for (const s of [-0.08, 0.08]) cyl(coat, x + s, 0.33, z, 0.065, 0.055, 0.66);
    cyl(coat, x, 0.66 + h * 0.32, z, 0.13, 0.19, h * 0.66);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), skin); head.position.set(x, 0.66 + h * 0.82, z); group.add(head);
    if (r() < 0.7) {
      const u = new THREE.Mesh(new THREE.ConeGeometry(0.46, 0.2, 14, 1, true), canopy[Math.floor(r() * canopy.length)]);
      u.material.side = THREE.DoubleSide; u.position.set(x + 0.08, 0.66 + h * 0.82 + 0.3, z); group.add(u);
      cyl(iron, x + 0.08, 0.66 + h * 0.82, z, 0.01, 0.01, 0.55);
    }
  }
  // ---------- street lamp with a sodium globe ----------
  const colliders = [];
  if (WALKING) { // on foot a proper one, at the kerb beside the picture house instead of before its doors: cast-iron foot, fluted post, swan neck, enamel shade
    const X = -18.35, zp = Z + 3.72, green = std(0x24423a, { roughness: 0.55, metalness: 0.2 }), at = (x, y, z, geo, m) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); group.add(q); return q; };
    at(X, 0.15, zp, new THREE.LatheGeometry([[0.15, 0], [0.15, 0.06], [0.115, 0.1], [0.105, 0.52], [0.125, 0.56], [0.085, 0.64], [0.06, 0.7], [0.052, 2.9], [0.075, 2.94], [0.075, 3.0], [0.045, 3.05], [0.036, 4.3], [0.05, 4.33], [0.03, 4.4], [0.001, 4.46]].map(([a, b]) => new THREE.Vector2(a, b)), 14), green);
    const arm = new THREE.CatmullRomCurve3([[0, 4.2, 0], [0, 4.62, -0.12], [0, 4.78, -0.5], [0, 4.66, -0.86], [0, 4.5, -0.92]].map((p) => new THREE.Vector3(...p))); at(X, 0.15, zp, new THREE.TubeGeometry(arm, 14, 0.02, 7), green); at(X, 0.15, zp, new THREE.TorusGeometry(0.13, 0.011, 5, 16), green).position.set(X, 4.6, zp - 0.17); group.children.at(-1).rotation.y = Math.PI / 2;
    at(X, 4.42, zp - 0.92, new THREE.LatheGeometry([[0.25, 0], [0.245, 0.02], [0.17, 0.09], [0.08, 0.15], [0.05, 0.24], [0.001, 0.26]].map(([a, b]) => new THREE.Vector2(a, b)), 18), green); at(X, 4.42, zp - 0.92, new THREE.LatheGeometry([[0.001, 0.13], [0.09, 0.12], [0.235, 0.002]].map(([a, b]) => new THREE.Vector2(a, b)), 18), glow(0xd8a060, 0.5));
    at(X, 4.42, zp - 0.92, new THREE.SphereGeometry(0.085, 14, 10), glow(0xffc070, 2.4)); const s = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0xffa040, map: halo, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.42 })); s.position.set(X, 4.42, zp - 0.92); s.scale.set(1.3, 1.3, 1); group.add(s);
    colliders.push({ type: 'box', center: [X, 1.5, zp], half: [0.11, 1.5, 0.11], rotY: 0 });
  } else {
  cyl(iron, CX + 1.75, 2.42, Z + 1.7, 0.04, 0.055, 4.84);
  box(iron, CX + 2.4, 4.9, Z + 1.7, 1.35, 0.045, 0.045).rotation.z = 0.04;
  const globe = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 12), glow(0xffa030, 5)); globe.position.set(CX + 3.0, 4.85, Z + 1.7); group.add(globe);
  bloom(CX + 3.0, 4.85, Z + 1.85, 1.5, 1.1, 0xffa030, 0.8);
  }
  // overhead wires and a drain pipe
  for (const [y, z, tilt] of [[4.9, Z + 2.4, 0.03], [5.35, Z + 1.9, -0.045], [3.95, Z + 2.9, 0.015]]) box(iron, CX, y, z, 17, 0.012, 0.012).rotation.z = tilt;
  for (const x of [-3.05, 3.85]) cyl(iron, CX + x, 4.6, Z + 0.42, 0.045, 0.045, 9.2);

  return { group, walkable: { positions: new Float32Array(0), indices: new Uint32Array(0) }, lanes: [], crosswalks: [], signals: [], spawns: { pedestrians: [], vehicles: [] }, colliders, anchors: {}, locals: WALKING ? SHOPPERS : [] };
}
