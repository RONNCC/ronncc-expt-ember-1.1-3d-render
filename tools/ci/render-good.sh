#!/bin/sh
# Pictures for people: 1280x640 and denoised (tools/ci/good.env). Not for scoring, that is tools/ci/render-view.sh.
# Needs no Docker or browser: it uses tools/local (x86 Linux; Debian's arm64 Blender has no denoiser).
# Usage: tools/ci/render-good.sh <out dir> <view>:<frame or a-b>[,<frame or a-b> ...] [<view>:...]
#   <view>  harbour, crossing, map or tram (an opening shot), or a free camera in tools/ci/views/view_<view>.json
# RES (default 1280x640) and SAMPLES (default 8) in the environment set size and samples.
# Writes <out dir>/<view>_f<frame>.png
set -eu
cd "$(dirname "$0")/../.."
R=$(pwd); C=${EMBER_LOCAL:-$HOME/.cache/ember-local}; L=$R/src/living
out=$1; shift
mkdir -p "$out"; out=$(cd "$out" && pwd)
W=$(mktemp -d); mkdir "$W/shots"
[ -x "$C/py/bin/python" ] && [ -d "$L/node_modules" ] || tools/local/setup.sh
(cd "$L" && node record.mjs --story story/opening20.json --out out/opening20 | tail -1)
set -a; . tools/ci/good.env; LEGACY_DIR=$R/sandbox/blender; set +a

for job in "$@"; do
  view=${job%%:*}
  if [ -f "tools/ci/views/view_$view.json" ]; then
    shot=view_$view; src=tools/ci/views/$shot.json
    # a free camera takes its exposure from the opening shot it stands next to
    like=$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["like"])' "$src")
    if [ -f "sandbox/blender/shots/$like.json" ]; then cp "sandbox/blender/shots/$like.json" "$W/shots/$shot.json"; fi
    shots=$W/shots
  else
    shot=opening_$view; src=$shot; shots=$R/sandbox/blender/shots
  fi
  NODE_PATH="$C/node/node_modules" node tools/local/export.mjs "$L" "$src" "$W/glb"
  for f in $(echo "${job#*:}" | tr ',' ' '); do
    SHOTS_DIR=$shots "$C/py/bin/python" tools/local/render.py "$R" "$W/glb/$shot.glb" "$shot" "$f" "$W/$view$f.mp4" > "$W/log" 2>&1 \
      || { tail -c 4000 "$W/log"; exit 1; }
    echo "$view $f: $(grep -o 'RENDERED.*' "$W/log")"
    grep GLASSDBG "$W/log" || true
    for p in "$W/$view${f}_frames"/f*.png; do mv "$p" "$out/${view}_$(basename "$p")"; done
  done
done
rm -r "$W"
