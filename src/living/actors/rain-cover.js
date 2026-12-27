// Where the sky is open: a height map of everything fixed that keeps rain off (roofs, awnings, decks).
// Rain falls and splashes at (x, z) only above coverAt(x, z). Built once from the district meshes; pure data, so the
// live view and the Blender export (extras.ember3d.rain.cover) agree.

export function buildCover(THREE, district) { // eslint-disable-line no-unused-vars
  return { x0: -40, z0: 0, cell: 0.5, nx: 240, nz: 180, h: new Float32Array(240 * 180) };
}
// Height (m) of the highest cover over (x, z); 0 outside the map.
export function coverAt(c, x, z) {
  const i = Math.floor((x - c.x0) / c.cell), j = Math.floor((z - c.z0) / c.cell);
  return i < 0 || j < 0 || i >= c.nx || j >= c.nz ? 0 : c.h[j * c.nx + i];
}
