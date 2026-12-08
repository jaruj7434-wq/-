"""フィギュア風3Dアニメ: 簡単な形の体(服の色の胴・丸い手足)に、コードで作った顔(目・眉・口・髪)を付けて動かす。

blender -b --python src/figure3d/figure_anim.py -- <anim.json> [--only=cut,cut] [--every=N] [--force] [--out=dir]

- 部屋・ボード・ブースは src/three_d/stage3d.py の 3D をそのまま使う(anim.json も 3D アニメと同じもの)。
- 顔: 肌色の楕円体の頭に、点の目・眉・口・鼻・耳・髪をコードの形で付ける(写真は使わない)。
  口パクは声の大きさで 口の形の高さを変え、まばたきは目を一瞬つぶす。
- 動き: ふだんは止まって立つ(呼吸だけ)。話す人はうなずき+右手の手ぶり、聞く人は話す人に顔を向けて相づち。
  ブースではカイトの右手を IK でボタンまで伸ばし、人差し指で押す。
"""
import json
import math
import os
import random
import shutil
import sys
import time

import bpy
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
sys.path.insert(0, os.path.join(ROOT, "src", "three_d"))
import room3d  # noqa: E402
import stage3d as S  # noqa: E402

BLEND = 0.45
HEAD = 1.3      # 頭を体より少し大きくして、フィギュアらしい比率にする

# 体の作り(高さ m、肩幅の倍率、色)
SKIN = (0.80, 0.60, 0.48)
FIG = {   # 服・髪の色は 2D 版(cast.py)の配色に合わせる
    "Kaito": dict(h=1.74, w=1.0, top=(0.03, 0.04, 0.09), sleeve="long", bottom=(0.16, 0.14, 0.11), legs="pants",
                  shoe=(0.15, 0.09, 0.05), hair=(0.015, 0.015, 0.018)),
    "Goto": dict(h=1.82, w=1.30, top=(0.24, 0.025, 0.025), sleeve="long", bottom=(0.03, 0.03, 0.035), legs="pants",
                 shoe=(0.02, 0.02, 0.02), hair=(0.02, 0.018, 0.018)),
    "Haruki": dict(h=1.78, w=1.05, top=(0.90, 0.55, 0.03), sleeve="long", bottom=(0.06, 0.07, 0.10), legs="pants",
                   shoe=(0.6, 0.05, 0.05), hair=(0.85, 0.62, 0.15)),
    "Reika": dict(h=1.68, w=0.88, top=(0.025, 0.025, 0.035), sleeve="long", bottom=(0.025, 0.025, 0.035), legs="skirt",
                  shoe=(0.02, 0.02, 0.02), hair=(0.008, 0.007, 0.008)),
    "Jin": dict(h=1.62, w=0.95, top=(0.27, 0.15, 0.07), sleeve="long", bottom=(0.12, 0.09, 0.06), legs="pants",
                shoe=(0.03, 0.03, 0.03), hair=(0.78, 0.78, 0.80)),
    "Yuki": dict(h=1.62, w=0.88, top=(0.80, 0.82, 0.86), sleeve="short", bottom=(0.20, 0.42, 0.48), legs="pants",
                 shoe=(0.85, 0.85, 0.85), hair=(0.12, 0.05, 0.025)),
    "Sawada": dict(h=1.72, w=0.92, top=(0.17, 0.18, 0.22), sleeve="long", bottom=(0.17, 0.18, 0.22), legs="pants",
                   shoe=(0.10, 0.06, 0.03), hair=(0.045, 0.045, 0.05)),
    "Mako": dict(h=1.52, w=0.82, top=(0.87, 0.39, 0.51), sleeve="short", bottom=(0.22, 0.32, 0.52), legs="shorts",
                 shoe=(0.9, 0.9, 0.9), hair=(0.010, 0.008, 0.010)),
}
# 髪の形: (中心(頭の半径 R 単位、z は頭の中心から), 半径(R 単位)) の楕円体の並び。
# 「とげ」は (根元, 先, 太さ) の細長い楕円体(ハルキのツンツン頭、カイトのはね毛)
_CAP = ((0, 0.05, 0.28), (1.04, 1.04, 0.95))
HAIR = {
    "Kaito": [_CAP, ((0, 0.10, 0.55), (0.98, 0.98, 0.70))],
    "Goto": [((0, 0.20, 0.42), (1.04, 1.00, 0.84)), ((0, 0.55, 0.05), (0.98, 0.55, 0.80))],   # オールバック
    "Haruki": [((0, 0.10, 0.40), (1.02, 1.00, 0.85))],
    "Reika": [_CAP, ((0, 0.45, -0.55), (1.02, 0.62, 1.25))],               # 黒のロング
    "Jin": [((0.80, 0.30, -0.05), (0.28, 0.60, 0.40)), ((-0.80, 0.30, -0.05), (0.28, 0.60, 0.40)),
            ((0, 0.70, 0.0), (0.75, 0.40, 0.45))],                        # 白髪、横と後ろだけ
    "Yuki": [_CAP, ((0, 1.05, 0.35), (0.32, 0.32, 0.32)), ((0, 1.20, -0.15), (0.22, 0.22, 0.55))],   # ポニーテール
    "Sawada": [((0.10, 0.08, 0.40), (1.02, 1.0, 0.80))],                  # 短い七三
    "Mako": [_CAP, ((0, 0.20, 0.0), (1.06, 1.0, 0.95))],
}
SPIKES = {
    "Haruki": [((0, -0.3, 0.75), (0, -0.75, 1.35), 0.26), ((0.45, -0.1, 0.75), (0.85, -0.3, 1.30), 0.24),
               ((-0.45, -0.1, 0.75), (-0.85, -0.3, 1.30), 0.24), ((0, 0.4, 0.85), (0, 0.5, 1.50), 0.26),
               ((0.55, 0.4, 0.6), (1.10, 0.6, 1.05), 0.22), ((-0.55, 0.4, 0.6), (-1.10, 0.6, 1.05), 0.22),
               ((0.25, 0.0, 0.9), (0.40, -0.1, 1.55), 0.22), ((-0.25, 0.0, 0.9), (-0.40, -0.1, 1.55), 0.22)],
    "Kaito": [((0.2, 0.3, 0.9), (0.45, 0.45, 1.30), 0.14), ((-0.1, 0.4, 0.9), (-0.25, 0.75, 1.25), 0.14),
              ((0.0, -0.4, 0.75), (0.25, -0.85, 0.80), 0.12)],
    "Mako": [((0.75, 0.40, -0.2), (0.95, 0.55, -1.25), 0.20), ((-0.75, 0.40, -0.2), (-0.95, 0.55, -1.25), 0.20)],   # 低い二つ結び
}
H = {}   # 名前 -> dict(rig, objs, head_objs, parts, ik)


# ---- 形 --------------------------------------------------------------------------------------------
def _mat(name, color, rough=0.8):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Specular IOR Level"].default_value = 0.2    # 部屋の赤い照り返しを抑える
    return m


def _parent(obj, rig, bone):
    mw = obj.matrix_world.copy()
    obj.parent = rig
    obj.parent_type = "BONE"
    obj.parent_bone = bone
    bpy.context.view_layer.update()
    obj.matrix_world = mw


def _blob(name, p0, p1, r, mat, rig, bone, ry=None):
    """p0→p1 に沿った楕円体(丸い手足)。"""
    p0, p1 = Vector(p0), Vector(p1)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=12, radius=1.0)
    o = bpy.context.object
    o.name = name
    bpy.ops.object.shade_smooth()
    d = p1 - p0
    ln = d.length
    rot = Vector((0, 0, 1)).rotation_difference(d.normalized()).to_matrix().to_4x4()
    o.matrix_world = Matrix.Translation((p0 + p1) / 2) @ rot @ Matrix.Diagonal((r, ry or r, ln / 2 + r * 0.6, 1))
    o.data.materials.append(mat)
    _parent(o, rig, bone)
    return o


def _box(name, center, size, mat, rig, bone, bevel=0.05):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=center)
    o = bpy.context.object
    o.name = name
    o.scale = size
    bpy.ops.object.transform_apply(scale=True)
    m = o.modifiers.new("bev", "BEVEL")
    m.width = bevel
    m.segments = 5
    bpy.ops.object.shade_smooth()
    o.data.materials.append(mat)
    _parent(o, rig, bone)
    return o


def _ell(name, center, radii, mat, rig, bone, apply=False):
    """軸のそろった楕円体。apply=True なら大きさを形に焼き込む(あとで回すとき用)。"""
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, radius=1.0, location=center)
    o = bpy.context.object
    o.name = name
    o.scale = radii
    if apply:
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    bpy.ops.object.shade_smooth()
    o.data.materials.append(mat)
    _parent(o, rig, bone)
    return o


def _torus(name, loc, major, minor, mat, rig, bone, rot=(90, 0, 0), scale=(1, 1, 1)):
    bpy.ops.mesh.primitive_torus_add(major_radius=major, minor_radius=minor, major_segments=40, minor_segments=10,
                                     location=loc, rotation=tuple(math.radians(a) for a in rot))
    o = bpy.context.object
    o.name = name
    o.scale = scale
    bpy.ops.object.shade_smooth()
    o.data.materials.append(mat)
    _parent(o, rig, bone)
    return o


def _accessories(name, c, k, R, cz, surf, rig):
    """人物ごとの目印になる小物(メガネ・ひげ・ネクタイ・ヘッドホンなど)。"""
    head, body = [], []
    if name in ("Reika", "Sawada"):          # メガネ
        fr = _mat(f"{name}_glass", (0.02, 0.02, 0.02) if name == "Reika" else (0.25, 0.20, 0.12), 0.3)
        ez = cz + 0.02 * R
        for sg in (1, -1):
            ex = sg * 0.36 * R
            head.append(_torus(f"{name}_lens{sg}", (ex, surf(ex, ez) - 0.06 * R, ez), 0.21 * R, 0.025 * R, fr, rig,
                               "head", scale=(1.0, 0.85 if name == "Reika" else 1.0, 1.0)))
        head.append(_blob(f"{name}_bridge", (-0.14 * R, surf(0, ez) - 0.05 * R, ez + 0.03 * R),
                          (0.14 * R, surf(0, ez) - 0.05 * R, ez + 0.03 * R), 0.022 * R, fr, rig, "head"))
    if name == "Jin":                        # 白いひげ+赤い蝶ネクタイ
        wm = _mat(f"{name}_must", c["hair"])
        mz = cz - 0.34 * R
        for sg in (1, -1):
            head.append(_blob(f"{name}_must{sg}", (sg * 0.04 * R, surf(0, mz) - 0.01 * R, mz),
                              (sg * 0.36 * R, surf(0.3 * R, mz) + 0.02 * R, mz - 0.08 * R), 0.075 * R, wm, rig, "head"))
        red = _mat(f"{name}_bow", (0.45, 0.02, 0.03), 0.5)
        for sg in (1, -1):
            body.append(_ell(f"{name}_bow{sg}", (sg * 0.035 * k, -0.075 * k, 1.405 * k), (0.035 * k, 0.015 * k, 0.025 * k),
                             red, rig, "spine"))
    if name == "Sawada":                     # ネクタイ
        tie = _mat(f"{name}_tie", (0.03, 0.07, 0.30), 0.5)
        body.append(_box(f"{name}_tie", (0, -0.093 * k, 1.27 * k), (0.045 * k, 0.012 * k, 0.26 * k), tie, rig, "spine",
                         0.004 * k))
        body.append(_ell(f"{name}_knot", (0, -0.095 * k, 1.405 * k), (0.028 * k, 0.015 * k, 0.025 * k), tie, rig, "spine"))
    if name == "Goto":                       # 金のネックレス
        gold = _mat(f"{name}_gold", (0.9, 0.62, 0.15), 0.25)
        gold.node_tree.nodes["Principled BSDF"].inputs["Metallic"].default_value = 1.0
        body.append(_torus(f"{name}_chain", (0, -0.035 * k, 1.405 * k), 0.085 * k, 0.006 * k, gold, rig, "spine",
                           rot=(-25, 0, 0)))
    if name == "Haruki":                     # パーカーのフード
        hood = _mat(f"{name}_hood", c["top"])
        body.append(_ell(f"{name}_hood", (0, 0.10 * k, 1.42 * k), (0.14 * k, 0.06 * k, 0.07 * k), hood, rig, "spine"))
    if name == "Yuki":                       # 胸ポケットのペン(看護師)
        pen = _mat(f"{name}_pen", (0.5, 0.03, 0.03), 0.4)
        body.append(_box(f"{name}_pen", (0.085 * k, -0.095 * k, 1.33 * k), (0.008 * k, 0.008 * k, 0.07 * k), pen, rig,
                         "spine", 0.003 * k))
    return dict(head=head, body=body)


TEX = None   # 命札の絵(main で anim.json の tex_dir から決める)


def _add_tag(name, k, rig):
    """首から下げる木の札「命札」。胸の前に置き、ひもを首の後ろへ回す。"""
    y = -0.098 * k
    z = 1.25 * k
    wood = S._img_mat(f"{name}_tagm", os.path.join(TEX, "tag.png"), rough=0.7)
    bpy.ops.mesh.primitive_cube_add(location=(0, y - 0.006 * k, z))
    tag = bpy.context.object
    tag.name = f"{name}_tag"
    tag.scale = (0.045 * k, 0.005 * k, 0.065 * k)
    bpy.ops.object.transform_apply(scale=True)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.cube_project(cube_size=0.13 * k, correct_aspect=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    S._front_uv(tag)
    tag.data.materials.append(wood)
    _parent(tag, rig, "spine")
    cord = _mat(f"{name}_cord", (0.25, 0.18, 0.1), 0.8)
    objs = [tag]
    for sg in (1, -1):
        a = (sg * 0.03 * k, y - 0.004 * k, z + 0.06 * k)
        b = (sg * 0.065 * k, -0.01 * k, 1.44 * k)
        objs.append(_blob(f"{name}_cord{sg}", a, b, 0.004 * k, cord, rig, "spine"))
    return objs


def build_figure(name):
    c = FIG[name]
    k = c["h"] / 1.70
    w = c["w"]
    skin_c = c.get("skin", SKIN)
    skin, top, bot, shoe, hair = (_mat(f"{name}_{n}", col) for n, col in
                                  (("skin", skin_c), ("top", c["top"]), ("bot", c["bottom"]), ("shoe", c["shoe"]),
                                   ("hair", c["hair"])))
    # 骨組み(人物は -Y を向く。L = 人物の左 = +X)
    arm = bpy.data.armatures.new(name + "_arm")
    rig = bpy.data.objects.new(name + "_rig", arm)
    bpy.context.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    eb = arm.edit_bones
    sx = 0.19 * w

    def bone(n, h, t, parent=None, conn=False):
        b = eb.new(n)
        b.head = Vector(h) * k
        b.tail = Vector(t) * k
        if parent:
            b.parent = eb[parent]
            b.use_connect = conn
        return b

    bone("hips", (0, 0, 0.92), (0, 0, 1.05))
    bone("spine", (0, 0, 1.05), (0, 0, 1.42), "hips", True)
    bone("neck", (0, 0, 1.42), (0, 0, 1.52), "spine", True)
    bone("head", (0, 0, 1.52), (0, 0, 1.76), "neck", True)
    for s, sg in (("L", 1), ("R", -1)):
        bone(f"upper.{s}", (sg * sx, 0, 1.39), (sg * (sx + 0.02), 0, 1.11), "spine")
        bone(f"fore.{s}", (sg * (sx + 0.02), 0, 1.11), (sg * (sx + 0.03), 0, 0.86), f"upper.{s}", True)
        bone(f"hand.{s}", (sg * (sx + 0.03), 0, 0.86), (sg * (sx + 0.03), 0, 0.77), f"fore.{s}", True)
        bone(f"thigh.{s}", (sg * 0.09 * w, 0, 0.92), (sg * 0.09 * w, 0, 0.50), "hips")
        bone(f"shin.{s}", (sg * 0.09 * w, 0, 0.50), (sg * 0.09 * w, 0, 0.08), f"thigh.{s}", True)
    bpy.ops.object.mode_set(mode="OBJECT")
    objs = []
    head_objs = []

    def K(v):
        return Vector(v) * k

    # 胴・腰
    objs.append(_box(f"{name}_torso", K((0, 0, 1.22)), (0.31 * w * k, 0.18 * k, 0.44 * k), top, rig, "spine", 0.075 * k))
    if c["legs"] == "skirt":
        objs.append(_blob(f"{name}_skirt", K((0, 0, 1.00)), K((0, 0, 0.58)), 0.17 * w * k, bot, rig, "hips", 0.12 * k))
    else:
        objs.append(_box(f"{name}_pelvis", K((0, 0, 0.96)), (0.33 * w * k, 0.19 * k, 0.16 * k), bot, rig, "hips",
                         0.06 * k))
    objs.append(_blob(f"{name}_neck", K((0, 0.0, 1.42)), K((0, 0.0, 1.53)), 0.05 * k * max(1.0, w * 0.9), skin, rig,
                      "neck"))
    for s, sg in (("L", 1), ("R", -1)):
        x = sg * sx
        up_mat = top
        lo_mat = top if c["sleeve"] == "long" else skin
        objs.append(_blob(f"{name}_up.{s}", (x * k, 0, 1.38 * k), ((x + sg * 0.02) * k, 0, 1.12 * k), 0.045 * k * w ** 0.5,
                          up_mat, rig, f"upper.{s}"))
        objs.append(_blob(f"{name}_lo.{s}", ((x + sg * 0.02) * k, 0, 1.10 * k), ((x + sg * 0.03) * k, 0, 0.88 * k),
                          0.038 * k * w ** 0.5, lo_mat, rig, f"fore.{s}"))
        objs.append(_blob(f"{name}_hand.{s}", ((x + sg * 0.03) * k, 0, 0.86 * k), ((x + sg * 0.03) * k, 0, 0.79 * k),
                          0.036 * k, skin, rig, f"hand.{s}", 0.022 * k))
        lx = sg * 0.09 * w * k
        th_mat = bot if c["legs"] == "pants" else (bot if c["legs"] == "shorts" else skin)
        sh_mat = bot if c["legs"] == "pants" else skin
        if c["legs"] == "shorts":
            objs.append(_blob(f"{name}_th.{s}", (lx, 0, 0.92 * k), (lx, 0, 0.74 * k), 0.07 * k * w ** 0.5, bot, rig,
                              f"thigh.{s}"))
            objs.append(_blob(f"{name}_th2.{s}", (lx, 0, 0.76 * k), (lx, 0, 0.52 * k), 0.058 * k, skin, rig,
                              f"thigh.{s}"))
        else:
            objs.append(_blob(f"{name}_th.{s}", (lx, 0, 0.90 * k), (lx, 0, 0.52 * k), 0.068 * k * w ** 0.5, th_mat, rig,
                              f"thigh.{s}"))
        objs.append(_blob(f"{name}_sh.{s}", (lx, 0, 0.50 * k), (lx, 0, 0.11 * k), 0.052 * k * w ** 0.5, sh_mat, rig,
                          f"shin.{s}"))
        objs.append(_box(f"{name}_shoe.{s}", (lx, -0.04 * k, 0.04 * k), (0.10 * k, 0.25 * k, 0.08 * k), shoe, rig,
                         f"shin.{s}", 0.035 * k))
    # 右手の人差し指(ボタンを押すときだけ見せる)
    hx = -(sx + 0.03) * k
    finger = _blob(f"{name}_finger.R", (hx, -0.005 * k, 0.79 * k), (hx, -0.005 * k, 0.725 * k), 0.011 * k, skin, rig,
                   "hand.R")
    finger.hide_render = True
    objs.append(finger)
    # 頭: 肌色の丸い頭に、点の目・眉・口・鼻・髪をコードの形で付ける(写真は使わない)
    hk = HEAD * k
    R = 0.095 * hk
    cz = 1.47 * k + 1.1 * R    # 首を短く見せるため少し下げる
    hrx, hry, hrz = 0.95 * R, 1.0 * R, 1.1 * R
    head = _ell(f"{name}_head", (0, 0, cz), (hrx, hry, hrz), skin, rig, "head")
    objs.append(head)
    head_objs.append(head)

    def surf(x, z):   # 頭の表面(前)の y
        q = 1 - (x / hrx) ** 2 - ((z - cz) / hrz) ** 2
        return -hry * math.sqrt(max(q, 0.0))

    eye_m = _mat(f"{name}_eye", (0.02, 0.02, 0.025), 0.15)
    eye_m.node_tree.nodes["Principled BSDF"].inputs["Specular IOR Level"].default_value = 0.8
    mouth_m = _mat(f"{name}_mouth", (0.10, 0.015, 0.02), 0.5)
    brow_m = _mat(f"{name}_brow", tuple(x * 0.7 for x in c["hair"]) if name != "Sawada" else (0.30, 0.22, 0.17))
    parts = dict(eyes=[], brows=[], mouth=None)
    for sg in (1, -1):
        ex, ez = sg * 0.36 * R, cz + 0.02 * R
        e = _ell(f"{name}_eye{sg}", (ex, surf(ex, ez) + 0.02 * R, ez), (0.085 * R, 0.06 * R, 0.13 * R), eye_m, rig, "head")
        parts["eyes"].append((e, e.matrix_basis.copy()))
        bx, bz = sg * 0.38 * R, cz + 0.24 * R
        br = _ell(f"{name}_brow{sg}", (bx, surf(bx, bz) - 0.01 * R, bz), (0.17 * R, 0.05 * R, (0.05 if name == "Goto" else 0.035) * R), brow_m, rig,
                  "head", apply=True)
        parts["brows"].append((br, br.matrix_basis.copy(), sg))
        head_objs += [e, br]
        objs += [e, br]
    mz = cz - 0.50 * R
    mo = _ell(f"{name}_mouth", (0, surf(0, mz) + 0.018 * R, mz), (0.17 * R, 0.035 * R, 0.10 * R), mouth_m, rig, "head")
    parts["mouth"] = (mo, mo.matrix_basis.copy())
    nz = cz - 0.20 * R
    nose = _ell(f"{name}_nose", (0, surf(0, nz) + 0.01 * R, nz), (0.07 * R, 0.07 * R, 0.09 * R), skin, rig, "head")
    for sg in (1, -1):   # 耳
        ear = _ell(f"{name}_ear{sg}", (sg * 0.93 * R, 0.05 * R, cz - 0.05 * R), (0.07 * R, 0.06 * R, 0.15 * R), skin,
                   rig, "head")
        objs.append(ear)
        head_objs.append(ear)
    objs += [mo, nose]
    head_objs += [mo, nose]
    for i, (ctr, rad) in enumerate(HAIR[name]):
        h_ = _ell(f"{name}_hair{i}", (ctr[0] * R, ctr[1] * R, cz + ctr[2] * R), tuple(r * R for r in rad), hair, rig,
                  "head")
        objs.append(h_)
        head_objs.append(h_)
    for i, (p0, p1, r_) in enumerate(SPIKES.get(name, [])):
        sp = _blob(f"{name}_spike{i}", (p0[0] * R, p0[1] * R, cz + p0[2] * R), (p1[0] * R, p1[1] * R, cz + p1[2] * R),
                   r_ * R, hair, rig, "head")
        objs.append(sp)
        head_objs.append(sp)
    acc = _accessories(name, c, k, R, cz, surf, rig)
    objs += acc["body"] + acc["head"]
    head_objs += acc["head"]
    objs += _add_tag(name, k, rig)
    # IK(ブースの手)
    ik = {}
    for s in ("L", "R"):
        tgt = bpy.data.objects.new(f"{name}_ik.{s}", None)
        bpy.context.collection.objects.link(tgt)
        con = rig.pose.bones[f"hand.{s}"].constraints.new("IK")
        con.target = tgt
        con.chain_count = 3
        con.influence = 0.0
        ik[s] = (tgt, con)
    for pb in rig.pose.bones:
        pb.rotation_mode = "QUATERNION"
    H[name] = dict(rig=rig, objs=objs, head_objs=head_objs, parts=parts, ik=ik, finger=finger, k=k)


# ---- ポーズ --------------------------------------------------------------------------------------------
def smooth(u):
    u = max(0.0, min(1.0, u))
    return u * u * (3 - 2 * u)


def lerp(a, b, u):
    return a + (b - a) * u


def noise(t, seed, freqs=(0.37, 0.61, 1.13)):
    r = random.Random(seed)
    return sum(math.sin(t * f * 2 * math.pi + r.uniform(0, 6.28)) for f in freqs) / len(freqs)


def rot(rig, bone, deg, axis):
    """ボーンを、人物のローカル軸(X: 横、Y: 前後、Z: 上)まわりに、ボーンの根元を中心に回す。
    X の正 = 下向きのボーンの先が後ろへ(前へ出すときは負)。Z の正 = 人物の左へ向く。"""
    if abs(deg) < 1e-4:
        return
    pb = rig.pose.bones[bone]
    bpy.context.view_layer.update()
    m = pb.matrix.copy()
    h = m.to_translation()
    pb.matrix = Matrix.Translation(h) @ Matrix.Rotation(math.radians(deg), 4, axis) @ Matrix.Translation(-h) @ m


# ポーズ: (骨, 角度, 軸) の並び
POSES = {
    "relaxed": [("upper.L", 6, "Y"), ("upper.R", -6, "Y")],
    "arms_cross": [("upper.L", -12, "X"), ("upper.R", -12, "X"), ("fore.L", -80, "X"), ("fore.R", -80, "X"),
                   ("fore.L", -35, "Z"), ("fore.R", 35, "Z")],
    "hands_up": [("upper.L", -120, "X"), ("upper.R", -120, "X"), ("upper.L", 20, "Y"), ("upper.R", -20, "Y")],
    "point": [("upper.L", 6, "Y"), ("upper.R", -80, "X")],
    "hand_chin": [("upper.L", 6, "Y"), ("upper.R", -25, "X"), ("fore.R", -125, "X"), ("fore.R", 15, "Z")],
    "shrug": [("upper.L", 25, "Y"), ("upper.R", -25, "Y"), ("fore.L", -70, "X"), ("fore.R", -70, "X")],
    "cards": [("upper.L", -10, "X"), ("upper.R", -10, "X"), ("fore.L", -70, "X"), ("fore.R", -70, "X"),
              ("fore.L", -15, "Z"), ("fore.R", 15, "Z")],
    "fist": [("upper.L", 6, "Y"), ("upper.R", -15, "X"), ("fore.R", -95, "X")],
    "shout": [("upper.L", 14, "Y"), ("upper.R", -14, "Y")],
    "slump": [("upper.L", 4, "Y"), ("upper.R", -4, "Y"), ("neck", 20, "X"), ("head", 12, "X")],
    # 人物ごとのくせ(ふだんの立ち方)
    "clasp": [("upper.L", -16, "X"), ("upper.R", -16, "X"), ("upper.L", -3, "Y"), ("upper.R", 3, "Y"),
              ("fore.L", -60, "X"), ("fore.R", -60, "X"), ("fore.L", -32, "Z"), ("fore.R", 32, "Z")],
    "behind": [("upper.L", 32, "X"), ("upper.R", 32, "X"), ("upper.L", -4, "Y"), ("upper.R", 4, "Y"),
               ("fore.L", -22, "X"), ("fore.R", -22, "X"), ("fore.L", -50, "Z"), ("fore.R", 50, "Z")],
    "hips": [("upper.L", 38, "Y"), ("upper.R", -38, "Y"), ("upper.L", 12, "X"), ("upper.R", 12, "X"),
             ("fore.L", -80, "Y"), ("fore.R", 80, "Y")],
    "pockets": [("upper.L", 10, "X"), ("upper.R", 10, "X"), ("upper.L", 9, "Y"), ("upper.R", -9, "Y"),
                ("fore.L", -25, "X"), ("fore.R", -25, "X"), ("fore.L", -14, "Y"), ("fore.R", 14, "Y")],
    # 気持ちの出る形
    "guard": [("upper.L", -28, "X"), ("upper.R", -28, "X"), ("fore.L", -115, "X"), ("fore.R", -115, "X"),
              ("fore.L", -30, "Z"), ("fore.R", 30, "Z"), ("spine", 5, "X")],
    "fists": [("upper.L", 12, "Y"), ("upper.R", -12, "Y"), ("upper.L", -8, "X"), ("upper.R", -8, "X"),
              ("fore.L", -45, "X"), ("fore.R", -45, "X")],
}
# ふだんの立ち方(台本でポーズの指定がないとき)
HABIT = {"Kaito": "relaxed", "Goto": "pockets", "Haruki": "hips", "Reika": "arms_cross", "Jin": "behind",
         "Yuki": "clasp", "Sawada": "clasp", "Mako": "clasp"}
# 話すときの手ぶりの大きさ・両手を使うか
GEST = {"Kaito": (1.0, False), "Goto": (1.25, False), "Haruki": (1.6, True), "Reika": (0.9, False),
        "Jin": (0.7, False), "Yuki": (0.9, True), "Sawada": (0.8, True), "Mako": (0.5, True)}


def eff_pose(name, sp):
    """台本のポーズ。指定がなければ、表情に合う形 → その人のくせ。"""
    p = sp.get("pose")
    if p and p != "relaxed":
        return p
    e = sp.get("expr")
    if e in ("fear", "wide"):
        return "guard"
    if e in ("angry", "shout"):
        return "fists"
    if e in ("sad", "down"):
        return "clasp"
    return HABIT.get(name, "relaxed")


def apply_pose(rig, pose, w=1.0):
    for b, deg, ax in POSES.get(pose, POSES["relaxed"]):
        rot(rig, b, deg * w, ax)


def head_point(name):
    rig = H[name]["rig"]
    pb = rig.pose.bones["head"]
    return rig.matrix_world @ (pb.head + (pb.tail - pb.head) * 0.45)


def facing(name):
    return (H[name]["rig"].matrix_world.to_3x3() @ Vector((0, -1, 0))).normalized()


BROW = {"angry": -20, "stern": -12, "tense": -10, "sad": 18, "fear": 20, "down": 14, "wide": 6, "shout": -16}
EYE = {"wide": 1.35, "fear": 1.25, "shout": 1.15, "smirk": 0.8, "grin": 0.85, "smile": 0.85, "angry": 0.9}


def set_face(name, state, expr=None):
    """口(開け閉め)・まばたき・表情(眉の角度、目の大きさ)。形の大きさを変えるだけ。"""
    p = H[name]["parts"]
    es = 0.12 if state == "blink" else EYE.get(expr, 1.0)
    for o, base in p["eyes"]:
        o.matrix_basis = base @ Matrix.Diagonal((1.0, 1.0, es, 1.0))
    ang = BROW.get(expr, 0.0)
    for o, base, sg in p["brows"]:
        lift = Matrix.Translation((0, 0, 0.004 if expr in ("wide", "fear") else 0.0))
        o.matrix_basis = lift @ base @ Matrix.Rotation(math.radians(ang * sg), 4, "Y")
    o, base = p["mouth"]
    wide = 1.35 if expr in ("smile", "grin", "smirk") else 1.0
    if state == "open":
        sz = 1.8 if expr in ("shout", "wide") else 1.4
        sx = 0.85
    else:
        sz = 0.30
        sx = wide
    o.matrix_basis = base @ Matrix.Diagonal((sx, 1.0, sz, 1.0))


def blink(name, t):
    r = random.Random(sum(map(ord, name)) * 7)
    x = r.uniform(0, 2.0)
    while x < t + 1:
        if x <= t < x + 0.13:
            return True
        x += r.uniform(2.2, 5.0)
    return False


FINGER_TIP = {"hover_red": S.RED_BTN + Vector((0.0, -0.02, 0.07)), "press_red": S.RED_BTN + Vector((0.0, -0.01, 0.012)),
              "hover_black": S.BLACK_BTN + Vector((0.0, -0.02, 0.07)),
              "press_black": S.BLACK_BTN + Vector((0.0, -0.01, 0.012))}


def pose_person(name, a, b, u, t, extra):
    d = H[name]
    rig = d["rig"]
    k = d["k"]
    seed = sum(map(ord, name))
    lie = b.get("lie", False)
    pa, pb_ = a.get("pos", b["pos"]), b["pos"]
    ra, rb = a.get("rot", b.get("rot", 0)), b.get("rot", 0)
    if a.get("lie", False) != lie:
        pa, ra = pb_, rb
    x, y = lerp(pa[0], pb_[0], u), lerp(pa[1], pb_[1], u)
    r = lerp(ra, rb, u)
    if lie:
        rig.location = (x, y, 0.13 * k)
        rig.rotation_euler = (math.radians(-90), 0.0, math.radians(r))
    else:
        rig.location = (x, y, 0.0)
        rig.rotation_euler = (0.0, 0.0, math.radians(r))
    for o in d["objs"]:
        if o is not d["finger"]:
            o.hide_render = False
    for pbn in rig.pose.bones:
        pbn.matrix_basis = Matrix.Identity(4)
    for s in ("L", "R"):
        d["ik"][s][1].influence = 0.0
    bpy.context.view_layer.update()
    pose_a, pose_b = eff_pose(name, a), eff_pose(name, b)
    tw = extra.get("talk_w", 0.0)
    gs, both = GEST.get(name, (1.0, False))
    # 話すときは、くせの形(腕組み・腰に手など)をほどいて手ぶりをする
    free = (pose_b == HABIT.get(name) or pose_b in ("relaxed", "fists", "clasp")) and not b.get("booth")
    keep = 1.0 - (0.9 * tw if free and pose_b != "relaxed" else 0.0)
    if lie:
        apply_pose(rig, "relaxed")
    elif pose_a == pose_b or u >= 1:
        apply_pose(rig, pose_b, keep)
    else:
        apply_pose(rig, pose_a, (1 - smooth(u)) * keep)
        apply_pose(rig, pose_b, smooth(u) * keep)
    # 表情が「驚き・恐怖・叫び」に変わった瞬間は、体がびくっと動く
    since = extra.get("since", 9.0)
    if not lie and b.get("expr") in ("wide", "fear", "shout") and a.get("expr") != b.get("expr") and since < 0.7:
        j = math.sin(math.pi * since / 0.7)
        back = -1 if b.get("expr") == "shout" else 1
        f = facing(name)
        rig.location = Vector(rig.location) - f * (0.06 * j * back)
        rot(rig, "spine", 9 * j * back, "X")
        rot(rig, "neck", 6 * j * back, "X")
    # 呼吸
    br = math.sin(t * 2 * math.pi / (3.8 + (seed % 7) * 0.15) + seed)
    rot(rig, "spine", -0.6 * br, "X")
    # 気持ち: 怖い・悲しいときは少し背を丸める
    sad = lambda sp: 1.0 if sp.get("expr") in ("fear", "sad", "down") else 0.0  # noqa: E731
    hunch = lerp(sad(a), sad(b), u)
    if hunch and not lie:
        rot(rig, "spine", 4 * hunch, "X")
        rot(rig, "neck", 7 * hunch, "X")
    # 話すとき: 体を少し乗り出し、右手で手ぶり(声の強さに合わせて上下)
    if tw > 0 and not b.get("booth") and not lie and (free or pose_b in ("shout", "slump")):
        amp = extra.get("amp", 0.5)
        g = tw * (0.6 + 0.4 * amp) * gs
        beat = 0.5 + 0.5 * math.sin(t * 2.3 + seed)
        rot(rig, "spine", -3 * tw, "X")
        rot(rig, "spine", 4 * tw * noise(t * 0.5, seed + 21), "Z")
        rot(rig, "upper.R", -(18 + 8 * beat) * g, "X")
        rot(rig, "fore.R", -(55 + 15 * noise(t * 0.7, seed + 5)) * g, "X")
        rot(rig, "fore.R", 18 * g, "Z")
        lw = g * (0.8 + 0.2 * noise(t * 0.6, seed + 9)) if both else g * max(0.0, noise(t * 0.4, seed + 9))
        rot(rig, "upper.L", -10 * lw, "X")
        rot(rig, "fore.L", -45 * lw, "X")
        rot(rig, "fore.L", -15 * lw, "Z")
    # ブース: 両手を台へ。右手は人差し指をボタンへ
    booth = b.get("booth")
    show_finger = False
    if booth and not lie:
        inv = rig.matrix_world.inverted()
        bx = S.BOOTH_X
        tl, cl = d["ik"]["L"]
        tl.location = Vector((bx - 0.40, 0.22, 1.08))
        cl.influence = 1.0
        tr, cr = d["ik"]["R"]
        tip_b = FINGER_TIP.get(booth)
        tip_a = FINGER_TIP.get(a.get("booth")) if a.get("booth") else None
        rest = Vector((bx + 0.24, 0.24, 1.08))
        pa_ = tip_a + Vector((0, -0.01, 0.075)) if tip_a is not None else rest
        pb2 = tip_b + Vector((0, -0.01, 0.075)) if tip_b is not None else rest
        tr.location = pa_.lerp(pb2, smooth(u))
        cr.influence = 1.0
        show_finger = tip_b is not None or tip_a is not None
        _ = inv
    d["finger"].hide_render = not show_finger
    # 頭: 指示の向き+視線の先+うなずき
    turn = lerp(a.get("head_turn", 0), b.get("head_turn", 0), u) + extra.get("look_yaw", 0.0)
    tilt = lerp(a.get("head_tilt", 0), b.get("head_tilt", 0), u) + extra.get("nod", 0.0)
    if not lie:
        rot(rig, "neck", turn * 0.4, "Z")
        rot(rig, "head", turn * 0.6, "Z")
        rot(rig, "head", tilt, "X")
    bpy.context.view_layer.update()


# ---- カメラ ---------------------------------------------------------------------------------------------
def cam_pose(c):
    if "close" in c:
        hp = head_point(c["close"]) + Vector((0, 0, c.get("dz", 0.0)))
        f = facing(c["close"])
        side = Vector((-f.y, f.x, 0)) * c.get("side", 0.15)
        loc = hp + f * c.get("dist", 1.3) + side
        return loc, hp + Vector((0, 0, c.get("aim_dz", -0.04) + 0.05)), c.get("lens", 85), c.get("fstop", 2.8), c["close"], None
    if "pov" in c:
        hp = head_point(c["pov"])
        f = facing(c["pov"])
        return hp + f * 0.12 + Vector((0, 0, 0.03)), Vector(c["target"]), c.get("lens", 28), c.get("fstop"), None, c["pov"]
    return Vector(c["loc"]), Vector(c["target"]), c.get("lens", 35), c.get("fstop", 4.0), None, None


def hide_blockers(who, cam_loc, subj):
    a = Vector((cam_loc.x, cam_loc.y))
    bb = Vector((subj.x, subj.y))
    ab = bb - a
    for name, d in H.items():
        if name == who or d["rig"].hide_render:
            continue
        p = Vector(d["rig"].location[:2])
        u = max(0.0, min(1.0, (p - a).dot(ab) / max(ab.length_squared, 1e-6)))
        if u < 0.92 and (a + ab * u - p).length < 0.6:
            for o in d["objs"]:
                o.hide_render = True


def same_cam(c1, c2):
    return json.dumps(c1, sort_keys=True) == json.dumps(c2, sort_keys=True)


# ---- 1カット -----------------------------------------------------------------------------------------
def render_cut(cut, cam, cfg):
    fps = cfg["fps"]
    segs = cut["segments"]
    n = max(1, int(round(cut["dur"] * fps)))
    out_dir = os.path.join(cfg["out"], cut["name"])
    os.makedirs(out_dir, exist_ok=True)
    cam_cache = {}
    sc = bpy.context.scene
    for f in range(0, n, cfg.get("every", 1)):
        out = os.path.join(out_dir, f"{f:05d}.png")
        if os.path.exists(out) and not cfg.get("force"):
            continue
        t = f / fps
        kseg = max(i for i, s in enumerate(segs) if s["t"] <= t + 1e-6)
        cur = segs[kseg]["shot"]
        prev = segs[kseg - 1]["shot"] if kseg > 0 and same_cam(segs[kseg - 1]["shot"]["cam"], cur["cam"]) else None
        u = smooth((t - segs[kseg]["t"]) / BLEND) if prev else 1.0
        if cur.get("board"):
            S.set_board(cur["board"])
        S.set_trap(cur.get("trap", False))
        S.set_red_lit(cur.get("lit", False))
        for nm, key in (("red_btn", "press_red"), ("black_btn", "press_black")):
            def pressed(sh):
                return any(pp.get("booth") == key for pp in sh.get("people", {}).values())
            pc = 1.0 if pressed(cur) else 0.0
            pp_ = (1.0 if pressed(prev) else 0.0) if prev else pc
            btn = bpy.data.objects[nm]
            if "z0" not in btn:
                btn["z0"] = btn.location.z
            btn.location.z = btn["z0"] - lerp(pp_, pc, u) * 0.012
        line = next((ln for ln in cut["lines"] if ln["start"] <= t < ln["end"] + 0.12), None)
        speaker = line["speaker"] if line else None
        people = cur.get("people", {})
        spk = people.get(speaker)
        for name in H:
            d = H[name]
            if name not in people:
                d["rig"].hide_render = True
                for o in d["objs"]:
                    o.hide_render = True
                continue
            d["rig"].hide_render = False
            b = people[name]
            a = prev["people"][name] if prev and name in prev.get("people", {}) else b
            extra = {"since": t - segs[kseg]["t"]}
            talking = line is not None and speaker == name
            # 話す人がいないとき: ときどき隣の人をちらっと見る(数秒に1回、1秒ほど)
            if spk is None and not b.get("lie") and not b.get("booth") and not b.get("head_turn") and len(people) > 1:
                sd = sum(map(ord, name))
                per = 4.5 + (sd % 5) * 0.6
                ph = (t + sd * 0.53) % per
                if ph < 1.4:
                    side_ = 1 if (int((t + sd * 0.53) / per) + sd) % 2 else -1
                    extra["look_yaw"] = 28 * side_ * math.sin(math.pi * ph / 1.4) ** 0.6
            if spk is not None and not talking and not b.get("lie") and not b.get("booth") \
                    and not b.get("head_turn") and not b.get("eyes"):
                me = Vector(b["pos"])
                fw = Vector((math.sin(math.radians(b.get("rot", 0))), -math.cos(math.radians(b.get("rot", 0)))))
                to = Vector(spk["pos"]) - me
                if to.length > 0.3:
                    ang = math.degrees(math.atan2(fw.x * to.y - fw.y * to.x, fw.dot(to)))
                    ang = max(-60, min(60, ang))
                    extra["look_yaw"] = ang * 0.8 * smooth((t - line["start"]) / 0.6)
                    sd = sum(map(ord, name))
                    ph = (t + sd * 0.37) % 2.9
                    if ph < 0.5 and (int((t + sd * 0.37) / 2.9) + sd) % 3 == 0:
                        extra["nod"] = 6.0 * math.sin(math.pi * ph / 0.5)
            state = "closed"
            if talking:
                env = line.get("env")
                amp = 0.6
                if env:
                    i = int((t - line["start"]) * 100)
                    amp = env[max(0, min(len(env) - 1, i))]
                    # 口: 声が出ているときだけ開く(短く開け閉めしすぎないよう、前後 40ms の最大で見る)
                    win = env[max(0, i - 4):i + 5] or [0]
                    if max(win) > 0.22:
                        state = "open"
                elif int(t * 8) % 2 == 0:
                    state = "open"
                extra["amp"] = amp
                extra["nod"] = extra.get("nod", 0.0) + 3.0 * amp * (0.5 + 0.5 * math.sin(t * 5.3 + len(name)))
            if blink(name, t) or b.get("expr") == "closed":
                state = "blink"
            tw = 0.0
            for ln in cut["lines"]:
                if ln["speaker"] == name:
                    tw = max(tw, smooth((t - ln["start"] + 0.35) / 0.6) * (1 - smooth((t - ln["end"] - 0.1) / 0.8)))
            extra["talk_w"] = tw
            pose_person(name, a, b, u, t, extra)
            set_face(name, state, b.get("expr"))
        if kseg not in cam_cache:
            cam_cache[kseg] = cam_pose(cur["cam"])
        loc, target, lens, fstop, who, pov = cam_cache[kseg]
        z0, z1 = cut.get("dolly", [1.0, 1.04])
        z = lerp(z0, z1, smooth(t / max(cut["dur"], 0.1)) * 0.6 + (t / max(cut["dur"], 0.1)) * 0.4)
        cl = target + (loc - target) / z
        cam.location = cl + Vector((noise(t, 901), noise(t, 903), noise(t, 905))) * 0.005
        dvec = target - cam.location
        cam.rotation_euler = dvec.to_track_quat("-Z", "Y").to_euler()
        cam.data.lens = lens
        cam.data.dof.use_dof = fstop is not None
        cam.data.dof.focus_distance = dvec.length
        if fstop:
            cam.data.dof.aperture_fstop = fstop
        if who:
            hide_blockers(who, cam.location, head_point(who))
        if pov:
            for o in H[pov]["head_objs"]:
                o.hide_render = True
        sc.render.filepath = out
        bpy.ops.render.render(write_still=True)
        for g in range(f + 1, min(n, f + cfg.get("every", 1))):   # 間引いたコマは同じ絵で埋める(コマ撮り風)
            shutil.copyfile(out, os.path.join(out_dir, f"{g:05d}.png"))


def main():
    argv = sys.argv[sys.argv.index("--") + 1:]
    cfg = json.load(open(argv[0]))
    opt = dict(a.split("=", 1) for a in argv[1:] if "=" in a)
    only = set(opt["--only"].split(",")) if "--only" in opt else None
    cfg["every"] = int(opt.get("--every", 1))
    cfg["force"] = "--force" in argv
    cfg["out"] = opt.get("--out", os.path.join(ROOT, "assets", "output", "oseba_ichioku", "3d", "fig"))
    cuts = [c for c in cfg["cuts"] if only is None or c["name"] in only]
    T0 = time.time()
    S.build_world(cfg["board0"], cfg["tex_dir"])
    global TEX
    TEX = cfg["tex_dir"]
    for name in FIG:
        build_figure(name)
    room3d.render_settings(cfg.get("samples", 4))
    sc = bpy.context.scene
    sc.render.use_persistent_data = True
    sc.cycles.adaptive_threshold = 0.05
    sc.render.resolution_x, sc.render.resolution_y = cfg.get("res", [1280, 720])
    bpy.ops.object.camera_add()
    cam = bpy.context.object
    sc.camera = cam
    cam.data.clip_start = 0.03
    print(f"BUILD {time.time() - T0:.1f}s", flush=True)
    for c in cuts:
        t = time.time()
        render_cut(c, cam, cfg)
        print(f"CUT {c['name']} {time.time() - t:.1f}s", flush=True)
    print(f"ALL {time.time() - T0:.1f}s", flush=True)


main()
