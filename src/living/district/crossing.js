// District M1: crossing + shop street. Always-on, camera-agnostic static world (no visibility
// gating, no camera-relative placement; every building is a closed box so any camera works).
// Wing Kee shopfront, fruit stall and zebra look are copy-adapted from src/world3d/street3d.js
// (legacy film set, untouched). Layout, units and axes per WORLD-CONTRACT §0: x east, y up,
// +z south, ground y=0. Left-hand traffic (Hong Kong). Layout map: ./README.md.

import { buildChildMap } from './child-map.js';

const SW = 0.15;              // sidewalk / plaza top
const CW = 0.02;              // crosswalk walk-surface height (the paint itself is flat, at PAINT_Y)
const VX0 = -70, VX1 = 110;   // visual extent of street rows beyond bounds x -40..80, so ends are closed
const BX0 = -40, BX1 = 80;    // district bounds (walkable + lanes)

// mulberry32 seeded by FNV hash of (seed, stream) — same scheme as sim rng streams.
function rngFor(seed, name) {
  let h = 2166136261;
  for (const c of `${seed}:${name}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Batches transformed copies of template geometries per material and merges them into one mesh
// per material. Own merge because THREE is injected (no fixed 'three/addons' import path).
function makeBatcher(THREE) {
  const buckets = new Map();
  const o = new THREE.Object3D();
  const tpl = {
    box: new THREE.BoxGeometry(1, 1, 1).toNonIndexed(),
    plane: new THREE.PlaneGeometry(1, 1).toNonIndexed(),
    cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 10).toNonIndexed(),
    cylF: new THREE.CylinderGeometry(0.5, 0.5, 1, 18).toNonIndexed(), // fine round parts (watch cases): 10 sides read as plates
    sphere: new THREE.SphereGeometry(0.5, 10, 8).toNonIndexed(),
    cone: new THREE.ConeGeometry(0.5, 1, 10).toNonIndexed(),
  };
  function add(kind, mat, x, y, z, sx, sy, sz, ry = 0, rx = 0, rz = 0, uvScale = 1) {
    o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.scale.set(sx, sy, sz); o.updateMatrix();
    const g = tpl[kind].clone().applyMatrix4(o.matrix);
    // uvScale: metre-sized faces (sidewalk slabs) share a unit template, so one tile would stretch over 40 m.
    // Scaling uvs per instance repeats the texture per metre instead.
    if (uvScale !== 1) {
      const [su, sv] = Array.isArray(uvScale) ? uvScale : [uvScale, uvScale];
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
    }
    if (!buckets.has(mat)) buckets.set(mat, []);
    buckets.get(mat).push(g);
  }
  function flush(parent, prefix) {
    for (const [mat, geos] of buckets) {
      const out = new THREE.BufferGeometry();
      for (const k of ['position', 'normal', 'uv']) {
        const arr = new Float32Array(geos.reduce((n, g) => n + g.attributes[k].array.length, 0));
        let off = 0;
        for (const g of geos) { arr.set(g.attributes[k].array, off); off += g.attributes[k].array.length; }
        out.setAttribute(k, new THREE.BufferAttribute(arr, geos[0].attributes[k].itemSize));
      }
      out.computeBoundingSphere(); out.computeBoundingBox();
      const m = new THREE.Mesh(out, mat); m.name = `${prefix}.${mat.name}`;
      m.matrixAutoUpdate = false; m.updateMatrix();
      parent.add(m);
      geos.forEach(g => g.dispose());
    }
    buckets.clear();
  }
  return {
    box: (mat, x, y, z, sx, sy, sz, ry, rx, rz, uvScale) => add('box', mat, x, y, z, sx, sy, sz, ry, rx, rz, uvScale),
    plane: (mat, x, y, z, sx, sy, ry, rx) => add('plane', mat, x, y, z, sx, sy, 1, ry, rx),
    cyl: (mat, x, y, z, r, h, rz = 0, rx = 0) => add('cyl', mat, x, y, z, r * 2, h, r * 2, 0, rx, rz),
    cylF: (mat, x, y, z, r, h, rz = 0, rx = 0) => add('cylF', mat, x, y, z, r * 2, h, r * 2, 0, rx, rz),
    sphere: (mat, x, y, z, r, ry = r, rz = r) => add('sphere', mat, x, y, z, r * 2, ry * 2, rz * 2),
    cone: (mat, x, y, z, r, h, rx = 0) => add('cone', mat, x, y, z, r * 2, h, r * 2, 0, rx),
    flush,
  };
}

// Canvas text material in the browser; plain colour in node (record.mjs builds the district headless).
export function textMat(THREE, name, w, h, color, emissive, draw) {
  const opt = { name, color, roughness: 0.7, emissive: emissive ? color : 0x000000, emissiveIntensity: emissive ? 0.7 : 0 };
  if (typeof document === 'undefined') return new THREE.MeshStandardMaterial(opt);
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const paint = () => { draw(cv.getContext('2d'), w, h); tex.needsUpdate = true; };
  // a long fascia is seen at grazing angles: mip-friendly default filters + full anisotropic filtering keep the glyphs
  // crisp at distance instead of averaging them into a glow (the renderer clamps to its own max at upload)
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 16;
  paint();
  fontReady?.then((f) => { if (f) paint(); });
  return new THREE.MeshStandardMaterial({ name, map: tex, roughness: 0.7, emissiveMap: emissive ? tex : null,
    emissive: emissive ? 0xffffff : 0x000000, emissiveIntensity: emissive ? 0.8 : 0 });
}
// CJK face for the sign glyphs: one subset font (assets/fonts/wk-sign.woff2, OFL) so the glyphs render in the
// headless Chrome the films render in, which ships no CJK font. Loaded lazily; canvases redraw once it is ready.
const CJK = '"WingKeeSign","Noto Sans CJK HK","Noto Sans CJK TC","PingFang TC",sans-serif';
const FONT_URL = new URL('../assets/fonts/wk-sign.woff2', import.meta.url).href;
const fontReady = typeof document === 'undefined' || typeof FontFace === 'undefined' ? null
  : new FontFace('WingKeeSign', `url(${FONT_URL})`).load().then((f) => { document.fonts.add(f); return f; }, () => null);
export function signText(text, fg, bg, vertical, sub) {
  return (c, w, h) => {
    c.fillStyle = bg; c.fillRect(0, 0, w, h);
    c.strokeStyle = fg; c.lineWidth = Math.max(4, w * 0.012); c.strokeRect(8, 8, w - 16, h - 16);
    c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle';
    if (vertical) {
      const step = (h - 60) / text.length, px = Math.min(w * 0.7, step * 0.85);
      c.font = `700 ${px}px ${CJK}`;
      [...text].forEach((ch, i) => c.fillText(ch, w / 2, 30 + step * (i + 0.5)));
    } else if (sub) {
      // Two lines, each justified to the panel width with letter spacing, so the long fascia reads as text end to
      // end from any framing: packed in the middle it looked like a blank slab from afar.
      const line = (s, y, px, family) => {
        c.font = `700 ${px}px ${family}`; c.letterSpacing = '0px';
        const base = c.measureText(s).width;
        const gap = s.length > 1 ? Math.max(0, w * 0.86 - base) / (s.length - 1) : 0;
        c.letterSpacing = `${gap}px`;
        // Chromium Canvas2D appends trailing letterSpacing after the last glyph, shifting inked text left by gap/2.
        c.fillText(s, w / 2 + gap / 2, y);
      };
      line(text, h * 0.34, Math.min(h * 0.5, w / text.length / 1.2), CJK);
      line(sub, h * 0.76, Math.min(h * 0.22, w / sub.length / 0.8), 'Georgia,serif');
    } else {
      c.font = `700 ${Math.min(h * 0.62, (w * 0.85) / text.length)}px ${CJK}`;
      c.fillText(text, w / 2, h * 0.52);
    }
  };
}

const PAINT_Y = 0.006;       // road-marking paint plane (on the asphalt at y=0)

// Zebra paint alpha map: a stripe with worn, chipped edges, so it reads as paint on wet asphalt, not a solid slab.
// 128x32 canvas, stripe across the full width; null in node (record.mjs builds the district headless).
function zebraPaintTex(THREE, rng) {
  if (typeof document === 'undefined') return null;
  const W = 128, H = 32;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d');
  c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
  c.globalCompositeOperation = 'destination-out'; // holes in the paint, not darker paint
  // feathered rim: paint thins to ~55% alpha at the very edge instead of ending on a hard line
  for (const [x, y, w, h, vertical] of [[0, 0, W, 3, 1], [0, H - 3, W, 3, 1], [0, 0, 3, H, 0], [W - 3, 0, 3, H, 0]]) {
    const g = vertical ? c.createLinearGradient(0, y, 0, y + h) : c.createLinearGradient(x, 0, x + w, 0);
    const out = (y === 0 && vertical) || (x === 0 && !vertical);
    g.addColorStop(out ? 0 : 1, 'rgba(0,0,0,0.45)'); g.addColorStop(out ? 1 : 0, 'rgba(0,0,0,0)');
    c.globalAlpha = 1; c.fillStyle = g; c.fillRect(x, y, w, h);
  }
  for (let i = 0; i < 44; i++) { // sparse chips along the two long edges
    const top = rng() < 0.5, r = 0.5 + rng() * 1.3;
    c.globalAlpha = 0.3 + rng() * 0.35;
    c.beginPath(); c.arc(rng() * W, top ? rng() * 3 : H - rng() * 3, r, 0, Math.PI * 2); c.fill();
  }
  for (let i = 0; i < 40; i++) { // faint speckle over the middle
    c.globalAlpha = 0.1 + rng() * 0.15;
    c.beginPath(); c.arc(rng() * W, rng() * H, 0.4 + rng() * 0.7, 0, Math.PI * 2); c.fill();
  }
  const t = new THREE.CanvasTexture(cv);
  t.anisotropy = 16;
  return t;
}

export function buildDistrict(THREE, { seed = 1723 } = {}) {
  const group = new THREE.Group(); group.name = 'district.crossing';
  const B = makeBatcher(THREE);
  const rnd = rngFor(seed, 'district');
  const zebraPaint = zebraPaintTex(THREE, rngFor(seed, 'zebra'));
  // window interior: blind over the top third, a curtain edge on one side, a warm lamp glow low-centre.
  // White base so the material colour still tints it; used as both map and emissiveMap.
  const winTex = (() => {
    if (typeof document === 'undefined') return null;
    const S = 64, cv = document.createElement('canvas'); cv.width = cv.height = S;
    const c = cv.getContext('2d');
    c.fillStyle = '#fff'; c.fillRect(0, 0, S, S);
    c.fillStyle = 'rgba(90,70,40,0.55)'; c.fillRect(0, 0, S, S * 0.3); // blind
    for (let y = 2; y < S * 0.3; y += 4) { c.fillStyle = 'rgba(40,30,16,0.35)'; c.fillRect(0, y, S, 1); } // slats
    c.fillStyle = 'rgba(70,55,30,0.4)'; c.fillRect(S * 0.78, 0, S * 0.22, S); // curtain
    const g = c.createRadialGradient(S * 0.45, S * 0.62, 0, S * 0.45, S * 0.62, S * 0.55);
    g.addColorStop(0, 'rgba(255,255,255,0.85)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, S, S); // lamp glow
    // anisotropy: walls and windows are seen at grazing angles down the street, where an
    // unfiltered map smears to its mip average
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 16;
    return tex;
  })();
  // painted interiors for the glazed bays: a plain emissive pane read as a blank cream card
  const interiorTex = (style) => {
    if (typeof document === 'undefined') return null;
    const W = 192, H = 256, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const c = cv.getContext('2d'), r = rngFor(seed, `interior${style}`);
    const g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#8a8278'); g.addColorStop(0.2, '#f4f0e8'); g.addColorStop(1, '#8c8478');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    const tones = ['#7a3b28', '#2f5a48', '#b58a3a', '#3a4a6a', '#5a4030', '#8c2f22', '#d8c8a0'];
    const tone = () => tones[Math.floor(r() * tones.length)];
    if (style === 1) { // herbalist's drawer wall
      for (let y = 40; y < 180; y += 23) for (let x = 6; x < W - 24; x += 31) {
        c.fillStyle = '#6b4a2c'; c.fillRect(x, y, 28, 20);
        c.fillStyle = '#e8dcc0'; c.fillRect(x + 8, y + 4, 12, 7);
        c.fillStyle = '#2a1c10'; c.fillRect(x + 11, y + 13, 6, 3);
      }
    } else { // shelves of jars, tins and boxes
      for (let y = 78; y < 190; y += 36) {
        for (let x = 8; x < W - 16;) {
          const w = 9 + r() * 15, h = 12 + r() * 18;
          c.fillStyle = tone();
          if (r() < 0.5) { c.fillRect(x, y - h, w, h); c.fillStyle = 'rgba(255,240,210,0.6)'; c.fillRect(x + 2, y - h * 0.65, w - 4, h * 0.3); }
          else { c.beginPath(); c.ellipse(x + w / 2, y - h / 2, w / 2, h / 2, 0, 0, Math.PI * 2); c.fill(); c.fillRect(x + w * 0.3, y - h - 4, w * 0.4, 5); }
          x += w + 3 + r() * 5;
        }
        c.fillStyle = '#3a281a'; c.fillRect(4, y, W - 8, 5);
      }
    }
    if (style === 3) { // shopkeeper behind the counter
      c.fillStyle = '#221a16';
      c.beginPath(); c.arc(132, 122, 14, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.moveTo(104, 192); c.quadraticCurveTo(108, 138, 132, 138); c.quadraticCurveTo(156, 138, 160, 192); c.fill();
    }
    c.fillStyle = '#4a3220'; c.fillRect(0, 192, W, H - 192);                              // counter front
    c.fillStyle = '#8a6a44'; c.fillRect(0, 190, W, 7);
    for (let x = 12; x < W; x += 46) { c.strokeStyle = '#2c1c10'; c.lineWidth = 3; c.strokeRect(x, 208, 32, 36); }
    c.strokeStyle = '#181008'; c.lineWidth = 2; c.beginPath(); c.moveTo(64, 0); c.lineTo(64, 30); c.stroke();
    const l = c.createRadialGradient(64, 40, 0, 64, 40, 46); l.addColorStop(0, '#fff'); l.addColorStop(1, 'rgba(255,240,200,0)');
    c.fillStyle = l; c.fillRect(18, 0, 92, 90);                                            // hanging lamp
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 16;
    return tex;
  };
  const std = (name, color, o) => new THREE.MeshStandardMaterial(Object.assign({ name, color, roughness: 0.9, metalness: 0.05 }, o));
  const asphaltRough = (() => {
    const S = 256, data = new Uint8Array(S * S);
    let s = 4242 >>> 0;
    const nxt = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
    for (let i = 0; i < data.length; i++) data[i] = Math.round((0.72 + nxt() * 0.56) * 255);
    if (typeof document === 'undefined') { const t = new THREE.DataTexture(data, S, S, THREE.RedFormat); t.needsUpdate = true; return t; }
    const cv = document.createElement('canvas'); cv.width = cv.height = S;
    const c = cv.getContext('2d'), img = c.createImageData(S, S);
    for (let i = 0; i < data.length; i++) img.data.set([255, 255, 255, data[i]], i * 4);
    c.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(8, 8); return t;
  })();
  const M = {
    asphalt: std('asphalt', 0x49474c, { roughness: 0.55, metalness: 0.15, roughnessMap: asphaltRough }),
    sidewalk: std('sidewalk', 0x6b6e68, { roughness: 0.8 }),
    kerb: std('kerb', 0x8f8f88, { roughness: 0.7 }),
    plaza: std('plaza', 0x7d7466, { roughness: 0.75 }),
    trackBed: std('trackBed', 0x4d4f4c, { roughness: 0.7 }),
    rail: std('rail', 0x9aa0a6, { roughness: 0.3, metalness: 0.85 }),
    // wet ochre (film S2 palette); flat paint: no side faces, offset off the asphalt plane, worn alpha map
    zebra: std('zebra', 0x8f6332, { roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, map: zebraPaint, transparent: !!zebraPaint, depthWrite: !zebraPaint }),
    paint: std('paint', 0xbfc2bc, { roughness: 0.5 }),
    roof: std('roof', 0x4b5450),
    tank: std('tank', 0x4a504c, { metalness: 0.3 }),
    // curtain map: a lit window is an interior, not a glowing rectangle. One canvas shared by lit and dim:
    // a blind pulled part way, a curtain edge and a lamp glow, drawn into the emissive as well.
    winLit: (() => { const m = std('winLit', 0xe8c88a, { emissive: 0xe8c88a, emissiveIntensity: 0.9, roughness: 0.4 }); if (winTex) { m.map = winTex; m.emissiveMap = winTex; } return m; })(),
    winDim: (() => { const m = std('winDim', 0xc0964e, { emissive: 0xc0964e, emissiveIntensity: 0.45, roughness: 0.4 }); if (winTex) { m.map = winTex; m.emissiveMap = winTex; } return m; })(),
    winDark: std('winDark', 0x26383f, { roughness: 0.2, metalness: 0.5 }),
    winFrame: std('winFrame', 0x1c2224, { roughness: 0.8 }),
    sill: std('sill', 0x9c968a, { roughness: 0.85 }),
    shopGlow: std('shopGlow', 0xe8b46a, { emissive: 0xe8b46a, emissiveIntensity: 0.6, roughness: 0.4 }),
    shopWarm: std('shopWarm', 0xf2a85c, { emissive: 0xf2a85c, emissiveIntensity: 0.75, roughness: 0.4 }),
    shopCool: std('shopCool', 0x7e8f84, { emissive: 0x7e8f84, emissiveIntensity: 0.22, roughness: 0.4 }),
    shopDim: std('shopDim', 0x6e5030, { emissive: 0x6e5030, emissiveIntensity: 0.1, roughness: 0.5 }),
    shopMullion: std('shopMullion', 0x26221c, { roughness: 0.6, metalness: 0.3 }),
    shopStall: std('shopStall', 0x4a3a26, { roughness: 0.9 }),
    shopGrime: std('shopGrime', 0x2c241a, { roughness: 1 }),
    awnGreen: std('awnGreen', 0x3fa17a, { roughness: 0.8 }),
    awnRed: std('awnRed', 0x8e2f1c, { roughness: 0.8 }),
    awnCream: std('awnCream', 0xd8ccb0, { roughness: 0.8 }),
    awnUnder: std('awnUnder', 0x241a12, { roughness: 1 }),
    acUnit: std('acUnit', 0x8a8f88, { roughness: 0.7, metalness: 0.2 }),  // condenser box under a sill
    pipe: std('pipe', 0x2a2c28, { roughness: 0.6, metalness: 0.3 }),      // cast-iron drainpipe
    pole: std('pole', 0x2e3436, { roughness: 0.5, metalness: 0.6 }),
    housing: std('housing', 0x14181a, { roughness: 0.6 }),
    lampHead: std('lampHead', 0xffd9a0, { emissive: 0xffd9a0, emissiveIntensity: 0.55 }),
    mouth: std('mouth', 0x050607, { roughness: 1 }),
    trunk: std('trunk', 0x3b2f24),
    leaf: std('leaf', 0x2f4a32, { roughness: 0.95 }),
    stallWood: std('stallWood', 0x4a3826, { roughness: 0.95 }),
    canopy: std('canopy', 0x4a6b5e, { roughness: 0.9 }),
    stone: std('stone', 0x56544a, { roughness: 0.95 }),             // plinth / string courses / pilasters
    shutter: std('shutter', 0x6f7b79, { metalness: 0.55, roughness: 0.5 }), // roller shutters
    trim: std('trim', 0x3a443f, { roughness: 0.85 }),               // painted fascia band / dentils
    poster: std('poster', 0xc8ab7a, { roughness: 0.8 }),            // shop poster panels
  };
  // paving: slab joints on a 2 m tile, plus speckle. Grey base so the material colour still shows through.
  const pavingTex = (() => {
    if (typeof document === 'undefined') return null;
    const S = 128, cv = document.createElement('canvas'); cv.width = cv.height = S;
    const c = cv.getContext('2d');
    c.fillStyle = '#d8d8d8'; c.fillRect(0, 0, S, S);
    let s = 777;
    const r2 = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
    for (let k = 0; k < 260; k++) { const g = 180 + Math.floor(r2() * 60); c.fillStyle = `rgba(${g},${g},${g},0.35)`; c.fillRect(r2() * S, r2() * S, 2, 2); }
    c.strokeStyle = 'rgba(40,38,34,0.85)'; c.lineWidth = 2;
    c.strokeRect(0, 0, S / 2, S / 2); c.strokeRect(S / 2, S / 2, S / 2, S / 2); // quarter-offset joint pattern
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = 16;
    return tex;
  })();
  if (pavingTex) M.sidewalk.map = pavingTex; // M is built above; the map only needs to exist before first flush

  // shared grime map: flat wall colours read as plastic; one canvas of weather streaks and blotches, multiplied
  // under every wall colour. Deterministic LCG, so every render is identical.
  const grimeTex = (() => {
    if (typeof document === 'undefined') return null;
    const cv = document.createElement('canvas'); cv.width = cv.height = 128;
    const c = cv.getContext('2d');
    c.fillStyle = '#fff'; c.fillRect(0, 0, 128, 128);
    let s = 12345;
    const r2 = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
    for (let k = 0; k < 40; k++) { // vertical streaks, strongest just under the cornice
      const x = r2() * 128, w = 1 + r2() * 4, l = 10 + r2() * 60, y = r2() * 40;
      const g = c.createLinearGradient(0, y, 0, y + l);
      g.addColorStop(0, 'rgba(70,62,50,0.28)'); g.addColorStop(1, 'rgba(70,62,50,0)');
      c.fillStyle = g; c.fillRect(x, y, w, l);
    }
    for (let k = 0; k < 14; k++) { // damp blotches
      const x = r2() * 128, y = r2() * 128, r = 6 + r2() * 18;
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(60,52,40,0.18)'); g.addColorStop(1, 'rgba(60,52,40,0)');
      c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = 16;
    return tex;
  })();
  [M.shopWarm, M.shopGlow, M.shopCool, M.shopDim].forEach((m, i) => { const t = interiorTex(i); if (t) { m.map = t; m.emissiveMap = t; } });
  M.poster = textMat(THREE, 'poster', 128, 176, 0xc8ab7a, false, signText('大平賣', '#7e1d18', '#c8ab7a', true));
  const walls = [0xe8dcc2, 0x8a7f68, 0x6e6250, 0x5c6a64, 0x9a8f7a, 0x4a5550, 0xb8a98c].map((c, i) => {
    const m = std(`wall${i}`, c); if (grimeTex) m.map = grimeTex; return m;
  });
  // striped canvas: an awning is cloth with alternating panels; a plain slab read as a blank plank from above.
  // One texture per base colour (the contrast stripe is the cream/red pairing used on the valance).
  const awningStripe = (mat, altHex) => {
    const m = textMat(THREE, mat.name, 64, 64, mat.color, false, (c, w, h) => {
      c.fillStyle = `#${altHex.toString(16).padStart(6, '0')}`; c.fillRect(0, 0, w, h);
      c.fillStyle = `#${mat.color.getHexString()}`;
      for (let k = 0; k < 4; k++) c.fillRect(k * 16, 0, 8, h);
    });
    m.roughness = mat.roughness; return m;
  };
  const awnings = [awningStripe(M.awnGreen, 0xd8ccb0), awningStripe(M.awnRed, 0xd8ccb0), awningStripe(M.awnCream, 0x8e2f1c)];
  // painted ghost-signs for the upper storeys of side / back walls: real trade names (glyphs already in wk-sign),
  // three variants picked by position. Stroke marks here read as made-up characters in the 4K film.
  const wallSigns = ['南華茶莊', '廣生油行', '永泰紙鋪'].map((t, i) =>
    textMat(THREE, `wallSign${i}`, 512, 144, 0x8a6d4a, false, signText(t, '#2e2115', '#8a6d4a')));
  const shopGlows = [M.shopWarm, M.shopWarm, M.shopGlow, M.shopCool, M.shopDim];
  // Position hash for per-panel variation: keeps the seeded rnd() stream (layout, signs, tanks) unchanged.
  const hash = (...v) => { let h = 0; for (const n of v) h = (Math.imul(h ^ Math.round(n * 4), 16777619) >>> 0); return h; };
  // Blade signs: same field palette as the tall neon panels, one canvas per (colour, shop name), memoised so the
  // blades still batch into one mesh per material.
  const bladeCols = [['#e8321b', '#2a0f0c'], ['#2ee6a8', '#0c2418'], ['#f0c95e', '#241a08']]; // the old slab hues
  const bladeNames = [['酒家', '燒臘', '餅家'], ['涼茶', '藥行', '金行'], ['米舖', '麵家', '押店']];
  const bladeMats = [];
  const bladeMat = (ci, ni) => bladeMats[ci * 3 + ni] ??= textMat(THREE, `blade${ci}.${ni}`, 192, 512,
    0xffffff, true, signText(bladeNames[ci][ni], bladeCols[ci][0], bladeCols[ci][1], true));

  const colliders = [];
  const collide = (cx, cy, cz, hx, hy, hz) => colliders.push({ type: 'box', center: [cx, cy, cz], half: [hx, hy, hz], rotY: 0 });

  // ---------- ground, roads, sidewalks ----------
  B.plane(M.asphalt, (VX0 + VX1) / 2, 0, 45, VX1 - VX0, 130, 0, -Math.PI / 2); // z -20..110
  // uv 1 per 2 m on each axis: scalar uvScale squished the 4 m Z axis to 6.25 cm tiles on 128 m slabs, aliasing into a seam.
  const slab = (x0, x1, z0, z1, mat = M.sidewalk) => {
    B.box(mat, (x0 + x1) / 2, SW / 2, (z0 + z1) / 2, x1 - x0, SW, z1 - z0, 0, 0, 0, [(x1 - x0) / 2, (z1 - z0) / 2]);
  };
  // walkable rects [x0,x1,z0,z1,y]; sidewalks also drawn as slabs.
  const walkRects = [];
  const walk = (x0, x1, z0, z1, y = SW) => walkRects.push([x0, x1, z0, z1, y]);
  // north side of main road (z 22..26) with side street gap x 58..70
  slab(VX0, 58, 22, 26); slab(70, VX1, 22, 26);
  walk(BX0, 58, 22, 26); walk(70, BX1, 22, 26);
  // side street sidewalks + north alley run to z=-20, the seam with the harbour promenade (district/harbour.js)
  slab(54, 58, -20, 22); slab(70, 74, -20, 22); walk(54, 58, -20, 22); walk(70, 74, -20, 22);
  slab(36, 40, -20, 22); walk(36, 40, -20, 22);
  slab(VX0, VX1, 38, 42); walk(BX0, BX1, 38, 42);                                           // south of main road
  // plaza x 26..44 z 42..52 keeps a sightline zebra -> tram street; tree planter in the NE corner (40..44, 42..46) is not walkable
  slab(26, 44, 42, 52, M.plaza);
  walk(26, 40, 42, 46); walk(26, 44, 46, 52);
  slab(VX0, VX1, 52, 56); walk(BX0, BX1, 52, 56);                                           // shop frontage
  slab(VX0, VX1, 66, 80); walk(BX0, BX1, 66, 76);                                           // day row (stalls/sign zone z 76..80 not walkable)
  // kerb edges (light strips on the road-facing sides)
  const kerbX = (x0, x1, z) => B.box(M.kerb, (x0 + x1) / 2, SW / 2 + 0.015, z, x1 - x0, SW + 0.03, 0.3);
  kerbX(VX0, 58, 25.9); kerbX(70, VX1, 25.9); kerbX(VX0, VX1, 38.1); kerbX(VX0, VX1, 55.9); kerbX(VX0, VX1, 66.1);
  B.box(M.kerb, 57.9, SW / 2 + 0.015, 1, 0.2, SW + 0.03, 42); B.box(M.kerb, 70.1, SW / 2 + 0.015, 1, 0.2, SW + 0.03, 42);

  // ---------- road markings ----------
  const paintY = PAINT_Y;
  const dashes = (z, x0, x1, skip) => { for (let x = x0; x < x1; x += 6) if (!skip.some(([a, b]) => x + 3 > a && x < b)) B.plane(M.paint, x + 1.5, paintY, z, 3, 0.15, 0, -Math.PI / 2); };
  const cwSkip = [[8.6, 25], [34, 42], [58, 70]];
  dashes(29, VX0, VX1, cwSkip); dashes(35, VX0, VX1, cwSkip);
  for (const dz of [-0.12, 0.12]) for (const [a, b] of [[VX0, 8.6], [25, 34], [42, 58], [70, VX1]]) B.plane(M.paint, (a + b) / 2, paintY, 32 + dz, b - a, 0.12, 0, -Math.PI / 2);
  // stop lines (LHT: eastbound north half, westbound south half)
  B.plane(M.paint, 8.6, paintY, 29, 0.4, 6, 0, -Math.PI / 2); B.plane(M.paint, 34, paintY, 29, 0.4, 6, 0, -Math.PI / 2);
  B.plane(M.paint, 19.4, paintY, 35, 0.4, 6, 0, -Math.PI / 2); B.plane(M.paint, 42, paintY, 35, 0.4, 6, 0, -Math.PI / 2);
  B.plane(M.paint, 67, paintY, 15, 6, 0.4, 0, -Math.PI / 2);
  for (let z = -20; z < 14; z += 6) B.plane(M.paint, 64, paintY, z + 1.5, 0.15, 3, 0, -Math.PI / 2);

  // ---------- crosswalks (zebra stripes parallel to traffic) ----------
  const crosswalks = [];
  const mainLanes = ['main.eb.1', 'main.eb.2', 'main.wb.2', 'main.wb.1'];
  function crosswalk(id, x0, x1, z0, z1, signalId, crossesLanes, stripe = 0.5, period = 1.0, first = 0.5, east = 0) {
    const alongZ = z1 - z0 > x1 - x0; // walking direction = long axis
    // flat paint on the asphalt plane (a 2 cm box showed its dark side faces as raised planks)
    if (alongZ) for (let z = z0 + first; z < z1 - 0.3; z += period) B.plane(M.zebra, (x0 + x1 + east) / 2, PAINT_Y, z, x1 - x0 - 0.4 + east, stripe, 0, -Math.PI / 2);
    else for (let x = x0 + 0.5; x < x1 - 0.3; x += 1.0) B.plane(M.zebra, x, PAINT_Y, (z0 + z1) / 2, 0.5, z1 - z0 - 0.4, 0, -Math.PI / 2);
    walk(x0, x1, z0, z1, CW);
    crosswalks.push({ id, polygon: [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], signalId, crossesLanes });
  }
  crosswalk('cw.main', 9.6, 18.4, 26, 38, 'sig.main.ped', mainLanes, 0.56, 1.2, 0.76, 0.35);   // hero zebra, centre (14,32)
  crosswalk('cw.east', 35, 41, 26, 38, 'sig.main.ped', mainLanes);   // in line with the alley gap (38,32)
  crosswalk('cw.side', 58, 70, 16, 20, 'sig.side.ped', ['side.sb', 'main.eb.1']);
  crosswalk('cw.tram', 33, 37, 56, 66, 'sig.tram.ped', ['tram']);

  // Cast-iron manhole on the hero zebra, inside the stripe gap on the eb.1/eb.2 seam (z 28.75..29.25): flush, no collider.
  // DataTexture, not canvas: same pixels headless, and GLTFExporter writes it.
  {
    const S = 128, px = new Uint8Array(S * S * 4), tick = Math.PI / 6;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const u = (x + 0.5) / S * 2 - 1, v = (y + 0.5) / S * 2 - 1, r = Math.hypot(u, v), a = Math.round(Math.atan2(v, u) / tick) * tick;
      const hole = Math.hypot(u - 0.62 * Math.cos(a), v - 0.62 * Math.sin(a)) < 0.085;
      const g = hole ? 10 : r > 0.82 && r < 0.92 ? 150 : r > 0.36 && r < 0.42 ? 120 : ((x >> 3) ^ (y >> 3)) & 1 ? 76 : 58;
      px.set([g, g, g + 4, 255], (y * S + x) * 4);
    }
    const map = new THREE.DataTexture(px, S, S);
    map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 16; map.generateMipmaps = true;
    map.magFilter = THREE.LinearFilter; map.minFilter = THREE.LinearMipmapLinearFilter; map.needsUpdate = true;
    const lid = new THREE.Mesh(new THREE.CircleGeometry(0.25, 32).rotateX(-Math.PI / 2), std('castIron', 0xffffff, { map, roughness: 0.45, metalness: 0.5 }));
    lid.name = 'crossing.manhole'; lid.position.set(11.6, PAINT_Y + 0.002, 29); group.add(lid);
  }

  // ---------- tram: embedded track z=60.6, portals at both ends, hidden underground loop-back ----------
  const TZ = 60.6, TX0 = -36, TX1 = 76;
  B.box(M.trackBed, (VX0 + VX1) / 2, 0.005, TZ, VX1 - VX0, 0.01, 2.6);
  for (const dz of [-0.7175, 0.7175]) B.box(M.rail, (VX0 + VX1) / 2, 0.025, TZ + dz, VX1 - VX0, 0.04, 0.08);
  B.box(M.pole, (TX0 + TX1) / 2, 6.0, TZ, TX1 - TX0, 0.03, 0.03); // overhead contact wire
  // x=38 clears cw.tram (33..37); the pole that would stand at x=22 stands at 27.5 instead, past the 專修各國鐘錶 blade
  // (x 25.8): at 22 it stood beside the blade from tram-tele and over its edge in the shopfront dolly
  // the second pole stands at x=-2, not 6: at 6 it cut 德昌茶莊 in half in the shopfront dolly
  for (const x of [-26, -10, -2, 27.5, 38, 54, 70]) {
    B.cyl(M.pole, x, 3.3, 55.6, 0.1, 6.6); B.box(M.pole, x, 6.35, (55.6 + TZ) / 2, 0.08, 0.08, TZ - 55.6 + 0.2);
    collide(x, 3.3, 55.6, 0.12, 3.3, 0.12);
  }
  // portals: closed gatehouses straddling the tram street; dark mouth on the inner face
  for (const [x0, x1, mouthX, ry] of [[-46, -36, -35.97, Math.PI / 2], [76, 86, 75.97, -Math.PI / 2]]) {
    B.box(walls[5], (x0 + x1) / 2, 4, 61, x1 - x0, 8, 10); B.box(M.roof, (x0 + x1) / 2, 8.15, 61, x1 - x0 + 0.3, 0.3, 10.3);
    B.plane(M.mouth, mouthX, 2.1, TZ, 3.6, 4.2, ry);
    collide((x0 + x1) / 2, 4, 61, (x1 - x0) / 2, 4, 5);
  }
  const tramTrack = {
    points: [[TX0, 0, TZ], [TX1, 0, TZ], [78, 0, TZ], [86, -6, TZ], [90, -8, TZ], [-50, -8, TZ], [-44, -6, TZ], [-38, 0, TZ]],
    loop: true, surface: [TX0, TX1], // surface run eastbound; ramps + return are inside portals / underground
  };

  // ---------- buildings: closed boxes, windows on all faces, shopfronts on street faces ----------
  // Ground-floor shopfront: a run of glazed bays with mullions between them, each bay's glow picked by a
  // position hash (warm / cool / dim, or dark with a silhouette or blinds), plus stall clutter and grime.
  // Bays are ~1.7 m so a frontage reads as many small shops instead of a few big flat sheets; every bay is
  // split by a transom bar and dressed with interior clutter (counter, shelves, goods, shutter, door, poster).
  const goodsMats = [M.awnRed, M.awnGreen, M.awnCream];
  // wooden door with glazing bars, a kick panel and a brass handle; (x,z) is its centre on the wall
  function door(x, z, nx, nz, ry, w, h) {
    B.box(M.shopStall, x, h / 2 + 0.2, z, w, h, 0.05, ry);
    B.plane(M.shopDim, x + nx * 0.028, h * 0.66 + 0.2, z + nz * 0.028, w - 0.24, h * 0.5, ry);
    B.box(M.shopStall, x + nx * 0.035, h * 0.66 + 0.2, z + nz * 0.035, 0.04, h * 0.5, 0.02, ry);
    B.box(M.shopStall, x + nx * 0.035, h * 0.66 + 0.2, z + nz * 0.035, w - 0.24, 0.04, 0.02, ry);
    B.box(M.shopMullion, x + nx * 0.03, h * 0.21 + 0.2, z + nz * 0.03, w - 0.24, h * 0.24, 0.02, ry);
    const u = w / 2 - 0.09;
    B.box(brass, x + nz * u + nx * 0.07, 1.15, z - nx * u + nz * 0.07, 0.05, 0.05, 0.06, ry);
  }
  const brass = std('brass', 0xb89858, { metalness: 0.8, roughness: 0.3 });
  function shopfront(fx, fz, nx, nz, ry, len) {
    const span = len - 1.6, bays = Math.max(2, Math.round(span / 1.7)), bw = span / bays;
    const vis = 0.08;                                              // glass proud of the facade, under the awning
    for (let i = 0; i < bays; i++) {
      const u = -span / 2 + bw * (i + 0.5), bx = fx + u * nz, bz = fz - u * nx;
      const hv = hash(bx, bz), kind = hv % 10;
      // 0-1 dark with a silhouette, 2 blinds, 6 cool, 9 dim, rest warm at two strengths
      const glow = kind < 2 ? M.shopDim : kind === 2 ? M.shopGlow : kind === 6 ? M.shopCool : kind === 9 ? M.shopDim : shopGlows[kind % shopGlows.length];
      const px = bx + nx * vis, pz = bz + nz * vis;
      B.plane(glow, px, 1.45, pz, bw - 0.14, 2.02, ry);             // main pane, below the transom bar
      B.plane(hash(bx + 11, bz - 5) % 3 ? M.shopGlow : M.shopDim, px, 2.64, pz, bw - 0.2, 0.18, ry); // transom, lit separately
      B.box(M.shopMullion, px + nx * 0.01, 2.5, pz + nz * 0.01, bw - 0.1, 0.1, 0.05, ry); // transom bar
      if (kind === 2) {                                             // venetian blind: thin slats over the top half
        for (let k = 0; k < 11; k++) B.plane(M.shopStall, px + nx * 0.025, 2.4 - k * 0.09, pz + nz * 0.025, bw - 0.18, 0.025, ry); // planes: triangle budget
        B.box(M.shopStall, px + nx * 0.012, 1.42, pz + nz * 0.012, bw - 0.16, 0.06, 0.045, ry);
      } else if (kind < 2 || kind % 3 === 0) {                      // counter with jars in front of the painted shelves
        B.box(M.shopStall, px + nx * 0.02, 0.72, pz + nz * 0.02, bw - 0.3, 0.06, 0.2, ry);
        for (let k = 0; k < 4; k++) {
          const u = (k - 1.5) * (bw - 0.4) / 4, jx = px + nz * u + nx * 0.08, jz = pz - nx * u + nz * 0.08;
          const jh = 0.14 + ((hv >>> k) % 3) * 0.05, jr = 0.045 + ((hv >>> (k + 3)) % 2) * 0.015;
          // box tins/jars keep district under the 300k triangle budget (cylinders added >110k tris)
          B.box(goodsMats[(hv >>> (k + 2)) % 3], jx, 0.75 + jh / 2, jz, jr * 2, jh, jr * 2, ry);
          B.box(M.shopMullion, jx, 0.765 + jh, jz, jr * 1.3, 0.03, jr * 1.3, ry);
        }
      } else if (kind === 8) {                                      // half-drawn roller shutter over a dark bay
        B.box(M.shutter, px + nx * 0.015, 1.9, pz + nz * 0.015, bw - 0.16, 1.0, 0.05, ry);
        for (let k = 0; k < 8; k++) B.plane(M.shopMullion, px + nx * 0.04, 1.46 + k * 0.125, pz + nz * 0.04, bw - 0.16, 0.018, ry);
      } else if (kind === 5 || kind === 7) {                        // glazed wooden door
        door(px + nx * 0.02, pz + nz * 0.02, nx, nz, ry, bw - 0.3, 2.2);
      }
      if ((hv >> 5) % 4 === 0) B.plane(M.poster, px + nx * 0.05, 1.9, pz + nz * 0.05, Math.min(0.6, bw * 0.35), 0.8, ry); // poster panel
      if ((hv >> 3) % 3 === 0) B.box(M.lampHead, px + nx * 0.04, 2.32, pz + nz * 0.04, 0.05, 0.12, 0.05);                // pendant bulb
      // grime: a dark skirting band and a stained patch near the head, both thinner than the bay
      B.box(M.shopGrime, px + nx * 0.005, 0.28, pz + nz * 0.005, bw - 0.2, 0.5, 0.02, ry);
      B.box(M.shopGrime, px + nx * 0.005 + nz * ((hv % 5 - 2) * 0.2), 2.55, pz + nz * 0.005 - nx * ((hv % 5 - 2) * 0.2), bw * 0.35, 0.22, 0.02, ry);
    }
    for (let i = 0; i <= bays; i++) {                               // mullions: frame posts between bays and at both ends
      const u = -span / 2 + bw * i, mx = fx + u * nz, mz = fz - u * nx;
      B.box(M.shopMullion, mx + nx * (vis + 0.02), 1.6, mz + nz * (vis + 0.02), 0.1, 2.4, 0.08, ry);
    }
    B.box(M.shopMullion, fx + nx * (vis + 0.02), 2.8, fz + nz * (vis + 0.02), span, 0.12, 0.08, ry); // head rail
    B.box(M.shopMullion, fx + nx * (vis + 0.02), 0.42, fz + nz * (vis + 0.02), span, 0.08, 0.06, ry); // stall riser
  }

  // Upper storeys of a facade: the ground band (or shopfront) stopped at ~3.6 m, so everything above read as
  // a flat slab from the street (德昌茶莊's wall beside Wing Kee was the worst). Same vocabulary continued
  // upward: string course, brick courses, corner pilasters, a painted ghost sign and an AC box.
  function upperBand(fx, fz, nx, nz, ry, len, h, course) {
    const off = 0.045, top = h - 0.55;
    if (course) B.box(M.stone, fx + nx * off, 4.0, fz + nz * off, len, 0.12, 0.1, ry); // string course over the band
    // thin flat details are planes (2 tris), not boxes (12): the district has a 300k triangle budget
    for (let y = 4.32; y < top - 0.4; y += 0.44) B.plane(M.shopGrime, fx + nx * 0.02, y, fz + nz * 0.02, len - 0.3, 0.035, ry); // brick courses
    for (const e of [-1, 1]) B.box(M.stone, fx + e * (len / 2 - 0.22) * nz + nx * 0.04, (4.0 + top) / 2, fz - e * (len / 2 - 0.22) * nx + nz * 0.04, 0.26, top - 4.0, 0.09, ry); // pilasters
    if (len > 4.5 && top > 5.2) {                                                       // painted wall sign
      const su = (hash(fx, fz, 3) % 5 - 2) * len * 0.1;
      B.plane(wallSigns[hash(fz, fx, 7) % 3], fx + su * nz + nx * 0.03, 6.0, fz - su * nx + nz * 0.03, Math.min(3.0, len * 0.5), 0.85, ry);
    }
    if (hash(fz, fx) % 2) B.box(M.acUnit, fx + (len * 0.22) * nz + nx * 0.18, 4.9, fz - (len * 0.22) * nx + nz * 0.18, 0.62, 0.42, 0.3, ry);
  }
  // Faces without a shopfront (side walls, returns, alley ends) used to be blank up to the first window row,
  // so their ground storey gets structure: stone plinth and string courses, service bays between them
  // (windows, roller shutters, vent grilles, doors) and corner pilasters. Boxes are sized width-along-wall in
  // x and thin in z, then rotated by ry like the planes, so they lie flat on every face.
  function groundBand(fx, fz, nx, nz, ry, len, h) {
    const off = 0.045;
    B.box(M.stone, fx + nx * off, 0.3, fz + nz * off, len, 0.6, 0.09, ry);                        // plinth course
    B.box(M.stone, fx + nx * (off + 0.01), 3.45, fz + nz * (off + 0.01), len, 0.16, 0.11, ry);    // string course
    if (h > 9) B.box(M.stone, fx + nx * (off + 0.01), h - 0.55, fz + nz * (off + 0.01), len, 0.22, 0.13, ry); // top course
    const n = Math.max(2, Math.round((len - 1) / 2.4)), st = (len - 1) / n;
    for (let i = 0; i < n; i++) {
      const u = -len / 2 + 0.5 + st * (i + 0.5), wx = fx + u * nz, wz = fz - u * nx;
      const hv = hash(wx, wz, h) % 6, bw = st - 0.5;
      if (hv < 2) {                                                // service window: frame, glass, sill
        B.box(M.winFrame, wx + nx * 0.03, 1.6, wz + nz * 0.03, bw, 1.5, 0.07, ry);
        B.plane(hv ? M.winDim : M.winDark, wx + nx * 0.05, 1.6, wz + nz * 0.05, bw - 0.2, 1.3, ry);
        B.box(M.sill, wx + nx * 0.06, 0.82, wz + nz * 0.06, bw + 0.1, 0.08, 0.2, ry);
      } else if (hv < 4) {                                          // roller shutter with slats
        B.box(M.shutter, wx + nx * 0.03, 1.5, wz + nz * 0.03, bw, 1.9, 0.06, ry);
        for (let k = 0; k < 5; k++) B.plane(M.shopMullion, wx + nx * 0.07, 0.75 + k * 0.36, wz + nz * 0.07, bw, 0.05, ry);
      } else if (hv === 4) {                                        // vent grille over a low door
        for (let k = 0; k < 4; k++) B.box(M.shopMullion, wx + nx * 0.03, 2.35 + k * 0.16, wz + nz * 0.03, bw, 0.08, 0.05, ry);
        B.box(M.shopMullion, wx + nx * 0.03, 1.15, wz + nz * 0.03, bw - 0.3, 1.9, 0.06, ry);
        door(wx + nx * 0.05, wz + nz * 0.05, nx, nz, ry, bw - 0.46, 1.8);
      } else {                                                     // goods window with a lit sign strip
        B.plane(M.shopDim, wx + nx * 0.045, 1.45, wz + nz * 0.045, bw - 0.2, 1.7, ry);
        B.box(M.shopStall, wx + nx * 0.06, 0.9, wz + nz * 0.06, bw * 0.6, 0.1, 0.14, ry);
        B.box(M.shopGlow, wx + nx * 0.06, 2.42, wz + nz * 0.06, bw * 0.7, 0.08, 0.05, ry);
      }
    }
    for (const e of [-1, 1]) {                                      // corner pilasters up to the string course
      B.box(M.stone, fx + e * (len / 2 - 0.2) * nz + nx * (off + 0.02), 1.8, fz - e * (len / 2 - 0.2) * nx + nz * (off + 0.02), 0.32, 3.6, 0.12, ry);
    }
    upperBand(fx, fz, nx, nz, ry, len, h, true);
  }
  function building(x0, x1, z0, z1, h, fronts, wall) {
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0;
    B.box(wall, cx, h / 2, cz, w, h, d);
    B.box(M.roof, cx, h + 0.15, cz, w + 0.2, 0.3, d + 0.2);
    const faces = [[cx, z1 + 0.03, 0, w, 'S'], [cx, z0 - 0.03, Math.PI, w, 'N'], [x1 + 0.03, cz, Math.PI / 2, d, 'E'], [x0 - 0.03, cz, -Math.PI / 2, d, 'W']];
    for (const [fx, fz, ry, len, tag] of faces) {
      const nx = Math.round(Math.sin(ry)), nz = Math.round(Math.cos(ry)); // outward normal
      const cols = Math.max(1, Math.floor((len - 2) / 2.8)), step = (len - 2) / cols;
      // Window = recessed glass inside a frame + sill + mullion cross, all on the face plane (never across an edge,
      // since u stays inside len/2 - 1). Lit brightness varies so the row is not a flat pasted strip.
      for (let y = 4.6; y + 1 < h - 0.8; y += 3.2) for (let i = 0; i < cols; i++) {
        // brightness from a local hash, not rnd(): keeps the seeded stream (and the rest of the district) unchanged
        const u = -len / 2 + 1 + step * (i + 0.5), wx = fx + u * nz, wz = fz - u * nx;
        const lit = ((Math.round(wx * 5) * 7 + Math.round(y * 3) * 13 + Math.round(wz * 5) * 17) % 10) / 10;
        const glass = lit < 0.3 ? M.winLit : lit < 0.45 ? M.winDim : M.winDark;
        // dims are width-along-wall x, thin in z, then ry rotates them onto E/W faces too (a box rotated 90 deg
        // swaps x/z, so the old per-face ternary turned side windows into fins perpendicular to the wall)
        B.box(M.winFrame, wx - nx * 0.02, y, wz - nz * 0.02, 1.5, 1.8, 0.08, ry);
        B.plane(glass, wx + nx * 0.03, y, wz + nz * 0.03, 1.3, 1.6, ry);
        B.box(M.winFrame, wx + nx * 0.05, y, wz + nz * 0.05, 0.06, 1.6, 0.04, ry);
        B.box(M.winFrame, wx + nx * 0.05, y, wz + nz * 0.05, 1.3, 0.06, 0.04, ry);
        B.box(M.sill, wx + nx * 0.08, y - 0.86, wz + nz * 0.08, 1.6, 0.08, 0.22, ry);
        // AC condenser on some sills: a real facade is not just glass in stone. Hash, not rnd(), so the
        // seeded layout (signs, tanks, awnings) stays exactly as it was.
        if (hash(wx, wz, y) % 5 === 0) B.box(M.acUnit, wx + nx * 0.18, y - 1.02, wz + nz * 0.18, 0.62, 0.42, 0.3, ry);
      }
      // drainpipe at one end of the facade, from the ground band to just under the roof: vertical lines
      // break the flat wall at every distance, which is what reads most at 4K
      const pe = (len / 2 - 0.35) * (hash(fx, fz) % 2 ? 1 : -1);
      B.cyl(M.pipe, fx + pe * nz + nx * 0.09, h / 2, fz - pe * nx + nz * 0.09, 0.05, h - 0.4);
      if (fronts.includes(tag) && len > 4) { // ground-floor shopfront + awning
        shopfront(fx, fz, nx, nz, ry, len);
        const aw = awnings[Math.floor(rnd() * 3)];
        // neon-street.js builds its own frontage (signs, low awnings) across this stretch of the tram street
        const neonFront = Math.abs(fz - 52.03) < 0.01 && fx + len / 2 > -25 && fx - len / 2 < -9;
        if (!neonFront) {
          B.box(aw, fx + nx * 0.6, 3.25, fz + nz * 0.6, nz ? len - 1.2 : 1.2, 0.1, nz ? 1.2 : len - 1.2, 0, 0.25 * nz, -0.25 * nx); // slopes down outward
          // underside in shadow: from the low cameras the cloth's lower face is half the frame, and a lit stripe
          // texture there read as a glowing ceiling; real awning undersides are dark.
          B.box(M.awnUnder, fx + nx * 0.6, 3.185, fz + nz * 0.6, nz ? len - 1.25 : 1.15, 0.02, nz ? 1.15 : len - 1.25, 0, 0.25 * nz, -0.25 * nx);
          // valance: alternating stripes hanging off the outer lip, so the awning reads as cloth, not a slab
          const vLen = len - 1.2, vx = fx + nx * 1.2, vz = fz + nz * 1.2, vy = 2.98;
          const stripe = aw.name === 'awnCream' ? M.awnRed : M.awnCream;
          for (let k = 0; k < Math.floor(vLen / 0.6); k++) {
            const u = -vLen / 2 + 0.3 + k * 0.6;
            B.box(k % 2 ? stripe : aw, vx + u * nz, vy, vz - u * nx, nz ? 0.6 : 0.05, 0.22, nz ? 0.05 : 0.6);
          }
        }
        // stone cornice + dentils over the awning close the blank band before the first window row
        B.box(M.stone, fx + nx * 0.05, 3.6, fz + nz * 0.05, len - 0.3, 0.1, 0.08, ry);
        for (let k = 0; k < Math.floor((len - 1) / 1.1); k++) {
          const u = -(len - 1) / 2 + 0.55 + k * 1.1;
          B.box(M.trim, fx + u * nz + nx * 0.04, 3.52, fz - u * nx + nz * 0.04, 0.16, 0.1, 0.05, ry);
        }
        if (rnd() < 0.5) { // vertical neon blade sign at one end, on a bracket arm flush to the facade
          // Band fits between the awning (top 3.45 m) and the frame top of the wide and hero shots: a 3.2 m blade at
          // 5.5-7.5 m ran off the top, and a lower one dipped into the awning. One rnd() draw each as before, so the
          // rest of the seeded layout is unchanged.
          const e = (len / 2 - 0.8) * (rnd() < 0.5 ? -1 : 1), by = 4.72 + rnd() * 0.12;
          const ci = Math.floor(rnd() * 3), ni = hash(e, fx, fz) % 3, BH = 2.2;
          const bx = fx + e * nz, bz = fz - e * nx;               // wall point under the blade
          const blx = bx + nx * 0.5, blz = bz + nz * 0.5;          // blade centre, 0.5 m off the wall
          B.box(M.pole, bx + nx * 0.25, by + BH / 2 + 0.1, bz + nz * 0.25, nz ? 0.06 : 0.5, 0.06, nz ? 0.5 : 0.06); // top arm
          B.box(M.pole, bx + nx * 0.25, by - BH / 2 - 0.1, bz + nz * 0.25, nz ? 0.06 : 0.5, 0.06, nz ? 0.5 : 0.06); // bottom arm
          // Dark casing + two face planes so text never wraps onto the thin side edges.
          B.box(M.housing, blx, by, blz, nz ? 0.14 : 0.9, BH, nz ? 0.9 : 0.14);
          const bm = bladeMat(ci, ni);
          if (nz) {
            B.plane(bm, blx + 0.075, by, blz, 0.9, BH, Math.PI / 2);
            B.plane(bm, blx - 0.075, by, blz, 0.9, BH, -Math.PI / 2);
          } else {
            B.plane(bm, blx, by, blz + 0.075, 0.9, BH, 0);
            B.plane(bm, blx, by, blz - 0.075, 0.9, BH, Math.PI);
          }
        }
        upperBand(fx, fz, nx, nz, ry, len, h, false); // the band above the shopfront was still a blank slab
      } else if (len > 3) {
        groundBand(fx, fz, nx, nz, ry, len, h);
      }
    }
    if (rnd() < 0.6) B.cyl(M.tank, cx + (rnd() - 0.5) * w * 0.5, h + 1.1, cz + (rnd() - 0.5) * d * 0.5, 1.0, 1.6);
    if (rnd() < 0.7) B.box(M.tank, cx + (rnd() - 0.5) * w * 0.6, h + 0.6, cz + (rnd() - 0.5) * d * 0.6, 1.2, 0.6, 0.8);
    collide(cx, h / 2, cz, w / 2, h / 2, d / 2);
  }
  function row(x0, x1, z0, z1, hMin, hMax, fronts) {
    let x = x0;
    while (x1 - x > 0.5) {
      let w = 8 + rnd() * 8; if (x1 - x - w < 6) w = x1 - x;
      building(x, x + w, z0, z1, hMin + rnd() * (hMax - hMin), fronts, walls[Math.floor(rnd() * walls.length)]);
      x += w;
    }
  }
  // north row (front z=22 faces the main road), split by the alley and the side street
  row(VX0, 36, -10, 22, 12, 30, ['S']); row(40, 54, -10, 22, 12, 26, ['S', 'E']); row(74, VX1, -10, 22, 12, 30, ['S', 'W']);
  // south block between main road (z=42) and tram street (z=52): two frontages; low near the zebra
  row(VX0, 3.6, 42, 52, 8, 22, ['N', 'S']);
  building(3.6, 10.9, 42, 52, 7.5, ['N'], walls[2]);           // Wing Kee's left neighbour (德昌茶莊)
  row(44, VX1, 42, 52, 8, 22, ['N', 'S', 'W']);
  // day row (front z=80 faces north, toward the tram street)
  row(VX0, VX1, 80, 96, 8, 14, ['N']);

  // ---------- Wing Kee (adapted from street3d.js; shop.position (18.4,0,52)) ----------
  const shop = new THREE.Group(); shop.name = 'shop.wingkee'; shop.position.set(18.4, 0, 52); group.add(shop);
  const SB = makeBatcher(THREE);
  const wkWall = std('wkWall', 0x8a7f68, { roughness: 0.95 }), darkWood = std('darkWood', 0x33291e);
  SB.box(wkWall, 0, 2.7, -5.175, 15, 5.4, 9.65);                                   // closed body z 42..51.65
  SB.box(M.roof, 0, 5.5, -5.6, 15.2, 0.2, 9.0);
  SB.box(wkWall, 0, 5.8, -0.73, 15, 0.9, 0.74); // upper wall under the slope, so the raised eave is not floating in open sky
  // front slope raised and pulled back: its eave and the rafter row used to cross the fascia and clip the
  // Wing Kee letters from the low tram-tele / dolly cameras. The eave now sits above the sign top (6.0 m)
  // and behind its plane, so the sign occludes the underside from below.
  SB.box(M.roof, 0, 6.62, -0.85, 16, 0.18, 2.5, 0, 0.48);                           // tiled front slope
  SB.cyl(std('ridge', 0x232a26), 0, 6.55, -0.15, 0.09, 16, Math.PI / 2);
  const tile = std('tile', 0x3a423c);
  for (let i = -7; i <= 7; i++) SB.box(tile, i * 1.05, 6.62, -0.85, 0.16, 0.06, 2.5, 0, 0.48);
  // Display window: a back-lit board graded from deep amber at the head to warm cream over the counter, in front of
  // it a stepped watch display (eight clock faces with hands at hashed times, on stands), a grandfather-clock
  // silhouette and a counter lamp. Positions come from hash(), not rnd(), so the seeded district stream is unchanged.
  // Dark velvet backing: bright emissive boards clipped to solid white and drowned the watch silhouettes.
  const winGlow = std('wkWindow', 0x2a2016, { emissive: 0x45311c, emissiveIntensity: 0.14, roughness: 0.92 });
  const winWarm = std('wkWindowWarm', 0x332619, { emissive: 0x523920, emissiveIntensity: 0.16, roughness: 0.92 });
  const winMid = std('wkWindowMid', 0x211912, { emissive: 0x332515, emissiveIntensity: 0.1, roughness: 0.94 });
  const winDeep = std('wkWindowDeep', 0x17110c, { emissive: 0x22180e, emissiveIntensity: 0.06, roughness: 0.95 });
  for (const [y, h, m] of [[2.53, 0.34, winDeep], [2.17, 0.38, winMid], [1.7, 0.54, winGlow], [1.02, 0.82, winWarm]])
    SB.box(m, -3.4, y, -0.36, 4.5, h, 0.08);                                        // back-lit board, four bands
  SB.box(darkWood, -3.4, 2.78, -0.28, 4.9, 0.16, 0.3); SB.box(darkWood, -3.4, 0.42, -0.28, 4.9, 0.16, 0.3);
  SB.box(darkWood, -5.76, 1.6, -0.28, 0.14, 2.52, 0.3); SB.box(darkWood, -1.04, 1.6, -0.28, 0.14, 2.52, 0.3);
  SB.box(darkWood, -3.4, 1.46, -0.3, 4.5, 0.07, 0.18);                              // transom
  SB.box(darkWood, -3.4, 0.72, -0.24, 4.5, 0.1, 0.26);                              // counter ledge
  const watch = [std('watchSteel', 0xaeb4b8, { metalness: 0.8, roughness: 0.3 }), std('watchGold', 0xc9a24e, { metalness: 0.8, roughness: 0.3 })];
  const dial = std('wkDial', 0xd8c8a8, { emissive: 0xd8c8a8, emissiveIntensity: 0.2, roughness: 0.5 });
  const hand = std('wkHand', 0x241d14, { roughness: 0.6 });
  const mount = std('watchDark', 0x22392f, { metalness: 0.7, roughness: 0.3 });     // display risers and pads
  const wkCase = std('wkCase', 0x4a3d30, { metalness: 0.75, roughness: 0.28 });      // watch case / lugs
  const wkGlow = std('wkGlow', 0xc09a5e, { emissive: 0xb07a3a, emissiveIntensity: 0.5, metalness: 0.5, roughness: 0.35 }); // warm bezel
  const wkStrap = std('wkStrap', 0x2b2118, { roughness: 0.9 });                      // leather band
  const strapMats = [wkStrap, std('wkStrapOx', 0x3c201a, { roughness: 0.85 }), std('wkStrapTan', 0x5c422a, { roughness: 0.92 })];
  const wkBezelPale = std('wkBezelPale', 0xd9cbb2, { emissive: 0xa88a5c, emissiveIntensity: 0.4, metalness: 0.6, roughness: 0.3 });
  SB.box(mount, -3.4, 1.56, -0.32, 4.3, 0.05, 0.1);                              // upper riser
  SB.box(mount, -3.4, 0.79, -0.32, 4.3, 0.06, 0.12);                             // lower riser
  for (let i = 0; i < 8; i++) {
    // spacing and height jittered by hash: a perfect grid of identical objects reads as a texture, not a display
    const row = i >> 2, x = -4.95 + (i % 4) * 1.05 + (hash(i, 3) % 3 - 1) * 0.055,
      y = (row ? 1.08 : 1.86) + (hash(i, 7) % 3 - 1) * 0.02, z = -0.29;
    const hv = hash(x, y), rc = row ? 0.148 + (hv % 7) * 0.008 : 0.168 + (hv % 5) * 0.009; // case sizes vary a little
    const sm = strapMats[hash(i, 11) % 3], bz = hash(i, 13) % 2 ? wkGlow : wkBezelPale;
    const min = hv % 60, hr = hash(y, x) % 12 + min / 60, ma = (min / 60) * Math.PI * 2, ha = (hr / 12) * Math.PI * 2;
    const sa = (hash(x, y, 7) % 60) / 60 * Math.PI * 2;
    // stepped plinth instead of one identical stick: wide base, narrow column, dark mount block, felt pad
    SB.box(darkWood, x, y - 0.35, z + 0.02, 0.22, 0.06, 0.16);
    SB.box(darkWood, x, y - 0.29, z + 0.02, 0.13, 0.12, 0.1);
    SB.box(mount, x, y - 0.2, z + 0.02, 0.09, 0.09, 0.07);
    if (row) SB.box(mount, x, y - rc - 0.14, z + 0.01, 0.17, 0.03, 0.1);          // velvet pad
    // the watch itself: lugs, crown, case, bezel, dial, ticks, three hands, and a leather strap that runs behind
    // the case and tapers away top and bottom (a dial on a bare plinth reads as a wall clock, not a watch)
    SB.box(sm, x, y + rc + 0.085, z + 0.02, rc * 0.88, 0.11, 0.028);                  // upper strap, wide at the lugs
    SB.box(sm, x, y + rc + 0.175, z + 0.02, rc * 0.62, 0.09, 0.026);                  // upper strap taper
    SB.box(sm, x, y - rc - 0.085, z + 0.02, rc * 0.88, 0.11, 0.028);                  // lower strap
    SB.box(sm, x, y - rc - 0.175, z + 0.02, rc * 0.6, 0.1, 0.026);                    // lower strap taper
    SB.box(watch[1], x, y - rc - 0.235, z + 0.036, 0.026, 0.022, 0.01);               // buckle
    for (const e of [-1, 1]) SB.box(wkCase, x + e * rc * 0.45, y + rc + 0.005, z + 0.02, 0.035, 0.045, 0.035); // lugs
    SB.cyl(watch[1], x, y + rc + 0.04, z + 0.02, 0.014, 0.025);                      // crown
    SB.cylF(wkCase, x, y, z + 0.02, rc, 0.075, 0, Math.PI / 2);                      // case body
    SB.cylF(bz, x, y, z + 0.062, rc * 0.93, 0.022, 0, Math.PI / 2);                   // bezel ring
    SB.cylF(dial, x, y, z + 0.075, rc * 0.78, 0.014, 0, Math.PI / 2);                // dial face
    for (let k = 0; k < 12; k++) {                                                  // hour ticks
      const ta = k * Math.PI / 6;
      SB.box(hand, x + Math.sin(ta) * rc * 0.64, y + Math.cos(ta) * rc * 0.64, z + 0.085, k % 3 ? 0.008 : 0.013, k % 3 ? 0.018 : 0.032, 0.006, 0, 0, -ta);
    }
    SB.box(hand, x + Math.sin(ma) * rc * 0.3, y + Math.cos(ma) * rc * 0.3, z + 0.086, 0.014, rc * 0.62, 0.008, 0, 0, -ma);       // minute
    SB.box(hand, x + Math.sin(ha) * rc * 0.17, y + Math.cos(ha) * rc * 0.17, z + 0.086, 0.02, rc * 0.4, 0.008, 0, 0, -ha);        // hour
    SB.box(M.awnRed, x + Math.sin(sa) * rc * 0.28, y + Math.cos(sa) * rc * 0.28, z + 0.09, 0.005, rc * 0.55, 0.005, 0, 0, -sa);   // second
    SB.cylF(watch[1], x, y, z + 0.094, 0.014, 0.012, 0, Math.PI / 2);                // hub
  }
  // grandfather-clock silhouette at the right end and a small counter lamp at the left
  SB.box(darkWood, -1.36, 1.05, -0.31, 0.3, 1.5, 0.1); SB.box(darkWood, -1.36, 1.86, -0.3, 0.36, 0.18, 0.12);
  SB.cyl(dial, -1.36, 1.72, -0.24, 0.11, 0.02, 0, Math.PI / 2);
  SB.cyl(watch[1], -5.44, 0.9, -0.29, 0.018, 0.3); SB.cone(watch[1], -5.44, 1.1, -0.29, 0.11, 0.12);
  SB.sphere(winWarm, -5.44, 1.0, -0.29, 0.05);
  // Recessed door: dark leaf 0.05 behind the facade, lighter jambs/head framing it, small handle.
  SB.box(std('doorway', 0x1e1a16), 0, 1.55, 1.25, 1.9, 2.9, 0.1);
  const jamb = std('jamb', 0x6a563e, { roughness: 0.85 });
  SB.box(jamb, -1.0, 1.55, 1.32, 0.1, 3.1, 0.16); SB.box(jamb, 1.0, 1.55, 1.32, 0.1, 3.1, 0.16); SB.box(jamb, 0, 3.1, 1.32, 2.1, 0.1, 0.16);
  SB.sphere(std('handle', 0xb89858, { metalness: 0.8, roughness: 0.3 }), 0.72, 1.5, 1.34, 0.06);
  SB.box(darkWood, 0, 3.25, 0.35, 5, 0.12, 2.2);                                     // porch roof
  // Canopy structure: from the dolly's low angle only the FRONT of the porch roof is visible (the rolled shutter
  // hides the soffit), so a bare box reads as a lid. Painted fascia with a gold bead, rafter tails proud of it,
  // pale joists under the soffit for higher angles, corbels at the ends.
  for (let i = -2; i <= 2; i++) SB.box(jamb, i * 1.05, 3.16, 0.35, 0.065, 0.06, 2.1);
  SB.box(M.trim, 0, 3.18, 1.45, 5.0, 0.16, 0.1);                                     // fascia board
  SB.box(watch[1], 0, 3.09, 1.46, 5.0, 0.02, 0.102);                                 // gold bead along its bottom
  for (let i = -2; i <= 2; i++) SB.box(jamb, i * 0.98, 3.02, 1.56, 0.09, 0.14, 0.16); // rafter tails
  for (const e of [-1, 1]) SB.box(darkWood, e * 1.9, 3.05, 1.4, 0.07, 0.28, 0.07, 0, 0, e * 0.5); // corner corbels
  SB.cyl(darkWood, -1.4, 1.6, 1.28, 0.06, 3.2); SB.cyl(darkWood, 1.4, 1.6, 1.28, 0.06, 3.2);
  SB.box(std('shutter', 0x7d8a8c, { metalness: 0.65, roughness: 0.45 }), 0, 2.95, 1.32, 2.2, 0.36, 0.3); // rolled-up shutter, recessed under the canopy
  const clockMat = std('clockFace', 0xefe3c8, { emissive: 0xefe3c8, emissiveIntensity: 0.25 });
  const clockRim = std('clockRim', 0x8a6d2f, { metalness: 0.8, roughness: 0.35 });
  // porch clock used to be a bare white disc floating by the door: hang it from the porch eave on a rod and
  // give it a real face (ticks, hour + minute hands) so it reads as a clock at full res
  SB.box(darkWood, -1.9, 3.12, 1.42, 0.12, 0.1, 0.07);                               // mount block under the eave
  SB.cyl(clockRim, -1.9, 3.0, 1.44, 0.018, 0.18);                                    // hanger rod
  SB.cylF(clockRim, -1.9, 2.82, 1.45, 0.27, 0.08, 0, Math.PI / 2);                   // bezel
  SB.cylF(clockMat, -1.9, 2.82, 1.5, 0.22, 0.05, 0, Math.PI / 2);                    // face
  for (let k = 0; k < 12; k++) {
    const ta = k * Math.PI / 6;
    SB.box(hand, -1.9 + Math.sin(ta) * 0.17, 2.82 + Math.cos(ta) * 0.17, 1.53, 0.012, k % 3 ? 0.024 : 0.042, 0.008, 0, 0, -ta);
  }
  SB.box(hand, -1.9 + Math.sin(2.4) * 0.06, 2.82 + Math.cos(2.4) * 0.06, 1.535, 0.018, 0.13, 0.01, 0, 0, -2.4);   // hour
  SB.box(hand, -1.9 + Math.sin(4.4) * 0.1, 2.82 + Math.cos(4.4) * 0.1, 1.535, 0.011, 0.2, 0.01, 0, 0, -4.4);     // minute
  SB.cylF(clockRim, -1.9, 2.82, 1.545, 0.012, 0.01, 0, Math.PI / 2);                 // hub
  // Hanging blade signs over the pavement: the swinging panels are props (actors/props.js) hung at
  // x 12/16/20/24, z 52.7, y 2.8 from a bare rod. Give each a proper wall bracket (arm, rosette,
  // diagonal brace) and a street-facing printed plate at the arm end, so nothing hangs unsupported.
  // Real characters, not abstract stroke marks: three identical 王-shaped blobs next to the hero fascia read as
  // placeholder texture. Every glyph here is in the wk-sign subset; the words are the street's own trades.
  const hangPlate = (name, text, fg, bg, glow) => textMat(THREE, name, 192, 128, parseInt(bg.slice(1), 16), glow,
    signText(text, fg, bg));
  const hangMats = [
    hangPlate('wkHangTea', '涼茶', '#efe3c8', '#233026', false),
    hangPlate('wkHangWatch', '鐘錶', '#f2d492', '#7e1d18', true),
    hangPlate('wkHangShop', '錶行', '#efe3c8', '#233026', false),
    hangPlate('wkHangFix', '修理', '#f2d492', '#7e1d18', true),
  ];
  for (const [lx, mi] of [[-6.4, 0], [-2.4, 1], [1.6, 2], [5.6, 3]]) {
    SB.box(M.pole, lx, 3.2, 0.45, 0.05, 0.05, 1.7);                                   // arm out of the wall
    SB.box(watch[1], lx, 3.2, -0.32, 0.16, 0.16, 0.06);                               // wall rosette
    SB.box(M.pole, lx, 3.02, 0.1, 0.03, 0.03, 0.9, 0, -0.38);                         // diagonal brace
    for (const e of [-1, 1]) SB.cyl(watch[1], lx + e * 0.34, 3.17, 1.24, 0.012, 0.06); // hanger rods: arm to plate top
    SB.box(darkWood, lx, 2.82, 1.24, 1.04, 0.66, 0.05);                               // plate frame
    SB.box(hangMats[mi], lx, 2.82, 1.272, 0.96, 0.58, 0.012);                         // printed face, proud of the frame
  }
  // left neighbour green awning (德昌茶莊)
  SB.box(M.awnGreen, -11.5, 3.3, 0.6, 6.4, 0.1, 1.8, 0, 0.35);
  // standoffs behind the tea-shop fascia: it now hangs 0.24 m proud of the wall so no sill or string course
  // crosses its glyphs (the grey bar through 茶), and a board that far out needs something holding it up
  for (const sx of [-14.1, -11.5, -8.9]) SB.box(M.pole, sx, 4.1, 0.22, 0.09, 0.09, 0.36);
  SB.flush(shop, 'shop.wingkee');
  const signs = [
    ['wkSign', 2048, 400, 0x1e2b24, true, signText('永記鐘錶', '#d9b45c', '#1e2b24', false, 'WING KEE  WATCH CO.'), 11, 2.1, 0, 4.95, -0.25 + 0.13, 0],
    // x 7.4, not 6.1: a swinging prop sign on the pavement hid the middle characters from tram-tele
    ['wkVert', 160, 640, 0x7e1d18, true, signText('專修各國鐘錶', '#f2d492', '#7e1d18', true), 0.7, 3.4, 7.4, 3.4, 1.42, 0],
    ['wkHouse', 128, 96, 0x26302a, false, signText('63', '#e8dcc0', '#26302a'), 0.55, 0.42, 2.6, 2.9, -0.1, 0],
    ['dechang', 512, 160, 0x234534, false, signText('德昌茶莊', '#e8dcc0', '#234534'), 5.6, 1.1, -11.5, 4.1, 0.34, 0],
  ];
  // ---------- named signs elsewhere (legacy S5/S10 names; text only in browser) ----------
  const dayNames = ['永泰紙鋪', '南華茶莊', '永興綢緞莊', '廣生油行', '陳記染號', '蓮香餅家'];
  // hung on the day-row frontage (face z=80, panel 0.06 proud of it): flush, not floating
  dayNames.forEach((t, i) => signs.push([`day${i}`, 512, 140, 0x2c3a2e, false, signText(t, '#efe3c8', '#2c3a2e'), 4.6, 1.2, -36 + i * 19 - 18.4, 4.6, 79.94, Math.PI]));
  // z flush to each frontage wall (north row face z=22, south block face z=42): no floating gap from any angle
  [['萬興茶樓', 16, 22.07, 0, '#3dffb0', '#0c2418', 5.8, 4.0], ['新華理髮', 46, 22.07, 0, '#f0c95e', '#241a08', 9, 5.2], ['海景旅館', 50, 41.93, Math.PI, '#ff5a3c', '#2a0f0c', 9, 5.2],
    ['永安藥房', 62, 41.93, Math.PI, '#f2f4ee', '#1c2422', 9, 5.2], ['明興電器', -6, 41.93, Math.PI, '#f0c95e', '#241a08', 7.4, 4.4]].forEach(([t, x, z, ry, fg, bg, cy, sh], i) =>
    signs.push([`neon${i}`, 180, 760, parseInt(fg.slice(1), 16), true, signText(t, fg, bg, true), 1.1, sh, x - 18.4, cy, z - 52, ry]));
  const signGroup = new THREE.Group(); signGroup.name = 'district.signs'; signGroup.position.set(18.4, 0, 52); group.add(signGroup);
  for (const [name, w, h, color, emissive, draw, sx, sy, x, y, z, ry] of signs) {
    const faceMat = textMat(THREE, name, w, h, color, emissive, draw);
    const sideMat = std(`${name}.side`, 0x161a19, { roughness: 0.7 });
    // Put text only on front/back (+z/-z) so glyphs never wrap onto thin side edges.
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, 0.12), [sideMat, sideMat, sideMat, sideMat, faceMat, faceMat]);
    m.name = `sign.${name}`; m.position.set(x, y, z); m.rotation.y = ry;
    (name.startsWith('wk') || name === 'dechang' ? shop : signGroup).add(m);
  }
  collide(18.4, 2.7, 46.825, 7.5, 2.7, 4.825);                      // Wing Kee body
  collide(17.0, 1.6, 53.28, 0.08, 1.6, 0.08); collide(19.8, 1.6, 53.28, 0.08, 1.6, 0.08); // porch posts

  // Wing Kee's body was a bare tan box on its road (N) and plaza (E) faces; only the +z frontage was dressed.
  // Same vocabulary as the street rows: shop bays, awning, cornice with dentils, lit upper window row, a blade
  // sign. Everything is hashed (no rnd()), so the seeded layout of the rest of the district is unchanged.
  for (const [fx, fz, nx, nz, ry, len] of [[18.4, 41.97, 0, -1, Math.PI, 15], [25.93, 46.825, 1, 0, Math.PI / 2, 9.65]]) {
    shopfront(fx, fz, nx, nz, ry, len);
    const aw = awnings[hash(fx, fz) % 3];
    B.box(aw, fx + nx * 0.6, 3.25, fz + nz * 0.6, nz ? len - 1.2 : 1.2, 0.1, nz ? 1.2 : len - 1.2, 0, 0.25 * nz, -0.25 * nx);
    B.box(M.stone, fx + nx * 0.05, 3.62, fz + nz * 0.05, len - 0.3, 0.1, 0.08, ry);   // cornice
    for (let k = 0; k < Math.floor((len - 1) / 1.1); k++) {                           // dentils
      const u = -(len - 1) / 2 + 0.55 + k * 1.1;
      B.box(M.trim, fx + u * nz + nx * 0.04, 3.54, fz - u * nx + nz * 0.04, 0.16, 0.1, 0.05, ry);
    }
    const cols = Math.max(2, Math.floor((len - 2) / 2.2)), step = (len - 2) / cols;
    for (let i = 0; i < cols; i++) {                                                  // upper window row
      const u = -len / 2 + 1 + step * (i + 0.5), wx = fx + u * nz, wz = fz - u * nx, hv = hash(wx, wz) % 9;
      B.box(M.winFrame, wx + nx * 0.03, 4.45, wz + nz * 0.03, 1.0, 0.9, 0.07, ry);
      B.plane(hv < 3 ? M.winLit : hv < 5 ? M.winDim : M.winDark, wx + nx * 0.06, 4.45, wz + nz * 0.06, 0.85, 0.75, ry);
      B.box(M.winFrame, wx + nx * 0.08, 4.45, wz + nz * 0.08, 0.05, 0.75, 0.04, ry);
      B.box(M.sill, wx + nx * 0.1, 3.96, wz + nz * 0.1, 1.1, 0.07, 0.16, ry);
    }
    if (nz) { // vertical blade sign on the road face, above the awning, under the roofline
      const bx = fx - 4.6 * nz, ci = hash(bx, fz) % 3, ni = hash(fz, bx) % 3, by = 4.5, BH = 1.3;
      B.box(M.pole, bx, by + BH / 2 + 0.08, fz + nz * 0.25, 0.06, 0.06, 0.5);
      B.box(M.pole, bx, by - BH / 2 - 0.08, fz + nz * 0.25, 0.06, 0.06, 0.5);
      B.box(M.housing, bx, by, fz + nz * 0.5, 0.9, BH, 0.14);
      const bm = bladeMat(ci, ni);
      B.plane(bm, bx, by, fz + nz * 0.5 + 0.075, 0.9, BH, 0);
      B.plane(bm, bx, by, fz + nz * 0.5 - 0.075, 0.9, BH, Math.PI);
    }
  }

  // ---------- plaza tree, fruit stalls ----------
  const TRX = 42, TRZ = 44;
  B.box(M.kerb, TRX, 0.4, TRZ, 4, 0.5, 4); B.box(M.leaf, TRX, 0.63, TRZ, 3.6, 0.04, 3.6); // soil below the planter rim
  B.cyl(M.trunk, TRX, 3.35, TRZ, 0.45, 6.2); collide(TRX, 0.4, TRZ, 2, 0.4, 2); // base 0.25 below the planter top, so the trunk seats in it
  // Canopy of overlapping lobes in three close greens: one smooth ellipsoid read as a flat lollipop disc at night.
  // Every lobe stays inside x <= 43.9 (the block fronting the plaza starts at x = 44) and z 42.2..45.8, so none of
  // them slices through the building front. Material per lobe comes from hash(), not rnd(): the seeded stream (and
  // the rest of the district) stays unchanged.
  const leafDark = std('leafDark', 0x1e2e22, { roughness: 1.0, flatShading: true });
  const leafLight = std('leafLight', 0x446246, { roughness: 1.0, flatShading: true });
  const leafMats = [M.leaf, leafDark, leafLight];
  [[41.5, 6.8, 44.0, 1.9, 1.35, 1.8],    // core mass
    [40.9, 7.2, 43.6, 1.3, 0.75, 1.3],   // upper west
    [41.9, 7.45, 44.5, 1.05, 0.75, 1.05],// upper east
    [41.0, 6.1, 44.4, 1.25, 0.65, 1.2],  // lower west
    [42.0, 6.3, 43.3, 1.05, 0.65, 1.05], // lower east
    [41.2, 6.2, 44.85, 1.0, 0.6, 0.9],   // lower south
    [42.05, 7.05, 44.6, 0.85, 0.55, 0.85], // mid east
    [41.35, 7.6, 43.9, 0.75, 0.55, 0.75],  // top knob
    [40.6, 6.7, 44.05, 0.7, 0.5, 0.7]    // west clump
  ].forEach(([x, y, z, rx, ry, rz], i) => B.sphere(leafMats[hash(i, 5) % 3], x, y, z, rx, ry, rz));
  // short branch stubs from the trunk top into the crown, so the canopy reads as a tree and not a floating disc
  B.cyl(M.trunk, 41.6, 6.9, 44.0, 0.09, 1.4, 0.55, 0);
  B.cyl(M.trunk, 41.7, 6.8, 43.7, 0.08, 1.3, 0.45, -0.4);
  B.cyl(M.trunk, 41.7, 6.8, 44.35, 0.08, 1.3, 0.45, 0.4);
  group.add(buildChildMap(THREE)); collide(39, 0.65, 43.65, 0.6, 0.5, 0.5); // child, stool, lantern; 0.4 m west of the planter
  const stall = new THREE.Group(); stall.name = 'street.marketStall'; stall.position.set(18, 0, 77.5); group.add(stall);
  const FB = makeBatcher(THREE), crate = std('crate', 0x6e5638);
  [[10, 0.9, 'oranges', 0xe8862a, 26], [15.5, 0.9, 'apples', 0xa81e1e, 22], [21, 0.95, 'pomelos', 0xc8c25e, 20]].forEach(([x, ty, nm, col, n]) => {
    FB.box(M.stallWood, x - 18, ty, 0, 5.4, 0.12, 1.8); FB.box(M.stallWood, x - 18, ty - 0.4, -0.85, 5.4, 0.7, 0.1);
    const fm = std(nm, col, { roughness: 0.45 });
    for (let i = 0; i < n; i++) {
      const r2 = Math.floor(i / 7), c2 = (i % 7) - 3;
      FB.sphere(fm, x - 18 + c2 * 0.34 + (rnd() - 0.5) * 0.08, ty + 0.2 + r2 * 0.2, 0.3 - rnd() * 1.1, 0.16);
    }
    FB.box(crate, x - 18 - 1.8, ty + 0.3, 1.0, 1.2, 0.5, 0.9);
  });
  FB.box(M.canopy, 0, 3.1, 0.3, 20, 0.08, 3.4, 0, -0.12);
  FB.cyl(M.stallWood, -9.5, 1.55, -1.2, 0.05, 3.1); FB.cyl(M.stallWood, 9.5, 1.55, -1.2, 0.05, 3.1);
  for (let i = 0; i < 5; i++) { FB.cone(M.awnRed, -7 + i * 4.2, 2.75, -0.9, 0.34, 0.4, Math.PI); FB.sphere(M.lampHead, -7 + i * 4.2, 2.57, -0.9, 0.09); }
  FB.flush(stall, 'street.marketStall');
  collide(18, 0.8, 78, 10, 0.8, 1.5);

  // ---------- street lamps ----------
  for (const [z, armDz] of [[25.6, 1], [38.4, -1], [66.4, -1]]) for (let x = -34; x < 80; x += 20) {
    if ((x > 8 && x < 20) || (x > 32 && x < 44) || (z < 30 && x > 54 && x < 74)) continue;
    B.cyl(M.pole, x, 2.6, z, 0.08, 5.2); B.box(M.pole, x, 5.15, z + armDz * 0.6, 0.06, 0.06, 1.2); B.sphere(M.lampHead, x, 5.05, z + armDz * 1.2, 0.2);
    collide(x, 2.6, z, 0.12, 2.6, 0.12);
  }

  // ---------- signals (static poles + housings; lamp state is rendered by the signals view) ----------
  // All cycles are 30 s and start at t=0, so phases stay synced: main cars go 0-14, main peds walk 16-27,
  // side cars go 16-27, side peds walk 0-13, tram goes 0-16, tram crossing walks 17-28.
  const signals = [];
  function signal(id, kind, heads, cycle, lanes, stopLines) {
    for (const [x, y, z] of heads) {
      B.cyl(M.pole, x, 1.7, z, 0.07, 3.4); B.box(M.housing, x, y, z, 0.4, kind === 'car' ? 1.0 : 0.6, 0.3);
      if (!colliders.some(c => c.center[0] === x && c.center[2] === z)) collide(x, 1.7, z, 0.12, 1.7, 0.12);
    }
    signals.push({ id, kind, pos: heads[0], heads, cycle, ...(lanes ? { lanes, stopLines } : {}) });
  }
  // South-east cw.main poles shifted east of x=18 to clear the left shopfront window in m2_low_reverse.
  signal('sig.main.car', 'car', [[10, 3.2, 25.6], [21.5, 3.2, 38.4], [34, 3.2, 25.6], [42, 3.2, 38.4]],
    [{ state: 'carGo', dur: 14 }, { state: 'carStop', dur: 16 }], mainLanes,
    [{ laneId: 'main.eb.1', point: [10, 0, 27.5] }, { laneId: 'main.eb.2', point: [10, 0, 30.5] }, { laneId: 'main.eb.1', point: [34, 0, 27.5] }, { laneId: 'main.eb.2', point: [34, 0, 30.5] },
      { laneId: 'main.wb.2', point: [42, 0, 33.5] }, { laneId: 'main.wb.1', point: [42, 0, 36.5] }, { laneId: 'main.wb.2', point: [18, 0, 33.5] }, { laneId: 'main.wb.1', point: [18, 0, 36.5] }]);
  signal('sig.main.ped', 'ped', [[10.6, 2.6, 25.6], [20.8, 2.6, 38.4], [34.6, 2.6, 25.6], [41.4, 2.6, 38.4]],
    [{ state: 'dont', dur: 16 }, { state: 'walk', dur: 11 }, { state: 'dont', dur: 3 }]);
  signal('sig.side.car', 'car', [[70.4, 3.2, 15], [57.6, 3.2, 21]],
    [{ state: 'carStop', dur: 16 }, { state: 'carGo', dur: 11 }, { state: 'carStop', dur: 3 }], ['side.sb', 'main.eb.1'],
    [{ laneId: 'side.sb', point: [67, 0, 15] }, { laneId: 'main.eb.1', point: [61, 0, 21] }]);
  signal('sig.side.ped', 'ped', [[57.6, 2.6, 15.6], [70.4, 2.6, 20.4]], [{ state: 'walk', dur: 13 }, { state: 'dont', dur: 17 }]);
  signal('sig.tram.car', 'car', [[32.4, 3.2, 55.6]], [{ state: 'carGo', dur: 16 }, { state: 'carStop', dur: 14 }], ['tram'],
    [{ laneId: 'tram', point: [32, 0, TZ] }]);
  signal('sig.tram.ped', 'ped', [[32.4, 2.6, 66.4], [37.6, 2.6, 55.6]], [{ state: 'dont', dur: 17 }, { state: 'walk', dur: 11 }, { state: 'dont', dur: 2 }]);

  B.flush(group, 'district');

  // ---------- lanes (LHT: eastbound north half, westbound south half; side street sb east half) ----------
  // No two lanes share a stretch: the eastbound kerb lane turns left up the side street (x=61), and the
  // side street's southbound lane turns left into the freed kerb lane east of the junction.
  const lanes = [
    { id: 'main.eb.1', points: [[BX0, 0, 27.5], [56, 0, 27.5], [58.6, 0, 27.0], [60.4, 0, 25.6], [61, 0, 23.5], [61, 0, -20]], width: 3, speedLimit: 13.9, oneWay: true },
    { id: 'main.eb.2', points: [[BX0, 0, 30.5], [BX1, 0, 30.5]], width: 3, speedLimit: 13.9, oneWay: true },
    { id: 'main.wb.2', points: [[BX1, 0, 33.5], [BX0, 0, 33.5]], width: 3, speedLimit: 13.9, oneWay: true },
    { id: 'main.wb.1', points: [[BX1, 0, 36.5], [BX0, 0, 36.5]], width: 3, speedLimit: 13.9, oneWay: true },
    { id: 'side.sb', points: [[67, 0, -20], [67, 0, 23], [67.6, 0, 25.6], [69.4, 0, 27.0], [72, 0, 27.5], [BX1, 0, 27.5]], width: 3, speedLimit: 8.3, oneWay: true },
  ];

  // ---------- walkable mesh (2 tris per rect, CCW seen from +y) ----------
  const positions = new Float32Array(walkRects.length * 12), indices = new Uint32Array(walkRects.length * 6);
  walkRects.forEach(([x0, x1, z0, z1, y], i) => {
    positions.set([x0, y, z0, x0, y, z1, x1, y, z1, x1, y, z0], i * 12);
    const v = i * 4; indices.set([v, v + 1, v + 2, v, v + 2, v + 3], i * 6);
  });
  const rectPoly = ([x0, x1, z0, z1]) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];

  return {
    group,
    walkable: { positions, indices },
    lanes,
    tramTrack,
    crosswalks,
    signals,
    spawns: { pedestrians: walkRects.filter(r => r[4] === SW).map(rectPoly), vehicles: lanes.map(l => l.id) },
    colliders,
    anchors: {
      'crossing.zebra': [14, 0.02, 32], zebra: [14, 0.02, 32],
      'shop.wingkee': [18.4, 0, 52], wingkee: [18.4, 0, 52],
      'shop.wingkee.door': [18.4, 0, 53.4], shopDoor: [18.4, 0, 53.4], wingkeeDoor: [18.4, 0, 53.4],
      'street.tramTrack': [20, 0, TZ], tramTrack: [20, 0, TZ], tramStop: [18.4, 0, TZ], 'tram.stop': [18.4, 0, TZ],
      'tram.portal.west': [TX0, 0, TZ], 'tram.portal.east': [TX1, 0, TZ],
      dayrow: [14, 0, 80], alley: [38, 0, 32], alleyGap: [38, 0, 32],
      plaza: [34, SW, 47], plazaTree: [TRX, 0, TRZ], 'street.marketStall': [18, 0, 77.5],
    },
  };
}
