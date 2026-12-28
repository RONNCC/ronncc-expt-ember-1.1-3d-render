# Skinned pedestrian asset

`ped-rogue.glb`: KayKit Adventurers **Rogue**, reduced to a small skinned ped.
Source (CC0 1.0, Kay Lousberg): `KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0`,
`addons/kaykit_character_pack_adventures/Characters/gltf/Rogue.glb`
(3.5 MB, 51 clips, weapons/props/cape). `optimize.mjs` keeps only the 6 skinned
body-part meshes and `Unarmed_Idle`/`Walking_A`/`Running_A` (renamed
`idle`/`walk`/`run`), then prune/resample/weld/quantize/dedup + WebP textures
(512px) + `EXT_meshopt_compression`.

Output stats (measured in Docker, three r187 `GLTFLoader` + Khronos validator):

| | source Rogue.glb | ped-rogue.glb |
|---|---|---|
| bytes | 3,616,284 | 206,680 |
| triangles (total) | 6,377 | 4,263 |
| skinned meshes | 6 (+ 6 prop meshes) | 6 |
| bones | 41 | 41 |
| animations | 51 | `idle` 1.07s / `walk` 1.07s / `run` 0.80s |

Validator: 0 errors, 6 warnings (validator cannot check `EXT_meshopt_compression`;
KayKit skinned-mesh nodes are non-root under an untransformed `Rig` node).
Skinned-vertex bounds are identical to source at bind and mid-walk
(Body part: min [-0.38, 0.38, -0.33], max [0.49, 1.25, 0.37]); dequantization
rides in the inverse bind matrices, so raw POSITION accessor min/max are
quantized integers, not metres. Character top of head ≈ 1.5 m (hips bone
y=0.41, head bone y=1.24) — scale ≈1.13 to match the 1.7 m procedural ped.

## Rebuild (Docker only)

```sh
docker run --rm --name ember3d-skinnedcrowd -v "$PWD:/repo" -v ember3d-restore:/restore \
  ember3d-living:m2cov sh -c '
    mkdir -p /restore/living/skinned/tool /restore/living/skinned/src
    cp /repo/src/living/assets/optimize.mjs /repo/src/living/assets/package.json /restore/living/skinned/tool/
    cd /restore/living/skinned/tool && npm install --no-audit --no-fund
    node -e "fetch(process.argv[1]).then(async r=>{require(\"fs\").writeFileSync(process.argv[2],Buffer.from(await r.arrayBuffer()))})" \
      https://raw.githubusercontent.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0/main/addons/kaykit_character_pack_adventures/Characters/gltf/Rogue.glb \
      /restore/living/skinned/src/Rogue.glb
    node optimize.mjs /restore/living/skinned/src/Rogue.glb /restore/living/skinned/ped-rogue.glb'
cp -r /restore/living/skinned/ped-rogue.glb src/living/assets/ped-rogue.glb  # from a container or volume mount
```

`.gitignore` bans only `*.mp4`/`*.mov`, not `.glb`, so the optimized glb is
committed here; a copy also lives in the `ember3d-restore` volume at
`living/skinned/ped-rogue.glb`.

## Integration: wired for tape export, behind `--skinned`

`src/living/skinned-peds.js` swaps the procedural ped views for skinned
clones of this asset in the glTF bake only. The browser player is unchanged
(`actors/pedestrians.js` still draws the `InstancedMesh` peds).

```sh
node export-gltf.mjs --shot umbrella_crane --skinned [--name <name>] [--tape ./out/m1]
```

- `export-gltf.mjs --skinned` passes `?skinned=1` to `living.html`.
- `export-gltf-page.js` then removes the `pedestrians` group from the exported
  scene, loads this glb (`GLTFLoader` + `MeshoptDecoder`), and wraps
  `__setTime` so each frame also poses the clones.
- Per ped: `SkeletonUtils.clone` (three/addons bundles it) of one 41-bone
  skeleton, scale 1.13 (1.5 m head top → 1.7 m), position/quaternion from the
  tape (`quat · 180° yaw`, the asset faces -Z), and one `AnimationMixer`.
  Clip by speed: `< 0.15` idle, `< 1.6` walk, else run; clip time =
  `(tape phase / 2π) · clip duration`, so feet do not sync (walk phase is
  `speed·t·2π / 1.4 m` stride in the sim).
- Umbrellas are dropped in this mode: the asset has no umbrella, and the
  procedural umbrellas went with their group.

**Default off is byte-identical**: same Docker image, same tape, same shot
(`umbrella_crane`), `sha256 = c83b25e259879f0c613a25bdd01a0b84005f325159827550d4e6acd357c8e580`
for `umbrella_crane.glb` before and after this change (`cmp` clean).

**Cost (measured, Docker `l7-living`, `--cpus 6`, swiftshader, 360 baked
frames)**: 41 bones × 80 peds = 3280 animated nodes. The bake samples every
bone node per frame, so the clip grows to 6794 tracks (`12.8 MB` → `26.7 MB`
glb, 87k → 421k triangles after the 6 skinned meshes × 80 clones). Bake time
stayed flat at ~30 s here because the scene is small; the clip data and the
GLB size scale with bones × peds × frames, and that memory is the real limit
at 4K/full-tape. Use `--t0/--t1` or a near-ped subset for long bakes.

**Verification**: Khronos validator `0 errors, 10 warnings` for both exports
(all 10 are the pre-existing `KHR_MATERIALS_EMISSIVE_STRENGTH_ZERO_FACTOR`
warnings on shared scene materials, none about skins). Skinned glb: 480 skins,
480 skinned mesh nodes, 80 ped roots, all 41 joints each. The one new page
warning is `GLTFExporter: Creating normalized normal attribute from the
non-normalized one` (the asset's quantized normals). Blender 4.3.2 imports it:
`armatures 80`, `skinned meshes 480` (6 per ped), `41` bones in each armature.

`people.glb` (the crowd since the look pass) is described in `/CREDITS.md`, section People, and built by `tools/assets/people/`.
`ped-rogue.glb` is no longer loaded by anything.
