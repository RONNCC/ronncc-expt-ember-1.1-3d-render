# Watch loop - cycle 1

Render (alternating cycles: M2 EDL + single shots), 1280x640, tape `out/m1/m1` (copy of `ember3d-restore:/restore/living/tape/m1`).

```sh
# M2 EDL
node farm.mjs --edl edits/m2.json --res 1280x640 --workers 2 --out out/farm --cpus 6
# single shots
node render-shot.mjs --shot umbrella_crane --t0 17.5 --t1 29.5 --res 1280x640 --tape out/m1/m1 --out out/cyc1_uc
node render-shot.mjs --shot shopfront_dolly --t0 34 --t1 46 --res 1280x640 --tape out/m1/m1 --out out/cyc1_sd
node render-shot.mjs --shot m2_hero_follow --t0 24 --t1 27 --res 1280x640 --tape out/m1/m1 --out out/cyc1_hf
node render-shot.mjs --shot m2_wide_establish --res 1280x640 --tape out/m1/m1 --out out/cyc1_we --t0 16.8 --t1 16.8334
node render-shot.mjs --shot m2_driver_view --res 1280x640 --tape out/m1/m1 --out out/cyc1_dv --t0 22 --t1 22.0334
```

Note: tape path must be `<dir>/m1` (render-shot appends `.tape.json`). `--tape out/m1` renders an empty world (no actors); first pass was discarded for that reason.

## Failure ledger

| # | frame | defect | severity | fixed |
|---|---|---|---|---|
| 1 | m2_driver_view f90 (t=22) | driver POV eye offset `[0.3,1.25,-0.4]` sits inside the car cabin: lower 3/4 of frame is the car's own glass slab, scene hidden | high | yes |
| 2 | m2_wide_establish f84 | ped_034 enters the right frame edge and is half-clipped for ~12 frames | low | no (framing, subject crosses edge) |
| 3 | umbrella_crane f150+ | hero ped (red umbrella) is far from the follow target (camera keys over-drive the crane); hero leaves frame by f300 | low | no (shot design) |
| 4 | m2_hero_follow f0-f89 | two peds project within 20 px of the left edge | low | no |
| 5 | shopfront_dolly | background softening is the shot's DoF (focus rack 1.4 -> 6); not a defect | - | - |

## Fix 1 - driver POV inside car

File `src/living/shots/m2_driver_view.json`. Eye at local `[0.3,1.25,-0.4]` is inside every car variant's cabin box (cabin spans x -1.4..1.0 for a 4.7 m car). Moved eye to `[3.4,1.25,-0.4]` (ahead of the hull, look `[13.4,1.25,-0.4]`), applied to both the `follow` block and the `rig` block.

Re-render:

```sh
node render-shot.mjs --shot m2_driver_view --res 1280x640 --tape out/m1/m1 --out out/cyc1_dvfix --t0 22 --t1 22.0334
```

Before: uniform dark slab over ~75% of the frame. After: street, zebra, hero with red umbrella at the crossing, shopfronts. Frame pixel mean in the slab area rose from near-black to full scene detail (visual diff, no SSIM: before frame is featureless).
