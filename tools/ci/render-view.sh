#!/bin/sh
# Render frames of one view, with the settings of tools/climb.sh (or of the env file named in $RENDER_ENV).
# Usage: tools/ci/render-view.sh <view> <frame or a-b> [<frame or a-b> ...]
#   <view>  harbour, crossing, map or tram (an opening shot), or a free camera in tools/ci/views/view_<view>.json
# Writes out/ci/<view>/stills/<view>_f<frame>.png
set -eu
cd "$(dirname "$0")/../.."
R=$(pwd)
view=$1; shift
W=$R/out/ci/$view
mkdir -p "$W/glb" "$W/stills" "$W/views" "$W/shots"

if [ -f "tools/ci/views/view_$view.json" ]; then
  shot=view_$view
  cp "tools/ci/views/$shot.json" "$W/views/"
  # a free camera takes its exposure from the opening shot it stands next to
  like=$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["like"])' "tools/ci/views/$shot.json")
  if [ -f "sandbox/blender/shots/$like.json" ]; then cp "sandbox/blender/shots/$like.json" "$W/shots/$shot.json"; fi
  shots_dir=/w/shots
else
  shot=opening_$view
  shots_dir=/sandbox/blender/shots
fi

# The image holds an old copy of src/living, so everything but node_modules is replaced.
docker run --rm --cpus=2 --memory=4g -v "$R/src/living:/src:ro" -v "$W:/w" ember3d-climb-living sh -c '
  set -e
  cd /app/src/living
  find . -mindepth 1 -maxdepth 1 ! -name node_modules -exec rm -rf {} +
  cp -r /src/. .
  cp /w/views/*.json shots/ 2>/dev/null || true
  mkdir -p out
  node record.mjs --story story/opening20.json --out out/opening20 | tail -1
  node export-gltf.mjs --shot '"$shot"' --name '"$shot"' --tape out/opening20 --out /w/glb --gpu swiftshader'

for f in "$@"; do
  docker run --rm --cpus=2 --memory=4g --env-file "${RENDER_ENV:-tools/render-settings.env}" -e SHOTS_DIR=$shots_dir \
    --entrypoint blender \
    -v "$W/glb:/glb:ro" -v "$R/sandbox/living:/sandbox/living:ro" \
    -v "$R/sandbox/blender:/sandbox/blender:ro" -v "$W:/w" \
    ember3d-blender -b -t 2 --factory-startup --python-exit-code 1 \
    -P /sandbox/living/blender_living.py -- "/glb/$shot.glb" "$shot" clip "$f" "/w/still_$f.mp4" \
    > "$W/blender_$f.log" 2>&1 || { tail -40 "$W/blender_$f.log"; exit 1; }
  grep -E '^(LIVING|RENDERED)' "$W/blender_$f.log" || true
  for p in "$W/still_${f}_frames"/f*.png; do cp "$p" "$W/stills/${view}_$(basename "$p")"; done
done
