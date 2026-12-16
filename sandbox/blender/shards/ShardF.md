# ShardF: S16, S17, S18

ffmpeg SSIM (All) against the film frame, full 1280x640, 32 samples. "Before" = `render_shot.py` with extras only; "after" = with `shots/<shot>.json`.

| shot | frame | before | after |
|---|---|---|---|
| S16 | 2540 | 0.9206 | (no override) |
| S16 | 2609 | 0.9267 | (no override) |
| S16 | 2679 | 0.9178 | (no override) |
| S17 | 2690 | 0.9882 | (no override) |
| S17 | 2763 | 0.9896 | (no override) |
| S17 | 2837 | 0.9814 | (no override) |
| S18 | 2848 | 0.9021 | 0.9021 |
| S18 | 3262 | 0.9822 | 0.9822 |
| S18 | 3677 | 0.5136 | **0.5382** |

Outputs: `/restore/blender/blend/S1{6,7,8}.blend` (also `~/Downloads/ember3d-gltf/blend/`), strips `/restore/blender/compare/S1x_f<frame>.png` (film | render, S18: film | before | after).

## Override: S18 title fade (`shots/S18.json`)

The title card (`extc/Mesh_55_mat`, unlit canvas texture, opacity track fading 1 → 0.08 over the last ~40 frames) rendered ~4x too bright at f3677: film max luma 24, render 99. Cause is the known "not reproduced" item: world3d three blends transparents in display space (`a·sRGB(ACES(c))`), Blender tone-maps the premultiplied colour (`sRGB(ACES(a·c))`), and ACES+sRGB is far from linear at small values. The override replaces that material's opacity track with `a'` solved per frame so that `sRGB(ACES(a'·c)) = a·sRGB(ACES(c))` for the text colour (233,225,207), using three's ACES fit at exposure 1.25. After: max luma 30 (film 24). The rest of f3677 is near-black, so its SSIM is dominated by independent grain.

## Remaining gaps

- **Generic: display-space alpha blending.** Every world3d fade of a bright transparent (here all 35 extC opacity tracks, the extB→extC switch near frame index ~700) has the same error. A per-colour track fix only works for flat-coloured materials. Proposed generic fix for setup_scene.py (not applied): for world3d, render BLENDED materials into a separate view layer and composite them after the `ThreeACESFilmic` group with `alpha·tonemapped`, or, cheaper, apply the same `a → a'` inversion per material from its base colour inside `opacityTracks`.
- **S16 moon glint on the sea** (left horizon) is missing; it is the main S16 loss (0.92). Roughness overrides on `extB/Mesh_4_mat` / `worldfillExtB/Mesh_1_mat` (0.5, 0.4) changed no pixel, so the glint is not those surfaces' sun specular as Blender sees it; likely direction of a three DirectionalLight (target vs node rotation) or a texture not in the export. Not resolved within budget.
- **S18 f2848** (0.90): film has a soft teal sky haze top-left that the render lacks (canvas/sky texture drift, not exported).
- **Title font:** the title texture is the canvas baked at export; on the export Mac Georgia was unavailable, so the Latin subtitle uses a fallback font in both film and glb. Nothing to fix in Blender.
