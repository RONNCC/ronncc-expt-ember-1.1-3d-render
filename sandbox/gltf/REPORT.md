# world3d → glTF export report

The procedural three.js world (`src/world3d/scene.html`) was exported as one binary glTF per camera shot, S01–S18. The shots are the camera3d cuts. The files can be opened in Blender with File → Import → glTF 2.0.

- Code: `src/world3d/export-gltf.mjs` (the puppeteer driver) and `src/world3d/export-gltf-page.js` (runs in the page and uses three 0.187's `GLTFExporter`).
- Lane: `sandbox/gltf/Dockerfile` (image `ember3d-gltf`). The first run used `--cpus 4 --memory 6g` and repo sha `4fb62cd6c1e1659dc16b66ac10e07ec5d175b8d0`.
- Output in volume `ember3d-restore`: `/restore/gltf/world3d/S01.glb … S18.glb`, `index.json`, `export-details.json` (the per-shot lists below in full) and `REPO_SHA`.
- Copy on the host: `~/Downloads/ember3d-gltf/world3d/` (same files).
- Run time: about 30 s for all 18 shots under SwiftShader (about 40 s at `--cpus 2 --memory 4g`).
- **v3 export** (this report's numbers): adds `uvTracks`, `lightProps`, `backgroundTrack`, hemisphere `skyTrack`/`groundTrack` and the instance-colour split. It was written to `/restore/gltf-next/world3d/` (same file set) so that renders still reading `/restore/gltf/` were not disturbed; it replaces `/restore/gltf/world3d/` on the next full run. Blender test renders of the S16 glint are in `/restore/blender-next/glint/`.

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
  - glTF has no back-face-only material. A `BackSide` material is therefore exported as `doubleSided`: a copy with the same name and `DoubleSide` replaces it during the export.
    - Without this, importers cull the faces three draws. The only such material is the tram3d day-sky dome `tram3d/Mesh_194_mat`, seen from inside (S05, S06; `export-details.json` → `backSideToDouble`).
    - Front faces would show too, but the camera never leaves the dome.
  - Over-bright (HDR) colours, which glTF cannot store in baseColor, become base = colour/k plus emissive = colour/k at strength k (`KHR_materials_emissive_strength`). This affected 7 `street.canyon` window materials in S10 (k = 1.8–2.2).
- **Instancing.** `worldfill` bollards (39 copies), the ext-A canopy leaves (700 copies, S12–S15) and the rain quads (260 copies, every shot) use `EXT_mesh_gpu_instancing`.
  - Blender 4.3's importer (`io_scene_gltf2/blender/imp/vnode.py`, `manage_gpu_instancing`) reads `TRANSLATION`/`ROTATION`/`SCALE` into one linked-duplicate object per instance and ignores every other attribute.
- **Instance colours.** three writes `InstancedMesh.instanceColor` as the custom instancing attribute `_COLOR_0`, which that importer drops, so the leaves imported white. The exporter therefore splits every instanced mesh with instance colours by distinct colour (8-bit sRGB key, at most 32 bins, otherwise `_COLOR_0` is kept):
  - Bin 0 stays in the original node (`canopyLeaves`), and its material keeps the original name (`canopyLeaves_mat`). Bins 1… become child nodes `canopyLeaves_c1`, `canopyLeaves_c2` at identity, with materials `canopyLeaves_mat_c1`, `canopyLeaves_mat_c2`.
  - Each copy's base colour is the material colour × the bin colour, as three multiplies it. three does not tint emissive by instance colour, so emissive is unchanged.
  - Any opacity, emissive or uv track and any `additive` entry of the source material is repeated under the `_c<k>` names.
  - Only `canopyLeaves` has instance colours: 3 bins (#5a7048 ×234, #476038 ×233, #6b7f52 ×233) in S12–S15 (`export-details.json` → `instanceColorSplits`). Blender needs no setup change.
  - Checked in `ember3d-blender`: a stock Blender 4.3.2 import of the v3 S12.glb gives 234/233/233 leaf objects. Their materials are `canopyLeaves_mat` / `_c1` / `_c2` with linear base colours (0.102, 0.162, 0.065), (0.063, 0.117, 0.040) and (0.147, 0.212, 0.084).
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
    - `skyTrack` / `groundTrack`: `[[r, g, b] per frame frame0..frame1]` (linear) are added to an entry only when that colour changes during the shot.
    - Only `tram3d/HemisphereLight_196` (dayHemi) gets them, both sky and ground, in S05 and S06.
    - In S05 its colours change over frames 876–927, from night sky (0.023, 0.050, 0.068) / ground (0.0070, 0.019, 0.024) to day sky (0.521, 0.694, 0.807) / ground (0.323, 0.254, 0.138).
    - In S06 the colours are the day values at the first frame and the night values after it. The tram3d root is hidden from frame 1, so the light is 0 in `lightTracks` from then on.
  - `backgroundTrack`: `[[r, g, b] per frame]` (linear), present only when `scene.background` changes during a shot. No world3d shot has one: `scene.background` stays `#182228` in every frame of every shot, S05 included.
    - The S05 night → day sky is not the background. tram3d fades in a sky dome, `tram3d/Mesh_194_mat` (unlit sky-gradient texture, opacity 0 → 1), and a south sky plane, `tram3d/Mesh_195_mat` (unlit #8fc0e4, opacity 0 → 0.95), both drawn in front of the background.
    - Both are in the S05 file, with their fades in `opacityTracks`.
  - `lightTracks`: light name → intensity at every frame `frame0..frame1`, for lights (punctual or hemisphere) whose intensity changes. A light is 0 at frames where it or an ancestor is hidden, because baking hidden nodes as scale 0 does not switch a light off.
  - `opacityTracks` / `emissiveTracks`: material name → `opacity` / `emissiveIntensity` at every frame, for exported materials whose value changes. A material with `visible = false` counts as opacity 0.
  - `uvTracks`: material name → texture slot (`map`, `normalMap`, `emissiveMap`, …; any texture property of the three material) → `{offset: [[u, v] per frame frame0..frame1], repeat: [su, sv], rotation: [r per frame] | null}`. A slot is listed only when its texture's offset or rotation changes during the shot.
    - The values are three `Texture.offset` / `.rotation`, which is what the file's `KHR_texture_transform` `offset` / `rotation` hold for the static state.
    - `repeat` is static: it equals the file's `scale`.
    - `rotation` is `null` when only the offset moves. Offsets are raw and do not wrap.
    - An HDR-split material (see Materials) also gets its `map` entry as `emissiveMap`.
  - `lightProps`: light name → properties, for every exported directional, point and spot light.
    - All lights: `castShadow`, which is three's `light.castShadow && renderer.shadowMap.enabled` and so false for every world3d light (no shadow map), plus `shadowRadius` and `shadowMapSize` (three's `light.shadow` values, here the defaults 1 and 512).
    - Directional: `angleDeg`, the Blender sun angle (full angular diameter, degrees).
      - three's PCF blurs `radius` shadow-map texels, a penumbra about 2·radius·texel metres wide at any occluder distance. A sun of angle θ gives 2·d·tan(θ/2) at occluder distance d, so `angleDeg = 2·atan(radius·texel / 1 m)`, matched at d = 1 m, with texel = shadow-camera width / map size. Basic shadow maps give 0.
      - Without shadows it is 0: three's directional light is a pure direction, so its highlights are sharp too.
    - Point/spot: `decay` (three's exponent: 1.8 for most world3d lamps; glTF assumes 2) and `distance` (three's cutoff range in metres; 0 = no cutoff; the same value as glTF `range` when > 0).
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
5. `extras.ember3d` is present with a 3-value `background` and a `toneMapping`. Every `lightTracks` key names exactly one light node and one `KHR_lights_punctual` light (or a `hemiLights` entry), every `lightProps` key names exactly one light node and one punctual light, every material-track key (`opacityTracks`, `emissiveTracks`, `uvTracks`) and `additive` entry names exactly one glTF material, every uv track has one offset per frame, and every sprite/points proxy expected in the shot is a mesh node.

A spot check rendered the re-loaded glb with its own camera and clip at the middle frame of S01, S05, S08, S12, S16 and S18. Each render matched the live frame apart from lighting and tone-mapping detail; this was a visual comparison only.

| shot | t0–t1 (s) | frames | nodes | triangles | bytes | clip tracks | animated nodes | instanced copies | images | validator E/W |
|---|---|---|---|---|---|---|---|---|---|---|
| S01 | 0–6.267 | 0–187 | 1862 | 81559 | 8370092 | 758 | 252 | 299 | 27 | 0/1 |
| S02 | 6.267–13.5 | 188–404 | 1866 | 83689 | 8639196 | 893 | 297 | 299 | 26 | 0/1 |
| S03 | 13.5–19.5 | 405–584 | 1768 | 85278 | 8425124 | 740 | 246 | 299 | 13 | 0/0 |
| S04 | 19.5–24 | 585–719 | 614 | 26268 | 3115636 | 11 | 3 | 299 | 26 | 0/0 |
| S05 | 24–35.267 | 720–1057 | 646 | 17438 | 2733460 | 32 | 10 | 299 | 40 | 0/0 |
| S06 | 35.267–41 | 1058–1229 | 593 | 17542 | 2600272 | 68 | 22 | 299 | 38 | 0/0 |
| S07 | 41–44.267 | 1230–1327 | 205 | 16968 | 1542944 | 2 | 0 | 260 | 15 | 0/0 |
| S08 | 44.267–51.5 | 1328–1544 | 458 | 26468 | 2290712 | 35 | 11 | 299 | 28 | 0/0 |
| S09 | 51.5–54 | 1545–1619 | 418 | 24406 | 1911592 | 14 | 4 | 299 | 13 | 0/0 |
| S10 | 54–58 | 1620–1739 | 381 | 15262 | 1868060 | 8 | 2 | 299 | 21 | 0/0 |
| S11 | 58–61.5 | 1740–1844 | 409 | 14051 | 1908520 | 20 | 6 | 299 | 28 | 0/1 |
| S12 | 61.5–65 | 1845–1949 | 333 | 17678 | 2963796 | 2 | 0 | 960 | 25 | 0/0 |
| S13 | 65–72.5 | 1950–2174 | 333 | 17678 | 2979380 | 11 | 3 | 960 | 25 | 0/0 |
| S14 | 72.5–77.267 | 2175–2317 | 338 | 12798 | 2370876 | 11 | 3 | 960 | 24 | 0/0 |
| S15 | 77.267–84.5 | 2318–2534 | 338 | 12798 | 2384236 | 20 | 6 | 960 | 24 | 0/0 |
| S16 | 84.5–89.5 | 2535–2684 | 167 | 7488 | 1256952 | 98 | 32 | 260 | 12 | 0/0 |
| S17 | 89.5–94.767 | 2685–2842 | 161 | 6924 | 1106408 | 11 | 3 | 260 | 12 | 0/0 |
| S18 | 94.767–122.767 | 2843–3682 | 310 | 16889 | 2248092 | 74 | 24 | 260 | 20 | 0/0 |

Notes on the table:
- Triangles count instanced copies. S12–S15 have 2 more nodes than the first export: the `canopyLeaves_c1` / `_c2` colour bins.
- `animated nodes` excludes the camera.
- A shot with 2 clip tracks has a static scene; only its camera moves.
- S06 and S08 have one and three fewer animated nodes than the first export. Their first frame (1058/30 and 1328/30 s) falls just before the street3d woman's time window, so at that frame her figure is hidden and keeps whatever pose an earlier `setTime` left. The first export saw a pose change at frame 1 because the page had last been at t = 0; the sprite pass now visits the shot's middle frame first, so the pose no longer changes. In both cases she is hidden at frame 0 and visible with the same pose afterwards.

### extras.ember3d per shot

Every shot has `background` = `[0.0091341, 0.015996, 0.021219]`, `toneMapping` `"ACESFilmic"`, `exposure` 1.25, `fog` `null` and `post` `null`. The counts below are the numbers of entries; the names are in `export-details.json` → `shots.S<NN>.extras` and `.proxies`.

| shot | hemiLights | lightTracks | lightProps | opacityTracks | emissiveTracks | uvTracks | sprite / points proxies |
|---|---|---|---|---|---|---|---|
| S01 | 1 | 1 | 6 | 1 | 0 | 2 | `ferris/Sprite_1_sprite`, `pole/Sprite_3_sprite`, `extB/Points_42_points` |
| S02 | 1 | 1 | 5 | 1 | 0 | 2 | `ferris/Sprite_1_sprite`, `extB/Points_42_points` |
| S03 | 1 | 0 | 5 | 0 | 0 | 0 | `extB/Points_42_points` |
| S04 | 2 | 1 | 6 | 0 | 0 | 0 | `extB/Points_42_points` |
| S05 | 2 | 2 | 5 | 15 | 2 | 0 | `extB/Points_42_points` |
| S06 | 2 | 1 | 4 | 14 | 2 | 0 | `extB/Points_42_points` |
| S07 | 1 | 0 | 4 | 2 | 0 | 0 | `extB/Points_42_points` |
| S08 | 1 | 0 | 4 | 18 | 0 | 0 | `extB/Points_42_points` |
| S09 | 1 | 0 | 4 | 0 | 5 | 0 | `extB/Points_42_points` |
| S10 | 1 | 0 | 7 | 0 | 0 | 0 | `extB/Points_42_points` |
| S11 | 1 | 0 | 5 | 1 | 0 | 2 | `ferris/Sprite_1_sprite`, `alleyGap/Sprite_9_sprite`, `extB/Points_42_points` |
| S12 | 2 | 0 | 9 | 0 | 0 | 1 | `extB/Points_42_points` |
| S13 | 2 | 1 | 9 | 2 | 0 | 1 | `extB/Points_42_points` |
| S14 | 2 | 0 | 8 | 0 | 0 | 0 | `extB/Points_42_points` |
| S15 | 2 | 1 | 8 | 0 | 0 | 0 | `extB/Points_42_points` |
| S16 | 1 | 0 | 4 | 0 | 0 | 0 | `extB/Points_42_points` |
| S17 | 1 | 0 | 4 | 0 | 0 | 0 | `extB/Points_42_points` |
| S18 | 2 | 6 | 6 | 35 | 0 | 1 | `extB/Points_42_points`, `extc/Sprite_1_sprite` … `extc/Sprite_5_sprite` |

uv tracks (13 shots have none): `harbour/Mesh_1_mat` `map` (harbour water, offset +0.0094 u over S01, repeat 2×1) and `harbour/Mesh_9_mat` `normalMap` (water ripples, repeat 36×18) in S01, S02 and S11; `waterWash_mat` `map` (wash scroll) in S12 and S13; `extc.sea/Mesh_0_mat` `map` (ext-C sea) in S18. No world3d texture rotates, so every `rotation` is `null`. Textures whose offset is set once at build are static and are carried by `KHR_texture_transform` alone.

Light tracks: `pole/PointLight_4` (S01, lamp switching off), `ferry/PointLight_12` (S02), `mapProp/Group_7/PointLight_7` (S04, S13), `street.tram/Group_1/PointLight_68` (S05), `tram3d/HemisphereLight_196` (S05 day ramp; S06, where the tram3d root hides after the first frame), `banyan.canopy/PointLight_0` (S15), and in S18 the ext-B → ext-C switch around 105 s (`extB/HemisphereLight_0`, `extB/DirectionalLight_1`, `extB/PointLight_2` go to 0; `extc/HemisphereLight_51`, `extc/DirectionalLight_52`, `extc/DirectionalLight_53` come on).

Light props: S16 has the scene-level `DirectionalLight_0` (sun) and `DirectionalLight_1` (fill), `extB/DirectionalLight_1` (key) and `extB/PointLight_2` (glint lamp, decay 2, distance 3). Every world3d light has `castShadow` false and `angleDeg` 0. The point lamps elsewhere use decay 1.8 with distances of 3–40 m.

Emissive tracks: `tram3d/Mesh_10_mat` and `tram3d/Mesh_13_mat` (S05, S06) and the five `street.marketStall/Group_8x/Mesh_0_mat` lamps (S09).

`extB/HemisphereLight_0` is in every shot because the ext-B root is visible in every shot (see the rain note below), as it is in the film.

## Not exported, or exported as a static state

Carried only in `extras.ember3d`, so an importer must apply them (the Blender lane's import script is the intended reader):
- **HemisphereLights (4).** `tram3d/HemisphereLight_196` (dayHemi), `extA/HemisphereLight_0`, `extB/HemisphereLight_0` and `extc/HemisphereLight_51` are in `hemiLights` (and in `lightTracks` when they change). glTF has no hemisphere light; the node is an empty.
- **Scene-level settings.** Background, tone mapping and exposure are in the extras. Renderer state such as `renderOrder` and `depthTest:false` is not: the `depthTest:false` overlays (the ext-C title, backdrop and focus veils) sort as plain transparents.
- **Light intensity over time** (lamp, shop, canopy and tram lights, the S18 world switch) is in `lightTracks`. The `KHR_lights_punctual` intensity itself is the value at the shot's first frame.
- **Material opacity and emissive strength over time** are in `opacityTracks` and `emissiveTracks`. The material in the file still holds one static state (see below).
  - dayHemi's sky and ground colours also follow the tram3d day/night blend in S05 and S06; they are in `skyTrack` / `groundTrack`.

Exported, but not as rendered:
- **Point-light decay.** The scene's PointLights use decay 1.8; glTF assumes 2. The real `decay` and `distance` are in `lightProps`.
- **Directional lights.** sun and fill are aimed by turning each light node toward its three target, because glTF lights shine down −Z.
- **Sprites and rain** are quads now (see above). In the glTF itself the glows lose their additive blend (the `additive` extras list restores it), the sprite orientation is fixed at the shot's middle frame, and the rain quads are frozen at the first frame.
- **ext-B rain** (`extB/Points_42`) rewrites its positions every frame. glTF has no per-frame vertex channel without `KHR_animation_pointer`, which three's exporter does not write, so the quads sit at the first-frame positions.
  - The rain appears in every shot because `ext60-b.js` `update()` sets its root `visible = t < 105.6`. That overrides scene.html's window gating, and the film renders it the same way.

Not baked (no glTF channel and no extras track):
- **Colour changes** (bank/shop morph colours). Texture scroll is now in `uvTracks`, but the file's `KHR_texture_transform` still holds one static offset (see below).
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

## S16 "moon glint on the sea" (ShardF)

**Cause.** In three the glint is a grazing-angle specular highlight of the scene-level fill light on the ext-B ground. It is not the moon, an env map, a sprite or a scrolling texture.
- The fill light is `fill`, exported as `DirectionalLight_1`: colour #9db4c4, 0.35 lux, placed at (40, 18, −60) and aimed at the origin, so it sits about 14° above the horizon.
- The S16 camera at (19.8, 0.8, 109.5) looks along (0.73, −0.25, −0.64), roughly towards that light.
- The light reflects off the ext-B ground `extB/Mesh_3_mat` (#16211f, roughness 0.75, metalness 0.02) and its west extension `worldfillExtB/Mesh_0_mat` (same values). three's GGX gives a broad bluish band near the horizon at those angles.
- The scene has no `scene.environment`, no env map and no specular map. HemisphereLights are diffuse-only in three.

**Measurements.** In three at frame 2609, the glint box (x 330–735, y 115–170) has mean luma 42.4.
- A raycast puts every pixel of the box on those two ground materials, 10–32 m away.
- Switching off each light in turn: fill → 8.7, sun → 35.7, ext-B key → 40.7, hemisphere → 42.5, ext-B point lamp → 42.9. The fill light alone makes the glint.

**What is exported.** Nothing was missing: the light, its direction and the two materials are all in the glb, and v3 adds nothing for the glint.
- Blender's EEVEE Next sun specular is much weaker than three's on a rough dielectric at grazing angles.
- `render_shot.py` on the v3 S16.glb at f2609 gives a box mean of 10.4 with no override, against 42.4 in the film.
- ShardF's roughness overrides changed no pixel because they hit `extB/Mesh_4_mat` and `worldfillExtB/Mesh_1_mat`. Those are the road, which is not in view.

**Blender tests** (`/restore/blender-next/glint/S16_f2609_<v>.png`, box mean luma; film 42.4):

| variant | override | mean | look |
|---|---|---|---|
| A | none | 10.4 | no glint |
| B | `lights.byName.DirectionalLight_1: 0` | 3.7 | confirms the fill light's share |
| C | fill ×8 | 52.2 | flat blue wash, wrong shape |
| D | ground Roughness 0.35 | 71.6 | hot spot, too narrow |
| E | ground Roughness 0.5 | 56.3 | right shape, a little bright |
| F | ground Roughness 0.6 | 27.2 | right shape, too dim |

**Suggested fix (Blender lane).** Override `materials` for `extB/Mesh_3_mat` and `worldfillExtB/Mesh_0_mat` with `{"inputs": {"Roughness": 0.55}}` in S16, and probably S17 and S18 before 105, where the same ground shows. This is interpolated from E and F and was not rendered.

The general point: rough ground lit at grazing angles needs about 0.2 less roughness in EEVEE to match three. It holds for this one material and angle only; no generic remap was derived.

Exporter warnings seen, all explained above: "Use MeshStandardMaterial or MeshBasicMaterial" (LineBasic materials), "Light decay may be lost", "Light direction may be lost" (printed even though direction is baked), "Only directional, point, and spot lights are supported" (hemisphere lights), and "Creating normalized normal attribute".
