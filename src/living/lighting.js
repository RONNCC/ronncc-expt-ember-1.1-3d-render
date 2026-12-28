// Night lighting for the living world: palette, rig strengths and a pure separation model.
// No renderer import (colours are 0xRRGGBB ints), so the test can pin the value steps.
// Teal-slate sky, cool moon fill, warm sodium street rim: the legacy night palette, re-valued.

import { WALKING } from './district/walking.js';
import { PRESETS, below } from './quality.js';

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
// The number of lights is fixed per quality level: changing it makes three.js recompile every material. points: on the walking page the
// small lamps that the places and the tram bring along are lent out in the same way; left alone, the tram's lamp going out of sight did just that.
export const QUALITY = {
  low: { lamps: 2, points: 1, shadow: 0, env: true },
  fewer: { lamps: 2, points: 3, shadow: 1024, env: true },
  medium: { lamps: 3, points: 5, shadow: 1024, env: true },
  high: { lamps: 5, points: 5, shadow: 2048, env: true },
};
export const LAMP_REACH = 32; // m from the walker at which a lamp's light has faded to nothing
// On the walking page the lamps are lower, a pale amber, and shine wide enough and lean back enough (lean, m at the ground) to light the fronts behind them (near: the one with the
// shadow map, whose map would get too coarse); signs and shop fronts do the rest, and what no light
// reaches is a dark blue green in which one still sees where one walks.
const FOOT = { cd: 62, color: 0xffd3a0, decay: 2.0, angle: 1.48, quay: 1.12, near: 1.2, lean: 1.9, hemi: 0.7, sky: 0x5f97a6, ground: 0x24343a, moon: 0.76, moonColor: 0x86b4c4, env: 0.5, card: 12 };
const LAMP_CD = WALKING ? FOOT.cd : 85, LAMP_Y = 4.8;

// The lamps' arms reach over the road from the pavement: which way (z) the houses are. North pavement of the main road: north; the others: south.
// The quay's lamps (z < 0) hang straight and shine narrower: without a shadow map they would light the tea house through its wall.
export const towardsWall = (z) => (z < 0 ? 0 : z < 30 ? -1 : 1);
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

// The walk's own governor (walk-page.js): one ladder from best to cheapest for each preset of quality.js. First the picture gives up
// the points nobody misses (down to one per screen point), then, unless the visitor chose the preset (keep), what the next preset down does without and what can change while walking:
// samples a point (the largest single step), discs in the wet ground, figures, facets, lamps; then the lens (bloom, focus).
// Then some sharpness. On a rung the frame time is averaged over WINDOW frames. Slow: one down. Smooth for `wait` seconds: one up; if
// that turns out too much, back down and wait four times as long before the next try, so it does not swing to and fro.
// The first EARLY seconds it does not take its time: a dozen slow frames are enough, and very slow ones take two rungs at once.
const EARLY = 3;
const UNDER = [0.84, 0.7, 0.55]; // shares of the preset's smallest size
export function rungsOf(preset, { most = 1.5, keep = false, area = 1.3 } = {}) {
  const P = PRESETS[preset], large = Math.min(1, Math.sqrt(1.6 * P.px / (P.size.at(-1) ** 2 * area))), next = keep ? preset : below(preset), N = PRESETS[next], out = [];
  const sizes = P.size.filter((s) => s <= most).map((s) => +(s * large).toFixed(2)); if (!sizes.length) sizes.push(most); // a very large window gets fewer points per screen point
  const least = sizes.at(-1), own = { live: preset, lights: P.lights }, less = { live: next, lights: N.lights };
  for (const size of sizes) out.push({ size, lens: P.lens, ...own });
  if (next !== preset && P.lens && N.lens) out.push({ size: least, lens: true, ...less }); // with it go the four samples a point: the largest single step
  if (P.lens) out.push({ size: least, lens: false, ...(N.lens ? less : own) });
  if (next !== preset && !(P.lens && N.lens)) out.push({ size: least, lens: false, ...less });
  for (const k of UNDER) if (least * k >= 0.45) out.push({ size: +(least * k).toFixed(2), lens: false, ...less });
  return out;
}
// area: millions of CSS points in the window. A walk starts one below the finest size, where there is one.
export function makeWalkGovernor({ preset = 'medium', most = 1.5, area = 1.3, keep = false, slow = 22, smooth = 18, window = 40, settle = 25, wait = 10 } = {}) {
  const rungs = rungsOf(preset, { most, keep, area }), top = 0;
  let at = rungs[1].size < rungs[0].size && rungs[1].live === preset ? 1 : 0, n = 0, sum = 0, rest = 4, good = 0, since = Infinity, hold = wait, age = 0, long = 0;
  return {
    get now() { return rungs[at]; }, rungs,
    frame(ms) { // -> the rung to change to, or null
      if (ms > 250 && ++long < 4) { n = sum = 0; return null; } // a hitch or a hidden tab says nothing; four in a row do
      if (ms <= 250) long = 0; const early = age < EARLY; age += Math.min(ms, 250) / 1000; since += ms / 1000;
      if (rest > 0) { rest--; return null; } // the change itself is not what a frame costs
      n++; sum += ms; if (n < (long ? 1 : early ? 12 : window)) return null;
      const mean = sum / n; good = mean < smooth ? good + sum / 1000 : 0; n = sum = 0;
      if (early && mean <= 30) { n = sum = 0; return null; } // not clearly slow: measured properly afterwards
      if (mean > slow && at < rungs.length - 1) { at = Math.min(rungs.length - 1, at + (mean > 60 ? 2 : 1)); hold = since < 20 ? Math.min(hold * 4, 640) : hold; since = Infinity; }
      else if (good >= hold && at > top) { at--; since = 0; } else return null;
      good = 0; rest = early || long ? 6 : settle; long = 0; return rungs[at];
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

// Lights out of reach cost nothing: three works out the whole surface for each lamp of the scene, however far away it is.
export function installReach(THREE) {
  const C = THREE.ShaderChunk, call = 'RE_Direct( directLight, geometryPosition', k = 'lights_fragment_begin';
  if (!C?.[k]?.includes(call) || C[k].includes(`if ( directLight.visible ) ${call}`)) return false;
  let n = 0; C[k] = C[k].replaceAll(call, (m) => (n++ < 2 ? `if ( directLight.visible ) ${m}` : m)); return true; // point and spot lamps; the moon shines everywhere
}

// The small lamps of the places: [position, colour x strength, reach, decay] of the `n` that matter most to the eye, fading at the edge of the pool.
export function smallLamps(THREE, scene) {
  const all = []; scene.traverse((o) => { if (o.isPointLight) all.push(o); });
  for (const o of all) { o.updateWorldMatrix(true, false); o.visible = false; }
  const list = all.map((o) => { let moves = false; for (let p = o.parent; p; p = p.parent) if (/traffic|ferry/.test(p.name)) moves = true; return { o, moves, p: new THREE.Vector3().setFromMatrixPosition(o.matrixWorld), d: 0 }; });
  return (pos, pool) => {
    for (const s of list) {
      let on = true; if (s.moves) { s.p.setFromMatrixPosition(s.o.matrixWorld); for (let p = s.o.parent; p; p = p.parent) if (!p.visible) on = false; }
      s.d = on && s.p.y > -1 ? Math.max(0, Math.hypot(s.p.x - pos.x, s.p.z - pos.z) - s.o.distance) + 1 : 1e6;
    }
    list.sort((a, b) => a.d - b.d); const edge = list[pool.length]?.d ?? 1e6;
    for (let i = 0; i < pool.length; i++) {
      const l = pool[i], s = list[i]; if (!s || s.d >= 1e6) { l.intensity = 0; continue; }
      l.position.copy(s.p); l.color.copy(s.o.color); l.distance = s.o.distance; l.decay = s.o.decay; l.intensity = s.o.intensity * Math.min(1, (edge - s.d) / (0.15 * edge));
    }
  };
}

export function createWalkLights(THREE, { scene, renderer, sites, casters = [], hemi, moon, street, quality = 'medium' }) {
  const group = new THREE.Group(); group.name = 'walk.lights'; scene.add(group);
  let level = null, lamps = [], coming = null;
  if (WALKING) installReach(THREE);
  const small = WALKING && THREE.PointLight ? smallLamps(THREE, scene) : null; let points = [];
  const pointsFor = (Q) => (small ? Array.from({ length: Q.points }, () => Object.assign(new THREE.PointLight(0xffffff, 0, 10, 2), { name: 'walk.point' })) : []);
  const lampsFor = (Q) => Array.from({ length: Q.lamps }, (_, i) => {
      const l = new THREE.SpotLight(WALKING ? FOOT.color : PAL.sodium, 0, LAMP_REACH, i || !Q.shadow ? (WALKING ? FOOT.angle : 1.35) : WALKING ? FOOT.near : 1.12, 0.9, WALKING ? FOOT.decay : 1.8);
      l.name = `walk.lamp${i}`;
      if (i === 0 && Q.shadow) {
        l.castShadow = true;
        l.shadow.mapSize.set(Q.shadow, Q.shadow);
        l.shadow.camera.near = 0.4; l.shadow.camera.far = 16;
        l.shadow.bias = -0.0008; l.shadow.normalBias = 0.03; l.shadow.radius = 4;
      }
      return l;
    });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; // without a lamp that casts one it costs nothing
  const setQuality = (q) => {
    coming = null; level = QUALITY[q] ? q : 'medium';
    for (const l of lamps) { group.remove(l, l.target); l.shadow.dispose?.(); l.dispose(); }
    lamps = lampsFor(QUALITY[level]); for (const l of lamps) group.add(l, l.target);
    for (const l of points) { group.remove(l); l.dispose(); } points = pointsFor(QUALITY[level]); if (points.length) group.add(...points);
  };
  // Another number of lamps is another program for every lit material, and compiling them all at once stops the picture for a second.
  // So they are made ready a few at a time, against a stand-in scene with the new lamps, while the old lamps go on shining; then swapped.
  const prepare = (q) => {
    if (!QUALITY[q] || q === level) { coming = null; return; } if (coming?.q === q) return;
    const ghost = new THREE.Scene(), seen = new Set(), todo = [];
    ghost.environment = scene.environment; ghost.environmentIntensity = scene.environmentIntensity; ghost.fog = scene.fog;
    scene.traverseVisible((o) => { if (o.isLight && o.parent !== group) { const l = o.clone(false); if (l.shadow && !o.castShadow) l.castShadow = false; ghost.add(l); } });
    for (const l of [...lampsFor(QUALITY[q]), ...pointsFor(QUALITY[q])]) ghost.add(l);
    scene.traverse((o) => {
      if (!(o.isMesh || o.isPoints || o.isLine || o.isSprite)) return;
      for (const m of [].concat(o.material)) {
        if (!m?.isMeshStandardMaterial && !m?.isMeshLambertMaterial && !m?.isMeshPhongMaterial) continue; // the others know no lamps
        const key = [m.uuid, !!o.isInstancedMesh, !!o.instanceColor, !!o.isSkinnedMesh, o.receiveShadow, !!o.geometry.attributes.color, o.geometry.attributes.color?.itemSize, !!o.geometry.attributes.uv].join();
        if (!seen.has(key)) { seen.add(key); todo.push([o, m]); }
      }
    });
    coming = { q, ghost, todo, programs: new Set(), waited: 0 };
  };
  // One frame's share of that work. -> true when the new lamps have just been lit.
  const step = (camera, budget = 5) => {
    if (!coming) return false;
    const { ghost, todo, programs } = coming, t0 = performance.now();
    while (todo.length && performance.now() - t0 < budget) {
      const [o, m] = todo.pop(), kids = o.children; o.children = [];
      const dress = o.name.startsWith('district.'); if (dress) o.onBeforeRender(); // the ground hangs its textures on only while it is drawn (ground.js)
      try { renderer.compile(o, camera, ghost); const p = renderer.properties.get(m).currentProgram; if (p) programs.add(p); } finally { if (dress) o.onAfterRender(); o.children = kids; }
    }
    if (todo.length) return false;
    if (coming.waited++ < 600) for (const p of programs) if (p.isReady?.() === false) return false;
    setQuality(coming.q); return true;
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
  if (WALKING) { hemi.intensity = FOOT.hemi; hemi.color?.setHex(FOOT.sky); hemi.groundColor?.setHex(FOOT.ground); moon.intensity = FOOT.moon; moon.color?.setHex(FOOT.moonColor); street.visible = false; }
  setQuality(quality);
  const shade = { x: 0, z: 0 };
  return {
    group, shade, // shade: where the lamp with the shadow stands
    get quality() { return level; }, get waiting() { return coming?.q ?? null; },
    setQuality, prepare, step,
    update(pos) {
      nearestLamps(sites, pos.x, pos.z, lamps.length).forEach((s, i) => {
        const l = lamps[i];
        l.position.set(s.x, LAMP_Y, s.z); l.target.position.set(s.x, 0, s.z + (WALKING ? FOOT.lean * towardsWall(s.z) : 0));
        if (WALKING) l.angle = s.z < 0 ? FOOT.quay : i === 0 && l.castShadow ? FOOT.near : FOOT.angle;
        l.intensity = LAMP_CD * s.k;
        if (i === 0) { shade.x = s.x; shade.z = s.z; l.shadow.autoUpdate = s.k > 0; } // a dark lamp needs no shadow map
      });
      small?.(pos, points);
    },
  };
}
