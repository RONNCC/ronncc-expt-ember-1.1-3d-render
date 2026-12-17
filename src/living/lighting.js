// Night lighting for the living world: palette, rig strengths and a pure separation model.
// No renderer import (colours are 0xRRGGBB ints), so the test can pin the value steps.
// Teal-slate sky, cool moon fill, warm sodium street rim: the legacy night palette, re-valued.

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
