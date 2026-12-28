#!/bin/sh
# Save the pictures of the newest walk-look run of a branch. Needs only `gh api` and python3.
# Usage: tools/walk/look.sh [<branch>] [<out dir>]     (defaults: the current branch, out/walk-look/<branch>)
# Exit 0: saved. Exit 3: still going, or no run yet; carry on and ask again later.
set -eu
branch=${1:-$(git rev-parse --abbrev-ref HEAD)}; out=${2:-out/walk-look/$branch}
repo=repos/RONNCC/ronncc-expt-ember-1.1-3d-render
# RUN=<id> takes that run instead of the newest one, as soon as any of its pictures are there.
if [ -n "${RUN:-}" ]; then run="$RUN	completed"; else run=$(gh api -X GET "$repo/actions/workflows/walk-look.yml/runs" -f branch="$branch" -f per_page=1 \
  --jq '.workflow_runs[0] | select(.) | [.id, .status, .conclusion // "-", .head_sha[:7]] | @tsv'); fi
[ -n "$run" ] || { echo "no run for $branch yet"; exit 3; }
echo "$run"
[ "$(echo "$run" | cut -f2)" = completed ] || exit 3
rm -rf "./$out"; mkdir -p "$out"
gh api "$repo/actions/runs/$(echo "$run" | cut -f1)/jobs?per_page=50" --jq '.jobs[] | select(.name | test("^(look|frame)")) | [.id, .name] | @tsv' |
while read -r id name; do
  n=$(echo "$name" | sed 's/.*(\(.*\)).*/\1/')
  gh api "$repo/actions/jobs/$id/logs" | tr -d '\r' | sed 's/^[^ ]*Z //' > "$out/$n.log"
  python3 -I - "$out" "$n" <<'P'
import base64, os, re, sys
out, n = sys.argv[1:]; p = f'{out}/{n}.log'; keep = []; name = None; buf = []
for line in open(p, errors='replace'):
    line = line.rstrip('\n')
    if line.startswith('IMG-BEGIN '): name, buf = re.sub(r'[^\w.-]', '', line[10:]), []
    elif line == 'IMG-END' and name: open(f'{out}/{n}-{name}', 'wb').write(base64.b64decode(''.join(buf))); name = None
    elif name: buf.append(line)
    else: keep.append(line)
open(p, 'w').write('\n'.join(keep))
P
  grep -E '^(ok|FAIL)|draws|PAGE|Error|PROBLEMS|ready in|processor|MB$|ms a frame|programs' "$out/$n.log" | head -30 || true
done
ls "$out"
