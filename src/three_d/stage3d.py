"""「押せば、3億。」の3D セット(ロビー+ブースの中)と人物の操作(ポーズ・表情・命札)。
Blender の中で import する。撮影の指示(JSON)は shoot.py が読み、ここの関数で1枚ずつ組み立てて描く。

座標: ロビーの床 z=0、奥の壁(電光ボード)は +Y 側。人物は rot=0 で -Y(カメラ側)を向く。
ブースの中のセットは x=+40 に置く(ロビーとは別の場所)。
"""
import math
import os

import bpy
from mathutils import Matrix, Vector

import cast3d
import mpfb_util as U
import room3d

HERE = os.path.dirname(os.path.abspath(__file__))
BOOTH_X = 40.0
TRAP = (0.6, 0.6)            # 床の落とし穴の位置(ゴトウが立つ場所)
BOOTH_DOOR = (6.6, 3.2)      # ロビーにあるブース(外観)の位置
RED_BTN = Vector((BOOTH_X - 0.16, 0.42, 1.06))
BLACK_BTN = Vector((BOOTH_X + 0.16, 0.42, 1.06))

# 表情 = 表情ターゲット(MakeHuman expression units)の重み
EXPR_UNITS = ["eye-left-closure", "eye-right-closure", "eye-left-opened-up", "eye-right-opened-up",
              "eye-left-slit", "eye-right-slit",
              "eyebrows-left-down", "eyebrows-right-down", "eyebrows-left-inner-up", "eyebrows-right-inner-up",
              "eyebrows-left-up", "eyebrows-right-up", "mouth-open", "mouth-corner-puller", "mouth-depression",
              "mouth-retraction", "mouth-compression", "nose-left-elevation", "nose-right-elevation"]


def _both(stem, w):
    return {stem.replace("*", "left"): w, stem.replace("*", "right"): w}


EXPR = {
    "normal": {},
    "closed": {**_both("eye-*-closure", 1.0)},
    "wide": {**_both("eye-*-opened-up", 0.9), **_both("eyebrows-*-up", 0.9), "mouth-open": 0.35},
    "angry": {**_both("eyebrows-*-down", 0.9), **_both("eye-*-slit", 0.3), "mouth-retraction": 0.4,
              **_both("nose-*-elevation", 0.4)},
    "shout": {**_both("eyebrows-*-down", 1.0), "mouth-open": 0.75, "mouth-retraction": 0.5, **_both("nose-*-elevation", 0.5)},
    "sad": {**_both("eyebrows-*-inner-up", 0.9), "mouth-depression": 0.5, **_both("eye-*-slit", 0.2)},
    "fear": {**_both("eyebrows-*-inner-up", 1.0), **_both("eye-*-opened-up", 0.6), "mouth-open": 0.25,
             "mouth-retraction": 0.3},
    "smile": {"mouth-corner-puller": 0.8, "mouth-open": 0.2, **_both("eye-*-slit", 0.25)},
    "grin": {"mouth-corner-puller": 1.0, "mouth-open": 0.45, **_both("eyebrows-*-up", 0.4)},
    "smirk": {"mouth-corner-puller": 0.5, **_both("eye-*-closure", 0.85)},
    "down": {**_both("eye-*-slit", 0.45), "mouth-compression": 0.3},
    "stern": {**_both("eyebrows-*-down", 0.4), "mouth-compression": 0.5},
    "tense": {**_both("eyebrows-*-inner-up", 0.5), **_both("eyebrows-*-down", 0.3), "mouth-compression": 0.6},
}

# ポーズ = 手首の目標位置(人物のローカル座標: x=人物の左, y=-前, z=上。肩・胸・頭の高さに対する比)
# None の腕は下ろしたまま(FK)。
POSES = {
    "relaxed": (None, None),
    "lie": ((0.24, 0.0, "hip", 0.0), (-0.24, 0.0, "hip", 0.0)),
    "slump": (None, None),
    "shout": ((0.30, -0.12, "hip", 0.10), (-0.30, -0.12, "hip", 0.10)),
    "hands_up": ((0.20, -0.30, "head", -0.22), (-0.20, -0.30, "head", -0.22)),
    "arms_cross": ((0.02, -0.22, "hip", 0.10), (-0.02, -0.25, "hip", 0.13)),   # 腕組みの代わりに、体の前で手を組む
    "point": (None, (-0.22, -0.62, "shoulder", 0.0)),
    "shrug": ((0.42, -0.22, "hip", 0.20), (-0.42, -0.22, "hip", 0.20)),
    "cards": ((0.10, -0.36, "hip", 0.22), (-0.10, -0.36, "hip", 0.22)),
    "fist": ((0.06, -0.30, "chest", -0.02), (None)),
    "hand_chin": ((None), (-0.02, -0.16, "head", -0.13)),
}

H = {}   # 名前 -> dict(body, rig, objs, tag, ik, ...)


# ---------------------------------------------------------------------------------------------
def _mat(name, color, rough=0.5, metal=0.0, emit=None, strength=0.0):
    return room3d.mat(name, color, rough, metal, emit, strength)


def _img_mat(name, path, emit=0.0, rough=0.6):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    p = nt.nodes["Principled BSDF"]
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = bpy.data.images.load(path, check_existing=True)
    nt.links.new(tex.outputs["Color"], p.inputs["Base Color"])
    p.inputs["Roughness"].default_value = rough
    if emit:
        nt.links.new(tex.outputs["Color"], p.inputs["Emission Color"])
        p.inputs["Emission Strength"].default_value = emit
    return m


def build_world(board_png, tex_dir):
    room3d.clear_scene()
    room3d.build_lobby(board_png)
    gold = _mat("gold2", (0.8, 0.55, 0.2), 0.3, 1.0)
    # 看板「HOTEL LAST BET」
    bpy.ops.object.text_add(location=(0, 5.84, 4.05), rotation=(math.radians(90), 0, 0))
    t = bpy.context.object
    t.data.body = "HOTEL LAST BET"
    t.data.align_x = "CENTER"
    t.data.size = 0.42
    t.data.extrude = 0.02
    t.data.materials.append(_mat("sign", (1.0, 0.75, 0.35), 0.3, 1.0, emit=(1.0, 0.7, 0.3), strength=1.5))
    # ブースの外観(ロビーの右奥)
    bx, by = BOOTH_DOOR
    dark = _mat("booth_out", (0.03, 0.03, 0.04), 0.4)
    room3d.box("booth_body", (bx, by + 0.6, 1.3), (1.4, 1.2, 2.6), dark)
    room3d.box("booth_door", (bx, by - 0.02, 1.1), (0.8, 0.04, 2.1), _mat("door", (0.12, 0.12, 0.14), 0.3))
    room3d.box("booth_frame", (bx, by - 0.01, 1.12), (0.92, 0.03, 2.2), gold)
    bpy.ops.object.text_add(location=(bx, by - 0.05, 2.35), rotation=(math.radians(90), 0, 0))
    t = bpy.context.object
    t.data.body = "BOOTH"
    t.data.align_x = "CENTER"
    t.data.size = 0.16
    t.data.materials.append(_mat("booth_sign", (1.0, 0.8, 0.4), emit=(1.0, 0.75, 0.4), strength=2.0))
    # 落とし穴(床の継ぎ目はいつも見え、穴は開いたときだけ)
    tx, ty = TRAP
    seam = _mat("seam", (0.02, 0.005, 0.005), 0.8)
    for nm, loc, sz in [("seam_a", (tx, ty - 0.5, 0.003), (1.0, 0.012, 0.002)), ("seam_b", (tx, ty + 0.5, 0.003), (1.0, 0.012, 0.002)),
                        ("seam_c", (tx - 0.5, ty, 0.003), (0.012, 1.0, 0.002)), ("seam_d", (tx + 0.5, ty, 0.003), (0.012, 1.0, 0.002))]:
        room3d.box(nm, loc, sz, seam)
    hole = room3d.box("trap_hole", (tx, ty, 0.004), (0.98, 0.98, 0.002), _mat("hole", (0, 0, 0), 1.0))
    hole.hide_render = True
    flap = room3d.box("trap_flap", (tx, ty + 0.49, -0.45), (0.96, 0.03, 0.94), _mat("flap", (0.07, 0.015, 0.02), 0.9))
    flap.hide_render = True
    build_booth_inside(tex_dir)


def build_booth_inside(tex_dir):
    x = BOOTH_X
    wall = _mat("bwall", (0.035, 0.04, 0.05), 0.6)
    room3d.box("b_floor", (x, 0, -0.05), (2.0, 2.0, 0.1), _mat("bfloor", (0.02, 0.02, 0.025), 0.7))
    room3d.box("b_ceil", (x, 0, 2.55), (2.0, 2.0, 0.1), wall)
    room3d.box("b_back", (x, 0.85, 1.25), (2.0, 0.1, 2.5), wall)
    room3d.box("b_l", (x - 0.85, 0, 1.25), (0.1, 2.0, 2.5), wall)
    room3d.box("b_r", (x + 0.85, 0, 1.25), (0.1, 2.0, 2.5), wall)
    room3d.box("b_front", (x, -0.85, 1.25), (2.0, 0.1, 2.5), wall)
    metal = _mat("console", (0.12, 0.12, 0.13), 0.35, 0.8)
    room3d.box("console", (x, 0.45, 0.5), (0.8, 0.5, 1.0), metal)
    room3d.box("console_top", (x, 0.45, 1.01), (0.86, 0.56, 0.03), _mat("ctop", (0.05, 0.05, 0.06), 0.3, 0.5))
    for nm, pos, col in (("red_btn", RED_BTN, (0.55, 0.02, 0.02)), ("black_btn", BLACK_BTN, (0.02, 0.02, 0.025))):
        bpy.ops.mesh.primitive_cylinder_add(radius=0.075, depth=0.06, location=(pos.x, pos.y, pos.z - 0.01))
        b = bpy.context.object
        b.name = nm
        m = _mat(nm + "_m", col, 0.25)
        b.data.materials.append(m)
        bpy.ops.mesh.primitive_cylinder_add(radius=0.095, depth=0.03, location=(pos.x, pos.y, pos.z - 0.03))
        bpy.context.object.data.materials.append(_mat(nm + "_ring", (0.5, 0.5, 0.52), 0.3, 1.0))
    # ボタンの名札「取る」「奪う」
    for nm, pos, png in (("red_lbl", RED_BTN, "label_red.png"), ("black_lbl", BLACK_BTN, "label_black.png")):
        bpy.ops.mesh.primitive_plane_add(size=1, location=(pos.x, pos.y - 0.16, pos.z - 0.008))
        p = bpy.context.object
        p.scale = (0.14, 0.06, 1)
        p.data.materials.append(_img_mat(nm, os.path.join(tex_dir, png), emit=0.6))
    # 赤ボタンの光(押されると光り続ける)
    bpy.ops.object.light_add(type="POINT", location=(RED_BTN.x, RED_BTN.y, RED_BTN.z + 0.06))
    lt = bpy.context.object
    lt.name = "red_glow"
    lt.data.energy = 0
    lt.data.color = (1.0, 0.15, 0.1)
    lt.data.shadow_soft_size = 0.05
    # 天井の明かり
    bpy.ops.object.light_add(type="SPOT", location=(x, 0.1, 2.45))
    s = bpy.context.object
    s.name = "booth_spot"
    s.data.energy = 70
    s.data.spot_size = math.radians(70)
    s.data.color = (1.0, 0.92, 0.85)
    s.data.shadow_soft_size = 0.2
    # モニターの数字(残り秒)はコードの重ね描き(2D)で出す


def set_red_lit(on):
    m = bpy.data.materials["red_btn_m"]
    p = m.node_tree.nodes["Principled BSDF"]
    p.inputs["Emission Color"].default_value = (1.0, 0.12, 0.08, 1)
    p.inputs["Emission Strength"].default_value = 6.0 if on else 0.0
    bpy.data.objects["red_glow"].data.energy = 6.0 if on else 0.0


def set_board(path):
    for img in bpy.data.images:
        if img.filepath and os.path.basename(img.filepath).startswith("board"):
            img.filepath = path
            img.reload()
            return


def set_trap(open_):
    bpy.data.objects["trap_hole"].hide_render = not open_
    bpy.data.objects["trap_flap"].hide_render = not open_


# ---------------------------------------------------------------------------------------------
def _load_expr_units(body):
    root = U.LocationService.get_mpfb_data("targets")
    for u in EXPR_UNITS:
        fp = os.path.join(root, "expression", "units", "asian", u + ".target.gz")
        U.TargetService.load_target(body, fp, weight=0.0, name="x_" + u)


def _ray_front(z, x0, y_from, y_to=2.0):
    """人物の前から後ろへ光線を飛ばし、服の表面の y を返す。"""
    dg = bpy.context.evaluated_depsgraph_get()
    hit, loc, *_ = bpy.context.scene.ray_cast(dg, Vector((x0, y_from, z)), Vector((0, 1, 0)), distance=y_to)
    return loc.y if hit else None


def _add_tag(name, rig, tex_dir):
    """首から下げる木の札「命札」。胸の前に置き、背骨のボーンにくっつける。"""
    bpy.context.view_layer.update()
    mw = rig.matrix_world
    neck = mw @ rig.pose.bones["neck01"].head
    z = neck.z - 0.22
    ys = [y for y in (_ray_front(z, neck.x + dx, neck.y - 1.0) for dx in (-0.03, 0.0, 0.03)) if y is not None]
    yf = (min(ys) if ys else neck.y - 0.14) - 0.012
    wood = _img_mat(f"{name}_tagm", os.path.join(tex_dir, "tag.png"), rough=0.7)
    bpy.ops.mesh.primitive_cube_add(location=(neck.x, yf, z))
    tag = bpy.context.object
    tag.name = f"{name}.tag"
    tag.scale = (0.036, 0.004, 0.052)
    bpy.ops.object.transform_apply(scale=True)
    # 前面だけテクスチャが正しく出るように UV を投影し直す
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.cube_project(cube_size=0.104, correct_aspect=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    _front_uv(tag)
    tag.data.materials.append(wood)
    cord = _mat(f"{name}_cord", (0.25, 0.18, 0.1), 0.8)
    objs = [tag]
    for sx in (-1, 1):
        a = Vector((neck.x + sx * 0.022, yf, z + 0.05))
        b = Vector((neck.x + sx * 0.07, neck.y + 0.02, neck.z - 0.04))
        mid, d = (a + b) / 2, b - a
        bpy.ops.mesh.primitive_cylinder_add(radius=0.0025, depth=d.length, location=mid)
        c = bpy.context.object
        c.name = f"{name}.cord{sx}"
        c.rotation_euler = d.to_track_quat("Z", "Y").to_euler()
        c.data.materials.append(cord)
        objs.append(c)
    for o in objs:
        o.parent = rig
        o.parent_type = "BONE"
        o.parent_bone = "spine01"
        o.matrix_parent_inverse = _bone_world(rig, "spine01").inverted()
    return objs


def _bone_world(rig, bone):
    pb = rig.pose.bones[bone]
    # 子オブジェクトの親はボーンの「先端」基準
    m = rig.matrix_world @ pb.matrix
    return m @ Matrix.Translation((0, pb.length, 0))


def _front_uv(obj):
    """直方体の正面(-Y 向きの面)に札の絵全体が入るよう UV を設定する。"""
    me = obj.data
    uv = me.uv_layers.active.data
    xs = [v.co.x for v in me.vertices]
    zs = [v.co.z for v in me.vertices]
    x0, x1, z0, z1 = min(xs), max(xs), min(zs), max(zs)
    for poly in me.polygons:
        n = poly.normal
        for li in poly.loop_indices:
            v = me.vertices[me.loops[li].vertex_index].co
            if n.y < -0.9:
                uv[li].uv = ((v.x - x0) / (x1 - x0), (v.z - z0) / (z1 - z0))
            else:
                uv[li].uv = (0.02, 0.02)   # 側面・裏は札の縁の木目


def _setup_ik(name, rig):
    ik = {}
    for side in ("L", "R"):
        tgt = bpy.data.objects.new(f"{name}.ik_{side}", None)
        pole = bpy.data.objects.new(f"{name}.pole_{side}", None)
        for o in (tgt, pole):
            bpy.context.scene.collection.objects.link(o)
            o.parent = rig
        c = rig.pose.bones[f"lowerarm02.{side}"].constraints.new("IK")
        c.target = tgt
        c.pole_target = pole
        c.pole_angle = math.radians(-90 if side == "L" else -90)
        c.chain_count = 4
        c.influence = 0.0
        ik[side] = (tgt, pole, c)
    return ik


def build_cast(tex_dir):
    for name in cast3d.CAST:
        body, rig = cast3d.build(name, (0, 0), 0)
        _load_expr_units(body)
        tag = _add_tag(name, rig, tex_dir)
        ik = _setup_ik(name, rig)
        objs = [o for o in bpy.data.objects if o.name.startswith(name + ".") or o.name == name]
        rest = {b.name: Matrix.Identity(4) for b in rig.pose.bones}
        H[name] = dict(body=body, rig=rig, ik=ik, objs=objs, rest=rest,
                       face_assets=[o for o in objs if o.type == "MESH" and any(
                           k in o.name for k in ("eyebrow", "eyelash", "teeth", "tongue"))])


def _landmarks(rig):
    """人物のローカル座標で、肩・胸・腰・頭の高さ(z)を返す。"""
    pb = rig.pose.bones
    bones = rig.data.bones
    sh = bones["upperarm01.L"].head_local
    return dict(shoulder=sh.z, chest=sh.z - 0.12, hip=bones["pelvis.L"].head_local.z,
                head=bones["head"].head_local.z + 0.08, sx=abs(sh.x))


def set_pose(name, pose="relaxed", head_turn=0.0, head_tilt=0.0, eyes=None):
    d = H[name]
    rig = d["rig"]
    for b in rig.pose.bones:
        b.matrix_basis = d["rest"][b.name].copy()
    bpy.context.view_layer.update()
    lm = _landmarks(rig)
    left, right = POSES.get(pose, (None, None))
    for side, spec in (("L", left), ("R", right)):
        tgt, pole, c = d["ik"][side]
        if spec is None:
            c.influence = 0.0
            continue
        x, y, ref, dz = spec
        tgt.location = (x, y, lm[ref] + dz)
        s = 1 if side == "L" else -1
        pole.location = (s * (lm["sx"] + 0.30), 0.55, lm["shoulder"] - 0.65)
        c.influence = 1.0
    bpy.context.view_layer.update()
    # IK を使わない腕は下ろす
    for side, spec in (("L", left), ("R", right)):
        if spec is None:
            _lower_arm(rig, side)
    pb = rig.pose.bones
    # 指を軽く曲げる(開いたままの手は不自然なので)。腕を組む・叫ぶときは強く握る
    curl = {"arms_cross": 40, "shout": 70, "fist": 75, "point": 0}.get(pose, 22)
    for b in pb:
        if b.name.startswith("finger1-1"):
            continue
        if b.name.startswith("finger"):
            if pose == "point" and b.name.startswith("finger2") and b.name.endswith(".R"):
                continue   # 人差し指は伸ばす
            k = curl if pose != "point" else 70
            b.rotation_mode = "XYZ"
            b.rotation_euler = (math.radians(k), 0, 0)
    if pose == "slump":
        _rot(rig, "neck01", 28, "X")
        _rot(rig, "head", 18, "X")
    if head_tilt:
        _rot(rig, "head", head_tilt, "X")
    if head_turn:
        _rot(rig, "neck02", head_turn * 0.5, "Z")
        _rot(rig, "head", head_turn * 0.5, "Z")
    if eyes == "down":
        for s in ("L", "R"):
            _rot(rig, f"eye.{s}", 14, "X")
    elif eyes == "side_l":
        for s in ("L", "R"):
            _rot(rig, f"eye.{s}", 18, "Z")
    elif eyes == "side_r":
        for s in ("L", "R"):
            _rot(rig, f"eye.{s}", -18, "Z")
    bpy.context.view_layer.update()


def _rot(rig, bone, deg, axis):
    """ボーンを、人物(リグ)のローカル軸まわりに回す。X 正=前にうつむく、Z 正=人物の左を向く。"""
    pb = rig.pose.bones[bone]
    bpy.context.view_layer.update()
    m = pb.matrix.copy()
    head = m.to_translation()
    ax = {"X": "X", "Z": "Z", "Y": "Y"}[axis]
    ang = math.radians(deg)
    r = Matrix.Translation(head) @ Matrix.Rotation(ang, 4, ax) @ Matrix.Translation(-head)
    pb.matrix = r @ m
    bpy.context.view_layer.update()


def _lower_arm(rig, side, down=40.0):
    from mathutils import Matrix as M
    b = rig.pose.bones[f"upperarm01.{side}"]
    m = b.matrix.copy()
    head = m.to_translation()
    s = 1 if side == "L" else -1
    b.matrix = M.Translation(head) @ M.Rotation(math.radians(down) * s, 4, "Y") @ M.Translation(-head) @ m
    bpy.context.view_layer.update()


def set_expr(name, expr="normal", mouth=None):
    d = H[name]
    keys = d["body"].data.shape_keys.key_blocks
    w = dict(EXPR.get(expr, {}))
    if mouth is not None:   # 口の開きを指定する(口パクの絵)
        w["mouth-open"] = mouth
    for u in EXPR_UNITS:
        keys["x_" + u].value = w.get(u, 0.0)
    # 眉・まつ毛を顔の形に合わせ直す
    for o in d["face_assets"]:
        U.ClothesService.fit_clothes_to_human(o, d["body"], set_parent=False)


def place(name, x, y, rot=0.0, lie=False, visible=True):
    d = H[name]
    rig = d["rig"]
    rig.location = (x, y, 0.13 if lie else 0.0)
    rig.rotation_euler = (math.radians(-90) if lie else 0.0, 0.0, math.radians(rot))
    for o in d["objs"]:
        o.hide_render = not visible
    bpy.context.view_layer.update()


def head_point(name):
    rig = H[name]["rig"]
    pb = rig.pose.bones["head"]
    return rig.matrix_world @ ((pb.head + pb.tail) / 2)


def facing(name):
    rig = H[name]["rig"]
    return (rig.matrix_world.to_3x3() @ Vector((0, -1, 0))).normalized()


BOOTH_HANDS = {   # ブースの中のカイトの右手(ワールド座標)。None は台の手前に置く
    "rest": None,
    "hover_red": RED_BTN + Vector((0.0, -0.04, 0.10)),
    "press_red": RED_BTN + Vector((0.0, -0.03, 0.035)),
    "hover_black": BLACK_BTN + Vector((0.0, -0.04, 0.10)),
    "press_black": BLACK_BTN + Vector((0.0, -0.03, 0.035)),
}


def set_hand_world(name, side, pos):
    d = H[name]
    rig = d["rig"]
    tgt, pole, c = d["ik"][side]
    inv = rig.matrix_world.inverted()
    tgt.location = inv @ Vector(pos)
    lm = _landmarks(rig)
    s = 1 if side == "L" else -1
    pole.location = (s * (lm["sx"] + 0.30), 0.55, lm["shoulder"] - 0.65)
    c.influence = 1.0
    bpy.context.view_layer.update()


def booth_hands(name, hand="rest"):
    """ブースの台に両手を置く。hand でカイトの右手をボタンの上へ。"""
    x = BOOTH_X
    set_hand_world(name, "L", (x - 0.42, 0.20, 1.05))
    p = BOOTH_HANDS.get(hand)
    set_hand_world(name, "R", p if p is not None else (x + 0.24, 0.24, 1.05))


def hide_head(name, hide=True):
    for o in H[name]["objs"]:
        if any(k in o.name for k in ("hair", "short", "long", "bob", "ponytail", "afro", "eyebrow", "eyelash",
                                     "high-poly", "teeth", "tongue", "fedora")):
            o.hide_render = hide or o.hide_render
