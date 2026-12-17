# Watch loop 2 - cycle 4

Rotating set: m2_stopline_low (WARN carried from cycle 2's full QA run).

## Failure ledger

| # | frame | defect | severity | fixed |
|---|---|---|---|---|
| 1 | m2_stopline_low f0-f164 | `follow target occluded WARN 38%` - signal pole at (10, z 25.6) stands between camera (8.5, 0.55, 24.6) and the hero umbrella | 2 | yes |

## Fix - camera out of the pole line

`src/living/shots/m2_stopline_low.json`: keys `pos [8.5, 0.55, 24.6]` -> `[8.5, 0.55, 22.6]` (2 m north, on the sidewalk, still 0.55 m clearance).

```sh
node qa/check-shot.mjs shots/m2_stopline_low.json --tape out/m1/m1
node render-shot.mjs --shot m2_stopline_low --t0 18 --t1 18.05 --every 1 --res 1280x640 --tape out/m1/m1 --out /renders/c4_sl_before  # before (stash)
node render-shot.mjs --shot m2_stopline_low --t0 18 --t1 18.05 --every 1 --res 1280x640 --tape out/m1/m1 --out /renders/c4_sl_after   # after
```

Before f1: a signal pole crosses the hero's umbrella and body, another pole fills the right. After f1: hero with red umbrella clear on the zebra, poles at the right edge.
QA: `occluded WARN 38%` -> `PASS 0%`.
