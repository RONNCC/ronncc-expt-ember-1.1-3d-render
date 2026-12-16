# V3 regen verification — shard B (S08-S13)

Generated 2026-12-16 in Docker (`ember3d-blender`, containers `regenreports-*`) from volume
`ember3d-restore`. SSIM = ffmpeg `ssim` All, 1280x640, vs film frames
(`/restore/film/frames/f%04d.png`; shot1/shot2 use `/restore/first10s/frames/`).
"old" = previous `setup_scene.py` renders (`/restore/blender-next/old/` canonical 14, else the
final-form shard render noted in `old_src`; `compare-cropR` = right half of the film|render
hstack in `/restore/blender/compare/`); "v3" = current `setup_scene.py` on the 5cfe601 exports
(`/restore/blender-next/v3final/` canonical, else `/restore/blender/v3B/`).
Full data: `/restore/blender-next/v3regen-ssim.tsv` (60 frames, 3 per shot).
Method check: canonical rows reproduce `SCENE-REPORT.md` v3-fidelity table to 4 dp
(e.g. S01 f94 0.8754->0.8987, S05 f1052 0.7560->0.9475, shot1 f94 0.5010, shot2 f244 v3 0.5826).

| shot | frame | old vs film | v3 vs film | delta v3-old | old vs v3 | old src |
|---|---|---|---|---|---|---|
| S08 | f1333 | 0.9653 | 0.9651 | -0.0002 | 0.9998 | shardC-base |
| S08 | f1436 | 0.9341 | 0.9342 | +0.0000 | 0.9998 | canon-old |
| S08 | f1539 | 0.9302 | 0.9302 | +0.0000 | 0.9999 | shardC-base |
| S09 | f1550 | 0.9707 | 0.9707 | -0.0000 | 1.0000 | shardC-base |
| S09 | f1582 | 0.9567 | 0.9567 | -0.0000 | 1.0000 | shardC-final |
| S09 | f1614 | 0.9137 | 0.9137 | +0.0000 | 1.0000 | shardC-base |
| S10 | f1625 | 0.9746 | 0.9779 | +0.0033 | 0.9896 | shardD-base |
| S10 | f1680 | 0.9669 | 0.9681 | +0.0011 | 0.9810 | shardD-base |
| S10 | f1734 | 0.9700 | 0.9665 | -0.0035 | 0.9779 | shardD-base |
| S11 | f1745 | 0.9587 | 0.9602 | +0.0015 | 0.9964 | shardD-final |
| S11 | f1792 | 0.9575 | 0.9594 | +0.0020 | 0.9980 | canon-old |
| S11 | f1839 | 0.9817 | 0.9862 | +0.0045 | 0.9922 | shardD-final |
| S12 | f1850 | 0.9876 | 0.9876 | -0.0000 | 0.9978 | shardD-base |
| S12 | f1897 | 0.9885 | 0.9884 | -0.0001 | 0.9979 | shardD-base |
| S12 | f1944 | 0.9892 | 0.9890 | -0.0002 | 0.9979 | shardD-base |
| S13 | f1955 | 0.9445 | 0.9704 | +0.0259 | 0.9745 | shardE-final |
| S13 | f2062 | 0.9576 | 0.9801 | +0.0225 | 0.9653 | shardE-final |
| S13 | f2169 | 0.9647 | 0.9655 | +0.0008 | 0.9993 | shardE-final |
- mean v3 vs film: 0.9650 · mean delta: +0.0032 · worst v3 frames: S09 f1614 (0.9137), S08 f1539 (0.9302), S08 f1436 (0.9342)
- verdict: **pass**

## Notes
- Rendered in this pass (missing v3): S09 f1582, S10 f1625/f1680, S11 f1745/f1792,
  S12 f1850/f1897, S13 f1955/f2062 (into `/restore/blender/v3B/`).
- No shot regresses by more than 0.0035. S13 gains +0.026/+0.023 at f1955/f2062 vs shardE-final;
  S10/S11 small gains (+0.001..+0.004) except S10 f1734 -0.0035 (noise level).
- Lowest absolute: S09 f1614 0.9137 (unchanged from old; pre-existing residual).
