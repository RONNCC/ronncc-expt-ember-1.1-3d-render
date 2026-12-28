// The page as a visitor meets it: starts, takes real key presses and mouse drags, runs its own frames, and reports speed.
// Usage: node qa/walk-keys.mjs [--file walk.html] [--out out/keys]     Fails if the page has errors or the walker does not move.
import fs from 'node:fs';
import path from 'node:path';
import { openWalk } from './walk-browser.mjs';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const out = arg('out', 'out/keys'), problems = [];
fs.mkdirSync(out, { recursive: true });
const { page, close, errors } = await openWalk({ res: '640x360', auto: true, file: arg('file', null) });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const state = () => page.evaluate(() => ({ feet: window.__walk.feet, yaw: window.__walk.yaw, area: window.__walk.area(), t: window.__reader.t }));
const want = (ok, what) => { console.log(ok ? 'ok  ' : 'FAIL', what); if (!ok) problems.push(what); };
await page.screenshot({ path: path.join(out, 'start.jpg'), type: 'jpeg', quality: 85 });
await page.mouse.click(320, 200);
await wait(1500);
const a = await state();
await page.keyboard.down('KeyW'); await wait(9000); await page.keyboard.up('KeyW');
const b = await state(); want(Math.hypot(b.feet[0] - a.feet[0], b.feet[2] - a.feet[2]) > 0.4, `W walks (${Math.hypot(b.feet[0] - a.feet[0], b.feet[2] - a.feet[2]).toFixed(1)} m)`);
await page.keyboard.down('ArrowLeft'); await wait(4000); await page.keyboard.up('ArrowLeft');
const c = await state(); want(c.yaw - b.yaw > 0.1, 'the left arrow turns');
await page.mouse.move(320, 180); await page.mouse.down(); await page.mouse.move(420, 180, { steps: 5 }); await page.mouse.up(); await wait(300);
const d = await state(); want(Math.abs(d.yaw - c.yaw) > 0.05, 'the mouse looks round');
for (const [k, area] of [['3', 'The harbour front'], ['6', 'The tram street'], ['7', 'The night market'], ['8', 'The harbour front']]) {
  await page.keyboard.press(k); await wait(2500); const s = await state(); want(s.area === area, `${k} jumps to ${area} (${s.area})`);
}
want((await state()).t > a.t, 'time goes on');
const sound = () => page.evaluate(() => ({ state: window.__sound.state, on: window.__sound.on, awake: window.__sound.awake, loaded: window.__sound.loaded, broken: window.__sound.broken, buttons: document.querySelectorAll('button[data-sound]').length, pressed: document.querySelector('#fly button[data-sound]')?.getAttribute('aria-pressed') }));
let n = await sound(); want(n.buttons === 2 && n.state === 'none' && !n.on, `a Sound button on the start card and in the bar, nothing made yet (${JSON.stringify(n)})`);
await page.keyboard.press('m'); for (let i = 0; i < 200 && !(n = await sound()).loaded; i++) await wait(500);
want(n.on && n.awake && !n.broken && n.loaded && n.state === 'running' && n.pressed === 'true', `M switches the sound on (${JSON.stringify(n)})`);
const heard = await page.evaluate(() => window.__sound.ear.slots.filter((s) => s.gain > 0.01).map((s) => s.kind)); want(heard.includes('rain'), `the rain is heard (${heard.join(' ')})`);
const level = await page.evaluate(async () => { // three seconds of what goes to the loudspeaker, before the ceiling
  const { master } = window.__sound.graph, a = master.context.createAnalyser(), b = new Float32Array(a.fftSize = 8192); master.connect(a); let peak = 0, sum = 0, n = 0;
  for (let i = 0; i < 15; i++) { await new Promise((r) => setTimeout(r, 200)); a.getFloatTimeDomainData(b); for (const v of b) { peak = Math.max(peak, Math.abs(v)); sum += v * v; n++; } } master.disconnect(a); return { peak, db: 10 * Math.log10(sum / n + 1e-12) };
});
want(level.db > -50 && level.peak < 0.9, `it is quiet, not silent (mean ${level.db.toFixed(1)} dB, peak ${level.peak.toFixed(2)})`);
await page.evaluate(() => document.querySelector('#fly button[data-sound]').click()); await wait(3000); n = await sound(); want(!n.on && n.state === 'suspended', `the button switches it off (${n.state})`);
await page.screenshot({ path: path.join(out, 'market.jpg'), type: 'jpeg', quality: 85 });
const ms = await page.evaluate(() => { // processor time of one frame without the picture itself (SwiftShader's drawing says nothing about a real card)
  const r = window.__renderer, draw = r.render; let n = 0; r.render = () => { n++; }; let t = window.__reader.t; const t0 = performance.now();
  for (let i = 0; i < 60; i++) window.__setTime(t += 1 / 60);
  r.render = draw; return (performance.now() - t0) / 60;
});
console.log(`processor time per frame, without drawing: ${ms.toFixed(1)} ms`);
want(ms < 40, 'a frame is worked out in time');
await close();
if (errors.length) problems.push(...errors);
if (problems.length) { console.log('PROBLEMS\n' + problems.join('\n')); process.exitCode = 1; }
