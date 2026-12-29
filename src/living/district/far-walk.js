// Walking only: the world beyond the district, all the way round. Blocks of houses with lit windows on a street grid that
// carries the district's own streets on, hills behind them to the west, south and east (the north has the harbour, city.js),
// and dark ground to stand it on. One unlit shader works out windows, street light and haze, so the far end melts into the
// sky's lowest band: no edge of the world from the pavement or from above the roofs. Replaces the slabs of far.js on foot.
import { fbm } from './sky.js';
import { rng32 } from './city.js';
import { MIST } from '../mist.js';
import { farSigns, mistSigns, dressFar, STREET_GLSL, NEAR_WALL_GLSL, SHOP_GLSL, SHUT_GLSL, REACH } from './far-street.js'; // balconies, signs and roofs of the first blocks

export const LOCAL = [-70, 110, -34, 110]; // x0, x1, z0, z1 of the streets one can walk (crossing.js)
const NEAR = [-71.5, 111.5, -20, 107], WATER = 748; // blocks start outside this; the harbour is open for |x| < WATER, z < -34
const smooth = (a, b, v) => { const u = Math.min(1, Math.max(0, (v - a) / (b - a))); return u * u * (3 - 2 * u); };

// W: metres along the wall, metres up, a number of the house's own (its floor: share of lit rooms), what it is.
// Towers that show over the houses at the ends of the main road and of the tram street, one behind another: side, x0, x1, z0, z1, foot, height.
const VISTAS = [['east', 172, 188, 42, 53, 0, 66], ['east', 222, 240, -9, 8, 0, 92], ['east', 266, 282, 10, 24, 0, 73], ['east', 286, 302, 33, 47, 0, 74], ['east', 411, 430, 21, 37, 0, 98], ['east', 124, 138, 41.5, 52.5, 0, 41], ['east', 141, 154, 79, 95, 0, 47], ['east', 192, 206, 68, 84, 0, 70],
  ['west', -118, -103, 42, 53, 0, 60], ['west', -118, -104, 3, 17, 0, 74], ['west', -214, -198, 41, 53, 0, 86], ['west', -152, -137, 70, 84, 0, 45], ['west', -201, -184, 82, 96, 0, 58], ['west', -262, -246, 52, 66, 0, 71]];
export const FAR = { wall: 1, roof: 2, ground: 3, hill: 4 };
const num = (v) => Number(v).toFixed(4), vec = (c) => `vec3(${c.map(num).join(', ')})`;
export const FAR_HEAD = `
  uniform float uStreet; uniform sampler2D uFarSigns;
  float fh(vec2 p) { p = fract(p * vec2(0.1031, 0.1130)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 43.7); }
  float fn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(fh(i), fh(i + vec2(1.0, 0.0)), f.x), mix(fh(i + vec2(0.0, 1.0)), fh(i + 1.0), f.x), f.y); }
  vec3 farRoom(vec2 id, float seed) { float t = fh(id + seed * 7.7 + 3.1); return t < 0.36 ? vec3(1.0, 0.62, 0.30) : t < 0.6 ? vec3(1.0, 0.45, 0.17) : t < 0.82 ? vec3(0.42, 0.78, 0.76) : t < 0.94 ? vec3(0.76, 0.92, 0.88) : vec3(1.0, 0.36, 0.14); }
  vec3 farPanes(vec2 uv, float seed, float lit, vec2 pane, float soft, float loose) { // one room to a cell; loose: far off, where a cell is several rooms, they keep no line
    float col = floor(uv.x); uv.y += loose * fh(vec2(col, seed + 3.0)); pane += loose * vec2(0.2 * fh(vec2(col, seed + 6.0)), 0.0);
    vec2 id = floor(uv), f = fract(uv); float on = step(fh(id + seed), lit * 2.6 * fh(vec2(id.y, seed + 2.0)) * smoothstep(0.25, 0.6, fh(vec2(floor(col / 2.0), seed + 8.0)))), g = 0.12 + 1.5 * pow(fh(id * 1.7 + seed + 9.0), 5.0); // whole flats dark, few lamps bright
    vec2 e = smoothstep(pane - soft, pane + soft, f) * (1.0 - smoothstep(1.0 - pane - soft, 1.0 - pane + soft, f + vec2(0.0, 0.3 * step(0.7, fh(id * 1.3 + seed + 4.0))))); return farRoom(id, seed) * on * g * e.x * e.y; } // some shutters half down
  vec3 farShop(vec2 w, float q, float seed) { // behind the glass: a counter, shelves of goods with a lamp over them, two uprights of the window
    float px = fwidth(w.x) * 4.4, near = 1.0 - smoothstep(0.35, 1.1, px); vec2 g = vec2(w.x * 4.4, w.y * 2.3 + 0.3), id = floor(g), f = fract(g); float h = fh(id + seed), k = fh(id * 1.9 + seed + 2.0);
    vec3 dye = mix(vec3(1.0), vec3(0.5 + 0.9 * k, 0.45 + 0.8 * fh(id + 7.0), 0.4 + 0.9 * h), 0.7), goods = dye * (0.15 + 0.95 * h * h) * step(f.y, 0.5 + 0.4 * k) * step(0.12, f.y) * step(0.1, f.x);
    float shop = floor(w.x / 5.0), what = fh(vec2(seed + 1.0, shop)); // some shops keep shelves, some hang their goods from a rail, some are a room with tables under round lamps
    if (what > 0.68) { vec2 b = vec2(fract(w.x / 1.25) - 0.5, (w.y - 2.12) / 1.25); goods = vec3(0.34, 0.33, 0.28) * (0.5 + 0.5 * smoothstep(0.9, 1.5, w.y)) + 1.1 * exp(-dot(b, b) * 90.0) + 0.35 * exp(-dot(b, b) * 9.0); float sit = length(vec2(fract(w.x / 0.83 + 0.4 * h) - 0.5, (w.y - 1.32) * 0.9)); goods *= 1.0 - 0.75 * smoothstep(0.17, 0.12, sit) * step(0.4, fh(vec2(floor(w.x / 0.83), seed))); }
    else if (what > 0.36) { float c = floor(w.x * 3.1), e = fh(vec2(c, seed + 5.0)), x = abs(fract(w.x * 3.1) - 0.5); goods = mix(vec3(1.0), vec3(0.4 + e, 0.5 + 0.6 * fh(vec2(c, 3.0)), 0.4 + 0.9 * fh(vec2(c, 8.0))), 0.7) * (0.25 + 0.6 * e) * step(x, 0.3 + 0.12 * e) * step(1.0 + 0.7 * e, w.y) * step(w.y, 2.2) * (0.75 + 0.25 * sin(w.x * 60.0)) + 0.06; }
    goods = mix(vec3(0.33) * (0.6 + 0.8 * fn(w * vec2(1.3, 1.9) + seed)), goods, near); goods *= 0.45 + 0.9 * exp(-pow((q - 0.5 + 0.3 * (fh(vec2(seed, floor(w.x / 5.0))) - 0.5)) * 3.4, 2.0)) * smoothstep(0.4, 2.3, w.y);
    goods = mix(goods, vec3(0.05), smoothstep(1.0, 0.92, w.y) * 0.8); float up = min(abs(q - 0.36), abs(q - 0.66)); return goods * mix(1.0, smoothstep(0.006, 0.012, up), near); }
  vec3 farRun(float u, float v, float no, float px) { // one street, u along it, v across: pools under lamps on either kerb with dark between, shop light on the pavements, a few cars
    float k = floor(u / 13.0), h = fh(vec2(k, no)); vec2 d = vec2(u - (k + 0.36 + 0.28 * fh(vec2(no, k))) * 13.0, v - (mod(k, 2.0) < 0.5 ? 3.9 : -3.9)); float r = 1.0 + dot(d, d) / 5.0;
    vec3 l = vec3(1.0, 0.62, 0.30) * step(0.14, h) * 1.5 / (r * r) + vec3(0.05, 0.036, 0.024) * exp(-v * v / 26.0);
    vec2 s = vec2(floor(u / 5.0), v > 0.0 ? 1.0 : 0.0); l += farRoom(s, no) * step(0.55, fh(s + no * 3.1)) * 0.34 * smoothstep(1.5, 5.5, abs(v)) * exp(-pow(max(abs(v) - 5.5, 0.0), 2.0) / 6.0) * smoothstep(0.0, 0.5, 0.5 - abs(fract(u / 5.0) - 0.5));
    float way = v > 0.0 ? 1.0 : -1.0; vec2 c = vec2(floor(u / 9.0), way + no); if (fh(c * 1.7) < 0.30) { vec2 q = vec2((u - (c.x + 0.5) * 9.0 - 2.0 * (fh(c) - 0.5)) * way, abs(v) - 1.7), e = abs(q) - vec2(2.1, 0.8); float w = max(0.22, px * 0.7), dim = 0.05 / (w * w);
      l *= 1.0 - 0.75 * (1.0 - smoothstep(-0.1, 0.1 + px, max(e.x, e.y))); vec2 a = vec2(q.x - 2.2, abs(q.y) - 0.55), b = vec2(q.x + 2.1, a.y); l += vec3(3.0, 2.6, 1.9) * dim * exp(-dot(a, a) / (w * w)) + vec3(2.4, 0.16, 0.08) * dim * exp(-dot(b, b) / (w * w)) + vec3(0.42, 0.36, 0.26) * exp(-pow((q.x - 5.0) / 2.2, 2.0) - q.y * q.y / 1.4); }
    return l; }
  vec3 farStreet(vec2 p, float px) { // light on the streets between the blocks
    float x = mod(p.x + 76.0 + 24.0, 48.0) - 24.0, z = p.y > 82.0 ? mod(p.y - 103.0 + 21.0, 42.0) - 21.0 : abs(p.y - 32.0) < min(abs(p.y - 60.0), abs(p.y + 20.0)) ? p.y - 32.0 : abs(p.y - 60.0) < abs(p.y + 20.0) ? p.y - 60.0 : p.y + 20.0;
    vec3 a = abs(x) < 11.0 ? farRun(p.y, x, floor((p.x + 100.0) / 48.0), px) : vec3(0.0), b = abs(z) < 11.0 ? farRun(p.x, z, 40.0 + floor((p.y - z) / 9.0 + 0.5), px) : vec3(0.0);
    return max(a, b); }
  vec3 farColor(vec3 P, vec3 N, vec3 C, vec4 W, vec3 E) {
    vec3 c = C, L = vec3(0.0); float D = distance(P, E); // L: lamps and windows, which carry farther through the mist than walls do${STREET_GLSL}
    if (W.w < 1.5) {
      float seed = floor(W.z), lit = fract(W.z); vec2 uv = W.xy / vec2(2.9, 3.05), fw = max(fwidth(uv), vec2(1e-4)), wide = vec2(0.5 - 0.3 * mix(0.45, 1.2, fh(vec2(floor(uv.x), seed + 13.0))), 0.26); // no two columns of windows alike
      float l = max(0.0, log2(max(fw.x, fw.y) * 1.7)), k = floor(l), s = exp2(k), soft = clamp(max(fw.x, fw.y) / s * 0.7, 0.02, 0.3);
      vec3 rooms = (1.0 - (1.0 - smoothstep(0.0, 1.0, l)) * step(abs(fract(uv.x) - 0.5), 0.03)) * mix(farPanes(uv / s, seed, lit, wide, soft, step(0.5, k)), farPanes(uv / (s * 2.0), seed, lit, wide, soft, 1.0), l - k);
      { float n = 6.0 + floor(5.0 * fh(vec2(seed, 7.0))), col = floor(uv.x), x = abs(fract(uv.x) - 0.5), w = max(fw.x, 0.02), h = fh(vec2(col, seed + 11.0)); // stair shafts: a strip of light from the first floor to the roof, dark where a landing crosses it
        if (mod(col, n) < 0.5 && h > 0.3) { float land = mix(step(0.24, fract(uv.y + 0.4)), 0.76, smoothstep(0.2, 0.6, fw.y)); rooms = mix(rooms, mix(vec3(0.30, 0.52, 0.44), vec3(0.72, 0.42, 0.18), step(0.62, h)) * land * (0.5 + 0.5 * fh(vec2(floor(uv.y), seed))) * 0.8, clamp((0.13 + 0.5 * w - x) / w, 0.0, 1.0) * min(1.0, 0.26 / w)); } }
      float shop = exp(-max(W.y, 0.0) / 3.2), lamp = exp(-max(W.y, 0.0) / 7.0);
      c *= 0.55 + 0.45 * fn(W.xy * vec2(0.5, 0.12) + seed); c *= 0.75 + 0.25 * step(0.1, fract(W.y / 3.05));
      c += C * vec3(1.9, 1.25, 0.7) * lamp;${NEAR_WALL_GLSL}
      { vec2 f = fract(uv), e = smoothstep(wide - 0.03, wide, f) * (1.0 - smoothstep(1.0 - wide, 1.03 - wide, f)); c = mix(c, vec3(0.006, 0.009, 0.011), 0.85 * e.x * e.y * (0.35 + 0.65 * fh(floor(uv) + seed + 6.0)) * step(0.16, fh(floor(uv) * 1.9 + seed)) * (1.0 - smoothstep(0.0, 0.9, l)) * step(3.0, W.y)); } // the dark panes, near enough to tell
      float close = 1.0 - smoothstep(0.03, 0.11, max(fw.x, fw.y)); // near enough to make out frames, sills, coolers and balconies
      if (close > 0.0 && W.y > 3.05) {
        vec2 id = floor(uv), f = fract(uv), q = abs(f - vec2(0.5)) / (0.5 - wide); float d = max(q.x, q.y), h = fh(id * 1.3 + seed + 5.0), t = max(fw.x, fw.y) + 0.004;
        float hole = 1.0 - smoothstep(1.0 - t * 2.0, 1.0 + t * 2.0, d), bar = max(1.0 - smoothstep(0.016, 0.016 + t, abs(f.x - 0.5)), 1.0 - smoothstep(0.018, 0.018 + t, abs(f.y - 0.6)));
        vec3 w = c * (0.78 + 0.44 * fn(vec2(W.x * 2.6, W.y * 0.3) + seed)); // rain has run down the plaster
        w *= 1.0 + 0.5 * smoothstep(0.19 - t, 0.19, f.y) * (1.0 - smoothstep(0.235, 0.235 + t, f.y)) * step(q.x, 1.14) - 0.35 * smoothstep(0.06, 0.19, f.y) * (1.0 - smoothstep(0.19, 0.19 + t, f.y)) * step(q.x, 1.1);
        w *= 1.0 + 0.15 * step(0.985, fract(W.y / 3.05 + 0.02)) - 0.3 * step(0.94, fract(W.x / 8.7 + fh(vec2(seed, 1.0)))) * step(0.05, fract(W.y / 3.05)); // floor ledge, drain pipe
        w = mix(w, vec3(0.009, 0.014, 0.018) * (0.3 + 1.3 * h * h + 0.6 * f.y), hole); w = mix(w, C * 0.75, hole * bar * 0.8); // dark glass, frame
        if (h < 0.34) { vec2 a = abs(f - vec2(0.36, 0.1)) / vec2(0.13, 0.075); float in1 = 1.0 - smoothstep(0.96, 1.04, max(a.x, a.y)); w = mix(w, vec3(0.06, 0.066, 0.064) * (1.0 - 0.6 * step(length((f - vec2(0.33, 0.1)) * vec2(2.9, 3.05)), 0.19)), in1); } // a cooler under the sill
        if (fh(vec2(id.x, seed + 4.0)) < 0.3 && h > 0.2) { float rail = step(f.y, 0.3) * max(step(0.27, f.y), step(0.6, fract(f.x * 9.0)) * 0.7); w = mix(w, C * 0.45, rail * step(0.06, f.x) * step(f.x, 0.94)); w *= 1.0 + 0.7 * step(f.y, 0.045); } // balconies one above another
        c = mix(c, w, close); rooms *= mix(1.0, (1.0 - 0.85 * bar) * (0.62 + 0.5 * f.y), close);
      }
      L += rooms * 0.55 * step(3.0, W.y);
      L += farRoom(floor(vec2(W.x / 5.0, 1.0)), seed) * step(0.35, fh(vec2(floor(W.x / 5.0), seed))) * shop * mix(0.09, 0.022 + 0.03 * fn(W.xy * vec2(0.7, 2.0) + seed), 1.0 - smoothstep(0.3, 2.0, l));
      { vec2 q = vec2(fract(W.x / 5.0), W.y); float near = 1.0 - smoothstep(0.3, 2.0, l), in_ = smoothstep(0.07, 0.09, q.x) * (1.0 - smoothstep(0.91, 0.93, q.x)) * smoothstep(0.4, 0.5, q.y) * (1.0 - smoothstep(2.5, 2.6, q.y)); vec2 id = vec2(floor(W.x / 5.0), seed); c = mix(c, step(0.35, fh(id)) * farRoom(id, 5.0) * (0.12 + 0.1 * q.y) * ${SHOP_GLSL} + 0.004 + ${SHUT_GLSL}, 0.9 * in_ * near); } // shop fronts, open or shuttered
    } else if (W.w < 2.5) { float w = fn(P.xz * 0.22); c *= 0.6 + 0.6 * fn(P.xz * 0.9); c = mix(c, vec3(0.03, 0.043, 0.055), 0.5 * smoothstep(0.55, 0.75, w)); // wet decks
    } else if (W.w < 3.5) { vec3 g = farStreet(P.xz, max(fwidth(P.x), fwidth(P.z))) * W.x; c *= 0.7 + 0.5 * fn(P.xz * 0.3); vec3 dry = 0.26 * g * (0.6 + 0.8 * fn(P.xz * 0.05)); float eye = 1.0 - smoothstep(5.0, 16.0, E.y);
      if (eye > 0.0) { vec2 d = normalize(P.xz - E.xz + 1e-4); float px = max(fwidth(P.x), fwidth(P.z)), a = dot(P.xz, vec2(-d.y, d.x)), b = dot(P.xz, d), wet = smoothstep(0.32, 0.7, 0.7 * fn(vec2(a * 0.5, b * 0.16)) + 0.3 * fn(vec2(a * 2.3, b * 0.6))); // from the pavement: a wet road, dark, with the lights drawn long towards the eye
        vec3 m = (farStreet(P.xz + d * 2.0, px) + farStreet(P.xz + d * 5.0, px) + farStreet(P.xz + d * 9.0, px)) * W.x / 3.0; L += mix(dry, 0.075 * g * (0.5 + 0.9 * fn(P.xz * 1.7)) + 0.09 * m * wet * (0.55 + 0.9 * fn(vec2(a * 5.0, b * 1.1))), eye); }
      else L += dry;
    } else { c *= 0.6 + 0.8 * fn(P.xz * 0.03); float e = fh(floor(P.xz / 9.0)); vec2 g = fract(P.xz / 9.0) - 0.5; c += vec3(0.5, 0.3, 0.14) * 0.9 * step(0.972, e) * smoothstep(0.22, 0.04, length(g)) * (1.0 - smoothstep(60.0, 130.0, P.y)); }
    // haze: thin over the roofs, thick low down. Up on the walls it is dark: every row stands before a lighter and bluer one, the last before the sky
    float low = exp(-max(P.y, 0.0) / 45.0), foot = exp(-max(P.y, 0.0) / 9.0), high = smoothstep(8.0, 30.0, E.y), tau = pow(D / mix(165.0, 480.0, high), 1.2) * (0.55 + 0.75 * low) * mix(1.0, 0.25 + 0.75 * smoothstep(50.0, 330.0, D), high); // from above it builds with distance, or it would begin at the first house of the far city
    vec3 row = mix(mix(vec3(0.033, 0.045, 0.055), vec3(0.019, 0.030, 0.038), high), vec3(0.044, 0.062, 0.077), smoothstep(70.0, 520.0, D)), air = row + vec3(0.024, 0.020, 0.016) * foot;
    if (W.w > 3.5) { air = mix(vec3(0.044, 0.060, 0.072), vec3(0.054, 0.068, 0.078), low) + vec3(0.012, 0.006, 0.001) * low; air *= mix(vec3(1.0), vec3(0.60, 0.65, 0.70), smoothstep(-15.0, -25.0, E.z)); // the hills beside the harbour, for eyes on the quay: as dark as those behind the city,
      float bank = exp(-max(P.y, 0.0) / 55.0) * (0.3 + 1.2 * fn(P.xz * 0.004 + P.y * 0.012)); tau *= 0.62; air += vec3(0.016, 0.021, 0.023) * bank; } // with mist lying at their feet
    // the rain in the air of the streets (mist.js "street"), as the houses in front of these have it; capped, so that far lights still come through
    float h0 = max(E.y, 0.0), dh = max(P.y, 0.0) - h0; dh = (dh < 0.0 ? -1.0 : 1.0) * max(abs(dh), 0.05);
    float wet = pow(D * (exp(-h0 / ${num(MIST.streetHeight)}) - exp(-(h0 + dh) / ${num(MIST.streetHeight)})) * ${num(MIST.streetHeight)} / dh / ${num(MIST.street)}, ${num(MIST.streetPow)}) * (1.0 - 0.62 * smoothstep(76.0, 98.0, P.x));
    float rain = uStreet * step(W.w, 3.5) * (1.0 - high * (0.55 + 0.38 * (1.0 - smoothstep(70.0, 300.0, D)))) * smoothstep(${num(MIST.streetFrom[0])}, ${num(MIST.streetFrom[1])}, P.z) * (1.0 - 0.7 * smoothstep(260.0, 800.0, D)) * (1.0 - exp(-1.5 * (1.0 - exp(-wet / 1.5))));
    return mix(mix(c, air, 1.0 - exp(-tau)), mix(row, mix(${vec(MIST.streetAir)}, ${vec(MIST.streetFar)}, smoothstep(20.0, 90.0, D)) * mix(vec3(1.0), vec3(0.62, 0.66, 0.62), smoothstep(76.0, 98.0, P.x)), foot), rain) + L * pow(exp(-tau) * (1.0 - rain), 0.55); }`;

export function buildFarWalk(THREE, { seed = 1723 } = {}) {
  const group = new THREE.Group(); group.name = 'district.far'; const rng = rng32(seed + 31);
  const sides = { west: null, south: null, east: null };
  for (const k of Object.keys(sides)) sides[k] = { p: [], n: [], c: [], w: [], i: [] };
  const quad = (o, a, b, c, d, n, col, w) => { const k = o.p.length / 3; for (const v of [a, b, c, d]) { o.p.push(...v); o.n.push(...n); o.c.push(...col); } for (const v of w) o.w.push(...v); o.i.push(k, k + 1, k + 2, k, k + 2, k + 3); };
  const sideOf = (x, z) => (z > 110 && Math.abs(x - 20) < (z - 30) * 1.1 ? 'south' : x < 20 ? 'west' : 'east');

  // ---------- hills: height over the plain ----------
  const height = (x, z) => {
    const R = Math.hypot(x - 20, z - 20), az = Math.atan2(z - 20, x - 20), sea = z < -34 ? smooth(WATER + 6, WATER + 210, Math.abs(x)) : 1;
    const north = smooth(0.62, 0.98, Math.abs(Math.atan2(x - 20, 20 - z))); // the hills behind the far shore (city.js) take over there
    const crest = 105 + 210 * fbm(Math.cos(az) * 2.3 + 5, Math.sin(az) * 2.3, 61, 4), up = smooth(430, 1500, R) ** 1.35;
    const spur = 0.72 + 0.56 * fbm(x * 0.006, z * 0.006, 67, 4);
    return (crest * up * spur + 16 * up * (fbm(x * 0.03, z * 0.03, 71, 3) - 0.5)) * sea * north - (1 - Math.min(sea, north)) * 5;
  };
  const NA = 168, RS = []; for (let j = 0; j <= 22; j++) RS.push(430 + 1480 * (j / 22) ** 1.15);
  const at = (i, j) => { const a = i / NA * 2 * Math.PI, x = 20 + RS[j] * Math.cos(a), z = 20 + RS[j] * Math.sin(a); return [x, height(x, z) - 0.5, z]; };
  for (let i = 0; i < NA; i++) for (let j = 0; j < RS.length - 1; j++) {
    const q = [at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j)]; // seen from inside and above
    if (q.every(([x, , z]) => z < -30 && Math.abs(x) < WATER) || q.every(([, y]) => y < 1)) continue; // the harbour, and what lies under the plain
    const u = q[1].map((v, k) => v - q[0][k]), v = q[3].map((e, k) => e - q[0][k]), n = [v[1] * u[2] - v[2] * u[1], v[2] * u[0] - v[0] * u[2], v[0] * u[1] - v[1] * u[0]], l = Math.hypot(...n), s = 0.55 + 0.45 * Math.max(0, n[1] / l);
    quad(sides[sideOf(q[0][0], q[0][2])], q[0], q[3], q[2], q[1], n.map((e) => e / l), [0.013 * s, 0.021 * s, 0.023 * s], q.map(() => [0, 0, 0, FAR.hill]));
  }

  // ---------- ground ----------
  const flat = (side, x0, x1, z0, z1, g = 1) => quad(sides[side], [x0, -0.06, z1], [x1, -0.06, z1], [x1, -0.06, z0], [x0, -0.06, z0], [0, 1, 0], [0.012, 0.016, 0.019], [0, 0, 0, 0].map(() => [g, 0, 0, FAR.ground]));
  flat('west', -1500, -70, -34, 1500); flat('east', 110, 1500, -34, 1500); flat('south', -70, 110, 110, 1500);
  for (const [s, x0, x1] of [['west', -WATER - 20, -40], ['east', 80, WATER + 20]]) { // the quay goes on beyond the promenade
    if (s === 'west') flat(s, -70, -40, -34, -19, 0.4); else flat(s, 80, 110, -34, -19, 0.4);
    quad(sides[s], [x1, -4, -34], [x0, -4, -34], [x0, 0.6, -34], [x1, 0.6, -34], [0, 0, -1], [0.02, 0.024, 0.024], [0, 0, 0, 0].map(() => [0, 0, 0, FAR.roof]));
  }

  // ---------- houses ----------
  const WALLS = [[0.030, 0.027, 0.024], [0.020, 0.026, 0.028], [0.034, 0.024, 0.020], [0.025, 0.030, 0.029], [0.017, 0.021, 0.026]];
  const DECKS = [[0.017, 0.022, 0.026], [0.011, 0.014, 0.017], [0.024, 0.021, 0.018], [0.015, 0.024, 0.021], [0.028, 0.032, 0.035]];
  let houses = 0; const walls = [], roofs = [], solid = []; // the first blocks, for far-street.js
  const beyond = (x0, x1, z0, z1) => Math.hypot(Math.max(0, x0 - 80, -40 - x1), Math.max(0, z0 - 80, -34 - z1)); // metres from where one can walk
  const block = (o, x0, x1, z0, z1, y0, h, lit, plain = false) => { // plain: far or high up, nothing hung on it, and its rooms of a size of their own
    const col = WALLS[Math.floor(rng() * WALLS.length)], sd = Math.floor(rng() * 90) + Math.min(0.95, lit), y1 = y0 + h, b = plain ? y0 : y0 - 6, dress = !plain && beyond(x0, x1, z0, z1) < (o === sides.east ? REACH : 50), u = dress ? 1 : 0.8 + 0.5 * rng(), v = dress ? 1 : 0.88 + 0.3 * rng(), up = plain ? 40 : b - y0; // no shops and no street light up there
    let run = Math.floor(rng() * 40) * 2.9;
    for (const [ax, az, bx, bz, nx, nz] of [[x0, z1, x1, z1, 0, 1], [x1, z1, x1, z0, 1, 0], [x1, z0, x0, z0, 0, -1], [x0, z0, x0, z1, -1, 0]]) {
      const w = Math.hypot(bx - ax, bz - az), k = nx ? 0.8 : 1;
      quad(o, [ax, b, az], [bx, b, bz], [bx, y1, bz], [ax, y1, az], [nx, 0, nz], col.map((v) => v * k), [[run * u, up * v, sd, 1], [(run + w) * u, up * v, sd, 1], [(run + w) * u, (up + y1 - b) * v, sd, 1], [run * u, (up + y1 - b) * v, sd, 1]]); if (dress) walls.push({ o, a: [ax, az], b: [bx, bz], n: [nx, nz], run, y0, h, roofs: o === sides.south, far: beyond(x0, x1, z0, z1) }); run += w;
    }
    quad(o, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], DECKS[Math.floor(rng() * DECKS.length)], [0, 0, 0, 0].map(() => [0, 0, 0, FAR.roof])); houses++; solid.push([x0, x1, z0, z1, y1]); if (dress) roofs.push({ o, x0, x1, z0, z1, y: y1 });
  };
  const hut = (o, x, z, y, w, d, h) => { // stair head, tank room
    for (const [ax, az, bx, bz, nx, nz] of [[x - w, z + d, x + w, z + d, 0, 1], [x + w, z + d, x + w, z - d, 1, 0], [x + w, z - d, x - w, z - d, 0, -1], [x - w, z - d, x - w, z + d, -1, 0]]) quad(o, [ax, y, az], [bx, y, bz], [bx, y + h, bz], [ax, y + h, az], [nx, 0, nz], [0.026, 0.03, 0.031], [0, 0, 0, 0].map(() => [0, 0, 0, FAR.roof]));
    quad(o, [x - w, y + h, z + d], [x + w, y + h, z + d], [x + w, y + h, z - d], [x - w, y + h, z - d], [0, 1, 0], [0.03, 0.036, 0.04], [0, 0, 0, 0].map(() => [0, 0, 0, FAR.roof]));
  };
  const tower = (o, x0, x1, z0, z1, y, h) => { // on the roof of a block, stepped at the top, with a tank and a mast
    block(o, x0, x1, z0, z1, y, h, 0.16 + 0.3 * rng(), true); const w = x1 - x0, d = z1 - z0, a = x0 + w * (0.1 + 0.3 * rng()), b = z0 + d * (0.1 + 0.3 * rng()), up = 3 + 4 * rng();
    block(o, a, a + w * 0.5, b, b + d * 0.5, y + h, up, 0.2, true); hut(o, x1 - 2, z1 - 2, y + h, 1.3, 1.3, 2.8); hut(o, a + w * 0.2, b + d * 0.2, y + h + up, 0.16, 0.16, 4 + 6 * rng()); hut(o, a + w * 0.35, b + d * 0.35, y + h + up, 1.1, 1.1, 1.9);
  };
  const rowsZ = [[-15, 24.5], [40.5, 53.5], [67, 97]]; for (let z = 103; z < 1000; z += 42) rowsZ.push([z + 5.5, z + 36.5]);
  // behind: the block at the end of the tram street is not drawn, it stood bare over the three houses crossing.js puts there (its chances are still drawn)
  for (const [z0, z1] of rowsZ) for (let k = -20; k < 21; k++) {
    const a = -76 + 48 * k + 5.5, b = a + 37, cx = (a + b) / 2, cz = (z0 + z1) / 2;
    if (b > NEAR[0] && a < NEAR[1] && z0 < NEAR[3] && z1 > NEAR[2]) continue;
    const R = Math.hypot(cx - 20, cz - 20), y = height(cx, cz); if (R > 960 || y > 95 || rng() < smooth(25, 95, y) * 0.8 + 0.03) continue;
    const behind = z0 === 67 && b > -90 && b < 0, o = behind ? { p: [], n: [], c: [], w: [], i: [] } : sides[sideOf(cx, cz)], tall = smooth(0.46, 0.66, fbm(cx * 0.004, cz * 0.004, 83, 3)) * smooth(150, 330, R);
    const parts = R > 620 ? 1 + (rng() < 0.6) : 2 + Math.floor(rng() * 2.6), cut = Array.from({ length: parts }, () => 0.45 + 1.1 * rng()), all = cut.reduce((p, c) => p + c, 0); let x = a;
    for (let i = 0; i < parts; i++) {
      const w = 37 * cut[i] / all, base = Math.max(0, height(x + w / 2, cz)), h = (8 + 19 * rng() ** 1.5) * (1 + tall * (0.8 + 2.0 * rng())), slim = h > 34 ? 3 + 3 * rng() : 0;
      const in0 = slim + (rng() < 0.3 ? 2 + 6 * rng() : 0), in1 = slim + (rng() < 0.3 ? 2 + 6 * rng() : 0), z2 = z0 + (z1 - z0 > 20 ? in0 : slim), z3 = z1 - (z1 - z0 > 20 ? in1 : slim); // not one line of fronts
      block(o, x + slim * 0.4, x + w - slim * 0.4, z2, z3, base, h, 0.12 + 0.3 * rng() ** 2);
      if (R < 700) { let top = base + h;
        if (rng() < 0.16 && h < 30 && w > 11) { const s = Math.min(w - 2, 9 + 6 * rng()), e = 11 + 6 * rng(), u = x + 1 + (w - 2 - s) * rng(), v = z2 + 1 + Math.max(0, z3 - z2 - 2 - e) * rng(); tower(o, u, u + s, v, Math.min(z3 - 1, v + e), top, 14 + 30 * rng()); }
        else if (rng() < 0.45) { const s = w * (0.3 + 0.35 * rng()), e = (z3 - z2) * (0.3 + 0.4 * rng()), u = x + 1 + (w - s - 2) * rng(), v = z2 + 1 + (z3 - z2 - e - 2) * rng(), up = 2.9 + 3 * (rng() < 0.3); block(o, u, u + s, v, v + e, top, up, 0.35, true); hut(o, u + s / 2, v + e / 2, top + up, 1, 1, 1.8); }
        for (let q = 0; q < 2; q++) hut(o, x + w * (0.25 + 0.5 * rng()), z2 + (z3 - z2) * (0.15 + 0.7 * rng()), top, 0.8 + rng() * 1.4, 0.8 + rng() * 1.2, 1.4 + rng() * 2.4); }
      x += w;
    }
  }
  for (const [side, ...t] of VISTAS) tower(sides[side], ...t);

  // only walls with air in front of them, not those between two houses of one block, and only those that somebody down here can face
  dressFar({ roofs, quad, seed, walls: walls.filter((w) => { const x = (w.a[0] + w.b[0]) / 2 + w.n[0], z = (w.a[1] + w.b[1]) / 2 + w.n[1]; if ((Math.min(80, Math.max(-40, x)) - x) * w.n[0] + (Math.min(80, Math.max(-34, z)) - z) * w.n[1] <= 0 && !(w.n[0] ? x > -40 && x < 80 : z > -34 && z < 80)) return false; return !solid.some(([x0, x1, z0, z1]) => x > x0 && x < x1 && z > z0 && z < z1); }) });

  const mat = new THREE.MeshBasicMaterial({ name: 'far.walk', color: 0xffffff, vertexColors: true, fog: false });
  const signs = { value: farSigns(THREE) }, street = { value: 1 }; // 0 in the brighter light, which has no mist
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uStreet = street; sh.uniforms.uFarSigns = signs;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aW; attribute vec3 aN; varying vec4 vW; varying vec3 vP, vN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = aW; vN = aN; vP = (modelMatrix * vec4(position, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec4 vW; varying vec3 vP, vN;${FAR_HEAD}`).replace('#include <opaque_fragment>', 'outgoingLight = farColor(vP, vN, vColor.rgb, vW, cameraPosition);\n#include <opaque_fragment>');
  };
  mat.customProgramCacheKey = () => 'far.walk';
  let tris = 0;
  for (const [k, o] of Object.entries(sides)) {
    const g = new THREE.BufferGeometry(); for (const [n, a, s] of [['position', o.p, 3], ['aN', o.n, 3], ['color', o.c, 3], ['aW', o.w, 4]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, s));
    g.setIndex(o.i); g.computeBoundingSphere(); tris += o.i.length / 3;
    const m = new THREE.Mesh(g, mat); m.name = `far.walk.${k}`; m.onBeforeRender = (_, scene) => { street.value = scene.fog?.far > 1e5 ? 0 : 1; }; m.matrixAutoUpdate = false; m.userData.moving = true; group.add(m); // moving: not cut up by walk-merge.js, three pieces are enough
  }
  const lit = mistSigns(THREE, signs); group.add(lit); tris += lit.geometry.attributes.position.count / 3;
  group.userData.stats = { houses, tris };
  return group;
}
