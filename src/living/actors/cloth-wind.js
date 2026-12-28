// cloth-wind.js — one wind for everything soft that a walker sees: umbrellas, hems, hair, washing, awnings, paper lanterns.
// It is the wind that carries the rain (weather.js, rain-fall.js): thick places of the rain and gusts on cloth come together.
//   windNow(t, drift, wx, wz)   once a frame, from rain-fall.js
//   blow(shader)                gives a shader the uniforms and WIND_GLSL: bAir(xz) the air there, bSway(p, hang, bulge) how far cloth moves
//   canopyShader(shader, o)     an open umbrella: cloth billows between the ribs, the rim flutters, the tips nod; wet cloth lets lamps through
// Only shaders move: no vertex is written again and nothing is drawn twice. Everything is a pure function of time and place, but for
// the umbrella's swing on its hand (Swing), which has to remember a little.
// For replaced meshes: any geometry with attribute `sway` (metres below where it hangs; below 0: how far a flat sheet may bulge) moves by hang(material).
const list = (n) => Array.from({ length: n }, () => ({ x: 0, y: -99, z: 0, w: 0, toArray(a, o) { a[o] = 0; a[o + 1] = -99; a[o + 2] = 0; } }));
export const WIND = { uBt: { value: 0 }, uBw: { value: { x: 1.2, y: 0.4 } }, uBd: { value: { x: 0, y: 0 } }, uP: { value: list(12) }, uE: { value: list(12) } };
export function windNow(t, drift, wx, wz) { WIND.uBt.value = t; WIND.uBw.value.x = wx; WIND.uBw.value.y = wz; WIND.uBd.value.x = drift.x; WIND.uBd.value.y = drift.y; }
export function windLamps({ uP, uE }) { WIND.uP = uP; WIND.uE = uE; } // the lamps near the eye, kept up to date by the rain

// The same on this side: strength of the air at (x, z), 0.1 .. 1.7; its direction is WIND.uBw.
export function airAt(x, z) {
  const t = WIND.uBt.value, a = x - WIND.uBd.value.x, b = z - WIND.uBd.value.y, w = WIND.uBw.value;
  const g = 0.5 + 0.5 * Math.sin(0.37 * a + 1.7 * Math.sin(0.23 * b + 0.31 * t)) * Math.sin(0.29 * b - 0.17 * t + 1.3 * Math.sin(0.19 * a));
  return Math.hypot(w.x, w.y) * (0.10 + 0.34 * g * g);
}

export const WIND_GLSL = `
uniform float uBt; uniform vec2 uBw, uBd;
vec2 bAir(vec2 p) { vec2 q = p - uBd; float g = 0.5 + 0.5 * sin(0.37 * q.x + 1.7 * sin(0.23 * q.y + 0.31 * uBt)) * sin(0.29 * q.y - 0.17 * uBt + 1.3 * sin(0.19 * q.x)); return uBw * (0.10 + 0.34 * g * g); }
vec3 bSway(vec3 p, float hang, float bulge) { // p: metres in the world; hang: metres below the line it hangs from; bulge 0..1 for a sheet held at its edges; both: a stiff thing, which swings as a whole
  float soft = hang > 0.0 && bulge > 0.0 ? 0.0 : 1.0; bulge *= step(hang, 0.0);
  vec2 a = bAir(p.xz); float m = length(a), ph = dot(p.xz, mix(vec2(0.61, 0.43), vec2(1.9, 1.3), soft));
  float w = 3.7, beat = sin(uBt * w - ph * 0.45) * (0.62 + 0.38 * sin(uBt * 0.53 + ph * 0.7)); // one time for the whole cloth, or it is torn apart as the minutes pass
  float slow = 0.6 + 0.4 * sin(uBt * 1.7 - ph * 0.6 + p.y * 0.8 * soft), run = soft * sin(uBt * 5.2 - ph * 3.0 - p.y * 5.0); // run: a wave that goes down the cloth
  vec2 s = a / (m + 0.001), o = (a * (0.16 + 0.10 * slow) + s * (0.018 + 0.10 * m) * beat + vec2(-s.y, s.x) * ((0.010 + 0.075 * m) * run + (0.012 + 0.05 * m) * sin(uBt * w * 0.83 + ph * 1.7))) * hang;
  return vec3(o.x, -0.5 * dot(o, o) / max(hang, 0.05) + bulge * (0.045 * m * slow + (0.2 + m) * 0.014 * sin(uBt * 5.3 - ph * 2.0)), o.y);
}
`;
// People right at a visitor's eye thin out; a film camera may go as close as it likes (the hands on the map): CLOSE.value = 0.
export const CLOSE = { value: 1 };
export const FADE_GLSL = `
uniform float uClose;
bool bGone(float keep) { return uClose > 0.5 && keep < 0.9 && (keep < 0.2 || fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) >= keep); } // screen-door
`;
export function blow(s) { s.uniforms.uBt = WIND.uBt; s.uniforms.uBw = WIND.uBw; s.uniforms.uBd = WIND.uBd; s.uniforms.uClose = CLOSE; }
// For a material whose geometry may carry `sway` and stands still in the world. Without the attribute it reads 0 and nothing moves.
export function hang(s) {
  blow(s);
  s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute float sway;\n${WIND_GLSL}`)
    .replace('#include <begin_vertex>', '#include <begin_vertex>\n if (sway != 0.0) transformed += bSway(position, sway > 1.5 ? sway - 2.0 : max(sway, 0.0), sway > 1.5 ? 1.0 : max(-sway, 0.0));');
}

// o: r radius of the cloth, top its height at the shaft; lag: has the attribute aLag (x: nod of the tips); cloth: draw it as wet cloth
// (else it is the frame); inner: GLSL, true where the underside shows
export function canopyShader(s, { r = 0.55, top = 0.8, lag = false, cloth = true, inner = '!gl_FrontFacing' } = {}) {
  blow(s); const R = r.toFixed(4);
  if (cloth) { s.uniforms.uBP = WIND.uP; s.uniforms.uBE = WIND.uE; }
  s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
    ${WIND_GLSL}${lag ? 'attribute vec2 aLag;' : ''} varying vec3 vBo; flat varying float vKeep; vec3 bP;
    ${cloth ? 'uniform vec4 uBP[12]; uniform vec3 uBE[12]; varying vec3 vBt, vBu; varying float vBn;' : ''}`)
    .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
    { bP = position; vBo = position; vKeep = smoothstep(${(r + 0.13).toFixed(2)}, ${(r + 0.23).toFixed(2)}, distance(cameraPosition, (modelMatrix * instanceMatrix * vec4(0.0, ${(top - 0.08).toFixed(3)}, 0.0, 1.0)).xyz)); // about to be walked into: all of it goes at once
      float d = length(position.xz), u = min(d / ${R}, 1.04);
      if (position.y > ${(top - 0.27).toFixed(3)}) {
        float a = atan(position.x, position.z) * 1.2732395 + 0.0005, f = fract(a), q = sin(3.14159265 * f), ph = floor(a) * 2.39996;
        vec2 w = bAir(instanceMatrix[3].xz); vec3 l = transpose(mat3(instanceMatrix)) * vec3(w.x, 0.0, w.y); float m = length(w), side = dot(position.xz, l.xz) / (d + 0.001);
        float A = u * u * (0.030 * side + 0.009 * (0.35 + m) * sin(uBt * 4.1 + ph)) + pow(u, 6.0) * (0.12 + m) * 0.011 * sin(uBt * 19.0 + ph + 5.0 * f); // cloth between the ribs
        bP.y += q * A + u * u * u * (${lag ? '0.013 * aLag.x + ' : ''}0.012 * side + 0.003 * m * sin(uBt * 6.3 + ph)); // ribs bend at the tip
        objectNormal -= vec3(position.z, 0.0, -position.x) / (d * d + 0.0004) * A * cos(3.14159265 * f) * 4.0 * sign(objectNormal.y) * step(0.05, u);
      }
      ${cloth ? `vBn = objectNormal.y; vec3 wp = (modelMatrix * instanceMatrix * vec4(bP, 1.0)).xyz, n = normalize(mat3(instanceMatrix) * objectNormal) * sign(objectNormal.y); vBt = vec3(0.0); vBu = vec3(0.0);
      for (int i = 0; i < 12; i++) { vec3 k = uBP[i].xyz - wp; float r2 = dot(k, k), c = dot(n, k) / sqrt(r2 + 0.0001); vec3 e = uBE[i] / (r2 + 0.4); vBt += e * max(c, 0.0); vBu += e * max(-c, 0.0); }` : ''} }`)
    .replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed = bP;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vBo; flat varying float vKeep;${cloth ? ' uniform float uBt; varying vec3 vBt, vBu; varying float vBn; float bWet = 0.0;' : ''}\n${FADE_GLSL}
    float bHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float bN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(bHash(i), bHash(i + vec2(1, 0)), f.x), mix(bHash(i + vec2(0, 1)), bHash(i + vec2(1, 1)), f.x), f.y); }`)
    .replace('#include <color_fragment>', `#include <color_fragment>\n if (bGone(vKeep)) discard;${cloth ? `
    { float d = length(vBo.xz), a = atan(vBo.x, vBo.z) * 1.2732395, f = fract(a), q = sin(3.14159265 * f), px = max(length(dFdx(vBo)), length(dFdy(vBo)));
      float rim = d / (${R} * (1.0 - 0.055 * pow(q, 0.8) * pow(min(d / ${R}, 1.0), 4.0))), near = 1.0 - smoothstep(3.0, 8.0, length(vViewPosition));
      vec3 c = diffuseColor.rgb * (0.93 + 0.14 * bHash(vec2(floor(a), 3.0))); // each panel is cut on its own bias
      vec2 wv = mat2(0.8, 0.6, -0.6, 0.8) * vBo.xz * 2100.0; c *= 1.0 + 0.16 * (1.0 - smoothstep(0.0003, 0.0011, px)) * sin(wv.x) * sin(wv.y); // weave
      c *= 1.0 - 0.45 * near * (1.0 - smoothstep(0.0015, 0.003 + px, min(f, 1.0 - f) * d * 0.7854)); // seams along the ribs
      c *= 1.0 - 0.30 * near * smoothstep(0.962, 0.962 + 0.004 + px * 2.0, rim); // the hem, sewn double
      float run = bN(vec2(a * 7.0, d * 9.0 - uBt * 0.35)) * 0.6 + bN(vec2(a * 23.0, d * 16.0 - uBt * 0.8)) * 0.4; bWet = near * smoothstep(0.42, 0.72, run + 0.25 * d); // water on its way to the rim
      diffuseColor.rgb = c * mix(1.0, 0.74, bWet); }` : ''}`);
  if (cloth) s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = (' + inner + ') ? 0.8 : mix(0.52, 0.24, bWet);')
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
    { bool in_ = ${inner}; float e = 1.0 - abs(dot(normalize(vViewPosition), normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))))); vec3 th = in_ ? vBt : vBu; // lamps on the other side shine through, more where the cloth is dry
      totalEmissiveRadiance += diffuseColor.rgb * ((in_ ? 0.05 : 0.02) + th * (0.42 - 0.18 * bWet)) + (in_ ? 0.0 : 0.012) * e * e * e * vec3(0.55, 0.75, 0.9); }`);
}

// How one umbrella swings about the hand that holds it: a damped spring, pushed by gusts and by its walker starting, stopping and turning.
export class Swing {
  constructor() { this.x = this.z = this.vx = this.vz = this.nod = 0; this.t = -1; this.px = this.pz = this.wx = this.wz = 0; }
  // step to time t: person at (x, z), phase of the walk (radians per step pair), pace 0..1. Leaves a tilt x, z (radians, towards +x, +z of the world) and nod
  step(t, x, z, phase, pace) {
    const dt = t - this.t, w = WIND.uBw.value, m = airAt(x, z), s = Math.hypot(w.x, w.y) || 1, gx = 0.055 * m * w.x / s, gz = 0.055 * m * w.y / s;
    if (!(dt > 0 && dt < 0.4)) { if (dt !== 0) { this.x = gx; this.z = gz; this.vx = this.vz = 0; this.wx = this.wz = 0; } this.t = t; this.px = x; this.pz = z; return this; }
    const ux = (x - this.px) / dt, uz = (z - this.pz) / dt, ax = clamp((ux - this.wx) / dt, 6), az = clamp((uz - this.wz) / dt, 6); this.px = x; this.pz = z; this.wx += (ux - this.wx) * Math.min(1, dt * 12); this.wz += (uz - this.wz) * Math.min(1, dt * 12);
    const n = Math.max(1, Math.ceil(dt / 0.02)), h = dt / n, jolt = 0.55 * pace * Math.sin(2 * phase);
    for (let i = 0; i < n; i++) { // 1.25 swings a second, dying away in one and a half
      this.vx += (-62 * (this.x - gx) - 3.4 * this.vx - 0.45 * ax + jolt * 0.6) * h; this.vz += (-62 * (this.z - gz) - 3.4 * this.vz - 0.45 * az + jolt * 0.35) * h; this.x += this.vx * h; this.z += this.vz * h;
    }
    this.x = clamp(this.x, 0.13); this.z = clamp(this.z, 0.13); this.nod = pace * Math.sin(2 * phase - 0.9) - 6 * (this.vx + this.vz) * 0.3; this.t = t; return this;
  }
}
const clamp = (v, m) => (v < -m ? -m : v > m ? m : v);
