"""モーションキャプチャ(CMU Graphics Lab Motion Capture Database)の動きを、MPFB の人物のリグに移す。
Blender の中で import する。

データ: Hugging Face の codepawl/cmu-mocap-glb(CMU のデータを標準的な人型の骨格に移した glb、24fps)。
  /home/user/tools/cmu_glb/<名前>.glb に置く(git には入れない。fetch() で取得)。
ライセンス: CMU のデータは無料で利用可(製品に含めてよい。データそのものの再販は不可)。docs/credits.md 参照。

移し方(リターゲット):
  元の骨格の各ボーンが「基本姿勢(T ポーズ)からワールドでどれだけ回ったか」(Δ)を求め、
  人物のボーンを、まず元の基本姿勢と同じ向きにそろえてから(Q)、同じだけ回す。
  ボーンのねじれ(ロール)の違いは、ワールドでの回転差で扱うので気にしなくてよい。
  腰の位置の動きは、脚の長さの比で縮めて移す。
"""
import math
import os
import urllib.request

import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector

GLB_DIR = "/home/user/tools/cmu_glb"
CACHE_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "assets", "output", "three_d", "mocap")
HF = "https://huggingface.co/datasets/codepawl/cmu-mocap-glb/resolve/main/engine/{n}/{n}.glb"
FPS = 24

# 人物のボーン -> 元の骨格のボーン(1つの元ボーンを、人物の2つのボーンに分けて使うところがある)
MAP = {"root": "pelvis",
       "spine05": "spine_01", "spine04": "spine_01", "spine03": "spine_02", "spine02": "spine_03", "spine01": "spine_03",
       "neck01": "neck_01", "neck02": "neck_01", "neck03": "neck_01", "head": "Head"}
for s, t in (("L", "l"), ("R", "r")):
    MAP.update({f"upperleg01.{s}": f"thigh_{t}", f"upperleg02.{s}": f"thigh_{t}",
                f"lowerleg01.{s}": f"calf_{t}", f"lowerleg02.{s}": f"calf_{t}", f"foot.{s}": f"foot_{t}",
                f"clavicle.{s}": f"clavicle_{t}", f"shoulder01.{s}": f"clavicle_{t}",
                f"upperarm01.{s}": f"upperarm_{t}", f"upperarm02.{s}": f"upperarm_{t}",
                f"lowerarm01.{s}": f"lowerarm_{t}", f"lowerarm02.{s}": f"lowerarm_{t}", f"wrist.{s}": f"hand_{t}"})
    for k, fn in ((1, "thumb"), (2, "index"), (3, "middle"), (4, "ring"), (5, "pinky")):
        for j in (1, 2, 3):
            MAP[f"finger{k}-{j}.{s}"] = f"{fn}_0{j}_{t}"


def fetch(name):
    path = os.path.join(GLB_DIR, name + ".glb")
    if not os.path.exists(path):
        os.makedirs(GLB_DIR, exist_ok=True)
        urllib.request.urlretrieve(HF.format(n=name), path)
    return path


def _load_source(name):
    """glb を読み込み、骨格(アーマチュア)と動き(アクション)を返す。メッシュは消す。"""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=fetch(name))
    new = [o for o in bpy.data.objects if o not in before]
    arm = [o for o in new if o.type == "ARMATURE"][0]
    for o in new:
        if o is not arm:
            bpy.data.objects.remove(o)
    arm.hide_render = True   # hide_viewport にすると動きが評価されないので、隠すのは描画だけ
    return arm


def _rot(m):
    return m.to_3x3().normalized()


def bake(name, rig, cache_key=None):
    """クリップ name を人物のリグ rig に移した、フレームごとのボーンの回転(basis の四元数)と腰の移動を返す。
    結果は npz にキャッシュする。戻り値: dict(bones=[名前], quat=(F, B, 4), loc=(F, 3), n=F)"""
    os.makedirs(CACHE_DIR, exist_ok=True)
    cp = os.path.join(CACHE_DIR, f"{name}__{cache_key or rig.name}.npz")
    if os.path.exists(cp):
        z = np.load(cp, allow_pickle=True)
        return dict(bones=list(z["bones"]), quat=z["quat"], loc=z["loc"], n=int(z["n"]))
    src = _load_source(name)
    act = src.animation_data.action
    f0, f1 = int(act.frame_range[0]), int(act.frame_range[1])
    sb = src.data.bones
    tb = rig.data.bones
    # 向きをそろえる: 元の骨格の正面(左右の太ももを結ぶ線と上方向から)のクリップ全体の平均を、人物の正面(-Y)へ
    acc = Vector((0, 0, 0))
    for f in range(f0, f1 + 1, 4):
        bpy.context.scene.frame_set(f)
        lat = src.pose.bones["thigh_l"].head - src.pose.bones["thigh_r"].head
        lat.z = 0
        if lat.length > 1e-4:
            acc += lat.normalized().cross(Vector((0, 0, 1)))
    fwd = acc.normalized()
    G = fwd.rotation_difference(Vector((0, -1, 0))).to_matrix()   # 元 -> 人物
    # 基本姿勢をそろえる回転 Q(人物のボーンの向き -> 元のボーンの向き)
    order = [b for b in tb if b.name in MAP or any(c.name in MAP for c in b.children_recursive)]
    mapped = [b.name for b in order if b.name in MAP and MAP[b.name] in sb]
    Q = {}
    for n in mapped:
        s = sb[MAP[n]]
        sd = (s.tail_local - s.head_local).normalized()   # 元の基本姿勢も -Y が正面
        td = (tb[n].tail_local - tb[n].head_local).normalized()
        Q[n] = td.rotation_difference(sd).to_matrix()
    src_rest = {n: _rot(sb[MAP[n]].matrix_local) for n in mapped}
    tgt_rest = {b.name: _rot(b.matrix_local) for b in order}
    pel_rest = sb["pelvis"].head_local.copy()
    scale = tb["root"].head_local.z / max(pel_rest.z, 1e-3)
    F = f1 - f0 + 1
    quat = np.zeros((F, len(mapped), 4))
    loc = np.zeros((F, 3))
    sc = bpy.context.scene
    for i, f in enumerate(range(f0, f1 + 1)):
        sc.frame_set(f)
        pose = {}   # 人物のボーンの、アーマチュア空間での回転(3x3)
        for b in order:
            n = b.name
            if n in MAP and MAP[n] in sb:
                sp = _rot(src.pose.bones[MAP[n]].matrix)
                pose[n] = G @ (sp @ src_rest[n].inverted()) @ Q[n] @ tgt_rest[n]
            else:
                p = b.parent
                pose[n] = pose[p.name] @ tgt_rest[p.name].inverted() @ tgt_rest[n] if p is not None and p.name in pose \
                    else tgt_rest[n]
        for j, n in enumerate(mapped):
            b = tb[n]
            if b.parent is not None and b.parent.name in pose:
                p = b.parent.name
                basis = tgt_rest[n].inverted() @ tgt_rest[p] @ pose[p].inverted() @ pose[n]
            else:
                basis = tgt_rest[n].inverted() @ pose[n]
            quat[i, j] = basis.to_quaternion()[:]
        # 腰の位置(人物のアーマチュア空間での、基本姿勢からのずれ)
        d = G @ (src.pose.bones["pelvis"].head - pel_rest) * scale
        loc[i] = d[:]
    bpy.data.objects.remove(src)
    np.savez(cp, bones=np.array(mapped, dtype=object), quat=quat, loc=loc, n=F)
    return dict(bones=mapped, quat=quat, loc=loc, n=F)


def _slerp_arr(a, b, u):
    out = []
    for qa, qb in zip(a, b):
        out.append(Quaternion(qa).slerp(Quaternion(qb), u))
    return out


def sample(clip, t, loop=True):
    """時刻 t(秒)のボーンの回転(Quaternion のリスト)と腰の移動(Vector)。フレームの間は補間する。"""
    n = clip["n"]
    x = t * FPS
    if loop:
        # 最後と最初をなめらかにつなぐため、往復(ピンポン)で回す
        period = 2 * (n - 1)
        x = x % period
        if x > n - 1:
            x = period - x
    else:
        x = max(0.0, min(n - 1.0, x))
    i = int(math.floor(x))
    j = min(n - 1, i + 1)
    u = x - i
    q = _slerp_arr(clip["quat"][i], clip["quat"][j], u)
    loc = Vector(clip["loc"][i]).lerp(Vector(clip["loc"][j]), u)
    return q, loc


def apply(rig, clip, q, loc, root_xy=0.0, loc0=None, weight=1.0):
    """サンプルした姿勢をリグに付ける。root_xy: 腰の水平移動をどれだけ使うか(0 ならその場)。
    loc0: 水平移動の基準(クリップの最初の位置)。weight<1 なら基本姿勢と混ぜる。"""
    pbs = rig.pose.bones
    for name, qq in zip(clip["bones"], q):
        pb = pbs[name]
        pb.rotation_mode = "QUATERNION"
        pb.rotation_quaternion = Quaternion().slerp(qq, weight) if weight < 1 else qq
    d = loc.copy()
    if loc0 is not None:
        d.x -= loc0.x
        d.y -= loc0.y
    d.x *= root_xy
    d.y *= root_xy
    d *= weight
    # root の basis の移動は、ボーンのローカル座標で与える
    rb = rig.data.bones["root"]
    pbs["root"].location = rb.matrix_local.to_3x3().inverted() @ d
