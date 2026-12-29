"""The harbour's sea for the Blender render: the exported flat grid of "harbour.water" is replaced by a surface
displaced by Blender's Ocean modifier (a light wind sea, seeded, its time set from the frame number: nothing is baked or
cached), and the ferry's wake is foam on that surface, worked out in the material from where she is and which way she
heads. The browser keeps its own water and wake planes."""

import math

import bpy

X0, X1, Y0, Y1 = -760.0, 760.0, 34.0, 442.0   # harbour.js water, in Blender axes (x, -z)
TILE, RES = 89.0, 16                          # metres per ocean tile; the FFT is RES * RES points a side
PACE = 1.8                                    # these short waves run faster than the modifier's own clock
CALM = 130.0                                  # the lee of the sea wall: full waves would wash over the pier decks


def _steps(a, b, step):
    out = [a]
    while out[-1] < b - 1e-6:
        out.append(min(b, out[-1] + step(out[-1])))
    return out


def surface(ob):
    """Swap the mesh: fine where the lookout sees it close (cells about a pixel wide), coarse far off and aside."""
    old = ob.data
    co, uvs = old.vertices, old.uv_layers.active
    fit = None
    if uvs:  # the ripple normal map keeps its place: the old mapping is linear in x and y
        at = {l.vertex_index: tuple(uvs.data[i].uv) for i, l in enumerate(old.loops)}
        a = min(at, key=lambda i: (co[i].co.x, co[i].co.y))
        bx = max(at, key=lambda i: (co[i].co.x, -co[i].co.y))
        by = max(at, key=lambda i: (co[i].co.y, -co[i].co.x))
        fit = (at[a], co[a].co.x, (at[bx][0] - at[a][0]) / (co[bx].co.x - co[a].co.x),
               co[a].co.y, (at[by][1] - at[a][1]) / (co[by].co.y - co[a].co.y))
    xs = _steps(X0, -200.0, lambda x: 8.0)[:-1] + _steps(-200.0, 300.0, lambda x: 0.8)[:-1] + _steps(300.0, X1, lambda x: 8.0)
    ys = _steps(Y0, Y1, lambda y: min(2.6, max(0.55, (y - 20.0) * 0.0065)))
    nx, ny = len(xs), len(ys)
    me = bpy.data.meshes.new("harbour.sea")
    me.from_pydata([(x, y, 0.0) for y in ys for x in xs], [], [
        (j * nx + i, j * nx + i + 1, (j + 1) * nx + i + 1, (j + 1) * nx + i) for j in range(ny - 1) for i in range(nx - 1)])
    if fit:
        (u0, v0), x0, du, y0, dv = fit
        layer = me.uv_layers.new(name=uvs.name)
        for i, l in enumerate(me.loops):
            v = me.vertices[l.vertex_index].co
            layer.data[i].uv = (u0 + (v.x - x0) * du, v0 + (v.y - y0) * dv)
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    mats = [s.material for s in ob.material_slots]
    if ob.animation_data:
        ob.animation_data_clear()
    ob.shape_key_clear() if ob.data.shape_keys else None
    ob.data = me
    for i, m in enumerate(mats):
        if i < len(me.materials):
            me.materials[i] = m
        else:
            me.materials.append(m)
    ob.location, ob.rotation_mode, ob.rotation_euler, ob.scale = (0, 0, 0), "XYZ", (0, 0, 0), (1, 1, 1)
    return len(me.vertices)


def waves(cfg, ob):
    mod = ob.modifiers.new("Ocean", "OCEAN")
    mod.geometry_mode = "DISPLACE"
    mod.resolution = mod.viewport_resolution = RES
    mod.spatial_size, mod.size = int(TILE), 1.0
    mod.depth = 18.0
    mod.wind_velocity = 6.5
    mod.wave_scale = 0.3
    mod.wave_scale_min = 0.4
    mod.choppiness = 0.9
    mod.wave_alignment = 2.0
    mod.wave_direction = math.radians(80)    # long crests across the harbour
    mod.damping = 0.5
    mod.random_seed = 17
    for f in cfg.get("renderFrames") or range(cfg["frame0"], cfg["frame1"] + 1):
        mod.time = PACE * f / cfg["fps"]
        mod.keyframe_insert("time", frame=f)
    # calm toward the quay: a vertex group cannot weight the modifier, so a geometry node scales z after it
    tree = bpy.data.node_groups.new("Ember3dLee", "GeometryNodeTree")
    tree.interface.new_socket("Geometry", in_out="INPUT", socket_type="NodeSocketGeometry")
    tree.interface.new_socket("Geometry", in_out="OUTPUT", socket_type="NodeSocketGeometry")
    n = tree.nodes.new
    gin, gout, pos = n("NodeGroupInput"), n("NodeGroupOutput"), n("GeometryNodeInputPosition")
    sep, comb, put = n("ShaderNodeSeparateXYZ"), n("ShaderNodeCombineXYZ"), n("GeometryNodeSetPosition")
    far, mul = n("ShaderNodeMapRange"), n("ShaderNodeMath")
    mul.operation = "MULTIPLY"
    far.interpolation_type = "SMOOTHSTEP"
    far.inputs["From Min"].default_value, far.inputs["From Max"].default_value = CALM, CALM + 90
    far.inputs["To Min"].default_value, far.inputs["To Max"].default_value = 0.4, 1.0
    link = tree.links.new
    link(pos.outputs[0], sep.inputs[0])
    link(sep.outputs["Y"], far.inputs["Value"])
    link(sep.outputs["Z"], mul.inputs[0])
    link(far.outputs["Result"], mul.inputs[1])
    link(sep.outputs["X"], comb.inputs["X"])
    link(sep.outputs["Y"], comb.inputs["Y"])
    link(mul.outputs[0], comb.inputs["Z"])
    link(gin.outputs[0], put.inputs["Geometry"])
    link(comb.outputs[0], put.inputs["Position"])
    link(put.outputs[0], gout.inputs[0])
    ob.modifiers.new("Lee", "NODES").node_group = tree


def ripples(cfg, mat):
    """The fine ripples are a texture that would stay put under the moving waves: let it run before the wind, and lay a
    second, larger set over it that comes from the side, so no patch of dark water keeps its pattern."""
    nt = mat.node_tree
    bump = next((n for n in nt.nodes if n.type == "NORMAL_MAP"), None)
    if bump is None or not bump.inputs["Color"].is_linked:
        return 0
    tex = bump.inputs["Color"].links[0].from_node
    while tex.type != "TEX_IMAGE":
        up = next((i.links[0].from_node for i in tex.inputs if i.is_linked), None)
        if up is None:
            return 0
        tex = up
    new, link = nt.nodes.new, nt.links.new
    src = tex.inputs["Vector"].links[0].from_socket if tex.inputs["Vector"].is_linked else new("ShaderNodeTexCoord").outputs["UV"]
    target = bump.inputs["Color"].links[0].from_socket
    dests = [bump.inputs["Color"]]

    def drift(turn, scale, speed):
        n = new("ShaderNodeMapping")
        link(src, n.inputs["Vector"])
        n.inputs["Rotation"].default_value = (0, 0, turn)
        n.inputs["Scale"].default_value = (scale, scale, 1)
        for f in cfg.get("renderFrames") or range(cfg["frame0"], cfg["frame1"] + 1):
            n.inputs["Location"].default_value = (speed[0] * f / cfg["fps"], speed[1] * f / cfg["fps"], 0)
            n.inputs["Location"].keyframe_insert("default_value", frame=f)
        return n.outputs[0]

    second = new("ShaderNodeTexImage")
    second.image, second.interpolation, second.extension = tex.image, tex.interpolation, tex.extension
    link(drift(0.5, 0.63, (0.030, 0.034)), second.inputs["Vector"])   # tiles a second; a tile is 63 x 51 m
    link(drift(0.0, 1.0, (-0.012, 0.040)), tex.inputs["Vector"])
    both = new("ShaderNodeMix")
    both.data_type = "RGBA"
    sock = {x.identifier: x for x in (*both.inputs, *both.outputs)}
    sock["Factor_Float"].default_value = 0.5
    link(target, sock["A_Color"])
    link(second.outputs["Color"], sock["B_Color"])
    for d in dests:
        link(sock["Result_Color"], d)
    bump.inputs["Strength"].default_value *= 1.4   # two sets averaged are flatter than one
    return 2


def apply(cfg, scene):
    ob = bpy.data.objects.get("harbour.water")
    if ob is None or not ob.material_slots:
        return None
    verts = surface(ob)
    waves(cfg, ob)
    flat = 0   # the browser's wake planes would lie across the waves: the foam below takes their place
    for o in scene.objects:
        if o.type == "MESH" and any(s.material and s.material.name.startswith("ferry.foam") for s in o.material_slots):
            o.hide_render = True
            o.hide_viewport = True
            o.animation_data_clear()
            flat += 1
    return {"verts": verts, "wakePlanesHidden": flat, "ripples": ripples(cfg, ob.material_slots[0].material)}


def foam(cfg, scene, N, pos, at, ahead, time_):
    """Foam and glints as added light on the water (a colour socket). pos, at, ahead: separated XYZ of the shaded
    point, the ferry and her heading; time_: seconds."""
    m = N.m
    hull = bpy.data.objects.get("ferry.model")
    speed = 0.0
    if hull is not None:
        f = (cfg.get("renderFrames") or [cfg["frame0"]])[0]
        g = min(cfg["frame1"], f + 8)
        f = g - 8 if g - f < 8 else f
        scene.frame_set(f)
        a = hull.matrix_world.translation.copy()
        scene.frame_set(g)
        speed = (hull.matrix_world.translation - a).length / max(1, g - f) * cfg["fps"]
        scene.frame_set(cfg["frame0"])
    k = min(1.0, speed / 3.0)

    def noise(sx, sy, ox, oy, scale, detail):
        v = N.new("ShaderNodeCombineXYZ")
        N.feed(v.inputs[0], m("MULTIPLY", sx, ox))
        N.feed(v.inputs[1], m("MULTIPLY", sy, oy))
        N.feed(v.inputs[2], m("MULTIPLY", time_, 0.35))
        return N.noise(v.outputs[0], scale, detail)

    def bell(x, w):
        r = m("DIVIDE", x, w)
        return m("EXPONENT", m("MULTIPLY", m("MULTIPLY", r, r), -1.0))

    rx, ry = m("SUBTRACT", pos.outputs["X"], at.outputs["X"]), m("SUBTRACT", pos.outputs["Y"], at.outputs["Y"])
    hx, hy = ahead.outputs["X"], ahead.outputs["Y"]
    along = m("ADD", m("MULTIPLY", rx, hx), m("MULTIPLY", ry, hy))
    across = m("SUBTRACT", m("MULTIPLY", ry, hx), m("MULTIPLY", rx, hy))
    side = m("ABSOLUTE", across)
    aft = m("SUBTRACT", -17.0, along)                                     # metres behind the stern
    behind = N.ramp(aft, -2.0, 3.0)
    spread = m("ADD", 4.6, m("MULTIPLY", m("MAXIMUM", aft, 0.0), 0.30))
    fade = m("EXPONENT", m("DIVIDE", m("MAXIMUM", aft, 0.0), -58.0))
    trail = m("MULTIPLY", m("MULTIPLY", behind, fade), bell(side, spread))
    arms = m("MULTIPLY", m("MULTIPLY", behind, fade), bell(m("SUBTRACT", side, m("ADD", spread, 1.5)), 1.3))
    hull_fit = m("SUBTRACT", 1.0, N.ramp(m("ABSOLUTE", along), 17.0, 22.0))
    skirt = m("MULTIPLY", hull_fit, bell(m("SUBTRACT", side, 4.9), 1.2))
    fore = m("SUBTRACT", 20.0, along)                                     # metres back from the stem
    bow = m("MULTIPLY", N.ramp(fore, -1.0, 1.0), m("MULTIPLY", m("EXPONENT", m("DIVIDE", m("MAXIMUM", fore, 0.0), -22.0)),
            bell(m("SUBTRACT", side, m("ADD", 2.0, m("MULTIPLY", fore, 0.36))), 1.1)))
    amount = m("ADD", m("ADD", m("MULTIPLY", trail, 1.0), m("MULTIPLY", arms, 0.6)),
               m("ADD", m("MULTIPLY", skirt, 1.0), m("MULTIPLY", bow, 1.2)))
    amount = m("MULTIPLY", amount, k)
    # broken up: clots drawn out along the track, and lace inside them
    clots = noise(along, across, 0.16, 0.55, 1.0, 4.0)
    lace = noise(pos.outputs["X"], pos.outputs["Y"], 1.0, 1.6, 1.0, 2.0)
    body = m("ADD", m("MULTIPLY", clots, 0.65), m("MULTIPLY", lace, 0.35))
    white = m("MULTIPLY", N.ramp(m("ADD", body, m("MULTIPLY", amount, 0.42)), 0.60, 0.95), N.ramp(amount, 0.03, 0.4))
    milky = m("MULTIPLY", amount, m("ADD", 0.3, m("MULTIPLY", clots, 0.7)))   # churned water under the foam
    # the ripples hide most of it: from the shore the wake is level flecks on the wave faces turned this way, not a sheet
    faces = N.ramp(noise(pos.outputs["X"], pos.outputs["Y"], 0.16, 0.62, 1.0, 3.0), 0.46, 0.64)
    left = m("ADD", 0.10, m("MULTIPLY", faces, 0.62))
    left = m("ADD", left, m("MULTIPLY", hull_fit, m("SUBTRACT", 0.8, left)))      # along her sides it stays white
    white, milky = m("MULTIPLY", white, left), m("MULTIPLY", milky, left)
    # small sharp glints: single wave faces catching the sky, short level dashes
    tip = noise(pos.outputs["X"], pos.outputs["Y"], 0.3, 0.9, 1.0, 1.0)
    patch = noise(pos.outputs["X"], pos.outputs["Y"], 0.03, 0.07, 1.0, 2.0)
    glint = m("MULTIPLY", N.ramp(tip, 0.70, 0.78), N.ramp(patch, 0.46, 0.66))

    def light(rgb, amp):
        sc = N.new("ShaderNodeVectorMath", operation="SCALE")
        sc.inputs[0].default_value = rgb
        N.feed(sc.inputs["Scale"], amp)
        return sc.outputs[0]

    out = N.v("ADD", light((0.12, 0.15, 0.165), white), light((0.034, 0.050, 0.055), milky))
    return N.v("ADD", out, light((0.009, 0.013, 0.018), glint))
