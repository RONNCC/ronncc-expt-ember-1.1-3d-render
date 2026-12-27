"""Shot C, 13.5-19.5 s: a child's treasure map on worn paper, the camera easing back to show all of it.

Coordinates are frame pixels of the reference at 19.0 s."""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from common import W, H, rgb, noise, fbm

S = 2
X0, Y0, X1, Y1 = -130, -90, 1420, 740
CW, CH = (X1 - X0) * S, (Y1 - Y0) * S
# film time, zoom, clock-face position on screen, tilt in degrees
# film time, zoom, clock-face position on screen, tilt in degrees, vertical foreshortening
KEYS = [(13.5, 1.87, 923, 292, 3.0, 0.9), (14.5, 1.565, 787, 281, 2.4, 0.92), (15.5, 1.32, 662, 275, 1.6, 0.94),
        (16.0, 1.12, 592, 279, 1.0, 0.96), (17.0, 1.035, 544, 285, 0.5, 0.98), (19.0, 1.0, 515, 277, 0.0, 1.0),
        (19.5, 0.965, 514, 285, -0.2, 1.0)]
# small camera corrections measured against the reference: film time, scale, shift x, shift y
TRIM = [(13.67, 0.954, 4.0, 6.8), (14.5, 0.98, 1.4, 0.0), (15.33, 0.98, 2.6, -2.6), (16.5, 1.03, 4.0, -4.0),
        (17.17, 1.016, -2.6, -8.0), (18.0, 0.994, -14.8, -4.0), (19.17, 1.016, 1.4, -1.4)]
INK = (50, 46, 44)


def P(x, y):
    return ((x - X0) * S, (y - Y0) * S)


class Pen:
    """A wobbly child's crayon on an RGBA layer."""

    def __init__(self, layer, seed):
        self.d = ImageDraw.Draw(layer)
        self.r = np.random.default_rng(seed)

    def stroke(self, pts, width, color=INK, alpha=235, wobble=1.0):
        out = []
        for (ax, ay), (bx, by) in zip(pts, pts[1:]):
            n = max(2, int(np.hypot(bx - ax, by - ay) / 7))
            for i in range(n):
                q = i / n
                out.append((ax + (bx - ax) * q + self.r.normal(0, 0.45) * wobble, ay + (by - ay) * q + self.r.normal(0, 0.45) * wobble))
        out.append(pts[-1])
        xy = [P(*p) for p in out]
        self.d.line(xy, fill=color + (alpha,), width=max(1, int(width * S)), joint='curve')
        rad = width * S / 2
        for x, y in (xy[0], xy[-1]):
            self.d.ellipse([x - rad, y - rad, x + rad, y + rad], fill=color + (alpha,))

    def fill(self, pts, color, alpha):
        self.d.polygon([P(*p) for p in pts], fill=color + (alpha,))

    def hatch(self, pts, color, alpha, count, length, angle, width=1.2):
        xs, ys = [p[0] for p in pts], [p[1] for p in pts]
        mask = Image.new('L', (CW, CH), 0)
        ImageDraw.Draw(mask).polygon([P(*p) for p in pts], fill=1)
        m = np.asarray(mask)
        done = 0
        while done < count:
            x, y = self.r.uniform(min(xs), max(xs)), self.r.uniform(min(ys), max(ys))
            px, py = P(x, y)
            if not m[int(np.clip(py, 0, CH - 1)), int(np.clip(px, 0, CW - 1))]:
                continue
            a = angle + self.r.normal(0, 0.12)
            dx, dy = np.cos(a) * length / 2, np.sin(a) * length / 2
            self.stroke([(x - dx, y - dy), (x + dx, y + dy)], width, color, alpha, 0.6)
            done += 1


def arc(cx, cy, rx, ry, a0, a1, n=14):
    return [(cx + rx * np.cos(np.deg2rad(a)), cy + ry * np.sin(np.deg2rad(a))) for a in np.linspace(a0, a1, n)]


# Handwriting. Baseline y = 0, up is positive, x-height 1, capitals and ascenders 1.55. (strokes, advance width)
def glyphs():
    o = arc(0.42, 0.5, 0.4, 0.5, -90, 270, 18)
    return {
        'T': ([[(0, 1.55), (1.05, 1.6)], [(0.52, 1.56), (0.55, 0)]], 1.05),
        'U': ([[(0.02, 1.55), (0.05, 0.45)] + arc(0.5, 0.45, 0.45, 0.45, 180, 360) + [(0.98, 1.55)]], 1.0),
        'D': ([[(0.05, 1.55), (0.08, 0), (0.4, 0)] + arc(0.35, 0.77, 0.62, 0.77, 90, -90) + [(0.0, 1.55)]], 1.0),
        'M': ([[(0, 0), (0.15, 1.55), (0.6, 0.55), (1.05, 1.55), (1.2, 0)]], 1.2),
        'w': ([[(0, 1), (0.28, 0), (0.55, 0.75), (0.83, 0), (1.12, 1)]], 1.12),
        'e': ([[(0.06, 0.52), (0.8, 0.55)] + arc(0.43, 0.5, 0.39, 0.5, 8, 318, 20)], 0.82),
        'l': ([[(0.12, 1.55), (0.14, 0.12), (0.34, 0)]], 0.38),
        'v': ([[(0, 1), (0.38, 0), (0.8, 1)]], 0.8),
        's': ([[(0.7, 0.85), (0.45, 1.0), (0.13, 0.85), (0.17, 0.62), (0.62, 0.42), (0.68, 0.16), (0.4, 0), (0.05, 0.14)]], 0.72),
        't': ([[(0.3, 1.45), (0.32, 0.15), (0.55, 0)], [(0.02, 1.0), (0.68, 1.03)]], 0.68),
        'p': ([[(0.08, 1.0), (0.1, -0.62)], arc(0.45, 0.5, 0.37, 0.48, 165, 525, 18)], 0.84),
        'f': ([[(0.75, 1.45), (0.48, 1.55), (0.32, 1.3), (0.3, 0)], [(0.02, 0.95), (0.66, 0.98)]], 0.7),
        'r': ([[(0.1, 1.0), (0.12, 0)], [(0.12, 0.6), (0.35, 0.95), (0.66, 0.9)]], 0.66),
        'o': ([o], 0.84),
        'm': ([[(0.05, 1), (0.08, 0)], [(0.08, 0.65), (0.33, 1.0), (0.56, 0.8), (0.58, 0)],
               [(0.58, 0.68), (0.85, 1.0), (1.08, 0.78), (1.1, 0)]], 1.12),
        'h': ([[(0.06, 1.55), (0.1, 0)], [(0.1, 0.62), (0.4, 1.0), (0.66, 0.8), (0.7, 0)]], 0.72),
        'a': ([arc(0.4, 0.5, 0.37, 0.48, -35, -360, 16), [(0.74, 1.0), (0.78, 0.1), (0.95, 0.02)]], 0.9),
        'd': ([arc(0.42, 0.48, 0.38, 0.46, -30, -340, 16), [(0.8, 1.55), (0.82, 0)]], 0.86),
        'y': ([[(0.02, 1.0), (0.4, 0.05)], [(0.82, 1.0), (0.22, -0.62)]], 0.84),
        'n': ([[(0.06, 1.0), (0.1, 0)], [(0.1, 0.62), (0.42, 1.0), (0.68, 0.8), (0.72, 0)]], 0.74),
        'b': ([[(0.08, 1.55), (0.1, 0)], arc(0.46, 0.5, 0.37, 0.48, 165, 525, 18)], 0.84),
        'i': ([[(0.12, 1.0), (0.14, 0)], [(0.12, 1.38), (0.14, 1.42)]], 0.28),
        'g': ([arc(0.4, 0.55, 0.37, 0.45, -30, -340, 16), [(0.76, 1.0), (0.77, -0.25), (0.55, -0.6), (0.12, -0.5)]], 0.84),
        "'": ([[(0.14, 1.55), (0.06, 1.18)]], 0.2),
        ',': ([[(0.18, 0.12), (0.04, -0.32)]], 0.26),
        '7': ([[(0.02, 1.5), (0.85, 1.55), (0.32, 0)]], 0.85),
    }


GLYPHS = glyphs()


def word(pen, text, x0, x1, y0, y1, xh, width):
    gap = 0.2
    total = sum(GLYPHS[c][1] + gap for c in text) - gap
    sx = (x1 - x0) / total
    x = x0
    for c in text:
        strokes, adv = GLYPHS[c]
        base = y0 + (y1 - y0) * (x - x0) / max(1, x1 - x0) + pen.r.normal(0, xh * 0.07)
        size = xh * (1 + pen.r.normal(0, 0.06))
        lean = pen.r.normal(0, 0.06)
        for s in strokes:
            pen.stroke([(x + px * sx + py * size * lean, base - py * size) for px, py in s], width)
        x += (adv + gap) * sx


FOOT = [(385, 357), (424, 385), (464, 372), (505, 388), (546, 366), (586, 376), (633, 350), (669, 366), (710, 348),
        (750, 370), (793, 362), (832, 386)]
SHEET = [(95, 12), (250, 7), (355, 12), (520, 9), (630, 17), (760, 20), (890, 27), (1000, 33), (1074, 43), (1090, 84),
         (1132, 116), (1176, 146), (1171, 250), (1184, 370), (1188, 500), (1194, 668), (940, 662), (700, 668), (500, 652),
         (300, 656), (170, 626), (24, 590), (28, 535), (50, 392), (60, 275), (78, 160), (90, 70)]


def drawing():
    lay = Image.new('RGBA', (CW, CH), (0, 0, 0, 0))
    pen = Pen(lay, 3)
    ink, red, brown, green, blue = INK, (138, 44, 32), (96, 62, 44), (74, 112, 66), (80, 118, 138)
    # the sea, its coast and the faint second shoreline
    coast = [(347, 198), (338, 222), (322, 246), (292, 276), (284, 300), (306, 324), (352, 343), (381, 362), (375, 392),
             (346, 420), (318, 452), (303, 482), (300, 500)]
    wash = Image.new('L', (CW, CH), 0)                      # a soft watercolour wash, no hard top edge
    ImageDraw.Draw(wash).polygon([P(*q) for q in [(60, 262), (130, 238), (215, 252), (300, 214)] + coast[1:] + [(250, 545), (60, 520)]], fill=80)
    wash = wash.resize((CW // 6, CH // 6)).filter(ImageFilter.GaussianBlur(3.5)).resize((CW, CH), Image.BILINEAR)
    tint = Image.new('RGBA', (CW, CH), (128, 162, 176, 0))
    tint.putalpha(wash)
    lay.alpha_composite(tint)
    for off, alpha in ((0, 210), (9, 150)):
        pen.stroke([(x - off, y + off * 0.2) for x, y in coast], 2.2, blue, alpha, 2.0)
    for _ in range(130):
        x, y = pen.r.uniform(75, 270), pen.r.uniform(232, 430)
        pen.stroke([(x + i * 6, y + 2.6 * np.sin(i * 1.7)) for i in range(int(pen.r.integers(3, 9)))], 1.7, blue, 165)
    for y0, x0, x1 in ((432, 70, 250), (470, 66, 200)):
        pen.stroke([(x, y0 + (x - x0) * 0.35 + 6 * np.sin(x / 17)) for x in range(x0, x1, 9)], 1.2, (120, 116, 110), 130)
    # the junk
    for _ in range(46):
        x, y = pen.r.uniform(68, 280), pen.r.uniform(348, 425)
        pen.stroke([(x, y), (x + pen.r.uniform(24, 80), y + pen.r.normal(0, 1.5))], pen.r.uniform(1.4, 3.6), blue, int(pen.r.uniform(70, 150)))
    # two battened junk sails with curved leech
    for sail in ([(134, 284), (146, 268), (166, 263), (186, 270), (201, 296), (209, 322), (206, 337), (144, 340), (137, 312)],
                 [(195, 238), (212, 229), (232, 234), (254, 254), (272, 284), (282, 316), (278, 335), (205, 340), (199, 290)]):
        pen.fill(sail, red, 185)
        pen.hatch(sail, red, 170, 170, 16, 1.25, 1.6)
        pen.stroke(sail + [sail[0]], 1.8, (96, 40, 32))
        ys = [p[1] for p in sail]
        for q in (0.25, 0.45, 0.65, 0.85):
            y = min(ys) + (max(ys) - min(ys)) * q
            xs = [ax + (bx - ax) * (y - ay) / (by - ay) for (ax, ay), (bx, by) in zip(sail, sail[1:] + sail[:1])
                  if (ay - y) * (by - y) < 0]
            if len(xs) >= 2:
                pen.stroke([(min(xs), y + 5), ((min(xs) + max(xs)) / 2, y), (max(xs), y + 2)], 1.6, (90, 36, 30), 215)
    for mx, top in ((163, 258), (214, 226)):
        pen.stroke([(mx, top), (mx + 8, 344)], 2.4, brown)
    hull = [(125, 336), (158, 345), (240, 346), (278, 338), (252, 367), (152, 364)]
    pen.fill(hull, (52, 40, 34), 225)
    pen.stroke(hull + [hull[0]], 2.0, ink)
    pen.stroke([(140, 350), (262, 352)], 1.6, (190, 160, 90), 190)
    # hills and the three shop fronts
    for x0, x1, base, h in ((366, 442, 262, 34), (598, 762, 276, 22)):
        pts = [(x0 + (x1 - x0) * i / 9, base - (h if i % 2 else h * 0.45) * np.sin(np.pi * (i + 0.6) / 10.2)) for i in range(10)]
        pen.stroke(pts, 1.5, (86, 84, 80), 190)
        pen.hatch(pts + [(x1, base), (x0, base)], (96, 92, 86), 140, 60, 12, 1.0, 1.0)
    for x0, x1, top, bot, peak in ((429, 476, 272, 310, 255), (557, 604, 281, 313, 264), (479, 552, 262, 315, 240)):
        roof = [(x0 - 5, top), ((x0 + x1) / 2, peak), (x1 + 5, top)]
        pen.fill([(x0, top), (x1, top), (x1, bot), (x0, bot)], (214, 206, 186), 230)
        pen.fill(roof, red, 150)
        pen.stroke(roof + [roof[0]], 2.0, (110, 48, 36))
        pen.stroke([(x0, top), (x0 + 1, bot), (x1, bot + 1), (x1, top)], 1.8, ink, 220)
        if x1 - x0 < 60:
            for wx in (x0 + 8, x0 + 28):
                for wy in (top + 7, top + 22):
                    pen.stroke([(wx, wy), (wx + 9, wy), (wx + 9, wy + 9), (wx, wy + 9), (wx, wy)], 1.2, ink, 200)
    pen.stroke(arc(515, 277, 16, 16, 0, 360, 24), 2.6)
    pen.stroke([(515, 266), (515, 278), (524, 281)], 2.4)
    pen.stroke([(505, 315), (505, 298), (525, 298), (525, 315)], 1.8)
    for wx in (486, 538):
        pen.stroke([(wx, 290), (wx + 9, 290), (wx + 9, 304), (wx, 304), (wx, 290)], 1.3, ink, 200)
    # words
    for text, x0, x1, y0, y1, xh in (('Twelve', 219, 424, 130, 153, 28), ('steps', 447, 620, 150, 158, 27),
                                     ('from', 657, 788, 163, 167, 29), ('the', 817, 915, 165, 169, 26),
                                     ('sea', 932, 1030, 176, 173, 27)):
        word(pen, text, x0, x1, y0, y1, xh, 5.0)
    word(pen, "Daddy's", 409, 535, 210, 214, 16, 3.3)
    word(pen, 'shop', 549, 620, 215, 219, 16, 3.3)
    pen.stroke([(639, 209), (655, 221), (642, 232)], 2.4)
    pen.stroke([(652, 229), (560, 243)], 1.8)
    pen.stroke([(576, 233), (559, 243), (575, 249)], 1.8)
    for text, x0, x1, y0, y1, xh in (('Under', 398, 584, 488, 493, 32), ('the', 621, 701, 478, 484, 27),
                                     ('big', 733, 810, 490, 493, 28), ('tree', 851, 964, 480, 497, 26)):
        word(pen, text, x0, x1, y0, y1, xh, 5.0)
    word(pen, 'Mei,', 886, 993, 556, 572, 22, 3.6)
    word(pen, 'age', 1006, 1070, 568, 564, 19, 3.6)
    word(pen, '7', 1090, 1112, 561, 558, 25, 3.6)
    # twelve footprints and the cross
    for i, (x, y) in enumerate(FOOT):
        turn = np.arctan2(FOOT[min(i + 2, 11)][1] - FOOT[max(i - 2, 0)][1], FOOT[min(i + 2, 11)][0] - FOOT[max(i - 2, 0)][0])
        c, sn = np.cos(turn), np.sin(turn)
        for dx, rx, ry in ((4, 10, 5.2), (-10, 4.6, 4.4)):
            oval = [(x + (dx + px) * c - py * sn, y + (dx + px) * sn + py * c) for px, py in arc(0, 0, rx, ry, 0, 360, 16)]
            pen.fill(oval, (84, 80, 78), 210)
    pen.stroke([(856, 370), (884, 407)], 6, (128, 38, 32))
    pen.stroke([(884, 368), (854, 406)], 6, (128, 38, 32))
    # the banyan
    trunk = [(901, 292), (904, 340), (896, 382), (868, 411), (905, 400), (912, 414), (922, 396), (940, 413), (948, 399),
             (984, 414), (952, 388), (940, 350), (944, 296), (926, 320), (916, 290)]
    pen.fill(trunk, brown, 205)
    pen.hatch(trunk, (60, 38, 28), 190, 90, 26, 1.5, 1.4)
    for x in (838, 858, 882, 968, 992):
        pen.stroke([(x, 292 + (x % 7)), (x + pen.r.normal(0, 3), 340 + (x % 23))], 1.1, (110, 92, 70), 190)
    for _ in range(1500):
        a, q = pen.r.uniform(0, 2 * np.pi), pen.r.uniform(0, 1) ** 0.6
        x, y = 920 + 112 * q * np.cos(a), 262 + 46 * q * np.sin(a) - 8 * np.sin(3 * a) * q
        col = tuple(int(c * pen.r.uniform(0.7, 1.2)) for c in green)
        pen.stroke(arc(x, y, pen.r.uniform(3, 8), pen.r.uniform(3, 6), pen.r.uniform(0, 360), pen.r.uniform(300, 640), 7), 1.3, col, 185)
    pen.stroke([(884, 415), (990, 417)], 1.6, (86, 84, 60), 180)
    # two stick figures
    pen.stroke(arc(1014, 359, 9, 9, 0, 360, 14), 2.0)
    for s in ([(1014, 368), (1015, 394), (1003, 415)], [(1015, 394), (1028, 414)], [(994, 385), (1014, 376), (1031, 389), (1045, 386)]):
        pen.stroke(s, 2.0)
    pen.stroke(arc(1050, 377, 7, 7, 0, 360, 12), 1.8)
    for s in ([(1050, 384), (1040, 406), (1062, 405), (1050, 384)], [(1045, 406), (1042, 419)], [(1056, 405), (1059, 418)],
              [(1045, 391), (1065, 383)]):
        pen.stroke(s, 1.8, (116, 50, 42))
    return lay


def paper():
    w, h = CW, CH
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    x, y = xx / S + X0, yy / S + Y0
    # dark teal cloth underneath
    cloth = np.empty((h, w, 3), np.float32)
    cloth[:] = rgb('#0f1b21')
    cloth += (fbm(w, h, 520, 150, 201, 4) * 10 + noise(w, h, 5, 5, 202) * 2.5)[..., None]
    folds = np.sin((x * 0.021 + y * 0.008) + fbm(w, h, 300, 300, 213, 3) * 4)
    cloth += (np.clip(folds, 0, 1) ** 3 * 17)[..., None] * np.array([0.7, 1.0, 1.1], np.float32)
    sheet = np.empty((h, w, 3), np.float32)
    sheet[:] = rgb('#c3bfaa')
    sheet += (fbm(w, h, 520, 420, 203, 5) * 17 + noise(w, h, 3, 3, 204) * 5 + noise(w, h, 40, 3, 205) * 2.5)[..., None]
    stain = np.clip((fbm(w, h, 170, 170, 206, 5) - 0.2) * 1.8, 0, 1)
    sheet -= stain[..., None] * np.array([10, 17, 25], np.float32)
    mask = Image.new('L', (w, h), 0)
    r = np.random.default_rng(8)
    torn = []
    for (ax, ay), (bx, by) in zip(SHEET, SHEET[1:] + SHEET[:1]):
        n = max(2, int(np.hypot(bx - ax, by - ay) / 12))
        for i in range(n):
            torn.append(P(ax + (bx - ax) * i / n + r.normal(0, 2.2), ay + (by - ay) * i / n + r.normal(0, 2.2)))
    ImageDraw.Draw(mask).polygon(torn, fill=255)
    soft = np.asarray(mask.resize((w // 8, h // 8)).filter(ImageFilter.GaussianBlur(5)).resize((w, h), Image.BILINEAR), np.float32) / 255
    m = np.asarray(mask.filter(ImageFilter.GaussianBlur(1.2)), np.float32)[..., None] / 255
    edge = np.clip((1 - soft) * 2.0, 0, 1) * (0.8 + 0.7 * fbm(w, h, 70, 70, 207, 4))
    sheet -= edge[..., None] * np.array([52, 68, 82], np.float32)
    # creases: a light side and a shadow side along each fold
    for d, strength in ((x - (355 - 25 * (y / 640)), 1.0), (x - (631 - 9 * (y / 640)), 1.2), (x - (889 + 17 * (y / 640)), 1.0),
                        (y - (305 + 50 * ((x - 70) / 1110)), 1.1)):
        d = d + noise(w, h, 60, 60, 208) * 1.6
        sheet += (np.exp(-((d - 3) / 4.0) ** 2) * 22 - np.exp(-((d + 3) / 5.0) ** 2) * 28)[..., None] * strength
        sheet += np.clip(d / 90, -1, 1)[..., None] * np.exp(-(d / 110) ** 2)[..., None] * 6
    hills = fbm(w, h, 150, 120, 211, 5)
    ridges = 1 - np.abs(fbm(w, h, 210, 170, 217, 3))
    height = hills * 16 + ridges ** 6 * 13
    emboss = np.roll(height, (7, 7), (0, 1)) - np.roll(height, (-7, -7), (0, 1))
    sheet += np.clip(emboss * 2.1, -30, 24)[..., None]
    for x0, y0, x1, y1, k in ((95, 150, 230, 20, 0.9), (980, 500, 1140, 640, 1.0), (640, 25, 700, 190, 0.6),
                              (330, 560, 420, 660, 0.7), (1010, 60, 1170, 170, 0.6)):
        ux, uy = x1 - x0, y1 - y0
        length = np.hypot(ux, uy)
        along = ((x - x0) * ux + (y - y0) * uy) / length
        d = ((x - x0) * -uy + (y - y0) * ux) / length + noise(w, h, 40, 40, 219) * 3
        fade = np.clip(np.minimum(along, length - along) / 40, 0, 1) * k
        sheet += ((np.exp(-((d - 3) / 3.5) ** 2) * 24 - np.exp(-((d + 3) / 4.5) ** 2) * 30) * fade)[..., None]
    for d, span in ((x - (355 - 25 * (y / 640)), 1.0), (x - (631 - 9 * (y / 640)), 1.0), (x - (889 + 17 * (y / 640)), 1.0),
                    (y - (305 + 50 * ((x - 70) / 1110)), 0.9)):
        d = d + noise(w, h, 24, 24, 221) * 1.1                                  # the sharp line along each fold
        worn_fold = np.clip(0.55 + 0.8 * fbm(w, h, 70, 70, 223, 3), 0, 1)
        sheet += (np.exp(-(d / 1.3) ** 2) * 30 * span * worn_fold - np.exp(-((d + 2.6) / 1.5) ** 2) * 26 * span)[..., None]
    # the drawing soaks into the paper grain
    art = np.asarray(drawing()).astype(np.float32)
    tooth = np.clip(0.88 + noise(w, h, 4, 4, 209) * 0.22, 0, 1)
    a = art[..., 3:4] / 255 * tooth[..., None]
    sheet = sheet * (1 - a) + art[..., :3] * a
    # drop shadow of the sheet on the cloth
    shadow = np.roll(np.roll(soft, 26, 0), 16, 1)
    cloth *= (1 - 0.55 * shadow)[..., None]
    img = cloth * (1 - m) + sheet * m
    out = Image.fromarray(np.clip(img, 0, 255).astype(np.uint8))
    d = ImageDraw.Draw(out)
    flap = [P(1071, 41), P(1090, 86), P(1133, 118), P(1177, 147), P(1096, 122)]
    d.polygon([(px + 9 * S, py + 12 * S) for px, py in flap], fill=(120, 116, 98))
    d.polygon(flap, fill=(211, 207, 188))
    d.line([P(1071, 41), P(1096, 122), P(1177, 147)], fill=(150, 144, 120), width=2 * S, joint='curve')
    for off in (0, 17):                                  # stitched seam at the lower right
        for i in range(14):
            sx, sy = 1188 + i * 9, 555 + off - i * 2.6
            d.line([P(sx, sy), P(sx + 6, sy - 1.8)], fill=(84, 92, 92), width=3 * S)
    return out


class Map:
    frames = 180
    start = 405

    def __init__(self):
        self.art = paper()
        self.shade = fbm(W + 400, H + 200, 330, 150, 301, 3)

    def frame(self, f):
        t = (self.start + f) / 30.0
        ts = [k[0] for k in KEYS]
        z, cx, cy, tilt, sq = (np.interp(t, ts, [k[i] for k in KEYS]) for i in (1, 2, 3, 4, 5))
        s, tx, ty = (np.interp(t, [k[0] for k in TRIM], [k[i] for k in TRIM]) for i in (1, 2, 3))
        z, cx, cy = z * s, W / 2 + s * (cx - W / 2) + tx, H / 2 + s * (cy - H / 2) + ty
        a = np.deg2rad(tilt)
        ux, uy = np.cos(a) / z * S, np.sin(a) / z * S
        vx, vy = -np.sin(a) / (z * sq) * S, np.cos(a) / (z * sq) * S
        # screen (cx, cy) shows drawing point (515, 277)
        ax, ay = P(515, 277)
        data = (ux, uy, ax - ux * cx - uy * cy, vx, vy, ay - vx * cx - vy * cy)
        im = self.art.transform((W, H), Image.AFFINE, data, Image.BICUBIC)
        if z < 1.3:
            im = im.filter(ImageFilter.GaussianBlur(0.35))
        out = np.asarray(im, np.float32).copy()
        yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
        # soft leaf shadows drifting over the page and a warm window of light
        dx, dy = int(60 + (t - 13.5) * 22), int(40 + (t - 13.5) * 9)
        shade = self.shade[dy:dy + H, dx:dx + W]
        band = np.sin((xx * 0.0062 - yy * 0.0045) + 0.35 * (t - 13.5))
        lightness = 0.86 + 0.2 * np.clip(shade + 0.4 * band, -0.7, 0.8)
        warm = np.exp(-(((xx - 760 + 25 * (t - 13.5)) / 430) ** 2 + ((yy - 200) / 330) ** 2))
        out *= lightness[..., None]
        out += warm[..., None] * np.array([24, 15, 2], np.float32) * np.clip(out / 190, 0, 1)
        r2 = ((xx - W / 2) / (W * 0.56)) ** 2 + ((yy - H / 2) / (H * 0.66)) ** 2
        out *= (1 - 0.3 * np.clip(r2 - 0.35, 0, 1.2))[..., None]
        out *= np.array([0.935, 0.983, 0.995], np.float32)
        return out
