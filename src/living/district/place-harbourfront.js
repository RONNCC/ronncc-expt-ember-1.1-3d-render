// harbourfront: the waterfront: z -34..-10, x -40..80, and the near pier.

export function buildDistrict(THREE, { seed = 1723 } = {}) {
  const group = new THREE.Group(); group.name = 'place.harbourfront';
  return {
    group,
    walkable: { positions: new Float32Array(0), indices: new Uint32Array(0) },
    lanes: [], tramTrack: null, crosswalks: [], signals: [], spawns: { pedestrians: [], vehicles: [] },
    colliders: [], anchors: {}, locals: [],
  };
}
