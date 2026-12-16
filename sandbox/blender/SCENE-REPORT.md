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
| `scene.background` | `film_transparent` plus Alpha Over in the compositor. world3d renders straight to the canvas, so the clear colour is laid over **after** tone mapping. first10s renders through EffectComposer, so it is laid over **before**. The world colour seen by camera rays is the same colour, for the viewport. `backgroundTrack` (one linear colour per frame) keyframes both. | exact |
| `HemisphereLight` | Node group `Ember3dHemi` in every lit material. It adds an emission of `base·(1−metallic)·mix(ground, sky, 0.5·n.z+0.5)·I/π·alpha`, which is three's unshadowed, diffuse-only hemi term. `hemiLights[i].skyTrack` / `groundTrack` (one colour per frame) keyframe its colours. | exact for diffuse. It is not done in the world because EEVEE Next bakes one world probe for both diffuse and reflections, and three hemi lights have no specular. Putting them in the world brightened S09's wet street. |
| `scene.environment` (first10s) | The world colour for non-camera rays is the equirect PNG beside the glb, rotated 180° about Z (three `u = atan2(z,x)` against Blender after the Y-up→Z-up turn). It gives both diffuse and specular. | per-material `envMapIntensity` is ignored (water uses 0.7) |
| `DirectionalLight` lux `I` | sun strength `I` | Measured: a white Lambert plane under a Blender sun of strength 1 renders 1/π. That equals three's `I/π`. |
| `PointLight`/`SpotLight` cd `I` | `4π·I` W | Measured: 100 W at 1 m renders 2.53 = 100/(4π²), and three gives `I/π`. |
| point/spot `decay` ≠ 2 or `distance` > 0 (`lightProps`, else the glTF `range`) | EEVEE lights are always `d⁻²` with no smooth cutoff. For an unshadowed light the Blender light's diffuse is turned off (`diffuse_factor` 0) and `Ember3dHemi` adds three's diffuse instead: `base·(1−metallic)·colour·I/π·max(n·l,0)·att(d)·alpha`, with `att = 1/max(d^decay, 0.01)·clamp(1−(d/distance)⁴)²` and, for spots, `smoothstep(cos outer, cos inner, cos θ)`. Light position and direction are keyframed when the light moves. The light keeps its specular, scaled by `att(d)·d²` at the light–camera distance `d`. | diffuse exact (three's world3d lights cast no shadows); specular exact only at that distance |
| shadows (`lightProps.castShadow`) | `use_shadow` = a name/glob entry in `lights.shadows`, else the export's `castShadow` (three `castShadow && renderer.shadowMap.enabled`, so false for all of world3d), else `lights.shadows.default`. | |
| soft shadows (`lightProps`) | Sun: `angle` = `lights.angle[<name or glob>]` (degrees), else `lightProps.angleDeg`. The exporter derives `angleDeg = 2·atan(p/2)`, with `p = shadowRadius × shadow-frustum width / shadowMapSize` the PCF blur in metres, seen across a 1 m occluder–receiver gap (shot2 key sun: 4 × 12 m / 1024 → 2.685°). Point/spot with `castShadow`: `shadow_soft_size = shadowRadius·tan(fov/2)/shadowMapSize·d`, the PCF blur angle (fov 90° for points, the cone for spots) at the light–camera distance `d`. Lights without shadows keep radius 0. | approximate: PCF blur is a constant width, a Blender penumbra grows with the occluder gap |
| `lightTracks` | `energy` keyframed every frame with the conversion above. A hemi light name in `lightTracks` keyframes the `Ember3dHemi` colours. | |
| `opacityTracks` | The material's alpha socket gets a keyframed multiplier `opacity/exported opacity` (or a keyframed Value node, so the hemi, fog and additive nodes that read the alpha follow it), and the material is set to Blended. Transparency overlap is keyframed off while the opacity is above 0.6, so a near-opaque mesh hides its own back faces, as three's depth write does. Materials with `alphaMode` OPAQUE are skipped, because three ignores opacity unless `transparent`. | |
| display-space opacity (world3d) | world3d blends in display space, `a·T(c) + (1−a)·dst` with `T` = sRGB(ACES(exposure·c)); Blender blends before the tone map, `T(a·c + …)`, which shows faint fades several times too bright (S18 title: max luma 99 against 24). For flat materials of an opacity track, each frame's opacity is replaced by `a'` with `Y(T(a'·c)) = a·Y(T(c))` (luma, bisection), `c` = the material's linear colour: unlit base colour, else emissive colour × strength (per-frame `emissiveTracks`), times the alpha-weighted mean of its texture. Only when `Y(T(c))` is at least 4× the clear colour's display luma: bright glows and text over a dark frame. Lit-only and dark materials (black fade planes) keep `a`. Not done for first10s, which blends before its OutputPass. | exact over black for a flat colour; an approximation over lit pixels or textured colour |
| `uvTracks` | Each listed material slot (`map` → the textures feeding Base Color and Alpha, `emissiveMap` → Emission Color, `normalMap`/`bumpMap` → Normal, `alphaMap`, `roughnessMap`, `metalnessMap`; every texture of an unlit material for `map`) gets a Mapping node (type Texture, replacing the importer's static transform) keyframed every frame, linear interpolation. three's `uv' = diag(repeat)·R(−rotation)·uv + offset` (centre 0) in glTF UV space with `v_blender = 1 − v_gltf` is Location `−A⁻¹b`, Rotation `−rotation`, Scale `1/repeat`, where `A = diag(repeat)·R(rotation)` and `b = (sx·sin r + tx, 1 − sy·cos r − ty)`. | exact |
| `<name>_sprite` quads (three `Sprite`) | The export bakes each quad facing the camera at the shot's middle frame. A Copy Rotation constraint (world space, replace) copies the rotation of an empty `<name>_sprite\|billboard` parented to the camera that holds the quad's rotation relative to the camera at that frame. The quad stays parallel to the image plane, as a three Sprite does, while its baked location and scale animate. A Damped Track/Track To would point the quad at the camera position, which tilts sprites off the view axis. | exact for sprites with constant `material.rotation` |
| `emissiveTracks` | Principled `Emission Strength` keyframed every frame | |
| `additive` (AdditiveBlending) | `Add(Transparent, Mix(alpha, black, shader))`, which is `dst + a·colour` | exact |
| `fog` exp2 / linear | Node group `Ember3dFog`, mixed into every material except `fogExclude`: `mix(S, a·Emission(fog) + (1−a)·Transparent, 1−exp(−(d·z)²))` on the camera's view Z depth, as three does. Alpha is kept. | exact (pre-tonemap, as in first10s) |
| `post` (camera_post.js POST) | The compositor converts the tone-mapped image to display sRGB, then applies the GradeShader steps in order: temperature, lift, contrast and pivot (one multiply-add per channel), saturation with red protect, vignette, and luma grain. It clamps the result and converts back to linear. | Exact, except grain. The vignette is a packed 1280×640 factor image with three's smoothstep. The grain is a packed Gaussian field with the same sigma, shifted by a random wrap offset each frame; it is not three's hash. Tilt-blur DOF (shot2) is not built. |
| glTF LINES (rain `LineSegments`) | Imported edges never render, so each edge becomes a poly-curve tube `lineWidthPx` wide at the object's mean camera distance, parented to the line object. | approximate width |
| `EXT_mesh_gpu_instancing`, points → instanced quads, per-instance colours | Blender's importer handles these; the export splits an `instanceColor` mesh into one node and material per colour (`<mat>_c1`, …), since the importer ignores `_COLOR_0`. Nothing extra is done. | |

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
  "world": {"hemiMult": 1.0, "ambient": [r, g, b]},  // ambient = world radiance for non-camera rays when there is no environment
  "environment": {"image": "x_env.png", "intensity": 1.0},           // or {"stops": [[0, "#1E2C3E"], [0.52, "#566976"], ...]} (v=0 zenith)
  "backgroundTrack": [[r, g, b], ...],                                // linear, one per frame frame0..frame1
  "hemiLights": [{"name": "..", "sky": [..], "ground": [..], "intensity": 0.55,
                  "skyTrack": [[r, g, b], ...], "groundTrack": [[r, g, b], ...]}],   // tracks optional
  "lights": {"directional": 1.0, "point": 1.0, "spot": 1.0,          // multipliers by light type
             "byName": {"extB/PointLight_*": 1.5},                    // multiplier by light node name (glob)
             "shadows": {"default": false, "shot2_DirectionalLight69": true},   // a named entry beats lightProps.castShadow
             "angle": {"shot2_DirectionalLight69": 2.7}},             // sun angular diameter, degrees (beats lightProps.angleDeg)
  "lightProps": {"<light>": {"castShadow": true, "shadowRadius": 4, "shadowMapSize": 1024,
                             "angleDeg": 2.685, "decay": 1.8, "distance": 30}},
  "lightTracks": {"<light>": [..]}, "opacityTracks": {"<mat>": [..]}, "emissiveTracks": {"<mat>": [..]},
  "uvTracks": {"<mat>": {"map": {"offset": [[u, v], ...], "repeat": [su, sv], "rotation": [r, ...] or null}}},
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
- **The water ripple normal map.** It scrolls by UV offset in three. The v1 export stored only the t0 offset; v3 exports `uvTracks` (see "v3 fidelity" below).
- **The mist band drift.**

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

## v3 fidelity: uvTracks, lightProps, sprite billboards, display-space opacity, colour tracks

"old" = the previous setup_scene.py on the v1 exports (`/restore/gltf`) with the override files committed before v3 (`S05.json` hemi day blend, `S16.json`, the S18 title-fade `S18.json`). "v3" = this setup_scene.py on the v3 exports (`/restore/gltf-next`, world3d 5cfe601) with the current override files. Renders: `/restore/blender-next/{old,v3final}/<shot>_f<frame>.png`, 32 samples, `--cpus 2`.

| shot | frame | old | v3 | Δ |
|---|---|---|---|---|
| S01 | f94 | 0.8754 | **0.8987** | +0.023 |
| S05 | f877 | 0.9799 | 0.9812 | +0.001 |
| S05 | f935 | 0.9847 | 0.9853 | +0.001 |
| S05 | f1052 | 0.7560 | **0.9475** | +0.192 |
| S08 | f1436 | 0.9341 | 0.9342 | 0 |
| S11 | f1792 | 0.9575 | 0.9594 | +0.002 |
| S14 | f2246 | 0.8845 | 0.8840 | −0.0005 |
| S15 | f2426 | 0.9056 | 0.9073 | +0.002 |
| S16 | f2609 | 0.9683 | 0.9687 | 0 |
| S18 | f2848 | 0.9021 | **0.9529** | +0.051 |
| S18 | f3262 | 0.9822 | **0.9919** | +0.010 |
| S18 | f3677 | 0.5382 | 0.5385 | 0 |
| shot1 | f94 | 0.5010 | 0.4967 | −0.004 |
| shot2 | f244 | 0.5807 | 0.5826 | +0.002 |

- **S01**: the harbour ripple normal map now scrolls (`uvTracks`); the moon streak pattern follows the film (ripple scroll alone: +0.027 at f182).
- **S05 f1052**: the day sky. `hemiLights[].skyTrack/groundTrack` replace the old two-hemi override (identical result, so `shots/S05.json` is gone), and the export now writes the BackSide sky dome as double-sided; before, Blender culled it from inside.
- **S18**: the generic display-space opacity reproduces the title fade (f3677) without the old per-shot track, so `shots/S18.json` now holds only the ext-B ground glint entries (same as `S16.json`). f3262 gains from the transparency-overlap rule (the near ext-C wall had shown its own back faces once its alpha followed the track).
- **shot1**: the ripple scroll costs 0.004. With the offsets negated, shot1 scores 0.511 (f94), 0.496 (f140), 0.488 (f182), and keeps rising with larger negative offsets, so this is not a clean sign error. S01 (same ripple code, same mapping) gains 0.02. The mapping matches the importer's KHR_texture_transform convention; the cause in shot1 is not identified.
- **S14/S15**: the export gives `extA/PointLight_2` decay 2 and distance 60, so its diffuse now comes from `Ember3dHemi` with the cutoff window (≤ 3 % at the floor). The floor-patch gap (ShardE) is not a decay effect and remains.
- On the v1 exports (no new keys) no frame drops more than 0.002 against old, except S05 (f935 0.784, f1052 0.713): it needs the v3 export's sky tracks and double-sided dome now that `S05.json` is gone.

### Known-gap verdicts (measured)

Each gap was re-rendered in Docker with single-key variants; details, commands and the full numbers
are in `GAPS-FIDELITY.md`. All four are model limits, not export gaps, so no code changed.

| gap | frame | SSIM | key measurement | verdict |
|---|---|---|---|---|
| S18 title fade | f3677 | 0.5385 | film vs render is 0.998 in yuv444, mean diff 0.67/255, max 5/255; film shifted +1 level vs itself scores 0.352 | known model limit; SSIM is degenerate on a near-black frame |
| shot1 ripple | f182 | 0.4834 | grain off 0.5356; every uvTracks offset variant moves at most 0.006; S01 control: scrolled 0.9007 beats frozen 0.8739 | known model limit; unexported mist/ring animation plus grain |
| S14 floor | f2180 | 0.8211 | the film alternates 68/95 luma frame to frame with no track in the glb; neighbours f2179/f2183 score 0.895/0.904; light x2 0.8245 | known limit on the sampled frame (flicker phase); ~0.88 residual on stable frames |
| S01 water phase | f182 | 0.9007 | normalMap frozen 0.8739, doubled 0.8742, negated 0.8681 | known model limit (water phase) |

## Fast render profiles (`EMBER_*` environment variables)

`apply_render_profile(scene)` in `setup_scene.py` reads these variables; `blender_living.py` imports that module and calls the same helper. With no variable set, nothing is touched and the output is byte-identical to the defaults above.

| variable | Blender property | default (unset) |
|---|---|---|
| `EMBER_ENGINE=cycles\|eevee` | `render.engine` (`CYCLES` / `BLENDER_EEVEE_NEXT`) | EEVEE Next from the setup |
| `EMBER_CYCLES_SAMPLES` | `cycles.samples` (EEVEE: `eevee.taa_render_samples`) | the path's own count (32 in setup, `SAMPLES`=64 for living stills) |
| `EMBER_CYCLES_ADAPTIVE=on\|off` | `cycles.use_adaptive_sampling` | off unless set |
| `EMBER_CYCLES_ADAPTIVE_THRESHOLD` | `cycles.adaptive_threshold` | 0.01 |
| `EMBER_CYCLES_MAX_BOUNCES` / `EMBER_CYCLES_DIFFUSE_BOUNCES` / `EMBER_CYCLES_GLOSSY_BOUNCES` | `cycles.max_bounces` / `diffuse_bounces` / `glossy_bounces` | current values |
| `EMBER_DENOISER=oidn\|optix\|off` | `cycles.use_denoising` + `cycles.denoiser` (`OPENIMAGEDENOISE` / `OPTIX`) | no change (living stills denoise afterwards with the `oidnDenoise` CLI) |

The variables only apply to the Cycles properties when the engine is Cycles; `EMBER_CYCLES_SAMPLES` on EEVEE sets the TAA render samples instead.

Presets (a guide, not enforced):

| preset | environment | expected speedup basis |
|---|---|---|
| quality | (none) | reference output |
| fast | `EMBER_ENGINE=cycles EMBER_CYCLES_SAMPLES=128 EMBER_CYCLES_ADAPTIVE=on EMBER_CYCLES_ADAPTIVE_THRESHOLD=0.01 EMBER_CYCLES_MAX_BOUNCES=4 EMBER_CYCLES_DIFFUSE_BOUNCES=2 EMBER_CYCLES_GLOSSY_BOUNCES=2 EMBER_DENOISER=oidn` | adaptive sampling stops flat areas early, capped bounces cut path cost, and the denoiser hides the remaining noise at 128 samples |
| draft | `EMBER_ENGINE=eevee EMBER_CYCLES_SAMPLES=32` | EEVEE Next with 32 TAA samples: a fast layout, lighting and colour check, not a fidelity one (no path tracing) |

Any profile change changes the image, so re-check fidelity before trusting it: render the same film frames with the profile and compare against the film frames with ffmpeg's `ssim` filter (the method of the Proof section), and keep a profile only if its SSIM stays close to the default's.

## Not reproduced

- Canvas textures that are redrawn keep their t0 pixels. Texture animation other than offset/rotation (rain streak shimmer, ripple ring scale) is not exported.
- The specular of a light with decay ≠ 2 or a cutoff is exact only at the light–camera distance.
- three `depthWrite` is not exported. Opacity-track materials turn Blender's transparency overlap off while their opacity is above 0.6 (ext60-c's own depthWrite rule); other blended materials keep the importer's setting.
- Per-material `envMapIntensity`.
- shot2's tilt-blur DOF band.
- In world3d, three mixes blended transparents over the clear colour after tone mapping; Blender tone-maps the premultiplied colour first. This only changes semi-transparent edges against the sky.
