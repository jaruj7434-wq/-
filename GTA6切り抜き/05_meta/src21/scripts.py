"""src21(iRunYew 配信 2026-12-11)から作るショート。
python3 -I scripts.py で各 <key>_edit.json を書き出す(narr は ../../03_edit/narr21/<key>/lineN.mp3)。
clips は各 c21_<N>.mp4 内の秒数。[開始, 終了(, 速度)]
ナレーション: VOICEVOX 0.26.2 四国めたん ノーマル(speaker=2)speedScale=1.1(読み上げ係セッションで合成)"""
import json, os
D = os.path.dirname(os.path.abspath(__file__))
SRC = "https://www.youtube.com/watch?v=MjWQrodpaH4"
S = {}
def short(key, clip, title, hook, hook_big, lines):
    S[key] = dict(clip=clip, title=title, hook=hook, hook_big=hook_big, lines=lines)

short("shorefront", 590, "銀行強盗で8.5万ドル", ["変装して", "銀行強盗!"], "8.5万ドル", [
 ("変装して銀行に乗り込み、奪った額はなんと8万5千ドル!", [[118,126]], None, None),
 ("舞台はオーシャンビーチの銀行「ショアフロント」。", [[8,14],[18,24]], "ターゲット", "銀行/ショアフロント"),
 ("銃を向けて従業員をおとなしくさせたら、窓口の現金を回収。", [[36,44],[48,55]], "STEP 1", "従業員を制圧/窓口の現金"),
 ("札束には「マーク付き紙幣」の表示。", [[56,64],[64,70]], "注意", "マーク付き/紙幣"),
 ("金庫の扉には爆弾をセットして吹き飛ばします。", [[86,92],[108,114]], "STEP 2", "金庫の扉を/爆破!"),
 ("金庫の中は貸金庫がずらり。", [[114,121]], "STEP 3", "貸金庫を/根こそぎ"),
 ("所持金は一気に8万5千ドル超え。", [[124,132],[132,140]], "結果", "8万5千ドル/超え!"),
 ("外に出ると、すでに警察が待ち構えていました。", [[142,150]], "まさかの", "外は/警察だらけ!"),
])
short("disguise", 590, "着替えて逃走", ["警察に囲まれても", "着替えるだけで脱出!?"], "変装逃走", [
 ("警察に囲まれた銀行から、着替えるだけで脱出!?", [[192,198]], None, None),
 ("銀行の外は警察だらけ。", [[144,150],[150,158]], "状況", "ジェイソンが/警察を引きつける"),
 ("物陰で服を着替えて、銃もしまえば変装完了。", [[158,166]], "STEP 1", "服を着替えて/変装完了"),
 ("奪った現金のバッグは車のトランクへ。", [[166,172]], "STEP 2", "バッグは/トランクへ"),
 ("窓を割って車を盗み、そのまま駐車場の出口へ。", [[172,180],[182,190]], "STEP 3", "車を盗んで/出口へ"),
 ("出口の目の前にパトカー。", [[190,200]], "ポイント", "服を変えれば/気づかれない"),
 ("配信者は悔しがります。", [[200,208],[212,220]], "反省", "スロープから/飛べばよかった"),
 ("雨の中、赤いスーパーカーに乗り換え。", [[226,236]], "STEP 4", "赤いスーパーカーに/乗り換え"),
 ("最後はガス欠寸前で路地裏へ。", [[262,268],[280,290]], "結果", "警察を/振り切った!"),
])
NARR_START, NARR_END = {}, {}

def write_configs():
    for key, s in S.items():
        segs = []
        for i, (narr, clips, l1, l2) in enumerate(s["lines"]):
            seg = {"narr": f"../../03_edit/narr21/{key}/line{i+1}.mp3", "clips": clips, "game_audio": False}
            if (key, i + 1) in NARR_START: seg["narr_start"] = NARR_START[(key, i + 1)]
            if (key, i + 1) in NARR_END: seg["narr_end"] = NARR_END[(key, i + 1)]
            if l1: seg["l1"] = l1
            if l2 and i > 0: seg["l2"] = l2
            segs.append(seg)
        cfg = {"name": f"20261214_gta6_{key}", "source": SRC, "source_clip": f"01_download/src21/c21_{s['clip']}.mp4",
               "narration": "VOICEVOX:四国めたん(ノーマル, speedScale 1.1)",
               "style": "pro", "narr_speed": 1.0, "gap": 0.22, "game_vol": 0.0, "x": 0.5,
               "pre_crop": [0, 81, 990, 557],
               "title": ["GTA6", s["title"]], "hook": s["hook"], "hook_big": s["hook_big"],
               "hook_big_size": 200, "hook_big_y": 1320, "hook_scale": 0.62, "hook_y": 1630,
               "hook_big_size_h": 190, "hook_big_y_h": 800, "hook_scale_h": 0.7, "hook_x_h": "right", "hook_y_h": 70,
               "outro": ["元動画は", "概要欄から!"], "outro_sec": 0.01,
               "credit": "素材: iRunYew (YouTube / CC BY) / VOICEVOX:四国めたん", "segments": segs}
        with open(os.path.join(D, f"{key}_edit.json"), "w", encoding="utf-8") as f:
            json.dump(cfg, f, ensure_ascii=False, indent=1)

if __name__ == "__main__":
    write_configs()
    print(len(S), "shorts")
