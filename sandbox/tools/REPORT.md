# Tools lane restore report (ember3d-tools)

## Restored
Into Docker volume `ember3d-restore` under `/restore/tools/`:

| Dir | Producer | Count |
|---|---|---|
| `stillsR2/` | `src/world3d/harness.mjs --times 0,3,33.6,38,81` | 5 PNG + results.json (archive: 5) |
| `stillsR3/` | `src/world3d/harness.mjs --times 38,56` | 2 PNG + results.json (archive: 2) |
| `critic-smoke/` | `tools/critic.mjs --smoke` | 3 PNG, sheet-01.png, CHECKLIST.md, results.json (archive: 3) |
| `dbg/stills1/` | `tools/w3src/dbg2.mjs` | 7 PNG |
| `dbg/stills3/` | `tools/w3src/dbg3.mjs` | 3 PNG |
| `dbg/stillsF/` | `tools/w3src/dbg6.mjs` | 1 PNG |
| — | `tools/w3src/dbg4.mjs` | JSON to stdout only (watch/veil projection dump) |

All seven runs exit 0. Fonts: real Noto Sans CJK Regular/Bold `.ttc` fetched at image build from
`notofonts/noto-cjk` tag `Sans2.004` (`Sans/OTC/`); not committed.

Code changes (path defaults only): critic.mjs and dbg2/3/4/6 default `WORLD_ROOT` to `src/world3d`
relative to the script, auto-detect Chrome/Chromium, and take `WORLD_PORT` / `WORLD_OUT` (dbg) env.
critic.mjs now loads puppeteer-core via `import()` of the resolved path: puppeteer-core 26 is ESM-only,
so the old `require()` failed on Node 20 (`require() of ES Module … not supported`).

## Reproduce
```sh
docker build -f sandbox/tools/Dockerfile -t ember3d-tools .
docker volume create ember3d-restore
docker run --rm --user root -v ember3d-restore:/restore --entrypoint sh ember3d-tools -c 'mkdir -p /restore/tools && chown 1000:1000 /restore/tools'
R="docker run --rm --cpus 4 --memory 6g -v ember3d-restore:/restore ember3d-tools"
$R node src/world3d/harness.mjs --times 0,3,33.6,38,81 --out /restore/tools/stillsR2 --port 8955
$R node src/world3d/harness.mjs --times 38,56 --out /restore/tools/stillsR3 --port 8955
$R node tools/critic.mjs --smoke --out /restore/tools/critic-smoke --port 8955
for n in 2 3 4 6; do $R sh -c "WORLD_OUT=/restore/tools/dbg node tools/w3src/dbg$n.mjs"; done
```
Whole set runs in ~1 min (SwiftShader).

## Comparison vs archived results.json
stillsR2 / stillsR3 (`tools/archive-intermediates/render-root/stills*/results.json`):
- `shot`, `frame`, `window`, `pos`, `lookAt`, `focus`: **identical** (max abs diff 0) for all 7 stills.
- PNG `size`: +11–28% larger (e.g. t0 433326→481633, t81 199917→255736). Expected: the archived
  stills were rendered with older scene modules; PNG size is not a pixel metric.
- `errors`: archive had one `404` console error (missing resource, likely fonts); restore has `[]`.

critic-smoke (`tools/critic-smoke/results.json`, archived on Mac GPU Metal; restore is SwiftShader):
| t | shot/window | pos/lookAt | meanLuma | stdLuma | %black | flags |
|---|---|---|---|---|---|---|
| 3 | 1 main = | **differs** (pos Δ80 in z, look Δ14.6) | 51.2→51.6 | 47.4→51.5 | 22.9→26.5 | none/none |
| 38 | 6 main = | identical | 88.5→85.8 | 72.6→72.3 | 3.0→3.7 | none/none |
| 90 | 17 extB = | identical | 41.4→41.4 | 43.8→43.8 | 39.1→39.1 | none/none |

The t=3 camera difference is a code-version difference, not a restore error: the smoke archive
predates the final S1 camera; the current camera (`pos -45.0,5.6,-134.5`) matches stillsR2 exactly.
Renderer string now reports SwiftShader (critic labels it "software renderer — not GPU evidence").

## Not restored
- Archived PNG pixels for stillsR2/R3/critic-smoke: only results.json was kept in the repo, so no
  SSIM/PSNR against the original stills is possible; comparison is on recorded camera/stats fields.
- dbg scripts have no archived outputs to compare against; they were checked to run end to end.
- GPU (Metal) renders: Docker on this host offers only SwiftShader.
