// Locals: people with a job or pastime at a fixed spot (sitting, cooking, fishing, chatting), posed in closed form of t.
// createLocals(THREE, list) -> { group, update(t) }
// list: [{ pos: [x, y, z], yaw, act, look?, seat?, path?, phase? }]
//   pos   feet on the ground (seat height comes from `seat`, metres above pos.y, default 0.45)
//   yaw   radians, 0 faces +z, PI/2 faces +x (same as rotation.y)
//   act   one of ACTS

export const ACTS = ['stand', 'talk', 'phone', 'smoke', 'sit', 'sit_talk', 'sit_read', 'eat', 'cook', 'serve', 'sweep', 'fish', 'lean', 'crouch',
  'mend', 'play_board', 'carry', 'push_cart', 'stroll', 'umbrella', 'taichi', 'wave'];

export function createLocals(THREE, list) {
  const group = new THREE.Group(); group.name = 'locals';
  return { group, update() {} };
}
