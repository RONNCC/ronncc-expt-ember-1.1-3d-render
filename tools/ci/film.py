"""Join the frames of one film run: film.py <dir with <view>_f<frame>.png> <out dir>      (run from the repo root)

Writes, with the sound of rebuild/sound.py and a label in the corner:
  opening20_generated.mp4                       the film
  opening20_original-top_generated-bottom.mp4   the original above it, in the size of the film"""
import os
import re
import subprocess
import sys
import tempfile

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
REF, FRAMES, FPS = 'reference/original-gold-video.mp4', 600, 30


def ffmpeg(*args):
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', *args], check=True)


def label(*args):
    subprocess.run([sys.executable, os.path.join(ROOT, 'tools', 'label.py'), *args], check=True)


def main(src, out):
    found = {int(m[1]): n for n in os.listdir(src) if (m := re.fullmatch(r'\w+_f(\d+)\.png', n))}
    missing = sorted(set(range(FRAMES)) - set(found))
    if missing:
        sys.exit(f'{len(missing)} frames missing: {missing[:20]}')
    os.makedirs(out, exist_ok=True)
    with tempfile.TemporaryDirectory() as d:
        for f in range(FRAMES):
            os.symlink(os.path.abspath(os.path.join(src, found[f])), os.path.join(d, f'{f:04d}.png'))
        wav, film, both = (os.path.join(d, n) for n in ('sound.wav', 'film.mp4', 'both.mp4'))
        subprocess.run([sys.executable, os.path.join(ROOT, 'rebuild', 'sound.py'), wav], check=True)
        # The pictures are RGB and the original is BT.709: without the matrix ffmpeg writes BT.601, and reds turn orange.
        bt709 = ('-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709')
        x264 = ('-c:v', 'libx264', '-crf', '14', '-pix_fmt', 'yuv420p', '-r', str(FPS), *bt709)
        ffmpeg('-framerate', str(FPS), '-i', os.path.join(d, '%04d.png'), '-i', wav, '-vf', 'scale=out_color_matrix=bt709:out_range=tv',
               *x264, '-c:a', 'aac', '-shortest', film)
        ffmpeg('-i', REF, '-i', film, '-filter_complex',
               f'[0:v]trim=end_frame={FRAMES},setpts=PTS-STARTPTS,scale=1280:640,setsar=1[a];[1:v]scale=1280:640:flags=lanczos,setsar=1[b];[a][b]vstack[v]',
               '-map', '[v]', '-map', '1:a', '-frames:v', str(FRAMES), *x264, '-c:a', 'copy', both)
        label(film, os.path.join(out, 'opening20_generated.mp4'), 'generated')
        label(both, os.path.join(out, 'opening20_original-top_generated-bottom.mp4'), '--grid', '1x2', 'original', 'generated')


main(*sys.argv[1:3])
