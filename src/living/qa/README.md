# Shot QA (`qa/check-shot.mjs`)

Automatic checks for camera shots in `src/living/shots/*.json`: framing and
subject visibility from geometry (tape + district colliders + shot JSON, no
rendering), plus optional low-res image checks through `render-shot.mjs`.
Exit code is 1 when any shot has a FAIL row, 0 otherwise, 2 on usage errors.

## How to run

Prerequisite: a tape (`out/m1.tape.{json,bin}`), built with `node record.mjs`
from `src/living/` (the committed report below was measured against the
60 s tape at `tape 0..59.97 s`).

Geometry only (fast, seconds):

```
node qa/check-shot.mjs shots/*.json
```

Geometry + rendered frames (320 px wide, every 6th frame, contact sheets and
`report.md` written to `out/qa/`):

```
node qa/check-shot.mjs shots/*.json --images
```

Flags: `--tape out/m1` (base path without `.tape.*`), `--out out/qa`,
`--res 320`, `--every 6`, `--chrome PATH` (auto-detected otherwise).

In Docker (image `ember3d-living:m2cov`, debian chromium + swiftshader; the
qa dir and the tape output dir are bind-mounted so runs write back to the
host):

```
docker run --rm --name ember3d-shotqa \
  -v "$PWD/src/living/qa:/app/src/living/qa" \
  -v /tmp/M2_ShotQA_out:/app/src/living/out \
  ember3d-living:m2cov \
  node qa/check-shot.mjs shots/umbrella_crane.json shots/taxi_follow.json \
    shots/tram_pov.json shots/drone_overhead.json shots/shopfront_dolly.json \
    --images --out out/qa-img
```

Unit tests for the pure-geometry helpers: `node --test test/shot-qa.test.mjs`
(also part of `npm test`).

## What is checked

Geometry pass (every shot frame `f` in `[0, frameCount)`, camera from
`camera/shot.js` `evalShot`):

- **timing** — shot window and keys sane, window inside the tape.
- **motion speed / accel / jerk, pan rate, fov** — finite differences of the
  camera path at shot fps; pan includes a near-vertical pitch warning
  (`lookAt` up-vector degenerates past 85 degrees).
- **camera inside collider / below ground** — camera point tested against
  every district collider box (oriented, `rotY` aware) and the `y=0` plane.
- **near-plane clipping risk** — minimum clearance to collider/ground.
- **follow target in frame / screen size / occluded** — the followed actor
  (`shot.follow.actorId`) projected through the shot camera: aim point is the
  actor position raised by `lookOffset[1]` (default 1 m), size uses the
  actor-kind height heuristic (`ACTOR_H`). Occlusion casts the segment
  camera to aim against all colliders. When the camera rides the actor
  (closer than `CARRY[kind]`, e.g. a tram POV at 4.5 m vs carry 6.5 m) the
  frustum checks are skipped: the actor carries the camera, so it is not a
  framing subject.

Image pass (sampled rendered frames, luma via ffmpeg `gray` rawvideo):

- **image black/blown frames** — mean luma outside range or too many
  blown pixels in any frame.
- **image flicker** — largest frame-to-frame mean abs luma diff vs the
  shot median diff (spike detector, with an absolute floor).
- **image mostly sky/wall (low edge density)** — fraction of frames whose
  gradient-edge pixel share is low (empty frame detector).

## LIMITS

`LIMITS` in `check-shot.mjs` is `[WARN, FAIL]` (value above trips, unless
marked below). Calibrated 2026-12-16 against the five shots in `shots/` —
see measured ranges in `report.md`. All geometry limits pass on every real
shot unchanged. One image threshold was recalibrated with measured values:
`black` 10 to 5, because the shopfront night dolly's darkest sampled frames
measure mean luma 8 (3 of 60 frames below the old 10) while showing real
content (contact sheet: silhouettes and lit windows, edge density still
2.2%); a broken render measures near 0, and the next-darkest shot's minimum
is 15. If a future shot trips a limit on every frame, treat it as a shot
bug first; adjust a limit only with measured values recorded here and in
the PR.

| limit | WARN | FAIL | meaning |
|---|---|---|---|
| `speed` | 20 | 60 | m/s, max camera speed |
| `accel` | 15 | 60 | m/s², max camera acceleration |
| `jerk` | 150 | 600 | m/s³, max camera jerk (fps finite differences) |
| `pan` | 60 | 150 | °/s, view-direction rate |
| `fovRate` | 15 | 40 | °/s, zoom rate |
| `fovStep` | 2 | 6 | ° between consecutive frames |
| `clearance` | 0.3 | 0 | m to collider/ground, below trips (near-plane risk) |
| `inFrame` | 90 | 70 | % frames follow target on screen, below trips |
| `size` | 4 | 1.5 | % of frame height follow target spans (median), below trips |
| `sizeMax` | 90 | 150 | % of frame height, above trips (camera on top of subject) |
| `occluded` | 25 | 60 | % frames a collider blocks camera to follow target |
| `black` / `blown` | 5 / 235 | — | mean luma (0..255) bounds per frame (both FAIL) |
| `blownFrac` | 0.6 | — | fraction of pixels at luma 250+ counted blown (FAIL) |
| `flicker` | ratio 5 | ratio 12 | frame-diff spike vs median diff; absolute floor 12 luma |
| `edge` | 0.03 | 0.012 | gradient-pixel fraction, below trips |
| `edgeFrames` | 20 | 50 | % frames below `edge` that WARN/FAIL |

## Report

`report.template.md` is the template; each run writes the filled report to
`--out` (`out/qa/report.md` by default). `report.md` in this directory is
the committed snapshot from the measured run documented in the PR.

## How the walk moves
`node qa/motion-audit.mjs [--seconds 6] [--only quay]` runs the page's live world in node at 60 pictures a second and measures what moves: sliding soles, knees, turns, steps, umbrellas, cars, boats (`test/motion.test.mjs` holds the limits).
To see it: `"strip": 12` in a spot of `qa/spots/*.json` makes `walk-look.mjs` put twelve moments, 0.12 s apart, on one sheet.
