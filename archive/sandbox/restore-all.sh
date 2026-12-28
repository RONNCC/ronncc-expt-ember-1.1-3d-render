#!/usr/bin/env bash
# Rebuild every restore lane image and run it into volume ember3d-restore.
# Usage: archive/sandbox/restore-all.sh [film] [first10s] [pil] [v1] [tools]   (default: all)
# Commands are copied from sandbox/<lane>/REPORT.md.
set -euo pipefail
cd "$(dirname "$0")/.."   # archive/, laid out as the repository was

REF=19bcf5ce9f50009b3118d36ca6fc98fd631aa736   # film render sha (sandbox/film/REPORT.md)
RUN="docker run --rm --cpus 4 --memory 6g -v ember3d-restore:/restore"

lanes=("$@")
[ ${#lanes[@]} -eq 0 ] && lanes=(film first10s pil v1 tools)

docker volume create ember3d-restore >/dev/null

for lane in "${lanes[@]}"; do
  echo "== $lane"
  case "$lane" in
    film)
      docker build -t ember3d-film --build-arg REF="$REF" sandbox/film
      docker run --rm --name ember3d-film --cpus 4 --memory 6g -v ember3d-restore:/restore ember3d-film
      ;;
    first10s)
      docker build -f sandbox/first10s/Dockerfile -t ember3d-first10s .
      docker run --rm --cpus 4 --memory 6g --shm-size 1g -v ember3d-restore:/restore ember3d-first10s
      ;;
    pil)
      docker build -f ../sandbox/pil/Dockerfile -t ember3d-pil .. # still in use, so not in the archive
      $RUN ember3d-pil
      ;;
    v1)
      docker build -t ember3d-v1 -f sandbox/v1/Dockerfile .
      $RUN ember3d-v1 v1-compare
      ;;
    tools)
      docker build -f sandbox/tools/Dockerfile -t ember3d-tools .
      docker run --rm --user root -v ember3d-restore:/restore --entrypoint sh ember3d-tools -c 'mkdir -p /restore/tools && chown 1000:1000 /restore/tools'
      $RUN ember3d-tools node src/world3d/harness.mjs --times 0,3,33.6,38,81 --out /restore/tools/stillsR2 --port 8955
      $RUN ember3d-tools node src/world3d/harness.mjs --times 38,56 --out /restore/tools/stillsR3 --port 8955
      $RUN ember3d-tools node tools/critic.mjs --smoke --out /restore/tools/critic-smoke --port 8955
      for n in 2 3 4 6; do $RUN ember3d-tools sh -c "WORLD_OUT=/restore/tools/dbg node tools/w3src/dbg$n.mjs"; done
      ;;
    *) echo "unknown lane: $lane (film first10s pil v1 tools)" >&2; exit 2 ;;
  esac
done
