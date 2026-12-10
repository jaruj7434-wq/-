"""逃走POV 第14話（廃遊園地×着ぐるみ）：スローモーション・テロップ・音・書き出し

  python3 ep14_edit.py blockout <出力mp4>
  python3 ep14_edit.py final <hf①> <hf②> <出力mp4>
  python3 ep14_edit.py preview <出力png> τ1 τ2 ...

画面に触れないアクション：動くな（鏡の迷路）／スマホを右・左に傾けろ（傾いた家）／スマホを振れ（つかまれたら振り払う）。
長押し：右画面を長押し（ジェットコースターの下を全力疾走）。
分かれ道：最初の道（出口ゲート）でそのまま逃走成功。
"""
import math, os, subprocess, sys, tempfile, wave
import numpy as np
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import blockout_ep14 as E
E.T_SUCCESS += float(os.environ.get("SUCCESS_OFF", 0.0))    # 生成映像で頭が外れた後の間に合わせる
E.DUR = E.T_SUCCESS + 5.5
import overlay_cinematic as OV
import real_breath as RB
from overlay_cinematic import text_img, place, glitch, fade, ease, title, finger_cue, flash, WHITE, RED
from final_edit import run, probe_dur
from ep8_edit import hold_ui, speed_lines, swipe_cue, bandnoise, _band, whisper, kukuku
from ep13_edit import phone_icon, voice_sub, hf_audio, encode

W, H, FPS, SR = 1080, 1920, 30, 44100
REF1 = (0.0, 16.4)
REF2 = (16.4, 33.1)
PASS1 = [float(x) for x in os.environ.get("PASS1", "-0.15,-0.2,-0.1").split(",")]
PASSC = float(os.environ.get("PASSC", "-0.1"))
def _cue_t(et, off): return et + off - 0.1
EV1C = [(_cue_t(et, o), k) for (et, k), o in zip(E.EV1, PASS1)]
EVCC = [(_cue_t(et, PASSC), k) for et, k in E.EVC]
FORK_SRC = tuple(float(x) for x in os.environ["FORK_SRC"].split(",")) if os.environ.get("FORK_SRC") else None
HEAD_OFF = float(os.environ.get("HEAD_OFF", 0.0))       # 生成映像で頭が外れる瞬間に合わせる
T_HEAD0 = E.T_HEADOFF[0] + HEAD_OFF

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
SLOW_OUT = (to_out(S0), to_out(S1))
SHAKE_W = (SLOW_OUT[0] + 0.25, to_out(E.T_BREAK - 0.05))     # 出力時間：スマホを振る
PINK = (255, 150, 200); PGLOW = (170, 20, 90)


def tilt_ui(img, t):
    """スマホを傾けろ：床ごと斜めの部屋。傾ける向きにスマホのアイコンを倒し、矢印で示す"""
    for (w0, w1), side, label, sub, b0, b1 in ((E.TILT_R, 1, "スマホを右に傾けろ！", "床が、傾いている", 0.45, -0.1), (E.TILT_L, -1, "今度は、左！", "反対に傾けろ", 0.0, 0.1)):
        if not (w0 - b0 <= t < w1 + b1): continue
        a = fade(t, w0 - b0, w1 + b1, 0.12, 0.08)
        u = t - (w0 - b0)
        glitch(img, text_img(label, "Black", 88, (140, 230, 255), 0.1, 0.9, glow=(0, 90, 200)), W / 2, 330, a, 1.12 - 0.12 * ease(u * 4), int(8 * max(0, 1 - u * 3)))
        place(img, text_img(sub, "Bold", 46, WHITE, 0.15, 0.9), W / 2, 450, a)
        k = ease(min(1, max(0, (t - (w0 - 0.3)) / 0.45)))
        ang = -side * 28 * k                                   # PILの回転は反時計回りが正
        ic = phone_icon(ang)
        if a < 1: ic.putalpha(ic.split()[3].point(lambda v: int(v * a)))
        img.alpha_composite(ic, (int(W / 2 - ic.width / 2), int(1440 - ic.height / 2)))
        d = ImageDraw.Draw(img)
        x0 = W / 2 + side * 200; y0 = 1440
        d.polygon([(x0, y0 - 44), (x0 + side * 78, y0), (x0, y0 + 44)], fill=(140, 230, 255, int(235 * a)))
        d.arc([W / 2 - 240, 1440 - 240, W / 2 + 240, 1440 + 240], -70 if side > 0 else 190, 10 if side > 0 else 250, fill=(140, 230, 255, int(210 * a)), width=8)


def freeze_ui(img, t):
    """動くな：鏡いっぱいの着ぐるみがきょろきょろ探す間、画面のふちが赤くなる"""
    f0, f1 = E.FREEZE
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
    place(img, text_img("どれが、本物だ……", "Bold", 48, WHITE, 0.15, 0.9), W / 2, 520, fade(t, f0 + 0.2, E.T_REAL - 0.05, 0.2, 0.1))
    if t >= E.T_REAL:
        place(img, text_img("……1体だけ、首が動いた", "Bold", 52, (255, 200, 200), 0.15, 0.9), W / 2, 520, fade(t, E.T_REAL, f1 + 0.2, 0.1, 0.2))


def shake_ui(img, tau):
    """スマホを振れ：スマホのアイコンが左右に大きく揺れる"""
    m0, m1 = SHAKE_W
    if not (m0 - 0.4 <= tau < m1 + 0.6): return
    a = fade(tau, m0 - 0.4, m1 + 0.6, 0.2, 0.3)
    img.alpha_composite(Image.new("RGBA", (W, H), (60, 0, 0, int(90 * a))))
    done = tau >= m1
    if not done:
        u = tau - (m0 - 0.4)
        jit = int(np.random.default_rng(int(tau * 40)).integers(-10, 11))
        glitch(img, text_img("スマホを振れ！", "Black", 124, (255, 230, 90), 0.1, 0.9, glow=(255, 110, 0)), W / 2 + jit, 760, a, 1.15 - 0.15 * ease(u * 4), 6)
        place(img, text_img("振り払え！", "Black", 76, WHITE, 0.15, 0.9, glow=(160, 0, 0)), W / 2, 900, a)
        ph = math.sin((tau - m0) * 2 * math.pi * 3.2)
        p = min(1, max(0, (tau - m0) / (m1 - m0)))
        ic = phone_icon(-ph * 24, 1.0)
        img.alpha_composite(ic, (int(W / 2 + ph * 120 - ic.width / 2), int(1400 - ic.height / 2)))
        d = ImageDraw.Draw(img)
        for s in (-1, 1):                                       # 揺れの線
            x = W / 2 + s * 290
            for k in range(3): d.arc([x - 60 - 26 * k, 1400 - 90 - 26 * k, x + 60 + 26 * k, 1400 + 90 + 26 * k], -40 if s > 0 else 140, 40 if s > 0 else 220, fill=(255, 230, 90, int(200 * a * (0.5 + 0.5 * abs(ph)))), width=6)
        d.rounded_rectangle([W / 2 - 300, 1640, W / 2 + 300, 1676], radius=18, outline=(255, 255, 255, int(200 * a)), width=4)
        d.rounded_rectangle([W / 2 - 296, 1644, W / 2 - 296 + 592 * p, 1672], radius=14, fill=(255, 230, 90, int(235 * a)))
    else:
        u = tau - m1
        glitch(img, text_img("振り払った！", "Black", 120, (255, 255, 255), 0.1, 0.9, glow=(255, 110, 0)), W / 2, 800, a, 1.25 - 0.25 * ease(u * 5), 0)


def overlay(img, tau, debug=False):
    t = to_story(tau)
    img = img.convert("RGBA")
    d = ImageDraw.Draw(img)
    img.alpha_composite(OV.VIGNETTE)
    # 冒頭（フック）
    title(img, t, "閉園した、遊園地。", 0.1, E.T_LIGHT + 0.25, y=330, size=72, weight="Bold")
    title(img, t, "……メリーゴーランドが、回りだした", E.T_LIGHT + 0.3, E.T_FACE - 0.1, y=330, size=56, weight="Bold", fill=(255, 225, 160))
    if 0.12 <= t < E.T_FACE - 0.08:
        ta = to_out(t); u = ta - to_out(0.12); a = fade(ta, to_out(0.12), to_out(E.T_FACE - 0.08), 0.2, 0.15)
        jit = int(np.random.default_rng(int(ta * 60)).integers(-8, 9)) if u < 0.3 else 0
        glitch(img, text_img("指を動かして、回避しろ！", "Black", 74, (255, 230, 90), 0.1, 0.9, glow=(255, 120, 0)),
               W / 2 + jit, 1420, a, 1.15 - 0.15 * ease(u * 4), int(10 * max(0, 1 - u * 3)))
        place(img, text_img("跳ぶ・しゃがむ・よける・止まる・傾ける・振る", "Bold", 38, WHITE, 0.2, 0.9), W / 2, 1530, fade(ta, to_out(0.12) + 0.4, to_out(E.T_FACE - 0.08), 0.25, 0.15))
    flash(img, t, E.T_FACE - 0.05, 0.1, (255, 255, 255), 160)
    if E.T_FACE - 0.05 <= t < E.T_BACK[1] + 0.1:
        u = t - E.T_FACE
        glitch(img, text_img("「あ・そ・ぼ？」", "Black", 96, PINK, 0.08, 0.85, glow=PGLOW), W / 2, 420, 1.0, 1.12 - 0.12 * ease(u * 4), int(12 * max(0, 1 - u * 3)))
    title(img, t, "逃げろ", E.RUN1 + 0.05, E.RUN1 + 1.2, y=330, size=96, weight="Black")
    for evs in (EV1C, EVCC):
        for i, (et, k) in enumerate(evs):
            prev = evs[i - 1][0] if i else None
            if k in ("jump", "duck"): finger_cue(img, t, et, k, prev)
            else: swipe_cue(img, t, et, k, prev)
    # 鏡の迷路：動くな
    title(img, t, "鏡の迷路へ", E.T_MAZE - 0.1, E.FREEZE[0] - 0.12, y=330, size=88, weight="Black")
    freeze_ui(img, t)
    title(img, t, "本物だ。走れ！", E.RESUME, E.TILT[0] - 0.5, y=330, size=88, weight="Black")
    # 傾いた家：スマホを右・左に傾けろ
    tilt_ui(img, t)
    # 右画面を長押し（ジェットコースターの下）
    speed_lines(img, t, E.HOLD_R)
    hold_ui(img, t, E.HOLD_R, "right", "右画面を長押し！", "全力で走れ", col=(255, 200, 90), glow=(220, 90, 0), ring_label="加速")
    for (w0, w1), txt in ((E.GLANCE, "スピードを上げてきた！"), (E.REACH, "つかまれる！")):
        if w0 - 0.05 <= t < w1 + 0.1:
            u = t - w0; jit = int(np.random.default_rng(int(t * 40)).integers(-8, 9))
            glitch(img, text_img(txt, "Black", 80 if len(txt) > 8 else 120, (255, 120, 120), 0.08, 0.9, glow=(160, 0, 0)), W / 2 + jit, 760,
                   fade(t, w0 - 0.05, w1 + 0.1, 0.05, 0.12), 1.2 - 0.2 * ease(u * 5), int(10 * max(0, 1 - u * 4)))
    # 肩をつかまれる → スマホを振れ
    if E.T_GRAB - 0.45 <= t < S0 + 0.1:
        u = (t - (E.T_GRAB - 0.45)) / 0.4
        glitch(img, text_img("肩を、つかまれた！", "Black", 110, (255, 150, 140), 0.08, 0.85, glow=(160, 0, 0)), W / 2, 420, 1.0, 1.2 - 0.2 * ease(u * 3), int(10 * max(0, 1 - u)))
    shake_ui(img, tau)
    # 分かれ道（3秒）
    if E.T_FORK <= t < E.T_GO:
        a = fade(t, E.T_FORK, E.T_GO, 0.25, 0.15)
        img.alpha_composite(Image.new("RGBA", (W, H), (0, 0, 0, int(70 * a))))
        title(img, t, "どっちに逃げる", E.T_FORK, E.T_GO, y=360, size=84, weight="Black", sub="コメントで答えて")
        place(img, text_img("← 観覧車", "Bold", 62, WHITE, 0.1), 250, 1180, a)
        place(img, text_img("出口ゲート →", "Bold", 62, WHITE, 0.15), 820, 1180, a)
        u = t - E.T_FORK
        if 0 <= u < 3:
            n = 3 - int(u); fr = u - int(u)
            place(img, text_img(str(n), "Light", 200, WHITE, 0, 0.8, ink_center=True), W / 2, 1540, 1 - fr * 0.6, 1.12 - 0.12 * ease(fr * 2))
            r = 165
            d.ellipse([W / 2 - r, 1540 - r, W / 2 + r, 1540 + r], outline=(255, 255, 255, 60), width=3)
            d.arc([W / 2 - r, 1540 - r, W / 2 + r, 1540 + r], -90, -90 + 360 * (1 - fr), fill=RED + (230,), width=6)
    # 出口ゲート → 振り返る → 手を振る → 頭を外す
    title(img, t, "出口ゲートへ", E.T_GO + 0.1, EVCC[0][0] - 0.95, y=330, size=88, weight="Black")
    title(img, t, "……追ってこない？", E.T_TURNB[0], E.T_WAVE[0] + 0.5, y=330, size=76, weight="Bold", fill=(235, 240, 255))
    voice_sub(img, t, "「ま・た・ね」", E.T_WAVE[0] + 0.55, T_HEAD0 - 0.05, y=420, size=86, col=PINK, glow=PGLOW)
    title(img, t, "……中は、空っぽだった", T_HEAD0 + 0.45, E.T_SUCCESS - 0.05, y=330, size=70, weight="Bold", fill=(255, 210, 210))
    if t >= E.T_SUCCESS:                                  # 暗転 → 逃走成功。
        k = min(1, (t - E.T_SUCCESS) / 0.25)
        img.alpha_composite(Image.new("RGBA", (W, H), (0, 0, 0, int(235 * k))))
        a = fade(t, E.T_SUCCESS + 0.3, E.DUR + 1, 0.4, 0.1)
        place(img, text_img("逃走成功。", "Black", 112, (255, 255, 255), 0.12, glow=(60, 80, 160)), W / 2, 860, a)
        place(img, text_img("中には、誰も入っていなかった。", "Medium", 44, (220, 214, 204), 0.05), W / 2, 1000, fade(t, E.T_SUCCESS + 1.0, E.DUR + 1, 0.4, 0.1))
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
def squeak(r):
    """キュッ（大きな靴がぬれた地面で鳴る）＋ボフッ"""
    q = tt(0.16); f = 1900 + 900 * np.sin(np.pi * q / 0.16) + r.uniform(-200, 200)
    s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.sin(np.pi * q / 0.16) ** 2 * 0.35
    return s + thud(r, 0.16, 70, 30) * 0.6
def jingle(r, dur=0.6):
    """鎖のジャラッ"""
    q = tt(dur); x = np.zeros_like(q)
    for k in range(9):
        i = int(r.uniform(0, dur * 0.6) * SR); qq = tt(0.08); f = r.uniform(2500, 6500)
        x[i:i + len(qq)] += (np.sin(2 * np.pi * f * qq) * np.exp(-qq * 60))[: len(x) - i]
    return x * 0.6
def carousel(total, r):
    """少し狂ったメリーゴーランドの音楽（オリジナルのワルツ。音程がゆらぐ）"""
    tx = np.arange(int(total * SR)) / SR
    mel = [0, 4, 7, 12, 11, 7, 4, 5, 9, 12, 9, 5, 4, 7, 11, 14, 12, 7, 3, 7, 10, 12, 8, 3]
    beat = 0.36; out = np.zeros_like(tx)
    wob = 1 + 0.025 * np.sin(2 * np.pi * 0.35 * tx) + 0.012 * np.sin(2 * np.pi * 2.1 * tx)
    nt = 0.0; k = 0
    while nt < total:
        f = 392 * 2 ** (mel[k % len(mel)] / 12) * (0.985 if (k // 24) % 2 else 1.0)
        i = int(nt * SR); q = tt(beat * 1.8); j = min(len(out), i + len(q))
        w = wob[i:j]; ph = 2 * np.pi * np.cumsum(f * w) / SR
        note = (np.sin(ph) + 0.35 * np.sin(2 * ph) + 0.15 * np.sin(5.04 * ph)) * np.exp(-q[: j - i] * 3.5)
        out[i:j] += note
        if k % 3 == 0:                                   # ベース（ブン・チャ・チャ）
            fb = 98 * 2 ** ((mel[(k // 3 * 3) % len(mel)] % 12) / 12)
            qb = tt(beat * 0.9); jb = min(len(out), i + len(qb)); out[i:jb] += np.sin(2 * np.pi * fb * qb[: jb - i]) * np.exp(-qb[: jb - i] * 6) * 0.6
        nt += beat; k += 1
    return out / (np.abs(out).max() + 1e-9)


def story_audio(total=E.DUR):
    n = int(total * SR); a = np.zeros(n); r = np.random.default_rng(14)
    def add(t0, sig, g=1.0):
        i = int(t0 * SR); j = min(n, i + len(sig))
        if 0 <= i < n: a[i:j] += sig[: j - i] * g
    tx = np.arange(n) / SR
    # 環境：夜風・遠い虫の音・ゆがんだ音楽（メリーゴーランドから離れるほど小さく、動くなとラストで止まる）
    a += bandnoise(r, total, 60, 900) * 0.18 + bandnoise(r, total, 3500, 6000) * 0.03 * (1 + np.sin(2 * np.pi * 7 * tx))
    mus = carousel(total, r)
    gm = np.interp(tx, [0, E.T_LIGHT - 0.01, E.T_LIGHT, E.T_FACE, E.RUN1 + 2, E.T_MAZE, E.FREEZE[0] - 0.3, E.FREEZE[0], E.RESUME, E.RESUME + 0.4, E.HOLD_R[0], E.T_FORK, E.T_ARR, E.T_WAVE[0], T_HEAD0, T_HEAD0 + 0.05, total],
                   [0, 0, 0.9, 0.8, 0.45, 0.35, 0.3, 0.0, 0.0, 0.25, 0.2, 0.18, 0.12, 0.22, 0.22, 0.0, 0.0])
    a += mus * gm
    add(E.T_LIGHT - 0.02, thud(r, 0.5, 55, 8) + bandnoise(r, 0.5, 2000, 8000) * np.exp(-tt(0.5) * 12) * 0.5, 0.8)    # バチン（電気が入る）
    add(E.T_HEAD[0], bandnoise(r, 0.5, 300, 2500) * np.sin(np.pi * tt(0.5) / 0.5) * 0.5, 0.4)                     # 首が回る（毛のこすれ）
    add(E.T_HEAD[0] + 0.2, kukuku(r, 0.9, 260), 0.35)                                                               # 頭の中でこもった笑い
    add(E.T_JUMP[1], squeak(r) * 1.4, 0.8)
    s = E.T_JUMP[1] + 0.2
    while s < E.T_FACE: add(s, squeak(r), 0.5 + 0.5 * (s - E.T_JUMP[1])); s += 0.17
    add(E.T_FACE - 0.25, kukuku(r, 0.8, 240), 0.5)
    # 走る足音
    for st, en, sp in ((E.RUN1, E.FREEZE[0] - 0.2, 0.3), (E.RESUME, E.HOLD_R[0], 0.3), (E.HOLD_R[0], E.T_GRAB, 0.22), (E.T_BREAK + 0.2, E.T_FORK - 0.2, 0.3), (E.T_GO + 0.2, E.T_ARR, 0.3)):
        s = st
        while s < en: add(s, step(r), 0.35); s += sp
    # 追ってくる大きな靴（キュッ、キュッ）と笑い声
    s = E.RUN1 + 0.3; k = 0
    while s < E.T_FORK:
        if not (E.FREEZE[0] - 0.2 <= s < E.RESUME):
            lag = float(np.interp(s, *E.LAG)); g = 0.45 * float(np.clip(2.5 / max(lag, 0.5), 0.1, 1.0))
            add(s, squeak(r), g)
            if k % 9 == 0: add(s + 0.05, kukuku(r, 0.7, 250), g * 0.6)
        s += 0.2 if E.HOLD_R[0] <= s < E.T_GRAB else 0.24; k += 1
    for et, k in EV1C + EVCC:
        w = tt(0.4)
        if k in ("jump", "duck"):
            f = (300 + 900 * w / 0.4) if k == "jump" else (900 - 700 * w / 0.4)
            add(et - 0.2, np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-w * 5), 0.3)
        else:
            add(et - 0.3, bandnoise(r, 0.4, 600, 4000) * np.sin(np.pi * w / w[-1]) ** 2, 0.4)
        add(et + 0.05, thud(r, 0.15, 80, 25), 0.25)
    add(E.EV1[0][0] + 0.05, bandnoise(r, 0.5, 1500, 7000) * np.exp(-tt(0.5) * 8), 0.4)                             # ポップコーンが散らばる
    add(E.EVC[0][0], jingle(r), 0.7)                                                                                 # 鎖
    # 鏡の迷路：動くな（心臓の音は make_audio）。止まっている間、鏡の向こうでクスクス
    add(E.FREEZE[0] + 0.2, whisper(r, 1.0, 5), 0.3)
    add(E.T_REAL - 0.05, bandnoise(r, 0.35, 300, 2500) * np.sin(np.pi * tt(0.35) / 0.35), 0.5)
    add(E.T_REAL + 0.1, kukuku(r, 0.6, 270), 0.45)
    add(E.RESUME, bandnoise(r, 0.3, 2000, 9000) * np.exp(-tt(0.3) * 12), 0.5)                                      # 鏡が割れるような高音
    # 傾いた家：床がきしむ
    for t0 in (E.TILT_R[0] - 0.15, E.TILT_L[0] - 0.15):
        q = tt(0.7); add(t0, np.sin(2 * np.pi * np.cumsum(140 + 60 * np.sin(2 * np.pi * 3 * q)) / SR) * np.exp(-q * 3) * 0.5 + bandnoise(r, 0.7, 200, 1500) * np.exp(-q * 4) * 0.4, 0.6)
    # 長押し：コースターの轟音が頭上を通る
    c0, c1 = E.T_COASTER
    q = tt(c1 - c0 + 1.2); env = np.interp(q, [0, 0.5, c1 - c0, c1 - c0 + 1.2], [0, 1, 1, 0])
    clack = (np.sin(2 * np.pi * 11 * q) > 0.9).astype(float) * bandnoise(r, len(q) / SR, 1500, 5000)
    add(c0 - 0.5, (bandnoise(r, len(q) / SR, 40, 400) * 0.9 + clack * 0.5 + bandnoise(r, len(q) / SR, 3000, 9000) * 0.25) * env, 0.9)
    add(E.GLANCE[0] + 0.05, kukuku(r, 0.7, 280), 0.6)
    add(E.REACH[0], bandnoise(r, 0.35, 400, 3500) * np.sin(np.pi * tt(0.35) / 0.35), 0.6)                          # 手袋が空を切る
    # 肩をつかまれる
    add(E.T_GRAB - 0.05, thud(r, 0.3, 90, 14), 0.8); add(E.T_GRAB + 0.05, kukuku(r, 0.7, 230), 0.6)
    for c in (E.T_FORK + 0.0, E.T_FORK + 1.0, E.T_FORK + 2.0):
        q = tt(0.15); add(c, np.sin(2 * np.pi * 880 * q) * np.exp(-q * 20), 0.4)
    # ラスト：手を振る → 頭を外す（スポッ）→ 中は空洞（ひゅう…）
    add(E.T_WAVE[0] + 0.5, whisper(r, 1.0, 4), 0.35)
    add(T_HEAD0, bandnoise(r, 0.45, 200, 2500) * np.sin(np.pi * tt(0.45) / 0.45) * 0.8, 0.6)
    q = tt(0.3); add(T_HEAD0 + 0.4, np.sin(2 * np.pi * np.cumsum(260 - 120 * q / 0.3) / SR) * np.exp(-q * 9), 0.6)  # スポッ
    q = tt(1.6); add(T_HEAD0 + 0.5, bandnoise(r, 1.6, 300, 900) * np.sin(np.pi * q / 1.6) * 0.5, 0.5)              # 空洞を風が抜ける
    i0, i1 = int((T_HEAD0 + 0.1) * SR), int(total * SR); a[i0:i1] *= 0.5
    q = tt(2.5); add(E.T_SUCCESS + 0.4, carousel(2.5, r) * np.linspace(0.25, 0, len(q)), 0.4)                     # 遠くで一瞬、音楽
    return a


def make_audio(path, hf_paths=None):
    t_n = int(E.DUR * SR)
    a = story_audio()
    sfx = a / (np.abs(a).max() + 1e-9)
    ev = [et for et, _ in EV1C + EVCC]
    br = RB.build(t_n,
                  runs=[(E.RUN1, E.FREEZE[0], 0.8), (E.RESUME, E.HOLD_R[0], 0.85), (E.HOLD_R[0], E.T_FORK + 0.3, 1.0), (E.T_GO + 0.1, E.T_ARR + 0.3, 0.85)],
                  calms=[(E.T_FORK + 0.3, E.T_GO, 0.7), (E.T_ARR + 0.3, E.T_SUCCESS, 0.6)],
                  gasps=[E.T_FACE, E.REACH[0], E.T_GRAB - 0.4, T_HEAD0 + 0.4],
                  events=ev, relief=E.T_ARR + 0.2,
                  zeros=[(E.FREEZE[0], E.FREEZE[1])]) if RB.available() else np.zeros(t_n)
    br /= np.abs(br).max() + 1e-9
    story = sfx * 0.7 + br * 0.5
    if hf_paths and os.environ.get("HF_AUDIO", "1") != "0":
        hf = hf_audio(hf_paths, [REF1, REF2], E.DUR)
        hf /= np.abs(hf).max() + 1e-9
        tx = np.arange(t_n) / SR
        g = np.full(t_n, float(os.environ.get("HF_GAIN", 0.35)))
        g[(tx >= E.FREEZE[0]) & (tx < E.FREEZE[1])] = 0.08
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
    m0, m1 = SHAKE_W; tb = m0                                                          # 振るたびにバサッ（着ぐるみの毛と布）
    while tb < m1:
        p = (tb - m0) / (m1 - m0); add(tb, bandnoise(r, 0.16, 300, 3500) * np.sin(np.pi * tt(0.16) / 0.16), 0.35 + 0.3 * p); tb += 1 / 6.4
    for fq, g in ((1568, 0.35), (2093, 0.3), (3136, 0.2)):
        q = tt(0.8); add(m1, np.sin(2 * np.pi * fq * q) * np.exp(-q * 5), g)
    add(m1, thud(r, 0.4, 60, 9), 0.6)
    f0, f1 = to_out(E.FREEZE[0]), to_out(E.FREEZE[1]); b = f0                          # 動くな：心臓の音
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
    sting_at(E.T_REAL, 0.45)
    sting_at(E.REACH[0], 0.5)
    sting_at(E.T_GRAB, 0.7)
    sting_at(T_HEAD0 + 0.4, 0.55)
    mix = np.tanh(mix * 1.4) / np.tanh(1.4)
    with wave.open(path, "wb") as wf:
        wf.setnchannels(1); wf.setsampwidth(2); wf.setframerate(SR); wf.writeframes((mix * 32767).astype(np.int16).tobytes())


def shake(img, tau):
    t = to_story(tau)
    for t0, amp in ((E.T_FACE - 0.05, 25), (E.T_GRAB, 20), (E.T_REAL, 8), (E.REACH[0], 12)):
        if t0 <= t < t0 + 0.6:
            kk = math.exp(-(t - t0) * 6) * amp
            img = img.transform(img.size, Image.AFFINE, (1, 0, math.sin(t * 90) * kk, 0, 1, math.cos(t * 77) * kk))
    if T_HEAD0 + 0.2 <= t < E.T_SUCCESS + 0.3:           # 頭を外した着ぐるみへ、ゆっくり寄る
        z = 1 + 0.4 * ease(min(1, (t - T_HEAD0 - 0.2) / (E.T_SUCCESS - T_HEAD0 - 0.2)))
        cx, cy = W * 0.44, H * 0.33
        x0 = min(max(0, cx - W / (2 * z)), W - W / z); y0 = min(max(0, cy - H / (2 * z)), H - H / z)
        img = img.crop((int(x0), int(y0), int(x0 + W / z), int(y0 + H / z))).resize((W, H), Image.BICUBIC)
    m0, m1 = SHAKE_W                                    # スマホを振る：画面が左右に大きく揺れる
    if m0 <= tau < m1 + 0.15:
        ph = math.sin((tau - m0) * 2 * math.pi * 3.2); kk = 40 * min(1, (tau - m0) / 0.2) * (1 if tau < m1 else max(0, 1 - (tau - m1) / 0.15))
        ang = ph * 4 * kk / 40
        img = img.rotate(ang, resample=Image.BILINEAR, center=(W / 2, H / 2), translate=(ph * kk, 0))
        img = img.resize((int(W * 1.08), int(H * 1.08)), Image.BILINEAR).crop((int(W * 0.04), int(H * 0.04), int(W * 0.04) + W, int(H * 0.04) + H))
    return img


def blockout(out):
    wav = out.replace(".mp4", ".wav"); make_audio(wav)
    def fr(tau):
        t = to_story(tau)
        img = E.render3d(min(t, E.DUR - 0.01)).resize((W, H), Image.BILINEAR)
        return overlay(shake(img, tau), tau, debug=True)
    encode(fr, int(DUR_OUT * FPS), wav, out)


def final(h1, h2, out):
    tmp = tempfile.mkdtemp(dir=os.path.dirname(os.path.abspath(out)))
    enc = ["-c:v", "libx264", "-preset", "veryfast", "-crf", "15", "-pix_fmt", "yuv420p", "-an"]
    parts = []
    for i, (src, (t0, t1)) in enumerate(((h1, REF1), (h2, REF2))):
        k = (t1 - t0) / probe_dur(src); p = os.path.join(tmp, f"m{i}.mp4")
        run(["ffmpeg", "-v", "error", "-y", "-i", src, "-vf", f"setpts=PTS*{k:.6f},scale={W}:{H}:flags=lanczos,fps={FPS},setsar=1,tpad=stop_mode=clone:stop_duration=1",
             "-frames:v", f"{round((t1 - t0) * FPS)}", *enc, p]); parts.append(p); print(f"  {os.path.basename(src)}: x{k:.4f}")
    m = os.path.join(tmp, "m.mp4"); lm = os.path.join(tmp, "lm.txt")
    with open(lm, "w") as f: f.write("".join(f"file '{p}'\n" for p in parts))
    run(["ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", lm, "-vf", f"tpad=stop_mode=clone:stop_duration={E.DUR - REF2[1] + 1:.2f}", "-t", f"{E.DUR:.3f}", *enc, m])
    a = m
    if FORK_SRC:                                         # 分かれ道を3秒に引きのばす
        f0, f1 = FORK_SRC
        q1, q2, q3 = (os.path.join(tmp, n) for n in ("q1.mp4", "q2.mp4", "q3.mp4"))
        run(["ffmpeg", "-v", "error", "-y", "-i", m, "-frames:v", f"{round(E.T_FORK * FPS)}", *enc, q1])
        kk = (E.T_GO - E.T_FORK) / (f1 - f0)
        run(["ffmpeg", "-v", "error", "-y", "-ss", f"{f0:.3f}", "-t", f"{f1 - f0:.3f}", "-i", m, "-vf",
             f"setpts=(PTS-STARTPTS)*{kk:.5f},minterpolate=fps={FPS}:mi_mode=mci:mc_mode=aobmc:vsbmc=1,setsar=1,tpad=stop_mode=clone:stop_duration=1",
             "-frames:v", f"{round((E.T_GO - E.T_FORK) * FPS)}", *enc, q2])
        run(["ffmpeg", "-v", "error", "-y", "-ss", f"{E.T_GO:.4f}", "-i", m, *enc, q3])
        a = os.path.join(tmp, "main.mp4"); lq = os.path.join(tmp, "lq.txt")
        with open(lq, "w") as f: f.write(f"file '{q1}'\nfile '{q2}'\nfile '{q3}'\n")
        run(["ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", lq, "-c", "copy", a])
    c0s, c0n, c1, c2 = (os.path.join(tmp, f"c{i}.mp4") for i in ("0s", "0n", "1", "2"))
    run(["ffmpeg", "-v", "error", "-y", "-i", a, "-vf",
         f"trim=duration={IA1 - IA0:.4f},setpts=(PTS-STARTPTS)/{RATE_A},minterpolate=fps={FPS}:mi_mode=mci:mc_mode=aobmc:vsbmc=1,tpad=stop_mode=clone:stop_duration=1",
         "-frames:v", f"{round((IA1 - IA0) / RATE_A * FPS)}", *enc, c0s])
    run(["ffmpeg", "-v", "error", "-y", "-ss", f"{IA1:.4f}", "-i", a, "-frames:v", f"{round((S0 - IA1) * FPS)}", *enc, c0n])
    run(["ffmpeg", "-v", "error", "-y", "-ss", f"{S0:.4f}", "-i", a, "-vf",
         f"trim=duration={S1 - S0:.4f},setpts=(PTS-STARTPTS)/{RATE},minterpolate=fps={FPS}:mi_mode=mci:mc_mode=aobmc:vsbmc=1,tpad=stop_mode=clone:stop_duration=1",
         "-frames:v", f"{round((S1 - S0) / RATE * FPS)}", *enc, c1])
    run(["ffmpeg", "-v", "error", "-y", "-ss", f"{S1:.4f}", "-i", a, "-vf", "tpad=stop_mode=clone:stop_duration=1", "-frames:v", f"{round((E.DUR - S1) * FPS)}", *enc, c2])
    lst = os.path.join(tmp, "l.txt")
    with open(lst, "w") as f:
        for p in (c0s, c0n, c1, c2): f.write(f"file '{p}'\n")
    base = os.path.join(tmp, "base.mp4"); run(["ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", lst, "-c", "copy", base])
    print("  base", probe_dur(base), "目標", DUR_OUT)
    wav = os.path.join(tmp, "mix.wav"); make_audio(wav, [h1, h2])
    rd = subprocess.Popen(["ffmpeg", "-v", "error", "-i", base, "-vf", f"fps={FPS}", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], stdout=subprocess.PIPE)
    def fr(tau):
        buf = rd.stdout.read(W * H * 3)
        img = Image.frombuffer("RGB", (W, H), buf, "raw", "RGB", 0, 1).copy() if len(buf) == W * H * 3 else Image.new("RGB", (W, H))
        return overlay(shake(img, tau), tau)
    encode(fr, int(DUR_OUT * FPS), wav, out); rd.kill(); rd.wait()


if __name__ == "__main__":
    mode = sys.argv[1]
    print(E.summary()); print(f"冒頭スロー 0-{IA1:.2f} → 出力 0-{to_out(IA1):.2f} / スロー：物語 {S0:.2f}-{S1:.2f} → 出力 {SLOW_OUT[0]:.2f}-{SLOW_OUT[1]:.2f}（+{EXTRA:.2f}s）/ 全体 {DUR_OUT:.2f}s")
    if mode == "blockout": blockout(sys.argv[2])
    elif mode == "final": final(*sys.argv[2:5])
    elif mode == "preview":
        out = sys.argv[2]; taus = [float(x) for x in sys.argv[3:]]
        ims = []
        for tau in taus:
            t = to_story(tau); img = E.render3d(min(t, E.DUR - 0.01)).resize((W, H))
            ims.append(overlay(shake(img, tau), tau, debug=True).convert("RGB").resize((270, 480)))
        sheet = Image.new("RGB", (270 * 6, 480 * ((len(ims) + 5) // 6)))
        for i, im in enumerate(ims): sheet.paste(im, ((i % 6) * 270, (i // 6) * 480))
        sheet.save(out)
