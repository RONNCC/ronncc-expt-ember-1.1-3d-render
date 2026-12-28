// player.js — renders the living world purely from a recorded tape (no sim at render time) through a camera shot.
// URL: ?t=<sec>&shot=<name>&free=1&tape=<base>&res=WxH
//   shot  -> ./shots/<name>.json evaluated by camera/shot.js (catmull keys, follow actor, DoF)
//   tape  -> <base>.tape.json + <base>.tape.bin (default ./out/m1; ./out/opening20 for opening_* shots)
//   quality=low|medium|high|off -> real lamps around the walker (free mode only; steps down by itself when slow)
//   free=1 -> OrbitControls + time scrubber + "Copy shot key" for scouting new shots + walk mode (WASD/arrows, drag to look)
// Window API: __ready (Promise), __setTime(t) (sync render), __shot (shot JSON or null), __cam(t).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { evalShot } from './camera/shot.js';
import { groundAt, walkStep } from './camera/walk.js';
// keep both
import { parseTodStart, lightingAt } from './sim/time-of-day.js';
import { addShotKey, shotFromCamera, shotKeyFromCamera } from './camera/shot-authoring.js';
import { PAL, HEMI_I, MOON_I, STREET_I, FOG_NEAR, FOG_FAR, FOG_MIN_FAR, createWalkLights, makeGovernor } from './lighting.js';

import { installMist } from './mist.js';
installMist(THREE); // before any material compiles

const params = new URLSearchParams(location.search);
const FREE = params.get('free') === '1';
const PROCEDURAL = params.get('procedural') === '1'; // the old capsule figures; default is the skinned people
const SEED = 1723;
const VIEWS = ['signals', 'traffic', 'ferry', 'props', 'pedestrians', 'weather']; // actor modules, each optional
// Legacy palette (src/world3d scene.html + WORLD-CONTRACT §2): teal-slate night, warm neon, red umbrella the only saturated red.

window.__errors = [];
window.addEventListener('error', (e) => window.__errors.push(String(e.message || e.error || e)));

// Missing lane modules (not pushed yet) are skipped, not fatal: the player shows whatever exists.
async function tryImport(path) {
  try { return await import(path); } catch (e) { console.warn('skip', path, e.message); return null; }
}
async function fetchOk(url, kind) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return kind === 'json' ? r.json() : r.arrayBuffer();
}

const shotName = params.get('shot');
const shot = shotName ? await fetchOk(`./shots/${shotName}.json`, 'json').catch((e) => (console.warn(e.message), null)) : null;
const resParam = params.get('res')?.split('x').map(Number);
const [W, H] = resParam?.length === 2 ? resParam : shot?.res || [1280, 640];

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(W, H);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.25;
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(PAL.bg);
// Linear fog from FOG_NEAR so the harbour skyline (~450-660 m north) still reads; rain pulls the far end in, floored at FOG_MIN_FAR.
scene.fog = new THREE.Fog(PAL.fog, FOG_NEAR, FOG_FAR);
const camera = new THREE.PerspectiveCamera(40, W / H, 0.05, 5000);
camera.position.set(14, 6, 10);

// Districts (L2 crossing + harbour) merged via district/merge.js when present; else crossing alone.
const [crossingMod, harbourMod, farMod, lampsMod, skyMod, neonMod, mergeMod] = await Promise.all(
  ['./district/crossing.js', './district/harbour.js', './district/far.js', './district/streetlights.js', './district/sky.js', './district/neon-street.js', './district/merge.js'].map(tryImport));
const parts = [crossingMod, harbourMod, farMod, lampsMod, skyMod, neonMod].filter(Boolean).map((m) => m.buildDistrict(THREE, { seed: SEED }));
const district = mergeMod && parts.length > 1 ? mergeMod.mergeDistricts(THREE, ...parts) : parts[0] ?? null;
if (district) scene.add(district.group);
const skyDome = district?.group.getObjectByName('sky.dome');

// Night mood lights; neon spill only if the district carries no lights of its own.
const hemi = new THREE.HemisphereLight(PAL.sky, PAL.ground, HEMI_I);
scene.add(hemi);
const moon = new THREE.DirectionalLight(PAL.moon, MOON_I);
moon.position.set(-30, 40, -20);
scene.add(moon);
// Streetlamp rim: warm sodium low and to the side, so building edges catch a faint warm edge against the cool sky.
const street = new THREE.DirectionalLight(PAL.sodium, STREET_I);
street.position.set(20, 2, 34);
scene.add(street);
let districtLights = 0;
district?.group.traverse((o) => { if (o.isLight) districtLights++; });
if (!districtLights) {
  // neon at shop front / plaza gap / tram street, one warm sodium over the hero zebra (14,32)
  for (const [c, x, z] of [[PAL.neonA, 6, 43], [PAL.neonB, 30, 47], [PAL.neonA, 40, 62], [PAL.neonB, 8, 62], [PAL.sodium, 14, 32]]) {
    const l = new THREE.PointLight(c, 18, 26, 1.6);
    l.position.set(x, 4.5, z);
    scene.add(l);
  }
}

// Tape (L1) -> reader.at(t) -> Map(id -> {pos, quat, a}).
const tapeMod = await tryImport('./sim/tape.js');
const tapeBase = params.get('tape') || (shotName?.startsWith('opening_') ? './out/opening20' : './out/m1');
let tape = null, reader = null;
if (tapeMod) {
  try {
    const [json, bin] = await Promise.all([fetchOk(`${tapeBase}.tape.json`, 'json'), fetchOk(`${tapeBase}.tape.bin`, 'bin')]);
    tape = tapeMod.loadTape(json, bin);
    reader = new tapeMod.TapeReader(tape);
  } catch (e) { console.warn('no tape', e.message); }
}
// Time of day (?tod=<start>, or the tape's recorded tod when it has one): drives the lights,
// background, fog and exposure from tape time. Off -> the fixed night lighting above, untouched.
const TOD = parseTodStart(params.get('tod') ?? tape?.meta.tod);

// Actor views (L3/L4/L5/signals): render from tape state only.
const views = [];
for (const name of VIEWS) {
  if (name === 'pedestrians' && !PROCEDURAL && reader) continue;
  const m = await tryImport(`./actors/${name}.js`);
  if (!m?.createView || !tape) continue;
  try {
    const v = m.createView(THREE, district, tape.meta);
    if (v.ready) await v.ready;
    scene.add(v.group);
    views.push({ name, view: v });
  } catch (e) { console.warn('view', name, e.message); }
}
// The crowd: skinned people from assets/people.glb; ?procedural=1 shows the old InstancedMesh figures (pedestrians.js view).
let skinnedPeds = null;
if (!PROCEDURAL && reader) {
  const spMod = await tryImport('./skinned-peds.js');
  if (spMod?.createSkinnedPeds) {
    try {
      skinnedPeds = await spMod.createSkinnedPeds(reader, { district });
      scene.add(skinnedPeds.group);
      window.__skinnedPeds = skinnedPeds.count;
    } catch (e) { console.warn('view skinned_peds', e.message); }
  }
}

// Real lamps, one shadow map and a night to reflect, for walking only (time of day drives its own lights).
let walkLights = null;
const QUALITY_ASKED = params.get('quality');
if (FREE && !TOD && QUALITY_ASKED !== 'off' && lampsMod?.lampSites) {
  walkLights = createWalkLights(THREE, { scene, renderer, sites: lampsMod.lampSites(), hemi, moon, street,
    casters: [...views.filter((v) => ['traffic', 'pedestrians', 'props'].includes(v.name)).map((v) => v.view.group), ...(skinnedPeds ? [skinnedPeds.group] : [])],
    quality: QUALITY_ASKED ?? 'medium' });
}

// DoF preview: three's BokehPass (approximate thin-lens), only when the shot asks for it.
let composer = null, bokeh = null;
if (shot?.dof) {
  composer = new EffectComposer(renderer);
  composer.setPixelRatio(1);
  composer.setSize(W, H);
  composer.addPass(new RenderPass(scene, camera));
  bokeh = new BokehPass(scene, camera, { focus: 10, aperture: 0.0002, maxblur: 0.008 });
  composer.addPass(bokeh);
  composer.addPass(new OutputPass());
}
const SENSOR_H = 0.024; // full-frame 36x24 mm, matches the Blender camera
function applyDof(dof) {
  if (!bokeh || !dof) return;
  const f = SENSOR_H / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2); // focal length (m) from vertical fov
  bokeh.uniforms.focus.value = dof.focusDist;
  // BokehShader blur ~ aperture*(depth-focus) in uv; thin-lens CoC/sensorH ~ f^2/(N*S^2*sensorH)*(d-S) near focus.
  bokeh.uniforms.aperture.value = (f * f) / (dof.fstop * dof.focusDist * dof.focusDist * SENSOR_H);
}

const duration = tape?.meta.seconds ?? (shot ? shot.t1 : 60);
let curT = parseFloat(params.get('t') ?? shot?.t0 ?? 0) || 0;
const hud = document.getElementById('hud');

function setTime(t) {
  curT = Math.min(duration, Math.max(0, +t || 0));
  const state = reader ? reader.at(curT) : new Map();
  district?.update?.(curT); // closed-form water/ferris wheel, seek-safe
  // Camera first: views (rain) cull and fade by distance from it.
  let cam = null;
  if (shot && !(FREE && userCam)) {
    cam = evalShot(shot, curT, reader);
    camera.position.set(...cam.pos);
    camera.fov = cam.fov;
    camera.updateProjectionMatrix();
    camera.lookAt(...cam.target);
    if (controls) controls.target.set(...cam.target);
    applyDof(cam.dof);
  }
  for (const v of views) v.view.apply(state, curT, camera);
  if (skinnedPeds) skinnedPeds.apply(curT, camera);
  const w = state.get('weather');
  if (w) scene.fog.far = Math.max(FOG_MIN_FAR, FOG_FAR - 450 * w.a[0]); // heavier rain -> thicker air, floored so the street grid stays countable
  const L = lightingAt(curT, TOD);
  if (L) {
    if (skyDome) skyDome.visible = false; // the dome is a night storm; time of day paints its own sky
    // Deterministic time of day: pure function of tape time, so any seek gives the same frame.
    scene.background.setHex(L.bgColor);
    scene.fog.color.setHex(L.fogColor);
    scene.fog.near = L.fogNear;
    if (!w) scene.fog.far = L.fogFar; // rain already pulled the far end in above
    hemi.color.setHex(L.hemiSkyColor); hemi.groundColor.setHex(L.hemiGroundColor); hemi.intensity = L.hemiIntensity;
    moon.color.setHex(L.sunColor); moon.intensity = L.sunIntensity;
    moon.position.set(...L.sunDir).multiplyScalar(60);
    renderer.toneMappingExposure = L.exposure;
  }
  const viewNames = [...views.map((v) => v.name), ...(skinnedPeds ? ['skinned_peds'] : [])];
  hud.textContent = `t=${curT.toFixed(2)}${shot ? ' ' + shot.name : ''} views:${viewNames.join(',') || '-'}${reader ? '' : ' (no tape)'}`;
  if (scrub) { scrub.value = curT; tlabel.textContent = curT.toFixed(2); }
  render();
  return cam;
}
// Walking skips DoF: the shot's focus distance means nothing from a walker's eye.
const render = () => (walkLights?.update(camera.position), composer && !walking ? composer.render() : renderer.render(scene, camera));

// Free-cam scouting: user orbit wins once they drag; scrubber/play drive world time only.
let controls = null, userCam = false, walking = false, scrub = null, tlabel = null;
if (FREE) {
  controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(14, 1, 32);
  controls.addEventListener('start', () => { userCam = true; });
  controls.addEventListener('change', render);
  document.getElementById('free').style.display = 'flex';
  scrub = document.getElementById('scrub');
  tlabel = document.getElementById('tlabel');
  scrub.max = duration;
  scrub.oninput = () => setTime(+scrub.value);
  let playing = false, last = 0;
  const playBtn = document.getElementById('play');
  playBtn.onclick = () => { playing = !playing; playBtn.textContent = playing ? 'pause' : 'play'; last = performance.now(); };
  let prev = performance.now(), wasMoving = false;
  const govern = walkLights && !QUALITY_ASKED ? makeGovernor(walkLights.quality) : null; // an asked-for quality is kept
  const tick = (now) => {
    requestAnimationFrame(tick);
    const steady = wasMoving ? (now - prev) / 1000 : 0; // seconds per drawn frame while walking
    const moved = wasMoving = walking && stepWalk(Math.min(0.05, (now - prev) / 1000));
    if (moved && steady) { const q = govern?.(steady); if (q) walkLights.setQuality(q); }
    prev = now;
    if (playing) {
      const nt = curT + (now - last) / 1000; last = now;
      setTime(nt > duration ? 0 : nt);
    } else if (moved) setTime(curT); // not just render(): views cull by camera position
  };
  requestAnimationFrame(tick);
  const r3 = (v) => [+v.x.toFixed(2), +v.y.toFixed(2), +v.z.toFixed(2)];
  document.getElementById('copykey').onclick = () => {
    const key = JSON.stringify({ t: +curT.toFixed(3), pos: r3(camera.position), target: r3(controls.target), fov: +camera.fov.toFixed(1) });
    console.log(key);
    document.getElementById('key').textContent = key;
    navigator.clipboard?.writeText(key).catch(() => {});
  };

  // Shot authoring panel: scrub the tape, aim the free camera, collect keys, export shot JSON (camera/shot.js schema).
  const author = document.getElementById('author');
  const shotname = document.getElementById('shotname');
  const camread = document.getElementById('camread');
  const keycount = document.getElementById('keycount');
  const shotjson = document.getElementById('shotjson');
  const snapshot = () => ({ t: curT, pos: camera.position, target: controls.target, fov: camera.fov });
  const readCam = () => {
    const s = snapshot();
    camread.textContent = `t=${s.t.toFixed(2)} pos:${r3(s.pos)} target:${r3(s.target)} fov:${s.fov.toFixed(1)}`;
  };
  // OrbitControls keeps the camera aimed at its target, so the target is what the camera looks at.
  const refresh = () => { keycount.textContent = `${keys.length} keys`; readCam(); };
  let keys = [];
  author.style.display = 'flex';
  document.getElementById('addkey').onclick = () => {
    keys = addShotKey(keys, shotKeyFromCamera(snapshot()));
    refresh();
  };
  document.getElementById('exportshot').onclick = () => {
    try {
      shotjson.value = JSON.stringify(shotFromCamera({ name: shotname.value, ...snapshot(), keys }), null, 2);
      navigator.clipboard?.writeText(shotjson.value).catch(() => {});
    } catch (e) { shotjson.value = String(e.message); }
  };
  controls.addEventListener('change', readCam);
  refresh();

  // Walk mode: feet stay on the district walkable, eye 1.65 m above. controls.target tracks a point ahead,
  // so shot keys/export stay right while walking and orbit resumes from the same view on exit.
  const EYE = 1.65, SPEED = 2.5, LOOK = 0.004; // m, m/s, rad per dragged px
  const MOVES = { KeyW: [1, 0], ArrowUp: [1, 0], KeyS: [-1, 0], ArrowDown: [-1, 0], KeyD: [0, 1], ArrowRight: [0, 1], KeyA: [0, -1], ArrowLeft: [0, -1] };
  const held = new Set();
  const walkBtn = document.getElementById('walk');
  let feet, yaw, pitch, orbitFov;
  const aim = () => {
    camera.position.set(feet[0], feet[1] + EYE, feet[2]);
    camera.rotation.set(pitch, yaw, 0, 'YXZ');
    camera.getWorldDirection(controls.target).multiplyScalar(4).add(camera.position);
    readCam();
  };
  const stepWalk = (dt) => {
    let f = 0, s = 0;
    for (const code of held) { f += MOVES[code][0]; s += MOVES[code][1]; }
    f = Math.sign(f); s = Math.sign(s); // W + ArrowUp together is not double speed
    if (!f && !s) return false;
    const d = (SPEED * dt) / Math.hypot(f, s), sin = Math.sin(yaw), cos = Math.cos(yaw);
    feet = walkStep(district, feet, (s * cos - f * sin) * d, (-f * cos - s * sin) * d);
    aim();
    return true;
  };
  walkBtn.hidden = !district;
  walkBtn.setAttribute('aria-pressed', 'false');
  walkBtn.onclick = () => {
    walking = !walking;
    controls.enabled = !walking;
    author.style.display = walking ? 'none' : 'flex';
    walkBtn.setAttribute('aria-pressed', String(walking));
    held.clear();
    if (walking) {
      userCam = true;
      orbitFov = camera.fov;
      camera.fov = 55;
      feet = [38, groundAt(district.walkable, 38, 23) ?? 0.15, 23]; // pavement north of the main road
      yaw = Math.PI; pitch = 0; // face south, across the road
      aim();
    } else camera.fov = orbitFov;
    camera.updateProjectionMatrix();
    walkBtn.textContent = `${walking ? 'exit walk' : 'walk'} (WASD/arrows, drag to look)`;
    setTime(curT);
  };
  addEventListener('keydown', (e) => {
    // macOS sends no keyup for keys released while Cmd is down, so drop them all.
    if (e.metaKey || e.ctrlKey) return held.clear();
    if (!walking || !MOVES[e.code] || e.target.matches('input[type=text], textarea')) return;
    e.preventDefault(); // arrows would also move a focused scrubber
    held.add(e.code);
  });
  addEventListener('keyup', (e) => held.delete(e.code));
  addEventListener('blur', () => held.clear());
  renderer.domElement.addEventListener('pointerdown', (e) => { if (walking) renderer.domElement.setPointerCapture(e.pointerId); });
  renderer.domElement.addEventListener('pointermove', (e) => {
    if (!walking || !(e.buttons & 1)) return;
    yaw -= e.movementX * LOOK;
    pitch = THREE.MathUtils.clamp(pitch - e.movementY * LOOK, -1.4, 1.4);
    aim();
    render();
  });
}

window.__shot = shot;
window.__setTime = setTime;
window.__cam = (t) => (shot ? evalShot(shot, t, reader) : null);
window.__scene = scene; window.__camera = camera; window.__district = district; window.__reader = reader; window.__render = render;
setTime(curT);
window.__ready = Promise.resolve(true);
