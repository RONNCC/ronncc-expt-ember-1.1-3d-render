#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
R=$(pwd)
W=$R/out/climb

if [ $# -lt 1 ]; then
  echo "usage: tools/climb.sh \"what I changed\"" >&2
  exit 2
fi
NOTE="$1"

tools/images.sh living blender pil

rm -rf "$W"; mkdir -p "$W/glb" "$W/stills"

# Export step
docker run --rm --cpus=2 --memory=4g --name climb-export \
  -v "$R/src/living:/src:ro" -v "$W:/w" ember3d-climb-living \
  sh -c 'set -e; cp -r /src/. /app/src/living/; cd /app/src/living; mkdir -p out; node record.mjs --story story/opening20.json --out out/opening20 >/dev/null; p=8970; for s in harbour crossing map tram; do node export-gltf.mjs --shot opening_$s --name opening_$s --tape out/opening20 --out /w/glb --gpu swiftshader --port $p; p=$((p+1)); done'

# Render step
for pair in harbour:90 crossing:290 map:480 tram:592; do
  s=${pair%%:*}; f=${pair##*:}
  docker run --rm --cpus=2 --memory=4g --name "climb-$s" \
    --env-file tools/render-settings.env \
    --entrypoint blender \
    -v "$W/glb:/glb:ro" -v "$R/sandbox/living:/sandbox/living:ro" \
    -v "$R/sandbox/blender:/sandbox/blender:ro" -v "$R/tools/assets/vehicles:/tools/assets/vehicles:ro" -v "$W:/w" \
    ember3d-blender -b -t 2 --factory-startup --python-exit-code 1 \
    -P /sandbox/living/blender_living.py -- /glb/opening_$s.glb opening_$s clip $f /w/still_$s.mp4 \
    > "$W/$s.log" 2>&1 || { tail -30 "$W/$s.log"; exit 1; }
  cp "$W/still_${s}_frames/$(printf 'f%04d.png' "$f")" "$W/stills/"
done

# Score step
docker run --rm --cpus=2 --memory=4g --name climb-score \
  --entrypoint python3 -v "$R:/repo:ro" -v "$W:/w" -w /repo ember3d-pil \
  tools/measure/score.py /w/stills > "$W/score.txt" 2>&1 || { cat "$W/score.txt"; exit 1; }
cat "$W/score.txt"

# Label step (after scoring: the scored stills stay clean)
docker run --rm --cpus=2 --memory=4g --name climb-label \
  --entrypoint sh -v "$R:/repo:ro" -v "$W:/w" -w /repo ember3d-pil -c 'set -e; mkdir -p /w/labelled
    for f in /w/stills/f*.png; do python3 tools/label.py "$f" "/w/labelled/generated_$(basename "$f")" generated; done
    python3 tools/label.py /w/stills/sheet.png /w/labelled/generated-left_original-right_sheet.png --grid 2x4 generated original'

# Parse numbers
A=$(grep '^A ' "$W/score.txt" | sed -n 's/.*ssim \([0-9.]*\).*/\1/p')
B=$(grep '^B ' "$W/score.txt" | sed -n 's/.*ssim \([0-9.]*\).*/\1/p')
C=$(grep '^C ' "$W/score.txt" | sed -n 's/.*ssim \([0-9.]*\).*/\1/p')
D=$(grep '^D ' "$W/score.txt" | sed -n 's/.*ssim \([0-9.]*\).*/\1/p')
MEAN=$(grep '^mean ssim' "$W/score.txt" | sed -n 's/.*ssim \([0-9.]*\).*/\1/p')

# Log
TSV="$R/docs/climb-log.tsv"
if [ ! -f "$TSV" ]; then
  printf 'date\tcommit\tharbour\tcrossing\tmap\ttram\tmean\tnote\n' > "$TSV"
fi
COMMIT=$(git rev-parse --short HEAD)
if [ -n "$(git status --porcelain --untracked-files=all -- src sandbox)" ]; then
  COMMIT="$COMMIT+"
fi
DATE=$(date +%F)
printf '%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\n' "$DATE" "$COMMIT" "$A" "$B" "$C" "$D" "$MEAN" "$NOTE" >> "$TSV"

echo "$W/labelled/generated-left_original-right_sheet.png"
