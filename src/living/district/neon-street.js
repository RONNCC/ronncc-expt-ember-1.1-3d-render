// Neon tong-lau frontage on the tram street, west of Wing Kee (south block, face z = 52, facing +z): grocer fascia,
// cinema marquee, tall neon blades, balconies, lit upper windows, wet-night shoppers under umbrellas and a lamp.
// This is the one for walkers; what the film's tram passes at 19.5 s is neon-street-front.js. Real geometry, no Light objects:
// everything that glows is emissive or additive. Same interface as crossing.js (MERGE.md).
import { textMat, signText } from './crossing.js';
import { WALKING } from './walking.js';
import { buildFront } from './neon-street-front.js';

const Z = 52.0;        // building line of the south block
const CX = -17.4;      // centre of the composed stretch (the walkers' shops stand round it)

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
  const done = (colliders = []) => ({ group, walkable: { positions: new Float32Array(0), indices: new Uint32Array(0) }, lanes: [], crosswalks: [], signals: [], spawns: { pedestrians: [], vehicles: [] }, colliders, anchors: {}, locals: WALKING ? SHOPPERS : [] });
  if (!WALKING) { const update = buildFront(THREE, { group, halo: haloTex(THREE), rnd: r }); return { ...done(), update }; }
  const ledge = std(0x4c5c57, { emissive: 0x0a1416, emissiveIntensity: 1 }), iron = std(0x10181a, { roughness: 0.6, metalness: 0.4 });

  // ---------- the wall above: on foot the flats of the facade kit (crossing.js, calm: false there), from a ledge over the shops up ----------
  box(ledge, CX + 0.3, 3.04, Z + 0.2, 16.2, 0.12, 0.42); for (const x of [-7.8, 8.4]) box(iron, CX + x, 1.6, Z + 0.3, 0.1, 2.9, 0.1);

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
    const pale = [1, 3, 5].every((i) => parseInt(bg.slice(i, i + 2), 16) > 150); // a light box: opal glass over tubes, with letters one can read; what glows is the air round its edge
    mat.emissiveIntensity = pale ? 0.27 : Math.min(k, 1.35); if (pale) mat.color.setScalar(0.35);
    box(iron, x, y, z - 0.07, w + 0.07, h + 0.07, 0.11);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(x, y, z); group.add(m);
    if (hc !== undefined) bloom(x, y, pale ? z - 0.13 : z + 0.06, w * 1.6 + 1.2, h * 1.25 + 1.0, hc, Math.min(0.4, ho * 1.2));
  };
  const over = 2.72; // the awnings hang above people's heads, and the boards above the awnings
  // grocer fascia: amber characters on a dark board
  sign('廣發辦館', CX - 1.95, over, Z + 0.5, 2.75, 0.56, '#f4b84a', '#15130e', { k: 1.0, halo: 0xffa030, ho: 0.08 });
  // cinema: cream lightbox with a row of bulbs under it
  const cy = 2.63, cz = 1.58; // they hang on the edge of a real canopy
  sign('星輝戲院', CX + 2.9, cy, Z + cz, 1.55, 0.42, '#8c2a12', '#fff0cc', { k: 1.25, halo: 0xffc070, ho: 0.22 });
  // tall blade: white lightbox, green characters, English foot board
  sign('廣發辦館', CX - 0.1, 4.75, Z + 1.05, 0.55, 2.55, '#0f6a3c', '#e9f6ea', { vertical: true, k: 1.15, halo: 0xbfffdc, ho: 0.3 });
  sign('KWONG FAT', CX - 0.1, 3.28, Z + 1.05, 0.55, 0.3, '#e9f6ea', '#0f5a36', { k: 0.9 });
  // red neon blade
  sign('星輝戲院', CX + 4.1, 4.5, Z + 1.1, 0.74, 2.8, '#ff2c14', '#3c0302', { vertical: true, k: 2.1, halo: 0xff1a06, ho: 0.85 });
  sign('CINEMA', CX + 4.1, 2.92, Z + 1.12, 0.74, 0.26, '#ffffff', '#8a0f06', { k: 1.1 });
  // white hardware blade and green foot
  sign('日昌五金', CX + 4.86, 4.15, Z + 0.95, 0.4, 2.0, '#8c1f10', '#efeee2', { vertical: true, k: 1.0, halo: 0xfff6e0, ho: 0.07 });
  sign('WO KEE', CX + 4.86, 2.98, Z + 0.95, 0.4, 0.22, '#eaf4e0', '#1c4a2c', { k: 0.8 });
  sign('和記五金', CX + 4.85, over, Z + 0.45, 1.05, 0.27, '#f4b84a', '#17140e', { k: 0.9 });
  sign('明珠冰室', CX + 6.35, 2.55, Z + 0.9, 1.15, 0.38, '#2a2a22', '#f6f4e8', { k: 1.1, halo: 0xfff4da, ho: 0.15 });
  sign('永順押', CX - 5.4, 3.9, Z + 0.95, 0.6, 1.9, '#ffd9a0', '#7a120a', { vertical: true, k: 1.1, halo: 0xff5030, ho: 0.25 });

  { // a fruit stall under the hardware shop's awning (nothing below draws from r)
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
  }
  // ---------- street lamp with a sodium globe ----------
  const colliders = [];
  { // a proper one, at the kerb beside the picture house: cast-iron foot, fluted post, swan neck, enamel shade
    const X = -18.35, zp = Z + 3.72, green = std(0x24423a, { roughness: 0.55, metalness: 0.2 }), at = (x, y, z, geo, m) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); group.add(q); return q; };
    at(X, 0.15, zp, new THREE.LatheGeometry([[0.15, 0], [0.15, 0.06], [0.115, 0.1], [0.105, 0.52], [0.125, 0.56], [0.085, 0.64], [0.06, 0.7], [0.052, 2.9], [0.075, 2.94], [0.075, 3.0], [0.045, 3.05], [0.036, 4.3], [0.05, 4.33], [0.03, 4.4], [0.001, 4.46]].map(([a, b]) => new THREE.Vector2(a, b)), 14), green);
    const arm = new THREE.CatmullRomCurve3([[0, 4.2, 0], [0, 4.62, -0.12], [0, 4.78, -0.5], [0, 4.66, -0.86], [0, 4.5, -0.92]].map((p) => new THREE.Vector3(...p))); at(X, 0.15, zp, new THREE.TubeGeometry(arm, 14, 0.02, 7), green); at(X, 0.15, zp, new THREE.TorusGeometry(0.13, 0.011, 5, 16), green).position.set(X, 4.6, zp - 0.17); group.children.at(-1).rotation.y = Math.PI / 2;
    at(X, 4.42, zp - 0.92, new THREE.LatheGeometry([[0.25, 0], [0.245, 0.02], [0.17, 0.09], [0.08, 0.15], [0.05, 0.24], [0.001, 0.26]].map(([a, b]) => new THREE.Vector2(a, b)), 18), green); at(X, 4.42, zp - 0.92, new THREE.LatheGeometry([[0.001, 0.13], [0.09, 0.12], [0.235, 0.002]].map(([a, b]) => new THREE.Vector2(a, b)), 18), glow(0xd8a060, 0.5));
    at(X, 4.42, zp - 0.92, new THREE.SphereGeometry(0.085, 14, 10), glow(0xffc070, 2.4)); const s = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0xffa040, map: halo, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.42 })); s.position.set(X, 4.42, zp - 0.92); s.scale.set(1.3, 1.3, 1); group.add(s);
    colliders.push({ type: 'box', center: [X, 1.5, zp], half: [0.11, 1.5, 0.11], rotY: 0 });
  }
  // overhead wires and a drain pipe
  for (const [y, z, tilt] of [[4.9, Z + 2.4, 0.03], [5.35, Z + 1.9, -0.045], [3.95, Z + 2.9, 0.015]]) box(iron, CX, y, z, 17, 0.012, 0.012).rotation.z = tilt;
  for (const x of [-3.05, 3.85]) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 9.2, 10), iron); m.position.set(CX + x, 4.6, Z + 0.42); group.add(m); }

  return done(colliders);
}
