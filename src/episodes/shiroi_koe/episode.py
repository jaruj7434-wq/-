"""第1話「白い声」全編のカット定義(prompts/shiroi_koe/script.md に対応)。

使い方(リポジトリのルートで):
    python3 -m src.episodes.shiroi_koe.episode --no-voice              # 全編を書き出す(声なし)
    python3 -m src.episodes.shiroi_koe.episode --no-voice --preview    # 各カットの静止画だけ
    python3 -m src.episodes.shiroi_koe.episode --no-voice --only=s05_a,s05_b  # 指定カットだけ作り直して結合
出力: assets/output/shiroi_koe/episode/
"""
from __future__ import annotations

import copy
import sys
from pathlib import Path

from src.stickman import render
from src.stickman.render import Cut, Line, actor_state, concat, render_cut
from src.stickman.text import draw_center_text

from . import fx
from .cast import CAST

OUT = Path(__file__).resolve().parents[3] / "assets" / "output" / "shiroi_koe" / "episode"

CUTS: list[Cut] = []
BY_NAME: dict[str, Cut] = {}


# ---- 短縮記法 ---------------------------------------------------------------

def C(name, bg, **kw) -> Cut:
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


def MID(x, facing=0, pose="relaxed", **kw):
    return A(x, 1110, 1.25, facing, pose, **kw)


def WIDE(x, facing=0, pose="relaxed", **kw):
    return A(x, 1010, 0.85, facing, pose, **kw)


def SEAT(name, facing=0, pose="relaxed", **kw):
    return A(fx.SEATS[name], 1000, 0.95, facing, pose, **kw)


def L(spk, text, **kw):
    return Line(spk, text, **kw)


def N(text, **kw):
    return Line(None, text, **kw)


def replay(src_name, t0, t1, *, hl=None, label=None, name=None, lines=True):
    """伏線回収: 元カットの t0〜t1 秒を、回想フィルター付きで再生し直す。"""
    src = BY_NAME[src_name]
    c = copy.copy(src)
    c.name = name or f"{src_name}_re{len([x for x in CUTS if x.name.startswith(src_name + '_re')])}"
    c.offset = max(0.0, t0)
    c.dur = max(0.8, min(t1, src.dur) - c.offset)
    c.cam_dur = src.dur
    c.memory = True
    c.memory_fx = [fx.fx_highlight(*hl, label or "", at=0.35)] if hl else (
        [fx.fx_highlight(-999, -999, 1, label, at=0.35)] if label else [])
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
    src = BY_NAME[src_name]
    ln = src.lines[idx]
    return replay(src_name, ln.start - 0.25, ln.end + 0.45, **kw)


def fx_snow_on(track):
    """ヨシノの肩に積もった雪(伏線#12)。キャラの動きに追従する。"""
    def f(draw, t, cut):
        s = actor_state(track, t)
        k = s.scale
        hip = s.y - 170 * k
        top = hip - 235 * k
        for dx in (-46, -18, 22, 48):
            x = s.x + dx * k
            draw.ellipse([(x - 16 * k) * 2, (top - 7 * k) * 2, (x + 16 * k) * 2, (top + 6 * k) * 2], fill=(245, 248, 252))
    f.layer = "front"
    return f


def fx_wet_hair(track, until=99):
    """サエキの濡れた髪(伏線#9)。頭のまわりにしずく。"""
    def f(draw, t, cut):
        if t > until:
            return
        s = actor_state(track, t)
        k = s.scale
        hcy = s.y - (170 + 235 + 10 + 64) * k
        for i, dx in enumerate((-70, -40, 44, 72)):
            ph = (t * 0.8 + i * 0.27) % 1
            y = hcy + 10 * k + ph * 70 * k
            draw.ellipse([(s.x + dx * k - 5 * k) * 2, (y - 7 * k) * 2, (s.x + dx * k + 5 * k) * 2, (y + 7 * k) * 2], fill=(150, 190, 230))
    f.layer = "front"
    return f


SNOW_OUT = dict(count=300, speed=1.2, wind=-200)
SNOW_LIGHT = dict(count=160, speed=0.7, wind=-80)


# =============================================================================
def build():
    CUTS.clear()
    BY_NAME.clear()

    # ---- S00 フック ----------------------------------------------------------
    C("s00_a", "BG_CLIFF_NIGHT", ambience="wind", fade_in=1.5, lead=1.6, snow=SNOW_OUT,
      cam=((1.08, 800, 760), (1.2, 920, 700)), stage_fx=[fx.fx_footprints(0.15, 0.85, 5.5)],
      lines=[N("足跡は、一人分だった。", pause=0.5), N("窓の下から、まっすぐ崖へ。", pause=0.4)])
    C("s00_b", "BG_CLIFF_NIGHT", ambience="wind", lead=0.8, tail=2.2, snow=SNOW_OUT,
      cam=((1.7, 1030, 700), (1.85, 1040, 680)), stage_fx=[fx.fx_footprints(1, 1)],
      lines=[N("そして、ここで途切れていた。")], sfx=[(3.4, "ghost", 1.0)], drone=True)
    five = {n: A(560 + i * 200, 900, 0.72, 0, tint=0.93) for i, n in enumerate(["クロダ", "タカギ", "サエキ", "ヨシノ", "アズサ"])}
    C("s00_c", "BG_HUT_LIVING", tone="dark", ambience="wind", lead=0.6, actors=five,
      cam=((1.0, 960, 540), (1.06, 960, 560)), vignette=0.9, drone=True,
      lines=[N("その夜、小屋にいたのは5人。", pause=0.5), N("誰も、外には出ていない。", pause=0.6)])
    C("s00_d", "BLACK", ambience="wind", lead=0.8, tail=4.0, fade_out=1.0,
      lines=[N("この中に、彼を歩かせた人間がいる。", pause=0.2)],
      post_fx=[fx.fx_text("白い声", at=4.0, size=170)], sfx=[(4.0, "boom", 1.0)])

    # ---- S01 到着 ------------------------------------------------------------
    walkers = {}
    for i, (n, x) in enumerate([("サエキ", 900), ("クロダ", 700), ("タカギ", 520), ("ヨシノ", 360)]):
        tr = A(x - 700, 1000, 0.62, 1, "relaxed", walk=True)
        K(tr, 6.0, x=x, walk=True)
        K(tr, 6.01, walk=False)
        walkers[n] = tr
    C("s01_a", "BG_HUT_EXT_DUSK", ambience="wind", fade_in=1.0, lead=1.0, snow=SNOW_OUT, actors=walkers,
      cam=((1.0, 960, 540), (1.05, 900, 560)),
      lines=[N("大学山岳部のOBたちが、山小屋に集まった。", pause=0.5), N("7年前、この山で死んだ後輩の", pause=0.1),
             N("七回忌だった。", pause=0.6)])
    C("s01_b", "BG_HUT_EXT_DUSK", ambience="wind", snow=SNOW_OUT,
      actors={"タカギ": MID(620, 1, "shrug"), "クロダ": MID(1240, -1, "arms_cross")},
      cam=((1.05, 940, 560), (1.08, 960, 560)),
      lines=[L("タカギ", "寒っ!なんでわざわざ、こんな山奥なんだよ。", emotion="shout"),
             L("クロダ", "文句言うな。"), L("クロダ", "サエキが全部手配してくれたんだ。")])
    C("s01_c", "BG_HUT_EXT_DUSK", ambience="wind", snow=SNOW_OUT, actors={"サエキ": MED(1100, -1, "stand", eyes="down")},
      cam=((1.0, 980, 540), (1.06, 1000, 520)), tail=0.9,
      lines=[L("サエキ", "……ミナトが最後に見た景色に", pause=0.1), L("サエキ", "近い場所がいいと思って。")])
    C("s01_d", "BG_HUT_EXT_DUSK", ambience="wind", snow=SNOW_OUT, actors={"ヨシノ": MED(820, 1, "arms_cross")}, dur=2.0,
      cam=((1.0, 900, 520), (1.07, 880, 500)))

    ent = {n: A(x, 1120, 1.05, 1, "relaxed") for n, x in [("ヨシノ", 260), ("タカギ", 450), ("クロダ", 640), ("サエキ", 830)]}
    ent["アズサ"] = A(1380, 880, 1.0, -1, "relaxed")
    C("s01_e", "BG_HUT_ENTRANCE", lead=0.8, actors=ent, stage_fx=[fx.fx_blackboard], sfx=[(0.2, "door", 0.8)],
      cam=((1.0, 960, 540), (1.04, 980, 540)),
      lines=[L("アズサ", "いらっしゃいませ。"), L("アズサ", "遠いところをありがとうございます。")])
    C("s01_f", "BG_HUT_ENTRANCE", actors={"アズサ": A(1330, 1150, 1.5, -1, "relaxed")}, stage_fx=[fx.fx_blackboard],
      cam=((1.0, 1000, 540), (1.04, 1040, 540)),
      lines=[L("アズサ", "サエキさんですね。", pause=0.3), L("アズサ", "お待ちしておりました。")])
    C("s01_g", "BG_HUT_ENTRANCE", actors={"タカギ": MED(700, 1, "point")}, stage_fx=[fx.fx_blackboard],
      cam=((1.05, 900, 560), (1.05, 900, 560)), lines=[L("タカギ", "お、さすが幹事。顔パスじゃん。")])
    sa = MED(760, 1, "relaxed")
    C("s01_h", "BG_HUT_ENTRANCE", actors={"サエキ": sa}, stage_fx=[fx.fx_blackboard], tail=1.0,
      cam=((1.0, 900, 540), (1.04, 880, 540)), lines=[L("サエキ", "……電話で話したからな。")])
    C("s01_i", "BG_HUT_ENTRANCE", actors=copy.deepcopy(ent), stage_fx=[fx.fx_blackboard],
      cam=((1.04, 980, 540), (1.0, 960, 540)),
      lines=[L("アズサ", "管理人のアズサです。"), L("アズサ", "今夜は、ほかにお客様はいません。"), L("アズサ", "ごゆっくり。")])

    # ---- S02 部屋割り・案内 ----------------------------------------------------
    C("s02_a", "BG_HUT_LIVING", fade_in=0.4,
      actors={"クロダ": WIDE(520, 1), "タカギ": A(760, 1020, 0.85, 1, "relaxed"),
              "ヨシノ": A(1000, 1015, 0.85, 1, "arms_cross"), "サエキ": WIDE(1340, -1)},
      cam=((1.0, 960, 540), (1.05, 1000, 560)),
      lines=[L("サエキ", "部屋は二階に三つ、一階に一つ。"), L("サエキ", "部長は一階の奥。窓側だ。")])
    C("s02_b", "BG_HUT_LIVING", actors={"クロダ": MED(820, 1, "shrug")}, cam=((1.0, 960, 540), (1.03, 930, 540)),
      lines=[L("クロダ", "また俺が窓側か。")])
    C("s02_c", "BG_HUT_LIVING", actors={"サエキ": MED(1120, -1)}, cam=((1.02, 980, 540), (1.07, 1010, 530)),
      lines=[L("サエキ", "部長は昔から窓側だろ。", pause=0.3), L("サエキ", "合宿のときも、いつも窓際で寝てた。")])
    tk = K(MED(700, 1, "point"), 1.2, pose="shrug")
    C("s02_d", "BG_HUT_LIVING", actors={"タカギ": tk, "クロダ": MED(1350, -1, "arms_cross", eyes="closed")},
      cam=((1.0, 960, 540), (1.02, 960, 540)), shake=[(0.3, 0.8, 6)],
      lines=[L("タカギ", "そうそう!いびきがうるさいから", emotion="shout"), L("タカギ", "隔離されてたんだよな!"),
             L("クロダ", "うるさい。")])
    C("s02_e", "BG_HUT_LIVING", actors={"ヨシノ": MED(960, 0, "arms_cross", eyes="down")},
      cam=((1.0, 960, 520), (1.08, 960, 480)), dur=2.2)
    C("s02_f", "BG_HUT_LIVING", actors={"アズサ": MED(1000, -1)}, cam=((1.0, 960, 540), (1.05, 940, 540)),
      lines=[L("アズサ", "いくつか、お伝えしておきますね。", pause=0.35),
             L("アズサ", "夜は、崖の方から風が吹き上げてきます。", pause=0.3),
             L("アズサ", "なので、一階の窓側のお部屋は"), L("アズサ", "外の音がよく聞こえるんです。")])
    C("s02_g", "BG_HUT_LIVING", actors={"タカギ": MED(900, 1, "hands_up", eyes="wide")},
      cam=((1.04, 940, 540), (1.04, 940, 540)), lines=[L("タカギ", "ちょっと、怖い話やめてくださいよ。")])
    C("s02_h", "BG_HUT_LIVING", actors={"アズサ": MED(1000, -1, eyes="down")}, cam=((1.0, 960, 540), (1.04, 980, 540)),
      lines=[L("アズサ", "それから、薪が足りなくなったら", pause=0.1),
             L("アズサ", "玄関の横の薪小屋からどうぞ。", pause=0.2), L("アズサ", "鍵はかけていませんので。")])
    tk2 = K(MED(960, 0, "shout", eyes="wide"), 0.8, pose="hands_up")
    C("s02_i", "BG_HUT_LIVING", actors={"タカギ": tk2}, shake=[(0.2, 0.9, 10)], cam=((1.0, 960, 540), (1.1, 960, 500)),
      lines=[L("タカギ", "薪ストーブ!", emotion="shout"), L("タカギ", "俺、火の番やりたい!", emotion="shout")])
    azb = K(K(MED(1000, -1), 0.4, pose="bow"), 1.6, pose="relaxed")
    C("s02_j", "BG_HUT_LIVING", actors={"アズサ": azb}, cam=((1.0, 960, 540), (1.03, 960, 540)),
      lines=[L("アズサ", "ふふ。", pause=0.3), L("アズサ", "火傷だけ、気をつけてくださいね。")])

    # ---- S03 外でタバコ ----------------------------------------------------------
    C("s03_a", "BG_HUT_EXT_DUSK", ambience="wind", snow=SNOW_LIGHT,
      actors={"タカギ": A(640, 1130, 1.3, 1, "phone", props=["cig"]),
              "アズサ": K(A(1500, 1060, 1.05, -1, "relaxed", walk=True), 1.8, x=1240, walk=True)},
      cam=((1.0, 960, 540), (1.04, 940, 560)),
      lines=[L("タカギ", "あ、すいません。中、禁煙っすよね。"), L("アズサ", "ええ。"),
             L("アズサ", "でも、あまり遠くへは行かないでくださいね。")])
    K(BY_NAME["s03_a"].actors["アズサ"], 1.81, walk=False)
    C("s03_b", "BG_HUT_EXT_DUSK", ambience="wind", snow=SNOW_LIGHT, actors={"アズサ": MED(1150, -1)},
      cam=((1.0, 1000, 540), (1.05, 1020, 540)),
      lines=[L("アズサ", "この降り方だと、1時間もすれば", pause=0.1), L("アズサ", "足跡なんて消えてしまいます。", pause=0.4),
             L("アズサ", "道に迷ったら、戻ってこられませんから。")])
    C("s03_c", "BG_HUT_EXT_DUSK", ambience="wind", snow=SNOW_LIGHT,
      actors={"タカギ": A(700, 1130, 1.3, 1, "phone", props=["cig"]),
              "アズサ": K(A(1240, 1060, 1.05, -1, "relaxed"), 1.6, facing=1)},
      cam=((1.0, 900, 560), (1.05, 900, 560)), tail=1.2, lines=[L("タカギ", "……肝に銘じます。")])

    # ---- S04 夕食・献杯 ------------------------------------------------------------
    din = {n: SEAT(n, 0) for n in fx.SEATS}
    C("s04_a", "BG_HUT_LIVING", actors=din, stage_fx=[fx.fx_dinner_table(phones=True)],
      cam=((1.0, 960, 540), (1.05, 960, 560)),
      lines=[N("夕食の席で、彼らはミナトに献杯した。", pause=0.4), L("クロダ", "ミナトに。", pause=0.3),
             L("全員", "……ミナトに。", pause=0.6)])
    for n in fx.SEATS:
        K(BY_NAME["s04_a"].actors[n], 3.4, pose="glass")
    tk = A(660, 1150, 1.4, 0, "glass")
    C("s04_b", "BG_HUT_LIVING", actors={"タカギ": tk}, stage_fx=[fx.fx_dinner_table(phones=False, glasses=False)],
      cam=((1.05, 760, 560), (1.05, 760, 560)), lines=[L("タカギ", "サエキ、まだ飲めないの?")])
    sae = K(A(820, 1150, 1.4, 1, "relaxed"), 0.9, pose="pour")
    sae[0][1]["props"] = ["bottle"]
    C("s04_c", "BG_HUT_LIVING",
      actors={"サエキ": sae, "クロダ": A(1240, 1150, 1.4, -1, "glass", props=["glass"])},
      stage_fx=[fx.fx_dinner_table(phones=False, glasses=False)], cam=((1.0, 1000, 560), (1.03, 1000, 560)),
      lines=[L("サエキ", "俺は飲まないから。", pause=0.2), L("サエキ", "部長、どうぞ。", pause=0.5),
             L("クロダ", "おう、悪いな。", pause=0.4)])
    C("s04_d", "BG_HUT_LIVING", actors={"クロダ": MED(1000, 0, "glass", props=["glass"], eyes="down")},
      cam=((1.0, 980, 540), (1.07, 980, 520)),
      lines=[L("クロダ", "……あいつは、いい後輩だった。", pause=0.4), L("クロダ", "ただ、山を甘く見てた。"),
             L("クロダ", "俺の指示を聞かずに"), L("クロダ", "一人で尾根に出て……", pause=0.6)])
    sae2 = K(A(820, 1150, 1.4, 1, "relaxed", props=["bottle"]), 0.6, pose="pour")
    C("s04_e", "BG_HUT_LIVING",
      actors={"サエキ": sae2, "クロダ": A(1240, 1150, 1.4, -1, "glass", props=["glass"], eyes="closed")},
      stage_fx=[fx.fx_dinner_table(phones=False, glasses=False)], cam=((1.06, 1000, 560), (1.1, 1000, 540)), dur=2.4)

    rid = {n: A(x, 980, 0.7, 1, "relaxed", walk=True) for n, x in [("クロダ", 1150), ("サエキ", 900), ("ヨシノ", 700), ("タカギ", 500)]}
    for tr in rid.values():
        K(tr, 9, x=tr[0][1]["x"] + 120, walk=True)
    C("s04_f", "BG_FLASHBACK_RIDGE", tone="sepia", memory=True, ambience="wind", snow=SNOW_OUT, actors=rid,
      sfx=[(0, "whoosh", 0.5)], cam=((1.0, 960, 540), (1.06, 980, 540)),
      lines=[N("7年前の冬。", pause=0.4), N("合宿中の吹雪の中、1年生のミナトは", pause=0.1),
             N("隊から離れ、滑落した。", pause=0.5), N("部長のクロダが様子を見に行き", pause=0.1),
             N("戻ってきて言った。", pause=0.4)])
    C("s04_g", "BG_FLASHBACK_RIDGE", tone="sepia", memory=True, ambience="wind", snow=SNOW_OUT,
      actors={"クロダ": MED(980, 0, "slump", eyes="down")}, cam=((1.0, 960, 540), (1.08, 960, 500)), drone=True,
      lines=[L("クロダ(回想)", "……ミナトは、もう息がない。", pause=0.5), L("クロダ(回想)", "俺たちだけで下りる。", pause=0.6)])
    C("s04_h", "BG_FLASHBACK_RIDGE", tone="sepia", memory=True, ambience="wind", snow=SNOW_OUT, dur=2.6,
      lines=[N("それが、公式の記録だった。")], cam=((1.08, 960, 500), (1.12, 960, 480)))
    C("s04_i", "BG_HUT_LIVING", actors={"ヨシノ": MED(960, 0, "glass", props=["glass"], eyes="down")},
      cam=((1.0, 960, 520), (1.1, 960, 470)), dur=2.6)

    # ---- S05 大げんか(伏線#7: スマホは3台。サエキの席の前だけ無い) ------------------
    din2 = {n: SEAT(n, (1 if n in ("クロダ", "タカギ") else -1) if n != "サエキ" else 0) for n in fx.SEATS}
    din2["タカギ"][0][1]["facing"] = 1
    din2["クロダ"][0][1]["facing"] = 1
    C("s05_a", "BG_HUT_LIVING", actors=din2, stage_fx=[fx.fx_dinner_table(phones=True)],
      cam=((1.0, 960, 560), (1.03, 960, 580)),
      lines=[L("タカギ", "そういえば部長、例の件なんですけど……"), L("クロダ", "今その話するか?"),
             L("クロダ", "貸した金、いつ返すんだ。")])
    C("s05_b", "BG_HUT_LIVING", actors={"タカギ": MED(900, -1, "shrug", eyes="down")},
      cam=((1.0, 900, 540), (1.03, 900, 540)), lines=[L("タカギ", "だから、もうちょっとだけ待ってって……")])
    C("s05_c", "BG_HUT_LIVING", actors={"クロダ": MED(1000, -1, "point")}, shake=[(0.2, 0.6, 5)],
      cam=((1.02, 1000, 540), (1.08, 1000, 520)),
      lines=[L("クロダ", "3年待った!", emotion="shout"), L("クロダ", "お前はいつもそうだ。"),
             L("クロダ", "都合の悪いことからは逃げる。")])
    tk3 = K(SEAT("タカギ", 1, "relaxed"), 0.25, y=1060, pose="shout")
    tk3[0][1]["eyes"] = "wide"
    din3 = {n: SEAT(n, 0) for n in ("クロダ", "サエキ", "ヨシノ")}
    din3["タカギ"] = tk3
    C("s05_d", "BG_HUT_LIVING", actors=din3, stage_fx=[fx.fx_dinner_table(phones=True)],
      sfx=[(0.25, "thud", 1.0)], shake=[(0.25, 1.0, 14)], cam=((1.0, 960, 560), (1.06, 900, 560)),
      lines=[L("タカギ", "逃げてんのはどっちだよ!", emotion="shout"), L("タカギ", "ミナトのときだって、あんたは──", emotion="shout")])
    C("s05_e", "BG_HUT_LIVING", actors={"クロダ": MED(1000, 0, "shout", eyes="wide")}, shake=[(0.1, 0.7, 12)],
      cam=((1.1, 1000, 500), (1.12, 1000, 500)), tail=1.6, lines=[L("クロダ", "黙れ!", emotion="shout")])
    C("s05_f", "BG_HUT_LIVING", actors={"ヨシノ": MED(960, 0, "arms_cross", eyes="closed")},
      cam=((1.0, 960, 540), (1.04, 960, 530)),
      lines=[L("ヨシノ", "……やめて。"), L("ヨシノ", "今日は、そういう日じゃないでしょ。")])
    C("s05_g", "BG_HUT_LIVING", actors={"サエキ": MED(1100, -1)}, cam=((1.0, 1040, 540), (1.03, 1040, 540)),
      lines=[L("サエキ", "タカギ、写真撮ろう。"), L("サエキ", "ミナトに送る写真。")])
    din4 = {n: SEAT(n, 0) for n in fx.SEATS}
    din4["タカギ"][0][1]["pose"] = "point"
    din4["タカギ"][0][1]["facing"] = 1
    C("s05_h", "BG_HUT_LIVING", actors=din4, stage_fx=[fx.fx_dinner_table(phones=True)],
      cam=((1.05, 960, 600), (1.05, 960, 600)),
      lines=[L("タカギ", "……サエキ、スマホは?"), L("サエキ", "電池切れ。部屋に置いてきた。"),
             L("タカギ", "じゃあ俺ので撮るわ。")])
    pic = {n: A(560 + i * 260, 1000, 0.95, 0, "relaxed") for i, n in enumerate(["ヨシノ", "クロダ", "サエキ"])}
    pic["タカギ"] = A(1340, 1000, 0.95, -1, "phone", props=["phone"])
    C("s05_i", "BG_HUT_LIVING", actors=pic, stage_fx=[fx.fx_dinner_table(phones=False, glasses=False)],
      sfx=[(1.2, "shutter", 1.0)], flash=[(1.2, 0.5)], dur=2.8, cam=((1.0, 960, 560), (1.03, 960, 560)))

    # ---- S06 席を外すサエキ ------------------------------------------------------------
    s6 = {n: SEAT(n, 0) for n in fx.SEATS}
    s6["サエキ"] = K(K(SEAT("サエキ", 1), 1.4, walk=True), 4.6, x=2200, walk=True)
    C("s06_a", "BG_HUT_LIVING", actors=s6, stage_fx=[fx.fx_dinner_table(phones=True)], time_card="21:30",
      cam=((1.0, 960, 560), (1.0, 960, 560)),
      lines=[L("サエキ", "薪、取ってくる。", pause=0.3), L("タカギ", "行ってら〜。", pause=1.5)])
    C("s06_b", "BG_HUT_LIVING", actors={"ヨシノ": MED(820, 1, "arms_cross")}, cam=((1.0, 900, 540), (1.04, 900, 540)),
      lines=[L("ヨシノ", "……部長。"), L("ヨシノ", "7年前のこと、本当に覚えてる?")])
    C("s06_c", "BG_HUT_LIVING", actors={"クロダ": MED(1100, -1, "glass", props=["glass"])},
      cam=((1.0, 1040, 540), (1.03, 1040, 540)), lines=[L("クロダ", "何が言いたい。")])
    C("s06_d", "BG_HUT_LIVING", actors={"ヨシノ": MED(820, 1, "arms_cross", eyes="down")},
      cam=((1.03, 900, 540), (1.06, 900, 530)), lines=[L("ヨシノ", "私は、引き返そうって言った。")])
    C("s06_e", "BG_HUT_LIVING", actors={"クロダ": MED(1100, -1, "point")}, cam=((1.03, 1040, 540), (1.06, 1040, 530)),
      lines=[L("クロダ", "吹雪だった。全員死ぬところだった。"), L("クロダ", "あれが、正しい判断だ。")])
    C("s06_f", "BG_HUT_LIVING", actors={"ヨシノ": K(MED(820, 1, "arms_cross"), 1.6, facing=1)},
      cam=((1.0, 1000, 540), (1.08, 1200, 480)), tail=1.6, lines=[L("ヨシノ", "……そう。")])

    # ---- S07 戻るサエキ(伏線#8 #9)・アズサの正体 ------------------------------------------
    s7 = {n: SEAT(n, 0) for n in ("クロダ", "タカギ", "ヨシノ")}
    sae7 = A(2100, 1010, 0.85, -1, "relaxed", walk=True, props=["logs"])
    K(sae7, 2.2, x=942, y=760, scale=0.72, walk=True)
    K(sae7, 2.21, walk=False, pose="hands_up", props=[])
    K(sae7, 3.0, pose="relaxed")
    K(sae7, 3.4, walk=True)
    K(sae7, 5.0, x=fx.SEATS["サエキ"], y=1000, scale=0.95, walk=True)
    K(sae7, 5.01, walk=False)
    s7["サエキ"] = sae7
    C("s07_a", "BG_HUT_LIVING", actors=s7, time_card="22:15",
      stage_fx=[fx.fx_coat(drip=True, start=2.6), fx_wet_hair(sae7), fx.fx_dinner_table(phones=True)],
      cam=((1.0, 960, 540), (1.0, 960, 540)), dur=5.6)
    C("s07_b", "BG_HUT_LIVING", actors={"タカギ": MED(820, 1, "point")}, stage_fx=[fx.fx_coat(drip=True)],
      cam=((1.0, 900, 540), (1.02, 900, 540)), lines=[L("タカギ", "遅かったな〜。迷子か?")])
    sae7b = MED(1120, -1, "relaxed", eyes="down")
    C("s07_c", "BG_HUT_LIVING", actors={"サエキ": sae7b}, stage_fx=[fx_wet_hair(sae7b)],
      cam=((1.0, 1040, 540), (1.03, 1040, 540)), tail=0.8, lines=[L("サエキ", "……薪小屋の鍵が、固くてな。")])
    C("s07_d", "BG_HUT_LIVING", actors={"クロダ": MED(1000, 0, "glass", props=["glass"], eyes="closed", head_tilt=8)},
      time_card="22:30", stage_fx=[fx.fx_coat(drip=True)], cam=((1.0, 980, 540), (1.06, 980, 520)),
      lines=[L("クロダ", "何度でも言ってやる。"), L("クロダ", "あいつは、勝手に死んだんだ。"),
             L("クロダ", "俺の言うことを聞いてりゃ、今ごろ──", pause=0.0)])
    az7 = A(1360, 1150, 1.6, -1, "relaxed", props=["tray"], eyes="wide")
    K(az7, 0.15, props=[])
    # 伏線#8: この場面の背景(左奥のフック)に、水滴の落ちるサエキの上着
    C("s07_e", "BG_HUT_LIVING", actors={"アズサ": az7}, stage_fx=[fx.fx_coat(drip=True), fx.fx_shards],
      sfx=[(0.0, "crash", 1.0)], shake=[(0.0, 0.6, 14)], cam=((1.0, 1100, 540), (1.04, 1080, 540)), lead=1.0,
      lines=[L("アズサ", "……弟は。", pause=0.6), L("アズサ", "弟は、勝手なことをする子じゃありません。", pause=0.8)])
    C("s07_f", "BG_HUT_LIVING", actors={"タカギ": MED(820, 1, "relaxed", eyes="wide")}, stage_fx=[fx.fx_coat(drip=True)],
      cam=((1.0, 900, 540), (1.04, 900, 520)), lines=[L("タカギ", "弟……?")])
    C("s07_g", "BG_HUT_LIVING", actors={"アズサ": MED(1360, -1, "relaxed", eyes="down")},
      stage_fx=[fx.fx_coat(drip=True), fx.fx_shards], cam=((1.02, 1100, 540), (1.06, 1100, 520)),
      lines=[L("アズサ", "ミナトは、私の弟です。", pause=0.4), L("アズサ", "結婚して苗字が変わったので……"),
             L("アズサ", "黙っていて、すみません。", pause=0.4), L("アズサ", "弟が死んだ山の近くで"),
             L("アズサ", "ずっとこの小屋の管理をしています。")])
    C("s07_h", "BG_HUT_LIVING", actors={"クロダ": MED(1000, 0, "relaxed", eyes="wide")}, cam=((1.0, 980, 540), (1.04, 980, 520)),
      lines=[L("クロダ", "……なんで、今まで黙ってた。")])
    az7i = A(1360, 1150, 1.6, -1, "relaxed")
    K(az7i, 3.2, pose="kneel")
    C("s07_i", "BG_HUT_LIVING", actors={"アズサ": az7i}, stage_fx=[fx.fx_coat(drip=True), fx.fx_shards],
      cam=((1.03, 1100, 540), (1.08, 1100, 560)), tail=1.4,
      lines=[L("アズサ", "知りたかったからです。", pause=0.4), L("アズサ", "弟が、本当はどうやって死んだのか。")])

    # ---- S08 23:00〜23:15(伏線#10) ------------------------------------------------------
    kur8 = K(K(SEAT("クロダ", -1), 0.9, walk=True), 4.0, x=-300, walk=True)
    s8 = {n: SEAT(n, 0) for n in ("タカギ", "サエキ", "ヨシノ")}
    s8["クロダ"] = kur8
    C("s08_a", "BG_HUT_LIVING", tone="night", actors=s8, stage_fx=[fx.fx_coat(drip=False), fx.fx_dinner_table(phones=True)],
      time_card="23:00", cam=((1.0, 960, 560), (1.0, 960, 560)), tail=1.6,
      lines=[L("クロダ", "……寝る。", pause=2.0)])
    s8b = {n: SEAT(n, 0) for n in ("タカギ", "サエキ", "ヨシノ")}
    C("s08_b", "BG_HUT_LIVING", tone="night", actors=s8b, stage_fx=[fx.fx_coat(drip=False), fx.fx_dinner_table(phones=True)],
      cam=((1.0, 960, 560), (1.04, 960, 580)),
      lines=[L("タカギ", "気まずすぎて寝れねえよ。"), L("タカギ", "トランプでもやる?"), L("サエキ", "いいよ。")])
    cards = {n: SEAT(n, 0, "cards", props=["cards"]) for n in ("タカギ", "サエキ", "ヨシノ")}
    C("s08_c", "BG_HUT_LIVING", tone="night", actors=cards, time_card="23:15",
      stage_fx=[fx.fx_coat(drip=False), fx.fx_dinner_table(phones=True, glasses=False), fx.front(fx.fx_cards_on_table)],
      sfx=[(1.2, "gust", 0.4), (1.6, "ghost", 0.7)], cam=((1.08, 1000, 600), (1.12, 1000, 600)), lead=2.6,
      lines=[L("ヨシノ", "……今、何か聞こえなかった?"), L("タカギ", "風だろ。ほら、ヨシノの番。")])
    C("s08_d", "BG_HUT_LIVING", tone="night", actors={"ヨシノ": K(MED(900, 0, "cards", props=["cards"]), 0.5, facing=1)},
      cam=((1.0, 960, 540), (1.08, 1100, 480)), dur=2.4, sfx=[(0.4, "ghost", 0.4)])
    C("s08_e", "BG_HUT_LIVING", tone="night", actors={"サエキ": MED(1000, 0, "cards", props=["cards"], eyes="down")},
      cam=((1.05, 1000, 520), (1.12, 1000, 480)), dur=2.2)

    # ---- S09 発見(伏線#11) ---------------------------------------------------------------
    s9 = {"ヨシノ": K(A(-200, 1120, 1.2, 1, "relaxed", walk=True), 1.2, x=420, walk=True),
          "タカギ": K(A(-400, 1130, 1.2, 1, "relaxed", walk=True), 1.4, x=200, walk=True)}
    K(s9["ヨシノ"], 1.21, walk=False, pose="hands_up", eyes="wide")
    K(s9["タカギ"], 1.41, walk=False, pose="shout", eyes="wide")
    C("s09_a", "BG_KURODA_ROOM", ambience="wind", actors=s9, time_card="23:40", snow=dict(count=140, speed=1.4, wind=-260),
      sfx=[(0.1, "door", 0.8), (0.6, "gust", 1.0)], cam=((1.0, 960, 540), (1.06, 900, 540)),
      lines=[L("ヨシノ", "部長?", pause=0.3), L("ヨシノ", "……部長!", emotion="shout"),
             L("タカギ", "なんで窓が開いてんだよ!", emotion="shout")])
    s9b = {"ヨシノ": A(260, 1230, 1.3, 1, "relaxed", props=["flashlight"]), "タカギ": A(1700, 1240, 1.3, -1, "relaxed"),
           "サエキ": A(1480, 1260, 1.35, -1, "relaxed"), "アズサ": A(90, 1260, 1.3, 1, "relaxed")}
    C("s09_b", "BG_CLIFF_NIGHT", ambience="wind", snow=SNOW_OUT, actors=s9b, stage_fx=[fx.fx_footprints(1, 1)],
      post_fx=[fx.fx_flashlight(880, 820, 420, 300, 0.3, 60)], cam=((1.0, 960, 560), (1.04, 960, 560)),
      lines=[L("ヨシノ", "足跡……一人分だけ。"), L("タカギ", "部長、ひとりで外に出たのか?"),
             L("タカギ", "この吹雪の中を?")])
    C("s09_c", "BG_CLIFF_NIGHT", ambience="wind", snow=SNOW_OUT, stage_fx=[fx.fx_footprints(1, 1)],
      post_fx=[fx.fx_flashlight(960, 600, 340, 220, 0.25, 30)], cam=((1.6, 1030, 690), (1.75, 1040, 680)), drone=True,
      lines=[L("タカギ", "嘘だろ……", pause=0.2), L("タカギ", "部長ぉ!", emotion="shout")], tail=0.8)
    C("s09_d", "BG_CLIFF_NIGHT", ambience="wind", snow=SNOW_OUT, actors={"ヨシノ": MED(760, 1, "relaxed", props=["flashlight"])},
      post_fx=[fx.fx_flashlight(900, 540, 700, 500, 0.45, 20)], cam=((1.0, 900, 540), (1.04, 900, 540)),
      lines=[L("ヨシノ", "まるで……", pause=0.2), L("ヨシノ", "誰かに呼ばれたみたいに……", pause=0.5)])
    C("s09_e", "BG_CLIFF_NIGHT", ambience="wind", snow=SNOW_OUT, actors={"サエキ": MED(1120, -1, "stand", eyes="down")},
      post_fx=[fx.fx_flashlight(1100, 520, 640, 520, 0.45, 15)], cam=((1.0, 1080, 540), (1.1, 1100, 500)),
      sfx=[(0.6, "heartbeat", 0.6)], tail=1.0, lines=[L("サエキ", "……ミナトの声が、聞こえたのか?", emotion="whisper")])
    C("s09_f", "BG_CLIFF_NIGHT", ambience="wind", snow=SNOW_OUT, actors={"アズサ": MED(900, 1, "hands_up")},
      post_fx=[fx.fx_flashlight(900, 540, 700, 500, 0.45, 25)], cam=((1.0, 900, 540), (1.04, 900, 540)),
      lines=[L("アズサ", "戻ってください!", emotion="shout"), L("アズサ", "皆さんまで落ちます!", emotion="shout")])

    # ---- S10 疑い ------------------------------------------------------------------------
    s10 = {n: A(x, 1010, 0.85, f, "relaxed") for n, x, f in [("タカギ", 600, 1), ("サエキ", 960, 0), ("ヨシノ", 1320, -1)]}
    C("s10_a", "BG_HUT_LIVING", tone="night", actors=s10, stage_fx=[fx.fx_coat(drip=False)], fade_in=0.6,
      cam=((1.0, 960, 540), (1.04, 960, 560)),
      lines=[N("吹雪で、電話は通じなかった。", pause=0.4), N("夜明けまで、誰もこの小屋から出られない。", pause=0.6)])
    C("s10_b", "BG_HUT_LIVING", tone="night", actors={"タカギ": MED(820, 1, "shrug", eyes="down")},
      cam=((1.0, 900, 540), (1.03, 900, 540)),
      lines=[L("タカギ", "……事故だよな?"), L("タカギ", "酔って、外に出て、足を滑らせた。")])
    C("s10_c", "BG_HUT_LIVING", tone="night", actors={"ヨシノ": MED(1100, -1, "arms_cross")},
      cam=((1.0, 1040, 540), (1.03, 1040, 540)), lines=[L("ヨシノ", "酔った人が、わざわざ窓から出る?")])
    C("s10_d", "BG_HUT_LIVING", tone="night", actors={"タカギ": MED(820, 1, "shout")}, shake=[(0.1, 0.5, 6)],
      cam=((1.0, 900, 540), (1.04, 900, 530)),
      lines=[L("タカギ", "じゃあ何だよ!", emotion="shout"), L("タカギ", "誰かがやったって言うのか?"),
             L("タカギ", "誰も外に出てねえだろ!", emotion="shout")])
    C("s10_e", "BG_HUT_LIVING", tone="night", actors={"サエキ": MED(1100, -1, "relaxed")},
      cam=((1.0, 1040, 540), (1.05, 1040, 530)), lines=[L("サエキ", "……タカギ。"), L("サエキ", "お前は夕方、外にいたよな。")])
    C("s10_f", "BG_HUT_LIVING", tone="night", actors={"タカギ": MED(820, 1, "hands_up", eyes="wide")},
      cam=((1.02, 900, 540), (1.02, 900, 540)),
      lines=[L("タカギ", "タバコだよ!", emotion="shout"), L("タカギ", "足跡なんかとっくに消えてるだろ!")])
    C("s10_f2", "BG_HUT_LIVING", tone="night", actors={"タカギ": MED(820, 1, "point")},
      cam=((1.0, 900, 540), (1.03, 900, 540)), lines=[L("タカギ", "それに、外に出たのはサエキもだろ!", emotion="shout")])
    C("s10_f3", "BG_HUT_LIVING", tone="night", actors={"サエキ": MED(1100, -1, "relaxed")},
      cam=((1.0, 1040, 540), (1.03, 1040, 540)),
      lines=[L("サエキ", "薪小屋は玄関の横だ。"), L("サエキ", "崖とは反対側だよ。")])
    C("s10_g", "BG_HUT_LIVING", tone="night", actors={"ヨシノ": MED(1100, -1, "arms_cross")},
      cam=((1.0, 1040, 540), (1.04, 1040, 530)), lines=[L("ヨシノ", "それに、あなたは部長とけんかしてた。")])
    C("s10_h", "BG_HUT_LIVING", tone="night", actors={"タカギ": MED(820, 1, "shrug")},
      cam=((1.0, 900, 540), (1.04, 900, 530)),
      lines=[L("タカギ", "待てよ。俺は確かに金を借りてた。"), L("タカギ", "でも、死んだら"),
             L("タカギ", "返す相手もいなくなるんだぞ!", emotion="shout")])
    s10i = copy.deepcopy(s10)
    for tr in s10i.values():
        tr[0][1]["facing"] = 1
    s10i["アズサ"] = K(A(2100, 1010, 0.85, -1, "relaxed", walk=True), 1.6, x=1640, walk=True)
    K(s10i["アズサ"], 1.61, walk=False)
    C("s10_i", "BG_HUT_LIVING", tone="night", actors=s10i, stage_fx=[fx.fx_coat(drip=False)],
      cam=((1.0, 1000, 540), (1.05, 1100, 540)), lead=1.8,
      lines=[L("タカギ", "……あんたは?"), L("タカギ", "弟の復讐、ってのは。")])
    C("s10_j", "BG_HUT_LIVING", tone="night", actors={"アズサ": MED(1200, -1, "relaxed", eyes="down")},
      cam=((1.0, 1100, 540), (1.06, 1100, 520)),
      lines=[L("アズサ", "……そう思われても、仕方ありません。", pause=0.4),
             L("アズサ", "でも私は、弟が最後に何を思っていたのかを"), L("アズサ", "知りたかっただけです。")])
    C("s10_k", "BG_HUT_LIVING", tone="night", actors={"ヨシノ": MED(820, 1, "arms_cross")},
      cam=((1.0, 900, 540), (1.04, 900, 530)), lines=[L("ヨシノ", "23時から、あなたはどこにいたの?")])
    C("s10_l", "BG_HUT_LIVING", tone="night", actors={"アズサ": MED(1200, -1, "relaxed")},
      cam=((1.02, 1100, 540), (1.05, 1100, 530)),
      lines=[L("アズサ", "厨房で、割れたお皿を片付けて……"), L("アズサ", "その後は、ずっと管理人室に。")])
    C("s10_m", "BG_HUT_LIVING", tone="night", actors={"タカギ": MED(820, 1, "point")},
      cam=((1.0, 900, 540), (1.03, 900, 540)), lines=[L("タカギ", "証明できる人は?")])
    C("s10_n", "BG_HUT_LIVING", tone="night", actors={"アズサ": MED(1200, -1, "relaxed", eyes="down")},
      cam=((1.05, 1100, 520), (1.1, 1100, 500)), tail=1.8, lines=[L("アズサ", "……いません。")])
    s10o = {n: A(x, 1010, 0.85, f, "relaxed", eyes="down") for n, x, f in
            [("タカギ", 600, 1), ("サエキ", 960, 0), ("ヨシノ", 1320, -1), ("アズサ", 1640, -1)]}
    C("s10_o", "BG_HUT_LIVING", tone="dark", actors=s10o, stage_fx=[fx.fx_coat(drip=False)], fade_out=1.2,
      cam=((1.0, 960, 540), (1.08, 1000, 560)), lead=1.5, tail=1.5, lines=[N("夜は、長かった。")])

    # ---- S11 夜明け(伏線#12 #13) ----------------------------------------------------------
    sae11 = K(K(A(960, 1010, 0.85, 0, "relaxed"), 3.0, walk=True, facing=1), 6.0, x=2200, walk=True)
    yos11 = K(A(-150, 860, 0.62, 1, "relaxed", walk=True), 4.6, x=330, walk=True)
    K(yos11, 4.61, walk=False)
    s11 = {"サエキ": sae11, "タカギ": A(560, 1010, 0.85, 1, "relaxed", eyes="down"), "ヨシノ": yos11}
    C("s11_a", "BG_HUT_LIVING", tone="dawn", actors=s11, time_card="6:00", fade_in=0.8,
      stage_fx=[fx.fx_coat(drip=False), fx_snow_on(yos11)], cam=((1.0, 960, 540), (1.02, 960, 540)), tail=1.6,
      lines=[L("サエキ", "明るくなってきた。"), L("サエキ", "……崖の方、見てくる。"), L("タカギ", "ひとりで大丈夫か?"),
             L("サエキ", "ああ。"), L("サエキ", "部長が、何か落としてるかもしれない。")])
    sae11b = K(A(1150, 630, 0.42, 1, "relaxed", walk=True), 2.0, x=1290, y=605, walk=True)
    K(sae11b, 2.01, walk=False, pose="kneel")
    C("s11_b", "BG_CLIFF_DAWN", ambience="wind", actors={"サエキ": sae11b}, stage_fx=[fx.fx_cairn_phone(present=False)],
      cam=((1.4, 1250, 520), (1.8, 1320, 520)), dur=6.0, drone=True)
    C("s11_c", "BG_HUT_LIVING", tone="dawn", actors={"サエキ": MED(1050, 0, "slump", eyes="wide")},
      stage_fx=[fx.fx_coat(drip=False)], cam=((1.0, 1000, 540), (1.06, 1000, 520)), tail=1.2, lead=0.8,
      lines=[L("サエキ", "……何もなかった。")])

    # ---- S12 視聴者への挑戦 -----------------------------------------------------------------
    sil = {n: A(560 + i * 200, 900, 0.72, 0, tint=0.93) for i, n in enumerate(["クロダ", "タカギ", "サエキ", "ヨシノ", "アズサ"])}
    names = ["クロダ", "タカギ", "サエキ", "ヨシノ", "アズサ"]
    c12 = C("s12_a", "BG_HUT_LIVING", tone="dark", ambience="wind", actors=sil, vignette=0.9, drone=True, tail=12.0,
      post_fx=[fx.fx_silhouette_names(names, [560 + i * 200 for i in range(5)], 300)],
      sfx=[(0.5, "heartbeat", 0.6)],
      lines=[N("材料は、すべて出そろった。", pause=0.6),
             N("誰も外に出ていない夜に", pause=0.1), N("クロダを崖へ歩かせたのは、誰か。", pause=0.6),
             N("そして、その方法は。", pause=0.4)])
    cd = c12.lines[-1].end + 0.8  # ナレーションが終わってから10秒のカウントダウン
    c12.post_fx += [fx.fx_text("一時停止して、考えてみてください。", at=cd - 0.6, size=64, y=170, color=(255, 230, 160)),
                    fx.fx_countdown(cd, 10)]
    c12.sfx += [(cd + i, "tick", 1.0) for i in range(10)]
    c12.dur = cd + 10.5

    # ---- S13 解決編 -----------------------------------------------------------------------
    def yo(name, lines, pose="relaxed", **kw):
        return C(name, "BG_HUT_LIVING", tone="morning", actors={"ヨシノ": MED(900, 1, pose, **kw)},
                 stage_fx=[fx.fx_coat(drip=False)], cam=((1.0, 920, 540), (1.04, 920, 530)), lines=lines)

    yo("s13_a", [L("ヨシノ", "部長は、殺されたんじゃない。", pause=0.5)], "arms_cross")
    C("s13_b", "BG_HUT_LIVING", tone="morning", actors={"タカギ": MED(1100, -1, "relaxed", eyes="wide")},
      cam=((1.0, 1040, 540), (1.02, 1040, 540)), lines=[L("タカギ", "……え?")])
    yo("s13_c", [L("ヨシノ", "部長は、自分の足で歩いていった。"), L("ヨシノ", "窓から出て、崖の方へ。", pause=0.5),
                 L("ヨシノ", "呼ばれたから。", pause=0.6)])
    replay_line("s02_f", 1, hl=(1480, 330, 240), label="伏線#3")
    replay_line("s02_f", 3, hl=(1480, 330, 240), label="伏線#3")
    replay("s08_c", 2.0, BY_NAME["s08_c"].lines[0].end + 0.4, hl=(1260, 560, 160), label="伏線#10")
    yo("s13_d", [L("ヨシノ", "23時15分。私には聞こえた。"), L("ヨシノ", "崖の方からの、人の声みたいな音。", pause=0.3),
                 L("ヨシノ", "窓側の部屋なら、はっきり聞こえたはず。", pause=0.5)])
    yo("s13_e", [L("ヨシノ", "足跡は、部長の分だけだった。"), L("ヨシノ", "でも、それは誰も外に出ていない"),
                 L("ヨシノ", "証拠にはならない。")], "arms_cross")
    replay("s03_b", 0.0, BY_NAME["s03_b"].lines[1].end + 0.4, hl=(1150, 384, 170), label="伏線#5")
    yo("s13_f", [L("ヨシノ", "2時間前なら、誰が崖まで行っても"), L("ヨシノ", "跡は残らない。", pause=0.6)])
    yo("s13_g", [L("ヨシノ", "夕食の後、外に出たのは一人だけ。", pause=0.6)], "arms_cross")
    replay_line("s06_a", 0, hl=(fx.SEATS["サエキ"], 545, 140), label="21:30")
    replay("s07_a", 0.0, 3.0, hl=(942, 640, 150), label="22:15", lines=False)
    yo("s13_g2", [L("ヨシノ", "薪小屋は、玄関のすぐ横。"), L("ヨシノ", "往復しても、1分もかからない。", pause=0.4),
                  L("ヨシノ", "なのに、あなたは45分戻らなかった。", pause=0.6)])
    replay("s07_b", 0.0, 99, hl=None, label="伏線#9")
    replay("s07_c", 0.0, 99, hl=(1120, 384, 150), label="伏線#9")
    yo("s13_g3", [L("ヨシノ", "鍵が固かった?", pause=0.6)], "arms_cross")
    replay("s02_h", BY_NAME["s02_h"].lines[1].start - 0.2, BY_NAME["s02_h"].lines[2].end + 0.4,
           hl=(1000, 384, 170), label="伏線#4")
    yo("s13_h", [L("ヨシノ", "あの小屋に、鍵なんてかかっていない。", pause=0.6),
                 L("ヨシノ", "上着がずぶ濡れになるほど"), L("ヨシノ", "あなたは、どこにいたの?", pause=0.6)], "point")
    replay("s07_e", 0.8, BY_NAME["s07_e"].lines[1].end + 0.3, hl=(942, 420, 150), label="伏線#8")
    yo("s13_h2", [L("ヨシノ", "……サエキ。", pause=0.8)], "point")
    C("s13_i", "BG_HUT_LIVING", tone="morning", actors={"タカギ": MED(1100, -1, "shout", eyes="wide")}, shake=[(0.1, 0.4, 5)],
      cam=((1.0, 1040, 540), (1.03, 1040, 540)),
      lines=[L("タカギ", "待てよ、", emotion="shout"), L("タカギ", "サエキは23時、俺たちとトランプしてただろ!", emotion="shout")])
    yo("s13_j", [L("ヨシノ", "だから、声は機械が流した。"), L("ヨシノ", "タイマーで。", pause=0.5)])
    replay("s05_a", 0.0, 4.0, hl=(fx.SEATS["サエキ"] - 50, 834, 110), label="伏線#7", lines=False)
    yo("s13_k", [L("ヨシノ", "あの夜、ここになかったスマホは"), L("ヨシノ", "一台だけ。", pause=0.6),
                 L("ヨシノ", "それに、あなたは言った。", pause=0.4)])
    replay("s09_e", 0.0, 99, hl=(1120, 384, 170), label="伏線#11")
    yo("s13_l", [L("ヨシノ", "私は「誰かに呼ばれたみたい」と"), L("ヨシノ", "言っただけ。", pause=0.4),
                 L("ヨシノ", "誰も「声」とも、「ミナト」とも"), L("ヨシノ", "言っていない。", pause=0.6)], "arms_cross")
    yo("s13_m", [L("ヨシノ", "部長を崖側の部屋に入れたのも、あなた。")])
    replay("s02_c", 0.0, 99, hl=(1120, 384, 170), label="伏線#2")
    yo("s13_n", [L("ヨシノ", "飲まないあなたが"), L("ヨシノ", "部長に飲ませ続けたのも。")])
    replay("s04_c", 0.0, 99, hl=(930, 620, 150), label="伏線#6")
    yo("s13_o", [L("ヨシノ", "今朝、あなたは何を探しに行ったの?", pause=0.6)], "arms_cross")
    yos13 = K(MED(900, 1, "relaxed"), 1.0, pose="phone", props=["bag_phone"])
    C("s13_p", "BG_HUT_LIVING", tone="morning", actors={"ヨシノ": yos13}, stage_fx=[fx.fx_coat(drip=False)],
      cam=((1.0, 920, 540), (1.08, 920, 500)),
      lines=[L("ヨシノ", "夜明け前に", pause=0.1), L("ヨシノ", "崖の石積みの中で見つけた。", pause=0.5)], lead=1.2)
    replay("s11_a", 3.6, 8.0, hl=(330, 600, 120), label="伏線#12", lines=False)
    C("s13_q", "BG_HUT_LIVING", tone="dark", post_fx=[fx.fx_recorder(0.0)], ambience=None, lead=2.0, tail=2.5,
      sfx=[(0.6, "tick", 0.6)],
      lines=[L("ミナト(録音)", "部長……みんな……", color=(255, 190, 190), pause=0.8),
             L("ミナト(録音)", "まだ……生きてます……", color=(255, 190, 190), pause=0.8),
             L("ミナト(録音)", "置いていかないで……", color=(255, 190, 190), pause=0.4)])
    tk13 = K(MED(1000, 0, "relaxed", eyes="wide"), 1.0, pose="kneel", eyes="closed")
    C("s13_r", "BG_HUT_LIVING", tone="morning", actors={"タカギ": tk13}, sfx=[(1.0, "thud", 0.6)],
      cam=((1.0, 1000, 540), (1.06, 1000, 580)), dur=3.2)

    # ---- S14 動機 ---------------------------------------------------------------------------
    def sa(name, lines, pose="slump", **kw):
        return C(name, "BG_HUT_LIVING", tone="morning", actors={"サエキ": MED(1080, -1, pose, eyes="down", **kw)},
                 stage_fx=[fx.fx_coat(drip=False)], cam=((1.0, 1040, 540), (1.05, 1040, 520)), lines=lines)

    sa("s14_a", [L("サエキ", "……今年の春、ミナトの遺品が見つかった。", pause=0.4),
                 L("サエキ", "名簿の緊急連絡先が俺だったから"), L("サエキ", "俺のところに届いた。", pause=0.4),
                 L("サエキ", "中に、レコーダーが入ってた。", pause=0.6)])
    fb = {"ミナト": A(560, 1000, 0.75, 1, "slump", rotate=82, eyes="closed")}
    for n, x in [("クロダ", 1000), ("サエキ", 1150), ("ヨシノ", 1300), ("タカギ", 1450)]:
        tr = A(x, 990, 0.7, 1, "relaxed", walk=True)
        K(tr, 16, x=x + 900, scale=0.55, y=960, walk=True)
        fb[n] = tr
    C("s14_b", "BG_FLASHBACK_RIDGE", tone="sepia", memory=True, ambience="wind", snow=SNOW_OUT, actors=fb,
      sfx=[(0, "whoosh", 0.5)], cam=((1.0, 900, 560), (1.1, 760, 600)), drone=True,
      lines=[L("サエキ", "あの日、部長は「もう息がない」と言った。", pause=0.4),
             L("サエキ", "俺たちはそれを信じて、下りた。", pause=0.6),
             L("サエキ", "ミナトは、俺たちの背中を見ながら", pause=0.1), L("サエキ", "ずっと呼んでたんだ。", pause=1.0)])
    C("s14_c", "BG_FLASHBACK_RIDGE", tone="sepia", memory=True, ambience="wind", snow=SNOW_OUT,
      actors={"ミナト": A(900, 960, 1.2, 1, "slump", rotate=82, eyes="closed")},
      cam=((1.1, 900, 600), (1.3, 900, 640)), dur=3.0)
    yo("s14_d", [L("ヨシノ", "……どうして、警察に言わなかったの。")], "arms_cross", eyes="down")
    sa("s14_e", [L("サエキ", "言ったら、部長は何て言うと思う?", pause=0.4),
                 L("サエキ", "「吹雪だった。正しい判断だった」。", pause=0.6),
                 L("サエキ", "昨日の夜も、そう言ってただろ。", pause=0.6)], "relaxed")
    C("s14_f", "BG_HUT_LIVING", tone="morning", actors={"ヨシノ": MED(900, 1, "arms_cross", eyes="closed")},
      cam=((1.03, 920, 530), (1.07, 920, 520)), dur=2.2)
    sa("s14_g", [L("サエキ", "俺は、あいつを殺していない。", pause=0.5), L("サエキ", "声を流しただけだ。", pause=0.4),
                 L("サエキ", "窓を開けたのも、歩いていったのも"), L("サエキ", "あいつ自身だ。", pause=0.8)], "stand")
    sae14 = K(MED(1080, -1, "stand", eyes="down"), 1.5, facing=1)
    C("s14_h", "BG_HUT_LIVING", tone="morning", actors={"サエキ": sae14}, stage_fx=[fx.fx_coat(drip=False)],
      cam=((1.0, 1100, 540), (1.12, 1300, 460)), tail=2.4,
      lines=[L("サエキ", "……7年前、俺たちが", pause=0.1), L("サエキ", "ミナトを置いて歩いていったみたいに。", emotion="sad")])

    # ---- S15 エピローグ(伏線#1 の回収) ------------------------------------------------------
    ep = {"救助隊員": K(A(900, 1000, 0.8, -1, "relaxed", walk=True), 7, x=200, walk=True),
          "サエキ": K(A(1040, 1000, 0.8, -1, "relaxed", walk=True), 7, x=340, walk=True),
          "アズサ": A(1450, 1000, 0.8, -1, "relaxed")}
    C("s15_a", "BG_HUT_EXT_MORNING", ambience="wind", actors=ep, fade_in=1.0, cam=((1.0, 960, 540), (1.04, 900, 560)),
      lines=[N("昼前、救助隊が到着した。", pause=1.0)], tail=1.0)
    C("s15_b", "BG_HUT_EXT_MORNING", ambience="wind", actors={"アズサ": MED(1200, -1)},
      cam=((1.0, 1100, 540), (1.03, 1100, 540)), lines=[L("アズサ", "サエキさん。", pause=0.6)])
    C("s15_c", "BG_HUT_EXT_MORNING", ambience="wind", actors={"サエキ": K(MED(700, -1, "relaxed"), 0.6, facing=1)},
      cam=((1.0, 760, 540), (1.02, 760, 540)), dur=2.0)
    C("s15_d", "BG_HUT_EXT_MORNING", ambience="wind", actors={"アズサ": MED(1200, -1, eyes="down")},
      cam=((1.0, 1100, 540), (1.06, 1100, 520)),
      lines=[L("アズサ", "遺品を、緊急連絡先のあなたに送るよう"), L("アズサ", "警察に頼んだのは……", pause=0.5),
             L("アズサ", "私です。", pause=0.8)])
    C("s15_e", "BG_HUT_EXT_MORNING", ambience="wind", actors={"サエキ": MED(760, 1, "stand", eyes="wide")},
      cam=((1.05, 760, 500), (1.12, 760, 470)), dur=2.4, sfx=[(0.3, "heartbeat", 0.7)])
    az15 = K(MED(1200, -1, eyes="down"), 4.5, pose="bow")
    C("s15_f", "BG_HUT_EXT_MORNING", ambience="wind", actors={"アズサ": az15},
      cam=((1.02, 1100, 540), (1.08, 1100, 540)), tail=1.6,
      lines=[L("アズサ", "私も、あの録音を聞きました。", pause=0.6), L("アズサ", "私には……", pause=0.4),
             L("アズサ", "何もできなかったから。", pause=0.6)])
    replay("s01_f", 0.0, BY_NAME["s01_f"].lines[0].end + 0.5, hl=(1022, 340, 200), label="伏線#1")
    C("s15_g", "BG_HUT_ENTRANCE", stage_fx=[fx.fx_blackboard], cam=((1.4, 1022, 400), (1.6, 1022, 380)),
      lines=[N("予約の名前は「山岳部OB会」。", pause=0.4), N("それでも彼女は、最初から", pause=0.1),
             N("彼を知っていた。", pause=0.8)], ambience="room", drone=True)

    def fx_two_trails(draw, t, cut):
        from src.stickman.props import draw_footprints, footprint_path
        a = footprint_path((700, 1100), (160, 900), 16, 1.1, 0.6)
        b = footprint_path((1000, 1100), (1500, 930), 16, 1.1, 0.6)
        draw_footprints(draw, a, 2, color=(96, 112, 150), size=1.4)
        draw_footprints(draw, b, 2, color=(96, 112, 150), size=1.4)
    C("s15_h", "BG_HUT_EXT_MORNING", ambience="wind", stage_fx=[fx_two_trails], fade_out=2.0, tail=3.0, lead=1.4,
      cam=((1.0, 960, 560), (1.08, 960, 600)), drone=True, lines=[N("本当の裏切り者は、誰だったのか。", pause=0.5)])

    # ---- S16 エンドカード -------------------------------------------------------------------
    C("s16_a", "BLACK", ambience=None, fade_in=0.8, fade_out=1.0, dur=9.0,
      post_fx=[fx.fx_text("あなたは、いくつの伏線に", at=0.6, size=76, y=420),
               fx.fx_text("気づけましたか?", at=0.6, size=76, y=530),
               fx.fx_text("気づいた伏線を、コメントで教えてください。", at=3.0, size=48, y=700, color=(255, 220, 150))])
    return CUTS


def main():
    if "--no-voice" in sys.argv:
        render.VOICE = False
    cuts = build()
    total = sum(c.dur for c in cuts)
    print(f"カット数 {len(cuts)} / 合計 {total / 60:.1f} 分")
    if "--preview" in sys.argv:
        for c in cuts:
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
    out = concat(mp4s, OUT / "shiroi_koe_ep01.mp4")
    print("done ->", out)


if __name__ == "__main__":
    main()
