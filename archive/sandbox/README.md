# Restored local sandbox

> Archived. Run every command on this page and in the reports from `archive/`, which is laid out as the repository was.
> Two lanes are still in use and stayed in the main [`sandbox/`](../../sandbox): `pil` (build it from the top of the repository)
> and `blender`.

The remote Railway sandbox that produced this project is gone. It held the scene
sources and runners for every render generation: the PIL 2D first 10 s, the three.js
first-10 s sandbox film (`34f2a7d0`), the v1 full film scene, the v2 rebuild trees
(`/tmp/world3d-render`, `/tmp/w3*`), stills/critic/debug tools, and the Mac-side
encodes. Everything that survived in git or Releases is rebuilt here in Docker, one
lane per directory. Each lane's `REPORT.md` has full numbers and exact commands.

All lanes write into the Docker volume `ember3d-restore` under `/restore/<lane>/`.
Run them all (or a subset) with:

```sh
sandbox/restore-all.sh               # all lanes, in order film first10s pil v1 tools
sandbox/restore-all.sh film pil      # only these lanes
```

| Lane | Image | Build | Run | Output | Fidelity vs release |
|---|---|---|---|---|---|
| [film](film/REPORT.md) | `ember3d-film` | `docker build -t ember3d-film --build-arg REF=19bcf5ce9f50009b3118d36ca6fc98fd631aa736 sandbox/film` | `docker run --rm --name ember3d-film --cpus 4 --memory 6g -v ember3d-restore:/restore ember3d-film` | `/restore/film/` (`recreated_full122s_3d.restored.mp4`, frames, `cmp/`) | SSIM 0.9885, PSNR 32.49 dB. SwiftShader vs Mac GPU (Metal) shading and fonts; geometry, camera, timing match. |
| [first10s](first10s/REPORT.md) | `ember3d-first10s` | `docker build -f sandbox/first10s/Dockerfile -t ember3d-first10s .` | `docker run --rm --cpus 4 --memory 6g --shm-size 1g -v ember3d-restore:/restore ember3d-first10s` (encode/compare: see report) | `/restore/first10s/` | SSIM 0.649. Surviving modules are older than the release revision; runner and grade were rebuilt. Timing, cut and framing match. |
| [pil](../../sandbox/pil/REPORT.md) | `ember3d-pil` | `docker build -f sandbox/pil/Dockerfile -t ember3d-pil .` | `docker run --rm --cpus 4 --memory 6g -v ember3d-restore:/restore ember3d-pil` | `/restore/pil/` | Bit-exact decoded frames (300/300 framemd5 match); file differs only in 18 muxer-tag bytes. |
| [v1](v1/REPORT.md) | `ember3d-v1` | `docker build -t ember3d-v1 -f sandbox/v1/Dockerfile .` | `docker run --rm --cpus 4 --memory 6g -v ember3d-restore:/restore ember3d-v1 v1-compare` | `/restore/v1/` | **Not reconstructable.** The v1 release mp4 is the only v1 artifact. `restored/v1-scene/` is the closest early-v2 candidate (SSIM 0.432 vs v1), not v1. |
| [tools](tools/REPORT.md) | `ember3d-tools` | `docker build -f sandbox/tools/Dockerfile -t ember3d-tools .` | chown step + harness/critic/dbg runs (see report) | `/restore/tools/` | All 7 runs exit 0; `results.json` camera fields (shot, frame, pos, lookAt, focus) match the archive. |
| [gltf](gltf/REPORT.md) | `ember3d-gltf` | `docker build -t ember3d-gltf --build-arg REF=<sha> sandbox/gltf` | `docker run --rm --name ember3d-gltf --cpus 4 --memory 6g -v ember3d-restore:/restore ember3d-gltf` | `/restore/gltf/world3d/` (`S01..S18.glb`, `index.json`) | Export of the world3d scene per shot; 0 gltf-validator errors, camera replay error 4.8e-4. |
| [first10s-gltf](first10s/GLTF-REPORT.md) | `ember3d-first10s-gltf` | `docker build -f sandbox/first10s/export.Dockerfile -t ember3d-first10s-gltf .` | see report | `/restore/gltf/first10s/` (`shot1_harbour.glb`, `shot2_crossing.glb`) | Export of the first-10 s scene; 0 validator errors. |
| [blender](../../sandbox/blender/README.md) | `ember3d-blender` | `docker build -t ember3d-blender sandbox/blender` | `setup_scene.py` / `render_shot.py` (see README) | `/restore/blender/blend/<shot>.blend`, `compare/` | Per-shot SSIM vs film 0.82-0.99 for most world3d shots; see [BLENDER-GUIDE](../../sandbox/blender/BLENDER-GUIDE.md). |

All builds use the repo root as context except film and gltf, which clone the repo at `REF`.

To open the 3D shots on a Mac, see [`BLENDER-GUIDE.md`](../../sandbox/blender/BLENDER-GUIDE.md). `sandbox/package-3d-release.sh` zips them for release (dry run by default).

## Permanently lost

- v1 scene sources (existed only in the sandbox before 10:12 PST 2026-12-12).
- first10s final module edits, original runner page, capture script and grade implementation.
- The 60 s PIL diagnostic script and its parameters.
- Mac GPU (Metal) bit-exact frames; Docker offers only SwiftShader.
- The Railway project and all its checkpoints/snapshots: `railway list` returned empty on 2026-12-15.

## Viewer

To fly through the v2 scene interactively, use the Docker instructions in
[`src/world3d/Dockerfile`](../src/world3d/Dockerfile).

## Cleanup

```sh
docker rm -f ember3d-film ember3d-v1 2>/dev/null
docker rmi ember3d-film ember3d-first10s ember3d-pil ember3d-v1 ember3d-tools
docker volume rm ember3d-restore   # deletes all restored outputs
```
