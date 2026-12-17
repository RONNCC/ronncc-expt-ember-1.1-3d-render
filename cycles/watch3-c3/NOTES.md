# Watch loop 3 - cycle 3 (branch watch-loop-3)

Rotating set rendered at 1280x640, tape `out/m1/m1`, same docker command as cycle 1:

```sh
  node render-shot.mjs --shot drone_overhead    --t0 29 --t1 29.1 --res 1280x640 --tape out/m1/m1 --out /renders/c3_do
  node render-shot.mjs --shot m2_wide_establish --t0 20 --t1 20.1 --res 1280x640 --tape out/m1/m1 --out /renders/c3_we
  node render-shot.mjs --shot m2_stopline_low   --t0 18 --t1 18.1 --res 1280x640 --tape out/m1/m1 --out /renders/c3_sl
```

## Failure ledger

| # | frame | defect | severity | fixed |
|---|---|---|---|---|
| - | - | no new real failure | - | - |

Checked against the do-not-regress list: night teal/amber palette holds, roof mass reads from above (drone_overhead), zebra ochre and street grid legible, pedestrian silhouettes separate from the street in all three frames, Wing Kee massing unchanged, no blown or black frame.

Cycle 3 is clean (1 of 2).
