#!/usr/bin/env bash
# Checkpoint volume ember3d-restore as GitHub release assets: one restore-<dir>.zip per
# top-level dir (film/frames excluded, they are regenerable), zips over 1.9 GB split into
# .partNN pieces, plus CHECKPOINT-MANIFEST.json and SHA256SUMS.
# Without --publish it only builds the assets in --out. Rerunning with the same tag
# replaces the release assets (--clobber) and deletes assets the new run no longer makes.
# --changed-only: fingerprint every dir (sha256 of its sorted "path size mtime" listing, stored per asset in
# the manifest), fetch the release's existing manifest and re-zip/upload only dirs whose fingerprint changed
# or are new. Unchanged assets stay on the release; the manifest and SHA256SUMS are rebuilt for the full set.
# Nothing changed: prints "nothing changed" and uploads nothing. On a tag with no release yet it compares with the newest
# checkpoint instead, so an idle day makes no copy. Needs --publish to compare with a release.
# --publish also runs prune-checkpoints.sh at the end, which keeps at most two checkpoints on GitHub.
# Usage: sandbox/checkpoint.sh [--tag checkpoint-YYYY-MM-DD] [--publish] [--changed-only] [--out DIR]
# Restore: sandbox/restore-checkpoint.sh <tag>. Docs: sandbox/CHECKPOINTS.md
set -euo pipefail

TAG=checkpoint-$(date +%F)   # local date: a late-evening run keeps today's tag
VOLUME=ember3d-restore
export GH_REPO=RONNCC/ronncc-expt-ember-1.1-3d-render
PUBLISH=0
CHANGED_ONLY=0
OUT=
while [ $# -gt 0 ]; do
  case "$1" in
    --tag) TAG=$2; shift ;;
    --publish) PUBLISH=1 ;;
    --changed-only) CHANGED_ONLY=1 ;;
    --out) OUT=$2; shift ;;
    *) echo "unknown arg: $1" >&2; exit 2 ;;
  esac
  shift
done
OUT=${OUT:-${TMPDIR:-/tmp}/ember3d-checkpoint/$TAG}
REPO_SHA=$(git -C "$(dirname "$0")" rev-parse HEAD)
CREATED=$(date -u +%FT%TZ)
HERE=$(cd "$(dirname "$0")" && pwd)
prune() { [ "$PUBLISH" = 0 ] || "$HERE/prune-checkpoints.sh" || echo "prune failed: old checkpoints are left for the next run" >&2; }

docker volume inspect "$VOLUME" >/dev/null
rm -rf "$OUT" && mkdir -p "$OUT"

# per-dir fingerprint: "<dir> <sha256 of sorted 'path size mtime' lines>", non-empty dirs only
# shellcheck disable=SC2016
fp_script='
cd /restore
for d in */; do
  d=${d%/}
  [ -n "$(find "$d" -type f ! -path "film/frames/*" -print -quit)" ] || continue
  echo "$d $(find "$d" -path film/frames -prune -o ! -type d -printf "%p %s %T@\n" | LC_ALL=C sort | sha256sum | cut -d" " -f1)"
done'
FPS=$(docker run --rm -v "$VOLUME":/restore:ro debian:bookworm-slim sh -c "$fp_script")
PRESENT=$(echo "$FPS" | awk '{print "/restore/" $1}' | jq -R . | jq -sc .)

ONLY=
OLD=
if [ "$CHANGED_ONLY" = 1 ]; then
  if gh release download "$TAG" -p CHECKPOINT-MANIFEST.json -O "$OUT/old-manifest.json" 2>/dev/null \
     && jq -e '.assets' "$OUT/old-manifest.json" >/dev/null; then
    OLD=$OUT/old-manifest.json
    while read -r d fp; do
      old=$(jq -r --arg s "/restore/$d" '[.assets[] | select(.source == $s) | .fingerprint // ""] | first // ""' "$OLD")
      [ "$old" = "$fp" ] || ONLY="$ONLY $d"
    done <<EOF2
$FPS
EOF2
    ONLY=${ONLY# }
    removed=$(jq -r --argjson p "$PRESENT" '[.assets[].source] | unique | map(select(. as $s | $p | index($s) | not)) | length' "$OLD")
    if [ -z "$ONLY" ] && [ "$removed" = 0 ]; then
      echo "nothing changed since release $TAG ($(echo "$FPS" | wc -l | tr -d ' ') dirs)"
      rm -rf "$OUT"
      prune
      exit 0
    fi
    echo "changed dirs: ${ONLY:-none} (removed from volume: $removed)"
    BUILD_NONE=0; [ -n "$ONLY" ] || BUILD_NONE=1
  else
    # First run of a day: when the newest checkpoint already holds exactly these dirs, another copy adds nothing.
    last=$(gh release list --limit 100 --json tagName,createdAt \
      -q '[.[] | select(.tagName | test("^checkpoint-[0-9]{4}-[0-9]{2}-[0-9]{2}$"))] | sort_by(.tagName) | last | .tagName // ""' || true)
    now=$(echo "$FPS" | awk '{print "/restore/" $1, $2}' | LC_ALL=C sort -u)
    if [ -n "$last" ] && gh release download "$last" -p CHECKPOINT-MANIFEST.json -O "$OUT/last-manifest.json" 2>/dev/null; then
      held=$(jq -r '.assets[] | "\(.source) \(.fingerprint // "")"' "$OUT/last-manifest.json" 2>/dev/null | LC_ALL=C sort -u || true)
      rm -f "$OUT/last-manifest.json"
      if [ -n "$held" ] && [ "$held" = "$now" ]; then
        echo "nothing changed since release $last: no new checkpoint"
        rm -rf "$OUT"
        prune
        exit 0
      fi
    fi
    echo "no usable manifest on release $TAG: full checkpoint"
  fi
fi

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
  case " $ONLY " in *" $d "*) ;; *) [ -z "$ONLY" ] || continue ;; esac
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
  fp=$(echo "$FPS" | awk -v d="$d" '"'"'$1==d{print $2}'"'"')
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
    assets="$assets,{\"asset\":\"$a\",\"bytes\":$bytes,\"sha256\":\"$sha\",\"source\":\"/restore/$d\",\"files\":$files,\"zip\":\"$zipname\",\"zip_sha256\":\"$zsha\",\"fingerprint\":\"$fp\"}"
    echo "ASSET $a $(du -h "/out/$a" | cut -f1) ($files files from $d)"
  done
done
cd /out
printf "{\"tag\":\"%s\",\"repo_sha\":\"%s\",\"created\":\"%s\",\"volume\":\"ember3d-restore\",\"notes\":[%s],\"assets\":[%s]}\n" \
  "$TAG" "$REPO_SHA" "$CREATED" "${notes#,}" "${assets#,}" > CHECKPOINT-MANIFEST.json
'

if [ "${BUILD_NONE:-0}" = 1 ]; then   # only removed dirs: no zipping, just a new manifest
  echo "{\"tag\":\"$TAG\",\"repo_sha\":\"$REPO_SHA\",\"created\":\"$CREATED\",\"volume\":\"ember3d-restore\",\"notes\":[],\"assets\":[]}" > "$OUT/CHECKPOINT-MANIFEST.json"
else
  docker run --rm --name "checkpoint-$TAG" --cpus 2 --memory 2g \
    -e TAG="$TAG" -e REPO_SHA="$REPO_SHA" -e CREATED="$CREATED" -e ONLY="$ONLY" -e FPS="$FPS" \
    -v "$VOLUME":/restore:ro -v "$OUT":/out \
    debian:bookworm-slim sh -c "$inner"
fi

if [ -n "$OLD" ]; then
  # keep old entries for dirs still in the volume and not rebuilt; add the rebuilt ones
  REBUILT=$(for d in $ONLY; do echo "/restore/$d"; done | jq -R . | jq -sc .)
  jq --slurpfile old "$OLD" --argjson present "$PRESENT" --argjson rebuilt "$REBUILT" '
    def has($a; $x): any($a[]; . == $x);
    $old[0] as $o
    | .assets = ((($o.assets | map(select(has($present; .source) and (has($rebuilt; .source) | not)))) + .assets) | sort_by(.asset))
    | .notes = (if has($rebuilt; "/restore/film") then .notes else ($o.notes // []) end)' \
    "$OUT/CHECKPOINT-MANIFEST.json" > "$OUT/merged.json"
  mv "$OUT/merged.json" "$OUT/CHECKPOINT-MANIFEST.json"
  rm "$OUT/old-manifest.json"
fi
jq -r '.assets | sort_by(.asset)[] | "\(.sha256)  \(.asset)"' "$OUT/CHECKPOINT-MANIFEST.json" > "$OUT/SHA256SUMS"

jq . "$OUT/CHECKPOINT-MANIFEST.json" >/dev/null   # fail on malformed manifest
if [ "$PUBLISH" = 0 ]; then
  echo "built in $OUT; re-run with --publish to upload release $TAG"
  exit 0
fi

notes=$(jq -r '"Checkpoint of Docker volume ember3d-restore (non-git state) at repo \(.repo_sha), \(.created).
Restore: sandbox/restore-checkpoint.sh \(.tag)   (docs: sandbox/CHECKPOINTS.md)
film/frames is not included: it is regenerable with archive/sandbox/restore-all.sh film.

| asset | MB | files | source |
|---|---:|---:|---|
\(.assets | map("| \(.asset) | \(.bytes/1048576*10|floor/10) | \(.files) | \(.source) |") | join("\n"))
\(.notes | map("\nNote: " + .) | join(""))"' "$OUT/CHECKPOINT-MANIFEST.json")

built=$(cd "$OUT" && ls restore-*.zip* 2>/dev/null || true)   # only the rebuilt assets are in $OUT
cd "$OUT"
if gh release view "$TAG" >/dev/null 2>&1; then
  # zips first, then manifest + sums, so a crash leaves the old (still fingerprint-stale) manifest and the next run redoes it
  # shellcheck disable=SC2086
  [ -z "$built" ] || gh release upload "$TAG" $built --clobber
  gh release upload "$TAG" CHECKPOINT-MANIFEST.json SHA256SUMS --clobber
  gh release edit "$TAG" --notes "$notes"
  # drop assets that are no longer in the manifest (dir removed, split pieces shrank)
  keep=$(jq -r '.assets[].asset' CHECKPOINT-MANIFEST.json; echo CHECKPOINT-MANIFEST.json; echo SHA256SUMS)
  for a in $(gh release view "$TAG" --json assets -q '.assets[].name'); do
    echo "$keep" | grep -qxF -- "$a" || gh release delete-asset "$TAG" "$a" --yes
  done
else
  # shellcheck disable=SC2086
  gh release create "$TAG" $built CHECKPOINT-MANIFEST.json SHA256SUMS \
    --prerelease --title "$TAG: ember3d-restore volume checkpoint" --notes "$notes"
fi
gh release view "$TAG" --json assets -q '.assets[] | "\(.name)\t\(.size)"'
prune
