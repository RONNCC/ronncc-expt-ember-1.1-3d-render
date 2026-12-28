// The page around the walk (walk.html): start screen, frame loop, place names, and a picture size that keeps it smooth.
import { PLACES } from './camera/walk-mode.js';
import { installFly } from './fly-page.js';

const $ = (id) => document.getElementById(id);

export function runWalk({ THREE, scene, renderer, camera, walk, reader, params, setTime, now, lights = null }) {
  const auto = params.get('auto') === '0'; // tests drive the frames themselves
  camera.fov = 62; camera.near = 0.08; camera.updateProjectionMatrix();
  walk.goto(params.get('at') ?? 'crossing');

  // Picture size: start at the screen's own (up to 1.5x), then shrink or grow in steps to hold about 50 frames a second.
  const most = Math.min(devicePixelRatio || 1, 1.5), least = 0.55;
  let ratio = params.get('scale') ? +params.get('scale') : Math.min(most, 1.25);
  const fit = () => { renderer.setPixelRatio(ratio); renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); };
  if (!params.get('res')) { fit(); addEventListener('resize', fit); }

  const start = $('start'), sign = $('sign'), help = $('help');
  let started = auto, area = '', shown = 0;
  const begin = () => { if (started) return; started = true; fly.start(); start?.classList.add('gone'); help?.classList.add('show'); setTimeout(() => help?.classList.remove('show'), 9000); };
  if (auto) start?.classList.add('gone');
  start?.addEventListener('click', () => { begin(); renderer.domElement.requestPointerLock?.()?.catch?.(() => {}); });
  addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key.length === 1 || e.key.startsWith('Arrow')) begin(); if (e.key === 'h' || e.key === 'H') help?.classList.toggle('show'); });
  const tell = (name) => { if (!sign || !name) return; sign.textContent = name; sign.classList.add('show'); shown = performance.now(); };
  walk.onJump = (p) => { area = p.name; tell(p.name); };
  const fly = installFly({ THREE, scene, camera, renderer, walk, reader, params, tell, clock: now, begin: (lock) => { begin(); if (lock) renderer.domElement.requestPointerLock?.()?.catch?.(() => {}); } }); // looking round from the air
  if (started) fly.start(); window.__fly = fly;
  start?.classList.remove('loading');

  let last = performance.now(), slow = 0, fast = 0, avg = 16, hidden = false;
  document.addEventListener('visibilitychange', () => { hidden = document.hidden; last = performance.now(); });
  const frame = (t) => {
    requestAnimationFrame(frame);
    if (hidden) return;
    const ms = t - last; last = t;
    const dt = Math.min(0.1, Math.max(0, ms / 1000));
    walk.enabled = started && !fly.active;
    const next = fly.time(fly.paused ? 0 : dt);
    if (!fly.tick(dt)) walk.tick(dt);
    setTime(next);
    if (started) {
      const a = fly.active ? '' : walk.area();
      if (a && a !== area) { area = a; tell(a); }
      if (shown && t - shown > 2600) { sign?.classList.remove('show'); shown = 0; }
    }
    if (ms > 250) return; // a hitch says nothing about the picture size
    avg += (ms - avg) * 0.06;
    slow = avg > 24 ? slow + 1 : 0; fast = avg < 17.5 ? fast + 1 : 0;
    if (params.get('scale') || params.get('res')) return;
    if (slow > 40 && lights && lights.quality !== 'low' && ratio <= Math.min(1, most)) { lights.setQuality(lights.quality === 'high' ? 'medium' : 'low'); slow = 0; avg = 18; } // lamps go before sharpness
    else if (slow > 40 && ratio > least) { ratio = Math.max(least, ratio * 0.84); slow = 0; avg = 18; fit(); }
    else if (fast > 600 && ratio < most) { ratio = Math.min(most, ratio * 1.1); fast = 0; fit(); }
  };
  window.__places = PLACES;
  if (!auto) requestAnimationFrame(frame);
}
