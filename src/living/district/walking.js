// True only on the walking page (walk.html, or ?walk=1): what a walker sees from close by may be richer than what the film
// and the tapes load, so extras asked for with this flag cannot reach the four opening shots. In node: globalThis.__walkPage = true.
// The world as a file (tools/world) has a walker's town too, by globalThis.__wholeWorld, with the film's tram for the film's camera.
export const WALKING = globalThis.__walkPage === true || globalThis.__wholeWorld === true || new URLSearchParams(globalThis.location?.search ?? '').get('walk') === '1';
// What exists only as a shader (the quay's wet stones, the water by the rail, cars painted in one piece) cannot travel in a file: there the film's stay.
export const SHADED = WALKING && globalThis.__wholeWorld !== true;

// Houses of the north row with open shops on the harbour side, [x0, x1] (the others keep their back doors and shutters).
export const QUAY_SHOPS = [[-18.7, -4.5], [6.3, 14.6], [23.5, 36.1]];
export const onQuayShop = (x, pad = 0) => QUAY_SHOPS.some(([a, b]) => x > a - pad && x < b + pad);

// Blending of glow cards round lamps. Added up, a row of lamps seen end on burns out to one white blob, so a walker's cards
// keep the brightest of what overlaps (MAX) and every lamp stays a lamp: a hot core, then a skirt that falls off fast (GLARE). Alpha is multiplied in by the shader, since MAX has no factors.
export const glowBlend = (THREE) => WALKING
  ? { blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, premultipliedAlpha: true }
  : { blending: THREE.AdditiveBlending };
// From above a lamp is a small light over its pool on the road: cards shrink with the height of the eye, or they would lie on the roofs beside them.
export const SHRINK = WALKING ? 'mix( 1.0, 0.36, smoothstep( 5.0, 13.0, cameraPosition.y ) )' : '1.0';
export const GLARE = (r) => (1 - r * r) ** 2 / (1 + (r / 0.17) ** 1.7); // alpha at r 0..1 of the card, in display values

// The one face for the glyphs on signs. On foot it is fetched before anything is built, so that hundreds of signs are painted once, in it, and not twice.
export const signFont = { in: false, ready: null };
if (WALKING && typeof document !== 'undefined' && typeof FontFace !== 'undefined') signFont.ready = new FontFace('WingKeeSign', `url(${new URL('../assets/fonts/wk-sign.woff2', import.meta.url).href})`).load().then((f) => { document.fonts.add(f); signFont.in = true; }, () => {});

// On foot, a leather bicycle saddle (u round it, w from the back to the nose) from x0, top of the frame at y: broad at the back, drawn to a nose. A ball in its place read as a potato.
export const saddleShape = (x0, y) => (u, w) => { const a = -u * 2 * Math.PI, e = Math.min(1, Math.sqrt(w * 9), Math.sqrt((1 - w) * 9)), q = Math.min(1, Math.max(0, (w - 0.2) / 0.55)), S = Math.sin(a); return [x0 + 0.27 * w, y + 0.008 * w * w + S * (S > 0 ? 0.026 : 0.012) * e, Math.cos(a) * (0.02 + 0.066 * (1 - q * q * (3 - 2 * q))) * e]; };
