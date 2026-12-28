// "Look around" (fly-page.js) as a visitor meets it: real clicks, drags and wheel, then a picture of each view of the bar.
// Usage: node qa/fly-look.mjs [--file walk.html] [--out out/fly] [--part keys|views]     Fails on page errors or when a control does nothing.
import fs from 'node:fs';
import path from 'node:path';
import { openWalk } from './walk-browser.mjs';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const out = arg('out', 'out/fly'), part = arg('part', 'keys'), file = arg('file', null), problems = [];
fs.mkdirSync(out, { recursive: true });
const want = (ok, what) => { console.log(ok ? 'ok  ' : 'FAIL', what); if (!ok) problems.push(what); };
const auto = part === 'keys', { page, close, errors } = await openWalk({ res: auto ? '800x450' : '1280x720', auto, file, query: auto ? 'scale=0.6' : '' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, s = 20) => { for (let n = 0; n < s * 2; n++) { if (await f()) return true; await wait(500); } return false; }; // a frame takes a second or more without a graphics card
const state = () => page.evaluate(() => ({ pos: window.__camera.position.toArray(), yaw: window.__fly.fly.yaw, active: window.__fly.active, film: window.__fly.fly.film, fov: window.__camera.fov, t: window.__reader.t, moving: window.__fly.fly.moving }));
const far = (a, b) => Math.hypot(...a.pos.map((v, k) => v - b.pos[k]));
const press = (text) => page.evaluate((text) => { const b = [...document.querySelectorAll('#fly button, #start button')].find((b) => b.textContent === text); if (!b) throw new Error(`no button ${text}`); const r = b.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, text);
const click = async (text) => { const [x, y] = await press(text); await page.mouse.click(x, y); };
const shoot = (name) => page.screenshot({ path: path.join(out, `${name}.jpg`), type: 'jpeg', quality: 86 });

if (part === 'keys') {
  await shoot('start');
  await click('Look around from above'); await wait(2500);
  const a = await state(); want(a.active && a.pos[1] > 30, `starts above the district (${a.pos.map((v) => v.toFixed(0))})`);
  await page.mouse.move(400, 200); await page.mouse.down(); await page.mouse.move(520, 220, { steps: 6 }); await page.mouse.up(); await wait(1200);
  const b = await state(); want(far(a, b) > 3 && Math.abs(b.yaw - a.yaw) > 0.2, `dragging turns round the world (${far(a, b).toFixed(0)} m)`);
  await page.mouse.move(420, 230); for (let i = 0; i < 6; i++) { await page.mouse.wheel({ deltaY: -120 }); await wait(150); } await wait(2500);
  const c = await state(); want(far(b, c) > 15, `the wheel zooms in (${far(b, c).toFixed(0)} m)`);
  await page.mouse.click(420, 240, { count: 2 }); await until(async () => { const s = await state(); return far(c, s) > 0.3 && !s.moving; });
  const d = await state(); want(far(c, d) > 1, `a double click goes there (${far(c, d).toFixed(0)} m)`);
  await page.keyboard.down('KeyE'); let e; for (let n = 0; n < 20; n++) { await wait(1000); e = await state(); if (e.pos[1] - d.pos[1] > 1) break; } await page.keyboard.up('KeyE'); await wait(800);
  want(e.pos[1] - d.pos[1] > 1, `E rises (${(e.pos[1] - d.pos[1]).toFixed(1)} m)`);
  await click('Stop time'); await wait(1000); const p = await state(); await wait(1500); want((await state()).t === p.t, 'time stops'); await click('Stop time'); want(await until(async () => (await state()).t > p.t), 'and goes on');
  await click('Tram'); await wait(4000); const f = await state(); want(f.film === 'opening_tram', 'the tram camera runs');
  await page.mouse.move(400, 200); await page.mouse.down(); await page.mouse.move(440, 200, { steps: 3 }); await page.mouse.up(); want(await until(async () => (await state()).film === null), 'and lets go when dragged');
  await page.keyboard.press('KeyF'); await wait(1500); const g = await page.evaluate(() => ({ active: window.__fly.active, feet: window.__walk.feet, eye: window.__camera.position.y })); want(!g.active && g.eye < 3, `F stands on the street (${g.feet.map((v) => v.toFixed(1))})`);
  await page.keyboard.press('Digit3'); want(await until(() => page.evaluate(() => window.__walk.area() === 'The harbour front')), 'number keys still jump on foot');
  await click('Look around'); await wait(1000); want((await state()).active, 'the bar goes back to looking round');
  want(!(await page.evaluate(() => performance.getEntriesByType('resource').some((r) => /^http/.test(r.name)))), 'nothing is fetched from the network');
  await shoot('after');
} else {
  await page.evaluate(() => { for (let u = 0; u < 40; u += 0.5) { window.__reader.at(u); window.__fly.time(0.5); } }); // well past the film's 20 s: its cameras must bring their moment back
  const names = await page.evaluate(() => [...document.querySelectorAll('#fly button')].map((b) => (b.parentNode.textContent.startsWith('Film') ? 'Film ' : '') + b.textContent));
  const cost = [];
  for (const [i, n] of names.filter((n) => !/^(Look around|Walk|Stop time|Brighter)$/.test(n)).concat(['Overview', 'Brighter']).entries()) {
    await page.evaluate((n) => { const b = [...document.querySelectorAll('#fly button')].find((b) => (b.parentNode.textContent.startsWith('Film') ? 'Film ' : '') + b.textContent === n); b.click(); }, n);
    await wait(900);
    const r = await page.evaluate(() => { let t; const s = window.__fly.fly.film?.includes('tram') ? 0.012 : 0.1; if (s < 0.1) window.__fly.film.t = 19.45; /* on to frame 592 of the film */ for (let k = 0; k < 24; k++) { t = window.__fly.time(s); window.__fly.tick(0.1); } window.__setTime(t); const i = window.__renderer.info.render, t0 = performance.now(); window.__fly.fly.pick(0, 0); return { calls: i.calls, tris: i.triangles, pick: performance.now() - t0 }; });
    cost.push(r.pick); console.log(n, 'draws', r.calls, 'tris', r.tris, `click ${r.pick.toFixed(0)} ms`);
    await shoot(`${String(i + 1).padStart(2, '0')}-${n.replace(/\W+/g, '-').toLowerCase()}`);
    if (/^Film/.test(n)) console.log('  moment', await page.evaluate(() => { const c = window.__camera, d = c.getWorldDirection(c.position.clone()), f = window.__fly.film, a = window.__reader.at(f.t ?? 0).get('tram0'), n = (v) => v.map((x) => +x.toFixed(2)).join(); return `t ${f.t?.toFixed(2)} eye ${n(c.position.toArray())} to ${n(d.toArray())} fov ${c.fov.toFixed(0)} tram ${n([...(a?.pos ?? []), ...(a?.quat ?? [])])}`; }));
    if (n === 'Film Tram') want(await page.evaluate(() => { let on = false; window.__scene.traverseVisible((o) => { on ||= o.name === 'tram.windowRider'; }); return on; }), "the tram camera sits beside the film's own passenger");
  }
  // As close as a visitor zooms: people, a stall, a shop front, a car, the roofs, the back of a block.
  const CLOSE = { table: [[37, 1.7, 46.3], [40.5, 1, 48.6]], crowd: [[18.5, 1.7, 26.2], [12, 1.35, 30.5]], face: [[14.6, 1.6, 30.4], [12.2, 1.5, 31]], stall: [[46, 1.8, 72.5], [50, 1.1, 75]], shop: [[14, 1.9, 40], [9, 1.7, 45]], car: [[22, 1.5, 33.5], [26, 0.7, 36]], roofs: [[30, 24, 60], [48, 15, 40]], street: [[24.5, 2.2, 24.6], [12, 1.6, 34]], quay: [[20, 1.8, -34], [10, 1.2, -40]],
    lane: [[38, 1.7, 18], [37.4, 1.4, 6]], lane2: [[38.2, 1.9, 2], [37.6, 2.2, 12]], tea: [[45.6, 1.7, -15.6], [50, 1.1, -12.6]], hall: [[-20, 1.8, -33], [-27, 2.2, -42]], tramstop: [[21, 1.7, 66.5], [15.5, 1.3, 63.6]], fruit: [[42, 1.6, 74.4], [45.5, 0.9, 76.8]], fronts: [[-16, 2, 49], [-20, 2.1, 55]], side: [[64, 1.8, 14], [62, 1.8, -2]], deck: [[39, 11, 34], [30, 9, 21]] };
  for (const [n, [pos, look]] of Object.entries(CLOSE)) {
    await page.evaluate(([pos, look]) => { const f = window.__fly; if (f.bright) f.light(false); f.film.t = f.film.shot = null; f.fly.goto(pos, look, { fov: 50 }); for (let k = 0; k < 30; k++) { window.__fly.time(0.1); f.tick(0.1); } window.__setTime(window.__fly.time(0)); }, [pos, look]);
    await wait(900); await shoot(`close-${n}`);
  }
  // Close beside a tram: its lower windows bend the picture behind the water on them.
  await page.evaluate(() => { const f = window.__fly, t = window.__fly.time(0), [x, , z] = window.__reader.at(t).get('tram0').pos; f.fly.goto([x - 1.5, 1.7, z - 4.2], [x, 1.9, z], { fov: 60 }); for (let k = 0; k < 30; k++) f.tick(0.1); window.__setTime(t); });
  await wait(1500); await shoot('close-tram');
  await page.evaluate(() => window.__fly.light(true));
  await page.evaluate(() => { [...document.querySelectorAll('#fly button')].find((b) => b.textContent === 'The plaza' || b.textContent === 'Plaza').click(); for (let k = 0; k < 24; k++) window.__fly.tick(0.1); window.__setTime(window.__fly.time(0)); });
  await shoot('99-plaza-bright');
  want(Math.max(...cost) < 400, 'a click finds its point quickly');
}
want(!(await page.evaluate(() => window.__missing ?? 0)), 'every file is inside');
await close();
if (errors.length) problems.push(...errors);
if (problems.length) { console.log('PROBLEMS\n' + problems.join('\n')); process.exitCode = 1; }
