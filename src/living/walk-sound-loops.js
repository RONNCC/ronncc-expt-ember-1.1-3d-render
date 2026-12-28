// What the walk sounds like, made from nothing: every loop and every single sound as plain numbers, worked out in the browser when the
// sound is first switched on (walk-sound.js). No files. Runs in node as well, so tests can hear it too.
// makeSound(name) -> { data: Float32Array, rate }; making(name) is the same in small portions. Loops join end to start without a click: noise is filtered round and round.
const { sin, cos, exp, abs, max, min, sqrt, floor, PI } = Math, TAU = PI * 2;
export const RATE = 24000;
export const LOOPS = ['rain', 'drops', 'water', 'rumble', 'squeal', 'car', 'neon', 'murmur', 'china', 'wok'];
export const SHOTS = ['wet0', 'wet1', 'wet2', 'road0', 'road1', 'wood0', 'wood1', 'bell', 'horn', 'thunder'];

const dice = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const noise = (n, r) => { const o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = r() * 2 - 1; return o; };
// Second-order filter (the cookbook's); twice round, so that the end runs on into the start.
export function filter(x, rate, type, f, q = 0.707, rounds = 2) {
  const w = TAU * min(f, rate * 0.45) / rate, c = cos(w), al = sin(w) / (2 * q), a0 = 1 + al, a1 = -2 * c / a0, a2 = (1 - al) / a0;
  const b = type === 'low' ? [(1 - c) / 2, 1 - c, (1 - c) / 2] : type === 'high' ? [(1 + c) / 2, -1 - c, (1 + c) / 2] : [al, 0, -al], b0 = b[0] / a0, b1 = b[1] / a0, b2 = b[2] / a0;
  const y = new Float32Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let k = 0; k < rounds; k++) for (let i = 0; i < x.length; i++) { const v = x[i], o = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = o; y[i] = o; }
  return y;
}
const add = (a, b, k = 1) => { for (let i = 0; i < a.length; i++) a[i] += b[i] * k; return a; };
const shape = (a, f) => { for (let i = 0; i < a.length; i++) a[i] *= f(i / a.length, i); return a; };
// Slow come and go that fits the loop: a few whole waves with odd phases, 0..1.
const swell = (r, waves) => { const p = waves.map(() => r() * TAU); return (u) => { let s = 0; for (let k = 0; k < waves.length; k++) s += sin(TAU * waves[k] * u + p[k]); return 0.5 + 0.5 * s / waves.length; }; };
// A damped tone at sample `at`, going on over the end of a loop into its start.
function ping(o, rate, at, f, decay, amp, glide = 0, wrap = true) {
  const n = min(o.length, floor(decay * 7 * rate)); let ph = 0;
  for (let i = 0; i < n; i++) { const t = i / rate, j = at + i; if (j >= o.length && !wrap) break; ph += TAU * f * (1 + glide * t / decay) / rate; o[j % o.length] += amp * min(1, i / 12) * exp(-t / decay) * sin(ph); }
}
function level(a, rms, peak = 0.95) { let s = 0, p = 0; for (const v of a) { s += v * v; p = max(p, abs(v)); } const k = min(rms / sqrt(s / a.length || 1), peak / (p || 1)); for (let i = 0; i < a.length; i++) a[i] *= k; return a; }
const fadeEnds = (a, rate, i0 = 0.004, o0 = 0.05) => shape(a, (u, i) => min(1, i / (i0 * rate), (a.length - 1 - i) / (o0 * rate)));

const MAKE = {
  *rain(R, r) { // far more drops than one can count: broad, soft, less and less upwards
    const n = 6 * R; let x = filter(noise(n, r), R, 'low', 1500, 0.5); yield; const o = filter(x, R, 'high', 320); yield; x = filter(noise(n, r), R, 'high', 2200); yield; add(o, filter(x, R, 'low', 8000, 0.5), 0.3); yield;
    const s = swell(r, [1, 2, 5]); shape(o, (u) => 0.82 + 0.18 * s(u)); yield;
    for (let k = 0; k < 420; k++) ping(o, R, floor(r() * n), 1800 + 3600 * r(), 0.0015 + 0.003 * r(), 0.05 + 0.3 * r() ** 4);
    return level(o, 0.1);
  },
  *drops(R, r) { // on stretched canvas and thin iron: single taps, some of them heavy
    const n = 5 * R, o = new Float32Array(n);
    for (let k = 0; k < 330; k++) { const h = r() ** 5; ping(o, R, floor(r() * n), 420 + 1500 * r() * (1 - 0.6 * h), 0.004 + 0.012 * r(), 0.12 + 0.9 * h, -0.12); } yield;
    for (let k = 0; k < 500; k++) ping(o, R, floor(r() * n), 2200 + 2600 * r(), 0.0012 + 0.0015 * r(), 0.05 + 0.2 * r() ** 3);
    return level(add(o, filter(noise(n, r), R, 'band', 900, 0.5), 0.05), 0.1, 0.9);
  },
  *water(R, r) { // small waves slapping stone: swells that never fall in step, bubbles after them
    const n = 8 * R, o = shape(filter(noise(n, r), R, 'low', 420, 0.6), () => 0.12), a = swell(r, [4, 7]), b = swell(r, [5, 9]); yield;
    let x = filter(noise(n, r), R, 'band', 520, 0.5); yield; add(o, shape(x, (u) => a(u) ** 5)); yield; x = filter(noise(n, r), R, 'band', 1300, 0.6); yield; add(o, shape(x, (u) => b(u) ** 7), 0.35); yield;
    for (let k = 0; k < 46; k++) { const u = r(); ping(o, R, floor(u * n), 260 + 520 * r(), 0.02 + 0.03 * r(), 0.16 * a(u) ** 2, 0.18); }
    return level(o, 0.1);
  },
  *rumble(R, r) { // iron wheels: the ground tone, the gears' hum, a rail joint now and then
    const n = 4 * R, o = filter(filter(noise(n, r), R, 'low', 130, 0.7), R, 'high', 32), s = swell(r, [3, 7, 11]); level(o, 0.1); yield;
    add(o, level(shape(filter(noise(n, r), R, 'band', 330, 1.2), (u) => 0.4 + 0.6 * s(u)), 0.028)); yield;
    for (const [f, k] of [[62, 0.03], [124, 0.022], [186, 0.012], [372, 0.007]]) { for (let i = 0; i < n; i++) o[i] += k * sin(TAU * f * i / R + 0.8 * sin(TAU * 2 * i / n)); yield; }
    for (const u of [0.12, 0.155, 0.62, 0.655]) { ping(o, R, floor(u * n), 92, 0.035, 0.34); ping(o, R, floor(u * n), 410, 0.012, 0.09); }
    return level(o, 0.12);
  },
  *squeal(R, r) { // a flange on a rail, far under everything else
    const n = 5 * R, o = new Float32Array(n), a = swell(r, [2, 3, 7]), b = swell(r, [3, 5, 8]); let p = 0, q = 0;
    for (let i = 0; i < n; i++) { const u = i / n; p += TAU * (1980 + 40 * sin(TAU * 3 * u) + 9 * sin(TAU * 31 * u)) / R; q += TAU * (2710 + 55 * sin(TAU * 2 * u + 1)) / R; const e = min(1, u * 40, (1 - u) * 40); o[i] = e * (a(u) ** 3 * sin(p) + 0.5 * b(u) ** 4 * sin(q)); if (i % 40000 === 0) yield; }
    return level(add(o, filter(noise(n, r), R, 'band', 2300, 6), 0.35), 0.07);
  },
  *car(R, r) { // tyres lifting water off the road, and under it the engine
    const n = 4 * R, o = filter(filter(noise(n, r), R, 'high', 900, 0.6), R, 'low', 6500, 0.5); yield; level(o, 0.075); const s = swell(r, [5, 9, 14]); shape(o, (u) => 0.8 + 0.2 * s(u)); yield;
    add(o, level(filter(noise(n, r), R, 'band', 210, 0.8), 0.05)); for (const [f, k] of [[41, 0.04], [82, 0.035], [123, 0.016]]) { yield; for (let i = 0; i < n; i++) o[i] += k * sin(TAU * f * i / R + 1.1 * sin(TAU * 3 * i / n)); }
    return level(o, 0.1);
  },
  *neon(R, r) { // a transformer at a hundred beats a second, with a crackle where a tube is failing
    const n = 4 * R, o = new Float32Array(n), s = swell(r, [2, 5, 13]);
    for (const [k, a] of [[1, 0.5], [2, 1], [3, 0.42], [4, 0.5], [6, 0.32], [8, 0.2], [11, 0.13], [14, 0.1], [19, 0.06]]) { const p = r() * TAU; for (let i = 0; i < n; i++) o[i] += a * sin(TAU * 100 * k * i / R + p); yield; }
    shape(o, (u) => 0.72 + 0.28 * s(u)); for (let k = 0; k < 34; k++) { const u = (0.4 + 0.12 * r() + 0.4 * (k % 2)) % 1; ping(o, R, floor(u * n), 2500 + 2600 * r(), 0.0012, 0.8 * r()); }
    return level(o, 0.08);
  },
  *murmur(R, r) { // seven people talking at once, none of them to be understood
    const n = 8 * R, o = new Float32Array(n);
    for (let w = 0; w < 7; w++) {
      const f0 = w % 3 ? 98 + 34 * r() : 176 + 40 * r(), y = new Float32Array(n); let i = floor(r() * 0.4 * R), ph = 0, l1 = 0, b1 = 0, l2 = 0, b2 = 0, say = 3 + floor(r() * 8);
      while (i < n - 0.5 * R) {
        if (!say--) { say = 4 + floor(r() * 12); i += floor((0.35 + 1.1 * r()) * R); continue; }
        const m = floor((0.11 + 0.13 * r()) * R), F1 = 300 + 420 * r(), F2 = 900 + 1100 * r(), f = f0 * (0.86 + 0.32 * r()), a = 0.45 + 0.55 * r(), hush = r() < 0.25;
        const k1 = 2 * sin(PI * F1 / R), k2 = 2 * sin(PI * F2 / R);
        for (let j = 0; j < m && i < n; j++, i++) {
          ph += f * (1 - 0.1 * j / m) / R; ph -= floor(ph); const e = sin(PI * j / m), src = (hush ? (r() - 0.5) * 0.7 : (ph < 0.42 ? sin(PI * ph / 0.42) : 0) - 0.27) * e * a;
          b1 += k1 * (src - l1 - 0.14 * b1); l1 += k1 * b1; b2 += k2 * (src - l2 - 0.12 * b2); l2 += k2 * b2; y[i] = b1 + 0.45 * b2;
        }
      }
      add(o, y); yield;
    }
    const l = filter(o, R, 'low', 1900, 0.6, 1); yield; return level(fadeEnds(filter(l, R, 'high', 140, 0.7, 1), R, 0.05), 0.1);
  },
  *china(R, r) { // bowls and cups set down, a lid, chopsticks on a rim
    const n = 11 * R, o = new Float32Array(n);
    for (let k = 0; k < 13; k++) { const at = floor((k + 0.9 * r()) / 13 * n), f = 1500 + 1700 * r(), a = 0.25 + 0.75 * r() ** 2, d = 0.02 + 0.06 * r(), again = r() < 0.4 ? 2 : 1;
      for (let j = 0; j < again; j++) for (const [q, g, s] of [[1, 1, 1], [2.32, 0.55, 0.7], [3.9, 0.22, 0.4]]) if (f * q < R * 0.45) ping(o, R, at + floor(j * (0.07 + 0.06 * r()) * R), f * q, d * s, a * g * (j ? 0.5 : 1)); }
    return level(o, 0.1, 0.6);
  },
  *wok(R, r) { // oil and water, tossed every few seconds, over a gas flame
    const n = 7 * R, o = filter(noise(n, r), R, 'high', 3000, 0.5), s = swell(r, [2, 3, 5]); shape(o, (u) => 0.35 + 0.65 * s(u) ** 2); level(o, 0.08); yield;
    for (let k = 0; k < 600; k++) ping(o, R, floor(r() * n), 2600 + 5000 * r(), 0.0008 + 0.001 * r(), 0.35 * r() ** 2);
    add(o, level(filter(noise(n, r), R, 'low', 240, 0.6), 0.045)); yield; for (const u of [0.21, 0.27, 0.71]) for (const [q, a] of [[1, 0.2], [2.7, 0.12], [4.4, 0.06]]) ping(o, R, floor(u * n), 640 * q, 0.03, a);
    return level(o, 0.1);
  },
  // ---- single sounds
  *step(R, r, { low, body, wet, len = 0.26 }) { // heel, then the sole, and what water does under it
    const n = floor(len * R), o = new Float32Array(n), h = floor(0.055 * R); ping(o, R, 0, low, 0.016, 0.8, -0.3, false); ping(o, R, h, low * 1.25, 0.012, 0.42, -0.3, false);
    const tap = filter(noise(n, r), R, 'band', body, 0.8, 1), splash = filter(noise(n, r), R, 'high', 2600, 0.6, 1);
    for (let i = 0; i < n; i++) { const t = i / R, u = t - 0.055; o[i] += tap[i] * (0.9 * exp(-t / 0.011) + (u > 0 ? 0.6 * exp(-u / 0.018) : 0)) + wet * splash[i] * (u > 0 ? (1 - exp(-u / 0.006)) * exp(-u / 0.045) : 0.15 * exp(-t / 0.01)); }
    return level(fadeEnds(o, R, 0.001), 1, 0.6);
  },
  *bell(R, r) { // the foot gong, twice
    const n = floor(2.6 * R), o = new Float32Array(n);
    for (const [t, a] of [[0, 1], [0.42, 0.86]]) for (const [q, g, d] of [[1, 0.8, 0.5], [2.01, 0.55, 0.34], [2.77, 0.5, 0.22], [4.12, 0.28, 0.12], [5.43, 0.2, 0.07], [0.502, 0.25, 0.3]]) { ping(o, R, floor(t * R), 742 * q * (1 + 0.002 * r()), d, a * g, 0, false); yield; }
    return level(fadeEnds(o, R, 0.001, 0.2), 1, 0.6);
  },
  *horn(R, r) { // from across the water: a low chord of two pipes, its edge gone on the way, and the hills giving it back
    const n = floor(6.5 * R), o = new Float32Array(n);
    for (const [f, a] of [[98, 1], [123.5, 0.8]]) for (let k = 1; k < 6; k++) { const w = TAU * f * k * (1 + 0.0008 * k) / R, g = a / k ** 1.3; for (let i = 0; i < n; i++) o[i] += g * sin(w * i); yield; }
    shape(o, (_, i) => { const t = i / R, u = t - 1.35; return min(1, t / 0.35) * (t < 2.7 ? 1 : exp(-(t - 2.7) / 0.28)) + (u > 0 ? 0.17 * min(1, u / 0.8) * (u < 2.9 ? 1 : exp(-(u - 2.9) / 0.7)) : 0); }); yield;
    return level(fadeEnds(filter(o, R, 'low', 520, 0.6, 1), R, 0.02, 0.5), 1, 0.6);
  },
  *thunder(R, r) { // behind the hills: no crack, only the roll
    const n = floor(9 * R), l = filter(noise(n, r), R, 'low', 110, 0.6, 1); yield; const x = filter(l, R, 'high', 26, 0.7, 1), hits = [[0.2, 0.5, 1.1], [1.3, 1, 1.5], [2.5, 0.7, 1.3], [4.1, 0.45, 1.8]];
    for (let i = 0; i < n; i++) { const t = i / R; let e = 0; for (const [at, a, d] of hits) if (t > at) e += a * (1 - exp(-(t - at) / 0.16)) * exp(-(t - at) / d); x[i] *= e; if (i % 60000 === 0) yield; }
    return level(fadeEnds(x, R, 0.1, 1.2), 1, 0.7);
  },
};
const STEP = { wet: { low: 150, body: 1150, wet: 0.36 }, road: { low: 118, body: 720, wet: 0.5 }, wood: { low: 96, body: 460, wet: 0.13 } };

// A generator: it stops every ten milliseconds or so of work, so that the page can go on drawing; its result is the sound.
export function* making(name) {
  const seed = dice([...name].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261)), m = /^(wet|road|wood)(\d)$/.exec(name);
  if (!m) return { data: yield* MAKE[name](RATE, seed), rate: RATE };
  const s = STEP[m[1]], v = 1 + (m[2] - 1) * 0.09; return { data: yield* MAKE.step(RATE, seed, { ...s, low: s.low * v, body: s.body * v }), rate: RATE };
}
export function makeSound(name) { const it = making(name); let q; while (!(q = it.next()).done); return q.value; }
