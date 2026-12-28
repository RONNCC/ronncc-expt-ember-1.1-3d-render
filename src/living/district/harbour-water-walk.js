// Walking only: the harbour's water as someone at the rail sees it at night. One unlit material that works out what each patch
// of water mirrors: dark swell, a ragged band of the far city, broken paths under the lamps this side (nothing else shines on
// it, so no light of the street can lay a hard bar over it), and rain rings near the eye. The film keeps the material in harbour.js.
// Slopes come from the harbour's ripple texture at three sizes, so the mipmaps smooth them with distance instead of flickering.

// Lamps this side of the harbour that the water shows: [x, y, z, r, g, b]. Promenade posts, sampan lanterns, pier shed, mast, junk.
const LAMPS = [
  ...[-34, -18, -2, 14, 30, 46, 62, 78].map((x) => [x, 4.75, -21.2, 9, 6.2, 3.2]),
  ...[42.1, 49.9, 58.1, 70.9, 20.9, -10.1].map((x) => [x, 1.0, -36.6, 0.5, 0.3, 0.14]),
  ...[-77, -65, -53].map((z) => [-26, 3.0, z, 3.2, 2.2, 1.2]),
  [33.1, 4.9, -32.7, 3, 2, 1], [-26, 3.4, -38, 4, 2.8, 1.5],
];

export function walkWater(THREE, { ripple, time, shoreZ }) {
  const m = new THREE.MeshBasicMaterial({ name: 'harbour.water.walk', color: 0xffffff }), n = LAMPS.length;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uT: time, uRip: { value: ripple }, uLp: { value: LAMPS.map((l) => new THREE.Vector3(l[0], l[1], l[2])) }, uLc: { value: LAMPS.map((l) => new THREE.Vector3(l[3], l[4], l[5])) } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vW; uniform float uT; uniform sampler2D uRip; uniform vec3 uLp[${n}]; uniform vec3 uLc[${n}];
      float wh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float wn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(wh(i), wh(i + vec2(1.0, 0.0)), f.x), mix(wh(i + vec2(0.0, 1.0)), wh(i + 1.0), f.x), f.y); }
      vec2 slopeAt(vec2 p, float a, float tile, vec2 v) { float c = cos(a), s = sin(a); mat2 R = mat2(c, s, -s, c); vec2 k = (texture2D(uRip, R * p / tile + v * uT).rg * 2.0 - 1.0); return k * R; } // back into the world's axes
      vec3 rings(vec2 p, float cell, float seed) { // xy: slope, z: how much of a crest
        vec3 o = vec3(0.0); vec2 q = p / cell, b = floor(q);
        for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 c = b + vec2(float(i), float(j)); float h = wh(c + seed); float ph = uT * (0.9 + 0.5 * h) + h * 17.0, k = floor(ph), a = fract(ph);
          if (wh(c + k * 1.3 + seed + 5.0) < 0.42) continue; vec2 at = (c + 0.15 + 0.7 * vec2(wh(c + k * 3.1 + seed), wh(c + k * 5.7 + seed + 9.0))) * cell, d = p - at; float r = length(d), x = (r - a * cell * 0.6) / (0.009 + 0.016 * a);
          float w = exp(-x * x) * (1.0 - a) * (1.0 - a) * (1.0 - a); o.xy += d / max(r, 0.01) * w * -x; o.z += w; }
        return o; }`)
      .replace('#include <opaque_fragment>', `{
        vec3 E = cameraPosition - vW; float D = length(E); vec3 V = E / D; vec2 p = vW.xz;
        float calm = 0.55 + 0.45 * smoothstep(0.0, 1.0, wn(p * vec2(0.045, 0.09) + uT * 0.03)); // cat's paws: rougher and smoother water
        vec2 s = (slopeAt(p, 0.35, 21.0, vec2(0.006, 0.012)) * 0.10 + slopeAt(p, -0.8, 6.7, vec2(-0.017, 0.02)) * 0.11 + slopeAt(p, 1.25, 2.3, vec2(0.03, -0.035)) * 0.09 * (1.0 - smoothstep(18.0, 60.0, D))) * calm;
        float nearEye = 1.0 - smoothstep(7.0, 20.0, D); vec3 ring = vec3(0.0);
        if (nearEye > 0.0) ring = (rings(p, 0.62, 1.0) + rings(p + 0.31, 0.41, 40.0)) * nearEye;
        s += ring.xy * 0.13;
        vec3 N = normalize(vec3(-s.x, 1.0, -s.y)), R = reflect(-V, N); R.y = abs(R.y) + 0.004;
        float F = 0.02 + 0.98 * pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 5.0); F = min(F, 0.62); // facets in the distance hide one another
        // sky: slate overhead, a little paler over the city
        float north = smoothstep(-0.05, 0.35, -R.z);
        vec3 sky = mix(vec3(0.045, 0.062, 0.078), vec3(0.014, 0.02, 0.031), smoothstep(0.0, 0.55, R.y)) * (0.75 + 0.25 * north);
        // the far city, where the mirrored ray meets the shore: lit fronts as ragged columns, promenade lamps at their foot
        float run = (vW.z - (${shoreZ.toFixed(1)})) / max(-R.z, 0.06), hx = vW.x + R.x * run, hy = R.y * run, soft = 14.0 + 0.05 * run;
        float col = wn(vec2(hx * 0.045, 3.0)) * 0.55 + wn(vec2(hx * 0.16, 7.0)) * 0.45, tint = wn(vec2(hx * 0.028, 11.0));
        vec3 warm = mix(vec3(1.0, 0.62, 0.3), vec3(0.5, 0.72, 0.85), smoothstep(0.5, 0.75, tint));
        float body = smoothstep(0.42, 0.8, col) * exp(-hy / (38.0 + 0.04 * run)) * 0.30;
        float dots = smoothstep(0.52, 0.92, wn(vec2(hx * 0.33, 21.0))) * exp(-hy * hy / (soft * soft)) * 0.9;
        float aloft = smoothstep(6.0, 30.0, cameraPosition.y); // from the air the paths of the far lamps are shorter and break up, or they rule the whole harbour with stripes
        vec3 mir = sky + (warm * body + vec3(1.0, 0.7, 0.4) * dots) * north * mix(1.0, 0.55 * smoothstep(0.25, 0.75, wn(vec2(hx * 0.05, vW.z * 0.09))) + 0.12, aloft);
        // lamps this side: how near this facet is to the one that would mirror the lamp
        vec3 glit = vec3(0.0); float sg = 0.0035 + 0.00012 * D;
        for (int i = 0; i < ${n}; i++) { vec3 L = uLp[i] - vW; float d2 = dot(L, L); vec3 H = normalize(L / sqrt(d2) + V); vec2 e = -H.xz / max(H.y, 0.05) - s; float q = dot(e, e); glit += uLc[i] * (exp(-q / sg) + 0.16 * exp(-q / (sg * 9.0))) / (6.0 + d2 * 0.06); }
        glit = glit / (1.0 + 0.9 * max(glit.r, max(glit.g, glit.b))); // a soft ceiling: never a white bar
        vec3 deep = vec3(0.0045, 0.0105, 0.0125) * (0.7 + 0.6 * wn(p * 0.12 + 3.0));
        float quay = clamp((vW.z + 38.5) / 4.5, 0.0, 1.0); // under the lit rail the water takes a little of its colour, and laps at the stones
        deep += vec3(0.020, 0.019, 0.013) * quay * quay * (0.5 + 0.5 * wn(p * vec2(0.8, 2.0) + uT * 0.2)) * step(-41.0, vW.x);
        float lap = smoothstep(-34.32 - 0.12 * wn(vec2(vW.x * 1.7, uT * 0.8)), -34.02, vW.z) * wn(vec2(vW.x * 6.0 + uT * 0.3, vW.z * 9.0));
        outgoingLight = deep + mir * F + glit * (0.05 + F) * 1.6 + vec3(0.032, 0.040, 0.044) * ring.z * (0.25 + quay) + vec3(0.05, 0.055, 0.05) * lap;
      }
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'harbour.water.walk';
  return m;
}
