// The tram street's neon frontage as the film's tram passes it (neon-street.js has the one for walkers, with rooms behind it).
// Two old houses whose upper floors stand out over the pavement on brackets, with loggias, iron balconies, a fire stair, pipes
// and awnings; then a lower gap where the hazy light-wells of the block behind show, and the next house coming out again.
// Signs hang out over the street on brackets, each at its own depth, so they slide past the walls as the tram moves.
// x east, y up, front of the block at z = 52, the street towards +z. Everything that glows is emissive; there are no lights here.
import { textMat, CJK } from './crossing.js';
import { batchStatic } from './batch.js';
import { WALKING } from './walking.js';

const PX = 400; // canvas pixels per metre of sign
const LATIN = '"Liberation Sans Narrow","Arial Narrow","Liberation Sans",Arial,sans-serif';

// One line (or column) of lettering, each glyph fitted to its own cell, no frame. tube: only the outline, as bent neon tube.
function lettering(text, fg, bg, { vertical = false, tube = false, pad = 0.08, latin = false, tall = 0.56, shade = 0, rail = false, line = 7, thin = 0 } = {}) {
  return (c, w, h) => {
    c.fillStyle = bg; c.fillRect(0, 0, w, h);
    if (shade) { // a light box is brightest in front of its tubes and falls off to the edges
      const g = vertical ? c.createLinearGradient(0, 0, w, 0) : c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, `rgba(0,20,20,${shade})`); g.addColorStop(0.25, 'rgba(0,0,0,0)'); g.addColorStop(0.75, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,20,20,${shade})`);
      c.fillStyle = g; c.fillRect(0, 0, w, h);
    }
    if (rail) { c.fillStyle = fg; for (const x of [0.035, 0.945]) c.fillRect(w * x, 0, w * 0.02, h); }
    c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillStyle = c.strokeStyle = fg; c.lineJoin = 'round';
    const put = (s, x, y, cw, ch) => { // ink box stretched into the cell
      c.font = latin ? `700 200px ${LATIN}` : `${tube ? 700 : 500} 200px ${CJK}`;
      const m = c.measureText(s), iw = m.actualBoundingBoxLeft + m.actualBoundingBoxRight || 1, ih = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent || 1;
      c.save(); c.translate(x, y); c.scale(cw / iw, ch / ih); c.translate((m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2, (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
      if (tube) { c.globalAlpha = 0.25; c.fillText(s, 0, 0); c.globalAlpha = 1; c.lineWidth = line; c.strokeText(s, 0, 0); } else c.fillText(s, 0, 0);
      if (thin) { c.strokeStyle = bg; c.lineWidth = thin; c.strokeText(s, 0, 0); c.strokeStyle = fg; } // the light behind eats into painted strokes
      c.restore();
    };
    if (latin) { put(text, w / 2, h / 2, w * (1 - 2 * pad), h * tall); return; }
    const n = [...text].length, step = (vertical ? h : w) * (1 - (vertical ? 0.04 : 0.05)) / n, off = (vertical ? h : w) * (vertical ? 0.02 : 0.025), side = Math.min(step * 0.86, (vertical ? w : h) * (1 - 2 * pad));
    [...text].forEach((ch, i) => { const q = off + step * (i + 0.5); if (vertical) put(ch, w / 2, q, side, Math.min(step * 0.86, side * 1.12)); else put(ch, q, h / 2, Math.min(step * 0.86, side * 1.1), side); });
  };
}

// What a window at night shows from the street: a room whose lamp hangs high, so the light falls off downwards and to one side, curtains
// drawn part of the way, and the dark of furniture along the sill. One picture for all the panes of a window.
function room(hex, { curtain = 0.5, lamp = 0.35, low = 0.3, door = 0, shelf = 0, shade = 0 } = {}) {
  return (c, w, h) => {
    c.fillStyle = hex; c.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x++) { // folds
      const u = x / w, on = u < curtain * 0.55 || u > 1 - curtain * 0.45;
      c.fillStyle = `rgba(0,6,8,${on ? 0.24 + 0.2 * Math.sin(u * 61 + 2 * Math.sin(u * 17)) : 0.04})`; c.fillRect(x, 0, 1, h);
    }
    const g = c.createRadialGradient(w * lamp, h * 0.22, 0, w * lamp, h * 0.22, h * 1.05);
    g.addColorStop(0, 'rgba(0,4,6,0)'); g.addColorStop(0.35, 'rgba(0,4,6,0.22)'); g.addColorStop(1, 'rgba(0,4,6,0.78)'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(0,4,6,0.55)'; c.fillRect(w * 0.08, h * (1 - low), w * 0.34, h * low); c.fillRect(w * 0.6, h * (1 - low * 0.6), w * 0.4, h * low * 0.6); c.fillRect(w * 0.46, h * (1 - low * 1.25), w * 0.09, h);
    if (door) { c.fillStyle = 'rgba(30,8,0,0.5)'; c.fillRect(w * door, h * 0.3, w * 0.2, h * 0.7); c.fillStyle = 'rgba(255,214,150,0.28)'; c.fillRect(w * (door + 0.035), h * 0.34, w * 0.13, h * 0.2); } // a door to the next room, its fanlight lit
    if (shelf) { c.fillStyle = 'rgba(24,10,4,0.6)'; for (const y of [0.34, 0.52]) { c.fillRect(w * shelf, h * y, w * 0.28, h * 0.025); for (let i = 0; i < 5; i++) c.fillRect(w * (shelf + 0.015 + i * 0.052), h * (y - 0.05 - 0.028 * ((i * 7 + y * 50) % 3)), w * 0.034, h * (0.05 + 0.028 * ((i * 7 + y * 50) % 3))); } }
    if (shade) { // a lamp hung low enough to be seen: its shade dark against its own light
      const q = c.createRadialGradient(w * shade, h * 0.2, 0, w * shade, h * 0.2, h * 0.34); q.addColorStop(0, 'rgba(255,240,200,0.85)'); q.addColorStop(1, 'rgba(255,220,160,0)'); c.fillStyle = q; c.fillRect(0, 0, w, h);
      c.fillStyle = 'rgba(36,14,4,0.8)'; c.fillRect(w * shade - 1, 0, 2, h * 0.13); c.fillRect(w * (shade - 0.07), h * 0.13, w * 0.14, h * 0.05);
    }
  };
}

// Frosted panes with the light of a room behind: brightest off centre, dim toward the frame, and the soft shapes of what stands
// against the glass. A dark window gives back a little of the sky, more at the top.
function frost(hex, { at = [0.45, 0.45], things = [[0.24, 0.8, 0.3], [0.62, 0.72, 0.12], [0.86, 0.3, 0.24]] } = {}) {
  return (c, w, h) => {
    c.fillStyle = hex; c.fillRect(0, 0, w, h);
    let g = c.createRadialGradient(w * at[0], h * at[1], 0, w * at[0], h * at[1], w * 0.7);
    g.addColorStop(0, 'rgba(190,255,245,0.3)'); g.addColorStop(0.45, 'rgba(0,30,30,0)'); g.addColorStop(1, 'rgba(0,14,18,0.62)'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    for (const [x, y, r] of things) { g = c.createRadialGradient(w * x, h * y, 0, w * x, h * y, w * r); g.addColorStop(0, 'rgba(0,22,24,0.45)'); g.addColorStop(0.6, 'rgba(0,22,24,0.22)'); g.addColorStop(1, 'rgba(0,22,24,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(0,22,24,0.12)'; c.fillRect(w * (x - r * 0.4), h * y, w * r * 0.8, h * (1 - y)); }
  };
}
function sky(hex) {
  return (c, w, h) => {
    c.fillStyle = '#05090b'; c.fillRect(0, 0, w, h);
    const g = c.createLinearGradient(0, 0, w * 0.35, h); g.addColorStop(0, hex); g.addColorStop(0.55, '#0a1216'); g.addColorStop(1, '#05090b'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(150,190,200,0.07)'; c.fillRect(w * 0.56, 0, w * 0.09, h); c.fillRect(w * 0.7, 0, w * 0.03, h); c.fillStyle = 'rgba(0,2,3,0.5)'; c.fillRect(w * 0.1, h * 0.08, w * 0.3, h * 0.92); // a streak of glint, a curtain half drawn
  };
}

export function buildFront(THREE, { group, halo, rnd }) {
  const std = (color, o) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0.02, ...o });
  const glow = (color, k, base = 0x050505) => std(base, { emissive: color, emissiveIntensity: k });
  const parts = new THREE.Group(); parts.name = 'neonStreet.front'; group.add(parts);
  const unit = new THREE.BoxGeometry(1, 1, 1);
  // box between two corners
  const slab = (mat, x0, x1, y0, y1, z0, z1) => { const m = new THREE.Mesh(unit, mat); m.scale.set(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0)); m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); parts.add(m); return m; };
  const rod = (mat, a, b, r = 0.012) => { // a straight bar
    const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), m = new THREE.Mesh(unit, mat), l = d.length();
    m.scale.set(r * 2, l, r * 2); m.position.copy(A).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.divideScalar(l)); parts.add(m); return m;
  };
  const pipe = (mat, x, y0, y1, z, r) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, y1 - y0, 10), mat); m.position.set(x, (y0 + y1) / 2, z); parts.add(m); };

  const wallA = std(0x141d20, { emissive: 0x03080b, emissiveIntensity: 1 }), wallB = std(0x10181b, { emissive: 0x03070a, emissiveIntensity: 1 }), trim = std(0x192327), soot = std(0x080d10), iron = std(0x0b1012, { roughness: 0.55, metalness: 0.3 }), rust = std(0x2e1d14, { roughness: 0.7 }), cloths = [0x46555a, 0x5a3b30, 0x33454e, 0x5d5a50].map((c) => std(c));
  const lived = (name, hex, k, how, paint = room) => { const m = textMat(THREE, `neonStreet.room.${name}`, 128, 128, parseInt(hex.slice(1), 16), true, paint(hex, how ?? undefined)); m.color.setHex(0x0a0a0a); m.emissiveIntensity = k; m.userData.room = true; return m; };
  const teal = glow(0x4a8f8a, 0.42), tealShade = glow(0x376f70, 0.4), tealDim = glow(0x2a6462, 0.36), orange = lived('orange', '#d8702a', 1.6, { curtain: 0.3, lamp: 0.6 }), amber = lived('amber', '#e47c2e', 0.8, { curtain: 0.4, lamp: 0.55, low: 0.2, door: 0.14, shelf: 0.56, shade: 0.46 }), pale = lived('pale', '#bccac0', 1.35, { curtain: 0.35, shelf: 0.14, door: 0.6 }), dark = lived('night', '#1d3038', 0.55, null, sky);
  const frosted = lived('frost', '#4fa09a', 0.82, null, frost), kitchen = lived('kitchen', '#c9b27a', 0.9, { curtain: 0.2, lamp: 0.7, shelf: 0.1, shade: 0.72, low: 0.4 });
  const haze = glow(0x566c80, 0.62), hazeHi = glow(0x8a9fb2, 0.85), hazeLo = glow(0x34485a, 0.5), tubes = glow(0xffa040, 2.2), bulb = glow(0xffb050, 3);
  const F = 52.9, B = 52.12; // face of the upper floors over the pavement, and of the wall behind

  // ---------- walls ----------
  slab(wallA, -27, -20.06, 2.92, 11, B - 0.3, F); slab(wallB, -20.06, -18.62, 2.92, 11, B - 0.3, F); slab(soot, -18.62, -15.3, 2.92, 11, B - 0.3, B);
  slab(wallB, -16.2, -15.3, 2.92, 4.2, B, F); slab(soot, -27, -8.6, 0, 2.92, B - 0.3, B + 0.02);
  slab(hazeLo, -15.3, -11.72, 2.92, 11, B - 0.3, B); // the gap: light of the yards behind, hanging in the wet air
  slab(wallB, -11.72, -8.6, 2.92, 11, B - 0.3, F - 0.1);
  for (const x of [-26.9, -20.06, -18.62]) slab(trim, x - 0.07, x + 0.07, 2.92, 11, F, F + 0.09);
  for (const [x0, x1] of [[-27, -20.1], [-20, -18.6]]) for (const y of [2.95, 4.42, 6.25, 7.8]) slab(trim, x0, x1, y - 0.045, y + 0.045, F, F + 0.13);
  for (let x = -26.4; x < -15.4; x += 1.32) rod(trim, [x, 2.55, B], [x, 2.92, F - 0.05], 0.03); // brackets under the overhang
  // stains and patches in the plaster, conduits, gas pipes and drains
  for (const [x, y0, y1, r] of [[-20.2, 2.9, 11, 0.045], [-19.12, 4.45, 11, 0.03], [-22.3, 2.9, 11, 0.04], [-24.4, 2.9, 11, 0.045], [-18.5, 2.9, 11, 0.03]]) {
    pipe(rust, x, y0, y1, F + 0.08, r); for (let y = y0 + 0.4; y < y1; y += 1.1) slab(iron, x - r - 0.02, x + r + 0.02, y, y + 0.04, F, F + 0.13);
  }
  slab(std(0x2a0e0a, { emissive: 0x6a2014, emissiveIntensity: 0.7 }), -20.185, -20.16, 3.12, 4.18, F + 0.12, F + 0.13); // the pipe beside the lit door catches it red, as in the film
  rod(rust, [-22.3, 4.62, F + 0.07], [-20.2, 4.55, F + 0.07], 0.018); rod(iron, [-24.4, 6.4, F + 0.05], [-18.6, 6.32, F + 0.05], 0.01); rod(iron, [-22.3, 3.3, F + 0.05], [-18.6, 3.22, F + 0.05], 0.012);

  // ---------- windows: steel casements with uneven panes, some with blinds or a curtain ----------
  const wetEdge = std(0x6d8a8c, { emissive: 0x2a4246, emissiveIntensity: 1 }); // wet paint on the side of a frame that faces the signs
  const win = (x0, x1, y0, y1, mat, { cols = 3, rows = [0.36], z = F, blind = 0, open = -1, sill = true } = {}) => {
    slab(iron, x0 - 0.05, x1 + 0.05, y0 - 0.05, y1 + 0.05, z - 0.02, z + 0.02);
    slab(wetEdge, x1 + 0.05, x1 + 0.072, y0 - 0.05, y1 + 0.072, z - 0.02, z + 0.045); slab(wetEdge, x0 - 0.05, x1 + 0.072, y1 + 0.05, y1 + 0.072, z - 0.02, z + 0.045);
    const w = (x1 - x0) / cols;
    if (mat.userData.room) slab(mat, x0, x1, y0, y1, z + 0.005, z + 0.03);
    for (let i = 0; i < cols; i++) { if (!mat.userData.room || i === open) for (let j = 0; j <= rows.length; j++) slab(i === open ? dark : mat === teal && (i * 2 + j) % 3 === 1 ? tealShade : mat, x0 + w * i, x0 + w * (i + 1), y1 - (y1 - y0) * (rows[j] ?? 1), y1 - (y1 - y0) * (j ? rows[j - 1] : 0), z + 0.005, z + (i === open ? 0.034 : 0.03)); if (i) slab(iron, x0 + w * i - 0.016, x0 + w * i + 0.016, y0, y1, z + 0.02, z + 0.06); }
    for (const q of rows) slab(iron, x0, x1, y1 - (y1 - y0) * q - 0.014, y1 - (y1 - y0) * q + 0.014, z + 0.02, z + 0.055);
    if (blind) for (let y = y1; y > y1 - (y1 - y0) * blind; y -= 0.045) slab(iron, x0, x1, y - 0.007, y + 0.007, z + 0.03, z + 0.045);
    if (sill) { slab(trim, x0 - 0.1, x1 + 0.1, y0 - 0.1, y0 - 0.05, z, z + 0.12); slab(wetEdge, x0 - 0.1, x1 + 0.1, y0 - 0.064, y0 - 0.05, z + 0.12, z + 0.132); }
  };
  const cooler = (x, y, z = F) => { slab(cloths[2], x - 0.21, x + 0.21, y - 0.13, y + 0.13, z, z + 0.27); for (let i = 0; i < 5; i++) slab(iron, x - 0.18, x + 0.18, y - 0.1 + i * 0.045, y - 0.085 + i * 0.045, z + 0.27, z + 0.28); rod(iron, [x - 0.17, y - 0.13, z + 0.22], [x - 0.17, y - 0.34, z], 0.01); rod(iron, [x + 0.17, y - 0.13, z + 0.22], [x + 0.17, y - 0.34, z], 0.01); };
  win(-21.62, -20.36, 4.98, 5.98, frosted, { cols: 4, rows: [0.24] }); for (const [i, q] of [[0, 0.66], [2, 0.71], [3, 0.64]]) slab(iron, -21.62 + i * 0.315, -21.305 + i * 0.315, 5.98 - q - 0.012, 5.98 - q + 0.012, F + 0.02, F + 0.055); slab(soot, -21.75, -20.23, 6.06, 6.14, F, F + 0.2); slab(trim, -21.75, -20.23, 6.135, 6.155, F, F + 0.205); win(-23.75, -22.85, 5.2, 6.05, pale, { cols: 3, rows: [], blind: 0.8 });
  win(-23.7, -22.75, 3.35, 4.1, orange, { cols: 3, rows: [0.5], blind: 1 }); win(-21.75, -20.6, 3.3, 4.08, dark, { cols: 3, rows: [0.3] }); win(-25.9, -24.8, 5.0, 6.0, tealDim, { cols: 3 });
  win(-21.9, -20.5, 6.7, 7.5, dark, { cols: 4 }); win(-24, -22.8, 6.8, 7.5, tealDim, { cols: 3 });
  win(-19.95, -19.3, 3.1, 4.14, orange, { cols: 3, rows: [0.72], blind: 0.45 }); win(-19.8, -19.0, 5.0, 5.95, dark, { cols: 3 }); win(-18.98, -18.7, 3.1, 4.07, tealDim, { cols: 1, rows: [0.3, 0.7] });
  // behind the rider's head as the shot opens, as the film has them: a pale slatted blind by the big window, and under it an orange shutter
  win(-22.36, -21.76, 5.3, 6.32, glow(0xc4ceb2, 0.62), { cols: 3, rows: [], blind: 1, sill: false }); slab(iron, -22.17, -22.13, 5.3, 6.32, F + 0.03, F + 0.06);
  win(-22.17, -21.84, 3.45, 4.45, orange, { cols: 2, rows: [0.3], blind: 1, sill: false });
  cooler(-22.05, 3.05); cooler(-21.36, 3.13); cooler(-20.35, 4.72); cooler(-19.4, 4.7); cooler(-24.1, 4.75);

  // ---------- what people keep outside: a ledge under the big window with its pots, washing on the pipe ----------
  const leaf = std(0x1d3a24, { emissive: 0x081408, emissiveIntensity: 1 }), clay = std(0x6a3420, { emissive: 0x1a0c06, emissiveIntensity: 1 }), ledge = std(0x34474a, { emissive: 0x182629, emissiveIntensity: 1 });
  const linen = (WALKING ? [0x56605e, 0x4e342a, 0x33464e, 0x5c5644] : [0x2c3230, 0x2a1d17, 0x1b252a, 0x302d23]).map((c) => std(c, { emissive: c, emissiveIntensity: 0.05 })); // in shadow: the film has nothing bright on this wall
  const ball = new THREE.SphereGeometry(1, 7, 5), pot = (x, y, z, q) => { slab(clay, x - 0.06 * q, x + 0.06 * q, y, y + 0.11 * q, z - 0.06, z + 0.06); for (const [dx, dy, r] of [[-0.05, 0.17, 0.07], [0.04, 0.2, 0.08], [0.01, 0.13, 0.06]]) { const m = new THREE.Mesh(ball, leaf); m.position.set(x + dx * q, y + dy * q, z); m.scale.set(r * q, r * q * 0.85, r * q); parts.add(m); } };
  slab(wallA, -21.8, -20.12, 4.56, 4.7, F, F + 0.17); slab(ledge, -21.8, -20.12, 4.68, 4.7, F + 0.17, F + 0.185);
  for (const [x, q] of [[-21.68, 1.1], [-21.47, 0.8], [-20.4, 1.25]]) pot(x, 4.7, F + 0.11, q);
  // shirts by the shoulders with their sleeves hanging, trousers over the line by the waist, a towel doubled over it: cloth
  // has a shape, a flat square of colour reads as a sticker
  const hang = (kind, x, y, w, h, z, mat) => {
    const c = x + w / 2, part = (x0, x1, y0, y1) => slab(mat, x0, x1, y0, y1, z, z + 0.01);
    if (kind === 'shirt') {
      part(c - w * 0.29, c + w * 0.29, y - h, y - h * 0.12); part(c - w * 0.29, c - w * 0.09, y - h * 0.12, y); part(c + w * 0.09, c + w * 0.29, y - h * 0.12, y);
      for (const s of [-1, 1]) rod(mat, [c + s * w * 0.28, y - h * 0.1, z + 0.005], [c + s * w * 0.46, y - h * 0.68, z + 0.005], w * 0.085);
    } else if (kind === 'trousers') {
      part(x + w * 0.14, x + w * 0.86, y - h * 0.3, y); for (const s of [-1, 1]) rod(mat, [c + s * w * 0.18, y - h * 0.28, z + 0.005], [c + s * w * 0.25, y - h, z + 0.005], w * 0.13);
    } else { part(x, x + w, y - h, y); slab(mat, x + 0.01, x + w - 0.01, y - h * 0.62, y, z + 0.01, z + 0.025); }
  };
  for (const [kind, x, w, drop, m] of [['shirt', -21.28, 0.32, 0.4, 3], ['towel', -20.93, 0.13, 0.27, 0], ['trousers', -20.76, 0.24, 0.46, 2], ['towel', -20.47, 0.12, 0.2, 1]]) hang(kind, x, 4.5, w, drop, F + 0.19, linen[m]);
  rod(iron, [-21.35, 4.51, F + 0.2], [-20.28, 4.49, F + 0.2], 0.009);

  // ---------- loggias: rooms set back behind iron balconies, one over the other ----------
  const black = std(0x05080a, { roughness: 0.7 }); // railings against lit rooms
  const rail = (x0, x1, y, z, h = 0.56, step = 0.095, bar = 0.008) => {
    slab(black, x0, x1, y + h - 0.02, y + h + 0.02, z - 0.02, z + 0.02); slab(black, x0, x1, y + 0.06, y + 0.085, z - 0.01, z + 0.01); slab(black, x0, x1, y + h * 0.78, y + h * 0.78 + 0.018, z - 0.01, z + 0.01);
    for (let x = x0; x <= x1 + 1e-6; x += step) slab(black, x - bar, x + bar, y, y + h, z - 0.008, z + 0.008);
  };
  const edge = std(0x0e1315), arris = std(0x5a7276, { emissive: 0x2c4248, emissiveIntensity: 1 }); // the floor's concrete edge, in its own shadow; only its upper corner catches the signs
  const deck = (x0, x1, y, z = 53.5, h = 0.48, thick = 0.27) => {
    slab(soot, x0, x1, y - thick, y, B, z); slab(edge, x0 - 0.02, x1 + 0.02, y - thick + 0.05, y, z, z + 0.05); slab(arris, x0 - 0.02, x1 + 0.02, y - 0.032, y, z, z + 0.055); rail(x0, x1, y, z, h, 0.1, 0.013);
    for (const x of [x0, x1]) { slab(iron, x - 0.015, x + 0.015, y + h - 0.02, y + h + 0.02, F, z); for (let q = F; q < z; q += 0.1) slab(iron, x - 0.008, x + 0.008, y, y + h, q - 0.008, q + 0.008); }
  };
  deck(-18.55, -16.0, 3.0, 53.5, 0.48, 0.1); for (const y of [4.4, 5.8, 7.2]) deck(-18.55, -16.0, y);
  for (const x of [-18.62, -17.31, -16.0]) { slab(soot, x - 0.09, x + 0.09, 2.92, 9, 53.36, 53.47); slab(arris, x + 0.07, x + 0.09, 2.92, 9, 53.47, 53.48); } // piers from floor to floor, lit down one edge
  const back = 52.55; slab(soot, -18.6, -15.95, 2.92, 11, B, back);
  // the lit flat: a wide amber room with sliding doors, its pale kitchen and stair landing beside it, lamplight in the chinks of a screen
  win(-18.02, -17.34, 4.42, 5.48, amber, { cols: 2, rows: [0.3], z: back, sill: false }); win(-17.24, -16.83, 4.42, 5.48, lived('paleDoor', '#aebcb4', 0.9, { curtain: 0.35, shelf: 0.14, door: 0.6 }), { cols: 2, rows: [0.34, 0.66], z: back, sill: false }); win(-16.57, -16.03, 4.42, 5.4, kitchen, { cols: 2, rows: [0.4], z: back, sill: false });
  slab(iron, -17.058, -17.012, 4.42, 5.48, back + 0.03, back + 0.07); slab(iron, -17.24, -16.83, 5.11, 5.15, back + 0.03, back + 0.07); // the pale window's heavier frame
  slab(amber, -18.49, -18.42, 4.45, 4.98, back, back + 0.02); slab(amber, -18.17, -18.1, 4.45, 4.95, back, back + 0.02);
  pot(-18.2, 5.8, 53.52, 1); pot(-18.0, 5.8, 53.52, 0.75); pot(-16.3, 4.4, 53.52, 0.9);
  const flag = glow(0x8a1a12, 0.5, 0x200604); // a string of little red pennants at the right
  rod(iron, [-16.3, 3.95, 53.42], [-15.6, 3.7, 53.42], 0.006); for (let i = 0; i < 6; i++) { const x = -16.24 + i * 0.11, y = 3.93 - i * 0.039; slab(flag, x - 0.022, x + 0.022, y - 0.09, y, 53.415, 53.425); }
  // over the lit flat, as the film has it: a shallow concrete hood whose underside catches the signs, a cooler under its left
  // end, and cables sagging from post to post
  const hood = std(0x3a4a46, { emissive: 0x2a3a35, emissiveIntensity: 1 });
  slab(hood, -18.55, -16.0, 5.36, 5.54, back, 52.96); slab(arris, -18.55, -16.0, 5.36, 5.382, 52.96, 52.975);
  cooler(-18.33, 5.44, 52.96);
  const cable = (a, b, sag, r = 0.009) => { // a hanging line in six straight lengths
    const at = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t];
    for (let i = 0; i < 6; i++) rod(black, at(i / 6), at((i + 1) / 6), r);
  };
  cable([-18.6, 5.5, 53.57], [-17.31, 5.42, 53.57], 0.2); cable([-17.31, 5.42, 53.57], [-16.0, 5.56, 53.57], 0.16); cable([-18.6, 5.3, 53.58], [-16.0, 5.14, 53.58], 0.12, 0.006);
  cable([-18.6, 6.1, 53.59], [-16.0, 4.7, 53.59], 0.22, 0.007); cable([-18.6, 4.12, 53.6], [-16.0, 4.2, 53.6], 0.2);
  // what the film's tenants have put out on the lit balcony: a cooler over the amber door, things drying and stacked on the
  // right-hand rail, a lamp, a pipe down the middle and more wire than anyone planned
  slab(black, -18.3, -17.9, 5.26, 5.6, 52.97, 53.2); slab(wetEdge, -18.3, -17.9, 5.585, 5.6, 53.2, 53.205); for (let i = 0; i < 4; i++) slab(arris, -18.27, -17.93, 5.31 + i * 0.066, 5.325 + i * 0.066, 53.2, 53.205); rod(black, [-18.02, 5.28, 53.1], [-17.95, 4.98, 53.5], 0.008);
  const enamel = [glow(0xaebcb4, 0.75), glow(0xc8a878, 0.55), glow(0x8a5a40, 0.5)]; // pale enamel and paper, which the room behind and the signs pick out
  for (const [x0, x1, y0, y1, c] of [[-17.2, -17.02, 4.93, 5.07, 0], [-16.99, -16.9, 4.93, 5.17, 1], [-16.86, -16.62, 4.93, 5.02, 2], [-16.82, -16.74, 5.02, 5.09, 0]]) slab(enamel[c], x0, x1, y0, y1, 53.54, 53.57);
  for (const [x0, x1, k] of [[-18.3, -17.95, 0.3], [-17.95, -17.55, 0.22], [-17.55, -17.2, 0.12]]) slab(glow(0x9a5220, k), x0, x1, 5.385, 5.53, 52.961, 52.968); // the amber room lights the underside of the hood over its own door
  rod(iron, [-17.28, 4.95, 53.54], [-16.62, 4.99, 53.54], 0.008);
  slab(glow(0xff3020, 1.6), -16.13, -16.09, 3.83, 3.87, 53.4, 53.42);
  rod(black, [-18.55, 5.42, 53.55], [-17.27, 5.33, 53.56], 0.011); rod(black, [-17.27, 5.33, 53.56], [-16.02, 5.02, 53.56], 0.007); rod(rust, [-16.12, 2.95, 53.5], [-16.12, 7.2, 53.5], 0.022); rod(black, [-17.55, 5.36, 53.0], [-17.5, 4.5, 52.6], 0.007);

  // the flat below: dark but for a green lamp behind the let-down blind
  slab(teal, -18.51, -18.4, 3.0, 4.08, back, back + 0.02); win(-17.76, -17.3, 3.02, 3.72, frosted, { cols: 2, rows: [0.3], z: back, sill: false }); win(-17.1, -16.5, 3.12, 3.9, dark, { cols: 2, z: back, sill: false }); win(-18.3, -17.55, 5.82, 6.8, pale, { cols: 3, z: back, sill: false }); win(-17.3, -16.5, 5.82, 6.8, dark, { cols: 3, z: back, sill: false });
  const cloth = std(0x6a3e30, { emissive: 0x3a1a10, emissiveIntensity: 0.9 }); slab(cloth, -18.52, -17.78, 3.68, 3.99, 53.58, 53.6); slab(cloth, -18.52, -17.78, 3.97, 4.0, 53.45, 53.6); for (let x = -18.5; x < -17.8; x += 0.09) slab(cloth, x, x + 0.045, 3.66, 3.98, 53.6, 53.612); // a canvas blind let down over the railing
  rail(-20.0, -19.25, 3.06, 53.2, 0.45, 0.1, 0.013); slab(soot, -20.0, -19.25, 2.98, 3.06, F, 53.24); // window box of iron at the next house
  for (const [y, xs] of [[5.62, [-18.3, -18.12, -17.9, -16.7, -16.5]], [7.1, [-18, -17.6, -17.4]]]) { slab(iron, -18.5, -16.2, y - 0.006, y + 0.006, 53.3, 53.31); xs.forEach((x, i) => hang(['shirt', 'towel', 'trousers'][(i + Math.round(y)) % 3], x - 0.02, y, 0.17, 0.27 + 0.05 * (i % 2), 53.3, cloths[(i * 3 + Math.round(y)) % 4])); } // washing
  for (const [x, y] of [[-18.2, 5.74], [-17.8, 5.74], [-16.4, 4.4], [-17.0, 3.0]]) { slab(rust, x, x + 0.14, y, y + 0.12, 53.3, 53.42); for (let i = 0; i < 9; i++) rod(cloths[0], [x + 0.07, y + 0.1, 53.36], [x + 0.07 + (rnd() - 0.5) * 0.3, y + 0.2 + rnd() * 0.25, 53.36 + (rnd() - 0.5) * 0.2], 0.012); } // potted plants

  // ---------- fire stair in front of the gap, landings joined by steep flights ----------
  const stair = (x0, x1, ys, z0, z1) => {
    for (const x of [x0, x1]) for (const z of [z0, z1]) slab(iron, x - 0.025, x + 0.025, 2.9, 10, z - 0.025, z + 0.025);
    ys.forEach((y, i) => {
      slab(iron, x0, x1, y - 0.03, y, z0, z1); rail(x0, x1, y, z1, 0.5, 0.11);
      const y1 = ys[i + 1]; if (y1 === undefined) return;
      const a = i % 2 ? x1 - 0.1 : x0 + 0.1, b = i % 2 ? x0 + 0.1 : x1 - 0.1;
      rod(iron, [a, y, z1 - 0.2], [b, y1, z1 - 0.2], 0.03);
    });
  };
  stair(-15.95, -15.0, [2.98, 4.25, 5.5, 6.75, 8], 52.75, 53.4);
  slab(black, -15.98, -14.2, 5.26, 5.54, 52.6, 53.42); for (let i = 0; i < 6; i++) rod(black, [-16.0, 4.86 + i * 0.045, 53.42], [-14.3, 4.8 + i * 0.055, 53.3], 0.008); // a landing's floor beam and a bundle of cables
  // the gap: big old panes full of grey light, their bars, decks and a warm room low down
  for (const [x0, x1, y0, y1, m, c, q] of [[-14.95, -13.55, 5.15, 6.35, hazeHi, 3, [0.33, 0.7]], [-14.95, -13.55, 6.6, 7.9, hazeHi, 3, [0.4]], [-14.95, -14.35, 4.15, 4.95, haze, 2, [0.5]], [-14.25, -13.6, 4.15, 4.95, hazeHi, 2, [0.35]], [-13.3, -12.0, 5.25, 6.4, haze, 3, [0.3, 0.7]], [-13.3, -12.0, 6.65, 8, hazeHi, 3, [0.5]], [-13.3, -12.1, 4.1, 5.0, haze, 3, [0.4]]]) win(x0, x1, y0, y1, m, { cols: c, rows: q, z: B, sill: false });
  win(-14.7, -14.02, 3.2, 3.92, orange, { cols: 4, rows: [0.5], z: B, sill: false }); cooler(-16.02, 3.24); win(-13.2, -12.75, 3.2, 3.8, pale, { cols: 2, rows: [0.4], z: B, sill: false });
  for (const [x0, x1, y] of [[-14.98, -13.4, 5.02], [-13.35, -11.9, 4.02], [-14.98, -13.4, 6.47], [-13.35, -11.9, 5.16]]) { slab(soot, x0, x1, y - 0.07, y, B, 52.55); rail(x0, x1, y, 52.55, 0.4, 0.11); }
  cooler(-14.0, 3.4, B);
  // the next house: its pale side and front catch the same light
  slab(haze, -11.76, -11.72, 2.92, 11, B, F - 0.1);
  const misted = lived('misted', '#66809a', 0.82, { at: [0.6, 0.35], things: [[0.2, 0.75, 0.34], [0.8, 0.6, 0.16]] }, frost);
  win(-11.5, -10.55, 4.25, 5.15, misted, { cols: 3, rows: [0.35], z: F - 0.1 }); win(-11.5, -10.55, 5.75, 6.7, misted, { cols: 3, z: F - 0.1 });
  cooler(-11.25, 4.0, F - 0.1); rod(iron, [-11.86, 4.14, 53.39], [-11.15, 5.06, 53.39], 0.022); // a stair's brace up the corner balcony
  for (const [a, b] of [[[-14.0, 5.62, 53.45], [-10.4, 5.3, 53.45]], [[-14.0, 4.42, 53.46], [-10.4, 4.95, 53.46]]]) { const m = a.map((v, i) => (v + b[i]) / 2); m[1] -= 0.16; rod(black, a, m, 0.01); rod(black, m, b, 0.01); } win(-10.2, -9.2, 4.25, 5.15, haze, { cols: 3, z: F - 0.1 }); win(-10.2, -9.2, 5.75, 6.7, hazeHi, { cols: 3, z: F - 0.1 }); win(-11.4, -10.95, 3.15, 3.7, pale, { cols: 2, z: F - 0.1 }); win(-10.6, -9.4, 3.1, 3.75, tealDim, { cols: 4, z: F - 0.1 });
  for (const y of [4.05, 5.55, 7.05]) { slab(soot, -11.7, -8.7, y - 0.08, y, F - 0.1, 53.35); rail(-11.7, -8.7, y, 53.33, 0.45, 0.12); slab(iron, -11.72, -11.69, y + 0.43, y + 0.47, F - 0.1, 53.35); }
  // the same beyond the post: a stair climbing across the grey panes of the gap, drain pipes, coolers, poles of washing
  for (const [y0, y1, x0, x1] of [[4.02, 5.16, -13.3, -12.05], [5.16, 6.47, -12.05, -13.3]]) { for (const dy of [0, 0.34]) rod(black, [x0, y0 + dy, 52.62], [x1, y1 + dy, 52.62], 0.022); for (let k = 0.15; k < 1; k += 0.17) { const x = x0 + (x1 - x0) * k, y = y0 + (y1 - y0) * k; rod(black, [x, y, 52.62], [x, y + 0.34, 52.62], 0.008); } }
  for (const y of [5.8, 6.52, 7.3]) slab(soot, -13.35, -11.76, y - 0.045, y + 0.045, 52.18, 52.3); for (const x of [-13.0, -12.55, -12.25]) slab(black, x - 0.022, x + 0.022, 5.2, 8, 52.17, 52.24); // floors and mullions across the big pale panes, which read as one flat sheet
  for (const x of [-12.55, -11.95]) pipe(iron, x, 2.95, 9, 52.6, 0.028); pipe(rust, -10.42, 2.95, 9, F - 0.04, 0.035);
  for (const [x, y] of [[-12.9, 4.55], [-10.95, 5.6], [-10.2, 4.1]]) cooler(x, y, x < -11.9 ? 52.55 : F - 0.1);
  for (const [x, y, n] of [[-11.55, 5.98, 3], [-10.3, 4.5, 4], [-9.7, 6.0, 3]]) { rod(iron, [x, y, F - 0.1], [x + 0.55, y + 0.1, 53.52], 0.008); for (let i = 0; i < n; i++) { const t = (i + 0.7) / (n + 0.6); slab(cloths[(i + n) % 4], x + 0.55 * t, x + 0.55 * t + 0.09, y + 0.1 * t - 0.2 - 0.04 * (i % 2), y + 0.1 * t, F - 0.1 + (53.52 - F + 0.1) * t, F - 0.09 + (53.52 - F + 0.1) * t); } }
  rod(black, [-13.4, 6.9, 53.4], [-9.0, 4.7, 53.5], 0.009); rod(black, [-13.4, 3.6, 53.42], [-9.0, 3.95, 53.5], 0.008); rod(black, [-12.7, 8, 53.3], [-11.9, 2.9, 53.45], 0.006);
  const wet = glow(0xcfdde4, 0.9); // the iron edges of its corner balcony, wet and lit from the street
  for (const y of [4.14, 5.1]) { slab(wet, -11.9, -10.95, y - 0.011, y + 0.011, 53.38, 53.41); rod(wet, [-11.9, y, 53.4], [-11.75, y, F - 0.1], 0.008); slab(black, -11.88, -10.95, y - 0.07, y - 0.012, F - 0.1, 53.4); }
  rail(-11.88, -10.95, 4.14, 53.37, 0.5, 0.1, 0.011); for (const x of [-11.88, -11.42, -10.97]) slab(black, x - 0.018, x + 0.018, 4.14, 5.1, 53.35, 53.39); rod(black, [-10.97, 5.1, 53.37], [-11.2, 4.64, 53.37], 0.016); rod(black, [-10.97, 4.1, 53.37], [-11.2, 3.75, F - 0.1], 0.016);

  // ---------- signs ----------
  const bloom = (x, y, z, w, h, color, opacity) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color, map: halo, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity })); m.position.set(x, y, z); group.add(m); };
  let n = 0;
  // A blade hung over the street is a box, not a card: a deep case with lit sides, a dark lip round the lettered face, turned a
  // little so that the tram sees the face foreshortened and one side of it. side: [colour, glow] of the case; yaw in degrees.
  const caseMats = new Map(), caseMat = ([c, k]) => caseMats.get(`${c} ${k}`) ?? caseMats.set(`${c} ${k}`, glow(c, k)).get(`${c} ${k}`);
  const blade = (face, x0, x1, y0, y1, z, side, yaw, tube, D = 0.4) => {
    const cx = (x0 + x1) / 2, cz = z - D / 2, a = (yaw * Math.PI) / 180, cos = Math.cos(a), sin = Math.sin(a);
    const turn = (m) => { const dx = m.position.x - cx, dz = m.position.z - cz; m.position.x = cx + dx * cos + dz * sin; m.position.z = cz - dx * sin + dz * cos; m.rotation.y = a; };
    turn(face);
    turn(slab(caseMat(side), x0 - 0.012, x1 + 0.012, y0 - 0.012, y1 + 0.012, z - D, z - 0.006));
    for (const q of [z - 0.012, z - D]) { // iron angle at the front and the back of the case
      for (const x of [x0 - 0.014, x1 + 0.014]) turn(slab(iron, x - 0.02, x + 0.02, y0 - 0.034, y1 + 0.034, q - 0.012, q + 0.016));
      for (const y of [y0 - 0.014, y1 + 0.014]) turn(slab(iron, x0 - 0.026, x1 + 0.026, y - 0.012, y + 0.012, q - 0.012, q + 0.016));
    }
    // a neon blade wears a second tube along its far corner: two bright lines, the case's depth apart
    if (tube) turn(slab(caseMat([tube, 2.2]), x0 - 0.04, x0 - 0.012, y0 + 0.05, y1 - 0.05, z - D + 0.01, z - D + 0.038));
    for (let y = y0 + 0.62; y < y1 - 0.2; y += 0.62) turn(slab(iron, x0 - 0.018, x1 + 0.018, y - 0.008, y + 0.008, z - D, z - 0.012)); // seams
  };
  // For the film the blades take the shape they have in its frame 592: face corners TL, TR, BL, BR in pixels of the 1280x640
  // picture, laid back onto the sign's plane through the tram camera of that frame (fitted to the render, 0.7 px). Their top and
  // bottom edges rise to the right and the case shows its right side, which a square box seen from this camera cannot do.
  const EYE = [-21.672, 3.3826, 59.9314], YAW = 0.3512, PITCH = -0.0118, FOCAL = 320 / Math.tan((22 * Math.PI) / 180);
  const fwd = new THREE.Vector3(Math.sin(YAW) * Math.cos(PITCH), Math.sin(PITCH), -Math.cos(YAW) * Math.cos(PITCH)), right = new THREE.Vector3(Math.cos(YAW), 0, Math.sin(YAW)), up = new THREE.Vector3().crossVectors(right, fwd);
  const onPlane = ([u, v], z) => { const d = fwd.clone().addScaledVector(right, (u - 640) / FOCAL).addScaledVector(up, (320 - v) / FOCAL); return new THREE.Vector3(...EYE).addScaledVector(d, (z - EYE[2]) / d.z); };
  const sheet = (mat, [a, b, c, d]) => { // a surface between four points in space, TL TR BL BR
    const g = new THREE.PlaneGeometry(1, 1, 1, 3), q = g.attributes.position, uv = g.attributes.uv; // few rows: the glass takes its light from the brightest samples of 0.05 m2, and a finely cut face gives only small ones
    for (let i = 0; i < q.count; i++) { const t = 1 - uv.getY(i), l = a.clone().lerp(c, t), r = b.clone().lerp(d, t); l.lerp(r, uv.getX(i)); q.setXYZ(i, l.x, l.y, l.z); }
    g.computeVertexNormals(); return new THREE.Mesh(g, mat);
  };
  const shaped = (mat, z, { quad, deep, side, rim }) => {
    const front = quad.map((c) => onPlane(c, z)), back = quad.map(([u, v]) => onPlane([u + deep[0], v - deep[1]], z - 0.35));
    const skin = caseMat(side); skin.side = THREE.DoubleSide;
    for (const [i, j] of [[1, 3], [0, 1], [2, 3], [0, 2]]) group.add(sheet(skin, [front[i], front[j], back[i], back[j]]));
    for (const [i, j] of [[0, 1], [1, 3], [3, 2], [2, 0]]) rod(iron, front[i].toArray(), front[j].toArray(), 0.016);
    for (const [i, j] of [[0, 1], [1, 3]]) rod(iron, back[i].toArray(), back[j].toArray(), 0.014);
    for (const i of [1, 3]) rod(iron, front[i].toArray(), back[i].toArray(), 0.012);
    group.add(sheet(mat, front));
    if (rim) for (const [i, j] of [[2, 3], [1, 3], [0, 2]]) rod(caseMat(rim), [front[i].x, front[i].y, front[i].z + 0.022], [front[j].x, front[j].y, front[j].z + 0.022], 0.007); // the lit lip of the case
    return front.reduce((t, v) => t.addScaledVector(v, 0.25), new THREE.Vector3());
  };
  const sign = (text, x0, x1, y0, y1, z, fg, bg, { k = 1, halo: hc, ho = 0.2, wall = 0, side, yaw = 0, edge, deep, film, ...how } = {}) => {
    const w = x1 - x0, h = y1 - y0, x = (x0 + x1) / 2, y = (y0 + y1) / 2;
    const mat = textMat(THREE, `neonStreet.sign${n++}`, Math.round(w * PX), Math.round(h * PX), parseInt(bg.slice(1), 16), true, lettering(text, fg, bg, how));
    mat.emissiveIntensity = k;
    if (film && !WALKING) {
      const c = shaped(mat, z, film);
      if (wall) for (const q of [c.y - h * 0.38, c.y + h * 0.38]) { slab(iron, c.x - 0.02, c.x + 0.02, q - 0.02, q + 0.02, wall, z - 0.36); rod(iron, [c.x, q + 0.35, wall], [c.x, q, z - 0.36], 0.008); }
      if (hc !== undefined) bloom(c.x, c.y, film.back ? z - 0.42 : z + 0.06, w * 1.5 + 0.9, h * 1.15 + 0.8, hc, ho);
      return;
    }
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(x, y, z); group.add(m);
    if (side) blade(m, x0, x1, y0, y1, z, side, yaw, edge, deep); else slab(iron, x0 - 0.012, x1 + 0.012, y0 - 0.012, y1 + 0.012, z - 0.16, z - 0.006);
    if (wall) for (const q of [y0 + h * 0.12, y1 - h * 0.12]) { slab(iron, x - 0.02, x + 0.02, q - 0.02, q + 0.02, wall, z - 0.1); rod(iron, [x, q + 0.35, wall], [x, q, z - 0.1], 0.008); }
    if (hc !== undefined) bloom(x, y, z + 0.06, w * 1.5 + 0.9, h * 1.15 + 0.8, hc, ho);
  };
  // grocer: gilt characters on one long dark board, plain English beside them
  slab(soot, -21.62, -18.03, 2.2, 2.88, 52.3, 52.58);
  sign('廣發辦館', -21.5, -18.98, 2.25, 2.83, 52.6, '#b88434', WALKING ? '#0b0f0d' : '#2a2816', { k: 0.55 }); sign('KWONG FAT', -18.93, -18.06, 2.34, 2.72, 52.6, '#ffc860', WALKING ? '#0b0f0d' : '#1c1c10', { k: 1.3, latin: true, pad: 0.02 });
  sign('明興金行', -25.4, -23.3, 2.25, 2.8, 52.6, '#ff9a4a', '#2a0b06', { k: 0.9 }); sign('KING SHING', -23.2, -21.75, 2.32, 2.72, 52.6, '#ffc070', '#3a0f08', { k: 1.2, latin: true, pad: 0.05 });
  // white blade of the grocer, hung from the first loggia post
  sign('廣發辦館', -19.7, -19.22, 3.62, 6.38, 53.6, '#28403c', '#dcfff4', { vertical: true, k: 0.95, shade: 0.12, halo: 0xa8ffe4, ho: 0.14, wall: F, pad: 0.07, side: [0x5f9a88, 0.55], yaw: 15, film: { quad: [[604, -70], [652, -92], [604, 282], [653, 274]], side: [0x22443a, 0.25], rim: [0x8fe8cc, 1.1], deep: [13, 5] } });
  sign('KWONG FAT', -19.7, -19.22, 3.23, 3.6, 53.6, '#a8f4d8', '#0c3f34', { k: 0.8, latin: true, pad: 0.06, side: [0x1f6a54, 0.5], yaw: 15, film: { quad: [[604, 283], [653, 275], [603, 331], [654, 327]], side: [0x22443a, 0.25], rim: [0x8fe8cc, 1.3], deep: [13, 3] } });
  // picture house: cream light box with bulbs along its lower edge, tubes down both sides of the door
  sign('星輝戲院', -18.0, -16.0, 2.3, 2.78, 52.97, WALKING ? '#5e3822' : '#2e1000', '#ffe4b8', { k: 2.5, thin: WALKING ? 5 : 0, halo: 0xffa850, ho: 0.14, pad: 0.1 }); sign('CINEMA', -16.0, -14.85, 2.3, 2.78, 52.97, WALKING ? '#5a321a' : '#2e1000', '#ffe4b8', { k: 2.5, latin: true, tall: 0.46, pad: 0.15 });
  slab(iron, -18.0, -14.85, 2.2, 2.3, 52.15, 52.96); const lampGlass = new THREE.SphereGeometry(0.03, 8, 6); for (let x = -17.92; x < -14.9; x += 0.15) { const m = new THREE.Mesh(lampGlass, bulb); m.position.set(x, 2.215, 52.99); parts.add(m); }
  bloom(-16.4, 2.2, 53.05, 4.2, 0.8, 0xff9a40, 0.14);
  for (const [x, a] of [[-18.27, 0.9], [-15.35, 1.0]]) { slab(tubes, x - 0.028, x + 0.028, a, 1.42, 52.68, 52.72); slab(tubes, x - 0.028, x + 0.028, 1.5, 2.12, 52.68, 52.72); slab(iron, x - 0.07, x + 0.07, 0, 2.2, 52.4, 52.67); }
  sign('明星', -16.97, -16.33, 1.9, 2.14, 52.74, '#ffd8a8', '#c01408', { k: 2.2 }); sign('票房', -16.31, -16.01, 1.41, 1.57, 53.2, '#fff4dc', '#14181a', { k: 1.6 });
  // red neon blade: bent tube round every stroke. For the film its board is dark: the red of the picture is the mist on the tram's wet glass (NEON in rain_glass.py)
  if (WALKING) sign('星輝戲院', -15.13, -13.72, 3.02, 6.72, 53.6, '#ff5a22', '#b81406', { vertical: true, tube: true, rail: true, k: 1.6, halo: 0xff2010, ho: 0.4, wall: B, pad: 0.13, side: [0x9a1808, 0.9], yaw: 0, edge: 0xff5a22, deep: 0.34 });
  else sign('星輝戲院', -15.13, -13.72, 3.02, 6.72, 53.6, '#ff2420', '#480204', { vertical: true, tube: true, rail: true, line: 7, k: 1.05, wall: B, pad: 0.13, side: [0x8a1406, 0.9], yaw: 0, edge: 0xff4a18, deep: 0.34, film: { quad: [[1022, -10], [1116, -36], [1031, 347], [1125, 342]], side: [0x7a1206, 0.7], rim: [0xff6030, 1.8], deep: [12, 4] } });
  sign('CINEMA', -15.05, -13.78, 2.72, 3.0, 53.6, '#ffffff', '#3a0603', { k: 1.2, latin: true, pad: 0.06, side: [0x8a1406, 0.8], yaw: 0, deep: 0.34, film: { quad: [[1031, 348], [1125, 343], [1031, 374], [1125, 368]], side: [0x7a1206, 0.7], rim: [0xff6030, 1.2], deep: [12, 3] } });
  // hardware shop
  sign('和記五金', -13.03, -12.39, 3.33, 5.72, 53.2, '#1c2624', '#f6faf4', { vertical: true, k: 3.0, shade: 0.04, halo: 0xd8fff0, ho: 0.1, wall: B, pad: 0.09, side: [0x6f8f88, 1.0], yaw: 6, deep: 0.6, film: { quad: [[1134, 122], [1165, 117], [1141, 317], [1171, 312]], side: [0x1e2a28, 0.1], rim: [0xd8f4e8, 0.9], deep: [13, 4], back: true } }); sign('WO KEE', -13.03, -12.39, 2.96, 3.27, 53.2, '#b8f0cc', WALKING ? '#0e3324' : '#1a7048', { k: 0.8, latin: true, pad: 0.08, side: [0x22704c, 0.7], yaw: 6, deep: 0.6, film: { quad: [[1141, 318], [1171, 313], [1142, 346], [1173, 342]], side: [0x1e2a28, 0.1], rim: [0x8fd8b0, 1.0], deep: [13, 3] } });
  slab(soot, -13.3, -11.7, 2.12, 2.6, 52.3, 52.58); sign('和記五金', -13.2, -11.98, 2.17, 2.52, 52.6, '#a87430', '#0d0f0c', { k: 0.7 }); sign('WO KEE', -11.95, -11.18, 2.19, 2.51, 52.62, '#f8d488', '#0d0f0c', { k: 1.4, latin: true, pad: 0.02, tall: 0.76 });
  sign('明珠冰室', -11.1, -9.4, 2.2, 2.62, 53.0, '#3a3c36', '#f8f4e2', { k: WALKING ? 1.15 : 2.6, halo: 0xfff0d0, ho: 0.15, pad: 0.05 });

  // ---------- ground floor ----------
  const mouth = glow(0x5a2e14, 0.4), cool = glow(0x16302f, 0.4), lit = glow(0xd8e8cc, 0.6), gilt = glow(0xffa048, 1.6);
  const foyer = textMat(THREE, 'neonStreet.foyer', 256, 192, 0x5a2e14, true, (c, w, h) => { // the picture house's entrance under its own bulbs: brown boards, posters behind glass, dark doors
    c.fillStyle = '#a84a1a'; c.fillRect(0, 0, w, h);
    for (const [x, y, q, t, m] of [[4, 34, 34, 74, '#e8a050'], [46, 30, 28, 60, '#7a3420'], [178, 30, 30, 62, '#d08a48'], [216, 34, 34, 74, '#8a4a30']]) { c.fillStyle = '#2a120a'; c.fillRect(x - 3, y - 3, q + 6, t + 6); c.fillStyle = m; c.fillRect(x, y, q, t); c.fillStyle = 'rgba(40,14,8,0.6)'; c.fillRect(x + q * 0.3, y + t * 0.25, q * 0.45, t * 0.75); }
    c.fillStyle = '#4a2010'; c.fillRect(82, 20, 90, 172); c.fillStyle = '#90481e'; c.fillRect(88, 28, 36, 80); c.fillRect(130, 28, 36, 80);
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.45, 'rgba(6,3,2,0.25)'); g.addColorStop(1, 'rgba(4,4,5,0.7)'); c.fillStyle = g; c.fillRect(0, 0, w, h);
  });
  foyer.color.setHex(0x40200c); foyer.emissiveIntensity = 1.25; // the film's entrance glows orange
  if (!WALKING) sign('查詢', -15.9, -15.48, 1.24, 1.47, 52.6, '#eafff0', '#12452e', { k: 1.7, pad: 0.04 }); // the small enquiries board by the doors
  const canvas = std(0x101a20, { roughness: 0.9, emissive: WALKING ? 0x0b1215 : 0x132428, emissiveIntensity: 1 });
  for (const [x0, x1, y] of [[-23.2, -21.75, 2.1], [-21.6, -18.8, 2.08], [-13.4, WALKING ? -11.3 : -11.7, 2.02], ...(WALKING ? [[-11.2, -9, 2.08]] : [])]) { const a = slab(canvas, x0, x1, y - 0.025, y + 0.025, 52.4, 53.5); a.rotation.x = 0.3; slab(canvas, x0, x1, y - 0.36, y - 0.17, 53.44, 53.46); for (let x = x0; x <= x1 + 0.01; x += (x1 - x0) / 4) rod(iron, [x, y - 0.19, 53.42], [x, y - 0.55, 52.4], 0.01); }
  for (const [x0, x1, m] of [[-23.1, -21.8, mouth], [-21.5, -20.1, cool], [-19.9, -18.55, cool], [-18.1, -15.5, foyer], [-14.8, -13.6, cool], [-13.3, -11.8, cool], [-11.1, -9.0, mouth]]) slab(m, x0, x1, 0.1, 1.95, B + 0.02, B + 0.05);
  if (!WALKING) { // the ice room as the film shows it from the upper deck: no awning, a lamp strip under its light box, a pale lit front with a red board
    slab(glow(0xffdca4, 3.6), -11.65, -9.4, 2.07, 2.13, 53.04, 53.1);
    slab(glow(0xf6c87e, 1.25, 0x2a2014), -11.6, -9.1, 1.2, 2.1, 52.52, 52.56);
    for (const x of [-11.2, -10.75, -10.05, -9.45]) slab(soot, x - 0.025, x + 0.025, 1.2, 2.1, 52.56, 52.6);
    slab(rust, -11.6, -9.1, 1.56, 1.6, 52.56, 52.62);
    sign('奶茶', -10.68, -10.18, 1.68, 1.92, 52.66, '#ffe2c4', '#b4180a', { k: 1.7 });
  }
  for (const x of [-23.25, -21.65, -20.0, -18.45, -15.15, -13.45, -11.5, -8.8]) slab(wallB, x - 0.15, x + 0.15, 0, 2.2, B, 52.5);
  for (const [x, y] of [[-17.85, 1.7], [-15.58, 1.7]]) { const m = new THREE.Mesh(new THREE.CircleGeometry(0.15, 28), gilt); m.position.set(x, y, 52.5); parts.add(m); slab(iron, x - 0.05, x + 0.05, y - 0.15, y + 0.02, 52.5, 52.52); slab(soot, x - 0.19, x + 0.19, 0.2, 2.1, 52.3, 52.48); }
  slab(rust, -17.55, -15.85, 1.28, 1.34, 52.2, 52.5); slab(gilt, -17.4, -16.1, 1.36, 1.375, 52.46, 52.5); for (const x of [-17.3, -16.7, -16.1]) slab(rust, x - 0.03, x + 0.03, 0.1, 2.0, 52.2, 52.3); // ticket window and doors
  for (const [x0, x1, y, m] of [[-22.9, -22.2, 1.62, lit], [-21.2, -20.6, 1.58, teal], [-14.6, -13.9, 1.55, tealDim], [-13, -12.2, 1.55, orange], [-11, -9.2, 1.98, lit], [-10.9, -10.2, 1.6, orange], [-9.9, -9.3, 1.62, pale]]) slab(m, x0, x1, y, y + 0.06, 52.2, 52.24);
  for (let i = 0; i < 60; i++) { const x = -23 + rnd() * 14; if (x > -18.3 && x < -15.2) continue; const w = 0.08 + rnd() * 0.16, y = 0.15 + Math.floor(rnd() * 4) * 0.36; slab(cloths[i % 4], x, x + w, y, y + 0.1 + rnd() * 0.2, 52.2, 52.3 + rnd() * 0.3); } // goods on shelves and crates

  // ---------- the crowd: coats, heads and umbrella tops running into one another, dark against the lights behind them ----------
  // Coats with the street's light painted on them: shoulders catch the signs, one edge the teal and one the lamps of the entrance,
  // the rest falls away to the dark. One flat colour, however right, reads as a cut-out.
  const coat = (name, body, top, warm, cool) => { const m = textMat(THREE, `neonStreet.coat.${name}`, 64, 64, 0x0a0a0a, true, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#141414'); g.addColorStop(0.12, '#07090a'); g.addColorStop(0.36, '#0a0c0e'); g.addColorStop(0.42, top); g.addColorStop(0.62, body); g.addColorStop(1, '#05080a'); /* the lathe's top third is the head: dark hair */ c.fillStyle = g; c.fillRect(0, 0, w, h);
    for (const [u, col] of [[0.23, warm], [0.77, cool]]) for (const [wide, a] of [[0.11, 0.35], [0.05, 0.8]]) { const r = c.createLinearGradient(0, h * 0.4, 0, h); r.addColorStop(0, col); r.addColorStop(1, '#05080a'); c.globalAlpha = a; c.fillStyle = r; c.fillRect(w * (u - wide / 2), h * 0.4, w * wide, h); c.globalAlpha = a * 0.5; c.fillStyle = col; c.fillRect(w * (u - wide / 2), h * 0.17, w * wide, h * 0.17); } // and a touch on each cheek
    c.globalAlpha = 0.8; c.fillStyle = '#05080a'; c.fillRect(0, h * 0.45, w * 0.015, h); c.fillRect(w * 0.985, h * 0.45, w * 0.015, h); c.globalAlpha = 1; // where the coat closes
  }); m.color.setHex(0x0a0a0a); m.roughness = 1; m.emissiveIntensity = 1; return m; };
  const coats = [coat('ink', '#0a0f12', '#171f22', '#321d10', '#182e32'), coat('slate', '#0f181c', '#202e30', '#3d2615', '#1f3a41'), coat('olive', '#11150f', '#20261c', '#3e2813', '#1c332f'), coat('rust', '#150e0c', '#281d18', '#482813', '#1b2b30'), coat('navy', '#0d1219', '#1a222f', '#352015', '#1d3241')], orderly = coat('vest', '#091810', '#132e20', '#322e10', '#1c4436'), green = WALKING ? orderly : coat('green', '#0e2a18', '#1a4828', '#322e10', '#1c4436');
  const silk = [0x0a1118, 0x0c151c, 0x0b1016, 0x0a141a].map((c, i) => std(c, { roughness: 0.6, metalness: 0, side: THREE.DoubleSide, emissive: [0x0a1016, 0x121b22, 0x0c1218, 0x182229][i], emissiveIntensity: 1 }));
  const figure = new THREE.LatheGeometry([[0.1, 0.3], [0.17, 0.42], [0.18, 0.62], [0.155, 0.78], [0.2, 0.98], [0.19, 1.08], [0.08, 1.15], [0.055, 1.18], [0.095, 1.25], [0.098, 1.33], [0.05, 1.41], [0, 1.42]].map(([x, y]) => new THREE.Vector2(x, y)), 10);
  const leg = new THREE.CylinderGeometry(0.075, 0.05, 1, 7), ribs = 8, dome = new THREE.SphereGeometry(0.45, ribs * 2, 5, 0, Math.PI * 2, 0, 1.2); // cloth drawn tight between the ribs: its edge hangs in scallops
  { const q = dome.attributes.position; for (let i = 0; i < q.count; i++) { const v = i % (ribs * 2 + 1) % 2, t = Math.floor(i / (ribs * 2 + 1)) / 5; if (v) { q.setY(i, q.getY(i) + 0.05 * t * t); q.setX(i, q.getX(i) * (1 - 0.06 * t)); q.setZ(i, q.getZ(i) * (1 - 0.06 * t)); } } dome.computeVertexNormals(); }
  const dome2 = new THREE.SphereGeometry(0.45, 10, 3, 0, Math.PI * 2, 0, 1.2);
  const put = (geo, mat, x, y, z, s = [1, 1, 1], ry = 0, tilt = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(...s); m.rotation.set(tilt, ry, tilt * 0.7); parts.add(m); };
  const carrier = [glow(0x9aa8a0, 0.22), glow(0xa08868, 0.2)], pouch = new THREE.LatheGeometry([[0, -1], [0.8, -0.95], [1, -0.55], [0.86, 0.35], [0.55, 0.8], [0, 0.85]].map(([x, y]) => new THREE.Vector2(x, y)), 7);
  const some = (list) => list[Math.floor(rnd() * list.length)], spark = [glow(0xcfe6e0, 0.9), glow(0xffb070, 0.9), glow(0x9fd0d8, 0.6)];
  const walkers = []; // in the film those seen in mid stride go on their way, with everything they carry
  // knots of people: middle, how many, how many of them under an umbrella
  for (const [cx, cz, n, wet] of [[-20.3, 53.3, 2, 1], [-19.2, 54.1, 3, 1], [-17.95, 53.7, 3, 0], [-17.1, 54.0, 3, 0], [-16.4, 54.1, 4, 0], [-15.5, 53.6, 3, 0], [-14.6, 54.0, 3, 1], [-13.4, 53.6, 3, 1], [-12.3, 53.7, 4, 2], [-11.2, 53.8, 3, 1], [-10.0, 53.6, 4, 1], [-8.9, 53.9, 3, 1]]) for (let i = 0; i < n; i++) {
    if (!WALKING && i === 2) continue; // the film's street from the upper deck is thinly peopled, with wet paving between them
    const small = WALKING ? 1 : 0.6; // film: umbrellas half hidden the whole street from the upper deck
    const back = !WALKING && cx > -15 ? 1 : 0, x = cx + (i - (n - 1) / 2) * (WALKING ? 0.34 : 0.5) + (rnd() - 0.5) * (WALKING ? 0.2 : 0.55), z = cz - back * 0.5 + (rnd() - 0.5) * (WALKING ? 0.9 : 1.7 - back * 0.6), // past the window post the film's people are small and far, with wet paving in front of them
      h = (WALKING ? 1.02 : 0.94) + rnd() * (WALKING ? 0.2 : 0.3), wide = 0.95 + rnd() * 0.3, turn = rnd() * 3, c = !WALKING && cx === -19.2 && !i ? (some(coats), green) : cx < -20 && !i ? orderly : some(coats), /* the film's one green coat stands clear of the old man's head */ step = 0.05 + rnd() * 0.09;
    // in the film half of them are going somewhere along the pavement, seen side on in mid stride, not a queue with its backs to us
    const walks = !WALKING && (i + Math.round(-cx)) % 2 === 0, way = Math.round(-cx) % 3 === 0 ? -1 : 1, first = parts.children.length;
    for (const e of [-1, 1]) if (walks) rod(coats[1], [x, 0.15 + 0.42 * h, z + e * 0.05], [x + e * (0.11 + step), 0.15, z + e * 0.05], 0.05); else put(leg, coats[1], x + e * 0.06, 0.15 + 0.2 * h, z + e * step, [1, 0.42 * h, 1], 0, e * step * 0.8);
    const sway = (rnd() - 0.5) * 0.14;
    put(figure, c, x, 0.15, z, walks ? [wide * 0.64, h, wide * 0.95] : [wide, h, wide * 0.72], walks ? 0 : (turn - 1.5) * 0.25, walks ? -way * 0.12 : sway); // near square to the window, so the lit edges fall at its sides
    let hand;
    for (const e of [-1, 1]) { const [a, b, d] = [rnd(), rnd(), rnd()], side = walks ? 0.03 : 0.17 * wide; hand = [walks ? x + e * way * (0.11 + a * 0.08) : x + e * (0.2 + a * 0.06), 0.15 + (0.62 + b * 0.14) * h, z + (walks ? e * 0.17 : 0.04 + d * 0.16)]; rod(c, [x + e * side, 0.15 + 1.05 * h, z + (walks ? e * 0.15 : 0)], hand, 0.035); } // arms, swinging for those who walk
    if (rnd() < 0.5) slab(some(coats), x + 0.16, x + 0.36, 0.15 + 0.34, 0.15 + 0.62, z - 0.05, z + 0.06); // a bag
    if (i < wet && (WALKING || i === 0)) { const y = 0.15 + 1.42 * h - 0.1 + rnd() * 0.08; put(dome, some(silk), x + 0.08, y - 0.12, z + 0.05, [small * (1 - 0.25 * back), 0.5 * small, small * (1 - 0.25 * back)], turn, (rnd() - 0.5) * 0.3); rod(iron, [x + 0.12, 0.15 + 0.9 * h, z + 0.12], [x + 0.08, y + 0.2, z + 0.05], 0.008); }
    if (!WALKING && i !== 0 && (i === 1 || (cx < -17 && i === 3))) { // the film's crowd is mostly under umbrellas: a second, plainer one in each knot (no rnd() here, so everyone stands where they stood)
      const y = 0.15 + 1.42 * h + 0.08 + 0.06 * Math.sin(x * 7), k = (0.98 + 0.14 * Math.sin(x * 3)) * (1 - 0.28 * back); // clear of the head, so the cloth reads against the street
      put(dome2, silk[Math.abs(Math.round(x * 2)) % 4], x - 0.05, y - 0.1, z + 0.08, [k, 0.5 * k, k], x, 0.18 * Math.sin(x * 5)); rod(iron, [x - 0.02, 0.15 + 0.9 * h, z + 0.12], [x - 0.05, y + 0.14, z + 0.08], 0.008);
    }
    if (!WALKING && (i + Math.round(-cx * 3)) % 2 === 0) { // carrier bags hanging from the hand: a soft pouch, only a little paler than the coats
      const [hx, hy, hz] = hand, by = hy - 0.17;
      put(pouch, carrier[i % 2], hx, by, hz + 0.02, [0.085, 0.11, 0.06]); for (const e of [-1, 1]) rod(iron, [hx + e * 0.045, by + 0.09, hz + 0.02], [hx, hy, hz], 0.007);
    }
    if (rnd() < 0.3) { const q = 0.15 + (0.6 + rnd() * 0.5) * h; slab(some(spark), x - 0.02, x + 0.015, q, q + 0.03, z + 0.17, z + 0.18); } // a buckle, a telephone, a wet sleeve
    if (walks) { const g = new THREE.Group(); g.name = `neonStreet.walker${walkers.length}`; const mine = parts.children.slice(first); parts.add(g); for (const m of mine) g.add(m); g.userData.moving = true; walkers.push({ g, pace: way * (0.45 + 0.25 * Math.abs(Math.sin(x * 11))), at: x * 3 }); }
  }

  // umbrellas held up in front of the lit entrance: few, whole, each clear of the next
  const night = std(0x05080c, { roughness: 1, side: THREE.DoubleSide, emissive: 0x060b11, emissiveIntensity: 1 });
  for (const [x, y, z, w, t] of [[-19.35, 1.5, 54.0, 1.15, 0.08], [-17.95, 1.62, 54.0, 1.1, -0.1], [-16.5, 1.68, 54.0, 1.15, 0.1], [-15.2, 1.52, 54.1, 1.0, -0.06]]) { const q = WALKING ? 1 : 0.62; put(dome, night, x, y, z, [w * q, 0.66 * q, w * q], x, t); rod(black, [x, y - 0.6, z], [x, y + 0.34, z], 0.009); }

  // ---------- street lamp and wires ----------
  const LX = -17.5, LZ = 54, bronze = std(0x3a2414, { roughness: 0.45, metalness: 0.3, emissive: 0x4a2410, emissiveIntensity: 1 });
  pipe(bronze, LX, 0, 4.95, LZ, 0.032); pipe(bronze, LX, 0, 0.7, LZ, 0.06); rod(bronze, [LX, 4.45, LZ], [-15.95, 4.8, LZ], 0.014); rod(bronze, [LX, 4.9, LZ], [-16.6, 4.68, LZ], 0.008);
  slab(glow(0xd08038, 0.5), LX - 0.045, LX + 0.045, 4.02, 4.34, LZ + 0.03, LZ + 0.05);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.1, 20, 12), glow(0xffd090, 1.7)); head.scale.set(2.2, 0.62, 1); head.position.set(-15.75, 4.77, LZ); group.add(head);
  slab(bronze, -15.99, -15.5, 4.82, 4.86, LZ - 0.1, LZ + 0.1); bloom(-15.75, 4.77, LZ + 0.15, 1.5, 0.95, 0xff8a28, 0.5);
  for (const [a, b] of [[[-26, 5.3, 53.8], [-9, 5.75, 54.4]], [[-15.9, 5.9, 53.4], [-8.7, 5.0, 53.6]], [[-15.9, 5.2, 53.4], [-8.7, 5.7, 53.5]], [[-15.9, 4.6, 53.4], [-8.7, 4.5, 53.6]], [[-15.9, 5.45, 53.4], [-8.7, 5.25, 53.6]], [[-15.9, 5.05, 53.5], [-8.7, 5.4, 53.4]], [[-12.4, 4.75, 53.5], [-8.7, 4.3, 53.6]]]) { // each sags a little
    const mid = a.map((v, i) => (v + b[i]) / 2); mid[1] -= 0.1; rod(black, a, mid, 0.008); rod(black, mid, b, 0.008);
  }
  batchStatic(THREE, parts);
  for (const w of walkers) batchStatic(THREE, w.g);
  const still = 592 / 30; // s: where everyone stands at the frame the stills are compared at
  return (t) => { for (const { g, pace, at } of walkers) { g.position.x = pace * (t - still); g.position.y = 0.018 * Math.abs(Math.sin(5.7 * (t - still) + at)); } }; // on their way, with a walker's bob
}
