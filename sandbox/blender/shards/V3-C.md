# V3 regen verification — shard C (S14-S18, shot1, shot2)

Generated 2026-12-16 in Docker (`ember3d-blender`, containers `regenreports-*`) from volume
`ember3d-restore`. SSIM = ffmpeg `ssim` All, 1280x640, vs film frames
(`/restore/film/frames/f%04d.png`; shot1/shot2 use `/restore/first10s/frames/`).
"old" = previous `setup_scene.py` renders (`/restore/blender-next/old/` canonical 14, else the
final-form shard render noted in `old_src`; `compare-cropR` = right half of the film|render
hstack in `/restore/blender/compare/`); "v3" = current `setup_scene.py` on the 5cfe601 exports
(`/restore/blender-next/v3final/` canonical, else `/restore/blender/v3C/`).
Full data: `/restore/blender-next/v3regen-ssim.tsv` (60 frames, 3 per shot).
Method check: canonical rows reproduce `SCENE-REPORT.md` v3-fidelity table to 4 dp
(e.g. S01 f94 0.8754->0.8987, S05 f1052 0.7560->0.9475, shot1 f94 0.5010, shot2 f244 v3 0.5826).

| shot | frame | old vs film | v3 vs film | delta v3-old | old vs v3 | old src |
|---|---|---|---|---|---|---|
| S14 | f2180 | 0.8219 | 0.8211 | -0.0009 | 0.9987 | shardE-final |
| S14 | f2246 | 0.8845 | 0.8840 | -0.0005 | 0.9990 | canon-old |
| S14 | f2312 | 0.8838 | 0.8830 | -0.0009 | 0.9985 | shardE-final |
| S15 | f2323 | 0.9112 | 0.9140 | +0.0027 | 0.9961 | shardE-final |
| S15 | f2426 | 0.9056 | 0.9073 | +0.0017 | 0.9936 | canon-old |
| S15 | f2529 | 0.8994 | 0.9016 | +0.0022 | 0.9931 | shardE-final |
| S16 | f2540 | 0.9206 | 0.9627 | +0.0421 | 0.9370 | shardF-base |
| S16 | f2609 | 0.9683 | 0.9687 | +0.0004 | 0.9988 | canon-old |
| S16 | f2679 | 0.9178 | 0.9593 | +0.0415 | 0.9403 | shardF-base |
| S17 | f2690 | 0.9882 | 0.9897 | +0.0015 | 0.9980 | shardF-base |
| S17 | f2763 | 0.9896 | 0.9906 | +0.0010 | 0.9973 | shardF-base |
| S17 | f2837 | 0.9814 | 0.9814 | +0.0000 | 0.9979 | shardF-base |
| S18 | f2848 | 0.9021 | 0.9529 | +0.0508 | 0.8629 | canon-old |
| S18 | f3262 | 0.9822 | 0.9919 | +0.0097 | 0.9876 | canon-old |
| S18 | f3677 | 0.5382 | 0.5385 | +0.0003 | 0.9999 | canon-old |
| shot1 | f5 | 0.8053 | 0.8061 | +0.0007 | 0.9985 | compare-cropR |
| shot1 | f94 | 0.5010 | 0.4967 | -0.0043 | 0.9459 | canon-old |
| shot1 | f182 | 0.4855 | 0.4834 | -0.0021 | 0.9230 | compare-cropR |
| shot2 | f193 | 0.5960 | 0.6226 | +0.0266 | 0.9347 | compare-cropR |
| shot2 | f244 | 0.5807 | 0.5826 | +0.0020 | 0.9953 | canon-old |
| shot2 | f294 | 0.5320 | 0.5913 | +0.0593 | 0.9052 | compare-cropR |
- mean v3 vs film: 0.8204 · mean delta: +0.0111 · worst v3 frames: shot1 f182 (0.4834), shot1 f94 (0.4967), S18 f3677 (0.5385)
- verdict: **fix — known gaps only; no new v3 regression beyond shot1 -0.004**

## Notes
- Rendered in this pass (missing v3): shot2 f193/f244/f294 from
  `/restore/gltf/first10s/shot2_crossing.glb` (into `/restore/blender/v3C/`); first attempt against
  `/restore/gltf/world3d/shot2.glb` failed (no such file) and was rerun from the first10s export.
- S16 f2540/f2679 gains (+0.042/+0.041) are against shardF *base* renders; canonical f2609 old
  already scored 0.9683, so treat the extended delta as base-vs-v3, not a v3 change.
- Known gaps (pre-existing in both old and v3, not v3 regressions): S14 floor-patch gap
  (0.821-0.884, ShardE), S18 f3677 title fade (0.538 both), shot1 f94/f182 ripple-scroll cost
  (-0.004/-0.002, cause unidentified per SCENE-REPORT), shot2 absolute 0.58-0.62 (v3 >= old at f244).
