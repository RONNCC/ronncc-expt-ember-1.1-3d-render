"""Shot B, 6.267-13.5 s: straight down on a wet zebra crossing, the camera pulling up from one red umbrella.

World units are frame pixels at film time 9.5 s, with the red umbrella at the origin."""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from common import W, H, rgb, noise, fbm, bloom, over

# measured on the reference: film time, zoom, red umbrella on screen (x, y), ground rotation in degrees
KEYS = [(6.3, 3.05, 586, 300, 11.0), (7.3, 2.28, 590, 320, 9.0), (8.3, 1.51, 592, 346, 5.5), (9.3, 1.07, 608, 355, 1.0),
        (10.3, 0.86, 624, 356, -2.5), (11.3, 0.69, 634, 346, -6.0), (12.3, 0.585, 648, 340, -9.8), (13.5, 0.51, 657, 340, -14.4)]
D = np.array([0.39, 0.92]) / np.hypot(0.39, 0.92)     # stripe direction
N = np.array([D[1], -D[0]])                           # across the stripes (walking direction)
EXT_X, EXT_Y, K = 1900, 1350, 2
PERIOD = 182.0


def drift(t):
    """How far the road has slid under the red umbrella (its owner is walking across), fitted to the reference."""
    return (0.27 - 0.69 * (t - 11.0)) * PERIOD


def catmull(t, col):
    ts = [k[0] for k in KEYS]
    vs = [k[col] for k in KEYS]
    i = int(np.clip(np.searchsorted(ts, t) - 1, 0, len(ts) - 2))
    p1, p2 = vs[i], vs[i + 1]
    m1 = (vs[min(i + 1, len(ts) - 1)] - vs[max(i - 1, 0)]) / (ts[min(i + 1, len(ts) - 1)] - ts[max(i - 1, 0)])
    m2 = (vs[min(i + 2, len(ts) - 1)] - vs[i]) / (ts[min(i + 2, len(ts) - 1)] - ts[i])
    h = ts[i + 1] - ts[i]
    s = float(np.clip((t - ts[i]) / h, 0, 1))
    return ((2 * s ** 3 - 3 * s ** 2 + 1) * p1 + (s ** 3 - 2 * s ** 2 + s) * h * m1
            + (-2 * s ** 3 + 3 * s ** 2) * p2 + (s ** 3 - s ** 2) * h * m2)


def liquid():
    """Smooth, swirled patches like reflections on wet asphalt, built at world scale and returned at K scale."""
    w, h = EXT_X * 2, EXT_Y * 2
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    xi = np.clip(xx + fbm(w, h, 34, 34, 121, 3) * 16, 0, w - 1).astype(np.int32)
    yi = np.clip(yy + fbm(w, h, 34, 34, 124, 3) * 16, 0, h - 1).astype(np.int32)
    del xx, yy
    field = fbm(w, h, 110, 38, 109, 4)[yi, xi]
    fine = fbm(w, h, 26, 12, 127, 3)[yi, xi]
    chop = fbm(w, h, 9, 4, 131, 3)[yi, xi]
    g = np.clip((field + 0.5 * fine + 0.55 * chop - 0.06) * 1.6, 0, 1).astype(np.float32)
    return np.asarray(Image.fromarray(g, 'F').resize((w * K, h * K), Image.BILINEAR))


def ground():
    w, h = EXT_X * 2 * K, EXT_Y * 2 * K
    wx = (np.arange(w, dtype=np.float32) / K - EXT_X)[None, :]
    wy = (np.arange(h, dtype=np.float32) / K - EXT_Y)[:, None]
    s = wx * N[0] + wy * N[1]
    along = wx * D[0] + wy * D[1]
    wob = noise(w, h, 90, 90, 101) * 5 + noise(w, h, 17, 17, 102) * 2.5
    stripe = np.clip((42 - np.abs(((s + wob + PERIOD / 2) % PERIOD) - PERIOD / 2)) / 3.0, 0, 1)
    wear = fbm(w, h, 120, 120, 103, 5)
    grit = noise(w, h, 3, 3, 104)
    speck = noise(w, h, 7, 7, 105)
    asphalt = np.empty((h, w, 3), np.float32)
    asphalt[:] = rgb('#1d252d')
    asphalt += (grit * 6 + speck * 4 + wear * 14)[..., None]
    paint = np.empty((h, w, 3), np.float32)
    paint[:] = rgb('#7d6026')
    paint += (grit * 12 + speck * 8 + fbm(w, h, 60, 60, 106, 4) * 30)[..., None] * np.array([1.0, 0.85, 0.55], np.float32)
    worn = np.clip((fbm(w, h, 55, 55, 107, 4) - 0.18) * 3.2, 0, 1)
    img = asphalt + (stripe * (1 - 0.55 * worn))[..., None] * (paint - asphalt)
    del asphalt, paint, grit, wear
    # crossing edges: nothing painted beyond the stop line, pavement with a tactile strip past the kerb
    stop = along < -665
    img[stop & (stripe > 0)] = img[stop & (stripe > 0)] * 0.35 + np.array(rgb('#1d252d'), np.float32) * 0.65
    line = np.clip((11 - np.abs(along + 700)) / 2, 0, 1) * (s < 400) * (s > -400)
    img += line[..., None] * (np.array(rgb('#8d8f8c'), np.float32) - img) * 0.85
    kerb = s - 878
    pave = kerb > 0
    tx, ty = (s % 46), (along % 30)
    tiles = np.where((tx < 2.5) | (ty < 2.5), 26, 52).astype(np.float32) + speck * 8
    img[pave] = (tiles[..., None] * np.array([1.12, 0.94, 0.82], np.float32))[pave]
    img[(kerb > 0) & (kerb < 16)] = rgb('#6c6a62')
    img[(kerb > 34) & (kerb < 70)] = np.array(rgb('#8a6b22'), np.float32)
    del speck
    # water: darker pools, then blue sky sheen and warm shop light reflected in them
    pool = np.clip((fbm(w, h, 420, 300, 108, 4) + 0.05) * 2.4, 0, 1)
    img *= (1 - 0.28 * pool)[..., None]
    glint = liquid()
    img += (glint * (0.25 + pool))[..., None] * np.array([9, 19, 29], np.float32)
    img *= (1 - 0.22 * np.clip(1 - glint * 2.5, 0, 1) * pool)[..., None]

    sparkle = 0.7 + 0.6 * np.clip(noise(w, h, 22, 34, 133) + 0.5 * noise(w, h, 9, 11, 134), -0.4, 0.8)

    def light(cx, cy, rx, ry, ang, color, strength):
        cx, cy = cx - drift(9.5) * N[0], cy - drift(9.5) * N[1]
        ca, sa = np.cos(ang), np.sin(ang)
        u = (wx - cx) * ca + (wy - cy) * sa
        v = -(wx - cx) * sa + (wy - cy) * ca
        a = np.exp(-((u / rx) ** 2 + (v / ry) ** 2)) * strength
        a = a * (0.25 + 1.05 * glint) * sparkle
        img[:] += np.clip(a, 0, 1)[..., None] * (np.array(rgb(color), np.float32) - img)

    ang = np.arctan2(D[1], D[0])
    light(150, -120, 620, 80, ang, '#426f94', 0.75)
    light(60, -260, 260, 45, ang, '#8fb0c8', 0.5)
    light(330, 260, 330, 60, ang, '#5f93bd', 0.55)
    light(-470, -40, 230, 170, ang, '#f4a648', 1.1)
    light(-420, 200, 170, 130, ang, '#ffcf7a', 0.8)
    light(-520, 100, 140, 110, ang, '#b8685c', 0.55)
    light(-760, -330, 300, 180, ang, '#b4603c', 0.5)
    light(-560, 420, 260, 200, ang, '#c8742f', 0.55)
    img += (np.clip((noise(w, h, 4, 4, 110) - 0.78) * 9, 0, 1) * (0.3 + pool) * 70)[..., None]
    tooth = noise(w, h, 5, 5, 141) + 0.7 * noise(w, h, 2.5, 2.5, 142)          # aggregate catching the light
    lum = img.mean(axis=2)
    img *= (1 + tooth * 0.20)[..., None]
    img += (np.clip((tooth - 0.72) * 2.4, 0, 1) * np.clip((lum - 30) / 90, 0, 1) * 95)[..., None]
    out = Image.fromarray(np.clip(img, 0, 255).astype(np.uint8))
    d = ImageDraw.Draw(out, 'RGBA')
    for cx, cy, r in [(-436, 126, 58), (60, -660, 62), (520, 560, 58)]:
        P = lambda dx, dy: ((cx + dx + EXT_X) * K, (cy + dy + EXT_Y) * K)
        d.ellipse([P(-r, -r), P(r, r)], fill=(48, 52, 56, 120), outline=(20, 22, 26, 170), width=4 * K)
        d.ellipse([P(-r + 9, -r + 9), P(r - 9, r - 9)], outline=(92, 98, 104, 110), width=2 * K)
        for gx in range(-r + 16, r - 12, 13):
            half = int((max(0, (r - 12) ** 2 - gx ** 2)) ** 0.5)
            d.line([P(gx, -half), P(gx, half)], fill=(84, 90, 96, 60), width=2 * K)
            d.line([P(-half, gx), P(half, gx)], fill=(22, 24, 28, 70), width=2 * K)
    return out


def umbrella(color, seed, clear=False, radius=300, sheen=1.0):
    """A top view: eight panels lit from the upper left, ribs, scalloped rim and tip."""
    size = radius * 2 + 40
    c = size / 2
    r = np.random.default_rng(seed)
    turn = r.uniform(0, np.pi / 4)
    base = np.array(rgb(color), np.float32)
    im = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    pts = [(c + radius * np.cos(turn + i * np.pi / 4), c + radius * np.sin(turn + i * np.pi / 4)) for i in range(8)]
    for i in range(8):
        a, b = pts[i], pts[(i + 1) % 8]
        mid = turn + (i + 0.5) * np.pi / 4
        facing = np.cos(mid - np.deg2rad(215))
        sag = [((1 - q) * a[0] + q * b[0] - np.cos(mid) * radius * 0.032 * np.sin(np.pi * q),
                (1 - q) * a[1] + q * b[1] - np.sin(mid) * radius * 0.032 * np.sin(np.pi * q)) for q in np.linspace(0, 1, 12)]
        for half, delta in ((0, 0.045), (1, -0.045)):
            seg = sag[:7] if half == 0 else sag[6:]
            col = np.clip(base * (0.86 + 0.24 * sheen * facing + delta + r.uniform(-0.03, 0.03)), 0, 255)
            d.polygon([(c, c)] + seg, fill=tuple(int(v) for v in col) + (168 if clear else 255,))
    rib = tuple(int(v * (0.78 if not clear else 0.4)) for v in base) + (150,)
    for p in pts:
        d.line([(c, c), p], fill=rib, width=max(2, radius // 90))
        d.ellipse([p[0] - 5, p[1] - 5, p[0] + 5, p[1] + 5], fill=(18, 18, 20, 255))
    arr = np.asarray(im).astype(np.float32)
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32)
    rr = np.hypot(xx - c, yy - c) / radius
    folds = fbm(size, size, radius / 4, radius / 4, seed + 3, 4)
    dome = 1.08 - 0.30 * np.clip(rr, 0, 1.1) ** 2
    hl = np.exp(-(((xx - c + radius * 0.34) ** 2 + (yy - c + radius * 0.36) ** 2) / (radius * 0.5) ** 2))
    theta = np.arctan2(yy - c, xx - c) - turn
    billow = np.abs(np.sin(theta * 4))                      # cloth bulges between the eight ribs
    creases = noise(1024, 128, 9, 40, seed + 13)[np.clip(rr * 100, 0, 127).astype(np.int32),
                                                  ((theta / (2 * np.pi)) % 1 * 1023).astype(np.int32)]
    shade = dome + folds * 0.2 + (billow - 0.6) * 0.13 * np.clip(rr * 1.6, 0, 1) + creases * 0.11 * np.clip(rr * 2, 0, 1)
    arr[..., :3] = arr[..., :3] * shade[..., None] + (hl * 18 * sheen)[..., None]
    wet = np.clip((fbm(size, size, radius / 3, radius / 7, seed + 17, 4) - 0.12) * 2.2, 0, 1) * np.clip(1.1 - rr, 0, 1)
    arr[..., :3] += wet[..., None] * np.array([26, 32, 40], np.float32) * (0.4 + 0.6 * hl[..., None])
    drops = np.clip((noise(size, size, 5, 5, seed + 9) - 0.72) * 6, 0, 1) * (rr < 1)
    arr[..., :3] += (drops * 28)[..., None]
    out = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(radius / 260))
    d = ImageDraw.Draw(out)
    t = radius * 0.036
    d.ellipse([c - t, c - t, c + t, c + t], fill=(14, 12, 14, 255))
    return out


def screen_to_world(sx, sy, t):
    z, rx, ry, th = (catmull(t, i) for i in (1, 2, 3, 4))
    a = np.deg2rad(-th)
    dx, dy = (sx - rx) / z, (sy - ry) / z
    return dx * np.cos(a) - dy * np.sin(a), dx * np.sin(a) + dy * np.cos(a)


DARK, NAVY, TEAL, PALE, PLUM, BROWN, GREY = '#20252c', '#28344c', '#2b4a50', '#9a9684', '#4a2c38', '#3a302c', '#505c66'
# read off the reference on a half-size frame: x, y, radius, colour. Frame 320 (10.67 s) near the red umbrella...
NEAR = [(228, 48, 37, TEAL), (378, 40, 32, GREY), (565, 35, 38, TEAL), (113, 95, 33, DARK), (313, 88, 40, GREY),
        (470, 80, 33, TEAL), (580, 110, 30, NAVY), (40, 153, 42, PALE), (135, 177, 40, GREY), (228, 132, 37, PLUM),
        (480, 185, 35, DARK), (18, 232, 32, PALE), (200, 252, 40, BROWN), (295, 283, 42, DARK), (375, 255, 40, PALE),
        (527, 258, 33, PLUM), (76, 293, 40, DARK), (432, 290, 40, NAVY), (610, 285, 30, GREY), (140, 322, 36, DARK)]
# ...and frame 400 (13.33 s) for the outer ring
FAR = [(105, 28, DARK), (155, 15, BROWN), (357, 8, PALE), (435, 18, PALE), (500, 38, NAVY), (585, 25, DARK),
       (33, 93, TEAL), (113, 117, GREY), (232, 78, GREY), (183, 145, NAVY), (307, 112, NAVY), (437, 90, TEAL),
       (537, 80, DARK), (595, 90, DARK), (310, 132, DARK), (20, 200, GREY), (120, 185, NAVY), (160, 218, NAVY),
       (250, 228, BROWN), (47, 240, TEAL), (107, 243, DARK), (180, 272, NAVY), (302, 257, NAVY), (440, 215, TEAL),
       (497, 203, DARK), (540, 240, BROWN), (52, 302, PLUM), (128, 300, PALE), (238, 302, DARK), (478, 293, TEAL),
       (620, 185, GREY), (590, 135, DARK)]


class Umbrellas:
    frames = 217
    start = 188

    def __init__(self):
        big = ground()
        self.mips = {2.0: big, 1.0: big.resize((big.width // 2, big.height // 2), Image.LANCZOS)}
        r = np.random.default_rng(77)
        people = []
        for sx, sy, rad, col in NEAR:
            x, y = screen_to_world(sx * 2, sy * 2, 10.67)
            people.append((x, y, rad * 2 / catmull(10.67, 1), col, 10.67))
        for sx, sy, col in FAR:
            x, y = screen_to_world(sx * 2, sy * 2, 13.33)
            if np.hypot(x, y) > 330 and all(np.hypot(x - p[0], y - p[1]) > 135 for p in people):
                people.append((x, y, r.uniform(78, 92), col, 13.33))
        cache = {}
        self.people = []
        for i, (x, y, rad, col, at) in enumerate(people):
            clear = col == GREY and i in (8, 1)
            if (col, clear, i % 3) not in cache:
                cache[(col, clear, i % 3)] = umbrella(col, 200 + len(cache), clear, sheen=0.8)
            speed = r.choice([-1, 1]) * r.uniform(4, 16)
            self.people.append((x, y, rad, cache[(col, clear, i % 3)], speed, at, r.uniform(0, 6.28)))
        self.red = umbrella('#c21a0d', 5, sheen=1.0)
        self.drops = r.uniform(0, 1, (520, 4))

    def person(self, frame_im, sx, sy, rad, sprite, angle, sway):
        if sx < -rad * 2 or sx > W + rad * 2 or sy < -rad * 2 or sy > H + rad * 2:
            return
        sh = int(rad * 3.0)
        shadow = Image.new('L', (max(4, sh // 4), max(4, sh // 4)), 0)
        q = shadow.width / 3.0
        ImageDraw.Draw(shadow).ellipse([q * 0.45, q * 0.55, q * 2.5, q * 2.6], fill=165)
        shadow = shadow.filter(ImageFilter.GaussianBlur(q * 0.16)).resize((sh, sh), Image.BILINEAR)
        frame_im.paste((5, 7, 10), (int(sx - sh / 2 + rad * 0.22), int(sy - sh / 2 + rad * 0.3)), shadow)
        tone = np.asarray(sprite.resize((1, 1), Image.BOX))[0, 0]
        mirror = Image.new('L', (max(4, int(rad)), max(4, int(rad * 1.5))), 0)
        ImageDraw.Draw(mirror).ellipse([mirror.width * .18, mirror.height * .16, mirror.width * .82, mirror.height * .84], fill=105)
        mirror = mirror.filter(ImageFilter.GaussianBlur(rad * 0.09)).resize((int(rad * 2), int(rad * 3)), Image.BILINEAR)
        frame_im.paste(tuple(int(v * 0.8) for v in tone[:3]), (int(sx - rad), int(sy + rad * 0.1)), mirror)
        d = ImageDraw.Draw(frame_im, 'RGBA')
        a = np.deg2rad(angle)
        for side, phase in ((-1, 0), (1, np.pi)):   # legs and shoes stepping out past the canopy
            step = max(0.0, np.sin(sway + phase))
            hx, hy = sx + side * rad * 0.2, sy + rad * 0.55
            fx, fy = hx + side * rad * 0.1 + np.sin(a) * rad * 0.2, sy + rad * (0.82 + 0.3 * step)
            d.line([(hx, hy), (fx, fy)], fill=(16, 18, 24, 235), width=max(1, int(rad * 0.13)))
            d.ellipse([fx - rad * 0.07, fy - rad * 0.05, fx + rad * 0.07, fy + rad * 0.12], fill=(12, 12, 15, 255))
        size = max(4, int(round(sprite.width * rad / 300)))
        sp = sprite.resize((size, size), Image.LANCZOS if size < 500 else Image.BICUBIC).rotate(-angle, Image.BICUBIC)
        frame_im.paste(sp, (int(round(sx - size / 2)), int(round(sy - size / 2))), sp)
        spray = np.random.default_rng(int(abs(sway) * 977) % (2 ** 31))
        sd = ImageDraw.Draw(frame_im, 'RGBA')
        for _ in range(int(min(90, 16 + rad * 0.45))):
            q, ang = spray.uniform(0, 1.12) ** 0.5, spray.uniform(0, 6.283)
            px, py = sx + q * rad * np.cos(ang), sy + q * rad * np.sin(ang)
            dot = max(0.5, rad * spray.uniform(0.004, 0.014))
            sd.ellipse([px - dot, py - dot, px + dot, py + dot], fill=(222, 232, 240, int(spray.uniform(30, 150))))
        warmth = float(np.clip(1 - sx / 620, 0, 1))
        if warmth > 0.03:                                    # shop light catches the side that faces it
            alpha = np.asarray(sp.getchannel('A'), np.float32) / 255
            ramp = np.clip(0.62 - (np.arange(size, dtype=np.float32) / size), 0, 1)[None, :] * 1.6
            tint = Image.fromarray((alpha * ramp * warmth * 75).astype(np.uint8))
            frame_im.paste((236, 160, 84), (int(round(sx - size / 2)), int(round(sy - size / 2))), tint)

    def frame(self, f):
        t = (self.start + f) / 30.0
        z, rx, ry, th = (catmull(t, i) for i in (1, 2, 3, 4))
        a = np.deg2rad(-th)
        k = 2.0 if z > 0.9 else 1.0
        ca, sa = np.cos(a) / z * k, np.sin(a) / z * k
        data = (ca, -sa, (EXT_X - drift(t) * N[0]) * k - ca * rx + sa * ry, sa, ca, (EXT_Y - drift(t) * N[1]) * k - sa * rx - ca * ry)
        im = self.mips[k].transform((W, H), Image.AFFINE, data, Image.BICUBIC).convert('RGB')
        b = np.deg2rad(th)

        def place(x, y):
            return rx + z * (x * np.cos(b) - y * np.sin(b)), ry + z * (x * np.sin(b) + y * np.cos(b))

        d = ImageDraw.Draw(im, 'RGBA')
        for u, v, w, q in self.drops[:260]:          # rain rings on the road
            age = (t * 1.6 + q) % 1.0
            x, y = (u - 0.5) * 2200 + drift(t) * N[0], (v - 0.5) * 1300 + drift(t) * N[1]
            sx, sy = place(x, y)
            rr = z * (3 + 17 * age)
            d.ellipse([sx - rr, sy - rr * 0.82, sx + rr, sy + rr * 0.82], outline=(178, 205, 225, int(90 * (1 - age))), width=1)
        glow = Image.new('L', (W, H), 0)
        gd = ImageDraw.Draw(glow)
        for j in range(16):
            gy = ry + z * (96 + j * 7)
            half = z * (62 - j * 3) * (0.7 + 0.3 * np.sin(j * 2.3 + t * 7))
            gx = rx + z * 6 * np.sin(j * 1.7 - t * 5)
            gd.line([(gx - half, gy), (gx + half, gy)], fill=max(0, 185 - j * 10), width=max(1, int(z * 4)))
        im.paste((170, 34, 26), (0, 0), glow.filter(ImageFilter.GaussianBlur(max(0.8, z * 2.2))))
        d = ImageDraw.Draw(im, 'RGBA')
        for x, y, rad, sprite, speed, at, ph in self.people:
            px, py = x + N[0] * speed * (t - at), y + N[1] * speed * (t - at)
            sx, sy = place(px, py)
            bob = np.sin(t * 5.2 + ph)
            self.person(im, sx + z * bob * 2.5, sy, rad * z, sprite, th + 7 * np.sin(t * 1.3 + ph), t * 5.2 + ph)
        self.person(im, rx + z * np.sin(t * 5.0) * 2.0, ry, 93 * z, self.red, th + 4 * np.sin(t * 1.1), t * 5.0)
        yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
        edge = np.clip((((xx - 620) / 640) ** 2 + ((yy - 320) / 360) ** 2 - 0.32) * 1.3, 0, 1)
        soft = im.filter(ImageFilter.GaussianBlur(2.6))
        im = Image.composite(soft, im, Image.fromarray((edge * 255).astype(np.uint8)))
        out = np.asarray(im, np.float32).copy()
        # falling rain, seen from above: short streaks pointing away from the middle
        rain = Image.new('L', (W, H), 0)
        rd = ImageDraw.Draw(rain)
        for u, v, w, q in self.drops:
            fall = (t * (1.1 + w) + q) % 1.0
            cx, cy = (u - 0.5) * W * 1.25, (v - 0.5) * H * 1.25
            grow = 1.25 - 0.3 * fall
            x0, y0 = W / 2 + cx * grow, H / 2 + cy * grow
            x1, y1 = W / 2 + cx * (grow - 0.02), H / 2 + cy * (grow - 0.02) + 9
            rd.line([(x0, y0), (x1, y1)], fill=int(30 + 70 * w), width=1)
        for u, v, w, q in self.drops[260:470]:
            y = (v * (H + 60) + t * (900 + 500 * w) + q * 300) % (H + 60) - 30
            x = (u * (W + 260) - y * 0.42) % (W + 80) - 40
            length = 14 + 22 * w
            rd.line([(x, y), (x - length * 0.42, y + length)], fill=int(34 + 50 * q), width=1)
        ra = np.asarray(rain, np.float32)[..., None] / 255
        out += ra * (np.array([196, 212, 224], np.float32) - out) * 0.8
        yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
        warm = np.exp(-(((xx + 40) / 520) ** 2 + ((yy - 430) / 330) ** 2))
        out += warm[..., None] * np.array([22, 9, -4], np.float32)
        shop = np.exp(-(((xx + 30) / 300) ** 2 + ((yy - 440) / 320) ** 2))      # shop light spilling in from the left
        out *= 1 + shop[..., None] * np.array([0.46, 0.27, 0.06], np.float32)
        r2 = ((xx - 600) / 700) ** 2 + ((yy - 330) / 430) ** 2
        out *= (1 - 0.34 * np.clip(r2 - 0.3, 0, 1.2))[..., None]
        out = out * 0.9 + np.array([10, 13, 16], np.float32)
        return bloom(out, 185, 6, 0.35)
