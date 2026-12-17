"""「命札」ゲーム1「押せば、3億。」後編のカット定義(prompts/oseba_ichioku/script.md の後編に対応)。

前編(episode.py)・中編(episode2.py)と同じ道具で組み立てる。
使い方: python3 -m src.episodes.oseba_ichioku.episode --part=3 --anim --voicevox
回想(fb)は、前編・中編で描いた3Dアニメのフレームをそのまま使い、回想フィルター(色を抜いて白い枠)をかける。
並び順と文字は無関係。カイトが知っている文字は、自分の C と、名乗った人(F=ハルキ、G=サワダ)と、
6ターン目に声が言いかけた「H の方」(=ユキ)だけ。
"""
from __future__ import annotations

from src.episodes.shiroi_koe.fx import fx_text

from . import fx
from .episode import ALL, BOOTH, C, CUTS, L, LOBBY, M, ORDER, ORDER0, V, booth, close, ins, lobby, title_card
from .episode2 import ORDER6, boards


def boards3():
    _, _, _, b6 = boards()
    b7 = b6.copy().red(7, "G").add("G", 3)
    b7.pot = 3
    b8 = b7.copy().red(8, "H").add("H", 3)
    b8.pot = 0
    bf = b8.copy()
    bf.gray = {"F"}
    return b6, b7, b8, bf


def fb(name, src, lines=(), start=0.0, bg=LOBBY, cam=None, post=(), **kw):
    """回想: src カットの3Dフレームを start 秒目から使う(新しく描かない)。"""
    kw.setdefault("ambience", None)
    c = C(name, bg, lines=list(lines), memory=True, post_fx=list(post), **kw)
    c.reuse = (src, start)
    c.reuse_cam = cam
    return c


def build():
    CUTS.clear()
    b6, b7, b8, bf = boards3()

    # ---- C00 前回の振り返り ----------------------------------------------------------------
    ins("c00_a", fx.ins_board(b6, "第6ターン 結果", turn_hl=6, hl=("E", "F")), lead=0.6, drone=True, sfx=[(0.3, "boom", 0.6)],
        lines=[M("Dに奪われ、俺は奪い返した。", pause=0.3), M("そして6ターン目。Eが、ハルキの6億を奪った。", pause=0.6)])
    fb("c00_b", "b11_d", [M("ハルキは0円。このまま終われば、死ぬ。", pause=0.6)], bg=BOOTH, start=0.8, drone=True,
       sfx=[(0.4, "heartbeat", 0.8)])
    fb("c00_c", "b11_e", [], bg=BOOTH, dur=2.0, drone=True, sfx=[(0.3, "heartbeat", 0.9), (1.2, "heartbeat", 0.9)])
    C("c00_d", "BLACK", ambience=None, dur=4.0, fade_in=0.3,
      post_fx=[fx_text("命札", size=90, y=330, color=(240, 200, 110)), fx_text("人は、見たいものしか見ない。", at=0.5, size=100, y=520),
               fx_text("ゲーム1 【後編】", at=1.2, size=60, y=700, color=(220, 220, 230))],
      sfx=[(0.0, "boom", 0.9)])

    # ---- C01 7ターン目の結果 --------------------------------------------------------------------
    lobby("c01_a", [], who=[], dur=2.4, sfx=[(0.2, "door", 0.6)])   # 3D: ハルキがブースから出てくる
    ins("c01_b", fx.ins_board(b7, "第7ターン 結果", turn_hl=7, hl=("G",), reveal=1.2), dur=3.6,
        lines=[V("第7ターン、終了。", pause=1.6)], lead=0.3, sfx=[(0.2, "tick", 0.8)])
    close("c01_c", "サワダ", [L("サワダ", "……ハルキさん。今、あなた……。", pause=0.4)], pose="relaxed", eyes="wide")
    close("c01_d", "ハルキ", [L("ハルキ", "ん? なにが?", pause=0.4)], pose="relaxed")
    close("c01_e", "サワダ", [L("サワダ", "Gは……私です。あなたは、私の後ろだった。", pause=0.4)], pose="cards")
    close("c01_f", "ハルキ", [L("ハルキ", "ああ。光ってたよ、ボタン。", pause=0.5)], pose="shrug")
    lobby("c01_g", [], dur=1.6, eyes={n: "wide" for n in ALL}, drone=True)
    close("c01_h", "ハルキ", [L("ハルキ", "押せば助かるって、分かってた。", pause=0.3),
                             L("ハルキ", "でも、黒を押したら、前の誰かが死ぬじゃん。", pause=0.3),
                             L("ハルキ", "誰だか分かんないやつ、殺せないって。", pause=0.5)], pose="relaxed")
    close("c01_i", "ハルキ", [L("ハルキ", "……そっか。おっさんだったんだ。", pause=0.3),
                             L("ハルキ", "娘さんの運動会、行ってあげなよ。", pause=0.6)], pose="relaxed")
    close("c01_j", "サワダ", [L("サワダ", "うっ……ううっ……。", emotion="sad", pause=0.8)], pose="slump", eyes="sad")

    # ---- C02 8ターン目 ------------------------------------------------------------------------
    title_card("c02_t", "8ターン目", "約束では、Hの番")
    lobby("c02_a", [V("第8ターンを始めます。", pause=0.3), M("6ターン目、声は言いかけた。", pause=0.5)], board=b7)
    fb("c02_b", "b08_e", [V("Hの方……失礼。", pause=0.6)])
    lobby("c02_c", [M("Hは、ユキさんだ。ユキさんは、いつも最後に入る。", pause=0.3),
                    M("ハルキはその前。光は、見えない。", pause=0.3),
                    M("でも、ハルキはどうせ0円だ。黒を押して外れても、失うものはない。", pause=0.3),
                    M("押せば、ユキさんの3億を、奪える。", pause=0.8)], board=b7, hands="receipt", drone=True)
    lobby("c02_d", [], who=[], dur=2.2, sfx=[(0.2, "door", 0.5), (1.7, "door", 0.6)])   # 3D: ハルキがブースに入る
    close("c02_e", "ハルキ", [L("ハルキ", "押してないよ。", pause=0.6)], pose="shrug", lead=0.6, sfx=[(0.0, "door", 0.5)])
    ins("c02_f", fx.ins_board(b8, "第8ターン 結果", turn_hl=8, hl=("H",), reveal=1.2, pot=False), dur=3.4,
        lines=[V("第8ターン、終了。", pause=1.4)], lead=0.3, sfx=[(0.2, "tick", 0.8)])
    close("c02_g", "ユキ", [L("ユキ", "……ありがとう。", emotion="whisper", pause=0.8)], pose="cards", eyes="down")
    ins("c02_h", fx.ins_board(b8, "最終結果", hl=("F",), pot=False), lead=0.3, post_fx=[fx.fx_count("05:00")],
        lines=[V("全ターン、終了です。", pause=0.3), V("これより、賞金のお譲りを受けつけます。", pause=0.2),
               V("終わりのベルは、5分後に鳴ります。", pause=0.8)], sfx=[(0.2, "tick", 0.8)])

    # ---- C03 謎解き(伏線回収) ------------------------------------------------------------------
    lobby("c03_a", [L("カイト", "Eが誰か、分かった。", pause=0.5)], board=b8, hands="rest", cam=((1.1, 400, 600), (1.12, 400, 600)))
    lobby("c03_b", [], board=b8, dur=1.4, eyes={n: "wide" for n in ALL})
    fb("c03_c", "a04_9", [L("カイト", "赤いボタンは、押されると、そのターンの間、ずっと光ってる。", pause=0.5)], bg=BOOTH, start=1.0,
       post=[fx.fx_ring(750, 470, 150, at=0.6, label="伏線①")])
    fb("c03_d", "a07_c", [L("カイト", "1ターン目、俺はブースの中で、この光を見た。", pause=0.5)], bg=BOOTH,
       post=[fx.fx_ring(640, 510, 190, at=0.6, label="伏線④")])
    lobby("c03_e", [L("カイト", "光が見えれば、前の誰かが赤を押したと分かる。", pause=0.3),
                    L("カイト", "だから、後から入る人ほど、安心して黒を押せる。", pause=0.5)], board=b8)
    close("c03_f", "レイカ", [L("レイカ", "……そういうこと。", pause=0.5)], pose="arms_cross")
    ins("c03_g", fx.ins_board(b6, "第6ターン 結果", turn_hl=6, hl=("E",), pot=False), lead=0.3,
        lines=[L("カイト", "6ターン目、Eは0だった。外せば死ぬ黒を、迷わず押した。", pause=0.3),
               L("カイト", "光を、見たからだ。", pause=0.6)])
    close("c03_h", "ジン", [L("ジン", "光を見んでも、ハルキの「俺の番」を信じれば、押せたじゃろ。", pause=0.5)], pose="relaxed")
    lobby("c03_i", [L("カイト", "ハルキが本当に押すかなんて、誰にも分からない。外れたら、即死だ。", pause=0.3),
                    L("カイト", "5ターン目、わざと自分の番を捨ててまで6億を作ったやつが、最後だけ賭けに出るはずがない。", pause=0.5)],
          board=b8)
    ins("c03_j", fx.ins_order(ORDER, title="いつもの順番", hl=("ハルキ", "マコ", "ユキ")), lead=0.3,
        lines=[L("カイト", "光が見えるのは、ハルキより後に入った人だけ。", pause=0.3),
               L("カイト", "いつもなら、ハルキの後は、マコさんとユキさん。", pause=0.5)])
    fb("c03_k", "b08_d", [L("カイト", "でも6ターン目、ユキさんはサワダさんの看病のために、1番目に入った。", pause=0.5)],
       post=[fx.fx_tag("伏線⑥", 1700, 120, color=(255, 210, 70), size=56)])
    ins("c03_l", fx.ins_order(ORDER, title="6ターン目 ブースに入る順番", order2=ORDER6, at=0.5, hl=("ハルキ", "マコ")), lead=1.6,
        sfx=[(0.5, "whoosh", 0.4)], post_fx=[fx.fx_tag("伏線⑦", 1700, 120, color=(255, 210, 70), size=56)],
        lines=[L("カイト", "ハルキの後に入ったのは……", pause=0.6), L("カイト", "マコさん、1人だけだ。", pause=0.8)], drone=True)
    lobby("c03_m", [], board=b8, dur=2.2, drone=True, sfx=[(0.3, "heartbeat", 0.8), (1.2, "heartbeat", 0.8)])   # 3D: 全員がマコを見る
    close("c03_n", "マコ", [L("マコ", "ちが……私、そんな……。", emotion="sad", pause=0.6)], pose="hands_up", eyes="sad")
    fb("c03_o", "a05_d", [L("カイト", "マコさんは、最初から、後ろに並びたがってた。", pause=0.4)],
       post=[fx.fx_tag("伏線②", 1700, 120, color=(255, 210, 70), size=56)])
    ins("c03_p", fx.ins_order(ORDER0, title="封筒を受け取る列", order2=ORDER, at=0.5, hl=("マコ",)), memory=True, lead=0.4,
        post_fx=[fx.fx_tag("伏線③", 1700, 120, color=(255, 210, 70), size=56)], sfx=[(0.5, "whoosh", 0.4)],
        lines=[L("カイト", "ルールの説明で光るボタンを見て、後ろほど得だと、気づいたんだ。", pause=0.5)])
    close("c03_q", "サワダ", [L("サワダ", "……6ターン目の前、マコさんに、言われたんです。", pause=0.3),
                             L("サワダ", "「サワダさん、次、狙われてますよ」って。", pause=0.3),
                             L("サワダ", "それで、息が、できなくなって……。", emotion="sad", pause=0.5)], pose="slump", eyes="sad")
    fb("c03_r", "b08_a", [], dur=3.0, cam=((1.0, 960, 540), (2.2, 1164, 585)),
       post=[fx.fx_ring(960, 540, 260, at=1.6, label="伏線⑤")], sfx=[(1.6, "whoosh", 0.4)])
    lobby("c03_s", [L("カイト", "ユキさんが光を見たら、ユキさんも黒を押すかもしれない。", pause=0.2),
                    L("カイト", "黒が2人なら、横取りは失敗だ。", pause=0.4)], board=b8)
    lobby("c03_t", [L("カイト", "だから、サワダさんを怖がらせて、看護師のユキさんを、列から外した。", pause=0.3),
                    L("カイト", "ハルキの後ろを、自分1人にするために。", pause=0.8)], board=b8, drone=True)

    # ---- C04 マコの本性 ------------------------------------------------------------------------
    lobby("c04_a", [], board=b8, dur=2.4, post=[fx.fx_count("03:40")], drone=True)
    close("c04_b", "マコ", [], pose="relaxed", eyes="sad", dur=3.0, drone=True)        # 3D: 泣き顔 → 顔を上げて、目が笑う
    close("c04_c", "マコ", [L("マコ", "……光のこと、気づいてたんだ。", pause=0.3), L("マコ", "私しか、知らないと思ってた。", pause=0.5)],
          pose="relaxed")
    close("c04_d", "マコ", [L("マコ", "レイカさんの約束、すごくよかった。みんな信じて、自分の番に、赤を押してくれるから。", pause=0.3),
                           L("マコ", "赤が押されるって分かってる番の後ろに並べば、黒は、絶対に外れない。", pause=0.4)], pose="cards")
    close("c04_e", "マコ", [L("マコ", "私は、何も賭けてない。", pause=0.6)], pose="relaxed")
    close("c04_f", "レイカ", [L("レイカ", "……ハルキさんを、殺すのよ。", pause=0.5)], pose="arms_cross")
    close("c04_g", "マコ", [L("マコ", "うん。", pause=0.8)], pose="relaxed")
    fb("c04_h", "b03_c", [L("ジン", "人は、見たいものしか見ない。", pause=0.5)], start=4.0,
       post=[fx.fx_tag("伏線⑧", 1700, 120, color=(255, 210, 70), size=56)])
    close("c04_i", "ジン", [L("ジン", "わしらはみんな、泣いとるお嬢ちゃんを、見とった。", pause=0.6)], pose="shrug")

    # ---- C05 マコの動機 ------------------------------------------------------------------------
    close("c05_a", "レイカ", [L("レイカ", "3億を、ハルキさんに譲って。それで、ハルキさんは助かる。", pause=0.5)], pose="point")
    ins("c05_b", fx.ins_photo, lines=[L("マコ", "弟が、ここの運営に、連れていかれた。", pause=0.5)], lead=0.6)
    lobby("c05_c", [V("Eの方。弟様のお迎えには、3億円をいただきます。", pause=0.8)], board=b8)
    close("c05_d", "マコ", [L("マコ", "……6億あって、やっと足りるの。私の命と、弟の命。", pause=0.3),
                           L("マコ", "3億を手放したら、弟は、帰ってこない。", pause=0.5)], pose="cards", eyes="down")
    close("c05_e", "マコ", [L("マコ", "責めたいなら、責めていいよ。", pause=0.3), L("マコ", "……譲らない。", pause=0.8)], pose="relaxed",
          post_fx=[fx.fx_count("02:30")])

    # ---- C06 譲る -------------------------------------------------------------------------------
    ins("c06_a", fx.ins_board(b8, "", hl=("F",), pot=False), dur=2.2, drone=True)
    lobby("c06_b", [M("俺が、3億をハルキに譲れば……ハルキは助かる。", pause=0.4), M("俺が、死ぬ。", pause=0.8)],
          board=b8, hands="receipt", drone=True, sfx=[(0.3, "heartbeat", 0.8)])
    lobby("c06_c", [M("一度は奪われた3億だ。命がけで、取り返した3億だ。", pause=0.6), M("……渡せない。", pause=1.0)],
          board=b8, hands="receipt", drone=True)
    lobby("c06_d", [], board=b8, dur=2.4, eyes={n: "down" for n in ALL}, drone=True)   # 3D: 全員が目をそらす
    close("c06_e", "ハルキ", [L("ハルキ", "……ま、そうだよな。", pause=0.6)], pose="relaxed")
    ins("c06_f", fx.ins_count(30), dur=1.4, sfx=[(0.1, "tick", 0.8)])
    close("c06_g", "ハルキ", [L("ハルキ", "なあ、カイト。", pause=0.6)], pose="relaxed")
    lobby("c06_h", [], board=b8, dur=1.4, cam=((1.1, 400, 600), (1.12, 400, 600)))   # 3D: カイトの寄り(言葉が出ない)
    close("c06_i", "ハルキ", [L("ハルキ", "いい撮れ高だったろ?", pause=0.8)], pose="shrug")
    ins("c06_j", fx.ins_count(3, 1, tick_at=0.2), dur=3.2, sfx=[(0.2 + i, "tick", 1.0) for i in range(3)], drone=True)
    C("c06_k", "BLACK", ambience=None, dur=3.0, sfx=[(0.1, "bell", 1.0)])
    lobby("c06_l", [], board=b8, dur=3.6, sfx=[(0.6, "crash", 0.7), (0.7, "thud", 0.9)])   # 3D: 床が抜ける
    ins("c06_m", fx.ins_burn(), dur=3.2, sfx=[(0.6, "flame", 0.9)])
    ins("c06_n", fx.ins_board(bf, "最終結果", pot=False), dur=3.6, fade_out=0.6)

    # ---- C07 最後の一撃 -------------------------------------------------------------------------
    lobby("c07_a", [V("第1ゲーム、終了です。生存者、7名。", pause=0.4),
                    V("なお、本ゲームにおいて、ルール違反は、ございませんでした。", pause=0.8)], board=bf, lead=0.8)
    close("c07_b", "マコ", [L("マコ", "渡せなかったね。……私と、おんなじ。", emotion="whisper", pause=0.8)], pose="relaxed")
    lobby("c07_c", [], board=bf, dur=2.6, drone=True)   # 3D: サワダが、ハルキの立っていた床を見つめる
    close("c07_d", "ユキ", [M("6ターン目、ユキさんが列を外れなければ、マコは黒を押せなかった。", pause=0.4),
                           M("……偶然、なのか?", pause=1.4)], pose="cards", drone=True)       # 3D: ユキが振り向き、やさしく笑う
    ins("c07_e", fx.ins_monitor, lead=0.6, sfx=[(0.0, "static", 0.4)],
        lines=[V("第2ゲームは、明日の夜。", pause=0.3), V("新しい参加者を、おひとり、お迎えします。", pause=0.8)])
    lobby("c07_f", [M("誰も、信じちゃいけない。", pause=0.6), M("……俺自身も。", pause=1.2)], board=bf, hands="receipt",
          fade_out=1.0, drone=True)
    C("c07_g", "BLACK", ambience=None, dur=7.0, fade_in=0.4,
      post_fx=[fx_text("命札 ゲーム1", size=70, y=300, color=(240, 200, 110)), fx_text("押せば、3億。 ―完―", at=0.6, size=110, y=460),
               fx_text("あなたは、何個の伏線に気づけた?", at=2.2, size=64, y=680, color=(255, 200, 120)),
               fx_text("コメントで教えてください", at=3.4, size=48, y=800, color=(220, 220, 230))],
      sfx=[(0.0, "boom", 0.7)])
    return CUTS


__all__ = ["build", "boards3"]
