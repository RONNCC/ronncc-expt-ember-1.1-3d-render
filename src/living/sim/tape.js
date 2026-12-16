// Tape: fixed-rate actor state samples, Float32 frames×actors×11 (pos3,quat4,a4).
import { todMeta } from './time-of-day.js';

export const STRIDE = 11;

export async function record(sim, { fps = 30, seconds = 60, tod = null } = {}) {
  const frames = Math.round(fps * seconds);
  const stepsPer = Math.round(1 / fps / sim.dt);
  const actors = {};
  const ids = [];
  const rows = [];
  for (let f = 0; f < frames; f++) {
    if (f > 0) for (let i = 0; i < stepsPer; i++) sim.step();
    const snap = sim.snapshot();
    const byId = new Map(snap.map((e) => [e.id, e]));
    for (const e of snap) if (!(e.id in actors)) {
      actors[e.id] = { kind: e.kind, ...(e.static ? { static: e.static } : {}) };
      ids.push(e.id);
    }
    rows.push(byId);
  }
  // Actors appearing later get their first sample back-filled; missing → last seen.
  const data = new Float32Array(frames * ids.length * STRIDE);
  ids.forEach((id, k) => {
    let last = rows.find((r) => r.has(id)).get(id);
    for (let f = 0; f < frames; f++) {
      const e = rows[f].get(id) ?? last; last = e;
      const o = (f * ids.length + k) * STRIDE;
      data.set(e.pos, o); data.set(e.quat ?? [0, 0, 0, 1], o + 3); data.set(e.a ?? [0, 0, 0, 0], o + 7);
    }
  });
  // tod: parsed start hour (or null). Meta-only: when null the meta is byte-identical to legacy.
  const meta = { version: 1, seed: sim.seed, dt: sim.dt, fps, frames, seconds, ids, actors };
  if (tod != null) meta.tod = todMeta(tod);
  return { meta, data };
}

export async function saveTape(tape, basePath) {
  const fs = await import('node:fs/promises');
  await fs.writeFile(basePath + '.tape.json', JSON.stringify(tape.meta));
  await fs.writeFile(basePath + '.tape.bin', Buffer.from(tape.data.buffer, tape.data.byteOffset, tape.data.byteLength));
}

export function loadTape(json, arrayBuffer) {
  const meta = typeof json === 'string' ? JSON.parse(json) : json;
  return { meta, data: new Float32Array(arrayBuffer) };
}

export async function tapeHash(tape) {
  const d = await globalThis.crypto.subtle.digest('SHA-256', tape.data);
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export class TapeReader {
  constructor(tape) { this.tape = tape; this.ids = tape.meta.ids ?? Object.keys(tape.meta.actors); }
  at(t) {
    const { fps, frames } = this.tape.meta, n = this.ids.length, d = this.tape.data;
    const x = Math.min(Math.max(t * fps, 0), Math.max(frames - 1, 0));
    const f0 = Math.floor(x), f1 = Math.min(f0 + 1, frames - 1), u = x - f0;
    const out = new Map();
    this.ids.forEach((id, k) => {
      const a = (f0 * n + k) * STRIDE, b = (f1 * n + k) * STRIDE;
      const L = (i) => d[a + i] + (d[b + i] - d[a + i]) * u;
      out.set(id, { pos: [L(0), L(1), L(2)], quat: slerp(d, a + 3, b + 3, u), a: [L(7), L(8), L(9), L(10)] });
    });
    return out;
  }
}

function slerp(d, a, b, u) {
  let [ax, ay, az, aw] = [d[a], d[a + 1], d[a + 2], d[a + 3]];
  let [bx, by, bz, bw] = [d[b], d[b + 1], d[b + 2], d[b + 3]];
  let c = ax * bx + ay * by + az * bz + aw * bw;
  if (c < 0) { bx = -bx; by = -by; bz = -bz; bw = -bw; c = -c; }
  let s0 = 1 - u, s1 = u;
  if (c < 0.9995) { const th = Math.acos(c), s = Math.sin(th); s0 = Math.sin(s0 * th) / s; s1 = Math.sin(u * th) / s; }
  const q = [s0 * ax + s1 * bx, s0 * ay + s1 * by, s0 * az + s1 * bz, s0 * aw + s1 * bw];
  const m = Math.hypot(...q) || 1;
  return q.map((v) => v / m);
}
