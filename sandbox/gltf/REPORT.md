# world3d → glTF export report

The procedural three.js world (`src/world3d/scene.html`) was exported as one binary glTF per camera shot, S01–S18. The shots are the camera3d cuts. The files can be opened in Blender with File → Import → glTF 2.0.

- Code: `src/world3d/export-gltf.mjs` (the puppeteer driver) and `src/world3d/export-gltf-page.js` (runs in the page and uses three 0.187's `GLTFExporter`).
- Lane: `sandbox/gltf/Dockerfile` (image `ember3d-gltf`). The run used `--cpus 4 --memory 6g` and repo sha `559262175565efa324d6f3c2f3654af8b7ba8e4c`.
- Output in volume `ember3d-restore`: `/restore/gltf/world3d/S01.glb … S18.glb`, `index.json`, `export-details.json` (the per-shot lists below in full) and `REPO_SHA`.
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
- **Materials.**
  - MeshStandard/Physical are exported as PBR and MeshBasic as `KHR_materials_unlit`.
  - CanvasTextures (signs, map, title) are embedded as PNG. Texture offset and repeat use `KHR_texture_transform`.
  - No Lambert, Phong, Shader or `onBeforeCompile` materials exist, so none needed converting.
  - Over-bright (HDR) colours, which glTF cannot store in baseColor, become base = colour/k plus emissive = colour/k at strength k (`KHR_materials_emissive_strength`). This affected 7 `street.canyon` window materials in S10 (k = 1.8–2.2).
- **Instancing.** `worldfill` bollards (39 copies) and the ext-A canopy leaves (700 copies, S12–S15) use `EXT_mesh_gpu_instancing`.
  - [INFERENCE] Blender 4.x's importer reads this extension as instances. The Blender lane checks the actual import.

## Checks (all 18 shots pass)

The driver fails the run unless every check below passes.

1. GLTFLoader re-parses the bytes in the page and finds more than 0 triangles.
2. The camera `Camera_S<NN>` is present, with fov 40 and aspect 2.
3. The clip `S<NN>` is present. Replaying it with `AnimationMixer` puts the camera back on the live samples at the first, middle and last frame.
   - The largest error is 4.8e-4. This is float32 quaternion noise in `2·acos(dot)`, about 0.03°.
4. The Khronos `gltf-validator` (2.0.0-dev.3.10) reports 0 errors.
   - Three shots (S01, S02, S11) have one warning each: `MESH_PRIMITIVE_GENERATED_TANGENT_SPACE` on a normal-mapped mesh with no tangents. Importers generate the tangents.

A spot check rendered the re-loaded glb with its own camera and clip at the middle frame of S01, S05, S08, S12, S16 and S18. Each render matched the live frame apart from lighting and tone-mapping detail; this was a visual comparison only.

| shot | t0–t1 (s) | frames | nodes | triangles | bytes | clip tracks | animated nodes | instanced copies | images | validator E/W |
|---|---|---|---|---|---|---|---|---|---|---|
| S01 | 0–6.267 | 0–187 | 1862 | 81035 | 8230396 | 758 | 252 | 39 | 25 | 0/1 |
| S02 | 6.267–13.5 | 188–404 | 1866 | 83167 | 8525832 | 893 | 297 | 39 | 25 | 0/1 |
| S03 | 13.5–19.5 | 405–584 | 1768 | 84758 | 8345932 | 740 | 246 | 39 | 13 | 0/0 |
| S04 | 19.5–24 | 585–719 | 614 | 25748 | 3100256 | 11 | 3 | 39 | 26 | 0/0 |
| S05 | 24–35.267 | 720–1057 | 646 | 16918 | 2676960 | 32 | 10 | 39 | 40 | 0/0 |
| S06 | 35.267–41 | 1058–1229 | 593 | 17022 | 2568392 | 71 | 23 | 39 | 38 | 0/0 |
| S07 | 41–44.267 | 1230–1327 | 205 | 16448 | 1530012 | 2 | 0 | 0 | 15 | 0/0 |
| S08 | 44.267–51.5 | 1328–1544 | 458 | 25948 | 2263976 | 44 | 14 | 39 | 28 | 0/0 |
| S09 | 51.5–54 | 1545–1619 | 418 | 23886 | 1894032 | 14 | 4 | 39 | 13 | 0/0 |
| S10 | 54–58 | 1620–1739 | 381 | 14742 | 1852720 | 8 | 2 | 39 | 21 | 0/0 |
| S11 | 58–61.5 | 1740–1844 | 409 | 13527 | 1839380 | 20 | 6 | 39 | 26 | 0/1 |
| S12 | 61.5–65 | 1845–1949 | 331 | 17158 | 2951956 | 2 | 0 | 700 | 25 | 0/0 |
| S13 | 65–72.5 | 1950–2174 | 331 | 17158 | 2962444 | 11 | 3 | 700 | 25 | 0/0 |
| S14 | 72.5–77.267 | 2175–2317 | 336 | 12278 | 2360816 | 11 | 3 | 700 | 24 | 0/0 |
| S15 | 77.267–84.5 | 2318–2534 | 336 | 12278 | 2373348 | 20 | 6 | 700 | 24 | 0/0 |
| S16 | 84.5–89.5 | 2535–2684 | 167 | 6968 | 1245500 | 98 | 32 | 0 | 12 | 0/0 |
| S17 | 89.5–94.767 | 2685–2842 | 161 | 6404 | 1095032 | 11 | 3 | 0 | 12 | 0/0 |
| S18 | 94.767–122.767 | 2843–3682 | 310 | 16359 | 2002252 | 74 | 24 | 0 | 18 | 0/0 |

Notes on the table:
- Triangles count instanced copies.
- `animated nodes` excludes the camera.
- A shot with 2 clip tracks has a static scene; only its camera moves.

## Not exported, or exported as a static state

Not representable in glTF, so skipped:
- **Sprites (8).** These are three Sprites (camera-facing quads):
  - `ferris/Sprite_1`, `pole/Sprite_3` and `alleyGap/Sprite_9` (harbour glows);
  - `extc/Sprite_1…5` (ext-C clouds and sun).
  - Each becomes an empty node with no mesh.
- **HemisphereLights (4).** `tram3d/HemisphereLight_196` (dayHemi), `extA/HemisphereLight_0`, `extB/HemisphereLight_0` and `extc/HemisphereLight_51`. Use world/ambient lighting in Blender instead.
- **Scene-level settings.** Background colour `#182228`, ACES filmic tone mapping at exposure 1.25, and renderer state such as `renderOrder` and `depthTest:false`. The `depthTest:false` overlays (the ext-C title, backdrop and focus veils) sort as plain transparents.

Exported, but not as rendered:
- **Point-light decay.** The scene's PointLights use decay 1.8; glTF assumes 2.
- **Directional lights.** sun and fill are aimed by turning each light node toward its three target, because glTF lights shine down −Z.
- **Light intensity gates** over time (lamp, shop and canopy lights) are not animated. Each light keeps its intensity at t0.

Not baked, because glTF has no channel for them without `KHR_animation_pointer`, which three's exporter does not write:
- **Per-frame vertex animation.** One object: `extB/Points_42`, the ext-B rain point cloud.
  - Its positions are rewritten every frame, so it is exported at the t0 state as glTF POINTS. Blender imports it as loose vertices.
  - It appears in every shot because `ext60-b.js` `update()` sets its root `visible = t < 105.6`. That overrides scene.html's window gating, and the film renders it the same way.
- **Material animation** (opacity fades and crossfades, colour changes, texture scroll).
  - Each such material is exported as it is at the earliest frame of the shot where it is most opaque while one of its meshes is visible. Fades into or out of a shot therefore show the visible look.
  - Without this rule, S18's ext-C would export black or invisible: ext-C `update()` returns early before 105 and leaves the t = 122.77 faded state behind.
  - The materials and the frame each was taken from are listed in `export-details.json` → `shots.S<NN>.notBaked.materialsAtPeakOpacity`. The counts per shot:

| shot | materials frozen | examples |
|---|---|---|
| S01, S02, S11 | 2 | harbour water and ferry-track streak scroll |
| S05 | 19 | tram windows |
| S06 | 18 | tram windows |
| S07 | 2 | focus veils |
| S08 | 20 | bank/shop morph, exported at its end state |
| S09 | 5 | market stall |
| S12–S14 | 1–2 | `waterWash`, `redReflection` |
| S18 | 35 | ext-C dissolve, black fade and title, exported at full opacity |

- **Canvas textures** that are redrawn during a shot keep their t0 pixels. Only the material properties are taken from the peak-opacity frame. The texture version is part of the change check, so these textures are counted in the material lists above.

Exporter warnings seen, all explained above: "Use MeshStandardMaterial or MeshBasicMaterial" (LineBasic and Points materials), "Light decay may be lost", "Light direction may be lost" (printed even though direction is baked), "Only directional, point, and spot lights are supported" (hemisphere lights), and "Creating normalized normal attribute".
