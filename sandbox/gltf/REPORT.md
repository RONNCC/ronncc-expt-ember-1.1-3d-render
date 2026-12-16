# world3d → glTF export report

The procedural three.js world (`src/world3d/scene.html`) was exported as one binary glTF per camera shot, S01–S18. The shots are the camera3d cuts. The files can be opened in Blender with File → Import → glTF 2.0.

- Code: `src/world3d/export-gltf.mjs` (the puppeteer driver) and `src/world3d/export-gltf-page.js` (runs in the page and uses three 0.187's `GLTFExporter`).
- Lane: `sandbox/gltf/Dockerfile` (image `ember3d-gltf`). The run used `--cpus 4 --memory 6g` and repo sha `4fb62cd6c1e1659dc16b66ac10e07ec5d175b8d0`.
- Output in volume `ember3d-restore`: `/restore/gltf/world3d/S01.glb … S18.glb`, `index.json`, `export-details.json` (the per-shot lists below in full) and `REPO_SHA`.
- Copy on the host: `~/Downloads/ember3d-gltf/world3d/` (same files).
- Run time: about 30 s for all 18 shots under SwiftShader.

```
docker build -t ember3d-gltf --build-arg REF=<sha> sandbox/gltf
docker run --rm --name ember3d-gltf --cpus 4 --memory 6g -v ember3d-restore:/restore ember3d-gltf   # optional: --shots 1,18
```

## What each file holds

- **Scene.** Every object that is visible at any frame of the shot, together with its ancestors. Rest poses are taken from the shot's first frame (t0).
  - Units are metres and the axes are Y-up, as in glTF.
  - Ext-C (t ≥ 105) is in ext-C local coordinates, exactly as rendered.
- **Camera.** A node `Camera_S<NN>`: perspective, yfov 40°, aspect 2.0, near 0.05, far 1500. Its rest transform is the shot's first frame.
- **Animation clip `S<NN>`.** Baked at 30 fps from `frame0` to `frame1` (clip time 0 is the shot start).
  - It has position and quaternion tracks for the camera.
  - It has position, rotation and scale tracks for every node whose local transform changes during the shot: the crowd, the hero, the ferry and ferris wheel, trams, the umbrella woman, the taxi, the tin, ext-B leaves, ext-C figures and junks.
  - Redundant keys are dropped with three's `AnimationClip.optimize()`.
- **Visibility changes.** glTF nodes have no visibility flag, so a node whose own `.visible` toggles during the shot gets scale 0 while it is hidden. Examples: ext-B → ext-C at 105 inside S18, the tram gates, the taxi.
  - The scale track interpolates linearly, so a toggle takes one frame (33 ms) instead of being instant.
- **Names.** three object names are kept. Unnamed objects are named by their parent path, for example `crossing.crowd/Group_3/Group_5` or `street.canyon/Mesh_40`.
  - Material and light names are unique within each file, so the extras tracks below resolve to exactly one glTF material or light.
  - An unnamed material takes its first mesh's name plus `_mat` (`tram3d/Mesh_10_mat`). A repeated name gets `_2`, `_3`, … in scene-traversal order. 15 materials were renamed this way; no lights needed it.
- **Materials.**
  - MeshStandard/Physical are exported as PBR and MeshBasic as `KHR_materials_unlit`.
  - CanvasTextures (signs, map, title) are embedded as PNG. Texture offset and repeat use `KHR_texture_transform`.
  - No Lambert, Phong, Shader or `onBeforeCompile` materials exist, so none needed converting.
  - Over-bright (HDR) colours, which glTF cannot store in baseColor, become base = colour/k plus emissive = colour/k at strength k (`KHR_materials_emissive_strength`). This affected 7 `street.canyon` window materials in S10 (k = 1.8–2.2).
- **Instancing.** `worldfill` bollards (39 copies), the ext-A canopy leaves (700 copies, S12–S15) and the rain quads (260 copies, every shot) use `EXT_mesh_gpu_instancing`.
  - [INFERENCE] Blender 4.x's importer reads this extension as instances. The Blender lane checks the actual import.
- **Sprites → quads.** Each of the 8 three Sprites gets a sibling mesh `<sprite name>_sprite`: a 1×1 quad scaled like the sprite, turned to face the camera as it is at the shot's middle frame.
  - Its material is MeshStandard with black base colour, emissive = sprite colour, the sprite texture as base and emissive map (its alpha is the cut-out), `opacity` = sprite opacity, alpha blend, double-sided.
  - Its position, scale, visibility and opacity follow the sprite every frame (clip tracks and `opacityTracks`). The Sprite node itself is left out of the file.
  - The harbour glows use additive blending in three; glTF has only alpha blend, so they are listed in `extras.ember3d.additive` for the importer to rebuild.
- **Points → instanced quads.** `extB/Points_42` (ext-B rain, 260 points) becomes `extB/Points_42_points`: 260 camera-facing square quads at the point positions of the shot's first frame, same emissive-with-alpha material.
  - Quad size is the on-screen point size turned into metres: `size · tan(fov/2)` = 0.035 · tan 20° ≈ 1.3 cm.
  - The Points node is left out of the file.
- **Scene extras.** The glTF scene's `extras.ember3d` holds what glTF itself cannot, in the shared contract format:
  - `fps` 30, `frame0`, `frame1`; `background` (linear RGB of `#182228`); `toneMapping` `"ACESFilmic"`, `exposure` 1.25, `outputColorSpace` `"srgb"` (read from the page's renderer); `fog` `null` (the world has no fog); `post` `null` (no colour grade in this scene).
  - `hemiLights`: name, sky and ground colour (linear) and intensity at the shot's first frame, for every HemisphereLight visible in the shot.
  - `lightTracks`: light name → intensity at every frame `frame0..frame1`, for lights (punctual or hemisphere) whose intensity changes. A light is 0 at frames where it or an ancestor is hidden, because baking hidden nodes as scale 0 does not switch a light off.
  - `opacityTracks` / `emissiveTracks`: material name → `opacity` / `emissiveIntensity` at every frame, for exported materials whose value changes. A material with `visible = false` counts as opacity 0.
  - `additive`: names of the exported materials that three draws with `AdditiveBlending`, which glTF cannot express. These are `harbour/Mesh_10_mat` (ferry-track streak) in S01, S02 and S11, `ferris/Sprite_1_sprite` in S01, S02 and S11, `pole/Sprite_3_sprite` in S01 and `alleyGap/Sprite_9_sprite` in S11; the list is empty in the other shots.
  - Values are rounded to 5 significant digits.

## Checks (all 18 shots pass)

The driver fails the run unless every check below passes.

1. GLTFLoader re-parses the bytes in the page and finds more than 0 triangles.
2. The camera `Camera_S<NN>` is present, with fov 40 and aspect 2.
3. The clip `S<NN>` is present. Replaying it with `AnimationMixer` puts the camera back on the live samples at the first, middle and last frame.
   - The largest error is 4.8e-4. This is float32 quaternion noise in `2·acos(dot)`, about 0.03°.
4. The Khronos `gltf-validator` (2.0.0-dev.3.10) reports 0 errors.
   - Three shots (S01, S02, S11) have one warning each: `MESH_PRIMITIVE_GENERATED_TANGENT_SPACE` on a normal-mapped mesh with no tangents. Importers generate the tangents.
5. `extras.ember3d` is present with a 3-value `background` and a `toneMapping`. Every `lightTracks` key names exactly one light node and one `KHR_lights_punctual` light (or a `hemiLights` entry), every material-track key and `additive` entry names exactly one glTF material, and every sprite/points proxy expected in the shot is a mesh node.

A spot check rendered the re-loaded glb with its own camera and clip at the middle frame of S01, S05, S08, S12, S16 and S18. Each render matched the live frame apart from lighting and tone-mapping detail; this was a visual comparison only.

| shot | t0–t1 (s) | frames | nodes | triangles | bytes | clip tracks | animated nodes | instanced copies | images | validator E/W |
|---|---|---|---|---|---|---|---|---|---|---|
| S01 | 0–6.267 | 0–187 | 1862 | 81559 | 8363444 | 758 | 252 | 299 | 27 | 0/1 |
| S02 | 6.267–13.5 | 188–404 | 1866 | 83689 | 8631932 | 893 | 297 | 299 | 26 | 0/1 |
| S03 | 13.5–19.5 | 405–584 | 1768 | 85278 | 8424584 | 740 | 246 | 299 | 13 | 0/0 |
| S04 | 19.5–24 | 585–719 | 614 | 26268 | 3114980 | 11 | 3 | 299 | 26 | 0/0 |
| S05 | 24–35.267 | 720–1057 | 646 | 17438 | 2714396 | 32 | 10 | 299 | 40 | 0/0 |
| S06 | 35.267–41 | 1058–1229 | 593 | 17542 | 2589660 | 68 | 22 | 299 | 38 | 0/0 |
| S07 | 41–44.267 | 1230–1327 | 205 | 16968 | 1542520 | 2 | 0 | 260 | 15 | 0/0 |
| S08 | 44.267–51.5 | 1328–1544 | 458 | 26468 | 2290288 | 35 | 11 | 299 | 28 | 0/0 |
| S09 | 51.5–54 | 1545–1619 | 418 | 24406 | 1911168 | 14 | 4 | 299 | 13 | 0/0 |
| S10 | 54–58 | 1620–1739 | 381 | 15262 | 1867268 | 8 | 2 | 299 | 21 | 0/0 |
| S11 | 58–61.5 | 1740–1844 | 409 | 14051 | 1904744 | 20 | 6 | 299 | 28 | 0/1 |
| S12 | 61.5–65 | 1845–1949 | 331 | 17678 | 2966768 | 2 | 0 | 960 | 25 | 0/0 |
| S13 | 65–72.5 | 1950–2174 | 331 | 17678 | 2980424 | 11 | 3 | 960 | 25 | 0/0 |
| S14 | 72.5–77.267 | 2175–2317 | 336 | 12798 | 2375832 | 11 | 3 | 960 | 24 | 0/0 |
| S15 | 77.267–84.5 | 2318–2534 | 336 | 12798 | 2389188 | 20 | 6 | 960 | 24 | 0/0 |
| S16 | 84.5–89.5 | 2535–2684 | 167 | 7488 | 1256524 | 98 | 32 | 260 | 12 | 0/0 |
| S17 | 89.5–94.767 | 2685–2842 | 161 | 6924 | 1105984 | 11 | 3 | 260 | 12 | 0/0 |
| S18 | 94.767–122.767 | 2843–3682 | 310 | 16889 | 2237288 | 74 | 24 | 260 | 20 | 0/0 |

Notes on the table:
- Triangles count instanced copies.
- `animated nodes` excludes the camera.
- A shot with 2 clip tracks has a static scene; only its camera moves.
- S06 and S08 have one and three fewer animated nodes than the first export. Their first frame (1058/30 and 1328/30 s) falls just before the street3d woman's time window, so at that frame her figure is hidden and keeps whatever pose an earlier `setTime` left. The first export saw a pose change at frame 1 because the page had last been at t = 0; the sprite pass now visits the shot's middle frame first, so the pose no longer changes. In both cases she is hidden at frame 0 and visible with the same pose afterwards.

### extras.ember3d per shot

Every shot has `background` = `[0.0091341, 0.015996, 0.021219]`, `toneMapping` `"ACESFilmic"`, `exposure` 1.25, `fog` `null` and `post` `null`. The counts below are the numbers of entries; the names are in `export-details.json` → `shots.S<NN>.extras` and `.proxies`.

| shot | hemiLights | lightTracks | opacityTracks | emissiveTracks | sprite / points proxies |
|---|---|---|---|---|---|
| S01 | 1 | 1 | 1 | 0 | `ferris/Sprite_1_sprite`, `pole/Sprite_3_sprite`, `extB/Points_42_points` |
| S02 | 1 | 1 | 1 | 0 | `ferris/Sprite_1_sprite`, `extB/Points_42_points` |
| S03 | 1 | 0 | 0 | 0 | `extB/Points_42_points` |
| S04 | 2 | 1 | 0 | 0 | `extB/Points_42_points` |
| S05 | 2 | 2 | 15 | 2 | `extB/Points_42_points` |
| S06 | 2 | 1 | 14 | 2 | `extB/Points_42_points` |
| S07 | 1 | 0 | 2 | 0 | `extB/Points_42_points` |
| S08 | 1 | 0 | 18 | 0 | `extB/Points_42_points` |
| S09 | 1 | 0 | 0 | 5 | `extB/Points_42_points` |
| S10 | 1 | 0 | 0 | 0 | `extB/Points_42_points` |
| S11 | 1 | 0 | 1 | 0 | `ferris/Sprite_1_sprite`, `alleyGap/Sprite_9_sprite`, `extB/Points_42_points` |
| S12 | 2 | 0 | 0 | 0 | `extB/Points_42_points` |
| S13 | 2 | 1 | 2 | 0 | `extB/Points_42_points` |
| S14 | 2 | 0 | 0 | 0 | `extB/Points_42_points` |
| S15 | 2 | 1 | 0 | 0 | `extB/Points_42_points` |
| S16 | 1 | 0 | 0 | 0 | `extB/Points_42_points` |
| S17 | 1 | 0 | 0 | 0 | `extB/Points_42_points` |
| S18 | 2 | 6 | 35 | 0 | `extB/Points_42_points`, `extc/Sprite_1_sprite` … `extc/Sprite_5_sprite` |

Light tracks: `pole/PointLight_4` (S01, lamp switching off), `ferry/PointLight_12` (S02), `mapProp/Group_7/PointLight_7` (S04, S13), `street.tram/Group_1/PointLight_68` (S05), `tram3d/HemisphereLight_196` (S05 day ramp; S06, where the tram3d root hides after the first frame), `banyan.canopy/PointLight_0` (S15), and in S18 the ext-B → ext-C switch around 105 s (`extB/HemisphereLight_0`, `extB/DirectionalLight_1`, `extB/PointLight_2` go to 0; `extc/HemisphereLight_51`, `extc/DirectionalLight_52`, `extc/DirectionalLight_53` come on).

Emissive tracks: `tram3d/Mesh_10_mat` and `tram3d/Mesh_13_mat` (S05, S06) and the five `street.marketStall/Group_8x/Mesh_0_mat` lamps (S09).

`extB/HemisphereLight_0` is in every shot because the ext-B root is visible in every shot (see the rain note below), as it is in the film.

## Not exported, or exported as a static state

Carried only in `extras.ember3d`, so an importer must apply them (the Blender lane's import script is the intended reader):
- **HemisphereLights (4).** `tram3d/HemisphereLight_196` (dayHemi), `extA/HemisphereLight_0`, `extB/HemisphereLight_0` and `extc/HemisphereLight_51` are in `hemiLights` (and in `lightTracks` when they change). glTF has no hemisphere light; the node is an empty.
- **Scene-level settings.** Background, tone mapping and exposure are in the extras. Renderer state such as `renderOrder` and `depthTest:false` is not: the `depthTest:false` overlays (the ext-C title, backdrop and focus veils) sort as plain transparents.
- **Light intensity over time** (lamp, shop, canopy and tram lights, the S18 world switch) is in `lightTracks`. The `KHR_lights_punctual` intensity itself is the value at the shot's first frame.
- **Material opacity and emissive strength over time** are in `opacityTracks` and `emissiveTracks`. The material in the file still holds one static state (see below).
  - dayHemi's sky and ground colours also follow the tram3d day/night blend in S05; only its intensity is tracked, its colours are those of the first frame.

Exported, but not as rendered:
- **Point-light decay.** The scene's PointLights use decay 1.8; glTF assumes 2.
- **Directional lights.** sun and fill are aimed by turning each light node toward its three target, because glTF lights shine down −Z.
- **Sprites and rain** are quads now (see above). In the glTF itself the glows lose their additive blend (the `additive` extras list restores it), the sprite orientation is fixed at the shot's middle frame, and the rain quads are frozen at the first frame.
- **ext-B rain** (`extB/Points_42`) rewrites its positions every frame. glTF has no per-frame vertex channel without `KHR_animation_pointer`, which three's exporter does not write, so the quads sit at the first-frame positions.
  - The rain appears in every shot because `ext60-b.js` `update()` sets its root `visible = t < 105.6`. That overrides scene.html's window gating, and the film renders it the same way.

Not baked (no glTF channel and no extras track):
- **Colour changes and texture scroll** (bank/shop morph colours, water and streak scroll).
- **The static material state.** Each material whose state changes is written as it is at the earliest frame of the shot where it is most opaque while one of its meshes is visible. Fades into or out of a shot therefore show the visible look when the opacity track is ignored.
  - Without this rule, S18's ext-C would export black or invisible: ext-C `update()` returns early before 105 and leaves the t = 122.77 faded state behind.
  - The materials and the frame each was taken from are listed in `export-details.json` → `shots.S<NN>.notBaked.materialsAtPeakOpacity`. The counts per shot:

| shot | materials with a frozen static state | examples |
|---|---|---|
| S01, S02, S11 | 2 | harbour water and ferry-track streak scroll |
| S05 | 19 | tram windows |
| S06 | 18 | tram windows |
| S07 | 2 | focus veils |
| S08 | 20 | bank/shop morph, exported at its end state |
| S09 | 5 | market stall |
| S12–S14 | 1–2 | `waterWash`, `redReflection` |
| S18 | 40 | ext-C dissolve, black fade, title and the 5 ext-C sprite quads, written at full opacity |

- **Canvas textures** that are redrawn during a shot keep their t0 pixels. Only the material properties are taken from the peak-opacity frame. The texture version is part of the change check, so these textures are counted in the material lists above.

Exporter warnings seen, all explained above: "Use MeshStandardMaterial or MeshBasicMaterial" (LineBasic materials), "Light decay may be lost", "Light direction may be lost" (printed even though direction is baked), "Only directional, point, and spot lights are supported" (hemisphere lights), and "Creating normalized normal attribute".
