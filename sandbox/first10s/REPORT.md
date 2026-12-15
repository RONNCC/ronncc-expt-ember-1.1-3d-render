# first10s lane — three.js first-10 s sandbox restore

Lane: `first10s` · image `ember3d-first10s` · port 8952 · data `ember3d-restore:/restore/first10s/`.
Reference: release `artifacts-2026-12-13` asset `recreated_first10s_sandbox.mp4`
(24,860,490 B, sha256 `8a7e842e…5da579` — verified after download).

## What was restored

| Item | Where | Notes |
|---|---|---|
| Runner page | `src-3d-first10s-sandbox/index.html` | **Rebuilt** (original lost). Drives the 3 surviving modules. |
| Capture script | `src-3d-first10s-sandbox/render.mjs` | **Rebuilt.** Puppeteer, `setTime(f/30)`, 1280×640, PNG per frame, resumable, `--only` for stills. |
| Docker image | `sandbox/first10s/Dockerfile` → `ember3d-first10s` | `zenika/alpine-chrome:with-puppeteer` + `ffmpeg` + `three@0.187.0`. |
| 300 frames | `/restore/first10s/frames/f0000..f0299.png` | Deterministic: re-rendered frames 0/150/200/299 are byte-identical (md5). |
| Restored film | `/restore/first10s/restored_first10s_sandbox.mp4` | h264 1280×640 30/1, 300 frames, 10.000 s, crf 17 yuv420p, 24,925,482 B, sha256 `67333fb7…29b090`. |
| Comparison | `/restore/first10s/diff/` | `ssim.log`, `psnr.log` (per frame), `sbs_t{0,3,6,9}.png` (left = release, right = restored). |
| Reference | `/restore/first10s/ref/recreated_first10s_sandbox.mp4`, `ref/MANIFEST.md` | Downloaded release copies. |

### How the runner was reconstructed (inferred from the module contracts)

- `buildShot1(THREE)` → `{scene, camera, update(t)}`; used as-is for t < 6.2667.
- `buildShot2(THREE, {camera, scene})` → `{group, update(t, cam)}`; runner owns the scene
  (adds `group`, gets `scene.environment` set by the module) and a VFOV 30° / aspect 2 camera
  (`camera_post.VFOV_DEG`). Shadow map on (shot 2 key light `castShadow`).
- Cut: `camera_post.shotAt` → hard cut at frame 188 (t = 188/30). Verified: luma frame-diff
  spike at frame 188 in both files (restored YDIF 37.1, release 21.0; neighbours ≈3).
- three version: **r187 (0.187.0)**. Modules use `colorSpace`/`SRGBColorSpace`/`NoColorSpace`
  (r152+) and no `useLegacyLights` (r165+ physical lights); 0.187.0 was npm `latest` when the
  sandbox build ran (2026-12-11) and the sister `src/world3d/package.json` pins `^0.187.0`.
- Post = `camera_post.postAt(t)`: ACES tone mapping with `POST.exposure` (1.05 / 1.0), then a
  grade pass (temp offset, shadow lift, contrast/pivot, saturation with red protect, vignette
  corner multiply, shot-2 tilt-band blur, per-frame seeded luma grain σ 3–4/255). The exact
  shader math was not recorded; this is a straightforward reading of the parameter table.
- **Inferred fix (runner only, modules untouched):** `shot2_crossing.cameraStateAt` puts the
  camera `dist·cos(10°)` above the *ground*, but the keyed hero Ø (46 %W → 12.5 %W, and
  `camera_post.selfCheck` Ø = 1.15 m / (1.072·dist)) assume `dist` is measured from the canopy
  plane. As written the hero fills ~70 %W at t 6.5. The runner raises the camera by
  `look3.y` (0.95 m); hero then measures ≈ 42 %W at t 6.5, matching the release.

## Reproduce

```sh
docker volume create ember3d-restore
docker build -f sandbox/first10s/Dockerfile -t ember3d-first10s .          # repo root as context
docker run --rm --cpus 4 --memory 6g --shm-size 1g -v ember3d-restore:/restore ember3d-first10s
#   -> /restore/first10s/frames/f0000..f0299.png (~80 s on 4 CPUs, SwiftShader WebGL)
docker run --rm --cpus 4 --memory 6g -v ember3d-restore:/restore ember3d-first10s sh -c '
  cd /restore/first10s && mkdir -p ref diff &&
  [ -s ref/recreated_first10s_sandbox.mp4 ] || wget -qP ref https://github.com/RONNCC/ronncc-expt-ember-1.1-3d-render/releases/download/artifacts-2026-12-13/recreated_first10s_sandbox.mp4
  ffmpeg -y -framerate 30 -i frames/f%04d.png -c:v libx264 -crf 17 -pix_fmt yuv420p restored_first10s_sandbox.mp4
  ffmpeg -i ref/recreated_first10s_sandbox.mp4 -i restored_first10s_sandbox.mp4 -lavfi "[0][1]ssim=stats_file=diff/ssim.log" -f null -
  ffmpeg -i ref/recreated_first10s_sandbox.mp4 -i restored_first10s_sandbox.mp4 -lavfi "[0][1]psnr=stats_file=diff/psnr.log" -f null -
  for t in 0 3 6 9; do ffmpeg -y -i ref/recreated_first10s_sandbox.mp4 -i restored_first10s_sandbox.mp4 \
    -lavfi "[0]select=eq(n\,$((t*30)))[a];[1]select=eq(n\,$((t*30)))[b];[a][b]hstack" -frames:v 1 diff/sbs_t$t.png; done'
# Stills only: ... ember3d-first10s node render.mjs --out /restore/first10s/stills --only 0,90,195,270
```

## Comparison vs release (ffmpeg `ssim` / `psnr`, YUV)

Overall: **SSIM All 0.6486** (Y 0.5393, U 0.8665, V 0.8680) · **PSNR avg 19.59 dB** (y 17.99, min 18.39, max 22.17).
Shot 1 (f0–187) SSIM 0.6334 · Shot 2 (f188–299) SSIM 0.6741.

| second | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 |
|---|---|---|---|---|---|---|---|---|---|---|
| SSIM All | 0.6304 | 0.6314 | 0.6323 | 0.6344 | 0.6340 | 0.6360 | 0.6844 | 0.6788 | 0.6664 | 0.6578 |
| PSNR dB | 18.44 | 18.53 | 18.72 | 18.80 | 18.89 | 19.17 | 21.29 | 21.36 | 21.27 | 21.34 |

Worst 5 frames (SSIM All): f0 0.6135, f56 0.6175, f40 0.6177, f4 0.6179, f8 0.6182 (all shot 1).
Mean luma (YAVG) restored/release: f0 73.9/70.0, f195 44.0/53.1, f270 46.7/51.2.

What matches: format, timing, hard cut at f188, shot-1 camera framing (waterline ≈62 %H,
supertall ≈26 %W, diagonal tower ≈75 %W, ferry centre track 33→57 %W, ferris wheel, pole
exits by t2), shot-2 hero Ø/centre curve, stripe angle/pitch, palette and overall exposure.

## What could NOT be restored, and why

**The surviving modules are not the revision that rendered the release video.** A pixel match
is impossible from them; the differences are in module code, not in the runner:

- Shot 1 (`shot1_harbour.js`): release has 2 flat mountain slabs + a mist plane; modules build
  3 seeded ridges. Release diagonal tower is a solid block with X-braces; modules draw thin
  diagonal brace lines over it. Release ferry is larger (~28 %W) with a tall green hull and no
  barge; modules give a ~22 %W ferry plus a barge at right. Release pole has no
  crossarm; modules add one. Release water is a lighter, flatter field.
- Shot 2 (`shot2_crossing.js`): with the same seed 1723 the crowd layout differs (different
  count/positions), so the crowd code or its random-call order changed. Release umbrellas have
  no visible rib spokes; module ribs poke through the canopy. Release shadows are soft and the
  hero has a red wet-reflection smear; module shadows are hard and the ground reads warmer.
- Lost with sandbox `34f2a7d0` (never copied to the Mac): the original runner html, capture
  script, the post/grade implementation, and the edited module versions. Runner and capture
  are rebuilt here; the grade is an inferred implementation of `camera_post.POST`.
- Release encode settings are unknown (bitrate suggests crf ≈17, matching the later film).
- The pixel gap cannot be closed without the edited modules. Possible sources: sandbox
  `34f2a7d0` snapshots, if Railway kept any, or other copies of `sandbox_src/` made after
  2026-12-11 18:31.
