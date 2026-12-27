#!/bin/sh
# Get the scores and contact sheet of the newest render-views run of a branch. Needs only `gh api`.
# Usage: tools/ci/fetch.sh [<branch>] [<out dir>]     (defaults: the current branch, out/ci-fetch/<branch>)
# Exit 0: finished run saved. Exit 3: still going, or no run yet; carry on and ask again later.
set -eu
branch=${1:-$(git rev-parse --abbrev-ref HEAD)}
out=${2:-out/ci-fetch/$branch}
repo=repos/RONNCC/ronncc-expt-ember-1.1-3d-render
run=$(gh api -X GET "$repo/actions/workflows/render-views.yml/runs" -f branch="$branch" -f per_page=1 \
  --jq '.workflow_runs[0] | select(.) | [.id, .status, .conclusion // "-", .head_sha[:7], .html_url] | @tsv')
[ -n "$run" ] || { echo "no run for $branch yet"; exit 3; }
echo "$run"
[ "$(echo "$run" | cut -f2)" = completed ] || exit 3
id=$(echo "$run" | cut -f1)
job=$(gh api "$repo/actions/runs/$id/jobs?per_page=50" --jq '.jobs[] | select(.name == "sheet") | .id')
mkdir -p "$out"
gh api "$repo/actions/jobs/$job/logs" | tr -d '\r' | sed 's/^[^ ]*Z //' > "$out/log.txt"
sed -n '/^SCORES-BEGIN$/,/^SCORES-END$/p' "$out/log.txt" | sed '1d;$d' > "$out/score.txt"
sed -n '/^SHEET-BEGIN$/,/^SHEET-END$/p' "$out/log.txt" | sed '1d;$d' | base64 -d > "$out/generated-and-original_sheet.jpg"
rm "$out/log.txt"
[ -s "$out/score.txt" ] || { echo "the run failed before scoring: see its page"; exit 1; }
cat "$out/score.txt"
echo "$out/generated-and-original_sheet.jpg"
