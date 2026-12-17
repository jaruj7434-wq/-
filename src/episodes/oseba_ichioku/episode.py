"""「命札」ゲーム1「押せば、3億。」前編のカット定義(prompts/oseba_ichioku/script.md v7 の前編に対応)。

POV(画面=主人公カイトの目)。カイトの体は描かず、手(紺の袖)だけを描く。
使い方(リポジトリのルートで):
    python3 -m src.episodes.oseba_ichioku.episode --no-voice              # 前編(声なし)
    python3 -m src.episodes.oseba_ichioku.episode --no-voice --preview    # 静止画
    python3 -m src.episodes.oseba_ichioku.episode --3d --no-voice         # 3D 版(shots3d.py を参照)
出力: assets/output/oseba_ichioku/part1/
"""
from __future__ import annotations

import sys
from pathlib import Path

from src.stickman import render
from src.stickman.render import Cut, Line, concat, render_cut
from src.episodes.shiroi_koe.fx import fx_text

from . import bgs  # noqa: F401  仮背景を登録する
from . import fx
from .cast import CAST, h
from .fx import Board

ROOT = Path(__file__).resolve().parents[3]
OUT = ROOT / "assets" / "output" / "oseba_ichioku" / "part1"
CUTS: list[Cut] = []
LOBBY, BOOTH, LINE, RULE = "BG_LOBBY", "BG_BOOTH_IN", "BG_LINE", "BG_RULE2"
ALL = ["ゴトウ", "ハルキ", "レイカ", "ジン", "ユキ", "サワダ", "マコ"]
SPOT = {"ゴトウ": 230, "ハルキ": 480, "レイカ": 730, "ジン": 960, "ユキ": 1190, "サワダ": 1440, "マコ": 1690}
ORDER0 = ["レイカ", "ジン", "カイト", "マコ", "サワダ", "ゴトウ", "ハルキ", "ユキ"]
ORDER = ["レイカ", "ジン", "カイト", "サワダ", "ゴトウ", "ハルキ", "マコ", "ユキ"]
MONO = (200, 228, 255)


def C(name, bg, **kw) -> Cut:
    kw.setdefault("ambience", "school")
    c = Cut(name, bg, **kw)
    c.layout()
    CUTS.append(c)
    return c


def P(name, x, y, sc, facing=0, pose="relaxed", **kw):
    d = dict(x=x, y=y, scale=sc * h(name), facing=facing, pose=pose, mouth_open=0.0, head_tilt=0.0, tint=0.0, rotate=0.0)
    d.update(kw)
    return [(0, d)]


def K(track, t, **kw):
    track.append((t, kw))
    return track


def L(spk, text, **kw):
    return Line(spk, text, **kw)


def M(text, **kw):
    return Line("カイト(心)", text, color=MONO, **kw)


def V(text, **kw):
    return Line("声", text, color=(230, 220, 200), **kw)


def lobby(name, lines, who=ALL, hands="rest", poses=None, eyes=None, board=None, wall=None, extra=(), post=(), **kw):
    """ロビーの引き(POV)。"""
    poses, eyes = poses or {}, eyes or {}
    actors = {n: P(n, SPOT[n], 1000, 0.8, 0, poses.get(n, "relaxed"), eyes=eyes.get(n, "normal")) for n in who}
    st = []
    if board is not None:
        st.append(fx.fx_wall_board(board))
    if wall:
        st.append(fx.fx_wall_text(wall))
    st += list(extra)
    kw.setdefault("cam", ((1.0, 960, 560), (1.03, 960, 570)))
    pf = ([fx.fx_hands(hands)] if hands != "none" else []) + list(post)
    return C(name, LOBBY, actors=actors, stage_fx=st, post_fx=pf, lines=lines, **kw)


def close(name, who, lines, pose="relaxed", eyes="normal", x=960, bg=LOBBY, cap=None, track=None, **kw):
    """1人がこちら(カイト)を見て話す寄り。"""
    tr = track or P(who, x, 1150, 1.6, 0, pose, eyes=eyes)
    kw.setdefault("cam", ((1.0, x, 540), (1.04, x, 520)))
    post = list(kw.pop("post_fx", []))
    if cap:
        post.append(fx.fx_caption(*cap))
    return C(name, bg, actors={who: tr}, stage_fx=kw.pop("stage_fx", []), post_fx=post, lines=lines, **kw)


def ins(name, f, lines=(), **kw):
    kw.setdefault("ambience", None)
    return C(name, "BLACK", post_fx=[f] + list(kw.pop("post_fx", [])), lines=list(lines), **kw)


def booth(name, lines, hands="rest", lit=None, red=None, black=None, timer=True, **kw):
    pf = [fx.fx_hands(**hands) if isinstance(hands, dict) else fx.fx_hands(hands)]
    if timer:
        pf.append(fx.fx_timer(30, rate=kw.pop("timer_rate", 1.0)))
    kw.setdefault("cam", ((1.0, 960, 560), (1.04, 960, 580)))
    return C(name, BOOTH, stage_fx=[fx.fx_buttons(lit, red, black)], post_fx=pf + list(kw.pop("post_fx", [])),
             lines=lines, ambience=kw.pop("ambience", None), **kw)


def title_card(name, text, sub=None, dur=2.4):
    pf = [fx_text(text, size=120, y=480)]
    if sub:
        pf.append(fx_text(sub, at=0.6, size=56, y=620, color=(240, 200, 110)))
    return C(name, "BLACK", ambience=None, dur=dur, post_fx=pf, sfx=[(0.1, "tick", 0.8)])


# =============================================================================
def build():
    CUTS.clear()
    b = Board()

    # ---- A00 フック ----------------------------------------------------------------------
    booth("a00_a", [M("赤を押せば、3億円。", pause=0.4), M("黒を押せば……誰かの賞金を、まるごと奪える。", pause=0.5)],
          hands=dict(pose="rest", to="hover_black", at=2.6, dur=1.2), lit=0.0, timer=False, lead=1.0,
          sfx=[(0.3, "heartbeat", 0.6)], drone=True, cam=((1.15, 960, 640), (1.0, 960, 560)))
    booth("a00_b", [M("光っている。", pause=0.3), M("……今なら、奪える。", pause=0.8)], hands="hover_black", lit=0.0, timer=False,
          drone=True, cam=((1.0, 1100, 620), (1.25, 1180, 660)), sfx=[(0.2, "heartbeat", 0.8), (1.0, "heartbeat", 0.8)])
    C("a00_c", "BLACK", ambience=None, dur=4.0, fade_in=0.3,
      post_fx=[fx_text("命札", size=90, y=330, color=(240, 200, 110)), fx_text("押せば、3億。", at=0.5, size=150, y=520),
               fx_text("ゲーム1 【前編】", at=1.2, size=60, y=700, color=(220, 220, 230))],
      sfx=[(0.0, "boom", 0.9)])

    # ---- A01 目覚め ------------------------------------------------------------------------
    sleep = {n: "closed" for n in ALL}
    lobby("a01_a", [M("……どこだ、ここ。", pause=0.6)], poses={n: "slump" for n in ALL}, eyes=sleep, wall=["……"],
          post=[fx.fx_hands("rest")], cam=((1.2, 960, 640), (1.0, 960, 560)), lead=1.2,
          extra=(), sfx=[(0.2, "heartbeat", 0.5)])
    CUTS[-1].post_fx.insert(0, __import__("src.episodes.oni_wa_kono_naka.fx", fromlist=["fx_blink"]).fx_blink(0.0, 1.0))
    lobby("a01_b", [M("首に、木の札。「命札」と書いてある。", pause=0.4)], who=[], hands="card", wall=["……"],
          post=[fx.fx_tag("命札", 960, 700, at=0.3, color=(230, 200, 140), size=90)], cam=((1.1, 960, 620), (1.15, 960, 640)))
    lobby("a01_c", [M("ポケットに、くしゃくしゃのレシート。", pause=0.3), M("借金、八百万。", pause=0.4),
                    M("最後に覚えてるのは、あの招待状だ。", pause=0.2), M("「勝てば、人生をやり直せます」。", pause=0.6)],
          who=[], hands="receipt", wall=["……"], cam=((1.2, 960, 700), (1.25, 960, 720)))

    # ---- A02 8人 -------------------------------------------------------------------------
    close("a02_a", "ゴトウ", [L("ゴトウ", "おい! 誰だ、ここに連れてきたのは!", emotion="shout", pause=0.4)], pose="shout",
          cap=("ゴトウ", "元ギャンブラー"), shake=[(0.3, 0.9, 8)])
    close("a02_b", "ハルキ", [L("ハルキ", "うわ、スマホない! 配信できないじゃん!", pause=0.2),
                             L("ハルキ", "どうもー、ハルキでーす! ……って誰も見てねーか。", pause=0.4)], pose="hands_up", cap=("ハルキ", "配信者"))
    close("a02_c", "レイカ", [L("レイカ", "騒いでも、出口は開かないわ。", pause=0.4)], pose="arms_cross", cap=("レイカ", "元弁護士"))
    close("a02_d", "ジン", [L("ジン", "ほっほ。若いのは元気だねえ。", pause=0.4)], pose="shrug", cap=("ジン", "元手品師"))
    close("a02_e", "ユキ", [L("ユキ", "みなさん、ケガはありませんか? 私、看護師です。", pause=0.4)], pose="relaxed", cap=("ユキ", "看護師"))
    close("a02_f", "サワダ", [L("サワダ", "あの……私、会社に行かないと……", pause=0.2), L("サワダ", "娘の運動会が……。", pause=0.4)],
          pose="slump", eyes="sad", cap=("サワダ", "会社員"))
    close("a02_g", "マコ", [L("マコ", "こわい……ここ、どこなんですか……。", emotion="sad", pause=0.4)], pose="hands_up", eyes="sad",
          cap=("マコ", "???"))
    lobby("a02_h", [M("8人。全員、知らない顔だ。", pause=0.5)], wall=["……"], cam=((1.0, 960, 560), (1.05, 960, 580)))

    # ---- A03 声 ---------------------------------------------------------------------------
    lobby("a03_a", [V("みなさま、ようこそ。ホテル・ラストベットへ。", pause=0.3),
                    V("ここにお集まりの8名は、全員、返せない借金を抱えています。", pause=0.5)],
          wall=["HOTEL LAST BET"], cam=((1.0, 960, 400), (1.3, 960, 300)), sfx=[(0.2, "tick", 0.7)])
    lobby("a03_b", [V("首の命札は、みなさまの命そのものです。", pause=0.2), V("命札が燃えた方は、脱落となります。", pause=0.4)],
          wall=["命札 = 命"])
    close("a03_c", "ゴトウ", [L("ゴトウ", "脱落ってなんだよ。帰れるってことか?", pause=0.4)], pose="point")
    gt = P("ゴトウ", 960, 1000, 1.0, 0, "relaxed", eyes="wide")
    K(gt, 1.6, y=1040)
    K(gt, 2.2, y=1000, pose="hands_up")
    C("a03_d", LOBBY, actors={"ゴトウ": gt}, stage_fx=[fx.fx_trap(960, at=0.4, sink=1.6, w=150), fx.fx_wall_text(["……"])],
      post_fx=[fx.fx_hands("rest")], cam=((1.2, 960, 760), (1.2, 960, 760)), lead=0.6,
      lines=[V("いいえ。", pause=1.6)], sfx=[(1.6, "thud", 1.0), (2.2, "thud", 0.6)], shake=[(1.6, 2.2, 10)])
    lobby("a03_e", [L("マコ", "きゃああっ!", emotion="shout", pause=0.2), M("床の下は……真っ暗だった。", pause=0.6)],
          poses={n: "hands_up" for n in ALL}, eyes={n: "wide" for n in ALL}, wall=["……"], drone=True, shake=[(0.0, 0.6, 8)])

    # ---- A04 ルール ----------------------------------------------------------------------------
    lobby("a04_0", [V("第1ゲーム。「押せば、3億」。", pause=0.6)], wall=["第1ゲーム", "押せば、3億"], cam=((1.0, 960, 400), (1.4, 960, 260)),
          sfx=[(0.2, "boom", 0.6)])
    R = RULE
    C("a04_1", R, ambience=None, post_fx=[fx.rule_header("自分の文字は、自分しか知らない。", 1), fx.fx_rule_letters], lead=0.4,
      lines=[V("これから封筒をお配りします。", pause=0.1), V("中のカードに、AからHまでの文字がひとつ。", pause=0.2),
             V("それが、みなさまの文字です。他の方の文字は、分かりません。", pause=0.8)])
    C("a04_2", R, ambience=None, post_fx=[fx.rule_header("8ターン。1人ずつ順番にブースへ。", 2), fx.fx_rule_booth], lead=0.4,
      lines=[V("ゲームは8ターン。", pause=0.1), V("毎ターン、順番に1人ずつ、このブースに入っていただきます。", pause=0.2),
             V("1人30秒です。", pause=0.8)], sfx=[(0.7 * k, "door", 0.25) for k in range(1, 8)])
    C("a04_3", R, ambience=None, post_fx=[fx.rule_header("赤「取る」:1人だけなら、賞金を受け取る。", 3), fx.fx_rule_red], lead=0.4,
      lines=[V("赤いボタンは、「取る」。毎ターンの賞金は、3億円です。", pause=0.2),
             V("そのターンに赤を押したのが1人だけなら、その方が賞金を受け取ります。", pause=0.2),
             V("2人以上が赤を押したら、賞金は、消えます。", pause=0.8)], sfx=[(0.8, "tick", 0.7)])
    C("a04_3b", R, ambience=None, post_fx=[fx.rule_header("誰も押さなければ、賞金は次へ繰り越し。", 4), fx.fx_rule_carry], lead=0.4,
      lines=[V("誰も赤を押さなかった場合。どなたも受け取れません。罰も、ありません。", pause=0.2),
             V("その賞金は、次のターンに繰り越されます。", pause=0.3),
             V("3億が、6億に。6億が、9億に。", pause=1.0)], sfx=[(4.0, "clink", 0.6), (5.0, "clink", 0.7), (6.0, "clink", 0.8)])
    C("a04_4", R, ambience=None, post_fx=[fx.rule_header("黒「奪う」:赤の人の賞金を、まるごと横取り。", 5), fx.fx_rule_black], lead=0.4,
      lines=[V("黒いボタンは、「奪う」。", pause=0.2), V("そのターンに赤を押した方がいれば、その賞金を、まるごと横取りできます。", pause=0.2),
             V("黒が押せるのは、ゲーム中、お1人1回までです。", pause=0.8)], sfx=[(1.0, "whoosh", 0.6)])
    C("a04_5", R, ambience=None, post_fx=[fx.rule_header("赤がいないのに黒を押せば、命札が燃える。", 6), fx.fx_rule_death], lead=0.4,
      lines=[V("ただし。", pause=0.3), V("そのターンに赤を押した方が1人もいなかった場合。", pause=0.1),
             V("黒を押した方の命札は、燃えます。", pause=0.4),
             V("黒を2人以上が押した場合、横取りは失敗。賞金は、赤を押した方のものです。", pause=0.6),
             M("奪えば大金。でも、外せば……死ぬ。", pause=0.8)], sfx=[(2.2, "thud", 0.9)], drone=True)
    C("a04_6", R, ambience=None, post_fx=[fx.rule_header("8ターン後、3億円に満たない者は、命札が燃える。", 7), fx.fx_rule_bell], lead=0.4,
      lines=[V("8ターンが終わったとき。", pause=0.2), V("賞金が3億円に満たない方は、命札が燃えます。", pause=0.3),
             V("8ターン目が終わって残った賞金は、消えます。", pause=0.8),
             M("賞金は全部で24億。8人で割れば、ちょうど3億ずつ。", pause=0.3),
             M("1円でも消えたら……誰かが、死ぬ。", pause=1.0)],
      sfx=[(1.2, "clink", 0.8), (2.0, "thud", 0.9)])
    C("a04_7", R, ambience=None, post_fx=[fx.rule_header("賞金は、譲ることができる。", 8), fx.fx_rule_give], lead=0.4,
      lines=[V("終わりのベルの前に、賞金を他の方へお譲りいただくことも、できます。", pause=0.8)])
    C("a04_8", R, ambience=None, post_fx=[fx.rule_header("結果は、ボードに。名前は出ない。", 9), fx.fx_rule_board], lead=0.4,
      lines=[V("結果は、このボードに表示します。", pause=0.2), V("赤を押した文字、黒を押した文字、そして賞金。", pause=0.2),
             V("お名前は、出しません。", pause=0.8)])
    # 伏線#1: 実演で、押された赤ボタンが光り続ける(声は何も言わない)
    booth("a04_9", [V("ブースの中は、このようになっております。", pause=1.4)], hands="none", lit=1.4, red=1.2, timer=False,
          cam=((1.0, 960, 560), (1.06, 960, 600)), lead=0.4, post_fx=[fx.fx_tag("(見本)", 960, 330, color=(200, 200, 210), size=48)],
          sfx=[(1.2, "tick", 0.8)])

    # ---- A05 封筒の列 ------------------------------------------------------------------------
    line = {n: P(n, 1180 - i * 170, 1000, 0.72, 1, "relaxed") for i, n in enumerate([x for x in ORDER0 if x not in ("カイト", "ユキ")])}
    line["ユキ"] = P("ユキ", 1640, 1000, 0.76, -1, "cards")
    C("a05_a", LINE, actors=line, post_fx=[fx.fx_hands("rest")], cam=((1.0, 960, 560), (1.03, 960, 560)),
      lines=[V("では、封筒をお配りします。1列に並んで、お受け取りください。", pause=0.2),
             L("ユキ", "あ、私、お手伝いしますね。", pause=0.4)])
    ins("a05_b", fx.ins_order(ORDER0, title="封筒を受け取る列"), dur=3.0)
    close("a05_c", "レイカ", [L("レイカ", "……あれ。赤ペンがない。", pause=0.2), L("ハルキ", "えー、レイカさん、弁護士なのに?", pause=0.2),
                             L("レイカ", "さっきまであったのよ。", pause=0.3)], pose="relaxed", bg=LINE, cap=("レイカ", "元弁護士"))
    mk = P("マコ", 900, 1150, 1.6, -1, "relaxed", eyes="down")
    C("a05_d", LINE, actors={"マコ": mk, "サワダ": P("サワダ", 1500, 1060, 1.1, -1, "relaxed")}, cam=((1.0, 1100, 540), (1.04, 1100, 520)),
      lines=[L("マコ", "あの……私、後ろでいいです……。", emotion="whisper", pause=0.2), L("サワダ", "え、あ、どうぞどうぞ。", pause=0.2),
             L("ハルキ", "レディーファーストの逆? いいよいいよ!", pause=0.4)])
    ins("a05_e", fx.ins_order(ORDER0, title="封筒を受け取る列", order2=ORDER, at=0.8, hl=("マコ",)), dur=3.2, sfx=[(0.8, "whoosh", 0.4)])
    ins("a05_f", fx.ins_card("C"), lines=[M("C。", pause=0.6)], lead=1.4, sfx=[(0.4, "shutter", 0.4)])
    lobby("a05_g", [V("なお、ブースに入る順番は、ただいまの並び順と同じです。", pause=0.4)], wall=["順番 = 並び順"])
    ins("a05_h", fx.ins_order(ORDER, hl=("カイト",)), dur=3.2, lines=[M("俺は、3番目。", pause=0.6)], lead=0.8)

    # ---- A06 レイカの約束 ------------------------------------------------------------------------
    close("a06_a", "レイカ", [L("レイカ", "聞いて。いい方法があるわ。", pause=0.2), L("レイカ", "8人で、8ターン。", pause=0.1),
                             L("レイカ", "文字の順番に、1ターンに1人ずつ、赤を押せばいい。", pause=0.4)], pose="point")
    ins("a06_b", fx.fx_plan, lead=0.4, tail=1.2,
        lines=[L("レイカ", "1ターン目はAの人だけ。2ターン目はBの人だけ。最後はHの人。", pause=0.3),
               L("レイカ", "黒は、誰も押さない。そうすれば、全員がちょうど3億。誰も死なない。", pause=0.3),
               L("レイカ", "文字は、誰にも言わなくていい。", pause=0.6)])
    lobby("a06_c", [L("サワダ", "……全員、助かる……?", pause=0.2), L("ジン", "ほっほ。よくできとる。", pause=0.2),
                    L("ユキ", "すごい……!", pause=0.2), L("マコ", "よかった……みんな、助かるんだ……。", emotion="sad", pause=0.4)],
          poses={"サワダ": "hands_up", "ユキ": "hands_up"})
    close("a06_d", "ゴトウ", [L("ゴトウ", "けっ。黒を押さねえ保証が、どこにある。", pause=0.3)], pose="arms_cross")
    lobby("a06_e", [L("カイト", "……押したら、そいつの賞金のために、誰かが死ぬんだ。普通は押さない。", pause=0.3)],
          hands="rest", cam=((1.1, 400, 600), (1.12, 400, 600)))
    close("a06_f", "ゴトウ", [L("ゴトウ", "普通、ねえ。", pause=0.2), L("ゴトウ", "借金まみれの若造が、偉そうに。", pause=0.3)], pose="point", eyes="down")
    lobby("a06_g", [L("カイト", "あんたも借金まみれだろ。", pause=0.3)], hands="rest", cam=((1.1, 400, 600), (1.12, 400, 600)))
    close("a06_h", "ゴトウ", [L("ゴトウ", "……てめえ。覚えとけよ。", pause=0.5)], pose="shout", shake=[(0.0, 0.4, 6)])
    lobby("a06_i", [M("全員がちょうど3億。余りは、ない。", pause=0.3), M("誰かが黒を押せば、奪われた方は——", pause=0.8)],
          drone=True, cam=((1.0, 960, 560), (1.1, 960, 600)))

    # ---- A07 1ターン目 ------------------------------------------------------------------------
    title_card("a07_t", "1ターン目", "約束では、A が赤を押す番")
    lobby("a07_a", [V("第1ターンを始めます。順番に、ブースへお入りください。", pause=0.4)], wall=["TURN 1"],
          sfx=[(1.0, "door", 0.5), (2.4, "door", 0.5)])
    ins("a07_b", fx.ins_order(ORDER, title="1ターン目", hl=("レイカ", "ジン")), dur=2.4, lines=[M("1番目、レイカさん。2番目、ジンさん。", pause=0.4)], lead=0.4)
    booth("a07_c", [M("……光ってる。", pause=0.6)], hands="rest", lit=0.0, lead=0.8, sfx=[(0.0, "door", 0.5)],
          cam=((1.0, 960, 560), (1.15, 760, 640)))
    booth("a07_d", [M("誰かが、赤を押したんだ。", pause=0.2), M("約束では、1ターン目はAの番。……レイカさんか、ジンさん。どっちかが、Aだ。", pause=0.3),
                    M("光が見えれば、赤が押されたと分かる。", pause=0.3)], hands="rest", lit=0.0, timer_rate=0.6)
    booth("a07_e", [M("なら、今、黒を押せば……", pause=0.4), M("絶対に、死なない。", pause=0.3),
                    M("Aの3億が、俺のものになる。", pause=0.5)],
          hands=dict(pose="rest", to="hover_black", at=0.6, dur=1.4), lit=0.0, timer_rate=0.6, drone=True,
          sfx=[(1.0, "heartbeat", 0.6), (2.0, "heartbeat", 0.6)])
    booth("a07_f", [M("……Aの人は、死ぬ。", pause=1.2)], hands=dict(pose="hover_black", shake=4), lit=0.0, drone=True,
          cam=((1.1, 1150, 620), (1.25, 1200, 660)), sfx=[(0.3, "heartbeat", 0.9), (1.1, "heartbeat", 0.9)])
    booth("a07_g", [M("押せるわけ、ないだろ。", pause=0.6)], hands=dict(pose="hover_black", to="rest", at=0.3, dur=0.8), lit=0.0)
    b1 = b.copy().red(1, "A").add("A", 3)
    ins("a07_h", fx.ins_board(b1, "第1ターン 結果", turn_hl=1, hl=("A",), reveal=1.0), dur=3.4, sfx=[(0.2, "tick", 0.8), (1.0, "boom", 0.4)],
        lines=[V("第1ターン、終了。", pause=1.4)], lead=0.3)
    lobby("a07_i", [L("ハルキ", "うおおお! マジで入った! 3億!", emotion="shout", pause=0.4)], board=b1,
          poses={"ハルキ": "hands_up", "サワダ": "hands_up", "ユキ": "hands_up", "マコ": "hands_up"})
    lobby("a07_j", [M("光のことは……誰にも言わない方がいい。", pause=0.2), M("言えば、後ろの人ほど、奪いやすくなる。", pause=0.6)],
          board=b1, hands="receipt", cam=((1.05, 960, 600), (1.1, 960, 640)))

    # ---- A08 2ターン目 ------------------------------------------------------------------------
    b2 = b1.copy().red(2, "B").add("B", 3)
    title_card("a08_t", "2ターン目", "約束では、B の番", dur=1.8)
    ins("a08_a", fx.ins_board(b2, "第2ターン 結果", turn_hl=2, hl=("B",)), dur=2.8, sfx=[(0.2, "tick", 0.8)],
        lines=[V("第2ターン、終了。", pause=1.0)], lead=0.3)
    close("a08_b", "レイカ", [L("レイカ", "……よし。", pause=0.6)], pose="arms_cross")
    close("a08_c", "サワダ", [L("サワダ", "娘が……来月、運動会なんです。", pause=0.2),
                             L("サワダ", "3億あったら、借金を返して、見に行ける……。", pause=0.2), L("ユキ", "行けますよ。きっと。", pause=0.4)],
          pose="relaxed", eyes="sad")
    close("a08_d", "マコ", [L("マコ", "私、弟がいるんです。", pause=0.4)], pose="cards", eyes="down")
    ins("a08_e", fx.ins_photo, lines=[L("マコ", "弟を……迎えに行かなきゃ……。", emotion="sad", pause=0.6)], lead=0.8)
    lobby("a08_f", [M("……視線を感じる。", pause=0.6)], board=b2, eyes={"ゴトウ": "down"}, poses={"ゴトウ": "arms_cross"},
          cam=((1.0, 960, 560), (1.6, 260, 640)), drone=True)

    # ---- A09 3ターン目(カイトの番) ------------------------------------------------------------
    title_card("a09_t", "3ターン目", "約束では、C の番")
    ins("a09_a", fx.ins_order(ORDER, title="3ターン目", hl=("カイト",)), dur=3.4,
        lines=[M("3ターン目は、C。……俺の番だ。", pause=0.3), M("俺の後ろには、まだ5人いる。", pause=0.6)], lead=0.4)
    booth("a09_b0", [M("押さなければ、俺の3億は次のターンへ繰り越し。", pause=0.2), M("次は……Dの番だ。", pause=0.3),
                     M("Dの賞金が、6億になるだけだ。", pause=0.6)], hands="rest", lead=0.6, sfx=[(0.0, "door", 0.5)], drone=True)
    booth("a09_b", [M("赤を押せば、3億。借金が、消える。", pause=0.5)], hands=dict(pose="rest", to="hover_red", at=1.6, dur=1.0))
    booth("a09_c", [M("……押した。", pause=0.8)], hands=dict(pose="hover_red", to="press_red", at=0.2, dur=0.25), red=0.45, lit=0.5,
          sfx=[(0.45, "tick", 1.0)], lead=1.0)
    gtp = P("ゴトウ", 1300, 1000, 0.95, -1, "relaxed", walk=True)
    K(gtp, 2.2, x=1650, walk=True)
    K(gtp, 2.21, walk=False, eyes="closed")
    C("a09_d", LOBBY, actors={"ゴトウ": gtp}, stage_fx=[fx.fx_wall_board(b2)], post_fx=[fx.fx_hands("rest")],
      cam=((1.0, 1300, 600), (1.08, 1450, 600)), lead=1.6, sfx=[(0.0, "door", 0.5), (2.4, "door", 0.6)],
      lines=[M("ブースを出る。後ろに並ぶゴトウと、目が合った。", pause=0.3), M("……笑った?", pause=0.8)])

    # ---- A10 3ターン目の結果 -------------------------------------------------------------------
    b3 = b2.copy().red(3, "C").black(3, "D").add("D", 3)
    ins("a10_a", fx.ins_board(b3, "第3ターン 結果", turn_hl=3, hl=("C", "D"), blink=True), dur=4.2,
        sfx=[(0.2, "tick", 0.8), (1.2, "boom", 1.0)], lines=[V("第3ターン、終了。", pause=2.4)], lead=0.3, drone=True)
    lobby("a10_b", [L("レイカ", "……黒。", pause=0.4), L("サワダ", "奪った……誰かが、奪った……。", pause=0.5)], board=b3,
          eyes={n: "wide" for n in ALL}, poses={"サワダ": "hands_up", "ユキ": "hands_up"}, drone=True)
    ins("a10_c", fx.ins_board(b3, "", turn_hl=3, hl=("C",)), lines=[M("俺の、3億が。", pause=0.4), M("C の番は、もう来ない。", pause=0.3),
                                                               M("このまま8ターンが終われば……", pause=0.2), M("俺は、死ぬ。", pause=1.0)],
        lead=0.6, drone=True, sfx=[(0.5, "heartbeat", 0.9), (2.0, "heartbeat", 0.9), (3.5, "heartbeat", 0.9)])
    gc = K(P("ゴトウ", 960, 1150, 1.6, 0, "relaxed", eyes="down"), 1.0, eyes="closed", pose="arms_cross")
    close("a10_d", "ゴトウ", [], track=gc, dur=2.6, cam=((1.0, 960, 540), (1.25, 960, 420)), drone=True)
    lobby("a10_e", [M("生きるには……", pause=0.5), M("誰かの番を、奪うしかない。", pause=1.2)], board=b3, hands="receipt",
          drone=True, cam=((1.0, 960, 600), (1.2, 960, 700)), fade_out=1.0)
    C("a10_f", "BLACK", ambience=None, dur=5.0, fade_in=0.4,
      post_fx=[fx_text("中編へ続く", size=90, y=420, color=(240, 200, 110)),
               fx_text("奪われた者は、奪うしかない。", at=1.0, size=76, y=600),
               fx_text("D は誰? コメントで予想してください", at=2.4, size=44, y=780, color=(220, 220, 230))],
      sfx=[(0.0, "boom", 0.7)])
    return CUTS


def part():
    """--part=2 で中編。"""
    for a in sys.argv:
        if a.startswith("--part="):
            return int(a.split("=", 1)[1])
    return 1


def main():
    global OUT
    pn = part()
    if pn != 1:
        OUT = ROOT / "assets" / "output" / "oseba_ichioku" / f"part{pn}"
    if "--3d" in sys.argv or "--anim" in sys.argv:   # 3D 版(shots3d.py)。--anim は動く3D アニメ(anim3d.py)
        OUT = ROOT / "assets" / "output" / "oseba_ichioku" / (f"part{pn}_anim" if "--anim" in sys.argv else f"part{pn}_3d")
    if "--fig" in sys.argv:   # フィギュア風3D(src/figure3d/figure_anim.py の絵を使う)。--anim と一緒に使う
        OUT = ROOT / "assets" / "output" / "oseba_ichioku" / "part1_fig"
    if "--no-voice" in sys.argv:
        render.VOICE = False
    if "--aivis" in sys.argv or "--voicevox" in sys.argv:
        # --aivis: AivisSpeech(127.0.0.1:10101)/ --voicevox: 公式 VOICEVOX(127.0.0.1:50021)で声を入れる
        from src.stickman import voice
        from .cast import AIVIS, VOICEVOX
        voice.AIVIS_CAST = VOICEVOX if "--voicevox" in sys.argv else AIVIS
        from src.stickman.yomi import tts_text
        words = [tuple(l.split("\t")) for l in (ROOT / "prompts" / "oseba_ichioku" / "yomi_words.tsv").read_text().splitlines()
                 if l.strip() and not l.startswith("#")]
        voice.AIVIS_YOMI = lambda t: tts_text(t, words)
    _build = build
    if pn == 2:
        from . import episode2
        _build = episode2.build
    elif pn == 3:
        from . import episode3
        _build = episode3.build
    if "--anim" in sys.argv:
        from . import shots3d
        if "--fig" in sys.argv:
            shots3d.ANIM = shots3d.D3 / "fig"
        build_ = lambda: shots3d.apply_anim(shots3d.apply(_build()))  # noqa: E731
        if "--anim-export" in sys.argv:   # 音声の長さでタイミングを決めて anim.json を書く
            cuts = _build()   # C() の中で layout 済み(--aivis なら AivisSpeech の音声の長さ)
            shots3d.export_anim(cuts, name="anim.json" if pn == 1 else f"anim{pn}.json")
            return
    elif "--3d" in sys.argv:
        from . import shots3d
        build_ = lambda: shots3d.apply(_build())  # noqa: E731
    else:
        build_ = _build
    sample = [a.split("=", 1)[1].split(",") for a in sys.argv if a.startswith("--sample=")]
    if sample:   # 指定したカットだけで短い試聴用動画を作る
        cuts = [c for c in build_() if c.name in sample[0]]
        out_dir = OUT / "sample"
        mp4s = [render_cut(c, CAST, out_dir / "cuts") for c in cuts]
        print("sample ->", concat(mp4s, out_dir / "sample.mp4"))
        return
    cuts = build_()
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
    out = concat(mp4s, OUT / f"oseba_ichioku_part{pn}.mp4")
    print("done ->", out)


if __name__ == "__main__":
    main()
