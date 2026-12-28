#!/bin/sh
# Get the files of the newest render-views (or film, or high-res) run of a branch. Needs only `gh api`.
# Usage: tools/ci/fetch.sh [--film | --high-res] [<branch>] [<out dir>]     (defaults: the current branch, out/ci-fetch/<branch>)
# Exit 0: finished run saved. Exit 3: still going, or no run yet; carry on and ask again later.
set -eu
workflow=render-views; last=sheet
case ${1:-} in --film|--high-res) workflow=${1#--}; last=join; shift ;; esac
branch=${1:-$(git rev-parse --abbrev-ref HEAD)}
out=${2:-out/ci-fetch/$branch}
repo=repos/RONNCC/ronncc-expt-ember-1.1-3d-render
run=$(gh api -X GET "$repo/actions/workflows/$workflow.yml/runs" -f branch="$branch" -f per_page=1 \
  --jq '.workflow_runs[0] | select(.) | [.id, .status, .conclusion // "-", .head_sha[:7], .html_url] | @tsv')
[ -n "$run" ] || { echo "no $workflow run for $branch yet"; exit 3; }
echo "$run"
[ "$(echo "$run" | cut -f2)" = completed ] || exit 3
id=$(echo "$run" | cut -f1)
job=$(gh api "$repo/actions/runs/$id/jobs?per_page=50" --jq ".jobs[] | select(.name == \"$last\") | .id")
mkdir -p "$out"
[ -n "$job" ] && gh api "$repo/actions/jobs/$job/logs" | tr -d '\r' | sed 's/^[^ ]*Z //' > "$out/log.txt"
names=$(sed -n 's/^FILE-BEGIN \([A-Za-z0-9_.-]*\)$/\1/p' "$out/log.txt")
[ -n "$names" ] || { rm "$out/log.txt"; echo "the run has no pictures: see its page"; exit 1; }
for f in $names; do
  sed -n "/^FILE-BEGIN $f\$/,/^FILE-END\$/p" "$out/log.txt" | sed '1d;$d' | base64 -d > "$out/$f"
  case $f in *.txt) cat "$out/$f" ;; *) echo "$out/$f" ;; esac
done
rm "$out/log.txt"
