"""Label the pictures of live-views.mjs and join them into one contact sheet, a row per view, 1/3 s between the columns.

  live-sheet.py <dir with <view>_f<frame>.png> <out dir>

Writes generated_live_<view>_f<frame>.jpg (full size, for looking at the rain) and generated_live_sheet.jpg."""
import os
import re
import sys

from PIL import Image

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from label import draw_label  # noqa: E402

ORDER = ['harbour', 'crossing', 'map', 'tram', 'walk', 'lamp', 'tramside']
W, H = 640, 320


def main(src, out):
    os.makedirs(out, exist_ok=True)
    rows = {}
    for m in sorted(filter(None, (re.fullmatch(r'(\w+)_f(\d+)\.png', n) for n in os.listdir(src))), key=lambda m: m[0]):
        im = Image.open(os.path.join(src, m[0])).convert('RGB')
        small = im.resize((W, H), Image.LANCZOS)
        for i in (im, small):
            draw_label(i, (0, 0, *i.size), 'generated', f'live {m[1]} f{int(m[2])}')
        im.save(os.path.join(out, f'generated_live_{m[1]}_f{m[2]}.jpg'), quality=90)
        rows.setdefault(m[1], []).append(small)
    names = sorted(rows, key=lambda v: (ORDER.index(v) if v in ORDER else len(ORDER), v))
    sheet = Image.new('RGB', (W * 2, H * max(1, len(names))), (40, 40, 40))
    for y, v in enumerate(names):
        for x, im in enumerate(rows[v]):
            sheet.paste(im, (x * W, y * H))
    sheet.save(os.path.join(out, 'generated_live_sheet.jpg'), quality=88)


main(*sys.argv[1:3])
