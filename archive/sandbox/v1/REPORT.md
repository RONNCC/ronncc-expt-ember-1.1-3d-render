# v1 lane: can the `v1.0.0-full-film` sources be rebuilt?

**Answer: no.** The v1 film's own sources were never archived. Every scene that
can be assembled from this repo belongs to the **v2 rebuild lineage**. Each one
is closer to the v2 film than to v1, and against v1 none does better than the
v2 film itself does (mean SSIM 0.418–0.450 vs 0.467).
**The v1 MP4 (release asset) is the only v1 artifact left.** `restored/v1-scene/`
is the archive assembly closest to v1 (candidate B), kept for provenance. It is
an early v2 iteration, not v1.

## Why the sources are lost (timeline evidence)

- `v1.0.0-full-film` was published 2026-12-12 18:12:13Z, which is 10:12 PST.
- MANIFEST timeline (PST): `WORLD-CONTRACT.md` 10:29, stills rounds `/tmp/w3*`
  from 11:02, full-film rebuild `/tmp/world3d-render` 11:26–12:19, v2 encode
  12:21. Every archived scene iteration (`pre-integration`, `w3mods`, `w3r2`)
  comes from those later trees.
- So v1 was rendered before any file the archives hold existed. Its scene code
  stayed in the sandbox and was never pushed.
- v1 is also not the first-10s sandbox film (`src-3d-first10s-sandbox`).
  `recreated_first10s_sandbox.mp4` vs v1 frames 0–299 gives SSIM All 0.633.
  The art is visibly different: v1 has a Ferris wheel and a top-down crosswalk
  with cars; the sandbox film has an umbrella crowd. v1 is a third, separate
  generation.

## Restored data (volume `ember3d-restore`, `/restore/v1/`)

| Path | What |
|---|---|
| `ref/v1_recreated_first60s_sandbox.mp4` | v1 release asset, 53,649,028 B, sha256 `018dfb65…127cab` (checked). 122.767 s, 3683 frames, 1280×640, 30 fps |
| `ref/v2_recreated_first60s_sandbox.mp4` | v2 release asset, 25,238,920 B, sha256 `cd2ac125…4abb6a3b` (checked); used to calibrate the renderer |
| `ref/first10s_sandbox.mp4` | `artifacts-2026-12-13` first-10s three.js film, sha256 `8a7e842e…d5da579` |
| `ref/{v1,v2}_t<T>.png` | film frames at T = 1, 10, 20, 33.6, 45, 60, 75, 90, 105, 120 s (`ffmpeg -ss T -frames:v 1`; T×30 is a whole frame) |
| `ref/v1_vs_v2_ssim.log`, `ref/v1_vs_first10s_ssim.log` | per-frame ffmpeg SSIM stats, film vs film |
| `stills/<cand>/t<T>.png`, `stills/<cand>.log` | harness stills per candidate + the harness log (camera info, errors) |
| `ssim.tsv` | SSIM/PSNR table (cand, ref film, t) |

## Candidates

All of them load with no `pageerror`. The archived `scene.html` files lack the
later `data:` favicon, so A/B/C each log a single favicon 404 console message.

| Name | Assembly |
|---|---|
| A-pre | `tools/archive-intermediates/pre-integration/*` + `src/world3d/ext60-c.js` (MANIFEST: the nested copy's ext60-c was byte-identical). No worldfill |
| B-w3r2 → **`restored/v1-scene/`** | `w3r2/scene.html` (adds worldfill) + `w3mods/*.js` + `w3r2/street3d.js` + `src/world3d/{ext60-c,worldfill}.js` |
| C-w3mods | `pre-integration/scene.html` + `w3mods/*.js` + `src/world3d/ext60-c.js` |
| v2-src (baseline) | `src/world3d/*` at repo commit `1d68472` |
| v2-film (reference row) | v2 release frames compared directly with v1 frames |

## SSIM (ffmpeg `ssim`, All channels)

The stills were rendered in the container with SwiftShader and real Noto Sans
CJK. The harness `#hud` box (top-left 240×24) is blacked out in both images.

### vs v1 film

| cand | 1 | 10 | 20 | 33.6 | 45 | 60 | 75 | 90 | 105 | 120 | mean |
|---|---|---|---|---|---|---|---|---|---|---|---|
| A-pre | 0.336 | 0.342 | 0.477 | **0.531** | 0.266 | 0.263 | 0.416 | 0.223 | 0.654 | **0.671** | 0.418 |
| B-w3r2 | 0.326 | 0.325 | 0.476 | 0.472 | 0.269 | 0.492 | 0.416 | 0.223 | 0.659 | 0.662 | 0.432 |
| C-w3mods | 0.327 | 0.331 | 0.477 | 0.462 | 0.224 | 0.489 | 0.416 | 0.223 | 0.659 | 0.662 | 0.427 |
| v2-src | **0.336** | **0.401** | **0.488** | 0.518 | **0.286** | **0.508** | 0.416 | 0.223 | 0.659 | 0.662 | 0.450 |
| v2-film | 0.326 | 0.385 | 0.474 | 0.518 | 0.276 | 0.497 | 0.396 | 0.205 | 0.654 | 0.943 | **0.467** |

PSNR vs v1 is 6.8–22.3 dB for every row.

### vs v2 film (shows the lineage and calibrates the renderer)

| cand | 1 | 10 | 20 | 33.6 | 45 | 60 | 75 | 90 | 105 | 120 | mean |
|---|---|---|---|---|---|---|---|---|---|---|---|
| A-pre | 0.498 | 0.525 | 0.961 | 0.492 | 0.653 | 0.372 | 0.896 | 0.953 | 0.941 | 0.661 | 0.695 |
| C-w3mods | 0.875 | 0.826 | 0.961 | 0.508 | 0.679 | 0.946 | 0.896 | 0.953 | 0.994 | 0.697 | 0.834 |
| B-w3r2 | 0.878 | 0.827 | 0.966 | 0.538 | 0.880 | 0.951 | 0.896 | 0.953 | 0.994 | 0.697 | 0.858 |
| v2-src | 0.962 | 0.956 | 0.975 | 0.991 | 0.985 | 0.988 | 0.896 | 0.953 | 0.994 | 0.697 | 0.940 |

Worst v1 matches are the same for every candidate: t=90 (0.22), t=45 (0.22–0.29),
t=1 (0.33), t=10 (0.33–0.40) and t=60 (0.26–0.51). In those shots v1 is a
different build: a different ferry, a top-down crosswalk with cars instead of
an umbrella crowd, a different shoe close-up and a different tin and night
street.

## Reading the numbers

- Renderer calibration: v2-src scores 0.96–0.99 against the v2 film at 7 of 10
  timestamps, so the container (SwiftShader + Noto) reproduces the Mac GPU
  capture well. The exception is the title card at t=120 (0.697). There the v2
  film used Mac Georgia/serif for "Twelve Steps from the Sea", and the
  container falls back to a different serif. Liberation Serif is installed;
  Georgia is not redistributable.
- The archive iterations score A < C < B < v2-src against v2, increasing
  steadily. They are snapshots on the road to v2.
- Against v1 every candidate sits at about 0.42–0.45, at or below what v2 itself
  scores against v1 (0.467). Nothing in the archives carries v1-specific
  content. At t=33.6 and t=120, A edges past v2-src by ≤0.013, which is noise.
- Picked `restored/v1-scene/` = B: it has the best mean of the three archive
  assemblies (0.432) and is complete (it includes worldfill). Do not treat it as
  v1. For viewing the actual v2 scene, `src/world3d/` is better in every respect.

## Reproduce

```sh
# repo root
docker volume create ember3d-restore
docker build -t ember3d-v1 -f sandbox/v1/Dockerfile .
# downloads + sha-checks both films, extracts frames, renders all candidates, writes /restore/v1/ssim.tsv (~90 s)
docker run --rm --cpus 4 --memory 6g -v ember3d-restore:/restore ember3d-v1 v1-compare
# subset: -e CANDS="v2-src B-w3r2" -e TIMES="1 33.6"
# view the restored pick (B) interactively
docker run -d --name ember3d-v1 -p 8953:8953 ember3d-v1
open 'http://localhost:8953/scene.html?free=1&t=33.6'
docker rm -f ember3d-v1
```

The image is `zenika/alpine-chrome:with-puppeteer` (Chromium 124, puppeteer-core
22.9) with ffmpeg, three@0.187 and http-server@14 added. Noto Sans CJK
Regular/Bold TTC come from the `notofonts/noto-cjk` release `Sans2.004`
(`03_NotoSansCJK-OTC.zip`) and are fetched at build time. Stills come from
`src/world3d/harness.mjs` with `--gpu swiftshader --port 8953`.

## Could not restore

- **v1 scene sources**: they existed only in the destroyed sandbox before
  10:12 PST Dec 12 and appear in no commit, archive or release. The v1 film
  cannot be re-rendered from source. The release MP4 is the v1 artifact.
- No full v1 re-render was attempted: there is no v1 source to render, and the
  compute budget ruled it out.
