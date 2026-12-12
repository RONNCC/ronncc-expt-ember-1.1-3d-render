# Twelve Steps from the Sea — 3D Recreation

Based on https://www.linkedin.com/posts/peter-gostev_gpt-63-astra-made-this-video-with-c-yes-ugcPost-7537295044785963008-Mx7Q/?rcm=ACoAAArmeT0BEoHk5RVZ6tVyKBM98L21NDlTUZk

Procedural recreation of the 122.77 s source film *Twelve Steps from the Sea*
(1280×640, 30 fps, 3683 frames): night harbour / ferry, wet crosswalk with a
single saturated red umbrella, then street, tram, tree, tin and sunset-memory
shots. Every shot is measured frame-accurately in the SHOTLIST files before
being rebuilt — no stock, AI-generated, or reference pixels are used as assets
in the recreation.

## Final film

The finished full film is **not in this repo** (kept code-only); it is a
GitHub Release asset:

- Release: https://github.com/RONNCC/twelve-steps-3d-recreation/releases/tag/v1.0.0-full-film
- Asset: `recreated_first60s_sandbox.mp4` — 53,649,028 bytes,
  1280×640, 30 fps, 3683 frames, 122.77 s, H.264, silent
- MD5: `f66fb246602023151a8891d7149199fb`

Verify a download with `md5 recreated_first60s_sandbox.mp4`.

## What's in this repo

| Path | What |
|---|---|
| `PLAN.md` | First-10s plan: evidence, shot table, palette, build recipes, fidelity gaps |
| `SHOTLIST.md`, `SHOTLIST-SCOUT.md` | Frame-accurate first-10s measurements |
| `SHOTLIST-60.md` | Shots covering 0–61.5 s |
| `SHOTLIST-EXT.md` | Continuation 60.0–122.77 s (cuts, in-shot morph, title card) |
| `render_first10s.py` | Original 2D (numpy/Pillow) renderer for the first 10 s |
| `src-3d-first10s-sandbox/` | Early three.js modules recovered locally: `shot1_harbour.js`, `shot2_crossing.js`, `camera_post.js` |
| `docs/QUALITY.md`, `docs/VERIFY.md` | Independent grain/detail audit and verification of the first-10s sandbox render |
| `docs/README-first10s-original.md` | README as written for the first-10s deliverable |

## Render method

Two generations produced the work:

1. **2D (first 10 s)** — `render_first10s.py`: layered 2.5D planes for shot 1
   (harbour skyline, ferry, water) and a world-space ground texture with a
   seeded umbrella crowd for shot 2 (crosswalk pull-back). Frames pipe as
   rawvideo rgb24 into ffmpeg libx264. Deterministic seed 1723.
   Re-render: `python3 render_first10s.py --mp4 recreated_first10s.mp4`
   (needs python3 + numpy + Pillow + ffmpeg only).
2. **3D (full 122.77 s)** — three.js scene rendered headlessly in a Railway
   sandbox (`/work/world3d/`, master `recreated_full122s_3d.mp4`), extending
   the world through harbour, street, tram and closing shots per
   `SHOTLIST-60.md` / `SHOTLIST-EXT.md`, then encoded to the release MP4.

### Viewing the 3D scene free-fly

The full three.js scene (`scene.html` + zone modules + harness) was viewed
free-fly in the sandbox browser during production. **Those full-scene sources
are lost**: they existed only in Railway sandbox `34f2a7d0-...`, destroyed
2026-12-12 (`railway sandbox list` → 0 active, 41 destroyed; exec →
"Sandbox is not running"). No other copy is known. The early three.js modules
for the first 10 s survive under `src-3d-first10s-sandbox/` (copied to the Mac
before the sandbox was destroyed); they are reference material for the
harbour/crossing/camera-post approach, not a runnable full scene.

## Known gaps (honest)

- Full 122 s three.js sources (`scene.html`, harbour/street/tram/props/camera
  zone modules, `ext60-*`, harness) were lost with the sandbox — see above.
  Only the first-10s 3D modules and the 2D renderer remain.
- Texture is stylised vs the photoreal source: skyline density, water
  reflections, wet-ground microtexture and canopy detail are simplified
  (see `PLAN.md` §7 and `docs/QUALITY.md` for the ranked gap list).
- The release MP4 is silent (source audio not reproduced).
