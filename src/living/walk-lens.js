// The lens of the walking page: what an eye or a camera adds to the drawn picture. Bloom round what is truly bright, one plane in
// focus and the rest a little soft, cool shadows against warm lights, darker corners, a hint of grain. Eleven small full-screen
// triangles, all but the last at half size or less. Only walk.html uses it; the shots and the film never load it.
//
// The world is drawn into a texture exactly as it would be on the screen (same tone curve, same display values; four samples a
// point, or one and its edges smoothed by a small pass: LIVE.samples), so that switching the lens on or off compiles nothing anew and the picture without it stays a finished one.

import { LIVE } from './quality.js';
import { ROOM } from './district/place-interiors.js';

// ------------------------------------------------------------------------------------------------ the walk's tone curve
// three's filmic curve bends each colour channel alone, so every strong amber or red ends up cream white. This one keeps that curve
// in the darks, and in the lights bends the brightest channel only, the others keep their share: a lamp stays amber, neon red.
// It is part of every material (THREE.CustomToneMapping), so it is there without the lens too.
export const TONE = { keep: 0.72, from: 0.12, to: 0.7, top: 0.9 }; // how much of the colour is kept, over which brightness, brightest value (linear)
export function installTone(THREE) {
  const C = THREE.ShaderChunk, own = 'vec3 CustomToneMapping( vec3 color ) { return color; }';
  if (!C.tonemapping_pars_fragment.includes(own)) return false; // another three: its own curve stays
  C.tonemapping_pars_fragment = C.tonemapping_pars_fragment.replace(own, `vec3 CustomToneMapping( vec3 color ) {
	vec3 film = ACESFilmicToneMapping( color );
	float peak = max( max( color.r, color.g ), max( color.b, 1e-5 ) );
	float s = clamp( RRTAndODTFit( vec3( peak * toneMappingExposure / 0.6 ) ).r, 0.0, 1.0 );
	vec3 kept = mix( film, color / peak * s, ${TONE.keep.toFixed(3)} * smoothstep( ${TONE.from.toFixed(3)}, ${TONE.to.toFixed(3)}, s ) );
	return kept * ( 1.0 - ${(1 - TONE.top).toFixed(3)} * kept );
}`);
  return true;
}

// ------------------------------------------------------------------------------------------------ focus
export const FOCUS = { near: 1.1, far: 14, ease: 3.5, blur: 0.013, most: 0.0085, soft: [0.5, 1.2], nose: [0.3, 0.75], air: [0.0034, 18, 75] }; // m, m, 1/s, picture heights x m, picture heights; air: the wet air alone softens what is far, up to so much, from .. to m
export const SHARP = { value: 0 }; // 1: nothing goes soft ("Look around": one zooms in there to see how a thing is made, and the film's cameras come closer than an eye can focus)
// Radius of the blur of a thing at d metres with the eye set to s metres, in picture heights: a real lens, up to a limit.
// In front of the focus only what is right at the nose goes soft (all of it at nose[0] metres, nothing beyond nose[1]): the people one meets stay sharp, faces too.
// (soft[] is only about what may pull the focus: nearer things than that do not.)
export const blurAt = (d, s) => {
  const e = 1 / Math.min(FOCUS.far, Math.max(FOCUS.near, s)) - 1 / d, u = Math.min(1, Math.max(0, (d - FOCUS.nose[0]) / (FOCUS.nose[1] - FOCUS.nose[0])));
  return Math.min(FOCUS.most, FOCUS.blur * Math.abs(e) * (e < 0 ? 1 - u * u * (3 - 2 * u) : 1));
};

const VERT = 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4( position.xy, 0.0, 1.0 ); }';
const METRES = 'uniform vec2 uClip; float metres( float z ) { return uClip.x * uClip.y / max( uClip.y - z * ( uClip.y - uClip.x ), 1e-4 ); }';
// ------------------------------------------------------------------------------------------------ the grade
// One for every quality: the last pass of the lens has it, and so has the small pass that smooths the edges when the lens is off. It works on
// display values of the finished picture, so glow cards stay glow and never show their squares (a floor in the tone curve of each material would show them).
// The film's night: no black, shadows teal at about 30, more to see in the middle; lamplight (warm) keeps its depth, its brightest parts go paler.
// uNight: 1 out of doors, 0 in the tea house, which has light enough of its own.
export const NIGHT = { mid: 0.32, keep: 0.85, lift: [0.036, 0.047, 0.048], fall: 6, pale: 0.45, corners: 0.18 };
// The film's contrast on top: shadows a little deeper and blue-green (also under warm shop lamps), what is bright up to nearly white without losing its colour.
export const DEEP = { cool: 0.58, teal: [0.86, 1.03, 1.12], dark: 0.22, floor: 0.014, light: 0.52, amber: 0.45, from: 0.5, to: 0.84, knee: 0.8, top: 0.98 }; // floor: keeps the deepest from going to nothing; amber: how much less of the push lamplight gets, it is bright enough
// Last, once ground, haze and contrast all pull down together: the middle comes back up (street film: middle half about 68, darkest quarter about 33), deep shadow and signs stay.
export const MIDDLE = { k: 0.38, from: [0.04, 0.16], to: [0.3, 0.62], amber: 0.6 };
const g3 = (a) => `vec3( ${a.map((v) => v.toFixed(4)).join(', ')} )`;
export const GRADE = `uniform float uNight;
    vec3 grade( vec3 c, vec2 uv, float aspect ) {
      float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ), amber = ( c.r - c.b ) / max( c.r, 0.05 );
      float warm = smoothstep( 0.02, 0.4, amber ), lamp = smoothstep( 0.15, 0.6, amber ); // warm: the skirt of an amber glow is dim but not in shadow: cooled, it went green
      c = mix( c * mix( vec3( 0.91, 1.005, 1.04 ), vec3( 1.0, 0.985, 0.95 ), warm ) + vec3( 0.0, 0.003, 0.006 ), c * vec3( 1.03, 1.0, 0.955 ), smoothstep( 0.06, 0.55, l ) ); // cool shadows, warm lights
      c *= 1.0 + uNight * ${NIGHT.mid.toFixed(3)} * smoothstep( 0.02, 0.12, l ) * ( 1.0 - smoothstep( 0.2, 0.62, l ) ) * ( 1.0 - ${NIGHT.keep.toFixed(3)} * lamp );
      c += uNight * ${g3(NIGHT.lift)} * exp( - ${NIGHT.fall.toFixed(1)} * l );
      float top = max( c.r, max( c.g, c.b ) ), pale = smoothstep( 0.62, 0.84, c.g / max( c.r, 0.02 ) ) * smoothstep( 0.35, 0.75, l );
      c = mix( c, top * vec3( 1.0, 0.97, 0.84 ), ${NIGHT.pale.toFixed(3)} * uNight * pale * step( c.b, c.r ) );
      vec2 q = ( uv - 0.5 ) * vec2( min( aspect, 1.5 ), 1.0 );
      c *= 1.0 - ${NIGHT.corners.toFixed(3)} * smoothstep( 0.18, 1.0, dot( q, q ) );
      l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ); amber = ( c.r - c.b ) / max( c.r, 0.05 );
      vec3 d = mix( c, l * ${g3(DEEP.teal)}, ${DEEP.cool.toFixed(3)} * ( 1.0 - smoothstep( 0.05, 0.3, l ) ) * ( 1.0 - 0.15 * smoothstep( 0.55, 0.85, amber ) ) );
      d *= ( 1.0 - ${DEEP.dark.toFixed(3)} * smoothstep( 0.07, 0.16, l ) * ( 1.0 - smoothstep( 0.22, 0.42, l ) ) ) * ( 1.0 + ${DEEP.light.toFixed(3)} * ( 1.0 - ${DEEP.amber.toFixed(3)} * smoothstep( 0.35, 0.75, amber ) ) * smoothstep( ${DEEP.from.toFixed(3)}, ${DEEP.to.toFixed(3)}, l ) );
      d += ${g3(DEEP.teal.map((v) => v * DEEP.floor))} * ( 1.0 - smoothstep( 0.05, 0.13, l ) );
      l = dot( d, vec3( 0.2126, 0.7152, 0.0722 ) );
      d *= 1.0 + ${MIDDLE.k.toFixed(3)} * smoothstep( ${MIDDLE.from.map((v) => v.toFixed(3)).join(', ')}, l ) * ( 1.0 - smoothstep( ${MIDDLE.to.map((v) => v.toFixed(3)).join(', ')}, l ) ) * ( 1.0 - ${MIDDLE.amber.toFixed(3)} * smoothstep( 0.35, 0.75, amber ) );
      top = max( d.r, max( d.g, d.b ) );
      if ( top > ${DEEP.knee.toFixed(3)} ) d *= ( ${DEEP.knee.toFixed(3)} + ${(DEEP.top - DEEP.knee).toFixed(3)} * ( 1.0 - exp( ( ${DEEP.knee.toFixed(3)} - top ) / ${(DEEP.top - DEEP.knee).toFixed(3)} ) ) ) / top;
      return mix( c, d, uNight );
    }`;
// How much of the night an eye at p sees: 0 well inside the tea house, 1 from a metre and a half outside it, no jump at the door.
export function nightAt(p) {
  const out = Math.max(ROOM.x0 - p.x, p.x - ROOM.x0 - ROOM.w, ROOM.z0 - p.z, p.z - ROOM.z0 - ROOM.d, p.y - 0.15 - ROOM.h), u = Math.min(1, Math.max(0, (out + 0.4) / 1.9));
  return u * u * (3 - 2 * u);
}

// A thin edge of light on what stands close in front of something far behind it, in the colour of what shines there: people against the signs. Never brighter than that, or the steps of the depth picture would show as a dotted line.
// wide: m on the thing itself; behind: how much farther off the next point must be (share, m); far: m at which it is gone.
export const RIM = { wide: 0.014, behind: [1.2, 0.8], near: [0.7, 1.3], far: [8, 15], k: 0.6, share: 0.85 };
export const PASSES = {
  // One point that remembers how far off the middle of the view is (as 1/m); it moves there bit by bit, all on the card.
  focus: `uniform sampler2D tDepth; uniform float uEase; ${METRES}
    void main() {
      float s = 0.0, n = 0.0, a = 0.0, m = 0.0, v[25], w[25];
      for ( int i = -2; i <= 2; i ++ ) for ( int j = -2; j <= 2; j ++ ) {
        int k = ( i + 2 ) * 5 + j + 2;
        w[k] = 1.0 / ( 1.0 + float( i * i + j * j ) );
        float d = metres( texture2D( tDepth, vec2( 0.5 ) + vec2( float( i ) * 0.022, float( j ) * 0.035 ) ).r ), q = w[k] * smoothstep( ${FOCUS.soft[0].toFixed(2)}, ${FOCUS.soft[1].toFixed(2)}, d );
        v[k] = 1.0 / d; a += w[k] * v[k]; m += w[k]; s += q * v[k]; n += q;
      }
      // What is right at the nose (a post one walks past) does not pull the eye off the street, unless it fills the middle.
      float f = mix( a / m, s / max( n, 1e-4 ), smoothstep( 0.2, 0.45, n / m ) ), t = 0.0, u = 0.0;
      // Nor does someone or something off to one side: with enough of the middle farther off, the eye rests there (what is nearer stays sharp anyway).
      for ( int k = 0; k < 25; k ++ ) if ( v[k] <= f ) { t += w[k] * v[k]; u += w[k]; }
      f = mix( f, t / max( u, 1e-4 ), smoothstep( 0.25, 0.45, u / m ) );
      gl_FragColor = vec4( clamp( f, ${(1 / FOCUS.far).toFixed(4)}, ${(1 / FOCUS.near).toFixed(4)} ), 0.0, 0.0, uEase );
    }`,
  // Half size: the picture, and in alpha how far out of focus each point is (0..1 of the limit).
  half: `uniform sampler2D tScene, tDepth, tFocus; uniform vec2 uStep; uniform float uFocusOn; ${METRES}
    void main() {
      float z = min( min( texture2D( tDepth, vUv + uStep * vec2( -0.5, -0.5 ) ).r, texture2D( tDepth, vUv + uStep * vec2( 0.5, -0.5 ) ).r ), min( texture2D( tDepth, vUv + uStep * vec2( -0.5, 0.5 ) ).r, texture2D( tDepth, vUv + uStep * 0.5 ).r ) );
      float d = metres( z ), e = texture2D( tFocus, vec2( 0.5 ) ).r - 1.0 / d;
      float c = ${FOCUS.blur.toFixed(4)} * ( e < 0.0 ? -e * ( 1.0 - smoothstep( ${FOCUS.nose[0].toFixed(2)}, ${FOCUS.nose[1].toFixed(2)}, d ) ) : e );
      c = max( c, ${FOCUS.air[0].toFixed(4)} * smoothstep( ${FOCUS.air[1].toFixed(1)}, ${FOCUS.air[2].toFixed(1)}, d ) );
      gl_FragColor = vec4( texture2D( tScene, vUv ).rgb, uFocusOn * min( c / ${FOCUS.most.toFixed(4)}, 1.0 ) );
    }`,
  // Soft where out of focus: points on a disc. A sharp thing does not bleed into the soft ground behind it.
  soft: `uniform sampler2D tHalf; uniform vec2 uDisc;
    void main() {
      vec4 mid = texture2D( tHalf, vUv );
      if ( mid.a < 0.06 ) { gl_FragColor = mid; return; }
      vec3 sum = mid.rgb * mid.rgb; float n = 1.0;
      for ( int i = 1; i <= 14; i ++ ) {
        float r = sqrt( float( i ) / 14.0 ), a = float( i ) * 2.39996;
        vec4 p = texture2D( tHalf, vUv + uDisc * mid.a * r * vec2( cos( a ), sin( a ) ) );
        float w = clamp( p.a / max( mid.a * r, 1e-3 ), 0.0, 1.0 );
        sum += p.rgb * p.rgb * w; n += w;
      }
      gl_FragColor = vec4( sqrt( sum / n ), mid.a );
    }`,
  // Only what is truly bright: display values near the top, taken back to the light they stood for.
  bright: `uniform sampler2D tFrom; uniform vec2 uStep;
    void main() {
      vec3 sum = vec3( 0.0 );
      for ( int i = 0; i < 4; i ++ ) {
        vec3 c = texture2D( tFrom, vUv + uStep * vec2( i < 2 ? -0.5 : 0.5, ( i == 0 || i == 2 ) ? -0.5 : 0.5 ) ).rgb;
        float m = max( c.r, max( c.g, c.b ) );
        sum += c * c * smoothstep( 0.76, 0.955, m ) * ( 1.0 + 2.0 * smoothstep( 0.88, 0.955, m ) );
      }
      gl_FragColor = vec4( sum * 0.25, 1.0 );
    }`,
  down: `uniform sampler2D tFrom; uniform vec2 uStep;
    void main() {
      vec3 s = texture2D( tFrom, vUv ).rgb * 4.0;
      for ( int i = 0; i < 4; i ++ ) s += texture2D( tFrom, vUv + uStep * vec2( i < 2 ? -1.0 : 1.0, ( i == 0 || i == 2 ) ? -1.0 : 1.0 ) ).rgb;
      gl_FragColor = vec4( s / 8.0, 1.0 );
    }`,
  up: `uniform sampler2D tFrom, tOwn; uniform vec2 uStep;
    void main() {
      vec3 s = texture2D( tFrom, vUv ).rgb * 4.0;
      for ( int i = -1; i <= 1; i += 2 ) {
        s += 2.0 * ( texture2D( tFrom, vUv + uStep * vec2( float( i ), 0.0 ) ).rgb + texture2D( tFrom, vUv + uStep * vec2( 0.0, float( i ) ) ).rgb );
        s += texture2D( tFrom, vUv + uStep * vec2( float( i ), 1.0 ) ).rgb + texture2D( tFrom, vUv + uStep * vec2( float( i ), -1.0 ) ).rgb;
      }
      gl_FragColor = vec4( mix( texture2D( tOwn, vUv ).rgb, s / 16.0, 0.66 ), 1.0 );
    }`,
  last: `uniform sampler2D tScene, tSoft, tBloom, tDepth; uniform vec2 uSize; uniform float uTime, uBloom, uRim; ${METRES} ${GRADE}
    float grain( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
    void main() {
      vec3 c = texture2D( tScene, vUv ).rgb; vec4 soft = texture2D( tSoft, vUv );
      c = mix( c, soft.rgb, smoothstep( 0.10, 0.32, soft.a ) );
      float m = metres( texture2D( tDepth, vUv ).r );
      vec3 b = texture2D( tBloom, vUv ).rgb * uBloom * mix( 0.3, 1.0, smoothstep( 0.8, 3.5, m ) ); // the glow of a bright wall must not turn the dark head right in front of it pale
      c = sqrt( c * c + b * ( 1.0 - c * c ) );
      if ( uRim > 0.0 && m < ${RIM.far[1].toFixed(1)} ) {
        float w = clamp( ${RIM.wide.toFixed(4)} * uRim / m, 1.2 / uSize.y, 0.007 ), far = m * ${RIM.behind[0].toFixed(2)} + ${RIM.behind[1].toFixed(2)}; vec3 edge = c;
        for ( int i = 0; i < 3; i ++ ) { // left, right, above
          vec2 e = vec2( i == 0 ? - uSize.y / uSize.x : i == 1 ? uSize.y / uSize.x : 0.0, i == 2 ? 1.0 : 0.0 );
          float on = 0.5 * ( step( far, metres( texture2D( tDepth, vUv + e * w * 0.5 ).r ) ) + step( far, metres( texture2D( tDepth, vUv + e * w ).r ) ) );
          if ( on > 0.0 ) edge = max( edge, mix( c, ${RIM.share.toFixed(2)} * texture2D( tSoft, vUv + e * w * 4.0 ).rgb, on ) );
        }
        c = mix( c, edge, ${RIM.k.toFixed(2)} * smoothstep( ${RIM.near[0].toFixed(2)}, ${RIM.near[1].toFixed(2)}, m ) * ( 1.0 - smoothstep( ${RIM.far[0].toFixed(1)}, ${RIM.far[1].toFixed(1)}, m ) ) );
      }
      c = grade( c, vUv, uSize.x / uSize.y ); float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
      c += ( grain( gl_FragCoord.xy + fract( uTime * 7.13 ) * 311.0 ) - 0.5 ) * 0.022 * ( 1.0 - 0.6 * l );
      gl_FragColor = vec4( c, 1.0 );
    }`,
};

// Without the lens: the world drawn with one sample a point, and its stair-stepped edges smoothed afterwards by one small pass (after FXAA).
// Four samples a point cost about as much as everything else together where many people are in view (qa/walk-frame.mjs).
// uGrade: 1 when this goes straight to the screen, 0 when the lens still comes after it and grades there.
export const EDGES = `uniform sampler2D tScene; uniform vec2 uStep; uniform float uGrade; ${GRADE}
    vec4 done( vec3 c ) { return vec4( uGrade > 0.5 ? grade( c, vUv, uStep.y / uStep.x ) : c, 1.0 ); }
    float lum( vec3 c ) { return dot( c, vec3( 0.299, 0.587, 0.114 ) ); }
    void main() {
      vec3 m = texture2D( tScene, vUv ).rgb;
      float a = lum( texture2D( tScene, vUv + uStep * vec2( -1.0, -1.0 ) ).rgb ), b = lum( texture2D( tScene, vUv + uStep * vec2( 1.0, -1.0 ) ).rgb );
      float c = lum( texture2D( tScene, vUv + uStep * vec2( -1.0, 1.0 ) ).rgb ), d = lum( texture2D( tScene, vUv + uStep ).rgb ), l = lum( m );
      float lo = min( l, min( min( a, b ), min( c, d ) ) ), hi = max( l, max( max( a, b ), max( c, d ) ) );
      if ( hi - lo < max( 0.03, hi * 0.11 ) ) { gl_FragColor = done( m ); return; }
      vec2 dir = vec2( ( c + d ) - ( a + b ), ( a + c ) - ( b + d ) );
      float k = 1.0 / ( min( abs( dir.x ), abs( dir.y ) ) + max( ( a + b + c + d ) * 0.03125, 0.0078125 ) );
      dir = clamp( dir * k, -8.0, 8.0 ) * uStep;
      vec3 p = 0.5 * ( texture2D( tScene, vUv - dir / 6.0 ).rgb + texture2D( tScene, vUv + dir / 6.0 ).rgb );
      vec3 q = 0.5 * p + 0.25 * ( texture2D( tScene, vUv - dir * 0.5 ).rgb + texture2D( tScene, vUv + dir * 0.5 ).rgb );
      float t = lum( q ); gl_FragColor = done( t < lo || t > hi ? p : q );
    }`;

// -> { on, render(t), smooth(), size and cost }, or null when this browser cannot do it: then the page draws as it would without.
export function createLens(THREE, { renderer, scene, camera, bloom = 0.55 }) {
  const gl = renderer.getContext();
  if (typeof WebGL2RenderingContext === 'undefined' || !(gl instanceof WebGL2RenderingContext)) return null;
  if (!renderer.extensions.has('EXT_color_buffer_float') && !renderer.extensions.has('EXT_color_buffer_half_float')) return null;
  const target = (o = {}) => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false, ...o });
  const world = target({ type: THREE.UnsignedByteType, depthBuffer: true, samples: Math.min(LIVE.samples, renderer.capabilities.maxSamples) });
  // three applies the tone curve and the screen's colour values only when drawing to the screen or to a headset's texture; this flag
  // asks for the same here. The format is given by name, so the values are stored as they are.
  world.isXRRenderTarget = true; world.texture.colorSpace = renderer.outputColorSpace; world.texture.internalFormat = 'RGBA8';
  world.depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
  const flat = target({ type: THREE.UnsignedByteType, depthBuffer: true }); // the world for smooth()
  flat.isXRRenderTarget = true; flat.texture.colorSpace = renderer.outputColorSpace; flat.texture.internalFormat = 'RGBA8';
  const clean = target({ type: THREE.UnsignedByteType }); // the world with its edges smoothed, when it was drawn with fewer than four samples
  const half = target({ type: THREE.UnsignedByteType }), soft = target({ type: THREE.UnsignedByteType });
  const focus = target({ minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const chain = [4, 8, 16, 32].map((k) => ({ k, a: target(), b: k < 32 ? target() : null }));

  const quad = new THREE.Mesh(new THREE.BufferGeometry()), room = new THREE.Scene(), eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  quad.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  quad.frustumCulled = false; room.add(quad); room.matrixWorldAutoUpdate = false;
  const U = { uClip: { value: new THREE.Vector2() }, uFocusOn: { value: 1 }, uTime: { value: 0 }, uBloom: { value: bloom }, uSize: { value: new THREE.Vector2() }, uNight: { value: 1 }, uRim: { value: 1 }, uGrade: { value: 0 } };
  const mats = Object.fromEntries(Object.entries({ ...PASSES, edges: EDGES }).map(([k, f]) => {
    const own = {}; for (const [, n] of f.matchAll(/\b(t[A-Z]\w+)\b/g)) own[n] ??= { value: null };
    for (const n of ['uStep', 'uDisc']) if (f.includes(n)) own[n] = { value: new THREE.Vector2() };
    if (k === 'focus') own.uEase = { value: 1 };
    const u = { ...own }; for (const n in U) if (f.includes(n)) u[n] = U[n];
    const m = new THREE.ShaderMaterial({ name: `lens.${k}`, uniforms: u, vertexShader: VERT, fragmentShader: `varying vec2 vUv;\n${f}`, depthTest: false, depthWrite: false, toneMapped: false, blending: k === 'focus' ? THREE.NormalBlending : THREE.NoBlending, transparent: k === 'focus' });
    return [k, m];
  }));
  const pass = (k, to, tex, step) => {
    const u = mats[k].uniforms; for (const n in tex) u[n].value = tex[n]; if (step) u[k === 'soft' ? 'uDisc' : 'uStep'].value.copy(step);
    quad.material = mats[k]; renderer.setRenderTarget(to); renderer.render(room, eye);
  };
  const size = new THREE.Vector2(), at = new THREE.Vector3(1e9, 0, 0), dir = new THREE.Vector3(), was = new THREE.Vector3(), step = new THREE.Vector2(), eyeAt = new THREE.Vector3();
  const px = (r) => step.set(1 / r.width, 1 / r.height);
  let last = 0, tried = false;
  const fit = () => {
    const n = Math.min(LIVE.samples, renderer.capabilities.maxSamples); if (world.samples !== n) { world.dispose(); world.samples = n; }
    if (n >= 4) { if (clean.width > 1) clean.setSize(1, 1); } else if (clean.width !== renderer.getDrawingBufferSize(size).x || clean.height !== size.y) clean.setSize(size.x, size.y);
    renderer.getDrawingBufferSize(size); if (world.width === size.x && world.height === size.y) return;
    const by = (k) => [Math.max(1, Math.round(size.x / k)), Math.max(1, Math.round(size.y / k))];
    world.setSize(size.x, size.y); half.setSize(...by(2)); soft.setSize(...by(2)); for (const c of chain) { c.a.setSize(...by(c.k)); c.b?.setSize(...by(c.k)); }
    U.uSize.value.copy(size);
  };
  const lens = {
    smooth() { // the plain picture, edges smoothed: false when it could not be drawn, then the page draws straight to the screen
      const clear = renderer.autoClear, info = renderer.info.render;
      try {
        renderer.getDrawingBufferSize(size); if (flat.width !== size.x || flat.height !== size.y) flat.setSize(size.x, size.y);
        renderer.setRenderTarget(flat); renderer.render(scene, camera); const { calls, triangles } = info; renderer.autoClear = false;
        U.uNight.value = nightAt(camera.getWorldPosition(eyeAt)); U.uGrade.value = 1; pass('edges', null, { tScene: flat.texture }, px(flat)); info.calls = calls + 1; info.triangles = triangles + 1;
        if (renderer.properties.get(mats.edges).currentProgram?.diagnostics?.runnable === false) throw new Error('edges');
        return true;
      } catch (e) { console.warn('edges not smoothed:', e.message); lens.broken = true; return false; } finally { renderer.autoClear = clear; renderer.setRenderTarget(null); }
    },
    on: true, passes: 11, uniforms: U, target: world,
    render(t = 0) {
      const clear = renderer.autoClear, info = renderer.info.render;
      try {
        fit(); renderer.setRenderTarget(world); renderer.render(scene, camera);
        const { calls, triangles } = info; // what the page's tools ask for is the cost of the world, not of a full-screen triangle
        renderer.autoClear = false;
        const now = performance.now() / 1000, dt = Math.min(0.25, now - last); last = now;
        U.uClip.value.set(camera.near, camera.far); U.uTime.value = t % 64; U.uRim.value = 0.5 / Math.tan((camera.fov ?? 60) * Math.PI / 360); U.uNight.value = nightAt(camera.getWorldPosition(eyeAt)); U.uFocusOn.value = (1 - SHARP.value) * (1 - THREE.MathUtils.smoothstep(eyeAt.y, 7, 16)) * THREE.MathUtils.smoothstep(camera.fov ?? 60, 22, 44); // from above the roofs and when zoomed in everything is sharp
        U.uGrade.value = 0;
        camera.getWorldDirection(dir); // a jump to another place, or a cut to another view, is in focus at once
        mats.focus.uniforms.uEase.value = at.distanceTo(camera.position) > 2.5 || dir.dot(was) < 0.6 ? 1 : 1 - Math.exp(-FOCUS.ease * dt);
        at.copy(camera.position); was.copy(dir);
        let seen = world.texture; if (world.samples < 4) { pass('edges', clean, { tScene: world.texture }, px(world)); seen = clean.texture; }
        pass('focus', focus, { tDepth: world.depthTexture });
        pass('half', half, { tScene: seen, tDepth: world.depthTexture, tFocus: focus.texture }, px(world));
        pass('soft', soft, { tHalf: half.texture }, step.set(FOCUS.most * size.y / size.x, FOCUS.most));
        pass('bright', chain[0].a, { tFrom: half.texture }, px(half));
        for (let i = 1; i < chain.length; i++) pass('down', chain[i].a, { tFrom: chain[i - 1].a.texture }, px(chain[i - 1].a));
        for (let i = chain.length - 2; i >= 0; i--) { const from = chain[i + 1].b ?? chain[i + 1].a; pass('up', chain[i].b, { tFrom: from.texture, tOwn: chain[i].a.texture }, px(from)); }
        pass('last', null, { tScene: seen, tSoft: soft.texture, tBloom: chain[0].b.texture, tDepth: world.depthTexture });
        info.calls = calls + lens.passes; info.triangles = triangles + lens.passes;
        if (!tried) { // the first time: did the card take it all?
          tried = true;
          for (const m of Object.values(mats)) if (renderer.properties.get(m).currentProgram?.diagnostics?.runnable === false) throw new Error(m.name);
          renderer.setRenderTarget(world); const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE; renderer.setRenderTarget(null);
          if (!ok) throw new Error('the picture cannot be kept in a texture');
        }
        return true;
      } catch (e) { console.warn('lens off:', e.message); lens.broken = true; lens.on = false; return false; } finally { renderer.autoClear = clear; renderer.setRenderTarget(null); }
    },
  };
  return lens;
}
