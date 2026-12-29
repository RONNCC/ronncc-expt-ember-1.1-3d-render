"""Umbrella canopies from a cloth simulation. Cloth is stitched to eight ribs, hangs under gravity and is frozen.

    sim_umbrellas.swap()              in blender_living.py: simulates VARIANTS umbrellas (different rib lengths, sag and
                                      tilt) and puts one on every exported canopy and frame. Instances keep their colour
                                      and their walking motion, only the mesh changes.
    python sim_umbrellas.py --browser writes src/living/actors/umbrella-shape.js, the light shape of the walk view (and
                                      of the export): the same cloth on straight ribs, few vertices.

Everything is seeded; nothing is cached on disk. Local axes are Blender's (z up, the fist at the origin)."""
import math
import os
import random
import re
import sys
import time

import bpy  # first: under the bpy module it brings bmesh and mathutils with it
import bmesh
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

# the frame of people.js umbrellaGeometry()
R, APEX, DOME, RIBS = 0.55, 0.80, 0.215, 8
VARIANTS, SEED, FRAMES = 10, 1964, 36
PIVOT = Vector((0.0, 0.0, APEX - 0.02))  # the canopy tilts just under the crown, so the fist stays put
FOOT, TIP = -0.07, APEX + 0.012  # the shaft, from below the fist into the ferrule


def rib_point(v, k, u):
    """Rib k of variant v at u = 0 (crown) .. 1 (tip), before the tilt."""
    a = k / RIBS * 2 * math.pi + v["turn"][k]
    rr, (ox, oy) = R * v["length"][k] * u, v["crown"]
    return Vector((ox * (1 - u) + rr * math.sin(a), oy * (1 - u) - rr * math.cos(a),
                   APEX - DOME * v["drop"][k] * (0.72 * u * u + 0.28 * u ** 4)))


def straight():
    return dict(length=[1.0] * RIBS, drop=[1.0] * RIBS, turn=[0.0] * RIBS, crown=(0.0, 0.0), slack=[0.03] * RIBS, hem=[0.02] * RIBS,
                seam=[0.0] * RIBS, tilt=Matrix.Identity(3))


def variants():
    rng = random.Random(SEED)
    out = []
    for i in range(VARIANTS):
        v = straight()
        v["length"] = [rng.uniform(0.95, 1.04) for _ in range(RIBS)]
        v["drop"] = [rng.uniform(0.82, 1.14) for _ in range(RIBS)]
        for k in rng.sample(range(RIBS), rng.choice((0, 1, 1, 2))):  # a tired rib: shorter and hanging
            v["length"][k] *= 0.97
            v["drop"][k] *= 1.2
        v["turn"] = [math.radians(rng.uniform(-3.5, 3.5)) for _ in range(RIBS)]
        a, d = rng.uniform(0, 2 * math.pi), rng.uniform(0.02, 0.06)
        v["crown"] = (d * math.cos(a), d * math.sin(a))
        v["slack"] = [rng.uniform(0.012, 0.06) for _ in range(RIBS)]
        v["hem"] = [rng.uniform(0.0, 0.014) for _ in range(RIBS)]  # nearly straight from tip to tip
        v["seam"] = [rng.choice((0.75, 0.82, 0.9, 0.95, 1.0)) for _ in range(RIBS)]
        lean = (i * 0.381966 + rng.uniform(-0.05, 0.05)) * 2 * math.pi  # spread round the circle
        to = Vector((math.cos(lean), math.sin(lean), 0.0))  # the side that hangs lower
        deg = rng.uniform(10, 25)
        if to.y > 0.3:  # +y is where the head is
            deg = 10 + (deg - 10) * 0.3
        v["tilt"] = Matrix.Rotation(math.radians(deg), 3, Vector((0, 0, 1)).cross(to))
        out.append(v)
    return out


def leading():
    """The red one everybody looks at, seen from straight above: held aslant, its hem bitten in on one side, two panels gone
    slack, so that deep folds run down them from the crown."""
    v = straight()
    v["length"], v["turn"] = [1.007, 0.989, 1.011, 1.002, 1.008, 1.021, 0.997, 1.011], [-0.244, -0.257, -0.255, -0.243, -0.216, -0.232, -0.255, -0.260]
    v["drop"] = [1.0] * RIBS
    v["crown"] = (0.024, -0.017)
    v["slack"], v["hem"] = [0.035, 0.02, 0.09, 0.04, 0.03, 0.08, 0.04, 0.03], [0.03, -0.05, 0.05, -0.05, -0.045, -0.04, -0.045, -0.045]
    v["seam"] = [0.9, 0.95, 0.9, 1.0, 0.95, 1.0, 0.9, 0.95]
    v["tilt"] = Matrix.Rotation(math.radians(26.9), 3, Vector((0, 0, 1)).cross(Vector((0.831, -0.556, 0.0))))
    # rib, how far out it begins and ends, depth and half width in metres, bend sideways
    v["folds"] = [(5.52, 0.30, 1.0, 0.020, 0.030, 0.10), (5.72, 0.62, 1.0, 0.008, 0.018, -0.05), (2.60, 0.45, 1.05, 0.016, 0.024, -0.14), (2.34, 0.70, 1.05, 0.012, 0.028, 0.08),
                  (3.72, 0.45, 0.95, 0.005, 0.014, 0.06), (4.45, 0.35, 0.9, 0.006, 0.020, 0.05), (0.50, 0.50, 1.05, 0.013, 0.034, 0.06), (7.45, 0.4, 0.95, 0.006, 0.024, -0.05),
                  (6.42, 0.5, 1.0, 0.007, 0.022, 0.04), (1.55, 0.55, 1.0, 0.006, 0.020, -0.05)]
    v["strap"] = (3.47, 0.45, 0.78)  # the tie it is rolled up with, stuck to the wet cloth: rib, then how far out it begins and ends
    return v


def crumple(v, p):
    """How far the cloth sinks at p (before the tilt) in the folds of variant v: a sharp crease with a soft bank on one side."""
    far, k, sink = math.hypot(p.x, p.y) / R, (math.atan2(p.x, -p.y) - v["turn"][0]) / (2 * math.pi) * RIBS % RIBS, 0.0
    for at, u0, u1, depth, wide, bend in v["folds"]:
        run = (far - u0) / (u1 - u0)
        if 0.0 < run < 1.1:
            off = ((k - at - bend * run * run + RIBS / 2) % RIBS - RIBS / 2) / RIBS * 2 * math.pi * far * R / wide
            sink += depth * min(1.0, 1.6 * run) * (math.exp(-(off / 0.45) ** 2) if off < 0 else math.exp(-(off / 1.3) ** 2)) - 0.35 * depth * run * math.exp(-((off + 1.3) / 0.7) ** 2)
    return sink


def is_red(mat):
    node = mat.use_nodes and next((n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
    c = node.inputs["Base Color"].default_value if node else mat.diffuse_color
    return c[0] > 6 * c[1]


def tilted(v, p):
    return v["tilt"] @ (p - PIVOT) + PIVOT


def leaning(v, p):
    """A point on or round the shaft, moved with it: the foot stays, the tip goes to the ferrule on the tilted crown."""
    tip = Vector((0.0, 0.0, TIP))
    shift = tilted(v, tip + Vector((*v["crown"], 0.0))) - tip
    return p + shift * min(1.0, max(0.0, (p.z - FOOT) / (TIP - FOOT)))


def cloth_grid(v, sub, rings):
    """The cloth as cut: flat from rib to rib. Returns verts, faces, the rib vertices and each vertex's (column, ring)."""
    verts, at, pins, faces = [rib_point(v, 0, 0.0)], [(0, 0)], [0], []
    m = RIBS * sub
    for i in range(1, rings + 1):
        u = i / rings
        for j in range(m):
            k, f = divmod(j, sub)
            if f == 0:
                pins.append(len(verts))
            p = rib_point(v, k, u).lerp(rib_point(v, (k + 1) % RIBS, u), f / sub)
            cut = v["hem"][k] * math.sin(math.pi * f / sub) ** 0.8 * u ** 4  # the hem runs in a curve from tip to tip
            p.x, p.y = p.x * (1 - cut), p.y * (1 - cut)
            verts.append(p)
            at.append((j, i))
    ring = lambda i, j: 1 + (i - 1) * m + j % m  # noqa: E731
    faces += [(0, ring(1, j), ring(1, j + 1)) for j in range(m)]
    for i in range(1, rings):
        for j in range(m):
            a, b, c, d = ring(i, j), ring(i, j + 1), ring(i + 1, j), ring(i + 1, j + 1)
            faces += [(a, c, d), (a, d, b)] if (i + j) % 2 else [(a, c, b), (b, c, d)]
    return verts, faces, pins, at


def simulate(shapes, sub, rings):
    """Hang the cloth of every shape at once in a scene of its own; returns (verts, faces, at) per shape, tilted."""
    was = bpy.context.scene
    scene = bpy.data.scenes.new("umbrella_sim")
    scene.render.fps, scene.frame_start, scene.frame_end = 24, 1, FRAMES
    jobs = []
    for n, v in enumerate(shapes):
        verts, faces, pins, at = cloth_grid(v, sub, rings)
        me = bpy.data.meshes.new("umbrella_sim%d" % n)
        me.from_pydata([tuple(p) for p in verts], [], faces)
        ob = bpy.data.objects.new(me.name, me)
        ob.location.x = 3.0 * n
        scene.collection.objects.link(ob)
        pin = ob.vertex_groups.new(name="pin")
        pin.add(pins, 1.0, "REPLACE")
        slack = ob.vertex_groups.new(name="slack")  # how much longer the cloth is than the gap, panel by panel
        top = max(v["slack"])
        for i, (j, ring) in enumerate(at):
            slack.add([i], v["slack"][(j // sub) % RIBS] / top, "REPLACE")
        mod = ob.modifiers.new("cloth", "CLOTH")
        s = mod.settings
        s.quality, s.mass, s.air_damping = 6, 0.25, 3.0
        s.tension_stiffness = s.compression_stiffness = 8.0
        s.shear_stiffness, s.bending_stiffness = 2.0, 0.03
        s.vertex_group_mass, s.pin_stiffness = "pin", 1.0
        s.vertex_group_shrink, s.shrink_min, s.shrink_max = "slack", 0.0, -top  # negative: the cloth grows
        mod.collision_settings.use_collision = False
        mod.collision_settings.use_self_collision = False
        mod.point_cache.frame_start, mod.point_cache.frame_end = 1, FRAMES
        jobs.append((v, ob, faces, at))
    for f in range(1, FRAMES + 1):
        scene.frame_set(f)
    out = []
    with bpy.context.temp_override(scene=scene, view_layer=scene.view_layers[0]):
        graph = bpy.context.evaluated_depsgraph_get()
        for v, ob, faces, at in jobs:
            co = [p.co.copy() for p in ob.evaluated_get(graph).data.vertices]
            if "folds" in v:
                co = [p - Vector((0.0, 0.0, crumple(v, p) * min(1.0, 5.0 * abs(math.sin(j / sub * math.pi))))) for p, (j, _) in zip(co, at)]  # the ribs hold
            out.append(([tilted(v, p) for p in co], faces, at))
    for _, ob, _, _ in jobs:
        me = ob.data
        bpy.data.objects.remove(ob)
        bpy.data.meshes.remove(me)
    bpy.data.scenes.remove(scene)
    if bpy.context.scene != was:
        bpy.context.window.scene = was
    return out


def canopy_mesh(name, v, shape, sub):
    """A frozen canopy: smooth inside a panel, creased on the ribs, with the seam strength as an attribute."""
    verts, faces, at = shape
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(p) for p in verts], [], faces)
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    rib = [j % sub == 0 for j, _ in at]
    for e in me.edges:
        a, b = e.vertices
        if rib[a] and rib[b] and at[a][0] == at[b][0]:
            e.use_edge_sharp = True
    seam = me.attributes.new("seam", "FLOAT", "POINT")
    if "folds" in v:  # shade gathers in a fold; umbrella_cloth() darkens it
        fold, back = me.attributes.new("fold", "FLOAT", "POINT"), v["tilt"].inverted()
        for n, p in enumerate(verts):
            fold.data[n].value = min(1.0, max(0.0, crumple(v, back @ (p - PIVOT) + PIVOT) / 0.016))
    rings = max(i for _, i in at)
    for n, (j, i) in enumerate(at):
        k, u = j // sub, i / rings
        if rib[n] and i:
            seam.data[n].value = v["seam"][k % RIBS] * min(1.0, 2.2 * u * (1.35 - u))
    me.update()
    return me


def sew_strap(me, v):
    """A narrow tie with a press stud at its outer end, 2 mm above the cloth; its edges carry the seam's dark line."""
    k, u0, u1 = v["strap"]
    tree = BVHTree.FromPolygons([x.co.copy() for x in me.vertices], [tuple(q.vertices) for q in me.polygons])
    down = v["tilt"] @ Vector((0.0, 0.0, -1.0))
    a, n = k / RIBS * 2 * math.pi + v["turn"][int(k)], 14
    out, side = Vector((math.sin(a), -math.cos(a), 0.0)), Vector((math.cos(a), math.sin(a), 0.0))
    rows = []
    for i in range(n + 1):
        f = i / n
        half = 0.0145 * min(1.0, 0.25 + 3.0 * f)  # it comes out of the seam as a point
        mid = out * R * (u0 + (u1 - u0) * f) + side * 0.012 * math.sin(f * 2.6)
        rows.append([mid + side * half * w for w in (-1.0, -0.6, 0.0, 0.6, 1.0)])
    stud = [out * R * (u1 - 0.022) + side * 0.012 * math.sin(2.5) + (out * math.cos(q) + side * math.sin(q)) * 0.0042 for q in (i * math.pi / 4 for i in range(8))]
    bm = bmesh.new()
    bm.from_mesh(me)
    seam = bm.verts.layers.float["seam"]

    def put(p, lift, dark):
        hit = tree.ray_cast(tilted(v, p + Vector((0.0, 0.0, 1.5))), down)[0]
        if hit is None:
            return None
        x = bm.verts.new(hit - down * lift)
        x[seam] = dark
        return x
    grid = [[put(p, 0.0005 if j in (0, 4) else 0.0035, 1.15 if j in (0, 4) else 0.6) for j, p in enumerate(row)] for row in rows]
    button = [put(p, 0.005, 1.2) for p in stud]
    if all(x for row in grid for x in row) and all(button):
        for r0, r1 in zip(grid, grid[1:]):
            for j in range(4):
                bm.faces.new((r0[j], r0[j + 1], r1[j + 1], r1[j])).smooth = True
        bm.faces.new(button)
        bm.to_mesh(me)
    bm.free()


def bent_frame(source, v):
    """The exported frame (straight ribs) bent to variant v: ribs, stretchers and ferrule follow, and the shaft leans
    from the fist to the crown (upright, it would come out through the cloth beside a crown that is off centre).
    The strips sewn on top of the cloth are dropped."""
    me = source.copy()
    bm = bmesh.new()
    bm.from_mesh(me)
    zero = straight()
    seen, drop = set(), []
    for start in bm.verts:
        if start in seen:
            continue
        part, todo = [], [start]
        seen.add(start)
        while todo:
            x = todo.pop()
            part.append(x)
            for e in x.link_edges:
                y = e.other_vert(x)
                if y not in seen:
                    seen.add(y)
                    todo.append(y)
        rad = [math.hypot(x.co.x, x.co.y) for x in part]
        far, low = max(rad), min(x.co.z for x in part)
        mid = sum((x.co for x in part), Vector()) / len(part)
        k = int(round(math.atan2(mid.x, -mid.y) / (2 * math.pi) * RIBS)) % RIBS
        if far > 0.45:  # a rib, or a seam strip lying over one
            if max(x.co.z - rib_point(zero, k, min(r / R, 1.0)).z for x, r in zip(part, rad)) > 0.0012:
                drop += part
                continue
            for x, r in zip(part, rad):
                u = min(r / R, 0.985)  # the tips end inside the hem, no spikes
                x.co = tilted(v, rib_point(v, k, u) + (x.co - rib_point(zero, k, u)))
        elif far > 0.15 and low > 0.3:  # a stretcher, from the runner to the middle of a rib
            move = tilted(v, rib_point(v, k, 0.47)) - rib_point(zero, k, 0.47)
            for x, r in zip(part, rad):
                x.co = leaning(v, x.co).lerp(x.co + move, min(1.0, max(0.0, (r - 0.009) / (R * 0.47 - 0.009))))
        elif low > APEX - 0.01:  # the ferrule
            for x in part:
                x.co = tilted(v, x.co + Vector((*v["crown"], 0.0)))
        else:  # the shaft, its runner and the handle
            for x in part:
                x.co = leaning(v, x.co)
    bmesh.ops.delete(bm, geom=drop, context="VERTS")
    bm.to_mesh(me)
    bm.free()
    return me


def swap(sub=8, rings=12):
    """Put simulated canopies (and matching frames) on the exported umbrellas. Person i takes the same one in every shot."""
    t = time.time()
    tops, sticks = {}, {}
    for ob in bpy.data.objects:
        m = re.match(r"ped_umbrella(_frame)?_i(\d+)$", ob.name)
        if m and ob.type == "MESH":
            (sticks if m.group(1) else tops)[int(m.group(2))] = ob
    if not tops:
        return None
    vs = variants()
    shapes = simulate(vs, sub, rings)
    subs = [sub] * VARIANTS
    if any(is_red(ob.material_slots[0].material) for ob in tops.values()):
        vs.append(leading())
        subs.append(sub * 2)  # finer: its folds are seen from close by
        shapes += simulate(vs[-1:], sub * 2, rings * 2)
    canopies, frames = {}, {}
    for i, ob in sorted(tops.items()):
        n = (i * 7 + 3) % VARIANTS  # neighbours differ
        mat = ob.material_slots[0].material
        if is_red(mat):
            n = VARIANTS
        me = canopies.get((n, mat.name))
        if me is None:
            me = canopies[n, mat.name] = canopy_mesh("umbrella%d.%s" % (n, mat.name), vs[n], shapes[n], subs[n])
            if "strap" in vs[n]:
                sew_strap(me, vs[n])
            me.materials.append(mat)
        ob.data = me
        ob.material_slots[0].link = "DATA"
        stick = sticks.get(i)
        if stick:
            if n not in frames:
                frames[n] = bent_frame(stick.data, vs[n])
            stick.data = frames[n]
    return dict(variants=VARIANTS, umbrellas=len(tops), verts=len(shapes[0][0]), seconds=round(time.time() - t, 1))


def browser_shape(path, sub=6, rings=8):
    """The light shape for the walk view, in three.js axes (y up)."""
    v = straight()
    verts, faces, _ = simulate([v], sub, rings)[0]
    pos = [round(c, 4) + 0.0 for p in verts for c in (p.x, p.z, -p.y)]
    idx = [i for f in faces for i in f]
    with open(path, "w") as out:
        out.write("// Written by sandbox/living/sim_umbrellas.py --browser: cloth simulated on eight straight ribs. Do not edit.\n")
        out.write("export default {\n  r: %s,\n  position: [%s],\n  index: [%s],\n};\n"
                  % (R, ",".join("%g" % x for x in pos), ",".join(map(str, idx))))
    return len(verts)


if __name__ == "__main__" and "--browser" in sys.argv:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    here = os.path.dirname(os.path.abspath(__file__))
    target = os.path.join(here, "..", "..", "src", "living", "actors", "umbrella-shape.js")
    print("wrote %d vertices to %s" % (browser_shape(target), os.path.normpath(target)))
