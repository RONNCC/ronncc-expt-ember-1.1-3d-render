"""Water on window glass: the Blender side of src/living/actors/rain-glass.js (read its header first).

Every node with a "wetGlass" extra is a pane. Three meshes are rebuilt per frame in its local axes:
  beads  a quad per drop, refracted to exactly the ray the lens profile asks for (one bounce, no noise)
  film   a grid over the part of the pane in view. The surface bends rays a little where the film is thick, and adds the
         light the film scatters towards the camera: a sum over the bright surfaces of the world (signs, lamps, windows),
         so the fans belong to those lights and move with camera and tram. Sampling that with 4 paths would be noise.
         The hair-fine threads that carry most of it come from a picture (strandMap), the smooth rest from the grid.
  rays   a few fine lines from each street lamp in view
Only camera rays see the water, and what they meet behind it must look as it does without: see_through_water().
"""
import math

import bpy
import numpy as np
from bpy.app.handlers import persistent
from mathutils import Vector

import rain

BEAD, BAND = 8, 5
STRAND = 6
RAYS = np.array([[0.02, 1], [math.pi + 0.05, 1], [math.pi - 0.13, 0.7], [math.pi + 0.25, 0.5], [-0.19, 0.5], [1.05, 0.35], [math.pi + 0.95, 0.35], [-0.9, 0.25]])
LAMPS, RAY = 6, (0.17, 0.0024)  # length and half width of the longest ray, radians
WATER = 1.33
LENS = 0.42  # bend at the rim of a bead, radians per unit of the profile
SCATTER = 0.5  # share of the light that thick film throws into its fan
SMOOTH, THREAD = 0.75, 0.45  # of that, by the patches as a whole and by their threads
VEIL = (0.014, 0.036, 0.038)  # share of the light on the pane that the condensation passes on; old window glass is green
GLINT = 0.4  # radius of the image of the lights in a bead, in bead radii
HEADROOM = 4.0  # the world paints its signs about as bright as the white of the picture; real ones are far brighter
SPREAD, NARROW = 0.55, 0.014  # radians: how far off the pane a light still counts, half width of the fan near it
RHO = np.linspace(0, 1, 33)
SOURCES = 400  # brightest surface samples per pane and frame
RAYCASTS = 60  # and how many looks at whether they can be seen
REACH = 90.0  # m


def smooth(a, b, x):
    u = np.clip((x - a) / (b - a), 0, 1)
    return u * u * (3 - 2 * u)


def beads_at(b, t, lean, wet):
    """beadAt for all beads: columns x, y, r, tail"""
    x, y, r, tail, slide, period, phase, need = b.T
    u = np.mod(t / period + phase, 1.0)
    s = slide * smooth(0.5, 0.95, u)
    on = slide > 0
    r = np.where(on, r * smooth(0, 0.3, u) * (1 - smooth(0.95, 1, u)), r) * (need <= wet)
    out = np.stack([x + 0.45 * lean * s, y - s, r, np.where(on, np.minimum(s, 0.045), tail)], 1)
    return out[r > 1e-5]


def psi_at(lean, x, y):
    return y - math.tan(lean) * x - 0.04 * np.sin(1.7 * x + 5 * y) - 0.012 * np.sin(4.3 * x - 3 * y + 1)


def fan_at(lean, x, y):
    a, b = np.cos(1.7 * x + 5 * y), np.cos(4.3 * x - 3 * y + 1)
    return np.arctan2(math.tan(lean) + 0.068 * a + 0.0516 * b, 1 - 0.2 * a + 0.036 * b)


def veil_at(h, x, y):
    return (1 - smooth(0.05, 0.8, y / h + 0.5)) * (0.85 + 0.15 * np.sin(2.3 * x + 4 * y) * np.sin(5.1 * x - 7 * y))


def strand_map(strands, w, h):
    """strandMap: (picture, period)"""
    period = 1.25 * h + 0.1
    nx, ny = min(1024, round(w * 40)), min(2048, round(period * 1250))
    out = np.zeros((ny, nx), np.float32)
    x = ((np.arange(nx) + 0.5) / nx - 0.5) * w
    for psi, x0, ln, wid, amt, slope in strands:
        k = np.flatnonzero(np.abs(x - x0) <= 2 * ln)
        dx = x[k] - x0
        mid = psi + slope * dx
        for d in range(-math.ceil(2.5 * wid / period * ny), math.ceil(2.5 * wid / period * ny) + 1):
            j = np.floor(mid / period * ny).astype(int) + d
            out[j % ny, k] += amt * np.exp(-(dx / ln) ** 2 - (((j + 0.5) / ny * period - mid) / wid) ** 2)
    return np.minimum(1, out), period


def film_at(bands, lean, x, y):
    f, c, s = np.full_like(x, 0.02), math.cos(lean), math.sin(lean)
    for bx, by, hl, hh, amt in bands:
        dx, dy = x - bx, y - by
        f += amt * np.exp(-((dx * c + dy * s) / hl) ** 2 - ((dy * c - dx * s) / hh) ** 2)
    return np.minimum(1.0, f)


# ---------------------------------------------------------------------------------- materials

def see_through_water():
    """Unlit materials and the sky show themselves to camera rays only; a ray bent by the water is still the camera's."""
    trees = [m.node_tree for m in bpy.data.materials if m.use_nodes] + [w.node_tree for w in bpy.data.worlds if w.use_nodes]
    for nt in trees + list(bpy.data.node_groups):
        for n in [n for n in nt.nodes if n.bl_idname == "ShaderNodeLightPath"]:
            to = [lk.to_socket for lk in n.outputs["Is Camera Ray"].links]
            if not to:
                continue
            m = nt.nodes.new("ShaderNodeMath")
            m.operation = "MAXIMUM"
            nt.links.new(n.outputs["Is Camera Ray"], m.inputs[0])
            nt.links.new(n.outputs["Is Transmission Ray"], m.inputs[1])
            for s in to:
                nt.links.new(m.outputs[0], s)
    for ob in bpy.data.objects:  # the falling rain and its glow (rain.light_object)
        if ob.type == "MESH" and ob.visible_camera and not ob.visible_diffuse:
            ob.visible_transmission = True


class Nodes:
    def __init__(self, name):
        self.mat = bpy.data.materials.new(name)
        self.mat.use_nodes = True
        self.nt = self.mat.node_tree
        self.nt.nodes.clear()

    def new(self, kind, *ins, op=None, out=0, **props):
        n = self.nt.nodes.new("ShaderNode" + kind)
        if op:
            n.operation = op
        for k, v in props.items():
            setattr(n, k, v)
        for i, v in enumerate(ins):
            if isinstance(v, bpy.types.NodeSocket):
                self.nt.links.new(v, n.inputs[i])
            elif v is not None:
                n.inputs[i].default_value = v
        return n.outputs[out]

    def m(self, op, *ins):
        return self.new("Math", *ins, op=op)

    def v(self, op, *ins):
        return self.new("VectorMath", *ins, op=op, out="Value" if op in ("LENGTH", "DOT_PRODUCT") else "Vector")

    def scale(self, a, k):
        n = self.nt.nodes.new("ShaderNodeVectorMath")
        n.operation = "SCALE"
        self.nt.links.new(a, n.inputs[0])
        if isinstance(k, bpy.types.NodeSocket):
            self.nt.links.new(k, n.inputs["Scale"])
        else:
            n.inputs["Scale"].default_value = k
        return n.outputs[0]

    def uv(self, name="UVMap"):
        return self.new("UVMap", uv_map=name)

    def attr(self, name, out="Fac"):
        return self.new("Attribute", attribute_name=name, out=out)

    def bent(self, bx, by, colour, rough=0.0):
        """Refraction that sends the view ray d to normalize(d + bx * pane x + by * pane y), whatever the angle:
        the normal that does it for water is along d - 1.33 d'."""
        off = self.new("CombineXYZ", bx, 0.0, by)
        off = self.new("VectorTransform", off, vector_type="VECTOR", convert_from="OBJECT", convert_to="WORLD")
        d = self.scale(self.new("NewGeometry", out="Incoming"), -1.0)
        to = self.v("NORMALIZE", self.v("ADD", d, off))
        n = self.v("NORMALIZE", self.v("SUBTRACT", d, self.scale(to, WATER)))
        back = self.new("NewGeometry", out="Backfacing")
        ior = self.m("ADD", self.m("MULTIPLY", back, 1 / WATER - WATER), WATER)
        b = self.nt.nodes.new("ShaderNodeBsdfRefraction")
        for sock, val in (("Color", colour), ("Roughness", rough), ("IOR", ior), ("Normal", n)):
            if isinstance(val, bpy.types.NodeSocket):
                self.nt.links.new(val, b.inputs[sock])
            else:
                b.inputs[sock].default_value = val
        return b.outputs[0]

    def surface(self, shader):
        self.nt.links.new(shader, self.new_out().inputs["Surface"])
        return self.mat

    def new_out(self):
        return self.nt.nodes.new("ShaderNodeOutputMaterial")


def bead_material():
    """UV is the place in bead radii: the drop is the unit disc at 0, its run goes up to y = tail (attribute).
    Glint: colour of the lights in the drop, at (gx, gy)."""
    N = Nodes("wetGlass.beads")
    sep = N.nt.nodes.new("ShaderNodeSeparateXYZ")
    N.nt.links.new(N.uv(), sep.inputs[0])
    x, y, tail = sep.outputs[0], sep.outputs[1], N.attr("tail")
    rho = N.m("SQRT", N.m("ADD", N.m("MULTIPLY", x, x), N.m("MULTIPLY", y, y)))
    drop = N.m("LESS_THAN", rho, 1.0)
    up = N.m("DIVIDE", y, N.m("MAXIMUM", tail, 0.001))
    half = N.m("MULTIPLY", N.m("ADD", 0.2, N.m("MULTIPLY", 0.7, N.m("POWER", math.exp(-1), N.m("MAXIMUM", y, 0.0)))),
               N.m("SUBTRACT", 1.0, N.m("MULTIPLY", up, 0.4)))  # a drop that hangs is drawn out into its run
    run = N.m("MULTIPLY", N.m("MULTIPLY", N.m("GREATER_THAN", y, 0.0), N.m("LESS_THAN", up, 1.0)),
              N.m("MULTIPLY", N.m("LESS_THAN", N.m("ABSOLUTE", x), half), N.m("GREATER_THAN", tail, 1.0)))
    prof = N.m("MULTIPLY", N.m("ADD", 1.0, N.m("MULTIPLY", 0.6, N.m("MULTIPLY", rho, rho))), -LENS)
    bx = N.new("Mix", drop, None, N.m("MULTIPLY", N.m("DIVIDE", x, half), -0.9 * LENS), N.m("MULTIPLY", x, prof))
    by = N.m("MULTIPLY", N.m("MULTIPLY", y, prof), drop)
    rim = N.new("MapRange", rho, 0.75, 1.0, 2.2, 0.6)  # steep water reflects instead of passing the light on
    pass_ = N.new("Mix", drop, None, 2.0, rim)
    tr = N.new("BsdfTransparent")
    gx, gy = N.m("SUBTRACT", x, N.attr("gx")), N.m("SUBTRACT", y, N.attr("gy"))
    spot = N.m("POWER", math.exp(-1 / GLINT ** 2), N.m("ADD", N.m("MULTIPLY", gx, gx), N.m("MULTIPLY", gy, gy)))
    water = N.new("AddShader", N.bent(bx, by, N.new("CombineColor", pass_, pass_, pass_)), N.new("Emission", N.attr("Glint", "Color"), N.new("Mix", drop, None, 0.25, spot)))  # a run draws the same lights out to a line
    return N.surface(N.new("MixShader", N.m("MAXIMUM", drop, N.m("MULTIPLY", run, N.m("SUBTRACT", 1.0, N.m("MULTIPLY", up, 0.8)))), tr, water))


def film_material(strands):
    N = Nodes("wetGlass.film")
    film = N.attr("film")
    uv = N.uv()  # metres on the pane
    def ripple(offset):
        mp = N.v("MULTIPLY_ADD", uv, (24.0, 60.0, 1.0), offset)
        n = N.nt.nodes.new("ShaderNodeTexNoise")
        n.noise_dimensions = "2D"
        n.inputs["Scale"].default_value = 1.0
        n.inputs["Detail"].default_value = 1.0
        N.nt.links.new(mp, n.inputs["Vector"])
        return N.m("MULTIPLY", N.m("SUBTRACT", n.outputs["Fac"], 0.5), N.m("MULTIPLY", film, 0.0018))
    bent = N.bent(ripple((0.0, 0.0, 0.0)), ripple((7.3, 2.1, 0.0)), (1, 1, 1, 1), N.m("MULTIPLY", film, 0.008))
    ny, nx = strands.shape
    img = bpy.data.images.new("wetGlass.strands", nx, ny, float_buffer=True, is_data=True)
    img.pixels.foreach_set(np.repeat(strands[:, :, None], 4, 2).astype(np.float32).ravel())
    tex = N.nt.nodes.new("ShaderNodeTexImage")
    tex.image, tex.extension = img, "REPEAT"
    N.nt.links.new(N.uv("strands"), tex.inputs[0])
    share = N.m("ADD", N.m("MULTIPLY", N.m("MAXIMUM", N.m("SUBTRACT", film, 0.03), 0.0), SMOOTH), N.m("MULTIPLY", N.m("MULTIPLY", tex.outputs[0], N.attr("wet")), THREAD))
    fan, veil = N.new("Emission", N.attr("Col", "Color"), share), N.new("Emission", N.attr("Veil", "Color"), 1.0)
    return N.surface(N.new("AddShader", bent, N.new("AddShader", fan, veil)))


def ray_material():
    """UV: 0..1 along the ray, -1..1 across"""
    def shape(nt, uv):
        sep = nt.nodes.new("ShaderNodeSeparateXYZ")
        nt.links.new(uv, sep.inputs[0])
        def m(op, a, b):
            n = nt.nodes.new("ShaderNodeMath")
            n.operation = op
            for k, v in enumerate((a, b)):
                if isinstance(v, bpy.types.NodeSocket):
                    nt.links.new(v, n.inputs[k])
                else:
                    n.inputs[k].default_value = v
            return n.outputs[0]
        return m("MULTIPLY", m("POWER", m("SUBTRACT", 1.0, sep.outputs[0]), 2.0), m("POWER", math.exp(-6.0), m("MULTIPLY", sep.outputs[1], sep.outputs[1])))
    return rain.light_material("wetGlass.rays", shape)


# ---------------------------------------------------------------------------------- the lights of the world

def upstream_image(sock):
    todo = [lk.from_node for lk in sock.links]
    while todo:
        n = todo.pop()
        if n.bl_idname == "ShaderNodeTexImage" and n.image:
            return n.image
        todo += [lk.from_node for s in n.inputs for lk in s.links]
    return None


_small = {}


def small_image(img):
    """Linear rgb of an image, averaged down to about 64 px"""
    if img.name not in _small:
        w, h = img.size
        px = np.empty(w * h * 4, np.float32)
        img.pixels.foreach_get(px)
        px = px.reshape(h, w, 4)[:, :, :3]
        k = max(1, max(w, h) // 64)
        if img.colorspace_settings.name == "sRGB":
            px = np.where(px <= 0.04045, px / 12.92, ((px + 0.055) / 1.055) ** 2.4)
        hh, ww = max(1, h // k), max(1, w // k)
        _small[img.name] = px[:hh * k, :ww * k].reshape(hh, min(k, h), ww, min(k, w), 3).mean((1, 3)) if min(w, h) >= k else px.mean((0, 1), keepdims=True)
    return _small[img.name]


def emission(mat):
    """(linear colour x strength, image or None) of a material that shines on its own, else None"""
    if not mat or not mat.use_nodes or mat.surface_render_method == "BLENDED":  # tints and glow cards are not lamps
        return None
    for n in mat.node_tree.nodes:
        if n.bl_idname == "ShaderNodeBsdfPrincipled":
            col, st = n.inputs["Emission Color"], n.inputs["Emission Strength"].default_value
        elif n.bl_idname == "ShaderNodeEmission" and not n.inputs["Strength"].links and not any(
                lk.from_node.bl_idname == "ShaderNodeGroup" for lk in n.inputs["Color"].links):
            col, st = n.inputs["Color"], n.inputs["Strength"].default_value
        else:
            continue
        img = upstream_image(col)
        c = np.array([1.0, 1.0, 1.0] if col.links else col.default_value[:3]) * st
        if c.max() > 0.25:
            return c, img
    return None


def surface_samples(me, mats):
    """Points spread over the shining faces of a mesh, about one per 0.05 m2: local position, normal, colour, area"""
    P, Nn, C, A = [], [], [], []
    me.calc_loop_triangles()
    n = len(me.loop_triangles)
    if not n or n > 200000:
        return None
    vi, li, mi = np.empty(n * 3, np.int32), np.empty(n * 3, np.int32), np.empty(n, np.int32)
    me.loop_triangles.foreach_get("vertices", vi)
    me.loop_triangles.foreach_get("loops", li)
    me.loop_triangles.foreach_get("material_index", mi)
    co = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get("co", co)
    co = co.reshape(-1, 3)
    uvs = None
    if me.uv_layers:
        uvs = np.empty(len(me.loops) * 2, np.float32)
        me.uv_layers[0].data.foreach_get("uv", uvs)
        uvs = uvs.reshape(-1, 2)
    for k, e in enumerate(mats):
        if not e:
            continue
        sel = mi == k
        tri, loops = co[vi.reshape(-1, 3)[sel]], li.reshape(-1, 3)[sel]
        if not len(tri):
            continue
        nor = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
        area = np.linalg.norm(nor, axis=1) / 2
        keep = area > 1e-8
        tri, loops, nor, area = tri[keep], loops[keep], nor[keep], area[keep]
        cnt = np.clip(np.ceil(area / 0.05), 1, 400).astype(int)
        i = np.repeat(np.arange(len(tri)), cnt)
        j = np.arange(len(i)) - np.repeat(np.cumsum(cnt) - cnt, cnt) + 0.5
        u, v = np.mod(j * 0.7548776662, 1), np.mod(j * 0.5698402910, 1)
        u, v = np.where(u + v > 1, 1 - u, u), np.where(u + v > 1, 1 - v, v)
        w = np.stack([1 - u - v, u, v], 1)[:, :, None]
        one = cnt[i] == 1
        w[one] = 1 / 3
        c = np.tile(e[0], (len(i), 1))
        if e[1] is not None and uvs is not None:
            im = small_image(e[1])
            q = np.mod((uvs[loops[i]] * w).sum(1), 1)
            c = c * im[(q[:, 1] * im.shape[0]).astype(int) % im.shape[0], (q[:, 0] * im.shape[1]).astype(int) % im.shape[1]]
        P.append((tri[i] * w).sum(1)); Nn.append(nor[i] / (2 * area[i, None])); C.append(c); A.append(area[i] / cnt[i])
    return [np.concatenate(a) for a in (P, Nn, C, A)] if P else None


class Lights:
    def __init__(self):
        self.mesh, self.mat, self.still = {}, {}, {}

    def samples(self, ob):
        """surface_samples of the object's mesh, or None"""
        key = ob.data.name
        if key not in self.mesh:
            mats = []
            for s in ob.material_slots:
                nm = s.material.name if s.material else ""
                if nm not in self.mat:
                    self.mat[nm] = emission(s.material)
                mats.append(self.mat[nm])
            self.mesh[key] = surface_samples(ob.data, mats) if any(mats) else None
        return self.mesh[key]

    def world(self, ob, mw):
        """An object as it stands: (its shining samples or None: position, normal, colour x area, 1 if it shines both ways;
        its box if it stops light)."""
        smp, m = self.samples(ob), np.array(mw)
        box = np.array(ob.bound_box) @ m[:3, :3].T + m[:3, 3]
        box = np.concatenate([box.min(0), box.max(0)]) if solid(ob) else None
        if smp is None:
            return None, box
        n = smp[1] @ np.linalg.inv(m[:3, :3] + np.eye(3) * 1e-12)
        n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12
        two = any(s.material and not s.material.use_backface_culling for s in ob.material_slots)
        area = smp[3] * abs(np.linalg.det(m[:3, :3])) ** (2 / 3)
        top = smp[2].max(1, keepdims=True)
        deep = smp[2] - 0.75 * smp[2].min(1, keepdims=True)  # a sign's own colour: the picture shows it burnt towards white
        deep *= top / (deep.max(1, keepdims=True) + 1e-9)
        return np.concatenate([smp[0] @ m[:3, :3].T + m[:3, 3], n, deep * area[:, None], np.full((len(n), 1), float(two))], 1).astype(np.float32), box

    def at(self, dg, eye):
        """Every shining surface sample within reach that faces the eye: position, colour x solid angle.
        Notes the boxes of all that stops light, for clear()."""
        out, self.boxes, self.what = [], [], []
        for inst in dg.object_instances:
            ob = inst.object
            if ob.type != "MESH" or not ob.visible_diffuse or not len(ob.data.polygons):
                continue
            mw = inst.matrix_world
            key = (ob.name, tuple(inst.persistent_id) if inst.is_instance else 0)
            old = self.still.get(key)
            if not old or old[0] != mw or old[1] != ob.data.name:  # nearly everything stands still
                old = self.still[key] = (mw.copy(), ob.data.name, *self.world(ob, mw))
            if old[2] is not None:
                out.append(old[2])
            if old[3] is not None:
                self.boxes.append(old[3])
                self.what.append((ob.name, old[0]))
        if not out:
            return np.empty((0, 6))
        a = np.concatenate(out)
        to = np.asarray(eye, np.float32) - a[:, :3]
        d2 = (to ** 2).sum(1)
        k = (d2 < REACH ** 2) & (d2 > 0.2)
        a, to, d2 = a[k], to[k], d2[k]
        cos = (a[:, 3:6] * to).sum(1) / np.sqrt(d2)
        cos = np.where(a[:, 9] > 0, np.abs(cos), cos)
        k = cos > 0.02
        return np.concatenate([a[k, :3], a[k, 6:9] * (cos[k] / d2[k])[:, None]], 1).astype(float)


    def clear(self, dg, a, b, short=0.04):
        """Which of the segments a -> b meet nothing solid, up to `short` m before b. (scene.ray_cast walks through every
        object of the street for each ray; this one asks only those whose box the ray meets.)"""
        d = b - a
        far = np.linalg.norm(d, axis=1)
        d = d / far[:, None]
        d[np.abs(d) < 1e-9] = 1e-9
        box = np.array(self.boxes)
        t0, t1 = (box[None, :, :3] - a[:, None]) / d[:, None], (box[None, :, 3:] - a[:, None]) / d[:, None]
        t0, t1 = np.minimum(t0, t1).max(2), np.maximum(t0, t1).min(2)
        meet = (t1 >= np.maximum(t0, 0)) & (t0 < (far - short)[:, None])
        ok = np.ones(len(a), bool)
        for i in np.flatnonzero(meet.any(1)):
            for k in np.flatnonzero(meet[i])[np.argsort(t0[i, meet[i]])]:
                name, mw = self.what[k]
                inv = mw.inverted_safe()
                p, q = inv @ Vector(a[i]), inv @ Vector(b[i] - d[i] * short)
                if (q - p).length > 0 and bpy.data.objects[name].evaluated_get(dg).ray_cast(p, q - p, distance=(q - p).length)[0]:
                    ok[i] = False
                    break
        return ok


def solid(ob):
    return not ob.name.startswith("wetGlass") and not any(s.material and s.material.surface_render_method == "BLENDED" for s in ob.material_slots)


# ---------------------------------------------------------------------------------- per frame

def fill(ob, verts, quads, uv, attrs, uv2=None):
    me = ob.data
    me.clear_geometry()
    if not len(quads):
        return
    n = len(quads)
    me.vertices.add(len(verts))
    me.vertices.foreach_set("co", np.asarray(verts, np.float32).ravel())
    me.loops.add(4 * n)
    me.loops.foreach_set("vertex_index", np.asarray(quads, np.int32).ravel())
    me.polygons.add(n)
    me.polygons.foreach_set("loop_start", np.arange(0, 4 * n, 4, dtype=np.int32))
    me.uv_layers.new(name="UVMap").data.foreach_set("uv", np.asarray(uv, np.float32)[np.asarray(quads).ravel()].ravel())
    if uv2 is not None:
        me.uv_layers.new(name="strands").data.foreach_set("uv", np.asarray(uv2, np.float32)[np.asarray(quads).ravel()].ravel())
    for name, a in attrs.items():
        if a.ndim == 1:
            me.attributes.new(name, "FLOAT", "POINT").data.foreach_set("value", a.astype(np.float32))
        else:
            me.color_attributes.new(name, "FLOAT_COLOR", "POINT").data.foreach_set("color", np.c_[a, np.ones(len(a))].astype(np.float32).ravel())
    me.update(calc_edges=True)


def glints(P, dist, s, c):
    """The lights a drop at P gathers beyond what the painted world gives: (colour, place in the drop). s, c: draw_film's lights"""
    col, at = np.zeros((len(P), 3)), np.zeros((len(P), 2))
    if len(s) and len(P):
        a = (s[None] - P[:, None]) / dist
        ang = np.hypot(a[..., 0], a[..., 1])
        rho = np.interp(ang, LENS * (RHO + 0.6 * RHO ** 3), RHO)  # where the lens profile bends by that much
        k = np.exp(-(ang / 0.6) ** 4)
        col = (HEADROOM - 1) * k @ c / (LENS * GLINT) ** 2 / math.pi
        k = (k * c.sum(1)) ** 2 + 1e-12  # the strongest sign wins
        at = -((a / (ang[..., None] + 1e-9) * rho[..., None]) * k[..., None]).sum(1) / k.sum(1)[:, None]
    return col / (1 + 1.7 * col.max(1, keepdims=True)), at


def draw_beads(ob, rows, lean, side, dist, lights):
    n = len(rows)
    x, y, r, tail = rows.T
    top = 1.1 + tail / np.maximum(r, 1e-6)
    q = np.empty((n, 4, 2))
    q[:, :, 0] = (-1.1, 1.1, 1.1, -1.1)
    q[:, :2, 1] = -1.1
    q[:, 2:, 1] = top[:, None]
    px = x[:, None] + (q[:, :, 0] - 0.45 * lean * np.maximum(0, q[:, :, 1])) * r[:, None]
    py = y[:, None] + q[:, :, 1] * r[:, None]
    v = np.stack([px, np.full_like(px, -0.0015 * side), py], 2)
    col, at = glints(rows[:, :2], dist, *lights)
    fill(ob, v.reshape(-1, 3), np.arange(4 * n).reshape(-1, 4), q.reshape(-1, 2),
         {"tail": np.repeat(tail / np.maximum(r, 1e-6), 4), "Glint": np.repeat(col, 4, 0), "gx": np.repeat(at[:, 0], 4), "gy": np.repeat(at[:, 1], 4)})


def fade(a):
    """How the fan dies out with the angle from its light: most of it close by, a faint rest far out"""
    return 0.55 * np.exp(-a / 0.07) + 0.26 * np.exp(-a / 0.32)


def glare(P, fan, eye, S, col):
    """Light that film at P (pane x, y) would send to the eye from sources seen at S: a fan along `fan`, thin near the source.
    eye is the distance from the pane, so lengths on the pane over it are angles, near enough."""
    out = np.zeros((len(P), 3), np.float32)
    P, S, col = (np.asarray(v, np.float32) for v in (P, S, col))
    ca, sa = np.cos(fan)[:, None].astype(np.float32), np.sin(fan)[:, None].astype(np.float32)
    for k in range(0, len(S), 64):
        dx, dy = (S[None, k:k + 64, 0] - P[:, :1]) / eye, (S[None, k:k + 64, 1] - P[:, 1:]) / eye
        a, b = np.abs(dx * ca + dy * sa), dy * ca - dx * sa
        w = NARROW + 0.05 * a
        out += (np.exp(-(b / w) ** 2) / (w * 1.77) * fade(a) * 5.0) @ col[k:k + 64]
    return SCATTER * HEADROOM * out


def draw_rays(ob, M, pane, dg, eye, wet, lights, lamps):
    """lamps: world position and light of the street lamps"""
    ob.data.clear_geometry()
    if not len(lamps):
        return
    Mi = np.array(M.inverted())
    d2 = ((lamps[:, :3] - np.array(M @ Vector((eye[0], -eye[2], eye[1])))) ** 2).sum(1)
    pick = np.argsort(d2)[:LAMPS]
    L, d2 = lamps[pick], d2[pick]
    q = L[:, :3] @ Mi[:3, :3].T + Mi[:3, 3]
    z = -q[:, 1]
    f = eye[2] / np.where(z == eye[2], 1e9, eye[2] - z)
    c = np.stack([eye[0] + (q[:, 0] - eye[0]) * f, eye[1] + (q[:, 2] - eye[1]) * f], 1)
    on = (z * eye[2] < 0) & (np.abs(c[:, 0]) < pane["w"] / 2) & (np.abs(c[:, 1]) < pane["h"] / 2)
    if on.any():
        side = math.copysign(0.12, eye[2])
        Mw = np.array(M)
        a = np.stack([c[on, 0], np.full(on.sum(), side), c[on, 1]], 1) @ Mw[:3, :3].T + Mw[:3, 3]
        on[on] = lights.clear(dg, a, L[on, :3], 0.6)  # the ray ends short of the lamp's own globe
    if not on.any():
        return
    n, m = int(on.sum()), len(RAYS)
    c, e = np.repeat(c[on], m, 0), np.repeat(L[on, 3:] * (6 / (d2[on] + 60))[:, None], m, 0)
    ang, amt = pane["lean"] + np.tile(RAYS[:, 0], n), np.tile(RAYS[:, 1], n)
    amt = amt * (0.35 + 0.65 * np.sin(11 * c[:, 0] + 7 * c[:, 1] + 2.4 * np.tile(np.arange(m), n)) ** 2)
    u, v = np.stack([np.cos(ang), np.sin(ang)], 1), np.stack([-np.sin(ang), np.cos(ang)], 1)
    dist = abs(eye[2])
    ln, hw = dist * RAY[0] * np.sqrt(amt), dist * RAY[1]
    uv = np.array([[0, -1], [1, -1], [1, 1], [0, 1]], float)
    p = c[:, None] + u[:, None] * (ln[:, None] * uv[:, 0])[:, :, None] + v[:, None] * (hw * uv[:, 1])[None, :, None]
    fill(ob, np.stack([p[:, :, 0], np.full(p.shape[:2], -math.copysign(0.0008, eye[2])), p[:, :, 1]], 2).reshape(-1, 3), np.arange(4 * n * m).reshape(-1, 4),
         np.tile(uv, (n * m, 1)), {"Col": np.repeat(e * (amt * wet)[:, None], 4, 0)})


def draw_film(ob, M, pane, scene, dg, cam, eye, wet, lights, sky):
    """eye: camera in pane axes (x, y, z) with z the distance. Returns the lights used: where on the pane, colour."""
    w, h, lean = pane["w"], pane["h"], pane["lean"]
    none = np.zeros((0, 2)), np.zeros((0, 3))
    fr = [Vector(c) for c in cam.data.view_frame(scene=scene)]
    rays = [M.inverted().to_3x3() @ (cam.matrix_world.to_3x3() @ c) for c in fr]
    # corners of the view on the pane; a corner ray that runs away from the pane reaches to its end
    dist = abs(eye[2])
    lo, hi, hits = [w / 2, h / 2], [-w / 2, -h / 2], 0
    for r in rays:
        d = (r.x, r.z, -r.y)
        toward = -d[2] * eye[2]
        hits += toward > 1e-6
        if toward <= 1e-6:
            pts = [(math.copysign(w, d[0]), math.copysign(h, d[1]))]
        else:
            s = eye[2] ** 2 / toward
            pts = [(eye[0] + d[0] * s, eye[1] + d[1] * s)]
        for p in pts:
            for i in (0, 1):
                lo[i], hi[i] = min(lo[i], p[i]), max(hi[i], p[i])
    lo = [max(lo[0], -w / 2), max(lo[1], -h / 2)]
    hi = [min(hi[0], w / 2), min(hi[1], h / 2)]
    if not hits or lo[0] >= hi[0] or lo[1] >= hi[1]:
        ob.data.clear_geometry()
        return none
    step = min(0.1, max(0.007, dist * 0.013))
    nx, ny = max(2, math.ceil((hi[0] - lo[0]) / step) + 1), max(2, math.ceil((hi[1] - lo[1]) / step) + 1)
    gx, gy = np.meshgrid(np.linspace(lo[0], hi[0], nx), np.linspace(lo[1], hi[1], ny))
    P = np.stack([gx.ravel(), gy.ravel()], 1)
    film = film_at(pane["bands"], lean, P[:, 0], P[:, 1]) * wet
    e = np.array(cam.matrix_world.translation)
    S = lights.at(dg, e)
    col, air = np.zeros((len(P), 3)), np.tile(sky, (len(P), 1))
    used = none
    if len(S):
        Mi = np.array(M.inverted())
        q = S[:, :3] @ Mi[:3, :3].T + Mi[:3, 3]  # Blender local (x, -z, y)
        z = -q[:, 1]
        beyond = z * eye[2] < 0
        S, q, z = S[beyond], q[beyond], z[beyond]
        f = eye[2] / (eye[2] - z)
        s = np.stack([eye[0] + (q[:, 0] - eye[0]) * f, eye[1] + (q[:, 2] - eye[1]) * f], 1)
        out = np.maximum(0, np.maximum(np.abs(s[:, 0]) - w / 2, np.abs(s[:, 1]) - h / 2)) / dist  # far outside the pane: weak
        weight = S[:, 3:].sum(1) / (1 + (out / SPREAD) ** 2) ** 1.5
        top = np.argsort(-weight)[:SOURCES]
        S, s = S[top], s[top]
        # one look per half cubic metre of sign: a ray through the whole street costs milliseconds
        _, first, cell = np.unique(np.floor(S[:, :3] * (1, 1, 1 / 1.5) / 0.8).astype(int), axis=0, return_index=True, return_inverse=True)
        cell = cell.ravel()
        share = np.bincount(cell, S[:, 3:].sum(1))
        ask = np.argsort(-share)[:RAYCASTS]
        start = np.clip(s[first[ask]], (-w / 2, -h / 2), (w / 2, h / 2))
        side = -math.copysign(0.12, eye[2])
        Mw = np.array(M)
        a = np.stack([start[:, 0], np.full(len(ask), -side), start[:, 1]], 1) @ Mw[:3, :3].T + Mw[:3, 3]
        seen = np.zeros(len(share), bool)
        seen[ask] = lights.clear(dg, a, S[first[ask], :3])
        ok = seen[cell]
        if ok.any():
            used = s, c = s[ok], S[ok, 3:]
            col = glare(P, fan_at(lean, P[:, 0], P[:, 1]), dist, s, c)
            near = ((P[:, None, 0] - s[None, :, 0]) ** 2 + (P[:, None, 1] - s[None, :, 1]) ** 2) / (0.35 * dist) ** 2
            air = air + 3.0 * HEADROOM * (1 / (1 + near)) @ c
    i = np.arange(nx * ny).reshape(ny, nx)
    quads = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
    fill(ob, np.stack([P[:, 0], np.zeros(len(P)), P[:, 1]], 1), quads, P,
         {"film": film, "wet": np.full(len(P), wet), "Col": col, "Veil": veil_at(h, P[:, 0], P[:, 1])[:, None] * wet * VEIL * air},
         np.stack([P[:, 0] / w + 0.5, psi_at(lean, P[:, 0], P[:, 1]) / pane["period"]], 1))
    return used


def setup(scene, cfg):
    panes = []
    mats = None
    film = cfg.get("rain") or {}
    lamps = np.array((film.get("glass") or {}).get("lamps") or [], float).reshape(-1, 6)
    lamps = np.concatenate([lamps[:, [0]], -lamps[:, [2]], lamps[:, [1]], lamps[:, 3:]], 1)
    sky = np.array((film.get("splash") or {}).get("ambient") or [0.32, 0.36, 0.37], float)
    for em in [o for o in bpy.data.objects if o.get("wetGlass")]:
        g = em["wetGlass"].to_dict()
        mats = mats or (bead_material(), ray_material())
        strands, g["period"] = strand_map(np.array(g["strands"], float).reshape(-1, STRAND), g["w"], g["h"])
        obs = []
        for m, nm in zip((mats[0], film_material(strands), mats[1]), ("beads", "film", "rays")):
            ob = bpy.data.objects.new("wetGlass." + nm, bpy.data.meshes.new("wetGlass." + nm))
            ob.data.materials.append(m)
            scene.collection.objects.link(ob)
            ob.parent = em
            for ray in ("diffuse", "glossy", "transmission", "volume_scatter", "shadow"):
                setattr(ob, "visible_" + ray, False)
            obs.append(ob)
        g["beads"] = np.array(g["beads"], float).reshape(-1, BEAD)
        g["bands"] = np.array(g["bands"], float).reshape(-1, BAND)
        panes.append((g, *obs))
    if not panes:
        return None
    see_through_water()
    lights, drawn = Lights(), [None]

    @persistent
    def after(sc, dg=None):  # after the frame change: camera and pane are where they belong
        dg = dg or bpy.context.evaluated_depsgraph_get()
        f = sc.frame_current
        wet = rain.weather(cfg, f)[1]
        cam = sc.camera.evaluated_get(dg)
        now = (f, cam.matrix_world.copy(), [p[1].evaluated_get(dg).matrix_world.copy() for p in panes])
        if now == drawn[0]:  # a render sets the same frame again
            return
        drawn[0] = now
        for g, beads, film, rays in panes:
            mw = beads.evaluated_get(dg).matrix_world.copy()
            e = mw.inverted() @ cam.matrix_world.translation
            eye = (e.x, e.z, -e.y)
            side = math.copysign(1.0, eye[2])
            seen = draw_film(film, mw, g, sc, dg, cam, eye, wet, lights, sky)
            draw_beads(beads, beads_at(g["beads"], f / cfg["fps"], g["lean"], wet), g["lean"], side, abs(eye[2]), seen)
            n = len(seen[0])
            if n:
                draw_rays(rays, mw, g, dg, eye, wet, lights, lamps)
            else:
                rays.data.clear_geometry()
            print("WETGLASS f%d eye %.2f %.2f %.2f lights %d verts %d" % (f, *eye, n, len(film.data.vertices)), flush=True)

    bpy.app.handlers.frame_change_post.append(after)
    return None
