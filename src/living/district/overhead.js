// What hangs over the zebra and is only seen as light on the wet road by a camera looking down: a lightbox sign on
// brackets from the north block, and the cool tube bar of a tall junction mast on the south kerb.
// OVERHEAD: what they throw down, as bars {p, n, r, t: half length along x and z, e: rgb radiance x m2}. Like the lamp globes, the boxes themselves
// glow softly so that they do not burn out in the picture.
import { WALKING } from './walking.js';

const AMBER = [1, 0.52, 0.14], PINK = [1, 0.17, 0.12], COOL = WALKING ? [0.36, 0.76, 1] : [0.25, 0.67, 1];
const down = (x, y, z, r, half, c, k) => ({ p: [x, y, z], n: [0, -1, 0], r, t: [half, 0], e: c.map((v) => v * k) });
// Places measured in the reference film: seen from 18, 22 and 27 m up its two bright patches lie where a warm sign 8 m up at z 27 and the pale strip of
// lit cloud between the roofs, 40 m up over the middle of the road, have their mirror images. On foot the strip would be in every puddle: there it is a tube bar.
export const OVERHEAD = WALKING ? [down(19.7, 8, 25.4, 0.7, 1.5, AMBER, 48), down(16.8, 8, 25.1, 0.6, 0.2, PINK, 34), down(16.9, 12.5, 33.1, 0.9, 0.9, COOL, 28)]
  : [down(16.9, 8, 26.9, 0.4, 2.6, [1, 0.45, 0.09], 48), down(15.8, 8, 25.1, 0.4, 1.4, [1, 0.24, 0.24], 12), down(20.4, 8, 26.6, 0.45, 1.1, [1, 0.3, 0.33], 34), down(15.5, 40, 35.9, 0.75, 4.5, COOL, 400)];

export function buildOverhead(THREE) {
  const group = new THREE.Group(); group.name = 'overhead';
  const std = (name, color, o) => new THREE.MeshStandardMaterial({ name, color, roughness: 0.7, ...o });
  const glow = (name, c, k) => std(name, 0x201c18, { emissive: new THREE.Color(...c), emissiveIntensity: k });
  const box = (mat, x, y, z, w, h, d) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); group.add(m); return m; };
  // on foot one stands under it: a painted box with characters on both faces, lit from inside, a dark tray below and a frame round it
  const face = (paper, ink, chars) => {
    if (typeof document === 'undefined') return null; const cv = document.createElement('canvas'), H = 160, W = H * chars.length * 0.95; cv.width = W; cv.height = H; const c = cv.getContext('2d');
    c.fillStyle = paper; c.fillRect(0, 0, W, H); const g = c.createLinearGradient(0, 0, 0, H); for (const [a, k] of [[0, 0.62], [0.25, 0], [0.5, 0.2], [0.75, 0], [1, 0.7]]) g.addColorStop(a, `rgba(14,9,5,${k})`); c.fillStyle = g; c.fillRect(0, 0, W, H); // two tubes behind old plastic
    c.strokeStyle = ink; c.lineWidth = 5; c.strokeRect(9, 9, W - 18, H - 18); c.fillStyle = ink; c.font = `700 ${H * 0.68}px "WingKeeSign","Noto Sans CJK HK","Noto Sans CJK TC","PingFang TC",sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
    [...chars].forEach((ch, i) => c.fillText(ch, W * (i + 0.5) / chars.length, H * 0.53)); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  };
  const sign = (name, paper, ink, chars, side, x, w) => { const lit = new THREE.MeshStandardMaterial({ name, color: 0x201c18, emissive: 0xffffff, emissiveMap: face(paper, ink, chars), emissiveIntensity: 0.55, roughness: 0.6 }); box([side, side, side, side, lit, lit], x, 8.65, Z, w, 1.3, 0.8); };
  const Z = WALKING ? 25.3 : 26.7;
  const iron = std('overhead.iron', 0x1a2022, { metalness: 0.4 }), amber = glow('overhead.amber', AMBER, 1.2), pink = glow('overhead.pink', PINK, 1.2), cool = glow('overhead.cool', COOL, 1.6);
  // sign: a red end panel and two amber ones, on two brackets with stays from the wall at z 22; the film's stands 1.4 m further out
  if (WALKING) {
    sign('overhead.sign.red', '#c23a28', '#ffe9c4', '茶', iron, 16.8, 1.2); sign('overhead.sign.amber', '#e79a3c', '#4a120a', '海景酒樓', iron, 19.65, 4.1);
    for (const x of [16.18, 17.5, 21.72]) for (const z of [24.88, 25.72]) box(iron, x, 8.65, z, 0.08, 1.36, 0.06);
    for (const y of [8.02, 9.28]) for (const z of [24.88, 25.72]) box(iron, 18.95, y, z, 5.6, 0.07, 0.06);
  } else { box(pink, 20.4, 8.65, Z, 2, 1.3, 0.8); for (const x of [16.1, 18.3]) box(amber, x, 8.65, Z, 2.1, 1.3, 0.8); }
  const end = WALKING ? 16.2 : 15; // the bar and the brackets reach as far as the panels
  for (const y of [8.02, 9.34]) box(iron, (end + 21.8) / 2, y + 0.02, Z, 21.8 - end, 0.06, 0.12);
  for (const x of [end + 1.2, 20.9]) { box(iron, x, 9.5, Z / 2 + 11.05, 0.09, 0.09, Z - 21.9); box(iron, x, 8.2, Z / 2 + 10.75, 0.05, 0.05, Z - 22.4); }
  // mast on the kerb beside the zebra, its arm along the road and the tubes under it
  box(iron, 20.7, 6.4, 38.25, 0.2, 12.8, 0.2);
  box(iron, 20.7, 12.75, 35.7, 0.1, 0.1, 5.2);
  box(iron, 18.65, 12.66, 33.1, 4.2, 0.12, 0.5); // the crossing's camera, 29 m up, would have it in shot: see below
  for (const z of [32.95, 33.25]) box(cool, 17.1, 12.55, z, 1, 0.08, 0.1);
  group.children.slice(-4).forEach((m) => { m.name = 'overhead.arm'; }); // a film camera above it looks past it: wet-ground.js
  return group;
}
