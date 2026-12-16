# One master .blend for the whole world3d film

`assemble_film.py` builds `film_master.blend`: the 122.767 s film (frames 0..3682 at 30 fps, 1280×640) in one file.

```sh
# repo root as cwd; EEVEE needs Xvfb (see SCENE-REPORT.md)
docker run --rm --cpus 2 --memory 4g -v ember3d-restore:/restore -v "$PWD/sandbox/blender:/opt/scene:ro" \
  --entrypoint sh ember3d-blender -c 'Xvfb :99 -screen 0 1280x720x24 -nolisten tcp &
  while [ ! -e /tmp/.X11-unix/X99 ]; do sleep 0.1; done; export DISPLAY=:99
  exec blender -b --factory-startup --python-exit-code 1 -P /opt/scene/assemble_film.py -- \
    /restore/gltf/world3d /restore/blender-next/film/film_master.blend'
```

Arguments: `<gltf dir> <out.blend>`. `<gltf dir>` holds `index.json` and `S01.glb`..`S18.glb`; the lane root (`/restore/gltf`) also works. Per-shot overrides come from `shots/` (or `SHOTS_DIR`) exactly as for `render_shot.py`. The build takes about 7.5 min on 2 CPUs.

## Layout

| scene | contents | frames |
|---|---|---|
| `S01`..`S18` | one shot each, built by `setup_scene.setup()`: its objects, camera `Camera_<shot>`, world, lights, materials, compositor (tone map, background, grade) and render settings | the shot's `frame0..frame1` from `index.json` |
| `Film` (active) | VSE, channel 1: one scene strip per shot at `frame0`, rendering the shot's camera | 0..3682 |

Blender frame = film frame in every scene (setup_scene shifts each shot's animation by `frame0`), so a strip at `frame0` shows the shot scene's frame `f` at film frame `f`. Open the file and press Render Animation, or render one frame from the command line:

```sh
blender -b film_master.blend -S Film -o /out/f#### -F PNG -f 1582
```

Each strip renders its scene with that scene's own engine, samples and compositor; then the `Film` scene's colour management is applied to the result. Every shot uses the default `tonemap: "fit"` (view transform `Standard`, look None, exposure 0), and `Film` copies those settings. If a shot override switches to `tonemap: "view"`, the build prints `WARN <shot> view settings differ`, because one VSE output has one view transform.

### Why scene strips, not camera markers

Timeline markers bound to cameras switch cameras inside one scene, so the film would share one world, one compositor and one set of render settings. Each shot has its own background, fog, hemisphere colours and grade. Scene strips keep all of them with no change to `setup_scene.py`.

## File size

Each shot is built by `setup()` (which starts from `read_factory_settings`), saved to a temporary `.blend` with packed images, and appended into the master. The shots are views of the same city, so they pack the same textures. After appending, images with identical packed bytes are merged into one: 435 images become 103 (332 removed). This includes the grain field, which every shot generates from the same seed. The compressed master is **21.7 MB**; the per-shot `.blend` files in `/restore/blender/blend` are 1.1–4.4 MB each, about 38 MB for 18. Meshes and materials are not shared between shots: each shot is its own import with its own material edits.

## Check (2026-12-16, repo `setup_scene.py` at the commit of this file, `/restore/gltf/world3d` v2)

The master was reopened headless, scenes and strips were listed (table above), and three frames were rendered at 50 % (640×320) and 8 EEVEE samples, once through `Film` and once straight from the shot scene. SSIM is ffmpeg `ssim` All against the film frame scaled to 640×320 (`scale=640:320:flags=area`).

| film frame | shot | `Film` (VSE) | shot scene | `Film` vs shot scene |
|---|---|---|---|---|
| f0094 | S01 | 0.8700 | 0.8700 | SSIM 1.0000, PSNR 99.0 dB |
| f1582 | S09 | 0.9611 | 0.9611 | SSIM 1.0000, PSNR 97.0 dB |
| f3262 | S18 | 0.9818 | 0.9818 | SSIM 1.0000, PSNR 98.2 dB |

The VSE path gives the same pixels as the shot scene (8-bit rounding only), so the per-shot compositor and world survive in the master. Renders are in `/restore/blender-next/film/check/`.

The grain in the `post` grade is a packed noise field shifted every frame by keyframes; those keyframes live in each shot scene's compositor, so grain also moves through the strips.

## Check v3 (2026-12-16, `setup_scene.py` v3 fidelity at `d631d7c`, `/restore/gltf/world3d` at `5cfe601`)

Rebuilt from `/restore/gltf/world3d` (REPO_SHA `5cfe601fac5735b668bcc62ebd86943de70f0e71`) to `/restore/blender-next/film/film_master.blend` (22,189,806 bytes; previous v2 kept as `film_master_v2.blend` in the same directory). Build exit 0 in ~396 s on 2 CPUs: `FILM {"scenes": ["Film", "S01", ..., "S18"], "strips": 18, "frames": [0, 3682], "images": 103, "dedupedImages": 332}`.

Do not build from `/restore/gltf-v2/world3d` despite the name: it is the older `4fb62cd` export (uvTracks total 0 across S01–S18, vs 9 from `5cfe601`). A test build from it also exits 0 and is kept in the volume as `film_master_gltf-v2src.blend`.

The master was reopened headless: 19 scenes (Film + S01–S18), 18 strips at the index frame ranges, frames 0..3682, 1280×640 at 30 fps, no missing libraries. One mid-shot frame per shot was rendered through `Film` at 25 % (320×160) and 8 EEVEE samples — all 18 rendered (47–74 KB PNGs in `/restore/blender-next/film/check-v3/`). The first10s lane (`gltf/first10s`: shot1 frames 0..187, shot2 frames 188..299) is separate from the master; both were spot-rendered via `render_shot.py` (shot1 f0093, shot2 f0250, in `check-v3/`).

Prior attempt note: the earlier `build.log` ended with `WROTE /restore/blender/film/film_master.blend` and a clean `Blender quit` — the assemble step itself succeeded (to the wrong output path); the reported exit 1 came from the chained check renders, not from `assemble_film.py`.
