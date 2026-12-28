// The film's cameras frame by frame, for the world's Blender file. Usage: node tools/world/cameras.mjs <living dir> <out.json>
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = path.resolve(process.argv[2]), load = (p) => import(pathToFileURL(path.join(ROOT, p)).href);
const [{ evalShot, frameCount, frameTime }, { loadTape, TapeReader }] = await Promise.all([load('camera/shot.js'), load('sim/tape.js')]);
const read = (p) => fs.readFileSync(path.join(ROOT, p)), bin = read('out/opening20.tape.bin');
const reader = new TapeReader(loadTape(JSON.parse(read('out/opening20.tape.json')), bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength)));
const r4 = (v) => +v.toFixed(4);
const cams = ['harbour', 'crossing', 'map', 'tram'].map((name) => {
  const shot = JSON.parse(read(`shots/opening_${name}.json`)), frames = [];
  for (let k = 0; k < frameCount(shot); k++) { const c = evalShot(shot, frameTime(shot, k), reader); frames.push([...c.pos, ...c.target, c.fov, c.dof?.focusDist ?? 0].map(r4)); }
  return { name, frame0: Math.round(shot.t0 * shot.fps), fps: shot.fps, fstop: shot.dof?.fstop ?? null, frames };
});
fs.writeFileSync(process.argv[3], JSON.stringify(cams));
console.log(cams.map((c) => `${c.name} ${c.frame0}+${c.frames.length}`).join(', '));
