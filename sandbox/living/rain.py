"""Rain in the Blender render of the living world, driven by the same data as the live view (src/living/actors/weather.js).

setup(scene, cfg) is called once by blender_living.py. Each part is a module with setup(scene, cfg) -> update(frame) or
None; the updates run before every rendered frame, when the camera and everything else already stand where that frame has
them. cfg["rain"] is weather.userData.film from the page (cover map, light on the ground); cfg["weather"]["a"][frame - frame0] is [rain, wetness, windX, windZ].

  rain_fall.py    falling drops and the glow they put round lights
  rain_splash.py  rings and splashes where drops land, beads on umbrellas
  rain_glass.py   wet windows
  wet_ground.py   standing water on the road and what it mirrors (used by rain_splash.py and by wet_road())
"""
import importlib

import bpy
from bpy.app.handlers import persistent

PARTS = ("rain_fall", "rain_splash", "rain_glass")
_updates = []


def weather(cfg, frame):
    a = cfg["weather"]["a"]
    return a[max(0, min(len(a) - 1, frame - cfg["frame0"]))]


def blender_xyz(p):
    """three (x, y up, z) -> Blender (x, -z, y)"""
    return (p[0], -p[2], p[1])


def cover_map(cfg):
    """Height (m) of what keeps the rain off, from cfg["rain"]["cover"] (rain-cover.js coverForExport); 0 = open sky.
    Returns at(x, z) for three coordinates, numbers or arrays; without a map everything is open."""
    import base64

    import numpy as np
    c = (cfg.get("rain") or {}).get("cover")
    if not c:
        return lambda x, z: np.zeros(np.broadcast(x, z).shape)
    h = np.frombuffer(base64.b64decode(c["b64"]), np.uint8).reshape(c["nz"], c["nx"]) * c["step"]

    def at(x, z):
        i = np.floor((np.asarray(x) - c["x0"]) / c["cell"]).astype(int)
        j = np.floor((np.asarray(z) - c["z0"]) / c["cell"]).astype(int)
        inside = (i >= 0) & (j >= 0) & (i < c["nx"]) & (j < c["nz"])
        return np.where(inside, h[np.clip(j, 0, c["nz"] - 1), np.clip(i, 0, c["nx"] - 1)], 0.0)
    return at


def light_material(name, falloff=None, over=False):
    """Additive light with no surface: emission from the 'Col' colour attribute over full transparency.
    falloff(nt, uv_socket) may return a 0..1 socket that shapes it across the quad.
    over: the light is scaled by the attribute's alpha too, and hides that share x over of what is behind it."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out, add = nt.nodes.new("ShaderNodeOutputMaterial"), nt.nodes.new("ShaderNodeAddShader")
    em, tr = nt.nodes.new("ShaderNodeEmission"), nt.nodes.new("ShaderNodeBsdfTransparent")
    col = nt.nodes.new("ShaderNodeAttribute")
    col.attribute_name = "Col"
    nt.links.new(col.outputs["Color"], em.inputs["Color"])
    if falloff:
        uv = nt.nodes.new("ShaderNodeUVMap")
        uv.uv_map = "UVMap"
        nt.links.new(falloff(nt, uv.outputs[0]), em.inputs["Strength"])
    if over:  # the light of the shape, and what is behind it let down by the share it hides
        shape, k = em.inputs["Strength"].links[0].from_socket, nt.nodes.new("ShaderNodeMath")
        k.operation = "MULTIPLY"
        nt.links.new(shape, k.inputs[0])
        nt.links.new(col.outputs["Alpha"], k.inputs[1])
        nt.links.new(k.outputs[0], em.inputs["Strength"])
        left = nt.nodes.new("ShaderNodeMath")
        left.operation = "MULTIPLY_ADD"
        nt.links.new(k.outputs[0], left.inputs[0])
        left.inputs[1].default_value, left.inputs[2].default_value = -over, 1.0
        nt.links.new(left.outputs[0], tr.inputs["Color"])
    nt.links.new(em.outputs[0], add.inputs[0])
    nt.links.new(tr.outputs[0], add.inputs[1])
    nt.links.new(add.outputs[0], out.inputs["Surface"])
    return m


def light_object(scene, name, mat):
    """An empty mesh object that only the camera sees: it must not light or shade the world."""
    ob = bpy.data.objects.new(name, bpy.data.meshes.new(name))
    ob.data.materials.append(mat)
    scene.collection.objects.link(ob)
    for ray in ("diffuse", "glossy", "transmission", "volume_scatter", "shadow"):
        setattr(ob, "visible_" + ray, False)
    return ob


def set_quads(ob, verts, colours):
    """Replace the mesh with n quads. verts (n, 4, 3) in Blender axes, colours (n, 3) linear light, or (n, 4) with cover."""
    import numpy as np
    me, n = ob.data, len(verts)
    me.clear_geometry()
    if not n:
        return
    me.vertices.add(4 * n)
    me.vertices.foreach_set("co", np.asarray(verts, np.float32).ravel())
    me.loops.add(4 * n)
    me.loops.foreach_set("vertex_index", np.arange(4 * n, dtype=np.int32))
    me.polygons.add(n)
    me.polygons.foreach_set("loop_start", np.arange(0, 4 * n, 4, dtype=np.int32))
    uv = me.uv_layers.new(name="UVMap")
    uv.data.foreach_set("uv", np.tile(np.array([0, 0, 1, 0, 1, 1, 0, 1], np.float32), n))
    ca = me.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
    rgba = np.ones((n, 4, 4), np.float32)
    c = np.asarray(colours, np.float32)
    rgba[:, :, :c.shape[1]] = c[:, None, :]
    ca.data.foreach_set("color", rgba.ravel())
    me.update(calc_edges=True)


_dg = None


def world(ob):
    """World matrix of an object at the frame being drawn. ob.matrix_world itself can still be the previous frame's."""
    return (ob.evaluated_get(_dg) if _dg else ob).matrix_world


@persistent
def _on_frame(scene, depsgraph=None):
    global _dg
    if scene.camera is None:  # a cloth simulation in a scene of its own
        return
    _dg = depsgraph
    for u in _updates:
        u(scene.frame_current)


def setup(scene, cfg):
    if not cfg.get("weather"):
        return {"rain": "no weather in the bake"}
    rep = {}
    scene.cycles.transparent_max_bounces = 64  # drops stack up along a view ray
    for name in PARTS:
        try:
            mod = importlib.import_module(name)
        except ModuleNotFoundError as e:
            if e.name != name:
                raise
            continue
        u = mod.setup(scene, cfg)
        rep[name] = True
        if u:
            _updates.append(u)
    bpy.app.handlers.frame_change_post.append(_on_frame)
    return rep
