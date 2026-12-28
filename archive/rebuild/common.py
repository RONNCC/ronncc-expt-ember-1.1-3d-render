"""Shared drawing helpers for the rebuild of the reference film (numpy + Pillow, no browser)."""
import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter

W, H, FPS = 1280, 640, 30


def rgb(h):
    return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))


def noise(w, h, cell_x, cell_y, seed):
    """Smooth value noise in [-1, 1], with separate cell sizes per axis."""
    r = np.random.default_rng(seed)
    g = r.random((max(2, int(h / cell_y) + 3), max(2, int(w / cell_x) + 3))).astype(np.float32)
    im = Image.fromarray(g, 'F').resize((int(g.shape[1] * cell_x), int(g.shape[0] * cell_y)), Image.BICUBIC)
    return np.asarray(im)[:h, :w] * 2 - 1


def fbm(w, h, cell_x, cell_y, seed, octaves=4):
    out = np.zeros((h, w), np.float32)
    amp, tot = 1.0, 0.0
    for o in range(octaves):
        out += amp * noise(w, h, max(1, cell_x / 2 ** o), max(1, cell_y / 2 ** o), seed + o)
        tot += amp
        amp *= 0.55
    return out / tot


def vgrad(w, h, stops):
    ys = np.arange(h, dtype=np.float32)
    cols = [np.interp(ys, [s[0] for s in stops], [rgb(s[1])[c] for s in stops]) for c in range(3)]
    return np.repeat(np.stack(cols, 1)[:, None, :], w, 1).astype(np.float32)


def bloom(arr, threshold=165, radius=6, gain=0.7):
    """Add a soft glow around bright pixels of a float RGB array."""
    bright = np.clip(arr - threshold, 0, 255).astype(np.uint8)
    im = Image.fromarray(bright)
    small = im.resize((im.width // 2, im.height // 2), Image.BOX)
    a = np.asarray(small.filter(ImageFilter.GaussianBlur(radius / 2)).resize(im.size, Image.BILINEAR), np.float32)
    b = np.asarray(small.filter(ImageFilter.GaussianBlur(radius * 2)).resize(im.size, Image.BILINEAR), np.float32)
    return arr + gain * (a * 1.2 + b)


def over(base, layer_rgba):
    """Composite a uint8 RGBA array over a float RGB array, returning floats."""
    a = layer_rgba[..., 3:4].astype(np.float32) / 255
    return base * (1 - a) + layer_rgba[..., :3].astype(np.float32) * a
