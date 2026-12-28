# Archive: how this project got here

Nothing here is needed to work on the 3D world, with two exceptions: the website still
offers the film set in `src/world3d/`, and the image in [`sandbox/pil`](../sandbox/pil) copies `render_first10s.py`.
Start at [the front page](../README.md) for what is current.

This folder is laid out as the repository was, so old commands work when you run them from inside `archive/`.
`git log --follow <file>` shows a file's history from before the move.

| When | What | Where | Became |
|---|---|---|---|
| Dec 11 | **Flat drawing of the first 10 s** in Python, and its plan | [`PLAN.md`](PLAN.md), [`render_first10s.py`](render_first10s.py), [`docs/`](docs) | release `artifacts-2026-12-13` |
| Dec 11 | **First 3D version of the first 10 s** | [`src-3d-first10s-sandbox/`](src-3d-first10s-sandbox) | release `artifacts-2026-12-13` |
| Dec 12 | **Film set for the whole 2 minutes**: a stage for each shot, not a world to walk in | [`src/world3d/`](src/world3d) | releases `v1.0.0-full-film` and `v2.0.0-rebuild` |
| Dec 12 | Drafts of that set, and tools to check it | [`tools/`](tools), [`restored/`](restored) | |
| Dec 13-16 | **Rebuilding those versions in Docker** after the first machine was lost, and exporting them for Blender | [`sandbox/`](sandbox), list of files in [`MANIFEST.md`](MANIFEST.md) | the daily `checkpoint-*` releases |
| Dec 17 | Notes from checking the first living-world film (a night street) round by round | [`cycles/`](cycles) | release `living-world-2026-12-18` |
| Dec 27 | **Flat drawing of the first 20 s**, shot by shot, and the workflow that published it | [`rebuild/`](rebuild), [`docs/ci/publish-rebuild.yml`](docs/ci/publish-rebuild.yml) | `rebuild-first20s.mp4` on release `living-world-2026-12-18` |
| until Dec 27 | The old front page | [`HISTORY.md`](HISTORY.md) | |

The shot measurements that these pages call `SHOTLIST*.md` describe the original film, so they are in
[`reference/shot-lists/`](../reference/shot-lists).

The living world that came after all this is the current one, in [`src/living/`](../src/living).
