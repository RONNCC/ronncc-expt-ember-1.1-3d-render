# ShardC — S07, S08, S09

Extras-only defaults (no override file), full 1280×640, 32 samples. SSIM = ffmpeg `ssim` All vs `/restore/film/frames/f%04d.png`.

| shot | frame | defaults | tried override | result |
|---|---|---|---|---|
| S07 | 1235 | 0.9786 | — | — |
| S07 | 1278 | 0.9786 | — | — |
| S07 | 1322 | 0.9787 | — | — |
| S08 | 1333 | 0.9653 | — | — |
| S08 | 1436 | 0.9341 | — | — |
| S08 | 1539 | 0.9302 | `lights.point` 0.7 | 0.9302 (no change) |
| S09 | 1550 | 0.9707 | — | — |
| S09 | 1582 | 0.9567 | — | — |
| S09 | 1614 | 0.9137 | `lineWidthPx` 0.6 | 0.9145 (+0.0008, noise level) |

No override files committed: nothing beat the extras-only setup by a meaningful margin. S08's 18 opacity tracks (bank/shop morph) render correctly at all three frames.

Outputs: `/restore/blender/blend/S0{7,8,9}.blend` (+ `~/Downloads/ember3d-gltf/blend/`), compares `/restore/blender/compare/S07_f1278.png`, `S08_f1436.png`, `S09_f1582.png` (film | render).

## Remaining gaps
- **Rain and grain**: rain streak positions and film grain are random per run, independent of the film's. These dominate the residual (S08/S09 late frames have heavy rain on screen).
- **S08 street glow under the umbrella**: the film shows a narrow bright streak on the wet street; Blender's is wider and dimmer. Scaling `extB/PointLight_2` (0.7×) changes nothing (that light is off screen), so the glow comes from specular on the street material, not light energy. Not fixable via overrides without a reference for the three.js specular lobe.
