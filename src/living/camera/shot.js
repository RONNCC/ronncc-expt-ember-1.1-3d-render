// shot.js — evaluate a camera shot JSON at time t. Pure and stateless, so any frame can be rendered in any order.
//
// Shot JSON: {name, t0, t1, fps, res:[w,h], keys:[{t, pos:[x,y,z], target:[x,y,z], fov}], interp:'catmull'|'linear',
//             follow?:{actorId, lookOffset?, offset?, track?, window?}, dof?:{focusDist?, fstop}}
// follow (actor state comes from a TapeReader-like object: reader.at(t) -> Map(id -> {pos, quat, a})):
//   target = lerp(key target, smoothed actor pos + lookOffset, key.followWeight splined, default 1) + key.nudge ([x,y,z], splined)
//            (keys' target used alone where the actor is absent)
//   offset given -> keys' pos are relative to the actor: pos = smoothed actor + offset + keyPos
//   otherwise    -> keys' pos are absolute, plus track * (smoothed(t) - smoothed(t0)) of the actor's drift (track 0..1, default 0)
//   smoothing = box average of reader samples at a fixed 1/30 s step over [t - window/2, t + window/2] (window default 1 s):
//   centred (no lag) and a pure function of t (no filter state), so seeking is exact.
// dof: keys[].focus (splined over the keys that carry it, a focus rack) wins; else focusDist number;
//      else (omitted / 'follow') distance camera->target each frame. fstop passed through. Unknown fields are ignored.

const STEP = 1 / 30;

const lerp3 = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
const asArr = (v) => (Array.isArray(v) ? v : [v]);

// Cubic Hermite through time-stamped keys with Catmull-Rom tangents scaled by the non-uniform key spacing
// (custom: three's CatmullRomCurve3 is parameterised by arc length, not by key times).
function spline(keys, t, field, interp) {
  const n = keys.length;
  if (t <= keys[0].t) return asArr(keys[0][field]);
  if (t >= keys[n - 1].t) return asArr(keys[n - 1][field]);
  let i = 0;
  while (keys[i + 1].t < t) i++;
  const k0 = keys[i], k1 = keys[i + 1], h = k1.t - k0.t, u = (t - k0.t) / h;
  const p0 = asArr(k0[field]), p1 = asArr(k1[field]);
  if (interp === 'linear') return p0.map((v, c) => v + (p1[c] - v) * u);
  const tan = (j) => {
    const a = keys[Math.max(0, j - 1)], b = keys[Math.min(n - 1, j + 1)];
    const pa = asArr(a[field]), pb = asArr(b[field]);
    return pa.map((v, c) => (pb[c] - v) / (b.t - a.t));
  };
  const m0 = tan(i), m1 = tan(i + 1);
  const u2 = u * u, u3 = u2 * u;
  const h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;
  return p0.map((v, c) => h00 * v + h10 * h * m0[c] + h01 * p1[c] + h11 * h * m1[c]);
}

// Centred fixed-window average of an actor's tape position; null if the actor is absent in every sample.
export function smoothedActorPos(reader, id, t, window = 1) {
  const half = Math.max(0, Math.round(window / 2 / STEP));
  const s = [0, 0, 0];
  let n = 0;
  for (let k = -half; k <= half; k++) {
    const st = reader.at(t + k * STEP).get(id);
    if (!st) continue;
    s[0] += st.pos[0]; s[1] += st.pos[1]; s[2] += st.pos[2]; n++;
  }
  return n ? [s[0] / n, s[1] / n, s[2] / n] : null;
}

export function evalShot(shot, t, reader = null) {
  const keys = shot.keys;
  const interp = shot.interp || 'catmull';
  let pos = spline(keys, t, 'pos', interp);
  let target = spline(keys, t, 'target', interp);
  const fov = spline(keys, t, 'fov', interp)[0];
  const f = shot.follow;
  if (f && reader) {
    const win = f.window ?? 1;
    const actor = smoothedActorPos(reader, f.actorId, t, win);
    if (actor) {
      const lo = f.lookOffset || [0, 0, 0];
      const w = spline(keys.map((k) => ({ t: k.t, w: k.followWeight ?? 1 })), t, 'w', interp)[0];
      target = lerp3(target, [actor[0] + lo[0], actor[1] + lo[1], actor[2] + lo[2]], w);
      if (keys.some((k) => k.nudge)) { // a small turn of the camera on top of the follow: metres at the target, keyed like the rest
        const d = spline(keys.map((k) => ({ t: k.t, d: k.nudge ?? [0, 0, 0] })), t, 'd', interp);
        target = [target[0] + d[0], target[1] + d[1], target[2] + d[2]];
      }
      if (f.offset) {
        pos = [actor[0] + f.offset[0] + pos[0], actor[1] + f.offset[1] + pos[1], actor[2] + f.offset[2] + pos[2]];
      } else if (f.track) {
        const a0 = smoothedActorPos(reader, f.actorId, shot.t0, win) || actor;
        pos = lerp3(pos, [pos[0] + actor[0] - a0[0], pos[1] + actor[1] - a0[1], pos[2] + actor[2] - a0[2]], f.track);
      }
    }
  }
  let dof = null;
  if (shot.dof) {
    const fd = shot.dof.focusDist, rack = keys.filter((k) => typeof k.focus === 'number');
    dof = {
      focusDist: rack.length ? spline(rack, t, 'focus', interp)[0]
        : typeof fd === 'number' ? fd : Math.hypot(target[0] - pos[0], target[1] - pos[1], target[2] - pos[2]),
      fstop: shot.dof.fstop ?? 2.8,
    };
  }
  return { pos, target, fov, dof };
}

// Frame times of a shot: f -> t0 + f/fps, f in [0, frameCount).
export const frameCount = (shot) => Math.round((shot.t1 - shot.t0) * (shot.fps || 30));
export const frameTime = (shot, f) => shot.t0 + f / (shot.fps || 30);
