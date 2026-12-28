// What hangs over the zebra and is only seen as light on the wet road by a camera looking down: a lightbox sign on
// brackets from the north block, and the cool tube bar of a tall junction mast on the south kerb.
// OVERHEAD: what they throw down, as bars {p, n, r, t: half length along x and z, e: rgb radiance x m2}. Like the lamp globes, the boxes themselves
// glow softly so that they do not burn out in the picture.
const AMBER = [1, 0.52, 0.14], PINK = [1, 0.17, 0.12], COOL = [0.36, 0.76, 1];
const down = (x, y, z, r, half, c, k) => ({ p: [x, y, z], n: [0, -1, 0], r, t: [half, 0], e: c.map((v) => v * k) });
export const OVERHEAD = [down(19.7, 8, 25.4, 0.7, 1.5, AMBER, 70), down(16.8, 8, 25.1, 0.6, 0.2, PINK, 48), down(17.9, 12.5, 33.2, 0.5, 0.3, COOL, 42)];

export function buildOverhead(THREE) {
  const group = new THREE.Group(); group.name = 'overhead';
  const std = (name, color, o) => new THREE.MeshStandardMaterial({ name, color, roughness: 0.7, ...o });
  const glow = (name, c, k) => std(name, 0x201c18, { emissive: new THREE.Color(...c), emissiveIntensity: k });
  const box = (mat, x, y, z, w, h, d) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); group.add(m); return m; };
  const iron = std('overhead.iron', 0x1a2022, { metalness: 0.4 }), amber = glow('overhead.amber', AMBER, 1.2), pink = glow('overhead.pink', PINK, 1.2), cool = glow('overhead.cool', COOL, 1.6);
  // sign: a red end panel and two amber ones, on two brackets with stays from the wall at z 22
  box(pink, 16.8, 8.65, 25.3, 1.2, 1.3, 0.8);
  for (const x of [18.6, 20.7]) box(amber, x, 8.65, 25.3, 2, 1.3, 0.8);
  for (const y of [8.02, 9.34]) box(iron, 19, y + 0.02, 25.3, 5.6, 0.06, 0.12);
  for (const x of [17.4, 20.9]) { box(iron, x, 9.5, 23.7, 0.09, 0.09, 3.4); box(iron, x, 8.2, 23.4, 0.05, 0.05, 2.9); }
  // mast on the kerb beside the zebra, its arm along the road and the tubes under it
  box(iron, 20.7, 6.4, 38.25, 0.2, 12.8, 0.2);
  box(iron, 20.7, 12.75, 35.7, 0.1, 0.1, 5.2);
  box(iron, 19.15, 12.66, 33.2, 3.2, 0.12, 0.5); // no nearer to x 17: there the crossing's camera, 29 m up, has it in shot
  for (const z of [33.05, 33.35]) box(cool, 18.1, 12.55, z, 1, 0.08, 0.1);
  group.children.slice(-4).forEach((m) => { m.name = 'overhead.arm'; }); // a film camera above it looks past it: wet-ground.js
  return group;
}
