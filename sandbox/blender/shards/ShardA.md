# Shard A: S01, S02, S03

Renders: `render_shot.py` with no override file (extras-only defaults), 1280x640, 32 samples, `--cpus 2 --memory 4g`.
SSIM is ffmpeg `ssim` All against `/restore/film/frames/f%04d.png` (Blender frame = film frame).

| shot | frame | SSIM (defaults) | SSIM (final) |
|---|---|---|---|
| S01 | f5   | 0.9060 | 0.9060 |
| S01 | f94  | 0.8754 | 0.8754 |
| S01 | f182 | 0.8677 | 0.8677 |
| S02 | f193 | 0.9872 | 0.9872 |
| S02 | f296 | 0.9894 | 0.9894 |
| S02 | f399 | 0.9873 | 0.9873 |
| S03 | f410 | 0.9923 | 0.9923 |
| S03 | f494 | 0.9875 | 0.9875 |
| S03 | f579 | 0.9877 | 0.9877 |

Overrides: none. No `shots/S0[123].json` committed; the extras-only config is final for all three.

Outputs:
- `.blend` (saved at the mid frame, full range `frame0..frame1`, camera `Camera_<shot>`): `/restore/blender/blend/S0{1,2,3}.blend`, copied to `~/Downloads/ember3d-gltf/blend/`.
- Side-by-side film | render: `/restore/blender/compare/<shot>_f<frame>.png`. Raw renders: `/restore/blender/shardA/`.

## Remaining gaps
- S01 (0.87-0.91): side-by-side shows geometry, colours, window lights and grade matching. The loss is in the harbour water: the moon/street-light reflection streak and ripple pattern come from a UV-scrolled normal map, which the export stores at its t0 offset (texture animation has no channel; see SCENE-REPORT "Not reproduced"). The independent grain field adds the rest. No material/light override can fix a pattern-phase mismatch, so none was tried.
- S02, S03: >= 0.987 at all three frames; residual is grain and semi-transparent sky edges.
