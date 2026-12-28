# Watch loop 3 - cycle 1 (branch watch-loop-3, main 5fd9485)

Render, 1280x640, tape `out/m1/m1` (copy of `ember3d-restore:/restore/living/tape/m1`), Docker `ember3d-living:m2cov`, `--cpus 6`:

```sh
docker run --rm --name wl3-c1 --cpus 6 --memory 8g --shm-size 1g -e HOME=/tmp --user 501:20 \
  -v /tmp/WatchLoop3/src/living:/app/src/living -v /tmp/WatchLoop2/src/living/node_modules:/app/src/living/node_modules:ro \
  -v /tmp/WatchLoop3/renders:/renders ember3d-living:m2cov sh -c '
  cd /app/src/living
  node render-shot.mjs --shot umbrella_crane  --t0 21.5 --t1 21.6 --res 1280x640 --tape out/m1/m1 --out /renders/c1_uc
  node render-shot.mjs --shot tram_pov        --t0 24   --t1 24.1 --res 1280x640 --tape out/m1/m1 --out /renders/c1_tp
  node render-shot.mjs --shot m2_tram_tele    --t0 18   --t1 18.1 --res 1280x640 --tape out/m1/m1 --out /renders/c1_tt
  node render-shot.mjs --shot shopfront_dolly --t0 34   --t1 34.1 --res 1280x640 --tape out/m1/m1 --out /renders/c1_sd'
```

Luma is mean Y (0..255) of a PNG region via `ffmpeg -vf crop=...,signalstats,metadata=mode=print`.

## Failure ledger

| # | frame | defect | severity | fixed |
|---|---|---|---|---|
| A | umbrella_crane f1, tram_pov f1 | peds read as near-black cutouts | 2 | yes |
| B | m2_tram_tele f1 | flat unshaded car roof in the foreground | 2 | yes |
| C | shopfront_dolly f0 | Wing Kee window glow possibly over-bright | 1 | no - not a bug (numbers below) |
| D | all 12 shots | full QA re-run | - | PASS |

## A - peds black in night shots

Raycast (`probe-tmp.mjs`, in-page THREE.Raycaster) at umbrella_crane t=21.53: ped pixels hit `ped_torso`/`ped_arm`, material `#ffffff` roughness 0.85, instance colors `#23262e`, `#7a2f3a` etc. are applied (forcing them magenta lifts the region 21.2 -> 44.9), so the reported "no color" is not the cause. The coat/pants albedos have sRGB luma 26..111, and under the night rig they land within a few levels of the asphalt (model: coat 0.207 vs road 0.167 relative luminance).

Fix: `src/living/actors/pedestrians.js` body material gets an emissive floor `emissive: 0x141a20` (umbrella canopy, shaft unchanged).

Re-render: same command with `--out /renders/c1_uc_after`.

Before -> after, ped torso region `(360,175) 20x45`: YAVG 21.2 -> 31.3; region `(465,200) 15x40`: 20.0 -> 33.0. Ped silhouette now separates from the zebra and road.

## B - flat unshaded roof, m2_tram_tele f1

Raycast at (250,400), (400,410), (200,500): all hit `Scene/living.traffic/traffic.car1/Mesh`, material `#b4b8bc` (sedanSilver) with face normal `(0,1,0)` - it IS the nearest car's roof, as suspected. Its `metalness 0.4` with no scene environment map leaves the roof almost purely specular.

Fix: `src/living/actors/traffic.js` car body/roof `metalness 0.4 -> 0.1`.

Before -> after, roof region `(230,385) 240x60`: YAVG 34.9 -> 41.4 (YHIGH 56 -> 70). The roof now carries a diffuse term and shades with its normal.

## C - Wing Kee window glow (measured, not a bug)

shopfront_dolly t=40 f0: window panel `(520,370) 260x120` YAVG 167.2 (YMAX 201); sign text `(850,130) 280x45` YAVG 103.9 (YMAX 191). Ratio 1.6x, below the 2x threshold. The window is the lit watch display (`wkWindow`, 0xe8c88a emissive 0.85) and the sign is gold-on-green, dimmer by design. Closed: not a bug.

## D - full QA

```sh
node qa/check-shot.mjs shots/*.json --tape out/m1/m1 --out out/qa                      # geometry
node qa/check-shot.mjs shots/*.json --tape out/m1/m1 --out out/qa --images --res 320 --every 6
```

All 12 shots PASS (drone_overhead, m2_driver_view, m2_hero_follow, m2_low_reverse, m2_rush_preview, m2_stopline_low, m2_tram_tele, m2_wide_establish, shopfront_dolly, taxi_follow, tram_pov, umbrella_crane), geometry and image checks. Cycle 1 is NOT clean for the 2-clean-cycle rule: it carries fixes, which must be confirmed by a later render cycle.
