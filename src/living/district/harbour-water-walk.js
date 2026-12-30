// Walking only: the harbour's water as someone at the rail sees it at night. The waves are sea.js's, moved on the graphics card;
// the shading is one unlit material that works out what each patch of water mirrors: dark swell, the lights of the far shore as
// broken columns (from the very lamps and signs that stand there: shore, see city-night-walk.js), the lamps this side, the ferry's
// lit decks, foam at the wall, the piles and the ferry's stern, and rain rings near the eye. The film keeps the material in harbour.js.
// Slopes too small for a pixel become roughness: far water smears what near water breaks into pieces.
import { LIVE_U } from '../quality.js';
import { SEA_GLSL, SEA_SLOPE, SHIP } from './sea.js';

// Lamps this side of the harbour that the water shows: [x, y, z, r, g, b]. Promenade posts, sampan lanterns, pier shed, mast, junk.
const LAMPS = [
  ...[-34, -18, -2, 14, 30, 46, 62, 78].map((x) => [x, 4.75, -21.2, 9, 6.2, 3.2]),
  ...[42.1, 49.9, 58.1, 70.9, 20.9, -10.1].map((x) => [x, 1.0, -36.6, 1.3, 0.78, 0.36]),
  ...[-77, -65, -53].map((z) => [-26, 3.0, z, 3.2, 2.2, 1.2]),
  [33.1, 4.9, -32.7, 3, 2, 1], [-26, 3.4, -38, 4, 2.8, 1.5],
];

// Moored sampans (place-harbourfront.js) [x, z, yaw]: no water stands inside them.
export const MOORED = [[41.6, -36.6, 0.1], [50.4, -36.4, Math.PI - 0.06], [57.6, -36.9, 0.05], [71.4, -36.5, Math.PI], [20.4, -36.4, 0.08], [-9.6, -36.6, Math.PI + 0.05]];

export function walkWater(THREE, { time, shoreZ, shore }) {
  const m = new THREE.MeshBasicMaterial({ name: 'harbour.water.walk', color: 0xffffff }), n = LAMPS.length;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uT: time, uLp: { value: LAMPS.map((l) => new THREE.Vector3(l[0], l[1], l[2])) }, uLc: { value: LAMPS.map((l) => new THREE.Vector3(l[3], l[4], l[5])) },
      uLow: { value: shore.low }, uHigh: { value: shore.high }, uShore: { value: new THREE.Vector2(shore.x0, 1 / shore.width) }, uShip: { value: SHIP.at }, uRun: { value: SHIP.run },
      uRings: LIVE_U.rings, uGlints: LIVE_U.glints, uHull: { value: MOORED.map(([x, z, a]) => new THREE.Vector4(x, z, Math.cos(a), -Math.sin(a))) } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vW; varying vec2 vR; uniform float uT;${SEA_GLSL}`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvR = position.xz; transformed += seaMove(position.x, position.z, uT); vW = transformed;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vW; varying vec2 vR; uniform float uT; uniform sampler2D uLow, uHigh; uniform vec3 uLp[${n}]; uniform vec3 uLc[${n}]; uniform vec2 uShore; uniform float uRings, uGlints; uniform vec4 uShip, uHull[${MOORED.length}]; uniform float uRun[1];
      ${SEA_GLSL.slice(0, SEA_GLSL.indexOf('float seaCell'))}${SEA_SLOPE}
      float wh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float wn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(wh(i), wh(i + vec2(1.0, 0.0)), f.x), mix(wh(i + vec2(0.0, 1.0)), wh(i + 1.0), f.x), f.y); }
      float lace(vec2 p) { float a = abs(wn(p) - 0.5), b = abs(wn(p * 2.3 + 7.0) - 0.5); return smoothstep(0.13, 0.0, a) * 0.6 + smoothstep(0.12, 0.0, b) * 0.4; } // foam: a net of thin threads
      vec2 dn(vec2 p) { vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f); float a = wh(i), b = wh(i + vec2(1.0, 0.0)), c = wh(i + vec2(0.0, 1.0)); return 6.0 * f * (1.0 - f) * (vec2(b - a, c - a) + (a - b - c + wh(i + 1.0)) * u.yx); } // slope of the noise
      vec2 chop(vec2 p, float foot) { // short waves, five sizes that cross one another, each a little longer than wide; those finer than a pixel are left out
        vec2 o = vec2(0.0); float a = 0.35, len = 0.62, k = 0.085; // lying across the view from the quay, much longer than deep
        for (int i = 0; i < 5; i++) { float c = cos(a), n = sin(a), w = 1.0 - smoothstep(0.3, 0.95, foot / len); if (w <= 0.0) break; mat2 R = mat2(c, n, -n, c); vec2 q = p * R * vec2(0.26, 1.0) / len; o += k * w * (R * (dn(q + vec2(float(i) * 7.3, uT * 0.75 / sqrt(len))) * vec2(0.26, 1.0))); a = -a * 0.8 + 0.07 * float(i); len *= 0.56; k *= 1.10; }
        return o; }
      vec3 rings(vec2 p, float cell, float seed) { // xy: slope, z: how much of a crest
        vec3 o = vec3(0.0); vec2 q = p / cell, b = floor(q);
        for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 c = b + vec2(float(i), float(j)); float h = wh(c + seed); float ph = uT * (1.3 + 0.7 * h) + h * 17.0, k = floor(ph), a = fract(ph);
          if (wh(c + k * 1.3 + seed + 5.0) < 0.42) continue; vec2 at = (c + 0.15 + 0.7 * vec2(wh(c + k * 3.1 + seed), wh(c + k * 5.7 + seed + 9.0))) * cell, d = p - at; float r = length(d), x = (r - a * cell * 0.26) / (0.006 + 0.010 * a);
          float w = exp(-x * x) * (1.0 - a) * (1.0 - a) * (1.0 - a) * mix(1.0, smoothstep(0.34, 0.62, wn(d / max(r, 0.01) * 1.6 + c * 3.0 + k)), 0.35 + 0.65 * h); o.xy += d / max(r, 0.01) * w * -x; o.z += w; }
        return o; }`)
      .replace('#include <opaque_fragment>', `{
        vec2 p = vW.xz; float foam = 0.0, churn = 0.0, edge = 9.0, foot = max(length(dFdx(vR)), length(dFdy(vR)));
        if (p.y > -41.0) for (int i = 0; i < ${MOORED.length}; i++) { vec2 d = p - uHull[i].xy; float a = abs(d.x * uHull[i].z + d.y * uHull[i].w), b = abs(d.y * uHull[i].z - d.x * uHull[i].w), e = min(a / 3.0, 1.0); // along and across the boat
          float w = 0.82 * (1.0 - 0.42 * pow(e, 2.6)); if (a < 2.62 && b < w - 0.05) discard; if (a < 2.9) edge = min(edge, max(b - w, 0.0) + max(a - 2.1, 0.0) * 0.25); }
        vec3 E = cameraPosition - vW; float D = length(E); vec3 V = E / D;
        float gust = 0.55 + 0.45 * smoothstep(0.0, 1.0, wn(p * vec2(0.045, 0.09) + uT * 0.03)); // cat's paws: rougher and smoother water
        // no crest runs on in a straight line: the place each long wave is read at wanders, and over them goes a short chop from all sides, in patches
        vec2 bend = vec2(wn(p * 0.071 + 3.0), wn(p * 0.083 + 40.0)) * 7.0 + vec2(wn(p * 0.31 + uT * 0.05), wn(p * 0.27 + 17.0 - uT * 0.04)) * 2.2;
        vec3 big = seaSlope(vR.x + bend.x, vR.y + bend.y, uT, foot); vec2 small = chop(p + bend * 0.2, foot);
        vec2 s = big.xy * (0.10 + 0.24 * wn(p * vec2(0.05, 0.08) + 21.0)) + small * (0.45 + 1.1 * wn(p * 0.13 + vec2(uT * 0.05, 60.0))) * gust;
        float rough = big.z + 0.0028 * gust * gust * smoothstep(0.03, 0.9, foot) + 0.0002;
        float nearEye = 1.0 - smoothstep(7.0, 20.0, D); vec3 ring = vec3(0.0);
        if (nearEye > 0.0 && uRings > 0.5) ring = (rings(p, 0.62, 1.0) + rings(p + 0.31, 0.41, 40.0)) * nearEye;
        s += ring.xy * 0.08;
        // the ferry: churned water behind the screw, two arms of the bow wave, white water along her sides
        vec2 q = p - uShip.xy; float along = q.x * uShip.z + q.y * uShip.w, across = abs(q.y * uShip.z - q.x * uShip.w), aft = -20.0 - along, run = uRun[0];
        if (run > 0.01 && along < 26.0 && aft < 190.0) {
          float arm = (24.0 - along) * 0.30 + 2.0, fade = exp(-max(aft, 0.0) / 85.0) * (1.0 - smoothstep(120.0, 185.0, aft)), x = (across - arm) / (1.4 + 0.02 * (24.0 - along));
          float arms = exp(-x * x) * fade * run, trail = step(0.0, aft) * smoothstep(1.0, 0.2, across / (3.6 + 0.055 * aft)) * exp(-aft / 60.0) * (1.0 - smoothstep(120.0, 185.0, aft)) * run, side = step(-20.0, along) * step(along, 21.0) * smoothstep(1.5, 0.0, across - 4.0) * run;
          s += vec2(uShip.w, -uShip.z) * -sin(x * 2.6 - uT * 2.0) * arms * 0.20; rough += 0.006 * trail;
          churn = min((trail * 1.2 + side + arms * 0.7) * (0.30 + 0.7 * wn(vec2(along * 0.55 + uT * 2.6 * run, q.y * 0.9)) + lace(vec2(along * 0.42 + uT * 2.6 * run, across * 0.7))), 1.0);
        }
        vec3 N = normalize(vec3(-s.x, 1.0, -s.y)), R = reflect(-V, N); R.y = abs(R.y) + 0.004;
        vec3 Rc = reflect(-V, normalize(vec3(-s.x * 0.35, 1.0, -s.y))); // for the shore's lights: waves draw them out towards the eye far more than sideways
        float F = 0.02 + 0.98 * pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 5.0); F = min(F, 0.62); // facets in the distance hide one another
        // sky: slate overhead, a little paler over the city
        float north = smoothstep(-0.05, 0.35, -R.z), sig = sqrt(rough);
        vec3 sky = mix(vec3(0.066, 0.079, 0.085), vec3(0.040, 0.049, 0.054), smoothstep(0.0, 0.6, R.y)) * (0.75 + 0.25 * north) * mix(0.9, 1.0, smoothstep(5.0, 45.0, D));
        sky *= mix(1.0, 0.36 + 0.86 * smoothstep(-0.13, 0.22, dot(s, V.xz) / max(length(V.xz), 0.05)), 1.0 - smoothstep(60.0, 180.0, D)) * vec3(1.07, 1.10, 1.10) * min(2.1, 0.24 / (0.02 + 0.98 * pow(1.0 - clamp(V.y, 0.0, 1.0), 5.0))) * mix(0.58, 0.44, smoothstep(6.0, 22.0, D)) * mix(1.0, 0.45, smoothstep(18.0, 90.0, D)); // the side of a wave turned away takes the pale sky low over the hills, the side turned to the eye the dark overhead
        // the far shore where the mirrored ray meets it: lamps and signs low down, the lit fronts above them, smeared by what the pixel cannot show
        float way = (vW.z - (${shoreZ.toFixed(1)})) / max(-Rc.z, 0.06), hx = vW.x + Rc.x * way, hy = R.y * way, up = 3.0 + 2.0 * max(sig, 0.035) * way, wide = 1.2 + 2.0 * sig * way * max(V.y, 0.035), lod = log2(max(wide * uShore.y * 2048.0, 1.0));
        vec2 at = vec2((hx - uShore.x) * uShore.y, 0.5); vec3 low = textureLod(uLow, at, lod).rgb, high = textureLod(uHigh, at, lod + 2.0).rgb;
        vec3 city = low * low * exp(-(hy - 5.0) * (hy - 5.0) / (up * up)) * (9.0 / (6.0 + up)) * 5.5 + high * high * exp(-hy / (22.0 + up)) * (40.0 / (30.0 + up)) * 0.38;
        city *= mix(1.0, 0.22 + 1.5 * smoothstep(0.28, 0.72, wn(vec2(hx * 0.07, log2(D) * 26.0 - uT * 0.45))), smoothstep(45.0, 160.0, D)); // far off, whole patches of swell turn away: the columns come in pieces
        // nearer than that the waves are seen one by one: the lights still come down the water in long tails, thinner and more broken towards the eye
        float face = dot(s, V.xz) / max(length(V.xz), 0.05), tail = (1.0 - smoothstep(60.0, 200.0, D)) * smoothstep(4.0, 34.0, D);
        vec3 far1 = textureLod(uLow, at, max(lod, 3.2)).rgb, far2 = textureLod(uHigh, at, max(lod, 4.0)).rgb;
        city += (far1 * far1 * 2.9 + far2 * far2 * 0.08) * tail * (0.08 + 2.2 * smoothstep(0.004, 0.05, -face)) * (0.35 + 0.9 * wn(vec2(hx * 0.05, D * 0.35 - uT * 0.5)));
        // thin columns, one under each cluster of lamps, with dark water between them, and each in pieces: whole swells turn away
        float col = wn(vec2(hx * 0.135, 3.0)) * 0.65 + wn(vec2(hx * 0.41, 9.0)) * 0.35, piece = wn(vec2(hx * 0.10 + 5.0, log2(D) * 41.0 - uT * 0.5));
        city *= (0.05 + 1.35 * smoothstep(0.46, 0.74, col)) * mix(1.0, 0.25 + 1.2 * smoothstep(0.35, 0.65, piece), smoothstep(25.0, 90.0, D)) * 0.27;
        vec3 mir = sky + city * north;
        // lamps this side: how near this facet is to the one that would mirror the lamp
        vec3 glit = vec3(0.0); float sg = 0.0030 + 2.0 * rough;
        for (int i = 0; i < ${n}; i++) { if (float(i) >= uGlints) break; vec3 L = uLp[i] - vW; float d2 = dot(L, L); vec3 H = normalize(L / sqrt(d2) + V); vec2 e = -H.xz / max(H.y, 0.05) - s; float q = dot(e, e); glit += uLc[i] * (exp(-q / sg) + 0.16 * exp(-q / (sg * 9.0))) / (6.0 + d2 * 0.06); }
        if (p.y > -44.0 && p.x > -21.0 && D < 32.0) { // the string of bulbs along the rail (place-harbourfront.js: every 1.6 m, sagging between poles 8 m apart), caught by the wave faces that lean to the quay: warm crumbs in a broken tail under each
          vec2 gz = V.xz / max(length(V.xz), 0.05); float from = p.x > 34.0 ? 34.0 : -20.0, bx = vW.x - V.x / max(V.y, 0.12) * 2.2, j0 = floor((bx - from) / 1.6 + 0.5), lean = -s.y + 0.4 * abs(s.x);
          float crumb = wn(p * vec2(9.0, 15.0) + s * 6.0 + vec2(uT * 0.3, -uT * 0.5)) * 0.6 + wn(p * vec2(23.0, 34.0) - uT * 0.6) * 0.4; // right below the eye a wave face is large: only crumbs of it shine, never a flat shard
          float caught = smoothstep(0.02, 0.20, lean) * mix(1.0, 1.5 * smoothstep(0.42, 0.72, crumb), 1.0 - smoothstep(4.0, 11.0, D)) * smoothstep(-44.0, -37.0, p.y);
          for (int i = -1; i <= 1; i++) { float x = (j0 + float(i)) * 1.6, u = fract(x / 8.0); if (u < 0.05 || u > 0.95) continue; vec3 L = vec3(from + x, 2.49 - 1.5 * u * (1.0 - u), -33.7) - vW; vec3 H = normalize(normalize(L) + V); float e = dot(-H.xz / max(H.y, 0.05) - s * 1.6, vec2(-gz.y, gz.x));
            glit += vec3(1.0, 0.60, 0.25) * exp(-e * e / 0.0035) * caught * 9.0 / (6.0 + dot(L, L)); } }
        for (int i = -1; i <= 1; i++) { vec3 L = vec3(uShip.x + uShip.z * 9.0 * float(i), 4.6, uShip.y + uShip.w * 9.0 * float(i)) - vW; vec3 H = normalize(normalize(L) + V); vec2 e = -H.xz / max(H.y, 0.05) - s; glit += vec3(0.85, 0.62, 0.36) * exp(-dot(e, e) / (sg * 1.6)) * 14.0 / (14.0 + length(L)); } // her decks
        glit = glit / (1.0 + 0.9 * max(glit.r, max(glit.g, glit.b))); // a soft ceiling: never a white bar
        vec3 deep = vec3(0.0215, 0.0315, 0.0370) * mix(0.40, 1.15, smoothstep(4.0, 26.0, D)) * mix(1.0, 0.34, smoothstep(10.0, 40.0, D)) * (0.8 + 0.4 * wn(p * 0.12 + 3.0)) * (1.0 + 0.7 * clamp(vW.y * 4.0, -0.5, 1.0));
        float quay = clamp((vW.z + 38.5) / 4.5, 0.0, 1.0); // under the lit rail the water takes a little of its colour
        deep += vec3(0.006, 0.0055, 0.0035) * quay * quay * (0.5 + 0.5 * wn(p * vec2(0.8, 2.0) + uT * 0.2)) * step(-41.0, vW.x);
        // it laps at the stones: a line of foam that comes and goes with the waves, threads of it drifting off; the same round piles and boats
        float breath = 0.5 + 0.5 * sin(uT * 1.5 + vW.x * 0.35 + 2.0 * wn(vec2(vW.x * 0.3, uT * 0.2))), wall = -34.0 - vW.z, reach = 0.10 + 0.30 * breath;
        float lap = smoothstep(reach, reach * 0.3, wall) * (0.15 + 0.45 * wn(vec2(vW.x * 13.0 + uT * 0.4, vW.z * 21.0)) + 0.6 * lace(vec2(vW.x * 7.0 + uT * 0.2, vW.z * 9.0))) + smoothstep(1.7, 0.2, wall) * lace(vec2(vW.x * 3.7 + uT * 0.12 + s.x * 3.0, vW.z * 5.2 - uT * 0.3 + s.y * 3.0)) * (0.10 + 0.28 * breath) * smoothstep(0.35, 0.75, wn(vec2(vW.x * 0.5 - uT * 0.05, vW.z * 0.8)));
        lap += smoothstep(0.10 + 0.08 * breath, 0.0, edge) * 0.6;
        if (vW.x > -41.0 && vW.x < -29.0 && vW.z > -130.0) { vec2 c = vec2(min(abs(vW.x + 38.4), abs(vW.x + 31.6)), mod(vW.z + 130.0, 6.0) - 3.0); lap += smoothstep(0.16 + 0.16 * breath, 0.0, length(c) - 0.3) * 0.8; }
        foam = min(foam + lap, 1.0);
        outgoingLight = deep + mir * F * (1.0 - 0.6 * max(foam, churn)) + glit * (0.05 + F) * 1.6 + vec3(0.032, 0.040, 0.044) * ring.z * (0.42 + 0.45 * quay) + foam * (vec3(0.040, 0.050, 0.052) + glit * 0.25 + vec3(0.06, 0.05, 0.034) * quay) + churn * (vec3(0.075, 0.088, 0.092) + glit * 0.4 + vec3(0.10, 0.075, 0.045) * exp(-length(vW.xz - uShip.xy) / 30.0));
        // far out the water takes the haze the sky has at the horizon: without it the sea ended in a hard black line, like the edge of a tank
        outgoingLight = mix(outgoingLight, vec3(0.072, 0.100, 0.118), smoothstep(18.0, 150.0, D) * (0.75 - 0.5 * north));
      }
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'harbour.water.walk';
  return m;
}

// The quay's face where the sea works at it: stones dark with wet up to where the last waves came, and now and then a splash
// thrown up over the coping. One see-through strip just in front of the wall, broken at the pier.
export function seaWall(THREE, { time, spans }) {
  const P = [], I = [], TOP = 0.95;
  for (const [a, b] of spans) { const k = P.length / 3; P.push(a, -0.45, -34.05, b, -0.45, -34.05, b, TOP, -34.05, a, TOP, -34.05); I.push(k + 1, k, k + 3, k + 1, k + 3, k + 2, k, k + 1, k + 2, k, k + 2, k + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I);
  const m = new THREE.ShaderMaterial({ name: 'harbour.wall.wet', transparent: true, depthWrite: false, uniforms: { uT: time },
    vertexShader: 'varying vec3 vW;\n#include <common>\n#include <logdepthbuf_pars_vertex>\nvoid main() { vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);\n#include <logdepthbuf_vertex>\n}',
    fragmentShader: `varying vec3 vW; uniform float uT;
      #include <common>
      #include <logdepthbuf_pars_fragment>
      float h1(float n) { return fract(sin(n * 127.1) * 43758.5453); }
      float n1(float x) { float i = floor(x), f = fract(x); return mix(h1(i), h1(i + 1.0), f * f * (3.0 - 2.0 * f)); }
      void main() {
        #include <logdepthbuf_fragment>
        float x = vW.x, y = vW.y, wet = 0.02 + 0.10 * n1(x * 0.9 + 40.0) + 0.03 * sin(uT * 1.1 + x * 0.35); vec4 c = vec4(0.004, 0.007, 0.008, 0.62 * (1.0 - smoothstep(wet - 0.03, wet + 0.03, y)) * step(y, 0.13));
        float cell = floor(x / 1.7), beat = uT * (0.28 + 0.2 * h1(cell)) + h1(cell + 9.0), k = floor(beat), a = fract(beat) / 0.42; // a wave slaps the wall here
        if (a < 1.0 && h1(cell + k * 3.7) > 0.45) { float mid = (cell + 0.3 + 0.4 * h1(cell + k)) * 1.7, tall = 0.20 + 0.55 * h1(k * 1.3 + cell * 2.1), drops = 0.0;
          for (float i = 0.0; i < 9.0; i++) { float r = h1(i * 7.3 + k + cell * 1.9), vx = (h1(i * 3.1 + cell + k) - 0.5) * 1.3, py = 4.0 * a * (1.0 - a) * tall * (0.35 + 0.65 * r) - 0.02; vec2 d = vec2(x - mid - vx * a * 0.55, y - py); d.y *= 0.55; drops += smoothstep(0.022 + 0.018 * r, 0.004, length(d)); }
          float sheet = smoothstep(0.34, 0.0, abs(x - mid)) * smoothstep(tall * 0.5 * a * (1.0 - a) * 4.0, 0.0, y) * (1.0 - a) * n1(x * 23.0 + k) * n1(y * 31.0 - uT * 5.0 + x * 9.0);
          float w = clamp(drops * 0.55 * (1.0 - a * 0.6) + sheet * 0.7, 0.0, 0.8); c = mix(c, vec4(0.30, 0.32, 0.31, 1.0), w); c.a = max(c.a, w); }
        if (c.a < 0.004) discard;
        gl_FragColor = c;
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const mesh = new THREE.Mesh(g, m); mesh.name = 'harbour.water.wall'; mesh.matrixAutoUpdate = false; mesh.userData.moving = true; return mesh;
}
