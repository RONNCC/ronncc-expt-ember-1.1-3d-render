# Film restore report — full 122.767 s three.js film (lane `film`)

Restores the final `v2.0.0-rebuild` film from git alone, inside Docker, into the
shared volume `ember3d-restore` under `/restore/film/`, then compares it with the
release asset.

## Result

- **Repo sha rendered:** `19bcf5ce9f50009b3118d36ca6fc98fd631aa736` (main after `src/world3d` was
  last changed by `26ee371`; scene modules match the release-era sources per `MANIFEST.md`).
- **Restored film:** `/restore/film/recreated_full122s_3d.restored.mp4` — 24,908,729 B,
  sha256 `1f2dcd106b755b1240895e156a9a3377550fd4538d735e9b74a15bc4a7218283`,
  H.264 High, yuv420p, 1280×640, 30 fps, **3683 frames, 122.766667 s** (ffprobe `-count_frames`).
- **Reference:** `/restore/film/ref/recreated_first60s_sandbox.mp4` (v2.0.0-rebuild asset,
  25,238,920 B, sha256 `cd2ac125…6a3b` verified).
- **Frames:** `/restore/film/frames/f0000.png … f3682.png` (1.1 GB, raw render, kept).
- **Comparison data:** `/restore/film/cmp/` — `ssim.log`, `psnr.log` (per-frame ffmpeg stats),
  `per_frame.tsv`, `per_second.tsv`, `overall.txt`, `worst_*.txt`, `inspect/` (worst-frame pairs).
- Render time: 344 s for 3683 frames (SwiftShader, `--cpus 4`); encode + compare ≈ 30 s.

### SSIM / PSNR vs release (ffmpeg `ssim` / `psnr` filters, restored vs release)

| Metric | Value |
|---|---|
| SSIM All (overall) | **0.988468** (Y 0.985316, U 0.994253, V 0.995293) |
| PSNR average | **32.49 dB** (Y 30.77, U 47.90, V 50.31; min 18.48, max 63.81) |
| Per-second SSIM | mean 0.9885, min 0.9508; 110 of 123 seconds ≥ 0.97 |
| Seconds with SSIM < 0.85 | **none** → `/restore/film/diff/` is empty by design |

Worst 5 seconds (sec, SSIM, PSNR dB): `75 0.9508 28.77`, `71 0.9610 37.35`, `72 0.9627 31.13`,
`70 0.9631 37.60`, `64 0.9638 26.85`.
Worst 5 frames by SSIM (frame, SSIM, PSNR): `2278 0.9275 24.35`, `2293 0.9282 24.22`,
`2280 0.9302 23.85`, `2279 0.9313 30.39`, `2281 0.9324 26.14`.
Worst frames by PSNR: `2314/2317 18.48 dB`, `2312 18.57`, `2305 18.59`, `2177 18.72`.
Seconds below 0.97: 14, 15, 62–64, 69–76. First 10 s are 0.990–0.996 SSIM (42–52 dB).

### Why it is not bit-exact

Geometry, camera, timing, cuts and CJK signage match frame for frame (checked visually on
the worst pairs in `cmp/inspect/f2278.png` and `f2314.png`, top = restored, bottom = release).
The remaining differences are rasterizer/shading, not content:

- **GPU backend.** The release was captured on the Mac GPU (ANGLE → Metal, Chrome stable);
  this restore uses Alpine Chromium 124 with ANGLE → SwiftShader (CPU). Lighting math and
  float precision differ, so the lit wet-ground pools in the street/plaza section (≈ 62–76 s)
  come out slightly darker and flatter in the restore, while the Metal capture has brighter,
  higher-contrast specular pools. This is where every worst second and worst frame lives.
- **Metal-only artifacts.** Frame 2278 of the release shows thin horizontal z-fighting streaks
  on the far ground plane (left of the tram pillar) that SwiftShader does not produce.
- **System fonts.** Seconds 14–15 are the hand-drawn map shot (`cmp/inspect/f0444.png`).
  Its Latin canvas text ("Twelve steps from the sea", "Daddy's shop", "the sea") uses
  `HAND = 'Comic Sans MS','Segoe Print',cursive` (`ext60-a.js`): Comic Sans MS on the Mac,
  the generic `cursive` fallback in Alpine. Glyph shapes and widths differ, so the text lines shift; the drawing and
  camera match (SSIM ≥ 0.967). Only the CJK faces are pinned by `fetch-fonts.sh`.
- **Encode.** The x264 option string in the restored SEI is identical to the release's,
  but the build differs (ffmpeg 6.1.1 / Lavc 60.31, x264 core 164 vs Lavc 62.11, x264
  core 165 r3222), so bitstreams differ even for identical input.

## What was restored

- Full film re-render from `src/world3d/render.mjs` (scene sources in git at the sha above).
- Noto Sans CJK fonts `fonts/NotoSansCJK-Regular.ttc` / `-Bold.ttc` (the 39 MB upstream TTC
  pair the MANIFEST says was never pushed), fetched by `src/world3d/fetch-fonts.sh` from the
  official `notofonts/noto-cjk` release `Sans2.004`, asset `03_NotoSansCJK-OTC.zip`
  (zip sha256 `528f4e1b…3eed`; Regular `b76b0433…690a` 19,484,784 B; Bold `faa5f365…ceb`
  20,050,760 B). They live in the `ember3d-film` image, not in git.
- Encode settings copied from the x264 SEI in the release asset: `rc=crf crf=17.0`, default
  preset (medium: `subme=7 ref=3 bframes=3 me=hex`), keyint 250, High profile, yuv420p, 30 fps.

## Reproduce

```sh
docker volume create ember3d-restore
docker build -t ember3d-film --build-arg REF=19bcf5ce9f50009b3118d36ca6fc98fd631aa736 sandbox/film
docker run --rm --name ember3d-film --cpus 4 --memory 6g -v ember3d-restore:/restore ember3d-film
```

`restore-film.sh` is resumable (existing PNG frames are skipped). The image clones the repo at
`REF`, runs `npm install` in `src/world3d` (three 0.187, puppeteer-core 26.x) and
`fetch-fonts.sh`. `render.mjs` serves the scene on container-local port 8951. Override
`OUT`/`FRAMES` env vars for partial runs.

## Not restored

- **Bit-exact frames.** Needs the original Mac + Metal GPU + same Chrome build; not available
  in Docker. SwiftShader is the only GPU path in the container.
- **Audio.** The release is silent; nothing to restore.
- **v1.0.0-full-film** (53.6 MB earlier master) is a different encode of an earlier scene state;
  not re-rendered here (other lane).
