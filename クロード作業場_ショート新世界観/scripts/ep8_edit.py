"""逃走POV 第8話（廃校の体育館×口裂け女）：スローモーション・テロップ・音・書き出し

  python3 ep8_edit.py blockout <出力mp4>
  python3 ep8_edit.py final <前半hf_A> <前半hf_B> <後半hf> <出力mp4>

時間は2種類ある：
  物語の時間 t（ブロックアウト・生成映像の時間）
  出力の時間 τ（肩をつかまれる場面をスローモーションにした、完成動画の時間）
結末はどちらも失敗（右＝放送室、左＝屋上の扉の向こうで待ち伏せ）。
"""
import math, os, subprocess, sys, tempfile, wave
import numpy as np
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import blockout_ep8 as E
import overlay_cinematic as OV
import real_breath as RB
from overlay_cinematic import text_img, place, glitch, fade, ease, title, tap_cue, finger_cue, flash, WHITE, RED
from final_edit import run, probe_dur

W, H, FPS, SR = 1080, 1920, 30, 44100
HIT_OFF = float(os.environ.get("HIT_OFF", -0.03))     # 放送室：生成映像で裂けた口が目の前に来る瞬間
HIT2_OFF = float(os.environ.get("HIT2_OFF", 0.05))   # 屋上の扉：飛び出した顔が目の前に来る瞬間
T_HIT = E.T_ERUPT + HIT_OFF
T_HIT2 = E.T_LUNGEF + E.LUNGEF_DUR * 0.6 + HIT2_OFF
REF1 = (0.0, round(E.T_DEAD + 0.6, 2))
REF1A, REF1B = (0.0, E.T_WRONG), (E.T_WRONG, round(E.T_DEAD + 0.6, 2))   # 前半は2本に分けて生成
REF2 = (E.T_CORRECT, round(E.T_FAIL + 0.5, 2))
# 生成映像で実際に越える・くぐる・よける瞬間（下書きの時刻からのずれ、コマ送りで確認）
PASS1 = [-0.15, -0.05, -0.30, -0.15, -0.15, -0.15, -0.30, -0.15]
PASS2 = [-0.22, -0.12, -0.18, -0.16, -0.12, -0.22]
def _cue_t(et, k, off):
    """合図の「その瞬間」：指が端に届くのは、実際の動きの0.1秒前"""
    return et + off - 0.1
EV1C = [(_cue_t(et, k, o), k) for (et, k), o in zip(E.EV1, PASS1)]
EV2C = [(_cue_t(et, k, o), k) for (et, k), o in zip(E.EV2, PASS2)]
KUCHI = "口裂け女が、追ってくる"

# ---------------- スローモーション（肩をつかまれる） ----------------
S0, S1 = E.T_GRAB - 0.35, E.T_BREAK + 0.1           # 物語の時間でこの区間を
RATE = 0.28                                          # この速さで再生
EXTRA = (S1 - S0) * (1 / RATE - 1)
DUR_OUT = E.DUR + EXTRA
BEATS = (S0 + 0.3, E.T_BREAK - 0.05)                 # 連打の始まりと満タン（物語の時間）

def to_story(tau):
    if tau < S0: return tau
    if tau < S0 + (S1 - S0) / RATE: return S0 + (tau - S0) * RATE
    return tau - EXTRA
def to_out(t):
    if t < S0: return t
    if t < S1: return S0 + (t - S0) / RATE
    return t + EXTRA
SLOW_OUT = (to_out(S0), to_out(S1))
BEATS_OUT = tuple(to_out(b) for b in BEATS)
MASH = (SLOW_OUT[0] + 0.25, BEATS_OUT[1])            # 連打する区間（出力の時間）
MASH_RATE = 8.0


def mash_ui(img, tau, m0, m1, label, dim=True, y0=1150):
    """連打：タップするたびにゲージが溜まり、満タンで「MAX!」"""
    a = fade(tau, m0 - 0.35, m1 + 0.45, 0.25, 0.2)
    if a <= 0: return
    d = ImageDraw.Draw(img)
    if dim: img.alpha_composite(Image.new("RGBA", (W, H), (20, 0, 40, int(60 * a))))
    p = min(1.0, max(0.0, (tau - m0) / (m1 - m0)))
    k = int(max(0.0, tau - m0) * MASH_RATE); ph = (max(0.0, tau - m0) * MASH_RATE) % 1
    shake = int(6 * (1 - ph)) * (1 if k % 2 else -1) if m0 <= tau < m1 else 0
    jit = int(np.random.default_rng(int(tau * 40)).integers(-5, 6)) if tau < m1 else 0
    glitch(img, text_img(label, "Black", 76, (255, 230, 90), 0.1, 0.9, glow=(255, 120, 0)), W / 2 + jit, y0, a, 1.0 + 0.05 * (1 - ph) * (tau < m1), 6)
    gx0, gx1, gy = 190, W - 190, y0 + 150
    d.rounded_rectangle([gx0, gy - 26, gx1, gy + 26], 26, outline=(255, 255, 255, int(200 * a)), width=5)
    fx = gx0 + 8 + (gx1 - gx0 - 16) * p
    if p > 0: d.rounded_rectangle([gx0 + 8, gy - 18, fx, gy + 18], 18, fill=(255, int(220 - 140 * p), int(60 - 40 * p), int(240 * a)))
    place(img, text_img(f"{int(p * 100)}%", "Black", 40, WHITE, 0.2, 0.9), gx1 + 80, gy, a)
    cx, cy = W / 2 + shake, y0 + 370
    r = 86 + 14 * (1 - ph) * (m0 <= tau < m1)
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(255, 255, 255, int(230 * a)))
    d.ellipse([cx - r - 10, cy - r - 10, cx + r + 10, cy + r + 10], outline=(255, 220, 60, int(220 * a)), width=6)
    place(img, text_img("連打", "Black", 46, (30, 30, 30), 0.0, 0.0), cx, cy, a)
    if m0 <= tau < m1:
        for j in range(3):
            q = ph + j / 3; q -= int(q); rr = 110 + 170 * q
            d.ellipse([cx - rr, cy - rr, cx + rr, cy + rr], outline=(255, 230, 90, int(160 * a * (1 - q))), width=5)
        rng = np.random.default_rng(k)
        place(img, text_img("TAP!", "Black", 54, (255, 235, 120), 0.1, 0.9, glow=(255, 120, 0)), cx + rng.integers(-260, 261), cy + rng.integers(-230, -120), a * (1 - ph * 0.8), 1.2 - 0.2 * ph)
    if m1 <= tau < m1 + 0.6:
        u = (tau - m1) / 0.6
        place(img, text_img("MAX!", "Black", 130, (255, 225, 80), 0.08, 0.8, glow=(255, 140, 0)), W / 2, cy + 200, 1 - u ** 2, 1.3 - 0.3 * ease(u * 3))
        rr = 100 + 320 * u
        d.ellipse([cx - rr, cy - rr, cx + rr, cy + rr], outline=(255, 225, 80, int(220 * (1 - u))), width=12)


def timing_ui(img, tau):
    """スロー中：「連打で、振りほどけ！」"""
    if SLOW_OUT[0] - 0.4 <= tau < SLOW_OUT[1] + 0.6: mash_ui(img, tau, MASH[0], MASH[1], "連打で、振りほどけ！")


def hold_ui(img, t, w, side, label, sub, col=(140, 240, 255), glow=(0, 120, 255), ring_label="長押し"):
    """長押し：画面の左／右半分が光り、押しっぱなしの指とゲージ"""
    h0, h1 = w
    a = fade(t, h0 - 0.45, h1 + 0.2, 0.2, 0.25)
    if a <= 0: return
    d = ImageDraw.Draw(img)
    p = min(1.0, max(0.0, (t - h0) / (h1 - h0)))
    pulse = 0.5 + 0.5 * math.sin(t * 12)
    x0 = 0 if side == "left" else W // 2
    img.alpha_composite(Image.new("RGBA", (W // 2, H), col + (int((40 + 40 * pulse) * a),)), (x0, 0))
    d.line([(W // 2, 300), (W // 2, H - 300)], fill=(255, 255, 255, int(120 * a)), width=4)
    jit = int(np.random.default_rng(int(t * 40)).integers(-5, 6)) if t < h0 + 0.4 else 0
    glitch(img, text_img(label, "Black", 84, col, 0.1, 0.9, glow=glow), W / 2 + jit, 470, a, 1.0, 6)
    cx, cy = (W / 4 if side == "left" else 3 * W / 4), 1250
    rr = 120 + 18 * pulse * (t >= h0)
    d.ellipse([cx - rr, cy - rr, cx + rr, cy + rr], outline=col + (int(220 * a),), width=8)
    d.ellipse([cx - 70, cy - 70, cx + 70, cy + 70], fill=(255, 255, 255, int(230 * a)))
    if t >= h0: d.arc([cx - rr - 18, cy - rr - 18, cx + rr + 18, cy + rr + 18], -90, -90 + 360 * p, fill=col + (int(255 * a),), width=12)
    place(img, text_img(ring_label, "Black", 40, (20, 40, 60), 0.0, 0.0), cx, cy, a)
    place(img, text_img(sub, "Bold", 48, WHITE, 0.2, 0.9), cx, cy + 200, a * (t >= h0))


def speed_lines(img, t, w):
    """長押しで加速中：画面の周りに流れる線"""
    a = fade(t, w[0], w[1], 0.3, 0.3)
    if a <= 0: return
    d = ImageDraw.Draw(img); rng = np.random.default_rng(int(t * 30))
    for _ in range(26):
        ang = rng.uniform(0, 2 * math.pi); r0 = rng.uniform(420, 620); ln = rng.uniform(160, 380)
        cx, cy = W / 2, H / 2
        x0, y0 = cx + math.cos(ang) * r0 * 1.1, cy + math.sin(ang) * r0 * 1.7
        d.line([(x0, y0), (x0 + math.cos(ang) * ln, y0 + math.sin(ang) * ln * 1.5)], fill=(255, 255, 255, int(90 * a)), width=3)


from overlay_cinematic import AMBER, ICE
GREEN = (140, 255, 190)


def swipe_cue(img, t, et, kind, prev=None):
    """左右に滑る：指を左／右へスワイプ"""
    t0, t1 = et - 0.95, et + 0.35
    if prev is not None: t0 = max(t0, prev + 0.3)
    if not (t0 <= t <= t1): return
    a = fade(t, t0, t1, 0.15, 0.2)
    d = ImageDraw.Draw(img)
    sgn = -1 if kind == "left" else 1
    cy, cx = 1300, W / 2
    end = cx + sgn * 380
    p = ease((t - max(et - 0.8, t0)) / (et - max(et - 0.8, t0)))
    x = cx + (end - cx) * p
    d.line([(cx, cy), (end, cy)], fill=(255, 255, 255, int(70 * a)), width=4)
    for k in range(3):
        q = ((t * 2.2) + k / 3) % 1
        xx = cx + (end - cx) * q; s = 22
        d.line([(xx - s * sgn, cy - s), (xx, cy), (xx - s * sgn, cy + s)], fill=GREEN + (int(200 * a * (1 - q)),), width=5)
    for k in range(6):
        xx = x - k * 14 * sgn; r = 34 - k * 4
        d.ellipse([xx - r, cy - r, xx + r, cy + r], fill=(255, 255, 255, int(a * (200 - k * 32))))
    d.ellipse([x - 44, cy - 44, x + 44, cy + 44], outline=GREEN + (int(255 * a),), width=5)
    place(img, text_img("指を左へ" if sgn < 0 else "指を右へ", "Bold", 44, GREEN, 0.2, 0.9), cx, cy - 110, a)
    if et - 0.2 <= t <= et + 0.35:
        u = (t - (et - 0.2)) / 0.55
        glitch(img, text_img("左へ" if sgn < 0 else "右へ", "Black", 170, WHITE, 0.1, 0.85), W / 2 + sgn * 60 * ease(u * 2), 1000,
               min(1, (1 - u) * 3), 1.35 - 0.35 * ease(u * 3), int(14 * (1 - u)))


def spin_cue(img, t, et, prev=None):
    """ジャンプ台で1回転：指で円を描く"""
    t0, t1 = et - 1.05, et + 0.45
    if prev is not None: t0 = max(t0, prev + 0.3)
    if not (t0 <= t <= t1): return
    a = fade(t, t0, t1, 0.15, 0.2)
    d = ImageDraw.Draw(img)
    cx, cy, R = W / 2, 1420, 170
    d.ellipse([cx - R, cy - R, cx + R, cy + R], outline=(255, 255, 255, int(70 * a)), width=4)
    p = ease((t - max(et - 0.9, t0)) / (et + 0.3 - max(et - 0.9, t0)))
    ang = -math.pi / 2 + 2 * math.pi * p
    d.arc([cx - R, cy - R, cx + R, cy + R], -90, -90 + 360 * p, fill=AMBER + (int(230 * a),), width=10)
    for k in range(6):
        aa = ang - k * 0.12; r = 34 - k * 4
        x, y = cx + R * math.cos(aa), cy + R * math.sin(aa)
        d.ellipse([x - r, y - r, x + r, y + r], fill=(255, 255, 255, int(a * (200 - k * 32))))
    x, y = cx + R * math.cos(ang), cy + R * math.sin(ang)
    d.ellipse([x - 44, y - 44, x + 44, y + 44], outline=AMBER + (int(255 * a),), width=5)
    place(img, text_img("指で円を描け", "Bold", 44, AMBER, 0.2, 0.9), cx, cy - R - 80, a)
    if et - 0.35 <= t <= et + 0.4:
        u = (t - (et - 0.35)) / 0.75
        glitch(img, text_img("回れ", "Black", 200, WHITE, 0.1, 0.85), W / 2, 960, min(1, (1 - u) * 3), 1.35 - 0.35 * ease(u * 3), int(14 * (1 - u)))


def move_cues(img, t, events):
    for i, (et, k) in enumerate(events):
        prev = events[i - 1][0] if i else None
        if k in ("jump", "duck"): finger_cue(img, t, et, k, prev)
        elif k in ("left", "right"): swipe_cue(img, t, et, k, prev)
        elif k == "spin": spin_cue(img, t, et, prev)


def overlay(img, tau, debug=False):
    t = to_story(tau)
    img = img.convert("RGBA")
    d = ImageDraw.Draw(img)
    img.alpha_composite(OV.VIGNETTE)
    if t < 1.75: OV.danger(img, t, KUCHI)                # 顔が迫る瞬間は文字を消す
    if 0.25 <= t < 1.75:
        u = t - 0.25; a = fade(t, 0.25, 1.75, 0.1, 0.1)
        jit = int(np.random.default_rng(int(t * 60)).integers(-8, 9)) if u < 0.3 else 0
        glitch(img, text_img("指を動かして、回避しろ！", "Black", 74, (255, 230, 90), 0.1, 0.9, glow=(255, 120, 0)),
               W / 2 + jit, 1300, a, 1.15 - 0.15 * ease(u * 4), int(10 * max(0, 1 - u * 3)))
        place(img, text_img("跳ぶ・しゃがむ・左右・連打・長押し", "Bold", 42, WHITE, 0.2, 0.9), W / 2, 1420, fade(t, 0.5, 1.75, 0.15, 0.1))
    # 本道
    title(img, t, "逃げろ", E.RUN1, E.TAP1[1] + 0.2, y=330, size=96, weight="Black")
    tap_cue(img, t, E.TAP1)
    move_cues(img, t, EV1C)
    if EV1C[0][0] - 1.15 < t < EV1C[0][0] - 0.85:
        place(img, text_img("指を画面に置いて", "Medium", 46, WHITE, 0.2), W / 2, 620, fade(t, EV1C[0][0] - 1.15, EV1C[0][0] - 0.85, 0.1, 0.1))
    title(img, t, "……はさみの音が、すぐ後ろ", E.GLANCE[0] + 0.2, E.GLANCE[1] + 0.1, y=330, size=70, weight="Black", fill=(255, 225, 220))
    flash(img, t, E.GLANCE[0] + 0.3, 0.12, (255, 255, 255), 90)
    if E.RUSH_T <= t < E.EV1B[0][0] - 0.25:             # 一気に来るぞ
        u = (t - E.RUSH_T) / 0.6
        glitch(img, text_img("一気に来るぞ！", "Black", 100, (255, 120, 90), 0.08, 0.85, glow=(255, 40, 0)), W / 2, 430,
               fade(t, E.RUSH_T, E.EV1B[0][0] - 0.25, 0.05, 0.15), 1.12 - 0.12 * ease(u * 2), int(14 * max(0, 1 - u)))
    if E.T_GRAB - 0.6 <= t < S0 + 0.1:
        u = (t - (E.T_GRAB - 0.6)) / 0.5
        glitch(img, text_img("つかまれた！", "Black", 120, (255, 120, 90), 0.08, 0.85, glow=(255, 40, 0)), W / 2, 420, 1.0, 1.2 - 0.2 * ease(u * 3), int(10 * max(0, 1 - u)))
    timing_ui(img, tau)
    title(img, t, "振りほどいた！", E.T_BREAK + 0.15, E.HOLDRUN[0] - 0.5, y=330, size=88, weight="Black", fill=(210, 255, 225))
    speed_lines(img, t, E.HOLDRUN)
    hold_ui(img, t, E.HOLDRUN, "left", "左画面を長押し！", "加速しろ", col=(255, 210, 90), glow=(255, 110, 0), ring_label="加速")
    title(img, t, "……離れた", E.HOLDRUN[1] + 0.1, E.T_FORK, y=330, size=80, weight="Bold", fill=(255, 238, 210))
    # 分かれ道
    if E.T_FORK <= t < E.T_WRONG:
        a = fade(t, E.T_FORK, E.T_WRONG, 0.3, 0.15)
        img.alpha_composite(Image.new("RGBA", (W, H), (0, 0, 0, int(70 * a))))
        title(img, t, "どっちに逃げる", E.T_FORK, E.T_WRONG, y=360, size=84, weight="Black", sub="コメントで答えて")
        place(img, text_img("← 左", "Bold", 70, WHITE, 0.15), 210, 1180, a)
        place(img, text_img("右 →", "Bold", 70, WHITE, 0.15), 870, 1180, a)
        u = t - E.T_FORK - 0.5
        if 0 <= u < 3:
            n = 3 - int(u); fr = u - int(u)
            place(img, text_img(str(n), "Light", 200, WHITE, 0, 0.8, ink_center=True), W / 2, 1540, 1 - fr * 0.6, 1.12 - 0.12 * ease(fr * 2))
            r = 165
            d.ellipse([W / 2 - r, 1540 - r, W / 2 + r, 1540 + r], outline=(255, 255, 255, 60), width=3)
            d.arc([W / 2 - r, 1540 - r, W / 2 + r, 1540 + r], -90, -90 + 360 * (1 - fr), fill=RED + (230,), width=6)
    # 右（ハズレ）：放送室
    title(img, t, "放送室へ", E.T_WRONG + 0.1, E.T_ARRW - 0.6, y=330, size=80, weight="Black")
    if E.T_SPK <= t < E.T_TURNW[0]:                     # スピーカーからのささやき
        a = fade(t, E.T_SPK, E.T_TURNW[0], 0.15, 0.2)
        jit = int(np.random.default_rng(int(t * 25)).integers(-4, 5))
        glitch(img, text_img("『……わたし、きれい？』", "Black", 78, (255, 215, 215), 0.1, 0.9, glow=(160, 0, 0)), W / 2 + jit, 1300, a, 1.0, 4)
    flash(img, t, T_HIT, 0.07, (255, 255, 255), 255)
    if T_HIT <= t < E.T_DEAD:
        img.alpha_composite(Image.new("RGBA", (W, H), (150, 0, 0, 55)))
    if E.T_DEAD <= t < E.T_REW:
        k = min(1, (t - E.T_DEAD) / 0.25)
        img.alpha_composite(Image.new("RGBA", (W, H), (0, 0, 0, int(245 * k))))
        u = t - E.T_DEAD; jit = int(np.random.default_rng(int(t * 60)).integers(-6, 7)) if u < 0.4 else 0
        place(img, text_img("DEAD", "Black", 230, RED, 0.25, 0.0, glow=(120, 0, 0)), W / 2 + jit, 900, k)
        place(img, text_img("声は、すぐ後ろからだった。", "Medium", 50, (210, 205, 196), 0.2, 0.0), W / 2, 1090, fade(t, E.T_DEAD + 0.4, E.T_REW + 1, 0.4, 0.1))
    # 巻き戻し（テロップなし）
    if E.T_REW <= t < E.T_CORRECT:
        for y in range(0, H, 5): d.line([(0, y), (W, y)], fill=(0, 0, 0, 55))
        place(img, text_img("◀◀ REWIND", "SemiBold", 40, WHITE, 0.25, 0.6), 220, 160, 1.0 if int(t * 3) % 2 == 0 else 0.4)
        tc = f"00:00:{max(0, 25 - int((t - E.T_REW) * 10)):02d}:{int((t * 30) % 30):02d}"
        place(img, text_img(tc, "Medium", 34, WHITE, 0.1, 0.6), W - 220, 160, 0.85)
    # 左
    if E.T_CORRECT <= t < E.T_DOPEN + 0.1:
        title(img, t, "左へ", E.T_CORRECT + 0.1, E.T_CORRECT + 1.3, y=330, size=88, weight="Black")
        move_cues(img, t, EV2C)
        title(img, t, "ロッカーに隠れろ", E.T_ARRL - 1.0, E.HOLD[0] - 0.5, y=330, size=84, weight="Black", fill=(255, 140, 140))
        hold_ui(img, t, E.HOLD, "right", "右画面を長押し！", "息を止めろ")
        title(img, t, "……行った", E.HOLD[1] + 0.05, E.T_OUTL[1] + 0.3, y=330, size=84, weight="Bold", fill=(210, 255, 225))
        h0 = EV2C[1][0]
        if h0 - 1.3 <= t < h0 - 0.4:                       # 連続ジャンプ
            u = (t - (h0 - 1.3)) / 0.6
            glitch(img, text_img("連続ジャンプ！", "Black", 100, (255, 230, 90), 0.08, 0.85, glow=(255, 120, 0)), W / 2, 430,
                   fade(t, h0 - 1.3, h0 - 0.4, 0.05, 0.15), 1.12 - 0.12 * ease(u * 2), int(14 * max(0, 1 - u)))
        if EV2C[1][0] - 0.3 <= t < EV2C[-1][0] + 0.6:     # 何台目か
            k = sum(t >= et - 0.1 for et, _ in EV2C[1:])
            place(img, text_img(f"{k} / 5", "Black", 64, WHITE, 0.15, 0.8), W / 2, 300, 0.9)
        title(img, t, "屋上へ", EV2C[-1][0] + 0.7, E.TAPD[0] - 0.2, y=330, size=88, weight="Black", fill=(255, 140, 140))
        mash_ui(img, to_out(t), to_out(E.TAPD[0]), to_out(E.TAPD[1]), "連打で、こじ開けろ！", dim=False, y0=470)
    flash(img, t, T_HIT2, 0.08, (255, 255, 255), 255)
    if T_HIT2 <= t < E.T_FAIL:
        img.alpha_composite(Image.new("RGBA", (W, H), (150, 0, 0, 60)))
    if t >= E.T_FAIL:                                   # 暗転 → 逃走失敗。
        k = min(1, (t - E.T_FAIL) / 0.15)
        img.alpha_composite(Image.new("RGBA", (W, H), (0, 0, 0, int(255 * k))))
        u = t - E.T_FAIL - 0.4; jit = int(np.random.default_rng(int(t * 60)).integers(-6, 7)) if 0 <= u < 0.4 else 0
        a = fade(t, E.T_FAIL + 0.4, E.DUR + 1, 0.12, 0.1)
        place(img, text_img("逃走失敗。", "Black", 112, (255, 90, 80), 0.12, glow=(170, 0, 0)), W / 2 + jit, 860, a, 1.15 - 0.15 * ease(max(0, u) * 4))
        place(img, text_img("扉の向こうで、待っていた。", "Medium", 46, (220, 214, 204), 0.12), W / 2, 1000, fade(t, E.T_FAIL + 1.0, E.DUR + 1, 0.4, 0.1))
        place(img, text_img(os.environ.get("END_LINE", "フォローして次回に備えよ。"), "Medium", 50, (220, 214, 204), 0.12), W / 2, 1120, fade(t, E.T_FAIL + 1.7, E.DUR + 1, 0.4, 0.1))
    if debug:
        d = ImageDraw.Draw(img)
        d.text((W - 40, 70), f"{tau:5.2f}s (t={t:5.2f})", font=OV.font("Bold", 30), fill=(255, 255, 255), anchor="rm")
    return img


# ---------------- 音 ----------------
def _band(n, lo, hi):
    f = np.fft.rfftfreq(n, 1 / SR); return ((f > lo) & (f < hi)).astype(float)
def bandnoise(r, dur, lo, hi):
    n = int(dur * SR); x = np.fft.irfft(np.fft.rfft(r.normal(0, 1, n)) * _band(n, lo, hi), n); return x / (np.abs(x).max() + 1e-9)


def roar(r, dur, base=90):
    """雪男・熊の咆哮：低い唸り＋ざらついた息"""
    q = np.arange(int(dur * SR)) / SR
    f = base * (1 + 0.25 * np.sin(2 * np.pi * 5 * q)) * (1.3 - 0.3 * q / dur)
    tone = np.sign(np.sin(2 * np.pi * np.cumsum(f) / SR)) * 0.5 + np.sin(2 * np.pi * np.cumsum(f * 2.02) / SR) * 0.3
    noise = bandnoise(r, dur, 250, 2200)
    env = np.minimum(1, q / 0.08) * np.minimum(1, (dur - q) / 0.3)
    return (tone * 0.6 + noise * 0.8) * env * (0.8 + 0.2 * np.sin(2 * np.pi * 9 * q))


def kukuku(r, dur, f0=150):
    """口裂け女の、喉の奥で笑う「ククク……」"""
    q = np.arange(int(dur * SR)) / SR
    ku = (np.sin(2 * np.pi * 5.5 * q - 1.2) > 0.45).astype(float)
    ku = np.convolve(ku, np.ones(220) / 220, mode="same")
    f = f0 * (1 + 0.15 * np.sin(2 * np.pi * 5.5 * q)) * (1.1 - 0.25 * q / dur)
    tone = np.sign(np.sin(2 * np.pi * np.cumsum(f) / SR)) * 0.3 + np.sin(2 * np.pi * np.cumsum(f * 3.1) / SR) * 0.2
    return (tone + bandnoise(r, dur, 600, 3500) * 0.7) * ku * np.minimum(1, (dur - q) / 0.2)


def whisper(r, dur=1.6, n=7):
    """ささやき声（「わ・た・し・き・れ・い？」のような息の音）"""
    q = np.arange(int(dur * SR)) / SR
    env = np.zeros_like(q)
    for i in range(n):
        c = (i + 0.5) / n * dur * 0.9; w = dur / n * 0.42
        env += np.exp(-((q - c) / w) ** 2) * (1.25 if i == n - 1 else 1.0)
    rise = 1 + 0.6 * (q > dur * 0.8) * (q - dur * 0.8) / (dur * 0.2)      # 語尾が上がる
    return (bandnoise(r, dur, 1500, 6500) * 0.8 + bandnoise(r, dur, 400, 1200) * 0.3 * rise) * env


def snip(r, open_=False):
    """はさみの「シャキン」"""
    q = np.arange(int(0.35 * SR)) / SR
    ring = sum(np.sin(2 * np.pi * f * q) * np.exp(-q * d) for f, d in ((3150, 9), (4720, 12), (6230, 16))) / 3
    scrape = bandnoise(r, 0.35, 3000, 9000) * np.exp(-q * (30 if not open_ else 14))
    return scrape * 0.8 + ring * (0.7 if not open_ else 0.35)


def heel(r):
    """ヒールの「カツッ」"""
    q = np.arange(int(0.12 * SR)) / SR
    return (np.sin(2 * np.pi * 2300 * q) * 0.5 + bandnoise(r, 0.12, 1500, 7000)) * np.exp(-q * 45)


def school_ambience(r, total):
    """廃校の環境音：蛍光灯のうなり＋部屋鳴り＋音程の狂ったチャイム"""
    n = int(total * SR); q = np.arange(n) / SR
    hum = (np.sin(2 * np.pi * 120 * q) * 0.5 + np.sin(2 * np.pi * 240 * q) * 0.25 + np.sign(np.sin(2 * np.pi * 120 * q)) * 0.05)
    hum *= 0.7 + 0.3 * np.sin(2 * np.pi * 0.37 * q)
    room = bandnoise(r, total, 80, 500) * 0.6
    chime = np.zeros(n)
    mel = [659, 523, 587, 392, 392, 587, 659, 523]          # 学校のチャイム（少し音程が狂っている）
    t0 = 0.6
    while t0 < total:
        for i, fq in enumerate(mel):
            fq *= (1 - 0.03 * (i % 3 == 1)) * (1 + 0.01 * math.sin(t0))
            qq = np.arange(int(1.4 * SR)) / SR
            sig = (np.sin(2 * np.pi * fq * qq) + 0.3 * np.sin(2 * np.pi * fq * 2.76 * qq)) * np.exp(-qq * 2.2)
            j = int((t0 + i * 0.62) * SR); k = min(n, j + len(sig))
            if j < n: chime[j:k] += sig[: k - j]
        t0 += 14.0
    return hum * 0.25 + room * 0.3 + chime * 0.35


def story_audio(total=E.DUR):
    n = int(total * SR); a = np.zeros(n); r = np.random.default_rng(9)
    def add(t0, sig, g=1.0):
        i = int(t0 * SR); j = min(n, i + len(sig))
        if 0 <= i < n: a[i:j] += sig[: j - i] * g
    tt = lambda s: np.arange(int(s * SR)) / SR
    tx = np.arange(n) / SR
    q = tt(0.9); add(0, np.sin(2 * np.pi * (45 + 60 * np.exp(-q * 9)) * q) * np.exp(-q * 3.5), 0.9)
    q = tt(0.24)
    for i in range(7):
        fq = 880 if i % 2 == 0 else 740
        tone = np.sign(np.sin(2 * np.pi * fq * q)) * 0.5 + np.sin(2 * np.pi * fq * 2 * q) * 0.2
        add(i * 0.4, tone * np.minimum(1, q / 0.01) * np.minimum(1, (q[-1] - q) / 0.02), 0.3 * (1 - 0.06 * i))
    # 環境音（体育館は反響が強い／放送室とロッカーの中は小さく／ハズレ直前と結末で止める）
    amb = school_ambience(r, total) * 0.16
    amb[(tx > E.T_ARRW) & (tx < E.T_CORRECT)] *= 0.5
    amb[(tx > E.T_INL[1]) & (tx < E.T_OUTL[0]) & (tx > E.T_CORRECT)] *= 0.35
    for z0, z1 in ((T_HIT - 1.2, E.T_CORRECT), (E.T_DOPEN - 0.3, total)):
        m = (tx >= z0) & (tx < z1); amb[m] *= np.clip((tx[m] - z0 - 0.4) * -2.5 + 1, 0, 1) if z0 == T_HIT - 1.2 else 0
    a += amb
    # 冒頭：マスクを外す → ククク → はさみ → ヒールで迫る
    add(E.T_MASK[0], kukuku(r, 1.0, 150), 0.7)
    add(1.5, snip(r), 0.9); add(1.85, snip(r), 1.0)
    s = 1.45
    while s < E.RUN1: add(s, heel(r), 0.5); s += 0.14
    for st, en, step in ((E.RUN1, E.T_FORK - 0.4, 0.33), (E.T_WRONG + 0.2, E.T_ARRW, 0.3), (E.T_CORRECT + 0.2, E.T_ARRL, 0.33), (E.T_OUTL[1], E.T_ARRD, 0.33)):
        s = st
        while s < en:
            q = tt(0.07); add(s, (r.normal(0, 1, len(q)) * 0.6 + np.sin(2 * np.pi * 90 * q)) * np.exp(-q * 60), 0.35)
            s += step / (1 + E.BOOST * E.win_env(s, E.TAP1) + E.HOLD_BOOST * E.win_env(s, E.HOLDRUN, 0.5))
    # 追ってくるヒールの音（だんだん遠ざかる長押しの加速中も）
    s = E.RUN1
    while s < E.HOLDRUN[1]:
        g = 0.28 * (1 - 0.8 * E.win_env(s, (E.HOLDRUN[0] + 0.5, E.HOLDRUN[1] + 2), 0.8)); add(s, heel(r), g); s += 0.2
    add(E.GLANCE[0] + 0.2, kukuku(r, 0.9, 165), 0.8); add(E.GLANCE[0] + 0.25, snip(r, True), 0.8)
    for et, k in EV1C + EV2C:
        w = tt(0.4)
        if k in ("jump", "duck"):
            f = (300 + 900 * w / 0.4) if k == "jump" else (900 - 700 * w / 0.4)
            add(et - 0.2, np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-w * 5), 0.3)
        else:
            q = tt(0.4); add(et - 0.3, bandnoise(r, 0.4, 600, 4000) * np.sin(np.pi * q / q[-1]) ** 2, 0.4)
        q = tt(0.15); add(et + 0.05, (np.sin(2 * np.pi * 80 * q) + r.normal(0, 0.5, len(q))) * np.exp(-q * 25), 0.25)
    for et, k in EV2C[1:]:                                 # ハードルの「カン」
        q = tt(0.2); add(et + 0.05, np.sin(2 * np.pi * 1700 * q) * np.exp(-q * 18), 0.18)
    q = tt(0.5); add(E.RUSH_T, np.sin(2 * np.pi * np.cumsum(300 + 900 * q / q[-1]) / SR) * np.exp(-q * 2), 0.4)   # 一気に来るぞ
    q = tt(0.5); add(EV2C[1][0] - 1.3, np.sin(2 * np.pi * np.cumsum(300 + 900 * q / q[-1]) / SR) * np.exp(-q * 2), 0.4)   # 連続ジャンプ
    b = E.TAP1[0]
    while b < E.TAP1[1]:
        q = tt(0.09); add(b, np.sin(2 * np.pi * 1400 * q) * np.exp(-q * 45), 0.25); b += E.BEAT / 2
    add(E.T_GRAB - 0.5, kukuku(r, 1.0, 180), 1.0)
    for k in range(3): add(E.T_GRAB + 0.1 + k * 0.25, snip(r), 0.9)
    for c in (E.T_FORK + 0.5, E.T_FORK + 1.5, E.T_FORK + 2.5):
        q = tt(0.15); add(c, np.sin(2 * np.pi * 880 * q) * np.exp(-q * 20), 0.4)
    # 放送室：扉を閉める → スピーカーのノイズとささやき → 静寂 → 爆音
    q = tt(0.3); add(E.T_DCLOSE[0] + 0.3, (np.sin(2 * np.pi * 65 * q) + r.normal(0, 0.5, len(q))) * np.exp(-q * 14), 0.7)
    q = tt(E.T_TURNW[0] - E.T_SPK + 0.2); add(E.T_SPK - 0.2, bandnoise(r, len(q) / SR, 300, 4000) * 0.15 * np.sin(np.pi * q / q[-1]))
    add(E.T_SPK + 0.05, whisper(r, 1.5), 0.6)
    add(E.T_SPK + 1.0, kukuku(r, 0.7, 140), 0.35)
    i0, i1 = int((T_HIT - 0.35) * SR), int(T_HIT * SR)
    a[i0:i1] *= np.linspace(1, 0, i1 - i0) ** 4
    q = tt(0.9); add(E.T_DEAD, np.sin(2 * np.pi * 48 * q) * np.exp(-q * 4), 1.0)
    q = tt(E.T_CORRECT - E.T_REW); add(E.T_REW, np.sin(2 * np.pi * np.cumsum(1200 - 800 * q / q[-1]) / SR) * 0.15 + r.normal(0, .08, len(q)))
    # ロッカー：扉を閉める → ヒールの音が近づき、目の前で止まる → ささやき → 遠ざかる
    q = tt(0.25); add(E.T_INL[1] - 0.1, bandnoise(r, 0.25, 500, 5000) * np.exp(-q * 18) + np.sin(2 * np.pi * 420 * q) * np.exp(-q * 20) * 0.4, 0.5)
    p0, p1 = E.T_PASSK; s = p0 - 0.6
    while s < p1 + 0.8:
        u = (s - p0) / (p1 - p0)
        if not (0.35 < u < 0.6): add(s, heel(r), 0.2 + 0.5 * math.exp(-((u - 0.45) / 0.35) ** 2))
        s += 0.42
    add(p0 + (p1 - p0) * 0.38, whisper(r, 0.9, 4), 0.45)
    add(p0 + (p1 - p0) * 0.4, snip(r, True), 0.35)
    q = tt(0.3); add(E.T_OUTL[0] + 0.05, bandnoise(r, 0.3, 500, 5000) * np.exp(-q * 14), 0.5)
    # 屋上の扉：ガンガン（連打）→ 一瞬の静寂 → 開いた瞬間に飛び出す（爆音）
    b = E.TAPD[0]
    while b < E.TAPD[1] - 0.05:
        q = tt(0.16); add(b, (np.sin(2 * np.pi * 95 * q) + bandnoise(r, 0.16, 200, 3000) * 0.7 + np.sin(2 * np.pi * 610 * q) * 0.3) * np.exp(-q * 22), 0.6); b += 1 / MASH_RATE
    i0, i1 = int((T_HIT2 - 0.3) * SR), int(T_HIT2 * SR)
    a[i0:i1] *= np.linspace(1, 0, i1 - i0) ** 4
    for k in range(3): add(T_HIT2 + 0.2 + k * 0.17, snip(r), 0.9)
    for k in range(4):                                   # 階段を転げ落ちる
        q = tt(0.25); add(E.T_FALL + 0.1 + k * 0.14, (np.sin(2 * np.pi * 70 * q) + bandnoise(r, 0.25, 300, 3000) * 0.6) * np.exp(-q * 14), 0.7 / (1 + k * 0.4))
    add(E.T_FAIL + 0.2, kukuku(r, 1.6, 130) * np.linspace(1, 0.2, int(1.6 * SR)), 0.5)    # 闇の中で笑う
    q = tt(1.6); add(E.T_FAIL + 0.4, np.sin(2 * np.pi * 41 * q) * np.exp(-q * 1.5), 0.8)
    return a


def make_audio(path):
    t_n = int(E.DUR * SR)
    a = story_audio()
    sfx = a / (np.abs(a).max() + 1e-9)
    ev = [et for et, _ in EV1C + EV2C]
    br = RB.build(t_n,
                  runs=[(2.3, E.T_FORK + 0.3, 0.8), (E.T_WRONG + 0.2, E.T_ARRW + 0.4, 0.8), (E.T_CORRECT + 0.1, E.T_ARRL, 0.8), (E.T_OUTL[1], E.T_ARRD + 0.3, 0.85)],
                  calms=[(E.T_FORK + 0.3, E.T_WRONG, 0.7), (E.T_ARRW + 0.4, E.T_TURNW[0], 0.5)],
                  gasps=[0.6, E.GLANCE[0] + 0.3, E.T_GRAB - 0.4, E.HOLD[1] + 0.15, E.T_DOPEN + 0.05],
                  events=ev, relief=None,
                  zeros=[(T_HIT - 0.35, T_HIT), (E.T_DEAD, E.T_CORRECT), (E.HOLD[0], E.HOLD[1]), (T_HIT2 - 0.3, E.DUR)]) if RB.available() else np.zeros(t_n)
    br /= np.abs(br).max() + 1e-9
    story = sfx * 0.7 + br * 0.5
    i0, i1 = int(S0 * SR), int(S1 * SR)
    seg = story[i0:i1]
    m = int(len(seg) / RATE)
    slow = np.interp(np.linspace(0, len(seg) - 1, m), np.arange(len(seg)), seg) * 0.55
    slow = np.convolve(slow, np.ones(6) / 6, mode="same")
    mix = np.concatenate([story[:i0], slow, story[i1:]])
    n = len(mix); r = np.random.default_rng(5)
    def add(t0, sig, g=1.0):
        i = int(t0 * SR); j = min(n, i + len(sig))
        if 0 <= i < n: mix[i:j] += sig[: j - i] * g
    tt = lambda s: np.arange(int(s * SR)) / SR
    so0, so1 = SLOW_OUT
    q = tt(0.7); add(so0 - 0.05, np.sin(2 * np.pi * np.cumsum(500 * np.exp(-q * 4) + 60) / SR) * np.exp(-q * 2), 0.6)
    q = tt(so1 - so0); add(so0, np.sin(2 * np.pi * 50 * q) * 0.15 * np.sin(np.pi * q / q[-1]))
    for k in range(4): add(so0 + 0.4 + k * 0.7, snip(r) * 0.8, 0.5)                    # スローの中のはさみ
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
    mash_snd(to_out(E.TAPD[0]), to_out(E.TAPD[1]) - 0.05)
    h0, h1 = to_out(E.HOLDRUN[0]), to_out(E.HOLDRUN[1])     # 長押しで加速：上がっていく「ヒュウゥゥン」
    q = tt(h1 - h0); add(h0, (np.sin(2 * np.pi * np.cumsum(200 + 700 * (q / q[-1]) ** 1.3) / SR) * 0.15 + bandnoise(r, h1 - h0, 800, 5000) * 0.12 * q / q[-1]) * np.minimum(1, q / 0.2))
    h0, h1 = to_out(E.HOLD[0]), to_out(E.HOLD[1])           # 息を止めている間の心臓の音
    b = h0
    while b < h1:
        for dt, g in ((0, 1.0), (0.22, 0.7)):
            q = tt(0.15); add(b + dt, np.sin(2 * np.pi * 52 * q) * np.exp(-q * 22), 0.45 * g)
        b += 0.7
    mix /= np.abs(mix).max() / 0.72
    def sting_at(t0, gain, f_laugh):
        q = np.arange(int(1.4 * SR)) / SR
        scream = np.fft.irfft(np.fft.rfft(r.normal(0, 1, len(q))) * _band(len(q), 900, 5000), len(q))
        scream = scream / np.abs(scream).max() * (1 + 0.5 * np.sin(2 * np.pi * 23 * q))
        chord = sum(np.sign(np.sin(2 * np.pi * f * q)) for f in (277, 294, 415, 587)) / 4
        sub = np.sin(2 * np.pi * (30 + 90 * np.exp(-q * 8)) * q)
        sting = (scream * 0.6 + chord * 0.45 + sub + kukuku(r, 1.4, f_laugh) * 0.6 + np.pad(snip(r), (0, len(q)))[: len(q)] * 0.8) * np.minimum(1, q / 0.004) * np.exp(-q * 2.0)
        j = int(to_out(t0) * SR); k = min(len(mix), j + len(sting)); mix[j:k] += sting[: k - j] * gain
    sting_at(T_HIT, 1.1, 190)
    sting_at(T_HIT2, 1.3, 220)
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
    for t0, amp in ((T_HIT, 80), (T_HIT2, 95), (E.T_DCLOSE[0] + 0.3, 18)):
        if t0 <= t < t0 + 0.6:
            kk = math.exp(-(t - t0) * 6) * amp
            img = img.transform(img.size, Image.AFFINE, (1, 0, math.sin(t * 90) * kk, 0, 1, math.cos(t * 77) * kk))
    if E.TAPD[0] <= t < E.TAPD[1]:                       # 扉を叩くたびに揺れる
        ph = ((t - E.TAPD[0]) * MASH_RATE) % 1; kk = 10 * (1 - ph)
        img = img.transform(img.size, Image.AFFINE, (1, 0, kk * (1 if int((t - E.TAPD[0]) * MASH_RATE) % 2 else -1), 0, 1, 0))
    return img


def blockout(out):
    wav = out.replace(".mp4", ".wav"); make_audio(wav)
    def fr(tau):
        t = to_story(tau)
        img = E.render3d(min(t, E.T_FAIL)).resize((W, H), Image.BILINEAR)
        if E.T_REW <= t < E.T_CORRECT: img = E.vhs(img, t)
        return overlay(shake(img, tau), tau, debug=True)
    encode(fr, int(DUR_OUT * FPS), wav, out)


def final(first_a, first_b, second, out):
    tmp = tempfile.mkdtemp(dir=os.path.dirname(os.path.abspath(out)))
    enc = ["-c:v", "libx264", "-preset", "veryfast", "-crf", "15", "-pix_fmt", "yuv420p", "-an"]
    pa = []
    for src, (t0, t1), nm in ((first_a, REF1A, "a1"), (first_b, REF1B, "a2")):
        k = (t1 - t0) / probe_dur(src); o = os.path.join(tmp, nm + ".mp4")
        run(["ffmpeg", "-v", "error", "-y", "-i", src, "-vf", f"setpts=PTS*{k:.6f},scale={W}:{H}:flags=lanczos,fps={FPS},setsar=1",
             "-frames:v", f"{round((t1 - t0) * FPS)}", *enc, o]); pa.append(o); print(f"  {os.path.basename(src)}: x{k:.4f}")
    a = os.path.join(tmp, "first.mp4"); la = os.path.join(tmp, "la.txt")
    with open(la, "w") as f: f.write(f"file '{pa[0]}'\nfile '{pa[1]}'\n")
    run(["ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", la, "-c", "copy", a])
    # 後半：下書きの長さに合わせ、暗転後は黒で埋める
    t0, t1 = REF2; k = (t1 - t0) / probe_dur(second); b = os.path.join(tmp, "b.mp4")
    rest = (E.DUR - E.T_CORRECT) - (t1 - t0)
    run(["ffmpeg", "-v", "error", "-y", "-i", second, "-vf", f"setpts=PTS*{k:.6f},scale={W}:{H}:flags=lanczos,fps={FPS},setsar=1,tpad=stop_mode=add:color=black:stop_duration={rest + 1:.2f}",
         "-t", f"{E.DUR - E.T_CORRECT:.3f}", *enc, b]); print(f"  {os.path.basename(second)}: x{k:.4f}")
    k1 = os.path.join(tmp, "k.mp4"); rw = os.path.join(tmp, "r.mp4")
    run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", f"color=c=black:s={W}x{H}:r={FPS}", "-t", f"{E.T_REW - REF1[1]}", *enc, k1])
    seg = E.T_DEAD - E.T_WRONG; dur = E.T_CORRECT - E.T_REW
    run(["ffmpeg", "-v", "error", "-y", "-ss", f"{E.T_WRONG}", "-t", f"{seg}", "-i", a, "-vf", f"reverse,setpts=PTS*{dur / seg:.5f},fps={FPS}", "-t", f"{dur}", *enc, rw])
    a0, a1, a2 = (os.path.join(tmp, f"a{i}.mp4") for i in range(3))
    run(["ffmpeg", "-v", "error", "-y", "-i", a, "-frames:v", f"{round(S0 * FPS)}", *enc, a0])
    run(["ffmpeg", "-v", "error", "-y", "-ss", f"{S0:.4f}", "-i", a, "-vf",
         f"trim=duration={S1 - S0:.4f},setpts=(PTS-STARTPTS)/{RATE},minterpolate=fps={FPS}:mi_mode=mci:mc_mode=aobmc:vsbmc=1,tpad=stop_mode=clone:stop_duration=1",
         "-frames:v", f"{round((S1 - S0) / RATE * FPS)}", *enc, a1])
    run(["ffmpeg", "-v", "error", "-y", "-ss", f"{S1:.4f}", "-i", a, *enc, a2])
    lst = os.path.join(tmp, "l.txt")
    with open(lst, "w") as f:
        for p in (a0, a1, a2, k1, rw, b): f.write(f"file '{p}'\n")
    base = os.path.join(tmp, "base.mp4"); run(["ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", lst, "-c", "copy", base])
    print("  base", probe_dur(base), "目標", DUR_OUT)
    wav = os.path.join(tmp, "mix.wav"); make_audio(wav)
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
    print(E.summary()); print(f"スロー：物語 {S0:.2f}-{S1:.2f} → 出力 {SLOW_OUT[0]:.2f}-{SLOW_OUT[1]:.2f}（+{EXTRA:.2f}s）/ 全体 {DUR_OUT:.2f}s / 衝撃 {T_HIT:.2f}, {T_HIT2:.2f}")
    if mode == "blockout": blockout(sys.argv[2])
    elif mode == "final": final(*sys.argv[2:6])
