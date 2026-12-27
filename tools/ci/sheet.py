"""Label the stills of one CI run and join them into one contact sheet.

  sheet.py <dir with <view>_f<frame>.png> <out dir>      (run from the repo root, after scoring)

Writes generated_<view>_f<frame>.png, original_<view>_f<frame>.png for the opening shots, and
generated-and-original_sheet.jpg: one row per opening shot, then the free cameras (generated only)."""
import os
import re
import subprocess
import sys

from PIL import Image

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from label import draw_label  # noqa: E402

REF = 'reference/original-gold-video.mp4'
SHOTS = {'harbour': 90, 'crossing': 290, 'map': 480, 'tram': 592}  # check frames, as in tools/climb.sh
W, H = 480, 240


def original(frame):
    raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', REF, '-vf', f'select=eq(n\\,{frame}),scale={W}:{H}', '-frames:v', '1',
                          '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], capture_output=True, check=True).stdout
    return Image.frombytes('RGB', (W, H), raw)


def main(src, out):
    os.makedirs(out, exist_ok=True)
    found = sorted((m[1], int(m[2])) for m in (re.fullmatch(r'(\w+)_f(\d+)\.png', n) for n in os.listdir(src)) if m)

    def cell(kind, view, frame):
        im = original(frame) if kind == 'original' else Image.open(os.path.join(src, f'{view}_f{frame:04d}.png')).convert('RGB')
        note = f'{view} f{frame}' + (' (scored)' if kind == 'generated' and SHOTS.get(view) == frame else '')
        draw_label(im, (0, 0, *im.size), kind, note)
        im.save(os.path.join(out, f'{kind}_{view}_f{frame:04d}.png'))
        return im.resize((W, H))

    rows = []
    for view, check in SHOTS.items():
        frames = sorted((f for v, f in found if v == view), key=lambda f: (f != check, f))
        rows.append([cell(kind, view, f) for f in frames for kind in ('generated', 'original')])
    free = [cell('generated', v, f) for v, f in found if v not in SHOTS]
    rows += [free[i:i + 4] for i in range(0, len(free), 4)]
    rows = [r for r in rows if r]
    sheet = Image.new('RGB', (W * max(map(len, rows)), H * len(rows)), (40, 40, 40))
    for y, row in enumerate(rows):
        for x, im in enumerate(row):
            sheet.paste(im, (x * W, y * H))
    sheet.save(os.path.join(out, 'generated-and-original_sheet.jpg'), quality=85)


main(*sys.argv[1:3])
