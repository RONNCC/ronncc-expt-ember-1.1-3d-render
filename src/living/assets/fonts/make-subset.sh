#!/bin/sh
# Rebuild wk-sign.woff2: Noto Sans HK (OFL) pinned to Bold 700 and subset to the glyphs the district signs draw.
# The glyph set is every non-ASCII character in ../district/crossing.js, neon-street.js, facades.js, facade-goods.js and place-*.js plus printable ASCII (Latin foot lines, "63"),
# so it cannot drift from the sign text. Needs fontTools + brotli and the variable Noto Sans HK:
#   docker run --rm -v "$PWD:/work" -w /work ember3d-pil sh -c 'pip install -q fonttools brotli &&
#     node -e "fetch(\"https://github.com/google/fonts/raw/main/ofl/notosanshk/NotoSansHK%5Bwght%5D.ttf\").then(async r=>require(\"fs\").writeFileSync(\"NotoSansHK.ttf\", Buffer.from(await r.arrayBuffer())))" &&
#     sh assets/fonts/make-subset.sh NotoSansHK.ttf assets/fonts/wk-sign.woff2'
# NotoSansCJK-Bold.ttc (the distro package, also OFL) works as SRC too: its HK face is used.
set -e
SRC=${1:?variable Noto Sans HK ttf}
OUT=${2:-wk-sign.woff2}
python3 - "$SRC" "$OUT" "$(dirname "$0")/../../district/crossing.js" "$(dirname "$0")/../../district/neon-street.js" "$(dirname "$0")/../../district/facades.js" "$(dirname "$0")/../../district/facade-goods.js" "$(dirname "$0")"/../../district/place-*.js <<'EOF'
import sys
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools import subset
src, out, *sources = sys.argv[1:]
glyphs = {ch for js in sources for ch in open(js, encoding='utf8').read() if ord(ch) > 0x7f}
glyphs |= {chr(c) for c in range(0x20, 0x7f)}
f = TTFont(src, fontNumber=4) if src.endswith('.ttc') else TTFont(src)
if 'fvar' in f: f = instantiateVariableFont(f, {'wght': 700})
o = subset.Options(); o.flavor = 'woff2'; o.layout_features = ['*']; o.name_IDs = ['*']; o.notdef_outline = True
s = subset.Subsetter(o); s.populate(text=''.join(sorted(glyphs))); s.subset(f)
f.flavor = 'woff2'; f.save(out)
print(out, 'glyphs', len(f.getBestCmap()))
EOF
