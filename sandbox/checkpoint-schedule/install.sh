#!/usr/bin/env bash
# Install (default) or remove (--uninstall) the launchd job that runs a checkpoint every 45 min.
set -euo pipefail
LABEL=com.rghose.ember3d-checkpoint
HERE=$(cd "$(dirname "$0")" && pwd)
DEST=$HOME/Library/LaunchAgents/$LABEL.plist
DOMAIN=gui/$(id -u)

launchctl bootout "$DOMAIN/$LABEL" 2>/dev/null || true   # not loaded is fine
if [ "${1:-}" = --uninstall ]; then
  rm -f "$DEST"
  echo "uninstalled $LABEL (logs and ~/.ember3d kept)"
  exit 0
fi

mkdir -p "$HOME/.ember3d" "$HOME/Library/LaunchAgents"
install -m 755 "$HERE/run.sh" "$HOME/.ember3d/run.sh"
sed "s|__HOME__|$HOME|g" "$HERE/$LABEL.plist" > "$DEST"
plutil -lint "$DEST" >/dev/null
launchctl bootstrap "$DOMAIN" "$DEST"
launchctl kickstart "$DOMAIN/$LABEL"
echo "installed $LABEL: runs now, then every 45 min. Log: ~/.ember3d/checkpoint.log"
