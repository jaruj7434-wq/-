"""第3話「鬼は、この中に」全編のカット定義(prompts/oni_wa_kono_naka/plot.md に対応)。

POV(画面=主人公シオンの目)。シオンの体は描かず、手と腕輪(表)だけを描く。
使い方(リポジトリのルートで):
    python3 -m src.episodes.oni_wa_kono_naka.episode --no-voice              # 全編(声なし)
    python3 -m src.episodes.oni_wa_kono_naka.episode --no-voice --preview    # 静止画
    python3 -m src.episodes.oni_wa_kono_naka.episode --script                # 台本(script.md)を書き出す
出力: assets/output/oni_wa_kono_naka/episode/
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

ROOT = Path(__file__).resolve().parents[3]
OUT = ROOT / "assets" / "output" / "oni_wa_kono_naka" / "episode"
CUTS: list[Cut] = []
BY_NAME: dict[str, Cut] = {}
ROOM, BOOTH, CORR, CTRL = "BG_WHITE_ROOM", "BG_BOOTH", "BG_WHITE_CORRIDOR", "BG_CONTROL"
SPOT = {"ミドリ": 260, "ゴトウ": 520, "ユズ": 800, "マコ": 1080, "タクミ": 1340}
MONO = (200, 228, 255)   # 心の声のテロップの色
STEP = [0]               # いまの天井の段


def C(name, bg, **kw) -> Cut:
    kw.setdefault("ambience", "school")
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


def L(spk, text, **kw):
    return Line(spk, text, **kw)


def M(text, **kw):
    """シオンの心の声。"""
    return Line("シオン(心)", text, color=MONO, **kw)


def V(text, **kw):
    """モニターの声。"""
    return Line("声", text, color=(210, 255, 220), **kw)


def room(name, lines, who, hands="rest", extra=(), poses=None, eyes=None, monitor=None, step=None, **kw):
    """白い部屋の引き(POV)。who: 映る人の名前のリスト。"""
    poses, eyes = poses or {}, eyes or {}
    actors = {n: P(n, SPOT[n], 1000, 0.82, 0, poses.get(n, "relaxed"), eyes=eyes.get(n, "normal")) for n in who}
    st = [fx.fx_ceiling(STEP[0] if step is None else step)]
    if monitor:
        st.append(fx.fx_monitor(monitor))
    st += list(extra)
    kw.setdefault("cam", ((1.0, 960, 560), (1.03, 960, 570)))
    post = [fx.fx_hands(hands)] + kw.pop("post_fx", [])
    return C(name, ROOM, actors=actors, stage_fx=st, post_fx=post, lines=lines, **kw)


def close(name, who, lines, pose="relaxed", eyes="normal", hands="none", x=960, **kw):
    """1人がこちら(カメラ=シオン)を見て話す寄り。"""
    tr = P(who, x, 1150, 1.6, 0, pose, eyes=eyes)
    kw.setdefault("cam", ((1.0, x, 540), (1.04, x, 520)))
    post = ([fx.fx_hands(hands)] if hands != "none" else []) + kw.pop("post_fx", [])
    return C(name, ROOM, actors={who: tr}, stage_fx=[fx.fx_ceiling(STEP[0])] + kw.pop("stage_fx", []), post_fx=post, lines=lines, **kw)


def mon(name, title, rows, dur=None, **kw):
    """大写しのモニター。rows: 画面に出す行。kw の lines はセリフ。"""
    return C(name, "BLACK", ambience=None, post_fx=[fx.ins_monitor(title, rows, **kw.pop("ins", {}))], dur=dur, **kw)


def expel(name, who, others, at_door=2.8):
    """追い出し: 扉が開き、who が歩いて扉の向こうへ消える。"""
    actors = {n: P(n, SPOT[n], 1000, 0.82, 0, "relaxed", eyes="wide") for n in others}
    tr = K(P(who, SPOT[who], 1000, 0.82, 1, "relaxed", walk=True), at_door, x=1710, walk=True)
    K(tr, at_door + 0.01, x=3000, walk=False)
    actors[who] = tr
    return C(name, ROOM, actors=actors, stage_fx=[fx.fx_ceiling(STEP[0]), fx.fx_door(0.3, at_door + 0.4)],
             post_fx=[fx.fx_hands("rest")], cam=((1.0, 1100, 560), (1.0, 1100, 560)), dur=at_door + 1.2,
             sfx=[(0.3, "door", 0.7), (at_door + 0.4, "door", 0.9)])


def drop(name, who, lines):
    """天井が1段下りる。"""
    STEP[0] += 1
    actors = {n: P(n, SPOT[n], 1000, 0.82, 0, "hands_up", eyes="wide") for n in who}
    return C(name, ROOM, actors=actors, stage_fx=[fx.fx_ceiling(STEP[0], drop_at=0.6)], post_fx=[fx.fx_hands("rest")],
             shake=[(0.6, 2.0, 12)], sfx=[(0.6, "boom", 1.0), (1.6, "thud", 0.9)], drone=True, lead=2.0,
             cam=((1.0, 960, 560), (1.0, 960, 560)), lines=lines)


def replay(src_name, t0, t1, *, label=None, lines=True):
    src = BY_NAME[src_name]
    c = copy.copy(src)
    c.name = f"{src_name}_re{len([x for x in CUTS if x.name.startswith(src_name + '_re')])}"
    c.offset = max(0.0, t0)
    c.dur = max(0.8, min(t1, src.dur) - c.offset)
    c.cam_dur = src.dur
    c.memory = True
    c.memory_fx = [fx_highlight(-999, -999, 1, label, at=0.35)] if label else []
    c.fade_in = c.fade_out = 0.0
    c.sfx = [(c.offset, "whoosh", 0.5)]
    c.drone = False
    if not lines:
        c.lines = []
    CUTS.append(c)
    BY_NAME[c.name] = c
    return c


def replay_line(src_name, idx, **kw):
    ln = BY_NAME[src_name].lines[idx]
    return replay(src_name, ln.start - 0.25, ln.end + 0.45, **kw)


RULES = ["1. この中に、鬼が1人だけいる。",
         "2. 腕輪の裏に「鬼」か「人」。外したら失格。",
         "3. 1時間ごとに、のぞき部屋で1人の裏を見られる。",
         "    誰が誰を見たかは公開。結果は本人が言うだけ。",
         "4. 全員で投票し、一番多い1人を追い出す。",
         "5. 鬼を追い出せば全員解放。賞金10億を山分け。",
         "6. 鬼でない人を追い出すと、天井が1段下りる。"]


# =============================================================================
def build():
    CUTS.clear()
    BY_NAME.clear()
    STEP[0] = 0
    ALL = ["ミドリ", "ゴトウ", "ユズ", "マコ", "タクミ"]

    # ---- S00 目覚め --------------------------------------------------------------------
    C("s00_a", "BLACK", ambience=None, lead=1.0, sfx=[(0.2, "heartbeat", 0.6)],
      lines=[M("……頭が痛い。", pause=0.5), M("目を開けると、真っ白だった。", pause=0.6)])
    room("s00_b", [M("白い部屋。", pause=0.3), M("同じ白い服を着た人が、5人。", pause=0.5)], ALL,
         poses={"ミドリ": "slump", "タクミ": "kneel"}, eyes={n: "closed" for n in ALL}, post_fx=[fx.fx_blink(0.0, 0.8)],
         cam=((1.2, 960, 640), (1.0, 960, 560)), lead=1.0)
    room("s00_c", [L("ゴトウ", "おい、ここはどこだ!", emotion="shout"), L("マコ", "知らないわよ!", emotion="shout"),
                   L("タクミ", "ド、ドアが開かない……!", pause=0.4)], ALL,
         poses={"ゴトウ": "shout", "マコ": "point", "タクミ": "hands_up"}, sfx=[(1.0, "thud", 0.5)])
    close("s00_d", "ユズ", [L("ユズ", "あの……大丈夫ですか?", pause=0.2), L("ユズ", "ずっと、目を覚まさなかったから。")], pose="relaxed")
    room("s00_e", [M("全員、同じ白い腕輪をつけている。", pause=0.3), M("俺の手首にも。", pause=0.5)], ["ユズ"], hands="look",
         cam=((1.1, 960, 600), (1.15, 960, 620)))
    room("s00_f", [M("腕輪の表には、何も書いていない。", pause=0.3), M("裏は……外さないと、見えない。", pause=0.6)], [], hands="look",
         cam=((1.3, 900, 760), (1.35, 900, 780)))

    # ---- S01 ルール ------------------------------------------------------------------------
    room("s01_a", [V("目が覚めましたか。", pause=0.4), V("ようこそ。ルールを説明します。", pause=0.5)], ALL,
         monitor=["◆ GAME START ◆"], cam=((1.0, 960, 300), (1.5, 960, 200)), sfx=[(0.2, "tick", 0.7)])
    # ルール説明: 1ルール=1場面。上の帯にルールの文、下で内容を絵で見せる(2026-12-04 ユーザー指示)
    RB = "BG_RULE"
    six = {f"参加者{k}": P(f"参加者{k}", 360 + (k - 1) * 240, 900, 0.75, 0, "relaxed") for k in range(1, 7)}
    sus = K(P("参加者4", 360 + 3 * 240, 900, 0.75, 0, "relaxed"), 1.2, tint=0.9)
    six["参加者4"] = sus
    C("s01_r1", RB, ambience=None, actors=six, post_fx=[fx.rule_header("この中に、鬼が1人だけいる。", 1), fx.fx_rule_oni(1.4)],
      lead=0.4, sfx=[(1.2, "boom", 0.5)], cam=((1.0, 960, 540), (1.03, 960, 560)),
      lines=[V("この中に、鬼が1人だけいます。", pause=0.8)])
    C("s01_r2", RB, ambience=None, post_fx=[fx.rule_header("腕輪の裏に「鬼」か「人」と書いてある。", 2), fx.fx_rule_bracelet],
      lead=0.4, lines=[V("腕輪の裏に、「鬼」か「人」と書いてあります。", pause=0.4),
                       V("自分の腕輪の裏は、自分では見えません。", pause=0.6)])
    C("s01_r3", RB, ambience=None, post_fx=[fx.rule_header("腕輪を外したら、その場で失格。", 2), fx.fx_rule_remove],
      lead=0.4, sfx=[(1.4, "thud", 0.8)], lines=[V("腕輪を外した人は、その場で失格です。", pause=0.8)])
    C("s01_r4", RB, ambience=None, post_fx=[fx.rule_header("1時間ごとに、のぞき部屋で1人の裏を見られる。", 3), fx.fx_rule_booth],
      lead=0.4, sfx=[(0.3, "door", 0.6), (1.2, "tick", 0.6), (2.6, "tick", 0.6)],
      lines=[V("1時間ごとに、1人ずつ「のぞき部屋」に入り", pause=0.1), V("自分以外の1人の、腕輪の裏を見られます。", pause=0.3),
             V("誰が誰を見たかは、ここに表示します。", pause=0.2), V("見た結果は、本人が話すだけです。", pause=1.2)])
    vote = {f"参加者{k}": P(f"参加者{k}", 260 + (k - 1) * 260, 1000, 0.6, 0, "point" if k != 2 else "relaxed") for k in range(1, 7)}
    out = K(P("参加者2", 520, 1000, 0.6, 1, "relaxed"), 3.0, walk=True)
    K(out, 4.6, x=2200, walk=True)
    vote["参加者2"] = out
    C("s01_r5", RB, ambience=None, actors=vote, post_fx=[fx.rule_header("全員で投票し、いちばん多い1人を追い出す。", 4), fx.fx_rule_vote],
      lead=0.4, sfx=[(2.4, "door", 0.6)], cam=((1.0, 960, 540), (1.0, 960, 540)),
      lines=[V("そのあと全員で投票し", pause=0.1), V("1人を部屋から出していただきます。", pause=1.4)])
    C("s01_r6", RB, ambience=None, post_fx=[fx.rule_header("鬼を追い出せば全員解放。賞金10億を山分け。", 5), fx.fx_rule_prize],
      lead=0.4, sfx=[(1.6, "tick", 0.5), (3.0, "tick", 0.5), (4.4, "tick", 0.5)],
      lines=[V("鬼を出せば、残った全員を解放します。", pause=0.3), V("賞金10億円を、残った人数で山分けしてください。", pause=1.6)])
    C("s01_r7", RB, ambience=None, post_fx=[fx.rule_header("鬼でない人を追い出すと、天井が1段下りる。", 6), fx.fx_rule_ceiling],
      lead=0.4, sfx=[(1.1 * k, "thud", 0.6) for k in range(1, 6)], drone=True,
      lines=[V("鬼でない人を出すたびに、天井が1段下ります。", pause=0.3), V("5段で、天井は床につきます。", pause=1.2)])
    room("s01_c", [V("……私も、最初はそうでした。", emotion="whisper", pause=0.8)], ALL, monitor=["……"],
         cam=((1.3, 960, 300), (1.4, 960, 280)), drone=True)
    room("s01_d", [M("……私も?", pause=0.4), M("部屋を見回す。", pause=0.2), M("鏡は、どこにもない。", pause=0.6)], ALL,
         cam=((1.0, 600, 560), (1.0, 1300, 560)))
    close("s01_e", "ゴトウ", [L("ゴトウ", "……10億。", pause=0.4), L("ゴトウ", "いいか、みんな。協力しよう。", pause=0.2),
                             L("ゴトウ", "鬼を見つけて、さっさとここを出るんだ。", pause=0.2), L("ゴトウ", "俺はゴトウだ。")], pose="hands_up", x=900)
    close("s01_f", "マコ", [L("マコ", "仕切らないでよ。", pause=0.2), L("マコ", "……マコ。")], pose="arms_cross", x=1000)
    close("s01_g", "タクミ", [L("タクミ", "タ、タクミです……。")], pose="slump", x=1000)
    close("s01_h", "ミドリ", [L("ミドリ", "ミドリと申します。", pause=0.2), L("ミドリ", "みなさん、どうか落ち着いて。")], pose="relaxed", x=960)
    close("s01_i", "ユズ", [L("ユズ", "ユズです。", pause=0.2), L("ユズ", "……あなたは?")], pose="relaxed", x=960)
    room("s01_j", [L("シオン", "……シオン。", pause=0.6)], ["ユズ"], hands="rest", cam=((1.1, 800, 600), (1.12, 800, 600)))

    # ---- S02 1時間目 ------------------------------------------------------------------------
    C("s02_t", "BLACK", ambience=None, dur=2.2, post_fx=[fx_text("1時間目", size=130)], sfx=[(0.1, "tick", 0.8)])
    C("s02_a", BOOTH, stage_fx=[fx.fx_booth_screen("ユズ", "人", at=1.6)], post_fx=[fx.fx_hands("point")], lead=0.6,
      cam=((1.0, 960, 500), (1.06, 960, 480)), sfx=[(0.0, "door", 0.6), (1.6, "tick", 0.8)],
      lines=[M("のぞき部屋。", pause=0.3), M("俺は、ユズさんを選んだ。", pause=0.3), M("……人。", pause=0.6)])
    log1 = ["ユズ   → シオン", "ゴトウ → シオン", "マコ   → タクミ", "タクミ → ミドリ", "ミドリ → ゴトウ", "シオン → ユズ"]
    mon("s02_b", "のぞき部屋の記録(1時間目)", log1, ins={"reveal": 0.5}, dur=4.6, sfx=[(0.1, "tick", 0.6)])
    # 伏線②: 出てきたユズは青ざめて目をそらす / ゴトウは笑う
    yz = K(P("ユズ", 960, 1150, 1.6, 0, "relaxed", eyes="wide"), 1.2, facing=-1, eyes="down")
    C("s02_c", ROOM, actors={"ユズ": yz}, stage_fx=[fx.fx_ceiling(0)], cam=((1.0, 960, 540), (1.04, 960, 520)), dur=2.4,
      sfx=[(0.0, "door", 0.5)])
    gt = K(P("ゴトウ", 960, 1150, 1.6, 0, "relaxed"), 0.8, eyes="closed")
    C("s02_d", ROOM, actors={"ゴトウ": gt}, stage_fx=[fx.fx_ceiling(0)], cam=((1.0, 960, 540), (1.04, 960, 520)), dur=2.0,
      sfx=[(0.0, "door", 0.5)])
    room("s02_e", [L("ゴトウ", "じゃあ、見た結果を言っていこう。", pause=0.2), L("ゴトウ", "俺はシオン君を見た。", pause=0.2),
                   L("ゴトウ", "人だったよ。", pause=0.5)], ALL, poses={"ゴトウ": "point"})
    close("s02_f", "ユズ", [L("ユズ", "わ、私も……シオンさんを見ました。", pause=0.3), L("ユズ", "人、でした。", pause=0.4)], eyes="down")
    room("s02_g", [L("マコ", "タクミは人。", pause=0.3), L("タクミ", "ミドリさんは……人でした。", pause=0.3),
                   L("ミドリ", "ゴトウさんは、人よ。", pause=0.3)], ALL, poses={"マコ": "arms_cross"})
    room("s02_h", [L("シオン", "ユズさんは、人だった。", pause=0.5)], ["ユズ"], hands="point", cam=((1.1, 800, 600), (1.12, 800, 600)))
    close("s02_i", "マコ", [L("マコ", "待って。全員「人」?", emotion="shout", pause=0.2), L("マコ", "おかしいでしょ。鬼が1人いるのに。")],
          pose="shout", x=1000)
    close("s02_j", "ゴトウ", [L("ゴトウ", "つまり、誰かが嘘をついてる。", pause=0.4), L("ゴトウ", "……待てよ。", pause=0.3),
                             L("ゴトウ", "まだ誰にも見られてないのは", pause=0.1), L("ゴトウ", "マコさん、あんただけだな。", pause=0.5)], pose="point", x=900)
    mon("s02_k", "のぞき部屋の記録(1時間目)", log1, ins={"hl": [0, 1, 2, 3, 4, 5]}, dur=3.0,
        lines=[M("見られたのは、俺、タクミ、ミドリさん、ゴトウさん、ユズさん。", pause=0.2), M("……マコさんだけ、誰にも見られていない。", pause=0.5)])
    close("s02_l", "マコ", [L("マコ", "は!?", emotion="shout"), L("マコ", "私は人よ!", emotion="shout")], pose="hands_up", x=1000,
          shake=[(0.0, 0.6, 8)])
    close("s02_m", "タクミ", [L("タクミ", "で、でも……", pause=0.2), L("タクミ", "ユズさんも、さっき顔が真っ青だった。", pause=0.3),
                             L("タクミ", "ユズさんかもしれない……。")], pose="point", x=1000)
    mon("s02_n", "投票(1時間目)", ["マコ   ■■■  3", "ユズ   ■■■  2 → ?"], dur=3.0, sfx=[(0.2, "tick", 0.6)],
        lines=[M("票が割れている。", pause=0.2), M("俺の1票で、決まる。", pause=0.5)])
    room("s02_o", [M("ユズさんは、俺が見た。人だった。", pause=0.3), M("……俺は、マコさんに入れる。", pause=0.6)], ALL, hands="raise",
         poses={"マコ": "hands_up"}, eyes={"ユズ": "wide"})
    mon("s02_p", "投票(1時間目)", ["マコ   ■■■■  4", "ユズ   ■■  2"], dur=2.2, ins={"hl": [0]}, sfx=[(0.2, "boom", 0.5)])
    expel("s02_q", "マコ", ["ミドリ", "ゴトウ", "ユズ", "タクミ"])
    C("s02_q2", ROOM, actors={}, stage_fx=[fx.fx_ceiling(0), fx.fx_door(0.0, 0.5)], post_fx=[fx.fx_hands("rest")],
      cam=((1.4, 1710, 650), (1.4, 1710, 650)), lines=[L("マコ", "……覚えてなさいよ!", emotion="shout", pause=0.3)], sfx=[(0.5, "door", 0.9)])
    drop("s02_r", ["ミドリ", "ゴトウ", "ユズ", "タクミ"], [V("マコさんは、人でした。", pause=0.2), V("天井が、1段下ります。", pause=0.6)])
    close("s02_s", "ユズ", [L("ユズ", "……さっきは、ありがとう。", pause=0.3), L("ユズ", "シオンさんが、かばってくれなかったら……。", pause=0.5)],
          eyes="down")

    # ---- S03 2時間目 ------------------------------------------------------------------------
    C("s03_t", "BLACK", ambience=None, dur=2.2, post_fx=[fx_text("2時間目", size=130)], sfx=[(0.1, "tick", 0.8)])
    C("s03_a", BOOTH, stage_fx=[fx.fx_booth_screen("ゴトウ", "人", at=1.2)], post_fx=[fx.fx_hands("point")], lead=0.4,
      cam=((1.0, 960, 500), (1.06, 960, 480)), sfx=[(1.2, "tick", 0.8)],
      lines=[M("2回目。ゴトウさんを見る。", pause=0.3), M("……人。", pause=0.6)])
    log2 = ["ミドリ → シオン", "ゴトウ → タクミ", "ユズ   → ゴトウ", "タクミ → ユズ", "シオン → ゴトウ"]
    mon("s03_b", "のぞき部屋の記録(2時間目)", log2, ins={"reveal": 0.5}, dur=4.0, sfx=[(0.1, "tick", 0.6)])
    md = K(P("ミドリ", 960, 1150, 1.6, 0, "relaxed", eyes="wide"), 1.2, eyes="sad")
    C("s03_c", ROOM, actors={"ミドリ": md}, stage_fx=[fx.fx_ceiling(1)], cam=((1.0, 960, 540), (1.04, 960, 520)), lead=1.4,
      lines=[L("ミドリ", "あの、私……", pause=0.2)], sfx=[(0.0, "door", 0.5)])
    close("s03_d", "ゴトウ", [L("ゴトウ", "ちょっと待ってくれ!", emotion="shout", pause=0.2),
                             L("ゴトウ", "ミドリさん、1時間目に俺を見て「人」と言ったな。", pause=0.2),
                             L("ゴトウ", "マコさんは人だった。", pause=0.2), L("ゴトウ", "なら嘘つきは、1時間目に報告した中にいる。", pause=0.3),
                             L("ゴトウ", "……俺は、ミドリさんが怪しいと思う。", pause=0.4)], pose="point", x=900)
    close("s03_e", "ミドリ", [L("ミドリ", "違うの、聞いて。", emotion="shout", pause=0.1), L("ミドリ", "シオンさんは……")], pose="hands_up", eyes="wide")
    close("s03_f", "ゴトウ", [L("ゴトウ", "ほら、話をそらそうとしてる!", emotion="shout", pause=0.3)], pose="shout", x=900, shake=[(0.0, 0.6, 8)])
    close("s03_g", "タクミ", [L("タクミ", "た、確かに……。", pause=0.4)], pose="slump", x=1000)
    mon("s03_h", "投票(2時間目)", ["ミドリ ■■■  3", "ゴトウ ■   1", "なし   ■   1"], dur=2.6, ins={"hl": [0]}, sfx=[(0.2, "boom", 0.5)],
        lines=[M("俺は、誰にも入れられなかった。", pause=0.5)])
    md2 = K(P("ミドリ", 960, 1150, 1.6, 0, "relaxed", eyes="sad"), 2.0, eyes="closed")
    C("s03_i", ROOM, actors={"ミドリ": md2}, stage_fx=[fx.fx_ceiling(1)], cam=((1.0, 960, 540), (1.08, 960, 500)), lead=1.0, tail=1.0,
      lines=[L("ミドリ", "……あなた、ごめんなさいね。", emotion="sad", pause=0.8)], drone=True)
    expel("s03_j", "ミドリ", ["ゴトウ", "ユズ", "タクミ"])
    drop("s03_k", ["ゴトウ", "ユズ", "タクミ"], [V("ミドリさんは、人でした。", pause=0.2), V("天井が、2段目まで下ります。", pause=0.6)])
    room("s03_l", [M("ごめんなさい……?", pause=0.3), M("どうして、俺に。", pause=0.6)], ["ゴトウ", "ユズ", "タクミ"],
         cam=((1.0, 960, 560), (1.06, 960, 580)), drone=True)

    # ---- S04 3時間目 ------------------------------------------------------------------------
    C("s04_t", "BLACK", ambience=None, dur=2.2, post_fx=[fx_text("3時間目", size=130)], sfx=[(0.1, "tick", 0.8)])
    C("s04_a", BOOTH, stage_fx=[fx.fx_booth_screen("タクミ", "人", at=1.2)], post_fx=[fx.fx_hands("point")], lead=0.4,
      cam=((1.0, 960, 500), (1.06, 960, 480)), sfx=[(1.2, "tick", 0.8)],
      lines=[M("3回目。タクミを見る。", pause=0.3), M("……人。", pause=0.6)])
    log3 = ["ゴトウ → ユズ", "ユズ   → タクミ", "タクミ → ゴトウ", "シオン → タクミ"]
    mon("s04_b", "のぞき部屋の記録(3時間目)", log3, ins={"reveal": 0.5}, dur=3.4, sfx=[(0.1, "tick", 0.6)])
    close("s04_c", "ゴトウ", [L("ゴトウ", "さて、残りは4人。", pause=0.2), L("ゴトウ", "シオン君は信用できる。", pause=0.2),
                             L("ゴトウ", "1時間目に、俺がこの目で見たんだからな。", pause=0.3),
                             L("ゴトウ", "怪しいのは……タクミ、お前だ。", pause=0.4)], pose="point", x=900)
    close("s04_d", "タクミ", [L("タクミ", "ぼ、僕じゃない!", emotion="shout", pause=0.2), L("タクミ", "ゴトウさんこそ、一度もシオンさんに入れてない!", emotion="shout")],
          pose="hands_up", x=1000, eyes="wide")
    # 伏線④: ユズがシオンの前に立つ
    yz3 = K(P("ユズ", 1300, 1010, 0.9, -1, "relaxed", walk=True), 1.2, x=960, walk=True)
    K(yz3, 1.21, walk=False, facing=0, pose="hands_up")
    C("s04_e", ROOM, actors={"ユズ": yz3, "ゴトウ": P("ゴトウ", 520, 1000, 0.82, 1, "point"), "タクミ": P("タクミ", 1340, 1000, 0.82, -1, "shout")},
      stage_fx=[fx.fx_ceiling(2)], post_fx=[fx.fx_hands("rest")], cam=((1.0, 960, 560), (1.04, 960, 560)), lead=1.4,
      lines=[L("ユズ", "やめて!", emotion="shout", pause=0.2), L("ユズ", "シオンさんを疑うのは、やめて!", emotion="shout", pause=0.4)])
    room("s04_f", [M("何かが、おかしい。", pause=0.4), M("ユズさんは、いつも俺の前に立つ。", pause=0.3),
                   M("ゴトウさんは、一度も俺に入れない。", pause=0.5)], ["ゴトウ", "ユズ", "タクミ"], step=2,
         cam=((1.0, 960, 560), (1.08, 960, 560)), drone=True)

    # ---- S05 視聴者への挑戦 ------------------------------------------------------------------
    def countdown(img, draw, t, cut):
        if 4.0 <= t < 14.0:
            draw.text((960, 760), str(10 - int(t - 4.0)), font=fx.font(150), fill=(255, 210, 120), anchor="mm",
                      stroke_width=6, stroke_fill=(10, 10, 12))
    C("s05_a", "BLACK", ambience=None, fade_in=0.6, lead=0.8, tail=11.0,
      post_fx=[fx_text("鬼は、誰か。", at=0.3, size=120, y=360),
               fx_text("あなたは誰だと思う? コメントで教えてください", at=2.5, size=46, y=520, color=(255, 220, 150)), countdown],
      sfx=[(4.0 + k, "tick", 0.6) for k in range(10)],
      lines=[Line(None, "鬼は、誰か。", pause=0.4), Line(None, "手がかりは、すべて出ています。", pause=0.3)])

    # ---- S06 シオンの推理 ----------------------------------------------------------------------
    room("s06_a", [M("落ち着け。整理しよう。", pause=0.4), M("俺が自分の目で見たのは、3人。", pause=0.2),
                   M("ユズさん、ゴトウさん、タクミ。", pause=0.2), M("3人とも、人だった。", pause=0.4)], ["ゴトウ", "ユズ", "タクミ"],
         cam=((1.0, 960, 560), (1.1, 960, 560)), drone=True)
    replay("s02_a", 1.0, 99, label="1時間目: ユズ=人", lines=False)
    replay("s03_a", 0.6, 99, label="2時間目: ゴトウ=人", lines=False)
    replay("s04_a", 0.6, 99, label="3時間目: タクミ=人", lines=False)
    room("s06_b", [M("マコさんとミドリさんは、人だった。", pause=0.4), M("6人のうち、5人が人。", pause=0.4),
                   M("じゃあ、鬼は……", pause=0.8)], ["ゴトウ", "ユズ", "タクミ"], cam=((1.06, 960, 560), (1.2, 960, 600)), drone=True)
    replay("s02_c", 0.0, 2.4, label="青ざめたユズ", lines=False)
    replay("s02_d", 0.0, 2.0, label="笑ったゴトウ", lines=False)
    replay_line("s03_i", 0, label="ミドリ「ごめんなさいね」")
    C("s06_c", ROOM, actors={}, stage_fx=[fx.fx_ceiling(2)], post_fx=[fx.fx_hands("look")], cam=((1.3, 900, 760), (1.5, 900, 800)),
      lead=1.0, tail=1.2, sfx=[(0.3, "heartbeat", 0.9), (1.2, "heartbeat", 0.9)], drone=True,
      lines=[M("……鬼は、俺だ。", pause=1.0)])
    room("s06_d", [L("シオン", "ユズさん。", pause=0.3), L("シオン", "俺の腕輪の裏、なんて書いてあった?", pause=0.6)], ["ユズ"],
         cam=((1.1, 800, 600), (1.15, 800, 600)))
    close("s06_e", "ユズ", [L("ユズ", "……ごめんなさい。", emotion="sad", pause=0.3), L("ユズ", "言えなかった。", emotion="sad", pause=0.3),
                           L("ユズ", "あなたが、私を助けてくれたから。", emotion="sad", pause=0.6)], eyes="sad")
    close("s06_f", "ゴトウ", [L("ゴトウ", "はは……気づいたか。", pause=0.3), L("ゴトウ", "そうだよ。鬼は君だ。", pause=0.3),
                             L("ゴトウ", "天井は、まだ2段ある。", pause=0.2), L("ゴトウ", "タクミとユズさんを先に出してから", pause=0.1),
                             L("ゴトウ", "最後に君を出せば……", pause=0.2), L("ゴトウ", "10億は、俺1人のものだ。", pause=0.5)], pose="shrug", x=900)
    replay("s01_r6", 0.0, 99, label="ルール5: 残った人数で山分け")

    # ---- S07 最後の投票 ------------------------------------------------------------------------
    room("s07_a", [L("シオン", "その必要はない。", pause=0.4), L("シオン", "鬼を追い出せば、全員が解放される。", pause=0.2),
                   L("シオン", "ルールに、そう書いてある。", pause=0.4)], ["ゴトウ", "ユズ", "タクミ"], step=2, hands="point")
    room("s07_b", [L("シオン", "俺は、俺に投票する。", pause=0.6)], ["ゴトウ", "ユズ", "タクミ"], step=2, hands="raise",
         eyes={"ゴトウ": "wide", "ユズ": "wide", "タクミ": "wide"}, sfx=[(0.4, "boom", 0.6)])
    close("s07_c", "ゴトウ", [L("ゴトウ", "な……やめろ!", emotion="shout", pause=0.2), L("ゴトウ", "そんなことをしたら、俺の取り分が!", emotion="shout")],
          pose="shout", x=900, shake=[(0.0, 0.8, 10)])
    close("s07_d", "ユズ", [L("ユズ", "シオンさん……。", emotion="sad", pause=0.6)], eyes="sad", pose="hands_up")
    close("s07_e", "タクミ", [L("タクミ", "……僕も、シオンさんに入れます。", pause=0.4)], pose="hands_up", x=1000)
    mon("s07_f", "投票(4時間目)", ["シオン ■■■  3", "タクミ ■   1"], dur=2.4, ins={"hl": [0]}, sfx=[(0.2, "boom", 0.6)])
    room("s07_g", [V("シオンさんは、鬼でした。", pause=0.3), V("残った3人を、解放します。", pause=0.3),
                   V("賞金は、3人で山分けです。", pause=0.5)], ["ゴトウ", "ユズ", "タクミ"], step=2, monitor=["鬼:シオン"],
         eyes={"ゴトウ": "wide"}, poses={"ゴトウ": "kneel"})
    close("s07_h", "ゴトウ", [L("ゴトウ", "3人で、山分け……だと……。", pause=0.6)], pose="kneel", x=900)
    close("s07_i", "ユズ", [L("ユズ", "シオンさん!", emotion="shout", pause=0.6)], eyes="sad", pose="hands_up")
    C("s07_j", ROOM, actors={}, stage_fx=[fx.fx_ceiling(2), fx.fx_door(0.0, 99)], post_fx=[fx.fx_hands("rest"), fx.fx_blink(2.0, 0.6, close=True)],
      cam=((1.0, 1500, 600), (1.8, 1710, 650)), dur=2.8, sfx=[(0.1, "door", 0.8)],
      lines=[M("扉の向こうへ、歩く。", pause=0.3)])

    # ---- S08 最後の一撃 ------------------------------------------------------------------------
    hall = {"マコ": P("マコ", 760, 1000, 0.9, 0, "arms_cross"), "ミドリ": P("ミドリ", 1160, 1000, 0.9, 0, "relaxed", eyes="sad")}
    C("s08_a", CORR, actors=hall, post_fx=[fx.fx_blink(0.0, 0.8), fx.fx_hands("rest")], cam=((1.0, 960, 540), (1.04, 960, 540)),
      lead=1.0, lines=[M("長い、白い廊下。", pause=0.3), M("そこに、マコさんとミドリさんが立っていた。", pause=0.5)])
    close("s08_b", "ミドリ", [L("ミドリ", "……あら。来たのね。", pause=0.4)], eyes="sad", stage_fx=[])
    BY_NAME["s08_b"].bg = CORR
    close("s08_c", "マコ", [L("マコ", "あんたが、鬼だったんだ。", pause=0.5)], pose="arms_cross", x=1000)
    BY_NAME["s08_c"].bg = CORR
    C("s08_d", CORR, post_fx=[fx.fx_hands("rest")], cam=((1.0, 960, 500), (1.4, 960, 480)), ambience="wind", drone=True,
      lines=[M("廊下の先に、白い扉がいくつも並んでいる。", pause=0.3), M("扉の向こうから、声が聞こえる。", pause=0.5),
             Line("ほかの部屋の声", "おい、ここはどこだ!", color=(200, 200, 205), emotion="shout", pause=0.6)])
    C("s08_e", "BLACK", ambience=None, post_fx=[fx.ins_mirror], dur=6.0, sfx=[(0.8, "boom", 0.8), (2.6, "heartbeat", 0.8)],
      lines=[M("壁に、初めて鏡があった。", pause=0.3), M("俺は、自分の腕輪の裏を見た。", pause=0.4)])
    C("s08_f", CTRL, post_fx=[fx.fx_hands("mic"), fx.fx_blink(0.0, 0.8)], cam=((1.0, 960, 450), (1.1, 960, 430)), lead=1.4, tail=2.0,
      drone=True, fade_out=1.6,
      lines=[L("シオン", "目が覚めましたか。", pause=0.3), L("シオン", "ようこそ。ルールを説明します。", pause=1.0),
             L("シオン", "……私も、最初はそうでした。", emotion="whisper", pause=0.6)])
    C("s09_a", "BLACK", ambience=None, fade_in=0.8, fade_out=1.0, dur=8.0,
      post_fx=[fx_text("あなたは、自分が鬼だと", at=0.6, size=76, y=420), fx_text("気づけましたか?", at=0.6, size=76, y=530),
               fx_text("気づいた伏線を、コメントで教えてください。", at=3.0, size=48, y=700, color=(255, 220, 150))])
    return CUTS


def write_script():
    """カット定義から台本(script.md)を書き出す。"""
    cuts = build()
    out = ["# 第3話「鬼は、この中に」 台本(episode.py から自動生成)", "",
           "- `シオン(心)` は主人公の心の声。画面=シオンの目(POV)。", ""]
    for c in cuts:
        if c.memory:
            out.append(f"(回想: {c.name.split('_re')[0]})")
            continue
        for ln in c.lines:
            out.append(f"{(ln.speaker or 'ナレ')}: {ln.text}")
        if not c.lines and c.post_fx:
            out.append(f"({c.name})")
    p = ROOT / "prompts" / "oni_wa_kono_naka" / "script.md"
    p.write_text("\n".join(out) + "\n")
    print("script ->", p)


def main():
    if "--script" in sys.argv:
        render.VOICE = False
        write_script()
        return
    if "--no-voice" in sys.argv:
        render.VOICE = False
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
    out = concat(mp4s, OUT / "oni_wa_kono_naka_ep03.mp4")
    print("done ->", out)


if __name__ == "__main__":
    main()
