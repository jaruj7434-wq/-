"""第2話「最後の分け前」全編のカット定義(prompts/saigo_no_wakemae/script.md に対応)。

使い方(リポジトリのルートで):
    python3 -m src.episodes.saigo_no_wakemae.episode --no-voice              # 全編を書き出す(声なし)
    python3 -m src.episodes.saigo_no_wakemae.episode --no-voice --preview    # 各カットの静止画だけ
    python3 -m src.episodes.saigo_no_wakemae.episode --no-voice --only=s05_a,s05_b
出力: assets/output/saigo_no_wakemae/episode/
"""
from __future__ import annotations

import copy
import sys
from pathlib import Path

from src.stickman import render
from src.stickman.render import Cut, Line, concat, render_cut
from src.episodes.shiroi_koe.fx import fx_countdown, fx_highlight, fx_text

from . import bgs  # noqa: F401  仮背景を登録する
from . import fx
from .cast import CAST

OUT = Path(__file__).resolve().parents[3] / "assets" / "output" / "saigo_no_wakemae" / "episode"
CUTS: list[Cut] = []
BY_NAME: dict[str, Cut] = {}
ROOM = "BG_FACTORY_ROOM"


# ---- 短縮記法 ---------------------------------------------------------------

NOW = [23, 0]   # 休憩室の壁の時計の時刻(シーンごとに進める)


def at(hh, mm):
    NOW[:] = [hh, mm]


def C(name, bg, **kw) -> Cut:
    kw.setdefault("ambience", "factory")
    if bg == ROOM and not kw.pop("no_clock", False):
        kw["stage_fx"] = [fx.fx_clock(*NOW)] + [f for f in kw.get("stage_fx", []) if getattr(f, "_clock", False) is False]
    c = Cut(name, bg, **kw)
    c.layout()
    CUTS.append(c)
    BY_NAME[name] = c
    return c


def A(x, y, scale=1.0, facing=0, pose="stand", **kw):
    d = dict(x=x, y=y, scale=scale, facing=facing, pose=pose, mouth_open=0.0, head_tilt=0.0, tint=0.0, rotate=0.0)
    d.update(kw)
    return [(0, d)]


def K(track, t, **kw):
    track.append((t, kw))
    return track


def MED(x, facing=0, pose="relaxed", **kw):
    return A(x, 1150, 1.6, facing, pose, **kw)


def WIDE(x, facing=0, pose="relaxed", **kw):
    return A(x, 1010, 0.85, facing, pose, **kw)


def SEAT(name, facing=0, pose="relaxed", **kw):
    return A(fx.SEATS[name], 1000, 0.95, facing, pose, **kw)


def L(spk, text, **kw):
    return Line(spk, text, **kw)


def N(text, **kw):
    return Line(None, text, **kw)


def RADIO(text, **kw):
    return Line("ラジオ", text, color=(255, 236, 190), **kw)


def MIY(track, mud=False):
    """ミヤケの演出(コートのすそ、ひざの泥)。"""
    out = [fx.fx_coat_tail(track)]
    if mud:
        out.append(fx.fx_mud_knees(track))
    return out


def table_scene(names=("ゴウ", "リコ", "ジン", "ハル", "ミヤケ"), items=(), money_n=0, poses=None, eyes=None,
                clock=None, extra_fx=(), mud=False, tied=False):
    poses = poses or {}
    eyes = eyes or {}
    actors = {}
    for n in names:
        facing = {"ゴウ": 1, "リコ": 1, "ジン": 0, "ハル": -1, "ミヤケ": -1}[n]
        actors[n] = SEAT(n, facing, poses.get(n, "relaxed"), eyes=eyes.get(n, "normal"))
    st = []
    if "ミヤケ" in actors:
        st += MIY(actors["ミヤケ"], mud)
    if clock:
        at(*clock)
    if tied and "ゴウ" in actors:
        st.append(fx.fx_rope(actors["ゴウ"]))
    st.append(fx.fx_table(*items, money_n=money_n))
    st += list(extra_fx)
    return actors, st


def replay(src_name, t0, t1, *, hl=None, label=None, name=None, lines=True):
    """伏線回収: 元カットの t0〜t1 秒を、回想フィルター付きで再生し直す。"""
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


def ins(name, f, dur=None, **kw):
    """大写し(インサート)カット。"""
    kw.setdefault("cam", ((1.0, 960, 540), (1.0, 960, 540)))
    return C(name, "BLACK", post_fx=[f] + kw.pop("post", []), dur=dur, vignette=0.4, **kw)


# =============================================================================
def build():
    CUTS.clear()
    BY_NAME.clear()

    # ---- S00 フック ----------------------------------------------------------
    C("s00_a", "BLACK", ambience=None, lead=1.6, sfx=[(0.1, "static", 0.8)],
      post_fx=[fx.fx_radio_wave(960, 540)],
      lines=[RADIO("……繰り返します。昨夜、現金輸送車が襲われた事件で", pause=0.2),
             RADIO("警察は、犯人グループの中の一人から", pause=0.1), RADIO("通報があったとみています。", pause=0.6)])
    five = {n: A(560 + i * 200, 1000, 0.85, 0, tint=0.9) for i, n in enumerate(["ゴウ", "リコ", "ジン", "ハル", "ミヤケ"])}
    C("s00_b", ROOM, tone="dark", no_clock=True, actors=five, vignette=0.95, drone=True, fade_in=1.2, lead=1.2,
      stage_fx=[fx.fx_table("radio_on")], cam=((1.15, 760, 600), (1.15, 1160, 600)),
      lines=[N("奪った金は、2億円。", pause=0.5), N("逃げ込んだのは、5人。", pause=0.5),
             N("夜が明けるまでに、見つけなければならない。", pause=0.6)])
    C("s00_c", "BLACK", ambience=None, lead=0.8, tail=4.2, fade_out=1.0,
      lines=[N("この中の、裏切り者を。", pause=0.2)],
      post_fx=[fx_text("最後の分け前", at=3.4, size=160)], sfx=[(3.4, "boom", 1.0)])

    at(23, 2)
    # ---- S01 到着 ------------------------------------------------------------
    C("s01_a", "BG_FACTORY_EXT_NIGHT", ambience="wind", fade_in=1.0, lead=0.8, time_card="23:00",
      stage_fx=[fx.fx_van_arrive(-300, 700, 960, 0.9, 4.5, 4.0)], sfx=[(0.0, "engine", 0.9)],
      cam=((1.0, 960, 540), (1.05, 900, 600)),
      lines=[L("ジン", "ハル、ライト消せ。", pause=0.2), L("ジン", "ここからは真っ暗で行く。", pause=0.4),
             L("ハル", "え、見えないよ……。"), L("ジン", "見えなくていい。", pause=0.2), L("ジン", "誰にも見られなきゃな。", pause=0.6)])
    C("s01_b", "BG_FACTORY_EXT_NIGHT", ambience="wind", stage_fx=[fx.fx_van_static(700, 960, 0.9, 0.65)],
      cam=((1.0, 960, 500), (1.08, 960, 440)), tone="dark",
      lines=[N("町はずれの、使われなくなった工場。", pause=0.4), N("5人は、ここで夜明けを待つことになっていた。", pause=0.6)])

    jin = K(A(-120, 1010, 0.85, 1, "relaxed", walk=True), 3.0, x=560, walk=True)
    K(jin, 3.01, walk=False)
    gou = K(A(-460, 1010, 0.85, 1, "relaxed", walk=True), 3.0, x=220, walk=True)
    K(gou, 3.01, walk=False)
    C("s01_c", ROOM, actors={"ジン": jin, "ゴウ": gou}, sfx=[(0.1, "door", 0.8), (3.1, "thud", 0.9)],
      stage_fx=[fx.fx_bag_between(gou, jin)], lead=3.4, cam=((1.0, 700, 560), (1.02, 600, 560)),
      lines=[L("ゴウ", "重てえ……。腰が死ぬぞ、これ。")])
    C("s01_d", ROOM, actors={"リコ": MED(1100, -1, "arms_cross")}, cam=((1.0, 1040, 540), (1.03, 1040, 530)),
      lines=[L("リコ", "2億円って、こんなに重いんだ。")])
    C("s01_e", ROOM, actors={"ゴウ": MED(760, 1, "point")}, cam=((1.0, 800, 540), (1.03, 800, 540)),
      lines=[L("ゴウ", "姉ちゃん、持ってみるか?")])
    C("s01_f", ROOM, actors={"リコ": MED(1100, -1, "arms_cross", eyes="closed")}, cam=((1.03, 1040, 530), (1.03, 1040, 530)),
      lines=[L("リコ", "遠慮しとく。")])
    miy = K(A(2100, 1010, 0.85, -1, "relaxed", walk=True, props=["bottle"]), 2.2, x=1400, walk=True)
    K(miy, 2.21, walk=False)
    C("s01_g", ROOM, actors={"ミヤケ": miy, "ジン": WIDE(560, 1), "ゴウ": WIDE(300, 1), "リコ": WIDE(900, 1, "arms_cross")},
      stage_fx=MIY(miy) + [fx.fx_bag_floor(430, 1020, 0.8)], lead=2.4, cam=((1.0, 960, 540), (1.03, 1100, 540)),
      lines=[L("ミヤケ", "祝杯の用意もしてありますよ。", pause=0.2), L("ミヤケ", "いいやつです。")])
    C("s01_h", ROOM, actors={"ゴウ": MED(760, 1, "point")}, cam=((1.0, 800, 540), (1.04, 800, 520)),
      lines=[L("ゴウ", "お、気が利くじゃねえか。", pause=0.1), L("ゴウ", "今開けようぜ。", emotion="shout")])
    m = MED(1150, -1, "glass", props=["bottle"])
    C("s01_i", ROOM, actors={"ミヤケ": m}, stage_fx=MIY(m), cam=((1.0, 1100, 540), (1.04, 1100, 520)),
      lines=[L("ミヤケ", "いけません。", pause=0.3), L("ミヤケ", "祝杯は、分け前を分けてからです。")])

    a, st = table_scene(items=("box_open", "bottle"))
    C("s01_j", ROOM, actors=a, stage_fx=st, cam=((1.0, 960, 540), (1.04, 960, 560)),
      lines=[L("ジン", "スマホ、全部出せ。")])
    C("s01_k", ROOM, actors={"ゴウ": MED(760, 1, "shrug")}, cam=((1.03, 800, 540), (1.03, 800, 540)),
      lines=[L("ゴウ", "はあ?", emotion="shout")])
    C("s01_l", ROOM, actors={"ジン": MED(960, 0, "arms_cross")}, cam=((1.0, 960, 540), (1.05, 960, 520)),
      lines=[L("ジン", "電波で居場所がバレる。", pause=0.2), L("ジン", "夜明けまで、この箱の中だ。")])
    ins("s01_m", fx.ins_phones_box, dur=4.2, sfx=[(0.5, "clink", 0.5), (1.0, "clink", 0.5), (1.5, "clink", 0.5),
                                                  (2.0, "clink", 0.5), (2.5, "clink", 0.5), (3.1, "thud", 0.7)])
    j = MED(960, 0, "phone", props=["key"])
    C("s01_n", ROOM, actors={"ジン": j}, cam=((1.0, 960, 540), (1.04, 960, 520)),
      lines=[L("ジン", "鍵は俺が持つ。")])
    C("s01_o", ROOM, actors={"リコ": MED(1100, -1, "relaxed")}, cam=((1.0, 1040, 540), (1.03, 1040, 530)),
      lines=[L("リコ", "じゃあ、逃げるときは", pause=0.1), L("リコ", "どうやって連絡とるの?")])
    m = MED(1150, -1, "relaxed")
    C("s01_p", ROOM, actors={"ミヤケ": m}, stage_fx=MIY(m), cam=((1.0, 1100, 540), (1.04, 1100, 520)),
      lines=[L("ミヤケ", "心配いりません。", pause=0.2), L("ミヤケ", "逃げ道用の飛ばしのスマホを5台", pause=0.1),
             L("ミヤケ", "車のダッシュボードに入れておきました。", pause=0.3),
             L("ミヤケ", "封を切っていない新品です。", pause=0.2), L("ミヤケ", "夜明けに、一人一台。")])
    C("s01_q", ROOM, actors={"ゴウ": MED(760, 1, "point")}, cam=((1.0, 800, 540), (1.03, 800, 540)),
      lines=[L("ゴウ", "さすが段取り屋さんだ。")])

    # ---- S02 人物紹介 -------------------------------------------------------------
    intro = [("ジン", "リーダーのジン。元は車の整備工だった。", "arms_cross"),
             ("ハル", "弟のハル。逃げる車の運転手。", "relaxed"),
             ("ミヤケ", "段取り役のミヤケ。この計画の金を出した男。", "relaxed"),
             ("ミヤケ", "ジンにとっては、昔からの恩人だった。", "relaxed"),
             ("ゴウ", "ゴウ。刑務所を出て、まだ半年。", "arms_cross"),
             ("リコ", "リコ。輸送会社の社員。", "relaxed"),
             ("リコ", "輸送の時刻とルートを、内側から流した。", "relaxed")]
    for i, (n, text, pose) in enumerate(intro):
        tr = MED(960, 0, pose)
        C(f"s02_{i}", ROOM, actors={n: tr}, stage_fx=MIY(tr) if n == "ミヤケ" else [],
          cam=((1.02, 960, 520), (1.06, 960, 500)), post_fx=[fx_text(n, size=110, y=200, color=CAST[n].tag_color())],
          lines=[N(text, pause=0.4)], sfx=[(0.0, "tick", 0.6)] if i in (0, 1, 2, 4, 5) else [])

    at(23, 12)
    # ---- S03 雑談 -------------------------------------------------------------------
    a, st = table_scene(items=("box", "bottle"))
    C("s03_a", ROOM, actors=a, stage_fx=st, fade_in=0.4, cam=((1.0, 960, 540), (1.04, 960, 560)),
      lines=[L("ゴウ", "しかしよく見つけたな、こんな場所。")])
    C("s03_b", ROOM, actors={"ジン": MED(960, 0, "relaxed")}, cam=((1.0, 960, 540), (1.04, 960, 520)),
      lines=[L("ジン", "先週、ハルと下見に来た。", pause=0.2), L("ジン", "昼間にな。", pause=0.3),
             L("ジン", "こいつ、この工場見て", pause=0.1), L("ジン", "「秘密基地みたいだ」って、はしゃいでたんだぜ。")])
    C("s03_c", ROOM, actors={"ハル": MED(1000, -1, "shrug", eyes="closed")}, cam=((1.0, 1000, 540), (1.04, 1000, 520)),
      lines=[L("ハル", "やめてよ兄ちゃん……。")])
    C("s03_d", ROOM, actors={"ゴウ": MED(760, 1, "hands_up")}, cam=((1.0, 800, 540), (1.04, 800, 520)),
      lines=[L("ゴウ", "ははっ!秘密基地!", emotion="shout"), L("ゴウ", "いいね、ガキの頃を思い出すわ。", pause=0.3),
             L("ゴウ", "俺はこんなとこ、初めて来たけどな。")])
    m = MED(1150, -1, "relaxed")
    C("s03_e", ROOM, actors={"ミヤケ": m}, stage_fx=MIY(m), cam=((1.0, 1100, 540), (1.03, 1100, 530)),
      lines=[L("ミヤケ", "私も、住所しか聞いていませんでしたから。", pause=0.2), L("ミヤケ", "いい場所ですね。")])
    C("s03_f", ROOM, actors={"リコ": MED(1000, -1, "arms_cross")}, cam=((1.0, 1000, 540), (1.03, 1000, 530)),
      lines=[L("リコ", "私は、この町に来たのも今夜が初めて。")])
    m = MED(1150, -1, "point")
    C("s03_g", ROOM, actors={"ミヤケ": m}, stage_fx=MIY(m), cam=((1.0, 1100, 540), (1.03, 1100, 530)),
      lines=[L("ミヤケ", "この工場、裏の排水路が", pause=0.1), L("ミヤケ", "川までずっと続いてるそうですよ。")])
    C("s03_h", ROOM, actors={"ゴウ": MED(760, 1, "shrug")}, cam=((1.0, 800, 540), (1.03, 800, 530)),
      lines=[L("ゴウ", "ネズミの通り道かよ。")])
    m = MED(1150, -1, "relaxed")
    C("s03_i", ROOM, actors={"ミヤケ": m}, stage_fx=MIY(m), cam=((1.0, 1100, 540), (1.03, 1100, 530)),
      lines=[L("ミヤケ", "いざという時は、ネズミになりましょう。")])
    a, st = table_scene(items=("box", "bottle"), poses={"ゴウ": "hands_up"}, eyes={"ハル": "closed"})
    C("s03_j", ROOM, actors=a, stage_fx=st, cam=((1.0, 960, 540), (1.02, 960, 550)), dur=2.0, sfx=[(0.2, "tick", 0.3)])
    C("s03_k", ROOM, actors={"ジン": K(MED(960, 1, "relaxed"), 1.0, facing=0, eyes="down")}, cam=((1.04, 960, 520), (1.08, 960, 500)), dur=2.0)

    C("s03_l", ROOM, actors={"ゴウ": MED(760, 1, "relaxed")}, cam=((1.0, 800, 540), (1.03, 800, 530)),
      lines=[L("ゴウ", "なあ、ジン。", pause=0.2), L("ゴウ", "分けたら、お前何に使うんだ。")])
    C("s03_m", ROOM, actors={"ジン": MED(960, 0, "arms_cross", eyes="down")}, cam=((1.0, 960, 540), (1.05, 960, 510)),
      lines=[L("ジン", "……借りを返す。", pause=0.3), L("ジン", "それだけだ。", pause=0.5)])
    C("s03_n", ROOM, actors={"ハル": MED(1000, -1, "slump", eyes="down")}, cam=((1.03, 1000, 530), (1.08, 1000, 520)), dur=2.0)
    C("s03_o", ROOM, actors={"リコ": MED(1000, -1, "relaxed")}, cam=((1.0, 1000, 540), (1.03, 1000, 530)),
      lines=[L("リコ", "私は、全部やり直す。", pause=0.2), L("リコ", "名前も、住む場所も。")])
    g = K(MED(760, 1, "relaxed", eyes="down"), 2.2, pose="phone")
    C("s03_p", ROOM, actors={"ゴウ": g}, cam=((1.0, 800, 540), (1.04, 800, 520)), tail=1.4,
      lines=[L("ゴウ", "俺は……", pause=0.4), L("ゴウ", "まあ、いいや。")])

    at(23, 20)
    # ---- S04 物置 -------------------------------------------------------------------
    g = K(SEAT("ゴウ", 1, "relaxed"), 0.5, pose="point")
    m = K(SEAT("ミヤケ", -1, "relaxed"), 2.0, pose="phone")
    a, st = table_scene(names=("リコ", "ジン", "ハル"), items=("box",))
    a.update({"ゴウ": g, "ミヤケ": m})
    def fx_bottle_move(draw, t, cut):
        if t < 2.0:
            fx.bottle(draw, 1120, fx.TABLE_TOP + 30)
    fx_bottle_move.layer = "front"
    C("s04_a", ROOM, actors=a, stage_fx=MIY(m) + st + [fx_bottle_move], time_card="23:20",
      cam=((1.0, 960, 540), (1.03, 1000, 550)), lines=[L("ゴウ", "ちょっと一口だけ……。")], tail=1.2)
    m = MED(1150, -1, "glass", props=["bottle"])
    C("s04_b", ROOM, actors={"ミヤケ": m}, stage_fx=MIY(m), cam=((1.0, 1100, 540), (1.03, 1100, 530)),
      lines=[L("ミヤケ", "ゴウさんに見つからない場所に", pause=0.1), L("ミヤケ", "しまっておきます。")])
    C("s04_c", ROOM, actors={"ゴウ": MED(760, 1, "shout")}, cam=((1.0, 800, 540), (1.04, 800, 530)),
      lines=[L("ゴウ", "ケチくせえな!", emotion="shout")])

    m = K(A(700, 1010, 0.85, 1, "relaxed", walk=True, props=["bottle"]), 1.8, x=1080, walk=True)
    K(m, 1.81, walk=False)
    C("s04_d", "BG_STORAGE", ambience="factory", actors={"ミヤケ": m}, stage_fx=MIY(m) + [fx.fx_manhole()],
      sfx=[(0.0, "door", 0.6)], cam=((1.0, 960, 540), (1.05, 1000, 560)), dur=3.2, fade_in=0.3)
    m = K(MED(1000, 1, "pour", props=["vial"]), 0.1, pose="pour")
    C("s04_e", "BG_STORAGE", actors={"ミヤケ": m}, stage_fx=MIY(m) + [fx.fx_shelf_bottle(1180, 1000)],
      cam=((1.0, 1000, 540), (1.06, 1040, 520)), dur=2.4, drone=True)
    ins("s04_f", fx.ins_vial, dur=3.0, sfx=[(0.75, "drip", 0.7), (1.65, "drip", 0.7)], drone=True)
    m = K(A(1080, 1010, 0.85, 1, "pour", props=["vial"]), 1.6, facing=-1, eyes="down")
    C("s04_g", "BG_STORAGE", actors={"ミヤケ": m}, stage_fx=MIY(m) + [fx.fx_manhole(), fx.fx_door_shadow(0.4, 2.6)],
      cam=((1.0, 960, 540), (1.08, 900, 520)), drone=True, lead=2.4, tail=0.8,
      lines=[L("ミヤケ", "……これで、全員、静かになる。", emotion="whisper")])
    C("s04_h", "BLACK", ambience=None, dur=1.6, sfx=[(0.0, "boom", 0.8)])

    at(23, 30)
    # ---- S05 23時40分 ----------------------------------------------------------------
    a, st = table_scene(items=("box",))
    C("s05_a", ROOM, actors=a, stage_fx=st, time_card="23:30", cam=((1.0, 960, 540), (1.03, 1000, 550)),
      lines=[L("ハル", "兄ちゃん、車、裏に隠してくる。", pause=0.2), L("ハル", "道から見えちゃうかも。")])
    C("s05_b", ROOM, actors={"ジン": MED(960, 1, "phone", props=["key"])}, cam=((1.0, 960, 540), (1.03, 960, 530)),
      lines=[L("ジン", "ああ。", pause=0.4)])
    ins("s05_c", fx.ins_key, dur=2.6, sfx=[(1.1, "clink", 0.6)])
    C("s05_d", ROOM, actors={"ジン": MED(960, 1, "relaxed")}, cam=((1.0, 960, 540), (1.03, 960, 530)),
      lines=[L("ジン", "終わったら、鍵かけとけよ。")])
    g = MED(760, 1, "relaxed", props=["cig"])
    C("s05_e", ROOM, actors={"ゴウ": g}, cam=((1.0, 800, 540), (1.03, 800, 530)),
      lines=[L("ゴウ", "じゃ、俺は裏口で一服してくるわ。")])
    C("s05_f", ROOM, actors={"リコ": MED(1000, -1, "arms_cross")}, cam=((1.0, 1000, 540), (1.03, 1000, 530)),
      lines=[L("リコ", "ここ、禁煙じゃないでしょ。")])
    C("s05_g", ROOM, actors={"ゴウ": MED(760, 1, "shrug")}, cam=((1.0, 800, 540), (1.03, 800, 530)),
      lines=[L("ゴウ", "金の前でタバコ吸うほど、バカじゃねえよ。")])
    h = K(A(1230, 1010, 0.85, -1, "relaxed", walk=True), 2.6, x=-200, walk=True)
    g = K(A(420, 1010, 0.85, -1, "shout", walk=True), 2.0, x=-300, walk=True)
    C("s05_h", ROOM, actors={"ハル": h, "ゴウ": g, "ジン": WIDE(960, 0, "relaxed")}, dur=2.8, sfx=[(2.4, "door", 0.6)],
      cam=((1.0, 960, 540), (1.0, 900, 540)))

    a, st = table_scene(names=("リコ", "ジン", "ミヤケ"), items=("box",), money_n=21, poses={"ジン": "cards", "ミヤケ": "cards", "リコ": "cards"})
    at(23, 38)
    C("s05_i", ROOM, actors=a, stage_fx=st, cam=((1.15, 960, 640), (1.15, 960, 640)),
      lines=[L("ジン", "よし。数えるぞ。", pause=0.4), L("ミヤケ", "100万円の束が、200。", pause=0.6)])
    a, st = table_scene(names=("ジン", "ミヤケ"), items=("box",), money_n=21, poses={"ジン": "cards", "ミヤケ": "cards"}, clock=(23, 40))
    r = K(SEAT("リコ", 1, "relaxed"), 1.4, x=690, walk=False)
    K(r, 1.5, walk=True, facing=-1)
    K(r, 3.4, x=-200, walk=True)
    a["リコ"] = r
    C("s05_j", ROOM, actors=a, stage_fx=st, cam=((1.15, 960, 620), (1.0, 960, 540)), lead=1.2,
      lines=[L("リコ", "ごめん、ちょっとお手洗い。", pause=1.2)])
    C("s05_k", ROOM, cam=((1.0, 1300, 360), (2.4, 1440, 210)), dur=2.6, sfx=[(0.3, "tick", 0.5), (1.3, "tick", 0.5), (2.3, "tick", 0.5)])
    m = MED(1150, -1, "cards")
    C("s05_l", ROOM, actors={"ミヤケ": m}, stage_fx=MIY(m), cam=((1.0, 1100, 540), (1.03, 1100, 530)),
      lines=[L("ミヤケ", "……数え間違いはなさそうですね。"), L("ジン", "ああ。", pause=0.5)])

    at(23, 50)
    h = K(A(-200, 1010, 0.85, 1, "relaxed", walk=True), 2.2, x=900, walk=True)
    K(h, 2.21, walk=False, eyes="down")
    K(h, 3.0, pose="phone", props=["key"])
    C("s05_m", ROOM, actors={"ハル": h, "ジン": WIDE(1150, -1, "relaxed")}, time_card="23:50", sfx=[(0.0, "door", 0.6)],
      cam=((1.0, 960, 540), (1.06, 1000, 540)), lead=3.0,
      lines=[L("ハル", "鍵、かけた。", pause=0.3), L("ジン", "ご苦労。", pause=0.6)])
    a, st = table_scene(items=("box",), money_n=21)
    C("s05_n", ROOM, actors=a, stage_fx=st, cam=((1.0, 960, 540), (1.03, 960, 550)),
      lines=[L("リコ", "これで、人生やり直せる。", pause=0.6)])
    j = K(MED(960, 0, "relaxed"), 0.4, pose="slump", eyes="closed")
    C("s05_o", ROOM, actors={"ジン": j}, cam=((1.0, 960, 560), (1.03, 960, 560)), sfx=[(0.5, "thud", 0.5)],
      lines=[L("ジン", "重っ……。")], lead=0.8)
    m = K(A(1300, 1010, 0.85, 1, "slump"), 0.3, walk=False)
    K(m, 0.8, walk=True)
    K(m, 4.0, x=1730, walk=True)
    C("s05_p", ROOM, actors={"ミヤケ": m, "ゴウ": WIDE(500, 1, "arms_cross"), "ジン": WIDE(900, 1)},
      stage_fx=MIY(m) + [fx.fx_bag_drag(m)], cam=((1.0, 1100, 540), (1.03, 1200, 540)),
      lines=[L("ミヤケ", "私が物置にしまっておきましょう。", pause=0.3), L("ゴウ", "じいさん、腰やるなよ。", pause=0.6)])

    at(0, 30)
    # ---- S06 ニュース ---------------------------------------------------------------
    a, st = table_scene(items=("box", "radio_on"))
    C("s06_a", ROOM, actors=a, stage_fx=st, time_card="0:30", sfx=[(0.3, "static", 0.6)], lead=1.2,
      post_fx=[fx.fx_radio_wave(1360, 790)], cam=((1.0, 960, 540), (1.25, 1300, 700)),
      lines=[RADIO("……臨時ニュースです。", pause=0.2), RADIO("昨夜の現金輸送車襲撃事件で", pause=0.1),
             RADIO("午後11時40分ごろ", pause=0.1), RADIO("警察に、匿名の男の声で通報がありました。", pause=0.3)])
    C("s06_b", ROOM, stage_fx=[fx.fx_table("box", "radio_on")], post_fx=[fx.fx_radio_wave(1360, 790)],
      cam=((1.5, 1300, 720), (1.7, 1340, 740)), drone=True,
      lines=[RADIO("通報した人物は", pause=0.1), RADIO("「犯人たちは、北の外れの", pause=0.1),
             RADIO("赤い屋根の廃工場にいる」と話しており", pause=0.2),
             RADIO("警察は、夜明けとともに", pause=0.1), RADIO("周辺を一斉に捜索する方針です。", pause=0.6)])
    a, st = table_scene(items=("box", "radio_on"), eyes={n: "wide" for n in ("ゴウ", "リコ", "ジン", "ハル", "ミヤケ")})
    C("s06_c", ROOM, actors=a, stage_fx=st, cam=((1.0, 960, 540), (1.06, 960, 560)), dur=2.4, sfx=[(0.1, "heartbeat", 0.7)])
    C("s06_d", ROOM, actors={"ゴウ": MED(760, 1, "relaxed", eyes="wide")}, cam=((1.0, 800, 540), (1.04, 800, 520)),
      lines=[L("ゴウ", "……おい。", pause=0.3)])
    C("s06_e", ROOM, actors={"リコ": MED(1000, -1, "shrug", eyes="wide")}, cam=((1.0, 1000, 540), (1.04, 1000, 520)),
      lines=[L("リコ", "うそ……。", pause=0.3)])
    C("s06_f", ROOM, actors={"ゴウ": MED(760, 1, "shout")}, cam=((1.0, 800, 540), (1.08, 800, 500)), shake=[(2.6, 3.6, 10)],
      lines=[L("ゴウ", "11時40分……?通報……?誰だ。", pause=0.2),
             L("ゴウ", "この中の、誰だって聞いてんだよ!", emotion="shout")])
    C("s06_g", ROOM, actors={"ジン": MED(960, 0, "arms_cross")}, cam=((1.0, 960, 540), (1.04, 960, 520)),
      lines=[L("ジン", "落ち着け。", pause=0.3), L("ジン", "夜明けまで、まだ時間はある。")])
    C("s06_h", ROOM, actors={"ゴウ": MED(760, 1, "point")}, cam=((1.0, 800, 540), (1.03, 800, 530)),
      lines=[L("ゴウ", "だったら今すぐ逃げりゃいいだろ!", emotion="shout")])
    C("s06_i", ROOM, actors={"ジン": MED(960, 0, "relaxed")}, cam=((1.0, 960, 540), (1.06, 960, 510)),
      lines=[L("ジン", "裏切り者を連れたまま", pause=0.1), L("ジン", "次の隠れ家に行くのか?", pause=0.3),
             L("ジン", "そこもまた、通報されるだけだ。", pause=0.8)])
    a, st = table_scene(items=("box", "radio"))
    C("s06_j", ROOM, actors=a, stage_fx=st, cam=((1.06, 960, 560), (1.15, 960, 520)), lead=1.2, tail=1.2,
      lines=[L("ジン", "裏切り者が分かるまで", pause=0.1), L("ジン", "誰もここを出さない。")], sfx=[(2.6, "boom", 0.6)])

    at(0, 42)
    # ---- S07 尋問・ゴウ ------------------------------------------------------------------
    m = MED(1150, -1, "relaxed")
    C("s07_a", ROOM, actors={"ミヤケ": m}, stage_fx=MIY(m), cam=((1.0, 1100, 540), (1.03, 1100, 530)),
      lines=[L("ミヤケ", "11時40分。", pause=0.2), L("ミヤケ", "私とジンさんは、ここで金を数えていました。")])
    C("s07_b", ROOM, actors={"ゴウ": MED(760, 1, "arms_cross")}, cam=((1.0, 800, 540), (1.03, 800, 530)),
      lines=[L("ゴウ", "ああそうかよ。", pause=0.1), L("ゴウ", "俺は裏口でタバコだ。")])
    C("s07_c", ROOM, actors={"リコ": MED(1000, -1, "arms_cross")}, cam=((1.0, 1000, 540), (1.03, 1000, 530)),
      lines=[L("リコ", "一人で?")])
    C("s07_d", ROOM, actors={"ゴウ": MED(760, 1, "shout")}, cam=((1.0, 800, 540), (1.03, 800, 530)),
      lines=[L("ゴウ", "文句あんのか。")])
    C("s07_e", ROOM, actors={"リコ": MED(1000, -1, "point")}, cam=((1.0, 1000, 540), (1.04, 1000, 520)),
      lines=[L("リコ", "ゴウさん、前に仲間を売って", pause=0.1), L("リコ", "刑を軽くしてもらったって聞いたけど。")])
    C("s07_f", ROOM, actors={"ゴウ": MED(760, 1, "relaxed", eyes="wide")}, cam=((1.0, 800, 540), (1.06, 800, 510)),
      lines=[L("ゴウ", "……誰に聞いた。", pause=0.3)])
    C("s07_g", ROOM, actors={"リコ": MED(1000, -1, "arms_cross")}, cam=((1.0, 1000, 540), (1.03, 1000, 530)),
      lines=[L("リコ", "みんな知ってる。")])
    g = K(WIDE(600, 1, "relaxed"), 0.3, x=820, pose="shout")
    r = WIDE(1000, -1, "hands_up", eyes="wide")
    j = K(WIDE(1500, -1, "relaxed"), 0.8, x=1100, pose="hands_up", walk=False)
    C("s07_h", ROOM, actors={"ゴウ": g, "リコ": r, "ジン": j}, shake=[(0.3, 1.6, 14)], sfx=[(0.3, "thud", 0.7)],
      cam=((1.0, 960, 540), (1.08, 900, 560)), lines=[L("ジン", "やめろ!", emotion="shout")], lead=0.8)
    def fx_flip_fall(draw, t, cut):
        u = min(1.0, max(0.0, (t - 0.2) / 0.5))
        y = 760 + u * 240
        draw.rounded_rectangle([880 * 2, (y - 20) * 2, 960 * 2, (y + 10) * 2], radius=6, fill=(150, 152, 160), outline=(20, 20, 20), width=4)
    C("s07_i", ROOM, stage_fx=[fx_flip_fall], cam=((1.6, 920, 880), (1.8, 920, 920)), dur=2.0, sfx=[(0.7, "thud", 0.7), (0.9, "boom", 0.5)])
    C("s07_j", ROOM, actors={"リコ": MED(1000, -1, "point")}, cam=((1.0, 1000, 540), (1.04, 1000, 520)),
      lines=[L("リコ", "……スマホ、全部出したんじゃなかったの。")])
    C("s07_k", ROOM, actors={"ゴウ": MED(760, 1, "hands_up", eyes="wide")}, cam=((1.0, 800, 540), (1.03, 800, 530)),
      lines=[L("ゴウ", "ち、違う!それは……!", emotion="shout")])
    g = K(WIDE(700, 1, "hands_up", eyes="wide"), 0.6, rotate=-25, x=640)
    K(g, 1.0, rotate=-70, x=560, y=1040)
    C("s07_l", ROOM, actors={"ゴウ": g, "ジン": WIDE(980, -1, "shout")}, shake=[(0.5, 1.4, 18)],
      sfx=[(0.5, "punch", 1.0), (1.0, "thud", 0.9)], dur=2.2, cam=((1.05, 800, 560), (1.05, 800, 560)))
    h = K(WIDE(1300, -1, "relaxed"), 0.2, x=880, pose="hands_up")
    C("s07_m", ROOM, actors={"ハル": h}, cam=((1.0, 960, 540), (1.15, 900, 520)),
      lines=[L("ハル", "やめて!やめてよ!", emotion="shout"),
             L("ハル", "まだ、ゴウさんだって決まってないだろ!", emotion="shout")])
    j = K(WIDE(1200, -1, "relaxed"), 0.5, x=1050, pose="point")
    h = K(WIDE(880, -1, "hands_up"), 0.5, x=700, pose="slump", eyes="down")
    C("s07_n", ROOM, actors={"ジン": j, "ハル": h}, dur=2.0, cam=((1.0, 960, 540), (1.03, 960, 540)), sfx=[(0.5, "thud", 0.5)])
    g = A(fx.SEATS["ゴウ"] + 100, 1000, 0.95, 1, "slump", eyes="down")
    m = WIDE(1100, -1, "relaxed")
    C("s07_o", ROOM, actors={"ゴウ": g, "ミヤケ": m}, stage_fx=MIY(m) + [fx.fx_rope(g)], dur=2.4,
      cam=((1.0, 800, 540), (1.04, 800, 540)))

    C("s07_p", ROOM, actors={"ジン": MED(960, 0, "phone", props=["flip"])}, cam=((1.0, 960, 540), (1.05, 960, 520)), dur=2.0)
    ins("s07_q", fx.ins_photo, dur=3.0)
    C("s07_r", ROOM, actors={"ゴウ": MED(760, 1, "slump", eyes="down")}, stage_fx=[fx.fx_rope(MED(760, 1, "slump"))],
      cam=((1.0, 800, 540), (1.05, 800, 520)),
      lines=[L("ゴウ", "……娘だ。", pause=0.2), L("ゴウ", "5歳のときの。", pause=0.4),
             L("ゴウ", "刑務所に入ってる間に", pause=0.1), L("ゴウ", "嫁が連れて出ていった。", pause=0.4),
             L("ゴウ", "それしか残ってねえんだよ。", emotion="sad", pause=0.6)])
    ins("s07_s", fx.ins_sim, dur=3.0, sfx=[(0.2, "clink", 0.5)])
    C("s07_t", ROOM, actors={"ジン": MED(960, 0, "phone", props=["flip"])}, cam=((1.0, 960, 540), (1.04, 960, 520)),
      lines=[L("ジン", "……SIMが入ってない。")])
    C("s07_u", ROOM, actors={"ゴウ": MED(760, 1, "slump")}, stage_fx=[fx.fx_rope(MED(760, 1, "slump"))],
      cam=((1.0, 800, 540), (1.03, 800, 530)),
      lines=[L("ゴウ", "当たり前だろ。", pause=0.1), L("ゴウ", "足がつくから抜いてある。", pause=0.2), L("ゴウ", "写真見るだけだ。")])
    m = MED(1150, -1, "relaxed")
    C("s07_v", ROOM, actors={"ミヤケ": m}, stage_fx=MIY(m), cam=((1.0, 1100, 540), (1.03, 1100, 530)),
      lines=[L("ミヤケ", "救急箱を取ってきます。", pause=0.2), L("ミヤケ", "口が切れている。")])
    m = K(WIDE(1300, 1, "relaxed", walk=True), 2.0, x=1730, walk=True)
    C("s07_w", ROOM, actors={"ミヤケ": m}, stage_fx=MIY(m), dur=2.2, sfx=[(1.9, "door", 0.5)], cam=((1.0, 1300, 540), (1.0, 1300, 540)))

    at(1, 0)
    # ---- S08 リコ -------------------------------------------------------------------------
    m = K(A(1730, 1010, 0.85, -1, "relaxed", walk=True, props=["kit"]), 1.8, x=1150, walk=True)
    K(m, 1.81, walk=False)
    C("s08_a", ROOM, actors={"ミヤケ": m}, stage_fx=MIY(m, mud=True), sfx=[(0.0, "door", 0.5)], dur=2.4,
      cam=((1.0, 1300, 560), (1.15, 1200, 640)))
    g = A(760, 1150, 1.6, 1, "slump", eyes="closed")
    m = MED(1120, -1, "point", props=["kit"])
    C("s08_b", ROOM, actors={"ゴウ": g, "ミヤケ": m}, stage_fx=MIY(m, mud=True) + [fx.fx_rope(g)],
      cam=((1.0, 960, 540), (1.04, 960, 530)),
      lines=[L("ミヤケ", "ところでリコさん。", pause=0.3), L("ミヤケ", "お兄さんは、お元気ですか。")])
    C("s08_c", ROOM, actors={"リコ": MED(1000, -1, "relaxed", eyes="wide")}, cam=((1.0, 1000, 540), (1.03, 1000, 530)),
      lines=[L("リコ", "……え?", pause=0.3)])
    m = MED(1150, -1, "relaxed")
    C("s08_d", ROOM, actors={"ミヤケ": m}, stage_fx=MIY(m, mud=True), cam=((1.0, 1100, 540), (1.06, 1100, 510)),
      lines=[L("ミヤケ", "県警の、捜査一課でしたね。", pause=0.4)], sfx=[(2.3, "boom", 0.6)])
    C("s08_e", ROOM, actors={"ゴウ": MED(760, 1, "slump", eyes="wide")}, stage_fx=[fx.fx_rope(MED(760, 1, "slump"))],
      cam=((1.0, 800, 540), (1.03, 800, 530)), lines=[L("ゴウ", "……は?", pause=0.1), L("ゴウ", "兄貴が、警察?")])
    C("s08_f", ROOM, actors={"リコ": MED(1000, -1, "shout")}, cam=((1.0, 1000, 540), (1.05, 1000, 520)),
      lines=[L("リコ", "違う!兄には何も言ってない!", emotion="shout"), L("リコ", "兄とはもう何年も話してない!", emotion="shout")])
    C("s08_g", ROOM, actors={"ゴウ": MED(760, 1, "slump")}, stage_fx=[fx.fx_rope(MED(760, 1, "slump"))],
      cam=((1.0, 800, 540), (1.03, 800, 530)), lines=[L("ゴウ", "11時40分、お前どこにいた。")])
    C("s08_h", ROOM, actors={"リコ": MED(1000, -1, "arms_cross", eyes="down")}, cam=((1.0, 1000, 540), (1.03, 1000, 530)),
      lines=[L("リコ", "……お手洗い。", pause=0.3)])
    C("s08_i", ROOM, actors={"ゴウ": MED(760, 1, "slump")}, stage_fx=[fx.fx_rope(MED(760, 1, "slump"))],
      cam=((1.0, 800, 540), (1.03, 800, 530)), lines=[L("ゴウ", "一人でか。")])
    C("s08_j", ROOM, actors={"リコ": MED(1000, -1, "point")}, cam=((1.0, 1000, 540), (1.03, 1000, 530)),
      lines=[L("リコ", "それはあなたも同じでしょ!", emotion="shout")])
    g = A(fx.SEATS["ゴウ"] + 100, 1000, 0.95, 1, "slump")
    m = K(A(1500, 1010, 0.85, -1, "relaxed"), 1.0, pose="kneel")
    C("s08_k", ROOM, actors={"ゴウ": g, "リコ": WIDE(850, -1, "point"), "ハル": WIDE(1150, -1, "slump", eyes="down"), "ミヤケ": m},
      stage_fx=MIY(m, mud=True) + [fx.fx_rope(g)], cam=((1.0, 960, 540), (1.03, 1000, 550)),
      lines=[L("ハル", "もうやめてよ……。", emotion="sad", pause=0.2), L("ハル", "みんな、仲間じゃないか……。", emotion="sad", pause=0.6)])

    at(1, 12)
    # ---- S09 飛ばしのスマホ ------------------------------------------------------------------
    C("s09_a", ROOM, actors={"ジン": MED(960, 0, "arms_cross")}, cam=((1.0, 960, 540), (1.04, 960, 520)),
      lines=[L("ジン", "……どっちにしろ", pause=0.1), L("ジン", "夜明け前にはここを出る。", pause=0.3),
             L("ジン", "逃げる準備だ。", pause=0.1), L("ジン", "飛ばしを配る。")])
    a, st = table_scene(names=("リコ", "ジン", "ハル", "ミヤケ"), items=("box", "radio", "burners"), mud=True)
    C("s09_b", ROOM, actors=a, stage_fx=st, dur=2.4, sfx=[(0.3, "door", 0.4), (1.4, "clink", 0.4)],
      cam=((1.0, 960, 540), (1.1, 960, 620)))
    ins("s09_c", fx.ins_burners, dur=1.6)
    j = K(MED(960, 0, "cards"), 0.6, eyes="down")
    C("s09_d", ROOM, actors={"ジン": j}, cam=((1.03, 960, 520), (1.1, 960, 500)), dur=1.8, sfx=[(0.3, "heartbeat", 0.6)])
    C("s09_e", ROOM, actors={"リコ": MED(1000, -1, "arms_cross")}, cam=((1.0, 1000, 540), (1.03, 1000, 530)),
      lines=[L("リコ", "私はこんなもの、使わない。", pause=0.2), L("リコ", "逃げるなら一人で逃げる。")])
    C("s09_f", ROOM, actors={"ゴウ": MED(760, 1, "shout")}, stage_fx=[fx.fx_rope(MED(760, 1, "shout"))],
      cam=((1.0, 800, 540), (1.03, 800, 530)), lines=[L("ゴウ", "ほら見ろ、こいつが一番怪しいんだよ!", emotion="shout")])
    C("s09_g", ROOM, actors={"ジン": MED(960, 0, "cards", eyes="down")}, cam=((1.05, 960, 520), (1.12, 960, 500)), dur=2.0)
    C("s09_h", ROOM, actors={"ハル": K(MED(1000, -1, "slump"), 0.8, facing=1, eyes="down")}, cam=((1.03, 1000, 530), (1.1, 1000, 510)), dur=2.2,
      drone=True)

    # ---- S10 視聴者への挑戦 ----------------------------------------------------------------------
    names = ["ゴウ", "リコ", "ミヤケ", "ハル", "ジン"]
    lineup = {n: A(380 + i * 290, 900, 0.8, 0, "relaxed") for i, n in enumerate(names)}
    def fx_names(img, draw, t, cut):
        from src.stickman.text import font as F
        for i, n in enumerate(names):
            draw.text((380 + i * 290, 960), n, font=F(52), fill=CAST[n].tag_color(), anchor="mm", stroke_width=6, stroke_fill=(10, 10, 12))
    C("s10_a", "BLACK", actors=lineup, stage_fx=MIY(lineup["ミヤケ"]), ambience=None, fade_in=0.6, lead=0.8, tail=11.0,
      post_fx=[fx_names, fx_text("通報したのは、誰か。", at=0.3, size=96, y=150),
               fx_text("あなたは誰だと思う? コメントで教えてください", at=4.0, size=46, y=260, color=(255, 220, 150)),
               fx_countdown(5.6, 10)],
      sfx=[(5.6 + k, "tick", 0.6) for k in range(10)],
      lines=[N("通報したのは、誰か。", pause=0.4), N("手がかりは、すべて出ています。", pause=0.3),
             N("動画を止めて、考えてみてください。", pause=0.3)])

    at(1, 30)
    # ---- S11 解決編 -------------------------------------------------------------------------------
    def jin(name, lines, pose="relaxed", **kw):
        return C(name, ROOM, actors={"ジン": MED(960, 0, pose, **kw)}, cam=((1.0, 960, 540), (1.04, 960, 520)), lines=lines)

    a, st = table_scene(names=("リコ", "ジン", "ハル", "ミヤケ"), items=("box", "radio", "burners"), mud=True)
    C("s11_a", ROOM, actors=a, stage_fx=st, time_card="1:30", fade_in=0.6, cam=((1.0, 960, 540), (1.06, 960, 560)),
      lines=[L("ジン", "赤い屋根、か。", pause=0.8)], drone=True)
    jin("s11_b", [L("ジン", "通報したやつは、そう言った。", pause=0.3), L("ジン", "でも俺たちがここに着いたのは、真夜中だ。", pause=0.2),
                  L("ジン", "ライトも消してた。", pause=0.3)], "arms_cross")
    replay_line("s01_a", 1, label="伏線#1")
    replay("s01_b", 0.0, 3.0, label="伏線#1", lines=False)
    jin("s11_c", [L("ジン", "夜のこの工場の屋根は", pause=0.1), L("ジン", "真っ黒にしか見えない。", pause=0.3),
                  L("ジン", "屋根が赤いと知ってるのは", pause=0.1), L("ジン", "昼間にここを見たやつだけだ。", pause=0.3)])
    C("s11_d", "BG_FACTORY_EXT_DAY", ambience="wind", memory=True, stage_fx=[fx.fx_roof_red], sfx=[(0, "whoosh", 0.5)],
      actors={"ジン": A(700, 1000, 0.6, 1, "point"), "ハル": A(860, 1000, 0.6, -1, "hands_up")},
      cam=((1.0, 960, 540), (1.08, 960, 420)), dur=3.2)
    replay_line("s03_b", 3, label="伏線#2")
    jin("s11_e", [L("ジン", "昼間にここに来たのは、俺と……", pause=0.5), L("ジン", "ハルだけだ。", pause=0.6)], eyes="down")
    C("s11_f", ROOM, actors={"ハル": MED(1000, -1, "relaxed", eyes="wide")}, cam=((1.0, 1000, 540), (1.08, 1000, 500)), dur=1.8,
      sfx=[(0.2, "heartbeat", 0.7)])
    C("s11_g", ROOM, actors={"ゴウ": MED(760, 1, "point")}, stage_fx=[fx.fx_rope(MED(760, 1, "point"))],
      cam=((1.0, 800, 540), (1.03, 800, 530)),
      lines=[L("ゴウ", "待てよ。", pause=0.2), L("ゴウ", "じいさんは裏の排水路のことまで知ってたぞ。")])
    jin("s11_h", [L("ジン", "ああ。", pause=0.2), L("ジン", "でも11時40分", pause=0.1),
                  L("ジン", "ミヤケさんは俺の目の前で金を数えてた。", pause=0.2), L("ジン", "俺もだ。", pause=0.3)])
    replay("s05_k", 0.0, 2.6, hl=(1440, 210, 90), label="伏線#5", lines=False)
    jin("s11_i", [L("ジン", "それに、俺たちのスマホは全部", pause=0.1), L("ジン", "この箱の中だ。", pause=0.1),
                  L("ジン", "鍵は俺が持ってる。", pause=0.3),
                  L("ジン", "ゴウの携帯には、SIMが入ってなかった。", pause=0.3)], "arms_cross")
    replay("s07_s", 0.0, 3.0, label="伏線#7'", lines=False)
    jin("s11_j", [L("ジン", "外から電話をかけられたのは", pause=0.1), L("ジン", "車の中の飛ばしだけだ。", pause=0.3),
                  L("ジン", "一台だけ、封が貼り直してあった。", pause=0.3)], "cards")
    replay("s09_c", 0.0, 1.6, hl=(1194, 580, 170), label="伏線#7", lines=False)
    jin("s11_k", [L("ジン", "車には鍵がかかってた。", pause=0.2), L("ジン", "鍵は、俺が持ってた。", pause=0.3),
                  L("ジン", "11時30分から50分まで", pause=0.1), L("ジン", "一度だけ手放した。", pause=0.3)])
    replay("s05_c", 0.0, 2.6, label="伏線#4", lines=False)
    C("s11_l", ROOM, actors={"ジン": MED(960, 1, "relaxed", eyes="down")}, cam=((1.05, 960, 520), (1.12, 960, 500)),
      lines=[L("ジン", "……ハル。", pause=1.6)], lead=1.0, drone=True)
    def fx_sweat(draw, t, cut):
        x, y = 1005 * 2, (330 + (t % 1.5) * 20) * 2
        draw.polygon([(x, y), (x - 16 * 2, y + 42 * 2), (x + 16 * 2, y + 42 * 2)], fill=(120, 200, 255))
        draw.ellipse([x - 16 * 2, y + 26 * 2, x + 16 * 2, y + 58 * 2], fill=(120, 200, 255))
    fx_sweat.layer = "front"
    C("s11_m", ROOM, actors={"ハル": MED(1000, -1, "slump", eyes="down")}, stage_fx=[fx_sweat],
      cam=((1.0, 1000, 540), (1.06, 1000, 520)), lead=1.4,
      lines=[L("ハル", "……うん。", pause=0.8), L("ハル", "通報したのは、俺だよ。", pause=0.2), L("ハル", "兄ちゃん。", pause=0.8)])
    a, st = table_scene(names=("リコ", "ジン", "ハル", "ミヤケ"), items=("box", "radio", "burners"), mud=True,
                        eyes={"リコ": "wide", "ジン": "closed", "ハル": "down"})
    g = A(fx.SEATS["ゴウ"] + 100, 1000, 0.95, 1, "slump", eyes="wide")
    a["ゴウ"] = g
    st.append(fx.fx_rope(g))
    C("s11_n", ROOM, actors=a, stage_fx=st, dur=2.6, cam=((1.0, 960, 540), (1.04, 960, 560)), sfx=[(0.2, "boom", 0.5)])

    # ---- S12 ハルの告白 -------------------------------------------------------------------------
    def haru(name, lines, pose="slump", **kw):
        return C(name, ROOM, actors={"ハル": MED(1000, -1, pose, **kw)}, cam=((1.0, 1000, 540), (1.05, 1000, 520)), lines=lines)

    jin("s12_a", [L("ジン", "なんでだ。", pause=0.6)], "arms_cross")
    haru("s12_b", [L("ハル", "見たんだ。", pause=0.4), L("ハル", "ミヤケさんが、物置で", pause=0.1),
                   L("ハル", "そのウイスキーに何か入れてるのを。", pause=0.4)])
    replay("s04_g", 0.0, 99, hl=(767, 500, 120), label="伏線#B")
    haru("s12_c", [L("ハル", "兄ちゃんに言ったら", pause=0.1), L("ハル", "兄ちゃんはミヤケさんを殺すと思った。", pause=0.3),
                   L("ハル", "黙ってたら", pause=0.1), L("ハル", "朝の乾杯で、兄ちゃんが死ぬ。", pause=0.4),
                   L("ハル", "兄ちゃんを、人殺しにも", pause=0.1), L("ハル", "死体にもしたくなかった。", pause=0.4),
                   L("ハル", "警察に捕まれば", pause=0.1), L("ハル", "兄ちゃんは、生きてられる。", pause=0.6)], eyes="sad")
    hosp = {"ハル": A(1180, 1000, 0.8, -1, "slump", eyes="closed", rotate=90), "ジン": A(760, 1000, 0.8, 1, "bow", eyes="down")}
    C("s12_d", "BG_HOSPITAL", tone="sepia", memory=True, actors={"ジン": A(1300, 900, 0.75, -1, "slump", eyes="down")},
      sfx=[(0, "whoosh", 0.5)], ambience=None, cam=((1.0, 960, 540), (1.06, 1100, 560)), drone=True,
      lines=[N("3年前。", pause=0.3), N("ハルは心臓の手術を受けた。", pause=0.4), N("手術代を出したのは、兄だった。", pause=0.4),
             N("その金が、どこから借りたものだったのか。", pause=0.2), N("ハルは、後になって知った。", pause=0.8)])
    haru("s12_e", [L("ハル", "兄ちゃんがこんなことしてるのは", pause=0.1), L("ハル", "全部、俺のせいだ。", pause=0.4),
                   L("ハル", "だから、俺が終わらせなきゃって。", pause=0.4),
                   L("ハル", "裏切り者でいいよ。", pause=0.3), L("ハル", "一生、そう呼ばれても。", emotion="sad", pause=0.8)], eyes="sad")
    C("s12_f", ROOM, actors={"ジン": MED(960, 0, "slump", eyes="closed")}, cam=((1.03, 960, 520), (1.1, 960, 500)), dur=2.6, drone=True)

    at(1, 52)
    # ---- S13 最後の一撃 ------------------------------------------------------------------------
    a, st = table_scene(names=("ジン", "ハル", "ミヤケ"), items=("box", "radio", "bottle", "glass"), mud=True,
                        poses={"ジン": "pour"})
    C("s13_a", ROOM, actors=a, stage_fx=st, cam=((1.0, 1150, 560), (1.1, 1250, 600)), sfx=[(0.6, "pour", 0.8), (2.2, "clink", 0.6)],
      lines=[L("ジン", "飲んでください。", pause=1.2)], lead=2.6)
    m = MED(1150, -1, "relaxed")
    C("s13_b", ROOM, actors={"ミヤケ": m}, stage_fx=MIY(m, mud=True), cam=((1.0, 1100, 540), (1.04, 1100, 520)), lead=1.2,
      lines=[L("ミヤケ", "……ええ、喜んで。", pause=0.4)])
    m = K(MED(1150, -1, "relaxed", props=["glass"]), 0.5, pose="glass")
    K(m, 1.6, head_tilt=-25)
    K(m, 2.6, head_tilt=0, pose="relaxed")
    C("s13_c", ROOM, actors={"ミヤケ": m}, stage_fx=MIY(m, mud=True), cam=((1.0, 1100, 540), (1.04, 1100, 520)), dur=5.0,
      sfx=[(3.0, "tick", 0.5), (4.0, "tick", 0.5)], ambience=None)
    m = MED(1150, -1, "relaxed")
    C("s13_d", ROOM, actors={"ミヤケ": m}, stage_fx=MIY(m, mud=True), cam=((1.0, 1100, 540), (1.04, 1100, 520)),
      lines=[L("ミヤケ", "いいウイスキーだ。", pause=0.5), L("ミヤケ", "ハルくん。", pause=0.3),
             L("ミヤケ", "私が何を入れたと思ったんです?", pause=0.6)])
    haru("s13_e", [L("ハル", "え……。", pause=1.0)], "relaxed", eyes="wide")
    a, st = table_scene(names=("リコ", "ジン", "ハル", "ミヤケ"), items=("box", "radio", "bottle", "glass"), mud=True,
                        eyes={n: "wide" for n in ("リコ", "ジン", "ハル")})
    C("s13_f", ROOM, actors=a, stage_fx=st, post_fx=[fx.fx_police(0.4)], shake=[(0.4, 3.0, 8)],
      sfx=[(0.0, "siren", 1.0)], cam=((1.0, 960, 540), (1.05, 960, 560)), lead=1.0,
      lines=[L("警察", "警察だ!", emotion="shout", pause=0.1), L("警察", "中にいる者は、全員出てきなさい!", emotion="shout")])
    C("s13_g", ROOM, actors={"ゴウ": MED(760, 1, "shout")}, stage_fx=[fx.fx_rope(MED(760, 1, "shout"))], post_fx=[fx.fx_police()],
      shake=[(0.0, 2.0, 10)], sfx=[(0.0, "siren", 0.7)], cam=((1.0, 800, 540), (1.03, 800, 530)),
      lines=[L("ゴウ", "夜明けじゃなかったのかよ!", emotion="shout")])
    j = K(A(1100, 1010, 0.85, 1, "shout", walk=True), 1.2, x=1700, walk=True)
    C("s13_h", ROOM, actors={"ジン": j}, post_fx=[fx.fx_police()], sfx=[(0.0, "siren", 0.6), (1.2, "door", 0.6)],
      dur=1.5, cam=((1.0, 1300, 540), (1.0, 1300, 540)), shake=[(0, 1.5, 8)])
    j = K(A(800, 1010, 0.85, 1, "kneel"), 0.6, pose="hands_up")
    C("s13_i", "BG_STORAGE", actors={"ジン": j}, stage_fx=[fx.fx_manhole(160), fx.fx_bag_floor(1080, 1010, 0.8)],
      post_fx=[fx.fx_police()], sfx=[(0.0, "siren", 0.5), (0.6, "whoosh", 0.5)], dur=1.8, cam=((1.0, 960, 560), (1.05, 960, 580)))
    ins("s13_j", fx.ins_newspaper, dur=2.4, sfx=[(0.0, "boom", 0.8)], ambience=None)
    C("s13_k", "BG_STORAGE", actors={"ジン": MED(760, 1, "relaxed", eyes="wide")}, post_fx=[fx.fx_police()],
      cam=((1.0, 900, 540), (1.04, 900, 520)), dur=1.8, sfx=[(0.0, "siren", 0.4), (0.3, "heartbeat", 0.8)])
    C("s13_l", "BG_STORAGE", stage_fx=[fx.fx_manhole(160)], post_fx=[fx.fx_police()], cam=((1.4, 1000, 880), (2.0, 1060, 900)),
      dur=3.2, sfx=[(0.5, "drip", 0.7), (1.4, "drip", 0.6), (2.3, "drip", 0.5)], ambience="wind")

    # ---- S14 伏線回収モンタージュ ----------------------------------------------------------------
    C("s14_a", "BLACK", ambience=None, dur=1.6, post_fx=[fx_text("伏線回収", size=120)], sfx=[(0, "boom", 0.6)])
    replay("s06_b", BY_NAME["s06_b"].lines[2].start - 0.2, BY_NAME["s06_b"].lines[2].end + 0.3, label="伏線#6")
    C("s14_b", "BLACK", ambience=None, lead=0.4, tail=0.4, lines=[N("通報した人物は、「赤い屋根」と言った。", pause=0.2)])
    replay("s11_d", 0.0, 2.0, label="伏線#2", lines=False)
    C("s14_c", "BLACK", ambience=None, lead=0.4, tail=0.4, lines=[N("車の鍵を持っていたのは、ハルだけ。", pause=0.2)])
    replay("s05_c", 0.0, 2.4, label="伏線#4", lines=False)
    replay("s01_c", 0.0, 3.6, label="伏線#A", lines=False)
    C("s14_d", "BLACK", ambience=None, lead=0.4, tail=0.4, lines=[N("二人がかりで運んだバッグを", pause=0.1), N("ミヤケは一人で引きずっていった。", pause=0.2)])
    replay("s05_p", 0.0, 3.6, label="伏線#A", lines=False)
    C("s14_e", "BLACK", ambience=None, lead=0.4, tail=0.4, lines=[N("住所しか知らないはずの男が", pause=0.1), N("裏の排水路を知っていた。", pause=0.2)])
    replay_line("s03_g", 1, label="伏線#E")
    C("s14_f", "BLACK", ambience=None, lead=0.4, tail=0.4, lines=[N("救急箱を取りに行った男のひざは", pause=0.1), N("泥で濡れていた。", pause=0.2)])
    replay("s08_a", 0.0, 2.4, hl=(1150, 940, 90), label="伏線#C", lines=False)
    replay("s04_d", 0.0, 3.2, hl=(960, 905, 170), label="伏線#C", lines=False)
    C("s14_g", "BLACK", ambience=None, lead=0.4, tail=0.4, lines=[N("物置で、ミヤケはドアの方を見ていた。", pause=0.2)])
    replay("s04_g", 0.0, 3.0, hl=(767, 500, 120), label="伏線#B", lines=False)
    C("s14_h", "BLACK", ambience=None, lead=0.4, tail=1.0, drone=True, lines=[N("見られていると、知っていたのだ。", pause=0.4)])

    # ---- S15 エピローグ --------------------------------------------------------------------------
    def fx_car_window(draw, t, cut):
        # パトカーの後部座席の窓枠(手前を暗く囲う)
        s = 2
        draw.rectangle([0, 0, 1920 * s, 120 * s], fill=(16, 16, 20))
        draw.rectangle([0, 900 * s, 1920 * s, 1080 * s], fill=(16, 16, 20))
        draw.rectangle([0, 0, 120 * s, 1080 * s], fill=(16, 16, 20))
        draw.rectangle([1800 * s, 0, 1920 * s, 1080 * s], fill=(16, 16, 20))
    fx_car_window.layer = "front"
    bros = {"ジン": A(760, 1250, 1.5, 1, "slump", eyes="down"), "ハル": A(1180, 1250, 1.5, -1, "slump", eyes="down")}
    C("s15_a", "BG_ROAD_DAWN", actors=bros, stage_fx=[fx_car_window], ambience=None, fade_in=1.0, lead=1.4,
      sfx=[(0, "engine", 0.4)], cam=((1.0, 960, 540), (1.04, 960, 540)),
      lines=[L("ハル", "……ごめん、兄ちゃん。", pause=0.3), L("ハル", "俺、だまされてた。", pause=0.4),
             L("ハル", "毒なんて、なかったのに。", emotion="sad", pause=0.8)])
    j = K(A(760, 1250, 1.5, 1, "slump", eyes="down"), 1.5, eyes="closed")
    C("s15_b", "BG_ROAD_DAWN", actors={"ジン": j, "ハル": A(1180, 1250, 1.5, -1, "slump", eyes="sad")}, stage_fx=[fx_car_window],
      ambience=None, cam=((1.04, 900, 540), (1.1, 820, 520)), lead=1.0, tail=1.4,
      lines=[L("ジン", "……いいんだ。", pause=0.5), L("ジン", "これで、やっと終われる。", pause=0.5),
             L("ジン", "お前のおかげだ。", pause=0.8)])
    m = K(MED(1000, 1, "relaxed"), 0.5, pose="phone", props=["vial"])
    C("s15_c", "BG_ROAD_DAWN", actors={"ミヤケ": m}, stage_fx=MIY(m, mud=True) + [fx_car_window], ambience=None,
      sfx=[(0, "engine", 0.4)], cam=((1.0, 1000, 540), (1.04, 1000, 520)), lead=1.2,
      lines=[L("ミヤケ", "裏切り者は", pause=0.2), L("ミヤケ", "自分で作るのが一番安上がりなんですよ。", pause=0.6)])
    ins("s15_d", fx.ins_eyedrop, dur=2.2, ambience=None, sfx=[(0.2, "whoosh", 0.5)])
    C("s15_e", "BG_ROAD_DAWN", stage_fx=[fx.fx_van_static(960, 1010, 0.35, 0.3)], ambience="wind",
      cam=((1.0, 960, 540), (1.1, 960, 560)), lead=1.0, tail=2.4, fade_out=2.0,
      lines=[N("最後の分け前は、一人のものになった。", pause=0.4)])

    # ---- S16 エンドカード ------------------------------------------------------------------------
    C("s16_a", "BLACK", ambience=None, fade_in=0.8, fade_out=1.0, dur=9.0,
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
    if "--preview" in sys.argv:
        only = [a.split("=", 1)[1].split(",") for a in sys.argv if a.startswith("--only=")]
        for c in cuts:
            if only and c.name not in only[0]:
                continue
            render_cut(c, CAST, OUT / "preview", preview_frames=[c.dur * 0.6])
        print("preview ->", OUT / "preview")
        return
    only = [a.split("=", 1)[1].split(",") for a in sys.argv if a.startswith("--only=")]
    only = only[0] if only else None
    mp4s = []
    for i, c in enumerate(cuts):
        path = OUT / "cuts" / f"{c.name}.mp4"
        if (only and c.name not in only and path.exists()) or ("--resume" in sys.argv and path.exists()):
            mp4s.append(path)
            continue
        print(f"[{i + 1}/{len(cuts)}] {c.name} {c.dur:.1f}s", flush=True)
        mp4s.append(render_cut(c, CAST, OUT / "cuts"))
    out = concat(mp4s, OUT / "saigo_no_wakemae_ep02.mp4")
    print("done ->", out)


if __name__ == "__main__":
    main()
