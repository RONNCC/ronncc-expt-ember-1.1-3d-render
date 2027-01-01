// Walking through the world on foot: keys, mouse and touch, eye height, and what a body bumps into.
// The host drives it: tick(dt) moves the walker and aims the camera. No rendering here, so tests can run it headless.
import { bodyOverlap, groundAt, walkStep } from './walk.js';
import { solidsFor } from './solids.js';
import { withRoads } from '../district/roads.js';

const EYE = 1.62, WALK = 1.9, RUN = 4.2, TURN = 1.9, LOOK = 0.0026; // m, m/s, m/s, rad/s, rad per mouse px
const MOVES = { KeyW: [1, 0], ArrowUp: [1, 0], KeyS: [-1, 0], ArrowDown: [-1, 0], KeyD: [0, 1], KeyA: [0, -1] };
const CAR = [2.35, 0.92], BUS = [3.1, 1.05], TRAM = [5.5, 1.35], MINIBUS = 1; // half length, half width; actors/traffic.js drives along local +x
const LOOSE = [[0.18, 0.35, 0.18], [0.3, 0.5, 0.3], [0.25, 0.2, 0.2]], OVER = 0.35; // half sizes of cone, bin and box (actors/props.js, by type id); crates, sheets and whatever rises less than OVER from the pavement are stepped over
const TURNS = { ArrowLeft: 1, ArrowRight: -1, KeyQ: 1, KeyE: -1 };
// Places to start from or jump to with the number keys: feet x, z and the point looked at.
export const PLACES = [
  { id: 'crossing', name: 'The crossing', pos: [20.5, 24.2], look: [12, 1.6, 36] },
  { id: 'alley', name: 'The alley', pos: [38, 24.5], look: [37.6, 1.6, 8] },
  { id: 'harbour', name: 'The harbour front', pos: [38, -24], look: [10, 2.4, -40] },
  { id: 'pier', name: 'The ferry pier', pos: [-14, -27], look: [-27, 3.5, -40] },
  { id: 'plaza', name: 'The plaza', pos: [31.5, 45], look: [41, 1.3, 48.5] },
  { id: 'tram', name: 'The tram stop', pos: [26, 69.5], look: [15, 1.7, 64] },
  { id: 'market', name: 'The night market', pos: [36, 71.5], look: [54, 1.5, 76] },
  { id: 'teahouse', name: 'The tea house', pos: [42.4, -15.85], look: [49.5, 1.35, -13.9] },
];
const AREAS = [ // [name, x0, x1, z0, z1], first match wins
  ['The tea house', 43.3, 51.7, -18.1, -10.4], ['The ferry pier', -38, -14, -111, -30], ['The harbour front', -41, 81, -34, -10], ['The alley', 35.5, 40.5, -10, 22], ['The side street', 53.5, 74.5, -10, 22],
  ['The plaza', 26, 44, 42, 52], ['The main road', -41, 81, 22, 42], ['The tram street', -41, 81, 52, 70.5], ['The night market', -41, 81, 70.5, 81],
];
export const areaAt = (x, z) => AREAS.find(([, x0, x1, z0, z1]) => x >= x0 && x <= x1 && z >= z0 && z <= z1)?.[0] ?? '';

export function createWalk({ camera, district, dom = null }) {
  const world = { ...district, walkable: withRoads(district.walkable), movers: [] };
  world.solids = solidsFor(world);
  const held = new Set();
  let feet = [38, 0.15, 23], yaw = Math.PI, pitch = 0, eyeY = feet[1], vf = 0, vs = 0, stride = 0, sway = 0, clear = feet, stuck = 0;
  const api = {
    world, held, enabled: true,
    get feet() { return feet; }, get yaw() { return yaw; }, set yaw(v) { yaw = v; }, get pitch() { return pitch; }, set pitch(v) { pitch = v; },
    get speed() { return Math.hypot(vf, vs); },
    place(x, z, look = null) {
      feet = [x, groundAt(world.walkable, x, z) ?? 0.15, z]; eyeY = feet[1]; vf = vs = 0; clear = feet; stuck = 0;
      if (look) { yaw = Math.atan2(-(look[0] - x), -(look[2] - z)); pitch = Math.atan2(look[1] - feet[1] - EYE, Math.hypot(look[0] - x, look[2] - z)); }
      api.aim();
    },
    turn(dx, dy) { yaw -= dx * LOOK; pitch = Math.max(-1.35, Math.min(1.35, pitch - dy * LOOK)); },
    aim() {
      const u = Math.min(1, sway);
      camera.position.set(feet[0], eyeY + EYE + 0.018 * u * Math.sin(stride * 2), feet[2]);
      camera.rotation.set(pitch, yaw, 0.0016 * u * Math.sin(stride), 'YXZ');
      camera.updateMatrixWorld();
    },
    // Boxes of what moves, from the state the actors were drawn with.
    setMovers(state) {
      const m = world.movers; let n = 0;
      const box = (x, y, z, hx, hy, hz, rotY) => { const b = m[n] ??= { type: 'box', center: [0, 0, 0], half: [0, 0, 0], rotY: 0 }; b.center[0] = x; b.center[1] = y; b.center[2] = z; b.half[0] = hx; b.half[1] = hy; b.half[2] = hz; b.rotY = rotY; n++; };
      for (const [id, s] of state) {
        const [x, y, z] = s.pos;
        if (Math.abs(x - feet[0]) > 12 || Math.abs(z - feet[2]) > 12 || y < -2) continue;
        const kind = s.kind ?? (id.startsWith('ped') ? 'ped' : id.startsWith('car') ? 'car' : id.startsWith('tram') ? 'tram' : '');
        if (kind === 'ped') { box(x, y + 0.85, z, 0.12, 0.85, 0.12, 0); continue; }
        const [qx, qy, qz, qw] = s.quat;
        if (kind === 'prop') {
          const h = LOOSE[Math.round(s.a[0])]; if (!h) continue;
          // Upright or knocked over: the upright box round it as it lies.
          const hx = Math.abs(1 - 2 * (qy * qy + qz * qz)) * h[0] + 2 * Math.abs(qx * qy - qz * qw) * h[1] + 2 * Math.abs(qx * qz + qy * qw) * h[2];
          const hy = 2 * Math.abs(qx * qy + qz * qw) * h[0] + Math.abs(1 - 2 * (qx * qx + qz * qz)) * h[1] + 2 * Math.abs(qy * qz - qx * qw) * h[2];
          const hz = 2 * Math.abs(qx * qz - qy * qw) * h[0] + 2 * Math.abs(qy * qz + qx * qw) * h[1] + Math.abs(1 - 2 * (qx * qx + qy * qy)) * h[2];
          if (y + hy > (groundAt(world.walkable, x, z) ?? 0) + OVER) box(x, y, z, hx, hy, hz, 0);
          continue;
        }
        if (kind !== 'car' && kind !== 'tram') continue;
        const ry = Math.atan2(2 * (qw * qy + qx * qz), 1 - 2 * (qx * qx + qy * qy));
        const h = kind === 'tram' ? TRAM : Math.round(s.a?.[2] ?? 0) === MINIBUS ? BUS : CAR;
        box(x, y + 1.5, z, h[0], 1.5, h[1], ry);
      }
      m.length = n;
    },
    tick(dt) {
      let f = 0, s = 0, r = 0;
      if (api.enabled) {
        for (const c of held) { if (MOVES[c]) { f += MOVES[c][0]; s += MOVES[c][1]; } else if (TURNS[c]) r += TURNS[c]; }
        if (api.stick) { f += api.stick[0]; s += api.stick[1]; }
      }
      const l = Math.max(1, Math.hypot(f, s)), top = held.has('ShiftLeft') || held.has('ShiftRight') ? RUN : WALK, k = 1 - Math.exp(-dt * 11);
      vf += ((f / l) * top - vf) * k; vs += ((s / l) * top - vs) * k;
      if (!f && !s && Math.hypot(vf, vs) < 0.03) vf = vs = 0;
      yaw += Math.sign(r) * TURN * dt;
      const sin = Math.sin(yaw), cos = Math.cos(yaw), old = feet;
      if (vf || vs) feet = walkStep(world, feet, (vs * cos - vf * sin) * dt, (-vf * cos - vs * sin) * dt);
      else if (world.movers.length && bodyOverlap(world, feet) > 0.07) feet = walkStep(world, feet, cos * 2 * dt, -sin * 2 * dt); // something came at a standing walker: step aside
      // Pushed into something with no way out: back to the last open spot.
      if (bodyOverlap(world, feet) < 0.03) { clear = feet; stuck = 0; } else if ((stuck += dt) > 1.2) { feet = clear; stuck = 0; }
      const went = Math.hypot(feet[0] - old[0], feet[2] - old[2]);
      stride += (went * Math.PI) / 0.72; sway += (Math.min(1, went / Math.max(dt, 1e-3) / WALK) - sway) * (1 - Math.exp(-dt * 6));
      eyeY += (feet[1] - eyeY) * (1 - Math.exp(-dt * 14));
      api.aim();
      return went > 0 || r !== 0;
    },
    area: () => areaAt(feet[0], feet[2]),
    goto(id) { const p = PLACES.find((q) => q.id === id) ?? PLACES[0]; api.place(...p.pos, p.look); return p; },
  };
  if (dom) listen(api, dom);
  return api;
}

// Mouse: a click takes the pointer (Esc gives it back); dragging works without it. Touch: left half walks, right half looks.
function listen(api, dom) {
  const { held } = api, typing = (e) => e.target?.matches?.('input[type=text], textarea');
  addEventListener('keydown', (e) => {
    // macOS sends no keyup for keys released while Cmd is down, so drop them all.
    if (e.metaKey || e.ctrlKey) return held.clear();
    if (typing(e)) return;
    if (MOVES[e.code] || TURNS[e.code] || e.code.startsWith('Shift')) held.add(e.code); // kept even before the start: the key that starts the walk is often W
    if (!api.enabled) return;
    if (e.code.startsWith('Arrow')) e.preventDefault();
    const n = e.code.startsWith('Digit') ? +e.code[5] : 0;
    if (n >= 1 && n <= PLACES.length) { api.goto(PLACES[n - 1].id); api.onJump?.(PLACES[n - 1]); }
  });
  addEventListener('keyup', (e) => held.delete(e.code));
  addEventListener('blur', () => held.clear());
  const touches = new Map();
  let dragged = 0;
  dom.style.touchAction = 'none';
  dom.addEventListener('pointerdown', (e) => {
    if (!api.enabled) return;
    dragged = 0;
    if (e.pointerType === 'mouse') { if (document.pointerLockElement !== dom) dom.setPointerCapture(e.pointerId); return; }
    dom.setPointerCapture(e.pointerId);
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY, walk: e.clientX < innerWidth / 2 });
  });
  dom.addEventListener('pointermove', (e) => {
    if (!api.enabled) return;
    const t = touches.get(e.pointerId);
    if (t) {
      const dx = e.clientX - t.x, dy = e.clientY - t.y;
      if (t.walk) api.stick = [Math.max(-1, Math.min(1, -dy / 60)), Math.max(-1, Math.min(1, dx / 60))];
      else { api.turn(dx * 1.8, dy * 1.8); t.x = e.clientX; t.y = e.clientY; }
      return;
    }
    const locked = document.pointerLockElement === dom;
    if (!locked && !(e.buttons & 1)) return;
    dragged += Math.abs(e.movementX) + Math.abs(e.movementY);
    api.turn(e.movementX * (locked ? 1 : 1.5), e.movementY * (locked ? 1 : 1.5));
  });
  const up = (e) => {
    const t = touches.get(e.pointerId);
    if (t) { touches.delete(e.pointerId); if (t.walk) api.stick = null; return; }
    if (api.enabled && e.type === 'pointerup' && dragged < 5 && document.pointerLockElement !== dom) dom.requestPointerLock?.()?.catch?.(() => {});
  };
  dom.addEventListener('pointerup', up); dom.addEventListener('pointercancel', up);
}
