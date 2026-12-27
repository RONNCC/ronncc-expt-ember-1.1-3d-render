# Living world → Blender (L7)

The browser player (`src/living/living.html`) renders the world from the recorded tape. The same world goes to
Blender as a baked glTF, for 4K Cycles stills and an EEVEE clip of a shot.

```
tape (out/m1.tape.*) + district + views + shot
   │  src/living/export-gltf.mjs  (headless Chromium, in-page export-gltf-page.js, three GLTFExporter)
   ▼
<name>.glb  (+ <name>.json bake report, Khronos validator)
   │  sandbox/living/blender_living.py  (imports sandbox/blender/setup_scene.py as a module)
   ▼
Cycles 4K PNG stills (OpenImageDenoise)  /  EEVEE 1280x640 clip → mp4
```

## Bake (`src/living/export-gltf.mjs`)

```
node export-gltf.mjs --shot umbrella_crane [--tape ./out/m1] [--out out/gltf]          # shot range t0..t1
node export-gltf.mjs --shot umbrella_crane --full --name district_60s                   # whole tape, shot camera over it
```

The page loads `living.html?shot=<shot>` exactly as the preview does, then samples `__setTime(t)` every frame
(30 fps, film frame = round(t·30), frames `round(t0·30) .. +round((t1−t0)·30)−1`, as `shot.js frameCount`).

- Every node whose TRS or visibility changes gets position/rotation/scale keys in one clip named `<name>`.
  Visibility toggles become scale 0.
- **Animated `InstancedMesh`** (pedestrian body parts, umbrellas): Blender's glTF importer cannot animate
  `EXT_mesh_gpu_instancing` instances, so each instance becomes a node `<mesh>_i<k>` (geometry shared). Parked or
  hidden instances get scale 0. Instance colours become material copies `<material>_c<k>`.
- **Rain**: the `weather` group (rain streaks, splash rings) and any instanced mesh over 3000 instances are exported
  **static**. They keep the mid-frame matrices of the instances that are active and in view (first/mid/last camera
  frustum, within 80 m), capped at `--snapshot-max` (6000). Streaks do not fall in Blender. A clip shows frozen rain,
  so add motion blur or a particle system in Blender for moving rain. `extras.ember3d.staticSnapshots` records frame, kept and visible counts.
- **Camera**: `Camera_<name>` with position/rotation keys from `shot.js`. The fov and DoF focus per frame go to extras
  (glTF cannot animate them).
- Lambert/Phong/other materials become `MeshStandardMaterial`. Colours over 1 are split into base + emissive strength.
  Directional lights are aimed at their target.
- A re-load check replays the clip and compares the camera with the live samples (`cameraReplayMaxErr` < 1e-3).
  The run fails if that check fails or the Khronos validator reports errors.

### `extras.ember3d`

The legacy keys are the ones `sandbox/blender/setup_scene.py` reads: `fps, frame0, frame1, background,
backgroundTrack?, toneMapping, exposure, outputColorSpace, fog, hemiLights, lightTracks, lightProps, opacityTracks,
emissiveTracks, uvTracks, additive, post`. The living keys are:

| key | meaning |
|---|---|
| `camera` | `{name, sensorHeight: 0.024, fovTrack: [deg per frame], dof: {fstop, focusTrack: [m per frame]} \| null}` |
| `fogDensityTrack` | exp2 fog density per frame (when the player's fog is `FogExp2` and varies) |
| `roughnessTracks` | `{material: [roughness per frame]}` for materials the views change in-page |
| `weather` | `{a: [[rain, wetness, windX, windZ] per frame], roughnessMul, colorMul}` (the tape's `weather` actor; muls = `weather.js` wetRoad) |
| `staticSnapshots` | `{mesh: {frame, kept, visible, of, note}}` |
| `living` | `{shot, t0, t1, tapeSeed, tapeFrames}` |

## Render (`sandbox/living/blender_living.py`)

```
blender -b --factory-startup --python-exit-code 1 -P sandbox/living/blender_living.py -- \
   <file.glb> <shot> <still|clip> <frames> <out>
```

- `frames`: still → `ends` (first, mid, last) or `f1,f2,…`; clip → `all` or `a-b`.
- `out`: still → directory (`<shot>_f<frame>.png`); clip → `.mp4` (frames in `<out>_frames/`).

The script imports `setup_scene` and patches `shot_key`, because the legacy file-name rule would turn
`umbrella_crane` into `umbrella`. It then calls `setup_scene.setup(glb)`, which builds the world, the hemisphere
emission, the fog, the light energies, the opacity/emissive tracks and the ACESFilmic compositor fit. After that it
adds the living extras:

- Fov: lens keys per frame on a 24 mm vertical sensor.
- DoF: f-stop, plus focus distance keys per frame.
- Fog density keys.
- Roughness tracks.
- When the page wet no material: `weather.roughnessMul/colorMul` keys on road-like materials (`*asphalt*`, `*road*`,
  `*kerb*`, `*sidewalk*`, `*zebra*`, …).

| mode | engine | resolution | env |
|---|---|---|---|
| still | Cycles CPU, adaptive sampling, max bounces 6, OIDN | 3840x1920 | `SAMPLES` (64), `STILL_RES`, `DENOISE=0` keeps raw |
| clip | EEVEE Next (needs Xvfb) | 1280x640 | `EEVEE_SAMPLES` (16), `CLIP_RES` |

**Cycles and single-sided materials.** three and EEVEE cull back faces of single-sided materials, but Cycles
ignores `use_backface_culling`. A camera inside or behind a one-sided block would see only its back faces (a uniform
dark frame). For stills, every culled material gets *Backfacing → Transparent*.

**Denoising.** Debian's arm64 Blender 4.3 is built without OpenImageDenoise, and OIDN ships no Linux arm64 binary.
Image `l7-blender-oidn` builds the OIDN 2.3.3 CLI on top of `ember3d-blender`. OIDN 2.5 needs ISPC 1.30, but Debian
has 1.26. The flow:

1. Cycles renders with `denoising_store_passes`. A compositor File Output node writes the albedo and normal EXRs.
2. The final tone-mapped PNG is denoised by `oidnDenoise --ldr --srgb --alb --nrm -q high`, converted through PFM with ffmpeg.

```dockerfile
FROM ember3d-blender
RUN apt-get update && apt-get install -y --no-install-recommends cmake g++ make ispc libtbb-dev python3 \
 && curl -sL https://github.com/RenderKit/oidn/releases/download/v2.3.3/oidn-2.3.3.src.tar.gz | tar xz -C /tmp \
 && cmake -S /tmp/oidn-2.3.3 -B /tmp/oidn-build -DCMAKE_BUILD_TYPE=Release -DCMAKE_INSTALL_PREFIX=/usr/local -DOIDN_APPS=ON \
 && make -C /tmp/oidn-build -j2 install && ldconfig && rm -rf /tmp/oidn-* /var/lib/apt/lists/*
```

## Reproducible opening20 bake and Blender preview

Run commands from the repository root. First record the story-driven 20-second
tape, validate the four-shot edit, then bake each shot using that same tape:

```sh
(
  cd src/living
  node record.mjs --story story/opening20.json --seconds 20 --out out/opening20
  node cut.mjs --edl edits/opening20.json --validate
  for shot in opening_harbour opening_crossing opening_map opening_tram; do
    node export-gltf.mjs --shot "$shot" --tape ./out/opening20 --out out/opening20/gltf
  done
)
```

This produces `src/living/out/opening20/gltf/<shot>.glb` plus bake reports.
Export uses headless Chromium; install the living dependencies and gltf-validator
as in `sandbox/living/Dockerfile` before running. The CLI shot range is authoritative;
each bake follows that shot's `t0..t1` frame interval. For a smaller offline Cycles
preview, render one still per shot in Blender's existing script:

```sh
for shot in opening_harbour opening_crossing opening_map opening_tram; do
  SAMPLES=1 DENOISE=0 STILL_RES=480x240 blender -b --factory-startup --python-exit-code 1 \
    -P sandbox/living/blender_living.py -- \
    src/living/out/opening20/gltf/"$shot".glb "$shot" still ends \
    src/living/out/opening20/preview
done
```

These are CPU Cycles renders with one sample and low resolution. This is only a
quick framing/material preview, not final image quality. Full-quality renders use
the documented defaults: 3840x1920, adaptive sampling, 64 samples, up to six
bounces, and denoising where OIDN is available. Missing OIDN on Linux arm64 means
raw Cycles PNGs unless the separate `l7-blender-oidn` image is used.

For the fast full-draft preview, render each shot as a Cycles clip with the tested
low-cost profile below (the script's default clip engine is EEVEE, which was too
slow at 35–45 seconds per frame). This is a quality preview, not a final-quality
render. Run from the repository root after baking:

```sh
mkdir -p src/living/out/opening20/clips
for shot in opening_harbour opening_crossing opening_map opening_tram; do
  EMBER_ENGINE=cycles EMBER_CYCLES_SAMPLES=1 EMBER_CYCLES_MAX_BOUNCES=2 \
  EMBER_CYCLES_DIFFUSE_BOUNCES=1 EMBER_CYCLES_GLOSSY_BOUNCES=1 \
  EMBER_DENOISER=off CLIP_RES=480x240 blender -b -t 2 \
    --factory-startup --python-exit-code 1 -P sandbox/living/blender_living.py -- \
    src/living/out/opening20/gltf/"$shot".glb "$shot" clip all \
    src/living/out/opening20/clips/"$shot".mp4
done
printf "file 'opening_harbour.mp4'\nfile 'opening_crossing.mp4'\nfile 'opening_map.mp4'\nfile 'opening_tram.mp4'\n" \
  > src/living/out/opening20/clips/concat.txt
ffmpeg -y -loglevel error -f concat -safe 0 \
  -i src/living/out/opening20/clips/concat.txt -c copy \
  src/living/out/opening20/opening20_silent.mp4
```

The concat file uses paths relative to its own directory; each segment must have
matching codec, frame rate, and resolution. The script writes frame directories
beside each mp4. This workflow documents the running preview profile; it does not
claim that all four outputs or the concat have finished. For source comparison,
run the existing metric from repository root:

```sh
python3 tools/measure/score.py src/living/out/opening20/opening20_silent.mp4
```

The score tool compares up to the first 600 frames, sampling phases A–D against
original frames 0–599. The tram tail's 15 frames are therefore measured only at
the beginning of the 20-second scope, not against the reference's continuation
through frame 719. The metric is grayscale SSIM with mean absolute pixel error
and RGB offset; no score is claimed here. It compares rendered camera footage,
not sprites or source pixels. The preview settings above are intentionally low
quality; judge final appearance with full-quality Cycles renders.

## Docker runs (`--cpus 2 --memory 4g`)

Use `l7-living` = `sandbox/living/Dockerfile` + `npm i --no-save gltf-validator@2.0.0-dev.3.10`. Copy the
sources over the image's `node_modules`, then:

```sh
cp -r /src/. /app/src/living/ && cd /app/src/living
cp /restore/living/tape/m1.tape.* out/
node export-gltf.mjs --shot umbrella_crane --out /restore/living/gltf --gpu swiftshader --chrome /usr/bin/chromium
```

Blender (`l7-blender-oidn`, entrypoint `sh`):

```sh
Xvfb :99 -screen 0 1280x720x24 -nolisten tcp & while [ ! -e /tmp/.X11-unix/X99 ]; do sleep 0.1; done
blender -b --factory-startup --python-exit-code 1 -P /work/sandbox/living/blender_living.py -- \
  /restore/living/gltf/umbrella_crane.glb umbrella_crane still ends /restore/living/hires          # SAMPLES=24
blender ... umbrella_crane clip all /restore/living/hires/umbrella_crane_eevee.mp4                 # EEVEE_SAMPLES=8
```

## Final artifacts (volume `ember3d-restore`, mounted `/restore`)

Finished 2026-12-16. Probe every file with ffprobe before trusting it (`identify` is not in the image).

Bake inputs:

| path | notes |
|---|---|
| `living/tape/m1.tape.bin` + `m1.tape.json` | recorded tape (11 MB dir) |
| `living/gltf/umbrella_crane.glb` + `.json` | shot bake, t 17.5–29.5 s, frames 525–884 @30 fps, 360 frames, 12,796,340 bytes; validator 0 errors |
| `living/gltf/district_60s.glb` + `.json` | whole-tape bake, 38 MB |

4K Cycles stills (`living/hires/`, all probed 3840x1920 PNG, OIDN-denoised):

| file | bytes |
|---|---|
| `umbrella_crane_f0525.png` | 4,835,939 |
| `umbrella_crane_f0704.png` | 5,866,241 |
| `umbrella_crane_f0884.png` | 5,886,199 |

The browser preview stills are separate, in `living/preview/`: `umbrella_crane_t17.5.png`,
`umbrella_crane_t23.5.png`, `umbrella_crane_t28.5.png`, each 1280x640. The five preview clips
(`umbrella_crane`, `tram_pov`, `drone_overhead`, `taxi_follow`, `shopfront_dolly`) are also there,
1280x640 @30 fps h264.

EEVEE clip (`living/hires/`):

- `umbrella_crane_eevee_frames/f0525.png … f0884.png` — 360 frames, 1280x640, no gaps.
  The first run was killed at f0747 (223 frames). The rest was finished without re-rendering them:
  the clip spec is a range, so f0748–884 went to a segment file, its frames were copied into the
  main frames dir, and the full sequence was encoded once:

  ```sh
  # segment render: frames land in umbrella_crane_eevee_part2_frames/, script encodes that range only
  EEVEE_SAMPLES=8 blender -b --factory-startup --python-exit-code 1 -P /work/sandbox/living/blender_living.py -- \
    /restore/living/gltf/umbrella_crane.glb umbrella_crane clip 748-884 \
    /restore/living/hires/umbrella_crane_eevee_part2.mp4
  cp /restore/living/hires/umbrella_crane_eevee_part2_frames/*.png \
     /restore/living/hires/umbrella_crane_eevee_frames/
  ffmpeg -y -loglevel error -framerate 30 -start_number 525 \
    -i /restore/living/hires/umbrella_crane_eevee_frames/f%04d.png -frames:v 360 \
    -c:v libx264 -crf 17 -pix_fmt yuv420p /restore/living/hires/umbrella_crane_eevee.mp4
  ```

  (Same encode params the script uses for `clip all`.) The segment mp4/frames dir are deleted
  once their frames are merged.
- `umbrella_crane_eevee.mp4` — h264, 1280x640, 30 fps, 360 frames, 12.0 s, 4,848,562 bytes, full decode OK.

Verify:

```sh
ffprobe -v error -select_streams v:0 -show_entries stream=codec_name,width,height,avg_frame_rate,nb_frames \
  -show_entries format=duration,size -of default=noprint_wrappers=1 /restore/living/hires/umbrella_crane_eevee.mp4
for p in /restore/living/hires/umbrella_crane_f*.png; do ffprobe -v error -select_streams v:0 \
  -show_entries stream=width,height -of csv "$p"; done
```

## Known parity gaps

- **Point-light falloff.** three point lights use `decay` 1.6 and a `distance` cutoff; Blender lights are
  inverse-square with no cutoff. Lamps light their own pool and fall off faster. The values are in `lightProps`.
- **Rain.** The rain is static, without motion blur or streak transparency ramps.
- **Puddle ripples.** The puddle ripple shader (`onBeforeCompile`) is not exported. Puddles are flat glossy discs.
- **DoF.** Blender uses a real thin lens at the shot f-stop. The browser uses BokehPass, so background blur differs in strength.
- **Fog and tone map.** These come from the legacy setup (three Fog factor per material, ACESFilmic fit in the compositor).
- **Instance colours.** These are taken at the first frame of the bake. A pedestrian who respawns with another variant keeps the first colour.
