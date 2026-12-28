// The sound of the walk, without a browser: the ear along a real walk through the live world, what it plays mixed to numbers, and the
// page's part on a stand-in for WebAudio that is as strict as the real one. WAV=out/walk.wav keeps the mix to listen to.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
globalThis.__walkPage = true;
const { buildWorld } = await import('../qa/world.mjs');
const { createWalk, areaAt } = await import('../camera/walk-mode.js');
const { createLive } = await import('../sim/live.js');
const { loadSystems } = await import('../systems.js');
const { buildCover, coverForExport } = await import('../actors/rain-cover.js');
const { emitters } = await import('../actors/rain-splash.js');
const { mirrorDiscs } = await import('../actors/wet-lights.js');
const { makeSound, LOOPS, SHOTS, RATE } = await import('../walk-sound-loops.js');
const { placesOf, roofs, createEar, installSound, fall, ceiling, KINDS, VOLUME } = await import('../walk-sound.js');

const { THREE, district } = await buildWorld({ names: false });
const discs = mirrorDiscs(emitters(THREE, district), district.group).map(({ p, n, r, e, t }) => [...p, ...n, r, ...e, ...t]);
const film = { cover: coverForExport(buildCover(THREE, district)), wet: { discs } };
const story = JSON.parse(fs.readFileSync(new URL('../story/opening20.json', import.meta.url)));
const live = await createLive(district, { story, loadSystems: (s) => loadSystems(undefined, s) });
const camera = new THREE.PerspectiveCamera(), walk = createWalk({ camera, district });
const places = placesOf({ locals: district.locals, discs }), roof = roofs(film.cover);
const sounds = Object.fromEntries([...LOOPS, ...SHOTS].map((n) => [n, makeSound(n).data]));

const HZ = 60, at = { x: 0, y: 0, z: 0, rx: 1, rz: 0 };
const aim = () => { const e = camera.matrixWorld.elements, l = Math.hypot(e[0], e[2]); at.x = e[12]; at.y = e[13]; at.z = e[14]; at.rx = e[0] / l; at.rz = e[2] / l; };
let clock = 0;
// Along a line of points at walking pace, as the page does it; each(ear) after every listening.
function along(points, ear, each, speed = 1.9) {
  let [x, z] = points[0], n = 0, seconds = 0, log = []; walk.place(x, z, [points[1][0], 1.6, points[1][1]]); ear.reset();
  for (const [X, Z] of points.slice(1)) {
    const d = Math.hypot(X - x, Z - z), N = Math.ceil(d / speed * HZ), x0 = x, z0 = z;
    for (let i = 1; i <= N; i++) {
      x = x0 + (X - x0) * i / N; z = z0 + (Z - z0) * i / N; walk.place(x, z, [x + (X - x0), 1.6, z + (Z - z0)]); clock += 1 / HZ; seconds += 1 / HZ;
      const t0 = performance.now(), state = live.at(clock), t1 = performance.now();
      ear.tread(walk.feet, speed); const listen = ++n % 3 === 0; if (listen) { aim(); ear.hear(3 / HZ, clock, at, state, state.get('weather').a[0]); }
      log.push(performance.now() - t1); each(ear, listen, t1 - t0);
    }
  }
  return { seconds, log, steps: ear.steps };
}
const actors = live.meta.actors, newEar = () => createEar({ places, roof, actors });
const TO_HARBOUR = [[20.5, 24.2], [38, 24.2], [38, 6], [38, -9], [38, -24], [20, -31]], sum = (ear, kind) => ear.slots.filter((s) => s.kind === kind).reduce((a, s) => a + s.gain, 0);
const stand = (x, z, look, seconds = 3) => { const ear = newEar(); walk.place(x, z, look); aim(); for (let i = 0; i < seconds * 20; i++) { clock += 0.05; const s = live.at(clock); ear.hear(0.05, clock, at, s, 0.7); } return ear; };

test('the laws: full close by, gone at the far end, no step between; the ceiling is a straight line, then bends', () => {
  let last = 1; for (let d = 0; d < 70; d += 0.05) { const v = fall(d, 3, 60); assert.ok(v <= last + 1e-9 && last - v < 0.03); last = v; } assert.equal(last, 0); assert.equal(fall(2, 3, 60), 1);
  assert.equal(ceiling(0.3), 0.3); for (const x of [0.6, 1, 4, 1e6]) { assert.ok(ceiling(x) < 0.921 && ceiling(x) > 0.5); assert.equal(ceiling(-x), -ceiling(x)); } assert.ok(ceiling(0.52) - ceiling(0.48) < 0.041);
});

test('every sound is made: whole numbers of loops, no holes, nothing clipped, no click where a loop starts again', () => {
  for (const [n, d] of Object.entries(sounds)) {
    let p = 0, big = 0; for (let i = 0; i < d.length; i++) { assert.ok(Number.isFinite(d[i]), n); p = Math.max(p, Math.abs(d[i])); if (i) big = Math.max(big, Math.abs(d[i] - d[i - 1])); }
    assert.ok(p > 0.1 && p < 0.96, `${n} peaks at ${p}`); if (LOOPS.includes(n)) assert.ok(Math.abs(d[0] - d.at(-1)) <= big, `${n} clicks`); else assert.ok(Math.abs(d.at(-1)) < 0.01, `${n} is cut off`);
  }
});

test('places come from the world: tables that talk, cooks at their woks, neon in the streets', () => {
  for (const k of ['murmur', 'china', 'wok', 'neon']) { console.log(k, places[k].length); assert.ok(places[k].length >= 5 && places[k].every((c) => [c.x, c.y, c.z, c.g].every(Number.isFinite)), k); }
  assert.ok(places.murmur.some((c) => c.room) && places.wok.some((c) => c.room));
});

test('from the crossing to the harbour: smooth, not clipped, and it sounds like where one is', () => {
  const ear = newEar(), per = RATE / HZ, mix = [], peak = { before: 0 }, before = ear.slots.map(() => 0), v = ear.slots.map((s, i) => ({ g: 0, p: 0, c: 6000, r: 1, x: (i * 1.37 * RATE) % sounds[s.loop].length, l: 0, l2: 0 })), playing = [], heard = {}; let worst = 0, first = true, most = 0;
  const TC = 1 - Math.exp(-1 / HZ / 0.05), marks = [];
  const r = along(TO_HARBOUR, ear, (e, listen) => {
    for (let i = 0; i < e.asked; i++) { const s = e.shots[i]; heard[s.name] = (heard[s.name] ?? 0) + 1; playing.push({ ...s, x: 0, l: 0, l2: 0 }); } e.taken();
    if (listen) { e.slots.forEach((s, i) => { for (const k of ['gain', 'pan', 'cut', 'rate']) assert.ok(Number.isFinite(s[k]), `${s.kind} ${k}`); assert.ok(s.gain >= 0 && s.gain < 1.2 && Math.abs(s.pan) <= 1 && s.cut >= 200); if (!first) worst = Math.max(worst, Math.abs(s.gain - before[i])); before[i] = s.gain; }); first = false; }
    if (Math.round(clock * HZ) % HZ === 0) marks.push([areaAt(walk.feet[0], walk.feet[2]), ...Object.keys(KINDS).map((k) => +sum(e, k).toFixed(3))]);
    // the same chain as createGraph, at the loops' own rate: low-pass, level, side, volume, ceiling
    const L = new Float32Array(per), R = new Float32Array(per), put = (o, d, g, pan, cut, rate, loop) => { const a = 1 - Math.exp(-2 * Math.PI * Math.min(cut, RATE * 0.4) / RATE), th = (pan + 1) * Math.PI / 4, gl = g * Math.cos(th), gr = g * Math.sin(th); for (let i = 0; i < per; i++) { if (o.x >= d.length) { if (!loop) break; o.x -= d.length; } o.l += a * (d[o.x | 0] - o.l); o.l2 += a * (o.l - o.l2); L[i] += gl * o.l2; R[i] += gr * o.l2; o.x += rate; } };
    e.slots.forEach((s, i) => { const q = v[i]; q.g += (s.gain - q.g) * TC; q.p += (s.pan - q.p) * TC; q.c += (s.cut - q.c) * TC; q.r = s.rate; if (q.g > 1e-4) put(q, sounds[s.loop], q.g, q.p, q.c, q.r, true); });
    for (const s of playing) if (s.x < sounds[s.name].length) put(s, sounds[s.name], s.gain, s.pan, s.cut, s.rate, false);
    for (let i = 0; i < per; i++) for (const b of [L, R]) { const x = b[i] * VOLUME; assert.ok(Number.isFinite(x)); most = Math.max(most, Math.abs(x)); b[i] = ceiling(x); } mix.push(L, R);
  });
  let e2 = 0, n = 0; for (const b of mix) for (const x of b) { e2 += x * x; n++; }
  console.log(['', ...Object.keys(KINDS)].join('\t')); for (const m of marks.filter((_, i) => i % 4 === 0)) console.log(m.join('\t'));
  console.log(`${r.seconds.toFixed(0)} s, peak ${most.toFixed(2)}, mean ${(10 * Math.log10(e2 / n)).toFixed(1)} dB, largest change of a level in 50 ms ${worst.toFixed(3)}, steps ${r.steps}`, heard);
  assert.ok(most < 0.75, `peaks at ${most}`); assert.ok(10 * Math.log10(e2 / n) > -45, 'it can be heard'); assert.ok(worst < 0.14, `a level jumps by ${worst}`);
  assert.ok(Math.abs(r.steps - r.seconds * 1.9 / 0.72) < 3, 'one step for every 0.72 m'); assert.ok(heard.wet0 && !heard.wood0);
  if (process.env.WAV) { const F = mix.length / 2, b = Buffer.alloc(44 + F * per * 4); b.write('RIFF', 0); b.writeUInt32LE(b.length - 8, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22); b.writeUInt32LE(RATE, 24); b.writeUInt32LE(RATE * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(F * per * 4, 40); for (let f = 0; f < F; f++) for (let i = 0; i < per; i++) for (let c = 0; c < 2; c++) b.writeInt16LE(Math.round(mix[f * 2 + c][i] * 32767), 44 + ((f * per + i) * 2 + c) * 2); fs.writeFileSync(process.env.WAV, b); }
  r.log.sort((a, b) => a - b); const mean = r.log.reduce((a, b) => a + b) / r.log.length; console.log(`the ear: ${mean.toFixed(3)} ms a frame, 95 of 100 under ${r.log[Math.floor(r.log.length * 0.95)].toFixed(3)}`); assert.ok(mean < 0.3);
});

test('inside, under a roof, by the water, on the pier, in the tunnel', () => {
  const street = stand(20.5, 24.2, [12, 1.6, 36]), tea = stand(45, -15.85, [49.5, 1.35, -13.9]), quay = stand(20, -31, [10, 2, -60]), tunnel = stand(-38, 32, [0, 1.6, 32]);
  const rain = (e) => sum(e, 'rain'), cut = (e) => e.slots.find((s) => s.kind === 'rain').cut;
  console.log('rain street/tea/tunnel', rain(street), rain(tea), rain(tunnel), 'cut', cut(street), cut(tea), 'murmur', sum(street, 'murmur'), sum(tea, 'murmur'), sum(tea, 'china'), 'water', sum(quay, 'water'), sum(street, 'water'));
  assert.ok(rain(tea) < 0.4 * rain(street) && cut(tea) < 0.3 * cut(street)); assert.ok(rain(tunnel) < 0.6 * rain(street) && tunnel.hollow > 0.9 && street.hollow === 0);
  assert.ok(sum(tea, 'murmur') > 0.15 && sum(tea, 'china') > 0.1); assert.ok(sum(quay, 'water') > 0.2 && sum(street, 'water') === 0);
  const ear = newEar(), heard = new Set(); along([[-20, -36], [-20, -50]], ear, (e) => { for (let i = 0; i < e.asked; i++) heard.add(e.shots[i].name); e.taken(); }); assert.ok(heard.has('wood0') && !heard.has('wet0'), [...heard].join());
});

test('the tram is on its own side, and rings twice as it starts; the ferry blows as it leaves', () => {
  const ear = newEar(); walk.place(18, 68, [18, 1.6, 60]); aim(); let bells = 0, horns = 0, thunder = 0, right = 0, loud = 0;
  for (let i = 0; i < 20 * 200; i++) {
    clock += 0.05; const s = live.at(clock); ear.hear(0.05, clock, at, s, 0.7); const tram = s.get('tram0'), r = ear.slots.find((q) => q.kind === 'rumble');
    if (tram.pos[1] > -1 && Math.abs(tram.pos[0] - 18) > 6 && r.gain > 0.1) { loud++; if (Math.sign(tram.pos[0] - 18) === Math.sign(r.pan)) right++; }
    for (let k = 0; k < ear.asked; k++) { bells += ear.shots[k].name === 'bell'; horns += ear.shots[k].name === 'horn'; thunder += ear.shots[k].name === 'thunder'; } ear.taken();
  }
  console.log({ bells, horns, thunder, loud, right }); assert.ok(bells >= 1 && bells < 25); assert.ok(horns >= 2 && horns <= 3); assert.ok(thunder <= 2); assert.ok(loud > 50 && right / loud > 0.95);
});

test('the page: nothing before the first switch on, then a running graph, M and the button, silence when hidden or time stands still', async () => {
  const made = [], num = (v) => { if (!Number.isFinite(v)) throw new TypeError('non-finite'); return v; };
  class Param { constructor(v) { this.v = v; } get value() { return this.v; } set value(v) { this.v = num(v); } setTargetAtTime(v, t, c) { num(t); num(c); this.v = num(v); } cancelScheduledValues(t) { num(t); } }
  class Node { constructor(kind, params = {}) { this.kind = kind; for (const k in params) this[k] = new Param(params[k]); this.to = []; } connect(n) { assert.ok(n instanceof Node); this.to.push(n); return n; } start() { assert.ok(!this.started && this.buffer); this.started = true; } stop() { this.stopped = true; } }
  class Context { constructor() { made.push(this); this.state = 'suspended'; this.currentTime = 0; this.destination = new Node('out'); this.nodes = []; } add(...a) { const n = new Node(...a); this.nodes.push(n); return n; }
    createGain() { return this.add('gain', { gain: 1 }); } createBiquadFilter() { return this.add('low', { frequency: 350, Q: 1 }); } createStereoPanner() { return this.add('pan', { pan: 0 }); } createDelay() { return this.add('delay', { delayTime: 0 }); } createWaveShaper() { return this.add('shape'); } createBufferSource() { return this.add('source', { playbackRate: 1 }); }
    createBuffer(c, n, rate) { const d = new Float32Array(n); return { duration: n / rate, getChannelData: () => d }; } async resume() { this.state = 'running'; } async suspend() { this.state = 'suspended'; } async close() { this.state = 'closed'; } }
  const on = {}, listen = (t, f) => (on[t] ??= []).push(f), fire = (t, e = {}) => on[t].forEach((f) => f(e)), el = () => ({ dataset: {}, kids: [], on: {}, attrs: {}, append(k) { this.kids.push(k); }, setAttribute(k, v) { this.attrs[k] = v; }, addEventListener(t, f) { this.on[t] = f; }, blur() {} });
  const rows = { quality: el(), fly: el() }, kept = {}, told = [], keep = ['document', 'localStorage', 'addEventListener'].map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]);
  const put = (k, value) => Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
  put('document', { hidden: false, getElementById: (id) => rows[id], createElement: el, addEventListener: listen }); put('addEventListener', listen); put('localStorage', { getItem: (k) => kept[k] ?? null, setItem: (k, v) => { kept[k] = v; } });
  try {
    const fly = { paused: false, active: false }, weather = { visible: true, userData: { film } }, t0 = clock;
    const s = installSound({ scene: { getObjectByName: () => weather }, camera, walk, fly, reader: live, now: () => clock, tell: (x) => told.push(x), started: () => true, Context });
    const frames = (n) => { for (let i = 0; i < n; i++) { clock += 1 / HZ; walk.place(20 + (clock - t0), 24.2); s.tick(1 / HZ); } };
    frames(30); fire('pointerup'); assert.equal(made.length, 0); assert.equal(s.state, 'none');
    fire('keydown', { code: 'KeyM' }); await new Promise((r) => setTimeout(r)); assert.equal(made.length, 1); assert.equal(s.state, 'running'); assert.equal(kept['walk.sound'], '1'); assert.deepEqual(told, ['Sound on']); assert.equal(rows.fly.kids[0].kids[0].attrs['aria-pressed'], 'true');
    for (let i = 0; i < 400 && !s.loaded; i++) { s.tick(0); await new Promise((r) => setTimeout(r, 15)); } assert.ok(s.loaded, 'all sounds made'); frames(120); // the world's clock stands while they are made, or it would stop at another moment on every machine assert.ok(!s.broken);
    const c = made[0], master = c.nodes.find((n) => n.kind === 'gain' && n.to[0]?.kind === 'shape'), loops = c.nodes.filter((n) => n.kind === 'source' && n.loop); assert.equal(loops.length, Object.values(KINDS).reduce((a, k) => a + k[1], 0)); assert.ok(loops.length + 4 <= 24); assert.equal(master.gain.value, VOLUME);
    const count = c.nodes.length; walk.enabled = false; for (let i = 0; i < 60; i++) { clock += 1 / HZ; s.tick(1 / HZ); }
    const fresh = c.nodes.slice(count), afar = fresh.filter((n) => n.kind === 'source' && !n.loop && n.buffer.duration >= 1); // the town goes on: a tram may strike its bell, a ferry sound its horn
    assert.equal(fresh.length, afar.length, 'standing still makes no step and no other voice'); assert.ok(afar.length <= 1, 'one bell or horn in a second at most');
    fly.paused = true; s.tick(1 / HZ); assert.equal(master.gain.value, 0); fly.paused = false; s.tick(1 / HZ); assert.equal(master.gain.value, VOLUME);
    document.hidden = true; fire('visibilitychange'); assert.equal(master.gain.value, 0); await new Promise((r) => setTimeout(r, 1000)); assert.equal(s.state, 'suspended'); document.hidden = false; fire('visibilitychange'); await 0; assert.equal(s.state, 'running');
    rows.quality.kids[0].kids[0].on.click({ stopPropagation() {} }); assert.equal(s.on, false); assert.equal(kept['walk.sound'], '0'); assert.equal(master.gain.value, 0); await new Promise((r) => setTimeout(r, 1000)); assert.equal(s.state, 'suspended');
    // a browser without sound, and one that breaks: the walk goes on
    const none = installSound({ scene: { getObjectByName: () => null }, camera, walk, fly, reader: live, now: () => clock, tell: () => {}, started: () => true, Context: null }); none.set(true); none.tick(0.1); assert.equal(none.on, false);
    const bad = installSound({ scene: { getObjectByName: () => null }, camera, walk, fly, reader: live, now: () => clock, tell: () => {}, started: () => true, Context: class { constructor() { throw new Error('no device'); } } }); bad.set(true); bad.tick(0.1); assert.ok(bad.broken && !bad.on);
  } finally { for (const [k, d] of keep) { if (d) Object.defineProperty(globalThis, k, d); else delete globalThis[k]; } }
});
