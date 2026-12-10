"""逃走POV 第13話（深夜の地下鉄×車掌）：スローモーション・テロップ・音・書き出し

  python3 ep13_edit.py blockout <出力mp4>
  python3 ep13_edit.py final <hf①> <hf②> <出力mp4>
  python3 ep13_edit.py preview <出力png> τ1 τ2 ...

画面に触れないアクション：目を閉じろ（車内の暗転）／スマホを傾けろ（白線の上）／動くな（トンネル）。
分かれ道：ハズレ（線路 → DEAD → 巻き戻し）→ 正解（出口 → 逃走成功 → 知らない切符）。
"""
import math, os, subprocess, sys, tempfile, wave
import numpy as np
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import blockout_ep13 as E
E.T_STAMP += float(os.environ.get("STAMP_OFF", 0.0))       # 生成映像でハンコが押される瞬間に合わせる
import overlay_cinematic as OV
import real_breath as RB
from overlay_cinematic import text_img, place, glitch, fade, ease, title, finger_cue, flash, WHITE, RED
from final_edit import run, probe_dur
from ep8_edit import mash_ui as _mash_ui, swipe_cue, bandnoise, _band, whisper, kukuku

W, H, FPS, SR = 1080, 1920, 30, 44100
HIT_OFF = float(os.environ.get("HIT_OFF", 0.0))       # トンネル：すぐ隣の車掌が襲いかかる瞬間
T_HIT = E.T_LUNGE + E.LUNGE_DUR * 0.8 + HIT_OFF
T_DEADX = max(E.T_DEAD, T_HIT + 0.2)
REF1 = (0.0, round(E.T_DEAD + 0.2, 2))
REF2 = (round(E.T_CORRECT, 2), round(E.T_SUCCESS + 0.4, 2))
PASS1 = [float(x) for x in os.environ.get("PASS1", "-0.15,-0.2,-0.1").split(",")]
PASSC = float(os.environ.get("PASSC", "-0.1"))
def _cue_t(et, off): return et + off - 0.1
EV1C = [(_cue_t(et, o), k) for (et, k), o in zip(E.EV1, PASS1)]
EVCC = [(_cue_t(et, PASSC), k) for et, k in E.EVC]
FORK_SRC = tuple(float(x) for x in os.environ["FORK_SRC"].split(",")) if os.environ.get("FORK_SRC") else None

# ---------------- スローモーション ----------------
S0, S1 = E.T_GRAB - 0.35, E.T_BREAK + 0.1
RATE = 0.28
IA0, IA1 = 0.0, E.T_FACE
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


def voice_sub(img, t, text, t0, t1, y=1280, col=(235, 240, 255), glow=(40, 60, 140), size=70):
    """車掌の声（字幕）"""
    if not (t0 - 0.1 <= t < t1 + 0.2): return
    a = fade(t, t0, t1, 0.1, 0.2)
    jit = int(np.random.default_rng(int(t * 25)).integers(-4, 5))
    glitch(img, text_img(text, "Black", size, col, 0.1, 0.9, glow=glow), W / 2 + jit, y, a, 1.0, 4)


def phone_icon(angle_deg, size=1.0, col=(255, 255, 255, 235)):
    w, h = int(150 * size), int(270 * size)
    im = Image.new("RGBA", (w + 40, h + 40), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.rounded_rectangle([20, 20, 20 + w, 20 + h], radius=int(26 * size), outline=col, width=int(9 * size))
    d.rounded_rectangle([20 + w * 0.38, 34, 20 + w * 0.62, 44], radius=5, fill=col)
    return im.rotate(angle_deg, resample=Image.BICUBIC, expand=True)


def tilt_ui(img, t):
    """スマホを傾けろ：画面の揺れに合わせてスマホのアイコンが傾き、矢印で傾ける向きを示す"""
    w = E.TILT
    if not (w[0] - 0.5 <= t < w[1] + 0.3): return
    a = fade(t, w[0] - 0.5, w[1] + 0.3, 0.25, 0.3)
    title(img, t, "スマホを傾けろ！", w[0] - 0.5, w[1] + 0.3, y=330, size=88, weight="Black", fill=(140, 230, 255), sub="揺れと逆に傾けて、バランスを取れ")
    ph = 2 * math.pi * (t - w[0]) / 1.65
    k = math.sin(ph) * E.win_env(t, w, 0.3)
    ang = 26 * k                                      # 画面が傾く向きと逆に戻す
    ic = phone_icon(ang)
    if a < 1: ic.putalpha(ic.split()[3].point(lambda v: int(v * a)))
    img.alpha_composite(ic, (int(W / 2 - ic.width / 2), int(1440 - ic.height / 2)))
    d = ImageDraw.Draw(img)
    side = 1 if k > 0 else -1                         # 戻す向きの矢印
    if abs(k) > 0.2:
        x0 = W / 2 + side * 170; y0 = 1440
        pts = [(x0, y0 - 40), (x0 + side * 70, y0), (x0, y0 + 40)]
        d.polygon(pts, fill=(140, 230, 255, int(230 * a * min(1, abs(k) * 1.5))))
        d.arc([W / 2 - 230, 1440 - 230, W / 2 + 230, 1440 + 230], -60 if side > 0 else 200, 20 if side > 0 else 240,
              fill=(140, 230, 255, int(200 * a)), width=8)
    place(img, text_img("白線から、落ちるな", "Bold", 44, WHITE, 0.15, 0.9), W / 2, 1700, a)


def eyes_ui(img, t):
    """目を閉じろ：画面をまっ暗にして音だけにする"""
    e0, e1 = E.EYES
    if t < e0 - 0.35 or t >= E.T_FACE2: return
    if t < e0 + 0.15:                                 # 明かりが消える瞬間
        place(img, text_img("明かりが、消えた", "Bold", 60, (235, 240, 255), 0.1, 0.9), W / 2, 330, fade(t, e0 - 0.35, e0 + 0.15, 0.1, 0.1))
    k = min(1, max(0, (t - (e0 + 0.05)) / 0.2))
    img.alpha_composite(Image.new("RGBA", (W, H), (0, 0, 0, int(255 * k))))
    if k > 0:
        u = t - e0 - 0.1
        glitch(img, text_img("目を閉じろ！", "Black", 120, (255, 255, 255), 0.1, 0.0, glow=(60, 80, 160)), W / 2, 820,
               fade(t, e0 + 0.1, e1 - 0.55, 0.12, 0.2), 1.15 - 0.15 * ease(u * 4), int(8 * max(0, 1 - u * 3)))
        place(img, text_img("見るな。音だけを、聞け", "Medium", 46, (200, 205, 220), 0.12, 0.0), W / 2, 980, fade(t, e0 + 0.4, e1 - 0.55, 0.2, 0.2))
        place(img, text_img("……目を開けて", "Medium", 64, (235, 240, 255), 0.12, 0.0), W / 2, 900, fade(t, e1 - 0.5, E.T_FACE2, 0.15, 0.05))


def freeze_ui(img, t):
    """動くな：車掌がこちらを見ている間、画面のふちが赤くなる"""
    f0, f1 = E.FREEZE1
    if not (f0 - 0.1 <= t < f1 + 0.2): return
    a = fade(t, f0 - 0.1, f1 + 0.2, 0.08, 0.2)
    pulse = 0.75 + 0.25 * math.sin((t - f0) * 14)
    yy, xx = np.mgrid[0:H:8, 0:W:8]
    r = np.sqrt(((xx - W / 2) / (W / 2)) ** 2 + ((yy - H / 2) / (H / 2)) ** 2)
    m = (np.clip((r - 0.75) / 0.6, 0, 1) ** 1.5 * 170 * a * pulse).astype(np.uint8)
    v = np.zeros(m.shape + (4,), np.uint8); v[..., 0] = 190; v[..., 3] = m
    img.alpha_composite(Image.fromarray(v, "RGBA").resize((W, H), Image.BILINEAR))
    u = t - f0
    glitch(img, text_img("動くな！", "Black", 140, (255, 90, 80), 0.1, 0.9, glow=(160, 0, 0)), W / 2, 360, a, 1.15 - 0.15 * ease(u * 4), int(8 * max(0, 1 - u * 3)))
    place(img, text_img("指も、体も、止めろ", "Bold", 48, WHITE, 0.15, 0.9), W / 2, 520, a)


def overlay(img, tau, debug=False):
    t = to_story(tau)
    img = img.convert("RGBA")
    d = ImageDraw.Draw(img)
    img.alpha_composite(OV.VIGNETTE)
    # 冒頭（フック）
    title(img, t, "終電で、目が覚めた。", 0.15, E.T_PEEK[0] + 0.1, y=330, size=70, weight="Bold")
    voice_sub(img, t, "「終点です……お降りください」", E.T_PEEK[0] + 0.15, E.T_RAISE[1] + 0.1, y=520, size=62)
    if 0.12 <= t < E.T_FACE - 0.08:
        ta = to_out(t); u = ta - to_out(0.12); a = fade(ta, to_out(0.12), to_out(E.T_FACE - 0.08), 0.2, 0.15)
        jit = int(np.random.default_rng(int(ta * 60)).integers(-8, 9)) if u < 0.3 else 0
        glitch(img, text_img("指を動かして、回避しろ！", "Black", 74, (255, 230, 90), 0.1, 0.9, glow=(255, 120, 0)),
               W / 2 + jit, 1420, a, 1.15 - 0.15 * ease(u * 4), int(10 * max(0, 1 - u * 3)))
        place(img, text_img("跳ぶ・しゃがむ・よける・目を閉じる・傾ける", "Bold", 40, WHITE, 0.2, 0.9), W / 2, 1530, fade(ta, to_out(0.12) + 0.4, to_out(E.T_FACE - 0.08), 0.25, 0.15))
    flash(img, t, E.T_FACE - 0.05, 0.1, (255, 255, 255), 160)
    if E.T_FACE - 0.05 <= t < E.T_BACK[1] + 0.1:
        u = t - E.T_FACE
        glitch(img, text_img("「切符を、拝見します」", "Black", 86, (235, 240, 255), 0.08, 0.85, glow=(40, 60, 160)), W / 2, 420, 1.0, 1.12 - 0.12 * ease(u * 4), int(12 * max(0, 1 - u * 3)))
    title(img, t, "逃げろ", E.RUN1 + 0.05, E.RUN1 + 1.4, y=330, size=96, weight="Black")
    for evs in (EV1C, EVCC):
        for i, (et, k) in enumerate(evs):
            prev = evs[i - 1][0] if i else None
            if k in ("jump", "duck"): finger_cue(img, t, et, k, prev)
            else: swipe_cue(img, t, et, k, prev)
    # 車内の暗転 → 目の前に車掌
    eyes_ui(img, t)
    flash(img, t, E.T_FACE2 - 0.02, 0.1, (255, 255, 255), 200)
    voice_sub(img, t, "「お降りください」", E.T_FACE2, E.T_TURND[1], y=420, size=84)
    if to_out(E.TAPDOOR[0]) - 0.4 <= tau < to_out(E.TAPDOOR[1]) + 0.5:
        mash_ui(img, tau, to_out(E.TAPDOOR[0]), to_out(E.TAPDOOR[1]), "連打でこじ開けろ！", dim=False, y0=1180)
    title(img, t, "ホームへ！", E.T_OUT[0], E.TILT[0] - 0.55, y=330, size=88, weight="Black")
    # ホーム：スマホを傾けろ
    tilt_ui(img, t)
    if E.T_GRAB - 0.6 <= t < S0 + 0.1:
        u = (t - (E.T_GRAB - 0.6)) / 0.5
        glitch(img, text_img("肩を、つかまれた！", "Black", 110, (255, 150, 140), 0.08, 0.85, glow=(160, 0, 0)), W / 2, 420, 1.0, 1.2 - 0.2 * ease(u * 3), int(10 * max(0, 1 - u)))
    if SLOW_OUT[0] - 0.4 <= tau < SLOW_OUT[1] + 0.6: mash_ui(img, tau, MASH[0], MASH[1], "連打で、振りほどけ！")
    # 分かれ道（3秒）
    if E.T_FORK <= t < E.T_WRONG:
        a = fade(t, E.T_FORK, E.T_WRONG, 0.25, 0.15)
        img.alpha_composite(Image.new("RGBA", (W, H), (0, 0, 0, int(70 * a))))
        title(img, t, "どっちに逃げる", E.T_FORK, E.T_WRONG, y=360, size=84, weight="Black", sub="コメントで答えて")
        place(img, text_img("← 線路", "Bold", 64, WHITE, 0.1), 240, 1180, a)
        place(img, text_img("出口 →", "Bold", 64, WHITE, 0.15), 840, 1180, a)
        u = t - E.T_FORK
        if 0 <= u < 3:
            n = 3 - int(u); fr = u - int(u)
            place(img, text_img(str(n), "Light", 200, WHITE, 0, 0.8, ink_center=True), W / 2, 1540, 1 - fr * 0.6, 1.12 - 0.12 * ease(fr * 2))
            r = 165
            d.ellipse([W / 2 - r, 1540 - r, W / 2 + r, 1540 + r], outline=(255, 255, 255, 60), width=3)
            d.arc([W / 2 - r, 1540 - r, W / 2 + r, 1540 + r], -90, -90 + 360 * (1 - fr), fill=RED + (230,), width=6)
    # 左（線路 → トンネル）
    title(img, t, "線路へ", E.T_WRONG + 0.05, E.T_DROPW + 0.6, y=330, size=88, weight="Black")
    title(img, t, "隠れろ", E.T_ARRW - 0.7, E.T_INW[1] + 0.1, y=330, size=88, weight="Black")
    title(img, t, "……来る", E.T_INW[1] + 0.05, E.FREEZE1[0] - 0.05, y=330, size=72, weight="Bold", fill=(235, 240, 255))
    freeze_ui(img, t)
    title(img, t, "……行った？", E.FREEZE1[1] + 0.25, E.T_LOOKW[1] - 0.2, y=330, size=80, weight="Bold", fill=(235, 240, 255))
    voice_sub(img, t, "「切符を、拝見します」", E.T_SIDE + 0.15, E.T_LUNGE, y=1400, size=72)
    flash(img, t, T_HIT, 0.07, (255, 255, 255), 255)
    if T_HIT <= t < T_DEADX:
        img.alpha_composite(Image.new("RGBA", (W, H), (120, 0, 0, 70)))
    if T_DEADX <= t < E.T_REW:
        k = min(1, (t - T_DEADX) / 0.25)
        img.alpha_composite(Image.new("RGBA", (W, H), (0, 0, 0, int(245 * k))))
        u = t - T_DEADX; jit = int(np.random.default_rng(int(t * 60)).integers(-6, 7)) if u < 0.4 else 0
        place(img, text_img("DEAD", "Black", 230, RED, 0.25, 0.0, glow=(120, 0, 0)), W / 2 + jit, 900, k)
        place(img, text_img("車掌は、乗客を降ろさない。", "Medium", 46, (210, 205, 196), 0.15, 0.0), W / 2, 1090, fade(t, T_DEADX + 0.4, E.T_REW + 1, 0.4, 0.1))
    # 巻き戻し
    if E.T_REW <= t < E.T_CORRECT:
        for y in range(0, H, 5): d.line([(0, y), (W, y)], fill=(0, 0, 0, 55))
        place(img, text_img("◀◀ REWIND", "SemiBold", 40, WHITE, 0.25, 0.6), 220, 160, 1.0 if int(t * 3) % 2 == 0 else 0.4)
        tc = f"00:00:{max(0, 25 - int((t - E.T_REW) * 10)):02d}:{int((t * 30) % 30):02d}"
        place(img, text_img(tc, "Medium", 34, WHITE, 0.1, 0.6), W - 220, 160, 0.85)
    # 右（出口 → 夜の街 → 知らない切符）
    title(img, t, "出口へ", E.T_CORRECT + 0.1, EVCC[0][0] - 0.9, y=330, size=88, weight="Black")
    if to_out(E.TAPSHUT[0]) - 0.4 <= tau < to_out(E.TAPSHUT[1]) + 0.5:
        mash_ui(img, tau, to_out(E.TAPSHUT[0]), to_out(E.TAPSHUT[1]), "連打で、閉めろ！", dim=False, y0=1300)
    title(img, t, "……閉まった", E.T_CLOSED + 0.15, E.T_BANG - 0.05, y=330, size=80, weight="Bold", fill=(235, 240, 255))
    flash(img, t, E.T_BANG - 0.02, 0.08, (255, 255, 255), 200)
    if E.T_BANG <= t < E.T_TICKET[0] - 0.05:
        u = t - E.T_BANG
        glitch(img, text_img("ドンッ！", "Black", 150, (255, 255, 255), 0.08, 0.85, glow=(160, 0, 0)), W / 2, 380, fade(t, E.T_BANG, E.T_TICKET[0] - 0.05, 0.02, 0.15), 1.25 - 0.25 * ease(u * 5), int(14 * max(0, 1 - u * 4)))
    title(img, t, "切符を、差し出せ", E.T_TICKET[0] + 0.2, E.T_STAMP - 0.05, y=330, size=72, weight="Bold", fill=(255, 225, 160))
    if E.T_STAMP - 0.02 <= t < E.T_STAMP + 0.5:
        u = t - E.T_STAMP
        glitch(img, text_img("ポン", "Black", 130, (230, 60, 50), 0.08, 0.85, glow=(120, 0, 0)), W / 2, 380, fade(t, E.T_STAMP - 0.02, E.T_STAMP + 0.5, 0.02, 0.2), 1.3 - 0.3 * ease(u * 6), 0)
    voice_sub(img, t, "「拝見しました」", E.T_STAMP + 0.45, E.T_RETRACT[1], y=420, size=84)
    if t >= E.T_SUCCESS:                                  # 暗転 → 逃走成功。
        k = min(1, (t - E.T_SUCCESS) / 0.25)
        img.alpha_composite(Image.new("RGBA", (W, H), (0, 0, 0, int(235 * k))))
        a = fade(t, E.T_SUCCESS + 0.3, E.DUR + 1, 0.4, 0.1)
        place(img, text_img("逃走成功。", "Black", 112, (255, 255, 255), 0.12, glow=(60, 80, 160)), W / 2, 860, a)
        place(img, text_img("乗車券、確かに拝見しました。", "Medium", 44, (220, 214, 204), 0.05), W / 2, 1000, fade(t, E.T_SUCCESS + 1.0, E.DUR + 1, 0.4, 0.1))
        place(img, text_img(os.environ.get("END_LINE", "フォローして次回に備えよ。"), "Medium", 50, (220, 214, 204), 0.12), W / 2, 1120, fade(t, E.T_SUCCESS + 1.7, E.DUR + 1, 0.4, 0.1))
        if t >= E.T_SUCCESS + 2.3:                       # ゲーム版への案内（リンクから遊べる）
            a = fade(t, E.T_SUCCESS + 2.3, E.DUR + 1, 0.35, 0.1); pulse = 1.0 + 0.04 * math.sin((t - E.T_SUCCESS) * 6)
            place(img, text_img("「逃げろ」ゲーム配信開始", "Black", 64, (255, 214, 120), 0.12, glow=(160, 90, 0)), W / 2, 1290, a, pulse)
            place(img, text_img(os.environ.get("GAME_LINE", "▶ プロフィールのリンクから遊べます"), "Bold", 46, (255, 255, 255), 0.12, glow=(160, 90, 0)), W / 2, 1385, a)
    if debug:
        d = ImageDraw.Draw(img)
        d.text((W - 40, 70), f"{tau:5.2f}s (t={t:5.2f})", font=OV.font("Bold", 30), fill=(255, 255, 255), anchor="rm")
    return img


# ---------------- 音 ----------------
def tt(s): return np.arange(int(s * SR)) / SR
def thud(r, dur=0.3, f=65, g=14):
    q = tt(dur); return (np.sin(2 * np.pi * f * q) + r.normal(0, 0.5, len(q))) * np.exp(-q * g)
def step(r):
    q = tt(0.08); return (thud(r, 0.08, 85, 55) * 0.8 + bandnoise(r, 0.08, 1500, 6000) * 0.2) * np.exp(-q * 20)
def shoe(r):
    """コツッ（車掌の革靴）"""
    q = tt(0.1); return (np.sin(2 * np.pi * 900 * q) * 0.3 + bandnoise(r, 0.1, 1200, 7000)) * np.exp(-q * 45)
def kachi(r):
    """カチッ（改札鋏）"""
    q = tt(0.06); return (sum(np.sin(2 * np.pi * f * q) for f in (3800, 5200, 7100)) / 3 + bandnoise(r, 0.06, 3000, 10000) * 0.6) * np.exp(-q * 110)
def whistle(r, dur=0.7):
    q = tt(dur); f = 2900 + 120 * np.sign(np.sin(2 * np.pi * 28 * q))
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.minimum(1, q / 0.02) * np.exp(-q * 1.5) * 0.6
def click(r, f=2600):
    q = tt(0.05); return np.sin(2 * np.pi * f * q) * np.exp(-q * 80) + bandnoise(r, 0.05, 2000, 8000) * np.exp(-q * 90) * 0.5
def slide(r, dur=0.45):
    q = tt(dur); return bandnoise(r, dur, 200, 2500) * np.sin(np.pi * q / dur) ** 2


def story_audio(total=E.DUR):
    n = int(total * SR); a = np.zeros(n); r = np.random.default_rng(13)
    def add(t0, sig, g=1.0):
        i = int(t0 * SR); j = min(n, i + len(sig))
        if 0 <= i < n: a[i:j] += sig[: j - i] * g
    tx = np.arange(n) / SR
    car = tx < E.T_OUT[0]
    dark = (tx >= E.EYES[0]) & (tx < E.EYES[1])
    tunnel = (tx >= E.T_DROPW) & (tx < E.T_CORRECT)
    street = tx >= E.T_ARRC - 0.3
    hum = np.sin(2 * np.pi * 120 * tx) * 0.3 + bandnoise(r, total, 90, 500) * 0.4                         # 蛍光灯と止まった車両のうなり
    amb = hum * car * (~dark) * 0.6 + bandnoise(r, total, 40, 220) * 0.5 * (~street)                        # 地下の低いうなり
    amb += bandnoise(r, total, 150, 1200) * tunnel * 0.4                                                     # トンネルの風
    amb += bandnoise(r, total, 60, 400) * street * 0.25                                                      # 夜の街
    a += amb * 0.5
    # 冒頭：目覚め → コツ、コツ……「終点です」→ カチッ → 走ってくる
    for k in range(3): add(E.T_PEEK[0] + 0.25 * k, shoe(r), 0.4)
    add(E.T_PEEK[0] + 0.2, whisper(r, 1.2, 5), 0.25)
    add(E.T_RAISE[0], kachi(r), 0.6); add(E.T_RAISE[0] + 0.18, kachi(r), 0.6)
    s = E.T_RUSH0
    while s < E.T_FACE: add(s, shoe(r), 0.5 + 0.5 * (s - E.T_RUSH0)); s += 0.14
    add(E.T_FACE - 0.25, kukuku(r, 0.8, 170), 0.4)
    # 走る足音
    for st, en, sp in ((E.RUN1, E.T_EL0, 0.3), (E.T_OUT[0], E.T_FORK - 0.3, 0.32), (E.T_WRONG + 0.2, E.T_ARRW, 0.31), (E.T_CORRECT + 0.2, E.T_ARRC, 0.29)):
        s = st
        while s < en: add(s, step(r), 0.35); s += sp
    # 追ってくる靴音と改札鋏
    for t0, t1, lag_tab in ((E.RUN1 + 0.3, E.T_EL0, E.LAG_A), (E.T_OUT[1], E.T_FORK - 1.0, E.LAG_B)):
        s = t0; k = 0
        while s < t1:
            lag = float(np.interp(s, *lag_tab)); g = 0.4 * float(np.clip(3.0 / max(lag, 0.6), 0.12, 1.0))
            add(s, shoe(r), g)
            if k % 4 == 0: add(s + 0.07, kachi(r), g * 0.8)
            s += 0.2; k += 1
    for et, k in EV1C + EVCC:
        w = tt(0.4)
        if k in ("jump", "duck"):
            f = (300 + 900 * w / 0.4) if k == "jump" else (900 - 700 * w / 0.4)
            add(et - 0.2, np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-w * 5), 0.3)
        else:
            add(et - 0.3, bandnoise(r, 0.4, 600, 4000) * np.sin(np.pi * w / w[-1]) ** 2, 0.4)
        add(et + 0.05, thud(r, 0.15, 80, 25), 0.25)
    # 目を閉じろ：明かりが消える音 → 暗闇でカチ、カチ……が左から右へ耳元を通りすぎる
    add(E.EYES[0] - 0.05, thud(r, 0.4, 50, 9) + bandnoise(r, 0.4, 2000, 8000) * np.exp(-tt(0.4) * 20) * 0.5, 0.7)
    s = E.EYES[0] + 0.3
    while s < E.EYES[1] - 0.2:
        u = (s - E.EYES[0]) / (E.EYES[1] - E.EYES[0]); g = 0.2 + 0.8 * math.sin(math.pi * u)
        add(s, shoe(r), 0.45 * g); add(s + 0.1, kachi(r), 0.7 * g); s += 0.32
    add(E.EYES[1] - 0.45, whisper(r, 0.8, 7), 0.5)
    add(E.T_FACE2, kukuku(r, 0.7, 180), 0.5)
    # 扉をこじ開ける
    b = E.TAPDOOR[0]
    while b < E.TAPDOOR[1]: add(b, thud(r, 0.1, 140, 35) + bandnoise(r, 0.1, 1000, 5000) * 0.3, 0.3); b += 0.12
    add(E.TAPDOOR[1] - 0.1, slide(r, 0.5), 0.6)
    # ホーム：乗客は動かない（静か）。傾けるたびに風の音
    q = tt(E.TILT[1] - E.TILT[0] + 0.4); add(E.TILT[0] - 0.2, bandnoise(r, len(q) / SR, 300, 2500) * (0.5 + 0.5 * np.abs(np.sin(2 * np.pi * q / 1.65))), 0.25)
    add(E.TILT[0] + 0.5, whistle(r, 0.6), 0.25)
    # 肩をつかまれる
    add(E.T_GRAB - 0.05, thud(r, 0.3, 90, 14), 0.8); add(E.T_GRAB, kachi(r), 0.9); add(E.T_GRAB + 0.05, kukuku(r, 0.7, 160), 0.5)
    for c in (E.T_FORK + 0.0, E.T_FORK + 1.0, E.T_FORK + 2.0):
        q = tt(0.15); add(c, np.sin(2 * np.pi * 880 * q) * np.exp(-q * 20), 0.4)
    # 左：飛び降りる → 隠れる → コツ、カチ……近づく → 止まる（動くな）→ 遠ざかる → すぐ隣
    add(E.T_DROPW + 0.15, thud(r, 0.35, 60, 12) + bandnoise(r, 0.35, 500, 4000) * np.exp(-tt(0.35) * 15) * 0.4, 0.8)
    s = E.T_INW[1] + 0.05
    while s < E.T_GONE + 0.8:
        if not (E.FREEZE1[0] <= s < E.FREEZE1[1]):
            if s < E.FREEZE1[0]: g = 0.2 + 0.6 * (s - E.T_INW[1]) / (E.FREEZE1[0] - E.T_INW[1])
            else: g = max(0.03, 0.8 - (s - E.FREEZE1[1]) / 1.4)
            add(s, shoe(r), 0.5 * g); add(s + 0.1, kachi(r), 0.6 * g)
        s += 0.36
    add(E.FREEZE1[0] + 0.3, kachi(r), 0.9)
    i0, i1 = int((E.T_GONE + 0.8) * SR), int((T_HIT - 0.05) * SR)
    a[i0:i1] *= 0.15
    add(E.T_SIDE + 0.1, whisper(r, 1.0, 4), 0.45)
    add(E.T_SIDE + 0.2, kachi(r), 1.0)
    add(T_HIT - 0.05, kukuku(r, 0.8, 200), 0.7)
    q = tt(0.9); add(T_DEADX, np.sin(2 * np.pi * 48 * q) * np.exp(-q * 4), 1.0)
    q = tt(E.T_CORRECT - E.T_REW); add(E.T_REW, np.sin(2 * np.pi * np.cumsum(1200 - 800 * q / q[-1]) / SR) * 0.15 + r.normal(0, .08, len(q)))
    # 右：階段 → シャッターの下をくぐる → 夜の街 → シャッターがガシャン（指）→ 切符
    for et, k in EVCC: add(et + 0.05, thud(r, 0.4, 70, 10) + bandnoise(r, 0.4, 800, 5000) * np.exp(-tt(0.4) * 10) * 0.4, 0.5)
    b = E.TAPSHUT[0]                                                                                              # シャッターを引き下ろす（ガラガラ）
    while b < E.TAPSHUT[1]: add(b, bandnoise(r, 0.12, 300, 3000) * np.exp(-tt(0.12) * 10), 0.35); b += 0.11
    add(E.T_CLOSED, thud(r, 0.6, 50, 7) + bandnoise(r, 0.6, 400, 5000) * np.exp(-tt(0.6) * 8) * 0.8, 0.9)        # ガシャン
    i0, i1 = int((E.T_CLOSED + 0.5) * SR), int((E.T_BANG - 0.02) * SR); a[i0:i1] *= 0.2                          # 静寂
    add(E.T_BANG, thud(r, 0.8, 42, 5) + bandnoise(r, 0.8, 200, 6000) * np.exp(-tt(0.8) * 6) * 1.0, 1.2)         # ドンッ（体当たり＋金属が裂ける）
    add(E.T_BANG + 0.02, bandnoise(r, 0.35, 2500, 9000) * np.exp(-tt(0.35) * 9), 0.6)
    add(E.T_BANG + 0.1, kukuku(r, 0.9, 170), 0.45)
    q = tt(0.25); add(E.T_STAMP, (np.sin(2 * np.pi * 180 * q) * 0.8 + bandnoise(r, 0.25, 300, 2500) * 0.5) * np.exp(-q * 30), 1.0)   # ポン
    add(E.T_STAMP + 0.45, whisper(r, 0.9, 4), 0.4)
    add(E.T_RETRACT[0] + 0.1, bandnoise(r, 0.5, 300, 2000) * np.sin(np.pi * tt(0.5) / 0.5), 0.3)
    add(E.T_SUCCESS + 0.3, whistle(r, 1.2) * np.linspace(1, 0.1, int(1.2 * SR)), 0.2)                            # 遠くで笛
    return a


def hf_audio(paths, wins, total):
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
    ev = [et for et, _ in EV1C + EVCC]
    br = RB.build(t_n,
                  runs=[(E.RUN1, E.T_EL0, 0.8), (E.T_OUT[0], E.T_FORK + 0.3, 0.9), (E.T_WRONG + 0.2, E.T_ARRW + 0.3, 0.8), (E.T_CORRECT + 0.1, E.T_ARRC + 0.3, 0.85)],
                  calms=[(E.T_FORK + 0.3, E.T_WRONG, 0.7), (E.T_CLOSED + 0.3, E.T_BANG, 0.6)],
                  gasps=[E.T_FACE, E.T_FACE2, E.T_GRAB - 0.4, E.T_SIDE + 0.1, E.T_BANG + 0.1],
                  events=ev, relief=E.T_RETRACT[1] + 0.2,
                  zeros=[(E.EYES[0], E.EYES[1]), (E.T_INW[1], T_HIT), (E.T_DEAD, E.T_CORRECT)]) if RB.available() else np.zeros(t_n)
    br /= np.abs(br).max() + 1e-9
    story = sfx * 0.7 + br * 0.5
    if hf_paths and os.environ.get("HF_AUDIO", "1") != "0":
        hf = hf_audio(hf_paths, [REF1, REF2], E.DUR)
        hf /= np.abs(hf).max() + 1e-9
        tx = np.arange(t_n) / SR
        g = np.full(t_n, float(os.environ.get("HF_GAIN", 0.35)))
        for z0, z1 in ((E.EYES[0], E.EYES[1]), (E.T_INW[1], T_HIT - 0.05), (E.T_DEAD, E.T_CORRECT)): g[(tx >= z0) & (tx < z1)] = 0.0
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
        for fq, g in ((1568, 0.35), (2093, 0.3), (3136, 0.2)):
            q = tt(0.8); add(m1, np.sin(2 * np.pi * fq * q) * np.exp(-q * 5), g)
    mash_snd(*MASH)
    f0, f1 = to_out(E.FREEZE1[0]), to_out(E.FREEZE1[1]); b = f0                       # 動くな：心臓の音
    while b < f1:
        for dt, g in ((0, 1.0), (0.22, 0.7)):
            q = tt(0.15); add(b + dt, np.sin(2 * np.pi * 52 * q) * np.exp(-q * 22), 0.6 * g)
        b += 0.6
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
    sting_at(E.T_FACE2, 0.7)
    sting_at(T_HIT, 1.2)
    sting_at(E.T_BANG, 0.9)
    mash_snd(to_out(E.TAPSHUT[0]), to_out(E.TAPSHUT[1]))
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
    for t0, amp in ((T_HIT, 85), (E.T_FACE - 0.05, 25), (E.T_FACE2, 30), (E.T_GRAB, 20), (E.T_DROPW + 0.15, 25), (E.T_BANG, 60), (E.T_CLOSED, 18), (E.T_STAMP, 15)):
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


def final(h1, h2, out):
    tmp = tempfile.mkdtemp(dir=os.path.dirname(os.path.abspath(out)))
    enc = ["-c:v", "libx264", "-preset", "veryfast", "-crf", "15", "-pix_fmt", "yuv420p", "-an"]
    t0, t1 = REF1; k = (t1 - t0) / probe_dur(h1); a0 = os.path.join(tmp, "main0.mp4")
    run(["ffmpeg", "-v", "error", "-y", "-i", h1, "-vf", f"setpts=PTS*{k:.6f},scale={W}:{H}:flags=lanczos,fps={FPS},setsar=1,tpad=stop_mode=clone:stop_duration=1",
         "-frames:v", f"{round((t1 - t0) * FPS)}", *enc, a0]); print(f"  {os.path.basename(h1)}: x{k:.4f}")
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
    t0, t1 = REF2; k = (t1 - t0) / probe_dur(h2); b = os.path.join(tmp, "b.mp4")
    rest = (E.DUR - E.T_CORRECT) - (t1 - t0)
    run(["ffmpeg", "-v", "error", "-y", "-i", h2, "-vf", f"setpts=PTS*{k:.6f},scale={W}:{H}:flags=lanczos,fps={FPS},setsar=1,tpad=stop_mode=clone:stop_duration={rest + 1:.2f}",
         "-t", f"{E.DUR - E.T_CORRECT:.3f}", *enc, b]); print(f"  {os.path.basename(h2)}: x{k:.4f}")
    k1 = os.path.join(tmp, "k.mp4"); rw = os.path.join(tmp, "r.mp4")
    run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", f"color=c=black:s={W}x{H}:r={FPS}", "-t", f"{E.T_REW - REF1[1]}", *enc, k1])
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
    run(["ffmpeg", "-v", "error", "-y", "-ss", f"{S1:.4f}", "-i", a, "-frames:v", f"{round((REF1[1] - S1) * FPS)}", *enc, c2])
    lst = os.path.join(tmp, "l.txt")
    with open(lst, "w") as f:
        for p in (c0s, c0n, c1, c2, k1, rw, b): f.write(f"file '{p}'\n")
    base = os.path.join(tmp, "base.mp4"); run(["ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", lst, "-c", "copy", base])
    print("  base", probe_dur(base), "目標", DUR_OUT)
    wav = os.path.join(tmp, "mix.wav"); make_audio(wav, [h1, h2])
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
    print(E.summary()); print(f"冒頭スロー 0-{IA1:.2f} → 出力 0-{to_out(IA1):.2f} / スロー：物語 {S0:.2f}-{S1:.2f} → 出力 {SLOW_OUT[0]:.2f}-{SLOW_OUT[1]:.2f}（+{EXTRA:.2f}s）/ 全体 {DUR_OUT:.2f}s / 衝撃 {T_HIT:.2f}")
    if mode == "blockout": blockout(sys.argv[2])
    elif mode == "final": final(*sys.argv[2:5])
    elif mode == "preview":
        out = sys.argv[2]; taus = [float(x) for x in sys.argv[3:]]
        ims = []
        for tau in taus:
            t = to_story(tau); img = E.render3d(min(t, E.DUR - 0.01)).resize((W, H))
            ims.append(overlay(img, tau, debug=True).convert("RGB").resize((270, 480)))
        sheet = Image.new("RGB", (270 * 6, 480 * ((len(ims) + 5) // 6)))
        for i, im in enumerate(ims): sheet.paste(im, ((i % 6) * 270, (i // 6) * 480))
        sheet.save(out)
