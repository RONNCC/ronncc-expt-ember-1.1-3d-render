// Signs of the street fronts as a walker sees them (facades.js calls this only on foot; the film keeps its own atlas and boards).
// Lit boards are light boxes in cool white, red panels with cream letters, or bent tubes on dark board; hanging signs have a
// panel that takes the colour of its tubes. All of it is drawn as light (no lamp needed), from one picture of 2048 x 2048, and
// a second small picture gives the light round a sign: a halo in its plane and a wash of its colour on the wall behind it.
// lamps: what each sign sends to the wet road, for actors/wet-ground.js: {p, n, r, t, e: rgb radiance x m2}.
import { CJK } from './crossing.js';
import { signFont, WALKING } from './walking.js';

const S = 2048, G = 512;
export const LIT = {
  board: (i) => [(i % 4) * 512, Math.floor(i / 4) * 128, 512, 128], painted: (i) => [(i % 8) * 256, 768 + Math.floor(i / 8) * 64, 256, 64],
  blade: (i) => (i < 12 ? [i * 170, 964, 160, 640] : [(i - 12) * 170, 1612, 160, 426]),
  mirror: [520, 1612, 480, 426], picture: (i) => [1012 + i * 170, 1612, 160, 213], notice: (i) => [1012 + i * 256, 1834, 250, 204],
};
// a second name for each trade in BOARDS, so that a long street does not say the same thing over and over: [number in BOARDS, name, Latin line].
// Only characters the sign font already holds (assets/fonts/make-subset.sh). Each takes a cell after the BOARDS ones, lit and coloured as its trade's first.
const SECOND = [[0, '永發茶行', 'WING FAT TEA'], [1, '順發米舖', 'SHUN FAT RICE'], [2, '金記紙鋪', 'KAM KEE PAPER'], [3, '良華綢緞', 'LEUNG WAH SILK'], [4, '泰昌染房', 'TAI CHEONG DYERS'], [5, '江記麵家', 'KONG KEE NOODLES'],
  [6, '良友理髮', 'LEUNG YAU BARBER'], [7, '萬安藥房', 'MAN ON DISPENSARY'], [8, '大安電器', 'TAI ON ELECTRIC'], [9, '廣昌五金', 'KWONG CHEONG METALS'], [10, '良記五金', 'LEUNG KEE METALS'], [11, '金華茶樓', 'KAM WAH TEA HOUSE']];
// how each name of BOARDS (facades.js) is lit: [kind, ground, ink, colour it throws on wall and road]
const WHITE = [0.72, 0.92, 0.86], CREAM = '#ffe9bd';
export const STYLE = [
  ['neon', '#04231d', '#25f2b4'], ['box', '#e6f6f0', '#b3140c'], ['red', '#c3150d', CREAM], ['neon', '#2c0504', '#ff2416'],
  ['box', '#dff2f4', '#123f86'], ['box', '#eaf6ea', '#b0160d'], ['box', '#d4f3ee', '#0f5c74'], ['box', '#e2f7ea', '#0a6a3c'],
  ['neon', '#03222a', '#2ce0f0'], ['red', '#c51a0e', '#fff0d2'], ['neon', '#06260f', '#3cf58c'], ['red', '#bb120b', CREAM]];
// hanging signs, by their number in BLADES of facades.js; 12 to 14 are the tall red ones: [text, tubes, panel at the middle, panel at the rim] or a light box
export const HANG = [
  ['酒家', '#ff1c10', '#5a0805', '#1c0302'], ['燒臘', '#ff2a14', '#560a04', '#1a0302'], ['新華理髮', '#ff1a12', '#640806', '#200303'], ['涼茶', '#18f0b0', '#053a30', '#02110e'],
  ['藥行', '#07603a', null, '#e2f6ee'], ['金行', '#ffb02a', '#3a1c04', '#120802'], ['明興電器', '#28dcf2', '#053440', '#021014'], ['麵家', '#ff2616', '#580905', '#1a0302'],
  ['押店', '#22f0b4', '#053a2e', '#02110d'], ['萬興茶樓', '#1cf0a8', '#04382c', '#02110d'], ['永安藥房', '#086a40', null, '#e0f6f0'], ['海景旅館', '#ff1c12', '#660806', '#220303'],
  ['海景酒家', '#ff2412', '#9c0a05', '#4a0402'], ['萬興酒樓', '#ff3a14', '#8f1006', '#440602'], ['新華旅館', '#ff1c28', '#96060e', '#460306']];
// The few very large signs that carry the picture on foot, three storeys tall: [x, z of the wall, which name, height, foot (4.2 m if not given)]. Red first, then white and green light boxes and tubes, one amber.
export const BIG = [
  [-24.2, 22, 10, 6.6], [2.7, 22, 14, 6.6], [29.8, 22, 9, 6.4], [46, 22, 12, 6.8],                       // main road, harbour side
  [-29.9, 42, 13, 6.4], [-6, 42, 6, 5.6, 5.5], [62, 42, 10, 6.4], [98.6, 42, 12, 6.4],                        // main road, town side; the last one through the east arch
  [-41.8, 52, 14, 6], [50.4, 52, 12, 6.4], [71.7, 52, 5, 6],                                             // tram street
  [-35.5, 80, 9, 6.4], [-3.1, 80, 12, 6.4], [34.9, 80, 14, 6], [69.9, 80, 10, 6.4]];
// the English line at the foot of a hanging sign (places we made up), and which of them have a border of bulbs in place of the tube
const ENGLISH = { 4: 'DISPENSARY', 5: 'KAM HONG|GOLDSMITH', 9: 'MAN HING|TEA HOUSE', 10: 'WING ON|DISPENSARY', 11: 'SEA VIEW|HOTEL', 12: 'SEA VIEW|RESTAURANT', 13: 'MAN HING|DINING HALL', 14: 'SUN WAH|HOTEL' };
export const hangStep = (i) => (ENGLISH[i] ? 530 : 600), BULBS = new Set([5, 9, 13]); // hangStep: how much of the 640 the big letters have

function drawLit(BOARDS, rngOf) {
  return (c) => {
    const r = rngOf(4242), R = (a, b) => a + (b - a) * r();
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; c.shadowBlur = 0;
    c.fillStyle = '#000'; c.fillRect(0, 0, S, S); c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    const cell = ([x, y, w, h], W, H, f) => { c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.translate(x, y); c.scale(w / W, h / H); f(W, H); c.restore(); };
    const grad = (x0, y0, x1, y1, stops) => { const g = c.createLinearGradient(x0, y0, x1, y1); for (const [t, v] of stops) g.addColorStop(t, v); return g; };
    const glow = (x, y, q, stops) => { const g = c.createRadialGradient(x, y, 0, x, y, q); for (const [t, v] of stops) g.addColorStop(t, v); return g; };
    const drips = (w, h, n, a, col = '30,18,8') => { for (let k = 0; k < n; k++) { const l = h * (0.1 + r() * r() * 0.8), x = r() * w; c.fillStyle = grad(0, 0, 0, l, [[0, `rgba(${col},${R(0.05, a)})`], [1, `rgba(${col},0)`]]); c.fillRect(x, 0, R(1.5, 9), l); } };
    // bent glass round the edge of each letter: its colour on the board, the glass, the white gas along the middle
    const tubes = (ch, x, y, px, col) => {
      c.font = `700 ${px}px ${CJK}`; c.save(); c.fillStyle = col; c.shadowColor = col;
      for (const [b, a] of [[px * 0.5, 0.35], [px * 0.2, 0.45]]) { c.shadowBlur = b; c.globalAlpha = a; c.fillText(ch, x, y); }
      c.shadowBlur = 0; c.globalAlpha = 1; c.fillText(ch, x, y); c.globalAlpha = 0.62; c.fillStyle = '#fff6ec'; c.fillText(ch, x, y); c.globalAlpha = 1; c.strokeStyle = col; c.lineWidth = px * 0.022; c.strokeText(ch, x, y); c.restore(); };
    [...BOARDS.map(([name, sub, bg, ink], i) => [name, sub, bg, ink, i]), ...SECOND.map(([q, name, sub]) => [name, sub, BOARDS[q][2], BOARDS[q][3], q])].forEach(([name, sub, bg, ink, trade], i) => {
      const [kind, ground, inkL] = STYLE[trade], along = (w, k) => w * (0.12 + 0.76 * (k / (name.length - 1)));
      cell(LIT.board(i), 1024, 128, (w, h) => {
        if (kind === 'neon') {
          c.fillStyle = ground; c.fillRect(0, 0, w, h); c.fillStyle = grad(0, 0, 0, h, [[0, 'rgba(0,0,0,0.75)'], [0.5, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,0.75)']]); c.fillRect(0, 0, w, h);
          c.save(); c.strokeStyle = inkL; c.shadowColor = inkL; c.shadowBlur = 18; c.lineWidth = 4; c.strokeRect(12, 11, w - 24, h - 22); c.shadowBlur = 0; c.strokeStyle = 'rgba(255,248,238,0.8)'; c.lineWidth = 1.4; c.strokeRect(12, 11, w - 24, h - 22); c.restore();
          [...name].forEach((ch, k) => tubes(ch, along(w, k), h * 0.51, 78, inkL));
        } else {
          c.fillStyle = ground; c.fillRect(0, 0, w, h); c.strokeStyle = inkL; c.lineWidth = 3; c.strokeRect(9, 9, w - 18, h - 18);
          c.fillStyle = inkL; c.font = `700 76px ${CJK}`; [...name].forEach((ch, k) => c.fillText(ch, along(w, k), h * 0.42)); c.font = '700 21px Georgia,serif'; c.fillText(sub.split('').join(' '), w / 2, h * 0.83);
          // plastic lit from behind by a row of tubes: brighter along them, darker at the joints and rims, one a little tired
          c.globalCompositeOperation = 'multiply'; c.fillStyle = grad(0, 0, 0, h, [[0, '#a8a8a8'], [0.1, '#e8e8e8'], [0.3, '#fff'], [0.72, '#fff'], [0.92, '#e2e2e2'], [1, '#9c9c9c']]); c.fillRect(0, 0, w, h);
          for (let k = 0; k <= 4; k++) { const q = (w * k) / 4; c.fillStyle = grad(q - 40, 0, q + 40, 0, [[0, '#fff'], [0.5, k % 4 ? '#d2cec6' : '#8c8880'], [1, '#fff']]); c.fillRect(q - 40, 0, 80, h); }
          if (i % 3 === 1) { const q = (w * (0.5 + Math.floor(r() * 4))) / 4; c.fillStyle = grad(q - w / 8, 0, q + w / 8, 0, [[0, '#fff'], [0.25, '#b9b2a6'], [0.75, '#b0a89c'], [1, '#fff']]); c.fillRect(q - w / 8, 0, w / 4, h); }
          c.globalCompositeOperation = 'source-over'; drips(w, h, 34, 0.24);
          for (let k = 0; k < 10; k++) { const x = r() * w, q = R(8, 30); c.save(); c.translate(x, h); c.scale(1.8, 0.6); c.fillStyle = glow(0, 0, q, [[0, 'rgba(24,16,8,0.45)'], [1, 'rgba(24,16,8,0)']]); c.fillRect(-q, -q, 2 * q, q); c.restore(); }
        }
      });
      cell(LIT.painted(i), 1024, 128, (w, h) => { // enamel or carved board, old: for a sign that is not lit from inside
        c.fillStyle = bg; c.fillRect(0, 0, w, h); c.strokeStyle = ink; c.lineWidth = 4; c.strokeRect(10, 10, w - 20, h - 20); c.fillStyle = ink; c.font = `700 80px ${CJK}`; [...name].forEach((ch, k) => c.fillText(ch, along(w, k), h * 0.43)); c.font = '700 24px Georgia,serif'; c.fillText(sub.split('').join(' '), w / 2, h * 0.84);
        drips(w, h, 60, 0.42); for (let k = 0; k < 22; k++) { c.fillStyle = `rgba(${r() < 0.5 ? '120,100,70' : '20,12,6'},${R(0.1, 0.4)})`; c.beginPath(); c.ellipse(r() * w, r() < 0.5 ? R(0, 12) : h - R(0, 12), R(3, 20), R(2, 7), 0, 0, 7); c.fill(); }
      });
    });
    HANG.forEach(([text, col, mid, rim], i) => cell(LIT.blade(i), 160, 640, (w, h) => {
      const english = () => (ENGLISH[i] ?? '').split('|').forEach((s, k, a) => { c.save(); c.font = '700 25px Georgia,serif'; c.fillStyle = mid ? '#ffeeda' : '#eafff4'; if (mid) { c.shadowColor = col; c.shadowBlur = 7; } c.fillText(s, w / 2, 582 + (k - (a.length - 1) / 2) * 27, w - (BULBS.has(i) ? 48 : 34)); c.restore(); });
      const step = hangStep(i) / text.length, px = Math.min(w * 0.76, step * 0.86);
      if (mid) { // sheet metal under the tubes: strongest round the letters, dark at the rim and between the tins
        c.fillStyle = rim; c.fillRect(0, 0, w, h);
        [...text].forEach((_, k) => { const y = 20 + step * (k + 0.5); c.save(); c.translate(w / 2, y); c.scale(1, step / w); c.fillStyle = glow(0, 0, w * 0.72, [[0, mid], [0.55, mid], [1, `${mid}00`]]); c.fillRect(-w / 2, -w * 0.72, w, w * 1.44); c.restore(); });
        c.save(); c.strokeStyle = col; c.shadowColor = col; c.shadowBlur = 10; c.globalAlpha = 0.6; c.lineWidth = 3; if (!BULBS.has(i)) c.strokeRect(6, 6, w - 12, h - 12); c.restore();
        [...text].forEach((ch, k) => { const y = 20 + step * (k + 0.5); c.save(); c.font = `700 ${px}px ${CJK}`; c.fillStyle = c.strokeStyle = c.shadowColor = col; c.globalAlpha = 0.2; c.fillText(ch, w / 2, y); for (const [b, a] of [[px * 0.2, 0.3], [px * 0.07, 0.5]]) { c.shadowBlur = b; c.globalAlpha = a; c.lineWidth = px * 0.03; c.strokeText(ch, w / 2, y); } c.shadowBlur = 0; const pale = parseInt(col.slice(3, 5), 16) > 140; c.globalAlpha = pale ? 0.95 : 0.7; c.lineWidth = px * (pale ? 0.042 : 0.016); c.strokeStyle = pale ? '#f2fff8' : '#ffe2c6'; c.strokeText(ch, w / 2, y); c.restore(); }); english(); // the white gas, for eyes too far off to see the tube
        for (let k = 1; k < 4; k++) { c.fillStyle = 'rgba(0,0,0,0.4)'; c.fillRect(0, (h * k) / 4, w, 2); } drips(w, h, 26, 0.3, '20,6,4');
      } else { // light box
        c.fillStyle = rim; c.fillRect(0, 0, w, h); c.strokeStyle = col; c.lineWidth = 8; c.strokeRect(5, 5, w - 10, h - 10); c.fillStyle = col; if (ENGLISH[i]) c.fillRect(8, 550, w - 16, h - 558); c.font = `700 ${px}px ${CJK}`; [...text].forEach((ch, k) => c.fillText(ch, w / 2, 20 + step * (k + 0.5))); english();
        c.globalCompositeOperation = 'multiply'; c.fillStyle = grad(0, 0, w, 0, [[0, '#9a9a98'], [0.25, '#fff'], [0.75, '#fff'], [1, '#9a9a98']]); c.fillRect(0, 0, w, h); for (let k = 0; k <= 4; k++) { const y = (h * k) / 4; c.fillStyle = grad(0, y - 34, 0, y + 34, [[0, '#fff'], [0.5, '#b4b2aa'], [1, '#fff']]); c.fillRect(0, y - 34, w, 68); }
        c.globalCompositeOperation = 'source-over'; drips(w, h, 22, 0.24);
      }
    }));
    // what a mirror at the back of a barber's sees: the shop turned round, its front window and the wet street behind that
    cell(LIT.mirror, 480, 426, (w, h) => {
      c.fillStyle = grad(0, 0, 0, h, [[0, '#6a6656'], [0.16, '#8a8672'], [0.3, '#6e6b5a'], [0.62, '#4a4a3e'], [1, '#1c1a16']]); c.fillRect(0, 0, w, h);
      for (const [a, b] of [[0, 90], [w, w - 90]]) { c.fillStyle = a ? '#3d3d33' : '#4c4b3e'; c.beginPath(); c.moveTo(a, 0); c.lineTo(b, 66); c.lineTo(b, 330); c.lineTo(a, h); c.fill(); c.fillStyle = '#17352c'; c.beginPath(); c.moveTo(a, 262); c.lineTo(b, 226); c.lineTo(b, 330); c.lineTo(a, h); c.fill(); }
      c.fillStyle = '#17352c'; c.fillRect(90, 226, 300, 104); c.fillStyle = grad(0, 330, 0, h, [[0, '#3a3024'], [1, '#17130e']]); c.beginPath(); c.moveTo(90, 330); c.lineTo(390, 330); c.lineTo(w, h); c.lineTo(0, h); c.fill();
      c.fillStyle = '#04090b'; c.fillRect(116, 92, 250, 212); // the window: night outside
      for (let k = 0; k < 34; k++) { const x = R(124, 358), y = R(110, 262), q = R(4, 15), v = ['255,40,24', '112,172,160', '255,190,110', '186,206,204'][Math.floor(r() * 4)]; c.fillStyle = glow(x, y, q, [[0, `rgba(${v},${R(0.25, 0.65)})`], [0.6, `rgba(${v},0.16)`], [1, `rgba(${v},0)`]]); c.fillRect(x - q, y - q, 2 * q, 2 * q); }
      c.fillStyle = '#33110d'; for (const x of [112, 196, 280, 362]) c.fillRect(x, 88, 8, 220); for (const y of [88, 132, 300]) c.fillRect(112, y, 258, 8);
      c.fillStyle = '#d8cfae'; c.fillRect(412, 128, 26, 40); c.fillStyle = '#8a1c14'; c.fillRect(414, 131, 22, 18); c.fillStyle = '#b9ad8a'; c.fillRect(28, 120, 34, 46); // calendar, licence
      c.save(); c.shadowColor = '#fff2cc'; c.shadowBlur = 26; c.fillStyle = '#fffbe8'; c.save(); c.translate(250, 38); c.rotate(-0.05); c.fillRect(-92, -4, 184, 8); c.restore(); c.restore();
      c.fillStyle = grad(0, 0, w, h, [[0, 'rgba(200,220,210,0.10)'], [0.4, 'rgba(200,220,210,0)'], [1, 'rgba(200,220,210,0.08)']]); c.fillRect(0, 0, w, h); // haze of the old silver, spots at its edge
      for (let k = 0; k < 90; k++) { const e = Math.floor(r() * 4), d = r() * r() * 26, x = e < 2 ? (e ? w - d : d) : r() * w, y = e < 2 ? r() * h : e === 2 ? d : h - d; c.fillStyle = `rgba(14,10,6,${R(0.3, 0.8)})`; c.beginPath(); c.ellipse(x, y, R(1, 6), R(1, 5), 0, 0, 7); c.fill(); }
    });
    // pictures for the walls: two haircuts, a harbour view, a lady with a parasol, a peony, a boxer's bill
    for (let i = 0; i < 6; i++) cell(LIT.picture(i), 160, 213, (w, h) => {
      c.fillStyle = ['#cfc6a6', '#a9bcb2', '#c9a878', '#b8483a', '#d8d0b4', '#d6b45a'][i]; c.fillRect(0, 0, w, h);
      if (i < 2) { for (let k = 0; k < 4; k++) { const x = 42 + (k % 2) * 76, y = 54 + Math.floor(k / 2) * 92; c.fillStyle = '#7c6450'; c.beginPath(); c.ellipse(x, y + 44, 28, 14, 0, 3.14, 6.29); c.fill(); c.fillStyle = '#c49a78'; c.fillRect(x - 6, y + 16, 12, 16); c.beginPath(); c.ellipse(x, y + 4, 16, 21, 0, 0, 7); c.fill(); c.fillStyle = '#17120f'; c.beginPath(); c.ellipse(x + (k - 1.5) * 2, y - 9, 18 + k, 13 + (k % 3) * 2, (k - 1.5) * 0.14, 3.0, 6.5); c.fill(); c.fillRect(x - 17, y - 8, 4, 12); c.fillRect(x + 13, y - 8, 4, 12); } c.fillStyle = '#8a1c14'; c.fillRect(0, h - 18, w, 18); }
      else if (i === 2) { c.fillStyle = grad(0, 0, 0, h * 0.6, [[0, '#d88a48'], [1, '#f0d090']]); c.fillRect(8, 8, w - 16, h * 0.55); c.fillStyle = '#4c6a70'; c.beginPath(); c.moveTo(8, 100); c.lineTo(46, 62); c.lineTo(80, 88); c.lineTo(116, 54); c.lineTo(w - 8, 96); c.lineTo(w - 8, 124); c.lineTo(8, 124); c.fill(); c.fillStyle = '#2f5a60'; c.fillRect(8, 104, w - 16, 26); c.fillStyle = '#7a2c1c'; c.beginPath(); c.moveTo(66, 112); c.lineTo(72, 74); c.lineTo(98, 106); c.fill(); c.fillStyle = '#efe4c8'; c.fillRect(8, 138, w - 16, 68); c.fillStyle = '#a02018'; for (let k = 0; k < 28; k++) c.fillRect(16 + (k % 7) * 19, 148 + Math.floor(k / 7) * 14, 9, 7); }
      else if (i === 3) { c.fillStyle = '#e8c890'; c.beginPath(); c.arc(w / 2, 78, 58, 0, 7); c.fill(); c.fillStyle = '#1d5a50'; c.beginPath(); c.moveTo(62, 106); c.quadraticCurveTo(80, 96, 98, 106); c.lineTo(112, 200); c.lineTo(48, 200); c.fill(); c.fillStyle = '#e8c4a0'; c.beginPath(); c.ellipse(80, 78, 15, 19, 0, 0, 7); c.fill(); c.fillRect(74, 92, 12, 14); c.fillStyle = '#17100d'; c.beginPath(); c.ellipse(80, 66, 21, 16, 0, 3.0, 6.4); c.fill(); c.fillStyle = '#f0e0b8'; c.beginPath(); c.arc(112, 52, 38, 3.3, 6.1); c.fill(); }
      else if (i === 4) { c.fillStyle = '#39503a'; c.fillRect(78, 96, 5, 90); for (let k = 0; k < 26; k++) { const a = k * 2.4, q = 5 + k * 1.7; c.fillStyle = ['#b83a40', '#d8626a', '#9a2430'][k % 3]; c.beginPath(); c.ellipse(80 + Math.cos(a) * q, 78 + Math.sin(a) * q * 0.8, 15, 11, a, 0, 7); c.fill(); } }
      else { c.fillStyle = '#a81c12'; c.fillRect(0, 0, w, 46); c.fillRect(0, h - 40, w, 40); c.fillStyle = '#fbe7b0'; c.font = `700 32px ${CJK}`; c.fillText('大平賣', w / 2, 24); c.fillStyle = '#8a1c14'; c.font = `700 48px ${CJK}`; c.fillText('理髮', w / 2, 108); c.fillStyle = '#2a2018'; for (let k = 0; k < 4; k++) c.fillRect(24, 140 + k * 8, 112 - k * 12, 3); }
      c.strokeStyle = 'rgba(245,238,214,0.8)'; c.lineWidth = 6; c.strokeRect(3, 3, w - 6, h - 6); c.globalCompositeOperation = 'multiply'; c.fillStyle = ['#d8caa0', '#c8c4a4', '#e0cfa4'][i % 3]; c.fillRect(0, 0, w, h); c.globalCompositeOperation = 'source-over'; drips(w, h, 10, 0.2);
    });
    for (let i = 0; i < 4; i++) cell(LIT.notice(i), 250, 204, (w, h) => { // price list of the barber, licence, a row of combs' card, rates
      c.fillStyle = ['#efe6ca', '#dfe2cc', '#8a1a12', '#1d4a3c'][i]; c.fillRect(0, 0, w, h); const ink = i < 2 ? '#8a1c14' : '#f2e2b4'; c.strokeStyle = ink; c.lineWidth = 4; c.strokeRect(8, 8, w - 16, h - 16); c.fillStyle = ink; c.font = `700 40px ${CJK}`; c.fillText(['新華理髮', '永安', '理髮', '修理'][i], w / 2, 40);
      for (let k = 0; k < 5; k++) { const y = 80 + k * 24; c.font = `700 18px ${CJK}`; if (i !== 1) { c.fillText(['理髮', '香茶', '染', '修', '大'][k], 60, y); c.font = '700 20px Georgia,serif'; c.fillText(`$${1 + ((k * 3 + i) % 7)}.${k % 2 ? 5 : 0}0`, w - 58, y); } else c.fillRect(30, y - 4, w - 60 - (k % 3) * 30, 3); }
      drips(w, h, 14, 0.2); });
  };
}
// left: light that falls off from the middle. right: what the street lays on a pane of glass, lamps and signs drawn long by the dirt.
function drawGlow(rngOf) {
  return (c) => {
    const im = c.createImageData(256, 256); for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) { const q = Math.hypot(x - 127.5, y - 127.5) / 126, v = q < 1 ? (1 - q * q) ** 2 / (1 + (q / 0.42) ** 1.5) : 0, i = (y * 256 + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = 255 * Math.pow(v, 0.4545); im.data[i + 3] = 255; }
    c.putImageData(im, 0, 0);
    const r = rngOf(77), R = (a, b) => a + (b - a) * r(); c.save(); c.beginPath(); c.rect(257, 0, 255, 256); c.clip();
    c.fillStyle = '#0c1518'; c.fillRect(256, 0, 256, 256); const g = c.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, 'rgba(90,120,135,0.55)'); g.addColorStop(0.35, 'rgba(40,56,64,0.3)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(256, 0, 256, 256);
    c.fillStyle = '#05090b'; for (let k = 0; k < 6; k++) c.fillRect(256 + k * 44, R(34, 92), R(30, 46), 256);
    c.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 26; k++) { const x = R(262, 506), y = R(60, 190), w = R(3, 13), h = w * R(1.4, 5), v = ['255,44,26', '96,168,158', '255,186,104', '176,206,204', '255,186,104'][Math.floor(r() * 5)]; c.save(); c.translate(x, y); c.scale(1, h / w); const q = c.createRadialGradient(0, 0, 0, 0, 0, w); q.addColorStop(0, `rgba(${v},${R(0.22, 0.6)})`); q.addColorStop(1, `rgba(${v},0)`); c.fillStyle = q; c.fillRect(-w, -w, 2 * w, 2 * w); c.restore(); }
    for (let k = 0; k < 9; k++) { const x = R(240, 500); c.fillStyle = `rgba(170,200,205,${R(0.05, 0.14)})`; c.beginPath(); c.moveTo(x, 0); c.lineTo(x + R(8, 30), 0); c.lineTo(x + R(-30, 0), 256); c.lineTo(x - R(30, 50), 256); c.fill(); }
    c.restore();
  };
}
const uvs = ([x, y, w, h], W = S, H = S, pad = 1.5) => { const a = (x + pad) / W, b = (x + w - pad) / W, t = 1 - (y + pad) / H, d = 1 - (y + h - pad) / H; return [[a, d], [b, d], [b, t], [a, t]]; };
function picture(THREE, w, h, draw, sharp) {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const t = new THREE.CanvasTexture(cv), paint = () => { draw(cv.getContext('2d')); t.needsUpdate = true; };
  t.colorSpace = THREE.SRGBColorSpace; if (sharp) t.anisotropy = 16; paint(); if (sharp && !signFont.in) signFont.ready?.then(() => signFont.in && paint()); return t;
}

export function litSigns(THREE, { W, M, rngOf, BOARDS }) {
  const { C, quad, box, tube, lathe } = W, lamps = [];
  M.lit = new THREE.MeshBasicMaterial({ name: 'fk.lit', color: 0xffffff, vertexColors: true, side: THREE.DoubleSide, map: picture(THREE, S, S, drawLit(BOARDS, rngOf), true) });
  M.wash = new THREE.MeshBasicMaterial({ name: 'fk.wash', color: 0xffffff, vertexColors: true, side: THREE.DoubleSide, map: picture(THREE, G, G / 2, drawGlow(rngOf)), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const GLOW = [[0, 0], [0.5, 0], [0.5, 1], [0, 1]], hash = (a, b = 0) => { const { x, z, nx } = W.getFrame(), v = Math.sin((x + a * 1.7) * 127.1 + (z + b) * 311.7 + nx * 41.3) * 43758.5453; return v - Math.floor(v); };
  // one soft card: middle p, half its sides as vectors
  const card = (p, a, b, col) => { const P = (s, t) => [0, 1, 2].map((k) => p[k] + s * a[k] + t * b[k]); quad(M.wash, P(-1, -1), P(1, -1), P(1, 1), P(-1, 1), col, { uv: GLOW }); };
  // light round a w x h sign: full at its rim, gone m metres out. a, b: the sign's own directions; the middle is left out
  function halo(p, a, b, w, h, m, col) {
    const X = [-w / 2 - m, -w / 2 + m * 0.02, w / 2 - m * 0.02, w / 2 + m], Y = [-h / 2 - m, -h / 2 + m * 0.02, h / 2 - m * 0.02, h / 2 + m], U = [0, 0.25, 0.25, 0.5], V = [0, 0.5, 0.5, 1];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { if (i === 1 && j === 1) continue; const P = (s, t) => [0, 1, 2].map((k) => p[k] + X[s] * a[k] + Y[t] * b[k]); quad(M.wash, P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1), col, { uv: [[U[i], V[j]], [U[i + 1], V[j]], [U[i + 1], V[j + 1]], [U[i], V[j + 1]]] }); }
  }
  const scale = (c, k) => c.map((v) => v * k);
  const throws = (i) => { const [kind, g, ink] = STYLE[i]; return kind === 'box' ? WHITE : kind === 'red' ? [1, 0.1, 0.05] : C(ink); };
  const lamp = (u, y, d, n, t, e, r) => { const { x, z, nx, nz } = W.getFrame(), at = (a, b) => [a * nz + b * nx, -a * nx + b * nz], p = at(u, d), q = at(...n), s = at(...t); lamps.push({ p: [x + p[0], y, z + p[1]], n: [q[0], 0, q[1]], r, t: s, e }); };

  // the board over a shop: q which name, lit from inside or by two lamps on arms
  function board(q, u, y, d, w, h, t, lit) {
    const f = d + t / 2 + 0.004, a = w / 2 - 0.035, b = h / 2 - 0.035, P = [[u - a, y - b, f], [u + a, y - b, f], [u + a, y + b, f], [u - a, y + b, f]];
    box(M.metal, u, y, d, w, h, t, lit ? C('#454a48') : C('#2a2a28'), { ch: 0.02, back: true });
    if (lit) {
      const other = SECOND.findIndex(([b]) => b === q), n = other >= 0 && hash(u, 9) < 0.5 ? BOARDS.length + other : q; // n: which name is on it
      const [kind] = STYLE[q], c = throws(q), hot = hash(u, 1) > 0.6, k = hot ? 1.25 : 0.62 + 0.3 * hash(u, 1), v = (kind === 'box' ? (WALKING ? 0.9 : 2.15) : kind === 'red' ? 1.75 : 1.7) * k; // two in five nearly white hot, the others quieter
      quad(M.lit, ...P, [v, v, v], { uv: uvs(LIT.board(n)) });
      halo([u, y, f - 0.02], [1, 0, 0], [0, 1, 0], w, h, 0.17, scale(c, k * (kind === 'box' ? (WALKING ? 0.07 : 0.12) : 0.24))); halo([u, y, f - 0.03], [1, 0, 0], [0, 1, 0], w, h, 0.62 + (hot ? 0.4 : 0), scale(c, k * (kind === 'box' ? 0.028 : 0.04))); card([u, y + 0.5, 0.035], [w * 0.75, 0, 0], [0, 1.9, 0], scale(c, k * (kind === 'box' ? 0.05 : 0.085))); card([u, 0.172, 1.5], [w * 0.7, 0, 0], [0, 0, -1.5], scale(c, k * (kind === 'box' ? 0.055 : 0.065))); // close about the sign, faint further out, its colour on the wall over it and on the pavement
      lamp(u, y, f + 0.05, [0, 1], [w * 0.36, 0], scale(c, k * w * h * (kind === 'box' ? 1.5 : 3)), 0.32);
    } else {
      const other = SECOND.findIndex(([b]) => b === q), n = other >= 0 && hash(u, 9) < 0.5 ? BOARDS.length + other : q;
      const L = [-0.28, 0.28].map((s) => u + w * s), sh = (x, v) => { let k = 0.05; for (const l of L) k += 0.16 / (((x - l) / 0.7) ** 2 + ((y + 0.42 - v) / 0.5) ** 2 + 0.12); return [k, k * 0.74, k * 0.46]; };
      quad(M.lit, ...P, [1, 1, 1], { uv: uvs(LIT.painted(n)), sh, div: [10, 3] });
      for (const x of L) { tube(M.metal, [[x, y + 0.3, 0.12], [x, y + 0.52, 0.35], [x, y + 0.48, 0.62]], 0.012, 4, C('#2a2a28')); lathe(M.metal, x, y + 0.38, 0.64, [[0.085, 0], [0.05, 0.08], [0.02, 0.11]], 8, C('#23382e')); lathe(M.lamp, x, y + 0.385, 0.64, [[0.001, -0.015], [0.05, 0]], 8, [1.8, 1.25, 0.65]); }
      lamp(u, y + 0.3, 0.64, [0, 1], [w * 0.28, 0], [0.9, 0.62, 0.32], 0.12);
    }
  }
  // face of a hanging sign: picture, and the light it gives. x: +1 or -1, the side it looks to
  // Teal, cyan and amber tubes are far brighter to the eye than red ones: at the same strength their large signs burnt into a solid bar with no characters.
  function dim(i) { const [r, g, b] = C(HANG[i][1]); return HANG[i][2] ? Math.max(0.4, Math.min(1, 0.22 / (0.2126 * r + 0.7152 * g + 0.0722 * b))) : 1; }
  function blade(i, u, y, d0, d1, h, big) {
    const [, col, mid] = HANG[i], c = mid ? scale(C(col), dim(i)) : WHITE, w = d1 - d0, m = big ? 2.5 : mid ? 0.95 : 0.7, k = big ? 1 : 0.8, at = [u, y, (d0 + d1) / 2], Z = [0, 0, 1], Y = [0, 1, 0];
    halo(at, Z, Y, w, h, big ? 0.36 : 0.2, scale(c, big ? (mid ? 0.12 : 0.07) : mid ? 0.24 : 0.11)); halo(at, Z, Y, w, h, m, scale(c, k * (big ? (mid ? 0.04 : 0.02) : mid ? 0.034 : 0.022))); // in its own plane, seen from both sides
    if (big) { halo(at, Z, Y, w, h, 1.0, scale(c, mid ? 0.055 : 0.028)); card([u, y, 0.03], [3.6, 0, 0], [0, h * 0.6 + 1.7, 0], scale(c, mid ? 0.15 : 0.07));} // on the wall over three storeys; the pavement under it mirrors it already (actors/wet-ground-walk.js), and a card there on top of a shop's own burnt it white
    else card([u, y, 0.03], [mid ? 2.0 : 1.5, 0, 0], [0, h * 0.62 + 0.9, 0], scale(c, mid ? 0.075 : 0.045));
    const from = lamps.length; for (const s of [-1, 1]) lamp(u + s * 0.12, y, (d0 + d1) / 2, [s, 0], [0, w * 0.4], scale(c, k * w * h * (mid ? 3 : 1.6)), Math.min(big ? 1.5 : 0.8, 0.3 * h));
    if (big) { const { p: [x, , z] } = lamps[from], g = mid ? 30 : 20; lamps[from].air = [x, y - h / 2 + w / 2, z, x, y + h / 2 - w / 2, z, ...c.map((v) => v * g)]; } // its glow in the wet air, for actors/rain-fall.js
  }
  // the light a large sign lays on the underside of the balcony beside it (s: which side), strongest next to the sign
  function under(u, s, y, bw, i) { const [, col, mid] = HANG[i], c = scale(mid ? C(col) : WHITE, mid ? 0.17 : 0.09), e = u + s * bw * 0.95; quad(M.wash, [u, y, 0], [e, y, 0], [e, y, 1.5], [u, y, 1.5], c, { uv: [[0.25, 0.1], [0.5, 0.1], [0.5, 0.95], [0.25, 0.95]] }); }
  function flank(u, y0, y1, i) { const [, col, mid] = HANG[i]; quad(M.wash, [u, y0, 0.02], [u, y0, 0.82], [u, y1, 0.82], [u, y1, 0.02], scale(mid ? C(col) : WHITE, mid ? 0.3 : 0.14), { uv: [[0.1, 0.36], [0.24, 0.36], [0.24, 0.64], [0.1, 0.64]] }); }
  const bigNear = (x, z, nx, d) => BIG.find(([a, b]) => Math.abs(b - z) < 0.5 && Math.abs(nx) < 0.5 && Math.abs(a - x) < d), bigAt = (x, z, nx) => bigNear(x, z, nx, 1.5)?.[2];
  // What hangs at a place of the wall: a very large sign, a quieter and smaller one, or nothing, because a large one is close by.
  function order(x, z, nx, i, y, w, h, roof) {
    const B = bigNear(x, z, nx, 1.5);
    if (B) { const foot = B[4] ?? 4.2, H = Math.min(B[3], roof - foot - 0.3), W1 = Math.min(1.6, H * 0.245); return { i: B[2], h: H, w: W1, y: foot + H / 2, big: true }; }
    if (bigNear(x, z, nx, h < 2 ? 4 : 8)) return null;
    return h > 3 ? { i, y: y - h * 0.12, w: w * 0.78, h: h * 0.76 } : { i, y, w, h };
  }
  const bladeUV = (i) => uvs(LIT.blade(i), S, S, 1), bladeTone = (i, big) => (HANG[i][2] ? (big ? 1.7 * dim(i) : 0.95) : big ? 2.7 : 1.15);
  // the street on a pane between a and b (u, d), from y0 to y1
  function pane(a, b, y0, y1, k = 0.16) { const s = hash(a[0], y0) * 0.24, t = Math.min(0.26, Math.abs(b[0] - a[0]) * 0.12 + 0.05), U = 0.505 + s, V = [0.02 + (y0 - 0.16) / 3, 0.02 + (y1 - 0.16) / 3]; quad(M.wash, [a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], [k, k, k], { uv: [[U, V[0]], [U + t, V[0]], [U + t, V[1]], [U, V[1]]] }); }
  const crowds = (u) => { const { x, z, nx, nz } = W.getFrame(), X = x + u * nz, Z = z - u * nx; return Math.abs(nx) < 0.5 && BIG.some(([a, b]) => Math.abs(b - Z) < 1.8 && Math.abs(a - X) < 6.5); }; // also from a balcony that stands out from the wall, and some way along it: one looks at a sign from the side
  return { crowds, board, blade, under, flank, order, bigAt, bladeUV, bladeTone, card, halo, pane, hash, lamps, uvs };
}
