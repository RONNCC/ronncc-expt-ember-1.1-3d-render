#!/bin/sh
# Start the film workflow on GitHub, without making a branch. Needs only `gh api`.
# Usage: tools/ci/film.sh <shot> [<branch> [<size>]]     (defaults: main, 1920x960)
#   <shot>  harbour, crossing, map, tram, film or street, or for example tram@590-592 for a few frames
#   <size>  640x320 for a quick look at how things move; never for the finished film
# Prints the run id for tools/ci/fetch.sh --film <run id> [<out dir>]
set -eu
repo=repos/RONNCC/ronncc-expt-ember-1.1-3d-render; shot=$1; branch=${2:-main}; size=${3:-1920x960}
runs() { gh api -X GET "$repo/actions/workflows/film.yml/runs" -f event=workflow_dispatch -f branch="$branch" -f per_page=1 --jq '.workflow_runs[0].id // 0'; }
python3 "$(dirname "$0")/film-plan.py" "$shot" > /dev/null
# GitHub keeps one waiting run only: a second one silently cancels the first, which may be somebody else's.
waiting=$(gh api -X GET "$repo/actions/workflows/film.yml/runs" -f per_page=10 --jq '[.workflow_runs[] | select(.status == "pending" or .status == "queued")][0] | select(.) | "\(.id) \(.display_title)"')
[ -z "$waiting" ] || { echo "not started: $waiting is waiting, and would be lost" >&2; exit 4; }
before=$(runs)
gh api -X POST "$repo/actions/workflows/film.yml/dispatches" -f ref="$branch" -f "inputs[shot]=$shot" -f "inputs[size]=$size" > /dev/null
for i in 1 2 3 4 5 6 7 8 9 10; do
  sleep 3; id=$(runs)
  if [ "$id" != "$before" ]; then echo "$id"; exit 0; fi
done
echo "started, but its run does not show yet" >&2; exit 3
