// tramstreet: the tram street, its stop and the day row: z 52..80, x -40..80, and the south half of the plaza.

export function buildDistrict(THREE, { seed = 1723 } = {}) {
  const group = new THREE.Group(); group.name = 'place.tramstreet';
  return {
    group,
    walkable: { positions: new Float32Array(0), indices: new Uint32Array(0) },
    lanes: [], tramTrack: null, crosswalks: [], signals: [], spawns: { pedestrians: [], vehicles: [] },
    colliders: [], anchors: {}, locals: [],
  };
}
