"""Import a .glb, render one frame through a named camera, print scene stats.

blender -b --factory-startup --python-exit-code 1 -P import_render.py -- \
    <file.glb> <camera|auto> <frame> <out.png>

<frame> is a Blender scene frame at 30 fps: glTF time t lands on frame t*30.
Stats are printed as one JSON line prefixed "STATS " and written next to the PNG.
Env: ENGINE (BLENDER_EEVEE_NEXT | BLENDER_WORKBENCH | CYCLES), RES (WxH, default 1280x640),
SAMPLES (EEVEE/Cycles, default 32), WORLD (linear r,g,b ambient/background, default 0.012,0.02,0.035 night),
LIGHTS (glTF light unit conversion SPEC | COMPAT | RAW, default COMPAT).
"""
import json
import os
import sys

import bpy

args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
if len(args) != 4:
    sys.exit("usage: <file.glb> <camera|auto> <frame> <out.png>")
src, cam_name, frame, out = args[0], args[1], int(args[2]), os.path.abspath(args[3])
width, height = (int(v) for v in os.environ.get("RES", "1280x640").split("x"))

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 30  # the glTF importer converts keyframe seconds with the scene fps
scene.render.resolution_x, scene.render.resolution_y = width, height
scene.render.resolution_percentage = 100

# COMPAT (W = cd*4pi, sun strength = lux) matches three.js light units; SPEC divides by 683 lm/W.
bpy.ops.import_scene.gltf(filepath=src, export_import_convert_lighting_mode=os.environ.get("LIGHTS", "COMPAT"))

cameras = [o for o in scene.objects if o.type == "CAMERA"]
actions = [{"name": a.name, "frames": [a.frame_range[0], a.frame_range[1]], "fcurves": len(a.fcurves),
            "users": a.users} for a in bpy.data.actions]
if actions:
    scene.frame_start = int(min(a["frames"][0] for a in actions))
    scene.frame_end = int(max(a["frames"][1] for a in actions))
scene.frame_set(frame)

# three.js outputs plain sRGB; Blender's default AgX/Filmic tone map would shift every colour.
# glTF carries no ambient/hemisphere light or scene.background; a flat world stands in for both.
world = bpy.data.worlds.new("Ambient")
world.color = [float(v) for v in os.environ.get("WORLD", "0.012,0.02,0.035").split(",")]
scene.world = world
scene.view_settings.view_transform = "Standard"
scene.view_settings.look = "None"
engine = os.environ.get("ENGINE", "BLENDER_EEVEE_NEXT")
scene.render.engine = engine
samples = int(os.environ.get("SAMPLES", "32"))
if engine == "CYCLES":
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
elif engine == "BLENDER_EEVEE_NEXT":
    scene.eevee.taa_render_samples = samples

depsgraph = bpy.context.evaluated_depsgraph_get()
tris = 0
instances = 0
for inst in depsgraph.object_instances:  # counts instanced copies (EXT_mesh_gpu_instancing) too
    if inst.object.type == "MESH":
        instances += 1
        tris += len(inst.object.data.loop_triangles)

missing = []
for img in bpy.data.images:
    if img.source in {"VIEWER", "GENERATED"}:
        continue
    if not img.packed_file and not (img.filepath and os.path.exists(bpy.path.abspath(img.filepath))):
        missing.append(img.name)
    elif img.size[0] == 0:
        missing.append(img.name)

stats = {
    "file": src,
    "blender": bpy.app.version_string,
    "engine": engine,
    "frame": frame,
    "frame_range": [scene.frame_start, scene.frame_end],
    "objects": len(scene.objects),
    "mesh_objects": sum(o.type == "MESH" for o in scene.objects),
    "meshes": len(bpy.data.meshes),
    "mesh_instances": instances,
    "tris": tris,
    "cameras": [c.name for c in cameras],
    "lights": sum(o.type == "LIGHT" for o in scene.objects),
    "materials": len(bpy.data.materials),
    "images": len(bpy.data.images),
    "missing_images": missing,
    "actions": actions,
}
print("STATS " + json.dumps(stats), flush=True)  # before the camera check so a bad name still reports

if cam_name == "auto":
    if not cameras:
        sys.exit("no camera in %s" % src)
    cam = cameras[0]
else:
    cam = scene.objects.get(cam_name)
    if cam is None or cam.type != "CAMERA":
        sys.exit("camera %r not found; cameras: %s" % (cam_name, [c.name for c in cameras]))
scene.camera = cam
stats["camera"] = {"name": cam.name, "lens_mm": round(cam.data.lens, 3), "sensor_fit": cam.data.sensor_fit,
                   "clip": [cam.data.clip_start, cam.data.clip_end]}

os.makedirs(os.path.dirname(out), exist_ok=True)
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGB"
scene.render.filepath = out
bpy.ops.render.render(write_still=True)
with open(os.path.splitext(out)[0] + ".json", "w") as f:
    json.dump(stats, f, indent=1)
print("WROTE " + out)
