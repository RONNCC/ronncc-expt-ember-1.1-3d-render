# ShardB: S04, S05, S06

SSIM (ffmpeg `ssim` All) against the film frame, 1280x640, 32 samples. "before" = extras only (no override file), "after" = with `shots/<shot>.json`.
Compare strips (film | before | after): `/restore/blender/compare/<shot>_f<frame>.png`. Blends: `/restore/blender/blend/S0{4,5,6}.blend` and `~/Downloads/ember3d-gltf/blend/`.

| shot | frame | before | after |
|---|---|---|---|
| S04 | f0590 | 0.9592 | 0.9592 |
| S04 | f0652 | 0.9511 | 0.9511 |
| S04 | f0714 | 0.9592 | 0.9592 |
| S05 | f0725 | 0.9712 | 0.9712 |
| S05 | f0888 | 0.9780 | **0.9820** |
| S05 | f1052 | 0.7126 | **0.7560** |
| S06 | f1063 | 0.9481 | 0.9481 |
| S06 | f1143 | 0.9536 | 0.9536 |
| S06 | f1224 | 0.9533 | 0.9533 |

## Overrides

- **S04**: none. Lights ×0.85 (render is ~2 luma brighter) dropped f0652 to 0.9426.
- **S05** (`shots/S05.json`): night→day blend. The export tracks only the hemi intensity (0.5→1.7, film f877–f935); three also cross-fades the hemi sky/ground colours to the day values (S06's `tram3d/HemisphereLight_196`). Emulated with two hemi lights: the night one with track `I·(1−s)` and a `..._day` copy with day colours and track `I·s`, `s=(I−0.5)/1.2`. Exact if three lerps colours linearly.
- **S06**: none. Point/spot ×1.5 left f1143 unchanged (the bright floor patch bottom-right is not from a point/spot light).

## Remaining gaps

- **S05 day half (f877+)**: `scene.background` also fades from night `#182228` to the day sky (film sRGB 182,208,224 ≈ linear 0.468,0.630,0.745). Overrides cannot animate the background. With a static day background f1052 reaches 0.9487, but night frames break, so the night background ships. The v3 regeneration will take the day blend from extras (exporter emits `backgroundTrack` + hemi colour tracks; setup_scene keyframes them); then the S05 hemi override can be dropped.
- **S04**: passers-by outside the tram window move differently (texture/UV animation not exported); render slightly brighter.
- **S06**: missing bright floor pool bottom-right and the lightbox is a touch dimmer; source unidentified (likely point-light decay/range, which Blender cannot reproduce).
