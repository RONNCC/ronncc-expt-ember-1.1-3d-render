"""Real light for the living street: lamps, shop fronts, signs, signals and headlamps become Blender lights with soft shadows.

Runs last (look.py). Every glowing thing the camera's path can see is matched by name in the table below, cut into sources
(one per globe, sign or stretch of shop front), ranked by the light it throws on what the camera sees, and the strongest
`cap` get a light. The page's flat hemisphere light stays as sky light, but darker, bluer and with ambient occlusion.

A shot where nothing matches, or whose picture gets no light from the street (harbour, map), is left exactly as it was.
Per shot: "streetLights": false, or an object that overrides RIG, in sandbox/blender/shots/<shot>.json.

To add a source after a rebuild, give its material a clear name and add a row. First matching row wins.
"""
import fnmatch
import math

import bpy
import numpy as np
from mathutils import Matrix, Vector

SODIUM, TUNGSTEN = (1.0, 0.64, 0.33), (1.0, 0.70, 0.40)
# pattern (material name, any case)            kind       reach  power  colour      notes
#   globe  hanging lamp: a wide soft spot, power in watts (a bulb under 10 cm gets 8 % of it)
#   panel  lit shop front: area light facing the street
#   sign   box, blade or neon sign: glow all round                   lens   traffic signal: small coloured glow
#   none   glows to the eye only (its light is too weak, or comes from another row)
#   reach = metres of glowing surface joined into one light; colour None = the material's own (texture included)
SOURCES = [
    ("*lamphead*",                              "globe",   0.6,  110.0, SODIUM),
    ("*streetlamp*",                            "globe",   0.6,  110.0, SODIUM),
    ("*lamp.globe*",                            "globe",   0.6,  110.0, SODIUM),
    ("*awning*lamp*",                           "globe",   0.6,   30.0, TUNGSTEN),
    ("shopwarm*",                               "panel",   4.0,    3.0, None),
    ("shopglow*",                               "panel",   4.0,    3.0, None),
    ("shopcool*",                               "panel",   4.0,    5.0, None),
    ("shopdim*",                                "panel",   4.0,    5.0, None),
    ("wkwindow*",                               "panel",   4.0,   12.0, TUNGSTEN),
    ("shop*light*",                             "panel",   4.0,    3.0, None),
    ("shop*interior*",                          "panel",   4.0,    3.0, None),
    ("blade*",                                  "sign",    9.0,    9.0, None),
    ("neonstreet.sign*",                        "sign",    9.0,    9.0, None),
    ("neon*",                                   "sign",    9.0,    9.0, None),
    ("hang.*",                                  "sign",    9.0,    6.0, None),
    ("wksign*",                                 "sign",    9.0,    6.0, None),
    ("wkvert*",                                 "sign",    9.0,    6.0, None),
    ("signal.*",                                "lens",    0.4,    5.0, None),
    ("win*lit*",                                "none",    0.0,    0.0, None),
    ("windim*",                                 "none",    0.0,    0.0, None),
]
# Vehicles: any empty with one of these names; nose along local +x. Lamps are found by material name, else by its size.
VEHICLES = ("traffic.car*", "traffic.taxi*", "traffic.van*", "traffic.bus*", "traffic.minibus*")
TRAMS = ("traffic.tram*",)
HEADLAMPS, TAILLAMPS = ("*headlamp*", "*headlight*", "*headlens*"), ("*taillamp*", "*taillight*", "*brake*")
# Stand-ins for light that the live view paints on the ground; real light and shadow replace them.
FAKES = ("lamp.pool*", "ped_shadow*", "*headlight.pool*", "*headlamp.pool*", "*blobshadow*")
# Cloth, paint and skin that glow a little so that they are not black under the page's lights.
FLOORS = ("ped_*", "colormap*", "veh*paint*", "veh*body*")

RIG = {
    "cap": 40, "cars": 7, "gain": 1.6, "headlamp": 220.0, "tail": 7.0,
    "sky": 0.8, "skyTint": [0.55, 1.0, 1.25], "occlusion": 1.6, "occlusionDistance": 2.2, "occlusionSamples": 3,
    "moon": 0.35, "clamp": 1.5, "share": 0.95, "soft": 0.75, "shine": 0.15, "minimum": 0.004, "needed": 0.3,
    "real": True,  # False: only the noise-free share ("soft"), for a shot lit by its own few "warmLamps"
}


def match(name, patterns):
    name = name.lower()
    return any(fnmatch.fnmatchcase(name, p) for p in patterns)


def principled(mat):
    return next((n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None) if mat and mat.use_nodes else None


def glow(mat):
    """Mean emitted colour (linear, strength included) of a lit material, from its emission texture when it has one."""
    p = principled(mat)
    if p is None:
        return None
    sock, k = p.inputs["Emission Color"], p.inputs["Emission Strength"].default_value
    if not sock.is_linked:
        return np.array(sock.default_value[:3]) * k
    todo, seen = [sock.links[0].from_node], set()
    while todo:
        n = todo.pop()
        if n.name in seen:
            continue
        seen.add(n.name)
        if n.type == "TEX_IMAGE" and n.image and n.image.size[0]:
            im = n.image
            px = np.empty(len(im.pixels), dtype=np.float32)
            im.pixels.foreach_get(px)
            rgb = px.reshape(-1, im.channels)[:, :3]
            if im.colorspace_settings.name == "sRGB":
                rgb = np.where(rgb <= 0.04045, rgb / 12.92, ((rgb + 0.055) / 1.055) ** 2.4)
            return rgb.mean(axis=0) * k
        todo += [lk.from_node for s in n.inputs for lk in s.links]
    return np.array([k, k, k]) * 0.4


def strength_track(mat, frames):
    """Emission strength per frame when it is animated (signals, brake lamps), relative to the strongest."""
    ad = mat.node_tree.animation_data
    p = principled(mat)
    path = 'nodes["%s"].inputs[%d].default_value' % (p.name, list(p.inputs).index(p.inputs["Emission Strength"]))
    fc = next((c for c in ad.action.fcurves if c.data_path == path), None) if ad and ad.action else None
    return [fc.evaluate(f) for f in frames] if fc else None


def faces(ob, slot):
    """World centres, normals and areas of the faces that use one material slot."""
    me, mw = ob.data, ob.matrix_world
    n = len(me.polygons)
    if not n:
        return None
    c, nn, a, mi = np.empty(n * 3), np.empty(n * 3), np.empty(n), np.empty(n, dtype=np.int32)
    me.polygons.foreach_get("center", c)
    me.polygons.foreach_get("normal", nn)
    me.polygons.foreach_get("area", a)
    me.polygons.foreach_get("material_index", mi)
    keep = mi == slot
    if not keep.any():
        return None
    m, r = np.array(mw), np.array(mw.to_3x3())
    c = c.reshape(-1, 3)[keep] @ m[:3, :3].T + m[:3, 3]
    nn = nn.reshape(-1, 3)[keep] @ r.T
    nn /= np.maximum(np.linalg.norm(nn, axis=1, keepdims=True), 1e-9)
    return c, nn, a[keep] * abs(np.linalg.det(m[:3, :3])) ** (2 / 3)


def groups(points, reach):
    """Greedy clusters: index arrays of points within `reach` of the first one left over."""
    left = np.arange(len(points))
    while len(left):
        near = np.linalg.norm(points[left] - points[left[0]], axis=1) < reach
        near |= np.linalg.norm(points[left] - points[left][near].mean(axis=0), axis=1) < reach * 0.8
        yield left[near]
        left = left[~near]


def sources(scene):
    out = []
    for ob in scene.objects:
        if ob.type != "MESH" or ob.hide_render:
            continue
        for i, slot in enumerate(ob.material_slots):
            mat = slot.material
            row = mat and next((r for r in SOURCES if fnmatch.fnmatchcase(mat.name.lower(), r[0])), None)
            if not row or row[1] == "none":
                continue
            colour = glow(mat)
            got = faces(ob, i) if colour is not None and colour.max() > 0.01 else None
            if got is None:
                continue
            c, n, a = got
            _, kind, reach, power, tint = row
            if tint:
                colour = np.array(tint) * (1.0 if kind == "globe" else colour.max())
            base = {"kind": kind, "colour": colour, "power": power, "mat": mat, "name": mat.name}
            if kind != "panel":
                for g in groups(c, reach):
                    w = a[g] / a[g].sum()
                    out.append({**base, "at": (c[g] * w[:, None]).sum(axis=0), "area": a[g].sum() / 2,
                                "size": np.ptp(c[g], axis=0), "normal": None})
                continue
            for k in range(4):  # shop fronts face along x or y
                d = np.array([(1, 0, 0), (0, 1, 0), (-1, 0, 0), (0, -1, 0)][k], float)
                f = np.nonzero(n @ d > 0.9)[0]
                for g in groups(c[f], reach) if len(f) else ():
                    g = f[g]
                    if a[g].sum() < 0.3:
                        continue
                    w = a[g] / a[g].sum()
                    out.append({**base, "at": (c[g] * w[:, None]).sum(axis=0), "area": a[g].sum(), "size": np.ptp(c[g], axis=0) + 0.5, "normal": d})
    return out


class Eye:
    """What the camera sees over the shot: hit points of a coarse grid of rays."""

    def __init__(self, scene, frames, nx=20, ny=11):
        self.scene, self.points, self.normals, self.at = scene, [], [], []
        self.see = {}  # material name -> can be seen through
        self.own = 0  # hits on things that carry their own light set-up (the map on its table)
        cam = scene.camera
        for f in frames:
            scene.frame_set(f)
            self.dg = bpy.context.evaluated_depsgraph_get()
            mw = cam.matrix_world
            o, fr = mw.translation.copy(), cam.data.view_frame(scene=scene)
            self.at.append(o)
            tr, br, bl, tl = fr
            for i in range(nx):
                for j in range(ny):
                    u, v = (i + 0.5) / nx, (j + 0.5) / ny
                    d = (mw.to_3x3() @ (tl.lerp(tr, u).lerp(bl.lerp(br, u), v))).normalized()
                    hit = self.cast(o, d, 70.0)
                    if hit:
                        self.own += hit[2].startswith("childMap")
                        self.points.append(hit[0])
                        self.normals.append(hit[1] if hit[1].dot(d) < 0 else -hit[1])
        self.n = len(frames) * nx * ny

    def cast(self, o, d, far):
        """First solid hit; rain and the like let light through."""
        for _ in range(6):
            ok, p, n, face, ob, _ = self.scene.ray_cast(self.dg, o, d, distance=far)
            if not ok:
                return None
            if not self.clear(ob, face):
                return p, n, ob.name
            far -= (p - o).length + 0.02
            o = p + d * 0.02
            if far <= 0:
                return None
        return None

    def clear(self, ob, face):
        """Window panes, rain, glows and painted pools: the eye and the light go through."""
        me = ob.data
        i = me.polygons[face].material_index if ob.type == "MESH" and face < len(me.polygons) else 0
        mat = ob.material_slots[i].material if i < len(ob.material_slots) else None
        if mat and mat.name not in self.see:
            p = principled(mat)
            self.see[mat.name] = p is None or (not p.inputs["Alpha"].is_linked and p.inputs["Alpha"].default_value < 0.7)
        return bool(mat) and self.see[mat.name]

    def rank(self, s):
        """Light that a source gives to what is seen (mean over the points), 0 when it is walled off from all of it."""
        P, N = self.P, self.N
        at = s["at"] + (s["normal"] * 0.4 if s["normal"] is not None else np.zeros(3))
        L = at - P
        d2 = np.maximum((L * L).sum(axis=1), 1.0)
        k = np.maximum((L * N).sum(axis=1) / np.sqrt(d2), 0.0)
        if s["normal"] is not None:
            k = k * np.maximum(-(L @ s["normal"]) / np.sqrt(d2), 0.0)
        e = k / d2 * s["watts"] * float(np.dot(s["tint"], (0.3, 0.6, 0.1)))
        best = np.argsort(-e)[:8]
        if e[best[0]] <= 0:
            return 0.0
        seen = 0
        for i in best:
            v = Vector(at) - Vector(P[i])
            hit = self.cast(Vector(P[i]) + Vector(N[i]) * 0.05, v.normalized(), v.length - 0.3)
            seen += hit is None
        return float(e.mean()) * seen / len(best) * 10


def add_light(scene, name, kind, watts, tint, matrix, parent=None, **props):
    data = bpy.data.lights.new(name, kind)
    data.energy, data.color = watts, tint
    for k, v in props.items():
        setattr(data, k, v)
    ob = bpy.data.objects.new(name, data)
    scene.collection.objects.link(ob)
    if parent:
        ob.parent = parent
    ob.matrix_local = matrix
    ob.visible_camera = False
    return ob


def facing(at, direction, up=Vector((0, 0, 1))):
    """Matrix of a light at `at` that shines along `direction`."""
    q = Vector(direction).to_track_quat("-Z", "Y" if abs(Vector(direction).normalized().dot(up)) < 0.99 else "X")
    return Matrix.Translation(Vector(at)) @ q.to_matrix().to_4x4()


def split(colour):
    m = max(float(colour.max()), 1e-6)
    return m, tuple(float(v) / m for v in colour)


def lamp_boxes(root, patterns):
    """Centres (in the vehicle's own space) of the child meshes that carry a lamp material."""
    inv, out = root.matrix_world.inverted(), []
    for ob in root.children_recursive:
        if ob.type != "MESH":
            continue
        for i, s in enumerate(ob.material_slots):
            if s.material and match(s.material.name, patterns):
                got = faces(ob, i)
                if got is None:
                    continue
                m = np.array(inv @ Matrix.Identity(4))
                c = got[0] @ m[:3, :3].T + m[:3, 3]
                out += [c[g].mean(axis=0) for g in groups(c, 0.45)]
    return out


def vehicle_box(root):
    inv, pts = root.matrix_world.inverted(), []
    for ob in root.children_recursive:
        if ob.type == "MESH" and not ob.hide_render and max(ob.dimensions) > 1.0:
            m = inv @ ob.matrix_world
            c = [m @ Vector(v) for v in ob.bound_box]
            if max(v.z for v in c) - min(v.z for v in c) > 0.3:  # skip light pools and shadows on the road
                pts += c
    if not pts:
        return None
    a = np.array(pts)
    return a.min(axis=0), a.max(axis=0)


def vehicles(scene, eye, rig):
    """Two headlamp beams and a red tail glow per vehicle, riding on its node, for the ones nearest to the picture."""
    roots = [o for o in scene.objects if match(o.name, VEHICLES) and "/" not in o.name and o.children]
    near = []
    for r in roots:
        d = np.linalg.norm(eye.P - np.array(r.matrix_world.translation), axis=1)
        if d.min() < 14:
            near.append((float(np.sort(d)[:20].mean()), r.name, r))
    made = 0
    for _, _, r in sorted(near)[:rig["cars"]]:
        box = vehicle_box(r)
        if box is None:
            continue
        lo, hi = box
        w = hi[1] - lo[1]
        heads = [p for p in lamp_boxes(r, HEADLAMPS) if p[0] > 0]
        if len(heads) < 2:
            heads = [np.array((hi[0], s * w * 0.34, lo[2] + 0.68)) for s in (-1, 1)]
        heads = sorted(heads, key=lambda p: p[1])
        for p in (heads[0], heads[-1]):
            q = Vector((max(p[0], hi[0]) + 0.06, p[1], p[2]))
            add_light(scene, "light.head", "SPOT", rig["headlamp"] * rig["gain"], (1.0, 0.86, 0.66), facing(q, (1, 0, -0.11)), r,
                      spot_size=math.radians(62), spot_blend=0.85, shadow_soft_size=0.07, specular_factor=rig["shine"])
        tails = [p for p in lamp_boxes(r, TAILLAMPS) if p[0] < 0]
        z = float(np.mean([p[2] for p in tails])) if tails else lo[2] + 0.75
        add_light(scene, "light.tail", "AREA", rig["tail"] * rig["gain"], (1.0, 0.05, 0.02), facing((lo[0] - 0.08, 0, z), (-1, 0, -0.25)), r,
                  shape="RECTANGLE", size=float(w * 0.8), size_y=0.12)
        made += 1
    return made


def sky_light(rig):
    """The page's hemisphere light: keep its up/down colours, but cooler, weaker and shut out of corners and undersides."""
    n = 0
    for g in bpy.data.node_groups:
        if not g.name.startswith("Ember3dHemi"):
            continue
        em = next((x for x in g.nodes if x.type == "EMISSION"), None)
        if em is None:
            continue
        ao = g.nodes.new("ShaderNodeAmbientOcclusion")
        ao.samples = rig["occlusionSamples"]
        ao.inputs["Distance"].default_value = rig["occlusionDistance"]
        pw, mul = g.nodes.new("ShaderNodeMath"), g.nodes.new("ShaderNodeMath")
        pw.operation, mul.operation = "POWER", "MULTIPLY"
        pw.inputs[1].default_value = rig["occlusion"]
        g.links.new(ao.outputs["AO"], pw.inputs[0])
        g.links.new(em.inputs["Strength"].links[0].from_socket, mul.inputs[0])
        g.links.new(pw.outputs[0], mul.inputs[1])
        g.links.new(mul.outputs[0], em.inputs["Strength"])
        tint = g.nodes.new("ShaderNodeVectorMath")
        tint.operation = "MULTIPLY"
        g.links.new(em.inputs["Color"].links[0].from_socket, tint.inputs[0])
        tint.inputs[1].default_value = [c * rig["sky"] for c in rig["skyTint"]]
        g.links.new(tint.outputs[0], em.inputs["Color"])
        n += 1
    return n


def soft_part(lights, share):
    """`share` of each standing light, worked out in the materials without shadows (as setup_scene does for three's point
    lights) and shut out of corners by the same occlusion: it stands for the light that wet walls and road pass on, and
    has no sampling noise, so a 4-sample frame stays readable. The lamps themselves keep the rest, with real shadows."""
    for g in bpy.data.node_groups:
        em = next((x for x in g.nodes if x.type == "EMISSION"), None) if g.name.startswith("Ember3dHemi") else None
        gin = next((x for x in g.nodes if x.type == "GROUP_INPUT"), None)
        if em is None or gin is None:
            continue

        def vm(op, *args):
            n = g.nodes.new("ShaderNodeVectorMath")
            n.operation = op
            for i, v in enumerate(args):
                sock = n.inputs["Scale"] if op == "SCALE" and i else n.inputs[i]
                g.links.new(v, sock) if hasattr(v, "is_output") else setattr(sock, "default_value", v)
            return n.outputs["Value" if op in ("DOT_PRODUCT", "LENGTH") else "Vector"]

        def m(op, *args):
            n = g.nodes.new("ShaderNodeMath")
            n.operation = op
            for i, v in enumerate(args):
                g.links.new(v, n.inputs[i]) if hasattr(v, "is_output") else setattr(n.inputs[i], "default_value", v)
            return n.outputs[0]

        geo = g.nodes.new("ShaderNodeNewGeometry")
        total = None
        for s in lights:
            to = vm("SUBTRACT", tuple(float(v) for v in s["at"]), geo.outputs["Position"])
            d = m("MAXIMUM", vm("LENGTH", to), 0.01)
            k = m("DIVIDE", m("MAXIMUM", vm("DOT_PRODUCT", geo.outputs["Normal"], to), 0.0), d)
            power = s["watts"] / (4 * math.pi ** 2)
            if s["normal"] is not None:  # a flat panel shines forward: four times the light of a bare bulb, times the cosine
                k = m("MULTIPLY", k, m("DIVIDE", m("MAXIMUM", vm("DOT_PRODUCT", to, tuple(-float(v) for v in s["normal"])), 0.0), d))
                power *= 4
            elif s["kind"] == "globe":  # the shade keeps it off the upper floors
                k = m("MULTIPLY", k, m("MINIMUM", m("MAXIMUM", m("ADD", m("DIVIDE", m("MULTIPLY", vm("DOT_PRODUCT", to, (0, 0, 1)), 2.0), d), 0.1), 0.0), 1.0))
            soft = max(0.6, 0.35 * float(max(s["size"])))
            k = m("DIVIDE", m("MULTIPLY", k, share * power), m("ADD", m("MULTIPLY", d, d), soft * soft))
            one = vm("SCALE", s["tint"], k)
            total = one if total is None else vm("ADD", total, one)
        lit = vm("MULTIPLY", total, gin.outputs["Base Color"])
        g.links.new(vm("ADD", em.inputs["Color"].links[0].from_socket, lit), em.inputs["Color"])


def quiet_emitters():
    """The things that glow now have real lights: keep them bright to the eye and in the wet road, but out of the light
    sampling, where hundreds of small bright faces give speckle."""
    small = 0
    for mat in bpy.data.materials:
        mat.cycles.emission_sampling = "NONE"
    for ob in bpy.data.objects:
        if ob.type != "MESH":
            continue
        kinds = [next((r[1] for r in SOURCES if fnmatch.fnmatchcase(s.material.name.lower(), r[0])), None) for s in ob.material_slots if s.material]
        if any(kinds) or any(s.material and match(s.material.name, HEADLAMPS + TAILLAMPS) for s in ob.material_slots):
            ob.visible_diffuse = False
            if "globe" in kinds:  # a tiny bright ball: its lamp is mirrored instead, which is sampled properly
                ob.visible_shadow = ob.visible_glossy = False
            small += 1
    return small


def fakes(scene):
    n = 0
    for ob in scene.objects:
        if ob.type != "MESH" or ob.hide_render:
            continue
        names = [ob.name] + [s.material.name for s in ob.material_slots if s.material]
        hide = any(match(x, FAKES) for x in names)
        root = ob.parent
        while root and not match(root.name, VEHICLES + TRAMS):
            root = root.parent
        if not hide and root and match(root.name, VEHICLES) and len(ob.data.polygons) <= 4:
            d = sorted(ob.dimensions)
            hide = d[0] < 0.02 and d[1] > 1.5 and d[2] > 2.5 and all(principled(s.material) is None for s in ob.material_slots if s.material)
        if hide:
            ob.hide_render = True
            n += 1
    return n


def floors():
    for mat in bpy.data.materials:
        p = principled(mat)
        if p and match(mat.name, FLOORS) and not match(mat.name, HEADLAMPS + TAILLAMPS):
            for lk in list(p.inputs["Emission Color"].links):
                mat.node_tree.links.remove(lk)
            p.inputs["Emission Color"].default_value = (0, 0, 0, 1)
            p.inputs["Emission Strength"].default_value = 0.0


def apply(cfg, scene):
    opts = cfg.get("streetLights")
    if opts is False:
        return None
    rig = {**RIG, **(opts or {})}
    f0, f1 = cfg["frame0"], cfg["frame1"]
    here = scene.frame_current
    frames = sorted({f0 + 1, (f0 + f1) // 2, f1 - 1}) if f1 - f0 > 3 else [f0]
    mid = frames[len(frames) // 2]
    scene.frame_set(mid)
    bpy.context.view_layer.update()
    found = sources(scene)
    if not found:
        return None
    eye = Eye(scene, frames)
    if not eye.points or eye.own > 0.3 * eye.n:
        scene.frame_set(here)
        return None
    eye.P, eye.N = np.array(eye.points), np.array(eye.normals)
    scene.frame_set(mid)
    ranked = []
    for s in found:
        k, s["tint"] = split(s["colour"])
        # panels and signs: watts that give the light the radiance of the glowing surface, times the table's power
        s["watts"] = rig["gain"] * s["power"] * (1.0 if s["kind"] == "globe" and s["area"] > 0.12 else 0.08 if s["kind"] == "globe" else k if s["kind"] == "lens" else math.pi * k * max(s["area"], 0.05))
        score = eye.rank(s)
        if score > rig["minimum"]:
            ranked.append((score, len(ranked), s))
    ranked.sort(key=lambda x: (-x[0], x[1]))
    total, sofar, keep = sum(x[0] for x in ranked), 0.0, []
    for x in ranked[:rig["cap"]]:  # the long tail of weak lights costs samples and is not seen
        keep.append(x)
        sofar += x[0]
        if sofar > rig["share"] * total and len(keep) >= 8:
            break
    ranked = [x for x in keep if x[2]["kind"] != "lens" or x[0] > 0.02 * total]
    if not ranked or ranked[0][0] < rig["needed"]:  # e.g. the harbour: the street is there, but far behind the picture
        scene.frame_set(here)
        return None
    kinds = {}
    span = range(f0, f1 + 1)
    hard = 1 - rig["soft"] * 0.8
    for score, _, s in ranked:
        kinds[s["kind"]] = kinds.get(s["kind"], 0) + 1
        at, name = Vector(s["at"]), "light." + s["kind"]
        if s["kind"] == "globe":
            ob = add_light(scene, name, "SPOT", s["watts"] * hard, s["tint"], facing(at, (0, 0, -1)), spot_size=math.radians(168), spot_blend=0.9,
                           shadow_soft_size=0.16, specular_factor=rig["shine"])
        elif s["kind"] == "panel":
            n = Vector(s["normal"])
            wide = float(max(s["size"][0], s["size"][1]))
            ob = add_light(scene, name, "AREA", s["watts"] * hard, s["tint"], facing(at + n * 0.35, n + Vector((0, 0, -0.35))), shape="RECTANGLE",
                           size=max(wide, 0.6), size_y=max(float(s["size"][2]) * 0.8, 0.4))
        else:
            ob = add_light(scene, name, "POINT", s["watts"] * (1.0 if s["kind"] == "lens" else hard), s["tint"], Matrix.Translation(at),
                           shadow_soft_size=0.1 if s["kind"] == "lens" else min(max(float(max(s["size"])) * 0.3, 0.2), 0.9))
        if s["kind"] != "globe":
            ob.visible_glossy = False  # the glowing mesh itself is what the wet road mirrors
        track = strength_track(s["mat"], span)
        if track and max(track) > 0:
            for f, v in zip(span, track):
                ob.data.energy = s["watts"] * v / max(track)
                ob.data.keyframe_insert("energy", frame=f)
    rep = {"found": len(found), "lights": len(ranked), "kinds": kinds, "best": round(ranked[0][0], 3), "last": round(ranked[-1][0], 4)}
    rep["fakes"] = fakes(scene)
    rep["vehicles"] = vehicles(scene, eye, rig)
    for ob in bpy.data.objects:  # signs do not stand in their own light; rain, halos and overlays on the road shut out no sky
        if ob.type == "MESH" and ob.material_slots and all(s.material and principled(s.material) is None for s in ob.material_slots):
            ob.visible_shadow = False
        if ob.type == "MESH" and any(s.material and any(r[1] in ("sign", "lens") and fnmatch.fnmatchcase(s.material.name.lower(), r[0]) for r in SOURCES)
                                     for s in ob.material_slots):
            ob.visible_shadow = False
        if ob.type == "MESH" and ob.name.startswith("puddle_"):  # lies 1 cm over the road, and would shade its whole square
            ob.visible_shadow = False
    rep["sky"] = sky_light(rig)
    if rig["soft"]:
        soft_part([s for _, _, s in ranked if s["kind"] != "lens"], rig["soft"])
    for ob in scene.objects:
        if ob.type == "LIGHT" and ob.data.type == "SUN":
            ob.data.energy *= rig["moon"]
            ob.data.use_shadow = True
            ob.data.angle = math.radians(12)
    # Lamps of places far from this picture (the alley, the pier) light nothing here, but every one of them takes samples.
    rep["far"] = 0
    for ob in scene.objects:
        if ob.type == "LIGHT" and ob.data.type != "SUN" and not ob.name.startswith(("light.", "warm.")):
            d2 = ((eye.P - np.array(ob.matrix_world.translation)) ** 2).sum(axis=1).min()
            if ob.data.energy / (4 * math.pi ** 2 * max(d2, 0.04)) < 0.004:
                ob.hide_render = True
                rep["far"] += 1
    if not rig["real"]:
        for ob in scene.objects:
            if ob.type == "LIGHT" and ob.name.startswith("light."):
                ob.hide_render = True
    rep["emitters"] = quiet_emitters()
    floors()
    scene.cycles.use_light_tree = True
    if rig["clamp"]:
        old = scene.cycles.sample_clamp_indirect
        scene.cycles.sample_clamp_indirect = min(rig["clamp"], old) if old else rig["clamp"]
    scene.frame_set(here)
    return rep
