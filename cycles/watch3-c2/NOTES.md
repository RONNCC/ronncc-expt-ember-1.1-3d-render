# Watch loop 3 - cycle 2 (branch watch-loop-3, 48c43e4)

Rotating set rendered at 1280x640, tape `out/m1/m1`, same docker command as cycle 1:

```sh
  node render-shot.mjs --shot tram_pov        --t0 25 --t1 25.1 --res 1280x640 --tape out/m1/m1 --out /renders/c2_tp
  node render-shot.mjs --shot m2_hero_follow  --t0 24 --t1 24.1 --res 1280x640 --tape out/m1/m1 --out /renders/c2_hf
  node render-shot.mjs --shot taxi_follow     --t0 30 --t1 30.1 --res 1280x640 --tape out/m1/m1 --out /renders/c2_tf
```

## Failure ledger

| # | frame | defect | severity | fixed |
|---|---|---|---|---|
| 1 | taxi_follow f1 | taxi roof carries a bright specular blob | 1 | no - measured, not a bug |

## Cycle 1 fixes confirmed

- tram_pov f1: peds keep their silhouettes; front ped torso `(690,420) 30x50` YAVG 36.7 (cycle 1 before the fix the same figure read 32.7 against a street of 26.4).
- umbrella_crane / m2_tram_tele after-frames hold the cycle-1 numbers.

## 1 - taxi roof highlight (measured)

Raycast at (700,370), (640,380), (740,400): `traffic.<taxi>` roof mesh, material `#eeeeea`, normal `(0,1,0)`, roughness 0.35, metalness 0.1. Roof region `(640,360) 160x60`: YAVG 176.9, YMAX 222. The blown threshold in QA is 235 (pixel) / 250 (blownFrac), so the roof is not blown: it is a near-white albedo plus the sodium street lamp's specular lobe, with a visible gradient (YMIN 78 .. YMAX 222). Accepted look, no change.

Cycle 2 is clean: no new real failure.
