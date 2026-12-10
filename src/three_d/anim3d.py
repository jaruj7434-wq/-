"""3D アニメーション: カットごとの指示(JSON)から、1フレームずつ人物を動かして描く。
blender -b --python src/three_d/anim3d.py -- <anim.json> [--only=cut,cut] [--every=N]

静止画を並べるのではなく、毎フレーム次のものを計算してポーズを付ける:
  - 立ち位置・ポーズ・表情は、指示の切り替わり(同じカメラのまま)でなめらかに移る(イージング)
  - 呼吸(胸)、重心のゆれ(腰・背骨)、頭の小さな揺れ … 人ごとに違う周期
  - まばたき(2〜5秒おき、seed 固定)、黒目の小さな動き
  - 口パク: セリフの母音(pyopenjtalk で読みを出す)と音声の大きさに合わせて口の形を変える
  - 話を聞いている人は、話している人の方へ顔と目を向ける。話す人は言葉に合わせて小さくうなずく
  - カメラはゆっくり寄る(ドリー)+ごく小さな手ぶれ

anim.json: {"tex_dir", "board0", "fps", "res", "samples", "cuts": [
   {"name", "dur", "out_dir",
    "segments": [{"t": 秒, "shot": shoot.py と同じ形(people / cam / board / lit / trap)}],
    "lines": [{"start", "end", "speaker": 英名 or null, "vowels": [[t0, t1, "a"], ...], "env": [100Hz の音量 0〜1] or null}],
    "dolly": [始めの寄り, 終わりの寄り]}]}
"""
import json
import math
import os
import shutil
import random
import sys
import time

import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import mocap3d as M  # noqa: E402
import mpfb_util as U  # noqa: E402
import room3d  # noqa: E402
import stage3d as S  # noqa: E402

BLEND = 0.45          # 同じカメラのまま指示が変わったとき、何秒かけて移るか
EXPR_BLEND = 0.28


# ---- 小道具 ------------------------------------------------------------------------------------
def smooth(u):
    u = max(0.0, min(1.0, u))
    return u * u * (3 - 2 * u)


def lerp(a, b, u):
    return a + (b - a) * u


def noise(t, seed, freqs=(0.37, 0.61, 1.13)):
    """なめらかな揺れ(-1〜1)。周波数の違うサイン波の和。"""
    r = random.Random(seed)
    return sum(math.sin(t * f * 2 * math.pi + r.uniform(0, 6.28)) / (k + 1) for k, f in enumerate(freqs)) / 1.83


# ---- 表情: 眉・まつ毛・歯を、体の表情ターゲットと一緒に動くシェイプキーにしておく ------------------
def bake_face_keys(name):
    """表情ターゲットごとに眉などを合わせ直した形を、その小物のシェイプキーとして保存する(毎フレームの合わせ直しをしない)。
    MPFB の合わせ直しは、シェイプキーがあると編集モードで Basis を書き換える(他のキーまでずれる)ので、
    先にシェイプキーなしで全部の形を計算してから、最後にまとめてキーを作る。"""
    import numpy as np
    d = S.H[name]
    keys = d["body"].data.shape_keys.key_blocks
    assets = d["face_assets"]

    def fit_all():
        out = []
        for o in assets:
            U.ClothesService.fit_clothes_to_human(o, d["body"], set_parent=False)
            a = np.empty(len(o.data.vertices) * 3)
            o.data.vertices.foreach_get("co", a)
            out.append(a)
        return out

    for u in S.EXPR_UNITS:
        keys["x_" + u].value = 0.0
    base = fit_all()
    shapes = {}
    for u in S.EXPR_UNITS:
        keys["x_" + u].value = 1.0
        shapes[u] = fit_all()
        keys["x_" + u].value = 0.0
    for i, o in enumerate(assets):
        o.data.vertices.foreach_set("co", base[i])
        o.data.update()
        o.shape_key_add(name="Basis", from_mix=False)
        for u in S.EXPR_UNITS:
            kb = o.shape_key_add(name="x_" + u, from_mix=False)
            kb.data.foreach_set("co", shapes[u][i])
    d["face_keys"] = [(o, o.data.shape_keys.key_blocks) for o in assets]


def set_face(name, w):
    d = S.H[name]
    keys = d["body"].data.shape_keys.key_blocks
    for u in S.EXPR_UNITS:
        v = max(0.0, min(1.0, w.get(u, 0.0)))
        keys["x_" + u].value = v
        for _, kb in d["face_keys"]:
            kb["x_" + u].value = v


def expr_weights(spec):
    w = dict(S.EXPR.get(spec.get("expr", "normal"), {}))
    if spec.get("mouth") is not None:
        w["mouth-open"] = spec["mouth"]
    return w


def mix(wa, wb, u):
    return {k: lerp(wa.get(k, 0.0), wb.get(k, 0.0), u) for k in set(wa) | set(wb)}


# ---- 口の形(母音) ------------------------------------------------------------------------------
VOWEL = {
    "a": {"mouth-open": 0.62, "mouth-retraction": 0.05},
    "i": {"mouth-open": 0.16, "mouth-retraction": 0.55},
    "u": {"mouth-open": 0.14, "mouth-compression": 0.5},
    "e": {"mouth-open": 0.38, "mouth-retraction": 0.32},
    "o": {"mouth-open": 0.48, "mouth-compression": 0.35},
    "N": {"mouth-open": 0.04, "mouth-compression": 0.2},
}


def mouth_at(line, t):
    """セリフ中の時刻 t の口の形。母音の中心どうしを補間し、音声の大きさを掛ける。"""
    vs = line["vowels"]
    if not vs:
        return {}
    pts = [((a + b) / 2, VOWEL.get(v, {})) for a, b, v in vs]
    # 母音と母音の間(子音・息継ぎ)は少し閉じる
    if t <= pts[0][0]:
        k = smooth((t - vs[0][0] + 0.06) / 0.1)
        w = {x: y * k for x, y in pts[0][1].items()}
    elif t >= pts[-1][0]:
        k = 1 - smooth((t - vs[-1][1]) / 0.12)
        w = {x: y * k for x, y in pts[-1][1].items()}
    else:
        for (t0, w0), (t1, w1) in zip(pts, pts[1:]):
            if t0 <= t <= t1:
                u = (t - t0) / max(t1 - t0, 1e-3)
                w = mix(w0, w1, smooth(u))
                # 母音が離れているとき(間がある)は口を閉じる
                gap = t1 - t0
                if gap > 0.35:
                    k = min(abs(t - t0), abs(t1 - t)) / (gap / 2)
                    w = {x: y * (1 - 0.85 * smooth(k * 1.5 - 0.3)) for x, y in w.items()}
                break
    env = line.get("env")
    if env:
        i = int((t - line["start"]) * 100)
        a = env[max(0, min(len(env) - 1, i))]
        g = 0.25 + 0.95 * min(1.0, a * 1.6)
        w = {x: y * g for x, y in w.items()}
    return w


# ---- ポーズ(2つの指示の間をなめらかに) -----------------------------------------------------------
def ik_target(rig, pose, side):
    left, right = S.POSES.get(pose, (None, None))
    spec = left if side == "L" else right
    if spec is None:
        return None
    lm = S._landmarks(rig)
    x, y, ref, dz = spec
    return Vector((x, y, lm[ref] + dz))


def curl_of(pose):
    return {"arms_cross": 40, "shout": 70, "fist": 75, "point": 70}.get(pose, 22)


def rot_local(rig, bone, deg, axis):
    """S._rot と同じ(人物のローカル軸まわり)。view_layer.update をまとめて減らすため、ここでは毎回は呼ばない。"""
    if abs(deg) < 1e-4:
        return
    pb = rig.pose.bones[bone]
    m = pb.matrix.copy()
    head = m.to_translation()
    r = Matrix.Translation(head) @ Matrix.Rotation(math.radians(deg), 4, axis) @ Matrix.Translation(-head)
    pb.matrix = r @ m
    bpy.context.view_layer.update()


# ---- 体の動き: モーションキャプチャ(mocap3d.py) ---------------------------------------------------
# 人ごとの「立っているときの癖」(待つ姿勢)。性格に合わせて選ぶ
IDLE = {"Jin": "137_32-old-man-wait", "Reika": "137_23-graceful-lady-wait", "Kaito": "111_28-standing-still",
        "Goto": "137_41-strong-man-wait", "Mako": "113_21-standing-still", "Sawada": "139_03-looking-around",
        "Haruki": "140_07-idle", "Yuki": "77_02-standing"}
TALK = ["18_08-conversation-explain-with-hand-gestures-2-subjec", "19_08-conversation-explain-with-hand-gestures-2-subjec",
        "80_48-arguing"]
TALK_ANGRY = ["18_11-quarrel-angry-hand-gestures-2-subjects-subject-a", "80_48-arguing"]
BY_EXPR = {"fear": "79_73-scared", "sad": "79_71-sad"}
BY_POSE = {"hand_chin": "74_12-thinker", "shrug": "113_16-shrug"}
LIE = "140_08-get-up-from-ground-laying-on-back"
CLIPS = {}     # (人, クリップ) -> 焼き付けたデータ
IK_POSES = ("hands_up", "arms_cross", "point", "cards", "fist", "shout", "hand_chin", "shrug")


def clip_for(name, spec, talking=False):
    if spec.get("lie"):
        return LIE
    if talking:
        lst = TALK_ANGRY if spec.get("expr") in ("angry", "shout") else TALK
        return lst[sum(map(ord, name)) % len(lst)]
    pose = spec.get("pose", "relaxed")
    if pose in BY_POSE:
        return BY_POSE[pose]
    if spec.get("expr") in BY_EXPR and pose not in IK_POSES and not spec.get("booth"):
        return BY_EXPR[spec["expr"]]
    return IDLE[name]


def need_clips(cuts):
    """使うクリップを前もって全部焼き付ける(人×クリップ)。"""
    pairs = set()
    for c in cuts:
        for sg in c["segments"]:
            for n, sp in sg["shot"].get("people", {}).items():
                if sp.get("lie"):
                    pairs.add((n, LIE))
    for n, cl in sorted(pairs):
        if (n, cl) not in CLIPS:
            CLIPS[(n, cl)] = M.bake(cl, S.H[n]["rig"], n)
            ck = CLIPS[(n, cl)]
            ck["mean"] = Vector(ck["loc"][:, :2].mean(axis=0).tolist() + [0.0])
    print(f"MOCAP {len(pairs)} クリップ", flush=True)


def rest_frame(ck):
    """クリップの中で「いちばん平均的な(落ち着いた)姿勢」のフレーム番号。止まって立つ姿勢に使う。"""
    if "rest_i" not in ck:
        q = np.array(ck["quat"])               # (F, B, 4)
        ref = q[len(q) // 2]
        sign = np.sign(np.sum(q * ref[None], axis=2, keepdims=True))
        sign[sign == 0] = 1
        q = q * sign
        avg = q.mean(axis=0)
        avg /= np.linalg.norm(avg, axis=1, keepdims=True)
        dist = np.sum(1 - np.abs(np.sum(q * avg[None], axis=2)), axis=1)
        ck["rest_i"] = int(np.argmin(dist))
    return ck["rest_i"]


def body_sample(name, clip_name, t, lie=False, still=True):
    """still=True: 動き続けず、クリップの代表的な姿勢で止める(呼吸などは別に足す)。"""
    ck = CLIPS[(name, clip_name)]
    if lie:   # 寝ている人は、起き上がる前の最初の姿勢のまま
        return M.sample(ck, 0.05, loop=False), ck
    if still:
        i = rest_frame(ck)
        return M.sample(ck, i / M.FPS, loop=False), ck
    off = random.Random(sum(map(ord, name + clip_name))).uniform(0, max(0.0, ck["n"] / M.FPS - 4))
    return M.sample(ck, t + off, loop=True), ck


# 話すときに動かすのは腕と手だけ(体・脚は止めたまま)。動きの大きさは控えめに
TALK_BONES = ("clavicle", "shoulder01", "upperarm", "lowerarm", "wrist", "finger")
TALK_AMOUNT = 0.32


def pose_person(name, a, b, u, t, extra):
    """a→b の指示を u で混ぜてポーズを付ける。体はモーションキャプチャ、腕は指示があれば IK で上書き。"""
    d = S.H[name]
    rig = d["rig"]
    seed = sum(map(ord, name))
    lie = b.get("lie", False)
    pa, pb_ = a.get("pos", b["pos"]), b["pos"]
    ra, rb = a.get("rot", b.get("rot", 0)), b.get("rot", 0)
    if a.get("lie", False) != lie:
        pa, ra = pb_, rb
    x, y = lerp(pa[0], pb_[0], u), lerp(pa[1], pb_[1], u)
    rot = lerp(ra, rb, u)
    rig.location = (x, y, 0.0)
    rig.rotation_euler = (0.0, 0.0, math.radians(rot))
    for o in d["objs"]:
        o.hide_render = False
    pbs = rig.pose.bones
    tw = extra.get("talk_w", 0.0)
    if lie or a.get("lie", False):
        # 寝ている人だけはモーションキャプチャの寝姿勢(止めたまま)
        for bn in pbs:
            bn.matrix_basis = Matrix.Identity(4)
        (q, loc), ck = body_sample(name, LIE, t, lie=True)
        M.apply(rig, ck, q, loc, root_xy=0.0)
        bpy.context.view_layer.update()
    else:
        # 立ち姿: 静止画版と同じ自然な「力を抜いて立つ」姿勢。何もしていない人は動かさない
        for bn in pbs:
            bn.matrix_basis = d["rest"][bn.name].copy()
        bpy.context.view_layer.update()
        for side in ("L", "R"):
            S._lower_arm(rig, side)
        for bn in pbs:
            if bn.name.startswith("finger") and not bn.name.startswith("finger1-1"):
                bn.rotation_mode = "QUATERNION"
                bn.rotation_quaternion = Quaternion(Vector((1, 0, 0)), math.radians(22))
        bpy.context.view_layer.update()
        # 気持ちの表れ(体の姿勢は少しだけ)
        ex_a, ex_b = a.get("expr"), b.get("expr")
        hunch = lerp(1.0 if ex_a in ("fear", "sad", "down") else 0.0, 1.0 if ex_b in ("fear", "sad", "down") else 0.0, u)
        if hunch:
            rot_local(rig, "spine02", 4 * hunch, "X")
            rot_local(rig, "neck01", 6 * hunch, "X")
        # 話すとき: 体を少しひねる・前に乗り出す(手ぶりは下の IK)
        if tw > 0 and not b.get("booth"):
            rot_local(rig, "spine03", 4 * tw * noise(t * 0.5, seed + 21), "Z")
            rot_local(rig, "spine03", 2.5 * tw, "X")
    # 腕(指示のポーズ・ブースの手だけ IK で上書き。ないときは IK を切ってモーションキャプチャのまま)
    pose_a, pose_b = a.get("pose", "relaxed"), b.get("pose", "relaxed")
    lm = S._landmarks(rig)
    inv = rig.matrix_world.inverted()
    for side in ("L", "R"):
        tgt, pole, c = d["ik"][side]
        s = 1 if side == "L" else -1
        ta = ik_target(rig, pose_a, side) if pose_a in IK_POSES else None
        tb = ik_target(rig, pose_b, side) if pose_b in IK_POSES else None
        ha, hb = a.get("hand_" + side), b.get("hand_" + side)   # ブースの手(ワールド座標)
        if ha is not None:
            ta = inv @ Vector(ha)
        if hb is not None:
            tb = inv @ Vector(hb)
        ia, ib = (0.0 if ta is None else 1.0), (0.0 if tb is None else 1.0)
        ta = ta if ta is not None else tb
        tb = tb if tb is not None else ta
        g = extra.get("gest", {}).get(side) if not b.get("booth") else None
        if ta is None and g is not None:
            (gx, gy, gz), gw = g
            pole.location = (s * (lm["sx"] + 0.30), 0.55, lm["shoulder"] - 0.65)
            tgt.location = Vector((s * gx, gy, lm["hip"] + gz)) + \
                Vector((noise(t, seed + 3 + s) * 0.01, 0, noise(t, seed + 11 + s) * 0.015))
            c.influence = gw
            continue
        if ta is None:
            c.influence = 0.0
            continue
        tp = ta.lerp(tb, u)
        tp = tp + Vector((noise(t, seed + 3 + s) * 0.008, noise(t, seed + 7 + s) * 0.006, noise(t, seed + 11 + s) * 0.01))
        tgt.location = tp
        pole.location = (s * (lm["sx"] + 0.30), 0.55, lm["shoulder"] - 0.65)
        c.influence = lerp(ia, ib, smooth(u))
    bpy.context.view_layer.update()
    pbs = rig.pose.bones
    # 指: IK のポーズのときだけ握りを付ける(ほかはモーションキャプチャの指)
    if pose_a in IK_POSES or pose_b in IK_POSES:
        ca, cb = curl_of(pose_a), curl_of(pose_b)
        wa, wb = (1.0 if pose_a in IK_POSES else 0.0), (1.0 if pose_b in IK_POSES else 0.0)
        w = lerp(wa, wb, u)
        for bn in pbs:
            if not bn.name.startswith("finger") or bn.name.startswith("finger1-1"):
                continue
            k = lerp(ca, cb, u)
            if bn.name.startswith("finger2") and bn.name.endswith(".R"):
                k = lerp(0 if pose_a == "point" else ca, 0 if pose_b == "point" else cb, u)
            qf = Quaternion(Vector((1, 0, 0)), math.radians(k))
            bn.rotation_mode = "QUATERNION"
            bn.rotation_quaternion = bn.rotation_quaternion.slerp(qf, w)
        bpy.context.view_layer.update()
    fa, fb = a.get("booth_finger"), b.get("booth_finger")
    if fa or fb:
        fa, fb = fa or fb, fb or fa
        tip = Vector(fa).lerp(Vector(fb), smooth(u))
        press_finger(rig, d["ik"]["R"], tip)

    if not lie:
        br = math.sin(t * 2 * math.pi / (3.8 + (seed % 7) * 0.15) + seed)
        rot_local(rig, "spine03", -0.7 * br, "X")
        rot_local(rig, "neck01", 0.5 * br, "X")
    slump = lerp(1.0 if pose_a == "slump" else 0.0, 1.0 if pose_b == "slump" else 0.0, u)
    if slump:
        rot_local(rig, "neck01", 20 * slump, "X")
        rot_local(rig, "head", 14 * slump, "X")
    # 頭: 指示の向き+視線の先+話すときのうなずき(揺れはモーションキャプチャにある)
    turn = lerp(a.get("head_turn", 0), b.get("head_turn", 0), u) + extra.get("look_yaw", 0.0)
    tilt = lerp(a.get("head_tilt", 0), b.get("head_tilt", 0), u) + extra.get("look_pitch", 0.0) + extra.get("nod", 0.0) * 0.5
    if not lie:
        rot_local(rig, "neck02", turn * 0.5, "Z")
        rot_local(rig, "head", turn * 0.5, "Z")
        rot_local(rig, "head", tilt, "X")
    ey = {"down": (14, 0), "side_l": (0, 18), "side_r": (0, -18)}
    ea, eb = ey.get(a.get("eyes"), (0, 0)), ey.get(b.get("eyes"), (0, 0))
    ex = lerp(ea[0], eb[0], u) + extra.get("eye_pitch", 0.0)
    ez = lerp(ea[1], eb[1], u) + extra.get("eye_yaw", 0.0)
    sac = random.Random(seed * 1000 + int(t * 1.7)).uniform(-1, 1)
    ez += sac * 2.5
    for s in ("L", "R"):
        rot_local(rig, f"eye.{s}", ex, "X")
        rot_local(rig, f"eye.{s}", ez, "Z")


def press_finger(rig, ik, tip_world):
    """人差し指を伸ばしてほかの指を握り、手首を下に向けて、人差し指の先を tip_world に合わせる(IK の目標を何度か補正)。"""
    pbs = rig.pose.bones
    for bn in pbs:
        if not bn.name.endswith(".R") or not bn.name.startswith("finger"):
            continue
        k = 3 if bn.name.startswith("finger2") else (12 if bn.name.startswith("finger1") else 85)
        bn.rotation_mode = "QUATERNION"
        bn.rotation_quaternion = Quaternion(Vector((1, 0, 0)), math.radians(k))
    tgt, pole, c = ik
    c.influence = 1.0
    mw = rig.matrix_world
    inv = mw.inverted()
    want = inv @ tip_world
    for _ in range(4):
        bpy.context.view_layer.update()
        # 手首: 人差し指が前下を向くように(手のひらは下)
        wr = pbs["wrist.R"]
        m = wr.matrix.copy()
        cur = m.to_3x3().col[1].normalized()
        dirw = Vector((0.12, -0.32, -0.94)).normalized()   # 人物のローカル: 前(-Y)と下(指先を真下に近く)
        r = cur.rotation_difference(dirw).to_matrix().to_4x4()
        head = m.to_translation()
        wr.matrix = Matrix.Translation(head) @ r @ Matrix.Translation(-head) @ m
        bpy.context.view_layer.update()
        tipnow = pbs["finger2-3.R"].tail
        tgt.location = tgt.location + (want - tipnow)
    bpy.context.view_layer.update()


GEST_POS = [   # 手ぶりの手の位置(人物のローカル: x=外側, y=前(-), z=腰からの高さ)。胸の前あたり
    (0.14, -0.28, 0.30), (0.10, -0.32, 0.36), (0.18, -0.26, 0.26), (0.08, -0.30, 0.40), (0.20, -0.24, 0.22)]


def gesture(name, line, t, amp):
    """話している人の手ぶり。1.2〜1.8秒ごとに手の位置を変える(片手が多く、ときどき両手)。"""
    seed = sum(map(ord, name))
    st, en = line["start"], line["end"]
    w = smooth((t - st) / 0.5) * (1 - smooth((t - en + 0.1) / 0.6))
    if w <= 0:
        return {}
    beat = 1.5
    k = int((t - st) / beat)
    frac = (t - st) / beat - k

    def pick(i):
        r = random.Random(seed * 131 + int(st * 10) * 7 + i)
        mode = r.random()
        sides = ("R",) if mode < 0.45 else ("L",) if mode < 0.75 else ("L", "R")
        pos = {sd: GEST_POS[r.randrange(len(GEST_POS))] for sd in sides}
        return pos

    p0, p1 = pick(k), pick(k + 1)
    u = smooth((frac - 0.6) / 0.4)
    out = {}
    for sd in ("L", "R"):
        a, b = p0.get(sd), p1.get(sd)
        wa, wb = (1.0 if a else 0.0), (1.0 if b else 0.0)
        a = a or b
        b = b or a
        if a is None:
            continue
        pos = tuple(lerp(x, y, u) for x, y in zip(a, b))
        # 声の強さで少し上下する
        pos = (pos[0], pos[1], pos[2] + 0.04 * amp)
        out[sd] = (pos, w * lerp(wa, wb, u) * 0.85)
    return out


def blink_amount(name, t):
    """まばたき(0〜1)。2〜5秒おき、0.16秒で閉じて開く。"""
    r = random.Random(sum(map(ord, name)) * 7)
    tb = r.uniform(0.3, 2.0)
    while tb < t + 1:
        if tb - 0.08 <= t <= tb + 0.1:
            k = (t - tb + 0.08) / 0.18
            return math.sin(min(1, max(0, k)) * math.pi)
        tb += r.uniform(2.0, 5.0)
        if r.random() < 0.15:     # ときどき2回続けて
            tb = tb - r.uniform(1.6, 4.6) + 0.35
    return 0.0


# ---- カメラ ------------------------------------------------------------------------------------
def cam_pose(c):
    """shoot.py と同じ計算で、カメラの位置・注視点・レンズを返す(セグメントの最初のポーズで決める)。"""
    if "close" in c:
        hp = S.head_point(c["close"]) + Vector((0, 0, c.get("dz", 0.0)))
        f = S.facing(c["close"])
        side = Vector((-f.y, f.x, 0)) * c.get("side", 0.15)
        loc = hp + f * c.get("dist", 1.3) + side + Vector((0, 0, c.get("cam_dz", 0.0)))
        return loc, hp + Vector((0, 0, c.get("aim_dz", -0.04))), c.get("lens", 85), c.get("fstop", 2.8), c["close"]
    if "pov" in c:
        hp = S.head_point(c["pov"])
        f = S.facing(c["pov"])
        return hp + f * 0.16 + Vector((0, 0, 0.03)), Vector(c["target"]), c.get("lens", 28), c.get("fstop"), None
    return Vector(c["loc"]), Vector(c["target"]), c.get("lens", 35), c.get("fstop", 4.0), None


def hide_blockers(who, cam_loc, subj):
    a = Vector((cam_loc.x, cam_loc.y))
    b = Vector((subj.x, subj.y))
    ab = b - a
    for name, d in S.H.items():
        if name == who or d["rig"].hide_render:
            continue
        p = Vector(d["rig"].location[:2])
        u = max(0.0, min(1.0, (p - a).dot(ab) / ab.length_squared))
        if u < 0.92 and (a + ab * u - p).length < 0.8:
            for o in d["objs"]:
                o.hide_render = True


# ---- 1カット -----------------------------------------------------------------------------------
def same_cam(c1, c2):
    return json.dumps(c1, sort_keys=True) == json.dumps(c2, sort_keys=True)


# ブースで、人差し指の先を置く位置(ワールド)。ボタンの上面は中心 z+0.02、押すと 1.2cm 沈む
FINGER_TIP = {"hover_red": S.RED_BTN + Vector((0.0, -0.02, 0.085)), "press_red": S.RED_BTN + Vector((0.0, -0.01, 0.009)),
              "hover_black": S.BLACK_BTN + Vector((0.0, -0.02, 0.085)), "press_black": S.BLACK_BTN + Vector((0.0, -0.01, 0.009))}


def person_spec(p):
    p = dict(p)
    if p.get("booth"):
        hand = S.BOOTH_HANDS.get(p["booth"])
        x = S.BOOTH_X
        p["hand_L"] = [x - 0.42, 0.20, 1.05]
        p["hand_R"] = list(hand) if hand is not None else [x + 0.24, 0.24, 1.05]
        tip = FINGER_TIP.get(p["booth"])
        if tip is not None:
            p["booth_finger"] = list(tip)
    return p


def render_cut(cut, cam, cfg):
    fps = cfg["fps"]
    segs = cut["segments"]
    n = max(1, int(round(cut["dur"] * fps)))
    os.makedirs(cut["out_dir"], exist_ok=True)
    every = cfg.get("every", 1)
    cam_cache = {}
    sc = bpy.context.scene
    for f in range(0, n, every):
        out = os.path.join(cut["out_dir"], f"{f:05d}.png")
        fill = [os.path.join(cut["out_dir"], f"{g:05d}.png") for g in range(f + 1, min(n, f + every))]
        if os.path.exists(out) and not cfg.get("force"):
            for g in fill:   # 間引いたコマは同じ絵で埋める(中断して埋め残したときも)
                if not os.path.exists(g):
                    shutil.copyfile(out, g)
            continue
        t = f / fps
        k = max(i for i, s in enumerate(segs) if s["t"] <= t + 1e-6)
        cur = segs[k]["shot"]
        prev = segs[k - 1]["shot"] if k > 0 and same_cam(segs[k - 1]["shot"]["cam"], cur["cam"]) else None
        u = smooth((t - segs[k]["t"]) / BLEND) if prev else 1.0
        ue = smooth((t - segs[k]["t"]) / EXPR_BLEND) if prev else 1.0
        if cur.get("board"):
            S.set_board(cur["board"])
        S.set_trap(cur.get("trap", False))
        S.set_red_lit(cur.get("lit", False))
        # 押されたボタンは沈む(指が押している間)
        for nm, key in (("red_btn", "press_red"), ("black_btn", "press_black")):
            def pressed(sh):
                return any(pp.get("booth") == key for pp in sh.get("people", {}).values())
            pc = 1.0 if pressed(cur) else 0.0
            pp_ = (1.0 if pressed(prev) else 0.0) if prev else pc
            depth = lerp(pp_, pc, u) * 0.012
            btn = bpy.data.objects[nm]
            if "z0" not in btn:
                btn["z0"] = btn.location.z
            btn.location.z = btn["z0"] - depth
        line = next((ln for ln in cut["lines"] if ln["start"] <= t < ln["end"] + 0.12), None)
        speaker = line["speaker"] if line else None
        people = cur.get("people", {})
        # 話している人の頭の位置(聞き手が顔を向ける先)
        spk_head = None
        if speaker in people and speaker in S.H:
            sp = people[speaker]
            spk_head = Vector((sp["pos"][0], sp["pos"][1], 1.6))
        for name in S.H:
            if name not in people:
                S.place(name, 100, 100, visible=False)
                continue
            b = person_spec(people[name])
            a = person_spec(prev["people"][name]) if prev and name in prev.get("people", {}) else b
            extra = {}
            talking = line is not None and speaker == name
            # 聞き手は話し手の方を見る(寝ている人・ブースの人・向きの指示がある人は除く)
            if spk_head is not None and not talking and not b.get("lie") and not b.get("booth") \
                    and not b.get("head_turn") and not b.get("eyes"):
                me = Vector((b["pos"][0], b["pos"][1]))
                fw = Vector((math.sin(math.radians(b.get("rot", 0))), -math.cos(math.radians(b.get("rot", 0)))))
                to = Vector((spk_head.x, spk_head.y)) - me
                if to.length > 0.3:
                    ang = math.degrees(math.atan2(fw.x * to.y - fw.y * to.x, fw.dot(to)))
                    ang = max(-55, min(55, ang))
                    # 話し始めから少し遅れて顔を向ける
                    lag = smooth((t - line["start"]) / 0.6)
                    extra["look_yaw"] = ang * 0.55 * lag
                    extra["eye_yaw"] = max(-20, min(20, ang * 0.4)) * lag
                    # 聞き手はときどき小さくうなずく(相づち)
                    sd = sum(map(ord, name))
                    ph = (t + sd * 0.37) % 2.9
                    extra["nod"] = 8.0 * math.sin(math.pi * min(1.0, ph / 0.5)) if ph < 0.5 and (int((t + sd * 0.37) / 2.9) + sd) % 3 == 0 else 0.0
            w = mix(expr_weights(a), expr_weights(b), ue)
            if talking:
                lt = t
                mw = mouth_at(line, lt)
                base_open = w.get("mouth-open", 0.0)
                # 叫び・驚きの口は開いたまま、そこから母音の形で動かす
                w["mouth-open"] = max(base_open * 0.55, 0.0) + mw.get("mouth-open", 0.0) * (1.0 if base_open < 0.5 else 0.6)
                for kk in ("mouth-retraction", "mouth-compression"):
                    w[kk] = max(w.get(kk, 0.0) * 0.6, mw.get(kk, 0.0))
                env = line.get("env")
                amp = 0.6
                if env:
                    i = int((t - line["start"]) * 100)
                    amp = env[max(0, min(len(env) - 1, i))]
                # 言葉に合わせた小さなうなずき・眉の上下
                seed = sum(map(ord, name))
                extra["speech_amp"] = amp
                extra["gest"] = gesture(name, line, t, amp)
                extra["nod"] = 2.2 * amp * (0.5 + 0.5 * math.sin(t * 5.3 + seed)) + 1.2 * noise(t * 1.7, seed + 61)
                lift = max(0.0, noise(t * 0.9, seed + 67)) * 0.35

                for s in ("left", "right"):
                    w[f"eyebrows-{s}-up"] = w.get(f"eyebrows-{s}-up", 0.0) + lift
            # 話している間は、会話の身ぶりのクリップへなめらかに移る
            tw = 0.0
            for ln in cut["lines"]:
                if ln["speaker"] == name:
                    tw = max(tw, smooth((t - ln["start"] + 0.35) / 0.6) * (1 - smooth((t - ln["end"] - 0.1) / 0.8)))
            extra["talk_w"] = tw
            bl = blink_amount(name, t)
            if bl:
                for s in ("left", "right"):
                    kk = f"eye-{s}-closure"
                    w[kk] = max(w.get(kk, 0.0), bl)
            pose_person(name, a, b, u, t, extra)
            set_face(name, w)
        # カメラ(セグメントごとに一度だけ決める。寄りは人の動きに引っ張られないように)
        if k not in cam_cache:
            cam_cache[k] = cam_pose(cur["cam"])
        loc, target, lens, fstop, who = cam_cache[k]
        z0, z1 = cut.get("dolly", [1.0, 1.04])
        z = lerp(z0, z1, smooth(t / max(cut["dur"], 0.1)) * 0.6 + (t / max(cut["dur"], 0.1)) * 0.4)
        d = loc - target
        cl = target + d / z
        # 手ぶれ(ごく小さく)
        hand = Vector((noise(t, 901), noise(t, 903), noise(t, 905))) * 0.006
        cam.location = cl + hand
        dvec = target - cam.location
        cam.rotation_euler = dvec.to_track_quat("-Z", "Y").to_euler()
        cam.data.lens = lens
        cam.data.dof.use_dof = fstop is not None
        cam.data.dof.focus_distance = dvec.length
        if fstop:
            cam.data.dof.aperture_fstop = fstop
        if who:
            hide_blockers(who, cam.location, target)
        if cur["cam"].get("hide_head"):
            S.hide_head(cur["cam"]["hide_head"])
        if "pov" in cur["cam"]:
            S.hide_head(cur["cam"]["pov"])
            for o in S.H[cur["cam"]["pov"]]["objs"]:
                if ".tag" in o.name or ".cord" in o.name:
                    o.hide_render = True
        sc.render.filepath = out
        t0 = time.time()
        bpy.ops.render.render(write_still=True)
        for g in fill:   # 間引いたコマは同じ絵で埋める(コマ撮り風)
            shutil.copyfile(out, g)
        print(f"  {cut['name']} {f + 1}/{n} {time.time() - t0:.1f}s", flush=True)


def main():
    argv = sys.argv[sys.argv.index("--") + 1:]
    cfg = json.load(open(argv[0]))
    only = [a.split("=", 1)[1].split(",") for a in argv if a.startswith("--only=")]
    only = set(only[0]) if only else None
    ev = [int(a.split("=", 1)[1]) for a in argv if a.startswith("--every=")]
    cfg["every"] = ev[0] if ev else 1
    cfg["force"] = "--force" in argv
    cuts = [c for c in cfg["cuts"] if only is None or c["name"] in only]
    out_root = os.path.join(os.path.dirname(os.path.abspath(argv[0])), "anim")   # 書き出し先は anim.json の隣の anim/
    for c in cuts:
        c["out_dir"] = os.path.join(out_root, c["name"])
    T0 = time.time()
    S.build_world(cfg["board0"], cfg["tex_dir"])
    S.build_cast(cfg["tex_dir"])
    for name in S.H:
        bake_face_keys(name)
    need_clips(cuts)
    room3d.render_settings(cfg.get("samples", 4))
    sc = bpy.context.scene
    sc.render.use_persistent_data = True
    sc.cycles.adaptive_threshold = 0.05
    sc.render.resolution_x, sc.render.resolution_y = cfg.get("res", [1280, 720])
    bpy.ops.object.camera_add()
    cam = bpy.context.object
    sc.camera = cam
    cam.data.clip_start = 0.05
    print(f"BUILD {time.time() - T0:.1f}s", flush=True)
    for c in cuts:
        t = time.time()
        render_cut(c, cam, cfg)
        print(f"CUT {c['name']} {time.time() - t:.1f}s", flush=True)
    print(f"ALL {time.time() - T0:.1f}s", flush=True)


main()
