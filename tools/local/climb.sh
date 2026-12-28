#!/bin/sh
# tools/climb.sh without Docker or a browser: about a minute on 4 cores, scores within 0.015 per shot of the Docker loop.
# Nothing is logged to docs/climb-log.tsv: use it to iterate, and the Docker loop or the render-views Action for the record.
# Usage: tools/local/climb.sh [<out dir>] [<view>:<frame> ...]      default: out/local, the four check frames
#   <view>  harbour, crossing, map, tram, or a free camera's .json file (tools/ci/views/)
# RES=960x480 and SPP=32 give a better look; scores are only comparable with neither set.
set -eu
# one render job at a time on this machine (look.sh waits on the same lock): several at once are five times slower
[ -n "${EMBER_LOCKED:-}" ] || EMBER_LOCKED=1 exec flock "${EMBER_LOCK:-/tmp/ember-look.lock}" "$0" "$@"
cd "$(dirname "$0")/../.."
R=$(pwd); C=${EMBER_LOCAL:-$HOME/.cache/ember-local}
[ -x "$C/py/bin/python" ] && [ -d src/living/node_modules ] || tools/local/setup.sh
O=${1:-out/local}; [ $# -gt 0 ] && shift
[ $# -gt 0 ] || set -- harbour:90 crossing:290 map:480 tram:592
mkdir -p "$O/stills"; O=$(cd "$O" && pwd); rm -f "$O"/stills/*
L=$R/src/living
[ -f "$L/out/opening20.tape.bin" ] && [ -z "$(find "$L" -name '*.js' -newer "$L/out/opening20.tape.bin" -not -path '*/node_modules/*' | head -1)" ] \
  || (cd "$L" && node record.mjs --story story/opening20.json --out out/opening20 >/dev/null)
export EMBER_ENGINE=cycles EMBER_CYCLES_SAMPLES="${SPP:-4}" EMBER_CYCLES_MAX_BOUNCES=2 EMBER_CYCLES_DIFFUSE_BOUNCES=1 \
  EMBER_CYCLES_GLOSSY_BOUNCES=1 EMBER_DENOISER=off CLIP_RES="${RES:-480x240}" LEGACY_DIR="$R/sandbox/blender"
for p in "$@"; do
  v=${p%:*}; f=${p##*:}
  case $v in *.json) s=$(basename "$v" .json); a=$v ;; *) s=opening_$v; a=$s ;; esac
  (
    NODE_PATH="$C/node/node_modules" node tools/local/export.mjs "$L" "$a" "$O/glb" > "$O/$s.log" 2>&1 &&
    "$C/py/bin/python" tools/local/render.py "$R" "$O/glb/$s.glb" "$s" "$f" "$O/$s.mp4" >> "$O/$s.log" 2>&1 &&
    cp "$O/${s}_frames/$(printf 'f%04d.png' "$f")" "$O/stills/" || { echo "$v failed:"; tail -20 "$O/$s.log"; }
  ) &
done
wait
"$C/py/bin/python" tools/measure/score.py "$O/stills" | tee "$O/score.txt"
echo "$O/stills/sheet.png"
