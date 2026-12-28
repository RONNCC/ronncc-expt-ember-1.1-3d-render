# PIL lane restore report — `render_first10s.py` (2D first 10 s)

The script is now `archive/render_first10s.py`.

Restored 2026-12-15 into Docker volume `ember3d-restore` at `/restore/pil/`.

## Result

The 2D film is **bit-exact** when decoded. All 300 decoded frames match the release
asset.

| Check | Release `artifacts-2026-12-13/recreated_first10s.mp4` | Restored `recreated_first10s.restored.mp4` |
|---|---|---|
| Size (bytes) | 36,054,564 | 36,054,564 |
| md5 | `cdbdb8412034ccf4cc80fd247ecc2d89` | `b602900d60d2f56faa7612fd6e7bcb08` |
| sha256 | `2c3b25bb…864bb9` (matches MANIFEST.md) | `e9ed6483…169cdc` |
| Stream | h264 yuv420p 1280×640 30 fps, 300 frames, 10.000 s | same |
| Container `encoder` tag | `Lavf62.3.100` (ffmpeg 8.0, Mac) | `Lavf61.7.103` (ffmpeg 7.1.6, Debian) |

- File bytes differ in only 18 bytes (`cmp -l`), starting at byte 88. These are the
  container muxer tag and version strings. The h264 payload decodes identically.
- `ffmpeg -f framemd5`: 300/300 decoded frames have identical md5.
- SSIM: Y 1.000000, U 1.000000, V 1.000000, All 1.000000 (inf dB).
- PSNR: average inf, min inf, max inf.
- Worst 5 frames (SSIM and PSNR): none worse than the rest. Every frame has
  SSIM 1.000000 and PSNR inf.
- Frame 0 decoded to PNG (`ffmpeg -frames:v 1`): both files give md5
  `8c26e5bb4b3ac07eab80c19cc09a891c`, and `cmp` finds them byte-identical.
- Pre-encode still: `--stills 0` writes `still_t0.0.png` (md5 `7627aa10fe4b317b8ab005cddf7af808`).
  The original pre-encode PNG was not kept, so this still has nothing to compare against.

The script uses no fonts and no external assets. It only uses seeded numpy RNG
(PCG64 `default_rng`) and Pillow drawing. The image pins the versions found on the
Mac where it first ran: Pillow 13.0.0 and numpy 2.5.4. Python 3.12 and the
older ffmpeg/x264 still produced the same output.

## Reproduce

From the repo root:

```sh
docker volume create ember3d-restore
docker build -f sandbox/pil/Dockerfile -t ember3d-pil .
# render (about 16 s), default CMD writes /restore/pil/recreated_first10s.restored.mp4
docker run --rm --cpus 4 --memory 6g -v ember3d-restore:/restore ember3d-pil
# reference + compare
docker run --rm -v ember3d-restore:/restore ember3d-pil sh -c '
  mkdir -p ref && python3 -c "import urllib.request as u; u.urlretrieve(\"https://github.com/RONNCC/ronncc-expt-ember-1.1-3d-render/releases/download/artifacts-2026-12-13/recreated_first10s.mp4\",\"ref/recreated_first10s.mp4\")"
  ffmpeg -i recreated_first10s.restored.mp4 -i ref/recreated_first10s.mp4 \
    -lavfi "[0:v][1:v]ssim=stats_file=ssim.log;[0:v][1:v]psnr=stats_file=psnr.log" -f null - 2>&1 | grep Parsed_
  for f in ref/recreated_first10s.mp4 recreated_first10s.restored.mp4; do ffmpeg -v error -i $f -f framemd5 - | md5sum; done'
# stills
docker run --rm -v ember3d-restore:/restore ember3d-pil \
  python3 /app/render_first10s.py --stills 0 2 5 6.5 8 9.5 --outdir /restore/pil/stills
```

## Contents of `/restore/pil/`

- `recreated_first10s.restored.mp4`: the restored render.
- `ref/recreated_first10s.mp4`: the release asset (sha256 checked against MANIFEST.md).
- `frame0/`: `ref_f0.png` and `restored_f0.png` (decoded frame 0, identical), and
  `still_t0.0.png` (pre-encode still).
- `ssim.log` and `psnr.log`: per-frame comparison stats.

## Not restored

- **The 60 s PIL diagnostic render cannot be regenerated.** `render_first10s.py` sets
  `NFRAMES = 300` in the code and has no duration or frame flag. The shot-2 motion
  curves (`hero_world`, `hero_diam_frac`, `hero_screen`) stop changing at t = 10 s,
  and `--stills` caps the frame index at 299. The script has no content past 10 s,
  so no `diag60s.mp4` was made. No PIL diag script or its parameters survive in the
  repo or the releases.
- The original pre-encode PNG stills were not kept. Re-render them with `--stills`.
  Their content matches the original, as the bit-exact frames above show.
