# Opening the ember3d 3D scenes in Blender (Mac)

For a Mac with Blender 4.3 or newer installed. All numbers here come from
[`SCENE-REPORT.md`](SCENE-REPORT.md), [`../gltf/REPORT.md`](../../archive/sandbox/gltf/REPORT.md),
[`../first10s/GLTF-REPORT.md`](../../archive/sandbox/first10s/GLTF-REPORT.md) and the shard reports in
[`shards/`](shards/).

## What files exist

Release `v2.1.0-3d-assets` (built by [`archive/sandbox/package-3d-release.sh`](../../archive/sandbox/package-3d-release.sh)):

| asset | contents |
|---|---|
| `ember3d-gltf-world3d.zip` | `S01.glb … S18.glb`, one per camera shot of the full 122 s film, plus `index.json` (time and frame range, camera name, size per shot) |
| `ember3d-gltf-first10s.zip` | `shot1_harbour.glb`, `shot2_crossing.glb` (the first-10 s film), their environment PNGs and `index.json` |
| `ember3d-blend-shots.zip` | one ready `.blend` per shot (`S01.blend …`, `shot1.blend`, `shot2.blend`): camera, frame range, world, lights, tone map and grade already set up; textures packed |
| `ember3d-film-master.zip` | `film_master.blend`, all shots in one file (coming; only present once built) |
| `SHA256SUMS` | checksums of the zips |

Locally the same files are in `~/Downloads/ember3d-gltf/` (`world3d/`, `blend/`).

## Open a `.blend` (easiest)

1. Double-click `S03.blend` (or File › Open).
2. The active camera is already `Camera_S03` and the timeline range is the shot's film frames.
3. Hover the 3D viewport, press **Numpad 0** to look through the camera
   (no numpad: View › Cameras › Active Camera). Press **Space** to play.
4. The film look (three.js ACES tone map, grade, vignette, grain, background) is built in
   the **Compositor**. Set the viewport to *Rendered* with compositor enabled, or press F12
   to render a frame. Render engine is EEVEE, 1280×640, 30 fps, 32 samples.

The resolved setup is stored on the scene as the custom property `ember3d_config` (JSON).

## Import a `.glb` directly

1. File › Import › glTF 2.0 (.glb/.gltf), pick e.g. `S09.glb`.
2. In the import panel set **Lighting Mode** to **Standard**. This is the importer's
   `COMPAT` mode: point lights become W = cd·4π, suns = lux, which matches three.js.
   The default (`SPEC`, "Standard (physical)" divides by 683 lm/W) leaves the lamps nearly dark.
3. A raw import has geometry, cameras, animation and textures, but no world light,
   background, fog, tone map or grade (glTF cannot carry them). To rebuild those, open the
   **Text Editor**, open [`setup_scene.py`](setup_scene.py) from this repo and run it on the
   same `.glb`; it reads `extras.ember3d` from the file and merges `shots/<shot>.json` if
   present. It is written for background mode
   (`blender -b -P setup_scene.py -- <in.glb> <out.blend>`, see [`README.md`](README.md)),
   so the command-line form is the reliable one:

   ```sh
   /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup \
     -P sandbox/blender/setup_scene.py -- ~/Downloads/ember3d-gltf/world3d/S09.glb ~/S09.blend
   ```

## Frame numbering

Blender frame = film frame (30 fps, `round(t*30)`). Each `.blend` has range
`frame0..frame1`, and every action/NLA strip is shifted by `frame0`. A raw `.glb` import
instead starts its clip at 0, so add `frame0` from `index.json` to get the film frame.

## Shots

SSIM = ffmpeg `ssim` All, Blender render vs film frame (world3d: `/restore/film/frames`,
first10s: restored three.js render `/restore/first10s/frames`), 1280×640, 32 samples, after
any committed override, at frames first+5 / mid / last−5.

| shot | film time (s) | frames | SSIM (3 frames) | override | known gaps |
|---|---|---|---|---|---|
| S01 | 0.00–6.27 | 0–187 | 0.906 / 0.875 / 0.868 | none | harbour water ripple/reflection pattern frozen at t0; grain |
| S02 | 6.27–13.50 | 188–404 | 0.987 / 0.989 / 0.987 | none | grain, sky edges |
| S03 | 13.50–19.50 | 405–584 | 0.992 / 0.988 / 0.988 | none | grain, sky edges |
| S04 | 19.50–24.00 | 585–719 | not yet measured | — | blend not yet built |
| S05 | 24.00–35.27 | 720–1057 | not yet measured | — | blend not yet built |
| S06 | 35.27–41.00 | 1058–1229 | not yet measured | — | blend not yet built |
| S07 | 41.00–44.27 | 1230–1327 | 0.979 / 0.979 / 0.979 | none | rain and grain random |
| S08 | 44.27–51.50 | 1328–1544 | 0.965 / 0.934 / 0.930 | none | street glow under umbrella wider/dimmer |
| S09 | 51.50–54.00 | 1545–1619 | 0.971 / 0.957 / 0.915 | none | heavy rain, grain |
| S10 | 54.00–58.00 | 1620–1739 | 0.975 / 0.967 / 0.970 | none | rain shimmer, UV drift |
| S11 | 58.00–61.50 | 1740–1844 | 0.959 / 0.958 / 0.982 | `S11.json` (alley sprite alpha 0.32) | sprite does not billboard |
| S12 | 61.50–65.00 | 1845–1949 | 0.988 / 0.989 / 0.989 | none | — |
| S13 | 65.00–72.50 | 1950–2174 | 0.945 / 0.958 / 0.965 | `S13.json` (leaf tint, hide puddle reflections) | wet pavement reflection drift |
| S14 | 72.50–77.27 | 2175–2317 | 0.822 / 0.885 / 0.884 | `S14.json` (same) | point-light decay ≠ 2 (floor plaque gradient) |
| S15 | 77.27–84.50 | 2318–2534 | 0.911 / 0.906 / 0.899 | `S15.json` (same) | light decay, per-instance leaf colour |
| S16 | 84.50–89.50 | 2535–2684 | 0.921 / 0.927 / 0.918 | none | moon glint on sea missing |
| S17 | 89.50–94.77 | 2685–2842 | 0.988 / 0.990 / 0.981 | none | — |
| S18 | 94.77–122.77 | 2843–3682 | 0.902 / 0.982 / 0.538 | `S18.json` (title fade) | teal sky haze; title fade still brighter (near-black frame, grain dominates) |
| shot1 | 0.00–6.27 | 0–187 | 0.805 / 0.501 / 0.486 | none | water ripple + mist drift frozen; grain (blurred SSIM 0.97 / 0.72 / 0.69) |
| shot2 | 6.27–10.00 | 188–299 | 0.621 / 0.581 / 0.589 | `shot2.json` (key-light shadows, ripple alpha) | sharp vs soft shadows, ripple animation, tilt-blur DOF (blurred SSIM 0.90 / 0.84 / 0.84) |

Note: shot1/shot2 were tuned against the restored three.js render, which is itself a
different grade from the released first-10 s mp4 (SSIM 0.36–0.39 between the two).

## What is not reproduced

- UV-offset / texture animation: water ripple, mist and cloud drift, rain shimmer.
  Redrawn canvas textures keep their first-frame pixels.
- Point-light decay other than 2 and three's `range` cutoff (Blender is always d⁻²).
- Per-material `envMapIntensity`.
- shot2's tilt-blur depth-of-field band; three's soft (PCF) shadows render sharp.
- Display-space alpha blending: three blends transparents after tone mapping, Blender
  before, so fades of bright transparents (S18 title, ext-C) are too bright.
- Film grain is a Gaussian field with the right sigma but an independent pattern; rain
  streak positions are random per run.
- Camera-facing sprites are fixed quads facing the camera at the shot's middle frame.
