#!/bin/sh
# The world as files to open on your own computer:
#   harbour-world.html      double-click: look round, zoom, walk (tools/walk/bundle.mjs)
#   harbour-world.blend     Blender: the same district, night light, 20 s of traffic and crowd, the four film cameras
#   harbour-district.glb    any other 3D program: the models and their movement, without the light
# Needs no Docker or browser (tools/local/setup.sh). Usage: tools/world/build.sh <out dir>      about 10 minutes on 4 cores
set -eu
cd "$(dirname "$0")/../.."
R=$(pwd); C=${EMBER_LOCAL:-$HOME/.cache/ember-local}; L=$R/src/living
mkdir -p "$1"; O=$(cd "$1" && pwd); W=$(mktemp -d)
tools/local/setup.sh
[ -d "$C/node/node_modules/draco3dgltf" ] || npm install --prefix "$C/node" --no-audit --no-fund --no-save @napi-rs/canvas esbuild@0.28 \
  @gltf-transform/core@4 @gltf-transform/extensions@4 @gltf-transform/functions@4 draco3dgltf@1.5
export NODE_PATH="$C/node/node_modules"
node tools/walk/bundle.mjs "$O/harbour-world.html"
(cd "$L" && node record.mjs --story story/opening20.json --out out/opening20 | tail -1)
node tools/local/export.mjs "$L" tools/world/world.json "$W" > "$W/log" 2>&1 || { tail -c 3000 "$W/log"; exit 1; }
node tools/world/cameras.mjs "$L" "$W/cameras.json"
node tools/world/pack.mjs "$W/world.glb" "$O/harbour-district.glb" | tail -1
"$C/py/bin/python" tools/world/blend.py "$R" "$W/world.glb" "$W/cameras.json" "$O/harbour-world.blend" > "$W/log" 2>&1 || { tail -c 3000 "$W/log"; exit 1; }
grep WROTE "$W/log"
rm -r "$W"
