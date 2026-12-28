// Looking at the world from anywhere: drag to turn round the point under the mouse, wheel to zoom to it, right-drag to slide,
// keys to fly, double click to go there. The host drives it like camera/walk-mode.js: tick(dt) moves the camera. No drawing here.
import { evalShot } from './shot.js';

const TURN = 0.0052, LOOK = 0.0026, WHEEL = 0.0016; // rad per px dragged, rad per px looked, zoom per wheel px
const KEYS = { KeyW: [0, 0, -1], ArrowUp: [0, 0, -1], KeyS: [0, 0, 1], ArrowDown: [0, 0, 1], KeyA: [-1, 0, 0], ArrowLeft: [-1, 0, 0], KeyD: [1, 0, 0], ArrowRight: [1, 0, 0],
  KeyE: [0, 1, 0], Space: [0, 1, 0], KeyQ: [0, -1, 0] };
const FLOOR = 0.3, CEILING = 420, REACH = 1500, STEEP = 1.553, NEAREST = 0.5; // m, m, m, rad, m: closer than this the wheel pushes on through
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ease = (u) => u * u * (3 - 2 * u);

// roots(): what a click can hit. stage: { at(t) -> Map(id -> { pos }) } for shots that follow somebody, clock() the time it is there
// (without a clock a shot keeps its own time).
export function createFly({ THREE, camera, dom = null, roots = () => [], stage = { at: () => new Map() }, clock = () => null }) {
  const held = new Set(), V = () => new THREE.Vector3(), ray = new THREE.Raycaster(), euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const vel = V(), pivot = V(), dir = V(), a = V(), b = V(), q = new THREE.Quaternion(), qi = new THREE.Quaternion();
  let yaw = 0, pitch = 0, zoom = 0, aimed = false, trip = null, film = null, fov = 50;
  ray.camera = camera;

  const take = () => { euler.setFromQuaternion(camera.quaternion, 'YXZ'); yaw = euler.y; pitch = clamp(euler.x, -STEEP, STEEP); };
  const aim = () => { camera.quaternion.setFromEuler(euler.set(pitch, yaw, 0, 'YXZ')); };
  const lens = (v) => { if (Math.abs(camera.fov - v) > 1e-3) { camera.fov = v; camera.updateProjectionMatrix(); } };
  const stop = () => { trip = null; if (film) { film = null; take(); api.onFilm?.(null); } };
  const solid = (o) => o.isMesh && o.visible && !o.isSprite && o.name !== 'sky.dome' && !o.userData.passThrough && !o.userData.liveOnly
    && ![].concat(o.material).every((m) => m.visible === false || m.blending === THREE.AdditiveBlending || m.isShaderMaterial || (m.transparent && m.opacity < 0.35));
  // The point of the world under a place of the picture (x, y in -1..1), or one on the ground or ahead when nothing is there.
  const pick = (x, y) => {
    camera.updateMatrixWorld();
    ray.setFromCamera({ x, y }, camera); ray.near = 0.05; ray.far = REACH;
    let best = null;
    const visit = (o) => {
      if (!o.visible) return;
      if (solid(o)) { const h = []; o.raycast(ray, h); for (const k of h) if (k.distance >= ray.near && !(best?.distance <= k.distance)) best = k; }
      for (const c of o.children) visit(c);
    };
    for (const r of roots()) visit(r);
    if (best) return best.point.clone();
    const { origin: o, direction: d } = ray.ray, t = d.y < -0.02 ? -o.y / d.y : 0;
    return o.clone().addScaledVector(d, t > 0 && t < REACH ? t : 40);
  };
  const api = {
    held, enabled: true, onFilm: null,
    get yaw() { return yaw; }, get pitch() { return pitch; }, get film() { return film?.shot.name ?? null; }, get moving() { return !!trip; },
    pick, stop,
    begin() { zoom = 0; aimed = false; vel.set(0, 0, 0); held.clear(); take(); },
    // Fly there: pos and target in metres; at once when seconds is 0.
    goto(pos, target, { seconds = 1.6, fov: to = 50 } = {}) {
      stop(); zoom = 0; vel.set(0, 0, 0);
      const end = a.fromArray(pos).clone(), m = new THREE.Matrix4().lookAt(end, b.fromArray(target), camera.up), turn = new THREE.Quaternion().setFromRotationMatrix(m);
      trip = { from: camera.position.clone(), end, q0: camera.quaternion.clone(), q1: turn, f0: camera.fov, f1: to, t: 0, seconds };
      if (!seconds) api.tick(0);
    },
    // The camera of a film shot (shots/*.json), from its start, and then held.
    play(shot) { stop(); zoom = 0; vel.set(0, 0, 0); film = { shot, t: shot.t0 }; api.onFilm?.(shot.name); },
    aimAt(x, y) { pivot.copy(pick(x, y)); aimed = true; },
    turnRound(dx, dy) { // round the pivot, which stays where it is in the picture
      stop();
      q.copy(camera.quaternion); qi.copy(q).invert();
      yaw -= dx * TURN; pitch = clamp(pitch - dy * TURN, -STEEP, STEEP); aim();
      a.copy(camera.position).sub(pivot).applyQuaternion(qi).applyQuaternion(camera.quaternion);
      camera.position.copy(pivot).add(a);
      if (camera.position.y < FLOOR) camera.position.y = FLOOR;
    },
    look(dx, dy) { stop(); yaw -= dx * LOOK; pitch = clamp(pitch - dy * LOOK, -STEEP, STEEP); aim(); },
    slide(dx, dy) {
      stop();
      const m = 2 * Math.tan(camera.fov * Math.PI / 360) * Math.max(1, camera.position.distanceTo(pivot)) / (dom?.clientHeight || 720); // metres a pixel is worth at the pivot
      a.set(-dx * m, dy * m, 0).applyQuaternion(camera.quaternion); camera.position.add(a); pivot.add(a);
    },
    // Wheel up is in. The first notch looks up what is under the mouse; the next ones keep to it.
    wheel(amount, x = 0, y = 0) {
      stop();
      if (!aimed) { api.aimAt(x, y); }
      dir.set(x, y, 0.5).unproject(camera).sub(camera.position).normalize();
      zoom = clamp(zoom + amount, -2.5, 2.5);
    },
    lost() { aimed = false; }, // the mouse has moved: look the point up again
    tick(dt) {
      if (trip) {
        trip.t += dt; const u = trip.seconds ? Math.min(1, trip.t / trip.seconds) : 1, e = ease(u);
        camera.position.lerpVectors(trip.from, trip.end, e); camera.quaternion.slerpQuaternions(trip.q0, trip.q1, e); lens(trip.f0 + (trip.f1 - trip.f0) * e);
        if (u >= 1) { trip = null; take(); }
      } else if (film) {
        const s = film.shot, c = evalShot(s, film.t = clock() ?? film.t + dt, stage); // past its last key the camera holds, still riding along
        camera.position.fromArray(c.pos); camera.up.set(0, 1, 0); camera.lookAt(...c.target);
        const wide = (s.res?.[0] ?? 2) / (s.res?.[1] ?? 1), half = Math.tan(c.fov * Math.PI / 360); // a narrower window shows the full width of the shot
        lens(360 / Math.PI * Math.atan(half * Math.max(1, wide / camera.aspect)));
      }
      if (api.enabled && held.size) {
        a.set(0, 0, 0); let up = 0;
        for (const k of held) if (KEYS[k]) { a.x += KEYS[k][0]; a.z += KEYS[k][2]; up += KEYS[k][1]; }
        if (a.lengthSq() || up) stop();
        a.applyQuaternion(camera.quaternion); a.y += up;
        if (a.lengthSq() > 1) a.normalize();
        a.multiplyScalar((3 + 0.55 * Math.max(0, camera.position.y)) * (held.has('ShiftLeft') || held.has('ShiftRight') ? 4 : 1)); // the higher, the faster
      } else a.set(0, 0, 0);
      vel.lerp(a, 1 - Math.exp(-dt * 9));
      if (vel.lengthSq() > 1e-6) { camera.position.addScaledVector(vel, dt); aimed = false; } else vel.set(0, 0, 0);
      if (Math.abs(zoom) > 1e-3) {
        const part = zoom * (1 - Math.exp(-dt * 13)); zoom -= part;
        const d = b.copy(pivot).sub(camera.position).dot(dir), reach = Math.max(d, NEAREST);
        camera.position.addScaledVector(dir, reach * (1 - Math.exp(-part)));
        if (d < NEAREST) aimed = false; // through it: the next notch finds what is behind
      } else zoom = 0;
      const p = camera.position;
      if (!film && !trip) { p.y = clamp(p.y, FLOOR, CEILING); const r = Math.hypot(p.x, p.z); if (r > REACH) { p.x *= REACH / r; p.z *= REACH / r; } }
      const near = p.y > 30 ? 0.5 : p.y > 12 ? 0.2 : 0.05; // far things keep apart from up high
      if (camera.near !== near) { camera.near = near; camera.updateProjectionMatrix(); }
      camera.updateMatrixWorld();
    },
  };
  if (dom) listen(api, dom);
  return api;
}

function listen(api, dom) {
  const { held } = api, on = () => api.enabled, at = (e) => [(e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2];
  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey) return held.clear();
    if (!on() || e.target?.matches?.('input, textarea')) return;
    if (KEYS[e.code] || e.code.startsWith('Shift')) { held.add(e.code); if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault(); }
  });
  addEventListener('keyup', (e) => held.delete(e.code));
  addEventListener('blur', () => held.clear());
  dom.addEventListener('contextmenu', (e) => e.preventDefault());
  dom.addEventListener('wheel', (e) => {
    if (!on()) return;
    e.preventDefault();
    const px = e.deltaY * (e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? 400 : 1) * (e.ctrlKey ? 6 : 1); // a pinch on a trackpad arrives as ctrl + small steps
    api.wheel(-clamp(px, -240, 240) * WHEEL, ...at(e));
  }, { passive: false });
  const down = new Map(); let gap = 0, last = { t: 0, x: 0, y: 0 }, moved = 0;
  const middle = () => { const p = [...down.values()]; return { x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2, d: Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) }; };
  dom.addEventListener('pointerdown', (e) => {
    if (!on()) return;
    dom.setPointerCapture(e.pointerId); down.set(e.pointerId, { x: e.clientX, y: e.clientY, button: e.button }); moved = 0;
    if (down.size === 1) api.aimAt(...at(e));
    else if (down.size === 2) { const m = middle(); gap = m.d; api.aimAt((m.x / innerWidth) * 2 - 1, 1 - (m.y / innerHeight) * 2); }
  });
  dom.addEventListener('pointermove', (e) => {
    if (!on()) return;
    const p = down.get(e.pointerId);
    if (!p) { if (Math.abs(e.movementX) + Math.abs(e.movementY) > 1) api.lost(); return; }
    const was = down.size === 2 ? middle() : null, dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY; moved += Math.abs(dx) + Math.abs(dy);
    if (was) { const m = middle(); api.slide(m.x - was.x, m.y - was.y); if (gap > 0 && m.d > 0) api.wheel(Math.log(m.d / gap) * 1.2, (m.x / innerWidth) * 2 - 1, 1 - (m.y / innerHeight) * 2); gap = m.d; return; }
    if (moved < 3) return; // a click with a shaky hand
    if (p.button === 2 || p.button === 1 || e.shiftKey && !held.size) api.slide(dx, dy);
    else if (held.size) api.look(dx, dy); // flying: turn the head, not the world
    else api.turnRound(dx, dy);
  });
  const up = (e) => {
    const p = down.get(e.pointerId); if (!p) return;
    down.delete(e.pointerId); api.lost();
    if (!on() || e.type !== 'pointerup' || moved > 5 || p.button) return;
    const t = performance.now(), twice = t - last.t < 380 && Math.hypot(e.clientX - last.x, e.clientY - last.y) < 14;
    last = { t: twice ? 0 : t, x: e.clientX, y: e.clientY };
    if (twice) api.onGo?.(...at(e));
  };
  dom.addEventListener('pointerup', up); dom.addEventListener('pointercancel', up);
}
