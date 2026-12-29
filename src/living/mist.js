// Harbour mist for the live view: the same analytic height mist the Blender render uses (mist_group in
// sandbox/living/blender_living.py), patched into three's fog chunks so every fogged material gets it on top of the
// scene's linear fog, which it takes over from beyond 400 m. air: thin everywhere, denser low down. bank: the cloud sitting on the hills north of the city.
import { WALKING, SHADED } from './district/walking.js';
export const MIST = { density: 0.0008, height: 150, air: [0.034, 0.049, 0.061], bank: 0.0075, bankFrom: -500, bankHeight: 85, low: SHADED ? [0.050, 0.066, 0.075] : [0.060, 0.092, 0.114], high: SHADED ? [0.034, 0.047, 0.056] : [0.028, 0.051, 0.071],
  // Rain in the air between the houses, lit by the signs. It thickens with distance (the near air stays clear), thins out
  // above the roofs, and turns from the teal of the street to the pale violet the city throws on the clouds.
  street: WALKING ? 43 : 55, streetPow: WALKING ? 1.9 : 1.6, streetHeight: WALKING ? 21 : 18, streetFrom: [0, 20], streetAir: WALKING ? [0.037, 0.061, 0.068] : [0.022, 0.046, 0.050], streetFar: WALKING ? [0.063, 0.083, 0.102] : [0.046, 0.059, 0.084], streetTurn: [20, 90] };

const f = (v) => Number(v).toFixed(6), v3 = (c) => `vec3(${c.map(f).join(', ')})`;
export function installMist(THREE, m = MIST) {
  const C = THREE.ShaderChunk;
  C.fog_pars_vertex = C.fog_pars_vertex.replace('varying float vFogDepth;', 'varying float vFogDepth;\n\tvarying vec3 vMistPos;');
  C.fog_vertex = C.fog_vertex.replace('vFogDepth = - mvPosition.z;', 'vFogDepth = - mvPosition.z;\n\tvMistPos = ( inverse( viewMatrix ) * mvPosition ).xyz;');
  C.fog_pars_fragment = C.fog_pars_fragment.replace('varying float vFogDepth;', `varying float vFogDepth;
	varying vec3 vMistPos;
	float mistMean( float h0, float h1, float H ) { float d = h1 - h0; d = ( d < 0.0 ? - 1.0 : 1.0 ) * max( abs( d ), 0.05 ); return ( exp( - h0 / H ) - exp( - ( h0 + d ) / H ) ) * H / d; }
	float mistNoise( vec3 p ) { return 0.5 + 0.25 * sin( p.x + 2.1 * sin( p.y * 0.7 + p.z ) ) + 0.25 * sin( 2.3 * p.y + 1.7 * sin( p.x * 0.9 ) ); }`);
  C.fog_fragment = C.fog_fragment.replace('gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );', `gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor * ( 1.0 - smoothstep( 400.0, 600.0, vFogDepth ) ) );
	{
		float mL = distance( vMistPos, cameraPosition ), h1 = max( vMistPos.y, 0.0 ), h0 = max( cameraPosition.y, 0.0 );
		float t0 = clamp( ( cameraPosition.z - ( ${f(m.bankFrom)} ) ) / max( cameraPosition.z - vMistPos.z, 0.1 ), 0.0, 1.0 );
		float air = mL * ${f(m.density)} * mistMean( h0, h1, ${f(m.height)} );
		float bank = mL * ( 1.0 - t0 ) * ${f(m.bank)} * mistMean( mix( h0, h1, t0 ), h1, ${f(m.bankHeight)} ) * ( 0.4 + 1.4 * mistNoise( vMistPos * vec3( 0.012, 0.03, 0.008 ) ) );
		vec3 mistC = mix( ${v3(m.low)}, ${v3(m.high)}, smoothstep( 50.0, 260.0, h1 ) );
		float street = pow( mL * mistMean( h0, h1, ${f(m.streetHeight)} ) / ${f(m.street)}, ${f(m.streetPow)} ) * smoothstep( ${f(m.streetFrom[0])}, ${f(m.streetFrom[1])}, vMistPos.z )${WALKING ? ' * ( 1.0 - 0.6 * smoothstep( 7.0, 26.0, cameraPosition.y ) ) * ( 1.0 - 0.62 * smoothstep( 76.0, 98.0, vMistPos.x ) )' : ''}; // on foot less of it beyond the east arch, or the road would end in a blank pane; and thinner from above: there one looks down through little of it
		float tau = ( air + street + bank ) * step( fogFar, 1e5 ); // far 1e6: the walk page's brighter light, no mist
		mistC = mix( mix( ${v3(m.air)}, mix( ${v3(m.streetAir)}, ${v3(m.streetFar)}, smoothstep( ${f(m.streetTurn[0])}, ${f(m.streetTurn[1])}, mL ) )${WALKING ? ' * mix( 1.0, 0.55, smoothstep( 3.0, 20.0, h1 ) ) * mix( vec3( 1.0 ), vec3( 0.62, 0.66, 0.62 ), smoothstep( 76.0, 98.0, vMistPos.x ) )' : ''}, street / max( air + street, 1e-5 ) ), mistC, bank / max( tau, 1e-5 ) );
		#ifdef TONE_MAPPING
			mistC = toneMapping( mistC );
		#endif
		gl_FragColor.rgb = mix( gl_FragColor.rgb, linearToOutputTexel( vec4( mistC, 1.0 ) ).rgb, 1.0 - exp( - tau ) );
	}`);
}
