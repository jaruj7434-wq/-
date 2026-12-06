"""リアル寄り3DCG の試作1カット: ホテルのロビー、8人、電光ボード。
blender -b --python src/three_d/lobby_test.py -- <board.png> <出力png> [samples]"""
import math
import os
import sys
import time

import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cast3d  # noqa: E402
import room3d  # noqa: E402

argv = sys.argv[sys.argv.index("--") + 1:]
BOARD, OUT = argv[0], argv[1]
SAMPLES = int(argv[2]) if len(argv) > 2 else 32
T0 = time.time()

room3d.clear_scene()
room3d.build_lobby(BOARD)
# 名前, 位置, 向き(度, 0=カメラ側)
PLACE = [("Jin", (-4.2, 1.6), 30), ("Reika", (-2.6, 2.4), 10), ("Kaito", (-0.4, -0.6), -15),
         ("Goto", (1.6, 2.0), -25), ("Mako", (3.2, 0.7), -40), ("Sawada", (4.6, 2.6), -35),
         ("Haruki", (-2.0, 0.2), 25), ("Yuki", (1.3, 0.0), 5)]
for name, loc, rot in PLACE:
    cast3d.build(name, loc, rot)
    print("HUMAN", name, f"{time.time() - T0:.1f}s", flush=True)

bpy.ops.object.camera_add(location=(0.6, -5.4, 1.7))
cam = bpy.context.object
cam.data.lens = 26
cam.data.dof.use_dof = True
cam.data.dof.focus_distance = 5.0
cam.data.dof.aperture_fstop = 4.0
tgt = bpy.data.objects.new("tgt", None)
bpy.context.scene.collection.objects.link(tgt)
tgt.location = (0, 2.0, 1.55)
c = cam.constraints.new("TRACK_TO")
c.target = tgt
c.track_axis = "TRACK_NEGATIVE_Z"
c.up_axis = "UP_Y"
bpy.context.scene.camera = cam

room3d.render_settings(SAMPLES)
bpy.context.scene.render.filepath = OUT
T1 = time.time()
print(f"BUILD {T1 - T0:.1f}s", flush=True)
bpy.ops.render.render(write_still=True)
print(f"RENDER {time.time() - T1:.1f}s", flush=True)
bpy.ops.wm.save_as_mainfile(filepath=os.path.splitext(OUT)[0] + ".blend")
