# Glint: S16 moon glint override (S16, S17, S18 check)

The S16 "moon glint on the sea" is the scene fill light (`DirectionalLight_1`) reflecting at a grazing angle off the ext-B ground. The ground materials are `extB/Mesh_3_mat` and `worldfillExtB/Mesh_0_mat` (roughness 0.75; cause in `sandbox/gltf/REPORT.md`). EEVEE's sun specular on that rough dielectric is about 4× weaker than three's GGX. `shots/S16.json` sets both materials to Roughness 0.65 and Specular IOR Level 3.0 (F0 ≈ 0.24 instead of 0.04).

ffmpeg SSIM (All) against the film frame. Final numbers are at full 1280×640 and 32 samples, using `render_shot.py` at repo HEAD on `/restore/gltf/world3d/S16.glb` (material names and values are the same in the v3 `/restore/gltf-next`). "Glint box" is the mean luma of x 330–735, y 115–170.

| shot | frame | before | after | glint box before / after / film |
|---|---|---|---|---|
| S16 | 2540 | 0.9206 | **0.9625** | 12.6 / 40.0 / 42.7 |
| S16 | 2609 | 0.9267 | **0.9683** | 10.4 / 39.7 / 42.4 |
| S16 | 2679 | 0.9178 | **0.9590** | 9.8 / 37.6 / 39.3 |
| S17 | 2690 / 2763 / 2837 | 0.9812 / 0.9859 / 0.9791 (half res) | unchanged | the ground is not in view; no override |
| S18 | 2848 | 0.9021 | 0.9525 (not committed) | — |
| S18 | 3262 | 0.9818 (half res) | unchanged | — |

## Tuning (half res 640×320, 8 samples, S16 f2609, before 0.9205)

- **Roughness only.** 0.65 → 0.883, 0.6 → 0.873, 0.55 → 0.857 (box 39.9), 0.5 → 0.831. Roughness alone brings the box to the film's level but darkens the near ext-B ground on the right (row bands 4–8 fall from 0.98 to 0.92). Matching the box this way lowers SSIM overall.
- **Specular IOR Level at roughness 0.75.** 1.0 → 0.947, 2.0 → 0.933, 4.0 → 0.876.
- **Grid of roughness {0.6, 0.62, 0.65, 0.68, 0.7, 0.75} × IOR Level {1–5}.** The best result is 0.65 / 3.0 at 0.9656 (box 39.7). The next best are 0.65 / 2.5 (0.963) and 0.65 / 3.5 (0.963, box 43.6). It also gives the best result on f2540 and f2679 (half res 0.959 / 0.957, against 0.952 / 0.949 for 0.7 / 2.0).

Renders and the strip (film | before | after) are in `/restore/blender-next/glint/`:
- `f16-none/`, `f16-c1/`: full res
- `h*/`: half res
- `S16_f2609_strip.png`: the strip

## S18 recommendation (not applied)

Add the same two material entries to `shots/S18.json`, next to the title-fade `opacityTracks`:
- f2848 rises from 0.9021 to 0.9525. The "teal haze top-left" that ShardF listed is this same glint.
- f3262 is unchanged.
- f3677 was not rendered with the merged file. [INFERENCE] It is unaffected because ext-B's lights are at 0 after 105 s.
