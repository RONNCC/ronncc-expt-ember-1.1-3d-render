> The front page of this repository until 2026-12-27, kept as history. It describes several versions at once and parts of it are
> out of date. The old folders it names are now in this one, under the same names. Start at [the front page](../README.md).

# Twelve Steps from the Sea — 3D Recreation

**Resuming work? Start at [RESUME.md](../RESUME.md).**

## The goal (Ronnie, 2026-12-27)

**One persistent 3D world that can be walked through later, with people doing things in it.**
Each shot is a camera filming that world. Flat per-shot drawings, or a 3D backdrop pasted into a 2D
frame, are not what is wanted. [`rebuild/`](../rebuild/README.md) works that way, so do not extend it;
use it only as a reference for framing and colour against the original video.

**Handoff, what exists and what to do next: [RESUME.md](../RESUME.md).**

## The original video we are matching

**[`reference/original-gold-video.mp4`](../reference/original-gold-video.mp4)** is the
target: 1280×640, 30 fps, 122.8 s (checksum in [reference/README.md](../reference/README.md)).
The current goal is to match its **first 20 seconds**. Judge every change against it.

| What | Where |
|---|---|
| Original (target) | `reference/original-gold-video.mp4` |
| Latest rebuild | [`rebuild-first20s.mp4`](https://github.com/RONNCC/ronncc-expt-ember-1.1-3d-render/releases/download/living-world-2026-12-18/rebuild-first20s.mp4) |
| Side by side, original on top | [`compare-first20s.mp4`](https://github.com/RONNCC/ronncc-expt-ember-1.1-3d-render/releases/download/living-world-2026-12-18/compare-first20s.mp4) |
| Code that draws the rebuild | [`rebuild/`](../rebuild/README.md) |

The original is for measuring and comparison only: none of its pixels are used as
assets in the rebuild.

**View it in your browser: https://sghose.me/ronncc-expt-ember-1.1-3d-render/** (living world, original film set, films; see [site/README.md](../site/README.md)).

## Living world film (20 s, 4K)

[![Living world, 20 s 4K night street](docs/living-world-m2-poster.png)](https://github.com/RONNCC/ronncc-expt-ember-1.1-3d-render/releases/tag/living-world-2026-12-18)

20 s procedural night-street cut (rainy tram street, red umbrella hero, driver
POV, tram telephoto, hero follow, low reverse), rendered 3840×1920 at 30 fps.
Watch or download: [living-world-2026-12-18 release](https://github.com/RONNCC/ronncc-expt-ember-1.1-3d-render/releases/tag/living-world-2026-12-18)
(`living-world-m2-4K.mp4`). GitHub cannot play inline MP4s, so the poster above
links to the release.

Based on https://www.linkedin.com/posts/peter-gostev_gpt-63-astra-made-this-video-with-c-yes-ugcPost-7537295044785963008-Mx7Q/?rcm=ACoAAArmeT0BEoHk5RVZ6tVyKBM98L21NDlTUZk

Procedural recreation of the 122.77 s source film *Twelve Steps from the Sea*
(1280×640, 30 fps, 3683 frames): night harbour / ferry, wet crosswalk with a
single saturated red umbrella, then street, tram, tree, tin and sunset-memory
shots. Every shot is measured frame-accurately in the SHOTLIST files before
being rebuilt — no stock, AI-generated, or reference pixels are used as assets
in the recreation.

## Final film

The finished full film is **not in this repo** (kept code-only); it is a
GitHub Release asset on this repository:

- Release: https://github.com/RONNCC/ronncc-expt-ember-1.1-3d-render/releases/tag/v2.0.0-rebuild
- Asset: `recreated_first60s_sandbox.mp4` — 25,238,920 bytes,
  1280×640, 30 fps, 3683 frames, 122.767 s, H.264, silent
- MD5: `faaa1f6e44358e8dfba30ee9104f4a59`

Verify a download with `md5 recreated_first60s_sandbox.mp4`.

## View the 3D runthrough

Watch-only: download `recreated_first60s_sandbox.mp4` from the
[v2.0.0-rebuild release](https://github.com/RONNCC/ronncc-expt-ember-1.1-3d-render/releases/tag/v2.0.0-rebuild).

Interactive scene in Docker (Mac, Docker Desktop or OrbStack), from the repo root:

```sh
docker build -t ember3d-viewer src/world3d
docker run -d --name ember3d-viewer -p 8932:8932 \
  -v /System/Library/Fonts/PingFang.ttc:/srv/fonts/NotoSansCJK-Regular.ttc:ro \
  -v "/System/Library/Fonts/STHeiti Medium.ttc:/srv/fonts/NotoSansCJK-Bold.ttc:ro" \
  ember3d-viewer
```

The image is `node:22-alpine` with only `three` and `http-server`; it serves
`src/world3d` on port 8932. The repo has no `fonts/` folder, so the two `-v`
lines mount macOS CJK fonts read-only under the names the scene loads. Without
them the CJK signs fall back to the browser's system font (the 404s are harmless).

Open:

- http://localhost:8932/scene.html?free=1&t=16.5 — free-fly orbit camera at 16.5 s; the S1…S18 buttons jump between shots
- http://localhost:8932/scene.html?t=33.6 — locked shot camera at any time (`?t=<seconds>`)
- http://localhost:8932/scene.html — locked mode (no `free=1`) from 0 s

Stop and clean up:

```sh
docker rm -f ember3d-viewer
docker rmi ember3d-viewer
```

## What's in this repo

| Path | What |
|---|---|
| `PLAN.md` | First-10s plan: evidence, shot table, palette, build recipes, fidelity gaps |
| `SHOTLIST.md`, `SHOTLIST-SCOUT.md` | Frame-accurate first-10s measurements |
| `SHOTLIST-60.md` | Shots covering 0–61.5 s |
| `SHOTLIST-EXT.md` | Continuation 60.0–122.77 s (cuts, in-shot morph, title card) |
| `render_first10s.py` | Original 2D (numpy/Pillow) renderer for the first 10 s |
| `src/world3d/` | Full rebuilt three.js scene for the complete 122.77 s film: `scene.html`, zone modules (`harbour3d.js`, `street3d.js`, `tram3d.js`, `props3d.js`, `worldfill.js`), `camera3d.js`, extension modules `ext60-a.js`/`ext60-b.js`/`ext60-c.js`, render harness `harness.mjs`, `package.json`, plus `WORLD-CONTRACT.md`, `COLLISION-REPORT.md`, `CLIP-REPORT.md`, `camera0336-diagnosis.md` |
| `src-3d-first10s-sandbox/` | Early three.js modules recovered locally: `shot1_harbour.js`, `shot2_crossing.js`, `camera_post.js` |
| `docs/QUALITY.md`, `docs/VERIFY.md` | Independent grain/detail audit and verification of the first-10s sandbox render |
| `docs/README-first10s-original.md` | README as written for the first-10s deliverable |
| `MANIFEST.md` | Every local artifact → GitHub location mapping (paths, sizes, MD5/SHA-256), generation timeline, and what was deliberately not pushed |
| `src/world3d/render.mjs` | Full-film 3683-frame capture harness used for the final encode |
| `tools/` | Render critic (`critic.mjs` + smoke outputs), `w3src` debug scripts, and superseded intermediate scene iterations under `tools/archive-intermediates/` |

## Render method

Two generations produced the work:

1. **2D (first 10 s)** — `render_first10s.py`: layered 2.5D planes for shot 1
   (harbour skyline, ferry, water) and a world-space ground texture with a
   seeded umbrella crowd for shot 2 (crosswalk pull-back). Frames pipe as
   rawvideo rgb24 into ffmpeg libx264. Deterministic seed 1723.
   Re-render: `python3 render_first10s.py --mp4 recreated_first10s.mp4`
   (needs python3 + numpy + Pillow + ffmpeg only).
2. **3D (full 122.77 s)** — three.js (WebGL) scene rendered headlessly in a
   sandbox (master `recreated_full122s_3d.mp4`, captured on the Mac GPU for
   the release encode), extending the world through harbour, street, tram
   and closing shots per `SHOTLIST-60.md` / `SHOTLIST-EXT.md`, then encoded
   to the release MP4. The complete rebuilt sources are in `src/world3d/`.

### Viewing the 3D scene free-fly

The full three.js scene (`scene.html` + zone modules + harness) now ships in
`src/world3d/`. To run it:

```sh
cd src/world3d
npm install        # three 0.187.x + puppeteer-core (see package.json)
python3 -m http.server 8931   # or any static server rooted at this directory
```

Then open `scene.html?free=1` for free-fly orbit control (omit `free=1` for
the locked shot cameras; `?t=<seconds>` jumps to a time). CJK signs load
`fonts/NotoSansCJK-*.ttc` when present; without that folder they fall back
to the system CJK font. To capture stills at shot times headlessly:

```sh
node harness.mjs --out frames --times 3,9.9,33.6,59.9,90,122.5
```

The early three.js modules for the first 10 s under
`src-3d-first10s-sandbox/` are reference material for the
harbour/crossing/camera-post approach.

## Restored local sandbox

The remote sandbox is gone. Every lane that survives (full film, first-10 s
three.js, PIL 2D, v1 check, tools) is rebuilt locally in Docker; see
[`sandbox/README.md`](sandbox/README.md) and run `sandbox/restore-all.sh`.
To open the 3D shots (glTF / .blend) in Blender, see [`sandbox/blender/BLENDER-GUIDE.md`](../sandbox/blender/BLENDER-GUIDE.md).

## Known gaps (honest)

- Texture is stylised vs the photoreal source: skyline density, water
  reflections, wet-ground microtexture and canopy detail are simplified
  (see `PLAN.md` §7 and `docs/QUALITY.md` for the ranked gap list).
- The release MP4 is silent (source audio not reproduced).
