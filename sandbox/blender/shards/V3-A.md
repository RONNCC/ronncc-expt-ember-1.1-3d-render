# V3 regen verification — shard A (S01-S07)

Generated 2026-12-16 in Docker (`ember3d-blender`, containers `regenreports-*`) from volume
`ember3d-restore`. SSIM = ffmpeg `ssim` All, 1280x640, vs film frames
(`/restore/film/frames/f%04d.png`; shot1/shot2 use `/restore/first10s/frames/`).
"old" = previous `setup_scene.py` renders (`/restore/blender-next/old/` canonical 14, else the
final-form shard render noted in `old_src`; `compare-cropR` = right half of the film|render
hstack in `/restore/blender/compare/`); "v3" = current `setup_scene.py` on the 5cfe601 exports
(`/restore/blender-next/v3final/` canonical, else `/restore/blender/v3A/`).
Full data: `/restore/blender-next/v3regen-ssim.tsv` (60 frames, 3 per shot).
Method check: canonical rows reproduce `SCENE-REPORT.md` v3-fidelity table to 4 dp
(e.g. S01 f94 0.8754->0.8987, S05 f1052 0.7560->0.9475, shot1 f94 0.5010, shot2 f244 v3 0.5826).

| shot | frame | old vs film | v3 vs film | delta v3-old | old vs v3 | old src |
|---|---|---|---|---|---|---|
| S01 | f5 | 0.9060 | 0.9061 | +0.0002 | 0.9980 | shardA |
| S01 | f94 | 0.8754 | 0.8987 | +0.0233 | 0.9649 | canon-old |
| S01 | f182 | 0.8677 | 0.9007 | +0.0330 | 0.9533 | shardA |
| S02 | f193 | 0.9872 | 0.9872 | +0.0000 | 1.0000 | shardA |
| S02 | f296 | 0.9894 | 0.9894 | +0.0000 | 1.0000 | shardA |
| S02 | f399 | 0.9873 | 0.9873 | -0.0000 | 1.0000 | shardA |
| S03 | f410 | 0.9923 | 0.9922 | -0.0000 | 0.9980 | shardA |
| S03 | f494 | 0.9875 | 0.9877 | +0.0001 | 0.9977 | shardA |
| S03 | f579 | 0.9877 | 0.9880 | +0.0003 | 0.9975 | shardA |
| S04 | f590 | 0.9592 | 0.9593 | +0.0001 | 0.9970 | compare-cropR |
| S04 | f652 | 0.9511 | 0.9507 | -0.0004 | 0.9974 | compare-cropR |
| S04 | f714 | 0.9592 | 0.9590 | -0.0002 | 0.9967 | compare-cropR |
| S05 | f725 | 0.9712 | 0.9854 | +0.0142 | 0.9843 | compare-cropR |
| S05 | f888 | 0.9780 | 0.9820 | +0.0039 | 0.9894 | compare-cropR |
| S05 | f1052 | 0.7560 | 0.9475 | +0.1915 | 0.8033 | canon-old |
| S06 | f1063 | 0.9481 | 0.9482 | +0.0001 | 0.9999 | compare-cropR |
| S06 | f1143 | 0.9536 | 0.9536 | +0.0000 | 1.0000 | compare-cropR |
| S06 | f1224 | 0.9533 | 0.9534 | +0.0001 | 0.9999 | compare-cropR |
| S07 | f1235 | 0.9786 | 0.9786 | +0.0000 | 1.0000 | shardC-base |
| S07 | f1278 | 0.9786 | 0.9786 | +0.0000 | 1.0000 | shardC-final |
| S07 | f1322 | 0.9787 | 0.9787 | +0.0000 | 1.0000 | shardC-base |
- mean v3 vs film: 0.9625 · mean delta: +0.0127 · worst v3 frames: S01 f94 (0.8987), S01 f182 (0.9007), S01 f5 (0.9061)
- verdict: **pass (known S01 water-phase gap)**

## Notes
- Rendered in this pass (missing v3, `render_shot.py` + current setup_scene.py, gltf/world3d glbs):
  S06 f1063/f1143/f1224, S07 f1235/f1278/f1322 (into `/restore/blender/v3A/`), S04 f714.
- S01: gains at f94/f182 from the harbour uvTracks ripple scroll (canonical), f5 unchanged.
  Absolute ~0.87-0.91 remains the known water-pattern-phase gap, not a v3 regression.
- S05 f1052: +0.192 (day-sky dome fix). S02/S03/S06/S07: v3 approx old (old-vs-v3 >= 0.997).
