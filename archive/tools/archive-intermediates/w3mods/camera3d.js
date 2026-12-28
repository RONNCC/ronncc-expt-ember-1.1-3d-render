// camera3d.js — ONE camera author (contract §5). Canonical export: build.
// Exports: build(THREE,scene,R)->{group,update,anchors:{},refs,cameraAt,cuts},
//   cameraAt(t[,R]) standalone pure (re-resolves R live per call), CUTS (S1–S18),
//   ANCHORS (fallback registry — only names camera actually calls, live coords),
//   FALLBACK_TRAJECTORIES (ferry/hero/tram when R absent).
// No placeholder anchors: build returns anchors:{} and update is a no-op;
// camera tracks live zone objects via R (refs.tinGrp, refs.walker,
// refs.passingTram, refs.litWindow, harbour.ferryTrack, street.tram, ...).
// note: extB 'tin' anchor is parent of tinGrp and lerps ground->lap, but
// integrators may pass a static tin — so S18 probes refs.tinGrp first.
// Design fov = 40 for EVERY key (§5.1 forced-fov lesson; never >40, never set
// camera.fov here). pos/lookAt are plain [x,y,z] metres in main world (§3);
// ext-C keys (t>=105) are ext-C local (§3.1, ported from ext60-c cameraAt).
// S16/S17/S18(<105) port ext60-b cameraAtExtB E1/E2/E3 keys/coords.
// COORDINATION (see report): props sheet yaw reset for S3 south camera,
// harbour ferry path adoption for S1, tram passingTram retime for S5.

const FPS = 30, END = 122.767, FOV = 40;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, u) => a + (b - a) * u;
const smooth = (u) => u * u * (3 - 2 * u);
const V3 = (a) => [a[0], a[1], a[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const blend3 = (a, b, w) => { const u = clamp(w, 0, 1); return a.map((v, k) => lerp(v, b[k], u)); };
const ss01 = (t, a, b) => smooth(clamp((t - a) / (b - a), 0, 1));

// ---- cuts (§1): [shot, firstFrame, firstFrameOfNext] -----------------------
const CUT_DEFS = [
  [1, 0, 188], [2, 188, 405], [3, 405, 585], [4, 585, 720], [5, 720, 1058],
  [6, 1058, 1230], [7, 1230, 1328], [8, 1328, 1545], [9, 1545, 1620],
  [10, 1620, 1740], [11, 1740, 1845], [12, 1845, 1950], [13, 1950, 2175],
  [14, 2175, 2318], [15, 2318, 2535], [16, 2535, 2685], [17, 2685, 2843],
  [18, 2843, 3683],
];
export const CUTS = CUT_DEFS.map(([shot, f0, f1]) => ({
  shot, startFrame: f0, endFrame: f1 - 1,
  t0: f0 / FPS, t1: Math.min(f1 / FPS, END),
}));

// ---- fallback anchor registry (§3.2 names; contract coords where proven) --
// Only names cameraAt calls (plus harbour.alleyGap/ferris, extc.tree kept as
// live-coord registry entries for other readers). street.marketStall deleted:
// live name is fruitSign [18,2.6,77.65] (stall [18,0,79] + [0,2.6,-1.35]).
export const ANCHORS = {
  'harbour.ferryTrack': [-78, 2.5, -255], 'harbour.ferris': [-45, 30, -438],
  'harbour.alleyGap': [38, 0, 32],
  'crossing.hero': [16, 1.9, 40],
  'shop.mapProp': [11.8, 1.05, 47.4],
  'street.tram': [14, 2, 60.6], 'fruitSign': [18, 2.6, 77.65],
  'shoreline.plaque': [19.5, 0.09, 98],
  'banyan.planter': [20, 0.45, 108], 'banyan.roots': [20.3, 0.52, 108.6],
  'tin': [20.45, 0.52, 108.95], 'litWindow': [40.4, 5, 38],
  'extc.tree': [-2, 0, 3.6],
};

// ---- fallback trajectories (used only when R/anchor absent) ----------------
// ferry x: S1 segment + S11 segment (separate passes, as filmed).
export const FALLBACK_TRAJECTORIES = {
  // S1 screen-solved x (33%@0 -> 57-58%@6.267 at frozen S1 pos): harbour must adopt.
  ferryX: [[0, -78], [2, -60], [5, -22], [6.267, -9], [58, 20], [59.5, 75]],
  hero: [[6.267, 16, 1.9, 40], [9.9, 16.9, 1.9, 38.1], [13.5, 17.6, 1.9, 36.1]],
  tramX: [[19.5, -2], [24, 14], [27.3, 22], [31.5, 32], [35.267, 78]],
};

// generic key-track over [[t, v...]...] with optional easing
function track(t, keys, ease) {
  if (t <= keys[0][0]) return keys[0].slice(1);
  const last = keys[keys.length - 1];
  if (t >= last[0]) return last.slice(1);
  for (let i = 0; keys.length - 1 > i; i++) {
    if (t >= keys[i][0] && keys[i + 1][0] >= t) {
      let u = (t - keys[i][0]) / (keys[i + 1][0] - keys[i][0]);
      if (ease === 'smooth') u = smooth(u);
      return keys[i].slice(1).map((v, k) => lerp(v, keys[i + 1][k + 1], u));
    }
  }
  return last.slice(1);
}
const track3 = (t, keys, ease) => track(t, keys, ease);
const track1 = (t, keys, ease) => track(t, keys, ease)[0];

// ---- anchor resolution ------------------------------------------------------
function vecOf(o, out) {
  if (!o) return null;
  if (Array.isArray(o)) return [o[0] || 0, o[1] || 0, o[2] || 0];
  const p = o.position || o;
  if (typeof p.x === 'number') return [p.x, p.y || 0, p.z || 0];
  return null;
}
function makeResolver(R, THREE) {
  const tmp = THREE ? new THREE.Vector3() : null;
  return (name, yOff = 0) => {
    const o = R?.anchors?.[name] || R?.refs?.[name];
    let v = null;
    if (o && tmp && typeof o.getWorldPosition === 'function') {
      try { o.getWorldPosition(tmp); v = [tmp.x, tmp.y, tmp.z]; } catch { v = vecOf(o); }
    } else v = vecOf(o);
    if (!v) v = V3(ANCHORS[name] || [0, 0, 0]);
    return [v[0], v[1] + yOff, v[2]];
  };
}

// ---- per-shot cameras (all at fov 40) ---------------------------------------
function shotCam(shot, t, res) {
  switch (shot) {
    case 1: { // harbour night: near-frozen (2m truck only); look derived from live ferryTrack
      // harbour must adopt solved path x -78@0 -> -9@6.267 (see FALLBACK_TRAJECTORIES)
      const fx = track1(t, FALLBACK_TRAJECTORIES.ferryX.filter(k => k[0] <= 6.267));
      const live = res('harbour.ferryTrack');
      const ferry = Math.abs(live[0] - fx) > 0.5 && res.hasLive?.('harbour.ferryTrack')
        ? live : [fx, 2.5, -255];
      const pos = track3(t, [[0, -46, 5.5, -135], [6.267, -44, 5.8, -134]], 'linear'); // integrator: closer to ferry track so ferry reads 22%w
      const d = Math.max(50, Math.abs(ferry[2] - pos[2]));
      const wVis = 2 * d * 0.728, hVis = 2 * d * 0.364; // tan(20)=.364, aspect 2
      const pct = track1(t, [[0, 33], [2, 40], [5, 52], [6.267, 57.5]], 'linear');
      const look = [ferry[0] + ((50 - pct) / 100) * wVis, ferry[1] + 0.15 * hVis, ferry[2]];
      return { pos, look };
    }
    case 2: { // top-down crossing: pull-up 80deg-down, yaw rotates, tracks hero
      const heroLive = res('crossing.hero');
      const hero = res.hasLive?.('crossing.hero') ? heroLive
        : track3(t, FALLBACK_TRAJECTORIES.hero, 'linear');
      // Ø1.2m canopy (r0.6): dist = 1.2/(2*tan20deg*pct) -> 46%@6.267=3.58, 13%@9.9=12.68, 8%@13.5=20.60
      const slant = track1(t, [[6.267, 3.58], [7, 4.1], [8, 6.6], [9, 10.5], [9.9, 12.68], [11, 16.2], [13.5, 20.6]], 'linear');
      const u = clamp((t - 6.267) / 7.233, 0, 1);
      const az = lerp(0.17, 0.62, u); // horizontal offset dir rotates S -> SE
      const horiz = slant * Math.cos((80 * Math.PI) / 180);
      const heroY = res.hasLive?.('crossing.hero') ? hero[1] + 1.9 : hero[1]; // collision fix (6): live anchor is ground datum, canopy at +1.9
      const pos = [hero[0] + horiz * az, heroY + slant * Math.sin((80 * Math.PI) / 180),
        hero[2] + horiz * Math.sqrt(Math.max(0, 1 - az * az))];
      const look = [hero[0] + 0.8 * u, heroY - 0.4, hero[2] - lerp(0.5, 1.4, u)];
      return { pos, look };
    }
    case 3: { // map CU -> pull-back SOUTH of mapProp (sheet yaw 0; props fixer2 resets sheet)
      const M = res('shop.mapProp');
      const pos = add(M, track3(t, [[13.5, 0.1, 0.75, 0.38], [16.5, 0.15, 1.6, 0.8], [19.5, 0.2, 1.75, 0.88]], 'smooth')); // integrator v4: steep top-down (sheet fills frame, was foreshortened band)
      const lookOff = track3(t, [[13.5, -0.35, 0, 0], [16.5, -0.1, 0, 0], [19.5, 0, 0, 0]], 'smooth');
      return { pos, look: add(M, lookOff) };
    }
    case 4: { // tram interior OTS: ride track E, look SE out window at neon signs
      const pos = track3(t, [[19.5, -3.6, 2.6, 59.6], [24, 12.4, 2.45, 60.2]], 'linear');
      const look = track3(t, [[19.5, 20, 2.2, 76], [24, 48, 2.3, 76]], 'linear');
      return { pos, look };
    }
    case 5: { // tram window: pos derived live from street.tram anchor 24-31.2, day tail after
      // anchor world y=2 is a tram-interior datum; camera height is absolute y=2.6 inside tram.
      const tw = res.hasLive?.('street.tram') ? res('street.tram')
        : [track1(t, FALLBACK_TRAJECTORIES.tramX), 2, 60.6];
      const ridePos = [tw[0] - 1.6, 2.6, tw[2] - 1.0];
      const tail0 = [track1(31.2, FALLBACK_TRAJECTORIES.tramX) - 1.6, 2.6, 59.6]; // collision fix (1): capture tail start once (was recomputed from moving anchor)
      const pos = t < 31.2 ? ridePos
        : track3(t, [[31.2, ...tail0], [35.267, 78, 2.1, 60.8]], 'linear');
      const dayLook = track3(t, [
        [24, 38, 2.4, 76], [27.3, 50, 2.5, 76], [28.8, 56, 2.6, 76],
        [31.2, 62, 2.8, 76], [32.5, 72, 3.0, 76], [35.267, 112, 3.2, 76],
      ], 'linear');
      const passingC = res.hasLive?.('passingTram') ? add(res('passingTram'), [0, 2, 0])
        : [track1(t, [[28.8, 44], [31.2, 20]]), 2, 63.2];
      const wPass = ss01(t, 28.8, 29.3) * (1 - ss01(t, 31.2, 32.5));
      return { pos, look: blend3(dayLook, passingC, wPass) };
    }
    case 6: { // Wing Kee: man ~31%->34%h (dist 7.8->7.0m). fgWoman needs cam+[2.4,-3.9] (dist4.6m, xoff2.4): street must re-derive her from THESE keys (she hardcodes old camX/camZ)
      return {
        pos: track3(t, [[35.267, 15.8, 2.2, 64.5], [41, 15.9, 2.2, 63.7]]), // integrator v4: dist ~12m shop full-height; scene hides street panel in S7 only
        look: [18.6, 3.2, 52],
      };
    }
    case 7: { // pocket-watch ECU locked-off (watches z~50.6 after props fix; focus=dist ~1.71m)
      return { pos: [16.1, 1.75, 54.45], look: [16.12, 1.55, 52.15] }; // collision fix (2): watches moved to z52.35 in props; camera shifted +1.55z preserving v5 framing
    }
    case 8: { // Wing Kee wide locked-off; look panned +1.5x so FG woman (20.5,74.5) enters right edge
      return { pos: [16, 2.4, 77.5], look: [19, 2.3, 52] }; // integrator v4: pitch down, shop centred vertically
    }
    case 9: { // fruit market: critique start keys (woman x19.5@80 near axis) -> solved push-in end
      const pos = track3(t, [[51.5, 25, 1.6, 88], [54, 21, 1.4, 84]], 'smooth'); // integrator v4: closer, fruit fills frame; look pans L as she exits
      const look = track3(t, [[51.5, 23, 1.4, 79], [54, 18, 1.6, 77.65]], 'smooth');
      return { pos, look };
    }
    case 10: { // aerial canyon: shallow 35-42deg down, look E (signs z48.7/71.3, tiny x55->40, taxi x62->22)
      const pos = track3(t, [[54, -6, 16, 62], [58, 26, 12, 62]], 'linear');
      const look = track3(t, [[54, 12, 0, 62], [58, 44, 0, 62]], 'linear');
      return { pos, look };
    }
    case 11: { // alley: proven start [38,2.8,44], pitch-up look, pan right to live litWindow
      const win = res.hasLive?.('litWindow') ? res('litWindow') : [40.4, 5, 38];
      const look = track3(t, [[58, 34, 8.5, -20], [58.5, 34, 8.5, -20], [61.467, ...win]], 'smooth');
      return { pos: [37, 2.8, 38], look }; // integrator P0-2: was inside canyon building street:389
    }
    case 12: { // extA S12: map CU held close, look = live mapProp (offsets = extA abs - registry M)
      const M = res('shop.mapProp');
      const pos = add(M, track3(t, [[61.5, 0, 1.5, 0.72], [63.25, 0.03, 1.42, 0.68], [65, 0.06, 1.35, 0.64]], 'linear')); // integrator v4: steep top-down like S3 (was band)
      return { pos, look: V3(M) };
    }
    case 13: { // extA S13: glitter -> tilt-down, look blends to live plaque 66.5-67.5
      const P = res('shoreline.plaque');
      const pos = track3(t, [[65, 19.5, 1.0, 103], [66.5, 19.8, 1.6, 102.5],
        [67.5, 20.2, 3.6, 100.8], [70, 20.1, 3.2, 100.4], [72.5, 20, 2.9, 100.2]], 'smooth'); // integrator: closer, plaque bigger
      const look = track3(t, [[65, 19.5, 0, 93], [66.5, 19.5, 0, 95], [67.5, ...P], [72.5, ...P]], 'smooth');
      return { pos, look };
    }
    case 14: { // extA S14: low feet tracking behind walker; look = live walker + ahead offset
      const pos = track3(t, [[72.5, 19, 0.5, 93.9], [74, 19.4, 0.5, 96.1],
        [75.5, 19.5, 0.5, 96.5], [77.267, 19.7, 0.5, 98.8]], 'smooth');
      const look = res.hasLive?.('walker') ? add(res('walker'), [0.1, 0.12, 0.3])
        : track3(t, [[72.5, 19.45, 0.12, 95.8], [74, 19.85, 0.12, 98],
            [75.5, 19.95, 0.12, 98.4], [77.267, 20.15, 0.12, 100.7]], 'smooth');
      return { pos, look };
    }
    case 15: { // extA S15: banyan reveal NE eye-level (absolute extA keys)
      const pos = track3(t, [[77.267, 29, 2.6, 88], [80.5, 29.5, 2.6, 88.5], [84.5, 30, 2.6, 89]], 'smooth'); // integrator v4: back+up, canopy in frame
      const look = track3(t, [[77.267, 15, 3.6, 110], [80.5, 21.2, 2.8, 108], [84.5, 21.6, 2.4, 108]], 'smooth'); // collision fix (5): off trunk axis
      return { pos, look };
    }
    case 16: { // extB E1: roots ECU ~1m from tin (tinG SE of roots), slow push
      const Rt = res('banyan.roots');
      const tinG = [Rt[0] + 0.15, Rt[1] + 0.05, Rt[2] + 0.35];
      const pos = track3(t, [[84.5, 19.72, 0.82, 109.62], [89.5, 19.85, 0.78, 109.45]], 'smooth');
      return { pos, look: tinG };
    }
    case 17: { // extB E2: lid macro, dist 0.42->0.35@90-92 ->0.30 (tin ~0.34m, elev ~62deg)
      const Rt = res('banyan.roots');
      const tinG = [Rt[0] + 0.15, Rt[1] + 0.05, Rt[2] + 0.35];
      const d = t < 90 ? lerp(0.42, 0.35, ss01(t, 89.5, 90)) : t < 92 ? 0.35 : lerp(0.35, 0.30, ss01(t, 92, 94.767));
      const dir = [-0.15, 0.82, 0.45], dl = Math.hypot(dir[0], dir[1], dir[2]);
      return { pos: tinG.map((v, k) => v + (dir[k] / dl) * d), look: tinG };
    }
    default: { // 18: extB E3 held tin -> pull-back (<105), extC ported keys (>=105)
      if (t >= 105) { // ext60-c cameraAt: pos [0.4,2.05,10.6]->[0.55,2,11.1], look [0.4,2.45,-30]
        const u = clamp((t - 105) / 17.767, 0, 1), dd = smooth(u);
        return { pos: [0.3 + 0.15 * dd, 1.45 - 0.05 * dd, 7.2 + 0.6 * dd], look: [0.4 + 0.15 * dd, 1.7, -30] }; // integrator v3: closer/lower, figures+junks bigger
      }
      const pos = track3(t, [[94.767, 19.95, 2.0, 110.6], [97.2, 20.55, 2.4, 111.3],
        [100, 19.6, 2.6, 111.6], [102.5, 18.2, 2.3, 110.6], [105.6, 18.4, 2.75, 107.3]], 'smooth'); // integrator v4 + collision fix (3): umbrella NEAR/LOOK-BLOCK clearance (audit rerun)
      let look = track3(t, [[94.767, 20.45, 0.57, 108.95], [97.2, 20.55, 1.0, 110.72],
        [100, 20.62, 1.02, 110.85], [102.5, 21.0, 1.05, 111.6], [105.6, 20.9, 1.15, 113]], 'smooth');
      if (res.hasLive?.('tinGrp')) { // live held tin (static res('tin') misses by ~1.8m)
        look = blend3(look, res('tinGrp'), ss01(t, 94.767, 97.8));
        look = blend3(look, track3(t, [[100, 20.62, 1.02, 110.85], [102.5, 21.0, 1.05, 111.6], [105.6, 20.9, 1.15, 113]], 'smooth'), ss01(t, 98, 100));
      }
      return { pos, look };
    }
  }
}

export function cameraAt(t, R, THREE) {
  const tc = clamp(typeof t === 'number' && Number.isFinite(t) ? t : 0, 0, END);
  const res = makeResolver(R || null, THREE || null);
  // live-anchor probe: R object actually supplied for that name?
  res.hasLive = (name) => !!(R?.anchors?.[name] || R?.refs?.[name]);
  // refs use unprefixed keys (fruitSign/litWindow): probe those too
  const baseHas = res.hasLive;
  res.hasLive = (n) => baseHas(n) || !!(R?.refs?.[n]);
  const shot = CUTS.find((c) => tc >= c.t0 && tc < c.t1)?.shot ?? 18;
  const { pos, look } = shotCam(shot, tc, res);
  return {
    pos: V3(pos), lookAt: V3(look), fov: FOV,
    shot, t: tc, frame: Math.floor(tc * FPS),
    focus: dist(pos, look),
  };
}
export function shotAt(t) {
  const tc = clamp(t || 0, 0, END);
  return CUTS.find((c) => tc >= c.t0 && tc < c.t1)?.shot ?? 18;
}

// ---- module entry (single canonical builder; no aliases) --------------------
export function build(THREE, scene, R) {
  const group = new THREE.Group();
  group.name = 'camera3d';
  if (scene) scene.add(group);
  const refs = {};
  for (const k of ['tinGrp', 'walker', 'passingTram', 'tram', 'litWindow', 'fruitSign', 'ferry']) {
    refs[k] = R?.refs?.[k] || R?.anchors?.[k] || null;
  }
  const camAt = (t) => cameraAt(t, R, THREE); // re-resolves R live per call
  const update = () => {}; // pure/seekable: no placeholder anchors to park
  return { group, update, anchors: {}, refs, cameraAt: camAt, cuts: CUTS };
}
