# Composing districts (proposal — Main decides)

`crossing.js` (z 0..90) and `harbour.js` (z −20..−660) share the `buildDistrict(THREE, {seed})` interface and
world axes. Neither is translated: both are authored in world coordinates, so merging needs no transforms.

## `mergeDistricts(...districts)` → district (new file `district/merge.js`)

| field | rule |
|---|---|
| `group` | new `THREE.Group` named `world`; each district's `group` added as a child (kept intact so views/Blender can find `crossing`, `harbour` by name). |
| `walkable` | concatenate `positions`; append `indices` offset by the running vertex count (`Uint32Array`). Seams are joined by the navmesh build (recast voxelises the soup), so shared edges need not be welded, only coincident in x/z and y. |
| `lanes`, `crosswalks`, `signals`, `colliders` | concatenate. Ids must be unique; throw on a duplicate id (`lane.id`, `crosswalk.id`, `signal.id`). |
| `tramTrack` | first non-null; throw if two districts both define one (one tram system today). |
| `spawns` | `pedestrians`: concat polygons; `vehicles`: concat lane ids. |
| `anchors` | `Object.assign` in argument order; throw on a duplicate key with a different value. Harbour keys are all prefixed `harbour.` so none collide with crossing. |
| `update(t)` | optional per-district view hook (see below); merged `update` calls each child's `update?.(t)`. |

`navmesh`: `record.mjs` builds it once from the merged `walkable` (unchanged call: `buildNavMesh(merged.walkable)`).

## Seam crossing ↔ harbour (z = −20)
- Harbour promenade walkable is x −40..80, z −33.4..−20, y 0.15; pier deck walkable joins it at z −33.4.
- Crossing currently builds slabs to z −20 at x 36..40, 54..58, 70..74 but its walkable starts at z 0, and its
  side-street lanes end at z 0. **Gap for L2:** extend those `walk(...)` rects to z −20 so pedestrians can reach
  the promenade (or harbour adds connector rects there — L2 owns that strip, so L2 should decide).
- Side-street road x 58..70 meets the promenade at z −20; vehicles never enter harbour (no harbour lanes). If
  `side.sb` spawns at z 0, leave it; if traffic wants a turnaround, add it on the crossing side.

## Integration changes needed (not made here — files owned by L1/L6)
1. `systems.js` ORDER: add `'ferry'` (any position; it reads nothing from other systems). Suggested after `'traffic'`.
2. `record.mjs`: `const district = mergeDistricts(crossing.buildDistrict(THREE,{seed}), harbour.buildDistrict(THREE,{seed}))`.
3. Player (`player.js`): same merge; per frame call `district.update?.(t)` (harbour water waves + ferris wheel,
   closed form in `t`, seek-safe), plus `actors/ferry.js` `createView` like other views. Camera far plane must
   reach ~800 m and fog should start ≥150 m for the skyline to read.
4. Contract additions: actor kind `ferry` (a0 wake 0..1, a1 bob phase rad, a2 variant, a3 0) and the optional
   district `update(t)` hook; M1 bounds grow north to z −660 (water z −34..−470, skyline ~−450, ridges −520..−660).
5. Weather: rain volume is z 0..90; harbour is dry unless L5 widens `VOL` (or reads merged bounds).
