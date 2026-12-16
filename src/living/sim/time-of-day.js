// Time of day: pure, deterministic lighting as a function of tape time. No renderer dep.
// Off by default: parseTodStart(undefined) -> null and lightingAt(t, null) -> null, so
// callers keep the legacy fixed lighting untouched. When on, one tape second advances
// the clock by one second from the start hour (a stop key, an hour, or "HH:MM"); colours
// and scalars lerp between the surrounding stops. Colours are 0xRRGGBB ints, lerped per
// channel, so a consumer can hand them straight to THREE.Color#setHex.

// Night reuses the legacy player palette (PAL in player.js), so tod=night ~= the default look.
export const TOD_STOPS = {
  night: { hour: 0, sunElevationDeg: -18, sunAzimuthDeg: 0, sunColor: 0x9db4c4, sunIntensity: 0.45,
    bgColor: 0x182228, fogColor: 0x1b262c, fogNear: 150, fogFar: 900,
    hemiSkyColor: 0x4f6c7a, hemiGroundColor: 0x10161a, hemiIntensity: 0.55, exposure: 1.25 },
  dawn: { hour: 6, sunElevationDeg: 4, sunAzimuthDeg: 90, sunColor: 0xffb37a, sunIntensity: 1.2,
    bgColor: 0x6b5458, fogColor: 0x8a6f66, fogNear: 120, fogFar: 700,
    hemiSkyColor: 0x8fa3b0, hemiGroundColor: 0x2a2422, hemiIntensity: 0.7, exposure: 1.15 },
  day: { hour: 12, sunElevationDeg: 55, sunAzimuthDeg: 180, sunColor: 0xfff3e0, sunIntensity: 2.2,
    bgColor: 0x87b5cc, fogColor: 0xb8c8cc, fogNear: 180, fogFar: 1400,
    hemiSkyColor: 0xbfd9e2, hemiGroundColor: 0x54504a, hemiIntensity: 0.9, exposure: 1.0 },
  dusk: { hour: 18, sunElevationDeg: 3, sunAzimuthDeg: 270, sunColor: 0xff8a4a, sunIntensity: 1.1,
    bgColor: 0x4a3a4a, fogColor: 0x6e5460, fogNear: 130, fogFar: 750,
    hemiSkyColor: 0x7a7f95, hemiGroundColor: 0x241c20, hemiIntensity: 0.65, exposure: 1.2 },
};
const ORDER = ['night', 'dawn', 'day', 'dusk']; // by hour; the last segment wraps to night + 24h
const NUM = ['sunElevationDeg', 'sunAzimuthDeg', 'sunIntensity', 'fogNear', 'fogFar', 'hemiIntensity', 'exposure'];
const COL = ['sunColor', 'bgColor', 'fogColor', 'hemiSkyColor', 'hemiGroundColor'];
const lerp = (a, b, u) => a + (b - a) * u;
const wrap24 = (h) => ((h % 24) + 24) % 24;
function lerpHex(a, b, u) {
  const ch = (s) => Math.round(((a >> s) & 255) + ((((b >> s) & 255) - ((a >> s) & 255)) * u));
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

// null/undefined/false/'off'/'' -> null (off). Stop key, number, numeric string, 'HH:MM', or {startHour}.
export function parseTodStart(v) {
  if (v == null || v === false || v === '') return null;
  if (typeof v === 'object') return v.startHour == null ? null : parseTodStart(v.startHour);
  if (typeof v === 'string') {
    const s = v.trim().toLowerCase();
    if (s === 'off') return null;
    if (s in TOD_STOPS) return TOD_STOPS[s].hour;
    const m = /^(\d{1,2}):(\d{2})$/.exec(s);
    if (m) {
      if (+m[1] >= 24 || +m[2] >= 60) throw new RangeError(`bad --tod value: ${v} (want dawn|day|dusk|night, an hour, or HH:MM)`);
      return wrap24(+m[1] + +m[2] / 60);
    }
    if (/^\d{1,2}(\.\d+)?$/.test(s)) return wrap24(+s);
    throw new RangeError(`bad --tod value: ${v} (want dawn|day|dusk|night, an hour, or HH:MM)`);
  }
  if (typeof v === 'number' && Number.isFinite(v)) return wrap24(v);
  throw new RangeError(`bad --tod value: ${v}`);
}

export const hourOfDayAt = (tSeconds, startHour) => wrap24(startHour + tSeconds / 3600);

// Lighting params at tape time t for startHour (null -> null). Fresh plain object per call.
export function lightingAt(tSeconds, startHour) {
  if (startHour == null) return null;
  const hour = hourOfDayAt(tSeconds, startHour);
  let i = 0;
  while (i < 3 && hour >= TOD_STOPS[ORDER[i + 1]].hour) i++;
  const from = ORDER[i], to = ORDER[(i + 1) % 4];
  const h0 = TOD_STOPS[from].hour, h1 = to === 'night' ? 24 : TOD_STOPS[to].hour;
  const u = Math.min(1, Math.max(0, (hour - h0) / (h1 - h0)));
  const A = TOD_STOPS[from], B = TOD_STOPS[to], out = { hour, from, to, u };
  for (const k of NUM) out[k] = lerp(A[k], B[k], u);
  if (to === 'night') out.sunAzimuthDeg = lerp(A.sunAzimuthDeg, 360, u); // 0 == 360 across midnight
  for (const k of COL) out[k] = lerpHex(A[k], B[k], u);
  const el = out.sunElevationDeg * Math.PI / 180, az = out.sunAzimuthDeg * Math.PI / 180;
  out.sunDir = [Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)];
  return out;
}

// JSON-able tape-meta record for an enabled start hour (the stops, so a tape is self-describing).
export const todMeta = (startHour) => (startHour == null ? null : { startHour, stops: TOD_STOPS });
