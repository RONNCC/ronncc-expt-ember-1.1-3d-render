# ShardG: first10s shot1, shot2

Reference: `/restore/first10s/frames/f%04d.png` (restored three.js render). Blender frame = film frame. Frames: first+5, mid, last−5.
Metrics: SSIM = ffmpeg `ssim` All; SSIMb = SSIM after `gblur=sigma=1.5` on both (grain-insensitive); luma = mean Rec.601 luma film/render; ΔRGB = mean render−film (0–255).

| shot | frame | SSIM before | SSIM after | SSIMb before | SSIMb after | luma film/before/after | ΔRGB after |
|---|---|---|---|---|---|---|---|
| shot1 | 5 | 0.8053 | 0.8053 | 0.9693 | 0.9693 | 67.5/66.5/66.5 | −1.0/−1.0/−1.0 |
| shot1 | 94 | 0.5010 | 0.5010 | 0.7247 | 0.7247 | 70.5/68.9/68.9 | −1.6/−1.5/−1.5 |
| shot1 | 182 | 0.4855 | 0.4855 | 0.6927 | 0.6927 | 69.6/67.9/67.9 | −1.8/−1.8/−1.7 |
| shot2 | 193 | 0.5960 | **0.6212** | 0.8643 | **0.9018** | 32.9/38.5/34.1 | +1.6/+0.9/+1.0 |
| shot2 | 244 | 0.5473 | **0.5807** | 0.7926 | **0.8421** | 36.3/41.8/36.5 | +0.3/+0.0/+0.4 |
| shot2 | 294 | 0.5320 | **0.5885** | 0.7627 | **0.8412** | 34.7/41.4/35.7 | +1.4/+0.9/+0.8 |

Strips (film | before | after): `/restore/blender/compare/shot1_f{5,94,182}.png`, `shot2_f{193,244,294}.png`.
Blends: `/restore/blender/blend/shot{1,2}.blend` and `~/Downloads/ember3d-gltf/blend/`.

## Overrides
- shot1: none. Colour already matches (≤2/255 luma). Grain off (`post.grainSigma255: 0`, render only) at f94: SSIM 0.5010 → 0.5538, so ~0.05 is independent grain. Exposure 1.03 got worse (0.5014, darker at 8 samples — not kept).
- shot2 (`shots/shot2.json`):
  - `lights.shadows.shot2_DirectionalLight69: true` — film has umbrella/pedestrian cast shadows from the key sun; render was 5–7 luma too bright without them. Biggest gain.
  - `materials.shot2_Mesh75_mat.alpha: 0.08` — puddle ripple rings render as bright full rings; film shows them faint/small (animated scale/fade not exported). Small gain (0.5781 → 0.5805 at 8 samples).

## Remaining gaps
- shot1 f5 is good (0.97 blurred); SSIM decays to ~0.49 by mid/end: UV-scroll water ripple + mist drift frozen at t0 (no export channel), plus independent grain.
- shot2: Blender shadows are sharp; three's are soft (PCF) — no sun-angle key in the override schema. Ripple ring scale/fade animation not exported. Tilt-blur DOF band not built.
- Proposal (generic, not done): add `lights.angle` (sun soft radius) to the schema for shot2's soft shadows.

## Release mp4 vs restored render
`/restore/first10s/ref/recreated_first10s_sandbox.mp4` (1280x640, 300 frames, frame n = film frame) vs restored frames: SSIM 0.36–0.39, SSIMb 0.55–0.59. Release is a different grade: shot1 ≈6–10 luma darker and much less blue (ΔRGB ≈ −3/−12/−25); shot2 ≈4–9 luma brighter and bluer (+0/+7/+11). So the restored render is not a pixel match to the release; Blender was tuned to the restored render.
