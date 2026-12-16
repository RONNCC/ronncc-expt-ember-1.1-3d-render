# blender lane — open the exported glTF shots in Blender

Lane: `blender` · image `ember3d-blender` · data `ember3d-restore:/restore/blender/`.
Checks that the `.glb` exports in `/restore/gltf/` (world3d `S01..S18`, first10s `shot1/shot2`)
open in a stock Blender: import, pick the shot camera, set the frame range from the baked
clip, render one frame and print scene stats.

## Image

Debian trixie `blender` package (Blender **4.3.2**, glTF importer from `addons_core`).
It is native arm64, so it runs on OrbStack without x86 emulation; the blender.org Linux
builds are x86_64 only. Extra packages: `python3-numpy` (the glTF importer imports numpy),
`xvfb` + Mesa (EEVEE needs an OpenGL context; llvmpipe renders on the CPU), `ffmpeg` (SSIM).
The entrypoint starts `Xvfb :99` itself: `xvfb-run` hangs when it is PID 1.

```sh
docker build -t ember3d-blender sandbox/blender
docker run --rm --cpus 4 --memory 6g -v ember3d-restore:/restore ember3d-blender \
  /restore/gltf/world3d/S03.glb Camera_S03 90 /restore/blender/S03_f90.png
```

Arguments: `<file.glb> <camera name | auto> <frame> <out.png>`. `<frame>` is a frame of
the shot clip at 30 fps (glTF time `t` → frame `t*30`; every clip starts at 0), so the
matching film frame is `frame0 + frame` from the lane's `index.json`. The script prints one
`STATS {json}` line (objects, mesh objects, meshes, mesh instances, triangles, cameras,
lights, materials, images, missing images, actions with frame ranges) and writes it as
`<out>.json`. A wrong camera name still prints the stats, then lists the cameras.

| Env | Default | Meaning |
|---|---|---|
| `ENGINE` | `BLENDER_EEVEE_NEXT` | or `BLENDER_WORKBENCH`, `CYCLES` (CPU) |
| `SAMPLES` | `32` | EEVEE TAA / Cycles samples |
| `RES` | `1280x640` | output size (shots are 2:1) |
| `WORLD` | `0.012,0.02,0.035` | linear world colour; stands in for three's ambient/hemisphere light and `scene.background`, which glTF cannot carry. Night default; use `0.25,0.25,0.25` for interiors (S03). |
| `LIGHTS` | `COMPAT` | importer light-unit conversion. `COMPAT` (point W = cd·4π, sun = lux) matches three.js; the importer default `SPEC` divides by 683 lm/W and leaves three's lamps nearly dark. |

View transform is `Standard` (three writes plain sRGB). three's ACES tone map and grade are
not reproduced.

## Results (2026-12-15)

Sample assets (Khronos glTF-Sample-Assets, downloaded in-container to
`/restore/blender/samples/`): `Cameras.gltf` renders through `Camera` (auto) and
`Camera.001`; `BoxAnimated.glb` imports 2 actions at 30 fps (inner box 1.25–2.5 s →
frames 37.5–75, so no frame offset) and reports `no camera`, as expected.

Real exports, EEVEE 32 samples on llvmpipe, `--cpus 4`. SSIM is ffmpeg `ssim` "All" against
the browser frame (`/restore/film/frames/f%04d.png`, `/restore/first10s/frames/`):

| Shot | Frame (film) | Objects | Mesh objs | Tris | Lights | Materials | Images (missing) | Actions | Render | SSIM |
|---|---|---|---|---|---|---|---|---|---|---|
| S01 | 93 (f0093) | 2161 | 1621 | 81,559 | 6 | 766 | 27 (0) | 253 | 7.5 min | **0.741** |
| S03 | 90 (f0495) | 2067 | 1532 | 85,278 | 5 | 739 | 13 (0) | 247 | 0.5 min | 0.297 night world · **0.744** `WORLD=0.25,0.25,0.25` |
| S09 | 37 (f1582) | 717 | 659 | 24,406 | 4 | 116 | 13 (0) | 5 | 2 min | **0.824** |
| first10s shot1 | 90 (f0090) | 193 | 183 | 2,679 | 4 | 46 | 20 (0) | 7 | 1.5 min | 0.490 night · 0.497 grey |

Outputs in `/restore/blender/`: `<shot>_f<frame>.png` + `.json`, `*_grey.*` (grey world),
and `cmp_<name>.png` (left Blender, right browser, each 640×320).

Before the light-unit fix (`SPEC`, grey world) the same frames scored S01 0.608, S03 0.730,
S09 0.485, shot1 0.498.

### What matches, what does not

- Matches: geometry, layout, camera position/orientation, VFOV (world3d 40°, first10s 30°
  → 32.97 mm / 44.79 mm on a 24 mm vertical sensor), clip planes, animated nodes at the
  requested frame, embedded CanvasTexture images (signs, map, windows; none missing).
- Lower SSIM than the browser restore (0.9885) comes from shading, not geometry:
  no ambient/hemisphere light or sky background in glTF (replaced by `WORLD`), ShaderMaterial
  water/sky converted to MeshStandardMaterial by the export (no moon glitter streak in
  S01/shot1 at the browser's strength), rain/sprites skipped by the export, no bloom,
  ACES tone map or film grade, and EEVEE vs three shadow maps (S09 logs
  `Shadow buffer full` at 2130/2048 — some shadows drop). S03's lamp-lit map needs the grey
  world; its night render is dark with a bright stray band.
- Unlit sign materials (S09 price sign) render darker than in the browser.
