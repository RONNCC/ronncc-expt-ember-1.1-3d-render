// Night lighting for the living world: palette, rig strengths and a pure separation model.
// No renderer import (colours are 0xRRGGBB ints), so the test can pin the value steps.
// Teal-slate sky, cool moon fill, warm sodium street rim: the legacy night palette, re-valued.

import { WALKING } from './district/walking.js';

export const PAL = {
  bg: 0x0e161b,     // sky behind the skyline: the darkest value in frame
  fog: 0x151f26,    // one step above bg, so far buildings keep a silhouette instead of melting
  sky: 0x6f93a3,    // hemisphere sky (moonlit air)
  ground: 0x232c31, // hemisphere ground bounce: the floor that stops under-faces going black
  moon: 0x9db4c4,
  neonA: 0xff4a6e, neonB: 0x3fc6d8, sodium: 0xffc98a,
};
export const HEMI_I = 0.9, MOON_I = 0.6, STREET_I = 0.3;
export const FOG_NEAR = 220, FOG_FAR = 900, FOG_MIN_FAR = 600;

const lin = (hex) => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255].map((v) => v / 255);
const lum = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const mix = (a, b, u) => a.map((v, i) => v + (b[i] - v) * u);

// Relative luminance of a surface lit by the night rig (hemisphere fill + moon + street rim).
// ny: normal Y (-1 down .. 1 up); toMoon/toStreet: normal dot light direction, clamped at 0.
function litLuma(albedo, ny, toMoon, toStreet) {
  const hemi = mix(lin(PAL.ground), lin(PAL.sky), 0.5 + 0.5 * ny).map((v) => v * HEMI_I);
  const moon = lin(PAL.moon), street = lin(PAL.sodium);
  const e = hemi.map((v, i) => v + moon[i] * MOON_I * Math.max(0, toMoon) + street[i] * STREET_I * Math.max(0, toStreet));
  return lum(e.map((v, i) => v * albedo[i]));
}

// The three surfaces a night frame must keep apart: sky (unlit), a building wall and the road.
// Wall / road albedos are the district's representative materials (crossing.js walls[2], asphalt).
export function lightingSeparation() {
  const wall = [0x8a / 255, 0x7f / 255, 0x68 / 255];
  const road = [0x2b / 255, 0x33 / 255, 0x3a / 255];
  return {
    sky: lum(lin(PAL.bg)),
    road: litLuma(road, 1, 0.74, 0.2),
    wall: litLuma(wall, 0, 0.66, 0.5),
  };
}

// ---------------------------------------------------------------------------- walking view
// Real lamps around the walker. The film gets its lights in Blender (sandbox/living/look_lights.py); here a small pool of
// spot lights is lent to the nearest street lamps, one of them with a shadow map, and a painted night is reflected in
// wet and metal surfaces. Only free/walk mode uses it, so shots and the film export never see these lights.
// The number of lights is fixed per quality level: changing it makes three.js recompile every material.
export const QUALITY = {
  low: { lamps: 2, shadow: 0, env: true },
  fewer: { lamps: 2, shadow: 1024, env: true },
  medium: { lamps: 3, shadow: 1024, env: true },
  high: { lamps: 5, shadow: 2048, env: true },
};
export const LAMP_REACH = 32; // m from the walker at which a lamp's light has faded to nothing
// On the walking page the lamps are lower and amber and fall off fast; signs and shop fronts do the rest, and what no light
// reaches is a dark blue green in which one still sees where one walks.
const FOOT = { cd: 60, color: 0xffab5e, decay: 2.1, angle: 1.2, hemi: 0.66, sky: 0x5f97a6, ground: 0x24343a, moon: 0.76, moonColor: 0x86b4c4, env: 0.5, card: 12 };
const LAMP_CD = WALKING ? FOOT.cd : 85, LAMP_Y = 4.8;

// Nearest sites first, each with a strength 0..1 that is 0 at the pool's edge, so a lamp never pops when it is swapped.
export function nearestLamps(sites, x, z, n, reach = LAMP_REACH) {
  const d = sites.map(([sx, sz], i) => ({ i, x: sx, z: sz, d: Math.hypot(sx - x, sz - z) })).sort((a, b) => a.d - b.d || a.i - b.i);
  const edge = Math.min(reach, d[n]?.d ?? reach); // the first lamp left out: the pool must be dark there
  return d.slice(0, n).map((s) => { const u = Math.min(1, Math.max(0, (edge - s.d) / (0.35 * edge || 1))); return { ...s, k: u * u * (3 - 2 * u) }; });
}

// One step down when the walk drops below about 33 frames a second for a second or so; never back up (no flicker).
export function makeGovernor(level, order = ['low', 'medium', 'high']) {
  let n = 0, sum = 0;
  return (dt) => {
    if (dt > 0.25) return null; // a background tab, not a slow frame
    n++; sum += dt;
    if (n < 45) return null;
    const slow = sum / n > 0.030, at = order.indexOf(level);
    n = sum = 0;
    return slow && at > 0 ? (level = order[at - 1]) : null;
  };
}

// The walk's own governor (walk-page.js), one ladder from best to cheapest. First the picture gives up the points nobody misses
// (down to one per screen point), then lamps, then some sharpness, and the lamp's shadow only near the end.
// On a rung the frame time is averaged over WINDOW frames. Slow: one down. Smooth for `wait` seconds: one up; if that turns out
// too much, back down and wait four times as long before the next try, so it does not swing to and fro.
export const RUNGS = [{ size: 1.5, lights: 'medium' }, { size: 1.25, lights: 'medium' }, { size: 1, lights: 'medium' }, { size: 1, lights: 'fewer' }, { size: 0.84, lights: 'fewer' }, { size: 0.7, lights: 'fewer' }, { size: 0.7, lights: 'low' }, { size: 0.55, lights: 'low' }];
// The lens (walk-lens.js) is on at the rung a walk starts from and above; below it comes the same rung without, so it is the first to go.
export function makeWalkGovernor({ most = 1.5, slow = 22, smooth = 18, window = 40, settle = 25, wait = 10 } = {}) {
  const plain = RUNGS.filter((r, i) => r.size <= most || (i === RUNGS.length - 1)), top = 0, first = Math.max(0, plain.findIndex((r) => r.size <= 1.25));
  const rungs = [...plain.slice(0, first + 1).map((r) => ({ ...r, lens: true })), ...plain.slice(first).map((r) => ({ ...r, lens: false }))];
  let at = first, n = 0, sum = 0, rest = settle, good = 0, since = Infinity, hold = wait;
  return {
    get now() { return rungs[at]; }, rungs,
    frame(ms) { // -> the rung to change to, or null
      if (ms > 250) { n = sum = 0; return null; } // a hitch or a hidden tab says nothing
      since += ms / 1000;
      if (rest > 0) { rest--; return null; } // new lights are being compiled
      n++; sum += ms; if (n < window) return null;
      const mean = sum / n; good = mean < smooth ? good + sum / 1000 : 0; n = sum = 0;
      if (mean > slow && at < rungs.length - 1) { at++; hold = since < 20 ? Math.min(hold * 4, 640) : hold; since = Infinity; }
      else if (good >= hold && at > top) { at--; since = 0; } else return null;
      good = 0; rest = settle; return rungs[at];
    },
  };
}

// A few glowing cards in a teal night: enough for paint, glass and water to have something to mirror.
function nightRoom(THREE) {
  const room = new THREE.Scene();
  const card = (color, k, w, h, x, y, z) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m);
  };
  room.background = new THREE.Color(0x0b1a22);
  card(0x23485a, 1, 60, 30, 0, 26, 0);                                   // cloud lit by the city
  card(0x05090b, 1, 60, 60, 0, -8, 0);                                   // the road
  for (const s of [-1, 1]) {
    card(0xffb468, 5, 9, 2.2, s * 6, 0.5, 12); card(0xffc98a, 4, 8, 2, s * 7, 0.3, -12); // shop fronts
    card(WALKING ? FOOT.color : PAL.sodium, WALKING ? FOOT.card : 22, 1.1, 1.1, s * 9, 7, 4);                          // street lamps
  }
  card(0xff2a30, 7, 1.4, 6, -13, 5, 6); card(0x2affa8, 6, 1.4, 6, 13, 5, -5); card(0xd8f4ff, 5, 1.2, 5, 13, 6, 7); // signs
  return room;
}

export function createWalkLights(THREE, { scene, renderer, sites, casters = [], hemi, moon, street, quality = 'medium' }) {
  const group = new THREE.Group(); group.name = 'walk.lights'; scene.add(group);
  let level = null, lamps = [];
  const setQuality = (q) => {
    const Q = QUALITY[q] ?? QUALITY.medium;
    level = QUALITY[q] ? q : 'medium';
    for (const l of lamps) { group.remove(l, l.target); l.shadow.dispose?.(); l.dispose(); }
    lamps = Array.from({ length: Q.lamps }, (_, i) => {
      const l = new THREE.SpotLight(WALKING ? FOOT.color : PAL.sodium, 0, LAMP_REACH, i || !Q.shadow ? (WALKING ? FOOT.angle : 1.35) : 1.12, 0.9, WALKING ? FOOT.decay : 1.8);
      l.name = `walk.lamp${i}`;
      if (i === 0 && Q.shadow) {
        l.castShadow = true;
        l.shadow.mapSize.set(Q.shadow, Q.shadow);
        l.shadow.camera.near = 0.4; l.shadow.camera.far = 16;
        l.shadow.bias = -0.0008; l.shadow.normalBias = 0.03; l.shadow.radius = 4;
      }
      group.add(l, l.target);
      return l;
    });
    renderer.shadowMap.enabled = !!Q.shadow;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  };
  if (THREE.PMREMGenerator && QUALITY[quality]?.env !== false) {
    const gen = new THREE.PMREMGenerator(renderer), room = nightRoom(THREE);
    scene.environment = gen.fromScene(room, 0.03).texture;
    scene.environmentIntensity = WALKING ? FOOT.env : 0.55;
    room.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
    gen.dispose();
  }
  // People and vehicles cast; the ground and walls only receive (the merged street is too heavy to draw twice).
  for (const c of casters) c.traverse((o) => { if (o.isMesh && !o.userData.noShadow && ![].concat(o.material).some((m) => m.transparent || m.isMeshBasicMaterial)) o.castShadow = o.receiveShadow = true; });
  scene.traverse((o) => { if (o.isMesh && /asphalt|zebra|paint|sidewalk|pavement|paving|kerb|road|ground/i.test(`${o.name} ${[].concat(o.material)[0]?.name}`)) o.receiveShadow = true; });
  // The lamps and the reflections now do part of the work of the flat fill.
  hemi.intensity *= 0.55; moon.intensity *= 0.7; street.intensity = 0;
  if (WALKING) { hemi.intensity = FOOT.hemi; hemi.color?.setHex(FOOT.sky); hemi.groundColor?.setHex(FOOT.ground); moon.intensity = FOOT.moon; moon.color?.setHex(FOOT.moonColor); }
  setQuality(quality);
  const shade = { x: 0, z: 0 };
  return {
    group, shade, // shade: where the lamp with the shadow stands
    get quality() { return level; },
    setQuality,
    update(pos) {
      nearestLamps(sites, pos.x, pos.z, lamps.length).forEach((s, i) => {
        const l = lamps[i];
        l.position.set(s.x, LAMP_Y, s.z); l.target.position.set(s.x, 0, s.z);
        l.intensity = LAMP_CD * s.k;
        if (i === 0) { shade.x = s.x; shade.z = s.z; l.shadow.autoUpdate = s.k > 0; } // a dark lamp needs no shadow map
      });
    },
  };
}
