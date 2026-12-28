// Fewer draw calls for the walk: merge the meshes under `group` that never move relative to it and look the same.
// The film export and the tapes never call this. Leaves alone: instanced and skinned meshes, names in `keep`, anything
// with its own draw hook or a userData.moving ancestor, and materials nobody shares.
const PROPS = ['type', 'transparent', 'opacity', 'side', 'blending', 'depthWrite', 'depthTest', 'roughness', 'metalness', 'emissiveIntensity', 'vertexColors',
  'flatShading', 'alphaTest', 'polygonOffset', 'polygonOffsetFactor', 'polygonOffsetUnits', 'fog', 'toneMapped', 'envMapIntensity', 'bumpScale', 'lightMapIntensity', 'transmission', 'clearcoat'];
const MAPS = ['map', 'emissiveMap', 'alphaMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'bumpMap', 'envMap', 'lightMap', 'aoMap'];
const plain = (m) => !Object.hasOwn(m, 'onBeforeCompile') && !m.isShaderMaterial;

export function batchStatic(THREE, group, { keep = () => false, cell = 60 } = {}) {
  group.updateMatrixWorld(true);
  const inv = group.matrixWorld.clone().invert(), sets = new Map(), ids = new Map(), gone = [];
  const look = (m) => {
    if (!plain(m)) return m.uuid;
    if (!ids.has(m)) ids.set(m, [...PROPS.map((k) => m[k]), m.color?.getHex(), m.emissive?.getHex(), ...MAPS.map((k) => m[k]?.uuid)].join());
    return ids.get(m);
  };
  const visit = (o) => {
    if (!o.visible || o.userData.moving || keep(o)) return;
    if (o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && !Array.isArray(o.material) && !Object.hasOwn(o, 'onBeforeRender') && !o.geometry.morphAttributes.position && !o.children.length
      && o.geometry.drawRange.start === 0 && o.geometry.drawRange.count === Infinity && !Object.values(o.geometry.attributes).some((a) => a.isInterleavedBufferAttribute || a.normalized || !(a.array instanceof Float32Array))) {
      const g = o.geometry, local = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld), e = local.elements;
      if (!g.boundingSphere) g.computeBoundingSphere();
      const c = g.boundingSphere.center.clone().applyMatrix4(local);
      const key = [look(o.material), Object.keys(g.attributes).sort().map((k) => k + g.attributes[k].itemSize), o.renderOrder, o.castShadow, o.receiveShadow, o.layers.mask, Math.floor(c.x / cell), Math.floor(c.z / cell)].join('|');
      if (!sets.has(key)) sets.set(key, []);
      sets.get(key).push([o, local, local.determinant() < 0]);
      return;
    }
    for (const k of o.children) visit(k);
  };
  for (const k of [...group.children]) visit(k);
  let saved = 0;
  for (const list of sets.values()) {
    if (list.length < 2) continue;
    const first = list[0][0], names = Object.keys(first.geometry.attributes);
    let nv = 0, ni = 0;
    for (const [o] of list) { nv += o.geometry.attributes.position.count; ni += o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count; }
    const out = new THREE.BufferGeometry(), index = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni), arrays = {};
    for (const n of names) arrays[n] = new Float32Array(nv * first.geometry.attributes[n].itemSize);
    const v = new THREE.Vector3(), nm = new THREE.Matrix3(); let av = 0, ai = 0;
    for (const [o, m, flip] of list) {
      const g = o.geometry, count = g.attributes.position.count; nm.getNormalMatrix(m);
      for (const n of names) {
        const a = g.attributes[n], s = a.itemSize, to = arrays[n];
        if (n === 'position' || n === 'normal') for (let i = 0; i < count; i++) { v.fromBufferAttribute(a, i); if (n === 'position') v.applyMatrix4(m); else v.applyMatrix3(nm).normalize(); to[(av + i) * 3] = v.x; to[(av + i) * 3 + 1] = v.y; to[(av + i) * 3 + 2] = v.z; }
        else to.set(a.array.subarray(0, count * s), av * s);
      }
      const k = g.index ? g.index.count : count;
      for (let i = 0; i < k; i += 3) for (let j = 0; j < 3; j++) { const q = i + (flip ? 2 - j : j); index[ai + i + j] = av + (g.index ? g.index.getX(q) : q); }
      av += count; ai += k; gone.push(o);
    }
    for (const n of names) out.setAttribute(n, new THREE.BufferAttribute(arrays[n], first.geometry.attributes[n].itemSize));
    out.setIndex(new THREE.BufferAttribute(index, 1));
    const mesh = new THREE.Mesh(out, first.material);
    mesh.name = first.name; mesh.renderOrder = first.renderOrder; mesh.castShadow = first.castShadow; mesh.receiveShadow = first.receiveShadow; mesh.layers.mask = first.layers.mask;
    mesh.matrixAutoUpdate = false; group.add(mesh); saved += list.length - 1;
  }
  for (const o of gone) o.removeFromParent();
  return saved;
}
