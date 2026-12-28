"""Run sandbox/living/blender_living.py under the bpy module: render.py <repo> <glb> <shot> <frame or a-b> <out.mp4>"""
import os
import runpy
import sys

import bpy

repo, glb, shot, frames, out = sys.argv[1:]
sys.argv = ["blender", "--", glb, shot, "clip", frames, out]
bpy.ops.wm.read_factory_settings()
runpy.run_path(repo + "/sandbox/living/blender_living.py", run_name="__main__")
sys.stdout.flush()
os._exit(0)  # bpy can crash while Python shuts down with frame handlers still registered
