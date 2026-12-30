// The tea house as people leave it, for walkers only (walking.js): what lies on tables, hangs on hooks and gathers on
// walls; cool light from the street along the glass; and the mirror, one old foggy sheet with a gilt line instead of tiles.
import { GLOBES, GLOBE_Y, MIRROR } from './place-interiors-room.js';

const WOOD = 0x6b4526, IRON = 0x24292c, STEEL = 0xa7aeae, BRASS = 0xc39a48, CHINA = 0xe6dfca, PAPER = 0xd8cda8;
const FONT = '"WingKeeSign","Noto Sans CJK HK","Noto Sans CJK TC","PingFang TC",sans-serif';

export function liveIn(K, S, R) {
  const { w: W, d: D, h: H, back: B, floor: F, door: [D0, D1] } = R, G = { m: 'gloss' };
  // ---- light: the street's cool share along the glass, a warm pool under each globe, red on the shrine
  for (const x of [1.0, 2.9, 4.8, 6.7]) K.light(x, 1.7, 0.25, { color: 0x6f9cc0, i: 0.13, r: 2.6 }); for (const z of [0.8, 3.9, 5.4]) K.light(0.25, 1.7, z, { color: 0x6f9cc0, i: 0.13, r: 2.6 });
  // ---- on the tables: ash trays, bills under a glass, a folded paper, milk jug, spoons, crumbs, steam
  const ash = (x, y, z) => { K.cyl(0x3a6a5a, x, y + 0.012, z, 0.055, 0.045, 0.024, { ...G, seg: 12, open: true }); K.cyl(0x8a8478, x, y + 0.008, z, 0.046, 0.046, 0.004); for (const a of [0.4, 2.2]) K.rod(0xe8e0cc, [x, y + 0.016, z], [x + Math.cos(a) * 0.05, y + 0.026, z + Math.sin(a) * 0.05], 0.0045, { seg: 5 }); };
  const slip = (x, y, z, a) => K.box(PAPER, x, y + 0.002, z, 0.07, 0.002, 0.13, { ry: a, fine: 0, coat: 10 }), spoon = (x, y, z, a) => K.at(x, y + 0.006, z, a, () => { K.rod(STEEL, [0, 0, 0], [0.1, 0.004, 0], 0.003); K.ball(STEEL, 0.115, 0.004, 0, 0.018, 0.004, 0.011, G); });
  const jug = (x, y, z) => { K.cyl(CHINA, x, y + 0.035, z, 0.03, 0.036, 0.07, { ...G, seg: 12, open: true }); K.cyl(0xf4ecd8, x, y + 0.055, z, 0.028, 0.028, 0.003); K.ring(CHINA, x - 0.036, y + 0.035, z, 0.02, 0.005, { seg: 9 }); };
  const Y = 0.76, T = 0.763; // booths, round tables
  for (const [x, z] of [[1.95, 0.42], [3.86, 0.5], [5.83, 0.34]]) { ash(x - 0.16, Y, z); slip(x + 0.17, Y, z + 0.2, 0.3); spoon(x - 0.05, Y, z + 0.32, 0.7); K.steam(x + 0.1, Y + 0.1, z + 0.12, 3, 0.1, 0.32, 0.05); }
  for (const z of [2.67, 4.61]) { const x = W - 0.55; jug(x + 0.2, Y, z + 0.12); slip(x - 0.18, Y, z - 0.16, 1.2); ash(x - 0.36, Y, z + 0.15); K.steam(x - 0.05, Y + 0.1, z - 0.1, 3, 0.1, 0.32, 0.05); }
  for (const [x, z] of [[2.2, 3.55], [4.75, 3.55]]) { ash(x + 0.08, T, z - 0.2); jug(x - 0.06, T, z + 0.25); spoon(x + 0.18, T, z + 0.2, 2.1); slip(x - 0.3, T, z + 0.03, 0.4); K.steam(x + 0.22, T + 0.1, z + 0.12, 3, 0.1, 0.32, 0.05); for (let k = 0; k < 7; k++) K.ball(0xc8924a, x - 0.2 + K.jit(0.1), T + 0.002, z - 0.1 + K.jit(0.1), 0.004, 0.003, 0.004, { seg: 4 }); }
  K.at(4.9, T, 3.33, 0.5, () => { for (let k = 0; k < 4; k++) K.box(0xcfc7ae, K.jit(0.004), 0.004 + k * 0.005, 0, 0.2, 0.004, 0.28, { fine: 0, coat: 10 }); K.box(0x4a463c, 0, 0.025, -0.1, 0.17, 0.003, 0.03, { fine: 0 }); });
  // piping along the benches' edges, brass feet, buttons on the backs
  const seats = (x0, z0, turn) => K.at(x0, 0, z0, turn, () => { for (const [x, e] of [[0, 1], [1.9, -1]]) { K.rod(0xc9b98e, [x + e * 0.535, 0.492, 0.02], [x + e * 0.535, 0.492, 1.12], 0.009, G); K.rod(0xc9b98e, [x + e * 0.118, 1.165, 0.05], [x + e * 0.118, 1.165, 1.08], 0.008, G); for (let k = 0; k < 4; k++) for (const y of [0.75, 1.0]) K.ball(0x1f4a3e, x + e * 0.118, y, 0.14 + k * 0.28, 0.008, 0.014, 0.014, { ...G, seg: 6 }); K.box(0x3a2414, x + e * 0.29, 0.065, 0.56, 0.44, 0.07, 1.12, { coat: 2 }); } });
  for (const x of [1.0, 2.94, 4.88]) seats(x, 0.14, 0); for (const z of [1.72, 3.66]) seats(W - 0.15, z, -Math.PI / 2);
  // ---- walls: skirting, conduit and switches, a fan regulator, calendars, a price list, bills, coats and umbrellas, a shrine with its red lamp
  const skirt = (x, z, w, d) => K.box(0x2c4f45, x, F + 0.06, z, w, 0.12, d, G); skirt(W - 0.135, B / 2, 0.03, B - 0.2); skirt(0.13, (3.1 + 5.1) / 2, 0.03, 1.9); skirt(0.13, 0.75, 0.03, 1.3); skirt(4.65, B - 0.085, 0.7, 0.03); skirt(6.0, B - 0.085, 2.3, 0.03);
  const z = B - 0.088; K.rod(0xb8ac88, [4.86, 1.5, z], [4.86, H, z], 0.012); K.box(0x2a2420, 4.86, 1.45, z - 0.02, 0.2, 0.13, 0.04, G); for (const e of [-0.05, 0.05]) K.cyl(BRASS, 4.86 + e, 1.45, z - 0.045, 0.02, 0.02, 0.02, { rx: Math.PI / 2 }); K.rod(0xb8ac88, [W - 0.135, 2.92, 0.2], [W - 0.135, 2.92, B - 0.2], 0.011);
  const cal = (name, bg, day) => K.cell(`il-${name}`, 150, 220, (c, w, h) => { c.fillStyle = '#e6dcbc'; c.fillRect(0, 0, w, h); const g = c.createLinearGradient(0, 0, 0, 100); g.addColorStop(0, bg); g.addColorStop(1, '#d8b880'); c.fillStyle = g; c.fillRect(7, 7, w - 14, 96); c.fillStyle = 'rgba(30,26,22,0.65)'; c.beginPath(); c.moveTo(7, 103); for (let x = 7; x <= w - 7; x += 6) c.lineTo(x, 84 - 14 * Math.sin(x * 0.05 + day) - 6 * Math.sin(x * 0.17)); c.lineTo(w - 7, 103); c.fill(); c.fillStyle = '#e8d8a8'; c.beginPath(); c.arc(112, 32, 11, 0, 7); c.fill(); c.fillStyle = '#8a2418'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `700 62px Georgia,serif`; c.fillText(String(day), w / 2, 142); c.fillStyle = '#2a2a26'; c.font = `700 20px ${FONT}`; c.fillText('星期三', w / 2, 184); c.fillStyle = 'rgba(40,36,30,0.6)'; for (let k = 0; k < 14; k++) c.fillRect(16 + (k % 7) * 17, 198 + ((k / 7) | 0) * 8, 11, 3); c.fillStyle = 'rgba(120,80,30,0.18)'; c.fillRect(0, 0, w, h); });
  K.picture(cal('cal1', '#7a3a34', 17), 4.55, 1.68, z - 0.004, 0.36, 0.53, { ry: Math.PI, glow: 0.05 }); K.rod(0x2a1a12, [4.37, 1.95, z - 0.01], [4.73, 1.95, z - 0.01], 0.008);
  K.picture(cal('cal2', '#3a6a74', 17), W - 0.128, 2.08, 5.92, 0.32, 0.47, { ry: -Math.PI / 2, glow: 0.05 });
  // hooks by the kitchen door: a raincoat, a hat, two umbrellas in a drip tin
  K.box(WOOD, W - 0.14, 1.92, 5.85, 0.03, 0.09, 0.62); for (const e of [-0.22, 0, 0.22]) K.rod(BRASS, [W - 0.15, 1.92, 5.85 + e], [W - 0.23, 1.95, 5.85 + e], 0.008, G);
  const coat = (y0, l, w0, w1, zc, deep, f) => K.cloth(0x5a5f4a, (u, v) => [W - 0.17 - deep * Math.sin(u * Math.PI) - 0.022 * v * Math.sin(u * f) - 0.01 * v * Math.sin(u * 41), y0 - v * l - 0.12 * Math.abs(u - 0.5) ** 1.5 * (1 - v), zc + (u - 0.5) * (w0 + (w1 - w0) * Math.min(1, v * 2.2) ** 0.6) + 0.02 * Math.sin(v * 4)], 16, 8);
  coat(1.9, 1.02, 0.1, 0.36, 5.63, 0.07, 23); coat(1.8, 0.62, 0.05, 0.12, 5.47, 0.075, 9); coat(1.8, 0.6, 0.05, 0.12, 5.79, 0.075, 9); K.cloth(0x4c513e, (u, v) => [W - 0.225 - 0.045 * Math.sin(u * Math.PI), 1.94 - v * 0.17 + 0.03 * Math.sin(u * Math.PI), 5.63 + (u - 0.5) * (0.13 + 0.1 * v)], 8, 3); K.cyl(0x5a4a34, W - 0.22, 1.98, 6.07, 0.075, 0.09, 0.09, { seg: 14, coat: 4 }); K.cyl(0x5a4a34, W - 0.22, 1.935, 6.07, 0.14, 0.145, 0.008, { seg: 18, coat: 4 });
  K.cyl(0x4d7a74, W - 0.27, F + 0.24, 5.7, 0.11, 0.09, 0.48, { ...G, seg: 14, open: true }); for (const [e, c] of [[-0.03, 0x20262a], [0.04, 0x5a3a2c]]) { K.rod(c, [W - 0.27 + e, F + 0.05, 5.7], [W - 0.25 + e * 2, F + 0.72, 5.7 + e], 0.022); K.rod(WOOD, [W - 0.25 + e * 2, F + 0.72, 5.7 + e], [W - 0.25 + e * 2, F + 0.86, 5.7 + e], 0.01, G); }
  // shrine on its shelf high beside the hatch
  K.at(7.55, 2.42, z - 0.1, Math.PI, () => { K.box(0x5a1f16, 0, 0, 0, 0.42, 0.03, 0.22, G); K.box(0x7a2418, 0, 0.17, -0.07, 0.36, 0.32, 0.05, G); K.box(BRASS, 0, 0.17, -0.04, 0.24, 0.24, 0.01, G); for (const e of [-1, 1]) { K.cyl(0xb83a20, e * 0.14, 0.05, 0.03, 0.02, 0.026, 0.07, G); K.ball(0xff5a30, e * 0.14, 0.1, 0.03, 0.014, 0.022, 0.014, { m: 'glow', glow: 1.6, seg: 6 }); } K.cyl(BRASS, 0, 0.045, 0.05, 0.035, 0.03, 0.05, G); for (const e of [-0.01, 0, 0.012]) K.rod(0x8a3a20, [e, 0.06, 0.05], [e * 2.4, 0.17, 0.05], 0.0025, { seg: 3 }); for (const e of [-0.07, 0.07]) K.ball(0xd87a24, e, 0.045, 0.06, 0.026, 0.024, 0.026, { coat: 10, seg: 9 }); K.light(0, 0.12, 0.15, { color: 0xff5030, i: 0.09, r: 1.6 }); });
  // ---- counter: a wet cloth, spike of bills, tin of straws, condensed milk, a stack of saucers, hooks with cups under the first shelf
  const C = 1.0 - 0.02, Z = 5.15; K.cloth(0xb8b4a0, (u, v) => [1.38 + u * 0.24 + 0.01 * Math.sin(v * 9), C + 0.016 + 0.012 * Math.sin(u * 11 + v * 7) ** 2, Z + 0.06 + v * 0.16], 6, 5); for (let k = 0; k < 5; k++) K.cyl(CHINA, 2.62, C + 0.012 + k * 0.011, Z + 0.1, 0.07, 0.045, 0.012, { ...G, seg: 14 });
  for (let k = 0; k < 5; k++) { const x = 3.16 + (k % 3) * 0.08, y = C + 0.05 + (k > 2 ? 0.1 : 0); K.cyl([0xc8bfa0, 0x8a3428][k % 2], x + (k > 2 ? 0.04 : 0), y, Z + 0.42, 0.037, 0.037, 0.095, { ...G, seg: 12 }); K.cyl(STEEL, x + (k > 2 ? 0.04 : 0), y + 0.048, Z + 0.42, 0.036, 0.036, 0.004, { seg: 12 }); }
  K.cyl(0x7a3a28, 3.62, C + 0.05, Z + 0.1, 0.035, 0.035, 0.1, G); for (let k = 0; k < 8; k++) K.rod(k % 2 ? 0xe8dcc0 : 0xb85a40, [3.62 + K.jit(0.015), C + 0.05, Z + 0.1 + K.jit(0.015)], [3.62 + K.jit(0.035), C + 0.22, Z + 0.1 + K.jit(0.035)], 0.004, { seg: 4 });
  for (let k = 0; k < 14; k++) { const x = 0.45 + k * 0.17; if (Math.abs(x - 1.6) < 0.08) continue; K.rod(BRASS, [x, 1.33, B - 0.28], [x, 1.3, B - 0.28], 0.004, { seg: 4 }); K.cyl([CHINA, 0x9ab0a4][k % 3 ? 0 : 1], x, 1.262, B - 0.28, 0.034, 0.026, 0.055, { ...G, seg: 10, open: true, rz: 0.35 }); }
  K.box(0x2c2018, 2.2, 1.66, B - 0.09, 3.84, 0.7, 0.012, { coat: 11 }); // boarded back of the shelves
  // globes: brass collars and a dark ring where the glass meets them; smoke stains above
  for (const [x, zz] of GLOBES) { K.ring(0x8a6a30, x, GLOBE_Y + 0.115, zz, 0.056, 0.008, { rx: Math.PI / 2, seg: 14 }); K.steam(x, GLOBE_Y - 0.16, zz, 3, 0.62, 0.22, 0.08); } // smoke hanging in the light
  for (const [x, zz] of [[1.8, 5.5], [2.7, 5.5], [6.0, 5.9]]) K.steam(x, 1.75, zz, 3, 0.7, 0.8, 0.035); // and steam under the tubes
  // straw broom and pail in the corner behind the cold cabinet's side, a crate of empties by the counter end
  K.at(4.52, F, 6.12, 0, () => { K.cyl(0x7f8a8c, 0, 0.14, 0, 0.14, 0.1, 0.28, { ...G, seg: 14, open: true }); K.ring(STEEL, 0, 0.28, 0, 0.14, 0.006, { rx: Math.PI / 2, seg: 14 }); K.rod(0x8a6a40, [0.02, 0.05, 0.06], [0.06, 1.35, 0.15], 0.013); K.cloth(0xa8a08a, (u, v) => [-0.1 + u * 0.18, 0.29 - v * 0.16 + 0.02 * Math.sin(u * 8), -0.142], 4, 3); });
}

// One old sheet, foggy with steam: the mirrored ray still finds the room, but soft; silver gone at the edges, a gilt line, bands of breath.
export function foggyMirror(THREE, R) {
  const M = MIRROR, w = M.z1 - M.z0, h = M.y1 - M.y0, g = new THREE.PlaneGeometry(w, h).rotateY(-Math.PI / 2).translate(R.x0 + R.w - 0.145, 0.15 + (M.y0 + M.y1) / 2, R.z0 + (M.z0 + M.z1) / 2);
  const m = new THREE.ShaderMaterial({
    name: 'interiors.mirror',
    uniforms: { lo: { value: new THREE.Vector3(R.x0, 0.15, R.z0) }, hi: { value: new THREE.Vector3(R.x0 + R.w, 0.15 + R.h, R.z0 + R.back) }, globes: { value: GLOBES.map(([a, c]) => new THREE.Vector3(R.x0 + a, 0.15 + GLOBE_Y, R.z0 + c)) } },
    vertexShader: 'varying vec3 vP; varying vec2 vU; void main() { vP = position; vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 lo, hi; uniform vec3 globes[${GLOBES.length}]; varying vec3 vP; varying vec2 vU;
      float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
      float fb(vec2 p) { return n2(p) * 0.5 + n2(p * 2.1 + 3.0) * 0.27 + n2(p * 4.7 + 7.0) * 0.15 + n2(p * 11.0) * 0.08; }
      float band(float x, float a, float b, float s) { return smoothstep(a - s, a + s, x) * (1.0 - smoothstep(b - s, b + s, x)); }
      void main() {
        vec2 q = vU * vec2(${w.toFixed(3)}, ${h.toFixed(3)}); vec3 wob = vec3(0.0, fb(q * 2.0) - 0.5, fb(q * 2.0 + 9.0) - 0.5) * 0.035;
        vec3 v = normalize(vP - cameraPosition), r = reflect(v, normalize(vec3(-1.0, 0.0, 0.0) + wob)), inv = 1.0 / (r + vec3(1e-5));
        vec3 a = (lo - vP) * inv, b = (hi - vP) * inv, f = max(a, b); float t = min(f.x, min(f.y, f.z)); vec3 p = vP + r * t - lo; float s = 0.014 + 0.008 * t;
        float wall = band(p.y, 1.3, 3.0, s); vec3 c = mix(vec3(0.17, 0.18, 0.11), vec3(0.42, 0.31, 0.17), wall); // dado, distemper
        c = mix(c, vec3(0.46, 0.35, 0.20), smoothstep(${(R.h - 0.5).toFixed(2)}, ${R.h.toFixed(2)}, p.y)); c = mix(c, vec3(0.10, 0.10, 0.065), 1.0 - smoothstep(0.0, 0.5, p.y));
        float glass = band(p.y, 0.8, 2.55, s) * (t == f.z && r.z > 0.0 ? 0.0 : 1.0), al = t == f.x ? p.z : p.x, bars = smoothstep(0.42 - s * 0.6, 0.5, abs(fract(al / 0.93) - 0.5));
        // the night through the panes: lit fronts across the road, a red sign and a teal one, a transom under the eaves
        vec3 night = vec3(0.030, 0.042, 0.050) + vec3(0.42, 0.22, 0.075) * smoothstep(0.55, 0.85, n2(vec2(al * 2.0, floor(p.y * 2.6)))) * band(p.y, 0.95, 1.75, 0.12)
          + vec3(0.85, 0.11, 0.05) * smoothstep(0.66, 0.86, n2(vec2(al * 1.7, 7.0))) * band(p.y, 1.82, 2.3, 0.06 + s) + vec3(0.06, 0.55, 0.38) * smoothstep(0.66, 0.86, n2(vec2(al * 1.3 + 5.0, 11.0))) * band(p.y, 1.55, 2.02, 0.06 + s);
        bars = max(bars, max(band(p.y, 2.32, 2.39, s), 1.0 - smoothstep(0.86, 0.9, p.y)));
        c = mix(c, mix(night, vec3(0.045, 0.10, 0.07), bars), glass);
        if (t == f.z && r.z > 0.0) c = mix(c, vec3(0.20, 0.12, 0.06) * (0.6 + 0.8 * n2(vec2(p.x * 7.0, p.y * 4.0))), band(p.y, 1.3, 2.0, s) * step(p.x, 4.3));
        for (int i = 0; i < 8; i++) { float e = float(i); vec3 o = lo + vec3(1.3 + mod(e * 2.37, 5.2), 1.2, e < 5.0 ? 0.8 : 3.6); float d = dot(o - vP, r); if (d < 0.5) continue; vec3 k = vP + r * d - o; float soft = 0.05 + 0.012 * d, sh = length(k.xz);
          c = mix(c, mix(vec3(0.05, 0.075, 0.085), vec3(0.24, 0.20, 0.14), h2(vec2(e, 2.0))), (1.0 - smoothstep(0.17, 0.17 + 2.0 * soft, sh)) * (1.0 - smoothstep(-0.12, 0.0 + soft, k.y))); c = mix(c, mix(vec3(0.24, 0.14, 0.08), vec3(0.025), smoothstep(0.02, 0.10, k.y - 0.03)), 1.0 - smoothstep(0.07, 0.09 + 2.0 * soft, length(k - vec3(0.0, 0.06, 0.0)))); }
        float mist = 0.0; for (int i = 0; i < ${GLOBES.length}; i++) { vec3 o = globes[i] - vP; float d = dot(o, r); if (d > 0.0) { float e = length(o - r * d); c += vec3(1.7, 1.15, 0.58) * (1.0 - smoothstep(0.08, 0.17, e)) + vec3(0.55, 0.33, 0.14) * exp(-e * e * 9.0) * 0.45; mist += exp(-e * 2.0) * 0.12; } }
        // steam on the glass, thicker low down and wiped once with a sleeve; the silver behind it going at the edges
        float edge = min(min(q.x, ${w.toFixed(3)} - q.x), min(q.y, ${h.toFixed(3)} - q.y)), wipe = band(q.y + 0.16 * sin(q.x * 1.7 + 1.0), 0.42, 0.74, 0.07) * band(q.x, 0.9, 2.5, 0.25);
        float fog = clamp(0.04 + 0.26 * (1.0 - q.y / ${h.toFixed(3)}) + 0.32 * (fb(q * 3.0) - 0.5) + 0.2 * smoothstep(0.25, 0.0, edge) - 0.22 * wipe, 0.02, 0.5), run = smoothstep(0.80, 0.9, n2(vec2(q.x * 34.0, q.y * 0.9))) * (1.0 - 0.5 * wipe);
        c = mix(c * vec3(0.72, 0.69, 0.59), vec3(0.17, 0.14, 0.095) + mist * 0.45, fog * (1.0 - 0.6 * run));
        float gone = smoothstep(0.0, 0.05, fb(q * 14.0) - 0.56 - edge * 4.0) ; c = mix(c, vec3(0.055, 0.045, 0.032), gone * 0.85); c *= 1.0 - 0.25 * smoothstep(0.62, 0.7, n2(q * 60.0)) * smoothstep(0.5, 0.0, edge * 2.0);
        float line = 1.0 - smoothstep(0.004, 0.0055, abs(edge - 0.07)); c = mix(c, vec3(0.42, 0.28, 0.10), line * 0.8);
        for (int i = 1; i < 3; i++) { float x = abs(q.x - ${(w / 3).toFixed(4)} * float(i)); c *= 1.0 - 0.8 * (1.0 - smoothstep(0.001, 0.0035, x)); c += 0.10 * (1.0 - smoothstep(0.0, 0.004, abs(x - 0.007))); } // three sheets butted together
        c *= 0.86; c *= 0.55 + 0.45 * smoothstep(0.0, 0.05, edge); gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.name = 'interiors.mirror'; return mesh;
}
