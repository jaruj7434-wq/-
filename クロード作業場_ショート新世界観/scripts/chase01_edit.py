"""逃げろ 新シリーズ 第1話（黄金の田舎×巨大な案山子）：冒頭スロー・指の合図・テロップ・音・エンドカード・書き出し

  python3 chase01_edit.py final <Higgsfieldの本番mp4> <出力mp4>          （END_LINE / GAME_LINE でYouTube版）
  python3 chase01_edit.py preview <Higgsfieldの本番mp4> <出力png> τ1 τ2 ...   （出力の秒）

秒数はすべて「生成映像の秒」（3D下書き v15 の出力の秒と同じ）。指の合図は生成映像をコマ送りして、実際に越える瞬間に合わせた。
分かれ道：左の踏切を選んで、そのまま逃走成功。
"""
import math, os, subprocess, sys, tempfile, wave
import numpy as np
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import overlay_cinematic as OV
import real_breath as RB
from overlay_cinematic import text_img, place, glitch, fade, ease, title, finger_cue, flash, WHITE, RED
from final_edit import run, probe_dur
from ep8_edit import swipe_cue, bandnoise, _band

W, H, FPS, SR = 1080, 1920, 30, 44100
VDUR = 28.375                       # 生成映像の長さ
# ---------------- 生成映像の中の出来事（コマ送りで確認） ----------------
T_FACE = 0.82                       # 案山子の顔が目の前いっぱい
T_WHIP = 0.95                       # カメラが前へ振り戻る
RUN1 = 1.0
T_ROLL = 2.8                        # 藁ロールが右をかすめる → 左へ
T_RACK = 4.5                        # はざかけをくぐる
T_POLE_FALL = (5.0, 5.7)            # 案山子が電柱をなぎ倒す
T_POLE = 6.5                        # 倒れた電柱を跳び越える
T_SLAM = 8.4                        # 手が田んぼに叩きつけられる → 左へ
T_BRIDGE = 10.25                    # 用水路の板橋を跳び越える
T_GRASS = 12.0                      # ススキの藪を突き抜ける
SLOW = (13.42, 16.02)               # 分かれ道（映像の中でスロー）
T_TURN = 15.82                      # 左の道へ
T_TRUCK = 18.05                     # 軽トラが横切る → 右へ
T_DUCK = 20.5                       # 遮断機をくぐる
T_ARR = 22.3
T_GIANT = 23.55                     # 振り返ると巨大な案山子と電車
T_HIT = 23.95                       # 電車が激突 → 金色の粉に
T_SUCCESS = 25.6                    # 空撮 → 逃走成功。
DUR = T_SUCCESS + 5.6               # 生成映像のあとは最後のコマで止めてゆっくり寄る（エンドカード）
CUES = [(T_ROLL, "left"), (T_RACK, "duck"), (T_POLE, "jump"), (T_SLAM, "left"), (T_BRIDGE, "jump"), (T_TRUCK, "right"), (T_DUCK, "duck")]

# ---------------- 冒頭だけ0.7倍スロー ----------------
IA0, IA1, RATE_A = 0.0, 0.88, 0.7
EXTRA = (IA1 - IA0) * (1 / RATE_A - 1)
DUR_OUT = DUR + EXTRA
def to_out(t): return t + (min(max(t, IA0), IA1) - IA0) * (1 / RATE_A - 1)
def to_story(tau):
    if tau < IA1 / RATE_A: return tau * RATE_A
    return tau - EXTRA

GOLD = (255, 214, 120); GGLOW = (170, 90, 0)


def overlay(img, tau, debug=False):
    t = to_story(tau)
    img = img.convert("RGBA")
    d = ImageDraw.Draw(img)
    img.alpha_composite(OV.VIGNETTE)
    # 冒頭（フック）：振り返ると、巨大な案山子の顔が目の前へ
    title(img, t, "夕焼けの、田んぼ道。", 0.03, 0.42, y=330, size=72, weight="Bold")
    title(img, t, "……案山子が、動いた。", 0.44, T_FACE + 0.12, y=330, size=72, weight="Black", fill=(255, 200, 160))
    if 0.1 <= t < T_FACE + 0.05:
        ta = to_out(t); u = ta - to_out(0.1); a = fade(ta, to_out(0.1), to_out(T_FACE + 0.05), 0.2, 0.15)
        jit = int(np.random.default_rng(int(ta * 60)).integers(-8, 9)) if u < 0.3 else 0
        glitch(img, text_img("指を動かして、回避しろ！", "Black", 74, (255, 230, 90), 0.1, 0.9, glow=(255, 120, 0)),
               W / 2 + jit, 1420, a, 1.15 - 0.15 * ease(u * 4), int(10 * max(0, 1 - u * 3)))
        place(img, text_img("跳ぶ・しゃがむ・左右によける", "Bold", 40, WHITE, 0.2, 0.9), W / 2, 1530, fade(ta, to_out(0.1) + 0.4, to_out(T_FACE + 0.05), 0.25, 0.15))
    flash(img, t, T_FACE - 0.04, 0.12, (255, 240, 220), 170)
    title(img, t, "逃げろ", RUN1 + 0.02, CUES[0][0] - 1.0, y=330, size=104, weight="Black")
    # 指の合図（跳ぶ・しゃがむ・左右）
    for i, (et, k) in enumerate(CUES):
        prev = CUES[i - 1][0] if i else None
        if k in ("jump", "duck"): finger_cue(img, t, et, k, prev)
        else: swipe_cue(img, t, et, k, prev)
    # 上のテロップ（合図の文字とは別の高さ。時間も重ねない）
    title(img, t, "藁ロールが転がってくる！", CUES[0][0] - 0.95, CUES[0][0] + 0.25, y=330, size=70, weight="Black", fill=GOLD)
    title(img, t, "稲を干す竿、くぐれ！", T_RACK - 0.85, T_RACK + 0.25, y=330, size=70, weight="Black")
    title(img, t, "電柱をなぎ倒した！", T_POLE_FALL[0], T_POLE - 0.75, y=330, size=76, weight="Black", fill=(255, 160, 140))
    title(img, t, "叩きつけてくる！", T_SLAM - 0.9, T_SLAM + 0.3, y=330, size=80, weight="Black", fill=(255, 160, 140))
    title(img, t, "板橋が、崩れる！", T_BRIDGE - 0.85, T_BRIDGE + 0.3, y=330, size=76, weight="Black")
    if T_GRASS - 0.7 <= t < T_GRASS + 0.45:
        u = t - (T_GRASS - 0.7); a = fade(t, T_GRASS - 0.7, T_GRASS + 0.45, 0.1, 0.2)
        glitch(img, text_img("突っ込め！", "Black", 150, WHITE, 0.1, 0.85, glow=GGLOW), W / 2, 1000, a, 1.2 - 0.2 * ease(u * 3), int(10 * max(0, 1 - u * 3)))
    # 分かれ道（映像の中のスロー）
    if SLOW[0] <= t < T_TURN:
        a = fade(t, SLOW[0], T_TURN, 0.25, 0.15)
        img.alpha_composite(Image.new("RGBA", (W, H), (0, 0, 0, int(60 * a))))
        title(img, t, "どっちに逃げる？", SLOW[0], T_TURN, y=360, size=88, weight="Black", sub="コメントで答えて")
        place(img, text_img("← 踏切", "Bold", 64, WHITE, 0.1), 230, 1180, a)
        place(img, text_img("鳥居 →", "Bold", 64, WHITE, 0.15), 850, 1180, a)
    title(img, t, "左の踏切へ！", T_TURN + 0.05, CUES[5][0] - 1.0, y=330, size=88, weight="Black")
    title(img, t, "軽トラが飛び出してきた！", CUES[5][0] - 0.95, CUES[5][0] + 0.3, y=330, size=66, weight="Black", fill=GOLD)
    title(img, t, "遮断機が下りてくる！", T_DUCK - 0.85, T_DUCK + 0.3, y=330, size=72, weight="Black", fill=(255, 150, 150))
    title(img, t, "渡りきった。……振り返ると", T_ARR - 0.6, T_GIANT, y=330, size=64, weight="Bold")
    if T_GIANT <= t < T_SUCCESS - 0.3:
        u = t - T_GIANT
        glitch(img, text_img("電車が、激突した！" if t >= T_HIT else "すぐ後ろに！", "Black", 96, (255, 200, 160), 0.08, 0.85, glow=(160, 40, 0)),
               W / 2, 420, fade(t, T_GIANT, T_SUCCESS - 0.3, 0.05, 0.3), 1.15 - 0.15 * ease((t - (T_HIT if t >= T_HIT else T_GIANT)) * 4), int(10 * max(0, 1 - u * 3)))
    flash(img, t, T_HIT, 0.25, (255, 230, 170), 200)
    if t >= T_SUCCESS:                                  # 空撮を暗く沈めて → 逃走成功。 → エンドカード
        k = min(1, (t - T_SUCCESS) / 0.6)
        img.alpha_composite(Image.new("RGBA", (W, H), (0, 0, 0, int(165 * k))))
        a = fade(t, T_SUCCESS + 0.3, DUR + 1, 0.4, 0.1)
        place(img, text_img("逃走成功。", "Black", 116, (255, 255, 255), 0.12, glow=GGLOW), W / 2, 820, a)
        place(img, text_img("案山子は、金色の砂になって消えた。", "Medium", 44, (240, 228, 210), 0.05), W / 2, 960, fade(t, T_SUCCESS + 1.0, DUR + 1, 0.4, 0.1))
        place(img, text_img(os.environ.get("END_LINE", "フォローして次回に備えよ。"), "Medium", 50, (240, 228, 210), 0.12), W / 2, 1090, fade(t, T_SUCCESS + 1.7, DUR + 1, 0.4, 0.1))
        if t >= T_SUCCESS + 2.3:                       # ゲーム版への案内（リンクから遊べる）
            a = fade(t, T_SUCCESS + 2.3, DUR + 1, 0.35, 0.1); pulse = 1.0 + 0.04 * math.sin((t - T_SUCCESS) * 6)
            place(img, text_img("「逃げろ」ゲーム配信開始", "Black", 64, GOLD, 0.12, glow=GGLOW), W / 2, 1270, a, pulse)
            place(img, text_img(os.environ.get("GAME_LINE", "▶ プロフィールのリンクから遊べます"), "Bold", 46, (255, 255, 255), 0.12, glow=GGLOW), W / 2, 1365, a)
    if debug:
        d = ImageDraw.Draw(img)
        d.text((W - 40, 70), f"{tau:5.2f}s (t={t:5.2f})", font=OV.font("Bold", 30), fill=(255, 255, 255), anchor="rm")
    return img


def shake(img, tau):
    t = to_story(tau)
    for t0, amp in ((T_FACE - 0.04, 24), (T_POLE_FALL[1], 14), (T_SLAM, 22), (T_HIT, 30)):
        if t0 <= t < t0 + 0.6:
            kk = math.exp(-(t - t0) * 6) * amp
            img = img.transform(img.size, Image.AFFINE, (1, 0, math.sin(t * 90) * kk, 0, 1, math.cos(t * 77) * kk))
    if t > VDUR - 0.6:                                  # 映像が終わったら最後のコマへゆっくり寄る
        z = 1 + 0.08 * ease((t - (VDUR - 0.6)) / (DUR - VDUR + 0.6))
        x0 = (W - W / z) / 2; y0 = (H - H / z) * 0.45
        img = img.crop((int(x0), int(y0), int(x0 + W / z), int(y0 + H / z))).resize((W, H), Image.BICUBIC)
    return img


# ---------------- 音 ----------------
def tt(s): return np.arange(int(s * SR)) / SR
def thud(r, dur=0.3, f=65, g=14):
    q = tt(dur); return (np.sin(2 * np.pi * f * q) + r.normal(0, 0.5, len(q))) * np.exp(-q * g)
def whoosh(r, dur=0.45, lo=500, hi=4000):
    q = tt(dur); return bandnoise(r, dur, lo, hi) * np.sin(np.pi * q / dur) ** 2
def creak(r, dur=0.8, f0=110):
    """巨大な案山子の木のきしみ"""
    q = tt(dur); f = f0 + 40 * np.sin(2 * np.pi * 2.3 * q) + 25 * np.sin(2 * np.pi * 7.1 * q)
    s = np.sign(np.sin(2 * np.pi * np.cumsum(f) / SR)) * 0.4 + np.sin(2 * np.pi * np.cumsum(f * 2.01) / SR) * 0.3
    return np.convolve(s * np.sin(np.pi * q / dur) ** 0.6, np.ones(8) / 8, mode="same") + bandnoise(r, dur, 300, 2500) * 0.25 * np.sin(np.pi * q / dur)


def music(total, r):
    """オリジナルの劇伴：低いドローン＋太鼓のような打ち込み（110BPM）＋上で鳴る和音。分かれ道で薄く、激突の前で止まる"""
    tx = np.arange(int(total * SR)) / SR; out = np.zeros_like(tx)
    out += (np.sin(2 * np.pi * 55 * tx) + 0.5 * np.sin(2 * np.pi * 82.4 * tx) + 0.3 * np.sin(2 * np.pi * 110 * tx * (1 + 0.002 * np.sin(tx)))) * 0.35
    beat = 60 / 110; b = RUN1
    k = 0
    while b < total:
        q = tt(0.5); j = min(len(out), int(b * SR) + len(q)); i = int(b * SR)
        hit = (np.sin(2 * np.pi * (48 + 60 * np.exp(-q * 30)) * q) * np.exp(-q * 7) + bandnoise(r, 0.5, 80, 600) * np.exp(-q * 18) * 0.4)
        out[i:j] += hit[: j - i] * (1.0 if k % 2 == 0 else 0.55)
        if k % 4 == 3:                                   # ハイハット代わりのシャッ
            out[i:j] += bandnoise(r, 0.5, 5000, 11000)[: j - i] * np.exp(-q[: j - i] * 40) * 0.25
        b += beat / 2 if k % 8 in (6, 7) else beat; k += 1
    for t0, ch in ((RUN1, (220, 261.6, 329.6)), (RUN1 + 8.7, (196, 246.9, 329.6)), (RUN1 + 17.4, (174.6, 220, 293.7))):   # ゆっくり変わる和音
        q = tt(8.7); i = int(t0 * SR); j = min(len(out), i + len(q))
        pad = sum(np.sin(2 * np.pi * f * q) for f in ch) / 3 * np.sin(np.pi * q / 8.7) ** 0.5
        out[i:j] += pad[: j - i] * 0.35
    return out / (np.abs(out).max() + 1e-9)


def chime(dur=3.5):
    q = tt(dur)
    return sum(np.sin(2 * np.pi * f * q) * np.exp(-q * (1.2 + 0.4 * n)) for n, f in enumerate((523.3, 659.3, 784, 1046.5))) / 4


def hf_track(src, total):
    tmp = tempfile.mktemp(suffix=".wav")
    run(["ffmpeg", "-v", "error", "-y", "-i", src, "-vn", "-ac", "1", "-ar", str(SR), tmp])
    with wave.open(tmp) as wf: x = np.frombuffer(wf.readframes(wf.getnframes()), np.int16).astype(float) / 32768
    os.remove(tmp)
    out = np.zeros(int(total * SR)); m = min(len(x), len(out)); out[:m] = x[:m]
    f = int(0.8 * SR); e = min(m, int(VDUR * SR)); out[max(0, e - f):e] *= np.linspace(1, 0.35, e - max(0, e - f)); out[e:] = 0
    return out / (np.abs(out).max() + 1e-9)


def make_audio(path, src):
    n = int(DUR * SR); r = np.random.default_rng(1)
    tx = np.arange(n) / SR
    sfx = np.zeros(n)
    def add(t0, sig, g=1.0, buf=None):
        b = sfx if buf is None else buf
        i = int(t0 * SR); j = min(n, i + len(sig))
        if 0 <= i < n: b[i:j] += sig[: j - i] * g
    # 夕方の田んぼ：風・虫の声（ずっと）
    amb = bandnoise(r, DUR, 80, 1200) * 0.25 + bandnoise(r, DUR, 3800, 5200) * 0.06 * (1 + np.sin(2 * np.pi * 9 * tx))
    # 冒頭：木のきしみ → 顔が迫る
    add(0.0, creak(r, 0.9, 95), 0.9); add(T_FACE - 0.05, thud(r, 0.6, 45, 5), 0.9)
    add(T_WHIP - 0.05, whoosh(r, 0.4, 600, 6000), 0.8)
    # 巨大な案山子の足音（地響き）ときしみ・カラス
    s = RUN1 + 0.6; k = 0
    while s < T_HIT:
        if not (SLOW[0] < s < SLOW[1]):
            add(s, thud(r, 0.7, 38, 5), 0.55)
            if k % 3 == 1: add(s + 0.1, creak(r, 0.7, 90 + 20 * (k % 4)), 0.35)
        s += 1.25; k += 1
    # 合図ごとの音
    for et, kk in CUES:
        w = tt(0.4)
        if kk in ("jump", "duck"):
            f = (300 + 900 * w / 0.4) if kk == "jump" else (900 - 700 * w / 0.4)
            add(et - 0.2, np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-w * 5), 0.25)
        add(et - 0.15, whoosh(r, 0.5), 0.6); add(et + 0.08, thud(r, 0.15, 80, 25), 0.3)
    add(T_ROLL - 0.6, bandnoise(r, 1.2, 60, 500) * np.sin(np.pi * tt(1.2) / 1.2), 0.8)                     # 藁ロールのゴロゴロ
    add(T_POLE_FALL[0], creak(r, 0.7, 70), 0.6)
    add(T_POLE_FALL[1] - 0.05, thud(r, 0.8, 50, 6) + bandnoise(r, 0.8, 800, 6000) * np.exp(-tt(0.8) * 6) * 0.6, 0.9)   # 電柱がメキッ、ドーン
    add(T_SLAM, thud(r, 1.0, 35, 4), 1.0); add(T_SLAM + 0.02, bandnoise(r, 0.8, 200, 3000) * np.exp(-tt(0.8) * 5), 0.5)
    add(T_BRIDGE - 0.15, bandnoise(r, 0.25, 1500, 7000) * np.exp(-tt(0.25) * 20), 0.7)                 # 板が割れる
    add(T_BRIDGE + 0.15, bandnoise(r, 0.7, 400, 5000) * np.exp(-tt(0.7) * 5), 0.5)                     # 水しぶき
    add(T_GRASS - 0.25, bandnoise(r, 0.9, 1500, 8000) * np.sin(np.pi * tt(0.9) / 0.9), 0.7)            # ススキをかき分ける
    q = tt(SLOW[1] - SLOW[0]); add(SLOW[0], np.sin(2 * np.pi * 50 * q) * 0.25 * np.sin(np.pi * q / q[-1]))   # スローのうなり
    add(SLOW[0] - 0.05, np.sin(2 * np.pi * np.cumsum(500 * np.exp(-tt(0.7) * 4) + 60) / SR) * np.exp(-tt(0.7) * 2), 0.5)
    q = tt(1.4); add(T_TRUCK - 0.7, bandnoise(r, 1.4, 70, 900) * np.interp(q, [0, 0.6, 0.8, 1.4], [0, 1, 1, 0]), 0.8)   # 軽トラのエンジン
    b = T_DUCK - 2.5                                                                                         # 踏切のカンカン
    while b < T_HIT - 0.2:
        add(b, np.sin(2 * np.pi * 750 * tt(0.25)) * np.exp(-tt(0.25) * 9) + np.sin(2 * np.pi * 1000 * tt(0.25)) * np.exp(-tt(0.25) * 9) * 0.5, 0.35); b += 0.55
    q = tt(2.2); add(T_HIT - 1.3, bandnoise(r, 2.2, 60, 2500) * np.interp(q, [0, 1.2, 1.5, 2.2], [0, 1, 0.8, 0]), 0.9)   # 電車の轟音
    add(T_HIT, thud(r, 1.4, 32, 2.5) * 1.3, 1.0); add(T_HIT, bandnoise(r, 2.5, 2000, 10000) * np.exp(-tt(2.5) * 1.5), 0.45)   # 激突 → 砂がさーっ
    add(T_SUCCESS + 0.3, chime(), 0.55)
    sfx /= np.abs(sfx).max() + 1e-9
    mus = music(DUR, r)
    gm = np.interp(tx, [0, RUN1 - 0.1, RUN1 + 0.2, SLOW[0], SLOW[0] + 0.2, SLOW[1], SLOW[1] + 0.4, T_GIANT - 0.6, T_GIANT - 0.2, DUR], [0.15, 0.15, 0.8, 0.8, 0.3, 0.3, 0.85, 0.85, 0.0, 0.0])
    ev = [et for et, _ in CUES]
    br = RB.build(n, runs=[(RUN1, SLOW[0], 0.9), (SLOW[1], T_ARR, 0.9)], calms=[(T_ARR, T_SUCCESS + 2, 0.6)],
                  gasps=[T_FACE, T_POLE_FALL[0] + 0.3, T_GIANT], events=ev, relief=T_SUCCESS + 0.2) if RB.available() else np.zeros(n)
    br /= np.abs(br).max() + 1e-9
    hf = hf_track(src, DUR)
    hg = np.interp(tx, [0, T_GIANT - 0.3, T_GIANT, VDUR, DUR], [0.55, 0.55, 0.45, 0.3, 0.0])
    story = hf * hg + sfx * 0.55 + br * 0.3 + mus * gm * 0.22 + amb * np.interp(tx, [0, T_SUCCESS, DUR], [0.6, 0.6, 0.3])
    def slowed(x, rr, g):
        m = int(len(x) / rr); y = np.interp(np.linspace(0, len(x) - 1, m), np.arange(len(x)), x) * g
        return np.convolve(y, np.ones(6) / 6, mode="same")
    ia, ib = int(IA0 * SR), int(IA1 * SR)
    mix = np.concatenate([slowed(story[ia:ib], RATE_A, 0.9), story[ib:]])
    q = np.arange(int(1.4 * SR)) / SR                                                                  # 顔が迫った瞬間のドンッ
    chord = sum(np.sign(np.sin(2 * np.pi * f * q)) for f in (110, 116.5, 164.8)) / 3
    sting = (chord * 0.4 + np.sin(2 * np.pi * (30 + 90 * np.exp(-q * 8)) * q)) * np.minimum(1, q / 0.004) * np.exp(-q * 2.2)
    j = int(to_out(T_FACE - 0.04) * SR); kk = min(len(mix), j + len(sting)); mix[j:kk] += sting[: kk - j] * 0.5
    mix /= np.abs(mix).max() / 0.8
    mix = np.tanh(mix * 1.5) / np.tanh(1.5)
    raw = path.replace(".wav", "_raw.wav")
    with wave.open(raw, "wb") as wf:
        wf.setnchannels(1); wf.setsampwidth(2); wf.setframerate(SR); wf.writeframes((mix * 32767).astype(np.int16).tobytes())
    run(["ffmpeg", "-v", "error", "-y", "-i", raw, "-af", "loudnorm=I=-14:TP=-1.5:LRA=7", "-ar", str(SR), path]); os.remove(raw)


def encode(frames_fn, n, wav, out):
    p = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
                          "-i", wav, "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-shortest", out], stdin=subprocess.PIPE)
    for i in range(n): p.stdin.write(frames_fn(i / FPS).convert("RGB").tobytes())
    p.stdin.close(); p.wait()


def base_video(src, tmp):
    enc = ["-c:v", "libx264", "-preset", "veryfast", "-crf", "14", "-pix_fmt", "yuv420p", "-an"]
    sc = f"scale={W}:{H}:flags=lanczos,fps={FPS},setsar=1"
    c0, c1 = os.path.join(tmp, "c0.mp4"), os.path.join(tmp, "c1.mp4")
    run(["ffmpeg", "-v", "error", "-y", "-i", src, "-vf",
         f"{sc},trim=duration={IA1:.4f},setpts=(PTS-STARTPTS)/{RATE_A},minterpolate=fps={FPS}:mi_mode=mci:mc_mode=aobmc:vsbmc=1,tpad=stop_mode=clone:stop_duration=1",
         "-frames:v", f"{round(IA1 / RATE_A * FPS)}", *enc, c0])
    run(["ffmpeg", "-v", "error", "-y", "-ss", f"{IA1:.4f}", "-i", src, "-vf", f"{sc},tpad=stop_mode=clone:stop_duration={DUR - VDUR + 1:.2f}",
         "-frames:v", f"{round((DUR - IA1) * FPS)}", *enc, c1])
    lst = os.path.join(tmp, "l.txt")
    with open(lst, "w") as f: f.write(f"file '{c0}'\nfile '{c1}'\n")
    base = os.path.join(tmp, "base.mp4"); run(["ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", lst, "-c", "copy", base])
    print("  base", probe_dur(base), "目標", DUR_OUT)
    return base


def final(src, out):
    tmp = tempfile.mkdtemp(dir=os.path.dirname(os.path.abspath(out)))
    base = base_video(src, tmp)
    wav = os.path.join(tmp, "mix.wav"); make_audio(wav, src)
    rd = subprocess.Popen(["ffmpeg", "-v", "error", "-i", base, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], stdout=subprocess.PIPE)
    def fr(tau):
        buf = rd.stdout.read(W * H * 3)
        img = Image.frombuffer("RGB", (W, H), buf, "raw", "RGB", 0, 1).copy() if len(buf) == W * H * 3 else Image.new("RGB", (W, H))
        return overlay(shake(img, tau), tau)
    encode(fr, int(DUR_OUT * FPS), wav, out); rd.kill(); rd.wait()
    run(["rm", "-rf", tmp])


def grab(src, t):
    tmp = tempfile.mktemp(suffix=".png")
    run(["ffmpeg", "-v", "error", "-y", "-ss", f"{min(t, VDUR - 0.05):.3f}", "-i", src, "-frames:v", "1", "-vf", f"scale={W}:{H}", tmp])
    im = Image.open(tmp).convert("RGB"); os.remove(tmp); return im


if __name__ == "__main__":
    mode = sys.argv[1]
    print(f"冒頭スロー 0-{IA1:.2f} → 出力 0-{to_out(IA1):.2f} / 全体 {DUR_OUT:.2f}s")
    if mode == "final": final(sys.argv[2], sys.argv[3])
    elif mode == "preview":
        src, out = sys.argv[2], sys.argv[3]; taus = [float(x) for x in sys.argv[4:]]
        ims = [overlay(shake(grab(src, to_story(tau)), tau), tau, debug=True).convert("RGB").resize((270, 480)) for tau in taus]
        sheet = Image.new("RGB", (270 * 6, 480 * ((len(ims) + 5) // 6)))
        for i, im in enumerate(ims): sheet.paste(im, ((i % 6) * 270, (i // 6) * 480))
        sheet.save(out)
