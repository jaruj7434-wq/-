"""第2話「頭上注意」全編のカット定義(prompts/zujou_chui/script.md に対応)。

使い方(リポジトリのルートで):
    python3 -m src.episodes.zujou_chui.episode --no-voice              # 全編を書き出す(声なし)
    python3 -m src.episodes.zujou_chui.episode --no-voice --preview    # 各カットの静止画だけ
    python3 -m src.episodes.zujou_chui.episode --no-voice --only=s01_c
出力: assets/output/zujou_chui/episode/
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
from .cast import CAST, h

OUT = Path(__file__).resolve().parents[3] / "assets" / "output" / "zujou_chui" / "episode"
CUTS: list[Cut] = []
BY_NAME: dict[str, Cut] = {}
HALL, LOBBY = "BG_HALL", "BG_LOBBY"


# ---- 短縮記法 ---------------------------------------------------------------

def C(name, bg, **kw) -> Cut:
    kw.setdefault("ambience", "room")
    if bg == LOBBY:   # ロビーには必ず鴨居と札がある
        kw["stage_fx"] = [fx.fx_posts] + kw.get("stage_fx", []) + [fx.fx_lintel]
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


def SEAT(name, facing=0, pose="kneel", **kw):
    return P(name, fx.SEATS[name], 1000, 0.95, facing, pose, **kw)


def L(spk, text, **kw):
    return Line(spk, text, **kw)


def N(text, **kw):
    return Line(None, text, **kw)


def hall(names=("タツヤ", "マリ", "サキ", "ケンジ", "ユウタ"), items=("food", "beer"), poses=None, eyes=None, extra=()):
    poses, eyes = poses or {}, eyes or {}
    facing = {"タツヤ": 1, "マリ": 1, "サキ": 0, "ケンジ": -1, "ユウタ": -1}
    a = {n: SEAT(n, facing[n], poses.get(n, "kneel"), eyes=eyes.get(n, "normal")) for n in names}
    st = [fx.fx_low_table(*items)] + [f(a) for f in extra]
    return a, st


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
    c.time_card = None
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


def countdown(start, n=10):
    def f(img, draw, t, cut):
        if start <= t < start + n:
            draw.text((960, 400), str(n - int(t - start)), font=fx.font(150), fill=(255, 210, 120), anchor="mm",
                      stroke_width=6, stroke_fill=(10, 10, 12))
    return f


# =============================================================================
def build():
    CUTS.clear()
    BY_NAME.clear()

    # ---- S00 フック ----------------------------------------------------------
    yu0 = K(P("ユウタ", 1500, 1010, 0.85, 1, "relaxed", walk=True), 1.2, x=1600, walk=True)
    K(yu0, 1.21, walk=False, pose="phone", props=["ice"])
    C("s00_a", LOBBY, actors={"ユウタ": yu0}, ambience=None, fade_in=0.8, lead=1.0,
      post_fx=[fx.fx_cctv(21, 59, 56, speed=1.0, blink_at=4.0)], cam=((1.0, 960, 540), (1.03, 1000, 540)),
      lines=[N("夜10時。", pause=0.2), N("防犯カメラに映っていたのは、一人の男だった。", pause=0.6)])
    C("s00_b", "BG_HANARE_EXT", ambience="wind", tone="dark", stage_fx=[fx.fx_hanare_lintel(False)],
      cam=((1.0, 960, 540), (1.1, 960, 600)), drone=True,
      lines=[N("その同じ時刻、離れで", pause=0.1), N("一人の男が殺された。", pause=0.8)], sfx=[(2.5, "thud", 0.5)])
    C("s00_c", "BLACK", ambience=None, lead=0.6, tail=4.2, fade_out=1.0,
      lines=[N("カメラに映った男には、人は殺せない。", pause=0.6), N("……はずだった。", pause=0.2)],
      post_fx=[fx_text("頭上注意", at=5.0, size=170)], sfx=[(5.0, "boom", 1.0)])

    # ---- S01 到着 ------------------------------------------------------------
    walk = {}
    for i, (n, x) in enumerate([("ケンジ(私服)", 1000), ("タツヤ(私服)", 820), ("マリ(私服)", 660), ("サキ(私服)", 510), ("ユウタ(私服)", 370)]):
        tr = P(n, x - 900, 1010, 0.7, 1, "relaxed", walk=True)
        K(tr, 5.5, x=x, walk=True)
        K(tr, 5.51, walk=False)
        walk[n] = tr
    C("s01_a", "BG_RYOKAN_EXT", ambience="wind", fade_in=1.0, lead=1.0, actors=walk, cam=((1.0, 960, 540), (1.04, 900, 560)),
      lines=[N("湖のほとりの古い旅館に", pause=0.1), N("高校の同級生が集まった。", pause=0.4), N("卒業から、10年だった。", pause=0.5)])
    C("s01_b", "BG_RYOKAN_EXT", ambience="wind", actors={"タツヤ(私服)": MED("タツヤ(私服)", 900, 1, "hands_up")},
      cam=((1.0, 900, 540), (1.04, 900, 520)),
      lines=[L("タツヤ(私服)", "いやー、着いた着いた!", emotion="shout"), L("タツヤ(私服)", "幹事の俺に感謝しろよ!")])
    C("s01_c", "BG_RYOKAN_EXT", ambience="wind", actors={"ユウタ(私服)": MED("ユウタ(私服)", 1000, -1, "point")},
      cam=((1.0, 1000, 560), (1.04, 1000, 560)), lines=[L("ユウタ(私服)", "運転したの俺だけどな!", emotion="shout")])

    # ロビー: ケンジが鴨居にゴンッ(伏線#1)。笑いの場面として撮る
    ke = K(P("ケンジ(私服)", -150, 1010, 0.85, 1, "relaxed", walk=True), 2.2, x=505, walk=True)
    K(ke, 2.21, walk=False, eyes="closed", head_tilt=-12)
    K(ke, 2.5, pose="shrug")
    others = {}
    for n, x in [("タツヤ(私服)", 330), ("ユウタ(私服)", 170), ("マリ(私服)", 30), ("サキ(私服)", -100)]:
        tr = K(P(n, x - 500, 1010, 0.85, 1, "relaxed", walk=True), 2.4, x=x, walk=True)
        K(tr, 2.41, walk=False)
        others[n] = tr
    ok = P("おかみ", 1150, 1010, 0.85, -1, "relaxed")
    C("s01_d", LOBBY, actors={"ケンジ(私服)": ke, **others, "おかみ": ok}, stage_fx=[fx.fx_bump(ke, 2.2)],
      sfx=[(0.0, "door", 0.6), (2.2, "thud", 1.0)], cam=((1.0, 700, 560), (1.0, 700, 560)), lead=2.6,
      lines=[L("ケンジ(私服)", "っ……!", pause=0.3)])
    C("s01_e", LOBBY, actors={"ユウタ(私服)": MED("ユウタ(私服)", 700, 1, "hands_up")}, cam=((1.0, 760, 560), (1.04, 760, 560)),
      lines=[L("ユウタ(私服)", "ダッセー!", emotion="shout"), L("ユウタ(私服)", "ケンジ、10年たっても変わんねえな!")])
    C("s01_f", LOBBY, actors={"おかみ": MED("おかみ", 1250, -1, "bow")}, cam=((1.0, 1200, 540), (1.04, 1200, 530)),
      lines=[L("おかみ", "まあ、大丈夫ですか。", pause=0.2), L("おかみ", "背の高い方は、みなさんぶつけるんですよ。")])
    ke2 = K(WIDE("ケンジ(私服)", 505, 1, "shrug", head_tilt=-20), 0.8, pose="relaxed")
    C("s01_g", LOBBY, actors={"ケンジ(私服)": ke2, **{n: WIDE(n, x) for n, x in [("タツヤ(私服)", 330), ("ユウタ(私服)", 170)]}},
      cam=((1.15, 560, 600), (1.15, 560, 600)), lines=[L("ケンジ(私服)", "……気をつけます。", pause=0.6)])
    C("s01_h", LOBBY, actors={"おかみ": MED("おかみ", 1250, -1, "relaxed")}, cam=((1.0, 1200, 540), (1.03, 1200, 530)),
      lines=[L("おかみ", "売店は、夜10時まで開いております。", pause=0.2), L("おかみ", "どうぞ、ごゆっくり。")])

    intro = [("タツヤ(私服)", "幹事のタツヤ。親の会社を継いだ社長。", "hands_up"),
             ("ケンジ(私服)", "ケンジ。車の整備工。昔から、口数が少なかった。", "arms_cross"),
             ("ユウタ(私服)", "ユウタ。クラスのお調子者。", "point"),
             ("マリ(私服)", "マリ。タツヤとは、高校時代につきあっていた。", "relaxed"),
             ("サキ(私服)", "サキ。看護師。", "arms_cross")]
    for i, (n, text, pose) in enumerate(intro):
        nm = n.split("(")[0]
        C(f"s01_i{i}", LOBBY, actors={n: MED(n, 960, 0, pose)}, cam=((1.02, 960, 520), (1.06, 960, 500)),
          post_fx=[fx_text(nm, size=110, y=170, color=CAST[nm].tag_color())], lines=[N(text, pause=0.4)], sfx=[(0, "tick", 0.6)])

    # ---- S02 風呂上がり(伏線#2) -------------------------------------------------
    ent = {}
    for i, n in enumerate(["ケンジ", "タツヤ", "マリ", "サキ", "ユウタ"]):
        tr = K(P(n, -200 - i * 160, 1010, 0.85, 1, "relaxed", walk=True), 3.4, x=1450 - i * 230, walk=True)
        K(tr, 3.41, walk=False)
        ent[n] = tr
    C("s02_a", HALL, actors=ent, fade_in=0.5, lead=0.6, time_card="18:30", cam=((1.0, 960, 540), (1.02, 960, 540)),
      lines=[N("風呂から上がると、5人は旅館の浴衣に着替えた。", pause=0.5)])
    C("s02_b", HALL, actors={"ユウタ": MED("ユウタ", 1000, -1, "shrug")}, cam=((1.0, 1000, 560), (1.03, 1000, 550)),
      lines=[L("ユウタ", "浴衣だと、誰が誰だか分かんねえな!")])
    C("s02_c", HALL, actors={"タツヤ": MED("タツヤ", 900, 1, "point")}, cam=((1.0, 900, 540), (1.03, 900, 530)),
      lines=[L("タツヤ", "顔で分かれ、顔で。")])

    # ---- S03 夕食 ------------------------------------------------------------
    a, st = hall(poses={n: "glass" for n in ("タツヤ", "マリ", "サキ", "ケンジ", "ユウタ")})
    C("s03_a", HALL, actors=a, stage_fx=st, time_card="19:00", cam=((1.0, 960, 540), (1.03, 960, 560)),
      sfx=[(3.0, "clink", 0.7)], lines=[L("タツヤ", "じゃあ、10年ぶりの再会に。", pause=0.2), L("タツヤ", "乾杯!", emotion="shout", pause=0.2),
                                        L("全員", "乾杯!", emotion="shout", pause=0.6)])
    C("s03_b", HALL, actors={"ユウタ": MED("ユウタ", 1000, -1, "hands_up")}, cam=((1.0, 1000, 560), (1.03, 1000, 550)),
      lines=[L("ユウタ", "なあ、売店10時までだって!", pause=0.1), L("ユウタ", "あとでアイス買いに行こうぜ!")])
    C("s03_c", HALL, actors={"マリ": MED("マリ", 900, 1, "arms_cross", eyes="closed")}, cam=((1.0, 900, 540), (1.03, 900, 530)),
      lines=[L("マリ", "子どもか。")])
    C("s03_d", HALL, actors={"ユウタ": MED("ユウタ", 1000, -1, "point")}, cam=((1.0, 1000, 560), (1.03, 1000, 550)),
      lines=[L("ユウタ", "風呂上がりのアイスは、大人の特権だろ!")])

    C("s03_e", HALL, actors={"サキ": MED("サキ", 960, 1, "point")}, cam=((1.0, 960, 540), (1.03, 960, 530)),
      lines=[L("サキ", "覚えてる?", pause=0.2), L("サキ", "タツヤ、免許の試験、3回落ちたよね。")])
    C("s03_f", HALL, actors={"タツヤ": MED("タツヤ", 900, 1, "hands_up", eyes="closed")}, cam=((1.0, 900, 540), (1.03, 900, 530)),
      lines=[L("タツヤ", "やめろって!", emotion="shout")])
    C("s03_g", HALL, actors={"ユウタ": MED("ユウタ", 1000, -1, "point")}, cam=((1.0, 1000, 560), (1.03, 1000, 550)),
      lines=[L("ユウタ", "結局取れたの、卒業してからだったよな!")])
    C("s03_h", HALL, actors={"サキ": MED("サキ", 960, -1, "relaxed")}, cam=((1.0, 960, 540), (1.03, 960, 530)),
      lines=[L("サキ", "マリは高3の秋に、一発合格だったのに。")])
    C("s03_i", HALL, actors={"マリ": MED("マリ", 900, 1, "relaxed", eyes="down")}, cam=((1.0, 900, 540), (1.03, 900, 530)),
      lines=[L("マリ", "……うん。", pause=0.4)])
    a, st = hall(poses={"タツヤ": "hands_up", "ユウタ": "hands_up", "サキ": "glass"}, eyes={"マリ": "down"})
    C("s03_j", HALL, actors=a, stage_fx=st, dur=2.0, cam=((1.0, 960, 540), (1.02, 960, 550)))

    yu = K(MED("ユウタ", 1000, -1, "glass"), 0.4, head_tilt=-25)
    K(yu, 1.2, head_tilt=0, pose="hands_up")
    C("s03_k", HALL, actors={"ユウタ": yu}, cam=((1.0, 1000, 560), (1.03, 1000, 550)), lead=1.2,
      lines=[L("ユウタ", "おかわり!", emotion="shout")])
    C("s03_l", HALL, actors={"ケンジ": MED("ケンジ", 960, -1, "arms_cross")}, cam=((1.0, 960, 520), (1.03, 960, 510)),
      lines=[L("ケンジ", "飲みすぎるなよ。", pause=0.3), L("ケンジ", "ユウタは酔うと、何も覚えてないからな。")])
    C("s03_m", HALL, actors={"ユウタ": MED("ユウタ", 1000, -1, "shrug")}, cam=((1.0, 1000, 560), (1.03, 1000, 550)),
      lines=[L("ユウタ", "覚えてるって!", emotion="shout", pause=0.3), L("ユウタ", "……たぶん!")])
    C("s03_n", HALL, actors={"タツヤ": MED("タツヤ", 900, 1, "point")}, cam=((1.0, 900, 540), (1.03, 900, 530)),
      lines=[L("タツヤ", "修学旅行の夜、廊下で寝てたの誰だよ。")])
    C("s03_o", HALL, actors={"ユウタ": MED("ユウタ", 1000, -1, "bow")}, cam=((1.0, 1000, 560), (1.03, 1000, 550)),
      lines=[L("ユウタ", "記憶にございません!", emotion="shout", pause=0.4)])
    a, st = hall(poses={"タツヤ": "hands_up", "ユウタ": "bow", "サキ": "hands_up", "マリ": "glass"})
    C("s03_p", HALL, actors=a, stage_fx=st, dur=1.8, cam=((1.0, 960, 540), (1.0, 960, 540)), shake=[(0, 0.6, 4)])

    C("s03_q", HALL, actors={"サキ": MED("サキ", 960, 0, "relaxed", eyes="down")}, cam=((1.0, 960, 540), (1.04, 960, 520)), lead=1.0,
      lines=[L("サキ", "……ミオちゃんにも、会いたかったな。", pause=0.6)])
    C("s03_r", HALL, actors={"ケンジ": MED("ケンジ", 960, 0, "relaxed", eyes="down")}, cam=((1.03, 960, 510), (1.06, 960, 500)),
      lines=[N("ミオは、ケンジの妹だった。", pause=0.6)])
    C("s03_s", HALL, actors={"サキ": MED("サキ", 960, -1, "relaxed", eyes="down")}, cam=((1.0, 960, 540), (1.04, 960, 520)),
      lines=[L("サキ", "亡くなったの、高3の12月だったよね。", pause=0.3), L("サキ", "雪の夜だった。", pause=0.5)])
    C("s03_t", HALL, actors={"ケンジ": MED("ケンジ", 960, -1, "relaxed", eyes="down")}, cam=((1.03, 960, 510), (1.06, 960, 500)),
      lines=[L("ケンジ", "……ああ。", pause=0.6)])
    C("s03_u", HALL, actors={"サキ": MED("サキ", 960, -1, "relaxed", eyes="down")}, cam=((1.0, 960, 540), (1.04, 960, 520)),
      lines=[L("サキ", "ひき逃げの犯人、まだ見つかってないんだよね。", pause=0.6)])
    ta = K(MED("タツヤ", 900, 1, "glass"), 0.8, pose="relaxed")
    C("s03_v", HALL, actors={"タツヤ": ta}, cam=((1.0, 900, 540), (1.04, 900, 520)), sfx=[(0.8, "clink", 0.5)], lead=2.0,
      lines=[L("タツヤ", "……しんみりすんなって!", pause=0.2), L("タツヤ", "ほら、飲もうぜ!")])

    a, st = hall(poses={"タツヤ": "point"})
    C("s03_w", HALL, actors=a, stage_fx=st, time_card="21:00", cam=((1.25, 560, 640), (1.3, 560, 640)),
      lines=[L("タツヤ", "なあマリ、例の件だけどさ……。", emotion="whisper", pause=0.3)])
    C("s03_x", HALL, actors={"マリ": MED("マリ", 900, 1, "shout")}, cam=((1.0, 900, 540), (1.08, 900, 500)), shake=[(0.2, 0.8, 8)],
      lines=[L("マリ", "もう払わない!", emotion="shout", pause=0.6)], sfx=[(0.2, "thud", 0.5)])
    a, st = hall(eyes={"サキ": "wide", "ケンジ": "wide", "ユウタ": "wide"})
    C("s03_y", HALL, actors=a, stage_fx=st, dur=1.6, cam=((1.0, 960, 540), (1.0, 960, 540)))
    ma = K(MED("マリ", 900, 1, "relaxed", eyes="down"), 2.4, facing=-1)
    K(ma, 2.6, x=-300, walk=True)
    K(ma, 4.0, x=-300)
    C("s03_z", HALL, actors={"マリ": ma}, cam=((1.0, 900, 540), (1.0, 900, 540)), sfx=[(3.6, "door", 0.6)],
      lines=[L("マリ", "……もう、終わりにして。", emotion="sad", pause=1.6)])
    ta = K(MED("タツヤ", 900, 1, "relaxed"), 2.4, facing=-1, walk=True)
    K(ta, 3.6, x=-300, walk=True)
    C("s03_za", HALL, actors={"タツヤ": ta}, cam=((1.0, 900, 540), (1.0, 900, 540)), sfx=[(3.4, "door", 0.6)],
      lines=[L("タツヤ", "……俺も、離れで一人で飲み直すわ。", pause=1.4)])
    a, st = hall(names=("サキ", "ケンジ", "ユウタ"))
    C("s03_zb", HALL, actors=a, stage_fx=st, cam=((1.0, 1200, 560), (1.03, 1200, 560)),
      lines=[L("ユウタ", "なんだよ、あの二人。", pause=0.3), L("サキ", "さあ……。", pause=0.5)])

    # ---- S04 21:30 ------------------------------------------------------------
    ke = K(SEAT("ケンジ", -1, "kneel"), 2.0, pose="relaxed", y=1000)
    a, st = hall(names=("サキ", "ユウタ"))
    a["ケンジ"] = K(ke, 2.4, x=2200, walk=True, facing=1)
    C("s04_a", HALL, actors=a, stage_fx=st, time_card="21:30", cam=((1.0, 1200, 560), (1.03, 1200, 560)),
      lines=[L("ケンジ", "飲みすぎた。", pause=0.1), L("ケンジ", "先に寝る。", pause=0.3),
             L("ユウタ", "えー!アイスは!?", emotion="shout"), L("ケンジ", "……お前が食え。", pause=1.0)])
    ok = K(P("おかみ", 300, 1010, 0.85, 1, "relaxed"), 1.0, pose="phone")
    a, st = hall(names=("サキ", "ユウタ"))
    a["おかみ"] = ok
    C("s04_b", HALL, actors=a, stage_fx=st, time_card="21:50", sfx=[(0.3, "tick", 0.6), (0.6, "tick", 0.6)],
      cam=((1.0, 960, 540), (1.03, 900, 550)), lead=1.0,
      lines=[L("おかみ", "はい。", pause=0.2), L("おかみ", "……離れのタツヤさんですね。", pause=0.2),
             L("おかみ", "お酒を一本。かしこまりました。", pause=0.5)])
    yu = K(MED("ユウタ", 1000, -1, "relaxed", eyes="wide"), 2.0, x=1000)
    K(yu, 2.2, facing=1, walk=True)
    K(yu, 3.0, x=2400, walk=True)
    C("s04_c", HALL, actors={"ユウタ": yu}, cam=((1.0, 1000, 560), (1.0, 1000, 560)), sfx=[(2.6, "door", 0.6)],
      lines=[L("ユウタ", "やべ、もうすぐ10時じゃん!", emotion="shout", pause=0.1), L("ユウタ", "売店!", emotion="shout", pause=1.2)])
    a, st = hall(names=("サキ",), poses={"サキ": "kneel"}, eyes={"サキ": "closed"})
    a["おかみ"] = P("おかみ", 300, 1010, 0.85, 1, "shrug", eyes="closed")
    C("s04_d", HALL, actors=a, stage_fx=st, dur=1.8, cam=((1.0, 700, 560), (1.02, 700, 560)))

    # ---- S05 22:10(伏線#8) ------------------------------------------------------
    yu = K(P("ユウタ", -200, 1010, 0.85, 1, "relaxed", walk=True, props=["icebag"]), 1.6, x=1300, walk=True)
    K(yu, 1.61, walk=False, pose="hands_up")
    a, st = hall(names=("サキ",))
    a["おかみ"] = P("おかみ", 300, 1010, 0.85, 1, "relaxed")
    a["ユウタ"] = yu
    C("s05_a", HALL, actors=a, stage_fx=st, time_card="22:10", sfx=[(0.0, "door", 0.6)], lead=1.8,
      cam=((1.0, 960, 540), (1.02, 1000, 550)),
      lines=[L("ユウタ", "売店、閉まる直前だった〜!", emotion="shout", pause=0.1), L("ユウタ", "セーフ!", emotion="shout", pause=0.3),
             L("ユウタ", "ほら、サキの分!", pause=0.1), L("ユウタ", "おかみさんの分も!")])
    C("s05_b", HALL, actors={"おかみ": MED("おかみ", 1000, -1, "bow", props=["ice"])}, cam=((1.0, 1000, 540), (1.03, 1000, 530)),
      lines=[L("おかみ", "まあ、ありがとうございます。")])
    C("s05_c", HALL, actors={"サキ": MED("サキ", 960, 1, "relaxed", props=["ice"])}, cam=((1.0, 960, 540), (1.03, 960, 530)),
      lines=[L("サキ", "ケンジの分は?")])
    yu = K(MED("ユウタ", 1000, -1, "point"), 2.0, pose="glass", head_tilt=-30)
    K(yu, 3.0, rotate=-80, x=900, y=1180, eyes="closed", head_tilt=0)
    def zzz(img, draw, t, cut):
        if t > 3.6:
            for i in range(3):
                ph = (t * 0.6 + i / 3) % 1
                draw.text((1150 + ph * 120, 700 - ph * 220), "Z", font=fx.font(int(50 + ph * 40)), fill=(255, 255, 255),
                          anchor="mm", stroke_width=5, stroke_fill=(20, 20, 24))
    C("s05_d", HALL, actors={"ユウタ": yu}, post_fx=[zzz], cam=((1.0, 1000, 560), (1.0, 1000, 600)), tail=2.4,
      sfx=[(3.0, "thud", 0.7)], lines=[L("ユウタ", "寝てるやつの分はなし!", emotion="shout", pause=1.2)])
    C("s05_e", HALL, actors={"サキ": MED("サキ", 960, 1, "relaxed", eyes="closed", props=["ice"])}, cam=((1.0, 960, 540), (1.03, 960, 530)),
      lines=[L("サキ", "……ほんとに、子どもなんだから。")])
    C("s05_f", HALL, actors={"おかみ": MED("おかみ", 1000, -1, "relaxed", props=["sake_tray"])}, cam=((1.0, 1000, 540), (1.03, 1000, 530)),
      lines=[L("おかみ", "では、離れにお酒をお持ちしますね。", pause=0.6)])

    # ---- S06 発見 ------------------------------------------------------------
    ok = K(P("おかみ", 300, 1010, 0.85, 1, "relaxed", walk=True, props=["sake_tray"]), 3.0, x=800, walk=True, scale=0.7)
    K(ok, 3.01, walk=False)
    C("s06_a", "BG_HANARE_EXT", actors={"おかみ": ok}, stage_fx=[fx.fx_hanare_lintel()], ambience="wind", time_card="22:15",
      cam=((1.0, 960, 540), (1.0, 960, 540)), dur=3.6, fade_in=0.4)
    C("s06_b", "BLACK", ambience=None, dur=1.4, sfx=[(0.0, "boom", 0.9)], post_fx=[fx_text("きゃああっ!", size=120, color=(255, 230, 230))])
    sa = K(P("サキ", 500, 1010, 0.85, 1, "relaxed", walk=True), 1.4, x=960, walk=True, scale=0.75 * 0.96)
    K(sa, 1.41, walk=False)
    C("s06_c", "BG_HANARE_EXT", actors={"サキ": sa}, stage_fx=[fx.fx_hanare_lintel()], ambience="wind",
      cam=((1.0, 960, 540), (1.5, 960, 560)), dur=2.0, sfx=[(0.0, "whoosh", 0.4)])
    body = P("タツヤ", 900, 990, 0.9, 1, "slump", rotate=88, eyes="closed")
    C("s06_d", "BG_HANARE_IN", actors={"タツヤ": body, "サキ": K(P("サキ", 1350, 1010, 0.9, -1, "hands_up", eyes="wide"), 1.2, pose="kneel", x=1150),
                                         "おかみ": P("おかみ", 1650, 1010, 0.9, -1, "hands_up", eyes="wide")},
      stage_fx=[fx.fx_body_scene], cam=((1.0, 1100, 560), (1.06, 1000, 600)), drone=True,
      lines=[L("サキ", "タツヤ!", emotion="shout", pause=1.4)], sfx=[(0.0, "heartbeat", 0.8)])
    C("s06_e", "BG_HANARE_IN", actors={"サキ": MED("サキ", 960, -1, "kneel", eyes="closed")}, cam=((1.0, 960, 560), (1.05, 960, 560)),
      dur=2.4, drone=True)
    C("s06_f", "BG_HANARE_IN", actors={"おかみ": MED("おかみ", 1000, -1, "hands_up", eyes="sad")}, cam=((1.0, 1000, 540), (1.04, 1000, 530)),
      lines=[L("おかみ", "さっき……10時前に", emotion="sad", pause=0.1), L("おかみ", "お電話いただいたばかりなのに……。", emotion="sad", pause=0.6)])

    # ---- S07 集合(伏線#9) ----------------------------------------------------------
    yu_sleep = P("ユウタ", 1550, 1010, 0.85, 1, "relaxed", rotate=-85, eyes="closed")
    ke = K(P("ケンジ", 2100, 1010, 0.85, -1, "relaxed", walk=True), 1.8, x=1150, walk=True)
    K(ke, 1.81, walk=False)
    C("s07_a", HALL, actors={"サキ": WIDE("サキ", 600, 1), "マリ": WIDE("マリ", 380, 1, "arms_cross"), "おかみ": WIDE("おかみ", 820, 1),
                             "ユウタ": yu_sleep, "ケンジ": ke}, stage_fx=[fx.fx_bandage(ke)], time_card="22:30", lead=2.2,
      cam=((1.0, 960, 540), (1.03, 1000, 550)), sfx=[(0.0, "door", 0.5)], lines=[L("サキ", "ケンジ、そのおでこ……。")])
    ke = MED("ケンジ", 960, -1, "relaxed", eyes="down")
    C("s07_b", HALL, actors={"ケンジ": ke}, stage_fx=[fx.fx_bandage(ke)], cam=((1.0, 960, 520), (1.03, 960, 510)),
      lines=[L("ケンジ", "寝ぼけて、部屋の柱にぶつけた。")])
    C("s07_c", HALL, actors={"おかみ": MED("おかみ", 1000, -1, "bow")}, cam=((1.0, 1000, 540), (1.03, 1000, 530)),
      lines=[L("おかみ", "うちは古い建物で、柱が低くて……", pause=0.1), L("おかみ", "申し訳ありません。")])
    C("s07_d", HALL, actors={"サキ": MED("サキ", 960, 1, "arms_cross")}, cam=((1.0, 960, 540), (1.03, 960, 530)),
      lines=[L("サキ", "警察は?")])
    C("s07_e", HALL, actors={"おかみ": MED("おかみ", 1000, -1, "relaxed")}, cam=((1.0, 1000, 540), (1.03, 1000, 530)),
      lines=[L("おかみ", "呼びました。", pause=0.2), L("おかみ", "でも、湖沿いの道が工事中で", pause=0.1), L("おかみ", "1時間はかかると……。")])
    C("s07_f", HALL, actors={"サキ": MED("サキ", 960, 0, "arms_cross")}, cam=((1.0, 960, 540), (1.06, 960, 510)),
      lines=[L("サキ", "タツヤが電話したのが、9時50分。", pause=0.2), L("サキ", "見つかったのが、10時15分。", pause=0.3),
             L("サキ", "その間に、誰かが離れに行った。", pause=0.6)])

    # ---- S08 マリへの疑い -------------------------------------------------------------
    ke = MED("ケンジ", 960, -1, "arms_cross")
    C("s08_a", HALL, actors={"ケンジ": ke}, stage_fx=[fx.fx_bandage(ke)], cam=((1.0, 960, 520), (1.03, 960, 510)),
      lines=[L("ケンジ", "マリ。", pause=0.2), L("ケンジ", "10時ごろ、どこにいた。")])
    C("s08_b", HALL, actors={"マリ": MED("マリ", 900, 1, "arms_cross", eyes="down")}, cam=((1.0, 900, 540), (1.03, 900, 530)),
      lines=[L("マリ", "……部屋にいた。", pause=0.2), L("マリ", "一人で。")])
    C("s08_c", HALL, actors={"ケンジ": ke}, stage_fx=[fx.fx_bandage(ke)], cam=((1.0, 960, 520), (1.03, 960, 510)),
      lines=[L("ケンジ", "「もう払わない」って、何のことだ。")])
    C("s08_d", HALL, actors={"マリ": MED("マリ", 900, 1, "shout")}, cam=((1.0, 900, 540), (1.05, 900, 520)),
      lines=[L("マリ", "関係ないでしょ!", emotion="shout")])
    C("s08_e", HALL, actors={"サキ": MED("サキ", 960, 1, "relaxed", eyes="sad")}, cam=((1.0, 960, 540), (1.03, 960, 530)),
      lines=[L("サキ", "マリ……。")])
    C("s08_f", HALL, actors={"マリ": MED("マリ", 900, 1, "hands_up", eyes="sad")}, cam=((1.0, 900, 540), (1.06, 900, 510)),
      lines=[L("マリ", "私じゃない!", emotion="shout", pause=0.2), L("マリ", "本当に、私じゃない……!", emotion="sad", pause=0.6)])

    # ---- S09 防犯カメラ(伏線#11) -------------------------------------------------------
    C("s09_a", LOBBY, actors={"おかみ": WIDE("おかみ", 1150, -1), "サキ": WIDE("サキ", 900, 1), "ケンジ": WIDE("ケンジ", 1400, -1),
                              "マリ": WIDE("マリ", 1650, -1, "arms_cross")},
      cam=((1.0, 1200, 540), (1.04, 1200, 560)),
      lines=[L("おかみ", "ロビーには、防犯カメラがございます。", pause=0.2), L("おかみ", "売店のところだけですが……。")])
    cam_y = K(P("ユウタ", -150, 1010, 0.85, 1, "relaxed", walk=True), 4.2, x=1600, walk=True)
    K(cam_y, 4.21, walk=False, pose="phone", props=["ice"])
    K(cam_y, 6.0, pose="relaxed")
    K(cam_y, 6.4, facing=-1, walk=True)
    K(cam_y, 9.0, x=2200, walk=True)
    C("s09_b", LOBBY, actors={"ユウタ": cam_y}, ambience=None, post_fx=[fx.fx_cctv(21, 59, 54, speed=1.0, blink_at=6.0), fx.fx_monitor_frame],
      cam=((1.0, 960, 540), (1.0, 960, 540)), dur=9.0, sfx=[(0.0, "static", 0.3)])
    C("s09_c", LOBBY, actors={"おかみ": MED("おかみ", 1000, -1, "point")}, cam=((1.0, 1000, 540), (1.03, 1000, 530)),
      lines=[L("おかみ", "10時前後に映っているのは", pause=0.1), L("おかみ", "この方お一人です。", pause=0.6)])
    ke = MED("ケンジ", 960, -1, "relaxed")
    C("s09_d", LOBBY, actors={"ケンジ": ke}, stage_fx=[fx.fx_bandage(ke)], cam=((1.0, 960, 520), (1.04, 960, 500)), lead=1.0,
      lines=[L("ケンジ", "……それ、俺だ。", pause=0.4), L("ケンジ", "寝る前に、アイスを買いに行った。", pause=0.6)])
    C("s09_e", LOBBY, actors={"マリ": MED("マリ", 900, 1, "relaxed", eyes="wide")}, cam=((1.0, 900, 540), (1.06, 900, 510)),
      lines=[L("マリ", "……じゃあ、その時間にアリバイがないのは……", emotion="sad", pause=0.3), L("マリ", "私だけ?", emotion="sad", pause=0.6)])
    C("s09_f", LOBBY, actors={"おかみ": WIDE("おかみ", 1150, -1, eyes="wide"), "サキ": WIDE("サキ", 900, 1, eyes="wide"),
                              "ケンジ": WIDE("ケンジ", 1400, -1), "マリ": WIDE("マリ", 1650, -1, "hands_up", eyes="sad")},
      cam=((1.0, 1300, 560), (1.06, 1350, 560)), dur=2.2, sfx=[(0.2, "heartbeat", 0.7)])
    sa = K(MED("サキ", 960, 1, "arms_cross"), 1.0, facing=-1, eyes="down")
    C("s09_g", LOBBY, actors={"サキ": sa}, cam=((1.0, 960, 540), (1.04, 960, 520)), dur=2.2)

    # ---- S10 視聴者への挑戦 ----------------------------------------------------------
    names = ["マリ", "ケンジ", "ユウタ", "サキ", "おかみ"]
    lineup = {n: P(n, 380 + i * 290, 900, 0.8, 0, "relaxed") for i, n in enumerate(names)}

    def fx_names(img, draw, t, cut):
        for i, n in enumerate(names):
            draw.text((380 + i * 290, 960), n, font=fx.font(52), fill=CAST[n].tag_color(), anchor="mm", stroke_width=6, stroke_fill=(10, 10, 12))
    C("s10_a", "BLACK", actors=lineup, ambience=None, fade_in=0.6, lead=0.8, tail=11.0,
      post_fx=[fx_names, fx_text("タツヤを殺したのは、誰か。", at=0.3, size=90, y=150),
               fx_text("あなたは誰だと思う? コメントで教えてください", at=4.0, size=46, y=250, color=(255, 220, 150)),
               countdown(5.6, 10)],
      sfx=[(5.6 + k, "tick", 0.6) for k in range(10)],
      lines=[N("タツヤを殺したのは、誰か。", pause=0.4), N("手がかりは、すべて出ています。", pause=0.3),
             N("動画を止めて、考えてみてください。", pause=0.3)])

    # ---- S11 解決編 ---------------------------------------------------------------------
    def saki(name, lines, pose="arms_cross", **kw):
        return C(name, HALL, actors={"サキ": MED("サキ", 960, 0, pose, **kw)}, cam=((1.0, 960, 540), (1.04, 960, 520)), lines=lines)

    sa = K(WIDE("サキ", 1200, 1, "relaxed"), 0.6, pose="kneel")
    yu = K(P("ユウタ", 1550, 1010, 0.85, 1, "relaxed", rotate=-85, eyes="closed"), 2.0, rotate=0, eyes="normal")
    C("s11_a", HALL, actors={"サキ": sa, "ユウタ": yu}, fade_in=0.6, time_card="23:00", cam=((1.0, 1300, 560), (1.1, 1400, 600)),
      lines=[L("サキ", "ユウタ。起きて。", pause=0.4), L("ユウタ", "ん……?なに……?", pause=0.4)])
    saki("s11_b", [L("サキ", "10時ごろ、どこにいた?")], "relaxed")
    C("s11_c", HALL, actors={"ユウタ": MED("ユウタ", 1000, -1, "shrug")}, cam=((1.0, 1000, 560), (1.03, 1000, 550)),
      lines=[L("ユウタ", "10時……?", pause=0.3), L("ユウタ", "え、俺、何してたっけ……?", pause=0.5)])
    saki("s11_d", [L("サキ", "浴衣の袂、見せて。")], "point")
    C("s11_e", "BLACK", ambience=None, post_fx=[fx.ins_receipt], dur=3.2, sfx=[(0.2, "whoosh", 0.5)])
    saki("s11_f", [L("サキ", "10時に売店でアイスを買ったのは、ユウタ。", pause=0.3),
                   L("サキ", "戻ってきたとき、自分で言ってた。", pause=0.1), L("サキ", "「閉まる直前だった」って。", pause=0.3)])
    replay_line("s05_a", 0, label="伏線#8")
    ke = MED("ケンジ", 960, -1, "arms_cross")
    C("s11_g", HALL, actors={"ケンジ": ke}, stage_fx=[fx.fx_bandage(ke)], cam=((1.0, 960, 520), (1.03, 960, 510)),
      lines=[L("ケンジ", "……俺も行った。", pause=0.2), L("ケンジ", "すれ違ったんだろ。")])
    saki("s11_h", [L("サキ", "カメラに映ってたのは、一人だけだった。", pause=0.3), L("サキ", "それに、あの映像の人……。", pause=0.4)])
    stop = P("ユウタ", 720, 1010, 0.85, 1, "relaxed")
    C("s11_i", LOBBY, actors={"ユウタ": stop}, ambience=None, memory=True,
      post_fx=[fx.fx_cctv(21, 59, 56, speed=0.0)], cam=((1.0, 960, 540), (1.0, 960, 540)), dur=3.4, sfx=[(0, "whoosh", 0.5)])
    BY_NAME["s11_i"].memory_fx = [fx_highlight(720, 470, 170, "伏線#11", at=1.6)]
    saki("s11_j", [L("サキ", "梁の下を、かがまずに通ってる。", pause=0.5)], "point")
    replay("s01_d", 1.4, 3.4, hl=(600, 470, 150), label="伏線#1", lines=False)
    saki("s11_k", [L("サキ", "ケンジは、着いたその日に", pause=0.1), L("サキ", "あの梁に頭をぶつけた。", pause=0.3),
                   L("サキ", "あの映像は、ケンジじゃない。", pause=0.5)])
    saki("s11_l", [L("サキ", "離れの入口も、低かった。", pause=0.2), L("サキ", "入口の柱の、高いところに", pause=0.1),
                   L("サキ", "血がついてた。", pause=0.4)])
    replay("s06_c", 0.0, 2.0, hl=(898, 512, 70), label="伏線#10", lines=False)
    saki("s11_m", [L("サキ", "そのおでこの傷", pause=0.1), L("サキ", "部屋の柱じゃないよね。", pause=0.5)], "point")
    replay_line("s07_b", 0, label="伏線#9")
    saki("s11_n", [L("サキ", "ユウタが10時に売店に行くことも", pause=0.1), L("サキ", "酔うと何も覚えてないことも", pause=0.1),
                   L("サキ", "ケンジは知ってた。", pause=0.3)])
    replay_line("s03_l", 1, label="伏線#3")
    replay_line("s03_b", 0, label="伏線#4")
    saki("s11_o", [L("サキ", "ユウタの買い物を", pause=0.1), L("サキ", "自分のアリバイにしたんだね。", pause=0.8)], "relaxed", eyes="sad")
    ke = K(MED("ケンジ", 960, -1, "arms_cross", eyes="down"), 2.4, pose="slump")
    C("s11_p", HALL, actors={"ケンジ": ke}, stage_fx=[fx.fx_bandage(ke)], cam=((1.0, 960, 520), (1.08, 960, 500)), lead=2.4, drone=True,
      lines=[L("ケンジ", "……ああ。", pause=0.5), L("ケンジ", "俺がやった。", pause=0.8)])

    # ---- S12 動機 -----------------------------------------------------------------------
    ke = MED("ケンジ", 960, -1, "slump", eyes="down")
    C("s12_a", HALL, actors={"ケンジ": ke}, stage_fx=[fx.fx_bandage(ke)], cam=((1.0, 960, 520), (1.04, 960, 510)),
      lines=[L("ケンジ", "ミオをはねた車、ずっと探してた。", pause=0.3), L("ケンジ", "整備工になったのも、そのためだ。", pause=0.5)])
    mio = P("ミオ", 1250, 1000, 0.75, -1, "relaxed")
    C("s12_b", "BG_SNOW_ROAD", actors={"ミオ": mio}, tone="sepia", memory=True, ambience="wind", snow=dict(count=220, speed=0.8, wind=-60),
      post_fx=[fx.fx_headlights(3.2)], sfx=[(0, "whoosh", 0.5), (3.0, "engine", 0.8), (4.6, "crash", 0.8)],
      cam=((1.0, 960, 540), (1.08, 1100, 600)), lead=0.6, tail=1.6, drone=True,
      lines=[N("10年前の12月。", pause=0.3), N("雪の夜道で、ミオは車にはねられた。", pause=0.3)])
    C("s12_c", "BG_SNOW_ROAD", tone="sepia", memory=True, ambience="wind", snow=dict(count=220, speed=0.8, wind=-60),
      cam=((1.08, 960, 600), (1.12, 960, 620)), lines=[N("車は、止まらなかった。", pause=0.8)])
    C("s12_d", HALL, actors={"ケンジ": ke}, stage_fx=[fx.fx_bandage(ke)], cam=((1.0, 960, 520), (1.05, 960, 500)),
      lines=[L("ケンジ", "先月、うちの工場の", pause=0.1), L("ケンジ", "古い修理記録を見つけた。", pause=0.3),
             L("ケンジ", "10年前の12月。", pause=0.2), L("ケンジ", "前のバンパーと、ライトの交換。", pause=0.4),
             L("ケンジ", "持ち主は……", pause=0.4), L("ケンジ", "タツヤの親父さんだった。", pause=0.5),
             L("ケンジ", "あいつは今日、ミオの話を聞いても", pause=0.1), L("ケンジ", "笑って酒を飲んでた。", emotion="sad", pause=0.8)])

    # ---- S13 最後の一撃 -----------------------------------------------------------------
    saki("s13_a", [L("サキ", "……待って。", pause=0.5), L("サキ", "10年前の12月。", pause=0.4),
                   L("サキ", "タツヤは、まだ免許を持ってなかった。", pause=0.5)], "relaxed", eyes="wide")
    replay_line("s03_g", 0, label="伏線#5")
    C("s13_b", HALL, actors={"ケンジ": MED("ケンジ", 960, -1, "relaxed", eyes="wide")}, stage_fx=[fx.fx_bandage(MED("ケンジ", 960, -1))],
      cam=((1.0, 960, 520), (1.06, 960, 500)), lines=[L("ケンジ", "……え?", pause=0.6)], sfx=[(0.2, "heartbeat", 0.7)])
    saki("s13_c", [L("サキ", "高3の12月に", pause=0.1), L("サキ", "あの車を運転できたのは……", pause=0.8)], "relaxed", eyes="sad")
    replay_line("s03_h", 0, label="伏線#5")
    ma = K(MED("マリ", 900, 1, "relaxed", eyes="down"), 2.0, pose="slump")
    C("s13_d", HALL, actors={"マリ": ma}, cam=((1.0, 900, 540), (1.08, 900, 520)), lead=1.6, drone=True,
      lines=[L("マリ", "……私が、運転してた。", emotion="sad", pause=0.5),
             L("マリ", "タツヤの家の車を、勝手に借りて……。", emotion="sad", pause=0.5),
             L("マリ", "タツヤは、全部隠してくれた。", emotion="sad", pause=0.3),
             L("マリ", "そのかわりに……", emotion="sad", pause=0.3), L("マリ", "10年間、お金を……。", emotion="sad", pause=0.8)])
    replay_line("s03_x", 0, label="伏線#7")
    ke = K(MED("ケンジ", 960, -1, "slump", eyes="wide"), 1.6, pose="kneel", eyes="closed")
    C("s13_e", HALL, actors={"ケンジ": ke}, stage_fx=[fx.fx_bandage(ke)], cam=((1.0, 960, 520), (1.1, 960, 620)), dur=3.6,
      sfx=[(1.6, "thud", 0.7)], drone=True)
    mari = P("マリ", 1100, 900, 0.5, -1, "kneel", eyes="down")
    C("s13_f", "BG_LAKE_DAWN", actors={"マリ": mari}, ambience="wind", fade_in=1.2, post_fx=[fx.fx_far_siren],
      cam=((1.0, 960, 540), (1.06, 1000, 560)), lead=2.0, tail=2.6, fade_out=2.0,
      lines=[N("頭の上に気をつけていた男は", pause=0.3), N("足もとにあった真実に", pause=0.2), N("最後まで気づかなかった。", pause=0.6)])

    # ---- S14 エンドカード ---------------------------------------------------------------
    C("s14_a", "BLACK", ambience=None, fade_in=0.8, fade_out=1.0, dur=9.0,
      post_fx=[fx_text("あなたは、何個の伏線に", at=0.6, size=76, y=420),
               fx_text("気づけましたか?", at=0.6, size=76, y=530),
               fx_text("気づいた伏線を、コメントで教えてください。", at=3.0, size=48, y=700, color=(255, 220, 150))])
    return CUTS


def main():
    if "--no-voice" in sys.argv:
        render.VOICE = False
    cuts = build()
    total = sum(c.dur for c in cuts)
    print(f"カット数 {len(cuts)} / 合計 {total / 60:.1f} 分")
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
    out = concat(mp4s, OUT / "zujou_chui_ep02.mp4")
    print("done ->", out)


if __name__ == "__main__":
    main()
