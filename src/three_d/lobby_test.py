"""リアル寄り3DCG の試作1カット: ホテルのロビー、8人、電光ボード。
blender -b --python src/three_d/lobby_test.py -- <board.png> <出力png> [samples]"""
import math
import os
import sys
import time

import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import mpfb_util as U  # noqa: E402

argv = sys.argv[sys.argv.index("--") + 1:]
BOARD, OUT = argv[0], argv[1]
SAMPLES = int(argv[2]) if len(argv) > 2 else 64
T0 = time.time()

for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)


def mat(name, color, rough=0.5, metal=0.0, emit=None, strength=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes["Principled BSDF"]
    p.inputs["Base Color"].default_value = (*color, 1)
    p.inputs["Roughness"].default_value = rough
    p.inputs["Metallic"].default_value = metal
    if emit:
        p.inputs["Emission Color"].default_value = (*emit, 1)
        p.inputs["Emission Strength"].default_value = strength
    return m


def box(name, loc, size, m):
    bpy.ops.mesh.primitive_cube_add(location=loc)
    o = bpy.context.object
    o.name = name
    o.scale = (size[0] / 2, size[1] / 2, size[2] / 2)
    o.data.materials.append(m)
    return o


# ---- 部屋 ----
W, D, H = 16.0, 12.0, 4.6
wall = mat("wall", (0.20, 0.025, 0.04), rough=0.55)
wood = mat("wood", (0.08, 0.035, 0.02), rough=0.35)
gold = mat("gold", (0.8, 0.55, 0.2), rough=0.3, metal=1.0)
ceil = mat("ceil", (0.06, 0.05, 0.05), rough=0.8)

carpet = bpy.data.materials.new("carpet")
carpet.use_nodes = True
nt = carpet.node_tree
p = nt.nodes["Principled BSDF"]
p.inputs["Roughness"].default_value = 0.95
tex = nt.nodes.new("ShaderNodeTexChecker")
tex.inputs["Scale"].default_value = 40
tex.inputs["Color1"].default_value = (0.07, 0.012, 0.015, 1)
tex.inputs["Color2"].default_value = (0.085, 0.016, 0.018, 1)
nt.links.new(tex.outputs["Color"], p.inputs["Base Color"])

box("floor", (0, 0, -0.05), (W, D, 0.1), carpet)
box("ceil", (0, 0, H + 0.05), (W, D, 0.1), ceil)
box("back", (0, D / 2, H / 2), (W, 0.2, H), wall)
box("left", (-W / 2, 0, H / 2), (0.2, D, H), wall)
box("right", (W / 2, 0, H / 2), (0.2, D, H), wall)
box("front", (0, -D / 2, H / 2), (W, 0.2, H), wall)
# 腰板・金の縁
for nm, loc, sz in [("wain_b", (0, D / 2 - 0.12, 0.55), (W, 0.06, 1.1)),
                    ("wain_l", (-W / 2 + 0.12, 0, 0.55), (0.06, D, 1.1)),
                    ("wain_r", (W / 2 - 0.12, 0, 0.55), (0.06, D, 1.1))]:
    box(nm, loc, sz, wood)
for nm, loc, sz in [("trim_b", (0, D / 2 - 0.16, 1.12), (W, 0.04, 0.05)),
                    ("trim_l", (-W / 2 + 0.16, 0, 1.12), (0.04, D, 0.05)),
                    ("trim_r", (W / 2 - 0.16, 0, 1.12), (0.04, D, 0.05))]:
    box(nm, loc, sz, gold)
# 柱
for x in (-5.5, 5.5):
    box(f"pillar{x}", (x, D / 2 - 0.4, H / 2), (0.6, 0.6, H), wood)

# ---- 電光ボード ----
bpy.ops.mesh.primitive_plane_add(size=1, location=(0, D / 2 - 0.13, 2.55), rotation=(math.radians(90), 0, 0))
board = bpy.context.object
board.name = "board"
board.scale = (4.4, 2.2, 1)
bm = bpy.data.materials.new("board")
bm.use_nodes = True
n = bm.node_tree
for x in list(n.nodes):
    n.nodes.remove(x)
img = n.nodes.new("ShaderNodeTexImage")
img.image = bpy.data.images.load(BOARD)
em = n.nodes.new("ShaderNodeEmission")
em.inputs["Strength"].default_value = 3.0
outn = n.nodes.new("ShaderNodeOutputMaterial")
n.links.new(img.outputs["Color"], em.inputs["Color"])
n.links.new(em.outputs["Emission"], outn.inputs["Surface"])
board.data.materials.append(bm)
box("board_frame", (0, D / 2 - 0.08, 2.55), (4.7, 0.08, 2.5), gold)

# ---- シャンデリア風の明かり ----
bulb = mat("bulb", (1, 0.8, 0.5), emit=(1.0, 0.75, 0.45), strength=25)
for x in (-4.0, 0.0, 4.0):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.18, location=(x, 0.5, H - 0.6))
    bpy.context.object.data.materials.append(bulb)
    bpy.context.object.visible_camera = False
    bpy.ops.object.light_add(type="POINT", location=(x, 0.5, H - 0.85))
    L = bpy.context.object.data
    L.energy = 450
    L.color = (1.0, 0.78, 0.55)
    L.shadow_soft_size = 0.4
bpy.ops.object.light_add(type="AREA", location=(0, -3.5, H - 0.2))
L = bpy.context.object.data
L.energy = 600
L.size = 5
L.color = (1.0, 0.85, 0.7)
# ボードの光が人物に回り込むよう、青白い面光源を補助で置く
bpy.ops.object.light_add(type="AREA", location=(0, D / 2 - 0.6, 2.5), rotation=(math.radians(-90), 0, 0))
L = bpy.context.object.data
L.energy = 250
L.size = 4
L.color = (0.75, 0.85, 1.0)

# ---- 人物 ----
CAST = [
    # 名前, 位置, 向き(度, 0=カメラ側), macro, 肌, 髪, 服
    ("Jin", (-4.2, 1.6), 30, dict(gender=1.0, age=0.9, weight=0.45), "old_asian_male", "short04", ["male_elegantsuit01", "shoes04"]),
    ("Reika", (-2.6, 2.4), 10, dict(gender=0.0, age=0.6, weight=0.45), "middleage_asian_female", "long01", ["female_elegantsuit01", "shoes03"]),
    ("Kaito", (-0.4, -0.6), -15, dict(gender=1.0, age=0.5, muscle=0.55), "young_asian_male", "short02", ["male_casualsuit05", "shoes02"]),
    ("Goto", (1.6, 2.0), -25, dict(gender=1.0, age=0.68, weight=0.9, muscle=0.6, height=0.6), "middleage_asian_male", "short03", ["male_worksuit01", "shoes01"]),
    ("Mako", (3.2, 0.7), -40, dict(gender=0.0, age=0.4, height=0.35, weight=0.4), "young_asian_female", "bob01", ["male_casualsuit03", "shoes05"]),
    ("Sawada", (4.6, 2.6), -35, dict(gender=1.0, age=0.62, weight=0.3, muscle=0.3), "middleage_asian_male", "short01", ["male_elegantsuit01", "shoes04"]),
    ("Haruki", (-2.0, 0.2), 25, dict(gender=1.0, age=0.5, muscle=0.75, height=0.7), "young_asian_male", "short04", ["male_casualsuit01", "shoes06"]),
    ("Yuki", (1.3, 0.0), 5, dict(gender=0.0, age=0.5, weight=0.42), "young_asian_female", "ponytail01", ["male_casualsuit06", "shoes05"]),
]
for name, (x, y), rot, macro, skin, hair, clothes in CAST:
    h, arm = U.make_human(name, skin=skin, hair=hair, clothes=clothes, **macro)
    U.relax_arms(arm)
    root = U.human_root(h, arm)
    root.location = (x, y, 0)
    root.rotation_euler = (0, 0, math.radians(rot))
    print("HUMAN", name, f"{time.time() - T0:.1f}s", flush=True)

# ---- カメラ ----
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

# ---- レンダー設定 ----
sc = bpy.context.scene
sc.render.engine = "CYCLES"
sc.cycles.device = "CPU"
sc.cycles.samples = SAMPLES
sc.cycles.use_denoising = True
sc.cycles.use_adaptive_sampling = True
sc.cycles.adaptive_threshold = 0.03
sc.cycles.max_bounces = 6
sc.render.resolution_x, sc.render.resolution_y = 1920, 1080
sc.view_settings.view_transform = "AgX"
sc.view_settings.look = "AgX - Medium High Contrast"
sc.world = bpy.data.worlds.new("w")
sc.world.color = (0.005, 0.005, 0.008)
sc.render.filepath = OUT
T1 = time.time()
print(f"BUILD {T1 - T0:.1f}s", flush=True)
bpy.ops.render.render(write_still=True)
print(f"RENDER {time.time() - T1:.1f}s", flush=True)
bpy.ops.wm.save_as_mainfile(filepath=os.path.splitext(OUT)[0] + ".blend")
