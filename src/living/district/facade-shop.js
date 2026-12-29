// What stands in the shops of facades.js and on the pavement in front of them: goods with printed wraps (facade-goods.js), fruit,
// roast meats, counters, and the things people leave at a street door. Parts take wall coordinates (u, y, d) like the kit.
// Light is baked per corner: `sh` is the light of the room, under() adds the shadow of shelves, gaps and contact on top of it.
import { GOODS, uvIn } from './facade-goods.js';
import { WALKING } from './walking.js';

const FLIP = globalThis.__walkPage || globalThis.__wholeWorld ? -1 : 1; // the heap faced down into its box: nobody saw it from the film's cameras
export function shopParts({ W, M, jit, pick, between, r, detail, signs = null }) {
  const { C, quad, box, tube, lathe, loft, sheet } = W, WHITE = [1, 1, 1], T = M.room;
  const g = (name, i) => uvIn(typeof GOODS[name] === 'function' ? GOODS[name](i ?? Math.floor(r() * 48)) : GOODS[name]);
  const tone = (a = 0.14) => { const q = 1 + (r() - 0.5) * 2 * a; return [q, q * (1 + (r() - 0.5) * 0.06), q * (1 + (r() - 0.5) * 0.1)]; };
  // light on a shelf from y0 to y1: dark where it meets the board, in the gaps and up under the next board
  const under = (sh, y0, y1, side = false) => (u, y, d, a, m, e) => {
    const l = sh(u, y, d, a, m, e), t = Math.max(0, Math.min(1, (y - y0) / (y1 - y0))), s = side ? e : a;
    const k = (0.5 + 0.5 * Math.min(1, t * 5)) * (1 - 0.72 * t * t) * (1 - 0.68 * s * s) * 1.45; return [l[0] * k, l[1] * k, l[2] * k];
  };
  const MIX = { grocer: 'ttbbjpw', herbs: 'jjjptw', pharmacy: 'ppbbjt', paper: 'sspwp', hardware: 'twwpt', food: 'jbtp', cloth: 'wwp', barber: 'bbbjp' };
  // Goods packed side by side. The run goes along u, or along d on a side wall (o.wall: +1 left wall, facing right; -1 right wall)
  function goods(a0, a1, y, dep, hmax, trade, sh0, o = {}) {
    const mix = MIX[trade] || 'tbjpw', D = detail(), w0 = o.wall || 0, sh = under(sh0, y, y + hmax + 0.04, !!w0), seg = D > 1 ? (o.near ? 12 : w0 ? 6 : 7) : 5;
    const at = (a, off = 0) => (w0 ? [dep + w0 * off, a] : [a, dep + off]), ry = w0 * 1.5708;
    let x = a0;
    while (x < a1 - 0.05) {
      const k = mix[Math.floor(r() * mix.length)], rep = 2 + Math.floor(r() * 4), id = Math.floor(r() * 48), col = tone();
      if (D < 2) { const w = Math.min(a1 - x, between(0.3, 0.5)), h = hmax * between(0.6, 0.9), [u, d] = at(x + w / 2); box(T, u, y + h / 2, d, w * 0.96, h, 0.14, col, { sh, uv: g(k === 's' ? 'spines' : 'wide', id), ry, only: 'f' }); x += w; continue; }
      if (k === 's') { const w = Math.min(a1 - x, 0.62), h = Math.min(hmax * 0.9, 0.24), [u, d] = at(x + w / 2); box(T, u, y + h / 2, d, w, h, 0.16, col, { sh, uv: g('spines', id), ry, nb: true }); x += w + 0.02; continue; }
      const q = between(0.85, 1.15), tin = k === 't', hb = tin ? 0.125 * q : k === 'b' ? Math.min(hmax * 0.96, 0.29 * q) : k === 'j' ? Math.min(hmax * 0.9, 0.2 * q) : 0, R = tin ? 0.043 * q : k === 'b' ? hb * 0.145 : hb * 0.34;
      for (let i = 0; i < rep; i++) {
        const w = k === 'p' ? 0.1 * q : k === 'w' ? 0.23 * q : R * 2 + 0.006; if (x + w > a1) { x += w; break; }
        if (r() < 0.05) { x += w; continue; } // sold
        const [u, d] = at(x + w / 2, (r() - 0.5) * 0.025), turn = ry + (r() - 0.5) * 0.7;
        if (k === 'p') { const h = Math.min(hmax * 0.92, 0.1375 * q), n = Math.max(1, Math.min(2, Math.floor((hmax * 0.95) / h))); for (let j = 0; j < n; j++) box(T, u, y + h * (j + 0.5), d, w * 0.95, h * 0.985, 0.09, col, { sh, uv: g('pack', id), ry: ry + (r() - 0.5) * 0.1, nb: true }); }
        else if (k === 'w') { const h = 0.14 * q, n = Math.max(1, Math.min(3, Math.floor((hmax * 0.97) / h))); for (let j = 0; j < n; j++) box(T, u, y + h * (j + 0.5), d, w * 0.96, h * 0.98, 0.15, col, { sh, uv: g('wide', id + (r() < 0.2 ? 1 : 0)), ry: ry + (r() - 0.5) * 0.12, nb: true }); if (n * h < 0.05) break; }
        else if (tin) { const n = Math.max(1, Math.min(o.pyramid ? 3 : 2, Math.floor((hmax * 0.97) / hb))); for (let j = 0; j < n; j++) if (!j || r() < 0.85) lathe(T, u, y + j * hb, d, [[R, 0], [R, hb * 0.98], [R * 0.9, hb, [0.6, 0.6, 0.58]], [0.001, hb * 0.975, [0.5, 0.5, 0.48]]], seg, col, sh, { uv: g('tin', id), turn: turn + (r() - 0.5) * 0.5 }); }
        else if (k === 'b') lathe(T, u, y, d, [[R, 0], [R, hb * 0.6], [R * 0.86, hb * 0.68], [R * 0.4, hb * 0.78], [R * 0.36, hb * 0.89], [R * 0.44, hb * 0.895], [R * 0.44, hb], [0.001, hb]], seg, col, sh, { uv: g('bottle', id), turn });
        else lathe(T, u, y, d, [[R * 0.94, 0], [R, hb * 0.05], [R, hb * 0.72], [R * 0.86, hb * 0.81], [R * 0.93, hb * 0.835], [R * 0.93, hb], [0.001, hb]], seg, col, sh, { uv: g('jar', id), turn });
        x += w;
      }
      x += r() < 0.3 ? between(0.02, 0.07) : 0.008;
    }
  }
  const boardEdge = (u, y, d, w, wood, sh, wall = 0, t = 0.26) => { box(T, u, y, d, w, 0.028, t, wood, { sh, uv: g('wood'), ry: wall * 1.5708 }); };
  function shelfWall(u0, u1, d, sh, trade, wood, n = 5, y0 = 0.45, step = 0.42) {
    const u = (u0 + u1) / 2, dark = (a, y, b, p, m, e) => { const l = sh(a, y, b, p, m, e); return [l[0] * 0.3, l[1] * 0.3, l[2] * 0.3]; };
    quad(T, [u0, y0 - 0.2, d - 0.12], [u1, y0 - 0.2, d - 0.12], [u1, y0 + n * step, d - 0.12], [u0, y0 + n * step, d - 0.12], wood, { sh: dark });
    for (let k = 0; k < n; k++) { boardEdge(u, y0 + k * step, d, u1 - u0, wood, sh); goods(u0 + 0.03, u1 - 0.03, y0 + k * step + 0.014, d + 0.05, step - 0.07, trade, sh);
      if (detail() > 1) for (let x = u0 + between(0.1, 0.4); x < u1 - 0.1; x += between(0.3, 0.7)) quad(T, [x, y0 + k * step - 0.045, d + 0.135], [x + 0.065, y0 + k * step - 0.045, d + 0.135], [x + 0.065, y0 + k * step + 0.016, d + 0.135], [x, y0 + k * step + 0.016, d + 0.135], WHITE, { sh, uv: g('ticket') }); }
    const m = Math.max(1, Math.round((u1 - u0) / 1.1)); for (let k = 0; k <= m; k++) box(T, u0 + ((u1 - u0) * k) / m, y0 + ((n - 1) * step) / 2, d, 0.035, n * step + 0.1, 0.27, wood, { sh, uv: g('wood') });
  }
  function sideShelves(u, s, e0, e1, sh, trade, wood) { // s: -1 left wall, 1 right wall
    const x = u - s * 0.13; for (let k = 0; k < 4; k++) { const y = 0.55 + k * 0.47; boardEdge(x, y, (e0 + e1) / 2, e1 - e0, wood, sh, -s); goods(e0 + 0.02, e1 - 0.02, y + 0.014, x, 0.38, trade, sh, { wall: -s }); }
    for (const e of [e0, e1]) box(T, x, 1.25, e, 0.26, 1.75, 0.03, wood, { sh, uv: g('wood') });
  }
  // round fruit: dimple and stem at the top, each one turned its own way
  function fruit(u, y, d, R, kind, col, sh, seg) {
    const uv = g('fruit', kind), o = { uv, turn: r() * 6.28, lean: [(r() - 0.5) * 1.3, (r() - 0.5) * 1.3] }, long = kind === 3 ? 1.35 : kind === 4 ? 1.1 : 0.94;
    lathe(T, u, y, d, [[R * 0.3, -R * 0.93 * long], [R * 0.82, -R * 0.55 * long], [R, 0], [R * 0.84, R * 0.55 * long], [R * 0.4, R * 0.9 * long], [R * 0.07, R * 0.78 * long]], seg, col, sh, o);
    if (seg > 7 && kind < 2 && r() < 0.35) { const a = r() * 6.28; sheet(T, 1, 2, (s, t) => [u + Math.cos(a) * t * R * 1.5 + Math.sin(a) * (s - 0.5) * R * 0.9 * Math.sin(3.1 * t), y + R * (0.8 + 0.5 * t - 0.7 * t * t), d + Math.sin(a) * t * R * 1.5 - Math.cos(a) * (s - 0.5) * R * 0.9 * Math.sin(3.1 * t)], [0.1, 0.2, 0.05], { sh }); }
  }
  function crate(u, y, d, w, t, tilt, sh, trade) { // slatted fruit box on a slope, lined with paper, a price card stuck in
    const D = detail(), rx = Math.atan(tilt), Y = (dd) => y + (dd - d) * -tilt, wood = tone(0.2).map((v) => v * 0.75), o = { sh, rx, back: true, uv: g('wood') }, dry = trade === 'herbs', kind = Math.floor(r() * 8);
    box(T, u, y - 0.11, d, w, 0.02, t, wood, o);
    for (const s of [-1, 1]) { box(T, u + s * (w / 2 - 0.008), y - 0.055, d, 0.014, 0.12, t, wood, o); for (const v of [-0.085, -0.02]) box(T, u, Y(d + (s * t) / 2) + v - 0.0, d + (s * t) / 2, w, 0.055, 0.012, wood.map((q) => q * between(0.8, 1.15)), o); }
    if (dry) { // a heap of something dried, in an open sack collar
      const uv = g('dry', kind); sheet(T, 6, 6, (s, q) => { const a = FLIP * (s * 2 - 1), b = q * 2 - 1, dd = d + (b * t) / 2 * 0.94; return [u + (a * w) / 2 * 0.94, Y(dd) - 0.03 + 0.13 * (1 - a * a) * (1 - b * b) + 0.012 * Math.sin(a * 11 + kind) * Math.sin(b * 9), dd]; }, (s, q) => { const e = Math.min(1, 0.45 + 2.2 * Math.min(s, 1 - s, q, 1 - q)); return FLIP < 0 ? [e * 3.6, e * 3.4, e * 3.0] : [e * 2.4, e * 2.3, e * 2.1]; }, { sh, uv: [uv[3], uv[2], uv[1], uv[0]] });
    } else {
      sheet(T, 6, 1, (s, q) => [u - w / 2 + 0.01 + (w - 0.02) * s, Y(d + t / 2) + 0.012 - q * 0.075 + 0.02 * Math.sin(s * 23 + kind), d + t / 2 + 0.012 + 0.014 * q], pick([[0.75, 0.72, 0.6], [0.5, 0.14, 0.2], [0.3, 0.5, 0.36]]), { sh, uv: g('news') });
      const R = [0.041, 0.043, 0.04, 0.05, 0.036, 0.045, 0.072, 0.04][kind], n = Math.max(2, Math.floor((w - 0.03) / (R * 2.02))), m = Math.max(2, Math.floor((t - 0.02) / (R * 1.86))), seg = D < 2 ? 5 : y > 0.6 ? 10 : 8;
      const mound = (i, j) => 0.05 * Math.sin((3.14 * (i + 0.5)) / n) * Math.sin((3.14 * (j + 0.5)) / m), low = (a, b, c, p, q, e) => { const l = sh(a, b, c, p, q, e), k = 0.32 + 0.9 * Math.max(0, Math.min(1, 0.55 * q + 0.35 * e + 0.45)); return [l[0] * k * 1.15, l[1] * k * 1.15, l[2] * k * 1.15]; };
      for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { if (r() < 0.04) continue; const dd = d - t / 2 + ((j + 0.5) * t) / m, x = u - w / 2 + ((i + 0.5 + ((j % 2) - 0.5) * 0.3) * w) / (n + 0.1); fruit(x, Y(dd) - 0.045 + mound(i, j) + R + r() * 0.008, dd, R * between(0.92, 1.07), kind, tone(0.2), low, seg); }
    }
    if (D > 1) { const x = u + (r() - 0.5) * w * 0.5, e = d - t / 2 + 0.06, v = Y(e) + 0.13; box(T, x, v, e, 0.008, 0.24, 0.006, C('#a89c80'), { sh }); const l = (r() - 0.5) * 0.02; quad(T, [x - 0.07, v + 0.05 + l, e + 0.012], [x + 0.07, v + 0.05 - l, e + 0.012], [x + 0.07, v + 0.18 - l, e - 0.012], [x - 0.07, v + 0.18 + l, e - 0.012], WHITE, { sh, uv: g('ticket') }); }
  }
  // roast meats on steel hooks. y is the rail
  function hook(x, y, d, l, sh) { tube(T, [[x, y + 0.012, d - 0.01], [x + 0.008, y + 0.014, d + 0.012], [x, y - 0.02, d + 0.012], [x, y - l, d], [x + 0.012, y - l - 0.02, d + 0.01], [x + 0.014, y - l + 0.005, d + 0.02]], 0.0035, 4, C('#d0d4d0'), sh); }
  function goose(x, y, d, sh, q = 1) {
    const uv = g('meat', r() < 0.8 ? 0 : 3), sw = (r() - 0.5) * 0.05, c = tone(0.16).map((v, i) => v * [2.5, 2.1, 1.7][i]), P = (a, h) => [x + sw * (a / 0.7), y - a * q, d + h * q];
    hook(x, y, d, 0.1, sh);
    loft(T, [[0.74, 0, 0.012, 0.01], [0.7, 0.012, 0.045, 0.04], [0.6, 0.02, 0.088, 0.075], [0.5, 0.024, 0.098, 0.088], [0.4, 0.018, 0.078, 0.07], [0.33, 0.008, 0.042, 0.04], [0.27, 0, 0.021, 0.022], [0.2, 0.012, 0.016, 0.017], [0.14, 0.016, 0.017, 0.018], [0.11, 0.02, 0.026, 0.03], [0.085, 0.036, 0.018, 0.024], [0.07, 0.06, 0.006, 0.008]].map(([a, h, ru, rd]) => [...P(a, h), ru * q, rd * q]), 12, c, sh, uv);
    for (const s of [-1, 1]) { loft(T, [[0.62, 0.012, 0.012], [0.56, 0.03, 0.02], [0.47, 0.032, 0.02], [0.42, 0.014, 0.012]].map(([a, ru, rd]) => { const p = P(a, 0.03); return [p[0] + s * 0.092 * q, p[1], p[2], ru * q, rd * q]; }), 7, c, sh, uv); // wing
      loft(T, [[0.83, 0.008, 0.008], [0.79, 0.012, 0.012], [0.72, 0.028, 0.026], [0.65, 0.034, 0.03]].map(([a, ru, rd]) => { const p = P(a, 0.02); return [p[0] + s * 0.045 * q, p[1], p[2], ru * q, rd * q]; }), 7, c, sh, uv); } // leg stump
  }
  function charsiu(x, y, d, sh) { hook(x, y, d, 0.07, sh); const n = 1 + Math.floor(r() * 3), uv = g('meat', 1); for (let k = 0; k < n; k++) { const u = x + (k - (n - 1) / 2) * 0.05, l = between(0.26, 0.4), ph = r() * 6; loft(T, [0, 0.12, 0.35, 0.6, 0.85, 1].map((t) => [u + Math.sin(t * 5 + ph) * 0.008, y - 0.08 - l * (1 - t), d + Math.sin(t * 4 + ph) * 0.01, (t === 0 || t === 1 ? 0.01 : 0.022) * between(0.85, 1.2), t === 0 || t === 1 ? 0.007 : 0.014]), 8, tone(0.2).map((v) => v * 2.1), sh, uv); } }
  function porkbelly(x, y, d, sh) { for (const s of [-0.09, 0.09]) hook(x + s, y, d, 0.08, sh); const l = between(0.42, 0.55); box(T, x, y - 0.1 - l / 2, d, 0.28, l, 0.06, tone(0.12).map((v) => v * 1.3), { sh, uv: g('meat', 2), ch: 0.016, back: true, ry: (r() - 0.5) * 0.3 }); }
  function bag(u, y, d, sh, col) { if (WALKING) { // on foot: a bunch of thin striped carrier bags on a hook, gathered at the handles, the lower edge blown about a little
      const f = (k) => { const v = Math.sin(u * 91.7 + y * 37.3 + k * 17.1) * 43758.5453; return v - Math.floor(v); }, pale = [0.42, 0.39, 0.32], dull = col.map((v) => v * 0.62), top = y + 0.34, wide = f(1) < 0.5 ? 10 : 6;
      tube(T, [[u, top + 0.07, d], [u, top, d], [u, top - 0.02, d + 0.02]], 0.005, 5, [0.05, 0.05, 0.05]);
      for (let i = 0; i < 4; i++) { const turn = (f(i + 2) - 0.5) * 0.5, x0 = (f(i + 6) - 0.5) * 0.05, l = 0.3 + 0.06 * f(i + 9), z0 = i * 0.013 - 0.02; sheet(T, 20, 7, (s, t) => { const b = s - 0.5, W1 = 0.035 + 0.19 * Math.min(1, t * 2.1) ** 0.8, z = z0 + (0.006 + 0.02 * (1 - t) + 0.008 * t) * Math.sin(s * 19 + i * 2.1 + 2 * t); return [u + x0 * t + b * W1 * Math.cos(turn), top - t * l - 0.03 * Math.abs(b) * t, d + z + b * W1 * Math.sin(turn)]; }, (s, t) => { const k = (0.62 + 0.38 * Math.sin(s * 19 + i * 2.1 + 2 * t + 1.2)) * (0.75 + 0.25 * t); return (Math.floor(s * wide) % 2 ? dull : pale).map((v) => v * k); }, { sh }); }
      return; }
    tube(T, [[u, y + 0.34, d], [u, y + 0.2, d]], 0.006, 4, col, sh); loft(T, [[u, y, d, 0.05, 0.03], [u, y + 0.03, d, 0.1, 0.06], [u, y + 0.11, d, 0.1, 0.055], [u, y + 0.18, d, 0.05, 0.03], [u, y + 0.22, d, 0.016, 0.014]], 9, col, sh); }
  function basket(u, y, d, R, sh) { const c = tone(0.15); lathe(T, u, y, d, [[R * 0.6, 0], [R * 0.95, R * 0.7], [R * 1.03, R * 0.72], [R * 0.98, R * 0.76], [R * 0.85, R * 0.68], [0.001, R * 0.3]], 12, [c[0] * 0.8, c[1] * 0.62, c[2] * 0.36], sh, { uv: g('wood') }); }
  function sack(u, y, d, sh, kind = Math.floor(r() * 2)) { const q = between(0.9, 1.1); loft(T, [[u, y, d, 0.2, 0.13], [u, y + 0.05, d, 0.23 * q, 0.16], [u, y + 0.3, d, 0.23 * q, 0.16], [u, y + 0.44, d, 0.19, 0.12], [u, y + 0.5, d, 0.2, 0.06], [u, y + 0.56, d - 0.01, 0.17, 0.02]], 12, tone(0.1), sh, g('sack', kind)); }
  const tiledFront = (u0, u1, y0, y1, d, sh) => { const n = Math.max(1, Math.round((u1 - u0) / 0.8)); for (let i = 0; i < n; i++) { const a = u0 + ((u1 - u0) * i) / n, b = u0 + ((u1 - u0) * (i + 1)) / n; quad(T, [a, y0, d], [b, y0, d], [b, y1, d], [a, y1, d], [0.74, 0.72, 0.63], { uv: g('wallTile'), sh: (u, y, e, p, m, q) => { const l = sh(u, y, e, p, m, q), k = 0.45 + 0.6 * ((y - y0) / (y1 - y0)); return [l[0] * k, l[1] * k, l[2] * k]; }, div: [1, 3] }); } };
  function fluorescent(u, y, d, l, col, along) { // batten fitting, tube with its two holders, starter
    const o = along ? { ry: 1.5708 } : {}; box(T, u, y - 0.02, d, l + 0.1, 0.045, 0.07, [0.3, 0.31, 0.3], o);
    const p = (q) => (along ? [u, y - 0.075, d + q] : [u + q, y - 0.075, d]); if (signs) { col = col.map((v) => v * 2.3); const a = along ? [0, 0, l / 2 + 0.22] : [l / 2 + 0.22, 0, 0], h = col.map((v) => v * 0.13); signs.card([u, y - 0.075, d + 0.02], a, [0, 0.2, 0], h); signs.card([u, y - 0.012, d], along ? [0.5, 0, 0] : [l / 2 + 0.4, 0, 0], along ? [0, 0, l / 2 + 0.4] : [0, 0, 0.55], h.map((v) => v * 0.35)); } // it shines: on the air round it and on the ceiling
    tube(M.lamp, [p(-l / 2), p(l / 2)], 0.014, 8, col); tube(M.lamp, [p(-l / 2), p(-l / 2 + 0.07)], 0.0145, 8, col.map((v) => v * 0.35));
    for (const s of [-1, 1]) { const [a, b, c] = p((s * l) / 2 + s * 0.012); box(T, a, b + 0.015, c, 0.03, 0.06, 0.03, [0.35, 0.35, 0.33]); }
  }
  function wallThings(u, s, e, sh) { // on a side wall: clock, calendar, fan; on the floor below a small shrine
    const P = (rect, y, z, w, h) => { const x = u - s * 0.02, a = z + (s * w) / 2 * -1; quad(T, s < 0 ? [x, y - h / 2, z + w / 2] : [x, y - h / 2, z - w / 2], s < 0 ? [x, y - h / 2, z - w / 2] : [x, y - h / 2, z + w / 2], s < 0 ? [x, y + h / 2, z - w / 2] : [x, y + h / 2, z + w / 2], s < 0 ? [x, y + h / 2, z + w / 2] : [x, y + h / 2, z - w / 2], WHITE, { sh, uv: rect }); return a; };
    P(g('calendar'), 1.75, e, 0.3, 0.4); if (r() < 0.6) P(g('clock'), 2.25, e - 0.5, 0.28, 0.28); if (r() < 0.6) P(g('ticket'), 1.5, e - 0.45, 0.2, 0.2);
    shrine(u - s * 0.12, 0.17, e - 0.35, sh, 0.24);
  }
  function shrine(u, y, d, sh, w = 0.26, mat = T) { // red earth-god tablet with two lamps, a pot of joss sticks and fruit
    box(mat, u, y + w * 0.6, d, w, w * 1.2, 0.03, WHITE, { sh, uv: g('shrine') }); for (const s of [-1, 1]) { box(mat, u + s * w * 0.56, y + w * 0.6, d + 0.05, 0.02, w * 1.25, 0.14, C('#7a1410'), { sh }); lathe(M.lamp, u + s * w * 0.36, y + 0.03, d + 0.07, [[0.012, 0], [0.018, 0.02], [0.012, 0.045], [0.002, 0.06]], 6, [1, 0.1, 0.04]); }
    box(mat, u, y + w * 1.24, d + 0.05, w * 1.3, 0.03, 0.18, C('#a01c12'), { sh }); lathe(mat, u, y, d + 0.1, [[0.03, 0], [0.042, 0.05], [0.036, 0.052], [0.001, 0.045]], 9, C('#b08a3a'), sh);
    for (let k = 0; k < 3; k++) { const x = u + (k - 1) * 0.012; tube(mat, [[x, y + 0.04, d + 0.1], [x + (k - 1) * 0.012, y + 0.17, d + 0.1]], 0.0018, 3, C('#8a3a24'), sh); box(M.lamp, x + (k - 1) * 0.012, y + 0.172, d + 0.1, 0.005, 0.006, 0.005, [1.4, 0.3, 0.05]); }
  }
  // Left at the foot of the wall between two shops, all within 0.5 m of it. P: lit material with the printed picture
  function clutter(u, kind) {
    const F = 0.17, P = M.print, wood = () => tone(0.2).map((v) => v * 0.7);
    if (kind === 0) for (let j = 0; j < 2 + Math.floor(r() * 2); j++) box(P, u + (r() - 0.5) * 0.05, F + 0.13 + j * 0.25, 0.3, 0.42, 0.24, 0.32, tone(0.15), { uv: g('wide', 3 + 4 * (j % 2)), ry: (r() - 0.5) * 0.25, back: true, nb: true });
    else if (kind === 1) { for (let k = 0; k < 2; k++) { const x = u + (k - 0.5) * 0.26, q = between(0.85, 1.1), c = pick([[0.012, 0.012, 0.014], [0.012, 0.012, 0.014], [0.05, 0.012, 0.014]]); loft(M.wet, [[x, F, 0.26, 0.1, 0.1], [x, F + 0.05, 0.26, 0.17 * q, 0.15], [x + 0.02, F + 0.2, 0.27, 0.18 * q, 0.16], [x, F + 0.33, 0.26, 0.11, 0.1], [x, F + 0.38, 0.25, 0.03, 0.03], [x + 0.02, F + 0.46, 0.26, 0.07, 0.03]], 11, c); } }
    else if (kind === 2) { const c = jit(pick(['#a8281c', '#2a5a8a', '#3a7a4a']), 0.2); lathe(M.prop, u, F, 0.24, [[0.105, 0], [0.14, 0.25], [0.15, 0.255], [0.15, 0.275], [0.132, 0.27], [0.1, 0.03], [0.001, 0.03]], 14, c); tube(M.metal, [[u - 0.14, F + 0.26, 0.24], [u - 0.1, F + 0.16, 0.36], [u + 0.1, F + 0.16, 0.36], [u + 0.14, F + 0.26, 0.24]], 0.005, 4, C('#9a9c98')); // bucket, mop and broom
      tube(M.prop, [[u + 0.18, F, 0.3], [u + 0.1, F + 1.35, 0.06]], 0.012, 6, C('#a8844c')); loft(M.prop, [[u + 0.19, F, 0.31, 0.12, 0.04], [u + 0.17, F + 0.16, 0.28, 0.07, 0.03], [u + 0.165, F + 0.26, 0.26, 0.015, 0.015]], 8, C('#7a5c30')); }
    else if (kind === 3) { lathe(M.metal, u, F, 0.24, [[0.13, 0], [0.13, 0.5], [0.14, 0.51], [0.12, 0.5], [0.115, 0.05], [0.001, 0.05]], 12, C('#4a4f4c')); for (let k = 0; k < 4; k++) { const a = r() * 6.28, x = u + Math.cos(a) * 0.06, d = 0.24 + Math.sin(a) * 0.05, lx = (r() - 0.5) * 0.12, c = jit(pick(['#1c2430', '#5a1c1c', '#1f3a30', '#26262a']), 0.2); loft(M.wet, [[x - lx * 0.2, F + 0.12, d, 0.006, 0.006], [x + lx * 0.4, F + 0.5, d, 0.028, 0.026], [x + lx * 0.8, F + 0.74, d, 0.02, 0.02], [x + lx, F + 0.8, d, 0.007, 0.007]], 8, c); tube(M.prop, [[x + lx, F + 0.8, d], [x + lx * 1.1, F + 0.9, d], [x + lx + 0.02, F + 0.94, d], [x + lx + 0.05, F + 0.92, d], [x + lx + 0.05, F + 0.88, d]], 0.009, 5, C('#3a2212')); } } // umbrella stand
    else if (kind === 4) shrine(u, F, 0.17, undefined, 0.27, P);
    else if (kind === 5) { const q = 1.05; loft(M.cloth, [[u - 0.02, F, 0.3, 0.075, 0.12], [u - 0.02, F + 0.06, 0.29, 0.085, 0.12], [u, F + 0.16, 0.31, 0.065, 0.085], [u, F + 0.235, 0.35, 0.045, 0.05], [u, F + 0.265, 0.37, 0.048, 0.046], [u, F + 0.31, 0.38, 0.042, 0.042], [u, F + 0.345, 0.375, 0.012, 0.014]].map(([a, b, c, e, f], k) => [a, b, c, e * q, f * q, k === 2 ? [0.5, 0.45, 0.38] : k % 2 ? [0.16, 0.08, 0.035] : [0.26, 0.14, 0.06]]), 12, [0.2, 0.11, 0.05]); // a cat out of the rain
      for (const s of [-1, 1]) { loft(M.cloth, [[u + s * 0.028, F + 0.33, 0.375, 0.016, 0.01], [u + s * 0.034, F + 0.375, 0.37, 0.002, 0.002]], 5, [0.2, 0.1, 0.05]); loft(M.cloth, [[u + s * 0.03, F, 0.4, 0.018, 0.028], [u + s * 0.028, F + 0.16, 0.355, 0.02, 0.022]], 6, [0.4, 0.34, 0.28]); box(M.lamp, u + s * 0.017, F + 0.292, 0.421, 0.008, 0.006, 0.003, [0.3, 0.34, 0.08]); } tube(M.cloth, [[u - 0.06, F + 0.02, 0.22], [u - 0.15, F + 0.02, 0.26], [u - 0.13, F + 0.02, 0.38], [u - 0.05, F + 0.02, 0.43]], [0.018, 0.018, 0.016, 0.008], 6, [0.18, 0.09, 0.04]); }
    else if (kind === 6) { sack(u, F, 0.24, undefined); }
    else for (let j = 0; j < 3; j++) { const c = jit(pick(['#8a2a1c', '#2c5a7a', '#c8a030', '#3a6a4a']), 0.15), y = F + 0.02 + j * 0.27; for (const s of [-1, 1]) { for (const v of [0.03, 0.12, 0.21]) box(M.prop, u, y + v, 0.27 + s * 0.15, 0.44, 0.05, 0.015, c, { back: true }); for (const e of [-0.1, 0.1]) box(M.prop, u + s * 0.215, y + 0.12, 0.27 + e, 0.015, 0.24, 0.06, c, { back: true }); } if (j === 2) for (let k = 0; k < 10; k++) lathe(M.prop, u - 0.17 + (k % 5) * 0.085, y + 0.02, 0.2 + Math.floor(k / 5) * 0.12, [[0.03, 0], [0.032, 0.15], [0.012, 0.21], [0.012, 0.25], [0.001, 0.25]], 7, C('#1f4a30')); } // plastic crates of empties
  }
  function bicycle(u, col) { // leaning on the wall, 1.6 m long
    const B = C('#121314'), k = C(col), S = C('#8c908c'), R = 0.33, y = 0.17 + R, L = (a, h) => [u + a, 0.17 + h, 0.34 - h * 0.18], tb = (a, b, q = 0.014, c = k) => tube(M.metal, [L(...a), L(...b)], q, 6, c);
    for (const s of [-0.52, 0.52]) { const ring = (q, n = 24) => Array.from({ length: n + 1 }, (_, i) => L(s + Math.cos((i / n) * 6.2832) * q, R + Math.sin((i / n) * 6.2832) * q)); tube(M.wet, ring(R), 0.018, 6, B); tube(M.metal, ring(R - 0.026), 0.008, 4, S); for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.2832; tube(M.metal, [L(s, R), L(s + Math.cos(a) * (R - 0.02), R + Math.sin(a) * (R - 0.02))], 0.0015, 3, S); } tube(M.metal, Array.from({ length: 9 }, (_, i) => L(s + Math.cos(0.3 + (i / 8) * 2.6) * (R + 0.035), R + Math.sin(0.3 + (i / 8) * 2.6) * (R + 0.035))), 0.014, 4, B); }
    const seat = [-0.2, 0.8], crank = [-0.06, 0.28], head = [0.36, 0.78]; tb(crank, seat); tb(crank, head); tb([-0.18, 0.72], [0.37, 0.72]); tb([-0.52, R], crank, 0.01); tb([-0.52, R], [-0.18, 0.7], 0.009); tb([0.52, R], [0.34, 0.92], 0.013); tb(seat, [-0.22, 0.88], 0.012, S);
    { const p = L(-0.24, 0.9); loft(M.wet, [[p[0], p[1], p[2], 0.05, 0.03], [p[0], p[1] + 0.03, p[2], 0.13, 0.075], [p[0], p[1] + 0.055, p[2], 0.11, 0.06], [p[0], p[1] + 0.06, p[2], 0.01, 0.01]], 10, C('#2a1a12')); }
    { const p = L(0.33, 0.98); tube(M.metal, [[p[0] - 0.12, p[1] - 0.02, p[2] + 0.24], [p[0], p[1], p[2] + 0.1], [p[0], p[1], p[2] - 0.08], [p[0] - 0.12, p[1] - 0.02, p[2] - 0.16]], 0.011, 6, S); const q = L(0.52, 0.72); box(M.metal, q[0], q[1], q[2], 0.28, 0.02, 0.3, S, { back: true }); for (let i = 0; i < 7; i++) for (const s of [-1, 1]) { tube(M.metal, [[q[0] - 0.14 + i * 0.046, q[1], q[2] + s * 0.15], [q[0] - 0.14 + i * 0.046, q[1] + 0.2, q[2] + s * 0.16]], 0.003, 3, S); } for (const v of [0.1, 0.2]) tube(M.metal, [[q[0] - 0.15, q[1] + v, q[2] - 0.16], [q[0] + 0.15, q[1] + v, q[2] - 0.16], [q[0] + 0.15, q[1] + v, q[2] + 0.16], [q[0] - 0.15, q[1] + v, q[2] + 0.16], [q[0] - 0.15, q[1] + v, q[2] - 0.16]], 0.004, 3, S); }
    tube(M.metal, Array.from({ length: 14 }, (_, i) => L(crank[0] + Math.cos((i / 13) * 6.2832) * 0.09, crank[1] + Math.sin((i / 13) * 6.2832) * 0.09)), 0.006, 4, S);
  }
  return { g, tone, under, goods, shelfWall, sideShelves, crate, goose, charsiu, porkbelly, bag, basket, sack, tiledFront, fluorescent, wallThings, shrine, clutter, bicycle };
}
