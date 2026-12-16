# ShardE: S13, S14, S15

SSIM (ffmpeg `ssim` All, film frame vs render, 1280×640, 32 samples). Before = extras only, after = `shots/<shot>.json`.

| shot | frame | before | after |
|---|---|---|---|
| S13 | f1955 | 0.9444 | 0.9445 |
| S13 | f2062 | 0.9554 | **0.9576** |
| S13 | f2169 | 0.9643 | **0.9647** |
| S14 | f2180 | 0.8219 | 0.8219 |
| S14 | f2246 | 0.8845 | 0.8845 |
| S14 | f2312 | 0.8838 | 0.8838 |
| S15 | f2323 | 0.8798 | **0.9112** |
| S15 | f2426 | 0.8755 | **0.9056** |
| S15 | f2529 | 0.8684 | **0.8994** |

Overrides (same file for all three shots):
- `canopyLeaves_mat` Base Color `[0.042, 0.080, 0.034]`. The glb has no baseColorFactor on the instanced leaves, so they import white; three tints them per instance (instanceColor), which the export does not carry. The value is the banyan canopy green.
- `redReflection_mat`, `tealReflection_mat` hidden. These unlit BLEND puddle reflections render as solid red/teal blobs in Blender (S15 bottom, S13 top-left); the film shows nothing there.

Tried and rejected: `lights.byName["extA/PointLight_2"]: 1.5` (S14 +0.001, S15 −0.004, noise level).

Outputs: `/restore/blender/blend/S1{3,4,5}.blend` (+ `~/Downloads/ember3d-gltf/blend/`), saved at the mid frame, range frame0..frame1, `Camera_S1x`. Strips film | before | after: `/restore/blender/compare/<shot>_f<frame>.png`.

Remaining gaps:
- S14 (0.82–0.88): the floor plaque's lighting gradient. The film hotspot is broader and further left; Blender point lights are always d⁻² and ignore three's decay/`range` (extA/PointLight_2, 220 cd, range 60). Needs a generic decay fix in setup_scene.py (e.g. light falloff node per material), not an override.
- S15: near floor brighter in film, same decay cause. Leaf positions/colours vary per instance in film.
- S13: wet pavement reflection pattern drifts (UV-offset animation not exported). S13 has 2 opacityTracks; if they belong to the hidden reflection mats, those fade-ins are lost (film shows none visible at the sampled frames).
