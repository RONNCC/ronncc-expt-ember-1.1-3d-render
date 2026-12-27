#!/usr/bin/env python3
"""Render the rebuild of the reference film. Usage: render.py --out film.mp4 [--stills 15,180 --stilldir d]."""
import argparse
import os
import subprocess
import sys
import tempfile
from multiprocessing import Pool

import numpy as np
from PIL import Image, ImageFilter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import W, H, FPS  # noqa: E402
from shot_a_harbour import Harbour  # noqa: E402
from shot_b_umbrellas import Umbrellas  # noqa: E402
from shot_c_map import Map  # noqa: E402
from shot_d_street import Street  # noqa: E402
import sound  # noqa: E402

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
GRADE = {Harbour: ((0.872, 0.878, 0.844), (8.5, 11.0, 14.9)), Umbrellas: ((1.0, 1.0, 1.0), (11.0, 12.5, 13.0)),
         Map: ((1.019, 0.945, 0.932), (9.0, 14.4, 14.7)), Street: ((1.034, 0.948, 0.962), (5.5, 9.3, 6.0))}


# smooth lighting correction per shot: 13 numbers each (cubic across the frame plus a drift in time), least-squares
# fitted so that soft brightness falls where it does in the reference
LIGHT = {Harbour: (-0.079, -0.066, -0.289, 0.071, 0.092, 0.162, 0.081, -0.035, -0.198, 0.420, 0.008, -0.024, 0.017),
         Umbrellas: (-0.184, 0.040, -0.166, 0.057, 0.026, 0.187, 0.135, -0.108, -0.357, 0.171, -0.020, -0.169, 0.093),
         Map: (0.001, 0.192, 0.070, -0.126, 0.099, 0.055, -0.108, 0.190, -0.098, -0.199, 0.062, -0.140, -0.014),
         Street: (-0.225, 0.144, 0.078, 0.340, -0.105, 0.070, -0.109, -0.225, -0.293, -0.163, -0.001, 0.039, -0.005)}


def lighting(cls, local):
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    x, y = (xx + 0.5) / (W / 2) - 1, (yy + 0.5) / (H / 2) - 1
    t = local / max(1, cls.frames - 1) * 2 - 1
    c = LIGHT[cls]
    gain = (1 + c[0] + x * (c[1] + c[11] * t) + y * (c[2] + c[12] * t) + c[3] * x * x + c[4] * x * y + c[5] * y * y
            + c[6] * x ** 3 + c[7] * x * x * y + c[8] * x * y * y + c[9] * y ** 3 + c[10] * t)
    return np.clip(gain, 0.65, 1.4)[..., None]


# second, finer pass of the same kind: 20 numbers per shot for the lighting left over after the first
FINE = {
    Harbour: (-0.003, -0.028, -0.025, 0.266, -0.012, -0.467, -0.322, -0.055, 1.15, -0.015,
              -0.003, -0.002, 0.034, 0.009, 0.019, -0.015, 0.053, 0.006, -0.03, -0.638),
    Umbrellas: (0.011, -0.167, -0.052, -0.16, -0.019, -0.219, 0.075, 0.175, 0.034, -0.007,
                0.058, -0.009, 0.154, -0.113, -0.167, -0.046, 0.474, 0.198, -0.004, 0.13),
    Map: (0.029, -0.022, -0.003, -0.305, 0.015, 0.09, 0.227, 0.427, -0.57, 0.109,
          0.029, -0.004, -0.347, 0.184, -0.076, 0.025, 0.002, 0.021, 0.011, 0.398),
    Street: (0.047, 0.067, -0.108, -0.298, 0.108, -0.371, 0.254, 0.556, -0.051, -0.027,
             -0.023, -0.008, 0.119, 0.054, 0.019, 0.023, -0.042, -0.02, 0.167, 0.416)}


def fine_lighting(cls, local):
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    x, y = (xx + 0.5) / (W / 2) - 1, (yy + 0.5) / (H / 2) - 1
    t = local / max(1, cls.frames - 1) * 2 - 1
    o = np.ones_like(x)
    basis = (o, x, y, x * x, x * y, y * y, x ** 4, x * x * y * y, y ** 4, t * o, t * x, t * y, t * x * x, t * x * y,
             t * y * y, t * t * o, t * t * x, t * t * y, y ** 5, y ** 6)
    return np.clip(1 + sum(k * b for k, b in zip(FINE[cls], basis)), 0.7, 1.35)[..., None]


# The reference is soft: haze, halation and a gentle lens. Each shot keeps only part of its fine (under 1 px),
# middle (1-2.5 px) and broad (2.5-6 px) detail; rows of (y, fine, middle, broad) let distance soften more.
SOFT = {Harbour: ([(0, .25, .34, .52), (180, .28, .38, .58), (230, .52, .62, .92), (415, .55, .66, .95), (460, .72, .88, 1.0)], .45),
        Umbrellas: ([(0, .36, .9, 1.25)], .28),
        Map: ([(0, .36, .84, .98)], .12),
        Street: ([(0, .9, 1.02, 1.08), (370, .9, 1.02, 1.08), (440, .52, .66, .96)], .6)}


def lens(cls, arr):
    rows, halo = SOFT[cls]
    ys = np.arange(H)
    gains = [np.interp(ys, [r[0] for r in rows], [r[i] for r in rows]).astype(np.float32)[:, None, None] for i in (1, 2, 3)]
    im = Image.fromarray(arr)
    levels = [arr.astype(np.float32)] + [np.asarray(im.filter(ImageFilter.GaussianBlur(s)), np.float32) for s in (1, 2.5, 6)]
    out = levels[3] + sum(g * (levels[i] - levels[i + 1]) for i, g in enumerate(gains))
    bright = Image.fromarray(np.clip((out - 125) * 1.6, 0, 255).astype(np.uint8)).resize((W // 4, H // 4), Image.BOX)
    glow = sum(np.asarray(bright.filter(ImageFilter.GaussianBlur(r)).resize((W, H), Image.BILINEAR), np.float32) * k
               for r, k in ((2, 0.55), (8, 0.55)))
    out += glow * halo * (1 - np.clip(out, 0, 255) / 255)
    return np.clip(out + 0.5, 0, 255).astype(np.uint8)


def frame(f):
    cls, local = locate(f)
    if cls not in _built:
        _built[cls] = cls()
    gain, off = GRADE[cls]
    out = finish(_built[cls].frame(local), f) * np.array(gain, np.float32) + np.array(off, np.float32)
    out = out * lighting(cls, local) * fine_lighting(cls, local)
    return lens(cls, np.clip(out + 0.5, 0, 255).astype(np.uint8))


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
    wav = os.path.join(tempfile.mkdtemp(), 'sound.wav')
    sound.write(wav)
    ff = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}',
                           '-r', str(FPS), '-i', '-', '-i', wav, '-c:a', 'aac', '-b:a', '160k', '-shortest', '-c:v', 'libx264', '-crf', '18', '-preset', 'medium',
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
