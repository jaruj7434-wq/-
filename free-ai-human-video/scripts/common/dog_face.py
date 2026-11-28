"""犬の顔をプログラムで描く(オリジナルのかわいいイラスト)。中心 (0,0)・半径 1 の大きさで描くので、呼ぶ側で拡大・回転する。

DOGS[k] = 名前と色・耳の形など。dog_evolve の7段階:
  チワワ → ポメラニアン → 柴犬 → コーギー → ビーグル → ゴールデンレトリバー → セントバーナード
"""

import math

import cairo

DOGS = [
    {"name": "チワワ", "base": (0.95, 0.82, 0.6), "muzzle": (1.0, 0.93, 0.8), "ear": "big", "ear_c": (0.92, 0.72, 0.5),
     "inner": (1.0, 0.7, 0.7), "eye": 0.2, "fluff": False, "patch": None, "tongue": False},
    {"name": "ポメラニアン", "base": (1.0, 0.68, 0.3), "muzzle": (1.0, 0.85, 0.6), "ear": "small", "ear_c": (0.95, 0.6, 0.25),
     "inner": (1.0, 0.75, 0.6), "eye": 0.15, "fluff": True, "patch": None, "tongue": True},
    {"name": "柴犬", "base": (0.92, 0.55, 0.25), "muzzle": (1.0, 0.97, 0.9), "ear": "point", "ear_c": (0.88, 0.5, 0.22),
     "inner": (1.0, 0.85, 0.75), "eye": 0.12, "fluff": False, "patch": "cheek", "tongue": False},
    {"name": "コーギー", "base": (0.95, 0.62, 0.3), "muzzle": (1.0, 0.98, 0.94), "ear": "corgi", "ear_c": (0.9, 0.55, 0.25),
     "inner": (1.0, 0.75, 0.7), "eye": 0.13, "fluff": False, "patch": "blaze", "tongue": True},
    {"name": "ビーグル", "base": (0.98, 0.96, 0.92), "muzzle": (1.0, 1.0, 0.98), "ear": "flop", "ear_c": (0.62, 0.35, 0.15),
     "inner": (0.5, 0.28, 0.12), "eye": 0.14, "fluff": False, "patch": "beagle", "tongue": False},
    {"name": "ゴールデン", "base": (0.98, 0.78, 0.42), "muzzle": (1.0, 0.88, 0.62), "ear": "flop", "ear_c": (0.9, 0.62, 0.28),
     "inner": (0.85, 0.55, 0.25), "eye": 0.13, "fluff": False, "patch": None, "tongue": True},
    {"name": "セントバーナード", "base": (0.98, 0.97, 0.95), "muzzle": (1.0, 1.0, 1.0), "ear": "flop", "ear_c": (0.6, 0.28, 0.12),
     "inner": (0.5, 0.22, 0.1), "eye": 0.12, "fluff": False, "patch": "saint", "tongue": True},
]


def _ellipse(ctx, x, y, rx, ry, rot=0.0):
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(rot)
    ctx.scale(rx, ry)
    ctx.arc(0, 0, 1, 0, 2 * math.pi)
    ctx.restore()


def _shade(ctx, col, cx=-0.35, cy=-0.45):
    g = cairo.RadialGradient(cx, cy, 0.05, 0, 0, 1.05)
    g.add_color_stop_rgb(0, *(min(1, c + 0.15) for c in col))
    g.add_color_stop_rgb(0.7, *col)
    g.add_color_stop_rgb(1, *(c * 0.72 for c in col))
    return g


def draw_dog(ctx, k, blink=False):
    d = DOGS[k]
    line = (0.25, 0.14, 0.08)
    ctx.new_path()
    ctx.set_line_join(cairo.LINE_JOIN_ROUND)
    # --- 耳(頭のうしろ)
    ear = d["ear"]
    if ear in ("big", "point", "corgi", "small"):
        sz = {"big": 0.95, "point": 0.55, "corgi": 0.85, "small": 0.35}[ear]
        spread = {"big": 0.95, "point": 0.62, "corgi": 0.7, "small": 0.55}[ear]
        for sgn in (-1, 1):
            bx = sgn * spread * 0.62
            ctx.move_to(bx - 0.33 * sgn * 0.2 - 0.3, -0.45)
            ctx.line_to(sgn * spread * (0.95 if ear == "big" else 0.8), -0.75 - sz)
            ctx.line_to(bx + 0.3, -0.45)
            ctx.close_path()
            ctx.set_source_rgb(*d["ear_c"])
            ctx.fill_preserve()
            ctx.set_source_rgb(*line)
            ctx.set_line_width(0.05)
            ctx.stroke()
            ctx.move_to(bx - 0.12, -0.55)
            ctx.line_to(sgn * spread * (0.95 if ear == "big" else 0.8) * 0.9, -0.7 - sz * 0.8)
            ctx.line_to(bx + 0.12, -0.55)
            ctx.close_path()
            ctx.set_source_rgb(*d["inner"])
            ctx.fill()
    # --- 頭
    if d["fluff"]:                      # ポメラニアンのふわふわ
        n = 22
        ctx.new_path()
        for j in range(n * 2 + 1):
            a = math.pi * j / n
            rr = 1.12 if j % 2 == 0 else 0.98
            ctx.line_to(rr * math.cos(a), rr * math.sin(a))
        ctx.close_path()
        ctx.set_source_rgb(*(c * 0.95 for c in d["base"]))
        ctx.fill()
    ctx.arc(0, 0, 1, 0, 2 * math.pi)
    ctx.set_source(_shade(ctx, d["base"]))
    ctx.fill_preserve()
    ctx.set_source_rgb(*line)
    ctx.set_line_width(0.05)
    ctx.stroke()
    # --- もよう
    p = d["patch"]
    ctx.save()
    ctx.arc(0, 0, 0.98, 0, 2 * math.pi)
    ctx.clip()
    if p == "beagle":                   # 頭の上が茶色、まん中に白いすじ
        ctx.rectangle(-1, -1, 2, 0.75)
        ctx.set_source_rgb(0.68, 0.4, 0.17)
        ctx.fill()
        _ellipse(ctx, 0, -0.45, 0.16, 0.55)
        ctx.set_source_rgb(*d["base"])
        ctx.fill()
    elif p == "saint":                  # 目のまわりが茶色、まん中に白いすじ
        for sgn in (-1, 1):
            _ellipse(ctx, sgn * 0.45, -0.3, 0.45, 0.5)
            ctx.set_source_rgb(0.62, 0.3, 0.12)
            ctx.fill()
        _ellipse(ctx, 0, -0.3, 0.15, 0.7)
        ctx.set_source_rgb(*d["base"])
        ctx.fill()
    elif p == "blaze":                  # コーギー:まん中の白いすじ
        _ellipse(ctx, 0, -0.25, 0.14, 0.6)
        ctx.set_source_rgb(*d["muzzle"])
        ctx.fill()
    elif p == "cheek":                  # 柴犬:白いほっぺ(うらじろ)
        for sgn in (-1, 1):
            _ellipse(ctx, sgn * 0.42, 0.42, 0.42, 0.36)
            ctx.set_source_rgb(*d["muzzle"])
            ctx.fill()
        for sgn in (-1, 1):            # まゆ
            _ellipse(ctx, sgn * 0.3, -0.42, 0.09, 0.06)
            ctx.set_source_rgb(*d["muzzle"])
            ctx.fill()
    ctx.restore()
    # --- たれ耳(頭の前)
    if ear == "flop":
        for sgn in (-1, 1):
            ctx.save()
            ctx.translate(sgn * 0.82, -0.15)
            ctx.rotate(sgn * 0.25)
            _ellipse(ctx, 0, 0.25, 0.27, 0.6)
            ctx.restore()
            ctx.set_source(_shade(ctx, d["ear_c"], sgn * 0.8, -0.3))
            ctx.fill_preserve()
            ctx.set_source_rgb(*line)
            ctx.set_line_width(0.05)
            ctx.stroke()
    # --- 口のまわり
    _ellipse(ctx, 0, 0.35, 0.42, 0.32)
    ctx.set_source_rgb(*d["muzzle"])
    ctx.fill()
    # --- 目
    for sgn in (-1, 1):
        ex, ey = sgn * 0.36, -0.12
        if blink:
            ctx.move_to(ex - 0.12, ey)
            ctx.curve_to(ex - 0.05, ey + 0.07, ex + 0.05, ey + 0.07, ex + 0.12, ey)
            ctx.set_source_rgb(*line)
            ctx.set_line_width(0.06)
            ctx.stroke()
            continue
        ctx.arc(ex, ey, d["eye"], 0, 2 * math.pi)
        ctx.set_source_rgb(0.08, 0.05, 0.04)
        ctx.fill()
        ctx.arc(ex - d["eye"] * 0.3, ey - d["eye"] * 0.35, d["eye"] * 0.35, 0, 2 * math.pi)
        ctx.set_source_rgb(1, 1, 1)
        ctx.fill()
    # --- 鼻と口(ω)
    _ellipse(ctx, 0, 0.18, 0.14, 0.1)
    ctx.set_source_rgb(0.12, 0.08, 0.07)
    ctx.fill()
    ctx.arc(-0.04, 0.15, 0.03, 0, 2 * math.pi)
    ctx.set_source_rgba(1, 1, 1, 0.7)
    ctx.fill()
    if d["tongue"]:
        _ellipse(ctx, 0, 0.5, 0.11, 0.14)
        ctx.set_source_rgb(1.0, 0.45, 0.55)
        ctx.fill()
    ctx.move_to(0, 0.28)
    ctx.line_to(0, 0.36)
    ctx.move_to(-0.18, 0.36)
    ctx.curve_to(-0.12, 0.46, -0.02, 0.44, 0, 0.36)
    ctx.curve_to(0.02, 0.44, 0.12, 0.46, 0.18, 0.36)
    ctx.set_source_rgb(*line)
    ctx.set_line_width(0.045)
    ctx.set_line_cap(cairo.LINE_CAP_ROUND)
    ctx.stroke()
    # --- ほっぺ
    for sgn in (-1, 1):
        _ellipse(ctx, sgn * 0.6, 0.18, 0.13, 0.08)
        ctx.set_source_rgba(1.0, 0.45, 0.5, 0.45)
        ctx.fill()
