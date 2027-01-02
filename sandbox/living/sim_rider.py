"""The woman at the tram window, made with Blender's own tools instead of hand-placed shapes (actors/traffic.js windowRider is
her stand-in in the browser, and is replaced here at render setup).

jacket  a cloth simulation: a coat with a fold-over collar, cut a little too large, falls onto a body and is frozen
hair    a groom: a dark underlayer combed over the scalp, and on it a short soft crop that follows strokes drawn from the shot's
        camera, with wisps beside the face and single hairs round the outline. Hair curves. Combed, not simulated: she sits still
light   lamps at the window at the right, weak ones for the car behind her, and a trace of warm shop light from the street below

Frame of all numbers: metres in the rider's own space, Blender axes: x to the right of the shot, y out of the window, z up.
Everything is seeded; the cloth is solved once and cached in ~/.cache/ember-local/sim (never committed).

    python sim_rider.py --export <repo>/src/living/actors/window-rider.data.js     the light version for the browser
"""
import base64
import hashlib
import math
import os
import sys
import time

import bpy
import numpy as np
from mathutils import Matrix, Vector

HEAD = np.array([0.010, 0.0, 0.580])
FACE, BODY = math.radians(50), math.radians(17)  # how far head and shoulders turn to the right of straight out
SKULL = np.array([0.067, 0.084, 0.099])          # half width, half depth, height over the centre
LOW = 0.132                                      # the hair hangs: its shell closes slower below the centre
CACHE = os.path.join(os.path.expanduser("~"), ".cache", "ember-local", "sim")


def turn(a):
    """Rotation about z that takes 'out of the window' (y) toward the right of the shot (x)."""
    c, s = math.cos(a), math.sin(a)
    return np.array([[c, s, 0], [-s, c, 0], [0, 0, 1]])


# ------------------------------------------------------------------------------------------------ jacket
NTH, N_COAT, N_COLLAR = 112, 20, 17
STEPS = 30
OPEN = math.radians(26)  # half of the gap at the throat
SLANT = math.radians(68)


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def torso(th, t):
    """Shoulders as a surface: th = angle round the neck from the front, t = 0 at the neck, 1 at the arms, then down."""
    s, c = np.sin(th), np.cos(th)
    neck = np.stack([0.056 * s, 0.054 * c - 0.004], -1)
    k = 2.6
    r = (np.abs(s / 0.245) ** k + np.abs(c / 0.108) ** k) ** (-1 / k)
    rim = np.stack([r * s, r * c - 0.012], -1)
    u = np.clip(t, 0, 1)[..., None]
    side = np.abs(s) ** 1.5
    top = 0.456 - 0.012 * np.cos(th)                                      # the nape sits higher than the throat
    ramp = (0.080 * side + 0.050 * (1 - side)) * np.clip(t, 0, 1) ** 0.85  # the slope of the shoulder
    edge = 0.036 * smooth(0.62, 1.0, t) ** 1.6
    z = top - ramp - edge - np.maximum(t - 1, 0) * 0.22
    xy = neck + (rim - neck) * (np.sin(u * math.pi / 2) * 0.35 + u * 0.65)
    xy = xy * (1 + 0.05 * np.maximum(t - 1, 0))[..., None]
    return np.concatenate([xy, z[..., None]], -1)


def grid_mesh(name, P, closed):
    nu, nv = P.shape[:2]
    me = bpy.data.meshes.new(name)
    i = np.arange(nu * nv).reshape(nu, nv)
    a = i if closed else i[:-1]
    b = np.roll(i, -1, 0) if closed else i[1:]
    f = np.stack([a[:, :-1], a[:, 1:], b[:, 1:], b[:, :-1]], -1)  # facing out: cloth falls through a body turned inside out
    f = f.reshape(-1, 4)
    me.from_pydata(P.reshape(-1, 3).tolist(), [], f.tolist())
    me.polygons.foreach_set("use_smooth", np.ones(len(me.polygons), bool))
    return me


def jacket_pattern():
    """The coat before it falls: hem .. shoulder .. neck seam .. collar stand .. fold .. collar leaf."""
    th = np.linspace(OPEN * 0.35, 2 * math.pi - OPEN * 0.35, NTH)
    T = np.linspace(1.75, 0.0, N_COAT)
    A = torso(th[:, None].repeat(N_COAT, 1), T[None].repeat(NTH, 0))
    n = np.stack([np.sin(th), np.cos(th), np.zeros(NTH)], -1)[:, None]
    A = A + n * 0.010 * np.minimum(1, 0.3 + T)[None, :, None] + np.array([0, 0, 0.012])
    front = np.minimum(np.abs(th), np.abs(2 * math.pi - th))
    back = 1 - (front - th[0]) / (math.pi - th[0])                        # 1 at the front edge, 0 at the nape
    sign = np.where(th < math.pi, 1.0, -1.0)
    leaf_len = 0.064 + 0.078 * smooth(0.45, 0.95, back)
    stand = 0.036
    B = np.zeros((NTH, N_COLLAR, 3))
    for j in range(N_COLLAR):
        u = (j + 1) / N_COLLAR
        L = stand + leaf_len + 0.012
        s = u * L
        up = np.minimum(s, stand)
        t = th + sign * back * SLANT * np.clip((s - stand - 0.012) / leaf_len, 0, 1)   # the front edge slants back to a point over the shoulder
        m = np.stack([np.sin(t), np.cos(t), np.zeros(NTH)], -1)
        base = torso(t, np.zeros(NTH)) + m * 0.003 + np.array([0, 0, 0.012])
        base = base + m * (0.10 * up)[:, None] + np.array([0, 0, 1.0]) * up[:, None]
        bend = np.clip((s - stand) / 0.012, 0, 1) * math.pi
        base = base + m * (0.0045 * (1 - np.cos(bend)))[:, None] + np.array([0, 0, 1.0]) * (0.0045 * np.sin(bend))[:, None]
        down = np.maximum(s - stand - 0.012, 0)
        out = m * 0.76 + np.array([0, 0, -0.65])
        B[:, j] = base + out * down[:, None]
    return np.concatenate([A, B], 1), th


def solve_jacket():
    """Blender cloth, 30 steps: returns the resting vertices as a (NTH, rows, 3) array in the coat's own turn."""
    P, th = jacket_pattern()
    src = open(os.path.abspath(__file__), "rb").read().split(b"# ---- end of the cloth")[0]
    key = os.path.join(CACHE, "jacket-%s-%s.npy" % (bpy.app.version_string.split()[0], hashlib.sha1(src).hexdigest()[:12]))
    if os.path.exists(key):
        return np.load(key), th, 0.0
    t0 = time.time()
    keep = bpy.context.window.scene if bpy.context.window else None
    sc = bpy.data.scenes.new("rider.cloth")
    sc.frame_start, sc.frame_end = 1, STEPS
    sc.render.fps = 24
    a = np.linspace(0, 2 * math.pi, 120, endpoint=False)
    body = torso(a[:, None].repeat(40, 1), np.linspace(1.8, 0, 40)[None].repeat(120, 0))
    neck = np.stack([np.stack([0.050 * np.sin(a), 0.050 * np.cos(a) - 0.004, np.full_like(a, z)], -1) for z in np.linspace(0.467, 0.54, 8)], 1)
    ob_b = bpy.data.objects.new("rider.body", grid_mesh("rider.body", np.concatenate([body, neck], 1), True))
    sc.collection.objects.link(ob_b)
    ob_b.modifiers.new("hit", "COLLISION")
    ob_b.collision.thickness_outer, ob_b.collision.cloth_friction = 0.003, 12
    ob = bpy.data.objects.new("rider.coat", grid_mesh("rider.coat", P, False))
    sc.collection.objects.link(ob)
    n = P.shape[1]
    w = np.zeros(P.shape[:2])
    w[:, :3] = 1.0                      # the coat hangs on past the picture
    w[:, N_COAT - 2:N_COAT + 1] = 0.5   # the neck seam sits on the neck
    vg = ob.vertex_groups.new(name="pin")
    for i, x in enumerate(w.reshape(-1)):
        if x:
            vg.add([i], float(x), "REPLACE")
    m = ob.modifiers.new("cloth", "CLOTH")
    s, c = m.settings, m.collision_settings
    s.quality, s.mass, s.air_damping = 4, 0.35, 1.5
    s.tension_stiffness = s.compression_stiffness = 7
    s.shear_stiffness, s.bending_stiffness = 2.5, 0.8
    s.tension_damping = s.compression_damping = s.shear_damping = 8
    s.vertex_group_mass, s.pin_stiffness = "pin", 1.0
    s.shrink_min = -0.008               # cut 1 % too large: worn cloth finds its own folds
    c.collision_quality, c.distance_min = 2, 0.003
    c.use_self_collision, c.self_distance_min, c.self_friction = True, 0.003, 8
    m.point_cache.frame_start, m.point_cache.frame_end = 1, STEPS
    vl = sc.view_layers[0]
    for f in range(1, STEPS + 1):
        sc.frame_set(f)
    ev = ob.evaluated_get(vl.depsgraph)
    co = np.zeros(NTH * n * 3, np.float32)
    ev.data.vertices.foreach_get("co", co)
    for o in (ob, ob_b):
        bpy.data.objects.remove(o)
    bpy.data.scenes.remove(sc)
    if keep and bpy.context.window:
        bpy.context.window.scene = keep
    Q = co.reshape(NTH, n, 3)
    os.makedirs(CACHE, exist_ok=True)
    np.save(key, Q)
    return Q, th, time.time() - t0
# ---- end of the cloth


# ------------------------------------------------------------------------------------------------ hair
def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


H = turn(FACE)  # head axes in the shot: columns right ear, face, up


def shell(p, lift):
    """Nearest-ish point on the scalp blown up by `lift` metres, and its normal. The lower half is a longer egg: hair hangs."""
    q = p @ H
    r = np.where(q[..., 2:] > 0, 1.0, 0) * np.array([0, 0, SKULL[2]]) + np.where(q[..., 2:] > 0, 0, 1.0) * np.array([0, 0, LOW]) + np.array([SKULL[0], SKULL[1], 0])
    d = unit(q / r)
    n = unit(d / r)
    return (d * r + n * lift[..., None]) @ H.T, n @ H.T


WHORL = unit(np.array([-0.50, -0.05, 0.86]))  # crown the hair falls away from, a little left as the shot's camera sees it
NP = 14
N_GUIDES, N_STRANDS, N_CROWN, N_LOCKS, N_NAPE = 420, 24000, 2500, 900, 5000
RADIUS = 0.00013
LOCKS = (0.42,0.10,0.90,0.45,7)  # locks you can tell apart: share of dark ones, their grey, thinning of the lit edge, top contrast, width (px)
STRIPE = 0.3, 1.5, 0.0024  # locks across the whole head: how much lighter and darker, their spacing in strokes, how far they stand up
WAVE = 0.0022, 0.062  # metres: how far a lock swings to the side, and the length of one wave
RIM = 0.3  # warm light that the lamps outside leave along the lit edge and the crest
MASS, THROUGH = 0.55, 0.55  # how much hair shades as one soft mass, and how much light one strand lets on


def scalp_roots(rng, n, low=-0.60):
    """Directions spread evenly over the part of the head that grows hair: not the face, not below the nape's hairline."""
    out = np.zeros((0, 3))
    while len(out) < n:
        d = unit(rng.normal(size=(4 * n, 3)))
        f = d @ H
        face = ((f[:, 1] > 0.70) & (f[:, 2] < 0.50)) | ((f[:, 1] > 0.22) & (f[:, 2] < -0.05))
        out = np.concatenate([out, d[~face & (f[:, 2] > low)]])
    return out[:n]


def fringe(d):
    """How much a root belongs to the fringe: short, swept to the side, and standing off the head at its ends."""
    f = d @ H
    return smooth(0.10, 0.50, f[:, 1]) * smooth(0.30, 0.65, f[:, 2])


def spread(rng, n):
    """scalp_roots, thinned until no two are close: guide strands, not a random draw with holes in it."""
    d = scalp_roots(rng, n * 8)
    keep, far = [0], np.full(len(d), 9.0)
    for _ in range(n - 1):
        far = np.minimum(far, np.linalg.norm(d - d[keep[-1]], axis=1))
        keep.append(int(np.argmax(far)))
    return d[keep]


def cut_line(p):
    """Height at which the scissors went round: up at the nape, longest over and before the ear, short again beside the face."""
    ahead = (p @ H)[..., 1] / SKULL[1]
    ear = np.exp(-((ahead + 0.18) / 0.17) ** 2) * smooth(0.0, 0.03, (p @ H)[..., 0])           # tucked up over the lobe of the near ear
    return -0.089 - 0.028 * smooth(-0.55, 0.10, ahead) + 0.080 * smooth(0.45, 0.85, ahead) + 0.045 * ear


def comb(rng):
    """Guide strands: each leaves the scalp away from the crown and to the side it is combed, keeps some of its own direction, and
    bends over under its weight as it gets longer. Traced on the scalp itself; groom() lifts it off."""
    d = spread(rng, N_GUIDES)
    flat = np.zeros(N_GUIDES)
    p, n = shell(d * SKULL.mean(), flat)
    f = d @ H
    front = fringe(d)
    right = smooth(-0.62, -0.25, d[:, 0]) * smooth(-0.05, 0.45, d[:, 2])
    whole = 0.225 * rng.uniform(0.85, 1.1, N_GUIDES)
    layer = rng.uniform(0.080, 0.165, N_GUIDES)                         # the cut is layered: some of the top is shorter
    length = np.where(rng.uniform(size=N_GUIDES) < 0.55 * smooth(0.1, 0.5, d[:, 2]), layer, whole)
    length = length * (1 - front) + 0.105 * rng.uniform(0.85, 1.15, N_GUIDES) * front
    ragged = rng.normal(0, 0.008, N_GUIDES) + 0.105 * front * rng.uniform(0.85, 1.1, N_GUIDES)   # the fringe ends above the brow
    away = unit(unit(p) - WHORL)
    swirl = np.cross(WHORL, away) * np.exp(-((1 - d @ WHORL) / 0.10))[:, None]
    v = unit(away * 0.9 + 1.2 * swirl + np.array([2.2, -0.15, 0.0]) * right[:, None] + np.array([0, 0, -0.25]))
    own = rng.normal(0, 0.14, N_GUIDES)
    phase = 5 * d[:, 0] + 3 * np.sin(4 * d[:, 1] + 2 * d[:, 2]) + rng.normal(0, 0.5, N_GUIDES)   # neighbours bend together
    step = 0.225 * 1.1 / (3 * NP)
    pts, go, s = [p], np.ones(N_GUIDES, bool), np.zeros(N_GUIDES)
    for _ in range(3 * NP):
        steep = np.clip(1 - p[:, 2] / SKULL[2], 0, 1)
        g = (smooth(0.03, 0.150, s + 0.060 * steep) * (1 - 0.55 * front))[:, None]
        want = (1 - g) * v + g * np.array([0.0, 0.0, -1.0]) + np.cross(n, v) * (own * (1 - g[:, 0]) + 0.50 * np.sin(s * 48 + phase))[:, None]
        v = unit(0.62 * v + 0.38 * unit(want))
        v = unit(v - n * (v * n).sum(1, keepdims=True))
        go = go & (s < length) & (p[:, 2] > cut_line(p) + ragged)
        s = s + step * go
        q, n = shell(p + v * (step * go)[:, None], flat)
        p = np.where(go[:, None], q, p)
        pts.append(p)
    G = np.stack(pts, 1)
    out = np.zeros((N_GUIDES, NP, 3))
    for i in range(N_GUIDES):                                          # even spacing along what grew
        a = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(G[i], axis=0), axis=1))])
        at = np.linspace(0, max(a[-1], 1e-4), NP)
        out[i] = np.stack([np.interp(at, a, G[i, :, k]) for k in range(3)], -1)
    return d, out


def nearest(a, b, k):
    """The k nearest of b to every a, and how far."""
    ids, far = [], []
    for part in np.array_split(a, max(1, len(a) // 4000)):
        m = ((part[:, None] - b[None]) ** 2).sum(-1)
        i = np.argpartition(m, k, 1)[:, :k]
        ids.append(i)
        far.append(np.take_along_axis(m, i, 1))
    return np.concatenate(ids), np.sqrt(np.concatenate(far))


def between(d, gd, G):
    """Strands from roots d, each blended from the guides round it. Guides combed another way (across the parting) don't count."""
    ids, far = nearest(d, gd, 5)
    t = unit(G[:, 4] - G[:, 0])
    first = np.take_along_axis(ids, far.argmin(1)[:, None], 1)
    w = np.exp(-(far / 0.11) ** 2) * np.clip((t[ids] * t[first]).sum(-1), 0.02, 1) ** 4
    w = w / w.sum(1, keepdims=True)
    root, _ = shell(d * SKULL.mean(), np.full(len(d), 0.0))
    return root[:, None] + ((G[ids] - G[ids][:, :, :1]) * w[..., None, None]).sum(1), ids[np.arange(len(d)), w.argmax(1)]


# The haircut itself, laid over the combed hair: one soft mass that leaves the crown at the upper left, runs forward to a short ragged
# tip and falls ever steeper toward the nape. Drawn as strokes in the picture of the shot's camera (pixels of 1280 x 640, from EYE) and
# laid on the head from there; every strand runs somewhere between two neighbouring strokes, so there are no locks with gaps between.
EYE = np.array([0.2600, -0.4537, 0.5660])
VIEW = np.array([[0.99968, 0.00036, -0.02549], [-0.02549, 0.01402, -0.99958], [0.0, 0.99990, 0.01402]])  # columns: right, up, back
FOCAL = 792.0
STROKES = [
    [(40, 114), (84, 81), (156, 84), (250, 109), (310, 139), (346, 162)],
    [(34, 132), (80, 94), (160, 97), (248, 124), (304, 155), (338, 173)],
    [(30, 152), (84, 120), (164, 118), (236, 144), (292, 180), (330, 202)],
    [(28, 176), (78, 142), (150, 138), (224, 168), (280, 214), (316, 262), (324, 306)],
    [(26, 204), (68, 168), (134, 164), (206, 200), (260, 254), (296, 316), (306, 376), (300, 418)],
    [(24, 236), (62, 200), (120, 194), (184, 232), (234, 294), (266, 366), (278, 432)],
    [(40, 272), (80, 236), (128, 232), (176, 272), (214, 340), (236, 414), (244, 478)],
    [(72, 100), (92, 148), (124, 198), (160, 262), (188, 340), (206, 394), (214, 428)],
    [(98, 84), (74, 122), (84, 204), (108, 286), (120, 370), (128, 482)],
    [(110, 82), (50, 120), (40, 210), (54, 298), (62, 380), (66, 436)],
    [(120, 78), (32, 108), (10, 200), (8, 290), (16, 370), (32, 474)],
    [(124, 74), (24, 98), (-8, 186), (-18, 290), (-10, 370), (4, 446)],
]
FACE_STROKES = [  # beside the face: short wisps, the window's light goes right through them
    [(296, 152), (318, 166), (334, 196), (340, 236), (337, 282), (326, 344)],
    [(302, 152), (326, 168), (343, 200), (350, 240), (348, 286), (337, 352)],
    [(306, 154), (332, 176), (349, 212), (354, 250), (352, 296), (341, 366)],
]


GAP_STROKES = [  # pairs a few pixels apart: the dark between two strands
    ([(224, 176), (272, 220), (302, 272), (314, 320)], [(222, 180), (268, 224), (298, 276), (310, 324)]),
    ([(180, 206), (234, 260), (262, 320), (276, 390)], [(178, 210), (230, 264), (258, 324), (272, 394)]),
    ([(128, 222), (180, 272), (214, 344), (232, 430)], [(124, 224), (176, 276), (210, 348), (228, 434)]),
]
EAR_STROKES = [[(140, 318), (170, 378), (186, 430), (190, 478)], [(172, 308), (208, 374), (224, 424), (222, 476)]]   # down over the ear, as in the film
OVER_STROKES = [[(150, 300), (188, 370), (200, 420), (196, 466)], [(184, 300), (222, 368), (232, 424), (222, 462)]]
FILL_STROKES = [  # over the crown, where the comb begins
    [(62, 122), (104, 112), (156, 118), (216, 140), (262, 190)],
    [(48, 150), (94, 134), (150, 142), (208, 170), (246, 228)],
    [(40, 184), (86, 158), (140, 164), (192, 200), (222, 262)],
]
SWEEP_STROKES = [  # the fine bright strands that run from the crown down into the front
    [(120, 98), (192, 110), (254, 134), (308, 156), (340, 172)],
    [(118, 116), (188, 128), (246, 154), (292, 186), (312, 216)],
    [(146, 138), (216, 162), (264, 200), (292, 240), (304, 276)],
]
FORE_STROKES = [  # the forelock's own strands, drawn together into one swept tip
    [(112, 92), (178, 82), (252, 93), (302, 122), (339, 152)],   # one long sweep from the crown into the tip
    [(128, 108), (196, 99), (262, 113), (304, 136), (337, 154)],
    [(172, 122), (240, 126), (290, 141), (333, 158)],
]


def off_neck(P, gap):
    """Hair lower than the skull lies on the neck, not in it."""
    lo, hi = np.array([0.0, -0.004, 0.45]) - HEAD, H @ np.array([0, -0.018, 0]) + [0, 0, -0.03]     # the neck in head()
    k = np.clip((P[..., 2:] - lo[2]) / (hi[2] - lo[2]), 0, 1)
    mid = lo * (1 - k) + hi * k
    way = P[..., :2] - mid[..., :2]
    far = np.maximum(np.linalg.norm(way, axis=-1, keepdims=True), 1e-6)
    r = 0.0515 * (1 + 0.25 * (1 - k) ** 2) + gap[..., None]
    on = smooth(-0.055, -0.085, P[..., 2])[..., None]
    out = P.copy()
    out[..., :2] += way / far * np.maximum(r - far, 0) * on
    return out


def onto_head(px, lift):
    """Where the line of sight through a pixel meets the scalp blown up by `lift` metres; past the outline, where it comes closest."""
    ray = np.stack([(px[..., 0] - 640) / FOCAL, (320 - px[..., 1]) / FOCAL, -np.ones(px.shape[:-1])], -1) @ VIEW.T
    o = EYE - HEAD

    def deep(t):
        q = (o + ray * t[..., None]) @ H
        r = np.where(q[..., 2:] > 0, SKULL[2], LOW) * np.array([0, 0, 1.0]) + np.array([SKULL[0], SKULL[1], 0])
        return np.linalg.norm(q / (r + lift[..., None]), axis=-1)
    ts = np.linspace(0.30, 0.62, 65)
    D = np.stack([deep(np.full(px.shape[:-1], t)) for t in ts], -1)
    mid = ts[D.argmin(-1)]
    a, b = np.full_like(mid, 0.25), mid
    for _ in range(22):
        m = (a + b) / 2
        inside = deep(m) < 1
        a, b = np.where(inside, a, m), np.where(inside, m, b)
    return o + ray * np.where(D.min(-1) < 1, b, mid)[..., None]


def along(strokes, v, t):
    """Point at share t of the way (n, NP) down the stroke at place v, (n,) or (n, NP), between the drawn ones."""
    fine = np.linspace(0, 1, 65)
    C = []
    for s in strokes:
        s = np.array(s, float)
        c = np.stack([np.interp(fine, np.linspace(0, 1, len(s)), s[:, k]) for k in range(2)], -1)
        for _ in range(30):                                             # rounds the corners off
            c[1:-1] = 0.5 * c[1:-1] + 0.25 * (c[:-2] + c[2:])
        C.append(c)
    C = np.array(C)
    v = np.clip(v, 0, len(C) - 1.0001)
    v = np.broadcast_to(v[:, None] if v.ndim == 1 else v, t.shape)
    i, k = v.astype(int), (v % 1)[..., None]
    x = np.clip(t, 0, 1) * 64
    j = np.minimum(x.astype(int), 63)
    f = (x - j)[..., None]
    at = lambda i: C[i, j] * (1 - f) + C[i, j + 1] * f  # noqa: E731
    return at(i) * (1 - k) + at(i + 1) * k


def laid(rng, strokes, n, clumps, rise, short, tousle, loose, under):
    """Strands between strokes: each joins from inside the hair somewhere along the way, wanders a little and ends on its own."""
    u = np.linspace(0, 1, NP)[None]
    gap = np.array([np.linalg.norm(np.array(a)[-1] - np.array(b)[-1]) + np.linalg.norm(np.array(a)[2] - np.array(b)[2]) for a, b in zip(strokes, strokes[1:])])
    edge = np.concatenate([[0], np.cumsum(gap / gap.sum())])
    v = np.interp(rng.uniform(0, 1, n), edge, np.arange(len(strokes)))
    vc = np.sort(np.interp(rng.uniform(0, 1, clumps), edge, np.arange(len(strokes))))
    c = np.clip(np.searchsorted(vc, v), 0, clumps - 1)
    t0 = 0.80 * rng.uniform(0, 1, (n, 1)) ** 1.1 - 0.06
    end = 1 - short * rng.uniform(0, 1, clumps)[c][:, None] ** 1.5 - 0.6 * short * rng.uniform(0, 1, (n, 1))
    t = np.maximum(t0 + (np.maximum(end, t0 + 0.14) - t0) * u, 0)
    # tufts take their own course across the sweep, over and under their neighbours; small locks lean together toward their ends
    tuft = rng.integers(0, clumps // 3, n)
    m = clumps // 3
    course = rng.normal(0, 0.10 * tousle, m)[tuft][:, None] * (t - t0)
    bend = rng.uniform(2.5, 6, m)[tuft][:, None] * t + rng.uniform(0, 6.28, m)[tuft][:, None]
    big = 0.5 * np.sin(2.1 * v[:, None] + 7 * t) + 0.5 * np.sin(1.3 * v[:, None] - 9 * t + 2)
    go = v[:, None] + course + 0.045 * tousle * np.sin(bend) * smooth(0, 0.3, t) + 0.035 * tousle * big * smooth(0, 0.3, t)
    pull = rng.uniform(0.0, 0.5, clumps)[c][:, None] * smooth(0.3, 1.0, t)
    go = go + (vc[c] - v)[:, None] * pull * np.exp(-((vc[c] - v) / 0.15) ** 2)[:, None]
    px = along(strokes, go, t) + rng.normal(0, 1, (n, 1, 2)) * [9.0, 3.5] * (1 - smooth(0, 0.35, t))[..., None]
    way = unit(np.gradient(px, axis=1))
    side = np.stack([-way[..., 1], way[..., 0]], -1)
    curl = np.sin(10.5 * t + 0.8 * v[:, None] + rng.normal(0, 0.9, m)[tuft][:, None]) * rng.uniform(0.3, 1.5, m)[tuft][:, None]
    px = px + side * (1.5 * tousle * curl * smooth(0.02, 0.25, t) * (1 - 0.6 * smooth(260, 400, px[..., 1])))[..., None]
    fly = (rng.uniform(size=n) < loose)[:, None]
    own = rng.normal(0, 1.1 * tousle, (n, 1)) * (t - t0) + fly * rng.normal(0, 4 * tousle, (n, 1)) * (t - t0) ** 2
    own = own + 0.25 * tousle * np.sin(rng.uniform(5, 14, (n, 1)) * t + rng.uniform(0, 6.28, (n, 1)))
    px = px + side * own[..., None]
    deep = np.clip(0.6 * rng.uniform(0, 1, (n, 1)) + 0.4 * rng.uniform(0, 1, m)[tuft][:, None], 0, 1)
    lift = rise[0] + (rise[1] - rise[0]) * deep * smooth(0, 0.35, u) + fly * rng.uniform(0, 0.006, (n, 1)) * u ** 2
    lift = lift + 0.0035 * smooth(0.05, 0.3, t) * smooth(1.5, 4.0, v)[:, None] * np.sin(2.6 * go + 5 * t + 1.5 * np.sin(6 * t + go)) * (1 - np.exp(-(((px - [65, 190]) / [45, 75]) ** 2).sum(-1)))   # soft hills and hollows, none on the crown's left, where they drew a square
    lift = lift * (1 - 0.35 * smooth(300, 440, px[..., 1])) + 0.004 * np.exp(-((px - [172, 380]) ** 2).sum(-1) / 38 ** 2)   # and out over the ear
    stripe = np.sin(2 * math.pi * go / STRIPE[1] + 1.3 * np.sin(3 * t + 0.7 * go)) * (clumps >= 90)   # broad locks, light beside dark
    lift = lift + STRIPE[2] * stripe * smooth(0.05, 0.3, t)
    lift = lift + 0.0015 * (clumps == 40) * smooth(280, 340, px[..., 0]) * (1 - smooth(150, 200, px[..., 1]))   # the forelock's tip stands out past the head
    P = onto_head(px, lift)
    for _ in range(2):
        P[:, 1:-1] = 0.5 * P[:, 1:-1] + 0.25 * (P[:, :-2] + P[:, 2:])
    P = off_neck(P, 0.0015 + 0.35 * lift)
    R = RADIUS * rng.uniform(0.75, 1.25, (n, 1)) * (1 - 0.75 * u ** 3) * np.where(fly, 0.7, 1)
    tone = np.clip(0.60 + rng.normal(0, 0.24, clumps)[c] + rng.normal(0, 0.03, n), 0, 1)[:, None]
    tone = np.clip(tone + STRIPE[0] * stripe, 0, 1)
    return P, R, tone * (1 - under * smooth(150, 285, px[..., 1]))   # darker underneath, toward the nape


def halo(rng, n):
    """Single short hairs that stand off the outline, all along the top and down beside the face."""
    u = np.linspace(0, 1, NP)[None]
    top = rng.uniform(size=n) < 0.8
    t = np.where(top, rng.uniform(-0.02, 1.0, n), rng.uniform(0.1, 0.9, n))[:, None]
    reach = np.where(top, 0.02, 0.05)[:, None] * rng.uniform(0.5, 2.6, (n, 1))
    a = along(STROKES, np.full(n, 0.0), t + reach * u)
    b = along(FACE_STROKES, np.full(n, 1.99), t + reach * u)
    px = np.where(top[:, None, None], a, b)
    out = unit(px - np.array([170.0, 300.0]))
    px = px - out * 3 + out * ((4 + np.minimum(rng.exponential(6.0, (n, 1)), 20)) * u ** rng.uniform(0.8, 1.8, (n, 1)))[..., None]
    P = onto_head(px, np.full((n, NP), 0.012)) + np.array([0, 1.0, 0]) * rng.uniform(-0.015, 0.015, (n, 1))[..., None]
    return P, RADIUS * 0.95 * rng.uniform(0.7, 1.2, (n, 1)) * (1 - 0.6 * u ** 2), rng.uniform(0.3, 0.7, n)


def groom():
    """All strands: list of (points (n, NP, 3), radius (n, NP), tone (n,)), and evenly spread locks for the browser's copy."""
    rng = np.random.default_rng(592)
    u = np.linspace(0, 1, NP)[None]
    gd, G = comb(rng)
    d = scalp_roots(rng, N_STRANDS)
    d[:N_CROWN] = unit(WHORL + rng.normal(0, 0.16, (N_CROWN, 3)))         # hair leaves the crown on all sides: more of it grows there
    P, _ = between(d, gd, G)
    n = len(P)
    # hair gathers a little toward its neighbours: many small locks, loose at the root
    lead = rng.choice(n, N_LOCKS, replace=False)
    li, _ = nearest(d, d[lead], 1)
    li = li[:, 0]
    pull = (rng.uniform(0.35, 0.95, N_LOCKS)[li] * rng.uniform(0.6, 1, n))[:, None] * smooth(0.25, 1.0, u)
    same = np.clip((unit(P[:, 5] - P[:, 0]) * unit(P[lead][:, 5] - P[lead][:, 0])[li]).sum(-1), 0, 1)[:, None] ** 6
    P = P + (P[lead][li] - P) * (pull * same)[..., None]
    # every strand has its own depth in the hair, a slight wave and its own end
    deep = rng.uniform(0, 1, n)
    s = np.concatenate([np.zeros((n, 1)), np.cumsum(np.linalg.norm(np.diff(P, axis=1), axis=2), 1)], 1)
    lift = 0.0010 + (0.002 + 0.006 * deep[:, None] + 0.0035 * rng.normal(size=N_LOCKS)[li][:, None]) * smooth(0, 0.11, s)  # further out, the more hair is under it
    top = smooth(0.35, 0.80, d[:, 2])[:, None]
    lift = lift + 0.0005 * top * smooth(0, 0.020, s) * (1 - 0.6 * smooth(0.06, 0.16, s))    # no crown point: the top is combed over it
    lift = lift + 0.0022 * np.exp(-((1 - d @ WHORL) / 0.14))[:, None] * (1 - smooth(0.02, 0.12, s))  # under the combed layer where hair parts
    ahead = (P @ H)[..., 1] / SKULL[1]
    lift = lift * (1 - 0.55 * smooth(0.35, 0.85, ahead) * smooth(0.065, 0.02, P[..., 2]))   # beside the face it lies close, under the fringe
    lift = lift * (1 - 0.5 * fringe(d)[:, None] * smooth(0.2, 0.7, u))      # the fringe lies close: the combed-over lock covers it
    lift = lift * (1 - 0.56 * smooth(0.0, -0.095, P[..., 2]))             # its own weight lays it close from the ear down, ends in
    Q, N = shell(P, np.maximum(lift, 0.001))
    T = unit(np.gradient(Q, axis=1))
    S = np.cross(N, T)
    ph, am = rng.uniform(0, 6.28, (2, n, 1)), np.abs(rng.normal(0, 1, (n, 1)))
    fr = 0.0007 * am * smooth(0, 0.06, s)
    ax = fr * np.sin(75 * s + ph[0])
    az = 0.5 * fr * np.sin(60 * s + ph[1])
    wild = (rng.uniform(0, 1, n) < 0.022)[:, None]                        # single hairs that stand off the rest
    az = az + wild * rng.uniform(0.002, 0.013, (n, 1)) * u ** 1.6
    ax = ax + wild * rng.normal(0, 0.012, (n, 1)) * u ** 1.4
    Q = Q + S * ax[..., None] + N * az[..., None]
    cut = (rng.uniform(0.86, 1.0, (n, 1)) - 0.24 * rng.uniform(0, 1, N_LOCKS)[li][:, None] ** 2) * u * (NP - 1)   # and every lock: the edge is broken
    i0 = np.minimum(cut.astype(int), NP - 2)
    k = (cut - i0)[..., None]
    Q = np.take_along_axis(Q, i0[..., None], 1) * (1 - k) + np.take_along_axis(Q, i0[..., None] + 1, 1) * k
    R = RADIUS * rng.uniform(0.75, 1.25, (n, 1)) * (1 - 0.7 * u ** 3) * np.where(wild, 0.8, 1)
    tone = np.clip(0.25 + rng.normal(0, 0.06, N_LOCKS)[li] + rng.normal(0, 0.02, n), 0, 1)           # the hair underneath, seen only through gaps
    sets = [("length", Q, R, tone)]
    # the nape: short, fine and thinning out downward, so the hairline has no edge
    d = scalp_roots(rng, 60000, -0.86)
    f = d @ H
    low = smooth(-0.50, -0.60, f[:, 2]) * (1 - 0.92 * smooth(-0.58, -0.84, f[:, 2]))
    d = d[(rng.uniform(size=len(d)) < low) & (f[:, 1] < 0.1) & (f[:, 0] < 0.30)][:N_NAPE]   # bare skin under the lobe of the ear
    m = len(d)
    p, nn = shell(d * SKULL.mean(), np.full(m, 0.0))
    v = unit(np.array([0, 0, -1.0]) + rng.normal(0, 0.28, (m, 3)))
    v = unit(v - nn * (v * nn).sum(1, keepdims=True))
    a = (u * rng.uniform(0.018, 0.060, (m, 1)))[..., None]
    q, _ = shell(p[:, None] + v[:, None] * a, 0.0005 + 0.14 * a[..., 0] * rng.uniform(0.2, 1, (m, 1)))
    sets.append(("nape", q, RADIUS * 0.7 * (1 - 0.85 * u) * rng.uniform(0.6, 1.1, (m, 1)), rng.uniform(0, 0.2, m)))
    sets.append(("cut.mass", *laid(rng, STROKES, 70000, 260, (0.010, 0.016), 0.24, 1.6, 0.035, 0.72)))
    sets.append(("cut.face", *laid(rng, FACE_STROKES, 3000, 30, (0.003, 0.012), 0.50, 3.5, 0.14, 0.05)))
    sets.append(("cut.halo", *halo(rng, 1200)))
    for k, (a, b) in enumerate(GAP_STROKES):                                                                # thin slits, each its own
        P, R, tone = laid(rng, [a, b], 260, 6, (0.0185, 0.0205), 0.45, 6.5, 0.03, 0.0)    # over the mass, or they are buried
        sets.append(("cut.gap%d" % k, P, R, tone * 0.75))                                                            # shade between the strands at the side
    sets.append(("cut.rim", *halo(rng, 500)))                                                               # and more frizz round the outline
    P, R, tone = laid(rng, OVER_STROKES, 1300, 12, (0.011, 0.016), 0.35, 6.0, 0.05, 0.0)
    sets.append(("cut.over", P, R, tone * 0.25))                                                            # a few strands across the ear
    sets.append(("cut.fill", *laid(rng, FILL_STROKES, 9000, 90, (0.009, 0.0135), 0.45, 2.5, 0.03, 0.30)))   # shallow locks over one another: no groove
    sets.append(("cut.sweep", *laid(rng, SWEEP_STROKES, 1800, 36, (0.0165, 0.021), 0.55, 1.2, 0.05, 0.0)))
    sets.append(("cut.fore", *laid(rng, FORE_STROKES, 4500, 40, (0.012, 0.020), 0.16, 1.6, 0.02, 0.10)))
    P, R, tone = laid(rng, EAR_STROKES, 6000, 30, (0.014, 0.022), 0.22, 4.5, 0.04, 0.0)
    sets.append(("cut.ear", P, R, tone * 0.3))
    P, R, tone = laid(rng, STROKES[:6], 900, 300, (0.0162, 0.0172), 0.35, 1.2, 0.02, 0.0)
    sets.append(("cut.strand", P, R, np.where(rng.uniform(size=(len(P), 1)) < 0.5, 0.4, 0.75)))
    wisp = [[(240, 96), (292, 118), (332, 144), (354, 158)], [(246, 110), (294, 132), (332, 154), (350, 172)],
            [(248, 128), (290, 140), (326, 154), (350, 158)]]
    P, R, tone = laid(rng, wisp, 420, 45, (0.0185, 0.0230), 0.30, 3.0, 0.25, 0.0)
    sets.append(("cut.wisp", P, R * 0.9, 0.55 + 0.4 * tone))
    even = spread(rng, 760)
    locks, _ = between(even, gd, G)
    locks, _ = shell(locks, 0.004 + 0.012 * smooth(0, 0.13, np.linspace(0, 1, NP)[None] * 0.2) * np.ones((len(even), 1)))
    mass, face = (next(P for name, P, _, _ in sets if name == k) for k in ("cut.mass", "cut.face"))
    bare = onto_head(np.array([[28.0, 122.0], [75.0, 100.0]]), np.full(2, 0.01))                           # nothing bald where they all start
    crown = np.concatenate([mass[:2500][np.argsort(np.linalg.norm(mass[:2500, 2] - b, axis=1))[:45]] for b in bare])
    cut = np.concatenate([mass[2500:2700], crown, face[:24]])
    return sets, (np.concatenate([locks, cut]), np.concatenate([np.where(even[:, 2] > 0.35, 3, 1), np.full(len(cut), 3)]))


# ------------------------------------------------------------------------------------------------ materials
def material(name):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")

    def node(kind, inputs=None, **props):
        n = nt.nodes.new(kind)
        for k, v in props.items():
            setattr(n, k, v)
        for k, v in (inputs or {}).items():
            if hasattr(v, "is_output"):
                nt.links.new(v, n.inputs[k])
            else:
                n.inputs[k].default_value = v
        return n
    return mat, node, lambda s: nt.links.new(s, out.inputs["Surface"])


def hair_material():
    mat, node, surface = material("rider.hair.strand")
    tone = node("ShaderNodeAttribute", attribute_name="tone").outputs["Fac"]
    ramp = node("ShaderNodeValToRGB", {0: tone})
    ramp.color_ramp.elements[0].color, ramp.color_ramp.elements[1].color = (0.110, 0.140, 0.172, 1), (0.60, 0.68, 0.72, 1)
    b = node("ShaderNodeBsdfHairPrincipled", model="CHIANG", parametrization="COLOR")
    b.inputs["Roughness"].default_value = 0.625
    b.inputs["Radial Roughness"].default_value = 0.815
    b.inputs["Coat"].default_value = 0.0
    b.inputs["Random Roughness"].default_value = 0.15
    nt = mat.node_tree
    nt.links.new(ramp.outputs[0], b.inputs["Color"])
    # The film shot has two bounces, and fine hair needs dozens: light that goes on through the hair is made up for here. Half of a
    # strand's shade is that of the whole mass at its place, and a strand lets half of the light on to the ones behind it.
    mass = node("ShaderNodeVectorTransform", {0: node("ShaderNodeAttribute", attribute_name="mass").outputs["Vector"]}, vector_type="NORMAL", convert_from="OBJECT", convert_to="WORLD")
    soft = node("ShaderNodeBsdfDiffuse", {"Color": node("ShaderNodeVectorMath", {0: ramp.outputs[0], 1: (0.8, 0.8, 0.8)}, operation="MULTIPLY").outputs[0], "Normal": mass.outputs[0]})
    both = node("ShaderNodeMixShader", {0: node("ShaderNodeAttribute", attribute_name="soft").outputs["Fac"], 1: b.outputs[0], 2: soft.outputs[0]})
    ray = node("ShaderNodeLightPath").outputs["Is Shadow Ray"]
    through = node("ShaderNodeMath", {0: ray, 1: THROUGH}, operation="MULTIPLY").outputs[0]
    shade = node("ShaderNodeMixShader", {0: through, 1: both.outputs[0], 2: node("ShaderNodeBsdfTransparent").outputs[0]})
    lamp = node("ShaderNodeEmission", {"Color": (1.0, 0.68, 0.36, 1), "Strength": node("ShaderNodeAttribute", attribute_name="glow").outputs["Fac"]})
    surface(node("ShaderNodeAddShader", {0: shade.outputs[0], 1: lamp.outputs[0]}).outputs[0])
    return mat


def cloth_material():
    mat, node, surface = material("rider.jacket.cloth")
    math_ = lambda op, a, b=0.0: node("ShaderNodeMath", {0: a, 1: b}, operation=op).outputs[0]  # noqa: E731
    ramp = lambda x, a, b, lo, hi: node("ShaderNodeMapRange", {0: x, 1: a, 2: b, 3: lo, 4: hi}, interpolation_type="SMOOTHSTEP").outputs[0]  # noqa: E731
    uv = node("ShaderNodeUVMap").outputs[0]                   # metres along the cloth
    co = node("ShaderNodeTexCoord").outputs["Object"]
    xyz = node("ShaderNodeSeparateXYZ", {0: uv})
    wear = node("ShaderNodeTexNoise", {"Vector": co, "Scale": 26.0, "Detail": 5.0, "Roughness": 0.62}).outputs[0]
    blot = node("ShaderNodeTexNoise", {"Vector": co, "Scale": 9.0, "Detail": 2.0}).outputs[0]
    twill = math_("SINE", math_("MULTIPLY", math_("ADD", xyz.outputs[0], xyz.outputs[1]), 5200.0))
    fibre = node("ShaderNodeTexNoise", {"Vector": co, "Scale": 900.0, "Detail": 1.0}).outputs[0]
    edge = node("ShaderNodeAttribute", attribute_name="edge").outputs["Fac"]   # metres from the free edge of the collar
    hem = math_("MULTIPLY", ramp(edge, 0.0045, 0.0058, 0.0, 1.0), ramp(edge, 0.0066, 0.0080, 1.0, 0.0))
    shade = math_("MULTIPLY", ramp(wear, 0.30, 0.72, 0.62, 1.28), ramp(blot, 0.3, 0.7, 0.78, 1.15))
    shade = math_("MULTIPLY", shade, math_("SUBTRACT", 1.0, math_("MULTIPLY", hem, 0.6)))
    shade = math_("MULTIPLY", shade, ramp(edge, 0.0, 0.0022, 1.5, 1.0))        # rubbed pale at the edge
    shade = math_("MULTIPLY", shade, math_("SUBTRACT", 1.0, node("ShaderNodeAttribute", attribute_name="dark").outputs["Fac"]))
    col = node("ShaderNodeVectorMath", {0: (0.033, 0.094, 0.107)}, operation="SCALE")
    mat.node_tree.links.new(shade, col.inputs["Scale"])
    h = math_("ADD", math_("MULTIPLY", twill, 0.00006), math_("ADD", math_("MULTIPLY", fibre, 0.00022), math_("MULTIPLY", wear, 0.0022)))
    h = math_("SUBTRACT", h, math_("MULTIPLY", hem, 0.0007))
    bump = node("ShaderNodeBump", {"Height": h, "Strength": 0.8, "Distance": 1.0})
    p = node("ShaderNodeBsdfPrincipled", {"Base Color": col.outputs[0], "Roughness": 0.86, "Specular IOR Level": 0.25, "Sheen Weight": 0.22, "Sheen Roughness": 0.5, "Normal": bump.outputs[0]})
    p.inputs["Sheen Tint"].default_value = (0.55, 0.85, 0.88, 1)
    surface(p.outputs[0])
    return mat


def plain(name, color, rough=0.5, metal=0.0, sss=0.0):
    mat, node, surface = material(name)
    co = node("ShaderNodeTexCoord").outputs["Object"]
    pore = node("ShaderNodeTexNoise", {"Vector": co, "Scale": 420.0, "Detail": 2.0}).outputs[0]
    bump = node("ShaderNodeBump", {"Height": pore, "Strength": 0.25 if sss else 0.0, "Distance": 0.0006})
    p = node("ShaderNodeBsdfPrincipled", {"Base Color": (*color, 1), "Roughness": rough, "Metallic": metal, "Subsurface Weight": sss, "Subsurface Scale": 0.006, "Normal": bump.outputs[0]})
    p.inputs["Subsurface Radius"].default_value = (1.0, 0.36, 0.18)
    surface(p.outputs[0])
    return mat


# ------------------------------------------------------------------------------------------------ building it
def mesh_object(name, me, mat, col, parent):
    ob = bpy.data.objects.new(name, me)
    if mat:
        me.materials.append(mat)
    col.objects.link(ob)
    ob.parent = parent
    return ob


def lathe(name, rings, n, mat, col, parent):
    """Stacked ellipses: (x, y, z, half width, half depth, turn)."""
    a = np.linspace(0, 2 * math.pi, n, endpoint=False)
    P = np.stack([np.stack([rx * np.sin(a), ry * np.cos(a), np.zeros(n)], -1) @ turn(t).T + [x, y, z] for x, y, z, rx, ry, t in rings], 1)
    return mesh_object(name, grid_mesh(name, P, True), mat, col, parent)


def head(col, parent):
    skin = plain("rider.skin.sim", (0.22, 0.13, 0.10), 0.5, 0.0, 0.25)
    wire = plain("rider.wire", (0.05, 0.04, 0.035), 0.3, 0.9)
    dark = plain("rider.scalp", (0.035, 0.040, 0.050), 0.9)
    f = H @ np.array([0, 1.0, 0])
    r = H @ np.array([1.0, 0, 0])
    rings = []
    for t in np.linspace(-1, 1, 40):  # skull and face down to the chin
        z = math.sin(t * math.pi / 2)
        w = math.cos(t * math.pi / 2)
        jaw = max(0.0, -z)
        c = f * (0.010 * jaw)
        rings.append((HEAD[0] + c[0], HEAD[1] + c[1], HEAD[2] + z * (0.100 if z > 0 else 0.118), SKULL[0] * w ** (1 - 0.3 * jaw) + 1e-4, SKULL[1] * (1 - 0.18 * jaw) * w ** (1 - 0.2 * jaw) + 1e-4, FACE))
    lathe("rider.head", rings, 64, skin, col, parent)
    nb, nt = np.array([0.0, -0.004, 0.45]), HEAD - f * 0.018 + [0, 0, -0.03]
    rings = []
    for u in np.linspace(0, 1, 18):
        c = nb * (1 - u) + nt * u
        k = 1 + 0.25 * (1 - u) ** 2
        rings.append((c[0], c[1], c[2], 0.050 * k, 0.052 * k, FACE * u))
    lathe("rider.neck", rings, 48, skin, col, parent)
    a = np.linspace(0, 2 * math.pi, 64, endpoint=False)
    cap = np.stack([np.stack([SKULL[0] * 1.004 * math.cos(e) * np.sin(a), (SKULL[1] - 0.0135) * math.cos(e) * np.cos(a) - 0.014, np.full(64, SKULL[2] * 1.004 * math.sin(e) if e > 0 else 0.118 * math.sin(e))], -1) for e in np.linspace(-0.50, 1.57, 26)], 1)
    keep = cap @ H.T + HEAD
    me = grid_mesh("rider.scalp", keep, True)
    mesh_object("rider.scalp", me, dark, col, parent)
    for s in (1, -1):  # ears: a rolled rim, a bowl and a lobe
        rows = []
        for v in np.linspace(0, 1, 9):
            ring = []
            for b in a[::2]:
                rad = 0.35 + 0.65 * v
                h = 0.0055 * math.sin(v * math.pi * 0.95) + 0.004 * v
                y, z = math.cos(b), math.sin(b)
                ring.append(H @ np.array([s * (SKULL[0] * 0.88 + h + 0.009 * v * max(0, -y)), -0.004 + 0.0165 * rad * y - 0.004 * z, -0.050 + rad * (0.031 if z > 0 else 0.029) * z]) + HEAD)
            rows.append(ring)
        mesh_object("rider.ear", grid_mesh("rider.ear", np.array(rows).transpose(1, 0, 2), True), skin, col, parent)
    cu = bpy.data.curves.new("rider.glasses", "CURVE")
    cu.dimensions, cu.bevel_depth, cu.bevel_resolution = "3D", 0.0005, 2
    for s in (1, -1):
        rim = [H @ np.array([s * (0.034 + 0.024 * math.cos(b)), 0.088 - 0.006 * abs(math.cos(b) + 1), -0.042 + 0.022 * math.sin(b)]) for b in np.linspace(-math.pi, 0.5, 25)]   # reading glasses: wire only round the lower half
        arm = [H @ np.array([s * x, y, z]) for x, y, z in ((0.050, 0.070, -0.038), (0.057, 0.050, -0.034), (0.064, 0.005, -0.026), (0.064, -0.010, -0.036))]
        for line in (rim, arm):
            sp = cu.splines.new("POLY")
            sp.points.add(len(line) - 1)
            for q, p in zip(sp.points, line):
                q.co = (*(p + HEAD), 1)
    mesh_object("rider.glasses", cu, wire, col, parent)


# The cloth settles smoother than the film's coat: its collar stands up unevenly and higher on the right, a raised fold runs
# down from the neck to the right shoulder and a soft crease lies across. These are pressed into the settled cloth, drawn where
# the shot's camera sees them: points are pixels of its frame 592 (1280x640, 400 rows down), measured on the film.
FOLDS = [  # points, half width in pixels, height towards the camera in metres, darkening
    ([(214, 92), (240, 122), (272, 150), (334, 175), (424, 177)], 6.0, 0.0065, -0.20),
    ([(216, 108), (250, 138), (282, 165), (340, 189), (420, 193)], 7.0, -0.0028, 0.14),
    ([(22, 124), (100, 133), (170, 156), (222, 166)], 9.0, -0.0050, 0.38),
    ([(40, 106), (130, 112), (196, 134)], 9.0, 0.0030, -0.10),
]
COLLAR = [(0, -0.002), (60, 0.002), (115, -0.001), (175, -0.001), (212, -0.006), (240, 0.001), (262, 0.008), (292, 0.018), (318, 0.019), (350, 0.004), (400, 0.0)]


def seen(Q):
    """Where the shot's camera sees points of the rider's space, and how deep."""
    d = Q[..., 1] + 0.44
    return np.stack([166.4 + 792 * Q[..., 0] / d, 99.2 - 792 * (Q[..., 2] - 0.475) / d], -1), d


FINE = 3  # the cloth's grid cut this much finer before the folds are pressed in: its own is too coarse to hold a crisp one


def finer(a, axis):
    """A grid with FINE - 1 new points between neighbours along one axis, on the smooth curve a subdivision would give."""
    a = np.moveaxis(np.asarray(a, float), axis, 0)
    p = np.concatenate([2 * a[:1] - a[1:2], a, 2 * a[-1:] - a[-2:-1]])
    out = []
    for i in range(len(a) - 1):
        p0, p1, p2, p3 = p[i:i + 4]
        for t in np.arange(FINE) / FINE:
            out.append(((1 - t) ** 3 * p0 + (3 * t ** 3 - 6 * t * t + 4) * p1 + (-3 * t ** 3 + 3 * t * t + 3 * t + 1) * p2 + t ** 3 * p3) / 6)
    out.append(a[-1])
    return np.moveaxis(np.array(out), 0, axis)


def press(Q):
    """The settled coat with its folds, and how dark each point lies. Q is cut FINE."""
    uv, _ = seen(Q)
    near = 1 - smooth(0.0, 0.04, Q[..., 1])                       # only the half of the coat that the camera sees
    Q, dark = Q.copy(), np.zeros(Q.shape[:2])
    for pts, width, high, shade in FOLDS:
        far, along_ = np.full(Q.shape[:2], 1e9), np.zeros(Q.shape[:2])
        done, total = 0.0, sum(math.dist(a, b) for a, b in zip(pts, pts[1:]))
        for a, b in zip(pts, pts[1:]):
            a, b = np.array(a, float), np.array(b, float)
            t = np.clip((uv - a) @ (b - a) / ((b - a) @ (b - a)), 0, 1)
            d = np.linalg.norm(uv - a - t[..., None] * (b - a), axis=-1)
            along_ = np.where(d < far, (done + t * np.linalg.norm(b - a)) / total, along_)
            far = np.minimum(far, d)
            done += np.linalg.norm(b - a)
        k = np.exp(-(far / width) ** 2) * np.minimum(1, 4 * np.minimum(along_, 1 - along_) + 0.25) * near
        Q[..., 1] -= high * k   # straight at the camera, so the collar and the coat under it move as one and never cross
        dark += shade * k
    j = np.arange(Q.shape[1])
    rim = np.exp(-((j / FINE - (N_COAT + 4)) / 3.0) ** 2)[None]           # the rows round the top of the collar's stand
    Q[..., 2] += np.interp(uv[..., 0], *zip(*COLLAR)) * rim * near
    return Q, dark


def jacket(col, parent):
    Q, th, secs = solve_jacket()
    Q = finer(finer(Q @ turn(BODY).T, 0), 1)
    th = finer(th, 0)
    Q, dark = press(Q)
    me = grid_mesh("rider.jacket", Q, False)
    nu, nv = Q.shape[:2]
    across = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(Q[NTH // 2], axis=0), axis=1))])
    U, V = np.meshgrid(th * 0.13, across, indexing="ij")
    uv = me.uv_layers.new(name="UVMap")
    li = np.zeros(len(me.loops), int)
    me.loops.foreach_get("vertex_index", li)
    uv.data.foreach_set("uv", np.stack([U.ravel()[li], V.ravel()[li]], -1).ravel())
    # distance to the collar's free edge and points
    tail = np.concatenate([np.cumsum(np.linalg.norm(np.diff(Q[:, ::-1], axis=1), axis=2), axis=1), np.full((nu, 1), 1.0)], 1)[:, ::-1]
    tail = np.concatenate([tail[:, 1:], np.zeros((nu, 1))], 1)
    ends = np.minimum(np.arange(nu), np.arange(nu)[::-1])[:, None] * np.linalg.norm(np.diff(Q, axis=0), axis=2).mean(0)[None]
    e = np.where(np.arange(nv)[None] >= (N_COAT + 7) * FINE, np.minimum(tail, ends), 1.0)
    me.attributes.new("edge", "FLOAT", "POINT").data.foreach_set("value", e.astype(np.float32).ravel())
    me.attributes.new("dark", "FLOAT", "POINT").data.foreach_set("value", dark.astype(np.float32).ravel())
    ob = mesh_object("rider.jacket", me, cloth_material(), col, parent)
    t = ob.modifiers.new("thick", "SOLIDIFY")
    t.thickness, t.offset = 0.0026, 0
    return secs


def hair(col, parent):
    sets, _ = groom()
    mat = hair_material()
    total = 0
    for name, P, R, tone in sets:
        n = len(P)
        if name.startswith("cut."):                                         # neighbouring strands wave together, but not at the swept tip
            way = unit(np.gradient(P, axis=1))
            sideways = unit(np.cross(unit((P @ H) / (SKULL[0] ** 2, SKULL[1] ** 2, LOW ** 2)) @ H.T, way))
            run = np.concatenate([np.zeros((n, 1)), np.cumsum(np.linalg.norm(np.diff(P, axis=1), axis=2), 1)], 1)
            phase = (P[:, NP // 2] @ np.array([70.0, 45.0, 30.0]))[:, None]
            q = (P + HEAD - EYE) @ VIEW
            tip = np.exp(-(((640 - FOCAL * q[..., 0] / q[..., 2] - 330) / 40) ** 2 + ((320 + FOCAL * q[..., 1] / q[..., 2] - 155) / 34) ** 2))
            P = P + sideways * (WAVE[0] * np.sin(2 * math.pi * run / WAVE[1] + phase) * smooth(0, 0.02, run) * (1 - 0.85 * tip))[..., None]
        tone = np.broadcast_to(tone if tone.ndim > 1 else tone[:, None], R.shape)
        e = (P + HEAD - EYE) @ VIEW
        ex, ey = 640 - FOCAL * e[..., 0] / e[..., 2], 320 + FOCAL * e[..., 1] / e[..., 2]
        share, deep, thin, over, wide = LOCKS
        i = np.arange(n)
        def lock(v, seed):                                                  # one number for all strands that run together
            return np.random.default_rng(seed).uniform(size=512)[np.floor(v / wide).astype(int) % 512][:, None]
        down = lock(ex[i, np.argmin(np.abs(ey - 300), 1)], 1)               # where a strand passes the lit edge
        along_top = lock(ey[i, np.argmin(np.abs(ex - 180), 1)], 2)          # and where it crosses the top
        front = smooth(282, 306, ex) * smooth(140, 200, ey)                 # the film's lit edge is strands over dark, not a sheet
        dark = down < share
        tone = tone * np.where(dark, 1 - front * (1 - deep), 1 + front * 0.18)
        R = R * np.where(dark | (front[:, NP // 2:NP // 2 + 1] < 0.5), 1.0, thin)
        tone = tone * (1 - 0.05 * smooth(245, 285, ex) * smooth(165, 215, ey))           # the side in the film is greyer than lit
        tone = tone * (1 - 0.2 * smooth(195, 250, ex) * (1 - smooth(150, 200, ey)) + 0.30 * smooth(120, 165, ex) * (1 - smooth(200, 240, ex)) * (1 - smooth(140, 175, ey)))           # the film's crest is grey, not white
        top = (1 - smooth(230, 300, ex)) * (1 - smooth(175, 250, ey))
        tone = np.clip(tone * (1 + top * over * (2 * along_top - 1)), 0, 1)
        tone = tone * (1 - 0.3 * np.exp(-(((ex - 278) / 42) ** 2 + ((ey - 150) / 60) ** 2)))   # the film's front is grey, not white
        tone = tone * (1 - 0.45 * np.exp(-(((ex - 70) / 85) ** 2 + ((ey - 170) / 80) ** 2)))   # the film's crown is in shade on this side
        tone = tone * 0.86
        forelock = np.exp(-(((ex - 298) / 36) ** 2 + ((ey - 172) / 42) ** 2))       # below its tip the film's forelock is grey, not white
        tone = tone * (1 - 0.04 * forelock)
        tone = np.clip(tone * (1 + 0.1 * np.exp(-(((ex - 232) / 55) ** 2 + ((ey - 255) / 70) ** 2))), 0, 1)   # the film's side is lit through
        edge = smooth(306, 326, ex) * smooth(125, 175, ey) * (1 - smooth(320, 400, ey))
        crest = (1 - smooth(100, 128, ey)) * smooth(160, 240, ex)
        glow = RIM * 0.35 * np.maximum(edge, 0.6 * crest)                  # a little on every hair: a few bright ones glitter as she moves
        if name in ("cut.halo", "cut.rim"):                                  # loose ends stood off the front like the teeth of a comb
            R = R * (1 - 0.9 * np.exp(-(((ex - 342) / 44) ** 2 + ((ey - 155) / 42) ** 2)))
        tone = tone * (1 - 0.3 * np.exp(-(((ex - 286) / 52) ** 2 + ((ey - 134) / 34) ** 2)))   # the film's swept tip is grey, not white
        if name in ("cut.mass", "cut.fill", "cut.sweep", "cut.fore"):       # flow lines across the crown, as in the film
            mx, my = ex[:, NP // 2:NP // 2 + 1], ey[:, NP // 2:NP // 2 + 1]
            line = np.sin(2 * math.pi * (my - 0.42 * mx - 14 * np.sin(mx / 55.0)) / 15)
            tone = np.clip(tone * (1 + 0.45 * line * (1 - smooth(200, 280, my))), 0, 1)
        flank = np.exp(-(((ex - 292) / 30) ** 2 + ((ey - 232) / 44) ** 2))   # high beside the face the film's side is greyer
        tone = tone * (1 - 0.07 * flank)
        if name == "cut.sweep":
            R, tone = R * 1.25, np.clip(tone * np.where(np.random.default_rng(11).uniform(size=(n, 1)) < 0.5, 0.8, 1.08), 0, 1)
        if name == "cut.fore":                                                # fewer, thicker hairs, light and grey by turns, so each one reads
            R = R * 1.8
            tone = np.clip(tone * np.where(np.random.default_rng(7).uniform(size=(n, 1)) < 0.4, 0.35, 1.25), 0, 1)
        jit = np.random.default_rng(n + 2).normal(0, 4.0, (n, 1))     # the hair parts over the middle of the neck
        R = np.where((ey > 402.0 + 1.5 * np.abs(ex - 208.0) + jit) & (np.abs(ex - 208.0) < 34), 0.0, R)
        hc = bpy.data.hair_curves.new("rider.hair." + name)
        hc.add_curves([NP] * n)
        hc.points.foreach_set("position", (P + HEAD).astype(np.float32).ravel())
        rad = hc.attributes.get("radius") or hc.attributes.new("radius", "FLOAT", "POINT")
        rad.data.foreach_set("value", R.astype(np.float32).ravel())
        hc.attributes.new("tone", "FLOAT", "POINT").data.foreach_set("value", tone.astype(np.float32).ravel())
        hc.attributes.new("glow", "FLOAT", "POINT").data.foreach_set("value", np.broadcast_to(glow, R.shape).astype(np.float32).ravel())
        out = unit((P @ H) / (SKULL[0] ** 2, SKULL[1] ** 2, LOW ** 2)) @ H.T
        hc.attributes.new("mass", "FLOAT_VECTOR", "POINT").data.foreach_set("vector", out.astype(np.float32).ravel())
        side = P[:, NP // 2] + HEAD - EYE
        side = side @ VIEW
        side = smooth(215, 300, 640 - FOCAL * side[:, 0] / side[:, 2])
        soft = np.broadcast_to((MASS * (0.2 if name in ("cut.face", "cut.halo", "cut.rim") else 1) * (1 - 0.9 * side)), (n,)).copy()
        fm = front[:, NP // 2]
        soft = np.where(dark[:, 0] & (fm > 0.5), 0.97, soft + fm * np.maximum(0, 0.1 - soft))
        if name in ("cut.mass", "cut.fill"):                                   # a strand's gloss ignores its colour: a dark lock is dull
            soft = np.where(tone[:, NP // 2] < 0.40, np.maximum(soft, 0.92), soft)
        soft = soft + (0.62 - soft) * forelock[:, NP // 2]
        # hairs combed one way shine as one band, whatever their colour: the film's swept tip is dull
        soft = soft + np.maximum(0.92 - soft, 0) * np.exp(-(((ex - 280) / 52) ** 2 + ((ey - 134) / 34) ** 2))[:, NP // 2]
        soft = soft + 0.25 * np.maximum(0.85 - soft, 0) * flank[:, NP // 2]
        if name.startswith("cut.gap"):                                       # thin slits of shade: dull, or they shine brighter than the hair round them
            soft = np.maximum(soft, 0.92)
        hc.attributes.new("soft", "FLOAT", "CURVE").data.foreach_set("value", soft.astype(np.float32))
        mesh_object(hc.name, hc, mat, col, parent)
        total += n
    return total


LAMPS = [  # place, aim, size, watts, colour
    ("rider.window", (0.60, 0.43, 0.74), (0.06, 0.04, 0.60), (0.1, 0.5), 2.35, (0.88, 0.92, 0.86)),
    ("rider.rim", (0.40, 0.62, 0.80), (0.08, 0.02, 0.62), (0.12, 0.4), 2.0, (1.0, 0.85, 0.66)),  # the bright signs: they only graze her outline
    ("rider.sky", (0.16, 0.02, 1.12), (0.02, 0.0, 0.62), (0.5, 0.4), 3.2, (0.76, 0.82, 0.88)),  # what little of it the ceiling gives back
    ("rider.saloon", (-0.35, -1.30, 1.00), (0.0, 0.0, 0.56), (1.2, 0.8), 4.7, (0.66, 0.72, 0.79)),  # the dim car behind her
    ("rider.seats", (0.05, -1.20, 0.25), (0.0, 0.0, 0.52), (1.6, 0.6), 3.7, (0.56, 0.64, 0.78)),  # and what its floor and seats give back from below
    ("rider.shops", (0.55, 0.40, 0.42), (0.03, -0.02, 0.48), (0.3, 0.1), 0.18, (1.0, 0.55, 0.26)),
]


def light(col, parent):
    """What comes in through the window, for her alone. The lamps stand just inside the glass, whose rain would only turn
    them into noise. (No blocker collection: shadow linking makes hair ten times slower.)"""
    for name, at, aim, size, watts, color in LAMPS:
        d = bpy.data.lights.new(name, "AREA")
        d.shape, d.size, d.size_y, d.energy, d.color = "RECTANGLE", size[0], size[1], watts, color
        ob = bpy.data.objects.new(name, d)
        bpy.context.scene.collection.objects.link(ob)
        ob.parent = parent
        ob.location = at
        ob.rotation_euler = (Vector(aim) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
        ob.visible_camera = False           # not the glossy or transmission rays: hair counts as both, and would go dark
        ob.light_linking.receiver_collection = col


def no_fill(col):
    """The saloon's lamp and warm ceiling and the street's own lamps stay as they are but leave her alone: in the film she is
    dark but for the cool light of the window, which light() gives her."""
    dark = bpy.data.collections.new("rider.unlit")
    dark.children.link(col)
    dark.collection_children[0].light_linking.link_state = "EXCLUDE"
    done = 0
    # The whole street, not only the lamps: with its thousands of lit triangles to pick from, a strand found the window lamp so
    # rarely that the denoiser guessed the shine anew in every frame
    for o in bpy.context.scene.objects:
        glows = o.type == "MESH" and any(m.material and m.material.use_nodes and any(
            n.type == "EMISSION" or n.type == "BSDF_PRINCIPLED" and (n.inputs["Emission Strength"].is_linked or n.inputs["Emission Color"].is_linked
            or n.inputs["Emission Strength"].default_value * max(n.inputs["Emission Color"].default_value[:3]) > 0.01)
            for n in m.material.node_tree.nodes) for m in o.material_slots)
        if o.type == "LIGHT" or glows:
            o.light_linking.receiver_collection = dark
            done += 1
    return done


SWAY = np.array([-0.00125, 0.00231, -0.00053])  # metres a frame: the car slows, and she leans and sinks with it


def sway(root, a, b):
    """The seat gives: over the shot she drifts forward with the camera and down, as in the film. Nothing before or after it."""
    for f in (a, b):
        root.location = SWAY * (f - (a + b) / 2)
        root.keyframe_insert("location", frame=f)
    for c in root.animation_data.action.fcurves:
        for k in c.keyframe_points:
            k.interpolation = "LINEAR"


def apply(cfg, scene):
    old = bpy.data.objects.get("tram.windowRider")
    cam = scene.camera
    if old is None or cam is None:
        return None
    scene.frame_set((cfg.get("renderFrames") or [cfg["frame0"]])[0])
    if (cam.matrix_world.translation - old.matrix_world.translation).length > 3:
        return None  # nobody looks closer than across the street: the stand-in will do
    t0 = time.time()
    for o in list(old.children_recursive):
        bpy.data.objects.remove(o)
    col = bpy.data.collections.new("rider")
    scene.collection.children.link(col)
    unlit = no_fill(col)
    root = bpy.data.objects.new("rider.sim", None)
    scene.collection.objects.link(root)
    root.parent = old
    if "frame1" in cfg:
        sway(root, cfg["frame0"], cfg["frame1"])
    head(col, root)
    cloth = jacket(col, root)
    strands = hair(col, root)
    # Cycles' light tree is built anew every frame as the street moves past, and at some frames it left out part of the window
    # lamp's light on her hair: the lock by her face went 13 % darker from frame 591 to 592.
    scene.cycles.use_light_tree = False
    light(col, root)
    return {"clothSeconds": round(cloth, 1), "strands": strands, "lampsOff": unlit, "seconds": round(time.time() - t0, 1)}


def export(path):
    """A light copy for the browser: a third of the vertices of the frozen jacket, and the guide strands as flat locks."""
    Q, _, _ = solve_jacket()
    Q = Q @ turn(BODY).T
    iu = np.unique(np.round(np.linspace(0, NTH - 1, 56)).astype(int))
    iv = np.unique(np.concatenate([np.arange(0, N_COAT, 2), np.arange(N_COAT - 1, Q.shape[1], 2), [Q.shape[1] - 1]]))
    J = press(finer(finer(Q, 0), 1))[0][iu * FINE][:, iv * FINE]
    _, (locks, layer) = groom()
    locks = locks[:, [0, 2, 4, 6, 8, 10, 12, 13]] + HEAD
    three = lambda P: np.round(np.stack([P[..., 0], P[..., 2], -P[..., 1]], -1) * 20000).astype("<i2")  # noqa: E731
    b64 = lambda a: base64.b64encode(a.tobytes()).decode()  # noqa: E731
    with open(path, "w") as f:
        f.write("// Written by sandbox/living/sim_rider.py --export: her jacket after the cloth simulation and the combed guide strands,\n"
                "// thinned out for the browser. Int16 triples in units of 0.05 mm, x right, y up, z toward the shot's camera.\n")
        f.write("export const JACKET = { nu: %d, nv: %d, xyz: '%s' };\n" % (*J.shape[:2], b64(three(J))))
        f.write("export const LOCKS = { n: %d, points: 8, layers: '%s', xyz: '%s' };\n" % (len(locks), "".join(map(str, layer)), b64(three(locks))))


if __name__ == "__main__":
    export(sys.argv[sys.argv.index("--export") + 1])
