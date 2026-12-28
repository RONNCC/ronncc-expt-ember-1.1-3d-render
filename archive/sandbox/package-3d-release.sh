#!/usr/bin/env bash
# Zip the 3D assets from volume ember3d-restore and publish them as release v2.1.0-3d-assets.
# Default is a dry run (lists planned zips and sizes, volume mounted read-only).
# Usage: archive/sandbox/package-3d-release.sh [--dry-run | --publish] [--out DIR]
set -euo pipefail

TAG=v2.1.0-3d-assets
VOLUME=ember3d-restore
DRY=1
OUT=${TMPDIR:-/tmp}/ember3d-3d-release
while [ $# -gt 0 ]; do
  case "$1" in
    --dry-run) DRY=1 ;;
    --publish) DRY=0 ;;
    --out) OUT=$2; shift ;;
    *) echo "unknown arg: $1" >&2; exit 2 ;;
  esac
  shift
done

# zip name : source dir in the volume (film master: first existing dir wins)
plan='
ember3d-gltf-world3d.zip /restore/gltf/world3d
ember3d-gltf-first10s.zip /restore/gltf/first10s
ember3d-blend-shots.zip /restore/blender/blend
ember3d-film-master.zip /restore/blender-next/film/film_master.blend|/restore/blender/film/film_master.blend
'

# shellcheck disable=SC2016
inner='
set -eu
[ "$DRY" = 1 ] || { apt-get update -qq >/dev/null && apt-get install -y -qq zip >/dev/null; }
echo "$PLAN" | while read -r name srcs; do
  [ -n "$name" ] || continue
  src=
  for s in $(echo "$srcs" | tr "|" " "); do [ -e "$s" ] && { src=$s; break; }; done
  if [ -z "$src" ]; then echo "SKIP $name: none of $srcs present"; continue; fi
  # .blend1 = Blender autosave backups, not shipped
  n=$(find "$src" -type f ! -name "*.blend1" | wc -l)
  sz=$(find "$src" -type f ! -name "*.blend1" -printf "%s\n" | awk "{s+=\$1} END {printf \"%.1f MB\", s/1048576}")
  echo "PLAN $name <- $src ($n files, $sz uncompressed)"
  if [ "$DRY" = 0 ]; then
    if [ -d "$src" ]; then (cd "$src" && zip -q -r "/out/$name" . -x "*.blend1")
    else (cd "$(dirname "$src")" && zip -q "/out/$name" "$(basename "$src")"); fi
    echo "  wrote $(du -h "/out/$name" | cut -f1) /out/$name"
  fi
done
if [ "$DRY" = 0 ]; then cd /out && sha256sum ./*.zip | sed "s# \./# #" > SHA256SUMS && cat SHA256SUMS; fi
'

mkdir -p "$OUT"
[ "$DRY" = 1 ] || rm -f "$OUT"/*.zip "$OUT"/SHA256SUMS
docker run --rm --name package3d-1 --cpus 2 --memory 4g \
  -e DRY="$DRY" -e PLAN="$plan" \
  -v "$VOLUME":/restore:ro -v "$OUT":/out \
  debian:bookworm-slim sh -c "$inner"

if [ "$DRY" = 1 ]; then
  echo "dry run: nothing written. Re-run with --publish to zip into $OUT and publish $TAG."
  exit 0
fi

notes="3D assets of Twelve Steps from the Sea: per-shot glTF (world3d S01-S18, first10s shot1/shot2), ready Blender .blend per shot, and the master film .blend when present.
Blender frame = film frame. How to open them: sandbox/blender/BLENDER-GUIDE.md
https://github.com/RONNCC/ronncc-expt-ember-1.1-3d-render/blob/main/sandbox/blender/BLENDER-GUIDE.md
Checksums: SHA256SUMS."
if gh release view "$TAG" >/dev/null 2>&1; then
  gh release upload "$TAG" "$OUT"/*.zip "$OUT"/SHA256SUMS --clobber
else
  gh release create "$TAG" "$OUT"/*.zip "$OUT"/SHA256SUMS --title "$TAG: 3D assets (glTF + Blender)" --notes "$notes"
fi
