// shot-authoring.js — pure helpers to build a shot JSON (camera/shot.js schema) from a live camera snapshot.
// No THREE/DOM: vectors may be [x,y,z] arrays or {x,y,z} objects (e.g. a THREE.Vector3); output is plain JSON
// in metres/seconds/degrees, fields in shot.js order: {name, t0, t1, fps, res, interp, keys:[{t,pos,target,fov}]}.
// Optional shot fields (follow, dof, rig, rack) are left to hand-editing; evalShot treats them as absent.

const round = (v, dp) => +v.toFixed(dp);

function vec3(v, field) {
  const a = Array.isArray(v) ? v : [v?.x, v?.y, v?.z];
  if (a.length !== 3 || a.some((c) => !Number.isFinite(c))) throw new TypeError(`${field} must be a finite [x,y,z]`);
  return a.map((c) => round(c, 2));
}

export function sanitizeShotName(name) {
  const s = String(name ?? '').trim().replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '');
  return s || 'untitled_shot';
}

// One shot key from a camera snapshot, rounded like the player's "Copy shot key" (t 3dp, pos/target 2dp, fov 1dp).
export function shotKeyFromCamera({ t, pos, target, fov } = {}) {
  if (!Number.isFinite(t)) throw new TypeError('t must be a finite number (seconds)');
  const key = { t: round(t, 3), pos: vec3(pos, 'pos'), target: vec3(target, 'target') };
  if (fov != null) {
    if (!Number.isFinite(fov)) throw new TypeError('fov must be a finite number (degrees)');
    key.fov = round(fov, 1);
  }
  return key;
}

// Keys sorted by t; a key at an already-keyed t (after rounding) replaces the old one, so re-aiming in place is safe.
export function addShotKey(keys, key) {
  if (!Array.isArray(keys)) throw new TypeError('keys must be an array');
  return [...keys.filter((k) => round(k.t, 3) !== key.t), key].sort((a, b) => a.t - b.t);
}

// Shot JSON from collected keys plus the current snapshot (omit t/pos/target for a pure re-wrap of keys).
// t0/t1 span the keys; with a single key t0 === t1 === key.t (evalShot then holds that frame for all t).
export function shotFromCamera({ name, t, pos, target, fov, keys = [], fps = 30, res = [1280, 640], interp = 'catmull' } = {}) {
  if (!Number.isFinite(fps) || fps <= 0) throw new TypeError('fps must be a positive number');
  if (!Array.isArray(res) || res.length !== 2 || res.some((c) => !Number.isFinite(c) || c <= 0)) {
    throw new TypeError('res must be [width, height] in pixels');
  }
  const all = (t == null && pos == null && target == null) ? [...keys].sort((a, b) => a.t - b.t)
    : addShotKey(keys, shotKeyFromCamera({ t, pos, target, fov }));
  if (!all.length) throw new TypeError('shot needs at least one key');
  return { name: sanitizeShotName(name), t0: all[0].t, t1: all[all.length - 1].t, fps, res: [...res], interp, keys: all };
}
