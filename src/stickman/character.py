"""棒人間キャラクターの定義と描画。

参考動画のスタイル(docs/reference/stickman_style.md)に従う:
白い丸顔+黒縁、頭の上半分に髪色の半円、点の目、服の色の縦長長方形の胴体、細い線の手足。

座標系: ステージ座標(1920x1080 基準)。描画時は SS(スーパーサンプリング倍率)を掛けた
キャンバスに描き、最後に縮小してアンチエイリアスする。
"""
from __future__ import annotations

import math
from dataclasses import dataclass, field

from PIL import ImageDraw

INK = (28, 26, 30)


@dataclass
class CharacterDesign:
    """キャラの見た目(シリーズを通して固定する)。"""
    name: str
    coat: tuple            # 胴体(服)の色
    hair: tuple            # 髪の色
    hair_style: str = "short"   # short / long / spiky / tied
    face: tuple = (246, 244, 240)
    accent: tuple | None = None  # エプロンのひもなどの差し色
    label_color: tuple | None = None  # テロップの名前タグ色(省略時は coat を明るくした色)

    def tag_color(self):
        if self.label_color:
            return self.label_color
        r, g, b = self.coat
        return tuple(min(255, int(c * 0.6 + 255 * 0.4)) for c in (r, g, b))


# ---- ポーズ -------------------------------------------------------------
# 腕の角度は「真下 = 0度」、体の外側へ開く方向が正。肘は上腕からの曲げ角(前方向が正)。
# 値は (肩の角度, 肘の曲げ)。左右は L(画面奥の腕)/ R(手前の腕)ではなく、キャラの左右。

POSES: dict[str, dict] = {
    "stand":      {"la": (12, 0),   "ra": (12, 0),   "legs": 14, "lean": 0, "crouch": 0},
    "relaxed":    {"la": (8, 10),   "ra": (8, 10),   "legs": 12, "lean": 0, "crouch": 0},
    "glass":      {"la": (12, 0),   "ra": (35, 110), "legs": 14, "lean": 0, "crouch": 0},
    "pour":       {"la": (12, 0),   "ra": (60, 40),  "legs": 14, "lean": 6, "crouch": 0},
    "point":      {"la": (12, 0),   "ra": (90, 0),   "legs": 16, "lean": 3, "crouch": 0},
    "shrug":      {"la": (55, -80), "ra": (55, -80), "legs": 14, "lean": 0, "crouch": 0},
    "hands_up":   {"la": (160, 10), "ra": (160, 10), "legs": 20, "lean": 0, "crouch": 0},
    "arms_cross": {"la": (25, 120), "ra": (25, 120), "legs": 12, "lean": 0, "crouch": 0},
    "shout":      {"la": (30, 30),  "ra": (70, 20),  "legs": 22, "lean": 8, "crouch": 0},
    "slump":      {"la": (4, 0),    "ra": (4, 0),    "legs": 10, "lean": 10, "crouch": 18},
    "kneel":      {"la": (10, 20),  "ra": (10, 20),  "legs": 30, "lean": 6, "crouch": 70},
    "phone":      {"la": (12, 0),   "ra": (30, 130), "legs": 14, "lean": 0, "crouch": 0},
    "cards":      {"la": (35, 100), "ra": (35, 100), "legs": 14, "lean": 4, "crouch": 0},
    "bow":        {"la": (6, 0),    "ra": (6, 0),    "legs": 12, "lean": 28, "crouch": 0},
}


def lerp(a, b, t):
    return a + (b - a) * t


def blend_pose(p1: dict, p2: dict, t: float) -> dict:
    out = {}
    for k in p1:
        a, b = p1[k], p2[k]
        if isinstance(a, tuple):
            out[k] = tuple(lerp(x, y, t) for x, y in zip(a, b))
        else:
            out[k] = lerp(a, b, t)
    return out


# ---- 描画 ---------------------------------------------------------------

@dataclass
class ActorState:
    """1フレーム分のキャラの状態。"""
    x: float
    y: float                 # 足元の y
    scale: float = 1.0
    facing: int = 1          # 1: 画面右を向く / -1: 左を向く / 0: 正面
    pose: dict = field(default_factory=lambda: dict(POSES["stand"]))
    eyes: str = "normal"     # normal / wide / closed / down / sad
    mouth_open: float = 0.0  # 0〜1(口パク)
    head_tilt: float = 0.0   # 度
    bob: float = 0.0         # 上下の揺れ(呼吸)
    tint: float = 0.0        # 0〜1 暗くする(シルエット・暗所用)
    rotate: float = 0.0      # 度(横たわる・倒れる)
    props: list = field(default_factory=list)  # 手に持つ小物: ["glass", "phone", "cards", "flashlight"]


def _dark(c, t):
    return tuple(int(v * (1 - t)) for v in c)


def draw_character(draw: ImageDraw.ImageDraw, d: CharacterDesign, s: ActorState, ss: float):
    """draw: スーパーサンプリング済みキャンバスの ImageDraw。ss: 倍率。"""
    k = s.scale * ss
    P = s.pose
    lw = max(2, int(6 * k))       # 手足の線幅
    ow = max(2, int(5 * k))       # 輪郭線の幅
    ink = _dark(INK, 0)
    coat = _dark(d.coat, s.tint)
    face = _dark(d.face, s.tint * 0.85)
    hair = _dark(d.hair, s.tint)

    fx, fy = s.x * ss, (s.y + s.bob) * ss
    crouch = P["crouch"] * k
    leg_len = 170 * k
    hip_y = fy - leg_len + crouch
    torso_h, torso_w = 235 * k, 112 * k
    lean = math.radians(P["lean"]) * (s.facing if s.facing else 0)
    # 胴体の上端(前傾ぶんだけずらす)
    top_x = fx + math.sin(lean) * torso_h
    top_y = hip_y - math.cos(lean) * torso_h

    # 脚
    spread = P["legs"] * k
    knee_bend = crouch * 0.9
    for side in (-1, 1):
        hx = fx + side * 22 * k
        foot = (fx + side * (spread + 8 * k), fy)
        if knee_bend > 1:
            knee = (hx + side * 10 * k + (s.facing or 1) * knee_bend * 0.6, (hip_y + fy) / 2)
            draw.line([(hx, hip_y), knee, foot], fill=ink, width=lw, joint="curve")
        else:
            draw.line([(hx, hip_y), foot], fill=ink, width=lw)

    # 胴体(服の色の縦長の四角。前傾は平行四辺形で表現)
    bx = math.sin(lean) * torso_h
    poly = [
        (fx - torso_w / 2, hip_y), (fx + torso_w / 2, hip_y),
        (fx + torso_w / 2 + bx, top_y), (fx - torso_w / 2 + bx, top_y),
    ]
    draw.polygon(poly, fill=coat, outline=ink, width=ow)
    if d.accent:  # エプロンのひも等
        draw.line([(fx - torso_w / 2 + bx * 0.8, top_y + torso_h * 0.2),
                   (fx + torso_w / 2, hip_y - torso_h * 0.25)], fill=_dark(d.accent, s.tint), width=lw)

    # 首と頭
    head_r = 64 * k
    neck_top = (top_x, top_y - 10 * k)
    draw.line([(top_x, top_y), neck_top], fill=ink, width=lw)
    tilt = math.radians(s.head_tilt + P["lean"] * 0.4 * (s.facing or 1))
    hcx = neck_top[0] + math.sin(tilt) * head_r
    hcy = neck_top[1] - math.cos(tilt) * head_r

    # 長い髪は頭の後ろに先に描く
    if d.hair_style == "long":
        draw.rounded_rectangle([hcx - head_r * 1.02, hcy - head_r * 0.2,
                                hcx + head_r * 1.02, hcy + head_r * 1.25],
                               radius=head_r * 0.4, fill=hair, outline=ink, width=ow)
    if d.hair_style == "tied":
        bx_ = hcx - (s.facing or 1) * head_r * 0.95
        draw.ellipse([bx_ - head_r * 0.32, hcy - head_r * 0.55, bx_ + head_r * 0.32, hcy + head_r * 0.05],
                     fill=hair, outline=ink, width=ow)

    box = [hcx - head_r, hcy - head_r, hcx + head_r, hcy + head_r]
    draw.ellipse(box, fill=face, outline=ink, width=ow)
    # 髪(頭の上半分を覆う半円。少し下まで)
    draw.chord(box, start=180 - 12, end=360 + 12, fill=hair, outline=ink, width=ow)
    if d.hair_style == "spiky":
        for i in range(5):
            a = math.radians(200 + i * 35)
            bx0, by0 = hcx + math.cos(a) * head_r * 0.9, hcy + math.sin(a) * head_r * 0.9
            tip = (hcx + math.cos(a) * head_r * 1.28, hcy + math.sin(a) * head_r * 1.28)
            a2 = a + math.radians(22)
            bx1, by1 = hcx + math.cos(a2) * head_r * 0.9, hcy + math.sin(a2) * head_r * 0.9
            draw.polygon([(bx0, by0), tip, (bx1, by1)], fill=hair, outline=ink, width=max(1, ow // 2))

    # 目と口(向きに合わせて少しずらす)
    look = (s.facing or 0) * head_r * 0.22
    ey = hcy + head_r * 0.28
    er = max(2, 5.5 * k)
    for side in (-1, 1):
        ex = hcx + look + side * head_r * 0.3
        if s.eyes == "closed":
            draw.line([(ex - er * 1.6, ey), (ex + er * 1.6, ey)], fill=ink, width=max(1, int(3 * k)))
        elif s.eyes == "wide":
            draw.ellipse([ex - er * 1.7, ey - er * 1.7, ex + er * 1.7, ey + er * 1.7], fill=(255, 255, 255), outline=ink, width=max(1, int(3 * k)))
            draw.ellipse([ex - er * 0.9, ey - er * 0.9, ex + er * 0.9, ey + er * 0.9], fill=ink)
        elif s.eyes == "down":
            draw.ellipse([ex - er, ey + er * 0.6 - er, ex + er, ey + er * 0.6 + er], fill=ink)
        else:
            draw.ellipse([ex - er, ey - er, ex + er, ey + er], fill=ink)
        if s.eyes == "sad":
            draw.line([(ex - er * 2.2, ey - er * 2.4 - side * er), (ex + er * 2.2, ey - er * 2.4 + side * er)],
                      fill=ink, width=max(1, int(3 * k)))
    mx, my = hcx + look, hcy + head_r * 0.62
    mo = s.mouth_open
    if mo > 0.05:
        draw.ellipse([mx - 7 * k, my - 6 * k * mo, mx + 7 * k, my + 6 * k * mo], fill=ink)
    else:
        draw.line([(mx - 9 * k, my), (mx + 9 * k, my)], fill=ink, width=max(1, int(3 * k)))

    # 腕(胴体の上に描く)
    sh_y = top_y + 32 * k
    hands = {}
    for side, key in ((-1, "la"), (1, "ra")):
        sa, elbow = P[key]
        sx = top_x + side * (torso_w / 2 - 6 * k)
        # 向きがあるときは、手前の腕の「外側」を向いている方向にする
        dir_ = side if s.facing == 0 else (s.facing if key == "ra" else -s.facing)
        a1 = math.radians(sa)
        upper = 92 * k
        ex = sx + dir_ * math.sin(a1) * upper
        ey_ = sh_y + math.cos(a1) * upper
        a2 = math.radians(sa + elbow)
        hx = ex + dir_ * math.sin(a2) * upper
        hy = ey_ + math.cos(a2) * upper
        draw.line([(sx, sh_y), (ex, ey_), (hx, hy)], fill=ink, width=lw, joint="curve")
        hands[key] = (hx, hy)

    # 手に持つ小物
    from .props import draw_hand_prop  # 循環 import 回避
    for prop in s.props:
        draw_hand_prop(draw, prop, hands["ra"], k, s.facing or 1)

    return {"head": (hcx / ss, hcy / ss, head_r / ss), "hands": {k_: (v[0] / ss, v[1] / ss) for k_, v in hands.items()}}
