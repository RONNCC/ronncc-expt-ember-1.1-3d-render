# Living World — design (M1)

## Intent / why
Films become camera shots and pan-throughs through a **persistent simulated world**: people walk, traffic runs, weather falls, physics holds. The world is recorded once to a deterministic *tape*; any number of shots can be framed afterwards and re-rendered later at higher resolution. This is the opposite of one-off video generation and of the legacy film set, where each shot was staged by hand.

## Goals (M1)
- One district truly alive: zebra crossing + shop street. Walking crowd, rain, tram, cars, all running continuously for the full 60 s tape.
- One NEW camera shot, not in the legacy film.
- That shot rendered as a browser preview (three.js) and as 4K Blender Cycles from the same tape.
- Determinism: same seed → byte-identical tape (sha256), node and browser.

## Non-goals
- Reproducing the legacy 18-shot film. It is inspiration only; the world may diverge.
- Audio.
- Skinned characters. M1 pedestrians use a procedural walk (walk phase in the tape).

## Anti-goals (never do)
- Per-shot cheating: actors visible only inside shot windows, crowds that only bob, cameras that hide set gaps.
- Nondeterminism: Math.random, wall-clock time, iteration order that depends on timing.

## Constraints
- Everything runs in Docker (`--cpus 2 --memory 4g`); limited compute, so the sim is cheap and the tape is small (frames × actors × 11 floats).
- Determinism: fixed dt 1/60, seeded mulberry32 streams per name, render purely from tape.
- Standard libraries: three, yuka, rapier3d-compat, recast-navigation, puppeteer-core.

## Approaches
| | Approach | Pros | Cons |
|---|---|---|---|
| **A (picked)** | Evolve the three.js world into a living sim; Blender is a hi-res offline renderer reading the tape | Reuses legacy geometry and browser pipeline; fast preview; one source of truth (tape) | Two renderers must stay visually consistent |
| B | Blender as source of truth (sim in Python/geometry nodes) | Best final quality | Slow iteration, hard headless preview, Python sim in limited compute |
| C | Game engine (Unity/Unreal/Godot) | Mature crowds, physics, nav | Heavy, licence/tooling, Docker GPU hard, discards existing assets |

## Shared contract
Location `src/living/` (ES modules, browser + node). Units metres; x east, y up, +z south, ground y=0. Seed 1723. M1 bounds x −40..80, z −660..90 (crossing z −20..90; harbour promenade z −33..−20, water z −34..−470, skyline ~−450, ridges −520..−660). Anchors: crossing zebra centre (14,0.02,32) spanning x −2..36 z 14..48; shop "wingkee" front z=52, door (18.4,53.4); tram track z=60.6; day row z=80; alley gap (38,0,32).

**Sim** (`sim/core.js`, L1): `createSim({seed=1723, dt=1/60, district})` → `{t, frame, dt, seed, rng(stream)→()=>[0,1), physics (RAPIER.World, g −9.81, after await initPhysics()), district, navmesh, signals, systems[], register(system), step(), get(actorId)}`. System: `{name, kinds, init(sim, district), step(sim, dt), snapshot(sim) → [{id, kind, pos, quat, a:[a0..a3]}]}`. Step order: signals → traffic → ferry → props → pedestrians → weather.

**Tape** (`sim/tape.js`, L1): `record(sim, {fps=30, seconds=60})` → `{meta:{version:1, seed, dt, fps, frames, seconds, ids, actors:{[id]:{kind, static?}}}, data: Float32Array frames×actors×11}`; `saveTape(tape, base)` → `<base>.tape.json` + `.tape.bin`; `loadTape(json, arrayBuffer)`; `new TapeReader(tape).at(t)` → Map(id → {pos, quat, a}) with lerp/slerp; `tapeHash(tape)` sha256 hex of bin.

**Registry** (`systems.js`, L1): imports `actors/{signals,traffic,ferry,props,pedestrians,weather}.js` in that order, skips missing; a module exports `createSystem()` (preferred), `system`, or default.

**District** (`district/crossing.js`, L2): `buildDistrict(THREE, {seed})` → `{group, walkable:{positions, indices}, lanes, tramTrack, crosswalks, signals, spawns, colliders, anchors}`. `district/navmesh.js`: `async buildNavMesh(walkable)` → `{findPath, randomPoint(rng), closestPoint}`; `district/harbour.js` has the same interface (harbour keys prefixed `harbour.`) plus optional view hook `update(t)` (closed form in t, seek-safe). `district/merge.js`: `mergeDistricts(THREE, ...districts)` → one district: group `world` holding each district group, walkable concatenated with offset indices, lanes/crosswalks/signals/colliders/spawns concatenated (duplicate ids throw), one `tramTrack` max, anchors merged (conflicts throw), `update(t)` calls every child's. record.mjs builds `mergeDistricts(THREE, crossing, harbour)` and the navmesh from the merged walkable, stored as `district.navmesh` and `sim.navmesh`. Player must build the same merge and call `district.update?.(t)` each frame.

**Actor a-channels**: ped a0 walk phase, a1 speed, a2 umbrella, a3 variant; car a0 wheel rot, a1 brake, a2 variant; tram a0 wheel rot, a1 brake, a2 variant, a3 doors; signal a0 state index; prop a0 type id, a1 asleep 0|1, a2 variant, a3 0 (pos/quat from its rapier dynamic body); ferry (`id` from `actors/ferry.js`) a0 wake 0..1, a1 bob phase rad, a2 variant, a3 0; weather (`id 'weather'`) a0 rain, a1 wetness, a2/a3 wind x/z.

**Views**: each actor module exports `createView(THREE, district, tapeMeta)` → `{group, apply(stateMap, t)}`; render from tape only. Weather drops are closed-form from seed+t.

**Player** (`living.html`, `player.js`, L6): loads district, tape (`./out/m1.tape.*`), views, shot; URL `?t=&shot=&free=1&tape=`; `window.__setTime`, `__ready`, `__shot`. Shots `shots/<name>.json` `{name, t0, t1, fps, res, keys:[{t,pos,target,fov}], interp:'catmull', follow?, dof?}`.

**Recording**: `node record.mjs [--seed --seconds --fps --out --actors]` → `out/m1.tape.*` (gitignored). Docker: `sandbox/living/Dockerfile` (node:22-bookworm-slim + Debian chromium; Alpine chromium lacked WebGL).

## Lanes
- **L1 Sim core**: package.json, core, tape, registry, record.mjs, Dockerfile, design doc.
- **L2 District**: crossing geometry, lanes, crosswalks, signal placement, colliders, navmesh.
- **L3 Pedestrians**: yuka crowd on navmesh, obey crosswalk signals, avoid cars, procedural walk view.
- **L4 Traffic + signals**: signal cycles, cars on lanes, tram loop, kinematic rapier bodies, views.
- **L5 Weather**: rain/wetness/wind state, closed-form drop view, wet materials.
- **L6 Player**: browser player, shot camera, puppeteer preview capture.
- **L8 Physics props**: `actors/props.js`, rapier dynamic bodies (kind `prop`), view.
- **L7 Blender bridge**: tape + district → Blender scene, 4K Cycles render of the new shot.

## Open items (builders decide)
- Actor spawn/despawn: tape keeps a fixed id set; actors leaving the district should park (e.g. y=−100) rather than vanish from the id list.
- Ped–car avoidance radius and signal cycle timing.
- Blender material parity with three.js (L7).
- Choice and framing of the new M1 shot (L6/L7).
- Browser determinism check of tapeHash (recording currently runs in node only).
