// Test place: one person per act on the empty day-row pavement, to look at them close up. Loaded only with ?locals=row (district/places.js).
export function buildDistrict(THREE) {
  const group = new THREE.Group(); group.name = 'locals_row';
  const Y = 0.15, wood = new THREE.MeshStandardMaterial({ color: 0x5c4530, roughness: 0.8 }), dark = new THREE.MeshStandardMaterial({ color: 0x3a4246, roughness: 0.6 }), pale = new THREE.MeshStandardMaterial({ color: 0x8a8a7c, roughness: 0.7 });
  const box = (m, x, y, z, a, b, c) => { const o = new THREE.Mesh(new THREE.BoxGeometry(a, b, c), m); o.position.set(x, Y + y, z); group.add(o); };
  const locals = [], N = Math.PI, at = (i, row) => [-28.5 + i * 2.8, Y, row ? 73.2 : 69.2];
  const put = (i, row, act, o = {}) => { const pos = at(i, row); locals.push({ pos, yaw: N, act, phase: i * 3.1 + row * 7, ...o }); return pos; };
  const ahead = (p, d) => p[2] - d; // everybody faces north, to the street
  put(0, 0, 'stand', { look: { sex: 'm', wear: 'jacket' } });
  let p = put(1, 0, 'talk', { yaw: N - 0.9, look: { wear: 'dress' } }); locals.push({ pos: [p[0] + 1.0, Y, p[2] - 0.35], yaw: N + 1.3, act: 'talk', look: { sex: 'm', headwear: 'cap' } });
  put(3, 0, 'phone'); put(4, 0, 'smoke', { look: { sex: 'm', wear: 'singlet' } });
  put(5, 0, 'sit', { stool: true, look: { sex: 'm' } }); p = put(6, 0, 'sit_talk', { stool: true, yaw: N + 0.5, look: { wear: 'dress' } }); locals.push({ pos: [p[0] - 1.1, Y, p[2] - 0.5], yaw: N - 1.1, act: 'sit_talk', stool: true, look: { sex: 'm', wear: 'jacket' } });
  put(7, 0, 'sit_read', { stool: true }); p = put(8, 0, 'eat', { stool: true, look: { sex: 'm', wear: 'singlet' } }); box(wood, p[0], 0.7, ahead(p, 0.75), 0.8, 0.04, 0.6); box(dark, p[0], 0.35, ahead(p, 0.75), 0.08, 0.7, 0.08);
  p = put(9, 0, 'play_board', { stool: true }); box(pale, p[0], 0.73, ahead(p, 0.62), 0.6, 0.04, 0.5); box(dark, p[0], 0.36, ahead(p, 0.62), 0.08, 0.7, 0.08);
  p = put(0, 1, 'cook'); box(dark, p[0], 0.41, ahead(p, 0.56), 0.8, 0.82, 0.55);
  p = put(1, 1, 'serve'); box(wood, p[0], 0.49, ahead(p, 0.62), 1.3, 0.98, 0.45);
  p = put(6, 1, 'choose', { table: 0.85, look: { sex: 'f' } }); box(wood, p[0], 0.42, ahead(p, 0.62), 1.2, 0.84, 0.5);
  put(2, 1, 'sweep', { look: { sex: 'f' } }); put(3, 1, 'fish');
  p = put(4, 1, 'lean', { look: { sex: 'm' } }); box(dark, p[0], 1.03, ahead(p, 0.42), 1.8, 0.04, 0.06); for (const s of [-1, 1]) box(dark, p[0] + s * 0.85, 0.5, ahead(p, 0.42), 0.05, 1.0, 0.05);
  put(5, 1, 'crouch'); locals.push({ pos: [at(5, 1)[0] + 1.3, Y, 73], yaw: N + 0.3, act: 'crouch', look: { h: 0.7 } });
  put(7, 1, 'mend', { stool: true, look: { sex: 'm' } }); put(8, 1, 'umbrella', { look: { wear: 'dress' } }); put(9, 1, 'taichi'); locals.push({ pos: [-0.8, Y, 73.2], yaw: N, act: 'wave', look: { h: 0.72 } });
  p = put(-1.2, 1, 'draw', { stool: true, seat: 0.5, table: 0.8, look: { h: 0.76 } }); box(wood, p[0], 0.78, ahead(p, 0.6), 1.0, 0.04, 0.7); box(pale, p[0], 0.803, ahead(p, 0.58), 0.6, 0.004, 0.4);
  locals.push({ pos: [-28, Y, 75.3], yaw: 0, act: 'carry', load: 'pole', path: [[-28.5, 75.3], [-21, 75.3]] }, { pos: [-24, Y, 71.2], yaw: 0, act: 'carry', load: 'box', path: [[-28.5, 71.3], [-21, 71.3]] },
    { pos: [-19, Y, 75.3], yaw: 0, act: 'push_cart', path: [[-18.5, 75.3], [-11.5, 75.3]] }, { pos: [-9, Y, 75.3], yaw: 0, act: 'stroll', path: [[-8.5, 75.3], [-1, 75.3]] }, { pos: [-9, Y, 71.2], yaw: 0, act: 'stroll', look: { wear: 'dress', umbrella: 0x33464f }, path: [[-8.5, 71.2], [-1, 71.2]] });
  return { group, walkable: { positions: new Float32Array(0), indices: new Uint32Array(0) }, lanes: [], tramTrack: null, crosswalks: [], signals: [], spawns: { pedestrians: [], vehicles: [] }, colliders: [], anchors: {}, locals };
}
