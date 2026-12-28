#!/usr/bin/env python3
"""Procedural recreate of first 10s. numpy/Pillow -> ffmpeg. Deterministic seed."""
import argparse, math, os, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

W, H, FPS, NFRAMES = 1280, 640, 30, 300
CUT = 188  # frame 188 = t 6.267s first shot-2 frame
SEED = 1723

def hex2rgb(h): return tuple(int(h[i:i+2], 16) for i in (1, 3, 5))

# ---------- helpers ----------
def vignette(strength):
    y, x = np.mgrid[0:H, 0:W]
    d = np.sqrt(((x - W/2)/(W/2))**2 + ((y - H/2)/(H/2))**2)
    v = np.clip(1.0 - strength * np.maximum(0, d - 0.55)**2 * 2.2, 0.35, 1.0)
    return v[:, :, None]

VIG1, VIG2 = vignette(0.55), vignette(0.7)

def grain(arr, amt, rng):
    n = rng.normal(0, amt, arr.shape[:2])[:, :, None]
    return np.clip(arr + n, 0, 255).astype(np.uint8)

def shade(c, f): return tuple(max(0, min(255, int(v * f))) for v in c)

# ---------- SHOT 1 ----------
BW = 1400           # base wider than frame; pan crops it
HORIZON = int(0.62 * H)

def build_skyline_base():
    rng = np.random.default_rng(SEED)
    img = Image.new("RGB", (BW, H))
    px = img.load()
    # sky gradient
    top, bot = hex2rgb("#26384B"), hex2rgb("#566976")
    for y in range(int(0.42 * H)):
        f = y / (0.42 * H)
        c = tuple(int(top[i] + (bot[i] - top[i]) * f) for i in range(3))
        for x in range(BW): px[x, y] = c
    arr = np.asarray(img).astype(float)
    # storm clouds: blurred noise darkening, top third
    noise = rng.random((H//8 + 2, BW//8 + 2)).astype(np.float32)
    nimg = Image.fromarray((noise * 255).astype(np.uint8)).resize((BW, H), Image.BICUBIC).filter(ImageFilter.GaussianBlur(18))
    narr = np.asarray(nimg).astype(float) / 255.0
    cloudmask = np.clip(1.2 - np.arange(H)[:, None] / (0.38 * H), 0, 1)
    dark = 1.0 - 0.45 * narr * cloudmask
    arr *= dark[:, :, None]
    # mist lightening near horizon
    mist = np.exp(-((np.arange(H) - 0.33 * H) / (0.07 * H))**2)[:, None] * 0.18
    arr += mist[:, :, None] * np.array([40, 55, 60])[None, None, :]
    img = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
    d = ImageDraw.Draw(img, "RGBA")
    # mountain ridges (3 layers)
    for li, (base_y, amp, col, seed) in enumerate([
            (0.30, 26, "#4A6473", 11), (0.36, 22, "#3d5563", 22), (0.44, 18, "#31383D", 33)]):
        r = np.random.default_rng(seed)
        pts, y = [], base_y * H
        xs = list(range(-20, BW + 20, 46))
        vals = np.cumsum(r.normal(0, amp * 0.45, len(xs)))
        vals = vals - np.linspace(vals[0], vals[-1], len(xs))
        for x, v in zip(xs, vals):
            pts.append((x, base_y * H + v))
        d.polygon(pts + [(BW + 20, HORIZON), (-20, HORIZON)], fill=hex2rgb(col))
        # mist band under ridge
        for k in range(5):
            yy = base_y * H + 18 + k * 9
            d.rectangle([0, yy, BW, yy + 3], fill=(140, 165, 175, max(0, 11 - k * 2)))
    # skyline buildings
    r = np.random.default_rng(44)
    x = -10
    while x < BW:
        bw = int(r.integers(18, 52)); bh = int(r.integers(28, 130))
        col = tuple(int(v * r.uniform(0.85, 1.1)) for v in hex2rgb("#2b3338"))
        d.rectangle([x, HORIZON - bh, x + bw, HORIZON], fill=col)
        # window speckle
        for _ in range(bw * bh // 260):
            wx, wy = x + r.integers(2, max(3, bw - 2)), HORIZON - bh + r.integers(3, max(4, bh - 3))
            warm = r.random() < 0.62
            c = (242, 212, 146) if warm else (180, 205, 220)
            d.rectangle([wx, wy, wx + 2, wy + 2], fill=c + (int(r.integers(90, 255)),))
        x += bw + int(r.integers(0, 6))
    # hero tower 1: tall lit supertall, screen x 24-29% at t0 (base coords +40 pan slack)
    tx = int(0.24 * W) + 40
    d.rectangle([tx, int(0.11 * H), tx + int(0.05 * W), HORIZON], fill=hex2rgb("#3a454f"))
    for i in range(9):  # lattice diagonals, faint
        yy = int(0.11 * H) + i * int(0.055 * H)
        d.line([tx, yy, tx + int(0.05 * W), yy + int(0.055 * H)], fill=(170, 190, 200, 55), width=1)
        d.line([tx + int(0.05 * W), yy, tx, yy + int(0.055 * H)], fill=(170, 190, 200, 55), width=1)
    for _ in range(260):
        wx, wy = tx + r.integers(2, int(0.05 * W) - 2), int(0.11 * H) + r.integers(2, HORIZON - int(0.11 * H) - 2)
        d.rectangle([wx, wy, wx + 2, wy + 2], fill=(200, 218, 230, int(r.integers(60, 170))))
    d.rectangle([tx, int(0.105 * H), tx + int(0.05 * W), int(0.12 * H)], fill=(190, 208, 220, 130))
    # hero tower 2: triangular diag-braced, screen x 73-78%
    tx2 = int(0.73 * W) + 40; tw = int(0.05 * W); top2 = int(0.30 * H)
    d.polygon([(tx2 + tw//2, top2), (tx2, HORIZON), (tx2 + tw, HORIZON)], fill=(52, 64, 72, 200), outline=(220, 235, 245), width=2)
    yy = top2
    while yy < HORIZON - 20:
        hh = 34
        shrink = int((yy - top2) / max(1, (HORIZON - top2)) * tw * 0.32)
        d.line([tx2 + shrink, yy + hh, tx2 + tw - shrink, yy], fill=(210, 228, 240, 150), width=2)
        d.line([tx2 + shrink, yy, tx2 + tw - shrink, yy + hh], fill=(210, 228, 240, 150), width=2)
        yy += hh
    # red ferris wheel centre x44% y60% (screen t0) R~2.5%W
    fx, fy, fr = int(0.44 * W) + 40, int(0.555 * H), int(0.025 * W)
    d.ellipse([fx - fr, fy - fr, fx + fr, fy + fr], outline=hex2rgb("#C0272D"), width=3)
    for a in range(0, 360, 45):
        d.line([fx, fy, fx + fr * math.cos(math.radians(a)), fy + fr * math.sin(math.radians(a))], fill=(192, 39, 45, 160), width=1)
    d.ellipse([fx - 3, fy - 3, fx + 3, fy + 3], fill=(230, 90, 80))
    # distant boats
    d.polygon([(int(0.85*W)+40, int(0.67*H)), (int(0.93*W)+40, int(0.67*H)), (int(0.915*W)+40, int(0.685*H)), (int(0.865*W)+40, int(0.685*H))], fill=(150, 160, 165))
    # water base
    d.rectangle([0, HORIZON, BW, H], fill=hex2rgb("#273A4C"))
    return img

def build_ferry():
    s = Image.new("RGBA", (340, 120), (0, 0, 0, 0)); d = ImageDraw.Draw(s)
    # lower hull green, bow right
    d.polygon([(18, 62), (322, 62), (306, 92), (40, 92)], fill=hex2rgb("#375043") + (255,))
    d.polygon([(18, 62), (322, 62), (322, 74), (18, 74)], fill=(240, 240, 230, 255))
    # decks
    d.rectangle([38, 34, 300, 62], fill=(205, 202, 182, 255))
    d.rectangle([58, 12, 278, 36], fill=(198, 196, 176, 255))
    d.rectangle([150, 0, 196, 14], fill=(60, 60, 62, 255))  # funnel
    d.ellipse([168, 3, 178, 11], fill=(245, 245, 240, 255))  # white star blob
    # lit windows rows
    for row_y, x0, x1, step in [(42, 48, 292, 13), (18, 70, 266, 13)]:
        x = x0
        while x < x1:
            d.rounded_rectangle([x, row_y, x + 9, row_y + 10], 2, fill=(242, 212, 146, 255))
            x += step
    d.rectangle([38, 60, 300, 64], fill=(90, 90, 86, 255))
    return s

def build_pole():
    s = Image.new("RGBA", (150, H), (0, 0, 0, 0)); d = ImageDraw.Draw(s)
    d.rectangle([46, 0, 78, H], fill=(18, 16, 14, 255))
    d.polygon([(0, 40), (110, 0), (128, 6), (20, 58)], fill=(18, 16, 14, 255))
    d.ellipse([58, int(0.34*H), 96, int(0.34*H) + 38], fill=(245, 230, 125, 255))  # lamp core
    glow = s.filter(ImageFilter.GaussianBlur(0))  # placeholder keep sprite sharp; halo added at paste
    return s

BASE1 = build_skyline_base()
FERRY = build_ferry()
POLE = build_pole()
WATER_COLS = [int(0.24*W), int(0.44*W), int(0.66*W), int(0.76*W)]  # reflection sources (screen t0)

def ferry_cx(t):
    # scout: 33%@0, 40%@2, 52%@5, 57%@6.27
    pts = [(0, .33), (2, .40), (5, .52), (6.27, .57)]
    for (t0, v0), (t1, v1) in zip(pts, pts[1:]):
        if t <= t1: return v0 + (v1 - v0) * (t - t0) / (t1 - t0)
    return pts[-1][1]

def render_shot1(i):
    t = i / FPS
    pan = int(38 * (t / 6.267))          # camera pan right over shot
    img = BASE1.crop((pan, 0, pan + W, H)).convert("RGBA")
    arr = np.asarray(img).astype(float)
    rng = np.random.default_rng(SEED + i)
    # animated water: ripple streaks + reflection shimmer under towers/ferry
    water = arr[HORIZON:, :, :]
    yy = np.arange(H - HORIZON)[:, None]
    rip = np.sin(yy * 0.55 + i * 0.35 + np.sin(np.arange(W)[None, :] * 0.02) * 2.0) * 2.5
    water += rip[:, :, None] * np.array([0.5, 0.8, 1.0, 0.0])[None, None, :]
    for cx in WATER_COLS:  # vertical light trails, flicker
        cx2 = cx - pan
        if 0 < cx2 < W - 30:
            fl = 0.55 + 0.45 * rng.random()
            for k in range(26):
                y0 = HORIZON + int(rng.integers(2, H - HORIZON - 4)); ln = int(rng.integers(8, 34))
                arr[y0:y0+2, cx2 + int(rng.integers(-8, 9)): cx2 + int(rng.integers(-8, 9)) + 3] += np.array([70, 85, 95, 0]) * fl
    img = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGBA")
    d = ImageDraw.Draw(img, "RGBA")
    # ferry + wake
    cx = ferry_cx(t) * W; cy = 0.75 * H + math.sin(t * 1.7) * 1.5
    fw, fh = FERRY.size
    wake_len = int(90 + 160 * (t / 6.267))
    for k in range(14):  # foam wake left of stern
        wx = cx - fw//2 - int(rng.integers(4, wake_len)); wy = cy + 16 + int(rng.integers(-3, 8)) + k // 3
        d.line([wx, wy, wx + int(rng.integers(6, 26)), wy], fill=(220, 232, 235, int(rng.integers(50, 150))), width=2)
    # ferry reflection smear
    for k in range(18):
        rx = cx - fw//2 + int(rng.integers(0, fw)); ry = cy + 34 + int(rng.integers(0, 55))
        d.line([rx, ry, rx + int(rng.integers(6, 22)), ry], fill=(242, 212, 146, int(rng.integers(30, 90))), width=2)
    img.alpha_composite(FERRY, (int(cx - fw/2), int(cy - fh/2)))
    # pole foreground, exits by 1.5s
    if t < 1.6:
        f = min(1.0, t / 1.5); ease = f * f * (3 - 2 * f)
        px = int(0.10 * W) - int(ease * 300)
        img.alpha_composite(POLE, (px, 0))
        halo = Image.new("RGBA", img.size, (0, 0, 0, 0)); hd = ImageDraw.Draw(halo)
        hd.ellipse([px + 30, int(0.34*H) - 22, px + 126, int(0.34*H) + 58], fill=(245, 190, 80, 60))
        halo = halo.filter(ImageFilter.GaussianBlur(16))
        img.alpha_composite(halo)
    out = np.asarray(img.convert("RGB")).astype(float) * VIG1
    return grain(out, 3.0, np.random.default_rng(9000 + i))

# ---------- SHOT 2 ----------
GW, GH = 2600, 1700            # world ground texture
HERO_R = 130                   # world radius (Ø260)
HERO_P0, HERO_P1 = (1250.0, 820.0), (1420.0, 920.0)   # world path
MANHOLE = (1520.0, 380.0)
CROWD_COLORS = ["#AC9F84"]*3 + ["#444A4B", "#5A6A72", "#51565E", "#3E4750"]*2 + ["#24262A"]*2 + ["#6B4A57", "#4E6A6B", "#3D3523"]

def build_ground():
    rng = np.random.default_rng(SEED + 7)
    base = np.tile(np.array(hex2rgb("#232b33"), float), (GH, GW, 1))
    base += rng.normal(0, 7, (GH, GW, 1))
    # cool/lit patches
    for _ in range(60):
        cx, cy, rr = rng.integers(0, GW), rng.integers(0, GH), int(rng.integers(60, 260))
        yy, xx = np.mgrid[0:GH, 0:GW]
        m = np.exp(-(((xx-cx)/rr)**2 + ((yy-cy)/rr)**2)) * rng.uniform(0.04, 0.12)
        base += m[:, :, None] * np.array([25, 38, 42])[None, None, :]
    img = Image.fromarray(np.clip(base, 0, 255).astype(np.uint8))
    # warm reflection wash left side (world x small)
    wash = Image.new("L", (GW, GH), 0); wd = ImageDraw.Draw(wash)
    wd.ellipse([-200, 500, 700, 1500], fill=70)
    wash = wash.filter(ImageFilter.GaussianBlur(120))
    warm = Image.new("RGB", (GW, GH), (240, 186, 123))
    img = Image.composite(warm, img, wash.point(lambda v: v // 3))
    d = ImageDraw.Draw(img, "RGBA")
    # zebra stripes: long axis 22deg from vertical, top-right -> bottom-left.
    # Direction up-slope u=(sin22,-cos22); perpendicular v=(cos22,sin22). Pitch 320 world, stripe 180.
    u = np.array([math.sin(math.radians(22)), -math.cos(math.radians(22))])
    v = np.array([math.cos(math.radians(22)), math.sin(math.radians(22))])
    pitch, sw = 320.0, 180.0
    c0 = np.array([GW/2, GH/2])
    for k in range(-8, 9):
        off = k * pitch
        # stripe polygon: centre line c0+v*off, extent along u +-1400, width sw along v
        corners = []
        for su, sv in [(-1400, -sw/2), (1400, -sw/2), (1400, sw/2), (-1400, sw/2)]:
            p = c0 + v * (off + sv) + u * su
            corners.append((p[0], p[1]))
        col = hex2rgb("#6B5E34") if k % 2 == 0 else hex2rgb("#8A7A3F")
        d.polygon(corners, fill=col + (200,))
    # wear: erase speckles on stripes via dark dots
    for _ in range(2600):
        x, y = rng.integers(0, GW), rng.integers(0, GH)
        d.ellipse([x, y, x + rng.integers(2, 9), y + rng.integers(2, 6)], fill=(35, 43, 51, int(rng.integers(30, 110))))
    # puddle sheen blobs
    for _ in range(26):
        x, y, rr = rng.integers(0, GW), rng.integers(0, GH), int(rng.integers(30, 130))
        d.ellipse([x-rr, y-rr//3, x+rr, y+rr//3], fill=(120, 150, 165, int(rng.integers(18, 50))))
    # manhole
    mx, my = MANHOLE
    d.ellipse([mx-105, my-105, mx+105, my+105], fill=hex2rgb("#3F4F59") + (255,), outline=(20, 26, 32, 255), width=5)
    d.ellipse([mx-78, my-78, mx+78, my+78], outline=(24, 32, 38, 255), width=3)
    return img.convert("RGBA")

GROUND = build_ground()

def hero_world(t):
    f = min(1.0, max(0.0, (t - 6.267) / (10.0 - 6.267)))
    e = f * f * (3 - 2 * f) * 0.3 + f * 0.7   # mostly linear, slight ease
    return (HERO_P0[0] + (HERO_P1[0]-HERO_P0[0]) * e, HERO_P0[1] + (HERO_P1[1]-HERO_P0[1]) * e)

def hero_diam_frac(t):
    # scout Ø%w: 46@6.3, 40@7, 25@8, 16@9, 13@9.9 -> interp on 1/scale roughly via pts
    pts = [(6.267, .47), (7, .40), (8, .25), (9, .16), (10, .125)]
    for (t0, v0), (t1, v1) in zip(pts, pts[1:]):
        if t <= t1: return v0 + (v1 - v0) * (t - t0) / (t1 - t0)
    return .125

def hero_screen(t):
    # scout centre %: x 44@6.3,43@7,46@8,47@9,48@9.9 ; y 57,52,55,55,55
    xp = [(6.267, .44), (7, .43), (8, .46), (9, .47), (10, .48)]
    yp = [(6.267, .57), (7, .52), (8, .55), (9, .55), (10, .55)]
    def interp(pts):
        for (t0, v0), (t1, v1) in zip(pts, pts[1:]):
            if t <= t1: return v0 + (v1 - v0) * (t - t0) / (t1 - t0)
        return pts[-1][1]
    return interp(xp), interp(yp)

# crowd world positions (seeded, avoid hero path corridor)
def build_crowd():
    rng = np.random.default_rng(SEED + 21); out = []
    tries = 0
    while len(out) < 46 and tries < 600:
        tries += 1
        x, y = float(rng.integers(150, GW-150)), float(rng.integers(120, GH-120))
        if min(math.hypot(x-hx, y-hy) for hx, hy in [HERO_P0, HERO_P1, ((HERO_P0[0]+HERO_P1[0])/2, (HERO_P0[1]+HERO_P1[1])/2)]) < 240: continue
        if any(math.hypot(x-a, y-b) < 205 for a, b, *_ in out): continue
        out.append((x, y, float(rng.integers(105, 140)), CROWD_COLORS[int(rng.integers(0, len(CROWD_COLORS)))], float(rng.uniform(0, 360)), float(rng.uniform(0.6, 1.4))))
    return out
CROWD = build_crowd()

def draw_umbrella(d, cx, cy, r, color_hex, rot_deg, light_dir=-0.6):
    base = hex2rgb(color_hex)
    rot = math.radians(rot_deg)
    pts = [(cx + r * math.cos(rot + k * math.pi/4 + math.pi/8), cy + r * math.sin(rot + k * math.pi/4 + math.pi/8) * 0.96) for k in range(8)]
    for k in range(8):
        f = 1.06 + 0.34 * math.cos(k * math.pi/4 + rot - light_dir + 0.8)  # NW lit, SE shadow
        f = max(0.45, min(1.35, f))
        d.polygon([(cx, cy), pts[k], pts[(k+1) % 8]], fill=shade(base, f) + (255,))
    for k in range(8):  # ribs
        d.line([cx, cy, pts[k][0], pts[k][1]], fill=(0, 0, 0, 70), width=max(1, int(r * 0.02)))
    d.ellipse([cx-r*0.045, cy-r*0.045, cx+r*0.045, cy+r*0.045], fill=(12, 10, 10, 255))

def render_shot2(i):
    t = i / FPS
    hx, hy = hero_world(t)
    df = hero_diam_frac(t)
    win_w = 2 * HERO_R / df               # world units across frame
    win_h = win_w * H / W
    sx, sy = hero_screen(t)
    ox, oy = hx - sx * win_w, hy - sy * win_h
    # crop ground with resize (nearest-ish smooth)
    crop = GROUND.crop((int(ox), int(oy), int(ox+win_w), int(oy+win_h))).resize((W, H), Image.BILINEAR)
    d = ImageDraw.Draw(crop, "RGBA")
    sc = W / win_w
    def to_screen(wx, wy): return (wx - ox) * sc, (wy - oy) * sc
    rng = np.random.default_rng(SEED + 500 + i)
    # crowd shadows + legs hint
    vis = []
    for (x, y, r, col, rot, ph) in CROWD:
        bob = math.sin(t * 1.3 * ph + x * 0.01) * 3
        sxp, syp = to_screen(x, y + bob)
        if -r*sc-40 < sxp < W + r*sc+40 and -r*sc-40 < syp < H + r*sc+40:
            vis.append((syp, sxp, syp, r*sc, col, rot, x, y))
    vis.sort()
    for _, sxp, syp, rr, col, rot, wx, wy in vis:
        d.ellipse([sxp-rr*0.7, syp+rr*0.62, sxp+rr*0.7, syp+rr*0.98], fill=(0, 0, 0, 36))  # shadow
        if rr > 34:  # leg hint south edge
            d.rectangle([sxp-rr*0.09, syp+rr*0.82, sxp+rr*0.01, syp+rr*1.12], fill=(12, 12, 14, 110))
        draw_umbrella(d, sxp, syp, rr, col, rot)
    # hero red smear reflection below
    hxp, hyp = to_screen(hx, hy); hr = HERO_R * sc
    d.ellipse([hxp-hr*0.55, hyp+hr*0.8, hxp+hr*0.55, hyp+hr*1.12], fill=(160, 30, 22, 26))
    draw_umbrella(d, hxp, hyp, hr, "#B81F18", 18.0)
    # rain streaks + splash rings
    for _ in range(46):
        x, y = rng.integers(0, W), rng.integers(0, H); ln = int(rng.integers(8, 22))
        d.line([x, y, x - ln*0.38, y + ln], fill=(210, 225, 235, int(rng.integers(40, 110))), width=1)
    if t >= 7.8:
        for _ in range(12):
            x, y, rr = rng.integers(0, W), rng.integers(0, H), int(rng.integers(4, 12))
            d.ellipse([x-rr, y-rr//2, x+rr, y+rr//2], outline=(190, 205, 215, 90), width=1)
    out = np.asarray(crop.convert("RGB")).astype(float) * VIG2
    return grain(out, 4.0, np.random.default_rng(7000 + i))

def render_frame(i):
    return render_shot1(i) if i < CUT else render_shot2(i)

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--stills", nargs="*", type=float, default=None, help="times in sec; writes still_*.png to --outdir")
    ap.add_argument("--outdir", default=".")
    ap.add_argument("--mp4", default=None)
    a = ap.parse_args()
    if a.stills is not None:
        os.makedirs(a.outdir, exist_ok=True)
        for t in a.stills:
            i = min(NFRAMES - 1, max(0, int(round(t * FPS))))
            Image.fromarray(render_frame(i)).save(os.path.join(a.outdir, f"still_t{t:.1f}.png"))
            print(f"still t={t} frame={i}")
        return
    cmd = ["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-an", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "16", "-preset", "medium", a.mp4 or "recreated_first10s.mp4"]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    for i in range(NFRAMES):
        proc.stdin.write(render_frame(i).tobytes())
        if i % 30 == 0: print(f"frame {i}/{NFRAMES}", flush=True)
    proc.stdin.close(); proc.wait()
    print("done", proc.returncode)

if __name__ == "__main__":
    main()
