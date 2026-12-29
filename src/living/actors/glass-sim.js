// Drops of rain on an upright pane, simulated once from a seed; what is left is a list of straight pieces of their lives, so the
// pane at any time t is a pure function of the list (dropsAt here, BEAD_VS in rain-glass.js, drops_at in sandbox/living/rain_glass.py).
//   land    raindrops with the sizes of real rain (Marshall and Palmer 1948); the air carries the finest round the vehicle. Where the
//           glass is clean the water runs out into the film; where it is greasy it beads up. A big drop throws off a few small ones
//   stand   a drop is a cap that meets the glass at `contact`. Its contact line is pinned by hysteresis (Furmidge 1962: surface tension x
//           width x the difference of the cosines of the receding and advancing angles), more or less so from place to place
//   merge   drops that touch become one with the water of both
//   run     once weight and air drag beat the pinning it slides down and back, held back by viscosity, sticking and slipping on the dirt, eats what it
//           meets and leaves a thin run, whose far end breaks into small beads, until it has lost too much water to go on
//   dry     the area under a cap shrinks at a steady rate
// All in SI units. The pane repeats every `tile` metres along x and the story every `loop` seconds.

const rng = (seed) => () => { // mulberry32
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const cosd = (a) => Math.cos(a * Math.PI / 180);

export const SIM = {
  loop: 32, fade: 1.5, warm: 40, dt: 1 / 60,   // s; the film's opening is 20 s long
  tile: 2.7,                                   // m, about
  contact: 40, advancing: 50, receding: 28,    // degrees, water on window glass that is not quite clean
  tension: 0.072, weight: 9810, viscosity: 1e-3, // N/m, N/m3, Pa s
  drag: 1 / 260, top: 0.22, kinetic: 0.72,     // speed per (force / viscosity x radius); m/s; pinning of a drop on the move against one at rest
  rain: 1.05e3, size: [1e-3, 4.5e-3], carried: 3e-3, // 1/m, m: raindrop diameters; those much smaller than `carried` follow the air
  dry: 1.4e-8, least: 0.9e-3, fine: 1.5e-3,   // m2/s, m: too small to see; and on a pane with few, soft drops
  run: [0.018, 0.06], recede: 0.0003,          // m: how long a run holds together; m/s: how quickly it dries up behind a drop that has stopped
};
export const SEG = 11; // numbers per piece: drop, start, length (10 ms), x, y, dx, dy (0.1 mm), radius at start and end (0.01 mm), run (0.1 mm), its change (0.1 mm/s)
export const CAP = (() => { const c = cosd(SIM.contact), s = Math.sqrt(1 - c * c); return Math.PI / 3 * (2 - 3 * c + c ** 3) / s ** 3; })(); // volume of a cap of radius 1
export const HANG = Math.sqrt(SIM.tension * 2 * (cosd(SIM.receding) - cosd(SIM.advancing)) / (SIM.weight * CAP)); // m: a cap wider than this slides on average glass

// lean: slope of the smears (rain-glass.js); the air drags the runs back by 0.45 of it. density: drops that stand on a square metre, about.
export function simulateGlass(seed, w, h, lean = 0.2, density = 170, fine = false) {
  const S = SIM, r = rng(seed), n = Math.max(1, Math.round(w / S.tile)), W = w / n, end = S.loop + S.fade, back = 0.45 * Math.abs(lean);
  const X = [], Y = [], A2 = [], T = [], VX = [], V = [], RUN = [], KEEP = [], ROW = [], next = [], cell = [], live = [], moving = [], seg = [];
  const book = { landed: 0, film: 0, dried: 0, left: 0, held: 0, merges: 0, runs: 0 }; // m3 of water, and counts
  // places: how greasy (0 clean .. 1), how much the dirt pins
  const lattice = (size, spread) => {
    const nx = Math.max(3, Math.round(W / size)), ny = Math.ceil(h / size) + 2, v = Float32Array.from({ length: nx * ny }, spread);
    return (x, y) => {
      const u = (x / W) * nx, q = (y / h + 0.5) * (ny - 2), i = Math.floor(u), j = Math.max(0, Math.min(ny - 2, Math.floor(q))), a = u - i, b = Math.min(1, Math.max(0, q - j)), i0 = ((i % nx) + nx) % nx, i1 = (i0 + 1) % nx;
      return (v[j * nx + i0] * (1 - a) + v[j * nx + i1] * a) * (1 - b) + (v[(j + 1) * nx + i0] * (1 - a) + v[(j + 1) * nx + i1] * a) * b;
    };
  };
  const least = fine ? S.fine : S.least, greasy = lattice(fine ? 0.08 : 0.05, r), gust = lattice(0.5, r), dirt = lattice(0.006, () => 0.62 + 0.9 * r() ** 1.5);
  const nx = Math.ceil(W / 0.009), ny = Math.ceil(h / 0.009), head = new Int32Array(nx * ny).fill(-1);
  const at = (x, y) => Math.max(0, Math.min(ny - 1, Math.floor((y / h + 0.5) * ny))) * nx + Math.floor(((x / W % 1) + 1) % 1 * nx) % nx;
  const link = (i) => { const c = cell[i] = at(X[i], Y[i]); next[i] = head[c]; head[c] = i; };
  const unlink = (i) => { let p = head[cell[i]]; if (p === i) head[cell[i]] = next[i]; else { while (next[p] !== i) p = next[p]; next[p] = next[i]; } };
  const a2 = (i, t) => Math.max(0, A2[i] - S.dry * (t - T[i]));
  const settle = (i, t) => { const now = a2(i, t); book.dried += CAP * (A2[i] ** 1.5 - now ** 1.5); A2[i] = now; T[i] = t; };
  // the pieces
  const open = (i, t) => { ROW[i] = [t, X[i], Y[i], Math.sqrt(A2[i]), RUN[i]]; };
  const close = (i, t, a = Math.sqrt(a2(i, t))) => {
    const [t0, x, y, r0, run] = ROW[i], q0 = Math.round(Math.max(0, t0) * 100), q1 = Math.round(t * 100);
    if (q1 <= q0 || t <= 0) return;
    const k = t0 < 0 ? -t0 / (t - t0) : 0, x0 = x + (X[i] - x) * k, y0 = y + (Y[i] - y) * k, wrapped = ((x0 % W) + W) % W, u = Math.round(wrapped * 1e4), v = Math.round(y0 * 1e4);
    const speed = V[i] > 0 ? (RUN[i] - run) / (t - t0) : -S.recede;
    seg.push(i, q0, q1 - q0, u, v, Math.round((wrapped + X[i] - x0) * 1e4) - u, Math.round(Y[i] * 1e4) - v, Math.round(1e5 * Math.sqrt(r0 * r0 + (a * a - r0 * r0) * k)), Math.round(a * 1e5), Math.round(Math.max(0, run + (V[i] > 0 ? speed : -S.recede) * (t0 < 0 ? -t0 : 0)) * 1e4), run > 0 || V[i] > 0 ? Math.round(speed * 1e4) : 0);
  };
  const remove = (i, t) => { close(i, t); unlink(i); live[i] = false; settle(i, t); };
  // forces over the pinning of average glass
  const pull = (a) => { const f = back * Math.min(1, HANG / a); return Math.sqrt(1 + f * f) * (a / HANG) ** 2; };
  const wake = (i, t) => {
    if (V[i] > 0 || pull(Math.sqrt(A2[i])) < dirt(X[i], Y[i])) return;
    close(i, t); V[i] = 1e-4; RUN[i] = Math.max(0, RUN[i] - S.recede * (t - ROW[i][0])); KEEP[i] = S.run[0] + (S.run[1] - S.run[0]) * r() ** 2; VX[i] = 0; moving.push(i); book.runs++; open(i, t);
  };
  const touch = (i, t, reach) => { // take in what touches drop i; returns the drop that is left
    for (let again = true; again;) {
      again = false;
      const a = Math.sqrt(A2[i]), c0 = Math.floor(((X[i] / W % 1) + 1) % 1 * nx) + nx, j0 = Math.floor((Y[i] / h + 0.5) * ny);
      for (let j = Math.max(0, j0 - 1); j <= Math.min(ny - 1, j0 + 1) && !again; j++) for (let k = -1; k <= 1 && !again; k++) for (let o = head[j * nx + (c0 + k) % nx]; o >= 0; o = next[o]) {
        if (o === i) continue;
        let dx = X[o] - X[i]; dx -= W * Math.round(dx / W);
        const dy = Y[o] - Y[i], b = Math.sqrt(a2(o, t));
        if (b < least) { remove(o, t); book.dried += CAP * A2[o] ** 1.5; again = true; break; }
        if (dx * dx + dy * dy > (reach * (a + b)) ** 2) continue;
        const [big, small] = V[i] > 0 || (a >= b && !(V[o] > 0)) ? [i, o] : [o, i];
        close(big, t); remove(small, t); settle(big, t);
        const v0 = A2[big] ** 1.5, v1 = A2[small] ** 1.5, m = v1 / (v0 + v1) * (big === i ? 1 : -1);
        RUN[big] = V[big] > 0 ? RUN[big] : Math.max(0, RUN[big] - S.recede * (t - ROW[big][0]));
        unlink(big); X[big] += dx * m; Y[big] += dy * m; A2[big] = (v0 + v1) ** (2 / 3); link(big); open(big, t);
        book.merges++; i = big; again = true; break;
      }
    }
    return i;
  };
  const add = (x, y, a, t, run = 0) => {
    const i = X.length;
    X.push(((x % W) + W) % W); Y.push(y); A2.push(a * a); T.push(t); V.push(0); VX.push(0); RUN.push(run); KEEP.push(0); live.push(true); cell.push(0); next.push(-1); ROW.push(null);
    link(i); open(i, t); wake(touch(i, t, 0.92), t);
  };
  const land = (t, age) => {
    let D; do D = (fine ? (r() < 0.5 ? 2.8 : 1.4) * S.size[0] : S.size[0]) - Math.log(1 - r()) / S.rain; while (D > S.size[1] || r() > D * D / (D * D + S.carried ** 2));
    const x = r() * W, y = (r() ** (fine ? 1.4 : 1) - 0.5) * (h - 0.01), vol = Math.PI / 6 * D ** 3, wet = greasy(x, y), hit = 0.4 + 1.2 * gust(x, y);
    const a = Math.sqrt(Math.max(0, (vol / CAP) ** (2 / 3) - S.dry * age));
    if (a < least || r() * 1.6 > hit) return;
    book.landed += CAP * a ** 3;
    if (wet < (fine ? 0.55 : 0.51) + 0.14 * (r() - 0.5)) { book.film += CAP * a ** 3; return; }
    let rest = CAP * a ** 3;
    if (D > 1.3e-3 && !fine) for (let k = Math.floor(1 + 4 * r() ** 2); k > 0; k--) { // splash
      const b = a * (0.24 + 0.2 * r()), q = 6.283 * r(), far = a * (2.5 + 12 * r() ** 2), yy = y + far * Math.sin(q);
      if (b < least || Math.abs(yy) > h / 2 - 0.004) continue;
      rest -= CAP * b ** 3; add(x + far * Math.cos(q) + back * far, yy, b, t);
    }
    // (on a pane with few drops more stand low, where the water runs together) a drop that strikes an upright pane slides a little before its edge holds, and leaves a trickle above it
    add(x, y, (rest / CAP) ** (1 / 3), t, fine && r() < 0.6 ? 0.008 + 0.026 * r() ** 1.5 : 0);
  };
  const rate = density * W * h * 0.022; // tries a second: a drop stands about 40 s, and most tries miss
  for (let i = Math.round(rate * 60); i > 0; i--) land(-S.warm, 110 * r() ** 1.5);
  let due = -S.warm;
  for (let k = 0, steps = Math.round((S.warm + end) / S.dt); k < steps; k++) {
    const t = -S.warm + k * S.dt;
    while (due <= t) { land(t, 0); due -= Math.log(1 - r()) / rate; }
    for (let m = moving.length - 1; m >= 0; m--) {
      const i = moving[m];
      if (!live[i] || !V[i]) { moving.splice(m, 1); continue; }
      settle(i, t);
      const a = Math.sqrt(A2[i]), f = back * Math.min(1, HANG / a), free = pull(a) - S.kinetic * dirt(X[i], Y[i]); // in units of the pinning force of average glass on this drop
      const want = Math.min(S.top, S.drag * free * S.weight * CAP * HANG ** 2 / S.viscosity); // m/s: force a (HANG / a)^2 .. over viscosity x a
      V[i] += (want - V[i]) * 0.3; VX[i] += ((r() - 0.5) * 0.5 - VX[i]) * 0.12;
      if (V[i] < 0.002) { V[i] = 0; settle(i, t); V[i] = 1e-9; close(i, t); V[i] = 0; open(i, t); moving.splice(m, 1); continue; }
      const s = V[i] * S.dt; unlink(i); Y[i] -= s; X[i] += s * (-f + VX[i]); link(i); RUN[i] = Math.min(KEEP[i], RUN[i] + s);
      if (Y[i] < -h / 2) { const v = CAP * A2[i] ** 1.5; V[i] = 1e-9; remove(i, t); book.left += v; continue; }
      // the far end of the run breaks up: Rayleigh and Plateau's nine radii of thread to a bead; most of them run on into the film
      const b = a * (0.2 + 0.2 * Math.min(1, V[i] / 0.12)) * (0.8 + 0.5 * r()), yy = Y[i] + RUN[i];
      if (RUN[i] >= KEEP[i] && b > least && r() < s / ((fine ? 90 : 24) * b)) {
        close(i, t); A2[i] = (A2[i] ** 1.5 - b ** 3) ** (2 / 3); open(i, t);
        if (yy < h / 2 - 0.004) add(X[i] + f * RUN[i] + (r() - 0.5) * 0.003, yy, b, t); else book.left += CAP * b ** 3;
      }
      touch(i, t, 0.85);
      const [t0, x0, y0] = ROW[i], dt = t + S.dt - t0; // a new piece when a straight one no longer fits
      if (Math.abs((y0 - Y[i]) - V[i] * dt) > 0.002 + 0.1 * (y0 - Y[i]) || Math.abs(X[i] - x0 - s / S.dt * (-f + VX[i]) * dt) > 0.005) { close(i, t); open(i, t); }
    }
  }
  for (let i = 0; i < X.length; i++) if (live[i]) {
    const dead = T[i] + (A2[i] - least ** 2) / S.dry;
    if (dead < end) close(i, dead, least); else close(i, end);
    settle(i, end); book.held += CAP * A2[i] ** 1.5;
  }
  return { tile: W, copies: n, loop: S.loop, fade: S.fade, seg, book };
}

// The drops at time t: [{id, x (0..tile), y, r, run}]. Where the loop closes, the end of the story shrinks away while its start grows.
export function dropsAt({ seg, loop, fade }, t) {
  const out = [], now = ((t % loop) + loop) % loop, q = now * 100, late = q + loop * 100, k = Math.min(1, now / fade);
  for (let i = 0; i < seg.length; i += SEG) {
    const t0 = seg[i + 1], len = seg[i + 2], early = q >= t0 && q < t0 + len, again = k < 1 && late >= t0 && late < t0 + len;
    if (!early && !again || early && !again && !k) continue;
    const s = (early ? q : late) - t0, u = s / len, a = seg[i + 7], b = seg[i + 8];
    out.push({ id: seg[i], x: (seg[i + 3] + seg[i + 5] * u) * 1e-4, y: (seg[i + 4] + seg[i + 6] * u) * 1e-4, r: Math.sqrt(a * a + (b * b - a * a) * u) * 1e-5 * (early && again ? 1 : early ? k : 1 - k), run: Math.max(0, seg[i + 9] + seg[i + 10] * s * 0.01) * 1e-4 });
  }
  return out;
}
