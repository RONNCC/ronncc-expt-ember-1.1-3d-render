# ShardD: S10, S11, S12

SSIM is ffmpeg `ssim` All, film frame vs render at 1280x640, 32 samples. Frames are film frame numbers (first+5, mid, last-5).

| shot | frame | extras only | with override |
|---|---|---|---|
| S10 | 1625 | 0.9746 | (none) |
| S10 | 1680 | 0.9669 | (none) |
| S10 | 1734 | 0.9700 | (none) |
| S11 | 1745 | 0.7408 | **0.9587** |
| S11 | 1792 | 0.7365 | **0.9575** |
| S11 | 1839 | 0.9823 | 0.9817 |
| S12 | 1850 | 0.9876 | (none) |
| S12 | 1897 | 0.9885 | (none) |
| S12 | 1944 | 0.9892 | (none) |

## Overrides

- **S11** `shots/S11.json`: `alleyGap/Sprite_9_sprite` alpha 0.45 → 0.32. The 11x7 m warm glow sprite in the alley gap covers the frame in the first half of the shot and tints it brown. Sweep at f1745 (8 samples): hide 0.55, 0.06 0.71, 0.12 0.84, 0.20 0.93, 0.25 0.95, **0.32 0.959**, 0.38 0.948, 0.45 0.74.
- **S10**: no override. The window-glow materials (`street.canyon/*` emissive 0.55, blended glow quads 1.8–2.0) already match the film; the render is not over-bright.
- **S12**: no override. The instanced canopy leaves render as in the film.

## Remaining gaps

- S11 sprite: three's `Sprite` always faces the camera; the glTF quad keeps one fixed rotation. The camera move changes the quad's projected coverage, so no single alpha is exact for the whole shot. The alpha is a fit, not a mapping. A generic fix would add a Track To / billboard constraint to `*_sprite` nodes in setup_scene.py.
- S10/S11: rain streak shimmer and texture UV drift (ferry track) are not exported (see SCENE-REPORT "Not reproduced").

Files: `/restore/blender/blend/S1{0,1,2}.blend` (also `~/Downloads/ember3d-gltf/blend/`), compares `/restore/blender/compare/S1x_f<frame>.png` (film | extras-only [| override]).
