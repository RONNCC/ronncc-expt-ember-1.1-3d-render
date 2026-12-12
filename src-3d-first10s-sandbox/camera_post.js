// camera_post.js — camera animation + post/filter params, first 10 s recreation.
// Pure functions of t (seconds). No renderer dependency: builder may copy
// PARAMS_JSON_STRING verbatim into Blender / ffmpeg / three.js pipeline.
// shortcut: fake DOF (no post-DOF pass), upgrade to real DOF only on GPU.

export const FPS = 30;
export const FRAME_COUNT = 300;
export const CUT_FRAME = 188; // first Shot-2 frame
export const CUT_T = 188 / 30; // 6.2666 s, hard cut, no dissolve
export const WIDTH = 1280;
export const HEIGHT = 640;
export const VFOV_DEG = 30;
export const ASPECT = 2.0;
export const TAN_HALF_HFOV = 0.536; // Wvis = 1.072*D, Hvis = 0.536*D
export const HFOV_DEG = 56.37; // 2*atan(0.536) in degrees

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const lerp = (a, b, u) => a + (b - a) * u;

function interpKeys(t, keys) {
  if (keys[0].t >= t) return { ...keys[0] };
  if (t >= keys[keys.length - 1].t) return { ...keys[keys.length - 1] };
  let a = keys[0];
  let b = keys[keys.length - 1];
  for (let i = 0; keys.length - 1 > i; i++) {
    if (t >= keys[i].t) {
      if (keys[i + 1].t >= t) { a = keys[i]; b = keys[i + 1]; break; }
    }
  }
  const u = (t - a.t) / (b.t - a.t);
  const out = {};
  for (const k of Object.keys(a)) {
    if (k !== "t") out[k] = lerp(a[k], b[k], u);
  }
  return out;
}

function track(t, keys) {
  if (keys[0][0] >= t) return keys[0][1];
  if (t >= keys[keys.length - 1][0]) return keys[keys.length - 1][1];
  let a = keys[0];
  let b = keys[keys.length - 1];
  for (let i = 0; keys.length - 1 > i; i++) {
    if (t >= keys[i][0]) {
      if (keys[i + 1][0] >= t) { a = keys[i]; b = keys[i + 1]; break; }
    }
  }
  const u = (t - a[0]) / (b[0] - a[0]);
  return lerp(a[1], b[1], u);
}

export const shotAt = (t) => (CUT_T > t ? 1 : 2);
export const frameAt = (t) => clamp(Math.floor(t * FPS), 0, FRAME_COUNT - 1);
// Shot 1: truck right + pan right + push-in, linear (near-constant velocity).
export const SHOT1_KEYS = [
  { t: 0, truckXM: 0, pushYM: 0, yawDeg: 0, scale: 1.0 },
  { t: 1.5, truckXM: 1.8, pushYM: 0.8, yawDeg: 0.35, scale: 1.008 },
  { t: 2.0, truckXM: 2.4, pushYM: 1.0, yawDeg: 0.45, scale: 1.011 },
  { t: 5.0, truckXM: 6.0, pushYM: 2.5, yawDeg: 1.1, scale: 1.025 },
  { t: CUT_T, truckXM: 7.5, pushYM: 3.0, yawDeg: 1.4, scale: 1.03 },
];
export const PARALLAX = { back: 0.3, mountains: 0.3, skyline: 0.3, ferry: 0.6, pole: 1.5 };
export const SHOT1 = {
  waterlineYPct: 62, pitchMode: "locked", pitchDeltaDeg: 0,
  ferryDepthM: 100, ferryCenterXPctKeys: [[0, 33], [2, 40], [5, 52], [CUT_T, 57]],
  ferryCenterYPct: 76, poleExitByT: 2.0, poleExitStartT: 1.0,
};
export function cameraShot1(t) {
  const tc = clamp(t, 0, CUT_T);
  const k = interpKeys(tc, SHOT1_KEYS);
  const panPctW = (k.yawDeg / HFOV_DEG) * 100;
  const off = (f) => -panPctW * f;
  return {
    shot: 1, t: tc, frame: frameAt(tc),
    truckXM: k.truckXM, pushYM: k.pushYM, yawDeg: k.yawDeg, scale: k.scale,
    panPctW, pitchDeltaDeg: 0, pitchMode: "locked", waterlineYPct: 62,
    layerOffsetPctW: { back: off(PARALLAX.back), mountains: off(PARALLAX.mountains), skyline: off(PARALLAX.skyline), ferry: off(PARALLAX.ferry), pole: off(PARALLAX.pole) },
    ferryCenterXPct: track(tc, SHOT1.ferryCenterXPctKeys),
    ferryCenterYPct: 76, focusDistM: SHOT1.ferryDepthM - k.pushYM,
  };
}
// Shot 2: tracked pull-up. Interpolate slant distance linearly; hero diameter follows.
export const SHOT2_KEYS = [
  { t: CUT_T, heroDiameterPct: 46, heroCxPct: 44, heroCyPct: 57, slantDistM: 2.33 },
  { t: 7.0, heroDiameterPct: 40, heroCxPct: 43, heroCyPct: 52, slantDistM: 2.68 },
  { t: 8.0, heroDiameterPct: 25, heroCxPct: 46, heroCyPct: 55, slantDistM: 4.29 },
  { t: 9.0, heroDiameterPct: 16, heroCxPct: 47, heroCyPct: 55, slantDistM: 6.7 },
  { t: 9.9, heroDiameterPct: 13, heroCxPct: 48, heroCyPct: 55, slantDistM: 8.25 },
  { t: 10.0, heroDiameterPct: 12.5, heroCxPct: 48.5, heroCyPct: 55, slantDistM: 8.58 },
];
export const HERO_CANOPY_DIAMETER_M = 1.15;
export const SHOT2 = {
  tiltFromHorizontalDeg: 80, tiltOffVerticalDeg: 10,
  heroWalkSpeedMps: 0.58, heroWalkAzimuthDegFromNorth: 22,
  lookAtNorthOffsetMKeys: [[CUT_T, 0.35], [10, 0.15]],
};
export function heroWorldAt(t) {
  const dt = Math.max(0, t - CUT_T);
  const az = (SHOT2.heroWalkAzimuthDegFromNorth * Math.PI) / 180;
  const v = SHOT2.heroWalkSpeedMps;
  return { x: Math.sin(az) * v * dt, y: Math.cos(az) * v * dt, z: 0 };
}
export function cameraShot2(t) {
  const tc = clamp(t, CUT_T, 10);
  const k = interpKeys(tc, SHOT2_KEYS);
  const dist = k.slantDistM;
  const tilt = (SHOT2.tiltOffVerticalDeg * Math.PI) / 180;
  const hero = heroWorldAt(tc);
  const northOff = track(tc, SHOT2.lookAtNorthOffsetMKeys);
  const lookAt = { x: hero.x, y: hero.y + northOff, z: 0 };
  const derivedPct = (HERO_CANOPY_DIAMETER_M / (2 * TAN_HALF_HFOV * dist)) * 100;
  return {
    shot: 2, t: tc, frame: frameAt(tc), slantDistM: dist,
    heightM: dist * Math.cos(tilt), southOffsetM: dist * Math.tan(tilt),
    tiltFromHorizontalDeg: 80, heroDiameterPct: derivedPct,
    heroDiameterTablePct: k.heroDiameterPct,
    heroCxPct: k.heroCxPct, heroCyPct: k.heroCyPct,
    heroWorld: hero, lookAt, lookAtNorthOffsetM: northOff,
    camPos: { x: lookAt.x, y: lookAt.y - dist * Math.tan(tilt), z: dist * Math.cos(tilt) },
    focusDistM: dist,
  };
}
export function cameraAt(t) { return shotAt(t) === 1 ? cameraShot1(t) : cameraShot2(t); }
// Post: ACES + teal-slate grade + vignette + grain. Vignette carries both the
// strength percent (12 / 18) and the spec corner multiplier; builders using a
// vignette-strength API use the percent, corner-multiply APIs use the multiplier.
export const POST = {
  shot1: {
    exposure: 1.05, toneMapping: "ACESFilmic", tempKOffset: -350,
    shadowLift255: [10, 14, 22], contrast: 1.06, contrastPivot: 0.45,
    saturation: 0.82, redSaturationMult: 1.12, redProtectHex: "#C0272D",
    vignettePct: 12, vignetteStrength: 0.12, vignetteCornerMultiply: 0.55, vignetteRadius: 0.78,
    grainSigma255: 3, grainMode: "luma-gaussian-per-frame", grainSeed: "frame",
  },
  shot2: {
    exposure: 1.0, toneMapping: "ACESFilmic", tempKOffset: -200,
    shadowLift255: [5, 8, 12], contrast: 1.06, contrastPivot: 0.45,
    saturation: 0.85, redSaturationMult: 1.15, redProtectHex: "#D32A21", redPeakHex: "#D32A21",
    vignettePct: 18, vignetteStrength: 0.18, vignetteCornerMultiply: 0.62, vignetteRadius: 0.8,
    grainSigma255: 4, grainMode: "luma-gaussian-per-frame", grainSeed: "frame",
  },
};
export function dofAt(t) {
  if (shotAt(t) === 1) {
    return {
      shot: 1, mode: "fake", focusTarget: "ferry", fStopEquiv: 2.8,
      focusDistM: cameraShot1(t).focusDistM,
      blurPx: { pole: 2, skyline: 1, mountains: 1, ferry: 0 },
    };
  }
  return {
    shot: 2, mode: "fake-tilt", focusTarget: "heroGroundPlane", fStopEquiv: 2.8,
    focusDistM: cameraShot2(t).focusDistM, mild: true,
    tiltBlurBandPct: 8, blurPx: { centre: 0, edgeBands: 2 },
  };
}
// Filter hooks: Shot 1 mist/fog only (rain explicitly off); Shot 2 rain + splash, no fog.
export function mistAt(t) {
  if (shotAt(t) === 1) {
    return {
      shot: 1, enabled: true, fogColorHex: "#566976", fogExp2Density: 0.0018,
      blenderVolumeScatterDensity: 0.0015, mistBandAlphaMin: 0.3, mistBandAlphaMax: 0.45,
      mistDriftPerSec: 0.002, cloudDriftPerSec: 0.0015, rainStreaks: 0,
    };
  }
  return { shot: 2, enabled: false, fogColorHex: "#566976", fogExp2Density: 0, mistBandAlphaMin: 0, mistBandAlphaMax: 0, mistDriftPerSec: 0, cloudDriftPerSec: 0, rainStreaks: 1 };
}
export function rainAt(t) {
  if (shotAt(t) === 1) {
    return { shot: 1, streakCount: 0, streakOpacity: 0, streakAngleDeg: 70, streakLenPx: 0, splashCount: 0, splashMaxAlpha: 0, rampU: 0 };
  }
  const u = clamp((t - CUT_T) / (8 - CUT_T), 0, 1);
  return {
    shot: 2, rampU: u,
    streakCount: 280, streakOpacity: lerp(0.18, 0.35, u),
    streakAngleDeg: 70, streakAngleRangeDeg: [65, 75], streakLenPx: 18,
    streakColorHex: "#CFE0EA", splashCount: 90,
    splashMaxAlpha: lerp(0.25, 0.5, u), splashLoopSec: 0.55,
    splashScaleM: [0.04, 0.22], splashColorHex: "#B9CBD6",
  };
}
export function postAt(t) {
  const shot = shotAt(t);
  const base = shot === 1 ? POST.shot1 : POST.shot2;
  return {
    shot, t, frame: frameAt(t), grainSeedValue: frameAt(t),
    ...base, dof: dofAt(t), rain: rainAt(t), mist: mistAt(t),
    camera: cameraAt(t),
  };
}
// Plain-JSON fallback: every numeric table above, copy-ready for Blender/img pipeline.
export const PARAMS_JSON = {
  fps: FPS, frameCount: FRAME_COUNT, cutFrame: CUT_FRAME, cutT: CUT_T,
  width: WIDTH, height: HEIGHT, vfovDeg: VFOV_DEG, aspect: ASPECT,
  tanHalfHfov: TAN_HALF_HFOV, hfovDeg: HFOV_DEG,
  shot1Keys: SHOT1_KEYS, parallaxFactors: PARALLAX, shot1: SHOT1,
  shot2Keys: SHOT2_KEYS, heroCanopyDiameterM: HERO_CANOPY_DIAMETER_M, shot2: SHOT2,
  post: POST,
  dofNominal: {
    shot1: { mode: "fake", focusTarget: "ferry", focusDistM: 100, fStopEquiv: 2.8, blurPx: { pole: 2, skyline: 1, mountains: 1, ferry: 0 } },
    shot2: { mode: "fake-tilt", focusTarget: "heroGroundPlane", fStopEquiv: 2.8, tiltBlurBandPct: 8, blurPx: { centre: 0, edgeBands: 2 } },
  },
  rainNominal: {
    shot1: { streakCount: 0, streakOpacity: 0, splashCount: 0 },
    shot2: { streakCount: 280, streakOpacityRange: [0.18, 0.35], streakAngleDeg: 70, streakLenPx: 18, splashCount: 90, splashMaxAlphaRange: [0.25, 0.5], splashLoopSec: 0.55 },
  },
  mistNominal: {
    shot1: { fogColorHex: "#566976", fogExp2Density: 0.0018, blenderVolumeScatterDensity: 0.0015, mistBandAlpha: [0.3, 0.45] },
    shot2: { fogExp2Density: 0 },
  },
};
export const PARAMS_JSON_STRING = JSON.stringify(PARAMS_JSON, null, 2);

export function selfCheck() {
  const near = (a, b, eps) => Math.abs(a - b) > eps ? false : true;
  const ok = (cond, msg) => { if (!cond) throw new Error(msg); };
  ok(cameraShot1(0).scale === 1, "shot1 scale t0");
  ok(near(cameraShot1(CUT_T).scale, 1.03, 1e-9), "shot1 scale end");
  ok(near(cameraShot1(CUT_T).panPctW, 2.483, 0.05), "shot1 pan pct");
  ok(shotAt(CUT_T - 0.01) === 1, "pre-cut shot");
  ok(shotAt(CUT_T) === 2, "cut shot");
  ok(frameAt(CUT_T) === 188, "cut frame");
  ok(near(cameraShot2(CUT_T).heroDiameterPct, 46, 2), "hero dia 6.3");
  ok(near(cameraShot2(7).heroDiameterPct, 40, 2), "hero dia 7");
  ok(near(cameraShot2(8).heroDiameterPct, 25, 2), "hero dia 8");
  ok(near(cameraShot2(9).heroDiameterPct, 16, 2), "hero dia 9");
  ok(near(cameraShot2(9.9).heroDiameterPct, 13, 2), "hero dia 9.9");
  ok(postAt(0).exposure === 1.05, "exp shot1");
  ok(postAt(8).exposure === 1.0, "exp shot2");
  ok(postAt(0).rain.streakCount === 0, "no rain shot1");
  ok(postAt(8).rain.streakOpacity > 0.3, "rain ramp shot2");
  ok(JSON.parse(PARAMS_JSON_STRING).cutFrame === 188, "json roundtrip");
  return true;
}
if (typeof process !== "undefined") {
  const main = process.argv ? process.argv[1] : "";
  if (main) {
    if (main.endsWith("camera_post.js")) {
      selfCheck();
      console.log("camera_post ok", JSON.stringify(postAt(0).camera), JSON.stringify(postAt(9.9).camera.heroDiameterPct));
    }
  }
} 