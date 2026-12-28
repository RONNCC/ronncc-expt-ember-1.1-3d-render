#!/bin/sh
# Start the film workflow on GitHub, without making a branch. Needs only `gh api`.
# Usage: tools/ci/film.sh <shot> [<branch>]     (default branch: main)
#   <shot>  harbour, crossing, map, tram or film, or for example tram@590-592 for a few frames
# Prints the run id for tools/ci/fetch.sh --film <run id> [<out dir>]
set -eu
repo=repos/RONNCC/ronncc-expt-ember-1.1-3d-render; shot=$1; branch=${2:-main}
runs() { gh api -X GET "$repo/actions/workflows/film.yml/runs" -f event=workflow_dispatch -f branch="$branch" -f per_page=1 --jq '.workflow_runs[0].id // 0'; }
python3 "$(dirname "$0")/film-plan.py" "$shot" > /dev/null
before=$(runs)
gh api -X POST "$repo/actions/workflows/film.yml/dispatches" -f ref="$branch" -f "inputs[shot]=$shot" > /dev/null
for i in 1 2 3 4 5 6 7 8 9 10; do
  sleep 3; id=$(runs)
  if [ "$id" != "$before" ]; then echo "$id"; exit 0; fi
done
echo "started, but its run does not show yet" >&2; exit 3
