// On foot only: what the wet paving mirrors of the lamps, signs and doors that places hang up (place-lanes-kit.js,
// place-tramstreet-kit.js), and the dark that people close by leave in it. One quad on the ground per light, along the line of
// sight through the spot that mirrors it. Everything is worked out from the ground point itself: how far the surface there would
// have to tilt to show the light (a wet stone tilts far along the line of sight and hardly across it: hence long upright streaks),
// and soft waves lying across the streak that bend it and break it here and there. actors/wet-ground.js does the same for the
// street lamps and the big signs, and sets the clock and the people each frame.
export const FOLK = 6;
export const WET_NOW = { uLow: { value: null }, uStreakT: { value: 0 }, uFolk: { value: new Float32Array(FOLK * 3) }, uFolkN: { value: 0 } }; // uFolk: x, z, height of the people nearest ahead

// Where water stands, for every wet floor of the walk alike (ground.js, place-harbourfront.js, wet-ground.js, the streaks below),
// a function of the place alone. Broad hollows, longer along the street than across, filled to one level: the big shapes come
// from the map of low places (wet-ground.js) read coarse, the ragged outline from the same map read fine. More of it in the
// gutters and the wheel tracks; on paving each slab lies a little higher or lower and the joints fill first.
// x: water stands here, 0..1 over a rim some decimetres wide, wider far off where it is seen edge on (all the ground is wet: a puddle is only where it mirrors sharper, never a cut-out);
// y: the soaked ground round it, 0 .. 1 at the edge. raise: how much higher the thing lies.
export const POOL = { level: 0.115, paving: 0.02, soaked: 0.16, rim: 0.05, big: [71, 47], mid: [23, 15], fine: 2.9,
  low: [[61.5, 36.3, 4.6, 1.0, 0.30], [66.5, 34.6, 2.2, 0.7, 0.26], [37.2, 46.9, 1.9, 0.8, 0.34], [33.6, 45.9, 0.9, 0.5, 0.30]] }; // places where the ground has sunk: x, z, half length, half width, how deep
export const PUDDLE_GLSL = `
uniform sampler2D uLow;
vec2 puddle(vec2 p, float raise) {
  float coarse = log2(float(textureSize(uLow, 0).x) / 32.0);
  float h = (textureLod(uLow, p / vec2(${POOL.big.map((v) => v.toFixed(1))}) + 0.17, coarse).r - 0.5) + (textureLod(uLow, p.yx / vec2(${[POOL.mid[1], POOL.mid[0]].map((v) => v.toFixed(1))}) + 0.4, coarse).r - 0.5) * 0.8 + (texture2D(uLow, p / ${POOL.fine.toFixed(1)}).r - 0.5) * 0.22;
${POOL.low.map(([x, z, a, b, d]) => `  { vec2 e = (p - vec2(${x.toFixed(1)}, ${z.toFixed(1)})) / vec2(${a.toFixed(1)}, ${b.toFixed(1)}); h += ${d.toFixed(2)} * exp(-dot(e, e)); }`).join('\n')}
  vec2 q = p / vec2(0.4, 0.2); float soft = max(${POOL.rim.toFixed(3)} * (1.0 + length(p - cameraPosition.xz) / 10.0), fwidth(h) * 1.2), foot = max(fwidth(q.x), fwidth(q.y)), level = ${POOL.level} + raise;
  bool road = (p.y > 26.0 && p.y < 38.0) || (p.y > 56.0 && p.y < 66.0) || (p.y > -10.0 && p.y < 26.0 && p.x > 58.0 && p.x < 70.0);
  if (road) {
    vec4 g = abs(p.y - vec4(26.2, 37.8, 56.2, 65.8)); h += 0.09 * smoothstep(0.6, 0.05, min(min(g.x, g.y), min(g.z, g.w)));
    if (p.y > 26.3 && p.y < 37.7) h += 0.05 * smoothstep(0.4, 0.1, abs(fract((p.y - 26.75) / 1.5 + 0.5) - 0.5) * 1.5); // the four lanes' wheel tracks
  } else {
    level += ${POOL.paving};
    if (foot < 0.6) { q.x += mod(floor(q.y), 2.0) * 0.5; vec2 id = floor(q), f = q - id; f = min(f, 1.0 - f) * vec2(0.4, 0.2); // pavers 40 x 20 cm in half bond, as ground.js draws them
      h += ((fract(sin(dot(id, vec2(127.1, 311.7))) * 43758.5453) - 0.5) * 0.035 + 0.04 * smoothstep(0.014, 0.004, min(f.x, f.y))) * smoothstep(0.6, 0.25, foot); }
  }
  h -= level; return vec2(smoothstep(-soft, soft, h), smoothstep(-${POOL.soaked.toFixed(3)}, 0.0, h));
}`;

// 1 where the mirrored light comes through, less where somebody stands between; w: point on the ground
export const FOLK_GLSL = `
uniform vec3 uFolk[${FOLK}]; uniform float uFolkN;
float folkFree(vec3 w, float bend) {
  vec3 v = cameraPosition - w; float r = max(length(v.xz), 0.05), up = v.y / r, free = 1.0; vec2 u = -v.xz / r;
  for (int i = 0; i < ${FOLK}; i++) { if (float(i) >= uFolkN) break;
    vec2 d = uFolk[i].xy - w.xz; float a = dot(d, u), c = abs(d.x * u.y - d.y * u.x + bend), y = a * up / uFolk[i].z; // y: which part of the body is mirrored here
    free *= 1.0 - 0.8 * smoothstep(-0.22, 0.03, a) * exp(-c * c * (22.0 + 30.0 * max(y, 0.0))) * smoothstep(1.1, 0.35, y);
  }
  return free;
}`;

// Red, green and blue tubes count for more than the many amber bulbs, and all colours are a little purer than on the wall.
export const colourful = (r, g, b) => { const st = (p, q, v) => { const u = Math.min(1, Math.max(0, (v - p) / (q - p))); return u * u * (3 - 2 * u); }; return Math.max(1 - st(0.24, 0.42, g / (r + 1e-6)), st(1, 1.4, Math.max(g, b) / (r + 1e-6))); };

// Where streaks lie over one another each adds only to what is left to full light: simply added up, a row of bulbs burnt out to a yellow blot.
// The offset puts them before the paving, which is itself drawn a little forward.
export const streakBlend = (THREE) => ({ blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcColorFactor, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -14 });

// The vertex shader has to set L (the light), wide (its width in metres), tint, G (height of the ground there) and gain in `head`.
export const streakShaders = (attributes, head) => ({
  vertexShader: `${attributes} varying vec3 vL; varying vec3 vT; varying vec3 vP; varying vec4 vK;
    void main() { ${head}
      vec3 e = cameraPosition; vec2 d = L.xz - e.xz; float D = max(length(d), 0.3); vec2 u = d / D;
      float h = max(L.y - G, 0.2), k = max(e.y - G, 0.3), m = D * k / (k + h);
      float a = m * 0.30, b = min(m * 1.9, D - 0.05), s = mix(a, b, corner.y * 0.5 + 0.5), hw = 0.36 * wide * m / D + 0.035 + 0.008 * m;
      vec3 p = vec3(e.x + u.x * s, G, e.z + u.y * s) + vec3(-u.y, 0.0, u.x) * corner.x * hw * 3.2 * max(b / m, 1.0);
      float grey = dot(tint, vec3(0.3333)), own = max(smoothstep(0.42, 0.24, tint.g / (tint.r + 1e-5)), smoothstep(1.0, 1.4, max(tint.g, tint.b) / (tint.r + 1e-5)));
      vL = vec3(L.x, h, L.z); vP = p; vK = vec4(a, b, D, wide);
      vT = max(mix(vec3(grey), tint, mix(1.0, 1.1, own)), 0.0) * mix(0.26, 0.60, own) * gain * low * smoothstep(0.7, 2.6, m) * (1.0 - smoothstep(24.0, 48.0, D));
      gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
  fragmentShader: `varying vec3 vL; varying vec3 vT; varying vec3 vP; varying vec4 vK; uniform float uStreakT;
    float sh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float sn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(sh(i), sh(i + vec2(1.0, 0.0)), f.x), mix(sh(i + vec2(0.0, 1.0)), sh(i + vec2(1.0, 1.0)), f.x), f.y); }
    ${FOLK_GLSL}${PUDDLE_GLSL}
    void main() {
      float pool = puddle(vP.xz, 0.0).x, loose = mix(1.0, 0.45, pool); // everywhere a long streak broken by ripples; in a puddle nearer to the light itself
      vec2 u = normalize(vL.xz - cameraPosition.xz), g = vP.xz - cameraPosition.xz, q = vP.xz - vL.xz; float s = max(dot(g, u), 0.05), D = vK.z, k = max(cameraPosition.y - vP.y, 0.3);
      float along = dot(q, u), side = dot(q, vec2(-u.y, u.x)), f = fwidth(along);
      float n = mix(sn(vec2(side * 1.3, along * 8.0 - uStreakT * 0.55)), 0.5, smoothstep(0.06, 0.14, f)), o = mix(sn(vec2(side * 3.1 + 9.0, along * 25.0 + uStreakT * 0.9)), 0.5, smoothstep(0.018, 0.045, f)), r = 0.55 * n + 0.45 * o;
      float hw = 0.36 * vK.w * s / D + 0.035 + 0.008 * s, x = (side + (r - 0.5) * 1.1 * hw * loose) / (hw * mix(1.0, 0.85, pool));
      float tilt = 0.5 * (atan(k, s) - atan(vL.y, max(D - s, 0.05))) + (r - 0.5) * 0.10 * loose; // of the stone that would show the light here
      float a = exp(-x * x) * exp(-tilt * tilt / mix(0.024, 0.0085, pool)) * smoothstep(vK.x, vK.x * 1.6, s) * smoothstep(vK.y, mix(vK.y, vK.x, 0.6), s) * (1.0 - smoothstep(2.2, 3.1, abs(x)));
      if (vP.z < -34.1 && vP.x > -14.0) a *= 0.3; // on the harbour, beside what its own water mirrors (harbour-water-walk.js)
      float px = fwidth(vP.x) + fwidth(vP.z), grain = mix(sn(vP.xz * 85.0) * 0.6 + sn(vP.xz * 31.0 + 3.0) * 0.4, 0.5, smoothstep(0.006, 0.03, px));
      a *= mix(0.52 * (0.55 + 0.9 * smoothstep(0.35, 0.75, grain)), 0.95, pool) * (0.40 + 1.0 * smoothstep(0.25, 0.70, r)) * (0.65 + 0.35 * sn(vP.xz * 0.8 + 7.0)) * (0.16 + 0.84 * pow(1.0 - k / length(vec2(k, s)), 1.6));
      vec3 c = vT * a * 1.25 * folkFree(vP, (r - 0.5) * 0.2); gl_FragColor = vec4(c / (1.0 + 3.6 * max(c.r, max(c.g, c.b))), 1.0); // soft ceiling, so that a streak keeps its colour
#include <tonemapping_fragment>
#include <colorspace_fragment>
    }`,
});
