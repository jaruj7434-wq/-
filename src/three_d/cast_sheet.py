"""人物紹介用: 8人を横一列に並べた全身1枚と、1人ずつの胸から上の写真を書き出す。
blender -b --python src/three_d/cast_sheet.py -- <board.png> <出力フォルダ> [samples]"""
import os
import sys
import time

import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cast3d  # noqa: E402
import room3d  # noqa: E402

argv = sys.argv[sys.argv.index("--") + 1:]
BOARD, OUTDIR = argv[0], argv[1]
SAMPLES = int(argv[2]) if len(argv) > 2 else 32
os.makedirs(OUTDIR, exist_ok=True)
T0 = time.time()

room3d.clear_scene()
room3d.build_lobby(BOARD)
ORDER = ["Jin", "Reika", "Kaito", "Goto", "Mako", "Sawada", "Haruki", "Yuki"]
GAP = 0.92
rigs = {}
for i, name in enumerate(ORDER):
    x = (i - (len(ORDER) - 1) / 2) * GAP
    h, arm = cast3d.build(name, (x, 1.0), 0)
    rigs[name] = arm
    print("HUMAN", name, f"{time.time() - T0:.1f}s", flush=True)
sc = bpy.context.scene
bpy.ops.object.camera_add()
cam = bpy.context.object
sc.camera = cam
room3d.render_settings(SAMPLES)


def shoot(loc, target, lens, fstop, out, w, h):
    cam.location = loc
    d = Vector(target) - Vector(loc)
    cam.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    cam.data.lens = lens
    cam.data.dof.use_dof = True
    cam.data.dof.focus_distance = d.length
    cam.data.dof.aperture_fstop = fstop
    sc.render.resolution_x, sc.render.resolution_y = w, h
    sc.render.filepath = out
    t = time.time()
    bpy.ops.render.render(write_still=True)
    print("RENDER", os.path.basename(out), f"{time.time() - t:.1f}s", flush=True)


shoot((0, -5.6, 1.05), (0, 1.0, 0.95), 26, 8.0, os.path.join(OUTDIR, "lineup.png"), 1920, 1080)
for name in ORDER:
    arm = rigs[name]
    head = arm.matrix_world @ arm.pose.bones["head"].tail
    neck = arm.matrix_world @ arm.pose.bones["neck01"].head
    tgt = (head + neck) / 2 + Vector((0, 0, -0.05))
    shoot(tgt + Vector((0.12, -1.35, 0.03)), tgt, 85, 2.8, os.path.join(OUTDIR, f"{name}.png"), 720, 900)
