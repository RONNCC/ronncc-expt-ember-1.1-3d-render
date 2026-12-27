#!/bin/sh
# Build the Docker images that are missing. Usage: tools/images.sh [living] [blender] [pil]
set -eu
cd "$(dirname "$0")/.."
have() { docker image inspect "$1" >/dev/null 2>&1; }
for i in "$@"; do
  case $i in
    living)
      have ember3d-living || docker build -f sandbox/living/Dockerfile -t ember3d-living .
      have ember3d-climb-living || printf "FROM ember3d-living\nRUN npm install --no-save --no-audit --no-fund gltf-validator@2.0.0-dev.3.10\n" | docker build -t ember3d-climb-living - ;;
    blender) have ember3d-blender || docker build -t ember3d-blender sandbox/blender ;;
    pil) have ember3d-pil || docker build -f sandbox/pil/Dockerfile -t ember3d-pil . ;;
    *) echo "unknown image: $i" >&2; exit 2 ;;
  esac
done
