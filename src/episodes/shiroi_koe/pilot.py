"""パイロット: S00(フック)と S02(部屋割り・案内)だけを試しに書き出す。

使い方(リポジトリのルートで):
    python3 -m src.episodes.shiroi_koe.pilot            # 動画を書き出す
    python3 -m src.episodes.shiroi_koe.pilot --preview  # 各カットの静止画だけ書き出す
    python3 -m src.episodes.shiroi_koe.pilot --only=s00_a,s00_b  # 指定カットだけ作り直して結合
出力: assets/output/shiroi_koe/pilot/
"""
from __future__ import annotations

import sys
from pathlib import Path

from src.stickman.props import draw_footprints, footprint_path
from src.stickman.render import Cut, Line, concat, render_cut
from src.stickman.text import draw_center_text

from .cast import CAST

OUT = Path(__file__).resolve().parents[3] / "assets" / "output" / "shiroi_koe" / "pilot"

# 窓の下(手前左)から崖の縁(奥)へ続く足跡。崖の縁は y≈653(BG_CLIFF_NIGHT 実測)。
STEPS = footprint_path((640, 1110), (1040, 668), 22, 1.25, 0.45)


def fx_footprints(progress_from=0.0, progress_to=1.0, dur=1.0):
    def f(draw, t, cut):
        p = progress_from + (progress_to - progress_from) * min(1, t / dur)
        draw_footprints(draw, STEPS, 2, progress=p, color=(52, 60, 88), size=1.5)
    return f


def fx_title(text, start):
    def f(img, draw, t, cut):
        if t >= start:
            draw_center_text(draw, text, size=170, spacing=40)
    return f




def N(text, **kw):
    return Line(None, text, **kw)


def M(name, x, y, scale=1.0, facing=0, pose="stand", **kw):
    """キャラの初期キーフレームを作る短縮形。"""
    d = dict(x=x, y=y, scale=scale, facing=facing, pose=pose, mouth_open=0.0, head_tilt=0.0, tint=0.0)
    d.update(kw)
    return [(0, d)]


MED = dict(scale=1.6, y=1150)   # 寄りの構図(胸から上)
WIDE = dict(scale=0.85, y=1010)


def build():
    cuts: list[Cut] = []

    # ---- S00 フック ------------------------------------------------------
    cuts.append(Cut(
        "s00_a", "BG_CLIFF_NIGHT", ambience="wind", fade_in=1.5, lead=1.6,
        snow=dict(count=320, speed=1.3, wind=-220),
        cam=((1.08, 800, 760), (1.2, 920, 700)),
        stage_fx=[fx_footprints(0.15, 0.85, 5.5)],
        lines=[N("足跡は、一人分だった。", pause=0.5), N("窓の下から、まっすぐ崖へ。", pause=0.4)],
    ))
    cuts.append(Cut(
        "s00_b", "BG_CLIFF_NIGHT", ambience="wind", lead=0.8, tail=2.2,
        snow=dict(count=320, speed=1.3, wind=-220),
        cam=((1.7, 1030, 700), (1.85, 1040, 680)),
        stage_fx=[fx_footprints(1.0, 1.0)],
        lines=[N("そして、ここで途切れていた。")],
        sfx=[(3.4, "ghost", 1.0)], drone=True,
    ))
    five = {}
    for i, name in enumerate(["クロダ", "タカギ", "サエキ", "ヨシノ", "アズサ"]):
        five[name] = M(name, 560 + i * 200, 900, 0.72, 0, tint=0.93)
    cuts.append(Cut(
        "s00_c", "BG_HUT_LIVING", tone="dark", ambience="wind", lead=0.6,
        actors=five, cam=((1.0, 960, 540), (1.06, 960, 560)), vignette=0.9,
        lines=[N("その夜、小屋にいたのは5人。", pause=0.5), N("誰も、外には出ていない。", pause=0.6)],
        drone=True,
    ))
    cuts.append(Cut(
        "s00_d", "BLACK", ambience="wind", lead=0.8, tail=4.0, fade_out=1.0,
        lines=[N("この中に、彼を歩かせた人間がいる。", pause=0.2)],
        post_fx=[fx_title("白い声", 4.0)],
        sfx=[(4.0, "boom", 1.0)],
    ))

    # ---- S02 部屋割り・案内 ----------------------------------------------
    wide_cast = {
        "クロダ": M("クロダ", 520, WIDE["y"], WIDE["scale"], 1),
        "タカギ": M("タカギ", 760, WIDE["y"] + 10, WIDE["scale"], 1),
        "ヨシノ": M("ヨシノ", 1000, WIDE["y"] + 5, WIDE["scale"], 1, pose="arms_cross"),
        "サエキ": M("サエキ", 1340, WIDE["y"], WIDE["scale"], -1, pose="relaxed"),
    }
    cuts.append(Cut(
        "s02_a", "BG_HUT_LIVING", fade_in=0.5, actors=wide_cast,
        cam=((1.0, 960, 540), (1.05, 1000, 560)),
        lines=[Line("サエキ", "部屋は二階に三つ、一階に一つ。"), Line("サエキ", "部長は一階の奥。窓側だ。")],
    ))
    cuts.append(Cut(
        "s02_b", "BG_HUT_LIVING", actors={"クロダ": M("クロダ", 820, **MED, facing=1, pose="shrug")},
        cam=((1.0, 960, 540), (1.03, 930, 540)),
        lines=[Line("クロダ", "また俺が窓側か。")],
    ))
    cuts.append(Cut(
        "s02_c", "BG_HUT_LIVING", actors={"サエキ": M("サエキ", 1120, **MED, facing=-1, pose="relaxed")},
        cam=((1.02, 980, 540), (1.07, 1010, 530)),
        lines=[Line("サエキ", "部長は昔から窓側だろ。", pause=0.3), Line("サエキ", "合宿のときも、いつも窓際で寝てた。")],
    ))
    tk = M("タカギ", 700, **MED, facing=1, pose="point")
    tk.append((1.2, {"pose": "shrug"}))
    cuts.append(Cut(
        "s02_d", "BG_HUT_LIVING",
        actors={"タカギ": tk, "クロダ": M("クロダ", 1350, **MED, facing=-1, pose="arms_cross", eyes="closed")},
        cam=((1.0, 960, 540), (1.02, 960, 540)), shake=[(0.3, 0.8, 6)],
        lines=[Line("タカギ", "そうそう!いびきがうるさいから", emotion="shout"), Line("タカギ", "隔離されてたんだよな!"),
               Line("クロダ", "うるさい。")],
    ))
    cuts.append(Cut(
        "s02_e", "BG_HUT_LIVING", actors={"ヨシノ": M("ヨシノ", 960, **MED, facing=0, pose="arms_cross", eyes="down")},
        cam=((1.0, 960, 520), (1.08, 960, 480)), dur=2.2,
    ))
    az = M("アズサ", 1000, **MED, facing=-1, pose="relaxed")
    cuts.append(Cut(
        "s02_f", "BG_HUT_LIVING", actors={"アズサ": az}, cam=((1.0, 960, 540), (1.05, 940, 540)),
        lines=[Line("アズサ", "いくつか、お伝えしておきますね。", pause=0.35),
               Line("アズサ", "夜は、崖の方から風が吹き上げてきます。", pause=0.3),
               Line("アズサ", "なので、一階の窓側のお部屋は"),
               Line("アズサ", "外の音がよく聞こえるんです。")],
    ))
    cuts.append(Cut(
        "s02_g", "BG_HUT_LIVING", actors={"タカギ": M("タカギ", 900, **MED, facing=1, pose="hands_up", eyes="wide")},
        cam=((1.04, 940, 540), (1.04, 940, 540)),
        lines=[Line("タカギ", "ちょっと、怖い話やめてくださいよ。")],
    ))
    cuts.append(Cut(
        "s02_h", "BG_HUT_LIVING", actors={"アズサ": M("アズサ", 1000, **MED, facing=-1, pose="relaxed", eyes="down")},
        cam=((1.0, 960, 540), (1.04, 980, 540)),
        lines=[Line("アズサ", "それから、申し訳ないんですが……", pause=0.35),
               Line("アズサ", "給湯器が壊れていて"), Line("アズサ", "今夜はお風呂が使えません。")],
    ))
    tk2 = M("タカギ", 960, **MED, facing=0, pose="shout", eyes="wide")
    tk2.append((0.8, {"pose": "hands_up"}))
    cuts.append(Cut(
        "s02_i", "BG_HUT_LIVING", actors={"タカギ": tk2}, shake=[(0.2, 0.9, 10)],
        cam=((1.0, 960, 540), (1.1, 960, 500)),
        lines=[Line("タカギ", "マジかよ!", emotion="shout"), Line("タカギ", "雪山で風呂なしって、修行じゃん!", emotion="shout")],
    ))
    azb = M("アズサ", 1000, **MED, facing=-1, pose="relaxed")
    azb.append((0.4, {"pose": "bow"}))
    azb.append((1.6, {"pose": "relaxed"}))
    cuts.append(Cut(
        "s02_j", "BG_HUT_LIVING", actors={"アズサ": azb}, fade_out=0.6,
        cam=((1.0, 960, 540), (1.03, 960, 540)),
        lines=[Line("アズサ", "すみません。", pause=0.3), Line("アズサ", "明日には業者さんが来る予定です。")],
    ))
    return cuts


def main():
    cuts = build()
    if "--preview" in sys.argv:
        for c in cuts:
            c.layout()
            render_cut(c, CAST, OUT / "preview", preview_frames=[c.dur * 0.6])
        print("preview ->", OUT / "preview")
        return
    only = [a.split("=", 1)[1].split(",") for a in sys.argv if a.startswith("--only=")]
    only = only[0] if only else None
    mp4s = []
    for c in cuts:
        path = OUT / "cuts" / f"{c.name}.mp4"
        if only and c.name not in only and path.exists():
            mp4s.append(path)  # 指定外のカットは既存の書き出しを使い回す
        else:
            mp4s.append(render_cut(c, CAST, OUT / "cuts"))
    out = concat(mp4s, OUT / "shiroi_koe_pilot.mp4")
    print("done ->", out)


if __name__ == "__main__":
    main()
