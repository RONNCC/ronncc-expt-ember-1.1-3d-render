#!/bin/sh
# Build site/dist in Docker (node + living deps from src/living/package.json). Usage: sh site/build.sh
set -eu
REPO=$(cd "$(dirname "$0")/.." && pwd)
docker build -q -t pagesviewer -f "$REPO/site/Dockerfile" "$REPO/src/living" >/dev/null
mkdir -p "$REPO/site/dist"
docker run --rm --cpus 2 --memory 4g --name "PagesViewerOpus-build-$$" \
  -v "$REPO:/repo:ro" -v "$REPO/site/dist:/repo/site/dist" pagesviewer node /repo/site/build.mjs
