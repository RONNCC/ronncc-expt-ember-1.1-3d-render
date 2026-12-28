// mergeDistricts(THREE, ...districts): compose districts authored in shared world coordinates (see MERGE.md).
export function mergeDistricts(THREE, ...districts) {
  const group = new THREE.Group(); group.name = 'world';
  const uniq = (key, items) => {
    const seen = new Set();
    for (const it of items) { if (seen.has(it.id)) throw new Error(`mergeDistricts: duplicate ${key} id ${it.id}`); seen.add(it.id); }
    return items;
  };
  let nv = 0, ni = 0;
  for (const d of districts) { nv += d.walkable.positions.length; ni += d.walkable.indices.length; }
  const positions = new Float32Array(nv), indices = new Uint32Array(ni);
  let pv = 0, pi = 0;
  const anchors = {}, tracks = [];
  for (const d of districts) {
    if (d.group) group.add(d.group);
    positions.set(d.walkable.positions, pv);
    const off = pv / 3;
    for (let k = 0; k < d.walkable.indices.length; k++) indices[pi + k] = d.walkable.indices[k] + off;
    pv += d.walkable.positions.length; pi += d.walkable.indices.length;
    if (d.tramTrack) tracks.push(d.tramTrack);
    for (const [k, v] of Object.entries(d.anchors ?? {})) {
      if (k in anchors && JSON.stringify(anchors[k]) !== JSON.stringify(v)) throw new Error(`mergeDistricts: anchor ${k} conflicts`);
      anchors[k] = v;
    }
  }
  if (tracks.length > 1) throw new Error('mergeDistricts: more than one tramTrack');
  const all = (f) => districts.flatMap(d => d[f] ?? []);
  const updates = districts.map(d => d.update).filter(Boolean);
  return {
    group,
    walkable: { positions, indices },
    lanes: uniq('lane', all('lanes')),
    tramTrack: tracks[0] ?? null,
    crosswalks: uniq('crosswalk', all('crosswalks')),
    signals: uniq('signal', all('signals')),
    spawns: {
      pedestrians: districts.flatMap(d => d.spawns?.pedestrians ?? []),
      vehicles: districts.flatMap(d => d.spawns?.vehicles ?? []),
    },
    colliders: all('colliders'),
    anchors,
    locals: all('locals'), // people with a fixed job or pastime (district/locals.js), never part of the sim or the tape
    update: (t) => { for (const u of updates) u(t); },
  };
}
