#!/bin/sh
# Large, clean, denoised pictures for judging by eye (never for scores: see climb.sh for those).
# Usage: tools/local/look.sh <out dir> <view>[:<frame>] ...      views: tools/ci/views/look_*.json by short name
#   (taxi, traffic, person, crowd, shops, pavement, facade), street, harbour, crossing, map, tram, or a .json file.
# Default frame 290 (the crossing). RES=1280x640 SPP=24. Renders wait for each other, so several helpers can share a machine.
set -eu
cd "$(dirname "$0")/../.."
R=$(pwd); C=${EMBER_LOCAL:-$HOME/.cache/ember-local}
[ -x "$C/py/bin/python" ] && [ -d src/living/node_modules ] || tools/local/setup.sh
O=$1; shift; mkdir -p "$O/glb"; O=$(cd "$O" && pwd)
L=$R/src/living
[ -f "$L/out/opening20.tape.bin" ] && [ -z "$(find "$L" -name '*.js' -newer "$L/out/opening20.tape.bin" -not -path '*/node_modules/*' | head -1)" ] \
  || (cd "$L" && node record.mjs --story story/opening20.json --out out/opening20 >/dev/null)
export EMBER_ENGINE=cycles EMBER_CYCLES_SAMPLES="${SPP:-24}" EMBER_CYCLES_MAX_BOUNCES="${BOUNCES:-4}" EMBER_CYCLES_DIFFUSE_BOUNCES=2 \
  EMBER_CYCLES_GLOSSY_BOUNCES=3 EMBER_DENOISER=oidn CLIP_RES="${RES:-1280x640}" LEGACY_DIR="$R/sandbox/blender" SHOTS_DIR="$O/shots"
for p in "$@"; do
  v=${p%:*}; f=${p##*:}; [ "$f" != "$p" ] || f=290
  case $v in
    *.json) a=$v; s=$(basename "$v" .json) ;;
    harbour|crossing|map|tram) s=opening_$v; a=$s ;;
    *) s=look_$v; [ -f "tools/ci/views/$s.json" ] || s=view_$v; a=tools/ci/views/$s.json ;;
  esac
  mkdir -p "$O/shots"; l=$(sed -n 's/.*"like": *"\([a-z_]*\)".*/\1/p' "$a" 2>/dev/null || true)
  cp "sandbox/blender/shots/${l:-$s}.json" "$O/shots/$s.json" 2>/dev/null || rm -f "$O/shots/$s.json" # its exposure
  NODE_PATH="$C/node/node_modules" node tools/local/export.mjs "$L" "$a" "$O/glb" > "$O/$s.log" 2>&1 || { echo "$v: export failed"; tail -20 "$O/$s.log"; continue; }
  t0=$(date +%s)
  flock "${EMBER_LOCK:-/tmp/ember-look.lock}" "$C/py/bin/python" tools/local/render.py "$R" "$O/glb/$s.glb" "$s" "$f" "$O/$s.mp4" >> "$O/$s.log" 2>&1 \
    && mv "$O/${s}_frames/$(printf 'f%04d.png' "$f")" "$O/$s.png" && rm -rf "$O/$s.mp4" "$O/${s}_frames" "$O/glb/$s.glb" \
    && echo "$O/$s.png  $(($(date +%s) - t0)) s with the wait" || { echo "$v: render failed"; grep -v '^Fra:' "$O/$s.log" | tail -20; }
done
