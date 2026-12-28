// "Look around" on the walk page: a bar with the two ways to move, the places, the film's cameras and brighter light.
// walk-page.js calls installFly once and asks fly.tick(dt) before it moves the walker. Everything it draws, it adds itself.
import { createFly } from './camera/fly-mode.js';
import { PLACES } from './camera/walk-mode.js';
import { groundAt } from './camera/walk.js';
import { loadTape, TapeReader } from './sim/tape.js';
import { CLOSE } from './actors/cloth-wind.js';
import { SHARP } from './walk-lens.js';
import { RIDING } from './actors/rain-glass.js';

export const OVERVIEW = { pos: [-32, 44, 98], target: [26, 4, 14] };
const VIEWS = { crossing: { pos: [28, 4.6, 32], look: [13, 1.2, 31.5] }, teahouse: { pos: [42.4, 1.75, -15.85], look: [49.5, 1.35, -13.9] } }; // places whose spot, seen from higher up, is inside an awning or a roof
const SHOTS = [['opening_harbour', 'Harbour'], ['opening_crossing', 'Crossing'], ['opening_map', 'Map'], ['opening_tram', 'Tram']];
const CSS = `
#fly{position:fixed;left:0;right:0;bottom:0;z-index:2;display:flex;flex-wrap:wrap;gap:6px 18px;align-items:center;justify-content:center;padding:26px 16px 14px;font:13px/1 ui-sans-serif,system-ui,sans-serif;color:#cfcabb;background:linear-gradient(to top,rgba(8,12,15,.82),rgba(8,12,15,0));pointer-events:none;transition:opacity .4s}
#fly.off{opacity:0}#fly.off *{pointer-events:none!important}
#fly div{display:flex;flex-wrap:wrap;gap:4px;align-items:center;justify-content:center}
#fly span{color:#8f9489;margin-right:4px}
#fly button{pointer-events:auto;font:inherit;color:#e6dcc6;background:rgba(28,37,42,.86);border:1px solid rgba(230,220,198,.16);border-radius:6px;padding:8px 11px;cursor:pointer}
#fly button:hover{background:rgba(58,70,74,.95)}#fly button:focus-visible{outline:2px solid #f1c987;outline-offset:1px}
#fly button[aria-pressed=true]{background:#f1c987;color:#141a1d;border-color:#f1c987}
#start .ways{display:flex;gap:10px;flex-wrap:wrap;margin-top:1.4em}
#start .ways button{font:16px/1 ui-sans-serif,system-ui,sans-serif;padding:14px 20px;border-radius:7px;border:1px solid rgba(230,220,198,.3);background:rgba(28,37,42,.8);color:#e6dcc6;cursor:pointer}
#start .ways button:first-child{background:#f1c987;color:#141a1d;border-color:#f1c987}
#start.loading .ways{visibility:hidden}#start:not(.loading) .go{display:none}`;
const HELP = {
  fly: 'Drag to turn, scroll to zoom to what is under the mouse, right-drag to slide<br>Double click to go there. W A S D to fly, E and Q for up and down, Shift for faster<br>F walks from here, L is brighter light, P stops time, M turns the sound on and off, B hides the bar',
};

export function installFly({ THREE, scene, camera, renderer, walk, reader, params, begin, tell, clock }) {
  const dom = renderer.domElement, $ = (id) => document.getElementById(id), help = $('help'), walkHelp = help?.innerHTML;
  const world = () => scene.children.filter((o) => o.isGroup && !/^(weather|pedestrians|locals|ferries|living\.(traffic|signals))$/.test(o.name));
  const fly = createFly({ THREE, camera, dom, roots: world, stage: reader, clock: () => film.t });
  fly.enabled = false;
  // A film camera needs the film's own moment: the crowd on the crossing, the tram before the watch shop. The live world has long
  // moved on, so it steps aside for the recorded one (the tape the film is rendered from) and comes back when that ends.
  const film = { t: null, tape: null, shot: null }, liveAt = reader.at.bind(reader), HOLD = 3; // s a shot is held before it runs again
  const RUN = { opening_tram: [15.5, 20.2] }; // the tram waits before the neon street and pulls off as the shot ends: from there it would drive out of it
  reader.at = (t) => (film.t === null ? liveAt(t) : film.tape.at(t));
  const recorded = async () => { film.tape ??= await Promise.all([fetch('./out/opening20.tape.json').then((r) => r.json()), fetch('./out/opening20.tape.bin').then((r) => r.arrayBuffer())]).then(([m, b]) => new TapeReader(loadTape(m, b))); return film.tape; };
  let ridden = false; // the tram camera sits inside: the film's tram, with its passenger at the window, in place of the walkers' saloon
  const ride = (on) => { if (on === ridden) return; ridden = RIDING.value = on; scene.traverse((o) => o.userData.filmTram?.(on)); };
  const mirror = scene.environmentIntensity;
  let alive = null; // the live world's own time
  const page = { fly, film, started: false, active: false, paused: false, bright: false, 
    // The world's time for the next picture, called once per frame before tick.
    time(dt) {
      ride(!!film.shot && film.shot === shots.opening_tram && film.t !== null);
      SHARP.value = page.active && !ridden ? 1 : 0; // that camera looks past her head at the street: her hair may go soft
      CLOSE.value = film.shot && film.t !== null ? 0 : 1; // the film may look from closer than a visitor: the hands on the map stay solid
      alive ??= clock();
      if (film.t === null) return alive += dt; // it waits while the film's moment is on
      film.t += dt;
      const end = film.tape.tape.meta.frames / film.tape.tape.meta.fps - 0.1, s = film.shot;
      const [from, to] = RUN[s?.name] ?? [s?.t0, s?.t1 + HOLD];
      if (s && film.t > Math.min(end, to)) film.t = from;
      if (film.t <= end) return film.t;
      film.t = null; return alive;
    },
    tick(dt) {
    if (!page.active) return false;
    fly.tick(dt);
    // The painted night that wet ground mirrors (lighting.js nightRoom) stands round a walker; from above it would lie on the harbour as big patches.
    const u = Math.min(1, Math.max(0, (camera.position.y - 6) / 10)); scene.environmentIntensity = mirror * (1 - 0.85 * u * u * (3 - 2 * u));
    if (!page.bright) renderer.toneMappingExposure = exposure * (1 + (film.t !== null && /crossing|map/.test(film.shot?.name) ? 0.4 : -0.12) * u); // the film looks straight down on the crossing and the map: those need more. Otherwise the grade of the lens (walk-lens.js) lifts the middle: up here nearly all is middle, and night would turn to dusk
    return true;
  } };

  const bar = document.createElement('nav'), buttons = {};
  bar.id = 'fly'; bar.setAttribute('aria-label', 'Camera');
  const group = (label, list) => {
    const g = document.createElement('div'); if (label) { const s = document.createElement('span'); s.textContent = label; g.append(s); }
    for (const [id, text, act, title] of list) { const b = buttons[id] = document.createElement('button'); b.type = 'button'; b.textContent = text; if (title) b.title = title; b.addEventListener('click', () => { act(); b.blur(); }); g.append(b); }
    bar.append(g);
  };
  const press = (id, on) => buttons[id]?.setAttribute('aria-pressed', String(on));
  const live = () => { film.t = film.shot = null; }; // to a place: the living world again
  const place = (p) => {
    live(); // a little above a walker's head and behind their spot, for a view of the place and not of one back
    if (!page.active) { walk.goto(p.id); walk.onJump?.(p); return; }
    const v = VIEWS[p.id];
    if (v) { fly.goto(v.pos, v.look, { fov: 58 }); return tell(p.name); }
    const [x, z] = p.pos, l = Math.hypot(p.look[0] - x, p.look[2] - z) || 1, back = 1.5;
    fly.goto([x - (p.look[0] - x) / l * back, 3.1, z - (p.look[2] - z) / l * back], p.look, { fov: 58 }); tell(p.name);
  };
  const shots = {};
  const shot = async (id, name) => {
    page.set(true);
    try { shots[id] ??= await fetch(`./shots/${id}.json`).then((r) => { if (!r.ok) throw new Error(`${id}: ${r.status}`); return r.json(); }); } catch (e) { console.warn(e.message); return; }
    let tape = null; try { tape = await recorded(); } catch (e) { console.warn('no recorded film moment', e.message); } // served without a tape: from the live world
    fly.play(shots[id]); film.shot = tape && shots[id]; film.t = tape ? (RUN[id]?.[0] ?? shots[id].t0) : null; // after play: it lets go of the shot before
    tell(`Film camera: ${name}`);
  };
  const overview = (seconds) => { page.set(true); fly.goto(OVERVIEW.pos, OVERVIEW.target, { seconds }); };
  group('', [['look', 'Look around', () => page.set(true), 'F'], ['foot', 'Walk', () => page.set(false), 'F']]);
  group('Go to', [['over', 'Overview', () => overview(), '0'], ...PLACES.map((p, i) => [p.id, p.name.replace(/^The /, '').replace(/^./, (c) => c.toUpperCase()), () => place(p), String(i + 1)])]);
  group('Film cameras', SHOTS.map(([id, name]) => [id, name, () => shot(id, name)]));
  group('', [['bright', 'Brighter', () => page.light(), 'L'], ['pause', 'Stop time', () => page.pause(), 'P']]);
  const style = document.createElement('style'); style.textContent = CSS; document.head.append(style); document.body.append(bar);
  fly.onFilm = (name) => { if (!name) film.shot = null; for (const [id] of SHOTS) press(id, id === name); };
  fly.onGo = (x, y) => { // double click: most of the way there, and turned to it
    const to = fly.pick(x, y), from = camera.position.clone(), d = from.distanceTo(to), stay = Math.min(d, Math.max(2.2, d * 0.28));
    const pos = to.clone().add(from.sub(to).setLength(stay)); pos.y = Math.max(pos.y, 0.8);
    fly.goto(pos.toArray(), to.toArray(), { seconds: 1.1, fov: camera.fov });
  };

  // Brighter light, no rain and no mist: to see how things are built. The film never uses it.
  const lamps = []; scene.traverse((o) => { if (o.isHemisphereLight) lamps.push([o, o.intensity]); });
  const exposure = renderer.toneMappingExposure, weather = scene.getObjectByName('weather');
  page.light = (on = !page.bright) => {
    page.bright = walk.clear = on; press('bright', on);
    for (const [l, i] of lamps) l.intensity = on ? i * 2.6 : i;
    renderer.toneMappingExposure = on ? exposure * 1.9 : exposure; if (weather) weather.visible = !on;
  };
  page.start = () => { page.started = true; bar.classList.remove('off'); };
  page.pause = (on = !page.paused) => { page.paused = on; press('pause', on); };
  page.set = (on) => {
    if (!on) live();
    press('look', on); press('foot', !on);
    if (on === page.active) return;
    page.active = fly.enabled = walk.away = on; SHARP.value = on ? 1 : 0; walk.enabled = !on && page.started; walk.held.clear();
    if (help) help.innerHTML = on ? HELP.fly : walkHelp;
    if (on) { document.exitPointerLock?.(); fly.begin(); return; }
    fly.stop(); fly.held.clear(); scene.environmentIntensity = mirror; if (!page.bright) renderer.toneMappingExposure = exposure;
    camera.fov = 62; camera.near = 0.08; camera.updateProjectionMatrix();
    // Down to the street below, or the nearest place to stand.
    const { x, z } = camera.position, open = (u, v) => groundAt(walk.world.walkable, u, v) != null;
    let at = null;
    for (let r = 0; r <= 24 && !at; r += 1.5) for (let k = 0; k < 16 && !at; k++) { const u = x + r * Math.cos(k * Math.PI / 8), v = z + r * Math.sin(k * Math.PI / 8); if (open(u, v)) at = [u, v]; }
    if (at) { walk.place(at[0], at[1]); walk.yaw = fly.yaw; walk.pitch = 0; walk.aim(); }
    else { const p = PLACES.reduce((m, p) => (Math.hypot(p.pos[0] - x, p.pos[1] - z) < Math.hypot(m.pos[0] - x, m.pos[1] - z) ? p : m)); walk.goto(p.id); tell(p.name); }
  };
  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.repeat || !page.started) return;
    if (e.code === 'KeyF') page.set(!page.active); else if (e.code === 'KeyL') page.light(); else if (e.code === 'KeyP') page.pause(); else if (e.code === 'KeyB') bar.classList.toggle('off');
    else if (e.code === 'Digit0') overview();
    else if (page.active && /^Digit[1-9]$/.test(e.code) && PLACES[+e.code[5] - 1]) place(PLACES[+e.code[5] - 1]);
  });

  // The start screen asks which: look around or walk.
  const go = document.querySelector('#start .go');
  if (go) {
    bar.classList.add('off');
    const ways = document.createElement('div'); ways.className = 'ways';
    const way = (text, on) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = text; b.addEventListener('click', (e) => { e.stopPropagation(); if (on) overview(0); begin(!on); }); ways.append(b); };
    way('Look around from above', true); way('Walk the street', false);
    go.after(ways);
  }
  page.set(false); press('foot', true);
  if (params.get('look') !== null) { overview(0); if (params.get('look')) { const s = SHOTS.find(([id]) => id.endsWith(params.get('look'))), p = PLACES.find((q) => q.id === params.get('look')); if (s) shot(...s); else if (p) place(p); } }
  return page;
}
