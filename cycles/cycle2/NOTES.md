# Watch loop - cycle 2 (partial)

After the other lanes' PRs (#16-#18) merged, branch rebuilt on `origin/main` (769978c).

Re-render:

```sh
node src/living/render-shot.mjs --shot umbrella_crane --t0 22 --t1 26 --res 1280x640 --tape src/living/out/m1/m1 --out src/living/out/c2_uc
node src/living/render-shot.mjs --shot shopfront_dolly --t0 34 --t1 46 --res 1280x640 --tape src/living/out/m1/m1 --out src/living/out/c2_sd
```

## Failure ledger

| # | frame | defect | severity | fixed |
|---|---|---|---|---|
| 1 | umbrella_crane f75 (t=24) | large unlit blank facade centre-right; a windowless wall face fills ~25% of the frame | low | no - could be a legitimately blank rear face; needs raycast to confirm which object |

No new high/medium defect confirmed. The cycle-1 driver-POV fix (PR #19) still stands.
Run stopped on the session budget mid-cycle: cycles 3-6 (the 2-clean-cycles evidence) were not rendered.
