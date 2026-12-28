// Used in node by qa/walk-cost.mjs and in the real page by qa/walk-look.mjs.
// What three.js would draw: visible, on, and in the frustum of `cam`. Grouped by the names from the top of the scene down.
const label = (o) => { const p = []; for (let q = o; q.parent; q = q.parent) p.unshift(q.name || q.type); if (p[0] === 'world') p.shift(); return p.slice(0, 2).join('/'); };
export function count(THREE, scene, cam, { shadow = false } = {}) {
  const fr = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)), by = new Map(), all = { n: 0, tris: 0, by };
  const visit = (o) => {
    if (!o.visible) return;
    if (o.isMesh || o.isSprite || o.isPoints || o.isLine) {
      if (shadow) o.onBeforeShadow();
      const mats = [].concat(o.material), ok = !shadow || (o.castShadow && !o.isSprite);
      if (ok && (!o.frustumCulled || (o.isSprite ? fr.intersectsSprite(o) : fr.intersectsObject(o))) && mats.some((m) => m.visible) && !(o.isInstancedMesh && !o.count)) {
        const g = o.geometry, k = Math.min(g.index ? g.index.count : g.attributes.position.count, g.drawRange.count) / 3 * (o.isInstancedMesh ? o.count : g.isInstancedBufferGeometry ? Math.min(g.instanceCount, 1e9) : 1), n = Array.isArray(o.material) ? g.groups.length : 1;
        const l = label(o), e = by.get(l) ?? { n: 0, tris: 0, off: 0 }; e.n += n; e.tris += k; if (!o.frustumCulled) e.off += n; by.set(l, e); all.n += n; all.tris += k;
      }
      if (shadow) o.onAfterShadow();
    }
    for (const c of o.children) visit(c);
  };
  visit(scene); return all;
}
export function shadowCam(THREE, scene) {
  let l = null; scene.traverse((o) => { if (o.isSpotLight && o.castShadow) l = o; });
  if (!l || !l.intensity) return null; // three draws the map even for a dark lamp; the page turns that off
  l.updateMatrixWorld(); l.target.updateMatrixWorld(); l.shadow.updateMatrices(l); return l.shadow.camera;
}

