// footing.js — on foot, the crowd stands on its feet: a sole that is down stays where it came down, whatever the body does.
// Only people.js asks (poseWalk's `plant`), only skinned-peds.js makes them, only on the walking page and for people near by.
//   f = new Footing(gait scale)   one per person
//   f.follow(t, x, y, z, yaw)     where the live world (30 samples a second, with pushes and stops in one step) wants the person at t:
//                                 f.x f.y f.z f.yaw follow like a body with weight; f.v is the pace ahead, f.phase the walk to pose
//   f.plant(...)                  called back by poseWalk for each foot: walking, a foot lands where the walk puts it and is held there;
//                                 standing, a foot that has come to lie wrong (pushed, turned, just stopped) takes a step, one at a time
const { sin, cos, min, max, abs, hypot, atan2, exp, sqrt, PI } = Math, TAU = PI * 2, STRIDE = 1.4, S = 0.61; // as in people.js
const wrap = (a) => a - TAU * Math.floor((a + PI) / TAU), ease = (u) => u * u * (3 - 2 * u), clamp = (v, m) => (v < -m ? -m : v > m ? m : v);
const W = 10, LEAD_IN = 0.35, SPIN = 2.9; // how stiffly a body follows (rad/s), how much it foresees, rad/s of the quickest turn

export class Footing {
  constructor(scale = 1, cadence = 1, off = 0, tall = scale) { // scale: along the ground; tall: upwards
    Object.assign(this, { scale, tall, cadence, off, t: -1, x: 0, y: 0, z: 0, yaw: 0, vx: 0, vz: 0, wy: 0, v: 0, phase: 0, walking: false, dt: 0, tx: 0, ty: 0, tz: 0, tvx: 0, tvz: 0, sure: false, sink: 0 });
    this.feet = [0, 1].map(() => ({ down: true, set: false, x: 0, z: 0, a: 0, ox: 0, oz: 0, oa: 0, rem: 1, u: 0, rest: 0, step: false, lift: 0, l0: 0, g: 0 }));
  }
  forget() { this.sure = false; }
  follow(t, x, y, z, yaw, phase, pace) {
    const dt = t - this.t; if (dt === 0 && this.sure) return this;
    this.t = t;
    if (!this.sure || !(dt > 0 && dt < 0.4) || hypot(x - this.x, z - this.z) > 1.3) { // first seen, or somewhere else at once
      Object.assign(this, { x, y, z, yaw, vx: pace * sin(yaw), vz: pace * cos(yaw), wy: 0, v: pace, phase: phase / this.scale, walking: pace > 0.3, dt: 0, tx: x, ty: y, tz: z, tvx: pace * sin(yaw), tvz: pace * cos(yaw), sure: true });
      for (const f of this.feet) f.set = false; return this;
    }
    const n = Math.ceil(dt / 0.017), h = dt / n, ux = (x - this.tx) / dt, uz = (z - this.tz) / dt, k = 1 - exp(-10 * h); this.dt = dt;
    for (let i = 1; i <= n; i++) {
      const gx = this.tx + (x - this.tx) * i / n, gz = this.tz + (z - this.tz) * i / n; this.tvx += (ux - this.tvx) * k; this.tvz += (uz - this.tvz) * k;
      let ax = W * W * (gx - this.x) + 2 * W * (LEAD_IN * this.tvx - this.vx), az = W * W * (gz - this.z) + 2 * W * (LEAD_IN * this.tvz - this.vz); const a = hypot(ax, az); if (a > 9) { ax *= 9 / a; az *= 9 / a; }
      this.vx += ax * h; this.vz += az * h; this.x += this.vx * h; this.z += this.vz * h;
      // heading: the way they go, if that is near the way they mean to face
      const v = hypot(this.vx, this.vz); let to = yaw; if (v > 0.55) { const d = wrap(atan2(this.vx, this.vz) - yaw); if (abs(d) < 1.2) to = yaw + d * min(1, (v - 0.55) * 4); }
      const want = clamp(7 * wrap(to - this.yaw), SPIN); this.wy += (want - this.wy) * (1 - exp(-14 * h)); this.yaw = wrap(this.yaw + this.wy * h);
      this.v = this.vx * sin(this.yaw) + this.vz * cos(this.yaw);
      const want_ = this.tvx * sin(this.yaw) + this.tvz * cos(this.yaw);
      if (!this.walking && this.v > 0.08 && want_ > 0.3) { this.walking = true; this.begin(); } else if (this.walking && this.v < 0.22 && want_ < 0.22) this.walking = false;
      if (this.walking) this.phase += max(0, this.v) * h * TAU / (STRIDE * this.scale);
    }
    this.y += (y - this.y) * (1 - exp(-9 * dt)); this.tx = x; this.ty = y; this.tz = z; return this;
  }
  begin() { // off with the foot that lies further back, or is in the air already
    const [l, r] = this.feet, s = sin(this.yaw), c = cos(this.yaw), back = l.down !== r.down ? !l.down : (l.x - r.x) * s + (l.z - r.z) * c <= 0;
    const now = this.phase * this.cadence / TAU + this.off, want = (back ? S + 0.01 : S + 0.51) % 1; this.phase += ((want - now) % 1 + 1) % 1 * TAU / this.cadence;
  }
  // how far the hips go down for legs that would not reach: at once, and up again slowly, so no knee snaps straight
  settle(need) { return (this.sink = max(need, this.sink * exp(-7 * this.dt))); }
  // foot i (0 left): c its place in the cycle, F what the walk wants (z, y, th, toe), o: { L, ah, ball, heel, w, x, z (standing), out }.
  // rise(z, x): ground under a point of the person's frame, relative to the person. Leaves F.x, F.z, F.y, F.th, F.toe, F.turn; returns that ground.
  plant(i, c, F, o, rise) {
    const f = this.feet[i], other = this.feet[1 - i], k = this.scale, sy = sin(this.yaw), cy = cos(this.yaw), w = o.w, dt = this.dt;
    const roll = (th) => { const q = th < 0 ? o.heel : o.ball; return q + o.ah * sin(th) - q * cos(th); }, up = (th) => o.ah * cos(th) + (th < 0 ? o.heel : o.ball) * sin(th);
    const rootZ = F.z - roll(F.th), rawLift = max(0, F.y - up(F.th)), e = 1 - w;
    let lx = o.x, lz = this.walking ? rootZ * w + o.z * e : o.z, th = F.th * w, toe = F.toe * w, lift = 0; // the flat foot the pose asks for, in the person's frame
    const wx = this.x + k * (cy * lx + sy * lz), wz = this.z + k * (cy * lz - sy * lx), wa = this.yaw;
    if (!f.set) { Object.assign(f, { set: true, down: !this.walking || c < S, step: false, x: wx, z: wz, a: wa, ox: 0, oz: 0, oa: 0, rem: 1 - c, lift: 0 }); f.g = NaN; }
    const go = (l0, u) => { f.step = true; f.down = false; f.u = u; f.l0 = l0; }, stepOn = (T) => { // a step out of turn, to where the foot should be by now
      const u0 = ease(f.u); f.u = min(1, f.u + dt / T); const q = ease(f.u), g = u0 < 1 ? (q - u0) / (1 - u0) : 1;
      f.x += (wx + 0.10 * this.vx * e - f.x) * g; f.z += (wz + 0.10 * this.vz * e - f.z) * g; f.a = wrap(f.a + wrap(wa + 0.12 * this.wy - f.a) * g); f.lift = f.l0 * (1 - q) + 0.05 * sin(PI * f.u);
      if (f.u >= 1) { f.step = false; f.down = true; f.lift = 0; } return f.lift;
    };
    let x, z, a;
    if (this.walking) {
      if (c < S) {
        const far = hypot(f.x - wx, f.z - wz); if (f.down && far > 0.22 * k && c < 0.45 && (other.down || (far > 0.36 * k && other.u > 0.25) || far > 0.42 * k)) go(0, 0);
        if (f.step) lift = stepOn(0.2);
        else if (!f.down) { // comes down now; late, if it was still on its way when the walk began
          const q = exp(-22 * dt); f.ox = (f.x - f.ax) * q; f.oz = (f.z - f.az) * q; f.lift *= q; if (f.lift < 0.006) { f.lift = 0; f.down = true; f.x = wx + f.ox; f.z = wz + f.oz; f.a = wa + f.oa * q; } else { f.x = wx + f.ox; f.z = wz + f.oz; lift = f.lift; f.oa *= q; f.a = wa + f.oa; }
        } else { const m = 0.42 * k; if (far > m) { f.x += (wx - f.x) * (1 - m / far); f.z += (wz - f.z) * (1 - m / far); } }
        x = f.x; z = f.z; a = f.a;
      } else {
        if (f.down) { f.down = false; f.ox = f.x - wx; f.oz = f.z - wz; f.oa = wrap(f.a - wa); f.rem = max(0.02, 1 - c); }
        else if (f.step || f.was === 'stand') { f.step = false; f.ox = f.x - wx; f.oz = f.z - wz; f.oa = wrap(f.a - wa); f.rem = max(0.02, 1 - c); }
        const r = min(1, (1 - c) / f.rem), q = ease(min(1, r * 1.0)); x = wx + f.ox * q; z = wz + f.oz * q; a = wa + f.oa * q; lift = f.lift = max(rawLift * max(w, 0.35), 0.045 * sin(PI * (c - S) / (1 - S)), c > 0.95 ? 0 : f.lift * exp(-14 * dt)); f.x = x; f.z = z; f.a = a;
      }
      f.was = 'walk'; f.ax = wx; f.az = wz; if (f.oa === undefined) f.oa = 0;
    } else {
      const ex = wx + 0.16 * this.vx - f.x, ez = wz + 0.16 * this.vz - f.z, err = hypot(ex, ez), ea = abs(wrap(wa - f.a));
      if (!f.down && !f.step) go(f.lift, 0.35); // stopped in mid stride: set it down
      if (f.down && other.down && (err > 0.10 * k || ea > 0.42) && f.rest <= 0 && !(i === 0 && other.bad > err + 0.3 * ea)) go(0, 0);
      f.rest = f.down ? f.rest - dt : 0.05; f.bad = f.down ? err + 0.3 * ea : 0;
      if (f.step) {
        lift = stepOn(max(0.17, 0.36 - 0.5 * err - 0.1 * hypot(this.vx, this.vz)));
      }
      const pt = f.step ? 0.30 * sin(PI * min(1, f.u * 1.3)) * (f.u < 0.77 ? 1 : 0) : 0; f.pitch = (f.pitch ?? 0) + (pt - (f.pitch ?? 0)) * (1 - exp(-16 * dt)); th = f.pitch; toe = f.step ? 0 : min(0, th);
      x = f.x; z = f.z; a = f.a; f.was = 'stand'; f.ax = wx; f.az = wz; f.oa = wrap(f.a - wa);
    }
    // where a stop catches the foot rolled up on its ball, the pitch dies away instead of vanishing
    if (this.walking) f.pitch = th;
    F.turn = wrap(a - wa); const p = F.turn + o.out, dx = (x - this.x) / k, dz = (z - this.z) / k, r = roll(th);
    F.x = cy * dx - sy * dz + sin(p) * r; F.z = sy * dx + cy * dz + cos(p) * r; F.y = up(th) + lift / 1; F.th = th; F.toe = toe;
    const g = this.y + this.tall * (rise ? rise(F.z, F.x) : 0); f.g = f.down || !(f.g > -9) || dt === 0 ? (f.g > -9 && !f.down ? f.g : g) : f.g + (g - f.g) * (1 - exp(-26 * dt)); // up a kerb: on the way, not in one picture
    return (f.g - this.y) / this.tall;
  }
}
