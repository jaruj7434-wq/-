"""撮影の指示(JSON)に従って、3D の静止画を1枚ずつ描く。
blender -b --python src/three_d/shoot.py -- <shots.json> [--force] [--only=name,name]

shots.json: {"tex_dir": ..., "board0": ..., "shots": [ {shot}, ... ]}
shot = {
  "out": 出力png, "board": ボードの絵, "trap": 穴が開いているか, "lit": 赤ボタンが光っているか,
  "people": {名前: {"pos": [x, y], "rot": 度, "pose": "relaxed", "expr": "normal", "mouth": 0.0,
                    "lie": false, "head_turn": 0, "head_tilt": 0, "eyes": null, "booth": null}},
  "cam": {"loc": [..], "target": [..], "lens": 35, "fstop": 4.0}
       | {"close": 名前, "dist": 1.3, "side": 0.15, "dz": 0.0, "lens": 85, "fstop": 2.8}
       | {"pov": 名前, "target": [..], "lens": 28},
  "samples": 32, "res": [1920, 1080]
}
"""
import json
import os
import sys
import time

import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import room3d  # noqa: E402
import stage3d as S  # noqa: E402

argv = sys.argv[sys.argv.index("--") + 1:]
CFG = json.load(open(argv[0]))
FORCE = "--force" in argv
ONLY = [a.split("=", 1)[1].split(",") for a in argv if a.startswith("--only=")]
ONLY = set(ONLY[0]) if ONLY else None

todo = [s for s in CFG["shots"] if (FORCE or not os.path.exists(s["out"]))
        and (ONLY is None or os.path.splitext(os.path.basename(s["out"]))[0] in ONLY)]
print(f"SHOTS {len(todo)} / {len(CFG['shots'])}", flush=True)
if not todo:
    sys.exit(0)

T0 = time.time()
S.build_world(CFG["board0"], CFG["tex_dir"])
S.build_cast(CFG["tex_dir"])
room3d.render_settings(32)
bpy.ops.object.camera_add()
cam = bpy.context.object
bpy.context.scene.camera = cam
cam.data.clip_start = 0.05
print(f"BUILD {time.time() - T0:.1f}s", flush=True)


def aim(loc, target, lens, fstop, focus=None):
    cam.location = Vector(loc)
    d = Vector(target) - cam.location
    cam.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    cam.data.lens = lens
    cam.data.dof.use_dof = fstop is not None
    cam.data.dof.focus_distance = focus or d.length
    if fstop:
        cam.data.dof.aperture_fstop = fstop


def _hide_blockers(who, cam_loc, subj):
    """寄りのとき、カメラと主役の間に立っている人を消す。"""
    a = Vector((cam_loc.x, cam_loc.y))
    b = Vector((subj.x, subj.y))
    ab = b - a
    for name, d in S.H.items():
        if name == who or d["rig"].hide_render:
            continue
        p = Vector(d["rig"].location[:2])
        u = max(0.0, min(1.0, (p - a).dot(ab) / ab.length_squared))
        if u < 0.92 and (a + ab * u - p).length < 0.8:
            print("  隠す(カメラの前):", name, flush=True)
            for o in d["objs"]:
                o.hide_render = True


for i, sh in enumerate(todo):
    t = time.time()
    if sh.get("board"):
        S.set_board(sh["board"])
    S.set_trap(sh.get("trap", False))
    S.set_red_lit(sh.get("lit", False))
    people = sh.get("people", {})
    for name in S.H:
        p = people.get(name)
        if p is None:
            S.place(name, 100, 100, visible=False)
            continue
        S.place(name, *p["pos"], rot=p.get("rot", 0), lie=p.get("lie", False))
        S.set_pose(name, p.get("pose", "relaxed"), p.get("head_turn", 0), p.get("head_tilt", 0), p.get("eyes"))
        if p.get("booth"):
            S.booth_hands(name, p["booth"])
        S.set_expr(name, p.get("expr", "normal"), p.get("mouth"))
    c = sh["cam"]
    if "close" in c:
        hp = S.head_point(c["close"]) + Vector((0, 0, c.get("dz", 0.0)))
        f = S.facing(c["close"])
        side = Vector((-f.y, f.x, 0)) * c.get("side", 0.15)
        loc = hp + f * c.get("dist", 1.3) + side + Vector((0, 0, c.get("cam_dz", 0.0)))
        aim(loc, hp + Vector((0, 0, c.get("aim_dz", -0.04))), c.get("lens", 85), c.get("fstop", 2.8))
        _hide_blockers(c["close"], loc, hp)
    elif "pov" in c:
        S.hide_head(c["pov"])
        hp = S.head_point(c["pov"])
        f = S.facing(c["pov"])
        aim(hp + f * 0.16 + Vector((0, 0, 0.03)), c["target"], c.get("lens", 28), c.get("fstop"))
    else:
        aim(c["loc"], c["target"], c.get("lens", 35), c.get("fstop", 4.0), c.get("focus"))
    sc = bpy.context.scene
    eng = sh.get("engine", "CYCLES")
    if eng == "EEVEE":
        sc.render.engine = "BLENDER_EEVEE_NEXT"
        sc.eevee.taa_render_samples = sh.get("samples", 16)
    else:
        sc.render.engine = "CYCLES"
    sc.cycles.samples = sh.get("samples", 32)
    sc.render.resolution_x, sc.render.resolution_y = sh.get("res", [1920, 1080])
    sc.render.filepath = sh["out"]
    os.makedirs(os.path.dirname(sh["out"]), exist_ok=True)
    bpy.ops.render.render(write_still=True)
    if "pov" in c:   # 頭の小物を元に戻す(次のショットで place が表示し直す)
        pass
    print(f"[{i + 1}/{len(todo)}] {os.path.basename(sh['out'])} {time.time() - t:.1f}s", flush=True)
print(f"ALL {time.time() - T0:.1f}s", flush=True)
