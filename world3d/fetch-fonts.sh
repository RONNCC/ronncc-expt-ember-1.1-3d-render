#!/bin/sh
# Fetch the official Noto Sans CJK OTC fonts (notofonts/noto-cjk release Sans2.004, asset
# 03_NotoSansCJK-OTC.zip) into fonts/ under the names the scene modules load:
# fonts/NotoSansCJK-Regular.ttc and fonts/NotoSansCJK-Bold.ttc (street3d.js, tram3d.js, ext60-c.js).
# Idempotent: skips the download when both files already match the pinned sha256.
# Usage: sh src/world3d/fetch-fonts.sh   (needs curl, unzip, sha256sum or shasum)
set -eu
cd "$(dirname "$0")"
URL=https://github.com/notofonts/noto-cjk/releases/download/Sans2.004/03_NotoSansCJK-OTC.zip
ZIP_SHA=528f4e1b25ff3badb0321b38d015d954c4c0de926c7830ef50e4a1948f6a3eed
REG_SHA=b76b0433203017ca80401b2ee0dd69350349871c4b19d504c34dbdd80541690a
BOLD_SHA=faa5f3656a78b2e2d450d27fe8382c778bc2b6bb5ea29c986664a6a435056ceb

sha() { if command -v sha256sum >/dev/null 2>&1; then sha256sum "$1"; else shasum -a 256 "$1"; fi | cut -d' ' -f1; }
ok() { [ -f "fonts/$1" ] && [ "$(sha "fonts/$1")" = "$2" ]; }

mkdir -p fonts
if ok NotoSansCJK-Regular.ttc "$REG_SHA" && ok NotoSansCJK-Bold.ttc "$BOLD_SHA"; then
  echo "fonts already present"
else
  tmp=$(mktemp -d)
  trap 'rm -rf "$tmp"' EXIT
  curl -fsSL --retry 3 -o "$tmp/otc.zip" "$URL"
  [ "$(sha "$tmp/otc.zip")" = "$ZIP_SHA" ] || { echo "sha256 mismatch: $URL" >&2; exit 1; }
  unzip -o -j -q "$tmp/otc.zip" NotoSansCJK-Regular.ttc NotoSansCJK-Bold.ttc LICENSE -d fonts
fi
for f in "NotoSansCJK-Regular.ttc $REG_SHA" "NotoSansCJK-Bold.ttc $BOLD_SHA"; do
  set -- $f
  ok "$1" "$2" || { echo "sha256 mismatch: fonts/$1" >&2; exit 1; }
  echo "$2  fonts/$1"
done
