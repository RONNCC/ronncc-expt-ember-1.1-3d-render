// Walking only: the walls of the towers across the harbour (city.js) as someone at the rail sees them. One picture of 128 x 128 small
// rooms (0.72 x 1.3 m each, most of them dark, some dim, a few bright, whole floors dark or faintly lit) for all of them, averaged by
// its mip maps to a soft glow where a room is finer than a point of the screen, so nothing sparkles when the eye moves. One unlit
// material for every tower and the hills behind them: one mesh in place of seven, and no lamp of the street is worked out so far away.
import { rng32 } from './city.js';
import { fbm } from './sky.js';

const N = 128, CELL = 4, ROOM = [0.72, 1.3], TILE = [32, 58]; // rooms to a side, texels to a room, m; what one unit of city.js's uv is, m
// What a kind of tower is like: share of light, warmth (-1 cool .. 1 warm), wall (linear), ribs (light on the uprights).
export const KINDS = { flats: [1.0, 0.25, [0.0125, 0.0165, 0.0195], 0], homes: [0.75, 0.1, [0.0150, 0.0200, 0.0235], 0], bands: [0.95, 0.35, [0.0140, 0.0170, 0.0195], 0.12], glass: [0.7, -0.5, [0.0135, 0.0205, 0.0250], 0.35], crown: [0.55, -0.9, [0.0290, 0.0440, 0.0500], 1], shops: [1.35, 0.55, [0.0135, 0.0155, 0.0170], 0] };

function roomsTex(THREE, seed) {
  const rng = rng32(seed), W = N * CELL, px = new Uint8Array(W * W * 4), enc = (v) => 255 * Math.sqrt(Math.min(1, v));
  for (let r = 0; r < N; r++) {
    const kind = rng(), dark = kind < 0.2, full = kind > 0.93, tone = 0.10 + 0.10 * rng();
    for (let c = 0; c < N; c++) {
      const clump = Math.max(0, 1 + (fbm(c * 0.16, r * 0.11, seed, 3) - 0.5) * 5), u = rng(), hue = rng(), v = rng();
      let g = u < 0.020 * clump && !dark ? 0.7 + 0.3 * v : u < 0.17 * clump * (dark ? 0.15 : 1) ? 0.05 + 0.27 * v ** 2.2 : 0.004; if (full) g = Math.max(g, tone * (0.6 + 0.6 * v));
      const col = hue < 0.42 ? [1, 0.56, 0.24] : hue < 0.54 ? [1, 0.30, 0.16] : hue < 0.80 ? [1, 0.82, 0.60] : [0.62, 0.88, 1];
      for (let y = 0; y < CELL; y++) for (let x = 0; x < CELL; x++) { const p = ((r * CELL + y) * W + c * CELL + x) * 4, on = x < 3 && y > 0 && y < 3 ? 1 : 0.02; for (let k = 0; k < 3; k++) px[p + k] = enc(g * col[k] * on); px[p + 3] = 255; }
    }
  }
  const t = new THREE.DataTexture(px, W, W); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

export function fineTowers(THREE, group, F, { seed }) {
  const P = [], M = [], K = [], I = [], far = [], gone = [], kinds = Object.keys(KINDS);
  for (const o of [...group.children]) {
    const k = kinds.findIndex((n) => o.material === F[n]); if (k < 0) continue; gone.push(o);
    const g = o.geometry, p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv, at = P.length / 3;
    for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); M.push(uv.getX(i) * TILE[0], uv.getY(i) * TILE[1]); K.push(k, n.getX(i), n.getZ(i)); }
    for (const i of g.index.array) I.push(at + i);
  }
  const hills = group.getObjectByName('harbour.hills'); // the near ridge dark, those behind it paler with the mist between (mist.js, city-night-walk.js)
  if (hills) { const { position: p, normal: n, color: c } = hills.geometry.attributes, at = P.length / 3; gone.push(hills); for (let i = 0; i < p.count; i++) { const y = p.getY(i), rough = (fbm(p.getX(i) / 26 + 9, p.getZ(i) / 26, 77, 3) - 0.5) * Math.min(26, y * 0.16); P.push(p.getX(i), y + rough, p.getZ(i)); M.push(c.getX(i) * (0.72 + 0.56 * fbm(p.getX(i) / 38, p.getZ(i) / 38, 5, 3)), n.getY(i)); K.push(kinds.length, n.getX(i), n.getZ(i)); } const ix = hills.geometry.index.array; for (let i = 0; i < ix.length; i += 3) { const f = [ix[i], ix[i + 1], ix[i + 2]]; if (f.every((j) => n.getZ(j) < -0.12) || f.every((j) => p.getY(j) < 0.5)) { far.push(...f.map((j) => at + j)); continue; } I.push(...f.map((j) => at + j)); } } // far: slopes that look away from the harbour
  for (const o of gone) { group.remove(o); o.geometry.dispose(); } for (const k of kinds) F[k].emissiveMap?.dispose();
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aWall', new THREE.Float32BufferAttribute(M, 2)); g.setAttribute('aKind', new THREE.Float32BufferAttribute(K, 3)); const near = I.length; for (const i of far) I.push(i); g.setIndex(I); g.computeBoundingSphere(); g.setDrawRange(0, near);
  const rooms = roomsTex(THREE, seed + 263), m = new THREE.MeshBasicMaterial({ name: 'city.towers.walk' }), v = (a) => a.map((x) => x.toFixed(4)).join(', ');
  m.onBeforeCompile = (s) => {
    s.uniforms.uRooms = { value: rooms };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aWall; attribute vec3 aKind; varying vec2 vWall; varying vec3 vKind, vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWall = aWall; vKind = aKind; vAt = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vWall; varying vec3 vKind, vAt; uniform sampler2D uRooms;
      const vec4 LIKE[6] = vec4[6](${kinds.map((k) => `vec4(${v([KINDS[k][0], KINDS[k][1], KINDS[k][3], 0])})`).join(', ')}); const vec3 WALL[6] = vec3[6](${kinds.map((k) => `vec3(${v(KINDS[k][2])})`).join(', ')});
      float th(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float tn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(th(i), th(i + vec2(1.0, 0.0)), f.x), mix(th(i + vec2(0.0, 1.0)), th(i + 1.0), f.x), f.y); }`)
      .replace('#include <opaque_fragment>', `{
        if (vKind.x > 6.5) outgoingLight = vec3(vWall, vKind.y); // plain light: the neon of city-night-walk.js, drawn with this material too
        else if (vKind.x > 5.5) outgoingLight = vec3(0.21, 0.44, 0.51) * vWall.x * (0.45 + 0.75 * max(vWall.y, 0.0) + 0.35 * vKind.y); // woods
        else {
        int k = int(vKind.x + 0.5); vec4 like = LIKE[k]; float up = max(vAt.y, 0.0), side = 0.72 + 0.28 * abs(vKind.z), deep = smoothstep(-470.0, -620.0, vAt.z);
        vec3 r = texture2D(uRooms, vWall / vec2(${(N * ROOM[0]).toFixed(2)}, ${(N * ROOM[1]).toFixed(2)}), 0.6).rgb; r *= r; // stored as roots; a little softer than the screen could show, so that nothing sparkles
        float mean = dot(r, vec3(0.333)), patchy = 0.35 + 1.3 * tn(vec2(vAt.x * 0.045 + vKind.x * 7.0, up * 0.05)); // whole parts of a house asleep
        r = mix(r, mean * mix(vec3(0.62, 0.92, 1.10), vec3(1.25, 0.86, 0.52), 0.5 + 0.5 * like.y), 0.35 * abs(like.y) + 0.15);
        r *= mix(vec3(1.18, 0.95, 0.70), vec3(0.78, 1.0, 1.12), smoothstep(0.35, 0.65, tn(vec2(vAt.x * 0.06 + 31.0, vAt.z * 0.05)))); // one house lamplit, its neighbour under tubes
        vec2 fw = vec2(length(vec2(dFdx(vWall.x), dFdy(vWall.x))), length(vec2(dFdx(vWall.y), dFdy(vWall.y))));
        if (k == 4) { float line = 1.0 - smoothstep(0.10, 0.22, abs(fract(vWall.y / 4.35) - 0.5)); like.z *= mix(0.4, line, 1.0 - smoothstep(1.0, 3.0, fw.y)) * (0.55 + 1.5 * smoothstep(0.62, 1.0, up / 150.0)); }
        float rib = mix(0.30, smoothstep(0.20, 0.45, abs(fract(vWall.x / 3.8) - 0.5)), 1.0 - smoothstep(0.9, 2.2, fw.x)), belt = mix(0.12, smoothstep(0.43, 0.46, abs(fract(vWall.y / 13.05) - 0.5)), 1.0 - smoothstep(2.0, 5.0, fw.y)); // uprights; every ninth floor is plant, dark: both fade to their mean
        vec3 wall = WALL[k] * (k == 4 ? 1.0 : 0.6) * side * (0.75 + 0.5 * tn(vWall * vec2(0.09, 0.05)));
        wall += WALL[k] * like.z * 1.9 * rib;
        wall += vec3(0.030, 0.019, 0.010) * exp(-up / 7.0); // the streets at their feet
        outgoingLight = (wall + r * like.x * patchy * side * mix(6.6, 4.0, deep) * (1.3 + 1.0 * exp(-up / 22.0))) * (1.0 - 0.6 * belt);
      } }
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'city.towers.walk';
  const mesh = new THREE.Mesh(g, m); mesh.name = 'harbour.city.towers'; mesh.matrixAutoUpdate = false; mesh.userData.moving = true; mesh.userData.near = near; mesh.onBeforeRender = (r, sc, cam) => g.setDrawRange(0, cam.position.y > 12 ? Infinity : -cam.matrixWorld.elements[10] > 0.8 ? 0 : near); /* the back of the hills only for those who fly, nothing for a walker who looks south */ group.add(mesh); return mesh; // walk-merge.js cuts it up itself
}
