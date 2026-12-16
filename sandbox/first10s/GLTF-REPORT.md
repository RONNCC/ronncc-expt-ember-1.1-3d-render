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
  Lights exported via `KHR_lights_punctual`.
- Each file is reloaded with `GLTFLoader` in the same run; the run fails unless triangles > 0 and the
  camera and clip are present.

## Result (`index.json`)

| file | frames | t0–t1 s | nodes | meshes | triangles | animated nodes | tracks | bytes |
|---|---|---|---|---|---|---|---|---|
| `shot1_harbour.glb` | 0–187 | 0–6.267 | 197 | 181 | 2,675 | 6 | 10 | 660,020 |
| `shot2_crossing.glb` | 188–299 | 6.267–10 | 653 | 581 | 21,742 | 124 | 162 | 2,738,184 |

(Triangles count instances × instance triangles.)

## Not exported

- Post-process grade (ACES exposure, temp, lift, contrast, saturation, vignette, tilt blur, grain):
  image-space, not geometry. Recreate in Blender's compositor from `camera_post.js` `POST`.
- 2 Sprites in shot 1 (`Scene_Group72_Sprite10`, `Scene_Group106_Sprite5`): glTF has no sprites.
- Non-transform animation is frozen at the shot's first frame: material opacity (mist, barge,
  rain ramp), texture offsets (water/clouds scroll), per-instance rain/splash matrices and colours.
- Scene background colour, fog and shot-2 `scene.environment` (env map): not glTF scene data.
