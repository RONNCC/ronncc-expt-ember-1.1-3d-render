"""The people. Colours are sRGB; cloth that takes a per-person tint (tint channel 1 or 0.5) is modelled near white."""
import numpy as np

import geo as G

W = (0.92, 0.92, 0.92)
FAIR, MID, TAN, WARM = (0.85, 0.71, 0.63), (0.78, 0.635, 0.54), (0.68, 0.525, 0.425), (0.81, 0.665, 0.575)
BLACK, DARK, BROWN, WHITEH = (0.105, 0.088, 0.082), (0.13, 0.105, 0.092), (0.145, 0.108, 0.090), (0.62, 0.61, 0.60)


def lapels(P, drop, wide=0.075, col=(0.86, 0.86, 0.86), tint=1.0):
    n = P.B.rest["neck"]
    top, yv = n[1] - 0.004, n[1] - drop
    for sx in (1, -1):
        rows = [(top, 0.052, 0.062), (top - 0.03, 0.036, 0.036 + wide * 0.72), (top - 0.055, 0.030, 0.034 + wide), (top - 0.062, 0.028, 0.026 + wide * 0.80),
                (yv + 0.02, 0.006, 0.030), (yv - 0.012, 0.0, 0.004)]
        P.patch([(y, sx * a, sx * b) for y, a, b in rows], col, tint=tint, lift=0.007, thick=0.004, nx=6, ny=12)


def shirt_collar(P, col=W, tint=1.0, gap=0.10):
    """A stand round the neck, and the folded leaf over it that drops into two points at the front."""
    P.neck_ring([(-0.002, -0.020), (0.000, 0.028), (0.003, 0.028), (0.003, -0.020)], gap * 0.6, np.array(col) * 0.93, tint=tint, n=30, base=-0.008)
    P.neck_ring([(0.0010, 0.0275), (0.0028, 0.0305), (0.0050, 0.0280), (0.0125, -0.0165), (0.0110, -0.0170), (0.0034, 0.0255)], gap, col, tint=tint, n=44, base=-0.008,
                taper=lambda u: (1 + 0.35 * G.smoothstep(0.6, 1.0, u), 1.0, 1.0 + 1.6 * G.smoothstep(0.72, 1.0, u)), leaf=((3, 0.0045), (4, 0.0025)))


def coat_collar(P, col=(0.88, 0.88, 0.88), tint=1.0, gap=0.62, h=0.036, fall=0.032):
    P.neck_ring([(0.010, -0.03), (0.010, h * 0.9), (0.016, h + 0.003), (0.026, h - 0.004), (0.050, -fall + 0.010), (0.047, -fall + 0.004), (0.020, h - 0.012), (0.006, -0.025)], gap, col, tint=tint,
                taper=lambda u: (1 + 0.25 * u ** 2, 1 - 0.30 * u ** 2), n=36, leaf=((4, 0.0075), (5, 0.003)))


def crew(P, col):  # the bound neck of a jumper under an open coat
    P.neck_ring([(-0.004, -0.016), (0.002, -0.014), (0.0045, 0.0), (0.003, 0.009), (-0.003, 0.010)], 0, col, "knit", 0, n=32, far=0)


def trench(P):
    b = (0.09, 0.075, 0.065)
    P.skin(FAIR, brow_w=0.8, lip=(0.70, 0.36, 0.34), inner=(0.30, 0.31, 0.34), open_neck=0.12, legs_to=0.36, tights=(0.12, 0.105, 0.105), line="bob")
    P.shoes((0.06, 0.05, 0.05), style="pump")
    crew(P, (0.30, 0.31, 0.34))
    P.top(W, ease=0.011, shoulder=0.006, arms=(0.055, 0.048, 0.042), hem=0.335, flare=0.10, waist=(0.625 * P.H, 0.016), vneck=0.13, seed=3, near=2200, slack=0.085, stiff=7, bend=0.45, smooth=6)
    coat_collar(P)
    lapels(P, 0.135, 0.07)
    n, H = P.B.rest["neck"], P.H
    P.patch([(n[1] - 0.13, -0.028, 0.030), (0.36 * H, -0.030, 0.026)], W, lift=0.003, nx=4, ny=22)
    P.ring(0.625 * H, 0.040, (0.80, 0.80, 0.80), "cloth", 1.0, lift=0.003, out=0.004)
    P.patch([(0.625 * H + 0.024, -0.03, 0.024), (0.625 * H - 0.024, -0.03, 0.024)], (0.16, 0.13, 0.11), "leather", 0, lift=0.013, nx=3, ny=3, far=0)
    P.buttons([(sx * 0.055, y * H) for y in (0.735, 0.675, 0.565, 0.505) for sx in (1, -1)], b, 0.009)
    for sx in (1, -1):
        P.patch([(0.555 * H, sx * 0.075, sx * 0.135), (0.525 * H, sx * 0.080, sx * 0.142)], (0.87, 0.87, 0.87), lift=0.006, thick=0.004, nx=5, ny=3, far=0)
    P.seam([(0, n[1] - 0.206), (0, 0.65 * H)], 0.0025, thick=0.001)  # centre back, and the storm flap's edge
    P.seam([(0, 0.60 * H), (0.002, 0.36 * H)], 0.0025, thick=0.001)
    P.seam([(-0.15, n[1] - 0.17), (-0.07, n[1] - 0.195), (0, n[1] - 0.20), (0.07, n[1] - 0.195), (0.15, n[1] - 0.17)], 0.006, thick=0.004)
    P.shoulder_bag((0.20, 0.10, 0.07), -1)
    P.hairdo("bob", BLACK, 3)
    P.hairdo("bob", BROWN, 5, fringe=0.024, end=-0.12)


def office(P):
    P.skin(WARM, brow_w=1.2, inner=(0.90, 0.91, 0.93), open_neck=0.03, stubble=0.35, line="part")
    P.trousers(W, under=0.9, slack=0.05, top=0.578, ease=0.010)
    P.ring(0.564 * P.H, 0.030, (0.06, 0.05, 0.05), "leather", lift=0.003, out=0.004)
    P.patch([(0.564 * P.H + 0.017, -0.020, 0.020), (0.564 * P.H - 0.017, -0.020, 0.020)], (0.55, 0.52, 0.46), "metal", 0, lift=0.010, thick=0.003, nx=3, ny=3, far=0)
    P.shoes()
    P.top(W, ease=0.007, shoulder=0.0035, arms=(0.050, 0.041, 0.030), cuff=0.985, hem=0.552, seed=8, near=2300, neck=0.022, slack=0.055, stiff=3, bend=0.05, band=True, cinch=-0.004, smooth=5, cell=0.0085, gap=0.003, calm=0.8)
    shirt_collar(P)
    n, H = P.B.rest["neck"], P.H
    P.patch([(n[1] - 0.02, -0.014, 0.014), (0.565 * H, -0.016, 0.016)], (0.97, 0.97, 0.97), lift=0.002, thick=0.002, nx=3, ny=18, far=0)
    yoke = n[1] - 0.085
    P.seam([(-0.165, yoke - 0.012), (-0.08, yoke), (0.08, yoke), (0.165, yoke - 0.012)])  # yoke, box pleat, armholes
    for sx in (1, -1):
        P.seam([(sx * 0.013, yoke), (sx * 0.012, yoke - 0.10), (sx * 0.004, yoke - 0.20)], 0.003)
        P.seam([(sx * 0.178, n[1] - 0.045), (sx * 0.168, n[1] - 0.10), (sx * 0.166, n[1] - 0.15)], 0.003)
    tie = (0.20, 0.06, 0.08)
    P.patch([(n[1] + 0.002, -0.0185, 0.0185), (n[1] - 0.014, -0.0165, 0.0165), (n[1] - 0.036, -0.0095, 0.0095)], tie, "shiny", 0, lift=0.013, thick=0.010, nx=6, ny=6)
    P.patch([(n[1] - 0.034, -0.0105, 0.0105), (n[1] - 0.075, -0.020, 0.020), (0.665 * H, -0.031, 0.031), (0.605 * H, -0.038, 0.038), (0.583 * H, -0.003, 0.003)], tie, "shiny", 0, lift=0.0125, thick=0.004, nx=6, ny=18)
    P.patch([(0.735 * H, 0.055, 0.125), (0.685 * H, 0.057, 0.123)], (0.96, 0.96, 0.96), lift=0.003, thick=0.002, nx=5, ny=4, far=0)
    P.hairdo("part", BLACK, 5)
    P.hairdo("crop", DARK, 15, grey=0.35)
    P.hairdo("fringe", BLACK, 25, fringe=0.036, vol=0.8)


def cardigan(P):
    P.skin((0.83, 0.69, 0.61), brow_w=0.75, lip=(0.66, 0.38, 0.35), inner=(0.83, 0.80, 0.74), open_neck=0.25, legs_to=0.35, tights=(0.20, 0.17, 0.165), age=0.3, line="bun")
    P.skirt(W, hem=0.265, top=0.557, flare=0.10, ease=0.013, near=1400, under=0.497, seen=0.521)
    P.shoes((0.10, 0.06, 0.05), style="pump")
    crew(P, (0.83, 0.80, 0.74))
    P.top(W, "knit", ease=0.013, arms=(0.053, 0.045, 0.035), hem=0.495, vneck=0.20, seed=12, near=2200, neck=0.005, slack=0.055, stiff=5, bend=0.8, band=True, cinch=0.030, calm=1.0)
    n, H = P.B.rest["neck"], P.H
    for sx in (1, -1):
        P.patch([(n[1] - 0.03, sx * 0.050, sx * 0.075), (n[1] - 0.20, sx * -0.004, sx * 0.022), (0.502 * H, sx * -0.004, sx * 0.022)], (0.84, 0.84, 0.84), "knit", lift=0.004, nx=3, ny=22)
    P.buttons([(0.008, y * H) for y in (0.69, 0.64, 0.59, 0.54)], (0.75, 0.70, 0.62), 0.007)
    P.shoulder_bag((0.55, 0.50, 0.42), 1, (0.09, 0.30, 0.32))
    P.hairdo("bob", DARK, 11, part=-0.3, end=0.0)
    P.hairdo("bun", BROWN, 9, fringe=0.030, vol=1.8)


def hoodie(P):
    P.skin(MID, brow_w=1.25, inner=(0.16, 0.16, 0.18), open_neck=0.06, stubble=0.2, line="fringe")
    P.trousers(W, "denim", cut=(0.078, 0.064, 0.056), seed=21, under=0.477, slack=0.06, stiff=9, bend=0.9)
    P.shoes((0.72, 0.72, 0.70), "cloth", "sneaker", (0.80, 0.80, 0.78))
    P.top(W, "shiny", ease=0.020, arms=(0.066, 0.058, 0.044), hem=0.475, vneck=0.055, seed=17, near=2600, waist=None, slack=0.075, stiff=6, bend=0.5, band=True, cinch=0.018, shoulder=0.011)
    n, H = P.B.rest["neck"], P.H
    P.neck_ring([(0.004, -0.02), (0.012, 0.040), (0.040, 0.026), (0.062, -0.010), (0.056, -0.044), (0.026, -0.040)], 0.40, (0.86, 0.86, 0.86), "shiny",
                taper=lambda u: (1.15 - 0.62 * u, 1.1 - 0.35 * u))
    P.patch([(n[1] - 0.05, -0.006, 0.006), (0.48 * H, -0.006, 0.006)], (0.10, 0.10, 0.11), "metal", 0, lift=0.004, thick=0.003, nx=3, ny=20, far=0.3)
    P.ring(0.482 * H, 0.045, (0.84, 0.84, 0.84), "knit", 1.0, lift=0.001, out=0.003)
    for sx in (1, -1):
        P.patch([(0.60 * H, sx * 0.085, sx * 0.092), (0.53 * H, sx * 0.118, sx * 0.126)], (0.35, 0.35, 0.35), "cloth", 1, lift=0.003, thick=0.002, nx=3, ny=6, far=0)
    P.backpack()
    P.hairdo("fringe", BLACK, 14, fringe=0.030, vol=1.15)
    P.hairdo("part", BROWN, 16, length=1.1, vol=1.2, part=-0.3)


def elder(P):
    P.skin((0.74, 0.61, 0.53), brow_w=1.2, lip=(0.60, 0.40, 0.36), inner=(0.72, 0.73, 0.74), brow=(0.50, 0.49, 0.47), open_neck=0.03, age=1.0, line="thin", under=(0.60, 0.55, 0.52), dense=0.85)
    P.trousers(W, cut=(0.080, 0.070, 0.062), seed=31, under=0.490, slack=0.08)
    P.shoes((0.09, 0.08, 0.08), "leather", "oxford", (0.10, 0.09, 0.09))
    P.top((0.70, 0.72, 0.74), ease=0.008, shoulder=0.004, arms=(0.050, 0.041, 0.031), hem=0.545, seed=33, near=2000, neck=0.03, tint=0, cuff=0.98, slack=0.05, stiff=3, bend=0.06, smooth=5, cell=0.0085, gap=0.003, band=True, cinch=0.002, seen=0.70)
    P.top(W, "quilt", ease=0.015, shoulder=0.010, cuff=0.10, hem=0.485, seed=35, near=2000, neck=0.026, vneck=0.05, bare_arms=True, slack=0.015, stiff=14, bend=9, gap=0.006, smooth=8, flare=0.03)
    n, H = P.B.rest["neck"], P.H
    P.neck_ring([(0.002, -0.045), (0.004, 0.027), (0.009, 0.031), (0.015, 0.027), (0.018, -0.045)], 0.30, W, "quilt")
    P.patch([(n[1] - 0.045, -0.008, 0.008), (0.49 * H, -0.008, 0.008)], (0.22, 0.22, 0.22), "metal", 0, lift=0.004, thick=0.003, nx=3, ny=18, far=0.3)
    P.hairdo("thin", WHITEH, 6)
    P.hairdo("crop", WHITEH, 8, length=0.8, vol=0.8)


def raincoat(P):
    P.skin(TAN, brow_w=1.3, inner=(0.3, 0.3, 0.32), open_neck=0.05, stubble=0.5, line="crop")
    P.trousers((0.20, 0.21, 0.23), seed=41, tint=0, under=0.400)
    P.shoes((0.08, 0.09, 0.09), "shiny", "boot", (0.05, 0.05, 0.05))
    P.top(W, "shiny", ease=0.026, shoulder=0.015, arms=(0.070, 0.064, 0.050), hem=0.36, flare=0.10, seed=43, near=2600, hood=True, cuff=0.99, slack=0.075, stiff=7, bend=0.6)
    n, H = P.B.rest["neck"], P.H
    P.patch([(n[1] - 0.05, -0.035, 0.012), (0.37 * H, -0.035, 0.012)], (0.88, 0.88, 0.88), "shiny", lift=0.004, nx=4, ny=22)
    P.buttons([(-0.012, y * H) for y in (0.74, 0.665, 0.59, 0.515, 0.44)], (0.25, 0.25, 0.25), 0.008)
    for sx in (1, -1):
        P.patch([(0.545 * H, sx * 0.085, sx * 0.165), (0.515 * H, sx * 0.085, sx * 0.168)], (0.85, 0.85, 0.85), "shiny", lift=0.006, nx=5, ny=3, far=0)


def hero(P):
    P.skin(FAIR, brow_w=0.75, lip=(0.72, 0.29, 0.28), inner=(0.12, 0.12, 0.14), open_neck=0.10, legs_to=0.32, tights=(0.09, 0.08, 0.085), line="long")
    P.shoes((0.05, 0.045, 0.045), style="boot")
    P.top(W, ease=0.013, arms=(0.056, 0.049, 0.042), hem=0.30, flare=0.085, waist=(0.63 * P.H, 0.016), vneck=0.09, seed=51, near=2200, slack=0.06, stiff=9, bend=1.3)
    coat_collar(P, gap=0.5, h=0.042, fall=0.026)
    lapels(P, 0.095, 0.055)
    n, H = P.B.rest["neck"], P.H
    P.patch([(n[1] - 0.09, -0.012, 0.030), (0.32 * H, -0.012, 0.030)], W, lift=0.003, nx=4, ny=22)
    P.buttons([(0.010, y * H) for y in (0.735, 0.68, 0.625, 0.57)], (0.05, 0.05, 0.05), 0.010)
    P.neck_ring([(0.004, -0.018), (0.010, 0.036), (0.026, 0.040), (0.038, 0.016), (0.036, -0.018), (0.018, -0.035)], 0, (0.50, 0.47, 0.44), "knit", 0, n=26)
    P.hairdo("long", DARK, 23)
    P.hairdo("bob", BLACK, 24, part=-0.35)


def pupil(P):
    P.skin(FAIR, inner=(0.92, 0.93, 0.95), open_neck=0.03, legs_to=0.36, socks=(0.20, (0.76, 0.76, 0.74)), brow_w=0.75, line="pony")
    P.skirt((0.13, 0.16, 0.26), hem=0.315, top=0.62, flare=0.18, ease=0.010, pleats=18, tint=0, near=1300, under=0.522, slack=0.02)
    P.shoes((0.05, 0.045, 0.05), style="oxford")
    P.sock_tops(0.20 * P.H, (0.76, 0.76, 0.74))
    P.top((0.12, 0.15, 0.25), "knit", ease=0.011, arms=(0.057, 0.050, 0.041), hem=0.52, vneck=0.085, seed=61, near=1900, tint=0, neck=0.01, slack=0.06, stiff=5, bend=0.7, band=True, cinch=0.018)
    shirt_collar(P, (0.93, 0.93, 0.95), 0, 0.22)
    n = P.B.rest["neck"]
    P.patch([(n[1] - 0.012, -0.012, 0.012), (n[1] - 0.075, -0.018, 0.018)], (0.45, 0.10, 0.12), "shiny", 0, lift=0.012, thick=0.005, nx=3, ny=5, far=0)
    P.backpack((0.16, 0.30, 0.33), (0.10, 0.18, 0.20), (0.27, 0.36, 0.15))
    P.hairdo("pony", BLACK, 27, fringe=0.022)
    P.hairdo("bob", BLACK, 28, fringe=0.020, end=0.05)


def cook(P):
    P.skin(TAN, brow_w=1.3, inner=(0.80, 0.80, 0.78), open_neck=0.05, short=True, stubble=0.6, line="crop")
    P.trousers(W, seed=73, under=0.500, cut=(0.084, 0.070, 0.061))
    P.shoes((0.10, 0.10, 0.11), "shiny", "boot")
    P.top((0.84, 0.84, 0.81), "knit", ease=0.013, arms=(0.068, 0.062, 0.05), cuff=0.48, hem=0.548, seed=75, near=2200, tint=0, neck=0.012, slack=0.05, stiff=3, bend=0.15, band=True, cinch=-0.004, smooth=5, cell=0.0085, gap=0.003)
    P.neck_ring([(0.004, -0.012), (0.007, 0.004), (0.014, 0.002), (0.014, -0.016)], 0, (0.78, 0.78, 0.76), "knit", 0, n=24)
    n, H = P.B.rest["neck"], P.H
    w = P.slice(0.56 * H)[0]
    for sx in (-1, 1):  # the strap that goes round the neck
        e = lambda x: sorted((sx * (x - 0.008), sx * (x + 0.008)))
        P.patch([(n[1] + 0.004, *e(0.066)), (n[1] - 0.045, *e(0.076)), (n[1] - 0.108, *e(0.083))], W, "cloth", 1, lift=0.009, thick=0.003, nx=3, ny=8)
    P.patch([(n[1] - 0.098, -0.080, 0.080), (n[1] - 0.106, -0.091, 0.091), (0.665 * H, -0.12, 0.12), (0.62 * H, -w * 0.98, w * 0.98)], W, "cloth", 1, lift=0.017, thick=0.005, nx=11, ny=14)
    a = P.B
    f = P.slice(0.55 * H)[1]
    xs = np.linspace(-1, 1, 25)
    rows = [np.array([[x * w * (1.08 + 0.05 * u), 0.628 * H - u * 0.30 * H, (f + 0.040 + 0.03 * u) * np.sqrt(max(0.05, 1 - 0.72 * x * x)) + 0.004 * u * np.sin(x * 11 + 1)] for x in xs]) for u in np.linspace(0, 1, 12)]
    V, F = G.loft(rows, close=False, cap=False)
    T = G.tris(F)
    T = T if G.normals(V, T)[:, 2].mean() > 0 else T[:, ::-1]
    V, T, lin = G.hem(V, T, 0.003, 0.005)
    P.add(V, T, W, "cloth", 1, P.skirt_weights(V, a.near.take(V, a.W), 0.55 * H), far=0.4)
    P.ring(0.625 * H, 0.022, (0.80, 0.80, 0.80), "cloth", 1, lift=0.021, out=0.004)
    P.hairdo("crop", DARK, 71, grey=0.2)
    P.hairdo("part", BLACK, 72, vol=0.8)


def auntie(P):
    P.skin((0.78, 0.64, 0.555), lip=(0.66, 0.36, 0.34), inner=(0.35, 0.22, 0.26), open_neck=0.04, brow=(0.16, 0.13, 0.12), age=0.7, line="perm", brow_w=0.8)
    P.trousers(W, seed=83, under=0.457, cut=(0.084, 0.070, 0.060))
    P.shoes((0.10, 0.09, 0.10), "leather", "oxford")
    P.top(W, "quilt", ease=0.015, shoulder=0.009, arms=(0.060, 0.053, 0.043), hem=0.455, flare=0.09, seed=85, near=2600, neck=0.022, slack=0.015, stiff=15, bend=10, smooth=8)
    n, H = P.B.rest["neck"], P.H
    P.neck_ring([(0.002, -0.045), (0.004, 0.029), (0.009, 0.033), (0.015, 0.029), (0.018, -0.045)], 0.20, W, "quilt")
    P.patch([(n[1] - 0.02, -0.010, 0.010), (0.465 * H, -0.010, 0.010)], (0.8, 0.8, 0.8), "cloth", 1, lift=0.004, thick=0.003, nx=3, ny=18, far=0.3)
    P.buttons([(0, y * H) for y in (0.76, 0.69, 0.62, 0.55, 0.49)], (0.12, 0.10, 0.10), 0.009)
    P.shoulder_bag((0.12, 0.10, 0.11), -1, (0.09, 0.17, 0.24))
    P.hairdo("perm", (0.150, 0.122, 0.108), 81, grey=0.10)
    P.hairdo("bob", (0.30, 0.28, 0.27), 82, end=0.22, part=0.2, grey=0.5)


F = dict  # face shape: folder/target: amount


def face(**k):
    return {q.replace("__", "/", 1).replace("_", "-"): v for q, v in k.items()}


def calm(k=1.0, side=1, smile=0.0, sad=0.0, lids=0.35):
    """An everyday face: lids over the top of the iris, lips closed, one corner of the mouth and one brow a little different."""
    a, b = ("left", "right") if side > 0 else ("right", "left")
    e = "expression__units__asian__"
    d = {e + "eye_left_slit": 0.05 * (k - 0.6), e + "eye_right_slit": 0.05 * (k - 0.6), "eyes__l_eye_height2_decr": lids * 0.5, "eyes__r_eye_height2_decr": lids * 0.5,
         e + "eyebrows_%s_down" % a: 0.22, e + "eyebrows_%s_up" % b: 0.08, "mouth__mouth_scale_horiz_incr": 0.35, "mouth__mouth_lowerlip_volume_decr": 0.25, "eyebrows__eyebrows_trans_down": 0.25}
    if smile:
        d[e + "mouth_corner_puller"] = smile * 0.8
    if sad:
        d[e + "mouth_depression"] = sad * 0.4
    return {q.replace("__", "/").replace("_", "-"): v for q, v in d.items()}


def pair(name, v):  # the same change on both sides
    return {name % "l": v, name % "r": v}


M = lambda *a: {k: v for d in a for k, v in d.items()}
LONGFACE = M(face(head__head_rectangular=0.7, nose__nose_hump_incr=0.5, nose__nose_scale_vert_incr=0.5, chin__chin_height_incr=0.5, mouth__mouth_scale_horiz_incr=0.3), pair("cheek/%s-cheek-bones-incr", 0.6), pair("cheek/%s-cheek-inner-decr", 0.6))
WIDEFACE = M(face(head__head_square=0.6, nose__nose_width2_incr=0.5, nose__nose_flaring_incr=0.5, chin__chin_width_incr=0.6, mouth__mouth_lowerlip_volume_incr=0.4), pair("cheek/%s-cheek-volume-incr", 0.4), pair("eyes/%s-eye-scale-decr", 0.3))
FINEFACE = M(face(head__head_oval=0.8, nose__nose_width1_decr=0.4, nose__nose_point_up=0.3, chin__chin_width_decr=0.5, chin__chin_triangle=0.3), pair("eyes/%s-eye-scale-incr", 0.25), pair("cheek/%s-cheek-bones-incr", 0.3))
ROUNDFACE = M(face(head__head_round=0.8, nose__nose_scale_horiz_incr=0.4, nose__nose_curve_concave=0.4, mouth__mouth_scale_horiz_decr=0.3), pair("cheek/%s-cheek-volume-incr", 0.6))
HEARTFACE = M(face(head__head_invertedtriangular=0.6, nose__nose_curve_convex=0.3, mouth__mouth_upperlip_volume_incr=0.3, forehead__forehead_scale_vert_incr=0.3), pair("cheek/%s-cheek-bones-incr", 0.6))
DIAMOND = M(face(head__head_diamond=0.7, nose__nose_hump_incr=0.3, nose__nose_point_width_incr=0.4, chin__chin_prominent_incr=0.4), pair("cheek/%s-cheek-bones-incr", 0.8), pair("eyes/%s-eye-corner2-up", 0.4))
SLIM = {"torso/torso-scale-horiz-decr": 0.25, "torso/torso-muscle-pectoral-decr": 0.4}

LOOKS = [
    F(name="hoodie", dress=hoodie, body=F(arms=28, sex="male", age=0.95, weight=-0.25, muscle=-0.2, tall=1.74, face=M(SLIM, face(head__head_oval=0.5), calm(1, 1, sad=0.1))),
      faces=[F(face=M(LONGFACE, calm(1.6, -1))), F(age=1.1, weight=0.3, face=M(WIDEFACE, calm(0.8, 1, smile=0.2)))]),
    F(name="trench", dress=trench, body=F(arms=34, sex="female", age=1.0, weight=-0.25, tall=1.63, face=M(face(head__head_oval=0.6), calm(0.4, 1, lids=0.15))),
      faces=[F(age=1.25, face=M(HEARTFACE, calm(0.8, -1, sad=0.15, lids=0.2))), F(weight=0.2, face=M(ROUNDFACE, calm(0.5, 1, smile=0.25, lids=0.15)))]),
    F(name="office", dress=office, body=F(sex="male", age=1.3, weight=-0.05, muscle=-0.35, tall=1.72, face=M(SLIM, face(head__head_rectangular=0.4), calm(1, 1, sad=0.12))),
      faces=[F(age=1.55, weight=0.5, face=M(ROUNDFACE, calm(1.3, -1, sad=0.2))), F(age=1.05, face=M(DIAMOND, calm(0.8, 1)))]),
    F(name="cardigan", dress=cardigan, body=F(sex="female", age=1.3, weight=0.05, tall=1.58, face=M(face(head__head_round=0.4), calm(0.6, -1, lids=0.2))),
      faces=[F(age=1.5, face=M(LONGFACE, calm(1, 1, sad=0.2, lids=0.3))), F(age=1.05, face=M(FINEFACE, calm(0.4, -1, smile=0.2, lids=0.1)))]),
    F(name="elder", dress=elder, body=F(sex="male", age=1.95, weight=-0.3, muscle=-0.4, tall=1.63, face=M(face(head__head_square=0.2), calm(1.4, 1, sad=0.15))),
      faces=[F(weight=0.4, face=M(WIDEFACE, calm(1.6, -1, smile=0.25)))]),
    F(name="raincoat", dress=raincoat, body=F(arms=35, sex="male", age=1.4, weight=0.25, tall=1.69, face=M(face(head__head_fat_incr=0.3), calm(1.2, 1, sad=0.2))),
      faces=[F(age=1.1, weight=-0.4, face=M(DIAMOND, calm(1, -1))), F(age=1.7, face=M(LONGFACE, calm(1.6, 1, sad=0.2)))]),
    F(name="hero", dress=hero, body=F(arms=33, sex="female", age=1.0, weight=-0.35, tall=1.66, face=M(face(head__head_oval=0.4), calm(0.4, 1, lids=0.12))),
      faces=[F(age=1.2, face=M(DIAMOND, calm(0.7, -1, lids=0.2)))]),
    F(name="pupil", dress=pupil, body=F(sex="female", age=0.35, weight=-0.1, tall=1.28, face=calm(0.2, 1, lids=0.1)), faces=[F(weight=0.4, face=M(ROUNDFACE, calm(0.4, -1, smile=0.3, lids=0.1)))]),
    F(name="cook", dress=cook, body=F(sex="male", age=1.5, weight=0.5, tall=1.68, face=M(face(head__head_round=0.5), calm(1.3, 1))),
      faces=[F(age=1.3, weight=0.0, face=M(LONGFACE, calm(1, -1, sad=0.15)))]),
    F(name="auntie", dress=auntie, body=F(arms=31, sex="female", age=1.75, weight=0.4, tall=1.55, face=M(face(head__head_round=0.5), calm(0.9, 1, sad=0.12, lids=0.2))),
      faces=[F(weight=-0.1, face=M(HEARTFACE, calm(1.2, -1, lids=0.3)))]),
]
