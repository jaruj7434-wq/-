"""逃走POV：本番編集（Higgsfieldの前半・後半映像 → 1本に仕上げ）

- 前半(0〜24秒) ＋ DEAD ＋ 巻き戻し(前半の左ルートを逆再生) ＋ 後半(22秒)
- 指ガイド・タップ表示・テロップ（ブロックアウトv4と同じタイミング）
- 効果音（ブロックアウトv4）＋ 荒い呼吸音（合成）
使い方: python3 final_edit.py <前半.mp4> <後半.mp4> <出力.mp4>
"""
import math, os, subprocess, sys, wave, tempfile
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import blockout3d_v4 as B
B.SHOW_DEBUG = False
import overlay_cinematic as OV
W, H, FPS = 1080, 1920, 30
SR = 44100


def run(cmd): subprocess.run(cmd, check=True)


def probe_dur(f):
    return float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f],
                                capture_output=True, text=True).stdout.strip())


def fit_length(src, target, out):
    """生成映像は参照より少し短く縮んでいるので、参照と同じ長さに引き伸ばしてタイミングを合わせる"""
    k = target / probe_dur(src)
    run(["ffmpeg", "-v", "error", "-y", "-i", src, "-vf", f"setpts=PTS*{k:.6f},fps={FPS}", "-an",
         "-c:v", "libx264", "-preset", "veryfast", "-crf", "14", "-pix_fmt", "yuv420p", out])
    print(f"  {os.path.basename(src)}: x{k:.4f} に伸ばして {target}s に")


def build_base(first, second, out_path, tmp):
    """映像だけをタイムライン通りにつなぐ"""
    f1 = os.path.join(tmp, "first_fit.mp4"); f2 = os.path.join(tmp, "second_fit.mp4")
    fit_length(first, 24.0, f1); fit_length(second, 22.0, f2)
    first, second = f1, f2
    norm = f"scale={W}:{H}:flags=lanczos,fps={FPS},setsar=1"
    a = os.path.join(tmp, "a.mp4"); k = os.path.join(tmp, "k.mp4"); r = os.path.join(tmp, "r.mp4"); b = os.path.join(tmp, "b.mp4")
    enc = ["-c:v", "libx264", "-preset", "veryfast", "-crf", "16", "-pix_fmt", "yuv420p", "-an"]
    # 前半：0〜T_DEAD+0.6（落下の続き。DEAD表示で暗転する）
    t_a = B.T_DEAD + 0.6
    run(["ffmpeg", "-v", "error", "-y", "-i", first, "-t", f"{t_a}", "-vf", f"{norm},tpad=stop_mode=clone:stop_duration=1", "-t", f"{t_a}", *enc, a])
    # DEAD画面（黒）
    run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", f"color=c=black:s={W}x{H}:r={FPS}", "-t", f"{B.T_REW - t_a}", *enc, k])
    # 巻き戻し：左ルート（T_LEFT〜T_DEAD）を逆再生して2秒に
    seg = B.T_DEAD - B.T_LEFT; dur = B.T_RIGHT - B.T_REW
    run(["ffmpeg", "-v", "error", "-y", "-ss", f"{B.T_LEFT}", "-t", f"{seg}", "-i", first,
         "-vf", f"{norm},reverse,setpts=PTS*{dur / seg:.5f},fps={FPS}", "-t", f"{dur}", *enc, r])
    # 後半
    t_b = B.DUR - B.T_RIGHT
    run(["ffmpeg", "-v", "error", "-y", "-i", second, "-vf", f"{norm},tpad=stop_mode=clone:stop_duration=3", "-t", f"{t_b}", *enc, b])
    lst = os.path.join(tmp, "list.txt")
    with open(lst, "w") as f:
        for p in (a, k, r, b): f.write(f"file '{p}'\n")
    run(["ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", lst, "-c", "copy", out_path])


# ---------------- 荒い呼吸音（合成） ----------------
def _formant_mask(f, formants, air):
    m = np.zeros_like(f)
    for fc, bw, g in formants: m += g * np.exp(-0.5 * ((f - fc) / bw) ** 2)
    m += air * np.clip((f - 2500) / 2500, 0, 1) * np.exp(-((f - 6500) / 3500) ** 2)   # 息の「シャー」という空気感
    m[f < 90] = 0
    return m


def breath(dur, kind, rng):
    """人の「はぁ」に近い呼吸音。
    kind: 'out'(はぁ：吐く) / 'in'(すっ：吸う) / 'gasp'(ハッ：息をのむ) / 'hah'(はぁ…：安堵)"""
    n = int(dur * SR); tt = np.arange(n) / SR; t = tt / dur
    f = np.fft.rfftfreq(n, 1 / SR)
    if kind == "in":
        mask = _formant_mask(f, [(1700, 350, 0.6), (3000, 500, 0.8), (4800, 900, 0.6)], 1.0); voiced = 0.0
    elif kind == "gasp":
        mask = _formant_mask(f, [(850, 180, 0.8), (1600, 250, 0.9), (2800, 400, 0.6)], 0.8); voiced = 0.25
    else:  # 「あ」の口の形で吐く
        mask = _formant_mask(f, [(780, 140, 1.0), (1250, 180, 0.85), (2600, 300, 0.5), (3600, 400, 0.3)], 0.55)
        voiced = 0.35 if kind == "hah" else 0.22
    noise = np.fft.irfft(np.fft.rfft(rng.normal(0, 1, n)) * mask, n)
    noise /= np.abs(noise).max() + 1e-9
    y = noise
    if voiced:   # かすれた声（疲れた「はぁ」の声っぽさ）：揺らぎのあるパルス列を同じ口の形で響かせる
        f0 = (150 if kind != "hah" else 125) * (1 - 0.15 * t) * (1 + 0.02 * rng.normal(0, 1, n).cumsum() / np.sqrt(n))
        ph = np.cumsum(f0 / SR) % 1.0
        src = (ph < 0.08).astype(float) - 0.08
        v = np.fft.irfft(np.fft.rfft(src) * mask, n); v /= np.abs(v).max() + 1e-9
        y = noise * (1 - voiced) + v * voiced
    if kind == "out": env = np.minimum(1, t / 0.08) * (1 - t) ** 1.3
    elif kind == "in": env = np.sin(np.pi * t) ** 1.5 * 0.7
    elif kind == "gasp": env = np.minimum(1, t / 0.03) * np.exp(-t * 4)
    else: env = np.minimum(1, t / 0.12) * (1 - t) ** 1.8
    return y * env


def make_breathing(total):
    rng = np.random.default_rng(11)
    a = np.zeros(int(total * SR))
    def add(t0, sig, g):
        i = int(t0 * SR); j = min(len(a), i + len(sig))
        if 0 <= i < len(a): a[i:j] += sig[: j - i] * g
    events = B.EV1 + B.EV2
    def hold(t):   # 障害物の直前は息を止める
        return any(et - 0.35 < t < et + 0.05 for et, _ in events)
    def run_breath(t0, t1, rate=0.62, g=0.55):
        """はぁ（吐く・長め）→ すっ（吸う・短め）の繰り返し。タップ加速で少し速く"""
        t = t0
        while t < t1:
            e = 1 + B.BOOST * B.tap_env(t)
            cyc = rate / e * rng.uniform(0.9, 1.1)
            if not hold(t):
                add(t, breath(cyc * 0.62, "out", rng), g * rng.uniform(0.8, 1.1))
                add(t + cyc * 0.66, breath(cyc * 0.3, "in", rng), g * 0.45 * rng.uniform(0.8, 1.1))
            t += cyc
    add(0.9, breath(0.5, "gasp", rng), 0.8)                          # 岩を見てハッ
    add(1.6, breath(0.35, "in", rng), 0.6)
    run_breath(2.2, B.T_FORK + 0.3)
    for et, kind in events:                                          # 障害物を越えた直後に「ハッ」
        add(et + 0.08, breath(0.3, "out", rng), 0.85)
    run_breath(B.T_FORK + 0.3, B.T_LEFT, rate=0.85, g=0.5)          # 分かれ道：肩で息
    run_breath(B.T_LEFT + 0.2, B.T_BREAK - 0.05)
    add(B.T_BREAK, breath(0.6, "gasp", rng), 1.0)                    # 板が抜けた瞬間
    run_breath(B.T_RIGHT + 0.1, B.T_IN + 0.3)
    add(B.T_IN + 0.4, breath(0.6, "out", rng), 0.7)
    add(B.T_PRESS - 0.3, breath(0.25, "in", rng), 0.6)
    add(B.T_TURN[1] - 0.2, breath(0.45, "gasp", rng), 0.8)           # 振り返って岩を見る
    run_breath(B.T_TURN[1] + 0.3, B.T_CLOSE - 0.1, rate=0.34, g=0.6)  # 緊張で速く浅い呼吸
    add(B.T_IMPACT + 0.6, breath(1.1, "hah", rng), 0.9)             # はぁ…（安堵）
    add(B.T_IMPACT + 1.9, breath(0.6, "in", rng), 0.5)
    add(B.T_IMPACT + 2.6, breath(1.0, "hah", rng), 0.7)
    return a


def mix_audio(out_wav, tmp):
    fx = os.path.join(tmp, "fx.wav")
    B.make_audio(fx)
    with wave.open(fx) as wf:
        sfx = np.frombuffer(wf.readframes(wf.getnframes()), np.int16).astype(float) / 32767
    # 冒頭の警告音（ビー、ビー…）：DANGERの点滅と同じ0.4秒周期
    sfx = sfx.copy()
    tt = np.arange(int(0.24 * SR)) / SR
    for i in range(7):
        t0 = i * 0.4
        fq = 880 if i % 2 == 0 else 740
        tone = np.sign(np.sin(2 * np.pi * fq * tt)) * 0.5 + np.sin(2 * np.pi * fq * 2 * tt) * 0.2   # 硬いブザー音
        env = np.minimum(1, tt / 0.01) * np.minimum(1, (tt[-1] - tt) / 0.02)
        j = int(t0 * SR); k = min(len(sfx), j + len(tt))
        sfx[j:k] += (tone * env)[: k - j] * 0.32 * (1 - 0.06 * i)
    # 出だしの「ドン」（低い衝撃音）で一瞬で引き込む
    q = np.arange(int(0.9 * SR)) / SR
    sfx[: len(q)] += np.sin(2 * np.pi * (45 + 60 * np.exp(-q * 9)) * q) * np.exp(-q * 3.5) * 0.7
    import real_breath as RB
    if RB.available():                       # 第3話と同じ本物の息づかい
        ev = [et for et, _ in B.EV1 + B.EV2]
        br = RB.build(int(B.DUR * SR),
                      runs=[(2.2, B.T_FORK + 0.3, 0.75), (B.T_LEFT + 0.2, B.T_BREAK, 0.75),
                            (B.T_RIGHT + 0.1, B.T_IN + 0.3, 0.75), (B.T_TURN[1] + 0.3, B.T_CLOSE - 0.1, 0.8)],
                      calms=[(B.T_FORK + 0.3, B.T_LEFT, 0.7), (B.T_IN + 0.3, B.T_TURN[1] - 0.2, 0.6)],
                      gasps=[0.9, B.T_BREAK, B.T_TURN[1] - 0.2], events=ev,
                      relief=B.T_IMPACT + 0.6, zeros=[(B.T_DEAD, B.T_RIGHT)])[: len(sfx)]
    else:
        br = make_breathing(B.DUR)[: len(sfx)]
    br = br / (np.abs(br).max() + 1e-9)
    m = sfx * 0.7 + br * 0.5
    m = m / np.abs(m).max() * 0.9
    with wave.open(out_wav, "wb") as wf:
        wf.setnchannels(1); wf.setsampwidth(2); wf.setframerate(SR); wf.writeframes((m * 32767).astype(np.int16).tobytes())


def main(first, second, out):
    tmp = tempfile.mkdtemp(dir=os.path.dirname(os.path.abspath(out)))
    base = os.path.join(tmp, "base.mp4"); wav = os.path.join(tmp, "mix.wav")
    build_base(first, second, base, tmp)
    mix_audio(wav, tmp)
    rd = subprocess.Popen(["ffmpeg", "-v", "error", "-i", base, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], stdout=subprocess.PIPE)
    wr = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
                           "-i", wav, "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p",
                           "-c:a", "aac", "-b:a", "192k", "-shortest", out], stdin=subprocess.PIPE)
    fs = W * H * 3; i = 0
    while True:
        buf = rd.stdout.read(fs)
        if len(buf) < fs: break
        t = i / FPS
        img = Image.frombuffer("RGB", (W, H), buf, "raw", "RGB", 0, 1).copy()
        if B.T_REW <= t < B.T_RIGHT: img = B.vhs(img, t)
        if t >= B.T_IMPACT and t < B.T_IMPACT + 0.6:    # 激突の揺れ（実写にも追加）
            k = math.exp(-(t - B.T_IMPACT) * 6) * 40
            img = img.transform(img.size, Image.AFFINE, (1, 0, math.sin(t * 90) * k, 0, 1, math.cos(t * 77) * k))
        img = OV.overlay(img, t)
        wr.stdin.write(img.convert("RGB").tobytes()); i += 1
    wr.stdin.close(); wr.wait(); rd.wait()
    print("frames", i, "->", out)


if __name__ == "__main__":
    main(*sys.argv[1:4])
