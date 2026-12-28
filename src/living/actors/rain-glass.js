// Wet window glass. Water has no colour of its own: it only bends the light that comes through the pane.
//   beads  each one is a small strong lens, so it shows what is behind the pane upside down; some hang on a thin run,
//          and now and then one lets go and slides
//   film   a thin uneven layer left by the runs. Its ridges follow the runs (down, and back along the airflow), so it
//          smears every light at right angles to them, in long faint fans; between the patches the pane is wiped clear
// The layout (beadSpec, bandSpec) is data; beadAt and filmAt are pure functions of it and of time. The live view bends a
// copy of the frame drawn so far, which costs no second render. Blender builds the same water from the group's
// userData (extras in the glTF) in sandbox/living/rain_glass.py: keep beadAt, filmAt and fanAt equal there.

export const BEAD = 8; // numbers per bead: x, y, radius, run above it, slide length, period (s), phase, wetness it needs
export const BAND = 5; // numbers per film patch: x, y, half length, half height, amount
export const glassClock = { t: { value: 0 }, wet: { value: 1 } }; // set once a frame, shared by every pane

const rng = (seed) => () => { // mulberry32
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const r4 = (x) => +x.toPrecision(4);
const smooth = (a, b, x) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); };

// density: beads per square metre. Most are about a millimetre; a few are big enough to hang and slide.
export function beadSpec(seed, w, h, density = 240) {
  const r = rng(seed), out = [];
  for (let i = Math.round(w * h * density); i > 0; i--) {
    const big = r(), rad = 0.001 + 0.0025 * big ** 2.5, slides = big > 0.86, hangs = big > 0.6 && r() < 0.6;
    const row = [(r() - 0.5) * (w - 0.02), (r() - 0.5) * (h - 0.02), rad, hangs ? 0.006 + 0.026 * r() ** 2 : 0,
      slides ? 0.05 + 0.2 * r() : 0, 14 + 22 * r(), r(), 0.15 + 0.7 * r()];
    out.push(...row.map(r4));
  }
  return out;
}
// The airflow leans the runs back, and the smear lies across the ridges they leave: both slopes come from lean.
export const runLean = (lean) => -0.45 * lean;
// Where bead i is at time t: {x, y, r, tail}. A slider swells, lets go, slides, and is gone at the end of its period.
export function beadAt(b, i, t, lean = 0) {
  const [x, y, r, tail, slide, period, phase] = b.slice(i * BEAD, i * BEAD + 7);
  if (!slide) return { x, y, r, tail };
  const u = (((t / period + phase) % 1) + 1) % 1, s = slide * smooth(0.5, 0.95, u);
  return { x: x - runLean(lean) * s, y: y - s, r: r * smooth(0, 0.3, u) * (1 - smooth(0.95, 1, u)), tail: Math.min(s, 0.045) };
}

export function bandSpec(seed, w, h) {
  const r = rng(seed ^ 0x51ed), out = [];
  for (let i = Math.ceil(w * h * 7); i > 0; i--) out.push(...[(r() - 0.5) * w, (r() - 0.5) * h, 0.22 + 0.4 * r(), 0.014 + 0.034 * r() ** 2, 0.35 + 0.65 * r()].map(r4));
  return out;
}
// Direction (radians from the pane's x axis) in which the film smears light at (x, y); lean is the mean.
export const fanAt = (lean, x, y) => lean + 0.09 * Math.sin(1.7 * x + 5 * y) + 0.05 * Math.sin(4.3 * x - 3 * y + 1);
// Film thickness 0..1. The patches lie along the smear.
export function filmAt(bands, lean, x, y) {
  let f = 0.06;
  const c = Math.cos(lean), s = Math.sin(lean);
  for (let i = 0; i < bands.length; i += BAND) {
    const dx = x - bands[i], dy = y - bands[i + 1], a = (dx * c + dy * s) / bands[i + 2], b = (dy * c - dx * s) / bands[i + 3];
    const q = a * a + b * b;
    if (q < 9) f += bands[i + 4] * Math.exp(-q);
  }
  return Math.min(1, f);
}

// ---------- live view ----------

const COMMON = `
uniform sampler2D tScene; uniform vec2 uRes; uniform float uLinear;
vec3 dec(vec3 c) { return uLinear > 0.5 ? c : c * c * (1.0 + 2.0 * c * c * c * c); } // undo the display curve, roughly
vec3 enc(vec3 c) { return uLinear > 0.5 ? c : min(vec3(1.0), sqrt(c / (1.0 + 0.6 * c))); }
vec2 toUv(vec4 c) { return c.xy / c.w * 0.5 + 0.5; }`;
// clip position is linear in the pane plane, so a fragment can project any other point of the pane, i.e. any other ray
const VARY = 'varying vec4 vClip; varying vec2 vP; varying float vD; flat varying vec4 vCx; flat varying vec4 vCy;';
const PLACE = `vec4 place(vec2 p) {
  mat4 m = projectionMatrix * modelViewMatrix; vP = p; vCx = m[0]; vCy = m[1];
  vD = max(0.05, abs((inverse(modelMatrix) * vec4(cameraPosition, 1.0)).z)); // eye to pane
  return vClip = m * vec4(p, 0.0, 1.0);
}`;

const FILM_VS = `${VARY} varying vec2 vUv; ${PLACE}
void main() { vUv = uv; gl_Position = place(position.xy); }`;
const FILM_FS = `${VARY} varying vec2 vUv; ${COMMON}
uniform sampler2D tFilm; uniform float uLean, uWet;
void main() {
  vec2 uv = toUv(vClip);
  float film = texture2D(tFilm, vUv).r * uWet;
  vec2 bend = film * vec2(sin(vP.x * 210.0 + 9.0 * sin(vP.y * 23.0)), 0.5 * sin(vP.y * 160.0 + 7.0 * sin(vP.x * 31.0))) * 0.001;
  vec3 col = dec(textureLod(tScene, toUv(vClip + (bend.x * vCx + bend.y * vCy) * vD), 0.9 * film).rgb);
  float a = uLean + 0.09 * sin(1.7 * vP.x + 5.0 * vP.y) + 0.05 * sin(4.3 * vP.x - 3.0 * vP.y + 1.0);
  vec4 along = (cos(a) * vCx + sin(a) * vCy) * vD;
  float px = length(toUv(vClip + along * 0.01) * uRes - uv * uRes) * 100.0; // pixels per radian
  vec3 glare = vec3(0.0);
  float s = 0.03, fan = max(0.0, film - 0.08);
  if (fan > 0.0) for (int k = 0; k < 7; k++) { // the clear parts cost two lookups
    float w = s / pow(1.0 + s * s * 8.0, 1.5), lod = log2(max(1.0, 0.45 * s * px));
    for (float g = -1.0; g < 2.0; g += 2.0) {
      vec2 q = toUv(vClip + along * (s * g));
      vec2 in2 = smoothstep(vec2(0.0), vec2(0.06), q) * smoothstep(vec2(0.0), vec2(0.06), 1.0 - q);
      vec3 c = dec(textureLod(tScene, q, lod).rgb);
      glare += w * in2.x * in2.y * max(vec3(0.0), c - 0.06);
    }
    s *= 1.6;
  }
  gl_FragColor = vec4(enc(col + 0.6 * fan * glare), 1.0);
}`;

const BEAD_VS = `${VARY} varying vec2 vQ; varying float vTail, vR, vFade; uniform float uT, uWet, uLean; uniform vec2 uRes; attribute vec4 a; attribute vec4 b; ${PLACE}
void main() {
  float r = a.z, tail = a.w; vec2 c = a.xy, down = vec2(-0.45 * uLean, 1.0); // runLean
  if (b.x > 0.0) { // beadAt
    float u = fract(uT / b.y + b.z), s = b.x * smoothstep(0.5, 0.95, u);
    c -= down * s; tail = min(s, 0.045); r *= smoothstep(0.0, 0.3, u) * (1.0 - smoothstep(0.95, 1.0, u));
  }
  r *= step(b.w, uWet);
  vR = max(r, 1e-6); vTail = tail / vR;
  vQ = vec2(position.x * 1.1, position.y < 0.0 ? -1.1 : 1.1 + vTail);
  gl_Position = place(c + vQ * r + vec2(down.x, 0.0) * max(0.0, vQ.y) * r);
  float px = r * projectionMatrix[1][1] * uRes.y * 0.5 / gl_Position.w; // radius on screen: too small to draw fades away
  vFade = smoothstep(0.2, 0.7, px);
}`;
const BEAD_FS = `${VARY} varying vec2 vQ; varying float vTail, vR, vFade; ${COMMON}
void main() {
  float up = clamp(vQ.y / max(vTail, 0.001), 0.0, 1.0), rho = length(vQ), w = 0.42 * (1.0 - 0.75 * up);
  bool run = vQ.y > 0.0 && vTail > 1.0 && vQ.y < vTail && abs(vQ.x) < w;
  if (rho > 1.0 && !run) discard;
  vec2 lens = rho < 1.0 ? vQ * (1.0 + 0.6 * rho * rho) : vec2(vQ.x / w * 0.9, 0.0);
  float k = 0.26; // less than the 0.42 of the Blender side: the frame holds only what is near the view
  vec2 uv = toUv(vClip - (lens.x * vCx + lens.y * vCy) * k * vD);
  uv = 1.0 - abs(1.0 - mod(uv, 2.0)); // light from outside the frame: the frame folded over stands in for it
  float lod = min(6.0, log2(max(1.0, k * vD / vR * (rho < 1.0 ? 0.6 : 0.3))));
  vec3 c = dec(textureLod(tScene, uv, lod).rgb) * 1.5 * (1.0 - 0.7 * smoothstep(0.75, 1.0, rho < 1.0 ? rho : 0.0));
  gl_FragColor = vec4(enc(c), vFade * (rho < 1.0 ? 1.0 : 0.8 * (1.0 - up)));
}`;

let screen = null; // copy of the frame, shared by all panes
function grab(THREE, renderer, u) {
  const rt = renderer.getRenderTarget(), size = renderer.getDrawingBufferSize(new THREE.Vector2());
  if (rt) size.set(rt.width, rt.height);
  const type = rt ? rt.texture.type : THREE.UnsignedByteType;
  if (!screen || screen.type !== type || screen.image.width !== size.x || screen.image.height !== size.y) {
    screen?.dispose();
    screen = new THREE.FramebufferTexture(size.x, size.y);
    Object.assign(screen, { type, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
  }
  const gl = renderer.getContext();
  renderer.state.activeTexture(gl.TEXTURE0); // three skips this when the copy is still bound there from the last pane
  renderer.copyFramebufferToTexture(screen);
  // three fills the smaller copies only for textures it uploads itself
  renderer.state.bindTexture(gl.TEXTURE_2D, renderer.properties.get(screen).__webglTexture);
  gl.generateMipmap(gl.TEXTURE_2D);
  renderer.state.unbindTexture();
  u.tScene.value = screen; u.uRes.value.copy(size); u.uLinear.value = rt ? 1 : 0;
}

// Water on a w x h pane in the local xy plane. front: nobody can look out through it, so the back is never drawn. lean: slope of the smear in radians (negative = falls
// towards +x, which is right when the vehicle drives towards +x).
export function createWetGlass(THREE, { w, h, seed = 1, lean = -0.2, density = 240, front = false }) {
  const g = new THREE.Group(); g.name = 'wetGlass';
  const beads = beadSpec(seed, w, h, density), bands = bandSpec(seed, w, h);
  g.userData.wetGlass = { w, h, lean, beads, bands };
  const nx = Math.min(1024, Math.round(w * 100)), ny = Math.max(8, Math.round(h * 100)), data = new Uint8Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) data[j * nx + i] = 255 * filmAt(bands, lean, ((i + 0.5) / nx - 0.5) * w, ((j + 0.5) / ny - 0.5) * h);
  const tFilm = new THREE.DataTexture(data, nx, ny, THREE.RedFormat);
  Object.assign(tFilm, { magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, unpackAlignment: 1, needsUpdate: true });
  const uniforms = { tScene: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uLinear: { value: 0 }, tFilm: { value: tFilm }, uLean: { value: lean }, uT: glassClock.t, uWet: glassClock.wet };
  const mat = (vertexShader, fragmentShader) => new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, transparent: true, depthWrite: false, side: front ? THREE.FrontSide : THREE.DoubleSide, toneMapped: false });
  const film = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat(FILM_VS, FILM_FS));
  const eye = new THREE.Vector3();
  film.onBeforeRender = (renderer, scene, cam) => { if (!front || film.worldToLocal(eye.setFromMatrixPosition(cam.matrixWorld)).z > 0) grab(THREE, renderer, uniforms); };
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); geo.setIndex([0, 1, 2, 0, 2, 3]);
  const ib = new THREE.InstancedInterleavedBuffer(new Float32Array(beads), BEAD);
  geo.setAttribute('a', new THREE.InterleavedBufferAttribute(ib, 4, 0)); geo.setAttribute('b', new THREE.InterleavedBufferAttribute(ib, 4, 4));
  geo.instanceCount = beads.length / BEAD;
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Math.hypot(w, h) / 2);
  const drops = new THREE.Mesh(geo, mat(BEAD_VS, BEAD_FS));
  film.name = 'wetGlass.film'; drops.name = 'wetGlass.beads';
  film.renderOrder = 4; drops.renderOrder = 5; // after the street, the pane's tint and the rain, so all of them get bent
  for (const m of [film, drops]) { m.userData.liveOnly = true; g.add(m); }
  return g;
}
