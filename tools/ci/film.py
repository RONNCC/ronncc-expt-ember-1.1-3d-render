"""Join the frames of one film run: film.py <dir with <view>_f<frame>.png> <out dir> [<a>-<b> [<name>]]
(run from the repo root; <a>-<b> is a part of the film, by default all of it, 0-599)

Writes, with the sound of tools/sound/sound.py and a label in the corner:
  <name>_generated.mp4                       the film, in the size of its frames
  <name>_original-top_generated-bottom.mp4   the original above it, each 1280x640"""
import os
import re
import subprocess
import sys
import tempfile

from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
REF, FPS = 'reference/original-gold-video.mp4', 30
# Exposure over the tram shot (frames 585-599), measured against the original: ours started dim and ended a little bright, the film holds steady.
TRAM_GAIN = ((585, 1.15), (589, 1.065), (595, 1.0), (599, 0.96))
# The tram's window frames and the shadowed street fell to black where the film's stay a dim blue-green. Levels added to black (r, g, b), nothing from TOE up.
TRAM_LIFT, TOE = (10, 15, 19), 40


def exposed(frame, src, dst):
    """The frame's picture at dst: linked as it is, or with the shot's exposure (white stays white) and lifted darks."""
    if not TRAM_GAIN[0][0] <= frame <= TRAM_GAIN[-1][0]:
        os.symlink(src, dst)
        return
    for (a, x), (b, y) in zip(TRAM_GAIN, TRAM_GAIN[1:]):
        if a <= frame <= b:
            g = x + (y - x) * (frame - a) / (b - a)
    lit = [min(255, round(v * g / (1 + max(0, g - 1) * v / 255))) for v in range(256)]
    Image.open(src).convert('RGB').point([round(v + c * max(0, 1 - v / TOE) ** 2) for c in TRAM_LIFT for v in lit]).save(dst)


def ffmpeg(*args):
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', *args], check=True)


def label(*args):
    subprocess.run([sys.executable, os.path.join(ROOT, 'tools', 'label.py'), *args], check=True)


def main(src, out, part='0-599', name='opening20'):
    first, last = map(int, part.split('-'))
    n = last - first + 1
    found = {int(m[1]): p for p in os.listdir(src) if (m := re.fullmatch(r'\w+_f(\d+)\.png', p))}
    missing = sorted(set(range(first, last + 1)) - set(found))
    if missing:
        sys.exit(f'{len(missing)} frames missing: {missing[:20]}')
    os.makedirs(out, exist_ok=True)
    with tempfile.TemporaryDirectory() as d:
        for f in range(n):
            exposed(first + f, os.path.abspath(os.path.join(src, found[first + f])), os.path.join(d, f'{f:04d}.png'))
        wav, film, both = (os.path.join(d, p) for p in ('sound.wav', 'film.mp4', 'both.mp4'))
        subprocess.run([sys.executable, os.path.join(ROOT, 'tools', 'sound', 'sound.py'), wav], check=True)
        # The pictures are RGB and the original is BT.709: without the matrix ffmpeg writes BT.601, and reds turn orange.
        bt709 = ('-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709')
        x264 = ('-c:v', 'libx264', '-crf', '14', '-pix_fmt', 'yuv420p', '-r', str(FPS), *bt709)
        ffmpeg('-framerate', str(FPS), '-i', os.path.join(d, '%04d.png'), '-ss', f'{first / FPS:.6f}', '-i', wav, '-vf', 'scale=out_color_matrix=bt709:out_range=tv',
               *x264, '-c:a', 'aac', '-t', f'{n / FPS:.6f}', film)
        ffmpeg('-i', REF, '-i', film, '-filter_complex',
               f'[0:v]trim=start_frame={first}:end_frame={last + 1},setpts=PTS-STARTPTS,scale=1280:640,setsar=1[a];[1:v]scale=1280:640:flags=lanczos,setsar=1[b];[a][b]vstack[v]',
               '-map', '[v]', '-map', '1:a', '-frames:v', str(n), *x264, '-c:a', 'copy', both)
        label(film, os.path.join(out, f'{name}_generated.mp4'), 'generated')
        label(both, os.path.join(out, f'{name}_original-top_generated-bottom.mp4'), '--grid', '1x2', 'original', 'generated')


main(*sys.argv[1:5])
