#!/usr/bin/env bash
# Periodic checkpoint runner (host, called by launchd; copied to ~/.ember3d/run.sh by install.sh).
# Keeps a clone at ~/.ember3d/repo, skips quietly if Docker or the volume is not there, and runs
# checkpoint.sh for today's tag with --changed-only (first run of a day uploads the full set).
set -uo pipefail
export PATH="/opt/homebrew/bin:/usr/local/bin:$HOME/.orbstack/bin:/usr/bin:/bin:/usr/sbin:/sbin:$PATH"
STATE=$HOME/.ember3d
LOG=$STATE/checkpoint.log
LOCK=$STATE/run.lock
REPO_URL=https://github.com/RONNCC/ronncc-expt-ember-1.1-3d-render
mkdir -p "$STATE"
[ -f "$LOG" ] && [ "$(stat -f %z "$LOG")" -gt 5242880 ] && mv -f "$LOG" "$LOG.1"
exec >>"$LOG" 2>&1
log() { echo "[$(date '+%F %T')] $*"; }

# lockdir (macOS has no flock); a lock whose pid is dead is stale
if ! mkdir "$LOCK" 2>/dev/null; then
  if kill -0 "$(cat "$LOCK/pid" 2>/dev/null)" 2>/dev/null; then log "skip: previous run still active"; exit 0; fi
  log "removing stale lock"; rm -rf "$LOCK"; mkdir "$LOCK" || exit 1
fi
echo $$ > "$LOCK/pid"
trap 'rm -rf "$LOCK"' EXIT

docker info >/dev/null 2>&1 || { log "skip: docker not available"; exit 0; }
docker volume inspect ember3d-restore >/dev/null 2>&1 || { log "skip: volume ember3d-restore missing"; exit 0; }

REPO=$STATE/repo
if [ -d "$REPO/.git" ]; then
  git -C "$REPO" fetch -q origin main && git -C "$REPO" checkout -q main && git -C "$REPO" pull -q --ff-only origin main \
    || log "warn: repo update failed, using existing checkout"
else
  git clone -q "$REPO_URL" "$REPO" || { log "error: clone failed"; exit 1; }
fi

TAG=checkpoint-$(date +%F)
log "start $TAG (repo $(git -C "$REPO" rev-parse --short HEAD))"
"$REPO/sandbox/checkpoint.sh" --tag "$TAG" --publish --changed-only
rc=$?
log "done rc=$rc"
exit $rc
