#!/bin/sh
# Print files into the job log, where tools/ci/fetch.sh finds them: artifacts live on a host that some helpers cannot reach.
set -eu
for f in "$@"; do echo "FILE-BEGIN $(basename "$f")"; base64 -w 4000 "$f"; echo "FILE-END"; done
