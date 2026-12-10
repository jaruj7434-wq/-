"""逃走POV 第12話（団地の夜×隣の住人）：スローモーション・テロップ・音・書き出し

  python3 ep12_edit.py blockout <出力mp4>
  python3 ep12_edit.py final <hf①> <hf②> <hf③> <hf④> <出力mp4>

物語の時間 t と、出力の時間 τ（冒頭と肩をつかまれる場面をスローにした完成動画の時間）。
分かれ道はどちらも失敗：左＝屋上（DEAD → 巻き戻し）、右＝空き部屋（窓の外に笑顔 →「逃走失敗。」）。
"""
import math, os, subprocess, sys, tempfile, wave
import numpy as np
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import blockout_ep12 as E
import overlay_cinematic as OV
import real_breath as RB
from overlay_cinematic import text_img, place, glitch, fade, ease, title, tap_cue, finger_cue, flash, WHITE, RED
from final_edit import run, probe_dur
from ep8_edit import mash_ui as _mash_ui, hold_ui, speed_lines, swipe_cue, bandnoise, _band, whisper, kukuku

W, H, FPS, SR = 1080, 1920, 30, 44100
HIT_OFF = float(os.environ.get("HIT_OFF", 0.0))       # 屋上：タンクの上から顔が落ちてくる瞬間
HIT2_OFF = float(os.environ.get("HIT2_OFF", 0.0))     # 空き部屋：窓から一気に目の前へ来る瞬間
T_HIT = E.T_DROPW + E.DROP_DUR * 0.8 + HIT_OFF
T_HIT2 = E.T_RUSH + E.RUSH_DUR * 0.8 + HIT2_OFF
T_DEADX = max(E.T_DEAD, T_HIT + 0.2)
T_FAILX = max(E.T_FAIL, T_HIT2 + 0.25)
REFS_MAIN = [(0.0, 21.0), (21.0, 39.4), (39.4, round(E.T_DEAD + 0.2, 2))]
REF4 = (round(E.T_CORRECT - 0.0, 2), round(E.T_FAIL + 0.5, 2))
MAIN_END = REFS_MAIN[-1][1]
PASS1 = [float(x) for x in os.environ.get("PASS1", "-0.15,-0.2,-0.15,-0.15").split(",")]
PASS2 = [float(x) for x in os.environ.get("PASS2", "-0.15,-0.15").split(",")]
def _cue_t(et, k, off): return et + off - 0.1
EV1C = [(_cue_t(et, k, o), k) for (et, k), o in zip(E.EV1, PASS1)]
EV2C = [(_cue_t(et, k, o), k) for (et, k), o in zip(E.EV2, PASS2)]
FORK_SRC = tuple(float(x) for x in os.environ["FORK_SRC"].split(",")) if os.environ.get("FORK_SRC") else None

# ---------------- スローモーション ----------------
S0, S1 = E.T_GRAB - 0.35, E.T_BREAK + 0.1
RATE = 0.28
IA0, IA1 = 0.0, E.T_FACE                          # 冒頭：鍵を探す〜隣の住人が目の前に来るまで（「指を動かして」を読ませる）
RATE_A = float(os.environ.get("RATE_A", 0.7))
SEGS = [(IA0, IA1, RATE_A), (S0, S1, RATE)]
EXTRA = sum((b - a) * (1 / r - 1) for a, b, r in SEGS)
DUR_OUT = E.DUR + EXTRA
def to_out(t):
    out = t
    for a, b, r in SEGS:
        if t > b: out += (b - a) * (1 / r - 1)
        elif t > a: out += (t - a) * (1 / r - 1)
    return out
def to_story(tau):
    shift = 0.0
    for a, b, r in SEGS:
        oa = a + shift; ob = oa + (b - a) / r
        if tau < oa: return tau - shift
        if tau < ob: return a + (tau - oa) * r
        shift += (b - a) * (1 / r - 1)
    return tau - shift
BEATS = (S0 + 0.3, E.T_BREAK - 0.05)
SLOW_OUT = (to_out(S0), to_out(S1))
MASH = (SLOW_OUT[0] + 0.25, to_out(BEATS[1]))
MASH_RATE = 8.0
def mash_ui(img, tau, m0, m1, label, dim=True, y0=1150):
    _mash_ui(img, tau, m0, m1, label, dim, y0)


def voice_sub(img, t, text, t0, t1, y=1280, col=(255, 236, 228), glow=(120, 30, 40), size=70):
    """隣の住人の声（字幕）"""
    if not (t0 - 0.1 <= t < t1 + 0.2): return
    a = fade(t, t0, t1, 0.1, 0.2)
    jit = int(np.random.default_rng(int(t * 25)).integers(-4, 5))
    glitch(img, text_img(text, "Black", size, col, 0.1, 0.9, glow=glow), W / 2 + jit, y, a, 1.0, 4)


def overlay(img, tau, debug=False):
    t = to_story(tau)
    img = img.convert("RGBA")
    d = ImageDraw.Draw(img)
    img.alpha_composite(OV.VIGNETTE)
    # 冒頭（フック）：夜の団地 → 隣のドアが開く →「おかえりなさい」→ 一気に目の前へ
    title(img, t, "夜の、団地。", 0.05, E.T_CREAK[0] + 0.05, y=330, size=72, weight="Bold")
    title(img, t, "……隣のドアが、開いた", E.T_CREAK[0] + 0.15, E.T_PEEK[1] - 0.05, y=330, size=62, weight="Bold", fill=(235, 225, 210))
    voice_sub(img, t, "「おかえりなさい」", E.T_PEEK[1] - 0.1, E.T_STEP[1], y=520, size=72)
    if 0.12 <= t < E.T_FACE - 0.08:                      # スローの間に、遊び方をしっかり読ませる
        ta = to_out(t); u = ta - to_out(0.12); a = fade(ta, to_out(0.12), to_out(E.T_FACE - 0.08), 0.2, 0.15)
        jit = int(np.random.default_rng(int(ta * 60)).integers(-8, 9)) if u < 0.3 else 0
        glitch(img, text_img("指を動かして、回避しろ！", "Black", 74, (255, 230, 90), 0.1, 0.9, glow=(255, 120, 0)),
               W / 2 + jit, 1420, a, 1.15 - 0.15 * ease(u * 4), int(10 * max(0, 1 - u * 3)))
        place(img, text_img("跳ぶ・しゃがむ・左右・連打・長押し", "Bold", 42, WHITE, 0.2, 0.9), W / 2, 1530, fade(ta, to_out(0.12) + 0.4, to_out(E.T_FACE - 0.08), 0.25, 0.15))
    flash(img, t, E.T_FACE - 0.05, 0.1, (255, 255, 255), 160)
    if E.T_FACE - 0.05 <= t < E.T_BACK[1] + 0.1:
        u = t - E.T_FACE
        glitch(img, text_img("「おすそわけ、どうぞ」", "Black", 88, (255, 225, 215), 0.08, 0.85, glow=(150, 20, 30)), W / 2, 420, 1.0, 1.12 - 0.12 * ease(u * 4), int(12 * max(0, 1 - u * 3)))
    title(img, t, "逃げろ", E.TAP1[0], E.TAP1[1] + 0.2, y=330, size=96, weight="Black")
    tap_cue(img, t, E.TAP1)
    for evs in (EV1C, EV2C):
        for i, (et, k) in enumerate(evs):
            prev = evs[i - 1][0] if i else None
            if k in ("jump", "duck"): finger_cue(img, t, et, k, prev)
            else: swipe_cue(img, t, et, k, prev)
    if EV1C[0][0] - 1.15 < t < EV1C[0][0] - 0.85:
        place(img, text_img("指を画面に置いて", "Medium", 46, WHITE, 0.2), W / 2, 620, fade(t, EV1C[0][0] - 1.15, EV1C[0][0] - 0.85, 0.1, 0.1))
    # エレベーター
    title(img, t, "エレベーターへ！", E.T_EL0 - 0.5, E.T_SPIN[1], y=330, size=88, weight="Black")
    if to_out(E.TAPCLOSE[0]) - 0.4 <= tau < to_out(E.TAPCLOSE[1]) + 0.6:
        mash_ui(img, tau, to_out(E.TAPCLOSE[0]), to_out(E.TAPCLOSE[1]), "連打で『閉』を押せ！", dim=False, y0=1180)
    voice_sub(img, t, "「おすそわけ……」", E.T_NB_DOOR - 0.1, E.T_SHUT - 0.1, y=420, size=72)
    title(img, t, "……閉まった", E.T_SHUT + 0.6, E.T_DESC[1] - 0.2, y=330, size=72, weight="Bold", fill=(235, 240, 255))
    title(img, t, "下の階へ", E.T_DESC[0] + 1.0, E.T_OPEN[0] - 0.05, y=430, size=56, weight="Medium", fill=(220, 214, 204))
    voice_sub(img, t, "「おすそわけ」", E.T_OPEN[1] - 0.05, E.T_OUT[0] + 0.1, y=420, size=84)
    title(img, t, "先回り、されてた", E.T_OPEN[1] + 0.1, E.T_OUT[1], y=1380, size=64, weight="Black", fill=(255, 150, 140))
    title(img, t, "走れ！", E.T_OUT[1] - 0.1, E.EV2[0][0] - 1.1, y=330, size=100, weight="Black")
    # 右画面を長押しで全力ダッシュ
    speed_lines(img, t, E.HOLD_R)
    hold_ui(img, t, E.HOLD_R, "right", "右画面を長押し！", "全力で走れ", col=(255, 200, 90), glow=(220, 90, 0), ring_label="加速")
    title(img, t, "引き離した……？", E.HOLD_R[1] + 0.25, E.EV2[1][0] - 0.95, y=330, size=72, weight="Bold", fill=(235, 240, 255))
    if E.T_GRAB - 0.6 <= t < S0 + 0.1:
        u = (t - (E.T_GRAB - 0.6)) / 0.5
        glitch(img, text_img("肩を、つかまれた！", "Black", 110, (255, 150, 140), 0.08, 0.85, glow=(160, 0, 0)), W / 2, 420, 1.0, 1.2 - 0.2 * ease(u * 3), int(10 * max(0, 1 - u)))
    if SLOW_OUT[0] - 0.4 <= tau < SLOW_OUT[1] + 0.6: mash_ui(img, tau, MASH[0], MASH[1], "連打で、振りほどけ！")
    # 分かれ道
    if E.T_FORK <= t < E.T_WRONG:
        a = fade(t, E.T_FORK, E.T_WRONG, 0.3, 0.15)
        img.alpha_composite(Image.new("RGBA", (W, H), (0, 0, 0, int(70 * a))))
        title(img, t, "どっちに逃げる", E.T_FORK, E.T_WRONG, y=360, size=84, weight="Black", sub="コメントで答えて")
        place(img, text_img("← 屋上", "Bold", 64, WHITE, 0.1), 250, 1180, a)
        place(img, text_img("空き部屋 →", "Bold", 62, WHITE, 0.15), 820, 1180, a)
        u = t - E.T_FORK - 0.5
        if 0 <= u < 3:
            n = 3 - int(u); fr = u - int(u)
            place(img, text_img(str(n), "Light", 200, WHITE, 0, 0.8, ink_center=True), W / 2, 1540, 1 - fr * 0.6, 1.12 - 0.12 * ease(fr * 2))
            r = 165
            d.ellipse([W / 2 - r, 1540 - r, W / 2 + r, 1540 + r], outline=(255, 255, 255, 60), width=3)
            d.arc([W / 2 - r, 1540 - r, W / 2 + r, 1540 + r], -90, -90 + 360 * (1 - fr), fill=RED + (230,), width=6)
    # 左（屋上）
    title(img, t, "屋上へ", E.T_WRONG + 0.1, E.T_WRONG + 1.6, y=330, size=88, weight="Black")
    title(img, t, "隠れろ", E.T_ARRW - 0.6, E.HOLD[0] - 0.3, y=330, size=88, weight="Black")
    hold_ui(img, t, E.HOLD, "left", "左画面を長押し！", "息を止めろ", ring_label="息")
    title(img, t, "……足音が、止まった", E.HOLD[1] + 0.25, E.T_LOOKW[0] + 0.5, y=330, size=70, weight="Bold", fill=(235, 240, 255))
    title(img, t, "……上？", E.T_LOOKW[0] + 0.55, E.T_HANG + 0.2, y=1400, size=96, weight="Black", fill=(235, 240, 255))
    voice_sub(img, t, "「みぃつけた」", E.T_HANG + 0.35, E.T_DROPW - 0.05, y=1400, size=84)
    flash(img, t, T_HIT, 0.07, (255, 255, 255), 255)
    if T_HIT <= t < T_DEADX:
        img.alpha_composite(Image.new("RGBA", (W, H), (120, 0, 0, 70)))
    if T_DEADX <= t < E.T_REW:
        k = min(1, (t - T_DEADX) / 0.25)
        img.alpha_composite(Image.new("RGBA", (W, H), (0, 0, 0, int(245 * k))))
        u = t - T_DEADX; jit = int(np.random.default_rng(int(t * 60)).integers(-6, 7)) if u < 0.4 else 0
        place(img, text_img("DEAD", "Black", 230, RED, 0.25, 0.0, glow=(120, 0, 0)), W / 2 + jit, 900, k)
        place(img, text_img("おすそわけは、断れない。", "Medium", 46, (210, 205, 196), 0.15, 0.0), W / 2, 1090, fade(t, T_DEADX + 0.4, E.T_REW + 1, 0.4, 0.1))
    # 巻き戻し
    if E.T_REW <= t < E.T_CORRECT:
        for y in range(0, H, 5): d.line([(0, y), (W, y)], fill=(0, 0, 0, 55))
        place(img, text_img("◀◀ REWIND", "SemiBold", 40, WHITE, 0.25, 0.6), 220, 160, 1.0 if int(t * 3) % 2 == 0 else 0.4)
        tc = f"00:00:{max(0, 25 - int((t - E.T_REW) * 10)):02d}:{int((t * 30) % 30):02d}"
        place(img, text_img(tc, "Medium", 34, WHITE, 0.1, 0.6), W - 220, 160, 0.85)
    # 右（空き部屋）
    title(img, t, "空き部屋へ", E.T_CORRECT + 0.1, E.T_ARRC - 0.1, y=330, size=88, weight="Black")
    if to_out(E.TAPLOCK[0]) - 0.4 <= tau < to_out(E.TAPLOCK[1]) + 0.6:
        mash_ui(img, tau, to_out(E.TAPLOCK[0]), to_out(E.TAPLOCK[1]), "連打で、鍵をかけろ！")
    voice_sub(img, t, "「おすそわけ、置いておきますね」", E.T_VOICE, E.T_VOICE + 1.8, y=520, size=62)
    title(img, t, "……行った？", E.T_STEPSR[1] - 0.2, E.T_TURNR[0] + 0.6, y=330, size=80, weight="Bold", fill=(235, 240, 255))
    title(img, t, "……え？", E.T_SEEN + 0.1, E.T_SLIDE[0], y=330, size=100, weight="Black", fill=(255, 225, 215))
    title(img, t, "仕切り板が、破られている", E.T_SEEN + 0.3, E.T_SLIDE[1], y=1420, size=58, weight="Bold", fill=(255, 160, 150))
    flash(img, t, T_HIT2, 0.07, (255, 255, 255), 255)
    if T_HIT2 <= t < T_FAILX:
        img.alpha_composite(Image.new("RGBA", (W, H), (150, 0, 0, 60)))
    if t >= T_FAILX:                                    # 暗転 → 逃走失敗。
        k = min(1, (t - T_FAILX) / 0.15)
        img.alpha_composite(Image.new("RGBA", (W, H), (0, 0, 0, int(255 * k))))
        u = t - T_FAILX - 0.4; jit = int(np.random.default_rng(int(t * 60)).integers(-6, 7)) if 0 <= u < 0.4 else 0
        a = fade(t, T_FAILX + 0.4, E.DUR + 1, 0.12, 0.1)
        place(img, text_img("逃走失敗。", "Black", 112, (255, 90, 80), 0.12, glow=(170, 0, 0)), W / 2 + jit, 860, a, 1.15 - 0.15 * ease(max(0, u) * 4))
        place(img, text_img("ベランダの仕切り板は、非常時に破れるようにできている。", "Medium", 36, (220, 214, 204), 0.05), W / 2, 1000, fade(t, T_FAILX + 1.0, E.DUR + 1, 0.4, 0.1))
        place(img, text_img(os.environ.get("END_LINE", "フォローして次回に備えよ。"), "Medium", 50, (220, 214, 204), 0.12), W / 2, 1120, fade(t, T_FAILX + 1.7, E.DUR + 1, 0.4, 0.1))
        if t >= T_FAILX + 2.3:                           # ゲーム開発中...（点が順に増える）
            dots = "." * (1 + int((t - T_FAILX - 2.3) * 3) % 3)
            place(img, text_img("ゲーム開発中" + dots.ljust(3), "Bold", 54, (255, 214, 120), 0.12, glow=(160, 90, 0)), W / 2, 1300, fade(t, T_FAILX + 2.3, E.DUR + 1, 0.35, 0.1))
    if debug:
        d = ImageDraw.Draw(img)
        d.text((W - 40, 70), f"{tau:5.2f}s (t={t:5.2f})", font=OV.font("Bold", 30), fill=(255, 255, 255), anchor="rm")
    return img


# ---------------- 音 ----------------
def tt(s): return np.arange(int(s * SR)) / SR
def mx(*sigs):
    n = max(len(x) for x in sigs); out = np.zeros(n)
    for x in sigs: out[:len(x)] += x
    return out
def thud(r, dur=0.3, f=65, g=14):
    q = tt(dur); return (np.sin(2 * np.pi * f * q) + r.normal(0, 0.5, len(q))) * np.exp(-q * g)
def sandal(r):
    """ペタッ（サンダルがコンクリートを打つ）"""
    q = tt(0.12); return (bandnoise(r, 0.12, 500, 5000) * 0.8 + np.sin(2 * np.pi * 150 * q) * 0.3) * np.exp(-q * 40)
def step(r):
    q = tt(0.08); return (thud(r, 0.08, 85, 55) * 0.8 + bandnoise(r, 0.08, 1500, 6000) * 0.2) * np.exp(-q * 20)
def creak(r, dur=0.6):
    q = tt(dur); f = 300 + 180 * np.sin(2 * np.pi * 1.3 * q) + r.normal(0, 4, len(q))
    return np.sign(np.sin(2 * np.pi * np.cumsum(f) / SR)) * 0.2 * (0.6 + 0.4 * np.sin(2 * np.pi * 17 * q)) * np.sin(np.pi * q / dur)
def crickets(r, total):
    n = int(total * SR); out = np.zeros(n); s = 0.0
    while s < total:
        q = tt(0.18); sig = np.sin(2 * np.pi * 4400 * q) * (np.sin(2 * np.pi * 30 * q) > 0) * np.sin(np.pi * q / 0.18)
        j = int(s * SR); k = min(n, j + len(sig)); out[j:k] += sig[: k - j] * r.uniform(0.3, 1); s += r.uniform(0.25, 0.7)
    return out
def chime(r):
    """エレベーターの到着音（オリジナルの2音）"""
    out = np.zeros(int(1.6 * SR))
    for k, f in enumerate((880, 659)):
        q = tt(0.9); sig = (np.sin(2 * np.pi * f * q) + 0.3 * np.sin(2 * np.pi * 2 * f * q)) * np.exp(-q * 4)
        j = int(k * 0.45 * SR); out[j:j + len(sig)] += sig
    return out
def rumble(r, dur):
    q = tt(dur); return (bandnoise(r, dur, 40, 300) + np.sin(2 * np.pi * 55 * q) * 0.3) * np.sin(np.pi * q / dur) ** 0.5
def slide(r, dur=0.45):
    q = tt(dur); return bandnoise(r, dur, 200, 2500) * np.sin(np.pi * q / dur) ** 2
def click(r, f=2600):
    q = tt(0.05); return np.sin(2 * np.pi * f * q) * np.exp(-q * 80) + bandnoise(r, 0.05, 2000, 8000) * np.exp(-q * 90) * 0.5
def chain(r):
    q = tt(0.5); return sum(np.sin(2 * np.pi * f * q) for f in (3100, 4300, 5600)) / 3 * (np.sin(2 * np.pi * 26 * q) > 0.3) * np.exp(-q * 5)
def beep(r):
    q = tt(0.12); return np.sin(2 * np.pi * 1800 * q) * np.exp(-q * 20)


def story_audio(total=E.DUR):
    n = int(total * SR); a = np.zeros(n); r = np.random.default_rng(12)
    def add(t0, sig, g=1.0):
        i = int(t0 * SR); j = min(n, i + len(sig))
        if 0 <= i < n: a[i:j] += sig[: j - i] * g
    tx = np.arange(n) / SR
    # 環境音：蛍光灯のうなり・虫の声・遠くの車／屋上は風／エレベーターと部屋の中は静か
    car = (tx >= E.T_SHUT) & (tx < E.T_OPEN[0])
    roof = (tx >= E.T_WRONG + 2.5) & (tx < E.T_CORRECT)
    room = tx >= E.T_ARRC - 0.3
    hum = np.sin(2 * np.pi * 100 * tx) * 0.25 + bandnoise(r, total, 90, 400) * 0.4
    amb = hum * (~car & ~roof & ~room) * 0.5 + crickets(r, total) * 0.12 * (~car)
    amb += bandnoise(r, total, 60, 250) * 0.4 * (~car)                                    # 遠くの車
    amb += bandnoise(r, total, 100, 900) * roof * 0.35                                     # 屋上の風
    amb += rumble(r, total) * car * 0.5
    a += amb * 0.5
    # 冒頭：鍵の音 → 隣のドアがギィ… →「おかえりなさい」→ 走ってくる
    for k in range(5): add(0.1 + 0.17 * k + r.uniform(0, 0.05), click(r, 3500 + 500 * r.uniform()) * 0.5, 0.35)
    add(E.T_CREAK[0], creak(r, 0.7), 0.7)
    add(E.T_PEEK[1], whisper(r, 1.0, 4), 0.25)
    s = E.T_STEP[0]
    while s < E.T_FACE: add(s, sandal(r), 0.5 + 0.4 * (s - E.T_STEP[0])); s += 0.16
    add(E.T_FACE - 0.2, kukuku(r, 0.8, 190), 0.45)
    # 走る足音
    for st, en, sp in ((E.RUN1, E.T_EL1, 0.3), (E.T_OUT[0], E.T_FORK - 0.3, 0.3), (E.T_WRONG + 0.2, E.T_ARRW, 0.31), (E.T_CORRECT + 0.2, E.T_ARRC, 0.29)):
        s = st
        while s < en:
            k = 1 + E.BOOST * E.win_env(s, E.TAP1) + 0.6 * E.win_env(s, E.HOLD_R, 0.4)
            add(s, step(r), 0.35); s += sp / k
    # 追ってくるサンダル（距離で大きさが変わる）
    for t0, t1, lag_tab, zf in ((E.RUN1 + 0.3, E.T_NB_DOOR, E.LAG_A, None), (E.T_OUT[1], E.T_FORK - 1.0, E.LAG_B, None)):
        s = t0
        while s < t1:
            lag = float(np.interp(s, *lag_tab)); g = 0.4 * float(np.clip(3.0 / max(lag, 0.6), 0.12, 1.0))
            add(s, sandal(r), g); s += 0.19
    for et, k in EV1C + EV2C:
        w = tt(0.4)
        if k in ("jump", "duck"):
            f = (300 + 900 * w / 0.4) if k == "jump" else (900 - 700 * w / 0.4)
            add(et - 0.2, np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-w * 5), 0.3)
        else:
            add(et - 0.3, bandnoise(r, 0.4, 600, 4000) * np.sin(np.pi * w / w[-1]) ** 2, 0.4)
        add(et + 0.05, thud(r, 0.15, 80, 25), 0.25)
    b = E.TAP1[0]
    while b < E.TAP1[1]:
        q = tt(0.09); add(b, np.sin(2 * np.pi * 1400 * q) * np.exp(-q * 45), 0.25); b += 0.375
    # 長押しダッシュ：風切り音
    q = tt(E.HOLD_R[1] - E.HOLD_R[0] + 0.6); add(E.HOLD_R[0] - 0.2, bandnoise(r, len(q) / SR, 300, 3000) * np.sin(np.pi * q / q[-1]) ** 0.7, 0.35)
    # エレベーター：ボタン連打 → 扉が閉まりかける → 手が挟まりガタガタ → 閉まる → 下へ → チン → 開く
    b = E.TAPCLOSE[0]
    while b < E.TAPCLOSE[1]: add(b, click(r, 1900), 0.4); b += 0.11
    add(E.TAPCLOSE[0] + 0.1, slide(r, 1.0), 0.35)
    for k in range(6): add(E.T_NB_DOOR + 0.15 * k, thud(r, 0.1, 120, 40) + bandnoise(r, 0.1, 1500, 6000) * 0.3, 0.35)
    add(E.T_NB_DOOR + 0.1, kukuku(r, 0.9, 170), 0.4)
    add(E.T_SHUT, thud(r, 0.4, 60, 10), 0.8)
    add(E.T_OPEN[0] - 0.55, chime(r), 0.35)
    add(E.T_OPEN[0], slide(r, 0.45), 0.4)
    add(E.T_OPEN[1] + 0.05, whisper(r, 1.0, 4), 0.35)
    # 肩をつかまれる
    add(E.T_GRAB - 0.05, thud(r, 0.3, 90, 14), 0.8); add(E.T_GRAB, kukuku(r, 0.7, 160), 0.5)
    for c in (E.T_FORK + 0.5, E.T_FORK + 1.5, E.T_FORK + 2.5):
        q = tt(0.15); add(c, np.sin(2 * np.pi * 880 * q) * np.exp(-q * 20), 0.4)
    # 左：階段 → 屋上 → 息を止める → サンダルの足音が近づいて止まる → 落ちてくる
    s = E.T_STEPSW[0]
    while s < E.T_STEPSW[1]:
        u = (s - E.T_STEPSW[0]) / (E.T_STEPSW[1] - E.T_STEPSW[0]); add(s, sandal(r), 0.1 + 0.4 * u); s += 0.42
    i0, i1 = int((E.T_STEPSW[1] + 0.05) * SR), int((T_HIT - 0.05) * SR)
    a[i0:i1] *= 0.15
    add(E.T_HANG + 0.3, whisper(r, 1.0, 4), 0.45)
    add(T_HIT - 0.05, kukuku(r, 0.8, 200), 0.7)
    q = tt(0.9); add(T_DEADX, np.sin(2 * np.pi * 48 * q) * np.exp(-q * 4), 1.0)
    q = tt(E.T_CORRECT - E.T_REW); add(E.T_REW, np.sin(2 * np.pi * np.cumsum(1200 - 800 * q / q[-1]) / SR) * 0.15 + r.normal(0, .08, len(q)))
    # 右：ドアを閉める → 鍵（カチャ）→ チェーン → 静寂 → 声 → 足音が遠ざかる → 窓がすっと開く → 迫る
    add(E.T_TURNC[1], thud(r, 0.5, 55, 8) + bandnoise(r, 0.5, 800, 5000) * np.exp(-tt(0.5) * 12) * 0.6, 0.9)
    b = E.TAPLOCK[0]
    while b < E.T_LOCKED: add(b, click(r, 2200 + 400 * r.uniform()), 0.3); b += 0.13
    add(E.T_LOCKED, click(r, 1700) * 1.5, 0.7); add(E.T_CHAIN - 0.3, chain(r), 0.5)
    for k in range(3): add(E.T_VOICE - 0.6 + 0.3 * k, thud(r, 0.12, 150, 35), 0.2)                       # コン、コン、コン
    add(E.T_VOICE, whisper(r, 1.6, 6), 0.35)
    s = E.T_STEPSR[0]
    while s < E.T_STEPSR[1]:
        u = (s - E.T_STEPSR[0]) / (E.T_STEPSR[1] - E.T_STEPSR[0]); add(s, sandal(r), 0.35 * (1 - u) + 0.03); s += 0.4
    add(E.T_SLIDE[0], slide(r, E.T_SLIDE[1] - E.T_SLIDE[0] + 0.1), 0.5)
    add(T_HIT2 - 0.3, kukuku(r, 0.8, 200), 0.7)
    add(T_FAILX + 0.2, kukuku(r, 1.6, 130) * np.linspace(1, 0.2, int(1.6 * SR)), 0.45)                       # 闇の中の笑い
    q = tt(1.6); add(T_FAILX + 0.4, np.sin(2 * np.pi * 41 * q) * np.exp(-q * 1.5), 0.8)
    return a


def hf_audio(paths, wins, total):
    """生成映像の音を物語の時間に並べた環境音（下書きの長さに合わせて伸縮）"""
    n = int(total * SR); out = np.zeros(n)
    for src, (t0, t1) in zip(paths, wins):
        if not src: continue
        tmp = tempfile.mktemp(suffix=".wav")
        try:
            k = (t1 - t0) / probe_dur(src)
            run(["ffmpeg", "-v", "error", "-y", "-i", src, "-vn", "-ac", "1", "-ar", str(SR), "-af", f"atempo={1 / k:.5f}", tmp])
            with wave.open(tmp) as wf: x = np.frombuffer(wf.readframes(wf.getnframes()), np.int16).astype(float) / 32768
        except Exception as e:
            print("  音声なし:", os.path.basename(src), e); continue
        i = int(t0 * SR); m = min(len(x), int((t1 - t0) * SR), n - i)
        fade_n = int(0.15 * SR); env = np.ones(m); env[:fade_n] = np.linspace(0, 1, fade_n); env[-fade_n:] = np.linspace(1, 0, fade_n)
        out[i:i + m] += x[:m] * env
    return out


def make_audio(path, hf_paths=None):
    t_n = int(E.DUR * SR)
    a = story_audio()
    sfx = a / (np.abs(a).max() + 1e-9)
    ev = [et for et, _ in EV1C + EV2C]
    br = RB.build(t_n,
                  runs=[(E.RUN1, E.T_EL1, 0.8), (E.T_OUT[0], E.T_FORK + 0.3, 0.9), (E.T_WRONG + 0.2, E.T_ARRW + 0.3, 0.8), (E.T_CORRECT + 0.1, E.T_ARRC + 0.3, 0.85)],
                  calms=[(E.T_SHUT + 0.2, E.T_OPEN[0], 0.7), (E.T_FORK + 0.3, E.T_WRONG, 0.7), (E.T_STEPSR[1], E.T_SEEN, 0.6)],
                  gasps=[E.T_FACE, E.T_NB_DOOR, E.T_OPEN[1], E.T_GRAB - 0.4, E.T_HANG + 0.1, E.T_SEEN + 0.1],
                  events=ev, relief=E.T_STEPSR[1] + 0.2,
                  zeros=[(E.HOLD[0], T_HIT), (E.T_DEAD, E.T_CORRECT), (E.T_VOICE - 0.7, E.T_STEPSR[1])]) if RB.available() else np.zeros(t_n)
    br /= np.abs(br).max() + 1e-9
    story = sfx * 0.7 + br * 0.5
    if hf_paths and os.environ.get("HF_AUDIO", "1") != "0":
        hf = hf_audio(hf_paths, REFS_MAIN + [REF4], E.DUR)
        hf /= np.abs(hf).max() + 1e-9
        tx = np.arange(t_n) / SR
        g = np.full(t_n, float(os.environ.get("HF_GAIN", 0.35)))
        for z0, z1 in ((E.HOLD[0], T_HIT - 0.05), (E.T_DEAD, E.T_CORRECT), (E.T_VOICE - 0.7, E.T_SEEN)): g[(tx >= z0) & (tx < z1)] = 0.0   # 静寂を作る場面は消す
        story += hf * g
    def slowed(x, r, g):
        m = int(len(x) / r)
        y = np.interp(np.linspace(0, len(x) - 1, m), np.arange(len(x)), x) * g
        return np.convolve(y, np.ones(6) / 6, mode="same")
    ia, ib = int(IA0 * SR), int(IA1 * SR); i0, i1 = int(S0 * SR), int(S1 * SR)
    mix = np.concatenate([slowed(story[ia:ib], RATE_A, 0.85), story[ib:i0], slowed(story[i0:i1], RATE, 0.55), story[i1:]])
    n = len(mix); r = np.random.default_rng(5)
    def add(t0, sig, g=1.0):
        i = int(t0 * SR); j = min(n, i + len(sig))
        if 0 <= i < n: mix[i:j] += sig[: j - i] * g
    so0, so1 = SLOW_OUT
    q = tt(0.7); add(so0 - 0.05, np.sin(2 * np.pi * np.cumsum(500 * np.exp(-q * 4) + 60) / SR) * np.exp(-q * 2), 0.6)
    q = tt(so1 - so0); add(so0, np.sin(2 * np.pi * 50 * q) * 0.15 * np.sin(np.pi * q / q[-1]))
    def mash_snd(m0, m1):
        tb = m0
        while tb < m1:
            p = (tb - m0) / (m1 - m0)
            q = tt(0.07); add(tb, np.sin(2 * np.pi * (1200 + 900 * p) * q) * np.exp(-q * 50), 0.3 + 0.2 * p)
            tb += 1 / MASH_RATE
        q = tt(m1 - m0); add(m0, np.sin(2 * np.pi * np.cumsum(200 + 600 * (q / q[-1]) ** 1.5) / SR) * 0.12 * (q / q[-1]))
        for fq, g in ((1568, 0.35), (2093, 0.3), (3136, 0.2)):
            q = tt(0.8); add(m1, np.sin(2 * np.pi * fq * q) * np.exp(-q * 5), g)
    mash_snd(*MASH)
    for w in (E.HOLD,):                                          # 息を止めている間の心臓の音（だんだん速く）
        h0, h1 = to_out(w[0]), to_out(w[1]); b = h0
        while b < h1:
            for dt, g in ((0, 1.0), (0.22, 0.7)):
                q = tt(0.15); add(b + dt, np.sin(2 * np.pi * 52 * q) * np.exp(-q * 22), 0.5 * g)
            b += 0.8 - 0.3 * (b - h0) / (h1 - h0)
    mix /= np.abs(mix).max() / 0.72
    def sting_at(t0, gain):
        q = np.arange(int(1.4 * SR)) / SR
        scream = np.fft.irfft(np.fft.rfft(r.normal(0, 1, len(q))) * _band(len(q), 900, 5000), len(q))
        scream = scream / np.abs(scream).max() * (1 + 0.5 * np.sin(2 * np.pi * 23 * q))
        chord = sum(np.sign(np.sin(2 * np.pi * f * q)) for f in (277, 294, 415, 587)) / 4
        sub = np.sin(2 * np.pi * (30 + 90 * np.exp(-q * 8)) * q)
        sting = (scream * 0.6 + chord * 0.45 + sub) * np.minimum(1, q / 0.004) * np.exp(-q * 2.0)
        j = int(to_out(t0) * SR); k = min(len(mix), j + len(sting)); mix[j:k] += sting[: k - j] * gain
    sting_at(E.T_FACE - 0.05, 0.6)
    sting_at(E.T_OPEN[1], 0.45)
    sting_at(T_HIT, 1.2)
    sting_at(E.T_SEEN + 0.05, 0.5)
    sting_at(T_HIT2, 1.2)
    mix = np.tanh(mix * 1.4) / np.tanh(1.4)
    with wave.open(path, "wb") as wf:
        wf.setnchannels(1); wf.setsampwidth(2); wf.setframerate(SR); wf.writeframes((mix * 32767).astype(np.int16).tobytes())


def encode(frames_fn, n, wav, out):
    p = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
                          "-i", wav, "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-shortest", out], stdin=subprocess.PIPE)
    for i in range(n): p.stdin.write(frames_fn(i / FPS).convert("RGB").tobytes())
    p.stdin.close(); p.wait()


def shake(img, tau):
    t = to_story(tau)
    for t0, amp in ((T_HIT, 85), (T_HIT2, 85), (E.T_FACE - 0.05, 25), (E.T_SHUT, 18), (E.T_GRAB, 20), (E.T_TURNC[1], 22)):
        if t0 <= t < t0 + 0.6:
            kk = math.exp(-(t - t0) * 6) * amp
            img = img.transform(img.size, Image.AFFINE, (1, 0, math.sin(t * 90) * kk, 0, 1, math.cos(t * 77) * kk))
    return img


def blockout(out):
    wav = out.replace(".mp4", ".wav"); make_audio(wav)
    def fr(tau):
        t = to_story(tau)
        img = E.render3d(min(t, E.DUR - 0.01)).resize((W, H), Image.BILINEAR)
        if E.T_REW <= t < E.T_CORRECT: img = E.vhs(img, t)
        return overlay(shake(img, tau), tau, debug=True)
    encode(fr, int(DUR_OUT * FPS), wav, out)


def final(h1, h2, h3, h4, out):
    tmp = tempfile.mkdtemp(dir=os.path.dirname(os.path.abspath(out)))
    enc = ["-c:v", "libx264", "-preset", "veryfast", "-crf", "15", "-pix_fmt", "yuv420p", "-an"]
    pa = []
    for src, (t0, t1), nm in zip((h1, h2, h3), REFS_MAIN, ("p1", "p2", "p3")):
        k = (t1 - t0) / probe_dur(src); o = os.path.join(tmp, nm + ".mp4")
        run(["ffmpeg", "-v", "error", "-y", "-i", src, "-vf", f"setpts=PTS*{k:.6f},scale={W}:{H}:flags=lanczos,fps={FPS},setsar=1,tpad=stop_mode=clone:stop_duration=1",
             "-frames:v", f"{round((t1 - t0) * FPS)}", *enc, o]); pa.append(o); print(f"  {os.path.basename(src)}: x{k:.4f}")
    a0 = os.path.join(tmp, "main0.mp4"); la = os.path.join(tmp, "la.txt")
    with open(la, "w") as f: f.write("".join(f"file '{p}'\n" for p in pa))
    run(["ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", la, "-c", "copy", a0])
    # 分かれ道：見回すところをゆっくり伸ばしてカウントダウンに当てる
    f0, f1 = FORK_SRC if FORK_SRC else (E.T_FORK, E.T_WRONG)
    q1, q2, q3 = (os.path.join(tmp, n) for n in ("q1.mp4", "q2.mp4", "q3.mp4"))
    run(["ffmpeg", "-v", "error", "-y", "-i", a0, "-frames:v", f"{round(E.T_FORK * FPS)}", *enc, q1])
    kk = (E.T_WRONG - E.T_FORK) / (f1 - f0)
    run(["ffmpeg", "-v", "error", "-y", "-ss", f"{f0:.3f}", "-t", f"{f1 - f0:.3f}", "-i", a0, "-vf",
         f"setpts=(PTS-STARTPTS)*{kk:.5f},minterpolate=fps={FPS}:mi_mode=mci:mc_mode=aobmc:vsbmc=1,setsar=1,tpad=stop_mode=clone:stop_duration=1",
         "-frames:v", f"{round((E.T_WRONG - E.T_FORK) * FPS)}", *enc, q2])
    run(["ffmpeg", "-v", "error", "-y", "-ss", f"{E.T_WRONG:.4f}", "-i", a0, *enc, q3])
    a = os.path.join(tmp, "main.mp4"); lq = os.path.join(tmp, "lq.txt")
    with open(lq, "w") as f: f.write(f"file '{q1}'\nfile '{q2}'\nfile '{q3}'\n")
    run(["ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", lq, "-c", "copy", a])
    t0, t1 = REF4; k = (t1 - t0) / probe_dur(h4); b = os.path.join(tmp, "b.mp4")
    rest = (E.DUR - E.T_CORRECT) - (t1 - t0)
    run(["ffmpeg", "-v", "error", "-y", "-i", h4, "-vf", f"setpts=PTS*{k:.6f},scale={W}:{H}:flags=lanczos,fps={FPS},setsar=1,tpad=stop_mode=clone:stop_duration={rest + 1:.2f}",
         "-t", f"{E.DUR - E.T_CORRECT:.3f}", *enc, b]); print(f"  {os.path.basename(h4)}: x{k:.4f}")
    k1 = os.path.join(tmp, "k.mp4"); rw = os.path.join(tmp, "r.mp4")
    run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", f"color=c=black:s={W}x{H}:r={FPS}", "-t", f"{E.T_REW - MAIN_END}", *enc, k1])
    seg = E.T_DEAD - E.T_WRONG; dur = E.T_CORRECT - E.T_REW
    run(["ffmpeg", "-v", "error", "-y", "-ss", f"{E.T_WRONG}", "-t", f"{seg}", "-i", a, "-vf", f"reverse,setpts=PTS*{dur / seg:.5f},fps={FPS}", "-t", f"{dur}", *enc, rw])
    c0s, c0n, c1, c2 = (os.path.join(tmp, f"c{i}.mp4") for i in ("0s", "0n", "1", "2"))
    run(["ffmpeg", "-v", "error", "-y", "-i", a, "-vf",
         f"trim=duration={IA1 - IA0:.4f},setpts=(PTS-STARTPTS)/{RATE_A},minterpolate=fps={FPS}:mi_mode=mci:mc_mode=aobmc:vsbmc=1,tpad=stop_mode=clone:stop_duration=1",
         "-frames:v", f"{round((IA1 - IA0) / RATE_A * FPS)}", *enc, c0s])
    run(["ffmpeg", "-v", "error", "-y", "-ss", f"{IA1:.4f}", "-i", a, "-frames:v", f"{round((S0 - IA1) * FPS)}", *enc, c0n])
    run(["ffmpeg", "-v", "error", "-y", "-ss", f"{S0:.4f}", "-i", a, "-vf",
         f"trim=duration={S1 - S0:.4f},setpts=(PTS-STARTPTS)/{RATE},minterpolate=fps={FPS}:mi_mode=mci:mc_mode=aobmc:vsbmc=1,tpad=stop_mode=clone:stop_duration=1",
         "-frames:v", f"{round((S1 - S0) / RATE * FPS)}", *enc, c1])
    run(["ffmpeg", "-v", "error", "-y", "-ss", f"{S1:.4f}", "-i", a, "-frames:v", f"{round((MAIN_END - S1) * FPS)}", *enc, c2])
    lst = os.path.join(tmp, "l.txt")
    with open(lst, "w") as f:
        for p in (c0s, c0n, c1, c2, k1, rw, b): f.write(f"file '{p}'\n")
    base = os.path.join(tmp, "base.mp4"); run(["ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", lst, "-c", "copy", base])
    print("  base", probe_dur(base), "目標", DUR_OUT)
    wav = os.path.join(tmp, "mix.wav"); make_audio(wav, [h1, h2, h3, h4])
    rd = subprocess.Popen(["ffmpeg", "-v", "error", "-i", base, "-vf", f"fps={FPS}", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], stdout=subprocess.PIPE)
    def fr(tau):
        buf = rd.stdout.read(W * H * 3)
        img = Image.frombuffer("RGB", (W, H), buf, "raw", "RGB", 0, 1).copy() if len(buf) == W * H * 3 else Image.new("RGB", (W, H))
        t = to_story(tau)
        if E.T_REW <= t < E.T_CORRECT: img = E.vhs(img, t)
        return overlay(shake(img, tau), tau)
    encode(fr, int(DUR_OUT * FPS), wav, out); rd.kill(); rd.wait()


if __name__ == "__main__":
    mode = sys.argv[1]
    print(E.summary()); print(f"冒頭スロー 0-{IA1:.2f} → 出力 0-{to_out(IA1):.2f} / スロー：物語 {S0:.2f}-{S1:.2f} → 出力 {SLOW_OUT[0]:.2f}-{SLOW_OUT[1]:.2f}（+{EXTRA:.2f}s）/ 全体 {DUR_OUT:.2f}s / 衝撃 {T_HIT:.2f} {T_HIT2:.2f}")
    if mode == "blockout": blockout(sys.argv[2])
    elif mode == "final": final(*sys.argv[2:7])
    elif mode == "preview":
        out = sys.argv[2]; taus = [float(x) for x in sys.argv[3:]]
        ims = []
        for tau in taus:
            t = to_story(tau); img = E.render3d(min(t, E.DUR - 0.01)).resize((W, H))
            ims.append(overlay(img, tau, debug=True).convert("RGB").resize((270, 480)))
        sheet = Image.new("RGB", (270 * 6, 480 * ((len(ims) + 5) // 6)))
        for i, im in enumerate(ims): sheet.paste(im, ((i % 6) * 270, (i // 6) * 480))
        sheet.save(out)
