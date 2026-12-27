"""Stack the reference (top) over the rebuild (bottom), each under its own label.
Usage: compare.py reference.mp4 rebuild.mp4 out.mp4"""
import glob
import os
import subprocess
import sys
import tempfile

from PIL import Image, ImageDraw, ImageFont

W, BAR = 1280, 52


def label(path, title, note, colour):
    fonts = glob.glob('/usr/share/fonts/**/DejaVuSans-Bold.ttf', recursive=True)
    big, small = (ImageFont.truetype(fonts[0], 30), ImageFont.truetype(fonts[0], 20)) if fonts else (None, None)
    im = Image.new('RGB', (W, BAR), colour)
    d = ImageDraw.Draw(im)
    d.text((20, BAR / 2), title, font=big, fill=(255, 255, 255), anchor='lm')
    d.text((W - 20, BAR / 2), note, font=small, fill=(235, 235, 235), anchor='rm')
    im.save(path)


def main(reference, rebuild, out):
    d = tempfile.mkdtemp()
    top, bottom = os.path.join(d, 'top.png'), os.path.join(d, 'bottom.png')
    label(top, 'ORIGINAL  (the video to match)', 'top', (22, 104, 60))
    label(bottom, 'REBUILD  (drawn by code)', 'bottom', (168, 72, 20))
    graph = ('[0:v]trim=end_frame=600,setpts=PTS-STARTPTS[a];[1:v]setpts=PTS-STARTPTS[b];'
             '[2:v]loop=599:1:0,setpts=N/30/TB[t];[3:v]loop=599:1:0,setpts=N/30/TB[u];'
             '[t][a][u][b]vstack=inputs=4[v]')
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', reference, '-i', rebuild, '-framerate', '30', '-i', top,
                    '-framerate', '30', '-i', bottom, '-filter_complex', graph, '-map', '[v]', '-map', '1:a?', '-c:a', 'copy',
                    '-r', '30', '-frames:v', '600', '-c:v', 'libx264', '-crf', '23', '-pix_fmt', 'yuv420p',
                    '-movflags', '+faststart', out], check=True)


if __name__ == '__main__':
    main(*sys.argv[1:4])
