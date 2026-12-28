"""The people. Colours are sRGB; cloth that takes a per-person tint (tint channel 1 or 0.5) is modelled near white."""
W = (0.92, 0.92, 0.92)
FAIR, MID, TAN, WARM = (0.87, 0.70, 0.60), (0.80, 0.62, 0.50), (0.70, 0.51, 0.39), (0.83, 0.65, 0.54)
BLACK, GREY, WHITEH = (0.075, 0.062, 0.058), (0.42, 0.41, 0.40), (0.78, 0.77, 0.75)


def lapels(P, drop, wide=0.075, col=(0.86, 0.86, 0.86), tint=1.0):
    n = P.B.rest["neck"]
    top, yv = n[1] - 0.004, n[1] - drop
    for sx in (1, -1):
        rows = [(top, 0.052, 0.062), (top - 0.03, 0.036, 0.036 + wide * 0.72), (top - 0.055, 0.030, 0.034 + wide), (top - 0.062, 0.028, 0.026 + wide * 0.80),
                (yv + 0.02, 0.006, 0.030), (yv - 0.012, 0.0, 0.004)]
        P.patch([(y, sx * a, sx * b) for y, a, b in rows], col, tint=tint, lift=0.007, thick=0.004, nx=6, ny=12)


def shirt_collar(P, col=W, tint=1.0, gap=0.16):
    P.neck_ring([(0.002, -0.022), (0.004, 0.026), (0.010, 0.029), (0.021, -0.012), (0.019, -0.014), (0.008, 0.018), (0.0, -0.02)], gap, col, tint=tint,
                taper=lambda u: (1 + 0.35 * u, 1 + 0.25 * u ** 3))


def coat_collar(P, col=(0.88, 0.88, 0.88), tint=1.0, gap=0.62, h=0.036, fall=0.032):
    P.neck_ring([(0.010, -0.03), (0.010, h * 0.9), (0.016, h + 0.003), (0.026, h - 0.004), (0.050, -fall + 0.010), (0.047, -fall + 0.004), (0.020, h - 0.012), (0.006, -0.025)], gap, col, tint=tint,
                taper=lambda u: (1 + 0.25 * u ** 2, 1 - 0.30 * u ** 2), n=36)


def trench(P):
    b = (0.09, 0.075, 0.065)
    P.skin(FAIR, brow_w=0.85, lip=(0.70, 0.34, 0.32), inner=(0.30, 0.31, 0.34), open_neck=0.12, legs_to=0.36, tights=(0.12, 0.105, 0.105))
    P.hair("bob", BLACK, 3)
    P.shoes((0.06, 0.05, 0.05), style="pump")
    P.top(W, ease=0.017, sleeve=0.016, hem=0.335, flare=0.10, waist=(0.625 * P.H, 0.020), vneck=0.13, amp=0.0065, seed=3, near=2904, fold=(1.0, 1.1, 0))
    coat_collar(P)
    lapels(P, 0.135, 0.07)
    n, H = P.B.rest["neck"], P.H
    P.patch([(n[1] - 0.13, -0.028, 0.030), (0.36 * H, -0.030, 0.026)], W, lift=0.003, nx=4, ny=22)
    P.ring(0.625 * H, 0.042, (0.80, 0.80, 0.80), "cloth", 1.0)
    V = P.shell
    P.patch([(0.625 * H + 0.024, -0.03, 0.024), (0.625 * H - 0.024, -0.03, 0.024)], (0.16, 0.13, 0.11), "leather", 0, lift=0.013, nx=3, ny=3, far=0)
    P.buttons([(sx * 0.055, y * H) for y in (0.735, 0.675, 0.565, 0.505) for sx in (1, -1)], b, 0.009)
    for sx in (1, -1):
        P.patch([(0.555 * H, sx * 0.075, sx * 0.135), (0.525 * H, sx * 0.080, sx * 0.142)], (0.87, 0.87, 0.87), lift=0.006, thick=0.004, nx=5, ny=3, far=0)
    P.shoulder_bag((0.20, 0.10, 0.07), -1)


def office(P):
    P.skin(WARM, brow_w=1.35, inner=(0.90, 0.91, 0.93), open_neck=0.03, stubble=0.35)
    P.hair("short", BLACK, 5)
    P.trousers(W, amp=0.0061, hem_r=0.085, under=0.9)
    P.shoes()
    P.top(W, ease=0.012, sleeve=0.015, cuff=0.985, hem=0.556, amp=0.0065, seed=8, near=2376, smooth=12, neck=0.022, fold=(1.15, 1.0, 0))
    shirt_collar(P)
    n, H = P.B.rest["neck"], P.H
    P.patch([(n[1] - 0.02, -0.013, 0.013), (0.565 * H, -0.016, 0.016)], (0.97, 0.97, 0.97), lift=0.002, thick=0.002, nx=3, ny=18, far=0)
    tie = (0.20, 0.06, 0.08)
    P.patch([(n[1] - 0.004, -0.017, 0.017), (n[1] - 0.045, -0.011, 0.011)], tie, "shiny", 0, lift=0.010, thick=0.007, nx=5, ny=4)
    P.patch([(n[1] - 0.044, -0.013, 0.013), (0.665 * H, -0.034, 0.034), (0.605 * H, -0.040, 0.040), (0.583 * H, -0.003, 0.003)], tie, "shiny", 0, lift=0.007, thick=0.004, nx=5, ny=16)
    P.ring(0.572 * H, 0.030, (0.06, 0.05, 0.05), "leather", lift=0.010)
    P.patch([(0.735 * H, 0.055, 0.125), (0.685 * H, 0.057, 0.123)], (0.96, 0.96, 0.96), lift=0.003, thick=0.002, nx=5, ny=4, far=0)


def cardigan(P):
    P.skin((0.85, 0.68, 0.58), brow_w=0.8, lip=(0.66, 0.36, 0.33), inner=(0.83, 0.80, 0.74), open_neck=0.13, legs_to=0.35, tights=(0.20, 0.17, 0.165), age=0.3)
    P.hair("bun", (0.10, 0.075, 0.06), 9)
    P.skirt(W, hem=0.265, top=0.60, flare=0.10, ease=0.015, amp=0.0108, near=968, under=0.497)
    P.shoes((0.10, 0.06, 0.05), style="pump")
    P.top(W, "knit", ease=0.016, sleeve=0.017, hem=0.495, vneck=0.20, amp=0.0054, seed=12, near=2376, neck=0.005, fold=(1.0, 1.0, 0))
    n, H = P.B.rest["neck"], P.H
    for sx in (1, -1):
        P.patch([(n[1] - 0.03, sx * 0.050, sx * 0.075), (n[1] - 0.20, sx * -0.004, sx * 0.022), (0.502 * H, sx * -0.004, sx * 0.022)], (0.84, 0.84, 0.84), "knit", lift=0.004, nx=3, ny=22)
    P.buttons([(0.008, y * H) for y in (0.69, 0.64, 0.59, 0.54)], (0.75, 0.70, 0.62), 0.007)
    P.ring(0.51 * H, 0.045, (0.86, 0.86, 0.86), "knit", 1.0, lift=0.002, out=0.004)
    P.shoulder_bag((0.55, 0.50, 0.42), 1, (0.09, 0.30, 0.32))


def hoodie(P):
    P.skin(MID, brow_w=1.4, inner=(0.16, 0.16, 0.18), open_neck=0.06, stubble=0.2)
    P.hair("short", (0.09, 0.07, 0.06), 14)
    P.trousers(W, "denim", amp=0.0074, hem_r=0.080, seed=21, under=0.477)
    P.shoes((0.72, 0.72, 0.70), "cloth", "sneaker", (0.80, 0.80, 0.78))
    P.top(W, "shiny", ease=0.024, sleeve=0.024, hem=0.475, vneck=0.055, amp=0.0084, seed=17, near=2640, fold=(1.0, 1.0, 0), waist=(0.5 * P.H, 0.004))
    n, H = P.B.rest["neck"], P.H
    P.neck_ring([(0.004, -0.02), (0.012, 0.045), (0.050, 0.030), (0.078, -0.010), (0.070, -0.050), (0.030, -0.045)], 0.40, (0.86, 0.86, 0.86), "shiny",
                taper=lambda u: (1.15 - 0.62 * u, 1.1 - 0.35 * u))
    P.patch([(n[1] - 0.05, -0.007, 0.007), (0.48 * H, -0.007, 0.007)], (0.10, 0.10, 0.11), "metal", 0, lift=0.004, thick=0.003, nx=3, ny=20, far=0.3)
    P.ring(0.487 * H, 0.05, (0.84, 0.84, 0.84), "knit", 1.0, lift=0.001, out=0.004)
    for sx in (1, -1):
        P.patch([(0.60 * H, sx * 0.085, sx * 0.092), (0.53 * H, sx * 0.118, sx * 0.126)], (0.35, 0.35, 0.35), "cloth", 1, lift=0.004, thick=0.002, nx=3, ny=6, far=0)
    P.backpack()


def elder(P):
    P.skin((0.76, 0.60, 0.50), brow_w=1.3, lip=(0.60, 0.38, 0.34), inner=(0.72, 0.73, 0.74), brow=(0.55, 0.54, 0.52), open_neck=0.03, age=1.0)
    P.hair("crop", WHITEH, 6, near=968)
    P.trousers(W, amp=0.0081, hem_r=0.092, seed=31, under=0.490)
    P.shoes((0.09, 0.08, 0.08), "leather", "oxford", (0.10, 0.09, 0.09))
    P.top((0.70, 0.72, 0.74), ease=0.012, sleeve=0.017, hem=0.52, amp=0.0068, seed=33, near=1760, neck=0.03, tint=0, cuff=0.98, fold=(1, 1.1, 0))
    P.top(W, "quilt", ease=0.034, sleeve=0.030, cuff=0.10, hem=0.485, amp=0.0041, seed=35, near=2024, neck=0.026, vneck=0.05, bare_arms=True, smooth=16)
    n, H = P.B.rest["neck"], P.H
    P.neck_ring([(0.010, -0.03), (0.018, 0.030), (0.034, 0.028), (0.036, -0.03)], 0.30, W, "quilt")
    P.patch([(n[1] - 0.045, -0.008, 0.008), (0.49 * H, -0.008, 0.008)], (0.22, 0.22, 0.22), "metal", 0, lift=0.004, thick=0.003, nx=3, ny=18, far=0.3)


def raincoat(P):
    P.skin(TAN, brow_w=1.4, inner=(0.3, 0.3, 0.32), open_neck=0.05, stubble=0.5)
    P.trousers((0.20, 0.21, 0.23), amp=0.0074, seed=41, tint=0, under=0.400)
    P.shoes((0.08, 0.09, 0.09), "shiny", "boot", (0.05, 0.05, 0.05))
    P.top(W, "shiny", ease=0.034, sleeve=0.030, hem=0.36, flare=0.10, amp=0.0092, seed=43, near=3784, hood=True, cuff=0.99, smooth=16, fold=(1.1, 1.0, 0))
    n, H = P.B.rest["neck"], P.H
    P.patch([(n[1] - 0.05, -0.035, 0.012), (0.37 * H, -0.035, 0.012)], (0.88, 0.88, 0.88), "shiny", lift=0.004, nx=4, ny=22)
    P.buttons([(-0.012, y * H) for y in (0.74, 0.665, 0.59, 0.515, 0.44)], (0.25, 0.25, 0.25), 0.008)
    for sx in (1, -1):
        P.patch([(0.545 * H, sx * 0.085, sx * 0.165), (0.515 * H, sx * 0.085, sx * 0.168)], (0.85, 0.85, 0.85), "shiny", lift=0.006, nx=5, ny=3, far=0)


def hero(P):
    P.skin(FAIR, brow_w=0.8, lip=(0.74, 0.26, 0.26), inner=(0.12, 0.12, 0.14), open_neck=0.10, legs_to=0.32, tights=(0.09, 0.08, 0.085))
    P.hair("long", (0.085, 0.06, 0.05), 23)
    P.shoes((0.05, 0.045, 0.045), style="boot")
    P.top(W, ease=0.016, sleeve=0.015, hem=0.30, flare=0.085, waist=(0.63 * P.H, 0.016), vneck=0.09, amp=0.0062, seed=51, near=2904, fold=(1.0, 1.0, 0))
    coat_collar(P, gap=0.5, h=0.042, fall=0.026)
    lapels(P, 0.095, 0.055)
    n, H = P.B.rest["neck"], P.H
    P.patch([(n[1] - 0.09, -0.012, 0.030), (0.32 * H, -0.012, 0.030)], W, lift=0.003, nx=4, ny=22)
    P.buttons([(0.010, y * H) for y in (0.735, 0.68, 0.625, 0.57)], (0.05, 0.05, 0.05), 0.010)
    P.neck_ring([(0.004, -0.018), (0.010, 0.040), (0.028, 0.046), (0.042, 0.018), (0.040, -0.018), (0.020, -0.035)], 0, (0.50, 0.47, 0.44), "knit", 0, n=26)


def pupil(P):
    P.skin(FAIR, inner=(0.92, 0.93, 0.95), open_neck=0.03, legs_to=0.36, socks=(0.20, (0.90, 0.90, 0.90)), brow_w=0.8)
    P.hair("pony", (0.07, 0.055, 0.05), 27)
    P.skirt((0.13, 0.16, 0.26), hem=0.315, top=0.62, flare=0.18, ease=0.012, pleats=18, tint=0, near=1144, under=0.522)
    P.shoes((0.05, 0.045, 0.05), style="oxford")
    P.top((0.12, 0.15, 0.25), "knit", ease=0.013, sleeve=0.015, hem=0.52, vneck=0.085, amp=0.0051, seed=61, near=2200, tint=0, neck=0.01, fold=(1, 1, 0))
    shirt_collar(P, (0.93, 0.93, 0.95), 0, 0.22)
    n = P.B.rest["neck"]
    P.patch([(n[1] - 0.012, -0.012, 0.012), (n[1] - 0.075, -0.018, 0.018)], (0.45, 0.10, 0.12), "shiny", 0, lift=0.012, thick=0.005, nx=3, ny=5, far=0)
    P.backpack((0.16, 0.30, 0.33), (0.10, 0.18, 0.20), (0.27, 0.36, 0.15))


def cook(P):
    P.skin(TAN, brow_w=1.4, inner=(0.80, 0.80, 0.78), open_neck=0.05, short=True, stubble=0.6)
    P.hair("short", (0.10, 0.09, 0.085), 71)
    P.trousers(W, amp=0.0081, seed=73, under=0.500)
    P.shoes((0.10, 0.10, 0.11), "shiny", "boot")
    P.top((0.84, 0.84, 0.81), "knit", ease=0.016, sleeve=0.022, cuff=0.40, hem=0.50, amp=0.0068, seed=75, near=2024, tint=0, neck=0.012, fold=(1.1, 1, 0))
    P.neck_ring([(0.004, -0.012), (0.007, 0.004), (0.014, 0.002), (0.014, -0.016)], 0, (0.78, 0.78, 0.76), "knit", 0, n=24)
    n, H = P.B.rest["neck"], P.H
    w = P.slice(0.56 * H)[0]
    P.patch([(n[1] - 0.10, -0.095, 0.095), (0.665 * H, -0.12, 0.12), (0.62 * H, -w * 0.98, w * 0.98)], W, "cloth", 1, lift=0.015, thick=0.003, nx=11, ny=14)
    a = P.B
    f = P.slice(0.55 * H)[1]
    import numpy as np
    import geo as G
    xs = np.linspace(-1, 1, 25)
    rows = [np.array([[x * w * (1.08 + 0.05 * u), 0.628 * H - u * 0.30 * H, (f + 0.046 + 0.03 * u) * np.sqrt(max(0.05, 1 - 0.72 * x * x)) + 0.004 * u * np.sin(x * 11 + 1)] for x in xs]) for u in np.linspace(0, 1, 12)]
    V, F = G.loft(rows, close=False, cap=False)
    T = G.tris(F)
    T = T if G.normals(V, T)[:, 2].mean() > 0 else T[:, ::-1]
    V, T, lin = G.hem(V, T, 0.003, 0.005)
    P.add(V, T, W, "cloth", 1, P.skirt_weights(V, a.near.take(V, a.W), 0.55 * H), far=0.4)
    P.ring(0.625 * H, 0.022, (0.80, 0.80, 0.80), "cloth", 1, lift=0.019, out=0.003)


def auntie(P):
    P.skin((0.80, 0.63, 0.52), lip=(0.66, 0.34, 0.32), inner=(0.35, 0.22, 0.26), open_neck=0.04, brow=(0.16, 0.13, 0.12), age=0.7)
    P.hair("perm", (0.17, 0.14, 0.13), 81, near=1496)
    P.trousers(W, amp=0.0074, hem_r=0.086, seed=83, under=0.457)
    P.shoes((0.10, 0.09, 0.10), "leather", "oxford")
    P.top(W, "quilt", ease=0.030, sleeve=0.028, hem=0.455, flare=0.03, amp=0.0061, seed=85, near=2640, neck=0.022, fold=(0.7, 1, 0))
    n, H = P.B.rest["neck"], P.H
    P.neck_ring([(0.008, -0.03), (0.016, 0.034), (0.032, 0.032), (0.034, -0.03)], 0.20, W, "quilt")
    P.patch([(n[1] - 0.02, -0.010, 0.010), (0.465 * H, -0.010, 0.010)], (0.8, 0.8, 0.8), "cloth", 1, lift=0.004, thick=0.003, nx=3, ny=18, far=0.3)
    P.buttons([(0, y * H) for y in (0.76, 0.69, 0.62, 0.55, 0.49)], (0.12, 0.10, 0.10), 0.009)
    P.shoulder_bag((0.12, 0.10, 0.11), -1, (0.09, 0.17, 0.24))


F = dict  # face shape: folder/target: amount


def face(**k):
    return {q.replace("__", "/", 1).replace("_", "-"): v for q, v in k.items()}


LOOKS = [
    F(name="hoodie", dress=hoodie, body=F(sex="male", age=0.95, weight=-0.15, muscle=0.05, tall=1.74, face=face(head__head_oval=0.5))),
    F(name="trench", dress=trench, body=F(sex="female", age=1.0, weight=-0.25, tall=1.63, face=face(head__head_oval=0.6))),
    F(name="office", dress=office, body=F(sex="male", age=1.35, weight=0.15, tall=1.72, face=face(head__head_rectangular=0.4))),
    F(name="cardigan", dress=cardigan, body=F(sex="female", age=1.3, weight=0.05, tall=1.58, face=face(head__head_round=0.4))),
    F(name="elder", dress=elder, body=F(sex="male", age=1.95, weight=-0.3, muscle=-0.4, tall=1.63, face=face(head__head_square=0.2))),
    F(name="raincoat", dress=raincoat, body=F(sex="male", age=1.4, weight=0.45, tall=1.69, face=face(head__head_fat_incr=0.3))),
    F(name="hero", dress=hero, body=F(sex="female", age=1.0, weight=-0.35, tall=1.66, face=face(head__head_oval=0.4))),
    F(name="pupil", dress=pupil, body=F(sex="female", age=0.35, weight=-0.1, tall=1.28)),
    F(name="cook", dress=cook, body=F(sex="male", age=1.5, weight=0.6, tall=1.68, face=face(head__head_round=0.5))),
    F(name="auntie", dress=auntie, body=F(sex="female", age=1.75, weight=0.4, tall=1.55, face=face(head__head_round=0.5))),
]
