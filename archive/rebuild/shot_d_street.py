"""Shot D, 19.5-20 s: from behind a grey-haired man at a tram window, a neon street sliding past in the rain.

Coordinates are frame pixels of the reference at frame 585 (1280x640). Needs a CJK font (fonts-noto-cjk)."""
import glob

import os

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
from common import W, H, noise, fbm, vgrad, bloom, over
from weather import Curtains, WetGlass, scatter

WIDE = 1560
PAD = 24
S = 2


def font(size, bold=False):
    for pat, index in ((f"/usr/share/fonts/**/NotoSansCJK-{'Bold' if bold else 'Regular'}.ttc", 3),
                       ('/usr/share/fonts/**/wqy-zenhei.ttc', 0)):
        hit = glob.glob(pat, recursive=True)
        if hit:
            return ImageFont.truetype(hit[0], size, index=index)
    raise SystemExit('no Chinese font found: install fonts-noto-cjk')


def text(d, box, s, color, bold=True, vertical=False):
    """Fit a word into box, one character per cell so signs keep their spacing."""
    x0, y0, x1, y1 = box
    n = len(s)
    if vertical:
        cell = (y1 - y0) / n
        f = font(int(min(cell * 0.96, x1 - x0) * S), bold)
        for i, ch in enumerate(s):
            d.text(((x0 + x1) / 2 * S, (y0 + cell * (i + 0.5)) * S), ch, font=f, fill=color, anchor='mm')
        return
    if s.isascii():
        f = font(int((y1 - y0) * S), bold)
        l, t, r, b = f.getbbox(s)
        tmp = Image.new('RGBA', (r - l, b - t))
        ImageDraw.Draw(tmp).text((-l, -t), s, font=f, fill=color)
        d._image.alpha_composite(tmp.resize((int((x1 - x0) * S), int((y1 - y0) * S)), Image.LANCZOS), (int(x0 * S), int(y0 * S)))
        return
    cell = (x1 - x0) / n
    f = font(int(min(cell * 0.96, y1 - y0) * S), bold)
    for i, ch in enumerate(s):
        d.text(((x0 + cell * (i + 0.5)) * S, (y0 + y1) / 2 * S), ch, font=f, fill=color, anchor='mm')


def canvas():
    im = Image.new('RGBA', (WIDE * S, H * S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d._image = im
    return im, d


def done(im):
    return np.asarray(im.resize((WIDE, H), Image.LANCZOS))


def box(d, b, color):
    d.rectangle([v * S for v in b], fill=color)


def buildings():
    base = vgrad(WIDE, H, [(0, '#1b2a31'), (260, '#141d22'), (430, '#101619'), (520, '#1d292d'), (640, '#141c20')])
    base += (fbm(WIDE, H, 90, 60, 401) * 9 + noise(WIDE, H, 3, 14, 402) * 3)[..., None]
    im, d = canvas()
    r = np.random.default_rng(11)

    def window(x, y, w, h, glow, bars=3, blinds=False):
        box(d, (x - 4, y - 4, x + w + 4, y + h + 4), (10, 15, 18, 255))
        box(d, (x, y, x + w, y + h), glow + (255,))
        if blinds:
            for k in range(3, h, 6):
                box(d, (x, y + k, x + w, y + k + 2), (20, 14, 10, 170))
        for k in range(1, bars):
            box(d, (x + w * k / bars - 1, y, x + w * k / bars + 1, y + h), (14, 20, 24, 255))
        box(d, (x, y + h * 0.45, x + w, y + h * 0.45 + 2), (14, 20, 24, 255))

    window(296, -4, 88, 76, (138, 158, 152), 2, True)
    window(408, 22, 148, 98, (84, 140, 136), 4)
    window(336, 180, 44, 118, (150, 92, 48), 1, True)
    window(30, -10, 90, 60, (70, 104, 106))
    for x, y, w, h, c in ((592, 228, 52, 90, (156, 88, 46)), (760, 118, 40, 66, (178, 108, 52)), (820, 116, 40, 62, (112, 138, 132)),
                          (756, 238, 70, 74, (44, 80, 76)), (900, 122, 34, 58, (64, 88, 92)), (986, 150, 30, 74, (132, 76, 44)),
                          (1208, 190, 52, 60, (90, 112, 128)), (1270, 250, 40, 66, (148, 96, 54)), (332, 504, 52, 36, (146, 176, 156))):
        window(x, y, w, h, c, 2, h > 70)
    for x in range(1330, 1540, 74):
        for y in range(60, 320, 86):
            window(x, y, 44, 56, (120, 84, 50) if r.random() < 0.4 else (40, 62, 74), 2)
    # balconies, pipes and ledges
    for x0, x1, y in ((742, 872, 190), (742, 872, 66), (588, 660, 322), (940, 1030, 130), (940, 1030, 240), (1180, 1300, 292),
                      (590, 690, 40)):
        box(d, (x0, y, x1, y + 5), (7, 11, 13, 255))
        box(d, (x0, y - 34, x1, y - 31), (7, 11, 13, 255))
        for x in range(x0, x1, 11):
            box(d, (x, y - 32, x + 2, y), (8, 12, 14, 255))
    for x in (270, 586, 738, 880, 946, 1036, 1190, 1300):
        box(d, (x, 0, x + 7, 470), (9, 13, 16, 255))
        box(d, (x + 7, 0, x + 9, 470), (48, 66, 70, 150))
    for y in (140, 344):
        box(d, (0, y, WIDE, y + 7), (8, 12, 14, 220))
    for y in (44, 66, 96, 150):
        d.line([(880 * S, y * S), (WIDE * S, (y + 90) * S)], fill=(5, 8, 10, 220), width=3)
    q = np.random.default_rng(71)
    for x0 in range(330, 1540, 96):
        for row, y in enumerate((64, 150, 248, 344)):
            if q.random() < 0.28:
                continue
            x = x0 + int(q.integers(-14, 15))
            wide = int(q.integers(48, 84))
            if q.random() < 0.55:                                  # a small lit or dark room behind the railing
                glow = [(150, 90, 46), (170, 112, 60), (60, 104, 104), (34, 52, 60), (24, 36, 44)][q.integers(5)]
                box(d, (x + 8, y - 56, x + wide - 8, y - 4), glow + (235,))
                for k in range(x + 8, x + wide - 8, 13):
                    box(d, (k, y - 56, k + 2, y - 4), (10, 14, 17, 255))
            box(d, (x - 4, y - 2, x + wide + 4, y + 4), (8, 12, 14, 255))
            box(d, (x - 4, y + 4, x + wide + 4, y + 6), (62, 82, 84, 170))
            box(d, (x, y - 30, x + wide, y - 28), (12, 18, 20, 255))
            for k in range(x, x + wide, 7):
                box(d, (k, y - 30, k + 1.6, y - 2), (9, 14, 16, 255))
            if q.random() < 0.3:
                ax = x + q.uniform(0, wide - 26)
                box(d, (ax, y + 10, ax + 26, y + 28), (38, 50, 54, 255))
                box(d, (ax + 3, y + 13, ax + 17, y + 25), (16, 24, 28, 255))
    # lamp post
    box(d, (884, 130, 890, 560), (44, 40, 32, 255))
    d.line([(887 * S, 208 * S), (950 * S, 176 * S), (1012 * S, 170 * S)], fill=(44, 40, 32, 255), width=4 * S)
    box(d, (882, 205, 896, 226), (210, 160, 90, 255))
    d.ellipse([996 * S, 162 * S, 1028 * S, 178 * S], fill=(255, 214, 150, 255))
    # the shop floor: awnings, doorways, people under umbrellas
    box(d, (420, 440, 1420, 462), (16, 26, 28, 255))
    for x0, x1 in ((752, 800), (868, 972), (1190, 1250), (610, 650)):
        box(d, (x0, 424, x1, 556), (112, 66, 34, 210))
        box(d, (x0 + 6, 424, x0 + 9, 556), (20, 14, 10, 255))
    for x in (744, 968):
        box(d, (x, 446, x + 7, 552), (255, 186, 96, 255))
    for x, y in ((770, 462), (936, 446)):
        d.ellipse([(x - 16) * S, (y - 16) * S, (x + 16) * S, (y + 16) * S], fill=(248, 208, 140, 255))
        text(d, (x - 10, y - 11, x + 10, y + 11), '押', (60, 30, 12, 255))
    box(d, (830, 420, 906, 440), (84, 26, 22, 255))
    text(d, (836, 421, 900, 439), '售票處', (240, 170, 120, 255))
    for _ in range(70):
        x, y, k = r.uniform(380, 1500), r.uniform(505, 600), r.uniform(0.7, 1.2)
        shade = tuple(int(v * r.uniform(0.6, 1.5)) for v in (13, 20, 23))
        d.ellipse([(x - 7 * k) * S, (y - 24 * k) * S, (x + 7 * k) * S, (y - 10 * k) * S], fill=shade + (255,))
        d.rounded_rectangle([(x - 10 * k) * S, (y - 12 * k) * S, (x + 10 * k) * S, (y + 40 * k) * S], 7 * S, fill=shade + (255,))
        if r.random() < 0.45:
            d.pieslice([(x - 28 * k) * S, (y - 46 * k) * S, (x + 28 * k) * S, (y - 6 * k) * S], 180, 360, fill=(8, 13, 16, 255))
            d.arc([(x - 28 * k) * S, (y - 46 * k) * S, (x + 28 * k) * S, (y - 6 * k) * S], 190, 350, fill=(92, 110, 110, 190), width=S)
    for x, y in ((420, 560), (648, 548), (668, 556)):
        for _ in range(60):
            px, py = x + r.normal(0, 13), y + r.normal(0, 8)
            d.ellipse([(px - 4) * S, (py - 3) * S, (px + 4) * S, (py + 3) * S], fill=(int(r.uniform(30, 60)), int(r.uniform(70, 120)), 44, 255))
    out = over(base, done(im))
    # light spilling on the wet street
    street = noise(WIDE, 200, 4, 46, 403)
    out[440:640] += np.clip(street - 0.35, 0, 1)[..., None] * np.array([70, 62, 46], np.float32) * np.linspace(0.2, 1, 200)[:, None, None]
    return out


def left_signs():
    im, d = canvas()
    box(d, (646, -20, 708, 280), (170, 212, 192, 255))
    box(d, (651, -20, 703, 276), (206, 232, 214, 255))
    text(d, (651, -14, 703, 270), '廣發辦館', (36, 96, 74, 255), False, True)
    box(d, (647, 282, 707, 328), (24, 92, 62, 255))
    text(d, (653, 293, 701, 318), 'KWONG FAT', (190, 255, 210, 255))
    box(d, (424, 366, 778, 430), (26, 22, 16, 240))
    text(d, (434, 372, 686, 424), '廣發辦館', (196, 148, 70, 255), False)
    text(d, (689, 385, 766, 400), 'KWONG FAT', (232, 190, 100, 255))
    box(d, (296, 378, 418, 436), (44, 20, 12, 240))
    text(d, (312, 394, 408, 416), 'TAI SHING', (255, 168, 70, 255))
    box(d, (780, 366, 1018, 412), (226, 212, 184, 255))
    text(d, (802, 370, 950, 408), '星輝戲院', (96, 44, 24, 255), False)
    text(d, (958, 383, 1006, 396), 'CINEMA', (130, 80, 50, 255))
    for x in range(790, 1012, 14):
        d.ellipse([(x - 3) * S, 413 * S, (x + 3) * S, 419 * S], fill=(255, 214, 130, 255))
    return done(im)


def right_signs():
    im, d = canvas()
    box(d, (1060, 24, 1146, 366), (112, 14, 14, 235))
    for inset, col, w in ((5, (255, 60, 44, 255), 3), (12, (255, 120, 90, 220), 1)):
        d.rectangle([(1060 + inset) * S, (24 + inset) * S, (1146 - inset) * S, (366 - inset) * S], outline=col, width=w * S)
    text(d, (1070, 50, 1138, 332), '星輝戲院', (255, 104, 78, 255), False, True)
    text(d, (1070, 342, 1136, 362), 'CINEMA', (255, 232, 222, 255))
    star = [((1076 + rad * np.sin(a)) * S, (30 - rad * np.cos(a)) * S)
            for i, a in enumerate(np.arange(10) * np.pi / 5) for rad in (24 if i % 2 == 0 else 10,)]
    d.line(star + star[:1], fill=(225, 245, 238, 255), width=2 * S, joint='curve')
    box(d, (1155, 114, 1191, 312), (206, 220, 204, 255))
    text(d, (1157, 120, 1189, 306), '和記五金', (30, 52, 40, 255), False, True)
    box(d, (1155, 316, 1193, 342), (20, 70, 46, 255))
    text(d, (1160, 321, 1188, 337), 'KEE', (200, 255, 214, 255))
    text(d, (1064, 376, 1168, 398), '和記五金', (168, 120, 66, 255), False)
    text(d, (1171, 381, 1212, 393), 'WO KEE', (190, 150, 90, 255))
    box(d, (1215, 362, 1340, 398), (220, 202, 172, 255))
    text(d, (1222, 366, 1334, 395), '明珠冰室', (110, 46, 24, 255), False)
    box(d, (1228, 420, 1290, 436), (120, 30, 24, 255))
    return done(im)


HEAD = [(-24, 200), (10, 156), (55, 112), (105, 86), (175, 70), (250, 90), (294, 134), (324, 180), (348, 222),
        (341, 262), (357, 296), (346, 336), (314, 366), (300, 402), (270, 440), (244, 428), (216, 392), (182, 410),
        (142, 402), (114, 450), (84, 468), (60, 438), (26, 432), (2, 380), (-24, 330)]
# the combed locks, crown to ends (cubic curves)
LOCKS = [((190, 88), (90, 80), (10, 140), (-14, 260)), ((198, 94), (100, 110), (30, 200), (4, 346)),
         ((214, 100), (116, 136), (56, 244), (40, 420)), ((236, 108), (150, 160), (88, 280), (100, 444)),
         ((258, 122), (196, 196), (140, 300), (150, 400)), ((276, 136), (240, 224), (206, 316), (216, 396)),
         ((282, 140), (282, 220), (256, 340), (262, 432)), ((270, 122), (312, 190), (300, 300), (284, 424)),
         ((240, 100), (316, 130), (350, 240), (310, 372)), ((200, 82), (286, 78), (338, 150), (352, 262))]
COAT = [(-24, 520), (20, 492), (78, 466), (130, 470), (206, 482), (278, 468), (322, 480), (340, 520), (356, 545),
        (414, 566), (462, 592), (500, 612), (544, 660), (-24, 660)]


def figure():
    w, h = 680, 680
    im = Image.new('RGBA', (w * S, h * S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    r = np.random.default_rng(21)

    def P(pts):
        return [((x + PAD) * S, y * S) for x, y in pts]

    d.polygon(P(COAT), fill=(28, 52, 54, 255))
    d.polygon(P([(104, 370), (240, 372), (262, 500), (160, 516), (88, 488)]), fill=(70, 50, 44, 255))       # neck\n    d.polygon(P([(104, 370), (240, 372), (240, 414), (180, 432), (108, 416)]), fill=(42, 32, 32, 255))       # shade under the hair\n    d.line(P([(228, 404), (248, 492)]), fill=(116, 82, 66, 255), width=7 * S)
    d.polygon(P([(58, 484), (98, 464), (170, 496), (240, 462), (318, 474), (340, 510), (300, 532), (196, 540), (90, 516)]),
              fill=(34, 62, 63, 255))                                                                       # collar
    for pts, col in (([(98, 466), (170, 498), (244, 464)], (84, 126, 122)), ([(322, 478), (356, 545), (462, 592)], (66, 102, 102)),
                     ([(90, 517), (200, 542), (300, 532), (340, 512)], (12, 28, 30)), ([(340, 560), (372, 660)], (12, 28, 30)),
                     ([(20, 494), (80, 468)], (62, 96, 96))):
        d.line(P(pts), fill=col + (255,), width=3 * S, joint='curve')
    d.polygon(P(HEAD), fill=(48, 47, 48, 255))
    d.ellipse(P([(290, 300), (322, 362)]), fill=(92, 62, 52, 255))                                  # ear
    d.arc(P([(296, 310), (318, 350)]), 260, 80, fill=(44, 28, 24, 255), width=3 * S)
    d.arc(P([(300, 296), (344, 362)]), 270, 80, fill=(96, 84, 60, 255), width=2 * S)                 # spectacle arm
    mask = Image.new('L', im.size, 0)
    ImageDraw.Draw(mask).polygon(P(HEAD), fill=1)
    m = np.asarray(mask)
    crown = np.array([150.0 + PAD, 92.0])

    def silver(x, y):
        lit = np.clip((x - PAD - 90) / 250, 0, 1) * np.clip((390 - y) / 250, 0, 1)
        top = np.exp(-(((x - PAD - 215) / 130) ** 2 + ((y - 130) / 85) ** 2))
        rim = np.exp(-((x - PAD - np.interp(y, [70, 170, 270, 330, 400, 470], [230, 325, 345, 325, 285, 240])) / 34) ** 2)
        return 44 + 92 * lit + 62 * top + 82 * rim * np.clip((380 - y) / 200, 0, 1) - 22 * np.clip((y - 330) / 130, 0, 1)

    gy, gx = np.mgrid[0:h * S, 0:w * S].astype(np.float32) / S
    under = Image.fromarray(np.clip(silver(gx, gy) * 0.78, 0, 255).astype(np.uint8)).convert('RGBA')
    im.paste(under, (0, 0), mask.point(lambda v: v * 255).filter(ImageFilter.MinFilter(9)).filter(ImageFilter.GaussianBlur(7)))
    hair = Image.new('RGBA', im.size, (0, 0, 0, 0))
    hd = ImageDraw.Draw(hair)
    locks = np.array(LOCKS, float)
    guides = [(g, 1.0) for g in locks]
    for _ in range(86):                                      # in-between locks
        i, q = int(r.integers(0, len(locks) - 1)), r.random()
        guides.append((locks[i] * (1 - q) + locks[i + 1] * q + r.normal(0, 7, (4, 2)), r.uniform(0.6, 1.0)))
    u = np.linspace(0, 1, 16)[:, None]
    for k in r.permutation(len(guides)):
        g, reach = guides[k]
        uu = u * reach
        curve = (1 - uu) ** 3 * g[0] + 3 * (1 - uu) ** 2 * uu * g[1] + 3 * (1 - uu) * uu ** 2 * g[2] + uu ** 3 * g[3]
        curve = curve + [PAD, 0]
        tang = np.gradient(curve, axis=0)
        nrm = np.stack([-tang[:, 1], tang[:, 0]], 1) / (np.linalg.norm(tang, axis=1)[:, None] + 1e-6)
        mid = curve[8]
        tone = silver(mid[0], mid[1]) + r.normal(0, 15)
        shadow = curve + nrm * 9                             # the gap under each lock
        hd.line([tuple(p * S) for p in shadow], fill=(22, 24, 28, 70), width=4 * S, joint='curve')
        for _ in range(46):
            off, wave = r.normal(0, 7.5), r.uniform(0, 6.28)
            stop = int(r.integers(11, 17))
            pts = curve + nrm * (off * np.sin(np.pi * u * 0.8 + 0.25) + np.sin(u * 7 + wave) * 1.3)
            v = int(np.clip(tone + r.normal(0, 17), 20, 232))
            hd.line([tuple(p * S) for p in pts[:stop]], fill=(v, v, int(min(255, v * 1.05)), int(r.uniform(55, 140))), width=1, joint='curve')
    for _ in range(260):                                     # loose hairs that break the outline
        i = int(r.integers(1, len(HEAD) - 1))
        (ax, ay), (bx, by) = HEAD[i], HEAD[i + 1]
        q = r.random()
        p0 = np.array([ax + (bx - ax) * q + PAD, ay + (by - ay) * q])
        away = p0 - crown
        d0 = away / np.linalg.norm(away) * 0.5 + np.array([0.1, 0.7]) + r.normal(0, 0.2, 2)
        pts = [tuple(p0 * S)]
        for _ in range(4):
            d0 = d0 + np.array([-0.05, 0.09])
            p0 = p0 + d0 / np.linalg.norm(d0) * 7
            pts.append(tuple(p0 * S))
        v = int(np.clip(silver(p0[0], p0[1]) + r.normal(0, 25), 30, 215))
        d.line(pts, fill=(v, v, int(min(255, v * 1.04)), int(r.uniform(90, 190))), width=1, joint='curve')
    edge = np.asarray(mask.filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.GaussianBlur(4)), np.float32)
    ha = np.asarray(hair).astype(np.float32)
    ha[..., 3] *= np.clip(edge, 0, 1)
    im.alpha_composite(Image.fromarray(ha.astype(np.uint8)))
    out = np.asarray(im.resize((w, h), Image.LANCZOS).filter(ImageFilter.GaussianBlur(1.0))).astype(np.float32)
    weave = noise(w, h, 3, 3, 404) * 5 + fbm(w, h, 80, 90, 405) * 9
    out[..., :3] += weave[..., None]
    out[..., :3] *= (0.62 + 0.43 * np.clip((np.arange(w, dtype=np.float32) - PAD) / 300, 0, 1))[None, :, None]
    return np.clip(out, 0, 255).astype(np.uint8)


def glass():
    """Streaks of reflected light and drops on the window."""
    im = Image.new('L', (WIDE, H), 0)
    d = ImageDraw.Draw(im)
    for x0, y0, x1, y1, v, wid in ((300, 40, 1030, 262, 70, 16), (220, 96, 760, 250, 46, 9), (560, 30, 1040, 190, 40, 24),
                                   (1060, 130, 1280, 214, 50, 12), (300, 160, 640, 262, 30, 30)):
        d.line([(x0, y0), (x1, y1)], fill=v, width=wid)
    streak = np.asarray(im.filter(ImageFilter.GaussianBlur(7)), np.float32)
    drops = Image.new('L', (WIDE, H), 0)
    d = ImageDraw.Draw(drops)
    r = np.random.default_rng(31)
    for _ in range(1100):
        x, y = r.uniform(230, WIDE), r.uniform(0, H)
        length = r.uniform(1, 4) if r.random() < 0.9 else r.uniform(8, 24)
        d.line([(x, y), (x - length * 0.12, y + length)], fill=int(r.uniform(25, 120)), width=1 if r.random() < 0.8 else 2)
    return streak, np.asarray(drops.filter(ImageFilter.GaussianBlur(0.5)), np.float32)


def frame_bars(t):
    """The window posts and rails; t is the frame number inside the shot."""
    im = Image.new('RGBA', (W * S, H * S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)

    def poly(pts, col):
        d.polygon([(x * S, y * S) for x, y in pts], fill=col)

    x = 1030 + t * 1.1
    poly([(x - 8, -5), (x + 24, -5), (x + 50, 645), (x + 14, 645)], (11, 17, 20, 255))
    poly([(x + 20, -5), (x + 24, -5), (x + 50, 645), (x + 45, 645)], (88, 96, 84, 255))
    poly([(x - 8, -5), (x - 5, -5), (x + 17, 645), (x + 14, 645)], (52, 74, 78, 255))
    y = t * 0.6
    poly([(x + 10, -20), (1290, -20), (1290, 66 + y), (x + 16, -2)], (10, 15, 17, 255))
    d.line([((x + 16) * S, -2 * S), (1290 * S, (66 + y) * S)], fill=(96, 92, 72, 255), width=4 * S)
    poly([(860, 645), (1290, 532 + y), (1290, 660), (860, 660)], (9, 14, 16, 255))
    d.line([(868 * S, 642 * S), (1290 * S, (532 + y) * S)], fill=(128, 102, 62, 255), width=5 * S)
    e = 234 + t * 0.7
    poly([(e - 36, -5), (e + 34, -5), (e + 56, 645), (e - 20, 645)], (10, 16, 19, 235))
    poly([(e + 30, -5), (e + 36, -5), (e + 59, 645), (e + 53, 645)], (50, 70, 72, 255))
    return np.asarray(im.resize((W, H), Image.LANCZOS))


class Street:
    frames = 15
    start = 585

    def __init__(self):
        far = Image.fromarray(np.clip(buildings(), 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.3))
        far = np.asarray(far, np.float32)
        haze = fbm(WIDE, H, 420, 260, 409, 3)
        amount = np.clip(0.15 + 0.16 * haze, 0, 0.34) * np.interp(np.arange(H), [0, 380, 460, 640], [1, 0.8, 0.45, 0.35])[:, None]
        self.far = far + amount[..., None] * (np.array([46, 78, 84], np.float32) - far)
        soft = lambda a, r: np.asarray(Image.fromarray(a).filter(ImageFilter.GaussianBlur(r)))
        self.left = soft(left_signs(), 0.9)
        self.right = soft(right_signs(), 0.9)
        self.ghost = [soft(layer, 2.2) for layer in (self.left, self.right)]
        plate = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'plates', 'man.png')   # blender/man.py
        self.figure = np.asarray(Image.open(plate).convert('RGBA').filter(ImageFilter.GaussianBlur(0.8)))
        self.streak, self.drops = glass()
        self.rain_air = Curtains(W, H, [(0, .2), (320, .16), (440, .1), (640, .06)], 83, (86, 116, 124), (104, 92, 82))
        self.pane = WetGlass(W, H, (250, W), 430, 85)
        self.yy, self.xx = np.mgrid[0:H, 0:W].astype(np.float32)
        self.ripples = np.clip(0.5 + noise(W, 190, 26, 4, 407) + 0.6 * noise(W, 190, 9, 24, 408), 0, 1.4)

    def frame(self, f):
        def pan(a, speed):
            x = f * speed
            i = int(x)
            q = x - i
            a = a[:, i:i + W + 1].astype(np.float32)
            return a[:, :W] * (1 - q) + a[:, 1:W + 1] * q

        out = pan(self.far, 6.4)
        for layer, speed in ((self.left, 7.7), (self.right, 5.0)):
            out = over(out, pan(layer, speed))
        lit = np.clip(out[250:450] - 120, 0, 255)[::-1]
        soft = Image.fromarray(lit[:190].astype(np.uint8)).resize((W // 2, 12), Image.BOX).resize((W, 190), Image.BICUBIC)
        lit = np.asarray(soft, np.float32) * np.linspace(0.6, 0, 190)[:, None, None] * self.ripples[:, :, None]
        out[450:640] += lit
        for layer, speed in zip(self.ghost, (7.7, 5.0)):           # the other face of the pane
            twin = pan(layer, speed)
            twin = np.roll(np.roll(twin, 34, 1), 13, 0)
            out += twin[..., :3] * (twin[..., 3:4] / 255) * 0.13
        out = self.rain_air.apply(out, f / 30.0, 90.0)          # rain between the window and the buildings
        out = scatter(out, 0.55, 115.0)                          # signs bleeding into the wet air
        out = self.pane.apply(out.astype(np.float32), f / 30.0)  # then the drops on the pane itself
        out = bloom(out, 150, 10, 0.4)
        for x0, y0, rx, ry, col, v in ((1100, 190, 130, 250, (122, 18, 6), 5.0), (676, 130, 110, 230, (14, 46, 34), 7.7),
                                       (900, 400, 190, 90, (52, 34, 14), 7.7)):
            out += np.exp(-(((self.xx - x0 + f * v) / rx) ** 2 + ((self.yy - y0) / ry) ** 2))[..., None] * np.array(col, np.float32)
        out += pan(self.streak, 1.5)[..., None] * np.array([0.55, 0.85, 0.85], np.float32)
        out += pan(self.drops, 2.0)[..., None] * np.array([0.4, 0.5, 0.52], np.float32)
        out = out * 0.93 + np.array([3, 9, 11], np.float32)
        out = over(out, frame_bars(f))
        dx, dy = int(round(f * 0.55)), int(round(f * 0.9))
        fig = np.zeros((H, W, 4), np.uint8)
        fig[dy:H, :650] = self.figure[:H - dy, PAD - dx:PAD - dx + 650]
        return over(out, fig)
