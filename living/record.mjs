// node record.mjs [--seed N] [--seconds S] [--fps F] [--out base] [--actors dir]
import { mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createSim, initPhysics } from './sim/core.js';
import { record, saveTape, tapeHash } from './sim/tape.js';
import { loadSystems } from './systems.js';

export async function buildDistrictSafe(seed) {
  try {
    const THREE = await import('three');
    const crossing = await import('./district/crossing.js');
    const harbour = await import('./district/harbour.js');
    const { mergeDistricts } = await import('./district/merge.js');
    const district = mergeDistricts(THREE, crossing.buildDistrict(THREE, { seed }), harbour.buildDistrict(THREE, { seed }));
    try { const { buildNavMesh } = await import('./district/navmesh.js'); district.navmesh = await buildNavMesh(district.walkable); }
    catch (e) { if (e.code !== 'ERR_MODULE_NOT_FOUND') throw e; }
    return district;
  } catch (e) { if (e.code === 'ERR_MODULE_NOT_FOUND') return null; throw e; }
}

export async function run({ seed = 1723, seconds = 60, fps = 30, out = 'out/m1', actors } = {}) {
  await initPhysics();
  const district = await buildDistrictSafe(seed);
  const sim = createSim({ seed, district });
  for (const s of await loadSystems(actors)) sim.register(s);
  const tape = await record(sim, { fps, seconds });
  const base = resolve(out);
  await mkdir(dirname(base), { recursive: true });
  await saveTape(tape, base);
  return { tape, hash: await tapeHash(tape), base };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
  const actorsDir = arg('actors');
  const r = await run({ seed: +arg('seed', 1723), seconds: +arg('seconds', 60), fps: +arg('fps', 30), out: arg('out', 'out/m1'),
    actors: actorsDir ? pathToFileURL(resolve(actorsDir) + '/') : undefined });
  console.log(`tape ${r.base} frames=${r.tape.meta.frames} actors=${r.tape.meta.ids.length} sha256=${r.hash}`);
}
