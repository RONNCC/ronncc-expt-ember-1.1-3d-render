// The tram street's neon frontage as the film's tram passes it (neon-street.js has the one for walkers, with rooms behind it).
// Two old houses whose upper floors stand out over the pavement on brackets, with loggias, iron balconies, a fire stair, pipes
// and awnings; then a lower gap where the hazy light-wells of the block behind show, and the next house coming out again.
// Signs hang out over the street on brackets, each at its own depth, so they slide past the walls as the tram moves.
// x east, y up, front of the block at z = 52, the street towards +z. Everything that glows is emissive; there are no lights here.
import { textMat, CJK } from './crossing.js';
import { batchStatic } from './batch.js';

const PX = 400; // canvas pixels per metre of sign
const LATIN = '"Liberation Sans Narrow","Arial Narrow","Liberation Sans",Arial,sans-serif';

// One line (or column) of lettering, each glyph fitted to its own cell, no frame. tube: only the outline, as bent neon tube.
function lettering(text, fg, bg, { vertical = false, tube = false, pad = 0.08, latin = false, shade = 0, rail = false } = {}) {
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
      if (tube) { c.globalAlpha = 0.25; c.fillText(s, 0, 0); c.globalAlpha = 1; c.lineWidth = 7; c.strokeText(s, 0, 0); } else c.fillText(s, 0, 0);
      c.restore();
    };
    if (latin) { put(text, w / 2, h / 2, w * (1 - 2 * pad), h * 0.56); return; }
    const n = [...text].length, step = (vertical ? h : w) * (1 - (vertical ? 0.04 : 0.05)) / n, off = (vertical ? h : w) * (vertical ? 0.02 : 0.025), side = Math.min(step * 0.86, (vertical ? w : h) * (1 - 2 * pad));
    [...text].forEach((ch, i) => { const q = off + step * (i + 0.5); if (vertical) put(ch, w / 2, q, side, Math.min(step * 0.86, side * 1.12)); else put(ch, q, h / 2, Math.min(step * 0.86, side * 1.1), side); });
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

  const wallA = std(0x1d2c2f, { emissive: 0x060e11, emissiveIntensity: 1 }), wallB = std(0x182528, { emissive: 0x050c0f, emissiveIntensity: 1 }), trim = std(0x26363a), soot = std(0x0c1416), iron = std(0x0b1012, { roughness: 0.55, metalness: 0.3 }), rust = std(0x2e1d14, { roughness: 0.7 }), cloths = [0x46555a, 0x5a3b30, 0x33454e, 0x5d5a50].map((c) => std(c));
  const teal = glow(0x4a8f8a, 0.42), tealShade = glow(0x376f70, 0.4), tealDim = glow(0x2a6462, 0.36), orange = glow(0xc2602a, 0.5), amber = glow(0xe08a48, 0.62), pale = glow(0xa8c4b8, 0.5), dark = std(0x070c0e, { roughness: 0.25 });
  const haze = glow(0x566c80, 0.62), hazeHi = glow(0x8a9fb2, 0.85), hazeLo = glow(0x34485a, 0.5), tubes = glow(0xffa040, 2.2), bulb = glow(0xffc070, 2.4);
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
  rod(rust, [-22.3, 4.62, F + 0.07], [-20.2, 4.55, F + 0.07], 0.018); rod(iron, [-24.4, 6.4, F + 0.05], [-18.6, 6.32, F + 0.05], 0.01); rod(iron, [-22.3, 3.3, F + 0.05], [-18.6, 3.22, F + 0.05], 0.012);

  // ---------- windows: steel casements with uneven panes, some with blinds or a curtain ----------
  const win = (x0, x1, y0, y1, mat, { cols = 3, rows = [0.36], z = F, blind = 0, open = -1, sill = true } = {}) => {
    slab(iron, x0 - 0.05, x1 + 0.05, y0 - 0.05, y1 + 0.05, z - 0.02, z + 0.02);
    const w = (x1 - x0) / cols;
    for (let i = 0; i < cols; i++) { for (let j = 0; j <= rows.length; j++) slab(i === open ? dark : mat === teal && (i * 2 + j) % 3 === 1 ? tealShade : mat, x0 + w * i, x0 + w * (i + 1), y1 - (y1 - y0) * (rows[j] ?? 1), y1 - (y1 - y0) * (j ? rows[j - 1] : 0), z + 0.005, z + 0.03); if (i) slab(iron, x0 + w * i - 0.016, x0 + w * i + 0.016, y0, y1, z + 0.02, z + 0.06); }
    for (const q of rows) slab(iron, x0, x1, y1 - (y1 - y0) * q - 0.014, y1 - (y1 - y0) * q + 0.014, z + 0.02, z + 0.055);
    if (blind) for (let y = y1; y > y1 - (y1 - y0) * blind; y -= 0.045) slab(iron, x0, x1, y - 0.007, y + 0.007, z + 0.03, z + 0.045);
    if (sill) slab(trim, x0 - 0.1, x1 + 0.1, y0 - 0.1, y0 - 0.05, z, z + 0.12);
  };
  const cooler = (x, y, z = F) => { slab(cloths[2], x - 0.21, x + 0.21, y - 0.13, y + 0.13, z, z + 0.27); for (let i = 0; i < 5; i++) slab(iron, x - 0.18, x + 0.18, y - 0.1 + i * 0.045, y - 0.085 + i * 0.045, z + 0.27, z + 0.28); rod(iron, [x - 0.17, y - 0.13, z + 0.22], [x - 0.17, y - 0.34, z], 0.01); rod(iron, [x + 0.17, y - 0.13, z + 0.22], [x + 0.17, y - 0.34, z], 0.01); };
  win(-21.62, -20.36, 4.98, 5.98, teal, { cols: 3, rows: [0.24, 0.66] }); win(-23.75, -22.85, 5.2, 6.05, pale, { cols: 3, rows: [], blind: 0.8 });
  win(-23.7, -22.75, 3.35, 4.1, orange, { cols: 3, rows: [0.5], blind: 1 }); win(-21.75, -20.6, 3.3, 4.08, dark, { cols: 3, rows: [0.3] }); win(-25.9, -24.8, 5.0, 6.0, tealDim, { cols: 3 });
  win(-21.9, -20.5, 6.7, 7.5, dark, { cols: 4 }); win(-24, -22.8, 6.8, 7.5, tealDim, { cols: 3 });
  win(-19.95, -19.3, 3.1, 4.14, orange, { cols: 3, rows: [0.72], blind: 0.45 }); win(-19.8, -19.0, 5.0, 5.95, dark, { cols: 3 }); win(-18.98, -18.7, 3.1, 4.07, tealDim, { cols: 1, rows: [0.3, 0.7] });
  cooler(-22.05, 3.05); cooler(-20.35, 4.72); cooler(-19.4, 4.7); cooler(-24.1, 4.75);

  // ---------- loggias: rooms set back behind iron balconies, one over the other ----------
  const rail = (x0, x1, y, z, h = 0.56, step = 0.095) => {
    slab(iron, x0, x1, y + h - 0.02, y + h + 0.02, z - 0.02, z + 0.02); slab(iron, x0, x1, y + 0.06, y + 0.085, z - 0.01, z + 0.01); slab(iron, x0, x1, y + h * 0.78, y + h * 0.78 + 0.018, z - 0.01, z + 0.01);
    for (let x = x0; x <= x1 + 1e-6; x += step) slab(iron, x - 0.008, x + 0.008, y, y + h, z - 0.008, z + 0.008);
  };
  const deck = (x0, x1, y, z = 53.5, h = 0.56) => {
    slab(trim, x0, x1, y - 0.09, y, B, z + 0.05); slab(soot, x0, x1, y - 0.15, y - 0.09, B, z - 0.08); rail(x0, x1, y, z, h);
    for (const x of [x0, x1]) { slab(iron, x - 0.015, x + 0.015, y + h - 0.02, y + h + 0.02, F, z); for (let q = F; q < z; q += 0.1) slab(iron, x - 0.008, x + 0.008, y, y + h, q - 0.008, q + 0.008); }
  };
  for (const y of [3.04, 4.32, 5.74, 7.2]) deck(-18.55, -16.12, y);
  for (const x of [-18.5, -16.95, -16.15]) slab(iron, x - 0.035, x + 0.035, 3.04, 9, 53.42, 53.49); // posts from floor to floor
  const back = 52.55; slab(soot, -18.6, -16.1, 2.92, 11, B, back);
  win(-18.02, -17.4, 4.4, 5.4, amber, { cols: 3, rows: [0.3, 0.68], z: back, sill: false, open: 2 }); win(-17.3, -16.9, 4.36, 5.36, pale, { cols: 2, rows: [0.5], z: back, sill: false }); win(-16.75, -16.2, 4.36, 5.3, pale, { cols: 2, rows: [0.3, 0.75], z: back, sill: false, open: 0 });
  win(-17.75, -17.3, 3.12, 3.92, teal, { cols: 2, rows: [0.3], z: back, sill: false }); win(-17.1, -16.5, 3.12, 3.9, dark, { cols: 2, z: back, sill: false }); win(-18.3, -17.7, 5.82, 6.8, tealDim, { cols: 2, z: back, sill: false }); win(-17.3, -16.5, 5.82, 6.8, dark, { cols: 3, z: back, sill: false });
  slab(cloths[1], -18.42, -17.7, 3.68, 3.72, 53.0, 53.6).rotation.x = 0.35; slab(cloths[1], -18.42, -17.7, 3.5, 3.63, 53.58, 53.6); // a canvas blind let down
  for (const [y, xs] of [[5.62, [-18.3, -18.12, -17.9, -16.7, -16.5]], [4.2, [-17.2, -16.98, -16.6]], [7.1, [-18, -17.6, -17.4]]]) { slab(iron, -18.5, -16.2, y - 0.006, y + 0.006, 53.3, 53.31); xs.forEach((x, i) => slab(cloths[(i * 3 + Math.round(y)) % 4], x, x + 0.13, y - 0.24 - 0.05 * (i % 2), y, 53.3, 53.312)); } // washing
  for (const [x, y] of [[-18.2, 5.74], [-17.8, 5.74], [-16.4, 4.32], [-17.0, 3.04]]) { slab(rust, x, x + 0.14, y, y + 0.12, 53.3, 53.42); for (let i = 0; i < 9; i++) rod(cloths[0], [x + 0.07, y + 0.1, 53.36], [x + 0.07 + (rnd() - 0.5) * 0.3, y + 0.2 + rnd() * 0.25, 53.36 + (rnd() - 0.5) * 0.2], 0.012); } // potted plants

  // ---------- fire stair in front of the gap, landings joined by steep flights ----------
  const stair = (x0, x1, ys, z0, z1) => {
    for (const x of [x0, x1]) for (const z of [z0, z1]) slab(iron, x - 0.025, x + 0.025, 2.9, 10, z - 0.025, z + 0.025);
    ys.forEach((y, i) => {
      slab(iron, x0, x1, y - 0.03, y, z0, z1); rail(x0, x1, y, z1, 0.5, 0.11); rail(x0, x1, y, z0, 0.5, 0.22);
      const y1 = ys[i + 1]; if (y1 === undefined) return;
      const a = i % 2 ? x1 - 0.1 : x0 + 0.1, b = i % 2 ? x0 + 0.1 : x1 - 0.1;
      for (const z of [z1 - 0.38, z1 - 0.06]) { rod(iron, [a, y, z], [b, y1, z], 0.02); rod(iron, [a, y + 0.42, z], [b, y1 + 0.42, z], 0.01); }
      for (let k = 1; k < 9; k++) slab(iron, a + (b - a) * k / 9 - 0.05, a + (b - a) * k / 9 + 0.05, y + (y1 - y) * k / 9 - 0.008, y + (y1 - y) * k / 9 + 0.008, z1 - 0.38, z1 - 0.06);
    });
  };
  stair(-15.95, -15.0, [2.98, 4.25, 5.5, 6.75, 8], 52.75, 53.4);
  // the gap: big old panes full of grey light, their bars, decks and a warm room low down
  for (const [x0, x1, y0, y1, m, c, q] of [[-14.95, -13.55, 5.15, 6.35, hazeHi, 3, [0.33, 0.7]], [-14.95, -13.55, 6.6, 7.9, hazeHi, 3, [0.4]], [-14.95, -14.35, 4.15, 4.95, haze, 2, [0.5]], [-14.25, -13.6, 4.15, 4.95, hazeHi, 2, [0.35]], [-13.3, -12.0, 5.25, 6.4, haze, 3, [0.3, 0.7]], [-13.3, -12.0, 6.65, 8, hazeHi, 3, [0.5]], [-13.3, -12.1, 4.1, 5.0, haze, 3, [0.4]]]) win(x0, x1, y0, y1, m, { cols: c, rows: q, z: B, sill: false });
  win(-14.98, -14.25, 3.12, 3.88, orange, { cols: 4, rows: [0.5], z: B, sill: false }); win(-13.2, -12.75, 3.2, 3.8, pale, { cols: 2, rows: [0.4], z: B, sill: false });
  for (const [x0, x1, y] of [[-14.98, -13.4, 5.02], [-13.35, -11.9, 4.02], [-14.98, -13.4, 6.47], [-13.35, -11.9, 5.16]]) { slab(soot, x0, x1, y - 0.07, y, B, 52.55); rail(x0, x1, y, 52.55, 0.4, 0.11); }
  cooler(-14.0, 3.4, B);
  // the next house: its pale side and front catch the same light
  slab(haze, -11.76, -11.72, 2.92, 11, B, F - 0.1);
  win(-11.5, -10.55, 4.25, 5.15, hazeHi, { cols: 3, rows: [0.35], z: F - 0.1 }); win(-11.5, -10.55, 5.75, 6.7, haze, { cols: 3, z: F - 0.1 }); win(-10.2, -9.2, 4.25, 5.15, haze, { cols: 3, z: F - 0.1 }); win(-10.2, -9.2, 5.75, 6.7, hazeHi, { cols: 3, z: F - 0.1 }); win(-11.4, -10.95, 3.15, 3.7, pale, { cols: 2, z: F - 0.1 }); win(-10.6, -9.4, 3.1, 3.75, tealDim, { cols: 4, z: F - 0.1 });
  for (const y of [4.05, 5.55, 7.05]) { slab(soot, -11.7, -8.7, y - 0.08, y, F - 0.1, 53.35); rail(-11.7, -8.7, y, 53.33, 0.45, 0.12); slab(iron, -11.72, -11.69, y + 0.43, y + 0.47, F - 0.1, 53.35); }
  slab(cloths[2], -11.7, -9.4, 5.02, 5.05, 52.8, 53.55).rotation.x = 0.22;

  // ---------- signs ----------
  const bloom = (x, y, z, w, h, color, opacity) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color, map: halo, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity })); m.position.set(x, y, z); group.add(m); };
  let n = 0;
  const sign = (text, x0, x1, y0, y1, z, fg, bg, { k = 1, halo: hc, ho = 0.2, wall = 0, ...how } = {}) => {
    const w = x1 - x0, h = y1 - y0, x = (x0 + x1) / 2, y = (y0 + y1) / 2;
    const mat = textMat(THREE, `neonStreet.sign${n++}`, Math.round(w * PX), Math.round(h * PX), parseInt(bg.slice(1), 16), true, lettering(text, fg, bg, how));
    mat.emissiveIntensity = k;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(x, y, z); group.add(m);
    slab(iron, x0 - 0.012, x1 + 0.012, y0 - 0.012, y1 + 0.012, z - 0.16, z - 0.006);
    if (wall) for (const q of [y0 + h * 0.12, y1 - h * 0.12]) { slab(iron, x - 0.02, x + 0.02, q - 0.02, q + 0.02, wall, z - 0.1); rod(iron, [x, q + 0.35, wall], [x, q, z - 0.1], 0.008); }
    if (hc !== undefined) bloom(x, y, z + 0.06, w * 1.5 + 0.9, h * 1.15 + 0.8, hc, ho);
  };
  // grocer: gilt characters on one long dark board, plain English beside them
  slab(soot, -21.62, -18.03, 2.2, 2.88, 52.3, 52.58);
  sign('廣發辦館', -21.5, -18.98, 2.25, 2.83, 52.6, '#b88434', '#0b0f0d', { k: 0.55 }); sign('KWONG FAT', -18.93, -18.06, 2.34, 2.72, 52.6, '#ffc860', '#0b0f0d', { k: 1.3, latin: true, pad: 0.02 });
  sign('明興金行', -25.4, -23.3, 2.25, 2.8, 52.6, '#ff9a4a', '#2a0b06', { k: 0.9 }); sign('KING SHING', -23.2, -21.75, 2.32, 2.72, 52.6, '#ffc070', '#3a0f08', { k: 1.2, latin: true, pad: 0.05 });
  // white blade of the grocer, hung from the first loggia post
  sign('廣發辦館', -19.7, -19.22, 3.62, 6.38, 53.6, '#28403c', '#dcfff4', { vertical: true, k: 0.95, shade: 0.12, halo: 0xa8ffe4, ho: 0.26, wall: F, pad: 0.07 });
  sign('KWONG FAT', -19.7, -19.22, 3.23, 3.6, 53.6, '#a8f4d8', '#0c3f34', { k: 0.8, latin: true, pad: 0.06 });
  // picture house: cream light box with bulbs along its lower edge, tubes down both sides of the door
  sign('星輝戲院', -18.0, -16.0, 2.3, 2.78, 52.97, '#5a3626', '#fff0d0', { k: 1.3, halo: 0xffb868, ho: 0.2, pad: 0.04 }); sign('CINEMA', -16.0, -14.85, 2.3, 2.78, 52.97, '#c08a60', '#fff0d0', { k: 1.3, latin: true, pad: 0.12 });
  slab(iron, -18.0, -14.85, 2.2, 2.3, 52.15, 52.96); for (let x = -17.96; x < -14.86; x += 0.115) slab(bulb, x, x + 0.045, 2.22, 2.262, 52.96, 52.99);
  bloom(-16.4, 2.2, 53.05, 4.2, 0.8, 0xff9a40, 0.22);
  for (const [x, a] of [[-18.27, 0.9], [-15.35, 1.0]]) { slab(tubes, x - 0.028, x + 0.028, a, 1.42, 52.68, 52.72); slab(tubes, x - 0.028, x + 0.028, 1.5, 2.12, 52.68, 52.72); slab(iron, x - 0.07, x + 0.07, 0, 2.2, 52.4, 52.67); }
  sign('明星', -16.85, -16.27, 1.92, 2.1, 52.7, '#ffb080', '#8a1208', { k: 0.9 });
  // red neon blade: bent tube round every stroke
  sign('星輝戲院', -15.13, -13.72, 3.02, 6.72, 53.6, '#ff8a5c', '#a01009', { vertical: true, tube: true, rail: true, k: 1.7, halo: 0xff2010, ho: 0.62, wall: B, pad: 0.13 });
  sign('CINEMA', -15.05, -13.78, 2.72, 3.0, 53.6, '#ffffff', '#3a0603', { k: 1.2, latin: true, pad: 0.06 });
  // hardware shop
  sign('日昌五金', -12.98, -12.44, 3.33, 5.72, 53.2, '#33443e', '#e6f6ee', { vertical: true, k: 1.0, shade: 0.12, halo: 0xd8fff0, ho: 0.1, wall: B, pad: 0.09 }); sign('WO KEE', -12.98, -12.44, 2.96, 3.27, 53.2, '#b8f0cc', '#0e3324', { k: 0.8, latin: true, pad: 0.08 });
  slab(soot, -13.3, -11.7, 2.12, 2.6, 52.3, 52.58); sign('和記五金', -13.2, -11.98, 2.17, 2.52, 52.6, '#a87430', '#0d0f0c', { k: 0.7 }); sign('WO KEE', -11.92, -11.7 + 0.45, 2.24, 2.48, 52.62, '#f0c878', '#0d0f0c', { k: 0.9, latin: true });
  sign('明珠冰室', -11.1, -9.4, 2.2, 2.62, 53.0, '#3a3c36', '#f8f4e2', { k: 1.15, halo: 0xfff0d0, ho: 0.15, pad: 0.05 });

  // ---------- ground floor ----------
  const mouth = glow(0x5a2e14, 0.4), cool = glow(0x16302f, 0.4), lit = glow(0xd8e8cc, 0.6), gilt = glow(0xffa858, 0.8);
  const canvas = std(0x10201f, { roughness: 0.9 });
  for (const [x0, x1, y] of [[-23.2, -21.75, 2.1], [-21.6, -18.45, 2.08], [-13.4, -11.3, 2.02], [-11.2, -9, 2.08]]) { const a = slab(canvas, x0, x1, y - 0.025, y + 0.025, 52.4, 53.5); a.rotation.x = 0.3; slab(canvas, x0, x1, y - 0.36, y - 0.17, 53.44, 53.46); for (let x = x0; x <= x1 + 0.01; x += (x1 - x0) / 4) rod(iron, [x, y - 0.19, 53.42], [x, y - 0.55, 52.4], 0.01); }
  for (const [x0, x1, m] of [[-23.1, -21.8, mouth], [-21.5, -20.1, cool], [-19.9, -18.55, cool], [-18.1, -15.5, mouth], [-14.8, -13.6, cool], [-13.3, -11.8, cool], [-11.1, -9.0, mouth]]) slab(m, x0, x1, 0.1, 1.95, B + 0.02, B + 0.05);
  for (const x of [-23.25, -21.65, -20.0, -18.45, -15.15, -13.45, -11.5, -8.8]) slab(wallB, x - 0.15, x + 0.15, 0, 2.2, B, 52.5);
  for (const [x, y] of [[-17.85, 1.7], [-15.58, 1.7]]) { const m = new THREE.Mesh(new THREE.CircleGeometry(0.15, 28), gilt); m.position.set(x, y, 52.5); parts.add(m); slab(iron, x - 0.05, x + 0.05, y - 0.15, y + 0.02, 52.5, 52.52); slab(soot, x - 0.19, x + 0.19, 0.2, 2.1, 52.3, 52.48); }
  slab(rust, -17.55, -15.85, 1.28, 1.34, 52.2, 52.5); slab(gilt, -17.4, -16.1, 1.36, 1.375, 52.46, 52.5); for (const x of [-17.3, -16.7, -16.1]) slab(rust, x - 0.03, x + 0.03, 0.1, 2.0, 52.2, 52.3); // ticket window and doors
  for (const [x0, x1, y, m] of [[-22.9, -22.2, 1.62, lit], [-21.2, -20.6, 1.58, teal], [-14.6, -13.9, 1.55, tealDim], [-13, -12.2, 1.55, orange], [-11, -9.2, 1.98, lit], [-10.9, -10.2, 1.6, orange], [-9.9, -9.3, 1.62, pale]]) slab(m, x0, x1, y, y + 0.06, 52.2, 52.24);
  for (let i = 0; i < 60; i++) { const x = -23 + rnd() * 14; if (x > -18.3 && x < -15.2) continue; const w = 0.08 + rnd() * 0.16, y = 0.15 + Math.floor(rnd() * 4) * 0.36; slab(cloths[i % 4], x, x + w, y, y + 0.1 + rnd() * 0.2, 52.2, 52.3 + rnd() * 0.3); } // goods on shelves and crates

  // ---------- people under umbrellas, kept as dark shapes by the lights behind them ----------
  const coats = [0x0d1414, 0x12161a, 0x171212, 0x0e1a17].map((c) => std(c)), silk = [0x0b1114, 0x11181b, 0x161a20, 0x0c1816].map((c) => std(c, { roughness: 1, metalness: 0, side: THREE.DoubleSide }));
  const dome = new THREE.SphereGeometry(0.4, 8, 5, 0, Math.PI * 2, 0, 1.0), ball = new THREE.SphereGeometry(0.1, 12, 9), trunk = new THREE.CylinderGeometry(0.1, 0.17, 1, 9), leg = new THREE.CylinderGeometry(0.06, 0.05, 1, 7);
  const put = (geo, mat, x, y, z, s = [1, 1, 1], ry = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(...s); m.rotation.y = ry; parts.add(m); };
  for (let i = 0; i < 16; i++) {
    const x = -20.6 + (i % 12) * 0.98 + (rnd() - 0.5) * 0.7, z = 52.9 + rnd() * 1.3, h = 1.3 + rnd() * 0.2, c = coats[Math.floor(rnd() * 4)];
    for (const s of [-1, 1]) put(leg, c, x + s * 0.075, 0.15 + 0.32, z + s * 0.09, [1, 0.64, 1]);
    put(trunk, c, x, 0.15 + h * 0.62, z, [1, h * 0.46, 0.75]); put(ball, c, x, 0.15 + h * 0.95, z, [0.9, 1.1, 1]);
    if (rnd() < 0.7) { put(dome, silk[Math.floor(rnd() * 4)], x + 0.06, 0.15 + h * 0.98 - 0.02, z, [1, 0.5, 1], rnd() * 3); rod(iron, [x + 0.1, 0.15 + h * 0.6, z + 0.1], [x + 0.06, 0.15 + h + 0.2, z], 0.007); }
  }

  // ---------- street lamp and wires ----------
  const LX = -17.5, LZ = 54, bronze = std(0x3a2414, { roughness: 0.45, metalness: 0.3, emissive: 0x2c1408, emissiveIntensity: 1 });
  pipe(bronze, LX, 0, 4.95, LZ, 0.032); pipe(bronze, LX, 0, 0.7, LZ, 0.06); rod(bronze, [LX, 4.45, LZ], [-15.95, 4.8, LZ], 0.014); rod(bronze, [LX, 4.9, LZ], [-16.6, 4.68, LZ], 0.008);
  slab(glow(0xd08038, 0.5), LX - 0.045, LX + 0.045, 4.02, 4.34, LZ + 0.03, LZ + 0.05);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.1, 20, 12), glow(0xffb050, 6)); head.scale.set(2.2, 0.62, 1); head.position.set(-15.75, 4.77, LZ); group.add(head);
  slab(bronze, -15.99, -15.5, 4.82, 4.86, LZ - 0.1, LZ + 0.1); bloom(-15.75, 4.77, LZ + 0.15, 1.7, 1.0, 0xff8a28, 0.7);
  for (const [a, b] of [[[-26, 5.3, 53.8], [-9, 5.75, 54.4]], [[-26, 6.4, 54.2], [-9, 5.6, 53.7]], [[-15.9, 5.9, 53.4], [-8.7, 5.0, 53.6]], [[-15.9, 5.2, 53.4], [-8.7, 5.7, 53.5]], [[-15.9, 4.6, 53.4], [-8.7, 4.5, 53.6]], [[-26, 4.5, 53.9], [-9, 4.15, 54.3]]]) { // each sags a little
    const mid = a.map((v, i) => (v + b[i]) / 2); mid[1] -= 0.1; rod(iron, a, mid, 0.006); rod(iron, mid, b, 0.006);
  }
  batchStatic(THREE, parts);
}
