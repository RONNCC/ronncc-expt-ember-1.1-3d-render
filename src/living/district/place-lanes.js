// lanes: the alley (x 36..40), the side street (x 54..74), both z -20..22, and the closed ends of every street at x -40 and x 80.

export function buildDistrict(THREE, { seed = 1723 } = {}) {
  const group = new THREE.Group(); group.name = 'place.lanes';
  return {
    group,
    walkable: { positions: new Float32Array(0), indices: new Uint32Array(0) },
    lanes: [], tramTrack: null, crosswalks: [], signals: [], spawns: { pedestrians: [], vehicles: [] },
    colliders: [], anchors: {}, locals: [],
  };
}
