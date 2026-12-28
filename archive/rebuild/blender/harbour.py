"""Model the harbour's hills and skyline in Blender and render them as a plate with a transparent sky.

Run with the official module: pip install bpy; python3 rebuild/blender/harbour.py rebuild/plates/harbour_city.png
Units are frame pixels: x as on screen, z up, y away from the camera. The render covers the frame plus a margin."""
import math
import random
import sys

import bpy

CAM = 2600.0                       # camera distance to the waterfront
ROW = 320.0                        # screen row on the camera axis
OX, OY, W, H = 90, 40, 1280, 640


def lin(c):
    return tuple((v / 255 / 12.92) if v / 255 <= 0.04045 else (((v / 255) + 0.055) / 1.055) ** 2.4 for v in c)


def world(sx, sy, depth):
    """Where to put a point so that it shows at screen (sx, sy)."""
    s = (CAM + depth) / CAM
    return 640 + (sx - 640) * s, depth, (ROW - sy) * s


class N:
    """Small helper for building shader nodes."""

    def __init__(self, tree):
        self.t = tree

    def node(self, kind, **props):
        n = self.t.nodes.new(kind)
        for k, v in props.items():
            setattr(n, k, v)
        return n

    def link(self, a, b):
        self.t.links.new(a, b)

    def math(self, op, a, b=None):
        n = self.node('ShaderNodeMath', operation=op)
        for i, v in enumerate((a, b)):
            if v is None:
                continue
            if isinstance(v, (int, float)):
                n.inputs[i].default_value = v
            else:
                self.link(v, n.inputs[i])
        return n.outputs[0]

    def mix(self, factor, a, b):
        n = self.node('ShaderNodeMix', data_type='RGBA')
        for socket, v in ((n.inputs[0], factor), (n.inputs[6], a), (n.inputs[7], b)):
            if isinstance(v, (int, float)):
                socket.default_value = v
            elif isinstance(v, tuple):
                socket.default_value = (*v, 1)
            else:
                self.link(v, socket)
        return n.outputs[2]


def finish(g, colour):
    """Sink the colour into the mist by depth, in drifting patches, then emit it."""
    pos = g.node('ShaderNodeNewGeometry').outputs['Position']
    xyz = g.node('ShaderNodeSeparateXYZ')
    g.link(pos, xyz.inputs[0])
    depth, z = xyz.outputs[1], xyz.outputs[2]
    patch = g.node('ShaderNodeTexNoise')
    patch.inputs['Scale'].default_value = 1.0
    patch.inputs['Detail'].default_value = 4.0
    scale = g.node('ShaderNodeVectorMath', operation='MULTIPLY')
    scale.inputs[1].default_value = (1 / 260, 1 / 700, 1 / 70)
    g.link(pos, scale.inputs[0])
    g.link(scale.outputs[0], patch.inputs['Vector'])
    thick = g.math('MAXIMUM', g.math('ADD', g.math('MULTIPLY', patch.outputs['Fac'], 3.2), -0.6), 0.1)
    fog = g.math('SUBTRACT', 1.0, g.math('EXPONENT', g.math('MULTIPLY', g.math('MULTIPLY', depth, -1 / 1900), thick)))
    low = g.math('MINIMUM', g.math('MAXIMUM', g.math('ADD', g.math('MULTIPLY', z, -1 / 500), 1.0), 0.65), 1.35)
    fog = g.math('MINIMUM', g.math('MULTIPLY', fog, g.math('SUBTRACT', 2.0, low)), 0.9)
    out_colour = g.mix(fog, colour, lin((74, 97, 111)))
    emit = g.node('ShaderNodeEmission')
    g.link(out_colour, emit.inputs['Color'])
    out = g.node('ShaderNodeOutputMaterial')
    g.link(emit.outputs[0], out.inputs['Surface'])


def material(name):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    m.node_tree.nodes.clear()
    return m, N(m.node_tree)


def facade(index, r):
    """A wall with floors of uneven window light: broken runs, dim and bright, warm or cool."""
    warm = r.random() < 0.36
    wall = lin(r.choice([(24, 34, 44), (30, 43, 54), (36, 50, 62), (19, 28, 37), (44, 58, 70)]))
    light = tuple(v * 1.05 for v in lin(r.choice([(248, 190, 140), (250, 216, 176), (226, 150, 122)] if warm else [(206, 232, 240), (172, 214, 224), (232, 244, 246)])))
    other = tuple(v * 1.0 for v in lin((206, 232, 240) if warm else (255, 196, 130)))
    fp, bp = r.uniform(3.4, 5.2), r.uniform(2.6, 4.6)
    m, g = material(f'wall{index}')
    geo = g.node('ShaderNodeNewGeometry')
    xyz = g.node('ShaderNodeSeparateXYZ')
    g.link(geo.outputs['Position'], xyz.inputs[0])
    nrm = g.node('ShaderNodeSeparateXYZ')
    g.link(geo.outputs['Normal'], nrm.inputs[0])
    seed = g.math('MULTIPLY', g.node('ShaderNodeObjectInfo').outputs['Random'], 977.0)
    u = g.math('ADD', xyz.outputs[0], g.math('MULTIPLY', xyz.outputs[1], 0.93))
    bay, floor = g.math('FLOOR', g.math('DIVIDE', u, bp)), g.math('FLOOR', g.math('DIVIDE', xyz.outputs[2], fp))

    def white(a, b, c):
        comb = g.node('ShaderNodeCombineXYZ')
        for i, v in enumerate((a, b, c)):
            if isinstance(v, (int, float)):
                comb.inputs[i].default_value = v
            else:
                g.link(v, comb.inputs[i])
        n = g.node('ShaderNodeTexWhiteNoise', noise_dimensions='3D')
        g.link(comb.outputs[0], n.inputs['Vector'])
        return n.outputs['Value']

    cell = white(bay, floor, seed)
    run = white(g.math('FLOOR', g.math('DIVIDE', bay, 4.0)), floor, g.math('ADD', seed, 7.0))
    level = white(floor, seed, 3.0)
    chance = g.math('ADD', g.math('MULTIPLY', g.math('POWER', level, 2.0), 0.85), 0.14)
    lit = g.math('LESS_THAN', g.math('ADD', g.math('MULTIPLY', cell, 0.45), g.math('MULTIPLY', run, 0.55)), chance)
    rows = g.math('LESS_THAN', g.math('FRACT', g.math('DIVIDE', xyz.outputs[2], fp)), r.uniform(0.38, 0.6))
    cols = g.math('LESS_THAN', g.math('FRACT', g.math('DIVIDE', u, bp)), r.choice([0.62, 0.75, 0.86, 1.0]))
    mask = g.math('MULTIPLY', g.math('MULTIPLY', lit, rows), cols)
    power = g.math('POWER', white(bay, floor, g.math('ADD', seed, 19.0)), 1.7)
    mask = g.math('MULTIPLY', mask, g.math('ADD', g.math('MULTIPLY', power, 1.1), 0.12))
    # glass: brighter towards the top where it mirrors the sky, with soft streaks
    streak = g.node('ShaderNodeTexNoise')
    streak.inputs['Scale'].default_value = 1.0
    squash = g.node('ShaderNodeVectorMath', operation='MULTIPLY')
    squash.inputs[1].default_value = (1 / 9, 1 / 9, 1 / 80)
    g.link(geo.outputs['Position'], squash.inputs[0])
    g.link(squash.outputs[0], streak.inputs['Vector'])
    glass = g.mix(g.math('MAXIMUM', g.math('MINIMUM', g.math('MULTIPLY', g.math('ADD', streak.outputs['Fac'], -0.45), 3.0), 1.0), 0.0),
                  wall, tuple(v * 2.1 for v in wall))
    tint = g.mix(g.math('LESS_THAN', white(bay, floor, g.math('ADD', seed, 31.0)), 0.1), light, other)
    colour = g.mix(g.math('MINIMUM', mask, 1.0), glass, tint)
    side = g.math('GREATER_THAN', g.math('ABSOLUTE', nrm.outputs[0]), 0.5)
    colour = g.mix(g.math('MULTIPLY', side, 0.55), colour, (0.004, 0.007, 0.011))
    finish(g, colour)
    return m


def flat(name, colour, strength=1.0):
    m, g = material(name)
    rgb_node = g.node('ShaderNodeRGB')
    rgb_node.outputs[0].default_value = (*[v * strength for v in lin(colour)], 1)
    finish(g, rgb_node.outputs[0])
    return m


def mesh_object(name, verts, faces, mat):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.materials.append(mat)
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def prism(name, outline, depth, thick, mat):
    """A solid with the given screen outline."""
    n = len(outline)
    verts = [world(x, y, depth) for x, y in outline] + [world(x, y, depth + thick) for x, y in outline]
    faces = [list(range(n)), list(range(2 * n - 1, n - 1, -1))]
    faces += [[i, i + n, (i + 1) % n + n, (i + 1) % n] for i in range(n)]
    return mesh_object(name, verts, faces, mat)


def box(x, top, width, depth, thick, mat, bottom=432):
    return prism('b', [(x, top), (x + width, top), (x + width, bottom), (x, bottom)], depth, thick, mat)


def wire(points, depth, radius, mat):
    cu = bpy.data.curves.new('w', 'CURVE')
    cu.dimensions, cu.bevel_depth, cu.bevel_resolution = '3D', radius, 2
    sp = cu.splines.new('POLY')
    sp.points.add(len(points) - 1)
    for i, (x, y) in enumerate(points):
        sp.points[i].co = (*world(x, y, depth), 1)
    cu.materials.append(mat)
    bpy.context.scene.collection.objects.link(bpy.data.objects.new('w', cu))


def hills(r, profile, depth, base, speck, rough, name):
    """A wooded ridge following a screen profile."""
    m, g = material(name)
    pos = g.node('ShaderNodeNewGeometry').outputs['Position']
    tex = g.node('ShaderNodeTexNoise')
    tex.inputs['Scale'].default_value = 1 / 26
    tex.inputs['Detail'].default_value = 8.0
    tex.inputs['Roughness'].default_value = 0.7
    g.link(pos, tex.inputs['Vector'])
    colour = g.mix(g.math('MAXIMUM', g.math('MINIMUM', g.math('MULTIPLY', g.math('ADD', tex.outputs['Fac'], -0.42), 3.5), 1.0), 0.0),
                   lin(base), lin(speck))
    finish(g, colour)
    top = []
    x = -200.0
    while x < 1480:
        for (ax, ay), (bx, by) in zip(profile, profile[1:]):
            if ax <= x <= bx:
                y = ay + (by - ay) * (x - ax) / (bx - ax)
                break
        else:
            y = profile[0][1] if x < profile[0][0] else profile[-1][1]
        top.append((x, y + r.uniform(-rough, rough) + 5 * math.sin(x / 23) * math.sin(x / 57)))
        x += 3.0
    verts, faces = [], []
    for x, y in top:
        verts += [world(x, y, depth), world(x, 436, depth - 40)]
    for i in range(len(top) - 1):
        faces.append([2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2])
    mesh_object(name, verts, faces, m)


def build():
    r = random.Random(311)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    walls = [facade(i, r) for i in range(16)]
    lamps = [flat(f'lamp{i}', c, s) for i, (c, s) in enumerate([((250, 184, 128), 0.85), ((255, 236, 206), 1.3), ((226, 242, 252), 1.5),
                                                                ((240, 110, 80), 0.9)])]
    bright = flat('white', (232, 246, 255), 1.6)
    hills(r, [(-90, 205), (0, 192), (70, 180), (150, 180), (205, 197), (262, 216), (330, 212), (420, 203), (468, 216), (522, 198),
              (565, 196), (625, 207), (690, 230), (760, 242), (840, 238), (882, 224), (935, 201), (985, 176), (1045, 172),
              (1112, 167), (1152, 165), (1212, 186), (1262, 216), (1370, 200)], 2900, (62, 86, 104), (82, 106, 122), 2.2, 'far')
    hills(r, [(-90, 262), (0, 248), (90, 236), (160, 232), (232, 258), (300, 246), (352, 264), (432, 243), (476, 220), (514, 238),
              (540, 283), (572, 268), (628, 250), (690, 234), (732, 233), (792, 248), (850, 262), (905, 270), (962, 258),
              (1002, 228), (1062, 217), (1114, 236), (1182, 226), (1244, 216), (1370, 250)], 2100, (40, 60, 74), (68, 90, 104), 2.4, 'near')
    # ranks of blocks, far to near: count, depth, tallest, lowest, widths
    for count, depth, hi, lo, (w0, w1) in [(300, 1500, 266, 372, (8, 20)), (300, 1050, 282, 388, (9, 24)), (260, 700, 300, 394, (11, 28)),
                                           (200, 220, 330, 404, (12, 34)), (260, 40, 378, 416, (9, 30))]:
        for i in range(count):
            x = -110 + (i + r.random()) * 1500 / count
            swell = math.sin(x / 57 + depth) * math.sin(x / 141 + depth / 3) * 0.4
            top = lo - (lo - hi) * min(1, max(0, r.betavariate(1.4, 2.4) + swell))
            wid, d = r.uniform(w0, w1), depth + r.uniform(-90, 90)
            box(x, top, wid, d, r.uniform(14, 44), r.choice(walls))
            roll = r.random()
            if roll < 0.3:
                box(x + wid * r.uniform(.1, .3), top - r.uniform(3, 10), wid * r.uniform(.35, .65), d + 2, 14, r.choice(walls), top)
            elif roll < 0.33:
                wire([(x + wid / 2, top), (x + wid / 2, top - r.uniform(8, 20))], d, 0.7, lamps[2])
                box(x + wid / 2 - 1.5, top - 21, 3, d, 3, lamps[3], top - 18)
    for x0, x1, top in [(0, 44, 250), (392, 440, 262), (444, 490, 272), (519, 575, 270), (750, 800, 286), (1040, 1100, 290),
                        (1186, 1250, 246)]:
        d = 380 + r.uniform(-60, 60)
        box(x0, top, x1 - x0, d, 55, walls[r.randrange(16)])
        wire([(x0, top), (x1, top)], d - 2, 0.6, lamps[2])
        box(x0 + 9, top - 7, (x1 - x0) * 0.5, d + 6, 20, walls[r.randrange(16)], top)
    ifc = facade(40, random.Random(5))
    prism('ifc', [(299, 432), (300, 230), (303, 150), (309, 116), (318, 106), (348, 106), (357, 116), (363, 150), (367, 230), (369, 432)],
          330, 60, ifc)
    for i, x in enumerate(range(309, 361, 5)):
        wire([(x, 108), (x, 96 + abs(i - 5) * 1.0)], 320, 1.2, bright)
    wire([(309, 108), (358, 108)], 320, 1.0, bright)
    for x in (303, 318, 334, 350, 363):
        wire([(x, 130), (x + (x - 333) * 0.05, 424)], 322, 0.55, flat(f'mull{x}', (96, 132, 150)))
    glass = facade(41, random.Random(9))
    prism('gl', [(847, 432), (847, 222), (857, 214), (903, 218), (903, 432)], 320, 55, glass)
    wire([(848, 221), (857, 215), (903, 219)], 310, 0.8, lamps[2])
    prism('boc', [(942, 432), (943, 262), (976, 205), (996, 203), (996, 432)], 300, 50, facade(42, random.Random(13)))
    lines = [[(942, 420), (943, 262), (976, 205), (996, 203), (996, 420)], [(943, 262), (996, 222)]]
    for y in (262, 305, 348):
        lines += [[(943, y), (996, y + 43)], [(996, y), (943, y + 43)]]
    for line in lines:
        wire(line, 200, 0.95, bright)
    for x in (969, 975):
        wire([(x, 212), (x, 176)], 295, 0.6, flat(f'mast{x}', (110, 126, 140)))
    # lamps along the sea wall
    box(-120, 420, 1520, 0, 10, flat('wall_sea', (16, 22, 28)), 436)
    for _ in range(800):
        x, y = r.uniform(-100, 1380), r.gauss(421, 2.4)
        hot = r.random() < 0.11
        box(x, y, r.uniform(1.4, 5), -6, 2, lamps[r.choice([0, 0, 1, 2, 3])] if not hot else bright, y + (2.4 if hot else r.uniform(.9, 1.7)))

    cam = bpy.data.cameras.new('c')
    cam.sensor_fit, cam.angle_x = 'HORIZONTAL', 2 * math.atan((W / 2 + OX) / CAM)
    cam.clip_end = 20000
    ob = bpy.data.objects.new('c', cam)
    ob.location, ob.rotation_euler = (640, -CAM, 0), (math.pi / 2, 0, 0)
    scene.collection.objects.link(ob)
    scene.camera = ob
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 48
    scene.cycles.use_denoising = False
    scene.cycles.filter_width = 1.7
    scene.render.resolution_x, scene.render.resolution_y = W + 2 * OX, H + 2 * OY
    scene.render.film_transparent = True
    scene.view_settings.view_transform = 'Standard'
    scene.render.image_settings.file_format, scene.render.image_settings.color_mode = 'PNG', 'RGBA'
    return scene


if __name__ == '__main__':
    s = build()
    s.render.filepath = sys.argv[-1]
    bpy.ops.render.render(write_still=True)
