"""「押せば、3億。」前編の3D 化: カットごとに、どの3D 静止画を何秒目に出すかを決める。

方式: カットごとに Blender で静止画を描き(1〜3枚)、2D のカメラワーク(ゆっくりズーム・パン)で動かす。
話している人の寄りは、口を開けた絵も描いて交互に出す(簡易の口パク)。
ルール説明・ボードの拡大・並び順などの図(ins)は、これまでどおり2D の図のまま使う。

使い方(リポジトリのルートで):
    python3 -m src.episodes.oseba_ichioku.shots3d export        # ボードの絵と shots.json を作る
    blender -b --python src/three_d/shoot.py -- assets/output/oseba_ichioku/3d/shots.json
    python3 -m src.episodes.oseba_ichioku.episode --3d --no-voice  # 3D 版の前編を書き出す
"""
from __future__ import annotations

import json
import math
import sys
from pathlib import Path

from PIL import Image, ImageDraw

from src.stickman.text import font

from . import fx
from .fx import Board

ROOT = Path(__file__).resolve().parents[3]
D3 = ROOT / "assets" / "output" / "oseba_ichioku" / "3d"
STILLS = D3 / "stills"
BOARDS = D3 / "boards"
TEX = ROOT / "assets" / "output" / "three_d" / "tex"
BX = 40.0                 # ブースの中のセットの x(src/three_d/stage3d.py の BOOTH_X)
KAITO = (-0.9, -1.4)      # ロビーでのカイトの立ち位置(カメラの手前、背中を見せる)

JP = {"ジン": "Jin", "レイカ": "Reika", "カイト": "Kaito", "ゴトウ": "Goto", "マコ": "Mako",
      "サワダ": "Sawada", "ハルキ": "Haruki", "ユキ": "Yuki"}


# ---- ボードの絵 -------------------------------------------------------------------------------
def board_png(key, b: Board | None = None, lines=None) -> str:
    BOARDS.mkdir(parents=True, exist_ok=True)
    path = BOARDS / f"board_{key}.png"
    im = Image.new("RGB", (2048, 1024), (8, 8, 12))
    d = ImageDraw.Draw(im)
    if b is not None:
        fx.draw_board(d, (30, 30, 2018, 994), b, k=1.0)
    else:
        lines = lines or ["……"]
        size = 150 if max(len(x) for x in lines) <= 8 else 110
        n = len(lines)
        for i, ln in enumerate(lines):
            y = 512 + (i - (n - 1) / 2) * size * 1.5
            d.text((1024, y), ln, font=font(size), fill=(230, 230, 240), anchor="mm")
    im.save(path)
    return str(path)


# ---- 立ち位置 -------------------------------------------------------------------------------
def face_to(x, y, tx, ty):
    """(x, y) の人が (tx, ty) を向く回転角(度)。rot=0 は -Y(カメラ側)向き。"""
    return math.degrees(math.atan2(tx - x, -(ty - y)))


def _toward(x, y, tx, ty, k=0.6):
    """相手の方を k の割合で向き、残りはカメラ側を向く。"""
    return face_to(x, y, tx, ty) * k


GROUP_POS = {"Jin": (-3.3, 2.0), "Reika": (-1.7, 2.7), "Goto": (0.6, 1.35), "Haruki": (2.1, 2.5),
             "Yuki": (3.4, 1.3), "Sawada": (-2.6, 0.5), "Mako": (2.2, 0.2)}


def group(mods=None, kaito=True):
    """ロビーに8人。カイトは手前で背中を見せ、他の7人はカイトの方を向く。mods[名前] で上書き。"""
    mods = mods or {}
    ppl = {}
    for n, (x, y) in GROUP_POS.items():
        ppl[n] = dict(pos=[x, y], rot=_toward(x, y, *KAITO, k=0.75))
    if kaito:
        ppl["Kaito"] = dict(pos=list(KAITO), rot=180 + face_to(*KAITO, 0.4, 1.6) * 0.0 - 8)
    for n, m in mods.items():
        if m is None:
            ppl.pop(n, None)
        else:
            ppl.setdefault(n, dict(pos=[0, 0], rot=0)).update(m)
    return ppl


LINE_ORDER0 = ["Reika", "Jin", "Kaito", "Mako", "Sawada", "Goto", "Haruki"]
LINE_ORDER = ["Reika", "Jin", "Kaito", "Sawada", "Goto", "Haruki", "Mako"]


def queue(order, mods=None):
    """封筒を受け取る列。先頭はユキ(右)の前。"""
    ppl = {"Yuki": dict(pos=[3.3, 1.3], rot=face_to(3.3, 1.3, 0, 1.3) * 0.7, pose="cards", expr="smile")}
    for i, n in enumerate(order):
        x = 2.4 - i * 0.78
        ppl[n] = dict(pos=[x, 1.3], rot=face_to(x, 1.3, 3.3, 1.3) * 0.75)
    for n, m in (mods or {}).items():
        ppl[n].update(m)
    return ppl


def mods_all(keys, **kw):
    return {k: dict(kw) for k in keys}


# ---- カメラ -------------------------------------------------------------------------------
W_FRONT = dict(loc=[0.5, -5.3, 1.75], target=[0.1, 1.8, 1.35], lens=24, fstop=5.6)
W_LOW = dict(loc=[-0.6, -3.2, 0.32], target=[0.4, 1.6, 0.25], lens=22, fstop=4.0)        # 床で目覚める
W_OVER = dict(loc=[-1.25, -2.55, 1.78], target=[0.0, 5.8, 2.45], lens=30, fstop=5.6)    # カイトの背中越しにボード
W_LINE = dict(loc=[0.2, -4.0, 1.55], target=[0.4, 1.3, 1.15], lens=26, fstop=5.6)
POV_BOOTH = dict(pov="Kaito", target=[BX, 0.42, 1.0], lens=22)
BOOTH_EMPTY = dict(loc=[BX, -0.55, 1.75], target=[BX, 0.42, 1.0], lens=28, fstop=None)
DOOR = dict(loc=[3.4, -1.6, 1.6], target=[6.2, 2.7, 1.25], lens=32, fstop=5.6)


def close(who, dist=1.9, side=0.2, lens=85, fstop=2.8, dz=0.0, aim_dz=-0.09):
    return dict(close=who, dist=dist, side=side, lens=lens, fstop=fstop, dz=dz, aim_dz=aim_dz)


def medium(who):
    return close(who, dist=2.6, side=0.3, lens=50, fstop=4.0, dz=-0.15, aim_dz=-0.22)


# ---- カットごとの静止画 --------------------------------------------------------------------
SHOTS: dict[str, dict] = {}   # カット名 -> dict(stills=[(t, shot, 話者 or None)], cam=..., drop=[...])
GENTLE = ((1.0, 960, 540), (1.05, 960, 540))


def S(cut, *stills, cam=GENTLE, drop=(), coverage=False):
    """stills: (t, shot dict, 口パクする人(英名) or None)。
    coverage=True: 3D アニメでは、話す人が変わるたびにその人の寄り(胸から上)へ切り替える(映画の切り返し)。
    t は秒か "L<n>"(n 番目のセリフの頭)か "E<n>"(言い終わり)。カメラを替えるのはセリフの切れ目だけにする(セリフの途中で切らない)。"""
    stills = list(stills)
    # ブースで手を動かすカットは、最初から最後まで同じカメラ(ボタン台の向こう側)で撮り、
    # 手の動きをなめらかにつなぐ(途中で主観→横に切り替えると、ジャンプカットに見える)
    def hand(sh):
        return sh.get("people", {}).get("Kaito", {}).get("booth")
    if any(hand(sh) not in (None, "rest") for _, sh, _ in stills):
        stills = [(t, dict(sh, cam=BOOTH_SIDE) if hand(sh) else sh, talk) for t, sh, talk in stills]
    SHOTS[cut] = dict(stills=stills, cam=cam, drop=list(drop), coverage=coverage)


def res_t(t, lines):
    """still の時刻: 数値はそのまま、"L<n>" は n 番目のセリフの頭の少し前。"""
    if isinstance(t, str) and t[0] == "E":   # "E<n>": n 番目のセリフが言い終わった少し後
        return round(lines[int(t[1:])]["end"] + 0.15, 3)
    if isinstance(t, str):
        return round(max(0.0, lines[int(t[1:])]["start"] - 0.08), 3)
    return t


def talk_close(who, side=0.28):
    """会話の寄り: 胸から上(手ぶりが入る)。少し斜めから。"""
    return close(who, dist=1.95, side=side, lens=50, fstop=2.8, dz=-0.12, aim_dz=-0.10)


def coverage_segments(base_shot, lines):
    """セリフの話し手ごとに、寄りのカメラのセグメントを作る(同じ人が続くときは切らない)。"""
    segs = []
    last = None
    for i, ln in enumerate(lines):
        who = ln["speaker"]
        if who == last or who not in base_shot.get("people", {}):
            continue
        t = 0.0 if not segs else max(0.0, ln["start"] - 0.08)
        side = 0.28 if len(segs) % 2 == 0 else -0.28
        segs.append(dict(t=round(t, 3), shot=dict(base_shot, cam=talk_close(who, side))))
        last = who
    return segs or [dict(t=0.0, shot=base_shot)]


def shot(people, cam, board=None, lit=False, trap=False):
    return dict(people=people, cam=cam, board=board, lit=lit, trap=trap)


def one(who, cam, pose="relaxed", expr="normal", extra=None, board=None, **kw):
    """寄り: 主役 who の表情・ポーズを変え、まわりは group の配置のまま。"""
    p = group({who: dict(pose=pose, expr=expr, **kw)} | (extra or {}))
    return shot(p, cam, board=board)


# ボタンに手を伸ばす・押すところは、ボタン台の向こう側(左斜め上)から撮る。袖から出た腕・指・命札が見える
# (肩越しだと袖が画面をふさいで手が見えなかった)
BOOTH_SIDE = dict(loc=[BX - 0.28, 0.72, 1.55], target=[BX + 0.12, 0.28, 1.08], lens=26, fstop=4.0)


def booth(hand="rest", lit=False, expr="tense", who="Kaito"):
    cam = BOOTH_SIDE if hand != "rest" else dict(POV_BOOTH, pov=who)
    return shot({who: dict(pos=[BX, 0.02], rot=180, booth=hand, expr=expr)}, cam, lit=lit)


def define():
    SHOTS.clear()
    b = Board()
    B_DOTS = board_png("dots", lines=["……"])
    b1 = b.copy().red(1, "A").add("A", 3)
    b2 = b1.copy().red(2, "B").add("B", 3)
    b3 = b2.copy().red(3, "C").black(3, "D").add("D", 3)
    B1, B2, B3 = board_png("b1", b1), board_png("b2", b2), board_png("b3", b3)

    # A00 フック(ブースの中。赤が光っている)
    S("a00_a", (0, booth("rest", True), None), (3.0, booth("hover_black", True), None), cam=((1.12, 960, 600), (1.0, 960, 560)))
    S("a00_b", (0, booth("hover_black", True, "fear"), None), cam=((1.0, 1100, 600), (1.2, 1180, 640)))

    # A01 目覚め(床に倒れている)
    lie = {n: dict(lie=True, pose="lie", expr="closed", rot=r) for n, r in
           (("Jin", 70), ("Reika", -20), ("Goto", 100), ("Haruki", 160), ("Yuki", -70), ("Sawada", 30), ("Mako", -120))}
    S("a01_a", (0, shot(group(lie, kaito=False), W_LOW, board=B_DOTS), None), cam=((1.15, 960, 600), (1.0, 960, 540)))
    S("a01_b", (0, one("Kaito", close("Kaito", dist=0.9, lens=50, dz=-0.40, aim_dz=0.0, side=0.05), expr="down",
                       eyes="down", head_tilt=12), None), cam=((1.0, 960, 500), (1.08, 960, 470)), drop=["fx_tag"])
    S("a01_c", (0, one("Kaito", close("Kaito", dist=1.5, lens=60), pose="cards", expr="down", eyes="down",
                       head_tilt=15), None))

    # A02 8人(ひとりずつの寄り)
    for cut, who, pose, expr, kw in (("a02_a", "Goto", "shout", "shout", {}), ("a02_b", "Haruki", "hands_up", "grin", {}),
                                     ("a02_c", "Reika", "arms_cross", "stern", {}), ("a02_d", "Jin", "shrug", "smile", {}),
                                     ("a02_e", "Yuki", "relaxed", "smile", {}), ("a02_f", "Sawada", "slump", "sad", {}),
                                     ("a02_g", "Mako", "hands_up", "fear", {})):
        cam = medium(who) if pose in ("hands_up", "shrug", "arms_cross") else close(who)
        S(cut, (0, one(who, cam, pose, expr, board=B_DOTS, **kw), who))
    S("a02_h", (0, shot(group(), W_FRONT, board=B_DOTS), None))

    # A03 声
    S("a03_a", (0, shot(group(), W_FRONT, board=board_png("welcome", lines=["HOTEL LAST BET"])), None),
      cam=((1.0, 960, 420), (1.35, 960, 260)))
    S("a03_b", (0, shot(group(), W_FRONT, board=board_png("inochi", lines=["命札 = 命"])), None))
    S("a03_c", (0, one("Goto", close("Goto"), "point", "angry", board=B_DOTS), "Goto"))
    trap_cam = dict(loc=[0.7, -2.4, 1.25], target=[0.6, 1.0, 0.75], lens=30, fstop=4.5)
    g0 = group({"Goto": dict(expr="normal")})
    g1 = group({"Goto": dict(expr="wide", pos=[0.6, 1.45])})
    g2 = group({"Goto": dict(expr="fear", pose="hands_up", pos=[0.6, 1.6])})
    S("a03_d", (0, shot(g0, trap_cam, B_DOTS), None), (0.4, shot(g1, trap_cam, B_DOTS, trap=True), None),
      (2.2, shot(g2, trap_cam, B_DOTS, trap=True), None), cam=((1.0, 960, 560), (1.06, 960, 600)))
    scream = mods_all(GROUP_POS, pose="hands_up", expr="fear")
    scream["Mako"] = dict(pose="hands_up", expr="fear", mouth=0.8)
    scream["Goto"] = dict(pose="hands_up", expr="wide", pos=[0.6, 1.6])
    S("a03_e", (0, shot(group(scream), W_FRONT, B_DOTS, trap=True), None))

    # A04 ルール(2D の図のまま)。見本のブース
    S("a04_0", (0, shot(group(), W_FRONT, board=board_png("game1", lines=["第1ゲーム", "押せば、3億"])), None),
      cam=((1.0, 960, 420), (1.4, 960, 300)))
    S("a04_9", (0, shot({}, BOOTH_EMPTY), None), (1.2, shot({}, BOOTH_EMPTY, lit=True), None))

    # A05 封筒の列
    S("a05_a", (0, shot(queue(LINE_ORDER0), W_LINE, B_DOTS), None))
    S("a05_c", (0, shot(queue(LINE_ORDER0, {"Reika": dict(expr="stern")}), close("Reika"), B_DOTS), "Reika"), coverage=True)
    q = queue(LINE_ORDER0, {"Mako": dict(expr="down", eyes="down", head_tilt=10, rot=0)})
    S("a05_d", (0, shot(q, close("Mako", dist=2.2, side=0.35, lens=70), B_DOTS), "Mako"), coverage=True)
    S("a05_g", (0, shot(queue(LINE_ORDER), W_LINE, board_png("order", lines=["順番 = 並び順"])), None))

    # A06 レイカの約束
    S("a06_a", (0, one("Reika", medium("Reika"), "point", "stern", board=B_DOTS), "Reika"))
    happy = {"Sawada": dict(expr="smile"), "Yuki": dict(expr="smile"),
             "Jin": dict(expr="smile"), "Mako": dict(expr="sad"), "Haruki": dict(expr="smile"),
             "Goto": dict(pose="arms_cross", expr="stern")}
    S("a06_c", (0, shot(group(happy), W_FRONT, B_DOTS), None), coverage=True)
    S("a06_d", (0, one("Goto", close("Goto"), "arms_cross", "stern", board=B_DOTS), "Goto"))
    kclose = dict(rot=170)
    S("a06_e", (0, one("Kaito", close("Kaito"), "relaxed", "tense", board=B_DOTS, **kclose), "Kaito"))
    S("a06_f", (0, one("Goto", close("Goto"), "point", "angry", board=B_DOTS, eyes="down"), "Goto"))
    S("a06_g", (0, one("Kaito", close("Kaito"), "relaxed", "angry", board=B_DOTS, **kclose), "Kaito"))
    S("a06_h", (0, one("Goto", close("Goto"), "shout", "shout", board=B_DOTS), "Goto"))
    S("a06_i", (0, shot(group(), W_OVER, B_DOTS), None), cam=((1.0, 960, 540), (1.1, 960, 520)))

    # A07 1ターン目
    S("a07_a", (0, shot(group(), W_FRONT, board_png("turn1", lines=["TURN 1"])), None))
    S("a07_c", (0, booth("rest", True, "wide"), None), cam=((1.0, 960, 560), (1.15, 760, 640)))
    S("a07_d", (0, booth("rest", True, "tense"), None))
    S("a07_e", (0, booth("rest", True, "tense"), None), (1.3, booth("hover_black", True, "tense"), None))
    S("a07_f", (0, booth("hover_black", True, "fear"), None), cam=((1.05, 1100, 600), (1.2, 1160, 640)))
    S("a07_g", (0, booth("hover_black", True, "sad"), None), (0.7, booth("rest", True, "sad"), None))
    joy = {"Haruki": dict(pose="hands_up", expr="grin", mouth=0.6), "Sawada": dict(pose="hands_up", expr="smile"),
           "Yuki": dict(pose="hands_up", expr="smile"), "Mako": dict(pose="hands_up", expr="smile"), "Jin": dict(expr="smile")}
    S("a07_i", (0, shot(group(joy), W_FRONT, B1), None))
    S("a07_j", (0, shot(group(), W_OVER, B1), None), cam=((1.0, 960, 540), (1.1, 960, 560)))

    # A08 2ターン目
    S("a08_b", (0, one("Reika", close("Reika"), "arms_cross", "stern", board=B2), "Reika"))
    S("a08_c", (0, one("Sawada", close("Sawada"), "relaxed", "sad", board=B2), "Sawada"))
    S("a08_d", (0, one("Mako", close("Mako"), "cards", "sad", board=B2, eyes="down", head_tilt=10), "Mako"))
    stare = {"Goto": dict(pose="arms_cross", expr="angry", head_turn=0)}
    S("a08_f", (0, shot(group(stare), W_FRONT, B2), None),
      ("E0", one("Goto", close("Goto", dist=2.3, lens=100), "arms_cross", "angry", board=B2), None), cam=((1.0, 960, 540), (1.1, 960, 540)))

    # A09 3ターン目(カイトの番)
    S("a09_b0", (0, booth("rest", False, "tense"), None))
    S("a09_b", (0, booth("rest", False, "tense"), None), (2.1, booth("hover_red", False, "tense"), None))
    S("a09_c", (0, booth("hover_red", False, "tense"), None), (0.4, booth("press_red", True, "tense"), None))
    door0 = {"Goto": dict(pos=[5.3, 1.6], rot=face_to(5.3, 1.6, 6.6, 3.2), expr="stern"),
             "Kaito": dict(pos=[6.3, 2.5], rot=face_to(6.3, 2.5, 3.4, -1.6), expr="tense")}
    door1 = {"Goto": dict(pos=[6.45, 2.75], rot=face_to(6.45, 2.75, 3.4, -1.6), expr="smirk"),
             "Kaito": dict(pos=[5.4, 1.5], rot=face_to(5.4, 1.5, 3.4, -1.6), expr="tense")}
    S("a09_d", (0, shot(door0, DOOR, B2), None), ("L1", shot(door1, close("Goto", dist=2.0, lens=70), B2), None),
      cam=((1.0, 960, 540), (1.06, 1000, 540)))

    # A10 3ターン目の結果
    shock = mods_all([n for n in GROUP_POS if n != "Goto"], expr="wide")
    shock["Sawada"] = dict(pose="hands_up", expr="fear")
    shock["Yuki"] = dict(pose="hands_up", expr="fear")
    shock["Goto"] = dict(expr="stern")
    S("a10_b", (0, shot(group(shock), W_FRONT, B3), None))
    S("a10_d", (0, one("Goto", close("Goto"), "relaxed", "down", board=B3, eyes="down"), None),
      (1.0, one("Goto", close("Goto"), "arms_cross", "smirk", board=B3), None), cam=((1.0, 960, 540), (1.2, 960, 470)))
    S("a10_e", (0, shot(group(), W_OVER, B3), None), cam=((1.0, 960, 600), (1.15, 960, 640)))
    define_part2(B_DOTS, B3)
    define_part3()
    return SHOTS


def define_part2(B_DOTS, B3):
    """中編(episode2.py)のカット。"""
    from .episode2 import boards
    _, b4, b5, b6 = boards()
    B4, B5, B6 = board_png("b4", b4), board_png("b5", b5), board_png("b6", b6)

    # B00 振り返り
    S("b00_a", (0, booth("hover_black", True, "fear"), None), cam=((1.0, 1100, 600), (1.15, 1160, 640)))
    S("b00_b", (0, shot(group(), W_FRONT, B_DOTS), None))

    # B01 D は誰だ
    S("b01_a", (0, one("Reika", medium("Reika"), "point", "stern", board=B3), "Reika"))
    S("b01_b", (0, one("Goto", close("Goto"), "arms_cross", "smirk", board=B3), "Goto"))
    S("b01_c", (0, one("Reika", close("Reika"), "arms_cross", "angry", board=B3), "Reika"))
    S("b01_d", (0, one("Goto", medium("Goto"), "point", "smirk", board=B3), "Goto"))
    S("b01_e", (0, one("Sawada", close("Sawada"), "slump", "sad", board=B3), "Sawada"))
    S("b01_f", (0, shot(group({"Goto": dict(pose="arms_cross", expr="smirk")}), W_OVER, B3), None),
      cam=((1.0, 960, 540), (1.1, 960, 560)))

    # B02 カイトの計算
    S("b02_a", (0, shot(group(), W_OVER, B3), None), cam=((1.0, 960, 540), (1.08, 960, 520)))
    S("b02_c", (0, booth("rest", False, "tense"), None))
    S("b02_d", (0, one("Goto", close("Goto", dist=2.3, lens=100), "arms_cross", "stern", board=B3, eyes="down"), None),
      cam=((1.0, 960, 540), (1.12, 960, 500)))
    S("b02_e", (0, shot(group({"Goto": dict(pose="arms_cross")}), W_OVER, B3), None), cam=((1.0, 960, 560), (1.12, 960, 600)))

    # B03 ジンの手品(ロビーの隅で、ジンとカイトが2人だけ)
    two = {"Jin": dict(pos=[-3.3, 2.0], rot=face_to(-3.3, 2.0, -0.9, -1.4) * 0.6), "Kaito": dict(pos=list(KAITO), rot=172)}
    def jin(pose, expr, **kw):
        p = {k: dict(v) for k, v in two.items()}
        p["Jin"].update(pose=pose, expr=expr, **kw)
        return shot(p, close("Jin", dist=2.2, side=0.25, lens=60), B3)
    S("b03_a", (0, jin("cards", "smile"), "Jin"))
    S("b03_c", (0, jin("shrug", "smile"), "Jin"))
    S("b03_d", (0, jin("fist", "closed", head_tilt=12), None), cam=((1.0, 960, 540), (1.06, 960, 560)))
    S("b03_f", (0, jin("relaxed", "stern"), "Jin"), cam=((1.0, 960, 540), (1.1, 960, 500)))

    # B04 カイトの嘘
    kclose = dict(rot=170)
    S("b04_a", (0, one("Kaito", close("Kaito"), "relaxed", "tense", board=B3, **kclose), "Kaito"))
    worry = {"Yuki": dict(pose="hands_up", expr="fear"), "Sawada": dict(expr="sad"), "Mako": dict(expr="sad"),
             "Goto": dict(pose="arms_cross", expr="stern"), "Reika": dict(expr="sad")}
    S("b04_b", (0, shot(group(worry), W_FRONT, B3), None))
    S("b04_c", (0, one("Goto", close("Goto", dist=2.3, lens=100), "arms_cross", "stern", board=B3), "Goto"))
    S("b04_d", (0, one("Kaito", close("Kaito", dist=1.5, lens=60), pose="cards", expr="stern", eyes="down", head_tilt=15), None))

    # B05 4ターン目(赤は光っていない)
    S("b05_a", (0, shot(group(), W_FRONT, board_png("turn4", lines=["TURN 4"])), None))
    S("b05_b", (0, booth("rest", False, "tense"), None))
    S("b05_c", (0, booth("rest", False, "tense"), None), (0.7, booth("hover_black", False, "tense"), None))
    S("b05_d", (0, booth("hover_black", False, "fear"), None), cam=((1.05, 1100, 600), (1.2, 1160, 640)))
    S("b05_e", (0, booth("hover_black", False, "fear"), None), (0.4, booth("press_black", False, "fear"), None))
    out_ = {"Kaito": dict(pos=[5.4, 1.5], rot=face_to(5.4, 1.5, 3.4, -1.6), expr="fear"),
            "Goto": dict(pos=[6.45, 2.75], rot=face_to(6.45, 2.75, 6.6, 3.4), expr="stern")}
    S("b05_f", (0, shot(out_, DOOR, B3), None), cam=((1.0, 960, 540), (1.08, 1000, 540)))

    # B06 4ターン目の結果
    S("b06_b", (0, one("Goto", close("Goto"), "shout", "shout", board=B4), "Goto"), cam=((1.0, 960, 540), (1.06, 960, 520)))
    S("b06_c", (0, one("Kaito", close("Kaito"), "relaxed", "stern", board=B4, **kclose), "Kaito"))
    S("b06_d", (0, one("Haruki", medium("Haruki"), "hands_up", "grin", board=B4), "Haruki"))
    S("b06_e", (0, one("Reika", close("Reika"), "arms_cross", "stern", board=B4), "Reika"))
    S("b06_f", (0, one("Jin", close("Jin"), "cards", "smirk", board=B4), None))
    S("b06_g", (0, shot(group({"Goto": dict(pose="arms_cross", expr="angry")}), W_OVER, B4), None),
      cam=((1.0, 960, 540), (1.1, 960, 560)))

    # B07 5ターン目(E が押さなかった。次は6億)
    q5 = {"Reika": dict(expr="stern"), "Sawada": dict(expr="fear"), "Haruki": dict(pose="hands_up", expr="grin"),
          "Mako": dict(expr="sad")}
    S("b07_b", (0, shot(group(q5), W_FRONT, B5), None), coverage=True)
    S("b07_c", (0, shot(group(), W_OVER, B5), None), cam=((1.0, 960, 540), (1.1, 960, 540)))

    # B08 6ターン目の前。伏線#5: 奥でマコがサワダに耳打ち(遠くの小さな動き)
    wh = {"Sawada": dict(pos=[1.2, 3.8], rot=face_to(1.2, 3.8, 1.6, 3.95) * 0.5, expr="normal"),
          "Mako": dict(pos=[1.55, 3.95], rot=face_to(1.55, 3.95, 1.2, 3.8), head_tilt=10, expr="normal"),
          "Haruki": dict(pose="shrug", expr="grin")}
    S("b08_a", (0, shot(group(wh), W_FRONT, B5), "Haruki"))
    S("b08_b", (0, one("Sawada", close("Sawada"), "slump", "fear", board=B5, head_tilt=14), "Sawada"))
    S("b08_c", (0, one("Yuki", medium("Yuki"), "hands_up", "fear", board=B5), "Yuki"))
    S("b08_d", (0, one("Yuki", close("Yuki"), "cards", "tense", board=B5), "Yuki"))
    S("b08_e", (0, shot(group({"Sawada": dict(pose="slump", expr="fear"), "Yuki": dict(pos=[-2.25, 0.3], expr="tense")}),
                        W_FRONT, B_DOTS), None))

    # B09 6ターン目の結果
    S("b09_b", (0, one("Reika", close("Reika"), "arms_cross", "angry", board=B6), "Reika"))
    S("b09_c", (0, one("Jin", close("Jin"), "relaxed", "stern", board=B6), "Jin"))
    S("b09_d", (0, one("Haruki", medium("Haruki"), "hands_up", "wide", board=B6), "Haruki"))
    S("b09_e", (0, one("Reika", close("Reika"), "arms_cross", "sad", board=B6, eyes="down"), "Reika"))
    S("b09_f", (0, one("Haruki", close("Haruki"), "relaxed", "sad", board=B6), "Haruki"))
    S("b09_g", (0, shot(group({"Haruki": dict(pose="slump", expr="sad")}), W_OVER, B6), None),
      cam=((1.0, 960, 540), (1.12, 960, 560)))

    # B11 7ターン目。サワダがブースから出てくる(娘の写真)→ ハルキがブースの中で光を見る
    door7 = {"Sawada": dict(pos=[6.3, 2.5], rot=face_to(6.3, 2.5, 3.4, -1.6), pose="cards", expr="sad", eyes="down"),
             "Haruki": dict(pos=[5.3, 1.6], rot=face_to(5.3, 1.6, 6.6, 3.2), expr="normal")}
    S("b11_b", (0, shot(door7, DOOR, B6), None), cam=((1.0, 960, 540), (1.06, 1000, 540)))
    S("b11_c", (0, booth("rest", True, "wide", who="Haruki"), None))
    S("b11_d", (0, booth("rest", True, "fear", who="Haruki"), None), (1.0, booth("hover_black", True, "fear", who="Haruki"), None))
    S("b11_e", (0, booth("hover_black", True, "fear", who="Haruki"), None), cam=((1.05, 1100, 600), (1.25, 1180, 650)))


def define_part3():
    """後編(episode3.py)のカット。回想(fb)は前に描いたフレームを使うので、ここには書かない。"""
    from .episode3 import boards3
    _, b7, b8, bf = boards3()
    B7, B8, BF = board_png("b7", b7), board_png("b8", b8), board_png("bf", bf)
    kc = dict(rot=170)

    def kaito(expr="stern", board=B8, **kw):
        return one("Kaito", close("Kaito"), "relaxed", expr, board=board, **kc, **kw)

    # C01 7ターン目の結果。ハルキがブースから出てくる
    out0 = {"Haruki": dict(pos=[6.45, 2.75], rot=face_to(6.45, 2.75, 3.4, -1.6), expr="normal"),
            "Sawada": dict(pos=[4.6, 0.6], rot=face_to(4.6, 0.6, 6.4, 2.6), pose="cards", expr="tense")}
    out1 = {"Haruki": dict(pos=[5.6, 1.8], rot=face_to(5.6, 1.8, 3.4, -1.6), expr="normal"),
            "Sawada": dict(pos=[4.6, 0.6], rot=face_to(4.6, 0.6, 5.6, 1.8), pose="cards", expr="wide")}
    S("c01_a", (0, shot(out0, DOOR, B7), None), (1.0, shot(out1, DOOR, B7), None), cam=((1.0, 960, 540), (1.06, 1000, 540)))
    S("c01_c", (0, one("Sawada", close("Sawada"), "relaxed", "wide", board=B7), "Sawada"))
    S("c01_d", (0, one("Haruki", close("Haruki"), "relaxed", "normal", board=B7), "Haruki"))
    S("c01_e", (0, one("Sawada", close("Sawada"), "cards", "sad", board=B7), "Sawada"))
    S("c01_f", (0, one("Haruki", medium("Haruki"), "shrug", "normal", board=B7), "Haruki"))
    shock = mods_all([n for n in GROUP_POS if n != "Haruki"], expr="wide")
    S("c01_g", (0, shot(group(shock), W_FRONT, B7), None), cam=((1.0, 960, 540), (1.06, 960, 520)))
    S("c01_h", (0, one("Haruki", close("Haruki"), "relaxed", "down", board=B7, eyes="down"), "Haruki"),
      ("L1", one("Haruki", close("Haruki"), "relaxed", "normal", board=B7), "Haruki"))
    S("c01_i", (0, one("Haruki", close("Haruki"), "relaxed", "smile", board=B7), "Haruki"))
    S("c01_j", (0, one("Sawada", close("Sawada"), "slump", "sad", board=B7, head_tilt=16), "Sawada"))

    # C02 8ターン目
    S("c02_a", (0, shot(group(), W_FRONT, B7), None))
    q8 = {"Haruki": dict(expr="normal"), "Yuki": dict(expr="tense")}
    S("c02_c", (0, shot(group(q8), W_OVER, B7), None), cam=((1.0, 960, 540), (1.1, 960, 560)))
    in0 = {"Haruki": dict(pos=[5.4, 1.5], rot=face_to(5.4, 1.5, 6.6, 3.2), expr="normal")}
    in1 = {"Haruki": dict(pos=[6.45, 2.75], rot=face_to(6.45, 2.75, 6.6, 3.4), expr="normal")}
    S("c02_d", (0, shot(in0, DOOR, B7), None), (0.6, shot(in1, DOOR, B7), None), cam=((1.0, 960, 540), (1.06, 1000, 540)))
    S("c02_e", (0, one("Haruki", medium("Haruki"), "shrug", "smile", board=B7), "Haruki"))
    S("c02_g", (0, one("Yuki", close("Yuki"), "cards", "sad", board=B8, eyes="down", head_tilt=8), "Yuki"))

    # C03 謎解き
    S("c03_a", (0, kaito(), "Kaito"))
    look = {n: dict(rot=face_to(x, y, *KAITO), expr="wide") for n, (x, y) in GROUP_POS.items()}
    S("c03_b", (0, shot(group(look), W_FRONT, B8), None))
    S("c03_e", (0, kaito(), "Kaito"))
    S("c03_f", (0, one("Reika", close("Reika"), "arms_cross", "stern", board=B8), "Reika"))
    S("c03_h", (0, one("Jin", close("Jin"), "relaxed", "stern", board=B8), "Jin"))
    S("c03_i", (0, kaito(), "Kaito"))
    mx, my = GROUP_POS["Mako"]
    at_mako = {n: dict(rot=face_to(x, y, mx, my), expr="stern") for n, (x, y) in GROUP_POS.items() if n != "Mako"}
    at_mako["Mako"] = dict(expr="fear", pose="hands_up")
    at_mako["Kaito"] = dict(rot=180 + face_to(*KAITO, mx, my))
    S("c03_m", (0, shot(group(at_mako), W_FRONT, B8), None), cam=((1.0, 960, 540), (1.15, 1200, 620)))
    S("c03_n", (0, one("Mako", close("Mako"), "hands_up", "sad", board=B8), "Mako"))
    S("c03_q", (0, one("Sawada", close("Sawada"), "slump", "sad", board=B8, head_tilt=10), "Sawada"))
    S("c03_s", (0, kaito(), "Kaito"))
    S("c03_t", (0, shot(group({"Mako": dict(expr="sad", eyes="down")}), W_OVER, B8), None), cam=((1.0, 960, 540), (1.12, 1100, 600)))

    # C04 マコの本性
    tense = mods_all([n for n in GROUP_POS if n != "Mako"], expr="tense")
    tense["Mako"] = dict(expr="sad", eyes="down", head_tilt=12)
    S("c04_a", (0, shot(group(tense), W_FRONT, B8), None), cam=((1.0, 960, 540), (1.08, 1100, 560)))
    S("c04_b", (0, one("Mako", close("Mako", dist=1.7), "relaxed", "sad", board=B8, eyes="down", head_tilt=14), None),
      (1.6, one("Mako", close("Mako", dist=1.7), "relaxed", "smirk", board=B8), None), cam=((1.0, 960, 540), (1.12, 960, 480)))
    S("c04_c", (0, one("Mako", close("Mako"), "relaxed", "smile", board=B8), "Mako"))
    S("c04_d", (0, one("Mako", medium("Mako"), "cards", "smile", board=B8), "Mako"))
    S("c04_e", (0, one("Mako", close("Mako", dist=1.6), "relaxed", "smirk", board=B8), "Mako"))
    S("c04_f", (0, one("Reika", close("Reika"), "arms_cross", "angry", board=B8), "Reika"))
    S("c04_g", (0, one("Mako", close("Mako"), "relaxed", "smile", board=B8), "Mako"))
    S("c04_i", (0, one("Jin", close("Jin"), "shrug", "stern", board=B8), "Jin"))

    # C05 マコの動機
    S("c05_a", (0, one("Reika", medium("Reika"), "point", "stern", board=B8), "Reika"))
    S("c05_c", (0, shot(group({"Mako": dict(expr="sad")}), W_FRONT, B8), None), cam=((1.0, 960, 420), (1.2, 960, 300)))
    S("c05_d", (0, one("Mako", close("Mako"), "cards", "sad", board=B8, eyes="down"), "Mako"))
    S("c05_e", (0, one("Mako", close("Mako"), "relaxed", "stern", board=B8), "Mako"))

    # C06 譲る
    S("c06_b", (0, shot(group(), W_OVER, B8), None), cam=((1.0, 960, 540), (1.08, 960, 560)))
    S("c06_c", (0, shot(group(), W_OVER, B8), None), cam=((1.08, 960, 560), (1.16, 960, 600)))
    away = mods_all([n for n in GROUP_POS if n != "Haruki"], expr="down", eyes="down", head_tilt=10)
    away["Haruki"] = dict(expr="normal")
    S("c06_d", (0, shot(group(away), W_FRONT, B8), None))
    S("c06_e", (0, one("Haruki", close("Haruki"), "relaxed", "smile", board=B8), "Haruki"))
    S("c06_g", (0, one("Haruki", close("Haruki"), "relaxed", "normal", board=B8), "Haruki"))
    S("c06_h", (0, kaito("sad", eyes="down"), None))
    S("c06_i", (0, one("Haruki", close("Haruki"), "shrug", "grin", board=B8), "Haruki"))
    trap_cam = dict(loc=[0.7, -2.4, 1.25], target=[0.6, 1.0, 0.75], lens=30, fstop=4.5)
    fall0 = group({"Haruki": dict(pos=[0.6, 0.6], rot=face_to(0.6, 0.6, 0.7, -2.4), expr="smile"),
                   "Goto": dict(pos=[1.3, 2.0])})
    fall1 = group({"Haruki": None, "Goto": dict(pos=[1.3, 2.0], expr="wide")} | mods_all(["Sawada", "Yuki", "Mako", "Reika"], expr="fear"))
    S("c06_l", (0, shot(fall0, trap_cam, B8), None), (0.6, shot(fall1, trap_cam, B8, trap=True), None),
      cam=((1.0, 960, 560), (1.06, 960, 620)))

    # C07 最後の一撃
    S("c07_a", (0, shot(group({"Haruki": None}), W_FRONT, BF), None), cam=((1.0, 960, 420), (1.15, 960, 320)))
    S("c07_b", (0, one("Mako", close("Mako", dist=1.5, side=0.5), "relaxed", "smirk", board=BF, extra={"Haruki": None}), "Mako"))
    saw = {"Sawada": dict(pos=[0.6, -0.1], rot=face_to(0.6, -0.1, 0.6, 0.6), pose="cards", expr="sad", eyes="down", head_tilt=18),
           "Haruki": None}
    S("c07_c", (0, shot(group(saw), trap_cam, BF), None), cam=((1.0, 960, 540), (1.1, 960, 640)))
    yx, yy = GROUP_POS["Yuki"]
    S("c07_d", (0, one("Yuki", close("Yuki"), "cards", "normal", board=BF, rot=face_to(yx, yy, 0.0, 6.0), extra={"Haruki": None}), None),
      ("E0", one("Yuki", close("Yuki"), "cards", "smile", board=BF, extra={"Haruki": None}), None), cam=((1.0, 960, 540), (1.1, 960, 500)))
    S("c07_f", (0, shot(group({"Haruki": None}), W_OVER, BF), None), cam=((1.0, 960, 540), (1.15, 960, 600)))


# ---- 書き出し ----------------------------------------------------------------------------------
def _jobs():
    """SHOTS から Blender の撮影リストを作る。口パクの人がいれば、口を開けた版も足す。"""
    define()
    jobs, table = [], {}
    for cut, spec in SHOTS.items():
        rows = []
        for k, (t, sh, talk) in enumerate(spec["stills"]):
            base = STILLS / f"{cut}_{k}.png"
            jobs.append(dict(out=str(base), **sh))
            alt = None
            if talk:
                alt = STILLS / f"{cut}_{k}_m.png"
                sh2 = json.loads(json.dumps(sh))
                # 口を大きく開けた表情(叫ぶ・驚く)なら、口を閉じ気味の絵と交互にする
                open_expr = sh2["people"][talk].get("expr") in ("shout", "wide", "grin", "fear")
                sh2["people"][talk]["mouth"] = 0.12 if open_expr else 0.4
                jobs.append(dict(out=str(alt), **sh2))
            rows.append((t, str(base), str(alt) if alt else None, talk))
        table[cut] = rows
    return jobs, table


def export():
    import subprocess
    subprocess.run([sys.executable, str(ROOT / "src" / "three_d" / "props_tex.py"), str(TEX)], check=True)
    jobs, _ = _jobs()
    D3.mkdir(parents=True, exist_ok=True)
    cfg = dict(tex_dir=str(TEX), board0=board_png("dots", lines=["……"]), shots=jobs)
    (D3 / "shots.json").write_text(json.dumps(cfg, ensure_ascii=False, indent=1))
    print(f"{len(jobs)} 枚 -> {D3 / 'shots.json'}")


DROP_ALWAYS = ("fx_hands", "fx_wall_board", "fx_wall_text", "fx_buttons", "fx_trap")


def apply(cuts):
    """3D の静止画をカットに割り当てる。人物の2D 描画と、3D に描いてあるもの(手・ボード・ボタン・穴)は消す。"""
    _, table = _jobs()
    jp_en = {v: k for k, v in JP.items()}
    missing = []
    for c in cuts:
        spec = SHOTS.get(c.name)
        if not spec:
            continue
        rows = table[c.name]
        lack = [x for _, p, alt, _ in rows for x in (p, alt) if x and not Path(x).exists()]
        if lack:   # まだ描けていないカットは 2D のまま
            missing += lack
            continue
        # 口パクの話者は日本語名で照合する
        c.stills = [(res_t(t, _speech(c)), p, alt, jp_en.get(talk) if talk else None) for t, p, alt, talk in rows]
        c.actors = {}
        drop = DROP_ALWAYS + tuple(spec["drop"])
        c.stage_fx = [f for f in c.stage_fx if f.__qualname__.split(".")[0] not in drop]
        c.post_fx = [f for f in c.post_fx if f.__qualname__.split(".")[0] not in drop]
        c.cam = spec["cam"]
        c.vignette = 0.35
    if missing:
        print(f"注意: 3D の静止画が {len(missing)} 枚ありません。そのカットは 2D のままです(先に shoot.py を実行)")
    return cuts


if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "export":
        export()


# ---- 3D アニメーション版(anim3d.py) -----------------------------------------------------------
ANIM = D3 / "anim"
ANIM_FPS = 24


def _vowels(text):
    """セリフの母音の並び(pyopenjtalk の読み)。"""
    import pyopenjtalk
    out = []
    for p in pyopenjtalk.g2p(text).split():
        if p in ("a", "i", "u", "e", "o", "N"):
            out.append(p)
        elif p in ("A", "I", "U", "E", "O"):   # 無声化した母音は口をあまり開けない
            out.append(p.lower())
        elif p == "pau":
            out.append("pau")
    return out


def _speech(cut):
    """セリフごとの口パク用データ: 母音の時刻と、音声の大きさ(100Hz)。音声がなければ文字数から均等に。"""
    import numpy as np
    from src.stickman import voice
    rows = []
    groups = {}
    cur = None
    for ln in cut.lines:   # 文の途中で分けた行は、最初の行の音声を共有している
        if ln.audio is not None:
            cur = ln
        elif not ln.voiced and cur is not None:
            pass
        else:
            cur = None
        groups[id(ln)] = cur
    for ln in cut.lines:
        spk = JP.get(ln.speaker.split("(")[0]) if ln.speaker else None
        if spk is None:
            continue
        head = groups.get(id(ln))
        env = None
        if head is not None:
            a = np.abs(head.audio)
            hop = voice.SR // 100
            n = len(a) // hop
            e = a[:n * hop].reshape(n, hop).max(axis=1)
            e = e / (e.max() + 1e-6)
            off = int(round((ln.start - head.start) * 100))
            m = int(round((ln.end - ln.start) * 100))
            env = [float(x) for x in e[off:off + m]]
        vs = [v for v in _vowels(ln.text)]
        dur = ln.end - ln.start
        # 声のある時間に母音を均等に並べる(音声があれば、声の大きい部分だけに)
        if env:
            on = [i for i, x in enumerate(env) if x > 0.08]
            tl = [ln.start + i / 100 for i in on] or [ln.start]
        else:
            tl = [ln.start + dur * i / 100 for i in range(100)]
        real = [v for v in vs if v != "pau"]
        vow = []
        if real:
            k = len(tl) / len(real)
            for j, v in enumerate(real):
                t0 = tl[min(len(tl) - 1, int(j * k))]
                t1 = tl[min(len(tl) - 1, int((j + 1) * k) - 1)] + 0.01
                vow.append([round(t0, 3), round(max(t1, t0 + 0.05), 3), v])
        rows.append(dict(start=round(ln.start, 3), end=round(ln.end, 3), speaker=spk, vowels=vow, env=env))
    return rows


def export_anim(cuts, res=(1280, 720), samples=4, name="anim.json"):
    """anim3d.py 用の指示(anim.json)を書く。cuts は layout 済み(音声があれば音声の長さ)のカット。"""
    import subprocess
    subprocess.run([sys.executable, str(ROOT / "src" / "three_d" / "props_tex.py"), str(TEX)], check=True)
    define()
    out = []
    for c in cuts:
        spec = SHOTS.get(c.name)
        if not spec:
            continue
        lines = _speech(c)
        segs = [dict(t=res_t(t, lines), shot=sh) for t, sh, _ in spec["stills"]]
        dolly = [spec["cam"][0][0], spec["cam"][1][0]]
        if spec.get("coverage"):
            segs = coverage_segments(spec["stills"][0][1], lines)
            dolly = [1.0, 1.03]
        out.append(dict(name=c.name, dur=round(c.dur, 3), out_dir=str(ANIM / c.name),
                        segments=segs, lines=lines, dolly=dolly))
    cfg = dict(tex_dir=str(TEX), board0=board_png("dots", lines=["……"]), fps=ANIM_FPS, res=list(res),
               samples=samples, cuts=out)
    D3.mkdir(parents=True, exist_ok=True)
    (D3 / name).write_text(json.dumps(cfg, ensure_ascii=False))
    print(f"{len(out)} カット / {sum(x['dur'] for x in out):.1f} 秒 -> {D3 / name}")


def apply_anim(cuts):
    """描き終わった 3D アニメのカットを差し込む(フレームがそろっていないカットは静止画版か 2D のまま)。"""
    define()
    for c in cuts:
        reuse = getattr(c, "reuse", None)
        if reuse:   # 回想: 前に描いたカットのフレームを使う
            src, start = reuse
            d = ANIM / src
            n = len(list(d.glob("*.png"))) if d.exists() else 0
            if n == 0:
                print(f"注意: 回想 {c.name} の元 {src} のフレームがありません")
                continue
            c.frames = (str(d), ANIM_FPS, n, int(round(start * ANIM_FPS)))
            c.stills, c.actors, c.stage_fx = [], {}, []
            c.cam = c.reuse_cam or ((1.0, 960, 540), (1.04, 960, 540))
            c.vignette = 0.3
            continue
        spec = SHOTS.get(c.name)
        d = ANIM / c.name
        if not spec or not d.exists():
            continue
        n = int(round(c.dur * ANIM_FPS))
        if not (d / f"{n - 1:05d}.png").exists():
            print(f"注意: {c.name} のアニメが途中までです。静止画版を使います")
            continue
        c.frames = (str(d), ANIM_FPS, n)
        c.stills = []
        c.actors = {}
        drop = DROP_ALWAYS + tuple(spec["drop"])
        c.stage_fx = [f for f in c.stage_fx if f.__qualname__.split(".")[0] not in drop]
        c.post_fx = [f for f in c.post_fx if f.__qualname__.split(".")[0] not in drop]
        c.cam = ((1.0, 960, 540), (1.0, 960, 540))   # カメラの動きは 3D で付けてある
        c.vignette = 0.3
    return cuts
