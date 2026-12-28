#!/bin/sh
# Get the pictures of the newest live-views run (the WebGL view as a visitor sees it) of a branch. Needs only `gh api`.
# Usage: tools/ci/fetch-live.sh [<branch>] [<out dir>]     (defaults: the current branch, out/ci-fetch/<branch>/live)
# Exit 0: saved. Exit 3: still going, or no run yet; ask again later. Exit 1: saved what there is, but the run failed.
set -eu
branch=${1:-$(git rev-parse --abbrev-ref HEAD)}
out=${2:-out/ci-fetch/$branch/live}
repo=repos/RONNCC/ronncc-expt-ember-1.1-3d-render
run=$(gh api -X GET "$repo/actions/workflows/live-views.yml/runs" -f branch="$branch" -f per_page=1 \
  --jq '.workflow_runs[0] | select(.) | [.id, .status, .conclusion // "-", .head_sha[:7], .html_url] | @tsv')
[ -n "$run" ] || { echo "no run for $branch yet"; exit 3; }
echo "$run"
[ "$(echo "$run" | cut -f2)" = completed ] || exit 3
job=$(gh api "$repo/actions/runs/$(echo "$run" | cut -f1)/jobs" --jq '.jobs[0].id')
rm -rf "$out"; mkdir -p "$out"
gh api "$repo/actions/jobs/$job/logs" | tr -d '\r' | sed 's/^[^ ]*Z //' > "$out/log.txt"
grep -q '^LIVE-BEGIN$' "$out/log.txt" || { echo "no pictures: see $out/log.txt"; exit 1; }
sed -n '/^LIVE-BEGIN$/,/^LIVE-END$/p' "$out/log.txt" | sed '1d;$d' | base64 -d | tar -xf - -C "$out"
rm "$out/log.txt"
cat "$out/report.txt"
ls "$out"/*.jpg
[ "$(echo "$run" | cut -f3)" = success ]
