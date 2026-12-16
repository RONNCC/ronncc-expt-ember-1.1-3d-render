#!/usr/bin/env bash
# Checkpoint volume ember3d-restore as GitHub release assets: one restore-<dir>.zip per
# top-level dir (film/frames excluded, they are regenerable), zips over 1.9 GB split into
# .partNN pieces, plus CHECKPOINT-MANIFEST.json and SHA256SUMS.
# Without --publish it only builds the assets in --out. Rerunning with the same tag
# replaces the release assets (--clobber) and deletes assets the new run no longer makes.
# Usage: sandbox/checkpoint.sh [--tag checkpoint-YYYY-MM-DD] [--publish] [--out DIR]
# Restore: sandbox/restore-checkpoint.sh <tag>. Docs: sandbox/CHECKPOINTS.md
set -euo pipefail

TAG=checkpoint-$(date +%F)   # local date: a late-evening run keeps today's tag
VOLUME=ember3d-restore
export GH_REPO=RONNCC/ronncc-expt-ember-1.1-3d-render
PUBLISH=0
OUT=
while [ $# -gt 0 ]; do
  case "$1" in
    --tag) TAG=$2; shift ;;
    --publish) PUBLISH=1 ;;
    --out) OUT=$2; shift ;;
    *) echo "unknown arg: $1" >&2; exit 2 ;;
  esac
  shift
done
OUT=${OUT:-${TMPDIR:-/tmp}/ember3d-checkpoint/$TAG}
REPO_SHA=$(git -C "$(dirname "$0")" rev-parse HEAD)
CREATED=$(date -u +%FT%TZ)

docker volume inspect "$VOLUME" >/dev/null
rm -rf "$OUT" && mkdir -p "$OUT"

# shellcheck disable=SC2016
inner='
set -eu
apt-get update -qq >/dev/null && apt-get install -y -qq zip unzip >/dev/null
SPLIT=1900   # MiB; GitHub release assets must stay under 2 GiB
cd /restore
notes=""
assets=""
for d in */; do
  d=${d%/}
  if [ -z "$(find "$d" -type f ! -path "film/frames/*" -print -quit)" ]; then
    echo "SKIP $d: empty"; continue
  fi
  set -- -x "film/frames/*"
  if [ "$d" = film ] && [ -d film/ref ]; then
    ref=$(du -sm film/ref | cut -f1)
    if [ "$ref" -ge 300 ]; then
      set -- "$@" "film/ref/*"
      notes="$notes,\"film/ref skipped (${ref} MB): download the reference film from the v1.0.0-full-film release\""
    fi
  fi
  zipname=restore-$d.zip
  zip -q -r -y "/out/$zipname" "$d" "$@"
  files=$(unzip -Z1 "/out/$zipname" | grep -vc "/$" || true)
  zsha=$(sha256sum "/out/$zipname" | cut -d" " -f1)
  if [ "$(du -m "/out/$zipname" | cut -f1)" -gt "$SPLIT" ]; then
    (cd /out && split -b "${SPLIT}M" -d -a 2 "$zipname" "$zipname.part" && rm "$zipname")
    pieces=$(cd /out && ls "$zipname".part*)
  else
    pieces=$zipname
  fi
  for a in $pieces; do
    bytes=$(stat -c %s "/out/$a")
    sha=$(sha256sum "/out/$a" | cut -d" " -f1)
    assets="$assets,{\"asset\":\"$a\",\"bytes\":$bytes,\"sha256\":\"$sha\",\"source\":\"/restore/$d\",\"files\":$files,\"zip\":\"$zipname\",\"zip_sha256\":\"$zsha\"}"
    echo "ASSET $a $(du -h "/out/$a" | cut -f1) ($files files from $d)"
  done
done
cd /out
printf "{\"tag\":\"%s\",\"repo_sha\":\"%s\",\"created\":\"%s\",\"volume\":\"ember3d-restore\",\"notes\":[%s],\"assets\":[%s]}\n" \
  "$TAG" "$REPO_SHA" "$CREATED" "${notes#,}" "${assets#,}" > CHECKPOINT-MANIFEST.json
sha256sum restore-*.zip* > SHA256SUMS
'

docker run --rm --name "checkpoint-$TAG" --cpus 2 --memory 2g \
  -e TAG="$TAG" -e REPO_SHA="$REPO_SHA" -e CREATED="$CREATED" \
  -v "$VOLUME":/restore:ro -v "$OUT":/out \
  debian:bookworm-slim sh -c "$inner"

jq . "$OUT/CHECKPOINT-MANIFEST.json" >/dev/null   # fail on malformed manifest
if [ "$PUBLISH" = 0 ]; then
  echo "built in $OUT; re-run with --publish to upload release $TAG"
  exit 0
fi

notes=$(jq -r '"Checkpoint of Docker volume ember3d-restore (non-git state) at repo \(.repo_sha), \(.created).
Restore: sandbox/restore-checkpoint.sh \(.tag)   (docs: sandbox/CHECKPOINTS.md)
film/frames is not included: it is regenerable with sandbox/restore-all.sh film.

| asset | MB | files | source |
|---|---:|---:|---|
\(.assets | map("| \(.asset) | \(.bytes/1048576*10|floor/10) | \(.files) | \(.source) |") | join("\n"))
\(.notes | map("\nNote: " + .) | join(""))"' "$OUT/CHECKPOINT-MANIFEST.json")

if gh release view "$TAG" >/dev/null 2>&1; then
  gh release upload "$TAG" "$OUT"/restore-*.zip* "$OUT"/CHECKPOINT-MANIFEST.json "$OUT"/SHA256SUMS --clobber
  gh release edit "$TAG" --notes "$notes"
  # drop assets from an earlier run that this run did not produce
  for a in $(gh release view "$TAG" --json assets -q '.assets[].name'); do
    [ -e "$OUT/$a" ] || gh release delete-asset "$TAG" "$a" --yes
  done
else
  gh release create "$TAG" "$OUT"/restore-*.zip* "$OUT"/CHECKPOINT-MANIFEST.json "$OUT"/SHA256SUMS \
    --prerelease --title "$TAG: ember3d-restore volume checkpoint" --notes "$notes"
fi
gh release view "$TAG" --json assets -q '.assets[] | "\(.name)\t\(.size)"'
