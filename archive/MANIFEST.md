# MANIFEST — every local artifact → GitHub location

Repo: `RONNCC/ronncc-expt-ember-1.1-3d-render` (public).
Purpose: the local Mac working copies (below) are fully disposable after
2026-12-13 — everything unique they held is either in this repo's git
history or in a GitHub Release asset. Videos are **never** committed to
git history; they live only as Release assets.

Verify any file with `md5 <file>` against the tables below.

## Generation timeline

| When (local, 2026) | What |
|---|---|
| Dec 11 17:54–17:58 | First-10s 2D generation: `PLAN.md`, `SHOTLIST.md`, `SHOTLIST-SCOUT.md`, `render_first10s.py`, `README.md` (→ `docs/README-first10s-original.md`), `recreated_first10s.mp4` |
| Dec 11 18:06–18:31 | First-10s sandbox three.js generation + frame-accurate 60 s / extension shotlists: `sandbox_src/*`, `SHOTLIST-60.md`, `SHOTLIST-EXT.md`, `recreated_first10s_sandbox.mp4` |
| Dec 12 10:29 | `WORLD-CONTRACT.md` (full-film world contract) |
| Dec 12 11:02 | Render critic: `/tmp/critic-render/critic.mjs` + smoke checklist/results |
| Dec 12 11:02–12:22 | three.js stills iteration rounds in `/tmp/w3*` (PNG pairs/sheets — bulk frames, deliberately not archived; see "Not pushed") |
| Dec 12 11:26–12:19 | Full-film rebuild in `/tmp/world3d-render` (`src/world3d/*` + full-frame capture harness `render.mjs`), debug scripts in `/tmp/w3src` |
| Dec 12 12:21–12:22 | Final encode: master `recreated_full122s_3d.mp4` (Mac GPU capture, ffmpeg crf17) = `recreated_first60s_sandbox.mp4` (identical bytes). Despite the `first60s` filename it is the complete 122.767 s / 3683-frame film |
| Dec 12 (releases) | `v1.0.0-full-film` (53,649,028 B earlier master) and `v2.0.0-rebuild` (25,238,920 B final) published |
| Dec 13 | This manifest + release `artifacts-2026-12-13` collecting **all** MP4s in one place |

## Videos (Release assets — not in git)

Release: https://github.com/RONNCC/ronncc-expt-ember-1.1-3d-render/releases/tag/artifacts-2026-12-13

| Local source | GitHub location | Bytes | MD5 | SHA-256 | What it is |
|---|---|---|---|---|---|
| `recreated-first10s/recreated_first10s.mp4` | release `artifacts-2026-12-13` asset (same name) | 36054564 | `cdbdb8412034ccf4cc80fd247ecc2d89` | `2c3b25bb21e9ee50f4162c878e6a8fda92c609909b669f2f5217e3c204864bb9` | 2D renderer output, first 10 s, 1280×640, 30 fps, 300 frames, silent |
| `recreated-first10s/recreated_first10s_sandbox.mp4` | release `artifacts-2026-12-13` asset (same name) | 24860490 | `1881d220a8cbe8dca5787467594c4972` | `8a7e842ee1a711430582bb2e62c88b49759a670bf19fd642cde8c9f8dd5da579` | three.js sandbox render, first 10 s, 1280×640, 30 fps, 300 frames |
| `recreated-first10s/recreated_first60s_sandbox.mp4` | release `artifacts-2026-12-13` asset (same name); **also** release `v2.0.0-rebuild` asset (same name/bytes) | 25238920 | `faaa1f6e44358e8dfba30ee9104f4a59` | `cd2ac12530852e42d6b34d9d4874633330ec1b112eee824007eb019e4abb6a3b` | Final full film, 122.767 s, 1280×640, 30 fps, 3683 frames (misnamed `first60s`) |
| `Downloads/recreated_first60s_sandbox.mp4` | — duplicate (copy absent/removed — verified 2026-12-15, no longer present at that path) | 25238920 | `faaa1f6e44358e8dfba30ee9104f4a59` | `cd2ac12530852e42d6b34d9d4874633330ec1b112eee824007eb019e4abb6a3b` | Was a byte-identical copy of the row above; no separate upload needed (asset already in release) |
| `/tmp/world3d-render/recreated_full122s_3d.mp4` | — duplicate | 25238920 | `faaa1f6e44358e8dfba30ee9104f4a59` | `cd2ac12530852e42d6b34d9d4874633330ec1b112eee824007eb019e4abb6a3b` | Final-encode master; byte-identical to `recreated_first60s_sandbox.mp4` |

Pre-existing release `v1.0.0-full-film` asset `recreated_first60s_sandbox.mp4`
(53,649,028 B, sha256 `018dfb65914221d298499ccd53aa5acb3edc812d6a8df50313bd1d4005127cab`)
is an earlier, larger master encode; it has no local copy left and is not
re-uploaded. `v2.0.0-rebuild` asset is the final encode (row 3 above).

## Text / scripts / docs in `recreated-first10s/` → repo paths

All MD5s below were recomputed on the Mac on 2026-12-13 and match the
repo copies (identical-MD5 rows were already in the repo before this
commit; "added 2026-12-13" rows are new in the commit that adds this file).

| Local source | Repo path | Bytes | MD5 |
|---|---|---|---|
| `PLAN.md` | `PLAN.md` (already present, identical) | 13262 | `22e9e5827858154ed3d37ea48c51acc5` |
| `README.md` | `docs/README-first10s-original.md` (already present, identical) | 2672 | `0aabfbfe124f27b18b30daa76042b846` |
| `SHOTLIST.md` | `SHOTLIST.md` (already present, identical) | 2019 | `3a376c1c67f9564597d73e8b6f85ab2d` |
| `SHOTLIST-SCOUT.md` | `SHOTLIST-SCOUT.md` (already present, identical) | 7260 | `e5519768f7f3c36bd8fd699eaac32670` |
| `SHOTLIST-60.md` | `SHOTLIST-60.md` (already present, identical) | 12512 | `4ac2bcc87d402e18107672aa5b962606` |
| `SHOTLIST-EXT.md` | `SHOTLIST-EXT.md` (already present, identical) | 11984 | `6ea6990eb909b17313a09ff87d566506` |
| `WORLD-CONTRACT.md` | `src/world3d/WORLD-CONTRACT.md` (already present at that path, identical) | 34936 | `9708c7f5d3d1b7efd5e099c2ad0cfa38` |
| `render_first10s.py` | `render_first10s.py` (already present, identical) | 18672 | `4df29639801560635c1ea5190c5284b4` |
| `sandbox_src/QUALITY.md` | `docs/QUALITY.md` (already present, identical) | 15061 | `ba84a0adb22c1557c8cf0e8f66eef139` |
| `sandbox_src/VERIFY.md` | `docs/VERIFY.md` (already present, identical) | 5625 | `e07c362ddffd4841af528ae269ba6053` |
| `sandbox_src/camera_post.js` | `src-3d-first10s-sandbox/camera_post.js` (already present, identical) | 11172 | `9e20340ea5d17a059eaadb214c632655` |
| `sandbox_src/shot1_harbour.js` | `src-3d-first10s-sandbox/shot1_harbour.js` (already present, identical) | 30597 | `f463ca751e2932eb94762a46727931b7` |
| `sandbox_src/shot2_crossing.js` | `src-3d-first10s-sandbox/shot2_crossing.js` (already present, identical) | 25408 | `03903375f6b6e0b890ef18623bd8357d` |

## `/tmp` leftovers → repo paths (added 2026-12-13)

| Local source | Repo path | Bytes | MD5 |
|---|---|---|---|
| `/tmp/world3d-render/render.mjs` | `src/world3d/render.mjs` | 2346 | `a4581b145bb1fbcea59bafccae92c68d` |
| `/tmp/critic-render/critic.mjs` | `tools/critic.mjs` | 13804 | `e4a62af2acee559c45083f929f5fbae3` |
| `/tmp/critic-render/smoke/CHECKLIST.md` | `tools/critic-smoke/CHECKLIST.md` | 3441 | `83c1aa53c2b52afff0a4ffe8cfaa0fe9` |
| `/tmp/critic-render/smoke/results.json` | `tools/critic-smoke/results.json` | 1525 | `84abfe4c1660231e76037b7cce4060c6` |
| `/tmp/w3src/dbg2.mjs` | `tools/w3src/dbg2.mjs` | 2244 | `50efe8ead69057c6652ac2f5748cef95` |
| `/tmp/w3src/dbg3.mjs` | `tools/w3src/dbg3.mjs` | 2149 | `4db413a5208061bbdf9e677e4e938499` |
| `/tmp/w3src/dbg4.mjs` | `tools/w3src/dbg4.mjs` | 2117 | `6bc3dfc6604e615b2a2bc7d5f8cbe693` |
| `/tmp/w3src/dbg6.mjs` | `tools/w3src/dbg6.mjs` | 1475 | `3d87cd4386a2c981ea2718a7a8ab3d26` |
| `/tmp/w3mods/camera3d.js` | `tools/archive-intermediates/w3mods/camera3d.js` | 16405 | `1ca436dbe5fe07ad0e042c5be36420c7` |
| `/tmp/w3mods/ext60-a.js` | `tools/archive-intermediates/w3mods/ext60-a.js` | 31484 | `222dd0687dfb6f255acc3811e880b863` |
| `/tmp/w3mods/ext60-b.js` | `tools/archive-intermediates/w3mods/ext60-b.js` | 30762 | `43bbc22339516c7793ae2494321b33ff` |
| `/tmp/w3mods/harbour3d.js` | `tools/archive-intermediates/w3mods/harbour3d.js` | 20923 | `8b615db3ffcf4bedd94c648518f31931` |
| `/tmp/w3mods/props3d.js` | `tools/archive-intermediates/w3mods/props3d.js` | 25468 | `a7b179c7430c5bbbd7ab0738cc480635` |
| `/tmp/w3mods/street3d.js` | `tools/archive-intermediates/w3mods/street3d.js` | 36869 | `53c7d74ed6f5f81afaf9a251e76d21c2` |
| `/tmp/w3mods/tram3d.js` | `tools/archive-intermediates/w3mods/tram3d.js` | 23389 | `9b3e5b43b696685035696eb742bd02c6` |
| `/tmp/w3r2/scene.html` | `tools/archive-intermediates/w3r2/scene.html` | 9887 | `adb2cda7f49c9d7351244853fd80c27c` |
| `/tmp/w3r2/street3d-new.js` | `tools/archive-intermediates/w3r2/street3d-new.js` | 38450 | `0809031b897b99b2b01ae543a31de1a3` |
| `/tmp/w3r2/street3d.js` | `tools/archive-intermediates/w3r2/street3d.js` | 36969 | `df5d827be14e87fabad4c56052d405d8` |

Notes on the `/tmp` rows:

- `src/world3d/render.mjs` is the full-film capture harness (3683-frame
  in-page capture for ffmpeg). It is kept verbatim, including its
adjustment-era hardcoded root `/tmp/world3d-render` — point `ROOT` at
  `src/world3d/` to reuse it. The stills harness `harness.mjs` was already
  in the repo.
- `/tmp/world3d-render/*.js|*.mjs|scene.html` other than
  `render.mjs` are byte-identical to the `src/world3d/` copies already in
  the repo (verified by MD5) — not duplicated. **Exception (corrected
  2026-12-15): the top-level `package.json` is NOT byte-identical to
  `src/world3d/package.json`** — it is a 58 B `puppeteer-core` 26.1.0 pin
  (MD5 `a3c1ec8ce218849986acdc3def3c2863`) vs `src/world3d/package.json`
  (325 B, MD5 `45eed90045162ac9c144325c8927fa5e`, adds `three` +
  name/version/type fields). It and `bun.lock` are archived under
  `tools/archive-intermediates/render-root/` (see stragglers table below).
  `tools/archive-intermediates/`
  holds the superseded intermediate iterations (`w3mods`, and the unique
  `w3r2` variants) for provenance; the rest of `w3r2` was byte-identical
  to `src/world3d/` or empty marker files. `/tmp/w3src/harness.mjs` and
  `scene.html` were likewise identical to repo copies.
- `/tmp/world3d-render/world3d/` (nested working copy incl. `node_modules`
  and `fonts/`) and all `node_modules/` trees are regenerable
  (`npm install`, see `src/world3d/package.json`) — its `node_modules/`
  and `fonts/` (39 MB upstream TTC) are not pushed. **Corrected
  2026-12-15:** eight nested source files differ from `src/world3d/`
  (pre-integration iterations) and are archived under
  `tools/archive-intermediates/pre-integration/` (see stragglers table
  below); its `ext60-c.js` and `package.json` are byte-identical to
  `src/world3d/` and were not duplicated.

## Local-only stragglers archived 2026-12-15 (pre-integration + render-root)

Local sources wiped 2026-12-15; this repo + releases are the only copies.
Found on re-verification after the original manifest commit: the nested
`/tmp/world3d-render/world3d/` working copy held pre-integration
iterations that differ from `src/world3d/`, and the render root held a
distinct `package.json` pin, `bun.lock`, and stills results that the
byte-identical claim above had wrongly assumed duplicated. All copied
verbatim 2026-12-15; MD5s match the local sources.

| Local source | Repo path | Bytes | MD5 |
|---|---|---|---|
| `/tmp/world3d-render/world3d/camera3d.js` | `tools/archive-intermediates/pre-integration/camera3d.js` | 15301 | `84feffb304306781190d82ef8c7ef223` |
| `/tmp/world3d-render/world3d/ext60-a.js` | `tools/archive-intermediates/pre-integration/ext60-a.js` | 31388 | `3f6934f5acd24d3d125dd5d0f314b505` |
| `/tmp/world3d-render/world3d/ext60-b.js` | `tools/archive-intermediates/pre-integration/ext60-b.js` | 30696 | `def73dbe6610db2e0b6e9bf7e7442c53` |
| `/tmp/world3d-render/world3d/harbour3d.js` | `tools/archive-intermediates/pre-integration/harbour3d.js` | 20884 | `777bde34deb0a44534d999f769f1a485` |
| `/tmp/world3d-render/world3d/props3d.js` | `tools/archive-intermediates/pre-integration/props3d.js` | 25387 | `a9d4b43dfc23a2049b719897f388dd22` |
| `/tmp/world3d-render/world3d/scene.html` | `tools/archive-intermediates/pre-integration/scene.html` | 9124 | `2320be3952b05d6137c4463d06b6d615` |
| `/tmp/world3d-render/world3d/street3d.js` | `tools/archive-intermediates/pre-integration/street3d.js` | 36753 | `9a25e2d83db9d44ad4a5b8f97b5faf2e` |
| `/tmp/world3d-render/world3d/tram3d.js` | `tools/archive-intermediates/pre-integration/tram3d.js` | 23070 | `801ae8a920bb72948d4606c0c7a3cae4` |
| `/tmp/world3d-render/package.json` | `tools/archive-intermediates/render-root/package.json` | 58 | `a3c1ec8ce218849986acdc3def3c2863` |
| `/tmp/world3d-render/bun.lock` | `tools/archive-intermediates/render-root/bun.lock` | 5325 | `69653fb220a750c63cdb3699554a4695` |
| `/tmp/world3d-render/stillsR2/results.json` | `tools/archive-intermediates/render-root/stillsR2/results.json` | 1677 | `ab6f5907deb212676b8f11d0503d65f9` |
| `/tmp/world3d-render/stillsR3/results.json` | `tools/archive-intermediates/render-root/stillsR3/results.json` | 682 | `438d4403f3d60dd47d1ac4faf10e5a9a` |

Not pushed from these trees (unchanged): `fonts/` (39 MB upstream TTC),
PNG still bulk, and `node_modules/` (regenerable/not authored).

## Restored sandbox (2026-12-15)

Docker restores into volume `ember3d-restore:/restore/<lane>/`; details in
`sandbox/README.md` and `sandbox/<lane>/REPORT.md`. Driver: `sandbox/restore-all.sh`.

| Lane | Output | vs release |
|---|---|---|
| film | `/restore/film/recreated_full122s_3d.restored.mp4` (REF `19bcf5c`) | SSIM 0.9885 (SwiftShader vs Mac GPU) |
| first10s | `/restore/first10s/restored_first10s_sandbox.mp4` | SSIM 0.649 (older modules, rebuilt runner/grade) |
| pil | `/restore/pil/recreated_first10s.restored.mp4` | bit-exact decoded frames |
| v1 | `/restore/v1/` comparison only | not reconstructable; release mp4 is sole v1 artifact |
| tools | `/restore/tools/` stills, critic, dbg | all exit 0; camera fields match |

Permanently lost: v1 scene sources, first10s final module edits/runner/grade,
60 s PIL diag script, Mac GPU bit-exact frames, and the Railway project with its
checkpoints (`railway list` empty, verified 2026-12-15). Noto CJK fonts are
fetched at build time into `src/world3d/fonts/` (gitignored).

## 3D assets (2026-12-15)

Release `v2.1.0-3d-assets` (pending publish), built from volume `ember3d-restore` by
`sandbox/package-3d-release.sh --publish`. Guide: `sandbox/blender/BLENDER-GUIDE.md`.

| Asset | Source | Holds |
|---|---|---|
| `ember3d-gltf-world3d.zip` | `/restore/gltf/world3d/` | `S01..S18.glb` (one per film shot), `index.json`, `export-details.json`, `REPO_SHA` |
| `ember3d-gltf-first10s.zip` | `/restore/gltf/first10s/` | `shot1_harbour.glb`, `shot2_crossing.glb`, env PNGs, `index.json` |
| `ember3d-blend-shots.zip` | `/restore/blender/blend/` | per-shot `.blend` (camera, film frame range, world, compositor grade; textures packed); `.blend1` backups excluded |
| `ember3d-film-master.zip` | `/restore/blender-next/film/` or `/restore/blender/film/` | `film_master.blend`, all shots in one file (only if built) |
| `SHA256SUMS` | | checksums of the zips |

## Not pushed (deliberately)

- **Frame/still PNG bulk**: `/tmp/w3pairs/` (45 MB), `/tmp/w3stills*`
  (~15 MB), `/tmp/w3src-stills/` (15 MB) — 208 PNGs total. These are
  regenerable contact-sheet/debug stills from `harness.mjs`; the scripts
  that made them are pushed above.
- `node_modules/` everywhere (regenerable via `package.json`).
- Empty marker files in `/tmp/w3r2/` and empty `/tmp/w3stills-src/`.
- The duplicate MP4 copies listed as "duplicate" in the video table
  (identical MD5/SHA-256 to the uploaded asset).

## Local-wipe statement

Safe to delete locally: `~/src/priv/recreated-first10s/`,
`~/Downloads/recreated_first60s_sandbox.mp4` (already absent/removed —
verified 2026-12-15), `/tmp/critic-render`,
`/tmp/world3d-render`, `/tmp/w3mods`, `/tmp/w3r2`, `/tmp/w3src`,
`/tmp/w3pairs`, `/tmp/w3stills*`, `/tmp/w3src-stills`, `/tmp/world3d-work`.
Local sources wiped 2026-12-15; this repo + releases are the only copies.
Everything unique in those paths is in this repo (git) or in Release
assets, per the tables above. The only local-only material lost on wipe
is the regenerable PNG still bulk and `node_modules/` listed under
"Not pushed".
