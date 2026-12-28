# Watch loop 2 - cycle 6

Rotating set rendered at 1280x640, tape `out/m1/m1`:

```sh
node render-shot.mjs --shot m2_tram_tele  --t0 20 --t1 20.1 --every 1 --res 1280x640 --tape out/m1/m1 --out /renders/c6_tt
node render-shot.mjs --shot umbrella_crane --t0 26 --t1 26.07 --every 1 --res 1280x640 --tape out/m1/m1 --out /renders/c6_uc
node render-shot.mjs --shot drone_overhead --t0 29 --t1 29.07 --every 1 --res 1280x640 --tape out/m1/m1 --out /renders/c6_do
```

## Failure ledger

| # | frame | defect | severity | fixed |
|---|---|---|---|---|
| 1 | drone_overhead f0 | a whole block's roofs read near-black from above (roof albedo 0x2c332e under the night rig): the street grid is legible but the roof mass is not | 2 | yes |
| 2 | m2_tram_tele f1 | foreground tram / car roofs are flat unshaded slabs (nearest car reads as a grey box with a white top) | 2 | no - needs a raycast against the traffic view to name the mesh; parked for a later cycle |
| 3 | umbrella_crane f60 | day-row back wall (z=80) blank over ~25% of frame: by design a windowless rear face, windows only reach y<9; not a bug | - | - |

## Fix - roof albedo

`src/living/district/crossing.js`: `roof: std('roof', 0x2c332e)` -> `0x4b5450`. Roofs seen from above were within a few values of the fog/sky.

```sh
node render-shot.mjs --shot drone_overhead --t0 29 --t1 29.07 --every 1 --res 1280x640 --tape out/m1/m1 --out /renders/c6_do_after
```

Before: sampled roof pixels (750,360) = rgb(5,8,10), 4284 of 6300 sampled pixels in the dark region below sum 24. After: roofs read as slate (mid-tone), street and crosswalks unchanged. This cycle is NOT clean (defect 2 open), so the 2-clean-cycle count restarts at 0.
