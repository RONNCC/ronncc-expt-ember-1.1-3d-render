# Watch loop 2 - cycle 2 (QA lane, no new renders needed: geometry only)

Rotating set this cycle: m2_driver_view, tram_pov (both POV), checked with
`node qa/check-shot.mjs shots/*.json --tape out/m1/m1` in `ember3d-living:m2cov`.

## Failure ledger

| # | frame | defect | severity | fixed |
|---|---|---|---|---|
| 1 | m2_driver_view f0-f209 | `follow target in frame FAIL 0%` / `screen size FAIL 0%` although the car is 3.4 m from the camera and the shot is a driver POV (rig.type pov) | 3 | yes |
| 2 | tram_pov f0-f239 | same: `tram0 on screen 0% of 240 frames` for a tram POV | 3 | yes |
| 3 | any shot whose follow actor leaves the tape | `reader.at(t).get(id)` undefined -> TypeError inside check-shot (crash, no report) | 2 | yes |

Root cause: CARRY only skipped the frustum checks when the camera was within a fixed radius
(car 3, tram 6.5). A pov rig sits at its eye offset (car 3.4 m, tram 6.6 m), just past it, so both
shots were graded on framing their own vehicle. `rig.type === 'pov'` now means carried, and a
missing actor is skipped instead of thrown.

After: `### m2_driver_view - PASS`, `### tram_pov - PASS` (detail `carries the camera (pov rig) all N frames: frustum checks skipped`).
Remaining in the full run: `m2_wide_establish FAIL` (camera key inside a building at t=14.07), `m2_stopline_low WARN` (38% occluded).

## Fix 3 - m2_wide_establish camera inside the north-row wall

`src/living/shots/m2_wide_establish.json`: keys `pos [24, 2.6, 22]` -> `[24, 2.6, 23.5]`. The north row front is z=22, so the camera sat on (and 8 frames inside) the building box at (29.8, 13.7, 6) half 6.2x13.7x16 (z up to 22).

```sh
node qa/check-shot.mjs shots/m2_wide_establish.json --tape out/m1/m1
node render-shot.mjs --shot m2_wide_establish --t0 14 --t1 14.1 --every 1 --res 1280x640 --tape out/m1/m1 --out /renders/c3_we_before_main   # before (stash)
node render-shot.mjs --shot m2_wide_establish --t0 14 --t1 14.1 --every 1 --res 1280x640 --tape out/m1/m1 --out /renders/c3_we_before        # after
```

Before: `camera inside collider FAIL 8 frames`, right third of f2 is a black wall (inside the box). After: `PASS 0 frames`, min clearance 1.5 m; the right side now shows the shopfront row and street.
