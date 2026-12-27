"""The harbour skyline, drawn as blocks in depth: every building has a front and a shaded side face, floors with
broken, uneven window light, and it sinks further into the mist the farther back it stands."""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from common import noise, fbm, rgb
from weather import scatter

K = 3                                   # supersampling
TOP = 90                                # nothing in the city reaches above this frame row

WARM = np.array([(248, 174, 108), (255, 204, 138), (228, 138, 92), (255, 228, 186)], np.float32)
COOL = np.array([(188, 214, 224), (162, 200, 208), (214, 230, 234), (140, 176, 196)], np.float32)
RED = np.array((214, 92, 72), np.float32)


def facade(w, h, r, warm, lit_share, gain, style):
    """One wall, h x w supersampled pixels. Light comes floor by floor in uneven runs, never as a dot grid."""
    fp = max(3.0, r.uniform(2.9, 4.4)) * K
    bp = r.uniform(1.8, 3.6) * K
    nf, nb = int(h / fp) + 2, int(w / bp) + 2
    base = np.array(rgb(['#17222c', '#1d2a35', '#24323e', '#121b24', '#2a3844'][r.integers(5)]), np.float32)
    shade = np.linspace(1.22, 0.78, h, dtype=np.float32)[:, None, None]
    img = base[None, None, :] * shade * np.ones((h, w, 3), np.float32)
    floor = r.beta(0.8, 1.4, nf) * lit_share * 3.0                # most floors nearly dark, a few full
    run = r.random((nf, nb))
    run = (run + np.roll(run, 1, 1) + np.roll(run, 2, 1)) / 3     # neighbours light together
    lit = run < 0.34 + 0.52 * np.clip(floor, 0, 1)[:, None]
    lit &= r.random((nf, nb)) < np.clip(floor, 0.14, 0.95)[:, None]
    pal = WARM if r.random() < warm else COOL
    if pal is WARM and r.random() < 0.14:
        pal = WARM * np.array((1.0, 0.62, 0.55), np.float32)                     # red-lit frontages
    colour = pal[r.integers(0, 4, nf)][:, None, :] * np.ones((nf, nb, 1), np.float32)
    odd = r.random((nf, nb))
    colour[odd > 0.9] = (WARM if pal is COOL else COOL)[0]
    colour[odd < 0.012] = RED
    power = np.clip(r.lognormal(-0.12, 0.6, (nf, nb)), 0.15, 1.7)[..., None] * gain
    cells = np.where(lit[..., None], colour * power, base * 1.0 + 7.0)     # dark glass still catches the sky
    yy, xx = np.arange(h), np.arange(w)
    fi, bi = (yy / fp).astype(int), (xx / bp).astype(int)
    rows = (yy % fp) < fp * r.uniform(0.34, 0.56)
    cols = (xx % bp) < bp * (1.0 if style == 0 else r.uniform(0.5, 0.82))
    mask = (rows[:, None] & cols[None, :])[..., None]
    img = np.where(mask, cells[fi[:, None], bi[None, :]], img)
    if style == 2:                                                  # vertical fins up the face
        for x in range(int(r.integers(2, 6)) * K, w, int(r.integers(5, 10)) * K):
            img[:, x:x + K] = img[:, x:x + K] * 0.45 + np.array((96, 122, 140), np.float32) * 0.55
    img *= (0.86 + 0.3 * noise(max(w, 8), max(h, 8), 9 * K, 13 * K, int(r.integers(1e6)))[:h, :w])[..., None]
    return img.astype(np.float32)


class Layer:
    def __init__(self, width, height):
        self.a = np.zeros((height, width, 4), np.float32)

    def paste(self, x, y, img, mask=None):
        """x, y in supersampled layer pixels."""
        h, w = img.shape[:2]
        x0, y0 = max(0, x), max(0, y)
        x1, y1 = min(self.a.shape[1], x + w), min(self.a.shape[0], y + h)
        if x1 <= x0 or y1 <= y0:
            return
        m = np.ones((y1 - y0, x1 - x0), np.float32) if mask is None else mask[y0 - y:y1 - y, x0 - x:x1 - x]
        part = self.a[y0:y1, x0:x1]
        part[..., :3] = part[..., :3] * (1 - m[..., None]) + img[y0 - y:y1 - y, x0 - x:x1 - x] * m[..., None]
        part[..., 3] = np.maximum(part[..., 3], m * 255)


def block(layer, r, ox, x, w, top, bottom, warm, lit, gain):
    """A building from frame column x, its visible side turned towards the middle of the view."""
    px, py, pw, ph = int((x + ox) * K), int((top - TOP) * K), int(w * K), int((bottom - top) * K)
    if pw < 6 or ph < 6:
        return
    style = int(r.choice([0, 1, 1, 1, 2]))
    front = facade(pw, ph, r, warm, lit, gain, style)
    side = int(min(0.45, abs(x + w / 2 - 640) / 900 + 0.08) * pw)
    if side > 2:
        s = facade(side, ph, r, warm, lit * 0.7, gain * 0.7, 1) * np.array((0.62, 0.68, 0.76), np.float32)
        layer.paste(px - side if x > 640 else px + pw, py + K * 2, s)
    layer.paste(px, py, front)
    edge = np.ones((K, pw, 3), np.float32) * np.array((88, 112, 130), np.float32)
    layer.paste(px, py, edge)
    kind = r.random()
    if kind < 0.3:                                       # plant room, set back
        block_w = int(pw * r.uniform(0.35, 0.7))
        cap = facade(block_w, int(r.uniform(4, 11) * K), r, warm, lit * 0.4, gain, 1) * 0.8
        layer.paste(px + (pw - block_w) // 2, py - cap.shape[0], cap)
    elif kind < 0.4:                                     # mast with a beacon
        mast = int(r.uniform(8, 22) * K)
        layer.paste(px + pw // 2, py - mast, np.full((mast, K, 3), 92, np.float32))
        layer.paste(px + pw // 2 - K, py - mast, np.full((K * 2, K * 3, 3), RED, np.float32))
    elif kind < 0.47 and pw > 14 * K:                    # lit name board
        sign = np.ones((int(3.5 * K), int(pw * 0.7), 3), np.float32) * (WARM if r.random() < 0.5 else COOL)[0]
        sign *= (noise(sign.shape[1], sign.shape[0], 2.5 * K, 9, int(r.integers(1e6))) > -0.2)[..., None] * 0.9
        layer.paste(px + int(pw * 0.15), py + 2 * K, sign, (sign.sum(2) > 0).astype(np.float32))


def tower(layer, r, ox, outline, warm, lit, gain):
    """A landmark with its own outline."""
    xs, ys = [p[0] for p in outline], [p[1] for p in outline]
    x0, y0, w, h = min(xs), min(ys), max(xs) - min(xs), max(ys) - min(ys)
    pw, ph = int(w * K), int(h * K)
    img = facade(pw, ph, r, warm, lit, gain, 1)
    across = np.linspace(0, 1, pw, dtype=np.float32)[None, :, None]
    img *= 1.25 - 0.6 * across                           # curved glass: bright side, shaded side
    img += (np.exp(-((across - 0.24) / 0.09) ** 2) * 22) * np.array((0.7, 0.95, 1.1), np.float32)
    mask = Image.new('L', (pw, ph), 0)
    ImageDraw.Draw(mask).polygon([((x - x0) * K, (y - y0) * K) for x, y in outline], fill=255)
    layer.paste(int((x0 + ox) * K), int((y0 - TOP) * K), img, np.asarray(mask, np.float32) / 255)


def strokes(layer, ox, lines, colour, width):
    im = Image.new('L', (layer.a.shape[1], layer.a.shape[0]), 0)
    d = ImageDraw.Draw(im)
    for line in lines:
        d.line([((x + ox) * K, (y - TOP) * K) for x, y in line], fill=255, width=int(width * K), joint='curve')
    ys, xs = np.nonzero(np.asarray(im))
    if len(ys):
        m = np.asarray(im, np.float32)[ys, xs][:, None] / 255
        layer.a[ys, xs, :3] = layer.a[ys, xs, :3] * (1 - m) + np.array(colour, np.float32) * m
        layer.a[ys, xs, 3] = np.maximum(layer.a[ys, xs, 3], m[:, 0] * 255)


def landmarks(layer, r, ox):
    for x0, x1, top, warm in [(0, 44, 250, .7), (392, 440, 262, .5), (444, 490, 272, .7), (519, 575, 270, .5),
                              (750, 800, 286, .2), (1040, 1100, 290, .4), (1186, 1250, 246, .5)]:
        block(layer, r, ox, x0, x1 - x0, top, 424, warm, 0.62, 1.15)
    body = [(299, 410), (300, 230), (303, 150), (309, 116), (318, 106), (348, 106), (357, 116), (363, 150), (367, 230), (369, 410)]
    tower(layer, r, ox, body, 0.0, 0.95, 1.5)
    strokes(layer, ox, [[(x, 108), (x, 97 + abs(i - 5) * 1.0)] for i, x in enumerate(range(309, 361, 5))]
            + [[(309, 108), (358, 108)]], (248, 253, 255), 2.4)
    strokes(layer, ox, [[(303, y), (363, y)] for y in range(150, 400, 37)], (34, 48, 62), 2.2)
    tower(layer, r, ox, [(847, 410), (847, 222), (857, 214), (903, 218), (903, 410)], 0.1, 0.62, 1.1)
    strokes(layer, ox, [[(848, 221), (857, 215), (903, 219)]], (186, 214, 228), 1.4)
    tower(layer, r, ox, [(942, 410), (943, 262), (976, 205), (996, 203), (996, 410)], 0.15, 0.1, 0.7)
    lattice = [[(942, 405), (943, 262), (976, 205), (996, 203), (996, 405)]]
    for y in (262, 305, 348):
        lattice += [[(943, y), (996, y + 43)], [(996, y), (943, y + 43)]]
    lattice += [[(943, 262), (996, 222)]]
    strokes(layer, ox, lattice, (240, 250, 255), 2.0)
    strokes(layer, ox, [[(969, 214), (969, 176)], [(975, 208), (975, 180)]], (96, 112, 128), 1.0)


def shore_lights(layer, r, ox, width):
    """Lamps along the sea wall: short uneven dashes, a few of them hot."""
    y = int((420 - TOP) * K)
    layer.paste(0, y - 2 * K, np.full((10 * K, width * K, 3), (18, 24, 30), np.float32))
    for _ in range(700):
        x = int(r.uniform(0, width) * K)
        c = np.array([(255, 196, 128), (255, 224, 176), (222, 236, 244), (232, 130, 90)][r.integers(4)], np.float32)
        hot = r.random() < 0.09
        w, h = int(r.uniform(1.2, 5) * K), int((2.2 if hot else r.uniform(0.7, 1.5)) * K)
        k = 1.25 if hot else r.uniform(0.35, 0.85)
        layer.paste(x, y + int(r.normal(1, 2.4) * K), np.ones((h, w, 3), np.float32) * c * k)


def city(world, ox, oy, waterline):
    """Draw the skyline over sky and hills. world is in padded frame coordinates (offsets ox, oy)."""
    cw = world.shape[1]
    height = waterline - TOP
    r = np.random.default_rng(311)
    mist = np.array(rgb('#66808f'), np.float32)
    ys = np.arange(height, dtype=np.float32)[:, None] + TOP
    region = world[TOP + oy:waterline + oy]
    # count, tallest top, lowest top, width range, mist, blur, light gain
    plan = [(260, 278, 372, (7, 18), 0.62, 0.9, 0.95), (260, 300, 388, (8, 22), 0.44, 0.65, 1.05),
            (230, 318, 398, (10, 28), 0.26, 0.45, 1.15), None, (170, 345, 410, (12, 34), 0.08, 0.35, 1.2),
            (230, 384, 414, (9, 30), 0.02, 0.3, 1.2)]
    for depth, row in enumerate(plan):
        layer = Layer(cw * K, height * K)
        if row is None:
            landmarks(layer, r, ox)
            fog, blur = 0.13, 0.4
        else:
            count, hi, lo, (w0, w1), fog, blur, gain = row
            for i in range(count):
                x = -ox + (i + r.random()) * cw / count
                swell = fbm_at(x, depth)
                top = lo - (lo - hi) * np.clip(r.beta(1.4, 2.4) + swell * 0.55, 0, 1)
                block(layer, r, ox, x, r.uniform(w0, w1), top, 424, 0.55 + 0.1 * depth, 0.46 if depth < 4 else 0.58, gain)
            if depth == 5:
                shore_lights(layer, r, ox, cw)
        im = layer.a.reshape(height, K, cw, K, 4).astype(np.float32)
        weight = im[..., 3:4] / 255
        alpha = weight.mean((1, 3))
        colour = (im[..., :3] * weight).mean((1, 3)) / np.maximum(alpha, 1e-4)
        rgba = np.dstack([np.clip(colour, 0, 255), alpha * 255]).astype(np.uint8)
        rgba = np.asarray(Image.fromarray(rgba, 'RGBA').filter(ImageFilter.GaussianBlur(blur)), np.float32)
        a, c = rgba[..., 3:4] / 255, rgba[..., :3]
        # mist thickens upwards and drifts in uneven patches
        patch = fbm(cw, height, 150, 40, 320 + depth, 4)
        thick = np.clip(fog * (1 + 0.55 * patch) * np.clip(1.25 - (ys - 250) / 330, 0.6, 1.4), 0, 0.85)[..., None]
        c = c + (mist - c) * thick
        region[:] = region * (1 - a) + c * a
        lamps = np.where(a > 0.3, c, 0)
        halo = scatter(lamps, 1.0, 96.0) - lamps * 1.0
        region[:] += np.clip(halo, 0, 255) * (0.25 + fog * 1.5)
        if depth < 3:
            veil = np.clip(fbm(cw, height, 190, 30, 340 + depth, 4) * 1.5 + 0.1, 0, 1) * np.clip((ys - 262) / 30, 0, 1)
            region[:] += (veil * 0.2)[..., None] * (mist - region)
    return world


def fbm_at(x, depth):
    return float(np.sin(x / 57.0 + depth * 2.1) * np.sin(x / 141.0 + depth) * 0.6 + np.sin(x / 23.0 + depth * 5) * 0.25)
