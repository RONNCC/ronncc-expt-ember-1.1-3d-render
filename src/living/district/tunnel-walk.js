// On foot, the west end of the main road (place-lanes-ends.js). The road bore is one plane that works out what an eye sees through it:
// a tiled tunnel 90 m deep with lamps on the vault, their shine on the wet road and tail lights going away, so it opens and shifts as one
// walks past. Cars still come out of that plane. Above it the terrace's trees, hedge and creepers in leaves (plants-walk.js).
import { sprays, SPRAY, CUT, BARK_UV } from './plants-walk.js';

// o: where the sight line meets the plane, d: its direction, both across and up (z - 32, y); d per metre of depth
export const BORE_GLSL = `
  float bH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float bN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(bH(i), bH(i + vec2(1, 0)), f.x), mix(bH(i + vec2(0, 1)), bH(i + vec2(1, 1)), f.x), f.y); }
  const vec3 LAMP = vec3(1.0, 0.63, 0.30); const float GAP = 7.0;
  float bLining(vec2 o, vec2 d) { // depth at which the line leaves through a wall or the vault: upright to 3 m, half an ellipse above
    float t = abs(d.x) > 1e-5 ? (sign(d.x) * 5.6 - o.x) / d.x : 1e4; if (o.y + d.y * t <= 3.0) return t;
    vec2 s = vec2(5.6, 2.3), p = (o - vec2(0.0, 3.0)) / s, q = d / s; float a = dot(q, q), b = dot(p, q), c = dot(p, p) - 1.0; return (-b + sqrt(max(b * b - a * c, 0.0))) / max(a, 1e-7); }
  float bTube(vec2 at, float depth, float soft) { // the long lamps, two rows on the vault: 1 on the glass
    float x = abs(abs(at.x) - 2.3), l = abs(fract(depth / GAP) - 0.5) * GAP; return at.y < 4.0 ? 0.0 : (1.0 - smoothstep(0.07, 0.07 + soft, x)) * (1.0 - smoothstep(0.75, 0.75 + soft * 3.0, l)); }
  float bLit(vec3 p, vec3 n) { // p: across, up, depth. The lamps nearest to it
    float s = 0.0, k0 = floor(p.z / GAP); for (int i = -1; i < 2; i++) for (int e = 0; e < 2; e++) { vec3 l = vec3(e == 0 ? -2.3 : 2.3, 4.85, (k0 + float(i) + 0.5) * GAP) - p; float r2 = dot(l, l); s += max(dot(n, l) / sqrt(r2 + 0.01), 0.0) / (r2 + 0.7); } return s; }
  vec3 bore(vec2 o, vec2 d, float t) {
    float tw = bLining(o, d), tr = d.y < -1e-5 ? max((0.02 - o.y) / d.y, 0.0) : 1e4, z = min(tw, tr); vec3 c; float px = max(fwidth(o.x), 1e-4) * (1.0 + z * 0.1), bend = z * z * 0.0016;
    if (tr < tw) { vec2 p = o + d * tr; float wet = smoothstep(0.35, 0.7, bN(vec2(p.x * 0.5, tr * 0.22)) * 0.7 + bN(vec2(p.x * 2.1, tr * 0.9)) * 0.3), lane = p.x;
      c = vec3(0.045, 0.047, 0.048) * (0.8 + 0.4 * bN(vec2(p.x * 9.0, tr * 7.0))); float w = max(0.06, px); float mark = (1.0 - smoothstep(w, w * 1.6, abs(lane))) * step(0.4, fract(tr / 5.0)) + 0.8 * (1.0 - smoothstep(w, w * 1.6, abs(abs(lane) - 4.7)));
      c = mix(c, vec3(0.42, 0.40, 0.33), clamp(mark, 0.0, 1.0) * 0.55 * min(1.0, 0.09 / w)); if (abs(lane) > 5.05) c = vec3(0.11, 0.105, 0.09) * (0.7 + 0.5 * bN(vec2(tr * 3.0, p.x * 9.0)));
      c *= LAMP * bLit(vec3(p, tr), vec3(0.0, 1.0, 0.0)) * 4.2; vec2 up = vec2(d.x, -d.y); float jog = (bN(vec2(p.x * 7.0, tr * 1.3)) - 0.5) * 0.35, th = bLining(vec2(p.x + jog, 0.02), up); // the lamps again, drawn out on the wet
      float fres = 0.05 + 0.5 * pow(1.0 - min(1.0, abs(d.y) / sqrt(1.0 + dot(d, d))), 5.0); c += LAMP * fres * mix(0.35, 1.0, wet) * (1.5 * bTube(vec2(p.x + jog, 0.02) + up * th, tr + th, 0.9) + 0.07);
      float inn = 1.0 - smoothstep(0.2, 3.2, tr + 2.6 * (bN(vec2(p.x * 0.8, tr * 0.6)) - 0.5) + 0.7 * (bN(vec2(p.x * 4.0, tr * 3.0)) - 0.5)); c = mix(c, vec3(0.010, 0.012, 0.013) * (0.9 + 0.2 * bN(vec2(p.x * 6.0, 40.0 - tr * 5.0))) + LAMP * (0.003 + 0.010 * bN(vec2(p.x * 1.7, tr * 0.25 + 3.0))) + c * 0.45, inn * 0.85); // rain blown and carried in: as wet and dark as the road before it (buildApron)
    } else { vec2 p = o + d * tw; bool vault = p.y > 3.0; vec2 n = vault ? -normalize(vec2(p.x / 31.4, (p.y - 3.0) / 5.3)) : vec2(-sign(p.x), 0.0); float run = vault ? 3.0 + 4.6 * (1.0 - abs(p.x) / 5.6) + (p.y - 3.0) : p.y; vec2 q = vec2(tw, run);
      float seam = 1.0 - smoothstep(0.03, 0.03 + px * 1.5 + 0.02, abs(fract(q.x / 3.5) - 0.5) * 3.5), stain = bN(vec2(q.x * 0.9, q.y * 0.35)) * 0.6 + bN(vec2(q.x * 3.7, q.y * 0.6)) * 0.4;
      if (run < 2.45) { vec2 u = vec2(q.x / 0.3 + 0.5 * mod(floor(q.y / 0.15), 2.0), q.y / 0.15), f = abs(fract(u) - 0.5), id = floor(u); float far = smoothstep(0.03, 0.12, px), g = max(smoothstep(0.455, 0.485, f.x), smoothstep(0.42, 0.47, f.y)); // tiles, a green band along the top, soot along the foot
        c = (run > 2.0 && run < 2.3 ? vec3(0.05, 0.13, 0.10) : vec3(0.40, 0.38, 0.30)) * mix(0.82 + 0.3 * bH(id), 0.95, far); c = mix(c, vec3(0.09, 0.08, 0.06), mix(g * 0.8, 0.12, far)); c *= mix(0.32, 1.0, smoothstep(0.0, 1.3, run + 0.5 * stain)) * (0.6 + 0.6 * stain); }
      else c = vec3(0.20, 0.185, 0.16) * (0.35 + 1.1 * stain) * (1.0 - 0.7 * seam);
      vec3 P = vec3(p, tw), N = vec3(n, 0.0); c *= LAMP * bLit(P, N) * 3.8; if (run < 2.45) { vec2 r = d - 2.0 * dot(d, n) * n; float shine = 0.0; float th = bLining(p + n * 0.02, r); shine = bTube(p + r * th, tw + th, 0.5); c += LAMP * shine * 0.10 * (0.4 + 0.6 * stain); } // glaze
      c += vec3(1.0, 0.80, 0.52) * bTube(p, tw, px + 0.02) * 2.6; }
    float air = 1.0 - exp(-pow(z / 46.0, 1.3)); vec3 haze = vec3(0.115, 0.078, 0.040); c = mix(c, haze, air);
    for (int i = 0; i < 4; i++) { bool away = i < 2; float at = away ? 6.0 + mod(t * 7.5 + float(i) * 47.0, 94.0) : 100.0 - mod(t * 6.5 + float(i) * 43.0, 94.0), on = smoothstep(4.0, 16.0, at) * (1.0 - smoothstep(75.0, 98.0, at)); if (at > z) continue; // westbound on the left hand, south; the others come this way
      vec2 q = o + d * at - vec2(away ? 1.9 + 1.6 * float(i) : -1.9 - 1.6 * float(i - 2), 0.72); float r = max(0.09, at * 0.0032); q.x = abs(q.x) - 0.62; float g = dot(q, q) / (r * r); c += on * exp(-at / 70.0) * (away ? vec3(1.5, 0.07, 0.04) : vec3(1.5, 1.25, 0.85)) * (exp(-g) + 0.05 / (1.0 + g * 0.12)); }
    return c; }`;

export function buildBore(THREE, uT) {
  const g = new THREE.PlaneGeometry(11.4, 5.5).rotateY(Math.PI / 2).translate(-37.4, 2.7, 32), m = new THREE.MeshBasicMaterial({ name: 'lanes.bore', color: 0xffffff });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTb = uT; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBp = (modelMatrix * vec4(position, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vBp; uniform float uTb;${BORE_GLSL}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\n{ vec3 d = vBp - cameraPosition; diffuseColor.rgb = bore(vec2(vBp.z - 32.0, vBp.y), d.zy / max(-d.x, 0.02), uTb); }');
  };
  m.customProgramCacheKey = () => 'lanes.bore'; const o = new THREE.Mesh(g, m); o.name = 'lanes.bore'; o.matrixAutoUpdate = false; o.userData.moving = true; return o;
}

// The tram sheds behind the two gatehouses, one plane in each mouth that works out what an eye sees through it: a brick shed 30 m deep,
// rails running in, three lamps, a second tram at rest beside the track. The street's own tram drives through that plane and is gone, so
// the shed goes dark while one is near and its lamps come back when it has left.
const SHED_GLSL = `${BORE_GLSL}
  vec3 shedLamp(int i) { return i == 0 ? vec3(0.3, 4.5, 5.5) : i == 1 ? vec3(-1.6, 4.5, 13.0) : vec3(1.8, 4.5, 22.0); }
  vec3 shedLight(vec3 p, vec3 n) { vec3 s = vec3(0.004, 0.006, 0.008); for (int i = 0; i < 3; i++) { vec3 l = shedLamp(i) - p; float r2 = dot(l, l); s += (i == 1 ? vec3(0.62, 0.95, 0.80) : LAMP) * max(0.12, dot(n, l) / sqrt(r2 + 0.01)) / (r2 + 1.2); } return s; }
  vec3 shedTram(vec3 p, vec3 n, float px) { // its end: green below, cream above, dark panes, a number; its side: a row of panes
    float u = abs(n.z) > 0.5 ? p.x + 2.75 : (p.z - 14.0) * 0.72, y = p.y; vec3 c = y < 1.75 ? vec3(0.035, 0.13, 0.085) : vec3(0.42, 0.37, 0.26); if (y < 0.55) c = vec3(0.02);
    if (y > 2.42 && y < 2.62) c = vec3(0.035, 0.13, 0.085); c *= 0.75 + 0.5 * bN(vec2(u * 3.0, y * 1.1)); if (y > 1.68 && y < 1.74) c = vec3(0.36, 0.27, 0.10);
    float row = y > 1.8 && y < 2.4 ? 1.0 : y > 2.85 && y < 3.55 ? 1.0 : 0.0, f = abs(n.z) > 0.5 ? abs(abs(u) - 0.45) : abs(fract(u) - 0.5); if (row > 0.5 && f < 0.36) c = vec3(0.010, 0.016, 0.018) + vec3(0.02, 0.03, 0.03) * bN(vec2(u * 2.0, y * 5.0));
    if (abs(n.z) > 0.5) { if (length(vec2(u, y - 1.05)) < 0.13) c = vec3(0.5, 0.48, 0.4); if (abs(u) < 0.34 && abs(y - 2.72) < 0.085) c = vec3(0.30, 0.27, 0.18) * step(0.4, bN(vec2(u * 26.0, 3.0))); if (abs(y - 0.72) < 0.05) c = vec3(0.09, 0.02, 0.015); }
    return c; }
  vec3 shed(vec2 o, vec2 d, float dark) { // o: across and up in the mouth; d: the same per metre inwards
    vec3 lo = vec3(-4.6, 0.02, 0.0), hi = vec3(4.6, 5.6, 30.0), c, n; float tx = abs(d.x) > 1e-5 ? ((d.x > 0.0 ? hi.x : lo.x) - o.x) / d.x : 1e4, ty = abs(d.y) > 1e-5 ? ((d.y > 0.0 ? hi.y : lo.y) - o.y) / d.y : 1e4, z = min(min(tx, ty), hi.z), px = max(fwidth(o.x), 1e-4) * (1.0 + z * 0.12); vec3 p = vec3(o + d * z, z);
    bool hit = false; { vec3 a = vec3(-3.85, 0.0, 14.0), b = vec3(-1.65, 4.1, 23.0); float x0 = (a.x - o.x) / (abs(d.x) > 1e-5 ? d.x : 1e-5), x1 = (b.x - o.x) / (abs(d.x) > 1e-5 ? d.x : 1e-5), y1 = (b.y - o.y) / (abs(d.y) > 1e-5 ? d.y : 1e-5); // the tram at rest: a box
      float nx = min(x0, x1), fx = max(x0, x1), ny = d.y > 0.0 ? -1e4 : y1, fy = d.y > 0.0 ? y1 : 1e4, t0 = max(max(nx, ny), a.z), t1 = min(min(fx, fy), b.z); if (t0 < t1 && t0 < z) { hit = true; z = t0; p = vec3(o + d * z, z); n = t0 == a.z ? vec3(0.0, 0.0, -1.0) : t0 == nx ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0); c = shedTram(p, n, px); } }
    if (!hit) {
      if (z == ty && d.y < 0.0) { n = vec3(0.0, 1.0, 0.0); float g = bN(p.xz * vec2(1.3, 0.5)), main_ = abs(abs(p.x) - 0.53), side = abs(abs(p.x + 2.75) - 0.53), rail = min(main_, side); c = vec3(0.10, 0.095, 0.085) * (0.5 + 0.8 * g) * (0.8 + 0.4 * bN(p.xz * 6.0)); // setts and oil
        c *= 1.0 - 0.7 * smoothstep(0.55, 0.8, bN(vec2(p.x * 2.2, p.z * 0.4 + 7.0))); c = mix(c, vec3(0.32, 0.30, 0.27), (1.0 - smoothstep(0.03, 0.03 + px, rail)) * min(1.0, 0.05 / px)); c = mix(c, vec3(0.01), (1.0 - smoothstep(0.02, 0.02 + px, abs(rail - 0.06))) * 0.8 * min(1.0, 0.04 / px));
        vec3 l = vec3(0.0); for (int i = 0; i < 3; i++) { vec3 L = shedLamp(i); float w = p.x + d.x / max(-d.y, 0.02) * L.y - L.x, h = p.z + L.y / max(-d.y, 0.02) - L.z; l += (i == 1 ? vec3(0.62, 0.95, 0.80) : LAMP) * exp(-w * w * 5.0) * exp(-abs(h) * 0.11); } c = c * shedLight(p, n) * 5.0 + l * 0.05 * smoothstep(0.3, 0.7, g); }
      else if (z == ty) { n = vec3(0.0, -1.0, 0.0); float beam = abs(fract(p.z / 3.6) - 0.5) * 3.6; c = vec3(0.05, 0.05, 0.046) * (beam < 0.14 ? 1.7 : 0.6 + 0.4 * bN(p.xz * 2.0)) * shedLight(p, n) * 5.0; }
      else { bool back = z >= hi.z - 0.01; n = back ? vec3(0.0, 0.0, -1.0) : vec3(-sign(p.x), 0.0, 0.0); float run = back ? p.x : p.z; vec2 u = vec2(run / 0.23 + 0.5 * mod(floor(p.y / 0.077), 2.0), p.y / 0.077), f = abs(fract(u) - 0.5); float far = smoothstep(0.03, 0.12, px), g = max(smoothstep(0.44, 0.48, f.x), smoothstep(0.38, 0.46, f.y));
        c = vec3(0.21, 0.105, 0.07) * mix(0.7 + 0.6 * bH(floor(u)), 1.0, far); c = mix(c, vec3(0.13, 0.12, 0.10), mix(g, 0.25, far) * 0.8); if (p.y < 1.55) c = vec3(0.07, 0.115, 0.09); c *= 0.55 + 0.65 * bN(vec2(run * 0.8, p.y * 0.5)); // brick, green paint to the shoulder
        float pier = abs(fract(run / 4.4) - 0.5) * 4.4; if (!back && pier < 0.22) c = vec3(0.17, 0.16, 0.14) * (0.8 + 0.4 * bN(vec2(run * 9.0, p.y * 2.0)));
        if (!back) { float cell = floor(run / 4.4); if (cell == 1.0 && p.y > 0.75 && p.y < 2.1 && pier > 0.5) { float s = fract(p.y / 0.45); c = s < 0.1 ? vec3(0.12, 0.08, 0.05) : vec3(0.22, 0.17, 0.10) * bH(floor(vec2(run * 5.0, p.y / 0.45))); } // a rack of spares
          if (cell == 2.0 && abs(p.y - 1.75) < 0.42 && pier > 0.9) c = vec3(0.40, 0.36, 0.26) * (0.4 + 0.6 * step(0.35, fract(p.y * 13.0))); } // the rota on its board
        else if (abs(p.x - 1.9) < 0.5 && p.y < 2.15) c = vec3(0.30, 0.20, 0.10) + vec3(0.5, 0.3, 0.12) * smoothstep(0.42, 0.40, abs(p.x - 1.9)) * step(0.1, p.y); // the foreman's door, a light behind it
        c *= shedLight(p, n) * 5.0; if (back && abs(p.x - 1.9) < 0.42 && p.y > 1.2 && p.y < 1.95) c += LAMP * 0.16; }
    } else c *= shedLight(p, n) * 5.0;
    for (int i = 0; i < 3; i++) { vec3 L = shedLamp(i); if (L.z > z) continue; vec2 q = o + d * L.z - L.xy; vec3 k = i == 1 ? vec3(0.62, 0.95, 0.80) : LAMP; float w = max(0.07, px * 0.7); c += k * (1.7 * exp(-dot(q, q) / (w * w)) + 0.03 * exp(-dot(q, q) * 2.5)); if (abs(q.x) < 0.24 && q.y > 0.05 && q.y < 0.05 + 0.5 * (0.24 - abs(q.x))) c = vec3(0.02, 0.05, 0.04); if (abs(q.x) < max(0.01, px * 0.4) && q.y > 0.1) c *= 0.4; }
    c = mix(c, vec3(0.020, 0.021, 0.020), 1.0 - exp(-z / 42.0)); return c * mix(1.0, 0.07, dark); }`;
export function buildSheds(THREE) {
  const uD = [{ value: 0 }, { value: 0 }], out = []; let tram;
  [[-35.955, 1], [75.955, -1]].forEach(([x, f], i) => { // f: which way the mouth looks
    const g = new THREE.PlaneGeometry(3.6, 4.2).rotateY(f * Math.PI / 2).translate(x, 2.1, 60.6), m = new THREE.MeshBasicMaterial({ name: 'lanes.shed', color: 0xffffff }), uF = { value: f };
    m.onBeforeCompile = (s) => {
      s.uniforms.uDark = uD[i]; s.uniforms.uFace = uF; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBp = (modelMatrix * vec4(position, 1.0)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vBp; uniform float uDark, uFace;${SHED_GLSL}`)
        .replace('#include <color_fragment>', '#include <color_fragment>\n{ vec3 e = vBp - cameraPosition; diffuseColor.rgb = shed(vec2(-uFace * (vBp.z - 60.6), vBp.y), vec2(-uFace * e.z, e.y) / max(-uFace * e.x, 0.02), uDark); }');
    };
    m.customProgramCacheKey = () => 'lanes.shed'; const o = new THREE.Mesh(g, m); o.name = 'lanes.shed'; o.matrixAutoUpdate = false; o.userData.moving = true;
    o.onBeforeRender = (r, scene) => { tram ??= scene.getObjectByName('tram.saloon') ?? null; if (!tram) return; const d = Math.abs(tram.matrixWorld.elements[12] - x); uD[i].value = 1 - Math.min(1, Math.max(0, (d - 9) / 9)); };
    out.push(o);
  });
  return out;
}

// The road before the mouth: under the arch it mirrors dark stone, not the sky, and less and less so over fourteen metres, in patches.
export function buildApron(THREE) {
  const g = new THREE.PlaneGeometry(14, 11.4).rotateX(-Math.PI / 2).translate(-30.4, 0.032, 32), m = new THREE.MeshBasicMaterial({ name: 'lanes.apron', color: 0xffffff, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBp = (modelMatrix * vec4(position, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vBp;${BORE_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { vec2 p = vec2(vBp.z - 32.0, vBp.x + 37.4); float n = bN(vec2(p.x * 0.45, p.y * 0.3)) * 0.6 + bN(vec2(p.x * 1.9, p.y * 1.1)) * 0.28 + bN(vec2(p.x * 7.0, p.y * 4.0)) * 0.12, out1 = p.y / 14.0;
        diffuseColor.rgb = vec3(0.013, 0.014, 0.015) * (0.85 + 0.3 * bN(vec2(p.x * 6.0, 40.0 + p.y * 5.0))) + LAMP * (0.003 + 0.014 * bN(vec2(p.x * 1.7, 3.0 - p.y * 0.25)));
        diffuseColor.a = 0.92 * (1.0 - smoothstep(0.2, 0.95, out1 + (n - 0.5) * 0.8)) * (1.0 - smoothstep(0.7, 1.0, out1)) * smoothstep(0.0, 0.5, 5.7 - abs(p.x)); }`);
  };
  m.customProgramCacheKey = () => 'lanes.apron'; const o = new THREE.Mesh(g, m); o.name = 'lanes.apron'; o.renderOrder = 1; o.matrixAutoUpdate = false; o.userData.passThrough = true; return o;
}

// Lamps of the terrace and those that light the name on the wall below it: x, y, z, strength.
const LAMPS = [[-37, 11.3, 25, 1.5], [-37, 11.3, 31, 1.5], [-37, 11.3, 38, 1.5], ...[29.4, 32, 34.6].map((z) => [-34.6, 7.9, z, 0.8]), [-34.9, 3.6, 22.3, 0.5], [-34.9, 3.6, 41.7, 0.5]], AMBER = [1.0, 0.62, 0.30];
export function buildTerrace(THREE) {
  let a = 91; const rnd = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const pos = [], nor = [], uv = [], col = [], bake = [], idx = [], V = (...q) => new THREE.Vector3(...q), side = V(), n = V(), p = V(), UP = V(0, 1, 0), TOP = 8.8;
  const vert = (q, N, u, v, c, k) => { pos.push(q.x, q.y, q.z); nor.push(N.x, N.y, N.z); uv.push(u, v); col.push(c[0] * k, c[1] * k, c[2] * k); const e = [0.03, 0.045, 0.055];
    for (const [x, y, z, i] of LAMPS) { const dx = x - q.x, dy = y - q.y, dz = z - q.z, r2 = dx * dx + dy * dy + dz * dz, w = i * (0.35 + 0.65 * Math.max(0, (dx * N.x + dy * N.y + dz * N.z) / Math.sqrt(r2 + 0.01))) / (r2 + 0.5); for (let j = 0; j < 3; j++) e[j] += AMBER[j] * w * 1.6; } bake.push(...e); };
  const faces = (o, rows) => { for (let j = 0; j < rows; j++) { const b = o + j * 2; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); } };
  const spray = (root, d, len, sag, away, c, k0, k1) => { const o = pos.length / 3, [u, v] = SPRAY[Math.floor(rnd() * 4)]; side.crossVectors(d, UP).normalize().applyAxisAngle(d, (rnd() - 0.5) * 1.8); n.crossVectors(side, d).multiplyScalar(0.4).addScaledVector(away, 0.8).normalize();
    for (let j = 0; j <= 2; j++) for (const e of [-1, 1]) { const t = j / 2; p.copy(root).addScaledVector(d, len * t).addScaledVector(side, e * len * 0.5); p.y -= sag * len * t * t; vert(p, n, u + 0.25 + e * 0.25, v + t * 0.5, c, k0 + (k1 - k0) * t); } faces(o, 2); };
  const hue = (t) => { const e = 0.7 + 0.6 * rnd(), y = rnd() ** 3; return [e * (0.85 + 0.25 * t + 0.4 * y), e * (1 + 0.1 * y), e * (0.95 - 0.3 * t)]; }, limb = (A, B, r0, r1) => { const D = V().subVectors(B, A), s1 = V().crossVectors(D, V(0.31, 0.2, 0.9)).normalize(), s2 = V().crossVectors(D, s1).normalize(), o = pos.length / 3; for (const [q, r] of [[A, r0], [B, r1]]) for (let i = 0; i <= 5; i++) { const w = i / 5 * Math.PI * 2; n.copy(s1).multiplyScalar(Math.cos(w)).addScaledVector(s2, Math.sin(w)); vert(p.copy(q).addScaledVector(n, r), n, ...BARK_UV, [1.4, 1.3, 1.2], 1); } for (let i = 0; i < 5; i++) idx.push(o + i, o + i + 1, o + i + 6, o + i + 1, o + i + 7, o + i + 6); };
  const root = V(), d = V(), away = V();
  const tuft = (cx, cy, cz, rx, ry, rz, N, len, t) => { for (let i = 0; i < N; i++) { const u = rnd() * 6.2832, up = 1.75 * rnd() - 0.75, q = Math.sqrt(1 - up * up); away.set(Math.cos(u) * q, up, Math.sin(u) * q); const f = 0.35 + 0.45 * rnd(); root.set(cx + away.x * rx * f, cy + away.y * ry * f, cz + away.z * rz * f); const w = rnd() * 6.2832; d.set(Math.cos(w), 0.2, Math.sin(w)).projectOnPlane(away).multiplyScalar(0.55).addScaledVector(away, 0.6).normalize(); const k = 0.25 + 0.75 * Math.max(0, up * 0.6 + 0.4); spray(root, d, len * (0.7 + 0.6 * rnd()), 0.2 + 0.4 * rnd(), away, hue(t), 0.3 * k, 1.1 * k); } };
  // trees behind the balustrade, each of three to five heads on bent limbs, no two alike
  for (const [x, z, h] of [[-38.6, 22.9, 3.6], [-39.8, 25.6, 4.6], [-38.3, 28.3, 3.1], [-40.4, 30.6, 5.0], [-38.4, 33.6, 3.4], [-39.9, 36.0, 4.4], [-38.5, 39.2, 3.7], [-40.2, 41.2, 4.7]]) {
    const t = rnd(), foot = V(x, TOP, z), fork = V(x + (rnd() - 0.5) * 0.7, TOP + h * 0.45, z + (rnd() - 0.5) * 0.8); limb(foot, fork, 0.13, 0.09); const m = 4 + Math.floor(rnd() * 2);
    for (let i = 0; i < m; i++) { const w = i / m * 6.2832 + rnd(), s = 0.55 + 0.6 * rnd(), e = V(fork.x + Math.cos(w) * s * 1.0, TOP + h * (0.68 + 0.32 * rnd()), fork.z + Math.sin(w) * s * 1.3); limb(fork, e, 0.07, 0.03); const r = 0.55 + 0.4 * rnd(); tuft(e.x, e.y, e.z, r, r * 0.62, r * 1.1, 34, 0.62, t); }
  }
  for (let z = 22.2; z < 41.9; z += 0.62) { const h = 0.32 + 0.3 * rnd(); tuft(-36.3 - 0.35 * rnd(), TOP + 0.55 + h * 0.5, z, 0.42, h, 0.55, 15, 0.42, 0.2 + 0.4 * rnd()); } // the hedge
  for (let k = 0; k < 30; k++) { const z = 22.2 + rnd() * 19.6, mid = z > 27.4 && z < 36.8, L = mid ? 0.3 + 0.35 * rnd() : 0.7 + 2.4 * rnd() * rnd(); let q = z; for (let y = 0; y < L; y += 0.15) { q += (rnd() - 0.5) * 0.16; root.set(-35.42 + 0.05 * rnd(), TOP + 0.32 - y, q); away.set(1, 0.2, 0); d.set(0.35, -0.8, (rnd() - 0.5) * 1.6).normalize(); spray(root, d, 0.26 + 0.16 * rnd(), 0.2, away, hue(0.4), 0.5, 0.95); } } // creepers over the wall
  const geo = new THREE.BufferGeometry(); for (const [k, q, m] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3], ['bake', bake, 3]]) geo.setAttribute(k, new THREE.Float32BufferAttribute(q, m)); geo.setIndex(idx);
  const map = sprays(THREE), mat = new THREE.MeshStandardMaterial({ name: 'lanes.leaves', vertexColors: true, roughness: 0.65, metalness: 0, map, alphaTest: map ? CUT : 0, side: THREE.DoubleSide });
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 bake;\nvarying vec3 vBake;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBake = bake;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vBake;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vBake;');
  };
  mat.customProgramCacheKey = () => 'banyan-leaves'; const o = new THREE.Mesh(geo, mat); o.name = 'lanes.leaves'; o.matrixAutoUpdate = false; o.userData.passThrough = true; return o;
}
