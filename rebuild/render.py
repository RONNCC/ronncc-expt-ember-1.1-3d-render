#!/usr/bin/env python3
"""Render the rebuild of the reference film. Usage: render.py --out film.mp4 [--stills 15,180 --stilldir d]."""
import argparse
import os
import subprocess
import sys
from multiprocessing import Pool

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import W, H, FPS  # noqa: E402
from shot_a_harbour import Harbour  # noqa: E402
from shot_b_umbrellas import Umbrellas  # noqa: E402
from shot_c_map import Map  # noqa: E402
from shot_d_street import Street  # noqa: E402

SHOTS = [Harbour, Umbrellas, Map, Street]
_built = {}


def locate(f):
    start = 0
    for cls in SHOTS:
        if f < start + cls.frames:
            return cls, f - start
        start += cls.frames
    raise ValueError(f)


def total():
    return sum(c.frames for c in SHOTS)


def finish(arr, f):
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    r2 = ((x - W / 2) / (W / 2)) ** 2 + ((y - H / 2) / (H / 2)) ** 2
    arr = arr * (1 - 0.16 * np.clip(r2 - 0.35, 0, 1.4))[..., None]
    grain = np.random.default_rng(f).normal(0, 1.7, (H, W)).astype(np.float32)
    return np.clip(arr + grain[..., None], 0, 255).astype(np.uint8)


# per-shot colour grade (gain, offset per channel), fitted to the reference's tone levels
GRADE = {Harbour: ((0.872, 0.878, 0.844), (8.5, 11.0, 14.9)), Umbrellas: ((1.0, 1.0, 1.0), (-1.0, 2.0, 3.5)),
         Map: ((1.019, 0.945, 0.932), (9.0, 14.4, 14.7)), Street: ((1.034, 0.948, 0.962), (2.5, 5.3, 2.0))}


def frame(f):
    cls, local = locate(f)
    if cls not in _built:
        _built[cls] = cls()
    gain, off = GRADE[cls]
    out = finish(_built[cls].frame(local), f) * np.array(gain, np.float32) + np.array(off, np.float32)
    return np.clip(out + 0.5, 0, 255).astype(np.uint8)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', default='film.mp4')
    ap.add_argument('--stills')
    ap.add_argument('--stilldir', default='.')
    ap.add_argument('--jobs', type=int, default=os.cpu_count())
    a = ap.parse_args()
    if a.stills:
        os.makedirs(a.stilldir, exist_ok=True)
        for f in map(int, a.stills.split(',')):
            Image.fromarray(frame(f)).save(os.path.join(a.stilldir, f'f{f:04d}.png'))
        return
    ff = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}',
                           '-r', str(FPS), '-i', '-', '-c:v', 'libx264', '-crf', '18', '-preset', 'medium',
                           '-pix_fmt', 'yuv420p', '-movflags', '+faststart', a.out], stdin=subprocess.PIPE)
    for cls in SHOTS:                      # build once; forked workers share the static art
        _built[cls] = cls()
    with Pool(a.jobs) as pool:
        for arr in pool.imap(frame, range(total()), chunksize=4):
            ff.stdin.write(arr.tobytes())
    ff.stdin.close()
    if ff.wait():
        raise SystemExit('ffmpeg failed')


if __name__ == '__main__':
    main()
