// On foot only: age and wet on everything painted plain (walk-merge.js) and on the house walls (facades.js), worked out from the
// place itself, so nothing repeats from one thing to the next: blotches of old dirt, runs down the sides, fine grain, paint that has
// come off low down where feet and carts knock it, and a lowest hand's breadth or two that is splashed dark and shines.
//   grimeOn(THREE, shader, { wall })   call it in onBeforeCompile, last. One picture, shared; no new program of its own.
let shared = null;
const N = 256;
export function grimeTexture(THREE) {
  if (shared) return shared;
  let s = 90210; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const layer = (cx, cy, oct, gain = 0.5) => { // smooth noise that closes on itself, cx by cy cells
    const out = new Float32Array(N * N); let a = 1, sum = 0;
    for (let o = 0; o < oct; o++, a *= gain) {
      const X = cx << o, Y = cy << o, g = new Float32Array(X * Y).map(rnd); sum += a;
      for (let y = 0; y < N; y++) { const v = y / N * Y, j = Math.floor(v), f = v - j, t = f * f * (3 - 2 * f), r0 = (j % Y) * X, r1 = ((j + 1) % Y) * X;
        for (let x = 0; x < N; x++) { const u = x / N * X, i = Math.floor(u), e = u - i, q = e * e * (3 - 2 * e), i1 = (i + 1) % X; out[y * N + x] += a * ((g[r0 + i] * (1 - q) + g[r0 + i1] * q) * (1 - t) + (g[r1 + i] * (1 - q) + g[r1 + i1] * q) * t); } }
    }
    for (let i = 0; i < out.length; i++) out[i] /= sum; return out;
  };
  const spreadOut = (A) => { let lo = 1, hi = 0; for (const v of A) { if (v < lo) lo = v; if (v > hi) hi = v; } return A.map((v) => (v - lo) / (hi - lo)); };
  const L = [spreadOut(layer(4, 4, 5)), spreadOut(layer(32, 2, 3, 0.7)), spreadOut(layer(64, 64, 2, 0.8)), spreadOut(layer(8, 8, 5, 0.62))], D = new Uint8Array(N * N * 4); // blotches, runs, grain, chips
  for (let i = 0; i < N * N; i++) for (let k = 0; k < 4; k++) D[i * 4 + k] = 255 * L[k][i];
  shared = new THREE.DataTexture(D, N, N, THREE.RGBAFormat); shared.wrapS = shared.wrapT = THREE.RepeatWrapping; shared.minFilter = THREE.LinearMipmapLinearFilter; shared.magFilter = THREE.LinearFilter; shared.generateMipmaps = true; shared.anisotropy = 4; shared.needsUpdate = true;
  return shared;
}

// vGrime: the place on the thing itself (dirt must not slide over a boat), and its height above the pavement.
export function grimeOn(THREE, s, { wall = false } = {}) {
  s.uniforms.uGrime = { value: grimeTexture(THREE) };
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec4 vGrime; varying vec3 vGrimeN;')
    .replace('#include <project_vertex>', `#include <project_vertex>
  { vec4 gw = vec4(position, 1.0);
#ifdef USE_INSTANCING
    gw = instanceMatrix * gw;
#endif
    vGrime = vec4(position, (modelMatrix * gw).y - 0.15); vGrimeN = normal; }`);
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vGrime; varying vec3 vGrimeN; uniform sampler2D uGrime;')
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  {
    float top = smoothstep(0.55, 0.85, abs(vGrimeN.y)), h = vGrime.w; // tops of things: no runs, no splashes
    vec2 g = top > 0.5 ? vGrime.xz : vec2(vGrime.x + vGrime.z, vGrime.y);
    vec4 a = texture2D(uGrime, g * 0.37), b = texture2D(uGrime, vec2(g.x * 0.83, g.y * 0.21) + 0.37), c = texture2D(uGrime, g * 2.3 + 0.13);
    float near = smoothstep(9.0, 4.5, h) * smoothstep(-0.6, 0.0, h); // the street, not the roofs
    float run = smoothstep(0.52, 0.92, b.g * 0.75 + a.a * 0.35) * (1.0 - top), blot = smoothstep(0.42, 0.85, a.r);
    float wet = smoothstep(0.20 + 0.34 * a.a, 0.02, h) * (1.0 - top), foot = smoothstep(0.75, 0.0, h) * (1.0 - 0.6 * top); // soaked, and within reach of boots
    float k = (1.0 - ${wall ? '0.36' : '0.38'} * blot) * (1.0 - ${wall ? '0.42' : '0.42'} * run) * mix(1.0, 0.80 + 0.40 * c.b, 0.75) * (1.0 - 0.52 * wet) * (1.0 - 0.30 * foot);
    k *= 1.0 - top * smoothstep(0.34, 0.10, h) * (0.42 + 0.34 * a.r); // steps and sills: trodden
    vec3 mud = vec3(0.030, 0.027, 0.021); float lum = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1));
    vec3 old = mix(diffuseColor.rgb, vec3(lum) * vec3(1.02, 1.0, 0.92), 0.16 + 0.22 * blot); // the colour has gone out of it, more in places
    old = mix(old * k, mud, 0.42 * wet * (0.5 + 0.5 * a.r) + 0.10 * run);
${wall ? '' : `    float chip = smoothstep(0.70, 0.74, c.a * 0.55 + a.a * 0.45 + 0.13 * foot) * (1.0 - metalnessFactor * 0.6) * step(0.045, lum); // paint knocked off: the bare thing under it
    old = mix(old, vec3(0.055, 0.046, 0.036) + 0.18 * lum, 0.75 * chip);
`}    diffuseColor.rgb = mix(diffuseColor.rgb, old, near); roughnessFactor = clamp(mix(roughnessFactor, roughnessFactor * mix(0.9 + 0.35 * c.b, 0.42, wet), near), 0.06, 1.0);
  }`);
}
