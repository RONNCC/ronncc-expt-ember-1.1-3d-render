// lanes: the alley (x 36..40), the side street (x 54..74), both z -20..22, and the closed ends of every street at
// x -40 and x 80. Built from place-lanes-{kit,props,alley,side,ends}.js into one mesh per material (about 17 draw calls).
import { makeKit } from './place-lanes-kit.js';
import { makeProps } from './place-lanes-props.js';
import { buildAlley } from './place-lanes-alley.js';
import { buildSide } from './place-lanes-side.js';
import { buildEnds } from './place-lanes-ends.js';
import { buildApron, buildBore, buildSheds, buildTerrace } from './tunnel-walk.js';
import { WALKING, SHADED } from './walking.js';

export function buildDistrict(THREE, { seed = 1723 } = {}) {
  const group = new THREE.Group(); group.name = 'place.lanes';
  const K = makeKit(THREE, seed + 40), P = makeProps(K);
  buildAlley(K, P); K.poolGain = 0.7; buildSide(K, P); K.poolGain = 1.15; buildEnds(K, P);
  // on foot the walker is stopped short of the tunnel's one plane: past it there is no tunnel, only the open town under a black lid (cars still come through)
  if (WALKING) group.userData.shells = [[-40.5, -36.4, 26.4, 37.6], [-36.5, -34.4, 58.8, 62.4], [74.4, 76.5, 58.8, 62.4], ...K.shells]; // then: short of the tram sheds' one-plane views (tunnel-walk.js)
  K.flush(group, 'lanes'); if (WALKING) group.add(buildTerrace(THREE)); if (SHADED) group.add(buildBore(THREE, K.uT), buildApron(THREE), ...buildSheds(THREE));
  for (const l of K.lights) group.add(l);
  return {
    group,
    walkable: K.walkable(), // nothing new to walk on: alley, pavements and road ends are crossing.js's
    lanes: [], tramTrack: null, crosswalks: [], signals: [], spawns: { pedestrians: [], vehicles: [] },
    colliders: K.colliders, anchors: {}, locals: K.locals,
    update(t) { K.uT.value = t; },
  };
}
