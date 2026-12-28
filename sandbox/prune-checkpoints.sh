#!/usr/bin/env bash
# Keep at most two checkpoint-YYYY-MM-DD releases: the newest complete one, whatever its age, and the oldest
# complete one from the last 3 days. On most days that is one from a day ago and one from up to three days ago.
# Complete: every file its manifest names is uploaded with the same sha256, and SHA256SUMS is there.
# Deletes only checkpoint-YYYY-MM-DD releases older than the newest complete one. It deletes nothing when none is
# complete, when GitHub does not answer, when the newest is dated after today, or when more than 5 would go.
# The first time it finds something to delete on a computer it only lists it, and notes that in
# ~/.ember3d/prune-listed. Later runs delete. Remove that file to have it list first again.
# checkpoint.sh --publish runs it at the end. Test: sandbox/test-prune-checkpoints.sh
# Usage: sandbox/prune-checkpoints.sh [--dry-run]
set -euo pipefail

export GH_REPO=RONNCC/ronncc-expt-ember-1.1-3d-render
DRY=0
[ "${1:-}" != --dry-run ] || DRY=1
LISTED=$HOME/.ember3d/prune-listed
MAX=5
today=$(date +%F)
cutoff=$(date -v-3d +%F 2>/dev/null || date -d '3 days ago' +%F)   # BSD date, then GNU
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

gh api "repos/$GH_REPO/releases?per_page=100" > "$tmp/releases.json"
tags=$(jq -r '.[].tag_name | select(test("^checkpoint-[0-9]{4}-[0-9]{2}-[0-9]{2}$"))' "$tmp/releases.json" | LC_ALL=C sort -r)

complete() {   # tag
  id=$(jq -r --arg t "$1" '.[] | select(.tag_name == $t) | .assets[] | select(.name == "CHECKPOINT-MANIFEST.json") | .id' "$tmp/releases.json")
  [ -n "$id" ] || return 1
  gh api -H 'Accept: application/octet-stream' "repos/$GH_REPO/releases/assets/$id" > "$tmp/manifest.json" 2>/dev/null || return 1
  jq -e --arg t "$1" --slurpfile m "$tmp/manifest.json" '
    (.[] | select(.tag_name == $t) | .assets | map(select(.state == "uploaded")) | map({key: .name, value: .digest}) | from_entries) as $up
    | ($m[0].assets | length) > 0 and ($up | has("SHA256SUMS"))
      and all($m[0].assets[]; $up[.asset] == "sha256:" + .sha256)' "$tmp/releases.json" >/dev/null 2>&1
}

newest=
second=
for t in $tags; do   # newest first
  if [ -z "$newest" ]; then
    ! complete "$t" || newest=$t
  elif [[ ! ${t#checkpoint-} < $cutoff ]] && complete "$t"; then
    second=$t   # ends on the oldest one that is recent enough
  fi
done
if [ -z "$newest" ]; then
  echo "prune: no complete checkpoint found, nothing deleted"
  exit 0
fi
if [[ $newest > checkpoint-$today ]]; then
  echo "prune: $newest is dated after today ($today), nothing deleted"
  exit 0
fi
echo "prune: keeping $newest${second:+ and $second}"

old=()
for t in $tags; do
  if [[ $t < $newest ]] && [ "$t" != "$second" ]; then old+=("$t"); fi
done
[ ${#old[@]} -gt 0 ] || exit 0
if [ "$DRY" = 1 ]; then
  printf 'prune: would delete %s\n' "${old[@]}"
elif [ ${#old[@]} -gt $MAX ]; then
  echo "prune: ${#old[@]} would go, more than the $MAX expected at most, nothing deleted: ${old[*]}"
elif [ ! -e "$LISTED" ]; then
  mkdir -p "$(dirname "$LISTED")"
  printf 'prune: first time here, only listing: %s\n' "${old[@]}" | tee "$LISTED"
else
  for t in "${old[@]}"; do
    gh release delete "$t" --cleanup-tag --yes
    echo "prune: deleted $t"
  done
fi
