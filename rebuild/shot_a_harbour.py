"""Shot A, 0.000-6.267 s: the harbour at dusk with the green ferry. All coordinates are frame pixels at t=0.5."""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from common import W, H, rgb, noise, fbm, vgrad, bloom, over

S = 2                      # supersampling for static art
OX, OY = 90, 40            # margin around the frame for camera motion
CW, CH = W + 2 * OX, H + 2 * OY
WATER = 428                # waterline


def P(x, y):
    return ((x + OX) * S, (y + OY) * S)


def poly(d, pts, fill):
    d.polygon([P(*p) for p in pts], fill=fill)


def rect(d, x0, y0, x1, y1, fill):
    d.rectangle([P(x0, y0), P(x1, y1)], fill=fill)


def line(d, pts, fill, width=1.0):
    d.line([P(*p) for p in pts], fill=fill, width=max(1, int(width * S)), joint='curve')


def dot(d, x, y, r, fill):
    cx, cy = P(x, y)
    d.ellipse([cx - r * S, cy - r * S, cx + r * S, cy + r * S], fill=fill)


def down(layer):
    return np.asarray(layer.resize((CW, CH), Image.LANCZOS))


def blank():
    return Image.new('RGBA', (CW * S, CH * S), (0, 0, 0, 0))


def sky():
    base = vgrad(CW, CH, [(0, '#283749'), (60, '#2c3d51'), (120, '#3a4d61'), (190, '#6a7c8a'), (240, '#7f919d'),
                          (320, '#6c8292'), (460, '#4e5f6c')])
    ys = np.arange(CH)[:, None].astype(np.float32)
    big = fbm(CW, CH, 260, 70, 11, 5)
    wisps = fbm(CW, CH, 150, 26, 23, 4)
    dark = np.clip((big + 0.05) * 2.2, 0, 1) * np.clip((230 - ys) / 110, 0, 1)
    light = np.clip(wisps * 2.0, 0, 1) * np.exp(-((ys - 185) / 70) ** 2)
    base -= dark[..., None] * np.array([30, 34, 38], np.float32)
    lumps = fbm(CW, CH, 110, 42, 29, 5)
    base += (lumps * 26 * np.clip((215 - ys) / 90, 0, 1))[..., None] * np.array([0.9, 1.0, 1.08], np.float32)
    base += light[..., None] * np.array([16, 18, 19], np.float32)
    base += (fbm(CW, CH, 60, 30, 31, 3) * 6 * np.clip((260 - ys) / 120, 0, 1))[..., None]
    torn = fbm(CW, CH, 75, 24, 37, 5)
    base += (torn * 24 * np.clip((205 - ys) / 80, 0, 1))[..., None] * np.array([0.9, 1.0, 1.06], np.float32)
    base -= (np.clip(fbm(CW, CH, 340, 55, 39, 4) * 2, 0, 1) * np.clip((150 - ys) / 80, 0, 1) * 14)[..., None]
    return base


def ridge(pts, color, seed, rough):
    r = np.random.default_rng(seed)
    xs = np.arange(-OX, W + OX + 1, 6.0)
    ys = np.interp(xs, [p[0] for p in pts], [p[1] for p in pts])
    wob = noise(len(xs), 1, 7, 1, seed)[0] * rough + noise(len(xs), 1, 2.5, 1, seed + 1)[0] * rough * 0.45
    lay = blank()
    d = ImageDraw.Draw(lay)
    poly(d, list(zip(xs, ys + wob)) + [(W + OX, WATER), (-OX, WATER)], rgb(color) + (255,))
    a = down(lay).copy()
    tex = fbm(CW, CH, 46, 18, seed + 5, 4)
    gully = fbm(CW + CH, CH, 13, 90, seed + 11, 4)
    sheared = gully[np.arange(CH)[:, None], np.arange(CW)[None, :] + (np.arange(CH)[:, None] // 2)]
    a[..., :3] = np.clip(a[..., :3] + (tex * 12 + sheared * 9)[..., None], 0, 255).astype(np.uint8)
    return a


FAR_RIDGE = [(-90, 205), (0, 192), (70, 180), (150, 180), (205, 197), (262, 216), (330, 212), (420, 203), (468, 216),
             (522, 198), (565, 196), (625, 207), (690, 230), (760, 242), (840, 238), (882, 224), (935, 201), (985, 176),
             (1045, 172), (1112, 167), (1152, 165), (1212, 186), (1262, 216), (1370, 200)]
NEAR_RIDGE = [(-90, 262), (0, 248), (90, 236), (160, 232), (232, 258), (300, 246), (352, 264), (432, 243), (476, 220),
              (514, 238), (540, 283), (572, 268), (628, 250), (690, 234), (732, 233), (792, 248), (850, 262), (905, 270),
              (962, 258), (1002, 228), (1062, 217), (1114, 236), (1182, 226), (1244, 216), (1370, 250)]

WARM = ['#ffd9a0', '#ffc977', '#ffe8c4', '#ff9d5c']
COOL = ['#cfe6ff', '#eaf6ff', '#9cc9ff', '#bfeee6']


def windows(d, r, x0, top, x1, bottom, density, warm_share, step_x=4.5, step_y=5.0, size=(2.0, 1.6)):
    y = top + 3
    while y < bottom - 2:
        floor_lit = r.random()
        x = x0 + 2
        while x < x1 - 2:
            if r.random() < density * (0.35 + floor_lit):
                pal = WARM if r.random() < warm_share else COOL
                c = rgb(pal[r.integers(len(pal))])
                k = 0.55 + 0.45 * r.random()
                rect(d, x, y, x + size[0], y + size[1], tuple(int(v * k) for v in c) + (255,))
            x += step_x
        y += step_y


def skyline():
    r = np.random.default_rng(7)
    back, mid, towers = blank(), blank(), blank()
    d = ImageDraw.Draw(back)
    x = -OX
    while x < W + OX:
        w, top = r.integers(12, 30), r.integers(262, 372)
        rect(d, x, top, x + w, WATER, rgb(['#4c6072', '#52687a', '#465a6b'][r.integers(3)]) + (255,))
        windows(d, r, x, top, x + w, WATER - 8, 0.13, 0.35, 4, 5, (1.4, 1.2))
        x += w + r.integers(-3, 9)
    q = np.random.default_rng(83)
    for _ in range(240):                      # clustered mid-rise blocks between the named towers
        x = q.uniform(-OX, W + OX)
        w = int(q.integers(9, 26))
        swell = 0.5 + 0.5 * np.sin(x / 61.0) * np.sin(x / 137.0 + 1.3)
        top = int(q.uniform(322, 392) - 44 * swell * q.random())
        col = rgb(['#2e404f', '#384a59', '#263542', '#405363'][q.integers(4)])
        rect(d, x, top, x + w, WATER - 8, col + (255,))
        rect(d, x, top, x + 1.2, WATER - 8, tuple(min(255, v + 26) for v in col) + (255,))
        warm = q.random() < 0.6
        y = top + 3.0
        while y < WATER - 12:
            if q.random() < 0.62:
                c = rgb((WARM if warm else COOL)[q.integers(3)])
                k = q.uniform(0.35, 0.85)
                xx = x + 2.0
                while xx < x + w - 2:
                    if q.random() < 0.55:
                        rect(d, xx, y, xx + 1.6, y + 1.3, tuple(int(v * k) for v in c) + (255,))
                    xx += 3.0
            y += 3.6
    d = ImageDraw.Draw(mid)
    x = -OX
    while x < W + OX:
        w, top = r.integers(18, 46), int(r.triangular(312, 368, 402))
        col = rgb(['#24303b', '#2b3844', '#323f4b', '#1f2933'][r.integers(4)])
        rect(d, x, top, x + w, WATER, col + (255,))
        if r.random() < 0.5:
            rect(d, x + w * 0.2, top - r.integers(3, 10), x + w * 0.8, top, col + (255,))
        windows(d, r, x, top, x + w, WATER - 6, 0.46, 0.62, 4.5, 5.0, (2.6, 1.8))
        x += w + r.integers(-4, 6)
    x = -OX + 7
    while x < W + OX:
        w, top = r.integers(14, 34), int(r.triangular(345, 384, 412))
        col = rgb(['#1d2730', '#26313c', '#2d3a46'][r.integers(3)])
        rect(d, x, top, x + w, WATER, col + (255,))
        windows(d, r, x, top, x + w, WATER - 5, 0.42, 0.68, 4.0, 4.4, (1.8, 1.5))
        x += w + r.integers(1, 16)
    for _ in range(3200):
        x, y = r.uniform(-OX, W + OX), r.triangular(285, 400, 424)
        c = rgb((WARM + COOL)[r.integers(8)])
        k = r.uniform(0.6, 1.0)
        dot(d, x, y, r.uniform(0.6, 1.3), tuple(int(v * k) for v in c) + (255,))
    for x0, x1, top, warm in [(0, 42, 242, 0.7), (370, 408, 298, 0.5), (418, 465, 270, 0.75), (470, 512, 281, 0.7),
                              (494, 546, 263, 0.45), (543, 593, 281, 0.75), (776, 824, 287, 0.2), (1203, 1268, 255, 0.45),
                              (1060, 1105, 300, 0.4)]:
        rect(d, x0, top, x1, WATER, rgb('#27343f') + (255,))
        rect(d, x0 + (x1 - x0) * 0.62, top, x1, WATER, rgb('#1c2832') + (255,))      # shaded side
        windows(d, r, x0, top, x1, WATER - 6, 0.5, warm, 5, 5.5, (2.6, 1.8))
        y = top + 4.0
        while y < WATER - 10:                                                        # lit floor bands
            if r.random() < 0.34:
                c = rgb((WARM if r.random() < warm else COOL)[r.integers(3)])
                k = r.uniform(0.4, 0.8)
                rect(d, x0 + 2, y, x0 + 2 + (x1 - x0 - 4) * r.uniform(0.35, 1.0), y + 1.2, tuple(int(v * k) for v in c) + (255,))
            y += 5.5
        line(d, [(x0, top), (x1, top)], (150, 180, 196, 210), 1.0)
        if r.random() < 0.6:
            dot(d, x0 + (x1 - x0) * r.uniform(0.2, 0.8), top - 2, 1.4, (255, 96, 80, 255))
    # low-rise waterfront: lit floor bands and bright podiums give the shore its density
    x = -OX
    while x < W + OX:
        w, top = r.integers(22, 58), int(r.triangular(372, 392, 408))
        rect(d, x, top, x + w, WATER - 4, rgb(['#222c36', '#293641', '#323d47'][r.integers(3)]) + (255,))
        warm = r.random() < 0.7
        y = top + 3
        while y < WATER - 8:
            if r.random() < 0.55:
                c = rgb((WARM if warm else COOL)[r.integers(3)])
                k = r.uniform(0.45, 0.9)
                xx = x + 2
                while xx < x + w - 3:
                    seg = r.uniform(2, 9)
                    if r.random() < 0.7:
                        rect(d, xx, y, min(xx + seg, x + w - 2), y + 1.5, tuple(int(v * k) for v in c) + (255,))
                    xx += seg + r.uniform(1, 3)
            y += r.uniform(4, 6)
        x += w + r.integers(0, 12)
    for x0, x1, top in [(120, 165, 352), (172, 230, 366), (245, 292, 348), (612, 668, 342), (690, 742, 356),
                        (720, 772, 318), (905, 940, 344), (1010, 1052, 340), (1120, 1180, 358), (1272, 1330, 300)]:
        rect(d, x0, top, x1, WATER - 4, rgb('#2a3844') + (255,))
        windows(d, r, x0, top, x1, WATER - 6, 0.46, 0.55, 4.2, 4.6, (2.8, 1.5))
    d = ImageDraw.Draw(mid)
    g = np.random.default_rng(97)
    for _ in range(2600):                    # street-level glitter, thickest along the shore
        x, y = g.uniform(-OX, W + OX), g.triangular(322, 424, 426)
        c = rgb(['#ffb45e', '#ffd58a', '#fff3d6', '#ff7a50', '#e6f4ff', '#ffc977'][g.integers(6)])
        k = g.uniform(0.45, 1.0)
        dot(d, x, y, g.uniform(0.4, 1.0), tuple(int(v * k) for v in c) + (255,))
    d = ImageDraw.Draw(towers)
    # tall rounded tower with a lit crown
    body = [(299, 392), (300, 230), (303, 150), (309, 116), (318, 106), (348, 106), (357, 116), (363, 150), (367, 230), (369, 392)]
    poly(d, body, rgb('#44596b') + (255,))
    y = 114
    while y < 388:
        half = np.interp(y, [106, 116, 150, 230, 392], [16, 24, 30, 33, 35])
        xx = 333 - half + 2
        while xx < 333 + half - 3:
            if r.random() < 0.62:
                k = r.random() ** 1.7
                side = 1.0 - 0.45 * np.clip((xx - 318) / 45, 0, 1)        # the right face turns from the light
                c = tuple(int(v * side) for v in (86 + 130 * k, 112 + 116 * k, 134 + 104 * k)) + (255,)
                rect(d, xx, y, xx + 3.2, y + 2.0, c)
            xx += 4.8
        y += 5.2
    for xx in (309, 322, 344, 357):
        line(d, [(xx, 120), (xx + (xx - 333) * 0.06, 388)], rgb('#31424f') + (255,), 1.2)
    for y in range(132, 388, 34):                                   # refuge floors
        half = np.interp(y, [106, 116, 150, 230, 392], [16, 24, 30, 33, 35])
        line(d, [(333 - half, y), (333 + half, y)], (30, 44, 56, 255), 3.0)
    line(d, [(303, 150), (300, 230), (299, 392)], (150, 190, 208, 255), 1.4)
    for i, xx in enumerate(range(309, 361, 5)):
        line(d, [(xx, 108), (xx, 97 + abs(i - 5) * 1.0)], (236, 248, 255, 255), 2.0)
    line(d, [(309, 108), (358, 108)], (214, 236, 255, 255), 2.0)
    # glass tower right of centre
    poly(d, [(847, 392), (847, 224), (856, 218), (903, 220), (903, 392)], rgb('#3b5262') + (255,))
    windows(d, r, 849, 222, 901, 388, 0.55, 0.12, 4.6, 5.0, (3.0, 2.0))
    line(d, [(848, 223), (903, 220)], (170, 205, 220, 255), 1.5)
    # lattice tower
    poly(d, [(942, 392), (943, 262), (976, 205), (996, 203), (996, 392)], rgb('#2e4354') + (255,))
    windows(d, r, 946, 262, 992, 388, 0.12, 0.2, 5, 7)
    white = (232, 244, 255, 255)
    line(d, [(942, 392), (943, 262), (976, 205), (996, 203), (996, 392)], white, 2.2)
    for ya in (262, 305, 348):
        line(d, [(943, ya), (996, ya + 43)], white, 1.6)
        line(d, [(996, ya), (943, ya + 43)], white, 1.6)
    line(d, [(943, 262), (996, 262)], white, 1.2)
    line(d, [(943, 262), (996, 222)], white, 1.4)
    line(d, [(969, 214), (969, 178)], (170, 190, 205, 255), 1.0)
    line(d, [(975, 208), (975, 182)], (170, 190, 205, 255), 1.0)
    return down(back), down(mid), down(towers)


def shore():
    r = np.random.default_rng(19)
    lay = blank()
    d = ImageDraw.Draw(lay)
    rect(d, -OX, 414, W + OX, WATER, rgb('#222a31') + (255,))
    windows(d, r, -OX, 406, W + OX, WATER - 2, 0.3, 0.65, 5, 5, (2.4, 1.8))
    for _ in range(260):
        x, y = r.uniform(-OX, W + OX), r.uniform(418, 427)
        c = rgb(['#fff3d6', '#ffb45e', '#e6f4ff', '#ffd58a', '#ff6a4a'][r.integers(5)])
        dot(d, x, y, r.uniform(0.7, 1.9), c + (255,))
    for _ in range(150):                                   # hot lamps along the sea wall
        x = r.uniform(-OX, W + OX)
        y = r.normal(421, 2.2)
        c = rgb(['#fff6e0', '#ffffff', '#ffc06a', '#ffdf9e'][r.integers(4)])
        dot(d, x, y, r.uniform(1.0, 2.3), c + (255,))
    # the red wheel and a red sign
    cx, cy = 588, 397
    for k in range(12):
        a = k * np.pi / 6
        line(d, [(cx, cy), (cx + 27 * np.cos(a), cy + 27 * np.sin(a))], (170, 80, 88, 150), 0.7)
    d.ellipse([P(cx - 29, cy - 29), P(cx + 29, cy + 29)], outline=(255, 72, 80, 255), width=int(4.2 * S))
    dot(d, cx, cy, 4, (255, 120, 120, 255))
    poly(d, [(388, 415), (394, 407), (402, 409), (404, 417), (390, 419)], (232, 40, 40, 255))
    return down(lay)


def ferry_sprite():
    """282x92 design units, drawn large and resized per frame: open lit decks, thin pillars, passengers."""
    k = 3.0
    im = Image.new('RGBA', (int(290 * k), int(96 * k)), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    r = np.random.default_rng(5)
    R = lambda x0, y0, x1, y1, c: d.rectangle([x0 * k, (y0 + 6) * k, x1 * k, (y1 + 6) * k], fill=rgb(c) + (255,))
    Po = lambda pts, c: d.polygon([(x * k, (y + 6) * k) for x, y in pts], fill=rgb(c) + (255,))
    E = lambda x, y, rad, c: d.ellipse([(x - rad) * k, (y + 6 - rad) * k, (x + rad) * k, (y + 6 + rad) * k], fill=rgb(c) + (255,))
    # rounded hull, darker below, with the pale rubbing strake
    Po([(1, 61), (14, 59), (268, 59), (282, 60), (280, 70), (272, 79), (254, 84), (40, 85), (18, 80), (5, 71)], '#2c4a3a')
    Po([(7, 74), (276, 72), (272, 79), (254, 84), (40, 85), (18, 80)], '#1a2c25')
    R(2, 62, 280, 63.4, '#aab5ac')
    R(9, 70, 274, 70.8, '#3f6250')

    def deck(y0, y1, x0, x1, lights):
        """An open saloon: lit interior, people, then pillars and a rail in front."""
        R(x0, y0, x1, y1, '#4a4a40')
        x = x0 + 1.0
        while x < x1 - 4:
            span = r.uniform(5, 13)
            R(x, y0 + 1, min(x + span, x1 - 1), y1 - 2, lights[r.integers(len(lights))])
            x += span + r.uniform(0.6, 2.0)
        for _ in range(46):
            px, tall = r.uniform(x0 + 3, x1 - 3), r.uniform(3.6, 7.0)
            shade = ['#2a2622', '#3d3028', '#4a3b30', '#1f2628'][r.integers(4)]
            R(px - 1.1, y1 - tall + 1.6, px + 1.1, y1, shade)
            E(px, y1 - tall + 0.6, 1.15, shade)
        x = x0
        while x <= x1:
            R(x - 0.55, y0, x + 0.55, y1, '#c4cdc8')
            x += 11.4
        R(x0, y1 - 4.2, x1, y1 - 3.5, '#b8c2bd')
        for x in np.arange(x0 + 2.8, x1, 3.8):
            R(x, y1 - 3.8, x + 0.45, y1, '#8b9893')

    deck(44, 59, 8, 272, ['#ffe2a6', '#fff2cf', '#e9fbf2', '#cdeee6', '#ffd184'])
    R(5, 41.5, 276, 44.2, '#d5dcd7')                                        # deck edge
    R(8, 36.5, 272, 41.5, '#8f9c99')
    R(108, 36.8, 176, 43.2, '#dfe4de')                                      # name board
    for i in range(4):
        x = 116 + i * 14
        for _ in range(7):
            xa, ya = x + r.uniform(0, 7), 37.8 + r.uniform(0, 4)
            R(xa, ya, xa + r.uniform(0.8, 3.5), ya + 0.8, '#2c4a40')
    deck(21, 36.5, 14, 264, ['#ffdc9c', '#ffeec4', '#ffcf86', '#d8efe6'])
    R(9, 18, 269, 21.6, '#cdd5d2')                                          # roof
    R(9, 21.6, 269, 22.6, '#4f625d')
    for x0 in (22, 214):                                                    # wheelhouses
        Po([(x0 - 3, 8), (x0 + 3, 3.5), (x0 + 43, 3.5), (x0 + 49, 8)], '#4d776a')
        R(x0, 8, x0 + 46, 18, '#93a39f')
        for x in range(x0 + 3, x0 + 42, 8):
            R(x, 9.5, x + 5.6, 14.5, '#f0e3b6' if r.random() < 0.6 else '#5b6d70')
    R(122, -3, 149, 18, '#14191b')
    R(122, 13, 149, 16, '#3c4548')
    star = []
    for i in range(10):
        a, rad = -np.pi / 2 + i * np.pi / 5, 6.2 if i % 2 == 0 else 2.6
        star.append((135.5 + rad * np.cos(a), 6 + rad * np.sin(a)))
    Po(star, '#eef3f0')
    for x in (80, 100, 170, 194):                                           # vents
        R(x, 7, x + 4.2, 18, '#7f8c88')
        R(x - 1, 5.5, x + 5.2, 8, '#a3afab')
    for x, top in ((10, 6), (105, -5), (182, -5), (272, 6)):
        R(x, top, x + 0.7, 18, '#a7b2ae')
    for x in range(30, 262, 34):                                            # life rings
        E(x, 52, 2.3, '#c05a3c')
        E(x, 52, 1.0, '#5a5348')
    return im


def post_sprite():
    """Foreground lamp post, in screen pixels at t=0.5."""
    im = Image.new('RGBA', (W * 2, H * 2), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    Q = lambda pts, c: d.polygon([(x * 2, y * 2) for x, y in pts], fill=c)
    dark, edge = (30, 29, 33, 255), (58, 44, 38, 255)
    Q([(38, -20), (146, -20), (140, 660), (50, 660)], (36, 33, 36, 255))
    Q([(38, -20), (60, -20), (68, 660), (50, 660)], dark)
    Q([(122, -20), (146, -20), (140, 660), (120, 660)], edge)
    Q([(2, 140), (40, 118), (40, 200), (2, 222)], dark)
    Q([(20, 100), (156, 92), (156, 112), (20, 122)], dark)
    Q([(28, 290), (156, 278), (156, 296), (28, 308)], dark)
    for y in (20, 250, 470, 590):
        Q([(36, y), (148, y - 6), (148, y + 12), (36, y + 18)], (22, 21, 25, 255))
    for a, b in [((150, 72), (330, -4)), ((150, 96), (380, -2)), ((40, 246), (-10, 300)), ((40, 262), (-10, 332))]:
        d.line([(a[0] * 2, a[1] * 2), (b[0] * 2, b[1] * 2)], fill=(24, 24, 28, 255), width=8)
    Q([(100, 214), (150, 214), (146, 224), (104, 224)], dark)
    d.rounded_rectangle([108 * 2, 222 * 2, 143 * 2, 276 * 2], 16, fill=(255, 176, 84, 255))
    d.rounded_rectangle([114 * 2, 230 * 2, 137 * 2, 268 * 2], 12, fill=(255, 226, 150, 255))
    Q([(106, 276), (146, 276), (138, 286), (114, 286)], dark)
    im = im.resize((W, H), Image.LANCZOS).filter(ImageFilter.GaussianBlur(1.6))
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    glow = np.exp(-(((xx - 125) / 46) ** 2 + ((yy - 250) / 56) ** 2))
    return np.asarray(im).copy(), glow


class Harbour:
    frames = 188

    def __init__(self):
        world = sky()
        far = ridge(FAR_RIDGE, '#40596b', 3, 5.0)
        world = over(world, far)
        ys = np.arange(CH, dtype=np.float32)[:, None] - OY
        mist = np.clip(np.exp(-((ys - 244) / 26) ** 2) * (0.75 + 0.6 * fbm(CW, CH, 190, 26, 41, 3)), 0, 1)
        world += mist[..., None] * (np.array(rgb('#8197a6'), np.float32) - world) * 0.72
        world = over(world, ridge(NEAR_RIDGE, '#3d5466', 9, 4.0))
        mist2 = np.clip(np.exp(-((ys - 292) / 30) ** 2) * (0.6 + 0.8 * fbm(CW, CH, 150, 22, 43, 3)), 0, 1)
        world += mist2[..., None] * (np.array(rgb('#788e9e'), np.float32) - world) * 0.6
        wisp = np.clip(fbm(CW, CH, 210, 14, 47, 4) * 2.2 - 0.1, 0, 1) * np.exp(-((ys - 232) / 44) ** 2)
        world += (wisp * 0.42)[..., None] * (np.array(rgb('#8a9fae'), np.float32) - world)
        back, mid, towers = skyline()
        world = over(world, back)
        haze = np.clip((ys - 250) / 90, 0, 1) * np.clip((410 - ys) / 60, 0, 1)
        world += (haze * 0.16)[..., None] * (np.array(rgb('#7b8e9b'), np.float32) - world)
        world = over(world, mid)
        veil = np.clip(fbm(CW, CH, 120, 34, 71, 4) * 1.6 + 0.25, 0, 1) * np.exp(-((ys - 318) / 46) ** 2)
        world += (veil * 0.34)[..., None] * (np.array(rgb('#8093a1'), np.float32) - world)
        world = over(world, towers)
        world = over(world, shore())
        glow = np.exp(-((ys - 408) / 34) ** 2)
        world += glow[..., None] * np.array([16, 10, 3], np.float32)
        lit = np.clip((ys - 300) / 40, 0, 1) * np.clip((WATER - ys) / 6 + 1, 0, 1)
        world *= 1 + (lit * np.clip((world.max(axis=2) - 120) / 80, 0, 1) * 0.22)[..., None]
        district = fbm(CW, CH, 90, 46, 87, 3)                        # warm and cool patches across the city
        inside = (np.clip((ys - 268) / 40, 0, 1) * np.clip((WATER - ys) / 10, 0, 1))[..., None]
        world += inside * np.clip(district, -0.6, 0.6)[..., None] * np.array([34, 4, -14], np.float32)
        world *= 1 + inside * np.clip(fbm(CW, CH, 34, 60, 89, 3), -0.6, 0.6)[..., None] * 0.34
        self.city = bloom(world, 150, 6, 0.7)
        # reflection source: the city flipped about the waterline, stretched downwards
        wl = WATER + OY
        rows = CH - wl
        src = np.clip(wl - 1 - (np.arange(rows) / 1.18).astype(int), 0, wl - 1)
        refl = self.city[src]
        blur = Image.fromarray(np.clip(refl, 0, 255).astype(np.uint8)).filter(ImageFilter.BoxBlur(1))
        blur = blur.resize((CW, rows // 5), Image.BOX).resize((CW, rows), Image.BICUBIC)   # smear vertically
        self.refl = np.asarray(blur, np.float32)
        yy = np.arange(rows, dtype=np.float32)
        self.base = vgrad(CW, rows, [(0, '#3b4750'), (30, '#384853'), (90, '#2f3f4b'), (210, '#293947'), (260, '#24323f')])
        self.fade = (0.72 * np.exp(-yy / 200))[:, None, None]
        self.ripple = fbm(CW + 400, rows + 300, 38, 3.2, 51, 3)
        self.ripple2 = fbm(CW + 400, rows + 300, 120, 9, 57, 3)
        r = np.random.default_rng(61)
        self.streaks = [(x, col, width, strength) for x, col, width, strength in [
            (1038, '#dfeeff', 5, 1.0), (1052, '#a9c4dd', 3, 0.6), (1132, '#e8f4ff', 6, 1.0), (1154, '#cfe4f6', 4, 0.9),
            (1243, '#ffb268', 4, 0.8), (590, '#ff5560', 11, 0.65), (520, '#ffa95a', 4, 0.7), (466, '#ffcf8a', 5, 0.5),
            (975, '#d5e8ff', 6, 0.45), (333, '#bcd6ee', 14, 0.35), (640, '#ffd9a0', 3, 0.45), (870, '#cfe6ff', 8, 0.3)]]
        self.streaks += [(float(r.uniform(-60, W + 60)), ['#ffd9a0', '#cfe6ff', '#ffb45e'][r.integers(3)],
                          float(r.uniform(1.5, 3.5)), float(r.uniform(0.15, 0.4))) for _ in range(46)]
        self.spark = noise(CW, rows * 2, 5, 2.2, 67)
        fa = np.asarray(ferry_sprite()).astype(np.float32)
        fa[..., :3] *= np.array([0.78, 0.8, 0.82], np.float32)
        self.ferry = Image.fromarray(fa.astype(np.uint8))
        self.post, self.glow = post_sprite()
        self.drops = r.uniform(0, 1, (900, 4))

    # ---- per frame ----
    def water(self, t):
        rows = self.base.shape[0]
        yy = np.arange(rows, dtype=np.float32)[:, None]
        xx = np.arange(CW, dtype=np.float32)[None, :]
        amp = 1.0 + yy / 28
        disp = amp * (np.sin(yy * 0.83 + t * 3.1 + xx * 0.021) + 0.7 * np.sin(yy * 0.37 - t * 2.2 - xx * 0.013))
        ix = np.clip(xx + disp, 0, CW - 1).astype(np.int32)
        iy = np.arange(rows)[:, None]
        out = self.base * (1 - self.fade) + self.refl[iy, ix] * self.fade
        for x, col, width, strength in self.streaks:
            wig = (1.0 + yy[:, 0] / 45) * (np.sin(yy[:, 0] * 0.55 + t * 4.0 + x) + 0.6 * np.sin(yy[:, 0] * 1.3 - t * 5.0 + x * 0.7))
            dist = (xx - (x + OX + wig[:, None])) / width
            broken = np.clip(0.55 + 1.1 * self.spark[(np.arange(rows) + int(t * 22) + int(x)) % (rows * 2), int(x + OX) % CW], 0, 1)
            a = np.exp(-dist ** 2) * (strength * np.exp(-yy / 150) * broken[:, None])
            out += a[..., None] * (np.array(rgb(col), np.float32) - out) * 0.85
        sx, sy = int(t * 14) % 300, int(t * 9) % 250
        rip = self.ripple[sy:sy + rows, sx:sx + CW]
        rip2 = self.ripple2[250 - sy:250 - sy + rows, 300 - sx:300 - sx + CW]
        depth = np.clip(0.35 + yy / 110, 0, 1.25)
        out += ((np.clip(rip, -0.6, 0.8) * 25 + rip2 * 12) * depth)[..., None] * np.array([0.82, 0.95, 1.05], np.float32)
        phase = 2 * np.pi * 34 * np.log1p(yy / 46) + rip2 * 5 + np.sin(xx * 0.017 + t) * 1.3 - t * 7
        out *= (1 + 0.11 * np.sin(phase) * np.clip(yy / 26, 0, 1) * np.clip(0.6 + rip, 0, 1.3))[..., None]
        return out

    def small_boat(self, d, x, y, w, lit):
        d.polygon([(x, y), (x + w, y - 1), (x + w - 6, y + 9), (x + 6, y + 10)], fill=(28, 52, 42, 255))
        d.rectangle([x + 8, y - 8, x + w - 10, y], fill=(150, 160, 156, 255) if lit else (44, 52, 58, 255))
        if lit:
            for k in range(int((w - 24) / 6)):
                d.rectangle([x + 11 + k * 6, y - 6, x + 14 + k * 6, y - 2], fill=(255, 224, 160, 255))

    def frame(self, f):
        t = f / 30.0
        u = (t - 0.5) / 5.5
        world = self.city.copy()
        wl = WATER + OY
        world[wl:] = self.water(t)
        # ferry position and size (measured from the reference at 0.5 s and 6 s)
        cx = 444 + 61.5 * (t - 0.5) + OX
        width = 282 * (1 + 0.318 * u)
        sc = width / 282
        sp = self.ferry.resize((max(1, int(290 * sc)), max(1, int(96 * sc))), Image.LANCZOS)
        left, top = cx - width / 2, 440 + OY - 6 * sc + 1.2 * np.sin(t * 2.1) + 5 * u
        water_y = top + 90 * sc
        layer = Image.new('RGBA', (CW, CH), (0, 0, 0, 0))
        # reflection
        rf = sp.transpose(Image.FLIP_TOP_BOTTOM).resize((sp.width, int(sp.height * 0.8)), Image.BILINEAR)
        rf = np.asarray(rf).copy()
        yy = np.arange(rf.shape[0])
        shift = (2.2 + yy / 9) * np.sin(yy * 0.9 + t * 5)
        for i in range(rf.shape[0]):
            rf[i] = np.roll(rf[i], int(shift[i]), axis=0)
        rf[..., 3] = (rf[..., 3] * (0.55 * np.clip(1 - yy / rf.shape[0], 0, 1))[:, None]).astype(np.uint8)
        layer.alpha_composite(Image.fromarray(rf), (int(left), int(water_y - 5 * sc)))
        d = ImageDraw.Draw(layer)
        # wake: broken foam trailing to the left
        r = np.random.default_rng(1000 + f // 2)
        for _ in range(900):
            k = r.random() ** 1.5
            x = left + 30 * sc - k * 300 * sc
            y = water_y - 8 * sc + r.normal(0, 1.8 + 8 * k) * sc
            a = int(200 * (1 - k) * r.random() + 18)
            d.line([(x, y), (x + r.uniform(3, 11) * sc, y)], fill=(196, 214, 222, a), width=1 + int(r.random() > 0.75))
        for _ in range(520):
            k = r.random()
            x = left + (8 - 190 * k) * sc + r.normal(0, 7)
            y = water_y - 9 * sc + r.normal(0, 1.5 + 4 * k) * sc
            d.ellipse([x, y, x + r.uniform(3, 9), y + r.uniform(1.4, 3.2)], fill=(214, 228, 234, int(225 * (1 - k) * r.random() + 22)))
        layer.alpha_composite(sp, (int(left), int(top)))
        for _ in range(130):
            x = left + r.uniform(20, 275) * sc
            y = water_y - 5 * sc + r.normal(0, 1.6) * sc
            d.line([(x, y), (x + r.uniform(2, 8), y)], fill=(214, 228, 232, int(r.uniform(40, 170))), width=1)
        for _ in range(420):                      # churned foam along the waterline, thickest at both ends
            q = r.random()
            x = left + (10 + 262 * q) * sc
            y = water_y - 7 * sc + r.normal(0, 1.6) * sc
            a = int(200 * (0.25 + 0.75 * abs(2 * q - 1) ** 2) * r.random())
            d.ellipse([x, y, x + r.uniform(2, 8), y + r.uniform(1, 2.6)], fill=(224, 236, 240, a))
        self.small_boat(d, 1080 - 15.4 * (t - 0.5) + OX, 438 + OY, 86, True)
        self.small_boat(d, 140 + 4 * (t - 0.5) + OX, 430 + OY, 76, False)
        arr = np.asarray(layer)
        world = over(world, arr)
        # warm light spilling from the cabin
        gx, gy = cx, top + 46 * sc
        x0, x1 = int(max(0, gx - 260)), int(min(CW, gx + 260))
        y0, y1 = int(gy - 70), int(min(CH, gy + 90))
        yy2, xx2 = np.mgrid[y0:y1, x0:x1].astype(np.float32)
        g = np.exp(-(((xx2 - gx) / (width * 0.52)) ** 2 + ((yy2 - gy) / (30 * sc)) ** 2))
        world[y0:y1, x0:x1] += g[..., None] * np.array([34, 24, 10], np.float32)
        below = np.exp(-(((xx2 - gx) / (width * 0.3)) ** 2 + ((yy2 - water_y - 30 * sc) / (20 * sc)) ** 2))
        broken = np.clip(np.sin(yy2 * 1.25 - t * 6 + np.sin(xx2 * 0.09) * 2.4) * 1.4 + 0.25, 0, 1)
        world[y0:y1, x0:x1] += (below * broken)[..., None] * np.array([78, 76, 60], np.float32)
        # camera: slow pan right and down with a slight push in
        z = 1.0
        px, py = 49 * u, 19 * u
        data = (1 / z, 0, OX + px + 640 * (1 - 1 / z), 0, 1 / z, OY + py + 320 * (1 - 1 / z))
        im = Image.fromarray(np.clip(world, 0, 255).astype(np.uint8))
        out = np.asarray(im.transform((W, H), Image.AFFINE, data, Image.BICUBIC), np.float32).copy()
        # fine rain
        rain = Image.new('L', (W, H), 0)
        rd = ImageDraw.Draw(rain)
        for a, b, c, e in self.drops:
            y = (b * (H + 40) + t * (420 + 260 * c)) % (H + 40) - 20
            x = (a * (W + 120) - y * 0.16) % (W + 60) - 30
            length = 6 + 10 * c
            rd.line([(x, y), (x - length * 0.16, y + length)], fill=int(14 + 34 * e), width=1)
        ra = np.asarray(rain, np.float32)[..., None] / 255
        out += ra * (np.array([190, 208, 222], np.float32) - out) * 0.9
        out = bloom(out, 196, 6, 0.38)
        # foreground post slides out to the left
        dx = int(round(-172 * (t - 0.5)))
        if dx > -175:
            post = np.zeros((H, W, 4), np.uint8)
            glow = np.zeros((H, W), np.float32)
            if dx >= 0:
                post[:, dx:], glow[:, dx:] = self.post[:, :W - dx], self.glow[:, :W - dx]
            else:
                post[:, :W + dx], glow[:, :W + dx] = self.post[:, -dx:], self.glow[:, -dx:]
            out = over(out, post)
            out += glow[..., None] * np.array([120, 70, 22], np.float32)
        return out
