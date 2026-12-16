#!/bin/sh
# Publish site/dist to the deploy-only `gh-pages` branch and wait for GitHub Pages to serve it.
# Usage (after sh site/build.sh): sh site/deploy.sh   — needs git push rights and an authenticated `gh`.
set -eu
REPO=$(cd "$(dirname "$0")/.." && pwd)
R=RONNCC/ronncc-expt-ember-1.1-3d-render
DIST=$REPO/site/dist
WT=$(mktemp -d)/gh-pages
[ -f "$DIST/build.json" ] || { echo "no $DIST/build.json: run sh site/build.sh first" >&2; exit 1; }
cleanup() { git -C "$REPO" worktree remove --force "$WT" 2>/dev/null || true; }
trap cleanup EXIT

# Orphan branch on first deploy, normal fast-forward commits after (main is never touched).
if git -C "$REPO" fetch -q origin gh-pages 2>/dev/null; then
  git -C "$REPO" worktree add -q -B gh-pages "$WT" FETCH_HEAD
else
  git -C "$REPO" worktree add -q --detach "$WT"
  git -C "$WT" checkout -q --orphan gh-pages
  git -C "$WT" rm -rq --cached . && git -C "$WT" clean -fdxq
fi
# Replace the whole tree (no rsync quick-check: same-size files with fresh checkout mtimes were being skipped).
find "$WT" -mindepth 1 -maxdepth 1 ! -name .git -exec rm -rf {} +
cp -R "$DIST/." "$WT/"
git -C "$WT" add -A -f
SRC=$(jq -r .commit "$DIST/build.json")
if git -C "$WT" diff --cached --quiet 2>/dev/null && git -C "$WT" rev-parse -q --verify HEAD >/dev/null; then
  echo "gh-pages already matches dist"
else
  git -C "$WT" commit -qm "pages: build of main ${SRC%"${SRC#???????}"}"
  git -C "$WT" push -q origin gh-pages
fi
SHA=$(git -C "$WT" rev-parse HEAD)
echo "gh-pages $SHA (source $SRC)"

# Enable Pages from gh-pages / once; later pushes rebuild automatically.
# (Pushing gh-pages can auto-enable Pages, so a 409 from the POST is fine as long as the GET then works.)
gh api "repos/$R/pages" >/dev/null 2>&1 || gh api -X POST "repos/$R/pages" -f 'source[branch]=gh-pages' -f 'source[path]=/' >/dev/null 2>&1 \
  || gh api "repos/$R/pages" >/dev/null

# The account has a custom domain, so ronncc.github.io/<repo>/ redirects; ask Pages for the real URL.
URL=$(gh api "repos/$R/pages" --jq .html_url | sed "s#^http:#https:#")

# Bounded wait (10 min) for the Pages build of this commit, then for the CDN to serve it.
i=0
until [ "$(gh api "repos/$R/pages/builds/latest" --jq 'select(.commit=="'"$SHA"'") | .status' 2>/dev/null)" = built ]; do
  i=$((i + 1)); [ $i -le 60 ] || { echo "pages build not done after 10 min" >&2; gh api "repos/$R/pages/builds/latest" >&2; exit 1; }
  sleep 10
done
i=0
until [ "$(curl -fsSL "${URL}build.json?$SHA" 2>/dev/null | jq -r .commit 2>/dev/null)" = "$SRC" ]; do
  i=$((i + 1)); [ $i -le 30 ] || { echo "$URL not serving $SRC after 5 min" >&2; exit 1; }
  sleep 10
done
echo "live: $URL ($(curl -sL -o /dev/null -w '%{http_code}' "$URL"))"
