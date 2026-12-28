// Clothes for the walk, 1960s: the figures of assets/people.glb with what gives a later decade away taken off or recoloured.
// Only the walking page calls this (skinned-peds.js, locals-people.js); the film and the tapes see the pack as it is.
//   hoodie  loses its rucksack and white trainers: a windcheater       pupil   carries a brown leather satchel instead of a nylon rucksack
//   elder   no steel zip down the padded waistcoat                     child   new: a pupil without a bag, cardigan and skirt in a colour of choice
import * as THREE from 'three';
import { closeNape } from '../actors/nape.js';

const kindAt = (uv, i) => Math.round(uv[2 * i] * 15.94);
// Rucksack, its straps and zips, by surface kind, colour and place (colours are linear). H: height of the figure.
const bag = { hoodie: (k, tint, r, g, b, y, z, H) => tint < 0.1 && y > 0.55 * H && (k === 6 || k === 3 || (k === 9 && z < 0)),
  pupil: (k, tint, r, g, b, y, z, H) => y > 0.57 * H && ((g > 2 * r && (k === 6 || k === 3)) || (k === 9 && z < 0)) };

function each(g, H, f) { // f(i, kind, tint, r, g, b, y, z)
  const uv = g.attributes.uv.array, P = g.attributes.position.array, c = g.userData.base;
  for (let i = 0; i < uv.length / 2; i++) f(i, kindAt(uv, i), uv[2 * i + 1], c[3 * i], c[3 * i + 1], c[3 * i + 2], P[3 * i + 1], P[3 * i + 2]);
}
function without(g, H, test) { // the same buffers, an index that leaves some triangles out
  const drop = new Set(); each(g, H, (i, ...a) => { if (test(...a, H)) drop.add(i); });
  const out = new THREE.BufferGeometry(), idx = g.index.array, keep = [];
  for (let i = 0; i < idx.length; i += 3) if (!(drop.has(idx[i]) && drop.has(idx[i + 1]) && drop.has(idx[i + 2]))) keep.push(idx[i], idx[i + 1], idx[i + 2]);
  for (const k of Object.keys(g.attributes)) out.setAttribute(k, g.attributes[k]);
  out.setIndex(new THREE.BufferAttribute(Uint16Array.from(keep), 1)); out.boundingSphere = g.boundingSphere;
  out.userData.base = g.userData.base.slice(); out.userData.faces = g.userData.faces; return out;
}

// The open neck of the pupil's cardigan shows its dark inside: a white shirt front, sewn to the chest.
function shirtFront(g, chest) {
  const rows = [[1.093, 0.050, 0.060], [1.066, 0.046, 0.082], [1.036, 0.036, 0.088], [1.006, 0.022, 0.094], [0.985, 0.012, 0.094]], n = g.attributes.position.count, out = new THREE.BufferGeometry();
  const P = [], N = [], U = [], S = [], W = [], C = [], T = [];
  rows.forEach(([y, w, z], i) => { for (let j = 0; j < 5; j++) { const u = j / 2 - 1; P.push(u * w, y, z - 0.018 * u * u * (w / 0.05)); N.push(0.4 * u, 0.25, 0.88); U.push(3 / 15.94, 0); S.push(chest, 0, 0, 0); W.push(1, 0, 0, 0); C.push(0.72, 0.72, 0.74);
    if (i && j) { const d = n + i * 5 + j, a = d - 6, b = d - 5, c = d - 1; T.push(a, c, b, b, c, d); } } });
  for (const [k, more, size] of [['position', P, 3], ['normal', N, 3], ['uv', U, 2], ['skinIndex', S, 4], ['skinWeight', W, 4]]) { const old = g.attributes[k].array, arr = new old.constructor(old.length + more.length); arr.set(old); arr.set(more, old.length); out.setAttribute(k, new THREE.BufferAttribute(arr, size)); }
  out.setIndex(new THREE.BufferAttribute(Uint16Array.from([...g.index.array, ...T]), 1)); out.boundingSphere = g.boundingSphere;
  const pad = (a, k) => { const o = new Float32Array(a.length + rows.length * 5 * k); o.set(a); return o; }; // no hair card, and still while the face changes
  out.setAttribute('uv1', new THREE.BufferAttribute(pad(g.attributes.uv1.array, 2), 2)); out.userData.faces = (g.userData.faces ?? []).map((a) => pad(a, 3));
  out.userData.base = Float32Array.from([...g.userData.base, ...C]); return out;
}

export function periodClothes(pack) {
  if (pack.looks.child) return pack; // done
  pack.looks.child = { ...pack.looks.pupil, name: 'child' };
  for (let h = 0; h < (pack.looks.pupil.hairs ?? 0); h++) pack.geo[`child_h${h}`] = pack.geo[`pupil_h${h}`];
  for (const lod of ['near', 'far']) {
    pack.geo[`pupil_${lod}`] = shirtFront(pack.geo[`pupil_${lod}`], pack.index.chest);
    const H = pack.looks.pupil.height, child = without(pack.geo[`pupil_${lod}`], H, bag.pupil), uv = child.attributes.uv.array.slice(), c = child.userData.base;
    each(child, H, (i, k, tint, r, g, b) => { // navy wool and navy pleats take a colour
      if (!(b > 1.8 * r && b < 0.12 && g < 2 * r && (k === 3 || k === 4 || k === 11))) return;
      const f = Math.min(1, b / 0.056) * 0.85; c.fill(f, 3 * i, 3 * i + 3); uv[2 * i + 1] = k === 3 ? 0.5 : 1;
    });
    child.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); pack.geo[`child_${lod}`] = child;
    const pupil = pack.geo[`pupil_${lod}`], p = pupil.userData.base;
    each(pupil, H, (i, k, tint, r, g, b, y, z) => { if (bag.pupil(k, tint, r, g, b, y, z, H)) { const s = k === 9 ? 0.5 : Math.min(1, g / 0.073); p[3 * i] = 0.13 * s; p[3 * i + 1] = 0.052 * s; p[3 * i + 2] = 0.02 * s; } });
    const h = pack.geo[`hoodie_${lod}`] = without(pack.geo[`hoodie_${lod}`], pack.looks.hoodie.height, bag.hoodie), hc = h.userData.base;
    each(h, 0, (i, k, tint, r, g, b, y) => { if (y < 0.12 && tint < 0.1 && r > 0.3 && k !== 0) hc.set([0.035, 0.026, 0.02], 3 * i); });
    const e = pack.geo[`elder_${lod}`], ec = e.userData.base, eu = e.attributes.uv.array;
    each(e, 0, (i, k, tint, r, g, b, y, z) => { if (k === 9 && z > 0 && r < 0.2) { ec.fill(0.6, 3 * i, 3 * i + 3); eu[2 * i + 1] = 1; eu[2 * i] = 10 / 15.94; } });
  }
  if (!pack.draped) for (const [n, g] of Object.entries(pack.geo)) { const look = n.replace(/_(near|far)$/, ''); pack.geo[n] = closeNape(THREE, g, { ...pack.looks[look], name: look }, pack.index); }
  return pack;
}
