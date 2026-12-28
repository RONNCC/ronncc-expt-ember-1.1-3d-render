// The walkable world exactly as player.js merges it, in node, with solids attached. Used by the audit and the walk tests.
import * as THREE from 'three';
import { mergeDistricts } from '../district/merge.js';
import { PLACES } from '../district/places.js';
import { solidsFor } from '../camera/solids.js';

export async function buildWorld({ names = true, seed = 1723, places = true } = {}) {
  const mods = await Promise.all(['crossing', 'harbour', 'far', 'streetlights', 'sky', 'neon-street'].map((n) => import(`../district/${n}.js`)));
  const district = mergeDistricts(THREE, ...[...mods, ...(places ? PLACES : [])].map((m) => m.buildDistrict(THREE, { seed })));
  const t = performance.now();
  district.solids = solidsFor(district, { names });
  return { THREE, district, buildMs: performance.now() - t };
}
