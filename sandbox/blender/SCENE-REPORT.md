# Blender scene setup for the ember3d glTF exports

`setup_scene.py` loads one exported `.glb` (world3d `S01`–`S18`, first10s `shot1`/`shot2`), applies the three.js renderer state the export carries in `extras.ember3d`, merges an optional per-shot override, and saves a `.blend` that renders like the film when opened in Blender (4.3, EEVEE Next). `render_shot.py` renders one film frame through the same setup.

```sh
# EEVEE Next needs a GL context, so Blender runs under Xvfb inside ember3d-blender (repo root as cwd)
blend() { docker run --rm --cpus 4 --memory 6g -v ember3d-restore:/restore -v "$PWD/sandbox/blender:/opt/scene" \
  ${SHOTS_DIR:+-e SHOTS_DIR=$SHOTS_DIR} --entrypoint sh ember3d-blender -c 'Xvfb :99 -screen 0 1280x720x24 -nolisten tcp &
  while [ ! -e /tmp/.X11-unix/X99 ]; do sleep 0.1; done; export DISPLAY=:99
  exec blender -b --factory-startup --python-exit-code 1 -P "$@"' sh "$@"; }
blend /opt/scene/setup_scene.py -- /restore/gltf/world3d/S03.glb /restore/blender/blend/S03.blend   # .blend
blend /opt/scene/render_shot.py -- /restore/gltf/world3d/S03.glb 494 /restore/blender/S03_f494.png  # one frame
docker run --rm -v ember3d-restore:/r -v ~/Downloads/ember3d-gltf/blend:/dl ember3d-pil cp /r/blender/blend/S03.blend /dl/
```

- `render_shot.py -- <glb> <film frame> <out.png> [<out.blend>]`. The frame is the film frame number, `round(t*30)`.
- Each run takes about 40 s on 4 CPUs (llvmpipe): about 5 s to import and the rest to render.
- Each `.blend` packs its textures and generated images, so it opens anywhere. Blender's frame numbers equal film frame numbers: the scene range is `frame0..frame1`, and every action and NLA strip is shifted by `frame0`.
- The resolved config is stored on the scene as the custom property `ember3d_config` (JSON).

## What the setup does (three.js → Blender mapping)

| three.js state | Blender | exactness |
|---|---|---|
| `toneMapping` ACESFilmic + `toneMappingExposure` | Compositor group `ThreeACESFilmic`: three's own curve (`exposure/0.6`, ACES input matrix, RRT+ODT fit, output matrix, saturate), node for node. View transform is `Standard` with look None. | exact. Blender 4.3 has no ACES view. The SSIM test below chose this over AgX and Filmic. |
| AgX / Neutral / None | view transform `AgX` / `Khronos PBR Neutral` / `Standard`, exposure `log2(exposure)` | approximate (AgX) |
| `scene.background` | `film_transparent` plus Alpha Over in the compositor. world3d renders straight to the canvas, so the clear colour is laid over **after** tone mapping. first10s renders through EffectComposer, so it is laid over **before**. The world colour seen by camera rays is the same colour, for the viewport. | exact |
| `HemisphereLight` | Node group `Ember3dHemi` in every lit material. It adds an emission of `base·(1−metallic)·mix(ground, sky, 0.5·n.z+0.5)·I/π·alpha`, which is three's unshadowed, diffuse-only hemi term. | exact for diffuse. It is not done in the world because EEVEE Next bakes one world probe for both diffuse and reflections, and three hemi lights have no specular. Putting them in the world brightened S09's wet street. |
| `scene.environment` (first10s) | The world colour for non-camera rays is the equirect PNG beside the glb, rotated 180° about Z (three `u = atan2(z,x)` against Blender after the Y-up→Z-up turn). It gives both diffuse and specular. | per-material `envMapIntensity` is ignored (water uses 0.7) |
| `DirectionalLight` lux `I` | sun strength `I` | Measured: a white Lambert plane under a Blender sun of strength 1 renders 1/π. That equals three's `I/π`. |
| `PointLight`/`SpotLight` cd `I` | `4π·I` W | Measured: 100 W at 1 m renders 2.53 = 100/(4π²), and three gives `I/π`. Decay 1.6–1.8 and the `range` cutoff are lost, because Blender is always `d⁻²`. |
| shadows | off by default: world3d has no shadow map, and first10s casts only from lights with `castShadow`, which glTF does not carry. Use `lights.shadows` to turn them on. | |
| `lightTracks` | `energy` keyframed every frame with the conversion above. A hemi light name in `lightTracks` keyframes the `Ember3dHemi` colours. | |
| `opacityTracks` | The material's alpha socket gets a keyframed multiplier `opacity/exported opacity`, and the material is set to Blended. Materials with `alphaMode` OPAQUE are skipped, because three ignores opacity unless `transparent`. | |
| `emissiveTracks` | Principled `Emission Strength` keyframed every frame | |
| `additive` (AdditiveBlending) | `Add(Transparent, Mix(alpha, black, shader))`, which is `dst + a·colour` | exact |
| `fog` exp2 / linear | Node group `Ember3dFog`, mixed into every material except `fogExclude`: `mix(S, a·Emission(fog) + (1−a)·Transparent, 1−exp(−(d·z)²))` on the camera's view Z depth, as three does. Alpha is kept. | exact (pre-tonemap, as in first10s) |
| `post` (camera_post.js POST) | The compositor converts the tone-mapped image to display sRGB, then applies the GradeShader steps in order: temperature, lift, contrast and pivot (one multiply-add per channel), saturation with red protect, vignette, and luma grain. It clamps the result and converts back to linear. | Exact, except grain. The vignette is a packed 1280×640 factor image with three's smoothstep. The grain is a packed Gaussian field with the same sigma, shifted by a random wrap offset each frame; it is not three's hash. Tilt-blur DOF (shot2) is not built. |
| glTF LINES (rain `LineSegments`) | Imported edges never render, so each edge becomes a poly-curve tube `lineWidthPx` wide at the object's mean camera distance, parented to the line object. | approximate width |
| `EXT_mesh_gpu_instancing`, sprites → quads, points → instanced quads | Blender's importer handles these; nothing extra is done. | |

The camera is `Camera_<shot>`. Render settings: EEVEE Next, 1280×640, 30 fps, 32 TAA samples, ray tracing off (three has no SSR or SSGI).

## Per-shot overrides: `sandbox/blender/shots/<shot>.json`

`<shot>` is the glb name up to the first `_`: `S03`, `shot1`, `shot2`. The file is deep-merged over the config resolved from the extras, so it may hold any key below. Dicts merge key by key; lists and scalars replace. The `SHOTS_DIR` environment variable points at another directory, which is useful for trying variants. It is a container path: for example, put variants in `sandbox/blender/try/` (do not commit it) and set `SHOTS_DIR=/opt/scene/try`.

```jsonc
{
  "background": [r, g, b],            // linear
  "backgroundToneMapped": false,      // true: the clear colour goes through the tone map (EffectComposer lanes)
  "toneMapping": "ACESFilmic",        // AgX | Neutral | None
  "exposure": 1.25,                   // three toneMappingExposure
  "tonemap": "fit",                   // fit = three's curve in the compositor; "view" = Blender view transform
  "viewTransform": "AgX", "look": "None", "viewExposureStops": 0.0,   // only for tonemap "view"
  "fog": {"type": "exp2", "color": [r, g, b], "density": 0.0018},     // or {"type":"linear","color":..,"near":..,"far":..} or null
  "fogExclude": ["Scene_Mesh3_mat"], "fogInclude": ["glob*"],         // material names / fnmatch globs
  "hemiLights": [{"name": "..", "sky": [..], "ground": [..], "intensity": 0.55}],
  "world": {"hemiMult": 1.0, "ambient": [r, g, b]},  // ambient = world radiance for non-camera rays when there is no environment
  "environment": {"image": "x_env.png", "intensity": 1.0},           // or {"stops": [[0, "#1E2C3E"], [0.52, "#566976"], ...]} (v=0 zenith)
  "lights": {"directional": 1.0, "point": 1.0, "spot": 1.0,          // multipliers by light type
             "byName": {"extB/PointLight_*": 1.5},                    // multiplier by light node name (glob)
             "shadows": {"default": false, "shot2_DirectionalLight69": true}},
  "lightTracks": {"<light>": [..]}, "opacityTracks": {"<mat>": [..]}, "emissiveTracks": {"<mat>": [..]},
  "additive": ["<mat or glob>"],
  "post": {"contrast": 1.1, "vignetteCornerMultiply": 0.6},          // merged into the grade; null removes the grade
  "materials": {"<mat or glob>": {
      "inputs": {"Roughness": 0.4, "Base Color": [r, g, b]},          // any Principled BSDF input by UI name
      "alpha": 0.5, "fog": false, "additive": true, "hide": true}},
  "lineWidthPx": 1.0,
  "render": {"samples": 32, "resolution": [1280, 640]},
  "frame0": 405, "frame1": 584, "fps": 30
}
```

To tune a shot, render the mid frame with `SHOTS_DIR` pointing at a scratch directory, measure SSIM against the film frame, keep the variant that scores best, and commit it as `shots/<shot>.json`:

```sh
ffmpeg -i film/frames/f0494.png -i S03_f494.png -lavfi ssim -f null - 2>&1 | grep -o 'All:[0-9.]*'
ffmpeg -i film.png -i before.png -i after.png -filter_complex hstack=3 compare.png
```

Film frames are in the volume: world3d `/restore/film/frames/f%04d.png` (index `round(t*30)`), first10s `/restore/first10s/frames/f%04d.png`.

## Proof: S03, S09, shot1

"Before" is `import_render.py` with its defaults: Standard view, a flat 0.25 world, the importer's lighting units, and no fog, grade or tone map. "After" is `render_shot.py` with no override file; every value comes from the extras. SSIM is ffmpeg's `ssim` All value, comparing the film frame with the render at 1280×640. Side-by-side strips (film | before | after) are `/restore/blender/compare/<shot>_f<frame>.png`.

| shot | film frame | before | after |
|---|---|---|---|
| S03 | f0494 | 0.7435 | **0.9875** |
| S09 | f1582 | 0.5082 | **0.9567** |
| shot1 | f0090 | 0.4993 | **0.5024** |

shot1's SSIM stays low even though its colours match: the mean luma is 70.4 in the film and 70.9 in the render. Three things keep it low:
- **Grain.** The film has per-pixel grain at σ = 3/255 and so does the render, but the two noise fields are independent. With grain off, the score was 0.548.
- **The water ripple normal map.** It scrolls by UV offset in three; the glTF stores the t0 offset, so the ripple pattern at f90 differs.
- **The mist band drift**, for the same reason.

Texture-offset animation has no channel in the export contract.

Choosing the tone map by SSIM (same scene setup, before the hemi and reflection fix):

| tone map | S03 | S09 |
|---|---|---|
| three ACES fit (compositor) | **0.9880** | **0.9350** |
| AgX view | 0.9709 | 0.8581 |
| Filmic view | 0.9523 | 0.7997 |

Generic fixes found while tuning, which now apply to every shot:
- **Hemi lights moved from the world to the materials.** This raised S09 from 0.9469 to 0.9567: the wet street had been reflecting the hemi sky, which three never does.
- **glTF lines become tubes.** This raised S09 from 0.9350 to 0.9419, because the rain streaks now render.
- **Grain changed** from Blender's legacy Noise texture to a Gaussian field. The Noise texture node output a biased value that darkened shot1 by about 4/255.

## Not reproduced

- UV-offset and texture animation: water ripple, mist and cloud drift, streak shimmer. Canvas textures that are redrawn keep their t0 pixels.
- Point-light decay other than 2, and the `range` cutoff.
- Per-material `envMapIntensity`.
- shot2's tilt-blur DOF band.
- In world3d, three mixes blended transparents over the clear colour after tone mapping; Blender tone-maps the premultiplied colour first. This only changes semi-transparent edges against the sky.
