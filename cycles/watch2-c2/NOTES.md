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
