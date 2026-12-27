"""Shot D: the man seen from behind, modelled in Blender (hair as strands, soft lights). Writes a 680x680 RGBA plate
whose pixel (x, y) is screen pixel (x - PAD, y).   python man.py /abs/path/out.png"""
import ast
import math
import os
import random
import sys

import bpy
import numpy as np

SRC = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'shot_d_street.py')).read()
TREE = ast.parse(SRC)
VALS = {t.id: n.value for n in TREE.body if isinstance(n, ast.Assign) for t in n.targets if isinstance(t, ast.Name)}
HEAD, LOCKS, COAT = (ast.literal_eval(VALS[k]) for k in ('HEAD', 'LOCKS', 'COAT'))
PAD = ast.literal_eval(VALS['PAD'])
C, R = np.array([165.0, 272.0]), 165.0
r = random.Random(21)


def P(x, y, depth=0.0):
    """screen pixel + depth towards the camera -> world"""
    return ((x + PAD - 340) / 100, -depth / 100, (340 - y) / 100)


def lin(c):
    return tuple(((v / 255 + 0.055) / 1.055) ** 2.4 for v in c) + (1.0,)


def mat(name, col, rough=0.6, spec=0.3):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = lin(col)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Specular IOR Level'].default_value = spec
    return m


def add(name, data, m):
    o = bpy.data.objects.new(name, data)
    data.materials.append(m)
    bpy.context.collection.objects.link(o)
    return o


def pillow(name, pts, centre, bulge, m, base=0.0, rings=12):
    """A rounded solid whose outline from the camera is the polygon."""
    n = len(pts)
    verts, faces = [], []
    for side in (1, -1):
        start = len(verts)
        for k in range(rings):
            s = math.cos(k / rings * math.pi / 2)
            for x, y in pts:
                verts.append(P(centre[0] + (x - centre[0]) * s, centre[1] + (y - centre[1]) * s,
                               base + side * bulge * math.sqrt(1 - s * s)))
        verts.append(P(centre[0], centre[1], base + side * bulge))
        for k in range(rings - 1):
            for i in range(n):
                a, b = start + k * n + i, start + k * n + (i + 1) % n
                faces.append((a, b, b + n, a + n))
        for i in range(n):
            faces.append((start + (rings - 1) * n + i, start + (rings - 1) * n + (i + 1) % n, len(verts) - 1))
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    for f in me.polygons:
        f.use_smooth = True
    return add(name, me, m)


def radius(theta):
    d = np.array([math.cos(theta), math.sin(theta)])
    best = 0.0
    for i in range(len(HEAD)):
        a, b = np.array(HEAD[i], float), np.array(HEAD[(i + 1) % len(HEAD)], float)
        e = b - a
        den = d[0] * e[1] - d[1] * e[0]
        if abs(den) < 1e-9:
            continue
        w = a - C
        t, u = (w[0] * e[1] - w[1] * e[0]) / den, (w[0] * d[1] - w[1] * d[0]) / den
        if t > 0 and -1e-6 <= u <= 1 + 1e-6:
            best = max(best, t)
    return best or 1.0


RB = np.array([radius(a) for a in np.linspace(-math.pi, math.pi, 361)])


def depth(p):
    v = p - C
    rb = np.interp(math.atan2(v[1], v[0]), np.linspace(-math.pi, math.pi, 361), RB)
    s = min(1.0, float(np.hypot(*v)) / rb)
    return R * math.sqrt(max(0.0, 1 - s * s))


def strands(name, lines, m, width):
    cu = bpy.data.curves.new(name, 'CURVE')
    cu.dimensions = '3D'
    cu.bevel_depth = width / 100
    cu.bevel_resolution = 0
    for pts in lines:
        sp = cu.splines.new('POLY')
        sp.points.add(len(pts) - 1)
        for i, (p, q) in enumerate(zip(sp.points, pts)):
            p.co = (*q, 1.0)
            p.radius = 1.0 - 0.85 * (i / (len(pts) - 1)) ** 2
    add(name, cu, m)


bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene

# hair: a dark cap underneath, then combed strands and loose ends
pillow('cap', HEAD, C, R * 0.86, mat('cap', (74, 74, 78), 0.8, 0.1))
tones = [mat(f'h{i}', c, 0.38, 0.55) for i, c in enumerate([(112, 112, 116), (150, 150, 154), (184, 184, 188), (214, 214, 218), (236, 234, 232)])]
locks = np.array(LOCKS, float)
guides = [g for g in locks]
for _ in range(120):
    i, q = r.randrange(len(locks) - 1), r.random()
    guides.append(locks[i] * (1 - q) + locks[i + 1] * q + np.array([[r.gauss(0, 9), r.gauss(0, 9)] for _ in range(4)]))
groups = [[] for _ in tones]
u = np.linspace(0, 1, 18)[:, None]
for g in guides:
    lift, tone = r.uniform(2, 17), min(4, max(0, int(r.gauss(2, 1.1))))
    reach = r.uniform(0.75, 1.05)
    uu = u * reach
    curve = (1 - uu) ** 3 * g[0] + 3 * (1 - uu) ** 2 * uu * g[1] + 3 * (1 - uu) * uu ** 2 * g[2] + uu ** 3 * g[3]
    tang = np.gradient(curve, axis=0)
    nrm = np.stack([-tang[:, 1], tang[:, 0]], 1) / (np.linalg.norm(tang, axis=1)[:, None] + 1e-6)
    for _ in range(58):
        off, wave, jit = r.gauss(0, 7.0), r.uniform(0, 6.28), r.gauss(0, 2.5)
        pts = curve + nrm * (off * np.sin(np.pi * u * 0.8 + 0.25) + np.sin(u * 8 + wave) * 1.4)
        stop = r.randint(12, 18)
        groups[min(4, max(0, tone + r.choice((-1, 0, 0, 0, 1))))].append(
            [P(p[0], p[1], depth(p) + lift * math.sin(math.pi * k / 20) + jit) for k, p in enumerate(pts[:stop])])
for _ in range(2600):                                    # fill the crown and the right side
    g = locks[r.choice((0, 7, 8, 9))] + np.array([[r.gauss(0, 12), r.gauss(0, 12)] for _ in range(4)])
    uu = u * r.uniform(0.5, 1.0)
    pts = (1 - uu) ** 3 * g[0] + 3 * (1 - uu) ** 2 * uu * g[1] + 3 * (1 - uu) * uu ** 2 * g[2] + uu ** 3 * g[3]
    groups[r.choice((1, 2, 2, 3, 4))].append([P(p[0], p[1], depth(p) + r.uniform(2, 12)) for p in pts])
crown = np.array([150.0, 92.0])
for _ in range(520):
    i = r.randrange(1, len(HEAD) - 1)
    a, b = np.array(HEAD[i], float), np.array(HEAD[i + 1], float)
    p = a + (b - a) * r.random()
    d = (p - crown) / np.linalg.norm(p - crown) * 0.5 + np.array([0.1 + r.gauss(0, 0.2), 0.7 + r.gauss(0, 0.2)])
    line = [P(p[0], p[1], 4)]
    for _ in range(5):
        d = d + np.array([-0.05, 0.09])
        p = p + d / np.linalg.norm(d) * r.uniform(4, 8)
        line.append(P(p[0], p[1], 4))
    groups[r.choice((1, 2, 3))].append(line)
for i, lines in enumerate(groups):
    strands(f'hair{i}', lines, tones[i], 0.55)

# neck, ear and coat
skin = mat('skin', (150, 104, 88), 0.55, 0.3)
pillow('neck', [(108, 350), (236, 352), (248, 420), (262, 505), (160, 525), (90, 492), (106, 420)], (175, 430), 70, skin, -25)
pillow('ear', [(292, 302), (312, 300), (324, 318), (320, 348), (304, 366), (292, 350)], (306, 330), 12, skin, 66)
cloth = mat('cloth', (44, 82, 84), 0.85, 0.15)
nt = cloth.node_tree
noise = nt.nodes.new('ShaderNodeTexNoise')
noise.inputs['Scale'].default_value = 3.2
noise.inputs['Detail'].default_value = 6
bump = nt.nodes.new('ShaderNodeBump')
bump.inputs['Strength'].default_value = 0.75
bump.inputs['Distance'].default_value = 0.22
nt.links.new(noise.outputs['Fac'], bump.inputs['Height'])
nt.links.new(bump.outputs['Normal'], nt.nodes['Principled BSDF'].inputs['Normal'])
pillow('coat', COAT, (180, 610), 90, cloth, -10)
pillow('collar_l', [(48, 480), (104, 462), (180, 500), (190, 540), (130, 546), (62, 522)], (120, 508), 26, cloth, 82)
pillow('collar_r', [(166, 498), (246, 458), (322, 470), (356, 530), (290, 548), (196, 540)], (256, 508), 26, cloth, 84)

# light: warm-white rim from the right and behind, soft cool key, teal fill
def sun(direction, col, power, angle=12):
    import mathutils
    l = bpy.data.lights.new('s', 'SUN')
    l.energy, l.color, l.angle = power, col, math.radians(angle)
    o = bpy.data.objects.new('s', l)
    o.rotation_euler = mathutils.Vector(direction).normalized().to_track_quat('Z', 'Y').to_euler()
    sc.collection.objects.link(o)

sun((1.0, 0.25, 0.55), (1.0, 0.93, 0.84), 3.6)
sun((0.45, -0.6, 0.75), (0.82, 0.9, 1.0), 1.35, 40)
sun((-0.9, -0.5, -0.1), (0.25, 0.6, 0.62), 0.45, 60)
w = bpy.data.worlds.new('w')
w.use_nodes = True
bg = w.node_tree.nodes['Background']
bg.inputs['Color'].default_value = lin((40, 58, 66))
bg.inputs['Strength'].default_value = 0.8
sc.world = w
cam = bpy.data.cameras.new('c')
cam.type, cam.ortho_scale = 'ORTHO', 6.8
co = bpy.data.objects.new('c', cam)
co.location, co.rotation_euler = (0, -20, 0), (math.pi / 2, 0, 0)
sc.collection.objects.link(co)
sc.camera = co
sc.render.engine = 'CYCLES'
sc.cycles.samples = 48
sc.render.resolution_x = sc.render.resolution_y = 680
sc.render.film_transparent = True
sc.view_settings.view_transform = 'Standard'
sc.render.image_settings.file_format = 'PNG'
sc.render.image_settings.color_mode = 'RGBA'
sc.render.filepath = sys.argv[-1]
bpy.ops.render.render(write_still=True)
