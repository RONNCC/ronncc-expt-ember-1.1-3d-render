// Sound for the walk: rain, tram, cars, harbour, signs, voices, woks and one's own feet, all worked out in the browser (walk-sound-loops.js).
// Off until the visitor asks for it (the Sound button or M); nothing is made or run before that.
//   placesOf(...)   where things sound, read from what the world already has: people with a job, signs, roofs, the quay
//   createEar(...)  pure numbers: which 19 loops and which single sounds are heard, how loud, from which side, how muffled. Runs in node.
//   installSound()  the page: button, key, the WebAudio graph that plays what the ear says
import { making, LOOPS, SHOTS } from './walk-sound-loops.js';
import { areaAt } from './camera/walk-mode.js';
import { PIERS, QUAY_Z, LANDING_X1 } from './district/harbour.js';

const { min, max, abs, sqrt, exp, sin, cos, PI } = Math;
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v), ease = (a, b, v) => { const u = clamp((v - a) / (b - a)); return u * u * (3 - 2 * u); };
const hash = (n) => { const s = sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
export const VOLUME = 1.1;
// kind: [loop, how many at once, loudness, metres at full loudness, metres to silence]
export const KINDS = {
  rain: ['rain', 2, 0.34], roof: ['drops', 1, 0.42], brolly: ['drops', 1, 0.3, 0.9, 7], water: ['water', 1, 0.5, 5, 50],
  rumble: ['rumble', 1, 1.1, 5, 90], squeal: ['squeal', 1, 0.12, 4, 45], car: ['car', 4, 0.85, 3, 65],
  neon: ['neon', 2, 0.16, 1.2, 9], murmur: ['murmur', 2, 0.42, 1.8, 22], china: ['china', 2, 0.5, 1.5, 15], wok: ['wok', 2, 0.4, 1.4, 20],
};
export const ROOM = 'The tea house';
// Where a road or a pavement runs under stone and sound comes back: the hill tunnel at the west end of the main road, the house over its east end,
// the two tram gatehouses (district/place-lanes-ends.js).
const HOLLOW = [[-60, -33.5, 21.8, 42.2], [79, 110, 21.8, 42.2], [-60, -34.5, 55, 67], [75, 110, 55, 67]];
// The gentle ceiling of the whole: a straight line up to half, then bending, never reaching 0.92. As a function and as the curve of a WaveShaper.
export const ceiling = (x) => { const a = abs(x); return a <= 0.5 ? x : Math.sign(x) * (0.5 + 0.42 * (1 - exp(-(a - 0.5) / 0.42))); };
const ceilingCurve = () => Float32Array.from({ length: 2049 }, (_, i) => ceiling((i / 1024 - 1) * 1));
// How loud at d metres: full up close, then as 1 / d, and gone, without a step, at `far`.
export const fall = (d, near, far) => (d >= far ? 0 : (near / max(near, d)) * (1 - ease(0.6 * far, far, d)));

// Roof heights over the streets: the map the rain is drawn with (actors/rain-cover.js), as the weather view keeps it.
export function roofs(c) {
  if (!c) return () => 0;
  const s = atob(c.b64), h = new Uint8Array(s.length); for (let i = 0; i < h.length; i++) h[i] = s.charCodeAt(i);
  return (x, z) => { const i = Math.floor((x - c.x0) / c.cell), j = Math.floor((z - c.z0) / c.cell); return i < 0 || j < 0 || i >= c.nx || j >= c.nz ? 0 : h[j * c.nx + i] * c.step; };
}

const TALK = { talk: 1, sit_talk: 1, eat: 0.7, serve: 0.6, play_board: 0.5, choose: 0.5 }, CHINA = { eat: 1, serve: 0.7 };
export function placesOf({ locals = [], discs = [] }) {
  const near = (list, x, y, z, w, r) => { // people within r metres of one another are one murmur
    let c = null; for (const q of list) if ((q.x / q.w - x) ** 2 + (q.z / q.w - z) ** 2 < r * r && (areaAt(q.x / q.w, q.z / q.w) === ROOM) === (areaAt(x, z) === ROOM)) { c = q; break; }
    if (!c) list.push(c = { x: 0, y: 0, z: 0, w: 0 }); c.x += x * w; c.y += y * w; c.z += z * w; c.w += w;
  };
  const out = { murmur: [], china: [], wok: [], neon: [], brolly: [] };
  for (const l of locals) {
    const [x, y, z] = l.pos; if (l.path) continue;
    if (TALK[l.act]) near(out.murmur, x, y + 1.3, z, TALK[l.act], 3.4);
    if (CHINA[l.act]) near(out.china, x, y + 0.9, z, CHINA[l.act], 3);
    if (l.act === 'cook') near(out.wok, x, y + 1, z, 1, 1.5);
    if (l.act === 'umbrella') out.brolly.push({ x, y: y + 1.9, z, w: 1 });
  }
  // The neon tubes among the lights the wet street mirrors (actors/wet-lights.js): [p, n, r, colour, half length]. Each is listed once for each side.
  for (const d of discs) { const e = d[7] + d[8] + d[9]; if (abs(d[6] - 0.35) < 0.01 && e > 0.25 && d[1] < 7) near(out.neon, d[0], d[1], d[2], e, 2); }
  for (const k of ['murmur', 'china', 'wok', 'neon']) for (const c of out[k]) { c.x /= c.w; c.y /= c.w; c.z /= c.w; }
  for (const c of out.murmur) c.g = min(1, 0.45 * sqrt(c.w)); // a lone voice says little, a full table hums
  for (const c of out.china) c.g = min(1, 0.55 * sqrt(c.w));
  for (const c of out.wok) c.g = 1; for (const c of out.brolly) c.g = 1;
  for (const c of out.neon) c.g = clamp(0.35 + 0.25 * c.w); // the big ones
  for (const k in out) for (const c of out[k]) { c.v = 0; c.held = false; c.room = areaAt(c.x, c.z) === ROOM; c.speed = 0; }
  return out;
}

export function createEar({ places, roof = () => 0, actors = {} }) {
  const slots = [], of = {}, cands = { ...places, car: [], rumble: [], squeal: [], water: [{ x: 0, y: 0, z: 0, g: 1, v: 0, held: false, room: false }] };
  for (const k in KINDS) { of[k] = []; for (let i = 0; i < KINDS[k][1]; i++) { const s = { kind: k, loop: KINDS[k][0], src: null, leaving: false, gain: 0, pan: 0, cut: 6000, rate: 1, tg: 0, tp: 0, tc: 6000, tr: 1 }; slots.push(s); of[k].push(s); } }
  const mover = (id) => ({ id, x: 0, y: 0, z: 0, g: 0, v: 0, held: false, room: false, speed: 0, seen: false, brake: 0, cut: 6000, rate: 1, still: 0 });
  const cars = cands.car, trams = [], peds = []; let ferry = null, ferryGo = -1;
  for (const id in actors) { const k = actors[id].kind; if (k === 'car') cars.push(mover(id)); else if (k === 'tram') trams.push(mover(id)); else if (k === 'ped') peds.push(id); else if (k === 'ferry') ferry = id; }
  const squeals = trams.map((t) => ({ ...mover(t.id), of: t })); cands.rumble = trams; cands.squeal = squeals;
  const walker = { x: 0, y: 0, z: 0, g: 1, v: 0, held: false, room: false }; cands.brolly = [...(places.brolly ?? []), walker]; // the nearest umbrella that walks by
  // Single sounds asked for since the page last looked: written over, never thrown away.
  const shots = Array.from({ length: 6 }, () => ({ name: '', gain: 0, pan: 0, cut: 0, rate: 1 })); let asked = 0;
  const shot = (name, gain, pan, cut, rate = 1) => { if (asked < shots.length && gain > 0.002) { const s = shots[asked++]; s.name = name; s.gain = gain; s.pan = pan; s.cut = cut; s.rate = rate; } };

  let ex = 0, ey = 0, ez = 0, rx = 1, rz = 0, inside = 0, hollow = 0, lastT = NaN, thunderK = NaN, fresh = true;
  let odd = 0, trodden = 0, steps = 0, fx = NaN, fz = NaN;
  // Metres of house between the ear and (x, z), as 0..1. The roof over one's own head, or over the thing heard, is a porch and does not count.
  const between = (x, z) => {
    const dx = x - ex, dz = z - ez, d = sqrt(dx * dx + dz * dz); if (d < 4 || ey > 14) return 0;
    const n = min(28, Math.ceil(d / 1.5)), step = d / n; let all = 0, head = 0, tail = 0, open = false;
    for (let i = 0; i < n; i++) { const u = (i + 0.5) / n; if (roof(ex + dx * u, ez + dz * u) > 6.6) { all++; tail++; if (!open) head++; } else { tail = 0; open = true; } }
    return clamp((all * step - min(4, head * step) - min(4, tail * step)) / 9);
  };
  const out = { pan: 0, gain: 0, cut: 0 };
  // Level, side and dullness of something at (x, y, z).
  const from = (x, y, z, g, near, far, cut, room = false, solid = true) => {
    const dx = x - ex, dy = y - ey, dz = z - ez, flat = sqrt(dx * dx + dz * dz), d = sqrt(flat * flat + dy * dy), side = flat > 0.01 ? (dx * rx + dz * rz) / flat : 0, front = flat > 0.01 ? (dx * rz - dz * rx) / flat : 0;
    let v = g * fall(d, near, far); const wall = v > 0 && solid && !(room && inside > 0.5) ? between(x, z) : 0, far01 = clamp(d / far);
    const other = room ? 1 - inside : inside; // one of us is in the tea house and the other is not
    v *= (1 - 0.8 * wall) * (1 - 0.72 * other);
    out.gain = v; out.pan = 0.85 * side * (1 - exp(-flat / 1.6)); out.cut = max(260, cut * (1 - 0.55 * far01) * (1 - 0.8 * wall) * (1 - 0.86 * other) * (front < 0 ? 1 + 0.25 * front : 1)); return v;
  };
  const speedOf = (m, e, dt, jump) => {
    const dx = e.pos[0] - m.x, dz = e.pos[2] - m.z, step = sqrt(dx * dx + dz * dz);
    if (m.seen && !jump && step < 3) m.speed += (step / dt - m.speed) * (1 - exp(-dt / 0.18)); else m.speed = m.seen ? m.speed : 0;
    m.seen = true; m.x = e.pos[0]; m.z = e.pos[2]; m.y = e.pos[1] + 0.6; m.brake = e.a[1];
  };
  // The best sources get the slots. One that is playing gives way only to one clearly louder, and only when it has faded.
  const choose = (kind) => {
    const S = of[kind], C = cands[kind], K = KINDS[kind];
    for (const c of C) { const d = sqrt((c.x - ex) ** 2 + (c.y - ey) ** 2 + (c.z - ez) ** 2); c.v = c.g * fall(d, K[3], K[4]) * (c.room ? 0.28 + 0.72 * inside : 1 - 0.72 * inside); c.asked = false; }
    for (let n = 0; n < S.length; n++) {
      let best = null; for (const c of C) if (!c.held && !c.asked && c.v > 0.004 && (!best || c.v > best.v)) best = c;
      if (!best) break; best.asked = true;
      let free = null, weak = null; for (const s of S) if (!s.src) free = s; else if (!s.leaving && (!weak || s.src.v < weak.src.v)) weak = s;
      if (free) { free.src = best; best.held = true; free.fresh = true; } else if (weak && best.v > 1.35 * weak.src.v + 0.003) weak.leaving = true;
    }
    for (const s of S) {
      const c = s.src; if (!c) { s.tg = 0; continue; }
      from(c.x, c.y, c.z, c.g * K[2], K[3], K[4], c.cut ?? 6500, c.room); s.tg = s.leaving ? 0 : out.gain; s.tp = out.pan; s.tc = out.cut; s.tr = c.rate ?? 1;
      if (s.fresh) { s.pan = s.tp; s.cut = s.tc; s.rate = s.tr; s.gain = 0; s.fresh = false; }
      else if (s.gain < 0.002 && (s.leaving || c.v <= 0)) { c.held = false; s.src = null; s.leaving = false; s.tg = 0; }
    }
  };
  const RING = Array.from({ length: 12 }, (_, i) => { const a = i / 6 * 2 * PI + (i > 5 ? PI / 6 : 0), r = i > 5 ? 5 : 2.4; return [r * cos(a), r * sin(a), i > 5 ? 0.6 : 1]; });

  const ear = {
    slots, shots, steps: 0, get asked() { return asked; }, get inside() { return inside; }, get hollow() { return hollow; },
    taken() { asked = 0; },
    reset() { fresh = true; fx = NaN; },
    // On foot, every frame: a step for every 0.72 m, as the eye bobs (camera/walk-mode.js), longer when hurrying.
    tread(feet, speed) {
      const d = sqrt((feet[0] - fx) ** 2 + (feet[2] - fz) ** 2); fx = feet[0]; fz = feet[2];
      if (!(d < 1.5)) return; if (speed < 0.15) { trodden = min(trodden, 0.5); return; }
      trodden += d / (0.72 + 0.16 * max(0, speed - 1.9)); if (trodden < 1) return;
      trodden -= 1; odd ^= 1; steps++; ear.steps = steps;
      const h = hash(steps), on = areaAt(feet[0], feet[2]), wood = on === 'The ferry pier', road = feet[1] < 0.1 && !wood, dry = on === ROOM;
      const name = wood || dry ? (h < 0.5 ? 'wood0' : 'wood1') : road ? (h < 0.5 ? 'road0' : 'road1') : h < 0.34 ? 'wet0' : h < 0.67 ? 'wet1' : 'wet2';
      shot(name, (dry ? 0.1 : 0.16) * (0.75 + 0.4 * hash(steps + 0.5)) * clamp(0.5 + speed / 3.8, 0.5, 1.4), odd ? 0.13 : -0.13, dry ? 1500 : 5200, 0.93 + 0.14 * hash(steps + 0.25));
    },
    // Some twenty times a second. at: where the ear is, x y z, and rx rz, the way to its right. state: who is where. rain 0..1.
    hear(dt, t, at, state, rain) {
      ex = at.x; ey = at.y; ez = at.z; rx = at.rx; rz = at.rz;
      const jump = fresh || !(t >= lastT && t - lastT < 1), quick = fresh ? 1 : 0, low = ey < 5; lastT = t; fresh = false;
      const isIn = low && areaAt(ex, ez) === ROOM ? 1 : 0; inside += (isIn - inside) * max(quick, 1 - exp(-dt / 0.3));
      let h = 0; if (low) for (const q of HOLLOW) if (ex > q[0] && ex < q[1] && ez > q[2] && ez < q[3]) h = 1; hollow += (h - hollow) * max(quick, 1 - exp(-dt / 0.4));

      // Rain: the open sky on either hand, and what it falls on close by.
      let L = 0, R = 0, wl = 0, wr = 0, drum = 0, dp = 0; const up = ey + 0.2, here = low ? roof(ex, ez) : 0, open0 = here > up ? 0 : 1;
      const awning = (q, w, side) => { if (low && q > 1.9 && q < 5) { drum += w; dp += w * side; } };
      awning(here, 1.1, 0);
      for (const [x, z, w] of RING) { const side = (x * rx + z * rz) / (w < 1 ? 5 : 2.4), q = low ? roof(ex + x, ez + z) : 0, o = q > up ? 0 : 1, r = 0.5 + 0.5 * side; R += o * w * r; L += o * w * (1 - r); wr += w * r; wl += w * (1 - r); awning(q, w < 1 ? 0.09 : 0.22, side); }
      const much = rain > 0 ? 0.3 + 0.7 * rain : 0, high = 1 - 0.55 * ease(8, 40, ey), G = KINDS.rain[2] * much * high * (1 - 0.72 * inside);
      for (let i = 0; i < 2; i++) { const s = of.rain[i], o = 0.3 * open0 + 0.7 * (i ? R / wr : L / wl); s.tg = G * (0.2 + 0.8 * o); s.tp = i ? 0.72 : -0.72; s.tc = (900 + 7600 * o) * (1 - 0.86 * inside); s.tr = i ? 1 : 0.93; if (quick) s.pan = s.tp; }
      { const s = of.roof[0]; s.tg = KINDS.roof[2] * much * min(1, drum * 0.75) * (1 - inside); s.tp = drum > 0 ? 0.7 * dp / drum : 0; s.tc = here > 1.9 && here < 5 ? 2600 : 4200; s.tr = 0.9; }

      // What moves.
      for (const m of cars) { const e = state.get(m.id); if (!e || e.pos[1] < -1) { m.g = 0; m.seen = false; continue; } speedOf(m, e, dt, jump); const v = m.speed; m.g = 0.09 + 0.91 * clamp(v / 10) ** 1.3; m.cut = 420 + 850 * min(v, 9); m.rate = 0.82 + 0.022 * min(v, 14); }
      for (let i = 0; i < trams.length; i++) {
        const m = trams[i], q = squeals[i], e = state.get(m.id); if (!e || e.pos[1] < -1) { m.g = q.g = 0; m.seen = false; m.still = 0; continue; }
        const was = m.still; speedOf(m, e, dt, jump); const v = m.speed; m.still = jump ? 0 : v < 0.12 ? m.still + dt : v > 0.3 ? 0 : m.still;
        if (was > 1.2 && m.still === 0 && !jump) { from(m.x, 1.6, m.z, 0.42, 7, 130, 6000); shot('bell', out.gain, out.pan, out.cut); } // off again: two strokes of the gong
        m.g = v < 0.05 ? 0.05 : 0.08 + 0.92 * clamp(v / 8) ** 0.9; m.cut = 420 + 330 * min(v, 9); m.rate = 0.72 + 0.045 * min(v, 9); q.x = m.x; q.y = 0.4; q.z = m.z; q.g = ease(0.5, 2, v) * (m.brake > 0.5 ? 1 : 0.3); q.cut = 5200;
      }
      let near = 49; walker.g = 0; // an umbrella within seven metres
      if (low) for (const id of peds) { const e = state.get(id); if (!e || !(e.a[2] > 0.5) || e.pos[1] < -1) continue; const d = (e.pos[0] - ex) ** 2 + (e.pos[2] - ez) ** 2; if (d < near) { near = d; walker.x = e.pos[0]; walker.y = e.pos[1] + 1.9; walker.z = e.pos[2]; walker.g = 1; } }
      for (const c of cands.brolly) if (c !== walker) c.g = much; walker.g *= much; walker.rate = 1.3;
      // The nearest water: along the quay, or beside the pier.
      const w = cands.water[0]; w.y = 0; const west = PIERS.near[0] - 1, east = LANDING_X1 + 1;
      if (ez > QUAY_Z || ex > east || ex < west) { w.x = ez > QUAY_Z && ex < east && ex > west ? (ex < (west + east) / 2 ? west : east) : clamp(ex, -120, 160); w.z = min(ez, QUAY_Z - 1); } else { w.x = ex - west < east - ex ? west : east; w.z = max(ez, PIERS.near[2]); }
      for (const k in KINDS) if (KINDS[k][4]) choose(k);

      // From far away: the ferry's horn as it casts off; thunder every few minutes.
      const f = ferry && state.get(ferry); if (f) { const go = f.a[0]; if (!jump && ferryGo === 0 && go > 0) { from(f.pos[0], 6, f.pos[2], 0.4, 55, 900, 1400, false, false); shot('horn', out.gain * (1 - 0.35 * between(f.pos[0], max(f.pos[2], ez - 40))), out.pan * 0.8, out.cut); } ferryGo = go; }
      const k = Math.floor(t / 190), when = k * 190 + 25 + 130 * hash(k + 3); if (!jump && t >= when && thunderK !== k) { thunderK = k; if (rain > 0) shot('thunder', 0.3 * (0.6 + 0.4 * hash(k + 9)) * (1 - 0.4 * inside), 1.2 * hash(k + 5) - 0.6, inside > 0.5 ? 200 : 700, 0.9 + 0.2 * hash(k + 7)); } else if (jump && t >= when) thunderK = k;

      const a = quick ? 1 : 1 - exp(-dt / 0.14); // nothing jumps
      for (const s of slots) { s.gain += (s.tg - s.gain) * (quick ? 1 : a); s.pan += (s.tp - s.pan) * a; s.cut += (s.tc - s.cut) * a; s.rate += (s.tr - s.rate) * a; if (s.gain < 1e-4 && s.tg === 0) s.gain = 0; }
    },
  };
  return ear;
}

// ---------- the page ----------
const KEY = 'walk.sound';
const TICK = 0.05; // s between two listenings; in between the browser glides by itself

export function installSound({ scene, camera, walk, fly, reader, now, tell, started, Context = globalThis.AudioContext ?? globalThis.webkitAudioContext }) {
  const buttons = []; let on = false, ctx = null, graph = null, ear = null, awake = false, wait = 0, since = 0, nap = 0, broken = !Context;
  try { on = localStorage.getItem(KEY) === '1'; } catch { /* no storage: off */ }
  const at = { x: 0, y: 0, z: 0, rx: 1, rz: 0 }, weather = scene.getObjectByName('weather');
  const fail = (e) => { console.warn('no sound:', e?.message ?? e); broken = true; on = awake = false; try { ctx?.close?.(); } catch { /* gone already */ } ctx = graph = null; show(); };
  const show = () => { for (const b of buttons) { b.setAttribute('aria-pressed', String(on)); b.disabled = broken; if (broken) b.title = 'This browser gives no sound here'; } };

  const build = () => { // called from a click or a key
    const film = weather?.userData.film;
    ear = createEar({ places: placesOf({ locals: walk.world.locals, discs: film?.wet?.discs }), roof: roofs(film?.cover), actors: reader.meta.actors });
    ctx = new Context({ latencyHint: 'balanced' });
    graph = createGraph(ctx, ear);
    // one sound after the other, a few milliseconds at a time, the rain first
    const todo = [...LOOPS, ...SHOTS]; let it = null; const mine = ctx;
    const work = () => { if (ctx !== mine) return; try { it ??= making(todo[0]); const q = it.next(); if (q.done) { graph.load(todo.shift(), q.value); it = null; } if (todo.length) setTimeout(work, 20); else api.loaded = true; } catch (e) { fail(e); } };
    work();
  };
  // Heard or not: asked for, the page to be seen, and time not stopped.
  const settle = () => {
    const should = on && !broken && !!ctx && !document.hidden && !fly.paused;
    if (should && ctx.state !== 'running') ctx.resume()?.catch?.(() => {});
    if (should === awake) return; awake = should; clearTimeout(nap);
    try {
      graph.master.gain.cancelScheduledValues(ctx.currentTime); graph.master.gain.setTargetAtTime(awake ? VOLUME : 0, ctx.currentTime, 0.16); // half a second
      if (awake) { ear.reset(); wait = TICK; since = 0; } else { const mine = ctx; nap = setTimeout(() => { if (!awake && ctx === mine) mine.suspend()?.catch?.(() => {}); }, 900); }
    } catch (e) { fail(e); }
  };
  const set = (v, say = true) => {
    if (broken) { if (say) tell('No sound in this browser'); return; }
    on = v; try { localStorage.setItem(KEY, v ? '1' : '0'); } catch { /* not kept */ }
    if (on && !ctx) try { build(); } catch (e) { fail(e); }
    show(); settle(); if (say && started()) tell(broken ? 'No sound in this browser' : on ? 'Sound on' : 'Sound off');
  };
  const button = (row) => {
    if (!row) return; const b = document.createElement('button'); b.type = 'button'; b.textContent = 'Sound'; b.title = 'M'; b.dataset.sound = '';
    b.addEventListener('click', (e) => { e.stopPropagation(); set(!on); b.blur(); }); b.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') e.stopPropagation(); }); buttons.push(b); row.append(b);
  };
  const cell = (id) => { const row = document.getElementById(id); if (!row) return null; if (id === 'fly' && row.lastElementChild) return row.lastElementChild; const d = document.createElement(id === 'fly' ? 'div' : 'span'); row.append(d); return d; };
  button(cell('quality')); button(cell('fly')); show();
  addEventListener('keydown', (e) => { if (e.code === 'KeyM' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) set(!on); });
  document.addEventListener('visibilitychange', settle);
  // Asked for on an earlier visit: a browser lets a page sound only after the first click or key of this one.
  const first = (e) => { if (e.code === 'KeyM' || e.target?.dataset?.sound !== undefined) return; if (on && !ctx) set(true, false); else if (awake && ctx.state !== 'running') ctx.resume()?.catch?.(() => {}); };
  addEventListener('pointerup', first); addEventListener('keydown', first);

  const api = {
    set, loaded: false, get on() { return on; }, get awake() { return awake; }, get state() { return ctx?.state ?? 'none'; }, get broken() { return broken; }, get ear() { return ear; }, get graph() { return graph; }, // graph and ear: for the tests
    // Once a frame, after the world has been put in place.
    tick(dt) {
      if (!on || !ctx) return;
      if (fly.paused === awake) settle();
      if (!awake) return;
      try {
        if (started() && !fly.active) ear.tread(walk.feet, walk.speed);
        since += dt; if ((wait += dt) >= TICK) {
          const e = camera.matrixWorld.elements, l = sqrt(e[0] * e[0] + e[2] * e[2]) || 1; at.x = e[12]; at.y = e[13]; at.z = e[14]; at.rx = e[0] / l; at.rz = e[2] / l;
          const t = now(), state = reader.at(t), w = state.get('weather');
          ear.hear(since, t, at, state, weather?.visible === false ? 0 : w ? w.a[0] : 0.6); graph.follow(); wait = since = 0;
        }
        if (ear.asked) graph.play();
      } catch (e) { fail(e); }
    },
  };
  return api;
}

// source (a loop) -> low-pass -> level -> side -> bus -> master -> ceiling -> out; and from the bus a dull echo for the tunnel.
export function createGraph(ctx, ear) {
  const node = (make, to) => { const n = make(); if (to) n.connect(to); return n; }, gain = (v, to) => { const n = node(() => ctx.createGain(), to); n.gain.value = v; return n; };
  const top = ctx.createWaveShaper(); top.curve = ceilingCurve(); top.connect(ctx.destination);
  const master = gain(0, top), bus = gain(1, master), buffers = {};
  const echo = ctx.createDelay(0.5), dull = ctx.createBiquadFilter(), again = gain(0.42, echo), send = gain(0, echo); echo.delayTime.value = 0.085; dull.type = 'lowpass'; dull.frequency.value = 1500; echo.connect(dull); dull.connect(again); dull.connect(gain(0.55, master)); bus.connect(send);
  const chain = () => { const side = ctx.createStereoPanner ? node(() => ctx.createStereoPanner(), bus) : null, level = gain(0, side ?? bus), low = node(() => ctx.createBiquadFilter(), level); low.type = 'lowpass'; low.Q.value = -3; return { side, level, low, source: null, g: 0, p: 0, c: 0, r: 1 }; };
  const voices = ear.slots.map(chain), feet = [chain(), chain()], far = [chain(), chain()]; let foot = 0;
  const glide = (param, v) => { if (Number.isFinite(v)) param.setTargetAtTime(v, ctx.currentTime, 0.05); };
  let sent = 0;
  return {
    master, voices,
    load(name, { data, rate }) {
      const b = ctx.createBuffer(1, data.length, rate); b.getChannelData(0).set(data); buffers[name] = b;
      ear.slots.forEach((s, i) => { if (s.loop !== name) return; const q = ctx.createBufferSource(); q.buffer = b; q.loop = true; q.connect(voices[i].low); q.start(0, (i * 1.37) % b.duration); voices[i].source = q; });
    },
    follow() { // what the ear says, where it has changed
      for (let i = 0; i < voices.length; i++) {
        const v = voices[i], s = ear.slots[i]; if (!v.source) continue;
        if (abs(s.gain - v.g) > 0.0004 + 0.01 * v.g || (s.gain === 0 && v.g !== 0)) glide(v.level.gain, v.g = s.gain); if (s.gain === 0) continue;
        if (v.side && abs(s.pan - v.p) > 0.006) glide(v.side.pan, v.p = s.pan); if (abs(s.cut - v.c) > 0.015 * v.c) glide(v.low.frequency, v.c = s.cut); if (abs(s.rate - v.r) > 0.002) glide(v.source.playbackRate, v.r = s.rate);
      }
      const e = 0.6 * ear.hollow; if (abs(e - sent) > 0.005) glide(send.gain, sent = e);
    },
    play() {
      for (let i = 0; i < ear.asked; i++) {
        const s = ear.shots[i], b = buffers[s.name]; if (!b) continue;
        const c = b.duration < 1 ? feet[foot ^= 1] : far[s.name === 'bell' ? 0 : 1]; try { c.source?.stop(); } catch { /* it has ended */ }
        c.level.gain.value = s.gain; if (c.side) c.side.pan.value = clamp(s.pan, -1, 1); c.low.frequency.value = s.cut;
        const q = c.source = ctx.createBufferSource(); q.buffer = b; q.playbackRate.value = s.rate; q.connect(c.low); q.start();
      }
      ear.taken();
    },
  };
}
