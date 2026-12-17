# Watch loop 3 - cycle 4 (branch watch-loop-3)

Rotating set rendered at 1280x640, tape `out/m1/m1`, same docker command as cycle 1:

```sh
  node render-shot.mjs --shot shopfront_dolly --t0 44 --t1 44.1 --res 1280x640 --tape out/m1/m1 --out /renders/c4_sd
  node render-shot.mjs --shot m2_low_reverse --t0 25 --t1 25.1 --res 1280x640 --tape out/m1/m1 --out /renders/c4_lr
  node render-shot.mjs --shot m2_rush_preview --t0 15 --t1 15.1 --res 1280x640 --tape out/m1/m1 --out /renders/c4_rp
```

## Failure ledger

| # | frame | defect | severity | fixed |
|---|---|---|---|---|
| 1 | m2_rush_preview f1 | tram rear face is an unbroken flat panel, no glazing or trim | 2 | yes |

## Fix 1 - tram rear glazing

Raycast at (600,200), (700,300), (560,120): all `living.traffic` tram body, material `#d8cdb2` (cream), normal `(-1,0,0)`, 7 m away. The tram had cab glazing only on the front (`+x`); the rear face (`-x`), which most shots see, was bare cream painted over the warm saloon box.

`src/living/actors/traffic.js`: the cab-glazing loop now adds the two glazed bands at both ends (`±L/2`, rotated to face outward) instead of the front only.

Re-render: same command with `--out /renders/c4_rp_after`.

Before -> after, rear face `(520,120) 200x280`: YAVG 117.4 -> 116.2 (mean barely moves, as expected for a translucent glass plane over the same lit saloon). Visually: before the face is one flat cream-green panel with two headlamp dots; after it shows two darker glazed bands with the saloon lit behind them, matching the tram's side bands.

## Do-not-regress check

shopfront_dolly f1 (t=44): Wing Kee sign, massing, watch display and the ped row all unchanged; m2_low_reverse f1: hero umbrella red, zebra, peds with coat colors, lit shopfronts intact. No new failure in either.

Cycle 4 is not clean (carries a fix).
