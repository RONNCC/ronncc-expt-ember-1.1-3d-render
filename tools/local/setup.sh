#!/bin/sh
# One-time setup of the fast local loop (Linux, no Docker, no browser): Blender 4.3 as a Python module, and a node canvas.
set -eu
cd "$(dirname "$0")/../.."
C=${EMBER_LOCAL:-$HOME/.cache/ember-local}
mkdir -p "$C/node"
[ -x "$C/py/bin/python" ] || uv venv -q -p 3.11 "$C/py"
uv pip install -q -p "$C/py/bin/python" bpy==4.3.0 numpy==1.26.4 pillow
[ -d "$C/node/node_modules/@napi-rs/canvas" ] || npm install --prefix "$C/node" --no-audit --no-fund --no-save @napi-rs/canvas
[ -d src/living/node_modules ] || (cd src/living && npm install --no-audit --no-fund --no-package-lock)
