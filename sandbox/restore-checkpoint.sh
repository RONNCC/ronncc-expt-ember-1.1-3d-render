#!/usr/bin/env bash
# Restore a checkpoint release (made by sandbox/checkpoint.sh) into Docker volume ember3d-restore.
# Downloads the assets, verifies every sha256 against SHA256SUMS, joins split zips, unzips
# into the volume (created if missing; existing files are overwritten).
#   --downloads    also copy the glbs and blends to ~/Downloads/ember3d-gltf
#   --verify-only  download and check sha256 only, leave the volume alone
#   --asset NAME   only fetch this asset (repeatable; CHECKPOINT-MANIFEST.json and SHA256SUMS always come)
# Usage: sandbox/restore-checkpoint.sh <tag> [--downloads] [--verify-only] [--asset NAME]... [--dir DIR]
set -euo pipefail

TAG=${1:?usage: restore-checkpoint.sh <tag> [--downloads] [--verify-only] [--asset NAME]... [--dir DIR]}
shift
VOLUME=ember3d-restore
REPO=RONNCC/ronncc-expt-ember-1.1-3d-render
DOWNLOADS=0
VERIFY_ONLY=0
DIR=
pats=(-p CHECKPOINT-MANIFEST.json -p SHA256SUMS)
only=0
while [ $# -gt 0 ]; do
  case "$1" in
    --downloads) DOWNLOADS=1 ;;
    --verify-only) VERIFY_ONLY=1 ;;
    --asset) pats+=(-p "$2"); only=1; shift ;;
    --dir) DIR=$2; shift ;;
    *) echo "unknown arg: $1" >&2; exit 2 ;;
  esac
  shift
done
DIR=${DIR:-${TMPDIR:-/tmp}/ember3d-checkpoint-dl/$TAG}
[ "$only" = 1 ] || pats=()

mkdir -p "$DIR"
gh release download "$TAG" -R "$REPO" -D "$DIR" --clobber ${pats[@]+"${pats[@]}"}

# shellcheck disable=SC2016
inner='
set -eu
cd /dl
# sha256 of every downloaded asset; a subset download (--asset) skips the missing ones
sha256sum -c --ignore-missing SHA256SUMS
[ "$VERIFY_ONLY" = 1 ] && exit 0
apt-get update -qq >/dev/null && apt-get install -y -qq unzip >/dev/null
for z in $(ls restore-*.zip restore-*.zip.part00 2>/dev/null); do
  case "$z" in
    *.part00) whole=${z%.part00}; cat "$whole".part* > "/tmp/$whole"; src=/tmp/$whole ;;
    *) whole=$z; src=/dl/$z ;;
  esac
  echo "unzip $whole -> /restore"
  unzip -o -q "$src" -d /restore
  rm -f "/tmp/$whole"
done
if [ "$DOWNLOADS" = 1 ]; then
  cp_dir() { [ -d "$1" ] && mkdir -p "$2" && cp -a "$1"/. "$2"/ && echo "copied $1 -> ~/Downloads/ember3d-gltf/${2#/dl-gltf/}"; return 0; }
  cp_dir /restore/gltf/world3d /dl-gltf/world3d
  cp_dir /restore/gltf/first10s /dl-gltf/first10s
  cp_dir /restore/gltf-next /dl-gltf/next
  mkdir -p /dl-gltf/blend
  for b in /restore/blender/blend/*.blend /restore/blender-next/film/*.blend; do
    [ -e "$b" ] && cp -a "$b" /dl-gltf/blend/ && echo "copied $b -> ~/Downloads/ember3d-gltf/blend/"
  done
fi
'

mounts=(-v "$DIR":/dl:ro)
if [ "$VERIFY_ONLY" = 0 ]; then
  docker volume create "$VOLUME" >/dev/null
  mounts+=(-v "$VOLUME":/restore)
fi
if [ "$DOWNLOADS" = 1 ]; then
  mkdir -p ~/Downloads/ember3d-gltf
  mounts+=(-v ~/Downloads/ember3d-gltf:/dl-gltf)
fi
docker run --rm --name "restore-$TAG" --cpus 2 --memory 2g \
  -e VERIFY_ONLY="$VERIFY_ONLY" -e DOWNLOADS="$DOWNLOADS" "${mounts[@]}" \
  debian:bookworm-slim sh -c "$inner"
[ "$VERIFY_ONLY" = 1 ] && echo "verified $DIR (volume untouched)" || echo "restored $TAG into volume $VOLUME"
