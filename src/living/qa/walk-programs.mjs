// Which shader programs the walk needs at the start, counted in node with three's own rules (nothing is compiled): how many, and which
// materials differ in what. Usage: node qa/walk-programs.mjs [--quality low] [--list]
import { buildWalk } from './walk-cost.mjs';
import { WebGLPrograms } from '../node_modules/three/src/renderers/webgl/WebGLPrograms.js';

export function programsOf(w) {
  const { scene } = w, env = { mapping: 306, image: { height: 256 }, isTexture: true, texture: { mapping: 306, image: { height: 256 } } };
  const list = new Map(), lights = { sun: [], directional: [1], point: [], spot: [1, 1, 1], spotLightMap: [], rectArea: [], hemi: [1], sunShadowMap: [], directionalShadowMap: [], pointShadowMap: [], spotShadowMap: [1], numSpotLightShadowsWithMaps: 0, numLightProbes: 0 };
  const renderer = { outputColorSpace: 'srgb', toneMapping: 5, shadowMap: { enabled: true, type: 1 }, xr: { enabled: false }, getRenderTarget: () => ({ isXRRenderTarget: true, texture: { colorSpace: 'srgb' } }), state: { buffers: { depth: { getReversed: () => false } } } };
  const P = new WebGLPrograms(renderer, { get: (e) => (e ? env : null) }, { has: () => true }, { precision: 'highp', getMaxPrecision: () => 'highp', logarithmicDepthBuffer: false, reversedDepthBuffer: false, vertexTextures: true }, {}, { numPlanes: 0, numIntersection: 0 });
  const s = { fog: scene.fog ?? { isFog: true }, environment: env };
  scene.traverse((o) => {
    if (!(o.isMesh || o.isPoints || o.isLine || o.isSprite)) return;
    const dress = Object.hasOwn(o, 'onBeforeRender') && o.name.startsWith('district.'); if (dress) o.onBeforeRender();
    for (const m of [].concat(o.material)) {
      m.userData.dress?.();
      const two = m.transparent && m.side === 2 && !m.forceSinglePass ? [1, 0] : [m.side], was = m.side; // see-through and two-sided: drawn twice, from behind and from the front
      for (const side of two) { m.side = side; const p = P.getParameters(m, lights, [1], s, o, []), key = P.getProgramCacheKey(p); if (!list.has(key)) list.set(key, { p, by: new Set() }); list.get(key).by.add(`${o.name || '-'}:${m.name || m.type}`); }
      m.side = was;
    }
    if (dress) o.onAfterRender();
  });
  return list;
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const w = await buildWalk(); w.at([20, 24], [8, 1.4, 40]); w.frame(12);
  const list = programsOf(w); console.log(`${list.size} programs for the world (lens, shadows and sky room come on top)`);
  if (process.argv.includes('--list')) {
    const groups = new Map(); for (const [key, e] of list) { const id = `${e.p.shaderName || e.p.shaderType}|${String(e.p.customProgramCacheKey).replace(/\s+/g, ' ').slice(0, 60)}`; if (!groups.has(id)) groups.set(id, []); groups.get(id).push([key, e]); }
    for (const [id, l] of [...groups].sort((a, b) => b[1].length - a[1].length)) {
      console.log(`${l.length} x ${id}`); if (l.length < 2) { console.log('     ' + [...l[0][1].by].slice(0, 2).join(' ')); continue; }
      const keys = Object.keys(l[0][1].p).filter((k) => typeof l[0][1].p[k] !== 'object' && new Set(l.map(([, e]) => e.p[k])).size > 1 && !/Shader$/.test(k));
      for (const [, e] of l) console.log('     ' + keys.map((k) => `${k}=${e.p[k]}`).join(' ').replace(/false/g, '0').replace(/true/g, '1').slice(0, 260) + '  <- ' + [...e.by].slice(0, 2).join(' ').slice(0, 90) + (e.by.size > 2 ? ` +${e.by.size - 2}` : ''));
    }
  }
  process.exit(0);
}
