// Falling rain and what it does to light. A drop has no light of its own: it bends the lamps, signs and sky around it
// towards the eye, for the 1/30 s of a film frame. So a streak is a soft smear whose brightness is
// (light at the drop) x (share of the pixel it covers): bright against a lamp, faint in the dark, wide and see-through
// near the lens (out of focus), and gone into the general mist a few metres on. It covers what is behind it with the light
// around it, so against an open sky as bright as itself it does not show.
// The drops fill a box that wraps round the camera but stand still in the world: walk and they pass you.
// All of it is a pure function of (seed, t, camera). sandbox/living/rain_fall.py draws the same drops in Blender.

import { WALKING, glowBlend } from '../district/walking.js';

export const FALL = {
  box: [24, 14, 24], drops: 18000,           // m; drops in the box in full rain (the finer ones are the mist)
  lampBox: [6, 5.4, 6], lampDrops: 420, lampCount: 6, // rain lit up under the nearest lamps, seen from further off
  shutter: 1 / 30, aperture: 0.006, focus: 11, // s; m: lens opening, distance in focus
  minPx: 0.9, near: 0.5, fade: [6.5, 11.8],  // px; m: closer drops are off the lens; m: drops merge into the mist
  gain: 50, sky: 0.36, back: 0.2, forward: 2.5, // light a drop sends on: from the sky; from a lamp behind the eye .. behind the drop
  halo: 0.013, haloCount: 40, haloFar: 110, haloR: [2.4, 0.1], haloCore: 0.28, haloPull: 0.72, // glow of the wet air round a light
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
const wrap = (x, c, L) => c + ((((x - c) / L + 0.5) % 1) + 1) % 1 * L - L / 2;
// Where drop i is at time t, in the box round c.
export function dropAt(u, t, drift, c, box = FALL.box) {
  return [wrap(u[0] * box[0] + drift[0], c[0], box[0]), wrap(u[1] * box[1] - dropSpeed(dropSize(u[3])) * t, c[1], box[1]), wrap(u[2] * box[2] + drift[1], c[2], box[2])];
}

const LIGHT = `
uniform vec4 uP[${LAMPS}]; uniform vec3 uE[${LAMPS}]; uniform vec3 uSky;
vec3 dropLight( vec3 p, vec3 toEye ) {
	vec3 c = uSky * ${FALL.sky.toFixed(3)};
	for ( int i = 0; i < ${LAMPS}; i ++ ) {
		vec3 d = p - uP[ i ].xyz; float r2 = dot( d, d );
		float f = max( 0.0, 0.5 + 0.5 * dot( d, toEye ) / sqrt( r2 + 1e-4 ) ); f *= f; f *= f * f;
		c += mix( vec3( dot( uE[ i ], vec3( 0.3333 ) ) ), uE[ i ], 0.4 ) * ( ${FALL.back.toFixed(3)} + ${FALL.forward.toFixed(3)} * f ) / ( r2 + 0.3 );
	}
	return c;
}`;
const DROP_VS = `
attribute vec4 aDrop; attribute vec4 aHome; // aHome: centre of a lamp's box and 1, or 0 for the box round the camera
uniform float uT, uRain, uPx, uShutter; uniform vec2 uDrift, uWind; uniform sampler2D uCover; uniform vec4 uMap; uniform vec2 uCells;
uniform vec4 uCar[ 10 ]; uniform vec3 uCarSize[ 10 ];
varying vec2 vUv; varying vec4 vCol;
${LIGHT}
void main() {
	gl_Position = vec4( 0.0, 0.0, 2.0, 1.0 ); vUv = position.xy; vCol = vec4( 0.0 );
	if ( fract( aDrop.w * 97.31 ) > uRain ) return;
	vec3 box = aHome.w > 0.5 ? vec3( ${FALL.lampBox.map((v) => v.toFixed(2))} ) : vec3( ${FALL.box.map((v) => v.toFixed(2))} );
	vec3 c = aHome.w > 0.5 ? aHome.xyz : cameraPosition;
	float D = 0.0015 + 0.0025 * aDrop.w * aDrop.w, v = 9.65 - 10.3 * exp( - 600.0 * D );
	vec3 p = c + ( fract( ( aDrop.xyz * box + vec3( uDrift.x, - v * uT, uDrift.y ) - c ) / box + 0.5 ) - 0.5 ) * box;
	vec3 eye = cameraPosition - p; float d = length( eye );
	if ( d < ${FALL.near.toFixed(2)} || p.y < 0.05 ) return;
	vec2 m = ( p.xz - uMap.xy ) / uMap.z;
	if ( m.x > 0.0 && m.y > 0.0 && m.x < uCells.x && m.y < uCells.y && texture2D( uCover, m / uCells ).r * uMap.w > p.y ) return;
	for ( int i = 0; i < 10; i ++ ) { // cars and trams carry their roof with them
		vec2 q = p.xz - uCar[ i ].xy;
		if ( p.y < uCarSize[ i ].z && abs( dot( q, uCar[ i ].zw ) ) < uCarSize[ i ].x && abs( q.x * uCar[ i ].w - q.y * uCar[ i ].z ) < uCarSize[ i ].y ) return;
	}
	vec3 e = eye / d, run = vec3( uWind.x, - v, uWind.y ) * uShutter;
	vec3 side = cross( run, e ); side /= max( length( side ), 1e-5 );
	float w = D + ${FALL.aperture.toFixed(4)} * abs( 1.0 - d / ${FALL.focus.toFixed(1)} ); w = max( w, ${FALL.minPx.toFixed(2)} * uPx * d );
	float k = ${FALL.gain.toFixed(2)} * D / w * D / length( run );
	k *= aHome.w > 0.5 ? smoothstep( ${FALL.fade[0]}, ${FALL.fade[1]}, d ) : 1.0 - smoothstep( ${FALL.fade[0]}, ${FALL.fade[1]}, d );
	k *= smoothstep( ${FALL.near.toFixed(2)}, ${(FALL.near * 3).toFixed(2)}, d );
	vCol = vec4( dropLight( p, e ), min( k, 1.0 ) );
	// a drop falling straight at the eye is still as long as it is wide
	vec3 along = run * 0.5 + normalize( cross( e, side ) ) * w * 0.5 * sign( dot( cross( e, side ), run ) + 1e-6 );
	p += side * position.x * w + along * position.y;
	gl_Position = projectionMatrix * viewMatrix * vec4( p, 1.0 );
}`;
const DROP_FS = `
varying vec2 vUv; varying vec4 vCol;
void main() {
	float a = max( 0.0, 1.0 - vUv.x * vUv.x ), b = max( 0.0, 1.0 - vUv.y * vUv.y ); // soft sides, softer ends
	gl_FragColor = vec4( vCol.rgb, vCol.a * a * a * b );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`;
// (a halo that grows with distance suits the film's long views; a walker looks along rows of lamps, where it would swallow the street)
const HALO_R = WALKING ? [1.5, 0.018] : FALL.haloR;
const HALO_VS = `
attribute vec3 iPos; attribute vec3 iE; uniform float uRain; varying vec2 vUv; varying vec3 vCol; varying float vR;
void main() {
	vec3 to = iPos - cameraPosition; float d = length( to );
	vR = ${HALO_R[0].toFixed(2)} + ${HALO_R[1].toFixed(3)} * d; vUv = position.xy;
	vCol = iE * ${FALL.halo.toFixed(4)} * uRain * ( 1.0 - smoothstep( ${(FALL.haloFar * 0.6).toFixed(1)}, ${FALL.haloFar.toFixed(1)}, d ) )${WALKING ? ' * ( 1.0 - 0.55 * smoothstep( 14.0, 70.0, d ) )' : ''};
	// drawn nearer and smaller by as much: the lit air reaches towards the eye, so the wall beside a sign must not cut it
	vec3 r = vec3( viewMatrix[ 0 ][ 0 ], viewMatrix[ 1 ][ 0 ], viewMatrix[ 2 ][ 0 ] ), u = vec3( viewMatrix[ 0 ][ 1 ], viewMatrix[ 1 ][ 1 ], viewMatrix[ 2 ][ 1 ] );
	gl_Position = projectionMatrix * viewMatrix * vec4( cameraPosition + ( to + ( r * position.x + u * position.y ) * vR ) * ${FALL.haloPull.toFixed(2)}, 1.0 );
}`;
const HALO_FS = `
varying vec2 vUv; varying vec3 vCol; varying float vR;
void main() {
	float q = dot( vUv, vUv ); if ( q > 1.0 ) discard;
${WALKING ? `	float r = sqrt( q ) * vR, skirt = 1.0 / ( 1.0 + pow( r / 0.23, 1.7 ) ); // a hot core and a skirt that loses its colour in the wet air
	vec3 c = vCol * 7.5 * skirt * ( 1.0 - q ) * ( 1.0 - q ); gl_FragColor = vec4( mix( vec3( dot( c, vec3( 0.3, 0.5, 0.2 ) ) ) * vec3( 1.0, 1.0, 1.04 ), c, 0.35 + 0.65 * smoothstep( 0.05, 0.5, skirt ) ), 1.0 );` :
`	gl_FragColor = vec4( vCol * ( 1.0 - q ) * ( 1.0 - q ) / ( sqrt( q ) * vR + ${FALL.haloCore.toFixed(3)} ), 1.0 ); // light scattered once by the air on the way past: 1 / distance`}
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`;

// lamps: [{p, e}], everything that shines on the street (rain-splash.js list); near: its uniforms, the ones that matter here
export function createFall(THREE, { seed, gusts, cover, lamps, near }) {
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
  const n = FALL.drops, total = n + FALL.lampDrops * FALL.lampCount;
  const seeds = new Float32Array(total * 4), home = new Float32Array(total * 4);
  for (let i = 0; i < total; i++) seeds.set(dropSeed(seed, i), i * 4);
  const h8 = new Uint8Array(cover.nx * cover.nz), step = 0.25;
  for (let i = 0; i < h8.length; i++) h8[i] = Math.min(255, Math.round(cover.h[i] / step));
  const tex = new THREE.DataTexture(h8, cover.nx, cover.nz, THREE.RedFormat); tex.needsUpdate = true; tex.unpackAlignment = 1;
  const vecs = (k, V) => ({ value: Array.from({ length: k }, () => new V()) });
  const U = { ...near, uT: { value: 0 }, uRain: { value: 0 }, uPx: { value: 0.0015 }, uShutter: { value: FALL.shutter }, uDrift: { value: new THREE.Vector2() }, uWind: { value: new THREE.Vector2() },
    uCover: { value: tex }, uMap: { value: new THREE.Vector4(cover.x0, cover.z0, cover.cell, 255 * step) }, uCells: { value: new THREE.Vector2(cover.nx, cover.nz) }, uCar: vecs(10, THREE.Vector4), uCarSize: vecs(10, THREE.Vector3) };
  const dg = quad();
  dg.setAttribute('aDrop', new THREE.InstancedBufferAttribute(seeds, 4));
  const homes = new THREE.InstancedBufferAttribute(home, 4); dg.setAttribute('aHome', homes);
  const drops = add('rain', dg, DROP_VS, DROP_FS, U, THREE.NormalBlending);
  const hg = quad(), iPos = new THREE.InstancedBufferAttribute(new Float32Array(FALL.haloCount * 3), 3), iE = new THREE.InstancedBufferAttribute(new Float32Array(FALL.haloCount * 3), 3);
  hg.setAttribute('iPos', iPos); hg.setAttribute('iE', iE);
  const halos = add('rain.halo', hg, HALO_VS, HALO_FS, { uRain: U.uRain }, THREE.AdditiveBlending);
  Object.assign(halos.material, glowBlend(THREE));
  let seen = '';
  const posts = lamps.filter((l) => l.p[1] > 3 && l.e[0] + l.e[1] + l.e[2] > 8);
  return {
    group, drops, halos, uniforms: U,
    apply(stateMap, t, cam, [rain, , wx, wz], c) {
      U.uT.value = t; U.uRain.value = rain; U.uDrift.value.set(...windDrift(gusts, t)); U.uWind.value.set(wx, wz);
      if (cam) U.uPx.value = 2 * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2) / cam.zoom / 640;
      let k = 0;
      for (const s of stateMap?.values?.() ?? []) if ((s.kind === 'car' || s.kind === 'tram') && k < 10) {
        const [qx, qy, qz, qw] = s.quat, tram = s.kind === 'tram';
        U.uCar.value[k].set(s.pos[0], s.pos[2], 1 - 2 * (qy * qy + qz * qz), 2 * (qx * qz - qw * qy));
        U.uCarSize.value[k++].set(tram ? 5.5 : 2.35, tram ? 1.5 : 0.9, tram ? 4.4 : 1.5);
      }
      for (; k < 10; k++) U.uCarSize.value[k].set(0, 0, 0);
      // which lights are near changes slowly: look again only when the eye enters another cubic metre
      const at = c.map(Math.round), key = at.join();
      if (key === seen) return;
      seen = key;
      const far = ({ p }) => (p[0] - at[0]) ** 2 + (p[1] - at[1]) ** 2 + (p[2] - at[2]) ** 2;
      const by = posts.map((l) => [far(l), l]).sort((a, b) => a[0] - b[0]).slice(0, FALL.lampCount);
      home.fill(0);
      by.forEach(([, l], j) => { for (let i = 0; i < FALL.lampDrops; i++) home.set([l.p[0], l.p[1] - 1.9, l.p[2], 1], (n + j * FALL.lampDrops + i) * 4); });
      dg.instanceCount = n + by.length * FALL.lampDrops; homes.needsUpdate = true;
      const glow = lamps.map((l) => [far(l), l]).filter(([d, l]) => d < FALL.haloFar ** 2 && !l.bare).sort((a, b) => (b[1].e[0] + b[1].e[1] + b[1].e[2]) / (b[0] + 20) - (a[1].e[0] + a[1].e[1] + a[1].e[2]) / (a[0] + 20)).slice(0, FALL.haloCount);
      glow.forEach(([, l], j) => { iPos.setXYZ(j, ...l.p); iE.setXYZ(j, ...l.e); });
      hg.instanceCount = glow.length; iPos.needsUpdate = iE.needsUpdate = true;
    },
    exported: () => ({ ...FALL, seed, gusts }),
  };
}
