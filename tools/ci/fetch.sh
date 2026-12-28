#!/bin/sh
# Get the files of the newest render-views run of a branch, or of a film run. Needs only `gh api`.
# Usage: tools/ci/fetch.sh [<branch>] [<out dir>]        (defaults: the current branch, out/ci-fetch/<branch>)
#        tools/ci/fetch.sh --film <run id> [<out dir>]   (the id that tools/ci/film.sh printed)
# Exit 0: finished run saved. Exit 3: still going, or no run yet; carry on and ask again later.
set -eu
last=sheet
if [ "${1:-}" = --film ]; then film=$2; last=join; shift; fi
branch=${1:-$(git rev-parse --abbrev-ref HEAD)}
out=${2:-out/ci-fetch/$branch}
repo=repos/RONNCC/ronncc-expt-ember-1.1-3d-render
row='[.id, .status, .conclusion // "-", .head_sha[:7], .html_url] | @tsv'
if [ -n "${film:-}" ]; then
  run=$(gh api "$repo/actions/runs/$film" --jq "$row")
else
  run=$(gh api -X GET "$repo/actions/workflows/render-views.yml/runs" -f branch="$branch" -f per_page=10 --jq "[.workflow_runs[] | select(.conclusion != \"skipped\" and .conclusion != \"cancelled\")][0] | select(.) | $row")
fi
[ -n "$run" ] || { echo "no render-views run for $branch yet"; exit 3; }
echo "$run"
[ "$(echo "$run" | cut -f2)" = completed ] || exit 3
id=$(echo "$run" | cut -f1)
job=$(gh api "$repo/actions/runs/$id/jobs?per_page=100" --jq ".jobs[] | select(.name == \"$last\") | .id")
mkdir -p "$out"
[ -n "$job" ] && gh api "$repo/actions/jobs/$job/logs" | tr -d '\r' | sed 's/^[^ ]*Z //' > "$out/log.txt"
names=$(sed -n 's/^FILE-BEGIN \([A-Za-z0-9_.-]*\)$/\1/p' "$out/log.txt")
[ -n "$names" ] || { rm "$out/log.txt"; echo "the run has no pictures: see its page"; exit 1; }
for f in $names; do
  sed -n "/^FILE-BEGIN $f\$/,/^FILE-END\$/p" "$out/log.txt" | sed '1d;$d' | base64 -d > "$out/$f"
  case $f in *.txt) cat "$out/$f" ;; *) echo "$out/$f" ;; esac
done
rm "$out/log.txt"
