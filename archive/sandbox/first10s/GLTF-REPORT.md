# first10s lane — glTF export for Blender

Script `src-3d-first10s-sandbox/export-gltf.mjs` · image `sandbox/first10s/export.Dockerfile` → `ember3d-first10s-gltf`
(on top of `ember3d-first10s`, three 0.187.0) · port 8962 · output `ember3d-restore:/restore/gltf/first10s/`.

```sh
docker build -f sandbox/first10s/Dockerfile -t ember3d-first10s .          # if missing
docker build -f sandbox/first10s/export.Dockerfile -t ember3d-first10s-gltf .
docker run --rm --cpus 4 --memory 6g --shm-size 1g -v ember3d-restore:/restore ember3d-first10s-gltf   # ~4 s
```

## How

- Headless Chromium builds each shot exactly as `index.html` does (shot 2 includes the runner's
  camera-height fix), then steps every frame of the shot (30 fps) and records each node's local
  transform plus the camera's world transform.
- Exported with three's `GLTFExporter` (binary, `onlyVisible:false`). One clip per file
  (`shot1`, `shot2`), keyframes at every frame, time 0 = first frame of the shot.
  Static geometry is the shot's first-frame state.
- Camera `Camera_shot1` / `Camera_shot2`: VFOV 30°, aspect 2:1, near/far from the scene camera.
- Tracks only for nodes whose position/rotation/scale changes in the shot. `visible` toggles
  (shot-1 pole leaves at t 2 s) are baked as scale 0.
- Units meters, Y-up. Names: three names kept; unnamed nodes are named `<parent>_<Type><index>`, deduped.
- All scene materials are MeshStandard/Physical/Basic, so no conversion was needed. CanvasTextures
  are embedded as PNG. Rain streaks and splash rings are `InstancedMesh` → `EXT_mesh_gpu_instancing`.
  Lights exported via `KHR_lights_punctual`; directional/spot nodes are rotated every frame so local −Z
  points at their three `.target` world position (glTF has no target).
- Each file is reloaded with `GLTFLoader` in the same run; the run fails unless triangles > 0 and the
  camera and clip are present.

## Result (`index.json`)

| file | frames | t0–t1 s | nodes | meshes | triangles | animated nodes | tracks | bytes |
|---|---|---|---|---|---|---|---|---|
| `shot1_harbour.glb` | 0–187 | 0–6.267 | 196 | 183 | 2,679 | 6 | 10 | 727,452 |
| `shot2_crossing.glb` | 188–299 | 6.267–10 | 652 | 581 | 21,742 | 124 | 162 | 2,744,036 |

Khronos `gltf-validator`: 0 errors both files (shot1: 1 warning UNUSED_OBJECT texcoords; shot2: 0 warnings).
v3 (uvTracks + lightProps) staged at `ember3d-restore:/restore/gltf-next/first10s/` (image `ember3d-first10s-gltf:next`), same validator result.
Mirrored to `~/Downloads/ember3d-gltf/first10s/`.

(Triangles count instances × instance triangles.)

## Scene extras (`scenes[0].extras.ember3d`)

Shared contract: `fps, frame0, frame1, background` (linear; shot 1 = black, sky is geometry; shot 2 = #18222C),
`toneMapping` ACESFilmic, `exposure` (1.05 / 1.0), `outputColorSpace` srgb, `fog` (shot 1 exp2 #566976 d 0.0018;
shot 2 null), `hemiLights` (removed from the node tree), `lightTracks` / `opacityTracks` / `emissiveTracks`
(per frame frame0..frame1, only entries that change, keyed by unique material/light name), and `post` =
`camera_post.js` `POST.shot1` / `POST.shot2` verbatim (grade: exposure, temp, lift, contrast, saturation,
red protect, vignette, grain). Also `additive` (material names with three AdditiveBlending: shot 1 8, shot 2 3)
`fogExclude` (materials with three `fog:false`: shot 1 sky + cloud planes, shot 2 none),
and `environment` `{image, intensity}` = `scene.environment` equirect canvas saved as `<shot>_env.png` beside the glb.
Materials are renamed `<owner>_mat` (deduped) so tracks resolve.

- Shot 1 opacity tracks: mist bands, barge, wake/streak flicker (10 materials). Shot 2: rain ramp (1). No light or
  emissive intensity changes in either shot.
- Sprites → `<orig>_sprite` quads (MeshStandard, emissive = sprite colour/map, alpha), facing the camera at the
  shot mid-frame; their position/scale tracks retargeted, rotation tracks dropped.
- `uvTracks` `{material: {slot: {offset:[[u,v]/frame], repeat:[su,sv], rotation:[r/frame]|null}}}`, only textures
  whose offset/rotation changes (slots map, emissiveMap, alphaMap, normalMap, roughness/metalness/bump/ao).
  Shot 1: `Scene_Mesh73_mat.normalMap` water ripples (repeat 36×18), `Scene_Mesh4_mat.map` storm clouds (repeat 2×1),
  `Scene_Mesh103_mat.map` ferry reflection, `Scene_Mesh104_mat.map` ferry wake. Mist bands do not scroll (opacity
  only). Shot 2: none — puddles are static; the splash rings are instanced scale/colour, not UV.
- `lightProps` `{light: {castShadow, shadowRadius, shadowMapSize, angleDeg}}` for every punctual light.
  Shot 2 `shot2_DirectionalLight69` (key): castShadow, radius 4, map 1024, angleDeg 2.685. `angleDeg` (Blender
  sun `angle`) = 2·atan(p/2), p = PCF penumbra in metres = radius × ortho shadow-frustum width / mapSize
  (4 × 12 m / 1024 = 0.047 m), viewed across a 1 m occluder→receiver gap. null for non-shadowing lights.

## Not exported

- Per-instance rain/splash matrices and colours: frozen at first frame (texture scroll is in `uvTracks`).
- Tilt/fake DOF (`dofAt`): not in `post`; use Blender camera DOF if wanted.
