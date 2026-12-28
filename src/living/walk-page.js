// The page around the walk (walk.html): start screen, frame loop, place names, and a picture size that keeps it smooth.
import { PLACES } from './camera/walk-mode.js';
import { installFly } from './fly-page.js';
import { makeWalkGovernor } from './lighting.js';
import { installSound } from './walk-sound.js';
import { ORDER, PRESETS, Q, chosen, qualityLine, remember, setLive } from './quality.js';

const $ = (id) => document.getElementById(id);

export function runWalk({ THREE, scene, renderer, camera, walk, reader, params, setTime, now, lights = null, lens = null }) {
  const auto = params.get('auto') === '0'; // tests drive the frames themselves
  camera.fov = 62; camera.near = 0.08; camera.updateProjectionMatrix();
  walk.goto(params.get('at') ?? 'crossing');

  // Picture size, lens and lamps: quality.js has the presets, lighting.js the ladder of each and the rules for going down and up it.
  const fixed = !!(params.get('scale') || params.get('res')), most = Math.min(devicePixelRatio || 1, 1.5);
  const govern = (keep) => (fixed ? null : makeWalkGovernor({ preset: want, keep, most, area: innerWidth * innerHeight / 1e6 }));
  let want = Q.name, governor = govern(chosen.by !== 'guess');
  let ratio = params.get('scale') ? +params.get('scale') : governor ? governor.now.size : 1;
  const fit = () => { renderer.setPixelRatio(ratio); renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); };
  if (!params.get('res')) { fit(); addEventListener('resize', fit); }

  // C sets the lens (bloom, focus, grade: walk-lens.js) by hand, and then it stays so.
  let lensAsked = false;
  if (lens) lens.on = governor ? governor.now.lens : params.get('lens') === '1' || Q.lens;
  addEventListener('keydown', (e) => { if (e.code !== 'KeyC' || e.repeat || e.ctrlKey || e.metaKey || !lens || lens.broken) return; lens.on = !lens.on; lensAsked = true; tell(lens.on ? 'Lens on' : 'Lens off'); });
  let lowered = false; // by itself; G then first puts it back up
  const use = (rung) => { // nothing here compiles or builds anything: lamps are made ready in the background first
    if (lens && !lensAsked && !lens.broken) lens.on = rung.lens;
    if (rung.size !== ratio) { ratio = rung.size; fit(); }
    setLive(rung.live); lights?.prepare(rung.lights);
  };

  const start = $('start'), sign = $('sign'), help = $('help');
  let started = auto, area = '', shown = 0;
  const begin = () => { if (started) return; started = true; fly.start(); start?.classList.add('gone'); help?.classList.add('show'); setTimeout(() => help?.classList.remove('show'), 9000); };
  if (auto) start?.classList.add('gone');
  // G, or the buttons on the start screen: another preset, kept for the next visit. Textures and the number of people were settled when
  // the page was built, so those follow next time.
  const line = $('quality'), buttons = {};
  const show = () => { if (line) line.firstChild.textContent = qualityLine(want, chosen.by === 'guess' && want === Q.name); for (const k in buttons) buttons[k].setAttribute('aria-pressed', String(k === want)); };
  const pick = (name) => {
    want = name; lowered = false; remember(name); governor = govern(true);
    if (governor) use(governor.now); else { setLive(name); lights?.prepare(PRESETS[name].lights); if (lens && !lensAsked && !lens.broken) lens.on = PRESETS[name].lens; }
    show(); if (started) tell(`Picture quality: ${name}`);
  };
  if (line) {
    line.append(document.createElement('span'));
    for (const k of ORDER) { const b = buttons[k] = document.createElement('button'); b.type = 'button'; b.textContent = k[0].toUpperCase() + k.slice(1); b.addEventListener('click', (e) => { e.stopPropagation(); pick(k); }); line.lastChild.append(b); }
    show();
  }
  addEventListener('keydown', (e) => { if (e.code === 'KeyG' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) pick(lowered ? want : ORDER[(ORDER.indexOf(want) + 1) % ORDER.length]); });
  start?.addEventListener('click', () => { begin(); renderer.domElement.requestPointerLock?.()?.catch?.(() => {}); });
  addEventListener('keydown', (e) => { if (e.code !== 'KeyG' && e.code !== 'KeyM' && (e.key === 'Enter' || e.key.length === 1 || e.key.startsWith('Arrow'))) begin(); if (e.key === 'h' || e.key === 'H') help?.classList.toggle('show'); });
  const tell = (name) => { if (!sign || !name) return; sign.textContent = name; sign.classList.add('show'); shown = performance.now(); };
  walk.onJump = (p) => { area = p.name; tell(p.name); };
  const fly = installFly({ THREE, scene, camera, renderer, walk, reader, params, tell, clock: now, begin: (lock) => { begin(); if (lock) renderer.domElement.requestPointerLock?.()?.catch?.(() => {}); } }); // looking round from the air
  if (started) fly.start(); window.__fly = fly;
  const sound = window.__sound = installSound({ scene, camera, walk, fly, reader, now, tell, started: () => started }); // M, off until asked for

  let last = performance.now(), hidden = false;
  document.addEventListener('visibilitychange', () => { hidden = document.hidden; last = performance.now(); });
  const frame = (t) => {
    requestAnimationFrame(frame);
    if (hidden) return;
    const ms = t - last; last = t;
    const dt = Math.min(0.1, Math.max(0, ms / 1000));
    walk.enabled = started && !fly.active;
    const next = fly.time(fly.paused ? 0 : dt);
    if (!fly.tick(dt)) walk.tick(dt);
    setTime(next); sound.tick(dt);
    if (started) {
      const a = fly.active ? '' : walk.area();
      if (a && a !== area) { area = a; tell(a); }
      if (shown && t - shown > 2600) { sign?.classList.remove('show'); shown = 0; }
    }
    lights?.step(camera);
    const rung = started ? governor?.frame(ms) : null; // the first seconds behind the title are for loading
    if (rung) { if (!lowered && rung.size <= ratio && (rung.size < ratio || !rung.lens || rung.live !== want)) { lowered = true; tell('Simpler picture, to keep it smooth. G raises it'); } use(rung); }
  };
  window.__places = PLACES;
  // open(): everything is drawn once and ready (player.js warmUp), the visitor may start
  return { pick, use, fit, get want() { return want; }, open() { start?.classList.remove('loading'); last = performance.now(); if (!auto) requestAnimationFrame(frame); } };
}
