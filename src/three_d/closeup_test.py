"""lobby_test.blend を開いて、人物の顔のアップを1枚レンダーする。
blender -b assets/output/three_d/lobby_test.blend --python src/three_d/closeup_test.py -- <人物名> <出力png> [samples]"""
import math
import sys
import time

import bpy
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:]
NAME, OUT = argv[0], argv[1]
SAMPLES = int(argv[2]) if len(argv) > 2 else 32
sc = bpy.context.scene
rig = bpy.data.objects[f"{NAME}.rig"]
head = rig.matrix_world @ rig.pose.bones["head"].head
fwd = rig.matrix_world.to_3x3() @ Vector((0, -1, 0))
cam = sc.camera
cam.constraints.clear()
eye = head + Vector((0, 0, 0.08))
cam.location = eye + fwd * 1.1 + Vector((0.25, 0, 0.02))
d = eye - cam.location
cam.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
cam.data.lens = 70
cam.data.dof.focus_distance = d.length
cam.data.dof.aperture_fstop = 2.0
sc.cycles.samples = SAMPLES
sc.render.filepath = OUT
t = time.time()
bpy.ops.render.render(write_still=True)
print(f"RENDER {time.time() - t:.1f}s", flush=True)
