"""Corner labels, so a picture or video always says whether it is the original or generated.

  label.py IN OUT [--grid COLSxROWS] LABEL [LABEL ...]

LABEL is `original` or `generated`. With --grid the picture is a table of equal cells and the labels go in row by row,
starting again when they run out: `--grid 2x4 generated original` labels a four-row sheet, `--grid 1x2 original generated`
a video with the original on top. OUT must have every label it carries in its file name.
IN is a picture or a video (needs ffmpeg; sound is copied). Label after scoring, never before."""
import argparse
import os
import subprocess
import tempfile

from PIL import Image, ImageDraw, ImageFont

COLOURS = {'original': (22, 104, 60), 'generated': (168, 72, 20)}
VIDEO = ('.mp4', '.mov', '.mkv', '.webm')


def draw_label(im, cell, kind, note=''):
    """Draw `kind` (and an optional note) in the top left corner of cell = (x, y, w, h)."""
    x, y, w, h = cell
    size = max(12, round(h * 0.055))
    font = ImageFont.load_default(size)
    text = kind.capitalize() + (f'  {note}' if note else '')
    d = ImageDraw.Draw(im)
    gap, pad = size // 2, size // 3
    box = d.textbbox((x + gap + pad, y + gap + pad), text, font=font)
    d.rectangle((box[0] - pad, box[1] - pad, box[2] + pad, box[3] + pad), fill=COLOURS[kind] + (255,) * (im.mode == 'RGBA'))
    d.text((x + gap + pad, y + gap + pad), text, font=font, fill=(255,) * len(im.getbands()))


def draw_grid(im, cols, rows, kinds):
    w, h = im.width // cols, im.height // rows
    for i in range(cols * rows):
        draw_label(im, (i % cols * w, i // cols * h, w, h), kinds[i % len(kinds)])


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('src')
    p.add_argument('out')
    p.add_argument('--grid', default='1x1')
    p.add_argument('labels', nargs='+', choices=sorted(COLOURS))
    a = p.parse_args()
    cols, rows = (int(v) for v in a.grid.split('x'))
    missing = [k for k in set(a.labels) if k not in os.path.basename(a.out).lower()]
    if missing:
        p.error(f'the name of {a.out} must say {" and ".join(missing)}')
    if os.path.realpath(a.src) == os.path.realpath(a.out):
        p.error('OUT must be a new file')
    if not a.src.lower().endswith(VIDEO):
        im = Image.open(a.src).convert('RGB')
        draw_grid(im, cols, rows, a.labels)
        im.save(a.out)
        return
    size = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height',
                           '-of', 'csv=p=0:s=x', a.src], capture_output=True, text=True, check=True).stdout.split()[0]
    layer = Image.new('RGBA', tuple(int(v) for v in size.split('x')[:2]), (0, 0, 0, 0))
    draw_grid(layer, cols, rows, a.labels)
    with tempfile.TemporaryDirectory() as d:
        png = os.path.join(d, 'labels.png')
        layer.save(png)
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', a.src, '-i', png, '-filter_complex',
                        '[0:v]format=gbrp[p];[p][1:v]overlay=format=gbrp,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p[v]',
                        '-map', '[v]', '-map', '0:a?', '-c:a', 'copy', '-c:v', 'libx264', '-crf', '16', '-colorspace', 'bt709',
                        '-color_primaries', 'bt709', '-color_trc', 'bt709', '-movflags', '+faststart', a.out], check=True)


if __name__ == '__main__':
    main()
