"""「命札」ゲーム1「押せば、3億。」中編のカット定義(prompts/oseba_ichioku/script.md の中編に対応)。

前編(episode.py)と同じ道具(C / lobby / close / booth / ins / title_card)で組み立てる。
使い方: python3 -m src.episodes.oseba_ichioku.episode --part=2 --anim --voicevox
並び順と文字は無関係(2026-12-15 ユーザー指摘)。ターンと文字の対応は、レイカの約束だけで決まる。
"""
from __future__ import annotations

from src.episodes.shiroi_koe.fx import fx_text

from . import episode as E
from . import fx
from .episode import ALL, BOOTH, C, CUTS, L, LOBBY, M, ORDER, V, booth, close, ins, lobby, title_card
from .fx import Board

# 6ターン目: ユキが看病のために1番目へ。ハルキの後ろはマコだけになる
ORDER6 = ["ユキ"] + [n for n in ORDER if n != "ユキ"]


def boards():
    b = Board()
    b1 = b.copy().red(1, "A").add("A", 3)
    b2 = b1.copy().red(2, "B").add("B", 3)
    b3 = b2.copy().red(3, "C").black(3, "D").add("D", 3)
    b4 = b3.copy().red(4, "D").black(4, "C").add("C", 3)
    b5 = b4.copy()
    b5.pot = 6                                   # 5ターン目は誰も押さず、繰り越し
    b6 = b5.copy().red(6, "F").black(6, "E").add("E", 6)
    b6.pot = 3
    return b3, b4, b5, b6


def build():
    CUTS.clear()
    b3, b4, b5, b6 = boards()

    # ---- B00 前回の振り返り ----------------------------------------------------------------
    booth("b00_a", [M("赤は「取る」。黒は「奪う」。", pause=0.2), M("赤が押されていないターンに黒を押せば、死ぬ。", pause=0.5)],
          hands="hover_black", lit=0.0, timer=False, lead=0.8, drone=True, sfx=[(0.2, "heartbeat", 0.6)])
    lobby("b00_b", [M("約束どおり、1人ずつ赤を押せば、全員助かる……はずだった。", pause=0.5)], wall=["……"])
    ins("b00_c", fx.ins_board(b3, "第3ターン 結果", turn_hl=3, hl=("C", "D")), lines=[M("俺の番は、Dに奪われた。", pause=0.8)],
        lead=0.6, drone=True, sfx=[(0.3, "boom", 0.6)])
    C("b00_d", "BLACK", ambience=None, dur=4.0, fade_in=0.3,
      post_fx=[fx_text("命札", size=90, y=330, color=(240, 200, 110)), fx_text("奪われた者は、奪うしかない。", at=0.5, size=110, y=520),
               fx_text("ゲーム1 【中編】", at=1.2, size=60, y=700, color=(220, 220, 230))],
      sfx=[(0.0, "boom", 0.9)])

    # ---- B01 Dは誰だ ------------------------------------------------------------------------
    close("b01_a", "レイカ", [L("レイカ", "Dの人。なんてことをしたの。", pause=0.4)], pose="point")
    close("b01_b", "ゴトウ", [L("ゴトウ", "ルール違反か? 違うよな。", pause=0.3),
                             L("ゴトウ", "「黒は押さない」? そんな約束、俺はしてねえ。", pause=0.4)], pose="arms_cross")
    close("b01_c", "レイカ", [L("レイカ", "あなた……!", pause=0.4)], pose="arms_cross")
    close("b01_d", "ゴトウ", [L("ゴトウ", "言っとくが、俺がDだなんて、一言も言ってねえぞ。", pause=0.3),
                             L("ゴトウ", "ただ、Cのやつが死のうが、俺の知ったこっちゃねえってだけだ。", pause=0.4)], pose="point")
    close("b01_e", "サワダ", [L("サワダ", "ひどい……。", pause=0.5)], pose="slump", eyes="sad")
    lobby("b01_f", [M("……ゴトウだ。ブースの前で、あいつは笑ってた。", pause=0.6)], board=b3, hands="receipt")

    # ---- B02 カイトの計算 --------------------------------------------------------------------
    lobby("b02_a", [M("俺の黒は、まだ1回残ってる。", pause=0.3),
                    M("次の4ターン目は、約束では、Dの番。Dが赤を押したら、黒で奪い返せる。", pause=0.5)], board=b3)
    ins("b02_b", fx.ins_order(ORDER, title="4ターン目", hl=("カイト", "ゴトウ")), lead=0.4,
        lines=[M("でも、俺は3番目。ゴトウは5番目。", pause=0.3), M("俺が入るとき、あいつはまだ押していない。光は、見えない。", pause=0.5)])
    booth("b02_c", [M("もし、Dが赤を押さなかったら……", pause=0.3), M("赤のないターンに黒を押した俺は、その場で死ぬ。", pause=0.6)],
          hands="rest", timer=False, drone=True)
    close("b02_d", "ゴトウ", [M("Dは、もう3億を持ってる。生き残りは、決まってる。", pause=0.3),
                             M("「Cが仕返しに来る」と読めば、赤を押さないだけで、俺を殺せる。", pause=0.5)], pose="arms_cross", eyes="down")
    lobby("b02_e", [M("でも、押さなければ、目の前の3億を見逃すことになる。", pause=0.3), M("……あいつに、それができるか?", pause=0.8)],
          board=b3, hands="receipt")

    # ---- B03 ジンの手品 ------------------------------------------------------------------------
    close("b03_a", "ジン", [L("ジン", "手品の種を、教えてやろうか。", pause=0.4)], pose="cards")
    ins("b03_b", fx.ins_coin, dur=3.6, sfx=[(0.9, "whoosh", 0.4), (2.8, "clink", 0.7)])
    close("b03_c", "ジン", [L("ジン", "客はな、右手をずっと見とる。わしが「こっちだ」と見せた方をな。", pause=0.3),
                           L("ジン", "人は、見たいものしか見ない。", pause=0.6)], pose="shrug")
    close("b03_d", "ジン", [], pose="fist", eyes="closed", dur=1.4, sfx=[(0.2, "thud", 0.25), (0.6, "thud", 0.2)])
    ins("b03_e", fx.ins_hanky, dur=2.0, drone=True)
    close("b03_f", "ジン", [L("ジン", "お前さんは、ゴトウに、何を見せる?", pause=0.8)], pose="relaxed")

    # ---- B04 カイトの嘘 -----------------------------------------------------------------------
    lobby("b04_a", [L("カイト", "……俺は、もう誰からも奪わない。", pause=0.4)], hands="rest", cam=((1.1, 400, 600), (1.12, 400, 600)))
    lobby("b04_b", [L("カイト", "奪われた俺が奪ったら、また誰かが死ぬ。そんなの、もうたくさんだ。", pause=0.3),
                    L("カイト", "俺は、このまま死ぬ。", pause=0.8)], poses={"ユキ": "hands_up"}, eyes={"サワダ": "sad"})
    close("b04_c", "ゴトウ", [L("ゴトウ", "……ふん。殊勝なこった。", pause=0.5)], pose="arms_cross", eyes="down")
    lobby("b04_d", [M("見せたいものを、見せろ。", pause=0.8)], who=[], hands="receipt", cam=((1.2, 960, 700), (1.25, 960, 720)))

    # ---- B05 4ターン目 --------------------------------------------------------------------------
    title_card("b05_t", "4ターン目", "約束では、Dの番")
    lobby("b05_a", [V("第4ターンを始めます。", pause=0.6)], wall=["TURN 4"], sfx=[(1.0, "door", 0.5)])
    booth("b05_b", [M("……光っていない。", pause=0.4), M("Dがゴトウなら、当然だ。あいつは、俺の後ろだ。", pause=0.4)],
          hands="rest", lead=0.8, sfx=[(0.0, "door", 0.5)])
    booth("b05_c", [M("ゴトウが赤を押せば、俺は3億を取り返す。", pause=0.3), M("押さなければ……俺は、ここで死ぬ。", pause=0.5)],
          hands=dict(pose="rest", to="hover_black", at=0.8, dur=1.2), timer_rate=0.6, drone=True,
          sfx=[(1.0, "heartbeat", 0.6), (2.2, "heartbeat", 0.6)])
    booth("b05_d", [M("あいつは、欲張りだ。目の前の3億を、見逃せない。", pause=0.6)], hands=dict(pose="hover_black", shake=3),
          drone=True, sfx=[(0.3, "heartbeat", 0.9), (1.3, "heartbeat", 0.9)])
    booth("b05_e", [], hands=dict(pose="hover_black", to="press_black", at=0.5, dur=0.25), black=0.75, dur=2.2,
          sfx=[(0.75, "thud", 1.0)], drone=True)
    lobby("b05_f", [M("押せ。赤を、押せ。", pause=1.0)], who=[], board=b3, lead=1.2, sfx=[(0.0, "door", 0.5), (1.6, "door", 0.6)],
          drone=True)

    # ---- B06 4ターン目の結果 ---------------------------------------------------------------------
    ins("b06_a", fx.ins_board(b4, "第4ターン 結果", turn_hl=4, hl=("C", "D"), reveal=1.6), dur=4.4,
        lines=[V("第4ターン、終了。", pause=2.6)], lead=0.3, sfx=[(0.2, "tick", 0.8), (1.6, "boom", 0.6)], drone=True)
    close("b06_b", "ゴトウ", [L("ゴトウ", "……てめえ。", pause=0.3), L("ゴトウ", "奪わねえって、言ったじゃねえか!", emotion="shout", pause=0.4)],
          pose="shout", shake=[(1.2, 1.6, 6)])
    lobby("b06_c", [L("カイト", "言っただけだ。", pause=0.6)], hands="rest", cam=((1.1, 400, 600), (1.12, 400, 600)))
    close("b06_d", "ハルキ", [L("ハルキ", "うわ、やり返した! かっけえ!", pause=0.4)], pose="hands_up")
    close("b06_e", "レイカ", [L("レイカ", "……これで、CもDも3億。プラスマイナス、ゼロね。", pause=0.4)], pose="arms_cross")
    close("b06_f", "ジン", [], pose="cards", dur=1.6)
    lobby("b06_g", [M("生きてる。", pause=0.4), M("でも……俺も、黒を押した。", pause=0.8)], board=b4, hands="receipt")

    # ---- B07 5ターン目 --------------------------------------------------------------------------
    title_card("b07_t", "5ターン目", "約束では、Eの番")
    ins("b07_a", fx.ins_board(b5, "第5ターン 結果", turn_hl=5, hl=("E",)), lead=0.3, sfx=[(0.2, "tick", 0.8)],
        lines=[V("第5ターン、終了。", pause=0.4), V("赤を押した方は、いませんでした。賞金3億円は、次のターンに繰り越します。", pause=0.3),
               V("第6ターンの賞金は、6億円です。", pause=0.8)])
    lobby("b07_b", [L("レイカ", "Eが……押さなかった?", pause=0.3),
                    L("サワダ", "こ、怖くなったんじゃ……。押したら、奪われるかもしれないから……。", pause=0.3),
                    L("ハルキ", "てことはさ、次の俺の番、6億!? ラッキー!", pause=0.4)], board=b5, poses={"ハルキ": "hands_up"})
    lobby("b07_c", [M("Eは今、0。このままなら、死ぬ。", pause=0.3), M("自分の番を、捨てた? ……どうして。", pause=0.8)],
          board=b5, hands="receipt")

    # ---- B08 6ターン目の前 -----------------------------------------------------------------------
    title_card("b08_t", "6ターン目", "約束では、Fの番")
    # 伏線#5: 画面の奥、マコがサワダに耳打ちする(内容は聞こえない)
    lobby("b08_a", [V("第6ターンを始めます。", pause=0.4), L("ハルキ", "いやー、次は俺の番で6億かー。何に使おっかなー。", pause=0.6)], board=b5)
    close("b08_b", "サワダ", [L("サワダ", "はっ……はっ……息が……。", emotion="sad", pause=0.4)], pose="slump", eyes="wide",
          shake=[(0.0, 2.0, 3)], sfx=[(0.1, "heartbeat", 0.7), (0.9, "heartbeat", 0.7)])
    close("b08_c", "ユキ", [L("ユキ", "サワダさん!? 過呼吸……! ゆっくり、ゆっくり息をして……!", pause=0.3)], pose="hands_up")
    close("b08_d", "ユキ", [L("ユキ", "すみません! 私、先に入らせてください! すぐ戻って、看病したいんです!", pause=0.4)], pose="cards")
    lobby("b08_e", [V("……承知しました。", pause=0.3), V("Hの方……失礼。8番目の方を、1番目にいたします。", pause=0.6)], wall=["……"])
    ins("b08_f", fx.ins_order(ORDER, title="6ターン目 ブースに入る順番", order2=ORDER6, at=0.8, hl=("ユキ",)), dur=3.4,
        sfx=[(0.8, "whoosh", 0.4)])

    # ---- B09 6ターン目の結果 ---------------------------------------------------------------------
    ins("b09_a", fx.ins_board(b6, "第6ターン 結果", turn_hl=6, hl=("E", "F"), blink=True), dur=4.2,
        lines=[V("第6ターン、終了。", pause=2.4)], lead=0.3, sfx=[(0.2, "tick", 0.8), (1.2, "boom", 1.0)], drone=True)
    close("b09_b", "レイカ", [L("レイカ", "……E。また、黒。", pause=0.3),
                             L("レイカ", "Eは5ターン目、自分の番を捨てて0だったのよ……! それなのに、外せば死ぬ黒を……。", pause=0.4)],
          pose="arms_cross")
    close("b09_c", "ジン", [L("ジン", "外さんと、分かっとったんじゃろうな。", pause=0.5)], pose="relaxed")
    close("b09_d", "ハルキ", [L("ハルキ", "……え。Fって……俺、なんだけど。", pause=0.3),
                             L("ハルキ", "待って。え? 俺、ちゃんと赤押したよ? 俺の番だよ?", pause=0.4)], pose="hands_up", eyes="wide")
    close("b09_e", "レイカ", [L("レイカ", "奪われたのよ。", pause=0.5)], pose="arms_cross", eyes="down")
    close("b09_f", "ハルキ", [L("ハルキ", "……マジ? 俺、死ぬの?", emotion="sad", pause=1.2)], pose="relaxed", eyes="sad")
    lobby("b09_g", [M("Eは、ハルキが赤を押したと、知っていた。", pause=0.4), M("……まさか。", pause=1.0)], board=b6, hands="receipt",
          drone=True)

    # ---- B10 視聴者への挑戦 ----------------------------------------------------------------------
    ins("b10_a", fx.ins_challenge, dur=8.4, sfx=[(0.1, "boom", 0.7)] + [(0.6 + i * 0.35, "tick", 0.5) for i in range(8)])

    # ---- B11 7ターン目(ハルキ) ------------------------------------------------------------------
    title_card("b11_t", "7ターン目", "約束では、Gの番")
    ins("b11_a", fx.ins_order(ORDER6, title="7ターン目 ブースに入る順番", order2=ORDER, at=0.6, hl=("ハルキ",)), dur=3.6,
        lines=[M("順番は、元に戻った。ハルキは、6番目。", pause=0.6)], lead=0.8, sfx=[(0.6, "whoosh", 0.4)])
    lobby("b11_b", [], who=[], dur=3.0, sfx=[(0.2, "door", 0.5), (2.2, "door", 0.6)])
    hk = dict(hands="rest", lit=0.0)
    booth("b11_c", [L("ハルキ", "……光ってんじゃん。", pause=0.3), L("ハルキ", "これ……前の誰かが、押したってこと?", pause=0.4)],
          lead=0.8, sfx=[(0.0, "door", 0.5)], **hk)
    booth("b11_d", [L("ハルキ", "押せば……俺、助かる……。", emotion="sad", pause=0.6)],
          hands=dict(pose="rest", to="hover_black", at=0.3, dur=1.2), lit=0.0, drone=True, sfx=[(0.6, "heartbeat", 0.8)])
    booth("b11_e", [], hands=dict(pose="hover_black", shake=4), lit=0.0, dur=2.8, drone=True, fade_out=1.0,
          sfx=[(0.3, "heartbeat", 0.9), (1.2, "heartbeat", 0.9), (2.0, "heartbeat", 1.0)])
    fx.chain_timers(CUTS)
    C("b11_f", "BLACK", ambience=None, dur=5.4, fade_in=0.4,
      post_fx=[fx_text("後編へ続く", size=90, y=420, color=(240, 200, 110)),
               fx_text("最後の黒は、誰のために。", at=1.0, size=76, y=600),
               fx_text("Eは誰? コメントで予想してください", at=2.4, size=44, y=780, color=(220, 220, 230))],
      sfx=[(0.0, "boom", 0.7)])
    return CUTS


__all__ = ["build", "ORDER6", "boards", "ALL", "BOOTH", "LOBBY", "E"]
