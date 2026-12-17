# Watch loop 2 - cycle 1 (branch watch-loop-2, main 629b093)

Render, 1280x640, tape `out/m1/m1` (copy of `ember3d-restore:/restore/living/tape/m1`), Docker `ember3d-living:m2cov`, `--cpus 6`:

```sh
docker run --rm --name wl2-c1 --cpus 6 --memory 8g --shm-size 1g -e HOME=/tmp --user 501:20 \
  -v /tmp/WatchLoop2/src/living:/app/src/living -v /tmp/WatchLoop2/renders:/renders ember3d-living:m2cov sh -c '
  cd /app/src/living
  node render-shot.mjs --shot m2_tram_tele  --t0 21   --t1 21.07 --res 1280x640 --tape out/m1/m1 --out /renders/c1_tt
  node render-shot.mjs --shot m2_driver_view --t0 22.5 --t1 22.57 --res 1280x640 --tape out/m1/m1 --out /renders/c1_dv
  node render-shot.mjs --shot umbrella_crane --t0 24.5 --t1 24.57 --res 1280x640 --tape out/m1/m1 --out /renders/c1_uc
  node render-shot.mjs --shot drone_overhead --t0 29   --t1 29.07 --res 1280x640 --tape out/m1/m1 --out /renders/c1_do
  node render-shot.mjs --shot shopfront_dolly --t0 40   --t1 40.07 --res 1280x640 --tape out/m1/m1 --out /renders/c1_sd'
```

QA (geometry, no render):
```sh
node qa/check-shot.mjs shots/m2_tram_tele.json shots/umbrella_crane.json shots/m2_driver_view.json --tape out/m1/m1
```

## Failure ledger

| # | frame | defect | severity | fixed |
|---|---|---|---|---|
| 1 | m2_tram_tele f0-f179 (all) | hero 100% occluded: camera (18.5,3.2,58.6) looks south across the Wing Kee block (box at 18.4,2.7,46.8) at the hero 27 m away | 4 | yes |
| 2 | m2_driver_view f0-f209 (all) | QA: follow target car3 on screen 0% of frames, size 0% - aim looks 10 m ahead of the car, outside the 60 deg frame | 3 | no (see cycle 4) |
| 3 | umbrella_crane t=26 f60 | big flat unlit wall face centre-left (day-row back, x 17..41, z=80); only low windows y<9, wall reads ~25% of frame | 2 | no (see cycle 3) |

## Fix 1 - m2_tram_tele camera behind Wing Kee

`src/living/shots/m2_tram_tele.json`: keys moved from `pos [18.5,3.2,58.6] target [14.2,1.1,31]` to
`pos [-16,2.6,32] target [14,1.1,31]` (on the main road, west of the crossing, looking east down it).

Re-render: same command with `--out /renders/c1_tt_after`, `--t0 18 --t1 24 --every 30`.

Before: `follow target occluded | FAIL | 100% of frames a collider blocks the line camera -> ped_hero`.
After:  `follow target occluded | PASS | 0% of frames a collider blocks the line camera -> ped_hero`
(also in frame 100%, size median 23.5%).
