"""第2話「3人の10分間」全編のカット定義(prompts/sannin_no_juppun/script.md に対応)。

使い方(リポジトリのルートで):
    python3 -m src.episodes.sannin_no_juppun.episode --no-voice              # 全編を書き出す(声なし)
    python3 -m src.episodes.sannin_no_juppun.episode --no-voice --preview    # 各カットの静止画だけ
出力: assets/output/sannin_no_juppun/episode/
"""
from __future__ import annotations

import copy
import sys
from pathlib import Path

from src.stickman import render
from src.stickman.render import Cut, Line, concat, render_cut
from src.episodes.shiroi_koe.fx import fx_highlight, fx_text

from . import bgs  # noqa: F401  仮背景を登録する
from . import fx
from .bgs import HANGER_X
from .cast import CAST, h

OUT = Path(__file__).resolve().parents[3] / "assets" / "output" / "sannin_no_juppun" / "episode"
CUTS: list[Cut] = []
BY_NAME: dict[str, Cut] = {}
STAGE, CORR, ROOM, STAIRS, GYM, MAKEUP = "BG_STAGE", "BG_CORRIDOR", "BG_CLASSROOM", "BG_STAIRS", "BG_GYM", "BG_MAKEUP"


def C(name, bg, **kw) -> Cut:
    kw.setdefault("ambience", "school")   # "room" は山小屋用(薪のはぜる音が入る)なので使わない
    if bg == STAGE:
        kw["stage_fx"] = [fx.fx_platform] + kw.get("stage_fx", [])
    c = Cut(name, bg, **kw)
    c.layout()
    CUTS.append(c)
    BY_NAME[name] = c
    return c


def P(name, x, y, sc, facing=0, pose="relaxed", **kw):
    d = dict(x=x, y=y, scale=sc * h(name), facing=facing, pose=pose, mouth_open=0.0, head_tilt=0.0, tint=0.0, rotate=0.0)
    d.update(kw)
    return [(0, d)]


def K(track, t, **kw):
    track.append((t, kw))
    return track


def MED(name, x, facing=0, pose="relaxed", **kw):
    return P(name, x, 1150, 1.6, facing, pose, **kw)


def WIDE(name, x, facing=0, pose="relaxed", **kw):
    return P(name, x, 1010, 0.85, facing, pose, **kw)


def L(spk, text, **kw):
    return Line(spk, text, **kw)


def N(text, **kw):
    return Line(None, text, **kw)


def miyu_fx(track, scissors=True):
    return [fx.fx_scissors(track, scissors)]


def one(name, bg, who, lines, x=960, facing=0, pose="relaxed", eyes="normal", props=None, scissors=True, **kw):
    """1人の寄りのカット。ミユは首のはさみ付き。"""
    tr = MED(who, x, facing, pose, eyes=eyes, props=props or [])
    st = list(kw.pop("stage_fx", []))
    if who == "ミユ":
        st += miyu_fx(tr, scissors)
    if who.startswith("アカリ") and who == "アカリ":
        st = [fx.fx_dress(tr)] + st
    kw.setdefault("cam", ((1.0, x, 540), (1.04, x, 520)))
    return C(name, bg, actors={who: tr}, stage_fx=st, lines=lines, **kw)


def replay(src_name, t0, t1, *, hl=None, label=None, name=None, lines=True):
    src = BY_NAME[src_name]
    c = copy.copy(src)
    c.name = name or f"{src_name}_re{len([x for x in CUTS if x.name.startswith(src_name + '_re')])}"
    c.offset = max(0.0, t0)
    c.dur = max(0.8, min(t1, src.dur) - c.offset)
    c.cam_dur = src.dur
    c.memory = True
    c.memory_fx = [fx_highlight(*hl, label or "", at=0.35)] if hl else (
        [fx_highlight(-999, -999, 1, label, at=0.35)] if label else [])
    c.fade_in = c.fade_out = 0.0
    c.flash = []
    c.sfx = [(c.offset, "whoosh", 0.5)] + [s for s in src.sfx if c.offset <= s[0] < c.offset + c.dur]
    c.drone = False
    if not lines:
        c.lines = []
    CUTS.append(c)
    BY_NAME[c.name] = c
    return c


def replay_line(src_name, idx, **kw):
    ln = BY_NAME[src_name].lines[idx]
    return replay(src_name, ln.start - 0.25, ln.end + 0.45, **kw)


# =============================================================================
def build():
    CUTS.clear()
    BY_NAME.clear()

    # ---- S00 フック ----------------------------------------------------------
    C("s00_a", CORR, tone="dark", fade_in=0.6, dur=1.6, sfx=[(0.4, "boom", 0.6)], cam=((1.0, 960, 540), (1.05, 960, 540)),
      post_fx=[fx_text("きゃああっ!", size=120, y=300, color=(255, 230, 230), at=0.3)])
    C("s00_b", ROOM, stage_fx=[fx.fx_hanging_dress(slashed=True)], cam=((1.0, 1300, 560), (1.4, HANGER_X, 600)), drone=True,
      lines=[N("文化祭の本番20分前。", pause=0.3), N("主役のドレスが、切り裂かれた。", pause=0.6)])
    three = {"ソウタ": P("ソウタ", 640, 1000, 0.85, 0, tint=0.85), "レン": P("レン", 960, 1000, 0.85, 0, tint=0.85),
             "ミユ": P("ミユ", 1280, 1000, 0.85, 0, tint=0.85)}
    C("s00_c", "BLACK", actors=three, ambience=None, drone=True, cam=((1.0, 960, 540), (1.06, 960, 560)),
      lines=[N("その10分間、控室の近くにいたのは、3人。", pause=0.4), N("3人の話は、どれも本当に聞こえた。", pause=0.6)])
    C("s00_d", "BLACK", ambience=None, dur=3.4, fade_out=0.8, post_fx=[fx_text("3人の10分間", at=0.4, size=160)], sfx=[(0.4, "boom", 1.0)])

    # ---- S01 前日のリハーサル(伏線#1, #2) ---------------------------------------------
    ak = K(P("アカリ", 980, 624, 0.8, 1, "hands_up"), 1.6, x=1160, facing=-1)
    K(ak, 2.6, x=1260, facing=1)
    K(ak, 2.7, rotate=18, pose="shrug", eyes="wide")
    K(ak, 3.4, rotate=0, pose="relaxed", eyes="closed")
    C("s01_a", STAGE, actors={"アカリ": ak}, stage_fx=[fx.fx_dress(ak, caught=(2.6, 3.6))], fade_in=0.8, time_card="前日",
      cam=((1.0, 960, 540), (1.05, 1100, 520)), sfx=[(2.7, "thud", 0.6)], lead=0.6,
      lines=[N("文化祭の前の日。", pause=0.2), N("演劇部は、最後のリハーサルをしていた。", pause=1.6)])
    one("s01_b", STAGE, "アカリ", [L("アカリ", "あぶなっ!", emotion="shout"), L("アカリ", "すそ踏んじゃった!", pause=0.3)],
        x=1000, pose="shrug", eyes="closed", stage_fx=[], cam=((1.0, 1000, 500), (1.03, 1000, 500)))
    C("s01_c", STAGE, actors={"ソウタ": WIDE("ソウタ", 400, 1, "point")}, cam=((1.4, 500, 700), (1.4, 500, 700)),
      lines=[L("ソウタ", "主役がコケんなよー!", emotion="shout", pause=0.3)])
    one("s01_d", STAGE, "ミユ", [L("ミユ", "先生、すそ、もう少しだけ短く……。", pause=0.2)], x=900, facing=1, pose="cards")
    one("s01_e", STAGE, "オオタ先生", [L("オオタ先生", "すそが見せ場なんだ!", emotion="shout", pause=0.3)], x=1000, facing=-1, pose="hands_up")
    one("s01_f", STAGE, "ソウタ", [L("ソウタ", "出た、口ぐせ!", emotion="shout", pause=0.5)], x=1000, pose="point")
    one("s01_g", STAGE, "ミユ", [], x=900, facing=1, eyes="down", dur=1.8)

    intro = [("ソウタ", "照明係のソウタ。クラス一のお調子者。", "point"),
             ("レン", "レン。王子役。学年で一番の人気者。", "arms_cross"),
             ("ミユ", "衣装係のミユ。主役のドレスを、3か月かけて縫った。", "relaxed"),
             ("アカリ", "主役のアカリ。", "hands_up"),
             ("カナエ", "大道具係のカナエ。主役のオーディションに落ちた。", "arms_cross"),
             ("オオタ先生", "顧問のオオタ先生。", "relaxed")]
    for i, (n, text, pose) in enumerate(intro):
        tr = MED(n, 960, 0, pose)
        st = miyu_fx(tr) if n == "ミユ" else ([fx.fx_dress(tr)] if n == "アカリ" else [])
        C(f"s01_i{i}", STAGE, actors={n: tr}, stage_fx=st, cam=((1.02, 960, 520), (1.06, 960, 500)),
          post_fx=[fx_text(n, size=100, y=170, color=CAST[n].tag_color())], lines=[N(text, pause=0.4)], sfx=[(0, "tick", 0.6)])
    one("s01_j", STAGE, "カナエ", [L("カナエ", "あんなドレス、破れちゃえばいいのに。", emotion="whisper", pause=0.3)], x=1000, facing=-1,
        pose="arms_cross", eyes="down")
    one("s01_k", STAGE, "ソウタ", [L("ソウタ", "……こわっ。", pause=0.5)], x=900, facing=1, pose="shrug", eyes="wide")

    # ---- S01b 本番当日のにぎわい ------------------------------------------------------------
    crowd = {}
    for i, n in enumerate(["カナエ", "レン", "ソウタ"]):
        tr = K(WIDE(n, -200 - i * 300, 1, "relaxed", walk=True), 4.0, x=500 + i * 380, walk=True)
        K(tr, 4.01, walk=False)
        crowd[n] = tr
    C("s01b_a", CORR, actors=crowd, time_card="13:30", fade_in=0.6, cam=((1.0, 960, 540), (1.04, 960, 560)), lead=0.6,
      lines=[N("文化祭当日。", pause=0.3), N("体育館では、2時20分から演劇部の公演が始まる。", pause=1.2)])
    one("s01b_b", CORR, "ソウタ", [L("ソウタ", "レン、顔こわばってるぞ。", pause=0.2), L("ソウタ", "王子様が緊張してどうすんだよ。")], x=900, facing=1, pose="point")
    one("s01b_c", CORR, "レン", [L("レン", "うるさいな。", pause=0.2), L("レン", "体育館、もう満員らしいぞ。", pause=0.3),
                                L("レン", "最前列、俺のファンクラブだって。")], x=1000, facing=-1, pose="arms_cross")
    one("s01b_d", CORR, "ソウタ", [L("ソウタ", "自分で言うな。", pause=0.5)], x=900, facing=1, pose="shrug", eyes="closed")
    ak = MED("アカリ(練習)", 1000, -1, "relaxed")
    C("s01b_e", CORR, actors={"アカリ(練習)": ak}, cam=((1.0, 1000, 540), (1.04, 1000, 520)),
      lines=[L("アカリ", "ねえ、ソウタ。", pause=0.2), L("アカリ", "本番、台の上の照明、ちょっと明るめにしてくれる?", pause=0.3),
             L("アカリ", "足もと、よく見えるように。", pause=0.5)])
    one("s01b_f", CORR, "ソウタ", [L("ソウタ", "任せろ。", pause=0.2), L("ソウタ", "主役を一番輝かせるのが、照明の仕事だからな。", pause=0.5)],
        x=900, facing=1, pose="hands_up")

    # ---- S02 本番当日 13:40 控室(伏線#3, #4) ----------------------------------------------
    mi = K(WIDE("ミユ", 1250, 1, "phone"), 2.0, pose="relaxed")
    C("s02_a", ROOM, actors={"ミユ": mi}, stage_fx=[fx.fx_hanging_dress()] + miyu_fx(mi), time_card="13:40", fade_in=0.5,
      cam=((1.0, 1200, 540), (1.05, 1250, 560)), dur=3.0)
    so = K(WIDE("ソウタ", 1700, 1, "shrug"), 0.3, pose="point")
    K(so, 1.0, pose="shrug")
    C("s02_b", ROOM, actors={"ソウタ": so, "ミユ": WIDE("ミユ", 1250, 1)}, stage_fx=[fx.fx_hanging_dress()] + miyu_fx(WIDE("ミユ", 1250, 1)),
      cam=((1.1, 1500, 600), (1.1, 1500, 600)), sfx=[(0.3, "thud", 0.4), (0.6, "thud", 0.4)],
      lines=[L("ソウタ", "なにこれ、開かねえ。", pause=0.1), L("ソウタ", "開かずの扉じゃん。")])
    mi = K(WIDE("ミユ", 1250, 1), 0.8, x=1600, walk=True)
    K(mi, 1.6, walk=False, pose="hands_up")
    K(mi, 2.2, pose="relaxed")
    C("s02_c", ROOM, actors={"ミユ": mi, "ソウタ": WIDE("ソウタ", 1820, -1, "shrug")},
      stage_fx=[fx.fx_hanging_dress()] + miyu_fx(mi), cam=((1.1, 1500, 600), (1.1, 1500, 600)), sfx=[(2.0, "door", 0.7)], lead=1.0,
      lines=[L("ミユ", "コツがあるの。", pause=1.4)])
    one("s02_d", ROOM, "ソウタ", [L("ソウタ", "おお、職人。")], x=1000, pose="point")
    one("s02_e", ROOM, "ミユ", [L("ミユ", "3か月、毎日ここで縫ってたから。", pause=0.4)], x=900, facing=1)
    one("s02_f", ROOM, "ソウタ", [L("ソウタ", "そういや、廊下の電球切れてたわ。", pause=0.1), L("ソウタ", "替えてくる。")], x=1000, pose="shrug")

    # ---- S03 事件 14:00(伏線#5, #6, #8) ------------------------------------------------
    ak = K(WIDE("アカリ(練習)", 700, -1, "relaxed", walk=True), 1.0, x=350, walk=True)
    K(ak, 1.01, walk=False, pose="hands_up", eyes="wide")
    C("s03_a", CORR, actors={"アカリ(練習)": ak}, time_card="14:00", cam=((1.0, 500, 540), (1.0, 500, 540)),
      sfx=[(1.0, "door", 0.6), (1.05, "boom", 0.8)], dur=2.4,
      post_fx=[fx_text("きゃああっ!", size=110, y=260, color=(255, 230, 230), at=1.05)])
    gather = {"アカリ(練習)": WIDE("アカリ(練習)", 700, 1, "hands_up", eyes="wide"), "レン": WIDE("レン", 500, 1, "relaxed", eyes="wide"),
              "カナエ": WIDE("カナエ", 320, 1, "arms_cross"), "オオタ先生": WIDE("オオタ先生", 950, 1, "relaxed")}
    C("s03_b", ROOM, actors=gather, stage_fx=[fx.fx_hanging_dress(slashed=True), fx.fx_ribbon_on_handle()],
      cam=((1.0, 960, 540), (1.04, 1100, 560)), shake=[(0, 0.6, 6)],
      lines=[L("レン", "うそだろ……。", pause=0.4)])
    one("s03_c", ROOM, "カナエ", [L("カナエ", "わ、私じゃない!", emotion="shout"), L("カナエ", "カッターなんか使ってない!", emotion="shout")],
        x=1000, pose="hands_up", eyes="wide")
    sen = K(WIDE("オオタ先生", 1250, 1, "relaxed"), 0.5, pose="kneel")
    C("s03_d", ROOM, actors={"オオタ先生": sen}, stage_fx=[fx.fx_hanging_dress(slashed=True), fx.fx_ribbon_on_handle()],
      cam=((1.15, 1350, 640), (1.2, 1380, 640)),
      lines=[L("オオタ先生", "……切り口がまっすぐだ。", pause=0.3), L("オオタ先生", "カッターじゃ、こうは切れない。", pause=0.2),
             L("オオタ先生", "布用のはさみだ。", pause=0.5)])
    one("s03_d2", ROOM, "オオタ先生", [L("オオタ先生", "本番まで、あと20分……。", pause=0.4),
                                       L("オオタ先生", "アカリ、練習用のドレスで出るしかない。", pause=0.2), L("オオタ先生", "いけるか?", pause=0.4)],
        x=1000, facing=-1, pose="arms_cross")
    one("s03_d3", ROOM, "アカリ(練習)", [L("アカリ", "……大丈夫。", pause=0.2), L("アカリ", "出られます。", pause=0.6)], x=1000, facing=1)
    one("s03_d4", ROOM, "レン", [L("レン", "……アカリ、落ち着いてるな。", emotion="whisper", pause=0.5)], x=960, facing=-1, pose="arms_cross")
    one("s03_d5", ROOM, "オオタ先生", [L("オオタ先生", "念のため、持ち物を見せてくれ。", pause=0.4)], x=1000, facing=-1, pose="point")
    C("s03_d6", ROOM, actors={"カナエ": WIDE("カナエ", 800, 1, "hands_up", eyes="wide"), "オオタ先生": WIDE("オオタ先生", 1150, -1, "point")},
      stage_fx=[fx.fx_cutter(980, 860)], cam=((1.1, 960, 640), (1.15, 960, 660)),
      lines=[L("オオタ先生", "カナエ。カッターか。", pause=0.3), L("カナエ", "大道具で使ってるだけです!", emotion="shout", pause=0.4)])
    one("s03_d7", ROOM, "ソウタ", [L("ソウタ", "でも先生、カッターじゃこうは切れないって……。", pause=0.4)], x=960, pose="shrug")
    one("s03_d8", ROOM, "オオタ先生", [L("オオタ先生", "……そうだったな。", pause=0.3), L("オオタ先生", "ミユ、お前の裁ちばさみは?", pause=0.4)],
        x=1000, facing=-1, pose="arms_cross")
    one("s03_d9", ROOM, "ミユ", [L("ミユ", "……体育館に、置いてきました。", pause=0.2), L("ミユ", "小物と一緒に。", pause=0.5)],
        x=900, facing=1, eyes="down", scissors=False)
    one("s03_e", ROOM, "オオタ先生", [L("オオタ先生", "1時50分から10分間", pause=0.1), L("オオタ先生", "この近くにいたのは……", pause=0.3)],
        x=1000, facing=-1, pose="arms_cross")
    trio = {"ソウタ": WIDE("ソウタ", 620, 1), "レン": WIDE("レン", 860, 1, "arms_cross"), "ミユ": WIDE("ミユ", 1100, 1, eyes="down"),
            "オオタ先生": WIDE("オオタ先生", 1450, -1, "point")}
    C("s03_f", ROOM, actors=trio, stage_fx=[fx.fx_hanging_dress(slashed=True), fx.fx_ribbon_on_handle()] + miyu_fx(trio["ミユ"]),
      cam=((1.0, 1000, 540), (1.04, 1000, 560)),
      lines=[L("オオタ先生", "ソウタ、レン、ミユ。", pause=0.3), L("オオタ先生", "一人ずつ、話してくれ。", pause=0.6)])

    # ---- S04 ソウタの10分間(伏線#8) ----------------------------------------------------------
    C("s04_t", "BLACK", ambience=None, dur=2.4, post_fx=[fx.fx_title_card("ソウタの10分間", CAST["ソウタ"].tag_color())], sfx=[(0, "whoosh", 0.6)])
    so = P("ソウタ", 350, 640, 0.85, 1, "hands_up")
    mi = K(WIDE("ミユ", 350, 1, "relaxed", walk=True), 2.4, x=-200, walk=True, facing=-1)
    C("s04_a", CORR, actors={"ソウタ": so, "ミユ": mi}, stage_fx=[fx.fx_ladder()] + miyu_fx(mi), time_card="13:50",
      cam=((1.0, 700, 540), (1.0, 700, 540)), lines=[L("ミユ", "体育館に小物、運んでくるね。", pause=1.4)])
    sen = K(WIDE("オオタ先生", -200, 1, "relaxed", walk=True), 2.6, x=2200, walk=True)
    C("s04_a2", CORR, actors={"ソウタ": P("ソウタ", 350, 640, 0.85, 1, "hands_up"), "オオタ先生": sen}, stage_fx=[fx.fx_ladder()],
      time_card="13:51", cam=((1.0, 700, 540), (1.0, 900, 540)),
      lines=[L("オオタ先生", "ソウタ、落ちるなよ。", pause=0.2), L("ソウタ", "落ちませんって。", pause=0.2),
             L("オオタ先生", "すそが見せ場なんだからな!", emotion="shout", pause=0.2), L("ソウタ", "照明関係ないじゃん……。", pause=0.6)])
    re = K(WIDE("レン", -200, 1, "relaxed", walk=True), 1.6, x=350, walk=True, facing=1)
    K(re, 1.61, walk=False)
    K(re, 2.6, tint=0.0, x=360)
    C("s04_b", CORR, actors={"ソウタ": P("ソウタ", 350, 640, 0.85, 1, "hands_up"), "レン": re}, stage_fx=[fx.fx_ladder()], time_card="13:52",
      cam=((1.0, 700, 540), (1.0, 700, 540)), sfx=[(2.4, "door", 0.5)],
      lines=[L("レン", "王冠、取ってくる。", pause=0.2), L("ソウタ", "王子様は大変だねえ。", pause=0.6)])
    re = K(WIDE("レン", 350, -1, "phone", props=["crown"]), 0.4, walk=True)
    K(re, 2.0, x=-250, walk=True)
    C("s04_c", CORR, actors={"ソウタ": P("ソウタ", 350, 640, 0.85, 1, "hands_up"), "レン": re}, stage_fx=[fx.fx_ladder()], time_card="13:53",
      cam=((1.0, 700, 540), (1.0, 700, 540)), dur=2.2, sfx=[(0.0, "door", 0.5)])
    ka = K(WIDE("カナエ", -200, 1, "relaxed", walk=True), 1.4, x=480, walk=True)
    K(ka, 1.41, walk=False, eyes="wide")
    K(ka, 2.6, facing=-1, walk=True)
    K(ka, 3.8, x=-250, walk=True)
    so = K(P("ソウタ", 350, 640, 0.85, 1, "hands_up"), 1.8, facing=-1, eyes="wide")
    C("s04_d", CORR, actors={"ソウタ": so, "カナエ": ka}, stage_fx=[fx.fx_ladder()], time_card="13:55",
      cam=((1.0, 700, 540), (1.0, 700, 540)), lead=4.0, lines=[L("ソウタ", "……なんだよ。", pause=0.6)])
    so = K(P("ソウタ", 350, 640, 0.85, 1, "hands_up"), 0.8, y=540)
    C("s04_e", CORR, actors={"ソウタ": so}, stage_fx=[fx.fx_ladder(), fx.fx_hatch(0.8)], time_card="13:56",
      cam=((1.0, 960, 540), (1.0, 960, 540)), sfx=[(2.0, "door", 0.9)], lead=3.2, tail=0.8,
      lines=[L("ソウタ", "……風かな。", pause=0.8)])
    ak = K(WIDE("アカリ(練習)", 1100, -1, "relaxed", walk=True), 1.4, x=470, walk=True)
    K(ak, 1.41, walk=False, pose="hands_up", eyes="wide")
    so = K(P("ソウタ", 350, 640, 0.85, 1, "hands_up"), 1.45, rotate=-20, pose="shrug", eyes="wide")
    K(so, 2.0, rotate=0)
    C("s04_f", CORR, actors={"ソウタ": so, "アカリ(練習)": ak}, stage_fx=[fx.fx_ladder()], time_card="14:00",
      cam=((1.0, 700, 540), (1.0, 700, 540)), sfx=[(1.4, "door", 0.5), (1.45, "boom", 0.8)], dur=3.0,
      post_fx=[fx_text("きゃああっ!", size=100, y=250, color=(255, 230, 230), at=1.45)])
    C("s04_g", ROOM, tone="dark", dur=1.2, cam=((1.0, 960, 540), (1.0, 960, 540)), ambience=None)
    C("s04_h", ROOM, dur=1.4, cam=((1.0, 960, 540), (1.0, 960, 540)), sfx=[(0.0, "tick", 0.8)],
      stage_fx=[fx.fx_hanging_dress(slashed=True)])
    one("s04_i", CORR, "ソウタ", [L("ソウタ", "俺が見たのは、それだけ。", pause=0.6)], x=960, pose="shrug")

    # ---- S05 レンの10分間(伏線#4, #7) -------------------------------------------------------
    C("s05_t", "BLACK", ambience=None, dur=2.4, post_fx=[fx.fx_title_card("レンの10分間", CAST["レン"].tag_color())], sfx=[(0, "whoosh", 0.6)])
    C("s05_a", GYM, actors={"レン": WIDE("レン", 700, 1, "phone", props=["script"])}, time_card="13:50",
      cam=((1.0, 900, 540), (1.03, 900, 550)),
      lines=[L("レン", "「姫、この星をあなたに」……", pause=0.3), L("レン", "いや、「この星を、あなたに」か。", pause=0.3),
             L("レン", "……やべ、王冠、控室に忘れた。", pause=0.6)])
    re = K(WIDE("レン", 400, 1, "relaxed", walk=True), 1.6, x=1100, walk=True)
    K(re, 1.61, walk=False, pose="phone", props=["crown"])
    C("s05_b", ROOM, actors={"レン": re}, stage_fx=[fx.fx_hanging_dress()], time_card="13:52",
      cam=((1.0, 1100, 540), (1.03, 1150, 550)), lead=2.0,
      lines=[L("レン", "ドレスは、ちゃんと掛かってた。", pause=0.6)])
    mi = WIDE("ミユ", 1050, 1, "relaxed", eyes="down")
    re = K(WIDE("レン", 1700, -1, "relaxed", walk=True, props=["crown"]), 1.2, x=1300, walk=True)
    K(re, 1.21, walk=False)
    C("s05_c", STAIRS, actors={"ミユ": mi, "レン": re}, stage_fx=miyu_fx(mi), time_card="13:53",
      cam=((1.0, 1150, 560), (1.03, 1150, 560)), lead=1.4,
      lines=[L("レン", "あれ、ミユ?", pause=0.1), L("レン", "まだここ?", pause=0.2)])
    one("s05_d", STAIRS, "ミユ", [L("ミユ", "あ……うん。", pause=0.2), L("ミユ", "ちょっと、忘れ物思い出して。", pause=0.5)],
        x=900, facing=1, eyes="down")
    mi = K(WIDE("ミユ", -200, 1, "relaxed", walk=True), 1.2, x=900, walk=True)
    K(mi, 1.21, walk=False, pose="slump")
    C("s05_e", GYM, actors={"ミユ": mi, "レン": WIDE("レン", 1350, -1, "relaxed", props=["crown"])}, stage_fx=miyu_fx(mi, False),
      time_card="13:58", cam=((1.0, 1100, 560), (1.03, 1100, 560)), lead=1.4,
      lines=[L("レン", "走ってきたの?", pause=0.2), L("ミユ", "階段、急いで。", pause=0.5)])
    one("s05_e2", GYM, "レン", [L("レン", "そのあとミユは、小物の箱を", pause=0.1), L("レン", "ずっといじってた。", pause=0.5)], pose="arms_cross")
    one("s05_f", GYM, "レン", [L("レン", "俺が覚えてるのは、それくらい。", pause=0.6)], pose="arms_cross")

    # ---- S06 ミユの10分間(嘘が混ざる) -------------------------------------------------------
    C("s06_t", "BLACK", ambience=None, dur=2.4, post_fx=[fx.fx_title_card("ミユの10分間", CAST["ミユ"].tag_color())], sfx=[(0, "whoosh", 0.6)])
    mi = K(WIDE("ミユ", 1250, 1, "phone"), 1.6, facing=-1, walk=True)
    K(mi, 4.0, x=200, walk=True)
    C("s06_a", ROOM, actors={"ミユ": mi}, stage_fx=[fx.fx_hanging_dress()] + miyu_fx(mi), time_card="13:50",
      cam=((1.0, 960, 540), (1.0, 960, 540)), lines=[L("ミユ", "最後に確認したとき、ドレスは何ともなかった。", pause=0.8)])
    mi = K(WIDE("ミユ", 1250, 1, "cards"), 1.0, pose="relaxed")
    C("s06_b", GYM, actors={"ミユ": mi}, stage_fx=miyu_fx(mi), time_card="13:52", cam=((1.0, 1300, 560), (1.03, 1300, 560)),
      lines=[L("ミユ", "13時52分には、もう体育館にいた。", pause=0.2), L("ミユ", "小物を並べてた。", pause=0.3),
             L("ミユ", "そのあとは、ずっと体育館。", pause=0.5)])
    one("s06_b2", GYM, "ミユ", [L("ミユ", "あのドレス、星の模様を", pause=0.1), L("ミユ", "一つずつ手で縫ったの。", pause=0.3),
                                  L("ミユ", "アカリが着たら、絶対きれいだと思って。", pause=0.6)], x=960, eyes="down")
    one("s06_c", GYM, "ミユ", [L("ミユ", "……私が、あのドレスを切るわけない。", pause=0.3), L("ミユ", "3か月かけて、作ったんだから。", pause=0.6)],
        x=960, eyes="down")

    one("s06_d", ROOM, "オオタ先生", [L("オオタ先生", "カナエ。", pause=0.2), L("オオタ先生", "ソウタは、1時55分にお前が控室をのぞいたと言ってる。", pause=0.4)],
        x=1000, facing=-1, pose="arms_cross")
    one("s06_e", ROOM, "カナエ", [L("カナエ", "……アカリに、謝ろうと思って。", pause=0.3), L("カナエ", "昨日、ひどいこと言ったから。", pause=0.3),
                                 L("カナエ", "でも誰もいなかったから、すぐ戻った。", pause=0.3), L("カナエ", "中には入ってない。", pause=0.6)],
        x=1000, facing=-1, eyes="down")
    one("s06_f", ROOM, "ソウタ", [L("ソウタ", "……それは、俺も見てた。", pause=0.2), L("ソウタ", "のぞいただけで、入ってない。", pause=0.6)], x=960, pose="arms_cross")

    # ---- S07 視聴者への挑戦 ------------------------------------------------------------------
    names = ["ソウタ", "レン", "ミユ", "カナエ"]
    lineup = {n: P(n, 480 + i * 320, 900, 0.8, 0, "relaxed") for i, n in enumerate(names)}

    def fx_names(img, draw, t, cut):
        for i, n in enumerate(names):
            draw.text((480 + i * 320, 960), n, font=fx.font(52), fill=CAST[n].tag_color(), anchor="mm", stroke_width=6, stroke_fill=(10, 10, 12))

    def countdown(img, draw, t, cut):
        if 5.0 <= t < 15.0:
            draw.text((960, 400), str(10 - int(t - 5.0)), font=fx.font(150), fill=(255, 210, 120), anchor="mm", stroke_width=6, stroke_fill=(10, 10, 12))
    C("s07_a", "BLACK", actors=lineup, stage_fx=miyu_fx(lineup["ミユ"]), ambience=None, fade_in=0.6, lead=0.8, tail=11.0,
      post_fx=[fx_names, fx_text("ドレスを切ったのは、誰か。", at=0.3, size=90, y=150),
               fx_text("あなたは誰だと思う? コメントで教えてください", at=3.0, size=46, y=250, color=(255, 220, 150)), countdown],
      sfx=[(5.0 + k, "tick", 0.6) for k in range(10)],
      lines=[N("ドレスを切ったのは、誰か。", pause=0.4), N("3人の話を、重ねてみてください。", pause=0.3)])

    # ---- S08 解決編(ソウタ) -----------------------------------------------------------------
    C("s08_a", "BLACK", ambience=None, post_fx=[fx.fx_timeline()], fade_in=0.4,
      lines=[L("ソウタ", "3人の話、重ねてみたんだけど。", pause=0.8)])
    C("s08_b", "BLACK", ambience=None, post_fx=[fx.fx_timeline(53)], sfx=[(0, "tick", 0.6)],
      lines=[L("ソウタ", "1時53分。", pause=0.2), L("ソウタ", "ミユは「体育館にいた」。", pause=0.2),
             L("ソウタ", "でもレンは、階段でミユに会ってる。", pause=0.4)])
    replay("s05_c", 0.0, 99, label="レンの10分間 13:53")
    C("s08_c", "BLACK", ambience=None, post_fx=[fx.fx_timeline(56)], sfx=[(0, "tick", 0.6)],
      lines=[L("ソウタ", "1時56分。", pause=0.2), L("ソウタ", "後ろの扉が、ガラガラ鳴った。", pause=0.3),
             L("ソウタ", "あの扉、コツがないと開かない。", pause=0.4)])
    replay("s02_c", 0.0, 99, hl=(1600, 655, 120), label="伏線#3")
    one("s08_d", CORR, "ソウタ", [L("ソウタ", "扉の取っ手には、ピンクのリボン。", pause=0.4)], pose="point")
    replay("s03_b", 0.0, 2.0, hl=(1722, 672, 70), label="伏線#5", lines=False)
    C("s08_e", "BLACK", ambience=None, post_fx=[fx.fx_timeline(58)], sfx=[(0, "tick", 0.6)],
      lines=[L("ソウタ", "1時58分。", pause=0.2), L("ソウタ", "体育館に来たミユは、息を切らせてて", pause=0.1),
             L("ソウタ", "首のはさみが無かった。", pause=0.4)])
    replay("s05_e", 0.8, 99, hl=(900, 560, 110), label="伏線#4・#7")
    one("s08_f", CORR, "ソウタ", [L("ソウタ", "先生は、布用のはさみだって言った。", pause=0.6)], pose="arms_cross")
    replay_line("s03_d", 2, label="伏線#6")
    one("s08_f2", CORR, "ソウタ", [L("ソウタ", "体育館に置いてきたっていう、はさみ。", pause=0.2), L("ソウタ", "レン、見てきてくれた?", pause=0.4)], pose="point")
    re = K(WIDE("レン", 1100, 1, "kneel"), 1.0, pose="phone")
    C("s08_f3", GYM, actors={"レン": re}, stage_fx=[fx.fx_props_box(open_=True, scissors=True)], cam=((1.1, 1300, 640), (1.2, 1350, 680)),
      lines=[L("レン", "小物の箱の、一番底にあった。", pause=0.3), L("レン", "リボンが、ちぎれてる。", pause=0.6)])
    one("s08_g", CORR, "ソウタ", [L("ソウタ", "……ミユ、お前だったんだな。", pause=1.2)], eyes="down", lead=0.8)
    mi = K(MED("ミユ", 960, 0, "relaxed", eyes="down"), 1.8, pose="slump")
    C("s08_h", CORR, actors={"ミユ": mi}, stage_fx=miyu_fx(mi, False), cam=((1.0, 960, 540), (1.08, 960, 520)), lead=2.0, drone=True,
      lines=[L("ミユ", "…………うん。", emotion="sad", pause=0.4), L("ミユ", "私が切った。", emotion="sad", pause=0.8)])

    # ---- S09 動機 ------------------------------------------------------------------------------
    one("s09_a", CORR, "ミユ", [L("ミユ", "また、すそが引っかかったら……", emotion="sad", pause=0.3), L("ミユ", "アカリが、落ちる。", emotion="sad", pause=0.6)],
        eyes="sad", scissors=False)
    replay("s01_a", 1.8, 4.4, hl=(1180, 640, 120), label="伏線#1", lines=False)
    one("s09_b", CORR, "ミユ", [L("ミユ", "短くしてって頼んだ。", pause=0.2), L("ミユ", "でも、ダメだった。", pause=0.3),
                               L("ミユ", "縫い直す時間も、なかった。", pause=0.4)], eyes="sad", scissors=False)
    replay_line("s01_e", 0, label="伏線#2")
    one("s09_c", CORR, "ミユ", [L("ミユ", "ドレスがなければ", pause=0.1), L("ミユ", "アカリは練習用の短いので出られる。", pause=0.4),
                               L("ミユ", "だから……", pause=0.4), L("ミユ", "私が、切った。", emotion="sad", pause=0.8)], eyes="sad", scissors=False)

    # ---- S10 本番 -----------------------------------------------------------------------------
    ak = K(P("アカリ(練習)", 980, 624, 0.8, 1, "hands_up"), 1.8, x=1160, facing=-1)
    K(ak, 2.8, x=1260, facing=1, pose="hands_up")
    K(ak, 4.0, x=1300)
    C("s10_a", STAGE, actors={"アカリ(練習)": ak}, stage_fx=[fx.fx_dress(ak, long=False, color=(170, 210, 240))],
      post_fx=[fx.fx_spot(1140, 560)], fade_in=0.8, time_card="14:20", cam=((1.0, 1100, 540), (1.08, 1180, 520)), lead=0.6,
      lines=[N("14時20分。幕が上がった。", pause=3.0)])
    mi = MED("ミユ", 960, 1, "relaxed", eyes="closed")
    C("s10_b", STAGE, actors={"ミユ": mi}, stage_fx=miyu_fx(mi, False), tone="dark", cam=((1.0, 960, 540), (1.06, 960, 520)), dur=3.0)
    C("s10_c", STAGE, actors={"ソウタ": MED("ソウタ", 960, -1, "point")}, tone="dark", cam=((1.0, 960, 540), (1.04, 960, 530)), dur=2.4)

    C("s10_d", STAGE, actors={"アカリ(練習)": P("アカリ(練習)", 1200, 624, 0.8, 0, "bow"), "レン": P("レン", 1000, 624, 0.8, 0, "bow")},
      stage_fx=[fx.fx_dress(P("アカリ(練習)", 1200, 624, 0.8, 0, "bow"), long=False, color=(170, 210, 240))],
      post_fx=[fx.fx_applause], cam=((1.0, 1100, 540), (1.04, 1100, 540)), dur=3.6, sfx=[(0.2, "whoosh", 0.3)])
    one("s10_e", STAGE, "オオタ先生", [L("オオタ先生", "……ミユ。", pause=0.4), L("オオタ先生", "すまなかった。", pause=0.3),
                                     L("オオタ先生", "見せ場にこだわって、一番大事なものを見てなかった。", pause=0.6)],
        x=1000, facing=1, pose="bow", eyes="down")
    one("s10_f", STAGE, "ミユ", [L("ミユ", "……いいんです。", pause=0.3), L("ミユ", "アカリが、無事なら。", pause=0.6)], x=900, facing=-1,
        eyes="closed", scissors=False)

    # ---- S11 最後の一撃(伏線#8) ---------------------------------------------------------------
    one("s11_a", CORR, "ソウタ", [L("ソウタ", "……待てよ。", pause=0.5), L("ソウタ", "アカリが叫んだのって", pause=0.1),
                                 L("ソウタ", "電気がつく前だったよな。", pause=0.4)], tone="sepia", eyes="wide", fade_in=0.8)
    replay("s04_f", 1.0, 3.0, label="ソウタの10分間 14:00", lines=False)
    replay("s04_g", 0.0, 1.2, label="電気がつく前", lines=False)
    one("s11_b", CORR, "ソウタ", [L("ソウタ", "暗くて、奥のドレスなんか", pause=0.1), L("ソウタ", "見えなかったはずなのに。", pause=0.6)],
        tone="sepia", eyes="wide")
    ak = WIDE("アカリ(練習)", 800, 1, "relaxed", eyes="wide")
    C("s11_c", MAKEUP, actors={"アカリ(練習)": ak}, stage_fx=[fx.fx_window_shadow(1.0, 3.2)], memory=True, time_card="13:56",
      sfx=[(0, "whoosh", 0.5), (0.8, "door", 0.6)],
      cam=((1.0, 1300, 540), (1.15, 1400, 480)), dur=3.6)
    ak = K(WIDE("アカリ(練習)", 1500, -1, "relaxed"), 0.6, walk=True)
    K(ak, 2.0, x=1150, walk=True)
    K(ak, 2.01, walk=False)
    mi = WIDE("ミユ", 700, 1, "relaxed", eyes="down")
    C("s11_d", CORR, actors={"ミユ": mi, "アカリ(練習)": ak}, stage_fx=miyu_fx(mi, False), tone="sepia", cam=((1.0, 960, 540), (1.04, 960, 560)),
      lead=2.2, lines=[L("アカリ", "ミユ。", pause=0.6)])
    one("s11_e", CORR, "アカリ(練習)", [L("アカリ", "知ってたよ。", pause=0.8)], tone="sepia", x=1000, facing=-1)
    one("s11_e2", CORR, "アカリ(練習)", [L("アカリ", "隣のメイク室で、扉の音を聞いた。", pause=0.2), L("アカリ", "窓から、ミユが見えた。", pause=0.4),
                                       L("アカリ", "だから、先に大きな声を出したの。", pause=0.2), L("アカリ", "ミユが疑われる前に、全部終わらせたくて。", pause=0.6)],
        tone="sepia", x=1000, facing=-1, eyes="down")
    one("s11_f", CORR, "ミユ", [L("ミユ", "……え?", pause=0.6)], tone="sepia", x=900, facing=1, eyes="wide", scissors=False)
    one("s11_g", CORR, "アカリ(練習)", [L("アカリ", "……ありがとう。", pause=0.4), L("アカリ", "次は、もっとかわいいの作ってね。", pause=0.8)],
        tone="sepia", x=1000, facing=-1, pose="hands_up")
    mi = K(MED("ミユ", 900, 1, "relaxed", eyes="closed"), 1.0, pose="hands_up")
    C("s11_h", CORR, actors={"ミユ": mi}, stage_fx=miyu_fx(mi, False), tone="sepia", cam=((1.0, 900, 540), (1.06, 900, 520)),
      dur=3.0, fade_out=1.4)

    C("s12_a", "BLACK", ambience=None, fade_in=0.8, fade_out=1.0, dur=9.0,
      post_fx=[fx_text("あなたは、何個の伏線に", at=0.6, size=76, y=420),
               fx_text("気づけましたか?", at=0.6, size=76, y=530),
               fx_text("気づいた伏線を、コメントで教えてください。", at=3.0, size=48, y=700, color=(255, 220, 150))])
    return CUTS


def main():
    if "--no-voice" in sys.argv:
        render.VOICE = False
    # 第2話の声(Higgs Field / ElevenLabs v4)。manifest.json の (話者, 文) で引く
    from src.stickman import voice
    voice.HF_DIR = Path(__file__).resolve().parents[3] / "assets" / "source" / "voices_hf_ep2"
    voice._HF_INDEX = None
    cuts = build()
    print(f"カット数 {len(cuts)} / 合計 {sum(c.dur for c in cuts) / 60:.1f} 分")
    only = [a.split("=", 1)[1].split(",") for a in sys.argv if a.startswith("--only=")]
    only = only[0] if only else None
    if "--preview" in sys.argv:
        for c in cuts:
            if only and c.name not in only:
                continue
            render_cut(c, CAST, OUT / "preview", preview_frames=[c.dur * 0.6])
        print("preview ->", OUT / "preview")
        return
    mp4s = []
    for i, c in enumerate(cuts):
        path = OUT / "cuts" / f"{c.name}.mp4"
        if (only and c.name not in only and path.exists()) or ("--resume" in sys.argv and path.exists()):
            mp4s.append(path)
            continue
        print(f"[{i + 1}/{len(cuts)}] {c.name} {c.dur:.1f}s", flush=True)
        mp4s.append(render_cut(c, CAST, OUT / "cuts"))
    out = concat(mp4s, OUT / "sannin_no_juppun_ep02.mp4")
    print("done ->", out)


if __name__ == "__main__":
    main()
