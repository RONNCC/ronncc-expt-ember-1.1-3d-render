#!/bin/sh
# Get the videos of the newest film run of a branch. Needs only `gh api`.
# Usage: tools/ci/fetch-film.sh <branch> [<out dir>]     (default: out/ci-fetch/<branch>)
# Exit 0: videos saved. Exit 3: still going, or no run yet.
set -eu
branch=$1
out=${2:-out/ci-fetch/$branch}
repo=repos/RONNCC/ronncc-expt-ember-1.1-3d-render
run=$(gh api -X GET "$repo/actions/workflows/film.yml/runs" -f branch="$branch" -f per_page=1 \
  --jq '.workflow_runs[0] | select(.) | [.id, .status, .conclusion // "-", .head_sha[:7], .html_url] | @tsv')
[ -n "$run" ] || { echo "no film run for $branch yet"; exit 3; }
echo "$run"
[ "$(echo "$run" | cut -f2)" = completed ] || exit 3
[ "$(echo "$run" | cut -f3)" = success ] || exit 1
id=$(echo "$run" | cut -f1)
job=$(gh api "$repo/actions/runs/$id/jobs?per_page=50" --jq '.jobs[] | select(.name == "join") | .id')
mkdir -p "$out"
gh api "$repo/actions/jobs/$job/logs" | tr -d '\r' | sed 's/^[^ ]*Z //' > "$out/log.txt"
for f in $(sed -n 's/^FILE-BEGIN \([A-Za-z0-9_.-]*\)$/\1/p' "$out/log.txt"); do
  sed -n "/^FILE-BEGIN $f\$/,/^FILE-END\$/p" "$out/log.txt" | sed '1d;$d' | base64 -d > "$out/$f"
  echo "$out/$f"
done
rm "$out/log.txt"
