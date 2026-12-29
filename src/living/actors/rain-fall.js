// Falling rain and what it does to light. A drop has no light of its own: it bends the lamps, signs and sky around it
// towards the eye, while the shutter is open. So a streak is a soft smear whose brightness is
// (light at the drop) x (share of the pixel it covers): a hair-thin grey tick, clearest against the dark and by a lamp,
// blurred away near the lens, and gone into the general mist a few metres on. Water is clear: it hides
// little of what is behind it, so against a bright sky it neither shines nor scratches.
// Rain does not fall evenly: thick and thin places drift along with the wind (gustAt). Too far off to see single drops,
// the thick places stand in the street as faint upright curtains, and under a street lamp the lit air is a soft cone.
// The drops fill a box that wraps round the camera but stand still in the world: walk and they pass you.
// All of it is a pure function of (seed, t, camera). sandbox/living/rain_fall.py draws the same drops in Blender.

import { WALKING, SHRINK, glowBlend } from '../district/walking.js';
import { windNow, windLamps } from './cloth-wind.js';
import { Q } from '../quality.js';

export const FALL = {
  box: [16, 13, 16], drops: 18000,           // m; drops in the box in full rain (the finer ones are the mist)
  lampBox: [6, 5.4, 6], lampDrops: 420, lampCount: 6, // rain lit up under the nearest lamps, seen from further off
  shutter: 1 / 48, aperture: 0.004, focus: 11, // s; m: lens opening, distance in focus
  minPx: 0.7, near: [0.6, 1.8], fade: [3.5, 7.9], // px; m: close drops are too far out of focus to see; m: drops merge into the mist
  dash: [0.03, 0.055],                     // rad: a drop that runs further across the view while the shutter is open leaves no trace
  aloft: [4, 14],                          // m: above the street the streaks lean with the whole wind
  lee: 0.3, most: WALKING ? 0.3 : 0.12, hides: 0.3, glare: WALKING ? 0.7 : 0.4,          // share of the wind that gets down between the houses; strength and light of the clearest streak; water is clear: how much of what is behind a streak it takes away
  lens: 0.364, ahead: 8,                    // tan of half the angle of the lens these distances are for (40 degrees); a longer lens sees as many drops as much further off, so the box (m) moves ahead
  gain: WALKING ? 27 : 20, sky: [0.45, WALKING ? 3 : 1.2], back: 0.05, forward: 0.5, // light a drop sends on: from the sky, seen level (the dark street shows through it) .. from above (its top mirrors the sky);
                                             // from a lamp behind the eye .. behind the drop
  thin: 0.7, faint: 0.6, bright: 2,       // share of the drops left in the thin places; most drops are faint, a few flash
  halo: 0.013, haloNeon: WALKING ? [0.6, 4] : [0.6, 1.2], haloRoom: 0.25, haloLamp: 0.17, haloCount: 48, haloFar: 110, haloNear: [10, 16], haloR: [2.2, 0.08], haloCore: 0.09, haloPull: 0.72, // glow of the wet air round a light
  cone: WALKING ? 0.0008 : 0.0014, coneW: 2.4, coneCount: 10,   // lit rain under a street lamp; m: half its width on the ground
  sheets: 320, sheetBox: 120, sheetFade: [13, 24, 48, 60], sheetW: [0.25, 1.5], sheetH: [2.5, 4.5], sheet: WALKING ? 0.24 : 0.16, // curtains; m: half sizes
};
const LAMPS = 12;
const erf = (x) => { const s = Math.sign(x), a = Math.abs(x), k = 1 / (1 + 0.3275911 * a); return s * (1 - ((((1.061405429 * k - 1.453152027) * k + 1.421413741) * k - 0.284496736) * k + 0.254829592) * k * Math.exp(-a * a)); };

// How far the wind has carried the air since t = 0 (m): the integral of weatherAt's wind, so no frame depends on another.
export function windDrift(gusts, t) {
  let x = 1.2 * t, z = 0.4 * t;
  for (const g of gusts) {
    const s = 3 * g.w * 0.8862269 * (erf((t - g.t) / g.w) - erf(-g.t / g.w));
    x += Math.cos(g.dir) * s; z += Math.sin(g.dir) * s;
  }
  return [x, z];
}
// Drop i: [x, y, z in the box, size], all 0..1. rain_fall.py has the same function.
const mix = (h) => { h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); return (h ^ (h >>> 15)) >>> 0; };
export const dropSeed = (seed, i) => [0, 1, 2, 3].map((k) => mix(Math.imul(seed, 0x9e3779b1) ^ Math.imul(i + 1, 0x85ebca77) ^ Math.imul(k + 1, 0xc2b2ae3d)) / 4294967296);
export const dropSize = (u) => 0.0015 + 0.0025 * u * u;                    // m: 1.5 to 4 mm, few big ones
export const dropSpeed = (D) => 9.65 - 10.3 * Math.exp(-600 * D);          // m/s, Atlas et al. 1973
// 0 thin .. 1 thick rain at (x, z) in the moving air (world minus windDrift).
export const gustAt = (x, z, t) => 0.5 + 0.5 * Math.sin(0.37 * x + 1.7 * Math.sin(0.23 * z + 0.31 * t)) * Math.sin(0.29 * z - 0.17 * t + 1.3 * Math.sin(0.19 * x));
const wrap = (x, c, L) => c + ((((x - c) / L + 0.5) % 1) + 1) % 1 * L - L / 2;
// Where drop i is at time t, in the box round c.
export function dropAt(u, t, drift, c, box = FALL.box) {
  return [wrap(u[0] * box[0] + drift[0] * FALL.lee, c[0], box[0]), wrap(u[1] * box[1] - dropSpeed(dropSize(u[3])) * t, c[1], box[1]), wrap(u[2] * box[2] + drift[1] * FALL.lee, c[2], box[2])];
}

// The lights as rods, with the light each sends into the air round it: [ax, ay, az, bx, by, bz, r, g, b]
// rain-splash.js cuts a sign into 2 m clumps; those of one sign are put together again, so the glow follows the tube.
// Neon is bare tube in its own colour; warm light is a lit room behind glass and mostly stays there, but for the street lamps.
export function glowRods(lamps) {
  const boxes = [], out = [], gap = (q, l, i) => Math.max(l.lo[i] - q.hi[i], q.lo[i] - l.hi[i]);
  for (const { p, n, e, lo = p, hi = p } of lamps) {
    if (p[2] < -130) continue; // the hills
    const m = Math.max(...e), h = e.map((v) => v / m), sat = 1 - Math.min(...h);
    const post = n && n[1] < -0.9, room = p[1] < 3 || (h[0] === 1 && h[1] > 0.36 && h[1] < 0.86 && h[2] < 0.7);
    const k = post ? FALL.haloLamp : room ? FALL.haloRoom : FALL.haloNeon[0] + FALL.haloNeon[1] * sat * sat, l = { lo: [...lo], hi: [...hi], e: e.map((v) => v * k), h, neon: !post && !room };
    // same colour, touching, and together still a sign and not a wall
    const q = l.neon && boxes.find((q) => q.neon && q.h.every((v, i) => Math.abs(v - h[i]) < 0.25) && [0, 1, 2].every((i) => gap(q, l, i) < 0.5)
      && [0, 1, 2].map((i) => Math.max(q.hi[i], l.hi[i]) - Math.min(q.lo[i], l.lo[i])).sort((a, b) => a - b)[1] < 2);
    if (!q) { boxes.push(l); continue; }
    for (let i = 0; i < 3; i++) { q.lo[i] = Math.min(q.lo[i], l.lo[i]); q.hi[i] = Math.max(q.hi[i], l.hi[i]); q.e[i] += l.e[i]; }
  }
  for (const { lo, hi, e } of boxes) {
    if (e[0] + e[1] + e[2] < 0.25) continue;
    const d = hi.map((v, i) => v - lo[i]), k = d.indexOf(Math.max(...d)), w = Math.max(...d.filter((_, i) => i !== k)) / 2; // the rod ends half its width from the end
    out.push([...lo.map((v, i) => (i === k ? Math.min(v + w, v + d[k] / 2) : v + d[i] / 2)), ...hi.map((v, i) => (i === k ? Math.max(v - w, v - d[k] / 2) : v - d[i] / 2)), ...e].map((v) => +v.toFixed(2)));
  }
  return out;
}

const GUST = `
float gust( vec2 q, float t ) { return 0.5 + 0.5 * sin( 0.37 * q.x + 1.7 * sin( 0.23 * q.y + 0.31 * t ) ) * sin( 0.29 * q.y - 0.17 * t + 1.3 * sin( 0.19 * q.x ) ); }`;
const LIGHT = `
uniform vec4 uP[${LAMPS}]; uniform vec3 uE[${LAMPS}]; uniform vec3 uSky;
vec3 dropLight( vec3 p, vec3 toEye, float soft ) {
	vec3 c = uSky * mix( ${FALL.sky[0].toFixed(2)}, ${FALL.sky[1].toFixed(2)}, max( toEye.y, 0.0 ) );
	for ( int i = 0; i < ${LAMPS}; i ++ ) {
		vec3 d = p - uP[ i ].xyz; float r2 = dot( d, d );
		float f = max( 0.0, 0.5 + 0.5 * dot( d, toEye ) / sqrt( r2 + 1e-4 ) ); f *= f; f *= f * f;
		c += mix( vec3( dot( uE[ i ], vec3( 0.3333 ) ) ), uE[ i ], 0.4 ) * ( ${FALL.back.toFixed(3)} + ${FALL.forward.toFixed(3)} * f ) / ( r2 + soft );
	}
	return c;
}`;
const DROP_VS = `
attribute vec4 aDrop; attribute vec4 aHome; // aHome: centre of a lamp's box and 1, or 0 for the box round the camera
uniform float uT, uRain, uPx, uShutter, uLens, uZoom; uniform vec3 uBox; uniform vec2 uDrift, uWind; uniform sampler2D uCover; uniform vec4 uMap; uniform vec2 uCells;
uniform vec4 uCar[ 10 ]; uniform vec3 uCarSize[ 10 ];
varying vec2 vUv; varying vec4 vCol;
${GUST}${LIGHT}
void main() {
	gl_Position = vec4( 0.0, 0.0, 2.0, 1.0 ); vUv = position.xy; vCol = vec4( 0.0 );
	vec3 box = aHome.w > 0.5 ? vec3( ${FALL.lampBox.map((v) => v.toFixed(2))} ) : vec3( ${FALL.box.map((v) => v.toFixed(2))} );
	vec3 c = aHome.w > 0.5 ? aHome.xyz : uBox;
	float D = 0.0015 + 0.0025 * aDrop.w * aDrop.w, v = 9.65 - 10.3 * exp( - 600.0 * D );
	vec3 p = c + ( fract( ( aDrop.xyz * box + vec3( uDrift.x * ${FALL.lee.toFixed(2)}, - v * uT, uDrift.y * ${FALL.lee.toFixed(2)} ) - c ) / box + 0.5 ) - 0.5 ) * box;
	float g = gust( p.xz - uDrift, uT ); vec3 h = fract( aDrop.w * vec3( 431.7, 773.1, 1291.3 ) );
	if ( fract( aDrop.w * 97.31 ) > uRain * mix( ${FALL.thin.toFixed(2)}, 1.0, g ) ) return;
	vec3 eye = cameraPosition - p; float d = length( eye );
	if ( d < ${FALL.near[0].toFixed(2)} * uLens || p.y < 0.05 ) return;
	vec4 at = projectionMatrix * viewMatrix * vec4( p, 1.0 );
	if ( at.w < 0.0 || abs( at.x ) > at.w + 1.0 || abs( at.y ) > at.w + 1.0 ) return; // out of the picture: no need to light it
	vec2 m = ( p.xz - uMap.xy ) / uMap.z;
	if ( m.x > 0.0 && m.y > 0.0 && m.x < uCells.x && m.y < uCells.y && texture2D( uCover, m / uCells ).r * uMap.w > p.y ) return;
	for ( int i = 0; i < 10; i ++ ) { // cars and trams carry their roof with them
		vec2 q = p.xz - uCar[ i ].xy;
		if ( p.y < uCarSize[ i ].z && abs( dot( q, uCar[ i ].zw ) ) < uCarSize[ i ].x && abs( q.x * uCar[ i ].w - q.y * uCar[ i ].z ) < uCarSize[ i ].y ) return;
	}
	vec3 e = eye / d, run = vec3( uWind * mix( ${FALL.lee.toFixed(2)}, 1.0, smoothstep( ${FALL.aloft[0].toFixed(1)}, ${FALL.aloft[1].toFixed(1)}, p.y ) ), - v ).xzy * uShutter * ( 0.6 + 0.7 * h.y );
	vec3 side = cross( run, e ); float l = max( length( side ), 1e-5 ); side /= l;
	float w = D + ${FALL.aperture.toFixed(4)} * abs( 1.0 - d / ${FALL.focus.toFixed(1)} ); w = max( w, ${FALL.minPx.toFixed(2)} * uPx * d ) * ( 1.0 + 0.4 * h.z );
	float k = ${FALL.gain.toFixed(2)} * D / w * D / max( l, 2.0 * w ) * ( ${FALL.faint.toFixed(2)} + ${FALL.bright.toFixed(2)} * h.x * h.x * h.x * h.x );
	float edge = smoothstep( ${FALL.fade[0]}, ${FALL.fade[1]}, d / uLens ), hole = max( 0.0, ${FALL.ahead.toFixed(1)} * ( uLens - 2.0 ) + 1.0 ); // hole: the box starts there
	k *= aHome.w > 0.5 ? edge : ( 1.0 - edge ) * smoothstep( hole, hole + 1.0, d + step( hole, 0.0 ) );
	k *= smoothstep( ${FALL.near[0].toFixed(2)}, ${FALL.near[1].toFixed(2)}, d / uLens ) * ( 1.0 - smoothstep( ${FALL.dash[0].toFixed(3)}, ${FALL.dash[1].toFixed(3)}, l / d * uZoom ) );
	vec3 lit = dropLight( p, e, 1.0 ); lit *= min( 1.0, ${FALL.glare.toFixed(2)} / max( lit.r, max( lit.g, lit.b ) ) );
	vCol = vec4( lit, min( k, ${FALL.most.toFixed(2)} ) );
	// a drop falling straight at the eye is still as long as it is wide
	vec3 along = run * 0.5 + normalize( cross( e, side ) ) * w * 0.5 * sign( dot( cross( e, side ), run ) + 1e-6 );
	p += side * position.x * w + along * position.y;
	gl_Position = projectionMatrix * viewMatrix * vec4( p, 1.0 );
}`;
const DROP_FS = `
varying vec2 vUv; varying vec4 vCol;
void main() {
	float a = max( 0.0, 1.0 - vUv.x * vUv.x ), b = max( 0.0, 1.0 - vUv.y * vUv.y ); // soft sides and ends
	gl_FragColor = vec4( vCol.rgb, vCol.a * a * a * b * b );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	gl_FragColor = vec4( gl_FragColor.rgb * gl_FragColor.a, gl_FragColor.a * ${FALL.hides.toFixed(2)} );
}`;
// (haloNear: a few metres of rain are too thin to glow: a sign just across the pane keeps its own colour)
// (a halo that grows with distance suits the film's long views; a walker looks along rows of lamps, where it would swallow the street)
const HALO_R = WALKING ? [1.5, 0.018] : FALL.haloR;
const HALO_VS = `
attribute vec3 iA; attribute vec3 iB; attribute vec3 iE; uniform float uRain; varying vec2 vP; varying vec3 vCol; varying float vH;${WALKING ? ' varying float vLamp, vBig;' : ''}
void main() {
	vec3 to = ( iA + iB ) * 0.5 - cameraPosition; float d = length( to );
	float R = ${HALO_R[0].toFixed(2)} + ${HALO_R[1].toFixed(3)} * d;${WALKING ? ` float up = ${SHRINK}; vBig = step( 3.5, abs( iB.y - iA.y ) ); R = mix( R, 3.0 + 0.045 * d, vBig ) * up; // vBig: a sign three storeys tall` : ''}
	vec3 e = to / d, ax = ( iB - iA ) * 0.5; ax -= e * dot( ax, e ); // the rod as the eye sees it
	float h = length( ax ); ax = h > 0.05 ? ax / h : normalize( cross( e, vec3( 0.3, 0.1, 0.9 ) ) );
	vH = max( h / R, 0.02 ); vP = position.xy * vec2( 1.0, 1.0 + vH );
	vCol = iE * ${FALL.halo.toFixed(4)} / ( R * R ) * uRain * ( 1.0 - smoothstep( ${(FALL.haloFar * 0.6).toFixed(1)}, ${FALL.haloFar.toFixed(1)}, d ) )${WALKING ? ' * ( 1.0 - 0.55 * smoothstep( 14.0, 70.0, d ) ) * up * up * up * smoothstep( 2.5, 13.0, d ) * mix( 1.0, 0.8 * smoothstep( 0.22, 0.75, abs( e.x ) ), vBig )' : ` * smoothstep( ${FALL.haloNear[0].toFixed(1)}, ${FALL.haloNear[1].toFixed(1)}, d )`};
	${WALKING ? `vLamp = step( iE.b * 1.3, iE.r ) * step( iE.r * 0.55, iE.g ) * step( iE.r * 0.25, iE.b ); // a warm lamp, not a red or yellow tube. Pale amber: the brightest of each channel is kept (glowBlend), so deeper amber over grey-blue mist came out brick red
	if ( vLamp > 0.5 ) vCol *= vec3( 0.36, 0.43, 0.52 ); else if ( vCol.r > vCol.b * 1.3 ) vCol *= vec3( 1.0, 0.76, 0.72 );` : ''}
	// drawn nearer and smaller by as much: the lit air reaches towards the eye, so the wall beside a sign must not cut it
	gl_Position = projectionMatrix * viewMatrix * vec4( cameraPosition + ( to + ( cross( ax, e ) * vP.x + ax * vP.y ) * R ) * ${WALKING ? `mix( ${FALL.haloPull.toFixed(2)}, 1.0, smoothstep( 3.5, 6.0, cameraPosition.y ) )` : FALL.haloPull.toFixed(2)}, 1.0 );
}`;
const HALO_FS = `
varying vec2 vP; varying vec3 vCol; varying float vH;${WALKING ? ' varying float vLamp, vBig;' : ''}
void main() { // light scattered by the air just round the rod: 1 / distance^2 from each piece of it, let down to 0 at the rim
	float o = max( abs( vP.y ) - vH, 0.0 ), w = max( 0.0, 1.0 - vP.x * vP.x - o * o ), r = sqrt( vP.x * vP.x + ${WALKING ? `mix( mix( ${(FALL.haloCore ** 2).toFixed(5)}, 0.10, vBig ), 0.00250, vLamp )` : (FALL.haloCore ** 2).toFixed(5)} );
	${WALKING ? 'vec3 col = mix( vCol, vCol.r * vec3( 1.0, 0.92, 0.78 ), vLamp * exp( - 38.0 * ( vP.x * vP.x + vP.y * vP.y ) ) ); // near white at the globe, amber where the air is lit thinly\n\tcol *= mix( 1.0, exp( - 26.0 * ( vP.x * vP.x + vP.y * vP.y ) ), vLamp ); // a street lamp has only its core here: the wide glow is added by streetlights.js, this one is laid over what is behind it and would end in a ring' : ''}
	gl_FragColor = vec4( ${WALKING ? 'col' : 'vCol'} * w * w * ( atan( ( vP.y + vH ) / r ) - atan( ( vP.y - vH ) / r ) ) / ( 2.0 * vH * r ), 1.0 );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`;
const CONE_VS = `
attribute vec3 iPos; attribute vec3 iE; uniform float uRain; varying vec2 vP; varying vec3 vCol;
void main() {
	vec3 e = iPos - cameraPosition; float d = length( e ), f = length( e.xz ) / d;
	vP = vec2( position.x, 0.5 - 0.5 * position.y );
	vCol = iE * ${FALL.cone.toFixed(5)} * uRain * f * f * smoothstep( 1.5, 6.0, d ); // seen from above it is only the bright road
	gl_Position = projectionMatrix * viewMatrix * vec4( iPos + normalize( vec3( e.z, 0.0, - e.x ) ) * position.x * ${FALL.coneW.toFixed(2)} - vec3( 0.0, vP.y * iPos.y, 0.0 ), 1.0 );
}`;
const CONE_FS = `
varying vec2 vP; varying vec3 vCol;
void main() { // light per area 1 / v^2, depth of the lit air v
	float s = vP.x / ( 0.1 + 0.9 * vP.y ), w = max( 0.0, 1.0 - s * s );
	gl_FragColor = vec4( vCol * w * w * ( 1.0 - vP.y ) / ( vP.y + 0.08 ), 1.0 );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`;
const SHEET_VS = `
attribute vec4 aDrop; uniform float uT, uRain; uniform vec2 uDrift, uWind; uniform sampler2D uCover; uniform vec4 uMap; uniform vec2 uCells;
varying vec2 vP; varying vec3 vCol;
${GUST}${LIGHT}
void main() {
	gl_Position = vec4( 0.0, 0.0, 2.0, 1.0 ); vP = position.xy; vCol = vec3( 0.0 );
	vec2 q = cameraPosition.xz + ( fract( ( aDrop.xz * ${FALL.sheetBox.toFixed(1)} + uDrift - cameraPosition.xz ) / ${FALL.sheetBox.toFixed(1)} + 0.5 ) - 0.5 ) * ${FALL.sheetBox.toFixed(1)};
	vec3 p = vec3( q.x, 1.0 + 11.0 * aDrop.y, q.y ), eye = cameraPosition - p; float d = length( eye );
	float k = smoothstep( ${FALL.sheetFade[0].toFixed(1)}, ${FALL.sheetFade[1].toFixed(1)}, d ) * ( 1.0 - smoothstep( ${FALL.sheetFade[2].toFixed(1)}, ${FALL.sheetFade[3].toFixed(1)}, d ) );
	vec2 m = ( q - uMap.xy ) / uMap.z;
	if ( k <= 0.0 || m.x > 0.0 && m.y > 0.0 && m.x < uCells.x && m.y < uCells.y && texture2D( uCover, m / uCells ).r * uMap.w > p.y ) return;
	float g = gust( q - uDrift, uT ), u = fract( aDrop.w * 97.31 ), w = mix( ${FALL.sheetW[0].toFixed(2)}, ${FALL.sheetW[1].toFixed(2)}, aDrop.w * aDrop.w );
	vec3 e = eye / d, side = normalize( vec3( e.z, 0.0, - e.x ) ), up = normalize( vec3( - uWind.x, 7.0, - uWind.y ) );
	vCol = dropLight( p, e, 6.0 ) * ${FALL.sheet.toFixed(4)} * k * uRain * g * g * dot( e.xz, e.xz );
	gl_Position = projectionMatrix * viewMatrix * vec4( p + side * position.x * w + up * position.y * mix( ${FALL.sheetH[0].toFixed(2)}, ${FALL.sheetH[1].toFixed(2)}, u ), 1.0 );
}`;
const SHEET_FS = `
varying vec2 vP; varying vec3 vCol;
void main() {
	vec2 a = max( vec2( 0.0 ), 1.0 - vP * vP ); a *= a;
	gl_FragColor = vec4( vCol * a.x * a.y, 1.0 );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`;

// lamps: [{p, n: facing, e}], everything that shines on the street (rain-splash.js list); near: its uniforms, the ones that matter here
export function createFall(THREE, { seed, gusts, cover, lamps: all, near, district = null }) {
  const lamps = all.filter((l) => !l.r); // no halo or cone for the overhead signs: their boxes glow themselves
  const group = new THREE.Group(); group.name = 'rain.fall';
  const quad = () => {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    return g;
  };
  const add = (name, g, vs, fs, uniforms, blending) => {
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ name, vertexShader: vs, fragmentShader: fs, uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending }));
    m.name = name; m.frustumCulled = false; m.userData.liveOnly = true; m.renderOrder = 5; group.add(m);
    return m;
  };
  const n = Math.round(FALL.drops * (WALKING ? Q.rain : 1)), total = n + FALL.lampDrops * FALL.lampCount;
  const seeds = new Float32Array(total * 4), home = new Float32Array(total * 4);
  for (let i = 0; i < total; i++) seeds.set(dropSeed(seed, i), i * 4);
  const h8 = new Uint8Array(cover.nx * cover.nz), step = 0.25;
  for (let i = 0; i < h8.length; i++) h8[i] = Math.min(255, Math.round(cover.h[i] / step));
  const tex = new THREE.DataTexture(h8, cover.nx, cover.nz, THREE.RedFormat); tex.needsUpdate = true; tex.unpackAlignment = 1;
  const vecs = (k, V) => ({ value: Array.from({ length: k }, () => new V()) });
  const U = { ...near, uT: { value: 0 }, uRain: { value: 0 }, uPx: { value: 0.0015 }, uShutter: { value: FALL.shutter }, uLens: { value: 1 }, uZoom: { value: 1 }, uBox: { value: new THREE.Vector3() }, uDrift: { value: new THREE.Vector2() }, uWind: { value: new THREE.Vector2() },
    uCover: { value: tex }, uMap: { value: new THREE.Vector4(cover.x0, cover.z0, cover.cell, 255 * step) }, uCells: { value: new THREE.Vector2(cover.nx, cover.nz) }, uCar: vecs(10, THREE.Vector4), uCarSize: vecs(10, THREE.Vector3) };
  if (WALKING) windLamps(U);
  const dg = quad();
  dg.setAttribute('aDrop', new THREE.InstancedBufferAttribute(seeds, 4));
  const homes = new THREE.InstancedBufferAttribute(home, 4); dg.setAttribute('aHome', homes);
  const drops = add('rain', dg, DROP_VS, DROP_FS, U, THREE.CustomBlending);
  Object.assign(drops.material, { blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  const inst = (g, count, ...names) => names.map((k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3); g.setAttribute(k, a); return a; });
  const hg = quad(), [iA, iB, iE] = inst(hg, FALL.haloCount, 'iA', 'iB', 'iE');
  const cg = quad(), [cP, cE] = inst(cg, FALL.coneCount, 'iPos', 'iE');
  const sg = quad(); sg.setAttribute('aDrop', new THREE.InstancedBufferAttribute(seeds.slice(0, FALL.sheets * 4), 4)); sg.instanceCount = Math.round(FALL.sheets * (WALKING ? (Q.name === 'low' ? 0.25 : Math.sqrt(Q.rain)) : 1));
  const cones = add('rain.cone', cg, CONE_VS, CONE_FS, { uRain: U.uRain }, THREE.AdditiveBlending);
  const sheets = add('rain.sheet', sg, SHEET_VS, SHEET_FS, U, THREE.AdditiveBlending);
  const halos = add('rain.halo', hg, HALO_VS, HALO_FS, { uRain: U.uRain }, THREE.AdditiveBlending);
  Object.assign(halos.material, glowBlend(THREE));
  const turn = new THREE.Quaternion(), at = new THREE.Vector3();
  let seen = '';
  const posts = lamps.filter((l) => l.p[1] > 4 && l.n && l.n[1] < -0.9 && l.e[0] + l.e[1] + l.e[2] > 8);
  const rods = glowRods(WALKING ? lamps.filter((l) => !l.bare) : lamps).map((r) => ({ r, p: [0, 1, 2].map((k) => (r[k] + r[k + 3]) / 2), w: r[6] + r[7] + r[8] }));
  // on foot the few very large signs (district/facade-signs.js) colour the wet air a good way round them; all look along the main roads (x), and from the side they light no air
  if (WALKING) district?.group?.traverse((o) => { for (const l of o.userData.panels ?? []) if (l.air) rods.push({ r: l.air, p: l.p, w: 60 }); });
  return {
    group, drops, halos, cones, sheets, rods, uniforms: U,
    apply(stateMap, t, cam, [rain, , wx, wz], c) {
      const lens = cam ? Math.max(1, FALL.lens / (Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2) / cam.zoom)) : 1;
      U.uBox.value.set(0, 0, -1); if (cam) U.uBox.value.applyQuaternion(cam.getWorldQuaternion(turn));
      const reach = Math.max(1, Math.min(lens, (c[1] - 2) / Math.max(-U.uBox.value.y, 0.01) / FALL.ahead)); // the box stays above the ground looked down on
      U.uLens.value = reach; U.uZoom.value = lens; U.uBox.value.multiplyScalar(FALL.ahead * (reach - 1)).add(at.set(...c));
      U.uT.value = t; U.uRain.value = rain; U.uDrift.value.set(...windDrift(gusts, t)); U.uWind.value.set(wx, wz); if (WALKING) windNow(t, U.uDrift.value, wx, wz);
      if (cam) U.uPx.value = 2 * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2) / cam.zoom / 640;
      let k = 0;
      for (const s of stateMap?.values?.() ?? []) if ((s.kind === 'car' || s.kind === 'tram') && k < 10) {
        const [qx, qy, qz, qw] = s.quat, tram = s.kind === 'tram';
        U.uCar.value[k].set(s.pos[0], s.pos[2], 1 - 2 * (qy * qy + qz * qz), 2 * (qx * qz - qw * qy));
        U.uCarSize.value[k++].set(tram ? 5.5 : 2.35, tram ? 1.5 : 0.9, tram ? 4.4 : 1.5);
      }
      for (; k < 10; k++) U.uCarSize.value[k].set(0, 0, 0);
      // which lights are near changes slowly: look again only when the eye enters another cubic metre
      const here = c.map(Math.round), key = here.join();
      if (key === seen) return;
      seen = key;
      const far = ({ p }) => (p[0] - here[0]) ** 2 + (p[1] - here[1]) ** 2 + (p[2] - here[2]) ** 2;
      const by = posts.map((l) => [far(l), l]).sort((a, b) => a[0] - b[0]);
      const lit = by.slice(0, FALL.coneCount); lit.forEach(([, l], j) => { cP.setXYZ(j, ...l.p); cE.setXYZ(j, ...l.e); });
      cg.instanceCount = lit.length; cP.needsUpdate = cE.needsUpdate = true; by.length = Math.min(by.length, FALL.lampCount);
      home.fill(0);
      by.forEach(([, l], j) => { for (let i = 0; i < FALL.lampDrops; i++) home.set([l.p[0], l.p[1] - 1.9, l.p[2], 1], (n + j * FALL.lampDrops + i) * 4); });
      dg.instanceCount = n + by.length * FALL.lampDrops; homes.needsUpdate = true;
      const glow = rods.map((l) => [far(l), l]).filter(([d]) => d < FALL.haloFar ** 2).sort((a, b) => b[1].w / (b[0] + 20) - a[1].w / (a[0] + 20)).slice(0, FALL.haloCount);
      glow.forEach(([, { r }], j) => { iA.setXYZ(j, ...r.slice(0, 3)); iB.setXYZ(j, ...r.slice(3, 6)); iE.setXYZ(j, ...r.slice(6)); });
      hg.instanceCount = glow.length; iA.needsUpdate = iB.needsUpdate = iE.needsUpdate = true;
    },
    exported: () => ({ ...FALL, seed, gusts, rods: rods.map(({ r }) => r), posts: posts.map(({ p, e }) => [...p, ...e]) }),
  };
}
