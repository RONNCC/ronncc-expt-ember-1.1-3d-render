#!/bin/sh
# Smoke-check the site in Docker Chromium (SwiftShader). Usage: sh site/check.sh [url|site/dist] [shotDir]
# Default: the built site/dist served locally. Screenshots land in shotDir (default site/dist-shots, gitignored).
set -eu
REPO=$(cd "$(dirname "$0")/.." && pwd)
TARGET=${1:-site/dist}
SHOTS=${2:-$REPO/site/dist-shots}
mkdir -p "$SHOTS"
docker build -q -t pagesviewer -f "$REPO/site/Dockerfile" "$REPO/src/living" >/dev/null
docker run --rm --cpus 2 --memory 4g --name "PagesViewerOpus-check-$$" -e BENCH="${BENCH:-1}" \
  -v "$REPO:/repo:ro" -v "$SHOTS:/shots" -w /repo pagesviewer node site/check.mjs "$TARGET" /shots
